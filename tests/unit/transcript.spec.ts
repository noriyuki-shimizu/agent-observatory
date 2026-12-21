import { describe, expect, it } from 'vitest'
import { applyPlanCall, buildTranscript, summarizeTool } from '../../server/utils/transcript'

const user = (content: unknown, ts: string, extra: object = {}) => ({ type: 'user', timestamp: ts, message: { role: 'user', content }, ...extra })
const assistant = (content: unknown[], ts: string, id = 'm1', usage: object = {}) => ({
  type: 'assistant',
  timestamp: ts,
  message: { id, model: 'claude-test', content, usage },
})

describe('buildTranscript', () => {
  it('ユーザー入力ごとにターンを分け、応答とツール呼び出しを紐づける', () => {
    const result = buildTranscript([
      user('ファイルを読んで', '2026-01-01T00:00:00.000Z'),
      assistant([{ type: 'tool_use', id: 'tu1', name: 'Read', input: { file_path: '/a.ts' } }], '2026-01-01T00:00:01.000Z'),
      user([{ type: 'tool_result', tool_use_id: 'tu1', content: 'hello' }], '2026-01-01T00:00:03.000Z'),
      assistant([{ type: 'text', text: '読みました' }], '2026-01-01T00:00:04.000Z', 'm2'),
      user('次へ', '2026-01-01T00:00:10.000Z'),
    ])

    expect(result.turns).toHaveLength(2)
    const tool = result.turns[0]!.steps[0]!.tool!
    expect(tool.summary).toBe('/a.ts')
    expect(tool.result).toEqual({ text: 'hello', truncated: false, isError: false })
    expect(tool.durationMs).toBe(2000)
    expect(result.turns[0]!.steps[1]).toMatchObject({ kind: 'text', text: '読みました' })
    expect(result.stats.toolCalls).toBe(1)
    expect(result.stats.durationMs).toBe(10_000)
  })

  it('system-reminder などの機械的な入力は新しいターンにせず、進行中のターンの注記にする', () => {
    const result = buildTranscript([
      user('依頼', '2026-01-01T00:00:00.000Z'),
      user('<system-reminder>注意</system-reminder>', '2026-01-01T00:00:01.000Z', { isMeta: true }),
      assistant([{ type: 'text', text: '了解' }], '2026-01-01T00:00:02.000Z'),
    ])

    expect(result.turns).toHaveLength(1)
    expect(result.turns[0]!.steps.map((s) => s.kind)).toEqual(['system', 'text'])
    expect(result.stats.turns).toBe(1)
  })

  it('同じ応答 id の usage は 1 件として数える', () => {
    const usage = { output_tokens: 100, output_tokens_details: { thinking_tokens: 40 } }
    const result = buildTranscript([
      user('hi', '2026-01-01T00:00:00.000Z'),
      assistant([{ type: 'thinking', thinking: '' }], '2026-01-01T00:00:01.000Z', 'same', usage),
      assistant([{ type: 'text', text: 'ok' }], '2026-01-01T00:00:02.000Z', 'same', usage),
    ])

    expect(result.stats.usage.output).toBe(100)
    expect(result.stats.usage.thinking).toBe(40)
  })

  it('ターンごとに、応答の回数と内訳（新規の入力・キャッシュ読取・出力）を持つ。同じ応答 id は 1 回と数える', () => {
    const u1 = { input_tokens: 10, cache_read_input_tokens: 1000, output_tokens: 5 }
    const u2 = { input_tokens: 20, cache_read_input_tokens: 3000, cache_creation_input_tokens: 200, output_tokens: 7 }
    const result = buildTranscript([
      user('一つ目', '2026-01-01T00:00:00.000Z'),
      assistant([{ type: 'text', text: 'a' }], '2026-01-01T00:00:01.000Z', 'r1', u1),
      assistant([{ type: 'text', text: 'a2' }], '2026-01-01T00:00:02.000Z', 'r1', u1),
      assistant([{ type: 'text', text: 'b' }], '2026-01-01T00:00:03.000Z', 'r2', u2),
      user('二つ目', '2026-01-01T00:00:10.000Z'),
    ])

    expect(result.turns[0]!.calls).toBe(2)
    expect(result.turns[0]!.usage).toMatchObject({ input: 30, cacheRead: 4000, cacheCreate: 200, output: 12 })
    expect(result.turns[1]!.calls).toBe(0)
  })

  it('エラー結果と編集ファイルを集計し、シークレットは伏せる', () => {
    const result = buildTranscript([
      user('x', '2026-01-01T00:00:00.000Z'),
      assistant([{ type: 'tool_use', id: 'a', name: 'Edit', input: { file_path: '/src/a.ts', new_string: 'token=ghp_abcdefghijklmnopqrstuvwxyz0123' } }], '2026-01-01T00:00:01.000Z'),
      user([{ type: 'tool_result', tool_use_id: 'a', is_error: true, content: 'failed' }], '2026-01-01T00:00:02.000Z'),
    ])

    const tool = result.turns[0]!.steps[0]!.tool!
    expect(tool.result?.isError).toBe(true)
    expect(tool.input).not.toContain('ghp_abcdefghijklmnopqrstuvwxyz0123')
    expect(result.stats.editedFiles).toEqual(['/src/a.ts'])
  })

  it('サブエージェントを起動したツール呼び出しにログのファイル名を付ける', () => {
    const result = buildTranscript(
      [user('x', '2026-01-01T00:00:00.000Z'), assistant([{ type: 'tool_use', id: 'tu9', name: 'Agent', input: { description: '調査', subagent_type: 'Explore' } }], '2026-01-01T00:00:01.000Z')],
      { agentFiles: new Map([['tu9', 'agent-abc.jsonl']]) },
    )

    expect(result.turns[0]!.steps[0]!.tool).toMatchObject({ agentFile: 'agent-abc.jsonl', summary: '[Explore] 調査' })
  })
})

describe('applyPlanCall', () => {
  const items = [
    { content: 'a', status: 'in_progress' },
    { content: 'b', status: 'pending' },
  ]

  it('items で計画を置き、advance で進める', () => {
    let plan = applyPlanCall(null, 'mcp__ccd_turn__update_plan', { items })
    plan = applyPlanCall(plan, 'mcp__ccd_turn__update_plan', { advance: true })
    expect(plan?.map((p) => p.status)).toEqual(['completed', 'in_progress'])
  })

  it('done と start を適用する', () => {
    let plan = applyPlanCall(null, 'mcp__ccd_turn__update_plan', { items })
    plan = applyPlanCall(plan, 'mcp__ccd_turn__update_plan', { done: [1], start: 2 })
    expect(plan?.map((p) => p.status)).toEqual(['completed', 'in_progress'])
  })

  it('TodoWrite を計画として読む', () => {
    expect(applyPlanCall(null, 'TodoWrite', { todos: [{ content: 'x', status: 'pending' }] })).toEqual([{ content: 'x', status: 'pending' }])
  })

  it('無関係なツールでは変えない', () => {
    expect(applyPlanCall(items, 'Bash', {})).toBe(items)
  })
})

describe('summarizeTool', () => {
  it('Bash は最初の空でない行を返す', () => {
    expect(summarizeTool('Bash', { command: '\nls -la\necho 1' })).toBe('ls -la')
  })
  it('未知のツールは最初の文字列引数を返す', () => {
    expect(summarizeTool('mcp__x__y', { n: 1, q: 'hello' })).toBe('hello')
  })
})
