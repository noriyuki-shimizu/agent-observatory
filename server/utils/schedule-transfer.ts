import { homedir } from 'node:os'
import { fenceFor } from '~~/shared/utils/fence'
import type { BundleTask, ScheduleBundle, ScheduleSource, TransferPreview, TransferTask } from '~~/shared/types'
import { nextCronRun } from './cron'
import { redact } from './redact'
import { listScheduledTasks } from './scheduled'
import { readScheduleStore } from './schedule-store'

export const BUNDLE_FORMAT = 'agent-observatory.scheduled-tasks'
const MAX_TASKS = 100
const MAX_PROMPT = 200_000
/** Chat のタスクの id にはアンダースコアが入るものがある */
const ID_PATTERN = /^[a-z0-9][a-z0-9_-]{0,79}$/

/** 人のホームディレクトリを `~` に置き換える。別の人が読んでも、他人のユーザー名や配置が残らないようにする */
export function replaceHome(text: string, home: string): string {
  if (!home || home === '/') return text
  const escaped = home.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return text.replace(new RegExp(`${escaped}(?![\\w.-])`, 'g'), '~')
}

interface TaskSource {
  source: ScheduleSource
  id: string
  title: string
  description: string
  body: string
  cron: string | null
  enabled: boolean
  cwd: string | null
  useWorktree: boolean
  redacted: boolean
}

export function toBundleTask(t: TaskSource, home: string): BundleTask {
  const prompt = replaceHome(t.body, home)
  return {
    source: t.source,
    id: t.id,
    title: replaceHome(t.title, home),
    description: replaceHome(t.description, home),
    cron: t.cron,
    enabled: t.enabled,
    cwd: t.cwd ? replaceHome(t.cwd, home) : null,
    useWorktree: t.useWorktree,
    prompt,
    redacted: t.redacted || prompt.includes('[REDACTED'),
  }
}

/** 選択の指定は `code:id` / `chat:id`。接頭辞のない id は Code のタスクとして扱う */
export const taskKey = (source: ScheduleSource, id: string) => `${source}:${id}`
const normalizeKey = (key: string) => (/^(code|chat):/.test(key) ? key : taskKey('code', key))

/** Code と Chat のスケジュールタスクを、引き継ぎ用の 1 ファイルにまとめる。`keys` を省くと全件 */
export async function buildBundle(keys?: string[]): Promise<ScheduleBundle> {
  const [defs, code, chat] = await Promise.all([listScheduledTasks(), readScheduleStore('code'), readScheduleStore('chat')])
  const reg = new Map([...code, ...chat].map((s) => [taskKey(s.source, s.id), s]))
  const home = homedir()
  const wanted = keys ? new Set(keys.map(normalizeKey)) : null
  const tasks = defs
    .filter((d) => !wanted || wanted.has(taskKey(d.source, d.id)))
    .map((d) => {
      const r = reg.get(taskKey(d.source, d.id))
      return toBundleTask(
        { source: d.source, id: d.id, title: d.displayName, description: d.description, body: d.body, cron: r?.info.cron ?? null, enabled: r?.info.enabled ?? false, cwd: r?.cwd ?? null, useWorktree: r?.useWorktree ?? false, redacted: d.redacted },
        home,
      )
    })
  return { format: BUNDLE_FORMAT, version: 1, exportedAt: new Date().toISOString(), tasks }
}

const str = (v: unknown, max: number): string | null => (typeof v === 'string' && v.length <= max ? v : null)

/**
 * 取り込むファイルを検証する。他人から受け取るファイルなので、想定の形に合うものだけを通し、合わないタスクは理由つきで除く。
 * 通った内容も「自動で実行される指示」なので、書き込みはせず、確認用に返すだけにする。
 */
