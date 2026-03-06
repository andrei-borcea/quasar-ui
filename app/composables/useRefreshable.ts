export function useRefreshable<T>(fetcher: () => Promise<T>, options?: { pollInterval?: number }) {
  const data = ref<T | null>(null) as Ref<T | null>
  const loading = ref(true)
  const error = ref<string | null>(null)
  const lastUpdated = ref<Date | null>(null)

  async function refresh() {
    loading.value = !data.value // Only show full loading on first fetch
    error.value = null
    try {
      data.value = await fetcher()
      lastUpdated.value = new Date()
    } catch (e: any) {
      error.value = e?.data?.reason || e?.message || 'Failed to fetch data'
    } finally {
      loading.value = false
    }
  }

  onMounted(refresh)

  let interval: ReturnType<typeof setInterval> | null = null
  if (options?.pollInterval) {
    onMounted(() => {
      interval = setInterval(refresh, options.pollInterval)
    })
    onUnmounted(() => {
      if (interval) clearInterval(interval)
    })
  }

  return { data, loading, error, lastUpdated, refresh }
}
