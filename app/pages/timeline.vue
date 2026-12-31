<script setup lang="ts">
import type { SessionSummary, TimelineData } from '~~/shared/types'

const hours = ref(24)
const scheduled = ref(false)
const { data, refresh } = await useFetch<TimelineData>('/api/timeline', { query: { hours, scheduled: computed(() => (scheduled.value ? '1' : '0')) }, watch: [hours, scheduled] })
usePolling(refresh, 15000)

const span = computed(() => (data.value ? Date.parse(data.value.to) - Date.parse(data.value.from) : 1))
const pct = (iso: string) => (data.value ? Math.min(100, Math.max(0, ((Date.parse(iso) - Date.parse(data.value.from)) / span.value) * 100)) : 0)
const barStyle = (s: SessionSummary) => {
  const left = pct(s.startedAt || s.endedAt)
  return { left: `${left}%`, width: `${Math.max(0.3, pct(s.endedAt) - left)}%` }
}
const barClass = (s: SessionSummary) => (s.status === 'running' ? 'gantt__bar--running' : s.scheduledTask ? 'gantt__bar--scheduled' : '')
const ticks = computed(() => {
  if (!data.value) return []
  const from = Date.parse(data.value.from)
  return Array.from({ length: 7 }, (_, i) => {
    const t = new Date(from + (span.value * i) / 6)
    const p = (n: number) => String(n).padStart(2, '0')
    return { left: (i / 6) * 100, label: `${t.getMonth() + 1}/${t.getDate()} ${p(t.getHours())}:${p(t.getMinutes())}` }
  })
})
</script>

<template>
  <div v-if="data">
    <header class="page-head">
      <h1>タイムライン</h1>
      <p class="sub">セッションがいつ、どれだけ重なって動いていたか。バーをクリックするとセッションを開きます。</p>
    </header>
    <div class="toolbar">
      <select v-model="hours" aria-label="期間">
        <option :value="6">6 時間</option>
        <option :value="24">24 時間</option>
        <option :value="72">3 日</option>
        <option :value="168">7 日</option>
      </select>
      <label><input v-model="scheduled" type="checkbox" style="min-width: 0" /> スケジュール実行も含める</label>
    </div>

    <div class="grid grid--stats">
      <div class="card"><div class="stat__value">{{ data.sessions.length }}</div><div class="stat__label">期間内のセッション</div></div>
      <div class="card">
        <div class="stat__value">{{ data.peakConcurrent }}</div>
        <div class="stat__label">最大の同時実行数<template v-if="data.peakAt">（{{ formatDateTime(data.peakAt) }}）</template></div>
      </div>
    </div>

    <section class="card">
      <p v-if="data.sessions.length === 0" class="empty">期間内のセッションはありません</p>
      <div v-else class="gantt">
        <div class="gantt__axis"><span /><div class="gantt__ticks" aria-hidden="true"><span v-for="t in ticks" :key="t.left" :style="{ left: `${t.left}%` }">{{ t.label }}</span></div></div>
        <div v-for="s in data.sessions" :key="s.id" class="gantt__row">
          <NuxtLink :to="`/sessions/${s.id}`" class="gantt__label" :title="s.title">
            <ServiceBadge :source="s.source" /><span v-if="s.scheduledTask">⏱ </span>{{ s.title }}
          </NuxtLink>
          <div class="gantt__track">
            <NuxtLink
              :to="`/sessions/${s.id}`"
              class="gantt__bar"
              :class="barClass(s)"
              :style="barStyle(s)"
              :aria-label="`${s.title}: ${formatDateTime(s.startedAt)} から ${formatDuration(Date.parse(s.endedAt) - Date.parse(s.startedAt))}`"
              :title="`${formatDateTime(s.startedAt)} 〜 ${formatDateTime(s.endedAt)}（${formatDuration(Date.parse(s.endedAt) - Date.parse(s.startedAt))}）`"
            />
          </div>
        </div>
        <p class="sub" style="margin-top: 10px">緑 = 実行中 · 紫 = スケジュール実行 · 青 = 手動のセッション</p>
      </div>
    </section>
  </div>
</template>
