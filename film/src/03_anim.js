/* =====================================================================
   Animation: poses, choreography, per-frame skeleton solve
   Conventions (root-local, character faces +Z, its left is +X):
     spine/chest/head x+ : lean forward      y+ : turn to own left
     shoulders x- : raise forward            l z+ / r z- : raise sideways
     elbows x- : bend                        wrist x+ : blade tips down
     hip x- : thigh forward                  knee x+ : bend
   Feet are placed with IK (lf/rf = ankle targets in root space).
   ===================================================================== */
const JOINTS = ['hips', 'spine', 'chest', 'neck', 'head', 'lShoulder', 'lElbow', 'lWrist', 'rShoulder', 'rElbow', 'rWrist', 'lHip', 'lKnee', 'lAnkle', 'rHip', 'rKnee', 'rAnkle'];
const FOOT_Y = 0.078;
const POSE_DEFS = {
  base: { hipY: 0.99, lf: [0.11, FOOT_Y, 0.02], rf: [-0.11, FOOT_Y, -0.02], lfYaw: 8, rfYaw: -8, ik: 1, two: 0 },

  /* ---------------- HAYATE ---------------- */
  h_idle: { spine: [4, 0, 0], neck: [-2, 0, 0], head: [3, 0, 0], lShoulder: [6, 0, 8], lElbow: [-16, 0, 0], rShoulder: [-6, 0, -10], rElbow: [-26, 0, 0], rWrist: [72, 0, 0], lf: [0.12, FOOT_Y, 0.03], rf: [-0.12, FOOT_Y, -0.03] },
  h_stance: { hipY: 0.9, hips: [0, 16, 0], spine: [8, -6, 0], chest: [2, -8, 0], neck: [-6, 0, 0], head: [-4, -2, 0], rShoulder: [-42, 0, 16], rElbow: [-44, 0, 0], rWrist: [52, 0, 0], two: 1, lf: [0.16, FOOT_Y, -0.22], rf: [-0.08, FOOT_Y, 0.3], lfYaw: 32, rfYaw: 4 },
  h_prep: { from: 'h_stance', hipY: 0.78, spine: [20, -6, 0], chest: [6, -8, 0], neck: [-14, 0, 0], head: [-8, -2, 0], lf: [0.18, FOOT_Y, -0.38], rf: [-0.08, FOOT_Y, 0.36] },
  h_dash: { hipY: 0.74, ik: 0, spine: [32, 0, 0], chest: [10, 8, 0], neck: [-24, 0, 0], head: [-14, 0, 0], lShoulder: [-40, 0, 14], lElbow: [-70, 0, 0], rShoulder: [40, 0, -16], rElbow: [-24, 0, 0], rWrist: [40, 0, 0], lHip: [-70, 0, 6], lKnee: [100, 0, 0], lAnkle: [-10, 0, 0], rHip: [28, 0, -4], rKnee: [70, 0, 0], rAnkle: [30, 0, 0] },
  h_lock: { hipY: 0.82, hips: [0, 22, 0], spine: [16, -4, 0], chest: [2, -14, 0], neck: [-10, 0, 0], head: [-8, 6, 0], rShoulder: [-82, 0, 20], rElbow: [-38, 0, 0], rWrist: [62, 0, 0], two: 1, lf: [0.18, FOOT_Y, -0.42], rf: [-0.08, FOOT_Y, 0.46], lfYaw: 34, rfYaw: 6 },
  h_wind: { from: 'h_stance', hipY: 0.88, spine: [0, -4, 0], chest: [-8, 14, 0], neck: [0, 0, 0], head: [-6, -8, 0], rShoulder: [-165, 0, 18], rElbow: [-48, 0, 0], rWrist: [-6, 0, 0] },
  h_cutDown: { from: 'h_stance', hipY: 0.76, hips: [0, 22, 0], spine: [22, -8, 0], chest: [12, -22, 6], neck: [-14, 0, 0], head: [-6, 10, 0], rShoulder: [-38, 0, 34], rElbow: [-12, 0, 0], rWrist: [58, 0, 0], lf: [0.2, FOOT_Y, -0.45], rf: [-0.07, FOOT_Y, 0.52] },
  h_blockHigh: { from: 'h_stance', hipY: 0.84, spine: [2, 0, 0], chest: [-4, 6, 0], head: [-14, 0, 0], rShoulder: [-128, 0, 34], rElbow: [-70, 0, 0], rWrist: [-20, 78, 0] },
  h_sideWind: { from: 'h_stance', hipY: 0.86, hips: [0, -10, 0], chest: [4, 38, 0], head: [0, -26, 0], rShoulder: [-60, 0, -40], rElbow: [-60, 0, 0], rWrist: [10, -70, 0], two: 0.0, lShoulder: [-20, 0, 26], lElbow: [-50, 0, 0] },
  h_sideCut: { from: 'h_stance', hipY: 0.8, hips: [0, 34, 0], spine: [12, -6, 0], chest: [4, -40, 0], head: [-6, 24, 0], rShoulder: [-70, 0, 40], rElbow: [-6, 0, 0], rWrist: [10, -80, 0], two: 0, lShoulder: [30, 0, 40], lElbow: [-30, 0, 0], lf: [0.2, FOOT_Y, -0.4], rf: [-0.06, FOOT_Y, 0.48] },
  h_parry: { from: 'h_stance', hipY: 0.86, chest: [4, 18, 0], head: [-6, -14, 0], rShoulder: [-62, 0, 40], rElbow: [-56, 0, 0], rWrist: [30, -40, 0] },
  h_riseWind: { from: 'h_stance', hipY: 0.74, spine: [26, 0, 0], chest: [8, 24, 0], head: [-18, -16, 0], rShoulder: [10, 0, -10], rElbow: [-30, 0, 0], rWrist: [64, 0, 0], two: 1 },
  h_riseCut: { from: 'h_stance', hipY: 0.95, spine: [-8, 0, 0], chest: [-10, -16, 0], head: [-10, 10, 0], rShoulder: [-170, 0, 26], rElbow: [-10, 0, 0], rWrist: [0, 0, 0], two: 1, lf: [0.16, 0.12, -0.28], rf: [-0.08, FOOT_Y, 0.4] },
  h_hit: { hipY: 0.9, ik: 0, spine: [-20, 0, 0], chest: [-14, 10, 0], neck: [10, 0, 0], head: [16, 0, 0], lShoulder: [-30, 0, 70], lElbow: [-40, 0, 0], rShoulder: [-20, 0, -60], rElbow: [-30, 0, 0], rWrist: [40, 0, 0], lHip: [-40, 0, 6], lKnee: [70, 0, 0], rHip: [-20, 0, -6], rKnee: [40, 0, 0] },
  h_skid: { hipY: 0.62, spine: [30, 0, 0], chest: [10, 0, 0], neck: [-20, 0, 0], head: [-14, 0, 0], lShoulder: [-10, 0, 40], lElbow: [-30, 0, 0], lWrist: [0, 0, 0], rShoulder: [20, 0, -40], rElbow: [-20, 0, 0], rWrist: [40, 0, 0], lf: [0.26, FOOT_Y, 0.34], rf: [-0.2, FOOT_Y, -0.42], lfYaw: 10, rfYaw: -30 },
  h_leapPrep: { from: 'h_stance', hipY: 0.6, spine: [32, 0, 0], chest: [10, 0, 0], neck: [-24, 0, 0], head: [-18, 0, 0], lf: [0.16, FOOT_Y, -0.05], rf: [-0.14, FOOT_Y, 0.08] },
  h_air: { hipY: 0.99, ik: 0, spine: [10, 0, 0], chest: [4, 0, 0], neck: [-6, 0, 0], head: [-10, 0, 0], lShoulder: [-30, 0, 30], lElbow: [-60, 0, 0], rShoulder: [20, 0, -30], rElbow: [-30, 0, 0], rWrist: [50, 0, 0], lHip: [-80, 0, 8], lKnee: [120, 0, 0], lAnkle: [10, 0, 0], rHip: [-30, 0, -8], rKnee: [110, 0, 0], rAnkle: [20, 0, 0] },
  h_charge: { from: 'h_air', spine: [-6, 0, 0], chest: [-10, 0, 0], neck: [-4, 0, 0], head: [-26, 0, 0], rShoulder: [-178, 0, 8], rElbow: [-6, 0, 0], rWrist: [-88, 0, 0], two: 0, lShoulder: [-10, 0, 46], lElbow: [-20, 0, 0], lHip: [-30, 0, 6], lKnee: [70, 0, 0], rHip: [-6, 0, -6], rKnee: [30, 0, 0] },
  h_diveWind: { from: 'h_air', spine: [30, 0, 0], chest: [10, 20, 0], head: [-30, -10, 0], rShoulder: [30, 0, -30], rElbow: [-40, 0, 0], rWrist: [60, 0, 0], two: 0, lHip: [-100, 0, 8], lKnee: [130, 0, 0], rHip: [-90, 0, -8], rKnee: [130, 0, 0] },
  h_dive: { from: 'h_air', spine: [40, 0, 0], chest: [10, -10, 0], neck: [-30, 0, 0], head: [-26, 0, 0], rShoulder: [-110, 0, 20], rElbow: [-20, 0, 0], rWrist: [40, 0, 0], two: 1, lHip: [10, 0, 6], lKnee: [40, 0, 0], rHip: [20, 0, -6], rKnee: [30, 0, 0] },
  h_land: { hipY: 0.54, spine: [34, 0, 0], chest: [6, -24, 0], neck: [-18, 0, 0], head: [-14, 18, 0], lShoulder: [30, 0, 30], lElbow: [-20, 0, 0], rShoulder: [-60, 0, -70], rElbow: [-4, 0, 0], rWrist: [10, 0, 0], lf: [0.2, FOOT_Y, 0.36], rf: [-0.16, 0.07, -0.42], lfYaw: 14, rfYaw: -20 },
  h_rise: { from: 'h_idle', hipY: 0.98, rShoulder: [-14, 0, -22], rElbow: [-20, 0, 0], rWrist: [60, 0, 0] },
  h_flick: { from: 'h_idle', chest: [0, -10, 0], rShoulder: [-30, 0, -40], rElbow: [-40, 0, 0], rWrist: [40, -20, 0] },
  h_sheath0: { from: 'h_idle', spine: [6, 10, 0], chest: [4, 18, 0], head: [12, -20, 0], rShoulder: [-50, 0, 30], rElbow: [-60, 0, 0], rWrist: [0, 60, 0], lShoulder: [10, 0, 10], lElbow: [-70, 0, 0], lWrist: [0, 0, 0] },
  h_sheath1: { from: 'h_sheath0', spine: [4, 8, 0], chest: [2, 12, 0], head: [8, -12, 0] },
  h_done: { from: 'h_idle', spine: [2, 0, 0], head: [-2, 0, 0], rShoulder: [2, 0, -8], rElbow: [-14, 0, 0], rWrist: [0, 0, 0], lShoulder: [10, 0, 10], lElbow: [-60, 0, 0] },

  /* ---------------- KURENAI ---------------- */
  k_idle: { spine: [3, 0, 0], neck: [-2, 0, 0], head: [2, 4, -3], lShoulder: [4, 0, 9], lElbow: [-12, 0, 0], rShoulder: [12, 0, -12], rElbow: [-14, 0, 0], rWrist: [100, 0, 0], lf: [0.13, FOOT_Y, 0.06], rf: [-0.13, FOOT_Y, -0.06], lfYaw: 14, rfYaw: -20 },
  k_stance: { hipY: 0.86, hips: [0, -20, 0], spine: [6, 6, 0], chest: [0, 12, 0], neck: [-4, 0, 0], head: [-6, 4, 0], rShoulder: [-70, 0, -32], rElbow: [-108, 0, 0], rWrist: [-12, 0, 0], two: 1, lf: [0.12, FOOT_Y, 0.3], rf: [-0.16, FOOT_Y, -0.26], lfYaw: 6, rfYaw: -36 },
  k_prep: { from: 'k_stance', hipY: 0.74, spine: [22, 6, 0], neck: [-16, 0, 0], head: [-6, 4, 0], lf: [0.12, FOOT_Y, 0.38], rf: [-0.16, FOOT_Y, -0.4] },
  k_dash: { hipY: 0.72, ik: 0, spine: [34, 0, 0], chest: [8, -10, 0], neck: [-26, 0, 0], head: [-14, 0, 0], rShoulder: [36, 0, -20], rElbow: [-30, 0, 0], rWrist: [30, 0, 0], lShoulder: [-30, 0, 20], lElbow: [-80, 0, 0], lHip: [-74, 0, 6], lKnee: [96, 0, 0], lAnkle: [-10, 0, 0], rHip: [30, 0, -4], rKnee: [74, 0, 0], rAnkle: [30, 0, 0] },
  k_lock: { hipY: 0.8, hips: [0, -24, 0], spine: [14, 4, 0], chest: [0, 16, 0], neck: [-10, 0, 0], head: [-8, -6, 0], rShoulder: [-74, 0, 6], rElbow: [-42, 0, 0], rWrist: [44, 0, 0], two: 1, lf: [0.12, FOOT_Y, 0.46], rf: [-0.18, FOOT_Y, -0.44], lfYaw: 6, rfYaw: -34 },
  k_blockHigh: { from: 'k_stance', hipY: 0.82, chest: [-4, -6, 0], head: [-14, 0, 0], rShoulder: [-130, 0, -10], rElbow: [-70, 0, 0], rWrist: [-20, 80, 0] },
  k_sideWind: { from: 'k_stance', chest: [4, 40, 0], head: [0, -26, 0], rShoulder: [-40, 0, -60], rElbow: [-50, 0, 0], rWrist: [20, -80, 0], two: 0, lShoulder: [-30, 0, 30], lElbow: [-60, 0, 0] },
  k_sideCut: { from: 'k_stance', hipY: 0.78, hips: [0, 10, 0], spine: [12, 0, 0], chest: [4, -40, 0], head: [-6, 26, 0], rShoulder: [-74, 0, 36], rElbow: [-8, 0, 0], rWrist: [10, -86, 0], two: 0, lShoulder: [30, 0, 40], lElbow: [-30, 0, 0], lf: [0.12, FOOT_Y, 0.5], rf: [-0.18, FOOT_Y, -0.36] },
  k_blockSide: { from: 'k_stance', chest: [0, -20, 0], rShoulder: [-60, 0, 30], rElbow: [-70, 0, 0], rWrist: [-30, 0, 0] },
  k_thrust: { from: 'k_stance', hipY: 0.76, hips: [0, 10, 0], spine: [20, 0, 0], chest: [6, -10, 0], head: [-16, 0, 0], rShoulder: [-84, 0, 14], rElbow: [-6, 0, 0], rWrist: [84, 0, 0], two: 1, lf: [0.12, FOOT_Y, 0.56], rf: [-0.18, FOOT_Y, -0.4] },
  k_blockLow: { from: 'k_stance', hipY: 0.78, spine: [14, 0, 0], chest: [6, -10, 0], rShoulder: [-30, 0, 20], rElbow: [-50, 0, 0], rWrist: [80, 0, 0] },
  k_overWind: { from: 'k_stance', hipY: 0.9, chest: [-10, 10, 0], head: [-8, -6, 0], rShoulder: [-170, 0, -14], rElbow: [-56, 0, 0], rWrist: [-10, 0, 0] },
  k_overCut: { from: 'k_stance', hipY: 0.74, hips: [0, 0, 0], spine: [26, 0, 0], chest: [12, 0, 0], head: [-16, 0, 0], rShoulder: [-60, 0, 10], rElbow: [-20, 0, 0], rWrist: [40, 0, 0], lf: [0.12, FOOT_Y, 0.54], rf: [-0.18, FOOT_Y, -0.42] },
  k_kickWind: { from: 'k_stance', hipY: 0.88, chest: [0, 40, 0], head: [0, -30, 0], rShoulder: [-20, 0, -40], rElbow: [-60, 0, 0], rWrist: [60, 0, 0], two: 0, lShoulder: [-20, 0, 50], lElbow: [-40, 0, 0] },
  k_kick: { hipY: 0.98, ik: 0, hips: [0, 0, -20], spine: [-6, 0, 30], chest: [0, 0, 10], neck: [0, 0, -20], head: [0, 0, -20], lShoulder: [0, 0, 60], lElbow: [-30, 0, 0], rShoulder: [-10, 0, -80], rElbow: [-10, 0, 0], rWrist: [80, 0, 0], lHip: [-96, 0, 60], lKnee: [6, 0, 0], lAnkle: [-20, 0, 0], rHip: [0, 0, -6], rKnee: [10, 0, 0] },
  k_waveWind: { from: 'k_stance', hipY: 0.7, hips: [0, -30, 0], spine: [16, 20, 0], chest: [6, 40, 0], neck: [-10, 0, 0], head: [-6, -40, 0], rShoulder: [10, 0, -70], rElbow: [-30, 0, 0], rWrist: [30, -40, 0], two: 0, lShoulder: [-60, 0, 20], lElbow: [-40, 0, 0], lf: [0.22, FOOT_Y, 0.4], rf: [-0.2, FOOT_Y, -0.36] },
  k_waveCut: { from: 'k_waveWind', hips: [0, 30, 0], spine: [16, -10, 0], chest: [6, -50, 0], head: [-10, 40, 0], rShoulder: [-80, 0, 60], rElbow: [-4, 0, 0], rWrist: [10, -80, 0], lShoulder: [20, 0, 50], lElbow: [-30, 0, 0] },
  k_power: { hipY: 0.74, hips: [0, -10, 0], spine: [6, 0, 0], chest: [-4, 10, 0], neck: [-6, 0, 0], head: [-8, -8, 0], rShoulder: [-84, 0, 26], rElbow: [-104, 0, 0], rWrist: [-14, 0, 0], two: 1, lf: [0.32, FOOT_Y, 0.12], rf: [-0.3, FOOT_Y, -0.12], lfYaw: 20, rfYaw: -30 },
  k_leapPrep: { from: 'k_power', hipY: 0.56, spine: [30, 0, 0], neck: [-26, 0, 0], head: [-14, 0, 0], rShoulder: [20, 0, -30], rElbow: [-40, 0, 0], rWrist: [40, 0, 0], two: 0 },
  k_upCut: { hipY: 0.99, ik: 0, spine: [-14, 0, 0], chest: [-10, -10, 0], neck: [6, 0, 0], head: [-26, 0, 0], rShoulder: [-160, 0, 20], rElbow: [-10, 0, 0], rWrist: [-20, 0, 0], two: 1, lHip: [-80, 0, 6], lKnee: [100, 0, 0], rHip: [10, 0, -4], rKnee: [30, 0, 0], rAnkle: [30, 0, 0] },
  k_land: { hipY: 0.74, hips: [0, -10, 0], spine: [-6, 0, 0], chest: [-12, -20, 0], neck: [0, 0, 0], head: [-14, 16, 0], rShoulder: [-170, 0, 30], rElbow: [-14, 0, 0], rWrist: [-30, 0, 0], two: 0, lShoulder: [20, 0, 50], lElbow: [-20, 0, 0], lf: [0.2, FOOT_Y, 0.3], rf: [-0.2, FOOT_Y, -0.34], lfYaw: 10, rfYaw: -30 },
  k_kneel: { hipY: 0.5, spine: [26, 0, 0], chest: [10, 0, 0], neck: [10, 0, 0], head: [20, 0, 0], lShoulder: [4, 0, 14], lElbow: [-30, 0, 0], rShoulder: [-40, 0, -10], rElbow: [-30, 0, 0], rWrist: [100, 0, 0], lf: [0.14, FOOT_Y, 0.3], rf: [-0.14, 0.12, -0.36], lfYaw: 6, rfYaw: -10 },
};

