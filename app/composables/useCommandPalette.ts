export interface CommandItem {
  id: string
  label: string
  description?: string
  icon: string
  category: 'navigation' | 'cluster' | 'tenant' | 'namespace' | 'topic' | 'function' | 'action'
  to?: string
  action?: () => void
}

const open = ref(false)
const items = ref<CommandItem[]>([])
const loading = ref(false)
const lastFetched = ref(0)

const CACHE_TTL = 120_000 // 2 minutes
const MAX_TOPIC_ITEMS = 500

export function useCommandPalette() {
  const api = usePulsarApi()
  const pool = useConcurrencyPool(10)
  const { authenticated } = usePulsarAuth()

  const staticItems: CommandItem[] = [
    { id: 'nav-overview', label: 'Overview', description: 'Dashboard overview', icon: 'i-lucide-layout-dashboard', category: 'navigation', to: '/' },
    { id: 'nav-clusters', label: 'Clusters', description: 'Manage clusters', icon: 'i-lucide-network', category: 'navigation', to: '/clusters' },
    { id: 'nav-brokers', label: 'Brokers', description: 'Broker health & metrics', icon: 'i-lucide-cpu', category: 'navigation', to: '/brokers' },
    { id: 'nav-tenants', label: 'Tenants', description: 'Manage tenants', icon: 'i-lucide-building-2', category: 'navigation', to: '/tenants' },
    { id: 'nav-namespaces', label: 'Namespaces', description: 'Manage namespaces', icon: 'i-lucide-folders', category: 'navigation', to: '/namespaces' },
    { id: 'nav-topics', label: 'Topics', description: 'Browse topics', icon: 'i-lucide-radio', category: 'navigation', to: '/topics' },
    { id: 'nav-schemas', label: 'Schemas', description: 'Schema registry', icon: 'i-lucide-file-code-2', category: 'navigation', to: '/schemas' },
    { id: 'nav-functions', label: 'Functions', description: 'Pulsar Functions', icon: 'i-lucide-terminal-square', category: 'navigation', to: '/functions' },
    { id: 'nav-settings', label: 'Settings', description: 'Connection settings', icon: 'i-lucide-settings', category: 'navigation', to: '/settings' },
  ]

  async function fetchResources() {
    if (!authenticated.value) return
    if (Date.now() - lastFetched.value < CACHE_TTL && items.value.length > staticItems.length) return

    loading.value = true
    const dynamicItems: CommandItem[] = []
    let topicCount = 0

    try {
      const [clusterList, tenantList] = await Promise.all([
        api.clusters.list().catch(() => []),
        api.tenants.list().catch(() => []),
      ])

      for (const c of clusterList) {
        dynamicItems.push({
          id: `cluster-${c}`,
          label: c,
          description: 'Cluster',
          icon: 'i-lucide-network',
          category: 'cluster',
          to: `/clusters/${c}`,
        })
      }

      for (const t of tenantList) {
        dynamicItems.push({
          id: `tenant-${t}`,
          label: t,
          description: 'Tenant',
          icon: 'i-lucide-building-2',
          category: 'tenant',
          to: `/tenants/${t}`,
        })
      }

      // Fetch namespaces and topics per tenant (concurrency-limited)
      await pool.all(tenantList.map((tenant: string) => async () => {
        const nsList = await api.namespaces.list(tenant).catch(() => [])
        for (const ns of nsList) {
          const nsName = ns.includes('/') ? ns.split('/').pop()! : ns
          dynamicItems.push({
            id: `ns-${tenant}-${nsName}`,
            label: `${tenant}/${nsName}`,
            description: 'Namespace',
            icon: 'i-lucide-folders',
            category: 'namespace',
            to: `/namespaces/${tenant}/${nsName}`,
          })

          // Cap total topic items to avoid memory issues
          if (topicCount < MAX_TOPIC_ITEMS) {
            const topics = await api.topics.list(tenant, nsName).catch(() => [])
            for (const t of topics) {
              if (topicCount >= MAX_TOPIC_ITEMS) break
              const topicName = t.split('/').pop() || t
              dynamicItems.push({
                id: `topic-${tenant}-${nsName}-${topicName}`,
                label: topicName,
                description: `${tenant}/${nsName}`,
                icon: 'i-lucide-radio',
                category: 'topic',
                to: `/topics/${tenant}/${nsName}/${topicName}`,
              })
              topicCount++
            }
          }

          // Functions
          const fns = await api.functions.list(tenant, nsName).catch(() => [])
          for (const fn of fns) {
            dynamicItems.push({
              id: `fn-${tenant}-${nsName}-${fn}`,
              label: fn,
              description: `${tenant}/${nsName}`,
              icon: 'i-lucide-terminal-square',
              category: 'function',
              to: `/functions/${tenant}/${nsName}/${fn}`,
            })
          }
        }
      }))

      items.value = [...staticItems, ...dynamicItems]
      lastFetched.value = Date.now()
    } catch {
      // Keep whatever we had
      if (!items.value.length) items.value = [...staticItems]
    } finally {
      loading.value = false
    }
  }

  function toggle() {
    open.value = !open.value
    if (open.value) fetchResources()
  }

  function close() {
    open.value = false
  }

  // Init with static items
  if (!items.value.length) items.value = [...staticItems]

  return { open, items, loading, toggle, close, fetchResources }
}
