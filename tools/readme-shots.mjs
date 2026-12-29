// The pictures of the README and of the pages in docs/, taken again: every frame of a place that docs/shots holds is in the list below, with its world, where the hero is, where the camera is and what the hour is, so that the
// pictures can follow the game instead of ageing beside it. They are taken in the default smooth look, through the game's own renderer, at 960x720.
//   node tools/readme-shots.mjs [name or number ...] [--out docs/shots] [--jobs 3] [--quality 86]
//   (needs the dev server on :5173; GV_URL=... for another)   e.g. `node tools/readme-shots.mjs 07 emberfall` takes the windmill and every picture with emberfall in its name
// Not here: the title (00, 51) and the before-and-after pairs (48-50), which show what the game used to look like.
//
// A shot: { file, world, hero: [x, z, yaw, y?], cam: { from, to, fov } (none: the game's own chase camera), run: seconds to play before the picture, hud: true to keep the HUD on, foes: false to send the
// foes away, set(G, h): what must have happened first (it runs in the page: G is the game, h.run(s) plays s seconds, h.hold('jump') holds a button) }. The shots of a world are taken in this order in one
// page, so a shot that changes the world for good (a goal lit, the day come) stands after those that need it as it was. One with a `sheet` instead of a file is a cell of a picture made of several.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from './lib/browser.mjs';

const N = Math.PI, E = Math.PI / 2;                                     // (yaws: the hero looks north, east)
const spring = (G) => G._restore();                                     // the realm as the hero finds it once it is saved: every goal lit, and the day
const openGate = (G) => { G.objects.openBarrierAtOnce(); G.portals.openGateAtOnce(); };

/** a foe put down in front of the hero on the village street and played until it gives its warning */
const foe = (kind, far, when, after = 0) => ({
  world: 'gloaming', hero: [0, 158, N], hud: true, run: 0,
  set: `(G, h) => {
    for (const e of G.enemies.list.slice()) G.enemies.dismiss(e);
    h.run(0.5);
    const e = G.enemies.add({ x: 0, z: ${158 - far}, variant: '${kind}' }); e.yaw = 0;
    h.until(() => (${when})(e), 25, () => { G.player.invulnT = 1; if (G.fade) G.fade.a = 0; });
    h.run(${after});
    G.hud.hintState = null;                                            // (the picture has its line; the next foe's comes in its turn)
    window.__rs.after = () => G.enemies.dismiss(e);
  }`,
});

