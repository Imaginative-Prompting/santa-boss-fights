// The sound of the place, synthesized sample by sample: wind, ice, timber, bells,
// the workshop behind its walls and the small folk at its windows.
// Pure JavaScript, no WebAudio in here: every function returns { sr, ch:[Float32Array, ...] }.

const TAU = Math.PI * 2;
const { sin, cos, exp, pow, min, max, floor, sqrt, abs, tan, PI } = Math;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };

// piecewise-linear curve through [[t, v], ...]
function curve(points) {
  return (t) => {
    if (t <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
      if (t <= points[i][0]) {
        const a = points[i - 1], b = points[i];
        return lerp(a[1], b[1], smooth((t - a[0]) / (b[0] - a[0])));
      }
    }
    return points[points.length - 1][1];
  };
}

// state-variable filter that stays stable while its frequency moves
class SVF {
  constructor(f, q, sr) { this.s1 = 0; this.s2 = 0; this.sr = sr; this.set(f, q); }
  set(f, q) {
    const g = tan(PI * min(f, this.sr * 0.47) / this.sr);
    this.k = 1 / q;
    this.a1 = 1 / (1 + g * (g + this.k));
    this.a2 = g * this.a1;
    this.a3 = g * this.a2;
  }
  run(x) {
    const v3 = x - this.s2;
    const v1 = this.a1 * this.s1 + this.a2 * v3;
    const v2 = this.s2 + this.a2 * this.s1 + this.a3 * v3;
    this.s1 = 2 * v1 - this.s1;
    this.s2 = 2 * v2 - this.s2;
    this.x = x; this.v1 = v1; this.v2 = v2;
  }
  bp(x) { this.run(x); return this.v1 * this.k; }
  lp(x) { this.run(x); return this.v2; }
  hp(x) { this.run(x); return this.x - this.k * this.v1 - this.v2; }
}

// a struck or rubbed body: a bank of decaying modes
class Modes {
  constructor(list, sr) {
    this.n = list.length;
    this.c = new Float64Array(this.n); this.r2 = new Float64Array(this.n);
    this.g = new Float64Array(this.n); this.y1 = new Float64Array(this.n); this.y2 = new Float64Array(this.n);
    list.forEach(([f, tau, g], i) => {
      const r = exp(-1 / (tau * sr)), th = TAU * min(f, sr * 0.47) / sr;
      this.c[i] = 2 * r * cos(th); this.r2[i] = r * r; this.g[i] = g * sin(th);
    });
  }
  run(x) {
    let s = 0;
    for (let i = 0; i < this.n; i++) {
      const y = this.c[i] * this.y1[i] - this.r2[i] * this.y2[i] + x * this.g[i];
      this.y2[i] = this.y1[i]; this.y1[i] = y; s += y;
    }
    return s;
  }
}

function pinkGen(R) {
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  return () => {
    const w = R() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
    const o = b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362;
    b6 = w * 0.115926;
    return o * 0.11;
  };
}

export function normalize(s, peak = 0.7) {
  let m = 1e-9;
  for (const c of s.ch) for (let i = 0; i < c.length; i++) { const v = abs(c[i]); if (v > m) m = v; }
  const g = peak / m;
  for (const c of s.ch) for (let i = 0; i < c.length; i++) c[i] *= g;
  return s;
}
function edges(s, inMs = 2, outMs = 30) {
  const a = max(1, floor(s.sr * inMs / 1000)), b = max(1, floor(s.sr * outMs / 1000));
  for (const c of s.ch) {
    for (let i = 0; i < a && i < c.length; i++) c[i] *= i / a;
    for (let i = 0; i < b && i < c.length; i++) c[c.length - 1 - i] *= i / b;
  }
  return s;
}
// remove any offset and the sub-sonic rumble no speaker can play
function dcBlock(s, hz = 24) {
  const k = exp(-TAU * hz / s.sr);
  for (const c of s.ch) {
    let x1 = 0, y1 = 0;
    for (let i = 0; i < c.length; i++) { const x = c[i]; y1 = x - x1 + k * y1; x1 = x; c[i] = y1; }
  }
  return s;
}
// raw is longer than the loop: fold what hangs over the end back onto the start
function foldLoop(raw, n) {
  const out = new Float32Array(n);
  for (let i = 0; i < raw.length; i++) out[i % n] += raw[i];
  return out;
}
// steady noise: an equal-power crossfade hides the seam
function xfadeLoop(raw, n) {
  const x = raw.length - n, out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = raw[i];
  for (let i = 0; i < x; i++) {
    const t = i / x;
    out[i] = raw[i] * sqrt(t) + raw[n + i] * sqrt(1 - t);
  }
  return out;
}

// eight-line feedback delay network: the valley between the mountains
const LINES = [0.0297, 0.0371, 0.0411, 0.0437, 0.0533, 0.0619, 0.0713, 0.0839];
export function reverb(src, sr, { t60 = 2.5, damp = 0.35, pre = 0.02, wet = 0.5, dry = 1, tail = 2, size = 1, pan = 0 } = {}) {
  const inL = src.length === 2 && src[0].length ? src[0] : src, inR = src.length === 2 && src[0].length ? src[1] : src;
  const n = inL.length + floor(tail * sr), L = new Float32Array(n), Rr = new Float32Array(n);
  const N = 8, buf = [], pos = new Int32Array(N), g = new Float64Array(N), lp = new Float64Array(N), v = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const d = max(8, floor(LINES[i] * size * sr));
    buf.push(new Float32Array(d));
    g[i] = pow(10, -3 * (d / sr) / t60);
  }
  const p = floor(pre * sr);
  const ap = [0.0051, 0.0083, 0.0127].map((s) => ({ b: new Float32Array(max(4, floor(s * sr))), i: 0 }));
  const gl = sqrt(0.5 * (1 - pan)) * 1.414, gr = sqrt(0.5 * (1 + pan)) * 1.414;
  for (let k = 0; k < n; k++) {
    const j = k - p;
    let x = j >= 0 && j < inL.length ? (inL[j] + inR[j]) * 0.5 : 0;
    for (const a of ap) { const d = a.b[a.i]; const y = d - 0.6 * x; a.b[a.i] = x + 0.6 * y; a.i = a.i + 1 === a.b.length ? 0 : a.i + 1; x = y; }
    let sum = 0;
    for (let i = 0; i < N; i++) { const o = buf[i][pos[i]]; lp[i] = o * (1 - damp) + lp[i] * damp; v[i] = lp[i] * g[i]; sum += v[i]; }
    sum *= 2 / N;
    let l = 0, r = 0;
    for (let i = 0; i < N; i++) {
      if (i & 1) l += (i & 2 ? -1 : 1) * v[i]; else r += (i & 2 ? -1 : 1) * v[i];
      buf[i][pos[i]] = v[i] - sum + (i & 1 ? -x : x);
      if (++pos[i] === buf[i].length) pos[i] = 0;
    }
    const dl = k < inL.length ? inL[k] : 0, dr = k < inR.length ? inR[k] : 0;
    L[k] = dl * dry * gl + l * wet * 0.55;
    Rr[k] = dr * dry * gr + r * wet * 0.55;
  }
  return { sr, ch: [L, Rr] };
}
function lowpass(x, f, sr, q = 0.7) { const s = new SVF(f, q, sr); for (let i = 0; i < x.length; i++) x[i] = s.lp(x[i]); return x; }
function highpass(x, f, sr, q = 0.7) { const s = new SVF(f, q, sr); for (let i = 0; i < x.length; i++) x[i] = s.hp(x[i]); return x; }

