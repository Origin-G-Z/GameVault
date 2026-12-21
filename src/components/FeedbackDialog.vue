<script setup>
import { computed, nextTick, onBeforeUnmount, ref } from 'vue'
import { page, submitFeedback, user } from '../store.js'
import { normalizeEmail } from '../services/identity.js'
import SiteIcon from './SiteIcon.vue'

const categories = [
  { value: 'suggestion', label: '功能建议', hint: '你希望在哪个场景用到这个功能？' },
  { value: 'bug', label: '问题反馈', hint: '做了哪些操作？实际发生了什么？你期望看到什么结果？' },
  { value: 'other', label: '其他', hint: '写下你想告诉我们的事…' },
]
const pages = { home: '首页', libraries: '游戏库', library: '我的游戏库', catalog: '所有游戏库', detail: '游戏详情', profile: '个人主页', stats: '数据看板' }
const limit = 1000
const modifier = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl'

const dialog = ref(null)
const contentField = ref(null)
const emailField = ref(null)
const receipt = ref(null)
const numberField = ref(null)
const selected = ref(categories[0].value)
const category = computed(() => categories.find(item => item.value === selected.value))
const content = ref('')
const email = ref('')
const attachPage = ref(true)
const pageUrl = ref('')
const attempted = ref(false)
const emailTouched = ref(false)
const restored = ref(false)
const busy = ref(false)
const formError = ref('')
const reference = ref('')
const mailStatus = ref('')
const mailLabels = { sent: '已向管理员发送通知邮件', skipped: '管理员未启用通知邮件', failed: '通知邮件未送达，反馈已保存' }
const copyStatus = ref('')

// 与服务端一样按 Unicode 码点计数，粘贴超长文本时保留原文供修改。
const trimmed = computed(() => content.value.replace(/\r\n?/g, '\n').replace(/\u0000/g, '').trim())
const count = computed(() => Array.from(trimmed.value).length)
const contentError = computed(() => {
  if (count.value > limit) return '请精简 ' + (count.value - limit) + ' 字后再提交'
  return attempted.value && !count.value ? '请填写反馈内容' : ''
})
const emailError = computed(() => (attempted.value || emailTouched.value) && email.value.trim()
  && !normalizeEmail(email.value) ? '请检查邮箱格式，例如 name@example.com' : '')
const status = computed(() => {
  if (busy.value) return '发送中'
  if (reference.value) return '已收到'
  if (formError.value) return '待重试'
  return count.value ? '草稿' : ''
})

function reset() {
  selected.value = categories[0].value
  content.value = ''
  email.value = normalizeEmail(user.value?.email)
  attachPage.value = true
  attempted.value = emailTouched.value = restored.value = false
  formError.value = reference.value = copyStatus.value = mailStatus.value = ''
}

function signal() {
  document.dispatchEvent(new Event('gv-overlay'))
}

function open() {
  if (dialog.value.open) return
  if (!status.value) reset()
  restored.value = !!count.value && !busy.value && !formError.value
  // 只附带页面路径和游戏标识，排除搜索词、邮箱验证链接及重置令牌。
  const url = new URL(location.pathname, location.origin)
  const id = new URLSearchParams(location.search).get('id')
  if (page === 'detail' && id && /^[\w-]+$/.test(id)) url.searchParams.set('id', id)
  if (!busy.value && !reference.value) pageUrl.value = url.href.length <= 500 ? url.href : ''
  dialog.value.showModal()
  signal()
  nextTick(() => {
    dialog.value?.querySelector('.feedback-body')?.scrollTo(0, 0)
    if (reference.value) receipt.value?.focus()
    else if (!busy.value && matchMedia('(pointer: fine)').matches) contentField.value?.focus()
  })
}

function dismiss() {
  dialog.value.close()
  // 只清除用户已经看过的回执。后台完成的请求保留到下次打开。
  if (reference.value) reset()
}

