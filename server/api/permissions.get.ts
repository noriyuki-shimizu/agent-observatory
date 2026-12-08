export default defineEventHandler(async (event) => {
  const { days } = getQuery(event)
  const parsed = Number(days)
  const d = Number.isFinite(parsed) && parsed >= 0 ? parsed : 30
  const [set, allow] = await Promise.all([loadFactSet(d, await listRepositories()), readAllowRules()])
  return buildPermissions(set, d, allow)
})
