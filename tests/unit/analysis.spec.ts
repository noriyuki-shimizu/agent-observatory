import { describe, expect, it } from 'vitest'
import type { SessionSummary } from '~~/shared/types'
import { resolvePeriod } from '~~/shared/utils/period'
import { buildPermissions, buildUsage, peakConcurrency, ruleAllows, searchFacts, type FactSet } from '../../server/utils/analysis'
import { bashPrefixes, classifyFailure, FactsBuilder, isCorrection } from '../../server/utils/facts'

const user = (content: unknown, ts = '2026-12-08T01:00:00.000Z', extra: object = {}) => ({ type: 'user', timestamp: ts, message: { role: 'user', content }, ...extra })
const assistant = (id: string, blocks: unknown[], usage: object, ts = '2026-12-08T01:00:05.000Z', model = 'claude-x') => ({
  type: 'assistant', timestamp: ts, message: { id, model, usage, content: blocks },
})
const toolUse = (id: string, name: string, input: object) => ({ type: 'tool_use', id, name, input })
const toolResult = (id: string, content: string, isError = false) => user([{ type: 'tool_result', tool_use_id: id, content, is_error: isError }], '2026-12-08T01:00:09.000Z')

describe('bashPrefixes', () => {
  it('git・pnpm などは 2 語、それ以外は 1 語。cd・環境変数・フラグは除く', () => {
    expect(bashPrefixes('cd /x && FOO=1 git status -s | head -3')).toEqual(['git status', 'head'])
    expect(bashPrefixes('pnpm test; ls -la')).toEqual(['pnpm test', 'ls'])
    expect(bashPrefixes('git -C /x log')).toEqual(['git'])
  })
  it('引用符の中身・ヒアドキュメント・記号だけの語はコマンドに数えない', () => {
    expect(bashPrefixes('echo "a && rm -rf x" | grep \'b; c\'')).toEqual(['echo', 'grep'])
    expect(bashPrefixes('cat <<EOF\nconst x = 1\nEOF')).toEqual(['cat'])
    expect(bashPrefixes('for f in a b; do echo $f; done')).toEqual(['echo'])
    expect(bashPrefixes('node -e "\nconst a=1\n"')).toEqual(['node'])
  })
})

describe('FactsBuilder', () => {
  const build = () => {
    const b = new FactsBuilder()
    b.add(user('ログイン画面を直して'))
    b.add(assistant('m1', [{ type: 'text', text: '直します' }, toolUse('t1', 'Edit', { file_path: '/repo/a.ts' })], { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 100 }))
    // 同じ応答 id の 2 行目（同じ usage）は二重に数えない
    b.add(assistant('m1', [toolUse('t2', 'Bash', { command: 'git commit -m "fix login"' })], { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 100 }))
    b.add(toolResult('t2', '[feature/login abc1234] fix login\n 1 file changed'))
    b.add(assistant('m2', [toolUse('t3', 'Bash', { command: 'gh pr create --title x' })], { input_tokens: 1, output_tokens: 1 }, '2026-12-09T01:00:00.000Z', 'claude-y'))
    b.add(toolResult('t3', 'https://github.com/org/repo/pull/12'))
    b.add(assistant('m3', [toolUse('t4', 'Bash', { command: 'rm -rf x' })], { input_tokens: 1, output_tokens: 1 }, '2026-12-09T01:01:00.000Z', 'claude-y'))
    b.add(toolResult('t4', "The user doesn't want to proceed with this tool use. The tool use was rejected", true))
    return b.build()
  }

  it('応答 id ごとに usage を 1 回だけ数え、日付とモデルで分ける', () => {
    const f = build()
    expect(f.usage['2026-12-08|claude-x']).toMatchObject({ input: 10, output: 5, cacheRead: 100 })
    expect(Object.keys(f.usage).sort()).toEqual(['2026-12-08|claude-x', '2026-12-09|claude-y'])
  })

  it('コミット・PR・編集ファイルを、直前の指示つきで拾う', () => {
    const docs = build().docs
    expect(docs.find((d) => d.k === 'commit')).toMatchObject({ t: 'abc1234 fix login (feature/login)', c: 'ログイン画面を直して' })
    expect(docs.find((d) => d.k === 'pr')!.t).toBe('https://github.com/org/repo/pull/12')
    expect(docs.find((d) => d.k === 'file')!.t).toBe('/repo/a.ts')
  })

  it('拒否された呼び出しを数え、Bash のコマンド先頭を集計する', () => {
    const f = build()
    expect(f.deniedCount).toBe(1)
    expect(f.failed[0]).toMatchObject({ tool: 'Bash', summary: 'rm -rf x', cause: 'user' })
    expect(f.bashPrefixes).toMatchObject({ 'git commit': 1, 'gh pr': 1, rm: 1 })
  })

  it('system-reminder や isMeta の入力は指示として索引に入れない', () => {
    const b = new FactsBuilder()
    b.add(user('<system-reminder>x</system-reminder>'))
    b.add(user('メタ', undefined, { isMeta: true }))
    expect(b.build().docs).toEqual([])
  })

  it('シークレットらしき文字列は索引に入れる前に伏せる', () => {
    const b = new FactsBuilder()
    b.add(user('token=ghp_abcdefghijklmnopqrstuvwxyz0123456789ABCD を使って'))
    expect(b.build().docs[0]!.t).not.toContain('ghp_abcdefghijklmnopqrstuvwxyz0123456789ABCD')
  })
})

