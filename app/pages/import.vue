<script setup lang="ts">
import { SOURCE_LABEL } from '~~/shared/utils/source'

const { data: status, refresh } = await useFetch('/api/import/status')
const busy = ref(false)
const message = ref('')
const failed = ref(false)

async function importFiles(event: Event) {
  const input = event.target as HTMLInputElement
  const files = [...(input.files ?? [])]
  if (files.length === 0) return
  busy.value = true
  failed.value = false
  message.value = ''
  try {
    let imported = 0
    let skipped = 0
    for (const file of files) {
      const result = await $fetch<{ imported: number; skipped: number }>('/api/import/chatgpt', { method: 'POST', headers: { 'x-observatory-import': '1', 'content-type': 'application/json' }, body: file })
      imported += result.imported
      skipped += result.skipped
    }
    message.value = `${imported} 件の会話を取り込みました${skipped ? `（${skipped} 件は読めないため飛ばしました）` : ''}`
    await refresh()
  } catch (error) {
    failed.value = true
    message.value = (error as { data?: { message?: string } }).data?.message ?? '取り込めませんでした'
  } finally {
    busy.value = false
    input.value = ''
  }
}
</script>

<template>
  <div>
    <header class="page-head">
      <h1>サービスの接続</h1>
      <p class="sub">Claude のほかに読み込める記録です。Codex・Gemini CLI・Antigravity CLI は、この PC の記録を自動で読みます。ChatGPT は、エクスポートしたファイルを取り込みます。どれも外部へは送りません。</p>
    </header>

    <section class="card">
      <h2>読み込めている記録</h2>
      <table class="table">
        <thead>
          <tr><th>サービス</th><th>件数</th><th>読んでいる場所</th></tr>
        </thead>
        <tbody>
          <tr v-for="s in status ?? []" :key="s.source">
            <td class="nowrap">{{ SOURCE_LABEL[s.source] }}</td>
            <td>{{ s.count }}</td>
            <td><code>{{ s.path }}</code></td>
          </tr>
        </tbody>
      </table>
    </section>

    <section class="card">
      <h2>ChatGPT の会話を取り込む</h2>
      <ol>
        <li>ChatGPT の「設定」→「データコントロール」→「データをエクスポートする」を実行する</li>
        <li>メールで届く ZIP を展開する</li>
        <li>下のボタンで <code>conversations.json</code>（分割されている場合は <code>conversations-000.json</code> などすべて）を選ぶ</li>
      </ol>
      <p><label>会話のファイル <input type="file" accept=".json,application/json" multiple :disabled="busy" @change="importFiles" /></label></p>
      <p v-if="busy" role="status">取り込んでいます…</p>
      <p v-else-if="message" :class="failed ? 'error' : 'sub'" role="status">{{ message }}</p>
      <p class="sub">取り込んだ会話は、このアプリの保存先（上の ChatGPT の場所）に会話ごとのファイルで置きます。消すときは、そのフォルダを削除してください。ChatGPT の Business・Enterprise は、自分ではエクスポートできません。</p>
    </section>

    <section class="card">
      <h2>Gemini を使っている場合</h2>
      <table class="table">
        <thead>
          <tr><th>使い方</th><th>対応</th><th>説明</th></tr>
        </thead>
        <tbody>
          <tr>
            <td class="nowrap">Antigravity CLI（<code>agy</code>）</td>
            <td class="nowrap">自動で読みます</td>
            <td>この PC の記録を読みます。ツールの実行（ファイルの読み取りやコマンド）は、まだ表示できません。</td>
          </tr>
          <tr>
            <td class="nowrap">Gemini CLI（<code>gemini</code>）</td>
            <td class="nowrap">自動で読みます</td>
            <td>2026 年 6 月から、個人の Google アカウントでは使えません（後継は Antigravity CLI）。残っている過去の記録は読みます。</td>
          </tr>
          <tr>
            <td class="nowrap">Web 版・Mac アプリ</td>
            <td class="nowrap">未対応です</td>
            <td>会話の履歴は Google アカウントに保存されます。Google Takeout の書き出しを取り込む機能は、まだありません。</td>
          </tr>
        </tbody>
      </table>
    </section>
  </div>
</template>
