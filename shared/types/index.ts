export interface TokenUsage {
  input: number
  output: number
  cacheRead: number
  cacheCreate: number
  thinking: number
}

export interface ToolResult {
  text: string
  truncated: boolean
  isError: boolean
}

export interface ToolCall {
  id: string
  name: string
  /** 一覧用の 1 行要約（コマンド・ファイルパス・検索語など） */
  summary: string
  input: string
  inputTruncated: boolean
  result?: ToolResult
  /** 結果が返るまでの時間 */
  durationMs?: number
  /** サブエージェントを起動した呼び出しの場合、そのログのファイル名 */
  agentFile?: string
}

export type StepKind = 'thinking' | 'text' | 'tool' | 'system'

export interface Step {
  id: string
  ts: string
  kind: StepKind
  text?: string
  textTruncated?: boolean
  tool?: ToolCall
}

export interface Turn {
  id: string
  ts: string
  endTs: string
  prompt: string
  promptTruncated: boolean
  /** system-reminder やコマンド出力など、ユーザー本人の入力ではないもの */
  isSystem: boolean
  steps: Step[]
  usage: TokenUsage
  toolCounts: Record<string, number>
}

export interface PlanItem {
  content: string
  status: string
}

export interface SubagentInfo {
  file: string
  agentType: string
  description: string
  toolUseId: string
  finished: boolean
  lastActivityAt: string
}

export interface SessionSummary {
  id: string
  project: string
  cwd: string
  gitBranch: string
  title: string
  firstPrompt: string
  startedAt: string
  lastActivityAt: string
  /** 最後のイベントの時刻。lastActivityAt はファイルの更新時刻で、タイトルの書き足しなどでも進むため、所要時間にはこちらを使う */
  endedAt: string
  sizeBytes: number
  status: 'running' | 'idle'
  entrypoint: string
  /** 登録済みリポジトリのうち、この作業ディレクトリを含むもの */
  repositoryId: string | null
  /** git worktree（.claude/worktrees 配下）で動いたセッションか */
  isWorktree: boolean
  subagentCount: number
  /** スケジュールタスクの実行なら、そのタスク名（最初の入力の <scheduled-task name="…"> から判定） */
  scheduledTask: string | null
}

export interface SessionStats {
  turns: number
  toolCalls: number
  toolCounts: Record<string, number>
  usage: TokenUsage
  models: string[]
  editedFiles: string[]
  durationMs: number
}

export interface SessionDetail {
  summary: SessionSummary
  stats: SessionStats
  plan: PlanItem[] | null
  turns: Turn[]
  totalTurns: number
  subagents: SubagentInfo[]
  /** サブエージェントのログを表示しているときのファイル名 */
  agentFile: string | null
}

export interface Repository {
  id: string
  name: string
  path: string
  addedAt: string
}

export interface WorktreeInfo {
  path: string
  branch: string
  head: string
}

export interface CommitInfo {
  hash: string
  author: string
  relative: string
  subject: string
}

export interface GitInfo {
  available: boolean
  error?: string
  root?: string
  branch?: string
  dirtyCount?: number
  worktrees: WorktreeInfo[]
  commits: CommitInfo[]
}

export interface RepositoryDetail {
  repository: Repository
  git: GitInfo
  sessions: SessionSummary[]
}

/** スケジュールの置き場。Code タブのものと、Chat（Cowork）のもので別々に登録されている */
export type ScheduleSource = 'code' | 'chat'

/** アプリが持つスケジュールの登録状態（scheduled-tasks.json）。タスク定義（SKILL.md）には無い情報 */
export interface ScheduleInfo {
  /** 定期実行の cron 式。1 回だけのタスクは null */
  cron: string | null
  /** 1 回だけのタスクの実行予定時刻 */
  fireAt: string | null
  enabled: boolean
  /** cron から求めた次回の実行時刻（実際は数分ずれる）。無効・1 回実行済みなどで無ければ null */
  nextRunAt: string | null
  lastRunAt: string | null
  model: string | null
  /** クラウドのルーティンへ移行した記録がある。ローカルの実行は有効/無効に従い、移行後も動いている例がある */
  movedToCloud: boolean
}

/** Chat 側のスケジュール実行 1 回分。トランスクリプトは Code のものと置き場が違うため、概要だけを持つ */
export interface ChatRun {
  id: string
  startedAt: string
  endedAt: string
  title: string
  model: string
  status: 'running' | 'idle'
}

export interface ScheduledTask {
  source: ScheduleSource
  id: string
  name: string
  /** 画面に出す名前。アプリの登録名があればそれ、なければ name */
  displayName: string
  description: string
  /** プロンプト本文。共有でコピーするため切り詰めない（シークレットらしき文字列は伏せてある） */
  body: string
  /** 本文か説明の一部を伏せたか。共有前に内容を見直すための印 */
  redacted: boolean
  updatedAt: string
  /** 登録状態。アプリに登録が無い（削除済みなど）ときは null */
  schedule: ScheduleInfo | null
  /** 直近の実行（新しい順）。Code のタスクだけ。実行の判定はセッションの記録から行う */
  runs: SessionSummary[]
  /** 直近の実行（新しい順）。Chat のタスクだけ */
  chatRuns: ChatRun[]
  /** 集計期間内の実行回数（runs・chatRuns は表示用に件数を絞っている） */
  runCount: number
}

export interface ScheduledOverview {
  tasks: ScheduledTask[]
  jobs: BackgroundJob[]
  /** 実行の記録はあるが、定義（SKILL.md）が見つからないタスク */
  unmatchedRuns: SessionSummary[]
  /** 実行を探した期間（日） */
  runsWindowDays: number
}

export interface BackgroundJob {
  id: string
  state: string
  detail: string
  needs: string | null
  result: string | null
  tokens: number
  updatedAt: string
  template: string
}

export interface DailyCount {
  date: string
  count: number
}

export interface Overview {
  generatedAt: string
  totals: {
    sessions: number
    running: number
    today: number
    scheduledTasks: number
    repositories: number
  }
  running: SessionSummary[]
  recent: SessionSummary[]
  daily: DailyCount[]
  repositories: Array<{ repository: Repository; sessions: number; running: number; lastActivityAt: string | null }>
}
