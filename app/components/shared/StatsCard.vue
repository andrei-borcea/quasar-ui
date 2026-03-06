<script setup lang="ts">
defineProps<{
  label: string
  value: string | number
  icon: string
  description?: string
  color?: 'primary' | 'secondary' | 'success' | 'warning' | 'error' | 'info'
  loading?: boolean
}>()
</script>

<template>
  <div class="relative overflow-hidden rounded-2xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 p-5 transition-all duration-300 hover:border-neutral-300 dark:hover:border-neutral-700 hover:shadow-sm group">
    <div class="flex items-start justify-between">
      <div class="space-y-3 min-w-0 flex-1">
        <p class="text-[13px] font-medium text-neutral-500 dark:text-neutral-400 tracking-wide uppercase">{{ label }}</p>
        <div v-if="loading" class="h-9 w-20 rounded-lg bg-neutral-100 dark:bg-neutral-800 animate-pulse" />
        <p v-else class="text-3xl font-semibold tracking-tight text-neutral-900 dark:text-white tabular-nums">{{ value }}</p>
        <p v-if="description" class="text-xs text-neutral-400 dark:text-neutral-500">{{ description }}</p>
      </div>
      <div
        class="flex-shrink-0 flex items-center justify-center w-10 h-10 rounded-xl transition-colors duration-300"
        :class="{
          'bg-green-50 dark:bg-green-500/10 text-green-600 dark:text-green-400': !color || color === 'primary',
          'bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400': color === 'secondary',
          'bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400': color === 'success',
          'bg-yellow-50 dark:bg-yellow-500/10 text-yellow-600 dark:text-yellow-400': color === 'warning',
          'bg-red-50 dark:bg-red-500/10 text-red-600 dark:text-red-400': color === 'error',
          'bg-sky-50 dark:bg-sky-500/10 text-sky-600 dark:text-sky-400': color === 'info',
        }"
      >
        <UIcon :name="icon" class="w-5 h-5" />
      </div>
    </div>
    <!-- Subtle gradient overlay on hover -->
    <div class="absolute inset-0 bg-gradient-to-br from-primary/[0.02] to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
  </div>
</template>
