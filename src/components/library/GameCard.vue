<script setup>
import { computed, ref } from 'vue'
import { assetRoot, links } from '../../store.js'
import { formatPlaytime } from '../../services/playtime.js'

const props = defineProps({
  game: { type: Object, required: true },
  number: { type: String, required: true },
  query: { type: String, default: '' },
  favorite: Boolean,
  showCover: Boolean,
  showFavorite: { type: Boolean, default: true },
  showPreview: { type: Boolean, default: true },
  linkSuffix: { type: String, default: '' },
  badge: { type: String, default: '' },
})
defineEmits(['preview', 'favorite'])

const loaded = ref(false)
const coverFailed = ref(false)
const coverSrc = computed(() => coverFailed.value ? assetRoot + 'image/vault.svg' : props.game.cover)
const rating = computed(() => props.game.rating == null ? '—' : Number(props.game.rating).toFixed(1))
const ratingLabel = computed(() => props.game.rating == null
  ? '暂无评分'
  : `平均评分 ${rating.value}，共 ${props.game.ratingCount || 0} 份评分`)
const twoWeeks = computed(() => formatPlaytime(props.game.twoWeeksMinutes))

function coverError() {
  if (coverFailed.value) return
  coverFailed.value = true
  loaded.value = true
}

// 按字面值拆分匹配片段，由模板插值转义标题和查询文本。
const title = computed(() => {
  const { title } = props.game
  if (!props.query) return [{ text: title }]
  const parts = []
  const needle = props.query.toLowerCase()
  const source = title.toLowerCase()
  let offset = 0
  for (let i = source.indexOf(needle); i >= 0; i = source.indexOf(needle, offset)) {
    if (i > offset) parts.push({ text: title.slice(offset, i) })
    offset = i + needle.length
    parts.push({ text: title.slice(i, offset), highlight: true })
  }
  if (offset < title.length) parts.push({ text: title.slice(offset) })
  return parts
})
</script>

<template>
  <article class="game-card" :data-game="game.id">
    <div class="card-cover" :class="{ loaded }">
      <div class="skeleton"></div>
      <img class="cover-img" :class="loaded ? 'is-loaded' : 'is-loading'" alt=""
           :src="showCover || loaded ? coverSrc : undefined" :data-src="coverSrc"
           @load="loaded = true" @error="coverError">
      <span v-if="game.steamChange" class="card-badge">
        {{ game.steamChange.added ? '新入库' : '+' + formatPlaytime(game.steamChange.minutes) }}
      </span>
      <span v-else-if="badge" class="card-badge">{{ badge }}</span>
    </div>
    <div class="card-content">
      <div class="card-heading">
        <h2 class="card-title">
          <a class="card-link" :href="links.review(game.id) + linkSuffix">
            <template v-for="(part, index) in title" :key="index">
              <mark v-if="part.highlight" class="hl">{{ part.text }}</mark>
              <template v-else>{{ part.text }}</template>
            </template>
          </a>
        </h2>
        <div class="card-en" lang="en">{{ game.en }}</div>
      </div>
      <div class="card-meta">
        <span class="meta-rating" :aria-label="ratingLabel" :title="ratingLabel"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 1 3.2 6.9L23 9l-5.6 5.4 1.4 7.6-6.8-3.6L5.2 22l1.4-7.6L1 9l7.8-1.1Z"/></svg>{{ rating }}</span>
        <span class="meta-hours"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></svg>{{ game.hours ?? '—' }} 小时</span>
        <span class="meta-recent" :class="{ active: game.twoWeeksMinutes > 0 }" :title="'最近两周游玩 ' + twoWeeks">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 2.7-6.4L3 8"/><path d="M3 4v4h4M12 7v5l3 2"/></svg>
          <span>近两周 {{ twoWeeks }}</span>
        </span>
      </div>
      <p class="card-desc">{{ game.desc }}</p>
      <div class="card-tags">
        <span v-for="platform in game.platforms" :key="platform" class="tag tag-platform">{{ platform }}</span>
        <span v-for="genre in game.genres" :key="genre" class="tag tag-genre">{{ genre }}</span>
      </div>
    </div>
    <button v-if="showPreview" class="card-preview" type="button" aria-haspopup="dialog" title="海报预览"
            :aria-label="'预览 ' + number + ' ' + game.title" @click="$emit('preview', game.id)">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <path d="M9 3H3v6M15 3h6v6M9 21H3v-6M15 21h6v-6"/><path d="M8 12h8m-4-4v8"/>
      </svg>
      <span>{{ number }}</span>
    </button>
    <button v-if="showFavorite" type="button" class="card-fav-btn" :class="{ 'is-fav': favorite }" :data-id="game.id"
            :aria-label="'喜欢' + game.title" :aria-pressed="favorite" :title="favorite ? '取消喜欢' : '加入喜欢'"
            @click.stop="$emit('favorite', $event.currentTarget)">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="M12 21 3.8 12.9C-1 7.5 5.4 1 10.9 5.6L12 6.7l1.1-1.1C18.6 1 25 7.5 20.2 12.9Z"/></svg>
    </button>
  </article>
</template>
