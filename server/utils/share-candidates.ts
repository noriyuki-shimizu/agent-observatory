import type { ShareCandidate, ShareCandidatesReport } from '~~/shared/types'
import type { ResolvedPeriod } from '~~/shared/utils/period'
import type { FactSet } from './analysis'
import { CONTINUATION, SKILL_EXPANSION } from './facts'
import { findTechTerms } from './tech-terms'

/** これより少ないツール呼び出しのセッションは、手順の見本にならない */
const MIN_TOOL_CALLS = 5
/** エラー率がこれ以上なら、エラー率の加点はなし */
const ERROR_RATE_CAP = 0.2
const MAX_CANDIDATES = 50
const SAMPLES_MAX = 3

// 配点（合計 100）。完了 35 + やり直しの少なさ 30 + プロンプトの質 20 + エラー・拒否の少なさ 10 + スキル 5
const DONE_PR = 35
const DONE_COMMIT = 20
const DONE_RESEARCH = 15
const REWORK_POINTS = 30
/** 言い直しが 1 回なら CORRECTION_ONCE、2 回以上なら CORRECTION_REPEATED を引き、ユーザーの拒否は 1 回ごとに USER_REJECTED_EACH（3 回分まで）を引く */
const CORRECTION_ONCE = 9
const CORRECTION_REPEATED = 21
const USER_REJECTED_EACH = 8
const USER_REJECTED_MAX = 3
const ERROR_POINTS = 6
const BLOCKED_POINTS = 4
const SKILL_POINTS = 5
/** 技術用語は 1 語ごとに加点し、TECH_TERM_MAX 語で頭打ち */
const TECH_TERM_EACH = 4
const TECH_TERM_MAX = 3
const SPECIFIC_LENGTH = 30
const SPECIFIC_LENGTH_POINTS = 4
const SPECIFIC_TARGET_POINTS = 4
/** これ以上続いたセッションは、通して読むには長いと注意書きを出す（点数は変えない） */
const LONG_MINUTES = 1440
const LONG_TOOL_CALLS = 600

const URL_TEXT = /https?:\/\/\S+/g

/** 最後の応答が、調べた結果をまとめている形か（結論・原因・まとめの語、または見出し） */
const SUMMARY_REPLY = /まとめ|結論|調査結果|調べた結果|原因は|原因と|分かりました|わかりました|整理しました|確認できました|以上|^#{1,3} |\n#{1,3} /
/** 具体的な対象（Issue・PR の番号、ファイルの拡張子つきの名前、コード片）を含むか */
const SPECIFIC_TARGET = /#\d{2,}|\b[\w./-]+\.(?:vue|ts|js|mjs|scss|css|json|md|php|py|go|rb|java|yml|yaml)\b|`[^`]+`/i

/** ファイルを直接扱う作業の記録（会話だけのものは、手順の見本にしない） */
const AGENTIC = new Set(['code', 'codex', 'gemini', 'antigravity'])

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0)

/**
 * 「手順の見本として共有する価値がありそうなセッション」を点数順に返す。
 * PR（なければコミット）まで到達していることを前提に、やり直しが少ないほど（ユーザーの言い直し・拒否がない）、エラー・拒否が少ないほど、スキルを使っているほど、短くまとまっているほど高くし、長く続いたセッションは下げる。
 * AI の回答の正しさそのものはログから判定できないので、「ユーザーが言い直した・断った」という間接的な印で代える。
 * 点数は目安で、共有するかどうかは本人が中身を見て決める。
 */
