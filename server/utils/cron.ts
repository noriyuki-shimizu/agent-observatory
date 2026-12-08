// cron の 1 フィールド（アスタリスク・数字・範囲・ステップ・カンマ区切り）を、取り得る値の集合にする
// （JSDoc の中にステップの書き方を書くと、コメントが途中で閉じてしまうので行コメントにしている）
function parseField(field: string, min: number, max: number): Set<number> | null {
  const values = new Set<number>()
  for (const part of field.split(',')) {
    const m = part.match(/^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/)
    if (!m) return null
    const step = m[2] ? Number(m[2]) : 1
    if (step < 1) return null
    let lo: number
    let hi: number
    if (m[1] === '*') {
      lo = min
      hi = max
    } else if (m[1]!.includes('-')) {
      const [a, b] = m[1]!.split('-').map(Number) as [number, number]
      lo = a
      hi = b
    } else {
      lo = Number(m[1])
      // `5/10` のように開始だけの書き方は、開始から最大値まで
      hi = m[2] ? max : lo
    }
    if (lo < min || hi > max || lo > hi) return null
    for (let v = lo; v <= hi; v += step) values.add(v)
  }
  return values
}

interface ParsedCron {
  minutes: number[]
  hours: number[]
  days: Set<number>
  months: Set<number>
  weekdays: Set<number>
  dayRestricted: boolean
  weekdayRestricted: boolean
}

export function parseCron(expr: string): ParsedCron | null {
  const f = expr.trim().split(/\s+/)
  if (f.length !== 5) return null
  const minutes = parseField(f[0]!, 0, 59)
  const hours = parseField(f[1]!, 0, 23)
  const days = parseField(f[2]!, 1, 31)
  const months = parseField(f[3]!, 1, 12)
  // 曜日は 0 と 7 のどちらも日曜
  const weekdays = parseField(f[4]!, 0, 7)
  if (!minutes || !hours || !days || !months || !weekdays) return null
  if (weekdays.has(7)) weekdays.add(0)
  return {
    minutes: [...minutes].sort((a, b) => a - b),
    hours: [...hours].sort((a, b) => a - b),
    days,
    months,
    weekdays,
    dayRestricted: f[2] !== '*',
    weekdayRestricted: f[4] !== '*',
  }
}

/**
 * `from` より後で最初に cron に当たる時刻（ローカル時間）。式が不正、または 1 年先まで無ければ null。
 * 日と曜日を両方指定したときは、標準の cron と同じくどちらかに当たれば実行する。
 * 実際のアプリは実行時刻を数分ずらす（jitter）ので、返すのはずらす前の時刻。
 */
export function nextCronRun(expr: string, from: Date): Date | null {
  const c = parseCron(expr)
  if (!c) return null
  const day = new Date(from.getFullYear(), from.getMonth(), from.getDate())
  for (let i = 0; i <= 366; i++, day.setDate(day.getDate() + 1)) {
    if (!c.months.has(day.getMonth() + 1)) continue
    const dayOk = c.days.has(day.getDate())
    const weekdayOk = c.weekdays.has(day.getDay())
    const matches = c.dayRestricted && c.weekdayRestricted ? dayOk || weekdayOk : dayOk && weekdayOk
    if (!matches) continue
    for (const h of c.hours) {
      for (const m of c.minutes) {
        const t = new Date(day.getFullYear(), day.getMonth(), day.getDate(), h, m)
        if (t > from) return t
      }
    }
  }
  return null
}
