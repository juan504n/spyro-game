// TAPER, the lamplighter dragon: an original hero, designed for this game and built in code (no outside model, texture or animation data).
//
// A taper is the thin candle a lamplighter carries. What defines the look: a low, round, fox-like body in copper coral with a cream underside and
// dark socks; a big round head with a short snout; heavy ram's horns curled at the sides of the head (what he rams with), long soft ears under them;
// teal wings with a scalloped edge that fold at the elbow; and a tail that ends in a glowing lantern pod, ribbed like a paper lantern.
//
// Everything is in metres: +y up (the ground at 0), +z forward, left = +x.
//
// Rig (all pivots procedural, no skinning):
//   root > rig (squash / tumble / hop)
//     > body > head > jaw, eyes, earL / earR, [anchors.mouth, hornL, hornR]
//            > wingL / wingR (mirrored) > wing > elbow
//            > tail1 > tail2 > tail3 > tip (the lantern pod)
//            > legFL / legFR / legHL / legHR, [anchors.back]
//
// Pose contract (all optional): { speed 0..24, grounded = true, vy, glide, charge, flame, turn -1..1, hurt 0..1,
//   land 0..1, dead, cheer, look -1..1, t, flash 0..1 }
// Creation options: { seed, still } - `still` switches the idle blink / look-around / breathing / tail sway off (for review renders).
import * as THREE from 'three';
import { U } from '../../../engine/materials.js';
import { Rig, ellipsoid, triF, triDouble, bar, setBias, clamp, num, heal, lerp, sstep, damp, spring, mix3, TAU, nextSeed, seeded } from './rig.js';
import { superRing, meshRings, sweep, spline } from './parts.js';

// ---- palette (raw albedo tints) -------------------------------------------------------------------------------------
const COAT = [0.58, 0.19, 0.16], COAT_HI = [0.70, 0.28, 0.19], COAT_LO = [0.36, 0.10, 0.12];
const CREAM = [0.86, 0.72, 0.52];
const SOCK = [0.17, 0.11, 0.17], SOCK_LO = [0.12, 0.08, 0.13];
const HORN = [0.60, 0.50, 0.38], HORN_LO = [0.36, 0.27, 0.22], HORN_TIP = [0.82, 0.74, 0.58];
const TEAL = [0.08, 0.38, 0.40], TEAL_HI = [0.16, 0.56, 0.52], TEAL_LO = [0.05, 0.24, 0.29];
const EAR_IN = [0.72, 0.40, 0.34];
const MOUTH = [0.50, 0.13, 0.17], TONGUE = [0.82, 0.36, 0.38];
const POD = [1.0, 0.56, 0.14], POD_HI = [1.0, 0.86, 0.42];
const EYE_W = [0.98, 0.96, 0.90], IRIS = [0.10, 0.56, 0.52], IRIS_HI = [0.42, 0.86, 0.68], INK = [0.05, 0.03, 0.07];

const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const neg3 = (a) => [-a[0], -a[1], -a[2]];

// ---- pivots in model space (rest pose) ------------------------------------------------------------------------------
const W = {
  body: [0, 0.60, 0], head: [0, 1.00, 0.40], jaw: [0, 1.085, 0.60], eyes: [0, 1.235, 0.60], mouth: [0, 1.09, 0.94],
  back: [0, 0.86, -0.08], wing: [0.10, 0.82, 0.10], ear: [0.225, 1.17, 0.33], tail: [0, 0.66, -0.40],
  legFL: [0.135, 0.56, 0.21], legFR: [-0.135, 0.56, 0.21], legHL: [0.15, 0.58, -0.27], legHR: [-0.15, 0.58, -0.27],
};
const DROP = 0.08;                                     // the body is drawn this much higher than it stands: the legs are short, he is a small dragon
const BODY_Y = W.body[1] - DROP;
const HEAD_AT = sub3(W.head, W.body), JAW_AT = sub3(W.jaw, W.head), EYES_AT = sub3(W.eyes, W.head), MOUTH_AT = sub3(W.mouth, W.head);
const BACK_AT = sub3(W.back, W.body), WING_AT = sub3(W.wing, W.body), TAIL_AT = sub3(W.tail, W.body);
const ELBOW = [0.40, 0.0, -0.03];
const TAIL_LEN = [0.34, 0.32, 0.26];
const CHARGE_HEAD = 0.85;                              // the head tucks this far down on top of the body's own pitch: the curls of the horns lead

