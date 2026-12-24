// The strings: every player is a bowed string (slip-stick wave with a bow-position comb, bow noise, own vibrato,
// tuning and timing) and each section plays through a modelled wooden body (some hundred plate modes, two mics).
// fn(sr, midi, durSec, vel, opts) -> {L, R, pre}
import { makeTables, TSIZE, rng, gauss, mtof, clamp, lerp, biquad, convolveStereo } from './dsp.mjs';
const PI = Math.PI, TAU = PI * 2;
let TB = null;
function tables(sr) { // bright and dark string wave; comb zeros from the bowing point
  if (TB && TB.sr === sr) return TB; const mk = (beta, p, fc) => makeTables(k => [Math.pow(k, -p) * (0.25 + 0.75 * Math.abs(Math.sin(PI * k * beta))) / Math.sqrt(1 + (k / fc) ** 2), PI / 2], sr);
  return TB = { sr, dark: mk(0.13, 1.25, 11), mid: mk(0.11, 1.02, 34), pont: mk(0.031, 0.55, 60) };
}
// ---------- bodies: air mode, corpus modes, dense plate modes, bridge hill ----------
const BODY = { vn: { hg: 1.5, bm: 1.9, a0: 275, b: [405, 460, 545, 700, 860], lo: 900, hill: 2600, hw: 0.75, cut: 6800, n: 150 }, va: { hg: 1.7, bm: 1.6, a0: 222, b: [330, 375, 450, 590, 730], lo: 780, hill: 2150, hw: 0.8, cut: 5800, n: 140 }, vc: { hg: 2.6, bm: 1, a0: 98, b: [148, 176, 220, 300, 410], lo: 450, hill: 1500, hw: 0.95, cut: 4600, n: 150 }, cb: { hg: 2.8, bm: 1, a0: 62, b: [98, 115, 150, 205, 280], lo: 300, hill: 950, hw: 1.1, cut: 3400, n: 150 } };
const bodies = {};
function bodyIR(sr, kind) {
  const key = kind + sr; if (bodies[key]) return bodies[key]; const S = BODY[kind], n = Math.floor(sr * 0.16), out = {};
  for (const [ci, ch] of ['L', 'R'].entries()) {
    const r = rng(kind.charCodeAt(1) * 91 + 3), m = rng(ci * 77 + 11 + kind.charCodeAt(0)), h = new Float32Array(n), add = (f, a, q, ph) => { const w = TAU * f / sr, d = Math.exp(-PI * f / q / sr); let e = a, c = Math.cos(ph), s = Math.sin(ph); const cw = Math.cos(w), sw = Math.sin(w); for (let i = 0; i < n && Math.abs(e) > 1e-6; i++) { h[i] += e * s; const c2 = c * cw - s * sw; s = s * cw + c * sw; c = c2; e *= d; } };
    add(S.a0, 0.0042 * S.a0 / 100, 14, 0.2); S.b.forEach((f, i) => add(f * (1 + 0.004 * ci), S.bm * (0.006 - i * 0.0005) * f / 200 * (0.8 + 0.4 * m()), 20 + 6 * r(), 0.3 * r()));
    for (let i = 0; i < S.n; i++) { const f = S.lo * Math.pow(12000 / S.lo, (i + r() * 0.9) / S.n), hill = 1 + S.hg * Math.exp(-((Math.log2(f / S.hill) / S.hw) ** 2)), roll = 1 / (1 + (f / S.cut) ** 4); add(f, 0.0042 * hill * roll * Math.pow(f / S.lo, 0.35) * (0.35 + 0.9 * m()) * (m() < 0.5 ? -1 : 1), 26 + 22 * r(), TAU * m()); }
    h[0] += 0.12; let e = 0; for (let i = 0; i < n; i++) e += h[i] * h[i]; e = 1 / Math.sqrt(e); for (let i = 0; i < n; i++) h[i] *= e; out[ch] = h;
  }
  return bodies[key] = out;
}
const CT = 48;
// one bowed player -> adds into out
function bow(out, sr, midi, dur, vel, o, seed, idx, count, S) {
  const r = rng(seed), T = tables(sr), art = o.art || 'sus', short = art === 'spic' || art === 'stac', F0 = mtof(midi), legato = o.from != null, solo = count === 1;
  const jit = solo ? 0 : (short || art === 'marc' ? 0.009 : art === 'trem' ? 0.014 : 0.017), t0 = 0.012 + Math.max(-0.011, gauss(r) * jit * (o.tight != null ? 1 - o.tight : 1)), det = (solo ? 0 : gauss(r) * 0.045) * (o.detune ?? 1);
  const vibD = (o.vib ?? (art === 'pont' || art === 'flaut' ? 0.25 : short ? 0 : 1)) * (solo ? 0.17 : 0.1 + 0.07 * r()) * S.vib, vibR = S.vr + gauss(r) * 0.35, vibP = r() * TAU, vOn = solo ? 0.18 : 0.1 + 0.2 * r();
  const att = (o.att ?? (short ? 0.006 : art === 'marc' ? 0.014 : legato ? 0.05 : art === 'trem' ? 0.02 : lerp(0.15, 0.045, vel))) * (0.8 + 0.45 * r()) * S.slow, rel = (o.rel ?? (short ? 0.05 : art === 'marc' ? 0.12 : 0.19)) * (0.85 + 0.4 * r()), v2 = o.vel2 ?? null;
  const len = art === 'spic' ? Math.min(dur * 0.55, 0.085 * S.slow) : art === 'stac' ? Math.min(dur * 0.6, 0.15) : dur, tEnd = t0 + len, tab2 = art === 'pont' ? T.pont : T.mid, tab1 = art === 'harm' || art === 'flaut' ? T.dark : art === 'pont' ? T.mid : T.dark, fMax = F0 * 1.12, a1 = tab1.pick(fMax), a2 = tab2.pick(fMax);
  const wide = o.width ?? 0.75, pan = clamp((count > 1 ? (idx / (count - 1) - 0.5) * 2 : 0) * wide + gauss(r) * 0.06, -1, 1), dist = 0.8 + 0.3 * r(), gL = Math.cos((pan + 1) * PI / 4) * dist, gR = Math.sin((pan + 1) * PI / 4) * dist;
  let ph = r(), env = 0, gA = 0, gN = 0, pit = legato ? o.from : midi + (short ? 0 : -0.12 * r()), drift = 0, shim = 0, bs = 0, stroke = 0, strokeP = r(), incO = 0, bite = 1, l1 = 0, h1 = 0, toned = 0, tne = 0; const trR = (o.rate ?? 12.5) * (0.86 + 0.28 * r()), pk = x => 1 - Math.exp(-CT / sr / x), kG = pk((o.glide ?? 0.04) * (0.7 + 0.7 * r())), kA = pk(att), kR = pk(rel * 0.5), kB = Math.exp(-CT / sr / (short ? 0.022 : 0.04));
  const nS = out.L.length, stop = Math.min(nS / CT | 0, Math.ceil((tEnd + rel * 6) * sr / CT)), noiseC = 0.42;
  for (let c = Math.floor(t0 * sr / CT); c < stop; c++) {
    const t = c * CT / sr, u = clamp((t - t0) / Math.max(0.05, len), 0, 1), dyn = v2 == null ? vel : lerp(vel, v2, u * u * (3 - 2 * u)); let amp = Math.pow(dyn, 1.3), on = t < tEnd; bite *= kB; let noise = 0.05 + 0.5 * bite * (art === 'sus' || art === 'flaut' || legato ? 0.25 : 1);
    if (art === 'marc') amp *= 0.62 + 0.55 * bite + 0.1 * (1 - u); else if (short) amp *= 0.85 + 0.35 * bite; else amp *= 0.93 + 0.07 * Math.sin(PI * u);
    if (art === 'trem') { strokeP += trR * CT / sr * (1 + 0.12 * shim); if (strokeP >= 1) { strokeP -= 1; stroke ^= 1; } const e = Math.sin(PI * strokeP); amp *= 0.3 + 0.8 * Math.pow(e, 0.6); noise += 0.16 * Math.exp(-strokeP * 9); } if (art === 'flaut' || art === 'harm') noise += 0.12; if (art === 'pont') noise += 0.14;
    if (on) env += (amp - env) * kA; else env += (0 - env) * kR; if (!on && env < 2e-5) break;
    drift += (gauss(r) * 0.05 - drift * 0.03) * 0.05; shim += (gauss(r) - shim) * 0.04; pit += (midi - pit) * kG;
    const vo = clamp((t - t0 - vOn) / 0.35, 0, 1), f = mtof(pit + det + drift * (solo ? 0.5 : 1) + (short || art === 'marc' ? 0.22 * bite * bite * dyn : 0) + vibD * vo * Math.sin(vibP + TAU * vibR * t + 0.5 * Math.sin(1.3 * t + vibP))), inc1 = f / sr, inc0 = incO || inc1, dI = (inc1 - inc0) / CT; incO = inc1; let ic = inc0;
    const br = clamp((art === 'harm' ? 0 : art === 'flaut' ? 0.12 : art === 'pont' ? 0.85 : 0.18 + 0.8 * dyn + 0.35 * bite) * (o.bright ?? 1), 0, 1), g1 = env * (1 + 0.07 * shim), n1 = env * noise * S.noise * (o.noise ?? 1), dA = (g1 - gA) / CT, dN = (n1 - gN) / CT, base = c * CT;
    for (let j = 0; j < CT; j++) {
      gA += dA; gN += dN; ic += dI; ph += ic; if (ph >= 1) ph -= 1; const x = ph * TSIZE, xi = x | 0, fr = x - xi, d = a1[xi] + (a1[xi + 1] - a1[xi]) * fr, b = a2[xi] + (a2[xi + 1] - a2[xi]) * fr;
      const w = r() * 2 - 1; l1 += (w - l1) * noiseC; h1 += (l1 - h1) * 0.035; const s = (d * (1 - br) + b * br) * gA + (l1 - h1) * gN * (ph < 0.18 ? 1.7 : 0.75), k = base + j; out.L[k] += s * gL; out.R[k] += s * gR;
    }
  }
}
// plucked string: harmonics that die at their own speed
function pluck(out, sr, midi, dur, vel, o, seed, idx, count) {
  const r = rng(seed), f = mtof(midi + (count > 1 ? gauss(r) * 0.04 : 0)), t0 = 0.012 + Math.max(-0.01, gauss(r) * 0.007), beta = 0.17 + 0.12 * r(), T = clamp(1.5 * Math.pow(110 / f, 0.55), 0.18, 2.4), pan = clamp((count > 1 ? (idx / (count - 1) - 0.5) * 1.5 : 0), -1, 1), gL = Math.cos((pan + 1) * PI / 4), gR = Math.sin((pan + 1) * PI / 4), s0 = Math.floor(t0 * sr), amp = Math.pow(vel, 1.2) * 1.5;
  for (let k = 1; k * f < Math.min(9000, sr * 0.45) && k < 48; k++) { const fk = f * k * Math.sqrt(1 + 0.00012 * k * k), a = amp * Math.sin(PI * k * beta) / Math.pow(k, 1.35 - 0.35 * vel), d = Math.exp(-6.9 / sr / (T / (1 + 0.16 * k + 0.004 * k * k))), w = TAU * fk / sr, cw = Math.cos(w), sw = Math.sin(w); let c = 1, s = 0, e = a; for (let i = s0; i < out.L.length && Math.abs(e) > 2e-5; i++) { const at = i - s0 < 60 ? (i - s0) / 60 : 1, y = s * e * at; out.L[i] += y * gL; out.R[i] += y * gR; const c2 = c * cw - s * sw; s = s * cw + c * sw; c = c2; e *= d; } }
  for (let i = 0; i < 0.012 * sr; i++) { const y = (r() * 2 - 1) * Math.exp(-i / (0.0025 * sr)) * amp * 0.35; if (s0 + i < out.L.length) { out.L[s0 + i] += y * gL; out.R[s0 + i] += y * gR; } }
}
const SEC = { violins: { body: 'vn', n: 14, vib: 1, vr: 5.9, noise: 0.5, slow: 1, g: 1 }, violas: { body: 'va', n: 10, vib: 0.95, vr: 5.6, noise: 0.5, slow: 1.05, g: 1 }, cellos: { body: 'vc', n: 9, vib: 0.95, vr: 5.3, noise: 0.45, slow: 1.12, g: 1 }, basses: { body: 'cb', n: 7, vib: 0.6, vr: 4.8, noise: 0.45, slow: 1.3, g: 1 }, soloViolin: { body: 'vn', n: 1, vib: 1.1, vr: 5.8, noise: 0.42, slow: 0.9, g: 1 }, soloCello: { body: 'vc', n: 1, vib: 1.1, vr: 5.3, noise: 0.4, slow: 1, g: 1 } };
export const LEVEL = { violins: 0.31, violas: 0.31, cellos: 0.25, basses: 0.2, soloViolin: 0.6, soloCello: 0.63 }, ART = { sus: 1, marc: 1.4, spic: 1.8, stac: 1.6, trem: 1.25, pizz: 2, pont: 1.4, harm: 1.3, flaut: 1.3 };
export function strings(sr, sec, midi, dur, vel, o = {}) {
  if (o.stac && !o.art) o = { ...o, art: 'stac' };
  const S = SEC[sec], art = o.art || 'sus', n = o.n ?? S.n, rel = o.rel ?? 0.19, ring = art === 'pizz' ? 2.2 : 0.3, len = Math.ceil((dur + rel * 3.2 + ring) * sr / CT) * CT, dry = { L: new Float32Array(len), R: new Float32Array(len) }, seed = (o.seed ?? 1) * 6151 + midi * 97 + sec.length * 1301 + Math.round(dur * 64);
  for (let i = 0; i < n; i++) (art === 'pizz' ? pluck : bow)(dry, sr, midi, dur, vel, o, seed + i * 70657, (i * 5) % n, n, S);
  const out = convolveStereo(dry.L, dry.R, bodyIR(sr, S.body).L, bodyIR(sr, S.body).R), g = LEVEL[sec] * (ART[art] || 1) * 0.5 / Math.sqrt(n), hp = biquad('hp', S.body === 'cb' ? 32 : S.body === 'vc' ? 50 : 120, 0.7, 0, sr);
  for (const ch of [out.L, out.R]) { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; const N = ch.length, f = Math.floor(sr * 0.02); for (let i = 0; i < N; i++) { const v = ch[i] * g, y = hp.b0 * v + hp.b1 * x1 + hp.b2 * x2 - hp.a1 * y1 - hp.a2 * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; ch[i] = i > N - f ? y * (N - i) / f : y; } }
  return { L: out.L, R: out.R, pre: 0.012 };
}
const mk = sec => (sr, m, d, v, o = {}) => strings(sr, sec, m, d, v, o);
export const violins = mk('violins'), violas = mk('violas'), cellos = mk('cellos'), basses = mk('basses'), soloViolin = mk('soloViolin'), soloCello = mk('soloCello');
const withArt = (sec, art) => (sr, m, d, v, o = {}) => strings(sr, sec, m, d, v, { art, ...o });
export const cellosSpic = withArt('cellos', 'spic'), violasSpic = withArt('violas', 'spic'), violinsSpic = withArt('violins', 'spic'), bassesSpic = withArt('basses', 'spic'), cellosSus = withArt('cellos', 'sus'), bassesSus = withArt('basses', 'sus'), violinsSus = withArt('violins', 'sus'), violasSus = withArt('violas', 'sus'), violinsTrem = withArt('violins', 'trem'), violasTrem = withArt('violas', 'trem'), cellosTrem = withArt('cellos', 'trem'), bassesPizz = withArt('basses', 'pizz'), cellosPizz = withArt('cellos', 'pizz'), violinSolo = soloViolin, celloSolo = soloCello;
// ---------- horror and film effects ----------
function gliss(sr, sec, dur, vel, lines, o = {}) { // lines: [startMidi, endMidi] per player, free gliding cluster
  const S = SEC[sec], len = Math.ceil((dur + 0.7) * sr / CT) * CT, dry = { L: new Float32Array(len), R: new Float32Array(len) }, T = tables(sr), tab = (o.art === 'pont' ? T.pont : T.mid).pick(mtof(Math.max(...lines.flat())) * 1.15);
  lines.forEach(([a, b], idx) => { const r = rng((o.seed ?? 1) * 991 + idx * 7877), pan = clamp((idx / Math.max(1, lines.length - 1) - 0.5) * 1.8, -1, 1), gL = Math.cos((pan + 1) * PI / 4), gR = Math.sin((pan + 1) * PI / 4), trR = 10 + 5 * r(), cv = 1.2 + r() * 1.6, vp = r() * TAU, rate = 5 + 2 * r(); let ph = r(), tr = r(), g = 0, l1 = 0; const st = r() * 0.05;
    for (let c = 0; c < len / CT; c++) { const t = c * CT / sr - st, u = clamp(t / dur, 0, 1); let e = t < 0 ? 0 : t < dur ? (o.shape ? o.shape(u) : Math.pow(u, 1.7)) : Math.exp(-(t - dur) / 0.05); tr = (tr + trR * CT / sr) % 1; if (o.trem !== false) e *= 0.35 + 0.75 * Math.sin(PI * tr); const inc = mtof(lerp(a, b, Math.pow(u, cv)) + 0.3 * u * Math.sin(vp + TAU * rate * t)) / sr, d = (e * vel - g) / CT; for (let j = 0; j < CT; j++) { g += d; ph += inc; if (ph >= 1) ph -= 1; const x = ph * TSIZE, xi = x | 0, w = r() * 2 - 1; l1 += (w - l1) * 0.5; const s = (tab[xi] + (tab[xi + 1] - tab[xi]) * (x - xi)) * g + l1 * g * 0.1, k = c * CT + j; dry.L[k] += s * gL; dry.R[k] += s * gR; } } });
  const B = bodyIR(sr, S.body), out = convolveStereo(dry.L, dry.R, B.L, B.R), gg = 0.21 / Math.sqrt(lines.length); for (const ch of [out.L, out.R]) for (let i = 0; i < ch.length; i++) ch[i] *= gg * Math.min(1, (ch.length - i) / (0.02 * sr)); return { L: out.L, R: out.R, pre: 0 };
}
export const stringRiser = (sr, m, d, v, o = {}) => { const r = rng((o.seed ?? 1) + 5), to = o.to ?? m + 24; return gliss(sr, m < 50 ? 'cellos' : 'violins', d, v, Array.from({ length: 16 }, () => [m + (r() * 7 - 3.5), to + (r() * 5 - 2.5)]), o); };
export const stringCluster = (sr, m, d, v, o = {}) => { const r = rng((o.seed ?? 1) + 9); return gliss(sr, m < 52 ? 'cellos' : 'violins', d, v, Array.from({ length: 18 }, (_, i) => { const q = m + i * 0.55 - 5 + r() * 0.3; return [q, q + (r() - 0.5) * 1.2]; }), { art: 'pont', shape: u => Math.exp(-u * 1.6) * Math.min(1, u * 60) + 0.25 * u, ...o }); };
export const stringFall = (sr, m, d, v, o = {}) => { const r = rng((o.seed ?? 1) + 13), to = o.to ?? m - 26; return gliss(sr, m < 50 ? 'cellos' : 'violins', d, v, Array.from({ length: 16 }, () => [m + (r() * 4 - 2), to + (r() * 9 - 4.5)]), { shape: u => Math.min(1, u * 40) * Math.pow(1 - u, 0.8), ...o }); };
