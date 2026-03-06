<script setup lang="ts">
const config = useRuntimeConfig()
const toast = useToast()

const apiUrl = ref(config.public.pulsarApiUrl as string)
const testing = ref(false)
const testResult = ref<'success' | 'error' | null>(null)

async function testConnection() {
  testing.value = true
  testResult.value = null
  try {
    await $fetch('/api/pulsar/admin/v2/clusters', { timeout: 5000 })
    testResult.value = 'success'
    toast.add({ title: 'Connection successful', color: 'success', icon: 'i-lucide-check-circle' })
  } catch {
    testResult.value = 'error'
    toast.add({ title: 'Connection failed', description: 'Could not reach the Pulsar admin API at the specified URL.', color: 'error', icon: 'i-lucide-x-circle' })
  } finally {
    testing.value = false
  }
}
</script>

<template>
  <div class="space-y-8">
    <SharedPageHeader
      title="Settings"
      description="Configure your Pulsar connection and preferences"
      icon="i-lucide-settings"
    />

    <!-- Connection -->
    <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 overflow-hidden">
      <div class="px-6 py-4 border-b border-neutral-200/60 dark:border-neutral-800/60">
        <h2 class="text-sm font-semibold text-neutral-900 dark:text-white">Connection</h2>
        <p class="text-xs text-neutral-500 mt-0.5">Configure the Apache Pulsar admin API endpoint</p>
      </div>
      <div class="p-6 space-y-4">
        <UFormField label="Pulsar Admin API URL" hint="Set via NUXT_PUBLIC_PULSAR_API_URL env var">
          <div class="flex gap-2">
            <UInput v-model="apiUrl" placeholder="http://localhost:8080" class="flex-1" disabled />
            <UButton
              label="Test"
              icon="i-lucide-plug"
              variant="outline"
              :loading="testing"
              @click="testConnection"
            />
          </div>
        </UFormField>
        <div v-if="testResult" class="flex items-center gap-2 text-sm">
          <UIcon
            :name="testResult === 'success' ? 'i-lucide-check-circle' : 'i-lucide-x-circle'"
            class="w-4 h-4"
            :class="testResult === 'success' ? 'text-emerald-500' : 'text-rose-500'"
          />
          <span :class="testResult === 'success' ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'">
            {{ testResult === 'success' ? 'Connection verified' : 'Connection failed' }}
          </span>
        </div>
      </div>
    </div>

    <!-- About -->
    <div class="rounded-xl border border-neutral-200/60 dark:border-neutral-800/60 bg-white dark:bg-neutral-900/40 overflow-hidden">
      <div class="px-6 py-4 border-b border-neutral-200/60 dark:border-neutral-800/60">
        <h2 class="text-sm font-semibold text-neutral-900 dark:text-white">About</h2>
      </div>
      <div class="p-6 space-y-3">
        <div class="flex items-center justify-between text-sm">
          <span class="text-neutral-500">Version</span>
          <UBadge label="0.1.0-beta" variant="subtle" size="sm" color="neutral" />
        </div>
        <div class="flex items-center justify-between text-sm">
          <span class="text-neutral-500">Built with</span>
          <span class="text-neutral-700 dark:text-neutral-300">Nuxt 4 + Nuxt UI v4</span>
        </div>
        <div class="flex items-center justify-between text-sm">
          <span class="text-neutral-500">License</span>
          <span class="text-neutral-700 dark:text-neutral-300">Apache 2.0</span>
        </div>
      </div>
    </div>
  </div>
</template>
