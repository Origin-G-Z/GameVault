<script setup>
import { computed, nextTick, reactive, ref, useId } from 'vue'
import { accountRepository, signIn, signUp } from '../../store.js'
import { normalizeEmail, validateAuthField } from '../../services/identity.js'
import SiteIcon from '../SiteIcon.vue'

const emit = defineEmits(['busy'])
const mode = defineModel('mode', { default: 'login' })
const form = ref(null)
const prefix = useId()
const register = computed(() => mode.value === 'register')
const busy = ref(false)
const caps = ref(false)
const forgot = computed(() => mode.value === 'forgot')
const sent = ref(false)
const reveal = reactive({})
const errorMessage = ref('')
const errors = reactive({})
const values = reactive({ username: '', displayName: '', email: '', password: '', confirmPassword: '' })
const fields = computed(() => [
  ...(register.value ? [{ key: 'username', label: '用户名', icon: 'user', auto: 'username', max: 24, placeholder: '2–24 位中英文、数字或 _', half: true }] : []),
  ...(register.value ? [
    { key: 'displayName', label: '显示名称', icon: 'id', auto: 'nickname', max: 32, placeholder: '默认使用用户名', half: true, optional: true },
  ] : []),
  { key: 'email', label: '邮箱', icon: 'mail', auto: 'email', max: 254, placeholder: forgot.value ? '输入已验证邮箱' : register.value ? 'you@example.com' : '输入注册邮箱', type: 'email' },
  ...(forgot.value ? [] : [{ key: 'password', label: '密码', icon: 'lock', auto: register.value ? 'new-password' : 'current-password', max: 128, placeholder: register.value ? '至少 8 位' : '输入密码', secret: true, half: register.value }]),
  ...(register.value ? [
    { key: 'confirmPassword', label: '确认密码', icon: 'lock', auto: 'new-password', max: 128, placeholder: '再次输入密码', secret: true, half: true },
  ] : []),
])

function switchMode(next) {
  if (busy.value || next === mode.value) return
  mode.value = next
  errorMessage.value = ''
  sent.value = caps.value = false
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
  caps.value = typeof event?.getModifierState === 'function' && event.getModifierState('CapsLock')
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
    const email = normalizeEmail(values.email)
    if (forgot.value) {
      await accountRepository().forgot(email)
      sent.value = true
    } else if (register.value) {
      await signUp({ username: values.username.trim(), password: values.password, displayName: values.displayName.trim(), email })
    } else await signIn({ email, password: values.password })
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
    <div v-if="forgot" class="auth-recovery"><button type="button" class="auth-help" :disabled="busy" @click="switchMode('login')">← 返回登录</button><h3>找回密码</h3></div>
    <div v-else class="auth-tabs" role="group" aria-label="登录或注册">
      <button v-for="(label, name, i) in { login: '登录', register: '注册' }" :key="name" type="button" class="auth-tab"
              :class="{ active: mode === name }" :aria-pressed="mode === name" :disabled="busy" @click="switchMode(name)">
        <span aria-hidden="true">0{{ i + 1 }}</span>{{ label }}
      </button>
    </div>
    <div class="auth-fields">
      <div v-for="field in fields" :key="field.key" class="auth-field" :class="{ half: field.half, invalid:errors[field.key] }">
        <div class="auth-label">
          <label :for="prefix + field.key">{{ field.label }} <small v-if="field.optional">可选</small></label>
          <button v-if="field.key === 'password' && !register" type="button" class="auth-help" :disabled="busy" @click="switchMode('forgot')">忘记密码？</button>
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
          <SiteIcon v-else-if="register && field.key === 'email' && normalizeEmail(values.email) && !errors[field.key]"
                    class="auth-check" name="check" />
        </div>
        <span v-if="errors[field.key]" :id="prefix + field.key + '-error'" class="auth-error" role="alert">{{ errors[field.key] }}</span>
      </div>
    </div>
    <p v-if="caps" class="auth-warning" role="status">大写锁定已开启</p>
    <p v-if="errorMessage" class="auth-warning auth-error" role="alert">{{ errorMessage }}</p>
    <p v-if="!register && !forgot" class="auth-note">请使用注册时填写的邮箱登录。</p>
    <p v-if="register" class="auth-note">注册后可在个人主页验证邮箱，并通过 Steam 官方页面绑定游戏库。</p>
    <p v-if="forgot" class="auth-note" role="status">{{ sent ? '若该邮箱已经验证，我们会发送重置链接，15 分钟内有效。' : '请输入账号已验证的邮箱，接收重置密码链接。' }}</p>
    <button class="auth-submit" type="submit" :disabled="busy || sent">
      <span>{{ forgot ? (sent ? '已提交' : busy ? '提交中…' : '发送重置链接') : busy ? (register ? '正在创建账号…' : '正在登录…') : register ? '注册并登录' : '登录' }}</span>
      <i v-if="busy" class="auth-spinner" aria-hidden="true"></i>
      <SiteIcon v-else name="arrow" />
    </button>
    <div v-if="!register && !forgot" class="auth-register-tip">还没有账号？<button type="button" :disabled="busy" @click="switchMode('register')">立即注册 ↗</button></div>
  </form>
</template>
