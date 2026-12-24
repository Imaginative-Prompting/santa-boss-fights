// Shared offline DSP for the music renderer (pure JS, no dependencies).
import { writeFileSync } from 'node:fs';
export const SR = 48000;
export const TAU = Math.PI * 2;
export const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
export const db = d => Math.pow(10, d / 20);
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export function rng(seed = 1) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const gauss = r => Math.sqrt(-2 * Math.log(1 - r() * 0.999999)) * Math.cos(TAU * r());
// ---------- FFT (radix 2, in place, Float64) ----------
const twCache = new Map();
function twiddles(n) {
  let t = twCache.get(n);
  if (!t) { const c = new Float64Array(n / 2), s = new Float64Array(n / 2); for (let i = 0; i < n / 2; i++) { c[i] = Math.cos(TAU * i / n); s[i] = Math.sin(TAU * i / n); } t = { c, s }; twCache.set(n, t); }
  return t;
}
export function fft(re, im, inv = false) {
  const n = re.length, { c, s } = twiddles(n);
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) {
    const h = len >> 1, st = n / len;
    for (let i = 0; i < n; i += len) for (let k = 0, w = 0; k < h; k++, w += st) {
      const wr = c[w], wi = inv ? s[w] : -s[w], a = i + k, b = a + h;
      const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
      re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
    }
  }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
