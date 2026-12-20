<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import {
  deleteGameComment, likeGameComment, loadGameComments, onlineMode, openAuth, postGameComment, user,
} from '../../store.js'
import { buildCommentRows, commentCharLength, formatCommentTime, fullCommentTime } from '../../services/comments.js'

const props = defineProps({
  game: { type: Object, required: true },
})

const comments = ref([])
const loading = ref(onlineMode)
const loadError = ref('')
const actionNotice = ref('')
const actionError = ref('')
const rootText = ref('')
const rootBusy = ref(false)
const rootError = ref('')
const replyTo = ref(null)
const replyText = ref('')
const replyBusy = ref(false)
const replyError = ref('')
const busyLike = ref(null)
const busyDelete = ref(null)

const rows = computed(() => buildCommentRows(comments.value))
const total = computed(() => comments.value.length)
const rootLength = computed(() => commentCharLength(rootText.value.trim()))
const replyLength = computed(() => commentCharLength(replyText.value.trim()))
const rootCanSubmit = computed(() => Boolean(user.value) && rootLength.value > 0 && rootLength.value <= 500 && !rootBusy.value)
const replyCanSubmit = computed(() => Boolean(user.value) && replyTo.value != null && replyLength.value > 0 && replyLength.value <= 500 && !replyBusy.value)
const myInitial = computed(() => {
  const name = user.value?.displayName || user.value?.username || ''
  return Array.from(name.trim())[0] || '我'
})

function initial(comment) {
  return Array.from((comment.author?.name || '').trim())[0] || '游'
}

function isOwn(comment) {
  return Boolean(user.value) && String(comment.author.id) === String(user.value.id)
}

async function load({ silent = false } = {}) {
  if (!onlineMode) {
    loading.value = false
    return
  }
  if (!silent) loading.value = true
  loadError.value = ''
  try {
    const data = await loadGameComments(props.game.id)
    comments.value = Array.isArray(data?.comments) ? data.comments : []
  } catch (error) {
    loadError.value = error?.message || '评论加载失败，请稍后重试'
  } finally {
    loading.value = false
  }
}

function requireLogin() {
  if (user.value) return true
  openAuth('login')
  return false
}

async function submitRoot() {
  if (!requireLogin() || !rootCanSubmit.value) return
  rootBusy.value = true
  rootError.value = ''
  actionNotice.value = ''
  actionError.value = ''
  try {
    await postGameComment(props.game.id, rootText.value.trim())
    rootText.value = ''
    actionNotice.value = '评论已发布。'
    await load({ silent: true })
  } catch (error) {
    rootError.value = error?.message || '评论提交失败，请稍后重试'
    if (error?.status === 401) openAuth('login')
  } finally {
    rootBusy.value = false
  }
}

function startReply(row) {
  if (!requireLogin()) return
  actionError.value = ''
  if (replyTo.value === row.comment.id) {
    cancelReply()
    return
  }
  replyTo.value = row.comment.id
  replyText.value = ''
  replyError.value = ''
  nextTick(() => document.getElementById('comment-reply-input')?.focus())
}

function cancelReply() {
  replyTo.value = null
  replyText.value = ''
  replyError.value = ''
}

async function submitReply() {
  if (!requireLogin() || !replyCanSubmit.value || replyTo.value == null) return
  replyBusy.value = true
  replyError.value = ''
  actionNotice.value = ''
  actionError.value = ''
  try {
    await postGameComment(props.game.id, replyText.value.trim(), replyTo.value)
    replyTo.value = null
    replyText.value = ''
    actionNotice.value = '回复已发布。'
    await load({ silent: true })
  } catch (error) {
    replyError.value = error?.message || '回复提交失败，请稍后重试'
    if (error?.status === 401) openAuth('login')
  } finally {
    replyBusy.value = false
  }
}

async function toggleLike(comment) {
  if (!requireLogin() || busyLike.value === comment.id) return
  busyLike.value = comment.id
  actionError.value = ''
  try {
    const result = await likeGameComment(comment.id, !comment.liked)
    comment.liked = Boolean(result.liked)
    comment.likeCount = Number(result.likeCount) || 0
  } catch (error) {
    actionError.value = error?.message || '点赞失败，请稍后重试'
    if (error?.status === 401) openAuth('login')
  } finally {
    if (busyLike.value === comment.id) busyLike.value = null
  }
}

async function removeComment(comment) {
  if (!requireLogin() || busyDelete.value != null) return
  if (!window.confirm('删除这条评论及其下所有回复？删除后无法恢复。')) return
  busyDelete.value = comment.id
  actionError.value = ''
  actionNotice.value = ''
  try {
    await deleteGameComment(comment.id)
    if (replyTo.value === comment.id) cancelReply()
    actionNotice.value = '评论已删除。'
    await load({ silent: true })
  } catch (error) {
    actionError.value = error?.message || '删除失败，请稍后重试'
    if (error?.status === 401) openAuth('login')
  } finally {
    busyDelete.value = null
  }
}

onMounted(() => { load() })
watch(() => props.game.id, () => {
  comments.value = []
  cancelReply()
  rootText.value = ''
  rootError.value = ''
  actionNotice.value = ''
  actionError.value = ''
  load()
})
</script>

