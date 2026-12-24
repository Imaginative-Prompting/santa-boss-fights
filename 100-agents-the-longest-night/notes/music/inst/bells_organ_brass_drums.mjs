// Bells, organ, brass and percussion of the orchestra, synthesised sample by sample. Our own code, no samples.
//
// Every export is an instrument:  fn(sr, midi, durSec, vel, opts) -> {L, R}   onset at sample 0, tail included, dry,
// peak about 0.5 at vel 1. Left and right are two performances of the same note, so sections are wide.
// opts.seed changes the performance (detune, timing, stick position); without it every note picks its own.

const TAU = Math.PI * 2;

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

function rng(seed = 1) {
  let s = (Math.imul((seed | 0) + 0x9e3779b9, 0x85ebca6b) ^ 0x5bd1e995) >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const buffer = (sr, sec) => new Float32Array(Math.max(1, Math.ceil(sr * sec)));

// ---------------------------------------------------------------- building blocks

// one decaying mode of a struck object (two-pole resonator, 2 multiplications a sample)
function ring(out, sr, f, amp, tau, t0 = 0, ph = 0, att = 0) {
  if (!(f > 0) || f >= sr * 0.46 || amp === 0) return;
  const i0 = Math.round(t0 * sr);
  const w = (TAU * f) / sr, r = Math.exp(-1 / (tau * sr));
  const c = 2 * r * Math.cos(w), r2 = r * r;
  let y1 = (amp * Math.sin(ph - w)) / r, y2 = (amp * Math.sin(ph - 2 * w)) / r2;
  const end = Math.min(out.length, i0 + Math.ceil(tau * sr * 9));
  const a = Math.max(0, Math.round(att * sr));
  let i = i0;
  for (const aEnd = Math.min(end, i0 + a); i < aEnd; i++) {
    const y = c * y1 - r2 * y2; y2 = y1; y1 = y;
    const g = (i - i0) / a;
    out[i] += y * g * g * (3 - 2 * g);
  }
  for (; i < end; i++) {
    const y = c * y1 - r2 * y2; y2 = y1; y1 = y;
    out[i] += y;
  }
}

// a mode whose pitch falls as the skin relaxes: f(t) = f * (1 + drop * e^(-t/dropTau))
function skin(out, sr, f, amp, tau, drop, dropTau, t0 = 0, ph = 0) {
  if (f >= sr * 0.46) return;
  const i0 = Math.round(t0 * sr), end = Math.min(out.length, i0 + Math.ceil(tau * sr * 8));
  let p = ph, e = amp, d = drop, on = 0;
  const de = Math.exp(-1 / (tau * sr)), dd = Math.exp(-1 / (dropTau * sr)), w = (TAU * f) / sr, da = 1 / (0.0016 * sr);
  for (let i = i0; i < end; i++) {
    if (on < 1) on = Math.min(1, on + da);
    out[i] += Math.sin(p) * e * on;
    p += w * (1 + d);
    e *= de; d *= dd;
  }
}

function biquad(type, sr, f, q) {
  const w = (TAU * clamp(f, 10, sr * 0.45)) / sr, cs = Math.cos(w), al = Math.sin(w) / (2 * q);
  let b0, b1, b2;
  if (type === 'lp') { b1 = 1 - cs; b0 = b2 = b1 / 2; }
  else if (type === 'hp') { b1 = -(1 + cs); b0 = b2 = -b1 / 2; }
  else { b0 = al; b1 = 0; b2 = -al; }
  const a0 = 1 + al;
  return [b0 / a0, b1 / a0, b2 / a0, (-2 * cs) / a0, (1 - al) / a0];
}

function filter(buf, sr, type, f, q = 0.707) {
  const [b0, b1, b2, a1, a2] = biquad(type, sr, f, q);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < buf.length; i++) {
    const x = buf[i], y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    buf[i] = y;
  }
  return buf;
}

// filtered noise with an attack and an exponential decay
function noise(out, sr, R, amp, att, tau, type, f, q = 0.707, t0 = 0) {
  const [b0, b1, b2, a1, a2] = biquad(type, sr, f, q);
  const i0 = Math.round(t0 * sr), A = Math.max(1, att * sr);
  const end = Math.min(out.length, i0 + Math.ceil(A + tau * sr * 8));
  const d = Math.exp(-1 / (tau * sr));
  let e = amp, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = i0; i < end; i++) {
    const k = i - i0, x = R() * 2 - 1;
    const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    if (k < A) out[i] += y * amp * (k / A);
    else { out[i] += y * e; e *= d; }
  }
}

// silence at the very end, so a cut tail never clicks
function fadeOut(out, sr, sec = 0.03) {
  const n = Math.min(out.length, Math.round(sec * sr)), L = out.length;
  for (let i = 0; i < n; i++) out[L - 1 - i] *= i / n;
  return out;
}

// gentle tape-like saturation, unity gain for small signals
function drive(out, amt, bias = 0) {
  const g = 1 + amt, z = Math.tanh(bias), n = 1 / (g * (1 - z * z));
  for (let i = 0; i < out.length; i++) out[i] = (Math.tanh(out[i] * g + bias) - z) * n;
  return out;
}

function gain(out, g) { for (let i = 0; i < out.length; i++) out[i] *= g; return out; }

// strikes are softer mallets at low velocity: the contact time takes the top off
const mallet = (f, vel, hard) => Math.exp(-Math.pow(f / (hard * (0.35 + 0.95 * vel)), 1.4));

// ---------------------------------------------------------------- bells

