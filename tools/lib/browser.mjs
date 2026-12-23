// The browser of the tools that need one: Playwright, from the project's node_modules if it is there, else the one installed with node (`npm install -g playwright`; PLAYWRIGHT_DIR names another place).
// And what every test owes: an exception in the page is a failure of the test, whatever its own checks say.
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

async function find() {
  const from = async (dir) => import(pathToFileURL(path.join(dir, 'index.mjs')).href);
  const tries = [
    () => { if (!process.env.PLAYWRIGHT_DIR) throw new Error('PLAYWRIGHT_DIR is not set'); return from(process.env.PLAYWRIGHT_DIR); },
    () => import('playwright'),
    () => from(path.resolve(path.dirname(process.execPath), '../lib/node_modules/playwright')),
    () => from(path.join(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim(), 'playwright')),
  ];
  for (const t of tries) { try { return await t(); } catch { /* the next place */ } }
  console.error('This tool drives a browser and needs Playwright: npm install -g playwright && npx playwright install chromium (or set PLAYWRIGHT_DIR to where it is).');
  process.exit(2);
}

export const { chromium, devices } = await find();

const thrown = [];
/** Print what the page throws, and end the test with exit code 1 if it threw anything (`ignore`: a pattern of messages that are not the game's fault). */
export function failOnPageError(page, ignore = null) {
  page.on('pageerror', (e) => {
    if (ignore && ignore.test(e.message)) return;
    thrown.push(e.message);
    console.log('[pageerror]', e.message.slice(0, 300), (e.stack || '').split('\n').slice(1, 4).map((l) => l.trim()).join(' | ').slice(0, 300));
  });
}
process.on('exit', () => {
  if (!thrown.length || process.exitCode) return;
  console.log(`FAIL  the page threw ${thrown.length} exception(s): ${thrown[0].slice(0, 200)}`);
  process.exitCode = 1;
});
