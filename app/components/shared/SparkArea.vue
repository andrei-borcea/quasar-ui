<script setup lang="ts">
const props = defineProps<{
  values: number[]
  color?: string
  height?: number
  width?: number
}>()

const w = computed(() => props.width || 140)
const h = computed(() => props.height || 36)
const c = computed(() => props.color || 'var(--color-green-500)')

const points = computed(() => {
  const vals = props.values || []
  if (vals.length < 2) return ''
  const max = Math.max(...vals, 1)
  const min = Math.min(...vals, 0)
  const range = max - min || 1
  const step = w.value / (vals.length - 1)
  return vals.map((v, i) => `${i * step},${h.value - ((v - min) / range) * (h.value - 4) - 2}`).join(' ')
})

const areaPath = computed(() => {
  const vals = props.values || []
  if (vals.length < 2) return ''
  const max = Math.max(...vals, 1)
  const min = Math.min(...vals, 0)
  const range = max - min || 1
  const step = w.value / (vals.length - 1)
  const pts = vals.map((v, i) => `${i * step},${h.value - ((v - min) / range) * (h.value - 4) - 2}`)
  return `M0,${h.value} L${pts.join(' L')} L${w.value},${h.value} Z`
})
</script>

<template>
  <svg :width="w" :height="h" :viewBox="`0 0 ${w} ${h}`" class="overflow-visible">
    <!-- Area fill -->
    <path
      v-if="areaPath"
      :d="areaPath"
      :fill="c"
      fill-opacity="0.1"
    />
    <!-- Line -->
    <polyline
      v-if="points"
      :points="points"
      fill="none"
      :stroke="c"
      stroke-width="1.5"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
    <!-- Dot at end -->
    <circle
      v-if="values?.length >= 2"
      :cx="w"
      :cy="Number(points.split(' ').pop()?.split(',')[1] || 0)"
      r="2.5"
      :fill="c"
    />
  </svg>
</template>
