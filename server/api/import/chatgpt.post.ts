/**
 * ChatGPT のエクスポート（conversations.json）を、このアプリの保存先へ取り込む。
 * 本文はそのまま送る。専用のヘッダーを必須にして、ほかのサイトからの送信（事前確認なしで送れる形）を受け付けない。
 */
const MAX_BYTES = 500 * 1024 * 1024

export default defineEventHandler(async (event) => {
  if (getRequestHeader(event, 'x-observatory-import') !== '1') throw createError({ statusCode: 403, statusMessage: 'このアプリの画面から取り込んでください' })
  if (Number(getRequestHeader(event, 'content-length') ?? 0) > MAX_BYTES) throw createError({ statusCode: 413, statusMessage: 'ファイルが大きすぎます' })
  try {
    return await importChatgpt(String((await readRawBody(event, 'utf8')) ?? ''))
  } catch (error) {
    throw createError({ statusCode: 400, message: error instanceof Error ? error.message : '読み込めません' })
  }
})
