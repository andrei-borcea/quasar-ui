const STORAGE_KEY = 'quasar-auto-refresh'

const DEFAULT_INTERVAL = 30

const globalInterval = ref<number>(
  typeof localStorage !== 'undefined'
    ? Number(localStorage.getItem(STORAGE_KEY)) || DEFAULT_INTERVAL
    : DEFAULT_INTERVAL
)

export function useAutoRefresh(onTick: () => void | Promise<void>) {
  let timer: ReturnType<typeof setInterval> | null = null
  let refreshInProgress = false

  async function tick() {
    // Skip if tab is hidden
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
    // Skip if previous refresh is still running
    if (refreshInProgress) return
    refreshInProgress = true
    try {
      await onTick()
    } finally {
      refreshInProgress = false
    }
  }

  function start() {
    stop()
    if (globalInterval.value > 0) {
      timer = setInterval(() => tick(), globalInterval.value * 1000)
    }
  }

  function stop() {
    if (timer) { clearInterval(timer); timer = null }
  }

  function setInterval_(seconds: number) {
    globalInterval.value = seconds
    if (typeof localStorage !== 'undefined') {
      if (seconds > 0) localStorage.setItem(STORAGE_KEY, String(seconds))
      else localStorage.removeItem(STORAGE_KEY)
    }
    start()
  }

  // Pause/resume when tab visibility changes
  if (typeof document !== 'undefined') {
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') start()
      else stop()
    }
    onMounted(() => document.addEventListener('visibilitychange', onVisibilityChange))
    onUnmounted(() => document.removeEventListener('visibilitychange', onVisibilityChange))
  }

  watch(globalInterval, () => start())

  onMounted(() => start())
  onUnmounted(() => stop())

  return {
    interval: globalInterval,
    setInterval: setInterval_,
  }
}
