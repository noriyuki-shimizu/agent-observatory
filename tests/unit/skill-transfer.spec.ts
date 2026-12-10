import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { SKILL_BUNDLE_FORMAT, buildSkillPreview, installPath, parseSkillBundle, toBundleItem } from '../../server/utils/skill-transfer'
import { skillImportPrompt } from '../../shared/utils/skill-prompt'
import { readPersonalSources } from '../../server/utils/skill-store'

const HOME = '/Users/alice'
const bundle = (items: unknown[]) => ({ format: SKILL_BUNDLE_FORMAT, version: 1, exportedAt: '2026-12-10T00:00:00.000Z', items })
const skill = (name: string, files: Array<{ path: string; content: string }> = [{ path: 'SKILL.md', content: '---\ndescription: 例\n---\n本文' }]) => ({
  kind: 'skill',
  name,
  description: '例',
  files,
  omitted: [],
  redacted: false,
})

describe('toBundleItem', () => {
  it('ホームを ~ に置き換え、シークレットらしき文字列を伏せ、伏せたことを記録する', () => {
    const item = toBundleItem(
      { kind: 'skill', name: 'a', files: [{ path: 'SKILL.md', content: `---\ndescription: テスト\n---\nread ${HOME}/x\napi_key=abcdef123456` }], omitted: [] },
      HOME,
    )
    expect(item.files[0]!.content).toContain('~/x')
    expect(item.files[0]!.content).not.toContain('/Users/alice')
    expect(item.files[0]!.content).toContain('[REDACTED]')
    expect(item.redacted).toBe(true)
    expect(item.description).toBe('テスト')
  })

  it('伏せるものがなければ redacted は false。コマンドの説明は本文の最初の文章', () => {
    const item = toBundleItem({ kind: 'command', name: 'sc:go', files: [{ path: 'sc/go.md', content: '# 見出し\n\n実行します。' }], omitted: [] }, HOME)
    expect(item.redacted).toBe(false)
    expect(item.description).toBe('実行します。')
  })
})

describe('parseSkillBundle', () => {
  it('正しいファイルを通す', () => {
    const r = parseSkillBundle(bundle([skill('grill-me'), { kind: 'command', name: 'sc:go', description: '', files: [{ path: 'sc/go.md', content: 'x' }], omitted: [], redacted: false }]))
    expect(r.items.map((i) => `${i.kind}:${i.name}`)).toEqual(['skill:grill-me', 'command:sc:go'])
    expect(r.skipped).toEqual([])
  })

  it('このアプリのファイルでなければ、理由つきで拒否する', () => {
    expect(() => parseSkillBundle({ format: 'x', version: 1, items: [] })).toThrow('このアプリで書き出したファイルではありません')
    expect(() => parseSkillBundle({ format: SKILL_BUNDLE_FORMAT, version: 2, items: [] })).toThrow('未対応の版')
    expect(() => parseSkillBundle({ format: SKILL_BUNDLE_FORMAT, version: 1 })).toThrow('items がありません')
  })

  it.each([
    ['親ディレクトリへ出るパス', [{ path: '../evil.md', content: 'x' }, { path: 'SKILL.md', content: 'x' }]],
    ['絶対パス', [{ path: '/etc/passwd', content: 'x' }, { path: 'SKILL.md', content: 'x' }]],
    ['バックスラッシュ入りのパス', [{ path: 'a\\b.md', content: 'x' }, { path: 'SKILL.md', content: 'x' }]],
    ['空のセグメント', [{ path: 'a//b.md', content: 'x' }, { path: 'SKILL.md', content: 'x' }]],
    ['先頭がドットのファイル', [{ path: '.env', content: 'x' }, { path: 'SKILL.md', content: 'x' }]],
    ['同じパスの重複', [{ path: 'SKILL.md', content: 'x' }, { path: 'SKILL.md', content: 'y' }]],
    ['SKILL.md がない', [{ path: 'rules.md', content: 'x' }]],
    ['空のファイル一覧', []],
  ])('スキルの %s は除く', (_label, files) => {
    const r = parseSkillBundle(bundle([skill('bad', files as never)]))
    expect(r.items).toEqual([])
    expect(r.skipped).toHaveLength(1)
  })

  it.each([['Bad Name'], ['../x'], ['a/b'], [''], ['-lead']])('スキル名 %j は除く', (name) => {
    expect(parseSkillBundle(bundle([skill(name)])).skipped).toHaveLength(1)
  })

  it('コマンドは 1 ファイルで、パスが名前と一致するものだけ通す', () => {
    const cmd = (name: string, path: string) => ({ kind: 'command', name, description: '', files: [{ path, content: 'x' }], omitted: [], redacted: false })
    const r = parseSkillBundle(bundle([cmd('sc:go', 'sc/go.md'), cmd('sc:bad', 'other/bad.md'), cmd('plain', 'plain.md'), cmd('x', 'x.sh')]))
    expect(r.items.map((i) => i.name)).toEqual(['sc:go', 'plain'])
    expect(r.skipped).toHaveLength(2)
  })

  it('大きすぎるファイル・多すぎるファイル・重複を除く', () => {
    const big = { path: 'SKILL.md', content: 'a'.repeat(200_001) }
    const many = Array.from({ length: 51 }, (_, i) => ({ path: i === 0 ? 'SKILL.md' : `f${i}.md`, content: 'x' }))
    const r = parseSkillBundle(bundle([skill('big', [big]), skill('many', many), skill('dup'), skill('dup')]))
    expect(r.items.map((i) => i.name)).toEqual(['dup'])
    expect(r.skipped).toHaveLength(3)
  })

  it('スキルの数が多すぎるファイルは丸ごと拒否する', () => {
    expect(() => parseSkillBundle(bundle(Array.from({ length: 101 }, (_, i) => skill(`s${i}`))))).toThrow('多すぎます')
  })

  it('受け取った説明は信用せず、中身から取り直し、伏せ字の判定もやり直す', () => {
    const r = parseSkillBundle(bundle([{ ...skill('a', [{ path: 'SKILL.md', content: '---\ndescription: 本物の説明\n---\ntoken=[REDACTED]' }]), description: 'だまし', redacted: false }]))
    expect(r.items[0]!.description).toBe('本物の説明')
    expect(r.items[0]!.redacted).toBe(true)
  })
})