const _eul = new THREE.Euler();
function resolveDef(name) {
  const d = POSE_DEFS[name];
  if (!d) throw new Error('pose ' + name);
  const parent = d.from ? resolveDef(d.from) : (name === 'base' ? {} : resolveDef('base'));
  return { ...parent, ...d, from: undefined };
}
const POSES = {};
for (const name of Object.keys(POSE_DEFS)) {
  const d = resolveDef(name);
  const p = { q: {}, hipY: d.hipY, lf: V3(...d.lf), rf: V3(...d.rf), lfYaw: d.lfYaw, rfYaw: d.rfYaw, ik: d.ik, two: d.two };
  for (const j of JOINTS) {
    const e = d[j] || [0, 0, 0];
    p.q[j] = new THREE.Quaternion().setFromEuler(_eul.set(e[0] * DEG, e[1] * DEG, e[2] * DEG, 'XYZ'));
  }
  POSES[name] = p;
}
function makePoseBuffer() {
  const p = { q: {}, hipY: 0, lf: V3(), rf: V3(), lfYaw: 0, rfYaw: 0, ik: 1, two: 0 };
  for (const j of JOINTS) p.q[j] = new THREE.Quaternion();
  return p;
}
function blendPose(A, B, u, out) {
  for (const j of JOINTS) out.q[j].copy(A.q[j]).slerp(B.q[j], u);
  out.hipY = lerp(A.hipY, B.hipY, u);
  out.lf.lerpVectors(A.lf, B.lf, u); out.rf.lerpVectors(A.rf, B.rf, u);
  out.lfYaw = lerp(A.lfYaw, B.lfYaw, u); out.rfYaw = lerp(A.rfYaw, B.rfYaw, u);
  out.ik = lerp(A.ik, B.ik, u); out.two = lerp(A.two, B.two, u);
  return out;
}

