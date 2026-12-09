import { readdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { ConfigDiffRow, RepoConfigEntry, RepoConfigReport, Repository } from '~~/shared/types'
import type { InstalledSkill } from './insights'
import { claudeDir } from './paths'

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

/** `.claude/skills/foo/` → foo。コマンド・エージェントは `.md` を外し、サブフォルダは `sc:name` のように繋ぐ */
async function names(dir: string, kind: 'skills' | 'files'): Promise<string[]> {
  const entries = await listDir(dir)
  const result: string[] = []
  for (const e of entries) {
    if (kind === 'skills') {
      if (e.endsWith('/')) result.push(e.slice(0, -1))
    } else if (e.endsWith('.md')) result.push(e.slice(0, -3))
    else if (e.endsWith('/')) for (const f of await listDir(join(dir, e))) if (f.endsWith('.md')) result.push(`${e.slice(0, -1)}:${f.slice(0, -3)}`)
  }
  return result.sort()
}

const allowOf = (settings: any): string[] => (Array.isArray(settings?.permissions?.allow) ? settings.permissions.allow.filter((r: unknown): r is string => typeof r === 'string') : [])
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
    names(join(dot, 'skills'), 'skills'),
    names(join(dot, 'commands'), 'files'),
    names(join(dot, 'agents'), 'files'),
    claudeMd(repo.path),
  ])
  return {
    id: repo.id,
    name: repo.name,
    path: repo.path,
    claudeMd: md,
    skills,
    commands,
    agents,
    mcpServers: mcp?.mcpServers && typeof mcp.mcpServers === 'object' ? Object.keys(mcp.mcpServers).sort() : [],
    allowRules: [...new Set([...allowOf(settings), ...allowOf(local)])].sort(),
    hooks: [...new Set([...hooksOf(settings), ...hooksOf(local)])].sort(),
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
    for (const [name, has] of owners) if (has.length < entries.length) rows.push({ kind, name, has })
  }
  return rows.sort((a, b) => b.has.length - a.has.length || a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name))
}

export async function readUserConfig(): Promise<RepoConfigReport['user']> {
  const dir = claudeDir() || join(homedir(), '.claude')
  const settings = await readJson(join(dir, 'settings.json'))
  const [skills, commands, agents] = await Promise.all([names(join(dir, 'skills'), 'skills'), names(join(dir, 'commands'), 'files'), names(join(dir, 'agents'), 'files')])
  return { skills, commands, agents, allowRules: allowOf(settings).sort() }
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
