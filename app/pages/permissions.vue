<script setup lang="ts">
import type { PermissionReport } from '~~/shared/types'
import { periodQuery } from '~~/shared/utils/period'

const period = ref(lastDays(30))
const query = computed(() => periodQuery(period.value))
const hideAllowed = ref(true)
const { data, error } = useFetch<PermissionReport>('/api/permissions', { query, server: false, lazy: true })

const candidates = computed(() => (data.value?.bashPrefixes ?? []).filter((b) => !hideAllowed.value || !b.allowed))
const toolMax = computed(() => Math.max(1, ...(data.value?.toolCounts ?? []).map((t) => t.count)))
</script>

<template>
  <div>
    <header class="page-head">
      <h1>権限の分析</h1>
      <p class="sub">
        承認ダイアログの記録そのものはログに残らないため、「実行された Bash コマンド」の頻度と、「拒否された呼び出し」から、許可リストの候補を探します。
        ここに出るのは候補です。入れるかどうかは、コマンドの中身を見て判断してください（設定は書き換えません）。
      </p>
    </header>
    <div class="toolbar">
      <PeriodPicker v-model="period" :presets="[PERIOD_7D, PERIOD_30D, PERIOD_90D]" />
      <label><input v-model="hideAllowed" type="checkbox" style="min-width: 0" /> 許可済みを隠す</label>
    </div>

    <p v-if="!data && !error" class="empty">索引を読み込んでいます…（初回は数十秒かかることがあります）</p>
    <p v-else-if="error" class="error">読み込めません: {{ error.statusMessage || error.message }}</p>
    <div v-else-if="data">
      <p v-if="!data.settingsReadable" class="chip chip--warn">~/.claude/settings.json を読めないため、「許可済み」の判定はできません</p>

      <section class="card">
        <h2>Bash コマンドの頻度（{{ data.sessions }} セッション）</h2>
        <p class="sub">プロジェクトごとの設定（.claude/settings*.json）は読んでいないため、そちらで許可済みのものも「未許可」と出ることがあります。</p>
        <table class="table">
          <thead><tr><th>コマンド</th><th class="num">回数</th><th class="num">セッション</th><th>状態</th><th>許可ルール</th></tr></thead>
          <tbody>
            <tr v-for="b in candidates" :key="b.prefix">
              <td><code>{{ b.prefix }}</code></td>
              <td class="num">{{ b.count }}</td>
              <td class="num">{{ b.sessions }}</td>
              <td>
                <span v-if="b.allowed" class="chip chip--ok">許可済み</span>
                <span v-else-if="b.risky" class="chip chip--warn" title="破壊的・外部への送信になり得ます。内容を確認してから">要確認</span>
                <span v-else class="chip chip--accent">候補</span>
              </td>
              <td><CopyButton v-if="!b.allowed" :text="`Bash(${b.prefix}:*)`" :label="`Bash(${b.prefix}:*)`" /></td>
            </tr>
          </tbody>
        </table>
        <p v-if="candidates.length === 0" class="sub">該当なし</p>
      </section>

      <section class="card">
        <h2>拒否された呼び出し（{{ data.deniedTotal }} 回）</h2>
        <p v-if="data.denied.length === 0" class="sub">記録はありません</p>
        <div v-for="(d, i) in data.denied" :key="i" class="hit">
          <span class="chip">{{ d.tool }}</span><span class="hit__text">{{ d.summary }}</span>
          <div class="cell-sub">
            <NuxtLink :to="`/sessions/${d.sessionId}`">{{ d.sessionTitle }}</NuxtLink> · {{ formatDateTime(d.ts) }}
          </div>
        </div>
      </section>

      <section class="card">
        <h2>ツール別の呼び出し回数</h2>
        <div v-for="t in data.toolCounts.slice(0, 15)" :key="t.name" class="meter">
          <span>{{ toolLabel(t.name) }}</span><span>{{ t.count }}</span>
          <div class="meter__bar"><div class="meter__fill" :style="{ width: `${(t.count / toolMax) * 100}%` }" /></div>
        </div>
      </section>

      <section class="card">
        <h2>現在の許可ルール（~/.claude/settings.json・{{ data.allowRules.length }}）</h2>
        <p v-if="data.allowRules.length === 0" class="sub">なし</p>
        <div v-for="r in data.allowRules" :key="r" class="cell-sub"><code>{{ r }}</code></div>
      </section>
    </div>
  </div>
</template>
