// The micro detail of the knight's armour and cloth, as plain numbers: nine tileable 256 px layers.
// rg = tangent normal, b = roughness variation, a = albedo variation. Pure code without three.js, so it can run in a worker.
export const SIZE = 256;
export const LAYERS = 9;

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function lattice(seed) { const r = rng(seed), a = new Float32Array(4096); for (let i = 0; i < 4096; i++) a[i] = r(); return a; }
// value noise that repeats every (px,py) cells (max 64)
function vnoise(L, x, y, px, py) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const x0 = ((xi % px) + px) % px, y0 = ((yi % py) + py) % py, x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = L[y0 * 64 + x0], b = L[y0 * 64 + x1], c = L[y1 * 64 + x0], d = L[y1 * 64 + x1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// periodic cells: returns [f1, f2, id] through the shared array
const V = new Float32Array(3);
function cells(L, x, y, p) {
  const xi = Math.floor(x), yi = Math.floor(y); let f1 = 9, f2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = (((xi + i) % p) + p) % p, cy = (((yi + j) % p) + p) % p, k = cy * 64 + cx;
    const dx = xi + i + L[k] - x, dy = yi + j + L[(k + 1777) & 4095] - y, d = dx * dx + dy * dy;
    if (d < f1) { f2 = f1; f1 = d; id = L[(k + 911) & 4095]; } else if (d < f2) f2 = d;
  }
  V[0] = Math.sqrt(f1); V[1] = Math.sqrt(f2); V[2] = id; return V;
}
const fract = (x) => x - Math.floor(x);
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export function buildDetail() {
  const N = 256, data = new Uint8Array(N * N * 4 * LAYERS), H = new Float32Array(N * N), R = new Float32Array(N * N), A = new Float32Array(N * N);
  const La = lattice(7), Lb = lattice(91), Lc = lattice(1234);
  const fbm = (u, v, p) => vnoise(La, u * p, v * p, p, p) * .5 + vnoise(Lb, u * p * 2, v * p * 2, p * 2, p * 2) * .28 + vnoise(Lc, u * p * 4, v * p * 4, p * 4, p * 4) * .22;
  const bump = new Float32Array(LAYERS).fill(1);
  const layer = {
    0: (u, v, i) => { const n = fbm(u, v, 5), m = fbm(u, v, 13); H[i] = n * .4 + m * .12; R[i] = n; A[i] = n * .6 + m * .4; },
    1: (u, v, i) => { // heavy wool: 2/2 twill, fuzzy
      const c = 20, tw = Math.sin((u * c + v * c) * Math.PI * 2) * .5 + .5, y = Math.sin(v * c * Math.PI * 4) * .5 + .5;
      const f = vnoise(La, u * 60, v * 60, 60, 60), g = fbm(u, v, 6);
      H[i] = tw * .55 + y * .25 + f * .45; R[i] = .55 + f * .4; A[i] = .3 + tw * .22 + f * .22 + g * .35;
    },
    2: (u, v, i) => { // leather: grain cells + creases
      const c = cells(La, u * 26, v * 26, 26), e = smooth(0, .22, c[1] - c[0]), g = fbm(u, v, 5), k = Math.abs(vnoise(Lb, u * 5 + g * 1.4, v * 5, 5, 5) - .5) * 2, cr = smooth(0, .09, k);
      H[i] = e * .5 + g * .45 + cr * .4; R[i] = .35 + (1 - e) * .3 + g * .35; A[i] = .25 + e * .2 + g * .4 + cr * .15;
    },
    3: (u, v, i) => { // hammered steel (scratches are stamped afterwards)
      const c = cells(Lb, u * 9, v * 9, 9), g = fbm(u, v, 4), b = vnoise(Lc, u * 4, v * 64, 4, 64);
      H[i] = Math.min(c[0] * 1.1, .8) * .55 + g * .25 + b * .05; R[i] = .25 + g * .55 + b * .2; A[i] = .45 + g * .4 - b * .1;
    },
    4: (u, v, i) => { // gold/brass: chased spiral ornament on a soft hammered ground
      const q = 5, x = fract(u * q) - .5, y = fract(v * q) - .5, r = Math.hypot(x, y), t = Math.atan2(y, x), g = fbm(u, v, 6);
      const odd = (Math.floor(u * q) + Math.floor(v * q)) & 1 ? 1 : -1, s = Math.abs(fract(r * 5 - odd * t / (Math.PI * 2)) - .5) * 2;
      const line = smooth(.25, .6, s) * smooth(.5, .42, r);
      H[i] = line * .8 + g * .3; R[i] = .3 + g * .5 + (1 - line) * .15; A[i] = .4 + line * .35 + g * .25;
    },
    5: (u, v, i) => { // fur: strands along v
      const w = vnoise(La, u * 9, v * 5, 9, 5) * .06, a = vnoise(Lb, (u + w) * 60, v * 6, 60, 6), b = vnoise(Lc, (u - w) * 36, v * 4, 36, 4);
      H[i] = a * .8 + b * .6; R[i] = .7 + a * .3; A[i] = .2 + a * .4 + b * .4;
    },
    6: (u, v, i) => { const g = fbm(u, v, 9), f = vnoise(La, u * 50, v * 50, 50, 50); H[i] = f * .25 + g * .3; R[i] = .4 + g * .4; A[i] = .35 + g * .3 + f * .1; },
    7: (u, v, i) => { // mail: overlapping rings, 8 per tile, rows offset
      const q = 8, row = Math.floor(v * q * 2), x = fract(u * q + (row & 1) * .5) - .5, y = fract(v * q * 2) - .5;
      let h = 0;
      for (let k = -1; k <= 1; k++) for (let l = -1; l <= 1; l++) { // neighbours so rings overlap their row
        const ox = x - l + ((k & 1) ? (((row & 1) ? -.5 : .5)) : 0), oy = (y - k) * .5, rr = Math.hypot(ox, oy * 1.05);
        const d = Math.abs(rr - .36); if (d < .15) h = Math.max(h, Math.sqrt(1 - (d / .15) ** 2) * (.75 + .25 * (k + 1) * .5));
      }
      const g = vnoise(La, u * 6, v * 6, 6, 6); H[i] = h * 1.5; R[i] = .35 + (1 - h) * .55 + g * .1; A[i] = h * .75 + g * .25;
    },
    8: (u, v, i) => { const w = fbm(u, v, 4), l = vnoise(Lb, u * 40 + w * 6, v * 3, 40, 3); H[i] = l * .7; R[i] = .5 + l * .3; A[i] = .3 + l * .5; },
  };
  bump[0] = 5; bump[1] = 3.2; bump[2] = 4; bump[3] = 5; bump[4] = 4; bump[5] = 4; bump[6] = 3; bump[7] = 4.5; bump[8] = 3;
  const r = rng(4242);
  for (let l = 0; l < LAYERS; l++) {
    const f = layer[l];
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) f(x / N, y / N, i);
    if (l === 3) for (let s = 0; s < 90; s++) { // sword cuts and scratches
      let x = r() * N, y = r() * N; const a = r() * Math.PI, len = 12 + r() * r() * 110, dx = Math.cos(a), dy = Math.sin(a), deep = .1 + r() * r() * .55;
      for (let k = 0; k < len; k++, x += dx, y += dy) { const i = ((y | 0) & 255) * N + ((x | 0) & 255), t = Math.sin(Math.PI * k / len) * deep; H[i] -= t; A[i] += t * .5; R[i] -= t * .4; }
    }
    if (l === 0) { // equalised: "covered 30 %" in the shader then really means 30 % of the knight
      const sorted = Float32Array.from(A).sort(), n = sorted.length;
      for (let i = 0; i < n; i++) { let a = 0, b = n; const v = A[i]; while (a < b) { const m = (a + b) >> 1; if (sorted[m] < v) a = m + 1; else b = m; } R[i] = a / n; }
      A.set(R);
    }
    const o = l * N * N * 4, k = bump[l];
    for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i++) {
      const dx = (H[y * N + ((x + 1) & 255)] - H[y * N + ((x + 255) & 255)]) * k, dy = (H[((y + 1) & 255) * N + x] - H[((y + 255) & 255) * N + x]) * k;
      const q = 1 / Math.sqrt(1 + dx * dx + dy * dy), p = o + i * 4;
      data[p] = 127.5 - dx * q * 127; data[p + 1] = 127.5 - dy * q * 127; data[p + 2] = clamp01(R[i]) * 255; data[p + 3] = clamp01(A[i]) * 255;
    }
  }
  return data;
}
