/* =====================================================================
   Assembly, frame update, UI
   ===================================================================== */
const H = makeFighter('hayate');
const K = makeFighter('kurenai');
const FIGHTERS = [H, K];
for (const F of FIGHTERS) { scene.add(F.root); for (const w of F.world) scene.add(w); }

// environment lighting from the sky itself
const pmrem = new THREE.PMREMGenerator(renderer);
const envScene = new THREE.Scene();
envScene.add(new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), skyMat));
let envRT = null, envStorm = -1;
function refreshEnv(storm) {
  if (Math.abs(storm - envStorm) < 0.08 && envRT) return;
  envStorm = storm;
  const old = envRT;
  envRT = pmrem.fromScene(envScene, 0.02, 1, 3000);
  scene.environment = envRT.texture;
  if (old) old.dispose();
}
scene.environmentIntensity = 0.4;

/* ---------- post ---------- */
const composer = new EffectComposer(renderer);
const renderPass = new RenderPass(scene, camera);
const bloom = new UnrealBloomPass(new THREE.Vector2(512, 256), 0.6, 0.35, 1.0);
const outPass = new OutputPass();
const finalPass = new ShaderPass(FinalShader);
composer.addPass(renderPass); composer.addPass(bloom); composer.addPass(outPass); composer.addPass(finalPass);

let pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5);
let viewW = 0, viewH = 0;
function resize() {
  const stage = document.getElementById('stage');
  const cs = getComputedStyle(stage);
  const W = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const Hh = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
  let w = W, h = Math.round(W / ASPECT);
  if (h > Hh) { h = Hh; w = Math.round(Hh * ASPECT); }
  viewW = w; viewH = h;
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(w, h);
  buildWater(Math.round(w * pixelRatio * 0.5), Math.round(h * pixelRatio * 0.5));
  camera.aspect = ASPECT; camera.updateProjectionMatrix();
  document.documentElement.style.setProperty('--film-w', w + 'px');
  document.documentElement.style.setProperty('--film-h', h + 'px');
}

