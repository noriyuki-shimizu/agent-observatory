import { readdir, readFile, stat } from 'node:fs/promises'
import { join, sep } from 'node:path'
import type { Repository, SessionDetail, SessionPrompts, SessionSource, SessionSummary, SubagentInfo } from '~~/shared/types'
import { isClaudeSource } from '~~/shared/utils/source'
import { overlapsPeriod, resolvePeriod, type ResolvedPeriod } from '~~/shared/utils/period'
import { CONTINUATION, SKILL_EXPANSION } from './facts'
import { readJsonl, readTailLines } from './jsonl'
import { projectsDir } from './paths'
import { buildPromptList } from './prompts'
import { listExternalFiles, readExternal } from './providers'
import { safeText } from './redact'
import { accountDirs } from './schedule-store'
import { buildTranscript } from './transcript'

/** 最終更新からこの時間以内なら「実行中」とみなす */
const RUNNING_WINDOW_MS = 90_000
const HEAD_MAX_LINES = 200
/** 自動の会話要約やスキル本文で始まるセッションは、自分の最初の依頼が後ろにあるため、ここまで読み進める */
const GENERATED_HEAD_MAX_LINES = 2000
const ID_PATTERN = /^[A-Za-z0-9_-]+$/
const AGENT_FILE_PATTERN = /^agent-[A-Za-z0-9_-]+\.jsonl$/

interface SessionFile {
  id: string
  source: SessionSource
  path: string
  projectDir: string
  mtimeMs: number
  size: number
}

interface Head {
  cwd: string
  gitBranch: string
  entrypoint: string
  firstPrompt: string
  startedAt: string
  scheduledTask: string
}

const SCHEDULED_TAG = /^<scheduled-task\s+name="([^"]{1,120})"/

/** スケジュール実行のセッションは、最初のユーザー入力が <scheduled-task name="…"> で始まる */
export function parseScheduledTask(firstUserText: string): string {
  return firstUserText.trimStart().match(SCHEDULED_TAG)?.[1] ?? ''
}

const headCache = new Map<string, { mtimeMs: number; size: number; value: Head & { title: string; endedAt: string } }>()
const detailCache = new Map<string, { mtimeMs: number; size: number; value: ReturnType<typeof buildTranscript> }>()
const DETAIL_CACHE_LIMIT = 4

const CHAT_LISTING_TTL_MS = 15_000
let chatListing: { at: number; files: SessionFile[] } | null = null

/**
 * Chat（Cowork）のセッション。1 セッションごとのディレクトリ（`<アカウント>/<8 桁>/.claude/projects/*`）に、
 * Code と同じ形式の jsonl がある。数千件あるため、一覧は短時間だけ使い回す。
 */
async function listChatSessionFiles(): Promise<SessionFile[]> {
  if (chatListing && Date.now() - chatListing.at < CHAT_LISTING_TTL_MS) return chatListing.files
  const files: SessionFile[] = []
  const projectDirs: string[] = []
  for (const account of await accountDirs('chat')) {
    let entries: string[]
    try {
      entries = await readdir(account)
    } catch {
      continue
    }
    await mapPool(
      entries.filter((e) => !e.startsWith('local_') && !e.includes('.')),
      16,
      async (e) => {
        const root = join(account, e, '.claude', 'projects')
        try {
          for (const p of await readdir(root)) projectDirs.push(join(root, p))
        } catch {
          // セッションのディレクトリでないもの、まだ jsonl が無いものは飛ばす
        }
      },
    )
  }
  await mapPool(projectDirs, 16, async (projectDir) => {
    try {
      for (const n of (await readdir(projectDir)).filter((n) => n.endsWith('.jsonl'))) {
        const path = join(projectDir, n)
        try {
          const s = await stat(path)
          files.push({ id: n.slice(0, -'.jsonl'.length), source: 'chat', path, projectDir, mtimeMs: s.mtimeMs, size: s.size })
        } catch {
          // 読み取り中に消えたファイルは無視する
        }
      }
    } catch {
      // 読めないディレクトリは飛ばす
    }
  })
  chatListing = { at: Date.now(), files }
  return files
}

/**
 * 同じセッション ID のファイルが複数あるときは、新しいものだけ残す。
 * ワークツリーで始めたセッションを別のディレクトリで再開すると、Claude Code が記録を新しい側へ複製するため、
 * 同じ ID が複数のプロジェクトフォルダに残る（一覧の二重表示と、使用量の二重計上の原因になる）。
 */
