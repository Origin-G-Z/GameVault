<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  accountRepository, assetRoot, catalogGames, favorites, games, links, motion, notify,
  closeAuth, openAuth, onlineMode, saveProfile, user,
} from '../store.js'
import { scenes, portrait, milestones } from '../services/player.js'
import { formatCommentTime } from '../services/comments.js'
import SiteIcon from '../components/SiteIcon.vue'
import ProfileEditor from '../components/profile/ProfileEditor.vue'
import ProfileDialog from '../components/profile/ProfileDialog.vue'
import AccountSecurity from '../components/profile/AccountSecurity.vue'
import SteamAchievements from '../components/profile/SteamAchievements.vue'

const views = { overview: '档案总览', medals: '游戏成就', ratings: '评分记录', comments: '评论记录' }
const requestedTab = new URLSearchParams(location.search).get('tab')
const tab = ref(Object.hasOwn(views, requestedTab) ? requestedTab : 'overview')
const badgeDetail = ref(null)
const editor = ref(false)
const security = ref(false)
const purpose = ref('')
const token = ref('')
const status = ref('')
const loading = ref(false)
const error = ref('')
const activity = ref(null)
const records = ref([])
const scene = ref(user.value?.scene || 'frontier')
const name = computed(() => user.value?.displayName || '示例账户')
const avatar = computed(() => portrait(user.value?.avatar, assetRoot))
const sceneNames = Object.keys(scenes)
const playtime = computed(() => Math.round(games.reduce((sum, item) => sum + item.hours, 0) * 10) / 10)
const badges = computed(() => milestones(games, favorites.value.length, activity.value?.ratings || 0, activity.value?.comments || 0))
const medals = computed(() => badges.value.filter(item => item.done).length)
const stats = computed(() => [
  [games.length, '库存游戏'], [playtime.value.toLocaleString('zh-CN'), '游玩小时'],
  [favorites.value.length, '我的收藏'], [medals.value, '档案勋章'],
])
const pool = computed(() => new Map([...catalogGames, ...games].map(item => [item.steamAppId, item])))
const highlights = computed(() => [...games].sort((a,b) => b.hours - a.hours).slice(0,3))
const recordKind = computed(() => tab.value === 'ratings' ? 'ratings' : 'comments')
const busyCover = ref(false)
const displayNumber = computed(() => String(user.value?.id || 0).padStart(6,'0'))
const securityCount = computed(() => Number(user.value?.emailVerified || 0) + Number(user.value?.steamVerified || 0))
const updatedScene = computed(() => scene.value !== user.value?.scene)
const cover = computed(() => portrait(scene.value, assetRoot))
const back = ref(null)
let request = 0
let swipe

function spinBadge(event) {
  if (event.pointerType === 'touch') return
  const coin = event.currentTarget.querySelector('.pf-coin')
  if (coin.getAnimations().length) return
  const timing = { duration: 880, easing: 'cubic-bezier(.32,.08,.28,1)' }
  const spin = motion.play(coin, { transform: ['rotateY(0deg)', 'rotateY(-360deg)'] }, timing)
  if (!spin) return
  // 反光只在各自朝向屏幕的半圈内扫过勋章。
  coin.querySelectorAll('.pf-glint').forEach((glint, side) => {
    const start = side ? .3 : .78
    motion.play(glint, [
      { offset: start, transform: 'translateX(110%)' },
      { offset: start + .2, transform: 'translateX(-110%)' },
      { offset: 1, transform: 'translateX(-110%)' },
    ], timing)
  })
}

async function load(more = false) {
  if (!user.value) return
  const serial = ++request
  const kind = recordKind.value
  loading.value = true
  error.value = ''
  if (!more) records.value = []
  try {
    const data = await accountRepository().activity(kind, records.value.length)
    if (serial !== request) return
    activity.value = data
    records.value.push(...data.items.map(item => {
      const game = pool.value.get(item.appId)
      const anchor = kind === 'ratings' ? '#rating' : '#comment-' + item.id
      return { ...item, game, href: game ? links.review(game.id) + anchor : null }
    }))
  } catch (e) { if (serial === request) error.value = e.message }
  finally { if (serial === request) loading.value = false }
}

