// Úvodná sekvencia: 3D graf trhu sa vykreslí, raketa vystrelí, záblesk – a z častíc vznikne zlaté logo.
import { gsap } from '../ui/motion.js';
import { SHAPE, homeLayout } from '../stage/home.js';
import { heroState } from './director.js';

const nf = (n, d = 2) => n.toLocaleString('sk-SK', { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/\s/g, ' ');
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

function hud(market) {
  const root = document.createElement('div');
  root.className = 'mi';
  root.setAttribute('aria-hidden', 'true');
  const change = (market.last / market.first - 1) * 100;
  const ticks = [
    ['DISCIPLÍNA', '▲'],
    ['TRPEZLIVOSŤ', '▲'],
    ['KONZISTENTNOSŤ', '▲'],
    ['DLHODOBÝ CIEĽ', '▲'],
    ['S&P 500 · 5 R.', `▲ +${nf(change, 1)} %`],
    ['LMCAPITAL', '▲'],
  ];
  const tickerRow = ticks.map(([k, v]) => `<span class="mi__tk"><b>${k}</b><i>${v}</i></span>`).join('');
  root.innerHTML = `
    <div class="mi__top">
      <div class="mi__sym"><span class="mi__name">S&amp;P 500</span><span class="mi__meta">Mesačne · ${market.firstLabel} – ${market.lastLabel}</span></div>
      <div class="mi__quote"><span class="mi__price" data-mi-price>${nf(market.first)}</span><span class="mi__chg" data-mi-chg>+0,00&nbsp;%</span></div>
    </div>
    <div class="mi__head" data-mi-head><span data-mi-date>${market.firstLabel}</span></div>
    <div class="mi__tags"></div>
    <div class="mi__years"></div>
    <div class="mi__ticker"><div class="mi__ticker-track">${tickerRow}${tickerRow}${tickerRow}</div></div>
    <div class="mi__flash"></div>`;
  document.body.appendChild(root);
  const skip = document.createElement('button');
  skip.type = 'button';
  skip.className = 'mi__skip';
  skip.innerHTML = 'Preskočiť intro <span aria-hidden="true">›</span>';
  document.body.appendChild(skip);
  return { root, skip };
}

export function runMarketIntro({ stage, market, sound, onReveal, onDone }) {
  const html = document.documentElement;
  const L = homeLayout(stage);
  const s = stage.state;
  const m = market.state;
  const end = heroState(L);
  const aspect = stage.camera.aspect;
  const portrait = aspect < 1;
  const { root, skip } = hud(market);
  const $ = (sel) => root.querySelector(sel);
  const priceEl = $('[data-mi-price]');
  const chgEl = $('[data-mi-chg]');
  const headEl = $('[data-mi-head]');
  const dateEl = $('[data-mi-date]');
  const flashEl = $('.mi__flash');

  // štítky rokov a najväčších pohybov
  const years = [];
  market.candles.forEach((c) => {
    if (c.label.startsWith('01/')) {
      const el = document.createElement('span');
      el.textContent = c.label.slice(3);
      $('.mi__years').appendChild(el);
      years.push({ c, el });
    }
  });
  const tags = [...market.candles]
    .sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct))
    .slice(0, 6)
    .map((c) => {
      const el = document.createElement('span');
      el.className = c.pct >= 0 ? 'is-up' : 'is-down';
      el.textContent = `${c.pct >= 0 ? '+' : '−'}${nf(Math.abs(c.pct), 1)} %`;
      $('.mi__tags').appendChild(el);
      return { c, el };
    });

  html.classList.add('intro-running');
  market.active = true;
  market.group.visible = true;
  stage.cameraOverride = true;
  stage.speed.flash = 26;
  stage.speed.ca = 20;
  // častice a logo sú zatiaľ skryté, logo čaká v pozícii hero
  const hidden = { ...end, pOpacity: 0, meshReveal: 0, shape: SHAPE.point, bloom: 0.95 };
  Object.assign(s, hidden);
  Object.assign(stage.cur, hidden);

  // kamera: základná póza (tween) zmiešaná so sledovaním hlavy
  const cam = {
    x: -10.8, y: 0.45, z: portrait ? 4.6 : 2.6,
    lx: -7.2, ly: 0.7, lz: 0,
    fov: portrait ? 62 : 48,
    follow: 0,
    shake: 0,
  };
  const trackOff = portrait ? { x: -1.3, y: 0.9, z: 4.4, lx: 0.5 } : { x: -2.6, y: 0.62, z: 3.0, lx: 1.3 };
  const crane = portrait
    ? { x: 0, y: 9, z: 37, lx: 0, ly: 2.6, fov: 50 }
    : { x: 1.4, y: 5.4, z: 13.5, lx: 0.3, ly: 1.85, fov: 42 };
  const pos = { x: 0, y: 0, z: 0, lx: 0, ly: 0, lz: 0 };

  const size = () => ({ w: window.innerWidth, h: window.innerHeight });
  const v3 = market.headPos.clone();
  const project = (x, y, z) => {
    v3.set(x, y, z).project(stage.camera);
    const { w, h } = size();
    return { x: (v3.x * 0.5 + 0.5) * w, y: (-v3.y * 0.5 + 0.5) * h, vis: v3.z < 1 };
  };

  const valueAt = (u) => {
    const cs = market.candles;
    let k = 0;
    while (k < cs.length - 1 && cs[k + 1].p <= u) k++;
    const a = cs[k];
    const b = cs[Math.min(cs.length - 1, k + 1)];
    const t = b === a ? 0 : clamp((u - a.p) / (b.p - a.p));
    return { value: lerp(a.value, b.value, t), label: (t < 0.5 ? a : b).label };
  };

  const extra = () => {
    const h = market.headPos;
    const f = cam.follow;
    pos.x = lerp(cam.x, h.x + trackOff.x, f);
    pos.y = lerp(cam.y, h.y + trackOff.y, f);
    pos.z = lerp(cam.z, trackOff.z, f);
    pos.lx = lerp(cam.lx, h.x + trackOff.lx, f);
    pos.ly = lerp(cam.ly, h.y - 0.05, f);
    pos.lz = lerp(cam.lz, 0, f);
    if (stage.cameraOverride) {
      const sh = cam.shake;
      const tt = performance.now() / 1000;
      stage.camera.position.set(pos.x + Math.sin(tt * 47) * sh * 0.05, pos.y + Math.sin(tt * 61 + 1) * sh * 0.05, pos.z);
      stage.lookAt.set(pos.lx, pos.ly, pos.lz);
      stage.camera.lookAt(stage.lookAt);
      if (Math.abs(stage.camera.fov - cam.fov) > 0.01) {
        stage.camera.fov = cam.fov;
        stage.camera.updateProjectionMatrix();
      }
    }
    // HUD
    const u = clamp(m.progress);
    const { value, label } = valueAt(u);
    priceEl.textContent = nf(value);
    const pct = (value / market.first - 1) * 100;
    chgEl.textContent = `${pct >= 0 ? '+' : '−'}${nf(Math.abs(pct))} %`;
    chgEl.classList.toggle('is-down', pct < 0);
    dateEl.textContent = label;
    const hp = project(h.x, h.y, h.z);
    headEl.style.transform = `translate3d(${hp.x.toFixed(1)}px, ${hp.y.toFixed(1)}px, 0)`;
    headEl.style.opacity = m.rocket > 0 ? 0 : clamp(m.glow) * clamp(m.opacity);
    for (const y of years) {
      const p = project(y.c.x, 0.02, 0.75);
      y.el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      y.el.style.opacity = u >= y.c.p - 0.01 ? clamp(m.opacity) : 0;
    }
    for (const t of tags) {
      const top = t.c.pct >= 0 ? t.c.mid + t.c.h / 2 + 0.28 : t.c.mid - t.c.h / 2 - 0.28;
      const p = project(t.c.x, top, 0);
      t.el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
      t.el.style.opacity = u >= t.c.p ? clamp(m.opacity) * (m.rocket > 0.2 ? 0 : 1) : 0;
    }
  };
  stage.extras.push(extra);

  // CSS animácia tlačidla (fadeIn) by prebila inline opacity, preto ju najprv zrušíme
  const hideSkip = () => {
    skip.style.animation = 'none';
    skip.style.pointerEvents = 'none';
    gsap.to(skip, { opacity: 0, duration: 0.35, overwrite: true });
  };
  let revealed = false;
  const reveal = () => {
    if (revealed) return;
    revealed = true;
    onReveal();
  };

  const flash = () => {
    gsap.fromTo(flashEl, { opacity: 0 }, { opacity: 1, duration: 0.09, ease: 'power2.out', onComplete: () => gsap.to(flashEl, { opacity: 0, duration: 0.9, ease: 'power2.out' }) });
    if (sound) sound.cue('boom');
  };

  const release = () => {
    // kamera prejde plynulo z úvodnej pózy do bežnej pózy stránky
    Object.assign(stage.cur, { camX: pos.x, camY: pos.y, camZ: pos.z, lookX: pos.lx, lookY: pos.ly, lookZ: pos.lz, fov: cam.fov });
    Object.assign(s, { camX: 0, camY: 0, camZ: 10, lookX: 0, lookY: 0, lookZ: 0, fov: 35 });
    stage.speed.camX = stage.speed.camY = stage.speed.camZ = stage.speed.lookX = stage.speed.lookY = stage.speed.lookZ = 3.2;
    stage.speed.fov = 3.2;
    stage.cameraOverride = false;
  };

  const tl = gsap.timeline({
    onComplete: () => {
      reveal();
      cleanup();
      onDone();
    },
  });
  tl.to(m, { grid: 1, duration: 1.0, ease: 'power2.out' }, 0)
    .to(m, { glow: 1, duration: 0.35 }, 0.3)
    .to(cam, { x: -9.4, y: 0.62, lx: -6.2, ly: 0.8, duration: 0.8, ease: 'power2.inOut' }, 0)
    .to(cam, { follow: 1, duration: 0.9, ease: 'power2.inOut' }, 0.35)
    .to(m, { progress: 1, duration: 3.6, ease: 'power1.inOut' }, 0.4)
    // kamera sa zdvihne a ukáže celý graf
    .add(() => Object.assign(cam, { x: pos.x, y: pos.y, z: pos.z, lx: pos.lx, ly: pos.ly, lz: pos.lz }), 3.55)
    .to(cam, { follow: 0, duration: 1.25, ease: 'power2.inOut' }, 3.55)
    .to(cam, { x: crane.x, y: crane.y, z: crane.z, lx: crane.lx, ly: crane.ly, fov: crane.fov, duration: 1.4, ease: 'power3.inOut' }, 3.55)
    // raketa
    .to(m, { rocket: 1, duration: 0.7, ease: 'power2.in' }, 4.95)
    .to(cam, { shake: 1, duration: 0.7, ease: 'power2.in' }, 4.95)
    .to(cam, { shake: 0, duration: 0.5, ease: 'power2.out' }, 5.65)
    .to(cam, { ly: crane.ly + 2.2, duration: 0.7, ease: 'power2.in' }, 4.95)
    .add(() => sound && sound.cue('whoosh'), 4.95)
    .add(flash, 5.62)
    .to(s, { flash: 1, ca: 0.02, duration: 0.08 }, 5.62)
    .to(s, { flash: 0, ca: 0, duration: 1.0, ease: 'power2.out' }, 5.72)
    .add(release, 5.7)
    .to(m, { opacity: 0, grid: 0, glow: 0, duration: 0.5, ease: 'power2.out' }, 5.66)
    // častice vybuchnú a zložia zlaté logo
    .set(s, { pOpacity: 1, shape: SHAPE.point, turb: 1.8, bright: 1.6 }, 5.68)
    .add(() => Object.assign(stage.cur, { shape: SHAPE.point, pOpacity: 1 }), 5.68)
    .to(s, { shape: SHAPE.chaos, bright: 1.15, duration: 0.8, ease: 'power3.out' }, 5.7)
    .to(s, { shape: SHAPE.logo, duration: 1.6, ease: 'power3.inOut' }, 6.45)
    .add(reveal, 6.3)
    .to(s, { meshReveal: 1, duration: 1.0, ease: 'power2.inOut' }, 7.65)
    .to(s, { pOpacity: 0, turb: end.turb, bright: 1, bloom: end.bloom ?? 0.55, duration: 0.9, ease: 'power2.out' }, 7.85)
    .to(root, { opacity: 0, duration: 0.6, ease: 'power2.out' }, 5.9)
    // po záblesku už nie je čo preskakovať: tlačidlo zmizne skôr, než sa objaví obsah stránky
    .add(hideSkip, 5.7);

  const skipAll = () => {
    if (tl.progress() >= 1) return;
    tl.progress(1, false);
  };
  // počas úvodu zostáva stránka hore (prehliadač môže pozíciu po obnovení vrátiť aj neskôr)
  const keepTop = () => {
    if (window.scrollY > 0) window.scrollTo(0, 0);
  };
  keepTop();
  window.addEventListener('scroll', keepTop, { passive: true });
  skip.addEventListener('click', skipAll);
  const opts = { passive: true };
  window.addEventListener('wheel', skipAll, opts);
  window.addEventListener('touchmove', skipAll, opts);
  // akýkoľvek kláves (aj Tab) preskočí úvod, aby klávesnica nikdy nezostala „v tme“
  const onKey = (e) => {
    if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) skipAll();
  };
  window.addEventListener('keydown', onKey);

  function cleanup() {
    window.removeEventListener('scroll', keepTop);
    window.removeEventListener('wheel', skipAll, opts);
    window.removeEventListener('touchmove', skipAll, opts);
    window.removeEventListener('keydown', onKey);
    if (stage.cameraOverride) release();
    stage.extras = stage.extras.filter((f) => f !== extra);
    market.active = false;
    market.group.visible = false;
    html.classList.remove('intro-running');
    hideSkip();
    setTimeout(() => skip.remove(), 400);
    setTimeout(() => root.remove(), 700);
    // po úvode sa kamera opäť pohybuje svojou bežnou rýchlosťou
    setTimeout(() => {
      for (const k of ['camX', 'camY', 'camZ', 'lookX', 'lookY', 'lookZ', 'fov']) delete stage.speed[k];
    }, 2500);
  }
  return tl;
}
