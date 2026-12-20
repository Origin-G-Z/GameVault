<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import {
  deleteGameComment, likeGameComment, loadGameComments, motion, notify, onlineMode, openAuth,
  postGameComment, resumeAfterLogin, user,
} from '../../store.js'
import {
  buildCommentRows, visibleCommentRows, formatCommentTime, fullCommentTime, MAX_REPLY_DEPTH,
} from '../../services/comments.js'
import CommentComposer from './CommentComposer.vue'
import SiteIcon from '../SiteIcon.vue'

const props = defineProps({ game: { type: Object, required: true } })
const emit = defineEmits(['count'])
const comments = ref([])
const loading = ref(onlineMode)
const loadError = ref('')
const orders = { newest: '最新', popular: '最热', oldest: '最早' }
const order = ref('newest')
const collapsed = reactive(new Set())
const replyTo = ref(null)
const drafts = reactive({ root: '' })
const errors = reactive({})
const posting = ref(null)
const liking = reactive(new Set())
const likeErrors = reactive({})
const deleteDialog = ref(null)
const toDelete = ref(null)
const deleting = ref(false)
const deleteError = ref('')
const now = ref(Date.now())
let timer

const rows = computed(() => buildCommentRows(comments.value, order.value))
const visible = computed(() => visibleCommentRows(rows.value, collapsed))
const topics = computed(() => rows.value.filter(row => !row.depth))
const participants = computed(() => new Set(comments.value.map(c => String(c.author.id))).size)
const ready = computed(() => !loading.value && !loadError.value && onlineMode)
const own = author => user.value && String(author.id) === user.value.id
const rowEl = id => document.querySelector(`[data-comment-id="${id}"]`)

function focusAt(el) {
  if (!el) return
  el.focus({ preventScroll: true })
  el.scrollIntoView({ block: 'nearest', behavior: motion.reduce ? 'instant' : 'smooth' })
}

function login(action = 'write', id = null, mode = 'login') {
  const target = { section: 'comments', action, id }
  // 过期后只给原账号恢复本页草稿，绝不重放提交、点赞或删除。
  if (user.value) Object.assign(target, { owner: user.value.id, drafts: { ...drafts } })
  openAuth(mode, target)
}

function write() {
  if (!user.value) return login()
  focusAt(document.getElementById('comment-root-input'))
}

async function reply(id) {
  if (!user.value) return login('reply', id)
  replyTo.value = replyTo.value === id ? null : id
  await nextTick()
  focusAt(replyTo.value ? document.getElementById('comment-reply-input') : rowEl(id)?.querySelector('.comment-reply'))
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    const data = await loadGameComments(props.game.id)
    comments.value = data.comments
    emit('count', comments.value.length)
  } catch (error) {
    loadError.value = error?.message || '评论加载失败，请稍后重试'
    return
  } finally {
    loading.value = false
  }
  const target = resumeAfterLogin.value
  const anchor = location.hash.match(/^#comment-(\d+)$/)
  if (anchor && !target) {
    await nextTick()
    const item = rowEl(Number(anchor[1]))
    focusAt(item || document.getElementById('comments'))
    if (item) motion.play(item, [{ backgroundColor: 'var(--soft)' }, { backgroundColor: 'var(--panel)' }], { duration: 1800 })
    else notify('这条评论已不存在')
  }
  if (target?.section !== 'comments' || !user.value) return
  resumeAfterLogin.value = null
  if (target.owner === user.value.id) Object.assign(drafts, target.drafts)
  await nextTick()
  if (target.action === 'write') write()
  else if (target.id && !rowEl(target.id)) notify('这条评论已不存在')
  else if (target.action === 'reply') reply(target.id)
  else if (['like', 'delete'].includes(target.action)) focusAt(rowEl(target.id)?.querySelector('.comment-' + target.action))
}

async function publish(content, parentId = null) {
  if (posting.value !== null) return
  const key = parentId ?? 'root'
  posting.value = key
  delete errors[key]
  try {
    const { id } = await postGameComment(props.game.id, content, parentId)
    now.value = Date.now()
    comments.value.push({
      id, parentId, content, createdAt: new Date(now.value).toISOString(),
      author: { id: user.value.id, name: user.value.displayName }, liked: false, likeCount: 0,
    })
    emit('count', comments.value.length)
    drafts[key] = ''
    if (parentId !== null) {
      replyTo.value = null
      collapsed.delete(parentId)
    }
    await nextTick()
    const item = rowEl(id)
    focusAt(item)
    motion.play(item, [{ backgroundColor: 'var(--soft)' }, { backgroundColor: 'var(--panel)' }], { duration: 1500 })
    notify(parentId === null ? '评论已发布' : '回复已发送')
  } catch (error) {
    errors[key] = error?.message || '未能发送，请重试'
    if (error?.status === 401) login(parentId === null ? 'write' : 'reply', parentId)
  } finally {
    posting.value = null
  }
}

