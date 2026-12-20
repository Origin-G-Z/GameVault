<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { sortOptions } from './useLibraryFilters.js'

const selected = defineModel({ type: String, required: true })
const emit = defineEmits(['reveal', 'scroll'])
const box = ref(null)
const menu = ref(null)
const trigger = ref(null)
const open = ref(false)
const focused = ref(-1)

async function show(keyboard) {
  open.value = true
  focused.value = keyboard ? sortOptions.findIndex(opt => opt.value === selected.value) : -1
  await nextTick()
  if (!menu.value || !open.value) return
  if (menu.value.getBoundingClientRect().bottom > innerHeight - 24) emit('scroll')
  else emit('reveal')
  if (keyboard) menu.value.focus({ preventScroll: true })
}

function close() {
  open.value = false
  focused.value = -1
}

function choose(value) {
  selected.value = value
  close()
  trigger.value.focus({ preventScroll: true })
  emit('reveal')
}

function onKeydown(event) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return
  if (!['ArrowDown', 'ArrowUp', 'Enter', ' ', 'Escape'].includes(event.key)) return
  if (!open.value && event.key === 'Escape') return
  event.preventDefault()
  if (!open.value) return show(true)
  if (event.key === 'Escape') {
    close()
    trigger.value.focus({ preventScroll: true })
  } else if (event.key === 'Enter' || event.key === ' ') {
    choose(sortOptions[Math.max(0, focused.value)].value)
  } else {
    const delta = event.key === 'ArrowDown' ? 1 : -1
    const n = sortOptions.length
    const current = focused.value < 0 && delta < 0 ? 0 : focused.value
    focused.value = (current + delta + n) % n
  }
}

function dismissOutside(event) {
  if (open.value && !box.value.contains(event.target)) close()
}

onMounted(() => document.addEventListener('click', dismissOutside))
onBeforeUnmount(() => document.removeEventListener('click', dismissOutside))
</script>

<template>
  <div ref="box" class="sort-box" id="sort-box" :class="{ open }" @keydown="onKeydown"
       @focusout="$event.relatedTarget && !box.contains($event.relatedTarget) && close()">
    <button ref="trigger" type="button" class="sort-trigger" id="sort-trigger" aria-haspopup="listbox"
            :aria-expanded="open" aria-controls="sort-menu" title="排序方式" @click="open ? close() : show(false)">
      <svg class="sort-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3"/>
      </svg>
      <span class="sort-label">{{ sortOptions.find(opt => opt.value === selected).label }}</span>
      <svg class="sort-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="m6 9 6 6 6-6"/>
      </svg>
    </button>
    <ul ref="menu" class="sort-menu" id="sort-menu" role="listbox" aria-label="排序方式" :hidden="!open"
        tabindex="-1" :aria-activedescendant="focused < 0 ? undefined : 'sort-' + sortOptions[focused].value">
      <li v-for="(opt, index) in sortOptions" :key="opt.value" role="option" class="sort-option"
          :class="{ focused: focused === index }" :id="'sort-' + opt.value" :data-value="opt.value"
          :aria-selected="selected === opt.value" @mousedown.prevent @click="choose(opt.value)">
        <span>{{ opt.label }}</span>
        <svg class="sort-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3"
             stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="m5 13 4 4L19 7"/>
        </svg>
      </li>
    </ul>
  </div>
</template>
