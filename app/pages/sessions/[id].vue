<script setup lang="ts">
import type { SessionDetail, SessionPrompts } from '~~/shared/types'

const route = useRoute()
const id = computed(() => String(route.params.id))
const agent = computed(() => (typeof route.query.agent === 'string' ? route.query.agent : ''))
const limit = ref(30)

/** 並び順: 新しい順（既定）・古い順（?order=asc）・トークンが多い順（?order=tokens。実行の流れのみ） */
type Order = 'desc' | 'asc' | 'tokens'
const order = computed<Order>(() => (route.query.order === 'asc' ? 'asc' : route.query.order === 'tokens' ? 'tokens' : 'desc'))
// トークンが多い順は、読み込んだ範囲の中でしか並べられないため、上限いっぱいまで読み込む
const fetchLimit = computed(() => (order.value === 'tokens' ? 500 : limit.value))

const { data, error, refresh } = await useFetch<SessionDetail>(() => `/api/sessions/${id.value}`, {
  query: { agent, limit: fetchLimit },
  watch: [agent, fetchLimit],
})

/** 表示の切り替え。URL（?view=prompts）に持たせて、共有・再読み込みしても同じ表示にする */
const view = computed<'flow' | 'prompts'>(() => (route.query.view === 'prompts' ? 'prompts' : 'flow'))
const viewLink = (v: 'flow' | 'prompts') => ({ path: route.path, query: { ...route.query, view: v === 'prompts' ? 'prompts' : undefined } })
const setOrder = (o: Order) => navigateTo({ path: route.path, query: { ...route.query, order: o === 'desc' ? undefined : o } }, { replace: true })
/** プロンプトの一覧は、時刻の順だけ（トークンが多い順は新しい順として扱う） */
const newestFirst = computed(() => order.value !== 'asc')
const toggleOrder = () => setOrder(newestFirst.value ? 'asc' : 'desc')
const inOrder = <T,>(items: readonly T[]): T[] => (newestFirst.value ? [...items].reverse() : [...items])
const turnTotal = (u: SessionDetail['turns'][number]['usage']) => u.input + u.cacheCreate + u.cacheRead + u.output
// プロンプトは、タブを開いたときだけ全件を取得する（実行の流れは 30 ターンずつなので、全件を通しで見るため）
const { data: promptData, refresh: refreshPrompts } = await useAsyncData<SessionPrompts | null>(
  () => `prompts-${id.value}-${agent.value}-${view.value}`,
  () => (view.value === 'prompts' ? $fetch<SessionPrompts>(`/api/sessions/${id.value}/prompts`, { query: agent.value ? { agent: agent.value } : {} }) : Promise.resolve(null)),
  { watch: [view, agent, id] },
)
usePolling(async () => {
  await refresh()
  if (view.value === 'prompts') await refreshPrompts()
}, 5000)

const promptQuery = ref('')
const shownPrompts = computed(() => {
  const q = promptQuery.value.trim().toLowerCase()
  const all = promptData.value?.prompts ?? []
  return inOrder(q ? all.filter((p) => p.text.toLowerCase().includes(q)) : all)
})
const shownTurns = computed(() => {
  const turns = data.value?.turns ?? []
  return order.value === 'tokens' ? [...turns].sort((a, b) => turnTotal(b.usage) - turnTotal(a.usage)) : inOrder(turns)
})
/** 全件（絞り込み中は表示中のもの）を、番号と時刻つきの Markdown にして、そのまま貼れる形にする */
const promptsMarkdown = computed(() =>
  shownPrompts.value
    .map((p) => `## ${p.index}. ${formatDateTime(p.ts)}\n\n${p.text}`)
    .join('\n\n'),
)

const hasMore = computed(() => (data.value ? data.value.totalTurns > data.value.turns.length : false))
const toolRank = computed(() => {
  const counts = Object.entries(data.value?.stats.toolCounts ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 10)
  const max = Math.max(1, ...counts.map(([, n]) => n))
  return counts.map(([name, n]) => ({ name, n, width: (n / max) * 100 }))
})
// サブエージェントの時間軸（セッション全体を 100% とした位置）
const subTimeline = computed(() => {
  const d = data.value
  if (!d || d.subagents.length === 0) return []
  const from = Date.parse(d.summary.startedAt || d.summary.endedAt)
  const to = Math.max(Date.parse(d.summary.endedAt), ...d.subagents.map((a) => Date.parse(a.lastActivityAt)))
  const span = Math.max(1, to - from)
  const pos = (iso: string) => Math.min(100, Math.max(0, ((Date.parse(iso) - from) / span) * 100))
  return d.subagents.map((a) => {
    const left = pos(a.startedAt || a.lastActivityAt)
    return { a, style: { left: `${left}%`, width: `${Math.max(0.8, pos(a.lastActivityAt) - left)}%` } }
  })
})
const exportUrl = (results: boolean) => `/api/sessions/${id.value}/export?${new URLSearchParams({ ...(agent.value ? { agent: agent.value } : {}), ...(results ? { results: '1' } : {}) })}`
const downloadUrl = computed(() => `${exportUrl(false)}${agent.value ? '&' : ''}download=1`)
const fetchMarkdown = (results: boolean) => () => $fetch<string>(exportUrl(results), { responseType: 'text' })
const currentAgent = computed(() => data.value?.subagents.find((a) => a.file === agent.value))
</script>

