// Everything he says without words: the laugh, the breath before a blow, the grunt inside it, pain, the roar, the end.
// Also the people in the sack. All made by the same throat as his sentences.
import { gesture, plan, speak, sing, renderThroat, bell, loudest, rng, STYLES } from '../voice/synth.js';

const st = (base, o) => ({ ...STYLES[base], ...o });
const vary = (i, k = 0.06) => { const r = rng(i * 77 + 5); return () => 1 + (r() * 2 - 1) * k; };
// one HO: breath, then a round dark vowel that drops like a stone
const ho = (d, p, v, { h = 0.085, gap = 0.16, g = 0.12, fall = 0.72, m = 'OW' } = {}) => [
  { m, d: h, ah: [0.55 * v, 0.9 * v], av: [0, 0.1 * v], g },
  { m, d: d * 0.4, f0: [p * 0.98, p * 1.14], av: [v, v], ah: 0.12, g: [g, g * 1.2] },
  { m, d: d * 0.6, f0: [p * 1.1, p * fall], av: [v * 0.95, v * 0.28], ah: [0.1, 0.22], g: [g * 1.2, g * 2] },
  { m, d: gap, av: [0.0, 0], ah: [0.16 * v, 0] },
];
const say = (items, style, seed, o) => { const r = speak(gesture(items.flat()), style, { sr: o.sr, seed, peak: 0.85, stereo: o.stereo !== false, tail: o.tail ?? 0.15 }); return o.stereo === false ? r.L : { L: r.L, R: r.R }; };

