/* =====================================================================
   World: a flooded shrine at the edge of dusk, the water a perfect mirror.
   ===================================================================== */
const SUN_DIR = V3(0.22, 0.04, -1).normalize();
const WORLD = { storm: 0, flash: 0, mist: 0 };

/* ---------- Sky ---------- */
const skyUniforms = { sunDir: { value: SUN_DIR }, time: { value: 0 }, storm: { value: 0 }, flash: { value: 0 }, flashPos: { value: V3(0, 1, 0) } };
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, uniforms: skyUniforms,
  vertexShader: `varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position = p.xyww; }`,
  fragmentShader: GLSL_NOISE + /* glsl */`
    varying vec3 vDir; uniform vec3 sunDir, flashPos; uniform float time, storm, flash;
    void main(){
      vec3 d = normalize(vDir);
      float h = d.y;
      float sd = max(dot(d, sunDir), 0.);
      vec3 zen = mix(vec3(0.035,0.045,0.14), vec3(0.018,0.02,0.05), storm);
      vec3 mid = mix(vec3(0.2,0.09,0.26), vec3(0.06,0.045,0.1), storm);
      vec3 hor = mix(vec3(0.95,0.36,0.17), vec3(0.24,0.1,0.13), storm);
      vec3 col = mix(hor, mid, smoothstep(-0.02, 0.2, h));
      col = mix(col, zen, smoothstep(0.16, 0.75, h));
      float sunK = 1.-storm*0.8;
      col += vec3(1.0,0.42,0.16)*pow(sd,10.)*0.6*sunK + vec3(1.2,0.7,0.35)*pow(sd,200.)*1.2*sunK;
      col += vec3(3.,1.6,0.75)*smoothstep(0.99975,0.99985,sd)*sunK;
      // stars
      vec3 sp = floor(d*400.);
      float st = step(0.9975, hash13(sp)) * smoothstep(0.25,0.7,h) * (1.-storm);
      col += vec3(0.8,0.85,1.)*st*(0.5+0.5*sin(time*3.+hash13(sp+3.)*40.))*0.7;
      // clouds
      if (h > -0.02) {
        float hh = max(h, 0.0) + 0.06;
        vec2 uv = d.xz / hh * 0.55 + vec2(time*0.006, time*0.002);
        float c = fbm(uv*1.3);
        float c2 = fbm(uv*3.1 + 7.3);
        float dens = smoothstep(0.48 - storm*0.28, 0.9 - storm*0.2, c*0.75 + c2*0.35);
        float lightSide = fbm(uv*1.3 - sunDir.xz*0.08) - c;
        vec3 cloudLit = mix(vec3(0.62,0.25,0.3), vec3(1.25,0.55,0.26), pow(sd,4.));
        cloudLit = mix(cloudLit, vec3(0.07,0.065,0.12), storm);
        vec3 cloudDark = mix(vec3(0.12,0.06,0.15), vec3(0.008,0.008,0.016), storm);
        vec3 cc = mix(cloudDark, cloudLit, clamp(0.5 + lightSide*3.0 + (1.-h)*0.3, 0., 1.));
        cc += vec3(1.0,0.45,0.2)*pow(sd,16.)*(1.-dens)*sunK;
        float fade = smoothstep(-0.02, 0.08, h);
        col = mix(col, cc, dens*fade*0.92);
        float fl = flash * (0.4 + 1.6*smoothstep(0.5, 0.95, dot(d, normalize(flashPos))));
        col += vec3(0.4,0.5,0.9) * fl * (0.025 + dens*0.22) * fade;
      }
      gl_FragColor = vec4(col, 1.);
    }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 64, 32), skyMat);
sky.frustumCulled = false;
sky.renderOrder = -10;
scene.add(sky);

/* ---------- Distant mountain ridges (three layers, aerial perspective) ---------- */
function ridgeLayer(radius, height, depth, seed) {
  const rng = mulberry32(seed);
  const N = 360, pos = [], hf = [];
  const ph = [rng() * 10, rng() * 10, rng() * 10];
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * Math.PI * 2;
    let h = 0;
    for (let k = 0; k < 6; k++) { const f = Math.pow(2, k) * 3; h += (1 - Math.abs(Math.sin(t * f + ph[k % 3] * (k + 1)))) / Math.pow(1.9, k); }
    h = Math.pow(h / 1.9, 2.2) * height;
    // keep the sunset gap a little lower
    const toSun = Math.cos(t - Math.atan2(SUN_DIR.x, SUN_DIR.z));
    h *= 1 - 0.45 * Math.pow(Math.max(0, toSun), 6);
    const x = Math.sin(t) * radius, z = Math.cos(t) * radius;
    pos.push(x, -20, z, x, h, z);
    hf.push(0, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('hf', new THREE.Float32BufferAttribute(hf, 1));
  const idx = []; for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  g.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { storm: skyUniforms.storm, depth: { value: depth }, flash: skyUniforms.flash },
    vertexShader: `attribute float hf; varying float vH; varying vec3 vW; void main(){ vH=hf; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */`varying float vH; varying vec3 vW; uniform float storm, depth, flash;
      void main(){
        vec3 dir = normalize(vW);
        float sd = max(dot(normalize(vec3(dir.x,0.,dir.z)), normalize(vec3(${SUN_DIR.x.toFixed(3)},0.,${SUN_DIR.z.toFixed(3)}))),0.);
        vec3 hor = mix(vec3(0.8,0.32,0.18), vec3(0.22,0.1,0.13), storm);
        vec3 far = mix(vec3(0.26,0.12,0.24), vec3(0.08,0.055,0.1), storm) + hor*pow(sd,5.)*0.4;
        vec3 nearC = mix(vec3(0.07,0.05,0.12), vec3(0.03,0.025,0.05), storm);
        vec3 c = mix(nearC, far, depth);
        c = mix(c, hor*0.9 + far*0.3, (1.-vH)*0.55*(0.4+depth));
        c += vec3(0.4,0.5,0.9)*flash*0.15*(1.-depth);
        gl_FragColor = vec4(c,1.);
      }`,
  });
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  return mesh;
}
scene.add(ridgeLayer(1100, 150, 0.82, 3), ridgeLayer(780, 95, 0.6, 9), ridgeLayer(480, 48, 0.38, 17));

