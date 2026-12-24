// A singing-speaking machine for a four-metre-tall saint: glottis -> throat -> mouth, sample by sample.
// Pure JavaScript (no audio context), so it runs in a worker, in the game, or in node.
import { PH, parseText } from './phonemes.js';

// How he sounds. f0 = pitch of the voice (Hz); tract = formant scale (smaller = larger throat); rate > 1 = slower.
export const STYLES = {
  saint:   { f0: 76, range: 1.0, tract: 0.855, rate: 1.16, breath: 0.055, growl: 0.10, ta: 0.26, oq: 0.56, whisper: 0.13, under: 0.20, drive: 1.3, air: 5.5 },
  warm:    { f0: 82, range: 1.15, tract: 0.875, rate: 1.2, breath: 0.09, growl: 0.03, ta: 0.32, oq: 0.61, whisper: 0.05, under: 0.10, drive: 1.1, air: 5.5 },
  stern:   { f0: 82, range: 1.25, tract: 0.85, rate: 1.06, breath: 0.05, growl: 0.22, ta: 0.17, oq: 0.52, whisper: 0.10, under: 0.26, drive: 1.7, air: 5 },
  fire:    { f0: 69, range: 1.3, tract: 0.81, rate: 1.10, breath: 0.09, growl: 0.52, ta: 0.13, oq: 0.5, whisper: 0.22, under: 0.55, drive: 2.6, air: 6 },
  rage:    { f0: 98, range: 1.5, tract: 0.83, rate: 0.98, breath: 0.08, growl: 0.6, ta: 0.10, oq: 0.48, whisper: 0.12, under: 0.5, drive: 3.2, air: 4 },
  whisper: { f0: 74, range: 0.8, tract: 0.9, rate: 1.2, breath: 0.5, growl: 0, ta: 0.6, oq: 0.75, whisper: 0.7, under: 0, drive: 1.1, air: 4, voiced: 0.12 },
  frail:   { f0: 92, range: 0.75, tract: 0.9, rate: 1.24, breath: 0.2, growl: 0.03, ta: 0.5, oq: 0.68, whisper: 0, under: 0, drive: 1.0, air: 5, tremor: 1 },
  elf:     { creak: 0, f0: 310, range: 1.6, tract: 1.32, rate: 0.95, breath: 0.12, growl: 0.02, ta: 0.2, oq: 0.6, whisper: 0, under: 0, drive: 1.1, air: 2 },
  soul:    { creak: 0, f0: 150, range: 1.4, tract: 1.05, rate: 1.2, breath: 0.3, growl: 0.05, ta: 0.4, oq: 0.7, whisper: 0.4, under: 0, drive: 1.1, air: 0 },
};
const SIL = { t: 'sil', f: [500, 1350, 2500], b: [80, 90, 150] };
const isV = (p) => p && PH[p.p] && PH[p.p].t === 'v';
const VOICELESS = { P: 1, T: 1, K: 1, F: 1, TH: 1, S: 1, SH: 1, CH: 1, HH: 1 };

