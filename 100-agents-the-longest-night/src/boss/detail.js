// Micro-detail for Saint Nicholas: a stack of small tileable surfaces (weave, leather, iron, pores,
// cracks, gold embroidery...) grown from noise when the game loads. No image files.
// Every layer is RGBA8: rg = surface slope (0.5 = flat), b = height, a = a free mask the shader reads per surface.
// owner: boss materials

export const SIZE = 256;
export const LAYERS = 18;

// ---- small tileable noise kit -------------------------------------------------------------------
const TN = 4096, RND = new Float32Array(TN);
{ let s = 1234567; for (let i = 0; i < TN; i++) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; let x = s; x ^= x >>> 15; x = Math.imul(x, 0x2c1b3c6d) >>> 0; x ^= x >>> 12; RND[i] = (x >>> 0) / 4294967296; } }
const h2 = (x, y, s) => RND[(Math.imul(x, 73) + Math.imul(y, 1597) + Math.imul(s, 911)) & (TN - 1)];
const fract = x => x - Math.floor(x);
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const mix = (a, b, t) => a + (b - a) * t;

// value noise, periodic with fx/fy cells over the unit square
function vn(u, v, fx, fy, s) {
  const x = u * fx, y = v * fy; let xi = Math.floor(x), yi = Math.floor(y); const a = x - xi, b = y - yi;
  xi = ((xi % fx) + fx) % fx; yi = ((yi % fy) + fy) % fy;
  const x1 = xi + 1 === fx ? 0 : xi + 1, y1 = yi + 1 === fy ? 0 : yi + 1;
  const p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b);
  const t = h2(xi, yi, s), w = h2(xi, y1, s);
  return t + (h2(x1, yi, s) - t) * p + (w - t + (h2(x1, y1, s) - w - h2(x1, yi, s) + t) * p) * q;
}
function fbm(u, v, fx, fy, oct, s) {
  let a = 0.5, r = 0, n = 0;
  for (let i = 0; i < oct; i++) { r += a * vn(u, v, fx, fy, s + i * 7); n += a; a *= 0.5; fx *= 2; fy *= 2; }
  return r / n;
}
// periodic cell noise: writes F1, F2 and the cell's own random number to VO
const VO = { a: 0, b: 0, id: 0 };
function vor(u, v, f, s, jit = 0.9) {
  const x = u * f, y = v * f, xi = Math.floor(x), yi = Math.floor(y); let d1 = 9, d2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = (((xi + i) % f) + f) % f, cy = (((yi + j) % f) + f) % f;
    const px = xi + i + 0.5 + (h2(cx, cy, s) - 0.5) * jit - x, py = yi + j + 0.5 + (h2(cx, cy, s + 3) - 0.5) * jit - y;
    const d = px * px + py * py;
    if (d < d1) { d2 = d1; d1 = d; id = h2(cx, cy, s + 5); } else if (d < d2) d2 = d;
  }
  VO.a = Math.sqrt(d1); VO.b = Math.sqrt(d2); VO.id = id; return VO;
}

