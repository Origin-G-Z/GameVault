<script setup>
import { defineAsyncComponent, nextTick, onBeforeUnmount, ref, shallowRef } from 'vue'
import {
  authMode, closeAuth, closeSteam, games, initialize, motion, notice, page, steamOpen, terminal, watchProfile,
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
  library: () => import('./views/LibraryView.vue'),
  stats: () => import('./views/StatsView.vue'),
  detail: () => import('./views/DetailView.vue'),
}
const view = shallowRef(null)
const failure = ref('')
const header = ref(null)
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

boot()
onBeforeUnmount(() => stop?.())
</script>

<template>
  <template v-if="view">
    <SiteHeader ref="header" @navigate="dial.open()" />
    <component :is="view" />
    <SiteFooter />
    <NavigationDial ref="dial" @search="header.search()" />
    <PosterDeck ref="deck" />
    <Assistant v-if="page !== 'stats' && games.length" />
    <AuthDialog v-if="authMode" :initial-mode="authMode" @close="closeAuth" />
    <SteamLibraryDialog v-if="steamOpen" @close="closeSteam" />
  </template>
  <main v-else class="boot-screen" aria-live="polite">
    <strong>GameVault</strong>
    <template v-if="failure">
      <p>游戏库载入失败 · {{ failure }}</p>
      <button type="button" @click="boot">重新载入 ↗</button>
    </template>
    <progress v-else aria-label="正在载入游戏库"></progress>
  </main>
  <div v-if="notice" class="vault-notice" role="status">{{ notice }}</div>
</template>