/* ---------- Choreography (action time) ----------
   [time, pose, {x, y, z, yaw, e(ase)}] — position/yaw inherit from previous key. */
const CHOREO = {
  hayate: [
    [0, 'h_idle', { x: -7, y: 0, z: 0, yaw: 90 }],
    [16.0, 'h_idle'], [17.0, 'h_stance', { e: 'io' }],
    [20.2, 'h_stance'], [20.6, 'h_prep', { x: -7.1, e: 'io' }],
    [20.85, 'h_dash', { x: -6.3, e: 'i2' }], [21.75, 'h_dash', { x: -2.4, e: 'lin' }],
    [22.0, 'h_lock', { x: -0.95, e: 'o' }], [22.3, 'h_lock', { x: -0.88 }], [23.0, 'h_lock', { x: -0.82 }],
    [23.35, 'h_stance', { x: -2.7, e: 'o5' }], [23.55, 'h_wind', { x: -2.6, e: 'io' }],
    [23.8, 'h_cutDown', { x: -1.45, e: 'o' }], [24.15, 'h_stance', { x: -1.7, e: 'io' }],
    [24.42, 'h_blockHigh', { x: -1.8, e: 'o' }], [24.75, 'h_sideWind', { x: -1.85, e: 'io' }],
    [25.0, 'h_sideCut', { x: -1.35, e: 'o' }], [25.35, 'h_stance', { x: -1.6, e: 'io' }],
    [25.62, 'h_parry', { x: -1.7, e: 'o' }], [25.95, 'h_riseWind', { x: -1.65, e: 'io' }],
    [26.18, 'h_riseCut', { x: -1.3, e: 'o' }], [26.5, 'h_stance', { x: -1.5, e: 'io' }],
    [26.82, 'h_blockHigh', { x: -1.6, e: 'o' }], [27.5, 'h_blockHigh', { x: -1.62 }],
    [27.68, 'h_hit', { x: -2.2, y: 0.25, e: 'o' }], [28.15, 'h_hit', { x: -7.6, y: 0.35, e: 'o' }],
    [28.45, 'h_skid', { x: -9.0, y: 0, e: 'o' }], [29.4, 'h_skid', { x: -9.1 }], [30.0, 'h_stance', { e: 'io' }],
    [30.22, 'h_leapPrep', { x: -9.1, e: 'io' }],
    [30.42, 'h_air', { x: -8.9, y: 0.6, e: 'lin' }], [30.9, 'h_air', { x: -8.2, y: 6.2, e: 'o' }],
    [31.7, 'h_air', { x: -7.0, y: 11.0, e: 'o' }], [32.6, 'h_air', { x: -6.2, y: 12.4, e: 'o' }],
    [33.4, 'h_air', { x: -5.8, y: 12.8, e: 's' }], [33.95, 'h_charge', { x: -5.6, y: 13.0, e: 'o' }],
    [38.2, 'h_charge', { x: -5.2, y: 13.5, e: 's' }], [38.5, 'h_diveWind', { x: -5.0, y: 13.9, e: 'o' }],
    [39.0, 'h_dive', { x: -0.55, y: 3.3, e: 'i2' }], [39.24, 'h_dive', { x: -0.3, y: 3.15, e: 'lin' }],
    [39.62, 'h_land', { x: 3.6, y: 0, e: 'o5' }], [43.0, 'h_land', { x: 3.6 }],
    [44.0, 'h_rise', { e: 'io' }], [44.25, 'h_flick', { e: 'o' }], [44.45, 'h_rise', { e: 'io' }],
    [44.9, 'h_sheath0', { e: 'io' }], [45.95, 'h_sheath1', { e: 'io' }], [46.4, 'h_done', { e: 'io' }],
    [60, 'h_done'],
  ],
  kurenai: [
    [0, 'k_idle', { x: 7, y: 0, z: 0, yaw: -90 }],
    [16.0, 'k_idle'], [17.0, 'k_stance', { e: 'io' }],
    [20.2, 'k_stance'], [20.6, 'k_prep', { x: 7.1, e: 'io' }],
    [20.85, 'k_dash', { x: 6.3, e: 'i2' }], [21.75, 'k_dash', { x: 2.4, e: 'lin' }],
    [22.0, 'k_lock', { x: 0.95, e: 'o' }], [22.3, 'k_lock', { x: 0.9 }], [23.0, 'k_lock', { x: 0.86 }],
    [23.35, 'k_stance', { x: 2.7, e: 'o5' }], [23.6, 'k_stance', { x: 2.6 }],
    [23.82, 'k_blockHigh', { x: 1.6, e: 'o' }], [24.1, 'k_sideWind', { x: 1.55, e: 'io' }],
    [24.42, 'k_sideCut', { x: 1.25, e: 'o' }], [24.75, 'k_stance', { x: 1.5, e: 'io' }],
    [25.0, 'k_blockSide', { x: 1.6, e: 'o' }], [25.35, 'k_stance', { x: 1.5, e: 'io' }],
    [25.62, 'k_thrust', { x: 1.0, e: 'o' }], [25.95, 'k_stance', { x: 1.4, e: 'io' }],
    [26.18, 'k_blockLow', { x: 1.5, e: 'o' }], [26.55, 'k_overWind', { x: 1.4, e: 'io' }],
    [26.82, 'k_overCut', { x: 1.0, e: 'o' }], [27.2, 'k_kickWind', { x: 1.1, yaw: -90, e: 'io' }],
    [27.68, 'k_kick', { x: 0.9, yaw: -360, e: 'o' }], [28.0, 'k_kick', { yaw: -395 }], [28.5, 'k_stance', { x: 0.7, yaw: -450, e: 'io' }],
    [28.8, 'k_waveWind', { x: 0.8, e: 'io' }], [29.95, 'k_waveWind', { x: 0.85 }],
    [30.12, 'k_waveCut', { x: 0.6, e: 'o' }], [30.8, 'k_waveCut'], [31.6, 'k_stance', { e: 'io' }],
    [35.1, 'k_stance'], [35.6, 'k_power', { e: 'io' }],
    [38.45, 'k_power'], [38.65, 'k_leapPrep', { e: 'io' }],
    [39.0, 'k_upCut', { x: 0.45, y: 3.0, e: 'o' }], [39.24, 'k_upCut', { x: 0.3, y: 3.05, e: 'lin' }],
    [39.62, 'k_land', { x: -3.6, y: 0, e: 'o5' }], [46.15, 'k_land', { x: -3.6 }],
    [46.85, 'k_kneel', { e: 'o' }], [60, 'k_kneel'],
  ],
};
for (const k of Object.keys(CHOREO)) {
  let prev = {};
  for (const key of CHOREO[k]) { const o = key[2] || {}; key[2] = { ...prev, ...o, e: o.e || 'io' }; prev = { x: key[2].x, y: key[2].y, z: key[2].z, yaw: key[2].yaw }; }
}
function findSeg(keys, a) {
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1][0] <= a) i++;
  const A = keys[i], B = keys[i + 1];
  const u = clamp((a - A[0]) / Math.max(1e-6, B[0] - A[0]), 0, 1);
  return { A, B, u: EASE[B[2].e](u) };
}
function rootAt(kind, a, out = V3()) {
  const { A, B, u } = findSeg(CHOREO[kind], a);
  out.set(lerp(A[2].x, B[2].x, u), lerp(A[2].y, B[2].y, u), lerp(A[2].z, B[2].z, u));
  return out;
}
function yawAt(kind, a) { const { A, B, u } = findSeg(CHOREO[kind], a); return lerp(A[2].yaw, B[2].yaw, u) * DEG; }

