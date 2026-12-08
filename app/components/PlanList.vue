<script setup lang="ts">
import type { PlanItem } from '~~/shared/types'

defineProps<{ plan: PlanItem[] }>()
const mark = (status: string) => (status === 'completed' ? '✔' : status === 'in_progress' ? '▶' : '○')
</script>

<template>
  <ul class="plan">
    <li v-for="(p, i) in plan" :key="i" :class="`plan__item--${p.status}`">
      <span class="plan__mark">{{ mark(p.status) }}</span>
      <span>{{ p.content }}</span>
    </li>
  </ul>
</template>
