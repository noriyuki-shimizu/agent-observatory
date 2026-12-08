export default defineEventHandler(async (event) => {
  const { days } = getQuery(event)
  const parsed = Number(days)
  const d = Number.isFinite(parsed) && parsed >= 0 ? parsed : 30
  const repositories = await listRepositories()
  return buildUsage(await loadFactSet(d, repositories), d, repositories)
})
