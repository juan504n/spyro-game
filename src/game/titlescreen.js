// The first minutes of the game, drawn in code (nothing here is taken from any game): the dusk shown while the first world is built, and the title screen with the timing of its opening.
//
// The title opens as the PlayStation games of the genre do: a hero comes into the scene and lands, and the logo drops in. The logo (logo.js) is the one loud thing on it; everything else is the UI kit's
// (engine/uikit.js), as in the HUD and the menus: the gold name of the realm over its thin rule, and pills of glass for the keys. All of it is drawn on the UI layer, in dp (720 high, `W` wide).
import { T, clamp01, txt, rule, bloom, prompt, promptWidth, gemIcon, flameIcon, measure, loadLine } from '../engine/uikit.js';
import { LOGO, O_GLASS, logoPicture } from './logo.js';

const ease = (t) => t * t * (3 - 2 * t);

/** the seconds of the opening, from the moment the world is built: Spyro glides in, lands, the logo drops, its lantern lights, the keys come up */
export const OPEN = {
  fly: 6.6,           // touches the ground
  logoAt: 4.8,        // the logo starts to drop in
  logoDur: 1.1,
  subAt: 5.8,         // the name of the realm, under it
  flameAt: 6.7,       // the lantern in the logo is lit (as he lands)
  cheerAt: 7.4,       // he cheers once he has landed
  cheerDur: 1.3,
  pressAt: 8.8,       // the keys that start the game
};

// ---------------------------------------------------------------------------------------------------------------------------------------------
// The title
// ---------------------------------------------------------------------------------------------------------------------------------------------

/**
 * Where everything on the title stands, in dp. o: { W (the picture's width), s (uiScale), clear (dp at the top that belong to something else: the touch MENU button), keys: [[key, label], [key, label]] (what
 * starts the game, and what opens the menu: none on a touch screen, which has a button for it) }.
 */
export function titleLayout(c, o) {
  const { W, s } = o, y = Math.max(26, o.clear || 0);
  const w = Math.min(W * 0.6, 640, (o.clear || 0) > 60 ? 520 : 1e9), k = w / LOGO.w, h = LOGO.h * k;
  const sub = { size: Math.round(w * 0.066), y: y + h + w * 0.05 };
  const ph = 46 * s, gap = 14 * s, py = 720 - 30 - ph;
  const ws = o.keys.map(([key, label]) => promptWidth(c, key, label, s));
  let x = (W - ws.reduce((n, v) => n + v, 0) - gap * (ws.length - 1)) / 2;
  const prompts = ws.map((pw) => { const r = { x, y: py, w: pw, h: ph }; x += pw + gap; return r; });
  return { logo: { x: (W - w) / 2, y, w, h, k }, sub, bottom: sub.y + 20, prompts, saved: { y: py + ph / 2 + 6 * s, x0: 36, x1: W - 36, fits: prompts[0].x - 36 > 118 * s } };          // (fits: is there room beside the prompts for a line that can be read? Not in a very small desktop window)
}

