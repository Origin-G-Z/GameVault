<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { page, onlineMode, links, headerQuery, homeSection, motion } from '../store.js'
import SiteIcon from './SiteIcon.vue'
import HeaderAccount from './auth/HeaderAccount.vue'

defineEmits(['navigate'])
const THEMES = [
  { id: 'signal',  name: '信号黄', accent: '#ffe000' },
  { id: 'indigo',  name: '靛蓝',   accent: '#a3a6ff' },
  { id: 'emerald', name: '翡翠',   accent: '#48e1ae' },
  { id: 'amber',   name: '琥珀',   accent: '#ffac50' },
  { id: 'rose',    name: '玫红',   accent: '#ff869e' },
  { id: 'ocean',   name: '海蓝',   accent: '#67ceff' }
]
const home = page === 'home'
const current = computed(() => home ? homeSection.value : page === 'stats' ? 2 : page === 'profile' ? 3 : 1)
const entries = computed(() => home
  ? [['home', '首页', '#top'], ['featured', '精选评测', '#featured'], ['journey', '游玩足迹', '#journey'], ['library', '游戏库', links.libraries]]
  : [['home', '首页', '../index.html'], ['library', '游戏库', links.libraries], ['stats', '数据看板', links.stats],
     ['user', '个人主页', links.profile]])

const active = ref('')
const theme = ref(THEMES[0])
const header = ref(null)
const menu = ref(null)
const input = ref(null)
const scrolled = ref(false)

function setTheme(value, event) {
  theme.value = value
  const root = document.documentElement
  root.style.setProperty('--accent', value.accent)
  root.dataset.theme = value.id
  if (!event) return
  try { localStorage.setItem('gv_theme', value.id) } catch { /* 本页生效 */ }
  motion.play(event.currentTarget, [{ transform:'scale(.76)' }, { transform:'scale(1.13)' }, { transform:'scale(1)' }], {duration:310})
  motion.play(header.value.querySelector('#theme-current'), [{opacity:.24, transform:'translateX(-7px)'}, {opacity:1,transform:'none'}])
}

function restoreTheme() {
  let id
  try { id = localStorage.getItem('gv_theme') } catch { return }
  setTheme(THEMES.find(item => item.id === id) || THEMES[0])
}
restoreTheme()

async function show(panel) {
  active.value = panel
  await nextTick()
  if (active.value !== panel) return
  if (panel === 'search') {
    input.value.focus({ preventScroll: true })
    input.value.select()
  } else if (panel === 'menu' && menu.value.matches(':focus-visible')) {
    header.value.querySelector('.dial-toggle').focus({ preventScroll: true })
  }
}
function toggle(panel) { show(active.value === panel ? '' : panel) }

function closeOutside(event) {
  const panel = active.value
  if (!panel || event.target.closest('.' + panel + '-toggle')) return
  if (panel === 'menu' || !event.target.closest(panel === 'search' ? '.header-search' : '.theme-picker')) active.value = ''
}

function onKey(event) {
  if (event.defaultPrevented || event.isComposing || document.querySelector('dialog[open]')) return
  if (event.key === 'Escape' && active.value) {
    const button = header.value.querySelector('.' + active.value + '-toggle')
    active.value = ''
    button.focus({ preventScroll: true })
  }
  if (page !== 'library' && event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey &&
    !event.target.closest('input,textarea,select,[contenteditable],.ai-panel,.ai-settings')) {
    event.preventDefault()
    show('search')
  }
}

function syncScroll() { scrolled.value = window.scrollY > 10 }
function resize() {
  document.documentElement.style.setProperty('--header-h', header.value.offsetHeight + 'px')
  if (active.value === 'menu' && !menu.value.offsetWidth) active.value = ''
  syncScroll()
}
const events = new AbortController()
onMounted(() => {
  const { signal } = events
  resize()
  window.addEventListener('resize', resize, { signal })
  window.addEventListener('scroll', syncScroll, { signal, passive: true })
  window.addEventListener('storage', e => { if (!e.key || e.key === 'gv_theme') restoreTheme() }, { signal })
  window.addEventListener('pageshow', e => { if (e.persisted) restoreTheme() }, { signal })
  document.addEventListener('click', closeOutside, { signal })
  document.addEventListener('keydown', onKey, { signal })
})
onBeforeUnmount(() => events.abort())
</script>

