// S72: small, fragile instruments: music box, harp, solo treble voice, glass, the winding key, reversed swells.
// Every function: fn(sr, midi, durSec, vel 0..1, opts) -> Float32Array | {L,R}. Sample 0 = onset, release tail included, dry.
const TAU = Math.PI * 2;
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
function rng(seed) {
  let s = (Math.imul((seed | 0) + 101, 2654435761) >>> 0) || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const db = (x) => 10 ** (x / 20);

// adds one decaying partial (complex rotation, no sin() per sample)
function ring(out, sr, f, amp, t60, { attack = 0.0005, start = 0, phase = 0 } = {}) {
  if (f <= 0 || f > sr * 0.45 || !amp) return;
  const w = (TAU * f) / sr, c = Math.cos(w), s = Math.sin(w), k = Math.exp(-6.9078 / (t60 * sr));
  let x = Math.cos(phase) * amp, y = Math.sin(phase) * amp;
  const i0 = Math.round(start * sr), n = Math.min(out.length, i0 + Math.ceil(t60 * 1.25 * sr)), na = Math.max(1, attack * sr);
  for (let i = i0; i < n; i++) {
    const j = i - i0, a = j < na ? j / na : 1;
    out[i] += y * a;
    const nx = (x * c - y * s) * k; y = (x * s + y * c) * k; x = nx;
  }
}
function fadeEnd(b, sr, sec = 0.02) {
  const n = Math.min(b.length, Math.round(sec * sr));
  for (let i = 0; i < n; i++) b[b.length - 1 - i] *= i / n;
  return b;
}

// ---------------------------------------------------------------- music box
// A steel comb tine: strong fundamental, inharmonic upper modes that die at once, the wooden case answering the pluck.
export function musicBox(sr, midi, dur, vel = 0.7, o = {}) {
  const r = rng(midi * 131 + Math.round(vel * 997) + (o.seed | 0) * 7919);
  const f = hz(midi + (o.cents || 0) / 100 + (r() - 0.5) * 0.05);
  const len = Math.min(6, o.len || 4.6), n = Math.ceil(len * sr);
  const L = new Float32Array(n), R = new Float32Array(n);
  const T = clamp(2.9 * (523 / f) ** 0.6, 0.7, 4.4) * (o.ring || 1);
  const g = 0.42 * (0.35 + 0.65 * vel);
  const P = [
    [1, 1, 1], [1.0013, 0.3, 0.86], [2.003, 0.13 + 0.06 * vel, 0.42], [3.011, 0.05, 0.3],
    [5.41, 0.10 + 0.16 * vel, 0.13], [5.46, 0.07, 0.1], [8.93, 0.07 * vel, 0.06], [13.1, 0.05 * vel, 0.035],
  ];
  for (const [ratio, a, tf] of P) {
    const p = (r() - 0.5) * 0.5, t = T * tf;
    ring(L, sr, f * ratio, g * a * (1 - p), t);
    ring(R, sr, f * ratio * (1 + (r() - 0.5) * 0.0004), g * a * (1 + p), t);
  }
  // pluck click through the wooden case
  const k = (o.mech ?? 0.6) * g * 0.22;
  for (const [bf, ba, bt] of [[236, 0.8, 0.09], [417, 1, 0.07], [731, 0.7, 0.05], [1290, 0.5, 0.035], [2710, 0.45, 0.02], [4630, 0.4, 0.012]]) {
    const v = 1 + (r() - 0.5) * 0.12;
    ring(L, sr, bf * v, k * ba, bt, { phase: r() * TAU }); ring(R, sr, bf * v * 1.01, k * ba, bt, { phase: r() * TAU });
  }
  // the damper touching the tine just before the pluck: a tiny scrape
  const ns = Math.round(0.006 * sr);
  for (let i = 0; i < ns; i++) { const e = Math.sin((Math.PI * i) / ns) * k * 0.35; L[i] += (r() * 2 - 1) * e; R[i] += (r() * 2 - 1) * e; }
  return { L: fadeEnd(L, sr, 0.05), R: fadeEnd(R, sr, 0.05) };
}

// ---------------------------------------------------------------- harp (plucked string: tuned delay loop, two polarisations, soundboard)
export function harp(sr, midi, dur, vel = 0.7, o = {}) {
  const r = rng(midi * 17 + Math.round(vel * 501) + (o.seed | 0) * 131);
  const f = hz(midi), ringT = clamp(5.2 * (147 / f) ** 0.55, 0.8, 6.5) * (o.ring || 1);
  const len = Math.min(o.len || ringT * 1.05, Math.max(dur + 1.6, 1.8), 7), n = Math.ceil(len * sr);
  const out = [new Float32Array(n), new Float32Array(n)];
  const bright = clamp(0.35 + 0.5 * vel + (o.bright || 0), 0.1, 0.98);
  for (let ch = 0; ch < 2; ch++) {
    for (let pol = 0; pol < 2; pol++) {
      const ff = f * 2 ** (((pol ? 1.3 : -0.4) + (r() - 0.5)) / 1200), per = sr / ff;
      const damp = clamp(0.32 - 0.16 * bright + 0.0001 * f, 0.08, 0.45);            // loop low-pass
      const D = per - damp - 0.5, N = Math.max(2, Math.floor(D)), fr = clamp(D - N, 0.02, 0.98), ap = (1 - fr) / (1 + fr);
      const T = pol ? ringT * 0.45 : ringT, loop = 10 ** ((-3 * per) / (T * sr));
      const ex = new Float32Array(N);
      let lp = 0; const a = 0.12 + 0.75 * bright;
      for (let i = 0; i < N; i++) { lp += a * ((r() * 2 - 1) - lp); ex[i] = lp; }
      const pp = Math.max(1, Math.round(N * (o.pos || 0.37))), line = new Float32Array(N);
      let mean = 0; for (let i = 0; i < N; i++) { line[i] = ex[i] - 0.85 * ex[(i + N - pp) % N]; mean += line[i]; }
      mean /= N; let e = 0; for (let i = 0; i < N; i++) { line[i] -= mean; e += line[i] * line[i]; }
      const norm = (pol ? 0.35 : 0.65) * 0.34 / Math.sqrt(e / N + 1e-9);
      let p = 0, x1 = 0, apx = 0, apy = 0; const buf = out[ch];
      for (let i = 0; i < n; i++) {
        const x = line[p];
        const y = (1 - damp) * x + damp * x1; x1 = x;
        const z = ap * y + apx - ap * apy; apx = y; apy = z;
        line[p] = z * loop; if (++p >= N) p = 0;
        buf[i] += x * norm * (0.35 + 0.65 * vel);
      }
    }
    // soundboard: a short low knock
    ring(out[ch], sr, 104 * (1 + ch * 0.02), 0.05 * vel, 0.16); ring(out[ch], sr, 213, 0.035 * vel, 0.11); ring(out[ch], sr, 388, 0.02 * vel, 0.08);
    const b = out[ch], na = Math.round(0.0012 * sr); for (let i = 0; i < na; i++) b[i] *= i / na;
    fadeEnd(b, sr, 0.25);
  }
  return { L: out[0], R: out[1] };
}

// ---------------------------------------------------------------- solo treble: one child's voice in a huge church
const VOW = { // frequency, gain dB, bandwidth
  ah: [[820, 0, 110], [1230, -5, 120], [2900, -24, 170], [3900, -22, 200], [4950, -40, 260]],
  oh: [[480, 0, 80], [860, -8, 100], [2830, -26, 160], [3800, -26, 200], [4950, -46, 260]],
  oo: [[360, 0, 80], [740, -13, 100], [2700, -34, 200], [3800, -36, 220], [4950, -54, 260]],
  ee: [[320, 0, 80], [2250, -14, 130], [3000, -20, 170], [3900, -24, 200], [4950, -42, 260]],
  mm: [[270, 0, 70], [1050, -26, 180], [2300, -34, 260], [3400, -44, 300], [4600, -58, 300]],
};
const formGain = (F, f) => { let g = 0; for (const [fc, d, bw] of F) { const x = (f - fc) / (bw * 0.9); g += db(d) / Math.sqrt(1 + x * x); } return g; };
// opts.line = [[tSec, midi, durSec, vowel, vel01], ...] sings a whole legato phrase in one breath; without it: one note.
export function treble(sr, midi, dur, vel = 0.7, o = {}) {
  const line = o.line || [[0, midi, dur, o.vowel || 'oo', 1]];
  const last = line[line.length - 1], total = last[0] + last[2], rel = o.release ?? 0.45, n = Math.ceil((total + rel) * sr);
  const r = rng(midi * 3 + Math.round(total * 100) + (o.seed | 0) * 53);
  const out = new Float32Array(n), HOP = 64, H = 26;
  const ph = new Float64Array(H + 1), cur = new Float64Array(H + 1), tgt = new Float64Array(H + 1);
  for (let h = 1; h <= H; h++) ph[h] = r() * TAU;
  const vr = (o.vibRate || 5.4) * (1 + (r() - 0.5) * 0.06); let vp = 0, d1 = r() * 9, d2 = r() * 9, k = 0;
  let n1 = 0, n2 = 0, nb1 = 0, nb2 = 0, noiseA = 0, noiseT = 0;
  let pitch = line[0][1] - 0.45, f = hz(pitch);
  for (let i0 = 0; i0 < n; i0 += HOP) {
    const t = i0 / sr;
    while (k < line.length - 1 && t >= line[k + 1][0]) k++;
    const [nt, nm, nd, vow, nv = 1] = line[k], u = t - nt, prev = k ? line[k - 1] : null;
    const gap = prev ? nt - (prev[0] + prev[2]) : 9, legato = gap < 0.06;
    // pitch: glide between notes, a small scoop into a fresh one, vibrato that wakes up late, slow drift
    const glide = legato ? 0.085 + 0.006 * Math.abs(nm - prev[1]) : 0.09, from = legato ? prev[1] : nm - 0.45;
    pitch = from + (nm - from) * smooth(u / glide);
    const vib = (o.vib ?? 0.24) * smooth((u - 0.32) / 0.65) * (0.85 + 0.15 * Math.sin(t * 0.9 + d1));
    vp += (TAU * vr * (1 + 0.05 * Math.sin(t * 1.7 + d2)) * HOP) / sr;
    f = hz(pitch + vib * Math.sin(vp) + 0.045 * Math.sin(t * 2.3 + d1) + 0.03 * Math.sin(t * 5.1 + d2));
    // loudness: swell inside each note, breath between phrases
    const end = nt + nd, tail = k === line.length - 1 ? rel : 0.12;
    let a = nv * (0.72 + 0.28 * Math.sin(Math.PI * clamp(u / Math.max(nd, 0.2), 0, 1)));
    if (!legato) a *= smooth(u / 0.16); else a *= 1 - 0.22 * Math.exp(-((u / 0.05) ** 2));
    const nextLeg = k < line.length - 1 && line[k + 1][0] - end < 0.06;
    if (!nextLeg && t > end - 0.05) a *= 1 - smooth((t - end + 0.05) / tail);
    a *= vel * (1 + 0.05 * Math.sin(vp + 0.6));
    const F = VOW[vow] || VOW.oo, P = prev && legato ? VOW[prev[3]] || F : F, m = smooth(u / 0.14);
    const tilt = 1.55 - 0.35 * vel * a; let norm = 0;
    for (let h = 1; h <= H; h++) {
      const fh = f * h; if (fh > 9000) { tgt[h] = 0; continue; }
      const g = (formGain(P, fh) * (1 - m) + formGain(F, fh) * m) * h ** -tilt; tgt[h] = g; norm += g * g;
    }
    norm = (0.52 * a) / Math.sqrt(norm + 1e-6);
    for (let h = 1; h <= H; h++) tgt[h] *= norm;
    noiseT = a * (o.breath ?? 0.02);
    const nEnd = Math.min(n, i0 + HOP), c1 = 2 * 0.985 * Math.cos((TAU * 3300) / sr), c2 = -0.985 * 0.985;
    for (let h = 1; h <= H; h++) {
      if (!cur[h] && !tgt[h]) continue;
      const dw = (TAU * f * h) / sr, st = (tgt[h] - cur[h]) / HOP; let p = ph[h], g = cur[h];
      for (let i = i0; i < nEnd; i++) { out[i] += Math.sin(p) * g; p += dw; g += st; }
      ph[h] = p % TAU; cur[h] = tgt[h];
    }
    const stn = (noiseT - noiseA) / HOP;
    for (let i = i0; i < nEnd; i++) {
      const w = (r() * 2 - 1) * noiseA; noiseA += stn;
      const y = w + c1 * nb1 + c2 * nb2; nb2 = nb1; nb1 = y; out[i] += y * 0.22;
    }
  }
  return fadeEnd(out, sr, 0.03);
}

// ---------------------------------------------------------------- rubbed glass: cold, almost a sine, two rims beating
export function glassHarp(sr, midi, dur, vel = 0.7, o = {}) {
  const att = o.attack ?? 0.7, rel = o.release ?? 1.6, n = Math.ceil((dur + rel) * sr), f = hz(midi), r = rng(midi * 7 + (o.seed | 0));
  const L = new Float32Array(n), R = new Float32Array(n), a = [r() * TAU, r() * TAU, r() * TAU, r() * TAU, r() * TAU];
  const w1 = (TAU * f) / sr, w2 = (TAU * f * 2 ** (2.6 / 1200)) / sr, wa = (TAU * (4.2 + r())) / sr, k = 0.3 * vel;
  for (let i = 0; i < n; i++) {
    const t = i / sr, e = smooth(t / att) * (t > dur ? (1 - (t - dur) / rel) ** 2 : 1) * k * (1 + 0.09 * Math.sin(wa * i + a[4]));
    const x = Math.sin(w1 * i + a[0]), y = Math.sin(w2 * i + a[1]), h2 = 0.1 * Math.sin(2 * w1 * i + a[2]), h3 = 0.03 * Math.sin(3 * w2 * i + a[3]);
    L[i] = e * (x + 0.45 * y + h2 + h3) * 0.7; R[i] = e * (0.45 * x + y + h2 - h3) * 0.7;
  }
  return { L: fadeEnd(L, sr), R: fadeEnd(R, sr) };
}

// ---------------------------------------------------------------- winding the key: ratchet clicks, one group per turn of the hand
export function windup(sr, midi, dur, vel = 0.7, o = {}) {
  const turns = o.turns || 3, n = Math.ceil((dur + 0.4) * sr), L = new Float32Array(n), R = new Float32Array(n), r = rng(41 + (o.seed | 0));
  const span = dur / turns;
  for (let k = 0; k < turns; k++) {
    const clicks = Math.round((o.clicks || 9) + k), t0 = k * span, tl = span * 0.72;
    for (let c = 0; c < clicks; c++) {
      const u = c / (clicks - 1), t = t0 + tl * (u + 0.07 * Math.sin(TAU * u)) + (r() - 0.5) * 0.006;
      const a = 0.16 * vel * (0.55 + 0.45 * Math.sin(Math.PI * (0.15 + 0.8 * u))) * (0.8 + 0.4 * r()), up = 1 + 0.03 * k + 0.05 * u;
      for (const [f, g, d] of [[2150, 1, 0.022], [3370, 0.8, 0.018], [5210, 0.55, 0.012], [7400, 0.3, 0.008], [318, 0.9, 0.05], [540, 0.7, 0.04], [905, 0.4, 0.03]]) {
        const v = up * (1 + (r() - 0.5) * 0.05);
        ring(L, sr, f * v, a * g * 1.05, d, { start: Math.max(0, t), phase: r() * TAU, attack: 0.0003 });
        ring(R, sr, f * v * 1.003, a * g * 0.9, d, { start: Math.max(0, t) + 0.0003, phase: r() * TAU, attack: 0.0003 });
      }
    }
    // spring tension: a faint metallic creak under the turn
    for (let j = 0; j < 5; j++) ring(j & 1 ? L : R, sr, 690 + 140 * k + 97 * j, 0.012 * vel, 0.5, { start: t0 + tl * 0.4 + 0.03 * j, attack: 0.12 });
  }
  return { L: fadeEnd(L, sr), R: fadeEnd(R, sr) };
}

// ---------------------------------------------------------------- reversed swell: ends (loudest) exactly at durSec, tuned to opts.chord
export function revSwell(sr, midi, dur, vel = 0.7, o = {}) {
  const n = Math.ceil((dur + 0.06) * sr), nd = Math.round(dur * sr), r = rng(977 + midi), out = [new Float32Array(n), new Float32Array(n)];
  const chord = o.chord || [midi, midi + 7, midi + 12, midi + 15, midi + 19];
  for (let ch = 0; ch < 2; ch++) {
    const b = new Float32Array(nd);
    for (const m of chord) for (const [q, g] of [[1, 1], [2, 0.5], [3, 0.3], [4, 0.2], [6, 0.1]])
      for (let d = 0; d < 3; d++) ring(b, sr, hz(m) * q * 2 ** ((r() - 0.5) * 14 / 1200), (0.09 * g * vel) / Math.sqrt(chord.length / 4), dur * (0.75 - 0.08 * q), { phase: r() * TAU });
    let l1 = 0, l2 = 0; // air: hiss that opens towards the hit
    for (let i = 0; i < nd; i++) { const e = Math.exp((-5.5 * i) / nd), w = (r() * 2 - 1), a = 0.05 + 0.5 * e * e; l1 += a * (w - l1); l2 += 0.02 * (l1 - l2); b[i] += (l1 - l2) * e * 0.12 * vel * (o.air ?? 1); }
    const y = out[ch]; for (let i = 0; i < nd; i++) y[i] = b[nd - 1 - i] * smooth(i / (0.25 * nd));
    const nf = n - nd; for (let i = 0; i < nf; i++) y[nd + i] = (y[nd - 1] || 0) * (1 - i / nf) * (nd - 1 - i > 0 ? 1 : 0) * Math.exp(-i / (0.004 * sr));
  }
  return { L: out[0], R: out[1] };
}