// Convolve TWO real signals (L,R) with TWO real impulse responses at once (overlap-add).
export function convolveStereo(L, R, hL, hR) {
  const hl = Math.max(hL.length, hR.length); let n = 1; while (n < hl * 2) n <<= 1; n = Math.max(n, 65536);
  const B = n - hl + 1, len = L.length + hl - 1, oL = new Float32Array(len), oR = new Float32Array(len);
  const HLr = new Float64Array(n), HLi = new Float64Array(n), HRr = new Float64Array(n), HRi = new Float64Array(n);
  HLr.set(hL); HRr.set(hR); fft(HLr, HLi); fft(HRr, HRi);
  const re = new Float64Array(n), im = new Float64Array(n), pr = new Float64Array(n), pi = new Float64Array(n);
  for (let o = 0; o < L.length; o += B) {
    re.fill(0); im.fill(0); const m = Math.min(B, L.length - o);
    let any = false; for (let i = 0; i < m; i++) { re[i] = L[o + i]; im[i] = R[o + i]; if (re[i] || im[i]) any = true; }
    if (!any) continue;
    fft(re, im); // re+j*im packs both channels
    for (let k = 0; k < n; k++) {
      const q = (n - k) & (n - 1);
      const lr = (re[k] + re[q]) / 2, li = (im[k] - im[q]) / 2, rr = (im[k] + im[q]) / 2, ri = (re[q] - re[k]) / 2;
      const ar = lr * HLr[k] - li * HLi[k], ai = lr * HLi[k] + li * HLr[k], br = rr * HRr[k] - ri * HRi[k], bi = rr * HRi[k] + ri * HRr[k];
      pr[k] = ar - bi; pi[k] = ai + br;
    }
    fft(pr, pi, true);
    const e = Math.min(n, len - o); for (let i = 0; i < e; i++) { oL[o + i] += pr[i]; oR[o + i] += pi[i]; }
  }
  return { L: oL, R: oR };
}
// ---------- band-limited wavetables from harmonic amplitudes/phases ----------
export const TSIZE = 8192;
// amp(k) -> [a, phase]; returns {pick(f0)->Float32Array(TSIZE+1)}
export function makeTables(amp, sr = SR) {
  const levels = [];
  for (let H = 640; H >= 4; H = Math.floor(H / 1.414)) {
    const re = new Float64Array(TSIZE), im = new Float64Array(TSIZE);
    for (let k = 1; k <= H; k++) { const [a, p] = amp(k); const taper = k > H * 0.85 ? 0.5 + 0.5 * Math.cos(Math.PI * (k - H * 0.85) / (H * 0.15 + 1)) : 1; re[k] = a * taper * Math.cos(p); im[k] = a * taper * Math.sin(p); }
    fft(re, im, true); const t = new Float32Array(TSIZE + 1); for (let i = 0; i < TSIZE; i++) t[i] = re[i] * TSIZE; t[TSIZE] = t[0]; levels.push({ H, t });
  }
  return { levels, pick(f0) { const m = sr * 0.5 / f0; for (const l of levels) if (l.H <= m) return l.t; return levels[levels.length - 1].t; } };
}
// ---------- filters (in-place helpers) ----------
export function biquad(type, f, q, gain = 0, sr = SR) {
  const w = TAU * clamp(f, 5, sr * 0.49) / sr, c = Math.cos(w), s = Math.sin(w), a = s / (2 * q), A = Math.pow(10, gain / 40); let b0, b1, b2, a0, a1, a2;
  if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a; }
  else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a; }
  else if (type === 'bp') { b0 = a; b1 = 0; b2 = -a; a0 = 1 + a; a1 = -2 * c; a2 = 1 - a; }
  else if (type === 'pk') { b0 = 1 + a * A; b1 = -2 * c; b2 = 1 - a * A; a0 = 1 + a / A; a1 = -2 * c; a2 = 1 - a / A; }
  else { const sq = 2 * Math.sqrt(A) * a, hs = type === 'hs' ? -1 : 1; b0 = A * ((A + 1) - hs * (A - 1) * c + sq); b1 = hs * 2 * A * ((A - 1) - hs * (A + 1) * c); b2 = A * ((A + 1) - hs * (A - 1) * c - sq); a0 = (A + 1) + hs * (A - 1) * c + sq; a1 = -hs * 2 * ((A - 1) + hs * (A + 1) * c); a2 = (A + 1) + hs * (A - 1) * c - sq; }
  return { b0: b0 / a0, b1: b1 / a0, b2: b2 / a0, a1: a1 / a0, a2: a2 / a0 };
}
export function filter(x, k) { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; const { b0, b1, b2, a1, a2 } = k; for (let i = 0; i < x.length; i++) { const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; } return x; }
export function eq(st, ...bands) { for (const [t, f, q, g] of bands) { const k = biquad(t, f, q, g); filter(st.L, k); filter(st.R, k); } return st; }
// ---------- concert hall: early reflections + diffuse tail, HF dies sooner. Convolve with it. ----------
export function hallIR({ sr = SR, t60 = 2.8, predelay = 0.022, bright = 0.5, seed = 7, early = 0.6, lowBoost = 1.15 } = {}) {
  const n = Math.floor(sr * (t60 * 1.15 + predelay)), out = {};
  const bands = [[125, t60 * lowBoost, 0.9], [400, t60, 1], [1200, t60 * 0.92, 0.9], [3200, t60 * (0.45 + 0.35 * bright), 0.62], [7500, t60 * (0.22 + 0.25 * bright), 0.34]];
  ['L', 'R'].forEach((ch, ci) => {
    const r = rng(seed * 31 + ci * 977 + 1), h = new Float32Array(n), pd = Math.floor(predelay * sr);
    for (const [f, t, g] of bands) {
      const x = new Float32Array(n); for (let i = pd; i < n; i++) { const tt = (i - pd) / sr; x[i] = (r() * 2 - 1) * Math.pow(10, -3 * tt / t) * (1 - Math.exp(-tt / 0.028)); }
      filter(x, biquad('bp', f, 0.7)); for (let i = 0; i < n; i++) h[i] += x[i] * g;
    }
    const re = rng(seed * 57 + 5); // shared geometry, slightly different per ear
    for (let i = 0; i < 26; i++) { const t = 0.006 + 0.085 * Math.pow(re(), 1.2), a = early * 0.5 * Math.exp(-t * 16) * (re() < 0.5 ? -1 : 1) * (0.55 + 0.9 * r()); const p = pd * 0.4 + t * sr + r() * 26 | 0; if (p + 3 < n) { h[p] += a * 0.5; h[p + 1] += a * 0.35; h[p + 2] += a * 0.15; } }
    let e = 0; for (let i = 0; i < n; i++) e += h[i] * h[i]; e = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) h[i] *= e; out[ch] = h;
  });
  return out;
}
export function reverb(st, ir, wet = 0.3, dry = 1) { const w = convolveStereo(st.L, st.R, ir.L, ir.R); for (let i = 0; i < st.L.length; i++) { w.L[i] = w.L[i] * wet + st.L[i] * dry; w.R[i] = w.R[i] * wet + st.R[i] * dry; } return w; }
// ---------- buffers ----------
export const stereo = sec => ({ L: new Float32Array(Math.ceil(sec * SR)), R: new Float32Array(Math.ceil(sec * SR)) });
export function mix(dst, src, gain = 1, at = 0) { const o = Math.round(at * SR); for (const c of ['L', 'R']) { const d = dst[c], s = src[c], n = Math.min(s.length, d.length - o); for (let i = Math.max(0, -o); i < n; i++) d[o + i] += s[i] * gain; } return dst; }
export function peak(st) { let p = 0; for (const c of ['L', 'R']) for (let i = 0; i < st[c].length; i++) { const a = Math.abs(st[c][i]); if (a > p) p = a; } return p; }
export function rms(st) { let e = 0; for (const c of ['L', 'R']) for (let i = 0; i < st[c].length; i++) e += st[c][i] ** 2; return Math.sqrt(e / (2 * st.L.length)); }
export function normalize(st, to = 0.9) { const g = to / (peak(st) || 1); for (const c of ['L', 'R']) for (let i = 0; i < st[c].length; i++) st[c][i] *= g; return st; }
export function writeWav(path, st, sr = SR) {
  const n = st.L.length, b = Buffer.alloc(44 + n * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { b.writeInt16LE(clamp(Math.round(st.L[i] * 32767), -32768, 32767), 44 + i * 4); b.writeInt16LE(clamp(Math.round(st.R[i] * 32767), -32768, 32767), 46 + i * 4); }
  writeFileSync(path, b);
}
