import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { BackgroundJob, ChatRun, ScheduleInfo, ScheduleSource, ScheduledOverview, ScheduledTask, SessionSummary } from '~~/shared/types'
import { jobsDir, scheduledTasksDir } from './paths'
import { redact, safeText } from './redact'
import { computeHealth, type RunTime } from './schedule-health'
import { listChatRuns, readScheduleStore } from './schedule-store'

/** SKILL.md の先頭にある `---` で囲まれた frontmatter と本文に分ける */
export function parseSkill(raw: string): { meta: Record<string, string>; body: string } {
  const match = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/)
  if (!match) return { meta: {}, body: raw }
  const meta: Record<string, string> = {}
  for (const line of match[1]!.split('\n')) {
    const i = line.indexOf(':')
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
  return { meta, body: match[2]! }
}

type TaskDefinition = Omit<ScheduledTask, 'runs' | 'chatRuns' | 'runCount' | 'health'>

async function readDefinition(
  source: ScheduleSource,
  id: string,
  file: string,
  schedule: ScheduleInfo | null,
  displayName: string | null,
): Promise<TaskDefinition | null> {
  try {
    const [raw, s] = await Promise.all([readFile(file, 'utf8'), stat(file)])
    const { meta, body } = parseSkill(raw)
    const trimmed = body.trim()
    const safeBody = redact(trimmed)
    const safeDescription = redact(meta.description ?? '')
    const name = meta.name || id
    return {
      source,
      id,
      name,
      displayName: displayName ?? name,
      description: safeDescription,
      // 共有でそのままコピーされるため、本文は切り詰めない
      body: safeBody,
      redacted: safeBody !== trimmed || safeDescription !== (meta.description ?? ''),
      updatedAt: new Date(s.mtimeMs).toISOString(),
      schedule,
    }
  } catch {
    // SKILL.md が読めないものは対象外
    return null
  }
}

/** Code のタスク: ~/.claude/scheduled-tasks の定義に、アプリの登録状態（cron・有効/無効）を重ねる */
async function listCodeDefinitions(): Promise<TaskDefinition[]> {
  const root = scheduledTasksDir()
  let dirs: string[]
  try {
    dirs = await readdir(root)
  } catch {
    return []
  }
  const stored = new Map((await readScheduleStore('code')).map((s) => [s.id, s]))
  const tasks = await Promise.all(
    dirs.map((dir) => {
      const reg = stored.get(dir)
      return readDefinition('code', dir, join(root, dir, 'SKILL.md'), reg?.info ?? null, reg?.displayName ?? null)
    }),
  )
  return tasks.filter((t): t is TaskDefinition => t !== null)
}

/** Chat のタスク: 登録ファイルが定義（SKILL.md）の場所も持っている。定義が読めなくても登録状態は出す */
async function listChatDefinitions(): Promise<TaskDefinition[]> {
  const stored = await readScheduleStore('chat')
  return Promise.all(
    stored.map(
      async (reg) =>
        (await readDefinition('chat', reg.id, reg.filePath, reg.info, reg.displayName)) ?? {
          source: 'chat' as const,
          id: reg.id,
          name: reg.id,
          displayName: reg.displayName,
          description: '',
          body: '',
          redacted: false,
          updatedAt: reg.info.lastRunAt ?? '',
          schedule: reg.info,
        },
    ),
  )
}

/** 有効なものを先に、その中では定義の更新が新しい順 */
const byActivity = (a: TaskDefinition, b: TaskDefinition) =>
  Number(b.schedule?.enabled ?? false) - Number(a.schedule?.enabled ?? false) || b.updatedAt.localeCompare(a.updatedAt)

export async function listScheduledTasks(): Promise<TaskDefinition[]> {
  const [code, chat] = await Promise.all([listCodeDefinitions(), listChatDefinitions()])
  return [...code.sort(byActivity), ...chat.sort(byActivity)]
}

