import type { ScheduleHealth } from '~~/shared/types'
import { nextCronRun } from './cron'

export interface RunTime {
  id: string
  startedAt: string
  endedAt: string
}

const LATE_MS = 30 * 60_000
const SLOW_MIN_MS = 10 * 60_000
/** 直近の予定は、実行が始まるまでの猶予を見て数えない（jitter・起動待ち） */
const GRACE_MS = 20 * 60_000
const MAX_MISSED_LISTED = 20

const median = (xs: number[]): number => {
  if (xs.length === 0) return 0
  const s = [...xs].sort((a, b) => a - b)
  const mid = Math.floor(s.length / 2)
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2
}

/**
 * cron の予定と実際の実行を突き合わせる。
 * 予定の時刻から次の予定の直前までに始まった最初の実行を、その予定の実行とみなす。
 * 見つからなければ「未実行」（アプリが止まっていた・スリープしていたなど）。
 */
export function computeHealth(cron: string, runs: RunTime[], now: Date, windowDays: number, createdAt: string | null): ScheduleHealth | null {
  const windowStart = now.getTime() - windowDays * 86_400_000
  const created = createdAt ? Date.parse(createdAt) : 0
  const from = new Date(Math.max(windowStart, created))
  const slots: Date[] = []
  for (let t = nextCronRun(cron, new Date(from.getTime() - 1)); t && t.getTime() < now.getTime() - GRACE_MS && slots.length < 5000; t = nextCronRun(cron, t)) {
    slots.push(t)
  }
  if (slots.length === 0 && nextCronRun(cron, now) === null) return null

  const starts = runs.map((r) => ({ ...r, t: Date.parse(r.startedAt) })).filter((r) => !Number.isNaN(r.t)).sort((a, b) => a.t - b.t)
  const missed: string[] = []
  let ran = 0
  let late = 0
  let maxDelay = 0
  let cursor = 0
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i]!.getTime()
    const end = i + 1 < slots.length ? slots[i + 1]!.getTime() : now.getTime() + 1
    while (cursor < starts.length && starts[cursor]!.t < slot) cursor++
    const hit = starts[cursor]
    if (hit && hit.t < end) {
      ran++
      const delay = hit.t - slot
      maxDelay = Math.max(maxDelay, delay)
      if (delay > LATE_MS) late++
      cursor++
    } else {
      missed.push(slots[i]!.toISOString())
    }
  }

  const elapsed = starts.map((r) => ({ id: r.id, startedAt: r.startedAt, ms: Date.parse(r.endedAt) - r.t })).filter((r) => r.ms >= 0)
  const med = elapsed.length >= 5 ? median(elapsed.map((r) => r.ms)) : 0
  const slow = med
    ? elapsed
        .filter((r) => r.ms > med * 3 && r.ms > SLOW_MIN_MS && Date.parse(r.startedAt) >= windowStart)
        .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
        .slice(0, 5)
        .map((r) => ({ id: r.id, startedAt: r.startedAt, elapsedMs: r.ms }))
    : []

  return {
    windowDays,
    expected: slots.length,
    ran,
    missedCount: missed.length,
    missed: missed.reverse().slice(0, MAX_MISSED_LISTED),
    lateCount: late,
    maxDelayMs: maxDelay,
    medianElapsedMs: med,
    slow,
  }
}
