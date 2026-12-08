// 期間の指定。「直近 N 日」と「開始日〜終了日」のどちらも、サーバーと画面で同じ規則で解釈する。
// 日付はこのマシンのローカル日付（YYYY-MM-DD）。

const DAY_MS = 86_400_000
const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/

/** 画面で選んだ期間。from と to が両方あれば範囲指定で、days より優先する */
export interface PeriodSelection {
  /** 直近 N 日。0 はすべて */
  days: number
  from: string
  to: string
}

/** サーバーが解釈した期間 */
export interface ResolvedPeriod {
  /** 直近 N 日（0 = すべて）。範囲指定のときは範囲の日数 */
  days: number
  custom: boolean
  /** この時刻（ms）以降を対象にする。0 = 下限なし */
  since: number
  /** この時刻（ms）以前を対象にする。上限なしは Infinity */
  until: number
  /** 応答の日付で絞るときの下限（'' = なし） */
  from: string
  /** 応答の日付で絞るときの上限（'' = なし） */
  to: string
}

const pad = (n: number) => String(n).padStart(2, '0')

/** ミリ秒の時刻を、ローカルの日付（YYYY-MM-DD）にする */
export function toDay(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** 実在する日付だけを Date（ローカルの 0 時）にする。2026-02-30 のようなものは null */
export function parseDay(day: string): Date | null {
  const m = DAY_PATTERN.exec(day)
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const date = new Date(y, mo - 1, d)
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d ? date : null
}

/** 日付を n 日ずらす（夏時間のある環境でも日付単位でずらす） */
export function addDays(day: string, n: number): string {
  const date = parseDay(day)
  if (!date) return day
  return toDay(new Date(date.getFullYear(), date.getMonth(), date.getDate() + n).getTime())
}

const text = (v: unknown) => (typeof v === 'string' ? v : '')

/**
 * クエリ（days、または from と to）から期間を決める。
 * from と to が実在する日付で from <= to のときだけ範囲指定とし、それ以外は days（無効なら defaultDays）にする。
 */
export function resolvePeriod(input: { days?: unknown; from?: unknown; to?: unknown }, defaultDays: number, now = Date.now()): ResolvedPeriod {
  const from = parseDay(text(input.from))
  const to = parseDay(text(input.to))
  if (from && to && from.getTime() <= to.getTime()) {
    const next = new Date(to.getFullYear(), to.getMonth(), to.getDate() + 1)
    return {
      days: Math.round((to.getTime() - from.getTime()) / DAY_MS) + 1,
      custom: true,
      since: from.getTime(),
      until: next.getTime() - 1,
      from: text(input.from),
      to: text(input.to),
    }
  }
  const raw = text(input.days)
  const parsed = Number(raw)
  const days = raw !== '' && Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : defaultDays
  return {
    days,
    custom: false,
    since: days > 0 ? now - days * DAY_MS : 0,
    until: Number.POSITIVE_INFINITY,
    from: days > 0 ? toDay(now - (days - 1) * DAY_MS) : '',
    to: '',
  }
}

/** 日付（YYYY-MM-DD）が期間に入るか。from / to が空なら、その側は制限なし */
export function containsDay(period: ResolvedPeriod, day: string): boolean {
  return day >= period.from && (period.to === '' || day <= period.to)
}

/** セッションの活動時間帯が期間と重なるか。開始が分からないときは最終活動で代用する */
export function overlapsPeriod(period: ResolvedPeriod, startedAt: string, lastActivityAt: string): boolean {
  const last = Date.parse(lastActivityAt)
  const start = Number.isNaN(Date.parse(startedAt)) ? last : Date.parse(startedAt)
  if (!Number.isNaN(last) && last < period.since) return false
  return Number.isNaN(start) || start <= period.until
}

/** 画面の選択を API のクエリにする */
export function periodQuery(p: PeriodSelection): { days: number } | { from: string; to: string } {
  return p.from && p.to ? { from: p.from, to: p.to } : { days: p.days }
}

/** 画面の表示用。範囲指定は「開始 〜 終了」（同じ日なら 1 日だけ） */
export function rangeLabel(from: string, to: string): string {
  return from === to ? from : `${from} 〜 ${to}`
}