/* ---------- Mirror water ---------- */
const RIPPLES = []; // {a, x, z, s, speed}
const waterShader = {
  name: 'MirrorWater',
  uniforms: {
    color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
    time: { value: 0 }, camPos: { value: V3() }, ripples: { value: Array.from({ length: 10 }, () => new THREE.Vector4(0, 0, -99, 0)) },
    deep: { value: new THREE.Color(0x05050d) }, storm: skyUniforms.storm, glowA: { value: V3() }, glowB: { value: V3() }, glowAC: { value: new THREE.Color(0x58c8ff) }, glowBC: { value: new THREE.Color(0xff5a1a) }, glowAmt: { value: new THREE.Vector2() },
  },
  vertexShader: /* glsl */`uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
    void main(){ vUv = textureMatrix*vec4(position,1.); vec4 w = modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
  fragmentShader: GLSL_NOISE + /* glsl */`
    uniform sampler2D tDiffuse; uniform vec3 color, camPos, deep, glowA, glowB, glowAC, glowBC; uniform vec2 glowAmt; uniform float time, storm;
    uniform vec4 ripples[10];
    varying vec4 vUv; varying vec3 vW;
    void main(){
      vec2 p = vW.xz;
      float dist = length(camPos.xz - p);
      float detail = 1. - smoothstep(30., 260., dist);
      vec2 n = vec2(0.);
      n += (vec2(vnoise(p*0.35 + time*0.12), vnoise(p*0.35 - time*0.1 + 17.)) - 0.5) * 0.05;
      n += (vec2(vnoise(p*1.6 + vec2(time*0.5,0.)), vnoise(p*1.7 - vec2(0.,time*0.45) + 5.)) - 0.5) * 0.018 * detail;
      n += (vec2(vnoise(p*6.0 + time), vnoise(p*6.2 - time + 9.)) - 0.5) * 0.006 * detail;
      n *= 1. + storm*1.5;
      float foam = 0.;
      for (int i=0;i<10;i++){
        vec4 r = ripples[i];
        float age = time - r.z;
        if (age > 0. && age < 7.) {
          vec2 dv = p - r.xy; float d = length(dv) + 1e-4;
          float R = age * (2.5 + r.w*3.0);
          float k = d - R;
          float env = exp(-k*k*(1.5/(0.3+r.w))) * exp(-age*0.7) * r.w;
          n += dv/d * sin(k*7.) * env * 0.09;
          foam += env * smoothstep(0.6, 0., abs(k)) * 0.5;
        }
      }
      vec3 V = normalize(camPos - vW);
      float fres = mix(0.32, 1.0, pow(1. - max(V.y, 0.), 5.));
      vec4 uv = vUv; uv.xy += n * uv.w * 0.45;
      vec3 refl = texture2DProj(tDiffuse, uv).rgb;
      vec3 col = mix(deep, refl, fres);
      // light from blades on the water
      float ga = glowAmt.x / (1. + pow(length(p - glowA.xz),2.)*0.6) / (1. + glowA.y*0.4);
      float gb = glowAmt.y / (1. + pow(length(p - glowB.xz),2.)*0.6) / (1. + glowB.y*0.4);
      col += glowAC*ga*0.5 + glowBC*gb*0.5;
      col += vec3(0.9,0.95,1.0) * foam * 0.25;
      gl_FragColor = vec4(col, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};
let water;
function buildWater(w, h) {
  if (water) { scene.remove(water); water.getRenderTarget().dispose(); }
  water = new Reflector(new THREE.PlaneGeometry(4000, 4000), { textureWidth: w, textureHeight: h, clipBias: 0.002, shader: waterShader, multisample: 0 });
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0;
  water.renderOrder = -5;
  scene.add(water);
}

/* ---------- Torii gates ---------- */
function toriiMaterials(clip) {
  const red = new THREE.MeshPhysicalMaterial({ color: 0xb2321f, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.35, side: clip ? THREE.DoubleSide : THREE.FrontSide });
  const black = new THREE.MeshPhysicalMaterial({ color: 0x121014, roughness: 0.5, clearcoat: 0.3, side: clip ? THREE.DoubleSide : THREE.FrontSide });
  const gold = new THREE.MeshStandardMaterial({ color: 0xc89a3c, roughness: 0.35, metalness: 1, side: clip ? THREE.DoubleSide : THREE.FrontSide });
  if (clip) for (const m of [red, black, gold]) m.clippingPlanes = [clip];
  return { red, black, gold };
}
function makeTorii(M, o = {}) {
  const g = new THREE.Group();
  const W = 2.7, Hh = 8.6;
  const add = (geo, m, x, y, z) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.castShadow = true; g.add(me); return me; };
  for (const s of [-1, 1]) {
    if (o.missing === s) continue;
    add(new THREE.CylinderGeometry(0.33, 0.4, Hh, 28), M.red, s * W, Hh / 2 - 0.3, 0);
    add(new THREE.CylinderGeometry(0.43, 0.45, 0.9, 28), M.black, s * W, 0.15, 0);
    add(new THREE.TorusGeometry(0.42, 0.04, 8, 28), M.gold, s * W, 0.62, 0).rotation.x = Math.PI / 2;
  }
  // nuki (tie beam)
  add(new THREE.BoxGeometry(W * 2 + 1.5, 0.42, 0.28), M.red, 0, 6.3, 0);
  // gakuzuka strut + plaque
  add(new THREE.BoxGeometry(0.3, 1.25, 0.24), M.red, 0, 7.05, 0);
  add(new THREE.BoxGeometry(0.75, 1.0, 0.1), M.black, 0, 7.05, 0.16);
  add(new THREE.BoxGeometry(0.62, 0.86, 0.02), M.gold, 0, 7.05, 0.215);
  // shimaki + kasagi with upswept ends
  const bend = (geo, k) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setY(i, p.getY(i) + k * Math.pow(Math.abs(x) / 5.6, 2.4)); } geo.computeVertexNormals(); return geo; };
  add(bend(new THREE.BoxGeometry(W * 2 + 3.4, 0.5, 0.5, 40, 1, 1), 0.35), M.red, 0, 7.9, 0);
  add(bend(new THREE.BoxGeometry(W * 2 + 4.6, 0.42, 0.72, 40, 1, 1), 0.7), M.black, 0, 8.35, 0);
  return g;
}
// background gates
for (const [x, z, s, ry, rz, miss] of [[-44, -70, 1.7, 0.3, 0.07, 0], [52, -110, 2.3, -0.25, 0, 0], [-95, -190, 3.2, 0.5, 0, 0], [26, 52, 1.2, 0.2, -0.05, 1], [-40, 34, 1.4, -0.6, 0, 0], [110, -40, 2.0, -1.1, 0.12, -1]]) {
  const t = makeTorii(toriiMaterials(null), { missing: miss });
  t.position.set(x, -0.6 * s, z); t.scale.setScalar(s); t.rotation.set(0, ry, rz);
  scene.add(t);
}
// hero gate behind the duel: two halves separated by a diagonal cut plane
const CUT = { normal: V3(0.22, 1, 0.05).normalize(), point: V3(0, 4.6, -15) };
const cutPlaneLow = new THREE.Plane(), cutPlaneHigh = new THREE.Plane();
const heroLow = makeTorii(toriiMaterials(cutPlaneLow));
const heroHigh = makeTorii(toriiMaterials(cutPlaneHigh));
const HERO_POS = V3(0, -0.3, -15), HERO_SCALE = 1.25;
for (const t of [heroLow, heroHigh]) { t.position.copy(HERO_POS); t.scale.setScalar(HERO_SCALE); scene.add(t); }
function updateHeroGate(a) {
  // the cut happens at a=46.0 (the sheath click); the upper half slides then falls
  const t = a - 46.05;
  cutPlaneLow.setFromNormalAndCoplanarPoint(CUT.normal.clone().negate(), CUT.point);
  heroHigh.position.copy(HERO_POS); heroHigh.rotation.set(0, 0, 0);
  if (t > 0) {
    const slideDir = V3(1, 0, 0).addScaledVector(CUT.normal, -CUT.normal.x).normalize();
    const s = 0.5 * 2.6 * Math.min(t, 1.0) ** 2 + (t > 1.0 ? (t - 1.0) * 2.6 : 0);
    heroHigh.position.addScaledVector(slideDir, Math.min(s, 6));
    if (t > 0.55) {
      const f = t - 0.55;
      heroHigh.position.y -= 0.5 * 9.8 * f * f;
      heroHigh.rotation.z = Math.min(1.2, f * f * 0.9);
      heroHigh.rotation.x = -Math.min(0.5, f * f * 0.4);
    }
  }
  heroHigh.updateMatrixWorld(true);
  // the plane moves with the falling half
  const p = CUT.point.clone().sub(HERO_POS).applyEuler(heroHigh.rotation).add(heroHigh.position);
  const nrm = CUT.normal.clone().applyEuler(heroHigh.rotation);
  cutPlaneHigh.setFromNormalAndCoplanarPoint(nrm, p);
}

