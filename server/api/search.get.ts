import type { DocKind, SessionSource } from '~~/shared/types'
import { resolvePeriod } from '~~/shared/utils/period'
import { SESSION_SOURCES } from '~~/shared/utils/source'

const KINDS = new Set<string>(['prompt', 'reply', 'tool', 'commit', 'file', 'pr'])
const SOURCES = new Set<string>(SESSION_SOURCES)

export default defineEventHandler(async (event) => {
  const params = getQuery(event)
  const { q, kind, source } = params
  const query = typeof q === 'string' ? q.slice(0, 200) : ''
  const docKind = typeof kind === 'string' && KINDS.has(kind) ? (kind as DocKind) : 'all'
  const docSource = typeof source === 'string' && SOURCES.has(source) ? (source as SessionSource) : 'all'
  // 空のときは索引を読まない（初回は数十秒かかるため）
  if (!query.trim()) return { query, kind: docKind, source: docSource, hits: [], total: 0, sessionsSearched: 0 }
  const period = resolvePeriod(params, 30)
  const repositories = await listRepositories()
  // 対象外の出どころは、そもそも読まない（Chat は数千件あり、初回の索引づくりが重い）
  const set = await loadFactSet(period, repositories, { includeChat: docSource === 'all' || docSource === 'chat' })
  return searchFacts(set, query, docKind, docSource, period)
})