async function submit() {
  if (busy.value || reference.value) return
  attempted.value = true
  formError.value = ''
  if (contentError.value || emailError.value) {
    await nextTick()
    const field = contentError.value ? contentField.value : emailField.value
    field?.focus()
    field?.scrollIntoView({ block: 'nearest' })
    return
  }
  busy.value = true
  try {
    const result = await submitFeedback({
      category: selected.value,
      content: trimmed.value,
      contactEmail: normalizeEmail(email.value) || null,
      pageUrl: attachPage.value ? pageUrl.value : '',
    })
    if (!result?.id) throw new Error('暂时无法确认提交结果，请稍后再试')
    reference.value = '#' + String(result.id).padStart(6, '0')
    mailStatus.value = result.mailStatus
    content.value = email.value = ''
    await nextTick()
    if (dialog.value?.open) receipt.value?.focus()
  } catch (error) {
    formError.value = error?.message || '提交失败，请稍后重试'
  } finally {
    busy.value = false
  }
}

function shortcut(event) {
  if (event.isComposing || event.repeat || !(event.ctrlKey || event.metaKey)) return
  event.preventDefault()
  submit()
}

function writeAnother() {
  reset()
  nextTick(() => contentField.value?.focus())
}

async function copyNumber() {
  try {
    await navigator.clipboard.writeText(reference.value)
    copyStatus.value = '已复制'
  } catch {
    if (!numberField.value) return
    window.getSelection()?.selectAllChildren(numberField.value)
    copyStatus.value = '请手动复制'
  }
}

defineExpose({ open, status })
onBeforeUnmount(() => {
  if (dialog.value.open) {
    dialog.value.close()
    signal()
  }
})
</script>

