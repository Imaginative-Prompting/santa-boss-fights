// Menu, quill, parchment and end-screen sounds. Baked offline: recipes with pcm(sr, i, rnd) -> samples.
// Everything pitched sits in D minor, the key of the score. Materials: paper, wax, brass, candle flame.

export const kbps = { 1: 80, 2: 128 };

const TAU = Math.PI * 2;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const buf = (sr, s) => new Float32Array(Math.ceil(sr * s));

// Envelope through [time, value] points, eased between them.
function env(points) {
  let k = 0;
  return (t) => {
    while (k < points.length - 2 && t >= points[k + 1][0]) k++;
    while (k > 0 && t < points[k][0]) k--;
    const [t0, a] = points[k], [t1, b] = points[k + 1], u = clamp((t - t0) / (t1 - t0 || 1e-6), 0, 1);
    return a + (b - a) * (b < a ? 1 - (1 - u) ** 2.2 : u);
  };
}
// State variable filter: stable while the cutoff moves. mode: 'lp' 'bp' 'hp'
function svf(sr, mode, q = 0.7) {
  let a = 0, b = 0;
  return (x, f) => {
    const g = Math.tan(Math.PI * clamp(f, 10, sr * 0.45) / sr), k = 1 / q, d = 1 / (1 + g * (g + k));
    const hp = (x - (g + k) * a - b) * d, bp = g * hp + a, lp = g * bp + b;
    a = g * hp + bp; b = g * bp + lp;
    return mode === 'lp' ? lp : mode === 'bp' ? bp * k : hp;
  };
}
// Struck object: partials [freq, decay seconds, gain], a soft mallet so the onset never clicks.
function strike(o, sr, at, partials, gain = 1, soft = 0.0012, rnd = Math.random) {
  const i0 = Math.round(at * sr);
  for (const [f, dec, g] of partials) {
    if (f > sr * 0.42) continue;
    const w = TAU * f / sr, ph = rnd() * 0.6, r = Math.exp(-6.9 / (dec * sr)), n = Math.min(o.length - i0, Math.ceil(dec * sr * 1.1));
    let e = g * gain;
    for (let i = 0; i < n; i++) { o[i0 + i] += Math.sin(w * i + ph) * e * (1 - Math.exp(-i / (soft * sr))); e *= r; }
  }
}
// Church-bell partials: hum, prime, minor third, fifth, octave and the bright rest, each split into a slow beating pair.
const bell = (f, dec, bright = 1) => [[0.5, 1, 0.55], [1, 0.75, 0.8], [1.19, 0.6, 0.55], [1.5, 0.45, 0.35], [2, 0.5, 0.75], [2.52, 0.28, 0.32 * bright], [3.01, 0.22, 0.3 * bright], [4.08, 0.16, 0.2 * bright], [5.36, 0.1, 0.13 * bright], [6.8, 0.07, 0.08 * bright]]
  .flatMap(([r, d, g]) => [[f * r, dec * d, g * 0.6], [f * r * 1.0021 + 0.35, dec * d * 0.93, g * 0.4]]);
const glass = (f, dec) => [[f, dec, 0.8], [f * 2.76, dec * 0.45, 0.32], [f * 5.4, dec * 0.22, 0.16], [f * 8.93, dec * 0.1, 0.07]];

