import type { SessionDetail, Step } from '~~/shared/types'
import { fenceFor } from '~~/shared/utils/fence'
import { SOURCE_LABEL } from '~~/shared/utils/source'

export interface ExportOptions {
  /** ツールの出力も含める。既定は含めない（量が多く、秘密も紛れやすい） */
  includeResults?: boolean
}

const quote = (text: string) => text.split('\n').map((l) => `> ${l}`).join('\n')

function renderStep(step: Step, includeResults: boolean): string | null {
  if (step.kind === 'text' && step.text) return step.text
  if (step.kind !== 'tool' || !step.tool) return null
  const t = step.tool
  const head = `- **${t.name}**${t.summary ? `: \`${t.summary.replace(/`/g, "'")}\`` : ''}${t.result?.isError ? '（エラー）' : ''}`
  if (!includeResults || !t.result?.text) return head
  const fence = fenceFor(t.result.text)
  return `${head}\n\n${fence}\n${t.result.text}${t.result.truncated ? '\n…（省略）' : ''}\n${fence}`
}

/**
 * セッションを、Slack・Notion・Issue に貼って他のメンバーに渡せる Markdown にする。
 * 本文は読み込み時に秘密らしき文字列を伏せてあるが、完全ではないため、共有前の確認を促す注記を付ける。
 * 作業ディレクトリ（ユーザー名を含むパス）は載せない。
 */
/** 共有先に自分の環境のパスが漏れないよう、作業ディレクトリは `.`、ホームディレクトリは `~` に置き換える */
export function anonymizePaths(text: string, cwd: string): string {
  const base = cwd ? text.split(cwd).join('.') : text
  return base.replace(/\/(?:Users|home)\/[^/\s`'"]+/g, '~')
}

export function buildSessionMarkdown(detail: SessionDetail, options: ExportOptions = {}): string {
  return anonymizePaths(renderMarkdown(detail, options), detail.summary.cwd)
}

function renderMarkdown(detail: SessionDetail, options: ExportOptions): string {
  const includeResults = options.includeResults ?? false
  const { summary, stats } = detail
  const lines: string[] = [`# ${summary.title}`, '']
  const meta = [
    `ツール: ${SOURCE_LABEL[summary.source] ?? summary.source}`,
    summary.gitBranch && `ブランチ: \`${summary.gitBranch}\``,
    summary.startedAt && `開始: ${summary.startedAt}`,
    stats.durationMs && `経過: ${Math.round(stats.durationMs / 60_000)} 分`,
    stats.models.length > 0 && `モデル: ${stats.models.join(', ')}`,
    `ターン: ${stats.turns} / ツール呼び出し: ${stats.toolCalls}`,
  ].filter(Boolean)
  lines.push(meta.join(' · '), '')
  lines.push('> 秘密情報らしき文字列は伏せていますが、完全ではありません。共有前に内容を確認してください。', '')

  if (detail.plan?.length) {
    lines.push('## 計画', '')
    for (const p of detail.plan) lines.push(`- [${p.status === 'completed' ? 'x' : ' '}] ${p.content}`)
    lines.push('')
  }
  if (stats.editedFiles.length) {
    lines.push('## 編集したファイル', '')
    for (const f of stats.editedFiles) lines.push(`- \`${f}\``)
    lines.push('')
  }

  let n = 0
  for (const turn of detail.turns) {
    if (turn.isSystem) continue
    n++
    lines.push(`## ${n}. ${turn.prompt.split('\n')[0]!.slice(0, 80) || '(入力なし)'}`, '', quote(turn.prompt), '')
    const body = turn.steps.map((s) => renderStep(s, includeResults)).filter((s): s is string => s !== null)
    if (body.length) lines.push(body.join('\n\n'), '')
  }
  return `${lines.join('\n').trimEnd()}\n`
}