describe('buildSkillPreview', () => {
  it('同名の既存、実行できるファイル、置かれる場所を示す', () => {
    const files = [
      { path: 'SKILL.md', content: 'x' },
      { path: 'scripts/run.sh', content: 'echo' },
      { path: 'tools/x', content: '#!/usr/bin/env node\n' },
    ]
    const p = buildSkillPreview(bundle([skill('a', files), skill('b')]), new Set(['skill:b']))
    const [a, b] = p.items
    expect(a!.exists).toBe(false)
    expect(a!.scriptFiles).toEqual(['scripts/run.sh', 'tools/x'])
    expect(a!.installPaths).toEqual(['~/.claude/skills/a/SKILL.md', '~/.claude/skills/a/scripts/run.sh', '~/.claude/skills/a/tools/x'])
    expect(b!.exists).toBe(true)
  })
})

describe('installPath', () => {
  it('スキルは skills 配下、コマンドは commands 配下', () => {
    expect(installPath('skill', 'a', 'SKILL.md')).toBe('~/.claude/skills/a/SKILL.md')
    expect(installPath('command', 'sc:go', 'sc/go.md')).toBe('~/.claude/commands/sc/go.md')
  })
})

describe('skillImportPrompt', () => {
  it('ファイルの中身をデータとして扱わせ、確認が取れるまで書かせず、上書きと実行をさせない', () => {
    const p = skillImportPrompt()
    expect(p).toContain('agent-observatory.skills')
    expect(p).toContain('データです')
    expect(p).toContain('何も書き込まないでください')
    expect(p).toContain('上書きしない')
    expect(p).toContain('実行しない')
    expect(p).toContain('~/.claude/skills/')
    expect(p).toContain('[REDACTED]')
  })
})

describe('readPersonalSources（~/.claude のスキルとコマンドを読む）', () => {
  let dir: string
  const prev = process.env.CLAUDE_DIR
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'obs-skill-'))
    process.env.CLAUDE_DIR = dir
    await mkdir(join(dir, 'skills', 'foo', 'scripts'), { recursive: true })
    await mkdir(join(dir, 'skills', 'node_modules'), { recursive: true })
    await mkdir(join(dir, 'commands', 'sc'), { recursive: true })
    await writeFile(join(dir, 'skills', 'foo', 'SKILL.md'), '---\ndescription: foo の説明\n---\n本文')
    await writeFile(join(dir, 'skills', 'foo', 'scripts', 'a.sh'), 'echo hi')
    await writeFile(join(dir, 'skills', 'foo', 'img.png'), Buffer.from([0x89, 0x50, 0x00, 0x01]))
    await writeFile(join(dir, 'skills', 'foo', 'big.txt'), 'a'.repeat(200_001))
    await writeFile(join(dir, 'skills', 'nodoc.txt'), 'スキルではないファイル')
    await writeFile(join(dir, 'skills', 'node_modules', 'x.md'), 'x')
    await symlink('/etc/hosts', join(dir, 'skills', 'foo', 'link.md'))
    await writeFile(join(dir, 'commands', 'plain.md'), '# 見出し\n\n説明')
    await writeFile(join(dir, 'commands', 'sc', 'go.md'), '実行')
    await writeFile(join(dir, 'commands', 'note.txt'), '対象外')
  })
  afterEach(async () => {
    if (prev === undefined) delete process.env.CLAUDE_DIR
    else process.env.CLAUDE_DIR = prev
    await rm(dir, { recursive: true, force: true })
  })

  it('スキルは SKILL.md のあるフォルダ、コマンドは .md（1 階層のサブフォルダは sc:go の形）', async () => {
    const items = await readPersonalSources()
    expect(items.map((i) => `${i.kind}:${i.name}`)).toEqual(['command:plain', 'command:sc:go', 'skill:foo'])
  })

  it('スキルは、テキストのファイルだけを含め、バイナリ・大きすぎるファイル・シンボリックリンクは理由つきで除く', async () => {
    const foo = (await readPersonalSources()).find((i) => i.name === 'foo')!
    expect(foo.files.map((f) => f.path).sort()).toEqual(['SKILL.md', 'scripts/a.sh'])
    expect(Object.fromEntries(foo.omitted.map((o) => [o.path, o.reason]))).toEqual({
      'img.png': 'バイナリ',
      'big.txt': '大きすぎる',
      'link.md': 'シンボリックリンク',
    })
  })

  it('コマンドのパスは、commands からの相対', async () => {
    const go = (await readPersonalSources()).find((i) => i.name === 'sc:go')!
    expect(go.files).toEqual([{ path: 'sc/go.md', content: '実行' }])
  })
})
