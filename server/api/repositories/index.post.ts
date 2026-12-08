export default defineEventHandler(async (event) => {
  const body = await readBody<{ path?: unknown; name?: unknown }>(event)
  if (typeof body?.path !== 'string') throw createError({ statusCode: 400, statusMessage: 'path が必要です' })
  try {
    return await addRepository({ path: body.path, name: typeof body.name === 'string' ? body.name : undefined })
  } catch (error) {
    if (error instanceof RepositoryError) throw createError({ statusCode: error.statusCode, statusMessage: error.message })
    throw error
  }
})