// ---------------------------------------------------------------- beds (seamless loops)

export function pinkLoop(sr = 32000, secs = 9.3, seed = 11) {
  const n = floor(sr * secs), x = floor(sr * 0.6);
  const ch = [0, 1].map((c) => {
    const p = pinkGen(rng(seed + c * 77)), raw = new Float32Array(n + x);
    for (let i = 0; i < 4000; i++) p();
    for (let i = 0; i < raw.length; i++) raw[i] = p();
    return xfadeLoop(raw, n);
  });
  return normalize({ sr, ch }, 0.8);
}

// slow random movement used as a control signal: whole cycles per loop, so it never jumps
export function turbulence(secs = 17, lowHz = 0.06, highHz = 1.4, tilt = 0.8, seed = 5) {
  const sr = 8000, cr = 100, m = floor(secs * cr), R = rng(seed), pts = new Float32Array(m + 1);
  const k0 = max(1, Math.round(lowHz * secs)), k1 = Math.round(highHz * secs), step = max(1, floor((k1 - k0) / 40));
  for (let k = k0; k <= k1; k += step) {
    const a = pow(k, -tilt), ph = R() * TAU, w = TAU * k / m;
    for (let i = 0; i < m; i++) pts[i] += a * sin(ph + w * i);
  }
  pts[m] = pts[0];
  let pk = 1e-9; for (const v of pts) pk = max(pk, abs(v));
  const n = floor(secs * sr), o = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = i * cr / sr, j = floor(p); o[i] = lerp(pts[j], pts[min(m, j + 1)], p - j) / pk; }
  return { sr, ch: [o] };
}

function pops(L, Rr, sr, rate, secs, R, { amp = 1, lo = 1300, hi = 7500, body = 0 } = {}) {
  const count = floor(rate * secs), n = L.length;
  for (let e = 0; e < count; e++) {
    const at = floor(R() * n), a = amp * (0.06 + pow(R(), 4.5)), f = lo * pow(hi / lo, R()), tau = lerp(0.0004, 0.0026, R()) * sr;
    const ph = R() * TAU, len = floor(tau * 7), pan = 0.15 + 0.7 * R(), gl = sqrt(1 - pan), gr = sqrt(pan), w = TAU * f / sr;
    for (let i = 0; i < len; i++) {
      const v = a * exp(-i / tau) * (sin(ph + w * i) * 0.7 + (R() * 2 - 1) * 0.5), j = (at + i) % n;
      L[j] += v * gl; Rr[j] += v * gr;
    }
    if (body && a > 0.35 * amp) {
      const bl = floor(sr * 0.05), bw = TAU * lerp(90, 170, R()) / sr;
      for (let i = 0; i < bl; i++) { const v = a * body * exp(-i / (sr * 0.011)) * sin(bw * i), j = (at + i) % n; L[j] += v * gl; Rr[j] += v * gr; }
    }
  }
}

// a hundred candles breathing on the tree
export function candleLoop(sr = 24000, secs = 7.7, seed = 21) {
  const n = floor(sr * secs), x = floor(sr * 0.4), R = rng(seed);
  const ch = [0, 1].map((c) => {
    const p = pinkGen(rng(seed + 9 + c)), raw = new Float32Array(n + x), bp = new SVF(210, 0.9, sr), hp = new SVF(1900, 0.8, sr);
    let e = 0.4, target = 0.4, next = 0;
    for (let i = 0; i < raw.length; i++) {
      if (i >= next) { target = 0.15 + 0.85 * pow(R(), 1.8); next = i + sr * lerp(0.03, 0.16, R()); }
      e += (target - e) * 0.0022;
      const w = p();
      raw[i] = bp.bp(w) * e * 1.7 + hp.bp(w) * e * e * 0.22;
    }
    return xfadeLoop(raw, n);
  });
  pops(ch[0], ch[1], sr, 5, secs, R, { amp: 0.16 });
  return normalize(dcBlock({ sr, ch }), 0.6);
}

// phase two: the air itself burns
export function fireLoop(sr = 32000, secs = 9.1, seed = 31) {
  const n = floor(sr * secs), x = sr, R = rng(seed);   // left open: the baker closes this loop
  const ch = [0, 1].map((c) => {
    const p = pinkGen(rng(seed + 5 + c)), raw = new Float32Array(n + x);
    const low = new SVF(150, 0.8, sr), mid = new SVF(520, 0.7, sr), hi = new SVF(2600, 0.6, sr);
    let e = 0.6, target = 0.6, next = 0, f = 0.5, ft = 0.5, fn = 0;
    for (let i = 0; i < raw.length; i++) {
      if (i >= next) { target = 0.35 + 0.65 * R(); next = i + sr * lerp(0.05, 0.22, R()); }
      if (i >= fn) { ft = R(); fn = i + sr * lerp(0.02, 0.07, R()); }
      e += (target - e) * 0.0011; f += (ft - f) * 0.004;
      const w = p();
      raw[i] = low.lp(w) * e * 1.5 + mid.bp(w) * e * (0.35 + 0.5 * f) + hi.bp(w) * f * f * 0.22;
    }
    return raw;
  });
  pops(ch[0], ch[1], sr, 26, secs + 1, R, { amp: 0.42, body: 0.5 });
  return normalize(dcBlock({ sr, ch }), 0.75);
}

