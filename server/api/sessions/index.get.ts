export default defineEventHandler(async (event) => {
  const { days } = getQuery(event)
  const parsed = Number(days)
  const repositories = await listRepositories()
  return listSessions({ days: Number.isFinite(parsed) && parsed >= 0 ? parsed : 30, repositories })
})