// ------------------------------------------------------------- text -> plan of mouth positions
// returns { segs, f0:[[t, factor]...], dur, words:[{word,t0,t1}] }
export function plan(text, style = STYLES.saint) {
  const words = Array.isArray(text) ? text : parseText(text);
  const flat = [];
  words.forEach((w, wi) => {
    const endPhrase = !!w.end;
    let lastV = -1; w.ph.forEach((p, i) => { if (isV(p)) lastV = i; });
    const nV = w.ph.filter(isV).length;
    w.ph.forEach((p, i) => flat.push({ ...p, wi, i, n: w.ph.length, w, first: i === 0, last: i === w.ph.length - 1, finalV: i === lastV, afterV: i >= lastV, endPhrase, nV }));
    if (w.pause) flat.push({ p: 'SIL', pause: w.pause, wi });
  });
  const segs = [], f0 = [], marks = [];
  let t = 0.03; segs.push({ ...SIL, d: 0.03, av: 0, ah: 0, af: 0 });
  const push = (s) => { s.t0 = t; t += s.d; segs.push(s); };
  const nextV = (i) => { for (let j = i + 1; j < flat.length && j < i + 5; j++) { if (flat[j].p === 'SIL') break; if (PH[flat[j].p].t === 'v') return PH[flat[j].p]; } return null; };
  for (let i = 0; i < flat.length; i++) {
    const p = flat[i], nx = flat[i + 1], pv = flat[i - 1];
    if (p.p === 'SIL') {
      const d = p.pause * (0.7 + 0.3 * style.rate), more = i < flat.length - 1;
      if (more && d > 0.34) { // he breathes in between two sentences, and you hear how large he is
        push({ ...SIL, d: 0.10, av: 0, ah: 0, af: 0, sil: 1 }); push({ t: 'h', d: d - 0.17, f: [470, 1180, 2350], e: [640, 1560, 2600], b: [190, 220, 320], av: 0, ah: 0.03, ah2: 0.15 + 0.1 * Math.min(1, d), af: 0, k: 1, air: 1 }); push({ ...SIL, d: 0.07, av: 0, ah: 0, af: 0, sil: 1 });
      } else push({ ...SIL, d, av: 0, ah: 0, af: 0, sil: 1 });
      continue;
    }
    const q = PH[p.p], w = p.w; let k = 1;
    const stressed = p.s && !w.light;
    // timing: long at the end of a phrase, short inside long words, longer before voiced sounds
    if (p.endPhrase && p.afterV) k *= q.t === 'v' ? (w.end === '...' ? 1.75 : 1.4) : 1.22;
    if (q.t === 'v') {
      if (!p.endPhrase || !p.finalV) k *= 0.84;
      if (p.nV > 1) k *= 0.88;
      if (!stressed) k *= w.light ? 0.72 : 0.74;
      if (w.emph && p.s) k *= 1.45;
      if (nx && nx.p !== 'SIL' && !isV(nx)) { const c = nx.p; k *= VOICELESS[c] ? 0.8 : PH[c].t === 'f' ? 1.2 : PH[c].t === 's' ? 1.1 : 1; }
    } else {
      if (!p.first) k *= 0.88;
      if ((nx && nx.wi === p.wi && !isV(nx) && nx.p !== 'SIL') || (pv && pv.wi === p.wi && !isV(pv) && pv.p !== 'SIL')) k *= 0.78;
      if (w.emph) k *= 1.15;
    }
    const d = Math.max(q.m * 0.92, q.m + (q.d - q.m) * k) * (q.t === 'v' ? style.rate : 0.5 + 0.5 * style.rate) / 1000;
    const loud = q.t === 'v' ? (w.emph && p.s ? 1.25 : stressed ? 1.06 : w.light ? 0.78 : 0.84) : (w.emph ? 1.1 : 0.94);
    if (p.first) marks.push({ word: w.word, t0: t, t1: 0 });
    const T0 = t;
    if (q.t === 'v') {
      push({ t: 'v', d, f: q.f, e: q.e, b: q.b, av: q.a * loud, av2: q.a * loud * (p.endPhrase && p.finalV ? (w.end === '!' ? 0.75 : 0.5) : 0.94), ah: 0, ah2: p.endPhrase && p.finalV ? 0.07 : 0, af: 0, nas: (nx && nx.p !== 'SIL' && PH[nx.p].t === 'n') || (pv && pv.p !== 'SIL' && PH[pv.p].t === 'n') ? 0.35 : 0, k: 0.5 });
      p.t0 = T0; p.t1 = t;
    } else if (q.t === 'g') push({ t: 'g', d, f: q.f, e: q.f, b: q.b, av: q.a * loud, ah: 0, af: 0, k: 0.3 });
    else if (q.t === 'n') push({ t: 'n', d, f: q.f, e: q.f, b: q.b, av: q.a * loud, ah: 0, af: 0, z: q.z, nas: 1, k: 0.25 });
    else if (q.t === 'h') { const v = nextV(i) || PH.AX; push({ t: 'h', d, f: v.f, e: v.f, b: v.b.map((x) => x * 1.6), av: pv && isV(pv) ? 0.15 : 0, ah: 0.62 * loud, af: 0, k: 1 }); }
    else if (q.t === 'f') push({ t: 'f', d, f: q.f, e: q.f, b: q.b, av: (q.v || 0) * loud, ah: 0, af: q.af * loud, n: q.n, by: q.by, k: 0.35 });
    else {
      // stops: silence (or a hum) with the mouth shut, then the burst, then breath into the vowel
      const v = nextV(i); const fr = q.f.slice(); let n = q.n;
      if (q.pl === 'k') { const back = v ? Math.min(2250, Math.max(1050, v.f[1] * 1.12 + 120)) : 1500; fr[1] = back; fr[2] = Math.min(2550, back + 620); n = [[back, 300, 1], [3500, 900, 0.3], [6000, 2500, 0.1]]; }
      const nxVoiced = nx && nx.p !== 'SIL' && ['v', 'g', 'n'].includes(PH[nx.p].t);
      const release = !nx || nx.p === 'SIL' || nxVoiced || (nx && nx.wi !== p.wi) || PH[nx.p].t === 'f';
      const afterS = pv && pv.p === 'S' && pv.wi === p.wi;
      push({ t: 'c', d: d * (q.t === 'a' ? 0.75 : q.v ? 0.72 : 0.78), f: fr, e: fr, b: q.b, av: q.v ? 0.10 : 0, ah: 0, af: 0, bar: q.v ? 1 : 0, k: 0.45, shut: 1 });
      if (q.t === 'a') { push({ t: 'f', d: q.fr / 1000 * (0.6 + 0.4 * style.rate), f: q.f, e: q.f, b: q.b, av: (q.v ? 0.3 : 0), ah: 0, af: q.af * loud, n: q.n, by: q.by, k: 0.4, hit: 1 }); } else if (release) {
        push({ t: 'b', d: q.pl === 'k' ? 0.019 : q.pl === 'p' ? 0.009 : 0.013, f: fr, e: fr, b: q.b, av: q.v ? 0.12 : 0, ah: 0.05, af: q.af * loud * 1.15, n, by: q.by, k: 0.4, hit: 1 });
        if (!q.v) { const vot = (nxVoiced ? q.vot * (afterS ? 0.22 : p.first || p.s || (nx && nx.s) ? 1 : 0.55) : q.vot * 0.5) / 1000; const tf = v && nxVoiced ? v : q; push({ t: 'h', d: vot, f: [Math.max(420, tf.f[0]), (fr[1] + tf.f[1]) / 2, (fr[2] + tf.f[2]) / 2], e: tf.f, b: q.b, av: 0, ah: 0.42 * loud, af: 0.1 * q.af, n, by: q.by, k: 0.6 }); }
      }
    }
    if (p.last) marks[marks.length - 1].t1 = t;
  }
  // melody: a slow downhill line per phrase, a hill on every stressed word, a drop (or question rise) at the end
  let ps = 0;
  const flatV = flat.filter((x) => isV(x));
  for (let i = 0; i < flat.length; i++) {
    if (!(flat[i].p === 'SIL' || i === flat.length - 1)) continue;
    const endI = flat[i].p === 'SIL' ? i - 1 : i; if (endI < ps) { ps = i + 1; continue; }
    const vs = flatV.filter((v) => flat.indexOf(v) >= ps && flat.indexOf(v) <= endI);
    if (vs.length) {
      const a = vs[0].t0, z = vs[vs.length - 1].t1, end = flat[endI].w.end, R = style.range;
      const base = (tt) => 1.06 - 0.17 * Math.min(1, Math.max(0, (tt - a) / Math.max(0.6, z - a)));
      const acc = vs.filter((v) => v.s && !v.w.light); const lastA = acc[acc.length - 1];
      f0.push([a - 0.05, base(a)]);
      acc.forEach((v, j) => {
        const m = v.t0 + (v.t1 - v.t0) * 0.38, h = (v.w.emph ? 0.36 : j === 0 ? 0.19 : 0.12) * R;
        f0.push([v.t0 - 0.03, base(v.t0) + h * 0.15], [m, base(m) + h]);
        if (v !== lastA) f0.push([v.t1 + 0.04, base(v.t1) + 0.01]);
      });
      if (end === '?') { f0.push([z - 0.12, 0.92], [z, 0.95 + 0.38 * R]); } else if (end === ',' || end === '-' || end === ':' || end === ';') { f0.push([z - 0.05, 0.92], [z, 0.98]); } else f0.push([z - 0.03, end === '!' ? 0.8 : 0.76], [z + 0.05, 0.7]);
    }
    ps = i + 1;
  }
  f0.sort((x, y) => x[0] - y[0]); if (!f0.length) f0.push([0, 0.9]);          // "Shh." has no melody
  push({ ...SIL, d: 0.09, av: 0, ah: 0, af: 0, sil: 1 });
  return { segs, f0, dur: t, words: marks };
}

