<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import { games, favorites, toggleFavorite, links, motion } from '../../store.js'
import { navigateChapter, pad, remember, usePlayback } from '../../composables/homeMotion.js'

const edition = ref(null)
const discSet = ref(null)
const disc = ref(null)
const sleeve = ref(null)
const copy = ref(null)
usePlayback(edition)

// 优先使用编辑精选，远程游戏库没有这些作品时按原顺序补齐。
const curated = ['titanfall2', 'forza-motorsport', 'no-mans-sky', 'stardew-valley', 'tlou1']
const picks = curated.map(id => games.find(game => game.id === id)).filter(Boolean)
for (const item of games) {
  if (picks.length >= curated.length) break
  if (!picks.includes(item)) picks.push(item)
}
const initial = history.state?.feature || new URLSearchParams(location.search).get('featured')
const current = ref(Math.max(0, picks.findIndex(item => item.id === initial)))
const game = computed(() => picks[current.value])
const liked = computed(() => favorites.value.includes(game.value.id))
const serial = computed(() => pad(games.indexOf(game.value) + 1))
const title = computed(() => game.value.en || game.value.title)
const printSize = computed(() => Math.min(13.5, 147 / title.value.length) + 'cqw')
const ring = computed(() => ('GAMEVAULT   /   ' + title.value.toUpperCase() + '   /   GV–' + serial.value + '   +   ').repeat(3))

function toggleLike(event) {
  const before = liked.value
  toggleFavorite(game.value.id)
  if (before !== liked.value) motion.favorite(event.currentTarget, liked.value)
}

let flips = []
function changeGame(delta) {
  if (!delta || picks.length < 2) return
  current.value = (current.value + delta + picks.length) % picks.length
  remember({ feature: game.value.id })
  const direction = Math.sign(delta)
  flips.forEach(animation => animation?.cancel())
  flips = [
    motion.play(copy.value, [
      { opacity: .14, transform: `translateY(${direction * 20}px)` },
      { opacity: 1, transform: 'none' },
    ], { duration: 460 }),
    motion.play(sleeve.value, [
      { opacity: .2, transform: `translateX(${direction * 15}%) rotate(${direction * 9}deg)` },
      { opacity: 1, transform: 'none' },
    ], { duration: 590 }),
    motion.play(disc.value, [
      { transform: `translateX(-43%) rotate(${-direction * 115}deg)` },
      { transform: 'none' },
    ], { duration: 780 }),
  ]
}

// 只处理明确的横向拖动。纵向滑动与双指缩放交给浏览器。
let drag
let swiped = false
let frame
let rebound

function startDrag(event) {
  if (!event.isPrimary || event.button !== 0) return
  drag = { x: event.clientX, y: event.clientY }
  swiped = false
  event.currentTarget.setPointerCapture(event.pointerId)
}

function move(event) {
  if (!drag || !event.isPrimary || motion.reduce) return
  drag.dx = event.clientX - drag.x
  if (frame) return
  frame = requestAnimationFrame(() => {
    frame = 0
    const offset = Math.max(-65, Math.min(65, drag.dx * .48))
    discSet.value.style.translate = offset + 'px 0'
    discSet.value.style.rotate = offset * .1 + 'deg'
  })
}

function drop(event) {
  if (!drag || !event.isPrimary) return
  cancelAnimationFrame(frame)
  frame = 0
  const dx = event.clientX - drag.x
  const dy = event.clientY - drag.y
  drag = null
  swiped = event.type !== 'pointerup' || Math.hypot(dx, dy) > 10
  const { translate, rotate } = discSet.value.style
  discSet.value.style.translate = ''
  discSet.value.style.rotate = ''
  rebound?.cancel()
  if (translate) rebound = motion.play(discSet.value, [{ translate, rotate }, { translate: '0px 0', rotate: '0deg' }])
  if (event.type === 'pointerup' && Math.abs(dx) > Math.max(32, Math.abs(dy) * 1.35)) changeGame(dx > 0 ? -1 : 1)
}

function clickEdition(event) {
  if (!swiped || !event.detail) changeGame(1)
}

onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  rebound?.cancel()
  flips.forEach(animation => animation?.cancel())
})
</script>

