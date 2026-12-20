<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { notify, openAuth, openSteam, signOut, user } from '../../store.js'
import SiteIcon from '../SiteIcon.vue'

const host = ref(null)
const open = ref(false)
const busy = ref(false)
const events = new AbortController()

const displayName = computed(() => user.value?.displayName || user.value?.username || '')
const initial = computed(() => Array.from(displayName.value)[0]?.toUpperCase() || 'U')

function close() { open.value = false }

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

function escape(event) {
  if (event.key === 'Escape' && open.value) close()
}

watch(user, () => { open.value = false })

onMounted(() => {
  const { signal } = events
  document.addEventListener('pointerdown', outside, { signal })
  document.addEventListener('keydown', escape, { signal })
})
onBeforeUnmount(() => events.abort())
</script>

<template>
  <div ref="host" class="header-account">
    <button v-if="!user" type="button" class="account-button account-login" aria-haspopup="dialog"
            aria-label="登录或注册账号" @click="openAuth('login')">
      <SiteIcon name="user" />
      <span class="account-label">登录</span>
    </button>

    <template v-else>
      <button type="button" class="account-button account-signed" aria-haspopup="menu"
              :aria-expanded="open" :aria-label="'账户：' + displayName" @click="open = !open">
        <span class="account-avatar" aria-hidden="true">{{ initial }}</span>
        <span class="account-label account-name">{{ displayName }}</span>
        <SiteIcon name="chevron" class="account-chevron" />
      </button>

      <div v-if="open" class="account-popover" role="menu" aria-label="账户菜单">
        <p class="account-popover-label">已登录</p>
        <p class="account-popover-name">{{ displayName }}</p>
        <p class="account-popover-id">@{{ user.username }}</p>
        <dl v-if="user.email || user.steamId" class="account-popover-bind">
          <template v-if="user.email">
            <dt>邮箱</dt>
            <dd>{{ user.email }}</dd>
          </template>
          <template v-if="user.steamId">
            <dt>SteamID</dt>
            <dd>{{ user.steamId }}</dd>
          </template>
        </dl>
        <button type="button" class="account-steam" role="menuitem" @click="openSteam(); close()">
          <SiteIcon name="library" />
          <span>Steam 游戏库</span>
        </button>
        <button type="button" class="account-logout" role="menuitem" :disabled="busy" @click="logout">
          <SiteIcon name="logout" />
          <span>{{ busy ? '正在退出…' : '退出登录' }}</span>
        </button>
      </div>
    </template>
  </div>
</template>
