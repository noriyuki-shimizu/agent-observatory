export default defineEventHandler(async (event) => {
  const { hours, scheduled } = getQuery(event)
  const parsed = Number(hours)
  const h = Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, 24 * 14) : 24
  return buildTimeline(h, scheduled === '1', await listRepositories())
})
