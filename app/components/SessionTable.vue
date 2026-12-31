<script setup lang="ts">
import type { SessionSummary } from '~~/shared/types'

defineProps<{ sessions: SessionSummary[]; showProject?: boolean }>()
</script>

<template>
  <p v-if="sessions.length === 0" class="empty">該当するセッションはありません</p>
  <table v-else class="table">
    <thead>
      <tr>
        <th>状態</th>
        <th>タイトル</th>
        <th v-if="showProject">作業ディレクトリ</th>
        <th>ブランチ</th>
        <th>最終更新</th>
      </tr>
    </thead>
    <tbody>
      <tr v-for="s in sessions" :key="s.id">
        <td class="nowrap"><StatusDot :status="s.status" /></td>
        <td>
          <ServiceBadge :source="s.source" />
          <NuxtLink class="cell-title" :to="`/sessions/${s.id}`">{{ s.title }}</NuxtLink>
          <div class="cell-sub">
            <span v-if="s.scheduledTask" class="chip chip--warn" title="スケジュールタスクの実行">⏱ {{ s.scheduledTask }}</span>
            <span v-if="s.subagentCount" class="chip chip--accent">サブエージェント {{ s.subagentCount }}</span>
            <span v-if="s.isWorktree" class="chip">worktree</span>
            <span class="nowrap">{{ formatBytes(s.sizeBytes) }}</span>
          </div>
        </td>
        <td v-if="showProject" :title="s.cwd"><span class="cell-sub cell-path">{{ shortPath(s.cwd) }}</span></td>
        <td><code>{{ s.gitBranch || '-' }}</code></td>
        <td class="nowrap" :title="formatDateTime(s.lastActivityAt)">{{ relativeTime(s.lastActivityAt) }}</td>
      </tr>
    </tbody>
  </table>
</template>
