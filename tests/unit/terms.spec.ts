import { describe, expect, it } from 'vitest'
import { FactsBuilder } from '../../server/utils/facts'
import { categoryOf } from '../../server/utils/term-categories'
import { countTechTerms, TECH_TERMS } from '../../server/utils/tech-terms'
import { buildTermReport, weekOf } from '../../server/utils/terms'
import { resolvePeriod } from '../../shared/utils/period'

const session = (id: string, extra: object = {}) => ({ id, cwd: `/repo/${id}`, repositoryId: null, scheduledTask: null, ...extra })
const day = (terms: Record<string, number>, prompts = 1) => ({ prompts, terms })
const set = (sessions: ReturnType<typeof session>[], days: Record<string, object>) =>
  ({ sessions, facts: new Map(Object.entries(days).map(([id, termDays]) => [id, { termDays }])) }) as never

describe('countTechTerms', () => {
  it('回数を数える（末尾の数字は除く）', () => {
    expect(countTechTerms('Vue と vue3 の違い。Docker も').get('Vue')).toBe(2)
  })
  it('重なる語は、長いほうだけを数える', () => {
    const counts = countTechTerms('Shadow DOM を使う')
    expect(counts.get('Shadow DOM')).toBe(1)
    expect(counts.has('DOM')).toBe(false)
  })
})

describe('categoryOf: リリース手法', () => {
  it('インフラ・運用にそろえる（A/Bテストは設計・品質・開発）', () => {
    for (const t of ['staggered release', '段階的リリース', 'カナリアリリース', 'feature flag', 'ブルーグリーンデプロイ']) expect(categoryOf(t)).toBe('infra')
    expect(categoryOf('A/Bテスト')).toBe('design')
  })
})

describe('FactsBuilder の termDays', () => {
  const user = (content: string) => ({ type: 'user', timestamp: '2026-12-28T03:00:00.000Z', message: { role: 'user', content } })
  it('自分の依頼だけを数え、自動の要約・スキル本文・貼り付けたコード・URL は除く', () => {
    const b = new FactsBuilder()
    b.add(user('Vue の修正\n```\nDocker\n```\nhttps://example.com/React'))
    b.add(user('This session is being continued from a previous conversation. Docker'))
    b.add(user('Base directory for this skill: /x Docker'))
    expect(Object.values(b.build().termDays ?? {})).toEqual([{ prompts: 1, terms: { Vue: 1 } }])
  })
})

describe('categoryOf', () => {
  it('辞書のまとまりと、上書きの一覧で分野を決める', () => {
    expect(categoryOf('Vue')).toBe('frontend')
    expect(categoryOf('Docker')).toBe('infra')
    expect(categoryOf('OAuth')).toBe('security')
    expect(categoryOf('RAG')).toBe('ai')
  })
  it('辞書の語は、すべて分野を持つ', () => {
    expect(TECH_TERMS.every((t) => categoryOf(t))).toBe(true)
  })
})

describe('buildTermReport', () => {
  const now = Date.parse('2026-12-28T12:00:00')
  const period = resolvePeriod({ days: '7' }, 30, now)

  it('週は月曜始まり', () => {
    expect(weekOf('2026-12-27')).toBe('2026-12-21')
    expect(weekOf('2026-12-28')).toBe('2026-12-28')
  })

  it('期間内を数え、期間より前に使った語は「初めて」にしない', () => {
    const report = buildTermReport(
      set([session('a'), session('b')], {
        a: { '2026-11-01': day({ Vue: 1 }), '2026-12-28': day({ Vue: 2, Docker: 1 }, 2) },
        b: { '2026-12-27': day({ Vue: 1 }) },
      }),
      period,
      [],
    )
    expect(report).toMatchObject({ vocabulary: 2, count: 4, prompts: 3, sessions: 2 })
    expect(report.terms[0]).toEqual({ term: 'Vue', category: 'frontend', count: 3, sessions: 2 })
    expect(report.firstUsed.map((t) => t.term)).toEqual(['Docker'])
    expect(report.weeks.map((w) => w.week)).toEqual(['2026-12-21', '2026-12-28'])
  })

  it('スケジュール実行は数えない', () => {
    const report = buildTermReport(set([session('a', { scheduledTask: 'daily' })], { a: { '2026-12-28': day({ Vue: 1 }) } }), period, [])
    expect(report.count).toBe(0)
  })
})
