#!/usr/bin/env node
// Runs the checks of tools/ side by side and says which failed.
//   node tools/run-tests.mjs headless            everything that needs neither a browser nor a server (two or three minutes)
//   node tools/run-tests.mjs browser             the game in headless Chromium (needs Playwright; starts the dev server itself when none is running)
//   node tools/run-tests.mjs long                the bots that play whole worlds
//   ... [names]  only those of the group         --jobs=N  how many at once         --list  what is in each group
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REALMS = ['frostbloom', 'emberfall', 'skyweaver', 'tideglass'];
const GROUPS = {
  // (the slowest first: they are what the others wait for)
  headless: ['travel-check', 'emberfall-check', 'home-check', 'frostbloom-check', 'guardian-check', 'regression-test', 'prop-lint', 'camera-test', 'spyro-pose-test', 'butterfly-test', 'control-test', 'debuginfo-test', 'opening-test', 'level-check',
    'tideglass-check', 'skyweaver-check', 'tide-test', 'whirl-test', 'boss-test', 'foe-test', 'manner-test', 'trial-test', 'objective-check', 'objective-test', 'roster-check', 'cover-test', 'sky-check', 'hd-test',
    'music-check', 'world-hash'],
  browser: ['regression-browser-test', 'title-test', 'charge-test', 'gem-flight-test', 'gem-counter-test', 'gem-sound-test', 'ramp-test', 'touch-layout-test', 'touch-ram-jump-test', 'foe-body-test', 'camera-input-test', 'loadscreen-test', 'portal-test',
    'debug-test', 'travel-test', 'menu-test', 'audio-smoke', 'guardian-test', 'bot', 'playthrough'],
  long: ['home-bot', 'arrival-test', 'music-test', 'trial-bot', 'foe-bot', 'boss-bot', 'monkey', ...REALMS.flatMap((r) => [`realm-bot ${r}`, `realm-test ${r}`]), 'foundry-test', 'open-spyro-test'],
};
const args = process.argv.slice(2), flags = args.filter((a) => a.startsWith('--')), [group, ...names] = args.filter((a) => !a.startsWith('--'));
if (flags.includes('--list') || !GROUPS[group]) {
  for (const [g, l] of Object.entries(GROUPS)) console.log(`${g}: ${l.join(', ')}`);
  process.exit(GROUPS[group] || flags.includes('--list') ? 0 : 1);
}
const unknown = names.filter((n) => !GROUPS[group].some((t) => t.split(' ')[0] === n));
if (unknown.length) { console.log(`not in "${group}": ${unknown.join(', ')}`); process.exit(1); }
const list = GROUPS[group].filter((t) => !names.length || names.includes(t.split(' ')[0]));
const flag = flags.find((f) => f.startsWith('--jobs='));
const cores = os.availableParallelism(), jobs = Math.max(1, flag ? Number(flag.slice(7)) || 1 : group === 'headless' ? cores : Math.floor(cores / 2));

// the dev server, for the groups that open the game
const URL_ = 'http://127.0.0.1:5173/';
const up = () => fetch(URL_).then((r) => r.ok, () => false);
let server = null;
if (group !== 'headless' && !(await up())) {
  server = spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js')], { cwd: root, env: { ...process.env, GV_HMR: '0' }, stdio: 'ignore' });
  for (let i = 0; i < 60 && !(await up()); i++) await new Promise((r) => setTimeout(r, 250));
  if (!(await up())) { console.log('the dev server did not start'); server.kill(); process.exit(1); }
}

const failed = [], queue = [...list], t0 = Date.now();
const run = (test) => new Promise((done) => {
  const [name, ...rest] = test.split(' '), at = Date.now();
  const p = spawn(process.execPath, [path.join(root, 'tools', `${name}.mjs`), ...rest], { cwd: root });
  let out = '';
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  p.on('close', (code) => {
    console.log(`${code ? 'FAIL' : 'ok  '} ${test.padEnd(26)} ${((Date.now() - at) / 1000).toFixed(0).padStart(4)} s`);
    if (code) { failed.push(test); console.log(out.trimEnd().split('\n').filter((l, i, a) => /FAIL|rror/.test(l) || i > a.length - 12).slice(-40).map((l) => `     | ${l.slice(0, 400)}`).join('\n')); }
    done();
  });
});
await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, async () => { while (queue.length) await run(queue.shift()); }));
server?.kill();
console.log(failed.length ? `\n${failed.length} of ${list.length} FAILED: ${failed.join(', ')}` : `\nall ${list.length} passed (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
process.exit(failed.length ? 1 : 0);