// ---- the models on their turntable (?test=models): [model, options, poses, camera] -------------------------------------------------------------------------------------
const turn = (deg, el, d, y) => { const a = (deg * Math.PI) / 180, e = (el * Math.PI) / 180; return [Math.sin(a) * Math.cos(e) * d, y + Math.sin(e) * d, Math.cos(a) * Math.cos(e) * d, 0, y, 0]; };
const model = (sheet, name, pose, cam, opts = {}, label = '') => ({ sheet, label, model: name, pose, cam, opts });
const ANGLES = [turn(0, 8, 2.7, 0.85), turn(38, 12, 2.7, 0.85), turn(90, 6, 2.9, 0.85), turn(148, 20, 3.1, 0.85)];
const MODELS = [
  ...ANGLES.map((c) => model('10', 'spyro', 'idle', c, { still: 1 })),
  ...ANGLES.map((c) => model('11', 'spyro', 'charge', c, { still: 1 })),
  ...[['rime', 'Rimeling'], ['slinger', 'Slinger'], ['warden', 'Lidwarden'], ['pup', 'Fusepup'], ['caller', 'Smokecaller'], ['thief', 'Pilferling']]
    .map(([variant, label]) => model('42', 'snuffer', 'idle', turn(28, 10, variant === 'caller' ? 5.6 : 4.4, variant === 'caller' ? 1.5 : 1.05), { variant }, label)),
  ...[['walk', 'Ramhog: walking'], ['paw', 'pawing'], ['run', 'at a run'], ['stun', 'stunned']].map(([q, label]) => model('43', 'ramhog', q, turn(48, 14, 4.8, 0.8), {}, label)),
  ...[['travel', 'Dustmole: the mound'], ['crack', 'the ground cracking'], ['out', 'out'], ['dazed', 'dazed']].map(([q, label]) => model('43', 'dustmole', q, turn(30, 22, 4.2, 0.5), {}, label)),
  ...[['fly', 'Dusk Moth: hanging'], ['rear', 'rearing'], ['dive', 'diving'], ['perch', 'landed']].map(([q, label]) => model('43', 'duskmoth', q, turn(30, 12, 4.6, 0.7), {}, label)),
  ...[['trial_bell', 'dark', 'Bell', 5.4, 1.2], ['trial_bell', 'lit', 'lit', 5.4, 1.2], ['trial_plate', 'dark', 'Plate', 4.4, 0.2], ['trial_plate', 'lit', 'lit', 4.4, 0.2],
    ['trial_pylon', 'off', 'Pylon', 8, 2.3], ['trial_pylon', 'next', 'the next one', 8, 2.3], ['trial_pylon', 'done', 'touched', 8, 2.3], ['trial_vent', 'awake', 'Vent', 3.6, 0.4],
    ['trial_stone', 'dark', 'Ring stone', 5.6, 1.4], ['trial_stone', 'lit', 'awake', 5.6, 1.4], ['trial_mirror', 'slash', 'Mirror', 5.2, 1.3], ['trial_mirror', 'back', 'turned', 5.2, 1.3],
  ].map(([n, q, label, d, y]) => model('46', n, q, turn(24, n === 'trial_plate' ? 34 : 12, d, y), {}, label)),
  model('46', 'trial_lens', 'lit', turn(24, 12, 5, 1.2), { role: 'lamp' }, 'Lamp'), model('46', 'trial_lens', 'lit', turn(24, 12, 5, 1.2), { role: 'receiver' }, 'Receiver'),
  model('46', 'trial_puck', 'still', turn(24, 28, 2.4, 0.2), {}, 'Puck'), model('46', 'trial_goalie', 'still', turn(24, 12, 4.6, 0.9), {}, 'Goalie'),
  model('46', 'trial_goal', 'still', turn(20, 10, 8, 1.6), { hw: 2.4 }, 'Goal'), model('46', 'trial_ring', 'off', turn(28, 6, 11, 3.8), { lift: 3.8 }, 'Hoop'),
  model('46', 'trial_ring', 'next', turn(28, 6, 11, 3.8), { lift: 3.8 }, 'the next one'), model('46', 'trial_ring', 'done', turn(28, 6, 11, 3.8), { lift: 3.8 }, 'flown through'),
];

/** the pictures made of several: how many cells to a row, and the size of a cell */
const SHEETS = {
  10: { file: '10-hero', cols: 2, w: 640, h: 480 }, 11: { file: '11-ram', cols: 2, w: 640, h: 480 }, 42: { file: '42-foes-snuffers', cols: 3, w: 480, h: 400 },
  43: { file: '43-foes-hog-mole-moth', cols: 4, w: 400, h: 300 }, 44: { file: '44-foes-warnings', cols: 3, w: 560, h: 420 }, 45: { file: '45-trials', cols: 2, w: 720, h: 540 },
  46: { file: '46-trial-props', cols: 5, w: 300, h: 270 }, 47: { file: '47-rings', cols: 2, w: 720, h: 540 },
};

