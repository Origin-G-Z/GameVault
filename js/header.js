// 三页共用的搜索、配色和窄屏导航。菜单彼此互斥，支持键盘关闭。
(function () {
  'use strict';

  function initHeader() {
    const header = document.querySelector('.site-header');
    if (!header) return;
    const search = header.querySelector('.search-toggle');
    const menu = header.querySelector('.menu-toggle');
    const toggles = [search, header.querySelector('.theme-toggle'), menu];
    const input = document.getElementById('header-search-input');
    let active = null;

    function show(button) {
      active = button;
      toggles.forEach(toggle => {
        const expanded = toggle === button;
        toggle.setAttribute('aria-expanded', String(expanded));
        const panel = document.getElementById(toggle.getAttribute('aria-controls'));
        if (toggle === menu) panel.classList.toggle('open', expanded);
        else panel.hidden = !expanded;
      });
      if (button === search) {
        input.focus({ preventScroll: true });
        input.select();
      } else if (button === menu && menu.matches(':focus-visible')) {
        // 窄屏导航在按钮之前，键盘打开后让 Tab 接着遍历导航链接。
        header.querySelector('.site-nav button, .site-nav a').focus({ preventScroll: true });
      }
    }

    toggles.forEach(button => {
      button.addEventListener('click', () => show(button === active ? null : button));
    });
    document.addEventListener('click', event => {
      if (!active || active.contains(event.target)) return;
      const panel = document.getElementById(active.getAttribute('aria-controls'));
      if (active === menu || !panel.contains(event.target)) show(null);
    });
    header.addEventListener('focusout', event => {
      if (event.relatedTarget && !header.contains(event.relatedTarget)) show(null);
    });
    document.addEventListener('keydown', event => {
      if (document.querySelector('dialog[open]')) return;
      if (event.key === 'Escape' && active) {
        // 首页搜索框的清空和结果同步由 index.js 处理。
        const button = active;
        show(null);
        button.focus({ preventScroll: true });
      }
      if (event.key === '/' && !document.getElementById('content-section') &&
          !event.ctrlKey && !event.altKey && !event.metaKey &&
          !event.target.matches('input, textarea, select, [contenteditable], .ai-panel *')) {
        event.preventDefault();
        show(search);
      }
    });

    // 同步吸顶栏高度和主导航定位。
    const library = document.getElementById('content-section');
    const pages = header.querySelectorAll('.site-nav a');
    let activeSection = null;
    let pending = false;
    function update() {
      header.classList.toggle('scrolled', window.scrollY > 10);
      if (library) {
        const section = library.getBoundingClientRect().top <= header.offsetHeight + 10 ? 1 : 0;
        if (section !== activeSection) {
          pages[1 - section].removeAttribute('aria-current');
          pages[section].setAttribute('aria-current', 'location');
          activeSection = section;
        }
      }
      pending = false;
    }
    function syncHeight() {
      document.documentElement.style.setProperty('--header-h', header.offsetHeight + 'px');
      if (active === menu && !menu.offsetWidth) show(null);
      update();
    }
    syncHeight();
    window.addEventListener('resize', syncHeight);
    window.addEventListener('scroll', () => {
      if (!pending) {
        pending = true;
        requestAnimationFrame(update);
      }
    }, { passive: true });
  }
  document.addEventListener('DOMContentLoaded', initHeader);
})();
