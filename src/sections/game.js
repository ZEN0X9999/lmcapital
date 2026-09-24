// „Test disciplíny“: vykreslenie a ovládanie hry. Logika je v game-engine.js.
import { DisciplineGame, GRACE, START } from './game-engine.js';

const nf = (n, d = 0) => n.toLocaleString('sk-SK', { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/\s/g, ' ');
const eur = (n) => `${nf(Math.round(n))} €`;
const pct = (x) => `${nf(Math.min(100, x * 100), 1)} %`;

const NEWS = {
  10: ['Trhy padajú už niekoľko dní po sebe', 'Akcie strácajú, investori sú nervózni'],
  20: ['Analytici varujú: toto môže byť len začiatok', 'Najhorší týždeň na burzách za posledné roky'],
  30: ['Panika: investori hromadne vyberajú peniaze', 'Médiá hovoria o najhoršej kríze za desaťročie'],
  bottom: ['Trhy sa prudko odrazili od dna', 'Najsilnejší deň na burze za posledné roky'],
  ath: ['Index opäť na historickom maxime', 'Nový rekord: trhy zmazali celý prepad'],
  calm: ['Pokojné obdobie na trhoch', 'Firmy hlásia solídne výsledky', 'Ekonomika rastie podľa očakávaní'],
};
const pick = (list) => list[Math.floor(Math.random() * list.length)];

export function initGame({ sound, reduce }) {
  const root = document.querySelector('.game');
  if (!root) return;
  const screen = root.querySelector('.game__screen');
  const canvas = root.querySelector('.game__canvas');
  const ctx = canvas.getContext('2d');
  const q = (s) => root.querySelector(s);
  const el = {
    year: q('[data-game-year]'),
    you: q('[data-game-you]'),
    hold: q('[data-game-hold]'),
    time: q('[data-game-time]'),
    news: q('[data-game-news]'),
    start: q('[data-game-start]'),
    restart: q('[data-game-restart]'),
    resume: q('[data-game-resume]'),
    overlayStart: q('.game__overlay--start'),
    overlayPause: q('.game__overlay--pause'),
    overlayEnd: q('.game__overlay--end'),
    verdict: q('[data-game-verdict]'),
    resYou: q('[data-game-res-you]'),
    resHold: q('[data-game-res-hold]'),
    resTime: q('[data-game-res-time]'),
    lesson: q('[data-game-lesson]'),
  };
  const coarse = window.matchMedia('(pointer: coarse)').matches;

  let W = 0;
  let H = 0;
  let dpr = 1;
  let game = null;
  let raf = 0;
  let last = 0;
  let pointerId = null;
  let newsTimer = 0;
  let lastBeat = 0;
  let years = [];
  let floats = [];
  let lastYear = 0;
  let calmNews = 0;

  const setState = (state) => {
    root.dataset.state = state;
  };

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    if (game) game.resize(W, H);
    draw(performance.now() / 1000);
  };

  function news(text, bad) {
    el.news.textContent = text;
    el.news.classList.toggle('is-bad', Boolean(bad));
    el.news.classList.add('is-visible');
    clearTimeout(newsTimer);
    newsTimer = setTimeout(() => el.news.classList.remove('is-visible'), 3000);
  }

  function shake() {
    if (reduce) return;
    root.classList.remove('is-shaking');
    void root.offsetWidth;
    root.classList.add('is-shaking');
  }

  function start() {
    if (!W) resize();
    game = new DisciplineGame({ W, H, coarse });
    game.start();
    years = [];
    floats = [];
    lastYear = 0;
    calmNews = 0;
    el.overlayStart.hidden = true;
    el.overlayEnd.hidden = true;
    el.overlayPause.hidden = true;
    el.news.classList.remove('is-visible');
    setState('running');
    updateHud();
    if (window.LM) window.LM.game = game;
    last = 0;
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }

  function pause() {
    if (!game || root.dataset.state !== 'running') return;
    game.pause();
    pointerId = null;
    setState('paused');
    el.overlayPause.hidden = false;
    cancelAnimationFrame(raf);
    draw(performance.now() / 1000);
  }

  function resume() {
    if (!game || root.dataset.state !== 'paused') return;
    game.resume();
    el.overlayPause.hidden = true;
    setState('running');
    last = 0;
    raf = requestAnimationFrame(loop);
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    game.tick(dt);
    handleEvents();
    updateHud();
    draw(now / 1000);
    if (game.phase === 'done') cancelAnimationFrame(raf);
  }

  function handleEvents() {
    const g = game;
    for (const e of g.events) {
      if (e.type === 'go') {
        if (sound) sound.cue('start');
        news('Trh je otvorený. Držte sa ho.');
      } else if (e.type === 'grab') {
        floats.push({ text: 'Na trhu', x: g.orb.x, y: g.orb.y - g.R - 10, t0: g.clock, color: '#efd095' });
        if (sound && g.phase === 'run') sound.cue('buy');
      } else if (e.type === 'drop') {
        floats.push({ text: 'Predané!', x: g.orb.x, y: g.orb.y - g.R - 10, t0: g.clock, color: '#f09a89' });
        if (sound) sound.cue('sell');
        if (navigator.vibrate) navigator.vibrate(30);
      } else if (e.type === 'dd') {
        news(pick(NEWS[e.level]), true);
        if (e.level >= 20) shake();
        if (e.level === 20 && sound) sound.cue('crash');
      } else if (e.type === 'bottom') {
        news(pick(NEWS.bottom));
      } else if (e.type === 'ath') {
        news(pick(NEWS.ath));
      } else if (e.type === 'end') {
        finish(e.result);
      }
    }
    g.events.length = 0;
    // roky na časovej osi
    const y = Math.floor(g.m / 12);
    if (y > lastYear) {
      lastYear = y;
      years.push({ t: g.clock, year: y });
      if (g.kind === 0 && g.dd < 0.03 && g.clock - calmNews > 9 && Math.random() < 0.35) {
        calmNews = g.clock;
        news(pick(NEWS.calm));
      }
    }
    // tlkot srdca počas prepadu
    const now = performance.now();
    if (sound && g.phase === 'run' && g.dd > 0.15 && now - lastBeat > 1100 - g.dd * 900) {
      lastBeat = now;
      sound.cue('heartbeat');
    }
  }

  function updateHud() {
    const g = game;
    el.year.textContent = `${Math.min(20, Math.floor(g.m / 12))} / 20`;
    el.you.textContent = eur(g.you);
    el.hold.textContent = eur(g.hold);
    el.time.textContent = g.m > 0.05 ? pct(g.monthsIn / g.m) : '–';
    root.dataset.grip = g.holding ? 'in' : 'out';
  }

  function finish(r) {
    setState('done');
    pointerId = null;
    const diff = Math.max(0, r.hold - r.you);
    const out = 1 - r.share;
    const luck = 'Tentoraz ste mali šťastie – mimo trhu ste boli práve počas poklesov. Na náhodu sa však dlhodobo spoliehať nedá.';
    const cheap = `Mimo trhu ste strávili ${pct(out)} času. Tentoraz vás to takmer nič nestálo, no najsilnejšie rastové dni často prichádzajú tesne po tých najhorších – kto vtedy nie je na trhu, zmešká ich.`;
    const miss = r.lucky ? luck : diff < 100 ? cheap : null;
    const texts = {
      master: ['Majster disciplíny.', `Na trhu ste vydržali ${pct(r.share)} času – aj počas najhorších prepadov. Presne takto investujeme aj my: podľa plánu, nie podľa emócií.`],
      close: ['Takmer.', miss || `Trh vás ${r.drops}× striasol a stálo vás to ${eur(diff)}. Najsilnejšie rastové dni často prichádzajú tesne po tých najhorších – kto vtedy nie je na trhu, zmešká ich.`],
      shaken: ['Trh vás striasol.', miss || `Mimo trhu ste strávili ${pct(out)} času a prišli ste o ${eur(diff)}. Práve preto je dôležitý plán, ktorý vás prevedie aj panikou.`],
      aside: ['Zostali ste bokom.', `Peniaze mimo trhu nerastú. Disciplinovaný investor má po 20 rokoch o ${eur(diff)} viac.`],
    };
    const [title, lesson] = texts[r.grade];
    root.dataset.grade = r.grade;
    el.verdict.textContent = title;
    el.lesson.textContent = lesson;
    el.resYou.textContent = eur(r.you);
    el.resHold.textContent = eur(r.hold);
    el.resTime.textContent = pct(r.share);
    el.overlayEnd.hidden = false;
    if (sound) sound.cue(r.grade === 'master' ? 'chime' : 'snap');
    el.restart.focus({ preventScroll: true });
  }

  /* ---- kreslenie ---- */
  function draw(time) {
    if (!W) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const g = game;
    const headX = W * 0.7;
    const pxs = W * 0.09; // pixely na sekundu hry
    const clock = g ? g.clock : 0;

    // mriežka
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(214,179,123,0.07)';
    for (let k = 1; k < 6; k++) {
      const y = Math.round((H * k) / 6) + 0.5;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.font = '600 11px Manrope, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(169,177,189,0.6)';
    for (const y of years) {
      const x = headX - (clock - y.t) * pxs;
      if (x < -40) continue;
      ctx.strokeStyle = 'rgba(214,179,123,0.1)';
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + 0.5, 0);
      ctx.lineTo(Math.round(x) + 0.5, H - 22);
      ctx.stroke();
      ctx.fillText(`${y.year}. rok`, x, H - 8);
    }
    if (!g) return;

    // stopa ceny: zlatá = na trhu, sivá = mimo trhu
    const tr = g.trail;
    let i0 = tr.length - 1;
    while (i0 > 0 && headX - (clock - tr[i0 - 1].t) * pxs > -10) i0--;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (let i = i0; i < tr.length - 1; ) {
      const held = tr[i].held;
      ctx.beginPath();
      ctx.moveTo(headX - (clock - tr[i].t) * pxs, tr[i].y);
      let j = i + 1;
      while (j < tr.length) {
        ctx.lineTo(headX - (clock - tr[j].t) * pxs, tr[j].y);
        if (tr[j].held !== held) break;
        j++;
      }
      if (held) {
        ctx.strokeStyle = '#efd095';
        ctx.lineWidth = 2.4;
        ctx.shadowColor = 'rgba(239,208,149,0.6)';
        ctx.shadowBlur = 10;
      } else {
        ctx.strokeStyle = 'rgba(169,177,189,0.55)';
        ctx.lineWidth = 2;
        ctx.shadowBlur = 0;
      }
      ctx.stroke();
      ctx.shadowBlur = 0;
      i = j;
    }

    // červená vinetácia pri prepade
    if (g.dd > 0.12 && g.phase === 'run') {
      const a = Math.min(0.3, (g.dd - 0.12) * 0.9);
      const gr = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
      gr.addColorStop(0, 'rgba(232,111,92,0)');
      gr.addColorStop(1, `rgba(232,111,92,${a})`);
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, W, H);
    }

    // pružina medzi cenou a bodom (otras)
    const o = g.orb;
    ctx.strokeStyle = 'rgba(239,208,149,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(headX, g.baseY);
    ctx.lineTo(o.x, o.y);
    ctx.stroke();

    // zóna úchopu
    const R = g.R;
    if (g.holding) {
      ctx.fillStyle = 'rgba(239,208,149,0.1)';
      ctx.beginPath();
      ctx.arc(o.x, o.y, R, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(239,208,149,0.85)';
      ctx.lineWidth = 2;
      ctx.stroke();
      if (g.slip > 0) {
        ctx.strokeStyle = '#e86f5c';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(o.x, o.y, R, -Math.PI / 2, -Math.PI / 2 + (g.slip / GRACE) * Math.PI * 2);
        ctx.stroke();
      }
    } else if (g.phase === 'run' || g.phase === 'countdown') {
      const pr = R * (1 + 0.06 * Math.sin(time * 5));
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = 'rgba(239,208,149,0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(o.x, o.y, pr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(239,208,149,0.9)';
      ctx.font = '800 11px Manrope, system-ui, sans-serif';
      ctx.fillText('CHYŤTE', o.x, o.y - pr - 10);
    }
    // jadro bodu
    const core = ctx.createRadialGradient(o.x, o.y, 0, o.x, o.y, R * 0.5);
    core.addColorStop(0, '#fff8e6');
    core.addColorStop(0.45, '#efd095');
    core.addColorStop(1, 'rgba(214,179,123,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(o.x, o.y, R * 0.5, 0, Math.PI * 2);
    ctx.fill();

    // plávajúce texty
    ctx.font = '800 13px Manrope, system-ui, sans-serif';
    floats = floats.filter((f) => g.clock - f.t0 < 0.9);
    for (const f of floats) {
      const k = (g.clock - f.t0) / 0.9;
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y - k * 28);
    }
    ctx.globalAlpha = 1;

    // odpočet
    if (g.phase === 'countdown') {
      ctx.fillStyle = 'rgba(248,228,182,0.95)';
      ctx.font = `500 ${Math.round(Math.min(W, H) * 0.2)}px "Cormorant Garamond", serif`;
      ctx.textAlign = 'center';
      ctx.fillText(String(Math.ceil(g.countdown)), W * 0.34, H * 0.5);
      ctx.font = '700 12px Manrope, system-ui, sans-serif';
      ctx.fillStyle = 'rgba(237,233,226,0.8)';
      ctx.fillText(g.holding ? 'Výborne. Nepúšťajte.' : 'Chyťte zlatý bod a držte ho', W * 0.34, H * 0.5 + 34);
    }
  }

  /* ---- ovládanie ---- */
  const local = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  screen.addEventListener('pointerdown', (e) => {
    if (root.dataset.state !== 'running' || pointerId !== null) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest('button, a')) return;
    e.preventDefault();
    pointerId = e.pointerId;
    try {
      screen.setPointerCapture(e.pointerId);
    } catch {}
    const p = local(e);
    game.pointerDown(p.x, p.y);
  });
  screen.addEventListener('pointermove', (e) => {
    if (root.dataset.state !== 'running' || e.pointerId !== pointerId) return;
    const p = local(e);
    game.pointerMove(p.x, p.y);
  });
  const up = (e) => {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    if (root.dataset.state === 'running') game.pointerUp();
  };
  screen.addEventListener('pointerup', up);
  screen.addEventListener('pointercancel', up);
  screen.addEventListener('lostpointercapture', up);
  screen.addEventListener('contextmenu', (e) => {
    if (root.dataset.state === 'running') e.preventDefault();
  });

  el.start.addEventListener('click', start);
  el.restart.addEventListener('click', start);
  el.resume.addEventListener('click', resume);
  // hra sa pozastaví, keď zmizne z obrazovky alebo sa prepne karta
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) pause();
  }, { threshold: 0.35 }).observe(screen);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });
  window.addEventListener('resize', resize);

  el.you.textContent = eur(START);
  el.hold.textContent = eur(START);
  setState('idle');
  resize();
}
