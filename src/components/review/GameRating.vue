<script setup>
import { computed, ref, watch } from 'vue'
import { clearGameRating, onlineMode, openAuth, rateGame, user } from '../../store.js'

const props = defineProps({
  game: { type: Object, required: true },
  rating: { type: Number, default: null },
  ratingCount: { type: Number, default: 0 },
  myRating: { type: Number, default: null },
  canRate: { type: Boolean, default: true },
})
const emit = defineEmits(['updated'])

const DEFAULT_SCORE = 8
const selected = ref(props.myRating ?? DEFAULT_SCORE)
const busy = ref(false)
const removing = ref(false)
const error = ref('')
const message = ref('')

const averageText = computed(() => props.rating == null ? '—' : Number(props.rating).toFixed(1))
const scoreText = computed(() => Number(selected.value).toFixed(1))
const changed = computed(() => props.myRating == null || Number(selected.value) !== Number(props.myRating))
const canSubmit = computed(() => Boolean(user.value) && changed.value && !busy.value && !removing.value)

watch(() => props.myRating, value => {
  if (value != null) selected.value = Number(value)
  else if (!busy.value && !removing.value) selected.value = DEFAULT_SCORE
})

function onInput(event) {
  selected.value = Number(event.target.value)
  error.value = ''
  message.value = ''
}

async function submit() {
  if (!user.value) {
    openAuth('login', { section: 'rating' })
    return
  }
  if (!canSubmit.value) return
  busy.value = true
  error.value = ''
  message.value = ''
  try {
    const result = await rateGame(props.game.id, Number(selected.value))
    emit('updated', result)
    message.value = '评分已提交，显示的是所有用户评分的平均分。'
  } catch (failure) {
    error.value = failure?.message || '评分提交失败，请稍后重试'
    if (failure?.status === 401) openAuth('login', { section: 'rating' })
  } finally {
    busy.value = false
  }
}

async function clearMine() {
  if (!user.value || props.myRating == null || busy.value || removing.value) return
  removing.value = true
  error.value = ''
  message.value = ''
  try {
    const result = await clearGameRating(props.game.id)
    emit('updated', result)
    selected.value = DEFAULT_SCORE
    message.value = '已清除我的评分。'
  } catch (failure) {
    error.value = failure?.message || '清除评分失败，请稍后重试'
    if (failure?.status === 401) openAuth('login', { section: 'rating' })
  } finally {
    removing.value = false
  }
}
</script>

<template>
  <section id="rating" class="rating-panel" aria-labelledby="rating-panel-title">
    <div class="rating-panel-head">
      <p class="eyebrow" lang="en">COMMUNITY RATING</p>
      <h2 id="rating-panel-title">用户评分</h2>
      <p>所有用户评分的平均分；示例账户的初始评分也计作一票。</p>
    </div>

    <div class="rating-panel-average" :aria-label="rating == null ? '暂无评分' : '用户平均评分 ' + averageText + ' 分，共 ' + ratingCount + ' 份评分'">
      <strong>{{ averageText }}</strong>
      <span>/ 10</span>
      <small>{{ ratingCount ? '共 ' + ratingCount + ' 份评分' : '暂无评分' }}</small>
    </div>

    <div v-if="user && !canRate" class="rating-panel-control rating-guest">
      <p>这款游戏不在你的 Steam 库存中，暂不能评分；评分仅对自己的 Steam 库存游戏开放。你仍可以在页面底部的玩家评论区留言。</p>
    </div>
    <div v-else-if="user" class="rating-panel-control">
      <div class="rating-control-head">
        <span class="rating-mine-label">我的评分</span>
        <strong v-if="myRating != null" class="rating-mine-value">{{ Number(myRating).toFixed(1) }}<small> / 10</small></strong>
        <span v-else class="rating-mine-empty">尚未评分</span>
      </div>
      <div class="rating-slider-row">
        <span aria-hidden="true">0</span>
        <input id="game-rating-input" :value="selected" class="rating-slider" type="range"
               min="0" max="10" step="0.5" :disabled="busy || removing"
               aria-label="我的评分，0 到 10 分，0.5 分一档"
               :aria-valuetext="scoreText + ' 分'" @input="onInput">
        <span aria-hidden="true">10</span>
        <output class="rating-picked" for="game-rating-input">{{ scoreText }}<small> 分</small></output>
      </div>
      <div class="rating-actions">
        <button type="button" class="rating-submit" :disabled="!canSubmit" @click="submit">
          {{ busy ? '正在提交…' : myRating == null ? '提交 ' + scoreText + ' 分' : changed ? '更新为 ' + scoreText + ' 分' : '已评分 ' + Number(myRating).toFixed(1) + ' 分' }}
        </button>
        <button v-if="myRating != null" type="button" class="rating-clear" :disabled="busy || removing" @click="clearMine">
          {{ removing ? '正在清除…' : '清除我的评分' }}
        </button>
        <span v-if="message" class="rating-message" role="status">{{ message }}</span>
      </div>
      <p v-if="error" class="rating-error" role="alert">{{ error }}</p>
    </div>

    <div v-else-if="onlineMode" class="rating-panel-control rating-guest">
      <p>登录 / 注册后即可为这款游戏评分，每人每个游戏一票，可随时修改。</p>
      <button type="button" class="rating-submit" @click="openAuth('login', { section: 'rating' })">登录后评分</button>
    </div>
    <div v-else class="rating-panel-control rating-guest"><p>离线浏览时展示内置评分。在线版可提交或修改自己的评分。</p></div>
  </section>
</template>
