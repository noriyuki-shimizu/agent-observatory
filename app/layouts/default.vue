<template>
  <div class="shell">
    <nav class="nav" aria-label="メインメニュー">
      <p class="nav__brand">Agent Observatory</p>
      <NuxtLink class="nav__link" to="/" exact-active-class="router-link-active">全体</NuxtLink>
      <NuxtLink class="nav__link" to="/sessions">セッション</NuxtLink>
      <NuxtLink class="nav__link" to="/repositories">リポジトリ別</NuxtLink>
      <NuxtLink class="nav__link" to="/scheduled">スケジュール・ジョブ</NuxtLink>
    </nav>
    <main class="main">
      <slot />
    </main>
  </div>
</template>