export function newestPerId<T extends { id: string; mtimeMs: number; size: number }>(files: T[]): T[] {
  const byId = new Map<string, T>()
  for (const f of files) {
    const kept = byId.get(f.id)
    if (!kept || f.mtimeMs > kept.mtimeMs || (f.mtimeMs === kept.mtimeMs && f.size > kept.size)) byId.set(f.id, f)
  }
  return [...byId.values()]
}

export async function listSessionFiles(options: { includeChat?: boolean } = {}): Promise<SessionFile[]> {
  const [code, chat] = await Promise.all([listCodeSessionFiles(), options.includeChat ? listChatSessionFiles() : []])
  // Codex・Gemini・ChatGPT は、常に含める（Claude の Chat は件数が多いため、指定されたときだけ）
  return newestPerId([...code, ...chat, ...(await listExternalFiles())])
}

async function listCodeSessionFiles(): Promise<SessionFile[]> {
  const root = projectsDir()
  let dirs: string[]
  try {
    dirs = await readdir(root)
  } catch {
    return []
  }
  const files: SessionFile[] = []
  await Promise.all(
    dirs.map(async (dir) => {
      const projectDir = join(root, dir)
      let names: string[]
      try {
        names = await readdir(projectDir)
      } catch {
        return
      }
      await Promise.all(
        names
          .filter((n) => n.endsWith('.jsonl'))
          .map(async (n) => {
            const path = join(projectDir, n)
            try {
              const s = await stat(path)
              files.push({ id: n.slice(0, -'.jsonl'.length), source: 'code', path, projectDir, mtimeMs: s.mtimeMs, size: s.size })
            } catch {
              // 読み取り中に消えたファイルは無視する
            }
          }),
      )
    }),
  )
  return files
}

export async function readHead(path: string): Promise<Head> {
  const head: Head = { cwd: '', gitBranch: '', entrypoint: '', firstPrompt: '', startedAt: '', scheduledTask: '' }
  let lines = 0
  let sawFirstUser = false
  let generated = false
  for await (const e of readJsonl(path, (l) => l.includes('"cwd"') || l.includes('"type":"user"'))) {
    if (++lines > (generated ? GENERATED_HEAD_MAX_LINES : HEAD_MAX_LINES)) break
    if (!head.startedAt && e.timestamp) head.startedAt = e.timestamp
    if (!head.cwd && e.cwd) {
      head.cwd = e.cwd
      head.gitBranch = e.gitBranch ?? ''
      head.entrypoint = e.entrypoint ?? ''
    }
    if (e.type === 'user') {
      const c = e.message?.content
      const text = typeof c === 'string' ? c : Array.isArray(c) ? c.find((b: any) => b?.type === 'text')?.text : ''
      // 判定に使うのは最初のユーザー入力だけ（後から貼られた文章に同じタグが出ても誤判定しない）
      if (!sawFirstUser && text) {
        sawFirstUser = true
        head.scheduledTask = parseScheduledTask(text)
      }
      // 会話の自動要約とスキル本文は、自分が書いた依頼ではないので飛ばす
      if (!head.firstPrompt && text && (CONTINUATION.test(text) || SKILL_EXPANSION.test(text))) generated = true
      else if (!head.firstPrompt && text && !text.trimStart().startsWith('<')) head.firstPrompt = text
    }
    if (head.cwd && (head.firstPrompt || head.scheduledTask)) break
  }
  return head
}

/** 末尾の行から、最後のイベントの時刻を返す。タイトルなど timestamp を持たない行は無視する */
export function lastEventTimestamp(lines: string[]): string {
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!
    if (!line.includes('"timestamp":"')) continue
    try {
      const ts = JSON.parse(line).timestamp
      if (typeof ts === 'string' && !Number.isNaN(Date.parse(ts))) return ts
    } catch {
      // 壊れた行は読み飛ばす
    }
  }
  return ''
}

export function lastTitle(lines: string[]): string {
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!
    if (!line.includes('"type":"custom-title"') && !line.includes('"type":"agent-name"')) continue
    try {
      const e = JSON.parse(line)
      const title = e.customTitle ?? e.agentName
      if (title) return title
    } catch {
      // 壊れた行は読み飛ばす
    }
  }
  return ''
}

async function readTail(path: string): Promise<{ title: string; endedAt: string }> {
  const lines = await readTailLines(path)
  return { title: lastTitle(lines), endedAt: lastEventTimestamp(lines) }
}

