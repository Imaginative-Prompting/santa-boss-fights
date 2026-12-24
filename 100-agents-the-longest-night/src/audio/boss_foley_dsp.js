// Boss foley, synthesised from nothing: every sound of Saint Nicholas' body, coat, sack and staff.
// Pure functions (no AudioContext): render(name, variant, sampleRate) -> { channels: [Float32Array], loop }.
// Runs in the page, in a worker and in node.

const TAU = Math.PI * 2;
const { sin, cos, exp, tanh, abs, min, max, floor, pow, tan, log, sqrt } = Math;

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const span = (R, a, b) => a + (b - a) * R();
const logspan = (R, a, b) => a * pow(b / a, R());
const hann = (u) => (u <= 0 || u >= 1 ? 0 : 0.5 - 0.5 * cos(TAU * u));
const smooth = (a, b, x) => { const u = max(0, min(1, (x - a) / (b - a))); return u * u * (3 - 2 * u); };

// ---------------------------------------------------------------- noise + filters
function white(n, R) { const b = new Float32Array(n); for (let i = 0; i < n; i++) b[i] = R() * 2 - 1; return b; }
function pink(n, R) {
  const b = new Float32Array(n);
  let p0 = 0, p1 = 0, p2 = 0;
  for (let i = 0; i < n; i++) {
    const w = R() * 2 - 1;
    p0 = 0.99765 * p0 + w * 0.099046; p1 = 0.963 * p1 + w * 0.2965164; p2 = 0.57 * p2 + w * 1.0526913;
    b[i] = (p0 + p1 + p2 + w * 0.1848) * 0.24;
  }
  return b;
}
function brown(n, R) {
  const b = new Float32Array(n); let y = 0;
  for (let i = 0; i < n; i++) { y = y * 0.997 + (R() * 2 - 1) * 0.06; b[i] = y; }
  return b;
}
function coefs(type, f, q, sr, g = 0) {
  f = min(max(f, 8), sr * 0.46);
  const w = (TAU * f) / sr, c = cos(w), al = sin(w) / (2 * q);
  let b0, b1, b2, a0 = 1 + al, a1 = -2 * c, a2 = 1 - al;
  if (type === 'lp') { b1 = 1 - c; b0 = b2 = b1 / 2; }
  else if (type === 'hp') { b1 = -(1 + c); b0 = b2 = -b1 / 2; }
  else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; }
  else { const A = pow(10, g / 40); b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; }
  return [b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0];
}
function filt(b, type, f, q, sr, g) {
  const [b0, b1, b2, a1, a2] = coefs(type, f, q, sr, g);
  let z1 = 0, z2 = 0;
  for (let i = 0; i < b.length; i++) { const x = b[i], y = b0 * x + z1; z1 = b1 * x - a1 * y + z2; z2 = b2 * x - a2 * y; b[i] = y; }
  return b;
}
// swept state-variable filter, cutoff from fAt(seconds)
function sweep(b, sr, fAt, q, mode) {
  let c1 = 0, c2 = 0, a1 = 0, a2 = 0, a3 = 0; const k = 1 / q;
  for (let i = 0; i < b.length; i++) {
    if ((i & 31) === 0) { const g = tan((Math.PI * min(max(fAt(i / sr), 12), sr * 0.45)) / sr); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; }
    const v0 = b[i], v3 = v0 - c2, v1 = a1 * c1 + a2 * v3, v2 = c2 + a2 * c1 + a3 * v3;
    c1 = 2 * v1 - c1; c2 = 2 * v2 - c2;
    b[i] = mode === 'lp' ? v2 : mode === 'bp' ? k * v1 : v0 - k * v1 - v2;
  }
  return b;
}
function env(b, sr, fn) {
  const S = 32; let a = fn(0);
  for (let i = 0; i < b.length; i += S) {
    const e = fn((i + S) / sr), m = min(S, b.length - i), d = (e - a) / S;
    for (let j = 0; j < m; j++) b[i + j] *= a + d * j;
    a = e;
  }
  return b;
}
function add(o, b, g = 1, at = 0) { const n = min(b.length, o.length - at); for (let i = 0; i < n; i++) o[at + i] += b[i] * g; return o; }

// ---------------------------------------------------------------- strike kernels (all add into o)
// body thump: a sine whose pitch falls, overdriven at the start so small speakers hear it too
function thump(o, sr, at, f0, f1, tf, tau, amp, drive = 1.6) {
  const n0 = floor(at * sr), n = min(o.length - n0, floor(tau * 7 * sr)), kf = exp(-1 / (tf * sr)), ka = exp(-1 / (tau * sr)), nm = amp / tanh(drive), atk = 0.0025 * sr;
  let ph = 0, d = f0 - f1, e = 1;
  for (let i = 0; i < n; i++) { ph += (TAU * (f1 + d)) / sr; d *= kf; e *= ka; o[n0 + i] += tanh(sin(ph) * drive * e) * nm * (i < atk ? i / atk : 1); }
}
// struck modes: [freq, decay, amp]
function ring(o, sr, at, modes, amp) {
  const n0 = floor(at * sr);
  for (const [f, tau, a] of modes) {
    if (f > sr * 0.45) continue;
    const r = exp(-1 / (tau * sr)), w = (TAU * f) / sr, c = 2 * r * cos(w), r2 = r * r, n = min(o.length - n0, floor(tau * 7.5 * sr));
    let y1 = 0, y2 = -sin(w) * a * amp;
    for (let i = 0; i < n; i++) { const y = c * y1 - r2 * y2; o[n0 + i] += y; y2 = y1; y1 = y; }
  }
}
// filtered noise hit
function burst(o, sr, R, at, tau, amp, type, f, q = 0.7, atk = 0.001) {
  const [b0, b1, b2, a1, a2] = coefs(type, f, q, sr), n0 = max(0, floor(at * sr)), n = min(o.length - n0, floor((tau * 7 + atk) * sr)), ka = exp(-1 / (tau * sr)), na = max(1, atk * sr);
  let z1 = 0, z2 = 0, e = 1;
  for (let i = 0; i < n; i++) {
    const x = (R() * 2 - 1) * (i < na ? i / na : (e *= ka)), y = b0 * x + z1;
    z1 = b1 * x - a1 * y + z2; z2 = b2 * x - a2 * y; o[n0 + i] += y * amp;
  }
}
// a cloud of tiny fractures: snow, ice, coal, bone, embers. rate/amp are functions of 0..1 over the span
function cloud(o, sr, R, t0, t1, rate, fLo, fHi, tLo, tHi, amp, power = 3) {
  let t = t0;
  while (t < t1) {
    const u = (t - t0) / (t1 - t0);
    t += -log(1 - R() * 0.9999) / max(1, rate(u));
    if (t >= t1) break;
    const f = min(logspan(R, fLo, fHi), sr * 0.42), tau = span(R, tLo, tHi), a = amp(u) * pow(R(), power) * (R() < 0.5 ? -1 : 1);
    const n0 = floor(t * sr), n = min(o.length - n0, floor(tau * 6 * sr)), r = exp(-1 / (tau * sr)), w = (TAU * f) / sr, c = 2 * r * cos(w), r2 = r * r;
    let y1 = 0, y2 = -sin(w) * a;
    for (let i = 0; i < n; i++) { const x = i < 12 ? (R() - 0.5) * a * 0.35 : 0, y = c * y1 - r2 * y2 + x; o[n0 + i] += y; y2 = y1; y1 = y; }
  }
}
// stick-slip: leather, straining wood, bone about to give. pulse rate p0->p1 through resonances
function creak(o, sr, R, t0, dur, p0, p1, res, amp, jit = 0.35, shape = hann) {
  const n0 = floor(t0 * sr), n = min(floor(dur * sr), o.length - n0); if (n <= 0) return;
  const x = new Float32Array(n), kd = exp(-1 / (0.00045 * sr)); let t = 0;
  while (t < n) { const u = t / n, k = floor(t); x[k] += shape(u) * span(R, 0.4, 1); t += (sr / (p0 * pow(p1 / p0, u))) * (1 + (R() - 0.5) * 2 * jit); }
  for (let i = 0, y = 0, z = 0; i < n; i++) { y = y * kd + x[i]; const d = y - z; z = y; x[i] = y * 0.35 + d * 0.65 + (y > 0.02 ? (R() - 0.5) * y * 0.5 : 0); }   // each slip is a small tear, not a click
  for (const [f, q, a] of res) { const y = filt(x.slice(), 'bp', f, q * 1.5, sr); add(o, y, a * amp * sqrt(q) * 2.2, n0); }
}
// cloth: heavy wool. bumps = [[centre, width, level]...]
function cloth(o, sr, R, t0, dur, bumps, bright, amp, flut = 13) {
  const n0 = floor(t0 * sr), n = min(floor(dur * sr), o.length - n0); if (n <= 0) return;
  const p1 = R() * 9, p2 = R() * 9, e = (t) => { let s = 0; for (const [c, w, l] of bumps) s += l * hann((t - c) / w + 0.5); return s * (0.72 + 0.28 * sin(TAU * flut * t * (1 + 0.15 * sin(3 * t + p1)) + p2)); };
  const lo = env(filt(pink(n, R), 'bp', 330 * bright, 0.7, sr), sr, e), hi = env(filt(white(n, R), 'bp', 1900 * bright, 0.55, sr), sr, (t) => pow(e(t), 1.5));
  add(o, lo, amp * 1.5, n0); add(o, hi, amp * 0.16, n0);
}

