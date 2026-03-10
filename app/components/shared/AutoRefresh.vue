<script setup lang="ts">
const emit = defineEmits<{ tick: [] }>()

const { interval, setInterval: setRefreshInterval } = useAutoRefresh(() => emit('tick'))

const options = [
  { label: 'Off', value: 0 },
  { label: '10s', value: 10 },
  { label: '30s', value: 30 },
  { label: '60s', value: 60 },
  { label: '120s', value: 120 },
]

const countdown = ref(0)
let cdTimer: ReturnType<typeof setInterval> | null = null

function startCountdown() {
  if (cdTimer) clearInterval(cdTimer)
  if (interval.value <= 0) { countdown.value = 0; return }
  countdown.value = interval.value
  cdTimer = setInterval(() => {
    countdown.value--
    if (countdown.value <= 0) countdown.value = interval.value
  }, 1000)
}

watch(interval, startCountdown)
onMounted(startCountdown)
onUnmounted(() => { if (cdTimer) clearInterval(cdTimer) })
</script>

<template>
  <div class="inline-flex items-center gap-1.5">
    <!-- Countdown ring (only when active) -->
    <div v-if="interval > 0" class="relative w-5 h-5 flex-shrink-0">
      <svg width="20" height="20" viewBox="0 0 20 20" class="rotate-[-90deg]">
        <circle cx="10" cy="10" r="8" fill="none" class="stroke-slate-700" stroke-width="2" />
        <circle
          cx="10" cy="10" r="8" fill="none"
          class="stroke-primary transition-[stroke-dashoffset] duration-1000 ease-linear"
          stroke-width="2"
          stroke-linecap="round"
          :stroke-dasharray="50.27"
          :stroke-dashoffset="50.27 * (1 - countdown / interval)"
        />
      </svg>
    </div>

    <!-- Interval selector -->
    <div class="inline-flex items-center rounded-md bg-slate-800/80 p-0.5 gap-px">
      <button
        v-for="opt in options"
        :key="opt.value"
        class="px-1.5 py-0.5 text-[10px] font-medium rounded transition-all cursor-pointer"
        :class="interval === opt.value
          ? 'bg-slate-700 text-white shadow-sm'
          : 'text-slate-400 hover:text-slate-300'
        "
        @click="setRefreshInterval(opt.value)"
      >
        {{ opt.label }}
      </button>
    </div>
  </div>
</template>
