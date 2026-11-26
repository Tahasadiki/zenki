import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/* =====================================================================
   SŌRAN — a real-time anime short, written from scratch in three.js.
   Every object below (characters, sky, water, VFX, score) is procedural.
   The whole film is a pure function of time, so it can be scrubbed.
   ===================================================================== */

const DEG = Math.PI / 180;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const sat = (x) => clamp(x, 0, 1);
const sstep = (a, b, x) => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const EASE = {
  lin: (t) => t,
  io: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  s: (t) => t * t * (3 - 2 * t),
  o: (t) => 1 - Math.pow(1 - t, 3),
  o5: (t) => 1 - Math.pow(1 - t, 5),
  i: (t) => t * t * t,
  i2: (t) => t * t,
  ox: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  back: (t) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  snap: (t) => (t < 1 ? 0 : 1),
};
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash1(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
function noise1(x) { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash1(i), hash1(i + 1), u) * 2 - 1; }

/* ---------- Film time vs action time (slow motion) ----------
   T = film seconds (camera, music). a = action seconds (bodies, particles). */
const REMAP = [[0, 1], [22.0, 0.1], [25.0, 1], [41.7, 0.12], [43.7, 1]];
const DURATION = 60;
function actionTime(T) {
  let a = 0;
  for (let i = 0; i < REMAP.length; i++) {
    const [t0, s] = REMAP[i];
    const t1 = i + 1 < REMAP.length ? REMAP[i + 1][0] : Infinity;
    if (T <= t0) break;
    a += (Math.min(T, t1) - t0) * s;
  }
  return a;
}
function filmTime(a) {
  let acc = 0;
  for (let i = 0; i < REMAP.length; i++) {
    const [t0, s] = REMAP[i];
    const t1 = i + 1 < REMAP.length ? REMAP[i + 1][0] : Infinity;
    const span = (t1 - t0) * s;
    if (a <= acc + span) return t0 + (a - acc) / s;
    acc += span;
  }
  return a;
}

/* ---------- Renderer ---------- */
const ASPECT = 2.39;
const canvas = document.getElementById('film');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.localClippingEnabled = true;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, ASPECT, 0.05, 4000);

/* ---------- GLSL noise shared by shaders ---------- */
const GLSL_NOISE = /* glsl */`
float hash12(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(hash12(i),hash12(i+vec2(1,0)),u.x), mix(hash12(i+vec2(0,1)),hash12(i+vec2(1,1)),u.x), u.y); }
float fbm(vec2 p){ float v=0., a=.5; mat2 m=mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<5;i++){ v+=a*vnoise(p); p=m*p; a*=.5; } return v; }
float hash13(vec3 p3){ p3=fract(p3*.1031); p3+=dot(p3,p3.zyx+31.32); return fract((p3.x+p3.y)*p3.z); }
float vnoise3(vec3 p){ vec3 i=floor(p), f=fract(p); vec3 u=f*f*(3.-2.*f);
  return mix(mix(mix(hash13(i),hash13(i+vec3(1,0,0)),u.x), mix(hash13(i+vec3(0,1,0)),hash13(i+vec3(1,1,0)),u.x),u.y),
             mix(mix(hash13(i+vec3(0,0,1)),hash13(i+vec3(1,0,1)),u.x), mix(hash13(i+vec3(0,1,1)),hash13(i+vec3(1,1,1)),u.x),u.y), u.z); }
float fbm3(vec3 p){ float v=0., a=.5; for(int i=0;i<4;i++){ v+=a*vnoise3(p); p=p*2.03+vec3(1.7,9.2,3.1); a*=.5; } return v; }
`;

/* =====================================================================
   Geometry helpers
   ===================================================================== */

