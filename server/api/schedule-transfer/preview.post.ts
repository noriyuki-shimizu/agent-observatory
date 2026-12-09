/** 取り込むファイルを検証して内容を返す。書き込みはしない（登録は Claude の登録ツールで行う） */
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const existing = new Set((await listScheduledTasks()).map((t) => taskKey(t.source, t.id)))
  try {
    return buildPreview(body, existing)
  } catch (error) {
    throw createError({ statusCode: 400, statusMessage: error instanceof Error ? error.message : '読み込めません' })
  }
})
