<script setup lang="ts">
import type { ScheduledOverview } from '~~/shared/types'

const { data, refresh } = await useFetch<ScheduledOverview>('/api/scheduled')
usePolling(refresh, 10000)

const attention = computed(() => (data.value?.tasks ?? []).filter((t) => t.health && (t.health.missedCount > 0 || t.health.lateCount > 0 || t.health.slow.length > 0)))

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
      <p class="sub">Code と Chat の定期実行タスク（cron・有効/無効・次回の予定・実行履歴）と、バックグラウンドジョブの状態（~/.claude/jobs）。クラウドのルーティンはローカルに実体がないため出ません。他の人へ渡すときは <NuxtLink to="/schedule-transfer">スケジュールの引き継ぎ</NuxtLink> から書き出せます。</p>
    </header>

    <section v-if="attention.length" class="card">
      <h2>要確認（{{ attention.length }}）</h2>
      <div v-for="t in attention" :key="`${t.source}:${t.id}`" style="margin-bottom: 4px">
        <span class="cell-title">{{ t.displayName }}</span>
        <span v-if="t.health?.missedCount" class="chip chip--warn">未実行 {{ t.health.missedCount }} / 予定 {{ t.health.expected }}</span>
        <span v-if="t.health?.lateCount" class="chip chip--warn">遅延 {{ t.health.lateCount }}</span>
        <span v-if="t.health?.slow.length" class="chip chip--warn">長引いた {{ t.health.slow.length }}</span>
        <span class="sub">{{ t.source === 'code' ? 'Code' : 'Chat' }}</span>
      </div>
      <p class="sub">直近 14 日の cron の予定と、実際の実行を突き合わせた結果です。各タスクを開くと、該当の時刻が見られます。</p>
    </section>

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