/* ---------- Stone lanterns and rocks ---------- */
const stoneMat = new THREE.MeshStandardMaterial({ color: 0x5b5a63, roughness: 0.9 });
const lampMat = new THREE.MeshStandardMaterial({ color: 0x220d00, emissive: 0xff9a40, emissiveIntensity: 3.2 });
function makeToro() {
  const g = new THREE.Group();
  const add = (geo, m, y) => { const me = new THREE.Mesh(geo, m); me.position.y = y; me.castShadow = true; g.add(me); return me; };
  add(new THREE.CylinderGeometry(0.55, 0.65, 0.3, 6), stoneMat, 0.15);
  add(new THREE.CylinderGeometry(0.16, 0.2, 1.3, 12), stoneMat, 0.95);
  add(new THREE.CylinderGeometry(0.5, 0.42, 0.22, 6), stoneMat, 1.7);
  add(new THREE.BoxGeometry(0.5, 0.45, 0.5), lampMat, 2.03);
  add(new THREE.ConeGeometry(0.85, 0.55, 6), stoneMat, 2.55);
  add(new THREE.SphereGeometry(0.12, 10, 8), stoneMat, 2.9);
  return g;
}
for (const [x, z, r] of [[-11, -9, 0.2], [11, -10, -0.2], [-17, -24, 0.5], [18, -26, 0.1], [-9, 10, 0.4], [13, 12, 0.8], [-26, -4, 0.3], [27, -6, 0.2]]) {
  const t = makeToro(); t.position.set(x, -0.2, z); t.rotation.y = r; scene.add(t);
}
{
  const rng = mulberry32(99);
  for (let i = 0; i < 22; i++) {
    const g = new THREE.IcosahedronGeometry(1, 3);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const v = V3().fromBufferAttribute(p, k); const s = 1 + 0.25 * Math.sin(v.x * 3 + i) * Math.cos(v.y * 2.4 + i) + 0.1 * Math.sin(v.z * 7); v.multiplyScalar(s); p.setXYZ(k, v.x, v.y * 0.6, v.z); }
    g.computeVertexNormals();
    const m = new THREE.Mesh(g, stoneMat);
    const ang = rng() * Math.PI * 2, rad = 14 + rng() * 70;
    m.position.set(Math.sin(ang) * rad, -0.3, Math.cos(ang) * rad - 10);
    m.scale.setScalar(0.5 + rng() * 2.5); m.rotation.y = rng() * 6;
    if (Math.abs(m.position.z) < 6 && Math.abs(m.position.x) < 16) continue;
    if (m.position.z > 8 && Math.abs(m.position.x) < 22) continue;
    scene.add(m);
  }
}