/* ---------- special per-frame states ---------- */
let tipM0 = null;
const tipPlane = new THREE.Plane(), bladePlane = new THREE.Plane();
function prepareSnap() {
  poseFighter(K, 46.0);
  tipM0 = K.sword.matrixWorld.clone();
  const steel = K.sword.userData.blade.children[0].material;
  steel.clippingPlanes = [bladePlane];
  K.sword.userData.blade.children[1].material.clippingPlanes = [bladePlane];
  K.brokenTip.traverse((o) => { if (o.material) { o.material = o.material.clone(); o.material.clippingPlanes = [tipPlane]; } });
  K.brokenTip.matrixAutoUpdate = false;
}
const BREAK_S = 0.5;
function sheathOverride(a) {
  if (a < 44.35 || a >= 46.0) return;
  const w = sstep(44.35, 44.8, a), s = sstep(44.9, 45.95, a);
  const J = H.joints, saya = H.saya;
  saya.updateWorldMatrix(true, false);
  const sq = saya.getWorldQuaternion(new THREE.Quaternion());
  const fwd = V3(0, 0, 1).applyQuaternion(sq);
  const mouth = V3().setFromMatrixPosition(saya.matrixWorld);
  const desiredQ = sq.clone().multiply(new THREE.Quaternion().setFromAxisAngle(V3(0, 1, 0), Math.PI));
  const swordPos = mouth.clone().addScaledVector(fwd, 0.065 + (1 - s) * 0.45);
  const wristPos = V3(0, 0.052, -0.004).applyQuaternion(desiredQ).add(swordPos);
  const cur = V3().setFromMatrixPosition(J.rWrist.matrixWorld);
  solveTwoBone(J.rShoulder, J.rElbow, J.rWrist, cur.lerp(wristPos, w), J.chest.localToWorld(V3(-0.6, -0.3, -0.5)), -1, 1);
  const wq = J.rWrist.getWorldQuaternion(new THREE.Quaternion()).slerp(desiredQ, w);
  J.rWrist.quaternion.copy(J.rElbow.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(wq));
  J.rWrist.updateMatrixWorld(true);
  const lt = mouth.clone().addScaledVector(fwd, -0.03).add(V3(0, 0.055, 0));
  solveTwoBone(J.lShoulder, J.lElbow, J.lWrist, lt, J.chest.localToWorld(V3(0.6, -0.4, -0.4)), -1, sstep(44.3, 44.7, a));
}
function updateStates(T, a) {
  sheathOverride(a);
  // Hayate's eyes
  const hOpen = T < 9.3 ? 1 : T < 9.62 ? 0.04 : sstep(9.62, 9.82, T);
  const blinkH = Math.max(0, 1 - Math.abs(((a + 1.3) % 4.7) - 0.08) * 14);
  H.eye.open.value = Math.max(0.04, hOpen * (1 - blinkH * (a < 33 || a > 40 ? 1 : 0)) * (T > 19.5 && T < 20.15 ? 0.72 : 1));
  H.eye.glow.value = Math.max(sstep(9.62, 9.8, T) * (1 - sstep(9.9, 11.0, T)) * 0.8, (T > 19.5 && T < 20.15) ? 0.5 : 0, sstep(33.9, 34.2, a) * (1 - sstep(39.6, 41, a)) * 0.9);
  const blinkK = Math.max(0, 1 - Math.abs(((a + 2.9) % 5.3) - 0.08) * 14);
  K.eye.open.value = Math.max(0.04, (1 - blinkK * (a < 34 || a > 40 ? 1 : 0)) * (T > 20.15 && T < 20.8 ? 0.7 : 1));
  K.eye.glow.value = Math.max((T > 20.15 && T < 20.8) ? 0.6 : 0, sstep(35.5, 36, a) * (1 - sstep(39.6, 41, a)) * 0.9, (T > 13.6 && T < 16) ? 0.18 : 0);
  // blades
  const hg = sstep(33.95, 34.05, a) * (1 - sstep(39.7, 42.5, a)) * (0.75 + 0.25 * hash1(Math.floor(a * 30)));
  H.sword.userData.glow.value = hg * 0.85;
  const kg = sstep(12.25, 12.6, a) * (1 - sstep(45.95, 46.05, a)) * (0.45 + 0.5 * sstep(35.5, 36.3, a) * (1 - sstep(38.95, 39.4, a)) + 0.08 * Math.sin(a * 23));
  K.sword.userData.glow.value = kg;
  H.sword.userData.auraTime.value = a; K.sword.userData.auraTime.value = a;
  // the sheath
  const sheathed = a >= 46.0;
  H.sword.visible = !sheathed;
  H.sheathedHilt.visible = sheathed;
  // the break
  const broken = a >= 46.0;
  const blade = K.sword.userData.blade;
  blade.children[0].material.clippingPlanes = broken ? [bladePlane] : null;
  blade.children[1].material.clippingPlanes = broken ? [bladePlane] : null;
  K.brokenTip.visible = broken && a < 47.5;
  if (broken) {
    const L = K.sword.userData.len;
    const bp = V3(0, 0, 0.075 + L * BREAK_S).applyMatrix4(K.sword.matrixWorld);
    const dir = V3(0, 0, 1).transformDirection(K.sword.matrixWorld);
    bladePlane.setFromNormalAndCoplanarPoint(dir.clone().negate(), bp);
    const dt = a - 46.0;
    const pivot = V3(0, 0, 0.075 + L * BREAK_S).applyMatrix4(tipM0);
    const R = new THREE.Matrix4().makeRotationAxis(V3(0, 0, 1), dt * 2.4);
    const M = new THREE.Matrix4().makeTranslation(pivot.x + dt * 0.5, pivot.y - Math.min(4.9 * dt * dt, 3), pivot.z + dt * 0.4)
      .multiply(R).multiply(new THREE.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z)).multiply(tipM0);
    K.brokenTip.matrix.copy(M); K.brokenTip.matrixWorld.copy(M);
    K.brokenTip.children.forEach((c) => c.updateMatrixWorld(true));
    const tp = V3(0, 0, 0.075 + L * BREAK_S).applyMatrix4(M), td = V3(0, 0, 1).transformDirection(M);
    tipPlane.setFromNormalAndCoplanarPoint(td, tp);
    K.brokenTip.updateMatrixWorld(true);
  }
  return { hg, kg };
}

/* ---------- overlays ---------- */
const OV = {
  title: document.getElementById('ov-title'), hayate: document.getElementById('ov-hayate'), kurenai: document.getElementById('ov-kurenai'), end: document.getElementById('ov-end'),
};
function overlayAlpha(T, t0, t1, fi = 0.6, fo = 0.8) { return sstep(t0, t0 + fi, T) * (1 - sstep(t1 - fo, t1, T)); }
function updateOverlays(T) {
  OV.title.style.opacity = overlayAlpha(T, 2.0, 6.6, 1.2, 1.0);
  OV.hayate.style.opacity = overlayAlpha(T, 9.9, 11.4, 0.35, 0.4);
  OV.kurenai.style.opacity = overlayAlpha(T, 14.0, 15.9, 0.35, 0.45);
  OV.end.style.opacity = overlayAlpha(T, 55.0, 59.2, 1.4, 1.2);
  OV.hayate.style.transform = `translateX(${(1 - sstep(9.9, 10.4, T)) * -24}px)`;
  OV.kurenai.style.transform = `translateX(${(1 - sstep(14.0, 14.5, T)) * 24}px)`;
}

