<script setup lang="ts">
import type { SessionSource } from '~~/shared/types'
import { SOURCE_LABEL } from '~~/shared/utils/source'

// どの AI ツールの記録かを示すラベル。色はサービスごとに固定する。色だけに頼らないよう、名前の文字も必ず出す
defineProps<{ source: SessionSource }>()
</script>

<template>
  <span class="service" :class="`service--${source}`">{{ SOURCE_LABEL[source] }}</span>
</template>
