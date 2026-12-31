import { readdir, readFile, stat } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import * as zlib from 'node:zlib'
import { codexDir } from '../paths'
import { assistantEvent, emptySession, jsonLines, safeJson, toolResultEvent, userEvent, type ExternalFile, type ExternalSession } from './types'

// Codex CLI の記録（~/.codex/sessions）。形式は openai/codex の codex-rs/protocol と rollout を参照した

const ROLLOUT = /^rollout-.*\.(jsonl|jsonl\.zst|json)$/
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

export async function listCodexFiles(): Promise<ExternalFile[]> {
  const files: ExternalFile[] = []
  for (const root of ['sessions', 'archived_sessions'].map((d) => join(codexDir(), d))) {
    let names: string[]
    try {
      names = await readdir(root, { recursive: true })
    } catch {
      continue
    }
    for (const name of names) {
      const base = basename(name)
      if (!ROLLOUT.test(base)) continue
      const path = join(root, name)
      try {
        const s = await stat(path)
        const id = base.match(UUID)?.[0] ?? base.split('.')[0]!.replace(/[^A-Za-z0-9_-]/g, '-')
        files.push({ id, source: 'codex', path, projectDir: dirname(path), mtimeMs: s.mtimeMs, size: s.size })
      } catch {
        // 読み取り中に消えたファイルは無視する
      }
    }
  }
  return files
}

async function readText(path: string): Promise<string> {
  if (!path.endsWith('.zst')) return readFile(path, 'utf8')
  // zstd の展開は Node 22.15 以降にある。無い環境では、圧縮された古い記録は読まない
  const decompress = (zlib as { zstdDecompressSync?: (b: Buffer) => Buffer }).zstdDecompressSync
  return decompress ? decompress(await readFile(path)).toString('utf8') : ''
}

const contentText = (content: unknown): string =>
  typeof content === 'string'
    ? content
    : Array.isArray(content)
      ? content.map((c: any) => (typeof c?.text === 'string' ? c.text : c?.type === 'input_image' ? '[画像]' : '')).filter(Boolean).join('\n')
      : ''

