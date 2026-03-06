<script setup lang="ts">
const route = useRoute()
const api = usePulsarApi()
const tenant = route.params.tenant as string
const namespace = route.params.namespace as string

const { data: nsConfig, loading: configLoading, refresh: refreshConfig } = useRefreshable(() => api.namespaces.get(tenant, namespace))
const { data: topicList, loading: topicsLoading, refresh: refreshTopics } = useRefreshable(() => api.topics.list(tenant, namespace))

interface TopicStats {
  name: string
  shortName: string
  msgRateIn: number
  msgRateOut: number
  storageSize: number
  backlogSize: number
}

const topicStats = ref<TopicStats[]>([])
const statsLoading = ref(true)

async function fetchTopicStats() {
  if (!topicList.value?.length) {
    topicStats.value = []
    statsLoading.value = false
    return
  }
  statsLoading.value = true
  try {
    const results = await Promise.allSettled(
      topicList.value.map(async (fullName) => {
        // fullName is like "persistent://tenant/namespace/topicName"
        const shortName = fullName.split('/').pop() || fullName
        const stats = await api.topics.getStats(tenant, namespace, shortName)
        return {
          name: fullName,
          shortName,
          msgRateIn: stats.msgRateIn || 0,
          msgRateOut: stats.msgRateOut || 0,
          storageSize: stats.storageSize || 0,
          backlogSize: stats.backlogSize || 0,
        } as TopicStats
      })
    )
    topicStats.value = results
      .filter((r): r is PromiseFulfilledResult<TopicStats> => r.status === 'fulfilled')
      .map(r => r.value)
  } catch {
    topicStats.value = []
  } finally {
    statsLoading.value = false
  }
}

watch(topicList, () => fetchTopicStats(), { immediate: false })
onMounted(async () => {
  // Wait for topicList to load, then fetch stats
  const unwatch = watch(topicsLoading, (loading) => {
    if (!loading) {
      fetchTopicStats()
      unwatch()
    }
  }, { immediate: true })
})

const loading = computed(() => configLoading.value || topicsLoading.value)

async function refreshAll() {
  await Promise.all([refreshConfig(), refreshTopics()])
  await fetchTopicStats()
}

// Aggregate stats
const totalTopics = computed(() => topicList.value?.length ?? 0)
const totalStorage = computed(() => topicStats.value.reduce((sum, t) => sum + t.storageSize, 0))
const totalBacklog = computed(() => topicStats.value.reduce((sum, t) => sum + t.backlogSize, 0))
const totalMsgRateIn = computed(() => topicStats.value.reduce((sum, t) => sum + t.msgRateIn, 0))

function formatBytes(bytes: number): string {
  if (bytes >= 1_073_741_824) return `${(bytes / 1_073_741_824).toFixed(1)} GB`
  if (bytes >= 1_048_576) return `${(bytes / 1_048_576).toFixed(1)} MB`
  if (bytes >= 1_024) return `${(bytes / 1_024).toFixed(1)} KB`
  return `${bytes} B`
}

function formatRate(rate: number): string {
  if (rate >= 1_000_000) return `${(rate / 1_000_000).toFixed(1)}M`
  if (rate >= 1_000) return `${(rate / 1_000).toFixed(1)}K`
  return rate.toFixed(rate < 10 && rate !== Math.floor(rate) ? 1 : 0)
}

// Chart data
const throughputChartItems = computed(() =>
  topicStats.value
    .slice()
    .sort((a, b) => b.msgRateIn - a.msgRateIn)
    .map(t => ({
      label: t.shortName,
      value: t.msgRateIn,
      href: `/topics/${tenant}/${namespace}/${t.shortName}`,
      color: 'bg-sky-500/70',
    }))
)

const storageChartItems = computed(() =>
  topicStats.value
    .slice()
    .sort((a, b) => b.storageSize - a.storageSize)
    .map(t => ({
      label: t.shortName,
      value: t.storageSize,
      href: `/topics/${tenant}/${namespace}/${t.shortName}`,
      color: 'bg-violet-500/70',
    }))
)

const backlogChartItems = computed(() =>
  topicStats.value
    .filter(t => t.backlogSize > 0)
    .sort((a, b) => b.backlogSize - a.backlogSize)
    .map(t => ({
      label: t.shortName,
      value: t.backlogSize,
      href: `/topics/${tenant}/${namespace}/${t.shortName}`,
      color: 'bg-amber-500/70',
    }))
)