// toys being made behind thick stone: hammers, a saw, a ratchet, the bellows. A 4/4 machine that never rests.
export function workshopLoop(sr = 24000, seed = 41) {
  const secs = 8, n = sr * secs, raw = new Float32Array(n + sr), R = rng(seed);
  const hit = (t, list, a, noise = 0.3) => {
    const m = new Modes(list, sr), at = floor(t * sr), len = floor(sr * 0.5);
    for (let i = 0; i < len && at + i < raw.length; i++) {
      const ex = i < 36 ? (1 - i / 36) * (0.6 + noise * (R() * 2 - 1)) : 0;
      raw[at + i] += m.run(ex) * a;
    }
  };
  const wood = (k) => [[310 * k, 0.03, 0.8], [745 * k, 0.018, 0.6], [1290 * k, 0.012, 0.35]];
  const iron = (k) => [[520 * k, 0.16, 0.4], [1370 * k, 0.11, 0.5], [2210 * k, 0.07, 0.4], [3380 * k, 0.05, 0.2]];
  for (let b = 0; b < 16; b++) { // two iron hammers answering each other
    hit(b * 0.5 + (R() - 0.5) * 0.012, iron(1), b % 4 === 0 ? 0.3 : 0.2);
    if (b % 2) hit(b * 0.5 + 0.25 + (R() - 0.5) * 0.02, iron(1.19), 0.12);
  }
  for (let b = 0; b < 12; b++) hit(b * (8 / 12) + 0.11, wood(1 + 0.05 * R()), 0.34 + 0.1 * R());
  for (let b = 0; b < 32; b++) if (R() < 0.36) hit(b * 0.25 + 0.06 + R() * 0.02, wood(1.5), 0.16);
  for (const t0 of [1.55, 5.55]) for (let i = 0; i < 14; i++) hit(t0 + i * 0.043, [[2100, 0.006, 0.5], [3300, 0.004, 0.4]], 0.1 + 0.05 * R());
  for (const t0 of [2.6, 3.1, 3.6, 6.6, 7.1]) { // the saw
    const f = new SVF(1700, 1.4, sr);
    for (let i = 0, len = floor(0.36 * sr); i < len; i++) { const u = i / len; f.set(lerp(1200, 2300, u), 1.4); raw[floor(t0 * sr) + i] += f.bp((R() * 2 - 1) * (((i / 130) % 1) < 0.5 ? 1 : 0.35)) * sin(PI * u) * 0.09; }
  }
  const be = new SVF(260, 0.8, sr); // the bellows
  for (let i = 0; i < n; i++) { const u = (i / sr / 4) % 1; raw[i] += be.bp(R() * 2 - 1) * pow(sin(PI * u), 2) * 0.17; }
  const wall = lowpass(lowpass(raw, 1500, sr), 1900, sr);
  const wetd = reverb(wall, sr, { t60: 1.7, damp: 0.5, wet: 0.85, dry: 0.75, tail: 1.8, size: 1.15 });
  return normalize(dcBlock({ sr, ch: wetd.ch.map((c) => foldLoop(c, n)) }), 0.7);
}

// ---------------------------------------------------------------- the small folk at the windows

const V = { a: [850, 1400, 2800], e: [520, 1950, 2700], i: [330, 2450, 3200], o: [480, 900, 2550], u: [340, 820, 2400], x: [560, 1450, 2550] };
const VK = Object.keys(V);
const SMALL = 1.28; // short throats

function whisperVoice(out, sr, t0, R, amp, sizeK) {
  const f = [0, 1, 2].map(() => new SVF(800, 6, sr)), cons = new SVF(5200, 1.7, sr);
  let t = t0;
  const syll = 2 + floor(R() * 4);
  let from = V[VK[floor(R() * 6)]];
  for (let s = 0; s < syll; s++) {
    const to = V[VK[floor(R() * 6)]], kind = R(), cd = kind < 0.3 ? 0.075 : kind < 0.55 ? 0.06 : 0.018, vd = lerp(0.07, 0.15, R());
    const cf = kind < 0.3 ? 6400 : kind < 0.55 ? 3500 : lerp(1800, 4800, R()), stress = lerp(0.55, 1, R());
    const n0 = floor(t * sr), nc = floor(cd * sr), nv = floor(vd * sr);
    cons.set(cf, kind < 0.55 ? 1.8 : 1.1);
    for (let i = 0; i < nc && n0 + i < out.length; i++) out[n0 + i] += cons.bp(R() * 2 - 1) * sin(PI * (i / nc)) * amp * (kind < 0.55 ? 0.55 : 0.9) * stress;
    for (let i = 0; i < nv && n0 + nc + i < out.length; i++) {
      const u = i / nv;
      if ((i & 31) === 0) for (let k = 0; k < 3; k++) f[k].set(lerp(from[k], to[k], smooth(u * 2)) * sizeK, 7 + k * 2);
      const w = R() * 2 - 1, env = pow(sin(PI * min(1, u * 1.02)), 0.7) * stress;
      out[n0 + nc + i] += (f[0].bp(w) * 1.1 + f[1].bp(w) * 0.8 + f[2].bp(w) * 0.45) * env * amp;
    }
    from = to; t += cd + vd + (R() < 0.2 ? 0.05 : 0);
  }
  return t;
}
export function whisperLoop(sr = 24000, secs = 10.6, seed = 51, voices = 7) {
  const n = floor(sr * secs), raw = [new Float32Array(n + sr * 2), new Float32Array(n + sr * 2)];
  for (let v = 0; v < voices; v++) {
    const R = rng(seed + v * 131), mono = new Float32Array(n + sr * 2), k = SMALL * lerp(0.92, 1.12, R()), pan = (v + 0.5) / voices, amp = lerp(0.4, 1, R());
    let t = R() * 1.2;
    while (t < secs - 0.3) t = whisperVoice(mono, sr, t, R, amp, k) + lerp(0.12, 1.1, R() * R());
    const gl = sqrt(1 - pan), gr = sqrt(pan);
    for (let i = 0; i < mono.length; i++) { raw[0][i] += mono[i] * gl; raw[1][i] += mono[i] * gr; }
  }
  const w = reverb([lowpass(raw[0], 6500, sr), lowpass(raw[1], 6500, sr)], sr, { t60: 1.3, damp: 0.45, wet: 0.5, dry: 0.8, tail: 0.2, size: 0.8 });
  return normalize(dcBlock({ sr, ch: w.ch.map((c) => foldLoop(c, n)) }, 90), 0.65);
}

