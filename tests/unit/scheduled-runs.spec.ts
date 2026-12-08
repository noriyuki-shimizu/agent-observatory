import { describe, expect, it } from 'vitest'
import type { ChatRun, SessionSummary } from '~~/shared/types'
import { attachRuns } from '../../server/utils/scheduled'
import { lastEventTimestamp, lastTitle, parseScheduledTask } from '../../server/utils/sessions'

const run = (id: string, scheduledTask: string | null, startedAt: string): SessionSummary => ({
  id, source: 'code', project: '', cwd: '', gitBranch: '', title: id, firstPrompt: '', startedAt, lastActivityAt: startedAt, endedAt: startedAt, sizeBytes: 0,
  status: 'idle', entrypoint: '', repositoryId: null, isWorktree: false, subagentCount: 0, scheduledTask,
})

type Definition = Parameters<typeof attachRuns>[0][number]

const task = (id: string, name = id, source: Definition['source'] = 'code'): Definition => ({
  source, id, name, displayName: name, description: '', body: '', redacted: false, updatedAt: '', schedule: null,
})

describe('parseScheduledTask', () => {
  it('先頭の <scheduled-task name="…"> からタスク名を取る', () => {
    expect(parseScheduledTask('<scheduled-task name="weekly" file="/x/SKILL.md">\nThis is an automated run')).toBe('weekly')
  })
  it('先頭以外に出てきたタグや、普通の入力では空にする', () => {
    expect(parseScheduledTask('メモ: <scheduled-task name="weekly">')).toBe('')
    expect(parseScheduledTask('こんにちは')).toBe('')
  })
})

describe('attachRuns', () => {
  it('タスクごとに実行を新しい順で付け、件数を数える', () => {
    const { tasks } = attachRuns(
      [task('a'), task('b')],
      [run('1', 'a', '2026-01-01T00:00:00Z'), run('2', 'a', '2026-01-03T00:00:00Z'), run('3', null, '2026-01-02T00:00:00Z')],
    )
    expect(tasks[0]!.runs.map((r) => r.id)).toEqual(['2', '1'])
    expect(tasks[0]!.runCount).toBe(2)
    expect(tasks[1]!.runs).toEqual([])
    expect(tasks[1]!.runCount).toBe(0)
  })

  it('表示件数は 10 件に絞るが、実行回数は全件を数える', () => {
    const sessions = Array.from({ length: 12 }, (_, i) => run(`r${i}`, 'a', `2026-01-${String(i + 1).padStart(2, '0')}T00:00:00Z`))
    const [t] = attachRuns([task('a')], sessions).tasks
    expect(t!.runs).toHaveLength(10)
    expect(t!.runCount).toBe(12)
    expect(t!.runs[0]!.id).toBe('r11')
  })

  it('id でも name でも突き合わせ、同じ実行を二重に数えない', () => {
    const { tasks } = attachRuns([task('dir-a', 'name-a')], [run('1', 'dir-a', '2026-01-01T00:00:00Z'), run('2', 'name-a', '2026-01-02T00:00:00Z')])
    expect(tasks[0]!.runCount).toBe(2)
  })

  it('定義が見つからないタスクの実行は unmatchedRuns に返す', () => {
    const { unmatchedRuns, tasks } = attachRuns([task('a')], [run('x', 'deleted-task', '2026-01-01T00:00:00Z')])
    expect(unmatchedRuns.map((r) => r.id)).toEqual(['x'])
    expect(tasks[0]!.runCount).toBe(0)
  })
})

describe('attachRuns（Chat のタスク）', () => {
  const chatRun = (id: string, startedAt: string): ChatRun => ({ id, startedAt, endedAt: startedAt, title: id, model: 'm', status: 'idle' })

  it('Chat のタスクには chatRuns を付け、Code 側の runs は空にする', () => {
    const chat = new Map([['c', [chatRun('2', '2026-01-02T00:00:00Z'), chatRun('1', '2026-01-01T00:00:00Z')]]])
    const { tasks } = attachRuns([task('c', 'c', 'chat'), task('a')], [], chat)
    expect(tasks[0]!.chatRuns.map((r) => r.id)).toEqual(['2', '1'])
    expect(tasks[0]!.runs).toEqual([])
    expect(tasks[0]!.runCount).toBe(2)
    expect(tasks[1]!.chatRuns).toEqual([])
  })

  it('Chat の表示は 10 件に絞るが、回数は全件', () => {
    const many = Array.from({ length: 12 }, (_, i) => chatRun(`r${i}`, `2026-01-${String(i + 1).padStart(2, '0')}T00:00:00Z`))
    const [t] = attachRuns([task('c', 'c', 'chat')], [], new Map([['c', many]])).tasks
    expect(t!.chatRuns).toHaveLength(10)
    expect(t!.runCount).toBe(12)
  })

  it('Chat のタスク名で Code 側の実行を未突き合わせ扱いにしない', () => {
    const { unmatchedRuns } = attachRuns([task('c', 'c', 'chat')], [run('x', 'c', '2026-01-01T00:00:00Z')])
    expect(unmatchedRuns).toEqual([])
  })
})

describe('lastEventTimestamp', () => {
  it('末尾から、timestamp を持つ最後の行の時刻を返す（後から書き足されたタイトル行は無視）', () => {
    const lines = [
      '{"type":"assistant","timestamp":"2026-01-01T00:10:00.000Z"}',
      '{"type":"custom-title","customTitle":"t","sessionId":"s"}',
      '{"type":"last-prompt","lastPrompt":"x"}',
    ]
    expect(lastEventTimestamp(lines)).toBe('2026-01-01T00:10:00.000Z')
  })
  it('壊れた行や時刻が無いときは空にする', () => {
    expect(lastEventTimestamp(['{"timestamp":"2026-01-01', '{"type":"x"}'])).toBe('')
  })
})

describe('lastTitle', () => {
  it('最後のタイトルを返す', () => {
    expect(lastTitle(['{"type":"custom-title","customTitle":"古い"}', '{"type":"custom-title","customTitle":"新しい"}'])).toBe('新しい')
  })
})
