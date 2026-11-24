// js/stats.js
// 数据看板：只读取 window.GAMES（registry.js）里的基础信息，
// 不加载 31 篇长文，页面体积很小。
// 图表的配色全部走 CSS 变量（--accent / --accent-aux），切换主题时自动变色。

(function () {
  'use strict';

  var root = document.getElementById('stats-root');
  if (!root || !window.GAMES || !window.GAMES.length) return;

  var GAMES = window.GAMES;

  var reduceMotion = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- 通用工具 ----------
  function num(v, fallback) {
    var n = Number(v);
    return isFinite(n) ? n : (fallback || 0);
  }

  function fmtHours(n) {
    return Number.isInteger(n) ? String(n) : n.toFixed(1);
  }

  function pct(part, total) {
    if (!total) return 0;
    return (part / total) * 100;
  }

  function fmtPct(v) {
    return (v >= 10 ? v.toFixed(1) : v.toFixed(1)) + '%';
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  // ---------- 数据统计 ----------
  var totalHours = GAMES.reduce(function (s, g) { return s + num(g.hours); }, 0);
  var avgRating = GAMES.reduce(function (s, g) { return s + num(g.rating); }, 0) / GAMES.length;
  var allGenres = {};
  var allPlatforms = {};
  GAMES.forEach(function (g) {
    (g.genres || []).forEach(function (x) { allGenres[x] = (allGenres[x] || 0) + 1; });
    (g.platforms || []).forEach(function (x) { allPlatforms[x] = (allPlatforms[x] || 0) + 1; });
  });

  var genreList = Object.keys(allGenres)
    .map(function (k) { return { name: k, count: allGenres[k] }; })
    .sort(function (a, b) { return b.count - a.count; });

  var platformList = Object.keys(allPlatforms)
    .map(function (k) { return { name: k, count: allPlatforms[k] }; })
    .sort(function (a, b) { return b.count - a.count; });

  var PLATFORM_TOTAL = GAMES.length;
  var GENRE_TOTAL = genreList.reduce(function (s, g) { return s + g.count; }, 0);

  var topHours = GAMES.slice()
    .sort(function (a, b) { return num(b.hours) - num(a.hours); })
    .slice(0, 10);

  var topRating = GAMES.slice()
    .sort(function (a, b) { return num(b.rating) - num(a.rating); })
    .slice(0, 5);

  var maxHours = num(topHours[0].hours, 1);

  // 类型环形图：37 个类型长尾很长（多数只出现 1-2 次），
  // 若把长尾并成"其他"会占掉近六成，环上大半是灰的。
  // 因此只画出现次数最多的 6 个类型，并在标题旁注明范围。
  var DONUT_MAX = 6;
  var donutData = genreList.slice(0, DONUT_MAX).map(function (g) {
    return { name: g.name, count: g.count };
  });

  var donutTotal = donutData.reduce(function (s, g) { return s + g.count; }, 0);

  // ---------- 渲染 ----------
  var kpiHtml = [
    { value: GAMES.length, label: '收录游戏', dec: 0, suffix: '' },
    { value: totalHours, label: '累计时长 (h)', dec: 0, suffix: '' },
    { value: avgRating, label: '平均评分', dec: 1, suffix: '' },
    { value: genreList.length, label: '覆盖类型', dec: 0, suffix: '' }
  ].map(function (k) {
    return `<div class="kpi-card">
        <span class="kpi-num" data-target="${k.value}" data-dec="${k.dec}">0</span>
        <span class="kpi-label">${k.label}</span>
      </div>`;
  }).join('');

  // 时长 Top 10
  var barsHtml = topHours.map(function (g, i) {
    var w = Math.max(pct(num(g.hours), maxHours), 1.5);
    return `<li class="bar-row">
        <span class="bar-rank">${i + 1}</span>
        <a class="bar-name" href="detail.html?id=${g.id}" title="${escapeHtml(g.title)}">${escapeHtml(g.title)}</a>
        <span class="bar-track"><span class="bar-fill" data-w="${w.toFixed(2)}"></span></span>
        <span class="bar-val">${fmtHours(num(g.hours))}</span>
      </li>`;
  }).join('');

  var top1 = topHours[0];
  var top3Hours = topHours.slice(0, 3).reduce(function (s, g) { return s + num(g.hours); }, 0);

  // 类型环形图（r = 15.9155 => 周长 100，可直接用百分比作为 dasharray）
  var cum = 0;
  var donutSegs = donutData.map(function (d, i) {
    var p = pct(d.count, donutTotal);
    var seg = `<circle class="donut-seg seg-${i}" cx="21" cy="21" r="15.9155"
        stroke-dasharray="${p.toFixed(2)} ${(100 - p).toFixed(2)}"
        stroke-dashoffset="${(-cum).toFixed(2)}"></circle>`;
    cum += p;
    return seg;
  }).join('');

  var donutLegend = donutData.map(function (d, i) {
    return `<li><i class="dot seg-${i}"></i><span class="legend-name">${escapeHtml(d.name)}</span>
        <span class="legend-val">${d.count}</span></li>`;
  }).join('');

  // 平台占比
  var stackHtml = platformList.map(function (p, i) {
    var w = pct(p.count, PLATFORM_TOTAL);
    return `<span class="stack-seg seg-${i}" style="width:${w.toFixed(2)}%" title="${escapeHtml(p.name)} ${p.count} 款"></span>`;
  }).join('');

  var stackLegend = platformList.map(function (p, i) {
    return `<li><i class="dot seg-${i}"></i><span class="legend-name">${escapeHtml(p.name)}</span>
        <span class="legend-val">${p.count} 款 · ${pct(p.count, PLATFORM_TOTAL).toFixed(0)}%</span></li>`;
  }).join('');

  // 评分榜
  var ratingHtml = topRating.map(function (g, i) {
    return `<li class="rating-row">
        <span class="rating-rank">${i + 1}</span>
        <a class="rating-name" href="detail.html?id=${g.id}">${escapeHtml(g.title)}</a>
        <span class="rating-score">★ ${num(g.rating).toFixed(1)}</span>
        <span class="rating-hours">${fmtHours(num(g.hours))} h</span>
      </li>`;
  }).join('');

  root.innerHTML = `
    <section class="kpi-grid" aria-label="总览数据">${kpiHtml}</section>

    <div class="chart-grid">
      <section class="panel panel-wide">
        <h2 class="panel-title">游玩时长 Top 10 <span class="panel-sub">单位：小时</span></h2>
        <ol class="bar-list">${barsHtml}</ol>
        <p class="panel-note">
          仅《${escapeHtml(top1.title)}》一款就占了总时长的 <b>${fmtPct(pct(num(top1.hours), totalHours))}</b>；
          前三款合计 ${fmtHours(top3Hours)} 小时，占 <b>${fmtPct(pct(top3Hours, totalHours))}</b>。
        </p>
      </section>

      <section class="panel">
        <h2 class="panel-title">类型分布 <span class="panel-sub">前 6 个高频类型 / 共 ${genreList.length} 类</span></h2>
        <div class="donut-wrap">
          <svg class="donut" viewBox="0 0 42 42" role="img"
               aria-label="高频类型分布环形图：展示出现次数最多的 6 个类型">
            <circle class="donut-bg" cx="21" cy="21" r="15.9155"></circle>
            ${donutSegs}
          </svg>
          <div class="donut-center"><b>${genreList.length}</b><span>类型</span></div>
        </div>
        <ul class="legend">${donutLegend}</ul>
        <p class="panel-note">一款游戏可同时属于多个类型，故各类计数之和大于 ${GAMES.length}。</p>
      </section>

      <section class="panel">
        <h2 class="panel-title">平台占比 <span class="panel-sub">按收录数</span></h2>
        <div class="stack-bar">${stackHtml}</div>
        <ul class="legend">${stackLegend}</ul>
        <p class="panel-note">一款游戏可能同时登录多个平台，故各项占比之和大于 100%。</p>
      </section>

      <section class="panel">
        <h2 class="panel-title">时长构成</h2>
        <ul class="stat-lines">
          <li><span>《${escapeHtml(top1.title)}》</span><b>${fmtHours(num(top1.hours))} h · ${fmtPct(pct(num(top1.hours), totalHours))}</b></li>
          <li><span>前三款合计</span><b>${fmtHours(top3Hours)} h · ${fmtPct(pct(top3Hours, totalHours))}</b></li>
          <li><span>其余 ${GAMES.length - 3} 款</span><b>${fmtHours(totalHours - top3Hours)} h · ${fmtPct(pct(totalHours - top3Hours, totalHours))}</b></li>
          <li><span>平均每款</span><b>${fmtHours(totalHours / GAMES.length)} h</b></li>
        </ul>
      </section>

      <section class="panel">
        <h2 class="panel-title">评分最高 <span class="panel-sub">Top 5</span></h2>
        <ol class="rating-list">${ratingHtml}</ol>
      </section>
    </div>

    <p class="stats-footnote">数据来源：<code>js/registry.js</code> 中的 <code>window.GAMES</code>，共 ${GAMES.length} 款游戏、${genreList.length} 个类型标签、${platformList.length} 个平台。</p>
  `;

  // ---------- 入场动画 ----------
  // KPI 数字滚动
  function animateNumber(el) {
    var target = parseFloat(el.dataset.target);
    var dec = parseInt(el.dataset.dec, 10) || 0;
    if (!isFinite(target)) return;

    if (reduceMotion) {
      el.textContent = dec ? target.toFixed(dec) : String(Math.round(target));
      return;
    }

    var start = performance.now();
    var dur = 900;
    function step(now) {
      var t = Math.min(1, (now - start) / dur);
      var eased = 1 - Math.pow(1 - t, 3);   // easeOutCubic
      var v = target * eased;
      el.textContent = dec ? v.toFixed(dec) : String(Math.round(v));
      if (t < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
  }

  // 条形图宽度：先 0，下一帧再展开
  function growBars() {
    var fills = root.querySelectorAll('.bar-fill');
    fills.forEach(function (f) {
      var w = f.dataset.w + '%';
      if (reduceMotion) {
        f.style.width = w;
        return;
      }
      requestAnimationFrame(function () {
        requestAnimationFrame(function () { f.style.width = w; });
      });
    });
  }

  // 环形图与堆叠条：用 CSS 过渡从 0 展开
  function drawCharts() {
    if (reduceMotion) {
      root.querySelectorAll('.donut-seg, .stack-seg').forEach(function (el) {
        el.style.opacity = '1';
      });
      return;
    }
    root.classList.add('is-drawn');
  }

  requestAnimationFrame(function () {
    root.querySelectorAll('.kpi-num').forEach(animateNumber);
    growBars();
    drawCharts();
  });
})();
