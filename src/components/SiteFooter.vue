<script setup>
import { ref } from 'vue'
import { version } from '../../package.json'
import { page, root, links, onlineMode, user } from '../store.js'
import FeedbackDialog from './FeedbackDialog.vue'

const feedback = ref(null)
</script>

<template>
  <footer class="site-footer">
    <div class="footer-inner">
      <!-- 左上角品牌区 -->
      <div class="footer-brand">
        <span class="footer-logo">GameVault</span>
        <p class="footer-slogan">记录我的游玩足迹，分享深度体验。</p>
      </div>

      <!-- 中间：各大游戏平台官网 -->
      <nav class="footer-platforms" aria-label="游戏平台官网">
        <span class="footer-col-title">游戏平台</span>
        <div class="fp-links">
          <a class="fp-link" href="https://store.steampowered.com/" target="_blank" rel="noopener noreferrer" title="Steam 商店（PC）">Steam</a>
          <a class="fp-link" href="https://store.epicgames.com/" target="_blank" rel="noopener noreferrer" title="Epic Games Store（PC）">Epic</a>
          <a class="fp-link" href="https://www.playstation.com/" target="_blank" rel="noopener noreferrer" title="PlayStation 官网（PS5）">PlayStation</a>
          <a class="fp-link" href="https://www.xbox.com/" target="_blank" rel="noopener noreferrer" title="Xbox 官网（Xbox）">Xbox</a>
          <a class="fp-link" href="https://www.nintendo.com/" target="_blank" rel="noopener noreferrer" title="Nintendo 官网（Switch / NS2）">Nintendo</a>
          <a class="fp-link" href="https://www.gog.com/" target="_blank" rel="noopener noreferrer" title="GOG 商店（PC）">GOG</a>
        </div>
      </nav>

      <!-- 右侧：返回顶部 + 技术栈 + 版权，垂直排列 -->
      <div class="footer-right">
        <nav class="footer-links" aria-label="页脚导航">
          <a href="#top" class="footer-link" id="footer-top-link">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 19V5M5 12l7-7 7 7" />
            </svg>
            返回顶部
          </a>
          <a v-if="page !== 'libraries'" :href="links.libraries" data-page="library" class="footer-link">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <path d="M2 4h6v16H2zM11 4h3v16h-3zM16 5l3-1 3 15-3 1Z"/>
            </svg>
            游戏库
          </a>
          <a v-if="page !== 'stats'" :href="links.stats" data-page="stats" class="footer-link">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
            </svg>
            数据看板
          </a>
          <a v-if="page !== 'profile'" :href="links.profile" class="footer-link">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
              <circle cx="12" cy="7" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>
            </svg>
            个人主页
          </a>
          <button v-if="onlineMode" type="button" class="footer-link footer-feedback-link" aria-haspopup="dialog"
                  @click="feedback.open()">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M3 4h18v13H10l-6 4v-4H3zM7 9h10M7 13h6"/>
            </svg>
            意见反馈
            <span v-if="feedback?.status" class="footer-feedback-status">{{ feedback.status }}</span>
          </button>
        </nav>

        <p class="footer-tech">
          技术栈：<span>HTML5</span><span>CSS3</span><span>JavaScript</span>
        </p>

        <p class="footer-badge">
          <span class="badge-ver">v{{ version }}</span>
          <span class="badge-sep">·</span>
          <span>Vue 3</span>
          <span class="badge-sep">·</span>
          <span>Vite</span>
        </p>

        <p class="footer-copy">© 2026 GameVault · 保留所有权利 ·
          <a :href="root + 'fonts/OFL.txt'" target="_blank" rel="noopener" aria-label="查看 Saira 字体许可">字体许可 ↗</a>
        </p>
      </div>
    </div>
  </footer>
  <FeedbackDialog v-if="onlineMode" :key="user?.id" ref="feedback" />
</template>
