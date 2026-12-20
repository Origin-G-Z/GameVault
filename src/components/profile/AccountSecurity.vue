<script setup>
import { computed, onBeforeUnmount, ref } from 'vue'
import { accountRepository, user, signedOutEverywhere, openSteam } from '../../store.js'
import SiteIcon from '../SiteIcon.vue'
import ProfileDialog from './ProfileDialog.vue'

const props = defineProps({ purpose: String, token: String, status: String, activity: Object })
const emit = defineEmits(['close', 'refresh'])
const step = ref(props.purpose || 'security')
const titles = { security: '账号安全', email: '验证邮箱', reset: '重置密码', password: '修改密码', revoke: '退出其他设备', steam: '验证 Steam', success: '操作完成' }
const api = accountRepository()
const currentPassword = ref('')
const password = ref('')
const repeat = ref('')
const show = ref(false)
const busy = ref(false)
const error = ref('')
const countdown = ref(0)
const message = ref(props.status)
const address = computed(() => user.value?.email?.replace(/^(.).+@/, '$1•••@'))
const rows = computed(() => [
  { icon: 'library', label: 'Steam', desc: user.value.steamId ? '尾号 ' + user.value.steamId.slice(-4) : '同步游戏库与成就',
    action: 'steam', text: user.value.steamVerified ? '已验证' : '去验证', verified: user.value.steamVerified },
  { icon: 'mail', label: '验证邮箱', desc: address.value, action: 'send',
    text: user.value.emailVerified ? '已验证' : props.activity?.mailReady === false ? '未配置' : countdown.value ? countdown.value + ' s' : '发送邮件',
    verified: user.value.emailVerified, disabled: countdown.value > 0 || props.activity?.mailReady === false },
  { icon: 'lock', label: '账号密码', desc: '修改后需重新登录', action: 'password', text: '修改' },
  { icon: 'logout', label: '登录会话', desc: props.activity?.sessions ? `当前有 ${props.activity.sessions} 个有效会话` : '保留当前会话',
    action: 'revoke', text: '退出其他' },
])
let timer
onBeforeUnmount(() => clearInterval(timer))

async function run(action) {
  if (busy.value) return
  error.value = message.value = ''
  busy.value = true
  try {
    if (action === 'send') {
      await api.verifyEmail()
      message.value = '邮件已发送，请在 15 分钟内用当前账号打开验证链接。'
      countdown.value = 60
      timer = setInterval(() => {
        if (--countdown.value <= 0) clearInterval(timer)
      }, 1000)
    } else if (action === 'steam') {
      const { url } = await api.verifySteam()
      if (new URL(url).origin !== 'https://steamcommunity.com') throw new Error('授权地址无效')
      location.assign(url)
    } else if (action === 'revoke') {
      const result = await api.revoke()
      message.value = `已退出 ${result.removed} 个其他会话`
      step.value = 'security'
      emit('refresh')
    } else if (action === 'email') {
      await api.confirm({ purpose: 'email', token: props.token })
      location.reload()
    } else {
      if (password.value.length < 8) throw new Error('新密码至少需要 8 位')
      if (password.value !== repeat.value) throw new Error('两次输入的密码不一致')
      if (action === 'password') await api.password({ currentPassword: currentPassword.value, password: password.value })
      else await api.confirm({ purpose: 'reset', token: props.token, password: password.value })
      message.value = '密码已更新，所有旧会话均已退出。'
      step.value = 'success'
      // 清除当前页面中可能已失效的账号资料。
      setTimeout(signedOutEverywhere, 1500)
    }
  } catch (e) { error.value = e.message }
  finally { busy.value = false }
}
function select(action) {
  error.value = ''
  if (action === 'send') return run(action)
  message.value = ''
  step.value = action
}
</script>

<template>
  <ProfileDialog :title="titles[step]" :busy="busy || step === 'success'" @close="emit('close')">
    <div v-if="step === 'security'" class="pf-security">
      <div class="pf-status"><SiteIcon name="shield" />
        <div><b>{{ rows.filter(row => row.verified).length }} / 2 项身份验证</b>
          <small>验证邮箱后可找回密码</small></div>
      </div>
      <div v-for="row in rows" :key="row.action" class="pf-check">
        <SiteIcon :name="row.icon" /><div><b>{{ row.label }}</b><small>{{ row.desc }}</small></div>
        <span v-if="row.verified" class="pf-verified"><SiteIcon name="check" />已验证</span>
        <button v-else type="button" class="pf-secondary" :disabled="busy || row.disabled" @click="select(row.action)">{{ row.text }}</button>
      </div>
      <p v-if="activity?.mailReady === false && !user.emailVerified" class="pf-hint">站点尚未配置发信服务，暂时无法验证邮箱。</p>
      <button v-if="user.steamVerified" type="button" class="pf-primary" @click="emit('close'); openSteam()">管理 Steam 游戏库<SiteIcon name="arrow" /></button>
    </div>
    <form v-else-if="step !== 'success'" class="pf-form" @submit.prevent="run(step)">
      <template v-if="step === 'reset' || step === 'password'">
        <label v-if="step === 'password'">当前密码<input v-model="currentPassword" type="password" maxlength="128" autocomplete="current-password" required></label>
        <label>新密码<input v-model="password" :type="show ? 'text' : 'password'" autocomplete="new-password" minlength="8" maxlength="128" placeholder="8–128 位" required></label>
        <label>确认新密码<input v-model="repeat" :type="show ? 'text' : 'password'" autocomplete="new-password" maxlength="128" required></label>
        <label class="pf-show"><input v-model="show" type="checkbox">显示新密码</label>
        <p class="pf-hint">修改后，所有设备都需要重新登录。</p>
      </template>
      <p v-else-if="step === 'steam'">{{ user.steamId ? '请使用原来绑定的 Steam 账号完成验证。' : '请确认授权的 Steam 账号属于你，绑定后无法自行更换。' }}接下来将打开 Steam 官方页面。</p>
      <p v-else-if="step === 'email'">确认将这封邮件的接收地址用于当前 GameVault 账号的密码找回。</p>
      <p v-else>其他浏览器和设备需要重新登录，当前会话将保留。</p>
      <div class="pf-tools">
        <button v-if="!purpose" type="button" class="pf-secondary" :disabled="busy" @click="select('security')">返回</button>
        <button v-if="step !== 'email' || user" class="pf-primary" :disabled="busy">{{ busy ? '处理中…' : step === 'steam' ? '前往 Steam' : '确认' + titles[step] }}<SiteIcon name="arrow" /></button>
        <p v-else>请先登录原账号，再重新打开验证链接。</p>
      </div>
    </form>
    <p v-if="message" class="pf-feedback" role="status">{{ message }}</p>
    <p v-if="error" class="pf-error" role="alert">{{ error }}</p>
  </ProfileDialog>
</template>
