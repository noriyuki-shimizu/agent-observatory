/** 取り込むファイルを検証して内容を返す。書き込みはしない（書き込みは、Claude が確認のうえで行う） */
export default defineEventHandler(async (event) => {
  const body = await readBody(event)
  const existing = new Set((await readPersonalSources()).map((s) => itemKey(s.kind, s.name)))
  try {
    return buildSkillPreview(body, existing)
  } catch (error) {
    throw createError({ statusCode: 400, statusMessage: error instanceof Error ? error.message : '読み込めません' })
  }
})
