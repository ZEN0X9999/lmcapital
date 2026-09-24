// Generátory tvarov pre časticový systém.
// Každý tvar vracia Float32Array(N * 4): x, y, z, jas.

export function rng(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gauss(r) {
  let u = 0;
  let v = 0;
  while (u === 0) u = r();
  while (v === 0) v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function unitVec(r) {
  const x = gauss(r);
  const y = gauss(r);
  const z = gauss(r);
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

/* ---- Bod: všetko v jednom žiariacom zrnku ---- */
export function singularity(N, r = rng(11)) {
  const a = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    const [x, y, z] = unitVec(r);
    const s = 0.06 * Math.cbrt(r());
    a[i * 4] = x * s;
    a[i * 4 + 1] = y * s;
    a[i * 4 + 2] = z * s;
    a[i * 4 + 3] = 1.5;
  }
  return a;
}

/* ---- Chaos: prepletené vlákna energie ---- */
export function chaos(N, r = rng(21)) {
  const a = new Float32Array(N * 4);
  const F = 16;
  const fil = [];
  for (let f = 0; f < F; f++) {
    fil.push({
      fx: [0.6 + r() * 1.6, 0.5 + r() * 1.8, 0.4 + r() * 1.4],
      ph: [r() * 6.28, r() * 6.28, r() * 6.28],
      amp: [2.6 + r() * 2.8, 1.6 + r() * 1.6, 1.2 + r() * 1.8],
      spread: 0.025 + r() * 0.09,
    });
  }
  for (let i = 0; i < N; i++) {
    if (r() < 0.1) {
      const [x, y, z] = unitVec(r);
      const d = 1.5 + r() * 4.5;
      a.set([x * d * 1.3, y * d * 0.8, z * d * 0.8, 0.3 + r() * 0.35], i * 4);
      continue;
    }
    const f = fil[(r() * F) | 0];
    const t = r() * Math.PI * 2;
    const x = Math.sin(t * f.fx[0] + f.ph[0]) * f.amp[0];
    const y = Math.sin(t * f.fx[1] + f.ph[1]) * f.amp[1];
    const z = Math.cos(t * f.fx[2] + f.ph[2]) * f.amp[2];
    a.set([x + gauss(r) * f.spread, y + gauss(r) * f.spread, z + gauss(r) * f.spread, 0.75 + r() * 0.6], i * 4);
  }
  return a;
}

/* ---- Vzorkovanie masky (logo, text) ---- */
export function sampleMask(mask, N, o = {}) {
  const { width, height, alpha } = mask;
  const targetHeight = o.targetHeight ?? 3;
  const depth = o.depth ?? 0.4;
  const edgeShare = o.edgeShare ?? 0.4;
  const edgeBright = o.edgeBright ?? 1.25;
  const fillBright = o.fillBright ?? 0.7;
  const r = o.rand ?? rng(3);
  const inside = [];
  const edges = [];
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      if (alpha[i] < 128) continue;
      inside.push(i);
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (alpha[i - 1] < 128 || alpha[i + 1] < 128 || alpha[i - width] < 128 || alpha[i + width] < 128) edges.push(i);
    }
  }
  const s = targetHeight / (maxY - minY + 1);
  const cx = (minX + maxX + 1) / 2;
  const cy = (minY + maxY + 1) / 2;
  const a = new Float32Array(N * 4);
  for (let k = 0; k < N; k++) {
    const isEdge = r() < edgeShare && edges.length > 0;
    const list = isEdge ? edges : inside;
    const idx = list[(r() * list.length) | 0];
    const px = (idx % width) + r();
    const py = ((idx / width) | 0) + r();
    a[k * 4] = (px - cx) * s;
    a[k * 4 + 1] = -(py - cy) * s;
    a[k * 4 + 2] = (r() - 0.5) * depth;
    a[k * 4 + 3] = isEdge ? edgeBright : fillBright * (0.75 + r() * 0.5);
  }
  return a;
}

export async function imageMask(url, width = 900) {
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  await img.decode();
  const ratio = img.naturalHeight / img.naturalWidth || 0.8;
  const w = width;
  const h = Math.round(width * ratio);
  const c = document.createElement('canvas');
  c.width = w + 8;
  c.height = h + 8;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 4, 4, w, h);
  return readAlpha(ctx, c.width, c.height);
}

