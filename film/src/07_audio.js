/* =====================================================================
   Sound: a synthesized score (drone, shakuhachi-like flute, taiko) and SFX.
   Scheduled from the current film time, rebuilt on seek.
   ===================================================================== */
const AU = { ctx: null, out: null, rev: null, noise: null, brown: null, vol: 0.9, muted: false };
function audioEnsure() {
  if (AU.ctx) return;
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  AU.ctx = ctx;
  const len = ctx.sampleRate * 2;
  AU.noise = ctx.createBuffer(1, len, ctx.sampleRate);
  AU.brown = ctx.createBuffer(1, len, ctx.sampleRate);
  const w = AU.noise.getChannelData(0), b = AU.brown.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) { w[i] = Math.random() * 2 - 1; last = (last + 0.02 * w[i]) / 1.02; b[i] = last * 3.5; }
  // reverb impulse
  const irLen = ctx.sampleRate * 3.8;
  AU.ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = AU.ir.getChannelData(c); for (let i = 0; i < irLen; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / irLen, 3.2); }
}
function audioStop() {
  if (!AU.out) return;
  const o = AU.out; AU.out = null;
  try { o.gain.cancelScheduledValues(0); o.gain.setTargetAtTime(0, AU.ctx.currentTime, 0.03); setTimeout(() => o.disconnect(), 300); } catch (e) { /* ignore */ }
}
function audioSetMuted(m) { AU.muted = m; if (AU.out) AU.out.gain.setTargetAtTime(m ? 0 : AU.vol, AU.ctx.currentTime, 0.05); }

