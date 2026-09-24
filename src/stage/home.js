// Zostavenie scény pre úvodnú stránku: 10 tvarov pre príbeh na scrollovanie.
import { Stage } from './stage.js';
import { ParticleField, tintColors } from './particles.js';
import { buildMonogram } from './monogram3d.js';
import * as SH from './shapes.js';
import { buildMarket } from './market.js';

export const SHAPE = {
  point: 0,
  chaos: 1,
  logo: 2,
  noise: 3,
  curve: 4,
  fifteen: 5,
  ball: 6,
  pitch: 7,
  crack: 8,
  logo2: 9,
};

export const COUNT = { high: 36000, medium: 22000, low: 12000 };

export async function createHomeStage(canvas, { tier, base = '', onProgress = () => {} }) {
  const N = COUNT[tier] || COUNT.medium;
  await Promise.all([
    document.fonts.load('600 400px "Cormorant Garamond"'),
    document.fonts.load('300 400px "Manrope"'),
  ]).catch(() => {});
  const svgUrl = `${base}assets/img/brand/monogram.svg`;
  const [svgText, logoMask, data] = await Promise.all([
    fetch(svgUrl).then((r) => r.text()),
    SH.imageMask(svgUrl, tier === 'low' ? 640 : 900),
    fetch(`${base}assets/data/sp500-monthly.json`).then((r) => r.json()),
  ]);
  onProgress(0.6);
  const logo = SH.sampleMask(logoMask, N, { targetHeight: 3, depth: 0.36 });
  const { noise, curve } = SH.noiseAndCurve(N);
  const fifteen = SH.sampleMask(SH.textMask('15', '300 640px "Manrope"'), N, { targetHeight: 2.6, depth: 0.5 });
  const ball = SH.football(N);
  const pitch = SH.pitch(N);
  const shapes = [
    SH.singularity(N),
    SH.chaos(N),
    logo,
    noise,
    curve,
    fifteen,
    ball,
    pitch,
    SH.shatter(pitch),
    SH.transform(logo, { scale: 1.12, bright: 1.1 }),
  ];
  const tints = tintColors([
    [1.2, 1.1, 1.0],
    [1, 1, 1],
    [1, 1, 1],
    [1.25, 0.55, 0.45],
    [1.05, 1.0, 0.95],
    [1, 1, 1],
    [1, 1, 1],
    [0.95, 1.02, 0.9],
    [1.25, 0.62, 0.48],
    [1.05, 1.0, 0.95],
  ]);

  onProgress(0.75);
  const stage = new Stage(canvas, { tier });
  const field = new ParticleField({ count: N, shapes, tints, spinIndex: SHAPE.ball });
  stage.setParticles(field);
  stage.setMonogram(buildMonogram(svgText, { height: 3 }));

  // 3D graf pre úvod: posledných 60 mesačných sviečok S&P 500
  const vals = data.values;
  const V = vals.slice(-61);
  const [y0, m0] = data.start.split('-').map(Number);
  const startIdx = vals.length - 61 + (m0 - 1);
  const labels = [];
  for (let i = 1; i <= 60; i++) {
    const k = startIdx + i;
    labels.push(`${String((k % 12) + 1).padStart(2, '0')}/${y0 + Math.floor(k / 12)}`);
  }
  const market = buildMarket(V, labels);
  market.active = false;
  stage.scene.add(market.group);
  stage.market = market;
  stage.extras.push((dt, t, cam, pr) => {
    if (market.active) market.update(dt, t, cam, pr);
  });

  // predkompilovanie shaderov, aby úvod nezasekol
  stage.monogram.visible = true;
  market.group.visible = true;
  stage.renderer.compile(stage.scene, stage.camera);
  stage.renderOnce();
  market.group.visible = false;
  onProgress(0.95);
  return stage;
}

/* Rozloženie: kde je monogram v hero a ako veľké sú tvary v kapitolách */
export function homeLayout(stage) {
  const v = stage.view(10);
  const wide = v.aspect >= 1.05;
  const monoW = 3.72;
  const monoH = 3.0;
  const Hc = stage.lastSize.h || window.innerHeight;
  // nízka obrazovka na šírku (mobil otočený): tvary kapitol menšie, aby neprekryli štítok ani titulok
  const short = wide && Hc < 560;
  const actScale = short ? 0.56 : wide ? Math.min(1, v.w / 11.5) : Math.max(0.42, Math.min(1, v.w / 8.5));
  const actY = short ? 0 : wide ? 0.42 : 0.95;
  // rovnaký zlom ako CSS: nad 1024 px je hero v dvoch stĺpcoch a logo je vpravo
  if (window.innerWidth > 1024) {
    return {
      wide,
      stacked: false,
      heroX: Math.min(v.w * 0.225, 4.1),
      heroY: 0.18,
      heroScale: Math.min(0.84, (v.h * 0.42) / monoH, (v.w * 0.3) / monoW),
      actScale,
      actY,
    };
  }
  // do 1024 px je logo nad textom: umiestni ho do voľného miesta medzi hlavičkou a textom
  const wpp = v.h / Hc; // svetové jednotky na pixel v rovine loga
  const header = document.querySelector('.site-header')?.offsetHeight || 76;
  const content = document.querySelector('.hero__content');
  const textTop = content ? content.getBoundingClientRect().top + window.scrollY : header + Hc * 0.38;
  const space = Math.max(72, textTop - header);
  const hPx = Math.min(space * 0.74, (window.innerWidth * 0.62 * monoH) / monoW);
  const centerY = header + space / 2;
  return {
    wide,
    stacked: true,
    wpp,
    heroX: 0,
    heroY: (Hc / 2 - centerY) * wpp,
    heroScale: (hPx * wpp) / monoH,
    liftOut: centerY + hPx / 2 + 20, // scroll, pri ktorom je logo celé nad obrazovkou
    actScale,
    actY,
  };
}

export function detectTier() {
  const coarse = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;
  const cores = navigator.hardwareConcurrency || 4;
  const mem = navigator.deviceMemory || 4;
  if (coarse) return cores >= 6 && mem >= 4 ? 'medium' : 'low';
  return cores >= 8 ? 'high' : 'medium';
}

export function webglOk() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    return Boolean(gl);
  } catch {
    return false;
  }
}