export function textMask(text, font, w = 1200, h = 760) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2);
  return readAlpha(ctx, w, h);
}

function readAlpha(ctx, w, h) {
  const d = ctx.getImageData(0, 0, w, h).data;
  const alpha = new Uint8ClampedArray(w * h);
  for (let i = 0; i < w * h; i++) alpha[i] = d[i * 4 + 3];
  return { width: w, height: h, alpha };
}

export function transform(src, { scale = 1, x = 0, y = 0, z = 0, bright = 1 } = {}) {
  const a = new Float32Array(src.length);
  for (let i = 0; i < src.length; i += 4) {
    a[i] = src[i] * scale + x;
    a[i + 1] = src[i + 1] * scale + y;
    a[i + 2] = src[i + 2] * scale + z;
    a[i + 3] = src[i + 3] * bright;
  }
  return a;
}

/* ---- Trhový šum a disciplinovaná krivka (rovnaké x -> „zrútenie“ čiar do jednej) ---- */
export function noiseAndCurve(N, o = {}) {
  const r = o.rand ?? rng(7);
  const width = o.width ?? 11;
  const L = 44;
  const M = 560;
  const walks = [];
  for (let k = 0; k < L; k++) {
    const w = new Float32Array(M);
    let y = (r() - 0.5) * 2.6;
    const vol = 0.04 + r() * 0.065;
    const drift = (r() - 0.46) * 0.004;
    for (let j = 0; j < M; j++) {
      y += gauss(r) * vol + drift;
      if (y > 2.05) y = 4.1 - y;
      if (y < -2.05) y = -4.1 - y;
      w[j] = y;
    }
    walks.push({ w, z: (k / (L - 1) - 0.5) * 1.4 });
  }
  const curveY = (u) => -1.4 + 2.8 * (Math.exp(2.35 * u) - 1) / (Math.exp(2.35) - 1);
  const noise = new Float32Array(N * 4);
  const curve = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    const k = i % L;
    const j = (r() * M) | 0;
    const u = j / (M - 1);
    const x = (u - 0.5) * width;
    noise[i * 4] = x;
    noise[i * 4 + 1] = walks[k].w[j] + (r() - 0.5) * 0.012;
    noise[i * 4 + 2] = walks[k].z;
    noise[i * 4 + 3] = 0.8 + r() * 0.45;

    const cy = curveY(u);
    if (r() < 0.52) {
      curve[i * 4] = x;
      curve[i * 4 + 1] = cy + gauss(r) * 0.014;
      curve[i * 4 + 2] = (r() - 0.5) * 0.14;
      curve[i * 4 + 3] = 1.35;
    } else {
      const f = Math.pow(r(), 1.7);
      curve[i * 4] = x;
      curve[i * 4 + 1] = cy - f * (cy + 2.25);
      curve[i * 4 + 2] = (r() - 0.5) * 0.5;
      curve[i * 4 + 3] = 0.5 * (1 - f * 0.9);
    }
  }
  return { noise, curve };
}

