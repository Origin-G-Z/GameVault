// 游戏库的筛选、排序和卡片交互。
const appEl = document.getElementById('app');
const heartIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><path d="M12 21 3.8 12.9C-1 7.5 5.4 1 10.9 5.6L12 6.7l1.1-1.1C18.6 1 25 7.5 20.2 12.9Z"/></svg>';
const clockIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></svg>';
const starIcon = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="m12 1 3.2 6.9L23 9l-5.6 5.4 1.4 7.6-6.8-3.6L5.2 22l1.4-7.6L1 9l7.8-1.1Z"/></svg>';
const library = document.getElementById('content-section');

let viewMode = 'grid';
try {
  if (localStorage.getItem('gv_view') === 'list') viewMode = 'list';
} catch { /* 关闭存储时仍能在本页切换 */ }
let filtersOpen = false;

// ================= 状态管理 =================
let favorites = GV_FAVORITES.read();

let activeTab = 'all';
let activePlatform = '全部';
let activeGenre = '全部';
let searchQuery = '';
let activeSort = 'default';   // default | hours | rating | title

// ================= URL 状态同步 =================
// 把筛选条件写进地址栏：刷新不丢、可分享、浏览器前进后退可用
function readUrlState() {
  const p = new URLSearchParams(window.location.search);
  searchQuery = (p.get('q') || '').trim();
  activePlatform = p.get('platform') || '全部';
  activeGenre = p.get('genre') || '全部';
  activeTab = p.get('tab') === 'fav' ? 'fav' : 'all';
  const sort = p.get('sort');
  activeSort = ['hours', 'rating', 'title'].indexOf(sort) > -1 ? sort : 'default';
}

function libraryParams() {
  const p = new URLSearchParams();
  if (searchQuery) p.set('q', searchQuery);
  if (activePlatform !== '全部') p.set('platform', activePlatform);
  if (activeGenre !== '全部') p.set('genre', activeGenre);
  if (activeTab === 'fav') p.set('tab', 'fav');
  if (activeSort !== 'default') p.set('sort', activeSort);

  return p;
}

function syncUrlState() {
  const qs = libraryParams().toString();
  try {
    history.replaceState(null, '', window.location.pathname + (qs ? '?' + qs : ''));
  } catch (e) {
    /* 个别环境（如某些 file:// 策略）不允许改写地址，忽略即可 */
  }
}

// ================= 通用小工具 =================
function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

// 把搜索命中的部分包成 <mark>，让用户一眼看到为什么被搜出来
function highlightMatch(text, query) {
  const safeText = escapeHtml(text);
  if (!query) return safeText;

  const haystack = String(text).toLowerCase();
  const needle = String(query).toLowerCase();
  let out = '';
  let from = 0;

  while (true) {
    const pos = haystack.indexOf(needle, from);
    if (pos === -1) {
      out += escapeHtml(String(text).slice(from));
      break;
    }
    out += escapeHtml(String(text).slice(from, pos));
    out += '<mark class="hl">' + escapeHtml(String(text).slice(pos, pos + needle.length)) + '</mark>';
    from = pos + needle.length;
  }
  return out;
}

// 排序：默认保留 registry 里的收录顺序
function sortGames(list) {
  const arr = list.slice();
  if (activeSort === 'hours') {
    arr.sort(function (a, b) { return (Number(b.hours) || 0) - (Number(a.hours) || 0); });
  } else if (activeSort === 'rating') {
    arr.sort(function (a, b) { return (Number(b.rating) || 0) - (Number(a.rating) || 0); });
  } else if (activeSort === 'title') {
    arr.sort(function (a, b) { return a.title.localeCompare(b.title, 'zh'); });
  }
  return arr;
}

// ================= 最近浏览 =================
const RECENT_KEY = 'gv_recent';
const RECENT_MAX = 5;

function getRecentIds() {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
    return Array.isArray(raw) ? raw.slice(0, RECENT_MAX) : [];
  } catch (e) {
    return [];
  }
}

function renderRecentStrip() {
  const ids = getRecentIds().filter(function (id) {
    return GAMES.some(function (g) { return g.id === id; });
  });
  if (!ids.length) return '';

  const items = ids.map(function (id) {
    const g = GAMES.filter(function (x) { return x.id === id; })[0];
    return `
      <a class="recent-item" data-id="${g.id}" href="${escapeHtml(GV_LINKS.review(g.id))}" title="${escapeHtml(g.title)}">
        <img src=".${g.cover}" alt="" loading="lazy">
        <span class="recent-name">${escapeHtml(g.title)}</span>
      </a>`;
  }).join('');

  return `
    <section class="recent-strip" aria-label="最近浏览">
      <div class="recent-head">
        <span class="recent-title">最近看过</span>
        <span class="recent-hint">共 ${ids.length} 款</span>
      </div>
      <div class="recent-list">${items}</div>
    </section>`;
}

// 累计游玩时长：由 registry.js 中每款游戏的 hours 字段实时求和，无需手动维护
// 整数时不显示小数位（2077 而不是 2077.0），有小数时保留一位
const totalHoursRaw = GAMES.reduce((sum, g) => sum + (Number(g.hours) || 0), 0);
const totalHours = Number.isInteger(totalHoursRaw)
  ? String(totalHoursRaw)
  : totalHoursRaw.toFixed(1);

// ================= 渲染逻辑 =================
// 排序选项：自定义下拉用，顺序即菜单顺序
const SORT_OPTIONS = [
  { v: 'default', t: '默认排序' },
  { v: 'hours', t: '按时长' },
  { v: 'rating', t: '按评分' },
  { v: 'title', t: '按名称' }
];

