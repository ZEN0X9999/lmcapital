// Réžia úvodnej stránky: úvodná sekvencia a mapovanie scrollu na stav 3D scény.
import { gsap, ScrollTrigger, setActProgress } from '../ui/motion.js';
import { SHAPE, homeLayout } from '../stage/home.js';

/* Stopy kľúčových snímok: každá vlastnosť má vlastný zoznam (y -> hodnota). */
class Track {
  constructor() {
    this.props = new Map();
  }
  key(y, values) {
    for (const [k, v] of Object.entries(values)) {
      if (!this.props.has(k)) this.props.set(k, []);
      this.props.get(k).push({ y, v });
    }
  }
  finalize() {
    for (const arr of this.props.values()) arr.sort((a, b) => a.y - b.y);
  }
  sample(y, out) {
    for (const [k, arr] of this.props) {
      if (y <= arr[0].y) {
        out[k] = arr[0].v;
        continue;
      }
      const last = arr[arr.length - 1];
      if (y >= last.y) {
        out[k] = last.v;
        continue;
      }
      let i = 1;
      while (arr[i].y < y) i++;
      const a = arr[i - 1];
      const b = arr[i];
      const t = (y - a.y) / Math.max(1e-6, b.y - a.y);
      out[k] = a.v + (b.v - a.v) * (t * t * (3 - 2 * t));
    }
  }
}

export function heroState(L) {
  return {
    shape: SHAPE.logo,
    meshReveal: 1,
    meshScale: 1,
    pOpacity: 0,
    pSize: 2.2,
    groupX: L.heroX,
    groupY: L.heroY,
    groupZ: 0,
    groupScale: L.heroScale,
    bright: 1,
    turb: 0.45,
    idle: 0.022,
    mouseR: 0,
    camX: 0,
    camY: 0,
    camZ: 10,
    lookX: 0,
    lookY: 0,
    red: 0,
    spin: 0,
    glow: 1,
    dust: 1,
    flash: 0,
  };
}

/* ---- Krátky úvod: častice sa zložia do zlatého loga ---- */
export function runIntro({ stage, onDone }) {
  const L = homeLayout(stage);
  const s = stage.state;
  const end = heroState(L);
  const start = { ...end, shape: SHAPE.chaos, pOpacity: 1, meshReveal: 0, turb: 1.3 };
  Object.assign(s, start);
  Object.assign(stage.cur, start);

  const tl = gsap.timeline({
    onComplete: () => {
      cleanup();
      onDone();
    },
  });
  tl.to(s, { shape: SHAPE.logo, duration: 1.3, ease: 'power3.inOut' })
    .to(s, { meshReveal: 1, duration: 0.9, ease: 'power2.inOut' }, '-=0.25')
    .to(s, { pOpacity: 0, turb: end.turb, duration: 0.8, ease: 'power2.out' }, '<0.2');

  // scroll alebo kláves počas úvodu -> preskočiť na koniec
  const skip = () => {
    if (tl.progress() < 1) tl.progress(1);
  };
  const opts = { passive: true };
  window.addEventListener('wheel', skip, opts);
  window.addEventListener('touchmove', skip, opts);
  window.addEventListener('keydown', skip);
  function cleanup() {
    window.removeEventListener('wheel', skip, opts);
    window.removeEventListener('touchmove', skip, opts);
    window.removeEventListener('keydown', skip);
  }
  return tl;
}

