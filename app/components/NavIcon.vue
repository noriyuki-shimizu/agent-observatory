<script setup lang="ts">
// メニュー用の線のアイコン（24x24）。意味は隣のラベルや aria-label が伝えるので、アイコン自体は読み上げの対象にしない
export type NavIconName = 'home' | 'sessions' | 'repositories' | 'timeline' | 'search' | 'scheduled' | 'transfer' | 'usage' | 'permissions' | 'insights' | 'compare' | 'share' | 'skills' | 'terms' | 'external' | 'import'

const PATHS: Record<NavIconName, string[]> = {
  external: ['M14 4h6v6', 'M20 4 11 13', 'M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'],
  home: ['M3 11.5 12 4l9 7.5', 'M5.5 10v9.5h13V10', 'M10 19.5v-5h4v5'],
  sessions: ['M4 5h16v11H9l-5 4z'],
  repositories: ['M3 7.5A1.5 1.5 0 0 1 4.5 6H10l2 2.5h7.5A1.5 1.5 0 0 1 21 10v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18z'],
  timeline: ['M4 6h8', 'M8 12h10', 'M6 18h7'],
  search: ['M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z', 'M15.5 15.5 21 21'],
  scheduled: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z', 'M12 7.5V12l3 2'],
  transfer: ['M4 8h14', 'M14.5 4.5 18 8l-3.5 3.5', 'M20 16H6', 'M9.5 12.5 6 16l3.5 3.5'],
  usage: ['M5 20V11', 'M12 20V5', 'M19 20v-7'],
  permissions: ['M12 3.5 5 6v5.5c0 4.2 2.9 7.2 7 9 4.1-1.8 7-4.8 7-9V6z', 'M9 12l2.2 2.2L15.5 10'],
  insights: ['M4 17l5-5 3.5 3.5L20 8', 'M15 8h5v5'],
  compare: ['M4 5h7v14H4z', 'M13 5h7v14h-7z'],
  share: ['M12 4l2.4 5 5.6.7-4.1 3.8 1.1 5.5L12 16.2 7 19l1.1-5.5L4 9.7 9.6 9z'],
  skills: ['M13 3 5 13h6l-1 8 8-10h-6z'],
  import: ['M12 3.5v11', 'M7.5 10 12 14.5 16.5 10', 'M5 19.5h14'],
  terms: ['M4 6V4.5h16V6', 'M12 4.5v15', 'M9 19.5h6'],
}

defineProps<{ name: NavIconName }>()
</script>

<template>
  <svg class="nav-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
    <path v-for="d in PATHS[name]" :key="d" :d="d" />
  </svg>
</template>