function getSortLabel(value) {
  const hit = SORT_OPTIONS.filter(function (o) { return o.v === value; })[0];
  return hit ? hit.t : SORT_OPTIONS[0].t;
}

function renderHeaderControls() {
  // 自定义下拉：原生 <select> 的弹层由系统绘制，无法美化
  const sortMenu = SORT_OPTIONS.map(function (o) {
    const on = activeSort === o.v;
    return `<li role="option" class="sort-option" data-value="${o.v}" aria-selected="${on}">
        <span>${o.t}</span>
        <svg class="sort-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="m5 13 4 4L19 7"/>
        </svg>
      </li>`;
  }).join('');

  return `
    <div class="control-panel">
      <div class="tabs" role="group" aria-label="游戏范围">
        <button class="tab-btn ${activeTab === 'all' ? 'active' : ''}" data-tab="all" aria-pressed="${activeTab === 'all'}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/></svg>
          全部游戏 <span class="count">${GAMES.length}</span>
        </button>
        <button class="tab-btn ${activeTab === 'fav' ? 'active' : ''}" data-tab="fav" aria-pressed="${activeTab === 'fav'}">
          ${heartIcon} 我喜欢的 <span class="count" id="fav-count">${favorites.length}</span>
        </button>
      </div>

      <div class="control-right">
        <label class="search-box">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="10.6" cy="10.6" r="7.5"/><path d="m16 16 5.2 5.2"/></svg>
          <input type="search" id="search-input" placeholder="搜索游戏名称" value="${escapeHtml(searchQuery)}" title="按 / 快速聚焦" aria-label="搜索游戏名称" autocomplete="off">
          <kbd class="search-kbd" aria-hidden="true">/</kbd>
        </label>
        <button class="filter-toggle" id="filter-toggle" type="button" aria-expanded="${filtersOpen}" aria-controls="filters">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
            <path d="M2 7h3m5 0h12M2 17h12m5 0h3"/><circle cx="7.5" cy="7" r="2.5"/><circle cx="16.5" cy="17" r="2.5"/>
          </svg>
          筛选
        </button>

        <div class="sort-box" id="sort-box">
          <button type="button" class="sort-trigger" id="sort-trigger"
                  aria-haspopup="listbox" aria-expanded="false" aria-controls="sort-menu" title="排序方式">
            <svg class="sort-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3"/>
            </svg>
            <span class="sort-label">${getSortLabel(activeSort)}</span>
            <svg class="sort-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="m6 9 6 6 6-6"/>
            </svg>
          </button>
          <ul class="sort-menu" id="sort-menu" role="listbox" aria-label="排序方式" hidden>${sortMenu}</ul>
        </div>
      </div>
      <div class="view-switch" role="group" aria-label="游戏库工具">
        <button type="button" class="toolbar-lucky" title="随机推荐" aria-label="随机推荐游戏">${document.querySelector('#lucky-btn svg').outerHTML}</button>
        <button type="button" data-view="grid" aria-label="网格视图" title="网格视图" aria-pressed="${viewMode === 'grid'}">
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z"/></svg>
        </button>
        <button type="button" data-view="list" aria-label="列表视图" title="列表视图" aria-pressed="${viewMode === 'list'}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="M2 5h3m3 0h14M2 12h3m3 0h14M2 19h3m3 0h14"/></svg>
        </button>
      </div>
    </div>
  `;
}

// 已选条件标签：点单个 ✕ 取消该条件，也可一键清除
function renderActiveChips() {
  const chips = [];
  if (searchQuery) chips.push({ k: 'q', label: '关键词：' + searchQuery });
  if (activeTab === 'fav') chips.push({ k: 'tab', label: '我喜欢的' });
  if (activePlatform !== '全部') chips.push({ k: 'platform', label: '平台：' + activePlatform });
  if (activeGenre !== '全部') chips.push({ k: 'genre', label: '类型：' + activeGenre });

  if (!chips.length) return '';

  const items = chips.map(function (c) {
    return `<button class="active-chip" data-clear="${c.k}" title="取消该条件">
      ${escapeHtml(c.label)}<span class="chip-x" aria-hidden="true">✕</span>
    </button>`;
  }).join('');

  return `<div class="active-chips">
    <span class="chips-label">筛选：</span>
    ${items}
    ${chips.length > 1 ? '<button class="chip-clear-all" data-clear="all">清除全部</button>' : ''}
  </div>`;
}

// ================= 筛选按钮渲染 =================
// 类型标签默认只展示占比最高的若干个，其余折叠进「更多」里
const GENRE_VISIBLE_COUNT = 10;
let genreExpanded = false;   // 类型筛选是否已展开

// 统计每个标签出现的游戏数，按数量降序（同数量按名称排，保证顺序稳定）
function sortTagsByCount(list, key) {
  const counter = {};
  GAMES.forEach(g => g[key].forEach(v => { counter[v] = (counter[v] || 0) + 1; }));
  return list
    .slice()
    .sort((a, b) => (counter[b] || 0) - (counter[a] || 0) || a.localeCompare(b, 'zh'));
}

