import { describe, expect, it } from 'vitest'
import type { RepoConfigEntry, SessionSummary } from '~~/shared/types'
import { resolvePeriod } from '~~/shared/utils/period'
import type { FactSet } from '../../server/utils/analysis'
import { FactsBuilder, mcpServerOf, slashCommandOf, type SessionFacts } from '../../server/utils/facts'
import { buildFailures, buildInsights, buildMcp, buildRepeatedPrompts, buildSkills, isRegularHour, promptKey } from '../../server/utils/insights'
import { buildShareCandidates } from '../../server/utils/share-candidates'
import { describeMcpServer, diffConfigs, parseDescription } from '../../server/utils/repo-config'

const user = (content: unknown, ts = '2026-12-08T01:00:00.000Z') => ({ type: 'user', timestamp: ts, message: { role: 'user', content } })
const assistant = (id: string, blocks: unknown[], ts = '2026-12-08T01:00:05.000Z') => ({ type: 'assistant', timestamp: ts, message: { id, model: 'm', usage: { input_tokens: 1, output_tokens: 1 }, content: blocks } })
const toolUse = (id: string, name: string, input: object = {}) => ({ type: 'tool_use', id, name, input })
const result = (id: string, text: string, isError = false) => user([{ type: 'tool_result', tool_use_id: id, content: text, is_error: isError }])

const session = (id: string, extra: Partial<SessionSummary> = {}): SessionSummary =>
  ({ id, source: 'code', title: id, scheduledTask: null, repositoryId: null, ...extra }) as SessionSummary
const emptyFacts = (extra: Partial<SessionFacts> = {}): SessionFacts => ({ usage: {}, toolCounts: {}, bashPrefixes: {}, failed: [], deniedCount: 0, userRejectedCount: 0, corrections: [], correctionCount: 0, failedCount: 0, docs: [], skills: {}, mcp: {}, errors: {}, ...extra })
const promptDoc = (t: string, ts: string) => ({ k: 'prompt' as const, t, ts, c: '' })
const period = resolvePeriod({ days: 0 }, 30)

describe('slashCommandOf / mcpServerOf', () => {
  it('組み込みコマンドは除き、スキルやユーザー定義のコマンド名を返す', () => {
    expect(slashCommandOf('<command-name>/gen-pr-desc</command-name>')).toBe('gen-pr-desc')
    expect(slashCommandOf('<command-name>/model</command-name>')).toBeNull()
    expect(slashCommandOf('ふつうの文')).toBeNull()
  })
  it('MCP のツール名からサーバー名を取り出す', () => {
    expect(mcpServerOf('mcp__claude-in-chrome__navigate')).toBe('claude-in-chrome')
    expect(mcpServerOf('Bash')).toBeNull()
  })
})

describe('FactsBuilder: スキル・MCP・エラー', () => {
  const facts = () => {
    const b = new FactsBuilder()
    b.add(user('<command-name>/gen-pr-desc</command-name>'))
    b.add(user('<command-name>/model</command-name>'))
    b.add(assistant('a1', [toolUse('s1', 'Skill', { skill: 'fix-sentry', args: 'x' }), toolUse('m1', 'mcp__srv__tool'), toolUse('m2', 'mcp__srv__tool')]))
    b.add(result('m1', 'boom', true))
    b.add(result('m2', 'ok'))
    b.add(assistant('a2', [toolUse('b1', 'Bash', { command: 'pnpm test' }), toolUse('b2', 'Bash', { command: 'pnpm lint' }), toolUse('b3', 'Bash', { command: 'rm x' })], '2026-12-08T01:01:00.000Z'))
    b.add(result('b1', 'tests failed', true))
    b.add(result('b2', 'lint failed', true))
    b.add(result('b3', "The user doesn't want to proceed with this tool use. The tool use was rejected", true))
    return b.build()
  }
  it('スキルとスラッシュコマンドを数え、組み込みコマンドは数えない', () => {
    expect(facts().skills).toEqual({ 'command:gen-pr-desc': 1, 'skill:fix-sentry': 1 })
  })
  it('MCP のサーバーごとに呼び出しとエラーを数える', () => {
    expect(facts().mcp).toEqual({ srv: { calls: 2, errors: 1 } })
  })
  it('エラーは Bash のコマンド（git status・pnpm test のような先頭部分）ごとにまとめ、拒否は別に数える', () => {
    const e = facts().errors
    expect(e['Bash: pnpm test']).toMatchObject({ count: 1, denied: false })
    expect(e['Bash: pnpm lint']).toMatchObject({ count: 1, denied: false })
    expect(e['Bash: rm|denied']).toMatchObject({ count: 1, denied: true })
    expect(e['mcp__srv__tool']).toMatchObject({ count: 1, denied: false })
  })
})

