export default defineEventHandler(async () => {
  const [tasks, jobs] = await Promise.all([listScheduledTasks(), listJobs()])
  return { tasks, jobs }
})