/* ---- Futbalová lopta (zrezaný dvadsaťsten so švami) ---- */
export function football(N, R = 1.55, r = rng(31)) {
  const phi = (1 + Math.sqrt(5)) / 2;
  const verts = [];
  for (const s1 of [-1, 1]) {
    for (const s2 of [-1, 1]) {
      verts.push([0, s1, s2 * phi], [s1, s2 * phi, 0], [s2 * phi, 0, s1]);
    }
  }
  const norm = (v) => {
    const l = Math.hypot(v[0], v[1], v[2]);
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  const pent = verts.map(norm);
  const hex = [];
  for (let i = 0; i < 12; i++) {
    for (let j = i + 1; j < 12; j++) {
      for (let k = j + 1; k < 12; k++) {
        const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        if (Math.abs(d(verts[i], verts[j]) - 2) < 0.01 && Math.abs(d(verts[j], verts[k]) - 2) < 0.01 && Math.abs(d(verts[i], verts[k]) - 2) < 0.01) {
          hex.push(norm([verts[i][0] + verts[j][0] + verts[k][0], verts[i][1] + verts[j][1] + verts[k][1], verts[i][2] + verts[j][2] + verts[k][2]]));
        }
      }
    }
  }
  const centers = pent.map((c) => ({ c, bias: 0.0773, pent: true })).concat(hex.map((c) => ({ c, bias: 0, pent: false })));
  const classify = (p) => {
    let e1 = 9;
    let e2 = 9;
    let best = null;
    for (const o of centers) {
      const ang = Math.acos(Math.max(-1, Math.min(1, p[0] * o.c[0] + p[1] * o.c[1] + p[2] * o.c[2]))) + o.bias;
      if (ang < e1) {
        e2 = e1;
        e1 = ang;
        best = o;
      } else if (ang < e2) e2 = ang;
    }
    return { seam: e2 - e1 < 0.03, pent: best.pent };
  };
  const a = new Float32Array(N * 4);
  let i = 0;
  const want = { seam: Math.round(N * 0.42), hex: Math.round(N * 0.46) };
  let seamN = 0;
  let hexN = 0;
  let guard = 0;
  while (i < N && guard < N * 60) {
    guard++;
    const p = unitVec(r);
    const c = classify(p);
    let bright;
    if (c.seam) {
      if (seamN >= want.seam) continue;
      seamN++;
      bright = 1.35;
    } else if (!c.pent) {
      if (hexN >= want.hex) continue;
      hexN++;
      bright = 0.5 + r() * 0.2;
    } else {
      if (i - seamN - hexN >= N - want.seam - want.hex) continue;
      bright = 0.09;
    }
    const rr = R * (c.seam ? 1.004 : 1);
    a.set([p[0] * rr, p[1] * rr, p[2] * rr, bright], i * 4);
    i++;
  }
  for (; i < N; i++) {
    const p = unitVec(r);
    a.set([p[0] * R, p[1] * R, p[2] * R, 0.4], i * 4);
  }
  return a;
}

/* ---- Futbalové ihrisko (rozmery 105 × 68 m) s bránami ---- */
export function pitch(N, o = {}) {
  const r = o.rand ?? rng(41);
  const S = (o.width ?? 8.6) / 105;
  const Y = o.y ?? -1.05;
  const prims = [];
  const seg = (x1, z1, x2, z2, y1 = 0, y2 = 0, b = 1.1) => prims.push({ t: 's', x1, z1, x2, z2, y1, y2, b, len: Math.hypot(x2 - x1, z2 - z1, y2 - y1) });
  const arc = (cx, cz, rad, a0, a1, b = 1.1) => prims.push({ t: 'a', cx, cz, rad, a0, a1, b, len: Math.abs(a1 - a0) * rad });
  // obvod a stredová čiara
  seg(-52.5, -34, 52.5, -34); seg(52.5, -34, 52.5, 34); seg(52.5, 34, -52.5, 34); seg(-52.5, 34, -52.5, -34);
  seg(0, -34, 0, 34);
  arc(0, 0, 9.15, 0, Math.PI * 2);
  arc(0, 0, 0.35, 0, Math.PI * 2, 1.4);
  for (const s of [-1, 1]) {
    const gx = 52.5 * s;
    // pokutové územie
    seg(gx, -20.16, gx - 16.5 * s, -20.16); seg(gx - 16.5 * s, -20.16, gx - 16.5 * s, 20.16); seg(gx - 16.5 * s, 20.16, gx, 20.16);
    // bránkové územie
    seg(gx, -9.16, gx - 5.5 * s, -9.16); seg(gx - 5.5 * s, -9.16, gx - 5.5 * s, 9.16); seg(gx - 5.5 * s, 9.16, gx, 9.16);
    // pokutový kop a oblúk
    arc(gx - 11 * s, 0, 0.3, 0, Math.PI * 2, 1.4);
    const half = Math.acos(5.5 / 9.15);
    if (s < 0) arc(-41.5, 0, 9.15, -half, half);
    else arc(41.5, 0, 9.15, Math.PI - half, Math.PI + half);
    // rohové oblúky
    arc(gx, -34, 1, s < 0 ? 0 : Math.PI / 2, s < 0 ? Math.PI / 2 : Math.PI);
    arc(gx, 34, 1, s < 0 ? -Math.PI / 2 : Math.PI, s < 0 ? 0 : Math.PI * 1.5);
    // brány (žrde, brvno) – do výšky
    seg(gx, -3.66, gx, -3.66, 0, 2.44, 1.3); seg(gx, 3.66, gx, 3.66, 0, 2.44, 1.3); seg(gx, -3.66, gx, 3.66, 2.44, 2.44, 1.3);
  }
  const total = prims.reduce((s, p) => s + p.len, 0);
  const cum = [];
  let acc = 0;
  for (const p of prims) cum.push((acc += p.len / total));
  const pick = () => {
    const u = r();
    let lo = 0;
    while (cum[lo] < u) lo++;
    return prims[lo];
  };
  const a = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    const u = r();
    let x;
    let y;
    let z;
    let b;
    if (u < 0.5) {
      const p = pick();
      const t = r();
      if (p.t === 's') {
        x = p.x1 + (p.x2 - p.x1) * t;
        z = p.z1 + (p.z2 - p.z1) * t;
        y = p.y1 + (p.y2 - p.y1) * t;
      } else {
        const ang = p.a0 + (p.a1 - p.a0) * t;
        x = p.cx + Math.cos(ang) * p.rad;
        z = p.cz + Math.sin(ang) * p.rad;
        y = 0;
      }
      x += gauss(r) * 0.06;
      z += gauss(r) * 0.06;
      b = p.b;
    } else if (u < 0.9) {
      // trávnik s pruhmi
      x = (r() - 0.5) * 105;
      z = (r() - 0.5) * 68;
      y = 0;
      const stripe = Math.floor((x + 52.5) / 10.5) % 2;
      b = stripe ? 0.2 : 0.1;
    } else {
      // siete brán
      const s = r() < 0.5 ? -1 : 1;
      const d = r() * 2;
      x = s * (52.5 + d);
      z = (r() - 0.5) * 7.32;
      y = r() * 2.44 * (1 - d / 2.6);
      b = 0.34;
    }
    a[i * 4] = x * S;
    a[i * 4 + 1] = Y + y * S;
    a[i * 4 + 2] = z * S;
    a[i * 4 + 3] = b;
  }
  return a;
}

