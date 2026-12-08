/** 画面が見えている間だけ、一定間隔で refresh を呼ぶ */
export function usePolling(refresh: () => unknown, intervalMs = 5000) {
  let timer: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    timer = setInterval(() => {
      if (document.visibilityState === 'visible') refresh()
    }, intervalMs)
  })
  onBeforeUnmount(() => {
    if (timer) clearInterval(timer)
  })
}