// ---------------------------------------------------------------- materials
const BAR = [1, 2.756, 5.404, 8.933, 13.344, 18.638, 24.81];                  // free iron bar
function iron(R, base, len, bright = 1) {                                      // the crozier: long, beating, dark
  const m = [];
  BAR.forEach((k, i) => { const f = base * k * (1 + (R() - 0.5) * 0.004), a = pow(0.72, i) * (i ? pow(bright, i * 0.5) : 0.55) * span(R, 0.6, 1); m.push([f, (len / (1 + i * 0.55)) * span(R, 0.8, 1.1), a], [f * (1 + span(R, 0.002, 0.006)), (len / (1 + i * 0.7)) * 0.8, a * 0.6]); });
  m.push([base * 3.62, len * 0.3, 0.3], [base * 7.1, len * 0.2, 0.24 * bright]);
  return m;
}
function bell(o, sr, R, at, base, amp) {                                       // one sleigh bell: the pellet rattles inside the shell
  const hits = 2 + floor(R() * 3); let t = at, g = amp;
  const m = [1, 1.32, 1.71, 2.23, 2.69, 3.4].map((k, i) => [base * k * span(R, 0.992, 1.008), span(R, 0.05, 0.17) / (1 + i * 0.35), pow(0.74, i) * span(R, 0.5, 1)]);
  for (let h = 0; h < hits; h++) { ring(o, sr, t, m, g); burst(o, sr, R, t, 0.0014, g * 0.6, 'hp', 5200); t += span(R, 0.011, 0.042); g *= span(R, 0.35, 0.8); }
}
const BELLS = [2210, 2480, 2790, 3130, 3510, 3720, 4180];
function bells(o, sr, R, at, count, spread, amp) { for (let i = 0; i < count; i++) bell(o, sr, R, at + R() * R() * spread, BELLS[floor(R() * BELLS.length)] * span(R, 0.985, 1.015), amp * span(R, 0.35, 1)); }

function snow(o, sr, R, t0, dur, amp, size = 1) {                               // a boot (or a body) pressing cold snow together
  const lo = 520 / size, hi = 5200 / sqrt(size);
  cloud(o, sr, R, t0, t0 + dur, (u) => 1500 * (1 - 0.75 * u), lo, hi, 0.0005, 0.0024, (u) => amp * 1.5 * hann(pow(u, 0.55)), 3.2);
  const b = env(filt(filt(white(floor(dur * sr), R), 'bp', 1500 / size, 0.6, sr), 'lp', 5200, 0.7, sr), sr, (t) => { const u = t / dur; return hann(pow(u, 0.5)) * (0.55 + 0.45 * sin(u * 61 + R() * 1.4)); });
  add(o, b, amp * 0.5, floor(t0 * sr));
  creak(o, sr, R, t0 + dur * 0.15, dur * 0.7, 210 / size, 120 / size, [[430 / size, 5, 0.7], [980 / size, 6, 0.6], [1850 / size, 5, 0.3]], amp * 0.55, 0.22);
}
function clatter(o, sr, R, t0, t1, count, amp) {                               // toys knocking about inside burlap: wood, tin, one glass eye
  for (let i = 0; i < count; i++) {
    const u = pow(R(), 1.5), t = t0 + (t1 - t0) * u, f = logspan(R, 240, 1500), k = R(), g = amp * span(R, 0.25, 1) * (1 - 0.6 * u);
    const m = k < 0.6 ? [[f, 0.018, 1], [f * 2.61, 0.009, 0.5], [f * 4.3, 0.005, 0.25]] : [[f * 1.5, 0.07, 0.6], [f * 3.1, 0.05, 0.4], [f * 5.2, 0.03, 0.25]];
    ring(o, sr, t, m, g); burst(o, sr, R, t, 0.003, g * 0.5, 'lp', 1800);
  }
}
function debris(o, sr, R, t0, t1, amp) {                                       // clods raining back down: soft pats, now and then a chip of ice
  let t = t0;
  while (t < t1) {
    const u = (t - t0) / (t1 - t0); t += -log(1 - R() * 0.9999) / (110 * (1 - u) * (1 - u) + 5); if (t >= t1) break;
    const g = amp * pow(R(), 1.8) * (1 - 0.75 * u);
    burst(o, sr, R, t, span(R, 0.005, 0.019), g * 2.1, 'bp', logspan(R, 240, 1700), 0.7, 0.0015);
    if (R() < 0.22) { const f = logspan(R, 2100, 6200); ring(o, sr, t, [[f, 0.006, 1], [f * 1.47, 0.004, 0.6]], g * 0.3); }
  }
}
const at = (sec, sr) => new Float32Array(floor(sec * sr));

// make the end run into the beginning
function loopify(b, sr, xf) {
  const k = floor(xf * sr), n = b.length - k, o = b.slice(0, n);
  for (let i = 0; i < k; i++) { const u = i / k; o[i] = b[i] * sqrt(u) + b[n + i] * sqrt(1 - u); }
  return o;
}