// ---- gold thread: scrolls, holly and stars, stamped as raised cord into a tile ----------------------
function ornament() {
  const N = SIZE, H = new Float32Array(N * N);
  const stamp = (x, y, r, h = 1) => {
    const cx = x * N, cy = y * N, R = r * N, m = Math.ceil(R);
    for (let j = -m; j <= m; j++) for (let i = -m; i <= m; i++) {
      const X = Math.floor(cx) + i, Y = Math.floor(cy) + j, d = Math.hypot(X + 0.5 - cx, Y + 0.5 - cy) / R; if (d >= 1) continue;
      const k = (((Y % N) + N) % N) * N + (((X % N) + N) % N), z = Math.sqrt(1 - d * d) * h; if (z > H[k]) H[k] = z;
    }
  };
  const line = (x0, y0, x1, y1, r0, r1 = r0, h = 1) => { const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * N / 1.2) + 1; for (let i = 0; i <= n; i++) { const t = i / n; stamp(mix(x0, x1, t), mix(y0, y1, t), mix(r0, r1, t), h); } };
  const spiral = (cx, cy, r, a0, turns, dir, w) => { const n = Math.ceil(r * turns * 6.3 * N / 1.5) + 8; for (let i = 0; i <= n; i++) { const t = i / n, a = a0 + dir * t * turns * 6.2832, q = r * Math.pow(1 - t, 0.85); stamp(cx + Math.cos(a) * q, cy + Math.sin(a) * q, mix(w, w * 0.75, t)); } stamp(cx, cy, w * 2.1); };
  const leaf = (x, y, a, l) => { // holly leaf: a rib and spiked sides
    const c = Math.cos(a), s = Math.sin(a), n = 26;
    for (let i = 0; i <= n; i++) { const t = i / n, w = Math.sin(t * 3.1416) * (0.24 + 0.10 * Math.abs(Math.sin(t * 9.42))) * l;
      const px = x + c * t * l, py = y + s * t * l; stamp(px - s * w, py + c * w, 0.0085); stamp(px + s * w, py - c * w, 0.0085); stamp(px, py, 0.007); } };
  // rails above and below
  for (const y of [0.045, 0.955]) line(0, y, 1, y, 0.014); for (const y of [0.095, 0.905]) for (let i = 0; i < 24; i++) stamp((i + 0.5) / 24, y, 0.0115);
  // running vine with scrolls
  for (let i = 0; i <= 900; i++) { const u = i / 900; stamp(u, 0.5 + 0.17 * Math.sin(u * 6.2832), 0.0125); }
  spiral(0.25, 0.42, 0.155, 1.57, 1.75, 1, 0.0115); spiral(0.75, 0.58, 0.155, -1.57, 1.75, 1, 0.0115);
  leaf(0.44, 0.60, 1.15, 0.22); leaf(0.52, 0.55, 0.45, 0.20); leaf(0.56, 0.40, -1.15, 0.22); leaf(0.48, 0.45, -2.70, 0.20);
  for (const [x, y] of [[0.5, 0.5], [0.468, 0.478], [0.53, 0.525]]) stamp(x, y, 0.026);
  // eight-pointed star where the tile repeats
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + Math.PI / 8 * 0, l = k & 1 ? 0.075 : 0.125; line(0, 0.5, Math.cos(a) * l, 0.5 + Math.sin(a) * l, 0.017, 0.004); }
  for (let k = 0; k < 12; k++) { const a = k * Math.PI / 6 + 0.26; stamp(Math.cos(a) * 0.15, 0.5 + Math.sin(a) * 0.15, 0.0085); }
  return H;
}

// ---- the surfaces: [height(u,v) , slope strength in height-units per tile , mask(u,v,h)] --------------
let ORN = null;
const L = [];
L[0] = { k: 0.020, h: (u, v) => fbm(u, v, 24, 24, 3, 1) };
L[1] = { k: 0.026, // knitted wool, V stitches
  h: (u, v) => { const c = u * 12, x = fract(c) - 0.5, ax = Math.abs(x), y = fract(v * 14 - ax * 0.95 + 0.05 * vn(u, v, 24, 28, 3)); const a = 1 - Math.pow(Math.abs(ax - 0.25) / 0.27, 2.2), b = 1 - Math.pow(Math.abs(y - 0.5) / 0.52, 2.4); return Math.pow(clamp(a) * clamp(b), 0.6) * (0.86 + 0.14 * Math.sin((y * 3 + ax * 9) * 6.28)); } };
L[2] = { k: 0.018, // leather
  h: (u, v) => { const w = 0.010 * (vn(u, v, 9, 9, 21) - 0.5); vor(u + w, v - w, 30, 11); const g = sstep(0.02, 0.30, VO.b - VO.a); const cr = 1 - Math.abs(2 * fbm(u, v, 5, 7, 3, 31) - 1); return 0.5 * g + 0.34 * fbm(u, v, 6, 6, 3, 17) - 0.42 * sstep(0.90, 0.985, cr) + 0.3; },
  m: (u, v) => fbm(u, v, 7, 7, 4, 77) };
L[3] = { k: 0.020, // forged iron: hammer faces, file scratches, pits
  h: (u, v) => { vor(u, v, 8, 5); const d = VO.a; const s = vn(u + v * 2, v, 4, 90, 9) * vn(u, v + u, 90, 3, 12); return 0.55 * Math.min(d, 0.75) + 0.20 * fbm(u, v, 20, 20, 3, 2) - 0.16 * sstep(0.60, 0.9, s) - 0.30 * sstep(0.74, 0.82, vn(u, v, 40, 40, 44)); },
  m: (u, v) => fbm(u, v, 5, 5, 5, 50) };