/* ---- Zranenie: ihrisko praskne v strede a zrúti sa do hĺbky ---- */
export function shatter(src, r = rng(51)) {
  const a = new Float32Array(src.length);
  const crack = (z) => Math.sin(z * 2.3) * 0.35 + Math.sin(z * 6.1 + 1.3) * 0.12;
  for (let i = 0; i < src.length; i += 4) {
    const px = src[i];
    const py = src[i + 1];
    const pz = src[i + 2];
    const side = px > crack(pz) ? 1 : -1;
    const near = Math.exp(-Math.abs(px - crack(pz)) * 1.4);
    const fall = Math.pow(r(), 1.8);
    a[i] = px + side * (0.55 + near * 0.9 + fall * 0.5) + gauss(r) * 0.04;
    a[i + 1] = py - (0.12 + fall * 1.9) * (0.35 + near * 0.9) + gauss(r) * 0.04;
    a[i + 2] = pz + gauss(r) * (0.06 + fall * 0.35);
    a[i + 3] = Math.max(0.45, src[i + 3] * 1.6) * (1.25 - fall * 0.5);
  }
  return a;
}

/* ======================================================================
   Symboly služieb (podstránka Služby)
   ====================================================================== */

function filler(N, parts, r) {
  // parts: [{ share, gen: () => [x, y, z, b] }]
  const a = new Float32Array(N * 4);
  const cum = [];
  let acc = 0;
  const total = parts.reduce((s, p) => s + p.share, 0);
  for (const p of parts) cum.push((acc += p.share / total));
  for (let i = 0; i < N; i++) {
    const u = r();
    let k = 0;
    while (cum[k] < u) k++;
    const v = parts[k].gen();
    a[i * 4] = v[0];
    a[i * 4 + 1] = v[1];
    a[i * 4 + 2] = v[2];
    a[i * 4 + 3] = v[3];
  }
  return a;
}

