/**
 * 「N 秒前」の基準になる現在時刻。
 * サーバーの描画時刻を payload で引き継ぐので、ハイドレーション時にサーバーと同じ文字列になる
 * （各所で Date.now() を呼ぶと、描画から数秒遅れたクライアントと値がずれて警告になる）。
 * マウント後は app.vue が 1 秒ごとに進める。
 */
export const useNow = () => useState<number>('observatory-now', () => Date.now())