const SHOTS = [
  // ---- Gloaming Vale ---------------------------------------------------------------------------------------------------------------------------------------------
  { file: '01-village', world: 'gloaming', hero: [0, 158, N], hud: true },
  { file: '02-lake', world: 'gloaming', hero: [-4, 74, N], cam: { from: [8, 9, 88], to: [-5, 5, 30] } },
  { file: '03-waterfall', world: 'gloaming', hero: [72, -56, N], cam: { from: [66, 12, -40], to: [72, 16, -78] } },
  { file: '04-dawn-gate', world: 'gloaming', hero: [0, -78, N], cam: { from: [4, 6, -66], to: [0, 9, -90] } },
  { file: '05-summit-dusk', world: 'gloaming', hero: [0, -76, N], cam: { from: [6, 26, -26], to: [0, 38, -120], fov: 62 } },
  { file: '07-windmill', world: 'gloaming', hero: [104, 12, 0.6], cam: { from: [103, 32, -6], to: [112, 32, 26] } },
  { file: '08-sky-isles', world: 'gloaming', hero: [-126, 8, N, 29], cam: { from: [-133, 41, 40], to: [-112, 34, -40] } },
  // (sheet 44: what a foe shows before it hurts, on the village street; 45: the trials)
  { sheet: '44', label: 'Slinger: the ring on the floor', ...foe('slinger', 13, (e) => e.state === 'wind' || e.attack > 0.5, 0.35) },
  { sheet: '44', label: 'Ramhog: pawing, the lane it will run', ...foe('hog', 12, (e) => e.state === 'paw' && e.locked) },
  { sheet: '44', label: 'Dustmole: the ground about to burst', ...foe('mole', 12, (e) => e.state === 'crack' && e.st > 0.45) },
  { sheet: '44', label: 'Dusk Moth: rearing, where it will drop', ...foe('moth', 9, (e) => e.state === 'rear' && e.st > 0.5) },
  { sheet: '44', label: 'Fusepup: a lit fuse', ...foe('pup', 13, (e) => e.state === 'run', 0.35) },
  { sheet: '44', label: 'Smokecaller: smoke a Snuffer steps out of', ...foe('caller', 10, (e) => e.state === 'cast' && e.st > 0.4, 0.25) },
  { sheet: '45', label: 'The Bells', world: 'gloaming', hero: [-26, 79, 0], hud: true, run: 2.5 },
  { sheet: '45', label: 'The Thief', world: 'gloaming', hero: [112, 73, 0], hud: true, run: 0.9 },
  { sheet: '45', label: 'The Siege', world: 'gloaming', hero: [-16, -63, N], hud: true, cam: { from: [-11, 8, -50], to: [-17, 3.5, -69] }, run: 2.6 },
  { file: '09-beacon-lit', world: 'gloaming', hero: [2, 140, 3.3], hud: true, cam: { from: [7, 6, 149], to: [-1, 7.5, 130] }, run: 1.5, set: (G, h) => { h.run(0.5); G.beacons.ignite(G.beacons.list[0]); } },
  { file: '06-summit-daybreak', world: 'gloaming', hero: [0, -76, N], cam: { from: [6, 26, -26], to: [0, 38, -120], fov: 62 }, set: spring },
  // ---- Frostbloom Hollow -----------------------------------------------------------------------------------------------------------------------------------------
  { file: '12-frostbloom-glasswater', world: 'frostbloom', hero: [0, 94, N], cam: { from: [3, 9, 106], to: [0, 5, 40] } },
  { sheet: '45', label: 'The Puck', world: 'frostbloom', hero: [-4, 90, E], hud: true, run: 1.2 },
  { file: '13-frostbloom-icefall', world: 'frostbloom', hero: [128, 8, 2.6], cam: { from: [116, 15, 22], to: [146, 18, -40] } },
  { file: '14-frostbloom-heart-chamber', world: 'frostbloom', hero: [153.1, -44, 2.92], cam: { from: [150.5, 14, -40], to: [154.6, 13, -52] } },
  { file: '15-frostbloom-spring', world: 'frostbloom', hero: [0, -143, N], foes: false, cam: { from: [5, 41, -134.5], to: [0, 41, -160] }, set: spring, run: 3 },
  // ---- Emberfall Crags -------------------------------------------------------------------------------------------------------------------------------------------
  { file: '16-emberfall-forge-gate', world: 'emberfall', hud: true, run: 1.4, banner: true },
  { file: '17-emberfall-rift', world: 'emberfall', hero: [-46, -30, 1.2], cam: { from: [-54, 30, -36], to: [-4, 14, -10] } },
  { file: '18-emberfall-glide', world: 'emberfall', hero: [-34, -23, 1.23, 26], set: (G, h) => { G.player.gliding = true; h.hold('jump'); }, run: 0.8 },
  { sheet: '45', label: 'The Wisps', world: 'emberfall', hero: [-146, 41.5, 0], hud: true, run: 5 },
  { sheet: '45', label: 'The Rings', world: 'emberfall', hero: [-47.5, -30.6, 1.17], hud: true, run: 1 },
  { sheet: '45', label: 'The Mirrors', world: 'emberfall', hero: [84, 14, 0], hud: true, run: 1.2 },
  { sheet: '47', world: 'emberfall', hero: [-46, -30, 1.17], cam: { from: [-53, 28, -34], to: [-34, 23.5, -25] } },
  { sheet: '47', world: 'emberfall', hero: [-41, -27.8, 1.17, 26], set: (G, h) => { G.player.gliding = true; h.hold('jump'); }, run: 0.5 },
  { sheet: '47', world: 'emberfall', hero: [-46, -30, 1.17], cam: { from: [-6, 27, -44], to: [-24, 20, -20] } },
  { sheet: '47', world: 'emberfall', hero: [-11, -10.5, 1.4], cam: { from: [-15, 19.5, -5], to: [-3, 15.5, -12.5] }, run: 0.1 },
  { file: '19-emberfall-maw', world: 'emberfall', hero: [84, 20, E], cam: { from: [70, 9, 22], to: [101, 9, 20] } },
  { file: '20-emberfall-furnace', world: 'emberfall', hero: [147.5, 24.3, 1.35], cam: { from: [141, 9.4, 20.6], to: [156, 7.6, 25] } },
  { file: '21-emberfall-caldera', world: 'emberfall', hero: [150, -146, N], cam: { from: [152, 56, -132], to: [150, 36, -170] } },
  // ---- Skyweaver Spires ------------------------------------------------------------------------------------------------------------------------------------------
  { file: '22-skyweaver-skygate', world: 'skyweaver', hud: true, run: 1.4, banner: true },
  { file: '23-skyweaver-slabs', world: 'skyweaver', hero: [-139, 135, 2], cam: { from: [-149, 31, 145], to: [-94, 21, 114] } },
  { file: '24-skyweaver-glide', world: 'skyweaver', hero: [-54, 94, 2.2, 22], cam: { from: [-57, 23.5, 98], to: [-32, 15, 77] }, set: (G, h) => { G.player.gliding = true; h.hold('jump'); }, run: 0.5 },
  { file: '25-skyweaver-whirlwind', world: 'skyweaver', hero: [18, 44, 1], cam: { from: [2, 24, 58], to: [20, 26, 40] }, run: 1.4 },
  { file: '26-skyweaver-spires', world: 'skyweaver', hero: [104, -26, 2.8], cam: { from: [72, 66, -14], to: [118, 52, -74] } },
  { file: '27-skyweaver-loom', world: 'skyweaver', hero: [90, -122, N], cam: { from: [100, 82, -104], to: [84, 89, -136] }, set: spring, run: 3 },
  // ---- Tideglass Reach -------------------------------------------------------------------------------------------------------------------------------------------
  { file: '28-tideglass-quay', world: 'tideglass', hud: true, run: 1.4, banner: true },
  { file: '29-tideglass-flats-low', world: 'tideglass', hero: [-146, 28, 0.98], cam: { from: [-156, 9, 21], to: [-96, 0, 44] }, set: (G) => { G.time = 22.5; }, run: 0.5 },
  { file: '30-tideglass-flats-high', world: 'tideglass', hero: [-146, 28, 0.98], cam: { from: [-156, 9, 21], to: [-96, 0, 44] }, set: (G) => { G.time = 67.5; }, run: 0.5 },
  { sheet: '45', label: 'The Circuit', world: 'tideglass', hero: [-92, -116.5, 1.6], hud: true, set: (G, h) => { G.player.vx = 0; h.run(0.3); G.player.place(-87, 15.1, -115.6, 1.6); }, run: 0.8 },
  { file: '31-tideglass-bridges', world: 'tideglass', hero: [15.3, -80.8, 0.4], cam: { from: [8, 18, -90], to: [26, 11, -50] } },
  { file: '32-tideglass-fall', world: 'tideglass', hero: [93, 18, 1.9], cam: { from: [78, 7, 30], to: [108, 11, 10] }, set: (G) => { G.time = 22.5; } },
  { file: '33-tideglass-grotto', world: 'tideglass', hero: [138, -4, E], cam: { from: [131, 6.6, -1], to: [146, 5, -5] } },
  // ---- the Guardian's chapter ----------------------------------------------------------------------------------------------------------------------------------
  { file: '34-guardian-beam', world: 'home', hero: [0, -120, N], cam: { from: [0, 62, -30], to: [0, 52, -184] }, set: openGate, run: 1 },
  { file: '35-guardian-gate', world: 'home', hero: [1, -172, N], cam: { from: [6, 27, -158], to: [0, 29.5, -184] }, set: openGate, run: 1 },
  { file: '36-guardian-gorge', world: 'guardian', hero: [0, 93, N] },
  { file: '37-guardian-court', world: 'guardian', hero: [0, 47, N], cam: { from: [4, 13, 58], to: [0, 9, -30] } },
  {
    file: '38-guardian-slam', world: 'guardian', hero: [0, 4, N], run: 0, cam: 'fist',
    set: (G, h) => { const B = G.boss.brain; h.until(() => B.fists.some((f) => f.state === 'aim' && f.t > 0.5), 40, () => { G.player.invulnT = 0; }); },
  },
  { file: '40-guardian-window', world: 'guardian', hero: [0, -14, N], hud: true, cam: { from: [3, 8.5, -5], to: [0, 9.5, -30] }, set: (G, h) => { h.stoop(); G.player.place(0, 5.5, -18, Math.PI); h.run(2.1); }, run: 0 },
  { file: '39-guardian-stoop', world: 'guardian', hero: [0, -4, N], cam: { from: [9, 9, 12], to: [0, 10, -30] }, set: (G, h) => { h.stoop(); h.run(2.2); }, run: 0 },
  { file: '41-guardian-free', world: 'guardian', hero: [0, 1, N], cam: { from: [-6, 9, 16], to: [0, 14, -30] }, set: (G) => { G.boss.setFreed(); }, run: 2.5 },
];