/** Claude 以外の記録は、イベントに直した全体から、一覧に出す項目を取り出す */
async function readExternalHead(file: SessionFile): Promise<Head & { title: string; endedAt: string }> {
  const session = await readExternal(file.source, file.path)
  const first = session.events.find((e) => e.type === 'user' && typeof e.message.content === 'string')
  const times = session.events.map((e) => e.timestamp).filter(Boolean)
  return {
    cwd: session.cwd,
    gitBranch: session.gitBranch,
    entrypoint: session.entrypoint,
    firstPrompt: first?.message.content ?? '',
    startedAt: times[0] ?? '',
    scheduledTask: '',
    title: session.title,
    endedAt: times.at(-1) ?? '',
  }
}

async function loadHead(file: SessionFile): Promise<Head & { title: string; endedAt: string }> {
  const cached = headCache.get(file.path)
  if (cached && cached.mtimeMs === file.mtimeMs && cached.size === file.size) return cached.value
  const value = isClaudeSource(file.source)
    ? await Promise.all([readHead(file.path), readTail(file.path)]).then(([head, tail]) => ({ ...head, ...tail }))
    : await readExternalHead(file)
  headCache.set(file.path, { mtimeMs: file.mtimeMs, size: file.size, value })
  return value
}

/** 作業ディレクトリを含む登録リポジトリを返す。入れ子のときは最も深い（長い）パスを採る */
export function matchRepository(cwd: string, repositories: Repository[]): Repository | null {
  if (!cwd) return null
  let best: Repository | null = null
  for (const repo of repositories) {
    if (cwd === repo.path || cwd.startsWith(repo.path + sep)) {
      if (!best || repo.path.length > best.path.length) best = repo
    }
  }
  return best
}

async function countSubagents(file: SessionFile): Promise<number> {
  try {
    const names = await readdir(join(file.projectDir, file.id, 'subagents'))
    return names.filter((n) => AGENT_FILE_PATTERN.test(n)).length
  } catch {
    return 0
  }
}

/**
 * 最終更新と実行中の判定。ファイルの更新時刻は、セッションを開いただけでもタイトルなどのメタデータの書き直しで進むため使わず、
 * 最後のイベント（発言・ツール呼び出し）の時刻を使う。読めないときだけ、ファイルの更新時刻で代用する。
 */
export function resolveActivity(lastEventAt: string, mtimeMs: number, now: number): { lastActivityAt: string; endedAt: string; status: 'running' | 'idle' } {
  const parsed = Date.parse(lastEventAt)
  const ms = Number.isNaN(parsed) ? mtimeMs : parsed
  const iso = new Date(ms).toISOString()
  return { lastActivityAt: iso, endedAt: iso, status: now - ms < RUNNING_WINDOW_MS ? 'running' : 'idle' }
}

async function toSummary(file: SessionFile, repositories: Repository[]): Promise<SessionSummary> {
  const head = await loadHead(file)
  const repo = matchRepository(head.cwd, repositories)
  const firstPrompt = safeText(head.firstPrompt, 300).text
  return {
    id: file.id,
    source: file.source,
    project: head.cwd || file.projectDir.split(sep).pop() || '',
    cwd: head.cwd,
    gitBranch: head.gitBranch,
    title: safeText(
      head.title || (head.scheduledTask ? `スケジュール実行: ${head.scheduledTask}` : firstPrompt.split('\n')[0]) || file.id,
      120,
    ).text,
    firstPrompt,
    startedAt: head.startedAt,
    ...resolveActivity(head.endedAt, file.mtimeMs, Date.now()),
    sizeBytes: file.size,
    entrypoint: head.entrypoint,
    repositoryId: repo?.id ?? null,
    isWorktree: head.cwd.includes(`${sep}.claude${sep}worktrees${sep}`),
    subagentCount: await countSubagents(file),
    scheduledTask: head.scheduledTask || null,
  }
}

/** 同時に開くファイル数を抑えながら変換する（数百件の jsonl を一度に開かないため） */
async function mapPool<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let next = 0
  const worker = async () => {
    while (next < items.length) {
      const i = next++
      results[i] = await fn(items[i]!)
    }
  }
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker))
  return results
}

/** period を渡すとそれを使い、無いときは直近 days 日（0 = すべて） */
export async function listSessions(options: { days?: number; period?: ResolvedPeriod; repositories: Repository[]; includeChat?: boolean }): Promise<SessionSummary[]> {
  const period = options.period ?? resolvePeriod({ days: String(options.days ?? 30) }, 30)
  const files = (await listSessionFiles({ includeChat: options.includeChat })).filter((f) => f.mtimeMs >= period.since)
  const summaries = await mapPool(files, 12, (f) => toSummary(f, options.repositories))
  // ファイルの更新時刻は、最後のイベントより新しいことがある（メタデータの書き直し）。期間より前に終わったセッションは、ここで外す。
  // 範囲指定のときは、期間より後に始まったセッションも外す（開始は中身を読むまで分からない）
  const inPeriod = period.custom
    ? summaries.filter((s) => overlapsPeriod(period, s.startedAt, s.lastActivityAt))
    : summaries.filter((s) => Date.parse(s.lastActivityAt) >= period.since)
  return inPeriod.sort((a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt))
}

