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
    { icon: 'home', label: '首页', href: links[0].getAttribute('href') },
    { icon: 'library', label: '游戏库', href: base + 'pages/library.html' },
    { icon: 'fav', label: '我喜欢的', href: base + 'pages/library.html?tab=fav' },
    { icon: 'stats', label: '数据看板', get href() { return GV_LINKS.stats; } },
    { icon: 'lucky', label: '随机推荐', run: () => library ? browsePosters() : random() },
    { icon: 'search', label: '搜索游戏', run: () => document.querySelector('.search-toggle').click() }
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
      if (document.activeElement === document.body && !opener.offsetWidth) {
        document.querySelector('.menu-toggle').focus({ preventScroll:true });
      }
    });
    return dialog;
  }

  // 六个扇区的点击范围与图形重合。刻度盘和指针旋转，文字及中央地形固定。
  function makeDial() {
    const point = (radius, degrees) => {
      const angle = degrees * Math.PI / 180;
      return [330 + radius * Math.sin(angle), 330 - radius * Math.cos(angle)].map(n => n.toFixed(2));
    };
    const sector = (outer, inner) => `M${point(outer,-29)}A${outer} ${outer} 0 0 1 ${point(outer,29)}
      L${point(inner,29)}A${inner} ${inner} 0 0 0 ${point(inner,-29)}Z`;
    const sectors = actions.map((_, i) =>
      `<path class="segment" data-slot="${i}" transform="rotate(${i * 60} 330 330)" d="${sector(281,183)}"/>`
    ).join('');
    const labels = actions.map((item, i) => {
      const [x,y] = point(230, i * 60);
      const tag = item.href ? 'a' : 'button';
      return `<${tag} ${item.href ? 'href="' + item.href + '"' : 'type="button"'} class="dial-option"
          data-slot="${i}" style="left:${x / 6.6}%;top:${y / 6.6}%">
        ${icon(item.icon)}<span>${item.label}</span>
      </${tag}>`;
    }).join('');
    const dialog = makeScreen('site-dial','栏目导航','compass',`
      <div class="dial-wheel">
        <svg class="dial-plate" viewBox="0 0 660 660" aria-hidden="true">
          <g fill="none" stroke="currentColor">
            <circle cx="330" cy="330" r="326" opacity=".3" stroke-dasharray="2 5"/>
            <circle cx="330" cy="330" r="308" opacity=".24"/>
            <circle cx="330" cy="330" r="300" opacity=".48" stroke-width="11" pathLength="240" stroke-dasharray=".1 .9"/>
            <circle cx="330" cy="330" r="295" opacity=".7" stroke-width="19" pathLength="24" stroke-dasharray=".018 .982"/>
            <circle cx="330" cy="330" r="166" opacity=".44" stroke-width="13" pathLength="160" stroke-dasharray=".12 .88"/>
            <circle cx="330" cy="330" r="155"/>
            <circle cx="330" cy="330" r="179" opacity=".6"/>
          </g>
          ${sectors}
          <g class="dial-hand">
            <path fill="var(--accent)" d="${sector(292,180)}"/>
            <path d="M324 36h12l-6 10Z"/>
            <circle cx="330" cy="330" r="313" pathLength="360" stroke-dasharray="30 90" stroke-dashoffset="15"
              transform="rotate(-90 330 330)" fill="none" stroke="currentColor" stroke-width="3"/>
          </g>
        </svg>
        <button type="button" class="dial-map" title="进入当前栏目">
          <svg viewBox="0 0 300 300" aria-hidden="true">
            <path class="map-rail" d="M-8 179 Q18 174 26 184 T49 181 C60 171 68 172 71 168 Q79 164 91 172 T120 180 L150 173 C176 168 191 178 205 173 C216 165 207 145 228 144 S245 144 255 138 Q270 123 304 126"/>
            <path class="map-train" d="M-8 179 Q18 174 26 184 T49 181 C60 171 68 172 71 168 Q79 164 91 172 T120 180 L150 173 C176 168 191 178 205 173 C216 165 207 145 228 144 S245 144 255 138 Q270 123 304 126"/>
            <g fill="var(--accent)" stroke="#16181a" stroke-width="3">
              <path d="M65 164l7 7-7 7-7-7Z M151 166l7 7-7 7-7-7Z M231 137l7 7-7 7-7-7Z"/>
            </g>
          </svg>
          <span class="dial-readout"></span>
        </button>
        ${labels}
      </div>
      <div class="dial-keys" aria-hidden="true"><kbd>←</kbd><kbd>→</kbd> 切换 <kbd>Enter</kbd> 进入 <kbd>Esc</kbd> 关闭</div>`);
    const items = [...dialog.querySelectorAll('.dial-option')];
    const wheel = dialog.querySelector('.dial-wheel');
    const readout = dialog.querySelector('.dial-readout');
    let active = 0;
    let angle = 0;
    function select(next, focus = false) {
      const target = (next + items.length) % items.length;
      angle += ((target - active + 9) % 6 - 3) * 60;
      active = target;
      wheel.style.setProperty('--angle', angle + 'deg');
      items.forEach((item, i) => item.classList.toggle('pointed', i === active));
      readout.textContent = number(active) + '  /  ' + actions[active].label;
      if (focus) items[active].focus({preventScroll:true});
    }
    function pointAtOption(event) {
      const slot = event.target.closest('[data-slot]');
      if (slot && Number(slot.dataset.slot) !== active) select(Number(slot.dataset.slot));
    }
    // 沿外圈拖动可选中扇区，松手后点标签进入。轻点仍能直接跳转。
    let drag;
    let dragged = false;
    wheel.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      drag = {x:event.clientX, y:event.clientY, bounds:wheel.getBoundingClientRect()};
      dragged = false;
    });
    wheel.addEventListener('pointermove', event => {
      if (!drag || !event.isPrimary || !event.buttons) return;
      if (!dragged && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 9) return;
      if (!dragged) wheel.setPointerCapture(event.pointerId);
      dragged = true;
      const {left, top, width} = drag.bounds;
      const x = event.clientX - left - width / 2;
      const y = event.clientY - top - width / 2;
      if (Math.hypot(x,y) < width * .16) return;
      const slot = (Math.round(Math.atan2(x,-y) * 3 / Math.PI) + 6) % 6;
      if (slot !== active) select(slot,true);
    });
    wheel.addEventListener('pointercancel', () => { drag = null; dragged = true; });
    wheel.addEventListener('pointerup', () => { drag = null; });
    // 拖动后再次轻触中心，部分触屏浏览器会吞掉合成的 click。
    // 仅确认单指轻触，并取消随后可能生成的点击，避免重复进入。
    wheel.querySelector('.dial-map').addEventListener('touchend', event => {
      if (dragged || event.touches.length || event.changedTouches.length !== 1 || !event.cancelable) return;
      event.preventDefault();
      items[active].click();
    }, { passive: false });
    wheel.addEventListener('dragstart', event => event.preventDefault());
    wheel.addEventListener('pointerover', event => { if (!dragged || !drag) pointAtOption(event); });
    wheel.addEventListener('focusin', pointAtOption);
    wheel.addEventListener('click', event => {
      if (dragged && event.detail) { event.preventDefault(); return; }
      if (event.target.closest('.dial-map')) { items[active].click(); return; }
      const option = event.target.closest('[data-slot]');
      if (!option) return;
      event.stopPropagation();
      const i = Number(option.dataset.slot);
      if (option.matches('.segment')) { items[i].click(); return; }
      dialog.close();
      if (actions[i].run) actions[i].run();
    });
    dialog.addEventListener('keydown', event => {
      if (event.key === 'Enter' && event.target.matches('.dial-option') && event.target !== items[active]) {
        event.preventDefault();
        items[active].click();
        return;
      }
      const delta = {ArrowRight:1, ArrowDown:1, ArrowLeft:-1, ArrowUp:-1}[event.key];
      if (!delta) return;
      event.preventDefault();
      select(active + delta, true);
    });
    let lastWheel = -Infinity;
    dialog.addEventListener('wheel', event => {
      if (Math.abs(event.deltaY) < 5 || performance.now() - lastWheel < 165) return;
      lastWheel = performance.now();
      select(active + Math.sign(event.deltaY), true);
    }, {passive:true});
    return () => {
      items.forEach((item, index) => {
        if (actions[index].href) item.href = actions[index].href;
      });
      const i = home ? 0 : links.findIndex(link => link.hasAttribute('aria-current'));
      const inFavorites = library && i === 1 && document.querySelector('[data-tab="fav"].active');
      select(inFavorites ? 2 : i === 2 ? 3 : Math.max(i, 0));
      dialog.showModal();
      items[active].focus({preventScroll:true});
      signal();
    };
  }
  let showDial;
  opener.addEventListener('click', () => {
    if (!showDial) showDial = makeDial();
    showDial();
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
