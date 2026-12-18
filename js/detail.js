// js/detail.js
const appEl = document.getElementById('app');
const backToTopBtn = document.getElementById('back-to-top'); 

// 转义用户可见文本，避免标题中的特殊字符破坏 HTML 结构
function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function init() {
  const params = new URLSearchParams(window.location.search);
  const id = params.get('id');
  
  // 1. 从 registry.js 提供的 GAMES 数组中找基础信息
  // 注意：如果你在 registry.js 里没有把 GAMES 挂载到 window，这里直接访问可能会报错
  const meta = window.GAMES ? window.GAMES.find(g => g.id === id) : null;
  
  if (!meta) {
    appEl.innerHTML = `<div class="error">找不到该游戏的基础信息，<a href="../index.html">返回首页</a></div>`;
    return;
  }

  // 2. 从全局游戏数据库（GAME_DB）中获取详细长文数据
  const gameData = window.GAME_DB ? window.GAME_DB[id] : null;
  
  if (!gameData) {
    appEl.innerHTML = `<div class="error">找不到该游戏的详细数据，请检查 HTML 是否引入了对应的 js 文件。<br><br><a href="../index.html">返回首页</a></div>`;
    return;
  }

  // 3. 获取当前收藏状态
  const isFav = GV_FAVORITES.read().includes(id);

  const fromFeature = params.get('from') === 'featured';
  const back = fromFeature ? '../index.html?featured=' + encodeURIComponent(id) + '#featured' : GV_LINKS.library;

  // 4. 渲染页面结构
  appEl.innerHTML = `
    <div class="detail-top-bar">
      <a href="${escapeHtml(back)}" class="back-btn">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M19 12H5M12 19l-7-7 7-7"/>
        </svg>
        ${fromFeature ? '返回精选评测' : '返回游戏库'}
      </a>
      <span class="file-number" lang="en">ARCHIVE / ${String(GAMES.indexOf(meta) + 1).padStart(3, '0')}</span>
      <button type="button" id="detail-fav-btn" class="detail-fav-btn ${isFav ? 'is-fav' : ''}" aria-pressed="${isFav}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><path d="M12 21 3.8 12.9C-1 7.5 5.4 1 10.9 5.6L12 6.7l1.1-1.1C18.6 1 25 7.5 20.2 12.9Z"/></svg>
        <span>${isFav ? '已加入喜欢' : '加入喜欢'}</span>
      </button>
    </div>

    ${renderGame(gameData, meta)}
    ${renderDetailNav(id)}
    ${renderRelated(id)}
  `;

  // 5. 绑定收藏按钮事件
  const favBtn = document.getElementById('detail-fav-btn');
  function updateFavorite(on) {
    favBtn.classList.toggle('is-fav', on);
    favBtn.setAttribute('aria-pressed', String(on));
    favBtn.querySelector('span').textContent = on ? '已加入喜欢' : '加入喜欢';
  }
  favBtn.addEventListener('click', () => {
    const liked = GV_FAVORITES.toggle(id).includes(id);
    updateFavorite(liked);
    GV_MOTION.favorite(favBtn, liked);
  });
  GV_FAVORITES.watch(favorites => updateFavorite(favorites.includes(id)));

  // 6. 记录到「最近浏览」
  recordRecentView(id);

  // 7. 侧边目录跟随滚动高亮
  initTocSpy();
  GV_MOTION.watch(appEl.querySelectorAll(
    '.game-body h2, .game-body blockquote, .callout, .link-cards, .article-image, .dv-link:not(.is-empty), .related-card'
  ));

  // 更新标题并置顶
  document.title = `${gameData.title} · GameVault`;
  updateSocialMeta(gameData, meta);
  if (!location.hash) window.scrollTo({ top: 0, behavior: 'instant' });
}

// ================= 最近浏览 =================
// 与游戏库共用 gv_recent：最近看过的排在最前，最多保留 5 条
function recordRecentView(id) {
  try {
    var list = JSON.parse(localStorage.getItem('gv_recent') || '[]');
    list = list.filter(function (x) { return x !== id; });
    list.unshift(id);
    localStorage.setItem('gv_recent', JSON.stringify(list.slice(0, 5)));
  } catch (e) {
    /* 隐私模式下忽略 */
  }
}

