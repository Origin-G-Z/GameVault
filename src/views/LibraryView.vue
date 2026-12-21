<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { games, toggleFavorite, links, headerQuery, terminal, motion, user, openAuth, openSteam, onlineMode } from '../store.js'
import { formatPlaytime } from '../services/playtime.js'
import DiceIcon from '../components/library/DiceIcon.vue'
import GameCard from '../components/library/GameCard.vue'
import FilterSelect from '../components/FilterSelect.vue'
import { sortOptions, useLibraryFilters } from '../components/library/useLibraryFilters.js'
import { useCardMotion } from '../components/library/useCardMotion.js'

const {
  numbers, totalHours, twoWeeksMinutes, twoWeeksCount, recentGames, favoriteIds, visibleGames, query, filters, groups, chips,
  counts, genreLimit, view, filtersOpen, expanded, clearFilter, reset, applyFilter
} = useLibraryFilters()
const library = ref(null)
const toolbar = ref(null)
const field = ref(null)
const grid = ref(null)
const stats = ref(null)
const favoriteCount = ref(null)
const lucky = ref(null)
const exploreVisible = ref(false)
const toolbarHidden = ref(false)
const { showCover, pickRandom, focusCard } = useCardMotion(grid, toolbar, visibleGames, query, view)

const filterCount = computed(() => ['platform', 'twoWeeks', 'genre'].filter(key => filters[key] !== '全部').length)
const emptyFavorites = computed(() => filters.tab === 'fav' && !favoriteIds.value.size)
const conditions = computed(() => chips.value.map(chip => `${chip.label || ''}「${chip.value}」`).join(' + '))

function startY() {
  return Math.round(library.value.getBoundingClientRect().top + scrollY - document.querySelector('.site-header').offsetHeight)
}

function scrollToGames() {
  toolbarHidden.value = false
  window.scrollTo({ top: startY(), behavior: motion.reduce ? 'instant' : 'smooth' })
}

// 低矮窗口里，展开工具栏后也保留首排卡片的可见区域。
function revealResults() {
  if (scrollY < startY() && grid.value.getBoundingClientRect().top > innerHeight - Math.min(340, innerHeight * .45)) {
    scrollToGames()
  }
}

function explore(event) {
  scrollToGames()
  if (!event.detail) toolbar.value.querySelector('.tab-btn.active').focus({ preventScroll: true })
}

let scrollFrame
let previousY = scrollY
function updateScroll() {
  const distance = scrollY - startY()
  exploreVisible.value = distance > 100
  if (distance < 110 || previousY - scrollY > 4 || toolbar.value.matches(':focus-within') || filtersOpen.value) {
    toolbarHidden.value = false
  } else if (scrollY - previousY > 8) toolbarHidden.value = true
  if (Math.abs(scrollY - previousY) > 4) previousY = scrollY
  scrollFrame = null
}

function queueScroll() {
  if (scrollFrame == null) scrollFrame = requestAnimationFrame(updateScroll)
}

async function toggleFilters() {
  filtersOpen.value = !filtersOpen.value
  if (!filtersOpen.value) return
  await nextTick()
  if (toolbar.value.getBoundingClientRect().top < 0) scrollToGames()
  else revealResults()
}

async function toggleGenres(event) {
  const keyboard = event.currentTarget.matches(':focus-visible')
  expanded.value = !expanded.value
  await nextTick()
  const firstExtra = toolbar.value.querySelectorAll('[data-type="genre"]')[genreLimit + 1]
  const target = expanded.value && keyboard ? firstExtra : toolbar.value.querySelector('#genre-more-btn')
  target?.focus({ preventScroll: !keyboard })
}

