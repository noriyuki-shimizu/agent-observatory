<script setup lang="ts">
import type { ConfigDiffRow, RepoConfigReport } from '~~/shared/types'

const { data, error } = useFetch<RepoConfigReport>('/api/repo-config', { server: false, lazy: true })

const kindLabel: Record<ConfigDiffRow['kind'], string> = {
  skills: 'スキル',
  commands: 'コマンド',
  agents: 'エージェント',
  mcpServers: 'MCP サーバー',
  allowRules: '許可ルール',
  hooks: 'フック',
}
// リポジトリでの絞り込み（そのリポジトリが持っているものだけ）
const repoFilter = ref('all')
const filtered = computed(() => (data.value?.diffs ?? []).filter((d) => repoFilter.value === 'all' || d.has.includes(repoFilter.value)))
const mainDiffs = computed(() => filtered.value.filter((d) => d.kind !== 'allowRules'))
const ruleDiffs = computed(() => filtered.value.filter((d) => d.kind === 'allowRules'))
const count = (n: number) => (n ? String(n) : '-')
</script>

<template>
  <div>
    <header class="page-head">
      <h1>設定の比較</h1>
      <p class="sub">
        登録したリポジトリの <code>CLAUDE.md</code>・<code>.claude</code>・<code>.mcp.json</code> を読み、定義の名前だけを並べます（本文・環境変数は読みません）。
        一部のリポジトリにしかない設定は、ほかにも広げるか、揃えるかの判断材料になります。
      </p>
    </header>

    <p v-if="!data && !error" class="empty">読み込んでいます…</p>
    <p v-else-if="error" class="error">読み込めません: {{ error.statusMessage || error.message }}</p>
    <div v-else-if="data">
      <p v-if="!data.repositories.length" class="empty">リポジトリが登録されていません。「リポジトリ別」から追加してください。</p>
      <template v-else>
        <section class="card">
          <h2>リポジトリごとの設定</h2>
          <table class="table">
            <thead>
              <tr><th>リポジトリ</th><th class="num">CLAUDE.md</th><th class="num">スキル</th><th class="num">コマンド</th><th class="num">エージェント</th><th class="num">MCP</th><th class="num">許可ルール</th><th class="num">フック</th></tr>
            </thead>
            <tbody>
              <tr v-for="r in data.repositories" :key="r.id">
                <td><NuxtLink :to="`/repositories/${r.id}`" class="cell-title">{{ r.name }}</NuxtLink><div class="cell-sub">{{ r.path }}</div></td>
                <td class="num">{{ r.claudeMd.exists ? `${r.claudeMd.lines} 行` : 'なし' }}</td>
                <td class="num">{{ count(r.skills.length) }}</td>
                <td class="num">{{ count(r.commands.length) }}</td>
                <td class="num">{{ count(r.agents.length) }}</td>
                <td class="num">{{ count(r.mcpServers.length) }}</td>
                <td class="num">{{ count(r.allowRules.length) }}</td>
                <td class="num">{{ count(r.hooks.length) }}</td>
              </tr>
            </tbody>
          </table>
        </section>

        <section class="card">
          <h2>一部のリポジトリにしかない設定</h2>
          <p v-if="data.repositories.length < 2" class="empty">比較するにはリポジトリが 2 つ以上必要です。</p>
          <p v-else-if="!data.diffs.length" class="empty">ずれはありません。</p>
          <template v-else>
            <div class="toolbar">
              <select v-model="repoFilter" aria-label="リポジトリ">
                <option value="all">リポジトリ: すべて</option>
                <option v-for="r in data.repositories" :key="r.id" :value="r.id">{{ r.name }}</option>
              </select>
            </div>
            <p class="sub" role="status">{{ filtered.length }} / {{ data.diffs.length }} 件（許可ルールを含む）</p>
            <p v-if="!mainDiffs.length" class="empty">条件に合うスキル・コマンド・エージェント・MCP・フックはありません。</p>
            <table v-else class="table">
              <thead><tr><th>種類</th><th>名前</th><th>役割</th><th>持っているリポジトリ</th></tr></thead>
              <tbody>
                <tr v-for="d in mainDiffs" :key="`${d.kind}:${d.name}`">
                  <td class="nowrap">{{ kindLabel[d.kind] }}</td>
                  <td class="cell-title nowrap">{{ d.name }}</td>
                  <td class="cell-sub">{{ d.description || '説明なし' }}</td>
                  <td><span v-for="id in d.has" :key="id" class="chip chip--accent">{{ data.repositories.find((r) => r.id === id)?.name }}</span></td>
                </tr>
              </tbody>
            </table>
            <details v-if="ruleDiffs.length" class="rules">
              <summary>許可ルールの差（{{ ruleDiffs.length }} 件）</summary>
              <table class="table">
                <tbody>
                  <tr v-for="d in ruleDiffs" :key="d.name">
                    <td class="cell-title">{{ d.name }}</td>
                    <td><span v-for="id in d.has" :key="id" class="chip chip--accent">{{ data.repositories.find((r) => r.id === id)?.name }}</span></td>
                  </tr>
                </tbody>
              </table>
            </details>
          </template>
        </section>

        <section class="card">
          <h2>ユーザー共通（~/.claude）</h2>
          <dl class="kv">
            <dt>スキル</dt><dd>{{ data.user.skills.length ? data.user.skills.join('、') : 'なし' }}</dd>
            <dt>コマンド</dt><dd>{{ data.user.commands.length ? data.user.commands.join('、') : 'なし' }}</dd>
            <dt>エージェント</dt><dd>{{ data.user.agents.length ? data.user.agents.join('、') : 'なし' }}</dd>
            <dt>許可ルール</dt><dd>{{ data.user.allowRules.length }} 件</dd>
          </dl>
        </section>
      </template>
    </div>
  </div>
</template>
