// Player foley and the player's own voice: footsteps, armour, cloth, roll, flask, breath, grunts.
// Everything is computed here sample by sample. The game never loads this file, only the baked result.

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

// ---------------------------------------------------------------- randomness (seeded: a bake is always the same)
function random(seed) {
  let a = (seed * 2654435761) >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.u = (lo, hi) => lo + (hi - lo) * r();
  r.gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(TAU * r());
  r.oct = (median, spread) => median * Math.pow(2, r.gauss() * spread);
  r.exp = () => -Math.log(1 - r());
  r.sign = () => (r() < 0.5 ? -1 : 1);
  r.pick = (list) => list[(r() * list.length) | 0];
  return r;
}

// piecewise curve from [[t, v], ...]; numbers pass through as constants, functions as they are
function curve(points, shaped = true) {
  if (typeof points === 'function') return points;
  if (typeof points === 'number') return () => points;
  let k = 0;
  return (t) => {
    if (t <= points[0][0]) { k = 0; return points[0][1]; }
    if (k >= points.length - 1 || points[k][0] > t) k = 0;
    while (k < points.length - 1 && points[k + 1][0] <= t) k++;
    if (k >= points.length - 1) return points[points.length - 1][1];
    const [t0, v0] = points[k], [t1, v1] = points[k + 1];
    const x = (t - t0) / (t1 - t0);
    return lerp(v0, v1, shaped ? smooth(x) : x);
  };
}
// one push of a foot / a hand: rises a..b, falls b..c
const push = (t, a, b, c) => (t <= a || t >= c ? 0 : t < b ? smooth((t - a) / (b - a)) : 1 - smooth((t - b) / (c - b)));

// ---------------------------------------------------------------- state variable filter
class Svf {
  constructor(sr) { this.sr = sr; this.a = 0; this.b = 0; }
  set(f, q) {
    const g = Math.tan(Math.PI * clamp(f, 12, this.sr * 0.46) / this.sr);
    this.k = 1 / q; this.g1 = 1 / (1 + g * (g + this.k)); this.g2 = g * this.g1; this.g3 = g * this.g2;
    return this;
  }
  tick(x) {
    const v3 = x - this.b;
    const v1 = this.g1 * this.a + this.g2 * v3;
    const v2 = this.b + this.g2 * this.a + this.g3 * v3;
    this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b;
    this.bp = v1 * this.k; this.lp = v2; this.hp = x - this.k * v1 - v2;
    return this;
  }
}

// ---------------------------------------------------------------- a strip of sound you can paint on
class Strip {
  constructor(sr, seconds, seed) {
    this.sr = sr; this.d = new Float32Array(Math.ceil(sr * seconds)); this.r = random(seed); this.len = seconds;
  }

  // a cloud of tiny cracks: each one is a damped ring at its own pitch. Snow, frost, grit, crackle.
  grains({ from = 0, to = this.len, rate, max, freq, q = 2.2, amp = 1, spread = 1.4 }) {
    const { sr, d, r } = this, rateAt = curve(rate), ampAt = curve(amp);
    let top = max || 0;
    if (!top) for (let i = 0; i <= 200; i++) top = Math.max(top, rateAt(lerp(from, to, i / 200)));
    if (top <= 0) return this;
    let t = from;
    for (;;) {
      t += r.exp() / top;
      if (t >= to) break;
      if (r() * top > rateAt(t)) continue;
      const f = clamp(freq(t), 40, sr * 0.45), tau = q / (Math.PI * f);
      const a = ampAt(t) * Math.pow(Math.min(3.1, r.exp()), spread) * r.sign();   // a few loud cracks, never one freak click
      this.ring(t, f, tau, a, 6);
    }
    return this;
  }

  // one damped sine, starting at zero crossing (no click)
  ring(t, f, tau, a, cut = 7, phase = 0) {
    const { sr, d } = this, i0 = Math.max(0, Math.round(t * sr)), n = Math.min(d.length - i0, Math.ceil(tau * sr * cut));
    if (n <= 2 || f >= sr * 0.48) return this;
    const w = TAU * f / sr, k = Math.exp(-1 / (tau * sr)), c = 2 * Math.cos(w) * k, e = k * k;
    let y1 = Math.sin(phase) * a, y2 = Math.sin(phase - w) * a / k;
    for (let i = 0; i < n; i++) { d[i0 + i] += y1; const y = c * y1 - e * y2; y2 = y1; y1 = y; }
    return this;
  }

  // struck solid thing: partials [ratio or Hz], decays, gains; plus the tick of the contact itself
  strike(t, base, partials, { decay = 0.05, gain = 1, tick = 0.4, detune = 0.01, damp = 0.5 } = {}) {
    const { r } = this;
    for (const [ratio, g = 1, dk = 1] of partials) {
      const f = base * ratio * (1 + r.gauss() * detune);
      this.ring(t + r() * 0.0006, f, decay * dk * Math.pow(ratio, -damp), gain * g * r.u(0.7, 1.2), 7);
    }
    if (tick) this.air({ from: t, to: t + 0.006, env: [[t, 1], [t + 0.0008, 1], [t + 0.005, 0]], freq: base * 2.2, q: 0.6, gain: gain * tick });
    return this;
  }

  // filtered noise with moving pitch and loudness; flutter = irregular beating (cloth)
  air({ from = 0, to = this.len, env = 1, freq = 1000, q = 0.7, type = 'bp', gain = 1, flutter = 0, flutterHz = 40, pink = false }) {
    const { sr, d, r } = this, e = curve(env), fc = curve(freq), i0 = Math.max(0, (from * sr) | 0), i1 = Math.min(d.length, (to * sr) | 0);
    const f1 = new Svf(sr);
    let fl = 0, flTarget = 0, flCount = 0, p0 = 0, p1 = 0, p2 = 0;
    for (let i = i0; i < i1; i++) {
      const t = i / sr;
      if (((i - i0) & 15) === 0) f1.set(fc(t), q);
      let w = r() * 2 - 1;
      if (pink) { p0 = 0.99765 * p0 + w * 0.099046; p1 = 0.963 * p1 + w * 0.2965164; p2 = 0.57 * p2 + w * 1.0526913; w = (p0 + p1 + p2 + w * 0.1848) * 0.35; }
      f1.tick(w);
      let a = e(t) * gain;
      if (flutter) {
        if (--flCount <= 0) { flTarget = r(); flCount = (sr / flutterHz) * r.u(0.5, 1.6); }
        fl += (flTarget - fl) * (flutterHz * 6 / sr);
        a *= 1 - flutter + flutter * fl * 1.7;
      }
      d[i] += a * (type === 'bp' ? f1.bp : type === 'lp' ? f1.lp : f1.hp);
    }
    return this;
  }

  // a body hitting something soft: falling sine with a little grit in its harmonics
  thump({ t = 0, f0 = 95, f1 = 52, fall = 0.03, tau = 0.06, gain = 1, bite = 0.3 }) {
    const { sr, d } = this, i0 = (t * sr) | 0, n = Math.min(d.length - i0, Math.ceil(tau * 8 * sr));
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const x = i / sr, f = f1 + (f0 - f1) * Math.exp(-x / fall);
      ph += TAU * f / sr;
      const a = Math.exp(-x / tau) * Math.min(1, x / 0.002);
      d[i0 + i] += gain * a * (Math.sin(ph) + bite * Math.sin(2 * ph + 0.4) * a + bite * 0.5 * Math.sin(3 * ph) * a * a);
    }
    return this;
  }

  // stick and slip: leather creak, cold snow squeak, cork. A jittery pulse train through a few resonances.
  creak({ from, to, rate, jitter = 0.09, res, env, gain = 1 }) {
    const { sr, r } = this, rt = curve(rate), e = curve(env);
    let t = from;
    while (t < to) {
      const f = rt(t), a = e(t) * gain * r.u(0.55, 1.25);
      if (a > 1e-5) for (const [hz, q, g] of res) this.ring(t, hz * r.oct(1, 0.03), q / (Math.PI * hz), a * g, 6);
      t += (1 / f) * (1 + r.gauss() * jitter);
    }
    return this;
  }

  // a drop or a gulp: bubble whose pitch climbs as it closes
  bubble(t, f, tau, gain, rise = 1.7) {
    const { sr, d } = this, i0 = (t * sr) | 0, n = Math.min(d.length - i0, Math.ceil(tau * 7 * sr));
    let ph = 0;
    for (let i = 0; i < n; i++) {
      const x = i / sr;
      ph += TAU * f * (1 + (rise - 1) * Math.min(1, x / (tau * 2.2))) / sr;
      d[i0 + i] += gain * Math.exp(-x / tau) * Math.min(1, x / 0.0025) * Math.sin(ph);
    }
    return this;
  }

  add(other, gain = 1, at = 0) {
    const i0 = Math.round(at * this.sr), n = Math.min(other.d.length, this.d.length - i0);
    for (let i = Math.max(0, -i0); i < n; i++) this.d[i0 + i] += other.d[i] * gain;
    return this;
  }
  filter(type, f, q = 0.7) {
    const s = new Svf(this.sr), fc = curve(f), d = this.d;
    for (let i = 0; i < d.length; i++) { if ((i & 15) === 0) s.set(fc(i / this.sr), q); s.tick(d[i]); d[i] = type === 'lp' ? s.lp : type === 'hp' ? s.hp : s.bp; }
    return this;
  }
  bell(f, q, db) { // a bump or a dip around f
    const s = new Svf(this.sr).set(f, q), g = Math.pow(10, db / 20) - 1, d = this.d;
    for (let i = 0; i < d.length; i++) { s.tick(d[i]); d[i] += g * s.bp; }
    return this;
  }
  drive(k) { const d = this.d, n = Math.tanh(k); for (let i = 0; i < d.length; i++) d[i] = Math.tanh(d[i] * k) / n; return this; }
  shape(env) { const e = curve(env), d = this.d; for (let i = 0; i < d.length; i++) d[i] *= e(i / this.sr); return this; }
  peak() { let p = 0; for (const v of this.d) p = Math.max(p, Math.abs(v)); return p || 1; }
  done(peak = 0.8, out = 0.02) {
    const { d, sr } = this;
    // remove what no speaker plays, then fade the ends and set the peak
    this.filter('hp', 34, 0.7);
    const nf = Math.min(d.length, (out * sr) | 0), ni = Math.min(d.length, (0.0015 * sr) | 0);
    for (let i = 0; i < nf; i++) d[d.length - 1 - i] *= i / nf;
    for (let i = 0; i < ni; i++) d[i] *= i / ni;
    const g = peak / this.peak();
    for (let i = 0; i < d.length; i++) d[i] *= g;
    return d;
  }
}

