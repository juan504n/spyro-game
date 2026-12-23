// THE LOGOTYPE: SPYRO in letters of the game's own (nobody's font): each is a few strokes of a broad brush whose width swells and runs out in a claw, in the hero's purple with an edge of gold. The O is a
// beacon lantern: dark glass with a wick until the logo lands, and then its flame is lit (titlescreen.js draws the flame, live, where `O_GLASS` says). Drawn as vectors and kept as one picture per size.
//
// The space of the letters: x to the right, y down, a letter about 100 high from y 0 to y 100.

/** the strokes: `p` is a chain of cubic beziers (the first point, then two handles and an end each), `w` the brush's width along it (evenly spaced, eased between) */
const S = [{ p: [[84, 26], [78, 6], [62, -1], [44, 0], [14, 2], [2, 24], [18, 40], [32, 54], [78, 46], [76, 76], [74, 104], [22, 112], [-4, 78]], w: [6, 24, 30, 31, 31, 30, 24, 2] }];
const P = [
  { p: [[17, -13], [19, 10], [20, 22], [20, 40], [20, 74], [21, 94], [8, 122]], w: [34, 31, 29, 28, 26, 17, 2] },
  { p: [[16, 0], [44, -6], [84, -4], [82, 32], [80, 64], [50, 68], [24, 64]], w: [25, 26, 28, 30, 28, 25, 20] },
];
const Y = [
  { p: [[-6, -13], [8, 6], [18, 40], [46, 52]], w: [22, 27, 28, 24] },
  { p: [[92, -13], [80, 8], [66, 34], [50, 54], [40, 68], [42, 94], [22, 124]], w: [20, 27, 29, 30, 26, 17, 2] },
];
const R = [
  { p: [[17, -13], [19, 10], [20, 22], [20, 40], [20, 70], [21, 90], [8, 114]], w: [34, 31, 29, 28, 26, 17, 2] },
  { p: [[16, 0], [44, -6], [82, -4], [80, 28], [78, 54], [48, 58], [24, 56]], w: [25, 26, 28, 29, 27, 24, 20] },
  { p: [[40, 54], [54, 66], [62, 94], [100, 112]], w: [24, 28, 24, 2] },
];
const O_C = [47, 50], O_R = [36, 40];                                                 // (the middle of the ring's stroke)
const K = 0.5523;
const O = [{ p: [[47, 10], [47 + 36 * K, 10], [83, 50 - 40 * K], [83, 50], [83, 50 + 40 * K], [47 + 36 * K, 90], [47, 90], [47 - 36 * K, 90], [11, 50 + 40 * K], [11, 50], [11, 50 - 40 * K], [47 - 36 * K, 10], [47, 10]], w: [22, 26, 28, 26, 22, 26, 28, 26, 22], loop: true }];

/** the word: every letter with its place (x, y) and size: the first and the last are the biggest, and the middle sits a little higher, as on a banner */
const WORD = [
  { g: S, x: 0, y: 0, s: 1.12 },
  { g: P, x: 106, y: 0, s: 1.0 },
  { g: Y, x: 212, y: 0, s: 1.0 },
  { g: R, x: 314, y: 0, s: 1.0 },
  { g: O, x: 415, y: 0, s: 1.16 },
];
const PAD = 22, PY = 34;                                                              // (room round the word for its edge and its shadow)
/** the picture's size and the glass of the lantern (its middle and its half axes), in the letters' space, from the picture's top left corner */
export const LOGO = { w: 514 + PAD * 2, h: 128 + PY + 20 };
export const O_GLASS = { x: PAD + 415 + O_C[0] * 1.16, y: PY + O_C[1] * 1.16, rx: (O_R[0] - 13) * 1.16, ry: (O_R[1] - 11) * 1.16 };

/** a smooth line through the widths (Catmull-Rom), between the j-th and the next */
const spline = (a, j, e) => { const p1 = a[j], p2 = a[j + 1], p0 = a[j - 1] ?? p1, p3 = a[j + 2] ?? p2; return 0.5 * (2 * p1 + (p2 - p0) * e + (2 * p0 - 5 * p1 + 4 * p2 - p3) * e * e + (3 * p1 - p0 - 3 * p2 + p3) * e * e * e); };