// orchestral chimes: modes of a free tube; we hear the pitch the 4th, 5th and 6th modes imply
const TUBE = [[0.2239, 0.06, 7], [0.617, 0.16, 6.5], [1.21, 0.30, 5.6], [2, 1, 4.6], [2.99, 0.86, 3.6], [4.17, 0.62, 2.7],
  [5.55, 0.40, 1.9], [7.13, 0.25, 1.3], [8.91, 0.15, 0.9], [10.89, 0.09, 0.6], [13.06, 0.05, 0.4]];
function tubularBell1(sr, midi, dur = 4, vel = 0.8, o = {}) {
  const R = rng(o.seed || midi), f0 = mtof(midi), out = buffer(sr, Math.min(o.tail || 7, dur + 5));
  const k = Math.pow(330 / f0, 0.35);
  for (const [r, a, t] of TUBE) {
    const f = f0 * r, amp = 0.17 * vel * a * mallet(f, vel, 5200), beat = 0.12 + R() * 0.5;
    ring(out, sr, f - beat, amp * 0.62, t * k * 0.85, 0, R() * 6.28, 0.001);
    ring(out, sr, f + beat, amp * 0.42, t * k * 0.7, 0, R() * 6.28, 0.001);
  }
  noise(out, sr, R, 0.10 * vel * vel, 0.0005, 0.007, 'bp', 2600 + 1500 * vel, 0.9);
  noise(out, sr, R, 0.05 * vel, 0.001, 0.02, 'bp', 420, 1.2);
  if (o.damp) damp(out, sr, dur, 0.18);
  return fadeOut(out, sr, 0.25);
}

// a cast church bell: hum, prime, minor tierce, quint, nominal ... midi is the strike note
const CAST = [[0.5, 0.42, 1], [1, 0.62, 0.62], [1.198, 0.74, 0.5], [1.5, 0.28, 0.32], [2, 1, 0.34], [2.51, 0.36, 0.2], [2.66, 0.28, 0.18],
  [3.01, 0.52, 0.17], [4.17, 0.4, 0.12], [5.43, 0.26, 0.085], [6.8, 0.17, 0.06], [8.2, 0.13, 0.045], [9.7, 0.11, 0.035], [11.3, 0.10, 0.028],
  [13.1, 0.09, 0.022], [15.0, 0.085, 0.018], [17.1, 0.075, 0.015], [19.4, 0.07, 0.012], [21.9, 0.06, 0.010], [24.6, 0.052, 0.008], [27.5, 0.045, 0.007], [31.2, 0.036, 0.006], [35.4, 0.03, 0.005]];
function churchBell1(sr, midi, dur = 8, vel = 0.9, o = {}) {
  const R = rng(o.seed || midi * 3), f0 = mtof(midi), out = buffer(sr, Math.min(o.tail || 14, dur + 8));
  const T = 11 * Math.pow(110 / f0, 0.45);
  for (const [r, a, t] of CAST) {
    const f = f0 * r, amp = 0.145 * vel * a * mallet(f, vel, 3400 + f0 * 3), beat = (0.18 + R() * 0.5) * (r < 1 ? 0.5 : 1);
    ring(out, sr, f - beat, amp * 0.6, T * t, 0, R() * 6.28, 0.0015);
    ring(out, sr, f + beat, amp * 0.46, T * t * 0.86, 0, R() * 6.28, 0.0015);
  }
  noise(out, sr, R, 0.20 * vel * vel, 0.0006, 0.012, 'bp', 1500 + 1800 * vel, 0.7);
  noise(out, sr, R, 0.22 * vel, 0.002, 0.05, 'lp', f0 * 3, 0.8);
  return fadeOut(out, sr, 0.6);
}

// a strap of sleigh bells: forty little brass bells, each with its own pitch, shaken once
function sleighBell1(sr, midi = 84, dur = 0.25, vel = 0.7, o = {}) {
  const R = rng(o.seed || 5), out = buffer(sr, dur + 0.7);
  const base = mtof(midi) / mtof(84), N = Math.round(26 + 46 * vel);
  for (let n = 0; n < N; n++) {
    const t = n < N * 0.34 ? R() * 0.018 : Math.pow(R(), 1.7) * (dur + 0.09);
    const f = (2150 + 2500 * R()) * base, a = 0.03 * vel * (0.3 + R()) * Math.exp(-t * 4.5 / (dur + 0.1));
    const tau = 0.05 + 0.10 * R();
    ring(out, sr, f, a, tau * 1.5, t, 0);
    ring(out, sr, f * 1.52, a * 0.8, tau, t, 0);
    ring(out, sr, f * 2.27, a * 0.62, tau * 0.7, t, 0);
    ring(out, sr, f * 3.1, a * 0.36, tau * 0.45, t, 0);
  }
  noise(out, sr, R, 0.045 * vel, 0.002, 0.05 + dur * 0.12, 'hp', 7200, 0.8);
  return fadeOut(out, sr);
}

function celesta1(sr, midi, dur = 1, vel = 0.7, o = {}) {
  const R = rng(o.seed || midi), f = mtof(midi) * (1 + (R() - 0.5) * 0.0012), out = buffer(sr, Math.min(dur + 1.6, 4)), T = 1.25 * Math.pow(523 / f, 0.5);
  ring(out, sr, f, 0.26 * vel, T, 0, 0);
  ring(out, sr, f * 1.0013, 0.10 * vel, T * 0.8, 0, 1);
  ring(out, sr, f * 2.003, 0.035 * vel, T * 0.5, 0, 0);
  ring(out, sr, f * 4.02, 0.085 * vel * (0.4 + vel), T * 0.22, 0, 0);
  ring(out, sr, f * 6.7, 0.03 * vel * vel, T * 0.08, 0, 0);
  noise(out, sr, R, 0.05 * vel, 0.0008, 0.012, 'bp', 900, 1.4);
  damp(out, sr, Math.max(dur, 0.25), 0.28);
  return fadeOut(out, sr);
}