// ---------------------------------------------------------------- the ground
// Cold dry snow: thousands of sintered grain bonds snapping while the boot sinks (heel, then toe),
// the dull push of the packed layer under it, and the squeak that very cold snow makes.
function snowPress(s, at, F, { weight = 1, squeak = 0.5, dry = 1, tone = 1 } = {}) {
  const r = s.r, f = (t) => F(t - at), end = Math.min(s.len, at + 0.6);
  s.grains({ from: at, to: end, rate: (t) => 2300 * f(t), max: 2300, freq: () => r.oct(3900 * tone, 0.5), q: 2.0, amp: (t) => 0.125 * dry * f(t) });
  s.grains({ from: at, to: end, rate: (t) => 620 * f(t), max: 620, freq: () => r.oct(1650 * tone, 0.42), q: 2.6, amp: (t) => 0.27 * f(t) });
  s.grains({ from: at, to: end, rate: (t) => 150 * f(t), max: 150, freq: () => r.oct(620 * tone, 0.4), q: 2.4, amp: (t) => 0.24 * f(t) });
  s.air({ from: at, to: end, env: (t) => f(t) * f(t), freq: 1700 * tone, q: 0.5, gain: 0.42, pink: true });
  s.air({ from: at, to: end, env: (t) => f(t), freq: 340 * tone, q: 0.8, gain: 0.25 * weight, pink: true });
  if (squeak > 0) {
    const p = r.u(205, 285) * tone;
    s.creak({ from: at, to: end, rate: (t) => p * (0.8 + 0.5 * f(t)), jitter: 0.07, env: (t) => Math.pow(f(t), 2.2),
      res: [[r.u(950, 1250), 5, 1], [r.u(1750, 2250), 6, 0.7], [r.u(2900, 3500), 6, 0.4]], gain: 0.12 * squeak });
  }
  return s;
}
// loose powder falling back after a hard push
function powder(s, from, seconds, gain = 1) {
  const r = s.r;
  s.grains({ from, to: from + seconds, rate: (t) => 1500 * Math.pow(1 - (t - from) / seconds, 2), max: 1500, freq: () => r.oct(5600, 0.4), q: 1.6, amp: (t) => 0.05 * gain * (1 - (t - from) / seconds) });
  s.air({ from, to: from + seconds, env: (t) => Math.pow(1 - (t - from) / seconds, 2.5) * Math.min(1, (t - from) / 0.02), freq: 4600, q: 0.5, gain: 0.07 * gain });
  return s;
}

function stepSnow(sr, i, pace) {
  const s = new Strip(sr, pace === 0 ? 0.42 : 0.46, 100 + i * 7 + pace * 1000), r = s.r;
  const v = r.u(0.9, 1.12), sq = i % 3 === 0 ? 1 : r.u(0.15, 0.5);
  if (pace === 0) { // walk: heel, roll over the foot, toe
    const a = r.u(0.045, 0.06), b = r.u(0.13, 0.16);
    snowPress(s, 0.004, (t) => 0.95 * push(t, 0, a, 0.13) + 0.72 * push(t, 0.075, b, 0.27), { weight: 0.8, squeak: sq, tone: v });
    s.thump({ t: 0.008, f0: 125, f1: 78, fall: 0.018, tau: 0.019, gain: 0.24 });
    powder(s, 0.2, 0.16, 0.5);
  } else { // run and sprint: one hard bite, then the toe throws snow back
    const k = pace === 2 ? 0.82 : 1;
    snowPress(s, 0.002, (t) => 1.0 * push(t, 0, 0.026 * k, 0.1 * k) + 0.8 * push(t, 0.055 * k, 0.1 * k, 0.2 * k), { weight: 1.2, squeak: sq * 0.7, tone: v * (pace === 2 ? 0.94 : 1) });
    s.thump({ t: 0.004, f0: pace === 2 ? 150 : 140, f1: 78, fall: 0.018, tau: pace === 2 ? 0.026 : 0.021, gain: pace === 2 ? 0.62 : 0.42, bite: 0.5 });
    powder(s, 0.09 * k, pace === 2 ? 0.34 : 0.26, pace === 2 ? 1.5 : 1);
  }
  return s.drive(1.3).done(0.8, 0.04);
}

// Frozen pond under a skin of snow: hard heel, a sheet of ice answering with falling chirps, frost on top
function stepIce(sr, i) {
  const s = new Strip(sr, 0.7, 5200 + i * 13), r = s.r;
  s.strike(0.003, r.u(205, 245), [[1, 1, 1.4], [1.72, 0.7], [2.9, 0.5], [4.6, 0.32], [7.3, 0.2]], { decay: 0.035, gain: 0.5, tick: 0.9 });
  s.thump({ t: 0.002, f0: 150, f1: 84, tau: 0.03, gain: 0.5 });
  snowPress(s, 0.006, (t) => 0.6 * push(t, 0, 0.02, 0.09) + 0.35 * push(t, 0.06, 0.1, 0.17), { weight: 0.3, squeak: 0.2, tone: 1.35 });
  // plate waves: high pitch travels faster through a sheet of ice, so every knock comes back as a falling "piu"
  const chirps = 2 + (i % 2);
  for (let c = 0; c < chirps; c++) {
    const t0 = 0.012 + c * r.u(0.05, 0.085), hi = r.u(2600, 4200) * (1 - c * 0.18), lo = r.u(420, 640), g = 0.16 / (1 + c * 0.9), n = (0.22 * sr) | 0;
    let ph = 0;
    for (let k = 0; k < n && ((t0 * sr) | 0) + k < s.d.length; k++) {
      const x = k / sr, f = lo + (hi - lo) / Math.pow(1 + x * 55, 1.6);
      ph += TAU * f / sr;
      s.d[((t0 * sr) | 0) + k] += g * Math.sin(ph) * Math.min(1, x / 0.0015) * Math.exp(-x / 0.055);
    }
  }
  s.grains({ from: 0.02, to: 0.22, rate: [[0, 380], [0.22, 0]], freq: () => r.oct(6200, 0.35), q: 5, amp: 0.05 });
  return s.done(0.8, 0.05);
}

// ---------------------------------------------------------------- what the player wears
const PLATE = [[1, 1, 1.2], [1.47, 0.8], [2.09, 0.75], [2.56, 0.5], [3.39, 0.4], [4.08, 0.3], [5.2, 0.18]];
const RINGS = [[1, 1], [1.31, 0.8], [1.93, 0.6], [2.44, 0.4]];
const GLASS = [[1, 1, 1.6], [2.32, 0.6], [4.25, 0.35], [6.63, 0.2]];

