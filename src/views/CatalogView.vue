<script setup>
import { computed, onBeforeUnmount, ref, shallowRef } from 'vue'
import {
  accountRepository, catalogError, catalogGames, favorites, games, links, onlineMode, openAuth, toggleFavorite, user,
} from '../store.js'
import SiteIcon from '../components/SiteIcon.vue'

const params = new URLSearchParams(location.search)
const owned = new Map((user.value ? games : []).map(game => [game.steamAppId, game]))
const featured = new Map((user.value ? catalogGames : games).map(game => [game.steamAppId, game]))
const query = ref((params.get('q') || '').slice(0, 100))
const order = ref(params.get('order') === 'desc' ? 'desc' : 'asc')
const outside = ref(owned.size > 0 && params.get('outside') === '1')
const result = shallowRef(null)
const loading = ref(false)
const error = ref('')
const jump = ref(1)
const toolbar = ref(null)
const pageQuery = ref('')
let timer, revision = 0, requestedPage = 1

const cards = computed(() => (result.value?.items || []).map(({ appId, name }) => {
  const personal = owned.get(appId)
  const local = personal || featured.get(appId)
  const store = 'https://store.steampowered.com/app/' + appId + '/'
  return {
    appId, name, personal, store, title: local?.title || name,
    cover: local?.cover || 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/' + appId + '/header.jpg',
    detail: local && links.review(local.id) + '&from=catalog&catalogQuery=' + encodeURIComponent(pageQuery.value),
  }
}))

async function load(page = 1, scroll = false) {
  clearTimeout(timer)
  const current = ++revision
  requestedPage = page
  loading.value = true
  error.value = ''
  const filters = { page }
  if (query.value.trim()) filters.q = query.value.trim()
  if (outside.value) filters.outside = '1'
  if (order.value === 'desc') filters.order = 'desc'
  if (scroll) toolbar.value.scrollIntoView({ block: 'start', behavior: 'instant' })
  try {
    const data = await accountRepository().steamCatalog(filters)
    if (current !== revision) return
    result.value = data
    jump.value = data.page
    filters.page = data.page
    pageQuery.value = new URLSearchParams(filters).toString()
    history.replaceState(history.state, '', '?' + pageQuery.value)
  } catch (e) {
    if (current === revision) error.value = e.message || 'Steam 目录暂时不可用'
  } finally {
    if (current === revision) loading.value = false
  }
}

function search(event) {
  if (event.isComposing) return
  clearTimeout(timer)
  revision++
  loading.value = true
  timer = setTimeout(() => load(), 320)
}

function reset() {
  query.value = ''
  outside.value = false
  load()
}

if (onlineMode) load(Number(params.get('page')) || 1)
onBeforeUnmount(() => {
  clearTimeout(timer)
  revision++
})
</script>

