<script setup lang="ts">
import type { SessionSummary } from '~~/shared/types'

defineProps<{ runs: SessionSummary[] }>()

const startOf = (s: SessionSummary) => s.startedAt || s.lastActivityAt
const elapsed = (s: SessionSummary) => Date.parse(s.endedAt) - Date.parse(startOf(s))
</script>

<template>
  <table class="table">
    <thead>
      <tr><th>状態</th><th>開始</th><th>所要時間</th><th>結果</th></tr>
    </thead>
    <tbody>
      <tr v-for="r in runs" :key="r.id">
        <td class="nowrap">
          <span class="dot" :class="{ 'dot--running': r.status === 'running' }" />{{ r.status === 'running' ? '実行中' : '終了' }}
        </td>
        <td class="nowrap" :title="formatDateTime(startOf(r))">{{ formatDateTime(startOf(r)) }}（{{ relativeTime(startOf(r)) }}）</td>
        <td class="nowrap">{{ formatDuration(elapsed(r)) }}</td>
        <td><NuxtLink :to="`/sessions/${r.id}`">実行の流れと応答を見る →</NuxtLink></td>
      </tr>
    </tbody>
  </table>
</template>
