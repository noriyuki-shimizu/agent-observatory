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
const keySet = computed(() => new Set(keys.value))
const setMany = (targets: string[], on: boolean) => {
  const set = new Set(keys.value)
  for (const k of targets) {
    if (on) set.add(k)
    else set.delete(k)
  }
  selected.value = [...set]
}
const toggle = (key: string, on: boolean) => setMany([key], on)
/** 全て選択 / 一部 / なし（一部のときは、チェックボックスを「一部」の表示にする） */
const stateOf = (ks: string[]) => {
  const n = ks.filter((k) => keySet.value.has(k)).length
  return { checked: ks.length > 0 && n === ks.length, indeterminate: n > 0 && n < ks.length }
}
const groupKeys = (g: { source: ScheduleSource; tasks: Array<{ id: string }> }) => g.tasks.map((t) => `${g.source}:${t.id}`)
const onAll = (e: Event, ks: string[]) => setMany(ks, (e.target as HTMLInputElement).checked)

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

/** 登録先のセッションごとに登録するタスク（元の種類と同じ登録先） */
const targets = computed(() =>
  (['code', 'chat'] as const)
    .map((source) => {
      const tasks = (preview.value?.tasks ?? []).filter((t) => t.source === source)
      return { source, label: SOURCE_LABEL[source], tasks, cwds: [...new Set(tasks.map((t) => t.cwd).filter((c): c is string => Boolean(c)))] }
    })
    .filter((t) => t.tasks.length),
)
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
        <li>このページの「取り込む」で、受け取ったファイルを選び、各タスクの「実行されるプロンプトを読む」で内容を確認する。登録すると定期的に自動で実行されるので、読まずに登録しないでください。</li>
        <li>
          ファイルを選ぶと、<strong>登録先（Code / Chat）ごとの手順</strong>が出ます。Code のタスクと Chat のタスクは、<strong>それぞれ別のセッションで登録します</strong>（開いたセッションの種類で、登録先が決まるため）。
        </li>
        <li>
          登録先ごとに、セッションを開き、<strong>受け取った JSON ファイルを添付</strong>して、その登録先用の「取り込み用プロンプト」を貼って送信する（プロンプトは、ここからコピーできます）。
          <div class="actions">
            <CopyButton :text="importPrompt('code')" label="Code 用の取り込み用プロンプトをコピー" />
            <CopyButton :text="importPrompt('chat')" label="Chat（Cowork）用の取り込み用プロンプトをコピー" />
          </div>
          <details>
            <summary>取り込み用プロンプトの中身を見る</summary>
            <p class="sub">Code 用</p>
            <pre class="body-pre">{{ importPrompt('code') }}</pre>
            <p class="sub">Chat（Cowork）用</p>
            <pre class="body-pre">{{ importPrompt('chat') }}</pre>
          </details>
        </li>
        <li>Claude が示すタスクの一覧を、手順 1 で読んだ内容と見比べ、登録するタスクを伝える。登録ツールがあれば Claude が登録し、なければ示された値をスケジュール画面（新規作成）に入力する。</li>
        <li>Claude が返す「登録したタスクと次回の実行予定」を確認し、<NuxtLink to="/scheduled">スケジュール・ジョブ</NuxtLink>の画面にタスクが出ていることを見る。</li>
      </ol>
      <p class="sub">
        うまくいかないとき: 「同じ id がある」と出たら、Claude が提案する別の id で登録します。「[REDACTED]」の伏せ字があるタスクは、Claude が値を確認してきます。
        許可の承認は引き継がれないため、最初の実行で改めて承認が必要です。元が無効だったタスクは、登録後に無効へ戻すよう Claude に伝えてあります（ツールがない環境では、アプリのスケジュール画面で自分で無効にしてください）。
      </p>
    </section>

    <section class="card">
      <h2>書き出す</h2>
      <p class="sub">
        ホームディレクトリは <code>~</code> に置き換え、シークレットらしき文字列は伏せます（完全な検出ではないので、渡す前にプロンプトを読んでください）。
        許可の承認（approvedPermissions）は含めません。取り込んだ人は、初回の実行で改めて承認します。
      </p>
      <p v-if="!groups.length" class="empty">スケジュールタスクがありません。</p>
      <template v-else>
        <div class="pick__bar">
          <label class="pick__all">
            <input type="checkbox" :checked="stateOf(allKeys).checked" :indeterminate.prop="stateOf(allKeys).indeterminate" @change="onAll($event, allKeys)" />
            <span>すべて選択</span>
            <span class="pick__count">{{ keys.length }} / {{ allKeys.length }} 件を選択中</span>
          </label>
          <a v-if="keys.length" :href="exportHref" class="btn-primary" download>{{ keys.length }} 件を書き出す（.json）</a>
          <span v-else class="btn-primary btn-primary--off" aria-disabled="true">書き出す（タスクを選んでください）</span>
        </div>

        <section v-for="g in groups" :key="g.source" class="pick__group">
          <label class="pick__head">
            <input type="checkbox" :checked="stateOf(groupKeys(g)).checked" :indeterminate.prop="stateOf(groupKeys(g)).indeterminate" @change="onAll($event, groupKeys(g))" />
            <span class="pick__title">{{ g.label }}</span>
            <span class="pick__count">{{ groupKeys(g).filter((k) => keySet.has(k)).length }} / {{ g.tasks.length }} 件</span>
          </label>
          <ul class="pick__list">
            <li v-for="t in g.tasks" :key="t.id">
              <label class="pick__row" :class="{ 'pick__row--off': !t.schedule?.enabled }">
                <input type="checkbox" :checked="keySet.has(`${g.source}:${t.id}`)" @change="toggle(`${g.source}:${t.id}`, ($event.target as HTMLInputElement).checked)" />
                <span class="pick__name">{{ t.displayName }}</span>
                <code class="pick__cron">{{ t.schedule?.cron ?? '手動実行のみ' }}</code>
                <span class="pick__state">
                  <span v-if="t.schedule?.enabled" class="chip chip--ok">有効</span>
                  <span v-else class="chip">無効</span>
                </span>
              </label>
            </li>
          </ul>
        </section>
      </template>
    </section>

    <section class="card">
      <h2>取り込む</h2>
      <p class="sub">書き出したファイルを選ぶと、内容を確認できます。ここでは何も登録・書き込みしません。</p>
      <p><input type="file" accept="application/json,.json" aria-label="取り込むファイル" @change="onFile" /></p>
      <p v-if="loading" class="empty">読み込んでいます…</p>
      <p v-if="importError" class="error" role="alert">読み込めません: {{ importError }}</p>

      <div v-if="preview">
        <p class="sub" role="status">{{ preview.tasks.length }} 件を読み込みました{{ preview.exportedAt ? `（書き出し: ${when(preview.exportedAt)}）` : '' }}。</p>
        <ul class="plain-list">
          <li v-for="tg in targets" :key="tg.source">
            <strong>{{ tg.label }}のタスク {{ tg.tasks.length }} 件</strong> → {{ tg.label }}のセッションで登録します
            <template v-if="tg.source === 'code' && tg.cwds.length">（作業ディレクトリは元と同じリポジトリ: {{ tg.cwds.join('、') }}）</template>
          </li>
        </ul>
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
          <details>
            <summary>ファイルを添付せず、このタスクだけ登録する（登録ツールがある環境向け）</summary>
            <div class="actions">
              <CopyButton :text="t.registerPrompts[t.source]" :label="`${SOURCE_LABEL[t.source]}に登録する指示をコピー（元と同じ）`" />
              <CopyButton :text="t.registerPrompts[otherSource(t.source)]" :label="`${SOURCE_LABEL[otherSource(t.source)]}に登録する指示をコピー`" />
            </div>
          </details>
        </section>
      </div>
    </section>
  </div>
</template>
