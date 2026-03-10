<script setup lang="ts">
const api = usePulsarApi()
const toast = useToast()
const pool = useConcurrencyPool(20)

const loading = ref(false)
const refreshing = ref(false)

interface TenantRow {
  name: string
  adminRoles: string[]
  allowedClusters: string[]
  namespaceCount: number
  topicCount: number
}

const tenantRows = ref<TenantRow[]>([])

async function loadTenants() {
  if (tenantRows.value.length === 0) {
    loading.value = true
  } else {
    refreshing.value = true
  }
  try {
    const tenantList = await api.tenants.list().catch(() => [])
    const rows: TenantRow[] = []

    // Fetch tenant info in parallel
    await pool.all(tenantList.map((name: string) => async () => {
      const info = await api.tenants.get(name).catch(() => ({}))
      rows.push({
        name,
        adminRoles: info?.adminRoles ?? [],
        allowedClusters: info?.allowedClusters ?? [],
        namespaceCount: 0,
        topicCount: 0,
      })
    }))

    tenantRows.value = rows
    // Fetch namespace/topic counts in background
    fetchAllCounts()
  } finally {
    loading.value = false
    refreshing.value = false
  }
}

async function fetchAllCounts() {
  await pool.all(
    tenantRows.value.map((row, idx) => async () => {
      try {
        const nsList = await api.namespaces.list(row.name).catch(() => [])
        const nsCount = nsList.length
        let topicCount = 0

        // Fetch topic counts in parallel per namespace
        await pool.all(nsList.map((ns: string) => async () => {
          const nsName = ns.includes('/') ? ns.split('/').pop()! : ns
          const [regular, partitioned] = await Promise.all([
            api.topics.list(row.name, nsName).catch(() => []),
            api.topics.listPartitioned(row.name, nsName).catch(() => []),
          ])
          const allTopics = new Set([...regular, ...partitioned])
          topicCount += allTopics.size
        }))

        tenantRows.value[idx] = {
          ...row,
          namespaceCount: nsCount,
          topicCount,
        }
      } catch { /* skip */ }
    })
  )
}

onMounted(loadTenants)

const search = ref('')

const filteredTenants = computed(() => {
  if (!search.value) return tenantRows.value
  const q = search.value.toLowerCase()
  return tenantRows.value.filter(r =>
    r.name.toLowerCase().includes(q) ||
    r.adminRoles.some(role => role.toLowerCase().includes(q)) ||
    r.allowedClusters.some(c => c.toLowerCase().includes(q))
  )
})

// Aggregates
const totalNamespaces = computed(() => tenantRows.value.reduce((s, t) => s + t.namespaceCount, 0))
const totalTopics = computed(() => tenantRows.value.reduce((s, t) => s + t.topicCount, 0))

// Create / Delete
const showCreate = ref(false)
const form = reactive({ name: '', adminRoles: '', allowedClusters: [] as string[] })
const availableClusters = ref<string[]>([])
const deleteTarget = ref<string | null>(null)

// Fetch clusters for the create form
async function loadClusters() {
  availableClusters.value = await api.clusters.list().catch(() => [])
}
onMounted(loadClusters)

async function createTenant() {
  if (!form.name) return
  try {
    await api.tenants.create(form.name, {
      adminRoles: form.adminRoles ? form.adminRoles.split(',').map(s => s.trim()).filter(Boolean) : [],
      allowedClusters: form.allowedClusters
    })
    toast.add({ title: 'Tenant created', color: 'success', icon: 'i-lucide-check-circle' })
    showCreate.value = false
    Object.assign(form, { name: '', adminRoles: '', allowedClusters: [] })
    loadTenants()
  } catch (e: any) {
    toast.add({ title: 'Failed to create tenant', description: e?.data?.reason || e?.message, color: 'error' })
  }
}