// one small voice with a real throat: glottal pulses through moving formants
function sing(out, sr, t0, { dur, f0, vowels, env, breath = 0.2, voiced = 1, trem = 0, tremHz = 7, k = SMALL, amp = 1, R }) {
  const n0 = floor(t0 * sr), n = floor(dur * sr), f = [0, 1, 2].map(() => new SVF(800, 6, sr));
  let ph = R(), jit = 0, last = 0;
  const vib = R() * TAU;
  for (let i = 0; i < n && n0 + i < out.length; i++) {
    const t = i / sr, u = i / n;
    if ((i & 31) === 0) {
      const p = u * (vowels.length - 1), j = min(vowels.length - 2, floor(p)), a = V[vowels[max(0, j)]], b = V[vowels[min(vowels.length - 1, j + 1)]], m = smooth(p - j);
      for (let q = 0; q < 3; q++) f[q].set(lerp(a[q], b[q], m) * k, 6 + q * 2);
      jit = jit * 0.8 + (R() - 0.5) * 0.012;
    }
    const hz = f0(u) * (1 + jit + 0.008 * sin(vib + TAU * 5.4 * t) + trem * 0.05 * sin(TAU * tremHz * t));
    ph += hz / sr; if (ph >= 1) ph -= 1;
    const gl = ph < 0.6 ? 0.5 * (1 - cos(PI * ph / 0.6)) : ph < 0.76 ? cos(PI * 0.5 * (ph - 0.6) / 0.16) : 0;
    const d = (gl - last) * (sr / hz) * 0.09; last = gl;
    const x = d * voiced + (R() * 2 - 1) * breath * (0.4 + 0.6 * gl);
    const e = env(u) * (1 - trem * 0.5 * (0.5 + 0.5 * sin(TAU * tremHz * t + 1)));
    out[n0 + i] += (f[0].bp(x) + f[1].bp(x) * 0.7 + f[2].bp(x) * 0.35) * e * amp;
  }
}
function crowd(sr, secs, voices, seed, fn, rv) {
  const n = floor(sr * secs), L = new Float32Array(n), Rr = new Float32Array(n);
  for (let v = 0; v < voices; v++) {
    const R = rng(seed + v * 977), mono = new Float32Array(n), pan = clamp01((v + 0.5) / voices + (R() - 0.5) * 0.2);
    fn(mono, R, v);
    const gl = sqrt(1 - pan), gr = sqrt(pan);
    for (let i = 0; i < n; i++) { L[i] += mono[i] * gl; Rr[i] += mono[i] * gr; }
  }
  const s = reverb([L, Rr], sr, { t60: 1.6, damp: 0.42, wet: 0.55, dry: 0.8, tail: 1.1, size: 0.9, ...rv });
  return normalize(edges(dcBlock(s, 110), 2, 200), 0.72);
}
const swell = (a, r) => (u) => (u < a ? smooth(u / a) : u > 1 - r ? smooth((1 - u) / r) : 1);

export function crowdGasp(seed = 61, sr = 24000) {
  return crowd(sr, 0.95, 12, seed, (m, R) => {
    const t0 = 0.01 + R() * R() * 0.09, d = lerp(0.15, 0.27, R()), k = SMALL * lerp(0.9, 1.12, R()), up = lerp(480, 720, R());
    sing(m, sr, t0, { dur: d, f0: (u) => up * (1 + 0.35 * u), vowels: R() < 0.5 ? ['x', 'a', 'a'] : ['e', 'a', 'x'], env: (u) => (0.35 + 0.65 * pow(u, 0.8)) * min(1, u * 14) * (u > 0.93 ? (1 - u) * 14.2 : 1), breath: 1.05, voiced: R() < 0.4 ? 0.34 : 0.04, k, amp: lerp(0.5, 1, R()), R });
  }, { wet: 0.3, dry: 1, t60: 1.1 });
}
export function crowdOoh(seed = 71, sr = 24000) {
  return crowd(sr, 1.6, 11, seed, (m, R) => {
    const b = lerp(330, 560, R()), d = lerp(0.8, 1.25, R());
    sing(m, sr, 0.02 + R() * 0.16, { dur: d, f0: curveU([[0, b * 0.9], [0.35, b * 1.22], [1, b * 0.86]]), vowels: ['u', 'o', 'u'], env: swell(0.3, 0.5), breath: 0.28, voiced: 0.8, k: SMALL * lerp(0.92, 1.1, R()), amp: lerp(0.4, 1, R()), R });
  });
}
export function crowdFear(seed = 81, sr = 24000) {
  return crowd(sr, 1.7, 10, seed, (m, R) => {
    const b = lerp(420, 660, R()), t0 = R() * 0.35;
    if (R() < 0.4) { whisperVoice(m, sr, t0, R, 1.1, SMALL); return; }
    sing(m, sr, t0, { dur: lerp(0.5, 0.95, R()), f0: curveU([[0, b * 1.12], [0.3, b], [1, b * 0.72]]), vowels: ['o', 'x', 'u'], env: swell(0.12, 0.6), breath: 0.4, voiced: 0.65, trem: 0.7, tremHz: lerp(7, 10, R()), k: SMALL, amp: lerp(0.4, 0.9, R()), R });
  });
}
export function crowdGiggle(seed = 91, sr = 24000) {
  return crowd(sr, 1.4, 3, seed, (m, R, v) => {
    const b = lerp(600, 780, R()), hz = lerp(5.2, 6.4, R()), count = 5 + floor(R() * 3), h = new SVF(2300, 0.8, sr);
    let t = 0.01 + v * lerp(0.16, 0.3, R());
    for (let i = 0; i < count && t < 1.25; i++, t += (1 / hz) * lerp(0.92, 1.1, R())) {
      const a = (1 - i / (count + 2)) * (v ? 0.7 : 1), n0 = floor(t * sr), len = floor(0.04 * sr);
      for (let k = 0; k < len && n0 + k < m.length; k++) m[n0 + k] += h.bp(R() * 2 - 1) * sin(PI * k / len) * 0.4 * a;
      sing(m, sr, t + 0.025, { dur: 0.075, f0: (u) => b * (1.1 - 0.045 * i - 0.14 * u), vowels: ['e', 'i'], env: (u) => pow(sin(PI * u), 1.1), breath: 0.3, voiced: 1, k: SMALL * 1.06, amp: a, R });
    }
  }, { wet: 0.16, dry: 1, t60: 0.8 });
}
export function crowdCheer(seed = 101, sr = 24000) {
  return crowd(sr, 3.6, 16, seed, (m, R, v) => {
    if (v > 11) { // small hands clapping
      let t = 0.35 + R() * 0.3; const hz = lerp(3.6, 5.6, R()), f = new SVF(lerp(1700, 2700, R()), 1.6, sr);
      while (t < 3.1) { const n0 = floor(t * sr), a = 0.9 * (1 - t / 4) * lerp(0.6, 1, R()); for (let i = 0; i < 260; i++) m[n0 + i] += f.bp((R() * 2 - 1) * exp(-i / 60)) * a * 2.2; t += (1 / hz) * lerp(0.9, 1.1, R()); }
      return;
    }
    const b = lerp(430, 700, R()); let t = R() * 0.4;
    for (let c = 0; c < 2; c++) {
      const d = lerp(0.7, 1.3, R());
      sing(m, sr, t, { dur: d, f0: curveU([[0, b * 0.8], [0.25, b * 1.25], [0.7, b * 1.1], [1, b * 0.8]]), vowels: R() < 0.5 ? ['i', 'e', 'a', 'i'] : ['u', 'a', 'e'], env: swell(0.12, 0.45), breath: 0.3, voiced: 0.8, k: SMALL * lerp(0.94, 1.1, R()), amp: lerp(0.4, 0.9, R()), R });
      t += d + 0.12 + R() * 0.4;
    }
  });
}
function curveU(points) { return curve(points); }

