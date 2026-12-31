<script setup lang="ts">
import type { UsageBucket, UsageOverview } from '~~/shared/types'
import { periodQuery } from '~~/shared/utils/period'

const period = ref(lastDays(30))
const query = computed(() => periodQuery(period.value))
const { data, error } = useFetch<UsageOverview>('/api/usage', { query, server: false, lazy: true })

const dayBars = computed(() => {
  const rows = data.value?.byDay ?? []
  const max = Math.max(1, ...rows.map((r) => r.usage.output))
  return rows.map((r) => ({ ...r, height: (r.usage.output / max) * 100 }))
})
const share = computed(() => {
  const d = data.value
  if (!d) return { scheduled: 0, cache: 0 }
  const sched = d.scheduled.output
  const all = Math.max(1, d.total.output)
  const read = d.total.cacheRead
  const inTotal = Math.max(1, read + d.total.cacheCreate + d.total.input)
  return { scheduled: Math.round((sched / all) * 100), cache: Math.round((read / inTotal) * 100) }
})
const sections: { key: 'byService' | 'byModel' | 'byRepository' | 'byScheduledTask'; title: string }[] = [
  { key: 'byService', title: 'サービス別' },
  { key: 'byModel', title: 'モデル別' },
  { key: 'byRepository', title: 'リポジトリ別' },
  { key: 'byScheduledTask', title: 'スケジュールタスク別' },
]
const rows = (b: UsageBucket[]) => b.slice(0, 12)
</script>

<template>
  <div>
    <header class="page-head">
      <h1>使用量</h1>
      <p class="sub">
        Claude Code・Codex・Gemini CLI・Antigravity CLI の記録から数えたトークン量です（Claude Chat は対象外。ChatGPT のエクスポートには、トークン量がありません）。金額は、プランや単価が変わるため出していません。
        日付は応答があった時刻（ローカル）で数えます。
      </p>
    </header>
    <div class="toolbar">
      <PeriodPicker v-model="period" :presets="[PERIOD_7D, PERIOD_30D, PERIOD_90D]" />
    </div>

    <p v-if="!data && !error" class="empty">索引を読み込んでいます…（初回は数十秒かかることがあります）</p>
    <p v-else-if="error" class="error">読み込めません: {{ error.statusMessage || error.message }}</p>
    <div v-else-if="data">
      <div class="grid grid--stats">
        <div class="card"><div class="stat__value">{{ formatTokens(data.total.output) }}</div><div class="stat__label">出力トークン（思考 {{ formatTokens(data.total.thinking) }}）</div></div>
        <div class="card"><div class="stat__value">{{ formatTokens(data.total.input + data.total.cacheCreate) }}</div><div class="stat__label">新規の入力（キャッシュ作成を含む）</div></div>
        <div class="card"><div class="stat__value">{{ formatTokens(data.total.cacheRead) }}</div><div class="stat__label">キャッシュ読み取り（入力の {{ share.cache }}%）</div></div>
        <div class="card"><div class="stat__value">{{ share.scheduled }}%</div><div class="stat__label">出力のうちスケジュール実行</div></div>
        <div class="card"><div class="stat__value">{{ data.sessions }}</div><div class="stat__label">セッション</div></div>
      </div>

      <section class="card">
        <h2>日別の出力トークン</h2>
        <div class="bars" role="img" :aria-label="`日別の出力トークン。${dayBars.map((b) => `${b.label} ${formatTokens(b.usage.output)}`).join('、')}`">
          <div v-for="b in dayBars" :key="b.key" class="bar" :title="`${b.label}: ${formatTokens(b.usage.output)}`">
            <div class="bar__fill" :style="{ height: `${b.height}%` }" />
            <span>{{ b.label.slice(5) }}</span>
          </div>
        </div>
      </section>

      <section v-for="s in sections" :key="s.key" class="card">
        <h2>{{ s.title }}</h2>
        <p v-if="data[s.key].length === 0" class="sub">該当なし</p>
        <table v-else class="table">
          <thead><tr><th>{{ s.title.replace('別', '') }}</th><th class="num">セッション</th><th class="num">出力</th><th class="num">新規の入力</th><th class="num">キャッシュ読取</th></tr></thead>
          <tbody>
            <tr v-for="b in rows(data[s.key])" :key="b.key">
              <td class="cell-title">
                <ServiceBadge v-for="source in b.sources ?? []" :key="source" :source="source" />
                <template v-if="s.key !== 'byService'">{{ b.label }}</template>
              </td>
              <td class="num">{{ b.sessions }}</td>
              <td class="num">{{ formatTokens(b.usage.output) }}</td>
              <td class="num">{{ formatTokens(b.usage.input + b.usage.cacheCreate) }}</td>
              <td class="num">{{ formatTokens(b.usage.cacheRead) }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section class="card">
        <h2>トークンの多いセッション（上位 10）</h2>
        <p class="sub">セッション名を押すと、そのセッションの実行の流れを、トークンが多いターンから順に開きます（応答の回数・新規の入力・キャッシュ読取・出力の内訳つき）。</p>
        <table class="table">
          <thead><tr><th>セッション</th><th class="num">出力</th><th class="num">新規の入力</th><th class="num">キャッシュ読取</th></tr></thead>
          <tbody>
            <tr v-for="s in data.topSessions" :key="s.id">
              <td>
                <ServiceBadge :source="s.source" />
                <NuxtLink :to="{ path: `/sessions/${s.id}`, query: { order: 'tokens' } }" class="cell-title">{{ s.title }}</NuxtLink>
                <div v-if="s.scheduledTask" class="cell-sub">⏱ {{ s.scheduledTask }}</div>
              </td>
              <td class="num">{{ formatTokens(s.usage.output) }}</td>
              <td class="num">{{ formatTokens(s.usage.input + s.usage.cacheCreate) }}</td>
              <td class="num">{{ formatTokens(s.usage.cacheRead) }}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  </div>
</template>
