/* =====================================================================
   VFX — everything is evaluated from time, so the film can be scrubbed.
   ===================================================================== */

/* ---------- GPU particles: stretched billboards, positions computed in the vertex shader ---------- */
class Particles {
  constructor(max, kind, blending) {
    this.max = max; this.count = 0; this.kind = kind;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.A = {
      aO: new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3),
      aV: new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3),
      aT: new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2),
      aS: new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2),
      aC: new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3),
      aP: new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4),
    };
    for (const k in this.A) g.setAttribute(k, this.A[k]);
    this.geo = g;
    this.uniforms = { uTime: { value: 0 }, uScale: { value: 1 }, uAlpha: { value: 1 } };
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending, uniforms: this.uniforms,
      defines: { KIND: kind },
      vertexShader: /* glsl */`
        attribute vec3 aO, aV, aC; attribute vec2 aT, aS; attribute vec4 aP;
        uniform float uTime, uScale;
        varying vec2 vC; varying float vL; varying vec3 vCol; varying float vSeed; varying float vNear;
        void main(){
          float age = uTime - aT.x; float L = age / aT.y;
          vC = position.xy; vCol = aC; vSeed = aS.y; vL = L;
          if (age < 0. || L > 1.) { gl_Position = vec4(0.,0.,-2.,1.); return; }
          float drag = aP.y;
          float k = drag > 0.001 ? (1. - exp(-drag*age))/drag : age;
          vec3 p = aO + aV*k + vec3(0., -0.5*aP.z*age*age, 0.);
          vec3 v = aV*exp(-drag*age) + vec3(0., -aP.z*age, 0.);
          float s6 = aS.y*6.2831;
          p += aP.w * vec3(sin(age*3.1+s6), sin(age*2.3+s6*1.7)*0.5, cos(age*2.7+s6*2.3)) * age;
          if (KIND != 2 && p.y < 0.01) { p.y = 0.01; }
          vec4 mv = modelViewMatrix * vec4(p, 1.);
          vec3 vv = (modelViewMatrix * vec4(v, 0.)).xyz;
          float sz = aS.x;
          #if KIND == 0
            sz *= (1. - L);
          #elif KIND == 1
            sz *= (0.5 + 0.9*sin(3.14159*pow(L,0.6)));
          #else
            sz *= (0.5 + L*1.4);
          #endif
          vec2 dir = vv.xy; float sp = length(dir);
          dir = sp > 1e-4 ? dir/sp : vec2(1.,0.);
          vec2 perp = vec2(-dir.y, dir.x);
          vNear = smoothstep(0.25, 1.6, -mv.z);
          float along = max(sz, sp * aP.x);
          mv.xy += dir*position.x*along + perp*position.y*sz;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: GLSL_NOISE + /* glsl */`
        varying vec2 vC; varying float vL; varying vec3 vCol; varying float vSeed; varying float vNear; uniform float uAlpha;
        void main(){
          float d = length(vC);
          if (d > 1.) discard;
          #if KIND == 0
            float a = pow(1. - d, 2.2);
            gl_FragColor = vec4(vCol * a * (1.2 - vL) * 1.6 * vNear * uAlpha, 1.);
          #elif KIND == 1
            float n = vnoise(vC*2.5 + vSeed*40. + vL*3.);
            float a = smoothstep(1., 0.15, d) * (0.6 + 0.6*n) * (1. - vL);
            vec3 hot = vCol;
            vec3 c = mix(hot*vec3(1.3,1.1,0.8), vec3(1.5,0.42,0.08), smoothstep(0.0,0.3,vL));
            c = mix(c, vec3(0.5,0.05,0.02), smoothstep(0.3,0.8,vL));
            gl_FragColor = vec4(c * a * 0.6 * vNear * uAlpha, 1.);
          #else
            float n = vnoise(vC*2. + vSeed*30.);
            float a = smoothstep(1., 0.0, d) * pow(1. - vL, 1.4) * (0.5 + 0.5*n);
            gl_FragColor = vec4(vCol, a * 0.4 * vNear * uAlpha);
          #endif
        }`,
    });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 10;
  }
  emit(t0, life, o, v, size, color, stretch = 0, drag = 0, grav = 0, turb = 0) {
    if (this.count >= this.max) return;
    const i = this.count++;
    const A = this.A;
    A.aO.array.set([o.x, o.y, o.z], i * 3); A.aV.array.set([v.x, v.y, v.z], i * 3);
    A.aT.array.set([t0, life], i * 2); A.aS.array.set([size, Math.random()], i * 2);
    A.aC.array.set([color.r, color.g, color.b], i * 3); A.aP.array.set([stretch, drag, grav, turb], i * 4);
  }
  finalize() { for (const k in this.A) this.A[k].needsUpdate = true; this.geo.instanceCount = this.count; }
}
const sparks = new Particles(9000, 0, THREE.AdditiveBlending);
const fire = new Particles(14000, 1, THREE.AdditiveBlending);
const spray = new Particles(12000, 2, THREE.NormalBlending);
const steam = new Particles(1200, 2, THREE.NormalBlending);
scene.add(sparks.mesh, fire.mesh, spray.mesh, steam.mesh);

function randDir(rng, out = V3()) { const u = rng() * 2 - 1, t = rng() * Math.PI * 2, s = Math.sqrt(1 - u * u); return out.set(s * Math.cos(t), u, s * Math.sin(t)); }
function closestOnSegments(p1, q1, p2, q2) {
  const d1 = q1.clone().sub(p1), d2 = q2.clone().sub(p2), r = p1.clone().sub(p2);
  const a = d1.dot(d1), e = d2.dot(d2), f = d2.dot(r), c = d1.dot(r), b = d1.dot(d2);
  const den = a * e - b * b;
  let s = den > 1e-8 ? clamp((b * f - c * e) / den, 0, 1) : 0;
  let t = (b * s + f) / e;
  if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
  const c1 = p1.clone().addScaledVector(d1, s), c2 = p2.clone().addScaledVector(d2, t);
  return c1.add(c2).multiplyScalar(0.5);
}
function contactPoint(a) {
  return closestOnSegments(cached('hayate', 'base', a), cached('hayate', 'tip', a), cached('kurenai', 'base', a), cached('kurenai', 'tip', a));
}

/* clash moments (action time) and their strength */
const CLASHES = [[22.0, 1.0], [23.8, 0.45], [24.42, 0.45], [25.0, 0.5], [25.62, 0.4], [26.18, 0.5], [26.82, 0.55]];
const COL = (h) => new THREE.Color(h);

function buildParticles() {
  const rng = mulberry32(1234);
  const v = V3(), o = V3();
  // --- Kurenai's burning blade
  for (let t = 12.3; t < 46.0; t += 1 / 90) {
    const power = sstep(35.4, 36.2, t) * (1 - sstep(38.9, 39.3, t));
    const n = 1 + Math.floor(power * 3 + rng() * 1.2);
    for (let k = 0; k < n; k++) {
      const s = 0.05 + Math.pow(rng(), 0.8) * 0.95;
      bladePoint('kurenai', t, s, o);
      o.add(randDir(rng, v).multiplyScalar(0.02));
      v.set((rng() - 0.5) * 0.4, 0.6 + rng() * 0.9 + power * 1.5, (rng() - 0.5) * 0.4);
      fire.emit(t, 0.32 + rng() * 0.35 + power * 0.3, o.clone(), v.clone(), 0.035 + rng() * 0.04 + power * 0.05, power > 0.5 ? COL(0xfff0d0) : COL(0xffc070), 0.07, 1.2, -1.0, 0.25);
    }
  }
  for (let k = 0; k < 220; k++) { // ignition burst
    const t = 12.3 + rng() * 0.15, s = rng();
    bladePoint('kurenai', t, s, o);
    fire.emit(t, 0.5 + rng() * 0.5, o.clone(), randDir(rng, v).multiplyScalar(0.8).add(V3(0, 1.2, 0)).clone(), 0.07 + rng() * 0.08, COL(0xffe0a0), 0, 2, -1, 0.4);
  }
  // embers drifting up around her
  for (let t = 12.4; t < 46; t += 1 / 18) {
    const c = rootAt('kurenai', t, V3());
    o.set(c.x + (rng() - 0.5) * 1.6, 0.2 + rng() * 1.6, c.z + (rng() - 0.5) * 1.6);
    sparks.emit(t, 2 + rng() * 1.5, o.clone(), V3((rng() - 0.5) * 0.3, 0.5 + rng() * 0.5, (rng() - 0.5) * 0.3), 0.008 + rng() * 0.008, COL(0xff7a2a), 0.0, 0.4, -0.1, 0.4);
  }
  // --- Hayate's lightning blade sparks
  for (let t = 34.0; t < 39.6; t += 1 / 140) {
    const s = rng();
    bladePoint('hayate', t, s, o);
    sparks.emit(t, 0.1 + rng() * 0.2, o.clone(), randDir(rng, v).multiplyScalar(2 + rng() * 5).clone(), 0.008 + rng() * 0.008, rng() < 0.7 ? COL(0x9fe6ff) : COL(0xffffff), 0.02, 3, 0, 0);
  }
  // --- clashes
  for (const [t, st] of CLASHES) {
    const c = contactPoint(t);
    const N = Math.floor(180 + st * 420);
    for (let k = 0; k < N; k++) {
      const d = randDir(rng, v).multiplyScalar(3 + rng() * 11 * (0.5 + st));
      const col = rng() < 0.55 ? COL(0xffe2a0) : (rng() < 0.5 ? COL(0x8fdcff) : COL(0xff7030));
      sparks.emit(t + rng() * 0.02, 0.25 + rng() * 0.6, c.clone(), d.clone(), 0.009 + rng() * 0.01, col, 0.025, 1.8, 9.8, 0);
    }
  }
  // --- water: dashes
  for (const kind of ['hayate', 'kurenai']) {
    for (let t = 20.85; t < 21.95; t += 1 / 260) {
      const c = rootAt(kind, t, V3());
      const dir = Math.sign(-c.x || 1);
      o.set(c.x - dir * 0.3 + (rng() - 0.5) * 0.3, 0.02, c.z + (rng() - 0.5) * 0.5);
      v.set(-dir * (1 + rng() * 2.5), 1.2 + rng() * 2.5, (rng() - 0.5) * 2.5);
      spray.emit(t, 0.5 + rng() * 0.5, o.clone(), v.clone(), 0.05 + rng() * 0.08, COL(0xdfe6ff), 0.01, 1.0, 9.8, 0);
    }
  }
  // clash water column + skid + landings + kick
  const waterBurst = (t, x, z, n, up, out, size = 0.08, life = 1.2) => {
    for (let k = 0; k < n; k++) {
      const ang = rng() * Math.PI * 2, r = rng();
      o.set(x + Math.cos(ang) * r * 0.4, 0.02, z + Math.sin(ang) * r * 0.4);
      v.set(Math.cos(ang) * out * (0.3 + rng()), up * (0.4 + rng() * 0.8), Math.sin(ang) * out * (0.3 + rng()));
      spray.emit(t + rng() * 0.05, life * (0.6 + rng() * 0.6), o.clone(), v.clone(), size * (0.6 + rng()), COL(0xc8c8de), 0.01, 0.6, 9.8, 0);
    }
  };
  waterBurst(22.0, 0, 0, 380, 11, 2.2, 0.07, 1.6);
  for (let t = 28.15; t < 28.6; t += 1 / 300) { const c = rootAt('hayate', t, V3()); waterBurst(t, c.x + 0.2, c.z, 1, 2.5, 2.4, 0.07, 0.8); }
  waterBurst(39.62, 3.6, 0, 260, 3, 3.5); waterBurst(39.62, -3.6, 0, 260, 3, 3.5);
  waterBurst(30.42, -9.0, 0, 200, 4, 2.5);
  // --- fire wave (crescent) leaves fire and steam along its path
  for (let t = 30.12; t < 30.98; t += 1 / 400) {
    const x = waveX(t);
    o.set(x + (rng() - 0.5) * 0.5, 0.2 + rng() * 1.8 * waveScale(t), (rng() - 0.5) * 2.8 * waveScale(t));
    fire.emit(t, 0.4 + rng() * 0.4, o.clone(), V3(-6 + rng() * 2, 0.8 + rng(), (rng() - 0.5)), 0.12 + rng() * 0.14, COL(0xffc070), 0, 2.5, -1.5, 0.6);
    if (rng() < 0.35) steam.emit(t, 2 + rng() * 2, V3(x, 0.1, (rng() - 0.5) * 2), V3((rng() - 0.5) * 0.5, 0.4 + rng() * 0.5, (rng() - 0.5) * 0.5), 0.5 + rng() * 0.6, COL(0xd8c0c8), 0, 0.5, -0.05, 0.2);
  }
  for (let k = 0; k < 500; k++) fire.emit(30.98 + rng() * 0.05, 0.5 + rng() * 0.6, V3(-14, 0.5 + rng(), (rng() - 0.5) * 2), randDir(rng, v).multiplyScalar(3 + rng() * 6).add(V3(0, 3, 0)).clone(), 0.2 + rng() * 0.25, COL(0xffd090), 0, 2, -2, 0.5);
  for (let k = 0; k < 120; k++) steam.emit(30.98 + rng() * 0.3, 3 + rng() * 2, V3(-14 + (rng() - 0.5) * 3, 0.3, (rng() - 0.5) * 3), V3((rng() - 0.5), 0.6 + rng(), (rng() - 0.5)), 1.0 + rng() * 1.2, COL(0xcfb8c4), 0, 0.4, -0.05, 0.3);
  // --- flame pillar around Kurenai
  for (let t = 35.6; t < 38.75; t += 1 / 260) {
    const c = rootAt('kurenai', t, V3());
    const ang = rng() * Math.PI * 2, r = 0.9 + rng() * 0.8;
    o.set(c.x + Math.cos(ang) * r, rng() * 0.5, c.z + Math.sin(ang) * r);
    v.set(-Math.sin(ang) * 3.5 - Math.cos(ang) * 0.4, 4 + rng() * 6, Math.cos(ang) * 3.5 - Math.sin(ang) * 0.4);
    fire.emit(t, 0.6 + rng() * 0.6, o.clone(), v.clone(), 0.09 + rng() * 0.12, COL(0xffd080), 0.06, 0.8, -1, 0.8);
  }
  // --- final collision at a = 39.0
  const C = V3(0.0, 3.2, 0);
  for (let k = 0; k < 1600; k++) {
    const d = randDir(rng, v).multiplyScalar(6 + rng() * 22);
    const col = rng() < 0.5 ? COL(0xa8e8ff) : (rng() < 0.6 ? COL(0xffffff) : COL(0xff8a3a));
    sparks.emit(39.0 + rng() * 0.05, 0.4 + rng() * 1.0, C.clone(), d.clone(), 0.02 + rng() * 0.02, col, 0.03, 1.2, 6, 0);
  }
  for (let k = 0; k < 900; k++) fire.emit(39.0 + rng() * 0.06, 0.5 + rng() * 0.7, C.clone().add(randDir(rng, v).multiplyScalar(0.4)), randDir(rng, v).multiplyScalar(4 + rng() * 9).clone(), 0.3 + rng() * 0.4, COL(0xffe0b0), 0, 2.2, -1, 0.4);
  // ring wall of water racing outward
  for (let k = 0; k < 3600; k++) {
    const ang = rng() * Math.PI * 2, sp = 7 + rng() * 14;
    o.set(Math.cos(ang) * 1.5, 0.02, Math.sin(ang) * 1.5);
    v.set(Math.cos(ang) * sp, 2.5 + rng() * 7, Math.sin(ang) * sp);
    spray.emit(39.03 + rng() * 0.12, 0.8 + rng() * 1.0, o.clone(), v.clone(), 0.1 + rng() * 0.14, COL(0xc4c4dc), 0.01, 0.9, 9.8, 0);
  }
  for (let k = 0; k < 260; k++) {
    const ang = rng() * Math.PI * 2, r = 2 + rng() * 12;
    steam.emit(39.1 + rng() * 1.5, 4 + rng() * 4, V3(Math.cos(ang) * r, 0.2 + rng() * 2.5, Math.sin(ang) * r), V3(Math.cos(ang) * 0.6, 0.3 + rng() * 0.4, Math.sin(ang) * 0.6), 1.6 + rng() * 2.2, COL(0x8a7484), 0, 0.3, -0.02, 0.2);
  }
  // --- broken tip splash + torii crash
  waterBurst(46.62, -3.15, 0.55, 120, 3.5, 1.5, 0.06, 0.9);
  for (let k = 0; k < 2200; k++) {
    const x = -4 + rng() * 9, z = -15 + (rng() - 0.5) * 2.5;
    spray.emit(48.55 + rng() * 0.25, 1 + rng() * 1.2, V3(x, 0.05, z), V3((rng() - 0.5) * 6, 4 + rng() * 9, (rng() - 0.5) * 6 + 1.5), 0.15 + rng() * 0.25, COL(0xf0f2ff), 0.01, 0.6, 9.8, 0);
  }
  for (const p of [sparks, fire, spray, steam]) p.finalize();
}

/* ---------- Fire wave + flame pillar meshes ---------- */
function waveX(t) { return 0.3 - (t - 30.12) * 16.5; }
function waveScale(t) { return 1 + (t - 30.12) * 1.4; }
const FIRE_FRAG = GLSL_NOISE + /* glsl */`
  varying vec2 vUv; uniform float time, amt; uniform vec3 tint;
  vec3 ramp(float x){ return mix(mix(vec3(0.5,0.03,0.01), vec3(2.2,0.6,0.1), smoothstep(0.1,0.5,x)), vec3(3.,2.4,1.6), smoothstep(0.6,1.,x)); }
  void main(){
    vec2 p = vUv;
    float n = fbm(vec2(p.x*6. + time*0.7, p.y*3. - time*4.)) ;
    float n2 = fbm(vec2(p.x*13. - time, p.y*7. - time*7.));
    float edge = smoothstep(0., 0.25, p.x) * smoothstep(1., 0.75, p.x);
    float h = 1. - p.y;
    float f = (n*0.8 + n2*0.5) * edge * h * 1.6;
    f = smoothstep(0.25, 1.1, f);
    gl_FragColor = vec4(ramp(f) * tint * f * amt * 0.7, 1.);
  }`;
const waveU = { time: { value: 0 }, amt: { value: 0 }, tint: { value: V3(1, 1, 1) } };
const waveGeo = (() => {
  // vertical crescent: arc in XZ, extruded in Y
  const g = new THREE.PlaneGeometry(1, 1, 40, 8);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) + 0.5, vv = p.getY(i) + 0.5;
    const ang = (u - 0.5) * 2.6;
    const R = 1.6;
    p.setXYZ(i, -Math.cos(ang) * R * 0.5 + R * 0.5, vv * 1.9 * (1 - Math.pow(Math.abs(u - 0.5) * 2, 2) * 0.6), Math.sin(ang) * R);
  }
  g.computeVertexNormals();
  return g;
})();
const waveMesh = new THREE.Mesh(waveGeo, new THREE.ShaderMaterial({ uniforms: waveU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: `varying vec2 vUv; void main(){ vUv=uv; vUv.y = 1.-uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: FIRE_FRAG }));
waveMesh.frustumCulled = false;
scene.add(waveMesh);
const pillarU = { time: { value: 0 }, amt: { value: 0 }, tint: { value: V3(1, 1, 1) } };
const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.7, 11, 48, 1, true), new THREE.ShaderMaterial({ uniforms: pillarU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: `varying vec2 vUv; void main(){ vUv=vec2(uv.x*3., 1.-uv.y); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: FIRE_FRAG.replace('float edge = smoothstep(0., 0.25, p.x) * smoothstep(1., 0.75, p.x);', 'p.x += p.y*0.6; float edge = smoothstep(0.35, 0.75, fbm(vec2(p.x*9., p.y*1.5 - time*2.5)));').replace('f = smoothstep(0.25, 1.1, f);', 'f = smoothstep(0.35, 1.3, f);') }));
pillar.frustumCulled = false;
scene.add(pillar);

/* ---------- Shock rings and dome ---------- */
const ringMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { amt: { value: 0 }, col: { value: new THREE.Color(1, 1, 1) }, time: { value: 0 }, w: { value: 0.08 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: GLSL_NOISE + `varying vec2 vUv; uniform float amt, time, w; uniform vec3 col;
    void main(){ vec2 p = vUv*2.-1.; float r = length(p); float a = exp(-pow((r-0.92)/w, 2.)); float n = fbm(vec2(atan(p.y,p.x)*6., time*3.));
      a *= 0.5 + n; a += exp(-pow((r-0.8)/(w*3.), 2.))*0.25; gl_FragColor = vec4(col*a*amt, 1.); }`,
});
const RINGS = [
  { a: 22.0, x: 0, y: 0.03, z: 0, R: 16, dur: 0.9, col: 0xd8e8ff, w: 0.06, vertical: false },
  { a: 22.0, x: 0, y: 1.35, z: 0, R: 4.5, dur: 0.35, col: 0xfff0d0, w: 0.05, vertical: true },
  { a: 27.68, x: -1.6, y: 1.2, z: 0, R: 1.6, dur: 0.25, col: 0xffd0a0, w: 0.06, vertical: true },
  { a: 39.0, x: 0, y: 0.03, z: 0, R: 40, dur: 1.6, col: 0xe0f0ff, w: 0.05, vertical: false },
  { a: 39.08, x: 0, y: 0.03, z: 0, R: 26, dur: 1.9, col: 0xffb080, w: 0.08, vertical: false },
  { a: 46.0, x: 0, y: 0.03, z: 0, R: 18, dur: 1.2, col: 0xd0e8ff, w: 0.03, vertical: false },
];
for (const r of RINGS) {
  r.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), ringMat());
  r.mesh.material.uniforms.col.value.set(r.col); r.mesh.material.uniforms.w.value = r.w;
  if (!r.vertical) r.mesh.rotation.x = -Math.PI / 2; else r.mesh.rotation.y = Math.PI / 2;
  r.mesh.frustumCulled = false; r.mesh.renderOrder = 8;
  scene.add(r.mesh);
}
const domeU = { amt: { value: 0 }, time: { value: 0 } };
const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: domeU,
  vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vP=position; vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: GLSL_NOISE + `varying vec3 vN; varying vec3 vV; varying vec3 vP; uniform float amt, time;
    void main(){ float f = pow(1.-abs(dot(vN,vV)), 3.); float n = fbm3(vP*3. + time*2.); vec3 c = mix(vec3(0.6,0.85,1.6), vec3(1.8,0.7,0.3), smoothstep(0.3,0.8,n));
      gl_FragColor = vec4(c * (f*1.2 + 0.04) * amt * (0.5+n), 1.); }`,
}));
dome.frustumCulled = false; dome.renderOrder = 9;
scene.add(dome);

/* ---------- Sword trails ---------- */
function trailMat(color) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { col: { value: new THREE.Color(color) }, amt: { value: 1 } },
    vertexShader: `attribute float alpha; varying float vA; varying vec2 vUv; void main(){ vA=alpha; vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying float vA; varying vec2 vUv; uniform vec3 col; uniform float amt; void main(){ float a = vA * pow(vUv.y, 1.5) * (1.-vUv.x); gl_FragColor = vec4(col * a * amt * 2.2, 1.); }`,
  });
}
const TRAILS = {
  hayate: new DynRibbon(26, trailMat(0x8fdcff), true),
  kurenai: new DynRibbon(26, trailMat(0xff7a30), true),
};
for (const k in TRAILS) scene.add(TRAILS[k].mesh);
function updateTrail(kind, a) {
  const R = TRAILS[kind], n = R.n, L = [], Rr = [];
  const tipNow = cached(kind, 'tip', a).sub(cached(kind, 'chest', a)), tipPrev = cached(kind, 'tip', a - 0.02).sub(cached(kind, 'chest', a - 0.02));
  const speed = tipNow.distanceTo(tipPrev) / 0.02;
  for (let i = 0; i < n; i++) {
    const t = a - i * 0.0045;
    L.push(bladePoint(kind, t, 0.25)); Rr.push(cached(kind, 'tip', t));
  }
  R.setEdges(L, Rr, (u) => 1 - u);
  R.mesh.material.uniforms.amt.value = sstep(5, 14, speed);
  R.mesh.visible = speed > 4;
}

/* ---------- Lightning ---------- */
const boltMat = (color, intensity) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { col: { value: new THREE.Color(color) }, amt: { value: 1 }, k: { value: intensity } },
  vertexShader: `varying vec2 vUv; varying float vN; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vN=smoothstep(0.5, 2.5, -mv.z); gl_Position=projectionMatrix*mv; }`,
  fragmentShader: `varying vec2 vUv; varying float vN; uniform vec3 col; uniform float amt, k; void main(){ float d = abs(vUv.y*2.-1.); float a = pow(1.-d, 2.); gl_FragColor = vec4(col * a * amt * k * vN, 1.); }`,
});
const BOLT_POOL = [];
for (let i = 0; i < 26; i++) {
  const core = new DynRibbon(48, boltMat(0xe8f4ff, 3.5));
  const glow = new DynRibbon(48, boltMat(0x5aa8ff, 0.45));
  core.mesh.renderOrder = 11; glow.mesh.renderOrder = 11;
  scene.add(core.mesh, glow.mesh);
  BOLT_POOL.push({ core, glow });
}
function boltPath(A, B, seed, jag) {
  const rng = mulberry32(seed);
  let pts = [A.clone(), B.clone()];
  const L = A.distanceTo(B);
  let amp = L * jag;
  while (pts.length < 48) {
    const np = [pts[0]];
    for (let i = 0; i < pts.length - 1; i++) {
      const m = pts[i].clone().lerp(pts[i + 1], 0.5 + (rng() - 0.5) * 0.2);
      m.add(randDir(rng, V3()).multiplyScalar(amp * (0.5 + rng() * 0.5)));
      np.push(m, pts[i + 1]);
      if (np.length >= 48) break;
    }
    pts = np; amp *= 0.55;
  }
  while (pts.length < 48) pts.push(pts[pts.length - 1].clone());
  return pts.slice(0, 48);
}
function drawBolt(slot, pts, width, amt, camPos) {
  const { core, glow } = BOLT_POOL[slot];
  for (const [rib, w] of [[core, width], [glow, width * 4.5]]) {
    const L = [], R = [];
    for (let i = 0; i < pts.length; i++) {
      const tg = pts[Math.min(pts.length - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize();
      const vd = camPos.clone().sub(pts[i]).normalize();
      const sd = V3().crossVectors(tg, vd).normalize().multiplyScalar(w * (1 - 0.6 * i / pts.length));
      L.push(pts[i].clone().add(sd)); R.push(pts[i].clone().sub(sd));
    }
    rib.setEdges(L, R);
    rib.mesh.visible = true;
    rib.mesh.material.uniforms.amt.value = amt;
  }
}
// bolt events: [a0, a1, fromFn, toFn, width, jag, rate]
const BOLTS = [];
{
  const rng = mulberry32(77);
  for (let t = 32.4; t < 39.0; t += 0.35 + rng() * 0.8) {
    const ang = -Math.PI / 2 + (rng() - 0.5) * 2.8, r = 260 + rng() * 300;
    const top = V3(Math.cos(ang) * r, 160 + rng() * 80, Math.sin(ang) * r);
    const bot = top.clone().add(V3((rng() - 0.5) * 80, -top.y, (rng() - 0.5) * 80));
    BOLTS.push({ a0: t, a1: t + 0.12 + rng() * 0.12, from: () => top, to: () => bot, w: 0.9, jag: 0.12, rate: 30, sky: true, seed: Math.floor(rng() * 1e6) });
  }
  // the strike into Hayate's raised blade
  BOLTS.push({ a0: 34.0, a1: 34.5, from: () => V3(-30, 320, -120), to: (a) => cached('hayate', 'tip', a), w: 0.16, jag: 0.08, rate: 24, big: true, seed: 999 });
  BOLTS.push({ a0: 34.02, a1: 34.4, from: () => V3(-10, 300, -80), to: (a) => bladePoint('hayate', a, 0.6), w: 0.09, jag: 0.09, rate: 20, seed: 4242 });
  // arcs crawling on the charged blade
  for (let i = 0; i < 4; i++) BOLTS.push({ a0: 34.0, a1: 39.62, from: (a) => bladePoint('hayate', a, 0.05 + 0.1 * i), to: (a) => bladePoint('hayate', a, 0.6 + 0.12 * i).add(V3(Math.sin(a * 37 + i) * 0.15, Math.cos(a * 29 + i) * 0.15, Math.sin(a * 23 + i * 3) * 0.15)), w: 0.012, jag: 0.25, rate: 28, seed: 50 + i });
  for (let i = 0; i < 3; i++) BOLTS.push({ a0: 34.3, a1: 39.0, from: (a) => bladePoint('hayate', a, 0.3 + 0.3 * i), to: (a) => cached('hayate', 'chest', a).add(V3(Math.sin(a * 13 + i * 2) * 1.2, Math.cos(a * 11 + i) * 1.2 - 0.6, -Math.abs(Math.sin(a * 7 + i)) * 1.4)), w: 0.012, jag: 0.22, rate: 16, seed: 80 + i });
  // the dive streak
  BOLTS.push({ a0: 38.55, a1: 39.05, from: (a) => cached('hayate', 'chest', a - 0.12), to: (a) => cached('hayate', 'tip', a), w: 0.12, jag: 0.06, rate: 30, seed: 1200 });
  // collision
  for (let i = 0; i < 9; i++) {
    const ang = (i / 9) * Math.PI * 2 + 0.3, r = 4 + (i % 3) * 3;
    BOLTS.push({ a0: 39.0, a1: 39.24 + (i % 2) * 0.05, from: () => V3(0, 3.2, 0), to: () => V3(Math.cos(ang) * r, (i % 4 === 0) ? 0 : 3.2 + Math.sin(i * 3) * 3, Math.sin(ang) * r), w: 0.05, jag: 0.18, rate: 40, seed: 300 + i });
  }
}
function updateBolts(a, camPos) {
  let slot = 0, skyFlash = 0, flashPos = V3(0, 1, 0);
  for (const B of BOLTS) {
    if (a < B.a0 || a > B.a1 || slot >= BOLT_POOL.length) continue;
    const u = (a - B.a0) / (B.a1 - B.a0);
    const seed = B.seed * 131 + Math.floor(a * B.rate);
    const flick = 0.55 + 0.45 * hash1(seed * 0.37);
    const pts = boltPath(B.from(a), B.to(a), seed, B.jag);
    drawBolt(slot++, pts, B.w, flick * (1 - u * u) * (B.big ? 1.6 : 1), camPos);
    if (B.sky || B.big) { skyFlash = Math.max(skyFlash, flick * (1 - u) * (B.big ? 0.7 : 0.5)); flashPos = B.from(a); }
  }
  for (let i = slot; i < BOLT_POOL.length; i++) { BOLT_POOL[i].core.mesh.visible = false; BOLT_POOL[i].glow.mesh.visible = false; }
  return { skyFlash, flashPos };
}

/* ---------- Ripple events on the water ---------- */
function buildRipples() {
  const add = (a, x, z, s) => RIPPLES.push({ a, x, z, s });
  for (const [t, st] of CLASHES) { const c = contactPoint(t); add(t, c.x, c.z, 0.3 + st * 0.6); }
  add(20.85, -6.3, 0, 0.3); add(20.85, 6.3, 0, 0.3);
  add(28.45, -9, 0, 0.5); add(30.42, -9, 0, 0.6); add(30.12, 0.6, 0, 0.4);
  add(35.6, 0.85, 0, 0.6); add(36.4, 0.85, 0, 0.35); add(37.2, 0.85, 0, 0.35); add(38.0, 0.85, 0, 0.35);
  add(39.0, 0, 0, 1.0); add(39.25, 0, 0, 0.8);
  add(39.62, 3.6, 0, 0.5); add(39.62, -3.6, 0, 0.5);
  add(46.62, -3.15, 0.55, 0.3); add(48.55, 0.5, -15, 1.0);
  for (let t = 1; t < 56; t += 2.7) add(t, 7 * Math.sin(t * 3.1), 6 * Math.cos(t * 1.7) - 4, 0.12); // drifting drops
  RIPPLES.sort((p, q) => p.a - q.a);
}
function updateRippleUniforms(a) {
  const arr = water.material.uniforms.ripples.value;
  const act = RIPPLES.filter((r) => a >= r.a && a - r.a < 7).slice(-10);
  for (let i = 0; i < 10; i++) {
    const r = act[i];
    if (r) arr[i].set(r.x, r.z, r.a, r.s); else arr[i].set(0, 0, -99, 0);
  }
}
