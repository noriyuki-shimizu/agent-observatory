import { join } from 'node:path'

/** サービスごとの、読み込めている記録の件数と置き場 */
export default defineEventHandler(async () => {
  const files = await listExternalFiles()
  const count = (source: string) => files.filter((f) => f.source === source).length
  return [
    { source: 'codex' as const, count: count('codex'), path: codexDir() },
    { source: 'gemini' as const, count: count('gemini'), path: geminiDir() },
    { source: 'antigravity' as const, count: count('antigravity'), path: join(geminiDir(), 'antigravity-cli') },
    { source: 'chatgpt' as const, count: count('chatgpt'), path: chatgptImportDir() },
  ]
})
