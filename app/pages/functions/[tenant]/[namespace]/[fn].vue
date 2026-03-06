<script setup lang="ts">
const route = useRoute()
const api = usePulsarApi()
const toast = useToast()
const tenant = route.params.tenant as string
const namespace = route.params.namespace as string
const fn = route.params.fn as string

const { data: fnInfo, loading, refresh } = useRefreshable(() => api.functions.get(tenant, namespace, fn))
const { data: status, refresh: refreshStatus } = useRefreshable(() => api.functions.getStatus(tenant, namespace, fn))
const { data: fnStats, refresh: refreshStats } = useRefreshable(() => api.functions.getStats(tenant, namespace, fn))

function refreshAll() {
  refresh()
  refreshStatus()
  refreshStats()
}

// Running status
const isFullyRunning = computed(() => {
  if (!status.value) return false
  return status.value.numRunning === status.value.numInstances && status.value.numRunning > 0
})

const isPartiallyRunning = computed(() => {
  if (!status.value) return false
  return status.value.numRunning > 0 && status.value.numRunning < status.value.numInstances
})

const runningLabel = computed(() => {
  if (!status.value) return 'Unknown'
  if (isFullyRunning.value) return 'Running'
  if (isPartiallyRunning.value) return `Degraded (${status.value.numRunning}/${status.value.numInstances})`
  return 'Stopped'
})

// Stats helpers
const receivedTotal = computed(() => fnStats.value?.receivedTotal ?? 0)
const processedTotal = computed(() => fnStats.value?.processedSuccessfullyTotal ?? 0)
const sysExceptions = computed(() => fnStats.value?.systemExceptionsTotal ?? 0)
const userExceptions = computed(() => fnStats.value?.userExceptionsTotal ?? 0)
const avgLatency = computed(() => {
  const v = fnStats.value?.avgProcessLatency
  return v != null ? Number(v.toFixed(2)) : 0
})
const lastInvocation = computed(() => {
  const ts = fnStats.value?.lastInvocation
  if (!ts || ts === 0) return 'Never'
  return new Date(ts).toLocaleString()
})

// Success rate donut
const successRateSegments = computed(() => {
  return [
    { label: 'Processed', value: processedTotal.value, color: '#22c55e' },
    { label: 'System Errors', value: sysExceptions.value, color: '#ef4444' },
    { label: 'User Errors', value: userExceptions.value, color: '#f59e0b' },
  ]
})

const successRatePct = computed(() => {
  const total = processedTotal.value + sysExceptions.value + userExceptions.value
  if (total === 0) return '0%'
  return `${((processedTotal.value / total) * 100).toFixed(1)}%`
})

// Instance list
const instances = computed(() => {
  if (!status.value?.instances) return []
  const statsInstances = fnStats.value?.instances || []
  return status.value.instances.map((inst: any, idx: number) => {
    const si = statsInstances[idx] || {}
    return {
      instanceId: inst.instanceId,
      running: inst.status?.running ?? false,
      error: inst.status?.error || '',
      workerId: inst.status?.workerId || '',
      received: si.receivedTotal ?? inst.status?.numReceived ?? 0,
      processed: si.processedSuccessfullyTotal ?? inst.status?.numSuccessfullyProcessed ?? 0,
      sysExceptions: si.systemExceptionsTotal ?? inst.status?.numSystemExceptions ?? 0,
      userExceptions: si.userExceptionsTotal ?? inst.status?.numUserExceptions ?? 0,
      avgLatency: inst.status?.averageLatency ?? si.avgProcessLatency ?? 0,
      lastInvocation: inst.status?.lastInvocationTime,
    }
  })
})

// Config items
const configItems = computed(() => {
  if (!fnInfo.value) return []
  const f = fnInfo.value
  return [
    { label: 'Class Name', value: f.className },
    { label: 'Runtime', value: f.runtime },
    { label: 'Parallelism', value: f.parallelism },
    { label: 'Input Topics', value: Array.isArray(f.inputs) ? f.inputs.join(', ') : (f.inputs || 'N/A') },
    { label: 'Output Topic', value: f.output || 'N/A' },
    { label: 'Log Topic', value: f.logTopic || 'N/A' },
    { label: 'Processing Guarantees', value: f.processingGuarantees || 'N/A' },
  ]
})

const hasUserConfig = computed(() => {
  if (!fnInfo.value?.userConfig) return false
  return Object.keys(fnInfo.value.userConfig).length > 0
})

