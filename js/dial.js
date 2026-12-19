// 栏目导航。刻度、面板和指针共用一个 1000 × 1000 的坐标系，正北为零度。
function createNavigationDial(options) {
  'use strict';
  const { actions, makeScreen, signal } = options;
  const bearings = [-54, 54, 90, 126, 234, 270];
  const stations = ['环线观测站', '边境枢纽', '云上中继'];
  const glyphs = {
    home: 'M12 1 22 6.7v10.6L12 23 2 17.3V6.7Zm0 3L6 7.4l6 3.4 6-3.4Zm-7.5 5.5V16l6.2 3.6V13Zm15 0-6.2 3.6v6.5l6.2-3.6Z',
    library: 'M1 4h8l2 2h11v2H5L1 18Zm5 6h18l-4 10H2Zm3 3v1.5H7.5v1.7H9v1.5h1.7v-1.5h1.5v-1.7h-1.5V13Zm6.2 2.4V17H17v-1.6Zm2.3-2.2V15h1.8v-1.8Z',
    fav: 'm12 21.6-10-10V5.8L5.1 2.7h4.2L12 5.4l2.7-2.7h4.2L22 5.8v5.8Zm-8-12h4.4l1.5-2.3 2.6 6 1.9-3.7H20V11h-4.7l-3 5.8-2.8-6.4-.5.6H4Z',
    stats: 'M1 3h22v15H1Zm4 7v5h2.5v-5Zm5.7-4v9h2.6V6Zm5.8 2v7H19V8ZM9 19h6l.6 1.2H20V22H4v-1.8h4.4Z',
    lucky: 'M3 2h18l2 2v16l-2 2H3l-2-2V4Zm2 3v3h3V5Zm11 0v3h3V5Zm-5.5 5.5v3h3v-3ZM5 16v3h3v-3Zm11 0v3h3v-3Z',
    search: 'M10 1.3a8.7 8.7 0 1 0 4.7 16L20.4 23l2.6-2.6-5.7-5.7A8.7 8.7 0 0 0 10 1.3Zm0 3.2a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11Z'
  };
  const number = i => String(i + 1).padStart(2, '0');
  const radians = Math.PI / 180;
  const point = (r, deg) => [500 + r * Math.sin(deg * radians), 500 - r * Math.cos(deg * radians)]
    .map(n => +n.toFixed(2));
  const arc = (r, a, b) => `M${point(r, a)}A${r} ${r} 0 0 1 ${point(r, b)}`;
  const ring = (r, width = 1, opacity = 1, marks = 0, dash = .1) =>
    `<circle cx="500" cy="500" r="${r}" opacity="${opacity}" stroke-width="${width}"
      ${marks ? `pathLength="${marks}" stroke-dasharray="${dash} ${1 - dash}" stroke-dashoffset="${dash / 2}"` : ''}/>`;
  const repeat = (size, fn) => Array.from({ length: size }, (_, i) => fn(i)).join('');

  // 面板的底座留在原位，选中时只有表面和对应的文字向外推出。
  function panel(angle, i) {
    const face = `${arc(496, -15.5, 17.25)} L${point(351, 17.25)} ${point(339, 15.4)}
      A339 339 0 0 0 ${point(339, -17.25)} L${point(482, -17.25)}Z`;
    return `<g class="segment" data-slot="${i}" transform="rotate(${angle} 500 500)">
      <path d="${face}" fill="#101419" stroke="#586067"/>
      <g class="dial-face">
        <path class="dial-lip" d="${face}" transform="translate(0 5)"/>
        <path class="dial-surface" d="${face}"/>
        <g fill="none" stroke="currentColor">
          <path d="${arc(347, -16.3, -6.3)} ${arc(347, 6.3, 14.8)} L${point(356,16.3)}"/>
          <path d="${arc(483, -13.6, -8.8)} ${arc(483, 9.8, 12.8)}" stroke-width="3.3"/>
          <path d="${arc(483, -7, 8)}" pathLength="13" stroke-dasharray=".1 .9" stroke-width="7" opacity=".8"/>
        </g>
        <circle cx="420" cy="149" r="3.8" fill="currentColor"/>
        <path d="M488 162l12-12 12 12Z" fill="currentColor"/>
      </g>
      <path d="M500 166v15" stroke="#d7dddf" stroke-width="1.2"/>
      <circle cx="500" cy="167" r="3" fill="#edf1f3"/>
    </g>`;
  }


  function plate() {
    const degrees = ['N',30,60,'E',120,150,'S',210,240,'W',300,330];
    return `<svg class="dial-plate" viewBox="0 0 1000 1000" aria-hidden="true">
      <g class="dial-survey" fill="none" stroke="currentColor">
        ${ring(613, 1, .14)}${ring(609, 8, .25, 72, .022)}
        ${ring(485, 1, .56)}${ring(490, 6, .75, 24, .025)}
        ${ring(458, 1, .72)}${ring(463, 9, .53, 360)}${ring(468, 19, .82, 72, .038)}
        ${ring(395, 1, .35)}${ring(372, 1, .28)}${ring(329, 1, .4)}
        ${repeat(2, side => `<g transform="rotate(${side * 180} 500 500)">
          ${repeat(5, j => `<circle cx="500" cy="52" r="2.4" transform="rotate(${(j - 2) * 15 + 3} 500 500)" fill="var(--accent)" stroke="none"/>`)}
        </g>`)}
      </g>
      <g class="dial-bezel" stroke="currentColor" fill="none">
        <circle cx="500" cy="500" r="322" stroke="#090c0f" fill="#11161b" stroke-width="6"/>
        ${ring(321, 1.8, .52)}${ring(316, 6, .14)}${ring(311, 1.6, .87)}
        ${ring(304, 9, .63, 360, .16)}${ring(301, 16, .95, 72, .07)}
        ${ring(312, 4, .94, 8, .25)}${ring(288, 1, .45)}
        ${ring(255, 1, .26, 240, .27)}
      </g>
      <g class="dial-degrees" text-anchor="middle" fill="currentColor">
        ${degrees.map((value,i) => {
          const [x,y] = point(274, i * 30);
          return `<text x="${x}" y="${y + 4.5}">${value}</text>`;
        }).join('')}
      </g>
      ${bearings.map(panel).join('')}
      <g class="dial-hand" fill="var(--accent)">
        <path d="M475 204 482 178 500 170 518 178 525 204 500 197Z"/>
        <path d="M492 205 500 228 508 205 500 202Z"/>
      </g>
    </svg>`;
  }

  function label(item, i) {
    const [x, y] = point(418, bearings[i]);
    const tag = item.href ? 'a' : 'button';
    return `<${tag} ${item.href ? 'href="' + item.href + '"' : 'type="button"'} class="dial-option"
      data-slot="${i}" style="left:${x / 10}%;top:${y / 10}%;--dx:${(x-500)/190}cqw;--dy:${(y-500)/190}cqw">
      <svg viewBox="0 0 24 24" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="${glyphs[item.icon]}"/></svg>
      <span>${item.label}</span><small aria-hidden="true">${number(i)} / ${item.code}</small>
    </${tag}>`;
  }

  function map() {
    const rail = 'M0 246Q25 243 48 261T100 277H139C203 277 190 342 264 342H334C412 342 389 269 465 269H501Q540 269 562 253T600 241';
    return `<button type="button" class="dial-map" title="进入当前栏目">
      <span class="dial-station" aria-hidden="true"></span>
      <span class="dial-beacon" aria-hidden="true"></span>
      <svg class="dial-terrain" viewBox="0 0 600 600" aria-hidden="true">
        <g fill="none">
          <path d="${rail}" stroke="#0a0c10" stroke-width="10"/>
          <path d="${rail}" stroke="var(--accent)" stroke-width="5"/>
          <path d="${rail}" stroke="#171a1f" stroke-width="1.5" stroke-dasharray="2 1"/>
          <path class="dial-train" d="${rail}" stroke="#fff" stroke-width="4" pathLength="100" stroke-dasharray="6 94"/>
        </g>
        ${[[116,277],[298,342],[481,269]].map(([x,y],i) =>
          `<g class="dial-marker" transform="translate(${x} ${y})">
            <path d="M0-12 12 0 0 12-12 0Z" fill="currentColor" stroke="#101418" stroke-width="4"/>
            <rect x="-16" y="16" width="32" height="22" fill="#0b1016" opacity=".88"/>
            <text y="33" fill="currentColor" text-anchor="middle">${number(i)}</text>
          </g>`).join('')}
      </svg>
      <span class="dial-readout" aria-live="polite" aria-atomic="true"></span>
    </button>`;
  }


  const keys = { ArrowLeft:-1, ArrowUp:-1, ArrowDown:1, ArrowRight:1 };
  const keycap = (key, text, content) => `<button type="button" class="dial-key"
    data-key="${key}" aria-label="${text}" aria-keyshortcuts="${key}"><kbd>${content}</kbd></button>`;
  const arrows = Object.keys(keys).map((key,i) => keycap(key, keys[key] === 1 ? '下一项' : '上一项',
    `<svg viewBox="0 0 16 16" aria-hidden="true" style="transform:rotate(${[180,270,90,0][i]}deg)">
      <path d="M1 7h9L6.5 3.5 8 2l6 6-6 6-1.5-1.5L10 9H1Z" fill="currentColor"/>
    </svg>`)).join('');
  const dialog = makeScreen('site-dial','栏目导航','sections',`
    <div class="dial-wheel">
      <canvas class="dial-wave" aria-hidden="true"></canvas>
      <canvas class="dial-wave dial-wave-bottom" aria-hidden="true"></canvas>
      ${plate()}${map()}${actions.map(label).join('')}
    </div>
    <div class="dial-caption" aria-hidden="true">
      <b>GameVault</b><small>PERSONAL GAME ARCHIVE</small>
    </div>
    <div class="dial-guide">
      <svg viewBox="0 0 26 20" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
        <path d="M7 5C-3 8 1 15 13 15h4m2-10c9 3 6 8 1 9M3 2l5 2-2 5m8 2 4 4-4 4"/>
      </svg>
      拖动转盘切换 <i></i> 点击中心进入
    </div>
    <div class="dial-keys" role="group" aria-label="导航快捷键">
      <div>${arrows}<span>选择</span></div>
      <div>${keycap('Enter', 'Enter 确认进入', 'Enter')}<span>确认</span></div>
      <div>${keycap('Escape', 'Esc 返回', 'Esc')}<span>返回</span></div>
    </div>`);
  const wheel = dialog.querySelector('.dial-wheel');
  const items = [...wheel.querySelectorAll('.dial-option')];
  const panels = wheel.querySelectorAll('.segment');
  const markers = wheel.querySelectorAll('.dial-marker');
  const station = wheel.querySelector('.dial-station');
  const center = wheel.querySelector('.dial-map');
  const readout = wheel.querySelector('.dial-readout');
  const keycaps = [...dialog.querySelectorAll('.dial-key')];
  const waves = createWaves();
  let active = 0;
  let angle = bearings[0];
  const distance = (from, to) => ((to - from + 540) % 360) - 180;
  function select(next, focus = false) {
    const target = (next + items.length) % items.length;
    const move = distance(bearings[active], bearings[target]);
    angle += move;
    active = target;
    wheel.style.setProperty('--angle', angle + 'deg');
    items.forEach((item, i) => {
      item.classList.toggle('pointed', i === active);
      panels[i].classList.toggle('pointed', i === active);
    });
    const stop = active % stations.length;
    markers.forEach((marker, i) => marker.classList.toggle('pointed', i === stop));
    center.dataset.station = stop;
    station.textContent = `${number(stop)} / ${stations[stop]}`;
    const item = actions[active];
    readout.innerHTML = `${item.label}<small aria-hidden="true">${item.code}</small>`;
    if (move && dialog.open) {
      waves.pulse();
      GV_MOTION.play(readout, [
        { opacity:0, transform:`translateY(${Math.sign(move) * 8}px)` },
        { opacity:1, transform:'none' }
      ], { duration:240 });
    }
    if (focus) items[active].focus({preventScroll:true});
  }


  function pointAtOption(event) {
    const slot = event.target.closest('[data-slot]');
    if (slot && Number(slot.dataset.slot) !== active) select(Number(slot.dataset.slot));
  }
  // 两组面板之间留有声纹窗口，拖动时按实际方位取最近扇区。
  let drag;
  let dragged = false;
  wheel.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { x:event.clientX, y:event.clientY, bounds:wheel.getBoundingClientRect() };
    dragged = false;
    pointAtOption(event);
  });
  wheel.addEventListener('pointermove', event => {
    if (!event.isPrimary) return;
    if (!event.buttons) { pointAtOption(event); return; }
    if (!drag) return;
    if (!dragged && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 9) return;
    if (!dragged) wheel.setPointerCapture(event.pointerId);
    dragged = true;
    const { left, top, width } = drag.bounds;
    const x = event.clientX - left - width / 2;
    const y = event.clientY - top - width / 2;
    if (Math.hypot(x,y) < width * .16) return;
    // 正上、正下是面板分界线。吸附中轴，避免小数像素误差左右跳选。
    const direction = Math.atan2(Math.abs(x) < width * .015 ? 0 : x, -y) / radians;
    const gaps = bearings.map(a => Math.abs(distance(a, direction)));
    const slot = gaps.indexOf(Math.min(...gaps));
    if (slot !== active) select(slot, true);
  });
  wheel.addEventListener('pointercancel', () => { drag = null; dragged = true; });
  wheel.addEventListener('pointerup', () => { drag = null; });
  // 拖动后再次轻触中心，部分触屏浏览器会吞掉合成的 click。
  center.addEventListener('touchend', event => {
    if (dragged || event.touches.length || event.changedTouches.length !== 1 || !event.cancelable) return;
    event.preventDefault();
    items[active].click();
  }, { passive: false });
  wheel.addEventListener('dragstart', event => event.preventDefault());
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

  function command(key) {
    if (key === 'Escape') dialog.querySelector('.terminal-close').click();
    else if (key === 'Enter') items[active].click();
    else select(active + keys[key], true);
  }
  // 快速点按也要看到下压。连按同一键时，旧的回弹计时不能打断下一次按压。
  const releases = new Map();
  function press(button) {
    clearTimeout(releases.get(button));
    button.classList.add('pressed');
  }
  function lift(button) {
    releases.set(button, setTimeout(() => {
      button.classList.remove('pressed');
      releases.delete(button);
    }, 85));
  }
  for (const button of keycaps) button.addEventListener('click', () => {
    press(button);
    lift(button);
    command(button.dataset.key);
  });
  dialog.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
    const cap = keycaps.find(button => button.dataset.key === event.key);
    if (!cap) return;
    if (event.key === 'Enter' && !wheel.contains(event.target)) return;
    press(cap);
    // Escape 由原生 dialog 的 cancel 处理，保留其焦点恢复逻辑。
    if (event.key === 'Escape') { event.stopPropagation(); return; }
    event.preventDefault();
    command(event.key);
  });
  dialog.addEventListener('keyup', event => {
    const cap = keycaps.find(button => button.dataset.key === event.key);
    if (cap?.classList.contains('pressed')) lift(cap);
  });
  function resetKeys() {
    for (const timer of releases.values()) clearTimeout(timer);
    releases.clear();
    keycaps.forEach(button => button.classList.remove('pressed'));
  }
  dialog.addEventListener('close', resetKeys);
  window.addEventListener('blur', resetKeys);

  let lastWheel = -Infinity;
  dialog.addEventListener('wheel', event => {
    if (event.ctrlKey || Math.abs(event.deltaY) < 5 || performance.now() - lastWheel < 165) return;
    lastWheel = performance.now();
    select(active + Math.sign(event.deltaY), true);
  }, {passive:true});

  return initial => {
    items.forEach((item, index) => {
      if (actions[index].href) item.href = actions[index].href;
    });
    dragged = false;
    drag = null;
    select(initial);
    dialog.showModal();
    items[active].focus({preventScroll:true});
    waves.start();
    signal();
  };


  // 只刷新上下两条窄弧。声纹由时间合成，不读取音频或请求设备权限。
  function createWaves() {
    const contexts = [...wheel.querySelectorAll('canvas')].map(canvas => canvas.getContext('2d'));
    if (contexts.some(ctx => !ctx)) return { start() {}, pulse() {} };
    const samples = Array.from({ length: 241 }, (_, i) => {
      const t = i / 240;
      const a = (t - .5) * 78 * radians;
      return { t, x:Math.sin(a), y:Math.cos(a), envelope:Math.sin(t * Math.PI) };
    });
    let accent, frame, last, impulse = -Infinity;

    function draw(ctx, time, kick) {
      ctx.clearRect(0, 0, 600, 260);
      ctx.beginPath();
      for (let i = 0; i < samples.length; i += 9) {
        const { t, x, y } = samples[i];
        const amplitude = Math.sin(t * 14 + time * 2.8) * Math.cos(t * 6 - time * 2);
        const r = 351 + (13 + kick * 8) * amplitude + kick * 12;
        ctx.moveTo(300 + x * 331, 500 - y * 331);
        ctx.lineTo(300 + x * r, 500 - y * r);
      }
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#b7c8d599';
      ctx.stroke();
      for (let layer = 0; layer < 8; layer++) {
        const phase = layer * .58;
        ctx.beginPath();
        for (const { t, x, y, envelope } of samples) {
          const slow = Math.sin(17 * t + time * 2.4 + phase);
          const fast = Math.sin(39 * t - time * 3.7 - phase) * Math.cos(9 * t + time);
          const r = 384 + layer * 6.7 + (slow * 7 + fast * 4.5) * envelope * (1 + kick);
          ctx.lineTo(300 + x * r, 500 - y * r);
        }
        ctx.lineWidth = layer === 3 ? 1.65 : 1;
        ctx.strokeStyle = layer === 3 ? accent : layer === 4 ? '#97d6e5' : '#c6d6e6';
        ctx.globalAlpha = layer === 3 ? .85 : layer === 4 ? .8 : .25 + .16 * Math.sin(phase);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    function tick(now) {
      if (!dialog.open || document.hidden) return;
      if (now - last >= 30) {
        last = now;
        const t = GV_MOTION.reduce ? 0 : now / 1000;
        const kick = GV_MOTION.reduce ? 0 : Math.max(0, 1 - (now - impulse) / 700) ** 2;
        draw(contexts[0], t, kick);
        draw(contexts[1], t + 2.7, kick);
      }
      if (!GV_MOTION.reduce) frame = requestAnimationFrame(tick);
    }
    function stop() { cancelAnimationFrame(frame); }
    function start() {
      stop();
      if (!dialog.open || document.hidden) return;
      accent = getComputedStyle(wheel).getPropertyValue('--accent').trim();
      const scale = Math.min(2.5, wheel.clientWidth * devicePixelRatio / 1000);
      for (const ctx of contexts) {
        ctx.canvas.width = Math.ceil(600 * scale);
        ctx.canvas.height = Math.ceil(260 * scale);
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
      }
      last = -Infinity;
      tick(performance.now());
    }
    const observer = new ResizeObserver(start);
    dialog.addEventListener('close', () => { observer.disconnect(); stop(); });
    document.addEventListener('gv-motion', start);
    document.addEventListener('visibilitychange', start);
    window.addEventListener('pagehide', stop);
    window.addEventListener('pageshow', start);
    return {
      start() { observer.observe(wheel); start(); },
      pulse() { impulse = performance.now(); }
    };
  }
}
