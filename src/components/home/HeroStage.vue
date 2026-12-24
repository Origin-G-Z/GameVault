<script setup>
import { nextTick, onBeforeUnmount, reactive, ref } from 'vue'
import { assetRoot, games, inventoryVersion, links, motion, terminal } from '../../store.js'
import { pad, usePlayback } from '../../composables/homeMotion.js'
import CoastScene from './CoastScene.vue'
import RecordPlot from './RecordPlot.vue'

const panel = ref(null)
const art = ref(null)
const coast = ref(null)
const sweep = ref(null)
const number = ref(null)
const playing = usePlayback(panel, true)

const stations = ['海岸环线', '边境勘察', '云上中继', '空港巡航']
const panoramas = ['frontier', 'relay', 'airfield'].map((id, i) => ({
  id, index: i + 1, src: assetRoot + 'image/' + id + '.webp',
}))
const snow = [55, 37].map((length, layer) =>
  Array.from({ length }, (_, i) => ({
    cx: 254 + ((i * 293 + layer * 33) % 690),
    cy: (i * 173 + layer * 68) % 432 - 110,
    r: (layer ? .91 : .48) + .18 * (i % 4),
    opacity: .34 + i % 5 * .14,
  }))
)

const current = ref(0)
const loaded = reactive(new Set([0]))
let requested = 0
let generation = 0
let transitions = []

// 以最后一次操作为准。插画按需加载，解码完成后再替换当前场景。
async function changeScene(index, direction = Math.sign(index - requested)) {
  requested = index
  const token = ++generation
  if (index === current.value) return
  const previous = art.value.children[current.value]
  const next = art.value.children[index]
  loaded.add(index)
  await nextTick()
  if (token !== generation) return
  try {
    await next.querySelector('img').decode()
  } catch {
    if (token === generation) {
      requested = current.value
      loaded.delete(index)
    }
    return
  }
  if (token !== generation) return
  transitions.forEach(animation => animation?.cancel())
  current.value = index
  const forward = direction > 0
  const start = forward ? 'polygon(-12% 0,-1% 0,-13% 100%,-24% 100%)' : 'polygon(113% 0,124% 0,112% 100%,101% 100%)'
  const finish = 'polygon(-1% 0,113% 0,101% 100%,-13% 100%)'
  const timing = { duration: 670, easing: 'cubic-bezier(.65,.05,.12,1)' }
  transitions = [
    motion.play(previous, [{ visibility: 'visible', opacity: 1 }, { visibility: 'visible', opacity: .45 }], timing),
    motion.play(next, [{ clipPath: start, zIndex: 1 }, { clipPath: finish, zIndex: 1 }], timing),
    motion.play(sweep.value, [
      { transform: 'translateX(' + (forward ? 0 : 2500) + '%) skew(-13deg)', opacity: 0 },
      { opacity: .86, offset: .34 }, { opacity: .6, offset: .7 },
      { transform: 'translateX(' + (forward ? 2500 : 0) + '%) skew(-13deg)', opacity: 0 },
    ], timing),
    motion.play(number.value, [{ transform: 'translateY(9px)', opacity: .2 }, { transform: 'none', opacity: 1 }]),
  ]
}

function step(delta) {
  changeScene((requested + delta + stations.length) % stations.length, delta)
}

