// 首页的车站、列车和仪表是分开的图层。所有坐标使用素材的原始画幅。
(() => {
  'use strict';
  const hero = document.getElementById('hero-section');
  const panel = hero.querySelector('.hero-stage');
  const scenes = [...hero.querySelectorAll('.scene')];
  const buttons = [...hero.querySelectorAll('[data-station]')];
  const orbit = hero.querySelector('.orbit-chart');
  const rail = hero.querySelector('.rail');
  const number = document.getElementById('scene-number');
  const motion = GV_MOTION;
  let selected = 0;
  let visible = true;
  let generation = 0;
  let travel = [];
  let transition = [];

  function drawSky() {
    const ticks = Array.from({ length: 12 }, (_, i) => {
      const a = i * Math.PI / 6;
      return `<text x="${523 + 312 * Math.sin(a)}" y="${328 - 312 * Math.cos(a)}" text-anchor="middle">${String(30 * i).padStart(3, '0')}</text>`;
    }).join('');
    orbit.innerHTML = `
      <defs>
        <linearGradient id="sunlight" x2=".26" y2="1">
          <stop stop-color="var(--accent)"/><stop offset=".6" stop-color="var(--accent)" stop-opacity=".96"/>
          <stop offset="1" stop-color="var(--accent)" stop-opacity=".15"/>
        </linearGradient>
        <pattern id="sun-dots" patternUnits="userSpaceOnUse" width="5" height="5">
          <circle r=".94" cx="2" cy="2" fill="#18191c" opacity=".17"/>
        </pattern>
      </defs>
      <g fill="none" stroke="#667482">
        <circle cx="523" cy="324" r="294" opacity=".58" />
        <circle cx="523" cy="324" r="321" opacity=".42" stroke-dasharray="1 6"/>
        <circle cx="523" cy="324" r="293" pathLength="180" stroke-width="6" stroke-dasharray=".07 .93" opacity=".48" />
        <g class="compass-dots">
          <circle cx="523" cy="324" r="294" opacity=".27" pathLength="360" stroke-dasharray="21 50 9 10" stroke-width="5"/>
          <path d="M523 21l9 9-9 9-9-9Z" fill="var(--accent)" stroke-width="2"/>
          <path d="M523 609l9 9-9 9-9-9Z" fill="var(--paper)" stroke-width="2"/>
        </g>
        <path d="M90 415 1104 116M265 525 1095 281M523 9v660" opacity=".5" stroke-width=".7"/>
        <path d="M145 250h818" stroke-dasharray="3 6" opacity=".42"/>
      </g>
      <g class="altitude">${ticks}</g>
      <g class="sun">
        <circle cx="528" cy="303" r="129" fill="url(#sunlight)"/>
        <circle cx="528" cy="303" r="129" fill="url(#sun-dots)"/>
      </g>
      <g transform="rotate(-16 647 286)" fill="none">
        <ellipse cx="647" cy="286" rx="520" ry="116" stroke="#424c5455"/>
        <ellipse cx="647" cy="286" rx="517" ry="109" stroke="white" stroke-width="6"/>
        <ellipse cx="647" cy="286" rx="509" ry="102" stroke="white" stroke-width="1.8"/>
        <ellipse class="beam" cx="647" cy="286" rx="517" ry="109" stroke="var(--accent)" stroke-width="4.2"
            pathLength="1000" stroke-dasharray="90 21 6 140 25 47 4 185 76 8 3 260 41 94"/>
        <ellipse class="beam near" cx="647" cy="286" rx="535" ry="139" stroke="var(--accent)" stroke-width="5"
            pathLength="1000" stroke-dasharray="22 6 3 324 4 305 11 325"/>
      </g>`;
  }

  // 路基上沿的采样点。远处车厢的长度、间隔和速度都随透视缩小。
  const track = [[-100,802],[0,775],[75,756],[148,745],[205,738],[284,729],
    [354,721],[445,714],[525,707],[625,699],[687,695],[770,688],[873,682],
    [970,676],[1102,669],[1210,663],[1350,656],[1600,647],[2000,637]];
  function pose(distance) {
    const scale = .282 * Math.exp(distance * .00068);
    const x = (scale - .282) / .00068;
    const end = track.findIndex(point => point[0] > x);
    const [x1, y1] = track[Math.max(0, end - 1)];
    const [x2, y2] = track[Math.max(1, end)];
    const slope = (y2 - y1) / (x2 - x1);
    const y = y1 + (x - x1) * slope;
    return `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) rotate(${Math.atan(slope).toFixed(4)}rad) scale(${scale.toFixed(4)})`;
  }

  function buildTrain() {
    const cars = Array.from({length: 4}, (_, index) => {
      const nose = index === 0 || index === 3;
      return `<g class="coach"><g transform="${index === 3 ? 'scale(-1 1)' : ''}">
        <path fill="#252e34" d="M-58 -12H55v7H-58z"/>
        <path fill="url(#metal)" stroke="#26313a" d="M-54 -6V-30Q-53 -35 -46 -36H${nose ? '25Q36 -36 45 -25L53 -15V-6' : '46Q53 -36 54 -30V-6'}Z"/>
        <path fill="#1f2a33" d="M-53 -32H${nose ? '37L49 -19' : '53V-19'}H-53Z"/>
        <path fill="url(#glass)" d="M-50 -30h${nose ? '77' : '100'}v9H-50z"/>
        ${nose ? '<path d="M29 -31h9l10 12H32Z" fill="#47525d"/><path stroke="white" stroke-width="2.5" d="M44 -15h8"/>' : ''}
        <path fill="var(--accent)" d="M-54 -17H${nose ? '51L54 -9' : '54V-9'}H-54Z"/>
        <path d="M-40 -6v-25h11v25M17 -6v-25h11v25M-12 -38h21" fill="none" stroke="#384249" stroke-width="1.5"/>
        <rect x="-43" y="-5.6" width="84" height="5" rx="2" fill="#1e242b"/>
        <path stroke="#141920" stroke-width="3" d="M-52 -32v25"/>
      </g></g>`;
    }).join('');
    rail.innerHTML = `<defs>
      <clipPath id="line-end"><path d="M-90 540H1348L1353 750H1000L0 803H-90Z"/></clipPath>
      <linearGradient id="metal" x2="0" y2="1">
        <stop stop-color="#fff"/><stop offset=".22" stop-color="#d9e0e3"/><stop offset="1" stop-color="#758290"/>
      </linearGradient>
      <pattern id="glass" patternUnits="userSpaceOnUse" width="14" height="12" y="-30">
        <rect width="11" height="9" fill="#455461"/><path d="M1 0H7L2 9H0Z" fill="#77838f" opacity=".6"/>
      </pattern>
    </defs>
    <g clip-path="url(#line-end)">${cars}</g>
    <g fill="var(--accent)" class="beacon"><circle cx="772" cy="657" r="3"/><circle cx="1360" cy="13" r="3"/><circle cx="1358" cy="11" r="7" opacity=".26"/></g>`;
    rail.querySelectorAll('.coach').forEach((car, index) => {
      const at = progress => pose(460 + 1630 * progress - 111 * index);
      car.style.transform = at(.944);
      if (!car.animate) return;
      const keyframes = Array.from({length: 97}, (_, i) => ({transform: at(i / 96)}));
      const animation = car.animate(keyframes, {
        duration: 14300, iterations: Infinity, easing: 'cubic-bezier(.35,.17,.39,1)', direction: 'alternate'
      });
      animation.currentTime = 8900;
      travel.push(animation);
    });
  }


  // 两层雪使用各自的坐标和速度，只移动整组图元。切走或离屏后暂停。
  function snowfield() {
    hero.querySelector('.snow').innerHTML = [0,1].map(layer => {
      const points = Array.from({length:layer ? 37 : 55}, (_,i) => {
        const x = 254 + ((i * 293 + layer * 33) % 690);
        const y = (i * 173 + layer * 68) % 432 - 110;
        const radius = (layer ? .91 : .48) + .18 * (i % 4);
        return `<circle cx="${x}" cy="${y}" r="${radius}" opacity="${.34 + i % 5 * .14}"/>`;
      });
      return `<g class="snow-drift" fill="white">${points.join('')}</g>`;
    }).join('');
  }

  function drawPlot() {
    const data = GAMES.map(game => Math.log1p(game.hours));
    const max = Math.max(...data);
    const path = key => GAMES.map((g, index) => {
      const x = 12 + index * 295 / (GAMES.length - 1);
      const value = key === 'hours' ? data[index] / max : g.rating / 10;
      return `${index ? 'L' : 'M'}${x.toFixed(1)} ${(51 - value * 41).toFixed(1)}`;
    }).join('');
    hero.querySelector('.record-plot svg').innerHTML = `
      <g fill="none" stroke="#19212b">
        <path d="M12 5V52H309" stroke-width="1.2"/>
        <path d="M12 54h295" stroke-dasharray="1 9" stroke-width="4"/>
        <path d="M12 42h295M12 31h295M12 20h295M12 9h295" stroke-dasharray="1 3" opacity=".38"/>
        <path class="trace" d="${path('hours')}" pathLength="1" stroke="#596977" stroke-width="1.2"/>
        <path class="trace" d="${path('rating')}" pathLength="1" stroke="#899398" stroke-width="1"/>
        <g class="probe"><path d="M0 4V52" stroke-width=".85"/><path d="M-4 1H4L0 7Z" fill="var(--accent)"/></g>
      </g>`;
    // 指针经过曲线时显示这一款的原始读数，点击仍进入完整看板。
    const chart = hero.querySelector('.record-plot');
    const tip = document.createElement('span');
    tip.className = 'plot-tip';
    tip.setAttribute('aria-hidden', 'true');
    chart.append(tip);
    let last = -1;
    function inspect(index) {
      if (last === index) return;
      last = index;
      const game = GAMES[index];
      chart.style.setProperty('--probe', (12 + index * 295 / (GAMES.length - 1)) + 'px');
      chart.classList.add('inspecting');
      tip.textContent = `${game.title}    ${game.hours} h  /  ★ ${game.rating.toFixed(1)}`;
    }
    chart.addEventListener('pointermove', event => {
      if (event.pointerType !== 'mouse') return;
      const bounds = chart.getBoundingClientRect();
      const x = (event.clientX - bounds.left) * 320 / bounds.width;
      const pos = Math.min(1, Math.max(0, (x - 12) / 295));
      inspect(Math.round(pos * (GAMES.length - 1)));
    });
    function reset() {
      chart.classList.remove('inspecting');
      last = -1;
    }
    chart.addEventListener('focus', () => { if (chart.matches(':focus-visible')) inspect(data.indexOf(max)); });
    chart.addEventListener('blur', reset);
    chart.addEventListener('pointerleave', reset);
  }

  function syncPlayback() {
    const idle = !visible || document.hidden || document.body.classList.contains('ai-open') || !!document.querySelector('dialog[open]');
    hero.classList.toggle('idle', idle);
    for (const animation of travel) {
      if (motion.reduce) animation.cancel();
      else if (idle || !scenes[0].classList.contains('current')) animation.pause();
      else animation.play();
    }
  }

  async function changeScene(index, direction = Math.sign(index - selected)) {
    selected = (index + scenes.length) % scenes.length;
    const request = ++generation;
    const next = scenes[selected];
    const image = next.querySelector('img') || next;
    if (!image.src) image.src = image.dataset.src;
    try { await image.decode(); }
    catch {
      if (request === generation) selected = scenes.findIndex(item => item.classList.contains('current'));
      return;
    }
    if (request !== generation || next.classList.contains('current')) return;
    transition.forEach(animation => animation?.cancel());
    const previous = hero.querySelector('.scene.current');
    previous.classList.remove('current');
    next.classList.add('current');
    buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(i === selected)));
    hero.dataset.scene = selected;
    hero.style.setProperty('--slide', selected);
    number.textContent = String(selected + 1).padStart(2, '0');
    syncPlayback();
    const forwards = direction > 0;
    const start = forwards ? 'polygon(-12% 0,-1% 0,-13% 100%,-24% 100%)' : 'polygon(113% 0,124% 0,112% 100%,101% 100%)';
    const finish = 'polygon(-1% 0,113% 0,101% 100%,-13% 100%)';
    const sweep = forwards ? [0,2500] : [2500,0];
    const timing = { duration: 670, easing: 'cubic-bezier(.65,.05,.12,1)' };
    transition = [
      motion.play(previous, [{ visibility: 'visible', opacity: 1 },{ visibility: 'visible', opacity: .45 }], timing),
      motion.play(next, [{ clipPath: start, zIndex: 1 },{ clipPath: finish, zIndex: 1 }], timing),
      motion.play(hero.querySelector('.scene-sweep'), [
        {transform: 'translateX('+sweep[0]+'%) skew(-13deg)',opacity:0},
        {opacity:.86,offset:.34}, {opacity:.6,offset:.7},
        {transform: 'translateX('+sweep[1]+'%) skew(-13deg)',opacity:0}
      ], timing),
      motion.play(number, [{transform:'translateY(9px)',opacity:.2},{transform:'none',opacity:1}])
    ];
  }

  hero.querySelector('.scene-controls').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-step')) changeScene(selected + Number(button.dataset.step), Number(button.dataset.step));
    if (button.hasAttribute('data-station')) changeScene(Number(button.dataset.station));
  });
  hero.addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    const step = event.key === 'ArrowRight' ? 1 : -1;
    changeScene(selected + step, step);
    if (event.target.hasAttribute('data-station')) buttons[selected].focus({preventScroll:true});
  });
  let touch = null;
  panel.addEventListener('touchstart', event => {
    touch = event.touches.length === 1 && !event.target.closest('button,a') ? event.touches[0] : null;
  }, { passive:true });
  panel.addEventListener('touchend', event => {
    if (!touch) return;
    const dx = event.changedTouches[0].clientX - touch.clientX;
    const dy = event.changedTouches[0].clientY - touch.clientY;
    touch = null;
    if (Math.abs(dx) < 44 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const step = dx < 0 ? 1 : -1;
    changeScene(selected + step, step);
  }, { passive:true });

  // 只有星轨响应指针，实景与轨道始终共用同一个坐标系。
  let frame;
  panel.addEventListener('pointermove', event => {
    if (event.pointerType !== 'mouse' || selected || motion.reduce || !visible || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const rect = panel.getBoundingClientRect();
      const x = (event.clientX / rect.width - .5) * 24;
      const y = ((event.clientY - rect.top) / rect.height - .5) * 18;
      orbit.style.translate = x.toFixed(1) + 'px ' + y.toFixed(1) + 'px';
    });
  });
  panel.addEventListener('pointerleave', () => { cancelAnimationFrame(frame); frame = 0; orbit.style.translate = ''; });
  snowfield();
  drawSky();
  drawPlot();
  buildTrain();
  syncPlayback();
  if ('IntersectionObserver' in window) new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= .01;
    syncPlayback();
  }, { threshold: .01 }).observe(panel);
  document.addEventListener('visibilitychange', syncPlayback);
  document.addEventListener('gv-motion', syncPlayback);
  document.addEventListener('gv-overlay', syncPlayback);
  window.addEventListener('pageshow', syncPlayback);
  window.addEventListener('pagehide', () => travel.forEach(animation => animation.pause()));
})();
