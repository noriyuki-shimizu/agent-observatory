import type { RepositoryDetail } from '~~/shared/types'
import { resolvePeriod } from '~~/shared/utils/period'

export default defineEventHandler(async (event): Promise<RepositoryDetail> => {
  const id = getRouterParam(event, 'id')
  const period = resolvePeriod(getQuery(event), 30)
  const repositories = await listRepositories()
  const repository = repositories.find((r) => r.id === id)
  if (!repository) throw createError({ statusCode: 404, statusMessage: 'リポジトリが見つかりません' })
  const [git, sessions] = await Promise.all([
    readGitInfo(repository.path),
    listSessions({ period, repositories }),
  ])
  return { repository, git, sessions: sessions.filter((s) => s.repositoryId === repository.id) }
})
