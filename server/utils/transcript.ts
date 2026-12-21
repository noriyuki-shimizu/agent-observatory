import type { PlanItem, SessionStats, TokenUsage, ToolCall, Turn } from '~~/shared/types'
import { safeText } from './redact'

const PROMPT_MAX = 6000
const TEXT_MAX = 6000
const INPUT_MAX = 2500
const RESULT_MAX = 3000

const SYSTEM_PREFIXES = [
  '<system-reminder>',
  '<command-name>',
  '<command-message>',
  '<local-command',
  '<task-notification',
  '<user-prompt-submit-hook>',
  '[Request interrupted',
  'Caveat:',
]

export const FILE_EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])

export const emptyUsage = (): TokenUsage => ({ input: 0, output: 0, cacheRead: 0, cacheCreate: 0, thinking: 0 })

const addUsage = (a: TokenUsage, b: TokenUsage): TokenUsage => ({
  input: a.input + b.input,
  output: a.output + b.output,
  cacheRead: a.cacheRead + b.cacheRead,
  cacheCreate: a.cacheCreate + b.cacheCreate,
  thinking: a.thinking + b.thinking,
})

function toUsage(raw: any): TokenUsage {
  return {
    input: raw?.input_tokens ?? 0,
    output: raw?.output_tokens ?? 0,
    cacheRead: raw?.cache_read_input_tokens ?? 0,
    cacheCreate: raw?.cache_creation_input_tokens ?? 0,
    thinking: raw?.output_tokens_details?.thinking_tokens ?? 0,
  }
}

function firstLine(text: string, max = 160): string {
  const line = text.split('\n').find((l) => l.trim()) ?? ''
  return line.length > max ? `${line.slice(0, max)}…` : line
}

/** ツール呼び出しを 1 行で表す。何をしようとしたかが一覧で分かることが目的 */
export function summarizeTool(name: string, input: any): string {
  const i = input ?? {}
  switch (name) {
    case 'Bash':
      return firstLine(String(i.command ?? ''))
    case 'Read':
    case 'Edit':
    case 'Write':
    case 'MultiEdit':
    case 'NotebookEdit':
      return String(i.file_path ?? i.notebook_path ?? '')
    case 'Grep':
      return `${i.pattern ?? ''}${i.path ? `  (${i.path})` : ''}`
    case 'Glob':
      return String(i.pattern ?? '')
    case 'WebSearch':
      return String(i.query ?? '')
    case 'WebFetch':
      return String(i.url ?? '')
    case 'Agent':
    case 'Task':
      return `${i.subagent_type ? `[${i.subagent_type}] ` : ''}${i.description ?? firstLine(String(i.prompt ?? ''))}`
    case 'Skill':
      return String(i.skill ?? '')
  }
  const firstString = Object.values(i).find((v) => typeof v === 'string' && v) as string | undefined
  return firstString ? firstLine(firstString) : ''
}

export function resultText(content: unknown): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map((c: any) => (c?.type === 'text' ? c.text : c?.type === 'image' ? '[画像]' : ''))
      .filter(Boolean)
      .join('\n')
  }
  return content == null ? '' : JSON.stringify(content)
}

export function isSystemText(text: string): boolean {
  const head = text.trimStart()
  return SYSTEM_PREFIXES.some((p) => head.startsWith(p))
}

/** update_plan / TodoWrite の呼び出し列を順に適用して、最新の計画を復元する */
export function applyPlanCall(current: PlanItem[] | null, name: string, input: any): PlanItem[] | null {
  if (name === 'TodoWrite' && Array.isArray(input?.todos)) {
    return input.todos.map((t: any) => ({ content: String(t.content ?? ''), status: String(t.status ?? 'pending') }))
  }
  if (!name.endsWith('update_plan')) return current

  let plan = current
  if (Array.isArray(input?.items)) {
    plan = input.items.map((t: any) => ({ content: String(t.content ?? ''), status: String(t.status ?? 'pending') }))
  }
  if (!plan) return plan
  plan = plan.map((p) => ({ ...p }))
  if (input?.advance) {
    const running = plan.findIndex((p) => p.status === 'in_progress')
    if (running >= 0) plan[running]!.status = 'completed'
    const next = plan.findIndex((p) => p.status === 'pending')
    if (next >= 0) plan[next]!.status = 'in_progress'
  }
  if (Array.isArray(input?.done)) {
    for (const n of input.done) if (plan[n - 1]) plan[n - 1]!.status = 'completed'
  }
  if (typeof input?.start === 'number' && plan[input.start - 1]) plan[input.start - 1]!.status = 'in_progress'
  return plan
}

export interface Transcript {
  turns: Turn[]
  stats: SessionStats
  plan: PlanItem[] | null
}

export interface BuildOptions {
  /** tool_use の id → サブエージェントのログファイル名 */
  agentFiles?: Map<string, string>
}