<template>
  <Teleport to="body">
    <dialog ref="dialog" class="feedback-dialog" aria-labelledby="feedback-title"
            @close="signal" @cancel.prevent="dismiss" @click.self="dismiss">
      <div class="feedback-card">
        <header class="feedback-scene">
          <div class="feedback-heading">
            <span lang="en"><i></i> GAMEVAULT &nbsp; / &nbsp; FEEDBACK</span>
            <h2 id="feedback-title">意见反馈</h2>
          </div>
          <div class="feedback-frequency" :class="{ sending: busy }" aria-hidden="true">
            <svg viewBox="0 0 200 30" preserveAspectRatio="none">
              <path d="M0 15H200" stroke="currentColor" stroke-dasharray="2 2"/>
              <path v-for="i in 50" :key="i" :d="'M'+(4*i-2)+' 15v-12m0 12v12'"
                    stroke="currentColor" stroke-width="2" :style="{ animationDelay: -i*.29+'s' }"/>
            </svg>
          </div>
          <span class="feedback-private"><SiteIcon name="lock"/> 反馈内容不公开</span>
        </header>
        <button type="button" class="feedback-close" aria-label="关闭意见反馈" @click="dismiss">
          <SiteIcon name="close"/>
        </button>

        <div v-if="reference" ref="receipt" class="feedback-success" tabindex="-1" role="region" aria-labelledby="feedback-received">
          <div class="feedback-mark"><SiteIcon name="check"/></div>
          <h3 id="feedback-received">反馈已收到</h3>
          <p>谢谢你帮助我们改进 GameVault。</p>
          <div class="feedback-ticket">
            <div><small>{{ category.label }} · 反馈编号</small><strong ref="numberField">{{ reference }}</strong></div>
            <button type="button" @click="copyNumber">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path d="M8 8H21V21H8ZM16 5V3H3V16H5"/>
              </svg>
              <span aria-live="polite">{{ copyStatus || '复制编号' }}</span>
            </button>
          </div>
          <details class="feedback-details">
            <summary>提交详情</summary>
            <p>{{ attachPage && pageUrl ? '来源页面 · ' + pages[page] : '未附带页面地址' }}</p>
            <p>{{ mailLabels[mailStatus] }}</p>
          </details>
          <div class="feedback-actions">
            <button class="feedback-secondary" type="button" @click="writeAnother"><SiteIcon name="edit"/>再写一条</button>
            <button class="feedback-submit" type="button" @click="dismiss">完成 <SiteIcon name="check"/></button>
          </div>
        </div>

        <form v-else class="feedback-form" novalidate :aria-busy="busy" @submit.prevent="submit"
              @keydown.enter="shortcut" @input="formError = ''">
          <div class="feedback-body">
            <fieldset class="feedback-categories" :disabled="busy">
              <legend>反馈类型</legend>
              <div class="feedback-options">
                <label v-for="item in categories" :key="item.value" class="feedback-category">
                  <input v-model="selected" type="radio" name="feedback-category" :value="item.value">
                  <svg v-if="item.value === 'suggestion'" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M9 17c0-4-4-4-4-9a7 7 0 1 1 14 0c0 5-4 5-4 9H9Zm0 4h6m-3-4v-6L9 8m3 3 3-3"/>
                  </svg>
                  <svg v-else-if="item.value === 'bug'" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M6 9a6 6 0 0 1 12 0v6a6 6 0 0 1-12 0ZM6 10h12m-6 0v10M9 4 7 1m8 3 2-3M2 6l4 4m12 0 4-4M2 14h4m12 0h4M6 17l-4 4m16-4 4 4"/>
                  </svg>
                  <SiteIcon v-else name="comment"/>
                  {{ item.label }}
                  <i aria-hidden="true"><SiteIcon name="check"/></i>
                </label>
              </div>
            </fieldset>

            <div class="feedback-field" :class="{ invalid: contentError }">
              <div class="feedback-label">
                <label for="feedback-content">反馈内容 <small>必填</small></label>
                <span v-if="restored" class="feedback-restored">已恢复本页草稿</span>
              </div>
              <div class="feedback-editor">
                <textarea id="feedback-content" ref="contentField" v-model="content" rows="5" required
                          :placeholder="category.hint" :disabled="busy" @input="restored = false"
                          :aria-invalid="!!contentError" aria-describedby="feedback-count feedback-content-error"/>
                <div class="feedback-meter">
                  <span><i :style="{ transform: 'scaleX(' + Math.min(count / limit, 1) + ')' }"></i></span>
                  <span id="feedback-count">{{ count }} / {{ limit }}</span>
                </div>
              </div>
              <p v-if="contentError" id="feedback-content-error" class="feedback-error" role="alert">{{ contentError }}</p>
            </div>

            <div class="feedback-field" :class="{ invalid: emailError }">
              <div class="feedback-label">
                <label for="feedback-email">联系邮箱 <small>选填，方便我们回复</small></label>
              </div>
              <div class="feedback-mail">
                <SiteIcon name="mail"/>
                <input id="feedback-email" ref="emailField" v-model="email" type="email" name="feedback-email"
                       autocomplete="email" maxlength="254" :disabled="busy" placeholder="name@example.com"
                       :aria-invalid="!!emailError" aria-describedby="feedback-email-error" @blur="emailTouched = true">
                <button v-if="email" type="button" aria-label="清空联系邮箱" :disabled="busy"
                        @click="email = ''; formError = ''; emailField.focus()"><SiteIcon name="close"/></button>
              </div>
              <p v-if="emailError" id="feedback-email-error" class="feedback-error" role="alert">{{ emailError }}</p>
            </div>

            <label v-if="pageUrl" class="feedback-context" :title="pageUrl">
              <input v-model="attachPage" type="checkbox" :disabled="busy">
              <span><SiteIcon name="check"/></span>附带当前页面 <b>{{ pages[page] }}</b>
            </label>
          </div>
          <div class="feedback-bottom">
            <p v-if="formError" class="feedback-error" role="alert">{{ formError }}</p>
            <div class="feedback-actions">
              <button type="button" class="feedback-secondary" @click="dismiss"
                      :title="count && !busy ? '本页保留草稿，刷新或离开后清空' : undefined">
                {{ busy ? '后台发送' : count ? '稍后再写' : '取消' }}
              </button>
              <span class="feedback-shortcut"><kbd>{{ modifier }}</kbd> + <kbd>Enter</kbd></span>
              <button type="submit" class="feedback-submit" :disabled="busy" aria-keyshortcuts="Control+Enter Meta+Enter">
                {{ busy ? '正在发送' : formError ? '重新提交' : '提交反馈' }}
                <i v-if="busy" class="feedback-spinner" aria-hidden="true"></i>
                <SiteIcon v-else name="send"/>
              </button>
            </div>
          </div>
        </form>
      </div>
    </dialog>
  </Teleport>
</template>
