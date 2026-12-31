import { homedir } from 'node:os'
import { join } from 'node:path'

/** Claude Code のデータ置き場。テストや別環境では CLAUDE_DIR で差し替える */
export const claudeDir = (): string => process.env.CLAUDE_DIR ?? join(homedir(), '.claude')

export const projectsDir = (): string => join(claudeDir(), 'projects')

export const scheduledTasksDir = (): string => join(claudeDir(), 'scheduled-tasks')

export const jobsDir = (): string => join(claudeDir(), 'jobs')

/** Codex CLI のデータ置き場。CODEX_HOME は Codex 本体と同じ環境変数 */
export const codexDir = (): string => process.env.CODEX_HOME ?? join(homedir(), '.codex')

/** Gemini CLI のデータ置き場。GEMINI_CLI_HOME は Gemini CLI 本体と同じ環境変数（ホームの代わりになる） */
export const geminiDir = (): string => join(process.env.GEMINI_CLI_HOME ?? homedir(), '.gemini')

/** このアプリ自身の保存先（登録したリポジトリ一覧など）。インストール先（brew upgrade で差し替わる）の外に置く */
export const dataDir = (): string => process.env.OBSERVATORY_DATA_DIR ?? join(homedir(), '.agent-observatory')

/** Claude デスクトップアプリのデータ置き場（macOS）。スケジュールの登録状態と Chat 側の実行記録がある。CLAUDE_APP_DIR で差し替える */
export const claudeAppDir = (): string => process.env.CLAUDE_APP_DIR ?? join(homedir(), 'Library', 'Application Support', 'Claude')

/** 取り込んだ ChatGPT の会話の置き場 */
export const chatgptImportDir = (): string => join(dataDir(), 'imports', 'chatgpt')