export function buildTranscript(entries: Iterable<any>, options: BuildOptions = {}): Transcript {
  const turns: Turn[] = []
  const toolById = new Map<string, { call: ToolCall; ts: string }>()
  const usageByKey = new Map<string, { turn: Turn; usage: TokenUsage }>()
  const toolCounts: Record<string, number> = {}
  const editedFiles = new Set<string>()
  const models = new Set<string>()
  let plan: PlanItem[] | null = null
  let firstTs = ''
  let lastTs = ''

  const startTurn = (prompt: string, ts: string, isSystem: boolean): Turn => {
    const { text, truncated } = safeText(prompt, PROMPT_MAX)
    const turn: Turn = {
      id: `t${turns.length}`,
      ts,
      endTs: ts,
      prompt: text,
      promptTruncated: truncated,
      isSystem,
      steps: [],
      usage: emptyUsage(),
      calls: 0,
      toolCounts: {},
    }
    turns.push(turn)
    return turn
  }

  const currentTurn = (ts: string): Turn => turns[turns.length - 1] ?? startTurn('', ts, true)

  /**
   * 人の入力は新しいターンを始める。system-reminder やフック出力のような機械的な入力は、
   * 進行中のターンの注記として扱う（新しいターンにすると、直後の応答がそちらに付いてしまう）。
   */
  const addUserText = (text: string, ts: string, isMeta: boolean) => {
    const system = isMeta || isSystemText(text)
    const last = turns[turns.length - 1]
    if (system && last) {
      const { text: safe, truncated } = safeText(text, TEXT_MAX)
      last.steps.push({ id: `${last.id}s${last.steps.length}`, ts, kind: 'system', text: safe, textTruncated: truncated })
      return
    }
    startTurn(text, ts, system)
  }

  for (const e of entries) {
    const ts: string = e.timestamp ?? ''
    if (ts) {
      if (!firstTs) firstTs = ts
      lastTs = ts
    }

    if (e.type === 'user') {
      const content = e.message?.content
      if (typeof content === 'string') {
        addUserText(content, ts, Boolean(e.isMeta))
        continue
      }
      if (!Array.isArray(content)) continue

      const texts: string[] = []
      for (const block of content) {
        if (block?.type === 'tool_result') {
          const hit = toolById.get(block.tool_use_id)
          if (!hit) continue
          const { text, truncated } = safeText(resultText(block.content), RESULT_MAX)
          hit.call.result = { text, truncated, isError: Boolean(block.is_error) }
          if (ts && hit.ts) hit.call.durationMs = Math.max(0, Date.parse(ts) - Date.parse(hit.ts))
          const turn = currentTurn(ts)
          if (ts) turn.endTs = ts
        } else if (block?.type === 'text') {
          texts.push(block.text ?? '')
        } else if (block?.type === 'image') {
          texts.push('[画像]')
        }
      }
      if (texts.length > 0) addUserText(texts.join('\n'), ts, Boolean(e.isMeta))
      continue
    }

    if (e.type === 'assistant') {
      const message = e.message ?? {}
      const turn = currentTurn(ts)
      if (ts) turn.endTs = ts
      if (message.model && message.model !== '<synthetic>') models.add(message.model)

      // 1 回の応答が複数行に分かれて記録され、各行に同じ usage が入るため、応答 id で 1 件にまとめる
      const key = message.id ?? e.requestId ?? e.uuid
      if (key && message.usage) usageByKey.set(key, { turn, usage: toUsage(message.usage) })

      const blocks = Array.isArray(message.content) ? message.content : []
      for (const block of blocks) {
        const id = `${turn.id}s${turn.steps.length}`
        if (block.type === 'thinking') {
          // 思考の本文は記録されないことがある。その場合も「考えた」という事実は残す
          const { text, truncated } = safeText(block.thinking ?? '', TEXT_MAX)
          turn.steps.push({ id, ts, kind: 'thinking', text, textTruncated: truncated })
        } else if (block.type === 'text') {
          if (!block.text?.trim()) continue
          const { text, truncated } = safeText(block.text, TEXT_MAX)
          turn.steps.push({ id, ts, kind: 'text', text, textTruncated: truncated })
        } else if (block.type === 'tool_use') {
          const name: string = block.name ?? 'unknown'
          const input = block.input ?? {}
          const inputJson = safeText(JSON.stringify(input, null, 2) ?? '', INPUT_MAX)
          const call: ToolCall = {
            id: block.id,
            name,
            summary: safeText(summarizeTool(name, input), 300).text,
            input: inputJson.text,
            inputTruncated: inputJson.truncated,
            agentFile: options.agentFiles?.get(block.id),
          }
          toolById.set(block.id, { call, ts })
          turn.steps.push({ id, ts, kind: 'tool', tool: call })
          turn.toolCounts[name] = (turn.toolCounts[name] ?? 0) + 1
          toolCounts[name] = (toolCounts[name] ?? 0) + 1
          if (FILE_EDIT_TOOLS.has(name)) {
            const file = input.file_path ?? input.notebook_path
            if (typeof file === 'string') editedFiles.add(file)
          }
          plan = applyPlanCall(plan, name, input)
        }
      }
    }
  }

  let total = emptyUsage()
  for (const { turn, usage } of usageByKey.values()) {
    turn.usage = addUsage(turn.usage, usage)
    turn.calls += 1
    total = addUsage(total, usage)
  }

  const toolCalls = Object.values(toolCounts).reduce((a, b) => a + b, 0)
  return {
    turns,
    plan,
    stats: {
      turns: turns.filter((t) => !t.isSystem).length,
      toolCalls,
      toolCounts,
      usage: total,
      models: [...models],
      editedFiles: [...editedFiles],
      durationMs: firstTs && lastTs ? Date.parse(lastTs) - Date.parse(firstTs) : 0,
    },
  }
}
