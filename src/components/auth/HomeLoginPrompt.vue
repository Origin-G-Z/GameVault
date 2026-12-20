<script setup>
import { links } from '../../store.js'
import AuthForm from './AuthForm.vue'
import SiteIcon from '../SiteIcon.vue'
</script>

<template>
  <section id="journey" class="chapter journey auth-gate home-login" aria-labelledby="home-login-title">
    <div class="chapter-layout frame">
      <div class="chapter-head">
        <h2 id="home-login-title">
          <SiteIcon name="lock" />
          登录后查看游玩足迹
        </h2>
        <a class="chapter-link" :href="links.stats">数据看板 <span aria-hidden="true">↗</span></a>
      </div>

      <div class="home-login-stage">
        <div class="auth-gate-panel home-login-panel">
          <div class="auth-gate-panel-head">
            <span>登录 / 注册</span>
            <small lang="en">STEAM SYNC / GV</small>
          </div>
          <AuthForm initial-mode="login" />
        </div>
      </div>
    </div>
  </section>
</template>