const args = process.argv.slice(2), opts = {}, names = [];
for (let i = 0; i < args.length; i++) if (args[i].startsWith('--')) opts[args[i].slice(2)] = args[++i]; else names.push(args[i]);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.resolve(opts.out || path.join(root, 'docs/shots')), JOBS = +(opts.jobs || 3), QUALITY = +(opts.quality || 86);
const nameOf = (s) => (s.sheet ? SHEETS[s.sheet].file : s.file);
const all = [...SHOTS, ...MODELS], wanted = all.filter((s) => !names.length || names.some((n) => nameOf(s).includes(n)));
if (!wanted.length) { console.log('no picture is called that; there are:\n  ' + [...new Set(all.map(nameOf))].sort().join('\n  ')); process.exit(1); }
const cells = new Map();                                                // (the cells of the sheets, by shot, until all are there)

/** what the page needs for all the shots of a world: the game stepped by hand (nothing moves between the pose and the picture), and the helpers a shot's `set` uses */
function install() {
  window.requestAnimationFrame = () => 0;
  const held = new Set();
  window.__rs = {
    ready() {
      const G = window.__game, A = window.__app, down = G.input.down.bind(G.input);
      G.input.down = (k) => held.has(k) || down(k);
      A.gfx.ui.throttle = false;
    },
    step(dt) { const A = window.__app; A.gfx.ui.drewLast = true; A.gfx.clearHud(); A.update(dt); },       // (drewLast: the layer is wiped every step, though only the last one is rendered)
    run(s) { for (let i = 0; i < Math.round(s * 30); i++) this.step(1 / 30); },
    until(ok, max, each) { for (let i = 0; i < max * 30; i++) { if (ok()) return true; each?.(); this.step(1 / 30); } throw new Error('what the picture is of did not happen'); },
    hold(k) { held.add(k); },
    release() { held.clear(); },
    /** the Guardian brought to his knees: both fists gone, as if the hero had rammed them */
    stoop() {
      const G = window.__game, B = G.boss.brain;
      const safe = () => { G.player.invulnT = 1; };
      this.until(() => B.mode === 'fight' && B.fists.length, 60, safe);
      for (const f of B.fists) f.state = 'gone';
      this.until(() => B.mode === 'stoop', 10, safe);
    },
  };
}

