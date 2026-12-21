<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { submitFeedback, user } from '../store.js'
import { normalizeEmail } from '../services/identity.js'
import SiteIcon from './SiteIcon.vue'

const emit = defineEmits(['close'])
const CATEGORIES = [
  { value: 'suggestion', label: '功能建议' },
  { value: 'bug', label: '问题反馈' },
  { value: 'other', label: '其他' },
]
const MAX_LENGTH = 1000

const dialog = ref(null)
const contentField = ref(null)
const emailField = ref(null)
const busy = ref(false)
const category = ref('suggestion')
const content = ref('')
const email = ref('')
const errors = reactive({ content: '', email: '' })
const formError = ref('')
const submitted = ref(null)
const pageUrl = ref('')

const contentLength = computed(() => Array.from(content.value.trim()).length)
const pageLabel = computed(() => pageUrl.value.replace(/^https?:\/\/[^/]+/, '') || '/')
const accountEmail = () => normalizeEmail(user.value?.email) || ''
const successNote = computed(() => {
  if (submitted.value?.mailStatus === 'sent') return '反馈已保存到数据库，管理员邮件通知已发送。'
  if (submitted.value?.mailStatus === 'failed') return '反馈已保存到数据库；管理员邮件通知发送失败，不影响你的反馈。'
  if (submitted.value?.mailStatus === 'skipped') return '反馈已保存到数据库；管理员邮件通知暂未配置。'
  return '反馈已保存到数据库。'
})

function signal() {
  document.dispatchEvent(new Event('gv-overlay'))
}

function dismiss() {
  if (!busy.value) dialog.value?.close()
}

function focusFirstError() {
  nextTick(() => {
    if (errors.content) contentField.value?.focus()
    else if (errors.email) emailField.value?.focus()
  })
}

async function submit() {
  if (busy.value) return
  errors.content = ''
  errors.email = ''
  formError.value = ''
  const trimmed = content.value.replace(/\r\n?/g, '\n').trim()
  if (!trimmed) errors.content = '请填写反馈内容'
  else if (Array.from(trimmed).length > MAX_LENGTH) errors.content = `反馈内容最多 ${MAX_LENGTH} 字`
  const normalizedEmail = email.value.trim() ? normalizeEmail(email.value) : ''
  if (email.value.trim() && !normalizedEmail) errors.email = '请检查联系邮箱格式'
  if (errors.content || errors.email) return focusFirstError()

  busy.value = true
  try {
    const result = await submitFeedback({
      category: category.value,
      content: trimmed,
      contactEmail: normalizedEmail || null,
      pageUrl: pageUrl.value,
    })
    submitted.value = result
  } catch (error) {
    formError.value = error?.message || '反馈提交失败，请稍后重试'
  } finally {
    busy.value = false
  }
}

function writeAnother() {
  submitted.value = null
  category.value = 'suggestion'
  content.value = ''
  email.value = accountEmail()
  errors.content = ''
  errors.email = ''
  formError.value = ''
  nextTick(() => contentField.value?.focus())
}

function reference(id) {
  return String(id).padStart(6, '0')
}

watch(content, () => { errors.content = ''; formError.value = '' })
watch(email, () => { errors.email = ''; formError.value = '' })
watch(category, () => { formError.value = '' })

onMounted(() => {
  pageUrl.value = location.href
  email.value = accountEmail()
  dialog.value.showModal()
  signal()
  if (matchMedia('(pointer: fine)').matches) nextTick(() => contentField.value?.focus())
})

