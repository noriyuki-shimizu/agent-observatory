import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type {
  BashPrefixStat,
  DenyRuleSet,
  FailedCall,
  DocKind,
  PermissionReport,
  Repository,
  SearchHit,
  SearchResult,
  SessionSource,
  SessionSummary,
  TimelineData,
  TokenUsage,
  UsageBucket,
  UsageOverview,
} from '~~/shared/types'
import { isClaudeSource, SOURCE_LABEL } from '~~/shared/utils/source'
import { containsDay, toDay, type ResolvedPeriod } from '~~/shared/utils/period'
import { bashPrefixes as commandPrefixes, loadAllFacts, type SessionFacts } from './facts'
import { claudeDir } from './paths'
import { listSessionFiles, listSessions } from './sessions'
import { emptyUsage } from './transcript'

export interface FactSet {
  sessions: SessionSummary[]
  facts: Map<string, SessionFacts>
}

/** 期間内のセッションと、その事実（使用量・検索・権限の元データ）を用意する */
export async function loadFactSet(period: ResolvedPeriod, repositories: Repository[], options: { includeChat?: boolean } = {}): Promise<FactSet> {
  const sessions = await listSessions({ period, repositories, includeChat: options.includeChat })
  const wanted = new Set(sessions.map((s) => s.id))
  const files = (await listSessionFiles({ includeChat: options.includeChat })).filter((f) => wanted.has(f.id))
  const facts = await loadAllFacts(files.map((f) => ({ id: f.id, source: f.source, path: f.path, mtimeMs: f.mtimeMs, size: f.size })))
  return { sessions, facts }
}

/** Claude の記録だけにする（権限の分析・利用の改善は、Claude の設定と道具が前提） */
export function claudeOnly(set: FactSet): FactSet {
  const sessions = set.sessions.filter((s) => isClaudeSource(s.source))
  const ids = new Set(sessions.map((s) => s.id))
  return { sessions, facts: new Map([...set.facts].filter(([id]) => ids.has(id))) }
}

const add = (a: TokenUsage, b: TokenUsage): TokenUsage => ({
  input: a.input + b.input,
  output: a.output + b.output,
  cacheRead: a.cacheRead + b.cacheRead,
  cacheCreate: a.cacheCreate + b.cacheCreate,
  thinking: a.thinking + b.thinking,
})

// ---- 全文検索・逆引き ----

const MAX_HITS = 100

/** 時刻が読めない行は、落とさず残す */
const rowInPeriod = (period: ResolvedPeriod, ts: string) => Number.isNaN(Date.parse(ts)) || containsDay(period, toDay(Date.parse(ts)))

/** period を渡すと、セッションの期間だけでなく、1 行ごとの日付でも絞る（長く続いたセッションから期間外の行を拾わない） */
export function searchFacts(set: FactSet, query: string, kind: DocKind | 'all', source: SessionSource | 'all' = 'all', period?: ResolvedPeriod): SearchResult {
  const byIdAll = new Map(set.sessions.map((s) => [s.id, s]))
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  const hits: SearchHit[] = []
  let total = 0
  if (terms.length > 0) {
    const byId = new Map(set.sessions.map((s) => [s.id, s]))
    for (const [id, facts] of set.facts) {
      const s = byId.get(id)
      if (!s || (source !== 'all' && s.source !== source)) continue
      for (const d of facts.docs) {
        if (kind !== 'all' && d.k !== kind) continue
        if (period && !rowInPeriod(period, d.ts)) continue
        const haystack = d.t.toLowerCase()
        if (!terms.every((t) => haystack.includes(t))) continue
        total++
        hits.push({
          kind: d.k,
          text: d.t,
          ts: d.ts,
          context: d.k === 'prompt' ? '' : d.c,
          session: {
            id: s.id,
            source: s.source,
            title: s.title,
            cwd: s.cwd,
            gitBranch: s.gitBranch,
            scheduledTask: s.scheduledTask,
            startedAt: s.startedAt,
            repositoryId: s.repositoryId,
          },
        })
      }
    }
  }
  hits.sort((a, b) => b.ts.localeCompare(a.ts))
  const searched = [...set.facts.keys()].filter((id) => source === 'all' || byIdAll.get(id)?.source === source).length
  return { query, kind, source, hits: hits.slice(0, MAX_HITS), total, sessionsSearched: searched }
}

// ---- 使用量 ----

function bucketsOf(map: Map<string, { label: string; usage: TokenUsage; ids: Set<string>; sources?: Set<SessionSource> }>): UsageBucket[] {
  return [...map]
    .map(([key, v]) => ({ key, label: v.label, usage: v.usage, sessions: v.ids.size, ...(v.sources ? { sources: [...v.sources] } : {}) }))
    .sort((a, b) => b.usage.output + b.usage.input + b.usage.cacheCreate - (a.usage.output + a.usage.input + a.usage.cacheCreate))
}

