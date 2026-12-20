<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { assetRoot, motion } from '../../store.js'
import TrainModel from './TrainModel.vue'

const props = defineProps({ playing: Boolean })
const observation = ref(null)
const rail = ref(null)
const orbit = ref(null)
const travel = []
const coaches = ['cab', 'passenger', 'passenger', 'cab']
const runTime = 15200
const offscreenWait = 4000
// 往返动画在画外折返，正放和倒放各承担一半的空轨时间。
const legTime = runTime + offscreenWait / 2
const initialTime = legTime - 4400
const platform = 2068
const clearance = 80
const baseScale = .282
const perspective = .00068
let resizeObserver
let routeStart

// 对准底图中各灯箱的发光面。远处信号灯的尺寸和光强随透视减小。
const signals = [
  { x: 289.3, y: 711.2, scale: .58, opacity: .58, phase: '-1.6s' },
  { x: 523.4, y: 685.3, scale: .82, opacity: .8, phase: '-.85s' },
  { x: 775, y: 660.2, scale: 1, opacity: 1, phase: '-.1s' },
  { x: 1604.7, y: 618, scale: 1.08, opacity: .88, phase: '-3.3s' },
  { x: 1365.6, y: 9, scale: .76, opacity: 1, phase: '-1.9s', mast: true },
]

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
function trackHeight(x) {
  const end = track.findIndex(point => point[0] > x)
  const [x1, y1] = track[Math.max(0, end - 1)]
  const [x2, y2] = track[Math.max(1, end)]
  return y1 + (x - x1) * (y2 - y1) / (x2 - x1)
}