<template>
  <section id="comments" class="comments" aria-labelledby="comments-title">
    <header class="comments-head">
      <div>
        <p class="eyebrow" lang="en">PLAYER COMMENTS</p>
        <h2 id="comments-title">玩家评论 <span class="comments-count">{{ total }}</span></h2>
      </div>
      <p class="comments-note">所有登录用户都可以评论；访客可查看。评论和回复都能点赞，作者可删除自己的评论。</p>
    </header>

    <div v-if="!onlineMode" class="comments-offline">
      评论功能仅在线站点可用，离线包不包含账号与评论服务。
    </div>

    <template v-else>
      <div v-if="!user" class="comments-guest">
        <p>登录 / 注册后即可参与评论、回复和点赞。</p>
        <button type="button" class="comment-submit" @click="openAuth('login')">登录后参与评论</button>
      </div>
      <form v-else class="comment-compose" @submit.prevent="submitRoot">
        <div class="comment-avatar" aria-hidden="true">{{ myInitial }}</div>
        <div class="comment-compose-main">
          <label class="comment-compose-label" for="comment-root-input">以 <b>{{ user.displayName || user.username }}</b> 的身份评论</label>
          <textarea id="comment-root-input" v-model="rootText" class="comment-textarea" rows="3" maxlength="500"
                    placeholder="说说你对这款游戏的看法…" :disabled="rootBusy"></textarea>
          <div class="comment-compose-foot">
            <span class="comment-counter" :class="{ over: rootLength > 500 }">{{ rootLength }} / 500</span>
            <button type="submit" class="comment-submit" :disabled="!rootCanSubmit">
              {{ rootBusy ? '发表中…' : '发表评论' }}
            </button>
          </div>
          <p v-if="rootError" class="comment-error" role="alert">{{ rootError }}</p>
        </div>
      </form>

      <p v-if="actionNotice" class="comments-status" role="status">{{ actionNotice }}</p>
      <p v-if="actionError" class="comment-error comments-error" role="alert">{{ actionError }}</p>

      <div v-if="loading" class="comments-loading" role="status">正在加载评论…</div>
      <div v-else-if="loadError" class="comments-load-error" role="alert">
        <p>{{ loadError }}</p>
        <button type="button" class="comment-submit" @click="load()">重新加载</button>
      </div>
      <template v-else>
        <p v-if="!rows.length" class="comments-empty">还没有评论，来写第一条吧。</p>
        <div v-else class="comment-list">
          <article v-for="row in rows" :key="row.comment.id" class="comment-item"
                   :class="{ 'is-reply': row.depth > 0 }"
                   :style="{ '--comment-indent': Math.min(row.depth, 5) }"
                   :data-comment-id="row.comment.id">
            <div class="comment-avatar" aria-hidden="true">{{ initial(row.comment) }}</div>
            <div class="comment-main">
              <div class="comment-bubble">
                <header class="comment-meta">
                  <strong class="comment-author">{{ row.comment.author.name }}</strong>
                  <span v-if="row.depth > 0 && row.replyToName" class="comment-reply-target">回复 @{{ row.replyToName }}</span>
                  <span v-if="isOwn(row.comment)" class="comment-own-tag">我</span>
                  <time class="comment-time" :datetime="row.comment.createdAt" :title="fullCommentTime(row.comment.createdAt)">
                    {{ formatCommentTime(row.comment.createdAt) }}
                  </time>
                </header>
                <p class="comment-text">{{ row.comment.content }}</p>
              </div>
              <div class="comment-actions">
                <button type="button" class="comment-action comment-like" :class="{ active: row.comment.liked }"
                        :aria-pressed="row.comment.liked" :aria-label="(row.comment.liked ? '取消点赞' : '点赞') + row.comment.author.name + '的评论'"
                        :disabled="busyLike === row.comment.id" @click="toggleLike(row.comment)">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true">
                    <path d="M7 10v10H4V10zM7 10l4.3-7.1a1.6 1.6 0 0 1 2.9 1.2L13 9h4.6a2 2 0 0 1 2 2.4l-1.2 6.4A2.2 2.2 0 0 1 16.2 20H7"/>
                  </svg>
                  <span>{{ row.comment.liked ? '已赞' : '赞' }}</span>
                  <b v-if="row.comment.likeCount">{{ row.comment.likeCount }}</b>
                </button>
                <button type="button" class="comment-action" @click="startReply(row)">
                  {{ replyTo === row.comment.id ? '取消回复' : '回复' }}
                </button>
                <button v-if="isOwn(row.comment)" type="button" class="comment-action comment-delete"
                        :disabled="busyDelete != null" @click="removeComment(row.comment)">
                  {{ busyDelete === row.comment.id ? '删除中…' : '删除' }}
                </button>
              </div>
              <form v-if="replyTo === row.comment.id" class="comment-reply-form" @submit.prevent="submitReply">
                <label class="sr-only" for="comment-reply-input">回复 {{ row.comment.author.name }}</label>
                <textarea id="comment-reply-input" v-model="replyText" class="comment-textarea" rows="3" maxlength="500"
                          :placeholder="'回复 @' + row.comment.author.name + '…'" :disabled="replyBusy"></textarea>
                <div class="comment-compose-foot">
                  <span class="comment-counter" :class="{ over: replyLength > 500 }">{{ replyLength }} / 500</span>
                  <div class="comment-form-actions">
                    <button type="button" class="comment-cancel" @click="cancelReply">取消</button>
                    <button type="submit" class="comment-submit" :disabled="!replyCanSubmit">
                      {{ replyBusy ? '发送中…' : '发送回复' }}
                    </button>
                  </div>
                </div>
                <p v-if="replyError" class="comment-error" role="alert">{{ replyError }}</p>
              </form>
            </div>
          </article>
        </div>
      </template>
    </template>
  </section>
</template>
