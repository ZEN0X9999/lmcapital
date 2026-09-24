// Scéna pre podstránku Služby: častice sa pri scrollovaní menia na symboly jednotlivých služieb.
import { Stage } from './stage.js';
import { ParticleField, tintColors } from './particles.js';
import * as SH from './shapes.js';
import { gsap, ScrollTrigger } from '../ui/motion.js';

const COUNT = { high: 30000, medium: 20000, low: 12000 };

export async function createServicesStage(canvas, { tier }) {
  const N = COUNT[tier] || COUNT.medium;
  const url = 'assets/img/brand/monogram.svg';
  const mask = await SH.imageMask(url, tier === 'low' ? 640 : 900);
  const logo = SH.sampleMask(mask, N, { targetHeight: 3, depth: 0.36 });
  const shapes = [logo, SH.target(N), SH.donut(N), SH.monitor(N), SH.layers(N)];
  const tints = tintColors([[1, 1, 1], [1, 1, 1], [1.02, 1, 0.96], [1, 1, 1], [1.02, 1, 0.96]]);
  const stage = new Stage(canvas, { tier });
  const field = new ParticleField({ count: N, shapes, tints });
  stage.setParticles(field);
  stage.renderer.compile(stage.scene, stage.camera);
  stage.renderOnce();
  return stage;
}

// nastavenie kamery pre jednotlivé symboly
const VIEW = [
  { camY: 0, lookY: 0, pTilt: 0, pSwing: 0.28 },
  { camY: 0.4, lookY: 0, pTilt: 0, pSwing: 0.38 },
  { camY: 2.8, lookY: -0.2, pTilt: 0, pSwing: 0.9 },
  { camY: 0.5, lookY: 0.1, pTilt: 0, pSwing: 0.32 },
  { camY: 2.3, lookY: 0.05, pTilt: 0, pSwing: 0.85 },
];

export function setupServicesDirector({ stage, sound }) {
  const items = Array.from(document.querySelectorAll('.svcx__item'));
  let keys = [];
  const build = () => {
    const v = stage.view(10);
    const x = v.w * 0.235;
    const scale = Math.min(1, (v.h * 0.5) / 3.4);
    const H = window.innerHeight;
    const top = (el) => el.getBoundingClientRect().top + window.scrollY;
    const base = { groupX: x, groupY: 0.05, groupScale: scale, bright: 1, pOpacity: 1, turb: 1.15, idle: 0.028, mouseR: 0.3, camX: 0, camZ: 10 };
    keys = [{ y: 0, v: { ...base, shape: 0, ...VIEW[0], groupScale: scale * 0.85, bright: 0.9 } }];
    items.forEach((el, i) => {
      const t = top(el);
      const h = el.offsetHeight;
      keys.push({ y: t - H * 0.8, v: { ...base, shape: i, ...VIEW[i], groupScale: i === 0 ? scale * 0.85 : scale } });
      keys.push({ y: t - H * 0.2, v: { ...base, shape: i + 1, ...VIEW[i + 1] } });
      keys.push({ y: t + h - H * 0.85, v: { ...base, shape: i + 1, ...VIEW[i + 1] } });
    });
  };
  const sample = (y, out) => {
    if (!keys.length) return;
    if (y <= keys[0].y) return Object.assign(out, keys[0].v);
    const last = keys[keys.length - 1];
    if (y >= last.y) return Object.assign(out, last.v);
    let i = 1;
    while (keys[i].y < y) i++;
    const a = keys[i - 1];
    const b = keys[i];
    const t = (y - a.y) / Math.max(1, b.y - a.y);
    const e = t * t * (3 - 2 * t);
    for (const k in b.v) out[k] = a.v[k] + (b.v[k] - a.v[k]) * e;
  };
  build();
  ScrollTrigger.addEventListener('refresh', build);
  stage.onResize = () => ScrollTrigger.refresh();
  const visible = new Set();
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => (e.isIntersecting ? visible.add(e.target) : visible.delete(e.target)));
    stage.active = visible.size > 0;
  });
  document.querySelectorAll('.stage-section').forEach((el) => io.observe(el));
  let lastShape = 0;
  gsap.ticker.add(() => {
    sample(window.scrollY, stage.state);
    const sh = Math.round(stage.state.shape);
    if (sh !== lastShape) {
      lastShape = sh;
      if (sound) sound.cue('whoosh');
    }
  });
  Object.assign(stage.cur, stage.state);
}
