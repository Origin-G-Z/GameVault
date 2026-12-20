<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { aiConf, readPreference, providerFor, PROVIDERS, PRESETS, DEFAULT_MODEL,
  REASONING_LEVELS, testConnection, explainError, persistConf } from '../services/completions.js'

const emit = defineEmits(['close', 'saved'])
const form = reactive(aiConf())
const remember = ref(Boolean(readPreference('gv_ai_key')))
const keyInput = ref(null)
const status = ref('')
const tone = ref('')
const testing = ref(false)
const provider = computed(() => providerFor(form.base))
const deepSeek = computed(() => provider.value?.key === 'deepseek')
const models = computed(() => {
  const options = provider.value?.models ?? PROVIDERS.flatMap(item => item.models)
  return form.model && !options.includes(form.model) ? [form.model, ...options] : options
})

function preset(key) {
  Object.assign(form, PRESETS[key])
  if (!deepSeek.value) form.web = false
}
watch(() => form.base, (base, previous) => {
  // 换服务商时不把上一个服务商的密钥带入新地址。
  if (base.replace(/\/+$/, '') !== previous.replace(/\/+$/, '')) form.key = ''
  if (!deepSeek.value) form.web = false
  if (provider.value && !provider.value.models.includes(form.model)) form.model = provider.value.models[0]
})
watch(() => form.web, on => { if (on) form.model = DEFAULT_MODEL })
watch(form, () => { status.value = '' })

function config() {
  return { ...form, base: form.base.trim() || PRESETS.deepseek.base, key: form.key.trim() }
}
async function test() {
  const conf = config()
  tone.value = 'err'
  if (!conf.key) {
    status.value = '请先填写 API Key'
    return
  }
  testing.value = true
  status.value = '正在连接…'
  tone.value = ''
  try {
    const result = await testConnection(conf)
    tone.value = 'ok'
    status.value = ['连接成功', result.model, ...result.notes].join(' · ')
  } catch (error) {
    tone.value = 'err'
    status.value = explainError(error) || '连接失败，请检查接口设置'
  } finally {
    testing.value = false
  }
}
function save() {
  if (!persistConf(config(), remember.value)) {
    tone.value = 'err'
    status.value = '浏览器无法保存设置，仍可使用离线问答。'
    return
  }
  emit('saved')
}
function clearKey() {
  form.key = ''
  remember.value = false
  save()
}
onMounted(() => keyInput.value.focus({ preventScroll: true }))
</script>

<template>
  <div id="ai-settings" class="ai-settings open" role="dialog" aria-modal="true" aria-label="AI 设置"
       @click.self="emit('close')" @keydown.esc.stop="emit('close')">
    <form class="ai-settings-card" @submit.prevent="save">
      <h3>接入大模型（可选）</h3>
      <p>默认使用本地知识库。接入后，问题、最近对话和游戏资料将发往你指定的接口。调用失败时自动回到本地问答。</p>
      <div class="ai-presets">
        <span>快速填入</span>
        <button v-for="item in PROVIDERS" :key="item.key" class="ai-preset" :data-preset="item.key"
                type="button" @click="preset(item.key)">{{ item.name }}</button>
      </div>
      <div class="ai-field"><label for="ai-key">API Key</label>
        <input id="ai-key" ref="keyInput" v-model="form.key" type="password" autocomplete="off" placeholder="sk-…（留空则只用本地知识库）">
      </div>
      <div id="ai-key-status" class="ai-key-status" :class="form.key ? 'ok' : 'warn'">
        {{ form.key ? (remember ? '将保存在当前浏览器' : '仅在当前标签页使用') : '尚未填写 Key' }}
      </div>
      <label class="ai-check"><input id="ai-remember" v-model="remember" type="checkbox"> 在这台电脑上记住 Key</label>
      <div class="ai-field"><label for="ai-base">接口地址</label>
        <input id="ai-base" v-model.trim="form.base" type="text" placeholder="https://api.deepseek.com">
      </div>
      <div class="ai-field-row">
        <div class="ai-field"><label for="ai-model">模型名</label>
          <select id="ai-model" v-model="form.model" :disabled="form.web">
            <option v-for="model in models" :key="model" :value="model">{{ model }}</option>
          </select>
        </div>
        <div class="ai-field"><label for="ai-reasoning">推理等级</label>
          <select id="ai-reasoning" v-model="form.reasoning">
            <option v-for="level in REASONING_LEVELS" :key="level.v" :value="level.v">{{ level.label }}</option>
          </select>
        </div>
      </div>
      <div id="ai-model-hint" class="ai-hint">{{ form.web ? '联网搜索使用 deepseek-flash，关闭后可切换其他模型。' : '请使用接口支持的模型。' }}</div>
      <label class="ai-check"><input id="ai-web" v-model="form.web" type="checkbox" :disabled="!deepSeek"> 联网搜索（仅 deepseek-flash）</label>
      <div class="ai-test-row">
        <button id="ai-test-btn" class="ai-btn" type="button" :disabled="testing" @click="test">测试连接</button>
        <span id="ai-test-status" class="ai-test-status" role="status" :class="tone">{{ status }}</span>
      </div>
      <p class="ai-warn">只使用可信的接口地址。共用电脑上的其他人可能看到已保存的 Key，用完请清除。</p>
      <div class="ai-settings-actions">
        <button id="ai-clear-btn" class="ai-btn danger" type="button" @click="clearKey">清除 Key</button>
        <button id="ai-settings-cancel" class="ai-btn" type="button" @click="emit('close')">取消</button>
        <button id="ai-settings-save" class="ai-btn primary" type="submit">保存</button>
      </div>
    </form>
  </div>
</template>