// ---- body -----------------------------------------------------------------------------------------------------------
/** superellipse rings along z: rows [z, cy, rx, ry, e]; a row with no radius is a pole */
function ringsZ(rows, col, { cx = 0, N = 14, rot = Math.PI / 2 } = {}) {
  return rows.map((r, i) => {
    const pts = superRing(cx, r[1], r[0], r[2], r[3], r[4] || 2, N, rot);
    return { pts, cols: pts.map((_, j) => col(rot + (j / N) * TAU, i, r)) };
  });
}
/** the coat: lighter along the back, cream underneath, with soft darker saddle bars across the back on every other ring */
const coat = (bars) => (th, i, r) => {
  const s = Math.sin(th);
  let c = mix3(COAT, COAT_HI, sstep(0.0, 0.9, s));
  if (bars && i % 2) c = mix3(c, COAT_LO, sstep(0.35, 0.8, s) * 0.8);
  const f = bars === 2 ? 1.05 * sstep(0.12, 0.30, r[0]) : 0;                               // the cream climbs the chest to meet the bib of the neck
  return mix3(c, CREAM, sstep(-0.45 + f, -0.75 + f, s));
};
const TORSO = [
  [-0.455, 0.66, 0, 0], [-0.44, 0.66, 0.10, 0.10], [-0.39, 0.65, 0.17, 0.17], [-0.31, 0.63, 0.215, 0.215], [-0.23, 0.62, 0.225, 0.225],
  [-0.15, 0.615, 0.215, 0.22], [-0.07, 0.61, 0.205, 0.215], [0.01, 0.61, 0.205, 0.215], [0.09, 0.62, 0.215, 0.225], [0.17, 0.635, 0.215, 0.235],
  [0.25, 0.65, 0.195, 0.225], [0.32, 0.665, 0.15, 0.18], [0.36, 0.67, 0.08, 0.10], [0.375, 0.67, 0, 0],
];
function torsoGeo(b) {
  b.translate(...neg3(W.body));
  setBias(0.4);
  meshRings(b, ringsZ(TORSO, coat(2)));
  // a ridge of small round teal plates from the neck to the hips (it runs on down the tail)
  setBias(0.6);
  for (const [y, z, h] of [[1.13, 0.215, 0.042], [1.03, 0.160, 0.050], [0.93, 0.100, 0.056], [0.862, 0.010, 0.060], [0.845, -0.09, 0.062], [0.850, -0.19, 0.058], [0.835, -0.29, 0.052], [0.79, -0.375, 0.046]]) scute(b, y, z, h);
  setBias(0.4);
  // the neck: out of the chest, up and forward into the back of the head, with the cream running up its front
  const pts = spline([[0, 0.62, 0.15, 0.205], [0, 0.78, 0.235, 0.175], [0, 0.93, 0.325, 0.148], [0, 1.05, 0.39, 0.142]], 3);
  sweep(b, pts.map((q) => ({ p: [q[0], q[1], q[2]], r: q[3], col: neckCol })), { segs: 12, up: [0, 0, 1] });
}
const scute = (b, y, z, h) => ellipsoid(b, 0, y, z, 0.014, h, h * 0.85, { segs: 10, rings: 6, col: TEAL_HI });
const neckCol = (th) => { const f = Math.cos(th); return mix3(mix3(COAT, COAT_HI, sstep(0.2, -0.9, f) * 0.7), CREAM, sstep(0.25, 0.6, f)); };

// ---- head ----------------------------------------------------------------------------------------------------------
const SKULL = [
  [0.215, 1.23, 0, 0], [0.225, 1.23, 0.09, 0.085], [0.27, 1.235, 0.18, 0.165], [0.34, 1.245, 0.235, 0.215], [0.42, 1.25, 0.26, 0.235], [0.50, 1.25, 0.258, 0.232],
  [0.57, 1.238, 0.235, 0.215], [0.61, 1.215, 0.203, 0.187], [0.645, 1.183, 0.160, 0.140], [0.685, 1.160, 0.126, 0.100], [0.74, 1.147, 0.108, 0.080], [0.81, 1.137, 0.092, 0.068], [0.87, 1.132, 0.076, 0.058],
  [0.915, 1.13, 0.05, 0.042], [0.935, 1.13, 0, 0],
];
const skullCol = (th, i, r) => {
  const s = Math.sin(th), snout = sstep(0.60, 0.80, r[0]);
  let c = mix3(COAT, COAT_HI, sstep(0, 0.9, s));
  if (r[0] < 0.6) c = mix3(c, COAT_LO, sstep(0.93, 1, s) * 0.75);                         // the bar of the back runs on over the crown
  return mix3(c, CREAM, Math.max(sstep(-0.35, -0.7, s), snout * sstep(0.55, 0.1, s)));    // cream cheeks and the sides of the snout
};
const JAW = [[0.50, 1.075, 0.13, 0.05], [0.60, 1.068, 0.118, 0.050], [0.70, 1.066, 0.090, 0.044], [0.79, 1.070, 0.070, 0.036], [0.85, 1.077, 0.052, 0.028], [0.885, 1.083, 0.028, 0.017], [0.897, 1.086, 0, 0]];

/** a ram's horn: from the crown out and back, round and down under the curl, forward to a tip beside the cheek */
function hornPath(s) {
  const n = 23, out = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1), a = 1.05 + t * 5.7;                       // the turn, in the side plane (0 = forward, growing = up, back, down, forward)
    const R = lerp(0.158, 0.072, t) * lerp(0.5, 1, sstep(0, 0.16, t));      // (the root starts inside the skull)
    const p = [s * (0.105 + 0.185 * sstep(0.02, 0.55, t) + 0.055 * t), 1.305 + Math.sin(a) * R, 0.385 + Math.cos(a) * R];
    let col = i % 2 ? HORN_LO : HORN;
    col = mix3(col, HORN_TIP, sstep(0.72, 1, t));
    out.push({ p, r: i === n - 1 ? 0 : lerp(0.068, 0.020, Math.pow(t, 1.15)) * (i % 2 ? 0.9 : 1), col });
  }
  return out;
}
const HORN_FRONT = (s) => { let q = null; for (const r of hornPath(s)) if (!q || r.p[2] > q[2]) q = r.p; return q; };

