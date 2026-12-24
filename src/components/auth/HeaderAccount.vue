<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { links, assetRoot, notify, openAuth, openSteam, signOut, user, syncingSteam, syncError } from '../../store.js'
import { portrait } from '../../services/player.js'
import SiteIcon from '../SiteIcon.vue'

const syncLabel = computed(() => syncingSteam.value ? '后台同步中' : syncError.value ? '同步失败' : '已同步')
const host = ref(null)
const open = ref(false)
const trigger = ref(null)
const revealed = ref(false)
const busy = ref(false)
const events = new AbortController()

const displayName = computed(() => user.value?.displayName || user.value?.username || '')
const avatar = computed(() => portrait(user.value?.avatar, assetRoot))
const initial = computed(() => Array.from(displayName.value)[0]?.toUpperCase() || 'U')

function close() {
  open.value = false
  revealed.value = false
}

function toggle() {
  if (open.value) close()
  else open.value = true
}

async function navigate(event) {
  if (!user.value) return
  if (event.key === 'Escape' && open.value) {
    close()
    trigger.value?.focus()
    return
  }
  if (!['ArrowDown', 'ArrowUp'].includes(event.key)) return
  event.preventDefault()
  open.value = true
  await nextTick()
  const items = Array.from(host.value.querySelectorAll('.account-popover button:enabled, .account-popover a'))
  const from = items.indexOf(document.activeElement)
  const next = event.key === 'ArrowDown' ? from + 1 : (from < 0 ? items.length : from) - 1
  items[(next + items.length) % items.length]?.focus()
}

async function logout() {
  if (busy.value) return
  busy.value = true
  try {
    await signOut()
    open.value = false
    notify('已退出登录')
  } catch (error) {
    notify(error?.message || '退出登录失败')
  } finally {
    busy.value = false
  }
}

function outside(event) {
  if (open.value && host.value && !host.value.contains(event.target)) close()
}

watch(user, close)

onMounted(() => {
  const { signal } = events
  document.addEventListener('pointerdown', outside, { signal })
})
onBeforeUnmount(() => events.abort())
</script>

<template>
  <div ref="host" class="header-account" @keydown="navigate"
       @focusout="event => { if (event.relatedTarget && !host.contains(event.relatedTarget)) close() }">
    <button v-if="!user" type="button" class="account-button account-login" aria-haspopup="dialog"
            aria-label="登录或注册账号" @click="openAuth('login')">
      <SiteIcon name="user" />
      <span class="account-label">登录</span>
    </button>

    <template v-else>
      <button type="button" ref="trigger" class="account-button account-signed" :aria-controls="open ? 'account-actions' : undefined"
              :aria-expanded="open" :aria-label="'账户：' + displayName + (user.steamVerified ? '，Steam ' + syncLabel : '')" @click="toggle">
        <i v-if="user.steamVerified" class="sync-lamp" :class="{ busy: syncingSteam, failed: syncError }"
           :title="'Steam · ' + syncLabel" aria-hidden="true"></i>
        <span class="account-avatar" aria-hidden="true"><img v-if="avatar" :src="avatar" alt=""><template v-else>{{ initial }}</template></span>
        <span class="account-label account-name">{{ displayName }}</span>
        <SiteIcon name="chevron" class="account-chevron" />
      </button>

      <div v-if="open" class="account-popover" id="account-actions" role="group" aria-label="账户菜单">
        <div class="account-summary">
          <span class="account-avatar" aria-hidden="true"><img v-if="avatar" :src="avatar" alt=""><template v-else>{{ initial }}</template></span>
          <div>
            <p class="account-popover-name">{{ displayName }}</p>
            <p class="account-popover-id">@{{ user.username }}</p>
          </div>
          <button v-if="user.email || user.steamId" type="button" class="account-reveal" :aria-pressed="revealed"
                  :aria-label="revealed ? '隐藏绑定信息' : '显示绑定信息'" @click="revealed = !revealed">
            <SiteIcon :name="revealed ? 'hidden' : 'eye'" />
          </button>
        </div>
        <dl v-if="user.email || user.steamId" class="account-popover-bind">
          <template v-if="user.email">
            <dt>邮箱</dt>
            <dd>{{ revealed ? user.email : user.email.slice(0, 1) + '•••@•••' }}</dd>
          </template>
          <template v-if="user.steamId">
            <dt>SteamID</dt>
            <dd>{{ revealed ? user.steamId : '•••• •••• ' + user.steamId.slice(-4) }}</dd>
          </template>
        </dl>
        <a class="account-steam" :href="links.profile" @click="close"><SiteIcon name="user" />个人主页</a>
        <a class="account-logout account-security" :href="links.profile + '#security'" @click="close"><SiteIcon name="shield" />账号安全</a>
        <button v-if="user.steamVerified || user.steamId" type="button" class="account-logout account-library" @click="close(); trigger.focus(); openSteam()">
          <SiteIcon name="library" />
          <span>Steam 游戏库</span><small v-if="user.steamVerified" role="status">{{ syncLabel }}</small>
        </button>
        <button type="button" class="account-logout" :disabled="busy" @click="logout">
          <SiteIcon name="logout" />
          <span>{{ busy ? '正在退出…' : '退出登录' }}</span>
        </button>
      </div>
    </template>
  </div>
</template>
