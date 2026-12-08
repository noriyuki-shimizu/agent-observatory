import { describe, expect, it } from 'vitest'
import { dayLabel, monthGrid, monthTitle, shiftDayByMonth, shiftMonth } from '../../app/utils/calendar'

describe('monthGrid', () => {
  it('日曜始まりの 6 週 × 7 日で、前後の月の日も含める', () => {
    const grid = monthGrid('2026-12')
    expect(grid).toHaveLength(42)
    // 2026-12-01 は火曜日。前の月の 3 日分（11/29〜）から始まる
    expect(grid[0]).toEqual({ day: '2026-11-29', inMonth: false })
    expect(grid[2]).toEqual({ day: '2026-12-01', inMonth: true })
    expect(grid.filter((c) => c.inMonth)).toHaveLength(31)
    expect(grid.at(-1)!.inMonth).toBe(false)
  })
  it('1 日が日曜のとき（2026-02）は先頭が 1 日', () => {
    expect(monthGrid('2026-02')[0]).toEqual({ day: '2026-02-01', inMonth: true })
    expect(monthGrid('2026-02').filter((c) => c.inMonth)).toHaveLength(28)
  })
  it('不正な月は空', () => {
    expect(monthGrid('abc')).toEqual([])
  })
})

describe('月の移動と表示', () => {
  it('年をまたいで月をずらす', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2026-01', -1)).toBe('2025-12')
  })
  it('月末のカーソルは、移動先の末日に丸める', () => {
    expect(shiftDayByMonth('2026-01-31', 1)).toBe('2026-02-28')
    expect(shiftDayByMonth('2026-03-31', -1)).toBe('2026-02-28')
    expect(shiftDayByMonth('2026-12-15', 1)).toBe('2027-01-15')
  })
  it('見出しと読み上げ用の日付', () => {
    expect(monthTitle('2026-12')).toBe('2026 年 12 月')
    expect(dayLabel('2026-12-08')).toBe('2026 年 12 月 8 日（火）')
  })
})
