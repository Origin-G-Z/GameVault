<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { page, root, links, motion, terminal } from '../store.js'
import { bearings, distance, glyphs, labels, number, radians } from './dial/geometry.js'
import DialPlate from './dial/DialPlate.vue'
import DialWaves from './dial/DialWaves.vue'
import SiteIcon from './SiteIcon.vue'

const rail = 'M0 246Q25 243 48 261T100 277H139C203 277 190 342 264 342H334C412 342 389 269 465 269H501Q540 269 562 253T600 241'
defineExpose({ open })
const actions = [
  { icon: 'home', label: '首页', code: 'HOME', href: page === 'home' ? '#top' : '../index.html' },
  { icon: 'library', label: '游戏库', code: 'LIBRARY', href: root + 'pages/library.html' },
  { icon: 'fav', label: '我喜欢的', code: 'FAVORITES', href: root + 'pages/library.html?tab=fav' },
  { icon: 'stats', label: '数据看板', code: 'STATS', get href() { return links.stats } },
  { icon: 'lucky', label: '随机推荐', code: 'RANDOM', run: () => page === 'library' ? terminal.browsePosters() : terminal.random() },
  { icon: 'profile', label: '个人主页', code: 'PROFILE', href: links.profile },
]
const stations = ['环线观测站', '边境枢纽', '云上中继']
const markers = [[116,277],[298,342],[481,269]]
const keys = { ArrowLeft:-1, ArrowUp:-1, ArrowDown:1, ArrowRight:1 }
const rotations = [180, 270, 90, 0]
const dialog = ref(null)
const wheel = ref(null)
const waves = ref(null)
const readout = ref(null)
const mounted = ref(false)
const active = ref(0)
const angle = ref(bearings[0])
const station = computed(() => active.value % 3)
const pressed = reactive(new Set())
const releases = new Map()
const option = index => wheel.value.querySelector(`.dial-option[data-slot="${index}"]`)
const signal = () => document.dispatchEvent(new Event('gv-overlay'))
let drag, dragged, closing, lastWheel = -Infinity

async function open() {
  if (dialog.value?.open) return
  mounted.value = true
  drag = null
  dragged = false
  const section = page === 'library' && document.querySelector('[data-tab="fav"].active') ? 'fav' : page
  const index = actions.findIndex(item => item.icon === section)
  active.value = index >= 0 ? index : 1
  angle.value = bearings[active.value]
  await nextTick()
  dialog.value.showModal()
  option(active.value).focus({ preventScroll: true })
  waves.value.start()
  signal()
}

function dismiss() {
  if (closing) return
  closing = motion.play(dialog.value, [{opacity: 1}, {opacity: 0}], { duration: 165, fill: 'forwards' })
  if (closing) closing.finished.then(() => dialog.value?.close(), () => dialog.value?.close())
  else dialog.value.close()
}

function closed() {
  closing?.cancel()
  closing = null
  waves.value.stop()
  resetKeys()
  if (document.activeElement === document.body && !document.querySelector('dialog[open]')) {
    document.querySelector('.menu-toggle')?.focus({ preventScroll: true })
  }
  signal()
}

function choose(item) {
  dialog.value.close()
  item.run?.()
}
function activate(index = active.value) {
  option(index).click()
}
function select(index, focus = false) {
  const target = (index + actions.length) % actions.length
  const move = distance(bearings[active.value], bearings[target])
  angle.value += move
  active.value = target
  if (move) {
    waves.value.pulse()
    motion.play(readout.value, [
      { opacity: 0, transform: `translateY(${Math.sign(move) * 8}px)` },
      { opacity: 1, transform: 'none' },
    ], { duration: 240 })
  }
  if (focus) option(target).focus({ preventScroll: true })
}
function point(event) {
  const slot = event.target.closest('[data-slot]')
  if (slot) select(Number(slot.dataset.slot))
}
function start(event) {
  if (!event.isPrimary || event.button !== 0) return
  drag = { x: event.clientX, y: event.clientY, bounds: wheel.value.getBoundingClientRect() }
  dragged = false
  point(event)
}
function move(event) {
  if (!event.isPrimary) return
  if (!event.buttons) return point(event)
  if (!drag || (!dragged && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 9)) return
  if (!dragged) wheel.value.setPointerCapture(event.pointerId)
  dragged = true
  const { left, top, width } = drag.bounds
  const x = event.clientX - left - width / 2
  const y = event.clientY - top - width / 2
  if (Math.hypot(x, y) < width * .16) return
  // 上下两处声纹窗口按最近方位吸附，避免中轴附近左右跳选。
  const direction = Math.atan2(Math.abs(x) < width * .015 ? 0 : x, -y) / radians
  const gaps = bearings.map(a => Math.abs(distance(a, direction)))
  select(gaps.indexOf(Math.min(...gaps)), true)
}
function guard(event) {
  if (dragged && event.detail) {
    event.preventDefault()
    event.stopPropagation()
  }
}
function touch(event) {
  if (dragged || event.touches.length || event.changedTouches.length !== 1 || !event.cancelable) return
  event.preventDefault()
  activate()
}
function scroll(event) {
  if (event.ctrlKey || Math.abs(event.deltaY) < 5 || performance.now() - lastWheel < 165) return
  lastWheel = performance.now()
  select(active.value + Math.sign(event.deltaY), true)
}
function command(key) {
  if (key === 'Escape') dismiss()
  else if (key === 'Enter') activate()
  else select(active.value + keys[key], true)
}
function press(key) {
  clearTimeout(releases.get(key))
  pressed.add(key)
}
function lift(key) {
  if (!pressed.has(key)) return
  clearTimeout(releases.get(key))
  releases.set(key, setTimeout(() => {
    pressed.delete(key)
    releases.delete(key)
  }, 85))
}
function resetKeys() {
  releases.forEach(clearTimeout)
  releases.clear()
  pressed.clear()
}
function keydown(event) {
  const { key } = event
  if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return
  if (!(key in keys) && key !== 'Escape' && key !== 'Enter') return
  if (key === 'Enter' && !wheel.value.contains(event.target)) return
  press(key)
  event.stopPropagation()
  if (key !== 'Escape') {
    event.preventDefault()
    command(key)
  }
}
function keyClick(key) {
  press(key)
  lift(key)
  command(key)
}
onMounted(() => window.addEventListener('blur', resetKeys))
onBeforeUnmount(() => {
  window.removeEventListener('blur', resetKeys)
  resetKeys()
})
</script>