function audioStart(T0) {
  audioEnsure();
  audioStop();
  const ctx = AU.ctx;
  if (ctx.state === 'suspended') ctx.resume();
  const out = ctx.createGain(); out.gain.value = AU.muted ? 0 : AU.vol;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.25;
  out.connect(comp); comp.connect(ctx.destination);
  const rev = ctx.createConvolver(); rev.buffer = AU.ir;
  const revG = ctx.createGain(); revG.gain.value = 0.55; rev.connect(revG); revG.connect(out);
  AU.out = out;
  const now = ctx.currentTime + 0.06;
  const S = (t) => now + (t - T0);
  const live = (t) => t >= T0 - 0.01;

  const gainNode = (v, dest = out, send = 0) => { const g = ctx.createGain(); g.gain.value = v; g.connect(dest); if (send > 0) { const s = ctx.createGain(); s.gain.value = send; g.connect(s); s.connect(rev); } return g; };
  const noiseSrc = (buf = AU.noise) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; return s; };
  const env = (g, t, a, peak, d, sustainEnd) => { const p = g.gain; p.setValueAtTime(0.0001, S(t)); p.linearRampToValueAtTime(peak, S(t + a)); p.exponentialRampToValueAtTime(0.0001, S(t + a + d)); if (sustainEnd) p.setValueAtTime(0, S(sustainEnd)); };
  // generic bed with an envelope function sampled over time
  const bed = (t0, t1, build, envF, step = 0.1) => {
    if (t1 <= T0) return;
    const s = Math.max(t0, T0);
    const g = build();
    g.gain.setValueAtTime(envF(s), S(s));
    for (let t = s + step; t <= t1; t += step) g.gain.linearRampToValueAtTime(Math.max(0, envF(t)), S(t));
    g.gain.linearRampToValueAtTime(0, S(t1 + 0.05));
    return { s, g };
  };

  /* ---- instruments ---- */
  function taiko(t, v = 1, f = 70) {
    if (!live(t)) return;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f * 1.6, S(t)); o.frequency.exponentialRampToValueAtTime(f * 0.62, S(t + 0.35));
    const g = gainNode(0, out, 0.35 * v); env(g, t, 0.004, 0.9 * v, 0.7 + v * 0.4);
    o.connect(g); o.start(S(t)); o.stop(S(t + 1.4));
    const n = noiseSrc(); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900;
    const g2 = gainNode(0, out, 0.2); env(g2, t, 0.002, 0.45 * v, 0.09);
    n.connect(lp); lp.connect(g2); n.start(S(t)); n.stop(S(t + 0.2));
  }
  function clash(t, v = 1, pm = 1, tail = 1) {
    if (!live(t)) return;
    const base = 1250 * pm;
    [[1, 1.1], [2.76, 0.8], [5.4, 0.5], [8.93, 0.32], [13.3, 0.2]].forEach(([m, d], i) => {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = base * m * (1 + (Math.random() - 0.5) * 0.01);
      const g = gainNode(0, out, 0.6); env(g, t, 0.001, (0.22 / (i + 1)) * v, d * tail);
      o.connect(g); o.start(S(t)); o.stop(S(t + d * tail + 0.2));
    });
    const n = noiseSrc(); const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2500;
    const g2 = gainNode(0, out, 0.3); env(g2, t, 0.001, 0.5 * v, 0.07 * tail);
    n.connect(hp); hp.connect(g2); n.start(S(t)); n.stop(S(t + 0.3 * tail));
  }
  function whoosh(t, d, f0, f1, v = 0.5) {
    if (!live(t)) return;
    const n = noiseSrc(); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.8;
    bp.frequency.setValueAtTime(f0, S(t)); bp.frequency.exponentialRampToValueAtTime(f1, S(t + d));
    const g = gainNode(0, out, 0.2); g.gain.setValueAtTime(0.0001, S(t)); g.gain.linearRampToValueAtTime(v, S(t + d * 0.6)); g.gain.exponentialRampToValueAtTime(0.0001, S(t + d));
    n.connect(bp); bp.connect(g); n.start(S(t)); n.stop(S(t + d + 0.05));
  }
  function thunder(t, v = 1, dist = 1) {
    if (!live(t)) return;
    const n = noiseSrc(AU.brown); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260 + 400 / dist;
    const g = gainNode(0, out, 0.5);
    const p = g.gain; p.setValueAtTime(0.0001, S(t));
    p.linearRampToValueAtTime(0.9 * v, S(t + 0.06 * dist));
    let tt = t + 0.06 * dist;
    for (let i = 0; i < 18; i++) { tt += 0.12 + Math.random() * 0.2; p.linearRampToValueAtTime(v * (0.2 + Math.random() * 0.7) * Math.exp(-(tt - t) * 0.8), S(tt)); }
    p.exponentialRampToValueAtTime(0.0001, S(tt + 1.5));
    n.connect(lp); lp.connect(g); n.start(S(t)); n.stop(S(tt + 1.6));
    if (dist < 1.5) { const c = noiseSrc(); const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1500; const g2 = gainNode(0, out, 0.4); env(g2, t, 0.002, 0.6 * v, 0.25); c.connect(hp); hp.connect(g2); c.start(S(t)); c.stop(S(t + 0.4)); }
  }
  function boom(t, v = 1) {
    if (!live(t)) return;
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(70, S(t)); o.frequency.exponentialRampToValueAtTime(24, S(t + 2.5));
    const g = gainNode(0, out, 0.4); env(g, t, 0.01, 1.0 * v, 3.5); o.connect(g); o.start(S(t)); o.stop(S(t + 4));
    const n = noiseSrc(AU.brown); const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(2400, S(t)); lp.frequency.exponentialRampToValueAtTime(120, S(t + 4));
    const g2 = gainNode(0, out, 0.7); env(g2, t, 0.005, 1.0 * v, 5.0); n.connect(lp); lp.connect(g2); n.start(S(t)); n.stop(S(t + 5.2));
  }
  function splash(t, v = 0.5, d = 0.9) {
    if (!live(t)) return;
    const n = noiseSrc(); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.9;
    bp.frequency.setValueAtTime(2500, S(t)); bp.frequency.exponentialRampToValueAtTime(500, S(t + d));
    const g = gainNode(0, out, 0.3); env(g, t, 0.01, v, d); n.connect(bp); bp.connect(g); n.start(S(t)); n.stop(S(t + d + 0.1));
  }
  function click(t, v = 0.6) {
    if (!live(t)) return;
    for (const [dt, f, a] of [[0, 3200, 1], [0.045, 2200, 0.6]]) {
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = f;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 6;
      const g = gainNode(0, out, 0.5); env(g, t + dt, 0.001, v * a * 0.5, 0.05); o.connect(bp); bp.connect(g); o.start(S(t + dt)); o.stop(S(t + dt + 0.1));
    }
  }
  function flute(t, d, f, v = 0.16) {
    if (!live(t)) return;
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(f * 0.96, S(t)); o.frequency.exponentialRampToValueAtTime(f, S(t + 0.12));
    const vib = ctx.createOscillator(); vib.frequency.value = 5.2; const vg = ctx.createGain(); vg.gain.setValueAtTime(0, S(t)); vg.gain.linearRampToValueAtTime(f * 0.012, S(t + d * 0.7)); vib.connect(vg); vg.connect(o.frequency);
    const g = gainNode(0, out, 1.4); g.gain.setValueAtTime(0.0001, S(t)); g.gain.linearRampToValueAtTime(v, S(t + 0.15)); g.gain.setValueAtTime(v * 0.9, S(t + d * 0.7)); g.gain.exponentialRampToValueAtTime(0.0001, S(t + d));
    o.connect(g);
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.value = f * 2; const g3 = ctx.createGain(); g3.gain.value = 0.08; o2.connect(g3); g3.connect(g);
    const n = noiseSrc(); const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 2.2; bp.Q.value = 3; const gn = ctx.createGain(); gn.gain.value = 0.35; n.connect(bp); bp.connect(gn); gn.connect(g);
    for (const s of [o, vib, o2, n]) { s.start(S(t)); s.stop(S(t + d + 0.05)); }
  }
  function pad(t0, t1, freqs, envF, cutoff = 900, type = 'sawtooth') {
    bed(t0, t1, () => {
      const g = gainNode(0, out, 0.6);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = cutoff; lp.Q.value = 0.7; lp.connect(g);
      for (const f of freqs) for (const det of [-6, 5]) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; const og = ctx.createGain(); og.gain.value = 0.12 / freqs.length; o.connect(og); og.connect(lp); o.start(S(Math.max(t0, T0))); o.stop(S(t1 + 0.2)); }
      return g;
    }, envF, 0.2);
  }
  function noiseBed(t0, t1, envF, type, freq, q = 1, buf = AU.brown) {
    bed(t0, t1, () => {
      const g = gainNode(0, out, 0.25);
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q; f.connect(g);
      const n = noiseSrc(buf); n.connect(f); n.start(S(Math.max(t0, T0))); n.stop(S(t1 + 0.2));
      return g;
    }, envF, 0.1);
  }

  /* ---- the score ---- */
  const A1 = 55, A2 = 110, E3 = 164.8, A3 = 220, C4 = 261.6, D4 = 293.7, E4 = 329.6, F4 = 349.2, Bb3 = 233.1, A4 = 440, Bb4 = 466.2, D5 = 587.3, E5 = 659.3, Cs4 = 277.2, Fs4 = 370;
  // wind across the whole film
  noiseBed(0, 60, (t) => 0.05 + 0.04 * Math.sin(t * 0.6) + (t > 43.7 && t < 53 ? 0.05 : 0) + (t > 34 && t < 41.6 ? 0.06 : 0), 'bandpass', 500, 0.6, AU.noise);
  // drones
  pad(0, 22.0, [A2, E3, A3], (t) => sstep(0, 5, t) * 0.5 + sstep(16, 21.9, t) * 0.4, 700);
  pad(22.0, 25.0, [A1, A2, E3], () => 0.7, 380);
  pad(25.0, 30.4, [A2, E3, A3, C4], (t) => 0.55, 1100);
  pad(30.4, 41.6, [A2, Bb3, E3, A3], (t) => 0.4 + sstep(30.4, 41.5, t) * 0.7, 600 + 0);
  pad(34.7, 41.6, [A3, Bb3 * 2, E4, A4], (t) => sstep(34.7, 41.5, t) * 0.55, 1600, 'square');
  pad(41.7, 44.5, [A1, A2], (t) => 1 - sstep(41.7, 44.5, t), 300);
  pad(44.0, 50.4, [A4, E5], (t) => 0.12 * sstep(44, 46, t) * (1 - sstep(49, 50.4, t)), 3000, 'sine');
  pad(53.3, 60, [A2, Cs4, E4, Fs4, A3], (t) => sstep(53.3, 55.5, t) * 0.6 * (1 - sstep(57.8, 60, t)), 1300, 'sawtooth');
  // flute (miyako-bushi: A Bb D E F)
  [[2.6, 1.6, E4], [4.3, 0.6, F4], [4.95, 2.2, E4], [7.3, 0.7, D4], [8.0, 0.6, E4], [8.65, 2.6, A4], [11.6, 0.5, Bb4], [12.1, 1.3, A4], [13.5, 0.6, F4], [14.1, 1.8, E4]].forEach(([t, d, f]) => flute(t, d, f));
  [[54.2, 1.4, E5], [55.7, 0.6, D5], [56.3, 2.8, A4]].forEach(([t, d, f]) => flute(t, d, f, 0.13));
  // taiko build
  [16.0, 17.0].forEach((t) => taiko(t, 1.0, 58));
  [18.0, 18.5, 19.0, 19.25, 19.5, 19.75].forEach((t, i) => taiko(t, 0.5 + i * 0.07, 74));
  for (let t = 20.8, dt = 0.12; t < 21.9; t += dt, dt *= 0.93) taiko(t, 0.45 + (t - 20.8) * 0.4, 90);
  taiko(22.0, 1.4, 48); clash(22.0, 1.0, 1, 1); clash(22.02, 0.6, 0.5, 6); boom(22.0, 0.55);
  taiko(23.0, 0.5, 50); taiko(24.0, 0.5, 50);
  whoosh(20.8, 0.7, 300, 1800, 0.35); whoosh(21.45, 0.55, 400, 2400, 0.4);
  // the exchange — 150 bpm
  for (let i = 0; i < 11; i++) { const t = 25.6 + i * 0.4; taiko(t, i % 2 ? 0.55 : 0.85, i % 2 ? 80 : 60); }
  for (let i = 0; i < 22; i++) {
    const t = 25.6 + i * 0.2; if (!live(t)) continue;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = i % 4 === 3 ? 65.4 : A1;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, S(t)); lp.frequency.exponentialRampToValueAtTime(140, S(t + 0.18));
    const g = gainNode(0); env(g, t, 0.005, 0.28, 0.19); o.connect(lp); lp.connect(g); o.start(S(t)); o.stop(S(t + 0.22));
  }
  CLASHES.slice(1).forEach(([a, st]) => { const t = filmTime(a); clash(t, 0.6 + st * 0.5, 0.9 + Math.random() * 0.2, 0.8); whoosh(t - 0.18, 0.2, 800, 3000, 0.18); });
  taiko(filmTime(27.68), 1.0, 46); whoosh(filmTime(27.5), 0.3, 200, 1200, 0.35);
  splash(filmTime(28.45), 0.35, 0.7);
  // fire
  noiseBed(filmTime(12.3), filmTime(46.0), (t) => { const a = actionTime(t); return 0.0 + 0.06 * sstep(12.3, 12.6, a) + 0.25 * sstep(28.8, 30.0, a) * (1 - sstep(30.2, 31.5, a)) + 0.35 * sstep(35.5, 36.4, a) * (1 - sstep(38.8, 39.1, a)); }, 'lowpass', 700, 0.8);
  whoosh(12.25, 0.6, 200, 900, 0.3);
  whoosh(filmTime(30.05), 0.8, 150, 600, 0.6); boom(filmTime(30.12), 0.25); splash(filmTime(30.42), 0.3);
  // storm
  BOLTS.filter((b) => b.sky).forEach((b) => thunder(filmTime(b.a0) + 0.4 + Math.random() * 0.8, 0.35, 3));
  thunder(filmTime(34.0), 1.0, 1); boom(filmTime(34.0), 0.4);
  noiseBed(filmTime(34.0), filmTime(39.6), (t) => 0.12 + 0.06 * Math.sin(t * 40), 'bandpass', 3200, 1.5, AU.noise);
  for (let t = filmTime(34.0); t < 41.6; t += 0.04 + Math.random() * 0.06) { if (Math.random() < 0.55) clash(t, 0.08, 2.5 + Math.random(), 0.15); }
  noiseBed(filmTime(35.6), filmTime(38.9), (t) => 0.3 * sstep(filmTime(35.6), filmTime(36.2), t), 'lowpass', 400, 1.0);
  for (let t = 39.5, dt = 0.16; t < 41.6; t += dt, dt *= 0.94) taiko(t, 0.5 + (t - 39.5) * 0.35, 70);
  whoosh(41.1, 0.6, 300, 4000, 0.6);
  // collision
  boom(41.7, 1.0); clash(41.7, 1.2, 0.7, 2); clash(41.72, 0.8, 0.35, 8); thunder(41.75, 0.8, 1); taiko(41.7, 1.6, 40);
  splash(42.2, 0.5, 2.5);
  // ending
  click(filmTime(46.0), 0.9);
  clash(filmTime(46.0) + 0.05, 0.25, 3.2, 0.6);
  splash(filmTime(46.62), 0.25, 0.6);
  thunder(filmTime(46.9), 0.35, 2);
  boom(filmTime(48.5), 0.5); splash(filmTime(48.55), 0.7, 2.2);
  taiko(55.0, 0.7, 52);
}
