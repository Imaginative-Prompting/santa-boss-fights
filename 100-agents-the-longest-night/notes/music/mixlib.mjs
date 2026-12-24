// Offline mixing library for the score: FFT convolution hall, filters, limiter, loudness, wav/mp3 export. Our own code, no dependencies.
import { writeFileSync, unlinkSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
export const SR = 48000;
export function rng(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- FFT (complex, in place, radix 2) ----------
const plans = new Map();
function plan(n) {
  if (plans.has(n)) return plans.get(n);
  const bits = Math.log2(n) | 0, rev = new Uint32Array(n), cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
  for (let i = 0; i < n; i++) { let r = 0; for (let b = 0; b < bits; b++) if (i & (1 << b)) r |= 1 << (bits - 1 - b); rev[i] = r >>> 0; }
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
  const p = { rev, cos, sin }; plans.set(n, p); return p;
}
export function fft(re, im, inverse) {
  const n = re.length, { rev, cos, sin } = plan(n);
  for (let i = 0; i < n; i++) { const j = rev[i]; if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  const sg = inverse ? 1 : -1;
  for (let size = 2; size <= n; size <<= 1) {
    const h = size >> 1, step = n / size;
    for (let k = 0, tw = 0; k < h; k++, tw += step) {
      const wr = cos[tw], wi = sg * sin[tw];
      for (let i = k; i < n; i += size) {
        const j = i + h, xr = re[j] * wr - im[j] * wi, xi = re[j] * wi + im[j] * wr;
        re[j] = re[i] - xr; im[j] = im[i] - xi; re[i] += xr; im[i] += xi;
      }
    }
  }
  if (inverse) { const s = 1 / n; for (let i = 0; i < n; i++) { re[i] *= s; im[i] *= s; } }
}
/** Adds x * (hL + j hR) into outL/outR. circular: output index wraps round the buffer (seamless loops). */
export function convolveAdd(x, hL, hR, outL, outR, gain, circular) {
  const m = hL.length; let N = 1; while (N < m * 2) N <<= 1; if (N < 131072) N = 131072;
  const B = N - m, Hr = new Float64Array(N), Hi = new Float64Array(N);
  for (let i = 0; i < m; i++) { Hr[i] = hL[i]; Hi[i] = hR[i]; }
  fft(Hr, Hi, false);
  const re = new Float64Array(N), im = new Float64Array(N), len = outL.length;
  for (let s = 0; s < x.length; s += B) {
    const e = Math.min(B, x.length - s); let any = false;
    re.fill(0); im.fill(0);
    for (let i = 0; i < e; i++) { const v = x[s + i]; if (v !== 0) any = true; re[i] = v; }
    if (!any) continue;
    fft(re, im, false);
    for (let i = 0; i < N; i++) { const a = re[i], b = im[i]; re[i] = a * Hr[i] - b * Hi[i]; im[i] = a * Hi[i] + b * Hr[i]; }
    fft(re, im, true);
    for (let i = 0; i < N; i++) { let j = s + i; if (j >= len) { if (!circular) break; j %= len; } outL[j] += re[i] * gain; outR[j] += im[i] * gain; }
  }
}
/** A big stone hall with snow outside: dense, dark, long lows. Stereo, decorrelated. */
export function hallIR({ low = 4.6, mid = 3.6, high = 1.5, predelay = 0.024, len = 4.2, seed = 7, build = 0.045 } = {}) {
  const n = Math.floor(len * SR), out = [new Float32Array(n), new Float32Array(n)];
  for (let c = 0; c < 2; c++) {
    const r = rng(seed * 100 + c * 17 + 3), o = out[c], pd = Math.floor(predelay * SR);
    let l1 = 0, l2 = 0, m1 = 0, a = 0;
    const kl = 1 - Math.exp(-2 * Math.PI * 260 / SR), km = 1 - Math.exp(-2 * Math.PI * 2600 / SR), kt = 1 - Math.exp(-2 * Math.PI * 7500 / SR);
    const dl = Math.log(1000) / (low * SR), dm = Math.log(1000) / (mid * SR), dh = Math.log(1000) / (high * SR);
    let t1 = 0;
    for (let i = pd; i < n; i++) {
      const w = r() * 2 - 1, k = i - pd;
      l1 += kl * (w - l1); l2 += kl * (l1 - l2); m1 += km * (w - m1); t1 += kt * (w - t1);
      const L = l1 * 1.5, M = m1 - l1, H = t1 - m1;
      const on = 1 - Math.exp(-k / (build * SR));
      o[i] = on * (L * Math.exp(-k * dl) + M * Math.exp(-k * dm) + H * 0.75 * Math.exp(-k * dh));
    }
    // early reflections: walls of the courtyard
    for (let e = 0; e < 18; e++) { const t = 0.009 + 0.0052 * e + r() * 0.006 + e * e * 0.00016, idx = Math.floor(t * SR), g = 0.42 * Math.exp(-t * 17) * (r() < 0.5 ? -1 : 1); for (let q = 0; q < 24 && idx + q < n; q++) o[idx + q] += g * Math.exp(-q / 6) * (q === 0 ? 1 : 0.35); }
    let e = 0; for (let i = 0; i < n; i++) e += o[i] * o[i]; e = 1 / Math.sqrt(e); const fade = Math.floor(0.4 * SR);
    for (let i = 0; i < n; i++) { let g = e; if (i > n - fade) g *= (n - i) / fade; o[i] *= g; }
  }
  return out;
}
// ---------- filters ----------
export function biquad(type, f, q, db = 0) {
  const w = 2 * Math.PI * f / SR, c = Math.cos(w), s = Math.sin(w), al = s / (2 * q), A = Math.pow(10, db / 40); let b0, b1, b2, a0, a1, a2;
  if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'hp') { b0 = (1 + c) / 2; b1 = -(1 + c); b2 = b0; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; a0 = 1 + al; a1 = -2 * c; a2 = 1 - al; }
  else if (type === 'peak') { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a1 = -2 * c; a2 = 1 - al / A; }
  else if (type === 'ls') { const r = 2 * Math.sqrt(A) * al; b0 = A * ((A + 1) - (A - 1) * c + r); b1 = 2 * A * ((A - 1) - (A + 1) * c); b2 = A * ((A + 1) - (A - 1) * c - r); a0 = (A + 1) + (A - 1) * c + r; a1 = -2 * ((A - 1) + (A + 1) * c); a2 = (A + 1) + (A - 1) * c - r; }
  else { const r = 2 * Math.sqrt(A) * al; b0 = A * ((A + 1) + (A - 1) * c + r); b1 = -2 * A * ((A - 1) + (A + 1) * c); b2 = A * ((A + 1) + (A - 1) * c - r); a0 = (A + 1) - (A - 1) * c + r; a1 = 2 * ((A - 1) - (A + 1) * c); a2 = (A + 1) - (A - 1) * c - r; }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}
export function runBiquad(x, k, warm = 0) { // warm: run the last `warm` samples first, so circular loops stay seamless
  let [b0, b1, b2, a1, a2] = k, x1 = 0, x2 = 0, y1 = 0, y2 = 0; const n = x.length;
  for (let i = n - warm; i < n; i++) { const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; }
  for (let i = 0; i < n; i++) { const v = x[i], y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; x[i] = y; }
  return x;
}
/** soft peak limiter with look-ahead, circular-safe */
export function limit(L, R, ceiling = 0.89, circular = false) {
  const n = L.length, look = Math.floor(0.004 * SR), rel = Math.exp(-1 / (0.12 * SR)); const g = new Float32Array(n);
  let maxRed = 0, env = 1; const need = new Float32Array(n);
  for (let i = 0; i < n; i++) { const p = Math.max(Math.abs(L[i]), Math.abs(R[i])); need[i] = p > ceiling ? ceiling / p : 1; }
  // running minimum over the look-ahead window
  const dq = new Int32Array(n + look + 2); let h = 0, t = 0; const at = (i) => need[i >= n ? (circular ? i - n : n - 1) : i];
  const mins = new Float32Array(n);
  for (let i = 0; i < n + look; i++) { const v = at(i); while (t > h && at(dq[t - 1]) >= v) t--; dq[t++] = i; const s = i - look; if (s >= 0) { while (dq[h] < s) h++; mins[s] = at(dq[h]); } }
  for (let pass = 0; pass < (circular ? 2 : 1); pass++) for (let i = 0; i < n; i++) { const m = mins[i]; env = m < env ? env + (m - env) * 0.03 : 1 - (1 - env) * rel; if (env > 1) env = 1; g[i] = Math.min(env, need[i] < env ? need[i] : env); }
  for (let i = 0; i < n; i++) { L[i] *= g[i]; R[i] *= g[i]; if (1 - g[i] > maxRed) maxRed = 1 - g[i]; }
  return 20 * Math.log10(1 - maxRed + 1e-9);
}
// ---------- measuring ----------
export function lufs(L, R) {
  const pre = [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585], rlb = [1, -2, 1, -1.99004745483398, 0.99007225036621];
  const a = runBiquad(runBiquad(Float32Array.from(L), pre), rlb), b = runBiquad(runBiquad(Float32Array.from(R), pre), rlb);
  const w = Math.floor(0.4 * SR), hop = w >> 2, bl = []; for (let s = 0; s + w <= a.length; s += hop) { let e = 0; for (let i = s; i < s + w; i++) e += a[i] * a[i] + b[i] * b[i]; bl.push(e / w); }
  const db = (x) => -0.691 + 10 * Math.log10(x + 1e-12); let g = bl.filter((x) => db(x) > -70); if (!g.length) return { I: -99, S: [] };
  const m1 = g.reduce((s, x) => s + x, 0) / g.length; g = g.filter((x) => db(x) > db(m1) - 10); const I = db(g.reduce((s, x) => s + x, 0) / g.length);
  return { I, max: db(Math.max(...bl)), blocks: bl.map(db) };
}
export function stats(L, R) {
  let p = 0, s = 0, dc = 0, nan = 0; for (let i = 0; i < L.length; i++) { const a = L[i], b = R[i]; if (!(a === a) || !(b === b)) { nan++; L[i] = R[i] = 0; continue; } const m = Math.max(Math.abs(a), Math.abs(b)); if (m > p) p = m; s += a * a + b * b; dc += a + b; }
  // spectral balance: low <200, mid 200-2k, high >2k (dB rel. to total)
  const bal = [['sub', 20, 80], ['low', 80, 250], ['mid', 250, 2000], ['pres', 2000, 6000], ['air', 6000, 16000]].map(([n, a, b]) => { const x = runBiquad(runBiquad(Float32Array.from(L), biquad('hp', a, 0.707)), biquad('lp', b, 0.707)); let e = 0; for (let i = 0; i < x.length; i++) e += x[i] * x[i]; return n + ' ' + (10 * Math.log10(e / (s / 2) + 1e-12)).toFixed(0); }).join('  ');
  return { peak: 20 * Math.log10(p + 1e-9), rms: 10 * Math.log10(s / (2 * L.length) + 1e-12), dc: dc / (2 * L.length), nan, bal };
}
// ---------- files ----------
export function writeWav(file, L, R) {
  const n = L.length, b = Buffer.alloc(44 + n * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  const v = new Int16Array(b.buffer, b.byteOffset + 44, n * 2), r = rng(99); let j = 0;
  for (let i = 0; i < n; i++) { const d1 = r() - r(), d2 = r() - r(); v[j++] = Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767 + d1 * 0.5))); v[j++] = Math.max(-32768, Math.min(32767, Math.round(R[i] * 32767 + d2 * 0.5))); }
  writeFileSync(file, b);
}
export function writeMp3(file, L, R, q = 5, mono = false) {
  const wav = `${process.env.TMPDIR || '.'}/m${process.pid}_${Math.floor(performance.now())}.wav`; writeWav(wav, L, R);
  const tmp = file.replace(/\.mp3$/, `.tmp${process.pid}.mp3`);
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', wav, '-map_metadata', '-1', '-c:a', 'libmp3lame', '-q:a', String(q), ...(mono ? ['-ac', '1'] : []), tmp]);
  unlinkSync(wav); if (r.status !== 0) throw new Error('ffmpeg: ' + r.stderr); spawnSync('mv', [tmp, file]);
}
