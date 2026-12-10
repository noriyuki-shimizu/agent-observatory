import { describe, expect, it } from 'vitest'
import { newestPerId, resolveActivity } from '../../server/utils/sessions'

const file = (id: string, mtimeMs: number, size = 1, dir = 'a') => ({ id, mtimeMs, size, dir })

describe('newestPerId', () => {
  it('同じ ID は新しいファイルだけ残す（ワークツリーから再開したセッション）', () => {
    const out = newestPerId([file('s1', 100, 1, 'worktree'), file('s1', 300, 1, 'main'), file('s2', 200)])
    expect(out).toHaveLength(2)
    expect(out.find((f) => f.id === 's1')!.dir).toBe('main')
  })
  it('更新時刻が同じときは大きいほうを残す', () => {
    expect(newestPerId([file('s1', 100, 5, 'small'), file('s1', 100, 9, 'big')])[0]!.dir).toBe('big')
  })
  it('重複がなければそのまま返す', () => {
    expect(newestPerId([file('a', 1), file('b', 2)])).toHaveLength(2)
  })
})

describe('resolveActivity（最終更新と実行中の判定）', () => {
  const NOW = Date.parse('2026-12-10T10:58:00.000Z')

  it('最後のイベントの時刻を最終更新にする。ファイルの更新時刻がタイトルの書き足しなどで新しくなっていても、動いたことにしない', () => {
    // 12/2 に終わったセッションを、12/10 19:51（JST）に開いて、メタデータが書き直された
    const mtimeMs = Date.parse('2026-12-10T10:51:59.000Z')
    const r = resolveActivity('2026-12-02T10:29:30.451Z', mtimeMs, NOW)
    expect(r.lastActivityAt).toBe('2026-12-02T10:29:30.451Z')
    expect(r.endedAt).toBe('2026-12-02T10:29:30.451Z')
    expect(r.status).toBe('idle')
  })

  it('最後のイベントが 90 秒以内なら実行中', () => {
    const r = resolveActivity('2026-12-10T10:57:00.000Z', NOW, NOW)
    expect(r.status).toBe('running')
  })

  it('最後のイベントが 90 秒より前なら、ファイルが今書かれていても実行中にしない', () => {
    const r = resolveActivity('2026-12-10T10:50:00.000Z', NOW - 1000, NOW)
    expect(r.status).toBe('idle')
  })

  it('イベントの時刻が読めないときは、ファイルの更新時刻で代用する', () => {
    const mtimeMs = Date.parse('2026-12-10T10:57:30.000Z')
    const r = resolveActivity('', mtimeMs, NOW)
    expect(r.lastActivityAt).toBe('2026-12-10T10:57:30.000Z')
    expect(r.endedAt).toBe('2026-12-10T10:57:30.000Z')
    expect(r.status).toBe('running')
  })

  it('壊れた時刻も、ファイルの更新時刻で代用する', () => {
    const r = resolveActivity('not-a-date', Date.parse('2026-12-01T00:00:00.000Z'), NOW)
    expect(r.lastActivityAt).toBe('2026-12-01T00:00:00.000Z')
  })
})