// Sing it: every vowel starts on its beat (times, seconds) at its pitch (semitones above the voice), and is held until the next.
export function sing(text, style, times, semis, { last = 0.9, vibrato = 0.017, scoop = 0.05 } = {}) {
  const pl = plan(text, { ...style, rate: 1 }), segs = pl.segs.filter((s, i) => !(s.sil && i < pl.segs.length - 1)), V = []; segs.forEach((s, i) => { if (s.t === 'v') V.push(i); });
  const n = Math.min(V.length, times.length); let lead = 0; for (let i = 0; i < V[0]; i++) lead += segs[i].d;
  for (let k = 0; k < n; k++) { let between = 0; const to = k + 1 < V.length ? V[k + 1] : segs.length - 1; for (let i = V[k] + 1; i < to; i++) between += segs[i].d; segs[V[k]].d = Math.max(0.07, (k + 1 < n ? times[k + 1] - times[k] : last) - (k + 1 < n ? between : 0)); segs[V[k]].av *= 1.05; }
  let t = Math.max(0, times[0] - lead); if (t > 0) segs.unshift({ ...SIL, d: t, av: 0, ah: 0, af: 0, sil: 1 }); t = 0; for (const s of segs) { s.t0 = t; t += s.d; }
  const f0 = [], P = (k) => Math.pow(2, semis[k] / 12); f0.push([0, P(0) * 0.96]);
  for (let k = 0; k < n; k++) { const a = times[k], b = k + 1 < n ? times[k + 1] - 0.045 : a + last; f0.push([a - 0.02, P(k) * (k ? 0.985 : 0.95)], [a + scoop, P(k)]); for (let x = a + scoop + 0.05; x < b; x += 0.04) f0.push([x, P(k) * (1 + vibrato * Math.min(1, (x - a) / 0.35) * Math.sin(2 * Math.PI * 5.1 * (x - a)))]); }
  f0.push([times[n - 1] + last + 0.1, P(n - 1) * 0.93]);
  return { segs, f0, dur: t, words: [] };
}