/* ---------- Apply a pose to a fighter ---------- */
const _pb = { hayate: makePoseBuffer(), kurenai: makePoseBuffer() };
const _tmpQ = new THREE.Quaternion(), _tmpQ2 = new THREE.Quaternion(), _tmpV = V3(), _tmpV2 = V3(), _tmpV3 = V3();
const _yQ = new THREE.Quaternion(), _upY = V3(0, 1, 0);

function poseFighter(F, a) {
  const keys = CHOREO[F.kind];
  const { A, B, u } = findSeg(keys, a);
  const P = blendPose(POSES[A[1]], POSES[B[1]], u, _pb[F.kind]);
  rootAt(F.kind, a, F.root.position);
  F.root.rotation.set(0, yawAt(F.kind, a), 0);
  applyPose(F, P, a);
}
function applyPose(F, P, a) {
  const root = F.root;
  const J = F.joints;
  J.hips.position.y = P.hipY;
  for (const j of JOINTS) J[j].quaternion.copy(P.q[j]);
  // life: breathing and a little sway
  const br = Math.sin(a * 2.1 + (F.kind === 'hayate' ? 0 : 1.3));
  _tmpQ.setFromEuler(_eul.set(br * 0.012, noise1(a * 0.6 + 3) * 0.02, 0));
  J.chest.quaternion.multiply(_tmpQ);
  _tmpQ.setFromEuler(_eul.set(noise1(a * 0.5) * 0.02, noise1(a * 0.43 + 9) * 0.03, 0));
  J.head.quaternion.multiply(_tmpQ);
  root.updateMatrixWorld(true);
  // legs
  if (P.ik > 0.001) {
    for (const s of ['l', 'r']) {
      const f = s === 'l' ? P.lf : P.rf;
      const yawF = (s === 'l' ? P.lfYaw : P.rfYaw) * DEG;
      const tgt = _tmpV.copy(f); root.localToWorld(tgt);
      _tmpV2.set(Math.sin(yawF) * 0.6 + f.x, 0.5, Math.cos(yawF) * 0.6 + f.z + 0.3); root.localToWorld(_tmpV2);
      solveTwoBone(J[s + 'Hip'], J[s + 'Knee'], J[s + 'Ankle'], tgt, _tmpV2, 1, P.ik);
      // keep the foot flat with the ground
      root.getWorldQuaternion(_tmpQ);
      _yQ.setFromAxisAngle(_upY, yawF);
      _tmpQ.multiply(_yQ);
      J[s + 'Knee'].getWorldQuaternion(_tmpQ2);
      _tmpQ2.invert().multiply(_tmpQ);
      J[s + 'Ankle'].quaternion.slerp(_tmpQ2, P.ik);
      J[s + 'Ankle'].updateMatrixWorld(true);
    }
  }
  // two-handed grip: left hand to the hilt
  if (P.two > 0.001) {
    const tgt = _tmpV.set(0, 0, -0.1).applyMatrix4(F.sword.matrixWorld);
    tgt.addScaledVector(_tmpV3.set(0, 1, 0).applyQuaternion(J.lWrist.getWorldQuaternion(_tmpQ)), 0.0);
    const pole = _tmpV2.set(0.6, -0.5, -0.5); J.chest.localToWorld(pole);
    // the wrist joint (not the fist centre) must land slightly up the arm from the hilt point
    const wristOff = _tmpV3.set(0, 0.052, -0.004).applyQuaternion(F.sword.getWorldQuaternion(_tmpQ));
    tgt.add(wristOff);
    solveTwoBone(J.lShoulder, J.lElbow, J.lWrist, tgt, pole, -1, P.two);
    J.rWrist.getWorldQuaternion(_tmpQ);
    J.lElbow.getWorldQuaternion(_tmpQ2);
    _tmpQ2.invert().multiply(_tmpQ);
    J.lWrist.quaternion.slerp(_tmpQ2, P.two);
    J.lWrist.updateMatrixWorld(true);
  }
}

