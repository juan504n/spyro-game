// The title screen in the running game, the captions of the intro after it and the credits: what is drawn, and what a key and a click do there.
//   node tools/title-test.mjs      (needs the dev server on :5173, GV_HMR=0 recommended; GV_URL=file:///.../docs/index.html tests a built file)
import { chromium, failOnPageError } from './lib/browser.mjs';

const base = process.env.GV_URL || 'http://127.0.0.1:5173/';
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = 0;
const check = (name, ok, detail) => { if (!ok) failed++; console.log(ok ? 'PASS' : 'FAIL', name, detail === undefined ? '' : typeof detail === 'string' ? detail : JSON.stringify(detail)); };
const SAVED = { realms: { gloaming: { done: true, gems: 400, gemsTotal: 700, time: 600 }, frostbloom: { done: true, gems: 250, gemsTotal: 500, time: 600 } }, home: { visits: 1, secrets: [] } };

/** the title in a window of its own, its opening over, the page's own loop stopped: the test steps the game (and hears what words are drawn) */
async function open({ saved = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 720 } });
  if (saved) await ctx.addInitScript((v) => { try { localStorage.setItem('gloaming-vale/progress/v1', JSON.stringify(v)); } catch (e) { /* no storage */ } }, saved);
  await ctx.addInitScript(() => { window.__words = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t, ...a) { window.__words.push(String(t)); if (window.__words.length > 4000) window.__words.splice(0, 2000); return f.call(this, t, ...a); }; });
  const page = await ctx.newPage();
  failOnPageError(page);
  await page.goto(base + '?preserve=1');
  await page.waitForFunction(() => window.__ready || window.__error, null, { timeout: 120000 });
  await page.evaluate(() => {
    window.requestAnimationFrame = () => 0; __app.gfx.ui.throttle = false;
    window.__frame = (n = 1) => { for (let i = 0; i < n; i++) { window.__words.length = 0; __app.gfx.ui.throttle = false; __app.gfx.clearHud(); __app.update(1 / 30); } };
    window.__solid = (x, y, w, h) => { const u = __app.gfx.ui, d = u.ctx.getImageData(x * u.k, y * u.k, w * u.k, h * u.k).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 235) n++; return n / (d.length / 4); };
  });
  await page.waitForTimeout(700);
  await page.evaluate(() => { __app.openHold = true; __app.openT = 10; __app.startOkAt = 0; __app.game.input.ptr.tap = false; __frame(3); });
  /** a prompt's middle on the page, in CSS pixels */
  const spot = (i) => page.evaluate((k) => { const f = __app.gfx.frameCss(), r = __app.titleAt.prompts[k]; return [f.left + (r.x + r.w / 2) * f.unit / 3, f.top + (r.y + r.h / 2) * f.unit / 3]; }, i);
  const state = () => page.evaluate(() => { __frame(2); return __app.state; });
  return { ctx, page, spot, state };
}

