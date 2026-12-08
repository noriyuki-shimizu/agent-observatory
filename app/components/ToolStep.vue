<script setup lang="ts">
import type { ToolCall } from '~~/shared/types'

const props = defineProps<{ tool: ToolCall; sessionId: string }>()
const state = computed(() => (!props.tool.result ? 'pending' : props.tool.result.isError ? 'error' : 'ok'))
</script>

<template>
  <details>
    <summary class="tool__head">
      <span class="chip" :class="{ 'chip--ok': state === 'ok', 'chip--err': state === 'error', 'chip--warn': state === 'pending' }">
        {{ state === 'ok' ? '完了' : state === 'error' ? 'エラー' : '待機中' }}
      </span>
      <span class="tool__name">{{ toolLabel(tool.name) }}</span>
      <span class="tool__summary">{{ tool.summary }}</span>
      <span v-if="tool.durationMs !== undefined" class="sub">{{ formatDuration(tool.durationMs) }}</span>
      <NuxtLink v-if="tool.agentFile" class="chip chip--accent" :to="{ path: `/sessions/${sessionId}`, query: { agent: tool.agentFile } }" @click.stop>
        サブエージェントのログ →
      </NuxtLink>
    </summary>
    <div class="tool__body">
      <div>
        <div class="sub">入力<span v-if="tool.inputTruncated">（途中まで）</span></div>
        <pre>{{ tool.input }}</pre>
      </div>
      <div v-if="tool.result">
        <div class="sub">結果<span v-if="tool.result.truncated">（途中まで）</span></div>
        <pre :class="{ 'is-error': tool.result.isError }">{{ tool.result.text || '(空)' }}</pre>
      </div>
    </div>
  </details>
</template>