// Namespace config items (preserved from original)
const configItems = computed(() => {
  if (!nsConfig.value) return []
  const d = nsConfig.value
  return [
    { label: 'Tenant / Namespace', value: `${tenant}/${namespace}`, type: 'code' as const },
    { label: 'Replication Clusters', value: d.replication_clusters, type: 'list' as const },
    { label: 'Message TTL', value: d.message_ttl_in_seconds ? `${d.message_ttl_in_seconds}s` : 'Default', type: 'text' as const },
    { label: 'Deduplication', value: d.deduplicationEnabled ? 'Enabled' : 'Disabled', type: 'badge' as const },
    { label: 'Max Producers / Topic', value: d.max_producers_per_topic ?? 'Unlimited', type: 'number' as const },
    { label: 'Max Consumers / Topic', value: d.max_consumers_per_topic ?? 'Unlimited', type: 'number' as const },
    { label: 'Compaction Threshold', value: d.compaction_threshold ?? 'Default', type: 'text' as const },
    { label: 'Schema Validation', value: d.schema_validation_enforced ? 'Enforced' : 'Not enforced', type: 'badge' as const },
    { label: 'Persistence', value: d.persistence, type: 'json' as const, span: true },
    { label: 'Retention Policies', value: d.retention_policies, type: 'json' as const, span: true },
    { label: 'Backlog Quotas', value: d.backlog_quota_map, type: 'json' as const, span: true },
    { label: 'Bundles', value: d.bundles, type: 'json' as const, span: true },
  ]
})
</script>

<template>
  <div class="space-y-6">
    <SharedPageHeader
      :title="namespace"
      icon="i-lucide-folder-tree"
      :breadcrumbs="[
        { label: 'Namespaces', to: '/namespaces' },
        { label: tenant, to: `/tenants/${tenant}` },
        { label: namespace }
      ]"
    >
      <template #actions>
        <SharedAutoRefresh @tick="refreshAll" />
        <UButton icon="i-lucide-refresh-cw" variant="outline" color="neutral" size="sm" :loading="loading || statsLoading" @click="refreshAll" />
      </template>
    </SharedPageHeader>

    <!-- Stats Cards -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <SharedStatsCard
        label="Total Topics"
        :value="totalTopics"
        icon="i-lucide-layers"
        color="info"
        :loading="topicsLoading"
      />
      <SharedStatsCard
        label="Total Storage"
        :value="formatBytes(totalStorage)"
        icon="i-lucide-hard-drive"
        color="secondary"
        :loading="statsLoading"
      />
      <SharedStatsCard
        label="Total Backlog"
        :value="formatRate(totalBacklog)"
        icon="i-lucide-inbox"
        color="warning"
        description="Messages"
        :loading="statsLoading"
      />
      <SharedStatsCard
        label="Msg Rate In"
        :value="`${formatRate(totalMsgRateIn)} msg/s`"
        icon="i-lucide-arrow-down-to-line"
        color="success"
        :loading="statsLoading"
      />
    </div>

    <!-- Charts + Config Grid -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <!-- Charts Column -->
      <div class="space-y-6">
        <!-- Topic Throughput Chart -->
        <div class="rounded-2xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-5">
          <div class="flex items-center gap-2 mb-4">
            <UIcon name="i-lucide-activity" class="w-4 h-4 text-sky-500" />
            <h3 class="text-sm font-semibold text-neutral-700 dark:text-neutral-200">Topic Throughput</h3>
            <span class="text-[10px] text-neutral-400 ml-auto">msg/s in</span>
          </div>
          <div v-if="statsLoading" class="space-y-2">
            <div v-for="i in 4" :key="i" class="h-5 rounded bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
          </div>
          <SharedMiniBarChart
            v-else
            :items="throughputChartItems"
            unit="msg/s"
            :max-items="10"
          />
        </div>

        <!-- Topic Storage Chart -->
        <div class="rounded-2xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-5">
          <div class="flex items-center gap-2 mb-4">
            <UIcon name="i-lucide-hard-drive" class="w-4 h-4 text-violet-500" />
            <h3 class="text-sm font-semibold text-neutral-700 dark:text-neutral-200">Topic Storage</h3>
            <span class="text-[10px] text-neutral-400 ml-auto">bytes</span>
          </div>
          <div v-if="statsLoading" class="space-y-2">
            <div v-for="i in 4" :key="i" class="h-5 rounded bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
          </div>
          <SharedMiniBarChart
            v-else
            :items="storageChartItems"
            :max-items="10"
          />
        </div>

        <!-- Topic Backlog Chart (only if there's backlog) -->
        <div v-if="!statsLoading && backlogChartItems.length > 0" class="rounded-2xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-5">
          <div class="flex items-center gap-2 mb-4">
            <UIcon name="i-lucide-inbox" class="w-4 h-4 text-amber-500" />
            <h3 class="text-sm font-semibold text-neutral-700 dark:text-neutral-200">Topic Backlog</h3>
            <span class="text-[10px] text-neutral-400 ml-auto">messages</span>
          </div>
          <SharedMiniBarChart
            :items="backlogChartItems"
            :max-items="10"
          />
        </div>
      </div>

      <!-- Namespace Config Column -->
      <div>
        <SharedResourceDetail
          :title="`${tenant}/${namespace}`"
          icon="i-lucide-folder-tree"
          :loading="configLoading"
          :items="configItems"
        />
      </div>
    </div>
  </div>
</template>
