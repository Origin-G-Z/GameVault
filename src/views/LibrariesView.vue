<script setup>
import { games, links, onlineMode, openAuth, user } from '../store.js'
import SiteIcon from '../components/SiteIcon.vue'

const guest = onlineMode && !user.value
</script>

<template>
  <main class="library-hub">
    <section class="frame" aria-labelledby="hub-title">
      <div class="archive-heading">
        <div>
          <p class="eyebrow">Game library</p>
          <h1 id="hub-title">游戏库</h1>
        </div>
        <a v-if="guest" class="archive-link" :href="links.library">浏览示例库 <SiteIcon name="arrow" /></a>
      </div>
      <div class="library-choices">
        <component :is="guest ? 'button' : 'a'" class="library-choice personal"
                   :href="guest ? undefined : links.library" @click="guest && openAuth('login')">
          <span class="choice-stamp"><b>01</b> MY LIBRARY</span>
          <span class="choice-caption">
            <SiteIcon name="library" />
            <strong>我的游戏库</strong>
            <span v-if="!onlineMode">离线模式 · 浏览示例库</span>
            <span v-else-if="guest">登录后查看自己的 Steam 库存</span>
            <span v-else-if="games.length">Steam 库存 · {{ games.length.toLocaleString() }} 款游戏</span>
            <span v-else>{{ user.steamVerified ? '同步 Steam 库存' : '关联 Steam 账号' }}</span>
          </span>
          <span class="choice-go"><SiteIcon :name="guest ? 'lock' : 'arrow'" /></span>
        </component>
        <a class="library-choice public" :href="links.catalog">
          <span class="choice-stamp"><b>02</b> STEAM CATALOG</span>
          <span class="choice-caption">
            <SiteIcon name="compass" />
            <strong>所有游戏库</strong>
            <span>{{ onlineMode ? '探索 Steam 商店的全部游戏' : 'Steam 商店目录 · 需要在线服务' }}</span>
          </span>
          <span class="choice-go"><SiteIcon name="arrow" /></span>
        </a>
      </div>
    </section>
  </main>
</template>