// ---------------------------------------------------------------- timber, chain, garland, glass, snow, ice

// stick and slip: a slow stutter of tiny releases rings through old wood
export function creak(seed = 111, { dur = 1.7, r0 = 14, r1 = 46, pitch = 1, far = 0.5 } = {}, sr = 24000) {
  const R = rng(seed), n = floor(dur * sr), x = new Float32Array(n);
  const m = new Modes([[176, 0.02, 0.9], [318, 0.017, 1], [545, 0.012, 0.8], [872, 0.009, 0.7], [1430, 0.006, 0.45], [2280, 0.004, 0.25]].map(([f, t, g]) => [f * pitch * lerp(0.94, 1.06, R()), t, g]), sr);
  const rate = curve([[0, r0], [dur * lerp(0.35, 0.6, R()), r1], [dur, r0 * 1.15]]), env = curve([[0, 0], [dur * 0.15, 0.7], [dur * 0.55, 1], [dur, 0]]);
  let ph = 0, burst = 0, a = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr;
    ph += rate(t) / sr * (1 + (R() - 0.5) * 0.5);
    if (ph >= 1) { ph -= 1; burst = 22; a = env(t) * lerp(0.4, 1, R()); if (R() < 0.12) a *= 0.1; }
    x[i] = m.run(burst > 0 ? (burst-- / 22) * a * (0.7 + 0.6 * (R() - 0.5)) : 0);
  }
  return normalize(edges(dcBlock(reverb(x, sr, { t60: 1.8, damp: 0.4, wet: far, dry: 0.8, tail: 1.3 })), 2, 200), 0.65);
}

function ping(L, Rr, sr, at, R, { amp, lo, hi, tau, pan }) {
  const f = lo * pow(hi / lo, R()), parts = [[1, 1], [1.506, 0.55], [2.09, 0.4], [2.74, 0.2]], n0 = floor(at * sr), gl = sqrt(1 - pan), gr = sqrt(pan);
  for (const [k, g] of parts) {
    const w = TAU * f * k / sr; if (f * k > sr * 0.46) continue;
    const T = tau / sqrt(k) * sr, len = min(floor(T * 6), L.length - n0), ph = R() * TAU, c = 2 * cos(w), r = exp(-1 / T);
    let y1 = sin(ph - w), y2 = sin(ph - 2 * w), e = amp * g;
    for (let i = 0; i < len; i++) { const y = c * y1 - y2; y2 = y1; y1 = y; e *= r; const v = y * e * min(1, i / 12); L[n0 + i] += v * gl; Rr[n0 + i] += v * gr; }
  }
}
export function jingle(seed = 121, { count = 26, spread = 0.7, lo = 2300, hi = 5200, tau = 0.09, far = 0.35 } = {}, sr = 32000) {
  const R = rng(seed), n = floor((spread + 0.7) * sr), L = new Float32Array(n), Rr = new Float32Array(n);
  for (let i = 0; i < count; i++) ping(L, Rr, sr, spread * pow(R(), 1.7), R, { amp: 0.25 + 0.75 * R() * R(), lo, hi, tau: tau * lerp(0.6, 1.7, R()), pan: 0.1 + 0.8 * R() });
  return normalize(edges(reverb([L, Rr], sr, { t60: 1.4, damp: 0.25, wet: far, dry: 0.9, tail: 0.9, size: 0.8 }), 1, 200), 0.5);
}
export function chain(seed = 131, sr = 32000) {
  const R = rng(seed), n = floor(1.5 * sr), L = new Float32Array(n), Rr = new Float32Array(n);
  for (let i = 0; i < 17; i++) ping(L, Rr, sr, 0.9 * R(), R, { amp: 0.2 + 0.8 * R() * R(), lo: 900, hi: 3300, tau: lerp(0.012, 0.05, R()), pan: 0.25 + 0.5 * R() });
  return normalize(edges(reverb([L, Rr], sr, { t60: 1.3, damp: 0.35, wet: 0.4, dry: 0.8, tail: 0.8 }), 1, 200), 0.5);
}
// the ghost of a sleigh: bells at a trot, four beats to the loop
export function sleighLoop(seed = 141, sr = 32000) {
  const R = rng(seed), secs = 2.4, n = floor(secs * sr), L = new Float32Array(n + sr), Rr = new Float32Array(n + sr);
  for (let b = 0; b < 8; b++) for (let i = 0, c = b % 2 ? 7 : 13; i < c; i++) ping(L, Rr, sr, b * 0.3 + pow(R(), 1.6) * 0.1, R, { amp: (b % 2 ? 0.35 : 0.7) * (0.3 + 0.7 * R()), lo: 2100, hi: 4700, tau: lerp(0.05, 0.13, R()), pan: 0.2 + 0.6 * R() });
  const w = reverb([L, Rr], sr, { t60: 2, damp: 0.3, wet: 0.6, dry: 0.6, tail: 1 });
  return normalize({ sr, ch: w.ch.map((c) => foldLoop(c, n)) }, 0.55);
}
export function windowRattle(seed = 151, sr = 32000) {
  const R = rng(seed), n = floor(0.95 * sr), ch = [0, 1].map(() => {
    const x = new Float32Array(n), m = new Modes([[930, 0.012, 0.6], [1710, 0.012, 0.8], [2660, 0.009, 0.8], [4120, 0.006, 0.6], [5900, 0.004, 0.35], [240, 0.012, 0.9]].map(([f, t, g]) => [f * lerp(0.93, 1.07, R()), t, g]), sr);
    let next = 0, a = 0, b = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      if (i >= next) { a = exp(-t * 4.6) * lerp(0.3, 1, R()); b = 14; next = i + sr / (lerp(34, 19, t) * lerp(0.7, 1.4, R())); }
      x[i] = m.run(b > 0 ? (b-- / 14) * a * (0.6 + 0.8 * (R() - 0.5)) : 0);
    }
    return x;
  });
  return normalize(edges(dcBlock(reverb(ch, sr, { t60: 1.1, damp: 0.4, wet: 0.35, dry: 0.9, tail: 0.7 })), 1, 150), 0.6);
}
export function snowSlide(seed = 161, sr = 24000) {
  const R = rng(seed), n = floor(1.9 * sr), fall = 1.15 + 0.25 * R();
  const ch = [0, 1].map((c) => {
    const q = rng(seed + 3 + c), x = new Float32Array(n), f = new SVF(600, 0.7, sr), low = new SVF(170, 0.8, sr);
    const env = curve([[0, 0], [0.25, 0.22], [fall - 0.12, 0.55], [fall, 0.1], [fall + 0.05, 0]]), hz = curve([[0, 500], [fall * 0.8, 2100], [fall, 800]]);
    for (let i = 0; i < n; i++) {
      const t = i / sr; if ((i & 31) === 0) f.set(hz(t), 0.7);
      const w = q() * 2 - 1, g = q() < 0.02 ? 2.4 : 1;
      let v = f.bp(w * g) * env(t);
      const d = t - fall; if (d > 0) v += low.lp(w) * exp(-d * 13) * 3.4 + sin(TAU * (52 * d + 1.3 * (1 - exp(-d * 24)))) * exp(-d * 11) * 0.75 + f.bp(w) * exp(-d * 9) * 0.4;
      x[i] = v;
    }
    return x;
  });
  return normalize(edges(dcBlock(reverb(ch, sr, { t60: 1.2, damp: 0.5, wet: 0.3, dry: 0.9, tail: 0.7 })), 3, 200), 0.75);
}
// lake ice: high notes outrun low ones through the plate, so every crack arrives as a falling 'pew'
export function iceCrack(seed = 171, { deep = 0.5 } = {}, sr = 24000) {
  const R = rng(seed), n = floor(1.3 * sr), x = new Float32Array(n), hits = 3 + floor(R() * 4);
  let t0 = 0.01;
  for (let h = 0; h < hits; h++) {
    const a = pow(0.66, h) * lerp(0.7, 1, R()), top = lerp(5200, 8200, R()) * pow(0.85, h), end = lerp(140, 420, R()), tau = lerp(0.014, 0.035, R()) * (1 + h * 0.4), len = floor(0.42 * sr), n0 = floor(t0 * sr);
    let ph = 0;
    for (let i = 0; i < len && n0 + i < n; i++) {
      const t = i / sr, f = end + (top - end) * exp(-t / tau); ph += TAU * f / sr;
      x[n0 + i] += sin(ph) * a * exp(-t / 0.085) * min(1, i / 8) * 0.8 + (i < 90 ? (R() * 2 - 1) * a * (1 - i / 90) * 0.6 : 0);
    }
    t0 += lerp(0.03, 0.2, R());
  }
  for (let i = 0; i < n; i++) { const t = i / sr; x[i] += sin(TAU * (47 * t + 1.1 * (1 - exp(-t * 18)))) * exp(-t * 5.5) * deep * min(1, i / 40); }
  return normalize(edges(dcBlock(reverb(x, sr, { t60: 3.4, damp: 0.3, wet: 0.75, dry: 0.7, tail: 2.2, size: 1.5 })), 1, 400), 0.72);
}
export function iceGroan(seed = 181, sr = 24000) {
  const R = rng(seed), dur = lerp(2.1, 3, R()), n = floor(dur * sr), x = new Float32Array(n), base = lerp(58, 88, R());
  const f = curve([[0, base], [dur * 0.3, base * lerp(1.1, 1.5, R())], [dur * 0.65, base * lerp(0.75, 0.95, R())], [dur, base * lerp(1, 1.3, R())]]), env = curve([[0, 0], [dur * 0.25, 1], [dur * 0.5, 0.45], [dur * 0.7, 0.9], [dur, 0]]);
  const r1 = new SVF(230, 5, sr), r2 = new SVF(470, 7, sr), r3 = new SVF(860, 9, sr);
  let ph = 0, w = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sr; w = w * 0.996 + (R() - 0.5) * 0.09;
    ph += f(t) * (1 + w * 0.12) / sr; if (ph >= 1) ph -= 1;
    const s = pow(1 - ph, 3) - 0.25 + (R() - 0.5) * 0.12, e = env(t) * (0.75 + 0.5 * w);
    if ((i & 63) === 0) { r1.set(230 * (1 + 0.3 * w), 5); r2.set(470 * (1 - 0.25 * w), 7); }
    x[i] = (r1.bp(s) * 1.2 + r2.bp(s) * 0.7 + r3.bp(s) * 0.35) * e;
  }
  return normalize(edges(dcBlock(reverb(x, sr, { t60: 3.8, damp: 0.45, wet: 0.7, dry: 0.7, tail: 2.2, size: 1.6 })), 5, 500), 0.7);
}

