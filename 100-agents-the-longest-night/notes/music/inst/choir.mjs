// The choir: every singer is a glottal pulse + breath through a moving vocal tract (5 formants),
// with own tuning, vibrato, timing and place on the risers. Sings real syllables.
// fn(sr, midi, durSec, vel, opts) -> {L, R, pre}; `pre` = seconds of consonant before the beat.
import { makeTables, TSIZE, rng, gauss, mtof, clamp, lerp, biquad } from './dsp.mjs';
const PI = Math.PI, TAU = PI * 2;
// ---------- glottal source: skewed pulse, soft and pressed version, as band-limited tables ----------
function pulse(open, skew, tilt, corner) { // harmonic amps/phases of an asymmetric flow-derivative pulse
  const N = 4096, x = new Float64Array(N), P = Math.floor(N * open * skew), C = Math.floor(N * open);
  for (let i = 0; i < N; i++) x[i] = i < P ? 0.5 - 0.5 * Math.cos(PI * i / P) : i < C ? Math.cos(PI * 0.5 * (i - P) / (C - P)) : 0;
  const d = new Float64Array(N); for (let i = 0; i < N; i++) d[i] = x[(i + 1) % N] - x[i];
  const cache = [];
  return k => { if (!cache[k]) { let a = 0, b = 0; for (let i = 0; i < N; i++) { const w = TAU * ((k * i) % N) / N; a += d[i] * Math.cos(w); b -= d[i] * Math.sin(w); } const m = Math.hypot(a, b) * Math.pow(k, -tilt) / (1 + Math.pow(k / corner, 2)) ** 0.5; cache[k] = [m, Math.atan2(b, a)]; } return cache[k]; };
}
let TBL = null; const srcTables = sr => TBL && TBL.sr === sr ? TBL : (TBL = { sr, soft: makeTables(pulse(0.78, 0.62, 0.55, 14), sr), loud: makeTables(pulse(0.52, 0.72, 0.0, 60), sr) });
// ---------- vocal tracts: formant centres per section and vowel, singers' ring cluster in the low voices ----------
const V = {
  S: { a: [820, 1210, 2850, 3850, 4900], e: [420, 2100, 2900, 3800, 4900], i: [300, 2350, 3050, 3950, 4900], o: [480, 880, 2800, 3750, 4900], u: [340, 760, 2700, 3700, 4900] },
  A: { a: [780, 1160, 2750, 3550, 4700], e: [410, 1880, 2750, 3500, 4700], i: [320, 2100, 2850, 3650, 4700], o: [460, 830, 2700, 3500, 4700], u: [330, 700, 2550, 3500, 4700] },
  T: { a: [660, 1090, 2560, 2920, 3350], e: [400, 1720, 2560, 3050, 3500], i: [295, 1900, 2650, 3150, 3550], o: [430, 800, 2520, 2850, 3200], u: [330, 640, 2480, 2860, 3250] },
  B: { a: [600, 1010, 2320, 2640, 3000], e: [390, 1600, 2380, 2780, 3150], i: [270, 1760, 2480, 2900, 3300], o: [410, 740, 2320, 2620, 2950], u: [310, 590, 2280, 2600, 2950] },
};
const BW = { S: [85, 100, 140, 170, 220], A: [80, 95, 130, 160, 210], T: [65, 80, 100, 110, 150], B: [55, 72, 95, 105, 140] };
// consonants: d length s, F formant target (null = keep the vowel's), v voice, h breath through the tract, n noise level [centre Hz, Q], x special
const C = {
  s: { d: .095, v: 0, h: .02, n: .55, f: 6600, q: .9 }, z: { d: .07, v: .3, h: 0, n: .3, f: 6200, q: .9 }, sh: { d: .09, v: 0, h: .05, n: .5, f: 3100, q: 1.1 }, f: { d: .075, v: 0, h: .04, n: .2, f: 4800, q: .5 }, v: { d: .055, v: .38, h: .03, n: .07, f: 4200, q: .5, F: [280, 1050, 2300, 3300, 4200] },
  h: { d: .07, v: 0, h: .5, n: 0, f: 1000, q: 1 }, y: { d: .06, v: .7, h: 0, n: 0, f: 1000, q: 1, F: [270, 2150, 2900, 3500, 4500] }, w: { d: .06, v: .6, h: 0, n: 0, f: 1000, q: 1, F: [290, 620, 2300, 3300, 4300] },
  m: { d: .085, v: .42, h: 0, n: 0, f: 1000, q: 1, F: [250, 1050, 2250, 3200, 4200], nas: 1 }, n: { d: .075, v: .42, h: 0, n: 0, f: 1000, q: 1, F: [260, 1650, 2550, 3400, 4300], nas: 1 }, l: { d: .07, v: .6, h: 0, n: 0, f: 1000, q: 1, F: [330, 1150, 2750, 3500, 4400] },
  r: { d: .095, v: .62, h: .02, n: 0, f: 1000, q: 1, F: [430, 1350, 1850, 3200, 4200], roll: 1 },
  t: { d: .075, stop: .046, n: .85, f: 4300, q: .8, h: .12 }, k: { d: .085, stop: .05, n: .75, f: 2000, q: 1.6, h: .18 }, p: { d: .07, stop: .048, n: .4, f: 1100, q: .5, h: .16 },
  d: { d: .06, stop: .038, n: .4, f: 3600, q: .8, h: 0, bar: .13 }, g: { d: .065, stop: .04, n: .4, f: 1800, q: 1.6, h: 0, bar: .13 }, b: { d: .06, stop: .042, n: .25, f: 900, q: .5, h: 0, bar: .13 }, ch: { d: .12, stop: .045, n: .6, f: 3300, q: 1.1, h: .05, fr: 1 },
};
const VOW = 'aeiou';
export function parseSyl(s) {
  s = String(s || 'a').toLowerCase().replace(/ae|oe/g, 'e').replace(/qu/g, 'kw').replace(/ph/g, 'f').replace(/x/g, 'ks').replace(/c(?=[ei])/g, 'ch').replace(/chh/g, 'ch').replace(/c(?!h)/g, 'k').replace(/j/g, 'y').replace(/[^a-z]/g, '');
  const on = [], vo = [], co = []; let i = 0;
  while (i < s.length) { const two = s.slice(i, i + 2), ch = (two === 'ch' || two === 'sh') ? two : s[i]; if (VOW.includes(ch)) { if (co.length) break; vo.push(ch); } else if (C[ch]) (vo.length ? co : on).push(ch); i += ch.length; }
  if (!vo.length) return { on: [], vo: [on[0] === 'n' ? '_n' : '_m'], co: [] };
  return { on, vo, co };
}
const hum = { _m: { F: [250, 1050, 2250, 3200, 4200] }, _n: { F: [260, 1650, 2550, 3400, 4300] } };
// loudness compensation so 'i'/'u' are not lost next to 'a'
const vowelGain = {}; function vGain(sec, v, f0) { const key = sec + v + Math.round(f0 / 40); if (vowelGain[key]) return vowelGain[key]; const F = v[0] === '_' ? hum[v].F : V[sec][v], B = BW[sec]; let e = 0; for (let k = 1; k * f0 < 6000; k++) { let g = 1 / Math.pow(k, 1.15); const f = k * f0; for (let i = 0; i < 5; i++) { const fi = i === 0 ? Math.max(F[0], f0 * 1.03) : F[i]; g *= (fi * fi) / Math.hypot(fi * fi - f * f, f * B[i]); } e += g * g; } return vowelGain[key] = Math.pow(1 / Math.sqrt(e), 0.85); }

