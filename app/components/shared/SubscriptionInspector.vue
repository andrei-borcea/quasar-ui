<script setup lang="ts">
const props = defineProps<{
  tenant: string
  namespace: string
  topic: string
  subscriptionName: string
  stats: any
}>()

const api = usePulsarApi()
const toast = useToast()

const expanded = ref(false)
const actionLoading = ref<string | null>(null)

const subStats = computed(() => {
  if (!props.stats) return null
  return props.stats.subscriptions?.[props.subscriptionName] || null
})

const infoItems = computed(() => {
  const s = subStats.value
  if (!s) return []
  return [
    { label: 'Type', value: s.type || 'Unknown' },
    { label: 'Msg Rate Out', value: `${(s.msgRateOut ?? 0).toFixed(2)}/s` },
    { label: 'Msg Throughput Out', value: `${((s.msgThroughputOut ?? 0) / 1024).toFixed(2)} KB/s` },
    { label: 'Msg Backlog', value: s.msgBacklog ?? 0 },
    { label: 'Unacked Messages', value: s.unackedMessages ?? 0 },
    { label: 'Active Consumers', value: s.consumers?.length ?? 0 },
    { label: 'Msg Rate Expired', value: `${(s.msgRateExpired ?? 0).toFixed(2)}/s` },
    { label: 'Last Consumed Flow', value: s.lastConsumedFlowTimestamp ? new Date(s.lastConsumedFlowTimestamp).toLocaleString() : '-' },
    { label: 'Last Acked', value: s.lastAckedTimestamp ? new Date(s.lastAckedTimestamp).toLocaleString() : '-' },
    { label: 'Last Mark Delete', value: s.lastMarkDeleteAdvancedTimestamp ? new Date(s.lastMarkDeleteAdvancedTimestamp).toLocaleString() : '-' },
  ]
})

const skipCount = ref(1)
const showResetCursor = ref(false)
const resetTimestamp = ref('')

async function skipMessages() {
  actionLoading.value = 'skip'
  try {
    await api.topics.skipMessages(props.tenant, props.namespace, props.topic, props.subscriptionName, skipCount.value)
    toast.add({ title: `Skipped ${skipCount.value} message(s)`, color: 'success', icon: 'i-lucide-check-circle' })
  } catch (e: any) {
    toast.add({ title: 'Failed to skip', description: e?.data?.reason || e?.message, color: 'error' })
  } finally {
    actionLoading.value = null
  }
}

async function skipAll() {
  actionLoading.value = 'skipAll'
  try {
    await api.topics.skipAllMessages(props.tenant, props.namespace, props.topic, props.subscriptionName)
    toast.add({ title: 'Skipped all backlog messages', color: 'success', icon: 'i-lucide-check-circle' })
  } catch (e: any) {
    toast.add({ title: 'Failed to skip all', description: e?.data?.reason || e?.message, color: 'error' })
  } finally {
    actionLoading.value = null
  }
}

async function resetCursor() {
  if (!resetTimestamp.value) return
  actionLoading.value = 'reset'
  try {
    const ts = new Date(resetTimestamp.value).getTime()
    await api.topics.resetCursor(props.tenant, props.namespace, props.topic, props.subscriptionName, ts)
    toast.add({ title: 'Cursor reset successfully', color: 'success', icon: 'i-lucide-check-circle' })
    showResetCursor.value = false
  } catch (e: any) {
    toast.add({ title: 'Failed to reset cursor', description: e?.data?.reason || e?.message, color: 'error' })
  } finally {
    actionLoading.value = null
  }
}

async function deleteSubscription() {
  actionLoading.value = 'delete'
  try {
    await api.topics.deleteSubscription(props.tenant, props.namespace, props.topic, props.subscriptionName)
    toast.add({ title: 'Subscription deleted', color: 'success', icon: 'i-lucide-check-circle' })
  } catch (e: any) {
    toast.add({ title: 'Failed to delete', description: e?.data?.reason || e?.message, color: 'error' })
  } finally {
    actionLoading.value = null
  }
}
</script>

