<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import {
  assetRoot, games, catalogGames, favorites, toggleFavorite, recordVisit, links, loadReview, motion, onlineMode, syncingSteam,
} from '../store.js'
import { formatPlaytime } from '../services/playtime.js'
import ReviewBody from '../components/review/ReviewBody.vue'
import ReviewContents from '../components/review/ReviewContents.vue'
import GameRating from '../components/review/GameRating.vue'
import GameComments from '../components/review/GameComments.vue'
import SiteIcon from '../components/SiteIcon.vue'
import { prepareBlocks, ReviewText } from '../components/review/content.js'

const params = new URLSearchParams(location.search)
const id = params.get('id')
const ownedIndex = games.findIndex(game => game.id === id)
const inLibrary = ownedIndex >= 0
const catalogIndex = inLibrary ? -1 : catalogGames.findIndex(game => game.id === id)
const game = inLibrary ? games[ownedIndex] : catalogGames[catalogIndex]
const sequence = inLibrary ? games : catalogGames
const sequenceIndex = inLibrary ? ownedIndex : catalogIndex
const catalogOnly = Boolean(game) && !inLibrary
const fromFeature = params.get('from') === 'featured'
const fromCatalog = params.get('from') === 'catalog'
const catalogContext = fromCatalog || catalogOnly
const catalogQuery = new URLSearchParams(params.get('catalogQuery') || '').toString()
const catalogSuffix = catalogQuery ? '&catalogQuery=' + encodeURIComponent(catalogQuery) : ''
const back = fromFeature
  ? '../index.html?featured=' + encodeURIComponent(id) + '#featured'
  : catalogContext ? links.catalog + (catalogQuery ? '?' + catalogQuery : '') : links.library
const backLabel = fromFeature ? '返回精选评测' : catalogContext ? '返回所有游戏库' : '返回游戏库'
const detailHref = gameId => links.review(gameId) + (catalogContext ? '&from=catalog' + catalogSuffix : '')
const liked = computed(() => favorites.value.includes(id))
const neighbors = [
  { game: sequence[sequenceIndex - 1], direction: 'prev', label: '← 上一款' },
  { game: sequence[sequenceIndex + 1], direction: 'next', label: '下一款 →' }
]
const relatedPool = inLibrary ? games : catalogGames
const related = game ? relatedPool
  .filter(other => other.id !== id && other.genres?.some(genre => game.genres?.includes(genre)))
  .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1))
  .slice(0, 3) : []

const main = ref(null)
const review = shallowRef(null)
const loading = ref(Boolean(game))
const ratingSummary = ref({
  rating: game?.rating ?? null,
  ratingCount: game?.ratingCount ?? 0,
  myRating: game?.myRating ?? null,
})
const chapters = computed(() => review.value?.blocks.filter(block => block.type === 'h2') ?? [])
const pending = computed(() => review.value?.pending === true)
const showTop = ref(false)
const commentCount = ref(null)
const progress = ref(0)
let frame
let observer
let animated = []

function like(event) {
  const before = liked.value
  toggleFavorite(id)
  if (before !== liked.value) motion.favorite(event.currentTarget, liked.value)
}

function updateMeta() {
  const title = (review.value.title || game.title) + ' · GameVault'
  const description = review.value.tagline || game.desc || ''
  const image = game.cover || assetRoot + 'image/hero-bg.jpg'
  document.title = title
  for (const [selector, value] of [
    ['meta[name="description"],meta[property="og:description"],meta[name="twitter:description"]', description],
    ['meta[property="og:title"],meta[name="twitter:title"]', title],
    ['meta[property="og:image"],meta[name="twitter:image"]', image]
  ]) {
    document.querySelectorAll(selector).forEach(tag => { tag.content = value })
  }
}

function applyRating(result) {
  ratingSummary.value = {
    rating: result?.rating ?? null,
    ratingCount: Number(result?.ratingCount) || 0,
    myRating: result?.myRating ?? null,
  }
}

