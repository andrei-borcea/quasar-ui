<script setup lang="ts">
defineProps<{
  label: string
  value: number
  max: number
  unit?: string
  color?: string
  icon?: string
}>()

function formatVal(v: number): string {
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1)} GB`
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)} MB`
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)} KB`
  return String(Math.round(v))
}
</script>

<template>
  <div class="space-y-2">
    <div class="flex items-center justify-between">
      <div class="flex items-center gap-1.5">
        <UIcon v-if="icon" :name="icon" class="w-3.5 h-3.5 text-slate-400" />
        <span class="text-[11px] font-medium text-slate-500 dark:text-slate-400">{{ label }}</span>
      </div>
      <span class="text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
        {{ unit ? `${formatVal(value)}` : `${Math.round(value)}` }}{{ unit ? '' : `/${max > 0 ? Math.round(max) : '?'}` }}
      </span>
    </div>
    <div class="h-1.5 bg-slate-100 dark:bg-slate-800/60 rounded-full overflow-hidden">
      <div
        class="h-full rounded-full transition-all duration-700 ease-out"
        :class="color || 'bg-primary'"
        :style="{ width: `${max > 0 ? Math.min((value / max) * 100, 100) : 0}%` }"
      />
    </div>
  </div>
</template>
