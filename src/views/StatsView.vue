<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { games as catalog, links, motion, user } from '../store.js'
import GenreRing from '../components/stats/GenreRing.vue'

const root = ref(null)
const number = value => Number.isFinite(Number(value)) ? Number(value) : 0
const games = catalog.map(game => ({
  ...game,
  rating: game.rating == null ? null : number(game.rating),
  hours: number(game.hours),
}))
const rated = games.filter(game => game.rating != null)
const count = games.length
const hours = list => list.reduce((sum, game) => sum + game.hours, 0)
const fmtHours = value => Number.isInteger(value) ? String(value) : value.toFixed(1)
const percent = (part, total) => total ? 100 * part / total : 0
const share = value => percent(value, totalHours).toFixed(1) + '%'
const rank = index => String(index + 1).padStart(2, '0')
const rowStyle = index => ({ '--row-delay': index * 38 + 'ms' })

function aggregate(key) {
  const counts = new Map()
  for (const game of games) {
    for (const name of new Set(game[key])) {
      counts.set(name, (counts.get(name) || 0) + 1)
    }
  }
  return Array.from(counts, ([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count)
}

const totalHours = hours(games)
const recentMinutes = games.reduce((sum, game) => sum + (Number(game.twoWeeksMinutes) || 0), 0)
const recentHours = Math.round(recentMinutes / 6) / 10
const recentCount = games.filter(game => (Number(game.twoWeeksMinutes) || 0) > 0).length
const average = rated.length ? rated.reduce((sum, game) => sum + game.rating, 0) / rated.length : null
const genres = aggregate('genres')
const platforms = aggregate('platforms').map(item => ({ ...item, percent: percent(item.count, count) }))
const longest = [...games].sort((a, b) => b.hours - a.hours).slice(0, 10)
const highest = [...rated].sort((a, b) => b.rating - a.rating).slice(0, 5)
const maxHours = longest[0]?.hours ?? 0
const topThree = hours(longest.slice(0, 3))
const rest = Math.max(0, totalHours - topThree)

const overview = [
  { label: '收录游戏', value: count, decimals: 0, icon: 'M3 4h18v5H3zM5 9v11h14V9M9 13h6' },
  { label: '游玩时长', value: totalHours, decimals: Number.isInteger(totalHours) ? 0 : 1, unit: 'h' },
  {
    label: '近两周游玩', value: recentHours, decimals: Number.isInteger(recentHours) ? 0 : 1, unit: 'h',
    icon: 'M3 12a9 9 0 1 0 2.7-6.4L3 8M3 4v4h4M12 7v5l3 2',
  },
  { label: rated.length === count && count ? '平均评分' : '示例均分', value: average, decimals: 1, icon: 'm12 2 3 6.4 7 1-5 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5-5 7-1Z' },
  { label: '覆盖类型', value: genres.length, decimals: 0, icon: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z' }
]

// 只有数据齐全时才显示前三款和剩余游戏的汇总。
const groups = []
if (count) {
  groups.push({ label: '《' + longest[0].title + '》', hours: maxHours })
  if (count >= 3) groups.push({ label: '前三款合计', hours: topThree })
  if (count > 3) groups.push({ label: '其余 ' + (count - 3) + ' 款', hours: rest })
  groups.push({ label: '平均每款', hours: totalHours / count, average: true })
}

onMounted(() => {
  root.value.querySelectorAll('.kpi-num').forEach((el, i) => motion.roll(el, 70 + i * 56))
  motion.watch(root.value.querySelectorAll('.panel'))
})

onBeforeUnmount(() => {
  root.value.querySelectorAll('.panel').forEach(el => motion.forget(el))
})
</script>

<template>
  <main id="app" class="stats-page">
    <section class="stats-hero">
      <div>
        <div class="eyebrow" lang="en">Game Statistics</div>
        <h1>数据看板<span v-if="!user" class="demo-account-tag">示例账户</span></h1>
      </div>
      <a class="back-btn" :href="links.library" data-page="library">返回游戏库
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path d="M3 12h17m-7-7 7 7-7 7"/>
        </svg>
      </a>
    </section>

    <div id="stats-root" ref="root">
      <section class="kpi-grid" aria-label="总览数据">
        <div v-for="item in overview" :key="item.label" class="kpi-card">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true">
            <path v-if="item.icon" :d="item.icon"/>
            <template v-else>
              <circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>
            </template>
          </svg>
          <div>
            <span class="kpi-label">{{ item.label }}</span>
            <span class="kpi-num" :data-target="item.value ?? ''" :data-dec="item.decimals">{{ item.value == null ? '—' : item.value.toFixed(item.decimals) }}</span>
            <small v-if="item.unit">{{ item.unit }}</small>
          </div>
        </div>
      </section>

      <p v-if="!count" class="error" role="status">游戏库暂无记录。<a :href="links.library">返回游戏库</a></p>
      <div v-else class="chart-grid">
        <section class="panel panel-wide">
          <h2 class="panel-title">游玩时长 <span class="panel-sub">TOP 10　/　小时</span></h2>
          <ol class="bar-list">
            <li v-for="(game, i) in longest" :key="game.id" class="bar-row" :style="rowStyle(i)">
              <span class="bar-rank">{{ rank(i) }}</span>
              <a class="bar-name" :href="links.review(game.id)" :title="game.title">
                <img :src="game.cover" alt=""><span>{{ game.title }}</span>
              </a>
              <span class="bar-track">
                <span class="bar-fill" :data-w="percent(game.hours, maxHours).toFixed(2)"
                      :style="{ width: percent(game.hours, maxHours).toFixed(2) + '%' }"></span>
              </span>
              <span class="bar-val">{{ fmtHours(game.hours) }}</span>
            </li>
          </ol>
          <p v-if="totalHours" class="panel-note">
            《{{ longest[0].title }}》占总时长的 <b>{{ share(maxHours) }}</b>。
            <template v-if="count >= 3">前三款合计 {{ fmtHours(topThree) }} 小时，占 <b>{{ share(topThree) }}</b>。</template>
          </p>
          <p v-else class="panel-note">暂无游玩时长记录。</p>
        </section>

        <GenreRing :genres="genres" />

        <section class="panel">
          <h2 class="panel-title">平台覆盖 <span class="panel-sub">全库占比</span></h2>
          <template v-if="platforms.length">
            <ul class="platform-list">
              <li v-for="(item, i) in platforms" :key="item.name" :style="rowStyle(i)">
                <a class="platform-name" :href="'./library.html?platform=' + encodeURIComponent(item.name)">{{ item.name }}</a>
                <span class="bar-track">
                  <span class="bar-fill" :data-w="item.percent.toFixed(2)" :style="{ width: item.percent.toFixed(2) + '%' }"></span>
                </span>
                <b>{{ item.count }} 款</b>
                <span class="platform-percent">{{ item.percent.toFixed(0) }}%</span>
              </li>
            </ul>
            <p class="panel-note">多平台游戏在各平台分别计数。</p>
          </template>
          <p v-else class="panel-note">暂无游戏平台数据。</p>
        </section>

        <section class="panel">
          <h2 class="panel-title">时长构成</h2>
          <ul class="stat-lines">
            <li v-for="(group, i) in groups" :key="group.label" :style="rowStyle(i)">
              <span>{{ group.label }}</span>
              <b>{{ fmtHours(group.hours) }} h<template v-if="!group.average"> · {{ share(group.hours) }}</template></b>
            </li>
          </ul>
        </section>

        <section class="panel">
          <h2 class="panel-title">评分最高 <span class="panel-sub">TOP 5</span></h2>
          <ol v-if="highest.length" class="rating-list">
            <li v-for="(game, i) in highest" :key="game.id" class="rating-row" :style="rowStyle(i)">
              <span class="rating-rank">{{ rank(i) }}</span>
              <a class="rating-name" :href="links.review(game.id)" :title="game.title">{{ game.title }}</a>
              <span class="rating-score">★ {{ game.rating.toFixed(1) }}</span>
              <span class="rating-hours">{{ fmtHours(game.hours) }} h</span>
            </li>
          </ol>
          <p v-else class="panel-note">示例账户还没有这些游戏的评分记录。</p>
        </section>
      </div>
      <p v-if="count" class="stats-footnote">
        统计范围涵盖游戏库中的 {{ count }} 款游戏、{{ genres.length }} 个类型和 {{ platforms.length }} 个平台；近两周有游玩记录的有 {{ recentCount }} 款。
      </p>
    </div>
  </main>
</template>
