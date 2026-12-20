<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { assetRoot, motion } from '../../store.js'

const props = defineProps({ playing: Boolean })
const rail = ref(null)
const orbit = ref(null)
const travel = []

const ticks = Array.from({ length: 12 }, (_, i) => {
  const angle = i * Math.PI / 6
  return {
    x: 523 + 312 * Math.sin(angle),
    y: 328 - 312 * Math.cos(angle),
    label: String(30 * i).padStart(3, '0'),
  }
})

// 路基上沿的采样点。远处车厢的长度、间隔和速度都随透视缩小。
const track = [[-100,802],[0,775],[75,756],[148,745],[205,738],[284,729],
  [354,721],[445,714],[525,707],[625,699],[687,695],[770,688],[873,682],
  [970,676],[1102,669],[1210,663],[1350,656],[1600,647],[2000,637]]
function pose(distance) {
  const scale = .282 * Math.exp(distance * .00068)
  const x = (scale - .282) / .00068
  const end = track.findIndex(point => point[0] > x)
  const [x1, y1] = track[Math.max(0, end - 1)]
  const [x2, y2] = track[Math.max(1, end)]
  const slope = (y2 - y1) / (x2 - x1)
  const y = y1 + (x - x1) * slope
  return `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) rotate(${Math.atan(slope).toFixed(4)}rad) scale(${scale.toFixed(4)})`
}

function at(index, progress) {
  return pose(460 + 1630 * progress - 111 * index)
}

function syncPlayback() {
  for (const animation of travel) {
    if (motion.reduce) animation.cancel()
    else if (!props.playing) animation.pause()
    else animation.play()
  }
  if (!props.playing || motion.reduce) resetOrbit()
}

// 只有星轨响应指针，实景与轨道始终共用同一个坐标系。
let frame
function moveOrbit(event) {
  if (!props.playing || motion.reduce || event.pointerType !== 'mouse' || frame) return
  const panel = event.currentTarget
  frame = requestAnimationFrame(() => {
    frame = 0
    const rect = panel.getBoundingClientRect()
    const x = ((event.clientX - rect.left) / rect.width - .5) * 24
    const y = ((event.clientY - rect.top) / rect.height - .5) * 18
    orbit.value.style.translate = x.toFixed(1) + 'px ' + y.toFixed(1) + 'px'
  })
}

function resetOrbit() {
  cancelAnimationFrame(frame)
  frame = 0
  orbit.value.style.translate = ''
}

defineExpose({ moveOrbit, resetOrbit })
watch(() => props.playing, syncPlayback)

onMounted(() => {
  rail.value.querySelectorAll('.coach').forEach((car, index) => {
    if (!car.animate) return
    const keyframes = Array.from({ length: 97 }, (_, i) => ({ transform: at(index, i / 96) }))
    const animation = car.animate(keyframes, {
      duration: 14300, iterations: Infinity, easing: 'cubic-bezier(.35,.17,.39,1)', direction: 'alternate',
    })
    animation.currentTime = 8900
    travel.push(animation)
  })
  syncPlayback()
  document.addEventListener('gv-motion', syncPlayback)
})

onBeforeUnmount(() => {
  document.removeEventListener('gv-motion', syncPlayback)
  travel.forEach(animation => animation.cancel())
  cancelAnimationFrame(frame)
})
</script>

