<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { closeSteam, fetchSteamLibrary, notify, refreshSteamLibrary, user, links } from '../../store.js'
import SiteIcon from '../SiteIcon.vue'

const dialog = ref(null)
const library = ref(null)
const loading = ref(true)
const syncing = ref(false)
const errorMessage = ref('')
const search = ref('')
const visibleCount = ref(50)
const brokenIcons = reactive(new Set())

const games = computed(() => library.value?.games || [])
const filteredGames = computed(() => {
  const term = search.value.trim().toLowerCase()
  if (!term) return games.value
  return games.value.filter(game => game.name.toLowerCase().includes(term) || String(game.appId).includes(term))
})
const visibleGames = computed(() => filteredGames.value.slice(0, visibleCount.value))
const hiddenCount = computed(() => Math.max(0, filteredGames.value.length - visibleGames.value.length))
const totalHours = computed(() => {
  const value = (library.value?.totalMinutes || 0) / 60
  return value.toLocaleString('zh-CN', { minimumFractionDigits: value % 1 ? 1 : 0, maximumFractionDigits: 1 })
})
const syncedAt = computed(() => library.value?.syncedAt
  ? new Date(library.value.syncedAt).toLocaleString('zh-CN', {
      month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
    })
  : '尚未同步')

watch(search, () => { visibleCount.value = 50 })

function formatDuration(minutes) {
  const value = Number(minutes) || 0
  if (!value) return '0 小时'
  if (value < 60) return `${value} 分钟`
  return `${(value / 60).toLocaleString('zh-CN', { maximumFractionDigits: 1 })} 小时`
}

async function sync(initial = false) {
  if (syncing.value) return
  syncing.value = true
  errorMessage.value = ''
  try {
    library.value = await refreshSteamLibrary()
    if (!initial) notify('Steam 游戏库已重新同步')
    window.location.reload()
  } catch (error) {
    errorMessage.value = error?.message || 'Steam 同步失败，请稍后重试'
  } finally {
    syncing.value = false
  }
}

async function loadInitial() {
  loading.value = true
  errorMessage.value = ''
  try {
    const data = await fetchSteamLibrary()
    library.value = data
    if ((!data.synced || !data.gameCount) && user.value?.steamVerified) await sync(true)
  } catch (error) {
    errorMessage.value = error?.message || '无法读取 Steam 游戏库'
  } finally {
    loading.value = false
  }
}

function dismiss() {
  if (dialog.value?.open) dialog.value.close()
  else closeSteam()
}

function closed() {
  closeSteam()
}

onMounted(async () => {
  if (dialog.value && !dialog.value.open) dialog.value.showModal()
  await loadInitial()
})