describe('promptKey / isRegularHour', () => {
  it('日付・番号・URL・パスを落として同じ依頼を同じキーにする', () => {
    expect(promptKey('PR 8123 の説明を書いて https://github.com/a/b/pull/8123')).toBe(promptKey('PR 9001 の説明を書いて https://github.com/a/b/pull/9001'))
    expect(promptKey('/Users/a/x.ts を見て')).toBe(promptKey('/Users/b/y.ts を見て'))
  })
  it('最頻の時間帯（前後 1 時間）に 70% 以上あれば、決まった時間帯とみなす', () => {
    const at = (h: number) => new Date(2026, 11, 8, h, 5).toISOString()
    expect(isRegularHour([at(9), at(9), at(10), at(9)])).toBe(true)
    expect(isRegularHour([at(3), at(9), at(15), at(21)])).toBe(false)
    expect(isRegularHour([])).toBe(false)
  })
})

describe('buildRepeatedPrompts', () => {
  const at = (day: number, h: number) => new Date(2026, 11, day, h, 0).toISOString()
  it('3 回以上の同じ依頼だけを、回数順に出す。短い入力・スケジュール実行は除く', () => {
    const set: FactSet = {
      sessions: [session('a'), session('b'), session('c', { scheduledTask: 'daily' })],
      facts: new Map([
        ['a', emptyFacts({ docs: [promptDoc('依存更新の状況を確認して 1', at(1, 9)), promptDoc('依存更新の状況を確認して 2', at(2, 9)), promptDoc('はい', at(2, 10)), promptDoc('はい', at(3, 10)), promptDoc('はい', at(4, 10))] })],
        ['b', emptyFacts({ docs: [promptDoc('依存更新の状況を確認して 3', at(3, 10)), promptDoc('一度きりの依頼です、よろしく', at(3, 11))] })],
        ['c', emptyFacts({ docs: [promptDoc('依存更新の状況を確認して 4', at(4, 9)), promptDoc('依存更新の状況を確認して 5', at(5, 9)), promptDoc('依存更新の状況を確認して 6', at(6, 9))] })],
      ]),
    }
    const r = buildRepeatedPrompts(set, period)
    expect(r).toHaveLength(1)
    expect(r[0]).toMatchObject({ count: 3, sessions: 2, days: 3, suggestion: 'schedule' })
  })
  it('件数に上限をかけず、すべて返す', () => {
    const docs = Array.from({ length: 40 }, (_, i) => String.fromCharCode(0x3042 + i).repeat(10)).flatMap((t) => [1, 2, 3].map((d) => promptDoc(t, at(d, 9))))
    expect(buildRepeatedPrompts({ sessions: [session('a')], facts: new Map([['a', emptyFacts({ docs })]]) }, period)).toHaveLength(40)
  })
  it('会話の継続で自動的に入る要約の依頼は数えない', () => {
    const docs = [1, 2, 3].map((d) => promptDoc('This session is being continued from a previous conversation', at(d, 9)))
    expect(buildRepeatedPrompts({ sessions: [session('a')], facts: new Map([['a', emptyFacts({ docs })]]) }, period)).toEqual([])
  })
  it('時間帯がばらばらなら、スキル化の候補にする', () => {
    const docs = [promptDoc('リリースノートを確認して', at(1, 2)), promptDoc('リリースノートを確認して', at(2, 9)), promptDoc('リリースノートを確認して', at(3, 16))]
    const r = buildRepeatedPrompts({ sessions: [session('a')], facts: new Map([['a', emptyFacts({ docs })]]) }, period)
    expect(r[0]).toMatchObject({ suggestion: 'skill' })
  })
})

