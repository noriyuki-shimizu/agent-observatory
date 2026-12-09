<script setup lang="ts">
// ページ遷移中（遷移先のデータ取得を待っている間）は、画面が止まって見えないよう状態を示す
const { isLoading } = useLoadingIndicator()
</script>

<template>
  <div class="shell">
    <nav class="nav" aria-label="メインメニュー">
      <p class="nav__brand">Agent Observatory</p>
      <NuxtLink class="nav__link" to="/" exact-active-class="router-link-active">全体</NuxtLink>
      <NuxtLink class="nav__link" to="/sessions">セッション</NuxtLink>
      <NuxtLink class="nav__link" to="/repositories">リポジトリ別</NuxtLink>
      <NuxtLink class="nav__link" to="/scheduled">スケジュール・ジョブ</NuxtLink>
      <NuxtLink class="nav__link" to="/schedule-transfer">スケジュールの引き継ぎ</NuxtLink>
      <NuxtLink class="nav__link" to="/timeline">タイムライン</NuxtLink>
      <NuxtLink class="nav__link" to="/search">検索・逆引き</NuxtLink>
      <NuxtLink class="nav__link" to="/usage">使用量</NuxtLink>
      <NuxtLink class="nav__link" to="/permissions">権限の分析</NuxtLink>
      <NuxtLink class="nav__link" to="/insights">利用の改善</NuxtLink>
      <NuxtLink class="nav__link" to="/repo-config">設定の比較</NuxtLink>
      <NuxtLink class="nav__link" to="/share-candidates">共有候補</NuxtLink>
    </nav>
    <main class="main" :class="{ 'is-loading': isLoading }" :aria-busy="isLoading">
      <PageSkeleton v-if="isLoading" />
      <div v-show="!isLoading"><slot /></div>
    </main>
  </div>
</template>