// What his lips do at a moment of the plan: { open 0..1, round 0..1 }. p and b close them, "oh" makes a ring.
export function lips(pl, t, out = {}) {
  const S = pl.segs; let i = out.i || 0; if (i >= S.length || (S[i].t0 ?? 0) > t) i = 0; while (i < S.length - 1 && t >= S[i + 1].t0) i++; out.i = i;
  const s = S[i], u = Math.min(1, Math.max(0, (t - (s.t0 || 0)) / s.d)), f1 = s.f[0] + ((s.e || s.f)[0] - s.f[0]) * u, f2 = s.f[1] + ((s.e || s.f)[1] - s.f[1]) * u;
  if (s.air) { out.open = 0.18; out.round = 0; return out; }
  const shut = s.sil || (s.shut && s.f[1] < 1000) || (s.t === 'n' && s.z < 1200);
  out.open = shut ? 0 : s.t === 'v' || s.t === 'h' ? Math.min(1, Math.max(0.12, (f1 - 240) / 430)) * (s.t === 'h' ? 0.8 : 1) : s.t === 'g' ? 0.22 : 0.12;
  out.round = shut ? 0.1 : (s.t === 'v' || s.t === 'g' || s.t === 'h') && f2 < 1150 ? Math.min(1, (1200 - f2) / 420) : 0; return out;
}

