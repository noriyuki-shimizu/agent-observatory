import { describe, expect, it } from 'vitest'
import { buildPromptList } from '../../server/utils/prompts'
import type { Turn } from '../../shared/types'

const turn = (id: string, prompt: string, extra: Partial<Turn> = {}): Turn => ({
  id,
  ts: `2026-12-10T0${id}:00:00.000Z`,
  endTs: `2026-12-10T0${id}:05:00.000Z`,
  prompt,
  promptTruncated: false,
  isSystem: false,
  steps: [],
  usage: { input: 0, output: 0, cacheRead: 0, cacheCreate: 0, thinking: 0 },
  calls: 0,
  toolCounts: {},
  ...extra,
})

describe('buildPromptList', () => {
  it('ユーザー本人の入力だけを、古い順に、1 から番号を付けて返す', () => {
    const r = buildPromptList([turn('1', '最初の依頼'), turn('2', '<system-reminder>x</system-reminder>', { isSystem: true }), turn('3', '次の依頼')])
    expect(r.prompts.map((p) => [p.index, p.text])).toEqual([
      [1, '最初の依頼'],
      [2, '次の依頼'],
    ])
    expect(r.total).toBe(2)
    expect(r.systemCount).toBe(1)
  })

  it('コンテキストが尽きたときに自動で作られる「前の会話の要約」は、本人のプロンプトではないので除く', () => {
    const r = buildPromptList([
      turn('1', 'This session is being continued from a previous conversation that ran out of context. The summary below covers the earlier portion of the conversation.\n\nSummary: ...'),
      turn('2', '続きをお願いします'),
    ])
    expect(r.prompts.map((p) => p.text)).toEqual(['続きをお願いします'])
    expect(r.systemCount).toBe(1)
  })

  it('時刻と、途中までしか記録できなかったことを引き継ぐ', () => {
    const r = buildPromptList([turn('1', '長い入力', { promptTruncated: true })])
    expect(r.prompts[0]).toMatchObject({ id: '1', ts: '2026-12-10T01:00:00.000Z', truncated: true })
  })

  it('空白だけの入力は数えない', () => {
    const r = buildPromptList([turn('1', '  \n '), turn('2', '本文')])
    expect(r.prompts).toHaveLength(1)
    expect(r.prompts[0]!.index).toBe(1)
  })

  it('記録がなければ空', () => {
    expect(buildPromptList([])).toEqual({ prompts: [], total: 0, systemCount: 0 })
  })
})