export async function listJobs(): Promise<BackgroundJob[]> {
  const root = jobsDir()
  let dirs: string[]
  try {
    dirs = await readdir(root)
  } catch {
    return []
  }
  const jobs: BackgroundJob[] = []
  for (const dir of dirs) {
    const file = join(root, dir, 'state.json')
    try {
      const [raw, s] = await Promise.all([readFile(file, 'utf8'), stat(file)])
      const state = JSON.parse(raw)
      jobs.push({
        id: dir,
        state: String(state.state ?? 'unknown'),
        detail: safeText(String(state.detail ?? ''), 400).text,
        needs: state.needs ? safeText(String(state.needs), 400).text : null,
        result: state.output?.result ? safeText(String(state.output.result), 600).text : null,
        tokens: Number(state.tokens ?? 0),
        updatedAt: new Date(s.mtimeMs).toISOString(),
        template: String(state.template ?? ''),
      })
    } catch {
      // state.json が無い・壊れているジョブは対象外
    }
  }
  return jobs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

const RUNS_PER_TASK = 10
/** 「予定どおり動いたか」を見る期間。長いと、無効だった期間まで未実行に数えてしまう */
const HEALTH_WINDOW_DAYS = 14

const healthOf = (t: TaskDefinition, runs: RunTime[], now: Date) =>
  t.schedule?.enabled && t.schedule.cron ? computeHealth(t.schedule.cron, runs, now, HEALTH_WINDOW_DAYS, t.schedule.createdAt) : null

const startOf = (s: SessionSummary) => s.startedAt || s.lastActivityAt

/**
 * セッションの記録から、タスクごとの実行履歴を組み立てる。
 * タスクはディレクトリ名（id）か frontmatter の name のどちらでも突き合わせる。
 * 定義が見つからない実行は、見落とさないよう unmatchedRuns に分けて返す。
 */
export function attachRuns(
  tasks: TaskDefinition[],
  sessions: SessionSummary[],
  chatRuns: Map<string, ChatRun[]> = new Map(),
  now = new Date(),
): { tasks: ScheduledTask[]; unmatchedRuns: SessionSummary[] } {
  const byName = new Map<string, SessionSummary[]>()
  for (const s of sessions) {
    if (!s.scheduledTask) continue
    byName.set(s.scheduledTask, [...(byName.get(s.scheduledTask) ?? []), s])
  }

  const used = new Set<string>()
  const withRuns = tasks.map((t): ScheduledTask => {
    if (t.source === 'chat') {
      const runs = chatRuns.get(t.id) ?? []
      return { ...t, runs: [], chatRuns: runs.slice(0, RUNS_PER_TASK), runCount: runs.length, health: healthOf(t, runs, now) }
    }
    const runs = [...new Set([...(byName.get(t.id) ?? []), ...(byName.get(t.name) ?? [])])].sort((a, b) =>
      startOf(b).localeCompare(startOf(a)),
    )
    for (const key of [t.id, t.name]) used.add(key)
    const times = runs.map((r) => ({ id: r.id, startedAt: startOf(r), endedAt: r.endedAt }))
    return { ...t, runs: runs.slice(0, RUNS_PER_TASK), chatRuns: [], runCount: runs.length, health: healthOf(t, times, now) }
  })

  // Chat のタスクと同じ名前で Code 側に実行が混ざることはないが、Chat 定義の名前は「未突き合わせ」から外しておく
  for (const t of tasks) if (t.source === 'chat') for (const key of [t.id, t.name]) used.add(key)
  const unmatchedRuns = [...byName]
    .filter(([name]) => !used.has(name))
    .flatMap(([, runs]) => runs)
    .sort((a, b) => startOf(b).localeCompare(startOf(a)))
  return { tasks: withRuns, unmatchedRuns }
}

export async function buildScheduledOverview(sessions: SessionSummary[], windowDays: number): Promise<ScheduledOverview> {
  const [tasks, jobs, chatRuns] = await Promise.all([listScheduledTasks(), listJobs(), listChatRuns(windowDays)])
  const { tasks: withRuns, unmatchedRuns } = attachRuns(tasks, sessions, chatRuns)
  return { tasks: withRuns, jobs, unmatchedRuns, runsWindowDays: windowDays }
}
