<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { user } from '../../store.js'
import { commentCharLength, MAX_COMMENT_LENGTH } from '../../services/comments.js'
import SiteIcon from '../SiteIcon.vue'

const props = defineProps({
  replyTo: { type: String, default: '' },
  busy: Boolean,
  blocked: Boolean,
  error: String,
})
const emit = defineEmits(['submit', 'cancel'])
const text = defineModel({ type: String, default: '' })
const input = ref(null)
const inputId = computed(() => props.replyTo ? 'comment-reply-input' : 'comment-root-input')
const length = computed(() => commentCharLength(text.value.trim()))
const over = computed(() => length.value > MAX_COMMENT_LENGTH)
const ready = computed(() => length.value > 0 && !over.value && !props.busy && !props.blocked)
const initial = computed(() => Array.from(user.value.displayName)[0].toUpperCase())

function resize() {
  const box = input.value
  box.style.height = 'auto'
  box.style.height = box.scrollHeight + 2 + 'px'
}

function submit() {
  if (ready.value) emit('submit', text.value.trim())
}

function shortcuts(event) {
  if (event.isComposing || props.busy) return
  if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault()
    submit()
  } else if (event.key === 'Escape' && props.replyTo) {
    event.stopPropagation()
    emit('cancel')
  }
}

onMounted(resize)
watch(text, resize, { flush: 'post' })
</script>

<template>
  <form class="comment-compose" :class="{ 'comment-reply-form': replyTo }" :aria-busy="busy" @submit.prevent="submit">
    <label :for="inputId" class="comment-compose-label">
      <template v-if="replyTo">
        <SiteIcon name="reply" /> 回复 @{{ replyTo }}
      </template>
      <template v-else>
        <span class="comment-avatar own" aria-hidden="true">{{ initial }}</span>
        {{ user.displayName }}
      </template>
    </label>
    <textarea :id="inputId" ref="input" v-model="text" class="comment-textarea" :rows="replyTo ? 2 : 3"
              :aria-label="replyTo ? '回复 ' + replyTo : '以 ' + user.displayName + ' 的身份发表评论'"
              :placeholder="replyTo ? '写下你的回复…' : '分享你的游戏体验…'" :readonly="busy"
              :aria-invalid="over" :aria-describedby="inputId + '-count'" @keydown="shortcuts"></textarea>
    <div class="comment-compose-foot">
      <span class="comment-shortcut"><kbd>Ctrl</kbd> + <kbd>Enter</kbd> 发送</span>
      <span :id="inputId + '-count'" class="comment-counter" :class="{ over }">
        {{ length }} / {{ MAX_COMMENT_LENGTH }}
      </span>
      <button v-if="replyTo" type="button" class="comment-cancel" :disabled="busy" title="收起回复 (Esc)" @click="emit('cancel')">取消</button>
      <button type="submit" class="comment-submit" :disabled="!ready">
        {{ busy ? '发送中…' : replyTo ? '发送回复' : '发表评论' }}<SiteIcon name="send" />
      </button>
    </div>
    <p v-if="over || error" class="comment-error" role="alert">{{ over ? '超出 ' + (length - MAX_COMMENT_LENGTH) + ' 字，请精简后发送' : error }}</p>
  </form>
</template>
