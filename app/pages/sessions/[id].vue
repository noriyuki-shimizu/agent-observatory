<script setup lang="ts">
import type { SessionDetail } from '~~/shared/types'

const route = useRoute()
const id = computed(() => String(route.params.id))
const agent = computed(() => (typeof route.query.agent === 'string' ? route.query.agent : ''))
const limit = ref(30)

const { data, error, refresh } = await useFetch<SessionDetail>(() => `/api/sessions/${id.value}`, {
  query: { agent, limit },
  watch: [agent, limit],
})
usePolling(refresh, 5000)

const hasMore = computed(() => (data.value ? data.value.totalTurns > data.value.turns.length : false))
const toolRank = computed(() => {
  const counts = Object.entries(data.value?.stats.toolCounts ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 10)
  const max = Math.max(1, ...counts.map(([, n]) => n))
  return counts.map(([name, n]) => ({ name, n, width: (n / max) * 100 }))
})
const currentAgent = computed(() => data.value?.subagents.find((a) => a.file === agent.value))
</script>

<template>
  <div v-if="error" class="card">セッションを読み込めません: {{ error.statusMessage || error.message }}</div>
  <div v-else-if="data">
    <header class="page-head">
      <p class="sub"><NuxtLink to="/sessions">← セッション一覧</NuxtLink></p>
      <h1>{{ data.summary.title }}</h1>
      <p class="sub">
        <StatusDot :status="data.summary.status" /> · <code>{{ data.summary.gitBranch || '-' }}</code> ·
        <span :title="data.summary.cwd">{{ data.summary.cwd }}</span>
      </p>
      <p v-if="agent" class="chip chip--accent">
        サブエージェント {{ currentAgent?.agentType }} のログを表示中 —
        <NuxtLink :to="`/sessions/${id}`">メインのセッションに戻る</NuxtLink>
      </p>
    </header>

    <div class="grid grid--stats">
      <div class="card"><div class="stat__value">{{ data.stats.turns }}</div><div class="stat__label">ユーザー入力（ターン）</div></div>
      <div class="card"><div class="stat__value">{{ data.stats.toolCalls }}</div><div class="stat__label">ツール呼び出し</div></div>
      <div class="card"><div class="stat__value">{{ formatTokens(data.stats.usage.output) }}</div><div class="stat__label">出力トークン（思考 {{ formatTokens(data.stats.usage.thinking) }}）</div></div>
      <div class="card"><div class="stat__value">{{ formatTokens(data.stats.usage.cacheRead) }}</div><div class="stat__label">キャッシュ読み取り</div></div>
      <div class="card"><div class="stat__value">{{ formatDuration(data.stats.durationMs) }}</div><div class="stat__label">経過時間（開始〜最終更新）</div></div>
    </div>

    <div class="grid grid--2">
      <div>
        <h2>実行の流れ（{{ data.turns.length }} / {{ data.totalTurns }} ターン）</h2>
        <button v-if="hasMore" style="margin-bottom: 14px" @click="limit += 30">さらに前の 30 ターンを読み込む</button>
        <TurnCard v-for="t in data.turns" :key="t.id" :turn="t" :session-id="id" />
        <p v-if="data.turns.length === 0" class="empty">記録がありません</p>
      </div>

      <aside>
        <section v-if="data.plan" class="card">
          <h2>計画（最新）</h2>
          <PlanList :plan="data.plan" />
        </section>

        <section class="card">
          <h2>サブエージェント（{{ data.subagents.length }}）</h2>
          <p v-if="data.subagents.length === 0" class="sub">起動していません</p>
          <div v-for="a in data.subagents" :key="a.file" style="margin-bottom: 8px">
            <NuxtLink :to="{ path: `/sessions/${id}`, query: { agent: a.file } }">
              <span class="chip" :class="a.finished ? 'chip--ok' : 'chip--warn'">{{ a.finished ? '完了' : '実行中' }}</span>{{ a.agentType }}
            </NuxtLink>
            <div class="cell-sub">{{ a.description }}</div>
          </div>
        </section>

        <section class="card">
          <h2>よく使ったツール</h2>
          <div v-for="t in toolRank" :key="t.name" class="meter">
            <span>{{ toolLabel(t.name) }}</span><span>{{ t.n }}</span>
            <div class="meter__bar"><div class="meter__fill" :style="{ width: `${t.width}%` }" /></div>
          </div>
        </section>

        <section class="card">
          <h2>編集したファイル（{{ data.stats.editedFiles.length }}）</h2>
          <p v-if="data.stats.editedFiles.length === 0" class="sub">なし</p>
          <div v-for="f in data.stats.editedFiles" :key="f" class="cell-sub">{{ f }}</div>
        </section>

        <section class="card">
          <h2>モデル</h2>
          <span v-for="m in data.stats.models" :key="m" class="chip">{{ m }}</span>
        </section>
      </aside>
    </div>
  </div>
</template>