// the tines of a music box: clamped-free bars, a pluck, and the wood of the box
function musicBox1(sr, midi, dur = 2, vel = 0.7, o = {}) {
  const R = rng(o.seed || midi * 7), f = mtof(midi) * Math.pow(2, ((R() - 0.5) * 7) / 1200), out = buffer(sr, 3.6);
  const T = 1.05 * Math.pow(880 / f, 0.55);
  ring(out, sr, f, 0.23 * vel, T, 0, 0);
  ring(out, sr, f * 1.0016, 0.10 * vel, T * 0.75, 0, 2);
  ring(out, sr, f * 2.0, 0.05 * vel, T * 0.55, 0, 0);
  ring(out, sr, f * 3.01, 0.022 * vel, T * 0.3, 0, 0);
  ring(out, sr, f * 6.267, 0.075 * vel, T * 0.13, 0, 0);
  ring(out, sr, f * 17.55, 0.022 * vel, 0.03, 0, 0);
  noise(out, sr, R, 0.035 * vel, 0.0003, 0.004, 'hp', 5200, 0.8);
  ring(out, sr, 212, 0.022 * vel, 0.05, 0, 0); ring(out, sr, 341, 0.014 * vel, 0.035, 0, 0);
  return fadeOut(out, sr, 0.2);
}

function glock1(sr, midi, dur = 1, vel = 0.7, o = {}) {
  const R = rng(o.seed || midi), f = mtof(midi) * (1 + (R() - 0.5) * 0.0012), out = buffer(sr, 3), T = 1.5 * Math.pow(1046 / f, 0.6);
  [[1, 0.2, 1], [2.756, 0.10, 0.4], [5.404, 0.06, 0.17], [8.933, 0.03, 0.08]].forEach(([r, a, t]) =>
    ring(out, sr, f * r, a * vel * mallet(f * r, vel, 14000), T * t, 0, 0));
  noise(out, sr, R, 0.05 * vel, 0.0003, 0.004, 'hp', 4000, 0.8);
  return fadeOut(out, sr, 0.2);
}

// stop a ringing note at time t with a soft felt
function damp(out, sr, t, rel) {
  const i0 = Math.round(t * sr), k = Math.exp(-1 / (rel * 0.33 * sr));
  let g = 1;
  for (let i = i0; i < out.length; i++) { g *= k; out[i] *= g; }
}

// ---------------------------------------------------------------- wavetables for sustained sounds

const TS = 4096;
const cache = new Map();

function table(h, disp = 0.37) {
  const t = new Float64Array(TS + 1);
  for (let k = 1; k < h.length; k++) {
    const a = h[k];
    if (!a) continue;
    const w = (TAU * k) / TS, c = 2 * Math.cos(w), ph = k * k * disp;
    let y1 = Math.sin(ph - w), y2 = Math.sin(ph - 2 * w);
    for (let i = 0; i <= TS; i++) { const y = c * y1 - y2; y2 = y1; y1 = y; t[i] += y * a; }
  }
  return Float32Array.from(t);
}

function memo(key, make) {
  let v = cache.get(key);
  if (!v) { v = make(); cache.set(key, v); if (cache.size > 700) cache.delete(cache.keys().next().value); }
  return v;
}

// ---------------------------------------------------------------- organ

// stops: [pitch as a multiple of the key, level, harmonics]
const principal = [0, 1, 0.52, 0.3, 0.17, 0.11, 0.06, 0.035, 0.02, 0.012];
const flute = [0, 1, 0.07, 0.16, 0.02, 0.035, 0.008];
const string = [0, 1, 0.72, 0.6, 0.45, 0.34, 0.25, 0.18, 0.13, 0.09, 0.06, 0.04, 0.025];
const reed = (() => { const h = [0]; for (let k = 1; k <= 36; k++) h[k] = Math.pow(k, -0.62) * Math.exp(-Math.pow(k / 17, 2)) * (k === 1 ? 0.7 : 1); return h; })();
const mixture = [0, 1, 0.32, 0.12, 0.05];
const STOPS = {
  flutes: [[1, 1, flute], [2, 0.45, flute], [0.5, 0.35, flute]],
  principals: [[1, 0.9, principal], [2, 0.6, principal], [3, 0.22, flute], [4, 0.32, principal]],
  plenum: [[0.5, 0.55, principal], [1, 0.9, principal], [2, 0.62, principal], [3, 0.26, principal], [4, 0.42, principal],
    [6, 0.24, mixture], [8, 0.22, mixture], [12, 0.12, mixture], [1, 0.34, reed]],
  reeds: [[1, 0.8, reed], [0.5, 0.6, reed], [2, 0.35, reed], [1, 0.6, principal], [4, 0.25, principal], [6, 0.16, mixture], [8, 0.14, mixture]],
  strings: [[1, 0.8, string], [1.0035, 0.7, string], [0.5, 0.3, flute], [2, 0.2, string]],
  pedal: [[0.5, 1, flute], [1, 0.75, principal], [2, 0.36, principal], [0.5, 0.5, reed], [1, 0.3, reed]],
};