onBeforeUnmount(() => {
  if (dialog.value?.open) dialog.value.close()
})
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="steam-dialog" aria-labelledby="steam-dialog-title"
            @cancel.prevent="dismiss" @close="closed" @click.self="dismiss">
      <div class="steam-dialog-card">
        <button type="button" class="auth-dialog-close" aria-label="关闭 Steam 游戏库" title="关闭 (Esc)" @click="dismiss">
          <SiteIcon name="close" />
        </button>
        <header class="steam-dialog-head">
          <p class="eyebrow" lang="en">STEAM LIBRARY</p>
          <h2 id="steam-dialog-title">Steam 游戏库</h2>
          <p class="steam-dialog-lead">
            通过 Steam Web API 读取公开的已拥有游戏与游玩时长<span v-if="library?.steamId"> · <code>{{ library.steamId }}</code></span>
          </p>
        </header>

        <div v-if="loading" class="steam-loading" role="status">
          <span aria-hidden="true"></span>
          正在读取 Steam 游戏数据…
        </div>

        <template v-else>
          <div v-if="errorMessage" class="steam-error" role="alert">
            <p>{{ errorMessage }}</p>
            <button type="button" class="steam-retry" :disabled="syncing" @click="sync()">
              {{ syncing ? '正在同步…' : '重试同步' }}
            </button>
          </div>

          <template v-if="library?.synced">
            <dl class="steam-stats">
              <div class="steam-stat">
                <dt>拥有的游戏</dt>
                <dd><strong>{{ library.gameCount.toLocaleString('zh-CN') }}</strong><small>款</small></dd>
              </div>
              <div class="steam-stat">
                <dt>Steam 总时长</dt>
                <dd><strong>{{ totalHours }}</strong><small>小时</small></dd>
              </div>
              <div class="steam-stat">
                <dt>最近同步</dt>
                <dd class="steam-stat-date">{{ syncedAt }}</dd>
              </div>
            </dl>

            <div class="steam-tools">
              <label class="steam-search">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" aria-hidden="true">
                  <circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>
                </svg>
                <input v-model="search" type="search" placeholder="游戏名称或 AppID" autocomplete="off" aria-label="搜索 Steam 游戏">
                <span v-if="search.trim()" role="status">{{ filteredGames.length }} 款</span>
              </label>
              <a v-if="!user?.steamVerified" :href="links.profile + '#security'" class="steam-sync" @click="dismiss">验证后同步 ↗</a>
              <button v-else type="button" class="steam-sync" :disabled="syncing" @click="sync()">
                {{ syncing ? '正在同步…' : '重新同步 Steam' }}
              </button>
            </div>

            <p v-if="!games.length" class="steam-empty">Steam 没有返回任何游戏。</p>
            <template v-else>
              <div class="steam-list-wrap">
                <ol v-if="filteredGames.length" class="steam-list">
                  <li v-for="(game, index) in visibleGames" :key="game.appId" class="steam-row">
                    <span class="steam-rank">{{ String(index + 1).padStart(2, '0') }}</span>
                    <img v-if="game.iconUrl && !brokenIcons.has(game.appId)" class="steam-icon" :src="game.iconUrl"
                         alt="" width="32" height="32" loading="lazy" referrerpolicy="no-referrer"
                         @error="brokenIcons.add(game.appId)">
                    <span v-else class="steam-icon steam-icon-fallback" aria-hidden="true">{{ game.name.slice(0, 1).toUpperCase() }}</span>
                    <span class="steam-game-name">
                      <strong>{{ game.name }}</strong>
                      <small>AppID {{ game.appId }}</small>
                    </span>
                    <span class="steam-total"><small>总时长</small>{{ formatDuration(game.playtimeForeverMinutes) }}</span>
                    <span class="steam-recent" :class="{ quiet: !game.playtimeTwoWeeksMinutes }">
                      {{ game.playtimeTwoWeeksMinutes ? '近两周 ' + formatDuration(game.playtimeTwoWeeksMinutes) : '近两周 —' }}
                    </span>
                  </li>
                </ol>
                <p v-else class="steam-empty">没有匹配「{{ search.trim() }}」的游戏。</p>
              </div>
              <button v-if="hiddenCount" type="button" class="steam-more" @click="visibleCount += 50">
                再显示 {{ Math.min(50, hiddenCount) }} 款 <small>还有 {{ hiddenCount }} 款</small>
              </button>
            </template>
            <p class="steam-footnote">按总游玩时长从高到低排序。数据来自 Steam，并缓存在本机 MySQL；点击「重新同步 Steam」会重新拉取。</p>
          </template>

          <div v-else-if="!errorMessage" class="steam-empty">
            <p>还没有同步 Steam 游戏数据。</p>
            <a v-if="!user?.steamVerified" :href="links.profile + '#security'" class="steam-retry" @click="dismiss">验证后同步 ↗</a>
            <button v-else type="button" class="steam-retry" :disabled="syncing" @click="sync()">
              {{ syncing ? '正在同步…' : '同步 Steam 游戏库' }}
            </button>
          </div>
        </template>
      </div>
    </dialog>
  </Teleport>
</template>
