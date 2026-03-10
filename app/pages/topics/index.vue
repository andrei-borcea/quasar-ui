<script setup lang="ts">
const api = usePulsarApi()
const toast = useToast()
const pool = useConcurrencyPool(20)

const loading = ref(true)
const refreshing = ref(false)
const loadingStats = ref(false)

interface TopicRow {
  tenant: string
  namespace: string
  topic: string
  fullName: string
  partitioned: boolean
  msgRateIn: number
  msgRateOut: number
  storageSize: number
  backlogSize: number
  publishers: number
  subscriptions: number
  replicationRate: number
  statsLoaded: boolean
}

const topicRows = ref<TopicRow[]>([])
const availableTenants = ref<string[]>([])
const tenantNamespaces = ref<Record<string, string[]>>({})

// Pagination
const page = ref(1)
const pageSize = ref(50)

function fmtBytes(b: number): string {
  if (b >= 1_073_741_824) return `${(b / 1_073_741_824).toFixed(1)} GB`
  if (b >= 1_048_576) return `${(b / 1_048_576).toFixed(1)} MB`
  if (b >= 1024) return `${(b / 1024).toFixed(1)} KB`
  return `${b} B`
}

function fmtRate(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`
  return v.toFixed(1)
}

function fmtNum(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`
  return String(v)
}

async function loadTopics() {
  const isFirst = topicRows.value.length === 0
  if (isFirst) loading.value = true
  else refreshing.value = true
  try {
    const tenantList = await api.tenants.list().catch(() => [])
    availableTenants.value = tenantList
    const nsMap: Record<string, string[]> = {}
    const rows: TopicRow[] = []

    // Fetch all namespaces in parallel (concurrency-limited)
    const nsByTenant: Record<string, string[]> = {}
    await pool.all(tenantList.map((tenant: string) => async () => {
      const nsList = await api.namespaces.list(tenant).catch(() => [])
      nsByTenant[tenant] = nsList.map(ns => ns.includes('/') ? ns.split('/').pop()! : ns)
      nsMap[tenant] = nsByTenant[tenant]
    }))

    // Fetch all topic lists in parallel (concurrency-limited)
    const topicFetches: Array<() => Promise<void>> = []
    for (const tenant of tenantList) {
      for (const nsName of (nsByTenant[tenant] || [])) {
        topicFetches.push(async () => {
          const [regular, partitioned] = await Promise.all([
            api.topics.list(tenant, nsName).catch(() => []),
            api.topics.listPartitioned(tenant, nsName).catch(() => [])
          ])
          const partitionedSet = new Set(partitioned)
          const allTopics = [...regular]
          for (const t of partitioned) {
            if (!(regular as string[]).includes(t)) allTopics.push(t)
          }
          for (const t of allTopics) {
            const topicName = t.split('/').pop() || t
            rows.push({
              tenant,
              namespace: nsName,
              topic: topicName,
              fullName: t,
              partitioned: partitionedSet.has(t),
              msgRateIn: 0,
              msgRateOut: 0,
              storageSize: 0,
              backlogSize: 0,
              publishers: 0,
              subscriptions: 0,
              replicationRate: 0,
              statsLoaded: false,
            })
          }
        })
      }
    }
    await pool.all(topicFetches)

    topicRows.value = rows
    tenantNamespaces.value = nsMap
    // Fetch stats only for visible page
    fetchVisibleStats()
  } finally {
    loading.value = false
    refreshing.value = false
  }
}

async function fetchVisibleStats() {
  loadingStats.value = true
  try {
    const visible = pagedTopics.value
    await pool.all(visible.map((row) => async () => {
      try {
        const s = await api.topics.getStats(row.tenant, row.namespace, row.topic)
        const idx = topicRows.value.findIndex(r => r.fullName === row.fullName)
        if (idx >= 0) {
          const existing = topicRows.value[idx]!
          existing.msgRateIn = s.msgRateIn ?? 0
          existing.msgRateOut = s.msgRateOut ?? 0
          existing.storageSize = s.storageSize ?? 0
          existing.backlogSize = s.backlogSize ?? 0
          existing.publishers = s.publishers?.length ?? 0
          existing.subscriptions = Object.keys(s.subscriptions ?? {}).length
          existing.replicationRate = s.replicationRate ?? 0
          existing.statsLoaded = true
        }
      } catch { /* skip */ }
    }))
  } finally {
    loadingStats.value = false
  }
}

onMounted(loadTopics)

const search = ref('')

const filteredTopics = computed(() => {
  if (!search.value) return topicRows.value
  const q = search.value.toLowerCase()
  return topicRows.value.filter(r =>
    r.topic.toLowerCase().includes(q) ||
    r.namespace.toLowerCase().includes(q) ||
    r.tenant.toLowerCase().includes(q)
  )
})

