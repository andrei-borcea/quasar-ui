const STORAGE_KEY = 'quasar-auto-refresh'

const DEFAULT_INTERVAL = 10

const globalInterval = ref<number>(
  typeof localStorage !== 'undefined'
    ? Number(localStorage.getItem(STORAGE_KEY)) || DEFAULT_INTERVAL
    : DEFAULT_INTERVAL
)

export function useAutoRefresh(onTick: () => void | Promise<void>) {
  let timer: ReturnType<typeof setInterval> | null = null

  function start() {
    stop()
    if (globalInterval.value > 0) {
      timer = setInterval(() => onTick(), globalInterval.value * 1000)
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

  watch(globalInterval, () => start())

  onMounted(() => start())
  onUnmounted(() => stop())

  return {
    interval: globalInterval,
    setInterval: setInterval_,
  }
}
