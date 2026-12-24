<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import { favorites, motion, toggleFavorite } from '../../store.js'
import { formatPlaytime } from '../../services/playtime.js'
import SiteIcon from '../SiteIcon.vue'

const props = defineProps({
  game: { type: Object, required: true },
  index: { type: Number, required: true },
  heat: Boolean,
})
const owned = computed(() => props.game.personal)
const playtime = computed(() => {
  const personal = owned.value
  if (!personal) return ''
  return formatPlaytime(personal.playtimeMinutes ?? Math.round(personal.hours * 60))
})
const change = computed(() => owned.value?.steamChange)
const loaded = ref(false)
const failed = ref(false)
const card = ref(null)
let frame

// 仅移动封面层，让标题、数字和点击区域始终保持稳定。
function follow(event) {
  if (motion.reduce || event.pointerType !== 'mouse' || frame) return
  frame = requestAnimationFrame(() => {
    frame = null
    const node = card.value
    if (!node || motion.reduce) return
    const box = node.getBoundingClientRect()
    const x = (event.clientX - box.left) / box.width
    const y = (event.clientY - box.top) / box.height
    node.style.setProperty('--shift-x', (0.5 - x) * 5 + '%')
    node.style.setProperty('--shift-y', (0.5 - y) * 6 + '%')
    node.style.setProperty('--light-x', x * 100 + '%')
  })
}

function leave() {
  cancelAnimationFrame(frame)
  frame = null
}
onBeforeUnmount(leave)
</script>

<template>
  <article ref="card" class="index-card" :data-game="game.id" :style="{ '--delay': (index % 6) * 32 + 'ms' }"
           @pointermove="follow" @pointerleave="leave" @pointercancel="leave">
    <a class="index-main" :href="game.detail || game.store" :target="game.detail ? undefined : '_blank'"
       rel="noopener" :aria-label="game.title + (game.detail ? '，查看详情' : '，在 Steam 商店打开')">
      <div class="index-cover">
        <div v-if="!loaded" class="cover-fallback" :class="{ loading: !failed }" aria-hidden="true">
          <span>{{ game.name }}</span>
        </div>
        <img v-if="!failed" :class="{ loaded }" :src="game.cover" alt="" :loading="index < 4 ? 'eager' : 'lazy'"
             :fetchpriority="index < 4 ? 'high' : 'auto'" decoding="async" @load="loaded = true" @error="failed = true">
        <div class="index-scan" aria-hidden="true"></div>
        <span v-if="owned" class="index-owned">
          <SiteIcon name="check" />{{ change?.added ? '新入库' : '已拥有' }} · {{ playtime }}
        </span>
        <span class="index-action" aria-hidden="true">{{ game.detail ? '查看详情' : '前往商店' }}<SiteIcon name="arrow" /></span>
      </div>
      <div class="index-info">
        <h2 :title="game.title">{{ game.title }}</h2>
        <div v-if="heat" class="index-heat">
          <div :class="{ off: game.currentPlayers == null }">
            <span><SiteIcon name="pulse" />当前在线</span>
            <b>{{ game.currentPlayers == null ? '未上榜' : game.currentPlayers.toLocaleString('zh-CN') }}</b>
          </div>
          <div :class="{ off: game.topSellerRank == null }">
            <span><SiteIcon name="medal" />热销榜</span>
            <b>{{ game.topSellerRank == null ? '未上榜' : '#' + game.topSellerRank }}</b>
          </div>
        </div>
        <div v-else class="index-no-heat">榜单暂不可用</div>
      </div>
    </a>
    <div class="index-foot">
      <span class="index-id" :aria-label="'AppID ' + game.appId"><span>APP /</span>{{ game.appId }}</span>
      <a class="index-store" :href="game.store" :tabindex="game.detail ? undefined : -1" target="_blank" rel="noopener"
         :aria-label="'在 Steam 打开 ' + game.name">Steam <SiteIcon name="arrow" /></a>
    </div>
    <span v-if="change?.minutes" class="index-gain">+{{ formatPlaytime(change.minutes) }}</span>
    <button v-if="owned" class="index-favorite" :aria-pressed="favorites.includes(owned.id)"
            :aria-label="'收藏 ' + game.title" @click="toggleFavorite(owned.id)">
      <SiteIcon name="featured" />
    </button>
  </article>
</template>
