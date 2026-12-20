<script setup>
import { links } from '../../store.js'
import AuthForm from './AuthForm.vue'
import SiteIcon from '../SiteIcon.vue'
</script>

<template>
  <section id="demo-account" class="chapter journey auth-gate demo-access" aria-labelledby="demo-account-title">
    <div class="chapter-layout frame">
      <div class="chapter-head">
        <h2 id="demo-account-title">
          <SiteIcon name="user" />
          示例账户
          <span class="auth-gate-flag">DEMO / 预览中</span>
        </h2>
        <a class="chapter-link" :href="links.stats">数据看板 <span aria-hidden="true">↗</span></a>
      </div>

      <div class="auth-gate-grid">
        <div class="auth-gate-copy">
          <p class="eyebrow" lang="en">DEMO ACCOUNT / PUBLIC PREVIEW</p>
          <h3>先看看示例档案<br><strong>登录后换成你的 Steam 数据</strong></h3>
          <p class="auth-gate-lead">
            当前未登录，页面的游戏库、游玩足迹与评测来自示例账户。登录或注册后，全站改用你绑定 SteamID 的官方
            Steam 库存与游玩时长；示例账户收录过的游戏继续沿用示例简介。
          </p>
          <ul class="auth-gate-points">
            <li><b>01</b><span>未登录默认展示示例账户的游戏库与游玩足迹</span></li>
            <li><b>02</b><span>登录后游戏库、总时长与时长排序全部改用 Steam 官方数据</span></li>
            <li><b>03</b><span>示例账户没有的 Steam 游戏，简介会提示「仍在更新，请稍后再来」</span></li>
          </ul>
        </div>

        <div class="auth-gate-panel">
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
