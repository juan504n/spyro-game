#!/usr/bin/env node
// The opening of the title screen (round thirty-four): Spyro glides in and lands, the camera follows, the logo and the dusk picture are drawn. All on the data of the real Vale, built headlessly (no GPU):
//   node tools/opening-test.mjs
import { buildHeadless } from './headless-world.mjs';
import { makeOpening, splineAt } from '../src/game/cinematics.js';
import { drawTitle, drawDusk, titleLayout, lanternSpots, lanternLit, OPEN } from '../src/game/titlescreen.js';
import { strokeOutline, LOGO, O_GLASS } from '../src/game/logo.js';
import { uiScale } from '../src/engine/uikit.js';

let failed = 0;
const check = (name, ok, detail) => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', name, detail === undefined ? '' : detail); };
const { grid, kit } = buildHeadless();
const game = { grid };
const op = makeOpening(game);
const fake = () => { const calls = []; return { calls, model: { update: (dt, pose) => calls.push({ dt, pose }) } }; };
const at = (t) => { const pl = fake(); op.flight(pl, t, 1 / 60); return { pl, pose: pl.calls[0].pose, cam: op.shot(t) }; };
const STEP = 1 / 30, END = OPEN.pressAt + 4;

// ---- the flight ------------------------------------------------------------------------------------------------------------------------------
{
  let minClear = Infinity, maxSpeed = 0, prev = null, glideTo = 0, landedAt = -1, yawJump = 0, prevYaw = null;
  for (let t = 0; t <= END; t += STEP) {
    const { pl, pose } = at(t);
    minClear = Math.min(minClear, pl.y - grid.heightAt(pl.x, pl.z));
    if (prev) maxSpeed = Math.max(maxSpeed, Math.hypot(pl.x - prev.x, pl.y - prev.y, pl.z - prev.z) / STEP);
    if (prevYaw !== null) yawJump = Math.max(yawJump, Math.abs(Math.atan2(Math.sin(pl.yaw - prevYaw), Math.cos(pl.yaw - prevYaw))));
    if (pose.glide && !pose.grounded) glideTo = t;
    if (pose.grounded && landedAt < 0) landedAt = t;
    prev = { x: pl.x, y: pl.y, z: pl.z }; prevYaw = pl.yaw;
  }
  check('the hero is never under the ground, nor inside it, on the whole flight', minClear > 0, `(lowest ${minClear.toFixed(2)} m above the terrain)`);
  check('he glides until he lands (the glide pose, in the air), and lands at OPEN.fly', Math.abs(landedAt - OPEN.fly) < 0.1 && glideTo < OPEN.fly + 0.01 && glideTo > OPEN.fly - 0.2, `(glides to ${glideTo.toFixed(2)} s, lands at ${landedAt.toFixed(2)} s)`);
  check('his speed is a glider\'s: no jump through the sky (under 40 m/s at every step of 1/30 s)', maxSpeed < 40, `(fastest ${maxSpeed.toFixed(1)} m/s)`);
  check('he turns smoothly (no heading changes by more than 0.12 rad in a step)', yawJump < 0.12, `(${yawJump.toFixed(3)} rad)`);
  const end = at(END);
  check('he ends on the ground at the landing place, facing the camera (south), standing still', Math.abs(end.pl.y - op.land[1]) < 0.01 && Math.abs(end.pl.yaw) < 1e-6 && end.pose.grounded && (end.pose.speed || 0) === 0, `(yaw ${end.pl.yaw.toFixed(3)}, y ${end.pl.y.toFixed(2)})`);
  const cheers = [];
  for (let t = OPEN.fly; t <= END; t += STEP) cheers.push(at(t).pose.cheer || 0);
  check('he cheers once after landing, in the window the logo leaves free, and stops', Math.max(...cheers) > 0.99 && cheers[0] === 0 && cheers[cheers.length - 1] === 0, `(peak ${Math.max(...cheers).toFixed(2)})`);
  const start = at(0).pl;
  check('he starts far away and high (a dot in the sky: over 90 m from where he lands, over 40 m up)', Math.hypot(start.x - op.land[0], start.z - op.land[2]) > 90 && start.y - grid.heightAt(start.x, start.z) > 40, `(${Math.hypot(start.x - op.land[0], start.z - op.land[2]).toFixed(0)} m away)`);
  // the model is told the step's dt (it keeps its own clock) and the pose is a function of the clock only: jumping to a moment gives what playing through would
  const a = at(7.31).pose, b = at(7.31).pose;
  check('the opening is a pure function of its clock (the skip and the screenshots jump to a moment)', JSON.stringify(a) === JSON.stringify(b));
  check('the model is called with the step\'s own dt', (() => { const pl = fake(); op.flight(pl, 2, 0.0125); return pl.calls[0].dt === 0.0125; })());
}

