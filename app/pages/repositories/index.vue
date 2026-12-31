<script setup lang="ts">
import type { Overview } from '~~/shared/types'

const { data, refresh } = await useFetch<Overview['repositories']>('/api/repositories')
usePolling(refresh, 10000)

const path = ref('')
const name = ref('')
const message = ref('')
const submitting = ref(false)
const removing = ref('')

/** 登録を外すだけで、ディレクトリや履歴は消さない */
async function remove(id: string, repoName: string) {
  if (!confirm(`「${repoName}」を登録から外します（ディレクトリは削除されません）`)) return
  message.value = ''
  removing.value = id
  try {
    await $fetch(`/api/repositories/${id}`, { method: 'DELETE' })
    await refresh()
  } catch (e: any) {
    message.value = e?.data?.statusMessage ?? '登録を外せませんでした'
  } finally {
    removing.value = ''
  }
}

async function add() {
  message.value = ''
  submitting.value = true
  try {
    await $fetch('/api/repositories', { method: 'POST', body: { path: path.value, name: name.value || undefined } })
    path.value = ''
    name.value = ''
    await refresh()
  } catch (e: any) {
    message.value = e?.data?.statusMessage ?? '追加できませんでした'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <div>
    <header class="page-head">
      <h1>リポジトリ別の作業</h1>
      <p class="sub">登録したディレクトリ（worktree を含む配下）で動いたセッションをまとめて見られます</p>
    </header>

    <form class="card toolbar" @submit.prevent="add">
      <input v-model="path" required style="flex: 2; min-width: 320px" placeholder="/Users/you/workspace/my-repo または ~/workspace/my-repo" aria-label="リポジトリのパス" />
      <input v-model="name" placeholder="表示名（省略可）" aria-label="表示名" />
      <button class="primary" type="submit" :disabled="submitting">追加</button>
    </form>
    <p v-if="message" class="error" role="alert">{{ message }}</p>

    <section class="card">
      <p v-if="!data || data.length === 0" class="empty">まだ登録がありません。上のフォームからパスを追加してください</p>
      <table v-else class="table">
        <thead><tr><th>リポジトリ</th><th class="num">セッション（30 日）</th><th class="num">実行中</th><th>最終更新</th><th><span class="sr-only">操作</span></th></tr></thead>
        <tbody>
          <tr v-for="r in data" :key="r.repository.id">
            <td><NuxtLink class="cell-title" :to="`/repositories/${r.repository.id}`">{{ r.repository.name }}</NuxtLink><div class="cell-sub">{{ r.repository.path }}</div><ServiceBadge v-for="source in r.sources" :key="source" :source="source" /></td>
            <td class="num">{{ r.sessions }}</td>
            <td class="num">{{ r.running }}</td>
            <td>{{ r.lastActivityAt ? relativeTime(r.lastActivityAt) : '-' }}</td>
            <td class="nowrap">
              <button type="button" class="danger" :disabled="removing === r.repository.id" :aria-label="`${r.repository.name} を登録から外す`" @click="remove(r.repository.id, r.repository.name)">登録から外す</button>
            </td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>
