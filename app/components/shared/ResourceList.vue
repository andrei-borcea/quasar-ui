<script setup lang="ts">
const props = withDefaults(defineProps<{
  title: string
  icon: string
  columns: any[]
  data: any[]
  loading: boolean
  searchFields?: string[]
  createLabel?: string
  description?: string
}>(), {
  searchFields: () => [],
  createLabel: 'Create'
})

const emit = defineEmits<{
  refresh: []
  create: []
  delete: [item: any]
}>()

const search = ref('')

const filteredData = computed(() => {
  if (!search.value || !props.searchFields.length) return props.data
  const q = search.value.toLowerCase()
  return props.data.filter((item: any) =>
    props.searchFields.some(field => {
      const val = item[field]
      return val && String(val).toLowerCase().includes(q)
    })
  )
})
</script>

<template>
  <div class="space-y-5">
    <!-- Header -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div class="flex items-center gap-3 min-w-0">
        <div class="flex items-center justify-center w-9 h-9 rounded-lg bg-primary/10 dark:bg-primary/15 flex-shrink-0">
          <UIcon :name="icon" class="w-[18px] h-[18px] text-primary" />
        </div>
        <div class="min-w-0">
          <div class="flex items-center gap-2.5">
            <h1 class="text-xl font-semibold text-neutral-900 dark:text-white truncate">{{ title }}</h1>
            <UBadge
              v-if="!loading"
              :label="String(filteredData.length)"
              variant="subtle"
              color="neutral"
              size="sm"
            />
          </div>
          <p v-if="description" class="text-sm text-neutral-500 mt-0.5">{{ description }}</p>
        </div>
      </div>

      <div class="flex items-center gap-2 flex-shrink-0">
        <UInput
          v-model="search"
          placeholder="Search..."
          icon="i-lucide-search"
          size="sm"
          class="w-52"
          :ui="{ root: 'flex-shrink-0' }"
        />
        <UButton
          icon="i-lucide-refresh-cw"
          variant="outline"
          color="neutral"
          size="sm"
          :loading="loading"
          @click="$emit('refresh')"
        />
        <UButton
          :label="createLabel"
          icon="i-lucide-plus"
          size="sm"
          @click="$emit('create')"
        />
      </div>
    </div>

    <!-- Table -->
    <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 overflow-hidden bg-white dark:bg-neutral-900/40">
      <UTable
        :data="filteredData"
        :columns="columns"
        :loading="loading"
        sticky
        class="w-full"
        loading-color="primary"
      >
        <template v-for="(_, name) in $slots" #[name]="slotData">
          <slot :name="name" v-bind="slotData || {}" />
        </template>
        <template #empty>
          <div class="flex flex-col items-center justify-center py-12 text-center">
            <div class="w-12 h-12 rounded-xl bg-neutral-100 dark:bg-neutral-800 flex items-center justify-center mb-3">
              <UIcon :name="icon" class="w-6 h-6 text-neutral-400" />
            </div>
            <p class="text-sm font-medium text-neutral-900 dark:text-neutral-100">No {{ title.toLowerCase() }} found</p>
            <p class="text-xs text-neutral-500 mt-1">{{ search ? 'Try adjusting your search query' : 'Get started by creating one' }}</p>
          </div>
        </template>
      </UTable>
    </div>
  </div>
</template>
