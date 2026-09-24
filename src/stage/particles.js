// GPU častice, ktoré plynulo prechádzajú medzi tvarmi (morfovanie).
// Všetky tvary sú uložené v jednej float textúre; poloha sa počíta vo vertex shaderi.
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  FloatType,
  Matrix3,
  NearestFilter,
  Points,
  RGBAFormat,
  ShaderMaterial,
  Sphere,
  Vector3,
} from 'three';
import { NOISE } from './glsl.js';

const TEX_W = 256;

export class ParticleField {
  /**
   * @param {object} o
   * @param {number} o.count počet častíc
   * @param {Float32Array[]} o.shapes pole tvarov (count * 4: x, y, z, jas)
   * @param {Color[]} o.tints farebný nádych pre každý tvar
   * @param {number} [o.spinIndex] index tvaru, ktorý sa otáča (lopta)
   */
  constructor({ count, shapes, tints, spinIndex = -1 }) {
    this.count = count;
    this.K = shapes.length;
    const rows = Math.ceil(count / TEX_W);
    this.rows = rows;

    const data = new Float32Array(TEX_W * rows * this.K * 4);
    shapes.forEach((arr, k) => data.set(arr.subarray(0, count * 4), k * TEX_W * rows * 4));
    const tex = new DataTexture(data, TEX_W, rows * this.K, RGBAFormat, FloatType);
    tex.minFilter = NearestFilter;
    tex.magFilter = NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    this.texture = tex;

    const geo = new BufferGeometry();
    const ref = new Float32Array(count * 2);
    const rnd = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      ref[i * 2] = i % TEX_W;
      ref[i * 2 + 1] = Math.floor(i / TEX_W);
      rnd[i * 4] = Math.random();
      rnd[i * 4 + 1] = Math.random();
      rnd[i * 4 + 2] = Math.random();
      rnd[i * 4 + 3] = Math.random();
    }
    geo.setAttribute('position', new BufferAttribute(new Float32Array(count * 3), 3));
    geo.setAttribute('aRef', new BufferAttribute(ref, 2));
    geo.setAttribute('aRand', new BufferAttribute(rnd, 4));
    geo.boundingSphere = new Sphere(new Vector3(), 100);

    this.uniforms = {
      uShapes: { value: tex },
      uRows: { value: rows },
      uShape: { value: 0 },
      uTime: { value: 0 },
      uSize: { value: 2.2 },
      uPR: { value: 1 },
      uTurb: { value: 1.1 },
      uIdle: { value: 0.03 },
      uBright: { value: 1 },
      uOpacity: { value: 1 },
      uSpinIdx: { value: spinIndex },
      uSpin: { value: new Matrix3() },
      uTints: { value: tints },
      uMouse: { value: new Vector3(99, 99, 0) },
      uMouseR: { value: 0 },
      uFocus: { value: 10 },
    };

    this.material = new ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: vertex(this.K),
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: AdditiveBlending,
    });

    this.points = new Points(geo, this.material);
    this.points.frustumCulled = false;
  }

  dispose() {
    this.points.geometry.dispose();
    this.material.dispose();
    this.texture.dispose();
  }
}

const vertex = (K) => /* glsl */ `
#define K ${K}
uniform sampler2D uShapes;
uniform float uRows;
uniform float uShape;
uniform float uTime;
uniform float uSize;
uniform float uPR;
uniform float uTurb;
uniform float uIdle;
uniform float uBright;
uniform float uOpacity;
uniform float uSpinIdx;
uniform mat3 uSpin;
uniform vec3 uTints[K];
uniform vec3 uMouse;
uniform float uMouseR;
uniform float uFocus;
attribute vec2 aRef;
attribute vec4 aRand;
varying vec3 vColor;
varying float vAlpha;
${NOISE}

vec4 shapeAt(float s) {
  float row = aRef.y + s * uRows;
  vec4 p = texture2D(uShapes, vec2((aRef.x + 0.5) / ${TEX_W}.0, (row + 0.5) / (uRows * float(K))));
  if (abs(s - uSpinIdx) < 0.5) p.xyz = uSpin * p.xyz;
  return p;
}

void main() {
  float s0 = clamp(floor(uShape), 0.0, float(K - 1));
  float s1 = min(s0 + 1.0, float(K - 1));
  float t = clamp(uShape - s0, 0.0, 1.0);

  // každá častica štartuje s iným oneskorením -> „roj“, nie lineárny prechod
  float delay = aRand.x * 0.42;
  float tt = clamp((t - delay) / 0.58, 0.0, 1.0);
  tt = tt * tt * (3.0 - 2.0 * tt);

  vec4 A = shapeAt(s0);
  vec4 B = shapeAt(s1);
  vec3 pos = mix(A.xyz, B.xyz, tt);
  float bright = mix(A.w, B.w, tt);

  // turbulencia počas prechodu, jemné dýchanie v pokoji
  float mid = sin(tt * 3.14159265);
  pos += flow3(pos * 0.24 + vec3(aRand.y * 4.0, aRand.z * 2.0, uTime * 0.06)) * (mid * uTurb);
  pos += flow3(pos * 0.85 + vec3(0.0, uTime * 0.11, aRand.z * 9.0)) * uIdle;

  // odpudzovanie kurzorom
  vec2 toM = pos.xy - uMouse.xy;
  float dm = length(toM);
  pos.xy += (toM / max(dm, 1e-3)) * uMouseR * exp(-dm * dm * 5.0);

  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;

  float bokeh = step(0.972, aRand.w);
  float depth = -mv.z;
  float blur = clamp(abs(depth - uFocus) * 0.16, 0.0, 1.6);
  float size = uSize * mix(0.55, 1.35, aRand.y) * mix(1.0, 3.4, bokeh) * (1.0 + blur);
  gl_PointSize = size * uPR * (10.0 / depth);

  int i0 = int(s0);
  int i1 = int(s1);
  vec3 tint = mix(uTints[i0], uTints[i1], tt);
  vec3 gold = mix(vec3(0.55, 0.37, 0.16), vec3(1.0, 0.84, 0.56), aRand.z);
  float twinkle = 0.82 + 0.18 * sin(uTime * (0.8 + aRand.w * 2.2) + aRand.x * 6.2831);
  vColor = gold * tint * bright * uBright * twinkle;
  vAlpha = uOpacity * mix(1.0, 0.22, bokeh) / (1.0 + blur * blur * 1.6);
}
`;

const fragment = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c) * 2.0;
  float a = smoothstep(1.0, 0.0, d);
  a *= a;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vColor * (a * vAlpha), 1.0);
}
`;

export function tintColors(list) {
  return list.map((c) => (c instanceof Color ? c : new Color(c[0], c[1], c[2])));
}