/* ---- Réžia podľa scrollu ---- */
export function setupDirector({ stage, sound }) {
  const q = (s) => document.querySelector(s);
  const hluk = q('#hluk');
  const pribeh = q('#pribeh');
  const vh = () => window.innerHeight;

  const acts = [
    { el: hluk, steps: [0.4, 0.62], cue: 'whoosh' },
    { el: pribeh, steps: [0.235, 0.455, 0.675, 0.86], cue: 'whoosh', special: { 3: 'boom', 4: 'snap' } },
  ];
  const triggers = acts.map((act) => {
    const captions = Array.from(act.el.querySelectorAll('.act__caption'));
    let current = -1;
    const setStep = (idx, p) => {
      if (idx !== current) {
        captions.forEach((c, i) => c.classList.toggle('is-active', i === idx));
        if (idx >= 0 && current !== -2 && sound) sound.cue((act.special && act.special[idx]) || act.cue);
        current = idx;
      }
      setActProgress(act.el, p, captions.length, Math.max(0, idx));
    };
    return ScrollTrigger.create({
      trigger: act.el,
      start: 'top top',
      end: () => `+=${vh() * (act.el === pribeh ? 4.6 : 2.6)}`,
      pin: true,
      anticipatePin: 1,
      onUpdate: (self) => {
        const p = self.progress;
        let idx = 0;
        while (idx < act.steps.length && p >= act.steps[idx]) idx++;
        setStep(idx, p);
      },
      onLeaveBack: () => setStep(-1, 0),
    });
  });
  const [stHluk, stPribeh] = triggers;
  const measure = (sel) => ScrollTrigger.create({ trigger: sel, start: 'top bottom', end: 'bottom top' });
  const stSluzby = measure('#sluzby');
  const stHodnoty = measure('#hodnoty');

  const director = { enabled: false };
  let track = null;
  const build = () => {
    const L = homeLayout(stage);
    const H = vh();
    const P = (st, p) => st.start + (st.end - st.start) * p;
    const t = new Track();
    const hero = heroState(L);
    const act = { groupX: 0, groupY: L.actY, groupScale: L.actScale, bright: 1, pOpacity: 1, meshReveal: 0, mouseR: 0, camX: 0, camY: 0, camZ: 10, lookY: 0, red: 0, spin: 0, turb: 1.1, idle: 0.022 };
    t.key(0, hero);
    // hero -> hluk: zlatý monogram sa rozpadne na častice
    const hs = stHluk.start;
    const settle = hs - H * 0.06;
    if (L.stacked) {
      // úzke obrazovky: logo je nad textom a počas hero sa posúva spolu s obsahom (stage.liftFn);
      // za hornou hranou sa rozpadne a častice potom zostúpia do kapitoly
      const out = L.liftOut;
      const drop = Math.min(Math.max(out + H * 0.1, hs - H * 0.6), settle - H * 0.2);
      t.key(out, { ...hero });
      t.key(out + H * 0.05, { ...hero, meshReveal: 0 });
      t.key(drop, { ...hero, meshReveal: 0 });
      const top = out * L.wpp;
      stage.liftFn = (y) => {
        if (!director.enabled) return 0;
        if (y <= out) return y * L.wpp;
        if (y <= drop) return top;
        if (y >= settle) return 0;
        const k = (y - drop) / (settle - drop);
        return top * (1 - k * k * (3 - 2 * k));
      };
    } else {
      t.key(hs - H * 0.6, { ...hero });
      stage.liftFn = null;
    }
    t.key(settle, { ...act, shape: SHAPE.logo });
    t.key(P(stHluk, 0.05), { shape: SHAPE.logo, mouseR: 0, idle: 0.022 });
    t.key(P(stHluk, 0.34), { shape: SHAPE.noise, mouseR: 0.35 });
    t.key(P(stHluk, 0.48), { idle: 0.075 });
    t.key(P(stHluk, 0.6), { shape: SHAPE.noise, idle: 0.075 });
    t.key(P(stHluk, 0.9), { shape: SHAPE.curve, idle: 0.022 });
    t.key(P(stHluk, 1), { ...act, shape: SHAPE.curve, mouseR: 0.35 });
    // služby: krivka zostane ako jemné pozadie za kartami
    t.key(stSluzby.start + H * 0.2, { ...act, shape: SHAPE.curve, mouseR: 0.35 });
    t.key(stSluzby.start + H * 0.95, { ...act, shape: SHAPE.curve, bright: 0.42, groupY: -0.9, groupScale: L.actScale * 1.08, mouseR: 0.25 });
    t.key(stSluzby.end - H * 0.2, { ...act, shape: SHAPE.curve, bright: 0.42, groupY: -0.9, groupScale: L.actScale * 1.08, mouseR: 0.25 });
    // príbeh
    const ps = stPribeh.start;
    const sx = L.wide ? 1.15 : 0;
    t.key(ps, { ...act, shape: SHAPE.curve });
    t.key(P(stPribeh, 0.03), { shape: SHAPE.curve, groupX: 0 });
    t.key(P(stPribeh, 0.14), { shape: SHAPE.fifteen, groupX: sx, spin: 0 });
    t.key(P(stPribeh, 0.22), { shape: SHAPE.fifteen, spin: 0 });
    t.key(P(stPribeh, 0.35), { shape: SHAPE.ball, spin: 1 });
    t.key(P(stPribeh, 0.44), { shape: SHAPE.ball, spin: 1, groupX: sx, groupY: L.actY, camX: 0, camY: 0, camZ: 10, lookY: 0 });
    t.key(P(stPribeh, 0.57), { shape: SHAPE.pitch, spin: 0, groupX: 0, groupY: L.wide ? 0.75 : L.actY * 0.6, camX: -1.5, camY: 4.3, camZ: 8.4, lookY: -0.95 });
    t.key(P(stPribeh, 0.67), { shape: SHAPE.pitch, camX: 1.3, red: 0, turb: 1.1, lookY: -0.95 });
    t.key(P(stPribeh, 0.77), { shape: SHAPE.crack, red: 0.75, camX: 0.4, camY: 3.6, camZ: 9, lookY: -1.25, turb: 0.3 });
    t.key(P(stPribeh, 0.85), { shape: SHAPE.crack, red: 0.45, turb: 0.3, groupX: 0, groupY: L.wide ? 0.75 : L.actY * 0.6, lookY: -1.25, camY: 3.6, camZ: 9 });
    t.key(P(stPribeh, 0.87), { turb: 1.1 });
    t.key(P(stPribeh, 0.95), { shape: SHAPE.logo2, red: 0, groupX: sx, groupY: L.actY, camX: 0, camY: 0, camZ: 10, lookY: 0, meshReveal: 0, pOpacity: 1, meshScale: 1.12 });
    t.key(P(stPribeh, 1), { ...act, shape: SHAPE.logo2, groupX: sx, meshReveal: 1, pOpacity: 0.12, meshScale: 1.12 });
    // hodnoty (za svetlou sekciou): veľký jemný monogram ako vodoznak
    t.key(stHodnoty.start, { ...act, shape: SHAPE.logo2, meshReveal: 0, pOpacity: 0.55, bright: 0.38, groupX: 0, groupY: 0, groupScale: L.actScale * 1.9, mouseR: 0.5 });
    t.finalize();
    track = t;
  };
  build();
  ScrollTrigger.addEventListener('refresh', build);
  stage.onResize = () => ScrollTrigger.refresh();

  // scéna kreslí len vtedy, keď je viditeľná niektorá „scénická“ sekcia
  const visible = new Set();
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target)));
    stage.active = visible.size > 0;
  });
  document.querySelectorAll('.stage-section').forEach((el) => io.observe(el));

  gsap.ticker.add(() => {
    if (!director.enabled || !track) return;
    track.sample(window.scrollY, stage.state);
    if (sound) sound.setDepth(Math.min(1, window.scrollY / (document.body.scrollHeight - vh())));
  });
  return director;
}