// A tapered, organic limb pointing down -Y from its joint (lathe profile).
function limbGeo(len, r0, r1, o = {}) {
  const { bulge = 0.12, at = 0.3, seg = 28, n = 18, xs = 1, zs = 1, cap0 = 0.5, cap1 = 0.5 } = o;
  const pts = [];
  const cap = 6;
  for (let i = 0; i <= cap; i++) { const a = (i / cap) * Math.PI / 2; pts.push(new THREE.Vector2(Math.sin(a) * r1 + 1e-4, -len - Math.cos(a) * r1 * cap1)); }
  for (let i = n - 1; i >= 1; i--) {
    const t = i / n;
    const r = lerp(r0, r1, t) * (1 + bulge * Math.exp(-(((t - at) / 0.24) ** 2)));
    pts.push(new THREE.Vector2(r, -t * len));
  }
  for (let i = cap; i >= 0; i--) { const a = (i / cap) * Math.PI / 2; pts.push(new THREE.Vector2(Math.sin(a) * r0 + 1e-4, Math.cos(a) * r0 * cap0)); }
  const g = new THREE.LatheGeometry(pts, seg);
  g.scale(xs, 1, zs);
  return g;
}
// Same but pointing up (+Y).
function limbUp(len, r0, r1, o) { const g = limbGeo(len, r0, r1, o); g.rotateX(Math.PI); return g; }

// Static tapered tube along a curve (hair strands, ornaments).
function taperTube(points, r0, r1 = 0.0006, o = {}) {
  const { tub = 20, rad = 8, flat = 1, pow = 1.0 } = o;
  const path = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const g = new THREE.TubeGeometry(path, tub, 1, rad, false);
  const frames = path.computeFrenetFrames(tub, false);
  const pos = g.attributes.position;
  const v = V3(), c = V3();
  for (let i = 0; i <= tub; i++) {
    const u = i / tub;
    path.getPointAt(u, c);
    const r = lerp(r0, r1, Math.pow(u, pow));
    for (let j = 0; j <= rad; j++) {
      const k = i * (rad + 1) + j;
      v.fromBufferAttribute(pos, k).sub(c);
      const a = v.dot(frames.normals[i]), b = v.dot(frames.binormals[i]);
      v.copy(frames.normals[i]).multiplyScalar(a * r).addScaledVector(frames.binormals[i], b * r * flat).add(c);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

// A tube whose spine is rewritten every frame (ponytail, lightning cores).
class DynTube {
  constructor(n, rad, radiusFn, material) {
    this.n = n; this.rad = rad; this.rf = radiusFn;
    const vc = n * (rad + 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vc * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(vc * 3), 3));
    const uv = new Float32Array(vc * 2);
    const idx = [];
    for (let i = 0; i < n; i++) for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; uv[k * 2] = i / (n - 1); uv[k * 2 + 1] = j / rad; }
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < rad; j++) {
      const a = i * (rad + 1) + j, b = a + rad + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.geo = g;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this._t = V3(); this._n = V3(1, 0, 0); this._b = V3(); this._d = V3();
  }
  update(pts) {
    const { n, rad } = this;
    const P = this.geo.attributes.position.array, N = this.geo.attributes.normal.array;
    const T = this._t, Nn = this._n, B = this._b, d = this._d;
    Nn.set(1, 0, 0);
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      T.subVectors(b, a).normalize();
      if (i === 0) { Nn.set(0, 1, 0); if (Math.abs(T.y) > 0.9) Nn.set(1, 0, 0); }
      Nn.addScaledVector(T, -Nn.dot(T)).normalize();
      B.crossVectors(T, Nn);
      const r = this.rf(i / (n - 1));
      for (let j = 0; j <= rad; j++) {
        const th = (j / rad) * Math.PI * 2, cs = Math.cos(th), sn = Math.sin(th);
        d.set(Nn.x * cs + B.x * sn, Nn.y * cs + B.y * sn, Nn.z * cs + B.z * sn);
        const k = (i * (rad + 1) + j) * 3;
        P[k] = pts[i].x + d.x * r; P[k + 1] = pts[i].y + d.y * r; P[k + 2] = pts[i].z + d.z * r;
        N[k] = d.x; N[k + 1] = d.y; N[k + 2] = d.z;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.normal.needsUpdate = true;
  }
}

// A flat strip (scarf, sash, sword trail, lightning glow). Two verts per sample.
class DynRibbon {
  constructor(n, material, withAlpha = false) {
    this.n = n;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 2 * 3), 3));
    const uv = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { uv[i * 4] = i / (n - 1); uv[i * 4 + 1] = 0; uv[i * 4 + 2] = i / (n - 1); uv[i * 4 + 3] = 1; }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    if (withAlpha) g.setAttribute('alpha', new THREE.BufferAttribute(new Float32Array(n * 2), 1));
    const idx = [];
    for (let i = 0; i < n - 1; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1); }
    g.setIndex(idx);
    this.geo = g;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
  }
  // left[i], right[i]: edge positions
  setEdges(left, right, alphaFn) {
    const P = this.geo.attributes.position.array;
    for (let i = 0; i < this.n; i++) {
      P.set([left[i].x, left[i].y, left[i].z, right[i].x, right[i].y, right[i].z], i * 6);
    }
    if (alphaFn) { const A = this.geo.attributes.alpha.array; for (let i = 0; i < this.n; i++) { const a = alphaFn(i / (this.n - 1)); A[i * 2] = a; A[i * 2 + 1] = a; } this.geo.attributes.alpha.needsUpdate = true; }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.computeVertexNormals();
  }
}

