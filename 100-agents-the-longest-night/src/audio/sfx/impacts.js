// Combat sounds: the blade, the crozier, deflects, slams, blasts, tells.
// Every sound is computed sample by sample below and baked to assets/sfx offline; the game never loads this file.
// Layers are loudness-normalised before their gain `g`, so g reads as "how loud is this layer in the mix".

const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

function prng(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };

class Kit {
  constructor(sr, dur, seed, ch) {
    this.sr = sr; this.n = Math.ceil(sr * dur); this.rand = prng(seed);
    this.L = new Float32Array(this.n); this.R = ch === 2 ? new Float32Array(this.n) : null;
  }
  r(a = 0, b = 1) { return a + (b - a) * this.rand(); }
  pick(a) { return a[Math.floor(this.rand() * a.length)]; }

  // breakpoints [[t,v],...] -> one value per sample
  curve(n, pts, lin) {
    const out = new Float32Array(n);
    if (typeof pts === 'number') return out.fill(pts);
    const sr = this.sr, m = pts.length;
    let end = 0;
    for (let s = 0; s < m - 1; s++) {
      const v0 = pts[s][1], v1 = pts[s + 1][1];
      const a = Math.max(0, Math.round(pts[s][0] * sr)), b1 = Math.round(pts[s + 1][0] * sr), b = Math.min(n, b1), len = Math.max(1, b1 - a);
      if (lin) { for (let i = a; i < b; i++) out[i] = v0 + (v1 - v0) * (i - a) / len; }
      else {
        const e0 = Math.max(v0, 1e-4), k = Math.pow(Math.max(v1, 1e-4) / e0, 1 / len);
        let v = e0; for (let i = a; i < b; i++) { out[i] = v; v *= k; }
      }
      end = Math.max(end, b);
    }
    const last = pts[m - 1][1];
    for (let i = end; i < n; i++) out[i] = last;
    return out;
  }

  rawNoise(n, color) {
    const x = new Float32Array(n), r = this.rand;
    if (color === 'pink') {
      let a = 0, b = 0, c = 0;
      for (let i = 0; i < n; i++) { const w = r() * 2 - 1; a = .99765 * a + w * .0990460; b = .963 * b + w * .2965164; c = .57 * c + w * 1.0526913; x[i] = (a + b + c + w * .1848) * .25; }
    } else if (color === 'brown') {
      let a = 0; for (let i = 0; i < n; i++) { a = (a + .02 * (r() * 2 - 1)) / 1.02; x[i] = a * 3.5; }
    } else for (let i = 0; i < n; i++) x[i] = r() * 2 - 1;
    return x;
  }

  // state variable filter with a moving cutoff
  svf(x, f, q, type) {
    const n = x.length, sr = this.sr, fc = typeof f === 'number' ? null : this.curve(n, f), k = 1 / q;
    let a = 0, b = 0, a1 = 0, a2 = 0, a3 = 0;
    for (let i = 0; i < n; i++) {
      if ((i & 15) === 0) { const g = Math.tan(Math.PI * clamp(fc ? fc[i] : f, 10, sr * .46) / sr); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; }
      const v0 = x[i], v3 = v0 - b, v1 = a1 * a + a2 * v3, v2 = b + a2 * a + a3 * v3;
      a = 2 * v1 - a; b = 2 * v2 - b;
      x[i] = type === 'lp' ? v2 : type === 'hp' ? v0 - k * v1 - v2 : k * v1;
    }
    return x;
  }

  // slow random wobble 0..1 (turbulence)
  wobble(n, rate) {
    const out = new Float32Array(n), step = this.sr / rate; let a = this.rand(), b = this.rand(), p = 0;
    for (let i = 0; i < n; i++) { if (p >= 1) { p -= 1; a = b; b = this.rand(); } const u = (1 - Math.cos(p * Math.PI)) / 2; out[i] = a + (b - a) * u; p += 1 / step; }
    return out;
  }

  static peak(x) { let p = 0; for (let i = 0; i < x.length; i++) { const a = Math.abs(x[i]); if (a > p) p = a; } return p; }
  // how loud a layer is: its loudest 25 ms, so a burst of noise counts as much as a tone of the same gain
  static loud(x, sr) {
    const w = Math.max(1, Math.round(sr * .025)), n = x.length; let s = 0, m = 0;
    for (let i = 0; i < n; i++) { s += x[i] * x[i]; if (i >= w) s -= x[i - w] * x[i - w]; if (s > m) m = s; }
    return Math.max(Kit.peak(x) * .5, Math.sqrt(m / Math.min(w, n)) * 1.414);
  }
  static drive(x, amt) { if (!amt) return x; const c = 1 / Math.tanh(1 + amt); for (let i = 0; i < x.length; i++) x[i] = Math.tanh(x[i] * (1 + amt)) * c; return x; }

  add(x, t, g, pan = 0, norm = true) {
    const o = Math.round(t * this.sr), i0 = o < 0 ? -o : 0, n = Math.min(x.length, this.n - o);
    if (norm) { const p = Kit.loud(x, this.sr); if (p < 1e-9) return; g /= p; }
    const L = this.L, R = this.R;
    if (!R) { for (let i = i0; i < n; i++) L[o + i] += x[i] * g; return; }
    const a = (clamp(pan, -1, 1) + 1) * Math.PI / 4, gl = Math.cos(a) * 1.2 * g, gr = Math.sin(a) * 1.2 * g;
    for (let i = i0; i < n; i++) { L[o + i] += x[i] * gl; R[o + i] += x[i] * gr; }
  }

  noise({ t = 0, d, env, f = 1000, q = .8, type = 'bp', color = 'white', f2, q2, type2, drive = 0, turb = 0, rate = 60, g = 1, pan = 0, wide = 0 }) {
    const n = Math.max(1, Math.min(Math.ceil(d * this.sr), this.n - Math.round(t * this.sr)));
    const make = () => {
      const x = this.rawNoise(n, color);
      this.svf(x, f, q, type); if (f2) this.svf(x, f2, q2 ?? q, type2 ?? type);
      const e = this.curve(n, env), w = turb ? this.wobble(n, rate) : null;
      for (let i = 0; i < n; i++) x[i] *= e[i] * (w ? 1 - turb + turb * 1.7 * w[i] : 1);
      if (drive) { const p = Kit.peak(x) || 1; for (let i = 0; i < n; i++) x[i] /= p; Kit.drive(x, drive); }
      return x;
    };
    if (this.R && wide) { this.add(make(), t, g * .75, -wide); this.add(make(), t, g * .75, wide); } else this.add(make(), t, g, pan);
  }

  tone({ t = 0, d, f, env, shape = 'sin', drive = 0, fm = 0, ratio = 2, am = 0, amRate = 20, g = 1, pan = 0, phase = 0 }) {
    const sr = this.sr, n = Math.max(1, Math.min(Math.ceil(d * sr), this.n - Math.round(t * sr))), x = new Float32Array(n);
    const fc = this.curve(n, f), e = this.curve(n, env), ix = fm ? this.curve(n, fm) : null, ar = am ? this.curve(n, amRate) : null;
    let p = phase, m = 0, a = 0;
    for (let i = 0; i < n; i++) {
      const w = fc[i] / sr; p += w; if (p > 1) p -= Math.floor(p);
      let ph = p; if (ix) { m += w * ratio; if (m > 1) m -= Math.floor(m); ph += ix[i] * Math.sin(TAU * m) / TAU; }
      let s = shape === 'sin' ? Math.sin(TAU * ph) : shape === 'tri' ? 1 - 4 * Math.abs(((ph % 1) + 1) % 1 - .5) : shape === 'saw' ? 2 * (((ph % 1) + 1) % 1) - 1 : (((ph % 1) + 1) % 1 < .5 ? 1 : -1);
      if (ar) { a += ar[i] / sr; s *= 1 - am * .5 * (1 - Math.cos(TAU * a)); }
      x[i] = s * e[i];
    }
    this.add(Kit.drive(x, drive), t, g, pan);
  }

  // struck solid: parts [[freq, T60, gain], ...], each an exactly decaying resonator; beat = second mode a few Hz away
  modal({ t = 0, parts, g = 1, pan = 0, spread = 0, beat = 0, jitter = .004, bend = 0 }) {
    const sr = this.sr, o = Math.round(t * sr), max = this.n - o; if (max <= 0) return;
    const A = new Float32Array(max), B = this.R ? new Float32Array(max) : null;
    const one = (freq, dec, gain, p) => {
      if (freq > sr * .45 || freq < 15) return;
      const w = TAU * freq / sr, r = Math.exp(-6.9078 / (dec * sr)), n = Math.min(max, Math.ceil(dec * 1.25 * sr)), c = 2 * Math.cos(w) * r, r2 = r * r;
      const a = (p + 1) * Math.PI / 4, gl = B ? Math.cos(a) * 1.3 : 1, gr = Math.sin(a) * 1.3;
      if (bend) { let ph = 0, amp = gain; for (let i = 0; i < n; i++) { ph += w * (1 + bend * Math.exp(-i / sr / .06)); amp *= r; const s = Math.sin(ph) * amp; A[i] += s * gl; if (B) B[i] += s * gr; } return; }
      let y1 = Math.sin(w) * gain, y2 = 0;
      for (let i = 0; i < n; i++) { const y = c * y1 - r2 * y2; y2 = y1; y1 = y; A[i] += y2 * gl; if (B) B[i] += y2 * gr; }
    };
    for (const [f0, dec, gain] of parts) {
      const f = f0 * (1 + this.r(-jitter, jitter)), p = clamp(pan + this.r(-spread, spread), -1, 1);
      one(f, dec, gain, p); if (beat) one(f + beat * this.r(.6, 1.4), dec * .9, gain * .6, -p);
    }
    let p = Kit.peak(A); if (B) p = Math.max(p, Kit.peak(B)); if (p < 1e-9) return;
    const k = g / p, L = this.L, R = this.R;
    for (let i = 0; i < max; i++) { L[o + i] += A[i] * k; if (B) R[o + i] += B[i] * k; }
  }

