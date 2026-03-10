<script setup lang="ts">
const api = usePulsarApi()
const pool = useConcurrencyPool(20)

const loading = ref(true)
const refreshing = ref(false)
const stats = reactive({
  clusters: 0,
  tenants: 0,
  namespaces: 0,
  topics: 0,
  brokerCount: 0,
})

// System health
const brokerHealthy = ref<boolean | null>(null)
const loadReport = ref<any>(null)

// Topic-level data for charts
const topicStats = ref<{
  name: string
  tenant: string
  namespace: string
  msgRateIn: number
  msgRateOut: number
  storageSize: number
  backlog: number
  subscriptions: number
  publishers: number
}[]>([])

const tenantDetails = ref<{ name: string; namespaces: number; topics: number; allowedClusters: string[] }[]>([])

// Polling history for sparklines (collected every refresh)
const rateHistory = ref<number[]>([])
const backlogHistory = ref<number[]>([])

async function loadDashboard() {
  const isFirst = stats.clusters === 0 && stats.tenants === 0
  if (isFirst) loading.value = true
  else refreshing.value = true
  try {
    const [clusterList, tenantList] = await Promise.all([
      api.clusters.list().catch(() => []),
      api.tenants.list().catch(() => []),
    ])
    stats.clusters = clusterList.length
    stats.tenants = tenantList.length

    // Broker health + load
    if (clusterList.length) {
      const [brokers, health, load] = await Promise.all([
        api.brokers.list(clusterList[0]!).catch(() => []),
        api.brokers.health().then(() => true).catch(() => false),
        api.brokers.getLoadReport().catch(() => null),
      ])
      stats.brokerCount = brokers.length
      brokerHealthy.value = health
      loadReport.value = load
    }

    // Namespace & topic data — fetch all tenants in parallel
    const tenantInfo: typeof tenantDetails.value = []
    const allTopics: typeof topicStats.value = []
    let nsCount = 0
    let tCount = 0

    await pool.all(tenantList.map((tenant: string) => async () => {
      const [nsList, tenantData] = await Promise.all([
        api.namespaces.list(tenant).catch(() => []),
        api.tenants.get(tenant).catch(() => null),
      ])
      nsCount += nsList.length
      let tenantTopicCount = 0

      // Fetch topics per namespace in parallel
      await pool.all(nsList.map((ns: string) => async () => {
        const nsName = ns.includes('/') ? ns.split('/').pop()! : ns
        const topicList = await api.topics.list(tenant, nsName).catch(() => [])
        tCount += topicList.length
        tenantTopicCount += topicList.length

        // Get stats for top topics only (limit per namespace for dashboard)
        await pool.all(topicList.slice(0, 10).map((t: string) => async () => {
          const topicName = t.split('/').pop() || t
          try {
            const s = await api.topics.getStats(tenant, nsName, topicName)
            allTopics.push({
              name: topicName,
              tenant,
              namespace: nsName,
              msgRateIn: s.msgRateIn ?? 0,
              msgRateOut: s.msgRateOut ?? 0,
              storageSize: s.storageSize ?? 0,
              backlog: s.backlogSize ?? 0,
              subscriptions: Object.keys(s.subscriptions || {}).length,
              publishers: s.publishers?.length ?? 0,
            })
          } catch { /* skip */ }
        }))
      }))

      tenantInfo.push({
        name: tenant,
        namespaces: nsList.length,
        topics: tenantTopicCount,
        allowedClusters: tenantData?.allowedClusters || [],
      })
    }))

    stats.namespaces = nsCount
    stats.topics = tCount
    topicStats.value = allTopics
    tenantDetails.value = tenantInfo

    // Update sparkline history
    const totalIn = allTopics.reduce((s, t) => s + t.msgRateIn, 0)
    const totalBacklog = allTopics.reduce((s, t) => s + t.backlog, 0)
    rateHistory.value = [...rateHistory.value.slice(-11), totalIn]
    backlogHistory.value = [...backlogHistory.value.slice(-11), totalBacklog]
  } catch {
    // silent
  } finally {
    loading.value = false
    refreshing.value = false
  }
}

