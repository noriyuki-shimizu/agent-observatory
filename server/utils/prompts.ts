import type { SessionPrompts, Turn } from '~~/shared/types'

/** コンテキストが尽きたとき、Claude Code が自動で次の会話の先頭に入れる要約。本人が打ったものではない */
const CONTINUATION = /^This session is being continued from a previous conversation/

/** ターンから、ユーザー本人が送ったプロンプトだけを取り出す。システムの入力（system-reminder・コマンド出力・前の会話の要約など）と、空の入力は除く */
export function buildPromptList(turns: Turn[]): SessionPrompts {
  const prompts: SessionPrompts['prompts'] = []
  let systemCount = 0
  for (const t of turns) {
    if (t.isSystem || CONTINUATION.test(t.prompt.trimStart())) {
      systemCount++
      continue
    }
    if (!t.prompt.trim()) continue
    prompts.push({ index: prompts.length + 1, id: t.id, ts: t.ts, text: t.prompt, truncated: t.promptTruncated })
  }
  return { prompts, total: prompts.length, systemCount }
}
