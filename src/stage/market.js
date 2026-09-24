// 3D „obchodný“ úvod: zlaté sviečky zo skutočných mesačných dát S&P 500, neónová cenová krivka,
// holografická plocha pod ňou, mriežka obchodného parketu, iskry a raketa na konci.
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  PlaneGeometry,
  PointLight,
  Points,
  Quaternion,
  ShaderMaterial,
  Sphere,
  TubeGeometry,
  Vector3,
} from 'three';

const X0 = -7.1;
const DX = 0.24;
const BASE = 0.35;
const RANGE = 3.3;

const easeOutBack = (t) => {
  const c1 = 1.9;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

/**
 * @param {number[]} V mesačné hodnoty (n + 1 hodnôt pre n sviečok)
 * @param {string[]} labels mesiac/rok pre každú sviečku
 */
export function buildMarket(V, labels) {
  const n = V.length - 1;
  const group = new Group();
  group.name = 'market';

  const lows = [];
  const highs = [];
  for (let i = 0; i < n; i++) {
    const w = [V[i], V[i + 1], V[Math.min(V.length - 1, i + 2)]];
    lows.push(Math.min(...w));
    highs.push(Math.max(...w));
  }
  const vmin = Math.min(...lows);
  const vmax = Math.max(...highs);
  const Y = (v) => BASE + ((v - vmin) / (vmax - vmin)) * RANGE;
  const xs = Array.from({ length: n }, (_, i) => X0 + i * DX);

  /* ---- mriežka obchodného parketu ---- */
  const gridMat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      uOpacity: { value: 0 },
      uCam: { value: new Vector3() },
      uHead: { value: new Vector3() },
      uPulse: { value: -20 },
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      uniform vec3 uCam;
      uniform vec3 uHead;
      uniform float uPulse;
      uniform float uTime;
      varying vec3 vW;
      float grid(vec2 p, float s, float w) {
        vec2 q = p / s;
        vec2 g = abs(fract(q - 0.5) - 0.5) / (fwidth(q) * w);
        return 1.0 - min(min(g.x, g.y), 1.0);
      }
      void main() {
        float minor = grid(vW.xz, 0.6, 1.0) * 0.28;
        float major = grid(vW.xz, 3.0, 1.4) * 0.75;
        float dist = length(vW.xz - uCam.xz);
        float fade = exp(-dist * 0.055) * smoothstep(60.0, 20.0, dist);
        float pulse = exp(-pow((vW.x - uPulse) * 0.9, 2.0));
        vec3 gold = vec3(0.86, 0.64, 0.36);
        vec3 col = gold * (minor + major) * (0.55 + pulse * 2.2);
        // odraz žiarivej hlavy na podlahe
        float pool = exp(-length(vW.xz - uHead.xz) * 1.3);
        col += vec3(1.0, 0.74, 0.4) * pool * 0.22;
        gl_FragColor = vec4(col * fade * uOpacity, 1.0);
      }`,
  });
  const grid = new Mesh(new PlaneGeometry(140, 140, 1, 1), gridMat);
  grid.rotation.x = -Math.PI / 2;
  grid.position.y = 0;
  grid.frustumCulled = false;
  group.add(grid);

  /* ---- sviečky (telá a knôty) ---- */
  const box = new BoxGeometry(1, 1, 1);
  const upMat = new MeshPhysicalMaterial({
    color: new Color('#f2d9a4'),
    metalness: 1,
    roughness: 0.3,
    clearcoat: 0.5,
    clearcoatRoughness: 0.18,
    emissive: new Color('#4a300c'),
    emissiveIntensity: 1,
    transparent: true,
  });
  const downMat = new MeshPhysicalMaterial({
    color: new Color('#d0785a'),
    metalness: 1,
    roughness: 0.28,
    clearcoat: 0.5,
    emissive: new Color('#3a1208'),
    emissiveIntensity: 1,
    transparent: true,
  });
  const ups = [];
  const downs = [];
  for (let i = 0; i < n; i++) (V[i + 1] >= V[i] ? ups : downs).push(i);
  const upMesh = new InstancedMesh(box, upMat, ups.length);
  const downMesh = new InstancedMesh(box, downMat, downs.length);
  const wickMat = new MeshBasicMaterial({ color: new Color(0.95, 0.74, 0.46), transparent: true });
  const wickMesh = new InstancedMesh(box, wickMat, n);
  [upMesh, downMesh, wickMesh].forEach((m) => {
    m.frustumCulled = false;
    group.add(m);
  });

  const candles = [];
  for (let i = 0; i < n; i++) {
    const o = Y(V[i]);
    const c = Y(V[i + 1]);
    candles.push({
      i,
      x: xs[i],
      mid: (o + c) / 2,
      h: Math.max(0.02, Math.abs(c - o)),
      wMid: (Y(lows[i]) + Y(highs[i])) / 2,
      wH: Math.max(0.03, Y(highs[i]) - Y(lows[i])),
      up: V[i + 1] >= V[i],
      pct: (V[i + 1] / V[i] - 1) * 100,
      label: labels[i],
      value: V[i + 1],
      p: 0,
    });
  }

  /* ---- cenová krivka: neónová trubica ---- */
  const pts = candles.map((c) => new Vector3(c.x, Y(c.value), 0));
  const curve = new CatmullRomCurve3(pts, false, 'centripetal');
  // pozícia každej sviečky pozdĺž krivky (podiel dĺžky)
  const findU = (x) => {
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 28; k++) {
      const mid = (lo + hi) / 2;
      if (curve.getPointAt(mid).x < x) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  candles.forEach((c) => (c.p = findU(c.x)));

  const tubeMat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uProgress: { value: 0 }, uIntensity: { value: 1 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform float uIntensity;
      varying vec2 vUv;
      void main() {
        float d = uProgress - vUv.x;
        if (d < 0.0) discard;
        float hot = exp(-d * 30.0);
        vec3 col = mix(vec3(0.98, 0.72, 0.38), vec3(1.0, 0.96, 0.88), hot) * (0.78 + 5.5 * hot);
        gl_FragColor = vec4(col * uIntensity, 1.0);
      }`,
  });
  const tube = new Mesh(new TubeGeometry(curve, 900, 0.017, 8, false), tubeMat);
  tube.frustumCulled = false;
  group.add(tube);

  /* ---- holografická plocha pod krivkou ---- */
  const M = 480;
  const cPos = new Float32Array((M + 1) * 2 * 3);
  const cU = new Float32Array((M + 1) * 2);
  const cV = new Float32Array((M + 1) * 2);
  const idx = [];
  for (let k = 0; k <= M; k++) {
    const u = k / M;
    const p = curve.getPointAt(u);
    cPos.set([p.x, p.y, p.z, p.x, 0.001, p.z], k * 6);
    cU[k * 2] = u;
    cU[k * 2 + 1] = u;
    cV[k * 2] = 1;
    cV[k * 2 + 1] = 0;
    if (k < M) {
      const a = k * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
  const cGeo = new BufferGeometry();
  cGeo.setAttribute('position', new BufferAttribute(cPos, 3));
  cGeo.setAttribute('aU', new BufferAttribute(cU, 1));
  cGeo.setAttribute('aV', new BufferAttribute(cV, 1));
  cGeo.setIndex(idx);
  const curtainMat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
    uniforms: { uProgress: { value: 0 }, uOpacity: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float aU;
      attribute float aV;
      varying float vU;
      varying float vV;
      varying float vY;
      void main() {
        vU = aU; vV = aV; vY = position.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uProgress;
      uniform float uOpacity;
      varying float vU;
      varying float vV;
      varying float vY;
      void main() {
        if (vU > uProgress) discard;
        float lead = smoothstep(0.0, 0.06, uProgress - vU); // mäkký nábeh pri hlave
        float a = pow(vV, 2.0) * 0.13 * uOpacity * lead;
        float scan = 0.7 + 0.3 * step(0.5, fract(vY * 16.0));
        gl_FragColor = vec4(vec3(1.0, 0.75, 0.42) * a * scan, 1.0);
      }`,
  });
  const curtain = new Mesh(cGeo, curtainMat);
  curtain.frustumCulled = false;
  group.add(curtain);

  /* ---- žiariaca hlava + svetlo, ktoré rozžiari zlaté sviečky ---- */
  const glowMat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uSize: { value: 90 }, uPR: { value: 1 }, uAlpha: { value: 0 } },
    vertexShader: /* glsl */ `
      uniform float uSize; uniform float uPR;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * uPR * (4.0 / -mv.z);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float core = exp(-d * d * 18.0);
        float halo = exp(-d * 3.2) * 0.35;
        gl_FragColor = vec4(vec3(1.0, 0.9, 0.72) * (core * 3.0 + halo) * uAlpha, 1.0);
      }`,
  });
  const headGeo = new BufferGeometry();
  headGeo.setAttribute('position', new BufferAttribute(new Float32Array(3), 3));
  headGeo.boundingSphere = new Sphere(new Vector3(), 1e4);
  const head = new Points(headGeo, glowMat);
  head.frustumCulled = false;
  group.add(head);
  const light = new PointLight(0xffd29a, 0, 5.5, 1.4);
  group.add(light);

  /* ---- raketa: zvislý lúč na konci ---- */
  const beamMat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uAlpha: { value: 0 } },
    vertexShader: /* glsl */ `
      varying float vY;
      void main() { vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uAlpha;
      varying float vY;
      void main() { gl_FragColor = vec4(vec3(1.0, 0.85, 0.6) * (0.6 + vY * 2.4) * uAlpha, 1.0); }`,
  });
  const beam = new Mesh(new CylinderGeometry(0.03, 0.012, 1, 10, 1, true), beamMat);
  beam.frustumCulled = false;
  group.add(beam);

  /* ---- iskry ---- */
  const S = 700;
  const sPos = new Float32Array(S * 3);
  const sLife = new Float32Array(S);
  const sVel = new Float32Array(S * 3);
  const sMax = new Float32Array(S);
  const sGeo = new BufferGeometry();
  sGeo.setAttribute('position', new BufferAttribute(sPos, 3));
  sGeo.setAttribute('aLife', new BufferAttribute(sLife, 1));
  sGeo.boundingSphere = new Sphere(new Vector3(), 1e4);
  const sparkMat = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uPR: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute float aLife;
      varying float vL;
      uniform float uPR;
      void main() {
        vL = aLife;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (2.0 + aLife * 5.0) * uPR * (4.0 / -mv.z);
      }`,
    fragmentShader: /* glsl */ `
      varying float vL;
      void main() {
        if (vL <= 0.0) discard;
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.0, d);
        gl_FragColor = vec4(vec3(1.0, 0.78, 0.45) * a * a * vL * 1.8, 1.0);
      }`,
  });
  const sparks = new Points(sGeo, sparkMat);
  sparks.frustumCulled = false;
  group.add(sparks);
  let sNext = 0;
  const emit = (p, count, speed, spread) => {
    for (let k = 0; k < count; k++) {
      const j = sNext;
      sNext = (sNext + 1) % S;
      sPos[j * 3] = p.x;
      sPos[j * 3 + 1] = p.y;
      sPos[j * 3 + 2] = p.z;
      const a = Math.random() * Math.PI * 2;
      const b = (Math.random() - 0.5) * Math.PI;
      const sp = speed * (0.35 + Math.random() * 0.9);
      sVel[j * 3] = Math.cos(a) * Math.cos(b) * sp * spread - speed * 0.35;
      sVel[j * 3 + 1] = Math.abs(Math.sin(b)) * sp + speed * 0.25;
      sVel[j * 3 + 2] = Math.sin(a) * Math.cos(b) * sp * spread;
      sMax[j] = 0.45 + Math.random() * 0.8;
      sLife[j] = 1;
    }
  };

  /* ---- stav ovládaný úvodnou sekvenciou ---- */
  const state = { progress: 0, rocket: 0, opacity: 1, grid: 0, glow: 0, sink: 0, emitRate: 260 };
  const tmpM = new Matrix4();
  const tmpQ = new Quaternion();
  const tmpS = new Vector3();
  const tmpP = new Vector3();
  const headPos = new Vector3();
  const endPos = curve.getPointAt(1).clone();
  let emitAcc = 0;

  function update(dt, time, camera, pr) {
    const u = clamp(state.progress);
    if (state.rocket > 0) {
      headPos.set(endPos.x, endPos.y + state.rocket * 8.5, endPos.z);
    } else {
      headPos.copy(curve.getPointAt(Math.max(0.0001, u)));
    }
    const vis = state.opacity;
    // sviečky
    let ui = 0;
    let di = 0;
    for (const c of candles) {
      const a = clamp((u - c.p + 0.015) / 0.05);
      const s = a > 0 ? easeOutBack(a) : 0;
      const sink = 1 - state.sink;
      const w = Math.min(1, s * 3) * 0.15 + 1e-4;
      tmpS.set(w, c.h * s * sink + 1e-4, w);
      tmpP.set(c.x, c.mid * sink + (1 - sink) * 0.0, 0);
      tmpM.compose(tmpP, tmpQ, tmpS);
      if (c.up) upMesh.setMatrixAt(ui++, tmpM);
      else downMesh.setMatrixAt(di++, tmpM);
      tmpS.set(Math.min(1, s * 3) * 0.022 + 1e-4, c.wH * s * sink + 1e-4, Math.min(1, s * 3) * 0.022 + 1e-4);
      tmpP.set(c.x, c.wMid * sink, 0);
      tmpM.compose(tmpP, tmpQ, tmpS);
      wickMesh.setMatrixAt(c.i, tmpM);
    }
    upMesh.instanceMatrix.needsUpdate = true;
    downMesh.instanceMatrix.needsUpdate = true;
    wickMesh.instanceMatrix.needsUpdate = true;
    upMat.opacity = downMat.opacity = vis;
    wickMat.opacity = vis * 0.85;
    upMesh.visible = downMesh.visible = wickMesh.visible = vis > 0.01;

    tubeMat.uniforms.uProgress.value = u;
    tubeMat.uniforms.uIntensity.value = vis;
    curtainMat.uniforms.uProgress.value = u;
    curtainMat.uniforms.uOpacity.value = vis;
    gridMat.uniforms.uOpacity.value = state.grid;
    gridMat.uniforms.uCam.value.copy(camera.position);
    gridMat.uniforms.uHead.value.copy(headPos);
    gridMat.uniforms.uPulse.value = X0 - 4 + ((time * 9) % 30);
    gridMat.uniforms.uTime.value = time;

    // hlava a svetlo
    head.geometry.attributes.position.setXYZ(0, headPos.x, headPos.y, headPos.z);
    head.geometry.attributes.position.needsUpdate = true;
    glowMat.uniforms.uAlpha.value = state.glow * vis;
    glowMat.uniforms.uPR.value = pr;
    light.position.copy(headPos).add(tmpP.set(0.25, 0.35, 0.9));
    light.intensity = 7 * state.glow * vis;

    // lúč rakety
    beam.visible = state.rocket > 0.001;
    if (beam.visible) {
      const h = state.rocket * 8.5;
      beam.scale.set(1, Math.max(0.001, h), 1);
      beam.position.set(endPos.x, endPos.y + h / 2, endPos.z);
      beamMat.uniforms.uAlpha.value = vis * (1 - Math.max(0, state.rocket - 0.85) / 0.15);
    }

    // iskry
    const rate = state.glow > 0.05 && vis > 0.05 ? state.emitRate * (state.rocket > 0 ? 4 : 1) : 0;
    emitAcc += rate * dt;
    const count = Math.floor(emitAcc);
    emitAcc -= count;
    if (count > 0) emit(headPos, count, state.rocket > 0 ? 3.2 : 1.6, state.rocket > 0 ? 1.4 : 0.9);
    for (let j = 0; j < S; j++) {
      if (sLife[j] <= 0) continue;
      sLife[j] -= dt / sMax[j];
      sVel[j * 3 + 1] -= 3.2 * dt;
      sVel[j * 3] *= 0.985;
      sVel[j * 3 + 2] *= 0.985;
      sPos[j * 3] += sVel[j * 3] * dt;
      sPos[j * 3 + 1] = Math.max(0.01, sPos[j * 3 + 1] + sVel[j * 3 + 1] * dt);
      sPos[j * 3 + 2] += sVel[j * 3 + 2] * dt;
    }
    sGeo.attributes.position.needsUpdate = true;
    sGeo.attributes.aLife.needsUpdate = true;
    sparkMat.uniforms.uPR.value = pr;
    group.visible = vis > 0.001 || state.grid > 0.001;
  }

  return {
    group,
    state,
    update,
    candles,
    headPos,
    endPos,
    Y,
    bounds: { x0: X0, x1: X0 + (n - 1) * DX, top: BASE + RANGE },
    first: V[1],
    last: V[V.length - 1],
    firstLabel: labels[0],
    lastLabel: labels[n - 1],
  };
}