describe('buildSkills / buildFailures / buildMcp / buildInsights', () => {
  const set: FactSet = {
    sessions: [session('a'), session('b')],
    facts: new Map([
      ['a', emptyFacts({ skills: { 'skill:fix-sentry': 2, 'skill:plug:review': 1 }, mcp: { srv: { calls: 3, errors: 1 } }, errors: { 'Bash: pnpm': { count: 2, sample: 'x', denied: false } } })],
      ['b', emptyFacts({ skills: { 'skill:fix-sentry': 1 }, mcp: { srv: { calls: 1, errors: 0 } }, errors: { 'Bash: pnpm': { count: 1, sample: 'x', denied: false }, 'Bash: rm|denied': { count: 4, sample: 'no', denied: true } } })],
    ]),
  }
  it('スキルを集計し、定義があるのに使われなかったものを unused に出す（プラグイン名付きも照合）', () => {
    const inst = (name: string, origin = '~/.claude', kind: 'skill' | 'command' = 'skill') => ({ name, kind, origin })
    const { skills, unused } = buildSkills(set, [inst('fix-sentry'), inst('review'), inst('old-skill'), inst('old-skill', 'repo-a'), inst('old-cmd', '~/.claude', 'command')])
    expect(skills.map((s) => [s.name, s.count, s.sessions, s.found])).toEqual([['fix-sentry', 3, 2, true], ['plug:review', 1, 1, true]])
    expect(unused).toEqual([{ name: 'old-cmd', kind: 'command', origins: ['~/.claude'] }, { name: 'old-skill', kind: 'skill', origins: ['~/.claude', 'repo-a'] }])
  })
  it('同じ名前のスキルとコマンドは 1 行にまとめる', () => {
    const merged: FactSet = { sessions: [session('a')], facts: new Map([['a', emptyFacts({ skills: { 'skill:gen-pr-desc': 2, 'command:gen-pr-desc': 5 } })]]) }
    expect(buildSkills(merged, []).skills).toEqual([{ name: 'gen-pr-desc', kind: 'skill', count: 7, sessions: 1, found: false }])
  })
  it('エラーと MCP をセッションをまたいで合算する', () => {
    expect(buildFailures(set).map((f) => [f.key, f.count, f.sessions, f.denied, f.category])).toEqual([['Bash: rm', 4, 1, true, 'bash'], ['Bash: pnpm', 3, 2, false, 'bash']])
    expect(buildMcp(set)).toEqual([{ server: 'srv', calls: 4, errors: 1, sessions: 2 }])
  })
  it('エラーの種別（MCP・Bash・それ以外）を付ける', () => {
    const f = buildFailures({ sessions: [session('a')], facts: new Map([['a', emptyFacts({ errors: { mcp__srv__tool: { count: 1, sample: '', denied: false }, Read: { count: 1, sample: '', denied: false } } })]]) })
    expect(Object.fromEntries(f.map((x) => [x.key, x.category]))).toEqual({ mcp__srv__tool: 'mcp', Read: 'other' })
  })
  it('キャッシュに古い形（新しい項目がない）の事実が混ざっても落ちない', () => {
    const old = { ...emptyFacts(), skills: undefined, mcp: undefined, errors: undefined } as unknown as SessionFacts
    const r = buildInsights({ sessions: [session('a')], facts: new Map([['a', old]]) }, period, [])
    expect(r).toMatchObject({ sessions: 1, skills: [], failures: [], mcp: [] })
  })
})