const totalPages = computed(() => Math.max(1, Math.ceil(filteredTopics.value.length / pageSize.value)))

const pagedTopics = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return filteredTopics.value.slice(start, start + pageSize.value)
})

// Reset to page 1 when search changes
watch(search, () => { page.value = 1 })

// Fetch stats when page changes
watch(page, () => fetchVisibleStats())
watch(pageSize, () => { page.value = 1; fetchVisibleStats() })

// Aggregates
const totalStorage = computed(() => topicRows.value.reduce((s, t) => s + t.storageSize, 0))
const totalBacklog = computed(() => topicRows.value.reduce((s, t) => s + t.backlogSize, 0))
const totalRateIn = computed(() => topicRows.value.reduce((s, t) => s + t.msgRateIn, 0))
const totalRateOut = computed(() => topicRows.value.reduce((s, t) => s + t.msgRateOut, 0))

// Create / Delete
const showCreate = ref(false)
const form = reactive({ tenant: '', namespace: '', topic: '', partitions: 0 })
const availableNamespaces = computed(() => tenantNamespaces.value[form.tenant] ?? [])
watch(() => form.tenant, () => { form.namespace = '' })
const deleteTarget = ref<TopicRow | null>(null)

async function createTopic() {
  if (!form.tenant || !form.namespace || !form.topic) return
  try {
    if (form.partitions > 0) {
      await api.topics.createPartitioned(form.tenant, form.namespace, form.topic, form.partitions)
    } else {
      await api.topics.createNonPartitioned(form.tenant, form.namespace, form.topic)
    }
    toast.add({ title: 'Topic created', color: 'success', icon: 'i-lucide-check-circle' })
    showCreate.value = false
    Object.assign(form, { tenant: '', namespace: '', topic: '', partitions: 0 })
    loadTopics()
  } catch (e: any) {
    toast.add({ title: 'Failed to create topic', description: e?.data?.reason || e?.message, color: 'error' })
  }
}