/* ---------- Cache of key world positions, sampled at 60 Hz ---------- */
const CACHE_HZ = 60, CACHE_END = 57;
const CACHE = { hayate: null, kurenai: null };
function buildCache(F) {
  const n = Math.ceil(CACHE_END * CACHE_HZ) + 1;
  const arr = { base: new Float32Array(n * 3), tip: new Float32Array(n * 3), head: new Float32Array(n * 3), chest: new Float32Array(n * 3) };
  const v = V3();
  const ud = F.sword.userData;
  for (let i = 0; i < n; i++) {
    poseFighter(F, i / CACHE_HZ);
    v.set(0, 0, ud.base).applyMatrix4(F.sword.matrixWorld); arr.base.set([v.x, v.y, v.z], i * 3);
    v.set(0, ud.len * 0 + 0.02, ud.tipZ).applyMatrix4(F.sword.matrixWorld); arr.tip.set([v.x, v.y, v.z], i * 3);
    F.headG.getWorldPosition(v); arr.head.set([v.x, v.y, v.z], i * 3);
    F.joints.chest.getWorldPosition(v); arr.chest.set([v.x, v.y, v.z], i * 3);
  }
  CACHE[F.kind] = arr;
}
function cached(kind, key, a, out = V3()) {
  const arr = CACHE[kind][key];
  const f = clamp(a, 0, CACHE_END) * CACHE_HZ, i = Math.min(Math.floor(f), arr.length / 3 - 2), t = f - i;
  out.set(lerp(arr[i * 3], arr[i * 3 + 3], t), lerp(arr[i * 3 + 1], arr[i * 3 + 4], t), lerp(arr[i * 3 + 2], arr[i * 3 + 5], t));
  return out;
}
function bladePoint(kind, a, s, out = V3()) {
  const b = cached(kind, 'base', a, _tmpV3.set(0, 0, 0));
  const t = cached(kind, 'tip', a, out);
  return out.lerpVectors(b, t, s);
}

