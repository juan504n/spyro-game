// The page's side of the synth's Worker (synthworker.js). One Worker, made when the first sound is wanted; when it cannot be made (a page that forbids workers, an old browser) or breaks down, renderInWorker()
// resolves to false and audio.js makes the sounds on the page.

const READY_MS = 5000;           // a Worker that has not said a word by then is given up
let W = null;                    // { w, ready: Promise<bool>, jobs: Map(id -> { resolve, ... }) }
let broken = false;
let nextId = 1;

/** (tools/build-single.mjs puts the bundled worker's source here: the game in one file has no second file to load) */
const makeWorker = () => new Worker(new URL('./synthworker.js', import.meta.url), { type: 'module' });

function giveUp() {
  broken = true;
  const o = W;
  W = null;
  if (!o) return;
  try { o.w.terminate(); } catch (e) { /* it is gone already */ }
  o.settle(false);
  for (const j of o.jobs.values()) j.resolve(false);
  o.jobs.clear();
}

function open() {
  if (W || broken) return W;
  if (typeof Worker === 'undefined') { broken = true; return null; }
  let w;
  try { w = makeWorker(); } catch (e) { broken = true; return null; }
  const o = { w, jobs: new Map(), settle: null };
  o.ready = new Promise((r) => { o.settle = r; });
  W = o;
  const timer = setTimeout(() => { if (W === o) giveUp(); }, READY_MS);
  w.onerror = (e) => { e.preventDefault?.(); clearTimeout(timer); if (W === o) giveUp(); };
  w.onmessageerror = () => { if (W === o) giveUp(); };
  w.onmessage = (ev) => {
    const m = ev.data;
    if (m.type === 'ready') { clearTimeout(timer); o.settle(true); return; }
    const j = o.jobs.get(m.id);
    if (!j) return;
    if (m.type === 'sound') { if (m.sr) m.pcm.sr = m.sr; if (!(j.token && j.token.stop)) j.adopt(m.name, m.pcm); }
    else if (m.type === 'progress') { j.report(m.f); if (j.token && j.token.stop && !j.told) { j.told = true; w.postMessage({ type: 'stop', id: m.id }); } }
    else if (m.type === 'warn') console.warn('[audio] render failed for', m.text);
    else if (m.type === 'done') { o.jobs.delete(m.id); j.resolve(true); }
  };
  return o;
}

/** The sounds of `spec` made in the Worker: `adopt(name, pcm)` as each is there, `report(0..1)` as it goes on; `token.stop` drops the rest. Resolves to true when they are all made (or dropped), false when there is no Worker to do it. */
export async function renderInWorker(spec, { adopt, report, token }) {
  const o = open();
  if (!o) return false;
  report(0);
  if (!(await o.ready) || W !== o) return false;
  if (token && token.stop) return true;
  const id = nextId++;
  return new Promise((resolve) => {
    o.jobs.set(id, { resolve, adopt, report, token });
    o.w.postMessage({ type: 'make', id, spec });
  });
}

/** The audio could not be started: whatever is being made is dropped (a later try begins with a new Worker). */
export function stopWorker() {
  if (!W) return;
  giveUp();
  broken = false;
}

/** (for the tools: is the Worker doing the work?) */
export const workerState = () => (broken ? 'none' : W ? 'on' : 'idle');