// ---- the camera ------------------------------------------------------------------------------------------------------------------------------
{
  // it must not be inside a tree, a lamp or a house: every solid with a radius near the camera's ground track is cleared by more than its radius, and it is over the ground
  const solids = kit.colliders.filter((c) => (c.r || 0) > 0.15);
  let worst = Infinity, worstAt = '', under = Infinity, maxFov = 0, minFov = 1e9, jump = 0, prev = null;
  for (let t = 0; t <= END; t += STEP) {
    const { cam } = at(t);
    const [x, y, z] = cam.pos, gy = grid.heightAt(x, z);
    under = Math.min(under, y - gy);
    for (const c of solids) { const d = Math.hypot(c.x - x, c.z - z) - c.r; if (y - gy < 9 && d < worst) { worst = d; worstAt = `${c.tag || c.kind || '?'}@${c.x.toFixed(0)},${c.z.toFixed(0)}`; } }
    maxFov = Math.max(maxFov, cam.fov); minFov = Math.min(minFov, cam.fov);
    if (prev) jump = Math.max(jump, Math.hypot(x - prev[0], y - prev[1], z - prev[2]) / STEP);
    prev = cam.pos;
  }
  check('the camera is never inside a solid (the nearest is more than 0.5 m from its surface)', worst > 0.5, `(${worst.toFixed(2)} m from ${worstAt})`);
  check('... and is always over the ground by more than 1.5 m', under > 1.5, `(${under.toFixed(2)} m)`);
  check('... and moves smoothly (under 12 m/s)', jump < 12, `(${jump.toFixed(1)} m/s)`);
  check('... with a sensible lens (between 30 and 70 degrees)', minFov >= 30 && maxFov <= 70, `(${minFov.toFixed(0)}..${maxFov.toFixed(0)})`);
  const end = at(END).cam, L = op.land;
  const d = Math.hypot(end.pos[0] - L[0], end.pos[2] - L[2]), dy = end.look[1] - L[1];
  check('it ends close and low, looking at the hero from the south (7-9 m away, looking at his chest or head)', d > 6.5 && d < 9.5 && end.pos[2] > L[2] && dy > 1 && dy < 3, `(${d.toFixed(1)} m, looks ${dy.toFixed(1)} m above the ground)`);
  // he is in the frame: the angle between the camera's look and the direction to the hero is small, all along the flight (the shot tracks him)
  let worstAng = 0;
  for (let t = 0.5; t <= END; t += 0.25) {
    const { pl, cam } = at(t);
    const f = [cam.look[0] - cam.pos[0], cam.look[1] - cam.pos[1], cam.look[2] - cam.pos[2]], v = [pl.x - cam.pos[0], pl.y + 0.8 - cam.pos[1], pl.z - cam.pos[2]];
    const ang = Math.acos(Math.max(-1, Math.min(1, (f[0] * v[0] + f[1] * v[1] + f[2] * v[2]) / (Math.hypot(...f) * Math.hypot(...v)))));
    worstAng = Math.max(worstAng, ang);
  }
  check('he is in the camera\'s frame the whole time (within 12 degrees of where it looks)', worstAng < 0.21, `(${(worstAng * 57.3).toFixed(1)} degrees at worst)`);
}