/* 01 Investičné plány: terč a cesta k cieľu */
export function target(N, r = rng(61)) {
  const rings = [1.55, 1.08, 0.62];
  const bez = (t) => {
    const p0 = [-2.7, -1.9];
    const p1 = [-0.9, -1.8];
    const p2 = [-0.05, -0.05];
    const u = 1 - t;
    return [u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0], u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1]];
  };
  return filler(N, [
    { share: 44, gen: () => {
      const k = (r() * 3) | 0;
      const ang = r() * Math.PI * 2;
      const rad = rings[k] + gauss(r) * 0.018;
      return [Math.cos(ang) * rad, Math.sin(ang) * rad, (1 - k) * 0.28, [0.55, 0.85, 1.15][k]];
    } },
    { share: 8, gen: () => {
      const ang = r() * Math.PI * 2;
      const rad = Math.sqrt(r()) * 0.22;
      return [Math.cos(ang) * rad, Math.sin(ang) * rad, -0.3, 1.6];
    } },
    { share: 6, gen: () => {
      const k = (r() * 4) | 0;
      const t = 1.8 + r() * 0.35;
      const ang = (k * Math.PI) / 2;
      return [Math.cos(ang) * t, Math.sin(ang) * t, 0.28, 0.8];
    } },
    { share: 30, gen: () => {
      let t = r();
      // prerušovaná čiara
      t = Math.floor(t * 26) / 26 + (r() * 0.55) / 26;
      const [x, y] = bez(t);
      return [x + gauss(r) * 0.012, y + gauss(r) * 0.012, 0.5 - t * 0.8, 1.2];
    } },
    { share: 7, gen: () => {
      const t = [0.3, 0.6][(r() * 2) | 0];
      const [x, y] = bez(t);
      const ang = r() * Math.PI * 2;
      const rad = Math.sqrt(r()) * 0.07;
      return [x + Math.cos(ang) * rad, y + Math.sin(ang) * rad, 0.5 - t * 0.8, 1.7];
    } },
    { share: 5, gen: () => {
      const [x, y, z] = unitVec(r);
      const d = 2.2 + r() * 1.4;
      return [x * d, y * d * 0.8, z * 0.6, 0.18];
    } },
  ], r);
}

/* 02 Investičné stratégie: 3D koláčový graf (prstenec so segmentmi rôznej výšky) */
export function donut(N, r = rng(71)) {
  const R0 = 0.95;
  const R1 = 1.7;
  const segs = [
    { a0: 0, a1: 0.4, h: 0.75, b: 1.25 },
    { a0: 0.4, a1: 0.65, h: 0.55, b: 0.95 },
    { a0: 0.65, a1: 0.85, h: 0.4, b: 0.7 },
    { a0: 0.85, a1: 1, h: 0.28, b: 0.5 },
  ];
  const gap = 0.012;
  const pickSeg = () => {
    const u = r();
    return segs.find((s) => u < s.a1) || segs[3];
  };
  const angOf = (s) => (s.a0 + gap + r() * (s.a1 - s.a0 - gap * 2)) * Math.PI * 2;
  const base = -0.45;
  return filler(N, [
    { share: 46, gen: () => {
      const s = pickSeg();
      const ang = angOf(s);
      const rad = Math.sqrt(R0 * R0 + r() * (R1 * R1 - R0 * R0));
      return [Math.cos(ang) * rad, base + s.h, Math.sin(ang) * rad, s.b];
    } },
    { share: 30, gen: () => {
      const s = pickSeg();
      const ang = angOf(s);
      return [Math.cos(ang) * R1, base + r() * s.h, Math.sin(ang) * R1, s.b * 0.55];
    } },
    { share: 14, gen: () => {
      const s = pickSeg();
      const ang = angOf(s);
      return [Math.cos(ang) * R0, base + r() * s.h, Math.sin(ang) * R0, s.b * 0.4];
    } },
    { share: 10, gen: () => {
      // horné hrany segmentov
      const s = pickSeg();
      const ang = angOf(s);
      const rad = r() < 0.5 ? R1 : R0;
      return [Math.cos(ang) * rad, base + s.h, Math.sin(ang) * rad, s.b * 1.35];
    } },
  ], r);
}

