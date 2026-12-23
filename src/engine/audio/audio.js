// Gloaming Vale audio — runtime API (WebAudio). This is the only file that touches the browser.
//
//   import { audio } from './engine/audio/audio.js';
//   await audio.init(p => bar.style.width = p * 100 + '%');   // from a user gesture (e.g. PRESS START)
//   audio.startMusic(); audio.setDay(0.3); audio.sfx('gem_red', { pitch: 1.05, pan: -0.3 });
//
// All sound is synthesized at startup by the pure-DSP core (assets.js and friends) at 22050 Hz and
// handed to WebAudio as AudioBuffers (the browser resamples to the device rate). Two things are made later, behind the loading bar of the world
// that needs them: the Guardian's sounds (a fifth of the cost, and only a hero who has restored every realm hears them: audio.load('guardian')),
// and the SONG of a world (every world has its own, songs.js: audio.loadSong(id) makes it, audio.setSong(id) plays it with a crossfade; the
// song of the world the hero has left is kept for his return and the one before it is freed). Rendering is sliced
// into small jobs that a Worker runs (synthworker.js), so the page stays responsive; where a Worker cannot be had
// the page runs them itself with time-boxed yields (1-2 s of the main thread on a desktop machine). Every public method is safe to call at any time: before init,
// after a failed init, or with unknown names it is a silent no-op (unknown names warn once).
//
// Signal graph (all gains smoothed with setTargetAtTime / linear ramps, never stepped):
//
//   song dusk ─ gain cos(day) ┐
//   song dawn ─ gain sin(day) ┴─> song gain ┐   (the song of the world the hero is in; one with a single colouring plays it at full level)
//   amb_dusk ─ gain cos(day) ───────────────┼─> musicMix ─> userDuck ─> stingerDuck ─┐
//   amb_day  ─ gain sin(day) ───────────────┘   (the beds: scaled by the song's `ambience`)   ├─> musicVol ─┐
//   stinger (one-shot) ─ stingerGain ────────────────────────────────────────────────────────┘             │
//   sfx voices (pooled gain+pan chains) / loops ─> sfxBus ─> sfxVol ────────────────┼─> master
//   master ─> muffle (low-pass, pause/underwater) ─┐
//   UI sounds ─> uiBus ─> uiVol ─> uiMaster (bypass the muffle) ─┴─> preLimit(x0.5) ─> soft-clip WaveShaper ─> out
//
// Levels: one-shots are rendered at -2 dBFS peak and played at exactly `vol` (no hidden per-sound trim,
// see SFX_TRIM in sfx.js); music is about -14 dBFS RMS. One-shot voices: every trigger makes a fresh (cheap, single-use) AudioBufferSourceNode but re-uses
// pooled gain/pan nodes; there is a global voice cap plus a per-name cap (oldest voice is faded out in
// 12 ms and stolen), and near-simultaneous triggers of the same sound are level-compensated so a
// burst of 20 gems cannot stack into a clipped spike.

import { SR, softLimit } from './synth.js';
import { jobsFor, LAZY_GROUPS, LAZY_NAMES, STINGER_NAMES } from './assets.js';
import { songBuffers, songAmbience, stingerRate, hasSong, DEFAULT_SONG, SONG_IDS } from './songs.js';
import { SFX_NAMES, LOOP_NAMES, trimOf } from './sfx.js';
import { clearInstrumentCache } from './instruments.js';
import { renderInWorker, stopWorker, workerState } from './synthclient.js';

const MAX_VOICES = 48;
const PER_NAME_CAP = { gem_red: 10, gem_green: 10, gem_blue: 10, gem_gold: 8, gem_purple: 6, footstep_a: 3, footstep_b: 3, footstep_c: 3, footstep_stone: 3, dialog_blip: 6, ui_move: 3 };
const DEFAULT_CAP = 6;
const AMB_LEVEL = 0.85; // ambience beds (PCM already about -26 dBFS RMS) relative gain
const STINGER_DUCK = { lantern: 0.5, sunrise: 0.7, complete: 0.65, gameover: 0.6 }; // music level reduction while a stinger plays
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
/** Menu / dialog sounds: routed around the pause-menu muffle so the UI stays crisp while the world is muffled. */
const UI_SFX = new Set(['ui_move', 'ui_select', 'ui_back', 'ui_start', 'dialog_open', 'dialog_blip', 'pause', 'unpause', 'count_tick', 'tally_done']);
/** Finite number or the default (so a NaN from game code can never reach an AudioParam). */
const num = (v, d) => (Number.isFinite(v) ? v : d);

/** ctx.resume() that tolerates old browsers returning undefined instead of a promise. */
function tryResume() {
  try {
    const p = S.ctx && S.ctx.state !== 'running' ? S.ctx.resume() : null;
    if (p && p.catch) p.catch(() => {});
    return p || Promise.resolve();
  } catch (e) {
    return Promise.resolve();
  }
}

