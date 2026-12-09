import { readdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { ConfigDiffRow, DenyRuleSet, RepoConfigEntry, RepoConfigReport, Repository } from '~~/shared/types'
import type { InstalledSkill } from './insights'
import { claudeDir } from './paths'
import { safeText } from './redact'

/** ユーザー共通の定義の置き場所の表示名 */
export const USER_ORIGIN = '~/.claude'

const listDir = async (dir: string): Promise<string[]> => {
  try {
    return (await readdir(dir, { withFileTypes: true })).map((d) => (d.isDirectory() ? `${d.name}/` : d.name))
  } catch {
    return []
  }
}

const readJson = async (path: string): Promise<any> => {
  try {
    return JSON.parse(await readFile(path, 'utf8'))
  } catch {
    return null
  }
}

const DESCRIPTION_MAX = 160
const HEAD_BYTES = 4096

/** frontmatter の description（`>`・`|` の複数行や引用符つきも）。なければ本文の最初の文章を使う */
export function parseDescription(markdown: string): string {
  const text = markdown.replace(/^\uFEFF/, '').slice(0, HEAD_BYTES)
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)
  const clean = (v: string) => v.replace(/\s+/g, ' ').replace(/^["']|["']$/g, '').trim()
  if (fm) {
    const lines = fm[1]!.split(/\r?\n/)
    const i = lines.findIndex((l) => /^description\s*:/.test(l))
    if (i >= 0) {
      const first = lines[i]!.replace(/^description\s*:\s*/, '')
      const block = /^[>|][+-]?$/.test(first.trim()) || first.trim() === ''
      const parts = block ? [] : [first]
      for (let j = i + 1; j < lines.length && /^\s+\S/.test(lines[j]!); j++) parts.push(lines[j]!.trim())
      const value = clean(parts.join(' '))
      if (value) return safeText(value, DESCRIPTION_MAX).text
    }
  }
  const body = (fm ? text.slice(fm[0].length) : text).split(/\r?\n/).find((l) => l.trim() && !l.trim().startsWith('#') && !l.trim().startsWith('<'))
  return body ? safeText(clean(body), DESCRIPTION_MAX).text : ''
}

const readHead = async (path: string): Promise<string> => {
  try {
    return (await readFile(path, 'utf8')).slice(0, HEAD_BYTES)
  } catch {
    return ''
  }
}

type Defs = { names: string[]; descriptions: Record<string, string> }

/** `.claude/skills/foo/SKILL.md` → foo。コマンド・エージェントは `.md` を外し、サブフォルダは `sc:name` のように繋ぐ。説明も一緒に読む */
async function defs(dir: string, kind: 'skills' | 'commands' | 'agents'): Promise<Defs> {
  const entries = await listDir(dir)
  const found: { name: string; file: string }[] = []
  for (const e of entries) {
    if (kind === 'skills') {
      if (e.endsWith('/')) found.push({ name: e.slice(0, -1), file: join(dir, e, 'SKILL.md') })
    } else if (e.endsWith('.md')) found.push({ name: e.slice(0, -3), file: join(dir, e) })
    else if (e.endsWith('/')) for (const f of await listDir(join(dir, e))) if (f.endsWith('.md')) found.push({ name: `${e.slice(0, -1)}:${f.slice(0, -3)}`, file: join(dir, e, f) })
  }
  found.sort((a, b) => a.name.localeCompare(b.name))
  const descriptions: Record<string, string> = {}
  await Promise.all(found.map(async (f) => {
    const d = parseDescription(await readHead(f.file))
    if (d) descriptions[`${kind}:${f.name}`] = d
  }))
  return { names: found.map((f) => f.name), descriptions }
}

/** MCP サーバーの種類だけを示す。引数・環境変数・URL のクエリにはトークンが入り得るので読まない */
export function describeMcpServer(config: any): string {
  if (typeof config?.url === 'string') {
    try {
      return `${config.type ?? 'http'} で接続（${new URL(config.url).host}）`
    } catch {
      return `${config.type ?? 'http'} で接続`
    }
  }
  if (typeof config?.command === 'string') return `ローカルで起動（${config.command.split('/').at(-1)}）`
  return ''
}

const HOOK_EVENTS: Record<string, string> = {
  PreToolUse: 'ツールを実行する前に走る',
  PostToolUse: 'ツールを実行した後に走る',
  UserPromptSubmit: '依頼を送信したときに走る',
  Notification: '通知を出すときに走る',
  Stop: '応答を終えたときに走る',
  SubagentStop: 'サブエージェントが終わったときに走る',
  SessionStart: 'セッションの開始時に走る',
  SessionEnd: 'セッションの終了時に走る',
  PreCompact: '会話を圧縮する前に走る',
}

const allowOf = (settings: any): string[] => (Array.isArray(settings?.permissions?.allow) ? settings.permissions.allow.filter((r: unknown): r is string => typeof r === 'string') : [])
const denyOf = (settings: any): string[] => (Array.isArray(settings?.permissions?.deny) ? settings.permissions.deny.filter((r: unknown): r is string => typeof r === 'string') : [])
const hooksOf = (settings: any): string[] => (settings?.hooks && typeof settings.hooks === 'object' ? Object.keys(settings.hooks) : [])

async function claudeMd(path: string): Promise<RepoConfigEntry['claudeMd']> {
  for (const p of [join(path, 'CLAUDE.md'), join(path, '.claude', 'CLAUDE.md')]) {
    try {
      return { exists: true, lines: (await readFile(p, 'utf8')).split('\n').length }
    } catch {
      // 次の候補へ
    }
  }
  return { exists: false, lines: 0 }
}

/** リポジトリの `.claude` 以下から、定義の名前だけを読む（本文・環境変数・トークンは読まない） */
export async function readRepoConfig(repo: Repository): Promise<RepoConfigEntry> {
  const dot = join(repo.path, '.claude')
  const [settings, local, mcp, skills, commands, agents, md] = await Promise.all([
    readJson(join(dot, 'settings.json')),
    readJson(join(dot, 'settings.local.json')),
    readJson(join(repo.path, '.mcp.json')),
    defs(join(dot, 'skills'), 'skills'),
    defs(join(dot, 'commands'), 'commands'),
    defs(join(dot, 'agents'), 'agents'),
    claudeMd(repo.path),
  ])
  const servers: Record<string, any> = mcp?.mcpServers && typeof mcp.mcpServers === 'object' ? mcp.mcpServers : {}
  const hooks = [...new Set([...hooksOf(settings), ...hooksOf(local)])].sort()
  const descriptions: Record<string, string> = { ...skills.descriptions, ...commands.descriptions, ...agents.descriptions }
  for (const [name, config] of Object.entries(servers)) if (describeMcpServer(config)) descriptions[`mcpServers:${name}`] = describeMcpServer(config)
  for (const h of hooks) if (HOOK_EVENTS[h]) descriptions[`hooks:${h}`] = HOOK_EVENTS[h]!
  return {
    id: repo.id,
    name: repo.name,
    path: repo.path,
    claudeMd: md,
    skills: skills.names,
    commands: commands.names,
    agents: agents.names,
    mcpServers: Object.keys(servers).sort(),
    allowRules: [...new Set([...allowOf(settings), ...allowOf(local)])].sort(),
    hooks,
    descriptions,
  }
}

const KINDS = ['skills', 'commands', 'agents', 'mcpServers', 'allowRules', 'hooks'] as const

/** 一部のリポジトリにだけある項目を列挙する。全部が持つもの・1 つのリポジトリしかないときは出さない */
export function diffConfigs(entries: RepoConfigEntry[]): ConfigDiffRow[] {
  if (entries.length < 2) return []
  const rows: ConfigDiffRow[] = []
  for (const kind of KINDS) {
    const owners = new Map<string, string[]>()
    for (const e of entries) for (const name of e[kind]) owners.set(name, [...(owners.get(name) ?? []), e.id])
    for (const [name, has] of owners) if (has.length < entries.length) rows.push({ kind, name, has, description: entries.find((e) => e.id === has[0])?.descriptions[`${kind}:${name}`] ?? '' })
  }
  return rows.sort((a, b) => b.has.length - a.has.length || a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name))
}

export async function readUserConfig(): Promise<RepoConfigReport['user']> {
  const dir = claudeDir() || join(homedir(), '.claude')
  const settings = await readJson(join(dir, 'settings.json'))
  const [skills, commands, agents] = await Promise.all([defs(join(dir, 'skills'), 'skills'), defs(join(dir, 'commands'), 'commands'), defs(join(dir, 'agents'), 'agents')])
  return { skills: skills.names, commands: commands.names, agents: agents.names, allowRules: allowOf(settings).sort() }
}

export async function buildRepoConfig(repositories: Repository[]): Promise<RepoConfigReport> {
  const [entries, user] = await Promise.all([Promise.all(repositories.map(readRepoConfig)), readUserConfig()])
  return { repositories: entries, user, diffs: diffConfigs(entries) }
}

/** スキル・コマンドの定義（ユーザー共通 + 登録リポジトリ）。使われなかったものを見つけるための一覧 */
export async function installedSkills(repositories: Repository[]): Promise<InstalledSkill[]> {
  const report = await buildRepoConfig(repositories)
  const result: InstalledSkill[] = [
    ...report.user.skills.map((name) => ({ name, kind: 'skill' as const, origin: USER_ORIGIN })),
    ...report.user.commands.map((name) => ({ name, kind: 'command' as const, origin: USER_ORIGIN })),
  ]
  for (const r of report.repositories) {
    for (const name of r.skills) result.push({ name, kind: 'skill', origin: r.name })
    for (const name of r.commands) result.push({ name, kind: 'command', origin: r.name })
  }
  return result
}

/** 拒否ルール（permissions.deny）を、ユーザー共通と登録リポジトリごとに読む。ルールがない場所も返す（「ない」ことが分かるように） */
export async function readDenyRules(repositories: Repository[]): Promise<DenyRuleSet[]> {
  const user = await Promise.all([readJson(join(claudeDir(), 'settings.json')), readJson(join(claudeDir(), 'settings.local.json'))])
  const result: DenyRuleSet[] = [{ scope: 'user', name: 'ユーザー共通（~/.claude）', repositoryId: null, rules: [...new Set(user.flatMap(denyOf))].sort() }]
  for (const r of repositories) {
    const files = await Promise.all([readJson(join(r.path, '.claude', 'settings.json')), readJson(join(r.path, '.claude', 'settings.local.json'))])
    result.push({ scope: 'repository', name: r.name, repositoryId: r.id, rules: [...new Set(files.flatMap(denyOf))].sort() })
  }
  return result
}