/* 03 Správa portfólia: sledovaná krivka s bodmi pravidelného vyhodnotenia */
export function monitor(N, r = rng(81)) {
  const f = (x) => 0.32 * Math.sin(1.25 * x) + 0.14 * Math.sin(3.1 * x + 1) + 0.08 * x;
  const nodes = [-1.45, 0, 1.45];
  return filler(N, [
    { share: 38, gen: () => {
      const x = -2.7 + r() * 5.4;
      return [x, f(x) + gauss(r) * 0.012, 0, 1.3];
    } },
    { share: 20, gen: () => {
      const x = -2.7 + r() * 5.4;
      const k = Math.pow(r(), 1.5);
      const y = f(x) - k * (f(x) + 1.45);
      return [x, y, -0.05, 0.36 * (1 - k * 0.85)];
    } },
    { share: 12, gen: () => {
      const x0 = nodes[(r() * 3) | 0];
      const ang = r() * Math.PI * 2;
      const ring = r() < 0.7;
      const rad = ring ? 0.15 + gauss(r) * 0.006 : Math.sqrt(r()) * 0.05;
      return [x0 + Math.cos(ang) * rad, f(x0) + Math.sin(ang) * rad, 0.02, ring ? 1.1 : 1.8];
    } },
    { share: 10, gen: () => {
      const x0 = nodes[(r() * 3) | 0];
      let t = r();
      t = Math.floor(t * 14) / 14 + (r() * 0.5) / 14;
      const y0 = f(x0) + 0.22;
      return [x0, y0 + t * (1.55 - y0), -0.02, 0.55];
    } },
    { share: 6, gen: () => {
      const x0 = nodes[(r() * 3) | 0];
      // kosoštvorec
      const t = r() * 4;
      const e = Math.floor(t);
      const u = t - e;
      const pts = [[0, 0.14], [0.14, 0], [0, -0.14], [-0.14, 0]];
      const p = pts[e];
      const q = pts[(e + 1) % 4];
      return [x0 + p[0] + (q[0] - p[0]) * u, 1.72 + p[1] + (q[1] - p[1]) * u, 0, 1.5];
    } },
    { share: 14, gen: () => {
      const k = (r() * 4) | 0;
      return [-2.7 + r() * 5.4, -1.2 + k * 0.8, -0.45, 0.14];
    } },
  ], r);
}

/* 04 Wealth management: vrstvy majetku a drahokam nad nimi */
export function layers(N, r = rng(91)) {
  const S = 1.15;
  const ys = [-0.95, -0.28, 0.4];
  const bf = [0.32, 0.5, 0.85];
  const rot = (x, z) => {
    const c = Math.SQRT1_2;
    return [(x - z) * c, (x + z) * c];
  };
  const oct = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1], [0, -1, 0]];
  const octEdges = [[0, 1], [0, 2], [0, 3], [0, 4], [5, 1], [5, 2], [5, 3], [5, 4], [1, 2], [2, 3], [3, 4], [4, 1]];
  return filler(N, [
    { share: 44, gen: () => {
      const k = (r() * 3) | 0;
      const [x, z] = rot((r() * 2 - 1) * S, (r() * 2 - 1) * S);
      return [x, ys[k], z, bf[k] * (0.7 + r() * 0.5)];
    } },
    { share: 30, gen: () => {
      const k = (r() * 3) | 0;
      const e = (r() * 4) | 0;
      const t = r() * 2 - 1;
      const pts = [[t, -1], [1, t], [-t, 1], [-1, -t]][e];
      const [x, z] = rot(pts[0] * S, pts[1] * S);
      return [x, ys[k] + gauss(r) * 0.008, z, 0.75 + k * 0.3];
    } },
    { share: 17, gen: () => {
      const [a, b] = octEdges[(r() * 12) | 0];
      const t = r();
      const p = oct[a];
      const q = oct[b];
      const sc = [0.34, 0.5, 0.34];
      return [(p[0] + (q[0] - p[0]) * t) * sc[0], 1.35 + (p[1] + (q[1] - p[1]) * t) * sc[1], (p[2] + (q[2] - p[2]) * t) * sc[2], 1.5];
    } },
    { share: 9, gen: () => {
      const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]][(r() * 4) | 0];
      const [x, z] = rot(c[0] * S, c[1] * S);
      let t = r();
      t = Math.floor(t * 12) / 12 + (r() * 0.5) / 12;
      return [x, ys[0] + t * (ys[2] - ys[0]), z, 0.4];
    } },
  ], r);
}
