/* =====================================================================
   Direction: shot list in film time. Each shot returns camera pos, look target, fov, roll.
   ===================================================================== */
const ch = (kind, key, a) => cached(kind, key, a);
const rp = (kind, a) => rootAt(kind, a, V3());
const lerpV = (A, B, t) => A.clone().lerp(B, t);
const orbit = (c, r, ang, h) => V3(c.x + Math.sin(ang) * r, c.y + h, c.z + Math.cos(ang) * r);

const SHOTS = [
  // 1 — the mirror lake at dusk
  { t0: 0, t1: 7, f: (u) => ({ pos: lerpV(V3(7, 1.5, 62), V3(1.8, 0.8, 21), EASE.io(u)), look: lerpV(V3(-2, 4.5, -15), V3(0, 3.0, -15), u), fov: 30, roll: lerpV(V3(0.02, 0, 0), V3(0, 0, 0), u).x }) },
  // 2 — behind Hayate
  { t0: 7, t1: 9.3, f: (u, a) => ({ pos: lerpV(V3(-9.6, 0.55, 1.25), V3(-8.75, 0.75, 0.75), EASE.o(u)), look: V3(-5.5, 1.45, -0.1), fov: 34, roll: -0.03 }) },
  // 3 — his eyes open
  { t0: 9.3, t1: 11.5, f: (u, a) => { const h = ch('hayate', 'head', a); const k = sstep(0.45, 1, u); return { pos: h.clone().add(lerpV(V3(0.24, -0.005, 0.05), V3(0.95, -0.12, 0.42), EASE.io(k))), look: h.clone().add(V3(0, -0.01 - 0.06 * k, 0.03)), fov: lerp(20, 28, k), roll: 0.02 }; } },
  // 4 — her blade ignites
  { t0: 11.5, t1: 13.6, f: (u, a) => { const r = rp('kurenai', a); return { pos: r.clone().add(lerpV(V3(-3.2, 0.7, -2.2), V3(-2.7, 0.8, -1.8), EASE.io(u))), look: r.clone().add(V3(0, 0.9, -0.1)), fov: 30, roll: 0.03 }; } },
  // 5 — Kurenai
  { t0: 13.6, t1: 16, f: (u, a) => { const h = ch('kurenai', 'head', a); return { pos: h.clone().add(V3(-0.95, -0.14, lerp(-0.5, -0.15, u))), look: h.clone().add(V3(0, -0.07, 0)), fov: 27, roll: -0.02 }; } },
  // 6 — wide two-shot, they take stance
  { t0: 16, t1: 19.5, f: (u) => ({ pos: lerpV(V3(0, 1.7, 16.5), V3(0, 1.15, 12.2), EASE.io(u)), look: V3(0, 1.4, 0), fov: 33, roll: 0 }) },
  // 7 — eyes
  { t0: 19.5, t1: 20.15, f: (u, a) => { const h = ch('hayate', 'head', a); return { pos: h.clone().add(V3(0.42, 0.01, lerp(0.2, 0.16, u))), look: h.clone().add(V3(0, 0, 0)), fov: 20, roll: 0.03 }; } },
  { t0: 20.15, t1: 20.8, f: (u, a) => { const h = ch('kurenai', 'head', a); return { pos: h.clone().add(V3(-0.42, 0.01, lerp(-0.2, -0.16, u))), look: h.clone().add(V3(0, 0, 0)), fov: 20, roll: -0.03 }; } },
  // 8 — tracking Hayate's charge
  { t0: 20.8, t1: 21.45, f: (u, a) => { const p = rp('hayate', a); return { pos: V3(p.x - 0.7, 0.42, 1.55), look: V3(p.x + 1.3, 0.85, 0), fov: 38, roll: -0.06 }; } },
  // 9 — she comes straight at us
  { t0: 21.45, t1: 22.0, f: (u, a) => { const c = ch('kurenai', 'chest', a); return { pos: V3(-1.3, 0.55, 1.25), look: c.clone().add(V3(0, -0.15, 0)), fov: 42, roll: 0.05 }; } },
  // 10 — bullet time
  { t0: 22.0, t1: 25.0, f: (u, a) => { const c = V3(0, 1.3, 0); const ang = lerp(0.35, -2.1, EASE.io(u)); return { pos: orbit(c, lerp(2.7, 3.6, u), ang, lerp(-0.6, 0.9, u)), look: c, fov: 36, roll: Math.sin(u * 3) * 0.04 }; } },
  // 11 — they break apart
  { t0: 25.0, t1: 26.2, f: (u) => ({ pos: lerpV(V3(0.3, 1.1, 5.6), V3(0, 1.2, 6.2), u), look: V3(0, 1.15, 0), fov: 34, roll: 0 }) },
  // 12 — the exchange
  { t0: 26.2, t1: 27.0, f: (u, a) => { const c = ch('hayate', 'chest', a); const k = ch('kurenai', 'chest', a); return { pos: c.clone().add(V3(-0.85, 0.32, 0.95)), look: k.clone().add(V3(0, -0.1, 0)), fov: 32, roll: 0.02 }; } },
  { t0: 27.0, t1: 27.75, f: (u) => ({ pos: lerpV(V3(0.6, 0.35, -4.4), V3(-0.4, 0.4, -4.0), u), look: V3(0, 1.25, 0), fov: 40, roll: 0.04 }) },
  { t0: 27.75, t1: 28.5, f: (u, a) => { const c = ch('kurenai', 'chest', a); const h = ch('hayate', 'chest', a); return { pos: c.clone().add(V3(0.85, 0.3, -0.95)), look: h.clone().add(V3(0, -0.1, 0)), fov: 32, roll: -0.02 }; } },
  { t0: 28.5, t1: 29.2, f: (u) => ({ pos: lerpV(V3(1.2, 6.5, 3.2), V3(0.6, 6.0, 2.6), u), look: V3(0, 0.6, 0), fov: 38, roll: 0 }) },
  { t0: 29.2, t1: 30.4, f: (u) => ({ pos: lerpV(V3(0.4, 1.0, 4.4), V3(0.0, 1.2, 3.6), u), look: V3(-0.2, 1.15, 0), fov: 36, roll: 0 }) },
  // 13 — sent flying
  { t0: 30.4, t1: 31.3, f: (u, a) => { const p = ch('hayate', 'chest', a); return { pos: V3(p.x + 2.2, 1.0, 3.6), look: p, fov: 36, roll: 0.03 }; } },
  // 14 — her wind-up
  { t0: 31.3, t1: 32.7, f: (u, a) => { const c = ch('kurenai', 'chest', a); return { pos: c.clone().add(V3(-1.7, -0.45, lerp(1.2, 0.8, u))), look: c.clone().add(V3(0, -0.15, 0)), fov: 30, roll: 0.04 }; } },
  // 15 — the fire wave; he leaps
  { t0: 32.7, t1: 34.7, f: (u, a) => { const h = ch('hayate', 'chest', a); const k = sstep(0.1, 0.7, u); return { pos: V3(3.6, 1.3, 3.0), look: lerpV(V3(-6, 1.0, 0), h, k), fov: lerp(40, 34, k), roll: 0 }; } },
  // 16 — against the storm; lightning answers
  { t0: 34.7, t1: 37.5, f: (u, a) => { const h = ch('hayate', 'chest', a); return { pos: lerpV(V3(-2.2, 0.5, 7.0), V3(-2.8, 0.7, 6.0), u), look: h.clone().add(V3(0, 0.6, 0)), fov: 21, roll: -0.03 }; } },
  // 17 — she calls the fire
  { t0: 37.5, t1: 39.5, f: (u, a) => { const k = rp('kurenai', a); return { pos: orbit(V3(k.x, 0, k.z), 5.2, lerp(0.4, 1.2, u), 1.0), look: V3(k.x, 2.0, k.z), fov: 36, roll: 0 }; } },
  // 18, 19 — close-ups
  { t0: 39.5, t1: 40.4, f: (u, a) => { const h = ch('hayate', 'head', a); return { pos: h.clone().add(V3(0.62, -0.1, lerp(0.42, 0.32, u))), look: h.clone().add(V3(0, -0.04, 0)), fov: 26, roll: 0.06 }; } },
  { t0: 40.4, t1: 41.1, f: (u, a) => { const h = ch('kurenai', 'head', a); return { pos: h.clone().add(V3(-0.5, -0.04, lerp(0.56, 0.48, u))), look: h.clone().add(V3(0, -0.04, 0)), fov: 26, roll: -0.05 }; } },
  // 20 — the dive
  { t0: 41.1, t1: 41.7, f: (u) => ({ pos: V3(2.5, 2.4, 16.5), look: V3(-1.5, lerp(9.5, 4.5, EASE.i2(u)), 0), fov: 44, roll: 0 }) },
  // 21 — collision
  { t0: 41.7, t1: 43.7, f: (u) => ({ pos: orbit(V3(0, 3.1, 0), lerp(7.5, 8.5, u), lerp(-0.25, 0.25, u), lerp(-1.2, -0.6, u)), look: V3(0, 3.1, 0), fov: 40, roll: 0.03 }) },
  // 22 — aftermath
  { t0: 43.7, t1: 47.5, f: (u) => ({ pos: lerpV(V3(0, 1.0, 10.5), V3(0, 1.0, 8.6), EASE.o(u)), look: V3(0, 1.0, 0), fov: 31, roll: 0 }) },
  // 23 — the sheath
  { t0: 47.5, t1: 50.5, f: (u) => ({ pos: lerpV(V3(5.9, 1.15, 1.9), V3(5.6, 1.15, 1.6), u), look: V3(3.5, 1.05, 0), fov: 30, roll: 0 }) },
  // 24 — her blade breaks; the gate falls
  { t0: 50.5, t1: 51.4, f: (u) => ({ pos: lerpV(V3(-5.7, 0.9, 1.7), V3(-5.5, 0.85, 1.5), u), look: V3(-3.5, 0.8, 0), fov: 30, roll: 0 }) },
  { t0: 51.4, t1: 53.3, f: (u) => ({ pos: lerpV(V3(0, 1.3, 13.5), V3(0, 1.4, 12.8), u), look: V3(0, 4.0, -10), fov: 38, roll: 0 }) },
  // 25 — crane out
  { t0: 53.3, t1: 60.1, f: (u) => ({ pos: lerpV(V3(0, 1.4, 12.8), V3(0, 10, 34), EASE.io(u)), look: lerpV(V3(0, 4.0, -10), V3(0, 2.5, -14), u), fov: 36, roll: 0 }) },
];

