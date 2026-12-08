import type { ScheduledTask } from '~~/shared/types'

/**
 * 本文を囲むコードフェンスを返す。本文にも ``` が含まれる（手順書に bash ブロックを書くことが多い）ので、
 * 本文中で最も長いバッククォートの連続より 1 つ長いものにして、フェンスが途中で閉じないようにする。
 */
export function fenceFor(text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length))
  return '`'.repeat(Math.max(3, longest + 1))
}

/**
 * Slack・Notion・Issue などに貼って他のメンバーに渡すための Markdown。
 * 実行間隔（cron）はタスク定義のファイルに無いため、受け取る側が決める前提を明記する。
 */
export function buildShareText(task: Pick<ScheduledTask, 'name' | 'description' | 'body'>): string {
  const fence = fenceFor(task.body)
  const lines = [`## スケジュールタスク: ${task.name}`]
  if (task.description) lines.push('', task.description)
  lines.push(
    '',
    '実行間隔は含まれていません。使うときは、下のプロンプトでスケジュールタスクを作成するよう Claude に依頼し、間隔は各自で決めてください。',
    '',
    `${fence}markdown`,
    task.body,
    fence,
  )
  return `${lines.join('\n')}\n`
}
