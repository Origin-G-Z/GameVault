<script setup>
import { computed, ref, watch } from 'vue'
import { accountRepository, syncingSteam, user } from '../../store.js'
import { demoHistory, trendDays } from '../../services/trend.js'
import { formatPlaytime } from '../../services/playtime.js'

const range = ref(14)
const history = ref(user.value ? null : demoHistory())
const failed = ref(false)
let request = 0
async function load() {
  if (!user.value) return
  const serial = ++request
  failed.value = false
  try {
    const data = await accountRepository().steamHistory()
    if (serial === request) history.value = data
  } catch {
    if (serial === request) failed.value = true
  }
}
watch(syncingSteam, busy => { if (!busy) load() })
load()

const days = computed(() => history.value ? trendDays(history.value.today, history.value.days, range.value) : [])
const step = computed(() => Math.max(1, Math.ceil(Math.max(...days.value.map(item => item.minutes)) / 240)))
const points = computed(() => days.value.map(({ date, minutes }, i) => ({
  date, label: date.slice(5).replace('-', '/'), minutes,
  x: 100 * i / (range.value - 1), y: 100 - 100 * minutes / (240 * step.value),
})))
// 不跨越未同步的日期连线，单次观测保留为独立菱形标记。
const segments = computed(() => {
  const groups = []
  points.value.forEach((point, i) => {
    if (point.minutes == null) return
    if (points.value[i - 1]?.minutes == null) groups.push([])
    groups.at(-1).push(point)
  })
  return groups.map(group => {
    const line = group.map(p => p.x + ',' + p.y).join(' ')
    return { line, area: group[0].x + ',100 ' + line + ' ' + group.at(-1).x + ',100' }
  })
})
const selected = ref(0)
watch(days, (values, previous) => {
  if (previous?.[selected.value]?.date === values[selected.value]?.date && previous?.length) return
  const last = values.findLastIndex(day => day.minutes != null)
  selected.value = last < 0 ? values.length - 1 : last
}, { immediate: true })
const current = computed(() => points.value[selected.value])
const reading = computed(() => current.value?.minutes == null ? '未同步' : formatPlaytime(current.value.minutes))
function inspect(event) {
  if (event.pointerType !== 'mouse' && event.type === 'pointermove' && !event.buttons) return
  const rect = event.currentTarget.getBoundingClientRect()
  const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))
  selected.value = Math.round(x * (range.value - 1))
}
</script>

<template>
  <section class="panel panel-wide trend">
    <div class="panel-heading">
      <h2>游玩趋势 <small>PLAYTIME</small></h2>
      <div class="trend-period" role="group" aria-label="统计周期">
        <button v-for="n in [7, 14, 30]" :key="n" :aria-pressed="n === range" @click="range = n">{{ n }} 天</button>
      </div>
    </div>
    <div v-if="failed" class="trend-state" role="alert">时长记录加载失败 <button @click="load">重新加载 ↗</button></div>
    <div v-else-if="!history" class="trend-state" role="status">正在读取同步记录…</div>
    <div v-else-if="!segments.length" class="trend-state">本期暂无同步记录，首次同步后将建立基准。</div>
    <template v-else>
      <div class="trend-chart" :key="range">
        <div v-for="n in 5" :key="n" class="trend-rule" :style="{ top: (n - 1) * 25 + '%' }"><span>{{ (5 - n) * step }} h</span></div>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="trend-ink" x2="0" y2="1">
              <stop stop-color="var(--accent)" stop-opacity=".62" />
              <stop offset="1" stop-color="var(--accent)" stop-opacity=".06" />
            </linearGradient>
          </defs>
          <g v-for="(segment, index) in segments" :key="index">
            <polygon :points="segment.area" fill="url(#trend-ink)"/>
            <polyline :points="segment.line" fill="none" stroke="currentColor" stroke-width="2.5" vector-effect="non-scaling-stroke"/>
          </g>
        </svg>
        <div v-for="(point, i) in points" :key="point.date" class="trend-tick" :class="{ inspecting: selected === i }"
             :style="{ left: point.x + '%' }">
          <i v-if="point.minutes != null" :style="{ top: point.y + '%' }"></i>
          <span v-if="i === range - 1 || i % (range === 30 ? 4 : 1) === 0" :class="{ crowded: i % (range === 30 ? 8 : range === 14 ? 3 : 2) || i === range - 2 }">{{ point.label }}</span>
        </div>
        <span v-if="history.days.length === 1 && current.minutes === 0" class="trend-baseline">已建立基准，等待下次同步</span>
        <output :style="{ left: 'clamp(48px,' + current.x + '%,100% - 48px)', top: current.y + '%' }">{{ current.label }}　{{ reading }}</output>
        <input type="range" min="0" :max="range - 1" v-model.number="selected" aria-label="按天查看时长"
               :aria-valuetext="current.date + ' ' + reading" @pointermove="inspect" @pointerdown="inspect">
      </div>
      <p class="panel-note">{{ user ? '按同步日汇总已有游戏新增的时长（UTC+8），空白表示当天未同步。' : '演示曲线 · 登录并验证 Steam 后，可查看每次同步记录的时长增量。' }}</p>
    </template>
  </section>
</template>
