// Sculpt kit: signed-distance primitives that melt together, with bones, colours and material numbers on every primitive.
export const PATTERN = { plain: 0, wool: 1, knit: 1, leather: 2, iron: 3, steel: 3, gold: 4, brass: 4, fur: 5, skin: 6, chainmail: 7, chain: 7, wood: 8,
  candy: 9, ember: 10, burlap: 11, hair: 12, beard: 12, velvet: 13, coat: 13, cloth: 1, antler: 14, bone: 14, coal: 15, char: 15 };
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const mix = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const smin = (a, b, k) => { if (k <= 0) return a < b ? a : b; const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);
export const lin = c => c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
export function toLinear(c) { // '#rrggbb' (sRGB) or [r,g,b] already linear
  if (Array.isArray(c) || ArrayBuffer.isView(c)) return [c[0], c[1], c[2]];
  if (typeof c === 'number') return [lin((c >> 16 & 255) / 255), lin((c >> 8 & 255) / 255), lin((c & 255) / 255)];
  let h = c.replace('#', ''); if (h.length === 3) h = h.split('').map(x => x + x).join('');
  const n = parseInt(h, 16); return [lin((n >> 16 & 255) / 255), lin((n >> 8 & 255) / 255), lin((n & 255) / 255)];
}
// --- noise -------------------------------------------------------------------------------------------------------------
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647 ^ 0x5bd1e995); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
export function noise(x, y, z) { // value noise -1..1
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z); let fx = x - xi, fy = y - yi, fz = z - zi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const l = (a, b, t) => a + (b - a) * t;
  return 2 * l(l(l(hash(xi, yi, zi), hash(xi + 1, yi, zi), fx), l(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), fx), fy),
    l(l(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), fx), l(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), fx), fy), fz) - 1;
}
export function fbm(x, y, z, oct = 4) { let a = 0.5, s = 0; for (let i = 0; i < oct; i++) { s += a * noise(x, y, z); x = x * 2.03 + 1.7; y = y * 2.03 + 9.2; z = z * 2.03 + 3.1; a *= 0.5; } return s; }
export const ridged = (x, y, z, oct = 3) => { let a = 0.5, s = 0; for (let i = 0; i < oct; i++) { s += a * (1 - Math.abs(noise(x, y, z))); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; } return s; };
// --- rotation: degrees, applied X then Y then Z ------------------------------------------------------------------------
export function rotMat(deg) {
  const [a, b, c] = deg.map(d => d * Math.PI / 180); const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cc = Math.cos(c), sc = Math.sin(c);
  return [cc * cb, cc * sb * sa - sc * ca, cc * sb * ca + sc * sa, sc * cb, sc * sb * sa + cc * ca, sc * sb * ca - cc * sa, -sb, cb * sa, cb * ca]; // row major
}
const len = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
const V = p => Array.isArray(p) ? p : [p.x, p.y, p.z];
function local(c, rot) { // returns fn writing local coords into T
  if (!rot || (!rot[0] && !rot[1] && !rot[2])) return (x, y, z, f) => f(x - c[0], y - c[1], z - c[2]);
  const m = rotMat(rot); return (x, y, z, f) => { x -= c[0]; y -= c[1]; z -= c[2]; return f(m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z); };
}
export function roundCone(a, b, r1, r2) {
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2], l2 = bax * bax + bay * bay + baz * baz, rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / (l2 || 1e-9);
  if (a2 <= 0 || l2 < 1e-9) { const big = r1 >= r2; const c = big ? a : b, r = Math.max(r1, r2); return (x, y, z) => len(x - c[0], y - c[1], z - c[2]) - r; }
  return (x, y, z) => {
    const px = x - a[0], py = y - a[1], pz = z - a[2], yy = px * bax + py * bay + pz * baz, zz = yy - l2;
    const qx = px * l2 - bax * yy, qy = py * l2 - bay * yy, qz = pz * l2 - baz * yy, x2 = qx * qx + qy * qy + qz * qz, y2 = yy * yy * l2, z2 = zz * zz * l2;
    const k = Math.sign(rr) * rr * rr * x2;
    if (Math.sign(zz) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
    if (Math.sign(yy) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
    return (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1;
  };
}
export function ellipsoid(c, r, rot) {
  const [rx, ry, rz] = r, m = Math.min(rx, ry, rz), L = local(c, rot);
  const f = (x, y, z) => { const ax = x / rx, ay = y / ry, az = z / rz, k0 = Math.sqrt(ax * ax + ay * ay + az * az); if (k0 < 1e-4) return -m; const bx = ax / rx, by = ay / ry, bz = az / rz; return k0 * (k0 - 1) / Math.sqrt(bx * bx + by * by + bz * bz); };
  return (x, y, z) => L(x, y, z, f);
}
export function box(c, h, round = 0.01, rot) {
  const L = local(c, rot), hx = h[0] - round, hy = h[1] - round, hz = h[2] - round;
  const f = (x, y, z) => { const qx = Math.abs(x) - hx, qy = Math.abs(y) - hy, qz = Math.abs(z) - hz; return len(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - round; };
  return (x, y, z) => L(x, y, z, f);
}
export function cappedCone(a, b, ra, rb, round = 0) { // flat ends; ra at a, rb at b
  const bax = b[0] - a[0], bay = b[1] - a[1], baz = b[2] - a[2], l = len(bax, bay, baz) || 1e-6, ux = bax / l, uy = bay / l, uz = baz / l, h = l / 2 - round, mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, mz = (a[2] + b[2]) / 2, r1 = Math.max(ra - round, 1e-4), r2 = Math.max(rb - round, 1e-4);
  const k2x = r2 - r1, k2y = 2 * h, k22 = k2x * k2x + k2y * k2y;
  return (x, y, z) => {
    x -= mx; y -= my; z -= mz; const qy = x * ux + y * uy + z * uz, qx = Math.sqrt(Math.max(x * x + y * y + z * z - qy * qy, 0));
    const cax = qx - Math.min(qx, qy < 0 ? r1 : r2), cay = Math.abs(qy) - h; const t = clamp(((r2 - qx) * k2x + (h - qy) * k2y) / k22);
    const cbx = qx - r2 + k2x * t, cby = qy - h + k2y * t; const s = cbx < 0 && cay < 0 ? -1 : 1;
    return s * Math.sqrt(Math.min(cax * cax + cay * cay, cbx * cbx + cby * cby)) - round;
  };
}
export function torus(c, R, r, rot, squash = 1) { const L = local(c, rot); const f = (x, y, z) => { const q = Math.sqrt(x * x + z * z) - R; return Math.sqrt(q * q + y * y / (squash * squash)) * Math.min(1, squash) - r * Math.min(1, squash); }; return (x, y, z) => L(x, y, z, f); }
export function catmull(pts, n = 6, closed = false) { // resample a polyline of vec (any size) smoothly
  const out = [], P = pts.length, g = i => closed ? pts[(i + P) % P] : pts[clamp(i, 0, P - 1)];
  const S = closed ? P : P - 1; for (let i = 0; i < S; i++) for (let j = 0; j < n; j++) { const t = j / n, t2 = t * t, t3 = t2 * t, a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); out.push(b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t3))); }
  if (!closed) out.push(pts[P - 1].slice()); return out;
}
const swapLR = n => /_L$/.test(n) ? n.replace(/_L$/, '_R') : /_R$/.test(n) ? n.replace(/_R$/, '_L') : /L(\d*)$/.test(n) ? n.replace(/L(\d*)$/, 'R$1') : /R(\d*)$/.test(n) ? n.replace(/R(\d*)$/, 'L$1') : n.startsWith('left') ? 'right' + n.slice(4) : n.startsWith('right') ? 'left' + n.slice(5) : n;

