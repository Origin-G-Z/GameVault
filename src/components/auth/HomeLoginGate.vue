<script setup>
import { links } from '../../store.js'
import AuthForm from './AuthForm.vue'
import SiteIcon from '../SiteIcon.vue'
</script>

<template>
  <section id="journey" class="chapter journey auth-gate" aria-labelledby="journey-gate-title">
    <div class="chapter-layout frame">
      <div class="chapter-head">
        <h2 id="journey-gate-title">
          <SiteIcon name="lock" />
          游玩足迹
          <span class="auth-gate-flag">登录后可见</span>
        </h2>
        <a class="chapter-link" :href="links.stats">数据看板 <span aria-hidden="true">↗</span></a>
      </div>

      <div class="auth-gate-grid">
        <div class="auth-gate-copy">
          <p class="eyebrow" lang="en">PERSONAL PLAY LOG</p>
          <h3>登录后解锁<br><strong>你的游玩足迹</strong></h3>
          <p class="auth-gate-lead">
            登录后，这里会显示收录游戏、累计游玩时长和「我喜欢的」三座车站，
            并同步你的收藏与最近浏览。
          </p>
          <ul class="auth-gate-points">
            <li><b>01</b><span>收录游戏、累计时长与「我喜欢的」三座车站</span></li>
            <li><b>02</b><span>收藏、最近浏览跟随账号保存到 MySQL</span></li>
            <li><b>03</b><span>首页的「游玩足迹」仅对已登录用户开放</span></li>
          </ul>
        </div>

        <div class="auth-gate-panel">
          <div class="auth-gate-panel-head">
            <span>用户登录</span>
            <small lang="en">USER ACCESS / GV</small>
          </div>
          <AuthForm initial-mode="login" />
        </div>
      </div>
    </div>
  </section>
</template>
