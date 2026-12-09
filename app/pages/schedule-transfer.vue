<script setup lang="ts">
import type { ScheduleSource, ScheduledOverview, TransferPreview } from '~~/shared/types'

const { data } = await useFetch<ScheduledOverview>('/api/scheduled')
const SOURCE_LABEL: Record<ScheduleSource, string> = { code: 'Code', chat: 'Chat（Cowork）' }
const groups = computed(() =>
  (['code', 'chat'] as const).map((source) => ({ source, label: SOURCE_LABEL[source], tasks: (data.value?.tasks ?? []).filter((t) => t.source === source) })).filter((g) => g.tasks.length),
)
const allKeys = computed(() => groups.value.flatMap((g) => g.tasks.map((t) => `${g.source}:${t.id}`)))

// ---- 書き出し ----
const selected = ref<string[] | null>(null)
const keys = computed(() => selected.value ?? allKeys.value)
const exportHref = computed(() => `/api/schedule-transfer/export?ids=${encodeURIComponent(keys.value.join(','))}`)
const toggle = (key: string, on: boolean) => {
  const set = new Set(keys.value)
  if (on) set.add(key)
  else set.delete(key)
  selected.value = [...set]
}

// ---- 取り込み（確認だけ。ここでは何も書き込まない） ----
const preview = ref<TransferPreview | null>(null)
const importError = ref('')
const loading = ref(false)

async function onFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  preview.value = null
  importError.value = ''
  if (!file) return
  loading.value = true
  try {
    preview.value = await $fetch<TransferPreview>('/api/schedule-transfer/preview', { method: 'POST', body: JSON.parse(await file.text()) })
  } catch (e: any) {
    importError.value = e?.data?.statusMessage || (e instanceof SyntaxError ? 'JSON として読み込めません' : e?.message || '読み込めません')
  } finally {
    loading.value = false
  }
}

const allPrompts = (target: ScheduleSource) => (preview.value?.tasks ?? []).map((t) => t.registerPrompts[target]).join('\n\n---\n\n')
const otherSource = (s: ScheduleSource): ScheduleSource => (s === 'code' ? 'chat' : 'code')
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-')
</script>