// Free sounds (laughs, grunts, roars): a list of mouth shapes with their own pitch and force.
// item: { m:'OW'|[f1,f2,f3], to:'AH', d:sec, f0:[from,to] (factor) , av:[a,b], ah:[a,b], g:[a,b] growl, af, n }
export function gesture(items) {
  const segs = [{ ...SIL, d: 0.012, av: 0, ah: 0, af: 0, t0: 0 }], f0 = []; let t = 0.012;
  for (const it of items) {
    const m = Array.isArray(it.m) ? { f: it.m, b: [90, 90, 160] } : PH[it.m] || SIL, m2 = it.to ? PH[it.to] : null;
    const av = it.av == null ? [0, 0] : [].concat(it.av), ah = it.ah == null ? [0, 0] : [].concat(it.ah), g = it.g == null ? null : [].concat(it.g);
    segs.push({ t: 'x', d: it.d, t0: t, f: m.f || SIL.f, e: m2 ? m2.f : m.e || m.f || SIL.f, b: m.b || SIL.b, av: av[0], av2: av[1] ?? av[0], ah: ah[0], ah2: ah[1] ?? ah[0], g, af: it.af || 0, n: it.n || m.n, by: it.by || m.by || 0, k: it.k ?? 0.5, nas: it.nas || (m.t === 'n' ? 1 : 0), z: m.z, sm: it.sm });
    if (it.f0) { const f = it.f0, n = f.length; f.forEach((v, j) => f0.push([t + (n > 1 ? (it.d * j) / (n - 1) : 0) * 0.999, v])); }
    t += it.d;
  }
  segs.push({ ...SIL, d: 0.1, t0: t, av: 0, ah: 0, af: 0, sil: 1 });
  return { segs, f0: f0.length ? f0 : [[0, 1]], dur: t + 0.1, words: [] };
}

// ------------------------------------------------------------- plan -> sound
function lerpTrack(tr, t, st) {
  while (st.i < tr.length - 1 && tr[st.i + 1][0] <= t) st.i++;
  const a = tr[st.i], b = tr[st.i + 1];
  if (t <= a[0] || !b) return a[1];
  const u = (t - a[0]) / Math.max(1e-6, b[0] - a[0]); return a[1] + (b[1] - a[1]) * (u * u * (3 - 2 * u));
}
export function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

