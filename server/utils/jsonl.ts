import { createReadStream } from 'node:fs'
import { open } from 'node:fs/promises'
import { createInterface } from 'node:readline'

/** 巨大な行（api-request-blob など）を JSON.parse せずに飛ばすため、必要な type だけを通す */
const WANTED = ['"type":"user"', '"type":"assistant"']

export async function* readJsonl(path: string, filter: (line: string) => boolean = defaultFilter): AsyncGenerator<any> {
  const stream = createReadStream(path, { encoding: 'utf8' })
  const rl = createInterface({ input: stream, crlfDelay: Infinity })
  try {
    for await (const line of rl) {
      if (!line || !filter(line)) continue
      try {
        yield JSON.parse(line)
      } catch {
        // 書き込み途中の行などは無視する
      }
    }
  } finally {
    rl.close()
    stream.destroy()
  }
}

function defaultFilter(line: string): boolean {
  return WANTED.some((w) => line.includes(w))
}

/** ファイル末尾の maxBytes を読み、完結している行だけを返す（先頭の欠けた行は捨てる） */
export async function readTailLines(path: string, maxBytes = 1_000_000): Promise<string[]> {
  const handle = await open(path, 'r')
  try {
    const { size } = await handle.stat()
    const length = Math.min(size, maxBytes)
    const buffer = Buffer.alloc(length)
    await handle.read(buffer, 0, length, size - length)
    const lines = buffer.toString('utf8').split('\n')
    if (size > length) lines.shift()
    return lines.filter(Boolean)
  } finally {
    await handle.close()
  }
}