describe('diffConfigs', () => {
  const repo = (id: string, extra: Partial<RepoConfigEntry>): RepoConfigEntry => ({
    id, name: id, path: `/${id}`, claudeMd: { exists: true, lines: 1 }, skills: [], commands: [], agents: [], mcpServers: [], allowRules: [], hooks: [], descriptions: {}, ...extra,
  })
  it('全員が持つ項目は出さず、一部だけが持つ項目を、持つ側の id つきで出す', () => {
    const rows = diffConfigs([repo('a', { skills: ['x', 'y'], allowRules: ['Bash(git *)'] }), repo('b', { skills: ['x'], allowRules: ['Bash(git *)'] })])
    expect(rows).toEqual([{ kind: 'skills', name: 'y', description: '', has: ['a'] }])
  })
  it('持っている側の定義にある説明を付ける', () => {
    const rows = diffConfigs([repo('a', { skills: ['y'], descriptions: { 'skills:y': '役割です' } }), repo('b', {})])
    expect(rows[0]).toMatchObject({ name: 'y', description: '役割です' })
  })
  it('リポジトリが 1 つ以下なら比較しない', () => {
    expect(diffConfigs([repo('a', { skills: ['x'] })])).toEqual([])
  })
})

describe('parseDescription', () => {
  it('frontmatter の description を読む（引用符・複数行の > も）', () => {
    expect(parseDescription('---\nname: a\ndescription: PR を書く\n---\n本文')).toBe('PR を書く')
    expect(parseDescription('---\ndescription: "引用符つき"\n---\n')).toBe('引用符つき')
    expect(parseDescription('---\nname: a\ndescription: >\n  一行目\n  二行目\nallowed-tools: x\n---\n')).toBe('一行目 二行目')
  })
  it('description がなければ、見出しを除いた本文の最初の文章を使う', () => {
    expect(parseDescription('# 見出し\n\nコミットを作る\n詳細')).toBe('コミットを作る')
    expect(parseDescription('---\nallowed-tools: x\n---\n# T\n本文です')).toBe('本文です')
    expect(parseDescription('')).toBe('')
  })
  it('長い説明は切り詰める', () => {
    expect(parseDescription(`---\ndescription: ${'あ'.repeat(500)}\n---\n`).length).toBeLessThanOrEqual(170)
  })
})

describe('describeMcpServer', () => {
  it('種類とホスト・コマンド名だけを示し、引数・URL のクエリ・環境変数は含めない', () => {
    expect(describeMcpServer({ url: 'https://example.com/mcp?token=SECRET', type: 'http' })).toBe('http で接続（example.com）')
    expect(describeMcpServer({ command: '/usr/bin/npx', args: ['--key', 'SECRET'], env: { K: 'SECRET' } })).toBe('ローカルで起動（npx）')
    expect(describeMcpServer({})).toBe('')
  })
})