// air being pulled or pushed through a very large chest
function breath(sr, seed, sec, inward, rasp = 0.3) {
  const n = Math.round(sec * sr), x = new Float32Array(n), r = rng(seed * 13 + 3); let y1 = 0, y2 = 0, z1 = 0, z2 = 0, lp = 0;
  for (let i = 0; i < n; i++) {
    const u = i / n, e = inward ? Math.pow(u, 0.7) * Math.pow(Math.min(1, (1 - u) / 0.2), 1.4) : Math.min(1, u / 0.1) * Math.pow(1 - u, 1.3);
    const f1 = inward ? 380 + 420 * u : 720 - 330 * u, f2 = inward ? 900 + 900 * u : 1500 - 600 * u, w = r() * 2 - 1; lp += 0.35 * (w - lp);
    const flut = 1 - rasp * (0.5 + 0.5 * Math.sin(2 * Math.PI * (inward ? 31 : 24) * i / sr + 3 * Math.sin(2 * Math.PI * 3.1 * i / sr)));
    const q1 = Math.exp(-Math.PI * 190 / sr), q2 = Math.exp(-Math.PI * 320 / sr), s = lp * flut;
    const a = s * 0.055 + 2 * q1 * Math.cos(2 * Math.PI * f1 / sr) * y1 - q1 * q1 * y2; y2 = y1; y1 = a; const b = s * 0.07 + 2 * q2 * Math.cos(2 * Math.PI * f2 / sr) * z1 - q2 * q2 * z2; z2 = z1; z1 = b;
    x[i] = (a + b * 0.8 + lp * 0.1) * e;
  }
  const g = 0.3 / Math.max(1e-5, loudest(x, sr)); for (let i = 0; i < n; i++) x[i] *= g; return x;
}
const add = (a, b, at, g) => { for (let i = 0; i < b.length && i + at < a.length; i++) if (i + at >= 0) a[i + at] += b[i] * g; return a; };
function finish(x, sr, peak = 0.85) { let m = 0; for (const v of x) m = Math.max(m, Math.abs(v)); const g = peak / Math.max(1e-6, m), f = 0.04 * sr; for (let i = 0; i < x.length; i++) x[i] *= g * Math.min(1, i / (0.003 * sr), (x.length - 1 - i) / f); return x; }
// a furnace opening behind his teeth
function furnace(sr, seed, sec, env) {
  const n = Math.round(sec * sr), x = new Float32Array(n), r = rng(seed); let a = 0, b = 0, c = 0, pop = 0;
  for (let i = 0; i < n; i++) { const w = r() * 2 - 1, e = env(i / n); a += 0.018 * (w - a); b += 0.16 * (w - b); if (r() < 9 / sr * 6) pop = (r() * 2 - 1) * 1.5; pop *= 0.965; c += 0.5 * (pop - c); const wob = 0.7 + 0.3 * Math.sin(2 * Math.PI * 11 * i / sr + 4 * Math.sin(2 * Math.PI * 1.7 * i / sr)); x[i] = (a * 7 * wob + b * 0.55 * wob + c * 0.22) * e; }
  return x;
}
function roar(sr, i, sec) {
  const k = sec / 1.9, v = vary(i + 3), S = st('rage', { f0: 92, growl: 0.35, breath: 0.16, whisper: 0, under: 0.6, drive: 3.4, tract: 0.8 });
  const it = [{ m: 'AO', d: 0.07, ah: [0.3, 0.8] }, { m: 'AO', to: 'AA', d: 0.34 * k, f0: [1.15, 1.9 * v()], av: [0.7, 1.25], g: [0.15, 0.55], ah: 0.1 }, { m: 'AA', to: 'AE', d: 0.75 * k, f0: [1.9, 2.15, 1.75], av: [1.3, 1.3], g: [0.6, 0.95], ah: [0.1, 0.35] }, { m: 'AE', to: 'AO', d: 0.72 * k, f0: [1.7, 0.75], av: [1.2, 0.25], g: [1, 1], ah: [0.35, 0.6] }];
  const a = speak(gesture(it), S, { sr, seed: 40 + i, tail: 0.25 }), b = speak(gesture(it), st('fire', { f0: 58, growl: 0.9, tract: 0.68, under: 0, whisper: 0, drive: 3 }), { sr, seed: 60 + i, tail: 0.25 }), c = speak(gesture(it), st('rage', { f0: 131, growl: 0.8, tract: 0.95, under: 0, whisper: 0, drive: 2.5 }), { sr, seed: 80 + i, tail: 0.25 });
  const n = a.L.length, L = new Float32Array(n), R = new Float32Array(n), d = Math.round(0.011 * sr);
  const fA = furnace(sr, 5 + i, n / sr, (u) => Math.pow(Math.min(1, u / 0.55), 2) * Math.min(1, (1 - u) / 0.3)), fB = furnace(sr, 9 + i, n / sr, (u) => Math.pow(Math.min(1, u / 0.55), 2) * Math.min(1, (1 - u) / 0.3));
  for (let j = 0; j < n; j++) { L[j] = a.L[j] * 0.85 + b.L[j] * 0.6 + (c.L[j - d] || 0) * 0.35 + fA[j] * 0.55; R[j] = a.R[j] * 0.85 + (b.R[j - d] || 0) * 0.6 + c.R[j] * 0.35 + fB[j] * 0.55; }
  for (const x of [L, R]) { for (let j = 0; j < n; j++) x[j] = Math.tanh(x[j] * 1.5); finish(x, sr, 0.92); } return { L, R };
}
// heard through burlap and other people
function muffled(x, sr, f = 900) { let a = 0, b = 0; const k = 1 - Math.exp(-2 * Math.PI * f / sr); for (let i = 0; i < x.length; i++) { a += k * (x[i] - a); b += k * (a - b); x[i] = b + x[i] * 0.05; } bell(x, sr, 520, 5, 1.2); return finish(x, sr); }

