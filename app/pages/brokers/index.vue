<script setup lang="ts">
const api = usePulsarApi()

const loading = ref(false)
const refreshing = ref(false)
const brokerRows = ref<{ cluster: string; broker: string }[]>([])
const healthStatus = ref<'checking' | 'healthy' | 'unhealthy'>('checking')
const loadReport = ref<any>(null)

async function loadBrokers() {
  if (brokerRows.value.length === 0) {
    loading.value = true
  } else {
    refreshing.value = true
  }
  healthStatus.value = 'checking'
  try {
    const clusterList = await api.clusters.list().catch(() => [])
    const rows: typeof brokerRows.value = []
    for (const cluster of clusterList) {
      const brokers = await api.brokers.list(cluster).catch(() => [])
      for (const broker of brokers) {
        rows.push({ cluster, broker: typeof broker === 'string' ? broker : broker.webServiceUrl || JSON.stringify(broker) })
      }
    }
    brokerRows.value = rows
  } finally {
    loading.value = false
    refreshing.value = false
  }
}

async function checkHealth() {
  try {
    await api.brokers.health()
    healthStatus.value = 'healthy'
  } catch {
    healthStatus.value = 'unhealthy'
  }
}

async function fetchLoadReport() {
  try {
    loadReport.value = await api.brokers.getLoadReport()
  } catch {
    loadReport.value = null
  }
}

async function refreshAll() {
  await Promise.all([loadBrokers(), checkHealth(), fetchLoadReport()])
}

onMounted(refreshAll)

const columns = [
  { accessorKey: 'cluster', header: 'Cluster' },
  { accessorKey: 'broker', header: 'Broker Address' }
]

// Stats derived from load report
const totalTopics = computed(() => loadReport.value?.numTopics ?? 0)
const totalConsumers = computed(() => loadReport.value?.numConsumers ?? 0)
const totalProducers = computed(() => loadReport.value?.numProducers ?? 0)

// Resource usage from load report
const cpuUsage = computed(() => loadReport.value?.cpu?.usage ?? loadReport.value?.systemResourceUsage?.cpu?.usage ?? 0)
const cpuLimit = computed(() => loadReport.value?.cpu?.limit ?? loadReport.value?.systemResourceUsage?.cpu?.limit ?? 100)

const memoryUsed = computed(() => loadReport.value?.memory?.used ?? loadReport.value?.systemResourceUsage?.memory?.usage ?? 0)
const memoryLimit = computed(() => loadReport.value?.memory?.limit ?? loadReport.value?.systemResourceUsage?.memory?.limit ?? 1)

const bandwidthInUsage = computed(() => loadReport.value?.bandwidthIn?.usage ?? loadReport.value?.systemResourceUsage?.bandwidthIn?.usage ?? 0)
const bandwidthInLimit = computed(() => loadReport.value?.bandwidthIn?.limit ?? loadReport.value?.systemResourceUsage?.bandwidthIn?.limit ?? 1)

const bandwidthOutUsage = computed(() => loadReport.value?.bandwidthOut?.usage ?? loadReport.value?.systemResourceUsage?.bandwidthOut?.usage ?? 0)
const bandwidthOutLimit = computed(() => loadReport.value?.bandwidthOut?.limit ?? loadReport.value?.systemResourceUsage?.bandwidthOut?.limit ?? 1)

// Throughput metrics
const msgRateIn = computed(() => loadReport.value?.msgRateIn ?? 0)
const msgRateOut = computed(() => loadReport.value?.msgRateOut ?? 0)
const msgThroughputIn = computed(() => loadReport.value?.msgThroughputIn ?? 0)
const msgThroughputOut = computed(() => loadReport.value?.msgThroughputOut ?? 0)