function take(s) {
  const G = window.__game, A = window.__app, h = window.__rs, p = G.player;
  h.release(); h.after?.(); h.after = null;
  if (s.hero) {
    const [x, z, yaw, y] = s.hero;
    p.place(x, y ?? G.grid.heightAt(x, z) + 0.05, z, yaw);
    G.cam.snapBehind(p);
  }
  p.invulnT = 0;
  for (const n of G.npcs.npcs) n.greeted = true;                        // (nobody starts a talk in the middle of a picture)
  G.hud.visible = !!s.hud;
  if (!s.banner) { G.hud.bannerState = null; G.hud.hintState = null; }
  if (s.foes === false) for (const e of G.enemies.list.slice()) G.enemies.dismiss(e);
  if (s.set) (0, eval)(`(${s.set})`)(G, h);
  h.run(s.run ?? 1);
  let note = '';
  if (s.cam) {
    const c = A.camera;
    let { from, to, fov } = s.cam;
    if (s.cam === 'fist') {                                             // (where the fist is about to land is the fight's own choice: the camera stands behind the hero and looks at it)
      const f = G.boss.brain.fists.find((q) => q.state === 'aim');
      from = [p.x - 4, p.y + 5, p.z + 13]; to = [f.x, p.y + 6, f.z];
    }
    c.position.set(...from); c.lookAt(...to); c.fov = fov || 58; c.updateProjectionMatrix(); c.updateMatrixWorld();
    const ground = G.collision.heightAt(from[0], from[2]);
    if (from[1] < ground + 0.5) note = `the camera is in the ground (${ground.toFixed(1)} there)`;
    G.world.updateEnvironment(c, G.day, G.time, 0, G.enclosure);
    G.fx.update(0, c);
  }
  p.model.root.visible = true;                                          // (never caught in the blink of a hero just hit)
  A.gfx.render(A.scene, A.camera, A.overlay);
  A.gfx.renderer.getContext().finish();
  return note || `hero at ${p.x.toFixed(0)},${p.y.toFixed(1)},${p.z.toFixed(0)}`;
}

