<script setup lang="ts">
import type { FailureCause, PermissionReport } from '~~/shared/types'
import { periodQuery } from '~~/shared/utils/period'

const period = ref(lastDays(30))
const query = computed(() => periodQuery(period.value))
const hideAllowed = ref(true)
const { data, error } = useFetch<PermissionReport>('/api/permissions', { query, server: false, lazy: true })

const candidates = computed(() => (data.value?.bashPrefixes ?? []).filter((b) => !hideAllowed.value || !b.allowed))
// 拒否・エラーになった呼び出しの絞り込み
const UNREGISTERED = '__unregistered__'
const causeLabel: Record<FailureCause, string> = { user: 'ユーザーが拒否', preapproved: '事前に拒否', hook: 'フックでブロック', error: 'エラー' }
const causeClass: Record<FailureCause, string> = { user: 'chip--warn', preapproved: 'chip--warn', hook: 'chip--warn', error: 'chip--err' }
const failRepo = ref('all')
const failCause = ref<'all' | FailureCause>('all')
const failTool = ref('all')
const failQuery = ref('')
const failLimit = ref(100)
const failTools = computed(() => [...new Set((data.value?.failed ?? []).map((f) => f.tool))].sort())
const repoName = (id: string | null) => (id ? (data.value?.repositories.find((r) => r.id === id)?.name ?? id) : '未登録のディレクトリ')
const failed = computed(() => {
  const q = failQuery.value.trim().toLowerCase()
  return (data.value?.failed ?? []).filter(
    (f) =>
      (failRepo.value === 'all' || (failRepo.value === UNREGISTERED ? f.repositoryId === null : f.repositoryId === failRepo.value)) &&
      (failCause.value === 'all' || f.cause === failCause.value) &&
      (failTool.value === 'all' || f.tool === failTool.value) &&
      (!q || f.summary.toLowerCase().includes(q) || f.message.toLowerCase().includes(q)),
  )
})
const causeCounts = computed(() => {
  const c: Record<FailureCause, number> = { user: 0, preapproved: 0, hook: 0, error: 0 }
  for (const f of failed.value) c[f.cause]++
  return c
})
watch([failRepo, failCause, failTool, failQuery], () => (failLimit.value = 100))
const toolMax = computed(() => Math.max(1, ...(data.value?.toolCounts ?? []).map((t) => t.count)))
</script>

<template>
  <div>
    <header class="page-head">
      <h1>権限の分析</h1>
      <p class="sub">
        Claude Code の記録が対象です。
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
        <p class="sub">「許可済み」の判定は、ユーザー設定の許可ルールだけを見ます。プロジェクトごとの許可ルール（.claude/settings*.json）は読んでいないため、そちらで許可済みのものも「未許可」と出ることがあります。</p>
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
        <h2>拒否・エラーになった呼び出し</h2>
        <p class="sub">
          ユーザーが承認ダイアログで断ったもの、確認なしに事前に拒否されたもの（許可されていない実行環境や拒否ルール）、フックがブロックしたもの、実行したがエラーになったものを、原因ごとに分けて出します。
          拒否の回数は {{ data.deniedTotal }} 回です。
        </p>
        <p v-if="data.failedTruncated" class="chip chip--warn">記録の上限（1 セッション 200 件・全体 5000 件）を超えたため、古いものの一部は含まれていません</p>
        <div class="toolbar">
          <select v-model="failRepo" aria-label="リポジトリ">
            <option value="all">リポジトリ: すべて</option>
            <option v-for="r in data.repositories" :key="r.id" :value="r.id">{{ r.name }}</option>
            <option :value="UNREGISTERED">未登録のディレクトリ</option>
          </select>
          <select v-model="failCause" aria-label="原因">
            <option value="all">原因: すべて</option>
            <option v-for="(label, key) in causeLabel" :key="key" :value="key">{{ label }}</option>
          </select>
          <select v-model="failTool" aria-label="ツール">
            <option value="all">ツール: すべて</option>
            <option v-for="t in failTools" :key="t" :value="t">{{ toolLabel(t) }}</option>
          </select>
          <input v-model="failQuery" type="search" aria-label="内容を検索" placeholder="内容・エラーを検索" />
        </div>
        <p class="sub" role="status">
          {{ failed.length }} / {{ data.failed.length }} 件（{{ Object.entries(causeLabel).map(([k, l]) => `${l} ${causeCounts[k as FailureCause]}`).join('・') }}）
        </p>
        <p v-if="failed.length === 0" class="sub">該当なし</p>
        <div v-for="(d, i) in failed.slice(0, failLimit)" :key="i" class="hit">
          <span class="chip" :class="causeClass[d.cause]">{{ causeLabel[d.cause] }}</span><span class="chip">{{ d.tool }}</span><span class="hit__text">{{ d.summary }}</span>
          <div class="cell-sub">{{ d.message }}</div>
          <div class="cell-sub">
            <NuxtLink :to="`/sessions/${d.sessionId}`">{{ d.sessionTitle }}</NuxtLink> · {{ repoName(d.repositoryId) }} · {{ formatDateTime(d.ts) }}
          </div>
        </div>
        <p v-if="failed.length > failLimit" class="actions"><button type="button" @click="failLimit += 100">さらに 100 件を表示（残り {{ failed.length - failLimit }} 件）</button></p>
      </section>

      <section class="card">
        <h2>拒否ルール（permissions.deny）</h2>
        <p class="sub">元から実行を禁止している設定です。ユーザー共通（~/.claude）と、登録リポジトリの .claude/settings*.json を読みます（設定は書き換えません）。</p>
        <div v-for="set in data.denyRules" :key="set.name" class="hit">
          <span class="chip" :class="set.scope === 'user' ? 'chip--accent' : ''">{{ set.name }}</span>
          <span class="cell-sub">{{ set.rules.length }} 件</span>
          <div v-for="r in set.rules" :key="r" class="cell-sub"><code>{{ r }}</code></div>
          <div v-if="!set.rules.length" class="cell-sub">拒否ルールはありません</div>
        </div>
      </section>

      <section class="card">
        <h2>事前に拒否された Bash コマンド（許可ルールの候補）</h2>
        <p class="sub">確認なしに拒否された Bash コマンドの先頭部分です。拒否が意図したものか、許可してよいかを、中身を見て判断してください。</p>
        <p v-if="data.preapprovedBash.length === 0" class="sub">該当なし</p>
        <table v-else class="table">
          <thead><tr><th>コマンド</th><th class="num">回数</th><th class="num">セッション</th><th>状態</th><th>許可ルール</th></tr></thead>
          <tbody>
            <tr v-for="b in data.preapprovedBash" :key="b.prefix">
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
