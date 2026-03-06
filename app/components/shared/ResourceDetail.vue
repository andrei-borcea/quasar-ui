<script setup lang="ts">
interface DetailItem {
  label: string
  value: any
  type?: 'text' | 'badge' | 'json' | 'list' | 'code' | 'number'
  span?: boolean
}

defineProps<{
  title: string
  icon: string
  loading: boolean
  items: DetailItem[]
  badge?: string
}>()
</script>

<template>
  <div class="space-y-6">
    <!-- Header -->
    <div class="flex items-center justify-between gap-4">
      <div class="flex items-center gap-3 min-w-0">
        <UButton
          icon="i-lucide-arrow-left"
          variant="outline"
          color="neutral"
          size="xs"
          @click="$router.back()"
        />
        <div class="flex items-center justify-center w-9 h-9 rounded-lg bg-primary/10 dark:bg-primary/15 flex-shrink-0">
          <UIcon :name="icon" class="w-[18px] h-[18px] text-primary" />
        </div>
        <div class="min-w-0">
          <h1 class="text-xl font-semibold text-neutral-900 dark:text-white truncate">{{ title }}</h1>
        </div>
        <UBadge v-if="badge" :label="badge" variant="subtle" size="sm" />
      </div>
      <slot name="actions" />
    </div>

    <!-- Skeleton -->
    <div v-if="loading" class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 animate-stagger">
      <div v-for="i in 6" :key="i" class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-4 space-y-2.5">
        <div class="h-3 w-20 rounded bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
        <div class="h-5 w-32 rounded bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
      </div>
    </div>

    <!-- Items grid -->
    <div v-else class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 animate-stagger">
      <div
        v-for="item in items"
        :key="item.label"
        class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-4 space-y-2 transition-colors hover:border-neutral-300 dark:hover:border-neutral-700"
        :class="{ 'md:col-span-2 lg:col-span-3': item.span || item.type === 'json' }"
      >
        <p class="text-[11px] font-semibold text-neutral-400 dark:text-neutral-500 uppercase tracking-wider">{{ item.label }}</p>

        <template v-if="item.type === 'json'">
          <pre class="text-[13px] leading-relaxed font-mono bg-neutral-50 dark:bg-neutral-800/50 rounded-lg p-3 overflow-auto max-h-56 text-neutral-700 dark:text-neutral-300 border border-neutral-100 dark:border-neutral-800">{{ JSON.stringify(item.value, null, 2) }}</pre>
        </template>
        <template v-else-if="item.type === 'badge'">
          <div>
            <UBadge :label="String(item.value)" variant="subtle" size="sm" />
          </div>
        </template>
        <template v-else-if="item.type === 'list'">
          <div class="flex flex-wrap gap-1.5">
            <UBadge v-for="v in (item.value || [])" :key="v" :label="String(v)" variant="outline" size="sm" color="neutral" />
            <span v-if="!item.value?.length" class="text-[13px] text-neutral-400 italic">None</span>
          </div>
        </template>
        <template v-else-if="item.type === 'code'">
          <code class="text-[13px] font-mono text-neutral-700 dark:text-neutral-300 bg-neutral-50 dark:bg-neutral-800/50 px-2 py-0.5 rounded">{{ item.value ?? '-' }}</code>
        </template>
        <template v-else-if="item.type === 'number'">
          <p class="text-lg font-semibold text-neutral-900 dark:text-white tabular-nums">{{ item.value ?? '-' }}</p>
        </template>
        <template v-else>
          <p class="text-[13px] text-neutral-700 dark:text-neutral-200">{{ item.value ?? '-' }}</p>
        </template>
      </div>
    </div>
  </div>
</template>