export function renderThroat(pl, style, sr = 24000, seed = 1, opt = {}) {
  const { segs, f0: f0t, dur } = pl; const N = Math.ceil(dur * sr), out = new Float32Array(N), rnd = rng(seed + 11);
  const HOP = Math.max(16, Math.round(sr * 0.002)), PI = Math.PI, dt = 1 / sr;
  const tr = style.tract * (opt.tract || 1), nyq = sr * 0.46, voiced = opt.voiced ?? style.voiced ?? 1, whisper = opt.whisper || 0;
  const F = new Float64Array(7), B = new Float64Array(7);
  const A_ = new Float64Array(7), B_ = new Float64Array(7), C_ = new Float64Array(7), y1 = new Float64Array(7), y2 = new Float64Array(7);
  const nb = [0, 1, 2].map(() => ({ b0: 0, a1: 0, a2: 0, x1: 0, x2: 0, y1: 0, y2: 0, g: 0 }));
  let za = 1, zb = 0, zc = 0, zx1 = 0, zx2 = 0, zw = 0, zwT = 0;
  let av = 0, ah = 0, af = 0, by = 0, grow = style.growl, ph = 0, cyc = 0, per = sr / 80, amp = 1, oq = style.oq, ta = 1, gv = 0, lpn = 0, dcx = 0, dcy = 0, wn1 = 0, barLP = 0, bar = 0;
  let si = 0, st = { i: 0 }, f0 = style.f0, curN = null;
  const oct = opt.pitch || 1, flutter = style.tremor ? 0.022 : 0.006, tremA = style.tremor ? 0.22 : 0;
  for (let n0 = 0; n0 < N; n0 += HOP) {
    const t = n0 * dt; while (si < segs.length - 1 && t >= (segs[si + 1].t0 ?? 0)) si++;
    const s = segs[si], pv = segs[si - 1], nx = segs[si + 1], t0 = s.t0 || 0, u = Math.min(1, Math.max(0, (t - t0) / s.d));
    // where the mouth is: glide between this sound and its neighbours
    const tin = Math.min(s.d * 0.5, s.t === 'v' || s.t === 'x' ? 0.062 : 0.03), tout = Math.min(s.d * 0.5, s.t === 'v' || s.t === 'x' ? 0.056 : 0.028);
    for (let j = 0; j < 3; j++) {
      const dg = s.t === 'v' ? Math.min(1, Math.max(0, (u - 0.22) / 0.62)) : u;
      let v = s.f[j] + ((s.e || s.f)[j] - s.f[j]) * dg, b = s.b[j];
      if (pv && !pv.sil && t - t0 < tin) { const pe = (pv.e || pv.f)[j]; const kk = pv.k ?? 0.5, ks = s.k ?? 0.5; const m = ks + (1 - kk) > 0 ? (1 - kk) / (ks + (1 - kk)) : 0.5; const Fb = pe * m + s.f[j] * (1 - m); const x = (t - t0) / tin; v = Fb + (v - Fb) * (x * (2 - x)); }
      if (nx && !nx.sil && t0 + s.d - t < tout) { const kk = nx.k ?? 0.5, ks = s.k ?? 0.5; const m = (1 - kk) / (ks + (1 - kk)); const se = (s.e || s.f)[j]; const Fb = nx.f[j] * m + se * (1 - m); const x = (t0 + s.d - t) / tout; v = Fb + (v - Fb) * (x * (2 - x)); }
      F[j] += ((v * tr) - F[j]) * (n0 ? 0.5 : 1); B[j] = b * (0.9 + 0.1 * tr) * (1 + 1.2 * whisper);
    }
    F[3] = 3350 * tr; B[3] = 260; F[4] = 3900 * tr; B[4] = 340; F[5] = 5000 * tr; B[5] = 600; F[6] = 6400 * tr; B[6] = 900;
    for (let j = 0; j < 7; j++) { const f = Math.min(nyq, Math.max(60, F[j])), r = Math.exp(-PI * B[j] * dt); C_[j] = -r * r; B_[j] = 2 * r * Math.cos(2 * PI * f * dt); A_[j] = 1 - B_[j] - C_[j]; }
    zwT = s.nas || 0; if (s.z || zwT > 0) { const fz = Math.min(nyq, (s.z || 900) * tr), r = Math.exp(-PI * 180 * dt), c = -r * r, b = 2 * r * Math.cos(2 * PI * fz * dt), a = 1 - b - c; za = 1 / a; zb = -b / a; zc = -c / a; }
    if (s.n && (s.af > 0) && s.n !== curN) { curN = s.n; for (let j = 0; j < 3; j++) { const [f, bw, g] = s.n[j], o = nb[j]; const fs = f < 2400 ? f * tr : f * (0.45 + 0.55 * tr); const w0 = 2 * PI * Math.min(nyq, fs) * dt, al = Math.sin(w0) * Math.sinh(Math.min(1.6, bw / fs / 1.4)); const a0 = 1 + al; o.b0 = al / a0; o.a1 = -2 * Math.cos(w0) / a0; o.a2 = (1 - al) / a0; o.g = g * Math.sqrt(Math.max(0.25, 900 / bw)) * 2.1; } }
    // how hard he pushes (and the creak in an old throat when the pitch sinks)
    const fac = lerpTrack(f0t, t, st);
    const ramp = (a, b) => (b === undefined ? a : a + (b - a) * u);
    const tav = ramp(s.av || 0, s.av2) * voiced * (s.t === 'v' ? 0.9 + 0.16 * Math.sin(Math.PI * Math.min(1, u * 1.25)) : 1), tah = ramp(s.ah || 0, s.ah2) + whisper * ramp(s.av || 0, s.av2) * 0.75, taf = s.af || 0, tby = s.by || 0;
    const tg = s.g ? ramp(s.g[0], s.g[1] ?? s.g[0]) : Math.min(1, style.growl + Math.max(0, 0.84 - fac) * (style.creak ?? 2.4));
    const cAv = 1 - Math.exp(-HOP * dt / (s.sm || (tav > av ? 0.011 : s.shut ? 0.007 : 0.014))), cAh = 1 - Math.exp(-HOP * dt / (tah > ah ? 0.012 : 0.02)), cAf = 1 - Math.exp(-HOP * dt / (s.hit ? 0.0012 : taf > af ? 0.018 : 0.012));
    const av1 = av + (tav - av) * cAv, ah1 = ah + (tah - ah) * cAh, af1 = af + (taf - af) * cAf; by += (tby - by) * 0.5; grow += (tg - grow) * 0.2; bar += ((s.bar || 0) - bar) * 0.35;
    const trem = 1 - tremA * (0.5 + 0.5 * Math.sin(2 * PI * 5.6 * t + 0.7 * Math.sin(2 * PI * 0.9 * t)));
    f0 = style.f0 * oct * fac * (1 + flutter * (Math.sin(2 * PI * 12.7 * t) + Math.sin(2 * PI * 7.1 * t) + Math.sin(2 * PI * 4.7 * t)) / 1.7);
    const n1 = Math.min(N, n0 + HOP), dAv = (av1 - av) / HOP, dAh = (ah1 - ah) / HOP, dAf = (af1 - af) / HOP;
    for (let n = n0; n < n1; n++) {
      av += dAv; ah += dAh; af += dAf;
      ph += 1 / per;
      if (ph >= 1) {
        ph -= 1; cyc++;
        const odd = cyc & 1 ? 1 : -1, r = rnd() - 0.5, r2 = rnd() - 0.5, r3 = rnd();
        per = sr / Math.max(20, f0) * (1 + 0.016 * r + grow * (0.05 * odd + 0.09 * r2)); // jitter; growl = every other pulse limps
        amp = (1 + 0.10 * r2) * (1 - grow * (odd > 0 ? 0.62 : 0.0) - grow * 0.28 * r3) * (1 + 0.45 * grow);
        oq = Math.min(0.85, Math.max(0.3, style.oq * (1 + 0.08 * r) - 0.07 * Math.min(1.4, av)));
        ta = 1 / Math.max(1.2, (style.ta / 1000) * sr * (1.6 - 0.6 * Math.min(1.3, av)));
      }
      let g, open;
      if (ph < oq) { const x = ph / oq; g = 2 * x - 3 * x * x; open = x * x * (1 - x) * 6.75; } else { g = -Math.exp(-(ph - oq) * per * ta); open = 0; }
      const w = rnd() * 2 - 1, w2 = rnd() * 2 - 1; lpn += 0.55 * (w - lpn);
      const asp = lpn * ((0.3 + 0.9 * open) * av * (style.breath * 2.6 + grow * 0.35) + ah * (av > 0.1 ? 0.45 + 0.8 * open : 1) * 0.62);
      let x = g * av * amp * trem + asp * 0.62;
      zw += (zwT - zw) * 0.004; if (zw > 0.002) { const z = za * x + zb * zx1 + zc * zx2; zx2 = zx1; zx1 = x; x = x + (z * 0.5 - x) * zw * 0.85; } else { zx2 = zx1; zx1 = x; }
      for (let j = 0; j < 7; j++) { const y = A_[j] * x + B_[j] * y1[j] + C_[j] * y2[j]; y2[j] = y1[j]; y1[j] = y; x = y; }
      if (bar > 0.01) { barLP += 0.09 * (x - barLP); x = x + (barLP * 2.2 - x) * bar; }
      // hiss, bursts
      let fr = 0; if (af > 1e-4 || by > 1e-4) { const wn = w2 * (av > 0.08 ? 0.45 + 0.9 * open : 1); for (let j = 0; j < 3; j++) { const o = nb[j], y = o.b0 * (wn - o.x2) - o.a1 * o.y1 - o.a2 * o.y2; o.x2 = o.x1; o.x1 = wn; o.y2 = o.y1; o.y1 = y; fr += y * o.g; } fr = (fr + (wn - wn1) * by * 0.55) * af * 0.105; wn1 = wn; }
      const y = x * 1.0 + fr; dcy = y - dcx + 0.997 * dcy; dcx = y; out[n] = dcy;
    }
    av = av1; ah = ah1; af = af1;
  }
  return out;
}

