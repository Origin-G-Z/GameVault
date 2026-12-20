<script setup>
import { computed, ref } from 'vue'
import { games, links } from '../../store.js'

const hours = games.map(game => Math.log1p(game.hours))
const mostPlayed = hours.reduce((best, value, i) => value > hours[best] ? i : best, 0)
const max = hours[mostPlayed] || 1
const last = games.length - 1
const x = index => last > 0 ? 12 + index * 295 / last : 159.5

function path(values) {
  if (last === 0) return `M12 ${51 - values[0] * 41}H307`
  return values.map((value, i) =>
    `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${(51 - value * 41).toFixed(1)}`
  ).join('')
}

const hoursPath = path(hours.map(value => value / max))
const ratingPath = path(games.map(game => game.rating == null ? 0 : game.rating / 10))
const index = ref(-1)
const inspected = computed(() => games[index.value])

function inspect(event) {
  if (event.pointerType !== 'mouse') return
  const bounds = event.currentTarget.getBoundingClientRect()
  const position = (event.clientX - bounds.left) * 320 / bounds.width
  const fraction = Math.min(1, Math.max(0, (position - 12) / 295))
  index.value = Math.round(fraction * last)
}
</script>

<template>
  <a v-if="games.length" class="record-plot" :href="links.stats" aria-label="查看游玩时长统计"
      :class="{ inspecting: inspected }" :style="{ '--probe': x(index) + 'px' }"
      @focus="$event.target.matches(':focus-visible') && (index = mostPlayed)" @blur="index = -1"
      @pointermove="inspect" @pointerleave="index = -1">
    <svg viewBox="0 0 320 60" aria-hidden="true">
      <g fill="none" stroke="#19212b">
        <path d="M12 5V52H309" stroke-width="1.2"/>
        <path d="M12 54h295" stroke-dasharray="1 9" stroke-width="4"/>
        <path d="M12 42h295M12 31h295M12 20h295M12 9h295" stroke-dasharray="1 3" opacity=".38"/>
        <path class="trace" :d="hoursPath" pathLength="1" stroke="#596977" stroke-width="1.2"/>
        <path class="trace" :d="ratingPath" pathLength="1" stroke="#899398" stroke-width="1"/>
        <g class="probe"><path d="M0 4V52" stroke-width=".85"/><path d="M-4 1H4L0 7Z" fill="var(--accent)"/></g>
      </g>
    </svg>
    <span class="plot-tip" aria-hidden="true">
      <template v-if="inspected">{{ inspected.title }}    {{ inspected.hours }} h  /  ★ {{ inspected.rating == null ? '—' : inspected.rating.toFixed(1) }}</template>
    </span>
  </a>
</template>
