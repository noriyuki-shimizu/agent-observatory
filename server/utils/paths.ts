import { homedir } from 'node:os'
import { join } from 'node:path'

/** Claude Code のデータ置き場。テストや別環境では CLAUDE_DIR で差し替える */
export const claudeDir = (): string => process.env.CLAUDE_DIR ?? join(homedir(), '.claude')

export const projectsDir = (): string => join(claudeDir(), 'projects')

export const scheduledTasksDir = (): string => join(claudeDir(), 'scheduled-tasks')

export const jobsDir = (): string => join(claudeDir(), 'jobs')

/** このアプリ自身の保存先（登録したリポジトリ一覧など） */
export const dataDir = (): string => process.env.OBSERVATORY_DATA_DIR ?? join(process.cwd(), '.data')

/** Claude デスクトップアプリのデータ置き場（macOS）。スケジュールの登録状態と Chat 側の実行記録がある。CLAUDE_APP_DIR で差し替える */
export const claudeAppDir = (): string => process.env.CLAUDE_APP_DIR ?? join(homedir(), 'Library', 'Application Support', 'Claude')
