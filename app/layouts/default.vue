<script setup lang="ts">
const route = useRoute()
const router = useRouter()
const collapsed = ref(false)
const { disconnect, getName } = usePulsarAuth()

function handleDisconnect() {
  disconnect()
  router.replace('/login')
}

const navGroups = computed(() => [
  {
    items: [
      { label: 'Overview', icon: 'i-lucide-bar-chart-3', to: '/', match: (p: string) => p === '/' },
    ],
  },
  {
    label: 'Infrastructure',
    items: [
      { label: 'Clusters', icon: 'i-lucide-network', to: '/clusters', match: (p: string) => p.startsWith('/clusters') },
      { label: 'Brokers', icon: 'i-lucide-cpu', to: '/brokers', match: (p: string) => p.startsWith('/brokers') },
    ],
  },
  {
    label: 'Messaging',
    items: [
      { label: 'Tenants', icon: 'i-lucide-building-2', to: '/tenants', match: (p: string) => p.startsWith('/tenants') },
      { label: 'Namespaces', icon: 'i-lucide-folders', to: '/namespaces', match: (p: string) => p.startsWith('/namespaces') },
      { label: 'Topics', icon: 'i-lucide-radio', to: '/topics', match: (p: string) => p.startsWith('/topics') },
    ],
  },
  {
    label: 'Advanced',
    items: [
      { label: 'Schemas', icon: 'i-lucide-file-code-2', to: '/schemas', match: (p: string) => p.startsWith('/schemas') },
      { label: 'Functions', icon: 'i-lucide-terminal-square', to: '/functions', match: (p: string) => p.startsWith('/functions') },
    ],
  },
])

function isActive(item: { match: (p: string) => boolean }) {
  return item.match(route.path)
}
</script>

