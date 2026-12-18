// 在首帧之前恢复配色。原有的五套颜色仍使用原来的存储键和 ID。
(function () {
  'use strict';
  const STORAGE_KEY = 'gv_theme';
  const THEMES = [
    { id: 'signal',  name: '信号黄', accent: '#ffe000' },
    { id: 'indigo',  name: '靛蓝',   accent: '#a3a6ff' },
    { id: 'emerald', name: '翡翠',   accent: '#48e1ae' },
    { id: 'amber',   name: '琥珀',   accent: '#ffac50' },
    { id: 'rose',    name: '玫红',   accent: '#ff869e' },
    { id: 'ocean',   name: '海蓝',   accent: '#67ceff' }
  ];
  let current;
  function applyTheme(id) {
    current = THEMES.find(t => t.id === id) || THEMES[0];
    const root = document.documentElement;
    root.style.setProperty('--accent', current.accent);
    root.dataset.theme = current.id;
    const label = document.getElementById('theme-current');
    if (label) label.textContent = current.name;
    document.querySelectorAll('.theme-dot').forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.themeId === current.id));
    });
    return current;
  }

  function restoreTheme() {
    try { applyTheme(localStorage.getItem(STORAGE_KEY)); }
    catch { applyTheme(current?.id); }
  }
  restoreTheme();
  window.addEventListener('pageshow', event => {
    if (event.persisted) restoreTheme();
  });

  function renderThemePicker() {
    const host = document.getElementById('theme-picker');
    if (!host) return;
    host.innerHTML = `
      <button class="header-icon theme-toggle" type="button" aria-label="切换主题色" title="切换主题色"
              aria-expanded="false" aria-controls="theme-options">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <path d="M12 2.5a9.5 9.5 0 1 0 0 19c1.9 0 2.7-1.6 1.8-3.1-1.1-1.9-.3-3.4 1.9-3.4h1.7c2.6 0 4.1-2.1 4.1-4.4C21.5 6 16.9 2.5 12 2.5Z"/>
          <path stroke-width="2.7" stroke-linecap="round" d="M6.7 12.6h.1m1.7-4.3h.1m4.2-1.5h.1m3.7 2.8h.1"/>
        </svg>
      </button>
      <div id="theme-options" class="theme-options" hidden>
        <div class="theme-label">主题色 <span id="theme-current">${current.name}</span></div>
        <div class="theme-dots">${THEMES.map(t => `
          <button type="button" class="theme-dot" style="--swatch:${t.accent}" data-theme-id="${t.id}"
                  aria-pressed="${t === current}" title="${t.name}" aria-label="切换到${t.name}主题"></button>
        `).join('')}</div>
        <button type="button" class="motion-switch" data-motion-switch>
          <i aria-hidden="true"><b></b><b></b><b></b><b></b><b></b></i>
          <span>暂停动效</span>
        </button>
      </div>`;
    GV_MOTION.apply();
    host.addEventListener('click', event => {
      const button = event.target.closest('.theme-dot');
      if (!button) return;
      if (current.id === button.dataset.themeId) return;
      applyTheme(button.dataset.themeId);
      GV_MOTION.play(button, [
        { transform:'scale(.76)' }, { transform:'scale(1.13)' }, { transform:'scale(1)' }
      ], {duration:310});
      GV_MOTION.play(host.querySelector('#theme-current'), [
        { transform:'translateX(-7px)',opacity:.24 }, { transform:'translateX(0)',opacity:1 }
      ], {duration:280});
      try { localStorage.setItem(STORAGE_KEY, current.id); } catch { /* 允许仅本页换色 */ }
    });
  }
  window.GV_THEME = { get: () => current.id, apply: applyTheme, list: THEMES };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', renderThemePicker);
  } else renderThemePicker();
})();
