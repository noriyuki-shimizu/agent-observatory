export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? ''
  if (!(await removeRepository(id))) throw createError({ statusCode: 404, statusMessage: 'リポジトリが見つかりません' })
  return { ok: true }
})
