// 首页只呈现场景、精选评测和足迹。搜索、筛选与完整的卡片列表由游戏库处理。
(() => {
  'use strict';
  const motion = GV_MOTION;
  const featured = document.getElementById('featured');
  const journey = document.getElementById('journey');
  const pad = n => String(n).padStart(2, '0');
  const initial = new URLSearchParams(location.search);
  const picks = ['titanfall2', 'forza-motorsport', 'no-mans-sky', 'stardew-valley', 'tlou1']
    .map(id => GAMES.find(game => game.id === id)).filter(Boolean);
  let current = Math.max(0, picks.findIndex(game => game.id === (history.state?.feature || initial.get('featured'))));
  let stop = history.state?.stop ?? 1;

  function remember() {
    // 滚回首页时恢复上次选中的光盘和站点，不为每次切换增加一条后退记录。
    try { history.replaceState({ ...history.state, feature: picks[current].id, stop }, ''); }
    catch { /* 浏览器限制历史记录写入时，切换仍在当前页生效。 */ }
  }

  document.getElementById('hero-lucky').addEventListener('click', GV_TERMINAL.random);
  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.target.closest('input,textarea,select,[contenteditable],dialog,.ai-panel')) return;
    if (event.key.toLowerCase() === 'g') window.scrollTo({ top: 0 });
  });

  // 主导航按实际阅读位置更新。保持普通页面滚动，滚轮、触屏和浏览器查找均可自由定位。
  const nav = [...document.querySelectorAll('.site-nav a')];
  let active = 0;
  let queued = false;
  function followScroll() {
    queued = false;
    const line = innerHeight * .42;
    const target = journey.getBoundingClientRect().top <= line ? 2 : featured.getBoundingClientRect().top <= line ? 1 : 0;
    if (target === active) return;
    nav[active].removeAttribute('aria-current');
    nav[target].setAttribute('aria-current', 'location');
    active = target;
  }
  function queueScroll() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(followScroll);
  }
  window.addEventListener('scroll', queueScroll, { passive: true });
  window.addEventListener('resize', queueScroll);

  function arrowKeys(section, selector, select) {
    section.addEventListener('keydown', event => {
      if (event.altKey || event.ctrlKey || event.metaKey) return;
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      select(event.key === 'ArrowRight' ? 1 : -1);
      if (event.target.matches(selector)) section.querySelector(selector + '[aria-pressed=true]').focus({ preventScroll: true });
    });
  }

  // 精选游戏与封套共用同一条档案，图片按站点原有路径读取。
  const edition = featured.querySelector('.edition');
  const set = edition.querySelector('.disc-set');
  const disc = set.querySelector('.disc');
  const sleeve = set.querySelector('.sleeve');
  const print = sleeve.querySelector('.sleeve-headline');
  const copy = featured.querySelector('.feature-copy');
  const fav = featured.querySelector('.feature-fav');
  const counter = featured.querySelector('.feature-index');
  const tabs = featured.querySelector('.feature-tabs');
  const choices = picks.map((game, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('aria-label', game.title);
    button.title = game.title;
    const image = new Image();
    image.alt = '';
    image.loading = 'lazy';
    image.src = game.cover;
    button.append(image);
    tabs.append(button);
    button.addEventListener('click', () => changeGame(i - current));
    return button;
  });

  function showFavorite(favorites = GV_FAVORITES.read()) {
    const liked = favorites.includes(picks[current].id);
    fav.setAttribute('aria-pressed', String(liked));
    fav.querySelector('span').textContent = liked ? '已喜欢' : '加入喜欢';
  }

  function showGame() {
    const game = picks[current];
    const number = pad(GAMES.indexOf(game) + 1);
    copy.querySelector('h3').textContent = game.title;
    copy.querySelector('.feature-en').textContent = game.en;
    copy.querySelector('strong span').textContent = game.rating.toFixed(1);
    copy.querySelector('.feature-hours').textContent = game.hours + ' 小时';
    copy.querySelector('.feature-genres').textContent = game.genres.join(' · ');
    copy.querySelector('p').textContent = game.desc;
    featured.querySelector('.read-feature').href = GV_LINKS.review(game.id) + '&from=featured';
    counter.innerHTML = `<b>${pad(current + 1)}</b> / ${pad(picks.length)}`;
    choices.forEach((button, i) => button.setAttribute('aria-pressed', String(current === i)));

    sleeve.querySelector('.sleeve-cover').src = game.cover;
    sleeve.querySelector('.sleeve-label b').textContent = 'NO. ' + number;
    sleeve.querySelector('.sleeve-base b').textContent = game.platforms.join('  /  ');
    print.textContent = game.en;
    print.style.fontSize = Math.min(13.5, 147 / game.en.length) + 'cqw';
    disc.querySelector('textPath').textContent = ('GAMEVAULT   /   ' + game.en.toUpperCase() + '   /   GV–' + number + '   +   ').repeat(3);
    showFavorite();
  }

  let flips = [];
  function changeGame(delta) {
    if (!delta) return;
    current = (current + delta + picks.length) % picks.length;
    const direction = Math.sign(delta);
    flips.forEach(animation => animation?.cancel());
    showGame();
    remember();
    flips = [
      motion.play(copy, [{ opacity: .14, transform: `translateY(${direction * 20}px)` }, { opacity: 1, transform: 'none' }], { duration: 460 }),
      motion.play(sleeve, [
        { opacity: .2, transform: `translateX(${direction * 15}%) rotate(${direction * 9}deg)` },
        { opacity: 1, transform: 'none' }
      ], { duration: 590 }),
      motion.play(disc, [
        { transform: `translateX(-43%) rotate(${-direction * 115}deg)` },
        { transform: 'none' }
      ], { duration: 780 })
    ];
  }
  featured.querySelectorAll('[data-shift]').forEach(button => {
    button.addEventListener('click', () => changeGame(Number(button.dataset.shift)));
  });
  arrowKeys(featured, '.feature-tabs button', changeGame);
  fav.addEventListener('click', () => {
    const id = picks[current].id;
    const favorites = GV_FAVORITES.toggle(id);
    showFavorite(favorites);
    motion.favorite(fav, favorites.includes(id));
    if (stop === 2) showStop();
  });

  // 只处理明确的横向拖动。纵向滑动与双指缩放交给浏览器。
  let drag;
  let swiped;
  let dragFrame;
  edition.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { x: event.clientX, y: event.clientY };
    swiped = false;
    edition.setPointerCapture(event.pointerId);
  });
  edition.addEventListener('pointermove', event => {
    if (!drag || !event.isPrimary || motion.reduce) return;
    drag.dx = event.clientX - drag.x;
    if (dragFrame) return;
    dragFrame = requestAnimationFrame(() => {
      dragFrame = 0;
      const offset = Math.max(-65, Math.min(65, drag.dx * .48));
      set.style.translate = offset + 'px 0';
      set.style.rotate = offset * .1 + 'deg';
    });
  });
  function drop(event) {
    if (!drag || !event.isPrimary) return;
    cancelAnimationFrame(dragFrame);
    dragFrame = 0;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag = null;
    swiped = event.type !== 'pointerup' || Math.hypot(dx, dy) > 10;
    const { translate, rotate } = set.style;
    set.style.translate = '';
    set.style.rotate = '';
    if (translate) motion.play(set, [{ translate, rotate }, { translate: '0px 0', rotate: '0deg' }]);
    if (event.type === 'pointerup' && Math.abs(dx) > Math.max(32, Math.abs(dy) * 1.35)) changeGame(dx > 0 ? -1 : 1);
  }
  edition.addEventListener('pointerup', drop);
  edition.addEventListener('pointercancel', drop);
  edition.addEventListener('click', event => { if (!swiped || !event.detail) changeGame(1); });

  // 山脊上的三个站点分别打开完整库、数据看板、收藏。
  const stops = [...journey.querySelectorAll('.map-stop')];
  const hours = GAMES.reduce((sum, game) => sum + Number(game.hours), 0);
  const platforms = new Set(GAMES.flatMap(game => game.platforms));
  const genres = new Set(GAMES.flatMap(game => game.genres));
  const data = journey.querySelector('.journey-data');
  const number = data.querySelector('b');
  const open = journey.querySelector('.journey-open');
  function showStop(animate = false) {
    const favorites = GV_FAVORITES.read();
    const favoriteHours = GAMES.reduce((sum, game) => sum + (favorites.includes(game.id) ? Number(game.hours) : 0), 0);
    const station = [
      ['收录游戏', GAMES.length, '款', platforms.size + ' 个平台  /  ' + genres.size + ' 个类型', '探索游戏库', './pages/library.html'],
      ['累计游玩', hours, '小时', Math.floor(hours / 24) + ' 天 ' + hours % 24 + ' 小时  /  ' + GAMES.length + ' 款游戏', '查看数据看板', './pages/stats.html'],
      ['我喜欢的', favorites.length, '款', '累计游玩 ' + favoriteHours + ' 小时', '查看收藏', './pages/library.html?tab=fav']
    ][stop];
    data.querySelector('h3').textContent = station[0];
    number.textContent = station[1].toLocaleString('zh-CN');
    data.querySelector('.journey-counter span').textContent = station[2];
    data.querySelector('.journey-detail').textContent = station[3];
    open.querySelector('span').textContent = station[4];
    open.href = station[5];
    journey.style.setProperty('--arrival', stops[stop].dataset.distance + '%');
    stops.forEach((button, i) => button.setAttribute('aria-pressed', String(i === stop)));
    if (animate) {
      motion.roll(number);
      motion.play(data.querySelector('.journey-detail'), [{ opacity: 0, transform: 'translateX(-16px)' }, { opacity: 1, transform: 'none' }]);
    }
  }
  function changeStop(step) {
    if (!step) return;
    stop = (stop + step + stops.length) % stops.length;
    showStop(true);
    remember();
  }
  journey.querySelector('.journey-next').addEventListener('click', () => changeStop(1));
  stops.forEach((button, i) => button.addEventListener('click', () => changeStop(i - stop)));
  arrowKeys(journey, '.map-stop', changeStop);

  GV_FAVORITES.watch(favorites => {
    showFavorite(favorites);
    if (stop === 2) showStop();
  });

  showGame();
  showStop();
  motion.watch(document.querySelectorAll('.chapter-head h2, .chapter-actions, .feature-info, .edition, .journey-info, .relief'));
  followScroll();
  // 观察图形本身，避免相邻分区刚贴到视口边缘时就在屏外循环播放。
  const artwork = [edition, journey.querySelector('.relief')];
  const visible = new Set();
  function playback() {
    const covered = document.hidden || document.body.classList.contains('ai-open') || document.querySelector('dialog[open]');
    artwork.forEach(element => element.classList.toggle('playing', !covered && visible.has(element)));
  }
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(entries => {
      for (const { target, intersectionRatio } of entries) {
        if (intersectionRatio >= .01) visible.add(target);
        else visible.delete(target);
      }
      playback();
    }, { threshold: .01 });
    artwork.forEach(element => observer.observe(element));
    document.addEventListener('gv-overlay', playback);
    document.addEventListener('visibilitychange', playback);
  }
})();
