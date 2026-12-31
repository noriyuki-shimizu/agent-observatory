import type { SessionSource } from '../types'

export const SESSION_SOURCES: readonly SessionSource[] = ['code', 'chat', 'codex', 'gemini', 'antigravity', 'chatgpt']

export const SOURCE_LABEL: Record<SessionSource, string> = { code: 'Claude Code', chat: 'Claude Chat', codex: 'Codex', gemini: 'Gemini CLI', antigravity: 'Antigravity CLI', chatgpt: 'ChatGPT' }

/** Claude の記録か。権限の分析・利用の改善のように、Claude の設定を前提にする画面は、これだけを対象にする */
export const isClaudeSource = (source: SessionSource): boolean => source === 'code' || source === 'chat'
