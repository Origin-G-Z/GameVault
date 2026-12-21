<script setup>
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import SiteIcon from './SiteIcon.vue'

const props = defineProps({
  label: { type: String, required: true },
  options: { type: Array, required: true },
  icon: { type: String, default: 'sort' },
  active: Boolean,
  disabled: Boolean,
  searchable: Boolean,
  stacked: Boolean,
})
const model = defineModel({ type: String, required: true })
const emit = defineEmits(['change'])
const id = 'filter-' + useId()
const trigger = ref(null)
const panel = ref(null)
const open = ref(false)
const cursor = ref(-1)
const term = ref('')
const position = ref({})
const selected = computed(() => props.options.find(item => item.value === model.value))
const choices = computed(() => {
  const keyword = term.value.trim().toLowerCase()
  if (!keyword) return props.options
  return props.options.filter(item => (item.label + ' ' + (item.keywords || '')).toLowerCase().includes(keyword))
})
const control = computed(() => ({
  role: 'combobox', 'aria-haspopup': 'listbox', 'aria-expanded': open.value,
  'aria-controls': open.value ? id : undefined, disabled: props.disabled,
  'aria-label': props.label + (props.searchable ? '' : '，' + selected.value?.label),
  'aria-activedescendant': open.value && cursor.value >= 0 ? id + '-' + cursor.value : undefined,
}))

// 在视口内放置菜单，避免被吸顶栏、卡片或滚动容器裁切。
function place() {
  if (!open.value) return
  const rect = trigger.value.getBoundingClientRect()
  const viewport = window.visualViewport
  const top = viewport?.offsetTop || 0
  const bottom = top + (viewport?.height || innerHeight)
  if (rect.bottom < top || rect.top > bottom) return close()
  const width = Math.min(document.documentElement.clientWidth - 24, Math.max(rect.width, 226))
  const below = bottom - rect.bottom - 18
  const above = rect.top - top - 18
  const up = below < Math.min(290, props.options.length * 44 + 48) && above > below
  const alignEnd = rect.right > document.documentElement.clientWidth * .72
  const left = alignEnd ? rect.right - width : rect.left
  position.value = {
    width: width + 'px',
    left: Math.max(12, Math.min(left, document.documentElement.clientWidth - width - 12)) + 'px',
    top: up ? 'auto' : rect.bottom + 6 + 'px',
    bottom: up ? innerHeight - rect.top + 6 + 'px' : 'auto',
    maxHeight: Math.max(92, Math.min(360, up ? above : below)) + 'px',
    transformOrigin: up ? 'bottom' : 'top',
  }
}

function dismiss(event) {
  if (!trigger.value?.contains(event.target) && !panel.value?.contains(event.target)) close()
}

function highlight(index) {
  cursor.value = index
  nextTick(() => {
    const option = panel.value?.querySelector('[data-current="true"]')
    if (option) option.scrollIntoView({ block: 'nearest', behavior: 'instant' })
  })
}

function show() {
  if (props.disabled || open.value) return
  open.value = true
  place()
  const index = choices.value.indexOf(selected.value)
  highlight(index >= 0 && !selected.value.disabled ? index : choices.value.findIndex(o => !o.disabled))
}

function close() {
  open.value = false
  term.value = ''
}

function choose(item) {
  if (!item || item.disabled) return
  close()
  if (item.value !== model.value) {
    model.value = item.value
    emit('change', item.value)
  }
  if (props.searchable) trigger.value.blur()
  else trigger.value.focus({ preventScroll: true })
}