// ---- the pictures ----------------------------------------------------------------------------------------------------------------------------
{
  // (no canvas in Node: a context that writes down what is drawn on it and how opaque it was; what it looks like is tools/title-test.mjs's, in the browser)
  const stub = () => {
    const log = []; let stack = [], st = { globalAlpha: 1, font: '10px x' };
    const grad = { addColorStop() {} };
    const c = new Proxy({}, {
      get: (_, k) => {
        if (k === 'save') return () => { stack.push({ ...st }); };
        if (k === 'restore') return () => { st = stack.pop() || st; };
        if (k === 'measureText') return (t) => ({ width: t.length * parseFloat(st.font.match(/([\d.]+)px/)[1]) * 0.66 });
        if (/^create(Linear|Radial)Gradient$/.test(k)) return () => grad;
        if (k in st) return st[k];
        return (...args) => { log.push({ op: k, args, a: st.globalAlpha }); };
      },
      set: (_, k, v) => { st[k] = v; return true; },
      has: () => true,
    });
    return { c, log, depth: () => stack.length };
  };
  globalThis.document ??= { createElement: () => { const e = { width: 1, height: 1 }; e.getContext = () => stub().c; return e; } };
  globalThis.Path2D ??= class { moveTo() {} lineTo() {} closePath() {} };
  const keys = [['ENTER', 'PLAY'], ['ESC', 'MENU']], opts = (o = {}) => ({ W: 960, s: 1, clear: 0, keys, pxPerDp: 1, clock: 0, hot: -1, name: 'GLOAMING VALE', saved: true, realms: 2, realmsTotal: 5, gems: 3500, ...o });
  const frame = (t, o, alpha) => { const s = stub(); drawTitle(s.c, opts(o), t, alpha); return { logo: s.log.some((q) => q.op === 'drawImage'), words: s.log.filter((q) => q.op === 'fillText' && q.a > 0.05).map((q) => q.args[0]), depth: s.depth() }; };
  check('the letters are drawn from finite numbers, each stroke at least a dp wide', [[[0, 0], [1, 40], [2, 60], [3, 100]], [[80, 0], [40, 0], [0, 40], [0, 80]]].every((p) => { const { left, right } = strokeOutline({ p, w: [2, 28, 2] }); return left.every(([x, y], i) => Number.isFinite(x + y) && Math.hypot(x - right[i][0], y - right[i][1]) > 0.9); }));
  check('the lantern\'s glass lies in the O, the last letter, inside the logo', O_GLASS.x > LOGO.w * 0.78 && O_GLASS.x + O_GLASS.rx < LOGO.w && O_GLASS.y + O_GLASS.ry < LOGO.h && O_GLASS.rx > 15);
  check('the logo is not there before it drops, is there once it does, and the realm\'s name comes after it', !frame(OPEN.logoAt - 0.1).logo && frame(OPEN.logoAt + 0.2).logo && !frame(OPEN.subAt - 0.05).words.includes('GLOAMING VALE') && frame(OPEN.subAt + 0.6).words.includes('GLOAMING VALE'));
  check('the keys (PLAY, MENU) and what has been saved come up at OPEN.pressAt, not before', !frame(OPEN.pressAt - 0.1).words.some((w) => /PLAY|MENU|REALMS/.test(w)) && ['PLAY', 'MENU', '2 / 5 REALMS', '3500 GEMS'].every((w) => frame(OPEN.pressAt + 0.5).words.includes(w)));
  check('... and a first visit has no line about what has been saved', !frame(OPEN.pressAt + 0.5, { saved: false }).words.some((w) => /REALMS|GEMS/.test(w)));
  check('the title is gone when it has made way for the menu, and leaves the context as it found it', !frame(12, {}, 0).logo && frame(12, {}, 0).words.length === 0 && frame(12).depth === 0);
  // every window: 4:3 to very wide, a desktop's size to a phone's, with and without the MENU button over the top
  const bad = [];
  for (const W of [960, 1152, 1280, 1560, 1728]) for (const unit of [4.5, 3, 1.6, 1.22]) for (const clear of [0, 100]) for (const touch of [false, true]) {
    const s = uiScale(unit), c = stub().c, L = titleLayout(c, opts({ W, s, clear, keys: touch ? [[null, 'TAP TO PLAY']] : keys })), first = L.prompts[0], last = L.prompts[L.prompts.length - 1];
    const ok = L.logo.x >= 0 && L.logo.x + L.logo.w <= W && L.logo.y >= clear && L.bottom < 400 && first.y > L.bottom + 150 && first.y + first.h <= 710 && first.x > 24 && (L.saved.fits || (!touch && unit < 1.6)) && last.x + last.w < W;
    if (!ok) bad.push({ W, unit, clear, touch });
  }
  check('in every window the logo lies in the upper half and under the MENU button, the prompts at the foot, and Spyro has the room between them', bad.length === 0, JSON.stringify(bad.slice(0, 3)));
  const spots = lanternSpots(960);
  check('five lanterns stand in the picture, on the ridge, clear of the words at the foot', spots.length === 5 && spots.every((p) => p.x > 60 && p.x < 900 && p.y > 440 && p.y < 640), spots.map((p) => `${p.x.toFixed(0)},${p.y.toFixed(0)}`).join(' '));
  const lit = (f) => [0, 1, 2, 3, 4].reduce((n, i) => n + lanternLit(f, i), 0);
  check('they light one after another as the work goes on: none at first, all at the end', lit(0) === 0 && Math.abs(lit(0.5) - 2.5) < 1e-9 && lit(1) === 5 && lanternLit(0.3, 0) === 1 && lanternLit(0.3, 2) === 0);
  const dusk = stub(); drawDusk(dusk.c, 0.42, 1, { W: 960, s: 1, pxPerDp: 1, label: 'PAINTING THE GLOAMING' });
  check('the dusk says what is being made and how much of it is done', dusk.log.some((q) => q.args[0] === 'PAINTING THE GLOAMING') && dusk.log.some((q) => q.args[0] === '42%') && dusk.depth() === 0);
  const spl = splineAt([[0, 0, 0], [1, 1, 1], [2, 0, 2]], 1);
  check('splineAt ends on its last point', Math.abs(spl[0] - 2) < 1e-9);
}

console.log(failed ? `\n${failed} FAILED` : '\nall passed');
process.exit(failed ? 1 : 0);
