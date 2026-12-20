import { nextTick, onBeforeUnmount, onMounted, reactive, watch } from 'vue'
import { motion } from '../../store.js'

// Vue 保留同一款游戏的节点。筛选重排时用更新前后的可见位置做过渡。
function positions(cards) {
  const result = new Map()
  for (const card of cards) {
    const rect = card.getBoundingClientRect()
    if (rect.bottom > 0 && rect.top < innerHeight) result.set(card.dataset.game, rect)
  }
  return result
}

function settle(cards, before, layout) {
  if (motion.reduce) return
  const after = positions(cards)
  const waiting = []
  let delay = 0
  for (const card of cards) {
    const to = after.get(card.dataset.game)
    if (!to) {
      waiting.push(card)
      continue
    }
    if (!before) continue
    const from = before.get(card.dataset.game)
    const x = from ? from.left - to.left : 0
    const y = from ? from.top - to.top : 0
    if (!layout && from && Math.abs(x) < 2 && Math.abs(y) < 2) continue
    const near = from && !layout && Math.abs(x) <= to.width * 1.4 && Math.abs(y) < innerHeight / 2
    const entry = near
      ? { transform: `translate(${x}px,${y}px)`, opacity: .8 }
      : { transform: `translateY(${layout ? 16 : 10}px)`, opacity: .38 }
    motion.play(card, [entry, { transform: 'none', opacity: 1 }], { duration: 340, delay })
    delay = Math.min(108, delay + 22)
  }
  motion.watch(waiting)
}

export function useCardMotion(grid, toolbar, results, query, view) {
  const cards = () => [...grid.value.querySelectorAll('.game-card')]
  const visibleCovers = reactive(new Set())
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || !target.isConnected) continue
      observer.unobserve(target)
      visibleCovers.add(target.closest('.game-card').dataset.game)
    }
  }, { rootMargin: '400px 0px' }) : null

  function observeCovers() {
    observer?.disconnect()
    grid.value.querySelectorAll('.cover-img:not([src])').forEach(image => observer?.observe(image))
  }

  onMounted(() => {
    observeCovers()
    motion.watch(cards())
  })

  watch([results, query, view], async ([, term, mode], [, previousTerm, previousMode]) => {
    const old = cards()
    const before = !motion.reduce && term === previousTerm ? positions(old) : null
    old.forEach(motion.forget)
    await nextTick()
    if (!grid.value) return
    observeCovers()
    settle(cards(), before, mode !== previousMode)
  })

  let bounce, timer, highlighted
  function clearHighlight() {
    clearTimeout(timer)
    bounce?.cancel()
    highlighted?.classList.remove('lucky-bounce')
    highlighted = bounce = null
  }

  function highlight(card, instant) {
    clearHighlight()
    const rect = card.getBoundingClientRect()
    const toolbarHeight = document.querySelector('.site-header').offsetHeight + toolbar.value.offsetHeight
    if (rect.top < toolbarHeight || rect.bottom > innerHeight - 20) {
      const offset = Math.max(toolbarHeight + 12, (innerHeight + toolbarHeight - rect.height) / 2)
      window.scrollTo({ top: scrollY + rect.top - offset, behavior: instant || motion.reduce ? 'instant' : 'smooth' })
    }
    highlighted = card
    card.classList.add('lucky-bounce')
    // translate 与入场动画的 transform 独立，连续抽取时只保留最后一次跳动。
    bounce = motion.play(card, [
      { translate: '0 0' },
      { translate: '0 -18px', offset: .22 },
      { translate: '0 0', offset: .45 },
      { translate: '0 -9px', offset: .62 },
      { translate: '0 0', offset: .8 },
      { translate: '0 -3px', offset: .9 },
      { translate: '0 0' }
    ], { duration: 620, iterations: 3, easing: 'cubic-bezier(.36,.07,.19,.97)' })
    if (!bounce) {
      timer = setTimeout(clearHighlight, 1000)
      return
    }
    const current = bounce
    const done = () => {
      if (current === bounce) clearHighlight()
    }
    current.finished.then(done, done)
  }

  function pickRandom() {
    const all = cards()
    if (!all.length) return
    const pool = all.length > 1 ? all.filter(card => card !== highlighted) : all
    highlight(pool[Math.floor(Math.random() * pool.length)])
  }

  function focusCard(id, instant = false) {
    const card = cards().find(node => node.dataset.game === id)
    if (!card) return false
    card.querySelector('.card-link').focus({ preventScroll: true })
    highlight(card, instant)
    return true
  }

  onBeforeUnmount(() => {
    clearHighlight()
    observer?.disconnect()
    cards().forEach(motion.forget)
  })

  return { showCover: (id, index) => !observer || index < 9 || visibleCovers.has(id), pickRandom, focusCard }
}