/* ---------- Floating paper lanterns ---------- */
const LANTERNS = [];
const lanternMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.16, 0.2, 0.32, 10), new THREE.MeshStandardMaterial({ color: 0x331200, emissive: 0xff8a2a, emissiveIntensity: 3.0, roughness: 0.8 }), 90);
{
  const rng = mulberry32(5);
  for (let i = 0; i < 90; i++) {
    const ang = rng() * Math.PI * 2, rad = 9 + Math.pow(rng(), 0.7) * 90;
    let x = Math.sin(ang) * rad, z = Math.cos(ang) * rad - 20;
    if (Math.abs(z) < 4 && Math.abs(x) < 14) z += 8;
    LANTERNS.push({ x, z, ph: rng() * 6, sp: 0.05 + rng() * 0.1, s: 0.8 + rng() * 0.6 });
  }
  scene.add(lanternMesh);
}
const _m4 = new THREE.Matrix4(), _q4 = new THREE.Quaternion(), _s4 = V3();
function updateLanterns(a) {
  for (let i = 0; i < LANTERNS.length; i++) {
    const L = LANTERNS[i];
    const x = L.x + Math.sin(a * L.sp + L.ph) * 1.2 + a * 0.05, z = L.z + Math.cos(a * L.sp * 0.8 + L.ph) * 1.2 - a * 0.08;
    let y = 0.12 + Math.sin(a * 1.3 + L.ph) * 0.03;
    // shock waves push them
    _q4.setFromEuler(_eul.set(Math.sin(a + L.ph) * 0.08, L.ph, Math.cos(a * 1.1 + L.ph) * 0.08));
    _m4.compose(V3(x, y, z), _q4, _s4.set(L.s, L.s, L.s));
    lanternMesh.setMatrixAt(i, _m4);
  }
  lanternMesh.instanceMatrix.needsUpdate = true;
}

