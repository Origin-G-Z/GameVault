<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { closeAuth } from '../../store.js'
import AuthForm from './AuthForm.vue'
import SiteIcon from '../SiteIcon.vue'

const props = defineProps({
  initialMode: { type: String, default: 'login' },
})
const dialog = ref(null)

function dismiss() {
  if (dialog.value?.open) dialog.value.close()
  else closeAuth()
}

function closed() {
  closeAuth()
}

onMounted(() => {
  if (dialog.value && !dialog.value.open) {
    dialog.value.showModal()
    dialog.value.querySelector('input[name="username"]')?.focus()
  }
})

onBeforeUnmount(() => {
  if (dialog.value?.open) dialog.value.close()
})
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="auth-dialog" aria-labelledby="auth-dialog-title"
            @cancel.prevent="dismiss" @close="closed" @click.self="dismiss">
      <div class="auth-dialog-card">
        <button type="button" class="auth-dialog-close" aria-label="关闭登录窗口" title="关闭 (Esc)" @click="dismiss">
          <SiteIcon name="close" />
        </button>
        <p class="eyebrow" lang="en">GAMEVAULT ACCOUNT</p>
        <h2 id="auth-dialog-title">登录 GameVault</h2>
        <p class="auth-dialog-lead">登录后解锁首页的「游玩足迹」，并同步收藏与最近浏览。</p>
        <AuthForm :initial-mode="props.initialMode" @success="dismiss" />
      </div>
    </dialog>
  </Teleport>
</template>