function organ1(sr, midi, dur = 2, vel = 0.8, o = {}) {
  const R = rng(o.seed || midi * 11), f0 = mtof(midi), out = buffer(sr, dur + 0.5);
  const stops = STOPS[o.stops] || STOPS.plenum;
  let norm = 0;
  for (const s of stops) norm += s[1];
  const wind = 0.4 + R() * 0.7, wPh = R() * 6.28; // the bellows never hold quite still
  for (let s = 0; s < stops.length; s++) {
    const [mul, lev, harm] = stops[s];
    let mult = mul;
    while (f0 * mult > 7200) mult /= 2; // mixtures break back an octave, as real ones do
    const f = f0 * mult * Math.pow(2, ((R() - 0.5) * 5) / 1200);
    const max = Math.floor((sr * 0.45) / f);
    const tb = memo(`o${s}${o.stops || 'plenum'}${Math.round(f)}${sr}`, () => table(harm.slice(0, Math.min(harm.length, max + 1))));
    const a = (0.34 * vel * lev) / Math.sqrt(norm * 1.5), step = (f * TS) / sr;
    const att = clamp(9 / f, 0.012, 0.075) + R() * 0.012, rel = clamp(12 / f, 0.03, 0.09);
    const t0 = R() * 0.012, i0 = Math.round(t0 * sr), iOff = Math.round((dur + R() * 0.012) * sr);
    const ka = 1 - Math.exp(-1 / (att * 0.45 * sr)), kr = Math.exp(-1 / (rel * sr));
    let p = R() * TS, e = 0, g = 1;
    for (let i = i0; i < out.length; i++) {
      if (i < iOff) e += (1 - e) * ka; else { g *= kr; if (g < 1e-4) break; }
      const ip = p | 0, fr = p - ip, sw = 1 + 0.018 * Math.sin((TAU * wind * i) / sr + wPh + s);
      out[i] += (tb[ip] + (tb[ip + 1] - tb[ip]) * fr) * a * e * g * sw;
      p += step * (1 + 0.0006 * (sw - 1) * 40);
      if (p >= TS) p -= TS;
    }
    if (harm !== reed) noise(out, sr, R, a * 0.55, 0.008, 0.028, 'bp', Math.min(f * 2.6, 6500), 2.2, t0); // chiff
  }
  if (o.trem) for (let i = 0; i < out.length; i++) out[i] *= 1 + 0.13 * Math.sin((TAU * 5.4 * i) / sr);
  return fadeOut(out, sr);
}

// ---------------------------------------------------------------- brass

// cutoff climbs with the breath: soft is round, loud tears. [soft Hz, loud Hz, slope, weight of the fundamental]
const BRASS = {
  horn: { soft: 360, loud: 1750, slope: 1.75, fund: 1, rad: 190, form: 420, fq: 0.35, att: 0.075, breath: 0.010, vib: 0.0018 },
  trombone: { soft: 480, loud: 3300, slope: 1.55, fund: 0.95, rad: 260, form: 620, fq: 0.5, att: 0.042, breath: 0.008, vib: 0.0012 },
  trumpet: { soft: 950, loud: 5600, slope: 1.7, fund: 0.9, rad: 620, form: 1250, fq: 0.6, att: 0.032, breath: 0.008, vib: 0.0026 },
  tuba: { soft: 190, loud: 1000, slope: 1.7, fund: 1, rad: 90, form: 210, fq: 0.35, att: 0.07, breath: 0.012, vib: 0.0008 },
};
const LEVELS = 14;

function brassTables(kind, f, sr) {
  const B = BRASS[kind];
  return memo(`b${kind}${Math.round(f * 2)}${sr}`, () => {
    const K = Math.min(64, Math.floor((sr * 0.44) / f)), out = [];
    for (let l = 0; l < LEVELS; l++) {
      const b = l / (LEVELS - 1), fc = B.soft * Math.pow(B.loud / B.soft, b), h = [0];
      let e = 0;
      for (let k = 1; k <= K; k++) {
        const fk = f * k, form = 1 + B.fq * Math.exp(-Math.pow(Math.log2(fk / B.form) / 0.7, 2));
        const rad = fk / Math.hypot(fk, B.rad);
        h[k] = (form * rad * (k === 1 ? B.fund : 1)) / Math.pow(1 + Math.pow(fk / fc, 2 * B.slope), 0.62);
        e += h[k] * h[k];
      }
      const g = 1 / Math.sqrt(e);
      out.push(table(h.map((x) => x * g), 0.045));
    }
    return out;
  });
}

