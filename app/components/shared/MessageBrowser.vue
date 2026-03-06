<script setup lang="ts">
const props = defineProps<{
  tenant: string
  namespace: string
  topic: string
  subscriptions: string[]
}>()

const toast = useToast()

type BrowseMode = 'peek' | 'examine' | 'byId'
const mode = ref<BrowseMode>('peek')
const loading = ref(false)
const messages = ref<any[]>([])
const selectedIdx = ref<number | null>(null)

const peekSub = ref(props.subscriptions[0] || '')
const peekCount = ref(3)
const examinePosition = ref<'earliest' | 'latest'>('latest')
const examineIndex = ref(1)
const ledgerId = ref<number>()
const entryId = ref<number>()
const detailView = ref<'formatted' | 'raw'>('formatted')
const copied = ref(false)

watch(() => props.subscriptions, (subs) => {
  if (!peekSub.value && subs.length) peekSub.value = subs[0]
})

async function browse() {
  loading.value = true
  messages.value = []
  selectedIdx.value = null

  try {
    if (mode.value === 'peek') {
      if (!peekSub.value) { toast.add({ title: 'Select a subscription', color: 'warning' }); return }
      const results: any[] = []
      for (let i = 1; i <= peekCount.value; i++) {
        try {
          const msg = await $fetch('/api/topics/peek', {
            query: { tenant: props.tenant, namespace: props.namespace, topic: props.topic, subscription: peekSub.value, position: i }
          })
          results.push(msg)
        } catch { break }
      }
      messages.value = results
    } else if (mode.value === 'examine') {
      try {
        const msg = await $fetch('/api/topics/examine', {
          query: { tenant: props.tenant, namespace: props.namespace, topic: props.topic, position: examinePosition.value, index: examineIndex.value }
        })
        messages.value = [msg]
      } catch {}
    } else if (mode.value === 'byId') {
      if (ledgerId.value === undefined || entryId.value === undefined) { toast.add({ title: 'Enter ledger and entry IDs', color: 'warning' }); return }
      try {
        const msg = await $fetch('/api/topics/message', {
          query: { tenant: props.tenant, namespace: props.namespace, topic: props.topic, ledgerId: ledgerId.value, entryId: entryId.value }
        })
        messages.value = [msg]
      } catch {}
    }
    if (!messages.value.length) toast.add({ title: 'No messages found', color: 'info' })
    else if (messages.value.length === 1) selectedIdx.value = 0
  } catch (e: any) {
    toast.add({ title: 'Browse failed', description: e?.data?.reason || e?.message, color: 'error' })
  } finally {
    loading.value = false
  }
}

// ===== Parsing =====
interface ParsedMessage { raw: string; format: 'json' | 'xml' | 'text' | 'binary'; parsed: any; preview: string }

function parseMessage(msg: any): ParsedMessage {
  const raw = msg?.payload || ''
  try {
    const obj = JSON.parse(raw)
    return { raw, format: 'json', parsed: obj, preview: typeof obj === 'object' ? Object.keys(obj).slice(0, 4).join(', ') : String(obj) }
  } catch {}
  if (raw.trim().startsWith('<') && raw.trim().endsWith('>')) return { raw, format: 'xml', parsed: raw, preview: raw.substring(0, 80) }
  const nonPrintable = raw.split('').filter((c: string) => { const code = c.charCodeAt(0); return code < 32 && code !== 9 && code !== 10 && code !== 13 }).length
  if (nonPrintable > raw.length * 0.1) return { raw, format: 'binary', parsed: raw, preview: `Binary (${raw.length} bytes)` }
  return { raw, format: 'text', parsed: raw, preview: raw.substring(0, 100) }
}

function getProperties(msg: any): Record<string, string> { return msg?.properties || msg?.messageProperties || {} }

