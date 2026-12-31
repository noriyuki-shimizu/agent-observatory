import type { SessionSource } from '~~/shared/types'
import { listAntigravityFiles, readAntigravity } from './antigravity'
import { listChatgptFiles, readChatgpt } from './chatgpt'
import { listCodexFiles, readCodex } from './codex'
import { listGeminiFiles, readGemini } from './gemini'
import type { ExternalFile, ExternalSession } from './types'

/** Claude 以外の記録の一覧。どれかが読めなくても、ほかは出す */
export async function listExternalFiles(): Promise<ExternalFile[]> {
  const lists = await Promise.all([listCodexFiles, listGeminiFiles, listAntigravityFiles, listChatgptFiles].map((list) => list().catch(() => [] as ExternalFile[])))
  return lists.flat()
}

const READERS: Partial<Record<SessionSource, (path: string) => Promise<ExternalSession>>> = { codex: readCodex, gemini: readGemini, antigravity: readAntigravity, chatgpt: readChatgpt }

export const readExternal = (source: SessionSource, path: string): Promise<ExternalSession> => READERS[source]!(path)
