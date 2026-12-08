import type { DocKind } from '~~/shared/types'

const KINDS = new Set<string>(['prompt', 'reply', 'tool', 'commit', 'file', 'pr'])

export default defineEventHandler(async (event) => {
  const { q, kind, days } = getQuery(event)
  const query = typeof q === 'string' ? q.slice(0, 200) : ''
  const docKind = typeof kind === 'string' && KINDS.has(kind) ? (kind as DocKind) : 'all'
  // 空のときは索引を読まない（初回は数十秒かかるため）
  if (!query.trim()) return { query, kind: docKind, hits: [], total: 0, sessionsSearched: 0 }
  const parsedDays = Number(days)
  const repositories = await listRepositories()
  const set = await loadFactSet(Number.isFinite(parsedDays) && parsedDays >= 0 ? parsedDays : 30, repositories)
  return searchFacts(set, query, docKind)
})
