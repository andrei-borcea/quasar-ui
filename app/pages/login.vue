<script setup lang="ts">
definePageMeta({
  layout: 'auth',
})

const { connect, authenticated } = usePulsarAuth()
const router = useRouter()

// Redirect if already authenticated
if (import.meta.client && authenticated.value) {
  router.replace('/')
}

const form = reactive({
  url: 'http://localhost:8080',
  token: '',
  name: '',
})

const testing = ref(false)
const error = ref('')
const showToken = ref(false)

async function handleConnect() {
  if (!form.url) return
  testing.value = true
  error.value = ''

  try {
    const headers: Record<string, string> = {}
    if (form.token) headers['x-pulsar-token'] = form.token
    headers['x-pulsar-url'] = form.url

    await $fetch('/api/pulsar/admin/v2/clusters', {
      timeout: 8000,
      headers,
    })

    connect(form.url, form.token, form.name || extractName(form.url))
    await router.replace('/')
  } catch (e: any) {
    if (e?.status === 401 || e?.status === 403) {
      error.value = 'Authentication failed. Check your token and try again.'
    } else if (e?.name === 'AbortError' || e?.message?.includes('timeout')) {
      error.value = 'Connection timed out. Verify the URL is reachable.'
    } else {
      error.value = `Unable to connect to Pulsar at ${form.url}. Verify the URL and that the server is running.`
    }
  } finally {
    testing.value = false
  }
}

function extractName(url: string): string {
  try {
    const hostname = new URL(url).hostname
    if (hostname === 'localhost' || hostname === '127.0.0.1') return 'Local'
    return hostname.split('.')[0] || 'Pulsar'
  } catch {
    return 'Pulsar'
  }
}

function applyPreset(url: string, name: string) {
  form.url = url
  form.token = ''
  form.name = name
}
</script>

