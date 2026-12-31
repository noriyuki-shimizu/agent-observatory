import { describe, expect, it } from 'vitest'
import { FactsBuilder } from '../../server/utils/facts'
import { countByService } from '../../server/utils/overview'
import { fromAntigravity } from '../../server/utils/providers/antigravity'
import { fromChatgpt } from '../../server/utils/providers/chatgpt'
import { fromRollout } from '../../server/utils/providers/codex'
import { fromConversation, replay } from '../../server/utils/providers/gemini'
import { buildTranscript } from '../../server/utils/transcript'

const ts = '2026-12-30T01:00:00.000Z'
const factsOf = (events: unknown[]) => {
  const b = new FactsBuilder()
  for (const e of events) b.add(e)
  return b.build()
}
const sum = (usage: Record<string, { input: number; output: number; cacheRead: number }>) => Object.values(usage)

describe('Codex の記録', () => {
  const item = (type: string, payload: object) => ({ timestamp: ts, type, payload })
  const tokens = item('event_msg', { type: 'token_count', info: { total_token_usage: { total_tokens: 130 }, last_token_usage: { input_tokens: 100, cached_input_tokens: 40, output_tokens: 30, reasoning_output_tokens: 10 } } })
  const session = fromRollout([
    item('session_meta', { cwd: '/repo', git: { branch: 'main' } }),
    item('response_item', { type: 'message', role: 'user', content: [{ type: 'input_text', text: '<environment_context>x</environment_context>' }] }),
    item('turn_context', { model: 'gpt-x', cwd: '/repo' }),
    item('event_msg', { type: 'user_message', message: 'テストを直して' }),
    item('response_item', { type: 'function_call', name: 'shell', call_id: 'c1', arguments: JSON.stringify({ command: ['bash', '-lc', 'git status'] }) }),
    item('response_item', { type: 'function_call_output', call_id: 'c1', output: 'Exit code: 1\nerror' }),
    item('response_item', { type: 'custom_tool_call', name: 'apply_patch', call_id: 'c2', input: '*** Begin Patch\n*** Update File: a.ts\n' }),
    item('response_item', { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: '直しました' }] }),
    tokens,
    tokens,
  ])

  it('差し込みの文章は依頼にせず、作業ディレクトリとブランチを読む', () => {
    expect(session.events.filter((e) => e.type === 'user' && typeof e.message.content === 'string').map((e) => e.message.content)).toEqual(['テストを直して'])
    expect([session.cwd, session.gitBranch]).toEqual(['/repo', 'main'])
  })

  it('ツールを Claude の名前にそろえ、失敗を数える', () => {
    const facts = factsOf(session.events)
    expect(facts.toolCounts).toEqual({ Bash: 1, Edit: 1 })
    expect(facts.bashPrefixes).toEqual({ 'git status': 1 })
    expect(facts.failedCount).toBe(1)
  })

  it('同じ累計の通知は 1 回だけ数え、キャッシュ分を入力から分ける', () => {
    expect(sum(factsOf(session.events).usage)).toMatchObject([{ input: 60, output: 30, cacheRead: 40 }])
    expect(buildTranscript(session.events).stats.models).toEqual(['gpt-x'])
  })
})

describe('Codex の新しい形の記録（paginated）', () => {
  it('item_completed の UserMessage を依頼にし、応答の項目の差し込みは数えない', () => {
    const item = (type: string, payload: object) => ({ timestamp: ts, type, payload })
    const { events } = fromRollout([
      item('response_item', { type: 'message', role: 'user', content: [{ type: 'input_text', text: '差し込まれた説明' }] }),
      item('event_msg', { type: 'item_completed', item: { type: 'UserMessage', content: [{ type: 'text', text: 'こんにちは\n' }] } }),
    ])
    expect(events.map((e) => e.message.content)).toEqual(['こんにちは'])
  })
})

describe('Antigravity CLI の記録', () => {
  const events = fromAntigravity([
    { step_index: 0, source: 'USER_EXPLICIT', type: 'USER_INPUT', created_at: ts, content: '<USER_REQUEST>\nこんにちは\n</USER_REQUEST>\n<ADDITIONAL_METADATA>\n時刻\n</ADDITIONAL_METADATA>' },
    { step_index: 1, source: 'MODEL', type: 'PLANNER_RESPONSE', created_at: ts, model: 'gemini-x', input_tokens: 100, cache_read_tokens: 0, output_tokens: 20, content: 'はい' },
  ])

  it('依頼の本文だけを読み、応答とトークンを数える', () => {
    expect(events[0]!.message.content).toBe('こんにちは')
    expect(sum(factsOf(events).usage)).toMatchObject([{ input: 100, output: 20 }])
    expect(buildTranscript(events).stats.models).toEqual(['gemini-x'])
  })
})

describe('Gemini CLI の記録', () => {
  const user = { id: 'u1', type: 'user', timestamp: ts, content: [{ text: 'README を読んで' }] }
  const reply = { id: 'g1', type: 'gemini', timestamp: ts, content: '読みました', model: 'gemini-x', tokens: { input: 50, output: 5, cached: 20, thoughts: 2 }, toolCalls: [{ id: 't1', name: 'read_file', args: { file_path: 'README.md' }, status: 'success', result: 'ok', timestamp: ts }] }

  it('巻き戻しを反映する', () => {
    const { messages } = replay([{ sessionId: 's', projectHash: 'h' }, user, reply, { id: 'u2', type: 'user', content: 'x' }, { $rewindTo: 'u2' }])
    expect(messages.map((m) => m.id)).toEqual(['u1', 'g1'])
  })

  it('依頼・ツール・トークンを読む', () => {
    const facts = factsOf(fromConversation([user, reply]))
    expect(facts.toolCounts).toEqual({ Read: 1 })
    expect(sum(facts.usage)).toMatchObject([{ input: 30, output: 7, cacheRead: 20 }])
  })
})

describe('ChatGPT のエクスポート', () => {
  const node = (id: string, parent: string | null, role: string, text: string, extra: object = {}) => ({ [id]: { id, parent, message: { author: { role }, create_time: 1798592400, content: { content_type: 'text', parts: [text] }, ...extra } } })
  const session = fromChatgpt({
    title: '相談',
    create_time: 1798592400,
    current_node: 'a2',
    mapping: {
      ...node('u', null, 'user', 'Vue の相談'),
      ...node('a1', 'u', 'assistant', '捨てた回答'),
      ...node('a2', 'u', 'assistant', '採用した回答', { metadata: { model_slug: 'gpt-x' } }),
    },
  })

  it('画面で見えている枝だけを読む', () => {
    const turns = buildTranscript(session.events).turns
    expect(turns).toHaveLength(1)
    expect(turns[0]!.steps.map((s) => ('text' in s ? s.text : ''))).toEqual(['採用した回答'])
    expect(session.title).toBe('相談')
  })
})

describe('countByService', () => {
  it('サービスごとに数えて、多い順に並べる', () => {
    const sessions = [{ source: 'code' }, { source: 'codex' }, { source: 'codex' }] as Parameters<typeof countByService>[0]
    expect(countByService(sessions)).toEqual([{ source: 'codex', sessions: 2 }, { source: 'code', sessions: 1 }])
  })
})
