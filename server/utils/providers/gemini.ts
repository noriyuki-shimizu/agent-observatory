import { readdir, readFile, stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { geminiDir } from '../paths'
import { assistantEvent, emptySession, jsonLines, safeJson, toolResultEvent, userEvent, type ExternalFile, type ExternalSession } from './types'

// Gemini CLI の記録（~/.gemini/tmp/<プロジェクト>/chats）。形式は google-gemini/gemini-cli の chatRecordingService を参照した

const readOr = (path: string, fallback = '') => readFile(path, 'utf8').catch(() => fallback)

export async function listGeminiFiles(): Promise<ExternalFile[]> {
  const root = join(geminiDir(), 'tmp')
  let projects: string[]
  try {
    projects = await readdir(root)
  } catch {
    return []
  }
  const files: ExternalFile[] = []
  for (const project of projects) {
    const dir = join(root, project)
    const chats = await readdir(join(dir, 'chats')).catch(() => [] as string[])
    for (const name of chats.filter((n) => /\.jsonl?$/.test(n))) {
      const path = join(dir, 'chats', name)
      try {
        const s = await stat(path)
        files.push({ id: name.replace(/\.jsonl?$/, '').replace(/[^A-Za-z0-9_-]/g, '-'), source: 'gemini', path, projectDir: dir, mtimeMs: s.mtimeMs, size: s.size })
      } catch {
        // 読み取り中に消えたファイルは無視する
      }
    }
    // 古い版は、依頼の一覧（logs.json）だけを残す。会話の記録がないセッションを、依頼だけのセッションとして出す
    const logs = join(dir, 'logs.json')
    const byId = new Map<string, { last: number; size: number }>()
    const entries = safeJson(await readOr(logs, '[]'))
    for (const e of Array.isArray(entries) ? entries : []) {
      if (typeof e?.sessionId !== 'string' || !/^[A-Za-z0-9_-]+$/.test(e.sessionId)) continue
      const v = byId.get(e.sessionId) ?? { last: 0, size: 0 }
      v.last = Math.max(v.last, Date.parse(e.timestamp) || 0)
      v.size += String(e.message ?? '').length
      byId.set(e.sessionId, v)
    }
    for (const [id, v] of byId) {
      if (chats.some((n) => n.includes(id.slice(0, 8)))) continue
      files.push({ id, source: 'gemini', path: `${logs}#${id}`, projectDir: dir, mtimeMs: v.last, size: v.size })
    }
  }
  return files
}

const partsText = (content: unknown): string => {
  if (typeof content === 'string') return content
  const parts = Array.isArray(content) ? content : content ? [content] : []
  return parts
    .map((p: any) => {
      if (typeof p === 'string') return p
      if (typeof p?.text === 'string') return p.text
      const response = p?.functionResponse?.response
      if (response) return String(response.output ?? response.error ?? JSON.stringify(response))
      return p?.inlineData ? '[画像]' : ''
    })
    .filter(Boolean)
    .join('\n')
}

/** 追記型の記録を再生して、最後の状態のメッセージ一覧にする（巻き戻し・部分更新を反映する） */
export function replay(records: any[]): { messages: any[]; meta: Record<string, any> } {
  let messages = new Map<string, any>()
  let meta: Record<string, any> = {}
  const patch = (p: any) => {
    const m = messages.get(p.id)
    if (!m) return
    if (p.content !== undefined) m.content = p.content
    for (const t of Array.isArray(p.toolCalls) ? p.toolCalls : []) {
      const call = m.toolCalls?.find((c: any) => c.id === t.id)
      if (call && 'result' in t) call.result = t.result
    }
  }
  const put = (list: unknown) => {
    for (const m of Array.isArray(list) ? list : []) if (m?.id) messages.set(m.id, m)
  }
  for (const r of records) {
    if (typeof r.$rewindTo === 'string') {
      const ids = [...messages.keys()]
      const at = ids.indexOf(r.$rewindTo)
      for (const id of at < 0 ? ids : ids.slice(at)) messages.delete(id)
    } else if (r.$patch) {
      const p = r.$patch
      if (p.id) patch(p)
      for (const u of p.updates ?? []) patch(u)
      for (const id of p.removeIds ?? []) messages.delete(id)
      if (Array.isArray(p.orderIds)) {
        const ordered = p.orderIds.filter((id: string) => messages.has(id))
        const rest = [...messages.keys()].filter((id) => !ordered.includes(id))
        messages = new Map([...rest, ...ordered].map((id) => [id, messages.get(id)]))
      }
    } else if (r.$set) {
      const { messages: list, ...rest } = r.$set
      if (Array.isArray(list)) {
        messages.clear()
        put(list)
      }
      meta = { ...meta, ...rest }
    } else if (typeof r.id === 'string') {
      // 同じ ID の行は、新しいほうで置き換える（順番は最初の位置のまま）
      messages.set(r.id, r)
    } else if (r.sessionId) {
      const { messages: list, ...rest } = r
      put(list)
      meta = { ...meta, ...rest }
    }
  }
  return { messages: [...messages.values()], meta }
}

const TOOL_NAMES: Record<string, string> = { run_shell_command: 'Bash', read_file: 'Read', write_file: 'Write', replace: 'Edit', glob: 'Glob', grep_search: 'Grep', search_file_content: 'Grep', google_web_search: 'WebSearch', web_fetch: 'WebFetch' }

export function fromConversation(messages: any[]): ExternalSession['events'] {
  const events: ExternalSession['events'] = []
  for (const m of messages) {
    const ts: string = m.timestamp ?? ''
    const text = partsText(m.type === 'user' ? (m.displayContent ?? m.content) : m.content)
    if (m.type === 'user') {
      if (text.trim() && !text.trimStart().startsWith('<')) events.push(userEvent(ts, text))
      continue
    }
    if (m.type !== 'gemini') continue
    const t = m.tokens
    const cached = t?.cached ?? 0
    const usage = t
      ? {
          input_tokens: Math.max(0, (t.input ?? 0) - cached),
          output_tokens: (t.output ?? 0) + (t.thoughts ?? 0),
          cache_read_input_tokens: cached,
          output_tokens_details: { thinking_tokens: t.thoughts ?? 0 },
        }
      : undefined
    const calls = (m.toolCalls ?? []).map((c: any) => ({ type: 'tool_use', id: c.id, name: TOOL_NAMES[c.name] ?? c.name, input: c.args ?? {} }))
    events.push(assistantEvent(ts, [...(text.trim() ? [{ type: 'text', text }] : []), ...calls], { id: m.id, model: m.model ?? 'gemini', usage }))
    for (const c of m.toolCalls ?? []) events.push(toolResultEvent(c.timestamp ?? ts, c.id, partsText(c.result), c.status === 'error' || c.status === 'cancelled'))
  }
  return events
}

async function projectRoot(projectDir: string): Promise<string> {
  const marker = (await readOr(join(projectDir, '.project_root'))).trim()
  if (marker) return marker
  const slug = projectDir.slice(dirname(projectDir).length + 1)
  const projects = safeJson(await readOr(join(geminiDir(), 'projects.json'), '{}'))?.projects ?? {}
  return Object.entries(projects).find(([, s]) => s === slug)?.[0] ?? ''
}

export async function readGemini(path: string): Promise<ExternalSession> {
  const session = { ...emptySession(), entrypoint: 'gemini-cli' }
  const [file, logId] = path.split('#') as [string, string | undefined]
  const text = await readFile(file, 'utf8')
  session.cwd = await projectRoot(logId ? dirname(file) : dirname(dirname(file)))
  if (logId) {
    const entries = safeJson(text)
    session.events = (Array.isArray(entries) ? entries : []).filter((e: any) => e?.sessionId === logId && e.type === 'user').map((e: any) => userEvent(e.timestamp ?? '', String(e.message ?? '')))
    return session
  }
  const whole = safeJson(text)
  const { messages, meta } = replay(Array.isArray(whole?.messages) ? [whole] : jsonLines(text))
  session.title = String(meta.summary ?? '')
  session.events = fromConversation(messages)
  return session
}
