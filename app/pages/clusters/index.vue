<script setup lang="ts">
const api = usePulsarApi()
const toast = useToast()

const loading = ref(false)
const refreshing = ref(false)

interface ClusterRow {
  name: string
  serviceUrl: string
  brokerServiceUrl: string
  brokerCount: number
}

const clusterRows = ref<ClusterRow[]>([])

async function loadClusters() {
  if (clusterRows.value.length === 0) {
    loading.value = true
  } else {
    refreshing.value = true
  }
  try {
    const names = await api.clusters.list().catch(() => [])
    clusterRows.value = names.map((name: string) => ({
      name,
      serviceUrl: '',
      brokerServiceUrl: '',
      brokerCount: -1,
    }))
    // Fetch extra data in background
    fetchClusterDetails()
  } finally {
    loading.value = false
    refreshing.value = false
  }
}

async function fetchClusterDetails() {
  await Promise.allSettled(
    clusterRows.value.map(async (row, idx) => {
      try {
        const [info, brokers] = await Promise.all([
          api.clusters.get(row.name).catch(() => null),
          api.brokers.list(row.name).catch(() => []),
        ])
        clusterRows.value[idx] = {
          ...row,
          serviceUrl: info?.serviceUrl ?? '',
          brokerServiceUrl: info?.brokerServiceUrl ?? '',
          brokerCount: Array.isArray(brokers) ? brokers.length : 0,
        }
      } catch { /* skip */ }
    })
  )
}

onMounted(loadClusters)

const search = ref('')

const filteredClusters = computed(() => {
  if (!search.value) return clusterRows.value
  const q = search.value.toLowerCase()
  return clusterRows.value.filter(r =>
    r.name.toLowerCase().includes(q) ||
    r.serviceUrl.toLowerCase().includes(q)
  )
})

// Aggregates
const totalBrokers = computed(() =>
  clusterRows.value.reduce((s, c) => s + (c.brokerCount > 0 ? c.brokerCount : 0), 0)
)

// Create / Delete
const showCreate = ref(false)
const form = reactive({ name: '', serviceUrl: 'http://localhost:8080', brokerServiceUrl: '' })
const deleteTarget = ref<ClusterRow | null>(null)

async function createCluster() {
  if (!form.name) return
  try {
    await api.clusters.create(form.name, {
      serviceUrl: form.serviceUrl,
      brokerServiceUrl: form.brokerServiceUrl || undefined
    })
    toast.add({ title: 'Cluster created successfully', color: 'success', icon: 'i-lucide-check-circle' })
    showCreate.value = false
    Object.assign(form, { name: '', serviceUrl: 'http://localhost:8080', brokerServiceUrl: '' })
    loadClusters()
  } catch (e: any) {
    toast.add({ title: 'Failed to create cluster', description: e?.data?.reason || e?.message, color: 'error' })
  }
}