function brass(kind, sr, midi, dur, vel, o) {
  const B = BRASS[kind], R = rng(o.seed || midi * 13), f0 = mtof(midi), players = o.players || 3;
  const out = buffer(sr, dur + 0.45), tabs = brassTables(kind, f0, sr), top = LEVELS - 1.001;
  const fall = o.fall || 0, cres = o.cresc || (o.swell ? 0.72 : 0), stab = o.stab ? 1 : 0;
  for (let n = 0; n < players; n++) {
    const det = Math.pow(2, ((R() - 0.5) * (players > 1 ? 13 : 4)) / 1200), t0 = n ? R() * 0.022 : 0;
    const att = B.att * (1.25 - 0.55 * vel) * (0.85 + R() * 0.3) * (stab ? 0.55 : 1), rel = 0.07 + R() * 0.03;
    const i0 = Math.round(t0 * sr), iOff = Math.round((dur + R() * 0.015) * sr);
    const vr = 4.9 + R() * 0.8, vp = R() * 6.28, scoop = -(0.012 + R() * 0.014), a = (0.30 * (0.25 + 0.75 * vel)) / Math.sqrt(players);
    let p = R() * TS, amp = 0, bright = 0, drift = 0, dT = 0, nx = 0;
    const kA = 1 - Math.exp(-1 / (att * 0.42 * sr)), kR = 1 - Math.exp(-1 / (rel * 0.5 * sr)), kB = 1 - Math.exp(-1 / (0.018 * sr));
    const kD = 1 - Math.exp(-1 / (0.09 * sr)), kN = 1 - Math.exp((-TAU * 1400) / sr);
    let vib = 0, ph = 0, rate = 0, jit = 0;
    for (let i = i0; i < out.length; i++) {
      const t = (i - i0) / sr;
      if (((i - i0) & 31) === 0) {
        if (((i - i0) & 2047) === 0) dT = (R() - 0.5) * 0.0034;
        jit += ((R() - 0.5) * (0.010 + 0.016 * vel) - jit) * 0.12;
        const vd = clamp((t - 0.35) * 2.2, 0, 1) * B.vib * (o.vib === undefined ? 1 : o.vib);
        vib = vd * Math.sin(TAU * vr * t + vp);
        ph = scoop * Math.exp(-t / 0.028) - (i > iOff ? fall * (i - iOff) / sr : 0);
        rate = ((f0 * det) / sr) * TS * (1 + vib + ph + drift + jit * 0.55);
      }
      drift += (dT - drift) * kD * 0.4;
      // the tongue: louder and brighter for a moment, then the held tone (or a swell)
      const x = t / Math.max(dur, 0.05);
      const shape = stab ? 0.42 + 0.75 * Math.exp(-t / 0.11) : cres ? 1 - cres + cres * clamp(x, 0, 1) ** 1.6 : 0.86 + 0.22 * Math.exp(-t / 0.13);
      const goal = i < iOff ? shape : 0;
      amp += (goal - amp) * (goal > amp ? kA : i < iOff ? kD : kR);
      const bg = clamp(amp * (0.08 + 0.88 * vel) + vib * 14 + jit * 9, 0, 1);
      bright += (bg - bright) * kB;
      if (i > iOff && amp < 2e-4) break;
      const l = bright * top, li = l | 0, lf = l - li, ip = p | 0, fr = p - ip, A = tabs[li], C = tabs[li + 1];
      const y0 = A[ip] + (A[ip + 1] - A[ip]) * fr, y1 = C[ip] + (C[ip + 1] - C[ip]) * fr;
      nx += ((R() * 2 - 1) - nx) * kN;
      out[i] += (y0 + (y1 - y0) * lf + nx * B.breath * 6 * (1 + y0)) * amp * (1 + jit * 6) * a;
      p += rate;
      if (p >= TS) p -= TS;
    }
  }
  return fadeOut(filter(out, sr, 'hp', Math.max(24, f0 * 0.5), 0.6), sr);
}

const horn1 = (sr, midi, dur = 1, vel = 0.7, o = {}) => brass('horn', sr, midi, dur, vel, { players: 4, ...o });
const trombone1 = (sr, midi, dur = 1, vel = 0.8, o = {}) => brass('trombone', sr, midi, dur, vel, { players: 3, ...o });
const trumpet1 = (sr, midi, dur = 1, vel = 0.8, o = {}) => brass('trumpet', sr, midi, dur, vel, { players: 3, ...o });
const tuba1 = (sr, midi, dur = 1, vel = 0.8, o = {}) => brass('tuba', sr, midi, dur, vel, { players: 2, ...o });

// the whole low brass in octaves, for the moments that should make the floor shake
function lowBrass1(sr, midi, dur = 1, vel = 1, o = {}) {
  const s = o.seed || 1, a = trombone1(sr, midi, dur, vel, { ...o, seed: s }), b = tuba1(sr, midi - 12, dur, vel, { ...o, seed: s + 1 });
  const c = trombone1(sr, midi - 12, dur, vel, { ...o, seed: s + 2 });
  for (let i = 0; i < a.length; i++) a[i] = a[i] * 0.62 + b[i] * 0.7 + c[i] * 0.62;
  return a;
}

// ---------------------------------------------------------------- drums

const KETTLE = [[0.62, 0.35, 0.09], [1, 1, 1], [1.504, 0.62, 0.8], [1.742, 0.14, 0.12], [2.0, 0.40, 0.6], [2.245, 0.16, 0.2], [2.494, 0.32, 0.45], [2.8, 0.14, 0.15], [2.98, 0.22, 0.34], [3.46, 0.15, 0.25], [3.95, 0.1, 0.2], [4.43, 0.07, 0.16]];
function timpani1(sr, midi = 38, dur = 1.5, vel = 0.8, o = {}) {
  const R = rng(o.seed || midi), f0 = mtof(midi), out = buffer(sr, Math.min(dur + 1.4, 4)), T = 1.15 * Math.pow(98 / f0, 0.3);
  const spot = 0.85 + R() * 0.3;
  for (const [r, a, t] of KETTLE) {
    const f = f0 * r;
    skin(out, sr, f, 0.27 * vel * a * (r > 1.4 ? spot : 1) * mallet(f, vel, o.hard ? 1900 : 1050), T * t, 0.012 * vel * vel, 0.05, 0, R() * 0.4);
  }
  noise(out, sr, R, 0.85 * vel * vel, 0.0012, 0.014, 'bp', o.hard ? 1800 : 760, 0.8);
  noise(out, sr, R, 0.30 * vel, 0.002, 0.035, 'lp', 190, 0.8);
  damp(out, sr, Math.max(dur, 0.2), 0.4);
  return fadeOut(out, sr);
}