/** the page's picture: into its file, or put by for its sheet */
async function keep(page, s) {
  if (s.sheet) cells.set(s, await page.screenshot({ type: 'jpeg', quality: 94, timeout: 60000 }));
  else await page.screenshot({ path: path.join(OUT, s.file + '.jpg'), type: 'jpeg', quality: QUALITY, timeout: 60000 });
}

const launch = () => chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const BASE = process.env.GV_URL || 'http://127.0.0.1:5173/';

/** the models on their turntable: one page for each model with its options, its poses one after another */
async function models(shots) {
  const browser = await launch();
  let failed = 0, last = null, page = null;
  for (const s of shots) {
    const key = s.model + JSON.stringify(s.opts);
    try {
      if (key !== last) {
        if (page) await page.close();
        page = await browser.newPage({ viewport: { width: 960, height: 720 } });
        page.on('pageerror', (e) => { failed++; console.log(`[${s.model}] pageerror`, e.message.slice(0, 200)); });
        await page.goto(`${BASE}?test=models&only=${s.model}&look=smooth&preserve=1&opts=${encodeURIComponent(JSON.stringify(s.opts))}`);
        await page.waitForFunction(() => window.__ready || window.__error, null, { timeout: 90000 });
        last = key;
      }
      await page.evaluate(({ pose, cam, opts }) => { const d = window.__dev; d.models[0].m.root.position.y = opts.lift || 0; d.state.pose = pose; d.state.t = 0; d.state.cam = cam; }, s);
      await page.waitForTimeout(900);
      await keep(page, s);
    } catch (e) { failed++; last = null; console.log(`${nameOf(s)} ${s.label}  FAILED: ${e.message.split('\n')[0]}`); }
  }
  await browser.close();
  return failed;
}

