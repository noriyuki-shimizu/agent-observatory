import { homedir } from 'node:os'
import type { BundleSkill, SkillBundle, SkillFile, SkillKind, SkillListItem, SkillPreview } from '~~/shared/types'
import { redact } from './redact'
import { parseDescription } from './repo-config'
import { replaceHome } from './schedule-transfer'
import { MAX_FILES_PER_ITEM, MAX_FILE_CHARS, isCommandName, isSafeRelPath, isSkillName, readPersonalSources, type SourceItem } from './skill-store'

export const SKILL_BUNDLE_FORMAT = 'agent-observatory.skills'
const MAX_ITEMS = 100
/** ファイル全体の上限（文字数）。受け取る側が、画面で読める量にとどめる */
const MAX_TOTAL_CHARS = 2_000_000
const SCRIPT_EXT = /\.(sh|bash|zsh|py|js|mjs|cjs|ts|rb|pl|command|ps1)$/i

export const itemKey = (kind: SkillKind, name: string) => `${kind}:${name}`

/** 取り込むと置かれる場所（~ 表記）。スキルは skills/<名前>/ の下、コマンドは commands の下 */
export function installPath(kind: SkillKind, name: string, path: string): string {
  return kind === 'skill' ? `~/.claude/skills/${name}/${path}` : `~/.claude/commands/${path}`
}

const descriptionOf = (kind: SkillKind, files: SkillFile[]): string => {
  const main = kind === 'skill' ? files.find((f) => f.path === 'SKILL.md') : files[0]
  return main ? parseDescription(main.content) : ''
}

/** ホームを `~` に置き換え、シークレットらしき文字列を伏せる。別の人が読んでも、ユーザー名や秘密が残らないようにする */
export function toBundleItem(src: SourceItem, home: string): BundleSkill {
  const files = src.files.map((f) => ({ path: f.path, content: replaceHome(redact(f.content), home) }))
  return {
    kind: src.kind,
    name: src.name,
    description: descriptionOf(src.kind, files),
    files,
    omitted: src.omitted,
    redacted: files.some((f) => f.content.includes('[REDACTED')),
  }
}

/** 選択の指定は `skill:名前` / `command:名前`。省くと全件 */
export async function buildSkillBundle(keys?: string[]): Promise<SkillBundle> {
  const home = homedir()
  const wanted = keys ? new Set(keys) : null
  const items = (await readPersonalSources()).filter((s) => !wanted || wanted.has(itemKey(s.kind, s.name))).map((s) => toBundleItem(s, home))
  return { format: SKILL_BUNDLE_FORMAT, version: 1, exportedAt: new Date().toISOString(), items }
}

/** 書き出す対象の一覧（画面の選択用。中身は返さない） */
export async function listSkillItems(): Promise<SkillListItem[]> {
  const home = homedir()
  return (await readPersonalSources()).map((s) => {
    const b = toBundleItem(s, home)
    return { kind: b.kind, name: b.name, description: b.description, fileCount: b.files.length, omittedCount: b.omitted.length }
  })
}

const strOf = (v: unknown, max: number): string | null => (typeof v === 'string' && v.length <= max ? v : null)

/**
 * 取り込むファイルを検証する。他人から受け取るファイルなので、想定の形に合うものだけを通し、合わないものは理由つきで除く。
 * パス・名前・大きさを厳しく見る（置き先の外へ出るパスや、巨大なファイルを通さない）。説明と伏せ字の判定は、受け取った値を信用せず中身から取り直す。
 */
