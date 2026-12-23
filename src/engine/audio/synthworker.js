// THE SYNTH'S WORKER: makes the sounds off the page's thread, so that nothing on screen waits for them (a job is up to a tenth of a second on a desktop machine, more on a phone). Pure DSP, the same jobs the page
// would run itself (assets.js jobsFor); synthclient.js is the page's side.
//
//   in    { type: 'make', id, spec }   { type: 'stop', id }
//   out   { type: 'ready' }   { type: 'sound', id, name, pcm }   { type: 'progress', id, f }   { type: 'warn', id, text }   { type: 'done', id }
import { jobsFor } from './assets.js';
import { clearInstrumentCache } from './instruments.js';

const stopped = new Set();
let running = 0;

/** the messages that have come in meanwhile are read (a 'stop'); only a task does that, not a microtask */
const breathe = () => new Promise((r) => setTimeout(r, 0));

/** a copy of its own to give away: a buffer that is transferred is gone here, and a sound may share its samples with the instruments still to be played */
const copyOf = (pcm) => (pcm instanceof Float32Array ? pcm.slice() : { L: pcm.L.slice(), R: pcm.R.slice() });

async function make(id, spec) {
  running++;
  const out = {}, sent = new Set();
  const jobs = jobsFor(spec, out);
  const total = jobs.reduce((n, j) => n + j.weight, 0) || 1;
  let done = 0;
  for (const job of jobs) {
    if (stopped.has(id)) break;
    try {
      const it = job.run();
      if (it && typeof it.next === 'function') while (!it.next().done) { /* every step of it */ }
    } catch (e) { self.postMessage({ type: 'warn', id, text: `${job.name}: ${(e && e.message) || e}` }); }
    for (const k of Object.keys(out)) {
      const pcm = out[k];
      if (sent.has(k) || !pcm || !(pcm instanceof Float32Array || pcm.L)) continue;
      sent.add(k);
      delete out[k];
      // (a sound with a rate of its own carries it as a property of the array, which does not survive the trip: it is said beside it)
      const own = copyOf(pcm);
      self.postMessage({ type: 'sound', id, name: k, sr: pcm.sr, pcm: own }, own instanceof Float32Array ? [own.buffer] : [own.L.buffer, own.R.buffer]);
    }
    done += job.weight;
    self.postMessage({ type: 'progress', id, f: Math.min(0.999, done / total) });
    await breathe();
  }
  stopped.delete(id);
  if (--running === 0) clearInstrumentCache();
  self.postMessage({ type: 'done', id });
}

self.onmessage = (ev) => {
  const m = ev.data;
  if (m.type === 'stop') stopped.add(m.id);
  else if (m.type === 'make') make(m.id, m.spec);
};
self.postMessage({ type: 'ready' });
