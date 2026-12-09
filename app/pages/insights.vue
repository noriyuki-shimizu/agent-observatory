<script setup lang="ts">
import type { InsightsReport } from '~~/shared/types'
import { periodQuery } from '~~/shared/utils/period'

const period = ref(lastDays(30))
const query = computed(() => periodQuery(period.value))
const { data, error } = useFetch<InsightsReport>('/api/insights', { query, server: false, lazy: true })
const copied = ref('')

async function copy(text: string) {
  await navigator.clipboard.writeText(text)
  copied.value = text
  setTimeout(() => (copied.value = ''), 1500)
}
const errorRate = (calls: number, errors: number) => (calls ? `${Math.round((errors / calls) * 100)}%` : '-')
</script>

<template>
  <div>
    <header class="page-head">
      <h1>利用の改善</h1>
      <p class="sub">
        自分のセッションの記録から、スキルやスケジュールにできそうな依頼・使われていないスキル・つまずきやすい場所・MCP の使われ方を出します。
        すべてこのマシンの Code のセッションだけが対象で、ほかの人の履歴は見ません。
      </p>
    </header>
    <div class="toolbar">
      <PeriodPicker v-model="period" :presets="[PERIOD_7D, PERIOD_30D, PERIOD_90D]" />
    </div>

    <p v-if="!data && !error" class="empty">索引を読み込んでいます…（初回は数十秒かかることがあります）</p>
    <p v-else-if="error" class="error">読み込めません: {{ error.statusMessage || error.message }}</p>
    <div v-else-if="data">
      <div class="grid grid--stats">
        <div class="card"><div class="stat__value">{{ data.sessions - data.scheduledSessions }}</div><div class="stat__label">対話のセッション</div></div>
        <div class="card"><div class="stat__value">{{ data.repeatedPrompts.length }}</div><div class="stat__label">繰り返している依頼</div></div>
        <div class="card"><div class="stat__value">{{ data.unusedSkills.length }}</div><div class="stat__label">使われなかったスキル・コマンド</div></div>
        <div class="card"><div class="stat__value">{{ data.failures.length }}</div><div class="stat__label">エラーが出た場所</div></div>
      </div>

      <section class="card">
        <h2>繰り返している依頼（スキル・スケジュールの候補）</h2>
        <p class="sub">書き出しが似た依頼を、日付・番号・URL・パスを無視して同じものとして数えます（3 回以上、スケジュール実行は除く）。判定は目安です。</p>
        <p v-if="!data.repeatedPrompts.length" class="empty">繰り返している依頼は見つかりませんでした。</p>
        <table v-else class="table">
          <thead><tr><th>依頼の例</th><th class="num">回数</th><th class="num">日数</th><th>候補</th><th /></tr></thead>
          <tbody>
            <tr v-for="r in data.repeatedPrompts" :key="r.sample">
              <td>
                <div class="cell-title">{{ r.sample }}</div>
                <div v-for="e in r.examples.slice(1)" :key="e" class="cell-sub">{{ e }}</div>
              </td>
              <td class="num">{{ r.count }}</td>
              <td class="num">{{ r.days }}</td>
              <td>
                <span class="chip" :class="r.suggestion === 'schedule' ? 'chip--accent' : 'chip--ok'">{{ r.suggestion === 'schedule' ? 'スケジュール化' : 'スキル化' }}</span>
                <div class="cell-sub">{{ r.suggestion === 'schedule' ? '決まった時間帯に繰り返している' : '時間は決まっていない' }}</div>
              </td>
              <td class="nowrap"><button type="button" class="nowrap" @click="copy(r.sample)">{{ copied === r.sample ? 'コピーしました' : '依頼をコピー' }}</button></td>
            </tr>
          </tbody>
        </table>
      </section>

      <section class="card">
        <h2>スキル・スラッシュコマンドの利用</h2>
        <p v-if="!data.skills.length" class="empty">期間内にスキルやコマンドは使われていません。</p>
        <table v-else class="table">
          <thead><tr><th>名前</th><th>種類</th><th class="num">回数</th><th class="num">セッション</th><th>定義</th></tr></thead>
          <tbody>
            <tr v-for="s in data.skills" :key="`${s.kind}:${s.name}`">
              <td class="cell-title">{{ s.name }}</td>
              <td>{{ s.kind === 'skill' ? 'スキル' : 'コマンド' }}</td>
              <td class="num">{{ s.count }}</td>
              <td class="num">{{ s.sessions }}</td>
              <td><span class="chip" :class="s.found ? 'chip--ok' : ''">{{ s.found ? 'あり' : 'このマシンに見つからない（プラグイン由来など）' }}</span></td>
            </tr>
          </tbody>
        </table>
        <h2 class="subhead">期間内に一度も使われなかったもの</h2>
        <p class="sub">ユーザー共通（~/.claude）と登録リポジトリの定義が対象です。プラグインが持つスキルは含みません。</p>
        <p v-if="!data.unusedSkills.length" class="empty">ありません。</p>
        <p v-else><span v-for="n in data.unusedSkills" :key="n" class="chip">{{ n }}</span></p>
      </section>

      <section class="card">
        <h2>エラーが多い場所</h2>
        <p class="sub">ツールの実行がエラーや拒否になった回数です（Bash はコマンドの先頭ごと）。許可ルールや CLAUDE.md を直す手がかりになります。</p>
        <p v-if="!data.failures.length" class="empty">エラーはありません。</p>
        <table v-else class="table">
          <thead><tr><th>場所</th><th>種類</th><th class="num">回数</th><th class="num">セッション</th><th>エラーの例</th></tr></thead>
          <tbody>
            <tr v-for="f in data.failures" :key="`${f.key}:${f.denied}`">
              <td class="cell-title">{{ f.key }}</td>
              <td><span class="chip" :class="f.denied ? 'chip--warn' : 'chip--err'">{{ f.denied ? '拒否' : 'エラー' }}</span></td>
              <td class="num">{{ f.count }}</td>
              <td class="num">{{ f.sessions }}</td>
              <td class="cell-sub">{{ f.sample }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section class="card">
        <h2>MCP サーバーの利用</h2>
        <p v-if="!data.mcp.length" class="empty">期間内に MCP は使われていません。</p>
        <table v-else class="table">
          <thead><tr><th>サーバー</th><th class="num">呼び出し</th><th class="num">エラー</th><th class="num">エラー率</th><th class="num">セッション</th></tr></thead>
          <tbody>
            <tr v-for="m in data.mcp" :key="m.server">
              <td class="cell-title">{{ m.server }}</td>
              <td class="num">{{ m.calls }}</td>
              <td class="num">{{ m.errors }}</td>
              <td class="num">{{ errorRate(m.calls, m.errors) }}</td>
              <td class="num">{{ m.sessions }}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </div>
  </div>
</template>