function skullGeo(b) {
  b.translate(...neg3(W.head));
  setBias(0.4);
  meshRings(b, ringsZ(SKULL, skullCol, { N: 16 }));
  ellipsoid(b, 0, 1.00, 0.385, 0.146, 0.150, 0.146, { segs: 14, rings: 8, rot: Math.PI / 2, col: (th) => mix3(COAT, CREAM, sstep(0.55, 0.15, Math.sin(th)) * 0.999) });   // the throat: turns with the head inside the top of the neck, so no gap opens
  setBias(0.6);
  for (const s of [1, -1]) sweep(b, hornPath(s), { segs: 9, up: [1, 0, 0], cap0: true });
  setBias(0.3);
  ellipsoid(b, 0, 1.165, 0.915, 0.042, 0.028, 0.030, { segs: 10, rings: 5, col: SOCK });                          // the nose
  for (const s of [1, -1]) {                                                                                     // brows: dark dashes that give him a look
    sweep(b, spline([[s * 0.050, 1.372, 0.622, 0.007], [s * 0.115, 1.392, 0.600, 0.020], [s * 0.185, 1.365, 0.560, 0.007]], 3).map((q) => ({ p: q.slice(0, 3), r: q[3], col: COAT_LO })), { segs: 6 });
  }
  plate(b, 1.088, MOUTH);
}
function plate(b, y, col) {
  const R = JAW.filter((r) => r[2] > 0);
  for (let i = 0; i < R.length - 1; i++) {
    const [z0, , a] = R[i], [z1, , c] = R[i + 1], k = 0.8;
    triDouble(b, [k * a, y, z0], [-k * a, y, z0], [-k * c, y, z1], col);
    triDouble(b, [k * a, y, z0], [-k * c, y, z1], [k * c, y, z1], col);
  }
}
function jawGeo(b) {
  b.translate(...neg3(W.jaw));
  setBias(0.3);
  meshRings(b, ringsZ(JAW, () => CREAM, { N: 12 }), { cap0: true });
  plate(b, 1.118, TONGUE);
}
/** a long soft ear: a leaf that hangs out and back, dark at the tip, rosy inside */
function earGeo(b) {
  const L = [[0, 0.028, 0], [0.09, 0.062, 0.012], [0.19, 0.072, 0.010], [0.28, 0.050, -0.004], [0.35, 0, -0.022]];   // [along, half-width, sag]
  const at = (i, k, lift = 0) => [L[i][0], L[i][2] + lift, k * L[i][1]];
  setBias(0.5);
  for (let i = 0; i < L.length - 1; i++) {
    const c0 = mix3(COAT, SOCK, sstep(0.17, 0.30, L[i][0])), c1 = mix3(COAT, SOCK, sstep(0.17, 0.30, L[i + 1][0]));
    const n0 = mix3(EAR_IN, SOCK, sstep(0.2, 0.32, L[i][0])), n1 = mix3(EAR_IN, SOCK, sstep(0.2, 0.32, L[i + 1][0]));
    const up = (k) => 0.026 * (1 - k * k);
    for (const [k0, k1] of [[-1, 0], [0, 1]]) {
      quad(b, at(i, k0, up(k0)), at(i, k1, up(k1)), at(i + 1, k1, up(k1) * (i === L.length - 2 ? 0 : 1)), at(i + 1, k0, up(k0) * (i === L.length - 2 ? 0 : 1)), c0, c1, 1);
      quad(b, at(i, k0), at(i, k1), at(i + 1, k1), at(i + 1, k0), n0, n1, -1);
    }
  }
}
/** a quad facing up (dir 1) or down (-1), coloured c0 at its first edge and c1 at its second */
function quad(b, p0, p1, p2, p3, c0, c1, dir) {
  if (dir > 0) { triF(b, p0, p1, p2, c0, c0, c1); triF(b, p0, p2, p3, c0, c1, c1); } else { triF(b, p0, p2, p1, c0, c1, c0); triF(b, p0, p3, p2, c0, c1, c1); }
}

// eyes: big and round at the front corners of the head, a teal iris, a round pupil and a glint, with a coat-coloured lid over the top
function eyesGeo(b) {
  b.translate(...neg3(W.eyes));
  for (const s of [1, -1]) {
    b.push().translate(s * 0.122, 1.262, 0.622).rotateY(s * 0.52).rotateX(-0.30);
    ellipsoid(b, 0, 0, 0, 0.080, 0.096, 0.040, { segs: 16, rings: 8, col: EYE_W });
    const disc = (cx, cy, rx, ry, z, c, c2 = c) => {
      const N = 14, P = (a) => [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, z];
      for (let j = 0; j < N; j++) { const a0 = (j / N) * TAU, a1 = ((j + 1) / N) * TAU; const k = (a) => mix3(c, c2, sstep(0.3, -1, Math.sin(a))); triF(b, [cx, cy, z], P(a0), P(a1), mix3(c, c2, 0.4), k(a0), k(a1)); }
    };
    const x = -s * 0.012;
    disc(x, -0.006, 0.055, 0.067, 0.0405, IRIS, IRIS_HI);
    disc(x, -0.004, 0.035, 0.046, 0.0425, INK);
    disc(x + 0.016, 0.026, 0.013, 0.015, 0.0445, [1, 1, 1]);
    disc(x - 0.014, -0.026, 0.006, 0.007, 0.0445, [1, 1, 1]);
    b.pop();
  }
}