// ---------------------------------------------------------------- far away

export function towerBell(hz = 110, sr = 24000) {
  const n = floor(9 * sr), x = new Float32Array(n), R = rng(7);
  for (const [k, g, tau] of [[0.5, 0.55, 5.2], [1, 0.8, 3.6], [1.189, 0.62, 2.7], [1.5, 0.3, 2], [2, 0.85, 1.9], [2.51, 0.28, 1.1], [2.99, 0.35, 0.9], [4.02, 0.22, 0.55], [5.4, 0.12, 0.3]]) {
    for (const d of [0, 0.0017]) { // every partial beats against its twin
      const w = TAU * hz * k * (1 + d) / sr, c = 2 * cos(w), r = exp(-1 / (tau * sr)), ph = R() * TAU;
      let y1 = sin(ph - w), y2 = sin(ph - 2 * w), e = g * 0.5;
      for (let i = 0; i < n; i++) { const y = c * y1 - y2; y2 = y1; y1 = y; e *= r; x[i] += y * e * min(1, i / 90); }
    }
  }
  const s = new SVF(900, 0.8, sr);
  for (let i = 0; i < 700; i++) x[i] += s.bp(R() * 2 - 1) * exp(-i / 160) * 0.5;
  return normalize(edges(dcBlock(reverb(lowpass(x, 1700, sr), sr, { t60: 4.5, damp: 0.45, wet: 0.7, dry: 0.7, tail: 0.6, size: 1.7, pre: 0.05 })), 2, 1500), 0.7);
}
export function howl(seed = 191, sr = 24000) {
  const R = rng(seed), dur = lerp(3, 4.1, R()), n = floor(dur * sr), x = new Float32Array(n), b = lerp(300, 370, R());
  const f = curve([[0, b * 0.72], [0.5, b * 1.42], [dur * 0.55, b * 1.36], [dur * 0.8, b * 1.18], [dur, b * 0.78]]), env = curve([[0, 0], [0.45, 0.8], [dur * 0.5, 1], [dur, 0]]), nb = new SVF(b * 2.2, 2, sr);
  let ph = 0, w = 0;
  for (let i = 0; i < n; i++) { const t = i / sr; w = w * 0.9992 + (R() - 0.5) * 0.02; ph += TAU * f(t) * (1 + 0.011 * w + 0.006 * sin(TAU * 4.6 * t) * smooth(t - 1)) / sr; const e = env(t); x[i] = (sin(ph) + 0.34 * e * sin(2 * ph + 0.4) + 0.13 * e * sin(3 * ph + 1.1) + nb.bp(R() * 2 - 1) * 0.05) * e; }
  return normalize(edges(dcBlock(reverb(lowpass(x, 1300, sr), sr, { t60: 4.8, damp: 0.4, wet: 1, dry: 0.35, tail: 3, size: 1.8, pre: 0.06 })), 10, 900), 0.6);
}
export function reindeerCall(seed = 201, sr = 24000) {
  const R = rng(seed), n = floor(2.4 * sr), x = new Float32Array(n), f1 = new SVF(360, 4, sr), f2 = new SVF(900, 5, sr);
  let t0 = 0.05;
  for (let g = 0; g < 3; g++) {
    const d = lerp(0.3, 0.62, R()), n0 = floor(t0 * sr), len = floor(d * sr), hz = lerp(78, 112, R()); let ph = 0;
    for (let i = 0; i < len && n0 + i < n; i++) { const u = i / len, h = hz * (1.12 - 0.3 * u) * (1 + 0.07 * (R() - 0.5)); ph += h / sr; if (ph >= 1) ph -= 1; const s = (pow(1 - ph, 4) - 0.2) * (0.7 + 0.5 * sin(TAU * 27 * i / sr)) + (R() - 0.5) * 0.35, e = pow(sin(PI * min(1, u * 1.01)), 0.6); x[n0 + i] += (f1.bp(s) + 0.55 * f2.bp(s)) * e; }
    t0 += d + lerp(0.12, 0.3, R());
  }
  return normalize(edges(dcBlock(reverb(lowpass(x, 1400, sr), sr, { t60: 4, damp: 0.45, wet: 0.95, dry: 0.4, tail: 2.6, size: 1.7, pre: 0.05 })), 4, 700), 0.6);
}
// the first robin after the longest night
export function robin(seed = 211, sr = 32000) {
  const R = rng(seed), n = floor(2.6 * sr), x = new Float32Array(n);
  let t = 0.02;
  while (t < 2.2) {
    const trill = R() < 0.35, reps = trill ? 3 + floor(R() * 4) : 1, base = lerp(2700, 5400, R()), bend = lerp(-0.3, 0.38, R()), d = trill ? lerp(0.035, 0.055, R()) : lerp(0.06, 0.17, R()), a = lerp(0.35, 1, R()), wob = R() < 0.4 ? lerp(24, 40, R()) : 0;
    for (let q = 0; q < reps; q++) {
      const n0 = floor(t * sr), len = floor(d * sr); let ph = 0;
      for (let i = 0; i < len && n0 + i < n; i++) { const u = i / len; ph += TAU * base * (1 + bend * u + (wob ? 0.045 * sin(TAU * wob * i / sr) : 0)) / sr; x[n0 + i] += (sin(ph) + 0.06 * sin(2 * ph)) * pow(sin(PI * u), 0.8) * a; }
      t += d * 1.25;
    }
    t += R() < 0.18 ? lerp(0.12, 0.3, R()) : lerp(0.005, 0.05, R());
  }
  return normalize(edges(reverb(x, sr, { t60: 1.5, damp: 0.3, wet: 0.35, dry: 0.8, tail: 1 }), 2, 250), 0.5);
}

