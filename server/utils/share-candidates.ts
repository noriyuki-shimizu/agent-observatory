import type { ShareCandidate, ShareCandidatesReport } from '~~/shared/types'
import type { ResolvedPeriod } from '~~/shared/utils/period'
import type { FactSet } from './analysis'

/** これより少ないツール呼び出しのセッションは、手順の見本にならない */
const MIN_TOOL_CALLS = 5
/** エラー率がこれ以上なら、エラー率の加点はなし */
const ERROR_RATE_CAP = 0.2
const MAX_CANDIDATES = 50
/** やり直しの少なさの満点。言い直しが 1 回なら CORRECTION_ONCE、2 回以上なら CORRECTION_REPEATED を引き、ユーザーの拒否は 1 回ごとに USER_REJECTED_EACH（3 回分まで）を引く */
const REWORK_POINTS = 20
const CORRECTION_ONCE = 6
const CORRECTION_REPEATED = 14
const USER_REJECTED_EACH = 5
const USER_REJECTED_MAX = 3
const SAMPLES_MAX = 3
/** この範囲に収まるセッションは、通して読んで見本にしやすい */
const COMPACT_MINUTES = 180
const COMPACT_TOOL_CALLS = 200
/** これを超えると、長く続いた（何度も再開した）セッションで、共有には長すぎる */
const LONG_MINUTES = 1440
const LONG_TOOL_CALLS = 600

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
    if (s.scheduledTask || s.source !== 'code') continue
    target++
    const facts = set.facts.get(s.id)
    if (!facts) continue
    const toolCalls = sum(Object.values(facts.toolCounts))
    if (toolCalls < MIN_TOOL_CALLS) continue
    const prUrls = facts.docs.filter((d) => d.k === 'pr').map((d) => d.t)
    const commits = facts.docs.filter((d) => d.k === 'commit').length
    if (prUrls.length === 0 && commits === 0) continue

    const errors = sum(Object.values(facts.errors ?? {}).map((e) => e.count))
    const errorRate = errors / toolCalls
    const skills = Object.keys(facts.skills ?? {}).map((k) => k.replace(/^(skill|command):/, ''))
    const uniqueSkills = [...new Set(skills)]

    const reasons: string[] = []
    let score = 0
    if (prUrls.length) {
      score += 50
      reasons.push(`PR まで到達（${prUrls.length} 件）`)
    } else {
      score += 25
      reasons.push(`コミットまで到達（${commits} 件）`)
    }
    const errorPoints = Math.round(10 * (1 - Math.min(errorRate / ERROR_RATE_CAP, 1)))
    score += errorPoints
    reasons.push(errors === 0 ? 'エラーなし' : `エラー率 ${Math.round(errorRate * 100)}%（${errors} / ${toolCalls} 回）`)
    // ユーザーが断った分は、やり直しの少なさで見る。ここは事前の拒否・フックでのブロック（設定や手順の不備）だけを数える
    const userRejected = facts.userRejectedCount ?? 0
    const blocked = Math.max(0, facts.deniedCount - userRejected)
    score += blocked === 0 ? 5 : blocked <= 2 ? 2 : 0
    reasons.push(blocked === 0 ? '拒否なし' : `事前の拒否・ブロック ${blocked} 回`)

    const corrections = facts.correctionCount ?? 0
    const reworkPenalty = (corrections >= 2 ? CORRECTION_REPEATED : corrections === 1 ? CORRECTION_ONCE : 0) + Math.min(userRejected, USER_REJECTED_MAX) * USER_REJECTED_EACH
    score += Math.max(0, REWORK_POINTS - reworkPenalty)
    if (corrections === 0 && userRejected === 0) reasons.push('やり直しなし（言い直し・拒否なし）')
    else {
      if (corrections) reasons.push(`言い直し ${corrections} 回`)
      if (userRejected) reasons.push(`ユーザーが拒否 ${userRejected} 回`)
    }
    if (uniqueSkills.length) {
      score += 10
      reasons.push(`スキルを使用（${uniqueSkills.join('、')}）`)
    }

    const started = Date.parse(s.startedAt || s.endedAt)
    const durationMin = Number.isNaN(started) ? 0 : Math.max(0, Math.round((Date.parse(s.endedAt) - started) / 60_000))
    if (durationMin > LONG_MINUTES || toolCalls > LONG_TOOL_CALLS) {
      score -= 20
      reasons.push('長く続いたセッション（共有には長すぎるかもしれません）')
    } else if (durationMin <= COMPACT_MINUTES && toolCalls <= COMPACT_TOOL_CALLS) {
      score += 5
      reasons.push('短くまとまっている')
    }
    candidates.push({
      id: s.id,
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
    })
  }
  candidates.sort((a, b) => b.score - a.score || b.startedAt.localeCompare(a.startedAt))
  return { days: period.days, from: period.from, to: period.to, sessions: target, candidates: candidates.slice(0, MAX_CANDIDATES) }
}
