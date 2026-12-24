// Little sculpting library: signed distance shapes -> smooth meshes (surface nets), noise, swept hair, fur.
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const sph = (x, y, z, cx, cy, cz, r) => Math.hypot(x - cx, y - cy, z - cz) - r;
export function ell(x, y, z, cx, cy, cz, rx, ry, rz) {
  const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz;
  const k0 = Math.hypot(a, b, c), k1 = Math.hypot(a / rx, b / ry, c / rz);
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
}
export function cap(x, y, z, ax, ay, az, bx, by, bz, ra, rb = ra) {
  const px = x - ax, py = y - ay, pz = z - az, qx = bx - ax, qy = by - ay, qz = bz - az;
  const h = clamp((px * qx + py * qy + pz * qz) / (qx * qx + qy * qy + qz * qz), 0, 1);
  return Math.hypot(px - qx * h, py - qy * h, pz - qz * h) - (ra + (rb - ra) * h);
}
export function box(x, y, z, cx, cy, cz, hx, hy, hz, r = 0) {
  const a = Math.abs(x - cx) - hx + r, b = Math.abs(y - cy) - hy + r, c = Math.abs(z - cz) - hz + r;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0), Math.max(c, 0)) + Math.min(Math.max(a, b, c), 0) - r;
}
export const torY = (x, y, z, cx, cy, cz, rx, rz, r) => { // elliptic ring lying flat
  const a = (x - cx) / rx, c = (z - cz) / rz, l = Math.hypot(a, c) || 1e-6;
  const ex = (a / l) * rx + cx, ez = (c / l) * rz + cz;
  return Math.hypot(x - ex, y - cy, z - ez) - r;
};
// ---- noise
const hsh = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1440662683); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
export function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z); let u = x - i, v = y - j, w = z - k;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const a = lerp(lerp(hsh(i, j, k), hsh(i + 1, j, k), u), lerp(hsh(i, j + 1, k), hsh(i + 1, j + 1, k), u), v);
  const b = lerp(lerp(hsh(i, j, k + 1), hsh(i + 1, j, k + 1), u), lerp(hsh(i, j + 1, k + 1), hsh(i + 1, j + 1, k + 1), u), v);
  return lerp(a, b, w) * 2 - 1;
}
export const fbm = (x, y, z, o = 3) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); x = x * 2.03 + 7.1; y = y * 2.01 + 3.7; z = z * 2.02 + 1.3; a *= 0.5; } return s; };
export const ridge = (x, y, z) => 1 - 2 * Math.abs(noise(x, y, z));
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export function spline(pts, t) { // Catmull-Rom through points of any dimension
  const n = pts.length - 1; t = clamp(t, 0, 1) * n; const i = Math.min(n - 1, Math.floor(t)), f = t - i;
  const a = pts[Math.max(0, i - 1)], b = pts[i], c = pts[i + 1], d = pts[Math.min(n, i + 2)];
  return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f));
}
// ---- mesh builder. A vertex: position, normal, colour (linear 0..1), mat [rough, metal, type, ember], uv, weights [[bone, w]...]
export class Mesh {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.uv = []; this.w = []; this.i = []; }
  v(p, n, c, m, uv, w) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.c.push(c[0], c[1], c[2]); this.m.push(m[0], m[1], m[2], m[3] || 0); this.uv.push(uv ? uv[0] : -1, uv ? uv[1] : -1); this.w.push(w); return this.w.length - 1; }
  tri(a, b, c) { // winding follows the stored normals
    const P = this.p, N = this.n, ax = P[b * 3] - P[a * 3], ay = P[b * 3 + 1] - P[a * 3 + 1], az = P[b * 3 + 2] - P[a * 3 + 2], bx = P[c * 3] - P[a * 3], by = P[c * 3 + 1] - P[a * 3 + 1], bz = P[c * 3 + 2] - P[a * 3 + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const d = nx * (N[a * 3] + N[b * 3] + N[c * 3]) + ny * (N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) + nz * (N[a * 3 + 2] + N[b * 3 + 2] + N[c * 3 + 2]);
    if (d >= 0) this.i.push(a, b, c); else this.i.push(a, c, b);
  }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  add(o) { const b = this.w.length; for (const k of ['p', 'n', 'c', 'm', 'uv', 'w']) for (const x of o[k]) this[k].push(x); for (const x of o.i) this.i.push(x + b); if (o.t) (this.t ||= []).push(...o.t); return this; }
  mirror() { const o = new Mesh(); for (let k = 0; k < this.w.length; k++) { o.p.push(-this.p[k * 3], this.p[k * 3 + 1], this.p[k * 3 + 2]); o.n.push(-this.n[k * 3], this.n[k * 3 + 1], this.n[k * 3 + 2]); }
    const flip = s => s.replace(/L(\d*)$/, 'R$1'); o.c = this.c.slice(); o.m = this.m.slice(); o.uv = this.uv.slice(); o.w = this.w.map(w => w.map(([b, x]) => [flip(b), x])); for (let k = 0; k < this.i.length; k += 3) o.i.push(this.i[k], this.i[k + 2], this.i[k + 1]); return o; }
}
// ---- surface nets with block culling. shade(x,y,z,n,ao) -> [r,g,b, rough, metal, type, ember]; weight(x,y,z) -> [[bone,w]..]
export function sculpt({ min, max, h, f, shade, weight, eps, aoR = 0.12, slack = 0.05, uv }) {
  const nx = Math.ceil((max[0] - min[0]) / h) + 1, ny = Math.ceil((max[1] - min[1]) / h) + 1, nz = Math.ceil((max[2] - min[2]) / h) + 1;
  const g = new Float32Array(nx * ny * nz), B = 6, hd = B * h * 0.8661;
  for (let bz = 0; bz < nz; bz += B) for (let by = 0; by < ny; by += B) for (let bx = 0; bx < nx; bx += B) {
    const d = f(min[0] + (bx + B / 2) * h, min[1] + (by + B / 2) * h, min[2] + (bz + B / 2) * h), far = Math.abs(d) > hd * 1.25 + slack;
    for (let k = bz; k < Math.min(nz, bz + B); k++) for (let j = by; j < Math.min(ny, by + B); j++) for (let i = bx; i < Math.min(nx, bx + B); i++)
      g[(k * ny + j) * nx + i] = far ? d : f(min[0] + i * h, min[1] + j * h, min[2] + k * h);
  }
  const M = new Mesh(), id = new Int32Array(nx * ny * nz).fill(-1), e = eps || h * 0.6;
  const at = (i, j, k) => (k * ny + j) * nx + i;
  const grad = (x, y, z) => norm3([f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)]);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let mask = 0; for (let c = 0; c < 8; c++) if (g[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] < 0) mask |= 1 << c;
    if (mask === 0 || mask === 255) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of EDGES) { if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
      const da = g[at(i + (a & 1), j + ((a >> 1) & 1), k + (a >> 2))], db = g[at(i + (b & 1), j + ((b >> 1) & 1), k + (b >> 2))], t = da / (da - db);
      sx += lerp(a & 1, b & 1, t); sy += lerp((a >> 1) & 1, (b >> 1) & 1, t); sz += lerp(a >> 2, b >> 2, t); n++; }
    let x = min[0] + (i + sx / n) * h, y = min[1] + (j + sy / n) * h, z = min[2] + (k + sz / n) * h;
    let N = grad(x, y, z); const d = clamp(f(x, y, z), -h * 0.6, h * 0.6); x -= N[0] * d; y -= N[1] * d; z -= N[2] * d; N = grad(x, y, z);
    let ao = 0, wt = 1, ws = 0; for (let s = 1; s <= 4; s++) { const r = aoR * s / 4; ao += wt * clamp((r - f(x + N[0] * r, y + N[1] * r, z + N[2] * r)) / r, 0, 1); ws += wt; wt *= 0.8; }
    ao = clamp(1 - 1.15 * ao / ws, 0.08, 1);
    const s = shade(x, y, z, N, ao);
    id[at(i, j, k)] = M.v([x, y, z], N, [s[0], s[1], s[2]], [s[3], s[4], s[5], s[6] || 0], uv ? uv(x, y, z) : null, weight(x, y, z));
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = g[at(i, j, k)] < 0;
    if (s !== g[at(i + 1, j, k)] < 0) q(M, id[at(i, j, k)], id[at(i, j - 1, k)], id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)]);
    if (s !== g[at(i, j + 1, k)] < 0) q(M, id[at(i, j, k)], id[at(i - 1, j, k)], id[at(i - 1, j, k - 1)], id[at(i, j, k - 1)]);
    if (s !== g[at(i, j, k + 1)] < 0) q(M, id[at(i, j, k)], id[at(i - 1, j, k)], id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)]);
  }
  return M;
}
const q = (M, a, b, c, d) => { if (a >= 0 && b >= 0 && c >= 0 && d >= 0) M.quad(a, b, c, d); };
const EDGES = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
// ---- a tapered tube along a path (hair locks, ropes). path(t)->[x,y,z], rad(t), col(t,a)->[r,g,b], flat = squash
export function tube(M, { path, rad, col, mat, weight, segs = 10, sides = 5, flat = 1, up = [0, 0, 1], uvw = 0.5 }) {
  const rows = []; let pr = null;
  for (let s = 0; s <= segs; s++) { const t = s / segs, p = path(t), a = path(Math.max(0, t - 0.02)), b = path(Math.min(1, t + 0.02)), d = norm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    let sd = cross(d, pr || up); if (Math.hypot(...sd) < 1e-4) sd = cross(d, [1, 0, 0.3]); sd = norm3(sd); const nn = norm3(cross(sd, d)); pr = nn; const r = rad(t), row = [];
    for (let k = 0; k <= sides; k++) { const an = k / sides * Math.PI * 2, ca = Math.cos(an), sa = Math.sin(an); const n = norm3([sd[0] * ca * flat + nn[0] * sa, sd[1] * ca * flat + nn[1] * sa, sd[2] * ca * flat + nn[2] * sa]);
      row.push(M.v([p[0] + (sd[0] * ca + nn[0] * sa * flat) * r, p[1] + (sd[1] * ca + nn[1] * sa * flat) * r, p[2] + (sd[2] * ca + nn[2] * sa * flat) * r], n, col(t, sa), mat, [k / sides * uvw, t], weight(p, t))); }
    rows.push(row); }
  for (let s = 0; s < segs; s++) for (let k = 0; k < sides; k++) M.quad(rows[s][k], rows[s][k + 1], rows[s + 1][k + 1], rows[s + 1][k]);
}
// ---- a tuft of fur: one instance (root, surface normal, lie, length, width, two colours, weights); the vertex shader grows the blade
export function tuft(M, p, n, dir, len, wid, c0, c1, weight) { (M.t ||= []).push([p, n, dir, len, wid, c0, c1, weight]); }
