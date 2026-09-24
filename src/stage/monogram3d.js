// 3D zlatý monogram LM (vytiahnutý z vektorizovaného loga) s efektom rozpadu.
import { Color, ExtrudeGeometry, Mesh, MeshPhysicalMaterial } from 'three';
import { SVGLoader } from 'three/addons/loaders/SVGLoader.js';
import { NOISE } from './glsl.js';

export function buildMonogram(svgText, { height = 3, depthRatio = 0.12 } = {}) {
  const data = new SVGLoader().parse(svgText);
  const shapes = [];
  for (const path of data.paths) shapes.push(...path.toShapes(true));

  // rozmer SVG v pôvodných jednotkách (px z loga)
  const tmp = new ExtrudeGeometry(shapes, { depth: 1, bevelEnabled: false, curveSegments: 2 });
  tmp.computeBoundingBox();
  const bb = tmp.boundingBox;
  const svgH = bb.max.y - bb.min.y;
  tmp.dispose();

  const depth = svgH * depthRatio;
  const geo = new ExtrudeGeometry(shapes, {
    depth,
    bevelEnabled: true,
    bevelThickness: svgH * 0.018,
    bevelSize: svgH * 0.009,
    bevelSegments: 6,
    curveSegments: 18,
  });
  geo.computeBoundingBox();
  const b = geo.boundingBox;
  geo.translate(-(b.min.x + b.max.x) / 2, -(b.min.y + b.max.y) / 2, -(b.min.z + b.max.z) / 2);
  geo.rotateX(Math.PI); // SVG má os y nadol
  const s = height / svgH;
  geo.scale(s, s, s);
  geo.computeVertexNormals();

  const uniforms = {
    uDissolve: { value: 0 },
    uEdgeColor: { value: new Color(1.0, 0.78, 0.42).multiplyScalar(2.6) },
    uTime: { value: 0 },
  };

  const material = new MeshPhysicalMaterial({
    color: new Color('#f0d39c'),
    metalness: 1,
    roughness: 0.2,
    clearcoat: 0.55,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.0,
  });

  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vObjPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObjPos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform float uDissolve;
uniform vec3 uEdgeColor;
uniform float uTime;
varying vec3 vObjPos;
${NOISE}`,
      )
      .replace(
        '#include <clipping_planes_fragment>',
        `#include <clipping_planes_fragment>
float dn = snoise(vObjPos * 1.6 + vec3(0.0, 0.0, uTime * 0.05)) * 0.5 + 0.5;
dn = dn * 0.78 + (vObjPos.y * 0.16 + 0.5) * 0.22;
float dEdge = dn - (uDissolve * 1.18 - 0.09);
if (dEdge < 0.0) discard;`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
totalEmissiveRadiance += uEdgeColor * (1.0 - smoothstep(0.0, 0.03, dEdge)) * step(0.001, uDissolve);`,
      );
  };
  // aby three.js neskompiloval rovnaký program pre iný materiál
  material.customProgramCacheKey = () => 'lm-monogram-dissolve';

  const mesh = new Mesh(geo, material);
  mesh.userData.uniforms = uniforms;
  return mesh;
}
