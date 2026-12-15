import { createServer } from 'node:net'
import { describe, expect, it } from 'vitest'
// @ts-expect-error 型定義のない .mjs（Electron の主プロセスから使う）
import { browserUrl, DEFAULT_PORT, isPortFree, pickPort, preferredPort } from '../../electron/port.mjs'

describe('preferredPort', () => {
  it('指定がなければ、既定のポートを使う', () => {
    expect(preferredPort({})).toBe(DEFAULT_PORT)
  })
  it('環境変数 OBSERVATORY_PORT で変えられる', () => {
    expect(preferredPort({ OBSERVATORY_PORT: '4500' })).toBe(4500)
  })
  it.each(['abc', '', '80', '70000', '45.5', '-1'])('使えない値（%s）は無視して既定に戻す', (value) => {
    expect(preferredPort({ OBSERVATORY_PORT: value })).toBe(DEFAULT_PORT)
  })
})

describe('pickPort', () => {
  it('希望のポートが空いていれば、それを使う', async () => {
    expect(await pickPort(4310, async () => true)).toBe(4310)
  })
  it('使用中なら、+1 したポートを順に試す', async () => {
    const busy = new Set([4310, 4311])
    expect(await pickPort(4310, async (p: number) => !busy.has(p))).toBe(4312)
  })
  it('試す回数の中に空きがなければ、null を返す（呼び出し側で空きポートに切り替える）', async () => {
    expect(await pickPort(4310, async () => false, 3)).toBeNull()
  })
  it('試す範囲は、希望のポートから +1 ずつ（上限を超えない）', async () => {
    const tried: number[] = []
    await pickPort(65534, async (p: number) => (tried.push(p), false), 5)
    expect(tried).toEqual([65534, 65535])
  })
})

describe('isPortFree', () => {
  it('待ち受け中のポートは、使用中と判定する', async () => {
    const server = createServer()
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    const { port } = server.address() as { port: number }
    expect(await isPortFree(port)).toBe(false)
    await new Promise((resolve) => server.close(resolve))
    expect(await isPortFree(port)).toBe(true)
  })
  it('全インターフェースで待ち受けているポートも、使用中と判定する', async () => {
    const server = createServer()
    await new Promise<void>((resolve) => server.listen(0, '0.0.0.0', resolve))
    const { port } = server.address() as { port: number }
    expect(await isPortFree(port)).toBe(false)
    await new Promise((resolve) => server.close(resolve))
  })
})

describe('browserUrl', () => {
  const origin = 'http://127.0.0.1:4310'
  it('アプリのパスを、ブラウザで開くアドレスにする（クエリ・ハッシュも保つ）', () => {
    expect(browserUrl(origin, '/sessions/abc?view=prompts#top')).toBe('http://127.0.0.1:4310/sessions/abc?view=prompts#top')
  })
  it('パスでないもの、別のホストに向くものは、開かない', () => {
    for (const bad of ['https://evil.example/', '//evil.example/', '/\\evil.example', 'javascript:alert(1)', '', 'sessions', 42, null, undefined]) {
      expect(browserUrl(origin, bad)).toBeNull()
    }
  })
})