// a roll: soft sticks, getting louder from v0 to v1
function timpaniRoll1(sr, midi = 38, dur = 2, vel = 0.9, o = {}) {
  return roll(timpani1, sr, midi, dur, vel, { rate: 13, ...o });
}
function roll(fn, sr, midi, dur, vel, o = {}) {
  const R = rng((o.seed || 3) * 31), out = buffer(sr, dur + 1.6), rate = o.rate || 13, v0 = o.from === undefined ? 0.15 : o.from;
  const hits = [0, 1, 2, 3, 4].map((k) => fn(sr, midi, 0.5, 0.55, { ...o, seed: 77 + k * 13 }));
  let t = 0, n = 0;
  while (t < dur) {
    const v = (v0 + (vel - v0) * Math.pow(t / dur, 1.5)) * (0.86 + R() * 0.28), h = hits[n++ % 5], i0 = Math.round(t * sr);
    for (let i = 0; i < h.length && i0 + i < out.length; i++) out[i0 + i] += h[i] * v * 0.95;
    t += (1 / rate) * (0.92 + R() * 0.16);
  }
  return fadeOut(out, sr, 0.2);
}

// o-daiko: a skin of a metre and a half, and the barrel behind it. midi moves its size (38 = the big one)
const SKIN = [[1, 1, 1], [1.593, 0.62, 0.46], [2.135, 0.46, 0.34], [2.295, 0.40, 0.3], [2.653, 0.32, 0.24], [2.917, 0.26, 0.2], [3.5, 0.2, 0.15], [4.06, 0.15, 0.12], [4.83, 0.1, 0.09], [5.54, 0.07, 0.07]];
function taiko1(sr, midi = 38, dur = 1, vel = 0.9, o = {}) {
  const n = o.players || 1, R = rng(o.seed || 9), out = buffer(sr, 2.2), size = Math.pow(2, (midi - 38) / 12);
  for (let p = 0; p < n; p++) {
    const t0 = p ? R() * 0.018 : 0, f0 = 58 * size * (1 + (R() - 0.5) * 0.05), v = vel * (0.85 + R() * 0.3), g = 1 / Math.sqrt(n);
    for (const [r, a, t] of SKIN) {
      const f = f0 * r;
      skin(out, sr, f, 0.38 * g * v * a * mallet(f, v, 900), (0.46 * t) / Math.pow(size, 0.5), 0.34 * v, 0.030, t0, R() * 0.3);
    }
    noise(out, sr, R, 0.95 * g * v * v, 0.0006, 0.011, 'bp', 1700 + 900 * R(), 0.7, t0);
    noise(out, sr, R, 1.9 * g * v, 0.0015, 0.050, 'bp', 330 * size, 0.8, t0);
    noise(out, sr, R, 0.5 * g * v, 0.004, 0.13, 'bp', 240 * size, 1.1, t0);
    ring(out, sr, 187 * size, 0.055 * g * v, 0.07, t0, 0.2); ring(out, sr, 311 * size, 0.035 * g * v, 0.05, t0, 0.2);
  }
  return fadeOut(gain(filter(drive(out, 1.5 * vel, 0.25), sr, 'hp', 32, 0.7), 1.05), sr, 0.1);
}
// sticks on the wooden rim
function taikoRim1(sr, midi = 60, dur = 0.2, vel = 0.8, o = {}) {
  const R = rng(o.seed || 21), out = buffer(sr, 0.4), k = 1 + (R() - 0.5) * 0.06;
  [[820, 0.2, 0.018], [1390, 0.17, 0.013], [2280, 0.12, 0.009], [3350, 0.07, 0.006]].forEach(([f, a, t]) => ring(out, sr, f * k, a * vel, t, 0, 0.4));
  noise(out, sr, R, 0.24 * vel, 0.0003, 0.006, 'bp', 2500, 0.7);
  return fadeOut(out, sr);
}

function bassDrum1(sr, midi = 28, dur = 2, vel = 0.9, o = {}) {
  const R = rng(o.seed || 4), out = buffer(sr, 3), f0 = mtof(midi) * 1.0;
  SKIN.forEach(([r, a, t]) => skin(out, sr, f0 * r, 0.52 * vel * a * mallet(f0 * r, vel, 260), 0.85 * t, 0.14 * vel, 0.06, 0, R() * 0.3));
  noise(out, sr, R, 0.5 * vel, 0.004, 0.10, 'lp', 150, 0.8);
  noise(out, sr, R, 1.0 * vel, 0.002, 0.045, 'bp', 380, 0.7);
  noise(out, sr, R, 0.14 * vel * vel, 0.001, 0.014, 'bp', 1300, 0.7);
  return fadeOut(gain(filter(drive(out, 1.4 * vel, 0.3), sr, 'hp', 26, 0.7), 1.0), sr, 0.2);
}

function snare1(sr, midi = 60, dur = 0.2, vel = 0.7, o = {}) {
  const R = rng(o.seed || 8), out = buffer(sr, 0.7), k = Math.pow(2, (midi - 60) / 12) * (1 + (R() - 0.5) * 0.02);
  [[186, 0.24, 0.06], [331, 0.15, 0.045], [498, 0.07, 0.03]].forEach(([f, a, t]) => skin(out, sr, f * k, a * vel, t, 0.08 * vel, 0.012));
  noise(out, sr, R, 0.42 * vel, 0.0006, 0.010 + 0.01 * vel, 'bp', 1900, 0.6);
  noise(out, sr, R, 0.34 * vel, 0.002, 0.050 + 0.05 * vel, 'bp', 3600, 0.55);
  noise(out, sr, R, 0.13 * vel, 0.004, 0.12, 'bp', 6400, 0.7);
  return fadeOut(out, sr);
}

