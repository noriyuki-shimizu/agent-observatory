<script setup lang="ts">
import type { NavIconName } from '~/components/NavIcon.vue'

// ページ遷移中（遷移先のデータ取得を待っている間）は、画面が止まって見えないよう状態を示す
const { isLoading } = useLoadingIndicator()

// デスクトップアプリの中でだけ、「ブラウザで開く」を出す（窓口は Electron の preload が渡す）。サーバーでの描画とずれないよう、表示は mount 後にする
const route = useRoute()
const canOpenInBrowser = ref(false)
onMounted(() => {
  canOpenInBrowser.value = typeof window.observatoryDesktop?.openInBrowser === 'function'
})
const openInBrowser = () => window.observatoryDesktop?.openInBrowser(route.fullPath)

// メニューの縮小。再読み込みしても保ち、サーバーでの描画とずれないよう Cookie に持つ
const collapsed = useCookie<boolean>('observatory-nav-collapsed', { default: () => false, maxAge: 60 * 60 * 24 * 365, sameSite: 'lax' })

// メニューの分類。何をしたいか（記録を見る・定期実行を見る・分析して改善する・共有や引き継ぎをする）で分ける
const groups: Array<{ label: string; items: Array<{ to: string; label: string; icon: NavIconName; parts?: string[] }> }> = [
  {
    label: '作業の記録',
    items: [
      { to: '/sessions', label: 'セッション', icon: 'sessions' },
      { to: '/repositories', label: 'リポジトリ別', icon: 'repositories' },
      { to: '/timeline', label: 'タイムライン', icon: 'timeline' },
      { to: '/search', label: '検索・逆引き', icon: 'search' },
    ],
  },
  {
    label: 'スケジュール',
    items: [{ to: '/scheduled', label: 'スケジュール・ジョブ', parts: ['スケジュール', 'ジョブ'], icon: 'scheduled' }],
  },
  {
    label: '分析・改善',
    items: [
      { to: '/usage', label: '使用量', icon: 'usage' },
      { to: '/permissions', label: '権限の分析', icon: 'permissions' },
      { to: '/insights', label: '利用の改善', icon: 'insights' },
      { to: '/repo-config', label: '設定の比較', icon: 'compare' },
    ],
  },
  {
    label: '共有・引き継ぎ',
    items: [
      { to: '/share-candidates', label: '共有候補', icon: 'share' },
      { to: '/skill-transfer', label: 'スキルの共有', icon: 'skills' },
      { to: '/schedule-transfer', label: 'スケジュールの引き継ぎ', parts: ['スケジュールの', '引き継ぎ'], icon: 'transfer' },
    ],
  },
]
</script>

<template>
  <div class="shell" :class="{ 'shell--collapsed': collapsed }">
    <nav class="nav" :class="{ 'nav--collapsed': collapsed }" aria-label="メインメニュー">
      <div class="nav__head">
        <p class="nav__brand">Agent Observatory</p>
        <div class="nav__actions">
          <button v-if="canOpenInBrowser" type="button" class="nav__button" aria-label="ブラウザで開く" title="いま表示しているページを、ブラウザで開く" @click="openInBrowser">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
              <path d="M14 4h6v6" />
              <path d="M20 4 11 13" />
              <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
            </svg>
          </button>
          <button type="button" class="nav__button" :aria-expanded="!collapsed" :aria-label="collapsed ? 'メニューを広げる' : 'メニューを縮める'" :title="collapsed ? 'メニューを広げる' : 'メニューを縮める'" @click="collapsed = !collapsed">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
              <path d="M4 5h16v14H4z" />
              <path d="M9 5v14" />
              <path :d="collapsed ? 'M13 9.5l2.5 2.5-2.5 2.5' : 'M16 9.5 13.5 12l2.5 2.5'" />
            </svg>
          </button>
        </div>
      </div>
      <NuxtLink class="nav__link" to="/" exact-active-class="router-link-active" :title="collapsed ? '全体' : undefined" :aria-label="collapsed ? '全体' : undefined">
        <NavIcon name="home" />
        <span class="nav__text">全体</span>
      </NuxtLink>
      <div v-for="(group, i) in groups" :key="group.label" role="group" :aria-labelledby="`nav-group-${i}`" class="nav__group">
        <p :id="`nav-group-${i}`" class="nav__group-label">{{ group.label }}</p>
        <NuxtLink v-for="item in group.items" :key="item.to" class="nav__link" :to="item.to" :title="collapsed ? item.label : undefined" :aria-label="collapsed ? item.label : undefined">
          <NavIcon :name="item.icon" />
          <span class="nav__text"><template v-if="item.parts"><span v-for="part in item.parts" :key="part" class="nav__part">{{ part }}</span></template><template v-else>{{ item.label }}</template></span>
        </NuxtLink>
      </div>
    </nav>
    <main class="main" :class="{ 'is-loading': isLoading }" :aria-busy="isLoading">
      <PageSkeleton v-if="isLoading" />
      <div v-show="!isLoading"><slot /></div>
    </main>
  </div>
</template>