/** the outline of a stroke, as points: down one side of the brush and back up the other */
export function strokeOutline(st, n = 16) {
  const segs = (st.p.length - 1) / 3, left = [], right = [], N = segs * n;
  for (let i = 0; i <= N; i++) {
    const u = i / N, a = Math.min(segs - 1, Math.floor(u * segs)), t = u * segs - a, q = 1 - t;
    const [p0, p1, p2, p3] = [st.p[a * 3], st.p[a * 3 + 1], st.p[a * 3 + 2], st.p[a * 3 + 3]];
    const at = (k) => q * q * q * p0[k] + 3 * q * q * t * p1[k] + 3 * q * t * t * p2[k] + t * t * t * p3[k];
    const dt = (k) => 3 * q * q * (p1[k] - p0[k]) + 6 * q * t * (p2[k] - p1[k]) + 3 * t * t * (p3[k] - p2[k]);
    const x = at(0), y = at(1), dx = dt(0), dy = dt(1), l = Math.hypot(dx, dy) || 1;
    const f = u * (st.w.length - 1), j = Math.min(st.w.length - 2, Math.floor(f)), e = f - j, w = Math.max(1, spline(st.w, j, e)) / 2;
    left.push([x - (dy / l) * w, y + (dx / l) * w]); right.push([x + (dy / l) * w, y - (dx / l) * w]);
  }
  return { left, right };
}

/** the word's shapes as one Path2D (in the letters' space, the pad added) */
function wordPath() {
  const path = new Path2D();
  const run = (pts, L, back) => { (back ? [...pts].reverse() : pts).forEach(([x, y], i) => { const X = PAD + L.x + x * L.s, Yy = PY + L.y + y * L.s; if (i) path.lineTo(X, Yy); else path.moveTo(X, Yy); }); };
  for (const L of WORD) for (const st of L.g) {
    const { left, right } = strokeOutline(st);
    if (st.loop) { run(right, L); path.closePath(); run(left, L, true); path.closePath(); continue; }          // (the inner line the other way round: a hole)
    const all = [...left, ...right.reverse()];
    // (every stroke is wound the same way, whichever way its brush went: where two overlap they add up, and the rule that fills them leaves no hole)
    let area = 0; all.forEach(([x, y], i) => { const [a, b] = all[(i + 1) % all.length]; area += x * b - a * y; });
    run(area < 0 ? all.reverse() : all, L); path.closePath();
  }
  return path;
}

const cache = new Map();
/** the logotype as a canvas, `k` canvas pixels to a unit of the letters' space (made once for a size) */
export function logoPicture(k) {
  const key = Math.round(k * 100);
  if (cache.has(key)) return cache.get(key);
  cache.clear();                                                                       // (a window is one size at a time)
  const W = Math.ceil(LOGO.w * k), H = Math.ceil(LOGO.h * k);
  const make = () => { const e = document.createElement('canvas'); e.width = W; e.height = H; const c = e.getContext('2d'); c.scale(k, k); c.lineJoin = 'round'; return [e, c]; };
  const path = wordPath(), top = PY - 22, bot = PY + 124;
  const grad = (c, stops) => { const g = c.createLinearGradient(0, top, 0, bot); stops.forEach(([o, s]) => g.addColorStop(o, s)); return g; };
  // the faces, on a sheet of their own: a gradient, a light along every upper edge and a shade along every lower one
  const edge = (dx, dy, color) => {
    const [e, c] = make();
    c.fillStyle = color; c.fill(path);
    c.globalCompositeOperation = 'destination-out'; c.translate(dx, dy); c.fillStyle = '#000'; c.fill(path);
    return e;
  };
  const [face, f] = make();
  f.fillStyle = grad(f, [[0, '#ecd0ff'], [0.3, '#b673f6'], [0.62, '#7b35d6'], [1, '#43189a']]); f.fill(path);
  f.setTransform(1, 0, 0, 1, 0, 0);
  f.globalCompositeOperation = 'source-atop';
  f.globalAlpha = 0.6; f.drawImage(edge(-2.2, -3.4, '#2c0c6c'), 0, 0);
  f.globalAlpha = 0.75; f.drawImage(edge(1.6, 2.8, '#ffffff'), 0, 0);
  // the whole: a shadow under it, a dark edge, the gold, a thin dark line, the faces
  const [out, c] = make();
  const ring = (w, style, dy = 0) => { c.save(); c.translate(0, dy); c.lineWidth = w; c.strokeStyle = style; c.stroke(path); c.restore(); };
  ring(20, 'rgba(12,6,30,0.35)', 6); ring(18, '#1b0b3a', 2);
  ring(12.5, grad(c, [[0, '#fff3bf'], [0.35, '#ffcf55'], [0.7, '#f79a1e'], [1, '#b85a0c']]));
  ring(3.2, '#35106e');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.drawImage(face, 0, 0);
  cache.set(key, out);
  return out;
}
