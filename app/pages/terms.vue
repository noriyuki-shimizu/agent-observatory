<script setup lang="ts">
import type { TermCategory, TermReport } from '~~/shared/types'
import { periodQuery } from '~~/shared/utils/period'
import { SESSION_SOURCES, SOURCE_LABEL } from '~~/shared/utils/source'

const period = ref(lastDays(30))
const service = ref('all')
const query = computed(() => ({ ...periodQuery(period.value), source: service.value }))
const { data, error } = useFetch<TermReport>('/api/terms', { query, server: false, lazy: true })

const CATEGORY_LABELS: Record<TermCategory, string> = {
  frontend: 'フロントエンド',
  backend: 'バックエンド・DB',
  infra: 'インフラ・運用',
  design: '設計・品質・開発',
  security: 'セキュリティ',
  ai: 'AI・データ',
}

const weekBars = computed(() => {
  const rows = data.value?.weeks ?? []
  const max = Math.max(1, ...rows.map((r) => r.vocabulary))
  return rows.map((r) => ({ ...r, height: (r.vocabulary / max) * 100 }))
})
const categoryRows = computed(() => {
  const rows = data.value?.categories ?? []
  const all = Math.max(1, data.value?.count ?? 0)
  return rows.map((r) => ({ ...r, percent: Math.round((r.count / all) * 100) }))
})
const perPrompt = computed(() => (data.value?.prompts ? (data.value.count / data.value.prompts).toFixed(1) : '0'))
</script>

<template>
  <div>
    <header class="page-head">
      <h1>技術用語</h1>
      <p class="sub">
        あなたの依頼に出てきた技術用語を数えます（すべてのサービスが対象。スケジュール実行は除きます）。貼り付けたコードと URL の中の語は数えません。
        分かるのは「その語を使ったか」で、理解度やスキルの高さではありません。
      </p>
    </header>
    <div class="toolbar">
      <PeriodPicker v-model="period" :presets="[PERIOD_7D, PERIOD_30D, PERIOD_90D, PERIOD_ALL]" />
      <select v-model="service" aria-label="サービス">
        <option value="all">すべてのサービス</option>
        <option v-for="s in SESSION_SOURCES" :key="s" :value="s">{{ SOURCE_LABEL[s] }} のみ</option>
      </select>
    </div>

    <p v-if="!data && !error" class="empty">索引を読み込んでいます…（初回は数十秒かかることがあります）</p>
    <p v-else-if="error" class="error">読み込めません: {{ error.statusMessage || error.message }}</p>
    <p v-else-if="data && data.count === 0" class="empty">この期間の依頼には、技術用語が見つかりません</p>
    <div v-else-if="data">
      <div class="grid grid--stats">
        <div class="card"><div class="stat__value">{{ data.vocabulary }}</div><div class="stat__label">用語の種類</div></div>
        <div class="card"><div class="stat__value">{{ data.count }}</div><div class="stat__label">使った回数</div></div>
        <div class="card"><div class="stat__value">{{ perPrompt }}</div><div class="stat__label">依頼 1 件あたりの回数</div></div>
        <div class="card"><div class="stat__value">{{ data.prompts }}</div><div class="stat__label">依頼（{{ data.sessions }} セッション）</div></div>
      </div>

      <section class="card">
        <h2>週ごとの用語の種類</h2>
        <div class="bars" role="img" :aria-label="`週ごとの用語の種類。${weekBars.map((b) => `${b.week} の週 ${b.vocabulary} 種類`).join('、')}`">
          <div v-for="b in weekBars" :key="b.week" class="bar" :title="`${b.week} の週: ${b.vocabulary} 種類・${b.count} 回（依頼 ${b.prompts} 件）`">
            <div class="bar__fill" :style="{ height: `${b.height}%` }" />
            <span>{{ b.week.slice(5) }}</span>
          </div>
        </div>
      </section>

      <section class="card">
        <h2>分野ごとの割合</h2>
        <table class="table">
          <thead><tr><th>分野</th><th>回数の割合</th><th class="num">回数</th><th class="num">種類</th></tr></thead>
          <tbody>
            <tr v-for="c in categoryRows" :key="c.category">
              <td>{{ CATEGORY_LABELS[c.category] }}</td>
              <td class="term-share"><span class="term-share__bar" aria-hidden="true"><span :style="{ width: `${c.percent}%` }" /></span>{{ c.percent }}%</td>
              <td class="num">{{ c.count }}</td>
              <td class="num">{{ c.vocabulary }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section v-if="data.firstUsed.length" class="card">
        <h2>この期間に初めて使った用語</h2>
        <p class="sub">この PC に残っている記録の範囲で、初めて出てきた日が期間内の用語です（新しい順）。古い記録が消えると、以前に使った語も含まれます。</p>
        <ul class="term-chips">
          <li v-for="t in data.firstUsed" :key="t.term" :title="`${t.day}・${CATEGORY_LABELS[t.category]}`">{{ t.term }}</li>
        </ul>
      </section>

      <section class="card">
        <h2>よく使う用語（上位 {{ data.terms.length }}）</h2>
        <table class="table">
          <thead><tr><th>用語</th><th>分野</th><th class="num">回数</th><th class="num">セッション</th></tr></thead>
          <tbody>
            <tr v-for="t in data.terms" :key="t.term">
              <td>{{ t.term }}</td>
              <td>{{ CATEGORY_LABELS[t.category] }}</td>
              <td class="num">{{ t.count }}</td>
              <td class="num">{{ t.sessions }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section class="card">
        <h2>リポジトリごと</h2>
        <table class="table">
          <thead><tr><th>リポジトリ</th><th>よく使う用語</th><th class="num">種類</th><th class="num">回数</th><th class="num">依頼</th></tr></thead>
          <tbody>
            <tr v-for="r in data.repositories" :key="r.key">
              <td class="cell-title">{{ r.label }}</td>
              <td>{{ r.top.join('、') }}</td>
              <td class="num">{{ r.vocabulary }}</td>
              <td class="num">{{ r.count }}</td>
              <td class="num">{{ r.prompts }}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  </div>
</template>
