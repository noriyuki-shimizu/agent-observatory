import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { readHead } from '../../server/utils/sessions'

const user = (content: string) => JSON.stringify({ type: 'user', cwd: '/repo', timestamp: '2026-12-08T01:00:00.000Z', message: { role: 'user', content } })

describe('readHead', () => {
  let dir = ''
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'head-'))
  })
  afterAll(() => rm(dir, { recursive: true, force: true }))

  it('スキル本文は飛ばす', async () => {
    const path = join(dir, 'b.jsonl')
    await writeFile(path, [user('Base directory for this skill: /x'), user('PR を作って')].join('\n'))
    expect((await readHead(path)).firstPrompt).toBe('PR を作って')
  })

  it('会話の自動要約は飛ばして、次の依頼を最初の依頼にする', async () => {
    const path = join(dir, 'a.jsonl')
    const toolResults = Array.from({ length: 300 }, () => JSON.stringify({ type: 'user', cwd: '/repo', message: { content: [{ type: 'tool_result', content: 'ok' }] } }))
    await writeFile(path, [user('This session is being continued from a previous conversation.'), ...toolResults, user('テストを直して')].join('\n'))
    expect((await readHead(path)).firstPrompt).toBe('テストを直して')
  })
})
