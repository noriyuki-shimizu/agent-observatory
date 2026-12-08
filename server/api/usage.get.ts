import { resolvePeriod } from '~~/shared/utils/period'

export default defineEventHandler(async (event) => {
  const period = resolvePeriod(getQuery(event), 30)
  const repositories = await listRepositories()
  return buildUsage(await loadFactSet(period, repositories), period, repositories)
})