// buckles, mail, the small lantern on the belt
function rattle(s, from, seconds, { amount = 1, hits = 9, plates = 2, lantern = 0.6 } = {}) {
  const r = s.r;
  for (let k = 0; k < hits; k++) {
    const t = from + Math.pow(r(), 1.4) * seconds, g = amount * Math.pow(r(), 1.3) * (1 - 0.5 * (t - from) / seconds);
    s.strike(t, r.oct(5200, 0.28), RINGS, { decay: r.u(0.008, 0.022), gain: 0.16 * g, tick: 0.5 });
  }
  for (let k = 0; k < plates; k++) {
    const t = from + r() * seconds * 0.7;
    s.strike(t, r.oct(1500, 0.25), PLATE, { decay: r.u(0.018, 0.04), gain: 0.2 * amount * r.u(0.5, 1), tick: 0.7, detune: 0.03 });
    if (r() < 0.6) s.strike(t + r.u(0.012, 0.03), r.oct(1700, 0.25), PLATE, { decay: 0.016, gain: 0.1 * amount, tick: 0.5, detune: 0.03 });
  }
  if (r() < lantern) s.strike(from + r.u(0.01, seconds * 0.6), r.u(2350, 2750), GLASS, { decay: 0.05, gain: 0.07 * amount, tick: 0.2 });
  return s;
}
function leather(s, from, seconds, gain = 1) {
  const r = s.r, p = r.u(70, 120), m = from + seconds * r.u(0.3, 0.6);
  return s.creak({ from, to: from + seconds, rate: [[from, p * 0.7], [m, p * 1.5], [from + seconds, p * 0.8]], jitter: 0.16, env: [[from, 0], [m, 1], [from + seconds, 0]],
    res: [[r.u(430, 560), 6, 1], [r.u(980, 1250), 7, 0.8], [r.u(1800, 2300), 6, 0.35]], gain: 0.13 * gain });
}
// heavy wool cape thrown around: the air it moves, the beat of its folds, the snap at the end
function cloth(s, from, seconds, { gain = 1, bright = 1, snap = 0 } = {}) {
  const r = s.r, m = from + seconds * r.u(0.35, 0.5), end = from + seconds;
  s.air({ from, to: end, env: [[from, 0], [m, 1], [end, 0]], freq: [[from, 420 * bright], [m, 1500 * bright], [end, 620 * bright]], q: 0.7, gain: 0.55 * gain, flutter: 0.65, flutterHz: 26, pink: true });
  s.air({ from, to: end, env: [[from, 0], [m, 1], [end, 0]], freq: [[from, 2600], [m, 4200 * bright], [end, 2400]], q: 0.6, gain: 0.16 * gain, flutter: 0.8, flutterHz: 55 });
  s.air({ from, to: end, env: [[from, 0], [m, 1], [end, 0]], freq: 190, q: 0.8, gain: 0.5 * gain, flutter: 0.4, flutterHz: 14, pink: true });
  if (snap) {
    const t = m + seconds * 0.18;
    s.air({ from: t, to: t + 0.05, env: [[t, 0], [t + 0.004, 1], [t + 0.05, 0]], freq: 1100, q: 0.6, gain: 0.8 * snap });
    s.thump({ t, f0: 190, f1: 110, tau: 0.018, gain: 0.35 * snap });
  }
  return s;
}

// ---------------------------------------------------------------- the player's throat
// Glottal pulses (Klatt) with real roughness -> five moving formants -> the hood around the head
const VOWELS = {
  ah: [760, 1220, 2550, 3500, 4600], uh: [640, 1200, 2480, 3480, 4600], er: [500, 1380, 1850, 3350, 4500],
  oh: [560, 880, 2480, 3400, 4500], eh: [570, 1800, 2580, 3600, 4700], ng: [280, 1050, 2250, 3300, 4400], hh: [600, 1500, 2600, 3600, 4700],
};
function throat(s, { at = 0, dur, f0, voice, breath, vowels, rough: rough0 = 0.2, tilt = 3600, open = 0.56, size = 1, gain = 1 }) {
  const { sr, d, r } = s, pitch = curve(f0), av = curve(voice), ah = curve(breath), n = Math.min(d.length - ((at * sr) | 0), (dur * sr) | 0), i0 = (at * sr) | 0;
  const tracks = [0, 1, 2, 3, 4].map((k) => curve(vowels.map(([t, v]) => [t, VOWELS[v][k] * size])));
  const BW = [95, 110, 150, 220, 300];
  const z1 = new Float64Array(5), z2 = new Float64Array(5), A = new Float64Array(5), B = new Float64Array(5), C = new Float64Array(5);
  let pos = 0, T = sr / pitch(0), amp = 1, pulse = 0, lpv = 0, chaos = 0;
  let wob = 0, wobTo = 0, shiver = 1, shiverTo = 1, wait = 0;
  const kT = 1 - Math.exp(-TAU * tilt / sr);
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    if ((i & 31) === 0) for (let k = 0; k < 5; k++) {
      // wider formants while the throat is wide open and noisy
      const F = tracks[k](t), bw = BW[k] * (1 + 0.6 * ah(t));
      C[k] = -Math.exp(-TAU * bw / sr); B[k] = 2 * Math.exp(-Math.PI * bw / sr) * Math.cos(TAU * F / sr); A[k] = 1 - B[k] - C[k];
    }
    if (pos >= T) { // next pulse: irregular length and force, every second one weaker when the voice breaks
      pos -= T; pulse++;
      const rough = rough0 * (0.55 + 0.75 * clamp(ah(t) * 1.3 - av(t) * 0.4, 0, 1));
      chaos = chaos * 0.6 + r.gauss() * 0.4;
      if (--wait <= 0) { wait = r.u(5, 13); wobTo = r.gauss() * 0.028 * (0.5 + rough); shiverTo = 1 - r() * 0.45 * (0.3 + rough); }
      wob += (wobTo - wob) * 0.25; shiver += (shiverTo - shiver) * 0.35;
      T = (sr / (pitch(t) * (1 + wob))) * (1 + chaos * 0.05 * rough + (pulse & 1 ? 0.035 : -0.035) * rough);
      amp = shiver * (1 - (pulse & 1 ? 0.55 * rough : 0)) * (1 + r.gauss() * 0.22 * rough);
    }
    const oq = open * T;
    let g = 0;
    if (pos < oq) { const x = pos / oq; g = 6.75 * amp * (2 * x - 3 * x * x) * 0.33; }
    pos++;
    const hiss = (r() * 2 - 1) * (0.55 + 0.45 * (pos < oq ? 1 : 0.35));
    let x = g * av(t) + hiss * 0.24 * ah(t) + hiss * 0.1 * rough0 * av(t) * (pos < oq ? 1 : 0.2);
    lpv += (x - lpv) * kT; x = lpv;
    for (let k = 0; k < 5; k++) { const y = A[k] * x + B[k] * z1[k] + C[k] * z2[k]; z2[k] = z1[k]; z1[k] = y; x = y; }
    d[i0 + i] += x * gain;
  }
  return s;
}
// wool hood and a cold night: darker, a little boxy
const hood = (s) => s.bell(520, 1.1, 3).bell(3000, 1.2, -4).filter('lp', 5200, 0.7);

function effort(sr, i, heavy) {
  const s = new Strip(sr, heavy ? 0.62 : 0.4, 900 + i * 17 + (heavy ? 500 : 0)), r = s.r, p = r.u(0.92, 1.1) * (heavy ? 1.06 : 1);
  const v = heavy ? ['uh', 'ah'] : r.pick([['uh', 'er'], ['er', 'uh'], ['oh', 'uh'], ['uh', 'ah']]);
  const on = 0.045, L = heavy ? r.u(0.2, 0.27) : r.u(0.09, 0.14);
  throat(s, { dur: s.len, size: 1.05, rough: heavy ? 0.5 : 0.35, tilt: heavy ? 4200 : 3000,
    f0: [[0, 150 * p], [on + 0.03, (heavy ? 232 : 196) * p], [on + L, 138 * p], [s.len, 100 * p]],
    voice: [[0, 0], [on, 0], [on + 0.012, heavy ? 1 : 0.7], [on + L * 0.6, heavy ? 0.8 : 0.45], [on + L, 0]],
    breath: [[0, 0], [0.02, 0.8], [on + 0.01, 0.45], [on + L, 0.6], [on + L + 0.05, 0.75], [s.len - 0.02, 0]],
    vowels: [[0, 'hh'], [on, v[0]], [on + L, v[1]], [s.len, 'hh']] });
  return hood(s).drive(1.25).done(0.8, 0.05);
}
function hurt(sr, i, heavy) {
  const s = new Strip(sr, heavy ? 0.95 : 0.5, 1700 + i * 23 + (heavy ? 700 : 0)), r = s.r, p = r.u(0.93, 1.1);
  const L = heavy ? r.u(0.34, 0.46) : r.u(0.13, 0.2), on = 0.012;
  const v = heavy ? r.pick([['ah', 'uh', 'er'], ['eh', 'ah', 'uh'], ['uh', 'ah', 'oh']]) : r.pick([['uh', 'er', 'ng'], ['er', 'uh', 'ng'], ['eh', 'uh', 'er'], ['oh', 'uh', 'ng']]);
  throat(s, { dur: s.len, size: 1.05, rough: heavy ? 0.66 : 0.48, tilt: heavy ? 4800 : 3600, open: 0.5,
    f0: [[0, 205 * p], [on + 0.03, (heavy ? 296 : 238) * p], [on + L * 0.5, (heavy ? 226 : 186) * p], [on + L, 124 * p], [s.len, 90 * p]],
    voice: [[0, 0], [on, 0.85], [on + 0.035, 1], [on + L * 0.4, heavy ? 0.55 : 0.6], [on + L * 0.75, 0.22], [on + L, 0]],
    breath: [[0, 0.35], [on + L * 0.4, 0.45], [on + L * 0.8, 0.85], [on + L + 0.12, 0.5], [s.len - 0.03, 0]],
    vowels: [[0, v[0]], [on + L * 0.4, v[1]], [on + L, v[2]], [s.len, 'hh']] });
  // the blow drives the air out of the chest
  s.air({ from: 0, to: 0.09, env: [[0, 1], [0.09, 0]], freq: 900, q: 0.6, gain: 0.03 });
  return hood(s).drive(heavy ? 1.35 : 1.25).done(0.8, 0.06);
}
function deathCry(sr, i) {
  const s = new Strip(sr, 2.3, 2900 + i * 31), r = s.r, p = r.u(0.95, 1.06);
  throat(s, { dur: 1.25, size: 1.05, rough: 0.62, tilt: 4600, open: 0.52,
    f0: [[0, 220 * p], [0.05, 318 * p], [0.22, 286 * p], [0.55, 205 * p], [0.9, 118 * p], [1.25, 70 * p]],
    voice: [[0, 0], [0.014, 0.9], [0.06, 1], [0.2, 0.72], [0.42, 0.46], [0.66, 0.2], [0.9, 0.07], [1.05, 0]],
    breath: [[0, 0.4], [0.3, 0.45], [0.6, 0.85], [0.95, 0.6], [1.2, 0]],
    vowels: [[0, 'uh'], [0.1, 'ah'], [0.5, 'ah'], [0.85, 'uh'], [1.2, 'er']] });
  // the last breath leaves slowly
  throat(s, { at: 1.18, dur: 1.05, size: 1.03, rough: 0.6, tilt: 2600, f0: [[0, 74], [1, 52]],
    voice: [[0, 0], [0.1, 0.12], [0.35, 0.05], [0.5, 0]], breath: [[0, 0], [0.18, 0.75], [0.5, 0.4], [1.03, 0]],
    vowels: [[0, 'er'], [0.4, 'uh'], [1, 'hh']], gain: 0.8 });
  return hood(s).drive(1.3).done(0.8, 0.1);
}

