import type { SessionSource } from '~~/shared/types'

/** 一覧に出すための、記録 1 件の場所。1 ファイルに複数の会話があるときは、path を `ファイル#会話のID` にする */
export interface ExternalFile {
  id: string
  source: SessionSource
  path: string
  projectDir: string
  mtimeMs: number
  size: number
}

/**
 * Claude 以外の記録は、Claude Code の jsonl と同じ形のイベント（`{type: 'user' | 'assistant', timestamp, message}`）に直す。
 * そうすることで、使用量・検索・技術用語・画面表示の処理を、そのまま使える。
 */
export interface ExternalSession {
  events: any[]
  title: string
  cwd: string
  gitBranch: string
  entrypoint: string
}

export const userEvent = (timestamp: string, content: unknown) => ({ type: 'user', timestamp, message: { content } })

export const assistantEvent = (timestamp: string, content: unknown[], extra: { id?: string; model?: string; usage?: object } = {}) => ({ type: 'assistant', timestamp, message: { content, ...extra } })

export const toolResultEvent = (timestamp: string, id: string, content: string, isError: boolean) => userEvent(timestamp, [{ type: 'tool_result', tool_use_id: id, content, is_error: isError }])

export const emptySession = (): ExternalSession => ({ events: [], title: '', cwd: '', gitBranch: '', entrypoint: '' })

export const safeJson = (text: string): any => {
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

/** jsonl を 1 行ずつ読む。書き込み途中の行などは飛ばす */
export const jsonLines = (text: string): any[] => text.split('\n').map((l) => (l.trim() ? safeJson(l) : undefined)).filter((v) => v !== undefined)
