import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { DocKind, FailureCause, SessionSource, TokenUsage } from '~~/shared/types'
import { toDay } from '~~/shared/utils/period'
import { isClaudeSource } from '~~/shared/utils/source'
import { readExternal } from './providers'
import { countTechTerms } from './tech-terms'
import { dataDir } from './paths'
import { safeText } from './redact'
import { emptyUsage, FILE_EDIT_TOOLS, isSystemText, resultText, summarizeTool } from './transcript'
import { readJsonl } from './jsonl'

/** 検索の 1 件分。全文を持つと重いので、1 行に切り詰めたものだけを持つ */
export interface FactDoc {
  k: DocKind
  t: string
  ts: string
  /** 直前のユーザーの指示（先頭の 1 行） */
  c: string
}

/** ユーザーが AI に言い直した発言（訂正・否定）の冒頭。何が訂正されたかを画面で確かめられるよう、本文を 1 行で残す */
export interface CorrectionFact {
  ts: string
  text: string
}

export interface FailedFact {
  tool: string
  summary: string
  ts: string
  cause: FailureCause
  message: string
}

/** セッション 1 件の jsonl を 1 回なめて取り出した事実。使用量・検索・権限の分析が共通で使う */
export interface SessionFacts {
  /** キーは `YYYY-MM-DD|モデル`（応答の時刻のローカル日付） */
  usage: Record<string, TokenUsage>
  toolCounts: Record<string, number>
  bashPrefixes: Record<string, number>
  /** 拒否・エラーになった呼び出し（1 セッション FAILED_MAX 件まで） */
  failed: FailedFact[]
  /** 拒否の回数（ユーザー・事前・フック）。failed の上限に関わらず全件 */
  deniedCount: number
  /** そのうち、ユーザーが AI の提案を断った回数 */
  userRejectedCount: number
  /** ユーザーの言い直し（最初の依頼は除く）。CORRECTIONS_MAX 件まで */
  corrections: CorrectionFact[]
  /** 言い直しの全件数（corrections の上限に関わらず） */
  correctionCount: number
  /** 拒否・エラーの全件数。failed の件数がこれより少なければ、上限で切っている */
  failedCount: number
  docs: FactDoc[]
  /** 日付ごとの、自分の依頼の件数と技術用語の回数（本文は切り詰めずに数える） */
  termDays?: Record<string, TermDay>
  /** スキル（Skill ツール）とスラッシュコマンドの呼び出し回数。キーは `skill:名前` / `command:名前` */
  skills: Record<string, number>
  /** MCP サーバーごとの呼び出し数とエラー数 */
  mcp: Record<string, { calls: number; errors: number }>
  /** 最後の AI の応答（冒頭 LAST_REPLY_MAX 字）。調査が結論まで届いたかの判定に使う */
  lastReply: string
  /** Markdown ファイルを書き出した（調査結果のまとめなど） */
  wroteMarkdown: boolean
  /** ツール（Bash はコマンド先頭）ごとのエラー。拒否（denied）と通常のエラーを分ける */
  errors: Record<string, { count: number; sample: string; denied: boolean }>
}

/** 組み込みのスラッシュコマンド。スキルやユーザー定義のコマンドではないので数えない */
const BUILTIN_COMMANDS = new Set(['model', 'compact', 'clear', 'help', 'config', 'mcp', 'permissions', 'resume', 'init', 'login', 'logout', 'cost', 'status', 'doctor', 'memory', 'agents', 'hooks', 'ide', 'context', 'usage', 'fast', 'exit', 'quit', 'bug', 'vim', 'terminal-setup', 'add-dir', 'rewind', 'export', 'plugin', 'plugins', 'effort', 'theme', 'output-style', 'review', 'schedule', 'loop', 'security-review', 'pr-comments', 'release-notes', 'statusline', 'upgrade', 'privacy-settings', 'todos', 'bashes', 'tasks', 'btw', 'fork'])
const COMMAND_TAG = /<command-name>\s*\/?([^<\s]+)\s*<\/command-name>/
const ERRORS_MAX = 40

/** `<command-name>/foo</command-name>` を含む入力から、組み込みでないコマンド名を取り出す */
export function slashCommandOf(text: string): string | null {
  const name = COMMAND_TAG.exec(text)?.[1]
  return name && !BUILTIN_COMMANDS.has(name) ? name : null
}

/** `mcp__サーバー名__ツール名` からサーバー名を取り出す */
export function mcpServerOf(tool: string): string | null {
  const m = /^mcp__(.+?)__/.exec(tool)
  return m ? m[1]! : null
}