  // debris: n small ringing chips scattered over d seconds, denser + louder at the start
  chips({ t = 0, d, n, f, dec, g = 1, bias = 2, fall = 1.5, wide = .6, body = 0 }) {
    const sr = this.sr, o = Math.round(t * sr), max = this.n - o; if (max <= 0) return;
    const A = new Float32Array(max), B = this.R ? new Float32Array(max) : null;
    for (let j = 0; j < n; j++) {
      const u = Math.pow(this.rand(), bias), at = Math.round(u * d * sr), amp = Math.pow(1 - u, fall) * this.r(.25, 1);
      const freq = f[0] * Math.pow(f[1] / f[0], this.rand()), dc = this.r(dec[0], dec[1]), p = this.r(-wide, wide), a = (p + 1) * Math.PI / 4, gl = B ? Math.cos(a) * 1.3 : 1, gr = Math.sin(a) * 1.3;
      const modes = body ? [1, this.r(1.5, 1.9), this.r(2.4, 3.1)] : [1];
      for (let mi = 0; mi < modes.length; mi++) {
        const w = TAU * Math.min(freq * modes[mi], sr * .44) / sr, r = Math.exp(-6.9078 / (dc * sr) * (1 + mi * .8)), c = 2 * Math.cos(w) * r, r2 = r * r, m = Math.min(max - at, Math.ceil(dc * sr));
        let y1 = Math.sin(w) * amp / (1 + mi), y2 = 0;
        for (let i = 0; i < m; i++) { const y = c * y1 - r2 * y2; y2 = y1; y1 = y; A[at + i] += y2 * gl; if (B) B[at + i] += y2 * gr; }
      }
    }
    let p = Kit.peak(A); if (B) p = Math.max(p, Kit.peak(B)); if (p < 1e-9) return;
    const k = g / p;
    for (let i = 0; i < max; i++) { this.L[o + i] += A[i] * k; if (B) this.R[o + i] += B[i] * k; }
  }

  // tearing cloth, cracking ice, burning wood: noise let through by random little snaps
  snaps({ t = 0, d, rateHz, env, f = 3500, q = .7, type = 'bp', len = .0016, g = 1, pan = 0, color = 'white' }) {
    const sr = this.sr, n = Math.max(1, Math.min(Math.ceil(d * sr), this.n - Math.round(t * sr))), x = this.rawNoise(n, color), rc = this.curve(n, rateHz), e = this.curve(n, env), k = Math.exp(-1 / (len * sr));
    let a = 0; for (let i = 0; i < n; i++) { if (this.rand() < rc[i] / sr) a = Math.max(a, this.r(.25, 1)); a *= k; x[i] *= a * e[i]; }
    this.add(this.svf(x, f, q, type), t, g, pan);
  }

  reverse(from, to) { // turns a stretch of the sound around in time
    const a = Math.round(from * this.sr), b = Math.min(this.n, Math.round(to * this.sr));
    for (const c of [this.L, this.R]) if (c) c.subarray(a, b).reverse();
  }

  finish({ drive = .35, hp = 24, lp = 0, fade = .03, soft = .0004 } = {}) {
    const chs = this.R ? [this.L, this.R] : [this.L], n = this.n, sr = this.sr;
    for (const c of chs) { this.svf(c, hp, .7, 'hp'); if (lp) this.svf(c, lp, .7, 'lp'); }
    let p = 0; for (const c of chs) p = Math.max(p, Kit.peak(c)); if (p < 1e-9) p = 1;
    const fo = Math.max(1, Math.round(fade * sr)), fi = Math.max(1, Math.round(soft * sr));
    for (const c of chs) {
      for (let i = 0; i < n; i++) c[i] /= p;
      Kit.drive(c, drive);
      for (let i = 0; i < fi; i++) c[i] *= i / fi;
      for (let i = 0; i < fo && i < n; i++) { const u = i / fo; c[n - 1 - i] *= u * u * (3 - 2 * u); }
      for (let i = 0; i < n; i++) c[i] *= .9;
    }
    return this.R ? { L: this.L, R: this.R } : this.L;
  }
}

// ------------------------------------------------------------------------------------------------ materials
const D5 = 587.33, D3 = 146.83, D2 = 73.42;
const note = (semi, base = D5) => base * Math.pow(2, semi / 12);
const THEME = [0, 7, 8, 5, 7, 3, 2, -1, 0]; // D A Bb G A F E C# D: deflect him again and again and you play his own theme against him

const scaled = (f, dec, ratios) => ratios.map(([r, d, g]) => [f * r, dec * d, g]);
const blade = (f, dec = 1, bright = 1) => scaled(f, dec, [[1, 1, 1], [2.0, .85, .5 * bright], [2.756, .7, .75 * bright], [4.07, .5, .4 * bright], [5.404, .42, .5 * bright], [6.71, .3, .26 * bright], [8.933, .24, .3 * bright], [11.2, .16, .16 * bright], [13.34, .13, .15 * bright]]);
const iron = (f, dec = 1, bright = 1) => scaled(f, dec, [[1, 1, 1], [1.587, .9, .8], [2.24, .7, .75 * bright], [2.92, .62, .6 * bright], [4.16, .45, .5 * bright], [5.43, .33, .36 * bright], [6.79, .25, .28 * bright], [8.21, .19, .2 * bright], [10.4, .13, .14 * bright]]);
const bell = (f, dec = 1, bright = 1) => scaled(f, dec, [[.5, 1.25, .55], [1, 1, .9], [1.2, .8, .75], [1.5, .6, .4], [2, .62, 1], [2.51, .4, .4 * bright], [2.67, .38, .35 * bright], [3.01, .32, .45 * bright], [4.17, .22, .32 * bright], [5.43, .15, .22 * bright], [6.8, .11, .15 * bright]]);
const wood = (f, dec = 1) => scaled(f, dec, [[1, 1, 1], [1.72, .7, .7], [2.63, .5, .55], [3.9, .32, .35], [5.6, .2, .2]]);

// weight: a falling sine, driven so that its harmonics still say 'heavy' on a laptop, plus the knock you feel in the chest
function sub(k, t, f0, f1, d, g, drive = .8) {
  k.tone({ t, d, f: [[0, f0], [d * .22, f0 * .45 + f1 * .55], [d, f1]], env: [[0, .0001], [.003, 1], [d * .25, .55], [d, 0]], drive: drive * 2 + .8, g: g * .42 });
  k.tone({ t, d: Math.min(.12, d * .5), f: [[0, f0 * 3.1], [.03, f0 * 1.9], [.12, f0 * 1.5]], env: [[0, .0001], [.002, 1], [Math.min(.12, d * .5), 0]], drive: 1.2, g: g * .34 });
}
const crack = (k, t, g, hp = 2600, d = .014) => k.noise({ t, d, type: 'hp', f: hp, env: [[0, 1], [d * .2, .7], [d, 0]], g });

// air pushed aside by something of a given size. pk = moment of the loudest point
function whoosh(k, { t = 0, pk = .06, d = .32, lo = 420, hi = 2600, end = 480, q = 1.1, g = 1, edge = .3, body = .5, whistle = .25, flutter = .4, rate = 70, wide = 0 }) {
  const e = (w, tail) => [[0, 0], [pk * .45, .12], [pk * (1 - .12 * w), .8], [pk, 1], [pk + (d - pk) * .3 * tail, .32], [pk + (d - pk) * .65 * tail, .07], [d, 0]];
  k.noise({ t, d, color: 'pink', f: [[0, lo], [pk, hi], [d, end]], q, env: e(1, 1), turb: flutter, rate, g, wide });
  if (body) k.noise({ t, d, color: 'pink', f: [[0, lo * .45], [pk, hi * .28], [d, end * .4]], q: .9, env: e(.6, 1.1), turb: flutter * .7, rate: rate * .5, g: g * body });
  if (edge) k.noise({ t, d: Math.min(d, pk * 2.6), type: 'hp', f: 5200, q: .7, env: [[0, 0], [pk * .7, .3], [pk, 1], [pk * 1.6, .16], [pk * 2.6, 0]], g: g * edge, wide });
  if (whistle) k.noise({ t, d, f: [[0, lo * 1.6], [pk, hi * 1.35], [d, end * 1.3]], q: 14, env: e(1.4, .8), g: g * whistle });
}

function snowBurst(k, { t = 0, d = .6, g = 1, size = 1 }) {
  k.noise({ t, d, color: 'white', type: 'lp', f: [[0, 7000], [.05, 3600 / size], [d, 420]], q: .6, env: [[0, .0001], [.004, 1], [d * .18, .42], [d * .55, .1], [d, 0]], turb: .35, rate: 55, g, wide: .5 });
  k.snaps({ t: t + .01, d: d * .8, rateHz: [[0, 1600], [d * .8, 90]], env: [[0, 1], [d * .3, .4], [d * .8, 0]], f: 2100, q: .8, len: .0022, g: g * .5 });
}

function rip(k, { t = 0, d = .14, g = .4, f = 3200 }) {
  k.snaps({ t, d, rateHz: [[0, 500], [d * .5, 1500], [d, 700]], env: [[0, .3], [d * .35, 1], [d, 0]], f: [[0, f * .8], [d, f * 1.5]], q: .9, len: .0013, g });
}

const jingle = (k, { t = 0, d = .25, n = 14, g = .3, f = [3200, 8200], dec = [.05, .22] }) => k.chips({ t, d, n, f, dec, g, bias: 1.3, fall: .7, body: 1 });

function flames(k, { t = 0, d = 1, g = 1, hi = 1500, pk = .1, crackle = .4 }) {
  k.noise({ t, d, color: 'brown', type: 'lp', f: [[0, hi * .4], [pk, hi], [d, hi * .22]], q: .8, env: [[0, 0], [pk, 1], [pk + (d - pk) * .4, .42], [d, 0]], turb: .75, rate: 17, drive: 1.2, g, wide: .4 });
  k.noise({ t, d, color: 'pink', f: [[0, hi], [pk, hi * 2.4], [d, hi * .7]], q: .7, env: [[0, 0], [pk, 1], [pk + (d - pk) * .3, .3], [d, 0]], turb: .8, rate: 26, g: g * .45, wide: .6 });
  if (crackle) k.snaps({ t: t + pk * .5, d: d - pk * .5, rateHz: [[0, 60], [d - pk * .5, 22]], env: [[0, 1], [(d - pk * .5) * .7, .5], [d - pk * .5, 0]], f: 3000, q: .8, len: .003, g: g * crackle });
}

function boom(k, { t = 0, d = 1.3, g = 1, f0 = 150, f1 = 30, hi = 6500 }) {
  crack(k, t, g * .75, 1600, .02);
  sub(k, t, f0, f1, d * .55, g, 1.6);
  k.noise({ t, d, color: 'pink', type: 'lp', f: [[0, hi], [.06, hi * .42], [.3, 1100], [d, 160]], q: .7, env: [[0, .0001], [.005, 1], [.1, .55], [.4, .2], [d, 0]], turb: .45, rate: 30, drive: 2.4, g: g, wide: .45 });
  k.noise({ t, d: d * .3, color: 'white', f: [[0, 1900], [d * .3, 420]], q: .8, env: [[0, 1], [.04, .6], [d * .3, 0]], drive: 2.6, g: g * .8 });
}

