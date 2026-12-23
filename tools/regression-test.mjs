#!/usr/bin/env node
// Things that were once broken, held to: each check here is a bug that a player could meet, found in the review of December 2026 and fixed. Headless, no browser, no server.
//   node tools/regression-test.mjs          (its partner in the browser: tools/regression-browser-test.mjs)
import { frameLayout } from '../src/engine/gfx.js';
import { drifts } from '../src/engine/textures/hd/ground.js';
import { phaseOf } from '../src/game/models/phase.js';
import { makeMaterial } from '../src/engine/materials.js';
import { MODELS } from '../src/game/models/index.js';
import { aimBearing, AIM } from '../src/game/aim.js';
import { Storm, STORM } from '../src/game/objectives/storm.js';
import { objectiveGems } from '../src/game/objectives/problems.js';
import { ENEMY_DROPS } from '../src/game/economy.js';
import { REALMS } from '../src/game/realms.js';
import { buildHeadless } from './headless-world.mjs';

let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', name, detail); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;

// ---- the frame: never stretched, whatever the window
{
  const bad = [];
  for (const height of [240, 360, 480, 720]) for (const display of ['wide', '4:3']) for (const scaling of ['auto', 'integer', 'fill']) for (const [w, h] of [[3840, 1080], [5120, 1440], [3440, 1440], [2560, 1080], [1920, 1080], [844, 390], [1000, 200], [390, 844], [1366, 768]]) {
    const L = frameLayout(w, h, { height, display, scaling }), sx = L.rect[2] / L.W, sy = L.rect[3] / height;
    if (Math.abs(sx / sy - 1) > 0.012 || L.rect[0] < 0 || L.rect[0] + L.rect[2] > w) bad.push(`${w}x${h} ${display} ${scaling} ${height}: ${sx.toFixed(3)} by ${sy.toFixed(3)}`);
  }
  check('the picture has square pixels and lies inside the window at every size (an ultrawide one gets black sides)', bad.length === 0, bad.slice(0, 3).join(' | '));
}

// ---- the drifts of snow, ash and ice meet themselves at the tile's edge, however many ripples they have
{
  const bad = [];
  for (const ripples of [5, 7, 9, 10, 22]) {
    // (the ripples made strong, and the bend of the picture across each column: at a joint that does not meet it is the sharpest of all)
    const n = 128, cv = drifts(n, { seed: 12, R: ['#404040', '#c0c0c0'], ripples, rippleAmount: 5, glints: 0 }), at = (x, y) => cv.px[(y * n + ((x + n) % n)) * 3];
    const bend = (x) => { let s = 0; for (let y = 0; y < n; y++) s += Math.abs(at(x, y) * 2 - at(x - 1, y) - at(x + 1, y)); return s / n; };
    const inner = Math.max(...Array.from({ length: n - 4 }, (_, i) => bend(i + 2))), seam = Math.max(bend(0), bend(n - 1));
    if (seam > inner * 1.1) bad.push(`${ripples} ripples: ${(seam / inner).toFixed(2)} times the sharpest column inside`);
  }
  check('drifts: no seam at the joint of two tiles, whatever the number of ripples', bad.length === 0, bad.join(' | '));
}

