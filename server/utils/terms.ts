import type { Repository, TermCategory, TermReport } from '~~/shared/types'
import { addDays, containsDay, parseDay, type ResolvedPeriod } from '~~/shared/utils/period'
import type { FactSet } from './analysis'
import { categoryOf } from './term-categories'

const TERMS_MAX = 50
const FIRST_USED_MAX = 60
const REPOSITORIES_MAX = 12
const TOP_PER_REPOSITORY = 5

/** その日を含む週の月曜日 */
export const weekOf = (day: string) => addDays(day, -(((parseDay(day)?.getDay() ?? 1) + 6) % 7))

interface Group {
  terms: Map<string, number>
  prompts: number
}
const group = (): Group => ({ terms: new Map(), prompts: 0 })
const countOf = (g: Group) => [...g.terms.values()].reduce((a, b) => a + b, 0)
const ranked = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))

/**
 * 自分の依頼に出てきた技術用語を集計する。スケジュール実行の依頼は、毎回同じ文なので除く。
 * set には、「初めて使った日」を調べるために、期間で絞っていない全セッションを渡す。
 */
export function buildTermReport(set: FactSet, period: ResolvedPeriod, repositories: Repository[]): TermReport {
  const repoName = new Map(repositories.map((r) => [r.id, r.name]))
  const total = group()
  const weeks = new Map<string, Group>()
  const repos = new Map<string, Group & { label: string }>()
  const termSessions = new Map<string, number>()
  const firstDay = new Map<string, string>()
  let sessions = 0

  for (const s of set.sessions) {
    if (s.scheduledTask) continue
    const days = set.facts.get(s.id)?.termDays
    if (!days) continue
    const inSession = new Set<string>()
    let used = false
    for (const [day, v] of Object.entries(days)) {
      for (const term of Object.keys(v.terms)) {
        const first = firstDay.get(term)
        if (!first || day < first) firstDay.set(term, day)
      }
      if (!containsDay(period, day)) continue
      used = true
      const week = weeks.get(weekOf(day)) ?? group()
      weeks.set(weekOf(day), week)
      const key = s.repositoryId ?? s.cwd
      const repo = repos.get(key) ?? { ...group(), label: (s.repositoryId && repoName.get(s.repositoryId)) || s.cwd.split('/').pop() || '（場所なし）' }
      repos.set(key, repo)
      for (const g of [total, week, repo]) {
        g.prompts += v.prompts
        for (const [term, n] of Object.entries(v.terms)) g.terms.set(term, (g.terms.get(term) ?? 0) + n)
      }
      for (const term of Object.keys(v.terms)) inSession.add(term)
    }
    if (used) sessions++
    for (const term of inSession) termSessions.set(term, (termSessions.get(term) ?? 0) + 1)
  }

  const categories = new Map<TermCategory, { vocabulary: number; count: number }>()
  for (const [term, n] of total.terms) {
    const category = categoryOf(term)
    const c = categories.get(category) ?? { vocabulary: 0, count: 0 }
    c.vocabulary++
    c.count += n
    categories.set(category, c)
  }

  return {
    days: period.days,
    from: period.from,
    to: period.to,
    sessions,
    prompts: total.prompts,
    vocabulary: total.terms.size,
    count: countOf(total),
    terms: ranked(total.terms)
      .slice(0, TERMS_MAX)
      .map(([term, count]) => ({ term, category: categoryOf(term), count, sessions: termSessions.get(term) ?? 0 })),
    categories: [...categories].map(([category, v]) => ({ category, ...v })).sort((a, b) => b.count - a.count),
    weeks: [...weeks]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([week, g]) => ({ week, vocabulary: g.terms.size, count: countOf(g), prompts: g.prompts })),
    // 期間が「すべて」のときは、全部が「初めて」になるので出さない
    firstUsed: period.from
      ? [...total.terms.keys()]
          .map((term) => ({ term, category: categoryOf(term), day: firstDay.get(term) ?? '' }))
          .filter((t) => containsDay(period, t.day))
          .sort((a, b) => b.day.localeCompare(a.day) || a.term.localeCompare(b.term))
          .slice(0, FIRST_USED_MAX)
      : [],
    repositories: [...repos]
      .map(([key, g]) => ({ key, label: g.label, vocabulary: g.terms.size, count: countOf(g), prompts: g.prompts, top: ranked(g.terms).slice(0, TOP_PER_REPOSITORY).map(([t]) => t) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, REPOSITORIES_MAX),
  }
}
