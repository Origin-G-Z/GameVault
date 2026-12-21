<script setup>
import { computed, nextTick, ref } from 'vue'
import { assetRoot, games, favorites, links, motion } from '../../store.js'
import { formatPlaytime } from '../../services/playtime.js'
import { navigateChapter, pad, remember, usePlayback } from '../../composables/homeMotion.js'

const relief = ref(null)
const number = ref(null)
const detail = ref(null)
usePlayback(relief)

const platforms = new Set(games.flatMap(game => game.platforms))
const genres = new Set(games.flatMap(game => game.genres))
const total = list => list.reduce((sum, game) => sum + Number(game.hours), 0)
const hours = total(games)
const twoWeeksMinutes = games.reduce((sum, game) => sum + (Number(game.twoWeeksMinutes) || 0), 0)
const twoWeeksCount = games.filter(game => (Number(game.twoWeeksMinutes) || 0) > 0).length
const format = value => value.toLocaleString('zh-CN')

const stops = computed(() => {
  const saved = new Set(favorites.value)
  const liked = games.filter(game => saved.has(game.id))
  return [
    {
      name: '收录游戏', x: 22, y: 52, distance: 20,
      heading: '收录游戏', value: games.length, unit: '款',
      detail: platforms.size + ' 个平台  /  ' + genres.size + ' 个类型',
      action: '探索游戏库', href: links.libraries,
    },
    {
      name: '游玩时长', x: 53, y: 56, distance: 49.2,
      heading: '累计游玩', value: hours, unit: '小时',
      detail: Math.floor(hours / 24) + ' 天 ' + format(hours % 24) + ' 小时  /  ' + games.length + ' 款游戏  /  近两周 ' +
        formatPlaytime(twoWeeksMinutes) + '（' + twoWeeksCount + ' 款）',
      action: '查看数据看板', href: links.stats,
    },
    {
      name: '我喜欢的', x: 79, y: 39.5, distance: 76.9,
      heading: '我喜欢的', value: liked.length, unit: '款',
      detail: '累计游玩 ' + format(total(liked)) + ' 小时',
      action: '查看收藏', href: links.library + '?tab=fav',
    },
  ]
})

const index = ref(stops.value[history.state?.stop] ? history.state.stop : 1)
const selected = computed(() => stops.value[index.value])

async function changeStop(step) {
  if (!step) return
  const count = stops.value.length
  index.value = (index.value + step + count) % count
  remember({ stop: index.value })
  await nextTick()
  if (!number.value) return
  motion.roll(number.value)
  motion.play(detail.value, [{ opacity: 0, transform: 'translateX(-16px)' }, { opacity: 1, transform: 'none' }])
}
</script>

<template>
  <section class="chapter journey" id="journey" aria-labelledby="journey-title"
      :style="{ '--arrival': selected.distance + '%' }" @keydown="navigateChapter($event, '.map-stop', changeStop)">
    <div class="chapter-layout frame">
      <div class="chapter-head">
        <h2 id="journey-title">
          <svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.1" fill="none" aria-hidden="true"><path d="m2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3ZM9 3v15m6-12v15"/></svg>
          游玩足迹
        </h2>
        <a class="chapter-link" :href="links.stats">数据看板 <span aria-hidden="true">↗</span></a>
      </div>
      <div class="atlas">
        <div class="journey-info">
          <div class="journey-data" aria-live="polite" aria-atomic="true">
            <h3>{{ selected.heading }}</h3>
            <p class="journey-counter">
              <b class="stat-num" ref="number" :key="index">{{ format(selected.value) }}</b>
              <span>{{ selected.unit }}</span>
            </p>
            <p class="journey-detail" ref="detail">{{ selected.detail }}</p>
          </div>
          <div class="chapter-actions">
            <a class="chapter-cta journey-open" :href="selected.href"><span>{{ selected.action }}</span> <span aria-hidden="true">↗</span></a>
            <button type="button" class="journey-next" @click="changeStop(1)" title="下一站" aria-label="下一站">→</button>
          </div>
        </div>

        <div ref="relief" class="relief" role="group" aria-label="选择足迹站点">
          <img :src="assetRoot + 'image/relief.webp'" alt="" width="1254" height="1254" loading="lazy" decoding="async">
          <svg class="track" viewBox="0 0 660 660" fill="none" aria-hidden="true">
            <defs>
              <g id="map-carriage" stroke-linejoin="round">
                <rect x="-9.7" y="-3.6" width="19.4" height="9.5" rx="1.8" fill="#121619" fill-opacity=".52"/>
                <rect x="-9.1" y="-4.25" width="18.2" height="8.5" rx="2.1" fill="#262b31" stroke="#101214" stroke-width=".7"/>
                <rect x="-8.4" y="-3.6" width="16.8" height="7.2" rx="1.7" fill="var(--accent)"/>
                <rect x="-7" y="-2.1" width="14" height="4.2" rx=".8" fill="white" stroke="#2b3034" stroke-width="1"/>
                <path d="M-5-1.6v3.2M-3-1.6v3.2M4-1.6v3.2" stroke="#65707a"/>
              </g>
              <path id="ridge-path" pathLength="1" d="M12 392C51 390 57 437 97 403S127 390 151 369Q181 357 201 381C228 406 249 396 268 390Q285 384 318 388L357 380Q411 378 427 384C468 388 467 349 471 339C477 315 496 318 516 317C554 317 554 308 569 296C602 267 631 287 682 269"/>
            </defs>
            <use href="#ridge-path" stroke="#14181d" stroke-width="7"/>
            <use href="#ridge-path" stroke="white" stroke-width="5.6" stroke-dasharray=".001 .006"/>
            <use href="#ridge-path" stroke="#14181d" stroke-width="3.9"/>
            <use href="#ridge-path" class="track-live" stroke="var(--accent)" stroke-width="2.2"/>
            <use class="map-car" href="#map-carriage" style="--car: -2.65%"/>
            <use class="map-car" href="#map-carriage" style="--car: 0%"/>
            <use class="map-car" href="#map-carriage" style="--car: 2.65%"/>
          </svg>
          <button v-for="(stop, i) in stops" :key="stop.name" type="button" class="map-stop"
              :style="{ '--x': stop.x + '%', '--y': stop.y + '%' }" :data-stop="i" :data-distance="stop.distance"
              :aria-pressed="index === i" @click="changeStop(i - index)">
            <b>{{ pad(i + 1) }}</b>{{ stop.name }}
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