// ---------------------------------------------------------------- metal

// plates: hundreds of modes; hit hard, the energy climbs into the high ones, which bloom late and die first
function plate(sr, sec, vel, R, { modes, lo, hi, tau, bloom, tilt, amp, hit }) {
  const out = buffer(sr, sec), ratio = hi / lo;
  for (let m = 0; m < modes; m++) {
    const u = (m + R()) / modes, f = lo * Math.pow(ratio, Math.pow(u, 0.72));
    const h = Math.log2(f / lo) / Math.log2(ratio), t = tau * Math.pow(1 - h * 0.86, 1.35) * (0.6 + 0.8 * R());
    const a = amp * vel * Math.pow(f / lo, -tilt) * (0.35 + R()) * (1 - h * (1 - vel) * 0.9);
    ring(out, sr, f, a, Math.max(t, 0.05), 0, R() * 6.28, 0.0008 + bloom * h * (0.5 + R()) * (1.3 - vel * 0.6));
  }
  noise(out, sr, R, hit * vel * vel, 0.0005, 0.02, 'hp', 3000, 0.7);
  return out;
}

function crash1(sr, midi = 60, dur = 3, vel = 0.9, o = {}) {
  const R = rng(o.seed || 17), k = Math.pow(2, (midi - 60) / 12), sec = Math.min(dur + 1, 5);
  const out = plate(sr, sec, vel, R, { modes: 260, lo: 290 * k, hi: 15500, tau: 1.5, bloom: 0.035, tilt: 0.1, amp: 0.0145, hit: 0.18 });
  noise(out, sr, R, 0.075 * vel, 0.006, 0.55, 'hp', 5200, 0.6);
  return fadeOut(filter(out, sr, 'hp', 240), sr, 0.4);
}

// a suspended cymbal, soft sticks, swelling into the next bar: lands exactly at dur
function cymbalSwell1(sr, midi = 60, dur = 2, vel = 0.8, o = {}) {
  const R = rng(o.seed || 23), sec = dur + 1.6;
  const out = plate(sr, sec, 1, R, { modes: 240, lo: 330, hi: 14500, tau: 90, bloom: 0.02, tilt: 0.05, amp: 0.012, hit: 0 });
  const e = Math.round(dur * sr), k = Math.exp(-1 / (0.42 * sr));
  let g = 1, lp = 0;
  for (let i = 0; i < out.length; i++) {
    const x = Math.min(1, i / e), n = (R() * 2 - 1) * 0.05;
    if (i > e) g *= k;
    const c = 0.05 + 0.85 * x * x * g; // dark at first, then all of it
    lp += (out[i] + n - lp) * c;
    out[i] = lp * Math.pow(x, 2.6) * g * vel * 1.5;
  }
  return fadeOut(filter(out, sr, 'hp', 260), sr, 0.3);
}

function tamtam1(sr, midi = 36, dur = 6, vel = 0.9, o = {}) {
  const R = rng(o.seed || 29), k = Math.pow(2, (midi - 36) / 12);
  const out = plate(sr, Math.min(dur + 3, 9), vel, R, { modes: 230, lo: 62 * k, hi: 7800, tau: 5.2, bloom: 0.75, tilt: 0.34, amp: 0.05, hit: 0.03 });
  noise(out, sr, R, 0.20 * vel, 0.006, 0.12, 'lp', 160, 0.8);
  return fadeOut(out, sr, 0.8);
}

// the workshop never sleeps: a hammer on an anvil
function anvil1(sr, midi = 72, dur = 0.8, vel = 0.8, o = {}) {
  const R = rng(o.seed || 41), k = Math.pow(2, (midi - 72) / 12) * (1 + (R() - 0.5) * 0.012), out = buffer(sr, 1.6);
  [[1, 0.15, 0.34], [1.47, 0.11, 0.3], [2.09, 0.13, 0.26], [2.56, 0.08, 0.22], [3.39, 0.09, 0.19], [4.08, 0.06, 0.15], [5.43, 0.05, 0.1], [6.9, 0.035, 0.07], [8.7, 0.025, 0.05]]
    .forEach(([r, a, t]) => { const f = 1046 * r * k; ring(out, sr, f * (1 + (R() - 0.5) * 0.004), a * vel * mallet(f, vel, 15000), t * (0.8 + R() * 0.4), 0, R() * 3, 0.0004); });
  noise(out, sr, R, 0.22 * vel * vel, 0.0003, 0.006, 'hp', 2500, 0.7);
  ring(out, sr, 172, 0.12 * vel, 0.04, 0, 0.2);
  return fadeOut(out, sr);
}

// a length of heavy chain dropped or shaken, in time
function chain1(sr, midi = 60, dur = 0.5, vel = 0.7, o = {}) {
  const R = rng(o.seed || 53), out = buffer(sr, dur + 0.5), N = Math.round(14 + dur * 38);
  for (let n = 0; n < N; n++) {
    const t = Math.pow(n / N, 1.15) * dur + R() * 0.02, a = 0.05 * vel * (0.4 + R()) * (1 - 0.6 * (t / (dur + 0.05))), f = 780 + 1900 * R();
    ring(out, sr, f, a, 0.03 + 0.03 * R(), t, 0.2); ring(out, sr, f * 1.83, a * 0.8, 0.025, t, 0.2); ring(out, sr, f * 2.94, a * 0.55, 0.018, t, 0.2);
    noise(out, sr, R, a * 0.8, 0.0004, 0.004, 'bp', 3400, 0.8, t);
  }
  return fadeOut(out, sr);
}