const session = (id: string, over: Partial<SessionSummary> = {}): SessionSummary => ({
  id, source: 'code', project: '', cwd: '/repo', gitBranch: 'main', title: id, firstPrompt: '', startedAt: '2026-12-08T01:00:00.000Z', lastActivityAt: '', endedAt: '2026-12-08T02:00:00.000Z',
  sizeBytes: 0, status: 'idle', entrypoint: '', repositoryId: 'r1', isWorktree: false, subagentCount: 0, scheduledTask: null, ...over,
})

describe('searchFacts / buildUsage / buildPermissions', () => {
  const facts = (() => {
    const b = new FactsBuilder()
    b.add(user('ログイン画面を直して'))
    b.add(assistant('m1', [toolUse('t1', 'Bash', { command: 'git status' }), toolUse('t2', 'Bash', { command: 'rm x' })], { input_tokens: 4, output_tokens: 6 }))
    return b.build()
  })()
  const set: FactSet = { sessions: [session('s1'), session('s2', { scheduledTask: 'daily' })], facts: new Map([['s1', facts], ['s2', facts]]) }

  it('語をすべて含む行だけを、種類で絞って返す', () => {
    expect(searchFacts(set, 'ログイン 画面', 'prompt').total).toBe(2)
    expect(searchFacts(set, 'ログイン', 'tool').total).toBe(0)
    expect(searchFacts(set, '', 'all').hits).toEqual([])
  })

  it('使用量はスケジュール実行と手動に分けて集計する', () => {
    const u = buildUsage(set, resolvePeriod({ days: '0' }, 30), [{ id: 'r1', name: 'repo', path: '/repo', addedAt: '' }])
    expect(u.total.output).toBe(12)
    expect(u.scheduled.output).toBe(6)
    expect(u.interactive.output).toBe(6)
    expect(u.byRepository[0]!.label).toBe('repo')
    expect(u.byScheduledTask.map((b) => b.key)).toEqual(['daily'])
  })

  it('検索は、範囲指定の日付に入る行だけを返す', () => {
    const range = (from: string, to: string) => searchFacts(set, 'ログイン', 'prompt', 'all', resolvePeriod({ from, to }, 30))
    expect(range('2026-12-08', '2026-12-08').total).toBe(2)
    expect(range('2026-12-01', '2026-12-07').total).toBe(0)
    expect(range('2026-12-09', '2026-12-31').total).toBe(0)
  })

  it('出どころ（Code / Chat）で絞り込める', () => {
    const mixed: FactSet = { sessions: [session('s1'), session('s2', { source: 'chat' })], facts: set.facts }
    expect(searchFacts(mixed, 'ログイン', 'prompt').total).toBe(2)
    const chat = searchFacts(mixed, 'ログイン', 'prompt', 'chat')
    expect(chat.total).toBe(1)
    expect(chat.hits[0]!.session.source).toBe('chat')
    expect(chat.sessionsSearched).toBe(1)
  })

  it('使用量は、期間より前の日付の応答を数えない（0 = すべて）', () => {
    const now = Date.parse('2026-12-20T00:00:00')
    const last = (days: number) => buildUsage(set, resolvePeriod({ days: String(days) }, 30, now), [])
    expect(last(3).total.output).toBe(0)
    expect(last(30).total.output).toBe(12)
    expect(last(30).byDay.map((b) => b.key)).toEqual(['2026-12-08'])
  })

  it('使用量は、範囲指定の開始日〜終了日（両端を含む）の応答だけを数える', () => {
    const range = (from: string, to: string) => buildUsage(set, resolvePeriod({ from, to }, 30), [])
    expect(range('2026-12-08', '2026-12-08').total.output).toBe(12)
    expect(range('2026-12-01', '2026-12-31').byDay.map((b) => b.key)).toEqual(['2026-12-08'])
    expect(range('2026-12-01', '2026-12-07').total.output).toBe(0)
    expect(range('2026-12-09', '2026-12-20').total.output).toBe(0)
    expect(range('2026-12-08', '2026-12-08')).toMatchObject({ from: '2026-12-08', to: '2026-12-08' })
  })

  it('許可ルールで通るものは allowed、破壊的なものは risky', () => {
    const p = buildPermissions(set, resolvePeriod({}, 30), { rules: ['Bash(git status:*)'], readable: true })
    expect(p.bashPrefixes.find((b) => b.prefix === 'git status')).toMatchObject({ allowed: true, risky: false, count: 2, sessions: 2 })
    expect(p.bashPrefixes.find((b) => b.prefix === 'rm')).toMatchObject({ allowed: false, risky: true })
  })
})

