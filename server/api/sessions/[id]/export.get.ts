export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? ''
  const { agent, results, download } = getQuery(event)
  const detail = await getSessionDetail(id, {
    agentFile: typeof agent === 'string' && agent ? agent : undefined,
    limit: Number.MAX_SAFE_INTEGER,
    repositories: await listRepositories(),
  })
  if (!detail) throw createError({ statusCode: 404, statusMessage: 'セッションが見つかりません' })
  setHeader(event, 'content-type', 'text/markdown; charset=utf-8')
  if (download) setHeader(event, 'content-disposition', `attachment; filename="session-${id}.md"`)
  return buildSessionMarkdown(detail, { includeResults: results === '1' })
})