function at(index, time, start) {
  // 在左侧保持行驶速度，接近右侧站台时平滑减速。
  const t = Math.max(0, time - offscreenWait / 2) / runTime
  const distance = platform - (platform - start) * (1 - t) ** 2 - 111 * index
  const scale = baseScale * Math.exp(distance * perspective)
  const x = (scale - baseScale) / perspective
  // 用前后转向架的高差求坡度，避免经过采样点时车身突然转向。
  const span = 33 * scale
  const left = trackHeight(x - span)
  const right = trackHeight(x + span)
  const y = (left + right) / 2
  const skew = Math.atan((right - left) / (2 * span) - .011)
  const transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) skewY(${skew.toFixed(4)}rad) scale(${scale.toFixed(4)})`
  // 抵消车身位移、透视和尾车镜像，使投在车身上的明暗带固定在站棚下。
  const inverse = (index === coaches.length - 1 ? -1 : 1) / scale
  return { transform, light: `scaleX(${inverse.toFixed(5)}) translateX(${(-x).toFixed(2)}px)` }
}
const resting = coaches.map((_, index) => at(index, initialTime, -clearance))

function syncPlayback() {
  for (const animation of travel) {
    if (motion.reduce || !props.playing) animation.pause()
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

function fitRoute() {
  // 窄屏会裁掉左侧桥面。将可见边缘反投影到线路上，再为车鼻及投影留出余量。
  const { left, width } = observation.value.getBoundingClientRect()
  if (!width) return
  const edge = Math.max(0, -left / width) * rail.value.viewBox.baseVal.width
  const start = Math.round(Math.log1p(edge * perspective / baseScale) / perspective) - clearance
  if (start === routeStart) return
  routeStart = start
  const currentTime = travel[0]?.currentTime ?? initialTime
  travel.splice(0).forEach(animation => animation.cancel())
  rail.value.querySelectorAll('.coach').forEach((car, index) => {
    if (!car.animate) return
    const poses = Array.from({ length: 129 }, (_, i) => {
      const time = offscreenWait / 2 + runTime * i / 128
      return { offset: time / legTime, ...at(index, time, start) }
    })
    poses.unshift({ ...poses[0], offset: 0 })
    for (const [element, key] of [[car, 'transform'], [car.querySelector('.rail-lighting'), 'light']]) {
      const animation = element.animate(poses.map(pose => ({ offset: pose.offset, transform: pose[key] })), {
        duration: legTime, iterations: Infinity, direction: 'alternate',
      })
      animation.currentTime = currentTime
      travel.push(animation)
    }
  })
  syncPlayback()
}

onMounted(() => {
  fitRoute()
  if ('ResizeObserver' in window) {
    resizeObserver = new ResizeObserver(fitRoute)
    resizeObserver.observe(observation.value)
    resizeObserver.observe(observation.value.parentElement)
  }
  document.addEventListener('gv-motion', syncPlayback)
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  document.removeEventListener('gv-motion', syncPlayback)
  travel.forEach(animation => animation.cancel())
  cancelAnimationFrame(frame)
})
</script>

<template>
  <div ref="observation" class="observation">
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
        <TrainModel/>
        <defs>
          <linearGradient id="rail-daylight">
            <stop stop-color="#dfebf6" stop-opacity=".42"/>
            <stop offset=".45" stop-color="#fff5da" stop-opacity=".06"/>
            <stop offset=".67" stop-color="#fffae8" stop-opacity=".08"/>
            <stop offset=".696" stop-color="#31303a" stop-opacity=".17"/>
            <stop offset=".714" stop-color="#fff7de" stop-opacity=".16"/>
            <stop offset=".742" stop-color="#2a2933" stop-opacity=".19"/>
            <stop offset=".765" stop-color="#2a2933" stop-opacity=".23"/>
            <stop offset=".782" stop-color="#ffebb2" stop-opacity=".12"/>
            <stop offset=".81" stop-color="#282831" stop-opacity=".19"/>
            <stop offset=".88" stop-color="#282831" stop-opacity=".16"/>
            <stop offset=".89" stop-color="#ffdf95" stop-opacity=".13"/>
            <stop offset=".92" stop-color="#211e27" stop-opacity=".19"/>
            <stop offset="1" stop-color="#2b2831" stop-opacity=".28"/>
          </linearGradient>
          <!-- 桥面、信号灯和护栏均来自原景，用遮罩保留前景的材质和透视。 -->
          <linearGradient id="rail-distance">
            <stop stop-color="#aaa"/>
            <stop offset=".36" stop-color="#fafafa"/>
            <stop offset=".72" stop-color="white"/>
          </linearGradient>
          <filter id="signal-edge"><feGaussianBlur stdDeviation=".57"/></filter>
          <mask id="rail-foreground" maskUnits="userSpaceOnUse" x="0" y="580" width="1360" height="230">
            <path d="M0 580H1360V810H0Z" fill="url(#rail-distance)"/>
            <path d="M138 733h2v8h-2ZM204 719h3v8h-3ZM287 705h4v11h-1v13h-2v-13h-1Z
                     M518 678q0-2 2-2h3q2 0 2 2v12h-2.5v16h-2v-16H518Z
                     M769 655q0-4 4-4t4 4v13h-3v20h-2.5v-20H769Z" fill="#121212" filter="url(#signal-edge)"/>
            <g fill="none" stroke="#313131" stroke-width="1.65">
              <path id="rail-fence" d="M139 740 205 733 289 724 359 716.4 443 709 522 702 621 693.7 699 687.4 773 681.4 873 675 977 668 1080 662.6 1200 655.2 1350 647.8"/>
              <use href="#rail-fence" y="4.3" opacity=".7"/>
              <use href="#rail-fence" y="4" stroke-width="8" stroke-dasharray="1.3 18" opacity=".55"/>
            </g>
          </mask>
        </defs>
        <g mask="url(#rail-foreground)">
          <g v-for="(model, index) in coaches" :key="index" class="coach" :style="{ transform: resting[index].transform }">
            <g :transform="index === coaches.length - 1 ? 'scale(-1 1)' : null">
              <use :href="'#rail-' + model" filter="url(#rail-surface)"/>
              <g :clip-path="'url(#rail-' + model + '-clip)'">
                <rect class="rail-lighting" y="-35" width="1360" height="31" fill="url(#rail-daylight)"
                      :style="{ transform: resting[index].light }"/>
              </g>
            </g>
          </g>
        </g>
        <defs>
          <filter id="signal-focus"><feGaussianBlur stdDeviation=".32"/></filter>
          <radialGradient id="signal-glass" cx=".49" cy=".52" r=".51" fx=".38" fy=".3">
            <stop stop-color="#aa8237"/>
            <stop offset=".33" stop-color="var(--accent)" stop-opacity=".52"/>
            <stop offset=".66" stop-color="#524227"/>
            <stop offset=".84" stop-color="#202227" stop-opacity=".56"/>
            <stop offset="1" stop-color="#222328" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="signal-lens">
            <stop stop-color="#fff"/>
            <stop offset=".34" stop-color="#fffef0"/>
            <stop offset=".65" stop-color="var(--accent)"/>
            <stop offset="1" stop-color="var(--accent)" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="signal-halo">
            <stop stop-color="#fffbe0"/>
            <stop offset=".19" stop-color="var(--accent)" stop-opacity=".68"/>
            <stop offset=".43" stop-color="var(--accent)" stop-opacity=".24"/>
            <stop offset=".72" stop-color="var(--accent)" stop-opacity=".06"/>
            <stop offset="1" stop-color="var(--accent)" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <g v-for="lamp in signals" :key="lamp.x" :class="{ 'mast-light': lamp.mast }"
           :transform="`translate(${lamp.x} ${lamp.y}) scale(${lamp.scale})`"
           filter="url(#signal-focus)" :opacity="lamp.opacity" :style="{ '--phase': lamp.phase }">
          <path v-if="lamp.mast" d="M-1.6 1.5H1.6L.8 6H-.8Z" fill="#54575a"/>
          <ellipse rx="2.65" ry="3" fill="url(#signal-glass)"/>
          <g class="beacon signal-spill" fill="url(#signal-halo)">
            <ellipse rx="10" ry="9"/>
            <ellipse rx="15" ry="1.25" opacity=".65"/>
          </g>
          <ellipse class="beacon signal-core" rx="2.3" ry="2.55" fill="url(#signal-lens)"/>
          <path d="M-1.4-.8Q-1-1.8.1-1.7" fill="none" stroke="#fff" stroke-width=".5" opacity=".65"/>
        </g>
      </svg>
    </div>
  </div>
</template>
