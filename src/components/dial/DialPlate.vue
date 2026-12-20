<script setup>
import { bearings, point } from './geometry.js'

defineProps({ active: { type: Number, required: true } })
defineEmits(['activate'])

function ring(r, width, opacity, marks, dash = .1) {
  const attrs = { r, opacity, 'stroke-width': width }
  if (marks) {
    attrs.pathLength = marks
    attrs['stroke-dasharray'] = dash + ' ' + (1 - dash)
    attrs['stroke-dashoffset'] = dash / 2
  }
  return attrs
}

const survey = [
  ring(613, 1, .14), ring(609, 8, .25, 72, .022),
  ring(485, 1, .56), ring(490, 6, .75, 24, .025),
  ring(458, 1, .72), ring(463, 9, .53, 360), ring(468, 19, .82, 72, .038),
  ring(395, 1, .35), ring(372, 1, .28), ring(329, 1, .4),
]
const bezel = [
  ring(321, 1.8, .52), ring(316, 6, .14), ring(311, 1.6, .87),
  ring(304, 9, .63, 360, .16), ring(301, 16, .95, 72, .07),
  ring(312, 4, .94, 8, .25), ring(288, 1, .45), ring(255, 1, .26, 240, .27),
]
const degrees = ['N', 30, 60, 'E', 120, 150, 'S', 210, 240, 'W', 300, 330].map((value, i) => {
  const [x, y] = point(274, i * 30)
  return { value, x, y: y + 4.5 }
})

const arc = (r, a, b) => `M${point(r, a)}A${r} ${r} 0 0 1 ${point(r, b)}`
const face = `${arc(496, -15.5, 17.25)} L${point(351, 17.25)} ${point(339, 15.4)}
  A339 339 0 0 0 ${point(339, -17.25)} L${point(482, -17.25)}Z`
const edge = `${arc(347, -16.3, -6.3)} ${arc(347, 6.3, 14.8)} L${point(356, 16.3)}`
const trim = `${arc(483, -13.6, -8.8)} ${arc(483, 9.8, 12.8)}`
const ticks = arc(483, -7, 8)
</script>

<template>
  <svg class="dial-plate" viewBox="0 0 1000 1000" aria-hidden="true">
    <g class="dial-survey" fill="none" stroke="currentColor">
      <circle v-for="circle in survey" :key="circle.r" cx="500" cy="500" v-bind="circle"/>
      <g v-for="side in [0, 180]" :key="side" :transform="'rotate(' + side + ' 500 500)'">
        <circle v-for="angle in [-27, -12, 3, 18, 33]" :key="angle" cx="500" cy="52" r="2.4"
            :transform="'rotate(' + angle + ' 500 500)'" fill="var(--accent)" stroke="none"/>
      </g>
    </g>
    <g class="dial-bezel" stroke="currentColor" fill="none">
      <circle cx="500" cy="500" r="322" stroke="#090c0f" fill="#11161b" stroke-width="6"/>
      <circle v-for="circle in bezel" :key="circle.r" cx="500" cy="500" v-bind="circle"/>
    </g>
    <g class="dial-degrees" text-anchor="middle" fill="currentColor">
      <text v-for="tick in degrees" :key="tick.value" :x="tick.x" :y="tick.y">{{ tick.value }}</text>
    </g>
    <g v-for="(angle, i) in bearings" :key="angle" :data-slot="i" :class="{ pointed: active === i }"
        class="segment" :transform="'rotate(' + angle + ' 500 500)'" @click="$emit('activate', i)">
      <path :d="face" fill="#101419" stroke="#586067"/>
      <g class="dial-face">
        <path class="dial-lip" :d="face" transform="translate(0 5)"/>
        <path class="dial-surface" :d="face"/>
        <g fill="none" stroke="currentColor">
          <path :d="edge"/>
          <path :d="trim" stroke-width="3.3"/>
          <path :d="ticks" pathLength="13" stroke-dasharray=".1 .9" stroke-width="7" opacity=".8"/>
        </g>
        <circle cx="420" cy="149" r="3.8" fill="currentColor"/>
        <path d="M488 162l12-12 12 12Z" fill="currentColor"/>
      </g>
      <path d="M500 166v15" stroke="#d7dddf" stroke-width="1.2"/>
      <circle cx="500" cy="167" r="3" fill="#edf1f3"/>
    </g>
    <g class="dial-hand" fill="var(--accent)">
      <path d="M475 204 482 178 500 170 518 178 525 204 500 197Z"/>
      <path d="M492 205 500 228 508 205 500 202Z"/>
    </g>
  </svg>
</template>