async function like(comment) {
  const { id, liked, likeCount } = comment
  if (!user.value) return login('like', id)
  if (liking.has(id)) return
  liking.add(id)
  delete likeErrors[id]
  comment.liked = !liked
  comment.likeCount = Math.max(0, likeCount + (liked ? -1 : 1))
  try {
    const result = await likeGameComment(id, !liked)
    comment.liked = result.liked
    comment.likeCount = result.likeCount
  } catch (error) {
    Object.assign(comment, { liked, likeCount })
    likeErrors[id] = error?.message || '点赞失败，请重试'
    if (error?.status === 401) login('like', id)
  } finally {
    liking.delete(id)
  }
}

function fold(row) {
  const id = row.comment.id
  if (collapsed.delete(id)) return
  collapsed.add(id)
  if (!visible.value.some(item => item.comment.id === replyTo.value)) replyTo.value = null
}

async function confirmDelete(row) {
  toDelete.value = row
  deleteError.value = ''
  await nextTick()
  deleteDialog.value.showModal()
  document.dispatchEvent(new Event('gv-overlay'))
}

async function remove() {
  if (deleting.value) return
  const { id, parentId } = toDelete.value.comment
  deleting.value = true
  try {
    const { deletedIds } = await deleteGameComment(id)
    const removed = new Set(deletedIds)
    if (removed.has(replyTo.value)) replyTo.value = null
    for (const key of removed) {
      delete drafts[key]
      delete errors[key]
      delete likeErrors[key]
      collapsed.delete(key)
    }
    comments.value = comments.value.filter(c => !removed.has(c.id))
    emit('count', comments.value.length)
    deleteDialog.value.close()
    await nextTick()
    focusAt(rowEl(parentId) || document.getElementById('comments'))
    notify(deletedIds.length > 1 ? `已删除评论及 ${deletedIds.length - 1} 条回复` : '评论已删除')
  } catch (error) {
    deleteError.value = error?.message || '删除失败，请稍后重试'
    if (error?.status === 401) {
      deleteDialog.value.close()
      login('delete', id)
    }
  } finally {
    deleting.value = false
  }
}