const SHAKES = [[22.0, 0.22], [26.5, 0.05], [27.1, 0.05], [27.7, 0.06], [28.32, 0.05], [28.88, 0.06], [29.52, 0.06], [30.38, 0.16], [32.82, 0.08], [36.7, 0.3], [38.3, 0.08], [41.7, 0.5], [50.46, 0.04], [52.96, 0.14]];
const _lookM = new THREE.Matrix4();
function shotAt(T) { for (const s of SHOTS) if (T >= s.t0 && T < s.t1) return s; return SHOTS[SHOTS.length - 1]; }
function updateCamera(T, a) {
  const s = shotAt(T);
  const u = clamp((T - s.t0) / (s.t1 - s.t0), 0, 1);
  const c = s.f(u, a);
  // handheld drift + impact shake
  let sh = 0.004;
  for (const [t, k] of SHAKES) if (T > t) sh += k * Math.exp(-(T - t) * 6);
  const off = V3(noise1(T * 2.1) * 0.02 + noise1(T * 31) * sh, noise1(T * 1.7 + 5) * 0.015 + noise1(T * 29 + 3) * sh, noise1(T * 23 + 9) * sh);
  camera.position.copy(c.pos).add(off);
  camera.up.set(0, 1, 0);
  camera.lookAt(c.look);
  camera.rotateZ((c.roll || 0) + noise1(T * 27 + 1) * sh * 0.3);
  if (camera.fov !== c.fov) { camera.fov = c.fov; camera.updateProjectionMatrix(); }
  return s;
}

