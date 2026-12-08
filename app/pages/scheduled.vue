<script setup lang="ts">
import type { ScheduledOverview } from '~~/shared/types'

const { data, refresh } = await useFetch<ScheduledOverview>('/api/scheduled')
usePolling(refresh, 10000)

const groups = computed(() => {
  const tasks = data.value?.tasks ?? []
  const days = data.value?.runsWindowDays ?? 0
  return [
    {
      source: 'code',
      title: 'Code のスケジュール',
      note: `定義は ~/.claude/scheduled-tasks、cron・有効/無効はアプリの登録ファイルから。実行履歴はセッションの記録（直近 ${days} 日）から集めています。`,
      tasks: tasks.filter((t) => t.source === 'code'),
    },
    {
      source: 'chat',
      title: 'Chat（Cowork）のスケジュール',
      note: `登録と定義（~/Claude/Scheduled）はアプリの登録ファイルから、実行履歴は Chat のセッションの記録（直近 ${days} 日）から集めています。`,
      tasks: tasks.filter((t) => t.source === 'chat'),
    },
  ]
})

const jobChip = (state: string) => (state === 'blocked' ? 'chip--warn' : state === 'done' || state === 'completed' ? 'chip--ok' : state === 'failed' ? 'chip--err' : '')
</script>

<template>
  <div v-if="data">
    <header class="page-head">
      <h1>スケジュール・バックグラウンドジョブ</h1>
      <p class="sub">Code と Chat の定期実行タスク（cron・有効/無効・次回の予定・実行履歴）と、バックグラウンドジョブの状態（~/.claude/jobs）。クラウドのルーティンはローカルに実体がないため出ません。</p>
    </header>

    <section v-for="g in groups" :key="g.source" class="card">
      <h2>{{ g.title }}（{{ g.tasks.length }}）</h2>
      <p class="sub">{{ g.note }}</p>
      <p v-if="g.tasks.length === 0" class="empty">タスクはありません</p>
      <ScheduledTaskCard v-for="t in g.tasks" :key="`${t.source}:${t.id}`" :task="t" :window-days="data.runsWindowDays" />
    </section>

    <section v-if="data.unmatchedRuns.length" class="card">
      <h2>定義が見つからないタスクの実行（{{ data.unmatchedRuns.length }}）</h2>
      <p class="sub">削除・改名されたタスクの実行です。</p>
      <SessionTable :sessions="data.unmatchedRuns" />
    </section>

    <section class="card">
      <h2>バックグラウンドジョブ（{{ data.jobs.length }}）</h2>
      <p v-if="data.jobs.length === 0" class="empty">ジョブはありません</p>
      <table v-else class="table">
        <thead><tr><th>状態</th><th>内容</th><th>更新</th></tr></thead>
        <tbody>
          <tr v-for="j in data.jobs" :key="j.id">
            <td><span class="chip" :class="jobChip(j.state)">{{ j.state }}</span></td>
            <td>
              <div class="cell-title">{{ j.detail || j.id }}</div>
              <div v-if="j.needs" class="cell-sub">待っていること: {{ j.needs }}</div>
              <div v-if="j.result" class="cell-sub">結果: {{ j.result }}</div>
            </td>
            <td>{{ relativeTime(j.updatedAt) }}</td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>