function renderFilterBtns(list, current, type) {
  const isGenre = type === 'genre';
  const label = isGenre ? '类型' : '平台';

  // 类型按占比排序后再决定展示哪些
  const sorted = sortTagsByCount(list, isGenre ? 'genres' : 'platforms');

  let visible = sorted;
  let hidden = [];
  if (isGenre && !genreExpanded && sorted.length > GENRE_VISIBLE_COUNT) {
    visible = sorted.slice(0, GENRE_VISIBLE_COUNT);
    hidden = sorted.slice(GENRE_VISIBLE_COUNT);
  }

  const btn = (item) =>
    `<button class="filter-btn ${current === item ? 'active' : ''}" data-type="${type}" data-val="${item}" aria-pressed="${current === item}">${item}</button>`;

  // 折叠状态下，若当前选中的是隐藏项，把它"提"到可见区末尾，
  // 否则用户收起后看不到自己选了什么，容易困惑。
  let pinnedActive = null;
  if (isGenre && !genreExpanded && hidden.includes(current)) {
    pinnedActive = current;
    hidden = hidden.filter(i => i !== current);
  }

  // 「更多」按钮：展开时有收起，折叠时显示剩余数量
  let moreBtn = '';
  if (isGenre && sorted.length > GENRE_VISIBLE_COUNT) {
    moreBtn = genreExpanded
      ? `<button class="filter-more-btn expanded" id="genre-more-btn" aria-expanded="true">
           <span>收起</span>
           <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 15 6-6 6 6"/></svg>
         </button>`
      : `<button class="filter-more-btn" id="genre-more-btn" aria-expanded="false">
           <span>更多 ${hidden.length}</span>
           <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>
         </button>`;
  }

  return `
    <div class="filter-group ${isGenre ? 'filter-group-genre' : ''}">
      <span class="filter-label">${label}</span>
      <div class="filter-chips">
        <button class="filter-btn ${current === '全部' ? 'active' : ''}" data-type="${type}" data-val="全部" aria-pressed="${current === '全部'}">全部</button>
        ${visible.map(btn).join('')}
        ${pinnedActive ? btn(pinnedActive) : ''}
        ${moreBtn}
      </div>
    </div>
  `;
}

// ================= 空状态 =================
// 根据"为什么没结果"给出不同的提示和对应的解决按钮
function renderEmptyState() {
  const conds = [];
  if (searchQuery) conds.push(`关键词「${searchQuery}」`);
  if (activePlatform !== '全部') conds.push(`平台「${activePlatform}」`);
  if (activeGenre !== '全部') conds.push(`类型「${activeGenre}」`);
  if (activeTab === 'fav') conds.push('「我喜欢的」');

  // 收藏夹本身为空
  if (activeTab === 'fav' && favorites.length === 0) {
    return `
      <div class="empty-state">
        <div class="empty-icon">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1L12 21l7.7-7.6 1.1-1a5.5 5.5 0 0 0 0-7.8Z"/>
          </svg>
        </div>
        <h3 class="empty-title">收藏夹还是空的</h3>
        <p class="empty-desc">在游戏卡片右上角点击爱心，就能把喜欢的游戏收进这里。</p>
        <div class="empty-actions">
          <button class="empty-btn primary" data-empty-action="show-all">去逛逛全部游戏</button>
        </div>
      </div>`;
  }

  const condText = conds.length ? conds.join(' + ') : '当前条件';

  return `
    <div class="empty-state">
      <div class="empty-icon">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="10.5" cy="10.5" r="6.5"/>
          <path d="m20 20-4.7-4.7"/>
          <path d="M10.5 7.5v6M7.5 10.5h6" opacity="0.45"/>
        </svg>
      </div>
      <h3 class="empty-title">没有找到符合条件的游戏</h3>
      <p class="empty-desc">你正在筛选：<strong>${escapeHtml(condText)}</strong><br>试试放宽条件，或者清空后重新找找。</p>
      <div class="empty-actions">
        <button class="empty-btn primary" data-empty-action="reset">清空全部筛选</button>
        ${activeTab === 'fav' ? '<button class="empty-btn" data-empty-action="show-all">查看全部游戏</button>' : ''}
        <button class="empty-btn" data-empty-action="lucky">随机推荐一款</button>
      </div>
    </div>`;
}

// 重置所有筛选条件并重建页面
function resetAllFilters() {
  activeTab = 'all';
  activePlatform = '全部';
  activeGenre = '全部';
  searchQuery = '';
  genreExpanded = false;
  filtersOpen = false;
  initLibrary();

  syncUrlState();
}

// 掷骰子：点击时让按钮上的骰子转一圈，强化"抽一次"的反馈
function spinDice() {
  const trigger = document.activeElement?.closest('#lucky-btn, .toolbar-lucky');
  const icon = (trigger || document.getElementById('lucky-btn')).querySelector('svg');
  if (!icon || typeof icon.animate !== 'function') return;

  if (GV_MOTION.reduce) return;

  GV_MOTION.play(icon, [
    { transform: 'rotate(0deg) scale(1)' },
    { transform: 'rotate(200deg) scale(1.18)', offset: 0.55 },
    { transform: 'rotate(360deg) scale(1)' }
  ], {
    duration: 620,
    easing: 'cubic-bezier(0.34, 1.15, 0.64, 1)'
  });
}

// 随机推荐：在当前可见的卡片里抽一款，让它原地上下跳动
// 注意：这里不重置筛选、不重新渲染列表，
// 避免整页卡片"消失再重新加载"的观感。
function rollLuckyGame() {
  spinDice();

  const cards = [...document.querySelectorAll('#game-grid .game-card')];

  // 当前没有任何卡片（空状态）时才退回全部游戏
  if (!cards.length) {
    resetAllFilters();
    const retry = [...document.querySelectorAll('#game-grid .game-card')];
    if (!retry.length) return;
    animateLuckyCard(retry[Math.floor(Math.random() * retry.length)]);
    return;
  }

  // 避免连续两次抽到同一张，显得随机性更好
  let pool = cards;
  if (cards.length > 1) {
    const last = document.querySelector('.game-card.lucky-bounce');
    if (last) pool = cards.filter(c => c !== last);
  }

  animateLuckyCard(pool[Math.floor(Math.random() * pool.length)]);
}

