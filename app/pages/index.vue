<script setup lang="ts">
import type { Overview } from '~~/shared/types'

const { data, refresh } = await useFetch<Overview>('/api/overview')
usePolling(refresh, 5000)

const maxDaily = computed(() => Math.max(1, ...(data.value?.daily.map((d) => d.count) ?? [1])))
</script>

<template>
  <div v-if="data">
    <header class="page-head">
      <h1>全体の作業状況</h1>
      <p class="sub">このマシンの AI との作業（直近 30 日）· 5 秒ごとに自動更新 · 最終取得 {{ formatDateTime(data.generatedAt) }}</p>
    </header>

    <div class="grid grid--stats">
      <div class="card"><div class="stat__value">{{ data.totals.running }}</div><div class="stat__label">実行中のセッション</div></div>
      <div class="card"><div class="stat__value">{{ data.totals.today }}</div><div class="stat__label">今日動いたセッション</div></div>
      <div class="card"><div class="stat__value">{{ data.totals.sessions }}</div><div class="stat__label">直近 30 日のセッション</div></div>
      <div class="card"><div class="stat__value">{{ data.totals.scheduledTasks }}</div><div class="stat__label"><NuxtLink to="/scheduled">スケジュールタスク</NuxtLink></div></div>
      <div class="card"><div class="stat__value">{{ data.totals.repositories }}</div><div class="stat__label"><NuxtLink to="/repositories">登録リポジトリ</NuxtLink></div></div>
    </div>

    <section class="card">
      <h2>サービスごとのセッション数（直近 30 日）</h2>
      <p v-if="data.services.length === 0" class="empty">該当するセッションはありません</p>
      <ul v-else class="services">
        <li v-for="s in data.services" :key="s.source"><ServiceBadge :source="s.source" /><strong>{{ s.sessions }}</strong> 件</li>
      </ul>
    </section>

    <section class="card">
      <h2>実行中（直近 90 秒以内に更新）</h2>
      <SessionTable :sessions="data.running" show-project />
    </section>

    <section class="card">
      <h2>日別のセッション数（最終更新日ベース・14 日間）</h2>
      <div class="bars">
        <div v-for="d in data.daily" :key="d.date" class="bar" :title="`${d.date}: ${d.count}`">
          <span>{{ d.count }}</span>
          <div class="bar__fill" :style="{ height: `${(d.count / maxDaily) * 70}px` }" />
          <span>{{ d.date.slice(5) }}</span>
        </div>
      </div>
    </section>

    <section class="card">
      <h2>登録リポジトリ別</h2>
      <p v-if="data.repositories.length === 0" class="empty">
        まだ登録がありません。<NuxtLink to="/repositories">リポジトリ別</NuxtLink>から追加できます
      </p>
      <table v-else class="table">
        <thead><tr><th>リポジトリ</th><th class="num">セッション</th><th class="num">実行中</th><th>最終更新</th></tr></thead>
        <tbody>
          <tr v-for="r in data.repositories" :key="r.repository.id">
            <td><NuxtLink :to="`/repositories/${r.repository.id}`">{{ r.repository.name }}</NuxtLink><div class="cell-sub">{{ r.repository.path }}</div><ServiceBadge v-for="source in r.sources" :key="source" :source="source" /></td>
            <td class="num">{{ r.sessions }}</td>
            <td class="num">{{ r.running }}</td>
            <td>{{ r.lastActivityAt ? relativeTime(r.lastActivityAt) : '-' }}</td>
          </tr>
        </tbody>
      </table>
    </section>

    <section class="card">
      <h2>最近のセッション</h2>
      <SessionTable :sessions="data.recent" show-project />
    </section>
  </div>
</template>