export function parseSkillBundle(input: unknown): { items: BundleSkill[]; skipped: Array<{ id: string; reason: string }>; exportedAt: string } {
  const bundle = input as Partial<SkillBundle> | null
  if (!bundle || typeof bundle !== 'object' || bundle.format !== SKILL_BUNDLE_FORMAT) throw new Error('このアプリで書き出したファイルではありません')
  if (bundle.version !== 1) throw new Error(`未対応の版です（version: ${String(bundle.version)}）`)
  if (!Array.isArray(bundle.items)) throw new Error('items がありません')
  if (bundle.items.length > MAX_ITEMS) throw new Error(`スキル・コマンドが多すぎます（${MAX_ITEMS} 件まで）`)

  const items: BundleSkill[] = []
  const skipped: Array<{ id: string; reason: string }> = []
  const seen = new Set<string>()
  let total = 0
  for (const raw of bundle.items as unknown[]) {
    const t = (raw ?? {}) as Record<string, unknown>
    const kind: SkillKind | null = t.kind === 'skill' || t.kind === 'command' ? t.kind : null
    const name = typeof t.name === 'string' ? t.name : ''
    const skip = (reason: string) => skipped.push({ id: `${kind ?? '?'}:${name}`.slice(0, 80), reason })
    if (!kind) { skip('種類は skill か command にしてください'); continue }
    if (kind === 'skill' ? !isSkillName(name) : !isCommandName(name)) { skip('名前は英数字・ハイフン・アンダースコア・ドットだけにしてください（コマンドは sc:go のようにコロンで 1 回まで区切れます）'); continue }
    if (seen.has(itemKey(kind, name))) { skip('同じ名前が重複しています'); continue }

    const rawFiles = Array.isArray(t.files) ? (t.files as unknown[]) : []
    if (rawFiles.length === 0) { skip('ファイルがありません'); continue }
    if (rawFiles.length > MAX_FILES_PER_ITEM) { skip(`ファイルが多すぎます（${MAX_FILES_PER_ITEM} 件まで）`); continue }
    const files: SkillFile[] = []
    let problem = ''
    for (const rf of rawFiles) {
      const f = (rf ?? {}) as Record<string, unknown>
      const path = typeof f.path === 'string' ? f.path : ''
      const content = strOf(f.content, MAX_FILE_CHARS)
      if (!isSafeRelPath(path)) { problem = `パスが使えない形式です（${path.slice(0, 60) || '空'}）`; break }
      if (content === null) { problem = `ファイルが大きすぎるか、文字列ではありません（${path}）`; break }
      if (files.some((x) => x.path === path)) { problem = `同じパスが重複しています（${path}）`; break }
      files.push({ path, content })
    }
    if (problem) { skip(problem); continue }
    if (kind === 'skill' && !files.some((f) => f.path === 'SKILL.md')) { skip('SKILL.md がありません'); continue }
    if (kind === 'command' && (files.length !== 1 || files[0]!.path !== `${name.replace(':', '/')}.md`)) { skip('コマンドは、名前に対応する .md の 1 ファイルだけにしてください'); continue }
    const size = files.reduce((n, f) => n + f.content.length, 0)
    if (total + size > MAX_TOTAL_CHARS) { skip('ファイル全体が大きすぎます'); continue }
    total += size

    const omitted = (Array.isArray(t.omitted) ? (t.omitted as unknown[]) : [])
      .map((o) => ({ path: strOf((o as any)?.path, 200), reason: strOf((o as any)?.reason, 40) }))
      .filter((o): o is { path: string; reason: string } => o.path !== null && o.reason !== null)
      .slice(0, 100)
    seen.add(itemKey(kind, name))
    items.push({ kind, name, description: descriptionOf(kind, files), files, omitted, redacted: files.some((f) => f.content.includes('[REDACTED')) })
  }
  return { items, skipped, exportedAt: typeof bundle.exportedAt === 'string' ? bundle.exportedAt : '' }
}

/** 実行できるファイル（拡張子がスクリプト、または先頭が #!）。受け取る人が、特に読んで確かめる対象 */
export const scriptFilesOf = (files: SkillFile[]): string[] => files.filter((f) => SCRIPT_EXT.test(f.path) || f.content.startsWith('#!')).map((f) => f.path)

/** 取り込むファイルの確認用データ。何も書き込まない */
export function buildSkillPreview(input: unknown, existingKeys: Set<string>): SkillPreview {
  const { items, skipped, exportedAt } = parseSkillBundle(input)
  return {
    items: items.map((i) => ({
      ...i,
      exists: existingKeys.has(itemKey(i.kind, i.name)),
      scriptFiles: scriptFilesOf(i.files),
      installPaths: i.files.map((f) => installPath(i.kind, i.name, f.path)),
    })),
    skipped,
    exportedAt,
  }
}
