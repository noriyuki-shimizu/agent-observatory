import { readdir, readFile, stat } from 'node:fs/promises'
import { basename, isAbsolute, join } from 'node:path'
import type { ChatRun, ScheduleInfo, ScheduleSource } from '~~/shared/types'
import { nextCronRun } from './cron'
import { claudeAppDir } from './paths'
import { safeText } from './redact'

/** アプリの登録ファイルを置いているディレクトリ名 */
const STORE_DIR: Record<ScheduleSource, string> = {
  code: 'claude-code-sessions',
  chat: 'local-agent-mode-sessions',
}

export interface StoredSchedule {
  source: ScheduleSource
  id: string
  displayName: string
  /** SKILL.md の場所。Chat のタスクは ~/.claude の外（~/Claude/Scheduled）にある */
  filePath: string
  info: ScheduleInfo
  /** タスクを実行する作業ディレクトリ。登録ファイルに無ければ null */
  cwd: string | null
  useWorktree: boolean
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const iso = (v: unknown): string | null => {
  if (typeof v !== 'string') return null
  const t = Date.parse(v)
  return Number.isNaN(t) ? null : new Date(t).toISOString()
}

/** `<root>/<組織>/<アカウント>` のディレクトリを全部挙げる（アカウントが複数あっても読めるように） */
export async function accountDirs(source: ScheduleSource): Promise<string[]> {
  const root = join(claudeAppDir(), STORE_DIR[source])
  const result: string[] = []
  try {
    for (const org of await readdir(root)) {
      try {
        for (const acct of await readdir(join(root, org))) result.push(join(root, org, acct))
      } catch {
        // ファイルなど、ディレクトリでないものは飛ばす
      }
    }
  } catch {
    // アプリが無い環境（macOS 以外など）では登録状態なしとして扱う
  }
  return result
}

export function toStoredSchedule(source: ScheduleSource, raw: Record<string, unknown>, now: Date): StoredSchedule | null {
  const id = typeof raw.id === 'string' ? raw.id : ''
  const filePath = typeof raw.filePath === 'string' ? raw.filePath : ''
  // 想定外の値で別ファイルを読まないよう、絶対パスの SKILL.md だけを受け付ける
  if (!id || !isAbsolute(filePath) || basename(filePath) !== 'SKILL.md') return null
  const cron = typeof raw.cronExpression === 'string' && raw.cronExpression ? raw.cronExpression : null
  const fireAt = iso(raw.fireAt)
  const enabled = raw.enabled === true
  const movedToCloud = typeof raw.migratedToRemote === 'object' && raw.migratedToRemote !== null
  let nextRunAt: string | null = null
  if (enabled) {
    if (cron) nextRunAt = nextCronRun(cron, now)?.toISOString() ?? null
    else if (fireAt && Date.parse(fireAt) > now.getTime()) nextRunAt = fireAt
  }
  return {
    source,
    id,
    displayName: typeof raw.displayName === 'string' && raw.displayName ? safeText(raw.displayName, 200).text : id,
    filePath,
    cwd: typeof raw.cwd === 'string' && raw.cwd ? raw.cwd : null,
    useWorktree: raw.useWorktree === true,
    info: {
      cron,
      fireAt,
      enabled,
      nextRunAt,
      lastRunAt: iso(raw.lastRunAt),
      createdAt: typeof raw.createdAt === 'number' ? new Date(raw.createdAt).toISOString() : iso(raw.createdAt),
      model: typeof raw.model === 'string' ? raw.model : null,
      movedToCloud,
    },
  }
}

/** アプリの登録ファイル（scheduled-tasks.json）から、スケジュールの登録状態を読む */
export async function readScheduleStore(source: ScheduleSource, now = new Date()): Promise<StoredSchedule[]> {
  const stored: StoredSchedule[] = []
  for (const dir of await accountDirs(source)) {
    try {
      const parsed = JSON.parse(await readFile(join(dir, 'scheduled-tasks.json'), 'utf8')) as { scheduledTasks?: unknown }
      for (const item of Array.isArray(parsed.scheduledTasks) ? parsed.scheduledTasks : []) {
        if (typeof item !== 'object' || item === null) continue
        const s = toStoredSchedule(source, item as Record<string, unknown>, now)
        if (s) stored.push(s)
      }
    } catch {
      // 読めない・壊れているアカウントは飛ばす
    }
  }
  return stored
}

interface CachedChatRun {
  mtimeMs: number
  size: number
  run: (ChatRun & { taskId: string }) | null
}
const chatRunCache = new Map<string, CachedChatRun>()

const RUNNING_WITHIN_MS = 90_000
const READ_CONCURRENCY = 16

/**
 * セッション 1 件のメタデータ（local_*.json、数百 KB）から、スケジュール実行だけを拾う。
 * 全件を毎回読むと重いので、更新日時とサイズが同じなら前回の結果を使う。
 */
async function readChatRun(path: string, mtimeMs: number, size: number): Promise<CachedChatRun['run']> {
  const cached = chatRunCache.get(path)
  if (cached && cached.mtimeMs === mtimeMs && cached.size === size) return cached.run
  let run: CachedChatRun['run'] = null
  try {
    const meta = JSON.parse(await readFile(path, 'utf8')) as Record<string, unknown>
    const taskId = typeof meta.scheduledTaskId === 'string' ? meta.scheduledTaskId : ''
    const created = num(meta.createdAt)
    if (taskId && created !== null) {
      const last = num(meta.lastActivityAt) ?? created
      run = {
        taskId,
        id: String(meta.sessionId ?? basename(path, '.json')),
        startedAt: new Date(created).toISOString(),
        endedAt: new Date(last).toISOString(),
        title: safeText(String(meta.title ?? ''), 200).text,
        model: typeof meta.model === 'string' ? meta.model : '',
        status: Date.now() - mtimeMs < RUNNING_WITHIN_MS ? 'running' : 'idle',
      }
    }
  } catch {
    // 読み書き中や壊れたファイルは、次の更新まで実行なしとして扱う
  }
  chatRunCache.set(path, { mtimeMs, size, run })
  return run
}

/** 直近 `windowDays` 日の Chat 側スケジュール実行を、タスク id ごとに新しい順で返す */
export async function listChatRuns(windowDays: number): Promise<Map<string, ChatRun[]>> {
  const since = Date.now() - windowDays * 86_400_000
  const candidates: { path: string; mtimeMs: number; size: number }[] = []
  for (const dir of await accountDirs('chat')) {
    let names: string[]
    try {
      names = (await readdir(dir)).filter((n) => n.startsWith('local_') && n.endsWith('.json'))
    } catch {
      continue
    }
    for (const name of names) {
      const path = join(dir, name)
      try {
        const s = await stat(path)
        if (s.mtimeMs >= since) candidates.push({ path, mtimeMs: s.mtimeMs, size: s.size })
      } catch {
        // 消えたファイルは飛ばす
      }
    }
  }

  const byTask = new Map<string, ChatRun[]>()
  let next = 0
  const worker = async () => {
    while (next < candidates.length) {
      const c = candidates[next++]!
      const run = await readChatRun(c.path, c.mtimeMs, c.size)
      if (!run) continue
      const { taskId, ...rest } = run
      byTask.set(taskId, [...(byTask.get(taskId) ?? []), rest])
    }
  }
  await Promise.all(Array.from({ length: READ_CONCURRENCY }, worker))
  for (const runs of byTask.values()) runs.sort((a, b) => b.startedAt.localeCompare(a.startedAt))

  // 期間外になったファイルのキャッシュを捨てる
  const live = new Set(candidates.map((c) => c.path))
  for (const key of chatRunCache.keys()) if (!live.has(key)) chatRunCache.delete(key)
  return byTask
}