function getMeta(msg: any): { key: string; value: string; icon: string }[] {
  if (!msg) return []
  const meta: { key: string; value: string; icon: string }[] = []
  if (msg.messageId) {
    const id = typeof msg.messageId === 'object' ? `${msg.messageId.ledgerId}:${msg.messageId.entryId}:${msg.messageId.partitionIndex ?? '-'}` : String(msg.messageId)
    meta.push({ key: 'Message ID', value: id, icon: 'i-lucide-hash' })
  }
  if (msg.publishTime) meta.push({ key: 'Published', value: new Date(msg.publishTime).toLocaleString(), icon: 'i-lucide-clock' })
  if (msg.eventTime && msg.eventTime > 0) meta.push({ key: 'Event Time', value: new Date(msg.eventTime).toLocaleString(), icon: 'i-lucide-calendar' })
  if (msg.producerName) meta.push({ key: 'Producer', value: msg.producerName, icon: 'i-lucide-upload' })
  if (msg.key) meta.push({ key: 'Key', value: msg.key, icon: 'i-lucide-key' })
  if (msg.sequenceId !== undefined) meta.push({ key: 'Sequence', value: String(msg.sequenceId), icon: 'i-lucide-list-ordered' })
  if (msg.redeliveryCount) meta.push({ key: 'Redeliveries', value: String(msg.redeliveryCount), icon: 'i-lucide-repeat' })
  return meta
}

function syntaxHighlight(json: string): string {
  return json
    .replace(/("(?:\\.|[^"\\])*")(\s*:)/g, '<span class="json-key">$1</span>$2')
    .replace(/:\s*("(?:\\.|[^"\\])*")/g, ': <span class="json-string">$1</span>')
    .replace(/:\s*(\d+\.?\d*)/g, ': <span class="json-number">$1</span>')
    .replace(/:\s*(true|false)/g, ': <span class="json-boolean">$1</span>')
    .replace(/:\s*(null)/g, ': <span class="json-null">$1</span>')
}

function lineCount(text: string): number { return text.split('\n').length }

async function copyPayload(text: string) {
  await navigator.clipboard.writeText(text)
  copied.value = true
  setTimeout(() => { copied.value = false }, 2000)
}

const modeConfig = {
  peek: { icon: 'i-lucide-eye', label: 'Peek', desc: 'Read from subscription backlog without consuming' },
  examine: { icon: 'i-lucide-microscope', label: 'Examine', desc: 'Inspect topic storage directly by position' },
  byId: { icon: 'i-lucide-hash', label: 'By ID', desc: 'Fetch a specific message by ledger & entry ID' },
}

const formatColor: Record<string, string> = { json: 'primary', xml: 'warning', text: 'neutral', binary: 'error' }
</script>