/** the logo at time `t` of the opening: it drops in, goes a little past its place and settles; then the flame in its O is lit, and it burns for as long as the title is up (`clock`) */
export function drawLogo(c, L, t, clock, pxPerDp) {
  const k = clamp01((t - OPEN.logoAt) / OPEN.logoDur);
  if (k <= 0) { logoPicture(L.logo.k * pxPerDp); return; }                             // (its picture is made while he is still in the sky, not in the frame it drops)
  const fall = k < 0.55 ? (k / 0.55) ** 2 : 1 - Math.sin(((k - 0.55) / 0.45) * Math.PI) * 0.12 * (1 - (k - 0.55) / 0.45);
  const { x, w, h } = L.logo, y = L.logo.y - (1 - fall) * (L.logo.y + h + 20), K = L.logo.k;
  bloom(c, x + w / 2, y + h * 0.6, w * 0.72, h * 0.95, 0.42 * k);
  // the lantern's glass, behind the letter: dark until it is lit
  const gx = x + O_GLASS.x * K, gy = y + O_GLASS.y * K, rx = O_GLASS.rx * K, ry = O_GLASS.ry * K, lit = ease(clamp01((t - OPEN.flameAt) / 0.35)), flare = clamp01(1 - (t - OPEN.flameAt) / 0.9) * lit;
  c.save();
  c.beginPath(); c.ellipse(gx, gy, rx + 3, ry + 3, 0, 0, Math.PI * 2);
  const g = c.createRadialGradient(gx, gy + ry * 0.3, 1, gx, gy, ry * 1.25);
  g.addColorStop(0, `rgb(${Math.round(30 + 200 * lit)},${Math.round(14 + 90 * lit)},${Math.round(60 - 30 * lit)})`); g.addColorStop(1, `rgb(${Math.round(20 + 70 * lit)},${Math.round(8 + 14 * lit)},${Math.round(48 - 4 * lit)})`);
  c.fillStyle = g; c.fill();
  c.restore();
  if (lit > 0) flameIcon(c, gx, gy + ry * 0.1, rx * 1.55 * lit * (1 + 0.04 * Math.sin(clock * 9) + 0.03 * Math.sin(clock * 23)), true, 0.5 + 0.5 * Math.sin(clock * 5));
  c.drawImage(logoPicture(K * pxPerDp), x, y, w, h);
  if (lit > 0) {                                                                       // (its light falls on the letter round it, and flares as it is lit)
    c.save(); c.globalCompositeOperation = 'lighter';
    const r = ry * (2.1 + 2.6 * flare), a = 0.26 * lit + 0.5 * flare + 0.04 * Math.sin(clock * 9), q = c.createRadialGradient(gx, gy, 2, gx, gy, r);
    q.addColorStop(0, `rgba(255,176,70,${Math.max(0, a)})`); q.addColorStop(1, 'rgba(255,120,30,0)');
    c.fillStyle = q; c.fillRect(gx - r, gy - r, r * 2, r * 2);
    c.restore();
  }
}

/**
 * The title at time `t` of its opening. o: titleLayout's, and { clock, pxPerDp, hot (the prompt the mouse is over: 0, 1), realms, realmsTotal, gems (what has been saved) }. `alpha`: the whole of it (it makes way for
 * the menu). Returns the layout, so that the caller can tell what a click lands on.
 */
export function drawTitle(c, o, t, alpha = 1) {
  const L = titleLayout(c, o), W = o.W, s = o.s, cx = W / 2;
  if (alpha <= 0.01) return L;
  c.save();
  c.globalAlpha = alpha;
  c.translate(0, (alpha - 1) * 26);
  drawLogo(c, L, t, o.clock, o.pxPerDp);
  const k2 = ease(clamp01((t - OPEN.subAt) / 0.5));
  if (k2 > 0) {
    c.save(); c.globalAlpha *= k2;
    const y = L.sub.y - (1 - k2) * 12, track = L.sub.size * 0.3;
    bloom(c, cx, y - L.sub.size * 0.3, L.logo.w * 0.62, L.sub.size * 2.1, 0.8);
    txt(c, o.name, cx + track / 2, y, { size: L.sub.size, weight: 800, align: 'center', track, color: T.gold0, max: W - 60 });
    rule(c, cx, y + 13, L.logo.w * 0.6 * k2, 3);
    c.restore();
  }
  const k3 = ease(clamp01((t - OPEN.pressAt) / 0.4));
  if (k3 > 0) {
    c.save(); c.globalAlpha *= k3; c.translate(0, (1 - k3) * 12);
    o.keys.forEach(([key, label], i) => prompt(c, L.prompts[i].x, L.prompts[i].y, key, label, { s, main: i === 0, hot: o.hot === i, pulse: 0.5 + 0.5 * Math.sin(o.clock * 4) }));
    if (o.saved && L.saved.fits) {
      // what has been saved, in the two corners: the realms restored and the gems
      // (drawn a little smaller where the prompts leave them less room than they want: a phone held upright, a wide typeface)
      const a = `${o.realms} / ${o.realmsTotal} REALMS`, b = `${o.gems} GEMS`, { y: y0, x0, x1 } = L.saved, need = Math.max(measure(c, a, 16, 700, 1) + 28, measure(c, b, 16, 700, 1) + 26);
      const f = Math.min(s, (L.prompts[0].x - x0 - 14 * s) / need), size = 16 * f, wa = measure(c, a, size, 700, 1) + 28 * f, wb = measure(c, b, size, 700, 1) + 26 * f, y = y0 - 6 * (s - f), mid = y - 6 * f;
      bloom(c, x0 + wa / 2, mid, wa * 0.8, 36 * f, 0.6); bloom(c, x1 - wb / 2, mid, wb * 0.8, 36 * f, 0.6);
      flameIcon(c, x0 + 9 * f, mid, 15 * f, o.realms > 0); txt(c, a, x0 + 28 * f, y, { size, weight: 700, track: 1 });
      gemIcon(c, x1 - wb + 9 * f, mid, 20 * f); txt(c, b, x1 - wb + 26 * f, y, { size, weight: 700, track: 1 });
    }
    c.restore();
  }
  c.restore();
  return L;
}