const looks = async () => {
  const { ctx, page } = await open({ saved: SAVED });
  const a = await page.evaluate(() => { const L = __app.titleAt.logo; return { words: [...window.__words], logo: __solid(L.x, L.y, L.w, L.h), hud: __app.gfx.hud.data.some((v) => v) }; });
  check('the title: the logo, the realm\'s name, PLAY and MENU, and what has been saved (2 of 5 realms, 650 gems)', a.logo > 0.3 && ['GLOAMING VALE', 'PLAY', 'MENU', '2 / 5 REALMS', '650 GEMS'].every((w) => a.words.includes(w)), a);
  check('... all of it on the UI layer: nothing is left on the retro overlay', !a.hud);
  await page.keyboard.press('Escape');
  const b = await page.evaluate(() => { __frame(12); const L = __app.titleAt.logo; return { state: __app.state, over: __solid(L.x, 0, L.w, 100), words: [...window.__words] }; });
  check('Esc opens the menu and the logo makes way for it', b.state === 'title-options' && b.over === 0 && b.words.includes('OPTIONS') && !b.words.includes('GLOAMING VALE'), b);
  await page.keyboard.press('Escape');
  const c = await page.evaluate(() => { __frame(12); const L = __app.titleAt.logo; return { state: __app.state, logo: __solid(L.x, L.y, L.w, L.h) }; });
  check('... and comes back when it closes', c.state === 'title' && c.logo > 0.3, c);
  await ctx.close();
};
const clicks = async () => {
  const { ctx, page, spot, state } = await open();
  check('a first visit says nothing about what has been saved', !(await page.evaluate(() => window.__words.some((w) => /REALMS|GEMS/.test(w)))));
  const [mx, my] = await spot(1), [px, py] = await spot(0);
  await page.mouse.move(mx, my); await state();
  await page.mouse.down(); const held = await state(); await page.mouse.up(); const up = await state();
  check('a click on MENU opens the menu, on the release, and does not start the game', held === 'title' && up === 'title-options', { held, up });
  check('... and it stays open, with the mouse free for its rows', (await state()) === 'title-options' && !(await page.evaluate(() => !!document.pointerLockElement)), await state());
  await page.keyboard.press('Escape'); await state();
  await page.evaluate(() => { __app.startOkAt = 0; });
  await page.mouse.move(px, py); await state(); await page.mouse.down(); const on = await state(); await page.mouse.up();
  check('a click on PLAY starts the game', on === 'intro', on);
  await ctx.close();
};
const keys = async () => {
  const { ctx, page, spot, state } = await open();
  const [mx, my] = await spot(1);
  await page.mouse.move(mx, my); await state();
  await page.keyboard.press('Enter');
  const s = await state();
  check('Enter plays, wherever the mouse happens to rest', s === 'intro', s);
  await ctx.close();
};
const cutscenes = async () => {
  const { ctx, page, state } = await open();
  /** the scene stepped to `t` on its clock: the state, the words, whether the retro overlay is empty, and how black the picture's top and foot are (0..1) */
  const at = (clock, t) => page.evaluate(([k, t]) => { let n = 0; while (__app[k] < t && n++ < 1500 && ['intro', 'credits'].includes(__app.state)) __frame(1); const W = __app.gfx.ui.W; return { state: __app.state, words: [...new Set(window.__words)], hud: __app.gfx.hud.data.some((v) => v), bars: Math.min(__solid(0, 0, W * 0.6, 60), __solid(0, 690, W, 30)), middle: __solid(0, 300, 60, 100) }; }, [clock, t]);
  await page.evaluate(() => __app.startIntro());
  const says = [[2.4, 'GLOAMING VALE'], [6.4, 'THE SNUFFERS HAVE STOLEN THE SUNRISE'], [10.4, 'RELIGHT THE FIVE BEACON LANTERNS'], [14, 'FOLLOW THE BEAMS OF LIGHT']], got = [];
  for (const [t] of says) got.push(await at('introT', t));
  check('the intro says its four captions one after another, one at a time, and how to skip it', got.every((g, i) => g.state === 'intro' && g.words.filter((w) => says.some(([, s]) => s === w)).join() === says[i][1] && g.words.includes('SKIP') && g.words.includes('ENTER')), got.map((g) => g.words));
  check('... between two black bars, the picture clear of them, and nothing on the retro overlay', got.every((g) => g.bars === 1 && g.middle === 0 && !g.hud), got.map((g) => [g.bars, g.middle, g.hud]));
  await page.keyboard.press('Enter');
  const s = await state();
  check('Enter skips it', s === 'play', s);
  await page.evaluate(() => __app._startCredits());
  const a = await at('creditsT', 6), b = await at('creditsT', 25);
  check('the credits climb: the title and the story first, the thanks at the end', a.words.includes('THE LANTERN KEEPERS') && !a.words.includes('THANK YOU FOR PLAYING') && b.words.includes('THANK YOU FOR PLAYING') && !b.words.includes('THE LANTERN KEEPERS') && a.words.includes('SKIP'), [a.words, b.words]);
  check('... between the same bars, and nothing on the retro overlay', [a, b].every((g) => g.bars === 1 && !g.hud));
  const e = await at('creditsT', 40);
  check('... and go on to the results by themselves', e.state === 'endresults', e.state);
  await page.evaluate(() => { __app._startCredits(); __frame(75); });
  await page.keyboard.press('Enter');
  const k = await state();
  check('... or at a press of Enter', k === 'endresults', k);
  await ctx.close();
};
await Promise.all([looks(), clicks(), keys(), cutscenes()]);
await browser.close();
console.log(failed ? `\n${failed} FAILED` : '\nall title checks passed');
process.exit(failed || process.exitCode ? 1 : 0);
