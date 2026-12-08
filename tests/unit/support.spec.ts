import { describe, expect, it } from 'vitest'
import type { Repository, SessionSummary } from '~~/shared/types'
import { countByDay, summarizeRepositories } from '../../server/utils/overview'
import { parseCommits, parseWorktrees } from '../../server/utils/repositories'
import { redact, safeText } from '../../server/utils/redact'
import { matchRepository } from '../../server/utils/sessions'
import { parseSkill } from '../../server/utils/scheduled'

const repo = (id: string, path: string): Repository => ({ id, name: id, path, addedAt: '' })

describe('redact', () => {
  it('よくある形のシークレットを伏せる', () => {
    expect(redact('Authorization: Bearer abc.def.ghi')).toBe('Authorization: Bearer [REDACTED]')
    expect(redact('password: hunter2hunter2')).toContain('[REDACTED]')
    expect(redact('AKIAABCDEFGHIJKLMNOP')).toBe('[REDACTED]')
  })
  it('伏せてから切り詰める（境界で分断されたシークレットを残さない）', () => {
    const secret = `ghp_${'a'.repeat(30)}`
    expect(safeText(`x ${secret}`, 10).text).not.toContain('ghp_')
  })
})

describe('matchRepository', () => {
  it('配下（worktree を含む）のディレクトリを一致させ、入れ子では深いほうを選ぶ', () => {
    const repos = [repo('a', '/w/app'), repo('b', '/w/app/.claude/worktrees/x')]
    expect(matchRepository('/w/app/src', repos)?.id).toBe('a')
    expect(matchRepository('/w/app/.claude/worktrees/x/src', repos)?.id).toBe('b')
  })
  it('前方一致だけの別ディレクトリは一致させない', () => {
    expect(matchRepository('/w/app-other', [repo('a', '/w/app')])).toBeNull()
  })
})

describe('parseWorktrees / parseCommits', () => {
  it('git worktree list --porcelain を読む', () => {
    const out = 'worktree /w/app\nHEAD 0123456789abcdef\nbranch refs/heads/main\n\nworktree /w/wt\nHEAD fedcba9876543210\ndetached'
    expect(parseWorktrees(out)).toEqual([
      { path: '/w/app', head: '01234567', branch: 'main' },
      { path: '/w/wt', head: 'fedcba98', branch: '(detached)' },
    ])
  })
  it('件名にタブがあっても欠けない', () => {
    expect(parseCommits('abc\tme\t1 day ago\tfix:\tpart')).toEqual([{ hash: 'abc', author: 'me', relative: '1 day ago', subject: 'fix:\tpart' }])
  })
})

describe('parseSkill', () => {
  it('frontmatter と本文を分ける', () => {
    expect(parseSkill('---\nname: x\ndescription: d: e\n---\n本文')).toEqual({ meta: { name: 'x', description: 'd: e' }, body: '本文' })
  })
  it('frontmatter が無ければ全体を本文にする', () => {
    expect(parseSkill('本文のみ')).toEqual({ meta: {}, body: '本文のみ' })
  })
})

describe('overview helpers', () => {
  const session = (over: Partial<SessionSummary>): SessionSummary => ({
    id: 'i', project: '', cwd: '', gitBranch: '', title: '', firstPrompt: '', startedAt: '', lastActivityAt: '2026-01-10T12:00:00', endedAt: '2026-01-10T12:00:00', sizeBytes: 0,
    status: 'idle', entrypoint: '', repositoryId: null, isWorktree: false, subagentCount: 0, scheduledTask: null, ...over,
  })

  it('日別件数は対象期間の全日を 0 埋めで返す', () => {
    const result = countByDay([session({}), session({}), session({ lastActivityAt: '2025-01-01T00:00:00' })], 3, new Date('2026-01-10T15:00:00'))
    expect(result.map((d) => d.count)).toEqual([0, 0, 2])
  })

  it('リポジトリ別に件数と実行中を集計する', () => {
    const rows = summarizeRepositories([repo('a', '/a'), repo('b', '/b')], [session({ repositoryId: 'a', status: 'running' }), session({ repositoryId: 'a' })])
    expect(rows.map((r) => [r.sessions, r.running])).toEqual([[2, 1], [0, 0]])
  })
})
