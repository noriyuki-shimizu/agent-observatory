import { resolvePeriod } from '~~/shared/utils/period'

export default defineEventHandler(async (event) => {
  const period = resolvePeriod(getQuery(event), 30)
  const repositories = await listRepositories()
  const [set, allow, denyRules] = await Promise.all([loadFactSet(period, repositories), readAllowRules(), readDenyRules(repositories)])
  return buildPermissions(claudeOnly(set), period, allow, { repositories, denyRules })
})
