#!/usr/bin/env node
// Things that were once broken, held to in the running game (the headless half is tools/regression-test.mjs): each check is a bug a player could meet, found in the review of December 2026 and fixed.
//   node tools/regression-browser-test.mjs     (needs the dev server on :5173, GV_HMR=0 recommended; GV_URL=file:///.../docs/index.html tests a built file)
import { chromium, failOnPageError } from './lib/browser.mjs';

const base = process.env.GV_URL || 'http://127.0.0.1:5173/';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let failed = 0;
const check = (name, ok, detail = '') => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', name, detail); };
const open = async (q) => {
  const page = await browser.newPage({ viewport: { width: 640, height: 480 } });
  failOnPageError(page);
  await page.goto(`${base}?skip=1&preserve=1${q}`);
  await page.waitForFunction(() => window.__ready || window.__error, null, { timeout: 120000 });
  await page.waitForTimeout(800);
  return page;
};
/** the game's clock taken in hand: no real time, n steps at once */
const hold = (page) => page.evaluate(() => { const A = window.__app; A.update0 = A.update; A.update = () => {}; window.__steps = (n) => { for (let i = 0; i < n; i++) window.__game.update(1 / 60); }; });

const vale = async () => {
  const page = await open('');
  // the graphics device is taken away and comes back
  const mean = () => page.evaluate(() => { const b = atob(window.__gv.snapshot().b64); let s = 0; for (let i = 0; i < b.length; i += 97) s += b.charCodeAt(i); return s / (b.length / 97); });
  const before = await mean();
  await page.evaluate(() => { const gl = window.__gv.gfx.renderer.getContext(); window.__lose = gl.getExtension('WEBGL_lose_context'); window.__lose.loseContext(); });
  await page.waitForTimeout(1900);
  const gone = await page.evaluate(() => ({ told: !!document.getElementById('fatal'), state: __app.state }));
  check('the graphics device is lost: the game pauses, and says so when it does not come back at once', gone.told && gone.state === 'paused', JSON.stringify(gone));
  await page.evaluate(() => window.__lose.restoreContext());
  await page.waitForTimeout(2500);
  const back = await page.evaluate(() => { const o = { told: !!document.getElementById('fatal'), state: __app.state }; __app.closePause(); __app.menu.closeAll?.(); return o; });
  await page.waitForTimeout(1200);
  const after = await mean();
  check('... it comes back: the message goes, and the picture is the same as before', !back.told && Math.abs(after - before) < 12, `(brightness ${before.toFixed(1)} before, ${after.toFixed(1)} after)`);

  // the last lantern: the realm is saved as the sun rises, and nothing can hurt him while he watches
  const fin = await page.evaluate(() => {
    const A = __app, G = __game;
    A.startFinale();
    const saved = JSON.parse(localStorage.getItem('gloaming-vale/progress/v1') || '{}');
    const hp = G.health ?? G.stats.health; G.playerHurt(G.player.x + 1, G.player.z);
    return { state: A.state, done: !!(saved.realms && saved.realms.gloaming && saved.realms.gloaming.done), hurt: G.player.hurtT > 0 || (G.health ?? G.stats.health) !== hp };
  });
  check('the finale: the realm is saved at its first moment (a page closed during the sunrise keeps it), and he cannot be hurt', fin.state === 'finale' && fin.done && !fin.hurt, JSON.stringify(fin));

  // the sounds are made off the page's thread
  await page.mouse.click(20, 20);
  await page.evaluate(() => __app.unlockAudio());
  await page.waitForFunction(() => __app.audio && __app.audio.ready, null, { timeout: 60000 });
  const w = await page.evaluate(() => __app.audio._debug.worker);
  check('the sounds are made by the Worker', w === 'on', `(${w})`);
  await page.close();
};

const spires = async () => {
  const page = await open('&world=skyweaver');
  await hold(page);
  const r = await page.evaluate(() => {
    const G = __game, p = G.player, out = {};
    __steps(30);
    const s = { x: p.x, y: p.y, z: p.z };
    // a purse that bursts over the sea of cloud, 60 m off: each gem comes back to where he can stand
    let a = 0, spot = null;
    for (; a < 6.3 && !spot; a += 0.2) for (let d = 14; d < 90 && !spot; d += 4) { const x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d, q = G.collision.support(x, z, s.y + 4, 0.5); if (q.kind === 'terrain' && G.waterY - q.y > p.lethalDepth) spot = { x, z }; }
    const had = new Set(G.gems.items);
    p.guarded = true;
    G.gems.burst(spot.x, G.waterY + 5, spot.z, [1, 2, 5], 1);
    const mine = G.gems.items.filter((i) => !had.has(i));
    __steps(900);
    out.gems = mine.map((i) => { const q = G.collision.support(i.x, i.z, i.y + 0.5, 0.5); return i.taken || i.dead || i.got || !G.gems.items.includes(i) || !(q.kind === 'terrain' && G.waterY - q.y > p.lethalDepth); });
    // what a caller calls, and what a trial or the boss brings, pays nothing of its own
    const n = G.enemies.list.length;
    G.enemies._on('summon', { x: s.x + 3, z: s.z, by: null });
    out.summon = G.enemies.list.length === n + 1 && G.enemies.list.at(-1).noGems === true;
    return out;
  });
  check('gems that fall into the clouds hop back to firm ground', r.gems.length === 3 && r.gems.every(Boolean), JSON.stringify(r.gems));
  check('a Snuffer that was called up holds no gems (the realm\'s total does not count it)', r.summon);
  await page.close();
};

for (const r of await Promise.allSettled([vale(), spires()])) if (r.status === 'rejected') check('the test ran to its end', false, String(r.reason).slice(0, 400));
await browser.close();
console.log(failed ? `\n${failed} FAILED` : '\nall regression checks passed');
process.exit(failed ? 1 : 0);