function formatNumber(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`
  return String(v)
}

async function doAction(action: 'start' | 'stop' | 'restart') {
  try {
    await api.functions[action](tenant, namespace, fn)
    toast.add({ title: `Function ${action}ed`, color: 'success', icon: 'i-lucide-check-circle' })
    refreshAll()
  } catch (e: any) {
    toast.add({ title: `Failed to ${action}`, description: e?.data?.reason || e?.message, color: 'error' })
  }
}
</script>

<template>
  <div class="space-y-6">
    <!-- Page Header with actions -->
    <SharedPageHeader
      :title="fn"
      icon="i-lucide-workflow"
      :breadcrumbs="[
        { label: 'Functions', to: '/functions' },
        { label: tenant },
        { label: namespace },
        { label: fn }
      ]"
    >
      <template #actions>
        <div class="flex items-center gap-2">
          <SharedAutoRefresh @tick="refreshAll" />
          <UButton label="Start" icon="i-lucide-play" color="success" variant="outline" size="sm" @click="doAction('start')" />
          <UButton label="Stop" icon="i-lucide-square" color="warning" variant="outline" size="sm" @click="doAction('stop')" />
          <UButton label="Restart" icon="i-lucide-rotate-cw" color="info" variant="outline" size="sm" @click="doAction('restart')" />
        </div>
      </template>
    </SharedPageHeader>

    <!-- Running Status Banner -->
    <div
      v-if="status"
      class="flex items-center gap-3 px-4 py-3 rounded-xl border"
      :class="{
        'bg-green-50 dark:bg-green-500/10 border-green-200 dark:border-green-800/50': isFullyRunning,
        'bg-yellow-50 dark:bg-yellow-500/10 border-yellow-200 dark:border-yellow-800/50': isPartiallyRunning,
        'bg-red-50 dark:bg-red-500/10 border-red-200 dark:border-red-800/50': !isFullyRunning && !isPartiallyRunning,
      }"
    >
      <span
        class="flex h-3 w-3 rounded-full"
        :class="{
          'bg-green-500': isFullyRunning,
          'bg-yellow-500': isPartiallyRunning,
          'bg-red-500': !isFullyRunning && !isPartiallyRunning,
        }"
      >
        <span
          v-if="isFullyRunning"
          class="absolute inline-flex h-3 w-3 rounded-full opacity-75 animate-ping bg-green-400"
        />
      </span>
      <span
        class="text-sm font-semibold"
        :class="{
          'text-green-700 dark:text-green-400': isFullyRunning,
          'text-yellow-700 dark:text-yellow-400': isPartiallyRunning,
          'text-red-700 dark:text-red-400': !isFullyRunning && !isPartiallyRunning,
        }"
      >
        {{ runningLabel }}
      </span>
      <span class="text-xs text-neutral-500 dark:text-neutral-400">
        {{ status.numRunning ?? 0 }} / {{ status.numInstances ?? 0 }} instances
      </span>
    </div>

    <!-- Stats Cards -->
    <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
      <SharedStatsCard
        label="Received"
        :value="formatNumber(receivedTotal)"
        icon="i-lucide-inbox"
        color="info"
        :loading="loading"
      />
      <SharedStatsCard
        label="Processed"
        :value="formatNumber(processedTotal)"
        icon="i-lucide-check-circle"
        color="success"
        :loading="loading"
      />
      <SharedStatsCard
        label="System Errors"
        :value="formatNumber(sysExceptions)"
        icon="i-lucide-alert-triangle"
        :color="sysExceptions > 0 ? 'error' : 'secondary'"
        :loading="loading"
      />
      <SharedStatsCard
        label="User Errors"
        :value="formatNumber(userExceptions)"
        icon="i-lucide-alert-circle"
        :color="userExceptions > 0 ? 'warning' : 'secondary'"
        :loading="loading"
      />
      <SharedStatsCard
        label="Avg Latency"
        :value="`${avgLatency} ms`"
        icon="i-lucide-timer"
        color="info"
        :loading="loading"
      />
      <SharedStatsCard
        label="Last Invocation"
        :value="lastInvocation"
        icon="i-lucide-clock"
        color="secondary"
        :loading="loading"
      />
    </div>

    <!-- Success Rate Donut + Instance Health -->
    <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <!-- Success Rate Donut -->
      <div class="rounded-2xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-6 flex flex-col items-center justify-center">
        <h3 class="text-sm font-semibold text-neutral-700 dark:text-neutral-300 mb-4">Success Rate</h3>
        <SharedDonutChart
          v-if="fnStats"
          :segments="successRateSegments"
          :size="140"
          :thickness="16"
          center-label="Success"
          :center-value="successRatePct"
        />
        <div v-else class="flex items-center justify-center h-36">
          <span class="text-sm text-neutral-400">No data yet</span>
        </div>
      </div>

      <!-- Instance Health -->
      <div class="lg:col-span-2 rounded-2xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-6">
        <h3 class="text-sm font-semibold text-neutral-700 dark:text-neutral-300 mb-4">Instance Health</h3>
        <div v-if="instances.length" class="space-y-3">
          <div
            v-for="inst in instances"
            :key="inst.instanceId"
            class="flex items-center gap-4 rounded-xl border px-4 py-3"
            :class="{
              'border-green-200/60 dark:border-green-800/40 bg-green-50/50 dark:bg-green-500/5': inst.running,
              'border-red-200/60 dark:border-red-800/40 bg-red-50/50 dark:bg-red-500/5': !inst.running,
            }"
          >
            <!-- Status indicator -->
            <span
              class="flex-shrink-0 w-2.5 h-2.5 rounded-full"
              :class="inst.running ? 'bg-green-500' : 'bg-red-500'"
            />

            <!-- Instance ID -->
            <div class="flex-shrink-0 w-24">
              <span class="text-xs text-neutral-400">Instance</span>
              <p class="text-sm font-semibold text-neutral-800 dark:text-neutral-200">#{{ inst.instanceId }}</p>
            </div>

            <!-- Status label -->
            <div class="flex-shrink-0 w-20">
              <span
                class="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold"
                :class="inst.running
                  ? 'bg-green-100 dark:bg-green-500/20 text-green-700 dark:text-green-400'
                  : 'bg-red-100 dark:bg-red-500/20 text-red-700 dark:text-red-400'"
              >
                {{ inst.running ? 'Running' : 'Stopped' }}
              </span>
            </div>

            <!-- Metrics -->
            <div class="flex-1 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <span class="text-[10px] text-neutral-400 uppercase tracking-wider">Received</span>
                <p class="text-sm font-semibold tabular-nums text-neutral-800 dark:text-neutral-200">{{ formatNumber(inst.received) }}</p>
              </div>
              <div>
                <span class="text-[10px] text-neutral-400 uppercase tracking-wider">Processed</span>
                <p class="text-sm font-semibold tabular-nums text-neutral-800 dark:text-neutral-200">{{ formatNumber(inst.processed) }}</p>
              </div>
              <div>
                <span class="text-[10px] text-neutral-400 uppercase tracking-wider">Errors</span>
                <p class="text-sm font-semibold tabular-nums" :class="(inst.sysExceptions + inst.userExceptions) > 0 ? 'text-red-600 dark:text-red-400' : 'text-neutral-800 dark:text-neutral-200'">
                  {{ formatNumber(inst.sysExceptions + inst.userExceptions) }}
                </p>
              </div>
              <div>
                <span class="text-[10px] text-neutral-400 uppercase tracking-wider">Latency</span>
                <p class="text-sm font-semibold tabular-nums text-neutral-800 dark:text-neutral-200">{{ Number(inst.avgLatency).toFixed(1) }} ms</p>
              </div>
            </div>

            <!-- Worker ID -->
            <div v-if="inst.workerId" class="hidden xl:block flex-shrink-0">
              <span class="text-[10px] text-neutral-400">Worker</span>
              <p class="text-xs font-mono text-neutral-500 dark:text-neutral-400 truncate max-w-[140px]">{{ inst.workerId }}</p>
            </div>
          </div>
        </div>
        <div v-else class="flex items-center justify-center h-24">
          <span class="text-sm text-neutral-400">No instance data available</span>
        </div>
      </div>
    </div>

    <!-- Function Configuration -->
    <div class="rounded-2xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-6">
      <h3 class="text-sm font-semibold text-neutral-700 dark:text-neutral-300 mb-4 flex items-center gap-2">
        <UIcon name="i-lucide-settings" class="w-4 h-4 text-neutral-400" />
        Function Configuration
      </h3>
      <div v-if="fnInfo" class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-4">
        <div v-for="item in configItems" :key="item.label">
          <span class="text-[11px] font-medium text-neutral-400 uppercase tracking-wider">{{ item.label }}</span>
          <p class="mt-0.5 text-sm text-neutral-800 dark:text-neutral-200 font-mono break-all">{{ item.value }}</p>
        </div>
      </div>
      <div v-else class="h-20 flex items-center justify-center">
        <span class="text-sm text-neutral-400">Loading configuration...</span>
      </div>
    </div>

    <!-- User Config -->
    <SharedJsonViewer
      v-if="hasUserConfig"
      :data="fnInfo!.userConfig"
      title="User Config"
      :collapsed="false"
    />

    <!-- Raw Data (collapsible) -->
    <SharedJsonViewer v-if="status" :data="status" title="Raw Runtime Status" :collapsed="true" />
    <SharedJsonViewer v-if="fnStats" :data="fnStats" title="Raw Statistics" :collapsed="true" />
  </div>
</template>
