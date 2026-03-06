<script setup lang="ts">
const props = withDefaults(defineProps<{
  overlay?: number
  nebula?: boolean
}>(), {
  overlay: 0,
  nebula: false,
})

const starsRef = ref<HTMLDivElement>()
const canvasRef = ref<HTMLCanvasElement>()
let animationId: number

const MAX_ANIMATED = 80
const TARGET_FPS = 20
const FRAME_INTERVAL = 1000 / TARGET_FPS

// Generate CSS box-shadow stars (3 layers at different densities/sizes)
function generateStarShadows(count: number, spread: 0 | 1): string {
  const shadows: string[] = []
  for (let i = 0; i < count; i++) {
    const x = Math.round((Math.random() * 200 - 100) * 10) / 10
    const y = Math.round((Math.random() * 200 - 100) * 10) / 10
    shadows.push(`${x}vw ${y}vh 0px ${spread}px #fff`)
  }
  return shadows.join(',')
}

interface ShootingStar {
  x: number; y: number
  vx: number; vy: number
  life: number; maxLife: number; size: number
}

interface TwinkleStar {
  x: number; y: number
  size: number; opacity: number
  speed: number; offset: number
}

onMounted(() => {
  const starsEl = starsRef.value
  const canvas = canvasRef.value
  if (!starsEl || !canvas) return
  const ctx = canvas.getContext('2d')
  if (!ctx) return

  // Layer 1: tiny dense stars (box-shadow, GPU composited, zero CPU)
  const layer1 = document.createElement('div')
  layer1.style.cssText = 'position:absolute;top:50%;left:50%;width:1px;height:1px;border-radius:50%;background:#fff;'
  layer1.style.boxShadow = generateStarShadows(200, 0)
  layer1.style.opacity = '0.4'

  // Layer 2: medium stars
  const layer2 = document.createElement('div')
  layer2.style.cssText = 'position:absolute;top:50%;left:50%;width:1px;height:1px;border-radius:50%;background:#fff;'
  layer2.style.boxShadow = generateStarShadows(120, 1)
  layer2.style.opacity = '0.5'

  // Layer 3: bright sparse stars
  const layer3 = document.createElement('div')
  layer3.style.cssText = 'position:absolute;top:50%;left:50%;width:1px;height:1px;border-radius:50%;background:#fff;'
  layer3.style.boxShadow = generateStarShadows(50, 1)
  layer3.style.opacity = '0.7'

  starsEl.appendChild(layer1)
  starsEl.appendChild(layer2)
  starsEl.appendChild(layer3)

  // Canvas: only for twinkle stars + shooting stars
  let w = 0, h = 0, paused = false
  const twinkleStars: TwinkleStar[] = []
  const shootingStars: ShootingStar[] = []

  function resize() {
    w = canvas!.parentElement!.clientWidth
    h = canvas!.parentElement!.clientHeight
    canvas!.width = w
    canvas!.height = h
  }

  function createTwinkleStars() {
    twinkleStars.length = 0
    const count = Math.min(Math.floor((w * h) / 15000), MAX_ANIMATED)
    for (let i = 0; i < count; i++) {
      twinkleStars.push({
        x: Math.random() * w,
        y: Math.random() * h,
        size: Math.random() * 1.6 + 0.8,
        opacity: Math.random() * 0.4 + 0.3,
        speed: Math.random() * 0.012 + 0.004,
        offset: Math.random() * Math.PI * 2,
      })
    }
  }

  function maybeSpawnShootingStar() {
    if (shootingStars.length >= 2) return
    if (Math.random() > 0.0015) return
    const angle = Math.random() * 0.4 + 0.3
    const speed = Math.random() * 3 + 2
    shootingStars.push({
      x: Math.random() * w * 0.8,
      y: Math.random() * h * 0.3,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0,
      maxLife: Math.random() * 40 + 30,
      size: Math.random() * 1.2 + 0.6,
    })
  }

  let time = 0, lastFrameTime = 0

  function draw(now: number) {
    animationId = requestAnimationFrame(draw)
    if (paused) return
    if (now - lastFrameTime < FRAME_INTERVAL) return
    lastFrameTime = now

    ctx!.clearRect(0, 0, w, h)
    time++

    // Twinkle stars
    for (const s of twinkleStars) {
      const twinkle = Math.sin(time * s.speed + s.offset)
      const alpha = s.opacity + twinkle * 0.3
      if (alpha <= 0) continue

      ctx!.beginPath()
      ctx!.arc(s.x, s.y, s.size, 0, Math.PI * 2)
      ctx!.fillStyle = `rgba(210, 220, 255, ${Math.max(0, alpha)})`
      ctx!.fill()

      // Soft glow
      if (s.size > 1.2 && alpha > 0.4) {
        ctx!.beginPath()
        ctx!.arc(s.x, s.y, s.size * 3, 0, Math.PI * 2)
        ctx!.fillStyle = `rgba(180, 195, 255, ${alpha * 0.1})`
        ctx!.fill()
      }
    }

    // Shooting stars
    maybeSpawnShootingStar()
    for (let i = shootingStars.length - 1; i >= 0; i--) {
      const s = shootingStars[i]
      s.x += s.vx
      s.y += s.vy
      s.life++

      const progress = s.life / s.maxLife
      const alpha = progress < 0.3 ? progress / 0.3 : 1 - (progress - 0.3) / 0.7
      const tailLen = 25

      const grad = ctx!.createLinearGradient(
        s.x, s.y,
        s.x - s.vx * tailLen, s.y - s.vy * tailLen,
      )
      grad.addColorStop(0, `rgba(220, 220, 255, ${alpha * 0.6})`)
      grad.addColorStop(1, 'rgba(220, 220, 255, 0)')

      ctx!.beginPath()
      ctx!.moveTo(s.x, s.y)
      ctx!.lineTo(s.x - s.vx * tailLen, s.y - s.vy * tailLen)
      ctx!.strokeStyle = grad
      ctx!.lineWidth = s.size
      ctx!.stroke()

      if (s.life >= s.maxLife || s.x > w || s.y > h) {
        shootingStars.splice(i, 1)
      }
    }
  }

  function handleVisibility() { paused = document.hidden }
  document.addEventListener('visibilitychange', handleVisibility)

  resize()
  createTwinkleStars()
  animationId = requestAnimationFrame(draw)

  const resizeObserver = new ResizeObserver(() => {
    resize()
    createTwinkleStars()
  })
  resizeObserver.observe(canvas!.parentElement!)

  onBeforeUnmount(() => {
    cancelAnimationFrame(animationId)
    resizeObserver.disconnect()
    document.removeEventListener('visibilitychange', handleVisibility)
  })
})
</script>