onBeforeUnmount(() => {
  if (dialog.value?.open) dialog.value.close()
  signal()
})
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="feedback-dialog" aria-labelledby="feedback-title" aria-describedby="feedback-lead"
            @cancel.prevent="dismiss" @close="emit('close')" @click.self="dismiss">
      <div class="feedback-card">
        <header class="feedback-head">
          <div class="feedback-head-copy">
            <p class="feedback-eyebrow" lang="en">FEEDBACK / GAMEVAULT</p>
            <h2 id="feedback-title">意见反馈</h2>
            <p id="feedback-lead">遇到问题，或者有想加入的新功能？直接告诉我们。</p>
          </div>
          <button type="button" class="feedback-close" aria-label="关闭意见反馈" :disabled="busy" @click="dismiss">
            <SiteIcon name="close" />
          </button>
        </header>

        <div class="feedback-body">
          <div v-if="submitted" class="feedback-success" role="status">
            <div class="feedback-success-mark" aria-hidden="true"><SiteIcon name="check" /></div>
            <p class="feedback-success-kicker" lang="en">RECEIVED / THANK YOU</p>
            <h3>谢谢，你的反馈已收到。</h3>
            <p class="feedback-success-number">反馈编号 <b>#{{ reference(submitted.id) }}</b></p>
            <p class="feedback-success-note">{{ successNote }}</p>
            <div class="feedback-success-actions">
              <button type="button" class="feedback-submit" @click="dismiss">关闭</button>
              <button type="button" class="feedback-secondary" @click="writeAnother">再写一条</button>
            </div>
          </div>

          <form v-else class="feedback-form" novalidate @submit.prevent="submit">
            <fieldset class="feedback-categories">
              <legend>反馈类型</legend>
              <div class="feedback-category-options">
                <label v-for="option in CATEGORIES" :key="option.value" class="feedback-category"
                       :class="{ active: category === option.value }">
                  <input v-model="category" type="radio" name="feedback-category" :value="option.value" :disabled="busy">
                  <span>{{ option.label }}</span>
                </label>
              </div>
            </fieldset>

            <div class="feedback-field" :class="{ invalid: errors.content }">
              <div class="feedback-label-row">
                <label for="feedback-content">反馈内容 <small>必填</small></label>
                <span class="feedback-counter" :class="{ over: contentLength > MAX_LENGTH }">{{ contentLength }} / {{ MAX_LENGTH }}</span>
              </div>
              <textarea id="feedback-content" ref="contentField" v-model="content" rows="5" maxlength="1000"
                        placeholder="请描述你遇到的问题、使用场景或希望新增的功能…" :disabled="busy"
                        :aria-invalid="!!errors.content" aria-describedby="feedback-content-error"></textarea>
              <p v-if="errors.content" id="feedback-content-error" class="feedback-error" role="alert">{{ errors.content }}</p>
            </div>

            <div class="feedback-field" :class="{ invalid: errors.email }">
              <div class="feedback-label-row">
                <label for="feedback-email">联系邮箱 <small>可选</small></label>
              </div>
              <input id="feedback-email" ref="emailField" v-model="email" name="feedback-email" type="email"
                     maxlength="254" autocomplete="email" :disabled="busy"
                     :placeholder="user ? '已带入账号邮箱，可修改或留空' : 'you@example.com'"
                     :aria-invalid="!!errors.email" aria-describedby="feedback-email-error">
              <p class="feedback-hint">
                {{ user ? '已带入你的账号邮箱，可修改或留空；我们只会用它回复这条反馈。' : '方便我们回复你；不填也可以提交。' }}
              </p>
              <p v-if="errors.email" id="feedback-email-error" class="feedback-error" role="alert">{{ errors.email }}</p>
            </div>

            <p class="feedback-context">自动附带当前页面：<code>{{ pageLabel }}</code></p>
            <p v-if="formError" class="feedback-error feedback-form-error" role="alert">{{ formError }}</p>

            <div class="feedback-foot">
              <p>反馈会保存到数据库，并尝试邮件通知管理员。</p>
              <button type="submit" class="feedback-submit" :disabled="busy">
                <span>{{ busy ? '正在提交…' : '提交反馈' }}</span>
                <i v-if="busy" class="feedback-spinner" aria-hidden="true"></i>
                <SiteIcon v-else name="arrow" />
              </button>
            </div>
          </form>
        </div>
      </div>
    </dialog>
  </Teleport>
</template>
