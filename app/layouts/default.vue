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

// メニューの分類。何をしたいか（記録を見る・分析する・共有する）で分け、Claude の記録だけを扱う画面は、下の区切りにまとめる
type NavGroup = { label: string; items: Array<{ to: string; label: string; icon: NavIconName; parts?: string[] }> }
const sections: Array<{ claudeOnly: boolean; groups: NavGroup[] }> = [
  {
    claudeOnly: false,
    groups: [
      {
        label: '作業の記録',
        items: [
          { to: '/sessions', label: 'セッション', icon: 'sessions' },
          { to: '/repositories', label: 'リポジトリ別', icon: 'repositories' },
          { to: '/timeline', label: 'タイムライン', icon: 'timeline' },
          { to: '/search', label: '検索・逆引き', icon: 'search' },
          { to: '/import', label: 'サービスの接続', icon: 'import' },
        ],
      },
      {
        label: '分析',
        items: [
          { to: '/usage', label: '使用量', icon: 'usage' },
          { to: '/terms', label: '技術用語', icon: 'terms' },
        ],
      },
      { label: '共有', items: [{ to: '/share-candidates', label: '共有候補', icon: 'share' }] },
    ],
  },
  {
    claudeOnly: true,
    groups: [
      {
        label: '改善',
        items: [
          { to: '/permissions', label: '権限の分析', icon: 'permissions' },
          { to: '/insights', label: '利用の改善', icon: 'insights' },
          { to: '/repo-config', label: '設定の比較', icon: 'compare' },
        ],
      },
      {
        label: 'スケジュール',
        items: [
          { to: '/scheduled', label: 'スケジュール・ジョブ', parts: ['スケジュール', 'ジョブ'], icon: 'scheduled' },
          { to: '/schedule-transfer', label: 'スケジュールの引き継ぎ', parts: ['スケジュールの', '引き継ぎ'], icon: 'transfer' },
        ],
      },
      { label: 'スキル', items: [{ to: '/skill-transfer', label: 'スキルの共有', icon: 'skills' }] },
    ],
  },
]
</script>

<template>
  <div class="shell" :class="{ 'shell--collapsed': collapsed }">
    <nav class="nav" :class="{ 'nav--collapsed': collapsed }" aria-label="メインメニュー">
      <div class="nav__head">
        <p class="nav__brand">Agent Observatory</p>
        <button type="button" class="nav__button" :aria-expanded="!collapsed" :aria-label="collapsed ? 'メニューを広げる' : 'メニューを縮める'" :title="collapsed ? 'メニューを広げる' : 'メニューを縮める'" @click="collapsed = !collapsed">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
            <path d="M4 5h16v14H4z" />
            <path d="M9 5v14" />
            <path :d="collapsed ? 'M13 9.5l2.5 2.5-2.5 2.5' : 'M16 9.5 13.5 12l2.5 2.5'" />
          </svg>
        </button>
      </div>
      <button v-if="canOpenInBrowser" type="button" class="nav__link nav__action" :title="collapsed ? 'ブラウザで開く' : 'いま表示しているページを、ブラウザで開く'" :aria-label="collapsed ? 'ブラウザで開く' : undefined" @click="openInBrowser">
        <NavIcon name="external" />
        <span class="nav__text">ブラウザで開く</span>
      </button>
      <NuxtLink class="nav__link" to="/" exact-active-class="router-link-active" :title="collapsed ? '全体' : undefined" :aria-label="collapsed ? '全体' : undefined">
        <NavIcon name="home" />
        <span class="nav__text">全体</span>
      </NuxtLink>
      <div v-for="(section, n) in sections" :key="n" :class="{ 'nav__claude': section.claudeOnly }">
        <p v-if="section.claudeOnly" class="nav__claude-label">Claude 専用</p>
        <div v-for="group in section.groups" :key="group.label" role="group" :aria-labelledby="`nav-group-${n}-${group.label}`" class="nav__group">
          <p :id="`nav-group-${n}-${group.label}`" class="nav__group-label">{{ group.label }}</p>
          <NuxtLink v-for="item in group.items" :key="item.to" class="nav__link" :to="item.to" :title="collapsed ? item.label : undefined" :aria-label="collapsed ? item.label : undefined">
            <NavIcon :name="item.icon" />
            <span class="nav__text"><template v-if="item.parts"><span v-for="part in item.parts" :key="part" class="nav__part">{{ part }}</span></template><template v-else>{{ item.label }}</template></span>
          </NuxtLink>
        </div>
      </div>
    </nav>
    <main class="main" :class="{ 'is-loading': isLoading }" :aria-busy="isLoading">
      <PageSkeleton v-if="isLoading" />
      <div v-show="!isLoading"><slot /></div>
    </main>
  </div>
</template>
