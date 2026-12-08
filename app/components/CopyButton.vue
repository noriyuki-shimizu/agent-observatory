<script setup lang="ts">
const props = defineProps<{ text: string; label: string }>()

const state = ref<'idle' | 'done' | 'failed'>('idle')
let timer: ReturnType<typeof setTimeout> | undefined

async function copy() {
  try {
    // localhost は secure context として扱われるため clipboard API が使える
    await navigator.clipboard.writeText(props.text)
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
