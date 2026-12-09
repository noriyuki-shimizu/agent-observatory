import { resolvePeriod } from '~~/shared/utils/period'

export default defineEventHandler(async (event) => {
  const period = resolvePeriod(getQuery(event), 30)
  return buildShareCandidates(await loadFactSet(period, await listRepositories()), period)
})
