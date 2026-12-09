import type { FailureStat, InsightsReport, McpStat, RepeatedPrompt, SkillStat, UnusedSkill } from '~~/shared/types'
import type { ResolvedPeriod } from '~~/shared/utils/period'
import { containsDay, toDay } from '~~/shared/utils/period'
import type { FactSet } from './analysis'

/** 同じ依頼とみなして数え始める回数 */
const MIN_REPEAT = 3
/** 先頭から何文字を「同じ依頼」の判定に使うか */
const KEY_LENGTH = 36
/** 短すぎる入力（「はい」「続けて」など）は依頼として数えない */
const MIN_KEY_LENGTH = 8
/** 決まった時間帯とみなす、最頻の時間帯（前後 1 時間を含む）の割合 */
const REGULAR_SHARE = 0.7

/** 日付・番号・URL・パスなど、毎回変わる部分を落として、同じ依頼を同じ文字列にする */
export function promptKey(text: string): string {
  return text
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, 'URL')
    .replace(/(?:~|\.{0,2})\/[\w./@-]+/g, 'PATH')
    .replace(/#?\d+(?:[-/:.]\d+)*/g, '#')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, KEY_LENGTH)
}

/** 会話が長くなったときに自動で入る要約の依頼。人が書いた依頼ではない */
const CONTINUATION = /^this session is being continued/i

const hourOf = (ts: string) => new Date(ts).getHours()

/** 依頼の時刻が、ある時間帯（前後 1 時間）に集中しているか */
export function isRegularHour(timestamps: string[]): boolean {
  const hours = timestamps.map(hourOf).filter((h) => !Number.isNaN(h))
  if (hours.length === 0) return false
  let best = 0
  for (let h = 0; h < 24; h++) {
    const near = hours.filter((x) => Math.min(Math.abs(x - h), 24 - Math.abs(x - h)) <= 1).length
    best = Math.max(best, near)
  }
  return best / hours.length >= REGULAR_SHARE
}

export function buildRepeatedPrompts(set: FactSet, period: ResolvedPeriod): RepeatedPrompt[] {
  const groups = new Map<string, { texts: string[]; ts: string[]; ids: Set<string> }>()
  for (const s of set.sessions) {
    // スケジュール実行の入力は、すでにスケジュール化されているので除く
    if (s.scheduledTask) continue
    const facts = set.facts.get(s.id)
    if (!facts) continue
    for (const d of facts.docs) {
      if (d.k !== 'prompt' || d.t.startsWith('<') || CONTINUATION.test(d.t)) continue
      if (!Number.isNaN(Date.parse(d.ts)) && !containsDay(period, toDay(Date.parse(d.ts)))) continue
      const key = promptKey(d.t)
      if (key.length < MIN_KEY_LENGTH) continue
      const g = groups.get(key) ?? { texts: [], ts: [], ids: new Set<string>() }
      g.texts.push(d.t)
      g.ts.push(d.ts)
      g.ids.add(s.id)
      groups.set(key, g)
    }
  }
  const result: RepeatedPrompt[] = []
  for (const g of groups.values()) {
    if (g.texts.length < MIN_REPEAT) continue
    const days = new Set(g.ts.map((t) => toDay(Date.parse(t))).filter((d) => d !== 'NaN-NaN-NaN'))
    result.push({
      sample: g.texts[0]!,
      count: g.texts.length,
      sessions: g.ids.size,
      days: days.size,
      lastTs: [...g.ts].sort().at(-1)!,
      suggestion: days.size >= MIN_REPEAT && isRegularHour(g.ts) ? 'schedule' : 'skill',
      examples: [...new Set(g.texts)].slice(0, 3),
    })
  }
  return result.sort((a, b) => b.count - a.count || b.lastTs.localeCompare(a.lastTs))
}

/** このマシンに定義があるスキル・コマンド */
export interface InstalledSkill {
  name: string
  kind: 'skill' | 'command'
  /** `~/.claude`（ユーザー共通）またはリポジトリ名 */
  origin: string
}