onMounted(() => {
  if (!onlineMode) return
  load()
  timer = setInterval(() => { now.value = Date.now() }, 60000)
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <section id="comments" class="comments" tabindex="-1" aria-labelledby="comments-title">
    <div class="comments-main">
      <header class="comments-head">
        <div>
          <p class="eyebrow" lang="en">PLAYER COMMENTS</p>
          <h2 id="comments-title">玩家评论 <span v-if="ready" class="comments-count">{{ comments.length }}</span></h2>
        </div>
        <div v-if="ready && topics.length > 1" class="comments-sort" role="group" aria-label="话题排序">
          <button v-for="(label, value) in orders" :key="value" type="button" :aria-pressed="order === value"
                  :title="value === 'popular' ? '按主评论获赞数排序' : undefined" @click="order = value">{{ label }}</button>
        </div>
      </header>

      <div v-if="!onlineMode" class="comments-state">
        <SiteIcon name="comment" />离线版不含评论，请在在线站点查看和参与讨论。
      </div>
      <div v-else-if="loading" class="comments-loading" role="status" aria-label="正在加载评论">
        <i></i><i></i>
      </div>
      <div v-else-if="loadError" class="comments-state" role="alert">
        {{ loadError }}<button type="button" class="comment-submit" @click="load">重新加载</button>
      </div>
      <template v-else>
        <div v-if="!user" class="comments-guest">
          <SiteIcon name="comment" />
          <strong>登录后参与讨论</strong>
          <button type="button" class="comment-cancel" @click="login('write', null, 'register')">注册</button>
          <button type="button" class="comment-submit" @click="login()">登录 <SiteIcon name="arrow" /></button>
        </div>
        <CommentComposer v-else v-model="drafts.root" :busy="posting === 'root'" :error="errors.root"
                         :blocked="posting != null" @update:model-value="delete errors.root" @submit="publish" />
        <p v-if="!comments.length" class="comments-state">还没有评论，来分享第一条游戏体验吧。</p>
        <div v-else class="comment-list">
          <article v-for="row in visible" :key="row.comment.id" tabindex="-1" class="comment-item"
                   :class="{ 'is-reply': row.depth }" :style="{ '--depth': Math.min(row.depth, 3) }"
                   :data-comment-id="row.comment.id">
            <div class="comment-avatar" :class="{ own: own(row.comment.author) }" aria-hidden="true">
              {{ Array.from(row.comment.author.name)[0].toUpperCase() }}
            </div>
            <div class="comment-main">
              <header class="comment-meta">
                <strong>{{ row.comment.author.name }}</strong>
                <span v-if="own(row.comment.author)" class="comment-own-tag">我</span>
                <span v-if="row.replyToName" class="comment-target"><SiteIcon name="reply" />{{ row.replyToName }}</span>
                <time :datetime="row.comment.createdAt" :title="fullCommentTime(row.comment.createdAt)">
                  {{ formatCommentTime(row.comment.createdAt, now) }}
                </time>
              </header>
              <p class="comment-text">{{ row.comment.content }}</p>
              <div class="comment-actions">
                <button type="button" class="comment-action comment-like" :aria-pressed="row.comment.liked"
                        :aria-label="(row.comment.liked ? '取消点赞' : '点赞') + row.comment.author.name + '的评论，' + row.comment.likeCount + ' 个赞'"
                        :aria-disabled="liking.has(row.comment.id)" @click="like(row.comment)">
                  <SiteIcon name="like" />{{ row.comment.likeCount || '赞' }}
                </button>
                <button v-if="row.depth < MAX_REPLY_DEPTH" type="button" class="comment-action comment-reply"
                        :aria-expanded="replyTo === row.comment.id" :disabled="posting != null" @click="reply(row.comment.id)">
                  <SiteIcon name="reply" />{{ replyTo === row.comment.id ? '收起' : drafts[row.comment.id] ? '继续回复' : '回复' }}
                </button>
                <span v-else class="comment-limit">已达回复上限</span>
                <button v-if="!row.depth && row.replyCount" type="button" class="comment-action comment-fold"
                        :disabled="posting != null" :aria-expanded="!collapsed.has(row.comment.id)" @click="fold(row)">
                  <SiteIcon name="chevron" />{{ collapsed.has(row.comment.id) ? '展开' : '收起' }} {{ row.replyCount }} 条回复
                </button>
                <button v-if="own(row.comment.author)" type="button" class="comment-action comment-delete" :disabled="posting != null"
                        aria-label="删除评论" aria-haspopup="dialog" @click="confirmDelete(row)">
                  <SiteIcon name="delete" /><span>删除</span>
                </button>
              </div>
              <p v-if="likeErrors[row.comment.id]" class="comment-error" role="alert">{{ likeErrors[row.comment.id] }}</p>
              <CommentComposer v-if="replyTo === row.comment.id" v-model="drafts[row.comment.id]" :reply-to="row.comment.author.name"
                               :busy="posting === row.comment.id" :blocked="posting != null" :error="errors[row.comment.id]"
                               @update:model-value="delete errors[row.comment.id]" @cancel="reply(row.comment.id)"
                               @submit="publish($event, row.comment.id)" />
            </div>
          </article>
        </div>
      </template>
    </div>

    <aside v-if="ready" class="comments-aside" aria-label="本作讨论概况">
      <div class="comments-game">
        <img :src="game.cover" alt="" loading="lazy">
        <span lang="en">DISCUSSION</span>
        <strong>{{ game.title }}</strong>
      </div>
      <dl>
        <div><dt>话题</dt><dd>{{ topics.length }}</dd></div>
        <div><dt>回复</dt><dd>{{ comments.length - topics.length }}</dd></div>
        <div><dt>玩家</dt><dd>{{ participants }}</dd></div>
      </dl>
      <button type="button" class="comment-write" @click="write"><SiteIcon name="comment" />写评论<SiteIcon name="arrow" /></button>
    </aside>
    <Teleport to="body">
      <dialog ref="deleteDialog" class="comment-confirm" role="alertdialog" aria-labelledby="delete-title"
              aria-describedby="delete-info" @cancel="deleting && $event.preventDefault()" @close="toDelete = null">
        <template v-if="toDelete">
          <h3 id="delete-title"><SiteIcon name="delete" />删除这条评论？</h3>
          <blockquote>{{ toDelete.comment.content }}</blockquote>
          <p id="delete-info">所有下级回复也会被删除<span v-if="toDelete.replyCount">（当前 {{ toDelete.replyCount }} 条）</span>，无法恢复。</p>
          <p v-if="deleteError" class="comment-error" role="alert">{{ deleteError }}</p>
          <div>
            <button type="button" class="comment-cancel" autofocus :disabled="deleting" @click="deleteDialog.close()">取消</button>
            <button type="button" class="comment-submit" :disabled="deleting" @click="remove">{{ deleting ? '删除中…' : '确认删除' }}</button>
          </div>
        </template>
      </dialog>
    </Teleport>
  </section>
</template>