describe('buildShareCandidates', () => {
  const doc = (k: 'pr' | 'commit', t: string) => ({ k, t, ts: '2026-12-08T01:00:00.000Z', c: '' })
  const facts = (extra: Partial<SessionFacts>) => emptyFacts({ toolCounts: { Bash: 20 }, ...extra })
  const run = (entries: [SessionSummary, SessionFacts][]) => buildShareCandidates({ sessions: entries.map((e) => e[0]), facts: new Map(entries.map(([s, f]) => [s.id, f])) }, period)

  it('PR まで到達し、エラー・拒否・やり直しがなく、スキルを使ったセッションが最上位になる', () => {
    const r = run([
      [session('commit-only', { startedAt: '2026-12-08T01:00:00.000Z', endedAt: '2026-12-08T01:30:00.000Z' }), facts({ docs: [doc('commit', 'abc fix')] })],
      [session('best', { startedAt: '2026-12-08T02:00:00.000Z', endedAt: '2026-12-08T02:40:00.000Z' }), facts({ docs: [doc('pr', 'https://github.com/o/r/pull/1')], skills: { 'skill:gen-pr-desc': 1 } })],
      [session('noisy', { startedAt: '2026-12-08T03:00:00.000Z', endedAt: '2026-12-08T03:10:00.000Z' }), facts({ docs: [doc('pr', 'https://github.com/o/r/pull/2')], errors: { Read: { count: 10, sample: '', denied: false } }, deniedCount: 5 })],
    ])
    expect(r.candidates.map((c) => c.id)).toEqual(['best', 'noisy', 'commit-only'])
    expect(r.candidates[0]).toMatchObject({ score: 100, durationMin: 40, skills: ['gen-pr-desc'] })
    expect(r.candidates[0]!.reasons).toEqual(['PR まで到達（1 件）', 'エラーなし', '拒否なし', 'やり直しなし（言い直し・拒否なし）', 'スキルを使用（gen-pr-desc）', '短くまとまっている'])
    // エラーと拒否だらけでも、PR まで到達していれば（75 点）、エラーのないコミット止まり（65 点）より上になる
    expect(r.candidates.map((c) => c.score)).toEqual([100, 75, 65])
  })
  it('スケジュール実行・Chat・ツール呼び出しが少ない・PR もコミットもないものは除く', () => {
    const pr = [doc('pr', 'https://github.com/o/r/pull/3')]
    const r = run([
      [session('scheduled', { scheduledTask: 't' }), facts({ docs: pr })],
      [session('chat', { source: 'chat' }), facts({ docs: pr })],
      [session('tiny'), facts({ docs: pr, toolCounts: { Bash: 2 } })],
      [session('no-output'), facts({})],
    ])
    expect(r.candidates).toEqual([])
    expect(r.sessions).toBe(2)
  })
  it('何日も続いた・ツール呼び出しが非常に多いセッションは、点数を下げる', () => {
    const pr = [doc('pr', 'https://github.com/o/r/pull/5')]
    const r = run([
      [session('long', { startedAt: '2026-12-01T00:00:00.000Z', endedAt: '2026-12-08T00:00:00.000Z' }), facts({ docs: pr })],
      [session('huge', { startedAt: '2026-12-08T00:00:00.000Z', endedAt: '2026-12-08T05:00:00.000Z' }), facts({ docs: pr, toolCounts: { Bash: 900 } })],
    ])
    expect(r.candidates.map((c) => [c.id, c.score])).toEqual([['huge', 65], ['long', 65]])
    expect(r.candidates.every((c) => c.reasons.at(-1)!.includes('長く続いた'))).toBe(true)
  })
  it('古い形の事実（errors・skills がない）でも落ちない', () => {
    const old = { ...facts({ docs: [doc('pr', 'https://github.com/o/r/pull/4')] }), errors: undefined, skills: undefined } as unknown as SessionFacts
    expect(run([[session('old'), old]]).candidates[0]).toMatchObject({ score: 90, corrections: 0, userRejected: 0, correctionSamples: [] })
  })
  it('言い直し・ユーザーによる拒否が多いほど点数を下げ、言い直しの発言を残す', () => {
    const pr = [doc('pr', 'https://github.com/o/r/pull/6')]
    const at = { startedAt: '2026-12-08T02:00:00.000Z', endedAt: '2026-12-08T02:40:00.000Z' }
    const c = (text: string) => ({ ts: '2026-12-08T02:10:00.000Z', text })
    const r = run([
      [session('clean', at), facts({ docs: pr })],
      [session('once', at), facts({ docs: pr, correctionCount: 1, corrections: [c('そうじゃなくて、こっちです')] })],
      [session('twice', at), facts({ docs: pr, correctionCount: 2, corrections: [c('a'), c('b')] })],
      [session('rejected', at), facts({ docs: pr, deniedCount: 2, userRejectedCount: 2 })],
    ])
    const byId = Object.fromEntries(r.candidates.map((x) => [x.id, x]))
    expect(r.candidates.map((x) => x.id)).toEqual(['clean', 'once', 'rejected', 'twice'])
    expect([byId.clean!.score, byId.once!.score, byId.rejected!.score, byId.twice!.score]).toEqual([90, 84, 80, 76])
    expect(byId.once).toMatchObject({ corrections: 1, correctionSamples: ['そうじゃなくて、こっちです'] })
    expect(byId.once!.reasons).toContain('言い直し 1 回')
    // ユーザーの拒否は「事前の拒否・ブロック」には数えない
    expect(byId.rejected!.reasons).toEqual(expect.arrayContaining(['拒否なし', 'ユーザーが拒否 2 回']))
  })
})