/** `plugin:skill` のようにプラグイン名が付いた呼び出しでも、定義済みの名前と照合できるようにする */
const bare = (name: string) => name.split(':').at(-1)!

export function buildSkills(set: FactSet, installed: InstalledSkill[]): { skills: SkillStat[]; unused: UnusedSkill[] } {
  const stats = new Map<string, SkillStat>()
  const known = new Set(installed.flatMap((i) => [i.name, bare(i.name)]))
  for (const s of set.sessions) {
    const facts = set.facts.get(s.id)
    if (!facts) continue
    const counted = new Set<string>()
    for (const [key, n] of Object.entries(facts.skills ?? {})) {
      const [kind, ...rest] = key.split(':') as ['skill' | 'command', ...string[]]
      const name = rest.join(':')
      // スキルは Skill ツールでもスラッシュコマンドでも呼ばれるので、同じ名前は 1 行にまとめる
      const e = stats.get(name) ?? { name, kind, count: 0, sessions: 0, found: known.has(name) || known.has(bare(name)) }
      if (kind === 'skill') e.kind = 'skill'
      e.count += n
      if (!counted.has(name)) e.sessions++
      counted.add(name)
      stats.set(name, e)
    }
  }
  const skills = [...stats.values()].sort((a, b) => b.count - a.count)
  const used = new Set(skills.flatMap((s) => [s.name, bare(s.name)]))
  // 同じ名前の定義は、置き場所だけを足して 1 行にまとめる
  const unusedByName = new Map<string, UnusedSkill>()
  for (const i of installed) {
    if (used.has(i.name) || used.has(bare(i.name))) continue
    const e = unusedByName.get(i.name) ?? { name: i.name, kind: i.kind, origins: [] }
    if (i.kind === 'skill') e.kind = 'skill'
    if (!e.origins.includes(i.origin)) e.origins.push(i.origin)
    unusedByName.set(i.name, e)
  }
  const unused = [...unusedByName.values()].sort((a, b) => a.name.localeCompare(b.name))
  return { skills, unused }
}

export function buildFailures(set: FactSet): FailureStat[] {
  const stats = new Map<string, FailureStat & { ids: Set<string> }>()
  for (const s of set.sessions) {
    const facts = set.facts.get(s.id)
    if (!facts) continue
    for (const [raw, e] of Object.entries(facts.errors ?? {})) {
      const key = raw.replace(/\|denied$/, '')
      const id = `${key}|${e.denied}`
      const category = key.startsWith('mcp__') ? 'mcp' : key.startsWith('Bash: ') ? 'bash' : 'other'
      const cur = stats.get(id) ?? { key, count: 0, sessions: 0, sample: e.sample, denied: e.denied, category, ids: new Set<string>() }
      cur.count += e.count
      cur.ids.add(s.id)
      stats.set(id, cur)
    }
  }
  return [...stats.values()]
    .map(({ ids, ...rest }) => ({ ...rest, sessions: ids.size }))
    .sort((a, b) => b.count - a.count)
}

export function buildMcp(set: FactSet): McpStat[] {
  const stats = new Map<string, McpStat>()
  for (const s of set.sessions) {
    const facts = set.facts.get(s.id)
    if (!facts) continue
    for (const [server, v] of Object.entries(facts.mcp ?? {})) {
      const e = stats.get(server) ?? { server, calls: 0, errors: 0, sessions: 0 }
      e.calls += v.calls
      e.errors += v.errors
      e.sessions++
      stats.set(server, e)
    }
  }
  return [...stats.values()].sort((a, b) => b.calls - a.calls)
}

export function buildInsights(set: FactSet, period: ResolvedPeriod, installed: InstalledSkill[]): InsightsReport {
  const { skills, unused } = buildSkills(set, installed)
  return {
    days: period.days,
    from: period.from,
    to: period.to,
    sessions: set.sessions.length,
    scheduledSessions: set.sessions.filter((s) => s.scheduledTask).length,
    repeatedPrompts: buildRepeatedPrompts(set, period),
    skills,
    unusedSkills: unused,
    failures: buildFailures(set),
    mcp: buildMcp(set),
  }
}