const S = {
  ctx: null,
  ready: false,
  failed: false,
  initPromise: null,
  lazyWanted: new Set(), // groups of sounds asked for before init() (made at the end of it)
  lazyDone: new Set(),
  lazyLoading: new Map(),
  buffers: new Map(),
  n: {}, // graph nodes
  pools: { world: [], ui: [] }, // pooled { g, p, pool } gain+pan pairs, one pool per destination bus
  voices: [], // active one-shots
  recent: new Map(), // name -> { t, n } for burst compensation
  music: null, // { srcs: [] (the ambience beds), gains: { amb_dusk, amb_day }, song: { id, srcs, gains: { dusk, dawn }, out } }
  song: null, // the song the world on screen wants (a world id, songs.js); null until a world says
  songLoading: new Map(),
  songBg: new Map(), // id -> { stop } for the colouring of a song that is being made while the hero plays (the dawn)
  songBgDone: new Map(), // id -> the promise of that
  stingerRate: 1, // the playback rate of the last stinger (testing)
  stingerSpan: 0, // seconds the last stinger lasts as it is played (testing)
  songLog: [], // the song buffers made, in order (testing: a page that opens on another world must not make Vale's tune and free it again)
  songSrc: 0, // live source nodes of songs (testing: a song that fades out must not leave its loops running)
  day: 0,
  dayAt: 0,
  dayTimer: 0,
  vol: { master: 1, music: 1, sfx: 1 },
  muted: false,
  muffled: false,
  warned: new Set(),
  seed: 0x9e3779b9,
  stingerEnd: 0,
  fading: null,
};

/** Tiny xorshift so runtime variation (jitter, loop phase) is reproducible for a given call order. */
function rand() {
  let x = S.seed;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  S.seed = x >>> 0;
  return S.seed / 4294967296;
}

function warnOnce(kind, name) {
  const key = kind + ':' + name;
  if (S.warned.has(key)) return;
  S.warned.add(key);
  if (typeof console !== 'undefined') console.warn(`[audio] ${kind} "${name}"`);
}

// ---------------------------------------------------------------------------------------------
// Startup: yielding scheduler
// ---------------------------------------------------------------------------------------------
let yieldCount = 0;
function yieldToBrowser() {
  // MessageChannel yields have no 4 ms timer clamp; every 8th yield uses a real setTimeout(0) so
  // timers and rendering also get a turn.
  if (++yieldCount % 8 !== 0 && typeof MessageChannel === 'function') {
    return new Promise((resolve) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = () => {
        ch.port1.close();
        resolve();
      };
      ch.port2.postMessage(0);
    });
  }
  return new Promise((r) => setTimeout(r, 0));
}

// ---------------------------------------------------------------------------------------------
// Graph construction
// ---------------------------------------------------------------------------------------------
function limiterCurve() {
  const n = 2049;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) c[i] = softLimit(((i / (n - 1)) * 2 - 1) * 2, 0.6, 0.92);
  return c;
}

function buildGraph(ctx) {
  const g = (v = 1) => {
    const node = ctx.createGain();
    node.gain.value = v;
    return node;
  };
  const n = S.n;
  n.master = g(1);
  n.muffle = ctx.createBiquadFilter();
  n.muffle.type = 'lowpass';
  n.muffle.Q.value = 0.8;
  n.muffle.frequency.value = ctx.sampleRate * 0.49;
  n.preLimit = g(0.5);
  n.shaper = ctx.createWaveShaper();
  n.shaper.curve = limiterCurve();
  n.shaper.oversample = '2x';
  n.master.connect(n.muffle).connect(n.preLimit).connect(n.shaper).connect(ctx.destination);
  // UI path: same volumes, but it joins after the muffle filter
  n.uiMaster = g(1);
  n.uiVol = g(S.vol.sfx);
  n.uiBus = g(1);
  n.uiBus.connect(n.uiVol).connect(n.uiMaster).connect(n.preLimit);

  n.musicVol = g(S.vol.music);
  n.musicVol.connect(n.master);
  n.stingerDuck = g(1);
  n.userDuck = g(1);
  n.musicMix = g(0);
  n.musicMix.connect(n.userDuck).connect(n.stingerDuck).connect(n.musicVol);
  n.stingerBus = g(1);
  n.stingerBus.connect(n.musicVol);

  n.sfxVol = g(S.vol.sfx);
  n.sfxVol.connect(n.master);
  n.sfxBus = g(1);
  n.sfxBus.connect(n.sfxVol);
}

function makeChain(kind) {
  const ctx = S.ctx;
  const dest = kind === 'ui' ? S.n.uiBus : S.n.sfxBus;
  const gn = ctx.createGain();
  let p = null;
  if (ctx.createStereoPanner) {
    p = ctx.createStereoPanner();
    gn.connect(p).connect(dest);
  } else gn.connect(dest);
  return { g: gn, p, pool: S.pools[kind] };
}

const acquireChain = (kind) => S.pools[kind].pop() || makeChain(kind);
function releaseChain(c) {
  try {
    c.g.gain.cancelScheduledValues(0);
  } catch (e) { /* ignore */ }
  c.pool.push(c);
}

// ---------------------------------------------------------------------------------------------
// PCM -> AudioBuffer
// ---------------------------------------------------------------------------------------------
function toAudioBuffer(data) {
  const ctx = S.ctx;
  const chans = data instanceof Float32Array ? [data] : [data.L, data.R];
  const rate = data.sr || SR;         // (most assets are 22.05 kHz; the gem chimes are rendered at 48 kHz)
  let buf;
  try {
    buf = ctx.createBuffer(chans.length, chans[0].length, rate);
    for (let c = 0; c < chans.length; c++) buf.copyToChannel(chans[c], c);
  } catch (e) {
    // rate not supported by this browser: resample to the context rate ourselves (linear)
    const ratio = ctx.sampleRate / rate;
    const n = Math.round(chans[0].length * ratio);
    buf = ctx.createBuffer(chans.length, n, ctx.sampleRate);
    for (let c = 0; c < chans.length; c++) {
      const out = new Float32Array(n);
      const src = chans[c];
      for (let i = 0; i < n; i++) {
        const p = i / ratio;
        const k = Math.min(src.length - 2, p | 0);
        out[i] = src[k] + (src[k + 1] - src[k]) * (p - k);
      }
      buf.copyToChannel(out, c);
    }
  }
  return buf;
}