// Paper: thousands of tiny fibre snaps whose rate and size follow the motion, over a breathy rustle.
function paper(o, sr, at, dur, rnd, { amp = 1, motion, bright = 1, snaps = 900, tilt = 0 } = {}) {
  const i0 = Math.round(at * sr), n = Math.min(o.length - i0, Math.round(dur * sr));
  const b1 = svf(sr, 'bp', 1.1), b2 = svf(sr, 'bp', 1.7), b3 = svf(sr, 'hp', 0.7), m = motion ?? ((u) => Math.sin(Math.PI * u) ** 1.3);
  let e = 0, wander = 1, target = 1;
  for (let i = 0; i < n; i++) {
    const u = i / n, v = m(u);
    if (rnd() < 30 / sr) target = 0.45 + rnd() * 1.1;
    wander += (target - wander) * 0.0009;
    if (rnd() < snaps * v / sr) e += (0.25 + rnd() ** 4 * 2.6) * (rnd() < 0.5 ? -1 : 1);
    const crack = e; e *= 0.86;
    const w = rnd() * 2 - 1, src = crack * 0.6 + w * 0.17 * v;
    const f = (1500 + 1500 * v * wander + tilt * u) * bright;
    o[i0 + i] += amp * v * wander * (b1(src, f) * 0.9 + b2(src, f * 2.3) * 0.75 + b3(src, 5200) * 0.16);
  }
}
// Quill on parchment. strokes: [start, length, pressure, speed]. Up-strokes hiss, down-strokes bite and squeak a little.
function quill(o, sr, strokes, rnd, amp = 1) {
  for (const [at, len, press, speed] of strokes) {
    const i0 = Math.round(at * sr), n = Math.min(o.length - i0, Math.round(len * sr));
    const nib = svf(sr, 'bp', 2.4), nib2 = svf(sr, 'bp', 3), desk = svf(sr, 'bp', 1.4), hp = svf(sr, 'hp', 0.7), lp = svf(sr, 'lp', 0.6);
    let e = 0, ph = 0; const base = 1500 + rnd() * 700, sq = 780 + rnd() * 340, drag = 95 + rnd() * 60;
    for (let i = 0; i < n; i++) {
      const u = i / n, v = Math.sin(Math.PI * Math.min(1, u * 1.02)) ** 0.7 * (0.75 + 0.25 * Math.sin(u * 9 + at * 40));
      ph += drag * speed * (0.8 + 0.4 * v) / sr; if (ph > 1) { ph -= 1; e += (0.5 + rnd()) * press; }  // stick-slip of the nib over the fibres
      if (rnd() < 700 * v / sr) e += (rnd() - 0.5) * 1.9;
      const src = e * 0.55 + (rnd() * 2 - 1) * 0.3 * v; e *= 0.8;
      const f = base * (0.75 + 0.6 * v * speed);
      o[i0 + i] += amp * v * (0.35 + 0.65 * press) * lp(hp(nib(src, f) + 0.42 * nib2(src, f * 2.2) + 0.8 * desk(src, 480) + 0.12 * press * v * Math.sin(TAU * sq * (1 + 0.05 * u) * i / sr) * Math.abs(src), 240), 5200);
    }
  }
}
// Breath or flame rush.
function breath(o, sr, at, e, rnd, { f = 700, f2 = f, q = 0.8, amp = 1, flutter = 0 } = {}) {
  const i0 = Math.round(at * sr), end = e[e.length - 1][0], n = Math.min(o.length - i0, Math.round(end * sr)), a = env(e), b = svf(sr, 'bp', q), c = svf(sr, 'bp', q * 1.6); let fl = 0;
  for (let i = 0; i < n; i++) { const t = i / sr, u = t / end; fl += ((rnd() * 2 - 1) - fl) * 0.004; const w = rnd() * 2 - 1, k = f + (f2 - f) * u; o[i0 + i] += amp * a(t) * (1 + flutter * fl * 9) * (b(w, k) + 0.5 * c(w, k * 2.7)); }
}
// Soft body: a falling sine with a knock on top, so that it is heard on small speakers too.
function thump(o, sr, at, f0, f1, dec, amp, rnd, knock = 0.5) {
  const i0 = Math.round(at * sr), n = Math.min(o.length - i0, Math.round(dec * sr * 1.2)), b = svf(sr, 'bp', 1.2), lp = svf(sr, 'lp', 0.7); let ph = 0;
  for (let i = 0; i < n; i++) { const t = i / sr, k = Math.exp(-t / (dec * 0.2)); ph += (f1 + (f0 - f1) * Math.exp(-t / 0.035)) / sr; const a = 1 - Math.exp(-t / 0.0015); o[i0 + i] += amp * a * (Math.sin(TAU * ph) * k + knock * (b(rnd() * 2 - 1, 640) * 1.7 + 0.5 * lp(rnd() * 2 - 1, 2400)) * Math.exp(-t / 0.022)); }
}
// A small dark room, so that close sounds don't float in a void. In place.
function room(o, sr, wet = 0.25, secs = 0.5, damp = 0.45) {
  const taps = [0.0113, 0.0171, 0.0237, 0.0299, 0.0371, 0.0433].map((s) => { const d = Math.round(s * sr); return { b: new Float32Array(d), i: 0, l: 0, g: 10 ** (-3 * s / secs) }; });
  for (let i = 0; i < o.length; i++) { let w = 0; for (const k of taps) { const y = k.b[k.i]; k.l += (y - k.l) * (1 - damp); k.b[k.i] = o[i] + k.l * k.g; k.i = (k.i + 1) % k.b.length; w += y; } o[i] += w * wet / 3; }
}
function finish(o, sr, fadeOut = 0.03) {
  let m = 0, x1 = 0, y1 = 0;
  for (let i = 0; i < o.length; i++) { const y = o[i] - x1 + 0.9975 * y1; x1 = o[i]; y1 = y; o[i] = y; }          // no DC
  for (let i = 0; i < o.length; i++) m = Math.max(m, Math.abs(o[i]));
  const g = m > 0 ? 0.7 / m : 1, fi = Math.round(sr * 0.001), fo = Math.round(sr * fadeOut);
  for (let i = 0; i < o.length; i++) o[i] *= g * Math.min(1, i / fi) * Math.min(1, (o.length - 1 - i) / fo);
  return o;
}
const one = (dur, level, make, more = {}) => ({ dur, level, bus: 'ui', send: 0.12, ch: 1, prio: 3, n: 1, ...more, pcm: (sr, i = 0, rnd = Math.random) => { const o = buf(sr, dur); make(o, sr, i, rnd); return finish(o, sr); } });

