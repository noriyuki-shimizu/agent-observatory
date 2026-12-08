import { readdir, readFile, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { BackgroundJob, ScheduledTask } from '~~/shared/types'
import { jobsDir, scheduledTasksDir } from './paths'
import { redact, safeText } from './redact'

/** SKILL.md の先頭にある `---` で囲まれた frontmatter と本文に分ける */
export function parseSkill(raw: string): { meta: Record<string, string>; body: string } {
  const match = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/)
  if (!match) return { meta: {}, body: raw }
  const meta: Record<string, string> = {}
  for (const line of match[1]!.split('\n')) {
    const i = line.indexOf(':')
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
  return { meta, body: match[2]! }
}

export async function listScheduledTasks(): Promise<ScheduledTask[]> {
  const root = scheduledTasksDir()
  let dirs: string[]
  try {
    dirs = await readdir(root)
  } catch {
    return []
  }
  const tasks: ScheduledTask[] = []
  for (const dir of dirs) {
    const file = join(root, dir, 'SKILL.md')
    try {
      const [raw, s] = await Promise.all([readFile(file, 'utf8'), stat(file)])
      const { meta, body } = parseSkill(raw)
      const trimmed = body.trim()
      const safeBody = redact(trimmed)
      const safeDescription = redact(meta.description ?? '')
      tasks.push({
        id: dir,
        name: meta.name || dir,
        description: safeDescription,
        // 共有でそのままコピーされるため、本文は切り詰めない
        body: safeBody,
        redacted: safeBody !== trimmed || safeDescription !== (meta.description ?? ''),
        updatedAt: new Date(s.mtimeMs).toISOString(),
      })
    } catch {
      // SKILL.md が無いディレクトリは対象外
    }
  }
  return tasks.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}

export async function listJobs(): Promise<BackgroundJob[]> {
  const root = jobsDir()
  let dirs: string[]
  try {
    dirs = await readdir(root)
  } catch {
    return []
  }
  const jobs: BackgroundJob[] = []
  for (const dir of dirs) {
    const file = join(root, dir, 'state.json')
    try {
      const [raw, s] = await Promise.all([readFile(file, 'utf8'), stat(file)])
      const state = JSON.parse(raw)
      jobs.push({
        id: dir,
        state: String(state.state ?? 'unknown'),
        detail: safeText(String(state.detail ?? ''), 400).text,
        needs: state.needs ? safeText(String(state.needs), 400).text : null,
        result: state.output?.result ? safeText(String(state.output.result), 600).text : null,
        tokens: Number(state.tokens ?? 0),
        updatedAt: new Date(s.mtimeMs).toISOString(),
        template: String(state.template ?? ''),
      })
    } catch {
      // state.json が無い・壊れているジョブは対象外
    }
  }
  return jobs.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
}
