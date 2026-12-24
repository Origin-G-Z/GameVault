<script setup>
import { computed, onMounted, onBeforeUnmount, ref } from 'vue'
import { games, favorites, links, onlineMode, openAuth, user, syncingSteam } from '../store.js'
import SiteIcon from '../components/SiteIcon.vue'

const guest = onlineMode && !user.value
const deck = ref(null)
const active = ref(0)
const hours = computed(() => Math.round(games.reduce((sum, game) => sum + (game.playtimeMinutes ?? game.hours * 60), 0) / 60))
const choices = [
  { code: 'MY LIBRARY', icon: 'library', label: '我的游戏库', action: guest ? '登录' : '进入游戏库', href: links.library },
  { code: 'STEAM CATALOG', icon: 'compass', label: '所有游戏库', action: '探索目录', href: links.catalog },
]

function handleKey(event) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.isComposing ||
      document.querySelector('dialog[open], [aria-expanded="true"]') ||
      !(event.target === document.body || deck.value.contains(event.target))) return
  const index = ['ArrowLeft', 'ArrowUp'].includes(event.key) ? 0 : ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : -1
  if (index !== -1) {
    event.preventDefault()
    active.value = index
    deck.value.children[index].focus()
  } else if (event.key === 'Escape') {
    location.href = '../index.html'
  } else if (event.key === 'Enter' && event.target === document.body) {
    deck.value.children[active.value].click()
  }
}

onMounted(() => window.addEventListener('keydown', handleKey))
onBeforeUnmount(() => window.removeEventListener('keydown', handleKey))
</script>

<template>
  <main class="library-hub">
    <section class="frame" aria-labelledby="hub-title" :class="{ 'select-public': active === 1 }">
      <div class="archive-heading">
        <div>
          <p class="eyebrow">Game library</p>
          <h1 id="hub-title">游戏库</h1>
        </div>
        <div class="hub-rail" aria-hidden="true"><b>01</b><i></i><b>02</b></div>
      </div>
      <div ref="deck" class="library-choices">
        <component v-for="(choice, i) in choices" :key="choice.code" :is="guest && !i ? 'button' : 'a'"
                   class="library-choice" :class="{ selected: active === i }"
                   :href="guest && !i ? undefined : choice.href"
                   @pointerenter="$event.pointerType === 'mouse' && (active = i)" @focus="active = i"
                   @click="guest && !i && openAuth('login')">
          <span class="choice-stamp"><b>0{{ i + 1 }}</b> {{ choice.code }}</span>
          <span class="choice-mark" aria-hidden="true">✓</span>
          <span class="choice-caption">
            <SiteIcon :name="choice.icon" />
            <strong>{{ choice.label }}</strong>
            <span v-if="i">{{ onlineMode ? '探索 Steam 商店目录' : 'Steam 商店目录 · 需要在线服务' }}</span>
            <span v-else-if="guest">登录后查看自己的 Steam 库存</span>
            <span v-else-if="!games.length">{{ syncingSteam ? '正在同步库存…' : user?.steamVerified ? '查看同步状态' : '关联 Steam 账号' }}</span>
            <span v-else class="choice-counts">
              <em v-if="!onlineMode">示例</em>
              <span><b>{{ games.length.toLocaleString() }}</b> 款游戏</span>
              <span><b>{{ hours.toLocaleString() }}</b> 小时</span>
              <span><b>{{ favorites.length }}</b> 收藏</span>
            </span>
          </span>
          <span class="choice-go"><span>{{ choice.action }}</span><SiteIcon :name="guest && !i ? 'lock' : 'arrow'" /></span>
        </component>
      </div>
      <div class="hub-controls">
        <a v-if="guest" class="archive-link" :href="links.library">浏览示例库 <SiteIcon name="arrow" /></a>
        <span v-else class="hub-serial" aria-hidden="true">GV　/　LIBRARY SELECT</span>
        <div><kbd>←</kbd><kbd>→</kbd> 切换　<kbd>Enter</kbd> 进入　<kbd>Esc</kbd> 返回首页</div>
      </div>
    </section>
  </main>
</template>