// ------------------------------------------------------------------------------------------------ the list
export const recipes = {};
export const kbps = { 1: 80, 2: 128 };
function def(name, o, draw) {
  const ch = o.ch ?? 1;
  recipes[name] = {
    dur: o.dur, n: o.n ?? 1, level: o.level ?? -16, bus: o.bus ?? 'world', send: o.send ?? .2, ch, loop: !!o.loop, prio: o.prio ?? 4, what: o.what ?? '',
    pcm(sr, i = 0) { const k = new Kit(sr, o.dur, hash(name) + i * 7919, ch); return k.finish(draw(k, i) || undefined); },
  };
}

// ---------------------------------------------------------------- the player's sword: loudest ~50 ms after the start
def('swingLight', { dur: .42, n: 4, level: -19, bus: 'player', send: .12, prio: 1, what: 'light attack 1' }, (k) => {
  whoosh(k, { pk: .055, d: .3, lo: 620, hi: k.r(2700, 3300), end: 620, edge: .4, body: .45, whistle: .32 });
  k.modal({ t: .03, parts: blade(1180 * k.r(.96, 1.05), .34), g: .07 });
});
def('swingLight2', { dur: .42, n: 4, level: -19, bus: 'player', send: .12, prio: 1, what: 'light attack 2, the backhand: higher, quicker' }, (k) => {
  whoosh(k, { pk: .045, d: .27, lo: 760, hi: k.r(3300, 3900), end: 700, edge: .5, body: .36, whistle: .36 });
  k.modal({ t: .025, parts: blade(1330 * k.r(.96, 1.05), .3), g: .08 });
});
def('swingLight3', { dur: .55, n: 3, level: -17, bus: 'player', send: .15, prio: 1, what: 'light attack 3, the finisher overhead' }, (k) => {
  whoosh(k, { pk: .08, d: .42, lo: 380, hi: k.r(2100, 2500), end: 330, edge: .34, body: .8, whistle: .3, rate: 50 });
  k.modal({ t: .05, parts: blade(880 * k.r(.97, 1.03), .45), g: .08 });
});
def('swingHeavy', { dur: .72, n: 3, level: -16.5, bus: 'player', send: .18, prio: 1, what: 'heavy release' }, (k) => {
  whoosh(k, { pk: .1, d: .55, lo: 240, hi: k.r(1550, 1850), end: 210, q: .9, edge: .3, body: 1, whistle: .28, rate: 38 });
  k.tone({ d: .5, f: [[0, 74], [.1, 138], [.5, 62]], env: [[0, 0], [.1, 1], [.26, .35], [.5, 0]], g: .5, drive: .6 });
  k.modal({ t: .07, parts: blade(D5, .6), g: .1 });
});
def('swingSprint', { dur: .6, n: 2, level: -18, bus: 'player', send: .15, prio: 2, what: 'leaping cut out of a sprint' }, (k) => {
  whoosh(k, { pk: .12, d: .46, lo: 300, hi: 2300, end: 300, edge: .4, body: .8, whistle: .34 });
  k.modal({ t: .1, parts: blade(988, .4), g: .09 });
});
def('swingRoll', { dur: .4, n: 2, level: -20, bus: 'player', send: .12, prio: 2, what: 'low sweep rising out of the roll' }, (k) => {
  whoosh(k, { pk: .06, d: .28, lo: 480, hi: 2900, end: 900, edge: .45, body: .5, whistle: .36 });
});
def('swingCounter', { dur: .62, n: 2, level: -17, bus: 'player', send: .2, prio: 2, what: 'spinning cut after a deflect: two turns, the second one bites' }, (k) => {
  whoosh(k, { pk: .05, d: .2, lo: 700, hi: 2600, end: 900, g: .55, edge: .4, body: .4 });
  whoosh(k, { t: .11, pk: .07, d: .4, lo: 700, hi: 3700, end: 420, g: 1, edge: .5, body: .7, whistle: .5 });
  k.modal({ t: .13, parts: blade(note(7), .55), g: .16, beat: 2 });
});
def('swingLunge', { dur: 1.1, n: 2, level: -14.5, bus: 'player', send: .35, ch: 2, prio: 2, what: 'the leap a perfect dodge has earned: a thrust with light on the blade' }, (k) => {
  whoosh(k, { pk: .06, d: .5, lo: 520, hi: 3600, end: 600, edge: .6, body: .8, whistle: .6, wide: .4 });
  k.modal({ t: .02, parts: blade(note(12), .9, 1.2), g: .55, beat: 2, spread: .6, jitter: .0008 });
  for (const [s0, g] of [[19, 1], [24, .7], [31, .35]]) k.tone({ t: 0, d: .9, f: [[0, note(s0) * .94], [.07, note(s0)], [.9, note(s0)]], env: [[0, 0], [.07, 1], [.9, 0]], g: .22 * g, pan: s0 % 2 ? .5 : -.5 });
  sub(k, .03, 170, 60, .2, .6);
});
def('chargeRise', { dur: 1.0, n: 1, level: -24, bus: 'player', send: .2, prio: 2, what: 'heavy held: the steel starts to sing (0.9 s build)' }, (k) => {
  for (const [r, g] of [[1, 1], [2, .5], [2.756, .5], [5.404, .3]]) k.tone({ d: 1, f: [[0, D5 * r * .985], [.9, D5 * r], [1, D5 * r]], env: [[0, 0], [.3, .12], [.9, 1], [1, 0]], am: .7, amRate: [[0, 6], [.9, 23], [1, 23]], g: .3 * g });
  k.noise({ d: 1, f: [[0, 500], [.9, 4200], [1, 4200]], q: 2.2, env: [[0, 0], [.4, .15], [.9, 1], [1, 0]], g: .35 });
  k.tone({ d: 1, f: [[0, 50], [.9, 110], [1, 110]], env: [[0, 0], [.9, 1], [1, 0]], g: .5 });
  return { drive: .1, soft: .02 };
});
def('chargeFull', { dur: .8, n: 1, level: -17, bus: 'player', send: .3, prio: 2, what: 'full charge reached: let go now' }, (k) => {
  k.modal({ parts: blade(note(12), .8), g: .7, beat: 2.2 }); k.modal({ t: .012, parts: [[note(19), .5, 1], [note(24), .4, .6]], g: .3 });
  sub(k, 0, 150, 60, .16, .45);
});
def('riposteStab', { dur: .75, n: 2, level: -12, bus: 'player', send: .22, prio: 2, what: 'riposte: the thrust goes in' }, (k) => {
  k.noise({ d: .09, f: [[0, 2200], [.07, 5200]], q: 1.2, env: [[0, .1], [.05, 1], [.09, 0]], g: .4 });
  crack(k, .06, .7, 2200, .012); sub(k, .06, 170, 44, .34, 1, 1.4);
  k.noise({ t: .06, d: .2, color: 'pink', f: [[0, 1300], [.2, 380]], q: .8, env: [[0, 1], [.04, .5], [.2, 0]], drive: 1.6, g: .8 });
  rip(k, { t: .065, d: .2, g: .4 }); wet(k, .09, .3, .45);
});
def('riposteRip', { dur: .8, n: 2, level: -13, bus: 'player', send: .22, prio: 2, what: 'riposte: twist, tear it out' }, (k) => {
  rip(k, { t: 0, d: .3, g: .6, f: 2400 }); wet(k, .03, .34, .7);
  k.noise({ t: .05, d: .3, color: 'pink', f: [[0, 500], [.22, 2600], [.3, 900]], q: 1, env: [[0, 0], [.2, 1], [.3, 0]], g: .5 });
  k.modal({ t: .2, parts: blade(note(7), .6), g: .28, beat: 2 }); sub(k, .02, 130, 48, .22, .7);
});