// 跳动动画实例：只保留一个，连点时先取消上一轮
let luckyAnim = null;
let luckyTimer = null;

// 让指定卡片上下跳动：只添加一个高亮 class，位移交给 Web Animations API
// 这样做的好处是完全不触碰 CSS 的 animation 属性，
// 不会顶掉卡片自身的入场动画，也就不会出现"消失再重新加载"的闪烁。
function animateLuckyCard(card, instant = false) {
  if (!card) return;

  // 清理上一轮
  if (luckyAnim) {
    try { luckyAnim.cancel(); } catch (e) { /* 已结束则忽略 */ }
    luckyAnim = null;
  }
  if (luckyTimer) {
    clearTimeout(luckyTimer);
    luckyTimer = null;
  }
  document.querySelectorAll('.game-card.lucky-bounce').forEach(c => c.classList.remove('lucky-bounce'));

  // 卡片不在视口内时，才做一次最小幅度的滚动，否则用户看不到跳动
  const rect = card.getBoundingClientRect();
  const topLimit = document.querySelector('.site-header').offsetHeight + document.querySelector('.filter-wrapper').offsetHeight;
  const bottomLimit = window.innerHeight - 20;
  if (rect.top < topLimit || rect.bottom > bottomLimit) {
    const y = window.scrollY + rect.top - Math.max(topLimit + 12, (window.innerHeight + topLimit - rect.height) / 2);
    window.scrollTo({ top: y, behavior: instant || GV_MOTION.reduce ? 'instant' : 'smooth' });
  }

  card.classList.add('lucky-bounce');

  if (!GV_MOTION.reduce && typeof card.animate === 'function') {
    // 用独立的 translate 属性做位移：
    // 卡片自身的入场动画占用 transform，translate 与它互不干扰
    luckyAnim = GV_MOTION.play(card, [
      { translate: '0 0' },
      { translate: '0 -18px', offset: 0.22 },
      { translate: '0 0', offset: 0.45 },
      { translate: '0 -9px', offset: 0.62 },
      { translate: '0 0', offset: 0.80 },
      { translate: '0 -3px', offset: 0.90 },
      { translate: '0 0' }
    ], {
      duration: 620,
      iterations: 3,          // 共约 1.9 秒
      easing: 'cubic-bezier(0.36, 0.07, 0.19, 0.97)'
    });

    const animation = luckyAnim;
    const cleanup = () => {
      if (luckyAnim !== animation) return;
      card.classList.remove('lucky-bounce');
      luckyAnim = null;
    };
    animation.finished.then(cleanup, cleanup);
  } else {
    // 降级：不支持 WAAPI 或用户要求减少动效时，只保留高亮，1 秒后移除
    luckyTimer = setTimeout(function () {
      card.classList.remove('lucky-bounce');
      luckyTimer = null;
    }, 1000);
  }
}

// 筛选和排序时只测量当前可见的卡片。先读布局，再统一写入动画。
// 两次排版间距离太大就近淡入，避免整行从文字上飞过。
function cardPositions(grid) {
  const before = new Map();
  for (const card of grid.querySelectorAll('.game-card')) {
    const rect = card.getBoundingClientRect();
    if (rect.bottom > 0 && rect.top < innerHeight) before.set(card.dataset.game, rect);
  }
  return before;
}

function settleCards(grid, before, mode) {
  if (GV_MOTION.reduce) return;
  const cards = [...grid.querySelectorAll('.game-card')];
  if (!before && mode !== 'search') {
    GV_MOTION.watch(cards);
    return;
  }
  let delay = 0;
  const waiting = [];
  const positions = cardPositions(grid);
  for (const card of cards) {
    const to = positions.get(card.dataset.game);
    if (!to) { waiting.push(card); continue; }
    if (mode === 'search') continue;
    const from = before.get(card.dataset.game);
    const x = from ? from.left - to.left : 0;
    const y = from ? from.top - to.top : 0;
    if (mode !== 'layout' && from && Math.abs(x) < 2 && Math.abs(y) < 2) continue;
    const near = from && mode !== 'layout' && Math.abs(x) <= to.width * 1.4 && Math.abs(y) < innerHeight / 2;
    const entry = near
      ? {transform:`translate(${x}px,${y}px)`,opacity:.8}
      : {transform:`translateY(${mode === 'layout' ? 16 : 10}px)`,opacity:.38};
    GV_MOTION.play(card, [entry, {transform:'none',opacity:1}], {duration:340, delay});
    delay = Math.min(108, delay + 22);
  }
  GV_MOTION.watch(waiting);
}

