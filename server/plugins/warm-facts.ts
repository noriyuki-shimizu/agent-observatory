/**
 * 起動時に、直近 30 日分の索引をバックグラウンドで作っておく（Code → Chat の順）。
 * 初回は数十秒かかるため、最初に検索・使用量の画面を開いたときに待たせないための先読み。
 */
import { resolvePeriod } from '~~/shared/utils/period'

export default defineNitroPlugin(() => {
  if (process.env.VITEST) return
  const period = resolvePeriod({}, 30)
  loadFactSet(period, [])
    .then((set) => {
      console.info(`[observatory] 索引を作成しました（Code ${set.facts.size} セッション）`)
      return loadFactSet(period, [], { includeChat: true })
    })
    .then((set) => console.info(`[observatory] 索引を作成しました（Code + Chat ${set.facts.size} セッション）`))
    .catch((e) => console.warn('[observatory] 索引の作成に失敗しました', e))
})
