<script setup>
import { computed, ref, watch } from 'vue'
import { games, user, accountRepository } from '../../store.js'
import FilterSelect from '../FilterSelect.vue'
import SiteIcon from '../SiteIcon.vue'

defineEmits(['security'])
const gameOptions = computed(() => games.map(game => ({
  value: game.id, label: game.title, keywords: [game.en, game.steamAppId].join(' '),
})))
const gameId = ref(games[0]?.id)
const selected = computed(() => games.find(game => game.id === gameId.value))
const loading = ref(false)
const error = ref('')
const list = ref(null)
const unlocked = computed(() => list.value?.filter(item => item.unlocked) || [])
const filter = ref('all')
const shown = ref(12)
const filtered = computed(() => filter.value === 'all' ? list.value : list.value.filter(item => item.unlocked === (filter.value === 'unlocked')))
const cache = new Map()
watch(gameOptions, options => {
  if (selected.value) return
  gameId.value = options[0]?.value
  list.value = null
})
async function load() {
  const id = selected.value.steamAppId
  loading.value = true
  error.value = ''
  shown.value = 12
  filter.value = 'all'
  try {
    if (!cache.has(id)) cache.set(id, await accountRepository().achievements(id))
    if (selected.value?.steamAppId !== id) return
    list.value = cache.get(id).sort((a,b) => b.unlocked - a.unlocked || b.time - a.time)
  } catch (e) { error.value = e.message }
  finally { loading.value = false }
}
</script>

<template>
  <section class="pf-module">
    <h2><i></i>Steam 游戏成就</h2>
    <div v-if="!user?.steamVerified || !games.length" class="pf-empty">
      <SiteIcon name="medal" />完成 Steam 验证并同步库存后，可按游戏查看解锁记录。
      <button v-if="user" class="pf-secondary" @click="$emit('security')">账号安全 ↗</button>
    </div>
    <template v-else>
      <div class="pf-achieve-pick">
        <img :src="selected.cover" alt="">
        <div>
          <FilterSelect v-model="gameId" :options="gameOptions" label="选择游戏" icon="library" searchable
                        :disabled="loading" @change="list = null; load()" />
          <template v-if="list">
            <b>已解锁 {{ unlocked.length }} / {{ list.length }}</b>
            <progress :max="list.length || 1" :value="unlocked.length" aria-label="游戏成就进度"></progress>
          </template>
        </div>
        <button v-if="!list" class="pf-primary" :disabled="loading" @click="load">{{ loading ? '读取中…' : '读取成就' }}</button>
      </div>
      <p v-if="error" class="pf-error" role="alert">{{ error }}</p>
      <template v-if="list">
        <div class="pf-tools pf-achievement-filters" role="group" aria-label="成就状态">
          <button v-for="(label, name) in { all: '全部', unlocked: '已解锁', locked: '未解锁' }" :key="name"
                  class="pf-secondary" :aria-pressed="filter === name" @click="filter = name; shown = 12">{{ label }}
            <span>{{ name === 'all' ? list.length : name === 'unlocked' ? unlocked.length : list.length - unlocked.length }}</span>
          </button>
        </div>
        <div v-for="item in filtered.slice(0, shown)" :key="item.name" class="pf-check">
          <SiteIcon :name="item.unlocked ? 'medal' : 'lock'" />
          <div><b>{{ item.name }}</b><small>{{ item.description }}</small></div>
          <small>{{ item.time ? new Date(item.time * 1000).toLocaleDateString('zh-CN') : item.unlocked ? '已解锁' : '未解锁' }}</small>
        </div>
        <p v-if="!filtered.length" class="pf-empty">暂无对应成就</p>
        <button v-if="filtered.length > shown" class="pf-secondary" @click="shown += 12">更多成就 ↓</button>
      </template>
    </template>
  </section>
</template>
