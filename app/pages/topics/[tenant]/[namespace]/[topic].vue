<script setup lang="ts">
const route = useRoute()
const api = usePulsarApi()
const toast = useToast()
const tenant = route.params.tenant as string
const namespace = route.params.namespace as string
const topic = route.params.topic as string

const { data: stats, loading, refresh } = useRefreshable(() => api.topics.getStats(tenant, namespace, topic))
const { data: subscriptions, refresh: refreshSubs } = useRefreshable(() => api.topics.getSubscriptions(tenant, namespace, topic))
const { data: internalStats, refresh: refreshInternal } = useRefreshable(() => api.topics.getInternalStats(tenant, namespace, topic))

const activeTab = ref('overview')

// ===== Rate history (auto-poll every 5s) =====
const rateInHistory = ref<number[]>([])
const rateOutHistory = ref<number[]>([])
const throughputInHistory = ref<number[]>([])
const throughputOutHistory = ref<number[]>([])
const backlogHistory = ref<number[]>([])
const MAX_POINTS = 30

function recordHistory() {
  if (!stats.value) return
  const s = stats.value
  rateInHistory.value = [...rateInHistory.value.slice(-(MAX_POINTS - 1)), s.msgRateIn ?? 0]
  rateOutHistory.value = [...rateOutHistory.value.slice(-(MAX_POINTS - 1)), s.msgRateOut ?? 0]
  throughputInHistory.value = [...throughputInHistory.value.slice(-(MAX_POINTS - 1)), (s.msgThroughputIn ?? 0) / 1024]
  throughputOutHistory.value = [...throughputOutHistory.value.slice(-(MAX_POINTS - 1)), (s.msgThroughputOut ?? 0) / 1024]
  backlogHistory.value = [...backlogHistory.value.slice(-(MAX_POINTS - 1)), s.backlogSize ?? 0]
}

watch(stats, () => {
  recordHistory()
}, { immediate: true })

async function onAutoRefresh() {
  await refreshAll()
}

// ===== Subscription charts =====
const subBacklogItems = computed(() => {
  if (!stats.value?.subscriptions) return []
  const subs = stats.value.subscriptions as Record<string, any>
  return Object.entries(subs).map(([name, sub]) => ({
    label: name, value: sub.msgBacklog ?? 0, color: 'bg-red-400/80',
  }))
})

const subThroughputItems = computed(() => {
  if (!stats.value?.subscriptions) return []
  const subs = stats.value.subscriptions as Record<string, any>
  return Object.entries(subs).map(([name, sub]) => ({
    label: name, value: sub.msgRateOut ?? 0, color: 'bg-blue-400/80',
  }))
})

// Publisher rate history tracking (peak rates survive between polls)
const publisherPeakRates = ref<Record<string, number>>({})

function trackPublisherHistory() {
  if (!stats.value?.publishers?.length) return
  for (const pub of stats.value.publishers) {
    const key = pub.producerName || pub.producerId || 'unknown'
    const rate = pub.msgRateIn ?? 0
    publisherPeakRates.value[key] = Math.max(publisherPeakRates.value[key] ?? 0, rate)
  }
}

watch(stats, () => trackPublisherHistory())


// ===== Consumers (aggregated from all subscriptions) =====
const allConsumers = computed(() => {
  if (!stats.value?.subscriptions) return []
  const subs = stats.value.subscriptions as Record<string, any>
  const consumers: { consumerName: string; subscription: string; address: string; connectedSince: string; msgRateOut: number; msgThroughputOut: number; availablePermits: number; unackedMessages: number; clientVersion: string }[] = []
  for (const [subName, sub] of Object.entries(subs)) {
    if (!sub.consumers?.length) continue
    for (const c of sub.consumers) {
      consumers.push({
        consumerName: c.consumerName || 'unnamed',
        subscription: subName,
        address: c.address || '',
        connectedSince: c.connectedSince || '',
        msgRateOut: c.msgRateOut ?? 0,
        msgThroughputOut: c.msgThroughputOut ?? 0,
        availablePermits: c.availablePermits ?? 0,
        unackedMessages: c.unackedMessages ?? 0,
        clientVersion: c.clientVersion || '',
      })
    }
  }
  return consumers
})