function renderCards(mode = 'update') {
  GV_LINKS.update(libraryParams());
  const grid = document.getElementById('game-grid');
  if (!grid) return;
  coverObserver?.disconnect();
  const before = mode === 'search' || !grid.children.length || GV_MOTION.reduce ? null : cardPositions(grid);
  grid.querySelectorAll('.game-card').forEach(GV_MOTION.forget);

  const filteredGames = sortGames(GAMES.filter(g => {
    const isFav = favorites.includes(g.id);
    if (activeTab === 'fav' && !isFav) return false;
    if (activePlatform !== '全部' && !g.platforms.includes(activePlatform)) return false;
    if (activeGenre !== '全部' && !g.genres.includes(activeGenre)) return false;
    if (searchQuery && !g.title.toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  }));

  if (filteredGames.length === 0) {
    grid.innerHTML = renderEmptyState();
    return;
  }

  grid.innerHTML = filteredGames.map((g, index) => {
    const isFav = favorites.includes(g.id);
    // 评分与时长均为 registry.js 中的固定真实数据；缺失时显示占位符，不再使用随机数
    const rating = (g.rating !== undefined && g.rating !== null) ? Number(g.rating).toFixed(1) : '—';
    const displayHours = (g.hours !== undefined && g.hours !== null) ? g.hours : '—';

    return `
      <article class="game-card" data-game="${g.id}">
        <div class="card-cover">
          <div class="skeleton"></div>
          <img ${index < 9 ? `src=".${g.cover}"` : ''} alt="" class="cover-img is-loading" data-src=".${g.cover}">
        </div>
        <div class="card-content">
          <div class="card-heading">
            <h2 class="card-title"><a class="card-link" href="${escapeHtml(GV_LINKS.review(g.id))}">${highlightMatch(g.title, searchQuery)}</a></h2>
            <div class="card-en" lang="en">${escapeHtml(g.en)}</div>
          </div>
          <div class="card-meta">
            <span class="meta-rating" aria-label="评分 ${rating}">${starIcon}${rating}</span>
            <span class="meta-hours">${clockIcon}${displayHours} 小时</span>
          </div>
          <p class="card-desc">${escapeHtml(g.desc)}</p>
          <div class="card-tags">
            ${g.platforms.map(p => `<span class="tag tag-platform">${p}</span>`).join('')}
            ${g.genres.map(genre => `<span class="tag tag-genre">${genre}</span>`).join('')}
          </div>
        </div>
        <button type="button" class="card-preview" aria-haspopup="dialog" title="海报预览"
                aria-label="预览 ${String(GAMES.indexOf(g) + 1).padStart(2, '0')} ${escapeHtml(g.title)}">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path d="M9 3H3v6M15 3h6v6M9 21H3v-6M15 21h6v-6"/><path d="M8 12h8m-4-4v8"/>
          </svg>
          <span>${String(GAMES.indexOf(g) + 1).padStart(2, '0')}</span>
        </button>
        <button type="button" class="card-fav-btn ${isFav ? 'is-fav' : ''}" data-id="${g.id}"
                aria-label="喜欢${escapeHtml(g.title)}" aria-pressed="${isFav}" title="${isFav ? '取消喜欢' : '加入喜欢'}">
          ${heartIcon}
        </button>
      </article>
    `;
  }).join('');

  syncCoverImages(grid);
  settleCards(grid, before, mode);
}

// 封面提前 400px 加载。切换搜索结果时复用观察器，停止监听旧卡片。
const coverObserver = 'IntersectionObserver' in window
  ? new IntersectionObserver((entries, observer) => {
    for (const { target, isIntersecting } of entries) {
      if (!isIntersecting || !target.isConnected) continue;
      observer.unobserve(target);
      target.src = target.dataset.src;
    }
  }, { rootMargin: '400px 0px' })
  : null;

function syncCoverImages(grid) {
  grid.querySelectorAll('.cover-img').forEach(img => {
    const done = () => {
      img.classList.remove('is-loading');
      img.classList.add('is-loaded');
      img.closest('.card-cover').classList.add('loaded');
    };
    if (img.hasAttribute('src') && img.complete) {
      done();
      return;
    }
    img.addEventListener('load', done, { once: true });
    img.addEventListener('error', done, { once: true });
    if (img.hasAttribute('src')) return;
    if (coverObserver) coverObserver.observe(img);
    else img.src = img.dataset.src;
  });
}

// ================= 页面初始化与事件绑定 =================
function initLibrary() {
  const allPlatforms = [...new Set(GAMES.flatMap(g => g.platforms))];
  const allGenres = [...new Set(GAMES.flatMap(g => g.genres))];

  document.getElementById('board-games').textContent = GAMES.length;
  document.getElementById('board-hours').innerHTML = totalHours + '<small>h</small>';
  document.getElementById('board-fav-count').textContent = favorites.length;

  appEl.querySelectorAll('.game-card').forEach(GV_MOTION.forget);
  appEl.innerHTML = `
    <div class="filter-wrapper">
      <div class="filter-section">
        ${renderHeaderControls()}
        <div id="filters" ${filtersOpen ? '' : 'hidden'}>
          ${renderFilterBtns(allPlatforms, activePlatform, 'platform')}
          ${renderFilterBtns(allGenres, activeGenre, 'genre')}
        </div>
        <div id="active-chips-host">${renderActiveChips()}</div>
      </div>
    </div>
    ${renderRecentStrip()}
    <div class="game-grid" id="game-grid" data-layout="${viewMode}"></div>
  `;

  // 同步顶部搜索框初始值（地址栏可能带 q 参数）
  const headerSearchInput = document.getElementById('header-search-input');
  if (headerSearchInput) headerSearchInput.value = searchQuery;

  renderCards();
  bindAppEvents();
  bindKeyboardShortcuts();
}

// ================= 事件绑定（只绑一次） =================
// appEl 是常驻节点，而 initLibrary 会被多次调用（如重置筛选）。
// 所有委托监听都必须只绑一次，否则点击会被执行多次——
// 典型症状是「更多」被连点两次，看起来像没反应。
let appEventsBound = false;

function bindAppEvents() {
  if (appEventsBound) return;
  appEventsBound = true;

  // ---------- 点击委托 ----------
  appEl.addEventListener('click', function (e) {
    const view = e.target.closest('[data-view]');
    if (e.target.closest('.toolbar-lucky')) { rollLuckyGame(); return; }
    if (view) {
      if (viewMode === view.dataset.view) return;
      viewMode = view.dataset.view;
      const grid = document.getElementById('game-grid');
      grid.dataset.layout = viewMode;
      settleCards(grid, new Map(), 'layout');
      appEl.querySelectorAll('[data-view]').forEach(button => {
        button.setAttribute('aria-pressed', String(button === view));
      });
      try { localStorage.setItem('gv_view', viewMode); } catch { /* 本次浏览有效 */ }
      return;
    }
    const toggle = e.target.closest('#filter-toggle');
    if (toggle) {
      filtersOpen = !filtersOpen;
      toggle.setAttribute('aria-expanded', String(filtersOpen));
      const filters = document.getElementById('filters');
      filters.hidden = !filtersOpen;
      if (filtersOpen) {
        if (toggle.getBoundingClientRect().top < 0) scrollToGames();
        else revealResults();
      }
      return;
    }

    // 1. Tab 切换
    const tabBtn = e.target.closest('.tab-btn');
    if (tabBtn) {
      activeTab = tabBtn.dataset.tab;
      syncActiveButtons();
      updateChips();
      renderCards();
      syncUrlState();
      revealResults();
      return;
    }

    // 2. 更多 / 收起
    const moreBtn = e.target.closest('.filter-more-btn');
    if (moreBtn) { toggleGenreMore(moreBtn); return; }

    // 2.1 排序下拉：展开 / 收起
    if (e.target.closest('#sort-trigger')) { toggleSortMenu(); return; }

    // 2.2 排序下拉：选中某一项
    const sortOpt = e.target.closest('.sort-option');
    if (sortOpt) { chooseSort(sortOpt.dataset.value); return; }

    // 3. 已选条件标签上的 ✕ / 清除全部
    const chip = e.target.closest('[data-clear]');
    if (chip) { clearOneCondition(chip.dataset.clear); return; }

    // 4. 平台 / 类型筛选按钮
    const filterBtn = e.target.closest('.filter-btn');
    if (filterBtn && filterBtn.dataset.type) { onFilterClick(filterBtn); return; }

    // 5. 空状态里的按钮
    const emptyBtn = e.target.closest('[data-empty-action]');
    if (emptyBtn) {
      const act = emptyBtn.dataset.emptyAction;
      if (act === 'reset' || act === 'show-all') {
        resetAllFilters();
        window.scrollTo({ top: getContentStartY(), behavior: GV_MOTION.reduce ? 'instant' : 'smooth' });
      } else if (act === 'lucky') {
        rollLuckyGame();
      }
      return;
    }

    // 6. 卡片上的爱心
    const preview = e.target.closest('.card-preview');
    if (preview) { browsePosters(preview.closest('.game-card').dataset.game); return; }
    const favBtn = e.target.closest('.card-fav-btn');
    if (favBtn) {
      e.preventDefault();
      e.stopPropagation();
      toggleFavorite(favBtn.dataset.id);
    }
  });

  // ---------- 页面内搜索输入 ----------
  appEl.addEventListener('input', function (e) {
    if (e.target.id !== 'search-input') return;
    searchQuery = e.target.value.trim();
    const headerInput = document.getElementById('header-search-input');
    if (headerInput) headerInput.value = e.target.value;
    updateChips();
    renderCards('search');
    syncUrlState();
    revealResults();
  });

  // ---------- 排序下拉：点空白处关闭 ----------
  document.addEventListener('click', function (e) {
    if (!e.target.closest('#sort-box')) closeSortMenu();
  });
  appEl.addEventListener('focusout', event => {
    if (event.target.id === 'sort-trigger' && event.relatedTarget) closeSortMenu();
  });

  // ---------- 顶部迷你搜索框（在 appEl 之外，单独绑一次） ----------
  const hs = document.getElementById('header-search-input');
  if (hs) {
    hs.form.addEventListener('submit', event => {
      event.preventDefault();
      document.querySelector('.search-toggle').click();
      scrollToGames();
      document.getElementById('search-input').focus({ preventScroll: true });
    });
    hs.addEventListener('input', function (e) {
      searchQuery = e.target.value.trim();
      const pageSearch = document.getElementById('search-input');
      if (pageSearch) pageSearch.value = e.target.value;
      updateChips();
      renderCards('search');
      syncUrlState();

      // 还在首屏时就自动滚到结果区，否则用户看不到筛选结果
      if (window.scrollY < getContentStartY()) scrollToGames();
    });
  }

  // ---------- 随机推荐悬浮按钮（在 appEl 之外） ----------
  const luckyBtn = document.getElementById('lucky-btn');
  if (luckyBtn) luckyBtn.addEventListener('click', rollLuckyGame);
}

// 只刷新「已选条件」容器，避免整个筛选区重绘打断输入焦点
function updateChips() {
  const host = document.getElementById('active-chips-host');
  if (host) host.innerHTML = renderActiveChips();
}

// ================= 排序下拉 =================
function openSortMenu(focusCurrent) {
  const box = document.getElementById('sort-box');
  const menu = document.getElementById('sort-menu');
  const trigger = document.getElementById('sort-trigger');
  if (!box || !menu || !trigger) return;

  menu.hidden = false;
  box.classList.add('open');
  trigger.setAttribute('aria-expanded', 'true');
  if (menu.getBoundingClientRect().bottom > innerHeight - 24) scrollToGames();
  else revealResults();

  if (focusCurrent) {
    const opts = [].slice.call(menu.querySelectorAll('.sort-option'));
    opts.forEach(function (o) { o.classList.remove('focused'); });
    const active = menu.querySelector('.sort-option[aria-selected="true"]') || opts[0];
    if (active) active.classList.add('focused');
  }
}

function closeSortMenu() {
  const box = document.getElementById('sort-box');
  const menu = document.getElementById('sort-menu');
  const trigger = document.getElementById('sort-trigger');
  if (!box || !menu || !trigger) return;

  menu.hidden = true;
  box.classList.remove('open');
  trigger.setAttribute('aria-expanded', 'false');
  menu.querySelectorAll('.sort-option.focused').forEach(function (o) {
    o.classList.remove('focused');
  });
}

function toggleSortMenu() {
  const menu = document.getElementById('sort-menu');
  if (!menu) return;
  if (menu.hidden) openSortMenu(false);
  else closeSortMenu();
}

// 选择排序方式：只更新按钮文字与选中态，不重渲染整个筛选区
function chooseSort(value) {
  if (!value) return;
  activeSort = value;

  const label = document.querySelector('.sort-label');
  if (label) label.textContent = getSortLabel(value);

  document.querySelectorAll('.sort-option').forEach(function (o) {
    o.setAttribute('aria-selected', String(o.dataset.value === value));
  });

  renderCards();
  syncUrlState();
  closeSortMenu();

  const trigger = document.getElementById('sort-trigger');
  if (trigger) trigger.focus({ preventScroll: true });
  revealResults();
}

// 展开 / 收起类型折叠区
function toggleGenreMore() {
  const keyboard = document.getElementById('genre-more-btn').matches(':focus-visible');
  genreExpanded = !genreExpanded;
  const group = appEl.querySelector('.filter-group-genre');
  const allGenres = [...new Set(GAMES.flatMap(g => g.genres))];
  group.outerHTML = renderFilterBtns(allGenres, activeGenre, 'genre');
  const firstExtra = appEl.querySelectorAll('[data-type="genre"]')[GENRE_VISIBLE_COUNT + 1];
  const target = genreExpanded && keyboard ? firstExtra : document.getElementById('genre-more-btn');
  target.focus({ preventScroll: !keyboard });
}

function syncActiveButtons() {
  appEl.querySelectorAll('.tab-btn, .filter-btn').forEach(button => {
    const { tab, type, val } = button.dataset;
    const on = tab ? tab === activeTab : val === (type === 'platform' ? activePlatform : activeGenre);
    button.classList.toggle('active', on);
    button.setAttribute('aria-pressed', String(on));
  });
}

// 点击平台 / 类型筛选按钮
function onFilterClick(button) {
  const { type, val } = button.dataset;
  if (type === 'platform') activePlatform = val;
  if (type === 'genre') activeGenre = val;
  syncActiveButtons();
  updateChips();
  renderCards();
  syncUrlState();
}

// 取消单个筛选条件，或清除全部
function clearOneCondition(kind) {
  if (kind === 'all' || kind === 'q') searchQuery = '';
  if (kind === 'all' || kind === 'tab') activeTab = 'all';
  if (kind === 'all' || kind === 'platform') activePlatform = '全部';
  if (kind === 'all' || kind === 'genre') activeGenre = '全部';

  syncActiveButtons();

  // 同步两处搜索框
  const pageSearch = document.getElementById('search-input');
  const headerSearch = document.getElementById('header-search-input');
  if (pageSearch) pageSearch.value = searchQuery;
  if (headerSearch) headerSearch.value = searchQuery;

  updateChips();
  renderCards();
  syncUrlState();
}

// 收藏 / 取消收藏
function toggleFavorite(id) {
  favorites = GV_FAVORITES.toggle(id);

  const fc = document.getElementById('fav-count');
  const bc = document.getElementById('board-fav-count');
  if (fc) fc.textContent = favorites.length;
  if (bc) bc.textContent = favorites.length;
  GV_MOTION.play(fc, [{ transform:'translateY(5px) scale(.8)' }, { transform:'none' }], {duration:260});

  if (activeTab === 'fav') {
    // 卡片从收藏列表移除后，焦点留在同一位置附近。
    const buttons = [...appEl.querySelectorAll('.card-fav-btn')];
    const pos = buttons.findIndex(btn => btn.dataset.id === id);
    renderCards();
    const next = appEl.querySelectorAll('.card-fav-btn');
    (next[pos] || next[pos - 1] || appEl.querySelector('[data-tab="fav"]')).focus({ preventScroll: true });
  } else {
    // 仅更新一个按钮，避免重新加载整页封面。
    const button = appEl.querySelector(`.card-fav-btn[data-id="${CSS.escape(id)}"]`);
    const isFav = favorites.includes(id);
    button.classList.toggle('is-fav', isFav);
    button.setAttribute('aria-pressed', String(isFav));
    button.title = isFav ? '取消喜欢' : '加入喜欢';
    GV_MOTION.favorite(button, isFav);
  }
}

// ================= 键盘快捷键 =================
// / 聚焦搜索    Esc 清空搜索    g 回到顶部
let keyboardBound = false;

function bindKeyboardShortcuts() {
  if (keyboardBound) return;
  keyboardBound = true;

  document.addEventListener('keydown', function (e) {
    if (e.isComposing || e.defaultPrevented || document.querySelector('dialog[open]') || e.target.closest('.ai-panel, .ai-settings')) return;
    const el = e.target;
    const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' ||
      el.tagName === 'SELECT' || el.isContentEditable);

    // ===== 排序下拉打开时，键盘优先服务于下拉 =====
    const menu = document.getElementById('sort-menu');
    if (menu && !menu.hidden) {
      const opts = [].slice.call(menu.querySelectorAll('.sort-option'));
      const cur = opts.findIndex(function (o) { return o.classList.contains('focused'); });

      if (e.key === 'Escape') {
        e.preventDefault();
        closeSortMenu();
        const t = document.getElementById('sort-trigger');
        if (t) t.focus();
        return;
      }

      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        let next;
        if (cur === -1) next = e.key === 'ArrowDown' ? 0 : opts.length - 1;
        else next = (cur + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length;

        opts.forEach(function (o) { o.classList.remove('focused'); });
        opts[next].classList.add('focused');
        return;
      }

      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        const target = cur >= 0 ? opts[cur] : opts[0];
        if (target) chooseSort(target.dataset.value);
        return;
      }
    }

    // 焦点在排序按钮上时，Enter / 空格 / 下箭头打开菜单
    if (el && el.id === 'sort-trigger' &&
        (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowDown')) {
      e.preventDefault();
      openSortMenu(true);
      return;
    }

    // Esc：清空搜索并失焦
    if (e.key === 'Escape') {
      if (!typing) return;
      el.value = '';
      el.blur();
      searchQuery = '';
      const pageSearch = document.getElementById('search-input');
      const headerSearch = document.getElementById('header-search-input');
      if (pageSearch) pageSearch.value = '';
      if (headerSearch) headerSearch.value = '';
      updateChips();
      renderCards();
      syncUrlState();
      return;
    }

    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;

    // /：优先用当前可见的搜索框，否则打开导航栏搜索。
    if (e.key === '/') {
      e.preventDefault();
      focusSearch();
      return;
    }

    // g：回到顶部
    if (e.key === 'g' || e.key === 'G') {
      window.scrollTo({ top: 0, behavior: GV_MOTION.reduce ? 'instant' : 'smooth' });
    }
  });
}

