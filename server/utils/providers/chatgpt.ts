import { mkdir, readdir, readFile, stat, utimes, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chatgptImportDir } from '../paths'
import { assistantEvent, emptySession, safeJson, toolResultEvent, userEvent, type ExternalFile, type ExternalSession } from './types'

// ChatGPT のデータエクスポート（conversations.json）。公開された仕様はないため、項目はすべて欠けていてもよい扱いにする

const ID = /^[A-Za-z0-9_-]+$/
const iso = (seconds: unknown): string => (typeof seconds === 'number' && Number.isFinite(seconds) ? new Date(seconds * 1000).toISOString() : '')

/** 取り込んだファイルは、会話ごとに分けてこのアプリの保存先に置く。同じ会話は上書きする */
export async function importChatgpt(text: string): Promise<{ imported: number; skipped: number }> {
  const conversations = safeJson(text)
  if (!Array.isArray(conversations)) throw new Error('conversations.json の形式ではありません（会話の配列が必要です）')
  const dir = chatgptImportDir()
  await mkdir(dir, { recursive: true })
  let imported = 0
  for (const c of conversations) {
    const id = String(c?.conversation_id ?? c?.id ?? '')
    if (!ID.test(id) || !c.mapping || typeof c.mapping !== 'object') continue
    const path = join(dir, `${id}.json`)
    await writeFile(path, JSON.stringify(c), { mode: 0o600 })
    // 期間の絞り込みはファイルの更新時刻を使うため、会話の更新時刻に合わせる
    const at = new Date(iso(c.update_time ?? c.create_time) || Date.now())
    await utimes(path, at, at)
    imported++
  }
  if (imported === 0) throw new Error('取り込める会話がありません')
  return { imported, skipped: conversations.length - imported }
}

export async function listChatgptFiles(): Promise<ExternalFile[]> {
  const dir = chatgptImportDir()
  const names = await readdir(dir).catch(() => [] as string[])
  const files = await Promise.all(
    names
      .filter((n) => n.endsWith('.json') && ID.test(n.slice(0, -5)))
      .map(async (n) => {
        const path = join(dir, n)
        const s = await stat(path)
        return { id: n.slice(0, -5), source: 'chatgpt' as const, path, projectDir: dir, mtimeMs: s.mtimeMs, size: s.size }
      }),
  )
  return files
}

const HIDDEN = new Set(['user_editable_context', 'model_editable_context', 'thoughts', 'reasoning_recap', 'tether_browsing_display', 'system_error'])

const textOf = (content: any): string => {
  if (Array.isArray(content?.parts)) return content.parts.map((p: any) => (typeof p === 'string' ? p : typeof p?.text === 'string' ? p.text : p?.asset_pointer ? '[画像]' : '')).filter(Boolean).join('\n')
  return typeof content?.text === 'string' ? content.text : ''
}

/** 画面で見えている流れ（current_node から親をたどった列）を返す。編集・再生成で捨てた枝は含めない */
function thread(conversation: any): any[] {
  const mapping = conversation.mapping ?? {}
  const messages: any[] = []
  const seen = new Set<string>()
  let id: string | undefined = conversation.current_node ?? Object.keys(mapping).at(-1)
  while (id && mapping[id] && !seen.has(id)) {
    seen.add(id)
    if (mapping[id].message) messages.push(mapping[id].message)
    id = mapping[id].parent
  }
  return messages.reverse()
}

export function fromChatgpt(conversation: any): ExternalSession {
  const session = { ...emptySession(), title: String(conversation.title ?? ''), entrypoint: 'export' }
  let pending = ''
  let calls = 0
  let ts = iso(conversation.create_time)
  for (const m of thread(conversation)) {
    ts = iso(m.create_time) || ts
    const role = m.author?.role
    const type = m.content?.content_type
    if (role === 'system' || m.metadata?.is_visually_hidden_from_conversation || HIDDEN.has(type)) continue
    const text = textOf(m.content)
    const model = m.metadata?.model_slug ?? m.metadata?.resolved_model_slug ?? conversation.default_model_slug ?? 'chatgpt'
    if (role === 'user') {
      if (text.trim()) session.events.push(userEvent(ts, text))
    } else if (role === 'assistant' && m.recipient && m.recipient !== 'all') {
      pending = `tool-${calls++}`
      session.events.push(assistantEvent(ts, [{ type: 'tool_use', id: pending, name: String(m.recipient), input: { input: text } }], { model }))
    } else if (role === 'assistant') {
      if (text.trim()) session.events.push(assistantEvent(ts, [{ type: 'text', text }], { model }))
    } else if (role === 'tool' && pending) {
      session.events.push(toolResultEvent(ts, pending, text, false))
      pending = ''
    }
  }
  return session
}

export async function readChatgpt(path: string): Promise<ExternalSession> {
  return fromChatgpt(safeJson(await readFile(path, 'utf8')) ?? {})
}
