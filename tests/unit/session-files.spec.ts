import { describe, expect, it } from 'vitest'
import { newestPerId } from '../../server/utils/sessions'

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