export function buildShareCandidates(set: FactSet, period: ResolvedPeriod): ShareCandidatesReport {
  const candidates: ShareCandidate[] = []
  let target = 0
  for (const s of set.sessions) {
    if (s.scheduledTask || !AGENTIC.has(s.source)) continue
    target++
    const facts = set.facts.get(s.id)
    if (!facts) continue
    const toolCalls = sum(Object.values(facts.toolCounts))
    if (toolCalls < MIN_TOOL_CALLS) continue
    const prUrls = facts.docs.filter((d) => d.k === 'pr').map((d) => d.t)
    const commits = facts.docs.filter((d) => d.k === 'commit').length
    // 調べて結論まで届いたセッションも、見本になる（PR・コミットにはならない）。ログからは確実に取れないので「推定」とする
    const researchDone = prUrls.length === 0 && commits === 0 && (Boolean(facts.wroteMarkdown) || SUMMARY_REPLY.test(facts.lastReply ?? ''))
    if (prUrls.length === 0 && commits === 0 && !researchDone) continue

    const errors = sum(Object.values(facts.errors ?? {}).map((e) => e.count))
    const errorRate = errors / toolCalls
    const skills = Object.keys(facts.skills ?? {}).map((k) => k.replace(/^(skill|command):/, ''))
    const uniqueSkills = [...new Set(skills)]
    // 技術用語は、あなた自身の言葉から数える。スキルの本文（自動で展開される指示）、会話の自動要約、URL（`https` など）は除く
    const prompts = facts.docs.filter((d) => d.k === 'prompt' && !SKILL_EXPANSION.test(d.t) && !CONTINUATION.test(d.t)).map((d) => d.t.replace(URL_TEXT, ' '))
    const techTerms = findTechTerms(prompts.join('\n'))

    const reasons: string[] = []
    let score = 0
    if (prUrls.length) {
      score += DONE_PR
      reasons.push(`PR まで到達（${prUrls.length} 件）`)
    } else if (commits) {
      score += DONE_COMMIT
      reasons.push(`コミットまで到達（${commits} 件）`)
    } else {
      score += DONE_RESEARCH
      reasons.push('調査を完了（推定）')
    }

    // やり直しの少なさ。ユーザーが言い直した・断った回数から見る（AI の回答の誤りそのものは、ログからは分からない）
    const userRejected = facts.userRejectedCount ?? 0
    const corrections = facts.correctionCount ?? 0
    const reworkPenalty = (corrections >= 2 ? CORRECTION_REPEATED : corrections === 1 ? CORRECTION_ONCE : 0) + Math.min(userRejected, USER_REJECTED_MAX) * USER_REJECTED_EACH
    score += Math.max(0, REWORK_POINTS - reworkPenalty)
    if (corrections === 0 && userRejected === 0) reasons.push('やり直しなし（言い直し・拒否なし）')
    else {
      if (corrections) reasons.push(`言い直し ${corrections} 回`)
      if (userRejected) reasons.push(`ユーザーが拒否 ${userRejected} 回`)
    }

    // プロンプトの質。エンジニアの技術用語が出ている、最初の依頼が具体的（長さ・対象）
    if (techTerms.length) {
      score += Math.min(techTerms.length, TECH_TERM_MAX) * TECH_TERM_EACH
      reasons.push(`技術用語: ${techTerms.slice(0, 5).join('、')}`)
    }
    const first = prompts[0] ?? ''
    if (first.length >= SPECIFIC_LENGTH) score += SPECIFIC_LENGTH_POINTS
    if (SPECIFIC_TARGET.test(first)) {
      score += SPECIFIC_TARGET_POINTS
      reasons.push('最初の依頼が具体的（対象を示している）')
    }

    score += Math.round(ERROR_POINTS * (1 - Math.min(errorRate / ERROR_RATE_CAP, 1)))
    reasons.push(errors === 0 ? 'エラーなし' : `エラー率 ${Math.round(errorRate * 100)}%（${errors} / ${toolCalls} 回）`)
    // ユーザーが断った分は、やり直しの少なさで見る。ここは事前の拒否・フックでのブロック（設定や手順の不備）だけを数える
    const blocked = Math.max(0, facts.deniedCount - userRejected)
    score += blocked === 0 ? BLOCKED_POINTS : blocked <= 2 ? 2 : 0
    reasons.push(blocked === 0 ? '拒否なし' : `事前の拒否・ブロック ${blocked} 回`)
    if (uniqueSkills.length) {
      score += SKILL_POINTS
      reasons.push(`スキルを使用（${uniqueSkills.join('、')}）`)
    }

    const started = Date.parse(s.startedAt || s.endedAt)
    const durationMin = Number.isNaN(started) ? 0 : Math.max(0, Math.round((Date.parse(s.endedAt) - started) / 60_000))
    // 長く続いたこと自体は減点しない（問題があって長引いたものは、やり直し・エラーの点で下がる）
    if (durationMin > LONG_MINUTES || toolCalls > LONG_TOOL_CALLS) reasons.push('長く続いたセッション（通して読むには長いかもしれません）')
    candidates.push({
      id: s.id,
      source: s.source,
      title: s.title,
      firstPrompt: s.firstPrompt,
      cwd: s.cwd,
      startedAt: s.startedAt,
      durationMin,
      score: Math.max(0, Math.min(100, score)),
      reasons,
      toolCalls,
      errorRate,
      denied: facts.deniedCount,
      userRejected,
      corrections,
      correctionSamples: (facts.corrections ?? []).slice(0, SAMPLES_MAX).map((c) => c.text),
      prUrls,
      commits,
      skills: uniqueSkills,
      techTerms,
      researchDone,
    })
  }
  candidates.sort((a, b) => b.score - a.score || b.startedAt.localeCompare(a.startedAt))
  return { days: period.days, from: period.from, to: period.to, sessions: target, candidates: candidates.slice(0, MAX_CANDIDATES) }
}