// ---------------------------------------------------------------------------------------------
// One-shot voices
// ---------------------------------------------------------------------------------------------
function stealVoice(v) {
  const t = S.ctx.currentTime;
  try {
    const gn = v.chain.g.gain;
    gn.cancelScheduledValues(t);
    gn.setValueAtTime(gn.value, t);
    gn.linearRampToValueAtTime(0, t + 0.012);
    v.src.stop(t + 0.015);
  } catch (e) { /* already ended */ }
}

function playOneShot(name, buf, o) {
  const ctx = S.ctx;
  const now = ctx.currentTime;
  // burst compensation: many identical triggers inside 30 ms would add coherently
  let comp = 1;
  const r = S.recent.get(name);
  if (r && now - r.t < 0.03) {
    r.n++;
    comp = 1 / Math.sqrt(1 + r.n * 0.6);
  } else S.recent.set(name, { t: now, n: 0 });
  // voice cap: per-name first, then global (steal the oldest audible voice); stolen voices fade out in 12 ms
  const cap = PER_NAME_CAP[name] ?? DEFAULT_CAP;
  let active = 0;
  let same = 0;
  let oldest = null;
  let oldestSame = null;
  for (const v of S.voices) {
    if (v.stolen) continue;
    active++;
    if (!oldest) oldest = v;
    if (v.name === name) {
      same++;
      if (!oldestSame) oldestSame = v;
    }
  }
  if (same >= cap && oldestSame) {
    oldestSame.stolen = true;
    stealVoice(oldestSame);
    active--;
    if (oldest === oldestSame) oldest = S.voices.find((x) => !x.stolen) || null;
  }
  if (active >= MAX_VOICES && oldest) {
    oldest.stolen = true;
    stealVoice(oldest);
  }
  if (S.voices.length >= MAX_VOICES * 2) return null; // hard ceiling on live nodes (stolen ones are still fading out)
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const rate = clamp(o.pitch * (1 + o.jitter * (rand() * 2 - 1)), 0.1, 8);
  src.playbackRate.value = rate;
  const chain = acquireChain(UI_SFX.has(name) ? 'ui' : 'world');
  chain.g.gain.setValueAtTime(o.vol * trimOf(name) * comp, now);
  if (chain.p) chain.p.pan.setValueAtTime(clamp(o.pan, -1, 1), now);
  src.connect(chain.g);
  const voice = { name, src, chain, stolen: false };
  S.voices.push(voice);
  src.onended = () => {
    const i = S.voices.indexOf(voice);
    if (i >= 0) S.voices.splice(i, 1);
    try {
      src.disconnect();
    } catch (e) { /* ignore */ }
    releaseChain(chain);
  };
  src.start(now);
  return voice;
}

const NOOP_LOOP = Object.freeze({ set() {}, stop() {} });

// ---------------------------------------------------------------------------------------------
// Music / day-night crossfade
// ---------------------------------------------------------------------------------------------
/** Smoothly move an AudioParam to `v` (drops future events first so per-frame calls never pile up). */
function retarget(param, v, t, tc) {
  param.cancelScheduledValues(t);
  param.setTargetAtTime(v, t, tc);
}

function dayGains(t) {
  const a = t * Math.PI * 0.5;
  return { night: Math.cos(a), day: Math.sin(a) };
}

/** The gains of a song's two loops for a day: both colourings crossfade, a song with one colouring plays it at full level. */
function songDayGains(song, day) {
  const { night, day: dawn } = dayGains(day);
  if (song.gains.dusk && song.gains.dawn) return { dusk: night, dawn };
  return { dusk: 1, dawn: 1 };
}

function applyDay() {
  const m = S.music;
  if (!m || !S.ctx) return;
  const { night, day } = dayGains(S.day);
  const now = S.ctx.currentTime;
  if (m.song) {
    const g = songDayGains(m.song, S.day);
    if (m.song.gains.dusk) retarget(m.song.gains.dusk.gain, g.dusk, now, 0.15);
    if (m.song.gains.dawn) retarget(m.song.gains.dawn.gain, g.dawn, now, 0.15);
  }
  const amb = songAmbience(S.song || DEFAULT_SONG);
  retarget(m.gains.amb_dusk.gain, night * AMB_LEVEL * amb.dusk, now, 0.25);
  retarget(m.gains.amb_day.gain, day * AMB_LEVEL * amb.day, now, 0.25);
}

function killNodes(o, at) {
  const list = o.srcs;
  list.forEach((s, i) => {
    try {
      s.stop(at);
      s.onended = () => {
        if (o.id !== undefined) S.songSrc--;
        try { s.disconnect(); } catch (e) { /* ignore */ }
        if (i === list.length - 1 && o.out) { try { o.out.disconnect(); } catch (e) { /* ignore */ } }
      };
    } catch (e) { /* ignore */ }
  });
}

function killMusicNodes(m, at) {
  killNodes(m, at);
  if (m.song) killNodes(m.song, at);
}

// ---- songs: one for every world (songs.js); made when the world is built, freed when the hero has moved two worlds on
const bufferNames = (id) => { const b = songBuffers(id); return [b.dusk, b.dawn].filter(Boolean); };
/** A song can be played once its first colouring is made (the dusk; the dawn of a song that has one is made while the hero plays). */
const songMade = (id) => { const b = songBuffers(id); const first = b.dusk || b.dawn; return !!first && S.buffers.has(first); };
const songComplete = (id) => { const n = bufferNames(id); return n.length > 0 && n.every((k) => S.buffers.has(k)); };

