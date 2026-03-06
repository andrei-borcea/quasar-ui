<script setup lang="ts">
import type { CommandItem } from '~/composables/useCommandPalette'

const { open, items, loading, close } = useCommandPalette()
const router = useRouter()

const query = ref('')
const selectedIndex = ref(0)
const inputRef = ref<HTMLInputElement>()

// Category order and labels
const categoryConfig: Record<string, { label: string; order: number }> = {
  navigation: { label: 'Navigation', order: 0 },
  action: { label: 'Actions', order: 1 },
  cluster: { label: 'Clusters', order: 2 },
  tenant: { label: 'Tenants', order: 3 },
  namespace: { label: 'Namespaces', order: 4 },
  topic: { label: 'Topics', order: 5 },
  function: { label: 'Functions', order: 6 },
}

const filtered = computed(() => {
  const q = query.value.toLowerCase().trim()
  if (!q) {
    // Show navigation items when empty
    return items.value.filter(i => i.category === 'navigation')
  }

  // Filter by prefix commands
  let pool = items.value
  if (q.startsWith(':')) {
    const cmd = q.slice(1)
    // :clusters, :tenants, etc → filter by category
    const catMap: Record<string, string> = {
      c: 'cluster', cl: 'cluster', clu: 'cluster', clus: 'cluster', clust: 'cluster', cluster: 'cluster', clusters: 'cluster',
      t: 'tenant', te: 'tenant', ten: 'tenant', tena: 'tenant', tenan: 'tenant', tenant: 'tenant', tenants: 'tenant',
      n: 'namespace', ns: 'namespace', name: 'namespace', names: 'namespace', namesp: 'namespace', namespace: 'namespace', namespaces: 'namespace',
      to: 'topic', top: 'topic', topi: 'topic', topic: 'topic', topics: 'topic',
      f: 'function', fn: 'function', func: 'function', funct: 'function', functi: 'function', functio: 'function', function: 'function', functions: 'function',
      b: 'navigation', br: 'navigation', bro: 'navigation', brok: 'navigation', broke: 'navigation', broker: 'navigation', brokers: 'navigation',
    }
    const matchedCat = catMap[cmd]
    if (matchedCat === 'navigation' && cmd.startsWith('b')) {
      // Special: :brokers goes to brokers page
      return items.value.filter(i => i.id === 'nav-brokers')
    }
    if (matchedCat) {
      return items.value.filter(i => i.category === matchedCat)
    }
    return []
  }

  // Fuzzy match on label + description
  return pool.filter(i => {
    const text = `${i.label} ${i.description || ''}`.toLowerCase()
    // Match all terms
    return q.split(/\s+/).every(term => text.includes(term))
  }).slice(0, 50)
})

// Group by category
const grouped = computed(() => {
  const groups = new Map<string, CommandItem[]>()
  for (const item of filtered.value) {
    const cat = item.category
    if (!groups.has(cat)) groups.set(cat, [])
    groups.get(cat)!.push(item)
  }
  return Array.from(groups.entries())
    .sort((a, b) => (categoryConfig[a[0]]?.order ?? 99) - (categoryConfig[b[0]]?.order ?? 99))
    .map(([cat, items]) => ({
      label: categoryConfig[cat]?.label ?? cat,
      items,
    }))
})

// Flat list for keyboard navigation
const flatList = computed(() => filtered.value)

watch(query, () => { selectedIndex.value = 0 })

watch(open, (v) => {
  if (v) {
    query.value = ''
    selectedIndex.value = 0
    nextTick(() => inputRef.value?.focus())
  }
})

function select(item: CommandItem) {
  close()
  if (item.action) {
    item.action()
  } else if (item.to) {
    router.push(item.to)
  }
}

function onKeydown(e: KeyboardEvent) {
  const len = flatList.value.length
  if (!len) return

  if (e.key === 'ArrowDown') {
    e.preventDefault()
    selectedIndex.value = (selectedIndex.value + 1) % len
    scrollToSelected()
  } else if (e.key === 'ArrowUp') {
    e.preventDefault()
    selectedIndex.value = (selectedIndex.value - 1 + len) % len
    scrollToSelected()
  } else if (e.key === 'Enter') {
    e.preventDefault()
    const item = flatList.value[selectedIndex.value]
    if (item) select(item)
  }
}

function scrollToSelected() {
  nextTick(() => {
    const el = document.querySelector('[data-cmd-selected="true"]')
    el?.scrollIntoView({ block: 'nearest' })
  })
}

function getItemIndex(item: CommandItem): number {
  return flatList.value.indexOf(item)
}

// Global keyboard shortcut
function handleGlobalKeydown(e: KeyboardEvent) {
  // "/" when not in an input
  if (e.key === '/' && !isInputFocused()) {
    e.preventDefault()
    open.value = true
  }
  // Cmd/Ctrl + K
  if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
    e.preventDefault()
    open.value = !open.value
  }
  // Escape
  if (e.key === 'Escape' && open.value) {
    e.preventDefault()
    close()
  }
}

function isInputFocused(): boolean {
  const tag = document.activeElement?.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
}

onMounted(() => document.addEventListener('keydown', handleGlobalKeydown))
onUnmounted(() => document.removeEventListener('keydown', handleGlobalKeydown))
</script>

