// The words of the cutscenes, on the UI layer and in the UI kit's hand (engine/uikit.js), as in the menus and on the title: the letterbox, the captions of the intro, the credits after the Guardian, and the prompt that
// says how to skip them. Everything is in dp (720 high, `W` wide) and `s` is uiScale: how much bigger the words are drawn where a dp is small (a phone).
import { T, clamp01, ease, txt, rule, prompt, promptWidth, measure } from '../engine/uikit.js';
import { creditsRoll } from './ending.js';

/** the intro's captions: from when to when (seconds of the intro), the words; the first is the name of the place, as a title */
export const CAPTIONS = [
  { from: 0.8, to: 4.4, text: 'GLOAMING VALE', title: true },
  { from: 4.6, to: 8.4, text: 'THE SNUFFERS HAVE STOLEN THE SUNRISE' },
  { from: 8.6, to: 12.4, text: 'RELIGHT THE FIVE BEACON LANTERNS', gold: true },
  { from: 12.6, to: 16, text: 'FOLLOW THE BEAMS OF LIGHT' },
];
const IN = 0.45, OUT = 0.35;

/** how high a letterbox bar is: room for a caption, or for the prompt with a little air round it */
export const barHeight = (s) => Math.round(84 + 20 * (s - 1));

/** the black bars over the top and the foot of a cutscene, `k` of the way in (0..1) */
export function letterbox(c, W, s, k = 1) {
  const h = barHeight(s) * ease(k);
  c.fillStyle = '#000';
  c.fillRect(0, 0, W, h); c.fillRect(0, 720 - h, W, h);
}

/** how to skip it: a prompt in the corner of the top bar (`key` is null on a touch screen); `k`: how much of it is there */
function skip(c, W, s, key, k) {
  if (k <= 0) return;
  const q = 0.8 * s, label = key ? 'SKIP' : 'TAP TO SKIP';
  c.save(); c.globalAlpha *= clamp01(k);
  prompt(c, W - 24 - promptWidth(c, key, label, q), (barHeight(s) - 46 * q) / 2, key, label, { s: q });
  c.restore();
}

/** the intro at time `t`: the bars slide in, one caption after another comes and goes in the lower one */
export function drawIntro(c, t, { W, s, key }) {
  letterbox(c, W, s, t / 0.7);
  for (const q of CAPTIONS) {
    const k = Math.min(ease((t - q.from) / IN), clamp01((q.to - t) / OUT));
    if (t < q.from || k <= 0) continue;
    const mid = 720 - barHeight(s) / 2, size = q.title ? 38 * Math.min(s, 1.5) : 25 * s, track = q.title ? size * 0.22 : 2.2 * s;
    c.save(); c.globalAlpha *= k;
    const max = W - 80 - track * q.text.length;                                          // (txt measures the letters without the air between them)
    const px = txt(c, q.text, W / 2 + track / 2, mid + size * 0.35 - (q.title ? 6 : 0) + (1 - ease((t - q.from) / IN)) * 8, { size, weight: q.title ? 800 : 700, align: 'center', track, max, color: q.title || q.gold ? T.gold0 : T.text, shadow: false });
    if (q.title) rule(c, W / 2, mid + px * 0.35 + 8, 300 * ease((t - q.from - 0.15) / 0.7));
    c.restore();
  }
  skip(c, W, s, key, (t - 1.2) / 0.4);
}

const STYLE = { title: { size: 40, weight: 800, track: 1.5, color: T.gold0 }, head: { size: 24, weight: 700, track: 2.4, color: T.gold0 }, text: { size: 22, weight: 500, track: 1, color: 'rgba(245,247,255,0.94)' } };

/** how big the credits are drawn: as uiScale says, but no line wider than the picture */
export function creditsScale(c, lines, W, s) {
  let widest = 1;
  for (const l of lines) if (l.text) widest = Math.max(widest, measure(c, l.text, STYLE[l.kind].size, STYLE[l.kind].weight, STYLE[l.kind].track));
  return Math.min(s, (W - 64) / widest);
}

/** the credits at time `t`: the lines climb from the lower bar to the upper, fading at both; the last one stops in the middle and stays a moment */
export function drawCredits(c, lines, t, { W, s, key }) {
  const z = creditsScale(c, lines, W, s), bar = barHeight(s), R = creditsRoll(lines, t, z), edge = 70;
  // (the court goes dim behind the words, in a soft column, and the bars stand over it all)
  const dim = clamp01(t / 0.8) * R.out;
  if (dim > 0) {
    const g = c.createLinearGradient(0, 0, W, 0);
    g.addColorStop(0, 'rgba(8,10,24,0)'); g.addColorStop(0.28, `rgba(8,10,24,${0.62 * dim})`); g.addColorStop(0.72, `rgba(8,10,24,${0.62 * dim})`); g.addColorStop(1, 'rgba(8,10,24,0)');
    c.fillStyle = g; c.fillRect(0, 0, W, 720);
  }
  for (const { line, y } of R.lines) {
    const o = STYLE[line.kind];
    if (!o || y < bar || y > 720 - bar + 40) continue;
    const k = Math.min(clamp01((y - bar - 20) / edge), clamp01((720 - bar - y) / edge)) * R.out;
    if (k <= 0) continue;
    c.save(); c.globalAlpha *= k;
    txt(c, line.text, W / 2 + (o.track * z) / 2, y, { size: o.size * z, weight: o.weight, track: o.track * z, align: 'center', color: o.color });
    if (line.kind === 'title') rule(c, W / 2, y + 15 * z, 260 * z, 3);
    c.restore();
  }
  letterbox(c, W, s, t / 0.7);
  skip(c, W, s, key, clamp01((t - 1.6) / 0.4) * R.out);
}