// ---------------------------------------------------------------- the blade lands
function wet(k, t, d, g) {
  k.noise({ t, d, color: 'white', f: [[0, 900], [d * .3, 1700], [d * .6, 700], [d, 1300]], q: 3.2, env: [[0, 0], [.008, 1], [d * .4, .4], [d, 0]], turb: .95, rate: 58, g: g * .7 });
  k.snaps({ t, d, rateHz: 260, env: [[0, 1], [d, 0]], f: 1500, q: 2.5, len: .004, g: g * .5 });
}
function fleshHit(k, p) { // p 0..1 = weight
  crack(k, 0, 1.05, 2300 - p * 700, .012); k.noise({ d: .05, color: 'white', f: [[0, 3000], [.05, 1700]], q: 1.2, env: [[0, 1], [.012, .5], [.05, 0]], drive: 1.6, g: .75 });
  k.noise({ d: .12 + p * .08, color: 'white', f: [[0, 2300], [.03, 980], [.2, 340]], q: .8, env: [[0, 1], [.022, .6], [.12 + p * .08, 0]], drive: 2.2, g: 1 });
  k.modal({ parts: wood(235 - p * 50, .09 + p * .05), g: .5 });
  sub(k, 0, 165 + p * 20, 52 - p * 10, .15 + p * .2, .85 + p * .25, 1.2);
  rip(k, { t: .012, d: .11 + p * .12, g: .42 }); wet(k, .02, .15 + p * .14, .32 + p * .16);
  k.modal({ t: .002, parts: blade(1240 * k.r(.93, 1.08), .22), g: .12 });
}
def('hitFlesh', { dur: .42, n: 6, level: -13, bus: 'player', send: .14, prio: 1, what: 'light hit into coat and meat' }, (k) => fleshHit(k, k.r(0, .25)));
def('hitFleshHeavy', { dur: .7, n: 4, level: -11.5, bus: 'player', send: .2, prio: 1, what: 'heavy / charged hit' }, (k) => fleshHit(k, k.r(.8, 1)));
// phase two: under the coat he is burning coal now, and that is what the blade finds
function emberHit(k, p) { // p 0..1 = weight
  crack(k, 0, 1, 2000 - p * 500, .012);
  for (let j = 0, t = 0; j < 4 + p * 3; j++, t += k.r(.006, .026)) { k.noise({ t, d: .035, color: 'white', f: k.r(700, 2400), q: 1.3, env: [[0, 1], [.035, 0]], drive: 1.8, g: .95 - j * .1 }); k.modal({ t, parts: wood(k.r(420, 1050), k.r(.03, .06)), g: .6 - j * .06 }); }
  sub(k, 0, 170, 52 - p * 10, .15 + p * .2, .85 + p * .3, 1.3);
  k.noise({ t: .012, d: .24 + p * .3, color: 'pink', type: 'lp', f: [[0, 700], [.04, 2600], [.24 + p * .3, 380]], q: .8, env: [[0, 0], [.035, 1], [.1, .45], [.24 + p * .3, 0]], turb: .6, rate: 27, drive: 1.4, g: .75 + p * .2 });
  k.snaps({ t: .02, d: .42 + p * .35, rateHz: [[0, 700], [.42 + p * .35, 50]], env: [[0, 1], [.12, .5], [.42 + p * .35, 0]], f: [[0, 5200], [.42 + p * .35, 2600]], q: .7, len: .0018, g: .5 });
  k.modal({ t: .002, parts: blade(1180 * k.r(.94, 1.07), .24), g: .16 });
}
def('hitEmber', { dur: .7, n: 5, level: -12.5, bus: 'player', send: .16, prio: 2, what: 'light hit in phase two: charcoal cracks, embers burst out' }, (k) => emberHit(k, k.r(0, .25)));
def('hitEmberHeavy', { dur: 1.1, n: 3, level: -10.5, bus: 'player', send: .22, prio: 2, what: 'heavy hit in phase two' }, (k) => emberHit(k, k.r(.8, 1)));
def('hitGolden', { dur: 1.4, n: 2, level: -12, bus: 'player', send: .45, ch: 2, prio: 2, what: 'layer over hitFlesh when a perfect dodge powers the blow: steel, then a bright bell fifth' }, (k) => {
  crack(k, 0, .8, 3200, .008); sub(k, 0, 190, 70, .14, .7);
  k.modal({ parts: blade(note(12), 1.5, 1.2), g: 1.3, beat: 2, spread: .6, jitter: .0008 }); k.modal({ t: .003, parts: bell(note(7), 1.5, 1.2), g: .7, beat: 1.4, spread: .7, jitter: .0008 });
  k.noise({ d: .12, color: 'white', f: [[0, 3400], [.12, 1200]], q: .9, env: [[0, 1], [.02, .5], [.12, 0]], drive: 2, g: .7 }); k.chips({ t: .02, d: .5, n: 30, f: [5200, 12000], dec: [.01, .05], g: .2, wide: 1 });
});
def('hitCrit', { dur: 1.3, n: 2, level: -9.5, bus: 'player', send: .35, ch: 2, prio: 2, what: 'critical blow into the kneeling giant' }, (k) => {
  fleshHit(k, 1); sub(k, .004, 110, 30, .7, 1.1, 1.8);
  k.modal({ t: .004, parts: bell(D3, 1.2, .6), g: .4, spread: .5, beat: 1.2 });
  snowBurst(k, { t: .02, d: .5, g: .3 }); wet(k, .12, .4, .35);
});
def('hitIron', { dur: .75, n: 3, level: -13.5, bus: 'player', send: .3, prio: 3, what: 'sword meets the iron crozier or a lamp post' }, (k) => {
  crack(k, 0, .9, 3000, .008); k.modal({ parts: iron(410 * k.r(.94, 1.07), .55, 1.2), g: .7 }); k.modal({ parts: blade(1420 * k.r(.95, 1.05), .3), g: .4 });
  sub(k, 0, 180, 80, .08, .5);
});
def('hitStone', { dur: .55, n: 3, level: -15, bus: 'player', send: .3, prio: 4, what: 'sword glances off stone' }, (k) => {
  crack(k, 0, 1, 2400, .012); k.modal({ parts: blade(1650 * k.r(.94, 1.06), .22), g: .45 }); k.modal({ parts: wood(720 * k.r(.9, 1.1), .06), g: .6 });
  k.chips({ t: .02, d: .3, n: 22, f: [900, 4200], dec: [.008, .03], g: .3 });
});
def('hitSack', { dur: .7, n: 3, level: -14, bus: 'player', send: .18, prio: 3, what: 'sword into the sack: burlap, bones, broken toys' }, (k) => {
  sub(k, 0, 140, 58, .2, .9); k.noise({ d: .13, color: 'pink', type: 'lp', f: [[0, 1700], [.13, 300]], q: .7, env: [[0, 1], [.13, 0]], drive: 1.5, g: .8 });
  rip(k, { d: .16, g: .35, f: 2000 }); k.chips({ t: .03, d: .32, n: 11, f: [380, 1400], dec: [.02, .06], g: .5, body: 1 }); jingle(k, { t: .05, d: .25, n: 6, g: .16 });
});

// ---------------------------------------------------------------- defence: the sound you play for
function deflect(k, step) {
  const f = note(THEME[step]), hot = step / 8, last = step === 8;
  crack(k, 0, 1, 2700, .009);
  k.noise({ d: .075, f: [[0, 4000], [.06, 2100]], q: 1, env: [[0, 1], [.016, .36], [.075, 0]], drive: 2.4, g: .8 });
  k.modal({ parts: iron(D3 * 1.5, .55, .9), g: .5, spread: .3 });
  k.modal({ parts: blade(f, 2.3, 1.1 + hot * .3), g: 1.5, beat: 1.8, spread: .65, jitter: .0008 });
  k.modal({ t: .003, parts: [[f * 2, 2, 1], [f * 3, 1.5, .55], [f * 4, 1.1, .5], [f * 6, .7, .25]], g: .62 + hot * .2, beat: 2.7, spread: .9, jitter: .0008 });
  k.noise({ t: .008, d: .24, f: [[0, 5000], [.22, 8200]], q: 2.6, env: [[0, .2], [.03, 1], [.24, 0]], turb: .7, rate: 170, g: .24, wide: .7 });
  k.chips({ t: .015, d: .42, n: 44, f: [4600, 11500], dec: [.004, .022], g: .17, wide: .9 });
  sub(k, 0, 205, 62, .15 + hot * .1, .8 + hot * .25, 1.3);
  if (last) { k.modal({ t: .004, parts: bell(D3 * 2, 2.2, 1.2), g: 1.2, beat: 1, spread: .6, jitter: .0008 }); k.modal({ t: .01, parts: [[note(12), 1.9, 1], [note(19), 1.6, .7], [note(24), 1.3, .5]], g: .7, beat: 2, spread: .9, jitter: .0008 }); }
}
for (let s = 0; s < 9; s++) def('deflect' + s, { dur: 1.9, n: s < 2 ? 2 : 1, level: -11.7 + s * .2, bus: 'player', send: .4, ch: 2, prio: 1, what: `deflect, ${s + 1}. in a row: note ${s + 1} of his theme, each one brighter and heavier; the 9th completes it` }, (k) => deflect(k, s));
def('clash', { dur: 2.2, n: 2, level: -9.5, bus: 'player', send: .5, ch: 2, prio: 2, what: 'your heavy blow meets his swing head on: layer it UNDER deflect0-8, it adds the iron an octave below' }, (k) => {
  crack(k, 0, .9, 1500, .018);
  k.modal({ parts: iron(D3, 1.6, 1), g: 1.3, beat: 2.4, spread: .4 }); k.modal({ t: .005, parts: bell(D3 * 2, 2, 1), g: .8, beat: 1.1, spread: .6, jitter: .0008 });
  k.noise({ d: .2, color: 'white', f: [[0, 2400], [.2, 500]], q: .8, env: [[0, 1], [.03, .5], [.2, 0]], drive: 2.4, g: 1 }); sub(k, 0, 140, 34, .5, 1.1, 1.8);
  k.chips({ t: .02, d: .7, n: 60, f: [3800, 11000], dec: [.006, .04], g: .26, wide: 1 });
});
// he sewed his hat on: thread after thread gives, the wool tears, and it goes spinning off into the snow
def('hatOff', { dur: 1.15, n: 2, level: -12.5, bus: 'boss', send: .22, ch: 2, prio: 2, what: 'the hat comes off: stitches pop faster and faster, a tear, five turns through the air' }, (k) => {
  let t = 0; for (let i = 0; i < 7; i++) {
    k.noise({ t, d: .024, f: [[0, 2700 * k.r(.8, 1.3)], [.024, 900]], q: 1.5, env: [[0, 1], [.004, .6], [.024, 0]], drive: 2, g: .5 + i * .06, pan: k.r(-.3, .3) });
    k.tone({ t, d: .05, f: [[0, 940 * k.r(.88, 1.2)], [.05, 430]], env: [[0, 0], [.001, 1], [.05, 0]], g: .26 }); t += .055 * Math.pow(.84, i);
  }
  rip(k, { t, d: .2, g: .8, f: 1700 });
  for (let i = 0; i < 5; i++) k.noise({ t: t + .13 + i * .115, d: .13, color: 'pink', f: [[0, 480], [.065, 1300 - i * 120], [.13, 400]], q: 1.3, env: [[0, 0], [.065, 1], [.13, 0]], g: .62 * Math.pow(.76, i), pan: Math.min(.7, .18 * i) });
});
def('hatLand', { dur: .55, n: 2, level: -16, bus: 'boss', send: .14, prio: 4, what: 'wet fur and felt flop into the snow' }, (k) => {
  sub(k, 0, 130, 60, .12, .7); k.noise({ d: .14, color: 'pink', type: 'lp', f: [[0, 1500], [.14, 260]], q: .7, env: [[0, 1], [.03, .55], [.14, 0]], g: .9 });
  snowBurst(k, { t: .02, d: .3, g: .45 }); k.noise({ t: .1, d: .09, color: 'pink', type: 'lp', f: [[0, 900], [.09, 240]], q: .7, env: [[0, 0], [.01, 1], [.09, 0]], g: .4 });
});
// recorded on D; impacts_live.js pitches it to the note that would have come next
def('songBreak', { dur: 1.25, n: 3, level: -16, bus: 'player', send: .32, ch: 2, prio: 2, what: 'his hit breaks the tune off: the next note comes out flat, a hand chokes it, the small lights fall' }, (k) => {
  for (const [m, a, d] of [[1, 1, .46], [2, .75, .36], [2.98, .45, .27], [4.1, .3, .2], [5.9, .16, .13]]) k.tone({ d, f: [[0, D5 * m], [.05, D5 * m * .985], [d, D5 * m * .85]], env: [[0, 0], [.003, 1], [d * .4, .5], [d, 0]], am: .4, amRate: 21 * k.r(.9, 1.1), g: a * .55, pan: k.r(-.2, .2) });
  k.noise({ t: .19, d: .14, f: [[0, 1500], [.14, 420]], q: 1.1, env: [[0, 0], [.012, 1], [.14, 0]], g: .3 });
  for (let i = 0; i < 9; i++) { const f = 5000 * Math.pow(.9, i) * k.r(.96, 1.04); k.modal({ t: .17 + i * .075 + k.r(0, .03), parts: [[f, .2, 1], [f * 1.52, .11, .4]], g: .17 * (1 - i * .07), pan: k.r(-.7, .7) }); }
});
def('block', { dur: .5, n: 4, level: -12.5, bus: 'player', send: .18, prio: 1, what: 'blocked, too late for a deflect: dull, no ring' }, (k) => {
  crack(k, 0, 1, 2100, .014); k.modal({ parts: iron(980 * k.r(.94, 1.06), .1, 1.2), g: .8 }); k.modal({ parts: iron(285 * k.r(.94, 1.06), .2, .8), g: 1.25 }); sub(k, 0, 150, 62, .15, .85, 1.2);
  k.noise({ d: .1, color: 'white', f: [[0, 1700], [.1, 600]], q: .8, env: [[0, 1], [.1, 0]], drive: 1.6, g: .75 }); k.chips({ t: .03, d: .16, n: 7, f: [1400, 3600], dec: [.02, .05], g: .16, body: 1 });
});
def('blockHeavy', { dur: .8, n: 2, level: -11.5, bus: 'player', send: .25, prio: 2, what: 'a slam on your guard: it holds, barely' }, (k) => {
  crack(k, 0, .7, 1300, .018); k.modal({ parts: iron(196 * k.r(.96, 1.04), .4, .9), g: 1.25 }); sub(k, 0, 135, 40, .36, 1.1, 1.8);
  k.noise({ d: .22, color: 'pink', f: [[0, 1000], [.22, 230]], q: .7, env: [[0, 1], [.05, .5], [.22, 0]], drive: 2.2, g: .8 }); k.chips({ t: .04, d: .34, n: 16, f: [1100, 3800], dec: [.02, .07], g: .24, body: 1 });
});
def('guardBreak', { dur: 1.2, n: 1, level: -10.5, bus: 'player', send: .35, ch: 2, prio: 2, what: 'your guard shatters' }, (k) => {
  crack(k, 0, 1, 1500, .02); k.modal({ parts: iron(233, .9, 1.3), g: 1.2, spread: .5, bend: .16 }); k.modal({ t: .012, parts: iron(247 * 1.41, .7, 1.2), g: .8, spread: .7, bend: .2 });
  sub(k, 0, 150, 30, .6, 1.1, 1.8); k.chips({ t: .03, d: .7, n: 46, f: [1500, 7000], dec: [.03, .16], g: .34, wide: .9, body: 1 });
  k.noise({ d: .34, color: 'pink', f: [[0, 2200], [.34, 300]], q: .7, env: [[0, 1], [.06, .5], [.34, 0]], drive: 2, g: .7 });
});
def('perfectDodge', { dur: 1.5, n: 2, level: -14.5, bus: 'player', send: .5, ch: 2, prio: 1, what: 'perfect dodge: the world holds its breath' }, (k) => {
  k.noise({ d: .16, color: 'pink', f: [[0, 600], [.15, 4200], [.16, 4200]], q: .9, env: [[0, 0], [.06, .1], [.15, 1], [.16, 0]], g: .7, wide: .8 });
  k.tone({ t: .13, d: .75, f: [[0, 128], [.16, 58], [.75, 36]], env: [[0, .0001], [.01, 1], [.3, .4], [.75, 0]], drive: 1.6, g: .5 });
  for (const [s, g, p] of [[12, 1, -.5], [19, .8, .5], [24, .55, -.2], [31, .3, .7]]) k.tone({ t: .13, d: 1.3, f: note(s), env: [[0, .0001], [.05, 1], [.35, .5], [1.3, 0]], am: .35, amRate: 5.5 + s * .08, g: .34 * g, pan: p });
  k.modal({ t: .14, parts: bell(note(12), 1.2), g: .5, spread: .8, beat: 2.4 });
  k.noise({ t: .14, d: 1.1, type: 'hp', f: 6500, env: [[0, 0], [.1, 1], [1.1, 0]], turb: .6, rate: 14, g: .1, wide: 1 });
  return { drive: .15, soft: .004 };
});
def('postureBreak', { dur: 2.4, n: 1, level: -8.5, bus: 'boss', send: .55, ch: 2, prio: 1, what: 'his stance breaks and he kneels: riposte now' }, (k) => {
  crack(k, 0, 1, 1800, .02); deflect(k, 4);
  k.modal({ t: .004, parts: bell(D3 * 2, 2.4, 1.1), g: 1.5, beat: .9, spread: .5, jitter: .0008 }); k.modal({ t: .004, parts: bell(D3, 2.4, .9), g: .8, beat: .7, spread: .4, jitter: .0008 }); k.modal({ t: .004, parts: bell(note(7, D3), 1.7, .7), g: .4, beat: 1.2, spread: .7, jitter: .0008 });
  sub(k, 0, 120, 27, 1.05, 1.15, 1.8); k.chips({ t: .04, d: .95, n: 60, f: [2200, 9000], dec: [.03, .2], g: .28, wide: 1, body: 1 });
  snowBurst(k, { t: .05, d: .8, g: .35, size: 1.3 });
});

