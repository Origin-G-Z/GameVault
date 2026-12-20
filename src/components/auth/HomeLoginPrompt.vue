<script setup>
import { assetRoot, links, onlineMode } from '../../store.js'
import AuthForm from './AuthForm.vue'
import SiteIcon from '../SiteIcon.vue'
</script>

<template>
  <section id="journey" class="chapter journey auth-gate home-login" aria-labelledby="home-login-title">
    <div class="chapter-layout frame">
      <div class="chapter-head">
        <h2 id="home-login-title"><SiteIcon name="journey" />游玩足迹</h2>
        <a class="chapter-link" :href="links.stats">数据看板 <span aria-hidden="true">↗</span></a>
      </div>

      <div class="auth-gate-grid">
        <div class="auth-gate-copy">
          <div class="auth-panorama">
            <img :src="assetRoot + 'image/relay.webp'" alt="" loading="lazy" decoding="async">
            <div class="auth-beacon" aria-hidden="true"></div>
            <div class="auth-horizon" aria-hidden="true"><i></i><i></i><i></i></div>
            <h3>{{ onlineMode ? '连接你的' : '浏览' }}<br><strong>{{ onlineMode ? 'Steam 游戏库' : '游戏档案' }}</strong></h3>
          </div>
          <ol class="auth-gate-points">
            <li><b>01</b><span>当前游戏库、数据看板与评测来自示例账户。</span></li>
            <li><b>02</b><span>登录后，游戏库、游玩时长和排序将使用你的 Steam 数据。</span></li>
            <li><b>03</b><span>示例库以外的游戏也会列出，简介将标记为「仍在更新」。</span></li>
          </ol>
        </div>

        <div class="auth-gate-panel">
          <div class="auth-gate-panel-head">
            <SiteIcon :name="onlineMode ? 'user' : 'library'" />
            <span>{{ onlineMode ? '个人账号' : '离线浏览' }}</span>
            <small lang="en">GV / {{ onlineMode ? 'ACCOUNT' : 'OFFLINE' }}</small>
          </div>
          <AuthForm v-if="onlineMode" />
          <div v-else class="auth-offline">
            <p>本地收藏与最近浏览保存在此浏览器。登录、Steam 同步与评论需要打开在线版。</p>
            <a class="auth-submit" :href="links.library">探索游戏库 <SiteIcon name="arrow" /></a>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>