export function buildUsage(set: FactSet, period: ResolvedPeriod, repositories: Repository[]): UsageOverview {
  // セッションは期間の前後にまたがることがあるので、応答の日付で期間に絞る（from / to が空なら下限・上限なし）
  const inPeriod = (date: string) => containsDay(period, date)
  const byDay = new Map<string, { label: string; usage: TokenUsage; ids: Set<string> }>()
  const byModel = new Map<string, { label: string; usage: TokenUsage; ids: Set<string>; sources?: Set<SessionSource> }>()
  const byService = new Map<string, { label: string; usage: TokenUsage; ids: Set<string>; sources?: Set<SessionSource> }>()
  const byRepo = new Map<string, { label: string; usage: TokenUsage; ids: Set<string> }>()
  const byTask = new Map<string, { label: string; usage: TokenUsage; ids: Set<string> }>()
  const repoName = new Map(repositories.map((r) => [r.id, r.name]))
  let total = emptyUsage()
  let scheduled = emptyUsage()
  let interactive = emptyUsage()
  const top: UsageOverview['topSessions'] = []

  const bump = (map: typeof byModel, key: string, label: string, usage: TokenUsage, id: string, source?: SessionSource) => {
    const e = map.get(key) ?? { label, usage: emptyUsage(), ids: new Set<string>() }
    e.usage = add(e.usage, usage)
    e.ids.add(id)
    if (source) (e.sources ??= new Set()).add(source)
    map.set(key, e)
  }

  for (const s of set.sessions) {
    const facts = set.facts.get(s.id)
    if (!facts) continue
    const inRange = Object.entries(facts.usage).filter(([key]) => inPeriod(key.split('|')[0]!))
    if (inRange.length === 0) continue
    const usage = inRange.reduce((acc, [, u]) => add(acc, u), emptyUsage())
    total = add(total, usage)
    if (s.scheduledTask) scheduled = add(scheduled, usage)
    else interactive = add(interactive, usage)
    for (const [key, u] of inRange) {
      const [date, model] = key.split('|') as [string, string]
      bump(byDay, date, date, u, s.id)
      bump(byModel, model, model, u, s.id, s.source)
    }
    bump(byService, s.source, SOURCE_LABEL[s.source], usage, s.id, s.source)
    bump(byRepo, s.repositoryId ?? '-', s.repositoryId ? (repoName.get(s.repositoryId) ?? s.repositoryId) : '（未登録のディレクトリ）', usage, s.id)
    if (s.scheduledTask) bump(byTask, s.scheduledTask, s.scheduledTask, usage, s.id)
    top.push({ id: s.id, source: s.source, title: s.title, scheduledTask: s.scheduledTask, usage })
  }
  top.sort((a, b) => b.usage.output + b.usage.cacheCreate + b.usage.input - (a.usage.output + a.usage.cacheCreate + a.usage.input))

  return {
    days: period.days,
    from: period.from,
    to: period.to,
    sessions: new Set(byDay.size ? [...byDay.values()].flatMap((v) => [...v.ids]) : []).size,
    total,
    byDay: bucketsOf(byDay).sort((a, b) => a.key.localeCompare(b.key)),
    byModel: bucketsOf(byModel),
    byService: bucketsOf(byService),
    byRepository: bucketsOf(byRepo),
    byScheduledTask: bucketsOf(byTask),
    scheduled,
    interactive,
    topSessions: top.slice(0, 10),
  }
}

// ---- 権限 ----

/** 許可リストに入れる前に、人が中身を確認すべき破壊的な操作になり得るコマンド */
const RISKY = new Set(['rm', 'sudo', 'chmod', 'chown', 'dd', 'kill', 'killall', 'mv', 'curl', 'wget', 'ssh', 'scp', 'git push', 'git reset', 'git clean', 'gh pr merge', 'docker rm', 'kubectl delete', 'aws'])

/** 許可ルール（`Bash(git status:*)`・`Bash(git *)`・`Bash`）が、このコマンド先頭部分を通すか */
export function ruleAllows(rules: string[], prefix: string): boolean {
  for (const rule of rules) {
    if (rule === 'Bash') return true
    const m = rule.match(/^Bash\((.*)\)$/)
    if (!m) continue
    const pattern = m[1]!.replace(/:\*$/, '').replace(/\s*\*$/, '').trim()
    if (pattern === '' || prefix === pattern || prefix.startsWith(`${pattern} `)) return true
  }
  return false
}

export async function readAllowRules(): Promise<{ rules: string[]; readable: boolean }> {
  try {
    const settings = JSON.parse(await readFile(join(claudeDir(), 'settings.json'), 'utf8'))
    const allow = settings?.permissions?.allow
    return { rules: Array.isArray(allow) ? allow.filter((r: unknown): r is string => typeof r === 'string') : [], readable: true }
  } catch {
    return { rules: [], readable: false }
  }
}

