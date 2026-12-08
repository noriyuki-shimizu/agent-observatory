export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  devtools: { enabled: false },
  css: ['~/assets/main.css'],
  app: {
    head: {
      title: 'Agent Observatory',
      htmlAttrs: { lang: 'ja' },
      link: [{ rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' }],
      meta: [{ name: 'theme-color', content: '#0f1218' }],
    },
  },
  typescript: { strict: true },
  // トランスクリプトにはシークレットやパスが含まれるため、ローカル専用で動かす。
  // dev / preview はいずれも localhost のみで待ち受ける（--host を付けない）。
})
