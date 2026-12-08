export function relativeTime(iso: string, now: number = useNow().value): string {
  if (!iso) return '-'
  const diff = Math.max(0, now - Date.parse(iso))
  const sec = Math.floor(diff / 1000)
  if (sec < 60) return `${sec}秒前`
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min}分前`
  const hour = Math.floor(min / 60)
  if (hour < 24) return `${hour}時間前`
  return `${Math.floor(hour / 24)}日前`
}

export function formatDateTime(iso: string): string {
  if (!iso) return '-'
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}

export function formatDuration(ms: number | undefined): string {
  if (ms === undefined) return ''
  if (ms < 1000) return `${ms}ms`
  const sec = Math.round(ms / 1000)
  if (sec < 60) return `${sec}秒`
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min}分${sec % 60}秒`
  return `${Math.floor(min / 60)}時間${min % 60}分`
}

export function formatTokens(n: number): string {
  if (n < 1000) return String(n)
  if (n < 1_000_000) return `${(n / 1000).toFixed(1)}k`
  return `${(n / 1_000_000).toFixed(1)}M`
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n}B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)}KB`
  return `${(n / 1024 / 1024).toFixed(1)}MB`
}

/** 長いパスは末尾 2 階層だけにする（全体は title 属性で見せる） */
export function shortPath(path: string): string {
  const parts = path.split('/').filter(Boolean)
  return parts.length <= 2 ? path : `…/${parts.slice(-2).join('/')}`
}

/** mcp__server__tool を「server › tool」にする */
export function toolLabel(name: string): string {
  const m = name.match(/^mcp__(.+?)__(.+)$/)
  if (!m) return name
  const server = m[1]!.length > 14 ? `${m[1]!.slice(0, 8)}…` : m[1]
  return `${server} › ${m[2]}`
}

/** 未来の時刻までの目安（「3時間後」など）。過去なら「-」 */
export function untilTime(iso: string, now: number = useNow().value): string {
  if (!iso) return '-'
  const diff = Date.parse(iso) - now
  if (diff <= 0) return '-'
  const min = Math.floor(diff / 60000)
  if (min < 1) return '1分以内'
  if (min < 60) return `${min}分後`
  const hour = Math.floor(min / 60)
  if (hour < 24) return `${hour}時間後`
  return `${Math.floor(hour / 24)}日後`
}