function ignite(sr, R, T, d) {
  const L = at(d, sr), Rr = at(d, sr), m = at(d, sr), n = m.length;
  thump(m, sr, T, 118, 25, 0.12, 0.5, 1.4, 3.2); thump(m, sr, T + 0.004, 250, 82, 0.04, 0.12, 0.8, 2.4); burst(m, sr, R, T, 0.1, 1.3, 'lp', 1100, 0.8, 0.006);
  for (const o of [L, Rr]) {
    const p = R() * 6;
    add(o, m, 1); add(o, env(sweep(white(n, R), sr, (t) => 240 + 2700 * pow(min(1, t / T), 2.6), 1.6, 'bp'), sr, (t) => (t < T ? 0.12 * smooth(0, 0.06, t) + 0.88 * pow(t / T, 2.8) : max(0, 1 - (t - T) / 0.02))), 1.1);
    add(o, env(sweep(pink(n, R), sr, (t) => (t < T ? 80 : 300 + 4900 * exp(-(t - T) / 0.42)), 0.8, 'lp'), sr, (t) => smooth(T, T + 0.03, t) * (exp(-max(0, t - T) / 0.75) + 0.05) * (1 - smooth(d - 0.8, d, t)) * (0.78 + 0.22 * sin(TAU * 7.3 * t + p + 2 * sin(4 * t)))), 3.2);
    cloud(o, sr, R, T + 0.1, d - 0.15, (u) => 70 * (1 - u) + 8, 900, 5600, 0.0006, 0.004, (u) => 0.6 * (1 - 0.6 * u), 3.4);
  }
  return [L, Rr];
}

