<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { homeSection, motion } from '../store.js'
import HeroStage from '../components/home/HeroStage.vue'
import FeaturedReviews from '../components/home/FeaturedReviews.vue'
import JourneyMap from '../components/home/JourneyMap.vue'

const main = ref(null)
let frame
let featured
let journey
let animated

function followScroll() {
  frame = 0
  const line = window.innerHeight * .42
  homeSection.value = journey.getBoundingClientRect().top <= line ? 2 : featured.getBoundingClientRect().top <= line ? 1 : 0
}

function queueScroll() {
  if (!frame) frame = requestAnimationFrame(followScroll)
}

function shortcut(event) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing || event.defaultPrevented) return
  if (event.target.closest('input,textarea,select,[contenteditable],dialog,.ai-panel,.ai-settings')) return
  if (event.key.toLowerCase() === 'g') window.scrollTo({ top: 0 })
}

onMounted(() => {
  featured = main.value.querySelector('#featured')
  journey = main.value.querySelector('#journey')
  animated = main.value.querySelectorAll('.chapter-head h2, .chapter-actions, .feature-info, .edition, .journey-info, .relief')
  motion.watch(animated)

  // 异步取得游戏库后，浏览器首次处理页面锚点时对应章节可能还没有挂载。
  const target = location.hash === '#journey' ? journey : location.hash === '#featured' ? featured : null
  if (target && !window.scrollY) target.scrollIntoView({ behavior: 'instant' })
  followScroll()
  window.addEventListener('scroll', queueScroll, { passive: true })
  window.addEventListener('resize', queueScroll)
  document.addEventListener('keydown', shortcut)
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  animated?.forEach(motion.forget)
  window.removeEventListener('scroll', queueScroll)
  window.removeEventListener('resize', queueScroll)
  document.removeEventListener('keydown', shortcut)
})
</script>

<template>
  <main ref="main">
    <HeroStage />
    <FeaturedReviews />
    <JourneyMap />
    <div class="fab-stack"></div>
  </main>
</template>
