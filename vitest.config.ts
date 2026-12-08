import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    // Nuxt と同じ ~~（プロジェクトルート）エイリアスをテストでも使えるようにする
    alias: { '~~': fileURLToPath(new URL('.', import.meta.url)) },
  },
  test: { include: ['tests/unit/**/*.spec.ts'], environment: 'node' },
})
