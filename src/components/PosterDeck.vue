<script setup>
import { computed, nextTick, onBeforeUnmount, ref, shallowRef } from 'vue'
import { games, links, motion, root } from '../store.js'
import SiteIcon from './SiteIcon.vue'

defineExpose({ draw, random })
const dialog = ref(null)
const fan = ref(null)
const copy = ref(null)
const reroll = ref(null)
const read = ref(null)
const deck = shallowRef([])
const position = ref(0)
const preview = ref(false)
const locate = shallowRef(null)
const title = computed(() => preview.value ? '海报预览' : '随机推荐')
const current = computed(() => deck.value[position.value])
const longTitle = computed(() => current.value.title.replace(/[^\x00-\xff]/g, 'aa').length > 12)
const sheets = computed(() => {
  const count = deck.value.length
  return Array.from({ length: Math.min(count, 4) }, (_, depth) => deck.value[(position.value + depth) % count])
})
const number = n => String(n).padStart(2, '0')
const code = game => number(games.indexOf(game) + 1)
const signal = () => document.dispatchEvent(new Event('gv-overlay'))
const slide = 'translate(-62%, -9%) rotate(-24deg)'
let closing, copyAnimation, drag, snap, swiped, dragFrame, direction

async function draw(catalog, find, startId) {
  if (!catalog.length || dialog.value?.open) return
  const pack = catalog.slice()
  if (!startId) {
    for (let i = pack.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[pack[i], pack[j]] = [pack[j], pack[i]]
    }
  }
  direction = 0
  position.value = Math.max(0, pack.findIndex(game => game.id === startId))
  preview.value = Boolean(startId)
  locate.value = find
  deck.value = pack
  await nextTick()
  dialog.value.showModal()
  const button = pack.length > 1 ? reroll.value : read.value
  button.focus({ preventScroll: true })
  signal()
}

function random() {
  draw(games, id => { location.href = root + 'pages/library.html?pick=' + encodeURIComponent(id) })
}