// ---------------------------------------------------------------------------------------------------------------------------------------------
// The dusk: what is shown while the first world is built (and whenever a world is built and the loading screen between worlds could not be made)
// ---------------------------------------------------------------------------------------------------------------------------------------------

const SKY = [[0, '#17103c'], [0.22, '#33196a'], [0.45, '#6c2a8a'], [0.64, '#b2408e'], [0.8, '#ea6a88'], [0.92, '#ff9f7a'], [1, '#ffd694']];
const HORIZON = 446;
/** a ridge: a few sines of different periods, with a sharper top; x in dp from the middle of the picture, so that a wider picture shows more of the same mountains */
const ridge = (r, x) => { const q = x / 3 + 160, a = Math.sin(q * 0.021 + r.seed) * 0.5 + Math.sin(q * 0.047 + r.seed * 2.3) * 0.28 + Math.sin(q * 0.11 + r.seed * 0.7) * 0.12 + Math.sin(q * 0.31 + r.seed * 3) * 0.035; return r.base - r.amp * (a * 0.6 + 0.4 + (1 - Math.abs(Math.sin(q * 0.034 + r.seed * 1.1))) * 0.35); };
const RIDGES = [
  { base: HORIZON - 6, amp: 138, seed: 0.4, top: '#a94f9c', bottom: '#6e2a7c' },
  { base: HORIZON + 42, amp: 120, seed: 2.1, top: '#6d2c88', bottom: '#3a1a5c' },
  { base: HORIZON + 118, amp: 96, seed: 4.7, top: '#33195a', bottom: '#130a2a' },
];

let back = null;
/** the sky, the sun and the mountains as a picture, made once for a size (the stars and the lanterns are drawn over it) */
function duskBackdrop(W, k) {
  const w = Math.round(W * k), h = Math.round(720 * k);
  if (back && back.width === w && back.height === h) return back;
  back = document.createElement('canvas'); back.width = w; back.height = h;
  const c = back.getContext('2d'); c.scale(k, k);
  let g = c.createLinearGradient(0, 0, 0, HORIZON); for (const [o, s] of SKY) g.addColorStop(o, s);
  c.fillStyle = g; c.fillRect(0, 0, W, 720);
  const sx = W / 2 + 172, sy = HORIZON - 26;
  g = c.createRadialGradient(sx, sy, 10, sx, sy, 330); g.addColorStop(0, 'rgba(255,240,180,0.85)'); g.addColorStop(0.18, 'rgba(255,200,130,0.4)'); g.addColorStop(1, 'rgba(255,160,120,0)');
  c.fillStyle = g; c.fillRect(0, 0, W, 720);
  c.beginPath(); c.arc(sx, sy, 44, 0, Math.PI * 2); c.fillStyle = '#fff3c4'; c.fill();
  for (const r of RIDGES) {
    c.beginPath(); c.moveTo(0, 720);
    for (let x = 0; x <= W + 3; x += 3) c.lineTo(x, ridge(r, x - W / 2));
    c.lineTo(W, 720); c.closePath();
    g = c.createLinearGradient(0, r.base - r.amp, 0, r.base + 150); g.addColorStop(0, r.top); g.addColorStop(1, r.bottom);
    c.fillStyle = g; c.fill();
  }
  return back;
}

/** where the five lanterns stand: on the nearest ridge, their feet on it, x and y in dp */
export function lanternSpots(W) { return [-2, -1, 0, 1, 2].map((i) => { const dx = i * Math.min(170, W * 0.15); return { x: W / 2 + dx, y: ridge(RIDGES[2], dx) + 34 }; }); }

/** how brightly the i-th of the five lanterns burns when `frac` of the work is done (0..1) */
export const lanternLit = (frac, i) => clamp01(frac * 5 - i);

