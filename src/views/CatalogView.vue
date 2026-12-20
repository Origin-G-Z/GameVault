<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  catalogError, catalogGames, favorites, links, openAuth, toggleFavorite, user,
} from '../store.js'
import GameCard from '../components/library/GameCard.vue'

const query = ref('')
const onlyOutside = ref(false)
const grid = ref(null)
const shownCovers = reactive(new Set())
let observer

const numbers = new Map(catalogGames.map((game, index) => [game.id, String(index + 1).padStart(2, '0')]))
const favoriteIds = computed(() => new Set(favorites.value))
const outsideCount = computed(() => catalogGames.filter(game => !game.inLibrary).length)
const filtered = computed(() => {
  const needle = query.value.trim().toLowerCase()
  return catalogGames.filter(game => {
    if (onlyOutside.value && game.inLibrary) return false
    if (!needle) return true
    return [game.title, game.en, game.desc, ...(game.genres || []), ...(game.platforms || [])]
      .join(' ').toLowerCase().includes(needle)
  })
})

function showCover(id) {
  return shownCovers.has(id)
}

function observeCards() {
  if (!('IntersectionObserver' in window)) {
    catalogGames.forEach(game => shownCovers.add(game.id))
    return
  }
  const cards = grid.value?.querySelectorAll('.game-card') || []
  cards.forEach(card => {
    const id = card.dataset.game
    if (!id || shownCovers.has(id)) return
    observer.observe(card)
  })
}

function favorite(game) {
  if (!game.inLibrary) return
  toggleFavorite(game.id)
}

function reload() {
  window.location.reload()
}

onMounted(async () => {
  document.title = '全部游戏 | GameVault 游戏鉴赏库'
  if (!user.value) return
  if (!('IntersectionObserver' in window)) {
    catalogGames.forEach(game => shownCovers.add(game.id))
    return
  }
  await nextTick()
  observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue
      shownCovers.add(entry.target.dataset.game)
      observer.unobserve(entry.target)
    }
  }, { rootMargin: '420px 0px' })
  observeCards()
})

watch(filtered, async () => {
  if (!user.value) return
  await nextTick()
  observeCards()
})

onBeforeUnmount(() => observer?.disconnect())
</script>

<template>
  <main class="catalog-page">
    <section class="summary catalog-summary" aria-labelledby="catalog-title">
      <div class="library-heading frame">
        <div class="catalog-heading">
          <p class="catalog-eyebrow" lang="en">FULL GAME CATALOG / PUBLIC PREVIEW</p>
          <h1 id="catalog-title">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
              <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>
            </svg>
            全部游戏
            <span class="catalog-total">{{ catalogGames.length }}</span>
          </h1>
        </div>
        <a class="stats-entry" :href="links.library">
          <span>返回我的游戏库</span>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 19 5M6 5h13v13"/></svg>
        </a>
      </div>
    </section>

    <section class="catalog-content frame" aria-label="全部游戏列表">
      <template v-if="!user">
        <div class="catalog-guest">
          <p class="eyebrow" lang="en">LOGIN REQUIRED</p>
          <h2>登录后浏览全部游戏</h2>
          <p>全部游戏目录向登录用户开放：可以查看未在自己 Steam 库存中的示例游戏，并参与评论。</p>
          <div class="catalog-guest-actions">
            <button type="button" class="catalog-login-btn" @click="openAuth('login')">登录 / 注册</button>
            <a class="catalog-back-link" :href="links.library">← 返回游戏库</a>
          </div>
        </div>
      </template>
      <template v-else>
        <div class="catalog-intro">
          <p>
            这里是全站 31 款示例游戏目录。标记为「不在你的 Steam 库存」的游戏会使用示例资料与示例时长，
            你仍然可以打开详情并参与评论；评分只对你 Steam 库存中的游戏开放。
          </p>
        </div>

        <div class="catalog-toolbar">
          <label class="catalog-search">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <circle cx="10.6" cy="10.6" r="7.5"/><path d="m16 16 5.2 5.2"/>
            </svg>
            <input v-model="query" type="search" placeholder="搜索全部游戏" aria-label="搜索全部游戏" autocomplete="off">
          </label>
          <div class="catalog-filter" role="group" aria-label="按库存筛选">
            <button type="button" class="catalog-filter-btn" :class="{ active: !onlyOutside }"
                    :aria-pressed="!onlyOutside" @click="onlyOutside = false">
              全部 <span>{{ catalogGames.length }}</span>
            </button>
            <button type="button" class="catalog-filter-btn" :class="{ active: onlyOutside }"
                    :aria-pressed="onlyOutside" @click="onlyOutside = true">
              不在我的库存 <span>{{ outsideCount }}</span>
            </button>
          </div>
        </div>

        <div v-if="catalogError" class="catalog-empty" role="alert">
          <p>全部游戏目录加载失败：{{ catalogError }}</p>
          <button type="button" class="catalog-back-link" @click="reload">重新加载</button>
        </div>
        <div v-else-if="filtered.length" ref="grid" class="game-grid catalog-grid">
          <GameCard v-for="game in filtered" :key="game.id" :game="game" :number="numbers.get(game.id)"
                    :query="query.trim()" :favorite="favoriteIds.has(game.id)" :show-cover="showCover(game.id)"
                    :show-favorite="game.inLibrary" :show-preview="false" link-suffix="&from=catalog"
                    :badge="game.inLibrary ? '' : '不在你的 Steam 库存'" @favorite="favorite(game)" />
        </div>
        <div v-else class="catalog-empty" role="status">
          <p>没有找到符合条件的游戏。</p>
          <button type="button" class="catalog-back-link" @click="query = ''; onlyOutside = false">清空筛选</button>
        </div>
      </template>
    </section>
  </main>
</template>
