<script setup>
import { defineAsyncComponent, nextTick, onBeforeUnmount, ref, shallowRef } from 'vue'
import {
  authMode, closeAuth, games, initialize, libraryError, motion, notice, openSteam, page, steamOpen,
  terminal, watchProfile, links, user, syncingSteam, refreshSteamLibrary,
} from './store.js'
import SiteHeader from './components/SiteHeader.vue'
import SiteFooter from './components/SiteFooter.vue'
import NavigationDial from './components/NavigationDial.vue'
import PosterDeck from './components/PosterDeck.vue'
import AuthDialog from './components/auth/AuthDialog.vue'
import SteamLibraryDialog from './components/steam/SteamLibraryDialog.vue'

const Assistant = defineAsyncComponent(() => import('./components/Assistant.vue'))
const loaders = {
  home: () => import('./views/HomeView.vue'),
  libraries: () => import('./views/LibrariesView.vue'),
  library: () => import('./views/LibraryView.vue'),
  catalog: () => import('./views/CatalogView.vue'),
  stats: () => import('./views/StatsView.vue'),
  detail: () => import('./views/DetailView.vue'),
  profile: () => import('./views/ProfileView.vue'),
}
const view = shallowRef(null)
const failure = ref('')
const dial = ref(null)
const deck = ref(null)
let stop

terminal.random = () => deck.value.random()
terminal.draw = (...args) => deck.value.draw(...args)

async function boot() {
  failure.value = ''
  try {
    const [module] = await Promise.all([loaders[page](), initialize()])
    view.value = module.default
  } catch (error) {
    failure.value = error.message || '请检查网络连接'
    return
  }
  stop = watchProfile()
  await nextTick()
  motion.apply()
  motion.watch(document.querySelectorAll('.footer-inner > *'))
}

const detailId = new URLSearchParams(location.search).get('id')
function viewKey() {
  if (page === 'detail') return games.some(game => game.id === detailId)
  return page
}

boot()
onBeforeUnmount(() => stop?.())
</script>

<template>
  <template v-if="view">
    <SiteHeader @navigate="dial.open()" />
    <main v-if="libraryError && !['profile', 'catalog', 'libraries', 'detail'].includes(page)" class="steam-unavailable"
          :class="{ 'steam-connect': !user?.steamVerified }">
      <p class="eyebrow" lang="en">STEAM LIBRARY SYNC</p>
      <h1>{{ syncingSteam ? '正在同步 Steam 游戏库' : user?.steamVerified ? 'Steam 游戏库暂未同步' : '连接 Steam 游戏库' }}</h1>
      <p class="steam-unavailable-reason">{{ libraryError }}</p>
      <p v-if="user?.steamVerified && !syncingSteam" class="steam-unavailable-tip">
        请确认该账号的 Steam「游戏详情」隐私设置为公开，并检查本机到 Steam API 的网络连接。
        同步成功后，游戏库、游玩时长与总览都会使用你的 Steam 数据。
      </p>
      <div v-if="user?.steamVerified" class="steam-unavailable-actions">
        <button v-if="!syncingSteam" type="button" @click="refreshSteamLibrary">重试同步 ↗</button>
        <button type="button" class="secondary" @click="openSteam()">打开 Steam 游戏库</button>
        <a :href="links.catalog">所有游戏库 ↗</a>
      </div>
      <div v-else class="steam-unavailable-actions">
        <a :href="links.profile + '#security'">前往验证 Steam ↗</a>
        <a :href="links.catalog">所有游戏库 ↗</a>
      </div>
    </main>
    <component v-else :is="view" :key="viewKey()" />
    <SiteFooter />
    <NavigationDial ref="dial" />
    <PosterDeck ref="deck" />
    <Assistant v-if="!['stats', 'profile'].includes(page) && games.length && !libraryError" />
    <AuthDialog v-if="authMode" :initial-mode="authMode" @close="closeAuth" />
    <SteamLibraryDialog v-if="steamOpen" />
  </template>
  <main v-else class="boot-screen" aria-live="polite">
    <strong>GameVault</strong>
    <template v-if="failure">
      <p>游戏库载入失败 · {{ failure }}</p>
      <button type="button" @click="boot">重新载入 ↗</button>
    </template>
    <template v-else>
      <progress aria-label="正在载入游戏库"></progress>
      <span v-if="syncingSteam">正在同步 Steam 库存和游玩时长…</span>
    </template>
  </main>
  <div v-if="notice" class="vault-notice" role="status">{{ notice }}</div>
</template>