// ------------------------------------------------------------- polish: body, clarity, grit, width
function shelf(x, sr, f, db, high) {
  const A = Math.pow(10, db / 40), w = 2 * Math.PI * f / sr, c = Math.cos(w), al = Math.sin(w) / 2 * Math.SQRT2, q = 2 * Math.sqrt(A) * al, s = high ? 1 : -1;
  const b0 = A * ((A + 1) + s * (A - 1) * c + q), b1 = -s * 2 * A * ((A - 1) + s * (A + 1) * c), b2 = A * ((A + 1) + s * (A - 1) * c - q), a0 = (A + 1) - s * (A - 1) * c + q, a1 = s * 2 * ((A - 1) - s * (A + 1) * c), a2 = (A + 1) - s * (A - 1) * c - q;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = (b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; x[i] = v; } return x;
}
export function bell(x, sr, f, db, Q = 0.9) {
  const A = Math.pow(10, db / 40), w = 2 * Math.PI * f / sr, al = Math.sin(w) / 2 / Q, c = Math.cos(w), a0 = 1 + al / A, b0 = (1 + al * A) / a0, b1 = -2 * c / a0, b2 = (1 - al * A) / a0, a2 = (1 - al / A) / a0;
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - b1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; x[i] = v; } return x;
}
export function loudest(x, sr, win = 0.05) { const w = Math.max(1, Math.round(win * sr)); let s = 0, m = 0; for (let i = 0; i < x.length; i++) { s += x[i] * x[i]; if (i >= w) s -= x[i - w] * x[i - w]; if (s > m) m = s; } return Math.sqrt(m / w); }
const scale = (x, g) => { for (let i = 0; i < x.length; i++) x[i] *= g; return x; };

