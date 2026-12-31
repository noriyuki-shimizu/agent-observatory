import { describe, expect, it } from 'vitest'
import type { SessionDetail } from '~~/shared/types'
import { buildSessionMarkdown } from '../../server/utils/export'

const usage = { input: 0, output: 0, cacheRead: 0, cacheCreate: 0, thinking: 0 }
const detail = (): SessionDetail => ({
  summary: { id: 's', project: '', cwd: '/Users/someone/repo', gitBranch: 'feat/x', title: 'ログイン修正', firstPrompt: '', startedAt: '2026-12-08T01:00:00.000Z', lastActivityAt: '', endedAt: '', sizeBytes: 0, status: 'idle', entrypoint: '', repositoryId: null, isWorktree: false, subagentCount: 0, scheduledTask: null },
  stats: { turns: 1, toolCalls: 1, toolCounts: {}, usage, models: ['claude-x'], editedFiles: ['/Users/someone/repo/a.ts', '/Users/other/.claude/x.md'], durationMs: 120_000 },
  plan: [{ content: '直す', status: 'completed' }, { content: '試す', status: 'pending' }],
  totalTurns: 2,
  subagents: [],
  agentFile: null,
  turns: [
    { id: 't0', ts: '', endTs: '', prompt: '<system-reminder>x</system-reminder>', promptTruncated: false, isSystem: true, steps: [], usage, calls: 0, toolCounts: {} },
    {
      id: 't1', ts: '', endTs: '', prompt: 'ログインを直して\n詳しくは issue 参照', promptTruncated: false, isSystem: false, usage, calls: 1, toolCounts: {},
      steps: [
        { id: 's0', ts: '', kind: 'thinking', text: '考え中' },
        { id: 's1', ts: '', kind: 'text', text: '直します' },
        { id: 's2', ts: '', kind: 'tool', tool: { id: 'x', name: 'Bash', summary: 'ls `x`', input: '', inputTruncated: false, result: { text: 'out ```\nfence', truncated: false, isError: false } } },
      ],
    },
  ],
})

describe('buildSessionMarkdown', () => {
  it('タイトル・計画・編集ファイル・ターンを含み、作業ディレクトリのパスは載せない', () => {
    const md = buildSessionMarkdown(detail())
    expect(md).toContain('# ログイン修正')
    expect(md).toContain('- [x] 直す')
    expect(md).toContain('- [ ] 試す')
    expect(md).toContain('`./a.ts`')
    expect(md).toContain('`~/.claude/x.md`')
    expect(md).toContain('## 1. ログインを直して')
    expect(md).toContain('> 詳しくは issue 参照')
    expect(md).not.toContain('/Users/')
  })
  it('機械的な入力・思考は出さず、ツールは既定では出力を含めない', () => {
    const md = buildSessionMarkdown(detail())
    expect(md).not.toContain('system-reminder')
    expect(md).not.toContain('考え中')
    expect(md).toContain("- **Bash**: `ls 'x'`")
    expect(md).not.toContain('out ```')
  })
  it('出力を含めるときは、本文のバッククォートより長いフェンスで囲む', () => {
    const md = buildSessionMarkdown(detail(), { includeResults: true })
    expect(md).toContain('````\nout ```\nfence\n````')
  })
})

describe('buildSessionMarkdown のツール名', () => {
  it('どの AI ツールの記録かを冒頭に入れる', () => {
    const d = detail()
    d.summary.source = 'codex'
    expect(buildSessionMarkdown(d)).toContain('ツール: Codex')
  })
})
