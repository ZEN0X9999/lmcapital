// WebGL scéna: renderer, kamera, pozadie, prostredie pre odrazy, prach, bloom a hlavná slučka.
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  Group,
  Matrix3,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  NeutralToneMapping,
  PMREMGenerator,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  Sphere,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  HalfFloatType,
} from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { HASH } from './glsl.js';

// Hodnoty, ktoré riadi režisér (scroll). Slučka ich plynule dobieha.
export const DEFAULT_STATE = {
  shape: 0,
  turb: 1.2,
  idle: 0.028,
  bright: 1,
  pOpacity: 1,
  pSize: 2.2,
  mouseR: 0,
  meshReveal: 0, // 1 = plný zlatý monogram, 0 = rozpadnutý
  meshScale: 1,
  groupX: 0,
  groupY: 0,
  groupZ: 0,
  groupScale: 1,
  rotX: 0,
  rotY: 0,
  rotZ: 0,
  spin: 0, // otáčanie lopty
  camX: 0,
  camY: 0,
  camZ: 10,
  lookX: 0,
  lookY: 0,
  lookZ: 0,
  dust: 1,
  bloom: 0.55,
  glow: 1, // žiara v pozadí
  flash: 0, // krátky záblesk
  red: 0, // červený nádych (zranenie)
  parallax: 1,
  fov: 35,
  ca: 0, // chromatická aberácia (záblesk)
  pSwing: 0, // kývanie častíc okolo osi y (amplitúda v radiánoch)
  pTilt: 0, // náklon častíc okolo osi x
};

