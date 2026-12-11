/** `v0.2.0` / `0.2.0` を比べる。a が新しければ正、同じなら 0、古ければ負 */
export function compareVersions(a, b) {
  const parse = (v) => String(v).replace(/^v/, '').split('.').map((n) => Number.parseInt(n, 10) || 0)
  const [x, y] = [parse(a), parse(b)]
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0)
    if (d !== 0) return d
  }
  return 0
}

/** 新しい版が出ているときだけ、更新の案内を返す（出ていない・読めないときは空） */
export function updateNotice(current, latestTag) {
  if (typeof latestTag !== 'string' || !/^v?\d+\.\d+\.\d+$/.test(latestTag)) return ''
  if (compareVersions(latestTag, current) <= 0) return ''
  return `新しい版 ${latestTag.replace(/^v/, '')} があります（今は ${current}）。\n更新するには、ターミナルで次を実行してください:\nbrew update && brew upgrade --cask agent-observatory`
}

/** GitHub の最新リリースのタグを取る。ネットワークがなくても起動を妨げないよう、短い時間で諦める */
export async function fetchLatestTag(repo, timeoutMs = 2000) {
  try {
    const res = await fetch(`https://api.github.com/repos/${repo}/releases/latest`, {
      headers: { accept: 'application/vnd.github+json', 'user-agent': 'agent-observatory' },
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!res.ok) return undefined
    const body = await res.json()
    return typeof body?.tag_name === 'string' ? body.tag_name : undefined
  } catch {
    return undefined
  }
}
