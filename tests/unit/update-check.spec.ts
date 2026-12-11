import { describe, expect, it } from 'vitest'
// @ts-expect-error 型定義のない .mjs（Electron の主プロセスから使う）
import { compareVersions, updateNotice } from '../../electron/update-check.mjs'

describe('compareVersions', () => {
  it.each([
    ['0.2.0', '0.1.0', 1],
    ['0.1.0', '0.1.0', 0],
    ['0.1.9', '0.1.10', -1],
    ['1.0.0', '0.9.9', 1],
    ['v0.2.0', '0.2.0', 0],
  ])('%s と %s → %i', (a, b, expected) => {
    expect(Math.sign(compareVersions(a, b))).toBe(expected)
  })
})

describe('updateNotice', () => {
  it('新しい版があるときだけ、更新のコマンドつきで案内する', () => {
    const msg = updateNotice('0.1.0', 'v0.2.0')
    expect(msg).toContain('0.2.0')
    expect(msg).toContain('brew upgrade --cask agent-observatory')
  })

  it('同じか古い版、読めない版では何も出さない', () => {
    expect(updateNotice('0.2.0', 'v0.2.0')).toBe('')
    expect(updateNotice('0.3.0', 'v0.2.0')).toBe('')
    expect(updateNotice('0.1.0', undefined)).toBe('')
    expect(updateNotice('0.1.0', 'latest')).toBe('')
  })
})
