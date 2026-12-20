<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { motion } from '../../store.js'

const props = defineProps({ chapters: { type: Array, required: true } })
const narrow = matchMedia('(max-width: 920px)')
const expanded = ref(!narrow.matches)
const active = ref(0)
const toggle = ref(null)
const current = ref(null)
const list = ref(null)
let heads = []
let header
let frame
let observer

function update() {
  frame = undefined
  // 以吸顶栏下沿为准，避免短章节前后相邻时同时高亮。
  const edge = (header?.offsetHeight ?? 0) + (narrow.matches ? toggle.value.offsetHeight + 32 : 48)
  let index = 0
  for (const [i, head] of heads.entries()) {
    if (head.getBoundingClientRect().top > edge) break
    index = i
  }
  if (index === active.value) return
  active.value = index
  if (narrow.matches) {
    motion.play(current.value, [
      { transform: 'translateY(6px)', opacity: .3 },
      { transform: 'translateY(0)', opacity: 1 }
    ], { duration: 260 })
  } else if (expanded.value) {
    syncList()
  }
}

async function syncList() {
  await nextTick()
  const menu = list.value
  const row = menu?.children[active.value]
  if (!row || !expanded.value) return
  if (narrow.matches) {
    menu.scrollTop = row.offsetTop - (menu.clientHeight - row.offsetHeight) / 2
  } else {
    const { top, bottom } = row.getBoundingClientRect()
    const bounds = menu.getBoundingClientRect()
    if (bottom > bounds.bottom) menu.scrollTop += bottom - bounds.bottom
    if (top < bounds.top) menu.scrollTop -= bounds.top - top
  }
}

function scheduleUpdate() {
  if (frame === undefined) frame = requestAnimationFrame(update)
}

function toggleContents() {
  expanded.value = !expanded.value
  if (expanded.value) syncList()
}

function closeContents() {
  if (!expanded.value) return
  expanded.value = false
  toggle.value.focus({ preventScroll: true })
}

function onOutsideClick(event) {
  if (narrow.matches && !toggle.value.contains(event.target)) expanded.value = false
}

function onBreakpoint() {
  expanded.value = !narrow.matches
  if (expanded.value) syncList()
  scheduleUpdate()
}

onMounted(() => {
  header = document.querySelector('.site-header')
  heads = props.chapters.map(({ id }) => document.getElementById(id))
  if ('ResizeObserver' in window) {
    observer = new ResizeObserver(scheduleUpdate)
    observer.observe(heads[0].parentElement)
  }
  narrow.addEventListener('change', onBreakpoint)
  window.addEventListener('scroll', scheduleUpdate, { passive: true })
  window.addEventListener('resize', scheduleUpdate)
  document.addEventListener('click', onOutsideClick)
  scheduleUpdate()
})

onBeforeUnmount(() => {
  observer?.disconnect()
  if (frame !== undefined) cancelAnimationFrame(frame)
  narrow.removeEventListener('change', onBreakpoint)
  window.removeEventListener('scroll', scheduleUpdate)
  window.removeEventListener('resize', scheduleUpdate)
  document.removeEventListener('click', onOutsideClick)
})
</script>

<template>
  <nav class="toc" aria-label="目录导航" @keydown.esc="closeContents">
    <button ref="toggle" type="button" class="toc-title" :aria-expanded="expanded"
            aria-controls="toc-content" @click="toggleContents">
      目录导航 <span lang="en">CONTENTS</span>
      <strong ref="current" class="current-chapter" aria-hidden="true">{{ chapters[active].text }}</strong>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <path d="m5 9 7 7 7-7"/>
      </svg>
    </button>
    <div id="toc-content" ref="list" :hidden="!expanded">
      <a v-for="(chapter, i) in chapters" :key="chapter.id" class="toc-link"
         :href="'#' + chapter.id" :class="{ active: active === i }"
         :aria-current="active === i ? 'location' : undefined">{{ chapter.text }}</a>
    </div>
  </nav>
</template>
