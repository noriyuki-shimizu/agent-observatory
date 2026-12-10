<script setup lang="ts">
import type { SkillKind, SkillListItem, SkillPreview } from '~~/shared/types'
import { skillImportPrompt } from '~~/shared/utils/skill-prompt'

const { data } = await useFetch<SkillListItem[]>('/api/skill-transfer/items')
const IMPORT_PROMPT = skillImportPrompt()

const KIND_LABEL: Record<SkillKind, string> = { skill: 'スキル', command: 'コマンド' }
const keyOf = (kind: SkillKind, name: string) => `${kind}:${name}`
const groups = computed(() =>
  (['skill', 'command'] as const)
    .map((kind) => ({ kind, label: KIND_LABEL[kind], items: (data.value ?? []).filter((i) => i.kind === kind) }))
    .filter((g) => g.items.length),
)
const allKeys = computed(() => groups.value.flatMap((g) => g.items.map((i) => keyOf(g.kind, i.name))))

// ---- 書き出し ----
const selected = ref<string[] | null>(null)
const keys = computed(() => selected.value ?? allKeys.value)
const keySet = computed(() => new Set(keys.value))
const exportHref = computed(() => `/api/skill-transfer/export?ids=${encodeURIComponent(keys.value.join(','))}`)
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
const groupKeys = (g: { kind: SkillKind; items: Array<{ name: string }> }) => g.items.map((i) => keyOf(g.kind, i.name))
const onAll = (e: Event, ks: string[]) => setMany(ks, (e.target as HTMLInputElement).checked)

// ---- 取り込み（確認だけ。ここでは何も書き込まない） ----
const preview = ref<SkillPreview | null>(null)
const importError = ref('')
const loading = ref(false)

async function onFile(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  preview.value = null
  importError.value = ''
  if (!file) return
  loading.value = true
  try {
    preview.value = await $fetch<SkillPreview>('/api/skill-transfer/preview', { method: 'POST', body: JSON.parse(await file.text()) })
  } catch (e: any) {
    importError.value = e?.data?.statusMessage || (e instanceof SyntaxError ? 'JSON として読み込めません' : e?.message || '読み込めません')
  } finally {
    loading.value = false
  }
}
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-')
</script>

