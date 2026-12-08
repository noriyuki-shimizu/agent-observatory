import { describe, expect, it } from 'vitest'
import { nextCronRun, parseCron } from '../../server/utils/cron'
import { toStoredSchedule } from '../../server/utils/schedule-store'

// ローカル時間で組み立てるので、実行するマシンのタイムゾーンに依らない
const at = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi)

describe('nextCronRun', () => {
  it('毎週金曜 10:00（2026-12-08 は火曜）→ 12/11 10:00', () => {
    expect(nextCronRun('0 10 * * 5', at(2026, 12, 8, 12))).toEqual(at(2026, 12, 11, 10))
  })
  it('平日 10〜19 時の毎時: 平日 19:30 の次は翌平日 10:00、金曜夜なら月曜', () => {
    expect(nextCronRun('0 10-19 * * 1-5', at(2026, 12, 8, 19, 30))).toEqual(at(2026, 12, 9, 10))
    expect(nextCronRun('0 10-19 * * 1-5', at(2026, 12, 11, 19, 30))).toEqual(at(2026, 12, 14, 10))
  })
  it('同じ時刻ちょうどは「次」に含めない', () => {
    expect(nextCronRun('0 10 * * *', at(2026, 12, 8, 10, 0))).toEqual(at(2026, 12, 9, 10))
  })
  it('四半期: 1・4・7・10 月の 15 日', () => {
    expect(nextCronRun('0 10 15 1,4,7,10 *', at(2026, 12, 8))).toEqual(at(2027, 1, 15, 10))
  })
  it('毎月 1 日', () => {
    expect(nextCronRun('0 10 1 * *', at(2026, 12, 8))).toEqual(at(2027, 1, 1, 10))
  })
  it('ステップ指定（*/15）', () => {
    expect(nextCronRun('*/15 * * * *', at(2026, 12, 8, 10, 7))).toEqual(at(2026, 12, 8, 10, 15))
  })
  it('日と曜日を両方指定したら、どちらかに当たれば実行（標準の cron）', () => {
    // 毎月 13 日、または金曜。12/8（火）の次は金曜の 12/11
    expect(nextCronRun('0 0 13 * 5', at(2026, 12, 8, 1))).toEqual(at(2026, 12, 11, 0))
  })
  it('曜日の 7 は日曜', () => {
    expect(nextCronRun('0 9 * * 7', at(2026, 12, 8))).toEqual(at(2026, 12, 13, 9))
  })
  it('不正な式は null', () => {
    expect(nextCronRun('every day', at(2026, 12, 8))).toBeNull()
    expect(nextCronRun('61 * * * *', at(2026, 12, 8))).toBeNull()
    expect(parseCron('* * * *')).toBeNull()
  })
  it('1 年以内に当たらない式（2/30）は null', () => {
    expect(nextCronRun('0 0 30 2 *', at(2026, 12, 8))).toBeNull()
  })
})

describe('toStoredSchedule', () => {
  const now = at(2026, 12, 8, 12)
  const base = { id: 't', displayName: 'タスク', filePath: '/x/t/SKILL.md', cronExpression: '0 10 * * 5', enabled: true, lastRunAt: '2026-12-04T01:00:00.000Z' }

  it('有効な定期タスクは次回の実行時刻を持つ', () => {
    const s = toStoredSchedule('code', base, now)!
    expect(s.info.nextRunAt).toBe(at(2026, 12, 11, 10).toISOString())
    expect(s.info.lastRunAt).toBe('2026-12-04T01:00:00.000Z')
  })
  it('無効なら次回は無い', () => {
    expect(toStoredSchedule('code', { ...base, enabled: false }, now)!.info.nextRunAt).toBeNull()
  })
  it('クラウドへ移行した記録があっても、有効ならローカルの次回を出す（移行後もローカルで動いている）', () => {
    const s = toStoredSchedule('chat', { ...base, migratedToRemote: { triggerId: 'trig' } }, now)!
    expect(s.info.movedToCloud).toBe(true)
    expect(s.info.nextRunAt).toBe(at(2026, 12, 11, 10).toISOString())
  })
  it('1 回だけのタスクは未来の fireAt のときだけ次回になる', () => {
    const once = { id: 't', filePath: '/x/SKILL.md', enabled: true }
    expect(toStoredSchedule('code', { ...once, fireAt: '2026-12-20T01:00:00.000Z' }, now)!.info.nextRunAt).toBe('2026-12-20T01:00:00.000Z')
    expect(toStoredSchedule('code', { ...once, fireAt: '2026-09-16T10:00:00.000Z' }, now)!.info.nextRunAt).toBeNull()
  })
  it('SKILL.md 以外や相対パスは受け付けない', () => {
    expect(toStoredSchedule('chat', { ...base, filePath: '/etc/passwd' }, now)).toBeNull()
    expect(toStoredSchedule('chat', { ...base, filePath: 'SKILL.md' }, now)).toBeNull()
  })
})
