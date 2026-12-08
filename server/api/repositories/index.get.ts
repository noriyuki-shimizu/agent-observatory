export default defineEventHandler(async () => {
  const repositories = await listRepositories()
  const sessions = await listSessions({ days: 30, repositories })
  return summarizeRepositories(repositories, sessions)
})
