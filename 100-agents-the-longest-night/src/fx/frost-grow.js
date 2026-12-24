// Window frost, grown crystal by crystal. Pure number work, no page and no graphics in here: it runs in a worker (core/offload.js).
export function growFrost(W = 1024, H = 576, seed = 7) {
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const N = W * H, when = new Float32Array(N).fill(9), high = new Float32Array(N);

  // one soft dot of ice: earliest moment wins, highest crystal wins
  const dot = (x, y, r, t, h) => {
    const x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(W - 1, Math.ceil(x + r)), y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(H - 1, Math.ceil(y + r)), inv = 1 / (r * r);
    for (let j = y0; j <= y1; j++) {
      const dy = (j - y) * (j - y);
      for (let i = x0, k = j * W + x0; i <= x1; i++, k++) {
        const q = ((i - x) * (i - x) + dy) * inv;
        if (q >= 1) continue;
        const u = h * (1 - q);
        if (u > high[k]) high[k] = u;
        if (t < when[k]) when[k] = t;
      }
    }
  };
  // every tip grows at the same time and stops where it meets another crystal, the way real ferns of frost share a window
  const TRAVEL = 560, SIXTY = Math.PI / 3, own = new Int32Array(N), tips = [];
  let ids = 0;
  const sprout = (x, y, a, len, r, t0, h, depth, parent) => tips.push({ x, y, a, len, r, t0, h, depth, parent, id: ++ids, d: 0, bend: (rnd() - 0.5) * (depth ? 0.004 : 0.011), next: depth ? 4 : 5 + rnd() * 4, on: true });
  const seeds = 46, per = 2 * (W + H);
  for (let i = 0; i < seeds; i++) {
    let q = ((i + rnd() * 0.9) / seeds) * per, x, y, a;
    if (q < W) { x = q; y = -4; a = Math.PI / 2; }
    else if ((q -= W) < H) { x = W + 4; y = q; a = Math.PI; }
    else if ((q -= H) < W) { x = W - q; y = H + 4; a = -Math.PI / 2; }
    else { q -= W; x = -4; y = H - q; a = 0; }
    // corners freeze first and furthest
    const corner = 1 - Math.min(1, Math.min(Math.hypot(x, y), Math.hypot(W - x, y), Math.hypot(x, H - y), Math.hypot(W - x, H - y)) / 330);
    sprout(x, y, a + (rnd() - 0.5) * 1.25, (150 + rnd() * 230) * (1 + corner * 0.9), 2.3 + rnd() * 1.2, rnd() * 0.075 * (1 - corner), 1, 0, 0);
  }
  const STEP = 1.7;
  for (let round = 0; tips.length && round < 900; round++) {
    let kept = 0;                                              // only what still grows is looked at again
    for (let n = 0; n < tips.length; n++) if (tips[n].on) tips[kept++] = tips[n];
    tips.length = kept;
    for (let n = 0, m = kept; n < m; n++) {
      const p = tips[n];
      if (p.d >= p.len) { p.on = false; continue; }
      const u = p.d / p.len, i = Math.round(p.x + Math.cos(p.a) * 2.6), j = Math.round(p.y + Math.sin(p.a) * 2.6);
      if (i >= 0 && j >= 0 && i < W && j < H) { const o = own[j * W + i]; if (o && o !== p.id && (o !== p.parent || p.d > 7)) { p.on = false; continue; } }
      else if (p.d > 40) { p.on = false; continue; }
      const t = p.t0 + p.d / TRAVEL, h = p.h * (1 - u * 0.42);
      dot(p.x, p.y, Math.max(0.95, p.r * (1 - u * 0.72)), t, h);
      if (p.depth === 0 && round % 3 === 0) dot(p.x, p.y, 7 * (1 - u * 0.6), t + 0.012, 0.30 * (1 - u * 0.5));       // the thin film the feather lies in
      const ci = Math.round(p.x), cj = Math.round(p.y);
      if (ci >= 0 && cj >= 0 && ci < W && cj < H) own[cj * W + ci] = p.id;
      if (p.depth < 2 && p.d > p.next) {
        p.next = p.d + (p.depth ? 4.6 : 6.2) * (0.8 + rnd() * 0.5);
        const reach = p.depth ? Math.min(13, (p.len - p.d) * 0.42) : Math.min(88, (p.len - p.d) * 0.62) * (0.55 + rnd() * 0.6);
        if (reach > 3.5) for (let side = -1; side <= 1; side += 2) if (rnd() < 0.94) sprout(p.x, p.y, p.a + side * (SIXTY + (rnd() - 0.5) * 0.14), reach, p.r * (p.depth ? 0.7 : 0.55), t + 0.003, h * (p.depth ? 0.78 : 0.88), p.depth + 1, p.id);
      }
      if (rnd() < 0.03) p.bend = (rnd() - 0.5) * (p.depth ? 0.006 : 0.018);
      p.a += p.bend * STEP; p.x += Math.cos(p.a) * STEP; p.y += Math.sin(p.a) * STEP; p.d += STEP;
    }
  }
  // the thin bloom of small crystals between the ferns, a little later than they are
  const nx = 128, grid = new Float32Array(nx * nx); for (let i = 0; i < grid.length; i++) grid[i] = rnd();
  const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), at = (a, b) => grid[(b & 127) * nx + (a & 127)]; return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
  const Q = 8, qw = Math.ceil(W / Q) + 2, coarse = new Float32Array(qw * (Math.ceil(H / Q) + 2));      // big blotches: one value every 8 pixels is plenty
  for (let j = 0, k = 0; j < Math.ceil(H / Q) + 2; j++) for (let i = 0; i < qw; i++, k++) coarse[k] = vn(i * Q / 46, j * Q / 46) * 0.6 + vn(i * Q / 17 + 31, j * Q / 17) * 0.4;
  for (let j = 0, k = 0; j < H; j++) {
    const ey = Math.min(j, H - 1 - j), cy = (j / Q) | 0, fy = j / Q - cy, r0 = cy * qw, g0 = (j & 127) * nx, g1 = (((j * 3) >> 2) + 37 & 127) * nx;
    for (let i = 0; i < W; i++, k++) {
      const ex = i < W - 1 - i ? i : W - 1 - i, far = ex > ey ? ex : ey, e = (ex < ey ? ex : ey) + 0.175 * Math.max(0, (far < 220 ? far : 220) - 60);
      const cx = (i / Q) | 0, fx = i / Q - cx, c = r0 + cx;
      const big = (coarse[c] * (1 - fx) + coarse[c + 1] * fx) * (1 - fy) + (coarse[c + qw] * (1 - fx) + coarse[c + qw + 1] * fx) * fy;
      const fine = (grid[g0 + (i & 127)] + grid[g1 + (((i * 3) >> 2) + 11 & 127)]) * 0.5;
      const t = 0.035 + e / 470 + (big - 0.45) * 0.30, g = 0.10 + 0.26 * fine * fine + 0.10 * big;
      if (t < when[k]) when[k] = t > 0 ? t : 0;
      if (g > high[k]) high[k] = g;
    }
  }
  // soften once, then slopes
  const soft = new Float32Array(N);
  for (let j = 0; j < H; j++) { const u = Math.max(0, j - 1) * W, m = j * W, d = Math.min(H - 1, j + 1) * W;
    for (let i = 0; i < W; i++) { const l = Math.max(0, i - 1), r = Math.min(W - 1, i + 1);
      soft[m + i] = (high[m + i] * 4 + (high[m + l] + high[m + r] + high[u + i] + high[d + i]) * 2 + high[u + l] + high[u + r] + high[d + l] + high[d + r]) / 16; } }
  const out = new Uint8Array(N * 4), b = (v) => (v < 0 ? 0 : v > 255 ? 255 : v) | 0;
  for (let j = 0; j < H; j++) { const u = Math.max(0, j - 1) * W, m = j * W, d = Math.min(H - 1, j + 1) * W;
    for (let i = 0; i < W; i++) { const k = m + i, l = Math.max(0, i - 1), r = Math.min(W - 1, i + 1);
      out[k * 4] = b(128 - (soft[m + r] - soft[m + l]) * 210);
      out[k * 4 + 1] = b(128 - (soft[d + i] - soft[u + i]) * 210);
      out[k * 4 + 2] = b(soft[k] * 255);
      out[k * 4 + 3] = b(Math.min(1, when[k]) * 255); } }
  return { data: out, width: W, height: H };
}
