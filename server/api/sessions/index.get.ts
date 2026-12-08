import { resolvePeriod } from '~~/shared/utils/period'

export default defineEventHandler(async (event) => {
  const repositories = await listRepositories()
  return listSessions({ period: resolvePeriod(getQuery(event), 30), repositories })
})
