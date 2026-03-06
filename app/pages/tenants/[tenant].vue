<script setup lang="ts">
const route = useRoute()
const api = usePulsarApi()
const tenantName = route.params.tenant as string

const loading = ref(true)
const refreshing = ref(false)
const tenantData = ref<{ adminRoles: string[]; allowedClusters: string[] } | null>(null)

const namespaceData = ref<{
  name: string
  shortName: string
  topicCount: number
  storageSize: number
  backlogSize: number
}[]>([])

const totalTopics = computed(() => namespaceData.value.reduce((s, ns) => s + ns.topicCount, 0))
const totalStorage = computed(() => namespaceData.value.reduce((s, ns) => s + ns.storageSize, 0))
const totalBacklog = computed(() => namespaceData.value.reduce((s, ns) => s + ns.backlogSize, 0))

function formatBytes(bytes: number): string {
  if (bytes >= 1_000_000_000) return `${(bytes / 1_000_000_000).toFixed(1)} GB`
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`
  if (bytes >= 1_000) return `${(bytes / 1_000).toFixed(1)} KB`
  return `${bytes} B`
}

function formatNumber(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

// Chart data
const topicsByNamespace = computed(() =>
  [...namespaceData.value]
    .sort((a, b) => b.topicCount - a.topicCount)
    .slice(0, 8)
    .map(ns => ({
      label: ns.shortName,
      value: ns.topicCount,
      href: `/namespaces/${tenantName}/${ns.shortName}`,
      color: 'bg-green-500/70',
    }))
)

const storageDonut = computed(() => {
  const colors = ['#22c55e', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#f97316']
  return namespaceData.value
    .filter(ns => ns.storageSize > 0)
    .sort((a, b) => b.storageSize - a.storageSize)
    .slice(0, 8)
    .map((ns, i) => ({
      label: ns.shortName,
      value: ns.storageSize,
      color: colors[i % colors.length],
    }))
})

// Namespace table columns
const nsColumns = [
  { accessorKey: 'shortName', header: 'Namespace' },
  { accessorKey: 'topicCount', header: 'Topics' },
  { accessorKey: 'storageSize', header: 'Storage' },
  { accessorKey: 'backlogSize', header: 'Backlog' },
]

async function loadData() {
  if (namespaceData.value.length === 0) {
    loading.value = true
  } else {
    refreshing.value = true
  }
  try {
    const [tenant, nsList] = await Promise.all([
      api.tenants.get(tenantName).catch(() => null),
      api.namespaces.list(tenantName).catch(() => []),
    ])
    tenantData.value = tenant

    const nsResults: typeof namespaceData.value = []

    for (const ns of nsList) {
      const shortName = ns.includes('/') ? ns.split('/').pop()! : ns
      let topicCount = 0
      let storageSize = 0
      let backlogSize = 0

      try {
        const topicList = await api.topics.list(tenantName, shortName).catch(() => [])
        topicCount = topicList.length

        // Get stats for each topic (limit to avoid too many requests)
        for (const t of topicList.slice(0, 20)) {
          const topicName = t.split('/').pop() || t
          try {
            const s = await api.topics.getStats(tenantName, shortName, topicName)
            storageSize += s.storageSize ?? 0
            backlogSize += s.backlogSize ?? 0
          } catch { /* skip */ }
        }
      } catch { /* skip */ }

      nsResults.push({ name: ns, shortName, topicCount, storageSize, backlogSize })
    }

    namespaceData.value = nsResults
  } catch {
    // silent
  } finally {
    loading.value = false
    refreshing.value = false
  }
}

onMounted(loadData)
</script>

<template>
  <div class="space-y-6">
    <SharedPageHeader
      :title="tenantName"
      icon="i-lucide-building-2"
      :breadcrumbs="[{ label: 'Tenants', to: '/tenants' }, { label: tenantName }]"
    >
      <template #actions>
        <SharedAutoRefresh @tick="loadData" />
        <UButton icon="i-lucide-refresh-cw" variant="outline" color="neutral" size="sm" :loading="loading || refreshing" @click="loadData" />
      </template>
    </SharedPageHeader>

    <!-- Stats Cards -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <SharedStatsCard label="Namespaces" :value="namespaceData.length" icon="i-lucide-folder-tree" :loading="loading" color="primary" />
      <SharedStatsCard label="Topics" :value="totalTopics" icon="i-lucide-message-square" :loading="loading" color="secondary" />
      <SharedStatsCard label="Storage" :value="formatBytes(totalStorage)" icon="i-lucide-hard-drive" :loading="loading" color="info" />
      <SharedStatsCard label="Backlog" :value="formatNumber(totalBacklog)" icon="i-lucide-layers" :loading="loading" color="warning" />
    </div>

    <!-- Charts Row -->
    <div v-if="!loading && namespaceData.length" class="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <!-- Topics per Namespace -->
      <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 overflow-hidden">
        <div class="px-5 py-3.5 border-b border-neutral-200/60 dark:border-neutral-800/60 flex items-center gap-2">
          <UIcon name="i-lucide-bar-chart-3" class="w-4 h-4 text-green-500" />
          <h2 class="text-sm font-semibold text-neutral-900 dark:text-white">Topics per Namespace</h2>
        </div>
        <div class="p-4">
          <SharedMiniBarChart :items="topicsByNamespace" />
        </div>
      </div>

      <!-- Storage Distribution -->
      <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 overflow-hidden">
        <div class="px-5 py-3.5 border-b border-neutral-200/60 dark:border-neutral-800/60 flex items-center gap-2">
          <UIcon name="i-lucide-pie-chart" class="w-4 h-4 text-blue-500" />
          <h2 class="text-sm font-semibold text-neutral-900 dark:text-white">Storage Distribution</h2>
        </div>
        <div class="p-6 flex items-center justify-center">
          <SharedDonutChart
            v-if="storageDonut.length"
            :segments="storageDonut"
            :size="140"
            :thickness="16"
            :center-value="formatBytes(totalStorage)"
            center-label="Total"
          />
          <p v-else class="text-xs text-slate-400 py-6">No storage data</p>
        </div>
      </div>
    </div>

    <!-- Loading skeleton for charts -->
    <div v-if="loading" class="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div v-for="i in 2" :key="i" class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-5 space-y-3">
        <div class="h-3 w-32 rounded bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
        <div class="h-40 w-full rounded bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
      </div>
    </div>

    <!-- Admin Roles & Allowed Clusters -->
    <div v-if="tenantData" class="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 overflow-hidden">
        <div class="px-5 py-3.5 border-b border-neutral-200/60 dark:border-neutral-800/60 flex items-center gap-2">
          <UIcon name="i-lucide-shield" class="w-4 h-4 text-violet-500" />
          <h2 class="text-sm font-semibold text-neutral-900 dark:text-white">Admin Roles</h2>
        </div>
        <div class="p-5">
          <div v-if="tenantData.adminRoles?.length" class="flex flex-wrap gap-2">
            <UBadge v-for="role in tenantData.adminRoles" :key="role" :label="role" variant="subtle" color="primary" size="sm" />
          </div>
          <p v-else class="text-xs text-slate-400">No admin roles configured</p>
        </div>
      </div>

      <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 overflow-hidden">
        <div class="px-5 py-3.5 border-b border-neutral-200/60 dark:border-neutral-800/60 flex items-center gap-2">
          <UIcon name="i-lucide-server" class="w-4 h-4 text-sky-500" />
          <h2 class="text-sm font-semibold text-neutral-900 dark:text-white">Allowed Clusters</h2>
        </div>
        <div class="p-5">
          <div v-if="tenantData.allowedClusters?.length" class="flex flex-wrap gap-2">
            <UBadge v-for="cluster in tenantData.allowedClusters" :key="cluster" :label="cluster" variant="outline" color="neutral" size="sm" />
          </div>
          <p v-else class="text-xs text-slate-400">No clusters configured</p>
        </div>
      </div>
    </div>

    <!-- Namespaces Table -->
    <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 overflow-hidden">
      <div class="flex items-center justify-between px-5 py-3.5 border-b border-neutral-200/60 dark:border-neutral-800/60">
        <div class="flex items-center gap-2">
          <UIcon name="i-lucide-folder-tree" class="w-4 h-4 text-neutral-400" />
          <h2 class="text-sm font-semibold text-neutral-900 dark:text-white">Namespaces</h2>
          <UBadge v-if="namespaceData.length" :label="String(namespaceData.length)" variant="subtle" color="neutral" size="xs" />
        </div>
      </div>
      <UTable :data="namespaceData" :columns="nsColumns" :loading="loading" class="w-full">
        <template #shortName-cell="{ row }">
          <NuxtLink :to="`/namespaces/${tenantName}/${row.original.shortName}`" class="text-primary hover:underline text-sm font-medium">
            {{ row.original.shortName }}
          </NuxtLink>
        </template>
        <template #topicCount-cell="{ row }">
          <span class="tabular-nums">{{ row.original.topicCount }}</span>
        </template>
        <template #storageSize-cell="{ row }">
          <span class="tabular-nums text-sm text-slate-600 dark:text-slate-300">{{ formatBytes(row.original.storageSize) }}</span>
        </template>
        <template #backlogSize-cell="{ row }">
          <span class="tabular-nums text-sm" :class="row.original.backlogSize > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-400'">
            {{ formatNumber(row.original.backlogSize) }}
          </span>
        </template>
        <template #empty>
          <div class="py-8 text-center text-sm text-neutral-500">No namespaces found</div>
        </template>
      </UTable>
    </div>
  </div>
</template>
