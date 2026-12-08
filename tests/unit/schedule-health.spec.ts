import { describe, expect, it } from 'vitest'
import { computeHealth } from '../../server/utils/schedule-health'

const at = (mo: number, d: number, h = 0, mi = 0) => new Date(2026, mo - 1, d, h, mi)
const run = (id: string, start: Date, minutes = 1) => ({ id, startedAt: start.toISOString(), endedAt: new Date(start.getTime() + minutes * 60_000).toISOString() })

describe('computeHealth', () => {
  const now = at(12, 10, 12, 0)

  it('毎日 10:00 の予定がすべて実行されていれば、未実行は 0', () => {
    const runs = [8, 9, 10].map((d) => run(`r${d}`, at(12, d, 10, 3)))
    const h = computeHealth('0 10 * * *', runs, now, 3, null)!
    expect(h.expected).toBe(3) // 12/8・12/9・12/10（12 時の時点で 10 時の予定は過去）
    expect(h.ran).toBe(3)
    expect(h.missedCount).toBe(0)
  })

  it('実行が無い日の予定は「未実行」に数え、新しい順に並べる', () => {
    const runs = [run('a', at(12, 8, 10, 2)), run('c', at(12, 10, 10, 2))]
    const h = computeHealth('0 10 * * *', runs, now, 3, null)!
    expect(h.missedCount).toBe(1)
    expect(h.missed).toEqual([at(12, 9, 10).toISOString()])
  })

  it('予定から 30 分以上遅れて始まった実行は「遅延」に数える（スリープ復帰など）', () => {
    const h = computeHealth('0 10 * * *', [run('a', at(12, 10, 11, 5))], now, 1, null)!
    expect(h.ran).toBe(1)
    expect(h.lateCount).toBe(1)
    expect(h.maxDelayMs).toBe(65 * 60_000)
  })

  it('直近の予定（猶予 20 分以内）はまだ数えない', () => {
    const h = computeHealth('0 12 * * *', [], at(12, 12, 12, 10), 1, null)!
    expect(h.expected).toBe(0)
    expect(h.missedCount).toBe(0)
  })

  it('登録より前の予定は数えない', () => {
    const h = computeHealth('0 10 * * *', [], now, 7, at(12, 9, 18).toISOString())!
    expect(h.expected).toBe(1) // 12/10 のみ
  })

  it('1 件の実行が複数の予定を埋めない（次の予定の前までのものだけが対象）', () => {
    // 毎時の予定で 10:00 の実行が 1 件だけ。11:00 以降の予定は未実行
    const h = computeHealth('0 * * * *', [run('a', at(12, 10, 10, 1))], at(12, 10, 13, 0), 1, at(12, 10, 10, 0).toISOString())!
    expect(h.ran).toBe(1)
    expect(h.missedCount).toBe(2) // 11:00・12:00（13:00 は猶予内）
  })

  it('所要時間が中央値の 3 倍かつ 10 分を超えた実行を「長引いた」として挙げる', () => {
    const runs = [1, 2, 3, 4, 5].map((d) => run(`r${d}`, at(12, d, 10, 1), 2))
    runs.push(run('slow', at(12, 6, 10, 1), 40))
    const h = computeHealth('0 10 * * *', runs, at(12, 7, 12, 0), 10, null)!
    expect(h.medianElapsedMs).toBe(2 * 60_000)
    expect(h.slow.map((r) => r.id)).toEqual(['slow'])
  })

  it('不正な cron は null', () => {
    expect(computeHealth('bad', [], now, 7, null)).toBeNull()
  })
})