// ---- legs ------------------------------------------------------------------------------------------------------------
// rows [y, z offset, rx, rz]: a round shoulder or haunch that melts into the flank, a slim shin in a dark sock, a soft paw
const LEG = {
  front: { rows: [[0.70, -0.02, 0, 0], [0.67, -0.02, 0.062, 0.085], [0.58, -0.01, 0.092, 0.115], [0.48, 0.0, 0.084, 0.098], [0.38, 0.005, 0.068, 0.074], [0.28, 0.0, 0.056, 0.060], [0.18, -0.005, 0.051, 0.054], [0.09, 0.0, 0.053, 0.058], [0.04, 0.005, 0.056, 0.062]], paw: 0.045 },
  hind: { rows: [[0.76, 0.0, 0, 0], [0.72, 0.0, 0.070, 0.110], [0.62, 0.015, 0.108, 0.158], [0.51, 0.030, 0.104, 0.150], [0.40, 0.020, 0.082, 0.110], [0.30, -0.030, 0.060, 0.070], [0.20, -0.055, 0.050, 0.054], [0.10, -0.040, 0.051, 0.056], [0.04, -0.025, 0.055, 0.064]], paw: 0.020 },
};
const legPivot = (hind, side) => (hind ? (side > 0 ? W.legHL : W.legHR) : (side > 0 ? W.legFL : W.legFR));
function legGeo(b, hind, side) {
  const D = hind ? LEG.hind : LEG.front, piv = legPivot(hind, side), N = 12;
  b.translate(...neg3(piv));
  setBias(0.4);
  meshRings(b, D.rows.map(([y, dz, rx, rz]) => {
    const pts = [], sock = sstep(0.36, 0.24, y), fat = 1 + 0.12 * sstep(0.5, 0.3, y), yy = y > 0.5 ? y : DROP + y * (0.5 - DROP) / 0.5;
    for (let j = 0; j < N; j++) { const a = (j / N) * TAU; pts.push([piv[0] + side * 0.012 + Math.cos(a) * rx * fat, yy, piv[2] + dz + Math.sin(a) * rz * fat]); }
    return { pts, cols: pts.map(() => mix3(mix3(COAT, COAT_HI, sstep(0.45, 0.7, y) * 0.4), SOCK, sock)) };
  }));
  const px = piv[0] + side * 0.012, pz = piv[2] + D.paw;
  ellipsoid(b, px, DROP + 0.047, pz, 0.075, 0.047, 0.105, { segs: 12, rings: 7, col: SOCK });
  for (const d of [-0.040, 0, 0.040]) ellipsoid(b, px + d, DROP + 0.034, pz + 0.082 - Math.abs(d) * 0.35, 0.026, 0.032, 0.036, { segs: 8, rings: 5, col: d ? SOCK_LO : SOCK });
}
function footPoints(hind, side) {
  const D = hind ? LEG.hind : LEG.front, piv = legPivot(hind, side), pts = [];
  for (const z of [-0.09, 0, 0.115]) for (const x of [-0.06, 0.06]) pts.push([side * 0.012 + x, DROP - piv[1], D.paw + z]);
  return pts;
}

// ---- tail -----------------------------------------------------------------------------------------------------------
const TAIL_R = [0.118, 0.088, 0.060, 0.030];
function tailGeo(b, i) {
  const L = TAIL_LEN[i], r0 = TAIL_R[i], r1 = TAIL_R[i + 1], rows = [];
  if (i > 0) rows.push([r0 * 0.9, 0, 0, 0], [r0 * 0.6, 0, r0 * 0.75, r0 * 0.75]);        // a round start inside the segment before it, so a bend never opens a gap
  else rows.push([0.10, 0, 0.14, 0.14]);
  for (let k = 0; k <= 4; k++) rows.push([-L * (k / 4), 0, lerp(r0, r1, k / 4), lerp(r0, r1, k / 4)]);
  setBias(0.4);
  meshRings(b, ringsZ(rows, (th, k) => { const c = coat(true)(th, k + i); return i === 2 ? mix3(c, SOCK, sstep(0.2, 0.9, (k - 2) / 4)) : c; }, { N: 12 }));
  setBias(0.6);
  for (const t of [0.22, 0.72]) { const q = lerp(r0, r1, t); if (i < 2) scute(b, q * 0.98, -L * t, 0.020 + q * 0.24); }
}
// the lantern pod: a six-ribbed papery husk, lit from inside, hanging off the end of the tail
const POD_ROWS = [[0.0, 0.020], [-0.035, 0.062], [-0.085, 0.104], [-0.145, 0.116], [-0.205, 0.090], [-0.250, 0.046], [-0.290, 0]];
function podGeo(b) {
  const N = 12;
  const P = (i, j) => { const [z, r] = POD_ROWS[i], a = (j / N) * TAU, k = j % 2 ? 0.88 : 1; return [Math.cos(a) * r * k, Math.sin(a) * r * k, z]; };
  const C = (i, j) => mix3(POD, POD_HI, (j % 2 ? 1 : 0.25) * Math.sin((i / (POD_ROWS.length - 1)) * Math.PI));
  for (let i = 0; i < POD_ROWS.length - 1; i++) for (let j = 0; j < N; j++) {
    triF(b, P(i, j), P(i + 1, j + 1), P(i, j + 1), C(i, j), C(i + 1, j + 1), C(i, j + 1));
    triF(b, P(i, j), P(i + 1, j), P(i + 1, j + 1), C(i, j), C(i + 1, j), C(i + 1, j + 1));
  }
}
function podRibsGeo(b) {
  setBias(0.6);
  for (let j = 0; j < 6; j++) {
    const a = (j / 6) * TAU;
    sweep(b, POD_ROWS.map(([z, r], i) => ({ p: [Math.cos(a) * (r + 0.002), Math.sin(a) * (r + 0.002), z], r: i === POD_ROWS.length - 1 ? 0.003 : 0.008, col: COAT_LO })), { segs: 5 });
  }
  ellipsoid(b, 0, 0, -0.012, 0.050, 0.050, 0.028, { segs: 10, rings: 5, col: SOCK });      // the cap it hangs from
}

