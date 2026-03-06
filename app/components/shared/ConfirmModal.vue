<script setup lang="ts">
withDefaults(defineProps<{
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  destructive?: boolean
  icon?: string
}>(), {
  confirmLabel: 'Confirm',
  destructive: false,
  icon: 'i-lucide-alert-triangle'
})

const emit = defineEmits<{
  confirm: []
  'update:open': [value: boolean]
}>()

const loading = ref(false)

async function handleConfirm() {
  loading.value = true
  emit('confirm')
  // Allow parent to handle - reset after small delay
  setTimeout(() => {
    loading.value = false
    emit('update:open', false)
  }, 300)
}
</script>

<template>
  <UModal :open="open" @update:open="emit('update:open', $event)">
    <template #header>
      <div class="flex items-center gap-3">
        <div
          class="flex items-center justify-center w-10 h-10 rounded-xl"
          :class="destructive ? 'bg-rose-50 dark:bg-rose-500/10' : 'bg-primary/10'"
        >
          <UIcon
            :name="icon"
            class="w-5 h-5"
            :class="destructive ? 'text-rose-500' : 'text-primary'"
          />
        </div>
        <div>
          <h3 class="text-base font-semibold text-neutral-900 dark:text-white">{{ title }}</h3>
        </div>
      </div>
    </template>
    <template #body>
      <div class="px-6 pb-2">
        <p class="text-sm text-neutral-500 leading-relaxed">{{ description }}</p>
      </div>
    </template>
    <template #footer>
      <div class="flex justify-end gap-2">
        <UButton label="Cancel" variant="outline" color="neutral" @click="emit('update:open', false)" />
        <UButton
          :label="confirmLabel"
          :color="destructive ? 'error' : 'primary'"
          :loading="loading"
          @click="handleConfirm"
        />
      </div>
    </template>
  </UModal>
</template>
