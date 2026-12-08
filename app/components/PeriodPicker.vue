<script setup lang="ts">
import { WEEKDAYS, dayLabel, monthGrid, monthTitle, shiftDayByMonth, type CalendarCell } from '~/utils/calendar'
import { addDays, parseDay, rangeLabel, toDay, type PeriodSelection } from '~~/shared/utils/period'

// 期間を選ぶ。「直近 N 日」のプリセットか、カレンダーで開始日と終了日を順に選ぶ（独自実装・外部パッケージなし）。
// 日付はこのマシンのローカル日付。未来の日は選べない。
const props = defineProps<{
  modelValue: PeriodSelection
  presets: { days: number; label: string }[]
}>()
const emit = defineEmits<{ 'update:modelValue': [value: PeriodSelection] }>()

const root = ref<HTMLElement | null>(null)
const trigger = ref<HTMLButtonElement | null>(null)
const open = ref(false)
/** 開いた時点の今日。日付は開いたときにだけ決める（SSR との差を出さない） */
const today = ref('')
const viewMonth = ref('')
/** キーボードで動かす日。フォーカスはこの日に付く */
const cursor = ref('')
/** 範囲の 1 つ目に選んだ日（2 つ目を選ぶまで） */
const anchor = ref('')
const hover = ref('')

const isCustom = computed(() => Boolean(props.modelValue.from && props.modelValue.to))
const label = computed(() => {
  if (isCustom.value) return rangeLabel(props.modelValue.from, props.modelValue.to)
  return props.presets.find((p) => p.days === props.modelValue.days)?.label ?? `${props.modelValue.days} 日`
})

const grid = computed(() => monthGrid(viewMonth.value))
/** カーソルが表示中の月に無いときは、その月の 1 日を Tab の止まり先にする */
const tabDay = computed(() => (cursor.value.slice(0, 7) === viewMonth.value ? cursor.value : `${viewMonth.value}-01`))
const atLatestMonth = computed(() => viewMonth.value >= today.value.slice(0, 7))

/** 強調して見せる範囲。選択の途中は、1 つ目からマウスのある日（またはカーソル）まで */
const shown = computed<[string, string] | null>(() => {
  if (anchor.value) {
    const other = hover.value || anchor.value
    return anchor.value <= other ? [anchor.value, other] : [other, anchor.value]
  }
  return isCustom.value ? [props.modelValue.from, props.modelValue.to] : null
})

function cellClass(c: CalendarCell) {
  const r = shown.value
  return {
    'is-out': !c.inMonth,
    'is-today': c.day === today.value,
    'is-in-range': r !== null && c.day > r[0] && c.day < r[1],
    'is-start': r !== null && c.day === r[0],
    'is-end': r !== null && c.day === r[1],
  }
}
const isEdge = (day: string) => shown.value !== null && (day === shown.value[0] || day === shown.value[1])

const hint = computed(() => {
  if (anchor.value) return `開始日 ${anchor.value}。終了日を選んでください（同じ日をもう一度選ぶと 1 日だけになります）`
  if (isCustom.value) return `選択中: ${rangeLabel(props.modelValue.from, props.modelValue.to)}`
  return '開始日と終了日を順に選びます'
})

const focusCursor = () => root.value?.querySelector<HTMLButtonElement>('[data-day][tabindex="0"]')?.focus()

function show() {
  today.value = toDay(Date.now())
  const start = isCustom.value ? props.modelValue.from : today.value
  cursor.value = start
  viewMonth.value = start.slice(0, 7)
  anchor.value = ''
  hover.value = ''
  open.value = true
  nextTick(focusCursor)
}

function hide(returnFocus = false) {
  open.value = false
  anchor.value = ''
  hover.value = ''
  if (returnFocus) trigger.value?.focus()
}

function preset(days: number) {
  emit('update:modelValue', { days, from: '', to: '' })
  hide(true)
}

function pick(day: string) {
  if (day > today.value) return
  cursor.value = day
  if (!anchor.value) {
    anchor.value = day
    hover.value = day
    return
  }
  const [from, to] = anchor.value <= day ? [anchor.value, day] : [day, anchor.value]
  emit('update:modelValue', { days: props.modelValue.days, from, to })
  hide(true)
}