// ---- wings ----------------------------------------------------------------------------------------------------------
// built spread flat (x out, z back), in two parts so they really fold: shoulder to elbow, and from the elbow a fan of three fingers with a scalloped edge
const tri2 = (b, a, c, d, ca, cc, cd) => triDouble(b, a, c, d, ca, cc, cd);
function wingInGeo(b) {
  setBias(0.8);
  const S = [0, 0, 0], E = ELBOW, B = [0.03, 0, -0.34], M = [0.19, -0.015, -0.27], T = [0.36, 0, -0.47];
  tri2(b, S, M, B, TEAL_LO, TEAL, TEAL_HI); tri2(b, S, E, M, TEAL_LO, TEAL_LO, TEAL); tri2(b, E, T, M, TEAL_LO, TEAL_HI, TEAL);
  setBias(0.4);
  sweep(b, spline([[0, 0, 0, 0.040], [0.2, 0.012, 0.015, 0.032], [...E, 0.026]], 3).map((q) => ({ p: q.slice(0, 3), r: q[3], col: COAT })), { segs: 8, cap0: true });
}
function wingOutGeo(b) {
  const F = [[0.74, 0, -0.14], [0.60, 0, -0.44], [0.30, 0, -0.58], [-0.04, 0, -0.44]], y = 0.004;
  setBias(0.8);
  const O = [0, y, 0];
  for (let i = 0; i < 3; i++) {                                                             // each web between two fingers dips in between their tips
    const a = F[i], c = F[i + 1], d = [(a[0] + c[0]) / 2 * 0.80, y - 0.012, (a[2] + c[2]) / 2 * 0.80];
    const p = [a[0] * 0.94, y, a[2] * 0.94], q = [c[0] * 0.94, y, c[2] * 0.94];
    tri2(b, O, p, d, TEAL_LO, TEAL, TEAL_HI); tri2(b, O, d, q, TEAL_LO, TEAL_HI, TEAL);
  }
  setBias(0.4);
  ellipsoid(b, 0, 0, 0, 0.032, 0.030, 0.032, { segs: 8, rings: 5, col: COAT });
  F.slice(0, 3).forEach((f, i) => bar(b, [0, y, 0], f, 0.022 - i * 0.004, 0.005, COAT, { segs: 6, cap1: true, col1: SOCK }));
}