/* ---------- the frame ---------- */
const _c = V3();
function renderFrame(T) {
  const a = actionTime(T);
  for (const F of FIGHTERS) poseFighter(F, a);
  const { hg, kg } = updateStates(T, a);
  for (const F of FIGHTERS) updateSecondary(F, a, T);
  updateHeroGate(a);

  const s = updateCamera(T, a);
  camera.updateMatrixWorld();

  // sky & weather
  const storm = sstep(32.3, 34.0, a) * (1 - sstep(39.4, 43.5, a));
  WORLD.storm = storm;
  skyUniforms.time.value = a + 40;
  skyUniforms.storm.value = storm;
  const bolt = updateBolts(a, camera.position);
  const colFlash = sstep(38.98, 39.02, a) * (1 - sstep(39.02, 39.6, a));
  skyUniforms.flash.value = Math.max(bolt.skyFlash, colFlash * 2);
  skyUniforms.flashPos.value.copy(bolt.flashPos).normalize();
  refreshEnv(storm);
  scene.fog.color.setRGB(lerp(0.3, 0.08, storm), lerp(0.16, 0.06, storm), lerp(0.22, 0.1, storm));
  sunLight.intensity = lerp(3.2, 0.4, storm);
  hemi.intensity = lerp(0.45, 0.25, storm) + bolt.skyFlash * 0.5;
  scene.environmentIntensity = lerp(0.4, 0.2, storm) + bolt.skyFlash * 0.25;

  // action centre (for shadows, petals)
  const hp = rootAt('hayate', a, V3()), kp = rootAt('kurenai', a, V3());
  _c.lerpVectors(hp, kp, 0.5); _c.y = 0;
  if (hp.distanceTo(kp) > 9) _c.copy(s === SHOTS[0] ? V3(0, 0, 0) : _c);
  keyLight.target.position.copy(_c).setY(1);
  keyLight.position.copy(_c).add(V3(-4, 9, 8));
  const span = Math.min(9, 2.5 + hp.distanceTo(kp) * 0.6);
  const sc = keyLight.shadow.camera;
  if (sc.right !== span) { sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.updateProjectionMatrix(); }
  rimLight.position.copy(_c).add(V3(6, 3, -10)); rimLight.target.position.copy(_c);

  // blade lights
  bladePoint('hayate', a, 0.5, bladeLightH.position); bladeLightH.intensity = hg * 1.2;
  bladePoint('kurenai', a, 0.5, bladeLightK.position); bladeLightK.intensity = kg * 0.9;
  // impact flash light
  let fl = 0, flp = V3(0, 1.3, 0);
  for (const [t, st] of CLASHES) if (a >= t && a - t < 0.5) { const k = st * 30 * Math.exp(-(a - t) * 14); if (k > fl) { fl = k; flp = contactPoint(t); } }
  if (a >= 39.0 && a < 40) { const k = 120 * Math.exp(-(a - 39) * 5); if (k > fl) { fl = k; flp = V3(0, 3.2, 0); } }
  if (a >= 34.0 && a < 34.5) { const k = 60 * Math.exp(-(a - 34) * 6); if (k > fl) { fl = k; flp = cached('hayate', 'tip', a); } }
  flashLight.intensity = fl; flashLight.position.copy(flp);

  // water
  const wu = water.material.uniforms;
  wu.time.value = a; wu.camPos.value.copy(camera.position);
  wu.glowA.value.copy(bladeLightH.position); wu.glowB.value.copy(bladeLightK.position);
  wu.glowAmt.value.set(hg * 1.5 + fl * 0.01, kg * 1.2 + (sstep(35.6, 36.2, a) * (1 - sstep(38.6, 39, a))) * 3);
  wu.glowB.value.copy(sstep(35.6, 36.2, a) > 0 && a < 39 ? kp : bladeLightK.position);
  updateRippleUniforms(a);
  // world props
  updateLanterns(a);
  const look = V3(0, 0, -1).applyQuaternion(camera.quaternion).multiplyScalar(14).add(camera.position);
  updatePetals(a, V3(look.x, 0, look.z), sstep(46.0, 46.4, a) * (1 - sstep(47, 50, a)) * 0.5);
  mistUniforms.time.value = a;
  mistUniforms.amt.value = 0.18 + 0.5 * sstep(39.05, 40.5, a) * (1 - sstep(43, 52, a)) - storm * 0.1;

  // fx
  for (const p of [sparks, fire, spray, steam]) p.uniforms.uTime.value = a;
  steam.uniforms.uAlpha.value = 0.35;
  const wv = a >= 30.1 && a < 31.05;
  waveMesh.visible = wv;
  if (wv) { waveMesh.position.set(waveX(a), 0.05, 0); waveMesh.scale.setScalar(waveScale(a)); waveU.time.value = a; waveU.amt.value = sstep(30.1, 30.18, a) * (1 - sstep(30.9, 31.0, a)); }
  const pv = a >= 35.5 && a < 39.2;
  pillar.visible = pv;
  if (pv) { pillar.position.set(kp.x, 5.3, kp.z); pillarU.time.value = a; pillarU.amt.value = sstep(35.6, 36.3, a) * (1 - sstep(38.65, 38.9, a)) * 0.55; pillar.scale.set(1 + 0.15 * Math.sin(a * 3), 0.2 + 0.8 * sstep(35.6, 36.4, a), 1 + 0.15 * Math.cos(a * 3)); }
  for (const r of RINGS) {
    const u = (a - r.a) / r.dur;
    r.mesh.visible = u > 0 && u < 1;
    if (r.mesh.visible) { r.mesh.position.set(r.x, r.y, r.z); r.mesh.scale.setScalar(Math.max(0.01, r.R * EASE.o(u))); r.mesh.material.uniforms.amt.value = (1 - u) * 0.8; r.mesh.material.uniforms.time.value = a; }
  }
  const du = (a - 39.0) / 0.5;
  dome.visible = du > 0 && du < 1;
  if (dome.visible) { dome.position.set(0, 3.2, 0); dome.scale.setScalar(0.5 + 16 * EASE.o(du)); domeU.amt.value = (1 - du) * 1.4; domeU.time.value = a; }
  updateTrail('hayate', a); updateTrail('kurenai', a);
  if (a >= 46.0) TRAILS.kurenai.mesh.visible = false;
  if (!H.sword.visible) TRAILS.hayate.mesh.visible = false;

  // post
  const pp = postParams(T, a);
  const fu = finalPass.uniforms;
  fu.time.value = T; fu.impact.value = pp.impact; fu.impactMode.value = pp.mode; fu.flash.value = pp.flash; fu.fade.value = pp.fade; fu.speed.value = pp.speed;
  fu.tint.value.set(1 + storm * -0.05, 1 - storm * 0.02, 1 + storm * 0.08);
  bloom.strength = 0.6 + storm * 0.2 + pp.flash * 0.5;
  renderer.toneMappingExposure = 1.0 - storm * 0.05 + bolt.skyFlash * 0.08;
  updateOverlays(T);
  composer.render();
}

