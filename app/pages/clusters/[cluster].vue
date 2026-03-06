<script setup lang="ts">
const route = useRoute()
const api = usePulsarApi()
const clusterName = route.params.cluster as string

const { data, loading, refresh } = useRefreshable(() => api.clusters.get(clusterName))

const items = computed(() => {
  if (!data.value) return []
  const d = data.value
  return [
    { label: 'Cluster Name', value: clusterName, type: 'code' as const },
    { label: 'Service URL', value: d.serviceUrl, type: 'code' as const },
    { label: 'Service URL (TLS)', value: d.serviceUrlTls, type: 'code' as const },
    { label: 'Broker Service URL', value: d.brokerServiceUrl, type: 'code' as const },
    { label: 'Broker Service URL (TLS)', value: d.brokerServiceUrlTls, type: 'code' as const },
    { label: 'Peer Clusters', value: d.peerClusterNames, type: 'list' as const },
  ]
})
</script>

<template>
  <div class="space-y-6">
    <SharedPageHeader
      :title="clusterName"
      icon="i-lucide-server"
      :breadcrumbs="[{ label: 'Clusters', to: '/clusters' }, { label: clusterName }]"
    >
      <template #actions>
        <SharedAutoRefresh @tick="refresh" />
        <UButton icon="i-lucide-refresh-cw" variant="outline" color="neutral" size="sm" :loading="loading" @click="refresh" />
      </template>
    </SharedPageHeader>

    <div v-if="loading" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
      <div v-for="i in 6" :key="i" class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-4 space-y-2.5">
        <div class="h-3 w-20 rounded bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
        <div class="h-5 w-32 rounded bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
      </div>
    </div>

    <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 animate-stagger">
      <div
        v-for="item in items"
        :key="item.label"
        class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-4 space-y-2 transition-colors hover:border-neutral-300 dark:hover:border-neutral-700"
        :class="{ 'md:col-span-2 lg:col-span-3': item.type === 'list' }"
      >
        <p class="text-[11px] font-semibold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider">{{ item.label }}</p>
        <template v-if="item.type === 'code'">
          <code v-if="item.value" class="text-[13px] font-mono text-neutral-700 dark:text-neutral-300 bg-neutral-50 dark:bg-neutral-800/50 px-2 py-0.5 rounded">{{ item.value }}</code>
          <span v-else class="text-[13px] text-neutral-400 italic">Not configured</span>
        </template>
        <template v-else-if="item.type === 'list'">
          <div class="flex flex-wrap gap-1.5">
            <UBadge v-for="v in (item.value || [])" :key="v" :label="v" variant="outline" size="sm" color="neutral" />
            <span v-if="!item.value?.length" class="text-[13px] text-neutral-400 italic">None</span>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>