export class Stage {
  constructor(canvas, { tier = 'high' } = {}) {
    this.canvas = canvas;
    this.tier = tier;
    this.state = { ...DEFAULT_STATE };
    this.cur = { ...DEFAULT_STATE };
    this.speed = {}; // voliteľne vlastná rýchlosť dobiehania pre kľúč
    this.active = true;
    this.mouse = new Vector2();
    this.mouseSmooth = new Vector2();
    this.pointerFine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    this.pointerSeen = 0; // čas posledného pohybu myši
    this.time = 0;
    this.last = 0;
    this.onFrame = null;
    this.frameTimes = [];

    const maxDpr = tier === 'low' ? 1.25 : tier === 'medium' ? 1.5 : 1.75;
    this.dpr = Math.min(window.devicePixelRatio || 1, maxDpr);

    this.renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false });
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;

    this.scene = new Scene();
    this.camera = new PerspectiveCamera(35, 1, 0.1, 120);
    this.camera.position.set(0, 0, 10);
    this.lookAt = new Vector3();

    this.root = new Group(); // obsahuje častice aj monogram
    this.scene.add(this.root);

    this.background = makeBackground();
    this.scene.add(this.background);
    this.dustLayer = makeDust(tier === 'low' ? 700 : 1400);
    this.scene.add(this.dustLayer);

    this.scene.environment = makeEnvironment(this.renderer);

    const rt = new WebGLRenderTarget(1, 1, { type: HalfFloatType, samples: tier === 'low' ? 0 : 4 });
    this.composer = new EffectComposer(this.renderer, rt);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    // poistka proti pretečeniu HDR: extrémne odlesky (Inf) a NaN by bloom rozmazal po celej obrazovke
    this.composer.addPass(new ShaderPass({
      uniforms: { tDiffuse: { value: null } },
      vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        varying vec2 vUv;
        void main() {
          vec4 c = texture2D(tDiffuse, vUv);
          if (any(isnan(c.rgb)) || any(isinf(c.rgb))) c.rgb = vec3(0.0);
          gl_FragColor = vec4(clamp(c.rgb, 0.0, 48.0), 1.0);
        }`,
    }));
    this.bloomPass = new UnrealBloomPass(new Vector2(256, 256), 0.55, 0.38, 0.82);
    this.bloomEnabled = tier !== 'low';
    this.bloomPass.enabled = this.bloomEnabled;
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());
    // finálny prechod: jemná chromatická aberácia pri záblesku
    this.fxPass = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uCA: { value: 0 } },
      vertexShader: /* glsl */ `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform float uCA;
        varying vec2 vUv;
        void main() {
          vec2 c = vUv - 0.5;
          vec2 off = c * uCA * length(c) * 2.0;
          vec4 base = texture2D(tDiffuse, vUv);
          gl_FragColor = vec4(texture2D(tDiffuse, vUv + off).r, base.g, texture2D(tDiffuse, vUv - off).b, 1.0);
        }`,
    });
    this.fxPass.enabled = false;
    this.composer.addPass(this.fxPass);
    this.extras = []; // ďalšie objekty scény (napr. úvodný graf)
    this.cameraOverride = false;
    // posun skupiny podľa scrollu bez vyhladenia (logo v hero sa na mobile posúva spolu s textom)
    this.liftFn = null;
    this.lift = 0;

    this.resize = this.resize.bind(this);
    this.loop = this.loop.bind(this);
    this.lastSize = { w: 0, h: 0 };
    window.addEventListener('resize', this.resize, { passive: true });
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.mouse.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
      this.pointerSeen = performance.now();
    }, { passive: true });
    document.addEventListener('pointerleave', () => (this.pointerSeen = 0));
    this.resize(true);
  }

  add(obj) {
    this.root.add(obj);
  }

  setParticles(field) {
    this.particles = field;
    field.uniforms.uPR.value = this.dpr;
    this.root.add(field.points);
  }

  setMonogram(mesh) {
    this.monogram = mesh;
    this.root.add(mesh);
  }

  /** viditeľná šírka/výška v rovine z = 0 pre aktuálnu kameru */
  view(z = this.cur.camZ) {
    // rozloženie vždy podľa základného objektívu (úvod dočasne mení fov)
    const h = 2 * z * Math.tan((DEFAULT_STATE.fov * Math.PI) / 360);
    return { w: h * this.camera.aspect, h, aspect: this.camera.aspect };
  }

  resize(force = false) {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    // ignoruj malé zmeny výšky (mobilný panel s adresou)
    if (!force && w === this.lastSize.w && Math.abs(h - this.lastSize.h) < 140) return;
    this.lastSize = { w, h };
    this.renderer.setSize(w, h, false);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.background.material.uniforms.uRes.value.set(w * this.dpr, h * this.dpr);
    this.background.material.uniforms.uAspect.value = w / h;
    if (this.onResize) this.onResize(this.view());
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    requestAnimationFrame(this.loop);
  }

  stop() {
    this.running = false;
  }

  loop(now) {
    if (!this.running) return;
    requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    if (!this.active || document.hidden) return;
    this.time += dt;
    this.update(dt);
    this.composer.render(dt);
    this.trackPerf(dt);
    if (this.onFrame) this.onFrame(dt);
  }

  update(dt) {
    const s = this.state;
    const c = this.cur;
    for (const k in s) {
      const sp = this.speed[k] ?? 5;
      c[k] += (s[k] - c[k]) * (1 - Math.exp(-dt * sp));
    }
    const ms = 1 - Math.exp(-dt * 3);
    this.mouseSmooth.x += (this.mouse.x - this.mouseSmooth.x) * ms;
    this.mouseSmooth.y += (this.mouse.y - this.mouseSmooth.y) * ms;
    const mx = this.mouseSmooth.x * c.parallax;
    const my = this.mouseSmooth.y * c.parallax;

    // kamera (úvodná sekvencia ju môže prevziať)
    if (!this.cameraOverride) {
      this.camera.position.set(c.camX + mx * 0.35, c.camY + my * 0.14, c.camZ);
      this.lookAt.set(c.lookX, c.lookY, c.lookZ);
      this.camera.lookAt(this.lookAt);
      if (Math.abs(this.camera.fov - c.fov) > 0.01) {
        this.camera.fov = c.fov;
        this.camera.updateProjectionMatrix();
      }
    }
    for (const fn of this.extras) fn(dt, this.time, this.camera, this.dpr);

    // skupina
    this.lift = this.liftFn ? this.liftFn(window.scrollY) : 0;
    this.root.position.set(c.groupX, c.groupY + this.lift, c.groupZ);
    this.root.scale.setScalar(c.groupScale);

    // častice
    if (this.particles) {
      const u = this.particles.uniforms;
      u.uTime.value = this.time;
      u.uShape.value = c.shape;
      u.uTurb.value = c.turb;
      u.uIdle.value = c.idle;
      u.uBright.value = c.bright * (1 + c.flash * 1.5);
      u.uOpacity.value = c.pOpacity;
      u.uSize.value = c.pSize;
      // odpudzovanie len pri skutočnej myši, ktorá sa nedávno pohla
      const since = (performance.now() - this.pointerSeen) / 1000;
      const live = this.pointerFine && this.pointerSeen ? Math.max(0, 1 - Math.max(0, since - 2.5) / 1.5) : 0;
      this.mouseLive = (this.mouseLive || 0) + (live - (this.mouseLive || 0)) * (1 - Math.exp(-dt * 4));
      u.uMouseR.value = c.mouseR * this.mouseLive;
      u.uFocus.value = c.camZ;
      // lopta: rotácia okolo naklonenej osi
      const a = this.time * 0.45 * c.spin + c.spin * 0.6;
      tmpM4.makeRotationAxis(ballAxis, a);
      u.uSpin.value.setFromMatrix4(tmpM4);
      // myš do lokálnych súradníc skupiny (rovina z = 0)
      const v = this.view(c.camZ);
      u.uMouse.value.set(
        ((this.mouse.x * v.w) / 2 - c.groupX) / c.groupScale,
        ((this.mouse.y * v.h) / 2 - c.groupY - this.lift) / c.groupScale,
        0,
      );
      this.particles.points.rotation.set(c.rotX * 0.25 + c.pTilt, c.rotY * 0.25 + Math.sin(this.time * 0.32) * c.pSwing, 0);
    }

    // monogram
    if (this.monogram) {
      const m = this.monogram;
      const u = m.userData.uniforms;
      u.uDissolve.value = 1 - c.meshReveal;
      u.uTime.value = this.time;
      m.visible = c.meshReveal > 0.002;
      m.scale.setScalar(c.meshScale);
      m.rotation.set(
        // malý náklon: pri veľkom by plochy písmen odrážali najjasnejšiu časť svetla
        c.rotX + -my * 0.08 + Math.sin(this.time * 0.6) * 0.03,
        c.rotY + mx * 0.3 + Math.sin(this.time * 0.35) * 0.08,
        c.rotZ,
      );
      m.position.y = Math.sin(this.time * 0.9) * 0.05;
      this.scene.environmentRotation.y = Math.sin(this.time * 0.16) * 0.45;
    }

    // pozadie a prach
    const bu = this.background.material.uniforms;
    bu.uTime.value = this.time;
    bu.uGlow.value = c.glow;
    bu.uRed.value = c.red;
    bu.uFlash.value = c.flash;
    const du = this.dustLayer.material.uniforms;
    du.uTime.value = this.time;
    du.uOpacity.value = c.dust;
    du.uPR.value = this.dpr;

    if (this.bloomEnabled) this.bloomPass.strength = c.bloom * (1 + c.flash * 1.2);
    const ca = c.ca + c.flash * 0.035;
    this.fxPass.enabled = ca > 0.0005;
    this.fxPass.uniforms.uCA.value = ca;
  }

  trackPerf(dt) {
    if (this.perfDone) return;
    this.frameTimes.push(dt);
    if (this.frameTimes.length < 120) return;
    const avg = this.frameTimes.slice(30).reduce((a, b) => a + b, 0) / 90;
    this.perfDone = true;
    // ak je to pomalé, znížime rozlíšenie a vypneme bloom
    if (avg > 1 / 34) {
      this.dpr = Math.max(1, this.dpr * 0.7);
      this.renderer.setPixelRatio(this.dpr);
      if (this.particles) this.particles.uniforms.uPR.value = this.dpr;
      this.resize(true);
      if (avg > 1 / 26) {
        this.bloomEnabled = false;
        this.bloomPass.enabled = false;
      }
    }
  }

  renderOnce() {
    this.update(0.016);
    this.composer.render(0.016);
  }
}

const ballAxis = new Vector3(0.35, 1, 0.15).normalize();
const tmpM4 = new Matrix4();

/* ---- Pozadie: navy gradient, žiara, bodky z loga, zrno ---- */
function makeBackground() {
  const geo = new BufferGeometry();
  geo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  geo.boundingSphere = new Sphere(new Vector3(), 1e5);
  const material = new ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uRes: { value: new Vector2(1, 1) },
      uAspect: { value: 1 },
      uTime: { value: 0 },
      uGlow: { value: 1 },
      uRed: { value: 0 },
      uFlash: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = position.xy * 0.5 + 0.5;
        gl_Position = vec4(position.xy, 0.9999, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec2 uRes;
      uniform float uAspect;
      uniform float uTime;
      uniform float uGlow;
      uniform float uRed;
      uniform float uFlash;
      varying vec2 vUv;
      ${HASH}
      // Neutral tone mapping odpočíta posun podľa najmenšieho kanála (tmavé tóny: c -> 6.25c²).
      // Inverzia, aby výsledná farba presne sedela na navy z CSS (#151c27).
      vec3 pre(vec3 o) {
        float m = min(o.r, min(o.g, o.b));
        float cm = m < 0.04 ? sqrt(max(m, 0.0) / 6.25) : m + 0.04;
        float off = m < 0.04 ? cm - m : 0.04;
        return o + off;
      }
      void main() {
        vec2 uv = vUv;
        vec2 p = vec2((uv.x - 0.5) * uAspect, uv.y - 0.5);
        vec3 navy = vec3(0.00749, 0.01161, 0.02029);      // #151c27 v lineárnom priestore
        vec3 deep = vec3(0.0041, 0.0067, 0.0124);          // tmavšie okraje
        vec3 col = mix(navy, deep, smoothstep(0.45, 1.35, length(p * vec2(0.85, 1.1))));
        // jemná teplá žiara za scénou
        float g = exp(-dot(p, p) * 2.6);
        col += vec3(0.0065, 0.0045, 0.0022) * g * uGlow;
        // červený nádych (zranenie) a záblesk
        col += vec3(0.016, 0.0012, 0.0006) * uRed * (0.55 + 0.45 * g);
        col += vec3(0.03, 0.022, 0.014) * uFlash * g;
        col = pre(col);
        // zrno
        float n = hash12(gl_FragCoord.xy + fract(uTime * 7.0) * 100.0) - 0.5;
        col += n * 0.012;
        gl_FragColor = vec4(max(col, 0.0), 1.0);
      }`,
  });
  const mesh = new Mesh(geo, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

/* ---- Prach: jemné zlaté zrnká v priestore ---- */
function makeDust(n) {
  const geo = new BufferGeometry();
  const pos = new Float32Array(n * 3);
  const rnd = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 22;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 14;
    pos[i * 3 + 2] = -9 + Math.random() * 13;
    rnd[i] = Math.random();
  }
  geo.setAttribute('position', new BufferAttribute(pos, 3));
  geo.setAttribute('aRnd', new BufferAttribute(rnd, 1));
  geo.boundingSphere = new Sphere(new Vector3(), 100);
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uOpacity: { value: 1 }, uPR: { value: 1 } },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uPR;
      attribute float aRnd;
      varying float vA;
      void main() {
        vec3 p = position;
        p.y = mod(p.y + uTime * (0.05 + aRnd * 0.12) + 7.0, 14.0) - 7.0;
        p.x += sin(uTime * 0.2 + aRnd * 30.0) * 0.25;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float d = -mv.z;
        gl_PointSize = (1.2 + aRnd * 2.2) * uPR * (10.0 / d) * (1.0 + abs(d - 10.0) * 0.08);
        vA = (0.25 + 0.75 * aRnd) * (0.6 + 0.4 * sin(uTime * (0.6 + aRnd) + aRnd * 40.0)) / (1.0 + abs(d - 10.0) * 0.15);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uOpacity;
      varying float vA;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float a = smoothstep(1.0, 0.0, d);
        gl_FragColor = vec4(vec3(1.0, 0.8, 0.5) * a * a * vA * 0.35 * uOpacity, 1.0);
      }`,
  });
  const pts = new Points(geo, material);
  pts.frustumCulled = false;
  return pts;
}

/* ---- Štúdiové prostredie pre odrazy na zlate ---- */
function makeEnvironment(renderer) {
  const env = new Scene();
  const room = new Mesh(
    new SphereGeometry(30, 32, 16),
    new ShaderMaterial({
      side: BackSide,
      vertexShader: /* glsl */ `
        varying vec3 vP;
        void main() { vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vP;
        void main() {
          float y = vP.y * 0.5 + 0.5;
          vec3 c = mix(vec3(0.012, 0.016, 0.026), vec3(0.09, 0.08, 0.07), smoothstep(0.3, 1.0, y));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }),
  );
  env.add(room);
  const box = (w, h, x, y, z, k, hex) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(hex).multiplyScalar(k), side: DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    env.add(m);
  };
  // veľký difúzor za kamerou s vertikálnym prechodom -> plochy písmen dostanú zlatý gradient
  const diff = new Mesh(
    new PlaneGeometry(34, 22, 1, 1),
    new ShaderMaterial({
      side: DoubleSide,
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; void main(){
        float y = vUv.y;
        // plynulý prechod bez „prepalenej“ oblasti: plochy písmen ostanú zlaté pri každom náklone
        vec3 c = mix(vec3(0.04, 0.03, 0.02), vec3(1.6, 1.32, 0.94), smoothstep(0.3, 0.74, y));
        c *= 0.88 + 0.12 * sin(vUv.x * 7.0);
        gl_FragColor = vec4(c, 1.0); }`,
    }),
  );
  diff.position.set(0, 2, 16);
  diff.lookAt(0, 0, 0);
  env.add(diff);
  box(9, 6, -8, 7, 7, 2.6, 0xfff0d8); // hlavný softbox vľavo hore
  box(1.8, 14, 11, 1, -1, 2.4, 0xffe0b0); // kontra pás vpravo
  box(18, 1.2, 0, 11, 2, 1.5, 0xfff1dc); // horný pás
  box(12, 3, 0, -10, 6, 0.35, 0xffcf8a); // teplý odraz zdola
  box(3, 9, -12, 0, -6, 0.7, 0xffe2c0); // teplý zadný
  const pmrem = new PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.03).texture;
  pmrem.dispose();
  env.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) o.material.dispose();
  });
  return tex;
}

export { Group, Matrix3, Color };