<template>
  <section class="chapter featured" id="featured" aria-labelledby="featured-title" aria-roledescription="轮播"
      @keydown="navigateChapter($event, '.feature-tabs button', changeGame)">
    <div class="chapter-layout frame">
      <div class="chapter-head">
        <h2 id="featured-title">
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m11 1 2.4 8.6L22 12l-8.6 2.4L11 23l-2.4-8.6L0 12l8.6-2.4ZM20 1l.85 3.15L24 5l-3.15.85L20 9l-.85-3.15L16 5l3.15-.85Z"/></svg>
          精选评测
        </h2>
        <a class="chapter-link" :href="links.catalog">所有游戏库 <span aria-hidden="true">↗</span></a>
      </div>

      <div v-if="game" class="feature-show">
        <div class="feature-info">
          <div ref="copy" class="feature-copy" aria-live="polite" aria-atomic="true">
            <div class="feature-en" lang="en">{{ game.en }}</div>
            <h3>{{ game.title }}</h3>
            <div class="feature-meta">
              <strong><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 1 3.2 6.9L23 9l-5.6 5.4 1.4 7.6-6.8-3.6L5.2 22l1.4-7.6L1 9l7.8-1.1Z"/></svg><span>{{ game.rating == null ? '—' : game.rating.toFixed(1) }}</span></strong>
              <span class="feature-hours">{{ game.hours }} 小时</span>
              <span class="feature-genres">{{ game.genres.join(' · ') }}</span>
            </div>
            <p>{{ game.desc }}</p>
          </div>
          <div class="chapter-actions">
            <a class="chapter-cta read-feature" :href="links.review(game.id) + '&from=featured'">阅读评测 <span aria-hidden="true">↗</span></a>
            <button type="button" class="feature-fav" :aria-pressed="liked" @click="toggleLike">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M12 21 3.8 12.9C-1 7.5 5.4 1 10.9 5.6L12 6.7l1.1-1.1C18.6 1 25 7.5 20.2 12.9Z"/></svg>
              <span>{{ liked ? '已喜欢' : '加入喜欢' }}</span>
            </button>
          </div>
        </div>

        <div ref="edition" class="edition">
          <button type="button" class="change-edition" :disabled="picks.length < 2"
              title="点击换一款，或左右拖动" aria-label="切换到下一款精选游戏"
              @pointerdown="startDrag" @pointermove="move" @pointerup="drop" @pointercancel="drop"
              @click="clickEdition"></button>
          <span ref="discSet" class="disc-set" aria-hidden="true">
            <span ref="disc" class="disc">
              <svg viewBox="0 0 400 400" fill="none">
                <defs><path id="disc-ring" d="M200 200m-181 0a181 181 0 1 1 362 0a181 181 0 1 1 -362 0"/></defs>
                <circle cx="200" cy="200" r="189" stroke="#181a1d" stroke-width="5" stroke-dasharray=".75 4.2"/>
                <circle cx="200" cy="200" r="157" stroke="#17191c" stroke-dasharray="220 95 14 5 5 5 2 213"/>
                <circle cx="200" cy="200" r="149" stroke="var(--accent)" stroke-width="4" stroke-dasharray="115 167 18 2 5 2 5 300"/>
                <text fill="#111518" letter-spacing="3" font-size="12" font-weight="800" dy="16"><textPath href="#disc-ring">{{ ring }}</textPath></text>
              </svg>
            </span>
            <span ref="sleeve" class="sleeve">
              <span class="sleeve-label"><i></i> GameVault <b>NO. {{ serial }}</b></span>
              <img class="sleeve-cover" :src="game.cover" decoding="async" loading="lazy" alt="" draggable="false">
              <span class="sleeve-headline" :style="{ fontSize: printSize }">{{ title }}</span>
              <span class="sleeve-base"><i></i><b>{{ game.platforms.join('  /  ') }}</b><em></em></span>
            </span>
          </span>
        </div>
      </div>

      <p v-else role="status">暂无精选评测</p>

      <div class="chapter-foot">
        <div v-if="picks.length > 1" class="feature-picker" role="group" aria-label="切换精选评测">
          <button type="button" data-shift="-1" @click="changeGame(-1)" aria-label="上一款精选游戏">←</button>
          <span class="feature-index"><b>{{ pad(current + 1) }}</b> / {{ pad(picks.length) }}</span>
          <button type="button" data-shift="1" @click="changeGame(1)" aria-label="下一款精选游戏">→</button>
        </div>
        <div v-if="picks.length > 1" class="feature-tabs" role="group" aria-label="精选游戏">
          <button v-for="(pick, index) in picks" :key="pick.id" type="button" :aria-pressed="current === index"
              :aria-label="pick.title" :title="pick.title" @click="changeGame(index - current)">
            <img alt="" :src="pick.cover" loading="lazy">
          </button>
        </div>
        <a class="chapter-link" href="#journey">游玩足迹 <span aria-hidden="true">↓</span></a>
      </div>
    </div>
  </section>
</template>