// 详情页图片路径：registry 里是 ./image/xxx.jpg，详情页需要 ../image/xxx.jpg
function coverSrc(cover) {
  return '..' + String(cover).replace(/^\./, '');
}

// ================= 上一款 / 下一款 =================
function renderDetailNav(id) {
  var idx = GAMES.findIndex(function (g) { return g.id === id; });
  if (idx === -1) return '';

  var prev = idx > 0 ? GAMES[idx - 1] : null;
  var next = idx < GAMES.length - 1 ? GAMES[idx + 1] : null;

  var prevHtml = prev
    ? `<a class="dv-link prev" href="${escapeHtml(GV_LINKS.review(prev.id))}">
         <img class="dv-cover" src="${coverSrc(prev.cover)}" alt="" loading="lazy">
         <span class="dv-text">
           <span class="dv-dir">← 上一款</span>
           <span class="dv-name">${escapeHtml(prev.title)}</span>
         </span>
       </a>`
    : '<span class="dv-link is-empty"></span>';

  var nextHtml = next
    ? `<a class="dv-link next" href="${escapeHtml(GV_LINKS.review(next.id))}">
         <img class="dv-cover" src="${coverSrc(next.cover)}" alt="" loading="lazy">
         <span class="dv-text">
           <span class="dv-dir">下一款 →</span>
           <span class="dv-name">${escapeHtml(next.title)}</span>
         </span>
       </a>`
    : '<span class="dv-link is-empty"></span>';

  return `<nav class="detail-nav" aria-label="游戏导航">${prevHtml}${nextHtml}</nav>`;
}

// ================= 相关推荐 =================
// 同类型里评分最高的 3 款（排除自己）
function renderRelated(id) {
  var current = GAMES.find(function (g) { return g.id === id; });
  if (!current) return '';

  var related = GAMES
    .filter(function (g) {
      if (g.id === id) return false;
      return g.genres.some(function (gen) {
        return current.genres.indexOf(gen) > -1;
      });
    })
    .sort(function (a, b) { return (b.rating || 0) - (a.rating || 0); })
    .slice(0, 3);

  if (!related.length) return '';

  var items = related.map(function (g) {
    return `
      <a class="related-card" href="${escapeHtml(GV_LINKS.review(g.id))}">
        <img src="${coverSrc(g.cover)}" alt="" loading="lazy">
        <div class="related-info">
          <span class="related-name">${escapeHtml(g.title)}</span>
          <span class="related-meta">★ ${Number(g.rating).toFixed(1)} · ${g.hours} 小时</span>
        </div>
      </a>`;
  }).join('');

  return `
    <section class="related" aria-label="相关推荐">
      <h2 class="related-title">同类推荐</h2>
      <div class="related-list">${items}</div>
    </section>`;
}