// ================= 搜索与滚动定位 =================
function focusSearch() {
  const field = document.getElementById('search-input');
  const wrapper = field.closest('.filter-wrapper');
  const rect = field.getBoundingClientRect();
  if (rect.top >= document.querySelector('.site-header').offsetHeight &&
      rect.bottom <= window.innerHeight && !wrapper.classList.contains('hide')) {
    field.focus({ preventScroll: true });
    field.select();
    return;
  }
  const toggle = document.querySelector('.search-toggle');
  if (toggle.getAttribute('aria-expanded') === 'true') {
    document.getElementById('header-search-input').focus({ preventScroll: true });
  } else toggle.click();
}

function getContentStartY() {
  return Math.round(library.getBoundingClientRect().top + window.scrollY -
    document.querySelector('.site-header').offsetHeight);
}

function scrollToGames() {
  document.querySelector('.filter-wrapper').classList.remove('hide');
  window.scrollTo({ top: getContentStartY(), behavior: GV_MOTION.reduce ? 'instant' : 'smooth' });
}

// 矮屏上工具栏可能恰好位于视口底部。输入时让首排结果进入视野。
function revealResults() {
  if (window.scrollY < getContentStartY() &&
      document.getElementById('game-grid').getBoundingClientRect().top > innerHeight - Math.min(340, innerHeight * .45)) {
    scrollToGames();
  }
}