<template>
  <header ref="header" class="site-header" :class="{ scrolled }"
          @focusout="event => { if (event.relatedTarget && !header.contains(event.relatedTarget)) active = '' }">
    <div class="header-inner frame">
      <a class="brand" :href="home ? '#top' : '../index.html'">GameVault</a>
      <nav class="site-nav" id="site-nav" aria-label="主导航" :class="{ open: active === 'menu' }">
        <button type="button" class="dial-toggle" aria-haspopup="dialog" aria-label="栏目导航" @click="$emit('navigate')">
          <SiteIcon name="compass" />导航
        </button>
        <a v-for="([icon, label, href], i) in entries" :key="icon" :href="href"
           :data-page="(!home && i) || icon === 'library' ? icon : undefined" :data-icon="icon"
           :aria-current="i === current ? (home && i ? 'location' : 'page') : undefined">
          <SiteIcon :name="icon" />{{ label }}
        </a>
      </nav>
      <div class="header-right">
        <button type="button" class="search-toggle header-icon" aria-label="搜索游戏" aria-controls="header-search" :aria-expanded="active === 'search'" @click="toggle('search')" title="搜索游戏 (/)">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10.6" cy="10.6" r="7.5"/><path d="m16 16 5.2 5.2"/></svg>
        </button>
        <form class="header-search" id="header-search" :action="page === 'catalog' || page === 'libraries' ? links.catalog : home ? './pages/library.html' : './library.html'" method="get" role="search" :hidden="active !== 'search'">
          <input ref="input" v-model="headerQuery" type="search" id="header-search-input" name="q" placeholder="搜索游戏名称" autocomplete="off" aria-label="在游戏库中搜索">
          <button type="submit" class="header-icon" aria-label="查看搜索结果">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 12h17m-7-7 7 7-7 7"/></svg>
          </button>
        </form>
        <div class="theme-picker" id="theme-picker">
          <button class="header-icon theme-toggle" type="button" aria-label="切换主题色" title="切换主题色"
                  :aria-expanded="active === 'theme'" @click="toggle('theme')" aria-controls="theme-options">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
              <path d="M12 2.5a9.5 9.5 0 1 0 0 19c1.9 0 2.7-1.6 1.8-3.1-1.1-1.9-.3-3.4 1.9-3.4h1.7c2.6 0 4.1-2.1 4.1-4.4C21.5 6 16.9 2.5 12 2.5Z"/>
              <path stroke-width="2.7" stroke-linecap="round" d="M6.7 12.6h.1m1.7-4.3h.1m4.2-1.5h.1m3.7 2.8h.1"/>
            </svg>
          </button>
          <div id="theme-options" class="theme-options" :hidden="active !== 'theme'">
            <div class="theme-label">主题色 <span id="theme-current">{{ theme.name }}</span></div>
            <div class="theme-dots">
              <button v-for="item in THEMES" :key="item.id" type="button" class="theme-dot"
                      :style="{ '--swatch': item.accent }" :data-theme-id="item.id" :title="item.name"
                      :aria-pressed="item.id === theme.id" :aria-label="'切换到' + item.name + '主题'"
                      @click="setTheme(item, $event)"></button>
            </div>
            <button type="button" class="motion-switch" data-motion-switch>
              <i aria-hidden="true"><b></b><b></b><b></b><b></b><b></b></i>
              <span>暂停动效</span>
            </button>
          </div>
        </div>
        <HeaderAccount v-if="onlineMode" />
        <a class="header-github"
           href="https://github.com/Origin-G-Z/GameVault"
           target="_blank"
           rel="noopener noreferrer"
           title="查看 GitHub 仓库"
           aria-label="GitHub 仓库">
          <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/>
          </svg>
        </a>
        <button type="button" class="menu-toggle header-icon" aria-label="主菜单" aria-controls="site-nav" ref="menu" :aria-expanded="active === 'menu'" @click="toggle('menu')">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 5h20M2 12h20M2 19h20"/></svg>
        </button>
      </div>
    </div>
  </header>
</template>