describe('ruleAllows', () => {
  it('前方一致・全許可を扱う', () => {
    expect(ruleAllows(['Bash(git:*)'], 'git status')).toBe(true)
    expect(ruleAllows(['Bash(git status:*)'], 'git log')).toBe(false)
    expect(ruleAllows(['Bash(pnpm *)'], 'pnpm test')).toBe(true)
    expect(ruleAllows(['Bash'], 'anything')).toBe(true)
    expect(ruleAllows(['Read(*)'], 'ls')).toBe(false)
  })
})

describe('peakConcurrency', () => {
  it('最大の同時実行数と時刻。ちょうど入れ替わるものは重ねない', () => {
    const r = peakConcurrency([{ start: 0, end: 10 }, { start: 5, end: 15 }, { start: 15, end: 20 }])
    expect(r).toEqual({ peak: 2, at: 5 })
    expect(peakConcurrency([]).peak).toBe(0)
  })
})

describe('classifyFailure', () => {
  it('結果の文言から、拒否の原因（ユーザー・事前・フック）とエラーを分ける', () => {
    expect(classifyFailure("The user doesn't want to proceed with this tool use. The tool use was rejected")).toBe('user')
    expect(classifyFailure('Permission to use Bash has been denied.')).toBe('preapproved')
    expect(classifyFailure('Tool call was blocked by hook: no force push')).toBe('hook')
    expect(classifyFailure('ENOENT: no such file or directory')).toBe('error')
  })
})

