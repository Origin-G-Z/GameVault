// 一级页面导航指向首页的三个大场景，转盘在所有页面都能进入游戏库。
(() => {
  'use strict';
  const icons = {
    home: '<path d="M3 10 12 3l9 7v10H3Z"/><path d="M10 20v-6h4v6"/>',
    library: '<path d="M2 4h6v16H2zM11 4h3v16h-3zM16 5l3-1 3 15-3 1Z"/>',
    stats: '<path d="M3 2v19h19M8 16V9m5 7V3m5 13V7"/>',
    featured: '<path d="m12 2 3 6.7 7 .9-5.2 5 .9 7-5.7-3.5-5.9 3.5.9-7-5-5 7-.9Z"/>',
    journey: '<path d="m2 6 7-3 6 3 7-3v15l-7 3-6-3-7 3ZM9 3v15m6-12v15"/>',
    search: '<circle cx="10.5" cy="10.5" r="7.4"/><path d="m16 16 5.5 5.5"/>',
    fav: '<path d="M12 21 3.8 12.9C-1 7.5 5.4 1 10.9 5.6L12 6.7l1.1-1.1C18.6 1 25 7.5 20.2 12.9Z"/>',
    lucky: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 7h.5m9 0h.5M12 12h.5M7 17h.5m9 0h.5"/>',
    close: '<path d="M5 5l14 14M5 19 19 5"/>',
    sections: '<path fill="currentColor" stroke="none" d="M1 1h9v9H1zm12 0h9v9h-9zM1 13h9v9H1zm17-2 6 6-6 6-6-6Z"/>',
    compass: '<circle cx="12" cy="12" r="9" stroke-width="1.1"/><path stroke-width="1.5" d="M12 0v4m0 16v4M0 12h4m16 0h4"/><path class="needle" d="M18 5 14 14 5 19l4.5-10Z" fill="currentColor" stroke="none"/>'
  };
  const icon = name => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="2.2" aria-hidden="true">${icons[name]}</svg>`;
  const nav = document.querySelector('.site-nav');
  const links = [...nav.querySelectorAll('a')];
  links.forEach((link,index) => link.insertAdjacentHTML('afterbegin', icon(link.dataset.icon || ['home','library','stats'][index])));
  nav.insertAdjacentHTML('afterbegin', `<button type="button" class="dial-toggle" aria-haspopup="dialog" aria-label="栏目导航">${icon('compass')}导航</button>`);

  const home = document.body.classList.contains('page-home');
  const library = document.body.classList.contains('page-library');
  const base = home ? './' : '../';
  const opener = nav.querySelector('.dial-toggle');
  const signal = () => document.dispatchEvent(new Event('gv-overlay'));
  const number = i => String(i + 1).padStart(2, '0');
  const actions = [
    { icon: 'home', label: '首页', code: 'HOME', href: links[0].getAttribute('href') },
    { icon: 'library', label: '游戏库', code: 'LIBRARY', href: base + 'pages/library.html' },
    { icon: 'fav', label: '我喜欢的', code: 'FAVORITES', href: base + 'pages/library.html?tab=fav' },
    { icon: 'stats', label: '数据看板', code: 'STATS', get href() { return GV_LINKS.stats; } },
    { icon: 'lucky', label: '随机推荐', code: 'RANDOM', run: () => library ? browsePosters() : random() },
    { icon: 'search', label: '搜索游戏', code: 'SEARCH', run: () => document.querySelector('.search-toggle').click() }
  ];

  function makeScreen(id, title, symbol, body) {
    const dialog = document.createElement('dialog');
    dialog.className = 'terminal-screen';
    dialog.id = id;
    dialog.setAttribute('aria-labelledby', id + '-title');
    dialog.innerHTML = `
      <header class="terminal-head">
        <h2 id="${id}-title"><i>${icon(symbol)}</i>${title}</h2>
        <button type="button" class="terminal-close" aria-label="关闭${title}" title="关闭 (Esc)">${icon('close')}</button>
      </header>${body}`;
    document.body.append(dialog);
    let closing;
    function dismiss() {
      if (closing) return;
      closing = GV_MOTION.play(dialog, [
        {opacity:1, transform:'none'}, {opacity:0, transform:'translateY(12px)'}
      ], {duration:175,easing:'ease-in',fill:'forwards'});
      if (!closing) { dialog.close(); return; }
      const finish = () => {
        dialog.close();
        closing.cancel();
        closing = null;
      };
      closing.finished.then(finish, finish);
    }
    dialog.querySelector('.terminal-close').addEventListener('click', dismiss);
    dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
    dialog.addEventListener('click', event => { if (event.target === dialog) dismiss(); });
    dialog.addEventListener('close', () => {
      signal();
      // 窄屏下入口随菜单收起。触屏可能在 close 之后才让旧按钮失焦。
      if (!opener.offsetWidth && (document.activeElement === document.body || dialog.contains(document.activeElement))) {
        document.querySelector('.menu-toggle').focus({ preventScroll:true });
      }
    });
    return dialog;
  }

  let showDial;
  opener.addEventListener('click', () => {
    if (!showDial) showDial = createNavigationDial({ actions, makeScreen, signal });
    const index = home ? 0 : links.findIndex(link => link.hasAttribute('aria-current'));
    const favorites = library && document.querySelector('[data-tab="fav"].active');
    showDial(favorites ? 2 : index === 2 ? 3 : Math.max(0, index));
  });

  // 随机抽取一整轮后才会重复，浏览上一张不打乱已抽出的顺序。
  function shuffled(games) {
    const pack = games.slice();
    for (let i = pack.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pack[i], pack[j]] = [pack[j], pack[i]];
    }
    return pack;
  }

  function printPoster(game) {
    const paper = document.createElement('span');
    paper.className = 'poster';
    paper.setAttribute('aria-hidden', 'true');
    const code = number(GAMES.indexOf(game));
    paper.innerHTML = `
      <span class="poster-top"><b>GV &nbsp;/&nbsp; GAME ARCHIVE</b><span>NO. ${code}</span></span>
      <span class="poster-label"><strong></strong><i>+</i></span>
      <span class="poster-image"><img alt=""></span>
      <span class="poster-code">${code}<i></i></span>
      <span class="poster-caption"></span>
      <span class="poster-bottom"><i></i><span>GAMEVAULT<br>COLLECTION</span><b></b></span>`;
    paper.querySelector('img').src = base + game.cover.replace(/^\.\//, '');
    paper.querySelector('strong').textContent = game.title;
    const caption = paper.querySelector('.poster-caption');
    caption.textContent = game.en;
    caption.style.fontSize = Math.max(5.4, Math.min(19, 138 / game.en.length)) + 'cqw';
    return paper;
  }

  function draw(games, locate, startId) {
    if (!games.length) return;
    let position = Math.max(0, games.findIndex(g => g.id === startId));
    const pack = startId ? games.slice(position).concat(games.slice(0, position)) : shuffled(games);
    const first = (i = 0) => pack[(i + pack.length) % pack.length];
    const dialog = makeScreen('game-draw',startId ? '海报预览' : '随机推荐',startId ? 'library' : 'lucky',`
      <div class="draw-layout">
        <div class="draw-info">
          <div class="draw-copy" aria-live="polite" aria-atomic="true">
            <div class="draw-kicker" lang="en"></div>
            <h3></h3>
            <div class="draw-data"><strong></strong><span></span><span></span></div>
            <p></p>
          </div>
          <div class="draw-actions">
            <a class="draw-read">查看评测 <span aria-hidden="true">↗</span></a>
            <button type="button" class="draw-reroll">${startId ? '下一款 →' : icon('lucky') + '再抽一款'}</button>
          </div>
        </div>
        <div class="draw-gallery">
          <div class="draw-scale" aria-hidden="true"></div>
          <div class="draw-fan"><button type="button" class="flip-sheet" aria-label="翻到下一张海报"></button></div>
        </div>
      </div>
      <div class="draw-rail">
        <span class="draw-index"></span>
        <span class="draw-track" aria-hidden="true"><i></i></span>
        ${locate ? `<button type="button" class="draw-find">${icon('library')}定位卡片</button>` : ''}
        <button class="draw-arrow" data-dir="-1" type="button" aria-label="上一张海报">←</button>
        <button class="draw-arrow" data-dir="1" type="button" aria-label="下一张海报">→</button>
      </div>`);
    const fan = dialog.querySelector('.draw-fan');
    const copy = dialog.querySelector('.draw-copy');
    const reroll = dialog.querySelector('.draw-reroll');
    const papers = pack.slice(0,4).map(printPoster);
    const motion = window.GV_MOTION;
    const serial = dialog.querySelector('.draw-index');
    let copyAnimation;

    function show() {
      const game = first();
      const title = copy.querySelector('h3');
      title.textContent = game.title;
      title.classList.toggle('long', game.title.replace(/[^\x00-\xff]/g, 'aa').length > 12);
      copy.querySelector('.draw-kicker').textContent = game.en;
      copy.querySelector('strong').textContent = '★ ' + game.rating.toFixed(1);
      copy.querySelector('.draw-data span').textContent = game.hours + ' 小时';
      copy.querySelector('.draw-data span:last-child').textContent = game.genres.slice(0, 3).join(' · ');
      copy.querySelector('p').textContent = game.desc;
      dialog.querySelector('.draw-read').href = GV_LINKS.review(game.id);
      serial.innerHTML = `<b>${number(position)}</b> / ${String(pack.length).padStart(2, '0')}`;
      const meter = dialog.querySelector('.draw-track i');
      meter.style.transform = `scaleX(${(position + 1) / pack.length})`;
      papers.forEach((paper, i) => {
        paper.dataset.depth = i;
        if (!paper.isConnected) fan.append(paper);
      });
      copyAnimation?.cancel();
      copyAnimation = motion.play(copy, [
        {opacity: .25, transform:'translateY(13px)'}, {opacity:1, transform:'translateY(0)'}
      ], {duration:400});
    }

    const slide = 'translate(-62%, -9%) rotate(-24deg)';
    function advance(direction) {
      if (pack.length < 2 || start) return;
      position = (position + direction + pack.length) % pack.length;
      if (direction > 0) {
        pack.push(pack.shift());
        const sheet = papers.shift();
        const from = getComputedStyle(sheet).transform;
        sheet.classList.add('discarded');
        const exit = motion.play(sheet, [
          {transform:from,opacity:1}, {transform:slide,opacity:0}
        ], {duration:360});
        if (exit) exit.finished.then(() => sheet.remove(), () => sheet.remove());
        else sheet.remove();
        papers.push(printPoster(first(papers.length)));
        show();
      } else {
        pack.unshift(pack.pop());
        papers.pop().remove();
        papers.unshift(printPoster(first()));
        show();
        motion.play(papers[0], [{transform:slide,opacity:0}, {opacity:1}], {duration:420});
      }
      if (!startId) motion.play(reroll.querySelector('svg'), [
        {transform:'rotate(0)'}, {transform:`rotate(${direction * 180}deg)`}
      ]);
    }

    if (pack.length === 1) {
      fan.querySelector('.flip-sheet').disabled = true;
      reroll.hidden = true;
      dialog.querySelectorAll('.draw-arrow').forEach(button => button.hidden = true);
    }
    dialog.querySelectorAll('.draw-arrow').forEach(button => {
      button.addEventListener('click', () => advance(Number(button.dataset.dir)));
    });
    reroll.addEventListener('click', () => advance(1));
    dialog.querySelector('.draw-find')?.addEventListener('click', () => {
      dialog.close();
      locate(first().id);
    });
    dialog.addEventListener('keydown', event => {
      if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
      event.preventDefault();
      advance(event.key === 'ArrowRight' ? 1 : -1);
    });


    // 拖动只移动最上层纸张。保留原生纵向滚动，短距离滑动时纸张归位。
    let start;
    let swiped = false;
    let dragFrame = 0;
    let snap;
    fan.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0 || pack.length === 1) return;
      swiped = false;
      snap?.cancel();
      start = {x:event.clientX, y:event.clientY, width:fan.clientWidth, sheet:papers[0]};
      fan.setPointerCapture(event.pointerId);
    });
    fan.addEventListener('pointermove', event => {
      if (!start || !event.isPrimary || motion.reduce) return;
      start.xOffset = event.clientX - start.x;
      if (dragFrame) return;
      dragFrame = requestAnimationFrame(() => {
        dragFrame = 0;
        if (!start) return;
        const {xOffset, width, sheet} = start;
        const shift = Math.max(-.46, Math.min(.46, xOffset * .68 / width));
        sheet.style.translate = shift * 100 + '% 0';
        sheet.style.rotate = shift * 23 + 'deg';
      });
    });
    function release(event) {
      if (!start || !event.isPrimary) return;
      cancelAnimationFrame(dragFrame);
      dragFrame = 0;
      const {sheet,x,y} = start;
      const dx = event.clientX - x;
      const dy = event.clientY - y;
      start = null;
      swiped = event.type !== 'pointerup' || Math.hypot(dx,dy) > 12;
      const flip = event.type === 'pointerup' && Math.abs(dx) > Math.max(28, Math.abs(dy) * 1.25);
      if (sheet.style.translate && !(flip && dx < 0)) {
        const { translate, rotate } = sheet.style;
        sheet.style.translate = '';
        sheet.style.rotate = '';
        snap = motion.play(sheet,[{ translate, rotate }, { translate:'0% 0', rotate:'0deg' }],{duration:300});
      }
      if (flip) advance(dx > 0 ? -1 : 1);
    }
    fan.addEventListener('pointercancel', release);
    fan.addEventListener('pointerup', release);
    fan.addEventListener('click', event => { if (!swiped || !event.detail) advance(1); });
    dialog.addEventListener('close', () => dialog.remove(), {once:true});
    dialog.showModal();
    show();
    if (pack.length > 1) reroll.focus({preventScroll:true});
    else dialog.querySelector('.draw-read').focus({preventScroll:true});
    signal();
  }

  function random() {
    draw(GAMES, id => { location.href = base + 'pages/library.html?pick=' + encodeURIComponent(id); });
  }

  window.GV_TERMINAL = { draw, random };
})();
