export function usePulsarApi() {
  const { getToken, getUrl } = usePulsarAuth()

  async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
    const url = `/api/pulsar${path}`
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    }
    const token = getToken()
    if (token) headers['x-pulsar-token'] = token
    const pulsarUrl = getUrl()
    if (pulsarUrl) headers['x-pulsar-url'] = pulsarUrl
    const res = await $fetch<T>(url, {
      ...options,
      headers,
    } as any)
    return res as T
  }

  function get<T>(path: string) {
    return request<T>(path)
  }

  function post<T>(path: string, body?: unknown) {
    return request<T>(path, { method: 'POST', body: body ? JSON.stringify(body) : undefined })
  }

  function put<T>(path: string, body?: unknown) {
    return request<T>(path, { method: 'PUT', body: body ? JSON.stringify(body) : undefined })
  }

  function del<T>(path: string) {
    return request<T>(path, { method: 'DELETE' })
  }

  // Clusters
  const clusters = {
    list: () => get<string[]>('/admin/v2/clusters'),
    get: (cluster: string) => get<any>(`/admin/v2/clusters/${cluster}`),
    create: (cluster: string, data: any) => put<void>(`/admin/v2/clusters/${cluster}`, data),
    update: (cluster: string, data: any) => post<void>(`/admin/v2/clusters/${cluster}`, data),
    delete: (cluster: string) => del<void>(`/admin/v2/clusters/${cluster}`),
    getPeerClusters: (cluster: string) => get<string[]>(`/admin/v2/clusters/${cluster}/peers`),
    setPeerClusters: (cluster: string, peers: string[]) => post<void>(`/admin/v2/clusters/${cluster}/peers`, peers),
  }

  // Brokers
  const brokers = {
    list: (cluster: string) => get<any[]>(`/admin/v2/brokers/${cluster}`),
    getOwnedNamespaces: (cluster: string, broker: string) => get<any>(`/admin/v2/brokers/${cluster}/${broker}/ownedNamespaces`),
    getLeader: () => get<any>('/admin/v2/brokers/leaderBroker'),
    getDynamicConfig: () => get<any>('/admin/v2/brokers/configuration/values'),
    getConfigKeys: () => get<string[]>('/admin/v2/brokers/configuration'),
    updateConfig: (key: string, value: string) => post<void>(`/admin/v2/brokers/configuration/${key}/${value}`),
    health: () => get<any>('/admin/v2/brokers/health'),
    getLoadReport: () => get<any>('/admin/v2/broker-stats/load-report'),
    getTopicStats: () => get<any>('/admin/v2/broker-stats/topics'),
    getMetrics: () => get<any>('/admin/v2/broker-stats/allocator-stats'),
  }

  // Tenants
  const tenants = {
    list: () => get<string[]>('/admin/v2/tenants'),
    get: (tenant: string) => get<any>(`/admin/v2/tenants/${tenant}`),
    create: (tenant: string, data: any) => put<void>(`/admin/v2/tenants/${tenant}`, data),
    update: (tenant: string, data: any) => post<void>(`/admin/v2/tenants/${tenant}`, data),
    delete: (tenant: string) => del<void>(`/admin/v2/tenants/${tenant}`),
  }

  // Namespaces
  const namespaces = {
    list: (tenant: string) => get<string[]>(`/admin/v2/namespaces/${tenant}`),
    get: (tenant: string, ns: string) => get<any>(`/admin/v2/namespaces/${tenant}/${ns}`),
    create: (tenant: string, ns: string, data?: any) => put<void>(`/admin/v2/namespaces/${tenant}/${ns}`, data),
    delete: (tenant: string, ns: string) => del<void>(`/admin/v2/namespaces/${tenant}/${ns}`),
    getRetention: (tenant: string, ns: string) => get<any>(`/admin/v2/namespaces/${tenant}/${ns}/retention`),
    setRetention: (tenant: string, ns: string, data: any) => post<void>(`/admin/v2/namespaces/${tenant}/${ns}/retention`, data),
    getBacklogQuota: (tenant: string, ns: string) => get<any>(`/admin/v2/namespaces/${tenant}/${ns}/backlogQuotaMap`),
    setBacklogQuota: (tenant: string, ns: string, data: any) => post<void>(`/admin/v2/namespaces/${tenant}/${ns}/backlogQuota`, data),
    removeBacklogQuota: (tenant: string, ns: string) => del<void>(`/admin/v2/namespaces/${tenant}/${ns}/backlogQuota`),
    getPersistence: (tenant: string, ns: string) => get<any>(`/admin/v2/namespaces/${tenant}/${ns}/persistence`),
    setPersistence: (tenant: string, ns: string, data: any) => post<void>(`/admin/v2/namespaces/${tenant}/${ns}/persistence`, data),
    getMessageTTL: (tenant: string, ns: string) => get<number>(`/admin/v2/namespaces/${tenant}/${ns}/messageTTL`),
    setMessageTTL: (tenant: string, ns: string, ttl: number) => post<void>(`/admin/v2/namespaces/${tenant}/${ns}/messageTTL`, ttl),
    getReplicationClusters: (tenant: string, ns: string) => get<string[]>(`/admin/v2/namespaces/${tenant}/${ns}/replication`),
    setReplicationClusters: (tenant: string, ns: string, clusters: string[]) => post<void>(`/admin/v2/namespaces/${tenant}/${ns}/replication`, clusters),
    unload: (tenant: string, ns: string) => put<void>(`/admin/v2/namespaces/${tenant}/${ns}/unload`, undefined),
    clearBacklog: (tenant: string, ns: string) => post<void>(`/admin/v2/namespaces/${tenant}/${ns}/clearBacklog`, undefined),
  }

  // Topics
  const topics = {
    list: (tenant: string, ns: string) => get<string[]>(`/admin/v2/persistent/${tenant}/${ns}`),
    listPartitioned: (tenant: string, ns: string) => get<string[]>(`/admin/v2/persistent/${tenant}/${ns}/partitioned`),
    getStats: (tenant: string, ns: string, topic: string) => get<any>(`/admin/v2/persistent/${tenant}/${ns}/${topic}/stats`),
    getInternalStats: (tenant: string, ns: string, topic: string) => get<any>(`/admin/v2/persistent/${tenant}/${ns}/${topic}/internalStats`),
    getSubscriptions: (tenant: string, ns: string, topic: string) => get<string[]>(`/admin/v2/persistent/${tenant}/${ns}/${topic}/subscriptions`),
    createPartitioned: (tenant: string, ns: string, topic: string, partitions: number) => put<void>(`/admin/v2/persistent/${tenant}/${ns}/${topic}/partitions`, partitions),
    createNonPartitioned: (tenant: string, ns: string, topic: string) => put<void>(`/admin/v2/persistent/${tenant}/${ns}/${topic}`, undefined),
    delete: (tenant: string, ns: string, topic: string) => del<void>(`/admin/v2/persistent/${tenant}/${ns}/${topic}`),
    deletePartitioned: (tenant: string, ns: string, topic: string) => del<void>(`/admin/v2/persistent/${tenant}/${ns}/${topic}/partitions`),
    unload: (tenant: string, ns: string, topic: string) => put<void>(`/admin/v2/persistent/${tenant}/${ns}/${topic}/unload`, undefined),
    getPartitionedMetadata: (tenant: string, ns: string, topic: string) => get<any>(`/admin/v2/persistent/${tenant}/${ns}/${topic}/partitions`),
    getPermissions: (tenant: string, ns: string, topic: string) => get<any>(`/admin/v2/persistent/${tenant}/${ns}/${topic}/permissions`),
    grantPermission: (tenant: string, ns: string, topic: string, role: string, actions: string[]) => post<void>(`/admin/v2/persistent/${tenant}/${ns}/${topic}/permissions/${role}`, actions),
    revokePermission: (tenant: string, ns: string, topic: string, role: string) => del<void>(`/admin/v2/persistent/${tenant}/${ns}/${topic}/permissions/${role}`),
    getLastMessageId: (tenant: string, ns: string, topic: string) => get<any>(`/admin/v2/persistent/${tenant}/${ns}/${topic}/lastMessageId`),
    createSubscription: (tenant: string, ns: string, topic: string, sub: string) => put<void>(`/admin/v2/persistent/${tenant}/${ns}/${topic}/subscription/${sub}`, undefined),
    deleteSubscription: (tenant: string, ns: string, topic: string, sub: string) => del<void>(`/admin/v2/persistent/${tenant}/${ns}/${topic}/subscription/${sub}`),
    skipMessages: (tenant: string, ns: string, topic: string, sub: string, count: number) => post<void>(`/admin/v2/persistent/${tenant}/${ns}/${topic}/subscription/${sub}/skip/${count}`, undefined),
    skipAllMessages: (tenant: string, ns: string, topic: string, sub: string) => post<void>(`/admin/v2/persistent/${tenant}/${ns}/${topic}/subscription/${sub}/skip_all`, undefined),
    resetCursor: (tenant: string, ns: string, topic: string, sub: string, timestamp: number) => post<void>(`/admin/v2/persistent/${tenant}/${ns}/${topic}/subscription/${sub}/resetcursor/${timestamp}`, undefined),
    peekMessages: (tenant: string, ns: string, topic: string, sub: string, count: number) => get<any[]>(`/admin/v2/persistent/${tenant}/${ns}/${topic}/subscription/${sub}/position/${count}`),
    examineMessage: (tenant: string, ns: string, topic: string, position: 'earliest' | 'latest', index?: number) => {
      const params = new URLSearchParams({ initialPosition: position })
      if (index !== undefined) params.set('messagePosition', String(index))
      return get<any>(`/admin/v2/persistent/${tenant}/${ns}/${topic}/examinemessage?${params}`)
    },
    getMessageById: (tenant: string, ns: string, topic: string, ledgerId: number, entryId: number) =>
      get<any>(`/admin/v2/persistent/${tenant}/${ns}/${topic}/ledger/${ledgerId}/entry/${entryId}`),
    getMessageIdByTimestamp: (tenant: string, ns: string, topic: string, timestamp: number) =>
      get<any>(`/admin/v2/persistent/${tenant}/${ns}/${topic}/messageid/${timestamp}`),
  }

  // Schemas
  const schemas = {
    get: (tenant: string, ns: string, topic: string) => get<any>(`/admin/v2/schemas/${tenant}/${ns}/${topic}/schema`),
    getVersion: (tenant: string, ns: string, topic: string, version: number) => get<any>(`/admin/v2/schemas/${tenant}/${ns}/${topic}/schema/${version}`),
    upload: (tenant: string, ns: string, topic: string, data: any) => post<void>(`/admin/v2/schemas/${tenant}/${ns}/${topic}/schema`, data),
    delete: (tenant: string, ns: string, topic: string) => del<void>(`/admin/v2/schemas/${tenant}/${ns}/${topic}/schema`),
  }

  // Functions
  const functions = {
    list: (tenant: string, ns: string) => get<string[]>(`/admin/v3/functions/${tenant}/${ns}`),
    get: (tenant: string, ns: string, fn: string) => get<any>(`/admin/v3/functions/${tenant}/${ns}/${fn}`),
    getStatus: (tenant: string, ns: string, fn: string) => get<any>(`/admin/v3/functions/${tenant}/${ns}/${fn}/status`),
    getStats: (tenant: string, ns: string, fn: string) => get<any>(`/admin/v3/functions/${tenant}/${ns}/${fn}/stats`),
    start: (tenant: string, ns: string, fn: string) => post<void>(`/admin/v3/functions/${tenant}/${ns}/${fn}/start`, undefined),
    stop: (tenant: string, ns: string, fn: string) => post<void>(`/admin/v3/functions/${tenant}/${ns}/${fn}/stop`, undefined),
    restart: (tenant: string, ns: string, fn: string) => post<void>(`/admin/v3/functions/${tenant}/${ns}/${fn}/restart`, undefined),
    delete: (tenant: string, ns: string, fn: string) => del<void>(`/admin/v3/functions/${tenant}/${ns}/${fn}`),
    trigger: (tenant: string, ns: string, fn: string, data: string) => post<any>(`/admin/v3/functions/${tenant}/${ns}/${fn}/trigger`, data),
    getState: (tenant: string, ns: string, fn: string, key: string) => get<any>(`/admin/v3/functions/${tenant}/${ns}/${fn}/state/${key}`),
    putState: (tenant: string, ns: string, fn: string, key: string, value: any) => post<void>(`/admin/v3/functions/${tenant}/${ns}/${fn}/state/${key}`, value),
  }

  return { clusters, brokers, tenants, namespaces, topics, schemas, functions, get, post, put, del }
}
