import { addDays, parseDay, toDay } from '~~/shared/utils/period'

export const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'] as const

export interface CalendarCell {
  /** YYYY-MM-DD */
  day: string
  /** 表示している月の日か（前後の月の日はグレーにする） */
  inMonth: boolean
}

/** 月（YYYY-MM）の日付を、日曜始まりの 6 週 × 7 日で返す。月が変わっても高さが揺れない */
export function monthGrid(month: string): CalendarCell[] {
  const first = parseDay(`${month}-01`)
  if (!first) return []
  const start = addDays(toDay(first.getTime()), -first.getDay())
  return Array.from({ length: 42 }, (_, i) => {
    const day = addDays(start, i)
    return { day, inMonth: day.slice(0, 7) === month }
  })
}

/** 月（YYYY-MM）を n か月ずらす */
export function shiftMonth(month: string, n: number): string {
  const first = parseDay(`${month}-01`)
  if (!first) return month
  const d = new Date(first.getFullYear(), first.getMonth() + n, 1)
  return toDay(d.getTime()).slice(0, 7)
}

/** カーソルを n か月ずらす。移動先に同じ日がなければ、その月の末日にする（1/31 の 1 か月後は 2/28） */
export function shiftDayByMonth(day: string, n: number): string {
  const date = parseDay(day)
  if (!date) return day
  const target = new Date(date.getFullYear(), date.getMonth() + n, 1)
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  return toDay(new Date(target.getFullYear(), target.getMonth(), Math.min(date.getDate(), last)).getTime())
}

/** 「2026 年 12 月」 */
export function monthTitle(month: string): string {
  const [y, m] = month.split('-')
  return `${y} 年 ${Number(m)} 月`
}

/** 読み上げ用。「2026 年 12 月 8 日（月）」 */
export function dayLabel(day: string): string {
  const d = parseDay(day)
  if (!d) return day
  return `${d.getFullYear()} 年 ${d.getMonth() + 1} 月 ${d.getDate()} 日（${WEEKDAYS[d.getDay()]}）`
}
