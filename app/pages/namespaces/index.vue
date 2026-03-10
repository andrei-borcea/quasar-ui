<script setup lang="ts">
const api = usePulsarApi()
const toast = useToast()
const pool = useConcurrencyPool(20)

const loading = ref(false)
const refreshing = ref(false)
const loadingStats = ref(false)

interface NamespaceRow {
  tenant: string
  namespace: string
  fullName: string
  topicCount: number
  storageSize: number
  backlogSize: number
}

const namespaceRows = ref<NamespaceRow[]>([])
const availableTenants = ref<string[]>([])

// Pagination
const page = ref(1)
const pageSize = ref(50)

function fmtBytes(b: number): string {
  if (b >= 1_073_741_824) return `${(b / 1_073_741_824).toFixed(1)} GB`
  if (b >= 1_048_576) return `${(b / 1_048_576).toFixed(1)} MB`
  if (b >= 1024) return `${(b / 1024).toFixed(1)} KB`
  return `${b} B`
}

function fmtNum(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`
  return String(v)
}

async function loadNamespaces() {
  if (namespaceRows.value.length === 0) {
    loading.value = true
  } else {
    refreshing.value = true
  }
  try {
    const tenantList = await api.tenants.list().catch(() => [])
    availableTenants.value = tenantList
    const rows: NamespaceRow[] = []

    // Fetch namespaces for all tenants in parallel
    await pool.all(tenantList.map((tenant: string) => async () => {
      const nsList = await api.namespaces.list(tenant).catch(() => [])
      for (const ns of nsList) {
        const nsName = ns.includes('/') ? ns.split('/').pop()! : ns
        rows.push({
          tenant,
          namespace: nsName,
          fullName: `${tenant}/${nsName}`,
          topicCount: 0,
          storageSize: 0,
          backlogSize: 0,
        })
      }
    }))

    namespaceRows.value = rows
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
    const visible = pagedNamespaces.value
    await pool.all(visible.map((row) => async () => {
      try {
        const [regular, partitioned] = await Promise.all([
          api.topics.list(row.tenant, row.namespace).catch(() => []),
          api.topics.listPartitioned(row.tenant, row.namespace).catch(() => []),
        ])
        const allTopics = [...regular]
        for (const t of partitioned) {
          if (!(regular as string[]).includes(t)) allTopics.push(t)
        }

        let storageSize = 0
        let backlogSize = 0

        // Fetch stats per topic with concurrency limit
        await pool.all(
          allTopics.slice(0, 100).map((t) => async () => {
            const topicName = t.split('/').pop() || t
            try {
              const s = await api.topics.getStats(row.tenant, row.namespace, topicName)
              storageSize += s.storageSize ?? 0
              backlogSize += s.backlogSize ?? 0
            } catch { /* skip */ }
          })
        )

        const idx = namespaceRows.value.findIndex(r => r.fullName === row.fullName)
        if (idx >= 0) {
          const existing = namespaceRows.value[idx]!
          existing.topicCount = allTopics.length
          existing.storageSize = storageSize
          existing.backlogSize = backlogSize
        }
      } catch { /* skip */ }
    }))
  } finally {
    loadingStats.value = false
  }
}

onMounted(loadNamespaces)

const search = ref('')

const filteredNamespaces = computed(() => {
  if (!search.value) return namespaceRows.value
  const q = search.value.toLowerCase()
  return namespaceRows.value.filter(r =>
    r.namespace.toLowerCase().includes(q) ||
    r.tenant.toLowerCase().includes(q) ||
    r.fullName.toLowerCase().includes(q)
  )
})

const totalPages = computed(() => Math.max(1, Math.ceil(filteredNamespaces.value.length / pageSize.value)))

const pagedNamespaces = computed(() => {
  const start = (page.value - 1) * pageSize.value
  return filteredNamespaces.value.slice(start, start + pageSize.value)
})

watch(search, () => { page.value = 1 })
watch(page, () => fetchVisibleStats())
watch(pageSize, () => { page.value = 1; fetchVisibleStats() })

// Aggregates
const totalTopics = computed(() => namespaceRows.value.reduce((s, r) => s + r.topicCount, 0))
const totalStorage = computed(() => namespaceRows.value.reduce((s, r) => s + r.storageSize, 0))
const totalBacklog = computed(() => namespaceRows.value.reduce((s, r) => s + r.backlogSize, 0))

// Create / Delete
const showCreate = ref(false)
const form = reactive({ tenant: '', namespace: '' })
const deleteTarget = ref<NamespaceRow | null>(null)

async function createNamespace() {
  if (!form.tenant || !form.namespace) return
  try {
    await api.namespaces.create(form.tenant, form.namespace)
    toast.add({ title: 'Namespace created', color: 'success', icon: 'i-lucide-check-circle' })
    showCreate.value = false
    Object.assign(form, { tenant: '', namespace: '' })
    loadNamespaces()
  } catch (e: any) {
    toast.add({ title: 'Failed to create namespace', description: e?.data?.reason || e?.message, color: 'error' })
  }
}

async function confirmDelete() {
  if (!deleteTarget.value) return
  try {
    await api.namespaces.delete(deleteTarget.value.tenant, deleteTarget.value.namespace)
    toast.add({ title: 'Namespace deleted', color: 'success', icon: 'i-lucide-check-circle' })
    deleteTarget.value = null
    loadNamespaces()
  } catch (e: any) {
    toast.add({ title: 'Failed to delete namespace', description: e?.data?.reason || e?.message, color: 'error' })
  }
}
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <SharedPageHeader
      title="Namespaces"
      icon="i-lucide-folder-tree"
      description="Administrative units for grouping topics within tenants"
    >
      <template #actions>
        <UInput
          v-model="search"
          placeholder="Search namespaces..."
          icon="i-lucide-search"
          size="sm"
          class="w-56"
        />
        <SharedAutoRefresh @tick="loadNamespaces" />
        <UButton icon="i-lucide-refresh-cw" variant="outline" color="neutral" size="sm" :loading="loading || refreshing" @click="loadNamespaces" />
        <UButton label="Create" icon="i-lucide-plus" size="sm" @click="showCreate = true" />
      </template>
    </SharedPageHeader>

    <!-- Stats Cards -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <SharedStatsCard label="Namespaces" :value="namespaceRows.length" icon="i-lucide-folder-tree" color="primary" :loading="loading" />
      <SharedStatsCard label="Total Topics" :value="fmtNum(totalTopics)" icon="i-lucide-radio" color="secondary" :loading="loading" />
      <SharedStatsCard label="Total Storage" :value="fmtBytes(totalStorage)" icon="i-lucide-hard-drive" color="info" :loading="loading" />
      <SharedStatsCard label="Total Backlog" :value="fmtNum(totalBacklog)" icon="i-lucide-inbox" color="warning" :loading="loading" />
    </div>

    <!-- Namespace Table -->
    <div class="rounded-xl border border-neutral-800/60 overflow-hidden bg-neutral-900/40 relative">
      <div v-if="refreshing || loadingStats" class="absolute top-0 left-0 right-0 h-0.5 z-10 overflow-hidden">
        <div class="h-full bg-primary/60 animate-progress-bar" />
      </div>
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-neutral-800/60 bg-neutral-800/30">
              <th class="px-5 py-3 text-left text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Namespace</th>
              <th class="px-4 py-3 text-left text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Tenant</th>
              <th class="px-4 py-3 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Topics</th>
              <th class="px-4 py-3 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Storage</th>
              <th class="px-4 py-3 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Backlog</th>
              <th class="px-4 py-3 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider w-20" />
            </tr>
          </thead>
          <tbody v-if="loading" class="divide-y divide-neutral-800/60">
            <tr v-for="i in 6" :key="i">
              <td class="px-5 py-4"><div class="h-4 w-36 rounded bg-neutral-800 animate-pulse" /></td>
              <td class="px-4 py-4"><div class="h-4 w-20 rounded bg-neutral-800 animate-pulse" /></td>
              <td class="px-4 py-4"><div class="h-4 w-10 rounded bg-neutral-800 animate-pulse ml-auto" /></td>
              <td class="px-4 py-4"><div class="h-4 w-16 rounded bg-neutral-800 animate-pulse ml-auto" /></td>
              <td class="px-4 py-4"><div class="h-4 w-12 rounded bg-neutral-800 animate-pulse ml-auto" /></td>
              <td class="px-4 py-4" />
            </tr>
          </tbody>
          <tbody v-else class="divide-y divide-neutral-800/60">
            <tr
              v-for="row in pagedNamespaces"
              :key="row.fullName"
              class="hover:bg-neutral-800/20 transition-colors group"
            >
              <!-- Namespace name -->
              <td class="px-5 py-3.5">
                <div class="flex items-center gap-2.5">
                  <span
                    class="w-2 h-2 rounded-full flex-shrink-0"
                    :class="row.topicCount > 0 ? 'bg-emerald-500' : 'bg-neutral-600'"
                  />
                  <NuxtLink
                    :to="`/namespaces/${row.tenant}/${row.namespace}`"
                    class="text-sm font-medium text-primary hover:underline truncate max-w-xs"
                  >
                    {{ row.namespace }}
                  </NuxtLink>
                </div>
              </td>

              <!-- Tenant -->
              <td class="px-4 py-3.5">
                <NuxtLink
                  :to="`/tenants/${row.tenant}`"
                  class="text-xs text-neutral-500 hover:text-neutral-700 dark:hover:text-neutral-300"
                >
                  {{ row.tenant }}
                </NuxtLink>
              </td>

              <!-- Topics -->
              <td class="px-4 py-3.5 text-right">
                <span
                  class="text-xs tabular-nums font-mono"
                  :class="row.topicCount > 0 ? 'text-neutral-600 dark:text-neutral-300 font-semibold' : 'text-neutral-400'"
                >
                  {{ fmtNum(row.topicCount) }}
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

              <!-- Actions -->
              <td class="px-4 py-3.5 text-right">
                <div class="flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <UButton icon="i-lucide-external-link" variant="ghost" color="neutral" size="xs" :to="`/namespaces/${row.tenant}/${row.namespace}`" />
                  <UButton icon="i-lucide-trash-2" variant="ghost" color="error" size="xs" @click="deleteTarget = row" />
                </div>
              </td>
            </tr>
          </tbody>

          <!-- Empty state -->
          <tbody v-if="!loading && !filteredNamespaces.length">
            <tr>
              <td colspan="6">
                <div class="flex flex-col items-center justify-center py-16 text-center">
                  <div class="w-12 h-12 rounded-xl bg-neutral-800 flex items-center justify-center mb-3">
                    <UIcon name="i-lucide-folder-tree" class="w-6 h-6 text-neutral-400" />
                  </div>
                  <p class="text-sm font-medium text-neutral-900 dark:text-neutral-100">No namespaces found</p>
                  <p class="text-xs text-neutral-500 mt-1">{{ search ? 'Try adjusting your search query' : 'Get started by creating one' }}</p>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- Pagination -->
      <div v-if="!loading && filteredNamespaces.length > pageSize" class="flex items-center justify-between px-5 py-3 border-t border-neutral-800/60 bg-neutral-800/20">
        <div class="flex items-center gap-3">
          <span class="text-xs text-neutral-400">
            Showing {{ (page - 1) * pageSize + 1 }}-{{ Math.min(page * pageSize, filteredNamespaces.length) }} of {{ filteredNamespaces.length }}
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
          <UButton icon="i-lucide-chevron-left" variant="ghost" color="neutral" size="xs" :disabled="page <= 1" @click="page--" />
          <span class="text-xs text-neutral-400 px-2">{{ page }} / {{ totalPages }}</span>
          <UButton icon="i-lucide-chevron-right" variant="ghost" color="neutral" size="xs" :disabled="page >= totalPages" @click="page++" />
        </div>
      </div>
    </div>

    <!-- Create Modal -->
    <UModal v-model:open="showCreate">
      <template #header>
        <div class="flex items-center gap-3">
          <div class="flex items-center justify-center w-9 h-9 rounded-lg bg-primary/10">
            <UIcon name="i-lucide-folder-tree" class="w-[18px] h-[18px] text-primary" />
          </div>
          <div>
            <h3 class="text-base font-semibold text-neutral-900 dark:text-white">Create Namespace</h3>
            <p class="text-xs text-neutral-500">Create a new namespace within a tenant</p>
          </div>
        </div>
      </template>
      <template #body>
        <div class="p-5 space-y-4">
          <UFormField label="Tenant" required>
            <USelect v-model="form.tenant" :items="availableTenants" placeholder="Select a tenant" />
          </UFormField>
          <UFormField label="Namespace" required>
            <UInput v-model="form.namespace" placeholder="my-namespace" />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton label="Cancel" variant="outline" color="neutral" @click="showCreate = false" />
          <UButton label="Create Namespace" icon="i-lucide-plus" @click="createNamespace" :disabled="!form.tenant || !form.namespace" />
        </div>
      </template>
    </UModal>

    <!-- Delete Confirm -->
    <SharedConfirmModal
      :open="!!deleteTarget"
      title="Delete Namespace"
      :description="`This will permanently delete namespace '${deleteTarget?.tenant}/${deleteTarget?.namespace}'.`"
      confirm-label="Delete Namespace"
      destructive
      icon="i-lucide-trash-2"
      @update:open="deleteTarget = null"
      @confirm="confirmDelete"
    />
  </div>
</template>
