import { resolvePeriod } from '~~/shared/utils/period'

export default defineEventHandler(async (event) => {
  const query = getQuery(event)
  const period = resolvePeriod(query, 30)
  const repositories = await listRepositories()
  // 「初めて使った用語」を調べるため、全期間の記録を読んでから期間で絞る
  return buildTermReport(await loadFactSet(resolvePeriod({ days: '0' }, 0), repositories, { includeChat: true }), period, repositories)
})