function trackProgress() {
  if (frame !== undefined) return
  frame = requestAnimationFrame(() => {
    frame = undefined
    const distance = document.documentElement.scrollHeight - innerHeight
    progress.value = distance > 0 ? Math.min(1, Math.max(0, scrollY / distance)) : 0
    showTop.value = scrollY > 400
  })
}

function scrollToTop() {
  window.scrollTo({ top: 0 })
}

function restoreAnchor() {
  if (!location.hash) {
    window.scrollTo({ top: 0, behavior: 'instant' })
    return
  }
  // 远程正文到达时浏览器可能已完成初始锚点跳转。
  let anchor
  try { anchor = decodeURIComponent(location.hash.slice(1)) }
  catch { return }
  document.getElementById(anchor)?.scrollIntoView({ behavior: 'instant' })
}

async function fetchReview() {
  if (!game) return
  loading.value = true
  try {
    const data = await loadReview(id)
    if (!data || !Array.isArray(data.blocks) || (data.id && data.id !== id)) return
    const blocks = prepareBlocks(data.blocks, assetRoot)
    if (!blocks.length) return
    review.value = { ...data, tags: Array.isArray(data.tags) ? data.tags : [], blocks }
  } catch {
    review.value = null
    return
  } finally {
    loading.value = false
  }

  await nextTick()
  if (!main.value) return
  updateMeta()
  animated = main.value.querySelectorAll(
    '.game-body h2, .game-body blockquote, .callout, .link-cards, .article-image, .dv-link:not(.is-empty), .related-card'
  )
  motion.watch(animated)
  restoreAnchor()
  trackProgress()
  if (inLibrary) recordVisit(id)
}

onMounted(() => {
  window.addEventListener('scroll', trackProgress, { passive: true })
  window.addEventListener('resize', trackProgress)
  if ('ResizeObserver' in window) {
    observer = new ResizeObserver(trackProgress)
    observer.observe(document.body)
  }
  fetchReview()
})

onBeforeUnmount(() => {
  observer?.disconnect()
  if (frame !== undefined) cancelAnimationFrame(frame)
  window.removeEventListener('scroll', trackProgress)
  window.removeEventListener('resize', trackProgress)
  animated.forEach(element => motion.forget(element))
})
</script>

