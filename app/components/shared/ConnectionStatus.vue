<script setup lang="ts">
const { getToken, getUrl } = usePulsarAuth()
const status = ref<'connected' | 'disconnected' | 'checking'>('checking')

async function checkConnection() {
  status.value = 'checking'
  try {
    const headers: Record<string, string> = {}
    const token = getToken()
    if (token) headers['x-pulsar-token'] = token
    const url = getUrl()
    if (url) headers['x-pulsar-url'] = url

    await $fetch('/api/pulsar/admin/v2/clusters', { timeout: 5000, headers })
    status.value = 'connected'
  } catch {
    status.value = 'disconnected'
  }
}

let interval: ReturnType<typeof setInterval> | null = null

onMounted(() => {
  checkConnection()
  interval = setInterval(checkConnection, 30000)
})

onUnmounted(() => {
  if (interval) clearInterval(interval)
})
</script>

<template>
  <div class="flex items-center gap-2 text-xs font-medium transition-colors"
    :class="{
      'text-emerald-600 dark:text-emerald-400': status === 'connected',
      'text-rose-600 dark:text-rose-400': status === 'disconnected',
      'text-neutral-500': status === 'checking',
    }"
  >
    <span
      class="w-1.5 h-1.5 rounded-full flex-shrink-0"
      :class="{
        'bg-emerald-500 animate-pulse-dot': status === 'connected',
        'bg-rose-500': status === 'disconnected',
        'bg-neutral-400 animate-pulse': status === 'checking',
      }"
    />
  </div>
</template>
