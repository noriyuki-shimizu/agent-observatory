<script setup lang="ts">
import type { SessionSummary } from '~~/shared/types'

const days = ref(7)
const query = ref('')
const status = ref<'all' | 'running'>('all')

const { data, refresh } = await useFetch<SessionSummary[]>('/api/sessions', { query: { days } })
usePolling(refresh, 5000)

const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  return (data.value ?? []).filter((s) => {
    if (status.value === 'running' && s.status !== 'running') return false
    if (!q) return true
    return [s.title, s.cwd, s.gitBranch, s.firstPrompt].some((v) => v.toLowerCase().includes(q))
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
      <select v-model="days" aria-label="期間">
        <option :value="1">24 時間</option>
        <option :value="7">7 日</option>
        <option :value="30">30 日</option>
        <option :value="90">90 日</option>
        <option :value="0">すべて</option>
      </select>
      <select v-model="status" aria-label="状態">
        <option value="all">すべての状態</option>
        <option value="running">実行中のみ</option>
      </select>
    </div>
    <div class="card"><SessionTable :sessions="filtered" show-project /></div>
  </div>
</template>
