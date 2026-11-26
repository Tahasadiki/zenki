/* =====================================================================
   Characters
   HAYATE (疾風, "gale")   — silver-haired swordsman, storm-blue coat, katana.
   KURENAI (紅, "crimson") — red-haired duelist, lacquered armor, burning nodachi.
   ===================================================================== */

function skinMat(color) {
  return new THREE.MeshPhysicalMaterial({
    color, roughness: 0.5, metalness: 0, sheen: 0.6, sheenRoughness: 0.6,
    sheenColor: new THREE.Color(0xff9a8a), clearcoat: 0.08, clearcoatRoughness: 0.6,
  });
}
function clothMat(color, rough = 0.85, sheen = 0.5, sheenColor = 0xffffff) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: rough, metalness: 0, sheen, sheenRoughness: 0.5, sheenColor: new THREE.Color(sheenColor) });
}
function metalMat(color, rough = 0.3) { return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 1 }); }
function lacquerMat(color) { return new THREE.MeshPhysicalMaterial({ color, roughness: 0.35, metalness: 0.0, clearcoat: 1, clearcoatRoughness: 0.15 }); }
function hairMat(color, sheenColor) {
  return new THREE.MeshPhysicalMaterial({ color, roughness: 0.42, metalness: 0.0, sheen: 1.0, sheenRoughness: 0.35, sheenColor: new THREE.Color(sheenColor), clearcoat: 0.3, clearcoatRoughness: 0.4 });
}
// double-sided cloth with a different lining color on the back face
function linedClothMat(outer, lining) {
  const m = clothMat(outer, 0.8, 0.6, 0x8899cc);
  m.side = THREE.DoubleSide;
  const lc = new THREE.Color(lining);
  m.onBeforeCompile = (sh) => {
    sh.uniforms.lining = { value: lc };
    sh.fragmentShader = 'uniform vec3 lining;\n' + sh.fragmentShader.replace(
      'vec4 diffuseColor = vec4( diffuse, opacity );',
      'vec4 diffuseColor = vec4( gl_FrontFacing ? diffuse : lining, opacity );');
  };
  return m;
}

