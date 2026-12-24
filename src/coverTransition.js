import { motion } from './motion.js'

const key = 'gv-cover'
const visible = box => box.width > 0 && box.height > 0 && box.top < innerHeight && box.bottom > 0

function bounds(element) {
  const { top, left, width, height, bottom } = element.getBoundingClientRect()
  return { top, left, width, height, bottom }
}

function consume() {
  try {
    const data = sessionStorage.getItem(key)
    sessionStorage.removeItem(key)
    return JSON.parse(data)
  } catch { return null }
}

// 只传递几何位置和游戏编号。图片始终取自目标页，等待 Vue 异步加载完成。
export function installCoverTransition(page) {
  if (!['library', 'catalog', 'detail'].includes(page)) return
  const detail = page === 'detail'
  const id = new URLSearchParams(location.search).get('id')
  let origin, pending, cancel
  document.addEventListener('click', event => {
    pending = null
    if (detail || event.defaultPrevented || event.button || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const link = event.target.closest('a.card-link, a.index-main')
    if (!link || link.target || !new URL(link.href).pathname.endsWith('/detail.html')) return
    const card = link.closest('[data-game]')
    const image = card?.querySelector('.cover-img, .index-cover img')
    if (image) pending = { id: card.dataset.game, from: bounds(image.parentElement), page }
  })
  // 封面单独过渡，避免整页快照先把异步加载画面冻结。
  window.addEventListener('pageswap', event => {
    if (pending || (origin && event.activation?.entry?.url?.includes('/' + origin.page + '.html'))) {
      event.viewTransition?.skipTransition()
    }
  })
  window.addEventListener('pagehide', () => {
    cancel?.()
    const art = detail && origin && document.querySelector('.game-art')
    const data = art ? { id, page: origin.page, back: true, from: bounds(art), top: origin.from.top } : pending
    pending = null
    if (!data || motion.reduce || !visible(data.from)) return
    try {
      sessionStorage.setItem(key, JSON.stringify({ ...data, at: Date.now(), width: innerWidth, height: innerHeight }))
    } catch { /* 禁止存储时保留普通页面过渡。 */ }
  })
  function arrive() {
    const data = consume()
    pending = null
    if (!data || motion.reduce || location.hash || Date.now() - data.at > 5000 ||
        data.width !== innerWidth || data.height !== innerHeight || !/^[\w-]+$/.test(data.id) ||
        (detail ? data.back || id !== data.id : !data.back || data.page !== page)) return
    if (detail) origin = data
    const selector = detail ? '.game-art' : '[data-game="' + data.id + '"] ' + (page === 'catalog' ? '.index-cover img' : '.cover-img')
    const events = new AbortController()
    const observer = new MutationObserver(find)
    const timer = setTimeout(stop, 3000)
    let animation, ghost, target
    function stop() {
      events.abort()
      observer.disconnect()
      clearTimeout(timer)
      animation?.cancel()
      ghost?.remove()
      target?.classList.remove('cover-landing')
    }
    cancel = stop
    for (const type of ['wheel', 'pointerdown', 'keydown', 'resize']) {
      window.addEventListener(type, stop, { signal: events.signal, passive: true })
    }
    function find() {
      const image = document.querySelector(selector)
      if (!image) return
      observer.disconnect()
      target = image
      target.classList.add('cover-landing')
      requestAnimationFrame(async () => {
        if (events.signal.aborted || motion.reduce) return stop()
        if (!detail) {
          const y = bounds(image.parentElement).top - data.top
          if (Math.abs(y) > 6) window.scrollBy({ top: y, behavior: 'instant' })
        }
        ghost = new Image()
        ghost.src = image.currentSrc || image.src || image.dataset.src
        ghost.alt = ''
        ghost.className = 'cover-flight'
        try {
          await Promise.all([ghost.decode(), document.activeViewTransition?.finished])
        } catch { return stop() }
        if (events.signal.aborted || !image.isConnected || motion.reduce) return stop()
        const end = bounds(detail ? image : image.parentElement)
        if (!visible(end)) return stop()
        const start = data.from
        ghost.style.cssText = `position:fixed;pointer-events:none;z-index:90;object-fit:cover;max-width:none;left:${end.left}px;top:${end.top}px;width:${end.width}px;height:${end.height}px;transform-origin:0 0`
        document.body.append(ghost)
        target.classList.remove('cover-landing')
        motion.play(target, [{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay: 350 })
        animation = motion.play(ghost, [
          { transform: `translate(${start.left - end.left}px,${start.top - end.top}px) scale(${start.width / end.width},${start.height / end.height})`, opacity: 1 },
          { transform: 'none', opacity: 1, offset: .78 },
          { transform: 'none', opacity: 0 },
        ], { duration: 530, easing: 'cubic-bezier(.22,.64,.23,1)' })
        if (animation) animation.finished.then(stop, stop)
        else stop()
      })
    }
    observer.observe(document.body, { childList: true, subtree: true })
    find()
  }
  window.addEventListener('pageshow', event => { if (event.persisted) arrive() })
  arrive()
}