onMounted(loadDashboard)

// Derived chart data
const topByThroughput = computed(() =>
  [...topicStats.value]
    .sort((a, b) => (b.msgRateIn + b.msgRateOut) - (a.msgRateIn + a.msgRateOut))
    .slice(0, 6)
    .map(t => ({
      label: t.name,
      value: t.msgRateIn + t.msgRateOut,
      href: `/topics/${t.tenant}/${t.namespace}/${t.name}`,
      color: 'bg-green-500/70',
    }))
)

const topByBacklog = computed(() =>
  [...topicStats.value]
    .filter(t => t.backlog > 0)
    .sort((a, b) => b.backlog - a.backlog)
    .slice(0, 6)
    .map(t => ({
      label: t.name,
      value: t.backlog,
      href: `/topics/${t.tenant}/${t.namespace}/${t.name}`,
      color: 'bg-amber-500/70',
    }))
)

const topByStorage = computed(() =>
  [...topicStats.value]
    .sort((a, b) => b.storageSize - a.storageSize)
    .slice(0, 6)
    .map(t => ({
      label: t.name,
      value: t.storageSize,
      href: `/topics/${t.tenant}/${t.namespace}/${t.name}`,
      color: 'bg-blue-500/70',
    }))
)

const storageDonut = computed(() => {
  const byTenant = new Map<string, number>()
  topicStats.value.forEach(t => {
    byTenant.set(t.tenant, (byTenant.get(t.tenant) || 0) + t.storageSize)
  })
  const colors = ['#22c55e', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4']
  return Array.from(byTenant.entries()).map(([label, value], i) => ({
    label,
    value,
    color: colors[i % colors.length],
  }))
})

const totalStorage = computed(() => {
  const bytes = topicStats.value.reduce((s, t) => s + t.storageSize, 0)
  if (bytes >= 1_000_000_000) return `${(bytes / 1_000_000_000).toFixed(1)} GB`
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`
  return `${(bytes / 1_000).toFixed(1)} KB`
})

const totalMsgRate = computed(() => {
  const rate = topicStats.value.reduce((s, t) => s + t.msgRateIn, 0)
  return rate.toFixed(1)
})

const totalBacklog = computed(() => {
  const bl = topicStats.value.reduce((s, t) => s + t.backlog, 0)
  if (bl >= 1_000_000) return `${(bl / 1_000_000).toFixed(1)}M`
  if (bl >= 1_000) return `${(bl / 1_000).toFixed(1)}K`
  return String(bl)
})

// Load report computed
const cpuPct = computed(() => {
  if (!loadReport.value) return null
  return loadReport.value.cpu?.usage ?? loadReport.value.systemResourceUsage?.cpu?.usage ?? null
})
const memoryMB = computed(() => {
  if (!loadReport.value) return null
  const direct = loadReport.value.memory
  if (direct) return { used: direct.used ?? 0, max: direct.limit ?? direct.max ?? 0 }
  const jvm = loadReport.value.systemResourceUsage?.memory
  if (jvm) return { used: jvm.usage ?? 0, max: jvm.limit ?? 0 }
  return null
})
const bandwidthIn = computed(() => {
  if (!loadReport.value) return null
  return loadReport.value.bandwidthIn?.usage ?? loadReport.value.systemResourceUsage?.bandwidthIn?.usage ?? null
})
const bandwidthOut = computed(() => {
  if (!loadReport.value) return null
  return loadReport.value.bandwidthOut?.usage ?? loadReport.value.systemResourceUsage?.bandwidthOut?.usage ?? null
})
const msgRateFromBroker = computed(() => loadReport.value?.msgRateIn ?? null)
const msgThroughputFromBroker = computed(() => loadReport.value?.msgThroughputIn ?? null)

const tenantColumns = [
  { accessorKey: 'name', header: 'Tenant' },
  { accessorKey: 'namespaces', header: 'Namespaces' },
  { accessorKey: 'topics', header: 'Topics' },
  { accessorKey: 'allowedClusters', header: 'Clusters' },
]
</script>

<template>
  <div class="space-y-8 relative">
    <!-- Refresh progress bar -->
    <div v-if="refreshing" class="absolute top-0 left-0 right-0 h-0.5 z-10 overflow-hidden rounded-full">
      <div class="h-full bg-primary/60 animate-progress-bar" />
    </div>

    <SharedPageHeader
      title="Overview"
      description="Apache Pulsar cluster at a glance"
      icon="i-lucide-layout-dashboard"
    >
      <template #actions>
        <SharedAutoRefresh @tick="loadDashboard" />
        <UButton icon="i-lucide-refresh-cw" variant="outline" color="neutral" size="sm" :loading="loading || refreshing" @click="loadDashboard" />
      </template>
    </SharedPageHeader>

    <!-- ===== Quick Stats ===== -->
    <div class="grid grid-cols-2 lg:grid-cols-5 gap-3 animate-stagger">
      <SharedStatsCard label="Clusters" :value="stats.clusters" icon="i-lucide-server" :loading="loading" color="primary" />
      <SharedStatsCard label="Brokers" :value="stats.brokerCount" icon="i-lucide-cpu" :loading="loading" color="info" />
      <SharedStatsCard label="Tenants" :value="stats.tenants" icon="i-lucide-building-2" :loading="loading" color="secondary" />
      <SharedStatsCard label="Namespaces" :value="stats.namespaces" icon="i-lucide-folder-tree" :loading="loading" color="warning" />
      <SharedStatsCard label="Topics" :value="stats.topics" icon="i-lucide-message-square" :loading="loading" color="success" />
    </div>

    <!-- ===== Key Metrics Row ===== -->
    <div v-if="!loading && topicStats.length" class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <!-- Total Rate -->
      <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-5">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Msg Rate In</p>
            <p class="text-2xl font-semibold tabular-nums text-slate-900 dark:text-white mt-1">{{ totalMsgRate }}<span class="text-sm font-normal text-slate-400 ml-1">/s</span></p>
          </div>
          <div class="w-10 h-10 rounded-xl bg-green-50 dark:bg-green-500/10 flex items-center justify-center">
            <UIcon name="i-lucide-activity" class="w-5 h-5 text-green-600 dark:text-green-400" />
          </div>
        </div>
        <SharedSparkArea v-if="rateHistory.length >= 2" :values="rateHistory" color="var(--color-green-500)" :width="220" :height="32" />
        <div v-else class="h-8 flex items-center">
          <span class="text-[10px] text-slate-400">Collecting data...</span>
        </div>
      </div>

      <!-- Total Backlog -->
      <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-5">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Total Backlog</p>
            <p class="text-2xl font-semibold tabular-nums text-slate-900 dark:text-white mt-1">{{ totalBacklog }}</p>
          </div>
          <div class="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-500/10 flex items-center justify-center">
            <UIcon name="i-lucide-layers" class="w-5 h-5 text-amber-600 dark:text-amber-400" />
          </div>
        </div>
        <SharedSparkArea v-if="backlogHistory.length >= 2" :values="backlogHistory" color="var(--color-amber-500)" :width="220" :height="32" />
        <div v-else class="h-8 flex items-center">
          <span class="text-[10px] text-slate-400">Collecting data...</span>
        </div>
      </div>

      <!-- Storage Distribution -->
      <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-5 flex items-center gap-5">
        <SharedDonutChart
          v-if="storageDonut.length"
          :segments="storageDonut"
          :size="90"
          :thickness="10"
          :center-value="totalStorage"
          center-label="Storage"
        />
        <div v-else class="flex-1 text-center">
          <p class="text-xs text-slate-400">No storage data</p>
        </div>
      </div>
    </div>

    <!-- Skeleton for metrics row -->
    <div v-if="loading" class="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div v-for="i in 3" :key="i" class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-5 space-y-3">
        <div class="h-3 w-20 rounded bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
        <div class="h-8 w-28 rounded bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
        <div class="h-8 w-full rounded bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
      </div>
    </div>

    <!-- ===== Topic Charts ===== -->
    <div v-if="!loading && topicStats.length" class="grid grid-cols-1 lg:grid-cols-3 gap-5">
      <!-- Throughput -->
      <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 overflow-hidden">
        <div class="px-5 py-3.5 border-b border-neutral-200/60 dark:border-neutral-800/60 flex items-center gap-2">
          <UIcon name="i-lucide-activity" class="w-4 h-4 text-green-500" />
          <h2 class="text-sm font-semibold text-neutral-900 dark:text-white">Top Throughput</h2>
          <span class="text-[10px] text-slate-400 ml-auto">msg/s</span>
        </div>
        <div class="p-4">
          <SharedMiniBarChart :items="topByThroughput" unit="/s" />
        </div>
      </div>

      <!-- Backlog -->
      <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 overflow-hidden">
        <div class="px-5 py-3.5 border-b border-neutral-200/60 dark:border-neutral-800/60 flex items-center gap-2">
          <UIcon name="i-lucide-layers" class="w-4 h-4 text-amber-500" />
          <h2 class="text-sm font-semibold text-neutral-900 dark:text-white">Backlog by Topic</h2>
          <span class="text-[10px] text-slate-400 ml-auto">messages</span>
        </div>
        <div class="p-4">
          <SharedMiniBarChart :items="topByBacklog" />
          <p v-if="!topByBacklog.length" class="text-xs text-slate-400 text-center py-4">No backlog - all caught up</p>
        </div>
      </div>

      <!-- Storage -->
      <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 overflow-hidden">
        <div class="px-5 py-3.5 border-b border-neutral-200/60 dark:border-neutral-800/60 flex items-center gap-2">
          <UIcon name="i-lucide-hard-drive" class="w-4 h-4 text-blue-500" />
          <h2 class="text-sm font-semibold text-neutral-900 dark:text-white">Storage by Topic</h2>
          <span class="text-[10px] text-slate-400 ml-auto">bytes</span>
        </div>
        <div class="p-4">
          <SharedMiniBarChart :items="topByStorage" />
        </div>
      </div>
    </div>

    <!-- ===== System Health ===== -->
    <div class="space-y-4">
      <div class="flex items-center gap-2">
        <UIcon name="i-lucide-heart-pulse" class="w-4.5 h-4.5 text-slate-400" />
        <h2 class="text-base font-semibold text-neutral-900 dark:text-white">System Health</h2>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <!-- Broker Status -->
        <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-5 space-y-3">
          <div class="flex items-center justify-between">
            <p class="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Broker Status</p>
            <span
              class="w-2.5 h-2.5 rounded-full"
              :class="brokerHealthy === true ? 'bg-green-500 animate-pulse-dot' : brokerHealthy === false ? 'bg-red-500' : 'bg-slate-300 dark:bg-slate-600'"
            />
          </div>
          <p v-if="loading" class="h-6 w-16 rounded bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
          <p v-else class="text-lg font-semibold" :class="brokerHealthy ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'">
            {{ brokerHealthy === true ? 'Healthy' : brokerHealthy === false ? 'Unhealthy' : 'Unknown' }}
          </p>
          <p class="text-[11px] text-slate-400">{{ stats.brokerCount }} broker{{ stats.brokerCount !== 1 ? 's' : '' }} active</p>
        </div>

        <!-- CPU Usage (from load report) -->
        <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-5 space-y-3">
          <p class="text-[11px] font-semibold uppercase tracking-wider text-slate-400">CPU Usage</p>
          <template v-if="loading">
            <div class="h-6 w-16 rounded bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
          </template>
          <template v-else-if="cpuPct !== null">
            <p class="text-lg font-semibold tabular-nums text-slate-900 dark:text-white">{{ (Number(cpuPct) * 100).toFixed(1) }}%</p>
            <SharedProgressMetric label="CPU" :value="Number(cpuPct) * 100" :max="100" color="bg-sky-500" />
          </template>
          <template v-else>
            <p class="text-sm text-slate-400">N/A</p>
            <p class="text-[10px] text-slate-400">Load report not available</p>
          </template>
        </div>

        <!-- Memory -->
        <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-5 space-y-3">
          <p class="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Memory</p>
          <template v-if="loading">
            <div class="h-6 w-16 rounded bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
          </template>
          <template v-else-if="memoryMB">
            <p class="text-lg font-semibold tabular-nums text-slate-900 dark:text-white">
              {{ memoryMB.max > 0 ? `${((memoryMB.used / memoryMB.max) * 100).toFixed(0)}%` : `${memoryMB.used} MB` }}
            </p>
            <SharedProgressMetric v-if="memoryMB.max > 0" label="Memory" :value="memoryMB.used" :max="memoryMB.max" unit="MB" color="bg-violet-500" />
          </template>
          <template v-else>
            <p class="text-sm text-slate-400">N/A</p>
            <p class="text-[10px] text-slate-400">Load report not available</p>
          </template>
        </div>

        <!-- Bandwidth -->
        <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-5 space-y-3">
          <p class="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Bandwidth</p>
          <template v-if="loading">
            <div class="h-6 w-16 rounded bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
          </template>
          <template v-else-if="bandwidthIn !== null || bandwidthOut !== null">
            <div class="flex items-center gap-3">
              <div class="flex items-center gap-1">
                <UIcon name="i-lucide-arrow-down" class="w-3 h-3 text-green-500" />
                <span class="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{{ bandwidthIn !== null ? `${(Number(bandwidthIn) / 1024 / 1024).toFixed(1)} Mbps` : 'N/A' }}</span>
              </div>
              <div class="flex items-center gap-1">
                <UIcon name="i-lucide-arrow-up" class="w-3 h-3 text-blue-500" />
                <span class="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{{ bandwidthOut !== null ? `${(Number(bandwidthOut) / 1024 / 1024).toFixed(1)} Mbps` : 'N/A' }}</span>
              </div>
            </div>
            <div class="flex items-center gap-2 text-[10px] text-slate-400">
              <span>Inbound / Outbound</span>
            </div>
          </template>
          <template v-else>
            <p class="text-sm text-slate-400">N/A</p>
            <p class="text-[10px] text-slate-400">Load report not available</p>
          </template>
        </div>
      </div>

      <!-- Broker-level metrics from load report -->
      <div v-if="loadReport && !loading" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <div v-if="msgRateFromBroker !== null" class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-4 flex items-center gap-3">
          <div class="w-9 h-9 rounded-lg bg-green-50 dark:bg-green-500/10 flex items-center justify-center flex-shrink-0">
            <UIcon name="i-lucide-arrow-down-right" class="w-4 h-4 text-green-600 dark:text-green-400" />
          </div>
          <div>
            <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Broker Msg Rate In</p>
            <p class="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{{ Number(msgRateFromBroker).toFixed(1) }} msg/s</p>
          </div>
        </div>
        <div v-if="msgThroughputFromBroker !== null" class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-4 flex items-center gap-3">
          <div class="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-500/10 flex items-center justify-center flex-shrink-0">
            <UIcon name="i-lucide-gauge" class="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <div>
            <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Broker Throughput In</p>
            <p class="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{{ (Number(msgThroughputFromBroker) / 1024).toFixed(1) }} KB/s</p>
          </div>
        </div>
        <div v-if="loadReport.numTopics" class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-4 flex items-center gap-3">
          <div class="w-9 h-9 rounded-lg bg-amber-50 dark:bg-amber-500/10 flex items-center justify-center flex-shrink-0">
            <UIcon name="i-lucide-message-square" class="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div>
            <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Broker Topics</p>
            <p class="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{{ loadReport.numTopics }}</p>
          </div>
        </div>
        <div v-if="loadReport.numBundles" class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-4 flex items-center gap-3">
          <div class="w-9 h-9 rounded-lg bg-violet-50 dark:bg-violet-500/10 flex items-center justify-center flex-shrink-0">
            <UIcon name="i-lucide-package" class="w-4 h-4 text-violet-600 dark:text-violet-400" />
          </div>
          <div>
            <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Bundles</p>
            <p class="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{{ loadReport.numBundles }}</p>
          </div>
        </div>
      </div>
    </div>

    <!-- ===== Tenants Table ===== -->
    <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 overflow-hidden">
        <div class="flex items-center justify-between px-5 py-3.5 border-b border-neutral-200/60 dark:border-neutral-800/60">
          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-building-2" class="w-4 h-4 text-neutral-400" />
            <h2 class="text-sm font-semibold text-neutral-900 dark:text-white">Tenants</h2>
          </div>
          <NuxtLink to="/tenants" class="text-xs text-primary hover:underline font-medium">View all</NuxtLink>
        </div>
        <UTable :data="tenantDetails" :columns="tenantColumns" :loading="loading" class="w-full">
          <template #name-cell="{ row }">
            <NuxtLink :to="`/tenants/${row.original.name}`" class="text-primary hover:underline text-sm font-medium">
              {{ row.original.name }}
            </NuxtLink>
          </template>
          <template #topics-cell="{ row }">
            <span class="tabular-nums">{{ row.original.topics }}</span>
          </template>
          <template #allowedClusters-cell="{ row }">
            <div class="flex gap-1">
              <UBadge v-for="c in row.original.allowedClusters" :key="c" :label="c" variant="outline" size="xs" color="neutral" />
            </div>
          </template>
          <template #empty>
            <div class="py-8 text-center text-sm text-neutral-500">No tenants found</div>
          </template>
        </UTable>
      </div>

      <!-- Topic Activity Summary -->
      <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 overflow-hidden">
        <div class="flex items-center justify-between px-5 py-3.5 border-b border-neutral-200/60 dark:border-neutral-800/60">
          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-message-square" class="w-4 h-4 text-neutral-400" />
            <h2 class="text-sm font-semibold text-neutral-900 dark:text-white">Topics</h2>
            <UBadge v-if="topicStats.length" :label="String(topicStats.length)" variant="subtle" color="neutral" size="xs" />
          </div>
          <NuxtLink to="/topics" class="text-xs text-primary hover:underline font-medium">View all</NuxtLink>
        </div>
        <div v-if="loading" class="p-5 space-y-3">
          <div v-for="i in 4" :key="i" class="h-8 rounded bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
        </div>
        <div v-else-if="topicStats.length" class="divide-y divide-neutral-200/40 dark:divide-neutral-800/40">
          <NuxtLink
            v-for="t in topicStats.slice(0, 8)"
            :key="t.name"
            :to="`/topics/${t.tenant}/${t.namespace}/${t.name}`"
            class="flex items-center gap-3 px-5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/20 transition-colors"
          >
            <span class="w-1.5 h-1.5 rounded-full flex-shrink-0" :class="t.msgRateIn > 0 ? 'bg-green-500 animate-pulse-dot' : 'bg-slate-300 dark:bg-slate-600'" />
            <div class="flex-1 min-w-0">
              <p class="text-sm font-medium text-slate-700 dark:text-slate-200 truncate">{{ t.name }}</p>
              <p class="text-[10px] text-slate-400">{{ t.tenant }}/{{ t.namespace }}</p>
            </div>
            <div class="flex items-center gap-4 text-[11px] tabular-nums flex-shrink-0">
              <span class="text-green-600 dark:text-green-400">{{ t.msgRateIn.toFixed(1) }}/s</span>
              <span v-if="t.backlog > 0" class="text-amber-600 dark:text-amber-400">{{ t.backlog }} lag</span>
              <span class="text-slate-400">{{ t.subscriptions }} sub</span>
            </div>
          </NuxtLink>
        </div>
        <div v-else class="py-8 text-center text-sm text-neutral-500">No topics found</div>
      </div>
    </div>
  </div>
</template>
