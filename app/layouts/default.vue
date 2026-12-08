<template>
  <div class="shell">
    <nav class="nav" aria-label="メインメニュー">
      <p class="nav__brand">Agent Observatory</p>
      <NuxtLink class="nav__link" to="/" exact-active-class="router-link-active">全体</NuxtLink>
      <NuxtLink class="nav__link" to="/sessions">セッション</NuxtLink>
      <NuxtLink class="nav__link" to="/repositories">リポジトリ別</NuxtLink>
      <NuxtLink class="nav__link" to="/scheduled">スケジュール・ジョブ</NuxtLink>
      <NuxtLink class="nav__link" to="/timeline">タイムライン</NuxtLink>
      <NuxtLink class="nav__link" to="/search">検索・逆引き</NuxtLink>
      <NuxtLink class="nav__link" to="/usage">使用量</NuxtLink>
      <NuxtLink class="nav__link" to="/permissions">権限の分析</NuxtLink>
    </nav>
    <main class="main">
      <slot />
    </main>
  </div>
</template>