function onKey(event) {
  if (event.ctrlKey || event.altKey || event.metaKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return
  event.preventDefault()
  step(event.key === 'ArrowRight' ? 1 : -1)
  if (event.target.hasAttribute('data-station')) {
    event.currentTarget.querySelector('[data-station="' + requested + '"]').focus({ preventScroll: true })
  }
}

let touch
function touchStart(event) {
  touch = event.touches.length === 1 && !event.target.closest('button,a') ? event.touches[0] : null
}

function touchEnd(event) {
  if (!touch) return
  const dx = event.changedTouches[0].clientX - touch.clientX
  const dy = event.changedTouches[0].clientY - touch.clientY
  touch = null
  if (Math.abs(dx) >= 44 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1)
}

onBeforeUnmount(() => {
  ++generation
  transitions.forEach(animation => animation?.cancel())
})
</script>

<template>
  <section id="hero-section" aria-labelledby="archive-title"
      :data-scene="current" :style="{ '--slide': current }" :class="{ idle: !playing }" @keydown="onKey">
    <div ref="panel" class="hero-stage"
        @touchstart.passive="touchStart" @touchend.passive="touchEnd" @touchcancel="touch = null"
        @pointermove="coast.moveOrbit($event)" @pointerleave="coast.resetOrbit()">
      <div ref="art" class="hero-art" aria-hidden="true">
        <div class="scene coast" :class="{ current: current === 0 }">
          <CoastScene ref="coast" :playing="playing && current === 0" />
        </div>
        <div v-for="station in panoramas" :key="station.id" class="scene"
            :class="[station.id, { current: current === station.index }]">
          <div class="panorama">
            <img :src="loaded.has(station.index) ? station.src : undefined" :data-src="station.src"
                width="2079" height="756" alt="">
            <svg v-if="station.id === 'frontier'" viewBox="0 0 860 313" fill="none">
              <g transform="translate(435 18)">
                <circle class="pulse" r="26" stroke="white" stroke-width=".9"/>
                <circle class="pulse echo" r="26" stroke="white" stroke-width=".9"/>
                <circle r="1.9" fill="var(--accent)"/>
              </g>
              <path class="rail-light" d="M294 248C301 225 383 221 454 200L492 187" stroke="var(--accent)" stroke-width="1.18" pathLength="100"/>
              <g class="snow">
                <g v-for="(layer, i) in snow" :key="i" class="snow-drift" fill="white">
                  <circle v-for="(flake, j) in layer" :key="j" v-bind="flake" />
                </g>
              </g>
            </svg>
            <svg v-else-if="station.id === 'relay'" viewBox="0 0 860 313" fill="none">
              <g transform="translate(650 81) rotate(-38) scale(1 .59)">
                <g class="signal-ring">
                  <circle r="78" stroke="white" stroke-opacity=".77" stroke-width=".45"/>
                  <circle r="71" stroke="#f4fcff" stroke-width="3" stroke-dasharray=".45 4.2"/>
                  <circle r="78" stroke="var(--accent)" stroke-width="1.65" stroke-dasharray="16 61 36 162 7 208"/>
                  <path stroke="white" stroke-width=".6" d="M-13 0H13M0-13V13"/>
                </g>
              </g>
              <path class="rail-light" d="M340 224L444 205L554 185L634 155L687 130L774 100" stroke="white" stroke-width="1.1" pathLength="100"/>
              <path class="flyby" stroke="white" stroke-width=".7" stroke-linecap="round" d="M455 128h19m-11 1.3h6"/>
            </svg>
            <svg v-else viewBox="0 0 860 313" fill="none">
              <g transform="translate(496 122)">
                <path class="reticle" stroke="white" stroke-width="1.1" d="M-33-14V-23H-24M-33 14V23H-24M33-14V-23H24M33 14V23H24"/>
                <circle class="locator" r="37" stroke="var(--accent)" stroke-width="1.4" stroke-dasharray="8 50.12"/>
                <circle class="pulse" cx="9" r="17" stroke="var(--accent)" stroke-width=".7"/>
              </g>
              <g class="engine-light" fill="#fffecc">
                <ellipse cx="369" cy="89" rx="2.8" ry="3.7"/>
                <ellipse cx="425" cy="84" rx="1.85" ry="2.5"/>
                <path d="M371 88l-53 4 54-1zm54-5-29 4 30-2z"/>
              </g>
            </svg>
          </div>
        </div>
      </div>
      <div class="map-grid" aria-hidden="true"></div>
      <div class="hero-inner frame">
        <div class="hero-content">
          <h1 class="hero-title" id="archive-title">GameVault</h1>
          <div class="hero-ident"><span>个人游戏档案</span><span lang="en">Personal Game Archive</span></div>
          <div class="hero-actions">
            <a class="library-entry" :href="links.libraries">
              <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M1 3h22v18H1z"/><path d="m5 8 4 4-4 4m6 0h7" fill="none" stroke="var(--accent)" stroke-width="2"/></svg>
              探索游戏库
              <svg class="action-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" aria-hidden="true"><path d="m4 5 7 7-7 7m9-14 7 7-7 7"/></svg>
            </a>
            <button id="hero-lucky" class="random-pick" :disabled="!games.length" @click="terminal.random()" type="button" aria-haspopup="dialog">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                <g transform="rotate(-12 12 12)"><rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M8 8h.1M16 8h.1M12 12h.1M8 16h.1M16 16h.1" stroke-width="2.8" stroke-linecap="round"/></g>
              </svg>随机推荐
            </button>
          </div>
        </div>
        <a class="scroll-next" href="#featured">精选评测 <span aria-hidden="true">↓</span></a>
        <RecordPlot :key="inventoryVersion" />
      </div>
      <i ref="sweep" class="scene-sweep" aria-hidden="true"></i>
    </div>
    <div class="scene-controls frame" role="group" aria-label="首页场景">
      <div class="scene-pager">
        <button type="button" data-step="-1" @click="step(-1)" aria-label="上一张插画"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
        <span class="scene-index" aria-live="polite" aria-atomic="true"><b ref="number" id="scene-number">{{ pad(current + 1) }}</b><span>/</span>{{ pad(stations.length) }}</span>
        <button type="button" data-step="1" @click="step(1)" aria-label="下一张插画"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button>
      </div>
      <div class="scene-route">
        <i class="route-track" aria-hidden="true"></i>
        <button v-for="(station, i) in stations" :key="station" type="button"
            :data-station="i" :aria-pressed="current === i" @click="changeScene(i)">
          <b>{{ pad(i + 1) }}</b>{{ station }}
        </button>
      </div>
      <button type="button" class="motion-switch" data-motion-switch>
        <i aria-hidden="true"><b></b><b></b><b></b><b></b><b></b></i>
        <span>暂停动效</span>
      </button>
    </div>
  </section>
</template>