L[4] = { k: 0.018, // gold / brass
  h: (u, v) => { vor(u, v, 15, 6); return 0.5 * Math.min(VO.a, 0.7) + 0.3 * fbm(u, v, 12, 12, 4, 61); }, m: (u, v) => fbm(u, v, 6, 6, 4, 62) };
L[5] = { k: 0.034, // fur lying down
  h: (u, v) => { const w = 0.05 * (fbm(u, v, 5, 5, 2, 71) - 0.5); return 0.55 * vn(u + w, v, 58, 7, 72) + 0.3 * vn(u + w * 1.4, v, 110, 12, 73) + 0.35 * fbm(u, v, 7, 6, 2, 74); } };
L[6] = { k: 0.020, // old skin: pores, fine crossing lines, broken veins in the mask
  h: (u, v) => { vor(u, v, 36, 81); const p = sstep(0.05, 0.34, VO.a); const w = 0.03 * (vn(u, v, 6, 6, 82) - 0.5); const li = Math.pow(1 - Math.abs(2 * vn(u + w, v + w, 10, 30, 83) - 1), 7), l2 = Math.pow(1 - Math.abs(2 * vn(u, v, 26, 9, 84) - 1), 9); return 0.34 * p + 0.30 * fbm(u, v, 9, 9, 3, 85) - 0.26 * li - 0.20 * l2 + 0.4; },
  m: (u, v) => { const w = 0.05 * (fbm(u, v, 7, 7, 3, 86) - 0.5); return Math.pow(1 - Math.abs(2 * fbm(u + w, v - w, 6, 6, 3, 87) - 1), 9); } };
L[7] = { k: 0.028, // mail
  h: (u, v) => { let m = 0; for (let r = 0; r < 2; r++) { const x = fract(u * 14 + r * 0.5) - 0.5, y = fract(v * 14 + r * 0.5) - 0.5, d = Math.abs(Math.hypot(x, y) - 0.36) / 0.13; if (d < 1) m = Math.max(m, Math.sqrt(1 - d * d) * (0.7 + 0.3 * Math.sin(Math.atan2(y, x) + r * 3.14))); } return m; } };
L[8] = { k: 0.024, // wood
  h: (u, v) => { const w = 0.10 * fbm(u, v, 3, 2, 3, 91); return 0.6 * Math.pow(Math.abs(Math.sin((u + w) * 6.2832 * 9)), 0.6) + 0.4 * vn(u + w * 0.5, v, 90, 5, 92); }, m: (u, v) => fbm(u, v, 5, 3, 4, 93) };
L[9] = { k: 0.014, // enamel, chipped
  h: (u, v) => { const c = fbm(u, v, 6, 6, 5, 101); return 0.8 - 0.8 * sstep(0.62, 0.645, c) + 0.10 * vn(u, v, 9, 9, 102); }, m: (u, v) => sstep(0.61, 0.65, fbm(u, v, 6, 6, 5, 101)) };
const crack = (u, v) => { const wx = 0.055 * (fbm(u, v, 6, 6, 3, 111) - 0.5), wy = 0.055 * (fbm(u, v, 6, 6, 3, 112) - 0.5); vor(u + wx, v + wy, 5, 113); const a = VO.b - VO.a; vor(u + wx * 1.7, v + wy * 1.7, 13, 114); return [a, VO.b - VO.a, VO.id]; };
L[10] = { k: 0.024, // cracks: height dips along them, mask = heat (1 in the crack, fading out)
  h: (u, v) => { const c = crack(u, v); return Math.min(sstep(0, 0.13, c[0]), 0.45 + 0.55 * sstep(0, 0.16, c[1])); },
  m: (u, v) => { const c = crack(u, v); return clamp(Math.max(1 - c[0] / 0.24, 0.62 * (1 - c[1] / 0.20))); } };
L[11] = { k: 0.024, // burlap
  h: (u, v) => { const f = 26, a = u * f + 0.35 * (vn(u, v, 6, 26, 121) - 0.5), b = v * f + 0.35 * (vn(u, v, 26, 6, 122) - 0.5), xi = Math.floor(a), yi = Math.floor(b), x = Math.abs(a - xi - 0.5) * 2, y = Math.abs(b - yi - 0.5) * 2; const o = ((xi + yi) & 1) ? 1 : -1, tw = 0.72 + 0.28 * h2(((xi % f) + f) % f, 3, 7), tf = 0.72 + 0.28 * h2(((yi % f) + f) % f, 5, 9); const wv = Math.cos((b - yi - 0.5) * 3.1416), wu = Math.cos((a - xi - 0.5) * 3.1416); return Math.max(clamp(tw - x) * (0.5 + 0.5 * o * wv), clamp(tf - y) * (0.5 - 0.5 * o * wu)) * 1.25 + 0.07 * vn(u, v, 110, 110, 123); },
  m: (u, v) => fbm(u, v, 5, 5, 4, 124) };
