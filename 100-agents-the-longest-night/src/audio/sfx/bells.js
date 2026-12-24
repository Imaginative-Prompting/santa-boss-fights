// The bells of the arena, their chains, and the small bells on the garlands. Baked offline: pcm(sr, i, rnd) -> samples.
// D minor like the score: the four low bells are D F G A (played at rate 1, 1.189, 1.335, 1.498), the great bell answers on D.

export const kbps = { 1: 80, 2: 128 };

const TAU = Math.PI * 2;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

// Struck metal: partials [freq, seconds to silence, gain]. `soft` = seconds the hammer needs to give its energy.
function strike(o, sr, at, partials, gain, soft, rnd) {
  const i0 = Math.round(at * sr);
  for (const [f, dec, g] of partials) {
    if (f > sr * 0.42) continue;
    const w = (TAU * f) / sr, ph = rnd() * 0.7, r = Math.exp(-6.9 / (dec * sr)), n = Math.min(o.length - i0, Math.ceil(dec * sr * 1.1));
    let e = g * gain;
    for (let i = 0; i < n; i++) { o[i0 + i] += Math.sin(w * i + ph) * e * (1 - Math.exp(-i / (soft * sr))); e *= r; }
  }
}
// A cast bell: hum, prime, minor third, fifth, octave and upper partials, each one a slowly beating pair (no bell is perfectly round).
function cast(f, dec, bright, beat, rnd) {
  const parts = [[0.5, 1.15, 0.6], [1, 0.8, 0.8], [1.19, 0.68, 0.62], [1.5, 0.42, 0.3], [2, 0.55, 0.9], [2.52, 0.3, 0.34 * bright], [2.67, 0.27, 0.26 * bright],
    [3.01, 0.24, 0.42 * bright], [4.17, 0.17, 0.32 * bright], [5.43, 0.11, 0.22 * bright], [6.8, 0.08, 0.15 * bright], [8.2, 0.055, 0.1 * bright]];
  const out = [];
  for (const [r, d, g] of parts) {
    const b = beat * (0.6 + 0.8 * rnd()) * (0.5 + r * 0.35);
    out.push([f * r, dec * d, g * 0.6], [f * r + b, dec * d * 0.94, g * 0.42]);
  }
  return out;
}
// The knock of iron on bronze: a few very short clashing partials and a breath of noise.
function clank(o, sr, at, f, amp, dur, rnd) {
  const i0 = Math.round(at * sr), n = Math.round(dur * sr), k = [1, 1.47, 2.09, 2.83, 3.61].map((r) => [f * r * (0.97 + rnd() * 0.06), rnd() * 6]);
  let lp = 0;
  for (let i = 0; i < n && i0 + i < o.length; i++) {
    const t = i / sr, e = Math.exp((-7 * i) / n) * (1 - Math.exp(-i / (0.0006 * sr)));
    let v = 0; for (const [q, p] of k) v += Math.sin(TAU * q * t + p) * 0.3;
    lp += ((rnd() * 2 - 1) - lp) * 0.55;
    o[i0 + i] += amp * e * (v + lp * 0.8);
  }
}
// One round sleigh bell: a pellet rattling in a brass shell.
function pellet(o, sr, at, f, amp, rnd) {
  strike(o, sr, at, [[f, 0.16, 0.7], [f * 1.31, 0.12, 0.5], [f * 1.83, 0.09, 0.42], [f * 2.47, 0.06, 0.3]], amp, 0.0004, rnd);
}
function finish(o, sr, fade = 0.05) {
  let x1 = 0, y1 = 0, m = 1e-6;
  for (let i = 0; i < o.length; i++) { const y = o[i] - x1 + 0.9978 * y1; x1 = o[i]; y1 = y; o[i] = y; if (Math.abs(y) > m) m = Math.abs(y); }
  const fo = Math.round(fade * sr);
  for (let i = 0; i < o.length; i++) o[i] *= (0.75 / m) * Math.min(1, i / 24) * Math.min(1, (o.length - 1 - i) / fo);
  return o;
}
const sound = (dur, level, make, more = {}) => ({
  dur, level, bus: 'world', send: 0.35, ch: 1, prio: 2, n: 1, ...more,
  pcm(sr, i = 0, rnd = Math.random) { const o = new Float32Array(Math.ceil(sr * dur)); make(o, sr, i, rnd); return finish(o, sr, more.fade); },
});

export const recipes = {
  // four tonnes of bronze: a heavy clapper, a hum under the ground, a tierce that takes its time
  'bell.great': sound(7.5, -11, (o, sr, i, rnd) => {
    clank(o, sr, 0, 410, 0.5, 0.07, rnd);
    strike(o, sr, 0.001, cast(hz(50), 7.2, 0.95, 0.42, rnd), 0.6, 0.0035, rnd);
    strike(o, sr, 0.001, cast(hz(38), 7.4, 0.5, 0.3, rnd), 0.34, 0.006, rnd);
    strike(o, sr, 0.001, [[hz(62) * 1.004, 3.2, 0.2], [hz(65), 2.4, 0.13]], 0.6, 0.004, rnd);
  }, { n: 2, prio: 1, send: 0.5, fade: 0.8 }),
  // a bell the size of a bucket, struck with a blade: steel first, then the note
  'bell.low': sound(3.8, -14, (o, sr, i, rnd) => {
    clank(o, sr, 0, 1650, 0.55, 0.05, rnd);
    strike(o, sr, 0.001, cast(hz(62), 3.6, 1.15, 0.9, rnd), 0.6, 0.0012, rnd);
  }, { n: 2, prio: 1, send: 0.45, fade: 0.4 }),
  'bell.high': sound(2.6, -23, (o, sr, i, rnd) => {
    strike(o, sr, 0, cast(hz([74, 77, 81][i % 3]), 2.4, 0.7, 1.3, rnd), 0.5, 0.0022, rnd);
  }, { n: 3, send: 0.6, fade: 0.3 }),
  // a garland comes down: bells, needles, small ice
  'bell.jingle': sound(1.5, -18, (o, sr, i, rnd) => {
    for (let k = 0; k < 34; k++) { const t = 1.25 * rnd() ** 1.7; pellet(o, sr, t, 2300 + rnd() * 1900, 0.35 * (1 - t * 0.6) * (0.4 + rnd()), rnd); }
    let a = 0, b = 0;
    for (let n = 0; n < sr * 0.9; n++) { const t = n / sr, w = rnd() * 2 - 1; a += (w - a) * 0.5; b += (a - b) * 0.12; o[n] += (a - b) * 0.16 * Math.exp(-t * 4) * (1 - Math.exp(-t * 60)); }
  }, { n: 3, send: 0.3 }),
  // links running against each other
  'chain.rattle': sound(1.7, -21, (o, sr, i, rnd) => {
    let t = 0;
    for (let k = 0; k < 19; k++) {
      const f = 900 + rnd() * 1500;
      strike(o, sr, t, [[f, 0.09, 0.6], [f * 1.62, 0.07, 0.5], [f * 2.71, 0.045, 0.4], [f * 4.1, 0.03, 0.25]], 0.5 * (1 - (k / 19) * 0.75) * (0.5 + rnd() * 0.5), 0.0003, rnd);
      t += 0.018 + rnd() * 0.055 + k * 0.0022;
    }
  }, { n: 3, send: 0.25 }),
};