/** the cells of a sheet side by side, each with its name under it */
async function sheets() {
  const browser = await launch();
  for (const [id, S] of Object.entries(SHEETS)) {
    const mine = all.filter((s) => s.sheet === id), got = mine.filter((s) => cells.has(s));
    if (!got.length) continue;
    if (got.length < mine.length) { console.log(`${S.file}  not made: ${mine.length - got.length} of its ${mine.length} pictures are missing`); continue; }
    const bar = mine.some((s) => s.label) ? Math.round(S.w / 13) : 0, W = S.cols * S.w + (S.cols - 1) * 4, H = Math.ceil(mine.length / S.cols) * (S.h + bar + 4) - 4;
    const page = await browser.newPage({ viewport: { width: W, height: H } });
    await page.setContent(`<style>body{margin:0;background:#0b0e1c;display:grid;grid-template-columns:repeat(${S.cols},${S.w}px);gap:4px;font:600 ${Math.round(S.w / 26)}px Inter,"DejaVu Sans",sans-serif}
      img{width:100%;height:${S.h}px;object-fit:cover;display:block}span{display:block;height:${bar}px;line-height:${bar}px;padding-left:12px;color:#fff;background:#1a1f38}</style>`
      + mine.map((s) => `<div><img src="data:image/jpeg;base64,${cells.get(s).toString('base64')}">${bar ? `<span>${s.label}</span>` : ''}</div>`).join(''));
    await page.waitForFunction(() => [...document.images].every((i) => i.complete && i.naturalWidth));
    await page.screenshot({ path: path.join(OUT, S.file + '.jpg'), type: 'jpeg', quality: QUALITY });
    console.log(`${S.file}  ${mine.length} pictures, ${W}x${H}`);
    await page.close();
  }
  await browser.close();
}

async function world(id, shots) {
  const browser = await launch();
  let failed = 0;
  try {
    const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
    page.on('pageerror', (e) => { failed++; console.log(`[${id}] pageerror`, e.message.slice(0, 200)); });
    await page.goto(`${BASE}?world=${id}&preserve=1&look=smooth`);
    await page.waitForFunction(() => window.__ready || window.__error, null, { timeout: 180000 });
    const err = await page.evaluate(() => window.__error);
    if (err) throw new Error('the game did not start: ' + String(err).slice(0, 300));
    await page.evaluate(install);
    await page.waitForTimeout(800);                                     // (the last frame the game asked for itself has come and gone)
    await page.evaluate(() => { const a = window.__app; if (a.state !== 'play') a.beginPlay(false); window.__rs.ready(); });
    for (const s of shots) {
      try {
        const note = await page.evaluate(`(${take})({ ...${JSON.stringify(s)}, set: ${s.set ? JSON.stringify(String(s.set)) : 'null'} })`);
        await keep(page, s);
        console.log(`${nameOf(s)}${s.label ? ' / ' + s.label : ''}  ${note}`);
      } catch (e) { failed++; console.log(`${nameOf(s)} ${s.label || ''}  FAILED: ${e.message.split('\n')[0]}`); }
    }
  } catch (e) { failed++; console.log(`[${id}] FAILED: ${e.message.split('\n')[0]}`); }
  await browser.close();
  return failed;
}

const jobs = [...new Set(wanted.filter((s) => s.world).map((s) => s.world))].map((w) => () => world(w, wanted.filter((s) => s.world === w)));
const turntable = wanted.filter((s) => s.model);
if (turntable.length) jobs.unshift(() => models(turntable));
let bad = 0;
await Promise.all(Array.from({ length: JOBS }, async () => { while (jobs.length) { const f = await jobs.shift()(); bad += f; } }));
await sheets();
console.log(bad ? `${bad} FAILED` : `${new Set(wanted.map(nameOf)).size} pictures in ${OUT}`);
process.exit(bad ? 1 : 0);
