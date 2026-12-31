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
  /** このターンで、モデルが応答した回数（1 回ごとに、それまでの会話全体を読み直す） */
  calls: number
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
  /** ログの最初のイベントの時刻（タイムラインの開始位置）。読めなければ空 */
  startedAt: string
  lastActivityAt: string
}

/** セッションの出どころ。code はターミナル・デスクトップの Code タブ、chat は Cowork（local-agent-mode）。codex・gemini・antigravity は各ツール（CLI など）、chatgpt は取り込んだエクスポート */
export type SessionSource = 'code' | 'chat' | 'codex' | 'gemini' | 'antigravity' | 'chatgpt'

export interface SessionSummary {
  id: string
  source: SessionSource
  project: string
  cwd: string
  gitBranch: string
  title: string
  firstPrompt: string
  startedAt: string
  lastActivityAt: string
  /** 最後のイベント（発言・ツール呼び出し）の時刻。読めないときだけ、ファイルの更新時刻で代用する。lastActivityAt と同じ値 */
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

/** セッションで送ったプロンプト 1 件 */
export interface SessionPrompt {
  /** 1 から始まる番号（ユーザー本人の入力だけを数える） */
  index: number
  id: string
  ts: string
  text: string
  /** 長いため途中までしか記録していない */
  truncated: boolean
}

export interface SessionPrompts {
  prompts: SessionPrompt[]
  total: number
  /** 除いた、システムの入力（system-reminder・コマンド出力など）の件数 */
  systemCount: number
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
  /** アプリに登録された時刻。これより前の予定は「未実行」に数えない */
  createdAt: string | null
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

/** cron の予定と実際の実行を突き合わせた結果 */
export interface ScheduleHealth {
  windowDays: number
  /** 期間内にあった予定の数（直近の実行待ちは除く） */
  expected: number
  ran: number
  missedCount: number
  /** 実行が見つからなかった予定の時刻（新しい順・最大 20 件） */
  missed: string[]
  /** 予定より 30 分以上遅れて始まった実行の数（スリープからの復帰など） */
  lateCount: number
  maxDelayMs: number
  /** 所要時間の中央値。実行が少ないときは 0 */
  medianElapsedMs: number
  /** 中央値の 3 倍かつ 10 分を超えて長引いた実行（新しい順・最大 5 件） */
  slow: { id: string; startedAt: string; elapsedMs: number }[]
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
  /** 予定どおり動いたか。有効な cron タスクだけ（無効・1 回のみ・cron 不正は null） */
  health: ScheduleHealth | null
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
  /** サービスごとの直近 30 日のセッション数（多い順。0 件のサービスは含めない） */
  services: Array<{ source: SessionSource; sessions: number }>
  running: SessionSummary[]
  recent: SessionSummary[]
  daily: DailyCount[]
  repositories: Array<{ repository: Repository; sessions: number; running: number; lastActivityAt: string | null; sources: SessionSource[] }>
}

export type DocKind = 'prompt' | 'reply' | 'tool' | 'commit' | 'file' | 'pr'

export interface SearchHit {
  kind: DocKind
  text: string
  ts: string
  /** その操作の直前にあったユーザーの指示（コミット・ファイル・PR の「なぜ」を辿るため） */
  context: string
  session: Pick<SessionSummary, 'id' | 'source' | 'title' | 'cwd' | 'gitBranch' | 'scheduledTask' | 'startedAt' | 'repositoryId'>
}

export interface SearchResult {
  query: string
  kind: DocKind | 'all'
  source: SessionSource | 'all'
  hits: SearchHit[]
  /** 上限で切る前の一致件数 */
  total: number
  sessionsSearched: number
}

export interface UsageBucket {
  key: string
  label: string
  usage: TokenUsage
  sessions: number
  /** サービス別・モデル別のときだけ、どの AI ツールの記録か */
  sources?: SessionSource[]
}

export interface UsageOverview {
  days: number
  /** 範囲指定のときの開始日・終了日（YYYY-MM-DD）。直近 N 日のときは、開始日だけ入り終了日は空 */
  from: string
  to: string
  sessions: number
  total: TokenUsage
  /** 応答の時刻（ローカル）の日付で集計 */
  byDay: UsageBucket[]
  byModel: UsageBucket[]
  byService: UsageBucket[]
  byRepository: UsageBucket[]
  byScheduledTask: UsageBucket[]
  scheduled: TokenUsage
  interactive: TokenUsage
  topSessions: { id: string; source: SessionSource; title: string; scheduledTask: string | null; usage: TokenUsage }[]
}

export interface BashPrefixStat {
  /** 例: `git status`、`pnpm`。許可ルールにするときは `Bash(<prefix>:*)` */
  prefix: string
  count: number
  sessions: number
  /** ユーザー設定の許可ルールで既に通るか */
  allowed: boolean
  /** 破壊的な操作になり得るため、許可リストに入れる前に要確認 */
  risky: boolean
}

/** user: 承認ダイアログでユーザーが断った / preapproved: 確認なしに事前に拒否された / hook: フックがブロックした / error: 実行はされたがエラーだった */
export type FailureCause = 'user' | 'preapproved' | 'hook' | 'error'

export interface FailedCall {
  tool: string
  summary: string
  ts: string
  cause: FailureCause
  /** 拒否・エラーの本文の先頭（1 行） */
  message: string
  sessionId: string
  sessionTitle: string
  /** 登録済みリポジトリの id。未登録のディレクトリなら null */
  repositoryId: string | null
}

/** 拒否ルール（permissions.deny）の置き場所ごとの一覧 */
export interface DenyRuleSet {
  /** user: ~/.claude / repository: 登録リポジトリの .claude */
  scope: 'user' | 'repository'
  name: string
  repositoryId: string | null
  rules: string[]
}

export interface PermissionReport {
  days: number
  from: string
  to: string
  sessions: number
  toolCounts: { name: string; count: number }[]
  bashPrefixes: BashPrefixStat[]
  /** 拒否・エラーになった呼び出し（新しい順）。多すぎるときは古いものから切る */
  failed: FailedCall[]
  /** 1 セッションあたりの記録上限などで、failed が全件ではないか */
  failedTruncated: boolean
  /** 拒否（ユーザー・事前・フック）の回数。記録の上限に関わらず全件の数 */
  deniedTotal: number
  /** 絞り込みに使う、登録済みのリポジトリ */
  repositories: { id: string; name: string }[]
  /** 拒否ルール（permissions.deny）。ユーザー共通と、リポジトリごと */
  denyRules: DenyRuleSet[]
  /** 事前に拒否された Bash コマンドの先頭部分（許可ルールの候補） */
  preapprovedBash: BashPrefixStat[]
  allowRules: string[]
  settingsReadable: boolean
}

export interface TimelineData {
  from: string
  to: string
  sessions: SessionSummary[]
  peakConcurrent: number
  peakAt: string
}

// ---- 利用の改善（繰り返しの依頼・スキル・失敗・MCP）----

export interface RepeatedPrompt {
  /** 同じ依頼とみなしたグループの代表（先頭の例） */
  sample: string
  count: number
  sessions: number
  /** 依頼があった日の数 */
  days: number
  lastTs: string
  /** schedule: 決まった時間帯に繰り返している / skill: 時間は決まっていない */
  suggestion: 'schedule' | 'skill'
  /** 例（最大 3 件） */
  examples: string[]
}

export interface SkillStat {
  name: string
  /** skill: Skill ツールでの呼び出し / command: スラッシュコマンド */
  kind: 'skill' | 'command'
  count: number
  sessions: number
  /** このマシン（ユーザー共通・登録リポジトリ）に定義が見つかったか。プラグイン由来などは false になり得る */
  found: boolean
}

export interface FailureStat {
  /** `Bash: pnpm`・`Read` など */
  key: string
  count: number
  sessions: number
  /** エラー本文の先頭（1 行） */
  sample: string
  /** 許可されなかった（拒否）呼び出しか */
  denied: boolean
  /** mcp: MCP サーバーのツール / bash: Bash のコマンド / other: それ以外の組み込みツール */
  category: 'mcp' | 'bash' | 'other'
}

/** 定義はあるが、期間内に使われなかったスキル・コマンド */
export interface UnusedSkill {
  name: string
  kind: 'skill' | 'command'
  /** 定義がある場所。`~/.claude`（ユーザー共通）またはリポジトリ名 */
  origins: string[]
}

export interface McpStat {
  server: string
  calls: number
  errors: number
  sessions: number
}

export interface InsightsReport {
  days: number
  from: string
  to: string
  sessions: number
  /** 集計から外した、スケジュール実行のセッション数 */
  scheduledSessions: number
  repeatedPrompts: RepeatedPrompt[]
  skills: SkillStat[]
  /** 定義はあるが、期間内に一度も使われなかったスキル・コマンド */
  unusedSkills: UnusedSkill[]
  failures: FailureStat[]
  mcp: McpStat[]
}

// ---- リポジトリごとの設定の比較 ----

export interface RepoConfigEntry {
  id: string
  name: string
  path: string
  claudeMd: { exists: boolean; lines: number }
  skills: string[]
  commands: string[]
  agents: string[]
  mcpServers: string[]
  allowRules: string[]
  hooks: string[]
  /** 役割の説明。キーは `種類:名前`（例: `skills:fix-sentry`） */
  descriptions: Record<string, string>
}

export interface ConfigDiffRow {
  kind: 'skills' | 'commands' | 'agents' | 'mcpServers' | 'allowRules' | 'hooks'
  name: string
  /** 役割の説明（定義ファイルの description など。なければ空） */
  description: string
  /** 持っているリポジトリの id */
  has: string[]
}

export interface RepoConfigReport {
  repositories: RepoConfigEntry[]
  /** ユーザー共通（~/.claude）の定義 */
  user: { skills: string[]; commands: string[]; agents: string[]; allowRules: string[] }
  /** 一部のリポジトリにしかない項目（全部が持つものは出さない） */
  diffs: ConfigDiffRow[]
}

// ---- 共有候補（うまくいったセッション）----

export interface ShareCandidate {
  id: string
  source: SessionSource
  title: string
  firstPrompt: string
  cwd: string
  startedAt: string
  durationMin: number
  /** 0〜100。高いほど「手順の見本として共有する価値がありそう」 */
  score: number
  /** 点数の根拠（画面にそのまま出す） */
  reasons: string[]
  toolCalls: number
  errorRate: number
  /** 拒否の合計（ユーザー・事前・フック） */
  denied: number
  /** そのうち、ユーザーが AI の提案を断った回数 */
  userRejected: number
  /** ユーザーが AI に言い直した回数 */
  corrections: number
  /** 言い直しの発言（冒頭）。誤検出かどうかを確かめるために出す */
  correctionSamples: string[]
  prUrls: string[]
  commits: number
  skills: string[]
  /** プロンプトに出ていた技術用語（重複なし） */
  techTerms: string[]
  /** PR・コミットはないが、結論まで届いた調査（推定） */
  researchDone: boolean
}

export interface ShareCandidatesReport {
  days: number
  from: string
  to: string
  /** 対象にしたセッション数（対話の作業。Claude Chat と ChatGPT は除く） */
  sessions: number
  candidates: ShareCandidate[]
}

/** スケジュールの引き継ぎ用に書き出す 1 タスク分。人のホームは `~` に、シークレットらしき文字列は伏せてある */
export interface BundleTask {
  /** 書き出し元。Code のタスクか、Chat（Cowork）のタスクか */
  source: ScheduleSource
  id: string
  title: string
  description: string
  /** 定期実行の cron 式。定期実行でないタスクは null（手動実行のみ） */
  cron: string | null
  /** 書き出し元で有効だったか */
  enabled: boolean
  /** 書き出し元の作業ディレクトリ（ホームは `~`）。取り込む側は、同じリポジトリのセッションで登録する */
  cwd: string | null
  useWorktree: boolean
  /** SKILL.md の本文（frontmatter を除く）。取り込んだあと、定期的に自動実行される指示 */
  prompt: string
  /** シークレットの伏せ字（[REDACTED]）が含まれる。取り込む側で補う必要がある */
  redacted: boolean
}

export interface ScheduleBundle {
  format: 'agent-observatory.scheduled-tasks'
  version: 1
  exportedAt: string
  tasks: BundleTask[]
}

export interface TransferTask extends BundleTask {
  /** 取り込む側（登録先ごと）に同じ id のタスクが既にある */
  exists: Record<ScheduleSource, boolean>
  /** 次回の実行予定（cron から求めた目安）。定期実行でなければ null */
  nextRunAt: string | null
  /** Claude にそのまま貼って登録してもらう指示。貼るセッション（登録先）ごと */
  registerPrompts: Record<ScheduleSource, string>
}

export interface TransferPreview {
  tasks: TransferTask[]
  /** 読み込めなかったタスク（id と理由） */
  skipped: Array<{ id: string; reason: string }>
  exportedAt: string
}

/** スキルの共有（~/.claude の個人のスキルとコマンド） */
export type SkillKind = 'skill' | 'command'

export interface SkillFile {
  /** スキルはそのフォルダからの相対パス（SKILL.md など）。コマンドは commands からの相対パス（sc/go.md など） */
  path: string
  content: string
}

export interface BundleSkill {
  kind: SkillKind
  /** コマンドは、サブフォルダを `sc:go` のようにコロンで繋いだ名前 */
  name: string
  description: string
  files: SkillFile[]
  /** 含めなかったファイルと、その理由（バイナリ・大きすぎる・シンボリックリンクなど） */
  omitted: Array<{ path: string; reason: string }>
  /** シークレットらしき文字列を伏せた（[REDACTED] を含む） */
  redacted: boolean
}

export interface SkillBundle {
  format: string
  version: 1
  exportedAt: string
  items: BundleSkill[]
}

/** 書き出す対象の一覧（中身は含めない） */
export interface SkillListItem {
  kind: SkillKind
  name: string
  description: string
  fileCount: number
  omittedCount: number
}

export interface SkillPreviewItem extends BundleSkill {
  /** この環境に、同じ名前が既にある */
  exists: boolean
  /** 実行できるファイル（スクリプト）。受け取る人が読んで確かめる対象 */
  scriptFiles: string[]
  /** 取り込むと置かれる場所（~ 表記） */
  installPaths: string[]
}

export interface SkillPreview {
  items: SkillPreviewItem[]
  skipped: Array<{ id: string; reason: string }>
  exportedAt: string
}

export type TermCategory = 'frontend' | 'backend' | 'infra' | 'design' | 'security' | 'ai'

export interface TermStat {
  term: string
  category: TermCategory
  count: number
  /** その語が出たセッション数 */
  sessions: number
}

export interface TermWeek {
  /** 週の月曜日（YYYY-MM-DD） */
  week: string
  /** その週に使った用語の種類数 */
  vocabulary: number
  count: number
  prompts: number
}

export interface TermRepository {
  key: string
  label: string
  vocabulary: number
  count: number
  prompts: number
  top: string[]
}

export interface TermReport {
  days: number
  from: string
  to: string
  sessions: number
  prompts: number
  vocabulary: number
  count: number
  terms: TermStat[]
  categories: { category: TermCategory; vocabulary: number; count: number }[]
  weeks: TermWeek[]
  /** 残っている記録の範囲で、この期間に初めて使った用語（新しい順） */
  firstUsed: { term: string; category: TermCategory; day: string }[]
  repositories: TermRepository[]
}