describe('buildPermissions: 拒否・エラーの一覧', () => {
  const session = (id: string, repositoryId: string | null): SessionSummary => ({ id, title: id, repositoryId, scheduledTask: null, source: 'code' }) as SessionSummary
  const facts = (failed: object[], extra: object = {}) =>
    ({ usage: {}, toolCounts: {}, bashPrefixes: {}, failed, deniedCount: failed.filter((f: any) => f.cause !== 'error').length, failedCount: failed.length, docs: [], skills: {}, mcp: {}, errors: {}, ...extra }) as any
  const call = (cause: string, summary: string, tool = 'Bash') => ({ tool, summary, ts: '2026-12-08T01:00:00.000Z', cause, message: 'm' })

  it('拒否・エラーをリポジトリ付きで全件返し、事前に拒否された Bash から許可ルールの候補を出す', () => {
    const set: FactSet = {
      sessions: [session('a', 'repo1'), session('b', null)],
      facts: new Map([
        ['a', facts([call('preapproved', 'pnpm test'), call('user', 'rm -rf x'), call('error', 'cat nope')])],
        ['b', facts([call('preapproved', 'pnpm test && rm y')])],
      ]),
    }
    const r = buildPermissions(set, resolvePeriod({ days: 0 }, 30), { rules: ['Bash(git *)'], readable: true }, { repositories: [{ id: 'repo1', name: 'R1' } as any] })
    expect(r.failed.map((f) => [f.sessionId, f.repositoryId, f.cause])).toEqual([['a', 'repo1', 'preapproved'], ['a', 'repo1', 'user'], ['a', 'repo1', 'error'], ['b', null, 'preapproved']])
    expect(r.deniedTotal).toBe(3)
    expect(r.failedTruncated).toBe(false)
    expect(r.repositories).toEqual([{ id: 'repo1', name: 'R1' }])
    expect(r.preapprovedBash.map((p) => [p.prefix, p.count, p.sessions, p.allowed, p.risky])).toEqual([['pnpm test', 2, 2, false, false], ['rm', 1, 1, false, true]])
  })
  it('記録の上限で切れているセッションがあれば、failedTruncated を立てる', () => {
    const set: FactSet = { sessions: [session('a', null)], facts: new Map([['a', facts([call('error', 'x')], { failedCount: 500 })]]) }
    expect(buildPermissions(set, resolvePeriod({ days: 0 }, 30), { rules: [], readable: true }).failedTruncated).toBe(true)
  })
  it('古い形の事実（failed がない）でも落ちない', () => {
    const set: FactSet = { sessions: [session('a', null)], facts: new Map([['a', { ...facts([]), failed: undefined, failedCount: undefined }]]) }
    expect(buildPermissions(set, resolvePeriod({ days: 0 }, 30), { rules: [], readable: true }).failed).toEqual([])
  })
})

describe('isCorrection', () => {
  it('AI の応答を否定・訂正する短い発言を拾う', () => {
    for (const t of ['そうじゃなくて、こっちです', 'そういう意味ではなく、一覧の話です', '意図と違います', '頼んでいないことまでやっています', '勘違いしていますよ', 'いや、そうではなく一覧の話です', 'やり直して', '戻して。さっきの状態で', '違う、そこじゃない']) expect(isCorrection(t)).toBe(true)
  })
  it('通常の依頼や、新しい依頼の長い説明は拾わない', () => {
    for (const t of ['サーバを止めて env を戻して', '一覧ではなくカードで表示してください', 'いやー助かりました。次は一覧を直して', '次にこの設定を元に戻して確認する', '', '  ']) expect(isCorrection(t)).toBe(false)
    expect(isCorrection(`そうじゃない。${'長い説明'.repeat(50)}`)).toBe(false)
  })
})

describe('FactsBuilder: 言い直しとユーザーの拒否', () => {
  const user = (text: string) => ({ type: 'user', timestamp: '2026-12-08T01:00:00.000Z', message: { content: text } })
  it('最初の依頼は数えず、2 回目以降の言い直しを集める', () => {
    const b = new FactsBuilder()
    b.add(user('そうじゃないものを直してほしい（最初の依頼）'))
    b.add(user('そうじゃなくて、こっちです'))
    b.add(user('ありがとうございます'))
    const f = b.build()
    expect(f.correctionCount).toBe(1)
    expect(f.corrections.map((c) => c.text)).toEqual(['そうじゃなくて、こっちです'])
  })
  it('ツール実行をユーザーが断った回数を数える', () => {
    const b = new FactsBuilder()
    b.add({ type: 'assistant', timestamp: '2026-12-08T01:00:00.000Z', message: { id: 'm1', content: [{ type: 'tool_use', id: 't1', name: 'Bash', input: { command: 'rm -rf x' } }] } })
    b.add({ type: 'user', timestamp: '2026-12-08T01:00:01.000Z', message: { content: [{ type: 'tool_result', tool_use_id: 't1', is_error: true, content: "The user doesn't want to proceed with this tool use." }] } })
    const f = b.build()
    expect(f).toMatchObject({ userRejectedCount: 1, deniedCount: 1 })
  })
})
