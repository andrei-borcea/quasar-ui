<script setup lang="ts">
const props = withDefaults(defineProps<{
  data: any
  title?: string
  collapsed?: boolean
}>(), {
  title: 'JSON',
  collapsed: false
})

const expanded = ref(!props.collapsed)
const copied = ref(false)

const formatted = computed(() => JSON.stringify(props.data, null, 2))

async function copy() {
  await navigator.clipboard.writeText(formatted.value)
  copied.value = true
  setTimeout(() => { copied.value = false }, 2000)
}
</script>

<template>
  <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 overflow-hidden bg-white dark:bg-neutral-900/40">
    <div class="flex items-center justify-between px-4 py-2.5 bg-neutral-50/80 dark:bg-neutral-800/30 border-b border-neutral-200/60 dark:border-neutral-800/60">
      <div class="flex items-center gap-2">
        <UIcon name="i-lucide-braces" class="w-3.5 h-3.5 text-neutral-400" />
        <span class="text-xs font-medium text-neutral-500">{{ title }}</span>
      </div>
      <div class="flex items-center gap-1">
        <UButton
          :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
          size="xs"
          variant="ghost"
          color="neutral"
          @click="copy"
        />
        <UButton
          :icon="expanded ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
          size="xs"
          variant="ghost"
          color="neutral"
          @click="expanded = !expanded"
        />
      </div>
    </div>
    <Transition name="collapse">
      <div v-show="expanded" class="overflow-auto max-h-[500px]">
        <pre class="p-4 text-[13px] leading-relaxed font-mono text-neutral-700 dark:text-neutral-300">{{ formatted }}</pre>
      </div>
    </Transition>
  </div>
</template>
