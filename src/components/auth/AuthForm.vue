<script setup>
import { computed, nextTick, reactive, ref, useId } from 'vue'
import { signIn, signUp } from '../../store.js'
import { normalizeEmail, normalizeSteamId, validateAuthField } from '../../services/identity.js'
import SiteIcon from '../SiteIcon.vue'

const emit = defineEmits(['busy'])
const mode = defineModel('mode', { default: 'login' })
const form = ref(null)
const prefix = useId()
const register = computed(() => mode.value === 'register')
const busy = ref(false)
const caps = ref(false)
const help = ref(false)
const reveal = reactive({})
const errorMessage = ref('')
const errors = reactive({})
const values = reactive({ username: '', displayName: '', email: '', steamId: '', password: '', confirmPassword: '' })
const steam = computed(() => normalizeSteamId(values.steamId))
const fields = computed(() => [
  { key: 'username', label: '用户名', icon: 'user', auto: 'username', max: 24, placeholder: register.value ? '2–24 位中英文、数字或 _' : '输入用户名', half: register.value },
  ...(register.value ? [
    { key: 'displayName', label: '显示名称', icon: 'id', auto: 'nickname', max: 32, placeholder: '默认使用用户名', half: true, optional: true },
    { key: 'email', label: '邮箱', icon: 'mail', auto: 'email', max: 254, placeholder: 'you@example.com', type: 'email' },
    { key: 'steamId', label: 'SteamID', icon: 'tag', auto: 'off', max: 256, placeholder: '17 位 SteamID64 或数字资料链接' },
  ] : []),
  { key: 'password', label: '密码', icon: 'lock', auto: register.value ? 'new-password' : 'current-password', max: 128, placeholder: register.value ? '至少 8 位' : '输入密码', secret: true, half: register.value },
  ...(register.value ? [
    { key: 'confirmPassword', label: '确认密码', icon: 'lock', auto: 'new-password', max: 128, placeholder: '再次输入密码', secret: true, half: true },
  ] : []),
])

function switchMode(next) {
  if (busy.value || next === mode.value) return
  mode.value = next
  errorMessage.value = ''
  help.value = caps.value = false
  values.password = values.confirmPassword = ''
  reveal.password = reveal.confirmPassword = false
  for (const key in errors) delete errors[key]
}

function validate(key) {
  return validateAuthField(key, values, register.value)
}

function edit(key) {
  errorMessage.value = ''
  if (errors[key]) errors[key] = validate(key)
  if (key === 'password' && values.confirmPassword) errors.confirmPassword = validate('confirmPassword')
}

function blur(key) {
  caps.value = false
  if (!errors[key] && values[key] && !busy.value) errors[key] = validate(key)
}

function checkCaps(event) {
  caps.value = event.getModifierState('CapsLock')
}

async function focusField(key) {
  await nextTick()
  form.value?.elements.namedItem(key)?.focus()
}

async function submit() {
  if (busy.value) return
  errorMessage.value = ''
  for (const { key } of fields.value) errors[key] = validate(key)
  const first = fields.value.find(field => errors[field.key])
  if (first) return focusField(first.key)

  busy.value = true
  emit('busy', true)
  let focus
  try {
    const credentials = { username: values.username.trim(), password: values.password }
    if (register.value) {
      await signUp({ ...credentials, displayName: values.displayName.trim(), email: normalizeEmail(values.email), steamId: steam.value })
    } else await signIn(credentials)
    values.password = values.confirmPassword = ''
  } catch (error) {
    const message = error?.message || '操作失败，请稍后重试'
    if (register.value && [400, 409].includes(error.status)) {
      focus = fields.value.find(field => message.includes(field.label))?.key
    }
    if (focus) errors[focus] = message
    else {
      errorMessage.value = message
      if (error.status === 401) focus = 'password'
    }
  } finally {
    busy.value = false
    emit('busy', false)
    if (focus) focusField(focus)
  }
}
</script>