const consumerPeakRates = ref<Record<string, number>>({})

function trackConsumerHistory() {
  for (const c of allConsumers.value) {
    const key = `${c.subscription}/${c.consumerName}`
    consumerPeakRates.value[key] = Math.max(consumerPeakRates.value[key] ?? 0, c.msgRateOut)
  }
}

watch(allConsumers, () => trackConsumerHistory(), { immediate: true })

// ===== Pagination =====
const pubPage = ref(1)
const pubPageSize = ref(10)
const conPage = ref(1)
const conPageSize = ref(10)

// Sorted: active first (rate > 0), then by rate descending
const sortedPublishers = computed(() => {
  if (!stats.value?.publishers?.length) return []
  return [...stats.value.publishers].sort((a: any, b: any) => {
    const aActive = (a.msgRateIn ?? 0) > 0 ? 1 : 0
    const bActive = (b.msgRateIn ?? 0) > 0 ? 1 : 0
    if (bActive !== aActive) return bActive - aActive
    return (b.msgRateIn ?? 0) - (a.msgRateIn ?? 0)
  })
})

const pagedPublishers = computed(() => {
  const start = (pubPage.value - 1) * pubPageSize.value
  return sortedPublishers.value.slice(start, start + pubPageSize.value)
})

const pubTotalPages = computed(() => Math.max(1, Math.ceil(sortedPublishers.value.length / pubPageSize.value)))

const sortedConsumers = computed(() => {
  return [...allConsumers.value].sort((a, b) => {
    const aActive = a.msgRateOut > 0 ? 1 : 0
    const bActive = b.msgRateOut > 0 ? 1 : 0
    if (bActive !== aActive) return bActive - aActive
    return b.msgRateOut - a.msgRateOut
  })
})

const pagedConsumers = computed(() => {
  const start = (conPage.value - 1) * conPageSize.value
  return sortedConsumers.value.slice(start, start + conPageSize.value)
})

const conTotalPages = computed(() => Math.max(1, Math.ceil(sortedConsumers.value.length / conPageSize.value)))

// Reset page when data shrinks or page size changes
watch([() => sortedPublishers.value.length, pubPageSize], () => { if (pubPage.value > pubTotalPages.value) pubPage.value = pubTotalPages.value })
watch([() => sortedConsumers.value.length, conPageSize], () => { if (conPage.value > conTotalPages.value) conPage.value = conTotalPages.value })

// ===== Internal stats =====
const internalStatCards = computed(() => {
  if (!internalStats.value) return []
  const s = internalStats.value
  return [
    { label: 'Entries', value: fmtNum(s.numberOfEntries ?? 0), icon: 'i-lucide-rows-3', color: 'primary' as const },
    { label: 'Total Size', value: fmtBytes(s.totalSize ?? 0), icon: 'i-lucide-database', color: 'warning' as const },
    { label: 'Current Ledger', value: fmtBytes(s.currentLedgerSize ?? 0), icon: 'i-lucide-file-stack', color: 'info' as const },
    { label: 'Pending Adds', value: String(s.pendingAddEntriesCount ?? 0), icon: 'i-lucide-clock', color: 'error' as const },
  ]
})

const ledgerItems = computed(() => {
  if (!internalStats.value?.ledgers?.length) return []
  return internalStats.value.ledgers.map((l: any) => ({
    label: `Ledger ${l.ledgerId}`, value: l.size ?? 0,
    color: l.offloaded ? 'bg-amber-400/80' : 'bg-sky-400/80',
  }))
})

function fmtBytes(b: number): string {
  if (b >= 1_073_741_824) return `${(b / 1_073_741_824).toFixed(1)} GB`
  if (b >= 1_048_576) return `${(b / 1_048_576).toFixed(1)} MB`
  if (b >= 1024) return `${(b / 1024).toFixed(1)} KB`
  return `${b} B`
}