// ---------------------------------------------------------------- the sounds.  v: variants, peak: linear, loop
export const SPEC = {
  // a very old, very heavy man in packed snow
  bossStep: { v: 6, peak: 0.6, render(sr, R, v) {
    const o = at(0.95, sr), k = 1 + (v % 3) * 0.05;
    burst(o, sr, R, 0.004, 0.03, 0.55, 'lp', 420, 0.9, 0.004);
    thump(o, sr, 0.012, 104 * k, 38 * k, 0.03, 0.085, 0.95, 2.4); thump(o, sr, 0.014, 210 * k, 92, 0.018, 0.035, 0.42, 2);
    snow(o, sr, R, 0, 0.2, 0.62, 1.45); snow(o, sr, R, 0.15 + R() * 0.03, 0.26, 0.5, 1.3);
    thump(o, sr, 0.165, 70, 36, 0.03, 0.06, 0.34, 1.4);
    creak(o, sr, R, 0.4, 0.26, 46, 74, [[310, 6, 0.6], [720, 7, 0.5], [1380, 6, 0.22]], 0.2);
    cloth(o, sr, R, 0.05, 0.7, [[0.2, 0.36, 0.7], [0.45, 0.34, 0.5]], 0.85, 0.2);
    return [o];
  } },
  // running, stomping, lunging: the ground answers
  bossStepHeavy: { v: 4, peak: 0.8, render(sr, R) {
    const o = at(1.15, sr);
    burst(o, sr, R, 0.002, 0.045, 0.9, 'lp', 520, 0.9, 0.002); burst(o, sr, R, 0.002, 0.007, 0.5, 'hp', 2200);
    thump(o, sr, 0.004, 128, 31, 0.045, 0.15, 1.15, 3); thump(o, sr, 0.004, 260, 105, 0.02, 0.045, 0.55, 2.2);
    cloud(o, sr, R, 0.002, 0.075, () => 700, 900, 5200, 0.0008, 0.005, (u) => 0.8 * (1 - u), 2.6);
    snow(o, sr, R, 0.0, 0.27, 0.95, 1.35);
    debris(o, sr, R, 0.13, 0.85, 0.32);
    return [o];
  } },
  // twenty kilos of wet red velvet
  bossCoat: { v: 5, peak: 0.36, render(sr, R) {
    const d = span(R, 0.55, 0.8), o = at(d, sr);
    cloth(o, sr, R, 0, d, [[d * 0.32, d * 0.55, 0.9], [d * 0.68, d * 0.5, span(R, 0.35, 0.8)]], span(R, 0.85, 1.15), 0.9);
    thump(o, sr, d * span(R, 0.4, 0.6), 96, 58, 0.02, 0.028, 0.22, 1.2);
    return [o];
  } },
  bossCoatSpin: { v: 3, peak: 0.55, render(sr, R) {
    const d = 1.15, o = at(d, sr), n = o.length, ph = R() * 6;
    const e = (t) => pow(hann(pow(t / d, 0.8)), 1.3) * (0.68 + 0.32 * sin(TAU * (11 + 7 * t) * t + ph));
    add(o, env(sweep(pink(n, R), sr, (t) => 210 + 760 * hann(t / d), 1.1, 'bp'), sr, e), 1.7);
    add(o, env(filt(white(n, R), 'bp', 2100, 0.6, sr), sr, (t) => pow(e(t), 2)), 0.2);
    for (let i = 0; i < 5; i++) thump(o, sr, 0.2 + i * 0.145 + R() * 0.03, 104, 56, 0.015, 0.03, 0.26 * (0.5 + 0.5 * hann(i / 5 + 0.1)), 1.3);
    burst(o, sr, R, d * 0.8, 0.02, 0.35, 'bp', 700, 0.8, 0.004);
    return [o];
  } },
  // the iron staff, dragged behind him on purpose
  crozierDrag: { v: 1, peak: 0.42, loop: true, render(sr, R) {
    const d = 3.6, xf = 0.5, n = floor((d + xf) * sr), o = new Float32Array(n), x = white(n, R);
    let lv = 0.5, tg = 0.5, nx = 0;
    for (let i = 0; i < n; i++) { if (i >= nx) { tg = 0.18 + 0.82 * pow(R(), 1.6); nx = i + span(R, 0.03, 0.19) * sr; } lv += (tg - lv) * 0.0011; x[i] *= lv; }
    for (const [f, q, a] of [[312, 24, 0.8], [861, 40, 0.7], [1688, 55, 0.62], [2794, 60, 0.42], [4170, 60, 0.28], [5830, 50, 0.16]]) add(o, filt(x.slice(), 'bp', f, q, sr), a * sqrt(q) * 0.55);
    add(o, filt(x.slice(), 'bp', 1350, 0.6, sr), 0.42); add(o, filt(x.slice(), 'lp', 150, 0.8, sr), 1.4);
    cloud(o, sr, R, 0, d + xf - 0.02, () => 190, 700, 4800, 0.0006, 0.003, () => 0.5, 3);
    return [loopify(filt(o, 'hp', 45, 0.7, sr), sr, xf)];
  } },
  // butt of the staff into frozen ground: the bishop's full stop
  crozierPlant: { v: 3, peak: 0.72, render(sr, R) {
    const o = at(2.4, sr);
    thump(o, sr, 0.002, 150, 52, 0.02, 0.07, 1, 2.6); burst(o, sr, R, 0, 0.012, 0.7, 'lp', 1500, 0.8);
    ring(o, sr, 0.001, iron(R, 143, 0.85, 1), 0.34);
    cloud(o, sr, R, 0.001, 0.09, () => 520, 1100, 6200, 0.0006, 0.004, (u) => 0.6 * (1 - u), 2.6);
    debris(o, sr, R, 0.08, 0.5, 0.16);
    return [o];
  } },
  crozierLift: { v: 3, peak: 0.3, render(sr, R) {
    const o = at(1.3, sr);
    creak(o, sr, R, 0, 0.24, 60, 110, [[420, 6, 0.6], [900, 7, 0.5], [1700, 6, 0.25]], 0.4);
    ring(o, sr, 0.06, iron(R, 143, 0.5, 0.7), 0.14); cloud(o, sr, R, 0.02, 0.16, () => 260, 1200, 5200, 0.0006, 0.002, () => 0.22, 3);
    cloth(o, sr, R, 0, 0.5, [[0.2, 0.36, 0.7]], 1.1, 0.3);
    return [o];
  } },
  // iron falls on ice: one clang, the prop calls it for every bounce
  crozierDrop: { v: 4, peak: 0.72, render(sr, R, v) {
    const o = at(2.0, sr);
    ring(o, sr, 0.002, iron(R, 143 * (1 + v * 0.004), 0.8, 1.12), 0.42); burst(o, sr, R, 0.001, 0.006, 0.8, 'bp', 2100, 0.7); thump(o, sr, 0.001, 150, 66, 0.015, 0.04, 0.7, 2);
    cloud(o, sr, R, 0.001, 0.07, () => 320, 1500, 6500, 0.0006, 0.003, (u) => 0.45 * (1 - u), 3);
    ring(o, sr, 0.055 + 0.03 * R(), iron(R, 143, 0.5, 1.2), 0.12); // the chatter of the other end
    return [o];
  } },
  // sugar and iron run together again, white hot
  crozierMend: { v: 1, peak: 0.6, render(sr, R) {
    const d = 2.2, o = at(d, sr), n = o.length;
    add(o, env(filt(white(n, R), 'bp', 5200, 0.7, sr), sr, (t) => hann(pow(t / d, 0.7)) * (0.6 + 0.4 * sin(TAU * 9 * t))), 0.6); cloud(o, sr, R, 0.05, 1.9, (u) => 260 * hann(u) + 6, 900, 5200, 0.0008, 0.005, () => 0.5, 3);
    add(o, env(sweep(pink(n, R), sr, (t) => 200 + 900 * (t / d), 2, 'bp'), sr, (t) => hann(t / d)), 1.4); ring(o, sr, 1.55, iron(R, 143, 0.6, 0.9), 0.22);
    return [o];
  } },
  // the sack. it is far too heavy, and not all of it is toys
  sackDrag: { v: 1, peak: 0.4, loop: true, render(sr, R) {
    const d = 3.4, xf = 0.5, n = floor((d + xf) * sr), o = new Float32Array(n), x = pink(n, R), p = R() * 6;
    env(x, sr, (t) => 0.5 + 0.28 * sin(TAU * 0.59 * t + p) + 0.22 * sin(TAU * 1.76 * t + p * 2));
    add(o, filt(x.slice(), 'bp', 170, 0.8, sr), 2.1); add(o, filt(x.slice(), 'bp', 640, 0.7, sr), 0.95); add(o, filt(x, 'bp', 2300, 0.6, sr), 0.25);
    cloud(o, sr, R, 0, d + xf - 0.02, () => 150, 420, 2600, 0.0008, 0.003, () => 0.32, 3);
    for (let i = 0; i < 9; i++) clatter(o, sr, R, 0.05 + R() * (d - 0.2), 0.1 + R() * (d - 0.1), 2, 0.16);
    return [loopify(filt(filt(o, 'lp', 4200, 0.7, sr), 'hp', 45, 0.7, sr), sr, xf)];
  } },
  sackSwing: { v: 3, peak: 0.55, render(sr, R) {
    const d = 0.95, o = at(d, sr), n = o.length, c = 0.4;
    add(o, env(sweep(pink(n, R), sr, (t) => 90 + 420 * hann(t / d), 1, 'bp'), sr, (t) => pow(hann(t / d), 1.6)), 2.3);
    add(o, env(filt(white(n, R), 'bp', 1100, 0.7, sr), sr, (t) => pow(hann(t / d), 3)), 0.16);
    clatter(o, sr, R, 0.03, 0.2, 5, 0.2); clatter(o, sr, R, c, d - 0.12, 9, 0.28);
    creak(o, sr, R, 0.02, 0.3, 70, 130, [[260, 5, 0.6], [640, 6, 0.5]], 0.3);
    return [o];
  } },
  sackThud: { v: 4, peak: 0.85, render(sr, R, v) {
    const o = at(1.7, sr);
    thump(o, sr, 0.002, 118, 33, 0.04, 0.16, 1.15, 2.8); thump(o, sr, 0.003, 235, 96, 0.02, 0.05, 0.6, 2);
    burst(o, sr, R, 0, 0.035, 1.1, 'lp', 1100, 0.8, 0.002); snow(o, sr, R, 0.004, 0.24, 0.55, 1.6);
    clatter(o, sr, R, 0.012, 0.42, 20, 0.42); bells(o, sr, R, 0.03, 3, 0.2, 0.07);
    if (v % 2) { let t = span(R, 0.42, 0.55); for (const s of [0, 3, 7, 2]) { ring(o, sr, t, [[1046.5 * pow(2, s / 12), 0.26, 1], [1046.5 * pow(2, s / 12) * 3.01, 0.06, 0.3], [1046.5 * pow(2, s / 12) * 5.9, 0.03, 0.12]], 0.05); t += span(R, 0.13, 0.21) * (1 + s * 0.02); } } // a music box in there is still trying
    debris(o, sr, R, 0.15, 0.8, 0.16);
    return [o];
  } },
  // something in the sack wants out
  sackStruggle: { v: 4, peak: 0.34, render(sr, R, v) {
    const o = at(1.0, sr); let t = 0.02;
    for (let i = 0; i < 3 + (v % 3); i++) { thump(o, sr, t, span(R, 150, 210), 80, 0.02, 0.035, span(R, 0.4, 0.9), 1.5); burst(o, sr, R, t, 0.02, 0.5, 'lp', 700, 0.8, 0.003); t += span(R, 0.09, 0.24); }
    cloth(o, sr, R, 0, 0.95, [[0.2, 0.3, 0.8], [0.5, 0.35, 0.6], [0.78, 0.25, 0.4]], 1.25, 0.6, 17);
    const s = new Float32Array(o.length); // a small voice through thick cloth
    creak(s, sr, R, span(R, 0.15, 0.3), 0.38, 262 * (1 + v * 0.07), 330, [[540, 5, 0.9], [1150, 7, 0.35]], 0.5, 0.02);
    add(o, filt(s, 'lp', 900, 0.8, sr), 0.6); clatter(o, sr, R, 0.1, 0.8, 4, 0.16);
    return [o];
  } },
  // three iron bells tied to the neck of the sack: cattle, not Christmas
  sackBells: { v: 4, peak: 0.4, render(sr, R) {
    const o = at(0.9, sr);
    for (let i = 0; i < 3 + floor(R() * 3); i++) { const f = [622, 784, 932][floor(R() * 3)] * span(R, 0.985, 1.015), t = 0.002 + i * span(R, 0.03, 0.12), g = pow(0.72, i); ring(o, sr, t, [[f, 0.12, 1], [f * 1.504, 0.09, 0.8], [f * 2.31, 0.06, 0.55], [f * 3.42, 0.035, 0.35], [f * 4.9, 0.02, 0.2]], 0.5 * g); burst(o, sr, R, t, 0.003, 0.5 * g, 'bp', 2400, 0.8); }
    return [o];
  } },
  // it tears open for good, and everything he ever took goes up at once
  sackBurst: { v: 1, peak: 0.85, render(sr, R) {
    const d = 5.6, m = at(d, sr);
    cloud(m, sr, R, 0, 0.7, (u) => 500 + 2200 * u, 700, 5200, 0.0006, 0.004, (u) => 0.4 + 0.7 * u, 2.4); add(m, env(sweep(white(floor(0.75 * sr), R), sr, (t) => 900 + 2600 * (t / 0.7), 1.4, 'bp'), sr, (t) => 0.7 * pow(t / 0.72, 1.6) * (t < 0.72 ? 0.6 + 0.4 * sin(t * t * 420) : 0)), 1);   // seams going, faster and faster
    const T = 0.72; thump(m, sr, T, 120, 40, 0.06, 0.18, 0.9, 2.4); burst(m, sr, R, T, 0.05, 1, 'lp', 1200, 0.8, 0.002); clatter(m, sr, R, T, T + 1.7, 46, 0.42); bells(m, sr, R, T, 10, 0.5, 0.16);
    const mk = (c) => { const o = m.slice(), n = o.length; add(o, env(sweep(pink(n, R), sr, (t) => 260 + 3800 * smooth(T, d, t), 1.3, 'bp'), sr, (t) => smooth(T, T + 0.5, t) * (1 - smooth(T + 1.4, d, t)) * (0.8 + 0.2 * sin(TAU * 1.1 * t + c * 2))), 1.8); cloud(o, sr, R, T + 0.2, d - 0.4, (u) => 90 * (1 - u) + 6, 2200, 7200, 0.004, 0.03, (u) => 0.16 * (1 - u), 2); return o; };
    return [mk(0), mk(1)];
  } },
  // the bells on his belt. you learn to listen for them
  bossBells: { v: 6, peak: 0.3, render(sr, R) { const o = at(0.75, sr); bells(o, sr, R, 0.002, 7, 0.09, 0.4); bells(o, sr, R, 0.13, 4, 0.12, 0.2); return [o]; } },
  bossBellsHard: { v: 4, peak: 0.48, render(sr, R) { const o = at(1.2, sr); for (let i = 0; i < 4; i++) bells(o, sr, R, 0.002 + i * 0.085 + R() * 0.02, 8 - i, 0.05, 0.5 * pow(0.72, i)); return [o]; } },
  bossBelt: { v: 4, peak: 0.26, render(sr, R) {
    const o = at(0.6, sr); const d = span(R, 0.3, 0.5), a = span(R, 80, 120), b = span(R, 150, 260); creak(o, sr, R, 0.01, d, R() < 0.5 ? a : b, R() < 0.5 ? b : a, [[290, 7, 0.8], [660, 10, 0.8], [1240, 11, 0.45], [2300, 8, 0.14]], 0.8, 0.12); creak(o, sr, R, 0.05, d * 0.8, 41, 63, [[240, 6, 0.6], [520, 7, 0.4]], 0.4, 0.4); return [o];
  } },
  bossJump: { v: 2, peak: 0.75, render(sr, R) {
    const o = at(1.25, sr), n = o.length;
    creak(o, sr, R, 0, 0.2, 40, 120, [[290, 6, 0.8], [700, 8, 0.6]], 0.45);
    thump(o, sr, 0.17, 120, 34, 0.04, 0.13, 1, 2.6); burst(o, sr, R, 0.17, 0.05, 0.8, 'lp', 900, 0.8, 0.003); snow(o, sr, R, 0.16, 0.3, 0.9, 1.4);
    add(o, env(sweep(pink(n, R), sr, (t) => 160 + 1100 * smooth(0.17, 0.75, t), 1, 'bp'), sr, (t) => smooth(0.15, 0.32, t) * (1 - smooth(0.4, 1.2, t)) * (0.75 + 0.25 * sin(t * 88))), 1.5);
    bells(o, sr, R, 0.19, 8, 0.12, 0.22); debris(o, sr, R, 0.35, 1.1, 0.22);
    return [o];
  } },
  // four metres of saint, coming down
  bossLand: { v: 2, peak: 0.95, render(sr, R) {
    const d = 3.0, L = at(d, sr), Rr = at(d, sr), m = at(d, sr), n = m.length;
    thump(m, sr, 0.001, 150, 25, 0.07, 0.34, 1.5, 3.6); thump(m, sr, 0.001, 310, 88, 0.025, 0.07, 0.8, 2.6);
    burst(m, sr, R, 0, 0.07, 1.4, 'lp', 700, 0.8, 0.001); burst(m, sr, R, 0, 0.006, 0.9, 'hp', 2400);
    cloud(m, sr, R, 0, 0.13, () => 1100, 700, 5600, 0.001, 0.008, (u) => 1.1 * (1 - u), 2.4);
    bells(m, sr, R, 0.02, 10, 0.16, 0.2); ring(m, sr, 0.004, iron(R, 143, 0.7, 0.8), 0.1);
    for (const o of [L, Rr]) {
      add(o, m, 1);
      add(o, env(sweep(white(n, R), sr, (t) => 380 + 6200 * exp(-t / 0.22), 0.7, 'lp'), sr, (t) => smooth(0, 0.012, t) * exp(-t / 0.3)), 0.62);
      add(o, env(filt(brown(n, R), 'lp', 120, 0.8, sr), sr, (t) => smooth(0, 0.05, t) * exp(-t / 0.7)), 1.5);
      debris(o, sr, R, 0.28, 2.3, 0.42);
    }
    return [L, Rr];
  } },
  // stagger: he goes down on one knee, and hates it
  bossKnee: { v: 2, peak: 0.85, render(sr, R) {
    const o = at(1.9, sr);
    thump(o, sr, 0.003, 132, 34, 0.04, 0.15, 1.15, 2.8); burst(o, sr, R, 0, 0.045, 1, 'lp', 650, 0.8, 0.002); snow(o, sr, R, 0.002, 0.3, 0.9, 1.6);
    cloth(o, sr, R, 0.02, 0.8, [[0.12, 0.3, 1], [0.42, 0.4, 0.6]], 0.8, 0.7); bells(o, sr, R, 0.015, 9, 0.14, 0.26); bells(o, sr, R, 0.3, 5, 0.2, 0.12);
    ring(o, sr, 0.19, iron(R, 143, 0.8, 0.9), 0.17); thump(o, sr, 0.19, 160, 60, 0.02, 0.06, 0.6, 2.2); burst(o, sr, R, 0.19, 0.008, 0.45, 'lp', 1900);
    creak(o, sr, R, 0.55, 0.5, 34, 60, [[290, 6, 0.8], [660, 8, 0.6]], 0.3); debris(o, sr, R, 0.2, 1, 0.2);
    return [o];
  } },
  // phase two ------------------------------------------------------------------------------------
  coalBite: { v: 3, peak: 0.8, render(sr, R) {                                     // stone breaking between old teeth
    const o = at(0.75, sr), x = at(0.75, sr);
    [[0.003, 1, 0.075], [0.15 + R() * 0.02, 0.62, 0.05], [0.25 + R() * 0.03, 0.5, 0.06], [0.37 + R() * 0.03, 0.3, 0.07]].forEach(([t, g, w]) => {
      ring(x, sr, t, [[span(R, 560, 660), 0.012, 1], [span(R, 1350, 1600), 0.009, 0.9], [span(R, 2600, 3000), 0.006, 0.6]], 1.2 * g);
      cloud(x, sr, R, t, t + w, (u) => 1100 * (1 - 0.7 * u), 480, 4600, 0.0008, 0.006, (u) => 1.6 * g * (1 - 0.7 * u), 2); burst(x, sr, R, t, 0.004, 0.9 * g, 'hp', 1400);
      thump(o, sr, t, 230, 110, 0.015, 0.03, 0.55 * g, 2);
    });
    cloud(x, sr, R, 0.45, 0.68, (u) => 160 * (1 - u) + 5, 700, 3800, 0.0008, 0.003, () => 0.35, 3);
    add(o, x, 0.6); add(o, filt(x.slice(), 'bp', 820, 2.4, sr), 1.5); // the hollow of the mouth around it
    return [o];
  } },
  swallow: { v: 1, peak: 0.5, render(sr, R) {
    const o = at(0.7, sr), n = o.length;
    thump(o, sr, 0.02, 92, 168, 0.05, 0.045, 0.8, 1.4); thump(o, sr, 0.17, 190, 62, 0.05, 0.07, 1, 1.8);
    add(o, env(sweep(pink(n, R), sr, (t) => 900 - 640 * smooth(0, 0.3, t), 3, 'bp'), sr, (t) => 0.7 * hann(t / 0.2) + hann((t - 0.13) / 0.28)), 0.9); burst(o, sr, R, 0.165, 0.004, 0.5, 'bp', 1300, 1.5);
    return [o];
  } },
  // four hundred candles go out in one breath, and nothing is left
  p2Dark: { v: 1, peak: 0.6, render(sr, R) {
    const d = 2.2, mk = () => { const o = at(d, sr), n = o.length;
      add(o, env(sweep(white(n, R), sr, (t) => 380 + 2600 * exp(-t / 0.2), 0.8, 'bp'), sr, (t) => smooth(0, 0.05, t) * exp(-t / 0.2)), 1.5);
      cloud(o, sr, R, 0.0, 0.42, (u) => 260 * (1 - u) + 20, 1500, 6500, 0.002, 0.009, (u) => 0.32 * (1 - 0.5 * u), 2.4);
      add(o, env(filt(white(n, R), 'bp', 6200, 0.8, sr), sr, (t) => 0.16 * smooth(0.05, 0.25, t) * exp(-max(0, t - 0.25) / 0.45)), 1); return o; };
    const L = mk(), Rr = mk(); for (const o of [L, Rr]) { thump(o, sr, 0.02, 130, 27, 0.2, 0.42, 1, 1.8); thump(o, sr, 0.02, 260, 110, 0.05, 0.07, 0.4, 1.6); }
    return [L, Rr];
  } },
  // two bones that were never there before, on their way out
  boneStrain: { v: 1, peak: 0.6, render(sr, R) {
    const d = 1.12, o = at(d, sr), res = [[230, 7, 0.8], [560, 9, 0.9], [1240, 9, 0.6], [2300, 7, 0.3]];
    creak(o, sr, R, 0, 1.05, 26, 230, res, 3.2, 0.22, (u) => 0.12 + 0.88 * pow(u, 1.3)); cloud(o, sr, R, 0.15, 1.04, (u) => 10 + 150 * u * u, 380, 2600, 0.002, 0.008, (u) => 0.45 * u, 1.6);
    return [o];
  } },
  antlerBurst: { v: 1, peak: 0.95, render(sr, R) {
    const d = 1.9, o = at(d, sr), n = o.length, res = [[230, 7, 0.8], [560, 9, 0.9], [1240, 9, 0.6], [2300, 7, 0.3]];
    [0, 0.04, 0.066, 0.12, 0.17, 0.2, 0.26, 0.31, 0.42, 0.58, 0.83].forEach((s, i) => {
      const t = 0.002 + s + (i ? R() * 0.014 : 0), g = pow(0.85, i) * span(R, 0.7, 1), f = logspan(R, 330, 760);
      ring(o, sr, t, [[f, 0.026, 1], [f * 2.32, 0.017, 0.8], [f * 4.1, 0.01, 0.6], [f * 6.7, 0.006, 0.35]], 1.15 * g); burst(o, sr, R, t, 0.005, 1.3 * g, 'hp', 1500); burst(o, sr, R, t, 0.022, 0.7 * g, 'lp', 1300);
    });
    thump(o, sr, 0.002, 135, 27, 0.06, 0.26, 1.15, 3); thump(o, sr, 0.002, 270, 90, 0.03, 0.07, 0.6, 2.4);
    add(o, env(sweep(white(n, R), sr, (t) => 500 + 2600 * exp(-t / 0.2), 1.2, 'bp'), sr, (t) => smooth(0, 0.01, t) * exp(-t / 0.17) * (0.6 + 0.4 * sin(t * 190))), 1);  // wet
    creak(o, sr, R, 0.1, 0.42, 150, 60, res, 0.9, 0.3, (u) => 1 - 0.6 * u); creak(o, sr, R, 0.55, 1.0, 60, 20, res, 0.5, 0.35);                                        // branches, growing
    return [o];
  } },
  // the coal takes. first the air goes in, then everything comes out
  p2Ignite: { v: 1, peak: 0.95, render: (sr, R) => ignite(sr, R, 1.3, 4.6) },
  p2IgniteShort: { v: 1, peak: 0.95, render: (sr, R) => ignite(sr, R, 0.4, 3.2) },
  // his body as a furnace: loops for all of phase two
  p2Body: { v: 1, peak: 0.42, loop: true, render(sr, R) {
    const d = 5.2, xf = 0.8, n = floor((d + xf) * sr);
    return [0, 1].map(() => {
      const o = new Float32Array(n); let a = 0.6, tg = 0.6, nx = 0; const am = new Float32Array(n);
      for (let i = 0; i < n; i++) { if (i >= nx) { tg = 0.32 + 0.68 * R(); nx = i + span(R, 0.05, 0.16) * sr; } a += (tg - a) * 0.0006; am[i] = a; }
      const lo = filt(filt(brown(n, R), 'lp', 170, 0.8, sr), 'hp', 34, 0.7, sr), mid = filt(pink(n, R), 'bp', 460, 0.55, sr), up = filt(pink(n, R), 'bp', 1150, 0.7, sr), hi = filt(white(n, R), 'hp', 4200, 0.7, sr);
      for (let i = 0; i < n; i++) o[i] = am[i] * (lo[i] * 1.5 + mid[i] * 1.7 * am[i] + up[i] * 0.85 * am[i] * am[i] + hi[i] * 0.045 * am[i]);
      cloud(o, sr, R, 0, d + xf - 0.03, () => 13, 700, 5200, 0.0006, 0.005, () => 0.95, 4); cloud(o, sr, R, 0, d + xf - 0.03, () => 60, 1800, 7000, 0.0003, 0.0012, () => 0.2, 3);
      return loopify(o, sr, xf);
    });
  } },
  // every step he takes now melts the snow to the stone
  p2StepSizzle: { v: 5, peak: 0.42, render(sr, R) {
    const d = 1.35, o = at(d, sr), n = o.length, w = white(n, R); let a = 0.5, tg = 0.5, nx = 0;
    for (let i = 0; i < n; i++) { if (i >= nx) { tg = 0.25 + 0.75 * R(); nx = i + span(R, 0.004, 0.022) * sr; } a += (tg - a) * 0.006; w[i] *= a; }
    env(w, sr, (t) => smooth(0, 0.03, t) * exp(-t / span(R, 0.27, 0.29)));
    add(o, filt(w.slice(), 'bp', 5600, 0.6, sr), 1); add(o, filt(w, 'bp', 2300, 1.2, sr), 0.6);
    cloud(o, sr, R, 0.02, 1.1, (u) => 260 * (1 - u) + 6, 900, 4200, 0.0008, 0.004, (u) => 0.5 * (1 - u), 3);
    return [o];
  } },
  p2Breath: { v: 2, peak: 0.5, render(sr, R) { // bellows
    const d = 1.9, o = at(d, sr), n = o.length, c = 0.72;
    const e = (t) => (t < c ? 0.42 * pow(hann(t / (c * 1.15)), 1.2) : pow(hann(pow((t - c) / (d - c), 0.6)), 1.1)), p = R() * 6;
    add(o, env(sweep(pink(n, R), sr, (t) => (t < c ? 520 + 700 * (t / c) : 900 - 560 * ((t - c) / (d - c))), 1.5, 'bp'), sr, (t) => e(t) * (0.8 + 0.2 * sin(TAU * 21 * t + p))), 2.2);
    add(o, env(filt(brown(n, R), 'lp', 200, 0.8, sr), sr, (t) => (t > c ? e(t) : 0) * (0.7 + 0.3 * sin(TAU * 9 * t))), 2);
    cloud(o, sr, R, c, d - 0.1, (u) => 40 * (1 - u) + 4, 1100, 5200, 0.0006, 0.003, () => 0.4, 3.4);
    return [o];
  } },
  // he is above you, and there is no chimney
  chimneyRumble: { v: 1, peak: 0.7, render(sr, R) {
    const d = 1.9, L = at(d, sr), Rr = at(d, sr), n = L.length;
    for (const o of [L, Rr]) {
      const p = R() * 6;
      add(o, env(filt(brown(n, R), 'lp', 150, 0.9, sr), sr, (t) => pow(t / d, 1.4) * (0.7 + 0.3 * sin(TAU * (8 + 7 * t) * t + p)) * (1 - smooth(d - 0.05, d, t))), 3.4);
      add(o, env(sweep(pink(n, R), sr, (t) => 220 + 1500 * pow(t / d, 2.4), 1.3, 'bp'), sr, (t) => pow(t / d, 2.2) * (1 - smooth(d - 0.04, d, t))), 1.9);
      cloud(o, sr, R, 0.05, d - 0.03, (u) => 26 + 210 * u * u, 260, 2300, 0.002, 0.011, (u) => 0.25 + 0.7 * u, 2.6);
    }
    for (let i = 0; i < 5; i++) { const t = 0.2 + i * 0.31 + R() * 0.08; thump(L, sr, t, 130, 62, 0.02, 0.05, 0.35 + i * 0.1, 2); thump(Rr, sr, t, 130, 62, 0.02, 0.05, 0.35 + i * 0.1, 2); }
    return [L, Rr];
  } },
  // a hand the size of a shovel closes around cold iron
  crozierGrip: { v: 2, peak: 0.5, render(sr, R) {
    const o = at(1.2, sr);
    creak(o, sr, R, 0, 0.42, 44, 96, [[300, 6, 0.8], [700, 8, 0.7], [1380, 8, 0.4]], 0.9, 0.3); burst(o, sr, R, 0.05, 0.02, 0.5, 'lp', 900, 0.8, 0.004); ring(o, sr, 0.05, iron(R, 143, 0.45, 0.8), 0.16);
    cloth(o, sr, R, 0, 0.6, [[0.2, 0.4, 0.8]], 1, 0.4); bells(o, sr, R, 0.1, 3, 0.15, 0.08);
    return [o];
  } },
  // the star off the tree: thrown, answered, turning
  'star.throw': { v: 2, peak: 0.6, render(sr, R) {
    const d = 1.1, o = at(d, sr), n = o.length;
    add(o, env(sweep(pink(n, R), sr, (t) => 500 + 2600 * hann(t / 0.6), 1.2, 'bp'), sr, (t) => hann(pow(min(1, t / 0.7), 0.6)) * (0.6 + 0.4 * sin(TAU * 15 * t))), 1.8);
    ring(o, sr, 0.05, [[587.33, 0.3, 0.6], [1174.66, 0.24, 0.8], [1760, 0.18, 0.6], [2793.8, 0.1, 0.4], [4186, 0.05, 0.25]], 0.35); bells(o, sr, R, 0.05, 5, 0.12, 0.16);
    return [o];
  } },
  'star.hit': { v: 2, peak: 0.95, render(sr, R) {
    const o = at(2.6, sr);
    thump(o, sr, 0.001, 170, 36, 0.05, 0.2, 1.1, 3); burst(o, sr, R, 0, 0.02, 1.1, 'lp', 1700, 0.8, 0.001); burst(o, sr, R, 0, 0.005, 0.9, 'hp', 2600);
    ring(o, sr, 0.001, [[293.66, 0.7, 0.8], [440, 0.6, 0.7], [587.33, 0.55, 0.9], [698.46, 0.5, 0.7], [1174.66, 0.35, 0.7], [1760, 0.25, 0.5], [2349.3, 0.18, 0.4], [3520, 0.1, 0.3]], 0.42);
    cloud(o, sr, R, 0.004, 0.9, (u) => 260 * (1 - u) * (1 - u) + 6, 2400, 7600, 0.003, 0.02, (u) => 0.4 * (1 - 0.6 * u), 2.6);
    return [o];
  } },
  'star.call': { v: 1, peak: 0.6, render(sr, R) {                                  // it falls out of the sky and sits down on the hook at 0.5 s
    const d = 1.9, T = 0.5, o = at(d, sr), n = o.length; let p1 = 0, p2 = 0;
    for (let i = 0; i < T * sr; i++) { const t = i / sr, u = t / T, f = 3520 * pow(1174.66 / 3520, pow(u, 1.4)); p1 += (TAU * f) / sr; p2 += (TAU * f * 1.4983) / sr; o[i] += (sin(p1) * 0.3 + sin(p2) * 0.16) * pow(u, 1.6) * (0.7 + 0.3 * sin(TAU * 27 * t)); }
    add(o, env(sweep(white(n, R), sr, (t) => 7000 * pow(0.2, min(1, t / T)), 1.8, 'bp'), sr, (t) => (t < T ? pow(t / T, 2) : exp(-(t - T) / 0.05))), 0.8);
    cloud(o, sr, R, 0.1, T, (u) => 60 + 240 * u, 2600, 7600, 0.002, 0.012, (u) => 0.3 * u, 2.6);
    ring(o, sr, T, [[587.33, 0.3, 0.5], [1174.66, 0.34, 1], [1760, 0.28, 0.7], [2793.8, 0.16, 0.45], [4186, 0.08, 0.3]], 0.5); ring(o, sr, T, iron(R, 143, 0.6, 1), 0.12); burst(o, sr, R, T, 0.006, 0.7, 'bp', 2300, 0.7); bells(o, sr, R, T, 5, 0.08, 0.14);
    return [o];
  } },
  'star.turn': { v: 1, peak: 0.55, render(sr, R) {                                 // out at the far end it hangs, turns, and wants you
    const d = 0.95, o = at(d, sr), n = o.length;
    add(o, env(sweep(pink(n, R), sr, (t) => 2600 - 1900 * hann(t / d), 1.6, 'bp'), sr, (t) => hann(pow(t / d, 0.8)) * (0.55 + 0.45 * sin(TAU * (19 - 9 * hann(t / d)) * t))), 1.8);
    ring(o, sr, 0.3, [[880, 0.2, 0.8], [1396.9, 0.16, 0.6], [2217.5, 0.1, 0.45], [3520, 0.05, 0.25]], 0.3); bells(o, sr, R, 0.3, 4, 0.05, 0.14);
    return [o];
  } },
  // the wall of cold behind you ------------------------------------------------------------------------
  gateTouch: { v: 3, peak: 0.45, render(sr, R) {                                   // fingers on ice that is also breath
    const o = at(0.9, sr), n = o.length;
    cloud(o, sr, R, 0, 0.4, (u) => 300 * (1 - u) + 10, 1800, 7000, 0.001, 0.007, (u) => 0.6 * (1 - 0.7 * u), 2.8); ring(o, sr, 0.004, [[1318.5, 0.12, 0.7], [1975.5, 0.1, 0.6], [3322, 0.06, 0.4], [4699, 0.03, 0.3]], 0.35);
    add(o, env(sweep(white(n, R), sr, (t) => 900 + 2600 * exp(-t / 0.2), 1, 'bp'), sr, (t) => smooth(0, 0.03, t) * exp(-t / 0.2)), 0.6); thump(o, sr, 0.002, 180, 90, 0.02, 0.05, 0.5, 1.6);
    return [o];
  } },
  gatePass: { v: 1, peak: 0.6, render(sr, R) {                                     // through it: the outside is gone from your ears
    const d = 2.4, mk = (c) => { const o = at(d, sr), n = o.length, p = R() * 6;
      add(o, env(sweep(pink(n, R), sr, (t) => 260 + 2300 * hann(pow(t / d, 0.7)), 1, 'bp'), sr, (t) => pow(hann(pow(t / d, 0.62)), 1.3) * (0.8 + 0.2 * sin(TAU * 3.1 * t + p + c))), 2.2);
      cloud(o, sr, R, 0.15, d - 0.3, (u) => 160 * hann(u) + 5, 1700, 7000, 0.001, 0.006, () => 0.35, 3); add(o, env(filt(brown(n, R), 'lp', 140, 0.8, sr), sr, (t) => hann(t / d)), 1.6); return o; };
    return [mk(0), mk(1)];
  } },
  gateSeal: { v: 1, peak: 0.85, render(sr, R) {                                    // it freezes shut. nobody leaves
    const d = 3.2, m = at(d, sr);
    cloud(m, sr, R, 0, 0.62, (u) => 60 + 900 * u * u, 900, 6200, 0.001, 0.007, (u) => 0.25 + 0.6 * u, 2.6); creak(m, sr, R, 0.05, 0.6, 40, 190, [[410, 7, 0.8], [980, 9, 0.7], [2100, 9, 0.5]], 0.7, 0.25, (u) => u);
    const T = 0.64; thump(m, sr, T, 130, 34, 0.05, 0.2, 1.1, 3); thump(m, sr, T, 280, 105, 0.02, 0.06, 0.6, 2.2); burst(m, sr, R, T, 0.04, 1, 'lp', 1400, 0.8, 0.001); burst(m, sr, R, T, 0.006, 0.9, 'hp', 2600);
    ring(m, sr, T, [[587.33, 0.5, 0.5], [880, 0.45, 0.6], [1396.9, 0.36, 0.5], [2093, 0.24, 0.4], [3322, 0.13, 0.3], [4978, 0.07, 0.2]], 0.3); cloud(m, sr, R, T, T + 1.1, (u) => 420 * (1 - u) * (1 - u) + 5, 1500, 6800, 0.0008, 0.005, (u) => 0.6 * (1 - 0.6 * u), 2.8);
    const L = m.slice(), Rr = m; debris(L, sr, R, T + 0.05, 2.4, 0.3); debris(Rr, sr, R, T + 0.05, 2.4, 0.3); return [L, Rr];
  } },
  // the end of him ---------------------------------------------------------------------------------
  // a small parcel, a paper string, carried all night
  'kill.gift': { v: 1, peak: 0.4, render(sr, R) {
    const o = at(2.4, sr);
    for (const [t0, d, g] of [[0, 0.5, 1], [0.62, 0.34, 0.7], [1.25, 0.5, 0.5]]) { cloud(o, sr, R, t0, t0 + d, (u) => 420 * hann(u) + 20, 1300, 6400, 0.0006, 0.003, (u) => 0.55 * g * hann(u), 2.6); const n = floor(d * sr); add(o, env(filt(white(n, R), 'bp', 3300, 0.8, sr), sr, (t) => 0.12 * g * hann(t / d) * (0.6 + 0.4 * sin(t * 97))), 1, floor(t0 * sr)); }
    bell(o, sr, R, 0.36, 2480, 0.09); bell(o, sr, R, 1.7, 2790, 0.05);
    return [o];
  } },
  // he lets go. four metres of saint turn into snow, and his bells come down through it one by one
  'kill.melt': { v: 1, peak: 0.55, render(sr, R) {
    const d = 6.4, L = at(d, sr), Rr = at(d, sr), n = L.length;
    [L, Rr].forEach((o, c) => {
      add(o, env(sweep(white(n, R), sr, (t) => 700 + 3400 * hann(pow(t / d, 0.75)), 0.7, 'bp'), sr, (t) => pow(hann(pow(t / d, 0.62)), 1.2) * (0.75 + 0.25 * sin(TAU * 0.9 * t + c * 1.7))), 0.7);
      cloud(o, sr, R, 0.1, d - 0.3, (u) => 420 * pow(hann(pow(u, 0.6)), 1.2) + 8, 1600, 7200, 0.0005, 0.0022, () => 0.35, 2.8);
      add(o, env(sweep(pink(n, R), sr, (t) => 300 - 150 * (t / d), 0.9, 'lp'), sr, (t) => pow(hann(pow(t / d, 0.5)), 1.4)), 0.9);
      let t = 0.5 + c * 0.17, gap = 0.36; while (t < d - 0.9) { const u = t / d; bell(o, sr, R, t, BELLS[floor(R() * BELLS.length)] * (1 - 0.18 * u), 0.2 * (1 - 0.8 * u)); t += gap * span(R, 0.7, 1.3); gap *= 1.16; }
    });
    return [L, Rr];
  } },
  // all that is left: the hat, on the snow
  'kill.hat': { v: 1, peak: 0.4, render(sr, R) {
    const o = at(1.4, sr);
    cloth(o, sr, R, 0, 0.3, [[0.12, 0.24, 0.5]], 1.2, 0.4, 9); burst(o, sr, R, 0.004, 0.03, 0.9, 'lp', 620, 0.8, 0.006); thump(o, sr, 0.006, 120, 74, 0.02, 0.04, 0.5, 1.3); snow(o, sr, R, 0.002, 0.22, 0.4, 0.95);
    bell(o, sr, R, 0.03, 2210, 0.16); bell(o, sr, R, 0.34, 2210, 0.05);
    return [o];
  } },
};