/** Codex が会話に差し込む文章（環境の情報・AGENTS.md など）。自分の依頼ではない */
const INJECTED = /^\s*(<|# AGENTS\.md instructions)/

const PATCH_FILE = /^\*\*\* (Add|Update|Delete) File: (.+)$/m
const REJECTED = /rejected by (the )?user|aborted by user/i
const FAILED_EXIT = /^(?:Exit code|Process exited with code):? [1-9]/im

function toolOf(item: any): { id: string; name: string; input: Record<string, unknown> } | null {
  const id = String(item.call_id ?? item.id ?? '')
  if (item.type === 'local_shell_call') return { id, name: 'Bash', input: { command: shellText(item.action?.command) } }
  if (item.type === 'web_search_call') return { id: id || `web-${item.action?.query ?? ''}`, name: 'WebSearch', input: { query: item.action?.query ?? '' } }
  if (item.type !== 'function_call' && item.type !== 'custom_tool_call') return null
  const raw: string = item.type === 'function_call' ? String(item.arguments ?? '') : String(item.input ?? '')
  const args = safeJson(raw)
  let name = String(item.name ?? 'unknown')
  if (item.namespace) name = `${String(item.namespace).replace(/__$/, '')}__${name}`
  if (['shell', 'shell_command', 'exec_command', 'container.exec', 'local_shell'].includes(name)) return { id, name: 'Bash', input: { command: shellText(args?.command ?? args?.cmd ?? raw) } }
  const patch = (args?.input ?? args?.patch ?? raw) as string
  const file = name === 'apply_patch' && typeof patch === 'string' ? patch.match(PATCH_FILE) : null
  if (file) return { id, name: file[1] === 'Add' ? 'Write' : 'Edit', input: { file_path: file[2]!.trim(), patch } }
  return { id, name, input: args && typeof args === 'object' ? args : { input: raw } }
}

/** `["bash", "-lc", "git status"]` の形は、中のコマンドだけにする */
function shellText(command: unknown): string {
  if (!Array.isArray(command)) return String(command ?? '')
  return command.length >= 3 && /(?:ba|z)?sh$/.test(String(command[0])) && /^-l?c$/.test(String(command[1])) ? String(command[2]) : command.join(' ')
}

function outputOf(output: unknown): { text: string; isError: boolean } {
  let text = contentText(output)
  if (!text && output && typeof output === 'object') text = JSON.stringify(output)
  let exit = 0
  const parsed = text.startsWith('{') ? safeJson(text) : undefined
  if (parsed && typeof parsed.output === 'string') {
    exit = Number(parsed.metadata?.exit_code ?? 0)
    text = parsed.output
  }
  if (REJECTED.test(text.slice(0, 300))) return { text: `tool use was rejected: ${text}`, isError: true }
  return { text, isError: exit !== 0 || FAILED_EXIT.test(text.slice(0, 300)) }
}

/** 古い形式（2025 年春）。1 ファイルが 1 つの JSON で、項目ごとの時刻はない */
function fromLegacy(doc: any): ExternalSession {
  const ts: string = doc.session?.timestamp ?? ''
  const lines = (doc.items ?? []).map((payload: any) => ({ timestamp: ts, type: 'response_item', payload }))
  return fromRollout([{ timestamp: ts, type: 'session_meta', payload: {} }, ...lines])
}

export function fromRollout(lines: any[]): ExternalSession {
  const session = emptySession()
  // 依頼はイベントが確実（差し込みの文章が混ざらない）。古い形は user_message、新しい形（paginated。デスクトップアプリなど）は
  // item_completed の UserMessage。どちらも無い記録だけ、応答の項目から拾う
  const askOf = (l: any): string | null => {
    if (l.type !== 'event_msg') return null
    if (l.payload?.type === 'user_message') return String(l.payload.message ?? '')
    return l.payload?.type === 'item_completed' && l.payload.item?.type === 'UserMessage' ? contentText(l.payload.item.content).trim() : null
  }
  const hasUserEvents = lines.some((l) => askOf(l) !== null)
  let model = 'codex'
  let usageCount = 0
  let lastTotal = -1
  for (const line of lines) {
    const ts: string = line.timestamp ?? ''
    const p = line.payload ?? {}
    if (line.type === 'session_meta') {
      session.cwd ||= String(p.cwd ?? '')
      session.gitBranch ||= String(p.git?.branch ?? '')
      session.entrypoint ||= String(p.originator ?? '')
    } else if (line.type === 'turn_context') {
      model = p.model ?? model
      session.cwd ||= String(p.cwd ?? '')
    } else if (askOf(line) !== null) {
      session.events.push(userEvent(ts, askOf(line)!))
    } else if (line.type === 'event_msg' && p.type === 'token_count') {
      const last = p.info?.last_token_usage
      const total = p.info?.total_token_usage?.total_tokens
      // 同じ累計の通知が繰り返されることがあるため、累計が変わったときだけ数える
      if (!last || total === lastTotal) continue
      lastTotal = total
      const cached = last.cached_input_tokens ?? 0
      const written = last.cache_write_input_tokens ?? 0
      session.events.push(
        assistantEvent(ts, [], {
          id: `usage-${usageCount++}`,
          model,
          usage: {
            input_tokens: Math.max(0, (last.input_tokens ?? 0) - cached - written),
            output_tokens: last.output_tokens ?? 0,
            cache_read_input_tokens: cached,
            cache_creation_input_tokens: written,
            output_tokens_details: { thinking_tokens: last.reasoning_output_tokens ?? 0 },
          },
        }),
      )
    } else if (line.type === 'response_item') {
      if (p.type === 'message') {
        const text = contentText(p.content)
        if (!text.trim()) continue
        if (p.role === 'assistant') session.events.push(assistantEvent(ts, [{ type: 'text', text }], { model }))
        else if (p.role === 'user' && !hasUserEvents && !INJECTED.test(text)) session.events.push(userEvent(ts, text))
      } else if (p.type === 'function_call_output' || p.type === 'custom_tool_call_output') {
        const { text, isError } = outputOf(p.output)
        session.events.push(toolResultEvent(ts, String(p.call_id ?? ''), text, isError))
      } else {
        const tool = toolOf(p)
        if (tool) session.events.push(assistantEvent(ts, [{ type: 'tool_use', ...tool }], { model }))
      }
    }
  }
  return session
}

export async function readCodex(path: string): Promise<ExternalSession> {
  const text = await readText(path)
  if (path.endsWith('.json')) return fromLegacy(safeJson(text) ?? {})
  return fromRollout(jsonLines(text))
}
