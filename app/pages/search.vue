<script setup lang="ts">
import type { SearchResult } from '~~/shared/types'

const route = useRoute()
const router = useRouter()
const text = ref(String(route.query.q ?? ''))
const kind = ref(String(route.query.kind ?? 'all'))
const days = ref(Number(route.query.days ?? 30))
const source = ref(String(route.query.source ?? 'all'))
const submitted = reactive({ q: text.value, kind: kind.value, days: days.value, source: source.value })

const { data, error } = useFetch<SearchResult>('/api/search', { query: submitted, server: false, lazy: true })

function submit() {
  Object.assign(submitted, { q: text.value, kind: kind.value, days: days.value, source: source.value })
  router.replace({ query: { q: text.value, kind: kind.value, days: String(days.value), source: source.value } })
}

const KIND_LABEL: Record<string, string> = { prompt: '指示', reply: '応答', tool: 'ツール', commit: 'コミット', file: '編集ファイル', pr: 'PR' }
</script>

<template>
  <div>
    <header class="page-head">
      <h1>検索・逆引き</h1>
      <p class="sub">
        Code（CLI・デスクトップの Code タブ）と Chat（Cowork）のセッションを横断して、指示・応答・ツール呼び出しを探せます。
        コミットのハッシュ・編集したファイル・PR の URL で探すと、それを作ったセッションと、その直前の指示が分かります。
        Chat の対象を含めると、初回は索引づくりに時間がかかります。
      </p>
    </header>

    <form class="toolbar" role="search" @submit.prevent="submit">
      <input v-model="text" type="search" aria-label="検索語" placeholder="語（空白区切りで AND）・コミットのハッシュ・ファイル名・PR の URL" style="min-width: 380px" />
      <select v-model="kind" aria-label="種類">
        <option value="all">すべて</option>
        <option v-for="(label, k) in KIND_LABEL" :key="k" :value="k">{{ label }}</option>
      </select>
      <select v-model="source" aria-label="対象">
        <option value="all">Code + Chat</option>
        <option value="code">Code のみ</option>
        <option value="chat">Chat のみ</option>
      </select>
      <select v-model.number="days" aria-label="期間">
        <option :value="7">7 日</option>
        <option :value="30">30 日</option>
        <option :value="90">90 日</option>
        <option :value="0">すべて</option>
      </select>
      <button class="primary" type="submit">検索</button>
    </form>

    <p v-if="!data && !error" class="empty">索引を読み込んでいます…（初回は数十秒かかることがあります）</p>
    <p v-else-if="error" class="error">検索できません: {{ error.statusMessage || error.message }}</p>
    <section v-else-if="data && data.query" class="card">
      <h2>
        {{ data.total }} 件{{ data.total > data.hits.length ? `（新しい順に ${data.hits.length} 件を表示）` : '' }}
        <span class="sub">· {{ data.sessionsSearched }} セッションを検索</span>
      </h2>
      <p v-if="data.hits.length === 0" class="empty">見つかりません。期間を広げるか、語を減らしてください。</p>
      <div v-for="(h, i) in data.hits" :key="i" class="hit">
        <span class="chip" :class="h.kind === 'commit' || h.kind === 'pr' ? 'chip--accent' : ''">{{ KIND_LABEL[h.kind] }}</span>
        <span class="hit__text">{{ h.text }}</span>
        <div v-if="h.context" class="cell-sub">この直前の指示: {{ h.context }}</div>
        <div class="cell-sub">
          <span class="chip">{{ h.session.source === 'chat' ? 'Chat' : 'Code' }}</span>
          <NuxtLink :to="`/sessions/${h.session.id}`">{{ h.session.title }}</NuxtLink>
          · {{ formatDateTime(h.ts) }}（{{ relativeTime(h.ts) }}）
          <template v-if="h.session.gitBranch"> · <code>{{ h.session.gitBranch }}</code></template>
          <template v-if="h.session.scheduledTask"> · ⏱ {{ h.session.scheduledTask }}</template>
        </div>
      </div>
    </section>
  </div>
</template>