function dismiss() {
  if (closing) return
  closing = motion.play(dialog.value, [
    { opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(12px)' },
  ], { duration: 175, easing: 'ease-in', fill: 'forwards' })
  const finish = () => {
    dialog.value?.close()
    closing?.cancel()
    closing = null
  }
  if (closing) closing.finished.then(finish, finish)
  else finish()
}

function closed() {
  cancelAnimationFrame(dragFrame)
  drag = null
  swiped = false
  deck.value = []
  signal()
  if (document.activeElement === document.body || dialog.value?.contains(document.activeElement)) {
    document.querySelector('.menu-toggle')?.focus({ preventScroll: true })
  }
}

function findCard() {
  dialog.value.close()
  locate.value(current.value.id)
}

async function advance(step) {
  if (drag || deck.value.length < 2) return
  direction = step
  position.value = (position.value + step + deck.value.length) % deck.value.length
  await nextTick()
  copyAnimation?.cancel()
  copyAnimation = motion.play(copy.value, [
    { opacity: .25, transform: 'translateY(13px)' }, { opacity: 1, transform: 'none' }
  ], { duration: 400 })
  if (!preview.value) motion.play(reroll.value?.querySelector('svg'), [
    { transform: 'rotate(0)' }, { transform: 'rotate(' + step * 180 + 'deg)' }
  ])
}

function leave(sheet, done) {
  const from = getComputedStyle(sheet).transform
  sheet.classList.add('discarded')
  const animation = direction > 0 && motion.play(sheet, [
    { transform: from, opacity: 1 }, { transform: slide, opacity: 0 }
  ], { duration: 360 })
  if (animation) animation.finished.then(done, done)
  else done()
}

function enter(sheet) {
  if (direction < 0) motion.play(sheet, [{ transform: slide, opacity: 0 }, { opacity: 1 }], { duration: 420 })
}

function start(event) {
  if (!event.isPrimary || event.button !== 0 || deck.value.length === 1) return
  swiped = false
  snap?.cancel()
  const sheet = fan.value.querySelector('.poster[data-depth="0"]:not(.discarded)')
  drag = { x: event.clientX, y: event.clientY, width: fan.value.clientWidth, sheet }
  fan.value.setPointerCapture(event.pointerId)
}

function move(event) {
  if (!drag || !event.isPrimary || motion.reduce) return
  drag.offset = event.clientX - drag.x
  if (dragFrame) return
  dragFrame = requestAnimationFrame(() => {
    dragFrame = 0
    if (!drag) return
    const shift = Math.max(-.46, Math.min(.46, drag.offset * .68 / drag.width))
    drag.sheet.style.translate = shift * 100 + '% 0'
    drag.sheet.style.rotate = shift * 23 + 'deg'
  })
}

function release(event) {
  if (!drag || !event.isPrimary) return
  cancelAnimationFrame(dragFrame)
  dragFrame = 0
  const { sheet, x, y } = drag
  const dx = event.clientX - x
  const dy = event.clientY - y
  drag = null
  swiped = event.type !== 'pointerup' || Math.hypot(dx, dy) > 12
  const flip = event.type === 'pointerup' && Math.abs(dx) > Math.max(28, Math.abs(dy) * 1.25)
  if (sheet.style.translate) {
    const { translate, rotate } = sheet.style
    sheet.style.translate = ''
    sheet.style.rotate = ''
    snap = motion.play(sheet, [{ translate, rotate }, { translate: '0% 0', rotate: '0deg' }], { duration: 300 })
  }
  if (flip) advance(dx > 0 ? -1 : 1)
}

onBeforeUnmount(() => {
  cancelAnimationFrame(dragFrame)
  closing?.cancel()
  copyAnimation?.cancel()
  snap?.cancel()
})
</script>

<template>
  <Teleport to="body">
    <dialog v-if="current" id="game-draw" ref="dialog" class="terminal-screen" aria-labelledby="game-draw-title"
            @close="closed" @cancel.prevent="dismiss" @click.self="dismiss"
            @keydown.left.prevent="advance(-1)" @keydown.right.prevent="advance(1)">
      <header class="terminal-head">
        <h2 id="game-draw-title"><i><SiteIcon :name="preview ? 'library' : 'lucky'"/></i>{{ title }}</h2>
        <button type="button" class="terminal-close" :aria-label="'关闭' + title" title="关闭 (Esc)" @click="dismiss">
          <SiteIcon name="close"/>
        </button>
      </header>
      <div class="draw-layout">
        <div class="draw-info">
          <div class="draw-copy" ref="copy" aria-live="polite" aria-atomic="true">
            <div class="draw-kicker" lang="en">{{ current.en }}</div>
            <h3 :class="{ long: longTitle }">{{ current.title }}</h3>
            <div class="draw-data">
            <strong>★ {{ current.rating == null ? '—' : Number(current.rating).toFixed(1) }}</strong><span>{{ current.hours }} 小时</span>
              <span>{{ current.genres.slice(0, 3).join(' · ') }}</span>
            </div>
            <p>{{ current.desc }}</p>
          </div>
          <div class="draw-actions">
            <a class="draw-read" ref="read" :href="links.review(current.id)">查看评测 <span aria-hidden="true">↗</span></a>
            <button type="button" class="draw-reroll" ref="reroll" :hidden="deck.length === 1" @click="advance(1)">
              <SiteIcon v-if="!preview" name="lucky"/>{{ preview ? '下一款 →' : '再抽一款' }}
            </button>
          </div>
        </div>
        <div class="draw-gallery">
          <div class="draw-scale" aria-hidden="true"></div>
          <div class="draw-fan" ref="fan" @pointerdown="start" @pointermove="move" @pointerup="release"
               @pointercancel="release" @click="(!swiped || !$event.detail) && advance(1)">
            <button type="button" class="flip-sheet" :disabled="deck.length === 1" aria-label="翻到下一张海报"></button>
            <TransitionGroup :css="false" @leave="leave" @enter="enter">
              <span v-for="(game, depth) in sheets" :key="game.id" class="poster" aria-hidden="true" :data-depth="depth">
                <span class="poster-top"><b>GV &nbsp;/&nbsp; GAME ARCHIVE</b><span>NO. {{ code(game) }}</span></span>
                <span class="poster-label"><strong>{{ game.title }}</strong><i>+</i></span>
                <span class="poster-image"><img :src="game.cover" alt=""></span>
                <span class="poster-code">{{ code(game) }}<i></i></span>
                <span class="poster-caption" :style="{ fontSize: Math.max(5.4, Math.min(19, 138 / game.en.length)) + 'cqw' }">{{ game.en }}</span>
                <span class="poster-bottom"><i></i><span>GAMEVAULT<br>COLLECTION</span><b></b></span>
              </span>
            </TransitionGroup>
          </div>
        </div>
      </div>
      <div class="draw-rail">
        <span class="draw-index"><b>{{ number(position + 1) }}</b> / {{ number(deck.length) }}</span>
        <span class="draw-track" aria-hidden="true"><i :style="{ transform: 'scaleX(' + (position + 1) / deck.length + ')' }"></i></span>
        <button v-if="locate" class="draw-find" type="button" @click="findCard"><SiteIcon name="library"/>定位卡片</button>
        <button v-for="step in [-1, 1]" :key="step" class="draw-arrow" :data-dir="step" type="button"
                :aria-label="step === 1 ? '下一张海报' : '上一张海报'" :hidden="deck.length === 1"
                @click="advance(step)">{{ step === 1 ? '→' : '←' }}</button>
      </div>
    </dialog>
  </Teleport>
</template>