function bellyLaugh(sr, i, fire) {
  const v = vary(i + 2, 0.04), g = fire ? 0.5 : 0.13, hush = [{ m: 'OW', d: 0.403, av: 0 }];
  const r = say([hush, ho(0.34, 1.36 * v(), 1.05, { gap: 0.155, g, fall: 0.74 }), ho(0.37, 1.5 * v(), 1.15, { gap: 0.155, g: g * 1.3, fall: 0.72, m: 'AO' }), ho(1.02, 1.3 * v(), 1.25, { gap: 0.1, g: g * 1.7, fall: 0.52 })], fire ? st('fire', { under: 0.65 }) : st('stern', { whisper: 0.1, under: 0.42, growl: 0.14 }), 7 + i, { sr, tail: 0.35 });
  const b = breath(sr, 81 + i, 0.34, true, 0.25); add(r.L, b, Math.round(0.05 * sr), 0.5); add(r.R, b, Math.round(0.05 * sr), 0.5); finish(r.L, sr); finish(r.R, sr); return r;
}
// The glass carol: five notes up while the glass rises, five back while it flies. The beats are those of the move (pj_volley).
const UP = [0.40, 0.62, 0.84, 1.06, 1.28], BACK = [1.80, 2.42, 3.04, 3.30, 3.92], STEPS = [0, 3, 5, 7, 10];
function carol(sr, fire) {
  const N = Math.round(5.3 * sr), L = new Float32Array(N), R = new Float32Array(N);
  const parts = [[fire ? st('fire', { f0: 73.42, growl: 0.3, under: 0.35 }) : st('saint', { f0: 73.42, growl: 0.05, under: 0.12, whisper: 0.08, air: 6.5 }), 1, 0.5, 1], [st('warm', { f0: 146.83, tract: 0.93, growl: fire ? 0.25 : 0.02, whisper: 0, under: 0 }), 0.42, 0.5, 2]];
  for (let i = 0; i < 4; i++) parts.push([st('soul', { f0: [146.83, 293.66, 220, 293.66][i], tract: [0.98, 1.15, 1.05, 1.22][i], whisper: 0, breath: 0.35 }), 0.1, [0.05, 0.95, 0.25, 0.8][i], 5 + i, i === 2 ? 1 : 0]);   // the sack joins in, because it must
  for (const [style, g, pan, seed, own] of parts) for (const [text, T, last] of [['Who is still awake?', UP, 0.36], ['You are still awake.', BACK, 0.95]]) {
    const r = speak(sing(text, style, own ? T.map((x) => x + 0.012) : T, STEPS, { last, vibrato: T === UP ? 0.008 : 0.018 }), style, { sr, seed, tail: 0.1 });
    add(L, r.L, 0, g * (own === undefined || pan === 0.5 ? 1 : 1.2 - pan)); add(R, r.R, 0, g * (pan === 0.5 ? 1 : 0.2 + pan));
  }
  const b = breath(sr, 71, 0.3, true, 0.2); add(L, b, Math.round(0.04 * sr), 0.35); add(R, b, Math.round(0.04 * sr), 0.35);
  finish(L, sr); finish(R, sr); return { L, R };
}

// One word from everybody he ever took: men, women, children, each a little early or late, from left to right.
function crowdWord(sr, word, sec, { voiced = 0, notes = null, rate = 1.25, spread = 0.16 } = {}) {
  const N = Math.round(sec * sr), L = new Float32Array(N), R = new Float32Array(N), r = rng(word.length * 91 + 7), tr = [0.86, 1.28, 0.95, 1.12, 1.36, 0.9, 1.2, 1.02, 1.3];
  tr.forEach((tract, i) => {
    const style = st('whisper', { rate: rate * (0.94 + 0.12 * r()), tract, breath: 0.3, f0: notes ? notes[i % notes.length] : 90, creak: 0 }), x = renderThroat(plan(word, style), style, sr, 200 + i * 7, { voiced, whisper: 1 });
    const g = (0.1 + 0.05 * r()) / Math.max(1e-5, loudest(x, sr)), p = i / (tr.length - 1), at = Math.round((i === 0 ? 0 : 0.03 + r() * spread) * sr); add(L, x, at, g * (1.1 - p)); add(R, x, at + Math.round(0.0004 * sr), g * (0.1 + p));
  });
  for (const c of [L, R]) bell(c, sr, 2600, 4, 0.7); finish(L, sr); finish(R, sr); return { L, R };
}