// ---------------------------------------------------------------- the crozier. Swings are loudest 0.18 s after the start: start them 0.18 s before the hit
const headBell = (k, t, g) => k.modal({ t, parts: bell(k.r(2050, 2250), .5, 1.3), g, beat: 6 });
def('crozierSwing', { dur: .85, n: 4, level: -13, bus: 'boss', send: .3, prio: 1, what: 'crozier sweep; peak at 0.18 s = the hit' }, (k) => {
  const a = k.r(.92, 1.1);
  whoosh(k, { pk: .18, d: .7, lo: 95, hi: 760 * a, end: 105, q: .75, edge: .16, body: 1.1, whistle: .2, flutter: .5, rate: 28 });
  k.tone({ d: .7, f: [[0, 46], [.18, 104 * a], [.7, 44]], env: [[0, 0], [.18, 1], [.36, .3], [.7, 0]], drive: 1.1, g: .75 });
  k.noise({ d: .6, f: [[0, 260], [.18, 1150 * a], [.6, 240]], q: 9, env: [[0, 0], [.18, 1], [.32, .22], [.6, 0]], g: .24 });
  headBell(k, .06, .06); headBell(k, .21, .1);
});
def('crozierSwingHeavy', { dur: 1.1, n: 3, level: -10.5, bus: 'boss', send: .35, prio: 1, what: 'the big overhead / full turn; peak at 0.18 s' }, (k) => {
  const a = k.r(.93, 1.07);
  whoosh(k, { pk: .18, d: .95, lo: 62, hi: 520 * a, end: 66, q: .65, edge: .15, body: 1.3, whistle: .16, flutter: .6, rate: 20 });
  k.tone({ d: .95, f: [[0, 34], [.18, 82 * a], [.95, 32]], env: [[0, 0], [.18, 1], [.42, .34], [.95, 0]], drive: 1.6, g: 1 });
  k.modal({ t: .1, parts: iron(D3 * .75, 1, .6), g: .16 }); headBell(k, .2, .1);
});
def('crozierThrust', { dur: .7, n: 3, level: -13, bus: 'boss', send: .28, prio: 2, what: 'the spike end stabs; peak at 0.18 s' }, (k) => {
  k.noise({ d: .18, color: 'pink', f: [[0, 160], [.17, 900], [.18, 900]], q: 1, env: [[0, 0], [.1, .15], [.17, 1], [.18, 0]], g: .5 });
  whoosh(k, { t: .1, pk: .08, d: .42, lo: 260, hi: 1700, end: 260, q: 1, edge: .3, body: .9, whistle: .34, rate: 48 });
  k.modal({ t: .16, parts: iron(330, .5), g: .16 }); sub(k, .15, 130, 50, .22, .5);
});
def('crozierSpin', { dur: 1.5, n: 2, level: -12.5, bus: 'boss', send: .32, prio: 2, what: 'crozier whirled round: four passes, each faster' }, (k) => {
  let t = 0; for (let j = 0; j < 4; j++) { const pk = .17 - j * .02; whoosh(k, { t, pk, d: pk * 2.7, lo: 110, hi: 700 + j * 150, end: 130, q: .8, g: .6 + j * .13, edge: .16, body: 1, whistle: .25, rate: 34 }); k.tone({ t, d: pk * 2.4, f: [[0, 50], [pk, 100 + j * 10], [pk * 2.4, 50]], env: [[0, 0], [pk, 1], [pk * 2.4, 0]], g: .5, drive: 1 }); headBell(k, t + pk, .07); t += .33 - j * .035; }
});
def('crozierHook', { dur: .8, n: 2, level: -13, bus: 'boss', send: .3, prio: 3, what: 'the hook snaps back towards him' }, (k) => {
  k.noise({ d: .34, color: 'pink', f: [[0, 220], [.3, 1900], [.34, 1600]], q: 1, env: [[0, 0], [.14, .16], [.3, 1], [.34, 0]], turb: .3, g: .8 });
  crack(k, .3, .5, 1900, .012); k.modal({ t: .3, parts: iron(365, .5, 1.2), g: .5 }); sub(k, .29, 140, 50, .24, .6); headBell(k, .31, .12);
});
def('ironRing', { dur: 1.7, n: 2, level: -15.5, bus: 'boss', send: .5, prio: 2, what: 'the iron hums after you deflected it; layer over deflect0-8' }, (k) => {
  k.modal({ parts: iron(D3, 1.6, .7), g: .7, beat: 3.4 }); k.modal({ parts: iron(D3 * 2, 1.4, .9), g: .8, beat: 5 }); headBell(k, .02, .22);
  return { drive: .2 };
});
function slam(k, p) { // p 0..1
  crack(k, 0, .9, 1200, .02); sub(k, 0, 120 + p * 20, 34 - p * 8, .5 + p * .45, 1.15, 2);
  k.noise({ d: .3 + p * .25, color: 'pink', type: 'lp', f: [[0, 4800], [.05, 1700], [.55, 220]], q: .7, env: [[0, 1], [.06, .55], [.3 + p * .25, 0]], drive: 2.6, g: .8 });
  k.noise({ d: .16 + p * .1, color: 'white', f: [[0, 1500], [.05, 700], [.26, 330]], q: .9, env: [[0, 1], [.03, .6], [.16 + p * .1, 0]], drive: 2.4, g: 1 });
  k.modal({ parts: wood(178 - p * 30, .12 + p * .08), g: .7 });
  k.modal({ parts: iron(D3 * (2 - p * .5), 1 + p * .6, .8), g: .5, beat: 2 });
  for (let j = 0, t = .015; j < 3 + p * 4; j++, t += k.r(.02, .07)) k.noise({ t, d: .04, color: 'white', f: k.r(700, 2200), q: 1.4, env: [[0, 1], [.04, 0]], drive: 1, g: .62 * (1 - j * .11) });
  snowBurst(k, { t: .02, d: .7 + p * .5, g: .5, size: 1 + p * .5 });
  k.chips({ t: .1, d: .6 + p * .5, n: 26 + p * 30, f: [260, 2600], dec: [.012, .05], g: .22, bias: 1.4 });
}
def('crozierSlam', { dur: 1.35, n: 3, level: -9.5, bus: 'boss', send: .4, prio: 1, what: 'crozier hits the ground' }, (k) => slam(k, k.r(.2, .4)));
def('crozierSlamBig', { dur: 2.1, n: 2, level: -7.5, bus: 'boss', send: .5, ch: 2, prio: 1, what: 'the slam that shakes the courtyard (shockwave)' }, (k) => {
  slam(k, 1); sub(k, .06, 58, 24, 1.5, .7, 1.4);
  k.noise({ t: .05, d: 1.8, color: 'brown', type: 'lp', f: [[0, 420], [1.8, 70]], q: .7, env: [[0, .0001], [.08, 1], [.6, .4], [1.8, 0]], turb: .5, rate: 11, g: .5, wide: .6 });
});

