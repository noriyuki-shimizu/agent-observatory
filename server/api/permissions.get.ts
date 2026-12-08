import { resolvePeriod } from '~~/shared/utils/period'

export default defineEventHandler(async (event) => {
  const period = resolvePeriod(getQuery(event), 30)
  const [set, allow] = await Promise.all([loadFactSet(period, await listRepositories()), readAllowRules()])
  return buildPermissions(set, period, allow)
})
