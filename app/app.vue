<script setup lang="ts">
const now = useNow()
let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  now.value = Date.now()
  timer = setInterval(() => (now.value = Date.now()), 1000)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <NuxtLoadingIndicator color="#6aa9ff" :height="3" />
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