// the finished voice: { L, R, sr, dur, words }
export function speak(pl, style = STYLES.saint, { sr = 24000, seed = 1, peak = 0.82, stereo = true, tail = 0.12 } = {}) {
  const main = renderThroat(pl, style, sr, seed); const N = main.length, T = Math.round(tail * sr);
  scale(main, 0.22 / Math.max(1e-6, loudest(main, sr)));
  if (style.under > 0) { // a second, larger throat an octave below him
    const u = renderThroat(pl, { ...style, growl: Math.min(1, style.growl + 0.25), ta: style.ta * 1.4 }, sr, seed + 5, { pitch: 0.5, tract: 0.9 }); scale(u, 0.22 * style.under / Math.max(1e-6, loudest(u, sr))); for (let i = 0; i < N; i++) main[i] += u[i];
  }
  shelf(main, sr, 950, 5, true); shelf(main, sr, 1900, style.air, true); bell(main, sr, 2700, 3, 0.8); bell(main, sr, 135, 2, 0.8);
  const d = style.drive, nd = 1 / Math.tanh(d * 0.9); scale(main, 0.42 / Math.max(1e-6, loudest(main, sr)));
  for (let i = 0; i < N; i++) { const v = main[i] * d * 1.25; main[i] = Math.tanh(v + 0.06 * v * v) * nd; }
  shelf(main, sr, 7500, -5, true);
  const L = new Float32Array(N + T), R = stereo ? new Float32Array(N + T) : L; L.set(main); if (stereo) R.set(main);
  if (style.whisper > 0) { // everyone who ever stood on the list, whispering along
    for (const [side, delay, sd, tr] of [[0, 0.034, 21, 1.12], [1, 0.058, 37, 1.2]]) {
      const w = renderThroat(pl, style, sr, seed + sd, { voiced: 0, whisper: 1, tract: tr }); scale(w, 0.42 * style.whisper / Math.max(1e-6, loudest(w, sr))); shelf(w, sr, 1500, 5, true);
      const dl = Math.round(delay * sr), a = side ? R : L, b = side ? L : R; for (let i = 0; i < N && i + dl < a.length; i++) { a[i + dl] += w[i]; if (stereo) b[i + dl] += w[i] * 0.25; }
    }
  }
  let m = 0, dcl = 0; for (let i = 0; i < L.length; i++) { m = Math.max(m, Math.abs(L[i]), Math.abs(R[i])); dcl += L[i]; } const g = peak / Math.max(1e-6, m), dc = dcl / L.length;
  for (const c of stereo ? [L, R] : [L]) for (let i = 0; i < c.length; i++) { c[i] = (c[i] - dc) * g; const e = Math.min(1, i / (0.004 * sr), (c.length - 1 - i) / (0.03 * sr)); c[i] *= e; }
  return { L, R, sr, dur: L.length / sr, words: pl.words };
}
export function say(text, styleName = 'saint', opt) { const st = STYLES[styleName] || STYLES.saint; return speak(plan(text, st), st, opt); }
