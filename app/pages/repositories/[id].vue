<script setup lang="ts">
import type { RepositoryDetail } from '~~/shared/types'

const route = useRoute()
const id = computed(() => String(route.params.id))
const days = ref(30)

const { data, error, refresh } = await useFetch<RepositoryDetail>(() => `/api/repositories/${id.value}`, { query: { days }, watch: [days] })
usePolling(refresh, 5000)

const byBranch = computed(() => {
  const map = new Map<string, number>()
  for (const s of data.value?.sessions ?? []) map.set(s.gitBranch || '(不明)', (map.get(s.gitBranch || '(不明)') ?? 0) + 1)
  return [...map].sort((a, b) => b[1] - a[1])
})

async function remove() {
  if (!data.value || !confirm(`「${data.value.repository.name}」を登録から外します（ディレクトリは削除されません）`)) return
  await $fetch(`/api/repositories/${id.value}`, { method: 'DELETE' })
  await navigateTo('/repositories')
}
</script>

<template>
  <div v-if="error" class="card">リポジトリを読み込めません: {{ error.statusMessage || error.message }}</div>
  <div v-else-if="data">
    <header class="page-head">
      <p class="sub"><NuxtLink to="/repositories">← リポジトリ別</NuxtLink></p>
      <h1>{{ data.repository.name }}</h1>
      <p class="sub">{{ data.repository.path }}</p>
    </header>

    <div class="toolbar">
      <select v-model="days" aria-label="期間">
        <option :value="7">7 日</option>
        <option :value="30">30 日</option>
        <option :value="90">90 日</option>
        <option :value="0">すべて</option>
      </select>
      <button class="danger" @click="remove">登録から外す</button>
    </div>

    <div class="grid grid--2">
      <div>
        <section class="card">
          <h2>このリポジトリのセッション（{{ data.sessions.length }}）</h2>
          <SessionTable :sessions="data.sessions" />
        </section>
      </div>

      <aside>
        <section class="card">
          <h2>git の状態</h2>
          <p v-if="!data.git.available" class="sub">取得できません: {{ data.git.error }}</p>
          <dl v-else class="kv">
            <dt>ブランチ</dt><dd><code>{{ data.git.branch }}</code></dd>
            <dt>未コミット</dt><dd>{{ data.git.dirtyCount }} ファイル</dd>
          </dl>
        </section>

        <section v-if="byBranch.length" class="card">
          <h2>ブランチ別のセッション数</h2>
          <div v-for="[b, n] in byBranch" :key="b" class="meter"><code>{{ b }}</code><span>{{ n }}</span></div>
        </section>

        <section v-if="data.git.worktrees.length" class="card">
          <h2>worktree（{{ data.git.worktrees.length }}）</h2>
          <div v-for="w in data.git.worktrees" :key="w.path" style="margin-bottom: 6px">
            <code>{{ w.branch || w.head }}</code>
            <div class="cell-sub">{{ w.path }}</div>
          </div>
        </section>

        <section v-if="data.git.commits.length" class="card">
          <h2>最近のコミット</h2>
          <div v-for="c in data.git.commits" :key="c.hash" style="margin-bottom: 6px">
            <NuxtLink :to="{ path: '/search', query: { q: c.hash, kind: 'commit', days: 0 } }" title="このコミットを作ったセッションを探す"><code>{{ c.hash }}</code></NuxtLink> {{ c.subject }}
            <div class="cell-sub">{{ c.author }} · {{ c.relative }}</div>
          </div>
        </section>
      </aside>
    </div>
  </div>
</template>