// 海报视图和快速定位共用当前筛选结果。点击指定封面时保留排序。
function browsePosters(startId) {
  if (!appEl.querySelector('.game-card')) resetAllFilters();
  const catalog = new Map(GAMES.map(game => [game.id, game]));
  const games = [...appEl.querySelectorAll('.game-card')].map(card => catalog.get(card.dataset.game));
  GV_TERMINAL.draw(games, locateGame, startId);
}


function locateGame(id, instant = false) {
  const chosen = [...appEl.querySelectorAll('.game-card')].find(card => card.dataset.game === id);
  if (!chosen) { scrollToGames(); return; }
  chosen.querySelector('.card-link').focus({ preventScroll: true });
  animateLuckyCard(chosen, instant);
}

function initScrollEffects() {
  const explore = document.getElementById('explore-btn');
  function exploreLibrary(event) {
    scrollToGames();
    if (event.detail === 0) appEl.querySelector('.tab-btn.active').focus({ preventScroll: true });
  }
  explore.addEventListener('click', exploreLibrary);

  let pending = false;
  let previousY = window.scrollY;
  function update() {
    const y = window.scrollY;
    const distance = y - getContentStartY();
    const panel = document.querySelector('.filter-wrapper');
    explore.classList.toggle('visible', distance > 100);
    // 列表下滑时让位给卡片，向上滚动、聚焦输入或展开菜单时恢复。
    if (distance < 110 || previousY - y > 4 || panel.matches(':focus-within') || filtersOpen) {
      panel.classList.remove('hide');
    } else if (y - previousY > 8) panel.classList.add('hide');
    if (Math.abs(y - previousY) > 4) previousY = y;
    pending = false;
  }
  window.addEventListener('scroll', () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(update);
  }, { passive: true });
  update();
}