// ================= 侧边目录滚动高亮 =================
function initTocSpy() {
  const links = Array.from(document.querySelectorAll('.toc-link'));
  if (!links.length) return;
  const heads = links.map(link => document.getElementById(link.getAttribute('href').slice(1)));
  const toggle = document.querySelector('.toc-title');
  const list = document.getElementById('toc-content');
  const header = document.querySelector('.site-header');
  const narrow = window.matchMedia('(max-width: 920px)');

  const heading = document.createElement('strong');
  heading.className = 'current-chapter';
  heading.setAttribute('aria-hidden', 'true');
  toggle.querySelector('svg').before(heading);

  function expand(open) {
    list.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open && narrow.matches) {
      const selected = list.querySelector('.active');
      if (selected) list.scrollTop = selected.offsetTop - (list.clientHeight - selected.offsetHeight) / 2;
    }
  }
  expand(!narrow.matches);
  narrow.addEventListener('change', () => expand(!narrow.matches));
  toggle.addEventListener('click', () => expand(list.hidden));
  document.addEventListener('click', event => {
    if (narrow.matches && !list.hidden && !toggle.contains(event.target)) expand(false);
  });
  list.parentElement.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || list.hidden) return;
    expand(false);
    toggle.focus({preventScroll:true});
  });

  // 长标题之间可能只隔很短一段。按标题是否越过导航下沿判断，避免同时点亮相邻章节。
  let current = -1;
  let pending = false;
  function update() {
    pending = false;
    const edge = header.offsetHeight + (narrow.matches ? toggle.offsetHeight + 32 : 48);
    let next = 0;
    heads.forEach((head, index) => {
      if (head && head.getBoundingClientRect().top <= edge) next = index;
    });
    if (next === current) return;
    if (current !== -1) {
      links[current].classList.remove('active');
      links[current].removeAttribute('aria-current');
    }
    const link = links[next];
    link.classList.add('active');
    link.setAttribute('aria-current', 'location');
    heading.textContent = link.textContent;
    if (narrow.matches) GV_MOTION.play(heading, [
      {transform:'translateY(6px)',opacity:.3}, {transform:'translateY(0)',opacity:1}
    ], { duration:260 });
    current = next;
    if (!list.hidden && !narrow.matches) {
      const row = link.getBoundingClientRect();
      const bounds = list.getBoundingClientRect();
      if (row.bottom > bounds.bottom) list.scrollTop += row.bottom - bounds.bottom;
      if (row.top < bounds.top) list.scrollTop -= bounds.top - row.top;
    }
  }
  window.addEventListener('scroll', () => {
    if (!pending) {
      pending = true;
      requestAnimationFrame(update);
    }
  }, { passive: true });
  window.addEventListener('resize', update);
  update();
}

// 根据当前游戏动态更新 SEO 描述与社交分享卡片信息
function updateSocialMeta(gameData, meta) {
  const title = `${gameData.title} · GameVault`;
  const desc = gameData.tagline || meta.desc || '';

  const setMeta = (selector, attr, value) => {
    const el = document.querySelector(selector);
    if (el) el.setAttribute(attr, value);
  };

  // 基础 SEO
  setMeta('meta[name="description"]', 'content', desc);
  // OG 标签
  setMeta('meta[property="og:title"]', 'content', title);
  setMeta('meta[property="og:description"]', 'content', desc);
  // 封面图在详情页需要补成 ../ 前缀（meta.cover 形如 ./image/xxx.jpg）
  const cover = meta.cover ? '.' + meta.cover : '../image/hero-bg.jpg';
  setMeta('meta[property="og:image"]', 'content', cover);
  // Twitter 卡片
  setMeta('meta[name="twitter:title"]', 'content', title);
  setMeta('meta[name="twitter:description"]', 'content', desc);
  setMeta('meta[name="twitter:image"]', 'content', cover);
}

// ================= 阅读进度条 =================
(function initReadingProgress() {
  var bar = document.getElementById('reading-progress-bar');
  if (!bar) return;

  var ticking = false;

  function update() {
    var doc = document.documentElement;
    var scrollable = doc.scrollHeight - window.innerHeight;
    var percent = scrollable > 0 ? (window.scrollY / scrollable) * 100 : 0;
    // 限制在 0~100，避免回弹时出现负值或超过
    percent = Math.max(0, Math.min(100, percent));
    bar.style.transform = 'scaleX(' + (percent / 100).toFixed(5) + ')';
    ticking = false;
  }

  window.addEventListener('scroll', function () {
    if (!ticking) {
      window.requestAnimationFrame(update);
      ticking = true;
    }
  }, { passive: true });

  // 窗口尺寸变化时重新计算（长文图片加载完成后高度会变）
  window.addEventListener('resize', update);
  window.addEventListener('load', update);
  update();
})();

// ================= 返回顶部交互逻辑 =================
if (backToTopBtn) {
  window.addEventListener('scroll', () => {
    if (window.scrollY > 400) {
      backToTopBtn.classList.add('show');
    } else {
      backToTopBtn.classList.remove('show');
    }
  });

  backToTopBtn.addEventListener('click', () => {
    window.scrollTo({ top: 0 });
  });
}

// 启动
document.addEventListener('DOMContentLoaded', init);