export function parseBundle(input: unknown): { tasks: BundleTask[]; skipped: Array<{ id: string; reason: string }>; exportedAt: string } {
  const bundle = input as Partial<ScheduleBundle> | null
  if (!bundle || typeof bundle !== 'object' || bundle.format !== BUNDLE_FORMAT) throw new Error('このアプリで書き出したファイルではありません')
  if (bundle.version !== 1) throw new Error(`未対応の版です（version: ${String(bundle.version)}）`)
  if (!Array.isArray(bundle.tasks)) throw new Error('tasks がありません')
  if (bundle.tasks.length > MAX_TASKS) throw new Error(`タスクが多すぎます（${MAX_TASKS} 件まで）`)

  const tasks: BundleTask[] = []
  const skipped: Array<{ id: string; reason: string }> = []
  const seen = new Set<string>()
  for (const raw of bundle.tasks as unknown[]) {
    const t = (raw ?? {}) as Record<string, unknown>
    const id = typeof t.id === 'string' ? t.id : ''
    // 古い形のファイル（source なし）は Code のタスク
    const source: ScheduleSource = t.source === 'chat' ? 'chat' : 'code'
    const skip = (reason: string) => skipped.push({ id: id.slice(0, 80) || '(id なし)', reason })
    if (!ID_PATTERN.test(id)) { skip('id は小文字英数字・ハイフン・アンダースコアだけ（80 文字まで）にしてください'); continue }
    if (seen.has(taskKey(source, id))) { skip('同じ id が重複しています'); continue }
    const prompt = str(t.prompt, MAX_PROMPT)
    if (!prompt?.trim()) { skip('プロンプトが空、または大きすぎます'); continue }
    const cron = t.cron === null || t.cron === undefined ? null : str(t.cron, 100)
    if (cron !== null && !nextCronRun(cron, new Date())) { skip('cron 式を読み取れないか、1 年以内に実行されません'); continue }
    const title = str(t.title, 200)
    const description = str(t.description ?? '', 500)
    const cwd = t.cwd === null || t.cwd === undefined ? null : str(t.cwd, 300)
    if (title === null || description === null || (t.cwd != null && cwd === null)) { skip('タイトル・説明・作業ディレクトリの形式が不正です'); continue }
    seen.add(taskKey(source, id))
    // 受け取った値は信用せず、伏せ字の判定も取り込み側でやり直す
    tasks.push({ source, id, title: redact(title), description: redact(description), cron, enabled: t.enabled === true, cwd, useWorktree: t.useWorktree === true, prompt, redacted: t.redacted === true || prompt.includes('[REDACTED') })
  }
  return { tasks, skipped, exportedAt: typeof bundle.exportedAt === 'string' ? bundle.exportedAt : '' }
}

const TARGET_LABEL: Record<ScheduleSource, string> = { code: 'Code', chat: 'Chat（Cowork）' }

/**
 * Claude に貼ると、スケジュールタスクの登録ツールでこのタスクを登録してもらえる指示。
 * `target` は貼るセッション。Code のセッションで登録すれば Code のタスクに、Chat（Cowork）のセッションで登録すれば Chat のタスクになる。
 */
export function registerPrompt(t: BundleTask, target: ScheduleSource = t.source): string {
  const fence = fenceFor(t.prompt)
  const lines = [
    `スケジュールタスクを 1 件、${TARGET_LABEL[target]}のタスクとして登録してください。`,
    'mcp__scheduled-tasks__create_scheduled_task を、次の値で呼んでください。prompt の内容は一字も変えないでください。',
    '',
    `- taskId: ${t.id}`,
    `- title: ${t.title}`,
    `- description: ${t.description || t.title}`,
    t.cron ? `- cronExpression: ${t.cron}（ローカル時刻）` : '- cronExpression: なし（手動実行のみ。cronExpression も fireAt も渡さない）',
    '- prompt: 下の囲みの中身をそのまま渡す',
    '',
    fence,
    t.prompt,
    fence,
    '',
  ]
  if (t.cwd && target === 'code') lines.push(`元の作業ディレクトリは ${t.cwd} でした。このセッションの作業ディレクトリが同じリポジトリでなければ、登録せずに私へ知らせてください。`)
  if (target !== t.source) lines.push(`元は${TARGET_LABEL[t.source]}のタスクでした。${TARGET_LABEL[target]}では使えないツールや権限があれば、登録する前に私へ知らせてください。`)
  if (!t.enabled) lines.push('元のタスクは無効でした。登録したあと、update_scheduled_task で無効にしてください。')
  if (t.redacted) lines.push('プロンプトに [REDACTED] の伏せ字があります。登録する前に、どの値を入れるべきか私へ確認してください。')
  lines.push('登録できたら、taskId・cron・次回の実行予定を教えてください。')
  return lines.join('\n')
}

/** 取り込むファイルの確認用データ。何も書き込まない */
export function buildPreview(input: unknown, existingKeys: Set<string>, now = new Date()): TransferPreview {
  const { tasks, skipped, exportedAt } = parseBundle(input)
  const result: TransferTask[] = tasks.map((t) => ({
    ...t,
    exists: { code: existingKeys.has(taskKey('code', t.id)), chat: existingKeys.has(taskKey('chat', t.id)) },
    nextRunAt: t.enabled && t.cron ? (nextCronRun(t.cron, now)?.toISOString() ?? null) : null,
    registerPrompts: { code: registerPrompt(t, 'code'), chat: registerPrompt(t, 'chat') },
  }))
  return { tasks: result, skipped, exportedAt }
}