/* ---------- Cherry petals ---------- */
const PETAL_N = 1400;
const petalGeo = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, 0); s.bezierCurveTo(0.03, 0.02, 0.035, 0.05, 0.012, 0.07); s.lineTo(0, 0.062); s.lineTo(-0.012, 0.07); s.bezierCurveTo(-0.035, 0.05, -0.03, 0.02, 0, 0);
  const g = new THREE.ShapeGeometry(s, 4);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.pow(p.getX(i) * 18, 2) * 0.01);
  g.computeVertexNormals(); g.translate(0, -0.035, 0);
  return g;
})();
const petals = new THREE.InstancedMesh(petalGeo, new THREE.MeshStandardMaterial({ color: 0xffb6c8, emissive: 0x3a0f18, roughness: 0.6, side: THREE.DoubleSide }), PETAL_N);
petals.frustumCulled = false;
scene.add(petals);
const PETALS = [];
{ const rng = mulberry32(11); for (let i = 0; i < PETAL_N; i++) PETALS.push([rng(), rng(), rng(), rng() * 6.28, rng() * 6.28, 0.7 + rng() * 0.8]); }
function updatePetals(a, center, burst) {
  const BOX = 44, H = 16;
  for (let i = 0; i < PETAL_N; i++) {
    const [u, v, w, p1, p2, s] = PETALS[i];
    const wind = a * (1.1 + w * 0.6) * (1 + burst * 0.0);
    let x = u * BOX + wind * WIND.x * 1.6 + Math.sin(a * 0.9 + p1) * 0.6;
    let z = w * BOX + wind * WIND.z * 1.6 + Math.cos(a * 0.7 + p2) * 0.6;
    let y = v * H - a * 0.35 * s + Math.sin(a * 1.7 + p1) * 0.3;
    x = ((x - center.x + BOX * 0.5) % BOX + BOX) % BOX + center.x - BOX * 0.5;
    z = ((z - center.z + BOX * 0.5) % BOX + BOX) % BOX + center.z - BOX * 0.5;
    y = ((y % H) + H) % H + 0.05;
    if (burst > 0) { const dx = x - center.x, dz = z - center.z, d = Math.hypot(dx, dz) + 0.01; const k = burst * 3 / (1 + d * 0.15); x += dx / d * k; z += dz / d * k; y += burst * 2 / (1 + d * 0.2); }
    _q4.setFromEuler(_eul.set(a * 2.1 * s + p1, a * 1.3 + p2, a * 1.7 * s));
    _m4.compose(_s4.set(x, y, z), _q4, V3(s * 1.4, s * 1.4, s * 1.4));
    petals.setMatrixAt(i, _m4);
  }
  petals.instanceMatrix.needsUpdate = true;
}