const NF = 6;
function residues(F, G) { // partial-fraction amplitudes of the vocal tube incl. the higher formants we do not run
  const last = F[NF - 1]; for (let i = 0; i < NF; i++) { const f2 = F[i] * F[i]; let c = 1; for (let j = 0; j < NF; j++) if (j !== i) { const q = F[j] * F[j]; c *= q / (q - f2); } for (let j = 1; j < 9; j++) { const q = (last + j * 1080) ** 2; c *= q / (q - f2); } G[i] = c; } return G;
}
const CT = 48; // control step in samples (1 ms)
// one singer adds itself into out
function sing(out, sr, sec, midi, dur, vel, o, syl, pre, seed, idx, count) {
  const r = rng(seed), T = srcTables(sr), F0 = mtof(midi), fv = V[sec], bw = BW[sec], size = Math.exp(gauss(r) * 0.028) * (o.tract ?? 1); // tract length
  const legato = o.from != null, late = legato ? gauss(r) * 0.012 : Math.abs(gauss(r)) * 0.011 + gauss(r) * 0.009;
  const t0 = Math.max(0.0, pre + late * (o.tight != null ? 1 - o.tight : 1)), tEnd = t0 + dur, det = gauss(r) * 0.055 * (o.detune ?? 1), vibR = 5.4 + gauss(r) * 0.42, vibD = (o.vib ?? 1) * (0.13 + 0.07 * r()) * (sec === 'S' || sec === 'A' ? 1.05 : 1.0), vibP = r() * TAU, vibOn = 0.22 + 0.3 * r();
  const att = (o.att ?? (legato ? 0.05 : lerp(0.11, 0.035, vel))) * (0.8 + 0.5 * r()), rel = (o.rel ?? 0.16) * (0.8 + 0.6 * r()), v2 = o.vel2 ?? null, breath = (o.breath ?? 0.25) * (0.7 + 0.6 * r()), whisper = !!o.whisper;
  // ---- phoneme timeline: consonants before the beat, vowel on it, coda before the end
  const seg = []; let p = t0; for (let i = syl.on.length - 1; i >= 0; i--) { const c = C[syl.on[i]], d = c.d * (o.cons ?? 1) * (0.92 + 0.16 * r()); p -= d; seg.unshift({ t: p, d, c, k: syl.on[i] }); }
  let coda = 0; for (const c of syl.co) coda += C[c].d * 0.85; const vEnd = Math.max(t0 + dur * 0.45, tEnd - coda), vs = syl.vo; vs.forEach((v, i) => { const a = i === 0 ? t0 : t0 + (vEnd - t0) * (0.55 + 0.25 * (i - 1)); seg.push({ t: a, d: (i + 1 < vs.length ? t0 + (vEnd - t0) * (0.55 + 0.25 * i) : vEnd) - a, v }); });
  p = vEnd; for (const k of syl.co) { const c = C[k], d = c.d * 0.85; seg.push({ t: p, d, c, k }); p += d; } seg.push({ t: Math.max(p, tEnd), d: 99, end: 1 });
  const nS = out.L.length, start = Math.max(0, Math.floor((seg[0].t - 0.01) * sr / CT)), stop = Math.min(Math.floor(nS / CT), Math.ceil((tEnd + rel * 5 + 0.25) * sr / CT));
  // ---- place on the risers
  const wide = o.width ?? 0.8, pan = clamp((count > 1 ? (idx / (count - 1) - 0.5) * 2 : 0) * wide + gauss(r) * 0.08, -1, 1), dist = 0.78 + 0.3 * r(), gL = Math.cos((pan + 1) * PI / 4) * dist, gR = Math.sin((pan + 1) * PI / 4) * dist, itd = Math.round(Math.abs(pan) * 0.00045 * sr), dl = new Float32Array(64); let dp = 0;
  // ---- state
  const firstV = syl.vo[0], F = (firstV[0] === '_' ? hum[firstV].F : fv[firstV]).map(x => x * size), tgt = F.slice(), P = new Float64Array(NF), G = new Float64Array(NF), GS = new Float64Array(NF), dG = new Float64Array(NF); let gInit = 0; let av = 0, ah = 0, an = 0, nas = firstV[0] === '_' ? 1 : 0, nf = 4000, nq = 1, pit = (legato ? o.from : midi - (o.scoop ?? 0.35) * (0.4 + 0.9 * r())), ph = r() * 0.999, drift = 0, shim = 0, si = 0, rollP = r() * TAU;
  const y1 = new Float64Array(NF), y2 = new Float64Array(NF), A = new Float64Array(NF), B = new Float64Array(NF), D = new Float64Array(NF); let n1 = 0, n2 = 0, lpn = 0, lpo = 0, gV = 0, gH = 0, gN = 0, incO = 0; const vg = vGain(sec, firstV, F0), pk = r2 => 1 - Math.exp(-CT / sr / r2);
  const kAtt = pk(att), kRel = pk(rel * 0.45), kF = pk(0.017), kFq = pk(0.009), kC = pk(0.007), kGl = pk((o.glide ?? 0.045) * (0.8 + 0.5 * r())), nb = { b0: 0, a1: 0, a2: 0 };
  let tableS = T.soft.pick(F0 * 1.09), tableL = T.loud.pick(F0 * 1.09);
  for (let c = start; c < stop; c++) {
    const t = c * CT / sr; while (si + 1 < seg.length && t >= seg[si + 1].t) si++; const g = seg[si], u = clamp((t - t0) / dur, 0, 1), dyn = v2 == null ? vel : lerp(vel, v2, u * u * (3 - 2 * u)), amp = Math.pow(dyn, 1.0) * (0.965 + 0.035 * Math.sin(PI * u));
    let tv = 0, th = 0, tn = 0, tnas = 0, kv = kC, kf = kF, burst = 0;
    if (t >= seg[0].t) {
      if (g.v) { const vv = g.v[0] === '_' ? hum[g.v].F : fv[g.v]; for (let i = 0; i < 5; i++) tgt[i] = vv[i] * size; tv = amp; th = amp * breath * 0.16; tnas = g.v[0] === '_' ? 1 : 0; kv = kAtt; }
      else if (g.c) { const cc = g.c, q = t - g.t; kf = kFq; if (cc.F) for (let i = 0; i < 5; i++) tgt[i] = cc.F[i] * size; else if (seg[si + 1] && seg[si + 1].v && seg[si + 1].v[0] !== '_') { const vv = fv[seg[si + 1].v]; for (let i = 0; i < 5; i++) tgt[i] = vv[i] * size; }
        if (cc.stop) { if (q < cc.stop) { tv = (cc.bar || 0) * amp; } else { const b = q - cc.stop; burst = cc.fr ? 1 : Math.exp(-b / 0.009); tn = cc.n * burst * amp; th = cc.h * amp; tv = 0; } } else { tv = cc.v * amp * (cc.roll ? 0.55 + 0.45 * Math.sin(rollP + TAU * 25 * q) : 1); th = cc.h * amp; tn = cc.n * amp; tnas = cc.nas || 0; }
        nf = cc.f; nq = cc.q; }
      else { kv = kRel; }
    }
    if (whisper) { th = Math.max(th, tv * 0.9); tv = 0; }
    av += (tv - av) * kv; ah += (th - ah) * (g.v ? kAtt : kC); an += (tn - an) * (burst ? 1 : pk(0.006)); nas += (tnas - nas) * pk(0.012);
    if (av < 1e-5 && ah < 1e-5 && an < 1e-5 && g.end && t > tEnd + 0.05) break;
    drift += (gauss(r) * 0.055 - drift * 0.035) * 0.055; shim += (gauss(r) - shim) * 0.03; pit += (midi - pit) * kGl;
    const vo = clamp((t - t0 - vibOn) / 0.5, 0, 1), f0 = mtof(pit + det + drift + vibD * vo * Math.sin(vibP + TAU * vibR * t + 0.6 * Math.sin(t * 1.7 + vibP))), inc = f0 / sr * TSIZE;
    for (let i = 0; i < 5; i++) F[i] += (tgt[i] - F[i]) * kf;
    P[0] = whisper ? F[0] : Math.max(F[0], f0 * 1.03); for (let i = 1; i < 5; i++) P[i] = Math.max(F[i], P[i - 1] * 1.09 + 60); P[5] = P[4] + 1080 * size; residues(P, G);
    for (let i = 0; i < NF; i++) { const f = P[i], b = (i < 5 ? bw[i] : bw[4] * 1.5) * (1 + 0.9 * nas * (i > 0 ? 1.4 : 0.6)) * (whisper ? 1.5 : 1), R = Math.exp(-PI * b / sr); D[i] = -R * R; B[i] = 2 * R * Math.cos(TAU * f / sr); A[i] = 1 - B[i] - D[i]; if (!gInit) GS[i] = G[i] * A[i]; dG[i] = (G[i] * A[i] - GS[i]) / CT; } gInit = 1;
    { const w = TAU * nf * size / sr, a = Math.sin(w) / (2 * nq), a0 = 1 + a; nb.b0 = a / a0; nb.a1 = -2 * Math.cos(w) / a0; nb.a2 = (1 - a) / a0; }
    const br = clamp((dyn - 0.12) * 1.1, 0, 1) * (o.bright ?? 1), nasG = 1 - 0.72 * nas, gv1 = av * vg * (1 + shim * 0.05) * (0.82 + 0.5 * nas), gh1 = ah * vg * 2.2, gn1 = an, dgV = (gv1 - gV) / CT, dgH = (gh1 - gH) / CT, dgN = (gn1 - gN) / CT, inc0 = incO || inc, dInc = (inc - inc0) / CT; let ic = inc0; incO = inc;
    const base = c * CT;
    for (let j = 0; j < CT; j++) {
      gV += dgV; gH += dgH; gN += dgN; ic += dInc; ph += ic / TSIZE; if (ph >= 1) ph -= 1;
      const x = ph * TSIZE, xi = x | 0, fr = x - xi, sS = tableS[xi] + (tableS[xi + 1] - tableS[xi]) * fr, sL = tableL[xi] + (tableL[xi + 1] - tableL[xi]) * fr;
      const w = r() * 2 - 1; lpn += (w - lpn) * 0.55; let s = (sS * (1 - br) * 2.9 + sL * br) * gV + lpn * gH * (ph < 0.55 ? 1 : 0.45);
      let q = 0; for (let i = 0; i < NF; i++) { const y = (GS[i] += dG[i]) * s + B[i] * y1[i] + D[i] * y2[i]; y2[i] = y1[i]; y1[i] = y; q += y; } s = q;
      lpo += (s - lpo) * (nas > 0.02 ? 1 - 0.8 * nas : 1); s = lpo;
      const nI = w * nb.b0, nO = nI - nb.a1 * n1 - nb.a2 * n2; const nn = nO; n2 = n1; n1 = nO; s += nn * gN * 0.42;
      dl[dp] = s; const far = dl[(dp - itd) & 63]; dp = (dp + 1) & 63; const k = base + j; if (pan > 0) { out.L[k] += far * gL; out.R[k] += s * gR; } else { out.L[k] += s * gL; out.R[k] += far * gR; }
    }
  }
}
const N0 = { S: 11, A: 10, T: 10, B: 11 }, RANGE = { S: [60, 84], A: [53, 76], T: [47, 70], B: [36, 62] };
let calib = null; // one gain for all, measured once, so that peak ~0.5 at vel 1
const VW = { ah: 'a', aa: 'a', a: 'a', oh: 'o', o: 'o', aw: 'o', oo: 'u', u: 'u', ooh: 'u', eh: 'e', e: 'e', ee: 'i', i: 'i', mm: 'm', m: 'm', hum: 'm' };
export function section(sr, sec, midi, dur, vel, o = {}) {
  if (o.syl == null && o.vowel) o = { ...o, syl: VW[o.vowel] || 'a' };
  if (o.stac) { o = { att: 0.018, rel: 0.07, scoop: 0.1, ...o }; dur = Math.min(dur, Math.max(0.13, dur * 0.7)); }
  const syl = parseSyl(o.syl), pre = syl.on.reduce((a, c) => a + C[c].d * 1.09, 0) * (o.cons ?? 1) + (syl.on.length ? 0.035 : 0.02), rel = o.rel ?? 0.16, n = o.n ?? N0[sec], len = Math.ceil((pre + dur + rel * 4 + 0.3) * sr / CT) * CT, out = { L: new Float32Array(len), R: new Float32Array(len), pre };
  const seed = (o.seed ?? 1) * 7919 + midi * 131 + sec.charCodeAt(0) * 17 + Math.round(dur * 100);
  for (let i = 0; i < n; i++) sing(out, sr, sec, midi, dur, vel, o, syl, pre, seed + i * 104729, (i * 7) % n, n);
  const g = (o.whisper ? 7 : 1) * 0.62 * LEVEL[sec] / Math.sqrt(n / 10); for (let i = 0; i < len; i++) { out.L[i] *= g; out.R[i] *= g; }
  polish(out, sr, sec); return out;
}
const LEVEL = { S: 0.082, A: 0.05, T: 0.045, B: 0.05 }, AIR = { S: 5, A: 10, T: 15, B: 17 };
function polish(out, sr, sec) { const hs = biquad('hs', 3900, 0.7, AIR[sec], sr); for (const ch of [out.L, out.R]) { { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < ch.length; i++) { const v = ch[i], y = hs.b0 * v + hs.b1 * x1 + hs.b2 * x2 - hs.a1 * y1 - hs.a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; ch[i] = y; } } const h = biquad('hp', 70, 0.7, 0, sr); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < ch.length; i++) { const v = ch[i], y = h.b0 * v + h.b1 * x1 + h.b2 * x2 - h.a1 * y1 - h.a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; ch[i] = y; } const f = Math.floor(sr * 0.012); for (let i = 0; i < f; i++) ch[ch.length - 1 - i] *= i / f; } }
function sum(parts) { const pre = Math.max(...parts.map(p => p.b.pre)); let len = 0; const sr = parts[0].sr; for (const p of parts) len = Math.max(len, p.b.L.length + Math.round((pre - p.b.pre) * sr)); const o = { L: new Float32Array(len), R: new Float32Array(len), pre }; for (const { b, g } of parts) { const at = Math.round((pre - b.pre) * sr); for (let i = 0; i < b.L.length; i++) { o.L[at + i] += b.L[i] * g; o.R[at + i] += b.R[i] * g; } } return o; }
const fit = (sec, m) => { while (m < RANGE[sec][0]) m += 12; while (m > RANGE[sec][1]) m -= 12; return m; };
export const choirS = (sr, m, d, v, o = {}) => section(sr, 'S', m, d, v, o);
export const choirA = (sr, m, d, v, o = {}) => section(sr, 'A', m, d, v, o);
export const choirT = (sr, m, d, v, o = {}) => section(sr, 'T', m, d, v, o);
export const choirB = (sr, m, d, v, o = {}) => section(sr, 'B', m, d, v, o);
// tutti by range: low notes = basses + tenors, high notes = altos + sopranos, always two sections
export const choirMen = (sr, m, d, v, o = {}) => sum([{ sr, b: section(sr, 'B', fit('B', m), d, v, { ...o, n: o.n ?? 9 }), g: 0.72 }, { sr, b: section(sr, 'T', fit('T', m), d, v, { ...o, n: o.n ?? 8, seed: (o.seed ?? 1) + 50 }), g: 0.6 }]);
export const choirWomen = (sr, m, d, v, o = {}) => sum([{ sr, b: section(sr, 'S', fit('S', m), d, v, { ...o, n: o.n ?? 8 }), g: 0.68 }, { sr, b: section(sr, 'A', fit('A', m), d, v, { ...o, n: o.n ?? 8, seed: (o.seed ?? 1) + 50 }), g: 0.66 }]);
export const choirAll = (sr, m, d, v, o = {}) => m < 55 ? choirMen(sr, m, d, v, o) : m > 66 ? choirWomen(sr, m, d, v, o) : sum([{ sr, b: section(sr, 'T', fit('T', m), d, v, { ...o, n: 8 }), g: 0.66 }, { sr, b: section(sr, 'A', fit('A', m), d, v, { ...o, n: 8, seed: (o.seed ?? 1) + 50 }), g: 0.66 }]);
// a crowd whispering one syllable, close to the ear
export const whisper = (sr, m, d, v, o = {}) => section(sr, m >= 60 ? 'A' : 'T', m, d, v, { n: 9, width: 1, breath: 1, att: 0.03, rel: 0.08, ...o, whisper: true, detune: 3 });
