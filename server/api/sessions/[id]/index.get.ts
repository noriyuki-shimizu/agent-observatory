export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? ''
  const { agent, limit } = getQuery(event)
  const parsedLimit = Number(limit)
  const detail = await getSessionDetail(id, {
    agentFile: typeof agent === 'string' && agent ? agent : undefined,
    limit: Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.min(parsedLimit, 500) : 30,
    repositories: await listRepositories(),
  })
  if (!detail) throw createError({ statusCode: 404, statusMessage: 'セッションが見つかりません' })
  return detail
})