/**
 * The dusk over jagged mountains, with five beacon lanterns that light one by one as the work goes on (`frac` 0..1), and what is being made in small words under them. `t` is the clock; o: { W, s, pxPerDp, label,
 * alpha (it clears away as the title opens) }.
 */
export function drawDusk(c, frac, t, o) {
  const { W, s } = o, alpha = o.alpha ?? 1;
  if (alpha <= 0) return;
  c.save();
  c.globalAlpha = alpha;
  c.drawImage(duskBackdrop(W, o.pxPerDp), 0, 0, W, 720);
  // the stars come out in the upper sky
  let q = 12345;
  const rnd = () => { q = (Math.imul(q, 1664525) + 1013904223) >>> 0; return q / 4294967296; };
  for (let i = 0; i < 70; i++) {
    const x = rnd() * W, y = rnd() ** 1.4 * HORIZON * 0.6, r = 0.7 + rnd() * 1.1, ph = rnd() * 6.28;
    c.globalAlpha = alpha * (0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * 1.6 + ph))) * (1 - y / (HORIZON * 0.7));
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = '#f4eeff'; c.fill();
  }
  c.globalAlpha = alpha;
  lanternSpots(W).forEach((p, i) => {
    const k = ease(lanternLit(frac, i)), hy = p.y - 74;                                  // (the middle of the lamp)
    if (k > 0) {                                                                       // its light: a halo, and a pool on the ground
      c.save();
      const r = 105 + 5 * Math.sin(t * 5 + i * 2), g = c.createRadialGradient(p.x, hy, 4, p.x, hy, r);
      g.addColorStop(0, `rgba(255,190,90,${0.6 * k})`); g.addColorStop(0.4, `rgba(255,150,80,${0.2 * k})`); g.addColorStop(1, 'rgba(255,130,80,0)');
      c.fillStyle = g; c.fillRect(p.x - r, hy - r, r * 2, r * 2);
      c.translate(p.x, p.y + 6); c.scale(1, 0.2);
      const f = c.createRadialGradient(0, 0, 2, 0, 0, 92); f.addColorStop(0, `rgba(255,170,80,${0.42 * k})`); f.addColorStop(1, 'rgba(255,120,60,0)');
      c.fillStyle = f; c.fillRect(-92, -92, 184, 184);
      c.restore();
    }
    // the post, the roof, the glass and its frame
    c.fillStyle = '#0d0720'; c.strokeStyle = '#0d0720'; c.lineJoin = 'round';
    c.fillRect(p.x - 3, p.y - 54, 6, 62); c.beginPath(); c.moveTo(p.x - 13, p.y + 9); c.lineTo(p.x - 4, p.y - 2); c.lineTo(p.x + 4, p.y - 2); c.lineTo(p.x + 13, p.y + 9); c.closePath(); c.fill();
    c.beginPath(); c.moveTo(p.x - 13, hy - 19); c.lineTo(p.x + 13, hy - 19); c.lineTo(p.x + 10, hy + 19); c.lineTo(p.x - 10, hy + 19); c.closePath();
    const g = c.createLinearGradient(0, hy - 20, 0, hy + 20);
    g.addColorStop(0, k > 0 ? `rgba(255,190,90,${0.25 + 0.6 * k})` : 'rgba(92,66,150,0.55)'); g.addColorStop(1, k > 0 ? `rgba(230,96,40,${0.35 + 0.6 * k})` : 'rgba(48,30,92,0.8)');
    c.fillStyle = g; c.fill(); c.lineWidth = 4; c.stroke();
    if (k > 0) flameIcon(c, p.x, hy + 3, 21 * k * (1 + 0.05 * Math.sin(t * 9 + i * 3)), true, 0);
    c.fillStyle = '#0d0720';
    c.beginPath(); c.moveTo(p.x - 20, hy - 18); c.lineTo(p.x, hy - 38); c.lineTo(p.x + 20, hy - 18); c.closePath(); c.fill();
    c.beginPath(); c.arc(p.x, hy - 40, 4, 0, Math.PI * 2); c.fill(); c.fillRect(p.x - 15, hy + 17, 30, 5);
  });
  if (o.label) { const w = Math.min(W - 80, 340 * s); loadLine(c, (W - w) / 2, 720 - 34 - 32 * s, w, o.label, frac, s); }
  c.restore();
}