async function confirmDelete() {
  if (!deleteTarget.value) return
  try {
    await api.tenants.delete(deleteTarget.value)
    toast.add({ title: 'Tenant deleted', color: 'success', icon: 'i-lucide-check-circle' })
    deleteTarget.value = null
    loadTenants()
  } catch (e: any) {
    toast.add({ title: 'Failed to delete tenant', description: e?.data?.reason || e?.message, color: 'error' })
  }
}
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <SharedPageHeader
      title="Tenants"
      icon="i-lucide-building-2"
      description="Tenants are the top-level administrative unit in Pulsar"
    >
      <template #actions>
        <UInput
          v-model="search"
          placeholder="Search tenants..."
          icon="i-lucide-search"
          size="sm"
          class="w-56"
        />
        <SharedAutoRefresh @tick="loadTenants" />
        <UButton icon="i-lucide-refresh-cw" variant="outline" color="neutral" size="sm" :loading="loading || refreshing" @click="loadTenants" />
        <UButton label="Create" icon="i-lucide-plus" size="sm" @click="showCreate = true" />
      </template>
    </SharedPageHeader>

    <!-- Stats Cards -->
    <div class="grid grid-cols-2 lg:grid-cols-3 gap-3">
      <SharedStatsCard label="Total Tenants" :value="tenantRows.length" icon="i-lucide-building-2" color="primary" :loading="loading" />
      <SharedStatsCard label="Total Namespaces" :value="totalNamespaces" icon="i-lucide-folder-tree" color="secondary" :loading="loading" />
      <SharedStatsCard label="Total Topics" :value="totalTopics" icon="i-lucide-radio" color="success" :loading="loading" />
    </div>

    <!-- Tenant Table -->
    <div class="rounded-xl border border-neutral-800/60 overflow-hidden bg-neutral-900/40">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-neutral-800/60 bg-neutral-800/30">
              <th class="px-5 py-3 text-left text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Tenant</th>
              <th class="px-4 py-3 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Namespaces</th>
              <th class="px-4 py-3 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Topics</th>
              <th class="px-4 py-3 text-left text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Admin Roles</th>
              <th class="px-4 py-3 text-left text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Allowed Clusters</th>
              <th class="px-4 py-3 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider w-20" />
            </tr>
          </thead>
          <tbody v-if="loading" class="divide-y divide-neutral-800/60">
            <tr v-for="i in 5" :key="i">
              <td class="px-5 py-4"><div class="h-4 w-32 rounded bg-neutral-800 animate-pulse" /></td>
              <td class="px-4 py-4"><div class="h-4 w-10 rounded bg-neutral-800 animate-pulse ml-auto" /></td>
              <td class="px-4 py-4"><div class="h-4 w-10 rounded bg-neutral-800 animate-pulse ml-auto" /></td>
              <td class="px-4 py-4"><div class="h-4 w-24 rounded bg-neutral-800 animate-pulse" /></td>
              <td class="px-4 py-4"><div class="h-4 w-24 rounded bg-neutral-800 animate-pulse" /></td>
              <td class="px-4 py-4" />
            </tr>
          </tbody>
          <tbody v-else class="divide-y divide-neutral-800/60">
            <tr
              v-for="row in filteredTenants"
              :key="row.name"
              class="hover:bg-neutral-800/20 transition-colors group"
            >
              <!-- Tenant name -->
              <td class="px-5 py-3.5">
                <div class="flex items-center gap-2.5">
                  <span
                    class="w-2 h-2 rounded-full flex-shrink-0"
                    :class="row.namespaceCount > 0 ? 'bg-emerald-500' : 'bg-neutral-600'"
                  />
                  <NuxtLink
                    :to="`/tenants/${row.name}`"
                    class="text-sm font-medium text-primary hover:underline truncate max-w-xs"
                  >
                    {{ row.name }}
                  </NuxtLink>
                </div>
              </td>

              <!-- Namespaces count -->
              <td class="px-4 py-3.5 text-right">
                <span
                  class="text-xs tabular-nums font-mono"
                  :class="row.namespaceCount > 0 ? 'text-neutral-600 dark:text-neutral-300 font-semibold' : 'text-neutral-400'"
                >
                  {{ row.namespaceCount }}
                </span>
              </td>

              <!-- Topics count -->
              <td class="px-4 py-3.5 text-right">
                <span
                  class="text-xs tabular-nums font-mono"
                  :class="row.topicCount > 0 ? 'text-neutral-600 dark:text-neutral-300 font-semibold' : 'text-neutral-400'"
                >
                  {{ row.topicCount }}
                </span>
              </td>

              <!-- Admin Roles -->
              <td class="px-4 py-3.5">
                <div class="flex flex-wrap gap-1">
                  <UBadge
                    v-for="role in row.adminRoles"
                    :key="role"
                    :label="role"
                    color="primary"
                    variant="subtle"
                    size="xs"
                  />
                  <span v-if="!row.adminRoles.length" class="text-xs text-neutral-400">&mdash;</span>
                </div>
              </td>

              <!-- Allowed Clusters -->
              <td class="px-4 py-3.5">
                <div class="flex flex-wrap gap-1">
                  <UBadge
                    v-for="cluster in row.allowedClusters"
                    :key="cluster"
                    :label="cluster"
                    color="info"
                    variant="subtle"
                    size="xs"
                  />
                  <span v-if="!row.allowedClusters.length" class="text-xs text-neutral-400">&mdash;</span>
                </div>
              </td>

              <!-- Actions -->
              <td class="px-4 py-3.5 text-right">
                <div class="flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <UButton icon="i-lucide-external-link" variant="ghost" color="neutral" size="xs" :to="`/tenants/${row.name}`" />
                  <UButton icon="i-lucide-trash-2" variant="ghost" color="error" size="xs" @click="deleteTarget = row.name" />
                </div>
              </td>
            </tr>
          </tbody>

          <!-- Empty state -->
          <tbody v-if="!loading && !filteredTenants.length">
            <tr>
              <td colspan="6">
                <div class="flex flex-col items-center justify-center py-16 text-center">
                  <div class="w-12 h-12 rounded-xl bg-neutral-800 flex items-center justify-center mb-3">
                    <UIcon name="i-lucide-building-2" class="w-6 h-6 text-neutral-400" />
                  </div>
                  <p class="text-sm font-medium text-neutral-900 dark:text-neutral-100">No tenants found</p>
                  <p class="text-xs text-neutral-500 mt-1">{{ search ? 'Try adjusting your search query' : 'Get started by creating one' }}</p>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Create Modal -->
    <UModal v-model:open="showCreate">
      <template #header>
        <div class="flex items-center gap-3">
          <div class="flex items-center justify-center w-9 h-9 rounded-lg bg-primary/10">
            <UIcon name="i-lucide-building-2" class="w-[18px] h-[18px] text-primary" />
          </div>
          <div>
            <h3 class="text-base font-semibold text-neutral-900 dark:text-white">Create Tenant</h3>
            <p class="text-xs text-neutral-500">Set up a new tenant with admin roles and clusters</p>
          </div>
        </div>
      </template>
      <template #body>
        <div class="p-5 space-y-4">
          <UFormField label="Tenant Name" required>
            <UInput v-model="form.name" placeholder="my-organization" />
          </UFormField>
          <UFormField label="Admin Roles" hint="Comma separated">
            <UInput v-model="form.adminRoles" placeholder="admin, super-user" />
          </UFormField>
          <UFormField label="Allowed Clusters">
            <div class="flex flex-wrap gap-2">
              <label
                v-for="c in availableClusters"
                :key="c"
                class="flex items-center gap-2 rounded-lg border border-neutral-700/60 px-3 py-2 cursor-pointer transition-colors"
                :class="form.allowedClusters.includes(c) ? 'bg-primary/10 border-primary/40' : 'hover:bg-neutral-800/40'"
              >
                <input
                  type="checkbox"
                  :value="c"
                  v-model="form.allowedClusters"
                  class="accent-primary"
                />
                <span class="text-sm">{{ c }}</span>
              </label>
              <span v-if="!availableClusters.length" class="text-xs text-neutral-500">No clusters available</span>
            </div>
          </UFormField>
        </div>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton label="Cancel" variant="outline" color="neutral" @click="showCreate = false" />
          <UButton label="Create Tenant" icon="i-lucide-plus" @click="createTenant" :disabled="!form.name" />
        </div>
      </template>
    </UModal>

    <!-- Delete Confirm -->
    <SharedConfirmModal
      :open="!!deleteTarget"
      title="Delete Tenant"
      :description="`This will permanently delete tenant '${deleteTarget}' and all its resources.`"
      confirm-label="Delete Tenant"
      destructive
      icon="i-lucide-trash-2"
      @update:open="deleteTarget = null"
      @confirm="confirmDelete"
    />
  </div>
</template>
