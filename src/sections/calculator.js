// Kalkulačka „Sila času“: modelový rast pravidelného investovania.
import { gsap } from '../ui/motion.js';

const nf = (n) => Math.round(n).toLocaleString('sk-SK').replace(/\s/g, ' ');
const eur = (n) => `${nf(n)} €`;
const yearsLabel = (y) => (y === 1 ? '1 rok' : y < 5 ? `${y} roky` : `${y} rokov`);

export function simulate({ monthly, initial, years, rate }) {
  const i = Math.pow(1 + rate / 100, 1 / 12) - 1; // efektívna ročná sadzba -> mesačná
  const deps = [initial];
  const vals = [initial];
  let v = initial;
  let d = initial;
  for (let m = 1; m <= years * 12; m++) {
    v = v * (1 + i) + monthly;
    d += monthly;
    if (m % 12 === 0) {
      deps.push(d);
      vals.push(v);
    }
  }
  return { deps, vals, total: v, deposits: d, gain: v - d };
}

export function initCalculator({ basics, scrollTo, sound, reduce }) {
  const form = document.getElementById('calc-form');
  if (!form) return;
  const root = form.closest('.calc');
  const canvas = root.querySelector('.calc__chart');
  const ctx = canvas.getContext('2d');
  const out = {
    monthly: document.getElementById('c-monthly-out'),
    initial: document.getElementById('c-initial-out'),
    years: document.getElementById('c-years-out'),
  };
  const totalEl = root.querySelector('[data-calc-total]');
  const depEl = root.querySelector('[data-calc-dep]');
  const gainEl = root.querySelector('[data-calc-gain]');
  const yearsEl = root.querySelector('[data-calc-years]');
  const liveEl = root.querySelector('[data-calc-live]');
  const cta = root.querySelector('[data-calc-cta]');

  const field = (name) => form.querySelector(`[name="${name}"]`);
  const read = () => ({
    monthly: Number(field('monthly').value),
    initial: Number(field('initial').value),
    years: Number(field('years').value),
    rate: Number(form.querySelector('input[name="rate"]:checked').value),
  });

  // animované hodnoty (plynulý prechod grafu aj čísel)
  const shown = { total: 0, deposits: 0, gain: 0, morph: 1 };
  let from = null;
  let to = null;
  let liveTimer = 0;
  let lastTick = 0;

  const paintRange = (input) => {
    const p = ((input.value - input.min) / (input.max - input.min)) * 100;
    input.style.setProperty('--p', `${p}%`);
  };

  const update = (animate = true) => {
    const v = read();
    out.monthly.textContent = eur(v.monthly);
    out.initial.textContent = eur(v.initial);
    out.years.textContent = yearsLabel(v.years);
    yearsEl.textContent = yearsLabel(v.years);
    form.querySelectorAll('.range').forEach(paintRange);
    const r = simulate(v);
    from = to ? { ...to, deps: currentSeries('deps'), vals: currentSeries('vals') } : null;
    to = { ...r, years: v.years };
    if (!from || !animate || reduce) {
      Object.assign(shown, { total: r.total, deposits: r.deposits, gain: r.gain, morph: 1 });
      render();
    } else {
      shown.morph = 0;
      gsap.to(shown, { total: r.total, deposits: r.deposits, gain: r.gain, morph: 1, duration: 0.7, ease: 'power3.out', overwrite: true, onUpdate: render });
    }
    clearTimeout(liveTimer);
    liveTimer = setTimeout(() => {
      liveEl.textContent = `Modelová hodnota o ${yearsLabel(v.years)}: ${eur(r.total)}. Vklady ${eur(r.deposits)}, zhodnotenie ${eur(r.gain)}.`;
    }, 600);
  };

  // aktuálne zobrazená séria (interpolácia počas animácie)
  function currentSeries(key) {
    if (!to) return [];
    const target = to[key];
    if (!from || shown.morph >= 1) return target.slice();
    const src = from[key];
    return target.map((v, i) => {
      const a = src[Math.min(i, src.length - 1)] ?? v;
      return a + (v - a) * shown.morph;
    });
  }

  let W = 0;
  let H = 0;
  let dpr = 1;
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    render();
  };

  function render() {
    totalEl.textContent = eur(shown.total);
    depEl.textContent = eur(shown.deposits);
    gainEl.textContent = eur(shown.gain);
    if (!W || !to) return;
    const deps = currentSeries('deps');
    const vals = currentSeries('vals');
    const nY = to.years;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const l = 2;
    const r = W - 2;
    const t = 16;
    const b = H - 22;
    const max = Math.max(...vals) * 1.08 || 1;
    const X = (i) => l + (i / nY) * (r - l);
    const Y = (v) => b - (v / max) * (b - t);
    // mriežka
    ctx.strokeStyle = 'rgba(214,179,123,0.1)';
    ctx.lineWidth = 1;
    for (let k = 1; k <= 3; k++) {
      const y = Math.round(b - ((b - t) * k) / 3) + 0.5;
      ctx.beginPath();
      ctx.moveTo(l, y);
      ctx.lineTo(r, y);
      ctx.stroke();
    }
    // plocha celkovej hodnoty
    const area = (series, fill) => {
      ctx.beginPath();
      ctx.moveTo(X(0), b);
      series.forEach((v, i) => ctx.lineTo(X(i), Y(v)));
      ctx.lineTo(X(series.length - 1), b);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    };
    const g = ctx.createLinearGradient(0, t, 0, b);
    g.addColorStop(0, 'rgba(239,208,149,0.55)');
    g.addColorStop(1, 'rgba(239,208,149,0.06)');
    area(vals, g);
    area(deps, 'rgba(127,106,75,0.55)');
    // čiara
    ctx.beginPath();
    vals.forEach((v, i) => (i ? ctx.lineTo(X(i), Y(v)) : ctx.moveTo(X(i), Y(v))));
    ctx.strokeStyle = '#efd095';
    ctx.lineWidth = 2;
    ctx.shadowColor = 'rgba(239,208,149,0.7)';
    ctx.shadowBlur = 12;
    ctx.stroke();
    ctx.shadowBlur = 0;
    // koncový bod
    const ex = X(vals.length - 1);
    const ey = Y(vals[vals.length - 1]);
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.arc(ex, ey, 4, 0, Math.PI * 2);
    ctx.fill();
    // popisy rokov
    ctx.fillStyle = 'rgba(169,177,189,0.8)';
    ctx.font = '600 11px Manrope, system-ui, sans-serif';
    ctx.textBaseline = 'alphabetic';
    const stepY = nY <= 10 ? 1 : nY <= 20 ? 5 : 10;
    for (let y = 0; y <= nY; y += stepY) {
      ctx.textAlign = y === 0 ? 'left' : y === nY ? 'right' : 'center';
      ctx.fillText(y === 0 ? 'dnes' : `${y}. rok`, X(y), H - 4);
    }
    if (nY % stepY) {
      ctx.textAlign = 'right';
      ctx.fillText(`${nY}. rok`, X(nY), H - 4);
    }
  }

  form.addEventListener('input', (e) => {
    update(true);
    const now = performance.now();
    if (sound && e.target.type === 'range' && now - lastTick > 45) {
      lastTick = now;
      sound.cue('tick');
    }
  });
  window.addEventListener('resize', resize);

  cta.addEventListener('click', (e) => {
    e.preventDefault();
    const v = read();
    const message = `Dobrý deň, zaujíma ma investičný plán: mesačne ${eur(v.monthly)}, počiatočný vklad ${eur(v.initial)}, horizont ${yearsLabel(v.years)} (modelový scenár ${v.rate} % p. a.). Prosím o nezáväznú konzultáciu.`.replace(/ /g, ' ');
    if (basics.prefill) basics.prefill({ topic: 'Investičný plán na mieru', message });
    const target = document.getElementById('kontakt');
    if (scrollTo) scrollTo(target);
    else target.scrollIntoView();
    basics.toast && basics.toast('Hodnoty sme preniesli do formulára.');
    if (sound) sound.cue('snap');
    setTimeout(() => document.getElementById('f-name')?.focus({ preventScroll: true }), 1700);
  });

  update(false);
  resize();
}
