<script setup lang="ts">
const props = defineProps<{
  segments: { label: string; value: number; color: string }[]
  size?: number
  thickness?: number
  centerLabel?: string
  centerValue?: string
}>()

const svgSize = computed(() => props.size || 120)
const stroke = computed(() => props.thickness || 14)
const radius = computed(() => (svgSize.value - stroke.value) / 2)
const circumference = computed(() => 2 * Math.PI * radius.value)
const total = computed(() => props.segments.reduce((sum, s) => sum + s.value, 0) || 1)

const arcs = computed(() => {
  let offset = 0
  return props.segments
    .filter(s => s.value > 0)
    .map(s => {
      const pct = s.value / total.value
      const dashLen = pct * circumference.value
      const gap = circumference.value - dashLen
      const rotation = offset * 360 - 90
      offset += pct
      return { ...s, dashLen, gap, rotation, pct }
    })
})
</script>

<template>
  <div class="inline-flex flex-col items-center gap-3">
    <div class="relative" :style="{ width: `${svgSize}px`, height: `${svgSize}px` }">
      <svg :width="svgSize" :height="svgSize" :viewBox="`0 0 ${svgSize} ${svgSize}`">
        <!-- Background circle -->
        <circle
          :cx="svgSize / 2" :cy="svgSize / 2" :r="radius"
          fill="none"
          class="stroke-slate-100 dark:stroke-slate-800/60"
          :stroke-width="stroke"
        />
        <!-- Segments -->
        <circle
          v-for="(arc, idx) in arcs"
          :key="idx"
          :cx="svgSize / 2" :cy="svgSize / 2" :r="radius"
          fill="none"
          :stroke="arc.color"
          :stroke-width="stroke"
          :stroke-dasharray="`${arc.dashLen} ${arc.gap}`"
          :transform="`rotate(${arc.rotation} ${svgSize / 2} ${svgSize / 2})`"
          stroke-linecap="round"
          class="transition-all duration-700 ease-out"
        />
      </svg>
      <!-- Center text -->
      <div v-if="centerLabel || centerValue" class="absolute inset-0 flex flex-col items-center justify-center">
        <span v-if="centerValue" class="text-lg font-semibold text-slate-900 dark:text-white tabular-nums leading-tight">{{ centerValue }}</span>
        <span v-if="centerLabel" class="text-[10px] text-slate-400 font-medium">{{ centerLabel }}</span>
      </div>
    </div>
    <!-- Legend -->
    <div v-if="segments.length" class="flex flex-wrap justify-center gap-x-3 gap-y-1">
      <div v-for="seg in segments" :key="seg.label" class="flex items-center gap-1.5">
        <span class="w-2 h-2 rounded-full flex-shrink-0" :style="{ background: seg.color }" />
        <span class="text-[10px] text-slate-500 dark:text-slate-400">{{ seg.label }}</span>
      </div>
    </div>
  </div>
</template>
