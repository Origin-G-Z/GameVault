<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { assetRoot, authTarget } from '../../store.js'
import AuthForm from './AuthForm.vue'
import SiteIcon from '../SiteIcon.vue'

const props = defineProps({ initialMode: { type: String, default: 'login' } })
const emit = defineEmits(['close'])
const dialog = ref(null)
const busy = ref(false)
const mode = ref(props.initialMode)
const register = computed(() => mode.value === 'register')
const lead = computed(() => {
  if (mode.value === 'forgot') return '通过已验证的邮箱重置密码。'
  if (register.value) return '建立你的个人游戏档案。'
  if (authTarget.value?.section === 'comments') return '登录后回到评论区，继续参与讨论。'
  if (authTarget.value?.section === 'rating') return '登录后为库存中的游戏评分。'
  return '使用注册邮箱登录，同步你的 Steam 游戏库、收藏和游玩足迹。'
})

function dismiss() {
  if (!busy.value) dialog.value.close()
}
const signal = () => document.dispatchEvent(new Event('gv-overlay'))
onMounted(() => {
  dialog.value.showModal()
  signal()
  if (matchMedia('(pointer: fine)').matches) dialog.value.querySelector('.auth-field input')?.focus()
})
onBeforeUnmount(() => {
  if (dialog.value?.open) dialog.value.close()
  signal()
})
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="auth-dialog" aria-labelledby="auth-dialog-title" aria-describedby="auth-dialog-lead"
            @cancel.prevent="dismiss" @close="emit('close')" @click.self="dismiss">
      <div class="auth-dialog-card" :class="{ 'is-register': register }">
        <button type="button" class="auth-dialog-close" :aria-label="register ? '关闭注册窗口' : '关闭登录窗口'"
                title="关闭 (Esc)" :disabled="busy" @click="dismiss"><SiteIcon name="close" /></button>
        <div class="auth-visual">
          <img class="auth-scene" :src="assetRoot + 'image/frontier.webp'" alt="">
          <img class="auth-scene secondary" :src="assetRoot + 'image/airfield.webp'" alt="">
          <div class="auth-brand" aria-hidden="true"><img :src="assetRoot + 'image/vault.svg'" alt="">GameVault</div>
          <div :key="mode" class="auth-caption">
            <div class="auth-signal" aria-hidden="true"><i></i><i></i><i></i></div>
            <h2 id="auth-dialog-title">{{ register ? '创建账号' : mode === 'forgot' ? '账号恢复' : '欢迎回来' }}</h2>
            <p id="auth-dialog-lead">{{ lead }}</p>
          </div>
        </div>
        <div class="auth-dialog-body">
          <AuthForm v-model:mode="mode" @busy="busy = $event" />
        </div>
      </div>
    </dialog>
  </Teleport>
</template>
