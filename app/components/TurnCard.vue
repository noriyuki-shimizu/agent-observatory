<script setup lang="ts">
import type { Turn } from '~~/shared/types'

defineProps<{ turn: Turn; sessionId: string }>()

/** 新規の入力（キャッシュへの書き込み分を含む） */
const freshInput = (u: Turn['usage']) => u.input + u.cacheCreate
</script>

<template>
  <section class="turn" :class="{ 'turn--system': turn.isSystem }">
    <div class="turn__prompt">
      <div class="turn__meta">
        {{ turn.isSystem ? 'システム入力' : 'ユーザー' }} · {{ formatDateTime(turn.ts) }}
        <span v-if="turn.endTs !== turn.ts"> → {{ formatDuration(Date.parse(turn.endTs) - Date.parse(turn.ts)) }}</span>
      </div>
      <details v-if="turn.isSystem || turn.prompt.length > 400">
        <summary>{{ turn.prompt.slice(0, 160).replace(/\n/g, ' ') }}…（開く）</summary>
        <pre class="body-pre">{{ turn.prompt }}</pre>
      </details>
      <pre v-else>{{ turn.prompt }}</pre>
      <div v-if="turn.promptTruncated" class="sub">（長いため途中まで表示）</div>
    </div>

    <div class="turn__steps">
      <p v-if="turn.steps.length === 0" class="sub">この入力に対する応答はまだ記録されていません</p>
      <div v-for="step in turn.steps" :key="step.id" class="step" :class="`step--${step.kind}`">
        <template v-if="step.kind === 'thinking'">
          <span class="step__tag">思考</span>
          <template v-if="step.text">{{ step.text }}</template>
          <span v-else>（思考内容は記録されていません）</span>
        </template>
        <template v-else-if="step.kind === 'text'">
          <span class="step__tag">応答</span>{{ step.text }}
        </template>
        <details v-else-if="step.kind === 'system'">
          <summary><span class="step__tag">システム注記</span>{{ step.text?.slice(0, 100).replace(/\n/g, ' ') }}…</summary>
          <pre class="body-pre">{{ step.text }}</pre>
        </details>
        <ToolStep v-else-if="step.tool" :tool="step.tool" :session-id="sessionId" />
      </div>
    </div>

    <div v-if="Object.keys(turn.toolCounts).length || turn.usage.output" class="turn__foot">
      <span v-for="(n, name) in turn.toolCounts" :key="name" class="chip">{{ toolLabel(String(name)) }} ×{{ n }}</span>
      <span v-if="turn.usage.output">出力 {{ formatTokens(turn.usage.output) }} tok</span>
      <span v-if="turn.usage.thinking"> · うち思考 {{ formatTokens(turn.usage.thinking) }}</span>
    </div>
    <div v-if="turn.calls" class="turn__foot turn__tokens" :title="`応答 ${turn.calls} 回。応答のたびに、それまでの会話全体をキャッシュから読み直すため、キャッシュ読取は「応答の回数 × 会話の長さ」で増えます`">
      <span>応答 {{ turn.calls }} 回</span>
      <span>新規の入力 {{ formatTokens(freshInput(turn.usage)) }}</span>
      <span>キャッシュ読取 {{ formatTokens(turn.usage.cacheRead) }}</span>
      <span>出力 {{ formatTokens(turn.usage.output) }}</span>
    </div>
  </section>
</template>