async function findSessionFile(id: string): Promise<SessionFile | null> {
  if (!ID_PATTERN.test(id)) return null
  // 画面からのリンクは Code・Chat のどちらもあり得る。Code に無いときだけ、数の多い Chat を探す
  const code = (await listSessionFiles()).find((f) => f.id === id)
  if (code) return code
  return (await listSessionFiles({ includeChat: true })).find((f) => f.id === id) ?? null
}

async function readSubagents(file: SessionFile): Promise<Array<SubagentInfo>> {
  const dir = join(file.projectDir, file.id, 'subagents')
  let names: string[]
  try {
    names = await readdir(dir)
  } catch {
    return []
  }
  const agents: SubagentInfo[] = []
  for (const name of names.filter((n) => AGENT_FILE_PATTERN.test(n))) {
    try {
      const [s, metaRaw] = await Promise.all([
        stat(join(dir, name)),
        readFile(join(dir, name.replace(/\.jsonl$/, '.meta.json')), 'utf8').catch(() => '{}'),
      ])
      const meta = JSON.parse(metaRaw)
      let startedAt = ''
      for await (const e of readJsonl(join(dir, name), (l) => l.includes('"timestamp"'))) {
        startedAt = e.timestamp ?? ''
        break
      }
      agents.push({
        file: name,
        agentType: meta.agentType ?? 'unknown',
        description: safeText(meta.description ?? '', 200).text,
        toolUseId: meta.toolUseId ?? '',
        finished: Boolean(meta.finished),
        startedAt,
        lastActivityAt: new Date(s.mtimeMs).toISOString(),
      })
    } catch {
      // 読めないサブエージェントは一覧から外す
    }
  }
  return agents.sort((a, b) => a.lastActivityAt.localeCompare(b.lastActivityAt))
}

async function loadTranscript(source: SessionSource, path: string, mtimeMs: number, size: number, agentFiles: Map<string, string>) {
  const cached = detailCache.get(path)
  if (cached && cached.mtimeMs === mtimeMs && cached.size === size) return cached.value
  let entries: any[] = []
  if (isClaudeSource(source)) for await (const e of readJsonl(path)) entries.push(e)
  else entries = (await readExternal(source, path)).events
  const value = buildTranscript(entries, { agentFiles })
  detailCache.set(path, { mtimeMs, size, value })
  while (detailCache.size > DETAIL_CACHE_LIMIT) detailCache.delete(detailCache.keys().next().value!)
  return value
}

/** セッションの記録を開く。サブエージェントのログを指定したときは、そちらを開く */
async function openTranscript(id: string, agentFile: string | undefined) {
  const file = await findSessionFile(id)
  if (!file) return null
  if (agentFile && !AGENT_FILE_PATTERN.test(agentFile)) return null

  const subagents = await readSubagents(file)
  const agentFiles = new Map(subagents.filter((a) => a.toolUseId).map((a) => [a.toolUseId, a.file]))
  const target = agentFile ? join(file.projectDir, file.id, 'subagents', agentFile) : file.path
  let s
  try {
    // path が `ファイル#会話のID` のときは、ファイル本体の状態を見る
    s = await stat(isClaudeSource(file.source) ? target : target.split('#')[0]!)
  } catch {
    return null
  }
  return { file, subagents, transcript: await loadTranscript(file.source, target, s.mtimeMs, s.size, agentFiles) }
}

/** そのセッション（またはサブエージェント）で送ったプロンプトを、全件返す */
export async function getSessionPrompts(id: string, agentFile?: string): Promise<SessionPrompts | null> {
  const opened = await openTranscript(id, agentFile)
  return opened ? buildPromptList(opened.transcript.turns) : null
}

export async function getSessionDetail(
  id: string,
  options: { agentFile?: string; limit: number; repositories: Repository[] },
): Promise<SessionDetail | null> {
  const opened = await openTranscript(id, options.agentFile)
  if (!opened) return null
  const { file, subagents, transcript } = opened
  const summary = await toSummary(file, options.repositories)
  const turns = transcript.turns.slice(-options.limit)

  return {
    summary,
    stats: transcript.stats,
    plan: transcript.plan,
    turns,
    totalTurns: transcript.turns.length,
    subagents,
    agentFile: options.agentFile ?? null,
  }
}