<template>
  <main class="steam-index">
    <section class="frame" aria-labelledby="catalog-title">
      <div class="archive-heading">
        <div>
          <p class="eyebrow">Steam catalog</p>
          <h1 id="catalog-title">所有游戏库 <small v-if="result">{{ result.count.toLocaleString() }}</small></h1>
        </div>
        <div class="archive-links">
          <a class="archive-link" :href="links.libraries">← 游戏库</a>
          <button v-if="onlineMode && !user" class="archive-link" @click="openAuth('login')">我的游戏库 <SiteIcon name="lock" /></button>
          <a v-else class="archive-link" :href="links.library">{{ onlineMode ? '我的游戏库' : '示例游戏库' }} <SiteIcon name="arrow" /></a>
        </div>
      </div>
      <div v-if="!onlineMode" class="index-state">
        <SiteIcon name="compass" />
        <p>请使用在线版加载 Steam 游戏目录</p>
        <a class="archive-link" href="https://store.steampowered.com/search/?category1=998" target="_blank" rel="noopener">浏览 Steam 商店 ↗</a>
      </div>
      <template v-else>
        <form ref="toolbar" class="index-tools" role="search" @submit.prevent="load()">
          <label>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" aria-hidden="true">
              <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
            </svg>
            <input v-model="query" type="search" placeholder="搜索游戏名称或 AppID" aria-label="搜索 Steam 游戏名称或 AppID"
                   maxlength="100" autocomplete="off" @input="search">
          </label>
          <button v-if="owned.size" type="button" :aria-pressed="outside" @click="outside = !outside; load()">
            <SiteIcon v-if="outside" name="check" /> 仅看未拥有
          </button>
          <select v-model="order" aria-label="游戏排序" @change="load()">
            <option value="asc">AppID 升序</option>
            <option value="desc">AppID 降序</option>
          </select>
        </form>
        <div class="index-meta" role="status">
          <span v-if="loading">{{ result ? '查询中…' : '正在连接 Steam，首次加载需要一点时间…' }}</span>
          <span v-else-if="error">目录加载失败</span>
          <span v-else-if="result">共 {{ result.total.toLocaleString() }} 款游戏 · 第 {{ result.page }} / {{ result.pages }} 页</span>
          <span v-if="result && !error">{{ result.stale ? '刷新失败，显示上次数据' : '更新于' }} {{ new Date(result.updatedAt).toLocaleString('zh-CN') }}</span>
        </div>
        <p v-if="catalogError && !error" role="status">部分站内资料暂时不可用，可继续浏览 Steam 商店。</p>
        <div v-if="error && !loading" class="index-state" role="alert">
          <p>{{ error }}</p>
          <button class="archive-link" @click="load(requestedPage)">重新加载</button>
        </div>
        <div v-else-if="!result" class="index-grid" aria-hidden="true">
          <div v-for="i in 12" :key="i" class="index-placeholder"></div>
        </div>
        <div v-else-if="!cards.length" class="index-state">
          <SiteIcon name="compass" />
          <p>没有匹配的游戏，试试 Steam 原名或 AppID</p>
          <button class="archive-link" @click="reset">清空筛选</button>
        </div>
        <template v-else>
          <div class="index-grid" :aria-busy="loading">
            <article v-for="(game, index) in cards" :key="game.appId" class="index-card">
              <a :href="game.detail || game.store" :target="game.detail ? undefined : '_blank'" rel="noopener"
                 :title="game.name + (game.detail ? ' · 查看详情' : ' · 在 Steam 打开')">
                <div class="index-cover">
                  <div class="cover-fallback" aria-hidden="true"><SiteIcon name="library" />{{ game.name }}</div>
                  <img :src="game.cover" alt="" :loading="index < 4 ? 'eager' : 'lazy'"
                       :fetchpriority="index < 4 ? 'high' : 'auto'" decoding="async" @error="$event.target.hidden = true">
                  <span v-if="game.personal">已拥有</span>
                </div>
                <strong>{{ game.title }}</strong>
                <span class="index-id">APP / {{ game.appId }} <b v-if="!game.detail">Steam ↗</b></span>
              </a>
              <a v-if="game.detail" class="index-store" :href="game.store" target="_blank" rel="noopener"
                 :aria-label="'在 Steam 打开 ' + game.name">Steam ↗</a>
              <button v-if="game.personal" class="index-favorite" :aria-pressed="favorites.includes(game.personal.id)"
                      :aria-label="'收藏 ' + game.title" @click="toggleFavorite(game.personal.id)">
                <SiteIcon name="featured" />
              </button>
            </article>
          </div>
          <form v-if="result.pages > 1" class="index-pages" aria-label="目录翻页" @submit.prevent="load(jump, true)">
            <button type="button" :disabled="loading || result.page === 1" @click="load(1, true)">首页</button>
            <button type="button" :disabled="loading || result.page === 1" @click="load(result.page - 1, true)">上一页</button>
            <label>
              <input v-model.number="jump" required type="number" aria-label="跳转页码" min="1" :max="result.pages">
              / {{ result.pages }}
            </label>
            <button type="submit" :disabled="loading">跳转</button>
            <button type="button" :disabled="loading || result.page === result.pages" @click="load(result.page + 1, true)">下一页</button>
            <button type="button" :disabled="loading || result.page === result.pages" @click="load(result.pages, true)">末页</button>
          </form>
        </template>
      </template>
    </section>
  </main>
</template>
