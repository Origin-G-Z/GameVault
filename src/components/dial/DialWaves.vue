<script setup>
import { onBeforeUnmount, ref } from 'vue'
import { motion } from '../../store.js'
import { radians } from './geometry.js'

const upper = ref(null)
const lower = ref(null)
let contexts
let observer
let active = false
let frame
let last
let accent
let impulse = -Infinity

// 只刷新上下两条窄弧。声纹由时间合成，不读取音频或请求设备权限。
const samples = Array.from({ length: 241 }, (_, i) => {
  const t = i / 240
  const a = (t - .5) * 78 * radians
  return { t, x: Math.sin(a), y: Math.cos(a), envelope: Math.sin(t * Math.PI) }
})

function draw(ctx, time, kick) {
  ctx.clearRect(0, 0, 600, 260)
  ctx.beginPath()
  for (let i = 0; i < samples.length; i += 9) {
    const { t, x, y } = samples[i]
    const amplitude = Math.sin(t * 14 + time * 2.8) * Math.cos(t * 6 - time * 2)
    const r = 351 + (13 + kick * 8) * amplitude + kick * 12
    ctx.moveTo(300 + x * 331, 500 - y * 331)
    ctx.lineTo(300 + x * r, 500 - y * r)
  }
  ctx.lineWidth = 2.5
  ctx.strokeStyle = '#b7c8d599'
  ctx.stroke()
  for (let layer = 0; layer < 8; layer++) {
    const phase = layer * .58
    ctx.beginPath()
    for (const { t, x, y, envelope } of samples) {
      const slow = Math.sin(17 * t + time * 2.4 + phase)
      const fast = Math.sin(39 * t - time * 3.7 - phase) * Math.cos(9 * t + time)
      const r = 384 + layer * 6.7 + (slow * 7 + fast * 4.5) * envelope * (1 + kick)
      ctx.lineTo(300 + x * r, 500 - y * r)
    }
    ctx.lineWidth = layer === 3 ? 1.65 : 1
    ctx.strokeStyle = layer === 3 ? accent : layer === 4 ? '#97d6e5' : '#c6d6e6'
    ctx.globalAlpha = layer === 3 ? .85 : layer === 4 ? .8 : .25 + .16 * Math.sin(phase)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

function tick(now) {
  if (!active || document.hidden) return
  if (now - last >= 30) {
    last = now
    const t = motion.reduce ? 0 : now / 1000
    const kick = motion.reduce ? 0 : Math.max(0, 1 - (now - impulse) / 700) ** 2
    draw(contexts[0], t, kick)
    draw(contexts[1], t + 2.7, kick)
  }
  if (!motion.reduce) frame = requestAnimationFrame(tick)
}

function pause() {
  cancelAnimationFrame(frame)
}

function refresh() {
  pause()
  if (!active || document.hidden) return
  const wheel = upper.value.parentElement
  accent = getComputedStyle(wheel).getPropertyValue('--accent').trim()
  const scale = Math.min(2.5, wheel.clientWidth * window.devicePixelRatio / 1000)
  for (const ctx of contexts) {
    ctx.canvas.width = Math.ceil(600 * scale)
    ctx.canvas.height = Math.ceil(260 * scale)
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
  }
  last = -Infinity
  tick(performance.now())
}

function start() {
  if (active) return
  contexts = [upper.value.getContext('2d'), lower.value.getContext('2d')]
  if (contexts.some(ctx => !ctx)) return
  active = true
  if ('ResizeObserver' in window) {
    observer = new ResizeObserver(refresh)
    observer.observe(upper.value.parentElement)
  } else {
    window.addEventListener('resize', refresh)
  }
  document.addEventListener('gv-motion', refresh)
  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('pagehide', pause)
  window.addEventListener('pageshow', refresh)
  refresh()
}

function stop() {
  active = false
  pause()
  observer?.disconnect()
  window.removeEventListener('resize', refresh)
  document.removeEventListener('gv-motion', refresh)
  document.removeEventListener('visibilitychange', refresh)
  window.removeEventListener('pagehide', pause)
  window.removeEventListener('pageshow', refresh)
}

function pulse() {
  impulse = performance.now()
}

defineExpose({ start, stop, pulse })
onBeforeUnmount(stop)
</script>

<template>
  <canvas ref="upper" class="dial-wave" aria-hidden="true"></canvas>
  <canvas ref="lower" class="dial-wave dial-wave-bottom" aria-hidden="true"></canvas>
</template>
