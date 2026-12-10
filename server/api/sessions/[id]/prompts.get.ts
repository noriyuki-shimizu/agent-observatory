/** そのセッション（または ?agent= で指定したサブエージェント）で送ったプロンプトを、全件返す */
export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? ''
  const { agent } = getQuery(event)
  const result = await getSessionPrompts(id, typeof agent === 'string' && agent ? agent : undefined)
  if (!result) throw createError({ statusCode: 404, statusMessage: 'セッションが見つかりません' })
  return result
})
