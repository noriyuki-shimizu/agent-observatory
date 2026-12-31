import { resolvePeriod } from '~~/shared/utils/period'

export default defineEventHandler(async (event) => {
  const period = resolvePeriod(getQuery(event), 30)
  const repositories = await listRepositories()
  const [set, installed] = await Promise.all([loadFactSet(period, repositories), installedSkills(repositories)])
  return buildInsights(claudeOnly(set), period, installed)
})