function keys(event) {
  if (event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return
  const key = event.key
  if (key === 'Tab') return close()
  if (!open.value) {
    if (!['ArrowDown', 'ArrowUp'].includes(key) && !(props.searchable && key === 'Enter')) return
    event.preventDefault()
    return show()
  }
  if (props.searchable && [' ', 'Home', 'End'].includes(key)) return
  if (!['Escape', 'Enter', ' ', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(key)) return
  event.preventDefault()
  event.stopPropagation()
  if (key === 'Escape') return close()
  if (key === 'Enter' || key === ' ') return choose(choices.value[cursor.value])
  const items = choices.value
  const step = key === 'ArrowUp' || key === 'End' ? -1 : 1
  let i = key === 'Home' ? -1 : key === 'End' ? items.length : cursor.value
  for (let count = 0; count < items.length; count++) {
    i = (i + step + items.length) % items.length
    if (!items[i].disabled) return highlight(i)
  }
}

watch(term, () => {
  if (open.value) {
    place()
    highlight(choices.value.findIndex(item => !item.disabled))
  }
})
watch(() => props.disabled, disabled => { if (disabled) close() })
watch(open, (shown, _, cleanup) => {
  if (!shown) return
  const events = new AbortController()
  const { signal } = events
  document.addEventListener('pointerdown', dismiss, { signal })
  document.addEventListener('focusin', dismiss, { signal })
  window.addEventListener('resize', place, { signal })
  window.addEventListener('scroll', place, { signal, passive: true })
  window.visualViewport?.addEventListener('resize', place, { signal })
  cleanup(() => events.abort())
})
onBeforeUnmount(close)
</script>

<template>
  <div class="gv-filter" :class="{ 'is-open': open, 'is-set': active, 'is-stacked': stacked, 'is-disabled': disabled }">
    <div class="gv-filter-field" @keydown="keys" @focusout="!$event.relatedTarget && close()">
      <SiteIcon class="gv-filter-symbol" :name="icon" />
      <input v-if="searchable" ref="trigger" class="gv-filter-input" v-bind="control" autocomplete="off"
             :value="open ? term : selected?.label" aria-autocomplete="list" placeholder="搜索游戏名称或 AppID"
             @focus="$event.target.select()" @click="show" @input="show(); term = $event.target.value">
      <button v-else ref="trigger" class="gv-filter-button" type="button" v-bind="control"
              @click="open ? close() : show()">
        <span v-if="stacked" class="gv-filter-caption">{{ label }}</span>
        <span :key="model" class="gv-filter-value">{{ selected?.label }}</span>
      </button>
      <SiteIcon class="gv-filter-arrow" name="chevron" />
    </div>
    <Teleport to="body">
      <Transition name="gv-pop">
        <div v-if="open" ref="panel" class="gv-filter-panel" :style="position" @mousedown.prevent>
          <div class="gv-filter-head" aria-hidden="true">
            <span>{{ label }}</span>
            <span>{{ String(choices.length).padStart(2, '0') }}</span>
          </div>
          <ul :id="id" role="listbox" :aria-label="label">
            <li v-for="(item, i) in choices" :id="id + '-' + i" :key="item.value"
                role="option" :aria-selected="model === item.value" :aria-disabled="!!item.disabled"
                :data-current="cursor === i" :data-value="item.value" :title="item.label"
                @pointermove="!item.disabled && (cursor = i)" @click="choose(item)">
              <span>{{ item.label }}</span>
              <SiteIcon v-if="model === item.value" name="check" />
            </li>
          </ul>
          <div v-if="!choices.length" class="gv-filter-none" role="status">找不到匹配的游戏</div>
        </div>
      </Transition>
    </Teleport>
  </div>
</template>

<style>
.gv-filter { --control-h: 40px; min-width: 0; }
.gv-filter-field {
  position: relative; background: white; color: var(--ink);
  border: 1px solid #bec3c7; transition: background .2s, color .2s, border-color .2s, box-shadow .22s;
}
.gv-filter-field:hover { border-color: var(--ink); }
.gv-filter-field:has(:focus-visible) { outline: 2px solid var(--ink); outline-offset: 2px; }
.gv-filter.is-set .gv-filter-field { box-shadow: inset 0 -3px var(--accent); border-color: var(--ink); }
.gv-filter.is-stacked { --control-h: 60px; }
.gv-filter.is-stacked .gv-filter-field, .gv-filter.is-open .gv-filter-field {
  background: linear-gradient(110deg, #24282e, #17191c); color: white; border-color: #22252a;
}
.gv-filter.is-stacked:not(.is-disabled,.is-set) .gv-filter-field:hover { background: #30353d; }
.gv-filter.is-open .gv-filter-field { box-shadow: inset 0 -3px var(--accent); }
.gv-filter.is-stacked.is-set .gv-filter-field { color: var(--ink); background: var(--accent); border-color: var(--accent); }
.gv-filter.is-stacked.is-set .gv-filter-field:hover { box-shadow: inset 0 -3px var(--ink); }
.gv-filter.is-disabled { opacity: .52; }
.gv-filter.is-disabled .gv-filter-field { cursor: not-allowed; }
.gv-filter.is-disabled button, .gv-filter.is-disabled input { cursor: not-allowed; }
.gv-filter-field > svg { position: absolute; top: 50%; pointer-events: none; transform: translateY(-50%); }
.gv-filter-symbol { left: 13px; width: 18px; height: 18px; }
.gv-filter:is(.is-stacked,.is-open) .gv-filter-symbol { color: var(--accent); }
.gv-filter.is-stacked.is-set .gv-filter-symbol { color: var(--ink); }
.gv-filter-arrow { right: 12px; width: 15px; height: 15px; transition: transform .3s var(--ease); }
.gv-filter.is-open .gv-filter-arrow { transform: translateY(-50%) rotate(180deg); }
.gv-filter-button, .gv-filter-input {
  width: 100%; height: calc(var(--control-h) - 2px); padding: 0 36px 0 40px; color: inherit;
  background: transparent; outline: none; border: 0; text-align: left; font: 680 14px/1.3 var(--display);
}
.gv-filter-button { display: flex; flex-direction: column; justify-content: center; gap: 2px; }
.gv-filter-caption { opacity: .76; font: 550 11px/1.25 var(--sans); letter-spacing: .06em; }
.gv-filter-value { display: block; max-width: 100%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; animation: gv-value .24s var(--ease); }
.gv-filter-input { text-overflow: ellipsis; }
.gv-filter-input::placeholder { color: #bfc5cd; }
.gv-filter-panel {
  position: fixed; z-index: 180; display: flex; flex-direction: column; padding: 0 6px 6px;
  color: #f7f8fa; background: #1d2025; border-top: 3px solid var(--accent);
  box-shadow: 0 14px 34px #0f141f42, 0 2px 6px #0f141f30;
}
.gv-filter-head {
  display: flex; align-items: center; gap: 10px; height: 36px; flex: none; padding: 0 10px;
  color: #c2c8ce; font: 650 12px/1 var(--display); letter-spacing: .08em;
}
.gv-filter-head::before { content: ''; width: 21px; height: 9px; background: repeating-linear-gradient(-60deg,var(--accent) 0 3px,transparent 3px 5px); }
.gv-filter-head span:last-child { margin-left: auto; font-size: 13px; }
.gv-filter-panel ul { margin: 0; padding: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: #9298a0 #272c31; }
.gv-filter-panel li {
  list-style: none; display: flex; align-items: center; justify-content: space-between;
  min-height: 44px; padding: 8px 12px; gap: 8px; border-left: 3px solid transparent;
  cursor: pointer; font: 600 14px/1.35 var(--display); transition: color .14s, background .14s, padding .2s var(--ease);
}
.gv-filter-panel li + li { border-top: 1px solid #ffffff13; }
.gv-filter-panel li span { overflow-wrap: anywhere; }
.gv-filter-panel li[aria-disabled=true] { opacity: .45; cursor: not-allowed; }
.gv-filter-panel li[data-current=true] { background: #343a42; border-left-color: var(--accent); padding-left: 16px; }
.gv-filter-panel li[aria-selected=true] { background: var(--accent); color: var(--ink); font-weight: 780; clip-path: var(--cut); }
.gv-filter-panel li svg { width: 17px; height: 17px; stroke-width: 3; }
.gv-filter-none { padding: 12px; color: #c6cbd0; font-size: 13px; }
.gv-pop-enter-active, .gv-pop-leave-active { transition: transform .23s var(--ease), opacity .17s; }
.gv-pop-enter-from, .gv-pop-leave-to { opacity: 0; transform: scaleY(.93) translateY(-4px); }
.gv-pop-leave-active { pointer-events: none; transition-duration: .12s; }
@keyframes gv-value { from { opacity: .25; transform: translateY(3px); } }
@media (max-width: 640px) {
  .gv-filter.is-stacked { --control-h: 54px; }
  .gv-filter-button, .gv-filter-input { padding-inline: 32px 26px; font-size: 13px; }
  .gv-filter-symbol { left: 9px; width: 16px; height: 16px; }
  .gv-filter-arrow { right: 8px; width: 13px; }
  .gv-filter-input { font-size: 16px; }
}
</style>