function freeSong(id) {
  const t = S.songBg.get(id);
  if (t) t.stop = true;                                                                      // (a colouring still being made for a song that goes is dropped)
  for (const k of bufferNames(id)) S.buffers.delete(k);
}

/** Free every song's buffers but the ones in `keep` (the nodes still playing a song keep their own reference until they have faded out). */
function trimSongs(keep) {
  for (const id of ['gloaming', ...Object.keys(songsMadeIds())]) if (!keep.has(id)) freeSong(id);
}
function songsMadeIds() {
  const out = {};
  for (const k of S.buffers.keys()) {
    if (k === 'gloaming' || k === 'daybreak') out.gloaming = 1;
    const m = /^song_(.+)_(dusk|dawn)$/.exec(k);
    if (m) out[m[1]] = 1;
  }
  return out;
}

/** Start the loops of a song at t0, silent, behind one gain node. */
function songNodes(id, t0) {
  const ctx = S.ctx;
  const b = songBuffers(id);
  const song = { id, srcs: [], gains: {}, out: ctx.createGain(), t0 };
  song.out.gain.value = 0;
  song.out.connect(S.n.musicMix);
  for (const k of ['dusk', 'dawn']) {
    const buf = b[k] && S.buffers.get(b[k]);
    if (!buf) continue;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gn = ctx.createGain();
    gn.gain.value = 0;
    src.connect(gn).connect(song.out);
    src.start(t0);
    song.srcs.push(src);
    S.songSrc++;
    song.gains[k] = gn;
  }
  const g = songDayGains(song, S.day);
  if (song.gains.dusk) song.gains.dusk.gain.value = g.dusk;
  if (song.gains.dawn) song.gains.dawn.gain.value = g.dawn;
  return song;
}

/** Where in a loop of `dur` seconds that was started at `t0` (context time) the playback is at time `when`: what a second, time-aligned loop is started at to be in step with it. */
export function loopOffset(when, t0, dur) {
  return (((when - t0) % dur) + dur) % dur;
}

/** The dawn of the song that is playing has been made: it joins the dusk loop in phase (the two are time-aligned: it starts at the point of the loop the dusk has reached) and the day decides the mix. */
function attachDawn(id) {
  const m = S.music;
  const song = m && m.song;
  if (!song || song.id !== id || song.gains.dawn || !S.ctx) return;
  const b = songBuffers(id);
  const buf = b.dawn && S.buffers.get(b.dawn);
  if (!buf) return;
  const ctx = S.ctx;
  const when = ctx.currentTime + 0.05;
  const offset = loopOffset(when, song.t0, buf.duration);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.loop = true;
  const gn = ctx.createGain();
  gn.gain.value = 0;
  src.connect(gn).connect(song.out);
  src.start(when, offset);
  song.srcs.push(src);
  S.songSrc++;
  song.gains.dawn = gn;
  song.dawnStart = { when, offset };
  applyDay();
}

const SONG_FADE = 1.6;
/** The music playing is moved to another song: the new one fades in while the old one fades out (and stops). False when the song is not made yet. */
function switchSong(id) {
  const m = S.music;
  if (!m || !S.ctx) return false;
  if (m.song && m.song.id === id) return true;
  if (!songMade(id)) return false;
  const now = S.ctx.currentTime;
  const next = songNodes(id, now + 0.06);
  next.out.gain.setValueAtTime(0, now);
  next.out.gain.linearRampToValueAtTime(1, now + 0.06 + SONG_FADE);
  const old = m.song;
  if (old) {
    old.out.gain.cancelScheduledValues(now);
    old.out.gain.setValueAtTime(old.out.gain.value, now);
    old.out.gain.linearRampToValueAtTime(0, now + SONG_FADE);
    killNodes(old, now + SONG_FADE + 0.1);
  }
  m.song = next;
  applyDay();                                                                               // (the new song has its own ambience: the Court's storm has no crickets)
  return true;
}

/** A sound has been made: WebAudio gets it. */
function adopt(k, pcm) {
  try {
    S.buffers.set(k, toAudioBuffer(pcm));
    if (/^(gloaming|daybreak|song_.+_(dusk|dawn))$/.test(k)) { S.songLog.push(k); if (S.songLog.length > 64) S.songLog.shift(); }
  } catch (e) {
    warnOnce('buffer failed for', k);
  }
}

/** Make a set of sounds (assets.js jobsFor: { set: 'core' | 'group' | 'song', ... }) in the Worker, or here when there is none (or it breaks down: what it did not get to is made here). */
async function renderSet(spec, tell, opt = {}) {
  let far = -1;
  const report = (f) => { if (f > far) { far = f; tell(f); } };                              // (the bar never goes back, even where the page takes over from the Worker)
  const done = await renderInWorker(spec, { report, token: opt.token, adopt: (k, pcm) => { if (!S.buffers.has(k)) adopt(k, pcm); } });
  if (done || (opt.token && opt.token.stop)) return;
  const out = {};
  await renderJobs(jobsFor(spec, out), out, report, opt);
}

/**
 * Run render jobs with time-boxed yields (the page stays responsive) and hand each result to WebAudio as soon as it is made. `out` is the object the jobs write their PCM to; `report(0..1)` is called as
 * jobs complete. opt: { slice (ms of work before the page gets its turn, 10), gap (ms of waiting between slices, 0: only a yield), token ({ stop: true } ends the run: the work of a song that is gone) }.
 */