// ---------------------------------------------------------------- wind, in layers that are faded against each other

// smooth noise in -1..1 that closes on itself after `n` samples; `hz` is roughly its fastest movement
function drift(n, sr, hz, R) {
  const secs = n / sr, k1 = max(2, Math.round(hz * secs)), k0 = max(1, floor(k1 / 7)), m = floor(secs * 60), pts = new Float32Array(m + 1);
  for (let k = k0; k <= k1; k++) { const a = pow(k, -0.55), ph = R() * TAU, w = TAU * k / m; for (let i = 0; i < m; i++) pts[i] += a * sin(ph + w * i); }
  pts[m] = pts[0];
  let pk = 1e-9; for (const v of pts) pk = max(pk, abs(v));
  return (i) => { const p = (i % n) / n * m, j = min(m - 1, floor(p)); return lerp(pts[j], pts[j + 1], p - j) / pk; };
}
// open = one spare second at the end, not crossfaded here: the baker closes the loop after its last filter has run
function windBed(sr, secs, seed, voice, open = false) {
  const n = floor(sr * secs), x = open ? sr : floor(sr * 0.8);
  const ch = [0, 1].map((c) => {
    const R = rng(seed + c * 307), p = pinkGen(rng(seed + 50 + c * 91)), raw = new Float32Array(n + x), v = voice(R, p, n, sr);
    for (let i = 0; i < 6000; i++) p();
    for (let i = 0; i < raw.length; i++) raw[i] = v(i);
    return open ? raw : xfadeLoop(raw, n);
  });
  return normalize(dcBlock({ sr, ch }), 0.75);
}
export const windLow = (sr = 48000) => windBed(sr, 10, 301, (R, p, n) => {
  const a = drift(n, sr, 0.5, R), f = drift(n, sr, 0.35, R), l1 = new SVF(170, 0.8, sr), l2 = new SVF(300, 0.7, sr), b = new SVF(230, 1.6, sr);
  return (i) => { if ((i & 63) === 0) { l1.set(170 * (1 + 0.3 * f(i)), 0.8); b.set(300 * (1 + 0.22 * f(i)), 1.3); } const w = p(); return (l2.lp(l1.lp(w)) * 1.15 + b.bp(w) * 1.05) * (0.72 + 0.28 * a(i)); };
}, true);
export const windMid = (sr = 48000) => windBed(sr, 11, 311, (R, p, n) => {
  const a = drift(n, sr, 0.7, R), f = drift(n, sr, 0.45, R), fl = drift(n, sr, 6, R), b1 = new SVF(430, 1.3, sr), b2 = new SVF(900, 1.7, sr);
  return (i) => { if ((i & 63) === 0) { b1.set(430 * pow(2, 0.55 * f(i)), 1.3); b2.set(880 * pow(2, 0.6 * f(i)), 1.8); } const w = p(); return (b1.bp(w) + b2.bp(w) * 0.42 * (0.6 + 0.4 * f(i))) * (0.68 + 0.27 * a(i) + 0.08 * fl(i)); };
});
export const windGust = (sr = 48000) => windBed(sr, 9, 321, (R, p, n) => {
  const a = drift(n, sr, 1.1, R), f = drift(n, sr, 0.9, R), fl = drift(n, sr, 9, R), b1 = new SVF(700, 1, sr), b2 = new SVF(1500, 1.2, sr), h = new SVF(4200, 0.7, sr), gr = rng(77);
  let grain = 0;
  return (i) => {
    if ((i & 63) === 0) { b1.set(680 * pow(2, 0.5 * f(i)), 1); b2.set(1500 * pow(2, 0.45 * f(i)), 1.2); }
    if (gr() < 0.0011) grain = 0.4 + gr();                       // driven snow stings the stones
    grain *= 0.994;
    const w = p(); return (b1.bp(w) + b2.bp(w) * 0.6 + h.hp(w) * (0.1 + 0.2 * grain)) * (0.66 + 0.24 * a(i) + 0.13 * fl(i));
  };
});
export const windSing = (sr = 48000) => windBed(sr, 12, 331, (R, p, n) => {
  const tones = [[293.66, 26, 0.55], [440, 34, 0.8], [587.33, 42, 1], [880, 50, 0.5]].map(([hz, q, g]) => ({ hz, q, g, a: drift(n, sr, 0.42, R), d: drift(n, sr, 0.3, R), s1: new SVF(hz, q, sr), s2: new SVF(hz, q * 0.6, sr) }));
  return (i) => {
    const w = p(); let s = 0;
    for (const t of tones) {
      if ((i & 63) === 0) { const hz = t.hz * pow(2, 0.028 * t.d(i)); t.s1.set(hz, t.q); t.s2.set(hz, t.q * 0.6); t.e = pow(max(0, 0.5 + 0.62 * t.a(i)), 1.8) * t.g; }
      s += t.s2.bp(t.s1.bp(w)) * t.e;
    }
    return s * 6;
  };
});
// after a held breath the air comes back all at once
export function windRush(seed = 221, sr = 48000) {
  const n = floor(2 * sr), env = curve([[0, 0.02], [0.17, 1], [0.6, 0.5], [2, 0]]), hz = curve([[0, 260], [0.2, 1250], [0.8, 560], [2, 280]]);
  const ch = [0, 1].map((c) => {
    const p = pinkGen(rng(seed + c * 31)), b = new SVF(400, 0.9, sr), l = new SVF(210, 0.8, sr), h = new SVF(3300, 0.7, sr), o = new Float32Array(n), off = c * 0.02;
    for (let i = 0; i < n; i++) { const t = max(0, i / sr - off); if ((i & 31) === 0) b.set(hz(t), 0.9); const w = p(), e = env(t); o[i] = (b.bp(w) + l.lp(w) * 0.8 + h.hp(w) * 0.16 * e) * e; }
    return o;
  });
  return normalize(edges(dcBlock({ sr, ch }), 3, 300), 0.75);
}
// he is reading: they shush each other
export function crowdShush(seed = 231, sr = 24000) {
  return crowd(sr, 1.2, 6, seed, (m, R) => {
    const t0 = R() * 0.38, d = lerp(0.32, 0.66, R()), n0 = floor(t0 * sr), len = floor(d * sr), a = new SVF(lerp(2900, 3700, R()), 2, sr), b = new SVF(lerp(5200, 6600, R()), 1.6, sr), g = lerp(0.35, 1, R());
    for (let i = 0; i < len && n0 + i < m.length; i++) { const u = i / len, w = R() * 2 - 1; m[n0 + i] += (a.bp(w) + 0.6 * b.bp(w)) * smooth(u / 0.18) * pow(1 - u, 0.8) * g; }
  });
}

