<script setup lang="ts">
import type { SessionSummary } from '~~/shared/types'
import { periodQuery } from '~~/shared/utils/period'

const period = ref(lastDays(7))
const periodParams = computed(() => periodQuery(period.value))
const query = ref('')
const status = ref<'all' | 'running'>('all')
const source = ref<'all' | 'scheduled' | 'manual'>('all')

const { data, refresh } = await useFetch<SessionSummary[]>('/api/sessions', { query: periodParams })
usePolling(refresh, 5000)

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  return (data.value ?? []).filter((s) => {
    if (status.value === 'running' && s.status !== 'running') return false
    if (source.value === 'scheduled' && !s.scheduledTask) return false
    if (source.value === 'manual' && s.scheduledTask) return false
    if (!q) return true
    return [s.title, s.cwd, s.gitBranch, s.firstPrompt, s.scheduledTask ?? ''].some((v) => v.toLowerCase().includes(q))
  })
})
</script>

<template>
  <div>
    <header class="page-head">
      <h1>セッション一覧</h1>
      <p class="sub">{{ filtered.length }} 件</p>
    </header>
    <div class="toolbar">
      <input v-model="query" type="search" placeholder="タイトル・パス・ブランチで絞り込み" aria-label="絞り込み" />
      <PeriodPicker v-model="period" :presets="[PERIOD_24H, PERIOD_7D, PERIOD_30D, PERIOD_90D, PERIOD_ALL]" />
      <select v-model="status" aria-label="状態">
        <option value="all">すべての状態</option>
        <option value="running">実行中のみ</option>
      </select>
      <select v-model="source" aria-label="実行元">
        <option value="all">すべての実行元</option>
        <option value="scheduled">スケジュール実行のみ</option>
        <option value="manual">手動の作業のみ</option>
      </select>
    </div>
    <div class="card"><SessionTable :sessions="filtered" show-project /></div>
  </div>
</template>
