import type { DailyCount, Overview, Repository, SessionSummary } from '~~/shared/types'
import { listRepositories } from './repositories'
import { listScheduledTasks } from './scheduled'
import { listSessions } from './sessions'

const DAILY_DAYS = 14

const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function countByDay(sessions: SessionSummary[], days: number, now = new Date()): DailyCount[] {
  const counts = new Map<string, number>()
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(d.getDate() - i)
    counts.set(dayKey(d), 0)
  }
  for (const s of sessions) {
    const key = dayKey(new Date(s.lastActivityAt))
    if (counts.has(key)) counts.set(key, counts.get(key)! + 1)
  }
  return [...counts].map(([date, count]) => ({ date, count }))
}

export function countByService(sessions: SessionSummary[]): Overview['services'] {
  const counts = new Map<SessionSummary['source'], number>()
  for (const s of sessions) counts.set(s.source, (counts.get(s.source) ?? 0) + 1)
  return [...counts].map(([source, n]) => ({ source, sessions: n })).sort((a, b) => b.sessions - a.sessions)
}

export function summarizeRepositories(repositories: Repository[], sessions: SessionSummary[]): Overview['repositories'] {
  return repositories.map((repository) => {
    const mine = sessions.filter((s) => s.repositoryId === repository.id)
    return {
      repository,
      sessions: mine.length,
      running: mine.filter((s) => s.status === 'running').length,
      lastActivityAt: mine[0]?.lastActivityAt ?? null,
      sources: [...new Set(mine.map((s) => s.source))],
    }
  })
}

export async function buildOverview(): Promise<Overview> {
  const repositories = await listRepositories()
  const [sessions, tasks] = await Promise.all([listSessions({ days: 30, repositories }), listScheduledTasks()])
  const today = dayKey(new Date())
  return {
    generatedAt: new Date().toISOString(),
    totals: {
      sessions: sessions.length,
      running: sessions.filter((s) => s.status === 'running').length,
      today: sessions.filter((s) => dayKey(new Date(s.lastActivityAt)) === today).length,
      scheduledTasks: tasks.length,
      repositories: repositories.length,
    },
    services: countByService(sessions),
    running: sessions.filter((s) => s.status === 'running'),
    recent: sessions.slice(0, 12),
    daily: countByDay(sessions, DAILY_DAYS),
    repositories: summarizeRepositories(repositories, sessions),
  }
}