// two peaks let go at once, far behind the cathedral: a long roll that grows, breaks into boulders and settles as powder
export function avalanche(seed = 241, sr = 48000) {
  const n = floor(9.2 * sr), R = rng(seed), big = curve([[0, 0], [1.2, 0.35], [3.4, 1], [5.8, 0.62], [9.2, 0]]), pow1 = curve([[0, 0], [2, 0.3], [4.4, 0.85], [6.5, 0.6], [9.2, 0]]);
  const rocks = Array.from({ length: 46 }, () => ({ t: 0.9 + 6.4 * pow(R(), 0.8), f: lerp(46, 120, R()), a: pow(R(), 2.2), pan: R(), d: lerp(0.05, 0.16, R()) }));
  const ch = [0, 1].map((c) => {
    const p = pinkGen(rng(seed + 3 + c)), q = rng(seed + 9 + c), low = new SVF(120, 0.8, sr), mid = new SVF(330, 0.8, sr), air = new SVF(900, 0.6, sr), o = new Float32Array(n), off = c * 0.35;
    let g = 0.6, gt = 0.6, next = 0;
    for (let i = 0; i < n; i++) {
      const t = max(0, i / sr - off * 0.4), u = t / 9.2;
      if (i >= next) { gt = 0.45 + 0.55 * q(); next = i + sr * lerp(0.03, 0.13, q()); }
      g += (gt - g) * 0.0016;
      if ((i & 63) === 0) { low.set(lerp(150, 95, u), 0.8); mid.set(lerp(420, 240, u), 0.8); }
      const w = p(); o[i] = low.lp(w) * big(t) * g * 1.5 + mid.bp(w) * big(t) * g * 0.95 + air.bp(w) * pow1(t) * 0.22;
    }
    for (const r of rocks) {
      const n0 = floor((r.t + off * 0.2) * sr), len = floor(r.d * 7 * sr), gain = r.a * big(r.t) * 0.5 * (c ? sqrt(r.pan) : sqrt(1 - r.pan)), b = new SVF(r.f * 4.2, 2, sr);
      for (let i = 0; i < len && n0 + i < n; i++) { const t = i / sr, e = exp(-t / r.d) * min(1, i / 90); o[n0 + i] += (sin(TAU * r.f * t * (1 - 0.3 * t)) * 0.8 + b.bp(q() * 2 - 1) * 1.1) * e * gain; }
    }
    return o;
  });
  return normalize(edges(dcBlock({ sr, ch }), 20, 900), 0.75);
}

// one of them, alone, braver than the rest: "hey! ... hey!"  You are meant to turn your head.
export function elfHey(seed = 251, sr = 24000) {
  const up = lerp(0.94, 1.08, rng(seed)());
  return crowd(sr, 1.1, 1, seed, (m, R) => {
    const h = new SVF(1900, 0.8, sr);
    for (const [t0, dur, a, top] of [[0.01, 0.2, 0.75, 690], [0.36, 0.42, 1, 860]]) {
      const n0 = floor(t0 * sr), len = floor(0.07 * sr);
      for (let i = 0; i < len; i++) m[n0 + i] += h.bp(R() * 2 - 1) * sin(PI * i / len) * 0.5 * a;                  // the h
      sing(m, sr, t0 + 0.045, { dur, f0: curveU([[0, 560 * up], [0.28, top * up], [1, 600 * up]]), vowels: ['e', 'e', 'i'], env: swell(0.1, 0.45), breath: 0.22, voiced: 1, k: SMALL * 1.05, amp: 1.5 * a, R });
    }
  }, { t60: 1.1, wet: 0.35, dry: 1 });
}