/** 種類ごとの上限。長いセッションで索引が膨らまないようにする */
const DOC_LIMITS: Record<DocKind, number> = { prompt: 200, reply: 250, tool: 300, file: 200, commit: 60, pr: 30 }
const DOC_TEXT_MAX = 200
const CONTEXT_MAX = 160
/** スキルを呼び出したときに、自動で展開されるスキル本文（自分が書いた依頼ではない） */
export const SKILL_EXPANSION = /^Base directory for this skill/
const URL_TEXT = /https?:\/\/\S+/g
const CODE_BLOCK = /```[\s\S]*?```/g
/** 会話が長くなったときに自動で入る要約。自分が書いた依頼ではない */
export const CONTINUATION = /^\s*This session is being continued/i

export interface TermDay {
  prompts: number
  terms: Record<string, number>
}
const LAST_REPLY_MAX = 800
const FAILED_MAX = 200
const CORRECTIONS_MAX = 20
/** これより長い発言は、新しい依頼の説明であることが多く、訂正とは見なさない */
const CORRECTION_MAX_LENGTH = 120

/**
 * AI の直前の応答を否定・訂正する言い回し。「ではなく」「戻して」のように通常の依頼にも出る語は、誤検出が多いので入れない。
 * 点数は目安なので、拾い漏れより誤検出を減らす向きに絞っている。
 */
const CORRECTION =
  /そうじゃない|そうではな[いく]|そういう意味|という意味(?:では|じゃ)な|意図と(?:違|異)|違います|違うよ|違うんです|ちがう|間違って(?:い|る)|間違いです|勘違い|言っていない|言ってない|求めていない|頼んでいない|頼んでない|そこではな|これじゃない|じゃなくて/

/**
 * 短い発言の「冒頭」に出る否定・やり直しの言い回し。「いや」「戻して」は通常の依頼の途中にも出るので、短い発言の先頭に限る。
 * 本文中の語は拾わないので、拾い漏れはあるが誤検出は抑えている。
 */
const CORRECTION_HEAD = /^(?:(?:いや|いえ)(?:[、,。\s！!]|そう|違|それ|こっち|そこ|ちが)|違う|違って|ちがっ|そうではなく|そうじゃなく|やり直して|やりなおして|やり直し(?:で|を)|元に戻して|戻して|やっぱり(?:やめ|戻|違))/
const CORRECTION_HEAD_MAX_LENGTH = 40

/** ユーザーの発言が、AI の応答への言い直し（訂正・否定）かを判定する */
export function isCorrection(text: string): boolean {
  const t = text.trim()
  if (t.length === 0) return false
  if (t.length <= CORRECTION_HEAD_MAX_LENGTH && CORRECTION_HEAD.test(t)) return true
  return t.length <= CORRECTION_MAX_LENGTH && CORRECTION.test(t)
}

const USER_REJECTED = /doesn't want to proceed|was rejected|tool use was rejected/i
const HOOK_BLOCKED = /blocked by (?:a |the )?hook|hook .*(?:blocked|denied)/i
const PREAPPROVED = /has been denied|not allowed to|requires? (?:user )?(?:approval|permission)/i

/** ツールの失敗の原因を、結果の文言から分ける。どれにも当たらなければ通常のエラー */
export function classifyFailure(text: string): FailureCause {
  const head = text.slice(0, 600)
  if (USER_REJECTED.test(head)) return 'user'
  if (HOOK_BLOCKED.test(head)) return 'hook'
  if (PREAPPROVED.test(head)) return 'preapproved'
  return 'error'
}
const COMMIT_OUTPUT = /\[([^\]\n]+?) ([0-9a-f]{7,40})\] (.+)/
const PR_URL = /https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+/