<template>
  <div class="flex h-screen w-screen overflow-hidden bg-[#0c0e14]">
    <!-- Sidebar -->
    <aside
      class="flex flex-col h-full border-r border-white/[0.06] bg-[#10131a] transition-[width] duration-200 ease-out flex-shrink-0 relative z-10"
      :class="collapsed ? 'w-[52px]' : 'w-[220px]'"
    >
      <!-- Logo -->
      <div class="flex items-center h-14 px-3 flex-shrink-0">
        <NuxtLink to="/" class="flex items-center gap-2.5 min-w-0">
          <div class="w-8 h-8 rounded-lg bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center flex-shrink-0 shadow-sm shadow-violet-500/20 quasar-logo">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <path d="M8 1L14 4.5V11.5L8 15L2 11.5V4.5L8 1Z" stroke="white" stroke-width="1.5" stroke-linejoin="round" />
              <path d="M8 5.5L11 7.25V10.75L8 12.5L5 10.75V7.25L8 5.5Z" fill="white" fill-opacity="0.9" />
            </svg>
          </div>
          <Transition name="fade">
            <div v-if="!collapsed" class="flex items-baseline gap-1.5 overflow-hidden">
              <span class="text-[15px] font-semibold text-white tracking-tight">Quasar</span>
              <span class="text-[9px] font-medium text-slate-500 uppercase tracking-widest">ui</span>
            </div>
          </Transition>
        </NuxtLink>
      </div>

      <!-- Search trigger -->
      <div class="px-2 pb-2 flex-shrink-0">
        <button
          class="flex items-center gap-2 w-full rounded-lg border border-neutral-800/60 bg-neutral-800/30 px-2.5 py-[7px] text-slate-500 hover:text-slate-300 hover:bg-neutral-800/50 transition-colors"
          :class="collapsed ? 'justify-center' : ''"
          @click="useCommandPalette().toggle()"
        >
          <UIcon name="i-lucide-search" class="w-[16px] h-[16px] flex-shrink-0" />
          <Transition name="fade">
            <div v-if="!collapsed" class="flex items-center justify-between flex-1 min-w-0">
              <span class="text-[12px]">Search...</span>
              <kbd class="text-[10px] font-medium text-slate-600 bg-neutral-800/80 border border-neutral-700/50 px-1.5 py-0.5 rounded">/</kbd>
            </div>
          </Transition>
        </button>
      </div>

      <!-- Nav -->
      <nav class="flex-1 overflow-y-auto overflow-x-hidden px-2 py-1 space-y-4">
        <div v-for="(group, gi) in navGroups" :key="gi">
          <!-- Group label -->
          <Transition name="fade">
            <p v-if="group.label && !collapsed" class="px-2 mb-1 text-[9px] font-semibold uppercase tracking-[0.08em] text-slate-600">
              {{ group.label }}
            </p>
          </Transition>
          <div v-if="group.label && collapsed" class="mx-auto my-1 w-5 border-t border-slate-800/40" />

          <!-- Items -->
          <div class="space-y-0.5">
            <NuxtLink
              v-for="item in group.items"
              :key="item.to"
              :to="item.to"
              class="flex items-center gap-2.5 rounded-lg transition-all duration-100 group relative"
              :class="[
                collapsed ? 'justify-center px-0 py-2' : 'px-2.5 py-[7px]',
                isActive(item)
                  ? 'bg-slate-800/60 text-white'
                  : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800/30'
              ]"
              :title="collapsed ? item.label : undefined"
            >
              <!-- Active indicator -->
              <span
                v-if="isActive(item)"
                class="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] rounded-r-full bg-primary transition-all"
                :class="collapsed ? 'h-4' : 'h-5'"
              />

              <UIcon
                :name="item.icon"
                class="w-[18px] h-[18px] flex-shrink-0 transition-colors"
                :class="isActive(item) ? 'text-primary' : ''"
              />
              <Transition name="fade">
                <span v-if="!collapsed" class="text-[13px] font-medium truncate">{{ item.label }}</span>
              </Transition>

              <!-- Tooltip when collapsed -->
              <div
                v-if="collapsed"
                class="absolute left-full ml-2 px-2 py-1 rounded-md bg-slate-700 text-white text-[11px] font-medium opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all duration-150 whitespace-nowrap pointer-events-none z-50 shadow-lg"
              >
                {{ item.label }}
              </div>
            </NuxtLink>
          </div>
        </div>
      </nav>

      <!-- Footer -->
      <div class="flex-shrink-0 border-t border-slate-800/40 p-2 space-y-1">
        <!-- Connection info -->
        <div class="flex items-center gap-2.5 rounded-lg px-2.5 py-[7px]" :class="collapsed ? 'justify-center px-0' : ''">
          <SharedConnectionStatus />
          <Transition name="fade">
            <span v-if="!collapsed && getName()" class="text-[11px] font-medium text-slate-400 truncate">{{ getName() }}</span>
          </Transition>
        </div>

        <!-- Settings -->
        <NuxtLink
          to="/settings"
          class="flex items-center gap-2.5 rounded-lg transition-all duration-100"
          :class="[
            collapsed ? 'justify-center px-0 py-2' : 'px-2.5 py-[7px]',
            route.path === '/settings'
              ? 'bg-slate-800/60 text-white'
              : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800/30'
          ]"
        >
          <UIcon name="i-lucide-settings" class="w-[18px] h-[18px] flex-shrink-0" />
          <Transition name="fade">
            <span v-if="!collapsed" class="text-[13px] font-medium">Settings</span>
          </Transition>
        </NuxtLink>

        <!-- Disconnect -->
        <button
          class="flex items-center gap-2.5 rounded-lg transition-all duration-100 w-full text-slate-500 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10"
          :class="collapsed ? 'justify-center px-0 py-2' : 'px-2.5 py-[7px]'"
          title="Disconnect"
          @click="handleDisconnect"
        >
          <UIcon name="i-lucide-log-out" class="w-[18px] h-[18px] flex-shrink-0" />
          <Transition name="fade">
            <span v-if="!collapsed" class="text-[13px] font-medium">Disconnect</span>
          </Transition>
        </button>

        <!-- Bottom row: collapse toggle -->
        <div class="flex items-center" :class="collapsed ? 'justify-center' : 'justify-between'">
          <button
            class="w-7 h-7 flex items-center justify-center rounded-md text-slate-400 hover:text-slate-300 hover:bg-slate-800/40 transition-colors"
            :title="collapsed ? 'Expand sidebar' : 'Collapse sidebar'"
            @click="collapsed = !collapsed"
          >
            <UIcon
              :name="collapsed ? 'i-lucide-panel-left-open' : 'i-lucide-panel-left-close'"
              class="w-4 h-4"
            />
          </button>
          <Transition name="fade">
            <span v-if="!collapsed" class="text-[10px] text-slate-600 tabular-nums">v0.1.0</span>
          </Transition>
        </div>
      </div>
    </aside>

    <!-- Main content -->
    <main class="flex-1 overflow-y-auto min-w-0 relative">
      <SharedSpaceBackground :overlay="0.55" nebula />
      <div class="p-6 lg:p-8 max-w-[1400px] mx-auto w-full relative z-[1]">
        <slot />
      </div>
    </main>
  </div>
</template>
