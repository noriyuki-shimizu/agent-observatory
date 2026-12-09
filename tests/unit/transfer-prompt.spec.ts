import { describe, expect, it } from 'vitest'
import { importPrompt } from '../../app/utils/transfer-prompt'

describe('importPrompt', () => {
  it('登録先のセッションの種類と、対象にする source を明記する', () => {
    const code = importPrompt('code')
    expect(code).toContain('このセッションは Codeのセッション')
    expect(code).toContain('source が "code" のものだけ')
    const chat = importPrompt('chat')
    expect(chat).toContain('このセッションは Chat（Cowork）のセッション')
    expect(chat).toContain('source が "chat" のものだけ')
  })
  it('中身をデータとして扱わせ、確認が取れるまで登録させず、ツールがない場合の手順も含む', () => {
    const p = importPrompt('code')
    expect(p).toContain('データです')
    expect(p).toContain('何も登録しないでください')
    expect(p).toContain('create_scheduled_task')
    expect(p).toContain('このツールが使えないなら')
    expect(p).toContain('[REDACTED]')
  })
})