<template>
  <!-- CSS box-shadow star layers (GPU composited, zero per-frame cost) -->
  <div ref="starsRef" class="absolute inset-0 pointer-events-none z-0 overflow-hidden" />
  <!-- Canvas for twinkle + shooting stars only -->
  <canvas ref="canvasRef" class="absolute inset-0 pointer-events-none z-0" />
  <!-- Nebula / quasar glow -->
  <div v-if="nebula" class="absolute inset-0 pointer-events-none z-0 overflow-hidden">
    <!-- Core glow (bright center) -->
    <div class="nebula-core" />
    <!-- Accretion swirl -->
    <div class="nebula-disk" />
    <!-- Outer gas clouds -->
    <div class="nebula-cloud nebula-cloud-1" />
    <div class="nebula-cloud nebula-cloud-2" />
    <!-- Jet beam -->
    <div class="nebula-jet" />
  </div>

  <!-- Dark overlay for readability -->
  <div v-if="overlay" class="absolute inset-0 pointer-events-none z-0" :style="{ background: `rgba(12, 14, 20, ${overlay})` }" />
</template>

<style scoped>
.nebula-core {
  position: absolute;
  bottom: -10%;
  right: -5%;
  width: 35%;
  height: 45%;
  border-radius: 50%;
  background: radial-gradient(
    ellipse at center,
    rgba(255, 220, 120, 0.15) 0%,
    rgba(255, 160, 60, 0.08) 30%,
    rgba(200, 80, 40, 0.04) 55%,
    transparent 75%
  );
  filter: blur(30px);
  animation: nebula-pulse 8s ease-in-out infinite alternate;
}

.nebula-disk {
  position: absolute;
  bottom: -5%;
  right: -10%;
  width: 50%;
  height: 35%;
  border-radius: 50%;
  background: radial-gradient(
    ellipse at center,
    rgba(180, 60, 30, 0.06) 0%,
    rgba(140, 40, 60, 0.04) 40%,
    transparent 70%
  );
  filter: blur(40px);
  transform: rotate(-15deg);
  animation: nebula-rotate 60s linear infinite;
}

.nebula-cloud {
  position: absolute;
  border-radius: 50%;
  filter: blur(60px);
}

.nebula-cloud-1 {
  top: 10%;
  right: 5%;
  width: 30%;
  height: 40%;
  background: radial-gradient(
    ellipse at center,
    rgba(80, 60, 140, 0.07) 0%,
    rgba(40, 50, 120, 0.04) 50%,
    transparent 75%
  );
  animation: nebula-drift 25s ease-in-out infinite alternate;
}

.nebula-cloud-2 {
  bottom: 15%;
  right: 20%;
  width: 25%;
  height: 30%;
  background: radial-gradient(
    ellipse at center,
    rgba(60, 80, 160, 0.06) 0%,
    rgba(40, 40, 100, 0.03) 50%,
    transparent 70%
  );
  animation: nebula-drift 30s ease-in-out infinite alternate-reverse;
}

.nebula-jet {
  position: absolute;
  bottom: 20%;
  right: 12%;
  width: 2px;
  height: 35%;
  background: linear-gradient(
    to top,
    rgba(200, 210, 255, 0.12),
    rgba(180, 190, 255, 0.04) 60%,
    transparent
  );
  filter: blur(3px);
  transform: rotate(-25deg);
  transform-origin: bottom center;
  animation: nebula-jet-flicker 4s ease-in-out infinite alternate;
}

@keyframes nebula-pulse {
  0% { opacity: 0.7; transform: scale(1); }
  100% { opacity: 1; transform: scale(1.08); }
}

@keyframes nebula-rotate {
  from { transform: rotate(-15deg); }
  to { transform: rotate(345deg); }
}

@keyframes nebula-drift {
  0% { transform: translate(0, 0); }
  100% { transform: translate(-3%, 4%); }
}

@keyframes nebula-jet-flicker {
  0% { opacity: 0.5; }
  50% { opacity: 1; }
  100% { opacity: 0.6; }
}
</style>
