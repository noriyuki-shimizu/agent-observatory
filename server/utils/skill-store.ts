import { readFile, readdir, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { SkillFile, SkillKind } from '~~/shared/types'
import { claudeDir } from './paths'

/** 1 ファイルの上限（文字数）。これを超えるものは、テキストでも含めない */
export const MAX_FILE_CHARS = 200_000
export const MAX_FILES_PER_ITEM = 50
const MAX_DEPTH = 6
const SKIP_DIRS = new Set(['node_modules', '.git'])

/** スキルのフォルダ名・コマンドの名前の 1 区切り */
const NAME_PART = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/
/** ファイル名の 1 区切り。先頭のドット（.env・..）と空白を許さない */
const PATH_PART = /^[\p{L}\p{N}_][\p{L}\p{N}_.-]{0,99}$/u

export const isSkillName = (name: string): boolean => NAME_PART.test(name)
export const isCommandName = (name: string): boolean => name.split(':').length <= 2 && name.split(':').every((p) => NAME_PART.test(p))

/** 置き先の外へ出られない、安全な相対パスか */
export function isSafeRelPath(path: string): boolean {
  if (path.length === 0 || path.length > 200 || path.startsWith('/') || path.includes('\\')) return false
  const parts = path.split('/')
  return parts.length <= MAX_DEPTH && parts.every((p) => PATH_PART.test(p))
}

export interface SourceItem {
  kind: SkillKind
  name: string
  files: SkillFile[]
  omitted: Array<{ path: string; reason: string }>
}

type ReadResult = { ok: true; content: string } | { ok: false; reason: string }

/** テキストのファイルだけを読む。バイナリ・大きすぎるものは、理由を返す */
async function readText(path: string): Promise<ReadResult> {
  const s = await stat(path)
  if (s.size > MAX_FILE_CHARS * 4) return { ok: false, reason: '大きすぎる' }
  const buf = await readFile(path)
  if (buf.includes(0)) return { ok: false, reason: 'バイナリ' }
  const content = buf.toString('utf8')
  if (content.includes('�')) return { ok: false, reason: 'バイナリ' }
  if (content.length > MAX_FILE_CHARS) return { ok: false, reason: '大きすぎる' }
  return { ok: true, content }
}

async function readSkill(dir: string, name: string): Promise<SourceItem | null> {
  const files: SkillFile[] = []
  const omitted: SourceItem['omitted'] = []

  const walk = async (abs: string, rel: string, depth: number) => {
    const entries = (await readdir(abs, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))
    for (const e of entries) {
      if (e.name.startsWith('.') || SKIP_DIRS.has(e.name)) continue
      const childRel = rel ? `${rel}/${e.name}` : e.name
      if (e.isSymbolicLink()) omitted.push({ path: childRel, reason: 'シンボリックリンク' })
      else if (e.isDirectory()) {
        if (depth + 1 >= MAX_DEPTH) omitted.push({ path: childRel, reason: '階層が深すぎる' })
        else await walk(join(abs, e.name), childRel, depth + 1)
      } else if (e.isFile()) {
        if (!isSafeRelPath(childRel)) omitted.push({ path: childRel, reason: '名前が使えない形式' })
        else if (files.length >= MAX_FILES_PER_ITEM) omitted.push({ path: childRel, reason: 'ファイルが多すぎる' })
        else {
          const r = await readText(join(abs, e.name)).catch(() => ({ ok: false, reason: '読めない' }) as ReadResult)
          if (r.ok) files.push({ path: childRel, content: r.content })
          else omitted.push({ path: childRel, reason: r.reason })
        }
      }
    }
  }
  await walk(dir, '', 0)
  return files.some((f) => f.path === 'SKILL.md') ? { kind: 'skill', name, files, omitted } : null
}

async function readCommand(abs: string, relPath: string, name: string): Promise<SourceItem | null> {
  const r = await readText(abs).catch(() => null)
  return r?.ok ? { kind: 'command', name, files: [{ path: relPath, content: r.content }], omitted: [] } : null
}

async function entriesOf(dir: string) {
  try {
    return await readdir(dir, { withFileTypes: true })
  } catch {
    return []
  }
}

/** ~/.claude の個人のスキル（SKILL.md のあるフォルダ）とコマンド（.md。1 階層のサブフォルダは `sc:go` の形）を、中身ごと読む */
export async function readPersonalSources(): Promise<SourceItem[]> {
  const root = claudeDir()
  const items: SourceItem[] = []

  const skillsRoot = join(root, 'skills')
  for (const e of await entriesOf(skillsRoot)) {
    if (!isSkillName(e.name)) continue
    // フォルダそのものがシンボリックリンクなのはよくある配置（dotfiles など）なので、辿る
    const isDir = e.isDirectory() || (e.isSymbolicLink() && (await stat(join(skillsRoot, e.name)).catch(() => null))?.isDirectory())
    if (!isDir) continue
    const item = await readSkill(join(skillsRoot, e.name), e.name)
    if (item) items.push(item)
  }

  const cmdRoot = join(root, 'commands')
  for (const e of await entriesOf(cmdRoot)) {
    if (e.isFile() && e.name.endsWith('.md')) {
      const name = e.name.slice(0, -3)
      if (!isCommandName(name) || name.includes(':')) continue
      const item = await readCommand(join(cmdRoot, e.name), e.name, name)
      if (item) items.push(item)
    } else if (e.isDirectory() && isSkillName(e.name)) {
      for (const f of await entriesOf(join(cmdRoot, e.name))) {
        if (!f.isFile() || !f.name.endsWith('.md')) continue
        const base = f.name.slice(0, -3)
        if (!isSkillName(base)) continue
        const item = await readCommand(join(cmdRoot, e.name, f.name), `${e.name}/${f.name}`, `${e.name}:${base}`)
        if (item) items.push(item)
      }
    }
  }
  return items.sort((a, b) => `${a.kind}:${a.name}`.localeCompare(`${b.kind}:${b.name}`))
}
