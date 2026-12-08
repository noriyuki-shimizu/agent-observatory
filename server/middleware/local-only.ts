/**
 * トランスクリプトには機密が含まれる。DNS リバインディングで外部ページから読まれないよう、
 * Host が localhost 系以外のリクエストは拒否する。
 */
const ALLOWED_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

export default defineEventHandler((event) => {
  const host = (getRequestHeader(event, 'host') ?? '').replace(/:\d+$/, '')
  if (!ALLOWED_HOSTS.has(host)) {
    throw createError({ statusCode: 403, statusMessage: 'localhost からのみアクセスできます' })
  }
})