/* ---------- Secondary motion: hair, scarf, coat ---------- */
const WIND = V3(0.35, 0, -1).normalize();
function windAt(a) { return 0.8 + 0.5 * Math.sin(a * 0.7) + 0.3 * noise1(a * 1.3); }

function updateSecondary(F, a, T) {
  const vel = rootAt(F.kind, a, V3()).sub(rootAt(F.kind, a - 0.04, V3())).multiplyScalar(25);
  vel.y *= 0.5;
  const speed = vel.length();
  const w = windAt(a) * (1 + (F.windBoost || 0));
  const windW = WIND.clone().multiplyScalar(w);
  const yaw = F.root.rotation.y;
  const back = V3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const side = V3(Math.cos(yaw), 0, -Math.sin(yaw));
  // coat panels (hips-local space)
  if (F.cloth.length) {
    const hipsQ = F.joints.hips.getWorldQuaternion(new THREE.Quaternion()).invert();
    const velL = vel.clone().applyQuaternion(hipsQ);
    const windL = windW.clone().applyQuaternion(hipsQ).multiplyScalar(0.9);
    const legs = ['l', 'r'].map((s) => {
      const hp = F.joints[s + 'Hip'];
      return { p0: hp.position.clone(), dir: V3(0, -0.92, 0).applyQuaternion(hp.quaternion), r: 0.1 };
    });
    for (const c of F.cloth) c.update({ t: a, velL, windL, legs });
  }
  // ribbons (scarf / sash) in world space
  for (const R of F.ribbons) {
    const n = R.rib.n, seg = R.len / (n - 1);
    const p = R.joint.localToWorld(R.anchor.clone());
    const left = [], right = [];
    const flow = back.clone().multiplyScalar(0.5).addScaledVector(windW, 0.7).addScaledVector(vel, -0.14);
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const sw = Math.sin(a * 7 - i * 0.55 + R.phase) * (0.25 + 0.25 * Math.min(1, speed * 0.1 + w * 0.4));
      const sw2 = Math.cos(a * 5.3 - i * 0.4 + R.phase * 2) * 0.2;
      const dir = V3(0, -1, 0).multiplyScalar(lerp(0.9, R.grav, Math.min(1, u * 3)))
        .add(flow.clone().multiplyScalar(Math.min(1, u * 2.5)))
        .addScaledVector(side, sw * u).add(V3(0, sw2 * u, 0)).normalize();
      if (i > 0) p.addScaledVector(dir, seg);
      const wv = R.width * (1 - 0.35 * u);
      const tw = Math.sin(a * 4 - i * 0.3 + R.phase) * 0.6;
      const sd = V3().crossVectors(dir, V3(0, 1, 0)); if (sd.lengthSq() < 1e-4) sd.copy(side); sd.normalize();
      sd.applyAxisAngle(dir, tw);
      left.push(p.clone().addScaledVector(sd, wv * 0.5));
      right.push(p.clone().addScaledVector(sd, -wv * 0.5));
    }
    R.rib.setEdges(left, right);
  }
  // ponytail
  if (F.tails) {
    const head = F.headG;
    head.updateWorldMatrix(true, false);
    const hq = head.getWorldQuaternion(new THREE.Quaternion());
    const tieDir = V3(0, 0.55, -1).normalize().applyQuaternion(hq);
    for (const Tl of F.tails) {
      const n = Tl.tube.n, seg = Tl.len / (n - 1);
      const p = head.localToWorld(F.tieLocal.clone().add(Tl.off));
      const pts = [p.clone()];
      for (let i = 1; i < n; i++) {
        const u = i / (n - 1);
        const sw = Math.sin(a * 4.5 - i * 0.45 + Tl.phase) * 0.35 * u;
        const dir = tieDir.clone().multiplyScalar(Math.max(0, 1 - u * 2.2))
          .add(V3(0, -1, 0).multiplyScalar(0.25 + u * 0.75))
          .addScaledVector(windW, 0.35 * u).addScaledVector(vel, -0.06 * u)
          .addScaledVector(side, sw).normalize();
        p.addScaledVector(dir, seg);
        pts.push(p.clone());
      }
      Tl.tube.update(pts);
    }
  }
}
