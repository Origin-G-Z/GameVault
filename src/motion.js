// 全站共用的动效偏好、入场观察和短动画。正文、数据与交互不依赖动画完成。
export const motion = (() => {
  'use strict';
  const system = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  const running = new Set();
  // 规则随 HTML 在首帧前生效，避免异步加载 Vue 时错过跨页过渡。
  const transitions = document.getElementById('page-transitions');
  // 快速跳转或改变窗口大小会让浏览器中止尚未就绪的跨页动画。
  function watchNavigation(event) {
    event.viewTransition?.ready.catch(error => {
      if (error.name !== 'AbortError') console.warn('页面过渡未完成', error);
    });
  }
  window.addEventListener('pageswap', watchNavigation);
  window.addEventListener('pagereveal', watchNavigation);
  const key = 'gv_motion';
  let paused = false;
  const reduced = () => system.matches || paused;

  function apply() {
    const off = reduced();
    const resume = !off && root.dataset.motion === 'off';
    root.dataset.motion = off ? 'off' : 'on';
    transitions.media = off ? 'not all' : 'all';
    if (off) {
      running.forEach(animation => animation.cancel());
      const navigation = document.activeViewTransition;
      if (navigation) {
        navigation.ready.catch(() => { /* 跳过跨页过渡时 ready 会按规范中止。 */ });
        navigation.skipTransition();
      }
    }
    // 重新开启动效时保留当前画面，仅恢复循环，避免重播首屏入场。
    if (resume && document.getAnimations) {
      for (const animation of document.getAnimations()) {
        if (animation.animationName && Number.isFinite(animation.effect?.getTiming().iterations)) animation.finish();
      }
    }
    document.querySelectorAll('[data-motion-switch]').forEach(button => {
      button.disabled = system.matches;
      const label = system.matches ? '系统已减弱动效' : off ? '开启动效' : '暂停动效';
      button.title = label;
      button.setAttribute('aria-label', label);
      button.querySelector('span').textContent = system.matches ? '已减弱动效' : label;
    });
    document.dispatchEvent(new Event('gv-motion'));
  }
  function restore() {
    try { paused = localStorage.getItem(key) === 'off'; } catch { /* 仅本页 */ }
    apply();
  }
  restore();
  system.addEventListener('change', apply);
  window.addEventListener('pageshow', event => { if (event.persisted) restore(); });
  window.addEventListener('storage', event => { if (event.key === key || !event.key) restore(); });
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-motion-switch]');
    if (!button || system.matches) return;
    paused = !paused;
    try { localStorage.setItem(key, paused ? 'off' : 'on'); } catch { /* 仅本页 */ }
    apply();
  });

  // 只跟踪有限时长的互动动画，切换到静态模式时立即显示最终样式。
  function play(el, frames, options = {}) {
    if (reduced() || !el?.animate) return null;
    const animation = el.animate(frames, {
      duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards', ...options
    });
    running.add(animation);
    animation.onfinish = animation.oncancel = () => running.delete(animation);
    return animation;
  }

  // 同一帧进入视口的卡片只依次错开少量时间。离开后不再重复入场。
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    let order = 0;
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || !target.isConnected) continue;
      observer.unobserve(target);
      if (reduced()) continue;
      target.style.setProperty('--delay', Math.min(5, order++) * 48 + 'ms');
      target.classList.add('arrived');
      const digit = target.querySelector('.stat-num');
      if (digit) roll(digit, (order - 1) * 55);
    }
  }) : null;

  function watch(elements) {
    if (reduced() || !observer) return;
    for (const element of elements) if (!element.classList.contains('arrived')) observer.observe(element);
  }

  // 数字本身始终保留最终值。相邻字轮以 transform 滚动，避免每帧重排。
  function roll(element, delay = 0) {
    const number = element.firstChild;
    if (reduced() || !element.animate || number?.nodeType !== Node.TEXT_NODE) return;
    const slots = document.createElement('span');
    slots.className = 'number-slots';
    for (const char of number.data) {
      if (!/\d/.test(char)) { slots.append(char); continue; }
      const cell = document.createElement('span');
      cell.className = 'number-slot';
      cell.textContent = char;
      const reel = document.createElement('i');
      reel.setAttribute('aria-hidden', 'true');
      reel.dataset.digits = Array.from({ length: 7 }, (_, i) => (+char + 10 - i) % 10).join('\n');
      cell.append(reel);
      slots.append(cell);
    }
    number.replaceWith(slots);
    const reels = [...slots.querySelectorAll('i')];
    const animations = reels.map((reel, i) => play(reel, [
      { transform: 'translateY(-6em)' }, { transform: 'translateY(0)' }
    ], { duration: 710 + i * 58, delay, easing: 'cubic-bezier(.15,.68,.26,1)' }));
    Promise.allSettled(animations.map(a => a.finished)).then(() => slots.replaceWith(number));
  }

  function favorite(button, on) {
    play(button.querySelector('svg'), [
      { transform: 'scale(1)' }, { transform: 'scale(.68)', offset: .19 },
      { transform: on ? 'scale(1.38) rotate(-8deg)' : 'scale(1.09)', offset: .51 },
      { transform: 'scale(1)' }
    ], { duration: 425, easing: 'ease-out' });
    if (on && !reduced()) {
      const spark = document.createElement('i');
      spark.className = 'favorite-flash';
      spark.setAttribute('aria-hidden', 'true');
      button.append(spark);
      const flash = play(spark, [{ transform: 'scale(.28)', opacity: 1 }, { transform: 'scale(1.25)', opacity: 0 }],
        { delay: 75, duration: 500, easing: 'ease-out' });
      if (flash) flash.onfinish = flash.oncancel = () => { running.delete(flash); spark.remove(); };
      else spark.remove();
    }
  }


  return { get reduce() { return reduced(); }, apply, play, roll, favorite, watch,
    forget(element) { observer?.unobserve(element); } };
})();
