<script setup lang="ts">
const api = usePulsarApi()
const toast = useToast()

const loading = ref(false)
const refreshing = ref(false)

interface FunctionRow {
  tenant: string
  namespace: string
  name: string
  status: 'Running' | 'Stopped' | 'Unknown'
  numRunning: number
  numInstances: number
}

const functionRows = ref<FunctionRow[]>([])

async function loadFunctions() {
  if (functionRows.value.length === 0) {
    loading.value = true
  } else {
    refreshing.value = true
  }
  try {
    const tenantList = await api.tenants.list().catch(() => [])
    const rows: FunctionRow[] = []
    for (const tenant of tenantList) {
      const nsList = await api.namespaces.list(tenant).catch(() => [])
      for (const ns of nsList) {
        const nsName = ns.includes('/') ? ns.split('/').pop()! : ns
        const fnList = await api.functions.list(tenant, nsName).catch(() => [])
        for (const fn of fnList) {
          rows.push({
            tenant,
            namespace: nsName,
            name: fn,
            status: 'Unknown',
            numRunning: 0,
            numInstances: 0,
          })
        }
      }
    }
    functionRows.value = rows
    fetchAllStatuses()
  } finally {
    loading.value = false
    refreshing.value = false
  }
}

async function fetchAllStatuses() {
  await Promise.allSettled(
    functionRows.value.map(async (row, idx) => {
      try {
        const s = await api.functions.getStatus(row.tenant, row.namespace, row.name)
        const numRunning = s.instances?.filter((i: any) => i.status?.running).length ?? 0
        const numInstances = s.numInstances ?? s.instances?.length ?? 0
        functionRows.value[idx] = {
          ...row,
          status: numRunning > 0 ? 'Running' : 'Stopped',
          numRunning,
          numInstances,
        }
      } catch { /* skip */ }
    })
  )
}

onMounted(loadFunctions)

const search = ref('')

const filteredFunctions = computed(() => {
  if (!search.value) return functionRows.value
  const q = search.value.toLowerCase()
  return functionRows.value.filter(r =>
    r.name.toLowerCase().includes(q) ||
    r.namespace.toLowerCase().includes(q) ||
    r.tenant.toLowerCase().includes(q)
  )
})

// Aggregates
const totalFunctions = computed(() => functionRows.value.length)
const totalRunning = computed(() => functionRows.value.filter(r => r.status === 'Running').length)
const totalStopped = computed(() => functionRows.value.filter(r => r.status === 'Stopped').length)

// Actions
const deleteTarget = ref<FunctionRow | null>(null)

async function handleAction(action: 'start' | 'stop' | 'restart', row: FunctionRow) {
  try {
    await api.functions[action](row.tenant, row.namespace, row.name)
    toast.add({ title: `Function ${action}ed`, color: 'success', icon: 'i-lucide-check-circle' })
    // Refresh status for this function
    try {
      const s = await api.functions.getStatus(row.tenant, row.namespace, row.name)
      const idx = functionRows.value.findIndex(r => r.tenant === row.tenant && r.namespace === row.namespace && r.name === row.name)
      if (idx !== -1) {
        const numRunning = s.instances?.filter((i: any) => i.status?.running).length ?? 0
        const numInstances = s.numInstances ?? s.instances?.length ?? 0
        functionRows.value[idx] = {
          ...functionRows.value[idx],
          status: numRunning > 0 ? 'Running' : 'Stopped',
          numRunning,
          numInstances,
        }
      }
    } catch { /* skip */ }
  } catch (e: any) {
    toast.add({ title: `Failed to ${action} function`, description: e?.data?.reason || e?.message, color: 'error' })
  }
}

