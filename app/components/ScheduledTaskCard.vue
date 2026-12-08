<script setup lang="ts">
import type { ScheduledTask } from '~~/shared/types'

const props = defineProps<{ task: ScheduledTask; windowDays: number }>()

const lastRunAt = computed(() => {
  const t = props.task
  return t.runs[0] ? t.runs[0].startedAt || t.runs[0].lastActivityAt : (t.chatRuns[0]?.startedAt ?? t.schedule?.lastRunAt ?? '')
})
const elapsed = (r: { startedAt: string; endedAt: string }) => Date.parse(r.endedAt) - Date.parse(r.startedAt)
</script>

<template>
  <details class="card" style="margin-top: 10px">
    <summary>
      <span class="cell-title">{{ task.displayName }}</span>
      <template v-if="task.schedule">
        <span v-if="task.schedule.enabled" class="chip chip--ok">有効</span>
        <span v-else class="chip">無効</span>
        <span v-if="task.schedule.movedToCloud" class="chip" title="クラウドのルーティンへ移行した記録があります。ローカルの実行は有効/無効に従います">クラウド移行の記録あり</span>
        <span v-if="task.schedule.cron" class="chip"><code>{{ task.schedule.cron }}</code></span>
        <span v-else-if="task.schedule.fireAt" class="chip">1 回のみ {{ formatDateTime(task.schedule.fireAt) }}</span>
        <span v-if="task.schedule.nextRunAt" class="sub nowrap">
          次回 {{ formatDateTime(task.schedule.nextRunAt) }}（{{ untilTime(task.schedule.nextRunAt) }}）
        </span>
      </template>
      <span v-else class="chip" title="アプリの登録ファイルに無い。削除済み、または登録前のタスクです">アプリに登録なし</span>
      <span class="chip" :class="task.runCount ? 'chip--accent' : ''">実行 {{ task.runCount }} 回</span>
      <span v-if="lastRunAt" class="sub">最終 {{ relativeTime(lastRunAt) }}</span>
      <div class="cell-sub">{{ task.description }}</div>
    </summary>

    <h2 style="margin-top: 12px">実行履歴（新しい順・最大 10 件）</h2>
    <template v-if="task.source === 'code'">
      <p v-if="task.runs.length === 0" class="sub">直近 {{ windowDays }} 日の実行は見つかりません</p>
      <ScheduledRuns v-else :runs="task.runs" />
    </template>
    <template v-else>
      <p v-if="task.chatRuns.length === 0" class="sub">直近 {{ windowDays }} 日の実行は見つかりません</p>
      <table v-else class="table">
        <thead>
          <tr><th>状態</th><th>開始</th><th>所要時間</th><th>モデル</th></tr>
        </thead>
        <tbody>
          <tr v-for="r in task.chatRuns" :key="r.id">
            <td class="nowrap"><span class="dot" :class="{ 'dot--running': r.status === 'running' }" />{{ r.status === 'running' ? '実行中' : '終了' }}</td>
            <td class="nowrap" :title="formatDateTime(r.startedAt)">{{ formatDateTime(r.startedAt) }}（{{ relativeTime(r.startedAt) }}）</td>
            <td class="nowrap">{{ formatDuration(elapsed(r)) }}</td>
            <td class="cell-sub">{{ r.model }}</td>
          </tr>
        </tbody>
      </table>
      <p class="sub">Chat の実行は概要のみです。やり取りの中身は Chat 側のアプリで確認してください。</p>
    </template>

    <template v-if="task.body">
      <div class="actions">
        <CopyButton :text="task.body" label="プロンプトをコピー" />
        <CopyButton :text="buildShareText(task)" label="共有用にコピー" />
        <span v-if="task.redacted" class="chip chip--warn">シークレットらしき文字列を伏せています。共有前に内容を確認してください</span>
      </div>
      <pre class="body-pre" style="margin-top: 8px; max-height: 420px">{{ task.body }}</pre>
    </template>
    <p v-else class="sub">プロンプト本文（SKILL.md）を読み取れませんでした。</p>
  </details>
</template>
