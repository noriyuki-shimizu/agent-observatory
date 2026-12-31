import { resolvePeriod } from '~~/shared/utils/period'
import { SESSION_SOURCES } from '~~/shared/utils/source'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const period = resolvePeriod(query, 30)
  const repositories = await listRepositories()
  // 「初めて使った用語」を調べるため、全期間の記録を読んでから期間で絞る
  const set = await loadFactSet(resolvePeriod({ days: '0' }, 0), repositories, { includeChat: true })
  const service = SESSION_SOURCES.find((s) => s === query.source)
  const sessions = service ? set.sessions.filter((s) => s.source === service) : set.sessions
  return buildTermReport({ ...set, sessions }, period, repositories)
})
