// js/stats.js
// 数据看板：只读取 window.GAMES（registry.js）里的基础信息，
// 不加载 31 篇长文，页面体积很小。
// 图表的强调色、刻度和图例使用与首页相同的主题。

(function () {
  'use strict';

  var root = document.getElementById('stats-root');
  if (!root || !window.GAMES || !window.GAMES.length) return;

  var GAMES = window.GAMES;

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
    return v.toFixed(1) + '%';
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
    { value: GAMES.length, label: '收录游戏', dec: 0, icon: '<path d="M3 4h18v5H3zM5 9v11h14V9M9 13h6"/>' },
    { value: totalHours, label: '游玩时长', unit: 'h', dec: Number.isInteger(totalHours) ? 0 : 1, icon: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>' },
    { value: avgRating, label: '平均评分', dec: 1, icon: '<path d="m12 2 3 6.4 7 1-5 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5-5 7-1Z"/>' },
    { value: genreList.length, label: '覆盖类型', dec: 0, icon: '<path d="M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z"/>' }
  ].map(function (k) {
    return `<div class="kpi-card">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true">${k.icon}</svg>
        <div>
          <span class="kpi-label">${k.label}</span>
          <span class="kpi-num" data-target="${k.value}" data-dec="${k.dec}">${k.value.toFixed(k.dec)}</span>${k.unit ? '<small>' + k.unit + '</small>' : ''}
        </div>
      </div>`;
  }).join('');

  // 时长 Top 10
  var barsHtml = topHours.map(function (g, i) {
    var w = pct(num(g.hours), maxHours);
    return `<li class="bar-row">
        <span class="bar-rank">${String(i + 1).padStart(2, '0')}</span>
        <a class="bar-name" href="detail.html?id=${g.id}" title="${escapeHtml(g.title)}">
          <img src=".${g.cover}" alt=""><span>${escapeHtml(g.title)}</span>
        </a>
        <span class="bar-track"><span class="bar-fill" data-w="${w.toFixed(2)}" style="width:${w.toFixed(2)}%"></span></span>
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
        style="--offset:${Math.round(cum * 9)}ms;--duration:${Math.round(p * 9)}ms"
        stroke-dashoffset="${(-cum).toFixed(2)}"></circle>`;
    cum += p;
    return seg;
  }).join('');

  var donutLegend = donutData.map(function (d, i) {
    return `<li><button type="button" class="legend-item" aria-pressed="false"><i class="dot seg-${i}"></i><span class="legend-name">${escapeHtml(d.name)}</span>
        <span class="legend-val">${d.count}</span></button></li>`;
  }).join('');

  // 多平台统计的占比会重叠。每一行都按完整游戏库计算，避免用堆叠条误读份额。
  var platformsHtml = platformList.map(function (p) {
    var w = pct(p.count, PLATFORM_TOTAL);
    return `<li>
        <a class="platform-name" href="../index.html?platform=${encodeURIComponent(p.name)}#content-section">${escapeHtml(p.name)}</a>
        <span class="bar-track"><span class="bar-fill" data-w="${w.toFixed(2)}" style="width:${w.toFixed(2)}%"></span></span>
        <b>${p.count} 款</b>
        <span class="platform-percent">${w.toFixed(0)}%</span>
      </li>`;
  }).join('');

  // 评分榜
  var ratingHtml = topRating.map(function (g, i) {
    return `<li class="rating-row">
        <span class="rating-rank">${String(i + 1).padStart(2, '0')}</span>
        <a class="rating-name" href="detail.html?id=${g.id}" title="${escapeHtml(g.title)}">${escapeHtml(g.title)}</a>
        <span class="rating-score">★ ${num(g.rating).toFixed(1)}</span>
        <span class="rating-hours">${fmtHours(num(g.hours))} h</span>
      </li>`;
  }).join('');

  root.innerHTML = `
    <section class="kpi-grid" aria-label="总览数据">${kpiHtml}</section>

    <div class="chart-grid">
      <section class="panel panel-wide">
        <h2 class="panel-title">游玩时长 <span class="panel-sub">TOP 10　/　小时</span></h2>
        <ol class="bar-list">${barsHtml}</ol>
        <p class="panel-note">
          《${escapeHtml(top1.title)}》占总时长的 <b>${fmtPct(pct(num(top1.hours), totalHours))}</b>。
          前三款合计 ${fmtHours(top3Hours)} 小时，占 <b>${fmtPct(pct(top3Hours, totalHours))}</b>。
        </p>
      </section>

      <section class="panel">
        <h2 class="panel-title">类型分布 <span class="panel-sub">TOP 6　/　款</span></h2>
        <div class="donut-wrap">
          <svg class="donut" viewBox="0 0 42 42" role="img"
               aria-label="高频类型分布环形图：展示出现次数最多的 6 个类型">
            <circle class="donut-bg" cx="21" cy="21" r="15.9155"></circle>
            ${donutSegs}
          </svg>
          <a class="donut-center"><b>${genreList.length}</b><span>类型</span></a>
        </div>
        <ul class="legend">${donutLegend}</ul>
        <p class="panel-note">仅展示收录最多的 6 个类型，同一款游戏可计入多个类型。</p>
      </section>

      <section class="panel">
        <h2 class="panel-title">平台覆盖 <span class="panel-sub">全库占比</span></h2>
        <ul class="platform-list">${platformsHtml}</ul>
        <p class="panel-note">多平台游戏在各平台分别计数。</p>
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
        <h2 class="panel-title">评分最高 <span class="panel-sub">TOP 5</span></h2>
        <ol class="rating-list">${ratingHtml}</ol>
      </section>
    </div>

    <p class="stats-footnote">统计范围涵盖游戏库中的 ${GAMES.length} 款游戏、${genreList.length} 个类型和 ${platformList.length} 个平台。</p>
  `;


  // 先呈现完整数据，动画只在组件进入视口时播放一次。
  root.querySelectorAll('.kpi-num').forEach((element, i) => GV_MOTION.roll(element, 70 + i * 56));
  root.querySelectorAll('.panel').forEach(panel => {
    panel.querySelectorAll('li').forEach((row, i) => row.style.setProperty('--row-delay', i * 38 + 'ms'));
  });
  GV_MOTION.watch(root.querySelectorAll('.panel'));

  // 图例和环图共享高亮。点选后固定类别，中心可打开该类型的游戏。
  const ring = root.querySelector('.donut-wrap');
  const segments = [...ring.querySelectorAll('.donut-seg')];
  const keys = [...root.querySelectorAll('.legend-item')];
  const center = ring.querySelector('.donut-center');
  const total = center.querySelector('b');
  const name = center.querySelector('span');
  let pinned = null;
  let active = null;
  let animation;
  function select(index) {
    if (index === active) return;
    active = index;
    const data = donutData[index];
    segments.forEach((seg, i) => {
      seg.classList.toggle('selected', i === index);
      seg.classList.toggle('dim', !!data && i !== index);
      keys[i].classList.toggle('selected', i === index);
    });
    total.textContent = data ? data.count : genreList.length;
    name.textContent = data ? data.name : '类型';
    animation?.cancel();
    animation = GV_MOTION.play(center, [{opacity:.5,transform:'scale(.91)'},{opacity:1,transform:'scale(1)'}],
      {duration:230});
  }
  function pin(index) {
    pinned = index === pinned ? null : index;
    keys.forEach((button, i) => button.setAttribute('aria-pressed', i === pinned));
    if (pinned === null) {
      center.removeAttribute('href');
      center.removeAttribute('aria-label');
    } else {
      const genre = donutData[pinned].name;
      center.href = '../index.html?genre=' + encodeURIComponent(genre) + '#content-section';
      center.setAttribute('aria-label', donutData[pinned].count + ' ' + genre + '，查看对应游戏');
    }
    select(pinned);
  }
  keys.forEach((key, i) => {
    [key, segments[i]].forEach(item => {
      item.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') select(i); });
      item.addEventListener('pointerleave', () => select(pinned));
      item.addEventListener('click', () => pin(i));
    });
    key.addEventListener('focus', () => { if (key.matches(':focus-visible')) select(i); });
    key.addEventListener('blur', () => select(pinned));
  });
  ring.parentElement.addEventListener('keydown', event => {
    if (event.key === 'Escape' && pinned !== null) pin(pinned);
  });
})();
