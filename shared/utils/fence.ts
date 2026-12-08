/**
 * 本文を囲むコードフェンスを返す。本文にも ``` が含まれる（手順書に bash ブロックを書くことが多い）ので、
 * 本文中で最も長いバッククォートの連続より 1 つ長いものにして、フェンスが途中で閉じないようにする。
 */
export function fenceFor(text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((run) => run.length))
  return '`'.repeat(Math.max(3, longest + 1))
}