async function confirmDelete() {
  if (!deleteTarget.value) return
  try {
    const { tenant, namespace, topic, partitioned } = deleteTarget.value
    if (partitioned) await api.topics.deletePartitioned(tenant, namespace, topic)
    else await api.topics.delete(tenant, namespace, topic)
    toast.add({ title: 'Topic deleted', color: 'success', icon: 'i-lucide-check-circle' })
    deleteTarget.value = null
    loadTopics()
  } catch (e: any) {
    toast.add({ title: 'Failed to delete topic', description: e?.data?.reason || e?.message, color: 'error' })
  }
}
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <SharedPageHeader
      title="Topics"
      icon="i-lucide-radio"
      description="Persistent and non-persistent topics across all namespaces"
    >
      <template #actions>
        <UInput
          v-model="search"
          placeholder="Search topics..."
          icon="i-lucide-search"
          size="sm"
          class="w-56"
        />
        <SharedAutoRefresh @tick="loadTopics" />
        <UButton icon="i-lucide-refresh-cw" variant="outline" color="neutral" size="sm" :loading="loading || refreshing" @click="loadTopics" />
        <UButton label="Create" icon="i-lucide-plus" size="sm" @click="showCreate = true" />
      </template>
    </SharedPageHeader>

    <!-- Stats Cards -->
    <div class="grid grid-cols-2 lg:grid-cols-5 gap-3">
      <SharedStatsCard label="Topics" :value="topicRows.length" icon="i-lucide-radio" color="primary" :loading="loading" />
      <SharedStatsCard label="Total Storage" :value="fmtBytes(totalStorage)" icon="i-lucide-hard-drive" color="secondary" :loading="loading" />
      <SharedStatsCard label="Total Backlog" :value="fmtNum(totalBacklog)" icon="i-lucide-inbox" color="warning" :loading="loading" />
      <SharedStatsCard label="Msg Rate In" :value="`${fmtRate(totalRateIn)} /s`" icon="i-lucide-arrow-down-right" color="success" :loading="loading" />
      <SharedStatsCard label="Msg Rate Out" :value="`${fmtRate(totalRateOut)} /s`" icon="i-lucide-arrow-up-right" color="info" :loading="loading" />
    </div>

    <!-- Topic Table -->
    <div class="rounded-xl border border-neutral-800/60 overflow-hidden bg-neutral-900/40 relative">
      <!-- Refresh progress bar -->
      <div v-if="refreshing || loadingStats" class="absolute top-0 left-0 right-0 h-0.5 z-10 overflow-hidden">
        <div class="h-full bg-primary/60 animate-progress-bar" />
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-neutral-800/60 bg-neutral-800/30">
              <th class="px-5 py-3 text-left text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Topic</th>
              <th class="px-4 py-3 text-left text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Namespace</th>
              <th class="px-4 py-3 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Rate In</th>
              <th class="px-4 py-3 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Rate Out</th>
              <th class="px-4 py-3 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Storage</th>
              <th class="px-4 py-3 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Backlog</th>
              <th class="px-4 py-3 text-center text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">P / S</th>
              <th class="px-4 py-3 text-center text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Type</th>
              <th class="px-4 py-3 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider w-20" />
            </tr>
          </thead>
          <tbody v-if="loading" class="divide-y divide-neutral-800/60">
            <tr v-for="i in 6" :key="i">
              <td class="px-5 py-4"><div class="h-4 w-40 rounded bg-neutral-800 animate-pulse" /></td>
              <td class="px-4 py-4"><div class="h-4 w-20 rounded bg-neutral-800 animate-pulse" /></td>
              <td class="px-4 py-4"><div class="h-4 w-14 rounded bg-neutral-800 animate-pulse ml-auto" /></td>
              <td class="px-4 py-4"><div class="h-4 w-14 rounded bg-neutral-800 animate-pulse ml-auto" /></td>
              <td class="px-4 py-4"><div class="h-4 w-16 rounded bg-neutral-800 animate-pulse ml-auto" /></td>
              <td class="px-4 py-4"><div class="h-4 w-12 rounded bg-neutral-800 animate-pulse ml-auto" /></td>
              <td class="px-4 py-4"><div class="h-4 w-10 rounded bg-neutral-800 animate-pulse mx-auto" /></td>
              <td class="px-4 py-4"><div class="h-4 w-16 rounded bg-neutral-800 animate-pulse mx-auto" /></td>
              <td class="px-4 py-4" />
            </tr>
          </tbody>
          <tbody v-else class="divide-y divide-neutral-800/60">
            <tr
              v-for="row in pagedTopics"
              :key="row.fullName"
              class="hover:bg-neutral-800/20 transition-colors group"
            >
              <!-- Topic name -->
              <td class="px-5 py-3.5">
                <div class="flex items-center gap-2.5">
                  <span
                    class="w-2 h-2 rounded-full flex-shrink-0"
                    :class="row.msgRateIn > 0 || row.msgRateOut > 0 ? 'bg-emerald-500' : 'bg-neutral-600'"
                  />
                  <NuxtLink
                    :to="`/topics/${row.tenant}/${row.namespace}/${row.topic}`"
                    class="text-sm font-medium text-primary hover:underline truncate max-w-xs"
                  >
                    {{ row.topic }}
                  </NuxtLink>
                </div>
              </td>

              <!-- Namespace -->
              <td class="px-4 py-3.5">
                <NuxtLink
                  :to="`/namespaces/${row.tenant}/${row.namespace}`"
                  class="text-xs text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
                >
                  {{ row.tenant }}/{{ row.namespace }}
                </NuxtLink>
              </td>

              <!-- Rate In -->
              <td class="px-4 py-3.5 text-right">
                <span
                  class="text-xs tabular-nums font-mono"
                  :class="row.msgRateIn > 0 ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-neutral-400'"
                >
                  {{ fmtRate(row.msgRateIn) }}/s
                </span>
              </td>

              <!-- Rate Out -->
              <td class="px-4 py-3.5 text-right">
                <span
                  class="text-xs tabular-nums font-mono"
                  :class="row.msgRateOut > 0 ? 'text-blue-600 dark:text-blue-400 font-semibold' : 'text-neutral-400'"
                >
                  {{ fmtRate(row.msgRateOut) }}/s
                </span>
              </td>

              <!-- Storage -->
              <td class="px-4 py-3.5 text-right">
                <span class="text-xs tabular-nums font-mono text-neutral-600 dark:text-neutral-300">
                  {{ fmtBytes(row.storageSize) }}
                </span>
              </td>

              <!-- Backlog -->
              <td class="px-4 py-3.5 text-right">
                <span
                  class="text-xs tabular-nums font-mono"
                  :class="row.backlogSize > 0 ? 'text-amber-600 dark:text-amber-400 font-semibold' : 'text-neutral-400'"
                >
                  {{ fmtNum(row.backlogSize) }}
                </span>
              </td>

              <!-- Publishers / Subscriptions -->
              <td class="px-4 py-3.5 text-center">
                <span class="text-xs tabular-nums text-neutral-500">
                  <span :class="row.publishers > 0 ? 'text-emerald-600 dark:text-emerald-400' : ''">{{ row.publishers }}</span>
                  <span class="text-neutral-300 dark:text-neutral-600 mx-0.5">/</span>
                  <span :class="row.subscriptions > 0 ? 'text-blue-600 dark:text-blue-400' : ''">{{ row.subscriptions }}</span>
                </span>
              </td>

              <!-- Type -->
              <td class="px-4 py-3.5 text-center">
                <UBadge
                  :label="row.partitioned ? 'Partitioned' : 'Standard'"
                  :color="row.partitioned ? 'info' : 'neutral'"
                  variant="subtle"
                  size="xs"
                />
              </td>

              <!-- Actions -->
              <td class="px-4 py-3.5 text-right">
                <div class="flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <UButton icon="i-lucide-external-link" variant="ghost" color="neutral" size="xs" :to="`/topics/${row.tenant}/${row.namespace}/${row.topic}`" />
                  <UButton icon="i-lucide-trash-2" variant="ghost" color="error" size="xs" @click="deleteTarget = row" />
                </div>
              </td>
            </tr>
          </tbody>

          <!-- Empty state -->
          <tbody v-if="!loading && !filteredTopics.length">
            <tr>
              <td colspan="9">
                <div class="flex flex-col items-center justify-center py-16 text-center">
                  <div class="w-12 h-12 rounded-xl bg-neutral-800 flex items-center justify-center mb-3">
                    <UIcon name="i-lucide-radio" class="w-6 h-6 text-neutral-400" />
                  </div>
                  <p class="text-sm font-medium text-neutral-900 dark:text-neutral-100">No topics found</p>
                  <p class="text-xs text-neutral-500 mt-1">{{ search ? 'Try adjusting your search query' : 'Get started by creating one' }}</p>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Pagination -->
      <div v-if="!loading && filteredTopics.length > pageSize" class="flex items-center justify-between px-5 py-3 border-t border-neutral-800/60 bg-neutral-800/20">
        <div class="flex items-center gap-3">
          <span class="text-xs text-neutral-400">
            Showing {{ (page - 1) * pageSize + 1 }}-{{ Math.min(page * pageSize, filteredTopics.length) }} of {{ filteredTopics.length }}
          </span>
          <select
            :value="pageSize"
            @change="pageSize = Number(($event.target as HTMLSelectElement).value)"
            class="text-xs bg-neutral-800 border border-neutral-700 rounded px-2 py-1 text-neutral-300"
          >
            <option :value="25">25 / page</option>
            <option :value="50">50 / page</option>
            <option :value="100">100 / page</option>
          </select>
        </div>
        <div class="flex items-center gap-1">
          <UButton
            icon="i-lucide-chevron-left"
            variant="ghost"
            color="neutral"
            size="xs"
            :disabled="page <= 1"
            @click="page--"
          />
          <span class="text-xs text-neutral-400 px-2">{{ page }} / {{ totalPages }}</span>
          <UButton
            icon="i-lucide-chevron-right"
            variant="ghost"
            color="neutral"
            size="xs"
            :disabled="page >= totalPages"
            @click="page++"
          />
        </div>
      </div>
    </div>

    <!-- Create Modal -->
    <UModal v-model:open="showCreate">
      <template #header>
        <div class="flex items-center gap-3">
          <div class="flex items-center justify-center w-9 h-9 rounded-lg bg-primary/10">
            <UIcon name="i-lucide-radio" class="w-[18px] h-[18px] text-primary" />
          </div>
          <div>
            <h3 class="text-base font-semibold text-neutral-900 dark:text-white">Create Topic</h3>
            <p class="text-xs text-neutral-500">Create a new persistent topic</p>
          </div>
        </div>
      </template>
      <template #body>
        <div class="p-5 space-y-4">
          <div class="grid grid-cols-2 gap-4">
            <UFormField label="Tenant" required>
              <USelect v-model="form.tenant" :items="availableTenants" placeholder="Select a tenant" />
            </UFormField>
            <UFormField label="Namespace" required>
              <USelect v-model="form.namespace" :items="availableNamespaces" placeholder="Select a namespace" :disabled="!form.tenant" />
            </UFormField>
          </div>
          <UFormField label="Topic Name" required>
            <UInput v-model="form.topic" placeholder="my-topic" />
          </UFormField>
          <UFormField label="Partitions" hint="0 = non-partitioned">
            <UInput v-model.number="form.partitions" type="number" placeholder="0" />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton label="Cancel" variant="outline" color="neutral" @click="showCreate = false" />
          <UButton label="Create Topic" icon="i-lucide-plus" @click="createTopic" :disabled="!form.tenant || !form.namespace || !form.topic" />
        </div>
      </template>
    </UModal>

    <!-- Delete Confirm -->
    <SharedConfirmModal
      :open="!!deleteTarget"
      title="Delete Topic"
      :description="`This will permanently delete topic '${deleteTarget?.topic}' from ${deleteTarget?.tenant}/${deleteTarget?.namespace}.`"
      confirm-label="Delete Topic"
      destructive
      icon="i-lucide-trash-2"
      @update:open="deleteTarget = null"
      @confirm="confirmDelete"
    />
  </div>
</template>