// ---------------------------------------------------------------- he lands a hit
function hurt(k, p) {
  crack(k, 0, .6, 1500, .014); sub(k, 0, 150, 46 - p * 12, .22 + p * .3, 1.1, 1.6);
  k.noise({ d: .16 + p * .1, color: 'white', f: [[0, 1700], [.05, 700], [.26, 260]], q: .75, env: [[0, 1], [.03, .6], [.16 + p * .1, 0]], drive: 2.6, g: 1.05 });
  k.modal({ t: .003, parts: iron(k.r(330, 390), .24 + p * .14, 1), g: .7 }); k.chips({ t: .025, d: .2 + p * .2, n: 9 + p * 12, f: [900, 3400], dec: [.02, .07], g: .26, body: 1 }); rip(k, { t: .02, d: .12, g: .18, f: 2200 });
}
def('hitPlayer', { dur: .6, n: 4, level: -11.5, bus: 'boss', send: .18, prio: 1, what: 'a hit lands on you' }, (k) => hurt(k, k.r(0, .3)));
def('hitPlayerHeavy', { dur: 1.5, n: 3, level: -8.5, bus: 'boss', send: .3, ch: 2, prio: 1, what: 'a heavy hit lands on you: crunch, then your ears ring' }, (k) => {
  hurt(k, 1); sub(k, .01, 85, 28, .6, .9, 1.6);
  k.tone({ t: .1, d: 1.35, f: 3180, env: [[0, 0], [.12, 1], [.5, .55], [1.35, 0]], g: .045, pan: .3 }); k.tone({ t: .1, d: 1.35, f: 3187, env: [[0, 0], [.12, 1], [.5, .55], [1.35, 0]], g: .045, pan: -.3 });
});
def('hitPlayerFire', { dur: 1.2, n: 2, level: -10, bus: 'boss', send: .3, prio: 2, what: 'a burning hit lands on you' }, (k) => { hurt(k, .7); flames(k, { t: .01, d: 1.1, g: .6, pk: .05, hi: 1800 }); });

// ---------------------------------------------------------------- tells: learn these two and you can fight blind
def('tellGold', { dur: .6, n: 1, level: -14, bus: 'boss', send: .1, prio: 1, what: 'gold star: the hit comes in 0.36 s, raise your guard' }, (k) => {
  crack(k, 0, .35, 6000, .004);
  k.modal({ parts: [[note(19), .42, 1], [note(24), .5, 1], [note(31), .3, .6], [note(36), .2, .4]], g: 1, beat: 3 });
  return { drive: .1 };
});
def('tellRed', { dur: 1.05, n: 1, level: -10, bus: 'boss', send: .1, prio: 1, what: 'red glint: cannot be blocked, get out' }, (k) => {
  for (const [s, g, d] of [[0, 1, 0], [1, .8, .004], [6, .7, .008], [12, .45, .002], [13, .4, .006]]) k.tone({ t: d, d: .95, shape: 'saw', f: [[0, note(s, D3) * .94], [.07, note(s, D3)], [.95, note(s, D3) * .985]], env: [[0, 0], [.02, 1], [.18, .5], [.95, 0]], g: .42 * g, drive: 1.4, phase: k.r() });
  k.noise({ d: .5, color: 'pink', f: [[0, 500], [.06, 2400], [.5, 500]], q: 1, env: [[0, 0], [.04, 1], [.5, 0]], g: .22 });
  sub(k, 0, 105, 40, .5, .7, 1.4); k.modal({ parts: bell(note(1, D3) * 2, 1.1, 1), g: .55, beat: 7 });
  return { lp: 6500, drive: .8 };
});

// ---------------------------------------------------------------- phase two: he burns
def('fireSwing', { dur: 1.1, n: 3, level: -12, bus: 'boss', send: .3, prio: 3, what: 'molten crozier sweep; peak at 0.18 s' }, (k) => {
  whoosh(k, { pk: .18, d: .7, lo: 90, hi: 800, end: 100, q: .7, edge: .2, body: 1.1, whistle: .1, flutter: .6, rate: 24, g: .8 }); flames(k, { d: 1.05, pk: .18, g: 1, hi: 1700, crackle: .35 });
  k.tone({ d: .7, f: [[0, 44], [.18, 98], [.7, 40]], env: [[0, 0], [.18, 1], [.7, 0]], drive: 1.2, g: .6 });
});
def('fireSlam', { dur: 1.9, n: 2, level: -8, bus: 'boss', send: .45, ch: 2, prio: 3, what: 'molten slam: ground, then a wall of fire' }, (k) => { slam(k, .7); flames(k, { t: .02, d: 1.8, pk: .1, g: .85, hi: 2100, crackle: .5 }); });
def('coalExplode', { dur: 1.7, n: 3, level: -8.5, bus: 'world', send: .45, prio: 3, what: 'a lump of coal bursts' }, (k) => {
  boom(k, { d: 1.2, g: 1, f0: 165, f1: 34 }); k.chips({ t: .06, d: .9, n: 40, f: [350, 2400], dec: [.01, .04], g: .24 }); flames(k, { t: .05, d: 1.5, pk: .08, g: .4, hi: 1600, crackle: .9 });
});
def('sootVanish', { dur: 1.0, n: 2, level: -13, bus: 'boss', send: .4, prio: 3, what: 'he goes up in soot: air rushes in where he stood' }, (k) => {
  k.noise({ d: .34, color: 'pink', f: [[0, 260], [.32, 2100], [.34, 2100]], q: .8, env: [[0, 0], [.16, .2], [.32, 1], [.34, 0]], turb: .4, g: .9 }); sub(k, .32, 120, 32, .5, 1, 1.4);
  k.noise({ t: .32, d: .62, color: 'pink', type: 'lp', f: [[0, 2200], [.62, 200]], q: .6, env: [[0, 1], [.1, .4], [.62, 0]], turb: .7, rate: 22, g: .6 }); k.snaps({ t: .33, d: .6, rateHz: 90, env: [[0, 1], [.6, 0]], f: 2600, len: .002, g: .22 });
});
def('sootAppear', { dur: 1.1, n: 2, level: -11, bus: 'boss', send: .4, prio: 3, what: 'he steps out of the soot behind you' }, (k) => {
  k.noise({ d: .3, color: 'brown', type: 'lp', f: [[0, 200], [.28, 1500], [.3, 1500]], q: .8, env: [[0, 0], [.28, 1], [.3, 0]], turb: .5, rate: 25, g: .8 }); sub(k, .27, 95, 30, .6, 1.1, 1.8); snowBurst(k, { t: .28, d: .6, g: .45 });
  k.noise({ t: .28, d: .7, color: 'pink', f: [[0, 1500], [.7, 240]], q: .7, env: [[0, 1], [.12, .4], [.7, 0]], turb: .7, rate: 20, g: .55 }); headBell(k, .3, .12);
});
def('chimneyDive', { dur: 1.6, n: 1, level: -9.5, bus: 'boss', send: .45, prio: 3, what: 'he drops out of the sky: impact is at 1.5 s' }, (k) => {
  k.noise({ d: 1.6, color: 'pink', f: [[0, 2900], [1.5, 1050], [1.6, 1000]], q: 6, env: [[0, 0], [.3, .25], [1.45, 1], [1.6, 0]], turb: .35, rate: 13, g: 1.1 }); k.noise({ d: 1.6, color: 'pink', f: [[0, 4300], [1.5, 1600], [1.6, 1500]], q: 9, env: [[0, 0], [.4, .25], [1.45, 1], [1.6, 0]], turb: .4, rate: 9, g: .7 });
  k.noise({ d: 1.6, color: 'brown', type: 'lp', f: [[0, 90], [1.5, 1300], [1.6, 1300]], q: .8, env: [[0, 0], [.7, .12], [1.5, 1], [1.6, 0]], turb: .5, rate: 19, g: .9 });
  k.tone({ d: 1.6, f: [[0, 40], [1.5, 88], [1.6, 88]], env: [[0, 0], [1.5, 1], [1.6, 0]], g: .5, drive: 1 });
  return { soft: .02 };
});
def('chimneyImpact', { dur: 2.4, n: 1, level: -7, bus: 'boss', send: .55, ch: 2, prio: 3, what: 'he lands like a falling house' }, (k) => {
  slam(k, 1); boom(k, { d: 1.9, g: .8, f0: 110, f1: 24, hi: 4800 }); k.chips({ t: .12, d: 1.5, n: 46, f: [170, 900], dec: [.02, .07], g: .34, bias: 1.2, body: 1 });
});
def('antlerCharge', { dur: 1.5, n: 1, level: -12, bus: 'boss', send: .35, prio: 4, what: 'head down, he charges: peak at 0.9 s' }, (k) => {
  k.noise({ d: 1.5, color: 'pink', f: [[0, 110], [.9, 700], [1.5, 120]], q: .7, env: [[0, 0], [.4, .25], [.9, 1], [1.15, .3], [1.5, 0]], turb: .5, rate: 16, g: 1 });
  for (let t = .04, j = 0; t < 1.15; t += .19 - j * .012, j++) sub(k, t, 90, 36, .17, .4 + t * .55, 1.6);
});
def('antlerHit', { dur: 1.0, n: 2, level: -9.5, bus: 'boss', send: .3, prio: 4, what: 'antlers strike: bone on steel' }, (k) => {
  hurt(k, .9); k.modal({ parts: wood(310 * k.r(.95, 1.05), .16), g: .8 }); k.modal({ t: .02, parts: wood(462, .12), g: .5 }); k.chips({ t: .03, d: .3, n: 10, f: [500, 1700], dec: [.02, .05], g: .3, body: 1 });
});

