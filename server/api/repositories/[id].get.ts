import type { RepositoryDetail } from '../../../shared/types'

export default defineEventHandler(async (event): Promise<RepositoryDetail> => {
  const id = getRouterParam(event, 'id')
  const { days } = getQuery(event)
  const parsed = Number(days)
  const repositories = await listRepositories()
  const repository = repositories.find((r) => r.id === id)
  if (!repository) throw createError({ statusCode: 404, statusMessage: 'リポジトリが見つかりません' })
  const [git, sessions] = await Promise.all([
    readGitInfo(repository.path),
    listSessions({ days: Number.isFinite(parsed) && parsed >= 0 ? parsed : 30, repositories }),
  ])
  return { repository, git, sessions: sessions.filter((s) => s.repositoryId === repository.id) }
})
