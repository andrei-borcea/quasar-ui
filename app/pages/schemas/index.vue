<script setup lang="ts">
const api = usePulsarApi()
const toast = useToast()

const form = reactive({ tenant: '', namespace: '', topic: '' })
const schema = ref<any>(null)
const loading = ref(false)
const searched = ref(false)

const availableTenants = ref<string[]>([])
const tenantNamespaces = ref<Record<string, string[]>>({})
const nsTopics = ref<Record<string, string[]>>({})

const availableNamespaces = computed(() => tenantNamespaces.value[form.tenant] ?? [])
const availableTopics = computed(() => nsTopics.value[`${form.tenant}/${form.namespace}`] ?? [])

watch(() => form.tenant, () => { form.namespace = ''; form.topic = '' })
watch(() => form.namespace, async () => {
  form.topic = ''
  if (!form.tenant || !form.namespace) return
  const key = `${form.tenant}/${form.namespace}`
  if (nsTopics.value[key]) return
  const topics = await api.topics.list(form.tenant, form.namespace).catch(() => [])
  nsTopics.value[key] = topics.map((t: string) => t.split('/').pop() || t)
})

async function loadOptions() {
  const tenants = await api.tenants.list().catch(() => [])
  availableTenants.value = tenants
  const nsMap: Record<string, string[]> = {}
  for (const t of tenants) {
    const nsList = await api.namespaces.list(t).catch(() => [])
    nsMap[t] = nsList.map(ns => ns.includes('/') ? ns.split('/').pop()! : ns)
  }
  tenantNamespaces.value = nsMap
}
onMounted(loadOptions)

async function fetchSchema() {
  if (!form.tenant || !form.namespace || !form.topic) return
  loading.value = true
  searched.value = true
  try {
    schema.value = await api.schemas.get(form.tenant, form.namespace, form.topic)
  } catch {
    schema.value = null
  } finally {
    loading.value = false
  }
}

async function deleteSchema() {
  try {
    await api.schemas.delete(form.tenant, form.namespace, form.topic)
    toast.add({ title: 'Schema deleted', color: 'success', icon: 'i-lucide-check-circle' })
    schema.value = null
  } catch (e: any) {
    toast.add({ title: 'Failed to delete schema', description: e?.data?.reason || e?.message, color: 'error' })
  }
}
</script>

<template>
  <div class="space-y-6">
    <SharedPageHeader
      title="Schemas"
      description="Inspect and manage topic schemas"
      icon="i-lucide-file-json-2"
    />

    <!-- Lookup form -->
    <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-5 space-y-4">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <UFormField label="Tenant">
          <USelect v-model="form.tenant" :items="availableTenants" placeholder="Select tenant" size="sm" />
        </UFormField>
        <UFormField label="Namespace">
          <USelect v-model="form.namespace" :items="availableNamespaces" placeholder="Select namespace" size="sm" :disabled="!form.tenant" />
        </UFormField>
        <UFormField label="Topic">
          <USelect v-model="form.topic" :items="availableTopics" placeholder="Select topic" size="sm" :disabled="!form.namespace" />
        </UFormField>
      </div>
      <div class="flex items-center gap-2">
        <UButton label="Fetch Schema" icon="i-lucide-search" size="sm" :loading="loading" @click="fetchSchema" :disabled="!form.topic" />
        <UButton v-if="schema" label="Delete" icon="i-lucide-trash-2" color="error" variant="outline" size="sm" @click="deleteSchema" />
      </div>
    </div>

    <SharedJsonViewer v-if="schema" :data="schema" title="Schema Definition" />

    <SharedEmptyState
      v-else-if="searched && !loading"
      icon="i-lucide-file-json-2"
      title="No schema found"
      description="This topic doesn't have a schema registered, or the topic doesn't exist."
    />
    <SharedEmptyState
      v-else-if="!searched"
      icon="i-lucide-file-json-2"
      title="Schema Lookup"
      description="Enter a topic's coordinates above and click Fetch Schema to view its schema definition."
    />
  </div>
</template>
