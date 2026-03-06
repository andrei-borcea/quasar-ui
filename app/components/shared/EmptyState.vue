<script setup lang="ts">
defineProps<{
  icon: string
  title: string
  description: string
}>()
</script>

<template>
  <div class="flex flex-col items-center justify-center py-20 text-center">
    <div class="flex items-center justify-center w-14 h-14 rounded-2xl bg-neutral-100 dark:bg-neutral-800/80 mb-4 ring-1 ring-neutral-200/50 dark:ring-neutral-700/50">
      <UIcon :name="icon" class="w-7 h-7 text-neutral-400 dark:text-neutral-500" />
    </div>
    <h3 class="text-base font-semibold text-neutral-900 dark:text-white mb-1">{{ title }}</h3>
    <p class="text-sm text-neutral-500 max-w-md leading-relaxed">{{ description }}</p>
    <div v-if="$slots.actions" class="mt-5">
      <slot name="actions" />
    </div>
  </div>
</template>