async function confirmDelete() {
  if (!deleteTarget.value) return
  try {
    await api.functions.delete(deleteTarget.value.tenant, deleteTarget.value.namespace, deleteTarget.value.name)
    toast.add({ title: 'Function deleted', color: 'success', icon: 'i-lucide-check-circle' })
    deleteTarget.value = null
    loadFunctions()
  } catch (e: any) {
    toast.add({ title: 'Failed to delete function', description: e?.data?.reason || e?.message, color: 'error' })
  }
}
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <SharedPageHeader
      title="Functions"
      icon="i-lucide-workflow"
      description="Pulsar Functions for lightweight stream processing"
    >
      <template #actions>
        <UInput
          v-model="search"
          placeholder="Search functions..."
          icon="i-lucide-search"
          size="sm"
          class="w-56"
        />
        <SharedAutoRefresh @tick="loadFunctions" />
        <UButton icon="i-lucide-refresh-cw" variant="outline" color="neutral" size="sm" :loading="loading || refreshing" @click="loadFunctions" />
      </template>
    </SharedPageHeader>

    <!-- Stats Cards -->
    <div class="grid grid-cols-3 gap-3">
      <SharedStatsCard label="Total Functions" :value="totalFunctions" icon="i-lucide-workflow" color="primary" :loading="loading" />
      <SharedStatsCard label="Running" :value="totalRunning" icon="i-lucide-play" color="success" :loading="loading" />
      <SharedStatsCard label="Stopped" :value="totalStopped" icon="i-lucide-square" color="error" :loading="loading" />
    </div>

    <!-- Functions Table -->
    <div class="rounded-xl border border-neutral-800/60 overflow-hidden bg-neutral-900/40">
      <div class="overflow-x-auto">
        <table class="w-full text-sm">
          <thead>
            <tr class="border-b border-neutral-800/60 bg-neutral-800/30">
              <th class="px-5 py-3 text-left text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Function</th>
              <th class="px-4 py-3 text-left text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Namespace</th>
              <th class="px-4 py-3 text-center text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Status</th>
              <th class="px-4 py-3 text-center text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">Instances</th>
              <th class="px-4 py-3 text-right text-[11px] font-semibold text-neutral-500 uppercase tracking-wider w-32" />
            </tr>
          </thead>

          <!-- Loading skeleton -->
          <tbody v-if="loading" class="divide-y divide-neutral-800/60">
            <tr v-for="i in 6" :key="i">
              <td class="px-5 py-4"><div class="h-4 w-40 rounded bg-neutral-800 animate-pulse" /></td>
              <td class="px-4 py-4"><div class="h-4 w-28 rounded bg-neutral-800 animate-pulse" /></td>
              <td class="px-4 py-4"><div class="h-4 w-16 rounded bg-neutral-800 animate-pulse mx-auto" /></td>
              <td class="px-4 py-4"><div class="h-4 w-12 rounded bg-neutral-800 animate-pulse mx-auto" /></td>
              <td class="px-4 py-4" />
            </tr>
          </tbody>

          <!-- Data rows -->
          <tbody v-else class="divide-y divide-neutral-800/60">
            <tr
              v-for="row in filteredFunctions"
              :key="`${row.tenant}/${row.namespace}/${row.name}`"
              class="hover:bg-neutral-800/20 transition-colors group"
            >
              <!-- Function name -->
              <td class="px-5 py-3.5">
                <div class="flex items-center gap-2.5">
                  <span
                    class="w-2 h-2 rounded-full flex-shrink-0"
                    :class="row.status === 'Running' ? 'bg-emerald-500' : 'bg-red-500'"
                  />
                  <NuxtLink
                    :to="`/functions/${row.tenant}/${row.namespace}/${row.name}`"
                    class="text-sm font-medium text-primary hover:underline truncate max-w-xs"
                  >
                    {{ row.name }}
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

              <!-- Status -->
              <td class="px-4 py-3.5 text-center">
                <UBadge
                  :label="row.status"
                  :color="row.status === 'Running' ? 'success' : 'error'"
                  variant="subtle"
                  size="xs"
                />
              </td>

              <!-- Instances -->
              <td class="px-4 py-3.5 text-center">
                <span class="text-xs tabular-nums text-neutral-500">
                  <span :class="row.numRunning > 0 ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : ''">{{ row.numRunning }}</span>
                  <span class="text-neutral-300 dark:text-neutral-600 mx-0.5">/</span>
                  <span>{{ row.numInstances }}</span>
                </span>
              </td>

              <!-- Actions -->
              <td class="px-4 py-3.5 text-right">
                <div class="flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <UButton icon="i-lucide-play" variant="ghost" color="success" size="xs" @click="handleAction('start', row)" />
                  <UButton icon="i-lucide-square" variant="ghost" color="warning" size="xs" @click="handleAction('stop', row)" />
                  <UButton icon="i-lucide-rotate-cw" variant="ghost" color="info" size="xs" @click="handleAction('restart', row)" />
                  <UButton icon="i-lucide-trash-2" variant="ghost" color="error" size="xs" @click="deleteTarget = row" />
                </div>
              </td>
            </tr>
          </tbody>

          <!-- Empty state -->
          <tbody v-if="!loading && !filteredFunctions.length">
            <tr>
              <td colspan="5">
                <div class="flex flex-col items-center justify-center py-16 text-center">
                  <div class="w-12 h-12 rounded-xl bg-neutral-800 flex items-center justify-center mb-3">
                    <UIcon name="i-lucide-workflow" class="w-6 h-6 text-neutral-400" />
                  </div>
                  <p class="text-sm font-medium text-neutral-900 dark:text-neutral-100">No functions found</p>
                  <p class="text-xs text-neutral-500 mt-1">{{ search ? 'Try adjusting your search query' : 'No functions are registered yet' }}</p>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- Delete Confirm -->
    <SharedConfirmModal
      :open="!!deleteTarget"
      title="Delete Function"
      :description="`This will permanently delete function '${deleteTarget?.name}' from ${deleteTarget?.tenant}/${deleteTarget?.namespace}.`"
      confirm-label="Delete Function"
      destructive
      icon="i-lucide-trash-2"
      @update:open="deleteTarget = null"
      @confirm="confirmDelete"
    />
  </div>
</template>