async function renderJobs(jobs, out, report, opt = {}) {
  const slice = opt.slice ?? 10;
  const pause = opt.gap ? () => new Promise((r) => setTimeout(r, opt.gap)) : yieldToBrowser;
  const stopped = () => !!(opt.token && opt.token.stop);
  let total = 0;
  for (const j of jobs) total += j.weight;
  let done = 0;
  let sliceStart = performance.now();
  report(0);
  for (const job of jobs) {
    if (stopped()) return;
    try {
      const it = job.run();
      if (it && typeof it.next === 'function') {
        // generator job: it yields between steps, so hand control back to the browser mid-job
        for (let step = it.next(); !step.done; step = it.next()) {
          if (performance.now() - sliceStart > slice) {
            await pause();
            sliceStart = performance.now();
            if (stopped()) return;
          }
        }
      }
    } catch (e) {
      warnOnce('render failed for', job.name + ': ' + (e && e.message));
    }
    for (const k of Object.keys(out)) {
      if (!S.buffers.has(k) && out[k] && (out[k] instanceof Float32Array || out[k].L)) {
        if (!stopped()) {
          adopt(k, out[k]);
        }
        delete out[k]; // release the PCM as soon as the AudioBuffer owns a copy
      }
    }
    done += job.weight;
    report(Math.min(0.999, done / total));
    if (performance.now() - sliceStart > slice) {
      await pause();
      sliceStart = performance.now();
    }
  }
}

/** Make the sounds of a lazy group (assets.js LAZY_GROUPS); resolves when they are there (a failure is a warning and silence, never an exception). */
function loadGroup(group, onProgress) {
  if (S.lazyDone.has(group)) return Promise.resolve();
  if (S.lazyLoading.has(group)) return S.lazyLoading.get(group);
  const p = (async () => {
    try {
      const report = (f) => { try { if (onProgress) onProgress(f); } catch (e) { /* the game's callback must not break audio */ } };
      await renderSet({ set: 'group', group }, report);
      clearInstrumentCache();
      S.lazyDone.add(group);
      report(1);
    } catch (e) {
      warnOnce('load failed', group + ': ' + (e && e.message));
    } finally {
      S.lazyLoading.delete(group);
    }
  })();
  S.lazyLoading.set(group, p);
  return p;
}

/** Make the song of a world (songs.js) and hand it to WebAudio; resolves when it is there (a failure is a warning and silence, never an exception). */
function loadSongNow(id, onProgress) {
  if (!hasSong(id) || songMade(id)) return Promise.resolve();
  if (S.songLoading.has(id)) return S.songLoading.get(id);
  trimSongs(new Set([S.song, id]));                                                       // (the song of the world the hero is in stays, the one he came from goes, the new one is made)
  const b = songBuffers(id);
  const first = b.dusk ? 'dusk' : 'dawn';
  const rest = b.dusk && b.dawn ? 'dawn' : null;
  const p = (async () => {
    try {
      const report = (f) => { try { if (onProgress) onProgress(f); } catch (e) { /* the game's callback must not break audio */ } };
      await renderSet({ set: 'song', id, variants: [first] }, report);
      report(1);
    } catch (e) {
      warnOnce('song failed', id + ': ' + (e && e.message));
    } finally {
      S.songLoading.delete(id);
    }
    if (S.song === id && S.music && (!S.music.song || S.music.song.id !== id)) switchSong(id);          // (the world it is for is already on screen)
    if (rest && songMade(id) && !songComplete(id)) makeDawnWhilePlaying(id);
    else if (!S.songBg.size && !S.songLoading.size) clearInstrumentCache();
  })();
  S.songLoading.set(id, p);
  return p;
}

/**
 * The dawn of a song is made after the world is entered, in small slices between the frames (a realm is entered at dusk; the dawn is needed when its first lantern is lit, a minute on): the loading
 * bar waits for half of the song, not all of it. It joins the dusk loop in phase when it is done (attachDawn); if the hero has gone on before that, it is dropped.
 */
function makeDawnWhilePlaying(id) {
  const token = { stop: false };
  S.songBg.set(id, token);
  const done = (async () => {
    try {
      await renderSet({ set: 'song', id, variants: ['dawn'] }, () => {}, { token, slice: 5, gap: 8 });
    } catch (e) {
      warnOnce('song failed', id + ': ' + (e && e.message));
    }
    if (token.stop) freeSong(id);
    else attachDawn(id);
    if (S.songBg.get(id) === token) S.songBg.delete(id);
    if (!S.songBg.size && !S.songLoading.size) clearInstrumentCache();
  })();
  S.songBgDone.set(id, done);
  done.then(() => { if (S.songBgDone.get(id) === done) S.songBgDone.delete(id); });
}

