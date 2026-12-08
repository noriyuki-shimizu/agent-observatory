<script setup lang="ts">
/** text は、押したときに取得する関数でもよい（サーバーで組み立てた Markdown など） */
const props = defineProps<{ text: string | (() => Promise<string>); label: string }>()

const state = ref<'idle' | 'done' | 'failed'>('idle')
let timer: ReturnType<typeof setTimeout> | undefined

async function copy() {
  try {
    // localhost は secure context として扱われるため clipboard API が使える
    await navigator.clipboard.writeText(typeof props.text === 'function' ? await props.text() : props.text)
    state.value = 'done'
  } catch {
    state.value = 'failed'
  }
  clearTimeout(timer)
  timer = setTimeout(() => (state.value = 'idle'), 2000)
}

onBeforeUnmount(() => clearTimeout(timer))
</script>

<template>
  <button type="button" :class="{ primary: state === 'done' }" @click.stop.prevent="copy">
    {{ state === 'done' ? 'コピーしました' : state === 'failed' ? 'コピーできませんでした' : label }}
  </button>
  <!-- 状態の変化を支援技術にも伝える -->
  <span class="sr-only" role="status">{{ state === 'done' ? `${label}: コピーしました` : state === 'failed' ? 'コピーできませんでした' : '' }}</span>
</template>