/* ---------- Low mist ---------- */
const mistUniforms = { time: { value: 0 }, amt: { value: 0.2 }, col: { value: new THREE.Color(0.42, 0.28, 0.38) } };
const mistMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, uniforms: mistUniforms,
  vertexShader: `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
  fragmentShader: GLSL_NOISE + `varying vec3 vW; uniform float time, amt; uniform vec3 col;
    void main(){ vec2 p = vW.xz*0.06 + vec2(time*0.02, time*0.01); float n = fbm(p) * fbm(p*2.3 + 3.); float d = length(vW.xz - cameraPosition.xz);
      float a = smoothstep(0.12, 0.5, n) * amt * smoothstep(2., 18., d) * smoothstep(0.15, 1.2, cameraPosition.y - vW.y);
      gl_FragColor = vec4(col, a); }`,
});
for (let i = 0; i < 3; i++) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), mistMat);
  m.rotation.x = -Math.PI / 2; m.position.y = 0.25 + i * 0.55; m.renderOrder = 5;
  scene.add(m);
}

/* ---------- Lights ---------- */
const hemi = new THREE.HemisphereLight(0x8a7ac8, 0x10101c, 0.45);
scene.add(hemi);
const sunLight = new THREE.DirectionalLight(0xff9a5a, 3.2);
sunLight.position.copy(SUN_DIR).multiplyScalar(50);
scene.add(sunLight);
const keyLight = new THREE.DirectionalLight(0xc8c0ff, 1.3);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.bias = -0.0004;
keyLight.shadow.normalBias = 0.02;
Object.assign(keyLight.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 60 });
scene.add(keyLight, keyLight.target);
const rimLight = new THREE.DirectionalLight(0x6aa0ff, 1.1);
scene.add(rimLight, rimLight.target);
const bladeLightH = new THREE.PointLight(0x5ccaff, 0, 9, 1.6);
const bladeLightK = new THREE.PointLight(0xff6a22, 0, 9, 1.6);
const flashLight = new THREE.PointLight(0xffffff, 0, 30, 1.4);
scene.add(bladeLightH, bladeLightK, flashLight);
scene.fog = new THREE.Fog(0x4a2c3a, 80, 900);