/* ---------- playback ---------- */
const state = { T: 0, playing: false, ready: false, started: false };
const ui = {
  start: document.getElementById('start'), play: document.getElementById('btn-play'), bar: document.getElementById('bar'), scrub: document.getElementById('scrub'),
  time: document.getElementById('time'), pp: document.getElementById('btn-pp'), snd: document.getElementById('btn-snd'), fs: document.getElementById('btn-fs'), status: document.getElementById('status'), root: document.getElementById('player'),
};
function fmt(t) { const s = Math.max(0, t); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${(s % 60).toFixed(1).padStart(4, '0')}`; }
function syncUI() {
  ui.scrub.value = state.T.toFixed(2);
  ui.scrub.style.setProperty('--p', (state.T / DURATION) * 100 + '%');
  ui.time.textContent = `${fmt(state.T)} / ${fmt(DURATION)}`;
  ui.pp.setAttribute('aria-label', state.playing ? 'Pause' : 'Play');
  ui.pp.dataset.state = state.playing ? 'playing' : 'paused';
}
function play() {
  if (state.T >= DURATION - 0.05) state.T = 0;
  state.playing = true; lastNow = performance.now();
  try { audioStart(state.T); } catch (e) { console.warn(e); }
  syncUI(); poke();
}
function pause() { state.playing = false; audioStop(); syncUI(); poke(); }
function seek(T) { state.T = clamp(T, 0, DURATION); if (state.playing) { try { audioStart(state.T); } catch (e) { /* ignore */ } } renderFrame(state.T); syncUI(); }

let lastNow = performance.now(), slowFrames = 0, fastFrames = 0, hideTimer = 0;
function poke() {
  ui.root.classList.remove('idle');
  clearTimeout(hideTimer);
  if (state.playing) hideTimer = setTimeout(() => ui.root.classList.add('idle'), 2600);
}
function loop(now) {
  requestAnimationFrame(loop);
  if (!state.ready) return;
  const dt = Math.min(0.1, (now - lastNow) / 1000); lastNow = now;
  if (state.playing) {
    state.T += dt;
    if (state.T >= DURATION) { state.T = DURATION; pause(); }
    // adaptive resolution
    if (dt > 0.034) { slowFrames++; fastFrames = 0; } else if (dt < 0.019) { fastFrames++; slowFrames = 0; }
    if (slowFrames > 40 && pixelRatio > 0.55) { pixelRatio = Math.max(0.55, pixelRatio - 0.15); slowFrames = 0; resize(); }
    if (fastFrames > 240 && pixelRatio < Math.min(window.devicePixelRatio || 1, 1.5)) { pixelRatio = Math.min(pixelRatio + 0.1, 1.5); fastFrames = 0; resize(); }
    renderFrame(state.T);
    syncUI();
  }
}

ui.play.addEventListener('click', () => { ui.start.hidden = true; state.started = true; play(); });
ui.pp.addEventListener('click', () => (state.playing ? pause() : play()));
ui.scrub.addEventListener('input', () => { seek(parseFloat(ui.scrub.value)); poke(); });
ui.snd.addEventListener('click', () => { audioSetMuted(!AU.muted); ui.snd.dataset.muted = AU.muted ? '1' : '0'; ui.snd.setAttribute('aria-label', AU.muted ? 'Unmute' : 'Mute'); });
ui.fs.addEventListener('click', () => { const el = ui.root; try { if (document.fullscreenElement) document.exitFullscreen(); else el.requestFullscreen?.().catch(() => {}); } catch (e) { /* not available */ } });
ui.root.addEventListener('pointermove', poke);
window.addEventListener('keydown', (e) => {
  if (!state.started) return;
  if (e.code === 'Space') { e.preventDefault(); state.playing ? pause() : play(); }
  if (e.code === 'ArrowRight') seek(state.T + 2);
  if (e.code === 'ArrowLeft') seek(state.T - 2);
});
window.addEventListener('resize', () => { resize(); if (state.ready) renderFrame(state.T); });

// boot: build caches (poses at 60 Hz), particles, then show the first frame
function boot() {
  resize();
  ui.status.textContent = 'Choreographing…';
  setTimeout(() => {
    buildCache(H); buildCache(K);
    prepareSnap();
    ui.status.textContent = 'Lighting the lanterns…';
    setTimeout(() => {
      buildParticles();
      buildRipples();
      const q = new URLSearchParams(location.search);
      state.T = parseFloat(q.get('t') || '0');
      renderFrame(state.T || 18.2);
      state.ready = true;
      ui.status.textContent = '';
      ui.play.disabled = false;
      ui.start.classList.add('ready');
      syncUI();
      window.__film = {
        seek: (t) => { state.T = t; renderFrame(t); return true; }, ready: true, scene, bloom, finalPass, skyUniforms,
        hide: (names) => { scene.traverse((o) => { if (names.includes(o.type) || names.includes(o.name)) o.visible = false; }); },
        pose: (kind, name, cam, look) => {
          const F = kind === 'hayate' ? H : K, O = kind === 'hayate' ? K : H;
          F.root.position.set(0, 0, 0); F.root.rotation.set(0, Math.PI / 2, 0);
          applyPose(F, POSES[name], 10); updateSecondary(F, 10, 10);
          O.root.position.set(0, -50, 0); O.root.updateMatrixWorld(true);
          H.sword.visible = true; H.sheathedHilt.visible = false;
          camera.position.set(...cam); camera.lookAt(...look); camera.fov = 30; camera.updateProjectionMatrix();
          for (const p of [sparks, fire, spray, steam]) p.uniforms.uTime.value = -10;
          finalPass.uniforms.fade.value = 0; finalPass.uniforms.impact.value = 0; finalPass.uniforms.flash.value = 0; finalPass.uniforms.speed.value = 0;
          OV.title.style.opacity = 0; OV.hayate.style.opacity = 0; OV.kurenai.style.opacity = 0; OV.end.style.opacity = 0;
          composer.render(); return true;
        },
      };
    }, 20);
  }, 30);
}
requestAnimationFrame(loop);
boot();