<template>
  <div>
    <header class="page-head">
      <h1>スケジュールの引き継ぎ</h1>
      <p class="sub">
        Code と Chat（Cowork）のスケジュールタスクを 1 つのファイルに書き出し、別の人（別のマシン）が取り込めます。
        取り込みは、このアプリで内容を確認したあと、Claude に貼る指示から Claude の登録ツールで行います（アプリの登録ファイルを直接書き換えないため）。
      </p>
    </header>

    <section class="card">
      <h2>引き継ぎの手順</h2>
      <h3>渡す人</h3>
      <ol class="steps">
        <li>下の「書き出す」で、渡すタスクを選び、「◯ 件を書き出す」を押す（JSON ファイルが保存されます）。</li>
        <li>ファイルを相手に渡す。中のプロンプトに、渡してはいけない情報が入っていないかを先に読んで確かめる。</li>
      </ol>
      <h3>受け取る人</h3>
      <ol class="steps">
        <li>このページの「取り込む」で、受け取ったファイルを選ぶ。</li>
        <li>各タスクの「実行されるプロンプトを読む」で内容を確認する。登録すると定期的に自動で実行されるので、読まずに登録しないでください。</li>
        <li>
          登録先のセッションを開く。<strong>貼ったセッションの種類で、Code のタスクか Chat のタスクかが決まります</strong>。
          <ul>
            <li>Code のタスク: タスクの作業対象のリポジトリ（「元の作業ディレクトリ」）を開いた Claude Code のセッション</li>
            <li>Chat のタスク: Claude デスクトップアプリの Chat（Cowork）の新しい会話</li>
          </ul>
        </li>
        <li>「Code に登録する指示をコピー」か「Chat（Cowork）に登録する指示をコピー」を押し、開いたセッションに貼って送信する（元と同じ種類で登録するのが基本です）。</li>
        <li>Claude が登録ツール（<code>create_scheduled_task</code>）を呼ぶ。承認を求められたら、taskId・cron・プロンプトが画面の内容と同じか確認して許可する。</li>
        <li>Claude から返る「taskId・cron・次回の実行予定」を確認し、<NuxtLink to="/scheduled">スケジュール・ジョブ</NuxtLink>の画面にタスクが出ていることを見る。</li>
      </ol>
      <p class="sub">
        うまくいかないとき: 「同じ id がある」と出たら、Claude が提案する別の id で登録します。「[REDACTED]」の伏せ字があるタスクは、Claude が値を確認してきます。
        許可の承認は引き継がれないため、最初の実行で改めて承認が必要です。元が無効だったタスクは、登録後に無効へ戻されます。
      </p>
    </section>

    <section class="card">
      <h2>書き出す</h2>
      <p class="sub">
        ホームディレクトリは <code>~</code> に置き換え、シークレットらしき文字列は伏せます（完全な検出ではないので、渡す前にプロンプトを読んでください）。
        許可の承認（approvedPermissions）は含めません。取り込んだ人は、初回の実行で改めて承認します。
      </p>
      <p v-if="!groups.length" class="empty">スケジュールタスクがありません。</p>
      <div v-for="g in groups" :key="g.source">
        <h3>{{ g.label }}</h3>
        <ul class="plain-list">
          <li v-for="t in g.tasks" :key="t.id">
            <label>
              <input type="checkbox" :checked="keys.includes(`${g.source}:${t.id}`)" @change="toggle(`${g.source}:${t.id}`, ($event.target as HTMLInputElement).checked)" />
              {{ t.displayName }}
              <span class="cell-sub">{{ t.schedule?.cron ?? '手動実行のみ' }}{{ t.schedule?.enabled ? '' : '（無効）' }}</span>
            </label>
          </li>
        </ul>
      </div>
      <p class="actions">
        <a v-if="keys.length" :href="exportHref" class="nowrap" download>{{ keys.length }} 件を書き出す（.json）</a>
        <span v-else class="cell-sub">書き出すタスクを選んでください</span>
      </p>
    </section>

    <section class="card">
      <h2>取り込む</h2>
      <p class="sub">書き出したファイルを選ぶと、内容を確認できます。ここでは何も登録・書き込みしません。</p>
      <p><input type="file" accept="application/json,.json" aria-label="取り込むファイル" @change="onFile" /></p>
      <p v-if="loading" class="empty">読み込んでいます…</p>
      <p v-if="importError" class="error" role="alert">読み込めません: {{ importError }}</p>

      <div v-if="preview">
        <p class="sub" role="status">{{ preview.tasks.length }} 件を読み込みました{{ preview.exportedAt ? `（書き出し: ${when(preview.exportedAt)}）` : '' }}。</p>
        <p class="notice">
          取り込んだプロンプトは、登録すると定期的に自動で実行されます。<strong>実行内容を必ず読んでから</strong>登録してください。
        </p>
        <p v-for="s in preview.skipped" :key="s.id" class="error" role="alert">除外: {{ s.id }} — {{ s.reason }}</p>

        <section v-for="t in preview.tasks" :key="`${t.source}:${t.id}`" class="card candidate">
          <div class="candidate__head">
            <div>
              <strong>{{ t.title }}</strong> <code>{{ t.id }}</code> <span class="chip">元: {{ SOURCE_LABEL[t.source] }}</span>
              <div class="cell-sub">
                {{ t.cron ?? '手動実行のみ' }}{{ t.nextRunAt ? `（次回の目安: ${when(t.nextRunAt)}）` : '' }}
                ・ 元の作業ディレクトリ: {{ t.cwd ?? '不明' }}{{ t.useWorktree ? '（worktree）' : '' }}
              </div>
            </div>
          </div>
          <p v-if="t.description" class="cell-sub">{{ t.description }}</p>
          <p class="candidate__reasons">
            <span v-for="s in (['code', 'chat'] as const)" :key="s" v-show="t.exists[s]" class="chip chip--warn">{{ SOURCE_LABEL[s] }}に同じ id のタスクが既にあります（登録すると別の id を提案されます）</span>
            <span v-if="!t.enabled" class="chip">元は無効</span>
            <span v-if="t.redacted" class="chip chip--warn">[REDACTED] の伏せ字を含む</span>
          </p>
          <details>
            <summary>実行されるプロンプトを読む</summary>
            <pre class="body-pre" style="margin-top: 8px; max-height: 420px">{{ t.prompt }}</pre>
          </details>
          <div class="actions">
            <CopyButton :text="t.registerPrompts[t.source]" :label="`${SOURCE_LABEL[t.source]}に登録する指示をコピー（元と同じ）`" />
            <CopyButton :text="t.registerPrompts[otherSource(t.source)]" :label="`${SOURCE_LABEL[otherSource(t.source)]}に登録する指示をコピー`" />
          </div>
        </section>

        <div v-if="preview.tasks.length > 1" class="actions">
          <CopyButton :text="allPrompts('code')" label="全件を Code に登録する指示をコピー" />
          <CopyButton :text="allPrompts('chat')" label="全件を Chat（Cowork）に登録する指示をコピー" />
        </div>
        <p class="sub">
          コピーした指示を Claude のセッションに貼ると、Claude が登録ツールでタスクを登録します。<strong>貼ったセッションの種類で登録先が決まります</strong>:
          Code のセッションに貼れば Code のタスク、Chat（Cowork）のセッションに貼れば Chat のタスクになります。
          Code のタスクの作業ディレクトリは貼ったセッションのものになるので、<strong>元と同じリポジトリを開いて</strong>貼ってください。
        </p>
      </div>
    </section>
  </div>
</template>