function fmtNum(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

// ===== Subscriptions =====
const showCreateSub = ref(false)
const newSubName = ref('')

async function createSubscription() {
  if (!newSubName.value) return
  try {
    await api.topics.createSubscription(tenant, namespace, topic, newSubName.value)
    toast.add({ title: 'Subscription created', color: 'success', icon: 'i-lucide-check-circle' })
    showCreateSub.value = false
    newSubName.value = ''
    refreshSubs()
    refresh()
  } catch (e: any) {
    toast.add({ title: 'Failed to create subscription', description: e?.data?.reason || e?.message, color: 'error' })
  }
}

async function refreshAll() {
  await Promise.all([refresh(), refreshSubs(), refreshInternal()])
  recordHistory()
}
</script>

<template>
  <div class="space-y-6">
    <SharedPageHeader
      :title="topic"
      icon="i-lucide-radio"
      :breadcrumbs="[
        { label: 'Topics', to: '/topics' },
        { label: tenant },
        { label: namespace },
        { label: topic }
      ]"
    >
      <template #actions>
        <SharedAutoRefresh @tick="onAutoRefresh" />
        <UButton icon="i-lucide-refresh-cw" variant="outline" color="neutral" size="sm" :loading="loading" @click="refreshAll" />
      </template>
    </SharedPageHeader>

    <!-- Tabs -->
    <div class="flex items-center gap-1 border-b border-neutral-800/60">
      <button
        v-for="tab in [
          { id: 'overview', label: 'Overview', icon: 'i-lucide-info' },
          { id: 'subscriptions', label: 'Subscriptions', icon: 'i-lucide-bookmark', count: subscriptions?.length },
          { id: 'messages', label: 'Messages', icon: 'i-lucide-scan-search' },
          { id: 'raw', label: 'Raw Stats', icon: 'i-lucide-braces' },
        ]"
        :key="tab.id"
        class="flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors"
        :class="activeTab === tab.id
          ? 'border-primary text-primary'
          : 'border-transparent text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300'
        "
        @click="activeTab = tab.id"
      >
        <UIcon :name="tab.icon" class="w-4 h-4" />
        {{ tab.label }}
        <UBadge v-if="tab.count" :label="String(tab.count)" variant="subtle" size="xs" color="neutral" />
      </button>
    </div>

    <!-- Overview Tab -->
    <div v-if="activeTab === 'overview'" class="space-y-5">

      <!-- Row 1: Live sparklines + key metrics -->
      <div class="grid grid-cols-1 lg:grid-cols-4 gap-4">
        <!-- Message Rate sparkline -->
        <div class="rounded-xl border border-neutral-800/60 bg-neutral-900/40 p-5">
          <div class="flex items-center justify-between mb-1">
            <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Msg Rate In</span>
            <span class="text-[10px] text-slate-400">live</span>
          </div>
          <p class="text-2xl font-semibold tabular-nums text-white mb-2">
            {{ (stats?.msgRateIn ?? 0).toFixed(1) }}<span class="text-sm font-normal text-slate-400 ml-1">/s</span>
          </p>
          <SharedSparkArea v-if="rateInHistory.length >= 2" :values="rateInHistory" color="var(--color-green-500)" :width="200" :height="32" />
          <div v-else class="h-8 flex items-center"><span class="text-[10px] text-slate-500">Collecting...</span></div>
        </div>

        <!-- Message Rate Out sparkline -->
        <div class="rounded-xl border border-neutral-800/60 bg-neutral-900/40 p-5">
          <div class="flex items-center justify-between mb-1">
            <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Msg Rate Out</span>
          </div>
          <p class="text-2xl font-semibold tabular-nums text-white mb-2">
            {{ (stats?.msgRateOut ?? 0).toFixed(1) }}<span class="text-sm font-normal text-slate-400 ml-1">/s</span>
          </p>
          <SharedSparkArea v-if="rateOutHistory.length >= 2" :values="rateOutHistory" color="var(--color-blue-500)" :width="200" :height="32" />
          <div v-else class="h-8 flex items-center"><span class="text-[10px] text-slate-500">Collecting...</span></div>
        </div>

        <!-- Throughput sparkline -->
        <div class="rounded-xl border border-neutral-800/60 bg-neutral-900/40 p-5">
          <div class="flex items-center justify-between mb-1">
            <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Throughput In</span>
          </div>
          <p class="text-2xl font-semibold tabular-nums text-white mb-2">
            {{ ((stats?.msgThroughputIn ?? 0) / 1024).toFixed(1) }}<span class="text-sm font-normal text-slate-400 ml-1">KB/s</span>
          </p>
          <SharedSparkArea v-if="throughputInHistory.length >= 2" :values="throughputInHistory" color="var(--color-emerald-500)" :width="200" :height="32" />
          <div v-else class="h-8 flex items-center"><span class="text-[10px] text-slate-500">Collecting...</span></div>
        </div>

        <!-- Backlog sparkline -->
        <div class="rounded-xl border border-neutral-800/60 bg-neutral-900/40 p-5">
          <div class="flex items-center justify-between mb-1">
            <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Backlog</span>
          </div>
          <p class="text-2xl font-semibold tabular-nums text-white mb-2">
            {{ fmtNum(stats?.backlogSize ?? 0) }}
          </p>
          <SharedSparkArea v-if="backlogHistory.length >= 2" :values="backlogHistory" color="var(--color-amber-500)" :width="200" :height="32" />
          <div v-else class="h-8 flex items-center"><span class="text-[10px] text-slate-500">Collecting...</span></div>
        </div>
      </div>

      <!-- Row 2: Quick metrics strip -->
      <div class="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        <div class="rounded-lg border border-neutral-800/60 bg-neutral-900/40 px-4 py-3">
          <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-0.5">Storage</p>
          <p class="text-sm font-semibold tabular-nums text-white">{{ fmtBytes(stats?.storageSize ?? 0) }}</p>
        </div>
        <div class="rounded-lg border border-neutral-800/60 bg-neutral-900/40 px-4 py-3">
          <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-0.5">Avg Msg Size</p>
          <p class="text-sm font-semibold tabular-nums text-white">{{ fmtBytes(stats?.averageMsgSize ?? 0) }}</p>
        </div>
        <div class="rounded-lg border border-neutral-800/60 bg-neutral-900/40 px-4 py-3">
          <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-0.5">Throughput Out</p>
          <p class="text-sm font-semibold tabular-nums text-white">{{ ((stats?.msgThroughputOut ?? 0) / 1024).toFixed(1) }} KB/s</p>
        </div>
        <div class="rounded-lg border border-neutral-800/60 bg-neutral-900/40 px-4 py-3">
          <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-0.5">Publishers</p>
          <p class="text-sm font-semibold tabular-nums text-white">{{ stats?.publishers?.length ?? 0 }}</p>
        </div>
        <div class="rounded-lg border border-neutral-800/60 bg-neutral-900/40 px-4 py-3">
          <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-0.5">Consumers</p>
          <p class="text-sm font-semibold tabular-nums text-white">{{ allConsumers.length }}</p>
        </div>
        <div class="rounded-lg border border-neutral-800/60 bg-neutral-900/40 px-4 py-3">
          <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-0.5">Subscriptions</p>
          <p class="text-sm font-semibold tabular-nums text-white">{{ subscriptions?.length ?? 0 }}</p>
        </div>
        <div class="rounded-lg border border-neutral-800/60 bg-neutral-900/40 px-4 py-3">
          <p class="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-0.5">Deduplication</p>
          <UBadge :label="stats?.deduplicationStatus ?? 'Unknown'" variant="subtle" size="xs" />
        </div>
      </div>

      <!-- Row 3: Subscription charts -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <!-- Subscription Backlog -->
        <div class="rounded-xl border border-neutral-800/60 bg-neutral-900/40 p-5">
          <div class="flex items-center gap-2 mb-4">
            <UIcon name="i-lucide-layers" class="w-4 h-4 text-red-400" />
            <h3 class="text-sm font-semibold text-white">Subscription Backlog</h3>
          </div>
          <SharedMiniBarChart :items="subBacklogItems" unit="msgs" />
        </div>

        <!-- Subscription Throughput -->
        <div class="rounded-xl border border-neutral-800/60 bg-neutral-900/40 p-5">
          <div class="flex items-center gap-2 mb-4">
            <UIcon name="i-lucide-arrow-up-right" class="w-4 h-4 text-blue-400" />
            <h3 class="text-sm font-semibold text-white">Subscription Throughput</h3>
          </div>
          <SharedMiniBarChart :items="subThroughputItems" unit="msg/s" />
        </div>
      </div>

      <!-- Row 4: Internal Storage -->
      <div class="space-y-4">
        <div class="flex items-center gap-2">
          <UIcon name="i-lucide-database" class="w-4 h-4 text-neutral-400" />
          <h3 class="text-sm font-semibold text-white">Internal Storage</h3>
        </div>

        <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <SharedStatsCard
            v-for="card in internalStatCards"
            :key="card.label"
            :label="card.label"
            :value="card.value"
            :icon="card.icon"
            :color="card.color"
          />
        </div>

        <div v-if="ledgerItems.length" class="rounded-xl border border-neutral-800/60 bg-neutral-900/40 p-5">
          <div class="flex items-center gap-2 mb-4">
            <UIcon name="i-lucide-file-stack" class="w-4 h-4 text-neutral-400" />
            <h3 class="text-sm font-semibold text-white">Ledger Sizes</h3>
            <UBadge :label="String(ledgerItems.length)" variant="subtle" color="neutral" size="xs" />
            <div class="ml-auto flex items-center gap-3">
              <span class="flex items-center gap-1.5 text-[10px] text-neutral-400">
                <span class="w-2 h-2 rounded-full bg-sky-400/80 inline-block" /> Active
              </span>
              <span class="flex items-center gap-1.5 text-[10px] text-neutral-400">
                <span class="w-2 h-2 rounded-full bg-amber-400/80 inline-block" /> Offloaded
              </span>
            </div>
          </div>
          <SharedMiniBarChart :items="ledgerItems" />
        </div>
      </div>

      <!-- Row 5: Publishers table -->
      <div class="rounded-xl border border-neutral-800/60 bg-neutral-900/40 overflow-hidden">
        <div class="px-5 py-3.5 border-b border-neutral-800/60 flex items-center justify-between">
          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-upload" class="w-4 h-4 text-neutral-400" />
            <h2 class="text-sm font-semibold text-white">Publishers</h2>
            <UBadge :label="String(sortedPublishers.length)" variant="subtle" color="neutral" size="xs" />
          </div>
          <div v-if="sortedPublishers.length" class="flex items-center gap-3">
            <span class="text-[10px] text-neutral-500">{{ sortedPublishers.filter((p: any) => (p.msgRateIn ?? 0) > 0).length }} active</span>
            <select v-model.number="pubPageSize" class="bg-neutral-800/60 border border-neutral-700/50 rounded-md text-[11px] text-neutral-300 px-2 py-1 outline-none">
              <option :value="10">10 / page</option>
              <option :value="25">25 / page</option>
              <option :value="50">50 / page</option>
            </select>
          </div>
        </div>

        <!-- Empty state -->
        <div v-if="!sortedPublishers.length" class="flex flex-col items-center justify-center py-12 px-6">
          <div class="flex items-center justify-center w-12 h-12 rounded-xl bg-neutral-800/60 mb-4">
            <UIcon name="i-lucide-upload" class="w-6 h-6 text-neutral-400" />
          </div>
          <p class="text-sm font-medium text-neutral-300 mb-1">No active publishers</p>
          <p class="text-xs text-neutral-400 text-center max-w-sm">No producers are currently connected to this topic.</p>
        </div>

        <!-- Table -->
        <div v-else class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-neutral-800/60">
                <th class="px-5 py-2.5 text-left text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Producer</th>
                <th class="px-5 py-2.5 text-left text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Address</th>
                <th class="px-5 py-2.5 text-left text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Connected Since</th>
                <th class="px-5 py-2.5 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Msg Rate</th>
                <th class="px-5 py-2.5 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Peak Rate</th>
                <th class="px-5 py-2.5 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Throughput</th>
                <th class="px-5 py-2.5 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Avg Size</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-neutral-800/60">
              <tr v-for="(pub, idx) in pagedPublishers" :key="pub.producerName || idx" class="hover:bg-neutral-800/20 transition-colors">
                <td class="px-5 py-3 flex items-center gap-2.5">
                  <span
                    class="w-1.5 h-1.5 rounded-full flex-shrink-0"
                    :class="(pub.msgRateIn ?? 0) > 0 ? 'bg-emerald-500 animate-pulse-dot' : 'bg-neutral-600'"
                  />
                  <code class="font-mono text-neutral-300 bg-neutral-800/50 px-2 py-0.5 rounded text-xs truncate max-w-48">{{ pub.producerName || `producer-${idx}` }}</code>
                </td>
                <td class="px-5 py-3 text-neutral-400 text-xs">{{ pub.address }}</td>
                <td class="px-5 py-3 text-neutral-400 text-xs">{{ pub.connectedSince ? new Date(pub.connectedSince).toLocaleString() : '—' }}</td>
                <td class="px-5 py-3 text-right text-xs tabular-nums font-mono" :class="(pub.msgRateIn ?? 0) > 0 ? 'text-emerald-400 font-semibold' : 'text-neutral-400'">
                  {{ (pub.msgRateIn ?? 0).toFixed(1) }} msg/s
                </td>
                <td class="px-5 py-3 text-right text-xs tabular-nums font-mono text-neutral-400">
                  {{ (publisherPeakRates[pub.producerName || pub.producerId || `producer-${idx}`] ?? 0).toFixed(1) }} msg/s
                </td>
                <td class="px-5 py-3 text-right text-xs tabular-nums font-mono" :class="(pub.msgThroughputIn ?? 0) > 0 ? 'text-neutral-300' : 'text-neutral-400'">
                  {{ ((pub.msgThroughputIn ?? 0) / 1024).toFixed(1) }} KB/s
                </td>
                <td class="px-5 py-3 text-right text-neutral-300 text-xs tabular-nums font-mono">{{ (pub.averageMsgSize ?? 0).toFixed(0) }} B</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Pagination -->
        <div v-if="pubTotalPages > 1" class="flex items-center justify-between px-5 py-3 border-t border-neutral-800/60">
          <span class="text-[11px] text-neutral-500">
            {{ (pubPage - 1) * pubPageSize + 1 }}–{{ Math.min(pubPage * pubPageSize, sortedPublishers.length) }} of {{ sortedPublishers.length }}
          </span>
          <div class="flex items-center gap-1">
            <button
              class="px-2 py-1 rounded text-[11px] font-medium transition-colors"
              :class="pubPage <= 1 ? 'text-neutral-600 cursor-not-allowed' : 'text-neutral-300 hover:bg-neutral-800/50'"
              :disabled="pubPage <= 1"
              @click="pubPage--"
            >
              <UIcon name="i-lucide-chevron-left" class="w-3.5 h-3.5" />
            </button>
            <span class="text-[11px] text-neutral-400 px-2 tabular-nums">{{ pubPage }} / {{ pubTotalPages }}</span>
            <button
              class="px-2 py-1 rounded text-[11px] font-medium transition-colors"
              :class="pubPage >= pubTotalPages ? 'text-neutral-600 cursor-not-allowed' : 'text-neutral-300 hover:bg-neutral-800/50'"
              :disabled="pubPage >= pubTotalPages"
              @click="pubPage++"
            >
              <UIcon name="i-lucide-chevron-right" class="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      <!-- Row 6: Consumers table -->
      <div class="rounded-xl border border-neutral-800/60 bg-neutral-900/40 overflow-hidden">
        <div class="px-5 py-3.5 border-b border-neutral-800/60 flex items-center justify-between">
          <div class="flex items-center gap-2">
            <UIcon name="i-lucide-arrow-down-to-line" class="w-4 h-4 text-neutral-400" />
            <h2 class="text-sm font-semibold text-white">Consumers</h2>
            <UBadge :label="String(sortedConsumers.length)" variant="subtle" color="neutral" size="xs" />
          </div>
          <div v-if="sortedConsumers.length" class="flex items-center gap-3">
            <span class="text-[10px] text-neutral-500">{{ sortedConsumers.filter(c => c.msgRateOut > 0).length }} active</span>
            <select v-model.number="conPageSize" class="bg-neutral-800/60 border border-neutral-700/50 rounded-md text-[11px] text-neutral-300 px-2 py-1 outline-none" @change="conPage = 1">
              <option :value="10">10 / page</option>
              <option :value="25">25 / page</option>
              <option :value="50">50 / page</option>
            </select>
          </div>
        </div>

        <!-- Empty state -->
        <div v-if="!sortedConsumers.length" class="flex flex-col items-center justify-center py-12 px-6">
          <div class="flex items-center justify-center w-12 h-12 rounded-xl bg-neutral-800/60 mb-4">
            <UIcon name="i-lucide-arrow-down-to-line" class="w-6 h-6 text-neutral-400" />
          </div>
          <p class="text-sm font-medium text-neutral-300 mb-1">No active consumers</p>
          <p class="text-xs text-neutral-400 text-center max-w-sm">No consumers are currently connected to any subscription on this topic. Start a consumer to see live metrics here.</p>
        </div>

        <!-- Table -->
        <div v-else class="overflow-x-auto">
          <table class="w-full text-sm">
            <thead>
              <tr class="border-b border-neutral-800/60">
                <th class="px-5 py-2.5 text-left text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Consumer</th>
                <th class="px-5 py-2.5 text-left text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Subscription</th>
                <th class="px-5 py-2.5 text-left text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Address</th>
                <th class="px-5 py-2.5 text-left text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Connected Since</th>
                <th class="px-5 py-2.5 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Msg Rate</th>
                <th class="px-5 py-2.5 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Peak Rate</th>
                <th class="px-5 py-2.5 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Unacked</th>
                <th class="px-5 py-2.5 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Permits</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-neutral-800/60">
              <tr v-for="(c, idx) in pagedConsumers" :key="idx" class="hover:bg-neutral-800/20 transition-colors">
                <td class="px-5 py-3 flex items-center gap-2.5">
                  <span
                    class="w-1.5 h-1.5 rounded-full flex-shrink-0"
                    :class="c.msgRateOut > 0 ? 'bg-emerald-500 animate-pulse-dot' : 'bg-emerald-500/60'"
                  />
                  <code class="font-mono text-neutral-300 bg-neutral-800/50 px-2 py-0.5 rounded text-xs truncate max-w-48">{{ c.consumerName }}</code>
                </td>
                <td class="px-5 py-3">
                  <UBadge :label="c.subscription" variant="subtle" color="neutral" size="xs" />
                </td>
                <td class="px-5 py-3 text-neutral-400 text-xs">{{ c.address }}</td>
                <td class="px-5 py-3 text-neutral-400 text-xs">{{ c.connectedSince ? new Date(c.connectedSince).toLocaleString() : '—' }}</td>
                <td class="px-5 py-3 text-right text-xs tabular-nums font-mono" :class="c.msgRateOut > 0 ? 'text-blue-400 font-semibold' : 'text-neutral-400'">
                  {{ c.msgRateOut.toFixed(1) }} msg/s
                </td>
                <td class="px-5 py-3 text-right text-xs tabular-nums font-mono text-neutral-400">
                  {{ (consumerPeakRates[`${c.subscription}/${c.consumerName}`] ?? 0).toFixed(1) }} msg/s
                </td>
                <td class="px-5 py-3 text-right text-xs tabular-nums font-mono" :class="c.unackedMessages > 0 ? 'text-amber-400' : 'text-neutral-400'">
                  {{ fmtNum(c.unackedMessages) }}
                </td>
                <td class="px-5 py-3 text-right text-neutral-400 text-xs tabular-nums font-mono">{{ fmtNum(c.availablePermits) }}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Pagination -->
        <div v-if="conTotalPages > 1" class="flex items-center justify-between px-5 py-3 border-t border-neutral-800/60">
          <span class="text-[11px] text-neutral-500">
            {{ (conPage - 1) * conPageSize + 1 }}–{{ Math.min(conPage * conPageSize, sortedConsumers.length) }} of {{ sortedConsumers.length }}
          </span>
          <div class="flex items-center gap-1">
            <button
              class="px-2 py-1 rounded text-[11px] font-medium transition-colors"
              :class="conPage <= 1 ? 'text-neutral-600 cursor-not-allowed' : 'text-neutral-300 hover:bg-neutral-800/50'"
              :disabled="conPage <= 1"
              @click="conPage--"
            >
              <UIcon name="i-lucide-chevron-left" class="w-3.5 h-3.5" />
            </button>
            <span class="text-[11px] text-neutral-400 px-2 tabular-nums">{{ conPage }} / {{ conTotalPages }}</span>
            <button
              class="px-2 py-1 rounded text-[11px] font-medium transition-colors"
              :class="conPage >= conTotalPages ? 'text-neutral-600 cursor-not-allowed' : 'text-neutral-300 hover:bg-neutral-800/50'"
              :disabled="conPage >= conTotalPages"
              @click="conPage++"
            >
              <UIcon name="i-lucide-chevron-right" class="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>

    <!-- Subscriptions Tab -->
    <div v-if="activeTab === 'subscriptions'" class="space-y-3">
      <div class="flex items-center justify-between">
        <p class="text-sm text-neutral-500">Manage subscriptions, view backlog, skip messages, and reset cursors.</p>
        <UButton label="Create" icon="i-lucide-plus" size="sm" @click="showCreateSub = true" />
      </div>

      <SharedSubscriptionInspector
        v-for="sub in (subscriptions || [])"
        :key="sub"
        :tenant="tenant"
        :namespace="namespace"
        :topic="topic"
        :subscription-name="sub"
        :stats="stats"
      />

      <SharedEmptyState
        v-if="!subscriptions?.length"
        icon="i-lucide-bookmark"
        title="No subscriptions"
        description="Create a subscription to start consuming messages from this topic."
      >
        <template #actions>
          <UButton label="Create Subscription" icon="i-lucide-plus" size="sm" @click="showCreateSub = true" />
        </template>
      </SharedEmptyState>

      <UModal v-model:open="showCreateSub">
        <template #header>
          <div class="flex items-center gap-3">
            <div class="flex items-center justify-center w-9 h-9 rounded-lg bg-primary/10">
              <UIcon name="i-lucide-bookmark" class="w-[18px] h-[18px] text-primary" />
            </div>
            <div>
              <h3 class="text-base font-semibold text-white">Create Subscription</h3>
              <p class="text-xs text-neutral-500">Subscribe to {{ topic }}</p>
            </div>
          </div>
        </template>
        <template #body>
          <div class="p-5">
            <UFormField label="Subscription Name" required>
              <UInput v-model="newSubName" placeholder="my-subscription" />
            </UFormField>
          </div>
        </template>
        <template #footer>
          <div class="flex justify-end gap-2">
            <UButton label="Cancel" variant="outline" color="neutral" @click="showCreateSub = false" />
            <UButton label="Create" icon="i-lucide-plus" :disabled="!newSubName" @click="createSubscription" />
          </div>
        </template>
      </UModal>
    </div>

    <!-- Messages Tab -->
    <div v-if="activeTab === 'messages'">
      <SharedMessageBrowser
        :tenant="tenant"
        :namespace="namespace"
        :topic="topic"
        :subscriptions="subscriptions || []"
      />
    </div>

    <!-- Raw Stats Tab -->
    <div v-if="activeTab === 'raw'">
      <SharedJsonViewer v-if="stats" :data="stats" title="Topic Stats" />
    </div>
  </div>
</template>
