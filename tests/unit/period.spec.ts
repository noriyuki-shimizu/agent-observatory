import { describe, expect, it } from 'vitest'
import { addDays, overlapsPeriod, parseDay, periodQuery, rangeLabel, resolvePeriod, toDay } from '~~/shared/utils/period'

const now = Date.parse('2026-12-08T12:00:00')
const DAY = 86_400_000

describe('resolvePeriod', () => {
  it('days だけのときは、直近 N 日（0 はすべて）', () => {
    const p = resolvePeriod({ days: '7' }, 30, now)
    expect(p).toMatchObject({ days: 7, custom: false, since: now - 7 * DAY, until: Infinity, from: '2026-12-02', to: '' })
    expect(resolvePeriod({ days: '0' }, 30, now)).toMatchObject({ days: 0, since: 0, from: '', to: '' })
  })

  it('days が無い・不正なときは既定値にする', () => {
    for (const days of [undefined, 'abc', '-1', 'NaN', ['1', '2']]) {
      expect(resolvePeriod({ days }, 30, now).days).toBe(30)
    }
    expect(resolvePeriod({ days: '' }, 30, now).days).toBe(30)
  })

  it('from と to があれば範囲指定。開始日の 0 時から終了日の末尾までを対象にする', () => {
    const p = resolvePeriod({ from: '2026-12-01', to: '2026-12-07', days: '7' }, 30, now)
    expect(p).toMatchObject({ days: 7, custom: true, from: '2026-12-01', to: '2026-12-07' })
    expect(p.since).toBe(new Date(2026, 11, 1).getTime())
    expect(p.until).toBe(new Date(2026, 11, 8).getTime() - 1)
  })

  it('1 日だけの範囲も指定できる', () => {
    const p = resolvePeriod({ from: '2026-12-08', to: '2026-12-08' }, 30, now)
    expect(p).toMatchObject({ days: 1, custom: true })
    expect(p.until - p.since).toBe(DAY - 1)
  })

  it('範囲が不正なら、days に戻す（逆順・実在しない日付・片方だけ・形式違い）', () => {
    const cases = [
      { from: '2026-12-07', to: '2026-12-01' },
      { from: '2026-02-30', to: '2026-03-01' },
      { from: '2026-12-01' },
      { to: '2026-12-01' },
      { from: '2026/12/01', to: '2026/12/02' },
      { from: '0026-12-01', to: '2026-12-02' },
    ]
    for (const c of cases) expect(resolvePeriod({ ...c, days: '14' }, 30, now)).toMatchObject({ custom: false, days: 14 })
  })
})

describe('overlapsPeriod', () => {
  const p = resolvePeriod({ from: '2026-12-02', to: '2026-12-04' }, 30)
  it('期間と活動時間帯が重なれば true（またぐものも含む）', () => {
    expect(overlapsPeriod(p, '2026-12-03T01:00:00', '2026-12-03T02:00:00')).toBe(true)
    expect(overlapsPeriod(p, '2026-12-01T10:00:00', '2026-12-02T01:00:00')).toBe(true)
    expect(overlapsPeriod(p, '2026-12-04T23:00:00', '2026-12-05T03:00:00')).toBe(true)
    expect(overlapsPeriod(p, '2026-12-01T00:00:00', '2026-12-09T00:00:00')).toBe(true)
  })
  it('期間より前に終わった・後に始まったものは false', () => {
    expect(overlapsPeriod(p, '2026-12-01T00:00:00', '2026-12-01T23:59:59')).toBe(false)
    expect(overlapsPeriod(p, '2026-12-05T00:00:00', '2026-12-05T01:00:00')).toBe(false)
  })
  it('開始が分からないときは最終活動で判断する', () => {
    expect(overlapsPeriod(p, '', '2026-12-03T01:00:00')).toBe(true)
    expect(overlapsPeriod(p, '', '2026-12-10T01:00:00')).toBe(false)
  })
})

describe('日付の計算', () => {
  it('実在する日付だけを読む', () => {
    expect(parseDay('2026-12-08')).not.toBeNull()
    expect(parseDay('2028-02-29')).not.toBeNull()
    expect(parseDay('2026-02-29')).toBeNull()
    expect(parseDay('2026-13-01')).toBeNull()
    expect(parseDay('26-12-01')).toBeNull()
  })
  it('月・年をまたいで日付をずらす', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
    expect(addDays('2026-12-08', 0)).toBe('2026-12-08')
    expect(toDay(new Date(2026, 0, 5).getTime())).toBe('2026-01-05')
  })
})

describe('periodQuery / rangeLabel', () => {
  it('範囲があれば from と to、無ければ days をクエリにする', () => {
    expect(periodQuery({ days: 7, from: '', to: '' })).toEqual({ days: 7 })
    expect(periodQuery({ days: 7, from: '2026-12-01', to: '2026-12-03' })).toEqual({ from: '2026-12-01', to: '2026-12-03' })
    expect(periodQuery({ days: 7, from: '2026-12-01', to: '' })).toEqual({ days: 7 })
  })
  it('同じ日なら 1 日だけを表示する', () => {
    expect(rangeLabel('2026-12-01', '2026-12-03')).toBe('2026-12-01 〜 2026-12-03')
    expect(rangeLabel('2026-12-01', '2026-12-01')).toBe('2026-12-01')
  })
})