/* ---------- Anime eye, drawn in a shader ---------- */
function eyeMaterial(irisColor, shared, side) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    uniforms: { iris: { value: new THREE.Color(irisColor) }, open: shared.open, glow: shared.glow, side: { value: side }, lookX: shared.lookX },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; uniform vec3 iris; uniform float open, glow, side, lookX;
      void main(){
        vec2 p = vUv*2.-1.; p.x *= side;              // +x = outer corner
        float up0 = 0.58 - 0.78*p.x*p.x + 0.16*p.x;
        float lower = -0.40 + 0.46*p.x*p.x - 0.10*p.x;
        float upper = mix(lower+0.02, up0, open);
        float edgeX = 1.-smoothstep(0.90,1.0,abs(p.x));
        float inEye = smoothstep(lower, lower+0.05, p.y) * (1.-smoothstep(upper-0.05, upper, p.y)) * edgeX;
        float lashTop = upper + 0.09 + 0.14*smoothstep(-0.3,1.0,p.x);
        float lash = smoothstep(upper-0.06, upper-0.01, p.y) * (1.-smoothstep(lashTop-0.04, lashTop, p.y)) * (1.-smoothstep(0.98,1.12,abs(p.x)));
        float lowLash = smoothstep(lower-0.05, lower-0.01, p.y)*(1.-smoothstep(lower+0.0, lower+0.03, p.y))*smoothstep(0.1,0.9,p.x)*0.7;
        vec3 col = vec3(0.93,0.93,0.97);
        col *= 0.62 + 0.38*smoothstep(upper-0.02, upper-0.42, p.y);
        vec2 q = (p - vec2(0.02 + lookX*side, -0.03)) * vec2(1.0, 0.86);
        float d = length(q);
        float irisMask = 1.-smoothstep(0.40,0.43,d);
        vec3 ic = mix(iris*0.18, iris*0.9, smoothstep(0.30,-0.38,q.y));
        ic += iris*1.4*smoothstep(0.12,0.36,d)*smoothstep(-0.05,-0.36,q.y);
        ic *= 0.55 + 0.45*smoothstep(0.43,0.31,d);
        float streak = 0.5+0.5*sin(atan(q.y,q.x)*18.);
        ic *= 0.85 + 0.25*streak*smoothstep(0.15,0.38,d);
        ic *= 1. + glow*4.0;
        float pupil = 1.-smoothstep(0.12,0.15,d);
        ic = mix(ic, vec3(0.015) + iris*glow*1.5, pupil);
        col = mix(col, ic, irisMask);
        float hl = 1.-smoothstep(0.075,0.095,length(p-vec2(-0.13*side*side,0.17)));
        float hl2 = 1.-smoothstep(0.03,0.045,length(p-vec2(0.15,-0.2)));
        col = mix(col, vec3(1.6), max(hl, hl2*0.8)*irisMask*open);
        col = mix(col, vec3(0.035,0.025,0.035), max(lash, lowLash));
        float a = max(max(inEye, lash), lowLash);
        if (a < 0.01) discard;
        gl_FragColor = vec4(col, a);
      }`,
  });
}

/* ---------- Face shape ---------- */
function faceDeform(n, r) {
  let x = n.x, y = n.y, z = n.z;
  y *= 1.12;
  if (n.y < 0) {
    const k = -n.y;
    x *= 1 - 0.36 * k * k;
    z *= 1 - 0.10 * k;
    y -= 0.07 * k * k * Math.max(0, n.z);
    if (n.z > 0) z += 0.05 * k * k * n.z;
  }
  x *= 0.88;
  if (n.z < 0) z *= 1.1;
  if (n.z > 0.2) z *= 0.95;
  return V3(x * r, y * r, z * r);
}

function makeHead(cfg, F) {
  const g = new THREE.Group();
  const R = 0.105;
  const geo = new THREE.SphereGeometry(1, 64, 48);
  const p = geo.attributes.position, n = V3();
  for (let i = 0; i < p.count; i++) { n.fromBufferAttribute(p, i).normalize(); const v = faceDeform(n, R); p.setXYZ(i, v.x, v.y, v.z); }
  geo.computeVertexNormals();
  const skin = skinMat(cfg.skin);
  const headMesh = new THREE.Mesh(geo, skin);
  headMesh.castShadow = true;
  g.add(headMesh);
  headMesh.updateMatrixWorld(true);

  // nose & ears
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.008, 0.024, 12), skin);
  nose.position.set(0, -0.026, 0.093); nose.rotation.x = -0.35 + Math.PI; nose.scale.set(1, 1, 0.7);
  g.add(nose);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.026, 16, 12), skin);
    ear.scale.set(0.35, 0.62, 0.45); ear.position.set(s * 0.091, -0.012, -0.004); ear.rotation.y = s * 0.3;
    g.add(ear);
  }
  // eyes placed on the surface by raycasting the head
  const ray = new THREE.Raycaster();
  const shared = { open: { value: 1 }, glow: { value: 0 }, lookX: { value: 0 } };
  F.eye = shared;
  for (const s of [-1, 1]) {
    ray.set(V3(s * 0.037, -0.004, 0.5), V3(0, 0, -1));
    const hit = ray.intersectObject(headMesh)[0];
    const eye = new THREE.Mesh(new THREE.PlaneGeometry(0.046, 0.036), eyeMaterial(cfg.iris, shared, s));
    eye.position.copy(hit.point).addScaledVector(hit.face.normal, 0.0015);
    eye.lookAt(eye.position.clone().add(hit.face.normal.clone().lerp(V3(0, 0, 1), 0.45)));
    eye.renderOrder = 2;
    g.add(eye);
    // brow
    const bx = s * 0.037;
    const brow = new THREE.Mesh(taperTube([
      V3(bx - s * 0.02, 0.026, 0), V3(bx, 0.032, 0), V3(bx + s * 0.022, 0.026 + cfg.browTilt * 0.01, 0)].map((q) => {
        ray.set(V3(q.x, q.y, 0.5), V3(0, 0, -1)); const h = ray.intersectObject(headMesh)[0]; return h.point.addScaledVector(h.face.normal, 0.002);
      }), 0.0028, 0.0012, { tub: 10, rad: 5, flat: 0.5, pow: 1 }), new THREE.MeshBasicMaterial({ color: cfg.brow }));
    g.add(brow);
  }
  // mouth
  const mpts = [-0.013, 0, 0.013].map((x, i) => { ray.set(V3(x, -0.054 + (i === 1 ? -0.0015 : 0), 0.5), V3(0, 0, -1)); const h = ray.intersectObject(headMesh)[0]; return h.point.addScaledVector(h.face.normal, 0.001); });
  g.add(new THREE.Mesh(taperTube(mpts, 0.0016, 0.0009, { tub: 8, rad: 5, flat: 0.5 }), new THREE.MeshBasicMaterial({ color: 0x5a2a2a })));

  // ---- hair ----
  const hm = hairMat(cfg.hair, cfg.hairSheen);
  F.hairMat = hm;
  const capGeo = new THREE.SphereGeometry(1, 48, 32, 0, Math.PI * 2, 0, Math.PI * 0.56);
  capGeo.rotateX(-0.42);
  const cp = capGeo.attributes.position;
  for (let i = 0; i < cp.count; i++) { n.fromBufferAttribute(cp, i).normalize(); const v = faceDeform(n, R * 1.07); cp.setXYZ(i, v.x, v.y + 0.004, v.z - 0.004); }
  capGeo.computeVertexNormals();
  const strands = [capGeo];
  const rng = mulberry32(cfg.seed);
  const dirOf = (th, ph) => V3(Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph));
  const onCap = (d, k = 1.06) => faceDeform(d, R * k);
  if (cfg.style === 'spiky') {
    // swept-back silver spikes
    for (let i = 0; i < 46; i++) {
      const th = 0.15 + rng() * 1.55, ph = Math.PI * (0.25 + rng() * 1.5) * (rng() < 0.5 ? 1 : -1);
      const d = dirOf(th, ph);
      if (d.z > 0.35 && th > 0.6) continue;
      const root = onCap(d, 1.0);
      const grow = d.clone().multiplyScalar(0.6).add(V3(0, 0.25 - th * 0.25, -0.9)).normalize();
      const L = 0.1 + rng() * 0.1 + (th > 1.0 ? 0.05 : 0);
      const side = V3(d.x, 0, 0).multiplyScalar(0.4);
      strands.push(taperTube([
        root.clone().addScaledVector(d, -0.02), root.clone().addScaledVector(grow, L * 0.35).addScaledVector(d, 0.012),
        root.clone().addScaledVector(grow, L * 0.7).add(side.clone().multiplyScalar(L * 0.3)).add(V3(0, 0.01, 0)),
        root.clone().addScaledVector(grow, L).add(side.clone().multiplyScalar(L * 0.6)).add(V3(0, -0.02 * th, 0)),
      ], 0.024 + rng() * 0.012, 0.0008, { flat: 0.55 }));
    }
    // a few upward crown spikes
    for (let i = 0; i < 7; i++) {
      const th = 0.2 + rng() * 0.5, ph = Math.PI + (rng() - 0.5) * 2.2;
      const d = dirOf(th, ph), root = onCap(d, 1.0);
      const grow = d.clone().add(V3(0, 0.6, -0.5)).normalize();
      strands.push(taperTube([root.clone().addScaledVector(d, -0.015), root.clone().addScaledVector(grow, 0.06), root.clone().addScaledVector(grow, 0.13).add(V3(0, -0.01, -0.03))], 0.026, 0.001, { flat: 0.5 }));
    }
  } else {
    // smooth, pulled back toward a high ponytail
    for (let i = 0; i < 30; i++) {
      const th = 0.25 + rng() * 1.3, ph = Math.PI * (0.3 + rng() * 1.4) * (rng() < 0.5 ? 1 : -1);
      const d = dirOf(th, ph);
      if (d.z > 0.3 && th > 0.55) continue;
      const root = onCap(d, 1.0);
      const tie = V3(0, 0.075, -0.095);
      const mid = root.clone().lerp(tie, 0.5).addScaledVector(d, 0.02);
      strands.push(taperTube([root.clone().addScaledVector(d, -0.01), mid, tie.clone().add(V3((rng() - 0.5) * 0.02, 0, 0))], 0.022, 0.012, { flat: 0.45 }));
    }
    // long side locks
    for (const s of [-1, 1]) {
      for (let k = 0; k < 2; k++) {
        const root = onCap(dirOf(0.85 + k * 0.15, s * (0.75 + k * 0.12)), 1.0);
        strands.push(taperTube([root, root.clone().add(V3(s * 0.012, -0.05, 0.012)), root.clone().add(V3(s * 0.008, -0.12, 0.004)), root.clone().add(V3(s * 0.0, -0.2 - k * 0.03, -0.01))], 0.016, 0.001, { flat: 0.5 }));
      }
    }
    // tie ring
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.007, 10, 24), metalMat(0xd2a24a, 0.25));
    ring.position.set(0, 0.078, -0.1); ring.rotation.x = 0.9;
    g.add(ring);
    F.tieLocal = V3(0, 0.08, -0.11);
  }
  // bangs (both)
  const nb = cfg.style === 'spiky' ? 9 : 8;
  for (let i = 0; i < nb; i++) {
    const u = i / (nb - 1) - 0.5;
    const ph = u * 1.9 + (cfg.bangSweep || 0);
    const root = onCap(dirOf(0.42 + Math.abs(u) * 0.35, ph), 1.0);
    const front = onCap(dirOf(1.05 + Math.abs(u) * 0.25, ph * 1.05), 1.13);
    const tip = onCap(dirOf(1.32 + Math.abs(u) * 0.3 - (i % 2) * 0.08, ph * 1.12 + (cfg.bangSweep || 0) * 0.6), 1.08);
    strands.push(taperTube([root.clone().add(V3(0, -0.01, -0.01)), root.clone().lerp(front, 0.45).add(V3(0, 0.01, 0.012)), front, tip], 0.02, 0.0008, { flat: 0.42, tub: 16 }));
  }
  const hairGeo = mergeGeometries(strands.map((s) => s.index ? s.toNonIndexed() : s));
  hairGeo.computeVertexNormals();
  const hair = new THREE.Mesh(hairGeo, hm);
  hair.castShadow = true;
  g.add(hair);
  return g;
}

/* ---------- Swords ---------- */
function bladeGeometry(len, width, curve, thick) {
  const N = 48, verts = [], edgeAttr = [];
  const sec = (s) => {
    let w = width * (1 - 0.28 * s);
    let tipK = 1;
    if (s > 0.9) { tipK = Math.sqrt(Math.max(0, 1 - (s - 0.9) / 0.1)); }
    const z = s * len, yoff = curve * s * s;
    const ts = thick * (1 - 0.4 * s) * tipK, tr = thick * 1.15 * (1 - 0.4 * s) * tipK;
    const top = yoff + w * 0.5 * (s > 0.9 ? lerp(1, -0.6, (s - 0.9) / 0.1) : 1);
    const bot = yoff - w * 0.5 * (s > 0.9 ? lerp(1, 0.2, ((s - 0.9) / 0.1) ** 0.7) : 1);
    const ridge = lerp(top, bot, 0.32);
    return [[ts, top, z, 0], [tr, ridge, z, 0.3], [0, bot, z, 1], [-tr, ridge, z, 0.3], [-ts, top, z, 0]];
  };
  for (let i = 0; i < N; i++) {
    const A = sec(i / N), B = sec((i + 1) / N);
    for (let k = 0; k < 5; k++) {
      const a0 = A[k], a1 = A[(k + 1) % 5], b0 = B[k], b1 = B[(k + 1) % 5];
      for (const v of [a0, b0, a1, a1, b0, b1]) { verts.push(v[0], v[1], v[2]); edgeAttr.push(v[3]); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  g.setAttribute('edge', new THREE.Float32BufferAttribute(edgeAttr, 1));
  g.computeVertexNormals();
  return g;
}
function wrapTexture(c1, c2) {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 256;
  const x = cv.getContext('2d');
  x.fillStyle = c2; x.fillRect(0, 0, 64, 256);
  x.fillStyle = c1;
  for (let i = -1; i < 9; i++) { x.beginPath(); const y = i * 32; x.moveTo(0, y); x.lineTo(32, y + 16); x.lineTo(64, y); x.lineTo(64, y + 10); x.lineTo(32, y + 26); x.lineTo(0, y + 10); x.fill(); }
  const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function makeSword(o) {
  const g = new THREE.Group();
  const blade = new THREE.Group(); g.add(blade);
  const hilt = new THREE.Group(); g.add(hilt);
  const bg = bladeGeometry(o.len, o.width, o.curve, o.thick);
  bg.translate(0, 0, 0.075);
  const steel = new THREE.MeshStandardMaterial({ color: o.steel, metalness: 1, roughness: 0.16 });
  const glowU = { value: 0 }, glowC = { value: new THREE.Color(o.glow) };
  steel.onBeforeCompile = (sh) => {
    sh.uniforms.gAmt = glowU; sh.uniforms.gCol = glowC;
    sh.vertexShader = 'attribute float edge; varying float vEdge;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = edge;');
    sh.fragmentShader = 'uniform float gAmt; uniform vec3 gCol; varying float vEdge;\n' + sh.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n totalEmissiveRadiance += gCol * (0.2*smoothstep(0.55,1.0,vEdge) + gAmt*(0.25+1.3*vEdge*vEdge));');
  };
  const bm = new THREE.Mesh(bg, steel); bm.castShadow = true;
  blade.add(bm);
  // energy aura around the blade
  const aura = new THREE.Mesh(bg.clone().scale(3, 1.25, 1.01), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { amt: glowU, col: glowC, time: { value: 0 } },
    vertexShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; varying float vNear; void main(){ vP=position; vN=normalize(normalMatrix*normal); vec4 mv=modelViewMatrix*vec4(position,1.); vV=normalize(-mv.xyz); vNear=smoothstep(0.6,2.5,-mv.z); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: GLSL_NOISE + `varying vec3 vP; varying vec3 vN; varying vec3 vV; varying float vNear; uniform float amt, time; uniform vec3 col;
      void main(){ float f = pow(1.-abs(dot(vN,vV)), 1.5); float n = fbm(vec2(vP.z*14.-time*9., vP.y*40.+time*3.));
        float a = amt * (0.2 + f) * (0.4+1.2*n) * (0.25 + 0.75*vNear); gl_FragColor = vec4(col*a*0.6, 1.); }`,
  }));
  blade.add(aura);
  g.userData.auraTime = aura.material.uniforms.time;
  // habaki + tsuba + grip
  const gold = metalMat(o.collar, 0.3);
  const habaki = new THREE.Mesh(new THREE.BoxGeometry(o.thick * 3, o.width * 1.15, 0.03), gold); habaki.position.set(0, 0, 0.083); blade.add(habaki);
  const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(o.guard, o.guard, 0.009, 40), metalMat(o.guardColor, 0.45));
  tsuba.rotation.x = Math.PI / 2; tsuba.scale.set(1, 1, 0.8); tsuba.position.z = 0.064; hilt.add(tsuba);
  const tsubaRim = new THREE.Mesh(new THREE.TorusGeometry(o.guard, 0.003, 8, 40), gold);
  tsubaRim.scale.set(1, 0.8, 1); tsubaRim.position.z = 0.064; hilt.add(tsubaRim);
  const tex = wrapTexture(o.wrap1, o.wrap2); tex.repeat.set(1, o.grip / 0.06);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.0155, 0.0145, o.grip, 20, 1), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }));
  grip.rotation.x = Math.PI / 2; grip.scale.set(1, 1, 0.78); grip.position.z = 0.06 - o.grip / 2; hilt.add(grip);
  const kashira = new THREE.Mesh(new THREE.SphereGeometry(0.017, 16, 12), metalMat(o.guardColor, 0.4));
  kashira.scale.set(1, 0.8, 0.8); kashira.position.z = 0.06 - o.grip; hilt.add(kashira);
  g.userData = { ...g.userData, glow: glowU, blade, hilt, len: o.len, base: 0.08, tipZ: 0.075 + o.len };
  return g;
}

/* ---------- Coat skirt: a cloth panel driven by velocity, wind and legs ---------- */
class ClothPanel {
  constructor(material, o) {
    this.o = o;
    const { cols, rows } = o;
    this.geo = new THREE.PlaneGeometry(1, 1, cols, rows);
    this.rest = [];
    const P = this.geo.attributes.position;
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
      const u = c / cols, v = r / rows;
      const ang = lerp(o.a0, o.a1, u);
      const rad = lerp(o.r0, o.r1, Math.pow(v, 0.8));
      this.rest.push({ ang, v, x: Math.sin(ang) * rad * o.xs, y: o.y0 - v * o.len, z: Math.cos(ang) * rad * o.zs });
    }
    for (let i = 0; i < this.rest.length; i++) P.setXYZ(i, this.rest[i].x, this.rest[i].y, this.rest[i].z);
    this.mesh = new THREE.Mesh(this.geo, material);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
  }
  // ctx: { t, velL (local), windL (local), legs:[{p0, dir, r}] in parent-local space }
  update(ctx) {
    const P = this.geo.attributes.position, o = this.o;
    const tmp = V3();
    for (let i = 0; i < this.rest.length; i++) {
      const R = this.rest[i], v = R.v, v2 = v * v;
      let x = R.x, y = R.y, z = R.z;
      const flut = Math.sin(ctx.t * 7.3 + R.ang * 3 + v * 5) * 0.5 + Math.sin(ctx.t * 11.1 - R.ang * 5 + v * 9) * 0.3;
      const dx = (ctx.windL.x - ctx.velL.x * 0.07) * v2 * 0.16;
      const dz = (ctx.windL.z - ctx.velL.z * 0.07) * v2 * 0.16;
      const flutAmp = (0.02 + 0.05 * Math.min(1, ctx.velL.length() * 0.15 + ctx.windL.length() * 0.3)) * v;
      x += clamp(dx, -0.55, 0.55) + Math.sin(R.ang) * flut * flutAmp;
      z += clamp(dz, -0.55, 0.55) + Math.cos(R.ang) * flut * flutAmp;
      const lift = Math.min(0.5, (Math.abs(dx) + Math.abs(dz)) * 0.6);
      y += lift * v + ctx.velL.y * -0.01 * v2;
      // push out of legs
      for (const L of ctx.legs) {
        const t = clamp((L.p0.y - y) / Math.max(0.2, -L.dir.y), 0, 0.95);
        tmp.copy(L.p0).addScaledVector(L.dir, t);
        const ex = x - tmp.x, ez = z - tmp.z, dd = Math.hypot(ex, ez);
        const rr = L.r + 0.02;
        if (dd < rr) { const k = rr / Math.max(dd, 1e-4); x = tmp.x + ex * k; z = tmp.z + ez * k; }
      }
      P.setXYZ(i, x, y, z);
    }
    P.needsUpdate = true;
    this.geo.computeVertexNormals();
  }
}

/* =====================================================================
   Fighter assembly
   ===================================================================== */
const CHAR_CFG = {
  hayate: {
    skin: 0xf2d6c6, hair: 0xd9e2ee, hairSheen: 0x9fc4ff, iris: 0x56d6ff, brow: 0x8d97a8, browTilt: 1.2, seed: 7, style: 'spiky', bangSweep: 0.15,
    top: 0x161d33, lining: 0x2a4f93, arm: 0x161d33, legs: 0x101117, boots: 0x09090c, trim: 0xc7d2e4, scale: 1.0,
  },
  kurenai: {
    skin: 0xe9c1a7, hair: 0xa8101c, hairSheen: 0xff6a4a, iris: 0xff7a1a, brow: 0x5c0a10, browTilt: -0.8, seed: 21, style: 'tail', bangSweep: -0.35,
    top: 0x0f0c11, lining: 0x7e0d16, arm: null, legs: 0x141016, boots: 0x0c0a0c, trim: 0xd4a548, scale: 0.97,
  },
};

function makeFighter(kind) {
  const cfg = CHAR_CFG[kind];
  const isH = kind === 'hayate';
  const F = { kind, cfg, joints: {}, root: new THREE.Group(), world: [], cloth: [] };
  const root = F.root;
  const J = (name, parent, x, y, z) => { const o = new THREE.Group(); o.name = name; o.position.set(x, y, z); parent.add(o); F.joints[name] = o; return o; };
  const add = (parent, geo, mat, x = 0, y = 0, z = 0, cast = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; };

  const hips = J('hips', root, 0, 0.99, 0);
  const spine = J('spine', hips, 0, 0.1, 0);
  const chest = J('chest', spine, 0, 0.17, 0);
  const neck = J('neck', chest, 0, 0.235, -0.008);
  const head = J('head', neck, 0, 0.085, 0.006);
  const lSh = J('lShoulder', chest, 0.172, 0.18, -0.018), lEl = J('lElbow', lSh, 0, -0.285, 0), lWr = J('lWrist', lEl, 0, -0.255, 0);
  const rSh = J('rShoulder', chest, -0.172, 0.18, -0.018), rEl = J('rElbow', rSh, 0, -0.285, 0), rWr = J('rWrist', rEl, 0, -0.255, 0);
  const lHp = J('lHip', hips, 0.094, -0.06, 0), lKn = J('lKnee', lHp, 0, -0.44, 0), lAn = J('lAnkle', lKn, 0, -0.42, 0);
  const rHp = J('rHip', hips, -0.094, -0.06, 0), rKn = J('rKnee', rHp, 0, -0.44, 0), rAn = J('rAnkle', rKn, 0, -0.42, 0);
  for (const n of ['lEnd', 'rEnd']) { const w = n === 'lEnd' ? lWr : rWr; J(n, w, 0, -0.08, 0); }
  J('lToe', lAn, 0, -0.06, 0.14); J('rToe', rAn, 0, -0.06, 0.14);

  const skin = skinMat(cfg.skin);
  const top = clothMat(cfg.top, 0.8, 0.5, isH ? 0x6f86c9 : 0x704050);
  const legs = clothMat(cfg.legs, 0.85, 0.4, 0x666677);
  const boots = new THREE.MeshPhysicalMaterial({ color: cfg.boots, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.3 });
  const trim = metalMat(cfg.trim, 0.28);
  F.mats = { skin, top };

  // torso
  add(hips, new THREE.SphereGeometry(0.14, 32, 20).scale(1.08, 0.72, 0.8), legs, 0, -0.03, 0);
  add(spine, limbUp(0.18, 0.118, 0.122, { bulge: -0.04, at: 0.5, xs: 1.1, zs: 0.76 }), top);
  add(chest, limbUp(0.25, 0.12, 0.1, { bulge: 0.26, at: 0.55, xs: 1.18, zs: 0.7 }), top);
  const clav = add(chest, new THREE.CapsuleGeometry(0.058, 0.25, 8, 16), top, 0, 0.18, -0.018); clav.rotation.z = Math.PI / 2; clav.scale.set(1, 1, 0.8);
  add(neck, limbUp(0.12, 0.047, 0.041, { bulge: 0 }), skin, 0, -0.03, 0);
  const headG = makeHead(cfg, F); headG.position.set(0, 0.095, 0.012); head.add(headG);
  F.headG = headG;

  // arms
  const armMat = cfg.arm != null ? clothMat(cfg.arm, 0.8, 0.5, 0x6f86c9) : skin;
  for (const [sh, el, wr, s] of [[lSh, lEl, lWr, 1], [rSh, rEl, rWr, -1]]) {
    add(sh, new THREE.SphereGeometry(0.056, 24, 16).scale(0.95, 1, 0.9), armMat, s * 0.002, -0.015, 0);
    add(sh, limbGeo(0.29, 0.054, 0.041, { bulge: 0.12, at: 0.35 }), armMat);
    add(el, limbGeo(0.26, 0.044, 0.031, { bulge: 0.16, at: 0.22 }), armMat);
    // fist
    const fist = new THREE.Group(); wr.add(fist);
    add(fist, new THREE.BoxGeometry(0.075, 0.08, 0.05, 3, 3, 3).toNonIndexed(), skin, 0, -0.045, 0.004);
    for (let f = 0; f < 4; f++) {
      const fg = add(fist, new THREE.CapsuleGeometry(0.0105, 0.035, 4, 10), skin, s * (0.026 - f * 0.017), -0.075, 0.022);
      fg.rotation.x = Math.PI / 2;
    }
    const th = add(fist, new THREE.CapsuleGeometry(0.011, 0.03, 4, 10), skin, -s * 0.032, -0.05, 0.03); th.rotation.set(0.6, 0, -s * 0.5);
    F.joints[(s > 0 ? 'l' : 'r') + 'Fist'] = fist;
  }
  // legs + boots
  for (const [hp, kn, an, s] of [[lHp, lKn, lAn, 1], [rHp, rKn, rAn, -1]]) {
    add(hp, limbGeo(0.45, 0.088, 0.053, { bulge: 0.08, at: 0.2 }), legs);
    add(kn, limbGeo(0.43, 0.058, 0.037, { bulge: 0.16, at: 0.25 }), isH ? legs : legs);
    // boot shaft + foot
    add(kn, limbGeo(0.2, 0.05, 0.043, { bulge: 0.05 }), boots, 0, -0.24, 0);
    const foot = add(an, new THREE.CapsuleGeometry(0.042, 0.17, 6, 16), boots, 0, -0.04, 0.06);
    foot.rotation.x = Math.PI / 2; foot.scale.set(1, 1, 0.62);
    add(an, new THREE.BoxGeometry(0.08, 0.02, 0.24), boots, 0, -0.066, 0.06);
  }

  if (isH) {
    // collar, belt, trims
    const col = add(chest, new THREE.CylinderGeometry(0.07, 0.078, 0.085, 32, 1, true, 0.5, Math.PI * 2 - 1.0), linedClothMat(cfg.top, cfg.lining), 0, 0.262, -0.012);
    col.material.side = THREE.DoubleSide;
    add(chest, new THREE.BoxGeometry(0.01, 0.42, 0.006), trim, 0.012, 0.07, 0.093).rotation.x = -0.12;
    const belt = add(hips, new THREE.TorusGeometry(0.148, 0.02, 10, 40), new THREE.MeshPhysicalMaterial({ color: 0x0b0b10, roughness: 0.4, clearcoat: 0.5 }), 0, 0.075, 0);
    belt.rotation.x = Math.PI / 2; belt.scale.set(1.1, 0.82, 1);
    add(hips, new THREE.BoxGeometry(0.05, 0.04, 0.012), trim, 0, 0.075, 0.13);
    for (const s of [-1, 1]) { const cuff = add(s > 0 ? lEl : rEl, new THREE.TorusGeometry(0.036, 0.006, 8, 24), trim, 0, -0.232, 0); cuff.rotation.x = Math.PI / 2; }
    // long coat skirt, split at front and back
    const coatMat = linedClothMat(cfg.top, cfg.lining);
    for (const [a0, a1] of [[0.32, Math.PI - 0.05], [Math.PI + 0.05, Math.PI * 2 - 0.32]]) {
      const p = new ClothPanel(coatMat, { cols: 16, rows: 16, a0, a1, r0: 0.158, r1: 0.33, xs: 1.08, zs: 0.86, y0: 0.08, len: 0.92 });
      hips.add(p.mesh); F.cloth.push(p);
    }
    // scabbard on the left hip
    const saya = new THREE.Group(); saya.position.set(0.17, 0.03, 0.08); saya.rotation.set(-0.38, -0.12, 0.05); hips.add(saya);
    const sm = add(saya, new THREE.CylinderGeometry(0.019, 0.016, 0.82, 16), lacquerMat(0x0a0a10), 0, 0, -0.41); sm.rotation.x = Math.PI / 2; sm.scale.set(1, 1.0, 0.72);
    const kg = add(saya, new THREE.TorusGeometry(0.019, 0.004, 8, 20), trim, 0, 0, 0); kg.scale.set(1, 0.75, 1);
    F.saya = saya;
    // scarf: wrap + two tails
    const scarfMat = clothMat(0xe8ebf2, 0.9, 0.8, 0xbfd4ff); scarfMat.side = THREE.DoubleSide;
    const wrap = add(neck, new THREE.TorusGeometry(0.062, 0.03, 12, 32), scarfMat, 0, 0.02, 0); wrap.rotation.x = Math.PI / 2 + 0.15; wrap.scale.set(1, 0.85, 1.25);
    F.ribbons = [0, 1].map((k) => ({ rib: new DynRibbon(22, scarfMat), len: k ? 1.15 : 1.45, width: 0.085, anchor: V3(k ? -0.03 : 0.035, 0.02, -0.06), joint: neck, grav: 0.18, phase: k * 1.7 }));
  } else {
    // gold neckline + obi sash + bow + pauldron + gauntlets + hakama
    const nl = add(chest, new THREE.TorusGeometry(0.05, 0.006, 8, 28), trim, 0, 0.24, -0.005); nl.rotation.x = Math.PI / 2;
    add(chest, limbUp(0.08, 0.049, 0.05, { bulge: 0 }), top, 0, 0.225, -0.008);
    const obiMat = clothMat(0x9e0f1b, 0.7, 0.8, 0xff8a7a);
    add(spine, new THREE.CylinderGeometry(0.135, 0.14, 0.13, 36, 1, true).scale(1.12, 1, 0.82), obiMat, 0, 0.03, 0).material.side = THREE.DoubleSide;
    const obiTrim = add(spine, new THREE.TorusGeometry(0.143, 0.005, 8, 40), trim, 0, 0.09, 0); obiTrim.rotation.x = Math.PI / 2; obiTrim.scale.set(1.12, 0.82, 1);
    const bow = add(spine, new THREE.SphereGeometry(0.06, 16, 12).scale(1.6, 0.8, 0.6), obiMat, 0, 0.03, -0.13);
    // hakama: wide trousers
    const hak = linedClothMat(0x141016, 0x6a0b14);
    for (const [hp, kn] of [[lHp, lKn], [rHp, rKn]]) {
      add(hp, limbGeo(0.46, 0.11, 0.105, { bulge: 0.1, at: 0.3, cap1: 0.01 }), hak);
      const low = add(kn, new THREE.CylinderGeometry(0.1, 0.17, 0.36, 24, 1, true), hak, 0, -0.17, 0.0);
      low.material = hak;
    }
    F.joints.lAnkle.children.forEach(() => {});
    // gauntlets
    const gaunt = new THREE.MeshPhysicalMaterial({ color: 0x2a0d10, metalness: 0.7, roughness: 0.32, clearcoat: 0.6 });
    for (const [el, s] of [[lEl, 1], [rEl, -1]]) {
      add(el, limbGeo(0.2, 0.05, 0.04, { bulge: 0.1, at: 0.4 }), gaunt, 0, -0.05, 0);
      const r1 = add(el, new THREE.TorusGeometry(0.046, 0.005, 8, 24), trim, 0, -0.06, 0); r1.rotation.x = Math.PI / 2;
      const r2 = add(el, new THREE.TorusGeometry(0.039, 0.005, 8, 24), trim, 0, -0.245, 0); r2.rotation.x = Math.PI / 2;
    }
    // layered pauldron on the left shoulder
    const pl = lacquerMat(0x8a0f17);
    for (let i = 0; i < 3; i++) {
      const plate = add(lSh, new THREE.SphereGeometry(0.095 - i * 0.008, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), pl, 0.012, 0.02 - i * 0.04, 0);
      plate.scale.set(1.05, 0.75, 1.1); plate.rotation.z = -0.35 - i * 0.05; plate.material.side = THREE.DoubleSide;
      const under = add(lSh, new THREE.SphereGeometry(0.098 - i * 0.008, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.43), trim, 0.012, 0.016 - i * 0.04, 0);
      under.scale.set(1.05, 0.75, 1.1); under.rotation.z = -0.35 - i * 0.05; under.material = trim.clone(); under.material.side = THREE.BackSide;
    }
    // ponytail strands + sash tails
    const hm = F.hairMat;
    F.tails = [
      { tube: new DynTube(16, 10, (u) => 0.04 * (1 - u) ** 0.8 + 0.003, hm), len: 0.72, off: V3(0, 0, 0), phase: 0 },
      { tube: new DynTube(16, 8, (u) => 0.026 * (1 - u) ** 0.9 + 0.002, hm), len: 0.62, off: V3(0.018, -0.01, 0.0), phase: 1.3 },
      { tube: new DynTube(16, 8, (u) => 0.024 * (1 - u) ** 0.9 + 0.002, hm), len: 0.58, off: V3(-0.02, -0.005, 0.0), phase: 2.1 },
    ];
    const sashMat = obiMat.clone(); sashMat.side = THREE.DoubleSide;
    F.ribbons = [0, 1].map((k) => ({ rib: new DynRibbon(20, sashMat), len: k ? 0.85 : 1.05, width: 0.075, anchor: V3(k ? -0.05 : 0.05, 0.02, -0.16), joint: spine, grav: 0.55, phase: k * 2.2 }));
    void bow;
  }

  // sword in the right fist; blade along the fist's +Z
  const sword = makeSword(isH
    ? { len: 0.76, width: 0.031, curve: 0.022, thick: 0.0042, steel: 0xc9d3de, glow: 0x6fd8ff, collar: 0xd9c38a, guard: 0.04, guardColor: 0x22252c, wrap1: '#1d2a4c', wrap2: '#d8dde8', grip: 0.26 }
    : { len: 0.98, width: 0.038, curve: 0.03, thick: 0.0048, steel: 0x8d8790, glow: 0xff5a1a, collar: 0xd4a548, guard: 0.048, guardColor: 0x2b0b0e, wrap1: '#7e0d16', wrap2: '#120a0c', grip: 0.32 });
  sword.position.set(0, -0.052, 0.004);
  F.joints.rFist.add(sword);
  F.sword = sword;
  if (isH) {
    // a second hilt that sits in the scabbard after the sheath
    const sheathed = makeSword({ len: 0.0, width: 0.031, curve: 0, thick: 0.004, steel: 0xc9d3de, glow: 0x6fd8ff, collar: 0xd9c38a, guard: 0.04, guardColor: 0x22252c, wrap1: '#1d2a4c', wrap2: '#d8dde8', grip: 0.26 });
    sheathed.userData.blade.visible = false;
    sheathed.rotation.y = Math.PI; sheathed.position.z = 0.065;
    F.saya.add(sheathed); sheathed.visible = false; F.sheathedHilt = sheathed;
  } else {
    // a loose blade tip used when the nodachi snaps
    const tip = makeSword({ len: 0.98, width: 0.038, curve: 0.03, thick: 0.0048, steel: 0x8d8790, glow: 0xff5a1a, collar: 0xd4a548, guard: 0.001, guardColor: 0x2b0b0e, wrap1: '#000', wrap2: '#000', grip: 0.001 });
    tip.userData.hilt.visible = false;
    tip.visible = false; F.brokenTip = tip;
    F.world.push(tip);
  }
  // world-space dynamic pieces
  for (const r of F.ribbons) F.world.push(r.rib.mesh);
  if (F.tails) for (const t of F.tails) F.world.push(t.tube.mesh);

  root.scale.setScalar(cfg.scale);
  root.traverse((o) => { if (o.isMesh && o.castShadow === undefined) o.castShadow = true; });
  return F;
}
