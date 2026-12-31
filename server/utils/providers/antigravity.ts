import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import { geminiDir } from '../paths'
import { assistantEvent, emptySession, jsonLines, userEvent, type ExternalFile, type ExternalSession } from './types'

// Antigravity CLI の記録（~/.gemini/antigravity-cli/brain/<会話のID>/.system_generated/logs）。
// 公開された仕様はないため、1.6.5 の実際の記録に合わせている。ツール実行の形は未確認のため、まだ読まない

const root = () => join(geminiDir(), 'antigravity-cli')
const ID = /^[A-Za-z0-9_-]+$/

export async function listAntigravityFiles(): Promise<ExternalFile[]> {
  const brain = join(root(), 'brain')
  const ids = await readdir(brain).catch(() => [] as string[])
  const files: ExternalFile[] = []
  for (const id of ids.filter((n) => ID.test(n))) {
    const logs = join(brain, id, '.system_generated', 'logs')
    for (const name of ['transcript_full.jsonl', 'transcript.jsonl']) {
      const path = join(logs, name)
      const s = await stat(path).catch(() => null)
      if (!s) continue
      files.push({ id, source: 'antigravity', path, projectDir: logs, mtimeMs: s.mtimeMs, size: s.size })
      break
    }
  }
  return files
}

/** 利用者の依頼は <USER_REQUEST> の中だけ。時刻や設定変更の付記は依頼ではない */
const requestOf = (content: string): string => (content.match(/<USER_REQUEST>([\s\S]*?)<\/USER_REQUEST>/)?.[1] ?? content).trim()

export function fromAntigravity(steps: any[]): ExternalSession['events'] {
  const events: ExternalSession['events'] = []
  for (const s of steps) {
    const ts: string = s.created_at ?? ''
    const content = typeof s.content === 'string' ? s.content : ''
    if (s.type === 'USER_INPUT' && s.source === 'USER_EXPLICIT') {
      const text = requestOf(content)
      if (text) events.push(userEvent(ts, text))
    } else if (s.source === 'MODEL') {
      const usage = s.input_tokens || s.output_tokens ? { input_tokens: s.input_tokens ?? 0, output_tokens: s.output_tokens ?? 0, cache_read_input_tokens: s.cache_read_tokens ?? 0 } : undefined
      const blocks = s.type === 'PLANNER_RESPONSE' && content.trim() ? [{ type: 'text', text: content }] : []
      if (blocks.length || usage) events.push(assistantEvent(ts, blocks, { id: `step-${s.step_index}`, model: s.model ?? 'antigravity', usage }))
    }
  }
  return events
}

export async function readAntigravity(path: string): Promise<ExternalSession> {
  const id = path.split('/').at(-4)!
  const history = jsonLines(await readFile(join(root(), 'history.jsonl'), 'utf8').catch(() => ''))
  const cwd = String(history.find((h) => h.conversationId === id)?.workspace ?? '')
  return { ...emptySession(), cwd, entrypoint: 'antigravity-cli', events: fromAntigravity(jsonLines(await readFile(path, 'utf8'))) }
}