// ---------------------------------------------------------------- the recipes
const recipe = (o) => o;
export const kbps = { 1: 80, 2: 128 };
export const recipes = {
  'player.step.snow': recipe({ n: 8, level: -25, bus: 'player', send: 0.1, prio: 1, pcm: (sr, i) => stepSnow(sr, i, 0) }),
  'player.step.run': recipe({ n: 10, level: -21, bus: 'player', send: 0.13, prio: 0, pcm: (sr, i) => stepSnow(sr, i, 1) }),
  'player.step.sprint': recipe({ n: 8, level: -19, bus: 'player', send: 0.16, prio: 1, pcm: (sr, i) => stepSnow(sr, i, 2) }),
  'player.step.ice': recipe({ n: 6, level: -20, bus: 'player', send: 0.3, prio: 3, pcm: stepIce }),

  // the carved paving where the fight has swept the snow away: iron-shod heel, grit, a scrape of the toe
  'player.step.stone': recipe({ n: 8, level: -21, bus: 'player', send: 0.26, prio: 2, pcm(sr, i) {
    const s = new Strip(sr, 0.4, 5550 + i * 13), r = s.r, toe = r.u(0.075, 0.1), f = r.u(300, 390);
    s.strike(0.002, f, [[1, 1, 1.3], [1.87, 0.8], [3.1, 0.65], [5.3, 0.45], [8.6, 0.3]], { decay: 0.016, gain: 0.8, tick: 1.5, detune: 0.03 });
    s.thump({ t: 0.002, f0: 230, f1: 120, fall: 0.012, tau: 0.02, gain: 0.8, bite: 0.5 });
    s.strike(0.004, r.u(2100, 2700), [[1, 1], [1.6, 0.6], [2.5, 0.4]], { decay: 0.01, gain: 0.22, tick: 0.3 }); // nails
    s.grains({ from: 0.004, to: 0.17, rate: [[0.004, 1700], [0.05, 500], [toe, 1100], [0.17, 0]], freq: () => r.oct(3300, 0.55), q: 2.4, amp: 0.075 });
    s.strike(toe, f * 1.3, [[1, 0.8], [2.1, 0.6], [3.7, 0.4]], { decay: 0.01, gain: 0.35, tick: 1 });
    s.air({ from: toe, to: toe + 0.09, env: [[toe, 0], [toe + 0.015, 1], [toe + 0.09, 0]], freq: [[toe, 2300], [toe + 0.09, 1500]], q: 0.9, gain: 0.16, flutter: 0.5, flutterHz: 90 });
    return s.done(0.8, 0.05);
  } }),
  // what is spilled or melted on the snow, under the boot (layered over a normal step)
  'player.step.wet': recipe({ n: 5, level: -24, bus: 'player', send: 0.08, prio: 5, pcm(sr, i) {
    const s = new Strip(sr, 0.36, 5450 + i * 13), r = s.r, up = r.u(0.11, 0.15);
    s.air({ from: 0, to: 0.13, env: [[0, 0], [0.012, 1], [0.13, 0]], freq: [[0, 1500], [0.13, 520]], q: 0.9, gain: 0.7, flutter: 0.4, flutterHz: 60 });
    for (let k = 0; k < 16; k++) s.bubble(r() * 0.12, r.oct(560, 0.5), r.u(0.006, 0.016), 0.3 * r());
    s.air({ from: up, to: up + 0.12, env: [[up, 0], [up + 0.05, 1], [up + 0.12, 0]], freq: [[up, 600], [up + 0.12, 2300]], q: 1.3, gain: 0.4, flutter: 0.7, flutterHz: 80 }); // the sole lets go
    for (let k = 0; k < 9; k++) s.bubble(up + 0.03 + r() * 0.1, r.oct(1200, 0.5), r.u(0.004, 0.01), 0.2 * r());
    return s.done(0.8, 0.05);
  } }),
  // a full sprint: wind in the hood, the cape cracking behind you
  'player.rush': recipe({ n: 1, level: -27, bus: 'player', send: 0.04, loop: true, prio: 4, pcm(sr) {
    const L = 5, s = new Strip(sr, L, 5900), r = s.r;
    const gust = []; for (let k = 0; k <= 12; k++) gust.push([k * L / 12, r.u(0.6, 1)]); gust[12][1] = gust[0][1];
    s.air({ env: gust, freq: gust.map(([t, v]) => [t, 380 + 420 * v]), q: 0.8, gain: 0.5, pink: true });
    s.air({ env: gust, freq: gust.map(([t, v]) => [t, 1500 + 900 * v]), q: 0.7, gain: 0.12 });
    for (let t = 0.05; t < L - 0.2; t += r.u(0.1, 0.17)) { // folds beating
      const g = r.u(0.35, 1), w = r.u(0.05, 0.1);
      s.air({ from: t, to: t + w, env: [[t, 0], [t + w * 0.25, 1], [t + w, 0]], freq: r.u(500, 1100), q: 0.7, gain: 0.55 * g, pink: true });
      s.thump({ t: t + w * 0.2, f0: 230, f1: 130, tau: 0.012, gain: 0.14 * g });
    }
    return s.done(0.7, 0.01);
  } }),

  'player.armor': recipe({ n: 8, level: -30, bus: 'player', send: 0.1, prio: 2, pcm(sr, i) {
    const s = new Strip(sr, 0.34, 3300 + i * 11);
    rattle(s, 0.004, 0.16, { hits: 7, plates: 1 + (i & 1), lantern: 0.5 });
    if (i % 3 === 0) leather(s, 0.02, 0.12, 0.8);
    return s.filter('hp', 380).done(0.8, 0.04);
  } }),
  'player.cloth': recipe({ n: 5, level: -29, bus: 'player', send: 0.08, prio: 3, pcm(sr, i) {
    const s = new Strip(sr, 0.4, 3500 + i * 11);
    return cloth(s, 0.002, s.r.u(0.24, 0.36), { snap: i % 2 ? 0.35 : 0 }).done(0.7, 0.04);
  } }),
  'player.leather': recipe({ n: 4, level: -31, bus: 'player', send: 0.06, prio: 5, pcm(sr, i) {
    const s = new Strip(sr, 0.4, 3700 + i * 11);
    return leather(s, 0.005, s.r.u(0.16, 0.32), 1).air({ from: 0, to: 0.3, env: [[0, 0], [0.1, 1], [0.3, 0]], freq: 900, q: 0.7, gain: 0.02 }).done(0.7, 0.04);
  } }),

  // the dodge, 0.62 s: cape and push, shoulder into the snow at 0.13, feet back under you at 0.46
  'player.roll': recipe({ n: 5, level: -17, bus: 'player', send: 0.2, prio: 0, pcm(sr, i) {
    const s = new Strip(sr, 0.9, 4100 + i * 19), r = s.r, hit = r.u(0.122, 0.138), foot1 = r.u(0.338, 0.35), foot2 = r.u(0.43, 0.448);
    cloth(s, 0, 0.28, { gain: 1.1, bright: 1.1, snap: 0.5 });
    snowPress(s, 0, (t) => 0.7 * push(t, 0, 0.02, 0.08), { weight: 0.8, squeak: 0 });
    s.thump({ t: hit, f0: 150, f1: 72, fall: 0.022, tau: 0.045, gain: 1.0, bite: 0.5 });
    snowPress(s, hit, (t) => 1.0 * push(t, 0, 0.03, 0.15) + 0.5 * push(t, 0.09, 0.16, 0.26), { weight: 1.5, squeak: 0.25, tone: 0.84 });
    powder(s, hit + 0.03, 0.42, 1.8);
    rattle(s, hit - 0.02, 0.26, { amount: 0.85, hits: 14, plates: 3, lantern: 1 });
    cloth(s, 0.24, 0.26, { gain: 0.65, bright: 0.85 });
    snowPress(s, foot1, (t) => 0.75 * push(t, 0, 0.022, 0.09), { weight: 1.1, squeak: 0.3 });
    snowPress(s, foot2, (t) => 0.95 * push(t, 0, 0.028, 0.11) + 0.4 * push(t, 0.06, 0.11, 0.2), { weight: 1.2, squeak: 0.4 });
    s.thump({ t: foot2 + 0.003, f0: 140, f1: 80, fall: 0.018, tau: 0.024, gain: 0.5 });
    rattle(s, foot2, 0.1, { amount: 0.4, hits: 4, plates: 1, lantern: 0 });
    return s.drive(1.5).done(0.85, 0.08);
  } }),
  'player.backstep': recipe({ n: 4, level: -19, bus: 'player', send: 0.16, prio: 1, pcm(sr, i) {
    const s = new Strip(sr, 0.7, 4300 + i * 19), r = s.r, land = r.u(0.238, 0.25);
    snowPress(s, 0, (t) => push(t, 0, 0.022, 0.09), { weight: 1.1, squeak: 0.3 });
    cloth(s, 0.01, 0.26, { gain: 0.95, bright: 1.15, snap: 0.6 });
    powder(s, 0.04, 0.22, 1);
    snowPress(s, land, (t) => 0.9 * push(t, 0, 0.03, 0.1) + 0.6 * push(t, 0.05, 0.12, 0.26), { weight: 1.2, squeak: 0.5, tone: 0.95 });
    s.thump({ t: land + 0.003, f0: 142, f1: 80, fall: 0.018, tau: 0.024, gain: 0.55 });
    rattle(s, land, 0.12, { amount: 0.55, hits: 7, plates: 1 });
    return s.drive(1.4).done(0.85, 0.06);
  } }),
  // the blow you rolled through goes past your ear, from one side to the other. No reward, just: that was close, and it was you
  'player.dodged': recipe({ n: 4, level: -21, bus: 'player', send: 0.12, ch: 2, prio: 2, pcm(sr, i) {
    const s = new Strip(sr, 0.45, 8600 + i * 19), r = s.r, m = r.u(0.045, 0.06), E = 0.34;   // it goes by at once: the event is the blade already at your ear
    s.air({ from: 0, to: E, env: [[0, 0], [m, 1], [m + 0.09, 0.35], [E, 0]], freq: [[0, 700], [m, 2100], [m + 0.05, 1250], [E, 420]], q: 1.1, gain: 0.9, pink: true });
    s.air({ from: 0, to: E, env: [[0, 0], [m, 1], [E * 0.7, 0]], freq: [[0, 2600], [m, 5200], [E, 1800]], q: 0.8, gain: 0.22, flutter: 0.4, flutterHz: 45 });
    s.air({ from: 0, to: E, env: [[0, 0], [m, 1], [E, 0]], freq: [[0, 210], [m, 330], [E, 150]], q: 1, gain: 0.6, pink: true });
    const d = s.done(0.8, 0.08), L = new Float32Array(d.length), R = new Float32Array(d.length), flip = i % 2;
    for (let k = 0; k < d.length; k++) { const x = smooth(k / sr / (m * 2)) * 1.3 - 0.15, a = clamp(flip ? 1 - x : x, 0.06, 0.94) * Math.PI / 2; L[k] = d[k] * Math.cos(a) * 1.25; R[k] = d[k] * Math.sin(a) * 1.25; }
    return { L, R };
  } }),
  // down, and up again in the same breath: hand in the snow, boots under you, a short clear note for having been awake
  'player.tech': recipe({ n: 3, level: -19, bus: 'player', send: 0.26, prio: 3, pcm(sr, i) {
    const s = new Strip(sr, 0.85, 8700 + i * 19), r = s.r;
    snowPress(s, 0, (t) => push(t, 0, 0.018, 0.09), { weight: 1.2, squeak: 0 });
    s.thump({ t: 0.002, f0: 190, f1: 95, fall: 0.016, tau: 0.03, gain: 0.7, bite: 0.5 });
    cloth(s, 0.02, 0.2, { gain: 1.1, bright: 1.3, snap: 0.8 });
    rattle(s, 0.03, 0.12, { amount: 0.8, hits: 8, plates: 2, lantern: 0 });
    s.strike(0.07, 1174.66, [[1, 0.8, 2.6], [2, 0.35, 1.8], [2.76, 0.4, 1.4]], { decay: 0.12, gain: 0.3, tick: 0.2, detune: 0 });
    s.strike(0.125, 1760, [[1, 0.8, 2.6], [2, 0.3, 1.6], [2.76, 0.3, 1.2]], { decay: 0.13, gain: 0.26, tick: 0.15, detune: 0 });
    return s.drive(1.2).done(0.8, 0.15);
  } }),
  // sliding to a stop out of a sprint or a hard turn
  'player.skid': recipe({ n: 4, level: -21, bus: 'player', send: 0.14, prio: 4, pcm(sr, i) {
    const s = new Strip(sr, 0.62, 4500 + i * 19), L = s.r.u(0.28, 0.4);
    snowPress(s, 0.002, (t) => 0.85 * push(t, 0, 0.05, L) + 0.2 * push(t, 0.02, L * 0.6, L), { weight: 0.9, squeak: 0.6, tone: 1.1 });
    s.air({ from: 0, to: L, env: [[0, 0], [0.04, 1], [L, 0]], freq: [[0, 2600], [L, 1100]], q: 0.7, gain: 0.35 });
    powder(s, 0.08, 0.4, 1.4);
    return s.drive(1.3).done(0.8, 0.06);
  } }),

  // knocked down: chest, armour, snow. Then nothing for a moment.
  'player.fall': recipe({ n: 3, level: -14, bus: 'player', send: 0.3, prio: 2, pcm(sr, i) {
    const s = new Strip(sr, 1.25, 4700 + i * 19), r = s.r, second = r.u(0.17, 0.22);
    s.thump({ t: 0.004, f0: 135, f1: 46, tau: 0.11, gain: 1.2, bite: 0.5 });
    snowPress(s, 0, (t) => 1.1 * push(t, 0, 0.03, 0.2), { weight: 1.9, squeak: 0, tone: 0.72 });
    rattle(s, 0.002, 0.3, { amount: 1.25, hits: 18, plates: 5, lantern: 1 });
    s.thump({ t: second, f0: 118, f1: 52, tau: 0.07, gain: 0.7 });
    snowPress(s, second, (t) => 0.8 * push(t, 0, 0.03, 0.19), { weight: 1.3, squeak: 0.2, tone: 0.85 });
    rattle(s, second, 0.22, { amount: 0.7, hits: 9, plates: 2, lantern: 0 });
    powder(s, 0.05, 0.75, 2.2);
    cloth(s, 0.1, 0.45, { gain: 0.5, bright: 0.8 });
    return s.drive(1.7).done(0.9, 0.1);
  } }),
  'player.getup': recipe({ n: 3, level: -23, bus: 'player', send: 0.1, prio: 4, pcm(sr, i) {
    const s = new Strip(sr, 1.0, 4900 + i * 19), r = s.r;
    snowPress(s, 0.02, (t) => 0.55 * push(t, 0, 0.1, 0.26), { weight: 0.9, squeak: 0.7, tone: 0.9 });
    leather(s, 0.1, 0.24, 1);
    cloth(s, 0.16, 0.42, { gain: 0.6, bright: 0.85 });
    rattle(s, 0.2, 0.4, { amount: 0.6, hits: 11, plates: 2, lantern: 1 });
    snowPress(s, 0.5, (t) => 0.8 * push(t, 0, 0.05, 0.15) + 0.5 * push(t, 0.1, 0.16, 0.26), { weight: 1, squeak: 0.5 });
    s.thump({ t: 0.505, f0: 105, f1: 60, tau: 0.04, gain: 0.35 });
    throat(s, { at: 0.12, dur: 0.6, size: 1.05, rough: 0.7, tilt: 2400, f0: [[0, 118], [0.2, 142], [0.5, 100]], voice: [[0, 0], [0.08, 0.16], [0.26, 0.1], [0.36, 0]], breath: [[0, 0], [0.1, 0.3], [0.5, 0.4], [0.59, 0]], vowels: [[0, 'ng'], [0.25, 'er'], [0.6, 'hh']], gain: 0.7 });
    return s.done(0.8, 0.08);
  } }),

  // both knees into the snow, armour settling
  'player.knees': recipe({ n: 2, level: -18, bus: 'player', send: 0.2, prio: 4, pcm(sr, i) {
    const s = new Strip(sr, 0.8, 5100 + i * 19), r = s.r, two = r.u(0.07, 0.1);
    for (const [t, g] of [[0.003, 1], [two, 0.8]]) {
      s.thump({ t, f0: 165, f1: 82, fall: 0.02, tau: 0.04, gain: 0.8 * g, bite: 0.5 });
      snowPress(s, t, (x) => g * push(x, 0, 0.03, 0.16), { weight: 1.3, squeak: 0.6, tone: 0.86 });
    }
    rattle(s, 0.01, 0.26, { amount: 1, hits: 13, plates: 3, lantern: 1 });
    cloth(s, 0.06, 0.36, { gain: 0.45, bright: 0.8 });
    return s.drive(1.4).done(0.85, 0.08);
  } }),

  // the point goes through the snow and finds the paving under it
  'player.blade.ground': recipe({ n: 4, level: -18, bus: 'player', send: 0.3, prio: 2, pcm(sr, i) {
    const s = new Strip(sr, 1.0, 5250 + i * 19), r = s.r, f = r.u(1090, 1190);
    snowPress(s, 0, (t) => push(t, 0, 0.012, 0.1), { weight: 1, squeak: 0, tone: 1.15 });
    s.air({ from: 0, to: 0.03, env: [[0, 1], [0.03, 0]], freq: 2600, q: 0.6, gain: 0.9 });
    s.strike(0.004, r.u(560, 640), [[1, 1], [1.63, 0.8], [2.41, 0.6], [3.9, 0.4]], { decay: 0.018, gain: 1.1, tick: 1.2 }); // stone
    s.thump({ t: 0.003, f0: 210, f1: 110, fall: 0.014, tau: 0.028, gain: 0.8, bite: 0.5 });
    s.strike(0.005, f, [[1, 0.5, 2.4], [2.76, 1, 2.6], [5.4, 0.75, 2], [8.93, 0.4, 1.4], [13.3, 0.18]], { decay: 0.11, gain: 0.11, tick: 0.4, damp: 0.4 });
    s.strike(0.007, f * 1.006, [[2.76, 0.6, 2.6], [5.4, 0.4, 2]], { decay: 0.12, gain: 0.06, tick: 0, damp: 0.4 });
    s.grains({ from: 0.01, to: 0.16, rate: [[0.01, 1400], [0.16, 0]], freq: () => r.oct(3600, 0.5), q: 3, amp: 0.1 });
    powder(s, 0.03, 0.34, 1.6);
    return s.drive(1.4).done(0.85, 0.15);
  } }),
  // something small set down with care in the snow
  'player.place': recipe({ n: 2, level: -23, bus: 'player', send: 0.14, prio: 5, pcm(sr, i) {
    const s = new Strip(sr, 0.6, 5350 + i * 19), r = s.r;
    snowPress(s, 0.01, (t) => 0.7 * push(t, 0, 0.05, 0.2), { weight: 0.5, squeak: 0.9, tone: 1.2 });
    s.strike(0.03, r.u(1650, 1800), [[1, 1, 1.4], [2.7, 0.5], [5.1, 0.25]], { decay: 0.045, gain: 0.4, tick: 0.6 });
    s.strike(0.12, r.u(1500, 1600), [[1, 0.7, 1.2], [2.7, 0.3]], { decay: 0.03, gain: 0.2, tick: 0.4 });
    cloth(s, 0.12, 0.3, { gain: 0.35 });
    return s.done(0.8, 0.06);
  } }),

  // sword and hands
  'player.guard': recipe({ n: 4, level: -26, bus: 'player', send: 0.15, prio: 3, pcm(sr, i) {
    const s = new Strip(sr, 0.5, 5400 + i * 19), r = s.r;
    cloth(s, 0, 0.16, { gain: 0.5 }); leather(s, 0.03, 0.12, 1.1);
    rattle(s, 0.02, 0.1, { amount: 0.6, hits: 5, plates: 1, lantern: 0.3 });
    s.strike(0.055, r.u(1120, 1240), [[1, 0.8, 2.2], [2.76, 0.7, 2], [5.4, 0.45, 1.5], [8.93, 0.2]], { decay: 0.09, gain: 0.12, tick: 0.5 });
    return s.done(0.8, 0.06);
  } }),
  'player.sword.draw': recipe({ n: 2, level: -19, bus: 'player', send: 0.35, prio: 5, pcm(sr, i) {
    const s = new Strip(sr, 1.7, 5600 + i * 19), r = s.r, L = r.u(0.42, 0.5);
    leather(s, 0, 0.14, 0.9);
    // the edge runs along the throat of the scabbard: grit gets faster and higher
    s.grains({ from: 0.05, to: L, rate: [[0.05, 700], [L, 3600]], freq: (t) => r.oct(lerp(2100, 5200, clamp((t - 0.05) / L, 0, 1)), 0.22), q: 9, amp: [[0.05, 0], [0.12, 0.05], [L, 0.1]] });
    s.air({ from: 0.05, to: L + 0.02, env: [[0.05, 0], [L, 1], [L + 0.02, 0]], freq: [[0.05, 1800], [L, 6800]], q: 2.2, gain: 0.3 });
    s.strike(L, 1180, [[1, 0.6, 3], [2.76, 1, 3], [5.4, 0.8, 2.4], [8.93, 0.45, 1.6], [13.3, 0.2]], { decay: 0.34, gain: 0.3, tick: 0.5, damp: 0.35 });
    s.strike(L + 0.004, 1186, [[2.76, 0.6, 3], [5.4, 0.4, 2]], { decay: 0.4, gain: 0.2, tick: 0, damp: 0.35 }); // slow beating of the blade
    return s.done(0.8, 0.2);
  } }),
  'player.sword.sheathe': recipe({ n: 1, level: -22, bus: 'player', send: 0.25, prio: 7, pcm(sr) {
    const s = new Strip(sr, 1.1, 5800), r = s.r;
    s.grains({ from: 0.02, to: 0.5, rate: [[0.02, 2600], [0.5, 900]], freq: (t) => r.oct(lerp(4600, 1700, t / 0.5), 0.22), q: 7, amp: [[0.02, 0], [0.06, 0.08], [0.5, 0.05]] });
    s.air({ from: 0.02, to: 0.5, env: [[0.02, 0], [0.1, 1], [0.5, 0.3]], freq: [[0, 5200], [0.5, 1500]], q: 1.8, gain: 0.2 });
    s.strike(0.52, 640, PLATE, { decay: 0.05, gain: 0.5, tick: 0.9 }); s.thump({ t: 0.52, f0: 210, f1: 120, tau: 0.03, gain: 0.5 });
    rattle(s, 0.54, 0.2, { amount: 0.5, hits: 5, plates: 1 });
    return s.done(0.8, 0.1);
  } }),

  // cocoa: cork, three warm gulps, and the hearth that opens in your chest
  'player.flask.open': recipe({ n: 3, level: -22, bus: 'player', send: 0.12, prio: 1, pcm(sr, i) {
    const s = new Strip(sr, 0.5, 6100 + i * 19), r = s.r, pop = r.u(0.15, 0.17);
    cloth(s, 0, 0.12, { gain: 0.35 }); s.strike(0.03, r.u(1900, 2100), GLASS, { decay: 0.03, gain: 0.12, tick: 0.4 });
    s.creak({ from: 0.06, to: pop, rate: [[0.06, 90], [pop, 330]], jitter: 0.1, env: [[0.06, 0], [pop, 1]], res: [[780, 6, 1], [1650, 6, 0.6]], gain: 0.12 });
    s.bubble(pop, r.u(430, 480), 0.02, 1.0, 2.1); s.air({ from: pop, to: pop + 0.05, env: [[pop, 1], [pop + 0.05, 0]], freq: 1500, q: 0.8, gain: 0.45 });
    s.ring(pop + 0.001, 196, 0.03, 0.4);
    for (let k = 0; k < 4; k++) s.bubble(pop + 0.06 + k * r.u(0.03, 0.05), r.oct(620, 0.35), 0.014, 0.12);
    return s.done(0.8, 0.05);
  } }),
  'player.flask.gulp': recipe({ n: 4, level: -23, bus: 'player', send: 0.06, prio: 1, pcm(sr, i) {
    const s = new Strip(sr, 0.36, 6300 + i * 19), r = s.r, p = r.u(0.9, 1.15);
    s.bubble(0.012, 150 * p, 0.045, 0.9, 2.3); s.bubble(0.06, 235 * p, 0.03, 0.55, 1.9);
    s.air({ from: 0, to: 0.03, env: [[0, 0], [0.004, 1], [0.03, 0]], freq: 1900, q: 1.2, gain: 0.18 });
    for (let k = 0; k < 7; k++) s.bubble(0.05 + r() * 0.16, r.oct(720 * p, 0.45), r.u(0.008, 0.018), 0.13 * r());
    s.air({ from: 0.02, to: 0.17, env: [[0.02, 0], [0.07, 1], [0.17, 0]], freq: 420, q: 1.1, gain: 0.25, flutter: 0.6, flutterHz: 34, pink: true });
    return s.filter('lp', 3800).done(0.8, 0.05);
  } }),
  'player.flask.sigh': recipe({ n: 3, level: -25, bus: 'player', send: 0.12, prio: 4, pcm(sr, i) {
    const s = new Strip(sr, 0.9, 6500 + i * 19), p = s.r.u(0.94, 1.08);
    throat(s, { dur: 0.88, size: 1.05, rough: 0.15, tilt: 2200, f0: [[0, 158 * p], [0.12, 168 * p], [0.6, 112 * p]], voice: [[0, 0], [0.05, 0.22], [0.25, 0.12], [0.45, 0]], breath: [[0, 0], [0.06, 0.55], [0.3, 0.6], [0.86, 0]], vowels: [[0, 'hh'], [0.1, 'ah'], [0.6, 'uh'], [0.88, 'hh']] });
    return hood(s).done(0.7, 0.1);
  } }),
  // knocked out of your hand: a slap of cocoa into the snow, the flask rolls away
  'player.flask.spill': recipe({ n: 3, level: -19, bus: 'player', send: 0.14, prio: 3, pcm(sr, i) {
    const s = new Strip(sr, 0.95, 6600 + i * 19), r = s.r;
    s.strike(0.004, r.u(1500, 1700), GLASS, { decay: 0.05, gain: 0.5, tick: 0.9 });
    const wet = 0.12;
    s.air({ from: wet, to: wet + 0.3, env: [[wet, 0], [wet + 0.012, 1], [wet + 0.3, 0]], freq: [[wet, 2400], [wet + 0.3, 900]], q: 0.6, gain: 0.7, flutter: 0.5, flutterHz: 70 });
    for (let k = 0; k < 26; k++) s.bubble(wet + Math.pow(r(), 1.5) * 0.34, r.oct(900, 0.6), r.u(0.006, 0.02), 0.3 * r());
    snowPress(s, wet + 0.01, (t) => 0.6 * push(t, 0, 0.02, 0.12), { weight: 0.6, squeak: 0 });
    let t = 0.3; for (let k = 0; k < 4; k++) { s.strike(t, r.u(1180, 1300), GLASS, { decay: 0.035, gain: 0.26 / (1 + k * 0.6), tick: 0.6 }); t += 0.13 - k * 0.02; }
    s.air({ from: wet + 0.1, to: 0.9, env: [[wet + 0.1, 0], [wet + 0.2, 1], [0.9, 0]], freq: 5200, q: 0.8, gain: 0.05 }); // it hisses, it was hot
    return s.done(0.85, 0.08);
  } }),
  'player.flask.empty': recipe({ n: 3, level: -23, bus: 'player', send: 0.12, prio: 4, pcm(sr, i) {
    const s = new Strip(sr, 0.6, 6700 + i * 19), r = s.r;
    cloth(s, 0, 0.12, { gain: 0.35 });
    for (const t of [0.07, 0.19, 0.29]) { s.strike(t, r.u(880, 940), GLASS, { decay: 0.045, gain: 0.35, tick: 0.5 }); s.ring(t, 292, 0.035, 0.3); }
    s.bubble(0.42, 1150, 0.012, 0.25, 1.6);
    return s.done(0.75, 0.05);
  } }),
  'player.flask.away': recipe({ n: 2, level: -28, bus: 'player', send: 0.06, prio: 5, pcm(sr, i) {
    const s = new Strip(sr, 0.36, 6050 + i * 19), r = s.r;
    s.strike(0.01, r.u(1750, 1900), GLASS, { decay: 0.02, gain: 0.3, tick: 0.7 }); s.thump({ t: 0.01, f0: 340, f1: 220, tau: 0.012, gain: 0.35 });
    leather(s, 0.05, 0.12, 0.9); cloth(s, 0.08, 0.2, { gain: 0.4 }); rattle(s, 0.12, 0.08, { amount: 0.4, hits: 4, plates: 0, lantern: 0 });
    return s.done(0.75, 0.05);
  } }),
  // open fifths with a soft third: it warms D minor without leaving it. Hearth crackle inside.
  'player.heal.swell': recipe({ n: 2, level: -18, bus: 'player', send: 0.4, ch: 2, prio: 1, pcm(sr, i) {
    const make = (side) => {
      const s = new Strip(sr, 2.6, 6900 + i * 19 + side * 5), r = s.r, d = s.d;
      const notes = [[146.83, 1, 0], [220, 0.8, 0.03], [293.66, 0.75, 0.06], [440, 0.42, 0.11], [i ? 698.46 : 659.26, 0.24, 0.18], [880, 0.16, 0.24]];
      for (const [f, g, late] of notes) for (const dt of [-0.0016, 0.0019]) {
        const w = TAU * f * (1 + dt * (side ? 1 : -1.13)) / sr, p0 = r() * TAU;
        for (let k = 0; k < d.length; k++) {
          const t = k / sr - late; if (t <= 0) continue;
          const a = g * 0.13 * smooth(t / 0.38) * Math.exp(-Math.max(0, t - 0.4) / 0.62) * (1 + 0.12 * Math.sin(TAU * 4.6 * t + f + side));
          const x = Math.sin(w * k + p0);
          d[k] += a * (x + 0.35 * x * x * x + 0.18 * Math.sin(2 * w * k + p0) * a * 6);
        }
      }
      const scale = [587.33, 698.46, 880, 1174.66, 1318.51, 1760, 2349.32];
      for (let k = 0; k < 11; k++) { const t = 0.12 + Math.pow(r(), 0.8) * 0.95; s.ring(t, r.pick(scale) * (1 + r.gauss() * 0.0015), r.u(0.16, 0.42), 0.055 * r.u(0.4, 1)); }
      s.grains({ from: 0.1, to: 1.9, rate: [[0.1, 5], [0.5, 34], [1.9, 3]], freq: () => r.oct(2100, 0.7), q: 3, amp: 0.05, spread: 1.8 }); // the fire
      s.air({ from: 0, to: 1.6, env: [[0, 0], [0.42, 1], [1.6, 0]], freq: [[0, 300], [0.42, 1300], [1.6, 420]], q: 0.7, gain: 0.09, pink: true, flutter: 0.4, flutterHz: 9 });
      s.thump({ t: 0.3, f0: 98, f1: 73.4, tau: 0.22, gain: 0.28, bite: 0.15 });
      return s;
    };
    const a = make(0), b = make(1);
    return { L: a.done(0.75, 0.5), R: b.done(0.75, 0.5) };
  } }),

  // throat
  'player.effort': recipe({ n: 7, level: -23, bus: 'player', send: 0.14, prio: 1, pcm: (sr, i) => effort(sr, i, false) }),
  'player.effort.heavy': recipe({ n: 5, level: -19, bus: 'player', send: 0.2, prio: 1, pcm: (sr, i) => effort(sr, i, true) }),
  'player.hurt': recipe({ n: 7, level: -19, bus: 'player', send: 0.18, prio: 0, pcm: (sr, i) => hurt(sr, i, false) }),
  'player.hurt.heavy': recipe({ n: 5, level: -16, bus: 'player', send: 0.26, prio: 0, pcm: (sr, i) => hurt(sr, i, true) }),
  'player.death': recipe({ n: 3, level: -15, bus: 'player', send: 0.4, prio: 1, pcm: deathCry }),
  'player.inhale': recipe({ n: 3, level: -27, bus: 'player', send: 0.08, prio: 4, pcm(sr, i) {
    const s = new Strip(sr, 0.42, 7200 + i * 19), L = s.r.u(0.24, 0.32);
    throat(s, { dur: L + 0.04, size: 1.14, rough: 0.2, tilt: 5400, f0: 190, voice: 0, breath: [[0, 0], [0.04, 0.5], [L * 0.8, 1], [L, 0]], vowels: [[0, 'er'], [L, 'eh']] });
    return hood(s).done(0.75, 0.05);
  } }),
  'player.exhausted': recipe({ n: 3, level: -23, bus: 'player', send: 0.1, prio: 2, pcm(sr, i) {
    const s = new Strip(sr, 0.95, 7300 + i * 19), p = s.r.u(0.94, 1.08);
    // a sharp gasp in, and the air falls out again
    throat(s, { dur: 0.34, size: 1.12, rough: 0.3, tilt: 5200, f0: 190, voice: 0, breath: [[0, 0], [0.05, 0.5], [0.25, 0.95], [0.33, 0]], vowels: [[0, 'er'], [0.3, 'eh']] });
    throat(s, { at: 0.38, dur: 0.55, size: 1.05, rough: 0.6, tilt: 2600, f0: [[0, 150 * p], [0.3, 105 * p]], voice: [[0, 0], [0.04, 0.2], [0.18, 0.08], [0.3, 0]], breath: [[0, 0], [0.05, 0.9], [0.25, 0.55], [0.54, 0]], vowels: [[0, 'ah'], [0.3, 'uh'], [0.55, 'hh']] });
    return hood(s).done(0.75, 0.06);
  } }),
  // one breath in, one breath out: played on the rise and fall of the chest you see
  'player.breath.in': recipe({ n: 5, level: -31, bus: 'player', send: 0.04, prio: 3, pcm(sr, i) {
    const L = 0.42, s = new Strip(sr, L + 0.05, 7500 + i * 17), g = s.r.u(0.9, 1.1), m = s.r.u(0.16, 0.24);
    throat(s, { dur: L, size: 1.14 * g, tilt: 5200, rough: 0, f0: 160, voice: 0, breath: [[0, 0], [m, 0.7], [L * 0.8, 0.8], [L - 0.01, 0]], vowels: [[0, 'er'], [L, 'eh']] });
    return hood(s).done(0.6, 0.03);
  } }),
  'player.breath.out': recipe({ n: 5, level: -28, bus: 'player', send: 0.06, prio: 3, pcm(sr, i) {
    const L = 0.62, s = new Strip(sr, L + 0.05, 7600 + i * 17), p = s.r.u(0.92, 1.08);
    throat(s, { dur: L, size: 1.05, tilt: 2700, rough: 0.3, f0: [[0, 128 * p], [0.4, 100 * p]], voice: [[0, 0], [0.06, i % 2 ? 0.09 : 0.03], [0.24, 0]],
      breath: [[0, 0], [0.07, 1], [0.24, 0.6], [L - 0.01, 0]], vowels: [[0, 'ah'], [0.3, 'uh'], [L, 'hh']] });
    return hood(s).done(0.6, 0.04);
  } }),
  // the heart in its two halves (the red pulse on the screen sets the time); tones a laptop speaker can play, not only sub
  'player.heart.lub': recipe({ n: 2, level: -20, bus: 'player', send: 0, prio: 2, pcm(sr, i) {
    const s = new Strip(sr, 0.36, 7700 + i * 19);
    s.thump({ t: 0.003, f0: 128, f1: 74, fall: 0.022, tau: 0.055, gain: 1, bite: 0.9 });
    s.air({ from: 0, to: 0.09, env: [[0, 0], [0.012, 1], [0.09, 0]], freq: 260, q: 1.1, gain: 0.5, pink: true });
    return s.drive(2.2).filter('lp', 700, 0.6).done(0.85, 0.08);
  } }),
  'player.heart.dub': recipe({ n: 2, level: -23, bus: 'player', send: 0, prio: 2, pcm(sr, i) {
    const s = new Strip(sr, 0.3, 7750 + i * 19);
    s.thump({ t: 0.003, f0: 156, f1: 92, fall: 0.016, tau: 0.038, gain: 1, bite: 0.8 });
    s.air({ from: 0, to: 0.06, env: [[0, 0], [0.008, 1], [0.06, 0]], freq: 330, q: 1.1, gain: 0.45, pink: true });
    return s.drive(2).filter('lp', 820, 0.6).done(0.85, 0.06);
  } }),
  // your cloak burns: fat little cracks, a lick of flame
  'player.burn': recipe({ n: 6, level: -23, bus: 'player', send: 0.06, prio: 3, pcm(sr, i) {
    const s = new Strip(sr, 0.42, 8300 + i * 19), r = s.r, m = r.u(0.05, 0.12);
    s.air({ from: 0, to: 0.36, env: [[0, 0], [m, 1], [0.36, 0]], freq: [[0, 420], [m, 900], [0.36, 380]], q: 0.7, gain: 0.55, pink: true, flutter: 0.7, flutterHz: 24 });
    s.grains({ from: 0, to: 0.36, rate: [[0, 200], [m, 900], [0.36, 80]], freq: () => r.oct(5200, 0.5), q: 1.8, amp: 0.1, spread: 1.8 });
    for (let k = 0; k < 5; k++) { const t = r() * 0.3; s.strike(t, r.oct(1500, 0.5), [[1, 1], [1.7, 0.6]], { decay: 0.006, gain: 0.35 * r.u(0.4, 1), tick: 1 }); }
    return s.done(0.8, 0.05);
  } }),
  // his fire on your sword: every cut drags a flame behind it
  'player.blade.fire': recipe({ n: 4, level: -21, bus: 'player', send: 0.12, prio: 2, pcm(sr, i) {
    const E = 0.62, s = new Strip(sr, E + 0.1, 8750 + i * 19), r = s.r, m = r.u(0.085, 0.1);
    s.air({ from: 0, to: E, env: [[0, 0], [m, 1], [m + 0.1, 0.5], [E, 0]], freq: [[0, 260], [m, 720], [E, 230]], q: 0.6, gain: 1, pink: true, flutter: 0.6, flutterHz: 27 });
    s.air({ from: 0.02, to: E, env: [[0.02, 0], [m + 0.02, 1], [E, 0]], freq: [[0, 1300], [m, 2500], [E, 900]], q: 0.7, gain: 0.32, flutter: 0.75, flutterHz: 38 });
    s.grains({ from: 0.04, to: E, rate: [[0.04, 200], [m + 0.05, 700], [E, 40]], freq: () => r.oct(4300, 0.6), q: 2, amp: 0.07, spread: 1.8 });
    return s.drive(1.3).done(0.8, 0.08);
  } }),
  // and what it does where it lands: a short sear, fat and quick
  'player.blade.sear': recipe({ n: 4, level: -20, bus: 'player', send: 0.14, prio: 2, pcm(sr, i) {
    const E = 0.5, s = new Strip(sr, E + 0.1, 8850 + i * 19), r = s.r;
    s.air({ from: 0, to: E, env: [[0, 0], [0.012, 1], [0.12, 0.45], [E, 0]], freq: [[0, 5600], [0.1, 4300], [E, 2700]], q: 0.6, gain: 0.7, flutter: 0.45, flutterHz: 60 });
    s.air({ from: 0, to: 0.3, env: [[0, 0], [0.02, 1], [0.3, 0]], freq: [[0, 850], [0.3, 380]], q: 0.7, gain: 0.7, pink: true, flutter: 0.4, flutterHz: 30 });
    s.grains({ from: 0.01, to: E, rate: [[0.01, 1100], [E, 60]], freq: () => r.oct(3400, 0.7), q: 2.2, amp: [[0, 0.13], [E, 0.03]], spread: 1.8 });
    for (let k = 0; k < 6; k++) s.strike(0.02 + r() * 0.34, r.oct(1300, 0.5), [[1, 1], [1.7, 0.6]], { decay: 0.006, gain: 0.3 * r.u(0.4, 1), tick: 1 });
    return s.drive(1.2).done(0.85, 0.08);
  } }),
  // rolled out in the snow: the hiss of it
  'player.fire.out': recipe({ n: 2, level: -18, bus: 'player', send: 0.2, prio: 3, pcm(sr, i) {
    const s = new Strip(sr, 1.7, 8450 + i * 19), r = s.r;
    s.air({ from: 0, to: 1.65, env: [[0, 0], [0.025, 1], [0.35, 0.5], [1.65, 0]], freq: [[0, 5200], [0.3, 6400], [1.65, 3000]], q: 0.55, gain: 0.8, flutter: 0.35, flutterHz: 34 });
    s.air({ from: 0, to: 0.7, env: [[0, 0], [0.03, 1], [0.7, 0]], freq: [[0, 1400], [0.7, 700]], q: 0.7, gain: 0.45, pink: true });
    s.grains({ from: 0.02, to: 1.3, rate: [[0.02, 900], [1.3, 20]], freq: () => r.oct(3600, 0.7), q: 2, amp: [[0, 0.12], [1.3, 0.03]], spread: 1.7 });
    for (let k = 0; k < 22; k++) s.bubble(0.03 + Math.pow(r(), 1.6) * 0.7, r.oct(780, 0.5), r.u(0.008, 0.02), 0.14 * r());
    return s.done(0.85, 0.2);
  } }),
  // one more scratch in the ice: a fingernail, dry and very close
  'player.scratch': recipe({ n: 4, level: -23, bus: 'player', send: 0.02, prio: 5, pcm(sr, i) {
    const L = 0.225, s = new Strip(sr, 0.32, 8000 + i * 19), r = s.r, f = r.u(2500, 3100);
    const env = [[0, 0], [0.012, 1], [L * 0.7, 0.75], [L, 0]];
    s.creak({ from: 0, to: L, rate: [[0, 260], [L * 0.6, 520], [L, 380]], jitter: 0.12, env, res: [[f, 16, 1], [f * 1.52, 14, 0.6], [f * 2.3, 10, 0.3], [820, 4, 0.35]], gain: 0.4 });
    s.air({ from: 0, to: L, env, freq: [[0, 3200], [L, 4800]], q: 1.2, gain: 0.35, flutter: 0.7, flutterHz: 120 });
    s.grains({ from: 0.01, to: L + 0.05, rate: [[0.01, 900], [L + 0.05, 100]], freq: () => r.oct(5200, 0.4), q: 3, amp: 0.09 });
    s.strike(0.004, r.u(1900, 2300), GLASS, { decay: 0.012, gain: 0.4, tick: 0.8 });
    return s.done(0.8, 0.03);
  } }),
  // stuffed in the sack: burlap against your face, everything outside gone
  'player.sack.struggle': recipe({ n: 5, level: -19, bus: 'player', send: 0.02, prio: 4, pcm(sr, i) {
    const s = new Strip(sr, 0.62, 7900 + i * 19), r = s.r;
    s.thump({ t: 0.01, f0: 150, f1: 70, tau: 0.05, gain: 0.9, bite: 0.5 });
    s.air({ from: 0, to: 0.4, env: [[0, 0], [0.04, 1], [0.4, 0]], freq: [[0, 700], [0.1, 1500], [0.4, 600]], q: 0.8, gain: 0.45, flutter: 0.75, flutterHz: 60 });
    s.grains({ from: 0, to: 0.36, rate: [[0, 900], [0.06, 1500], [0.36, 100]], freq: () => r.oct(2300, 0.4), q: 1.6, amp: 0.05 });
    const v = new Strip(sr, 0.62, 7950 + i * 19), p = v.r.u(0.9, 1.15);
    throat(v, { dur: 0.42, size: 1.05, rough: 0.8, tilt: 3000, f0: [[0, 180 * p], [0.06, 240 * p], [0.3, 160 * p]], voice: [[0, 0], [0.03, 0.9], [0.18, 0.6], [0.3, 0]], breath: [[0, 0.3], [0.2, 0.4], [0.41, 0]], vowels: [[0, 'ng'], [0.12, 'uh'], [0.3, 'ng']] });
    v.filter('lp', 620, 0.8); s.add(v, 0.75 / v.peak());
    return s.filter('lp', 2600, 0.6).done(0.85, 0.06);
  } }),
  'player.lock': recipe({ n: 1, level: -27, bus: 'ui', send: 0.1, prio: 2, pcm(sr) {
    const s = new Strip(sr, 0.4, 8100);
    s.strike(0.002, 1174.66, [[1, 0.7, 1.6], [2, 0.3], [2.76, 0.6], [5.4, 0.3]], { decay: 0.05, gain: 0.6, tick: 0.4, detune: 0 });
    s.strike(0.062, 1760, [[1, 0.8, 2], [2.76, 0.5], [5.4, 0.2]], { decay: 0.07, gain: 0.5, tick: 0.3, detune: 0 });
    return s.done(0.7, 0.05);
  } }),
  'player.unlock': recipe({ n: 1, level: -30, bus: 'ui', send: 0.06, prio: 4, pcm(sr) {
    const s = new Strip(sr, 0.3, 8200);
    s.strike(0.002, 880, [[1, 0.8, 1.4], [2.76, 0.5], [5.4, 0.2]], { decay: 0.045, gain: 0.6, tick: 0.4, detune: 0 });
    return s.done(0.7, 0.05);
  } }),
};
for (const k in recipes) { const x = recipes[k]; x.ch ??= 1; x.loop ??= false; }
