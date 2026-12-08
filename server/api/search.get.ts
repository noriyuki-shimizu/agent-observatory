import type { DocKind, SessionSource } from '~~/shared/types'

const KINDS = new Set<string>(['prompt', 'reply', 'tool', 'commit', 'file', 'pr'])
const SOURCES = new Set<string>(['code', 'chat'])

export default defineEventHandler(async (event) => {
  const { q, kind, days, source } = getQuery(event)
  const query = typeof q === 'string' ? q.slice(0, 200) : ''
  const docKind = typeof kind === 'string' && KINDS.has(kind) ? (kind as DocKind) : 'all'
  const docSource = typeof source === 'string' && SOURCES.has(source) ? (source as SessionSource) : 'all'
  // 空のときは索引を読まない（初回は数十秒かかるため）
  if (!query.trim()) return { query, kind: docKind, source: docSource, hits: [], total: 0, sessionsSearched: 0 }
  const parsedDays = Number(days)
  const repositories = await listRepositories()
  // 対象外の出どころは、そもそも読まない（Chat は数千件あり、初回の索引づくりが重い）
  const set = await loadFactSet(Number.isFinite(parsedDays) && parsedDays >= 0 ? parsedDays : 30, repositories, { includeChat: docSource !== 'code' })
  return searchFacts(set, query, docKind, docSource)
})