<template>
  <div class="flex min-h-screen">
    <!-- Left panel: branding -->
    <div class="hidden lg:flex lg:w-[480px] xl:w-[540px] flex-col justify-between p-10 relative overflow-hidden border-r border-white/[0.06]"
      style="background: linear-gradient(135deg, #1a1038 0%, #0f0a24 40%, #0c0e14 100%)"
    >
      <!-- Animated star field -->
      <SharedSpaceBackground nebula />

      <!-- Glow effects -->
      <div class="absolute top-1/4 left-1/2 -translate-x-1/2 w-[300px] h-[300px] rounded-full bg-violet-600/10 blur-[100px]" />
      <div class="absolute bottom-1/4 left-1/3 w-[200px] h-[200px] rounded-full bg-indigo-500/8 blur-[80px]" />

      <!-- Logo + Title -->
      <div class="relative z-10">
        <div class="flex items-center gap-3 mb-2">
          <div class="w-10 h-10 rounded-xl bg-violet-500/15 border border-violet-500/20 flex items-center justify-center">
            <svg width="20" height="20" viewBox="0 0 16 16" fill="none">
              <path d="M8 1L14 4.5V11.5L8 15L2 11.5V4.5L8 1Z" stroke="#a78bfa" stroke-width="1.5" stroke-linejoin="round" />
              <path d="M8 5.5L11 7.25V10.75L8 12.5L5 10.75V7.25L8 5.5Z" fill="#a78bfa" fill-opacity="0.9" />
            </svg>
          </div>
          <div>
            <span class="text-xl font-bold text-white tracking-tight">Quasar</span>
            <span class="text-[10px] font-semibold text-slate-500 uppercase tracking-widest ml-1.5">UI</span>
          </div>
        </div>
        <p class="text-slate-400 text-sm mt-8 leading-relaxed max-w-sm">
          A modern admin interface for Apache Pulsar. Monitor clusters, manage topics, inspect messages, and observe real-time metrics.
        </p>
      </div>

      <!-- Feature list -->
      <div class="relative z-10 space-y-5">
        <div v-for="feature in [
          { icon: 'i-lucide-activity', label: 'Real-time monitoring with live sparklines and auto-refresh', color: 'text-violet-400 bg-violet-500/10 border-violet-500/20' },
          { icon: 'i-lucide-radio', label: 'Full topic management with message browsing', color: 'text-indigo-400 bg-indigo-500/10 border-indigo-500/20' },
          { icon: 'i-lucide-workflow', label: 'Function lifecycle control and health tracking', color: 'text-sky-400 bg-sky-500/10 border-sky-500/20' },
          { icon: 'i-lucide-shield-check', label: 'Token-based authentication for secure clusters', color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20' },
        ]" :key="feature.label" class="flex items-start gap-3">
          <div class="w-8 h-8 rounded-lg border flex items-center justify-center flex-shrink-0 mt-0.5" :class="feature.color">
            <UIcon :name="feature.icon" class="w-4 h-4" />
          </div>
          <p class="text-[13px] text-slate-400 leading-relaxed">{{ feature.label }}</p>
        </div>
      </div>

      <!-- Footer -->
      <div class="relative z-10">
        <p class="text-[11px] text-slate-600">Open source under Apache 2.0 license</p>
      </div>
    </div>

    <!-- Right panel: form -->
    <div class="flex-1 flex items-center justify-center p-6 sm:p-10">
      <div class="w-full max-w-[420px]">
        <!-- Mobile logo -->
        <div class="lg:hidden flex items-center gap-3 mb-10">
          <div class="w-10 h-10 rounded-xl bg-violet-500/15 border border-violet-500/20 flex items-center justify-center">
            <svg width="20" height="20" viewBox="0 0 16 16" fill="none">
              <path d="M8 1L14 4.5V11.5L8 15L2 11.5V4.5L8 1Z" stroke="#a78bfa" stroke-width="1.5" stroke-linejoin="round" />
              <path d="M8 5.5L11 7.25V10.75L8 12.5L5 10.75V7.25L8 5.5Z" fill="#a78bfa" fill-opacity="0.9" />
            </svg>
          </div>
          <div>
            <span class="text-xl font-bold text-white tracking-tight">Quasar</span>
            <span class="text-[10px] font-semibold text-slate-500 uppercase tracking-widest ml-1.5">UI</span>
          </div>
        </div>

        <!-- Title -->
        <div class="mb-8">
          <h1 class="text-2xl font-bold text-white tracking-tight">Connect to Pulsar</h1>
          <p class="text-sm text-slate-400 mt-2">Enter your Apache Pulsar admin API URL to get started.</p>
        </div>

        <!-- Form -->
        <form class="space-y-5" @submit.prevent="handleConnect">
          <!-- Connection name -->
          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <label class="text-[13px] font-medium text-slate-300">Connection Name</label>
              <span class="text-[11px] text-slate-500">Optional</span>
            </div>
            <div class="flex items-center gap-2.5 rounded-xl border border-slate-700/60 bg-slate-800/40 px-3.5 py-2.5 focus-within:border-violet-500/50 focus-within:ring-1 focus-within:ring-violet-500/20 transition-all">
              <UIcon name="i-lucide-bookmark" class="w-4 h-4 text-slate-500 flex-shrink-0" />
              <input
                v-model="form.name"
                placeholder="My Cluster"
                class="flex-1 bg-transparent text-sm text-white placeholder-slate-500 outline-none"
              />
            </div>
          </div>

          <!-- URL -->
          <div class="space-y-2">
            <label class="text-[13px] font-medium text-slate-300">Pulsar Admin URL <span class="text-rose-400">*</span></label>
            <div class="flex items-center gap-2.5 rounded-xl border border-slate-700/60 bg-slate-800/40 px-3.5 py-2.5 focus-within:border-violet-500/50 focus-within:ring-1 focus-within:ring-violet-500/20 transition-all">
              <UIcon name="i-lucide-globe" class="w-4 h-4 text-slate-500 flex-shrink-0" />
              <input
                v-model="form.url"
                placeholder="http://localhost:8080"
                type="url"
                class="flex-1 bg-transparent text-sm text-white placeholder-slate-500 outline-none font-mono"
              />
            </div>
          </div>

          <!-- Token -->
          <div class="space-y-2">
            <div class="flex items-center justify-between">
              <label class="text-[13px] font-medium text-slate-300">Authentication Token</label>
              <span class="text-[11px] text-slate-500">Optional</span>
            </div>
            <div class="flex items-center gap-2.5 rounded-xl border border-slate-700/60 bg-slate-800/40 px-3.5 py-2.5 focus-within:border-violet-500/50 focus-within:ring-1 focus-within:ring-violet-500/20 transition-all">
              <UIcon name="i-lucide-key-round" class="w-4 h-4 text-slate-500 flex-shrink-0" />
              <input
                v-model="form.token"
                :type="showToken ? 'text' : 'password'"
                placeholder="eyJhbGciOiJSUzI1NiIs..."
                class="flex-1 bg-transparent text-sm text-white placeholder-slate-500 outline-none font-mono"
              />
              <button
                type="button"
                class="text-slate-500 hover:text-slate-300 transition-colors"
                tabindex="-1"
                @click="showToken = !showToken"
              >
                <UIcon :name="showToken ? 'i-lucide-eye-off' : 'i-lucide-eye'" class="w-4 h-4" />
              </button>
            </div>
          </div>

          <!-- Error -->
          <div
            v-if="error"
            class="flex items-start gap-3 rounded-xl border border-rose-500/20 bg-rose-500/10 px-4 py-3"
          >
            <UIcon name="i-lucide-alert-circle" class="w-5 h-5 text-rose-400 flex-shrink-0 mt-0.5" />
            <p class="text-sm text-rose-300">{{ error }}</p>
          </div>

          <!-- Submit -->
          <button
            type="submit"
            :disabled="!form.url || testing"
            class="w-full flex items-center justify-center gap-2.5 rounded-xl px-5 py-3 text-sm font-semibold transition-all duration-150 disabled:opacity-40 disabled:cursor-not-allowed"
            :class="testing
              ? 'bg-violet-600/50 text-violet-200 cursor-wait'
              : 'bg-violet-600 hover:bg-violet-500 text-white shadow-lg shadow-violet-600/20 hover:shadow-violet-500/30'
            "
          >
            <UIcon v-if="testing" name="i-lucide-loader" class="w-4 h-4 animate-spin" />
            <UIcon v-else name="i-lucide-plug" class="w-4 h-4" />
            {{ testing ? 'Connecting...' : 'Connect' }}
          </button>
        </form>

        <!-- Divider -->
        <div class="flex items-center gap-3 my-8">
          <div class="flex-1 border-t border-slate-800" />
          <span class="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Quick connect</span>
          <div class="flex-1 border-t border-slate-800" />
        </div>

        <!-- Presets -->
        <div class="grid grid-cols-2 gap-3">
          <button
            type="button"
            class="flex items-center gap-3 rounded-xl border border-slate-700/40 bg-slate-800/30 px-4 py-3.5 hover:border-violet-500/30 hover:bg-violet-500/5 transition-all text-left"
            @click="applyPreset('http://localhost:8080', 'Local Standalone')"
          >
            <div class="w-9 h-9 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center flex-shrink-0">
              <UIcon name="i-lucide-laptop" class="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <p class="text-sm font-medium text-white">Localhost</p>
              <p class="text-[10px] text-slate-500 font-mono">:8080</p>
            </div>
          </button>

          <button
            type="button"
            class="flex items-center gap-3 rounded-xl border border-slate-700/40 bg-slate-800/30 px-4 py-3.5 hover:border-violet-500/30 hover:bg-violet-500/5 transition-all text-left"
            @click="applyPreset('http://localhost:6650', 'Local Docker')"
          >
            <div class="w-9 h-9 rounded-lg bg-sky-500/10 border border-sky-500/20 flex items-center justify-center flex-shrink-0">
              <UIcon name="i-lucide-container" class="w-4 h-4 text-sky-400" />
            </div>
            <div>
              <p class="text-sm font-medium text-white">Docker</p>
              <p class="text-[10px] text-slate-500 font-mono">:6650</p>
            </div>
          </button>
        </div>

        <!-- Footer -->
        <p class="text-center text-[11px] text-slate-600 mt-10">
          Quasar UI v0.1.0 — Built with Nuxt 4 + Nuxt UI v4
        </p>
      </div>
    </div>
  </div>
</template>
