import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

export const pad = value => String(value).padStart(2, '0')

// 离屏、后台、弹层遮挡时让动画停在当前帧，恢复后继续播放。
export function usePlayback(element, initial = false) {
  const playing = ref(initial)
  let observer
  let visible = initial

  function update(event) {
    const covered = document.hidden || document.body.classList.contains('ai-open') || document.querySelector('dialog[open]')
    playing.value = visible && !covered && event?.type !== 'pagehide'
    // 仅切换循环动画，保留 motion.watch 写入的一次性入场标记。
    element.value?.classList.toggle('playing', playing.value)
  }

  onMounted(() => {
    if (!element.value) return
    if ('IntersectionObserver' in window) {
      observer = new IntersectionObserver(([entry]) => {
        visible = entry.intersectionRatio >= .01
        update()
      }, { threshold: .01 })
      observer.observe(element.value)
    } else {
      visible = true
    }
    update()
    document.addEventListener('gv-overlay', update)
    document.addEventListener('visibilitychange', update)
    window.addEventListener('pageshow', update)
    window.addEventListener('pagehide', update)
  })

  onBeforeUnmount(() => {
    observer?.disconnect()
    document.removeEventListener('gv-overlay', update)
    document.removeEventListener('visibilitychange', update)
    window.removeEventListener('pageshow', update)
    window.removeEventListener('pagehide', update)
  })
  return playing
}

// 封套与地图共用键盘操作。只有焦点在选项时才将它移至新选项。
export function navigateChapter(event, selector, change) {
  if (event.altKey || event.ctrlKey || event.metaKey) return
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
  event.preventDefault()
  const section = event.currentTarget
  change(event.key === 'ArrowRight' ? 1 : -1)
  if (event.target.matches(selector)) {
    nextTick(() => section.querySelector(selector + '[aria-pressed=true]')?.focus({ preventScroll: true }))
  }
}

// 从详情页返回时还原光盘和站点，不为每次切换增加一条后退记录。
export function remember(selection) {
  try { history.replaceState({ ...history.state, ...selection }, '') }
  catch { /* 浏览器限制历史记录写入时，切换仍在当前页生效。 */ }
}
