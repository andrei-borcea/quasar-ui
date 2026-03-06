<script setup lang="ts">
interface Breadcrumb {
  label: string
  to?: string
}

withDefaults(defineProps<{
  title: string
  description?: string
  icon?: string
  breadcrumbs?: Breadcrumb[]
}>(), {
  breadcrumbs: () => []
})
</script>

<template>
  <div class="space-y-3">
    <!-- Breadcrumbs -->
    <nav v-if="breadcrumbs.length" class="flex items-center gap-1.5 text-[13px]">
      <template v-for="(crumb, i) in breadcrumbs" :key="i">
        <NuxtLink
          v-if="crumb.to"
          :to="crumb.to"
          class="text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-300 transition-colors"
        >
          {{ crumb.label }}
        </NuxtLink>
        <span v-else class="text-neutral-900 dark:text-white font-medium">{{ crumb.label }}</span>
        <UIcon
          v-if="i < breadcrumbs.length - 1"
          name="i-lucide-chevron-right"
          class="w-3 h-3 text-neutral-300 dark:text-neutral-600 flex-shrink-0"
        />
      </template>
    </nav>

    <!-- Title -->
    <div class="flex items-center gap-3">
      <div v-if="icon" class="flex items-center justify-center w-9 h-9 rounded-lg bg-primary/10 dark:bg-primary/15 flex-shrink-0">
        <UIcon :name="icon" class="w-[18px] h-[18px] text-primary" />
      </div>
      <div>
        <h1 class="text-xl font-semibold text-neutral-900 dark:text-white">{{ title }}</h1>
        <p v-if="description" class="text-sm text-neutral-500 mt-0.5">{{ description }}</p>
      </div>
      <div class="flex-1" />
      <slot name="actions" />
    </div>
  </div>
</template>