// 浏览器后退和跨标签页收藏都要更新计数和当前筛选。
GV_FAVORITES.watch(ids => {
  favorites = ids;
  document.getElementById('fav-count').textContent = favorites.length;
  document.getElementById('board-fav-count').textContent = favorites.length;
  renderCards();
});

function refreshRecent() {
  appEl.querySelector('.recent-strip')?.remove();
  document.getElementById('game-grid').insertAdjacentHTML('beforebegin', renderRecentStrip());
}
window.addEventListener('pageshow', event => { if (event.persisted) refreshRecent(); });
window.addEventListener('storage', event => { if (event.key === RECENT_KEY || !event.key) refreshRecent(); });

document.addEventListener('DOMContentLoaded', () => {
  readUrlState();
  initLibrary();
  initScrollEffects();
  GV_MOTION.watch(document.querySelectorAll('.stat-item, .stats-entry'));
  // 跨页抽取后直接定位目标卡片，后退时交给浏览器恢复滚动位置。
  if (performance.getEntriesByType('navigation')[0]?.type === 'back_forward') return;
  const pick = new URLSearchParams(location.search).get('pick');
  if (pick) {
    document.fonts.ready.then(() => locateGame(pick, true));
  } else if (location.search && !location.hash) {
    window.scrollTo({ top: getContentStartY(), behavior: 'instant' });
  }
});