/* ---------- Two-bone IK ----------
   Bones point down their local -Y. bendSign +1: joint protrudes toward pole (knee),
   -1: joint protrudes away from the flex direction (elbow, pole behind). */
const _ik = { S: V3(), E: V3(), Tp: V3(), d: V3(), m: V3(), x: V3(), y: V3(), z: V3(), M: new THREE.Matrix4(), qW: new THREE.Quaternion(), qP: new THREE.Quaternion(), qL: new THREE.Quaternion(), qU: new THREE.Quaternion() };
function basisQuat(yAxis, zHint, out) {
  const { x, z, M } = _ik;
  z.copy(zHint).addScaledVector(yAxis, -zHint.dot(yAxis));
  if (z.lengthSq() < 1e-8) z.set(0, 0, 1).addScaledVector(yAxis, -yAxis.z);
  z.normalize();
  x.crossVectors(yAxis, z).normalize();
  M.makeBasis(x, yAxis, z);
  return out.setFromRotationMatrix(M);
}
function solveTwoBone(upper, lower, end, target, pole, bendSign, weight = 1) {
  if (weight <= 0.0001) return;
  const { S, E, Tp, d, m, y, qW, qP, qL, qU } = _ik;
  upper.updateWorldMatrix(true, false);
  S.setFromMatrixPosition(upper.matrixWorld);
  const a = lower.position.length(), b = end.position.length();
  d.subVectors(target, S);
  let dist = d.length();
  d.normalize();
  dist = clamp(dist, 0.02, (a + b) * 0.9995);
  const cosA = clamp((a * a + dist * dist - b * b) / (2 * a * dist), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  m.subVectors(pole, S); m.addScaledVector(d, -m.dot(d));
  if (m.lengthSq() < 1e-8) m.set(0, 0, 1);
  m.normalize();
  E.copy(S).addScaledVector(d, a * cosA).addScaledVector(m, a * sinA);
  Tp.copy(S).addScaledVector(d, dist);
  // upper
  y.subVectors(S, E).normalize();
  const zh = m.clone().multiplyScalar(bendSign);
  basisQuat(y, zh, qW);
  upper.parent.getWorldQuaternion(qP);
  qL.copy(qP).invert().multiply(qW);
  upper.quaternion.slerp(qL, weight);
  upper.updateWorldMatrix(false, false);
  // lower
  upper.getWorldQuaternion(qU);
  const E2 = V3(0, 0, 0).copy(lower.position).applyMatrix4(upper.matrixWorld);
  y.subVectors(E2, Tp).normalize();
  basisQuat(y, zh, qW);
  qL.copy(qU).invert().multiply(qW);
  lower.quaternion.slerp(qL, weight);
  lower.updateWorldMatrix(false, true);
}