<template>
  <form ref="form" class="auth-form" :class="{ 'is-register': register }" novalidate
        :aria-busy="busy" @submit.prevent="submit">
    <div class="auth-tabs" role="group" aria-label="登录或注册">
      <button v-for="(label, name, i) in { login: '登录', register: '注册' }" :key="name" type="button" class="auth-tab"
              :class="{ active: mode === name }" :aria-pressed="mode === name" :disabled="busy" @click="switchMode(name)">
        <span aria-hidden="true">0{{ i + 1 }}</span>{{ label }}
      </button>
    </div>
    <div class="auth-fields">
      <div v-for="field in fields" :key="field.key" class="auth-field" :class="{ half: field.half, invalid:errors[field.key] }">
        <div class="auth-label">
          <label :for="prefix + field.key">{{ field.label }} <small v-if="field.optional">可选</small></label>
          <button v-if="field.key === 'steamId'" type="button" class="auth-help" :aria-expanded="help"
                  :aria-controls="prefix + 'steam-help'" @click="help = !help">{{ help ? '收起说明' : '如何查看？' }}</button>
        </div>
        <div class="auth-input">
          <SiteIcon :name="field.icon" />
          <input :id="prefix + field.key" v-model="values[field.key]" :name="field.key"
                 :type="field.secret ? (reveal[field.key] ? 'text' : 'password') : (field.type || 'text')"
                 :autocomplete="field.auto" :maxlength="field.max" :placeholder="field.placeholder"
                 :required="!field.optional" :readonly="busy" :spellcheck="false" autocapitalize="off"
                 :aria-invalid="!!errors[field.key]" :aria-describedby="errors[field.key] ? prefix + field.key + '-error' : undefined"
                 @blur="blur(field.key)" @input="edit(field.key)"
                 @keydown="field.secret && checkCaps($event)" @keyup="field.secret && checkCaps($event)">
          <button v-if="field.secret" class="auth-eye" type="button" :aria-label="(reveal[field.key] ? '隐藏' : '显示') + field.label"
                  :disabled="busy" @mousedown.prevent @click="reveal[field.key] = !reveal[field.key]">
            <SiteIcon :name="reveal[field.key] ? 'hidden' : 'eye'" />
          </button>
          <SiteIcon v-else-if="register && (field.key === 'steamId' ? steam : field.key === 'email' && normalizeEmail(values.email)) && !errors[field.key]"
                    class="auth-check" name="check" />
        </div>
        <span v-if="errors[field.key]" :id="prefix + field.key + '-error'" class="auth-error" role="alert">{{ errors[field.key] }}</span>
        <p v-if="field.key === 'steamId'" v-show="help" :id="prefix + 'steam-help'" class="auth-help-text">
          在 Steam 客户端打开「账户明细」，复制用户名下方的 17 位 Steam ID。也支持含 /profiles/数字 的个人资料链接、SteamID2 和 SteamID3。
        </p>
      </div>
    </div>
    <p v-if="caps" class="auth-warning" role="status">大写锁定已开启</p>
    <p v-if="errorMessage" class="auth-warning auth-error" role="alert">{{ errorMessage }}</p>
    <p v-if="register" class="auth-note">邮箱和 SteamID 各限绑定一个账号。注册后会自动登录并同步公开的 Steam 游戏库。</p>
    <button class="auth-submit" type="submit" :disabled="busy">
      <span>{{ busy ? (register ? '正在创建账号…' : '正在登录…') : register ? '注册并登录' : '登录' }}</span>
      <i v-if="busy" class="auth-spinner" aria-hidden="true"></i>
      <SiteIcon v-else name="arrow" />
    </button>
    <div v-if="!register" class="auth-register-tip">还没有账号？<button type="button" :disabled="busy" @click="switchMode('register')">立即注册 ↗</button></div>
  </form>
</template>
