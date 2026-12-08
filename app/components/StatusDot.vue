<script setup lang="ts">
defineProps<{ status: 'running' | 'idle' }>()
</script>

<template>
  <span :title="status === 'running' ? '実行中（直近 90 秒以内に更新）' : '停止中'">
    <span class="dot" :class="{ 'dot--running': status === 'running' }" />{{ status === 'running' ? '実行中' : '停止' }}
  </span>
</template>
