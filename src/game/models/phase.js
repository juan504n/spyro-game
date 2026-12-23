// A turn whose speed changes: the angle is ADDED UP, step by step, never `time * speed`. With `time * speed` a change of speed moves the whole angle by `time * change`: after three minutes of play a foe
// that broke into a run, or a lantern that caught, spun its legs or its ring round a dozen times in a quarter of a second (and the longer the game had run, the more).

/**
 * The angle `key` of the model whose state is `st`, now that its clock reads `t` and it turns at `rate` radians a second. The clock may be the model's own or the game's (one that jumps - another world, a pose
 * set by hand - is not followed: at most a tenth of a second is added at a time).
 */
export function phaseOf(st, key, t, rate) {
  const p = (st.phases || (st.phases = {}))[key] || (st.phases[key] = { a: t * rate, t });
  p.a += Math.max(0, Math.min(0.1, t - p.t)) * rate;
  p.t = t;
  return p.a;
}
