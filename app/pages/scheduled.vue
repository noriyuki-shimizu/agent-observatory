<script setup lang="ts">
import type { ScheduledOverview } from '~~/shared/types'

const { data, refresh } = await useFetch<ScheduledOverview>('/api/scheduled')
usePolling(refresh, 10000)

const jobChip = (state: string) => (state === 'blocked' ? 'chip--warn' : state === 'done' || state === 'completed' ? 'chip--ok' : state === 'failed' ? 'chip--err' : '')
</script>

<template>
  <div v-if="data">
    <header class="page-head">
      <h1>スケジュール・バックグラウンドジョブ</h1>
      <p class="sub">定期実行のタスク定義（~/.claude/scheduled-tasks）と、バックグラウンドジョブの状態（~/.claude/jobs）</p>
    </header>

    <section class="card">
      <h2>スケジュールタスク（{{ data.tasks.length }}）</h2>
      <p class="sub">
        実行の履歴は、セッションの記録（直近 {{ data.runsWindowDays }} 日）から集めています。cron 式や次回の実行予定はファイルに無いため出せず、「予定どおり動かなかった」ことは分かりません。
      </p>
      <p v-if="data.tasks.length === 0" class="empty">タスクはありません</p>
      <details v-for="t in data.tasks" :key="t.id" class="card" style="margin-top: 10px">
        <summary>
          <span class="cell-title">{{ t.name }}</span>
          <span class="sub"> · 定義の更新 {{ relativeTime(t.updatedAt) }}</span>
          <span class="chip" :class="t.runCount ? 'chip--accent' : ''">実行 {{ t.runCount }} 回</span>
          <span v-if="t.runs[0]" class="sub">最終 {{ relativeTime(t.runs[0].startedAt || t.runs[0].lastActivityAt) }}</span>
          <div class="cell-sub">{{ t.description }}</div>
        </summary>
        <h2 style="margin-top: 12px">実行履歴（新しい順・最大 10 件）</h2>
        <p v-if="t.runs.length === 0" class="sub">直近 {{ data.runsWindowDays }} 日の実行は見つかりません</p>
        <ScheduledRuns v-else :runs="t.runs" />
        <div class="actions">
          <CopyButton :text="t.body" label="プロンプトをコピー" />
          <CopyButton :text="buildShareText(t)" label="共有用にコピー" />
          <span v-if="t.redacted" class="chip chip--warn">シークレットらしき文字列を伏せています。共有前に内容を確認してください</span>
        </div>
        <pre class="body-pre" style="margin-top: 8px; max-height: 420px">{{ t.body }}</pre>
      </details>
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