<template>
  <div class="reading-progress" aria-hidden="true">
    <div id="reading-progress-bar" class="reading-progress-bar" :style="{ transform: 'scaleX(' + progress.toFixed(5) + ')' }"></div>
  </div>

  <main id="app" ref="main" :aria-busy="loading">
    <div v-if="!game && syncingSteam" class="error" role="status">正在同步 Steam 游戏信息…</div>
    <div v-else-if="!game" class="error" role="alert">
      找不到该游戏的基础信息，<a href="../index.html">返回首页</a>
    </div>
    <div v-else-if="loading" class="error" role="status">正在加载评测…</div>
    <div v-else-if="!review" class="error" role="alert">
      <p>未能加载《{{ game.title }}》的评测。</p>
      <button type="button" class="detail-fav-btn" @click="fetchReview">重新加载</button>
      <p><a :href="back">{{ backLabel }}</a></p>
    </div>
    <template v-else>
      <div class="detail-top-bar">
        <a :href="back" class="back-btn">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"
               stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M19 12H5M12 19l-7-7 7-7"/>
          </svg>
          {{ backLabel }}
        </a>
        <span class="file-number" lang="en">ARCHIVE / {{ String(sequenceIndex + 1).padStart(3, '0') }}</span>
        <span v-if="catalogOnly" class="catalog-only-badge">不在你的 Steam 库存</span>
        <a v-if="onlineMode" class="comments-jump" href="#comments" aria-label="跳到玩家评论">
          <SiteIcon name="comment" /><span>评论</span><b v-if="commentCount != null">{{ commentCount }}</b>
        </a>
        <button v-if="inLibrary" id="detail-fav-btn" type="button" class="detail-fav-btn" :class="{ 'is-fav': liked }"
                :aria-pressed="liked" @click="like">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true">
            <path d="M12 21 3.8 12.9C-1 7.5 5.4 1 10.9 5.6L12 6.7l1.1-1.1C18.6 1 25 7.5 20.2 12.9Z"/>
          </svg>
          <span>{{ liked ? '已加入喜欢' : '加入喜欢' }}</span>
        </button>
      </div>

      <article class="game" :class="{ 'is-pending': pending }">
        <header class="game-hero">
          <img class="game-art" :src="game.cover" alt="" fetchpriority="high">
          <div class="hero-overlay">
            <div class="eyebrow game-en" lang="en">{{ review.en || game.en }}</div>
            <h1 class="game-title">{{ review.title || game.title }}</h1>
            <p class="game-tagline"><ReviewText :text="review.tagline || game.desc" /></p>
            <div class="tags">
              <span v-for="(tag, i) in review.tags" :key="i" class="tag"><ReviewText :text="tag" /></span>
            </div>
            <div class="game-metrics">
              <span>
                <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="m12 1 3.2 6.9L23 9l-5.6 5.4 1.4 7.6-6.8-3.6L5.2 22l1.4-7.6L1 9l7.8-1.1Z"/>
                </svg>评分 <b>{{ ratingSummary.rating == null ? '暂无' : Number(ratingSummary.rating).toFixed(1) }}</b>
                <small v-if="ratingSummary.ratingCount" class="metric-count">（{{ ratingSummary.ratingCount }} 份评分）</small>
              </span>
              <span>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>
                </svg>游玩 <b>{{ game.hours ?? 0 }} h</b>
              </span>
              <span class="metric-recent" :class="{ active: game.twoWeeksMinutes > 0 }">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M3 12a9 9 0 1 0 2.7-6.4L3 8"/><path d="M3 4v4h4M12 7v5l3 2"/>
                </svg>近两周 <b>{{ formatPlaytime(game.twoWeeksMinutes) }}</b>
              </span>
            </div>
          </div>
        </header>
        <div v-if="catalogOnly" class="catalog-only-note" role="note">
          <span class="catalog-only-tag">所有游戏库</span>
          <p>这款游戏不在你的 Steam 库存中，时长与资料为示例数据；你可以查看并参与评论，但评分只对自己的 Steam 库存游戏开放。</p>
        </div>
        <GameRating :game="game" :rating="ratingSummary.rating" :rating-count="ratingSummary.ratingCount"
                    :my-rating="ratingSummary.myRating" :can-rate="inLibrary" @updated="applyRating" />
        <div class="layout" :style="chapters.length ? undefined : { gridTemplateColumns: '1fr' }">
          <ReviewBody :blocks="review.blocks" />
          <ReviewContents v-if="chapters.length" :chapters="chapters" />
        </div>
      </article>

      <nav class="detail-nav" aria-label="游戏导航">
        <template v-for="neighbor in neighbors" :key="neighbor.direction">
          <a v-if="neighbor.game" class="dv-link" :class="neighbor.direction" :href="detailHref(neighbor.game.id)">
            <img class="dv-cover" :src="neighbor.game.cover" alt="" loading="lazy">
            <span class="dv-text">
              <span class="dv-dir">{{ neighbor.label }}</span>
              <span class="dv-name">{{ neighbor.game.title }}</span>
            </span>
          </a>
          <span v-else class="dv-link is-empty"></span>
        </template>
      </nav>

      <section v-if="related.length" class="related" aria-label="相关推荐">
        <h2 class="related-title">同类推荐</h2>
        <div class="related-list">
          <a v-for="other in related" :key="other.id" class="related-card" :href="detailHref(other.id)">
            <img :src="other.cover" alt="" loading="lazy">
            <div class="related-info">
              <span class="related-name">{{ other.title }}</span>
              <span class="related-meta">★ {{ other.rating == null ? '—' : Number(other.rating).toFixed(1) }} · {{ other.hours ?? 0 }} 小时</span>
            </div>
          </a>
        </div>
      </section>

      <GameComments :key="game.id" :game="game" @count="commentCount = $event" />
    </template>
  </main>

  <button id="back-to-top" type="button" class="back-to-top" :class="{ show: showTop }" title="返回顶部" @click="scrollToTop">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
      <path d="M12 19V5M5 12l7-7 7 7"/>
    </svg>
    <span class="back-text">返回顶部</span>
  </button>
</template>