async function favorite(game, index, button) {
  const wasFavorite = favoriteIds.value.has(game.id)
  toggleFavorite(game.id)
  // 访客未登录时由数据层提示，界面不播放成功反馈。
  if (favoriteIds.value.has(game.id) === wasFavorite) return
  await nextTick()
  motion.play(favoriteCount.value, [{ transform: 'translateY(5px) scale(.8)' }, { transform: 'none' }], { duration: 260 })
  if (filters.tab === 'fav') {
    // 卡片从收藏列表移除后，焦点留在同一位置附近。
    const buttons = grid.value.querySelectorAll('.card-fav-btn')
    const target = buttons[index] || buttons[index - 1] || toolbar.value.querySelector('[data-tab="fav"]')
    target.focus({ preventScroll: true })
  } else {
    motion.favorite(button, favoriteIds.value.has(game.id))
  }
}

function locateGame(id, instant = false) {
  if (!focusCard(id, instant)) scrollToGames()
}

async function rollLuckyGame(event) {
  if (!games.length) return
  motion.play((event?.currentTarget || lucky.value).querySelector('svg'), [
    { transform: 'rotate(0deg) scale(1)' },
    { transform: 'rotate(200deg) scale(1.18)', offset: .55 },
    { transform: 'rotate(360deg) scale(1)' }
  ], { duration: 620, easing: 'cubic-bezier(.34,1.15,.64,1)' })
  if (!visibleGames.value.length) {
    reset()
    await nextTick()
  }
  pickRandom()
}

function browsePosters(startId) {
  if (!games.length) return
  if (!visibleGames.value.length) reset()
  terminal.draw(visibleGames.value, locateGame, startId)
}

// 让助手直接使用同一份筛选状态，不依赖收起的标签是否存在于 DOM 中。
function filterLibrary(kind, value) {
  if (!applyFilter(kind, value)) return false
  nextTick(scrollToGames)
  return true
}

function focusSearch() {
  const rect = field.value.getBoundingClientRect()
  if (!toolbarHidden.value && rect.top >= document.querySelector('.site-header').offsetHeight && rect.bottom <= innerHeight) {
    field.value.focus({ preventScroll: true })
    field.value.select()
    return
  }
  const toggle = document.querySelector('.search-toggle')
  if (toggle.getAttribute('aria-expanded') === 'true') {
    document.getElementById('header-search-input').focus({ preventScroll: true })
  } else toggle.click()
}

function submitHeaderSearch(event) {
  event.preventDefault()
  document.querySelector('.search-toggle').click()
  scrollToGames()
  field.value.focus({ preventScroll: true })
}

function shortcuts(event) {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.metaKey || event.ctrlKey) return
  if (document.querySelector('dialog[open]') || event.target.closest('.ai-panel, .ai-settings')) return
  if (event.key === 'Escape' && event.target.matches('#search-input, #header-search-input')) {
    headerQuery.value = ''
    event.target.blur()
    return
  }
  if (event.target.closest('input, textarea, select, [contenteditable]')) return
  if (event.key === 'Escape' && filtersOpen.value) {
    filtersOpen.value = false
    toolbar.value.querySelector('#filter-toggle').focus({ preventScroll: true })
    return
  }
  if (event.key === '/') {
    event.preventDefault()
    focusSearch()
  }
  if (event.key.toLowerCase() === 'g') window.scrollTo({ top: 0, behavior: motion.reduce ? 'instant' : 'smooth' })
}

watch(query, () => {
  if (document.activeElement?.id === 'header-search-input' && scrollY < startY()) scrollToGames()
  else revealResults()
}, { flush: 'post' })
watch(() => filters.tab, revealResults, { flush: 'post' })

const events = new AbortController()
onMounted(() => {
  Object.assign(terminal, { filterLibrary, scrollToGames, rollLuckyGame, browsePosters })
  const { signal } = events
  document.getElementById('header-search')?.addEventListener('submit', submitHeaderSearch, { signal })
  document.addEventListener('keydown', shortcuts, { signal })
  window.addEventListener('scroll', queueScroll, { passive: true, signal })
  window.addEventListener('resize', queueScroll, { signal })
  updateScroll()
  motion.watch(stats.value.querySelectorAll('.stat-item, .stats-entry'))

  if (performance.getEntriesByType('navigation')[0]?.type === 'back_forward') return
  const pick = new URLSearchParams(location.search).get('pick')
  if (pick) {
    document.fonts.ready.then(() => {
      if (!signal.aborted) locateGame(pick, true)
    })
  } else if (location.search && !location.hash) {
    window.scrollTo({ top: startY(), behavior: 'instant' })
  }
})

