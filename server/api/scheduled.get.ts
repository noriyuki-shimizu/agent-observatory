const RUNS_WINDOW_DAYS = 90

export default defineEventHandler(async () => {
  const repositories = await listRepositories()
  const sessions = await listSessions({ days: RUNS_WINDOW_DAYS, repositories })
  return buildScheduledOverview(sessions, RUNS_WINDOW_DAYS)
})