<template>
  <Teleport to="body">
    <Transition name="cmd-overlay">
      <div
        v-if="open"
        class="fixed inset-0 z-[100] flex items-start justify-center pt-[15vh]"
        @click.self="close"
      >
        <!-- Backdrop -->
        <div class="absolute inset-0 bg-black/60 backdrop-blur-sm" @click="close" />

        <!-- Palette -->
        <Transition name="cmd-panel" appear>
          <div
            class="relative w-full max-w-[580px] mx-4 rounded-2xl border border-neutral-700/60 bg-[#13161e] shadow-2xl shadow-black/40 overflow-hidden"
          >
            <!-- Search input -->
            <div class="flex items-center gap-3 px-5 py-4 border-b border-neutral-800/60">
              <UIcon name="i-lucide-search" class="w-5 h-5 text-neutral-400 flex-shrink-0" />
              <input
                ref="inputRef"
                v-model="query"
                type="text"
                class="flex-1 bg-transparent text-[15px] text-white placeholder-neutral-500 outline-none"
                placeholder="Search or type : for commands..."
                @keydown="onKeydown"
              />
              <div v-if="loading" class="flex-shrink-0">
                <UIcon name="i-lucide-loader" class="w-4 h-4 text-neutral-500 animate-spin" />
              </div>
              <kbd class="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-neutral-800/80 text-[10px] font-medium text-neutral-400 border border-neutral-700/50">
                ESC
              </kbd>
            </div>

            <!-- Results -->
            <div class="max-h-[400px] overflow-y-auto py-2 scroll-smooth">
              <template v-if="grouped.length">
                <div v-for="group in grouped" :key="group.label" class="mb-1">
                  <p class="px-5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                    {{ group.label }}
                  </p>
                  <button
                    v-for="item in group.items"
                    :key="item.id"
                    :data-cmd-selected="getItemIndex(item) === selectedIndex"
                    class="w-full flex items-center gap-3 px-5 py-2.5 text-left transition-colors"
                    :class="getItemIndex(item) === selectedIndex
                      ? 'bg-primary/10 text-white'
                      : 'text-neutral-300 hover:bg-neutral-800/40'
                    "
                    @click="select(item)"
                    @mouseenter="selectedIndex = getItemIndex(item)"
                  >
                    <div
                      class="flex items-center justify-center w-8 h-8 rounded-lg flex-shrink-0"
                      :class="getItemIndex(item) === selectedIndex ? 'bg-primary/20' : 'bg-neutral-800/60'"
                    >
                      <UIcon :name="item.icon" class="w-4 h-4" :class="getItemIndex(item) === selectedIndex ? 'text-primary' : 'text-neutral-400'" />
                    </div>
                    <div class="flex-1 min-w-0">
                      <p class="text-sm font-medium truncate">{{ item.label }}</p>
                      <p v-if="item.description" class="text-[11px] text-neutral-500 truncate">{{ item.description }}</p>
                    </div>
                    <UIcon
                      v-if="getItemIndex(item) === selectedIndex"
                      name="i-lucide-corner-down-left"
                      class="w-3.5 h-3.5 text-neutral-500 flex-shrink-0"
                    />
                  </button>
                </div>
              </template>

              <!-- Empty state -->
              <div v-else class="py-10 text-center">
                <UIcon name="i-lucide-search-x" class="w-8 h-8 text-neutral-600 mx-auto mb-2" />
                <p class="text-sm text-neutral-500">No results found</p>
                <p class="text-[11px] text-neutral-600 mt-1">Try <code class="text-neutral-400">:topics</code> or <code class="text-neutral-400">:tenants</code></p>
              </div>
            </div>

            <!-- Footer -->
            <div class="flex items-center gap-4 px-5 py-2.5 border-t border-neutral-800/60 text-[10px] text-neutral-500">
              <span class="flex items-center gap-1.5">
                <kbd class="px-1.5 py-0.5 rounded bg-neutral-800/80 border border-neutral-700/50 font-medium">↑↓</kbd>
                navigate
              </span>
              <span class="flex items-center gap-1.5">
                <kbd class="px-1.5 py-0.5 rounded bg-neutral-800/80 border border-neutral-700/50 font-medium">↵</kbd>
                select
              </span>
              <span class="flex items-center gap-1.5">
                <kbd class="px-1.5 py-0.5 rounded bg-neutral-800/80 border border-neutral-700/50 font-medium">:</kbd>
                filter by type
              </span>
              <span class="flex items-center gap-1.5">
                <kbd class="px-1.5 py-0.5 rounded bg-neutral-800/80 border border-neutral-700/50 font-medium">/</kbd>
                open
              </span>
            </div>
          </div>
        </Transition>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped>
.cmd-overlay-enter-active,
.cmd-overlay-leave-active {
  transition: opacity 0.15s ease;
}
.cmd-overlay-enter-from,
.cmd-overlay-leave-to {
  opacity: 0;
}

.cmd-panel-enter-active {
  transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
}
.cmd-panel-leave-active {
  transition: all 0.1s ease;
}
.cmd-panel-enter-from {
  opacity: 0;
  transform: scale(0.96) translateY(-8px);
}
.cmd-panel-leave-to {
  opacity: 0;
  transform: scale(0.98);
}
</style>