onBeforeUnmount(() => {
  events.abort()
  cancelAnimationFrame(scrollFrame)
  stats.value.querySelectorAll('.stat-item, .stats-entry').forEach(motion.forget)
  delete terminal.filterLibrary
  delete terminal.scrollToGames
  delete terminal.rollLuckyGame
  delete terminal.browsePosters
})
</script>

<template>
  <main>
    <section class="summary" aria-label="个人游戏档案">
      <div class="library-heading frame">
        <h1><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M2 4h6v16H2zM11 4h3v16h-3zM16 5l3-1 3 15-3 1Z"/></svg>{{ user ? '我的游戏库' : '示例游戏库' }}</h1>
        <div ref="stats" class="stats-board">
          <div class="stat-item">
            <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M10 8c-4 0-5.5 2-6.5 7L2 22c-.6 3.5 2.4 5.3 5.2 3.1l4.3-4.1h9l4.3 4.1c2.8 2.2 5.8.4 5.2-3.1l-1.5-7C27.5 10 26 8 22 8H10Z"/><path d="M7.5 14.5h6M10.5 11.5v6M20 15.6h.1M24 13h.1" stroke-linecap="round"/></svg>
            <div><span class="stat-num" id="board-games">{{ games.length }}</span><span class="stat-label">收录游戏</span></div>
          </div>
          <div class="stat-item">
            <svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="12"/><path d="M16 8v9l6 3"/></svg>
            <div><span class="stat-num" id="board-hours">{{ totalHours }}<small>h</small></span><span class="stat-label">游玩时长</span></div>
          </div>
          <div class="stat-item">
            <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 27 5 16C-1 9 8 0 15 7l1 1 1-1C24 0 33 9 27 16Z"/></svg>
            <div><span class="stat-num" id="board-fav-count">{{ favoriteIds.size }}</span><span class="stat-label">我喜欢的</span></div>
          </div>
          <a class="stats-entry" :href="links.stats" data-page="stats" aria-label="查看数据看板">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3v18h18M8 16v-5m5 5V4m5 12V8"/></svg>
            <span><span class="stats-verb">查看</span>数据看板</span>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19 19 5M6 5h13v13"/></svg>
          </a>
        </div>
      </div>
      <div class="catalog-entry frame">
        <div class="catalog-entry-copy">
          <a class="catalog-entry-kicker" :href="links.libraries">← 游戏库</a>
          <button v-if="user" type="button" @click="openSteam">管理 Steam 库存 ↗</button>
          <button v-else-if="onlineMode" type="button" @click="openAuth('login')">登录查看我的游戏库 ↗</button>
        </div>
        <a class="catalog-entry-link" :href="links.catalog">
          所有游戏库
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
            <path d="M5 19 19 5M6 5h13v13"/>
          </svg>
        </a>
      </div>
    </section>

    <section ref="library" id="content-section" aria-label="游戏库">
      <div id="app" class="frame">
        <div ref="toolbar" class="filter-wrapper" :class="{ hide: toolbarHidden }" @focusin="toolbarHidden = false">
          <div class="filter-section">
            <div class="control-panel">
              <div class="tabs" role="group" aria-label="游戏范围">
                <button class="tab-btn" data-tab="all" :class="{ active: filters.tab === 'all' }"
                        :aria-pressed="filters.tab === 'all'" @click="filters.tab = 'all'">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                    <path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>
                  </svg>
                  全部游戏 <span class="count">{{ games.length }}</span>
                </button>
                <button class="tab-btn" data-tab="fav" :class="{ active: filters.tab === 'fav' }"
                        :aria-pressed="filters.tab === 'fav'" @click="filters.tab = 'fav'">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="M12 21 3.8 12.9C-1 7.5 5.4 1 10.9 5.6L12 6.7l1.1-1.1C18.6 1 25 7.5 20.2 12.9Z"/></svg>
                  我喜欢的 <span ref="favoriteCount" class="count" id="fav-count">{{ favoriteIds.size }}</span>
                </button>
              </div>

              <div class="control-right">
                <label class="search-box">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                    <circle cx="10.6" cy="10.6" r="7.5"/><path d="m16 16 5.2 5.2"/>
                  </svg>
                  <input ref="field" v-model="headerQuery" type="search" id="search-input" placeholder="搜索游戏名称"
                         title="按 / 快速聚焦" aria-label="搜索游戏名称" autocomplete="off">
                  <kbd class="search-kbd" aria-hidden="true">/</kbd>
                </label>
                <button class="filter-toggle" id="filter-toggle" type="button" :aria-expanded="filtersOpen"
                        aria-controls="filters" @click="toggleFilters">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                    <path d="M2 7h3m5 0h12M2 17h12m5 0h3"/><circle cx="7.5" cy="7" r="2.5"/><circle cx="16.5" cy="17" r="2.5"/>
                  </svg>
                  筛选<span v-if="filterCount" class="filter-total">{{ filterCount }}</span>
                </button>
                <FilterSelect v-model="filters.sort" :options="sortOptions" :active="filters.sort !== 'default'"
                              label="排序方式" @change="nextTick(revealResults)" />
              </div>
              <div class="view-switch" role="group" aria-label="游戏库工具">
                <button type="button" class="toolbar-lucky" title="随机推荐" aria-label="随机推荐游戏"
                        :disabled="!games.length" @click="rollLuckyGame"><DiceIcon /></button>
                <button type="button" data-view="grid" aria-label="网格视图" title="网格视图"
                        :aria-pressed="view === 'grid'" @click="view = 'grid'">
                  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z"/>
                  </svg>
                </button>
                <button type="button" data-view="list" aria-label="列表视图" title="列表视图"
                        :aria-pressed="view === 'list'" @click="view = 'list'">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true">
                    <path d="M2 5h3m3 0h14M2 12h3m3 0h14M2 19h3m3 0h14"/>
                  </svg>
                </button>
              </div>
            </div>

            <div id="filters" :hidden="!filtersOpen">
              <div class="filter-overview">
                <strong role="status">匹配 <b>{{ visibleGames.length }}</b> 款游戏</strong>
                <button type="button" class="filter-reset" :disabled="!chips.length" @click="clearFilter('all')">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                    <path d="M4 10a8 8 0 1 1 2 8M4 4v6h6"/>
                  </svg>清空筛选
                </button>
              </div>
              <p class="two-week-summary" role="note">
                <span class="two-week-summary-kicker">近两周</span>
                <template v-if="twoWeeksCount">共游玩 <b>{{ formatPlaytime(twoWeeksMinutes) }}</b>，{{ twoWeeksCount }} 款游戏有记录</template>
                <template v-else>暂无游玩记录</template>
              </p>
              <div v-for="group in groups" :key="group.type" class="filter-group" :class="{ 'filter-group-genre': group.type === 'genre' }">
                <span class="filter-label">{{ group.label }}</span>
                <div class="filter-chips" role="group" :aria-label="group.label">
                  <button v-for="tag in group.tags" :key="tag" class="filter-btn" :data-type="group.type" :data-val="tag"
                          :aria-pressed="filters[group.type] === tag" :class="{ active: filters[group.type] === tag }"
                          @click="filters[group.type] = filters[group.type] === tag ? '全部' : tag">
                    {{ tag }} <span>{{ counts[group.type]?.get(tag) || 0 }}</span>
                  </button>
                  <button v-if="group.expandable" class="filter-more-btn" id="genre-more-btn" :class="{ expanded }"
                          :aria-expanded="expanded" @click="toggleGenres">
                    <span>{{ expanded ? '收起' : '更多 ' + group.hidden }}</span>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path :d="expanded ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'"/>
                    </svg>
                  </button>
                </div>
              </div>
            </div>
            <div id="active-chips-host">
              <div v-if="chips.length" class="active-chips">
                <span class="chips-label">筛选：</span>
                <button v-for="chip in chips" :key="chip.key" class="active-chip" :data-clear="chip.key"
                        title="取消该条件" @click="clearFilter(chip.key)">
                  {{ chip.label ? chip.label + '：' + chip.value : chip.value }}<span class="chip-x" aria-hidden="true">✕</span>
                </button>
                <button v-if="chips.length > 1" class="chip-clear-all" data-clear="all" @click="clearFilter('all')">清除全部</button>
              </div>
            </div>
          </div>
        </div>

        <section v-if="recentGames.length" class="recent-strip" aria-label="最近浏览">
          <div class="recent-head">
            <span class="recent-title">最近看过</span>
            <span class="recent-hint">共 {{ recentGames.length }} 款</span>
          </div>
          <div class="recent-list">
            <a v-for="game in recentGames" :key="game.id" class="recent-item" :data-id="game.id"
               :href="links.review(game.id)" :title="game.title">
              <img :src="game.cover" alt="" loading="lazy">
              <span class="recent-name">{{ game.title }}</span>
            </a>
          </div>
        </section>

        <div ref="grid" class="game-grid" id="game-grid" :data-layout="view">
          <GameCard v-for="(game, index) in visibleGames" :key="game.id" :game="game" :query="query"
                    :favorite="favoriteIds.has(game.id)" :number="numbers.get(game.id)" :show-cover="showCover(game.id, index)"
                    @preview="browsePosters" @favorite="favorite(game, index, $event)" />
          <div v-if="!visibleGames.length" class="empty-state" role="status">
            <div class="empty-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path v-if="emptyFavorites" d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1L12 21l7.7-7.6 1.1-1a5.5 5.5 0 0 0 0-7.8Z"/>
                <template v-else>
                  <circle cx="10.5" cy="10.5" r="6.5"/>
                  <path d="m20 20-4.7-4.7M10.5 7.5v6M7.5 10.5h6"/>
                </template>
              </svg>
            </div>
            <h3 v-if="!games.length" class="empty-title">游戏库暂无游戏</h3>
            <template v-else>
              <h3 class="empty-title">{{ emptyFavorites ? '收藏夹还是空的' : '没有找到符合条件的游戏' }}</h3>
              <p v-if="emptyFavorites" class="empty-desc">在游戏卡片右上角点击爱心，就能把喜欢的游戏收进这里。</p>
              <p v-else class="empty-desc">你正在筛选：<strong>{{ conditions }}</strong><br>试试放宽条件，或者清空后重新找找。</p>
              <div class="empty-actions">
                <button class="empty-btn primary" :data-empty-action="emptyFavorites ? 'show-all' : 'reset'" @click="reset(); scrollToGames()">
                  {{ emptyFavorites ? '去逛逛全部游戏' : '清空全部筛选' }}
                </button>
                <button v-if="!emptyFavorites && filters.tab === 'fav'" class="empty-btn" data-empty-action="show-all" @click="reset(); scrollToGames()">查看全部游戏</button>
                <button v-if="!emptyFavorites" class="empty-btn" data-empty-action="lucky" @click="rollLuckyGame">随机推荐一款</button>
              </div>
            </template>
          </div>
        </div>
      </div>
    </section>

    <div class="fab-stack">
      <button ref="lucky" id="lucky-btn" class="fab fab-lucky visible" aria-label="随机推荐一款游戏"
              title="随机玩一款" :disabled="!games.length" @click="rollLuckyGame">
        <DiceIcon />
        <span class="fab-tip">今天玩什么</span>
      </button>
      <button id="explore-btn" class="explore-fab fab" :class="{ visible: exploreVisible }" aria-label="返回游戏列表" @click="explore">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 19V5M5 12l7-7 7 7" />
        </svg>
      </button>
    </div>
  </main>
</template>