<template>
  <div>
    <header class="page-head">
      <h1>スキルの共有</h1>
      <p class="sub">
        自分だけの <code>~/.claude</code> にある、個人のスキルとコマンドを 1 つのファイルに書き出し、別の人（別のマシン）が取り込めます。
        取り込みは、このアプリで内容を確認したあと、Claude に貼る指示から、Claude がファイルを書く形で行います（このアプリは <code>~/.claude</code> に書き込みません）。
        リポジトリの <code>.claude/skills</code> は git で、プラグインはプラグインとして共有できるので、ここでは対象外です。
      </p>
    </header>

    <section class="card">
      <h2>共有の手順</h2>
      <h3>渡す人</h3>
      <ol class="steps">
        <li>下の「書き出す」で、渡すスキル・コマンドを選び、「◯ 件を書き出す」を押す（JSON ファイルが保存されます）。</li>
        <li>ファイルを相手に渡す。スキルは、実行される指示（スクリプトを含むこともある）なので、渡してはいけない情報が入っていないかを先に読んで確かめる。</li>
      </ol>
      <h3>受け取る人</h3>
      <ol class="steps">
        <li>このページの「取り込む」で、受け取ったファイルを選び、各項目の「全ファイルの中身を読む」で内容を確認する。スキルは、Claude が従う指示そのものです。特に、<strong>実行できるファイル（スクリプト）の印が付いたものは、読まずに取り込まないでください</strong>。</li>
        <li>
          Claude Code のセッションを開き、<strong>受け取った JSON ファイルを添付</strong>して（添付できないときは、ファイルのパスを書く）、次の「取り込み用プロンプト」を貼って送信する。
          <div class="actions"><CopyButton :text="IMPORT_PROMPT" label="取り込み用プロンプトをコピー" /></div>
          <details>
            <summary>取り込み用プロンプトの中身を見る</summary>
            <pre class="body-pre" style="margin-top: 8px">{{ IMPORT_PROMPT }}</pre>
          </details>
        </li>
        <li>Claude が示す一覧を、手順 1 で読んだ内容と見比べ、取り込む項目を伝える。同じ名前が既にあるものは、上書きせず、差分を見せてもらってから選びます。</li>
        <li>Claude が書いたファイルの一覧を確認する。使えるようになるまでに、セッションの開き直しが必要なことがあります。</li>
      </ol>
    </section>

    <section class="card">
      <h2>書き出す</h2>
      <p class="sub">
        ホームディレクトリは <code>~</code> に置き換え、シークレットらしき文字列は伏せます（完全な検出ではないので、渡す前に中身を読んでください）。
        テキスト以外のファイル、大きすぎるファイル、シンボリックリンクは含めません（含めなかったファイルは、受け取る人にも分かります）。
      </p>
      <p v-if="!groups.length" class="empty">書き出せる個人のスキル・コマンドがありません（<code>~/.claude/skills</code> と <code>~/.claude/commands</code> を探しました）。</p>
      <template v-else>
        <div class="pick__bar">
          <label class="pick__all">
            <input type="checkbox" :checked="stateOf(allKeys).checked" :indeterminate.prop="stateOf(allKeys).indeterminate" @change="onAll($event, allKeys)" />
            <span>すべて選択</span>
            <span class="pick__count">{{ keys.length }} / {{ allKeys.length }} 件を選択中</span>
          </label>
          <a v-if="keys.length" :href="exportHref" class="btn-primary" download>{{ keys.length }} 件を書き出す（.json）</a>
          <span v-else class="btn-primary btn-primary--off" aria-disabled="true">書き出す（選んでください）</span>
        </div>

        <section v-for="g in groups" :key="g.kind" class="pick__group">
          <label class="pick__head">
            <input type="checkbox" :checked="stateOf(groupKeys(g)).checked" :indeterminate.prop="stateOf(groupKeys(g)).indeterminate" @change="onAll($event, groupKeys(g))" />
            <span class="pick__title">{{ g.label }}</span>
            <span class="pick__count">{{ groupKeys(g).filter((k) => keySet.has(k)).length }} / {{ g.items.length }} 件</span>
          </label>
          <ul class="pick__list">
            <li v-for="i in g.items" :key="i.name">
              <label class="pick__row pick__row--skill">
                <input type="checkbox" :checked="keySet.has(keyOf(g.kind, i.name))" @change="toggle(keyOf(g.kind, i.name), ($event.target as HTMLInputElement).checked)" />
                <span class="pick__name">{{ i.name }}</span>
                <span class="pick__desc" :title="i.description">{{ i.description || '（説明なし）' }}</span>
                <span class="pick__state cell-sub">{{ i.fileCount }} ファイル<template v-if="i.omittedCount">・除外 {{ i.omittedCount }}</template></span>
              </label>
            </li>
          </ul>
        </section>
      </template>
    </section>

    <section class="card">
      <h2>取り込む</h2>
      <p class="sub">書き出したファイルを選ぶと、内容を確認できます。ここでは何も書き込みません。</p>
      <p><input type="file" accept="application/json,.json" aria-label="取り込むファイル" @change="onFile" /></p>
      <p v-if="loading" class="empty">読み込んでいます…</p>
      <p v-if="importError" class="error" role="alert">読み込めません: {{ importError }}</p>

      <div v-if="preview">
        <p class="sub" role="status">{{ preview.items.length }} 件を読み込みました{{ preview.exportedAt ? `（書き出し: ${when(preview.exportedAt)}）` : '' }}。</p>
        <p class="notice">
          スキルやコマンドは、Claude が従う指示です。スクリプトを含むものは、実行される可能性があります。<strong>全ファイルの中身を必ず読んでから</strong>取り込んでください。
        </p>
        <p v-for="s in preview.skipped" :key="s.id" class="error" role="alert">除外: {{ s.id }} — {{ s.reason }}</p>

        <section v-for="i in preview.items" :key="`${i.kind}:${i.name}`" class="card candidate">
          <div class="candidate__head">
            <div>
              <strong>{{ i.name }}</strong> <span class="chip">{{ KIND_LABEL[i.kind] }}</span>
              <div class="cell-sub">{{ i.files.length }} ファイル</div>
            </div>
          </div>
          <p v-if="i.description" class="cell-sub">{{ i.description }}</p>
          <p class="candidate__reasons">
            <span v-if="i.exists" class="chip chip--warn">同じ名前が、この環境に既にあります（上書きはされず、取り込み時に差分を確認します）</span>
            <span v-if="i.scriptFiles.length" class="chip chip--err">実行できるファイルを含む（{{ i.scriptFiles.length }}）</span>
            <span v-if="i.redacted" class="chip chip--warn">[REDACTED] の伏せ字を含む</span>
            <span v-if="i.omitted.length" class="chip">含まれないファイル {{ i.omitted.length }} 件</span>
          </p>
          <p v-if="i.scriptFiles.length" class="cell-sub">実行できるファイル: <code v-for="f in i.scriptFiles" :key="f" class="path-chip">{{ f }}</code></p>
          <details>
            <summary>全ファイルの中身を読む（{{ i.files.length }}）</summary>
            <div v-for="(f, idx) in i.files" :key="f.path" class="file-block">
              <div class="cell-sub"><code>{{ i.installPaths[idx] }}</code></div>
              <pre class="body-pre" style="max-height: 360px">{{ f.content }}</pre>
            </div>
          </details>
          <details v-if="i.omitted.length">
            <summary>含まれないファイル（{{ i.omitted.length }}）</summary>
            <ul class="plain-list">
              <li v-for="o in i.omitted" :key="o.path"><code>{{ o.path }}</code> <span class="cell-sub">— {{ o.reason }}</span></li>
            </ul>
          </details>
        </section>
        <p class="sub">取り込みは、上の「共有の手順」の取り込み用プロンプトで行います。</p>
      </div>
    </section>
  </div>
</template>