// a coachman's whip: the rush of the lash, then the crack exactly on the beat
function whip1(sr, midi = 60, dur = 0.3, vel = 0.9, o = {}) {
  const R = rng(o.seed || 61), pre = 0.13, out = buffer(sr, pre + 0.4);
  let lp = 0, bp = 0;
  const n = Math.round(pre * sr);
  for (let i = 0; i < n; i++) { const x = i / n, f = 500 + 4200 * x * x * x, k = 1 - Math.exp((-TAU * f) / sr); lp += (R() * 2 - 1 - lp) * k; bp += (lp - bp) * k * 0.35; out[i] += (lp - bp) * 0.30 * vel * x * x * x; }
  noise(out, sr, R, 1.15 * vel, 0.0002, 0.0065, 'bp', 2900 + 500 * R(), 0.55, pre);
  noise(out, sr, R, 0.55 * vel, 0.0002, 0.0028, 'hp', 5200, 0.7, pre);
  noise(out, sr, R, 0.30 * vel, 0.0008, 0.045, 'bp', 1700, 0.8, pre + 0.004);
  noise(out, sr, R, 0.16 * vel, 0.0010, 0.05, 'bp', 1500, 0.8, pre + 0.083); // off the far wall
  fadeOut(out, sr); out.pre = pre;
  return out;
}

// ---------------------------------------------------------------- the instruments, by name

let take = 0; // round robin: the same note twice is never the same sound twice
const made = new Map();
const pair = (fn, width = 1, level = 1) => {
  const one = stereo(fn, width, level), id = ids++;
  return (sr, midi, dur, vel = 0.8, o = {}) => {
    const q = Math.max(1, Math.round(vel * 10)) / 10, seed = o.seed || 1 + (take++ % 3), key = `${id}|${sr}|${midi}|${dur.toFixed(3)}|${q}|${JSON.stringify({ ...o, seed })}`;
    let n = made.get(key);
    if (!n) { n = one(sr, midi, dur, q, { ...o, seed: seed * 101 + (midi | 0) * 7 }); if (made.size > 500) made.clear(); made.set(key, n); }
    const g = vel / q;
    return Math.abs(g - 1) < 1e-3 ? n : { L: n.L.map((x) => x * g), R: n.R.map((x) => x * g), ...(n.pre ? { pre: n.pre } : {}) };
  };
};
let ids = 0;
function stereo(fn, width, level) { return (sr, midi, dur, vel, o) => {
  const seed = o.seed;
  const a = fn(sr, midi, dur, vel, { ...o, seed: seed * 2 + 1 }), b = fn(sr, midi, dur, vel, { ...o, seed: seed * 2 + 7919 });
  const wide = width * clamp((midi - 26) / 28, 0.2, 1), n = Math.max(a.length, b.length), L = new Float32Array(n), R = new Float32Array(n), m = (1 - wide) / 2, d = (1 + wide) / 2;
  for (let i = 0; i < n; i++) { const x = (a[i] || 0) * level, y = (b[i] || 0) * level; L[i] = x * d + y * m; R[i] = y * d + x * m; }
  return a.pre ? { L, R, pre: a.pre } : { L, R };
}; }
// {stac:true} = a short stab, whatever the written length
const brassy = (fn, level) => { const f = pair(fn, 0.8, level); return (sr, midi, dur, vel, o = {}) => (o.stac ? f(sr, midi, Math.min(dur, 0.17), vel, { ...o, stab: true }) : f(sr, midi, dur, vel, o)); };
const rolled = (fn, rate, level, width) => { const one = pair(fn, width, level), all = pair((sr, m, d, v, o) => roll(fn, sr, m, d, v, { rate, ...o }), width, level); return (sr, midi, dur, vel, o = {}) => (o.roll ? all : one)(sr, midi, dur, vel, o); };

export const tubularBell = pair(tubularBell1, 0.5);
export const churchBell = pair(churchBell1, 0.5);
export const sleighBell = pair(sleighBell1, 0.8);
export const celesta = pair(celesta1, 0.5);
export const glock = pair(glock1, 0.5);
export const organ = pair(organ1, 0.8);
export const horn = brassy(horn1, 1);
export const trombone = brassy(trombone1, 1);
export const trumpet = brassy(trumpet1, 1);
export const tuba = brassy(tuba1, 1);
export const lowBrass = brassy(lowBrass1, 1);
export const tromboneFF = (sr, midi, dur, vel, o = {}) => trombone(sr, midi, dur, Math.min(1, vel * 1.15), o);
export const timpani = rolled(timpani1, 13, 1, 0.35);
export const taiko = rolled((sr, m, d, v, o) => taiko1(sr, m, d, v, { players: 4, ...o }), 9, 1, 0.7);
export const taikoRim = pair(taikoRim1, 0.6);
export const bassDrum = rolled(bassDrum1, 11, 1, 0.3);
export const snare = rolled(snare1, 21, 1, 0.5);
export const crash = pair(crash1, 0.9);
export const cymbalSwell = pair(cymbalSwell1, 0.9);
export const cymbal = (sr, midi, dur, vel, o = {}) => (o.kind === 'swell' || o.swell || o.roll ? cymbalSwell : crash)(sr, 60, dur, vel, o);
export const tamtam = pair(tamtam1, 0.8);
export const anvil = pair(anvil1, 0.6);
export const chain = pair(chain1, 0.9);
export const whip = pair(whip1, 0.7);