<template>
  <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 overflow-hidden transition-all">
    <!-- Header row - always visible -->
    <button
      class="w-full flex items-center justify-between px-5 py-3.5 hover:bg-neutral-50/50 dark:hover:bg-neutral-800/20 transition-colors text-left"
      @click="expanded = !expanded"
    >
      <div class="flex items-center gap-3 min-w-0">
        <UIcon name="i-lucide-bookmark" class="w-4 h-4 text-neutral-400 flex-shrink-0" />
        <span class="text-sm font-semibold text-neutral-900 dark:text-white truncate">{{ subscriptionName }}</span>
        <UBadge v-if="subStats?.type" :label="subStats.type" variant="subtle" size="xs" color="neutral" />
      </div>
      <div class="flex items-center gap-3 flex-shrink-0">
        <div v-if="subStats" class="hidden sm:flex items-center gap-4 text-xs text-neutral-500">
          <span>Backlog: <strong class="text-neutral-700 dark:text-neutral-300">{{ subStats.msgBacklog ?? 0 }}</strong></span>
          <span>Unacked: <strong class="text-neutral-700 dark:text-neutral-300">{{ subStats.unackedMessages ?? 0 }}</strong></span>
          <span>Consumers: <strong class="text-neutral-700 dark:text-neutral-300">{{ subStats.consumers?.length ?? 0 }}</strong></span>
        </div>
        <UIcon
          :name="expanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
          class="w-4 h-4 text-neutral-400 transition-transform"
        />
      </div>
    </button>

    <!-- Expanded content -->
    <Transition name="collapse">
      <div v-if="expanded">
        <div class="border-t border-neutral-200/60 dark:border-neutral-800/60">
          <!-- Stats grid -->
          <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-px bg-neutral-200/60 dark:bg-neutral-800/60">
            <div
              v-for="item in infoItems"
              :key="item.label"
              class="bg-white dark:bg-neutral-900/40 px-4 py-3"
            >
              <p class="text-[11px] font-semibold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider">{{ item.label }}</p>
              <p class="text-sm font-medium text-neutral-900 dark:text-white mt-1 tabular-nums">{{ item.value }}</p>
            </div>
          </div>

          <!-- Consumers detail -->
          <div v-if="subStats?.consumers?.length" class="border-t border-neutral-200/60 dark:border-neutral-800/60 px-5 py-3">
            <p class="text-[11px] font-semibold text-neutral-400 uppercase tracking-wider mb-2">Connected Consumers</p>
            <div class="space-y-2">
              <div
                v-for="(consumer, idx) in subStats.consumers"
                :key="idx"
                class="flex items-center gap-3 text-xs"
              >
                <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse-dot flex-shrink-0" />
                <code class="font-mono text-neutral-700 dark:text-neutral-300 bg-neutral-50 dark:bg-neutral-800/50 px-2 py-0.5 rounded truncate">{{ consumer.consumerName || `consumer-${idx}` }}</code>
                <span class="text-neutral-400">{{ consumer.address }}</span>
                <span class="text-neutral-500 ml-auto">rate: {{ (consumer.msgRateOut ?? 0).toFixed(1) }}/s</span>
              </div>
            </div>
          </div>

          <!-- Actions -->
          <div class="border-t border-neutral-200/60 dark:border-neutral-800/60 px-5 py-3">
            <div class="flex flex-wrap items-center gap-2">
              <!-- Skip N -->
              <div class="flex items-center gap-1.5">
                <UInput v-model.number="skipCount" type="number" size="xs" class="w-16" :min="1" />
                <UButton
                  label="Skip"
                  icon="i-lucide-skip-forward"
                  size="xs"
                  variant="outline"
                  color="neutral"
                  :loading="actionLoading === 'skip'"
                  @click="skipMessages"
                />
              </div>

              <UButton
                label="Skip All"
                icon="i-lucide-fast-forward"
                size="xs"
                variant="outline"
                color="warning"
                :loading="actionLoading === 'skipAll'"
                @click="skipAll"
              />

              <UButton
                label="Reset Cursor"
                icon="i-lucide-rotate-ccw"
                size="xs"
                variant="outline"
                color="info"
                @click="showResetCursor = !showResetCursor"
              />

              <div class="flex-1" />

              <UButton
                label="Delete"
                icon="i-lucide-trash-2"
                size="xs"
                variant="outline"
                color="error"
                :loading="actionLoading === 'delete'"
                @click="deleteSubscription"
              />
            </div>

            <!-- Reset cursor form -->
            <Transition name="slide-fade">
              <div v-if="showResetCursor" class="flex items-end gap-2 mt-3 pt-3 border-t border-neutral-200/40 dark:border-neutral-800/40">
                <UFormField label="Reset to timestamp" class="flex-1">
                  <UInput v-model="resetTimestamp" type="datetime-local" size="xs" />
                </UFormField>
                <UButton
                  label="Reset"
                  size="xs"
                  :loading="actionLoading === 'reset'"
                  :disabled="!resetTimestamp"
                  @click="resetCursor"
                />
              </div>
            </Transition>
          </div>
        </div>
      </div>
    </Transition>
  </div>
</template>
