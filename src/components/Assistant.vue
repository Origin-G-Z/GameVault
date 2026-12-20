<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { games, favorites, loadReview, links, motion, notify, page, root, terminal } from '../store.js'
import { aiConf, reasoningLabel, explainError } from '../services/completions.js'
import { createAssistant } from '../services/assistant.js'
import AssistantSettings from './AssistantSettings.vue'
import SiteIcon from './SiteIcon.vue'
import { ReviewText } from './review/content.js'

const assistant = createAssistant({ games, favorites, loadReview, page, id: new URLSearchParams(location.search).get('id') })
const { meta } = assistant
const media = matchMedia('(max-width: 1120px)')
const compact = ref(media.matches)
const stack = document.querySelector('.fab-stack') ? '.fab-stack' : 'body'
const place = () => { compact.value = media.matches }
const open = ref(false)
const settings = ref(false)
const busy = ref(false)
const message = ref('')
const entry = ref(null)
const input = ref(null)
const log = ref(null)
const gear = ref(null)
const config = ref(aiConf())
const history = []
const messages = ref([meta ? {
  text: `我是《${meta.title}》的导览助手。\n可以问我这款游戏的基础信息、玩法和评测结论。`,
  sources: ['详情页数据'],
  suggestions: ['多少钱', '适合新手吗', '核心玩法是什么', '值得买吗'],
} : {
  text: `你好，我是 GameVault 的 AI 助手。\n站内有 **${games.length} 款游戏**、${assistant.hours} 小时记录。我可以帮你推荐、查数据，也能直接帮你筛选或抽一款。`,
  sources: ['游戏库'],
  suggestions: ['推荐一款射击游戏', '我玩得最久的是哪款', '有哪些双人游戏', '随机抽一个'],
}])
const suggestions = computed(() => messages.value.at(-1)?.suggestions || [])
const mode = computed(() => {
  const conf = config.value
  if (!conf.key) return '本地知识库 · 可在设置中接入大模型'
  const host = conf.base.replace(/^https?:\/\//, '').split('/')[0]
  return `已接入 · ${host} · ${conf.model} · 推理${reasoningLabel(conf.reasoning)}${conf.web ? ' · 联网' : ''}`
})

function toggle(value) {
  open.value = value
  document.body.classList.toggle('ai-open', value)
  document.getElementById('gamevault').inert = value
  document.dispatchEvent(new Event('gv-overlay'))
  nextTick(() => (value ? input : entry).value?.focus({ preventScroll: true }))
}
function closeSettings(saved = false) {
  settings.value = false
  if (saved) {
    config.value = aiConf()
    notify(config.value.key ? '已保存接口设置' : '当前使用本地知识库')
  }
  nextTick(() => gear.value.focus())
}
function scroll() {
  nextTick(() => { if (log.value) log.value.scrollTop = log.value.scrollHeight })
}
function sources(res, conf) {
  const label = `大模型 · ${res.model} · 推理${reasoningLabel(conf.reasoning)}${res.searched ? ' · 联网' : ''}`
  const urls = new Map()
  for (const citation of res.citations || []) {
    if (urls.size === 4) break
    if (/^https?:\/\//i.test(citation?.url)) {
      urls.set(citation.url, { text: citation.title || citation.url, url: citation.url })
    }
  }
  return [label, ...urls.values()]
}
async function answer(question) {
  const conf = aiConf()
  await assistant.prepare(question)
  const local = assistant.answerLocal(question)
  if (!conf.key) {
    if (!motion.reduce) await new Promise(resolve => setTimeout(resolve, 320))
    return local
  }
  try {
    const res = await assistant.askRemote(question, history, conf)
    if (res.model !== conf.model) {
      try { localStorage.setItem('gv_ai_model', res.model) } catch { /* 仅本次生效 */ }
      config.value = aiConf()
    }
    const note = res.notes.length ? '\n\n（' + res.notes.join('；') + '）' : ''
    return { text: res.text + note, sources: sources(res, conf), suggestions: local.suggestions }
  } catch (error) {
    const reason = explainError(error) || '大模型调用失败'
    return { ...local, text: local.text + `\n\n（${reason}，已改用本地知识库）` }
  }
}
async function ask(value) {
  const question = value.trim()
  if (!question || busy.value) return
  busy.value = true
  message.value = ''
  messages.value.push({ text: question, user: true })
  scroll()
  try {
    const reply = await answer(question)
    messages.value.push(reply)
    history.push({ role: 'user', text: question }, { role: 'assistant', text: reply.text })
  } catch {
    messages.value.push({ text: '暂时无法回答，请稍后重试。' })
  } finally {
    busy.value = false
    scroll()
    if (open.value && !settings.value) input.value.focus()
  }
}
function act(action) {
  const { type, kind, value } = action
  toggle(false)
  if (type === 'filter' || type === 'tab') {
    const field = type === 'tab' ? 'tab' : kind
    if (page !== 'library') location.href = root + 'pages/library.html?' + new URLSearchParams({ [field]: value })
    else if (!terminal.filterLibrary(field, value)) notify('未找到匹配的筛选条件')
  } else if (type === 'lucky') {
    if (page === 'library') terminal.rollLuckyGame()
    else terminal.random()
  } else if (type === 'open') location.href = links.review(action.id)
  else if (type === 'home') location.href = root + 'index.html' + (action.query || '')
}

onMounted(() => media.addEventListener('change', place))
onBeforeUnmount(() => {
  media.removeEventListener('change', place)
  if (open.value) toggle(false)
})
</script>

<template>
  <Teleport :to="compact ? '.header-right' : stack">
    <button id="ai-fab" ref="entry" class="ai-fab" type="button" aria-label="打开 AI 助手" aria-haspopup="dialog"
            aria-controls="ai-panel" :inert="open" @click="toggle(true)">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.7 4.8L18.5 9.5l-4.8 1.7L12 16l-1.7-4.8L5.5 9.5l4.8-1.7L12 3Z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z"/></svg>
      <span class="ai-fab-tip">问问 AI</span>
    </button>
  </Teleport>
  <Teleport to="body">
    <div id="ai-overlay" class="ai-overlay" :class="{open}" @click="toggle(false)"></div>
    <div id="ai-panel" class="ai-panel" :class="{open}" role="dialog" aria-modal="true" aria-label="GameVault AI"
         :aria-hidden="!open || settings" :inert="!open || settings" @keydown.esc.stop="toggle(false)">
      <header class="ai-head">
        <div class="ai-avatar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.7 4.8L18.5 9.5l-4.8 1.7L12 16l-1.7-4.8L5.5 9.5l4.8-1.7L12 3Z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z"/></svg></div>
        <div class="ai-head-text">
          <b>GameVault AI</b>
          <span id="ai-scope">{{ meta ? '《' + meta.title + '》专属助手' : '全库助手 · ' + games.length + ' 款游戏' }}</span>
        </div>
        <button id="ai-settings-btn" ref="gear" class="ai-icon-btn" type="button" title="设置" aria-label="AI 设置" @click="settings = true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z"/></svg>
        </button>
        <button id="ai-close-btn" class="ai-icon-btn" type="button" title="关闭" aria-label="关闭" @click="toggle(false)">
          <SiteIcon name="close" />
        </button>
      </header>
      <div id="ai-messages" ref="log" class="ai-messages" role="log" aria-label="对话记录">
        <div v-for="(row,i) in messages" :key="i" class="ai-msg" :class="row.user ? 'user' : 'ai'">
          <div v-if="row.user" class="ai-bubble">{{ row.text }}</div>
          <div v-else class="ai-bubble" style="white-space: pre-line">
            <ReviewText :text="row.text" />
          </div>
          <div v-if="row.sources?.length" class="ai-meta-row">
            <template v-for="(source,j) in row.sources" :key="j">
              <a v-if="source.url" class="ai-source ai-source-link" :href="source.url" target="_blank" rel="noopener noreferrer" :title="source.url">{{ source.text }} ↗</a>
              <span v-else class="ai-source">{{ source }}</span>
            </template>
          </div>
          <div v-if="row.actions?.length" class="ai-actions">
            <button v-for="action in row.actions" :key="action.label" type="button" class="ai-action" @click="act(action)">{{ action.label }}</button>
          </div>
        </div>
        <div v-if="busy" class="ai-msg ai"><div class="ai-bubble ai-typing"><i></i><i></i><i></i></div></div>
      </div>
      <div id="ai-suggest" class="ai-suggest">
        <button v-for="item in suggestions" :key="item" type="button" class="ai-chip" @click="ask(item)">{{ item }}</button>
      </div>
      <form id="ai-form" class="ai-inputbar" @submit.prevent="ask(message)">
        <input id="ai-input" ref="input" v-model="message" class="ai-input" type="text" autocomplete="off" placeholder="问我关于游戏的问题…" aria-label="输入问题">
        <button id="ai-send" class="ai-send" type="submit" aria-label="发送" :disabled="busy">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 2 11 13"/><path d="M22 2 15 22l-4-9-9-4 20-7Z"/></svg>
        </button>
      </form>
      <div id="ai-foot" class="ai-foot">{{ mode }}</div>
    </div>
    <AssistantSettings v-if="settings" @close="closeSettings()" @saved="closeSettings(true)" />
  </Teleport>
</template>
