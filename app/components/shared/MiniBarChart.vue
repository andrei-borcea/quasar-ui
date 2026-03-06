<script setup lang="ts">
const props = defineProps<{
  items: { label: string; value: number; color?: string; href?: string }[]
  unit?: string
  maxItems?: number
}>()

const maxVal = computed(() => Math.max(...(props.items || []).map(i => i.value), 1))
const visibleItems = computed(() => (props.items || []).slice(0, props.maxItems || 8))

function formatValue(v: number): string {
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`
  return v.toFixed(v < 10 && v !== Math.floor(v) ? 1 : 0)
}
</script>

<template>
  <div class="space-y-2">
    <div
      v-for="(item, idx) in visibleItems"
      :key="idx"
      class="group flex items-center gap-3"
    >
      <component
        :is="item.href ? 'NuxtLink' : 'span'"
        :to="item.href"
        class="w-32 text-[11px] font-medium text-slate-600 dark:text-slate-400 truncate flex-shrink-0"
        :class="{ 'hover:text-primary cursor-pointer': item.href }"
      >
        {{ item.label }}
      </component>
      <div class="flex-1 h-5 bg-slate-100 dark:bg-slate-800/60 rounded-md overflow-hidden relative">
        <div
          class="h-full rounded-md transition-all duration-500 ease-out"
          :class="item.color || 'bg-primary/70'"
          :style="{ width: `${Math.max((item.value / maxVal) * 100, 1)}%` }"
        />
      </div>
      <span class="w-16 text-right text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 flex-shrink-0">
        {{ formatValue(item.value) }}{{ unit ? ` ${unit}` : '' }}
      </span>
    </div>
    <p v-if="!items?.length" class="text-xs text-slate-400 text-center py-4">No data</p>
  </div>
</template>