L[12] = { k: 0.032, // hair
  h: (u, v) => { const w = 0.07 * (fbm(u, v, 4, 4, 2, 131) - 0.5); return 0.5 * vn(u + w, v, 74, 4, 132) + 0.3 * vn(u + w * 1.5, v, 122, 7, 133) + 0.4 * vn(u + w, v, 14, 3, 134); } };
L[13] = { k: 0.034, // heavy velvet: fine twill under crushed pile
  h: (u, v) => { const t = 0.5 + 0.5 * Math.sin((u + v) * 6.2832 * 44); const c = fbm(u, v, 7, 5, 4, 141), p = vn(u, v, 100, 100, 142); return 0.13 * t + 0.60 * c + 0.13 * p; },
  m: (u, v) => { const w = 0.10 * (fbm(u, v, 4, 4, 2, 143) - 0.5); return fbm(u + w, v - w, 6, 4, 4, 144); } };
L[14] = { k: 0.040, // antler
  h: (u, v) => { const w = 0.05 * (fbm(u, v, 4, 3, 2, 151) - 0.5); vor(u, v, 14, 152); return 0.55 * vn(u + w, v, 24, 3, 153) + 0.25 * vn(u + w, v, 60, 6, 154) + 0.35 * (1 - sstep(0.1, 0.42, VO.a)) * VO.id; }, m: (u, v) => fbm(u, v, 5, 5, 4, 155) };
L[15] = { k: 0.032, // char: burnt blocks with ash
  h: (u, v) => { const w = 0.05 * (fbm(u, v, 5, 5, 3, 161) - 0.5); vor(u + w, v - w, 9, 162); return 0.75 * sstep(0, 0.20, VO.b - VO.a) + 0.25 * VO.id + 0.22 * fbm(u, v, 24, 24, 3, 163); }, m: (u, v) => { const w = 0.05 * (fbm(u, v, 5, 5, 3, 161) - 0.5); vor(u + w, v - w, 9, 162); return clamp(1 - (VO.b - VO.a) / 0.22); } };
L[16] = { k: 0.050, h: (u, v) => fbm(u, v, 3, 3, 6, 171), m: (u, v) => fbm(u, v, 5, 5, 6, 172) }; // grime / big shape
L[17] = { k: 0.036, h: (u, v) => ORN[Math.min(SIZE - 1, v * SIZE | 0) * SIZE + Math.min(SIZE - 1, u * SIZE | 0)], m: (u, v, h) => sstep(0.12, 0.42, h) }; // embroidery

/** Fill one layer. out = Uint8Array(SIZE*SIZE*4*LAYERS) */
export function fillLayer(out, l, tmp = new Float32Array(SIZE * SIZE)) {
  if (l === 17 && !ORN) ORN = ornament();
  const N = SIZE, q = L[l], o0 = l * N * N * 4, k = q.k * N * 0.5 * 127; let i = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) tmp[i++] = q.h((x + 0.5) / N, (y + 0.5) / N);
  i = 0;
  for (let y = 0; y < N; y++) { const yu = ((y + 1) & (N - 1)) * N, yd = ((y - 1) & (N - 1)) * N, r = y * N;
    for (let x = 0; x < N; x++) { const h = tmp[r + x], o = o0 + (i++) * 4;
      out[o] = clamp(128 + (tmp[r + ((x + 1) & (N - 1))] - tmp[r + ((x - 1) & (N - 1))]) * k, 0, 255);
      out[o + 1] = clamp(128 + (tmp[yu + x] - tmp[yd + x]) * k, 0, 255);
      out[o + 2] = clamp(h, 0, 1) * 255;
      out[o + 3] = q.m ? clamp(q.m((x + 0.5) / N, (y + 0.5) / N, h), 0, 1) * 255 : clamp(h, 0, 1) * 255; } }
}
export function buildDetail() {
  const out = new Uint8Array(SIZE * SIZE * 4 * LAYERS), tmp = new Float32Array(SIZE * SIZE);
  for (let l = 0; l < LAYERS; l++) fillLayer(out, l, tmp);
  return out;
}
