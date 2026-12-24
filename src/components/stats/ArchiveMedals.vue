<script setup>
import { computed, ref } from 'vue'
import { user, favorites, games, links, accountRepository } from '../../store.js'
import { milestones } from '../../services/player.js'
import SiteIcon from '../SiteIcon.vue'

const activity = ref(null)
const failed = ref(false)
const selected = ref(null)
const badges = computed(() => milestones(games, favorites.value.length, activity.value?.ratings || 0, activity.value?.comments || 0))
const unlocked = computed(() => badges.value.filter(badge => badge.done).length)
async function load() {
  failed.value = false
  try {
    activity.value = await accountRepository().activity('ratings', 0)
  } catch { failed.value = true }
}
if (user.value) load()
</script>

<template>
  <section class="panel archive-medals">
    <div class="panel-heading">
      <h2>档案勋章</h2>
      <a :href="links.profile">个人主页 ↗</a>
    </div>
    <div v-if="failed" class="trend-state">勋章记录加载失败 <button @click="load">重试 ↗</button></div>
    <div v-else-if="user && !activity" class="trend-state">正在读取勋章…</div>
    <template v-else>
      <div class="stats-medals" @mouseleave="selected = null">
        <button v-for="(badge, index) in badges" :key="badge.title" :class="{ earned: badge.done }"
                :aria-label="badge.title + ' ' + badge.label + ' ' + badge.value + '/' + badge.total"
                @mouseenter="selected = index" @focus="selected = index" @blur="selected = null" @click="selected = index">
          <span><SiteIcon :name="badge.icon" /></span>
        </button>
      </div>
      <div class="stats-medal-info">
        <template v-if="selected != null">
          <span>{{ badges[selected].title }} · {{ badges[selected].label }}</span>
          <b>{{ badges[selected].done ? '已解锁' : badges[selected].value + ' / ' + badges[selected].total }}</b>
        </template>
        <template v-else><span>{{ user ? '解锁进度' : '示例解锁进度' }}</span><b>{{ unlocked }} / {{ badges.length }}</b></template>
      </div>
      <div class="bar-track"><span class="bar-fill" :style="{ width: 100 * unlocked / badges.length + '%' }"></span></div>
    </template>
  </section>
</template>