<template>
  <Teleport to="body">
    <dialog v-if="mounted" id="site-dial" ref="dialog" class="terminal-screen" aria-labelledby="site-dial-title"
            @close="closed" @cancel.prevent="dismiss" @click.stop.self="dismiss" @wheel.passive="scroll"
            @keydown="keydown" @keyup="lift($event.key)">
      <header class="terminal-head">
        <h2 id="site-dial-title"><i><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor"
          d="M1 1h9v9H1zm12 0h9v9h-9zM1 13h9v9H1zm17-2 6 6-6 6-6-6Z"/></svg></i>栏目导航</h2>
        <button type="button" class="terminal-close" aria-label="关闭栏目导航" title="关闭 (Esc)" @click="dismiss">
          <SiteIcon name="close" />
        </button>
      </header>
      <div ref="wheel" class="dial-wheel" :style="{ '--angle': angle + 'deg' }"
           @focusin="point" @pointerdown="start" @pointermove="move" @pointerup="drag = null"
           @pointercancel="drag = null; dragged = true" @dragstart.prevent @click.capture="guard">
        <DialWaves ref="waves" />
        <DialPlate :active="active" @activate="activate" />
        <button type="button" class="dial-map" title="进入当前栏目" :data-station="station" @click="activate()" @touchend="touch">
          <span class="dial-station" aria-hidden="true">{{ number(station) }} / {{ stations[station] }}</span>
          <span class="dial-beacon" aria-hidden="true"></span>
          <svg class="dial-terrain" viewBox="0 0 600 600" aria-hidden="true">
            <g fill="none">
              <path :d="rail" stroke="#0a0c10" stroke-width="10"/>
              <path :d="rail" stroke="var(--accent)" stroke-width="5"/>
              <path :d="rail" stroke="#171a1f" stroke-width="1.5" stroke-dasharray="2 1"/>
              <path class="dial-train" :d="rail" stroke="#fff" stroke-width="4" pathLength="100" stroke-dasharray="6 94"/>
            </g>
            <g v-for="([x,y],i) in markers" :key="i" class="dial-marker" :class="{pointed:i===station}" :transform="'translate('+x+' '+y+')'">
              <path d="M0-12 12 0 0 12-12 0Z" fill="currentColor" stroke="#101418" stroke-width="4"/>
              <rect x="-16" y="16" width="32" height="22" fill="#0b1016" opacity=".88"/>
              <text y="33" fill="currentColor" text-anchor="middle">{{ number(i) }}</text>
            </g>
          </svg>
          <span ref="readout" class="dial-readout" aria-live="polite" aria-atomic="true">{{ actions[active].label }}<small aria-hidden="true">{{ actions[active].code }}</small></span>
        </button>
        <component :is="item.href ? 'a' : 'button'" v-for="(item,i) in actions" :key="item.icon"
                   :href="item.href" :type="item.href ? undefined : 'button'" class="dial-option"
                   :class="{pointed:i===active}" :style="labels[i]" :data-slot="i" @click="choose(item)">
          <svg viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path :d="glyphs[item.icon]"/></svg>
          <span>{{ item.label }}</span><small aria-hidden="true">{{ number(i) }} / {{ item.code }}</small>
        </component>
      </div>
      <div class="dial-caption" aria-hidden="true">
        <b>GameVault</b><small>PERSONAL GAME ARCHIVE</small>
      </div>
      <div class="dial-guide">
        <svg viewBox="0 0 26 20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M7 5C-3 8 1 15 13 15h4m2-10c9 3 6 8 1 9M3 2l5 2-2 5m8 2 4 4-4 4"/>
        </svg>
        拖动转盘切换 <i></i> 点击中心进入
      </div>
      <div class="dial-keys" role="group" aria-label="导航快捷键">
        <div>
          <button v-for="(step,key,i) in keys" :key="key" type="button" class="dial-key" :class="{pressed:pressed.has(key)}"
                  :data-key="key" :aria-label="step === 1 ? '下一项' : '上一项'" :aria-keyshortcuts="key" @click="keyClick(key)">
            <kbd><svg viewBox="0 0 16 16" aria-hidden="true" :style="{ transform: 'rotate(' + rotations[i] + 'deg)' }">
              <path d="M1 7h9L6.5 3.5 8 2l6 6-6 6-1.5-1.5L10 9H1Z" fill="currentColor"/>
            </svg></kbd>
          </button>
          <span>选择</span>
        </div>
        <div v-for="key in ['Enter','Escape']" :key="key">
          <button type="button" class="dial-key" :class="{pressed:pressed.has(key)}" :data-key="key"
                  :aria-keyshortcuts="key" @click="keyClick(key)"><kbd>{{ key === 'Enter' ? key : 'Esc' }}</kbd></button>
          <span>{{ key === 'Enter' ? '确认' : '返回' }}</span>
        </div>
      </div>
    </dialog>
  </Teleport>
</template>