export { TAU, hz, clamp, buf, env, svf, strike, bell, glass, paper, breath, thump, room, finish };

const D = 74; // D5
export const recipes = {
  // --- menus ---------------------------------------------------------------------------------------------------------
  // Moving the cursor plucks the score's own scale, so that wandering through a menu sounds like a music box.
  'ui.move': one(0.34, -27, (o, sr, i, rnd) => { paper(o, sr, 0, 0.055, rnd, { amp: 0.5, bright: 1.15 }); strike(o, sr, 0.004, glass(hz(D + [0, 3, 7, 5, 8, 2][i % 6]), 0.22), 0.34, 0.001, rnd); }, { n: 6, prio: 0 }),
  'ui.ok': one(1.1, -20, (o, sr, i, rnd) => { thump(o, sr, 0, 210, 120, 0.12, 0.75, rnd, 0.9); paper(o, sr, 0.006, 0.07, rnd, { amp: 0.4 }); strike(o, sr, 0.02, bell(hz(D), 0.95, 0.8), 0.24, 0.0015, rnd); strike(o, sr, 0.085, bell(hz(D + 7), 0.9, 0.7), 0.2, 0.0015, rnd); room(o, sr, 0.2, 0.5); }, { prio: 0 }),
  'ui.back': one(0.5, -23, (o, sr, i, rnd) => { paper(o, sr, 0, 0.13, rnd, { amp: 0.75, bright: 0.8, motion: (u) => (1 - u) ** 1.2 * Math.min(1, u * 16) }); thump(o, sr, 0.03, 170, 110, 0.1, 0.45, rnd, 0.8); strike(o, sr, 0.03, glass(hz(D - 5), 0.24), 0.2, 0.002, rnd); }, { prio: 0 }),
  'ui.tab': one(0.42, -22, (o, sr, i, rnd) => { paper(o, sr, 0, 0.3, rnd, { amp: 1, snaps: 1300, motion: (u) => Math.sin(Math.PI * u ** 0.7) ** 1.2, tilt: 900 }); thump(o, sr, 0.235, 240, 170, 0.06, 0.35, rnd, 1); }, { n: 3 }),
  'ui.slider': one(0.1, -26, (o, sr, i, rnd) => { strike(o, sr, 0, [[2350 + i * 90, 0.035, 0.6], [4180, 0.022, 0.4], [1240, 0.03, 0.5], [6900, 0.012, 0.25]], 0.8, 0.0004, rnd); }, { n: 4 }),
  'ui.toggle': one(0.22, -22, (o, sr, i, rnd) => { const s = [[1480, 0.05, 0.6], [2960, 0.04, 0.45], [640, 0.05, 0.6], [5120, 0.02, 0.25]]; strike(o, sr, 0, s, 0.55, 0.0005, rnd); strike(o, sr, 0.052, s.map(([f, d, g]) => [f * (i ? 0.84 : 1.19), d * 1.3, g]), 0.85, 0.0005, rnd); }, { n: 2 }),
  'ui.deny': one(0.42, -21, (o, sr, i, rnd) => { thump(o, sr, 0, 190, 98, 0.16, 1, rnd, 1.1); thump(o, sr, 0.1, 160, 88, 0.16, 0.7, rnd, 0.9); }),
  'ui.pause': one(1.5, -21, (o, sr, i, rnd) => { thump(o, sr, 0, 150, 74, 0.34, 0.9, rnd, 1); paper(o, sr, 0.0, 0.16, rnd, { amp: 0.6, bright: 0.7 }); strike(o, sr, 0.02, bell(hz(57), 1.3, 0.5), 0.26, 0.004, rnd); room(o, sr, 0.25, 0.7, 0.6); }, { prio: 1 }),
  'ui.resume': one(0.7, -23, (o, sr, i, rnd) => { paper(o, sr, 0, 0.22, rnd, { amp: 0.8, tilt: 1600, motion: (u) => Math.sin(Math.PI * u ** 1.5) }); strike(o, sr, 0.14, glass(hz(D + 7), 0.4), 0.22, 0.0015, rnd); }, { prio: 1 }),
  // Practice: a kinder sound, D major for once.
  'ui.practice': one(2.4, -20, (o, sr, i, rnd) => { [0, 4, 7, 12].forEach((k, j) => strike(o, sr, 0.09 * j, bell(hz(D + k), 1.7, 0.45), 0.2, 0.002, rnd)); breath(o, sr, 0, [[0, 0], [0.4, 0.5], [1.8, 0]], rnd, { f: 900, f2: 1500, amp: 0.1 }); room(o, sr, 0.3, 1.1, 0.4); }, { send: 0.3 }),

  // --- the list ------------------------------------------------------------------------------------------------------
  'quill.stroke': one(0.3, -25, (o, sr, i, rnd) => { const l = 0.07 + rnd() * 0.13; quill(o, sr, [[0, l, 0.5 + rnd() * 0.5, 0.8 + rnd() * 0.5]], rnd); }, { n: 8, prio: 1 }),
  // Endless handwriting; strokes wrap round, so that the loop has no seam.
  'quill.write': { dur: 5, level: -26, bus: 'ui', send: 0.1, ch: 1, n: 1, loop: true, seamless: true, prio: 2, pcm(sr, i, rnd = Math.random) {
    const L = 5, o = buf(sr, L), big = buf(sr, L + 1), s = []; let t = 0.01;
    while (t < L - 0.02) { const word = 3 + Math.floor(rnd() * 6); for (let k = 0; k < word && t < L - 0.02; k++) { const len = 0.05 + rnd() ** 1.6 * 0.16; s.push([t, len, k % 2 ? 0.95 : 0.45, 0.75 + rnd() * 0.6]); t += len * (0.72 + rnd() * 0.3); } t += 0.07 + rnd() * 0.16; }
    quill(big, sr, s, rnd); for (let j = 0; j < big.length; j++) o[j % o.length] += big[j];
    let m = 0; for (const v of o) m = Math.max(m, Math.abs(v)); for (let j = 0; j < o.length; j++) o[j] *= 0.7 / m; return o;
  } },
  'quill.strike': one(0.55, -19, (o, sr, i, rnd) => { quill(o, sr, [[0, 0.36, 1, 1.7], [0.012, 0.34, 0.9, 1.35]], rnd); paper(o, sr, 0.02, 0.34, rnd, { amp: 0.25 }); }, { n: 3, prio: 1 }),
  'quill.tally': one(0.24, -20, (o, sr, i, rnd) => { quill(o, sr, [[0, 0.12, 1, 1.4]], rnd); thump(o, sr, 0.1, 260, 180, 0.05, 0.12, rnd, 1); }, { n: 5, prio: 1 }),
  'paper.open': one(1.15, -20, (o, sr, i, rnd) => { paper(o, sr, 0, 0.95, rnd, { amp: 1, snaps: 1500, motion: (u) => (Math.sin(Math.PI * u ** 0.6) ** 1.1) * (0.65 + 0.35 * Math.sin(u * 23)), tilt: 700 }); thump(o, sr, 0.82, 150, 105, 0.12, 0.35, rnd, 0.9); }, { prio: 1 }),
  'paper.close': one(0.8, -22, (o, sr, i, rnd) => { paper(o, sr, 0, 0.6, rnd, { amp: 1, snaps: 1500, bright: 0.85, motion: (u) => Math.sin(Math.PI * u ** 1.4) * (0.7 + 0.3 * Math.sin(u * 31)), tilt: -600 }); thump(o, sr, 0.52, 190, 120, 0.1, 0.4, rnd, 1); }),
  'paper.turn': one(0.62, -21, (o, sr, i, rnd) => { paper(o, sr, 0, 0.44, rnd, { amp: 1, snaps: 1100, tilt: 1300, motion: (u) => Math.sin(Math.PI * u) ** 1.6 }); paper(o, sr, 0.36, 0.14, rnd, { amp: 0.8, bright: 0.75 }); }, { n: 2 }),
  'seal.break': one(0.7, -18, (o, sr, i, rnd) => { strike(o, sr, 0, [[1130, 0.05, 0.6], [2470, 0.035, 0.6], [3890, 0.025, 0.5], [620, 0.07, 0.6]], 1, 0.0003, rnd); strike(o, sr, 0.021, [[1520, 0.04, 0.5], [3110, 0.03, 0.4]], 0.7, 0.0003, rnd); for (let k = 0; k < 9; k++) strike(o, sr, 0.05 + rnd() * 0.22, [[1900 + rnd() * 3200, 0.014, 0.5]], 0.35 * rnd(), 0.0003, rnd); paper(o, sr, 0.05, 0.4, rnd, { amp: 0.6 }); }, { prio: 1 }),
  // A new line is written about you. Bad: the hand comes down, a low bell shadowed by its tritone. Good: two small gold bells.
  'list.naughty': one(2.2, -16, (o, sr, i, rnd) => { thump(o, sr, 0, 180, 78, 0.4, 1, rnd, 1.2); strike(o, sr, 0.004, bell(hz([50, 49, 53][i % 3]), 2, 0.9), 0.42, 0.002, rnd); strike(o, sr, 0.03, bell(hz(56), 1.5, 0.5), 0.17, 0.003, rnd); room(o, sr, 0.25, 0.9); }, { n: 3, send: 0.35, prio: 1 }),
  'list.nice': one(2, -18, (o, sr, i, rnd) => { strike(o, sr, 0, bell(hz(81), 1.7, 0.8), 0.3, 0.001, rnd); strike(o, sr, 0.11, bell(hz(86), 1.8, 0.8), 0.32, 0.001, rnd); room(o, sr, 0.25, 0.9, 0.3); }, { send: 0.35, prio: 1 }),

  // --- end screens ---------------------------------------------------------------------------------------------------
  // NAUGHTY: the verdict is stamped. Wood and iron on a table, then the great bell with a sick beating partial.
  'stamp.naughty': one(5.5, -9, (o, sr, i, rnd) => {
    thump(o, sr, 0, 170, 46, 0.9, 1.1, rnd, 2.1); thump(o, sr, 0.024, 320, 150, 0.16, 0.7, rnd, 1.4);
    strike(o, sr, 0, [[212, 0.34, 0.6], [331, 0.28, 0.6], [547, 0.2, 0.6], [913, 0.14, 0.5], [1480, 0.09, 0.42], [2330, 0.05, 0.3]], 1.05, 0.0006, rnd);
    strike(o, sr, 0.01, bell(hz(38), 5.2, 1.5), 0.52, 0.003, rnd); strike(o, sr, 0.01, bell(hz(50), 3.6, 1.3), 0.3, 0.003, rnd); strike(o, sr, 0.01, bell(hz(38) * 1.031, 4.4, 0.9), 0.26, 0.003, rnd); strike(o, sr, 0.012, bell(hz(56), 2.6, 0.7), 0.13, 0.003, rnd);
    paper(o, sr, 0.03, 0.4, rnd, { amp: 0.35 }); room(o, sr, 0.3, 2.2, 0.4);
  }, { send: 0.6, prio: 0 }),
  // NICE: the same hand, gentle this time, and the bells open into D major.
  'stamp.nice': one(6, -12, (o, sr, i, rnd) => {
    thump(o, sr, 0, 150, 70, 0.5, 0.6, rnd, 1.1);
    [[0, 50, 5.4, 0.42], [0.02, 62, 4.6, 0.3], [0.16, 66, 4.2, 0.24], [0.31, 69, 4.2, 0.24], [0.47, 74, 4, 0.26], [0.66, 78, 3.6, 0.2], [0.88, 81, 3.4, 0.18], [1.14, 86, 3.2, 0.16]].forEach(([t, m, d, g]) => strike(o, sr, t, bell(hz(m), d, 0.7), g, 0.002, rnd));
    breath(o, sr, 0.1, [[0, 0], [1.2, 0.5], [4.6, 0]], rnd, { f: 1800, f2: 3600, amp: 0.05 }); room(o, sr, 0.32, 2.4, 0.3);
  }, { send: 0.6, prio: 0 }),
};