function select(key) {
  if (key === tab.value) return
  const old = recordKind.value
  tab.value = key
  const url = new URL(location.href)
  if (key === 'overview') url.searchParams.delete('tab')
  else url.searchParams.set('tab', key)
  history.replaceState(history.state, '', url)
  if (old !== recordKind.value || error.value) load()
}

function rotate(direction) {
  if (busyCover.value) return
  scene.value = sceneNames[(sceneNames.indexOf(scene.value) + direction + sceneNames.length) % sceneNames.length]
}
function beginSwipe(event) {
  swipe = event.isPrimary && event.pointerType === 'touch' && !event.target.closest('button,a')
    ? { x: event.clientX, y: event.clientY } : null
}
function endSwipe(event) {
  if (!swipe || !event.isPrimary) return
  const dx = event.clientX - swipe.x
  const dy = event.clientY - swipe.y
  swipe = null
  if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) rotate(dx < 0 ? 1 : -1)
}
function parallax(event) {
  if (!motion.reduce && event.pointerType === 'mouse') {
    const amount = (event.clientX / innerWidth - 0.5) * 18
    back.value.style.setProperty('--shift', amount + 'px')
  }
}
async function setCover() {
  if (busyCover.value) return
  const { signature, avatar, displayName } = user.value
  busyCover.value = true
  try {
    await saveProfile({ scene: scene.value, signature, avatar, displayName })
    notify('档案封面已更新')
  } catch (e) { notify(e.message) }
  finally { busyCover.value = false }
}
function openSecurity() {
  if (!user.value) return openAuth()
  if (activity.value) refreshSecurity()
  security.value = true
}
async function refreshSecurity() {
  try {
    const data = await accountRepository().activity(recordKind.value, 0)
    activity.value = data
  } catch (e) { notify(e.message) }
}
function closeSecurity() {
  security.value = false
  purpose.value = token.value = status.value = ''
}
function handleLink() {
  const match = location.hash.match(/^#(email|reset)=([\w-]{43})$/)
  if (match || location.hash === '#security') {
    const result = new URLSearchParams(location.search).get('steam')
    history.replaceState(null, '', location.pathname)
    if (!onlineMode) return
    if (match) {
      closeAuth()
      purpose.value = match[1]
      token.value = match[2]
      security.value = true
      return
    }
    const messages = {
      verified: user.value?.steamVerified ? 'Steam 已验证，点击下方按钮同步库存。' : '',
      expired: '验证会话已过期，请重新发起。', cancel: '已取消 Steam 验证。',
      mismatch: '请使用原来绑定的 Steam 账号。', taken: '此 Steam 账号已绑定其他用户。',
      failed: 'Steam 验证未完成，请重试。',
    }
    status.value = Object.hasOwn(messages, result) ? messages[result] : ''
    openSecurity()
  }
}
watch(() => user.value?.scene, value => { if (value) scene.value = value })
onMounted(() => {
  handleLink()
  load()
  window.addEventListener('hashchange', handleLink)
})
onBeforeUnmount(() => window.removeEventListener('hashchange', handleLink))
</script>

<template>
  <main class="player">
    <section ref="back" class="pf-hero" @pointermove="parallax" @pointerdown="beginSwipe" @pointerup="endSwipe" @pointercancel="swipe = null">
      <Transition name="pf-switch">
        <img :key="scene" class="pf-cover" :src="cover" fetchpriority="high" alt="">
      </Transition>
      <div class="pf-reticle" aria-hidden="true"><i></i><i></i></div>
      <div class="frame">
        <header class="pf-rail">
          <h1><SiteIcon name="user" />个人主页</h1><span>PLAYER FILE</span>
          <div class="pf-ruler"></div><b>{{ user ? 'ID' : 'DEMO' }} / {{ displayNumber }}</b>
        </header>
        <div class="pf-identity">
          <div class="pf-id">
            <button type="button" class="pf-avatar" :disabled="!user" aria-label="编辑头像" @click="editor = true">
              <img v-if="avatar" :src="avatar" alt="">
              <template v-else>{{ Array.from(name)[0].toUpperCase() }}</template>
              <SiteIcon v-if="user" name="edit" />
            </button>
            <div>
              <h2 :title="name">{{ name }}</h2>
              <span v-if="user">@{{ user.username }}</span><span v-else>GAMEVAULT / DEMO</span>
            </div>
          </div>
          <p v-if="user?.signature" class="pf-motto">{{ user.signature }}</p>
          <p v-else-if="user" class="pf-motto">{{ user.joinedAt ? '加入于 ' + user.joinedAt.slice(0, 10) : '尚未设置个人签名' }}</p>
          <p v-else class="pf-motto">{{ onlineMode ? '登录后查看自己的游玩记录与成就。' : '离线档案预览 · 个人资料与账号服务仅在线提供。' }}</p>
          <div class="pf-tools">
            <template v-if="user">
              <button class="pf-primary" @click="editor = true"><SiteIcon name="edit" />编辑资料</button>
              <button class="pf-secondary" @click="openSecurity"><SiteIcon name="shield" />账号安全</button>
            </template>
            <button v-else-if="onlineMode" class="pf-primary" @click="openAuth()">登录 / 注册<SiteIcon name="arrow" /></button>
            <a v-else class="pf-primary" :href="links.libraries">探索游戏库<SiteIcon name="arrow" /></a>
          </div>
        </div>
        <div class="pf-bottom">
          <dl><div v-for="[value, label] in stats" :key="label"><dt>{{ label }}</dt><dd>{{ value }}</dd></div></dl>
          <div class="pf-switcher" role="group" aria-label="切换封面"
               @keydown.left.stop.prevent="rotate(-1)" @keydown.right.stop.prevent="rotate(1)">
            <button v-if="user && updatedScene" class="pf-apply" :disabled="busyCover" @click="setCover">{{ busyCover ? '保存中' : '设为封面' }}</button>
            <button aria-label="上一张封面" :disabled="busyCover" @click="rotate(-1)"><SiteIcon name="arrow" /></button>
            <span aria-live="polite"><b>0{{ sceneNames.indexOf(scene) + 1 }}</b>{{ scenes[scene] }}</span>
            <button aria-label="下一张封面" :disabled="busyCover" @click="rotate(1)"><SiteIcon name="arrow" /></button>
          </div>
        </div>
      </div>
    </section>
    <div class="pf-nav">
      <div class="frame" role="group" aria-label="个人主页栏目">
        <button v-for="(label, key, i) in views" :key="key" :aria-pressed="tab === key" @click="select(key)">
          <small>0{{ i + 1 }}</small>{{ label }}
          <b v-if="activity && key in activity">{{ activity[key] }}</b>
        </button>
        <div aria-hidden="true"></div>
      </div>
    </div>

    <div :key="tab" class="frame pf-content">
      <div class="pf-main">
        <section v-if="tab === 'overview'" class="pf-module">
          <header><h2><i></i>最常游玩</h2><a v-if="games.length" :href="links.library">游戏库 ↗</a></header>
          <div v-if="highlights.length" class="pf-highlights">
            <a v-for="(game, i) in highlights" :key="game.id" :href="links.review(game.id)">
              <img :src="game.cover" alt="">
              <span>0{{ i + 1 }}</span><SiteIcon name="arrow" />
              <div><h3>{{ game.title }}</h3><b>{{ game.hours }} <small>小时</small></b></div>
            </a>
          </div>
          <div v-else class="pf-empty">
            <SiteIcon name="library" />连接 Steam 后，游玩时长最高的游戏会出现在这里。
            <button class="pf-primary" @click="openSecurity">{{ user?.steamVerified ? '同步游戏库' : '连接 Steam' }}<SiteIcon name="arrow" /></button>
          </div>
        </section>
        <SteamAchievements v-else-if="tab === 'medals'" @security="openSecurity" />
        <section v-else class="pf-module">
          <header><h2><i></i>{{ views[tab] }}</h2>
            <button v-if="user" class="pf-text" :disabled="loading" @click="load()">刷新 ↻</button>
          </header>
          <component v-for="item in records" :key="item.id ?? item.appId" :is="item.href ? 'a' : 'div'" class="pf-record" :href="item.href">
            <img v-if="item.game" :src="item.game.cover" alt="">
            <div><b>{{ item.game?.title || 'Steam / ' + item.appId }}</b>
              <p v-if="item.content">{{ item.content }}</p>
              <small>{{ formatCommentTime(item.time) }} {{ item.parentId ? ' · 回复' : '' }}</small>
            </div>
            <strong v-if="tab === 'ratings'">{{ Number(item.score).toFixed(1) }}</strong>
            <span v-else><SiteIcon name="like" />{{ item.likes }}</span>
            <SiteIcon v-if="item.href" name="arrow" />
          </component>
          <div v-if="!records.length && !loading && !error" class="pf-empty">
            <SiteIcon :name="tab === 'ratings' ? 'featured' : 'comment'" />
            {{ user ? '暂无' + views[tab] : onlineMode ? '登录后可查看个人记录' : '个人记录仅在线提供' }}
            <a class="pf-secondary" :href="user ? links.catalog : links.library">浏览游戏 ↗</a>
          </div>
          <p v-if="loading" role="status">正在读取记录…</p>
          <button v-else-if="!error && records.length < activity?.[tab]" class="pf-secondary" @click="load(true)">查看更多 ↓</button>
        </section>
        <div v-if="error" class="pf-error" role="alert">{{ error }} <button class="pf-text" @click="load()">重试</button></div>
      </div>
      <aside class="pf-aside">
        <section class="pf-module pf-badges">
          <header><h2><i></i>档案勋章</h2><strong>{{ medals }} <small>/ {{ badges.length }}</small></strong></header>
          <div class="pf-rack">
            <button type="button" v-for="badge in badges" :key="badge.title" :class="{ earned: badge.done }"
                 aria-haspopup="dialog" @pointerenter="spinBadge" @click="badgeDetail = badge"
                 :aria-label="badge.title + ' ' + badge.label + ' ' + badge.value + '/' + badge.total">
              <span class="pf-coin" aria-hidden="true">
                <span v-for="face in 2" :key="face" class="pf-hex">
                  <SiteIcon :name="badge.icon" /><span class="pf-glint"></span>
                </span>
                <i v-for="edge in 6" :key="'edge' + edge"></i>
              </span>
              <b>{{ badge.title }}</b>
              <small>{{ badge.label }} {{ badge.done ? '✓' : badge.value + '/' + badge.total }}</small>
            </button>
          </div>
        </section>
        <button v-if="user" class="pf-safe" @click="openSecurity">
          <SiteIcon name="shield" />身份验证 <b>{{ securityCount }} / 2</b><SiteIcon name="arrow" />
        </button>
      </aside>
    </div>
    <ProfileDialog v-if="badgeDetail" :title="badgeDetail.title" @close="badgeDetail = null">
      <div class="pf-form pf-award" :class="{ earned: badgeDetail.done }">
        <div class="pf-hex"><SiteIcon :name="badgeDetail.icon" /></div>
        <b>{{ badgeDetail.done ? '已解锁' : '未解锁' }}</b>
        <div>{{ badgeDetail.label }}　{{ badgeDetail.value }} / {{ badgeDetail.total }}
          <progress :max="badgeDetail.total" :value="Math.min(badgeDetail.value, badgeDetail.total)" :aria-label="badgeDetail.label"></progress>
        </div>
        <button class="pf-primary" @click="badgeDetail = null">返回档案</button>
      </div>
    </ProfileDialog>
    <ProfileEditor v-if="editor && user" :scene="scene" @close="editor = false" />
    <AccountSecurity v-if="security" :key="purpose" :purpose="purpose" :token="token" :activity="activity" :status="status"
                     @close="closeSecurity" @refresh="refreshSecurity" />
  </main>
</template>