<template>
  <div v-if="error" class="card">セッションを読み込めません: {{ error.statusMessage || error.message }}</div>
  <div v-else-if="data">
    <header class="page-head">
      <p class="sub"><NuxtLink to="/sessions">← セッション一覧</NuxtLink></p>
      <h1>{{ data.summary.title }}</h1>
      <p class="sub">
        <ServiceBadge :source="data.summary.source" /> <StatusDot :status="data.summary.status" /> · <code>{{ data.summary.gitBranch || '-' }}</code> ·
        <span :title="data.summary.cwd">{{ data.summary.cwd }}</span>
      </p>
      <div class="actions">
        <CopyButton :text="fetchMarkdown(false)" label="Markdown でコピー（共有用）" />
        <CopyButton :text="fetchMarkdown(true)" label="ツール出力も含めてコピー" />
        <a :href="downloadUrl" download>.md をダウンロード</a>
      </div>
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

    <nav class="tabs" aria-label="表示の切り替え">
      <NuxtLink :to="viewLink('flow')" class="tabs__tab" :aria-current="view === 'flow' ? 'page' : undefined">実行の流れ</NuxtLink>
      <NuxtLink :to="viewLink('prompts')" class="tabs__tab" :aria-current="view === 'prompts' ? 'page' : undefined">
        プロンプト<span v-if="promptData" class="tabs__count">{{ promptData.total }}</span>
      </NuxtLink>
    </nav>

    <div class="grid grid--2">
      <div v-if="view === 'flow'">
        <h2>実行の流れ（{{ data.turns.length }} / {{ data.totalTurns }} ターン）</h2>
        <div class="toolbar">
          <select :value="order" aria-label="実行の流れの並び順" @change="setOrder(($event.target as HTMLSelectElement).value as Order)">
            <option value="desc">新しい順</option>
            <option value="asc">古い順</option>
            <option value="tokens">トークンが多い順</option>
          </select>
          <button v-if="hasMore && order === 'asc'" type="button" @click="limit += 30">さらに前の 30 ターンを読み込む</button>
        </div>
        <p v-if="order === 'tokens'" class="sub">新規の入力・キャッシュ読取・出力の合計が多い順です（読み込めるのは最大 500 ターンまで）。</p>
        <TurnCard v-for="t in shownTurns" :key="t.id" :turn="t" :session-id="id" />
        <button v-if="hasMore && order === 'desc'" type="button" style="margin-bottom: 14px" @click="limit += 30">さらに前の 30 ターンを読み込む</button>
        <p v-if="data.turns.length === 0" class="empty">記録がありません</p>
      </div>

      <div v-else>
        <h2>送ったプロンプト（{{ shownPrompts.length }}{{ promptData && shownPrompts.length !== promptData.total ? ` / ${promptData.total}` : '' }} 件）</h2>
        <p v-if="!promptData" class="empty">読み込んでいます…</p>
        <template v-else>
          <div class="toolbar">
            <input v-model="promptQuery" type="search" class="toolbar__grow" aria-label="プロンプトを絞り込む" placeholder="プロンプトを絞り込む" />
            <button type="button" :aria-pressed="newestFirst" @click="toggleOrder">{{ newestFirst ? '新しい順（古い順に戻す）' : '古い順（新しい順にする）' }}</button>
            <CopyButton :text="promptsMarkdown" :label="promptQuery.trim() ? '表示中をまとめてコピー' : '全件をまとめてコピー'" />
          </div>
          <p v-if="promptData.systemCount" class="sub">システムの入力（system-reminder・コマンド出力・前の会話の要約など）{{ promptData.systemCount }} 件は除いています。</p>
          <p v-if="promptData.total === 0" class="empty">記録がありません</p>
          <p v-else-if="shownPrompts.length === 0" class="empty">該当するプロンプトがありません</p>
          <ol class="prompts">
            <li v-for="p in shownPrompts" :key="p.id" class="prompts__item">
              <div class="prompts__head">
                <span><strong>{{ p.index }}</strong> · <span class="cell-sub">{{ formatDateTime(p.ts) }}</span></span>
                <CopyButton :text="p.text" :label="`${p.index} 件目をコピー`" />
              </div>
              <details v-if="p.text.length > 600">
                <summary>{{ p.text.slice(0, 200).replace(/\n/g, ' ') }}…（開く）</summary>
                <pre class="body-pre">{{ p.text }}</pre>
              </details>
              <pre v-else class="prompts__text">{{ p.text }}</pre>
              <p v-if="p.truncated" class="sub">（長いため途中まで表示）</p>
            </li>
          </ol>
        </template>
      </div>

      <aside>
        <section v-if="data.plan" class="card">
          <h2>計画（最新）</h2>
          <PlanList :plan="data.plan" />
        </section>

        <section class="card">
          <h2>サブエージェント（{{ data.subagents.length }}）</h2>
          <p v-if="data.subagents.length === 0" class="sub">起動していません</p>
          <div v-if="subTimeline.length > 1" class="gantt__track" style="margin-bottom: 10px" role="img" aria-label="サブエージェントの実行時間帯">
            <span v-for="t in subTimeline" :key="t.a.file" class="gantt__bar gantt__bar--sub" :style="t.style" :title="`${t.a.agentType}: ${formatDateTime(t.a.startedAt)} 〜 ${formatDateTime(t.a.lastActivityAt)}`" />
          </div>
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
