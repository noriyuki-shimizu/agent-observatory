import type { PeriodSelection } from '~~/shared/utils/period'

// 期間の選択肢。画面ごとに必要なものだけを PeriodPicker に渡す
export const PERIOD_24H = { days: 1, label: '24 時間' }
export const PERIOD_7D = { days: 7, label: '7 日' }
export const PERIOD_30D = { days: 30, label: '30 日' }
export const PERIOD_90D = { days: 90, label: '90 日' }
export const PERIOD_ALL = { days: 0, label: 'すべて' }

/** 範囲指定なしの、直近 N 日の選択 */
export const lastDays = (days: number): PeriodSelection => ({ days, from: '', to: '' })