<template>
  <div class="rounded-xl border border-slate-800/60 bg-slate-900/50 overflow-hidden flex flex-col">
    <!-- Toolbar -->
    <div class="px-3 py-2.5 border-b border-slate-800/60 flex items-center justify-between gap-3 bg-slate-800/20 flex-wrap">
      <div class="flex items-center gap-3 flex-wrap">
        <!-- Mode switcher -->
        <div class="inline-flex items-center rounded-lg bg-slate-800/80 p-0.5 gap-px">
          <button
            v-for="(cfg, id) in modeConfig"
            :key="id"
            :title="cfg.desc"
            class="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-md transition-all duration-150 cursor-pointer"
            :class="mode === id
              ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
              : 'text-slate-400 hover:text-slate-300'
            "
            @click="mode = id as BrowseMode"
          >
            <UIcon :name="cfg.icon" class="w-3.5 h-3.5" />
            <span>{{ cfg.label }}</span>
          </button>
        </div>

        <div class="w-px h-6 bg-slate-700/60" />

        <!-- Peek controls -->
        <template v-if="mode === 'peek'">
          <div class="flex items-center gap-1.5">
            <label class="text-[10px] font-medium text-slate-400 uppercase tracking-wider">Sub</label>
            <USelect v-model="peekSub" :items="subscriptions" size="xs" class="w-48" placeholder="Select..." />
          </div>
          <div class="flex items-center gap-1.5">
            <label class="text-[10px] font-medium text-slate-400 uppercase tracking-wider">N</label>
            <UInput v-model.number="peekCount" type="number" :min="1" :max="20" size="xs" class="w-14" />
          </div>
        </template>

        <!-- Examine controls -->
        <template v-if="mode === 'examine'">
          <div class="flex items-center gap-1.5">
            <label class="text-[10px] font-medium text-slate-400 uppercase tracking-wider">From</label>
            <USelect v-model="examinePosition" :items="['earliest', 'latest']" size="xs" class="w-28" />
          </div>
          <div class="flex items-center gap-1.5">
            <label class="text-[10px] font-medium text-slate-400 uppercase tracking-wider">Idx</label>
            <UInput v-model.number="examineIndex" type="number" :min="1" size="xs" class="w-20" />
          </div>
        </template>

        <!-- By ID controls -->
        <template v-if="mode === 'byId'">
          <div class="flex items-center gap-1.5">
            <label class="text-[10px] font-medium text-slate-400 uppercase tracking-wider">Ledger</label>
            <UInput v-model.number="ledgerId" type="number" size="xs" class="w-24" placeholder="0" />
          </div>
          <div class="flex items-center gap-1.5">
            <label class="text-[10px] font-medium text-slate-400 uppercase tracking-wider">Entry</label>
            <UInput v-model.number="entryId" type="number" size="xs" class="w-24" placeholder="0" />
          </div>
        </template>
      </div>

      <UButton
        :label="modeConfig[mode].label"
        :icon="modeConfig[mode].icon"
        size="xs"
        :loading="loading"
        @click="browse"
      />
    </div>

    <!-- Content -->
    <div class="flex-1 min-h-0">
      <!-- Loading -->
      <div v-if="loading" class="flex flex-col items-center justify-center py-20 gap-3">
        <div class="flex items-center gap-1.5">
          <span class="w-2 h-2 rounded-full bg-primary animate-bounce [animation-delay:-0.3s]" />
          <span class="w-2 h-2 rounded-full bg-primary animate-bounce [animation-delay:-0.15s]" />
          <span class="w-2 h-2 rounded-full bg-primary animate-bounce" />
        </div>
        <p class="text-xs text-slate-400">Fetching messages...</p>
      </div>

      <!-- Empty state -->
      <div v-else-if="!messages.length" class="flex flex-col items-center justify-center py-20 gap-3">
        <div class="w-12 h-12 rounded-xl bg-slate-800/60 flex items-center justify-center">
          <UIcon :name="modeConfig[mode].icon" class="w-6 h-6 text-slate-600" />
        </div>
        <div class="text-center">
          <p class="text-sm font-medium text-slate-300">{{ modeConfig[mode].label }} Messages</p>
          <p class="text-xs text-slate-400 mt-0.5 max-w-xs">{{ modeConfig[mode].desc }}</p>
        </div>
      </div>

      <!-- Results: split view -->
      <div v-else class="flex" style="height: 520px;">
        <!-- Left: message list -->
        <div class="w-72 flex-shrink-0 border-r border-slate-800/60 flex flex-col bg-slate-50/30 dark:bg-transparent">
          <div class="px-3 py-2 border-b border-slate-800/40">
            <span class="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{{ messages.length }} message{{ messages.length !== 1 ? 's' : '' }}</span>
          </div>
          <div class="flex-1 overflow-y-auto">
            <button
              v-for="(msg, idx) in messages"
              :key="idx"
              class="w-full px-3 py-2.5 text-left transition-all duration-100 border-l-2 cursor-pointer"
              :class="selectedIdx === idx
                ? 'bg-primary-950/20 border-l-primary'
                : 'border-l-transparent hover:bg-slate-800/20'
              "
              @click="selectedIdx = idx"
            >
              <div class="flex items-center gap-1.5 mb-1">
                <span class="w-4 h-4 rounded text-[9px] font-bold flex items-center justify-center bg-slate-700/80 text-slate-400 flex-shrink-0">
                  {{ idx + 1 }}
                </span>
                <UBadge
                  :label="parseMessage(msg).format"
                  variant="subtle"
                  size="xs"
                  :color="(formatColor[parseMessage(msg).format] as any) || 'neutral'"
                />
                <span v-if="msg.key" class="text-[10px] font-mono text-slate-400 truncate ml-auto max-w-[100px]">{{ msg.key }}</span>
              </div>
              <p class="text-[11px] text-slate-400 font-mono truncate leading-relaxed">{{ parseMessage(msg).preview }}</p>
              <div class="flex items-center gap-1 mt-1.5 text-[10px] text-slate-400">
                <UIcon name="i-lucide-clock" class="w-3 h-3 flex-shrink-0" />
                {{ msg.publishTime ? new Date(msg.publishTime).toLocaleTimeString() : '--:--' }}
              </div>
            </button>
          </div>
        </div>

        <!-- Right: detail -->
        <div class="flex-1 flex flex-col min-w-0">
          <template v-if="selectedIdx !== null">
            <!-- Detail toolbar -->
            <div class="px-4 py-2 border-b border-slate-800/40 flex items-center justify-between bg-slate-50/30 dark:bg-slate-800/10 flex-shrink-0">
              <div class="flex items-center gap-2">
                <span class="text-xs font-semibold text-slate-700 dark:text-slate-200">Message #{{ (selectedIdx ?? 0) + 1 }}</span>
                <UBadge
                  :label="parseMessage(messages[selectedIdx]).format.toUpperCase()"
                  variant="subtle"
                  size="xs"
                  :color="(formatColor[parseMessage(messages[selectedIdx]).format] as any) || 'neutral'"
                />
              </div>
              <div class="flex items-center gap-1.5">
                <!-- Formatted / Raw toggle -->
                <div class="inline-flex rounded-md bg-slate-800/80 p-0.5 gap-px">
                  <button
                    class="px-2 py-0.5 text-[10px] font-medium rounded transition-all cursor-pointer"
                    :class="detailView === 'formatted' ? 'bg-slate-700 text-white shadow-sm' : 'text-slate-400 hover:text-slate-300'"
                    @click="detailView = 'formatted'"
                  >Formatted</button>
                  <button
                    class="px-2 py-0.5 text-[10px] font-medium rounded transition-all cursor-pointer"
                    :class="detailView === 'raw' ? 'bg-slate-700 text-white shadow-sm' : 'text-slate-400 hover:text-slate-300'"
                    @click="detailView = 'raw'"
                  >Raw</button>
                </div>
                <UButton
                  :icon="copied ? 'i-lucide-check' : 'i-lucide-clipboard'"
                  size="xs"
                  variant="ghost"
                  color="neutral"
                  @click="copyPayload(parseMessage(messages[selectedIdx]).raw)"
                />
              </div>
            </div>

            <!-- Detail scroll area -->
            <div class="flex-1 overflow-y-auto p-4 space-y-4">
              <!-- Metadata grid -->
              <div v-if="getMeta(messages[selectedIdx]).length" class="grid grid-cols-2 xl:grid-cols-3 gap-2">
                <div
                  v-for="meta in getMeta(messages[selectedIdx])"
                  :key="meta.key"
                  class="flex items-start gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/30 border border-slate-100 dark:border-slate-800/50"
                >
                  <UIcon :name="meta.icon" class="w-3.5 h-3.5 text-slate-600 mt-0.5 flex-shrink-0" />
                  <div class="min-w-0">
                    <span class="block text-[9px] font-semibold uppercase tracking-wider text-slate-400">{{ meta.key }}</span>
                    <span class="block text-[11px] font-mono text-slate-700 dark:text-slate-300 truncate">{{ meta.value }}</span>
                  </div>
                </div>
              </div>

              <!-- Properties -->
              <div v-if="Object.keys(getProperties(messages[selectedIdx])).length">
                <div class="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  <UIcon name="i-lucide-tags" class="w-3 h-3" />
                  Properties
                </div>
                <div class="flex flex-wrap gap-1.5">
                  <div
                    v-for="(val, key) in getProperties(messages[selectedIdx])"
                    :key="String(key)"
                    class="inline-flex items-center rounded-md border border-slate-200/80 dark:border-slate-700/60 overflow-hidden text-[11px]"
                  >
                    <span class="px-2 py-1 bg-slate-800/60 font-medium text-slate-500 dark:text-slate-400 border-r border-slate-200/80 dark:border-slate-700/60">{{ key }}</span>
                    <span class="px-2 py-1 font-mono text-slate-700 dark:text-slate-300 max-w-[220px] truncate">{{ val }}</span>
                  </div>
                </div>
              </div>

              <!-- Payload -->
              <div>
                <div class="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  <UIcon name="i-lucide-braces" class="w-3 h-3" />
                  Payload
                </div>

                <!-- Raw view -->
                <template v-if="detailView === 'raw'">
                  <div class="rounded-lg border border-slate-800/60 bg-[#0d1117] overflow-hidden" style="max-height: 360px;">
                    <pre class="overflow-auto p-4 text-[12px] font-mono leading-[1.7] text-slate-400 whitespace-pre-wrap break-all">{{ parseMessage(messages[selectedIdx]).raw }}</pre>
                  </div>
                </template>

                <!-- JSON formatted with line numbers -->
                <template v-else-if="parseMessage(messages[selectedIdx]).format === 'json'">
                  <div class="flex rounded-lg border border-slate-800/60 bg-[#0d1117] overflow-hidden" style="max-height: 360px;">
                    <div class="flex flex-col items-end py-3 px-2 text-[11px] font-mono leading-[1.7] text-slate-600 select-none border-r border-slate-800/80 bg-[#0a0e14] flex-shrink-0" style="min-width: 2.5rem;">
                      <span v-for="n in lineCount(JSON.stringify(parseMessage(messages[selectedIdx]).parsed, null, 2))" :key="n">{{ n }}</span>
                    </div>
                    <pre class="flex-1 overflow-auto py-3 px-4 text-[12px] font-mono leading-[1.7] text-slate-300 whitespace-pre" v-html="syntaxHighlight(JSON.stringify(parseMessage(messages[selectedIdx]).parsed, null, 2))" />
                  </div>
                </template>

                <!-- XML with line numbers -->
                <template v-else-if="parseMessage(messages[selectedIdx]).format === 'xml'">
                  <div class="flex rounded-lg border border-slate-800/60 bg-[#0d1117] overflow-hidden" style="max-height: 360px;">
                    <div class="flex flex-col items-end py-3 px-2 text-[11px] font-mono leading-[1.7] text-slate-600 select-none border-r border-slate-800/80 bg-[#0a0e14] flex-shrink-0" style="min-width: 2.5rem;">
                      <span v-for="n in lineCount(parseMessage(messages[selectedIdx]).raw)" :key="n">{{ n }}</span>
                    </div>
                    <pre class="flex-1 overflow-auto py-3 px-4 text-[12px] font-mono leading-[1.7] text-amber-300/80 whitespace-pre">{{ parseMessage(messages[selectedIdx]).raw }}</pre>
                  </div>
                </template>

                <!-- Binary -->
                <template v-else-if="parseMessage(messages[selectedIdx]).format === 'binary'">
                  <div class="flex flex-col items-center justify-center py-12 gap-2 rounded-lg border border-slate-800/60 bg-slate-50 dark:bg-slate-800/20">
                    <UIcon name="i-lucide-file-binary" class="w-10 h-10 text-slate-200 dark:text-slate-700" />
                    <p class="text-sm font-medium text-slate-500">Binary content</p>
                    <p class="text-xs text-slate-400 font-mono">{{ parseMessage(messages[selectedIdx]).raw.length }} bytes</p>
                  </div>
                </template>

                <!-- Plain text -->
                <template v-else>
                  <div class="rounded-lg border border-slate-800/60 bg-[#0d1117] overflow-hidden" style="max-height: 360px;">
                    <pre class="overflow-auto p-4 text-[12px] font-mono leading-[1.7] text-slate-300 whitespace-pre-wrap break-words">{{ parseMessage(messages[selectedIdx]).raw }}</pre>
                  </div>
                </template>
              </div>
            </div>
          </template>

          <!-- No selection placeholder -->
          <div v-else class="flex-1 flex flex-col items-center justify-center gap-2">
            <UIcon name="i-lucide-arrow-left" class="w-5 h-5 text-slate-200 dark:text-slate-700" />
            <p class="text-xs text-slate-400">Select a message to inspect</p>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