// ---------------------------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------------------------
export const audio = {
  /**
   * Create the AudioContext and render every sound. Call from a user gesture. Idempotent: repeated
   * calls return the same promise. onProgress(0..1) is called as jobs complete. Never rejects.
   */
  init(onProgress) {
    if (S.initPromise) return S.initPromise;
    const p = (async () => {
      const report = (p) => {
        try {
          if (onProgress) onProgress(p);
        } catch (e) { /* the game's callback must not break audio */ }
      };
      try {
        const Ctx = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
        if (!Ctx) throw new Error('WebAudio is not available');
        S.ctx = new Ctx({ latencyHint: 'interactive' });
        buildGraph(S.ctx);
        tryResume();
        if (typeof document !== 'undefined') {
          const kick = () => tryResume();
          for (const ev of ['pointerdown', 'keydown', 'touchend']) document.addEventListener(ev, kick, { passive: true });
        }
        if (!S.song) S.song = DEFAULT_SONG;
        await renderSet({ set: 'core', songs: [S.song] }, report);                  // (the sounds of the game and the song of the world the hero is in)
        for (const g of S.lazyWanted) await loadGroup(g, null);                                // (a place that asked for its sounds before the audio was up)
        if (!songMade(S.song)) await loadSongNow(S.song, null);                                // (he has moved to another world while the audio was being made)
        if (!songMade(S.song) && S.song !== DEFAULT_SONG) {                                    // (a song that could not be made must not take the sounds of the game with it: Vale's tune plays instead)
          S.song = DEFAULT_SONG;
          await loadSongNow(S.song, null);
        }
        clearInstrumentCache();
        const core = ['amb_dusk', 'amb_day', ...STINGER_NAMES.map((n) => 'stinger_' + n)];
        S.ready = core.every((k) => S.buffers.has(k)) && songMade(S.song);
        S.failed = !S.ready;
        if (S.ready) for (const g of S.lazyWanted) if (!S.lazyDone.has(g)) loadGroup(g, null);      // (asked for while the last of it was being made)
      } catch (e) {
        S.failed = true;
        S.ready = false;
        warnOnce('init failed', e && e.message);
      }
      if (S.failed) {
        stopWorker();
        // leave nothing half-built behind and allow a later init() (e.g. from another gesture) to retry
        try {
          if (S.ctx && S.ctx.close) S.ctx.close();
        } catch (e) { /* ignore */ }
        S.ctx = null;
        S.buffers.clear();
        S.lazyDone.clear();
        S.songLoading.clear();
        for (const t of S.songBg.values()) t.stop = true;
        S.songBg.clear();
        S.songBgDone.clear();
        S.n = {};
        S.pools.world.length = 0;
        S.pools.ui.length = 0;
      }
      report(1);
    })();
    S.initPromise = p;
    p.then(() => {
      if (S.failed && S.initPromise === p) S.initPromise = null; // a later init() may retry
    });
    return p;
  },

  /**
   * Make the sounds of a place that is not in the start-up set (assets.js LAZY_GROUPS: 'guardian', 'foes'), from the loading bar of that place; onProgress(0..1) as they are made. Before init() it only notes that
   * they are wanted (init() makes them once it has the rest). Idempotent; never rejects. Until they are made, sfx() of their names is a silent no-op.
   */
  load(group, onProgress) {
    if (S.lazyDone.has(group)) return Promise.resolve();
    if (!S.ready) { S.lazyWanted.add(group); return Promise.resolve(); }
    return loadGroup(group, onProgress);
  },

  /**
   * Make the song of a world (songs.js: the id of the world) from the loading bar of that world; onProgress(0..1) as it is made. Before init() it does nothing (init() makes the song
   * of the world the hero is in). Idempotent; never rejects. A song that is already made costs nothing.
   */
  loadSong(id, onProgress) {
    if (!S.ready) return Promise.resolve();
    return loadSongNow(id, onProgress);
  },

  /**
   * The world on screen has changed: this is its song. The music playing crossfades to it (it must have been made with loadSong, or it starts when it is made); before init()
   * it is only noted, and startMusic() plays it. An id with no song plays Vale's tune.
   */
  setSong(id) {
    try {
      id = hasSong(id) ? id : DEFAULT_SONG;
      if (S.song === id) return;
      S.song = id;
      if (S.ready && S.music) switchSong(id);
    } catch (e) { /* ignore */ }
  },

  /** Whether the song of a world can be played (so that loadSong costs nothing): its first colouring is made. */
  hasSong(id) {
    return songMade(id);
  },

  /** Whether both colourings of the song are made (the dawn of a song is made after the world is entered, between the frames). */
  songComplete(id) {
    return songComplete(id);
  },

  /** Resolves when the song is whole (its dawn made and playing, or dropped because the hero moved on); at once for a song that is. Never rejects. */
  async whenSongComplete(id) {
    for (let i = 0; i < 4; i++) {
      const p = S.songLoading.get(id) || S.songBgDone.get(id);
      if (!p) return;
      await p;
    }
  },

  /** context.resume() helper — safe anytime; resolves even when there is no context. */
  resume() {
    return tryResume();
  },

  /** the page is hidden: everything stops sounding until resume() (the game's loop stops with the tab, the music must too) */
  suspend() {
    try { if (S.ctx && S.ctx.state === 'running') return S.ctx.suspend(); } catch { /* nothing to stop */ }
    return Promise.resolve();
  },

  /** Play a one-shot. opts: { vol = 1, pitch = 1 (playback rate), pan = 0 (-1..1), jitter = 0 (+/- pitch fraction) } */
  sfx(name, opts) {
    try {
      if (!S.ready || S.muted) return;
      if (S.ctx.state !== 'running') return void tryResume(); // suspended (no gesture yet): drop stale one-shots instead of queueing a burst
      const o = opts || {};
      if (name === 'footstep') name = ['footstep_a', 'footstep_b', 'footstep_c'][Math.floor(rand() * 3)];
      const buf = S.buffers.get(name);
      if (!buf) return LAZY_NAMES.has(name) ? undefined : warnOnce('unknown sfx', name);       // (a lazy sound that is not made yet is silence)
      playOneShot(name, buf, { vol: Math.max(0, num(o.vol, 1)), pitch: num(o.pitch, 1), pan: num(o.pan, 0), jitter: Math.max(0, num(o.jitter, 0)) });
    } catch (e) { /* never throw into the game loop */ }
  },

  /**
   * Start a seamless loop; returns { set({ vol, pitch, pan }) (smoothed), stop(fadeSec = 0.1) }.
   * Starts at a random offset so several instances never phase-lock.
   */
  loop(name, opts) {
    try {
      if (!S.ready) return NOOP_LOOP;
      const buf = S.buffers.get(name);
      if (!buf) {
        warnOnce('unknown loop', name);
        return NOOP_LOOP;
      }
      const ctx = S.ctx;
      const o = opts || {};
      const trim = trimOf(name);
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      src.playbackRate.value = clamp(num(o.pitch, 1), 0.1, 8);
      const gn = ctx.createGain();
      gn.gain.setValueAtTime(0, now);
      gn.gain.linearRampToValueAtTime(Math.max(0, num(o.vol, 1)) * trim, now + 0.03);
      let pn = null;
      if (ctx.createStereoPanner) {
        pn = ctx.createStereoPanner();
        pn.pan.value = clamp(num(o.pan, 0), -1, 1);
      }
      src.connect(gn);
      if (pn) gn.connect(pn).connect(S.n.sfxBus);
      else gn.connect(S.n.sfxBus);
      src.start(now, rand() * buf.duration);
      let stopped = false;
      return {
        set(p) {
          if (stopped || !p) return;
          try {
            const t = ctx.currentTime;
            if (Number.isFinite(p.vol)) retarget(gn.gain, Math.max(0, p.vol) * trim, t, 0.04);
            if (Number.isFinite(p.pitch)) retarget(src.playbackRate, clamp(p.pitch, 0.1, 8), t, 0.05);
            if (Number.isFinite(p.pan) && pn) retarget(pn.pan, clamp(p.pan, -1, 1), t, 0.04);
          } catch (e) { /* ignore */ }
        },
        stop(fadeSec = 0.1) {
          if (stopped) return;
          stopped = true;
          try {
            const t = ctx.currentTime;
            const f = Math.max(0.005, fadeSec);
            gn.gain.cancelScheduledValues(t);
            gn.gain.setValueAtTime(gn.gain.value, t);
            gn.gain.linearRampToValueAtTime(0, t + f);
            src.stop(t + f + 0.02);
            src.onended = () => {
              try {
                src.disconnect();
                gn.disconnect();
                if (pn) pn.disconnect();
              } catch (e) { /* ignore */ }
            };
          } catch (e) { /* ignore */ }
        },
      };
    } catch (e) {
      return NOOP_LOOP;
    }
  },

  /** Start the song of the world and both ambience beds (sample-aligned), faded in over 1.2 s. */
  startMusic() {
    try {
      if (!S.ready || S.music) return;
      const ctx = S.ctx;
      if (S.fading) {
        killMusicNodes(S.fading, ctx.currentTime); // a previous stopMusic() is still fading out: cut it now
        S.fading = null;
      }
      const t0 = ctx.currentTime + 0.06;
      const m = { srcs: [], gains: {}, song: null };
      for (const name of ['amb_dusk', 'amb_day']) {
        const buf = S.buffers.get(name);
        if (!buf) continue;
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const gn = ctx.createGain();
        gn.gain.value = 0;
        src.connect(gn).connect(S.n.musicMix);
        src.start(t0);
        m.srcs.push(src);
        m.gains[name] = gn;
      }
      S.music = m;
      const id = S.song || DEFAULT_SONG;
      if (songMade(id)) {
        m.song = songNodes(id, t0);
        m.song.out.gain.value = 1;
      }
      const { night, day } = dayGains(S.day);
      const amb = songAmbience(id);
      m.gains.amb_dusk.gain.value = night * AMB_LEVEL * amb.dusk;
      m.gains.amb_day.gain.value = day * AMB_LEVEL * amb.day;
      const mg = S.n.musicMix.gain;
      mg.cancelScheduledValues(ctx.currentTime);
      mg.setValueAtTime(0, ctx.currentTime);
      mg.linearRampToValueAtTime(1, t0 + 1.2);
    } catch (e) { /* ignore */ }
  },

  stopMusic(fadeSec = 1) {
    try {
      const m = S.music;
      if (!m || !S.ctx) return;
      S.music = null;
      const ctx = S.ctx;
      const t = ctx.currentTime;
      const f = Math.max(0.02, fadeSec);
      const mg = S.n.musicMix.gain;
      mg.cancelScheduledValues(t);
      mg.setValueAtTime(mg.value, t);
      mg.linearRampToValueAtTime(0, t + f);
      S.fading = m;
      killMusicNodes(m, t + f + 0.05);
    } catch (e) { /* ignore */ }
  },

  /** 0 = gloaming (moonlit twilight) .. 1 = daybreak (bright sunrise); equal-power crossfade, safe every frame. */
  setDay(t) {
    try {
      t = clamp(Number(t) || 0, 0, 1);
      if (t === S.day && S.dayTimer === 0) return;
      S.day = t;
      if (!S.music) return;
      const now = performance.now();
      if (now - S.dayAt >= 50) {
        S.dayAt = now;
        applyDay();
      } else if (!S.dayTimer) {
        S.dayTimer = setTimeout(() => {
          S.dayTimer = 0;
          S.dayAt = performance.now();
          applyDay();
        }, 50 - (now - S.dayAt));
      }
    } catch (e) { /* ignore */ }
  },

  /** 'lantern' | 'sunrise' | 'complete' | 'gameover' — plays the jingle and ducks the music while it runs. */
  stinger(name) {
    try {
      if (!S.ready) return;
      if (S.ctx.state !== 'running') return void tryResume();
      const buf = S.buffers.get('stinger_' + name);
      if (!buf) return warnOnce('unknown stinger', name);
      const ctx = S.ctx;
      const now = ctx.currentTime;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const rate = stingerRate(S.song || DEFAULT_SONG);                                       // (the jingles are in D: in a world whose key is far from it they are played transposed to it)
      src.playbackRate.value = rate;
      S.stingerRate = src.playbackRate.value;                                                 // (what the node plays at)
      src.connect(S.n.stingerBus);
      src.onended = () => {
        try { src.disconnect(); } catch (e) { /* ignore */ }
      };
      src.start(now);
      const amt = STINGER_DUCK[name] ?? 0.5;
      const span = buf.duration / rate;                                                       // (a jingle played faster ends sooner: the music is lowered for as long as it lasts)
      S.stingerSpan = span;
      const end = Math.max(S.stingerEnd, now + span);
      S.stingerEnd = end;
      const g = S.n.stingerDuck.gain;
      g.cancelScheduledValues(now);
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(1 - amt, now + 0.08);
      g.setValueAtTime(1 - amt, Math.max(now + 0.1, end - 1.2));
      g.linearRampToValueAtTime(1, end + 0.3);
    } catch (e) { /* ignore */ }
  },

  /** Lower the music by `amount` (0..1) for `seconds`, then restore (e.g. while a character speaks). */
  duck(amount = 0.5, seconds = 1) {
    try {
      if (!S.ctx) return;
      const t = S.ctx.currentTime;
      const target = 1 - clamp(Number(amount) || 0, 0, 1);
      const hold = Math.max(0.05, Number(seconds) || 0);
      const g = S.n.userDuck.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(target, t + 0.06);
      g.setValueAtTime(target, t + hold);
      g.linearRampToValueAtTime(1, t + hold + 0.5);
    } catch (e) { /* ignore */ }
  },

  /** Low-pass the whole output (pause menu / underwater feel), smoothly. Menu/dialog sounds bypass it. */
  setMuffled(on) {
    try {
      S.muffled = !!on;
      if (!S.ctx) return;
      S.n.muffle.frequency.setTargetAtTime(S.muffled ? 650 : S.ctx.sampleRate * 0.49, S.ctx.currentTime, 0.08);
    } catch (e) { /* ignore */ }
  },

  /** Any subset of { master, music, sfx }, each 0..1. */
  setVolumes(v) {
    try {
      if (!v) return;
      for (const k of ['master', 'music', 'sfx']) if (v[k] !== undefined) S.vol[k] = clamp(Number(v[k]) || 0, 0, 1);
      if (!S.ctx) return;
      const t = S.ctx.currentTime;
      S.n.musicVol.gain.setTargetAtTime(S.vol.music, t, 0.03);
      S.n.sfxVol.gain.setTargetAtTime(S.vol.sfx, t, 0.03);
      S.n.uiVol.gain.setTargetAtTime(S.vol.sfx, t, 0.03);
      S.n.master.gain.setTargetAtTime(S.muted ? 0 : S.vol.master, t, 0.03);
      S.n.uiMaster.gain.setTargetAtTime(S.muted ? 0 : S.vol.master, t, 0.03);
    } catch (e) { /* ignore */ }
  },

  setMuted(on) {
    try {
      S.muted = !!on;
      if (!S.ctx) return;
      S.n.master.gain.setTargetAtTime(S.muted ? 0 : S.vol.master, S.ctx.currentTime, 0.03);
      S.n.uiMaster.gain.setTargetAtTime(S.muted ? 0 : S.vol.master, S.ctx.currentTime, 0.03);
    } catch (e) { /* ignore */ }
  },

  get muted() {
    return S.muted;
  },
  get ready() {
    return S.ready;
  },

  // ---- additions beyond the required contract (read-only conveniences) ----
  /** Names accepted by sfx() / loop() / stinger(), and the AudioContext (null before init). */
  get sfxNames() {
    return [...SFX_NAMES.filter((n) => !LOOP_NAMES.includes(n)), 'footstep'];
  },
  get loopNames() {
    return [...LOOP_NAMES];
  },
  /** The sfx names that are made by load(), not by init(). */
  get lazyNames() {
    return [...LAZY_NAMES];
  },
  /** The groups load() knows ('guardian', 'foes') and the sfx names each makes. */
  get lazyGroups() {
    return Object.fromEntries(Object.entries(LAZY_GROUPS).map(([k, v]) => [k, [...v]]));
  },
  get stingerNames() {
    return [...STINGER_NAMES];
  },
  /** The worlds that have a song (songs.js), and the song the world on screen wants. */
  get songIds() {
    return [...SONG_IDS];
  },
  get song() {
    return S.song;
  },
  get context() {
    return S.ctx;
  },
  /** Testing hook: graph nodes, live voice count and loaded buffer names. */
  get _debug() {
    const gains = S.music ? Object.fromEntries([...Object.entries(S.music.gains), ...(S.music.song ? Object.entries(S.music.song.gains).map(([k, g]) => ['song_' + k, g]) : [])].map(([k, g]) => [k, g.gain.value])) : null;
    return { worker: workerState(), bufferOf: (k) => S.buffers.get(k), nodes: S.n, voices: S.voices.filter((v) => !v.stolen).length, voicesTotal: S.voices.length, pooled: S.pools.world.length + S.pools.ui.length, buffers: [...S.buffers.keys()], failed: S.failed, gains, day: S.day, song: S.song, playing: S.music && S.music.song ? S.music.song.id : null, songsMade: Object.keys(songsMadeIds()), songsComplete: Object.keys(songsMadeIds()).filter(songComplete), songSources: S.songSrc, stingerRate: S.stingerRate, stingerSpan: S.stingerSpan, songLog: S.songLog.slice(), songTiming: S.music && S.music.song ? { t0: S.music.song.t0, dawn: S.music.song.dawnStart || null, dur: (() => { const b = songBuffers(S.music.song.id); const x = S.buffers.get(b.dusk || b.dawn); return x ? x.duration : 0; })() } : null };
  },
};

export default audio;