/* ---------- Post: grade, chromatic aberration, speed lines, impact frames ---------- */
const FinalShader = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, impact: { value: 0 }, impactMode: { value: 0 }, flash: { value: 0 }, fade: { value: 1 }, speed: { value: 0 }, speedC: { value: new THREE.Vector2(0.5, 0.5) }, ca: { value: 0.6 }, grain: { value: 0.045 }, vig: { value: 0.55 }, aspect: { value: ASPECT }, sat: { value: 1.05 }, tint: { value: V3(1, 1, 1) } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float time, impact, impactMode, flash, fade, speed, ca, grain, vig, aspect, sat; uniform vec2 speedC; uniform vec3 tint;
    vec3 contrast(vec3 c){ return clamp((c - 0.42) * 1.12 + 0.42, 0., 10.); }
    varying vec2 vUv;
    float h21(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec2 uv = vUv; vec2 c = uv - 0.5;
      float k = ca * 0.012 * dot(c,c) * 4. + impact*0.01;
      vec3 col;
      col.r = texture2D(tDiffuse, uv - c*k).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv + c*k).b;
      float l = dot(col, vec3(0.299,0.587,0.114));
      col = mix(vec3(l), col, sat);
      // split tone: violet shadows, warm highlights
      col = col + vec3(0.025,0.0,0.05)*(1.-smoothstep(0.,0.5,l)) + vec3(0.03,0.012,-0.02)*smoothstep(0.5,1.,l);
      col *= tint;
      col = contrast(col);
      // speed lines
      if (speed > 0.001) {
        vec2 d = uv - speedC; d.x *= aspect;
        float ang = atan(d.y, d.x); float r = length(d);
        float id = floor(ang * 70.);
        float n = h21(vec2(id, floor(time*20.)));
        float line = step(0.78, n) * smoothstep(0.22, 0.75, r) * smoothstep(0.5, 0.0, abs(fract(ang*70.)-0.5)-0.2);
        col = mix(col, vec3(1.0), line * speed * 0.55);
      }
      // anime impact frame: ink-inverted silhouette
      if (impact > 0.001) {
        float th = smoothstep(0.42, 0.5, l);
        vec3 ink = impactMode < 0.5 ? mix(vec3(1.0,0.98,0.95), vec3(0.02,0.0,0.03), th) : mix(vec3(0.85,0.05,0.08), vec3(0.0), 1.-th);
        col = mix(col, ink, impact);
      }
      col *= 1. - vig * dot(c*vec2(1.0,0.8), c*vec2(1.0,0.8)) * 2.4;
      col += (h21(uv*vec2(1733.,977.) + fract(time*7.3)*91.) - 0.5) * grain;
      col = mix(col, vec3(1.), flash);
      col *= 1. - fade;
      gl_FragColor = vec4(col, 1.);
    }`,
};
// impact frames in film time: [t0, t1, mode]
const IMPACTS = [[22.0, 22.05, 0], [22.05, 22.1, 1], [41.7, 41.76, 0], [41.8, 41.86, 1], [41.9, 41.95, 0], [36.7, 36.74, 0]];
function postParams(T, a) {
  let impact = 0, mode = 0;
  for (const [t0, t1, m] of IMPACTS) if (T >= t0 && T < t1) { impact = 1; mode = m; }
  let flash = 0;
  flash = Math.max(flash, (1 - sstep(41.95, 42.9, T)) * sstep(41.93, 41.96, T));
  flash = Math.max(flash, (1 - sstep(22.1, 22.5, T)) * sstep(22.09, 22.11, T) * 0.6);
  flash = Math.max(flash, (1 - sstep(36.74, 36.9, T)) * sstep(36.73, 36.75, T) * 0.2);
  flash = Math.max(flash, (1 - sstep(50.46, 50.7, T)) * sstep(50.45, 50.47, T) * 0.15);
  const fade = Math.max(1 - sstep(0.0, 2.2, T), sstep(58.6, 59.9, T));
  let speed = 0;
  if (T >= 20.8 && T < 22.0) speed = 0.9;
  if (T >= 30.4 && T < 31.0) speed = 0.7;
  if (T >= 41.1 && T < 41.7) speed = 1.0;
  if (T >= 22.0 && T < 22.6) speed = 0.6 * (1 - (T - 22) / 0.6);
  return { impact, mode, flash, fade, speed };
}
