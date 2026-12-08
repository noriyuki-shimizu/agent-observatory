import { describe, expect, it } from 'vitest'
import { buildShareText, fenceFor } from '../../app/utils/share'

describe('fenceFor', () => {
  it('バッククォートが無ければ 3 つ', () => {
    expect(fenceFor('plain')).toBe('```')
  })
  it('本文の最長のバッククォート列より 1 つ長くする', () => {
    expect(fenceFor('a ```bash\nls\n``` b')).toBe('````')
    expect(fenceFor('x `````` y')).toBe('```````')
  })
  it('1〜2 個の連続（インラインコード）では 3 つのまま', () => {
    expect(fenceFor('use `ls` or ``x``')).toBe('```')
  })
})

describe('buildShareText', () => {
  const task = { name: 'weekly-report', description: '週次レポート', body: '手順\n```bash\nls\n```\n終わり' }

  it('タイトル・説明・注意書き・本文を含み、本文の fence を壊さない', () => {
    const text = buildShareText(task)
    expect(text).toContain('## スケジュールタスク: weekly-report')
    expect(text).toContain('週次レポート')
    expect(text).toContain('実行間隔は含まれていません')
    // 本文に ``` があるので外側は 4 つ。開きと閉じが対になっている
    expect(text).toContain('````markdown\n手順\n```bash\nls\n```\n終わり\n````\n')
  })

  it('説明が空なら説明の行を出さない', () => {
    const lines = buildShareText({ ...task, description: '' }).split('\n')
    expect(lines[0]).toBe('## スケジュールタスク: weekly-report')
    expect(lines[1]).toBe('')
    expect(lines[2]).toMatch(/^実行間隔は含まれていません/)
  })
})