/** 画面に返す拒否・エラーの件数の上限。これを超えたら古いものから落とす */
const FAILED_RETURN_MAX = 5000

export function buildPermissions(
  set: FactSet,
  period: ResolvedPeriod,
  allow: { rules: string[]; readable: boolean },
  extra: { repositories?: Repository[]; denyRules?: DenyRuleSet[] } = {},
): PermissionReport {
  const tools = new Map<string, number>()
  const prefixes = new Map<string, { count: number; ids: Set<string> }>()
  const failed: FailedCall[] = []
  const pre = new Map<string, { count: number; ids: Set<string> }>()
  let deniedTotal = 0
  let truncated = false
  for (const s of set.sessions) {
    const f = set.facts.get(s.id)
    if (!f) continue
    for (const [name, n] of Object.entries(f.toolCounts)) tools.set(name, (tools.get(name) ?? 0) + n)
    for (const [p, n] of Object.entries(f.bashPrefixes)) {
      const e = prefixes.get(p) ?? { count: 0, ids: new Set<string>() }
      e.count += n
      e.ids.add(s.id)
      prefixes.set(p, e)
    }
    deniedTotal += f.deniedCount
    if ((f.failedCount ?? 0) > (f.failed ?? []).length) truncated = true
    for (const d of f.failed ?? []) {
      failed.push({ ...d, sessionId: s.id, sessionTitle: s.title, repositoryId: s.repositoryId })
      if (d.cause !== 'preapproved' || d.tool !== 'Bash') continue
      for (const p of new Set(commandPrefixes(d.summary))) {
        const e = pre.get(p) ?? { count: 0, ids: new Set<string>() }
        e.count++
        e.ids.add(s.id)
        pre.set(p, e)
      }
    }
  }
  const bashPrefixes: BashPrefixStat[] = [...prefixes]
    .map(([prefix, e]) => ({
      prefix,
      count: e.count,
      sessions: e.ids.size,
      allowed: ruleAllows(allow.rules, prefix),
      risky: RISKY.has(prefix) || RISKY.has(prefix.split(' ')[0]!),
    }))
    .sort((a, b) => b.count - a.count)
  return {
    days: period.days,
    from: period.from,
    to: period.to,
    sessions: set.facts.size,
    toolCounts: [...tools].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
    bashPrefixes: bashPrefixes.slice(0, 60),
    failed: failed.sort((a, b) => b.ts.localeCompare(a.ts)).slice(0, FAILED_RETURN_MAX),
    failedTruncated: truncated || failed.length > FAILED_RETURN_MAX,
    deniedTotal,
    repositories: (extra.repositories ?? []).map((r) => ({ id: r.id, name: r.name })),
    denyRules: extra.denyRules ?? [],
    preapprovedBash: [...pre]
      .map(([prefix, e]) => ({ prefix, count: e.count, sessions: e.ids.size, allowed: ruleAllows(allow.rules, prefix), risky: RISKY.has(prefix) || RISKY.has(prefix.split(' ')[0]!) }))
      .sort((a, b) => b.count - a.count),
    allowRules: allow.rules,
    settingsReadable: allow.readable,
  }
}

// ---- タイムライン ----

/** 同時に動いていたセッション数の最大値と、その時刻 */
export function peakConcurrency(intervals: { start: number; end: number }[]): { peak: number; at: number } {
  const events: [number, number][] = []
  for (const i of intervals) {
    if (Number.isNaN(i.start) || Number.isNaN(i.end)) continue
    events.push([i.start, 1], [Math.max(i.end, i.start), -1])
  }
  // 同時刻なら終了を先に処理し、「ちょうど入れ替わった」ものを重なりに数えない
  events.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  let current = 0
  let peak = 0
  let at = 0
  for (const [t, d] of events) {
    current += d
    if (current > peak) {
      peak = current
      at = t
    }
  }
  return { peak, at }
}

export async function buildTimeline(hours: number, includeScheduled: boolean, repositories: Repository[], now = Date.now()): Promise<TimelineData> {
  const from = now - hours * 3_600_000
  const all = await listSessions({ days: Math.ceil(hours / 24) + 1, repositories })
  const sessions = all
    .filter((s) => (includeScheduled || !s.scheduledTask) && Date.parse(s.endedAt) >= from && Date.parse(s.startedAt || s.endedAt) <= now)
    .sort((a, b) => (a.startedAt || a.endedAt).localeCompare(b.startedAt || b.endedAt))
  const { peak, at } = peakConcurrency(sessions.map((s) => ({ start: Date.parse(s.startedAt || s.endedAt), end: Date.parse(s.endedAt) })))
  return { from: new Date(from).toISOString(), to: new Date(now).toISOString(), sessions, peakConcurrent: peak, peakAt: peak ? new Date(at).toISOString() : '' }
}
