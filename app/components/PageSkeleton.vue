<template>
  <div class="skeleton" role="status" aria-live="polite">
    <span class="sr-only">読み込み中…</span>
    <div class="skeleton__head" aria-hidden="true">
      <span class="skeleton__bar skeleton__bar--title" />
      <span class="skeleton__bar skeleton__bar--sub" />
    </div>
    <div class="skeleton__stats" aria-hidden="true">
      <span v-for="n in 4" :key="n" class="skeleton__block skeleton__block--stat" />
    </div>
    <div class="skeleton__card" aria-hidden="true">
      <span class="skeleton__bar skeleton__bar--head" />
      <span v-for="n in 6" :key="n" class="skeleton__bar skeleton__bar--row" />
    </div>
  </div>
</template>