const V = { bus: 'voice', send: 0.35, ch: 2, near: 14, prio: 1 };
const M = { ...V, ch: 1 };
export const kbps = { 1: 72, 2: 112 };
export const recipes = {
  // over your body: three of them, each one slower and lower
  'voice.ho.slow': { ...V, n: 2, dur: 3.6, level: -11, send: 0.5, pcm: (sr, i) => { const v = vary(i); return say([ho(0.40, 1.42 * v(), 1.05, { gap: 0.20 }), ho(0.46, 1.24 * v(), 1.05, { gap: 0.30 }), ho(0.98, 1.05 * v(), 1.1, { h: 0.11, gap: 0.1, g: 0.3, fall: 0.6 })], st('stern', { whisper: 0.12, under: 0.42, air: 4 }), 3 + i, { sr, tail: 0.3 }); } },
  'voice.ho.dark': { ...V, n: 2, dur: 3.8, level: -10, send: 0.5, pcm: (sr, i) => { const v = vary(i); return say([ho(0.42, 1.5 * v(), 1.1, { gap: 0.18, g: 0.5 }), ho(0.46, 1.3 * v(), 1.1, { gap: 0.24, g: 0.6 }), ho(1.15, 1.08 * v(), 1.2, { h: 0.12, gap: 0.1, g: 0.85, fall: 0.55 })], st('fire', { under: 0.7 }), 13 + i, { sr, tail: 0.3 }); } },
  // the whole belly: head back, a gulp of air, then three of them, each one landing as his body drops (clip 'laugh': 0.55, 1.13, 1.74 s)
  'voice.laugh': { ...V, n: 2, dur: 3.3, level: -9.5, send: 0.55, near: 18, pcm: (sr, i) => bellyLaugh(sr, i, false) },
  'voice.laugh.fire': { ...V, n: 1, dur: 3.3, level: -9, send: 0.55, near: 18, pcm: (sr) => bellyLaugh(sr, 5, true) },
  // behind closed lips, when you run out of breath
  'voice.ho.quick': { ...V, n: 3, dur: 1.3, level: -17, pcm: (sr, i) => { const v = vary(i, 0.1), o = { h: 0.045, gap: 0.055, g: 0.14, m: i === 1 ? 'AH' : 'OW' }; return say([ho(0.13, 1.15 * v(), 0.7, o), ho(0.12, 1.22 * v(), 0.8, o), ho(0.13, 1.1 * v(), 0.7, o), ho(0.24, 0.98 * v(), 0.6, { ...o, h: 0.06 })], st('saint', { whisper: 0.05 }), 23 + i, { sr }); } },
  // he tries to laugh one more time
  'voice.ho.last': { ...V, n: 1, dur: 3.4, level: -19, pcm: (sr) => say([ho(0.34, 1.08, 0.7, { gap: 0.5, h: 0.14 }), ho(0.42, 0.94, 0.5, { gap: 0.62, h: 0.17 }), [{ m: 'OW', d: 0.75, ah: [0.42, 0.02], av: [0.08, 0], f0: [0.8, 0.6] }]], STYLES.frail, 33, { sr, tail: 0.3 }) },

  'voice.carol': { ...V, n: 1, dur: 5.4, level: -14, send: 0.5, pcm: (sr) => carol(sr, false) },
  'voice.carol.fire': { ...V, n: 1, dur: 5.4, level: -13, send: 0.5, pcm: (sr) => carol(sr, true) },

  'voice.inhale': { ...M, n: 3, dur: 1.0, level: -20, send: 0.2, pcm: (sr, i) => finish(breath(sr, i + 1, 0.86 + i * 0.05, true, 0.35), sr) },
  'voice.breath': { ...M, n: 3, dur: 1.2, level: -23, send: 0.2, pcm: (sr, i) => finish(breath(sr, i + 9, 1.05 + i * 0.07, false, 0.45), sr) },

  'voice.grunt.light': { ...M, n: 5, dur: 0.5, level: -17, pcm: (sr, i) => { const v = vary(i, 0.09), m = ['AH', 'AX', 'OW', 'AH', 'UH'][i]; return say([[{ m, d: 0.045, ah: [0.4, 0.8] }, { m, d: 0.07, f0: [1.35 * v(), 1.6 * v()], av: [0.9, 1.05], g: 0.3, ah: 0.1 }, { m, d: 0.13, f0: [1.5, 0.95 * v()], av: [0.9, 0.05], g: [0.3, 0.6], ah: [0.15, 0.25] }]], st('stern', { whisper: 0, under: 0.3 }), 43 + i, { sr, stereo: false }); } },
  'voice.grunt.heavy': { ...M, n: 5, dur: 0.9, level: -13, pcm: (sr, i) => { const v = vary(i, 0.08), m = ['AA', 'AO', 'AE', 'AA', 'AH'][i]; return say([[{ m: 'ER', d: 0.09, f0: [1.0, 1.35], av: [0.35, 0.8], ah: [0.6, 0.2], g: [0.8, 0.6] }, { m, d: 0.16, f0: [1.5 * v(), 1.85 * v()], av: [1.1, 1.2], g: [0.4, 0.55], ah: 0.12 }, { m, to: 'AH', d: 0.28, f0: [1.8, 0.95 * v()], av: [1.1, 0.06], g: [0.6, 0.9], ah: [0.15, 0.35] }]], st('rage', { whisper: 0 }), 53 + i, { sr, stereo: false }); } },
  'voice.grunt.slam': { ...M, n: 4, dur: 1.3, level: -10, send: 0.45, pcm: (sr, i) => { const v = vary(i, 0.07), m = ['AA', 'AE', 'AO', 'AA'][i]; return say([[{ m: 'ER', d: 0.13, f0: [0.95, 1.5], av: [0.4, 1], ah: [0.6, 0.2], g: [1, 0.7] }, { m, d: 0.34, f0: [1.6 * v(), 2.15 * v(), 1.95 * v()], av: [1.25, 1.3], g: [0.45, 0.75], ah: 0.15 }, { m, to: 'AO', d: 0.42, f0: [1.9, 0.8 * v()], av: [1.2, 0.05], g: [0.8, 1], ah: [0.2, 0.4] }]], st('rage', { whisper: 0, drive: 3.6 }), 63 + i, { sr, stereo: false }); } },
  // he saw you roll before he had even swung
  'voice.hm': { ...M, n: 3, dur: 0.6, level: -17, pcm: (sr, i) => { const v = vary(i, 0.06), up = i === 1; return say([[{ m: 'M', d: 0.09, f0: [1.02, 1.16 * v()], av: [0.3, 0.95], g: 0.12, ah: 0.05 }, { m: 'M', to: 'AX', d: 0.1, f0: [1.18, 1.12], av: [0.95, 0.9], g: 0.12 }, { m: 'M', d: 0.24, f0: up ? [1.05, 1.32] : [1.1, 0.78 * v()], av: [0.85, 0.03], g: [0.15, 0.6], ah: [0.03, 0.1] }]], st('saint', { whisper: 0, under: 0.3 }), 116 + i, { sr, stereo: false }); } },
  // and this is the one you hear before a blow you could not see coming
  'voice.warn': { ...M, n: 3, dur: 0.85, level: -13, near: 22, pcm: (sr, i) => { const v = vary(i, 0.07); return say([[{ m: 'NG', d: 0.12, f0: [0.8, 0.95], av: [0.4, 0.9], g: 1 }, { m: 'ER', to: ['AA', 'AO', 'AH'][i], d: 0.42, f0: [0.95, 1.5 * v()], av: [0.9, 1.25], g: [0.95, 0.6], ah: 0.12 }, { m: 'AH', d: 0.12, f0: [1.45, 1.1], av: [0.9, 0], g: 0.8, ah: [0.2, 0.3] }]], st('rage', { whisper: 0 }), 124 + i, { sr, stereo: false }); } },
  'voice.strain': { ...M, n: 3, dur: 0.95, level: -19, pcm: (sr, i) => { const v = vary(i, 0.08); return say([[{ m: 'NG', d: 0.16, f0: [0.62, 0.7 * v()], av: [0.2, 0.75], g: 1 }, { m: ['UH', 'ER', 'AX'][i], d: 0.42, f0: [0.7, 0.92 * v()], av: [0.6, 0.85], g: [1, 0.9], ah: 0.05 }, { m: 'NG', d: 0.14, f0: [0.9, 0.7], av: [0.6, 0], g: 1, ah: [0.1, 0.3] }]], st('stern', { whisper: 0, drive: 2.2 }), 76 + i, { sr, stereo: false }); } },
  'voice.charge': { ...M, n: 2, dur: 1.5, level: -16, pcm: (sr, i) => say([[{ m: 'NG', d: 0.3, f0: [0.7, 0.8], av: [0.3, 0.7], g: 1 }, { m: 'ER', to: 'AA', d: 1.0, f0: [0.8, 1.7], av: [0.7, 1.2], g: [1, 0.7], ah: 0.1 }]], st('fire', { whisper: 0 }), 73 + i, { sr, stereo: false }) },

  'voice.hurt': { ...M, n: 5, dur: 0.55, level: -17, pcm: (sr, i) => { const v = vary(i, 0.1), m = ['AH', 'UH', 'EH', 'AX', 'AO'][i]; return say([[{ m, d: 0.09, f0: [1.5 * v(), 1.8 * v()], av: [0.95, 1.1], g: 0.25, ah: 0.18 }, { m, to: 'AX', d: 0.17, f0: [1.7, 1.05 * v()], av: [0.95, 0.12], g: [0.35, 0.7], ah: [0.2, 0.3] }, { m: 'NG', d: 0.1, f0: [1, 0.85], av: [0.22, 0], g: 0.8 }]], st('stern', { whisper: 0 }), 83 + i, { sr, stereo: false }); } },
  'voice.hurt.heavy': { ...M, n: 4, dur: 1.0, level: -13, pcm: (sr, i) => { const v = vary(i, 0.08), m = ['AO', 'AA', 'AH', 'AE'][i]; return say([[{ m: 'UH', to: m, d: 0.13, f0: [1.5, 2.1 * v()], av: [1, 1.25], g: 0.4, ah: 0.15 }, { m, to: 'UH', d: 0.42, f0: [2.1, 1.0 * v()], av: [1.2, 0.18], g: [0.45, 0.9], ah: [0.2, 0.45] }, { m: 'AX', d: 0.16, ah: [0.45, 0.05], av: [0.05, 0] }]], st('rage', { whisper: 0 }), 93 + i, { sr, stereo: false }); } },
  'voice.stagger': { ...M, n: 3, dur: 2.1, level: -12, send: 0.45, pcm: (sr, i) => { const v = vary(i, 0.07); const x = say([[{ m: 'AH', to: 'AA', d: 0.16, f0: [1.6, 2.25 * v()], av: [1.1, 1.3], g: 0.4, ah: 0.15 }, { m: 'AA', to: 'OW', d: 0.72, f0: [2.2, 1.35, 0.85 * v()], av: [1.25, 0.35], g: [0.4, 0.85], ah: [0.2, 0.5] }, { m: 'OW', d: 0.25, f0: [0.85, 0.7], ah: [0.5, 0.05], av: [0.25, 0], g: 1 }]], st('rage', { whisper: 0 }), 103 + i, { sr, stereo: false }); const o = new Float32Array(Math.round(2.05 * sr)); add(o, x, 0, 1); add(o, breath(sr, 20 + i, 0.62, true, 0.5), Math.round(1.36 * sr), 0.42); return finish(o, sr); } },

  'voice.choke': { ...M, n: 1, dur: 1.2, level: -15, pcm: (sr) => { const o = new Float32Array(Math.round(1.15 * sr)); add(o, breath(sr, 31, 0.7, true, 0.75), 0, 0.9); add(o, say([[{ m: 'UH', d: 0.07, f0: [1.7, 1.2], av: [0.8, 0.2], g: 0.9, ah: 0.3 }, { m: 'NG', d: 0.09, av: 0 }, { m: 'AH', d: 0.09, f0: [1.8, 1.3], av: [0.9, 0.2], g: 1, ah: 0.3 }, { m: 'NG', d: 0.07, av: 0 }, { m: 'AA', d: 0.2, f0: [1.5, 2.1], av: [0.7, 0.1], g: 1, ah: 0.5 }]], st('fire', { whisper: 0 }), 32, { sr, stereo: false }), Math.round(0.48 * sr), 0.7); return finish(o, sr); } },
  'voice.roar': { ...V, n: 2, dur: 2.3, level: -8, send: 0.6, near: 24, pcm: (sr, i) => roar(sr, i, 1.9) },
  'voice.roar.short': { ...V, n: 2, dur: 1.6, level: -8, send: 0.6, near: 24, pcm: (sr, i) => roar(sr, i + 4, 1.2) },
  'voice.death': { ...V, n: 1, dur: 3.2, level: -11, send: 0.6, near: 24, pcm: (sr) => say([[{ m: 'AH', to: 'AA', d: 0.2, f0: [1.5, 2.2], av: [1.1, 1.3], g: 0.5, ah: 0.15 }, { m: 'AA', to: 'AO', d: 0.9, f0: [2.2, 1.7, 1.25], av: [1.25, 0.9], g: [0.6, 0.35], ah: [0.2, 0.4] }, { m: 'AO', to: 'OW', d: 0.95, f0: [1.25, 0.72], av: [0.85, 0.1], g: [0.3, 0.1], ah: [0.4, 0.5] }, { m: 'OW', d: 0.6, ah: [0.45, 0], av: [0.05, 0] }]], st('rage', { whisper: 0.16, breath: 0.12 }), 120, { sr, tail: 0.3 }) },

  // the ones he carries
  'soul.cry': { ...M, n: 5, dur: 0.9, level: -22, near: 8, prio: 3, pcm: (sr, i) => { const v = vary(i, 0.12), m = ['AA', 'EH', 'OW', 'IY', 'AH'][i]; return muffled(say([[{ m, d: 0.05, ah: 0.5 }, { m, to: 'AX', d: 0.52, f0: [1.3 * v(), 1.9 * v(), 1.1 * v()], av: [0.7, 0.05], ah: [0.3, 0.3] }]], st('soul', { f0: 130 + i * 32, whisper: 0, tremor: 1 }), 130 + i, { sr, stereo: false }), sr, 1000); } },
  'soul.moan': { ...M, n: 4, dur: 1.9, level: -25, near: 8, prio: 3, pcm: (sr, i) => { const v = vary(i, 0.12); return muffled(say([[{ m: 'M', d: 0.3, f0: [0.95, 1.05 * v()], av: [0.1, 0.6] }, { m: 'UH', to: 'OW', d: 1.1, f0: [1.1, 1.2 * v(), 0.8 * v()], av: [0.7, 0.03], ah: [0.2, 0.35] }]], st('soul', { f0: 115 + i * 34, whisper: 0, tremor: 1 }), 140 + i, { sr, stereo: false }), sr, 750); } },
  // the word on your page, from all of them at once
  'soul.naughty': { ...V, n: 1, dur: 1.9, level: -19, send: 0.5, near: 40, pcm: (sr) => crowdWord(sr, 'Naughty.', 1.6) },
  'soul.nice': { ...V, n: 1, dur: 2.2, level: -21, send: 0.6, near: 40, pcm: (sr) => crowdWord(sr, 'Nice.', 1.9, { voiced: 0.3, notes: [146.8, 293.7, 220, 370, 440, 146.8, 293.7, 220, 370], rate: 1.6, spread: 0.22 }) },
  // the sack opens and everybody goes home: many breaths becoming one chord
  'soul.free': { ...V, n: 1, dur: 5.6, level: -17, send: 0.6, near: 24, prio: 3, pcm: (sr) => {
    const N = Math.round(5.5 * sr), L = new Float32Array(N), R = new Float32Array(N), r = rng(9), notes = [146.8, 220, 293.7, 370, 440, 587.3, 220, 293.7, 440, 740];
    notes.forEach((f, i) => { const x = renderThroat(gesture([{ m: 'UW', d: 0.25, ah: [0.1, 0.35], f0: [1, 1] }, { m: 'OW', to: 'AA', d: 1.5 + r(), f0: [0.985, 1, 1.004], av: [0.15, 0.7], ah: 0.22 }, { m: 'AA', d: 1.3 + r() * 0.5, f0: [1, 1, 1.003], av: [0.7, 0], ah: [0.22, 0.3] }]), st('soul', { f0: f, tract: f > 300 ? 1.16 : 0.98, breath: 0.16, whisper: 0 }), sr, 150 + i), g = 0.12 / Math.max(1e-5, loudest(x, sr)), p = i / (notes.length - 1), at = Math.round(r() * 0.9 * sr); add(L, x, at, g * (1.15 - p)); add(R, x, at + 120, g * (0.15 + p)); });
    finish(L, sr); finish(R, sr); return { L, R }; } },
};
