import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { mkdir, readFile, realpath, stat, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { isAbsolute, join, basename, resolve } from 'node:path'
import { promisify } from 'node:util'
import type { CommitInfo, GitInfo, Repository, WorktreeInfo } from '../../shared/types'
import { dataDir } from './paths'

const run = promisify(execFile)
const storePath = () => join(dataDir(), 'repositories.json')

export class RepositoryError extends Error {
  constructor(
    message: string,
    readonly statusCode: number,
  ) {
    super(message)
  }
}

export async function listRepositories(): Promise<Repository[]> {
  try {
    const parsed = JSON.parse(await readFile(storePath(), 'utf8'))
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

async function save(repositories: Repository[]): Promise<void> {
  await mkdir(dataDir(), { recursive: true })
  await writeFile(storePath(), `${JSON.stringify(repositories, null, 2)}\n`, 'utf8')
}

const idOf = (path: string) => createHash('sha1').update(path).digest('hex').slice(0, 10)

function expandHome(input: string): string {
  if (input === '~') return homedir()
  if (input.startsWith('~/')) return join(homedir(), input.slice(2))
  return input
}

export async function addRepository(input: { path: string; name?: string }): Promise<Repository> {
  const raw = expandHome(input.path.trim())
  if (!raw || !isAbsolute(raw)) throw new RepositoryError('絶対パス（または ~/ から始まるパス）を入力してください', 400)

  let real: string
  try {
    real = await realpath(resolve(raw))
    if (!(await stat(real)).isDirectory()) throw new Error('not a directory')
  } catch {
    throw new RepositoryError('ディレクトリが見つかりません', 400)
  }

  const repositories = await listRepositories()
  if (repositories.some((r) => r.path === real)) throw new RepositoryError('すでに登録されています', 409)

  const repository: Repository = {
    id: idOf(real),
    name: input.name?.trim() || basename(real),
    path: real,
    addedAt: new Date().toISOString(),
  }
  await save([...repositories, repository])
  return repository
}

export async function removeRepository(id: string): Promise<boolean> {
  const repositories = await listRepositories()
  const rest = repositories.filter((r) => r.id !== id)
  if (rest.length === repositories.length) return false
  await save(rest)
  return true
}

async function git(cwd: string, args: string[]): Promise<string> {
  const { stdout } = await run('git', ['-C', cwd, ...args], {
    timeout: 5000,
    maxBuffer: 1_000_000,
    // 状態を見るだけなので、index.lock を取らせない
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
  })
  return stdout
}

export function parseWorktrees(output: string): WorktreeInfo[] {
  return output
    .split('\n\n')
    .map((block) => {
      const lines = block.split('\n')
      const field = (key: string) => lines.find((l) => l.startsWith(`${key} `))?.slice(key.length + 1) ?? ''
      return {
        path: field('worktree'),
        branch: field('branch').replace('refs/heads/', '') || (lines.includes('detached') ? '(detached)' : ''),
        head: field('HEAD').slice(0, 8),
      }
    })
    .filter((w) => w.path)
}

export function parseCommits(output: string): CommitInfo[] {
  return output
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [hash = '', author = '', relative = '', ...subject] = line.split('\t')
      return { hash, author, relative, subject: subject.join('\t') }
    })
}

export async function readGitInfo(path: string): Promise<GitInfo> {
  try {
    const [root, branch, status, worktrees, log] = await Promise.all([
      git(path, ['rev-parse', '--show-toplevel']),
      git(path, ['branch', '--show-current']),
      git(path, ['status', '--porcelain']),
      git(path, ['worktree', 'list', '--porcelain']),
      git(path, ['log', '-n', '10', '--pretty=format:%h%x09%an%x09%ar%x09%s']),
    ])
    return {
      available: true,
      root: root.trim(),
      branch: branch.trim() || '(detached)',
      dirtyCount: status.split('\n').filter(Boolean).length,
      worktrees: parseWorktrees(worktrees.trim()),
      commits: parseCommits(log),
    }
  } catch (error) {
    return { available: false, error: error instanceof Error ? error.message.split('\n')[0] : 'git を実行できません', worktrees: [], commits: [] }
  }
}
