<script setup>
import { computed, ref, watch } from 'vue'
import { notify, signIn, signUp } from '../../store.js'

const props = defineProps({
  initialMode: { type: String, default: 'login' },
})
const emit = defineEmits(['success'])

const mode = ref(props.initialMode === 'register' ? 'register' : 'login')
const username = ref('')
const displayName = ref('')
const password = ref('')
const confirmPassword = ref('')
const busy = ref(false)
const errorMessage = ref('')
const isRegister = computed(() => mode.value === 'register')

watch(() => props.initialMode, value => {
  if (value === 'login' || value === 'register') mode.value = value
})

function switchMode(next) {
  if (busy.value || next === mode.value) return
  mode.value = next
  errorMessage.value = ''
  password.value = ''
  confirmPassword.value = ''
}

function validate() {
  const name = username.value.trim()
  if (!name) return '请输入用户名'
  if (isRegister.value && !/^[a-zA-Z0-9_\u4e00-\u9fff]{2,24}$/.test(name)) {
    return '用户名需为 2–24 位字母、数字、下划线或中文'
  }
  if (!password.value) return '请输入密码'
  if (password.value.length > 128) return '密码不能超过 128 位'
  if (isRegister.value) {
    if (password.value.length < 8) return '密码至少 8 位'
    if (password.value !== confirmPassword.value) return '两次输入的密码不一致'
    if (displayName.value.trim().length > 32) return '显示名称最多 32 个字符'
  }
  return ''
}

async function submit() {
  if (busy.value) return
  errorMessage.value = validate()
  if (errorMessage.value) return
  busy.value = true
  try {
    const account = isRegister.value
      ? await signUp({
          username: username.value.trim(),
          password: password.value,
          displayName: displayName.value.trim(),
        })
      : await signIn({ username: username.value.trim(), password: password.value })
    password.value = ''
    confirmPassword.value = ''
    const label = account?.displayName || account?.username || username.value.trim()
    notify(isRegister.value ? `注册成功，已登录为 ${label}` : `欢迎回来，${label}`)
    emit('success', account)
  } catch (error) {
    errorMessage.value = error?.message || '操作失败，请稍后重试'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form class="auth-form" novalidate @submit.prevent="submit">
    <div class="auth-tabs" role="group" aria-label="登录或注册">
      <button type="button" class="auth-tab" :class="{ active: !isRegister }" :aria-pressed="!isRegister"
              :disabled="busy" @click="switchMode('login')">登录</button>
      <button type="button" class="auth-tab" :class="{ active: isRegister }" :aria-pressed="isRegister"
              :disabled="busy" @click="switchMode('register')">注册</button>
    </div>

    <label class="auth-field">
      <span>用户名</span>
      <input v-model="username" name="username" type="text" autocomplete="username" maxlength="24"
             placeholder="2–24 位字母、数字、下划线或中文" required :disabled="busy">
    </label>

    <label v-if="isRegister" class="auth-field">
      <span>显示名称 <small>可选</small></span>
      <input v-model="displayName" name="displayName" type="text" autocomplete="nickname" maxlength="32"
             placeholder="显示在页头，默认与用户名相同" :disabled="busy">
    </label>

    <label class="auth-field">
      <span>密码</span>
      <input v-model="password" name="password" type="password"
             :autocomplete="isRegister ? 'new-password' : 'current-password'"
             maxlength="128" :placeholder="isRegister ? '至少 8 位' : '输入密码'" required :disabled="busy">
    </label>

    <label v-if="isRegister" class="auth-field">
      <span>确认密码</span>
      <input v-model="confirmPassword" name="confirmPassword" type="password" autocomplete="new-password"
             maxlength="128" placeholder="再次输入密码" required :disabled="busy">
    </label>

    <p v-if="errorMessage" class="auth-error" role="alert">{{ errorMessage }}</p>
    <p v-else-if="isRegister" class="auth-note">注册成功会直接登录，新账号从空收藏开始。</p>
    <p v-else class="auth-note">登录后才会显示游玩足迹；收藏与最近浏览会保存到你的账号。</p>

    <button class="auth-submit" type="submit" :disabled="busy">
      <span>{{ busy ? '正在验证…' : isRegister ? '注册并登录' : '登录' }}</span>
      <span aria-hidden="true">→</span>
    </button>
    <p class="auth-privacy">会话使用 HttpOnly Cookie，账号与个人记录存储在本站 MySQL 数据库中。</p>
  </form>
</template>
