<script setup lang="ts">
// ページ遷移中（遷移先のデータ取得を待っている間）は、画面が止まって見えないよう状態を示す
const { isLoading } = useLoadingIndicator()

// メニューの分類。何を見たいか（作業の記録・定期実行・分析・改善と共有）で分ける
const groups = [
  {
    label: '作業の記録',
    items: [
      { to: '/sessions', label: 'セッション' },
      { to: '/repositories', label: 'リポジトリ別' },
      { to: '/timeline', label: 'タイムライン' },
      { to: '/search', label: '検索・逆引き' },
    ],
  },
  {
    label: 'スケジュール',
    items: [
      { to: '/scheduled', label: 'スケジュール・ジョブ' },
      { to: '/schedule-transfer', label: 'スケジュールの引き継ぎ' },
    ],
  },
  {
    label: '分析',
    items: [
      { to: '/usage', label: '使用量' },
      { to: '/permissions', label: '権限の分析' },
    ],
  },
  {
    label: '改善・共有',
    items: [
      { to: '/insights', label: '利用の改善' },
      { to: '/repo-config', label: '設定の比較' },
      { to: '/share-candidates', label: '共有候補' },
    ],
  },
]
</script>

<template>
  <div class="shell">
    <nav class="nav" aria-label="メインメニュー">
      <p class="nav__brand">Agent Observatory</p>
      <NuxtLink class="nav__link" to="/" exact-active-class="router-link-active">全体</NuxtLink>
      <div v-for="(group, i) in groups" :key="group.label" role="group" :aria-labelledby="`nav-group-${i}`" class="nav__group">
        <p :id="`nav-group-${i}`" class="nav__group-label">{{ group.label }}</p>
        <NuxtLink v-for="item in group.items" :key="item.to" class="nav__link" :to="item.to">{{ item.label }}</NuxtLink>
      </div>
    </nav>
    <main class="main" :class="{ 'is-loading': isLoading }" :aria-busy="isLoading">
      <PageSkeleton v-if="isLoading" />
      <div v-show="!isLoading"><slot /></div>
    </main>
  </div>
</template>