// ---- a turn is added up: a change of speed does not throw it round, however old the model is
{
  const st = {}; let a = phaseOf(st, 'p', 600, 5), worst = 0;
  for (let i = 1; i <= 60; i++) { const b = phaseOf(st, 'p', 600 + i / 60, i < 30 ? 5 : 25); worst = Math.max(worst, b - a); a = b; }
  check('phaseOf: ten minutes in, a change of speed from 5 to 25 rad/s turns it by no more than 25/60 in a step', worst <= 25 / 60 + 1e-9, `(${worst.toFixed(3)})`);
  const j = {}; phaseOf(j, 'p', 5, 3); const b0 = phaseOf(j, 'p', 5, 3);
  check('phaseOf: a clock that jumps (another world) is not followed', phaseOf(j, 'p', 900, 3) - b0 <= 0.3 + 1e-9 && near(phaseOf(j, 'p', 2, 3), phaseOf(j, 'p', 2, 3)));

  // the models themselves: at rest for a while, then at a run, with a clock ten minutes old; between two steps no part may turn by more than its speed allows (it used to be whole turns)
  const assets = { mat: (name, o = {}) => makeMaterial({ ...o }), tex: {} };
  const bad = [], seen = [];
  for (const name of ['shiverling', 'shellback', 'slagbrute', 'urchin', 'galespirit', 'drifter', 'bloomsprite']) {
    let m;
    try { m = MODELS[name].create(assets, { seed: 3 }); } catch (e) { bad.push(`${name}: ${e.message}`); continue; }
    seen.push(name);
    const parts = []; m.root.traverse((o) => parts.push(o));
    let was = null, most = 0;
    for (let i = 0; i < 150; i++) {
      m.update(1 / 60, { t: 600 + i / 60, speed: i < 60 ? 0 : 6 });
      const now = parts.map((o) => [o.rotation.x, o.rotation.y, o.rotation.z]);
      if (was && i > 50) now.forEach((r, k) => r.forEach((v, c) => { const d = Math.abs(v - was[k][c]) % (Math.PI * 2); most = Math.max(most, Math.min(d, Math.PI * 2 - d)); }));
      was = now;
    }
    if (most > 0.9) bad.push(`${name}: a part turns ${most.toFixed(2)} rad in one step`);
  }
  check('the foes\' legs and rings do not lurch when they break into a run', bad.length === 0 && seen.length === 7, bad.join(' | '));
}

// ---- the aim assist looks at what the flame can reach
{
  const at = (y) => aimBearing(0, 0, 0, [{ x: 0.8, y, z: 3, r: 0.6 }], undefined, 0);
  check('the aim assist turns to a brazier at his feet or a little above, not to one on the terrace overhead', at(0) !== null && at(2) !== null && at(AIM.height + 1) === null && at(-AIM.height - 1) === null && aimBearing(0, 0, 0, [{ x: 0.8, z: 3, r: 0.6 }]) !== null);
}

// ---- the storm's refuge is a checkpoint once he stands on it
{
  const calls = [];
  const spec = REALMS.skyweaver && buildHeadless('skyweaver').gp.objective;
  const p = { x: 0, y: 40, z: 0, dead: false, grounded: false, inWater: false, invulnerable: false, setCheckpoint: () => calls.push('cp') };
  const any = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : any), apply: () => any, construct: () => any });
  const game = new Proxy({ player: p, on() {}, after() {}, t: 0 }, { get: (t, k) => (k in t ? t[k] : any), set: (t, k, v) => { t[k] = v; return true; } });
  const s = new Storm(game, spec);
  s.started = true; s.active = true;
  const ri = s.refuges[0], q = s.route[ri];
  [p.x, p.z] = q; s.P = s.cum[ri];
  const run = () => { try { for (let i = 0; i < 5; i++) s.update(1 / 60, game); } catch (e) { return e.message; } return ''; };
  let err = run(); const inAir = s.last;
  p.grounded = true; err = err || run(); const standing = s.last;
  check('storm: a refuge he only flies over is not his checkpoint, one he stands on is', !err && inAir === -1 && standing === ri, `(in the air ${inAir}, standing ${standing}${err ? `, ${err}` : ''})`);
  s.P = Math.max(0, s.cum[ri] - STORM.refugeR - 1); s._forget();
  check('storm: set back before a refuge, he can take it again', s.last < ri, `(${s.last})`);
}

// ---- what a realm says it holds is what there is to collect
for (const id of Object.keys(REALMS).filter((k) => REALMS[k].kind === 'realm')) {
  const { gp } = buildHeadless(id), add = (a) => a.reduce((n, v) => n + v, 0);
  const all = add(gp.gems.map((g) => g.value)) + add(gp.enemies.map((e) => add(ENEMY_DROPS[e.variant] || ENEMY_DROPS.basic))) + add([...gp.vases, ...gp.chests, ...gp.walls].map((o) => add(o.gems))) + add((gp.trials || []).map((t) => add(t.gems || []))) + add(objectiveGems(gp.objective));
  check(`${id}: the total of gems the game shows is what a player can collect, the task's own included`, all === gp.gemsTotal, `(${gp.gemsTotal} shown, ${all} there)`);
}

console.log(failed ? `\n${failed} FAILED` : '\nall regression checks passed');
process.exitCode = failed ? 1 : 0;