let salt = 0x5a17;
export function render(name, variant = 0, sr = 44100) {
  const s = SPEC[name]; if (!s) return null;
  let h = salt; for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619);
  const chans = s.render(sr, rng((h ^ Math.imul(variant + 1, 0x9e3779b1)) >>> 0), variant);
  // finish: no rumble below hearing, round the peaks, level, clean edges
  let pk = 0;
  for (const b of chans) { if (!s.loop) filt(b, 'hp', 24, 0.7, sr); for (let i = 0; i < b.length; i++) { const a = abs(b[i]); if (a > pk) pk = a; } }
  const g = 1.25 / (pk || 1), out = s.peak / tanh(1.25), fin = floor(0.0012 * sr), fout = floor(0.05 * sr);
  for (const b of chans) {
    const n = b.length;
    for (let i = 0; i < n; i++) b[i] = tanh(b[i] * g) * out;
    if (!s.loop) { for (let i = 0; i < fin; i++) b[i] *= i / fin; for (let i = 0; i < fout; i++) b[n - 1 - i] *= i / fout; }
  }
  return { channels: chans, loop: !!s.loop };
}

// the workshop tools, for the other sound files
export const kit = { rng, span, logspan, hann, smooth, white, pink, brown, filt, sweep, env, add, thump, ring, burst, cloud, creak, cloth, iron, bell, bells, snow, clatter, debris, at, loopify, TAU };
/** Round the peaks and clean the edges, like render() does. */
export function finish(chans, sr, drive = 1.25, fadeOut = 0.05) {
  let pk = 0; for (const b of chans) { filt(b, 'hp', 24, 0.7, sr); for (let i = 0; i < b.length; i++) pk = max(pk, abs(b[i])); }
  const g = drive / (pk || 1), out = 0.85 / tanh(drive), fin = floor(0.0012 * sr), fout = floor(fadeOut * sr);
  for (const b of chans) { const n = b.length; for (let i = 0; i < n; i++) b[i] = tanh(b[i] * g) * out; for (let i = 0; i < fin; i++) b[i] *= i / fin; for (let i = 0; i < fout; i++) b[n - 1 - i] *= i / fout; }
  return chans.length > 1 ? { L: chans[0], R: chans[1] } : chans[0];
}