function moveCursor(next: string) {
  cursor.value = next > today.value ? today.value : next
  viewMonth.value = cursor.value.slice(0, 7)
  if (anchor.value) hover.value = cursor.value
  nextTick(focusCursor)
}

/** 月の送りボタン。カーソルも同じ月へ移し、日のボタンが Tab で辿れるようにする */
function shiftView(n: number) {
  const moved = shiftDayByMonth(tabDay.value, n)
  cursor.value = moved > today.value ? today.value : moved
  viewMonth.value = cursor.value.slice(0, 7)
}

function onKey(e: KeyboardEvent) {
  const weekday = parseDay(cursor.value)?.getDay() ?? 0
  const moves: Record<string, () => string> = {
    ArrowLeft: () => addDays(cursor.value, -1),
    ArrowRight: () => addDays(cursor.value, 1),
    ArrowUp: () => addDays(cursor.value, -7),
    ArrowDown: () => addDays(cursor.value, 7),
    Home: () => addDays(cursor.value, -weekday),
    End: () => addDays(cursor.value, 6 - weekday),
    PageUp: () => shiftDayByMonth(cursor.value, -1),
    PageDown: () => shiftDayByMonth(cursor.value, 1),
  }
  const move = moves[e.key]
  if (!move) return
  e.preventDefault()
  moveCursor(move())
}

function onPointerDown(e: PointerEvent) {
  if (open.value && root.value && !root.value.contains(e.target as Node)) hide()
}
// Tab で外へ出たときも閉じる（Safari はクリックでボタンにフォーカスしないため、relatedTarget があるときだけ見る）
function onFocusOut(e: FocusEvent) {
  const next = e.relatedTarget as Node | null
  if (open.value && next && !root.value?.contains(next)) hide()
}

onMounted(() => document.addEventListener('pointerdown', onPointerDown))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointerDown))
</script>

<template>
  <div ref="root" class="picker" @keydown.esc.stop="hide(true)" @focusout="onFocusOut">
    <button
      ref="trigger"
      type="button"
      class="picker__trigger"
      aria-haspopup="dialog"
      :aria-expanded="open"
      :aria-label="`期間: ${label}`"
      @click="open ? hide() : show()"
    >
      {{ label }}
    </button>
    <div v-if="open" class="picker__panel" role="dialog" aria-label="期間を選択">
      <ul class="picker__presets">
        <li v-for="p in presets" :key="p.days">
          <button type="button" class="picker__preset" :class="{ 'is-active': !isCustom && modelValue.days === p.days }" :aria-pressed="!isCustom && modelValue.days === p.days" @click="preset(p.days)">
            {{ p.label }}
          </button>
        </li>
      </ul>
      <div class="picker__cal">
        <div class="picker__nav">
          <button type="button" aria-label="前の月" @click="shiftView(-1)">‹</button>
          <strong aria-live="polite">{{ monthTitle(viewMonth) }}</strong>
          <button type="button" aria-label="次の月" :disabled="atLatestMonth" @click="shiftView(1)">›</button>
        </div>
        <div class="picker__weekdays" aria-hidden="true"><span v-for="w in WEEKDAYS" :key="w">{{ w }}</span></div>
        <div class="picker__grid" @keydown="onKey">
          <button
            v-for="c in grid"
            :key="c.day"
            type="button"
            data-day
            class="picker__day"
            :class="cellClass(c)"
            :tabindex="c.day === tabDay ? 0 : -1"
            :disabled="c.day > today"
            :aria-label="dayLabel(c.day)"
            :aria-pressed="isEdge(c.day)"
            @click="pick(c.day)"
            @focus="cursor = c.day"
            @pointerenter="anchor && (hover = c.day)"
          >
            {{ Number(c.day.slice(8)) }}
          </button>
        </div>
        <p class="picker__hint" aria-live="polite">{{ hint }}</p>
      </div>
    </div>
  </div>
</template>