async function confirmDelete() {
  if (!deleteTarget.value) return
  try {
    await api.clusters.delete(deleteTarget.value.name)
    toast.add({ title: 'Cluster deleted', color: 'success', icon: 'i-lucide-check-circle' })
    deleteTarget.value = null
    loadClusters()
  } catch (e: any) {
    toast.add({ title: 'Failed to delete cluster', description: e?.data?.reason || e?.message, color: 'error' })
  }
}
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <SharedPageHeader
      title="Clusters"
      icon="i-lucide-server"
      description="Manage your Pulsar clusters and monitor broker health"
    >
      <template #actions>
        <UInput
          v-model="search"
          placeholder="Search clusters..."
          icon="i-lucide-search"
          size="sm"
          class="w-56"
        />
        <SharedAutoRefresh @tick="loadClusters" />
        <UButton icon="i-lucide-refresh-cw" variant="outline" color="neutral" size="sm" :loading="loading || refreshing" @click="loadClusters" />
        <UButton label="Create" icon="i-lucide-plus" size="sm" @click="showCreate = true" />
      </template>
    </SharedPageHeader>

    <!-- Stats Cards -->
    <div class="grid grid-cols-2 gap-3">
      <SharedStatsCard label="Total Clusters" :value="clusterRows.length" icon="i-lucide-server" color="primary" :loading="loading" />
      <SharedStatsCard label="Total Brokers" :value="totalBrokers" icon="i-lucide-cpu" color="success" :loading="loading" />
    </div>

    <!-- Cluster Table -->
    <div class="rounded-xl border border-neutral-800/60 overflow-hidden bg-neutral-900/40">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-neutral-800/60 bg-neutral-800/30">
              <th class="px-5 py-3 text-left text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Cluster</th>
              <th class="px-4 py-3 text-left text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Service URL</th>
              <th class="px-4 py-3 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Brokers</th>
              <th class="px-4 py-3 text-left text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Broker Service URL</th>
              <th class="px-4 py-3 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider w-20" />
            </tr>
          </thead>
          <tbody v-if="loading" class="divide-y divide-neutral-800/60">
            <tr v-for="i in 4" :key="i">
              <td class="px-5 py-4"><div class="h-4 w-32 rounded bg-neutral-800 animate-pulse" /></td>
              <td class="px-4 py-4"><div class="h-4 w-48 rounded bg-neutral-800 animate-pulse" /></td>
              <td class="px-4 py-4"><div class="h-4 w-10 rounded bg-neutral-800 animate-pulse ml-auto" /></td>
              <td class="px-4 py-4"><div class="h-4 w-44 rounded bg-neutral-800 animate-pulse" /></td>
              <td class="px-4 py-4" />
            </tr>
          </tbody>
          <tbody v-else class="divide-y divide-neutral-800/60">
            <tr
              v-for="row in filteredClusters"
              :key="row.name"
              class="hover:bg-neutral-800/20 transition-colors group"
            >
              <!-- Cluster name -->
              <td class="px-5 py-3.5">
                <div class="flex items-center gap-2.5">
                  <span
                    class="w-2 h-2 rounded-full flex-shrink-0"
                    :class="row.brokerCount > 0 ? 'bg-emerald-500' : 'bg-neutral-600'"
                  />
                  <NuxtLink
                    :to="`/clusters/${row.name}`"
                    class="text-sm font-medium text-primary hover:underline truncate max-w-xs"
                  >
                    {{ row.name }}
                  </NuxtLink>
                </div>
              </td>

              <!-- Service URL -->
              <td class="px-4 py-3.5">
                <code v-if="row.serviceUrl" class="text-xs font-mono text-neutral-600 dark:text-neutral-300 bg-neutral-800 px-1.5 py-0.5 rounded">
                  {{ row.serviceUrl }}
                </code>
                <span v-else class="text-xs text-neutral-400">--</span>
              </td>

              <!-- Brokers count -->
              <td class="px-4 py-3.5 text-right">
                <span
                  class="text-xs tabular-nums font-mono"
                  :class="row.brokerCount > 0 ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-neutral-400'"
                >
                  {{ row.brokerCount >= 0 ? row.brokerCount : '--' }}
                </span>
              </td>

              <!-- Broker Service URL -->
              <td class="px-4 py-3.5">
                <code v-if="row.brokerServiceUrl" class="text-xs font-mono text-neutral-600 dark:text-neutral-300 bg-neutral-800 px-1.5 py-0.5 rounded">
                  {{ row.brokerServiceUrl }}
                </code>
                <span v-else class="text-xs text-neutral-400">--</span>
              </td>

              <!-- Actions -->
              <td class="px-4 py-3.5 text-right">
                <div class="flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <UButton icon="i-lucide-external-link" variant="ghost" color="neutral" size="xs" :to="`/clusters/${row.name}`" />
                  <UButton icon="i-lucide-trash-2" variant="ghost" color="error" size="xs" @click="deleteTarget = row" />
                </div>
              </td>
            </tr>
          </tbody>

          <!-- Empty state -->
          <tbody v-if="!loading && !filteredClusters.length">
            <tr>
              <td colspan="5">
                <div class="flex flex-col items-center justify-center py-16 text-center">
                  <div class="w-12 h-12 rounded-xl bg-neutral-800 flex items-center justify-center mb-3">
                    <UIcon name="i-lucide-server" class="w-6 h-6 text-neutral-400" />
                  </div>
                  <p class="text-sm font-medium text-neutral-900 dark:text-neutral-100">No clusters found</p>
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
            <UIcon name="i-lucide-server" class="w-[18px] h-[18px] text-primary" />
          </div>
          <div>
            <h3 class="text-base font-semibold text-neutral-900 dark:text-white">Create Cluster</h3>
            <p class="text-xs text-neutral-500">Register a new Pulsar cluster</p>
          </div>
        </div>
      </template>
      <template #body>
        <div class="p-5 space-y-4">
          <UFormField label="Cluster Name" required>
            <UInput v-model="form.name" placeholder="us-east-1" />
          </UFormField>
          <UFormField label="Service URL" required>
            <UInput v-model="form.serviceUrl" placeholder="http://localhost:8080" />
          </UFormField>
          <UFormField label="Broker Service URL" hint="Optional">
            <UInput v-model="form.brokerServiceUrl" placeholder="pulsar://localhost:6650" />
          </UFormField>
        </div>
      </template>
      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton label="Cancel" variant="outline" color="neutral" @click="showCreate = false" />
          <UButton label="Create Cluster" icon="i-lucide-plus" @click="createCluster" :disabled="!form.name" />
        </div>
      </template>
    </UModal>

    <!-- Delete Confirm -->
    <SharedConfirmModal
      :open="!!deleteTarget"
      title="Delete Cluster"
      :description="`This will permanently delete cluster '${deleteTarget?.name}'. This action cannot be undone.`"
      confirm-label="Delete Cluster"
      destructive
      icon="i-lucide-trash-2"
      @update:open="deleteTarget = null"
      @confirm="confirmDelete"
    />
  </div>
</template>