/** 先頭の環境変数代入と `cd x &&` を除いた、実行コマンドの先頭部分（`git status`・`pnpm` など） */
/** 先頭に付くだけで、続く語が実際のコマンドになる構文語（`do echo x`・`if git diff` など） */
const SHELL_PREFIX = new Set(['do', 'then', 'else', 'if', 'while', 'until', '{', '!', 'time'])
/** 行そのものがコマンドではない構文（`for f in …`・`done`・`fi` など） */
const SHELL_SYNTAX = new Set(['for', 'case', 'select', 'function', 'in', 'esac', 'done', 'fi', '}', 'elif'])
const TWO_WORD = new Set(['git', 'gh', 'pnpm', 'npm', 'npx', 'yarn', 'docker', 'aws', 'kubectl', 'proto', 'bq', 'gcloud', 'cargo', 'go', 'make', 'op'])
export function bashPrefixes(command: string): string[] {
  const result: string[] = []
  // 引用符の中身とヒアドキュメントの本文には、コマンドではない文字列（コード・文章）が入るので落としてから区切る
  const stripped = command
    .replace(/<<-?\s*['"]?\w+['"]?[\s\S]*$/, '')
    .replace(/"(?:[^"\\]|\\.)*"/g, '""')
    .replace(/'[^']*'/g, "''")
  for (const segment of stripped.split(/&&|\|\||;|\||\n/)) {
    const words = segment.trim().split(/\s+/).filter((w) => !/^[A-Za-z_][A-Za-z0-9_]*=/.test(w))
    while (words[0] && SHELL_PREFIX.has(words[0])) words.shift()
    const first = words[0]
    if (!first || first === 'cd' || SHELL_SYNTAX.has(first) || !/^[A-Za-z0-9_./~][A-Za-z0-9_./~+-]*$/.test(first)) continue
    const second = words[1]
    result.push(TWO_WORD.has(first) && second && !second.startsWith('-') ? `${first} ${second}` : first)
  }
  return result
}

const localDate = (ts: string): string => {
  const d = new Date(ts)
  if (Number.isNaN(d.getTime())) return ''
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

const oneLine = (text: string, max: number): string => safeText(text.replace(/\s+/g, ' ').trim(), max).text

/** 1 イベントずつ流し込んで事実を集める（全文をメモリに持たない） */
export class FactsBuilder {
  private readonly usageById = new Map<string, { key: string; usage: TokenUsage }>()
  private readonly toolCounts: Record<string, number> = {}
  private readonly prefixes: Record<string, number> = {}
  private readonly failed: FailedFact[] = []
  private failedCount = 0
  private deniedCount = 0
  private userRejectedCount = 0
  private readonly corrections: CorrectionFact[] = []
  private correctionCount = 0
  private promptCount = 0
  private lastReply = ''
  private wroteMarkdown = false
  private readonly docs: FactDoc[] = []
  private readonly termDays: Record<string, TermDay> = {}
  private readonly counts: Record<DocKind, number> = { prompt: 0, reply: 0, tool: 0, file: 0, commit: 0, pr: 0 }
  private readonly files = new Set<string>()
  private readonly pending = new Map<string, { name: string; summary: string; command: string; ts: string }>()
  private lastPrompt = ''
  private readonly skills: Record<string, number> = {}
  private readonly mcp: Record<string, { calls: number; errors: number }> = {}
  private readonly errors: Record<string, { count: number; sample: string; denied: boolean }> = {}

  private addDoc(k: DocKind, text: string, ts: string) {
    if (!text || this.counts[k] >= DOC_LIMITS[k]) return
    this.counts[k]++
    this.docs.push({ k, t: oneLine(text, DOC_TEXT_MAX), ts, c: this.lastPrompt })
  }

  add(e: any): void {
    const ts: string = e.timestamp ?? ''
    if (e.type === 'user') return this.addUser(e, ts)
    if (e.type === 'assistant') this.addAssistant(e, ts)
  }

  private addPrompt(text: string, ts: string, isMeta: boolean) {
    const command = slashCommandOf(text)
    if (command) this.skills[`command:${command}`] = (this.skills[`command:${command}`] ?? 0) + 1
    if (isMeta || !text.trim() || isSystemText(text)) return
    // 最初の依頼には、訂正する相手の応答がない
    if (this.promptCount++ > 0 && isCorrection(text)) {
      this.correctionCount++
      if (this.corrections.length < CORRECTIONS_MAX) this.corrections.push({ ts, text: oneLine(text, CONTEXT_MAX) })
    }
    this.lastPrompt = oneLine(text, CONTEXT_MAX)
    this.addDoc('prompt', text, ts)
    this.addTerms(text, ts)
  }

  private addTerms(text: string, ts: string) {
    const time = Date.parse(ts)
    if (Number.isNaN(time) || SKILL_EXPANSION.test(text) || CONTINUATION.test(text)) return
    const day = (this.termDays[toDay(time)] ??= { prompts: 0, terms: {} })
    day.prompts++
    // 貼り付けたコードと URL（`https` など）の中の語は数えない
    for (const [term, n] of countTechTerms(text.replace(CODE_BLOCK, ' ').replace(URL_TEXT, ' '))) day.terms[term] = (day.terms[term] ?? 0) + n
  }

  private addUser(e: any, ts: string) {
    const content = e.message?.content
    if (typeof content === 'string') return this.addPrompt(content, ts, Boolean(e.isMeta))
    if (!Array.isArray(content)) return
    const texts: string[] = []
    for (const block of content) {
      if (block?.type === 'text') texts.push(block.text ?? '')
      else if (block?.type === 'tool_result') this.addResult(block, ts)
    }
    if (texts.length) this.addPrompt(texts.join('\n'), ts, Boolean(e.isMeta))
  }

  private addResult(block: any, ts: string) {
    const call = this.pending.get(block.tool_use_id)
    if (!call) return
    this.pending.delete(block.tool_use_id)
    const text = resultText(block.content)
    const server = mcpServerOf(call.name)
    if (server && block.is_error) this.mcp[server]!.errors++
    if (block.is_error) {
      const cause = classifyFailure(text)
      this.addError(call, text, cause !== 'error')
      this.failedCount++
      if (cause !== 'error') this.deniedCount++
      if (cause === 'user') this.userRejectedCount++
      if (this.failed.length < FAILED_MAX) this.failed.push({ tool: call.name, summary: oneLine(call.summary, 160), ts, cause, message: oneLine(text, 160) })
    }
    if (call.name !== 'Bash' || block.is_error) return
    if (/\bgit\s+commit\b/.test(call.command)) {
      const m = text.match(COMMIT_OUTPUT)
      if (m) this.addDoc('commit', `${m[2]!.slice(0, 7)} ${m[3]} (${m[1]})`, ts)
    }
    if (/\bgh\s+pr\s+create\b/.test(call.command)) {
      const m = text.match(PR_URL)
      if (m) this.addDoc('pr', m[0], ts)
    }
  }

  /** エラーはツール単位（Bash はコマンド先頭単位）にまとめる。同じ原因で繰り返しつまずく場所を見つけるため */
  private addError(call: { name: string; command: string }, text: string, denied: boolean) {
    const base = call.name === 'Bash' ? (bashPrefixes(call.command)[0] ?? 'Bash') : call.name
    const key = `${call.name === 'Bash' ? 'Bash: ' : ''}${base}${denied ? '|denied' : ''}`
    const e = this.errors[key]
    if (e) return void e.count++
    if (Object.keys(this.errors).length >= ERRORS_MAX) return
    this.errors[key] = { count: 1, sample: oneLine(text, 160), denied }
  }

  private addAssistant(e: any, ts: string) {
    const message = e.message ?? {}
    // 1 回の応答が複数行に分かれて記録され、各行に同じ usage が入るため、応答 id で 1 件にまとめる
    const id = message.id ?? e.requestId ?? e.uuid
    const date = localDate(ts)
    if (id && message.usage && message.model !== '<synthetic>' && date) {
      this.usageById.set(id, {
        key: `${date}|${message.model ?? 'unknown'}`,
        usage: {
          input: message.usage.input_tokens ?? 0,
          output: message.usage.output_tokens ?? 0,
          cacheRead: message.usage.cache_read_input_tokens ?? 0,
          cacheCreate: message.usage.cache_creation_input_tokens ?? 0,
          thinking: message.usage.output_tokens_details?.thinking_tokens ?? 0,
        },
      })
    }
    for (const block of Array.isArray(message.content) ? message.content : []) {
      if (block.type === 'text' && block.text?.trim()) {
        this.lastReply = block.text.trim().slice(0, LAST_REPLY_MAX)
        this.addDoc('reply', block.text, ts)
      } else if (block.type === 'tool_use') {
        const name: string = block.name ?? 'unknown'
        const input = block.input ?? {}
        const summary = summarizeTool(name, input)
        this.toolCounts[name] = (this.toolCounts[name] ?? 0) + 1
        const server = mcpServerOf(name)
        if (server) (this.mcp[server] ??= { calls: 0, errors: 0 }).calls++
        if (name === 'Skill' && typeof input.skill === 'string' && input.skill) this.skills[`skill:${input.skill}`] = (this.skills[`skill:${input.skill}`] ?? 0) + 1
        const command = name === 'Bash' ? String(input.command ?? '') : ''
        if (name === 'Bash') for (const p of bashPrefixes(command)) this.prefixes[p] = (this.prefixes[p] ?? 0) + 1
        this.pending.set(block.id, { name, summary, command, ts })
        this.addDoc('tool', `${name}: ${summary}`, ts)
        if (FILE_EDIT_TOOLS.has(name)) {
          const file = input.file_path ?? input.notebook_path
          if (name === 'Write' && typeof file === 'string' && /\.md$/i.test(file)) this.wroteMarkdown = true
          if (typeof file === 'string' && !this.files.has(file)) {
            this.files.add(file)
            this.addDoc('file', file, ts)
          }
        }
      }
    }
  }

  build(): SessionFacts {
    const usage: Record<string, TokenUsage> = {}
    for (const { key, usage: u } of this.usageById.values()) {
      const t = (usage[key] ??= emptyUsage())
      t.input += u.input
      t.output += u.output
      t.cacheRead += u.cacheRead
      t.cacheCreate += u.cacheCreate
      t.thinking += u.thinking
    }
    return {
      usage,
      toolCounts: this.toolCounts,
      bashPrefixes: this.prefixes,
      failed: this.failed,
      deniedCount: this.deniedCount,
      userRejectedCount: this.userRejectedCount,
      corrections: this.corrections,
      correctionCount: this.correctionCount,
      failedCount: this.failedCount,
      docs: this.docs,
      termDays: this.termDays,
      skills: this.skills,
      mcp: this.mcp,
      errors: this.errors,
      lastReply: this.lastReply,
      wroteMarkdown: this.wroteMarkdown,
    }
  }
}

export async function extractFacts(path: string, source: SessionSource = 'code'): Promise<SessionFacts> {
  const builder = new FactsBuilder()
  if (isClaudeSource(source)) for await (const e of readJsonl(path)) builder.add(e)
  else for (const e of (await readExternal(source, path)).events) builder.add(e)
  return builder.build()
}

// ---- キャッシュ（メモリ + .data/facts-cache.json）----

interface CacheEntry {
  mtimeMs: number
  size: number
  facts: SessionFacts
}
const CACHE_VERSION = 16
const cache = new Map<string, CacheEntry>()
let loaded: Promise<void> | null = null
let saveTimer: ReturnType<typeof setTimeout> | undefined
let dirty = false

const cacheFile = () => join(dataDir(), 'facts-cache.json')

function loadCache(): Promise<void> {
  loaded ??= (async () => {
    try {
      const parsed = JSON.parse(await readFile(cacheFile(), 'utf8'))
      if (parsed.version === CACHE_VERSION) for (const [k, v] of Object.entries<CacheEntry>(parsed.entries)) cache.set(k, v)
    } catch {
      // 初回や壊れたキャッシュは、作り直せばよい
    }
  })()
  return loaded
}

function scheduleSave(live: Set<string>) {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(async () => {
    try {
      const entries: Record<string, CacheEntry> = {}
      for (const [k, v] of cache) if (live.has(k)) entries[k] = v
      await mkdir(dataDir(), { recursive: true })
      const tmp = `${cacheFile()}.tmp`
      await writeFile(tmp, JSON.stringify({ version: CACHE_VERSION, entries }))
      await rename(tmp, cacheFile())
    } catch {
      // 保存できなくても、次回は読み直すだけで動作は変わらない
    }
  }, 3000)
  saveTimer.unref?.()
}

export interface FactTarget {
  id: string
  source?: SessionSource
  path: string
  mtimeMs: number
  size: number
}

const inflight = new Map<string, Promise<SessionFacts>>()

async function loadFacts(t: FactTarget): Promise<SessionFacts> {
  const hit = cache.get(t.path)
  if (hit && hit.mtimeMs === t.mtimeMs && hit.size === t.size) return hit.facts
  const key = `${t.path}|${t.mtimeMs}|${t.size}`
  let p = inflight.get(key)
  if (!p) {
    p = extractFacts(t.path, t.source).then((facts) => {
      cache.set(t.path, { mtimeMs: t.mtimeMs, size: t.size, facts })
      dirty = true
      return facts
    })
    inflight.set(key, p)
    p.finally(() => inflight.delete(key)).catch(() => {})
  }
  return p
}

/** 対象セッションの事実を返す。初回は全件を読むので数十秒かかることがあり、以降は変わった分だけ読む */
export async function loadAllFacts(targets: FactTarget[]): Promise<Map<string, SessionFacts>> {
  await loadCache()
  const result = new Map<string, SessionFacts>()
  let next = 0
  const worker = async () => {
    while (next < targets.length) {
      const t = targets[next++]!
      try {
        result.set(t.id, await loadFacts(t))
      } catch {
        // 読めないセッション（途中で消えたなど）は集計から外す
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(3, targets.length) }, worker))
  if (dirty) {
    dirty = false
    scheduleSave(new Set(cache.keys()))
  }
  return result
}
