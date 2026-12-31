<script setup lang="ts">
import type { ShareCandidatesReport } from '~~/shared/types'
import { periodQuery } from '~~/shared/utils/period'

const period = ref(lastDays(30))
const query = computed(() => periodQuery(period.value))
const { data, error } = useFetch<ShareCandidatesReport>('/api/share-candidates', { query, server: false, lazy: true })

const fetchMarkdown = (id: string) => () => $fetch<string>(`/api/sessions/${id}/export`, { responseType: 'text' })
const when = (iso: string) => (iso ? new Date(iso).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-')
const duration = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} 時間 ${min % 60} 分` : `${min} 分`)
</script>

<template>
  <div>
    <header class="page-head">
      <h1>共有候補</h1>
      <p class="sub">
        チームのメンバーが真似できる、プロンプトの良いセッションの候補です。PR・コミットまで届いた作業と、結論まで届いた調査（推定）が対象で、やり直し（あなたの言い直し・拒否）が少なく、エンジニアの技術用語を使った具体的な依頼ほど上に出ます。AI の回答が正しいかどうかは判定できないため、「言い直した・断った」という記録で代えています。
        点数は目安で、何を共有するかは、中身を確認してあなたが決めてください。ここから外へ送られることはありません。
      </p>
    </header>
    <div class="toolbar">
      <PeriodPicker v-model="period" :presets="[PERIOD_7D, PERIOD_30D, PERIOD_90D]" />
    </div>

    <p v-if="!data && !error" class="empty">索引を読み込んでいます…（初回は数十秒かかることがあります）</p>
    <p v-else-if="error" class="error">読み込めません: {{ error.statusMessage || error.message }}</p>
    <div v-else-if="data">
      <p class="sub" role="status">Claude Code・Codex・Gemini CLI・Antigravity CLI の対話のセッション {{ data.sessions }} 件のうち、候補は {{ data.candidates.length }} 件です。</p>
      <p v-if="!data.candidates.length" class="empty">候補はありません。PR やコミットまで進んだセッションが、この期間にありませんでした。</p>
      <section v-for="c in data.candidates" :key="c.id" class="card candidate">
        <div class="candidate__head">
          <div>
            <ServiceBadge :source="c.source" />
            <NuxtLink :to="`/sessions/${c.id}`" class="cell-title">{{ c.title || c.firstPrompt || c.id }}</NuxtLink>
            <div class="cell-sub">{{ when(c.startedAt) }} ・ {{ duration(c.durationMin) }} ・ ツール {{ c.toolCalls }} 回 ・ {{ c.cwd }}</div>
          </div>
          <div class="candidate__score" :aria-label="`点数 ${c.score}`"><span class="stat__value">{{ c.score }}</span><span class="stat__label">点</span></div>
        </div>
        <p v-if="c.firstPrompt" class="cell-sub candidate__prompt">最初の依頼: {{ c.firstPrompt }}</p>
        <p class="candidate__reasons"><span v-for="r in c.reasons" :key="r" class="chip chip--ok">{{ r }}</span></p>
        <details v-if="c.correctionSamples.length" class="cell-sub candidate__corrections">
          <summary>言い直しとして数えた発言（誤検出なら無視してください）</summary>
          <ul><li v-for="(t, i) in c.correctionSamples" :key="i">{{ t }}</li></ul>
        </details>
        <p v-if="c.prUrls.length" class="cell-sub"><template v-for="u in c.prUrls" :key="u"><a :href="u" target="_blank" rel="noopener noreferrer">{{ u }}</a>{{ ' ' }}</template></p>
        <div class="actions">
          <NuxtLink :to="`/sessions/${c.id}`" class="nowrap">中身を確認する</NuxtLink>
          <CopyButton :text="fetchMarkdown(c.id)" label="Markdown でコピー（共有用）" />
        </div>
      </section>
    </div>
  </div>
</template>