export class Part {
  constructor(kit, name, o = {}) {
    this.kit = kit; this.name = name; this.o = { color: '#888888', rough: 0.7, metal: 0, glow: 0, smooth: 0.03, ...o }; this.prims = []; this.disp = null; this.dispMax = 0; this.colorFn = null;
    if (o.displace) { this.disp = o.displace; this.dispMax = o.displaceMax ?? 0.03; }
    if (o.sdf) this.sdf(o.sdf, (o.bounds || kit.model.bounds)[0], (o.bounds || kit.model.bounds)[1], { bone: o.bone });
    this.pattern = o.pattern != null ? (typeof o.pattern === 'number' ? o.pattern : PATTERN[o.pattern] ?? 0) : PATTERN[o.mat] ?? PATTERN[name] ?? 0;
  }
  _add(f, lo, hi, o = {}, extra = {}) {
    const P = { ...this.o, ...o }, k = P.smooth;
    const mk = (f, lo, hi, bone, ex) => { const c = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
      this.prims.push({ f, lo, hi, c, k, op: P.op || 'add', bone: bone ? (typeof bone === 'string' ? { [bone]: 1 } : bone) : null, color: typeof P.color === 'function' ? P.color : toLinear(P.color), rough: P.rough, metal: P.metal, glow: P.glow || 0, cull: ex.cull }); };
    mk(f, lo, hi, P.bone, extra);
    if (P.mirror) { const sw = B => typeof B === 'string' ? swapLR(B) : Object.fromEntries(Object.entries(B).map(([n, w]) => [swapLR(n), w])); const b = P.bone && (typeof P.bone === 'function' ? (x, y, z) => sw(P.bone(-x, y, z)) : sw(P.bone));
      const ex = extra.cull ? { cull: (x, y, z, R) => { const g = extra.cull(-x, y, z, R); return (x, y, z) => g(-x, y, z); } } : {}; mk((x, y, z) => f(-x, y, z), [-hi[0], lo[1], lo[2]], [-lo[0], hi[1], hi[2]], b, ex); }
    return this;
  }
  sphere(c, r, o) { c = V(c); return this._add((x, y, z) => len(x - c[0], y - c[1], z - c[2]) - r, c.map(v => v - r), c.map(v => v + r), o); }
  ellipsoid(c, r, o = {}) { c = V(c); const m = o.rot ? Math.max(...r) : 0, e = o.rot ? [m, m, m] : r; return this._add(ellipsoid(c, r, o.rot), c.map((v, i) => v - e[i]), c.map((v, i) => v + e[i]), o); }
  capsule(a, b, r1, r2 = r1, o = {}) { if (typeof r2 === 'object') { o = r2; r2 = r1; } a = V(a); b = V(b); return this._add(roundCone(a, b, r1, r2), a.map((v, i) => Math.min(v - r1, b[i] - r2)), a.map((v, i) => Math.max(v + r1, b[i] + r2)), o); }
  path(pts, radii, o = {}) { // smooth tube through points; radii: number or one per point; o.steps (samples per span), o.closed
    pts = pts.map(V); const R = pts.map((_, i) => Array.isArray(radii) ? (radii.length === pts.length ? radii[i] : radii[Math.round(i / (pts.length - 1) * (radii.length - 1))]) : radii);
    const s = catmull(pts.map((p, i) => [...p, R[i]]), o.steps || 6, !!o.closed); if (o.closed) s.push(s[0]); const seg = [], bs = []; const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (let i = 0; i < s.length; i++) { for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], s[i][k] - Math.abs(s[i][3])); hi[k] = Math.max(hi[k], s[i][k] + Math.abs(s[i][3])); } if (i) seg.push(roundCone(s[i - 1], s[i], Math.max(s[i - 1][3], 1e-4), Math.max(s[i][3], 1e-4))); }
    const mk = L => (x, y, z) => { let d = 1e9; for (let i = 0; i < L.length; i++) { const e = L[i](x, y, z); if (e < d) d = e; } return d; };
    return this._add(mk(seg), lo, hi, o, { cull: (x, y, z, r) => { let m = 1e9; const ds = seg.map(f => { const d = f(x, y, z); if (d < m) m = d; return d; }); return mk(seg.filter((_, i) => ds[i] <= m + 2.2 * r)); } });
  }
  box(c, h, round = 0.01, o = {}) { if (typeof round === 'object') { o = round; round = 0.01; } c = V(c); const e = o.rot ? Array(3).fill(len(...h)) : h; return this._add(box(c, h, round, o.rot), c.map((v, i) => v - e[i]), c.map((v, i) => v + e[i]), o); }
  cylinder(a, b, r, round = 0.01, o = {}) { if (typeof round === 'object') { o = round; round = 0.01; } return this.cone(a, b, r, r, round, o); }
  cone(a, b, ra, rb, round = 0.01, o = {}) { if (typeof round === 'object') { o = round; round = 0.01; } a = V(a); b = V(b); const m = Math.max(ra, rb); return this._add(cappedCone(a, b, ra, rb, round), a.map((v, i) => Math.min(v, b[i]) - m), a.map((v, i) => Math.max(v, b[i]) + m), o); }
  torus(c, R, r, o = {}) { c = V(c); const m = R + r; return this._add(torus(c, R, r, o.rot, o.squash), c.map(v => v - m), c.map(v => v + m), o); }
  sdf(f, lo, hi, o = {}) { return this._add(f, V(lo), V(hi), o); }
  displace(f, max = 0.03) { this.disp = f; this.dispMax = Math.max(this.dispMax, max); return this; } // f(x,y,z,d) => metres ADDED to the distance (negative = bulge out)
  paint(f) { this.colorFn = f; return this; }          // f(x,y,z,{color,rough,metal,glow},{n:[nx,ny,nz],ao}) may change and return it
  bounds() { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of this.prims) if (p.op === 'add') for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], p.lo[k]); hi[k] = Math.max(hi[k], p.hi[k]); } const m = this.dispMax + Math.max(...this.prims.map(p => p.k), 0) * 0.3 + 0.005; return [lo.map(v => v - m), hi.map(v => v + m)]; }
  // distance function restricted to a ball (centre, R): only the primitives that matter there
  near(cx, cy, cz, R) {
    const P = this.prims, n = P.length, ds = new Float64Array(n); let m = 1e9;
    for (let i = 0; i < n; i++) { const p = P[i]; ds[i] = p.f(cx, cy, cz); if (p.op === 'add' && ds[i] < m) m = ds[i]; }
    const L = []; for (let i = 0; i < n; i++) { const p = P[i]; if (p.op === 'add' ? ds[i] <= m + 2.3 * R + p.k + this.kMax() : p.op === 'sub' ? ds[i] < 1.2 * R + p.k + this.dispMax : true) L.push(p.cull ? { ...p, f: p.cull(cx, cy, cz, R) } : p); }
    return this._eval(L);
  }
  kMax() { return this._k ??= Math.max(...this.prims.map(p => p.k), 0); }
  _eval(L) {
    const n = L.length, disp = this.disp;
    return (x, y, z) => { let d = 1e9; for (let i = 0; i < n; i++) { const p = L[i], e = p.f(x, y, z), k = p.k;
      if (p.op === 'add') { if (k > 0) { const h = k - Math.abs(d - e); d = d < e ? d : e; if (h > 0) d -= h * h / (4 * k); } else if (e < d) d = e; }
      else if (p.op === 'sub') { const e2 = -e; if (k > 0) { const h = k - Math.abs(d - e2); d = d > e2 ? d : e2; if (h > 0) d += h * h / (4 * k); } else if (e2 > d) d = e2; }
      else { if (k > 0) { const h = k - Math.abs(d - e); d = d > e ? d : e; if (h > 0) d += h * h / (4 * k); } else if (e > d) d = e; } }
      return disp ? d + disp(x, y, z, d) : d; };
  }
  get dist() { return this._full ??= this._eval(this.prims); }
}
export class Kit {
  constructor(model, rig) { this.model = model; this.rig = rig; this.parts = []; this.noise = noise; this.fbm = fbm; this.ridged = ridged; this.mix = mix; this.clamp = clamp; this.smoothstep = smoothstep; this.smin = smin; this.smax = smax; this.toLinear = toLinear; this.catmull = catmull; }
  part(name, o) { const p = new Part(this, name, o); this.parts.push(p); return p; }
}
