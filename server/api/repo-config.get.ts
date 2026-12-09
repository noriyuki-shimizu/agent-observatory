export default defineEventHandler(async () => buildRepoConfig(await listRepositories()))