// Bundle stats for bar chart
const bundleChartItems = computed(() => {
  const stats = loadReport.value?.bundleStats
  if (!stats || typeof stats !== 'object') return []
  return Object.entries(stats)
    .map(([name, data]: [string, any]) => ({
      label: name.length > 20 ? name.slice(0, 18) + '..' : name,
      value: data?.msgRateIn ?? 0,
      color: 'bg-primary/70'
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8)
})

function formatRate(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`
  return v.toFixed(1)
}

function formatBytes(v: number): string {
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2)} GB/s`
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)} MB/s`
  if (v >= 1_000) return `${(v / 1_000).toFixed(2)} KB/s`
  return `${v.toFixed(0)} B/s`
}
</script>

<template>
  <div class="space-y-6">
    <!-- Page Header -->
    <SharedPageHeader
      title="Brokers"
      icon="i-lucide-cpu"
      description="Active broker instances serving traffic across all clusters"
    >
      <template #actions>
        <SharedAutoRefresh @tick="refreshAll" />
        <UButton
          icon="i-lucide-refresh-cw"
          label="Refresh"
          color="neutral"
          variant="outline"
          size="sm"
          :loading="loading || refreshing"
          @click="refreshAll"
        />
      </template>
    </SharedPageHeader>

    <!-- Stats Cards Row -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
      <SharedStatsCard
        label="Brokers"
        :value="brokerRows.length"
        icon="i-lucide-cpu"
        description="Active broker instances"
        color="primary"
        :loading="loading"
      />
      <SharedStatsCard
        label="Health"
        :value="healthStatus === 'checking' ? '...' : healthStatus === 'healthy' ? 'Healthy' : 'Unhealthy'"
        :icon="healthStatus === 'healthy' ? 'i-lucide-heart-pulse' : healthStatus === 'unhealthy' ? 'i-lucide-heart-off' : 'i-lucide-loader'"
        description="Broker health check"
        :color="healthStatus === 'healthy' ? 'success' : healthStatus === 'unhealthy' ? 'error' : 'info'"
        :loading="healthStatus === 'checking'"
      />
      <SharedStatsCard
        label="Topics"
        :value="totalTopics"
        icon="i-lucide-layers"
        description="Total topics served"
        color="secondary"
        :loading="loading"
      />
      <SharedStatsCard
        label="Consumers"
        :value="totalConsumers"
        icon="i-lucide-arrow-down-to-line"
        description="Connected consumers"
        color="info"
        :loading="loading"
      />
      <SharedStatsCard
        label="Producers"
        :value="totalProducers"
        icon="i-lucide-arrow-up-from-line"
        description="Connected producers"
        color="warning"
        :loading="loading"
      />
    </div>

    <!-- Resource Usage Section -->
    <div v-if="loadReport" class="space-y-3">
      <h2 class="text-sm font-semibold text-neutral-700 dark:text-neutral-300 uppercase tracking-wider">Resource Usage</h2>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div class="rounded-2xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-5">
          <SharedProgressMetric
            label="CPU"
            :value="cpuUsage"
            :max="cpuLimit"
            unit="%"
            icon="i-lucide-cpu"
            color="bg-blue-500"
          />
        </div>
        <div class="rounded-2xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-5">
          <SharedProgressMetric
            label="Memory"
            :value="memoryUsed"
            :max="memoryLimit"
            icon="i-lucide-memory-stick"
            color="bg-violet-500"
          />
        </div>
        <div class="rounded-2xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-5">
          <SharedProgressMetric
            label="Bandwidth In"
            :value="bandwidthInUsage"
            :max="bandwidthInLimit"
            icon="i-lucide-arrow-down"
            color="bg-emerald-500"
          />
        </div>
        <div class="rounded-2xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-5">
          <SharedProgressMetric
            label="Bandwidth Out"
            :value="bandwidthOutUsage"
            :max="bandwidthOutLimit"
            icon="i-lucide-arrow-up"
            color="bg-amber-500"
          />
        </div>
      </div>
    </div>

    <!-- Broker Throughput Section -->
    <div v-if="loadReport" class="space-y-3">
      <h2 class="text-sm font-semibold text-neutral-700 dark:text-neutral-300 uppercase tracking-wider">Broker Throughput</h2>
      <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SharedStatsCard
          label="Msg Rate In"
          :value="`${formatRate(msgRateIn)} msg/s`"
          icon="i-lucide-arrow-down-right"
          description="Inbound message rate"
          color="success"
        />
        <SharedStatsCard
          label="Msg Rate Out"
          :value="`${formatRate(msgRateOut)} msg/s`"
          icon="i-lucide-arrow-up-right"
          description="Outbound message rate"
          color="info"
        />
        <SharedStatsCard
          label="Throughput In"
          :value="formatBytes(msgThroughputIn)"
          icon="i-lucide-hard-drive-download"
          description="Inbound data throughput"
          color="secondary"
        />
        <SharedStatsCard
          label="Throughput Out"
          :value="formatBytes(msgThroughputOut)"
          icon="i-lucide-hard-drive-upload"
          description="Outbound data throughput"
          color="warning"
        />
      </div>
    </div>

    <!-- Bundle Stats Section -->
    <div v-if="bundleChartItems.length > 0" class="space-y-3">
      <h2 class="text-sm font-semibold text-neutral-700 dark:text-neutral-300 uppercase tracking-wider">Top Bundles by Message Rate In</h2>
      <div class="rounded-2xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-5">
        <SharedMiniBarChart
          :items="bundleChartItems"
          unit="msg/s"
          :max-items="8"
        />
      </div>
    </div>

    <!-- Broker Table -->
    <SharedResourceList
      title="Brokers"
      icon="i-lucide-cpu"
      description="Active broker instances serving traffic"
      :columns="columns"
      :data="brokerRows"
      :loading="loading"
      :search-fields="['cluster', 'broker']"
      @refresh="refreshAll"
      @create="() => {}"
    >
      <template #broker-cell="{ row }">
        <code class="text-[13px] font-mono text-neutral-700 dark:text-neutral-300 bg-neutral-50 dark:bg-neutral-800/50 px-2 py-0.5 rounded">{{ row.original.broker }}</code>
      </template>
    </SharedResourceList>
  </div>
</template>