// ---------------------------------------------------------------- gifts, baubles, the star
def('gift.throw', { dur: .55, n: 3, level: -18, bus: 'boss', send: .25, prio: 3, what: 'he lobs a present' }, (k) => { whoosh(k, { pk: .1, d: .4, lo: 240, hi: 1250, end: 420, edge: .2, body: .8, whistle: .1, rate: 30 }); jingle(k, { t: .06, d: .22, n: 8, g: .2 }); });
def('gift.land', { dur: .5, n: 4, level: -18, bus: 'world', send: .2, prio: 3, what: 'a present plumps into the snow' }, (k) => { sub(k, 0, 130, 60, .13, .9); snowBurst(k, { d: .3, g: .6, size: 1.4 }); k.modal({ parts: wood(250 * k.r(.85, 1.15), .07), g: .5 }); jingle(k, { t: .02, d: .16, n: 6, g: .18 }); });
def('gift.tick', { dur: .3, n: 2, level: -15, bus: 'world', send: .2, prio: 3, what: 'clockwork inside: tick, tock' }, (k, i) => { const f = i ? 1.0 : 1.26; crack(k, 0, .5, 3500, .003); k.modal({ parts: wood(1900 * f, .05), g: 1 }); k.modal({ parts: [[5200 * f, .05, 1], [8300 * f, .03, .6]], g: .5 }); k.modal({ t: .004, parts: [[note(24) * f, .16, 1], [note(24) * f * 2.76, .08, .5]], g: .4 }); });
def('gift.blast', { dur: 1.7, n: 3, level: -8.5, bus: 'world', send: .45, prio: 2, what: 'the present goes off: fire, springs, broken toys' }, (k) => {
  boom(k, { d: 1.1, g: 1, f0: 170, f1: 36, hi: 7500 }); k.tone({ t: .05, d: .55, f: [[0, k.r(250, 330)], [.55, k.r(480, 620)]], env: [[0, 0], [.01, 1], [.55, 0]], am: .95, amRate: [[0, 31], [.55, 13]], g: .2 });
  k.chips({ t: .1, d: 1.1, n: 26, f: [500, 2600], dec: [.02, .07], g: .26, body: 1 }); jingle(k, { t: .12, d: 1, n: 24, g: .2 }); rip(k, { t: .02, d: .25, g: .25, f: 4000 });
});
def('gift.bat', { dur: .6, n: 3, level: -13, bus: 'player', send: .25, prio: 2, what: 'you bat a present back at him: tock, and off it goes' }, (k) => {
  crack(k, 0, .7, 2200, .008); k.modal({ parts: wood(430 * k.r(.95, 1.05), .12), g: 1 }); k.modal({ parts: blade(note(12), .3), g: .3 }); sub(k, 0, 190, 80, .12, .8); jingle(k, { t: .01, d: .25, n: 10, g: .24 }); whoosh(k, { t: .02, pk: .07, d: .4, lo: 900, hi: 2100, end: 700, g: .4, edge: .2, body: .4 });
});
def('bauble.rise', { dur: 1.1, n: 1, level: -19, bus: 'boss', send: .45, prio: 3, what: 'a glass bauble lights up, D5; play with rate for the melody' }, (k) => { k.modal({ parts: [[D5, .9, 1], [D5 * 2, .75, .5], [D5 * 2.76, .5, .4], [D5 * 5.4, .3, .22], [D5 * 8.9, .15, .1]], g: .8, beat: 2.2, jitter: .0005 }); k.noise({ d: .3, type: 'hp', f: 6000, env: [[0, 0], [.03, 1], [.3, 0]], g: .05 }); return { drive: .1, soft: .002 }; });
def('bauble.launch', { dur: .6, n: 3, level: -16, bus: 'boss', send: .3, prio: 3, what: 'a bauble shoots off' }, (k) => { whoosh(k, { pk: .05, d: .42, lo: 900, hi: 3300, end: 700, edge: .3, body: .5, whistle: .5 }); k.modal({ parts: [[note(19), .4, 1], [note(19) * 2.76, .25, .5]], g: .35, bend: .12 }); });
def('bauble.shatter', { dur: 1.0, n: 4, level: -13.5, bus: 'world', send: .35, prio: 3, what: 'thin glass bursts' }, (k) => { crack(k, 0, .9, 3800, .01); k.chips({ d: .55, n: 58, f: [2300, 10500], dec: [.02, .16], g: .85, bias: 2.6, body: 1 }); k.chips({ t: .12, d: .7, n: 18, f: [3000, 9000], dec: [.03, .2], g: .22, bias: 1 }); k.noise({ d: .1, f: 4200, q: .8, env: [[0, 1], [.1, 0]], g: .5 }); });
def('bauble.return', { dur: .85, n: 2, level: -12.5, bus: 'player', send: .35, prio: 2, what: 'you send a bauble back' }, (k) => { crack(k, 0, .7, 3000, .007); k.modal({ parts: blade(note(12), .7), g: .8, beat: 2 }); k.modal({ t: .03, parts: [[note(19), .6, 1], [note(24), .5, .7]], g: .35 }); sub(k, 0, 210, 80, .12, .7); whoosh(k, { t: .02, pk: .08, d: .45, lo: 1100, hi: 3000, end: 900, g: .4, edge: .3 }); });
def('star.whirl', { dur: 4, n: 1, level: -17, bus: 'boss', send: .3, loop: true, prio: 4, what: 'the iron tree star spins through the air (loop)' }, (k) => {
  k.noise({ d: 4, color: 'pink', f: 1300, q: 1.1, env: [[0, 1], [4, 1]], g: .01 });
  for (let j = 0; j < 36; j++) k.noise({ t: j / 9, d: .14, color: 'pink', f: [[0, 700], [.055, 2300], [.14, 700]], q: 1.4, env: [[0, 0], [.055, 1], [.14, 0]], g: .7 * (j % 2 ? .8 : 1) });
  k.tone({ d: 4, f: 440, env: [[0, 1], [4, 1]], am: .9, amRate: 9, g: .13 }); k.tone({ d: 4, f: 466, env: [[0, 1], [4, 1]], am: .9, amRate: 9, g: .1 });
  return { soft: .0004, fade: .0004 };
});
def('star.catch', { dur: 1.1, n: 1, level: -13, bus: 'boss', send: .4, prio: 4, what: 'the star smacks back into his palm' }, (k) => { crack(k, 0, .7, 2000, .012); k.modal({ parts: iron(520, .8, 1.3), g: 1.3, beat: 4 }); sub(k, 0, 150, 55, .2, .7); });

// ---------------------------------------------------------------- the grab
def('grabCatch', { dur: .8, n: 1, level: -10.5, bus: 'boss', send: .25, prio: 3, what: 'the hand closes on you' }, (k) => { hurt(k, .5); k.noise({ t: .05, d: .4, color: 'pink', f: [[0, 900], [.4, 300]], q: 1, env: [[0, 0], [.08, 1], [.4, 0]], turb: .9, rate: 44, g: .5 }); k.chips({ t: .06, d: .35, n: 16, f: [900, 2900], dec: [.02, .06], g: .3, body: 1 }); });
def('sackSpit', { dur: 1.0, n: 1, level: -11, bus: 'boss', send: .3, prio: 3, what: 'the sack spits you out' }, (k) => { k.noise({ d: .18, color: 'pink', f: [[0, 200], [.16, 1200], [.18, 1200]], q: .8, env: [[0, 0], [.16, 1], [.18, 0]], g: .5 }); sub(k, .16, 170, 45, .3, 1, 1.5); whoosh(k, { t: .16, pk: .08, d: .6, lo: 300, hi: 1500, end: 250, g: .8, body: 1 }); jingle(k, { t: .18, d: .4, n: 12, g: .2 }); });

