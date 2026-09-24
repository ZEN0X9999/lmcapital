// „Pohľad z diaľky“: skutočná história indexu S&P 500 (1871–2026), ktorú scroll postupne odzoomuje.
import { ScrollTrigger } from '../ui/motion.js';

const nf = (n, d = 0) => n.toLocaleString('sk-SK', { maximumFractionDigits: d, minimumFractionDigits: d }).replace(/\s/g, ' ');
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const ease = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

export async function initZoom({ base = '', reduce, sound }) {
  const section = document.querySelector('#z-dialky');
  if (!section) return;
  const canvas = section.querySelector('.zoom__canvas');
  const ctx = canvas.getContext('2d');
  const bigEl = section.querySelector('[data-zoom-big]');
  const rangeEl = section.querySelector('[data-zoom-range]');
  const captions = Array.from(section.querySelectorAll('.zoom__caption'));

  const data = await fetch(`${base}assets/data/sp500-monthly.json`).then((r) => r.json());
  const V = data.values;
  const n = V.length;
  const [y0, m0] = data.start.split('-').map(Number);
  const idx = (y, m) => (y - y0) * 12 + (m - m0);
  const yearOf = (i) => y0 + Math.floor((i + m0 - 1) / 12);
  const monthOf = (i) => ((i + m0 - 1) % 12) + 1;
  const last = n - 1;

  const peak08 = idx(2007, 10);
  const trough08 = idx(2009, 3);
  const i1990 = idx(1990, 1);
  const x1990 = V[last] / V[i1990];
  const x1871 = V[last] / V[0];
  const dd08 = (V[trough08] / V[peak08] - 1) * 100;

  const steps = [
    { x0: idx(2007, 6), x1: idx(2009, 7), log: 0, red: 1 },
    { x0: idx(2005, 1), x1: idx(2014, 12), log: 0, red: 0.3 },
    { x0: i1990, x1: last, log: 0, red: 0 },
    { x0: 0, x1: last, log: 1, red: 0 },
  ];
  const labels = [
    { range: `${monthOf(peak08)}/${yearOf(peak08)} – ${monthOf(trough08)}/${yearOf(trough08)}`, big: (d) => `−${nf(Math.abs(dd08) * d)} %`, pos: false },
    { range: '2005 – 2014', big: () => '2013', pos: true },
    { range: `1990 – ${yearOf(last)}`, big: () => `×${nf(x1990)}`, pos: true },
    { range: `${y0} – ${yearOf(last)}`, big: () => `×${nf(x1871)}`, pos: true },
  ];
  const events = [
    { i: idx(1929, 9), t: '1929' },
    { i: idx(1973, 1), t: '1973' },
    { i: idx(2000, 8), t: '2000' },
    { i: peak08, t: '2008' },
    { i: idx(2020, 1), t: '2020' },
  ];

  // priebeh pripnutia -> spojitý krok s „podržaniami“
  const stepAt = (p) => {
    const segs = [[0, 0.2, 0, 0], [0.2, 0.34, 0, 1], [0.34, 0.46, 1, 1], [0.46, 0.62, 1, 2], [0.62, 0.72, 2, 2], [0.72, 0.9, 2, 3], [0.9, 1.01, 3, 3]];
    for (const [a, b, s0, s1] of segs) if (p < b) return s0 + (s1 - s0) * ease(clamp((p - a) / (b - a)));
    return 3;
  };

  let W = 0;
  let H = 0;
  let dpr = 1;
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    draw(state.s, state.draw);
  };

  const state = { s: reduce ? 3 : 0, draw: reduce ? 1 : 0, caption: -1, bigStep: -1 };

  function domain(s) {
    const i = Math.min(3, Math.floor(s));
    const j = Math.min(3, i + 1);
    const t = s - i;
    const a = steps[i];
    const b = steps[j];
    const spanA = a.x1 - a.x0;
    const spanB = b.x1 - b.x0;
    const span = Math.exp(lerp(Math.log(spanA), Math.log(spanB), t));
    const center = lerp((a.x0 + a.x1) / 2, (b.x0 + b.x1) / 2, t);
    let x0 = center - span / 2;
    let x1 = center + span / 2;
    if (x0 < 0) {
      x1 -= x0;
      x0 = 0;
    }
    if (x1 > last) {
      x0 -= x1 - last;
      x1 = last;
    }
    return { x0: Math.max(0, x0), x1, log: lerp(a.log, b.log, t), red: lerp(a.red, b.red, t) };
  }

  function niceStep(range, count) {
    const raw = range / count;
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / mag;
    return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * mag;
  }

  function draw(s, drawP) {
    if (!W) return;
    const d = domain(s);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const gutter = Math.max(20, Math.min(48, W * 0.04));
    const left = Math.max(gutter, (W - 1248) / 2);
    const right = W - left - 58;
    const top = Math.min(130, H * 0.26);
    const bottom = H - 30;
    const i0 = Math.max(0, Math.floor(d.x0));
    const i1 = Math.min(last, Math.ceil(d.x1));
    let mn = Infinity;
    let mx = -Infinity;
    for (let i = i0; i <= i1; i++) {
      if (V[i] < mn) mn = V[i];
      if (V[i] > mx) mx = V[i];
    }
    const pad = (mx - mn) * 0.08;
    const lmn = Math.log(mn * 0.9);
    const lmx = Math.log(mx * 1.06);
    const linMin = Math.max(0, mn - pad);
    const linMax = mx + pad;
    const X = (i) => left + ((i - d.x0) / (d.x1 - d.x0)) * (right - left);
    const Yn = (v) => lerp((v - linMin) / (linMax - linMin), (Math.log(v) - lmn) / (lmx - lmn), d.log);
    const Y = (v) => bottom - Yn(v) * (bottom - top);

    // mriežka + popisy osi y
    ctx.font = '600 11px Manrope, system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    const gridAlpha = (a) => `rgba(214,179,123,${a})`;
    const ticksLin = [];
    const stepLin = niceStep(linMax - linMin, 4);
    for (let v = Math.ceil(linMin / stepLin) * stepLin; v <= linMax; v += stepLin) ticksLin.push(v);
    const ticksLog = [];
    for (let e = -1; e <= 5; e++) for (const m of [1]) {
      const v = m * Math.pow(10, e);
      if (v >= mn * 0.9 && v <= mx * 1.06) ticksLog.push(v);
    }
    const drawTicks = (ticks, alpha) => {
      if (alpha <= 0.01) return;
      for (const v of ticks) {
        if (v <= 0) continue;
        const y = Y(v);
        if (y < top - 4 || y > bottom + 4) continue;
        ctx.strokeStyle = gridAlpha(0.1 * alpha);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(left, Math.round(y) + 0.5);
        ctx.lineTo(right, Math.round(y) + 0.5);
        ctx.stroke();
        ctx.fillStyle = `rgba(169,177,189,${0.8 * alpha})`;
        ctx.fillText(nf(v), right + 12, y);
      }
    };
    drawTicks(ticksLin, 1 - d.log);
    drawTicks(ticksLog, d.log);

    // osi x: roky
    const spanY = (d.x1 - d.x0) / 12;
    const yStep = spanY < 3 ? 1 : spanY < 12 ? 2 : spanY < 30 ? 5 : spanY < 70 ? 10 : 25;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    for (let yr = Math.ceil(yearOf(i0) / yStep) * yStep; yr <= yearOf(i1) + 1; yr += yStep) {
      const i = idx(yr, 1);
      if (i < d.x0 || i > d.x1) continue;
      const x = X(i);
      ctx.fillStyle = 'rgba(169,177,189,0.75)';
      ctx.fillText(String(yr), x, H - 8);
      ctx.strokeStyle = gridAlpha(0.06);
      ctx.beginPath();
      ctx.moveTo(Math.round(x) + 0.5, top);
      ctx.lineTo(Math.round(x) + 0.5, bottom);
      ctx.stroke();
    }

    // pásmo krízy 2008
    const bandA = clamp(1 - s * 1.1);
    if (bandA > 0.01) {
      ctx.fillStyle = `rgba(232,111,92,${0.07 * bandA})`;
      ctx.fillRect(X(peak08), top, X(trough08) - X(peak08), bottom - top);
    }

    // krivka (odhaľovanie zľava doprava v prvom kroku)
    const revealX = left + (right - left) * clamp(drawP);
    const col = (a) => `rgba(${Math.round(lerp(230, 232, d.red))},${Math.round(lerp(196, 111, d.red))},${Math.round(lerp(138, 92, d.red))},${a})`;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, revealX, H);
    ctx.clip();
    const step = Math.max(1, Math.floor((i1 - i0) / (right - left)));
    ctx.beginPath();
    let first = true;
    for (let i = i0; i <= i1; i += step) {
      const x = X(i);
      const y = Y(V[i]);
      if (first) {
        ctx.moveTo(x, y);
        first = false;
      } else ctx.lineTo(x, y);
    }
    const xEnd = X(i1);
    const yEnd = Y(V[i1]);
    ctx.lineTo(xEnd, yEnd);
    // plocha
    ctx.save();
    ctx.lineTo(xEnd, bottom);
    ctx.lineTo(X(i0), bottom);
    ctx.closePath();
    const grad = ctx.createLinearGradient(0, top, 0, bottom);
    grad.addColorStop(0, col(0.22));
    grad.addColorStop(1, col(0));
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
    // čiara so žiarou
    ctx.beginPath();
    first = true;
    for (let i = i0; i <= i1; i += step) {
      const x = X(i);
      const y = Y(V[i]);
      if (first) {
        ctx.moveTo(x, y);
        first = false;
      } else ctx.lineTo(x, y);
    }
    ctx.lineTo(xEnd, yEnd);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.shadowColor = col(0.55);
    ctx.shadowBlur = 14;
    ctx.strokeStyle = col(1);
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.restore();

    // udalosti na celej histórii
    const evA = clamp((s - 2.55) / 0.35);
    if (evA > 0.01) {
      ctx.textAlign = 'center';
      ctx.font = '700 11px Manrope, system-ui, sans-serif';
      for (const ev of events) {
        let pk = ev.i;
        for (let k = ev.i - 6; k <= ev.i + 6; k++) if (k >= 0 && k <= last && V[k] > V[pk]) pk = k;
        const x = X(pk);
        const y = Y(V[pk]);
        if (x < left || x > right) continue;
        ctx.strokeStyle = `rgba(232,111,92,${0.55 * evA})`;
        ctx.beginPath();
        ctx.moveTo(x, y - 10);
        ctx.lineTo(x, y - 34);
        ctx.stroke();
        ctx.fillStyle = `rgba(240,160,140,${evA})`;
        ctx.fillText(ev.t, x, y - 42);
        ctx.fillStyle = `rgba(232,111,92,${evA})`;
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // koncový bod
    if (drawP >= 0.999) {
      ctx.fillStyle = col(1);
      ctx.shadowColor = col(0.9);
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(xEnd, yEnd, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  function setOverlay(s, drawP) {
    const k = s < 0.5 ? 0 : s < 1.5 ? 1 : s < 2.5 ? 2 : 3;
    if (k !== state.caption) {
      captions.forEach((c, i) => c.classList.toggle('is-active', i === k));
      rangeEl.textContent = labels[k].range;
      bigEl.classList.toggle('is-positive', labels[k].pos);
      if (state.caption !== -1 && sound) sound.cue('tick');
      state.caption = k;
    }
    bigEl.textContent = labels[k].big(k === 0 ? clamp(drawP) : 1);
  }

  resize();
  window.addEventListener('resize', () => {
    resize();
  });
  if (document.fonts) document.fonts.ready.then(resize);

  if (reduce) {
    captions.forEach((c) => c.classList.add('is-active'));
    setOverlay(3, 1);
    draw(3, 1);
    return;
  }

  let raf = 0;
  const render = () => {
    raf = 0;
    draw(state.s, state.draw);
    setOverlay(state.s, state.draw);
  };
  ScrollTrigger.create({
    trigger: section,
    start: 'top top',
    end: () => `+=${window.innerHeight * 3.2}`,
    pin: true,
    anticipatePin: 1,
    onUpdate: (self) => {
      const p = self.progress;
      state.s = stepAt(p);
      state.draw = clamp(p / 0.16);
      if (!raf) raf = requestAnimationFrame(render);
    },
  });
  // úvodné prekreslenie aj bez scrollu
  render();
}
