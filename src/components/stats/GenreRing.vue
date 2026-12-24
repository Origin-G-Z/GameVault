<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import { motion } from '../../store.js'

const props = defineProps({ genres: { type: Array, required: true } })
const center = ref(null)
const pinned = ref(null)
const active = ref(null)
let animation

// 圆周约为 100，弧长直接对应在前六类总次数中的百分比。
const segments = computed(() => {
  const top = props.genres.slice(0, 6)
  const total = top.reduce((sum, item) => sum + item.count, 0)
  let offset = 0
  return top.map(item => {
    const length = item.count * 100 / total
    const segment = {
      ...item,
      length: length.toFixed(2) + ' ' + (100 - length).toFixed(2),
      start: (-offset).toFixed(2),
      style: { '--offset': Math.round(offset * 9) + 'ms', '--duration': Math.round(length * 9) + 'ms' }
    }
    offset += length
    return segment
  })
})
const current = computed(() => segments.value[active.value])
const chosen = computed(() => segments.value[pinned.value])

function select(index) {
  if (index === active.value) return
  active.value = index
  animation?.cancel()
  animation = motion.play(center.value, [
    { opacity: .5, transform: 'scale(.91)' }, { opacity: 1, transform: 'scale(1)' }
  ], { duration: 230 })
}

function pin(index) {
  pinned.value = pinned.value === index ? null : index
  select(pinned.value)
}

function preview(event, index) {
  if (event.pointerType === 'mouse') select(index)
}

function focusLegend(event, index) {
  if (event.currentTarget.matches(':focus-visible')) select(index)
}

onBeforeUnmount(() => animation?.cancel())
</script>

<template>
  <section class="panel genre-panel" @keydown.esc="pin(null)">
    <h2 class="panel-title">类型分布 <span v-if="segments.length" class="panel-sub">TOP 0{{ segments.length }}</span></h2>
    <template v-if="segments.length">
      <div class="genre-body">
        <div class="donut-wrap">
          <svg class="donut" viewBox="0 0 42 42" role="img"
               :aria-label="'收录最多的 ' + segments.length + ' 个类型的分布环形图'">
            <circle class="donut-bg" cx="21" cy="21" r="15.9155"/>
            <circle v-for="(segment, i) in segments" :key="segment.name" class="donut-seg"
                    cx="21" cy="21" r="15.9155" :stroke-dasharray="segment.length"
                    :stroke-dashoffset="segment.start" :style="segment.style"
                    :class="['seg-' + i, { selected: active === i, dim: current && active !== i }]"
                    @pointerenter="preview($event, i)" @pointerleave="select(pinned)" @click="pin(i)" />
          </svg>
          <a ref="center" class="donut-center"
             :href="chosen ? './library.html?genre=' + encodeURIComponent(chosen.name) : undefined"
             :aria-label="chosen ? chosen.count + ' ' + chosen.name + '，查看对应游戏' : undefined">
            <b>{{ current ? current.count : genres.length }}</b>
            <span>{{ current ? current.name : '类型' }}</span>
          </a>
        </div>
        <ul class="legend">
          <li v-for="(segment, i) in segments" :key="segment.name" :style="{ '--row-delay': i * 38 + 'ms' }">
            <button type="button" class="legend-item" :aria-pressed="pinned === i" :class="{ selected: active === i }"
                    @pointerenter="preview($event, i)" @pointerleave="select(pinned)" @click="pin(i)"
                    @focus="focusLegend($event, i)" @blur="select(pinned)">
              <i class="dot" :class="'seg-' + i"></i>
              <span class="legend-name">{{ segment.name }}</span>
              <span class="legend-val">{{ segment.count }}</span>
            </button>
          </li>
        </ul>
      </div>
      <p class="panel-note">仅展示收录最多的 {{ segments.length }} 个类型，同一款游戏可计入多个类型。</p>
    </template>
    <p v-else class="panel-note">暂无游戏类型数据。</p>
  </section>
</template>