// ---- model ------------------------------------------------------------------------------------------------------------
export function createTaper(assets, opts) {
  opts = opts || {};
  const R = new Rig(assets, 'taper');
  const M = R.litMat(null), G = R.glowMat(null), LAMP = R.glowMat(null);
  const rnd = seeded(nextSeed(opts));

  const body = R.pivot(R.rig, 0, BODY_Y, 0, 'body');
  R.part(body, M, torsoGeo, 'torso');
  const head = R.pivot(body, ...HEAD_AT, 'head');
  R.part(head, M, skullGeo, 'skull');
  const hornTips = [1, -1].map((s) => R.pivot(head, ...sub3(HORN_FRONT(s), W.head), s > 0 ? 'hornL' : 'hornR'));
  const jaw = R.pivot(head, ...JAW_AT, 'jaw');
  R.part(jaw, M, jawGeo, 'jaw');
  const eyes = R.pivot(head, ...EYES_AT, 'eyes');
  R.part(eyes, G, eyesGeo, 'eyes', true);
  const ears = [1, -1].map((s) => {
    const m = R.pivot(head, 0, 0, 0, s > 0 ? 'earL' : 'earR'); m.scale.x = s;
    const e = R.pivot(m, ...sub3(W.ear, W.head), 'ear'); e.rotation.order = 'YZX';
    R.part(e, M, earGeo, 'ear');
    return e;
  });
  const mouth = R.pivot(head, ...MOUTH_AT, 'mouth');
  const back = R.pivot(body, ...BACK_AT, 'back');

  const wings = [], elbows = [];
  for (const s of [1, -1]) {
    const mirror = R.pivot(body, 0, 0, 0, s > 0 ? 'wingL' : 'wingR'); mirror.scale.x = s;
    const w = R.pivot(mirror, ...WING_AT, 'wing'); w.rotation.order = 'YXZ';
    R.part(w, M, wingInGeo, 'wingIn');
    const e = R.pivot(w, ...ELBOW, 'elbow');
    R.part(e, M, wingOutGeo, 'wingOut');
    wings.push(w); elbows.push(e);
  }

  const tails = [];
  let par = body;
  for (let i = 0; i < 4; i++) {
    const at = i ? [0, 0, -TAIL_LEN[i - 1]] : TAIL_AT;
    par = R.pivot(par, ...at, i < 3 ? 'tail' + (i + 1) : 'tip');
    if (i < 3) R.part(par, M, (b) => tailGeo(b, i), 'tail' + (i + 1));
    else { R.part(par, LAMP, podGeo, 'pod', true); R.part(par, M, podRibsGeo, 'podRibs'); }
    tails.push(par);
  }

  // legs
  const legDefs = [
    { n: 'FL', side: 1, hind: false, off: 0 },
    { n: 'FR', side: -1, hind: false, off: Math.PI },
    { n: 'HL', side: 1, hind: true, off: Math.PI },
    { n: 'HR', side: -1, hind: true, off: 0 },
  ];
  const legs = legDefs.map((d) => {
    const at = sub3(legPivot(d.hind, d.side), W.body);
    const p = R.pivot(body, at[0], at[1], at[2], 'leg' + d.n);
    R.part(p, M, (b) => legGeo(b, d.hind, d.side), 'leg' + d.n);
    return { ...d, x: at[0], y: at[1], z: at[2], p, pts: footPoints(d.hind, d.side) };
  });
  const _m0 = new THREE.Matrix4(), _m1 = new THREE.Matrix4(), _v = new THREE.Vector3();

  // ---- animation state -----------------------------------------------------------------------------------------
  const S = {
    time: rnd() * 10, phase: rnd() * TAU, move: 0, run: 0, air: 0, rise: 0, glide: 0, charge: 0, flame: 0, cheer: 0, dead: 0, hurt: 0,
    land: 0, turn: 0, lookYaw: 0, lookPitch: 0, lookTarget: 0, lookPTarget: 0, lookT: 2 + rnd() * 3, blinkT: 1 + rnd() * 2.5, blink: 0,
    flameT: 0, wasFlame: false, tailW: rnd() * 6, spread: 0, breathe: rnd() * 6, boost: -1, ears: 0,
  };
  const idleK = opts.still ? 0 : 1;                        // review renders: no idle blink / look-around / breathing / tail sway
  if (opts.still) { S.lookT = 1e9; S.blinkT = 1e9; }

  function update(dt, pose) {
    pose = pose || {};
    dt = clamp(dt || 0, 0, 0.1);
    heal(S);
    const speed = clamp(num(pose.speed), 0, 60);
    const grounded = pose.grounded !== false;
    const vy = clamp(num(pose.vy), -80, 80);
    const dead = !!pose.dead;
    const glideT = !!pose.glide && !grounded && !dead ? 1 : 0;
    const chargeT = !!pose.charge && !dead ? 1 : 0;
    const flameT = !!pose.flame && !dead ? 1 : 0;
    const cheerT = !!pose.cheer && !dead ? 1 : 0;
    const hurt = clamp(pose.hurt || 0, 0, 1);
    const land = clamp(pose.land || 0, 0, 1);
    const turnT = clamp(pose.turn || 0, -1, 1);
    const lookIn = pose.look;

    S.time += dt;
    // "character light": lift the albedo at night so the hero pops; towards daybreak the boost fades
    const day = clamp(U.uDay.value);
    const br = lerp(1.35, 1.0, day), bg = lerp(1.35, 1.0, day), bb = lerp(1.40, 1.0, day);
    if (Math.abs(br + bg + bb - S.boost) > 0.006) { S.boost = br + bg + bb; R.boost(br, bg, bb); }
    S.move = damp(S.move, sstep(0.25, 2.5, speed) * (grounded ? 1 : 0), 12, dt);
    S.run = damp(S.run, sstep(5, 12, speed), 8, dt);
    S.air = damp(S.air, grounded ? 0 : 1, 16, dt);
    S.rise = damp(S.rise, clamp(vy / 9, -1, 1), 10, dt);
    S.glide = damp(S.glide, glideT, 8, dt);
    S.charge = damp(S.charge, chargeT, 8, dt);
    S.flame = damp(S.flame, flameT, 11, dt);
    S.cheer = damp(S.cheer, cheerT, 9, dt);
    spring(S, 'dead', dead ? 1 : 0, 110, 12, dt);      // bouncy tumble: overshoots then settles
    S.hurt = damp(S.hurt, hurt, 40, dt);
    S.land = damp(S.land, land, 40, dt);
    S.turn = damp(S.turn, turnT, 9, dt);
    if (flameT && !S.wasFlame) S.flameT = 0;
    S.wasFlame = !!flameT;
    if (flameT) S.flameT += dt;

    const runK = S.run, chargeK = S.charge, airK = S.air, glideK = S.glide, flameK = S.flame, cheerK = S.cheer;
    const deadK = clamp(S.dead, 0, 1), hurtK = S.hurt, landK = S.land, rise = S.rise, turn = S.turn;
    const up = sstep(-0.3, 0.3, rise);      // 0 falling .. 1 rising (smooth, no sign switches)

    // gait phase: stride frequency proportional to speed (capped), faster when charging
    const freq = Math.min(1.5 + speed * 0.24, 3.6) * (1 + 0.25 * chargeK);
    S.phase += TAU * freq * dt * (S.move > 0.02 ? 1 : 0.25);
    const ph = S.phase;
    const gait = S.move * (1 - airK);
    const calm = (1 - gait) * (1 - airK) * (1 - deadK) * idleK;
    S.breathe += dt * (1.6 + 1.6 * runK);
    const breath = Math.sin(S.breathe) * idleK;
    S.tailW += dt * (1.7 + 2.2 * gait);

    // ---- eyes: blink + expression ---------------------------------------------------------------------------------
    S.blinkT -= dt;
    if (S.blinkT <= 0) { S.blink = 0.16; S.blinkT = 2.4 + rnd() * 2.6; if (rnd() < 0.18) S.blinkT = 0.35; }
    let blinkOpen = 1;
    if (S.blink > 0) {
      S.blink -= dt;
      const k = 1 - S.blink / 0.16;
      blinkOpen = clamp(k < 0.4 ? 1 - (k / 0.4) * 0.92 : 0.08 + 0.92 * ((k - 0.4) / 0.6), 0.08, 1);
    }
    const squint = clamp(0.32 * chargeK + 0.5 * hurtK + 0.25 * flameK + 0.12 * cheerK + 0.85 * deadK, 0, 0.9);
    eyes.scale.set(1 + 0.06 * hurtK, blinkOpen * (1 - squint) * (1 + 0.05 * airK), 1);

    // ---- head look ------------------------------------------------------------------------------------------------
    S.lookT -= dt;
    if (S.lookT <= 0) {
      S.lookT = 2.5 + rnd() * 3.5;
      S.lookTarget = (rnd() - 0.5) * 1.1;
      S.lookPTarget = (rnd() - 0.5) * 0.25;
    }
    const asked = lookIn !== undefined && Math.abs(lookIn) > 0.02;      // look = 0 (the game's default) means "no request"
    const lookTarget = asked ? clamp(lookIn, -1, 1) * 0.75 : S.lookTarget * calm;
    S.lookYaw = damp(S.lookYaw, lookTarget, 5, dt);
    S.lookPitch = damp(S.lookPitch, asked ? 0 : S.lookPTarget * calm, 4, dt);

    // ---- body ---------------------------------------------------------------------------------------------------
    const recoil = flameK * Math.exp(-S.flameT * 7);
    const bobA = (lerp(0.010, 0.034, runK) + 0.04 * chargeK) * gait;
    const bob = Math.sin(2 * ph + 0.6) * bobA;
    const noseDown = 0.05 * runK + 0.22 * chargeK + 0.27 * glideK - 0.14 * flameK - 0.26 * recoil - 0.16 * airK * (1 - glideK) * rise
      - 0.34 * hurtK - 0.05 * cheerK + 0.16 * landK + 0.02 * Math.sin(2 * ph) * gait;
    const roll = 0.22 * turn * (1 - 0.4 * glideK) + glideK * turn * 0.35 + 0.03 * Math.sin(ph) * gait;
    body.rotation.set(noseDown, 0, roll);
    const shake = hurtK * Math.sin(S.time * 55) * 0.045;
    body.position.set(shake, BODY_Y + bob - 0.03 * chargeK - 0.035 * flameK + 0.006 * breath * calm - 0.03 * landK - 0.03 * airK * glideK,
      -0.15 * recoil - 0.02 * hurtK);
    const chest = 0.018 * breath * calm + 0.07 * flameK * (S.flameT < 0.4 ? 1 - Math.exp(-S.flameT * 6) : 0.6);
    body.scale.set(1 + chest * 0.6, 1 + chest, 1 + chest * 0.6);

    // rig squash (about the ground): landing + hurt + run bounce
    const sq = 0.30 * landK + 0.16 * hurtK;
    R.rig.scale.set(1 + sq * 0.45, 1 - sq, 1 + sq * 0.45);
    const hop = cheerK * Math.abs(Math.sin(S.time * TAU * 1.5)) * 0.32;
    const roll90 = (Math.PI / 2) * S.dead;       // spring position: overshoots a little
    R.rig.rotation.set(0, 0, -roll90);
    R.rig.position.set(0.36 * Math.sin(roll90), hop + 0.48 * Math.sin(roll90), 0);

    // ---- head + jaw ---------------------------------------------------------------------------------------------
    const headPitch = -noseDown * 0.85 + CHARGE_HEAD * chargeK - 0.55 * flameK - 0.25 * glideK - 0.22 * cheerK + 0.05 * Math.sin(2 * ph + 1.0) * gait
      - 0.28 * hurtK + 0.1 * landK + S.lookPitch - 0.10 * airK * Math.max(0, rise) + 0.15 * airK * Math.max(0, -rise) - 0.15 * recoil
      - 0.02 * breath * calm;
    head.rotation.set(headPitch, S.lookYaw + 0.30 * turn + shake * 2, -0.06 * S.lookYaw + 0.12 * Math.sin(S.time * 3) * cheerK);
    head.position.set(HEAD_AT[0], HEAD_AT[1] + 0.01 * breath * calm, HEAD_AT[2]);
    // the ears: out and a little down at rest, swept back by speed and by the ram, up in a fall and when he cheers, flat when hurt
    const pin = clamp(0.55 * runK * gait + chargeK + 0.6 * glideK + 0.8 * hurtK + 0.4 * flameK);
    S.ears = damp(S.ears, bob * 9 - 0.5 * rise * airK, 9, dt);
    ears.forEach((e, i) => e.rotation.set(-0.5, lerp(0.35, 1.05, pin) + (i ? -1 : 1) * 0.12 * S.lookYaw, -0.42 + 0.30 * pin - S.ears + 0.35 * cheerK - 0.5 * deadK));
    const pant = (0.03 + 0.05 * runK) * (0.5 + 0.5 * Math.sin(2 * ph)) * gait;
    jaw.rotation.set(0.015 + pant + 0.62 * flameK + 0.26 * cheerK + 0.20 * hurtK + 0.05 * airK + 0.18 * deadK + 0.12 * glideK, 0, 0);

    // ---- wings ------------------------------------------------------------------------------------------------
    // rest = the raised sails; spreading rolls each wing about its root out to the side (a swept, nearly level glider wing)
    const spreadT = clamp(0.5 * airK * (1 - glideK) * lerp(1.1, 0.85, up) + glideK + 0.35 * flameK + 0.85 * cheerK + 0.55 * deadK + 0.45 * hurtK, 0, 1);
    S.spread = damp(S.spread, spreadT, 14, dt);
    const sp = S.spread;
    const flutter = Math.sin(S.time * TAU * 5.5) * 0.09 * glideK + Math.sin(S.time * TAU * 3.2) * 0.75 * cheerK * (1 - deadK)
      + Math.sin(S.time * TAU * 2.4) * 0.35 * airK * (1 - glideK) * lerp(1, 0.6, up);
    const jiggle = -bob * 5 * (1 - sp) + 0.03 * Math.sin(S.time * 1.3 + 1) * calm;
    for (let i = 0; i < 2; i++) {                         // folded: rolled up and swept back, the fan tucked behind the elbow; spread: flat and wide
      wings[i].rotation.set(lerp(0.12, 0.05, sp), lerp(0.95, 0.10, sp), lerp(0.72, 0.12, sp) + flutter + jiggle - 0.3 * deadK);
      elbows[i].rotation.set(0, lerp(0.62, 0, sp), lerp(-0.10, -0.08, sp) + flutter * 0.7);
    }

    // ---- tail ---------------------------------------------------------------------------------------------------
    // pitch is cumulative down the chain: the idle shape droops gently to the orange tip; states add a total lift.
    const shapeK = 1 - 0.75 * clamp(gait + chargeK + glideK + flameK);
    const tailTotal = 0.30 * runK * gait + 0.28 * chargeK + 0.55 * flameK + 0.06 * glideK + 0.45 * cheerK + 0.18 * hurtK
      + airK * (1 - glideK) * lerp(0.45, -0.30, up);
    const idleShape = [-0.22, 0.42, 0.62, 0.45];            // down from the hips, then up: he carries his lantern behind him
    const wgt = [0.30, 0.30, 0.25, 0.15];
    const ampY = [0.10, 0.16, 0.22, 0.28];
    for (let i = 0; i < 4; i++) {
      const lag = i * 0.85;
      const idleW = Math.sin(S.tailW - lag) * ampY[i] * (0.9 - 0.5 * gait) * (1 - 0.6 * glideK) * idleK;
      const runW = Math.sin(ph + Math.PI - lag * 0.5) * ampY[i] * 0.55 * gait;
      const cheerW = Math.sin(S.time * TAU * 2.6 - lag) * ampY[i] * 1.6 * cheerK;
      const glideW = Math.sin(S.time * TAU * 3 - lag * 1.2) * ampY[i] * 0.5 * glideK;
      const turnW = -turn * [0.14, 0.2, 0.26, 0.3][i] * (1 + glideK);
      const deadW = 0.5 * deadK * (i + 1) / 4;
      const pitch = idleShape[i] * shapeK + tailTotal * wgt[i]
        + 0.05 * Math.sin(S.tailW * 1.3 - lag) * calm - 0.25 * deadK * wgt[i] * 2 + 0.05 * Math.sin(2 * ph - lag) * gait;
      tails[i].rotation.set(pitch, idleW + runW + cheerW + glideW + turnW + deadW, 0);
    }

    // ---- legs ---------------------------------------------------------------------------------------------------
    const swingA = lerp(0.40, 0.62, runK) * (1 + 0.15 * chargeK);
    for (const L of legs) {
      const th = ph + L.off;
      const swing = (Math.sin(th) * swingA + (L.hind ? 0.0 : lerp(-0.10, -0.16, runK))) * gait;
      const lift = Math.max(0, Math.cos(th)) * gait * lerp(0.035, 0.085, runK);
      const front = !L.hind;
      const airNormal = front ? lerp(-0.75, -0.55, up) : lerp(0.45 + 0.1 * Math.sin(S.time * 9), 0.75, up);
      const airRot = lerp(airNormal, front ? -0.25 : 0.95, glideK);
      let rx = lerp(swing, airRot, airK);
      if (flameK > 0.01) rx += front ? -0.22 * flameK : 0.12 * flameK;
      if (front) rx += -0.9 * cheerK * (0.5 + 0.5 * Math.sin(S.time * TAU * 1.5 + (L.n === 'FL' ? 0 : 1)));
      const side = L.x > 0 ? 1 : -1;
      const splay = side * (0.22 * landK + 0.45 * deadK + 0.10 * flameK + 0.06 * chargeK);
      L.p.rotation.set(rx - 0.25 * deadK * (front ? 1 : -1), 0, splay);
      L.p.position.set(L.x, L.y + lift * (1 - airK) + 0.03 * airK * glideK - 0.02 * landK, L.z);
    }
    // ground contact: whatever the body does (bob, pitch, squash) the soles never sink below the root's ground plane —
    // the leg telescopes into the body instead (its top is buried in the torso anyway)
    R.rig.updateMatrix(); body.updateMatrix();
    _m0.multiplyMatrices(R.rig.matrix, body.matrix);
    const vs = Math.max(0.3, R.rig.scale.y * body.scale.y);
    for (const L of legs) {
      L.p.updateMatrix();
      _m1.multiplyMatrices(_m0, L.p.matrix);
      let mn = 1e9;
      for (const q of L.pts) { _v.set(q[0], q[1], q[2]).applyMatrix4(_m1); if (_v.y < mn) mn = _v.y; }
      if (mn < 0) L.p.position.y += Math.min(0.30, -mn / vs) * (1 - deadK);
    }

    // the lantern breathes like a flame, flares when he does and gutters when he is down
    const lamp = (0.92 + 0.08 * Math.sin(S.time * 5.3) * idleK + 0.35 * flameK + 0.15 * cheerK) * (1 - 0.65 * deadK) * (1 - 0.3 * hurtK);
    LAMP.uniforms.uColorMul.value.setRGB(lamp, lamp, lamp);

    if (pose.flash !== undefined) R.flash(clamp(pose.flash, 0, 1));
  }

  const testPoses = {
    idle: {},
    walk: { speed: 4 },
    run: { speed: 16 },
    jump: { grounded: false, vy: 7, speed: 6 },
    fall: { grounded: false, vy: -9, speed: 6 },
    glide: { grounded: false, glide: true, vy: -2, speed: 14 },
    charge: { speed: 22, charge: true },
    ramjump: { speed: 22, charge: true, grounded: false, vy: 3 },
    flame: { flame: true },
    hurt: (t) => { const k = (t % 1.6) / 0.7; const h = k < 1 ? 1 - k : 0; return { hurt: h, flash: h > 0.5 ? 1 : 0, t }; },
    dead: { dead: true },
    cheer: { cheer: true },
    land: (t) => { const k = (t % 1.5) / 0.4; return { land: k < 1 ? 1 - k : 0, t }; },
  };

  /** World position of the mouth for a root placed at (x, y, z) facing yaw — where the fire breath starts. */
  const _mw = new THREE.Vector3();
  function mouthWorld(x, y, z, yaw, out) {
    R.root.position.set(x, y, z);
    R.root.rotation.y = yaw;
    R.root.updateMatrixWorld(true);          // (the game's render sync re-places the root every frame, so this is only a probe)
    mouth.getWorldPosition(_mw);
    if (Number.isFinite(_mw.x + _mw.y + _mw.z)) { out.x = _mw.x; out.y = _mw.y; out.z = _mw.z; }
    return out;
  }

  return {
    root: R.root,
    mouthWorld,
    radius: 0.55,
    height: 1.05,
    anchors: { mouth, back, hornL: hornTips[0], hornR: hornTips[1] },
    testPoses,
    update,
    flash: (k) => R.flash(k),
    dispose: () => R.dispose(),
    get triangleCount() { return R.triangleCount; },
  };
}