// ---------------------------------------------------------------- the courtyard breaks
def('crateBreak', { dur: 1.1, n: 3, level: -12.5, bus: 'world', send: .3, prio: 3, what: 'a crate smashed' }, (k) => {
  crack(k, 0, .8, 1500, .012); for (let j = 0, t = 0; j < 5; j++, t += k.r(.012, .05)) { k.modal({ t, parts: wood(k.r(230, 620), k.r(.07, .14)), g: 1.1 - j * .14 }); k.noise({ t, d: .03, f: k.r(1200, 3000), q: 1, env: [[0, 1], [.03, 0]], g: .5 - j * .06 }); }
  sub(k, 0, 125, 60, .16, .6); k.chips({ t: .08, d: .75, n: 26, f: [350, 1900], dec: [.015, .05], g: .3, bias: 1.4, body: 1 });
});
def('giftBreak', { dur: 1.0, n: 3, level: -14, bus: 'world', send: .28, prio: 4, what: 'a present crushed: paper, box, little bells' }, (k) => { sub(k, 0, 130, 62, .14, .7); rip(k, { d: .3, g: .6, f: 3600 }); k.modal({ parts: wood(290 * k.r(.9, 1.1), .08), g: .6 }); k.chips({ t: .04, d: .5, n: 16, f: [500, 2300], dec: [.02, .05], g: .35, body: 1 }); jingle(k, { t: .05, d: .5, n: 14, g: .26 }); });
def('lanternBreak', { dur: 1.1, n: 3, level: -13.5, bus: 'world', send: .32, prio: 3, what: 'a lantern bursts and goes out' }, (k) => { crack(k, 0, .8, 3000, .01); k.modal({ parts: iron(520 * k.r(.9, 1.1), .3), g: .4 }); k.chips({ d: .6, n: 46, f: [1900, 9000], dec: [.02, .15], g: .8, bias: 2.2, body: 1 }); k.noise({ t: .03, d: .4, color: 'pink', type: 'lp', f: [[0, 1800], [.4, 250]], q: .7, env: [[0, 0], [.03, 1], [.4, 0]], turb: .6, rate: 24, g: .4 }); });
def('columnCrack', { dur: 1.5, n: 3, level: -10.5, bus: 'world', send: .4, prio: 3, what: 'a column or gravestone cracks and crumbles' }, (k) => {
  crack(k, 0, .9, 1300, .018); sub(k, 0, 120, 38, .45, 1, 1.6); for (let j = 0, t = .01; j < 6; j++, t += k.r(.02, .09)) k.noise({ t, d: .07, color: 'white', f: k.r(450, 1700), q: 1.3, env: [[0, 1], [.07, 0]], drive: 1.4, g: 1.05 - j * .12 });
  k.chips({ t: .08, d: 1.1, n: 54, f: [230, 1700], dec: [.012, .05], g: .42, bias: 1.3, body: 1 }); k.noise({ t: .05, d: 1.1, color: 'pink', type: 'lp', f: [[0, 1500], [1.1, 200]], q: .6, env: [[0, 0], [.06, 1], [1.1, 0]], turb: .5, g: .3 });
});
// the column trap: he hits a candy-cane column, it groans, tips, comes down
def('columnSnap', { dur: 1.5, n: 2, level: -10, bus: 'world', send: .5, prio: 3, what: 'a giant candy-cane column snaps at the foot, then groans as it starts to tip' }, (k) => {
  crack(k, 0, 1.2, 1900, .016); k.modal({ parts: wood(410 * k.r(.95, 1.05), .16), g: 1.1 }); k.modal({ t: .03, parts: wood(655, .1), g: .7 }); sub(k, 0, 140, 50, .3, .9, 1.4);
  for (let j = 0, t = .05; j < 7; j++, t += k.r(.05, .13)) { k.modal({ t, parts: wood(k.r(700, 1900), .05), g: .55 - j * .05 }); k.noise({ t, d: .03, f: k.r(1800, 4200), q: 1, env: [[0, 1], [.03, 0]], g: .5 - j * .05 }); }
  k.tone({ t: .25, d: 1.2, shape: 'saw', f: [[0, 92], [.5, 71], [1.2, 118]], env: [[0, 0], [.2, .5], [.9, 1], [1.2, 0]], am: .9, amRate: [[0, 17], [1.2, 41]], g: .4, drive: 1 });
  k.noise({ t: .25, d: 1.2, color: 'pink', f: [[0, 300], [1.2, 900]], q: 3, env: [[0, 0], [1, 1], [1.2, 0]], turb: .9, rate: 30, g: .45 });
});
def('columnCrash', { dur: 2.4, n: 1, level: -7.5, bus: 'world', send: .55, ch: 2, prio: 3, what: 'the column comes down across him' }, (k) => {
  slam(k, .9); k.modal({ parts: wood(230, .24), g: .9 }); k.modal({ t: .05, parts: wood(340, .18), g: .6 });
  for (let j = 0, t = .04; j < 9; j++, t += k.r(.03, .11)) k.modal({ t, parts: wood(k.r(500, 1700), k.r(.04, .1)), g: .7 - j * .06, pan: k.r(-.7, .7) });
  k.chips({ t: .05, d: 1.6, n: 90, f: [900, 6200], dec: [.012, .06], g: .5, bias: 1.5, body: 1, wide: 1 }); snowBurst(k, { t: .08, d: 1.4, g: .6, size: 1.6 });
});
def('iceCrack', { dur: 1.3, n: 4, level: -13, bus: 'world', send: .5, prio: 3, what: 'the pond cracks: whip crack that runs away through the ice' }, (k) => {
  crack(k, 0, .8, 2400, .008); k.tone({ t: .004, d: .5, f: [[0, 3400], [.05, 900], [.5, 190]], env: [[0, 1], [.06, .35], [.5, 0]], g: .55 }); k.tone({ t: .03, d: .7, f: [[0, 2600], [.08, 700], [.7, 150]], env: [[0, 1], [.1, .3], [.7, 0]], g: .32 });
  k.snaps({ d: .6, rateHz: [[0, 420], [.6, 24]], env: [[0, 1], [.6, .15]], f: 3200, q: 1, len: .002, g: .5 }); k.chips({ t: .05, d: .6, n: 20, f: [1300, 5200], dec: [.02, .09], g: .24 });
});
def('crookSnap', { dur: 2.3, n: 1, level: -9, bus: 'world', send: .5, ch: 2, prio: 3, what: 'the licked point of his crozier snaps off, sings as it spins away, and sticks in the snow at 1.25 s' }, (k) => {
  crack(k, 0, 1.2, 2300, .014); k.noise({ d: .09, color: 'white', f: [[0, 3200], [.09, 900]], q: .9, env: [[0, 1], [.02, .5], [.09, 0]], drive: 2.6, g: 1.1 });
  k.modal({ parts: iron(311, 1.3, 1.3), g: 1.2, beat: 5, spread: .5, bend: .1 }); k.modal({ t: .006, parts: iron(D3, 1.5, .8), g: .7, beat: 2, spread: .4 }); sub(k, 0, 150, 44, .35, 1, 1.6);
  k.chips({ t: .02, d: .5, n: 26, f: [2600, 9000], dec: [.02, .12], g: .3, wide: 1 });
  for (let t = .16, j = 0; t < 1.2; j++) { k.tone({ t, d: .15, f: [[0, 1480 - j * 38], [.15, 1320 - j * 38]], env: [[0, 0], [.05, 1], [.15, 0]], g: .2 * (1 - t * .5), pan: -.2 + t * .7 }); k.noise({ t, d: .13, color: 'pink', f: 1500, q: 1.6, env: [[0, 0], [.05, 1], [.13, 0]], g: .24 * (1 - t * .5), pan: -.2 + t * .7 }); t += .115 + j * .008; }
  sub(k, 1.25, 150, 62, .13, .8); k.noise({ t: 1.25, d: .2, color: 'pink', type: 'lp', f: [[0, 3000], [.2, 500]], q: .7, env: [[0, 1], [.05, .4], [.2, 0]], g: .7, pan: .6 }); k.modal({ t: 1.25, parts: iron(720, .5, 1), g: .45, beat: 9, pan: .6 });
});
def('beardCut', { dur: .5, n: 3, level: -17, bus: 'player', send: .12, prio: 4, what: 'the blade shears through old wool' }, (k) => {
  k.noise({ d: .16, color: 'white', f: [[0, 2400], [.12, 6200], [.16, 5200]], q: 1.3, env: [[0, .05], [.03, .5], [.12, 1], [.16, 0]], turb: .8, rate: 210, g: .8 }); rip(k, { t: .01, d: .2, g: .6, f: 4200 });
  k.modal({ t: .11, parts: blade(2100 * k.r(.95, 1.05), .16), g: .22 }); k.noise({ t: .12, d: .3, color: 'pink', type: 'lp', f: [[0, 1400], [.3, 350]], q: .6, env: [[0, 0], [.04, 1], [.3, 0]], g: .22 });
});
// the pond trap: the ice gives way under him, and those who drowned there take hold
def('pondBreak', { dur: 2.7, n: 1, level: -7.5, bus: 'world', send: .5, ch: 2, prio: 3, what: 'his weight goes through the ice: whip crack, a sheet shattering, a deep splash, slabs knocking' }, (k) => {
  crack(k, 0, 1.2, 2200, .012); k.tone({ t: .003, d: .45, f: [[0, 3600], [.05, 880], [.45, 170]], env: [[0, 1], [.06, .4], [.45, 0]], g: .7, pan: -.4 }); k.tone({ t: .035, d: .6, f: [[0, 2700], [.07, 640], [.6, 130]], env: [[0, 1], [.09, .35], [.6, 0]], g: .5, pan: .5 });
  k.chips({ t: .03, d: .9, n: 70, f: [900, 6800], dec: [.02, .11], g: .75, bias: 1.8, body: 1, wide: 1 });
  k.noise({ t: .02, d: .22, color: 'white', f: [[0, 2600], [.22, 700]], q: .8, env: [[0, 1], [.05, .5], [.22, 0]], drive: 2, g: .9, wide: .5 });
  sub(k, .1, 118, 31, .9, 1.2, 1.8);                                      // the body of water
  k.noise({ t: .1, d: 1.9, color: 'pink', type: 'lp', f: [[0, 500], [.1, 2600], [.5, 1100], [1.9, 260]], q: .7, env: [[0, .0001], [.07, 1], [.35, .5], [1.9, 0]], turb: .55, rate: 21, drive: 1.6, g: 1.1, wide: .7 });
  k.noise({ t: .3, d: 1.8, color: 'white', f: [[0, 3400], [1.8, 1500]], q: .7, env: [[0, 0], [.12, 1], [.6, .3], [1.8, 0]], turb: .85, rate: 38, g: .3, wide: .9 });
  for (let j = 0; j < 9; j++) { const t = .75 + j * .19 + k.r(0, .08); k.modal({ t, parts: wood(k.r(260, 760), k.r(.06, .13)), g: .5 - j * .04, pan: k.r(-.7, .7) }); }
  for (let j = 0; j < 16; j++) { const t = .5 + Math.pow(k.r(), .8) * 1.9, f = k.r(240, 760); k.tone({ t, d: .07, f: [[0, f], [.07, f * 1.7]], env: [[0, 0], [.012, 1], [.07, 0]], g: k.r(.06, .17), pan: k.r(-.6, .6) }); } // bubbles
});
def('pondHands', { dur: 2.3, n: 2, level: -12, bus: 'world', send: .45, ch: 2, prio: 4, what: 'many wet hands slap onto cloth and ice; a drowned breath under it' }, (k) => {
  for (let j = 0; j < 26; j++) { const t = .02 + Math.pow(k.r(), .85) * 1.45, g = k.r(.45, 1), p = k.r(-.8, .8); k.noise({ t, d: .07, color: 'white', f: [[0, k.r(1300, 2400)], [.07, k.r(420, 700)]], q: 1.1, env: [[0, 1], [.014, .45], [.07, 0]], drive: 1.2, g: g * .6, pan: p }); sub(k, t, k.r(150, 210), 85, .06, g * .4); k.snaps({ t: t + .012, d: .08, rateHz: 420, env: [[0, 1], [.08, 0]], f: k.r(1200, 2300), q: 2.5, len: .003, g: g * .22, pan: p }); }
  for (const [f, q, g] of [[430, 9, 1], [820, 9, .7], [2350, 8, .22]]) k.noise({ t: 0, d: 2.3, color: 'pink', f: [[0, f * .9], [1.1, f * 1.08], [2.3, f * .86]], q, env: [[0, 0], [.7, .8], [1.3, 1], [2.3, 0]], turb: .35, rate: 6, g: g * .42, wide: .8 });
  for (const [f, p] of [[146.8, -.5], [155.6, .5], [220, 0], [207.6, .3]]) k.tone({ t: 0, d: 2.3, shape: 'tri', f: [[0, f * .97], [1.2, f], [2.3, f * .955]], env: [[0, 0], [.8, .7], [1.4, 1], [2.3, 0]], am: .4, amRate: 4.7 + p, g: .13, pan: p });
  return { drive: .3, soft: .003 };
});
def('killBlow', { dur: 3.6, n: 1, level: -7, bus: 'player', send: .6, ch: 2, prio: 3, what: 'the last blow' }, (k) => {
  fleshHit(k, 1); deflect(k, 0); sub(k, 0, 105, 24, 1.6, 1.3, 2);
  k.modal({ t: .004, parts: bell(D3, 3.4, 1), g: 1.2, beat: .7, spread: .5, jitter: .0006 }); k.modal({ t: .004, parts: bell(D2, 3.4, .6), g: .8, beat: .5, spread: .3, jitter: .0006 });
  k.noise({ t: .05, d: 3, color: 'pink', type: 'lp', f: [[0, 2400], [3, 160]], q: .6, env: [[0, .0001], [.05, 1], [.6, .3], [3, 0]], turb: .4, rate: 9, g: .3, wide: .9 });
});