<template>
  <div class="observation">
    <div class="station-no">01</div>
    <svg ref="orbit" class="orbit-chart" viewBox="0 0 1100 720">
      <defs>
        <linearGradient id="sunlight" x2=".26" y2="1">
          <stop stop-color="var(--accent)"/><stop offset=".6" stop-color="var(--accent)" stop-opacity=".96"/>
          <stop offset="1" stop-color="var(--accent)" stop-opacity=".15"/>
        </linearGradient>
        <pattern id="sun-dots" patternUnits="userSpaceOnUse" width="5" height="5">
          <circle r=".94" cx="2" cy="2" fill="#18191c" opacity=".17"/>
        </pattern>
      </defs>
      <g fill="none" stroke="#667482">
        <circle cx="523" cy="324" r="294" opacity=".58" />
        <circle cx="523" cy="324" r="321" opacity=".42" stroke-dasharray="1 6"/>
        <circle cx="523" cy="324" r="293" pathLength="180" stroke-width="6" stroke-dasharray=".07 .93" opacity=".48" />
        <g class="compass-dots">
          <circle cx="523" cy="324" r="294" opacity=".27" pathLength="360" stroke-dasharray="21 50 9 10" stroke-width="5"/>
          <path d="M523 21l9 9-9 9-9-9Z" fill="var(--accent)" stroke-width="2"/>
          <path d="M523 609l9 9-9 9-9-9Z" fill="var(--paper)" stroke-width="2"/>
        </g>
        <path d="M90 415 1104 116M265 525 1095 281M523 9v660" opacity=".5" stroke-width=".7"/>
        <path d="M145 250h818" stroke-dasharray="3 6" opacity=".42"/>
      </g>
      <g class="altitude">
        <text v-for="tick in ticks" :key="tick.label" :x="tick.x" :y="tick.y" text-anchor="middle">{{ tick.label }}</text>
      </g>
      <g class="sun">
        <circle cx="528" cy="303" r="129" fill="url(#sunlight)"/>
        <circle cx="528" cy="303" r="129" fill="url(#sun-dots)"/>
      </g>
      <g transform="rotate(-16 647 286)" fill="none">
        <ellipse cx="647" cy="286" rx="520" ry="116" stroke="#424c5455"/>
        <ellipse cx="647" cy="286" rx="517" ry="109" stroke="white" stroke-width="6"/>
        <ellipse cx="647" cy="286" rx="509" ry="102" stroke="white" stroke-width="1.8"/>
        <ellipse class="beam" cx="647" cy="286" rx="517" ry="109" stroke="var(--accent)" stroke-width="4.2"
            pathLength="1000" stroke-dasharray="90 21 6 140 25 47 4 185 76 8 3 260 41 94"/>
        <ellipse class="beam near" cx="647" cy="286" rx="535" ry="139" stroke="var(--accent)" stroke-width="5"
            pathLength="1000" stroke-dasharray="22 6 3 324 4 305 11 325"/>
      </g>
    </svg>
    <div class="viaduct">
      <img :src="assetRoot + 'image/coast.webp'" width="1706" height="922" fetchpriority="high" alt="">
      <svg ref="rail" class="rail" viewBox="0 0 1706 922">
        <defs>
          <clipPath id="line-end"><path d="M-90 540H1348L1353 750H1000L0 803H-90Z"/></clipPath>
          <linearGradient id="metal" x2="0" y2="1">
            <stop stop-color="#fff"/><stop offset=".22" stop-color="#d9e0e3"/><stop offset="1" stop-color="#758290"/>
          </linearGradient>
          <pattern id="glass" patternUnits="userSpaceOnUse" width="14" height="12" y="-30">
            <rect width="11" height="9" fill="#455461"/><path d="M1 0H7L2 9H0Z" fill="#77838f" opacity=".6"/>
          </pattern>
        </defs>
        <g clip-path="url(#line-end)">
          <g v-for="(nose, index) in [true, false, false, true]" :key="index" class="coach" :style="{ transform: at(index, .944) }">
            <g :transform="index === 3 ? 'scale(-1 1)' : null">
              <path fill="#252e34" d="M-58 -12H55v7H-58z"/>
              <path fill="url(#metal)" stroke="#26313a"
                  :d="nose ? 'M-54 -6V-30Q-53 -35 -46 -36H25Q36 -36 45 -25L53 -15V-6Z' : 'M-54 -6V-30Q-53 -35 -46 -36H46Q53 -36 54 -30V-6Z'"/>
              <path fill="#1f2a33" :d="nose ? 'M-53 -32H37L49 -19H-53Z' : 'M-53 -32H53V-19H-53Z'"/>
              <path fill="url(#glass)" :d="nose ? 'M-50 -30h77v9H-50z' : 'M-50 -30h100v9H-50z'"/>
              <template v-if="nose">
                <path d="M29 -31h9l10 12H32Z" fill="#47525d"/>
                <path stroke="white" stroke-width="2.5" d="M44 -15h8"/>
              </template>
              <path fill="var(--accent)" :d="nose ? 'M-54 -17H51L54 -9H-54Z' : 'M-54 -17H54V-9H-54Z'"/>
              <path d="M-40 -6v-25h11v25M17 -6v-25h11v25M-12 -38h21" fill="none" stroke="#384249" stroke-width="1.5"/>
              <rect x="-43" y="-5.6" width="84" height="5" rx="2" fill="#1e242b"/>
              <path stroke="#141920" stroke-width="3" d="M-52 -32v25"/>
            </g>
          </g>
        </g>
        <g fill="var(--accent)" class="beacon"><circle cx="772" cy="657" r="3"/><circle cx="1360" cy="13" r="3"/><circle cx="1358" cy="11" r="7" opacity=".26"/></g>
      </svg>
    </div>
  </div>
</template>
