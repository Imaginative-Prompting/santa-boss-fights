// OLD NICK - the hero: a small knight in a dead man's steel, pine-green cloak, wolf-fur mantle, lantern at the hip.
// Everything here is made of code: lofted plates with real thickness, baked occlusion, procedural surface detail, verlet cloth.
import * as THREE from 'three';
import { Cloth, makeCloakTexture } from './heroCloth.js';

const D = Math.PI / 180, TAU = Math.PI * 2;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const gauss = (x, w) => Math.exp(-(x * x) / (w * w));
function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// ---------------------------------------------------------------- skeleton (zero pose: standing, arms hanging, faces +Z, LEFT = +X)
export const HERO_SKELETON = (() => {
  const s = {
    hips: [null, 0, .96, 0], spine: ['hips', 0, .10, 0], chest: ['spine', 0, .18, 0], neck: ['chest', 0, .25, -.01], head: ['neck', 0, .08, .015],
  };
  for (const [k, x] of [['L', 1], ['R', -1]]) {
    s['clav' + k] = ['chest', .04 * x, .17, 0]; s['upArm' + k] = ['clav' + k, .165 * x, 0, -.005]; s['foreArm' + k] = ['upArm' + k, 0, -.285, 0];
    s['hand' + k] = ['foreArm' + k, 0, -.25, 0]; s['prop' + k] = ['hand' + k, -.03 * x, -.085, 0];
    s['thigh' + k] = ['hips', .095 * x, -.04, 0]; s['shin' + k] = ['thigh' + k, .005 * x, -.43, 0]; s['foot' + k] = ['shin' + k, 0, -.40, -.005]; s['toe' + k] = ['foot' + k, 0, -.055, .125];
  }
  s.lantern = ['hips', .205, .02, .0]; s.flask = ['hips', -.2, -.03, .055];
  return s;
})();

function makeSkeleton() {
  const bones = {}, list = [], root = new THREE.Group(), bind = {};
  for (const [n, [p, x, y, z]] of Object.entries(HERO_SKELETON)) {
    const b = new THREE.Bone(); b.name = n; b.position.set(x, y, z); (p ? bones[p] : root).add(b); bones[n] = b; list.push(b);
    bind[n] = p ? bind[p].clone().add(b.position) : b.position.clone();
  }
  return { bones, list, root, bind };
}

// ---------------------------------------------------------------- surfaces
/** parametric surface -> grid with normals, metre-scaled uv and distance-to-edge (for worn edges) */
function surf(f, nu, nv, o = {}) {
  const W = nu + 1, H = nv + 1, N = W * H, p = new Float32Array(N * 3), n = new Float32Array(N * 3), uv = new Float32Array(N * 2), e = new Float32Array(N), t = V();
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { f(i / nu, j / nv, t); const k = (j * W + i) * 3; p[k] = t.x; p[k + 1] = t.y; p[k + 2] = t.z; }
  const P = (i, j, c) => p[(j * W + i) * 3 + c], dist = (i, j, a, b) => Math.hypot(P(i, j, 0) - P(a, b, 0), P(i, j, 1) - P(a, b, 1), P(i, j, 2) - P(a, b, 2));
  let lu = 0, lv = 0;
  const mj = H >> 1, mi = W >> 1; for (let i = 0; i < nu; i++) lu += dist(i, mj, i + 1, mj); for (let j = 0; j < nv; j++) lv += dist(mi, j, mi, j + 1);
  let sign = 0; const cen = V();
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const i0 = i > 0 ? i - 1 : (o.closeU ? nu - 1 : 0), i1 = i < nu ? i + 1 : (o.closeU ? 1 : nu), j0 = Math.max(0, j - 1), j1 = Math.min(nv, j + 1);
    let ax = P(i1, j, 0) - P(i0, j, 0), ay = P(i1, j, 1) - P(i0, j, 1), az = P(i1, j, 2) - P(i0, j, 2);
    if (ax * ax + ay * ay + az * az < 1e-10) { const jj = j < H / 2 ? Math.min(nv, j + 1) : Math.max(0, j - 1); ax = P(i1, jj, 0) - P(i0, jj, 0); ay = P(i1, jj, 1) - P(i0, jj, 1); az = P(i1, jj, 2) - P(i0, jj, 2); }
    const bx = P(i, j1, 0) - P(i, j0, 0), by = P(i, j1, 1) - P(i, j0, 1), bz = P(i, j1, 2) - P(i, j0, 2);
    let x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx; const l = Math.hypot(x, y, z) || 1; x /= l; y /= l; z /= l;
    const k = j * W + i; n[k * 3] = x; n[k * 3 + 1] = y; n[k * 3 + 2] = z;
    if (o.cen) { o.cen(j / nv, cen); sign += x * (p[k * 3] - cen.x) + y * (p[k * 3 + 1] - cen.y) + z * (p[k * 3 + 2] - cen.z); }
    uv[k * 2] = i / nu * lu; uv[k * 2 + 1] = j / nv * lv;
    const eu = o.closeU ? 9 : Math.min(i / nu, 1 - i / nu) * lu, ev = o.noV ? 9 : Math.min(j / nv, 1 - j / nv) * lv; e[k] = Math.min(eu, ev);
  }
  for (const j of [0, H - 1]) { if (dist(0, j, W >> 1, j) > 1e-5 || dist(0, j, W >> 2, j) > 1e-5) continue; let x = 0, y = 0, z = 0; for (let i = 0; i < W; i++) { const k = (j * W + i) * 3; x += n[k]; y += n[k + 1]; z += n[k + 2]; } const l = Math.hypot(x, y, z) || 1; for (let i = 0; i < W; i++) { const k = (j * W + i) * 3; n[k] = x / l; n[k + 1] = y / l; n[k + 2] = z / l; } }
  const flip = o.flip ?? (o.cen ? sign < 0 : false);
  if (flip) for (let k = 0; k < N * 3; k++) n[k] = -n[k];
  const idx = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * W + i, b = a + 1, c = b + W, d = a + W; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); }
  return { p, n, uv, e, idx, W, H, flip };
}
function merge(...gs) {
  const o = { p: [], n: [], uv: [], e: [], idx: [] };
  for (const g of gs) { const b = o.p.length / 3; for (const k of ['p', 'n', 'uv', 'e']) for (const x of g[k]) o[k].push(x); for (const i of g.idx) o.idx.push(i + b); }
  return o;
}
/** a plate with real thickness: outer skin, inner skin and the rim between them */
function shell(f, nu, nv, th, o = {}) {
  const g = surf(f, nu, nv, o), { W, H, p, n } = g, N = W * H;
  const inn = { p: new Float32Array(N * 3), n: new Float32Array(N * 3), uv: g.uv, e: g.e, idx: [] };
  for (let k = 0; k < N * 3; k++) { inn.p[k] = p[k] - n[k] * th; inn.n[k] = -n[k]; }
  for (let k = 0; k < g.idx.length; k += 3) inn.idx.push(g.idx[k], g.idx[k + 2], g.idx[k + 1]);
  const parts = o.inner ? [g, inn] : [g];
  const border = (ids, nb) => {
    const r = { p: [], n: [], uv: [], e: [], idx: [] }, a = V(), b = V();
    ids.forEach((k, q) => {
      a.set(p[k * 3] - p[nb[q] * 3], p[k * 3 + 1] - p[nb[q] * 3 + 1], p[k * 3 + 2] - p[nb[q] * 3 + 2]).normalize(); b.set(n[k * 3], n[k * 3 + 1], n[k * 3 + 2]);
      for (const s of [0, 1]) { r.p.push(p[k * 3] - b.x * th * s, p[k * 3 + 1] - b.y * th * s, p[k * 3 + 2] - b.z * th * s); r.n.push(a.x, a.y, a.z); r.uv.push(q * .01, s * th); r.e.push(0); }
    });
    for (let q = 0; q < ids.length - 1; q++) {
      const i = q * 2, tri = [i, i + 2, i + 3, i, i + 3, i + 1], A = V(r.p[i * 3], r.p[i * 3 + 1], r.p[i * 3 + 2]), B = V(r.p[i * 3 + 6], r.p[i * 3 + 7], r.p[i * 3 + 8]), C = V(r.p[i * 3 + 9], r.p[i * 3 + 10], r.p[i * 3 + 11]);
      const c = B.sub(A).cross(C.sub(A)); if (c.x * r.n[i * 3] + c.y * r.n[i * 3 + 1] + c.z * r.n[i * 3 + 2] < 0) tri.reverse(); r.idx.push(...tri);
    }
    parts.push(r);
  };
  const row = j => Array.from({ length: W }, (_, i) => j * W + i), col = i => Array.from({ length: H }, (_, j) => j * W + i);
  if (!o.noV) { border(row(0), row(1)); border(row(H - 1), row(H - 2)); }
  if (!o.closeU) { border(col(0), col(1)); border(col(W - 1), col(W - 2)); }
  return merge(...parts);
}
/** rings [y, rx, rz, cx, cz, power] interpolated with Catmull-Rom, angle 0 = front (+Z), 90 = +X */
function ringAt(R, v, q) {
  const n = R.length - 1, s = clamp(v) * n, i = Math.min(n - 1, Math.floor(s)), t = s - i, t2 = t * t, t3 = t2 * t;
  const DEF = [0, 0, 0, 0, 0, 2];
  for (let k = 0; k < 6; k++) {
    const a = R[Math.max(0, i - 1)][k] ?? DEF[k], b = R[i][k] ?? DEF[k], c = R[i + 1][k] ?? DEF[k], d = R[Math.min(n, i + 2)][k] ?? DEF[k];
    q[k] = .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
  }
  return q;
}
const _q = [0, 0, 0, 0, 0, 0];
function rings(R, a0 = -180, a1 = 180, mod) {
  const A0 = typeof a0 === 'function' ? a0 : () => a0, A1 = typeof a1 === 'function' ? a1 : () => a1;
  const f = (u, v, out) => {
    ringAt(R, v, _q); const a = lerp(A0(v), A1(v), u) * D, pw = 2 / _q[5]; let s = Math.sin(a), c = Math.cos(a);
    if (pw !== 1) { s = Math.sign(s) * Math.abs(s) ** pw; c = Math.sign(c) * Math.abs(c) ** pw; }
    const m = mod ? mod(a, v, u) : 0; return out.set(_q[3] + s * (_q[1] + m), _q[0], _q[4] + c * (_q[2] + m));
  };
  f.cen = (v, out) => { ringAt(R, v, _q); out.set(_q[3], _q[0], _q[4]); };
  return f;
}
/** point on a ring body at angle a (deg) and height y, pushed out by off */
function onBody(R, a, y, off, out = V()) {
  let v = 0; const n = R.length - 1; for (let i = 0; i < n; i++) { const y0 = R[i][0], y1 = R[i + 1][0]; if ((y - y0) * (y - y1) <= 0) { v = (i + (y - y0) / (y1 - y0 || 1)) / n; break; } }
  ringAt(R, v, _q); const s = Math.sin(a * D), c = Math.cos(a * D), pw = 2 / _q[5];
  return out.set(_q[3] + Math.sign(s) * Math.abs(s) ** pw * (_q[1] + off), y, _q[4] + Math.sign(c) * Math.abs(c) ** pw * (_q[2] + off));
}
/** tube along points; r may be a function of t */
function tube(pts, r, sides = 6, closed = false) {
  const n = pts.length, T = [], N = [], R = typeof r === 'function' ? r : () => r;
  for (let i = 0; i < n; i++) T.push((closed ? pts[(i + 1) % n].clone().sub(pts[(i + n - 1) % n]) : pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)])).normalize());
  let nn = Math.abs(T[0].y) < .9 ? V(0, 1, 0) : V(1, 0, 0); nn.cross(T[0]).normalize();
  for (let i = 0; i < n; i++) { nn = nn.clone().addScaledVector(T[i], -nn.dot(T[i])).normalize(); N.push(nn); }
  const o = { p: [], n: [], uv: [], e: [], idx: [], fine: true }, b = V(), rows = closed ? n + 1 : n; let len = 0;
  for (let q = 0; q < rows; q++) {
    const i = q % n; b.crossVectors(T[i], N[i]); if (q) len += pts[i].distanceTo(pts[(q - 1) % n]); const rr = R(q / (rows - 1));
    for (let k = 0; k <= sides; k++) { const a = k / sides * TAU, c = Math.cos(a), s = Math.sin(a), x = N[i].x * c + b.x * s, y = N[i].y * c + b.y * s, z = N[i].z * c + b.z * s; o.p.push(pts[i].x + x * rr, pts[i].y + y * rr, pts[i].z + z * rr); o.n.push(x, y, z); o.uv.push(a * rr, len); o.e.push(.004); }
  }
  const W = sides + 1; for (let j = 0; j < rows - 1; j++) for (let i = 0; i < sides; i++) { const a = j * W + i; o.idx.push(a, a + 1, a + 1 + W, a, a + 1 + W, a + W); }
  return o;
}
/** superellipsoid */
function blob(cx, cy, cz, rx, ry, rz, pw = 2, nu = 12, nv = 8) {
  const e = 2 / pw, S = x => Math.sign(x) * Math.abs(x) ** e;
  return surf((u, v, o) => { const a = u * TAU, b = (v - .5) * Math.PI, c = S(Math.cos(b)); o.set(cx + rx * c * S(Math.sin(a)), cy + ry * S(Math.sin(b)), cz + rz * c * S(Math.cos(a))); }, nu, nv, { closeU: true, noV: true, cen: (v, o) => o.set(cx, cy, cz) });
}
const edgeLine = (f, side, n, push = 0) => { const r = [], c = V(); for (let i = 0; i <= n; i++) { const t = i / n, p = V(); side === 'v0' ? f(t, 0, p) : side === 'v1' ? f(t, 1, p) : side === 'u0' ? f(0, t, p) : f(1, t, p); if (push && f.cen) { f.cen(side === 'v0' ? 0 : side === 'v1' ? 1 : t, c); p.addScaledVector(p.clone().sub(c).setY(0).normalize(), push); } r.push(p); } return r; };

// ---------------------------------------------------------------- materials (vertex attributes pick them, so the whole knight is ONE draw call)
const M = {
  steel: { c: [.40, .42, .45], m: 1, r: .40, l: 0, s: 3.2 }, dark: { c: [.15, .16, .18], m: 1, r: .48, l: 0, s: 3.2 }, brass: { c: [.70, .46, .20], m: 1, r: .36, l: 0, s: 3 },
  leather: { c: [.085, .046, .028], m: 0, r: .62, l: 1, s: 9 }, strap: { c: [.13, .075, .042], m: 0, r: .55, l: 1, s: 9 }, quilt: { c: [.075, .062, .055], m: 0, r: .95, l: 5, s: 7 },
  mail: { c: [.27, .28, .30], m: .85, r: .46, l: 3, s: 19 }, fur: { c: [.12, .11, .105], m: 0, r: 1, l: 4, s: 6 }, hood: { c: [.030, .100, .066], m: 0, r: .95, l: 2, s: 11 }, lining: { c: [.018, .016, .016], m: 0, r: 1, l: 2, s: 11 },
  black: { c: [.0, .0, .0], m: 0, r: 1, l: 4, s: 1 }, glow: { c: [1, .50, .16], m: 0, r: 1, l: 4, s: 1, e: 7 }, blade: { c: [.62, .65, .70], m: 1, r: .22, l: 8, s: 2 }, rune: { c: [.34, .35, .38], m: 1, r: .34, l: 7, s: 1 },
  enamel: { c: [.55, .50, .40], m: 0, r: .28, l: 4, s: 3 }, cork: { c: [.30, .19, .10], m: 0, r: .9, l: 1, s: 14 }, thread: { c: [.36, .235, .085], m: .3, r: .55, l: 2, s: 30 },
};
class Builder {
  constructor(index) { this.ix = index; this.p = []; this.n = []; this.uv = []; this.col = []; this.srf = []; this.si = []; this.sw = []; this.idx = []; this.fine = []; }
  /** skin: bone name | {bone:w} | (x,y,z)=>{bone:w};  opts: at:[x,y,z] offset, mirror: also the right side, tint(k,p)->multiplier */
  add(g, mat, skin, o = {}) {
    const one = mir => {
      const base = this.p.length / 3, N = g.p.length / 3, at = o.at || [0, 0, 0], c = o.c || mat.c, sc = mat.s;
      for (let k = 0; k < N; k++) {
        const x = g.p[k * 3] + at[0], y = g.p[k * 3 + 1] + at[1], z = g.p[k * 3 + 2] + at[2], w = typeof skin === 'string' ? null : typeof skin === 'function' ? skin(x, y, z) : skin;
        this.p.push(mir ? -x : x, y, z); this.n.push(mir ? -g.n[k * 3] : g.n[k * 3], g.n[k * 3 + 1], g.n[k * 3 + 2]); this.uv.push(g.uv[k * 2] * (mat.l === 7 ? 1 : sc), g.uv[k * 2 + 1] * (mat.l === 7 ? 1 : sc));
        const t = g.col ? 1 : (o.tint ? o.tint(x, y, z, k) : 1), C = g.col; this.col.push(C ? C[k * 3] : c[0] * t, C ? C[k * 3 + 1] : c[1] * t, C ? C[k * 3 + 2] : c[2] * t, clamp(g.e[k] / .05)); this.srf.push(o.m ?? mat.m, o.r ?? mat.r, mat.l, mat.e || 0);
        const nm = b => mir ? b.replace(/([LR])$/, s => s === 'L' ? 'R' : 'L') : b, I = [0, 0, 0, 0], Wt = [0, 0, 0, 0];
        if (!w) { I[0] = this.ix[nm(skin)]; Wt[0] = 1; } else { let q = 0, s = 0; for (const b in w) if (w[b] > .001 && q < 4) { I[q] = this.ix[nm(b)]; Wt[q++] = w[b]; s += w[b]; } for (let i = 0; i < 4; i++) Wt[i] /= s || 1; }
        this.si.push(...I); this.sw.push(...Wt);
      }
      const T = g.fine || mat === M.fur || mat === M.black || mat === M.glow || (N < 90 && g.idx.length < 400 && mat === M.brass) ? this.fine : this.idx; for (let i = 0; i < g.idx.length; i += 3) mir ? T.push(g.idx[i] + base, g.idx[i + 2] + base, g.idx[i + 1] + base) : T.push(g.idx[i] + base, g.idx[i + 1] + base, g.idx[i + 2] + base);
    };
    if (o.only !== 'R') one(false); if (o.mirror || o.only === 'R') one(true); return this;
  }
  /** real ambient occlusion, baked from a coarse occupancy grid of the knight himself */
  bakeAO() {
    const s = .032, ox = -.62, oy = -.12, oz = -.62, X = 40, Y = 66, Z = 40, g = new Uint8Array(X * Y * Z), p = this.p, n = this.n, N = p.length / 3;
    const at = (x, y, z) => { const i = (x - ox) / s | 0, j = (y - oy) / s | 0, k = (z - oz) / s | 0; return i < 0 || j < 0 || k < 0 || i >= X || j >= Y || k >= Z ? 0 : g[(k * Y + j) * X + i]; };
    for (let k = 0; k < N; k++) { const i = (p[k * 3] - ox) / s | 0, j = (p[k * 3 + 1] - oy) / s | 0, q = (p[k * 3 + 2] - oz) / s | 0; if (i >= 0 && j >= 0 && q >= 0 && i < X && j < Y && q < Z && this.srf[k * 4 + 3] === 0) g[(q * Y + j) * X + i] = 1; }
    const ds = [.05, .085, .13], wt = [.45, .33, .22];
    for (let k = 0; k < N; k++) {
      const nx = n[k * 3], ny = n[k * 3 + 1], nz = n[k * 3 + 2], x = p[k * 3], y = p[k * 3 + 1], z = p[k * 3 + 2]; let tx = -nz, ty = 0, tz = nx, l = Math.hypot(tx, tz); if (l < .1) { tx = 1; tz = 0; l = 1; } tx /= l; tz /= l;
      const bx = ny * tz - nz * ty, by = nz * tx - nx * tz, bz = nx * ty - ny * tx; let o = 0;
      for (let d = 0; d < 3; d++) { const r = ds[d]; let h = at(x + nx * r, y + ny * r, z + nz * r); for (const [a, b] of [[.8, 0], [-.8, 0], [0, .8], [0, -.8]]) h += at(x + (nx * .75 + tx * a + bx * b) * r, y + (ny * .75 + ty * a + by * b) * r, z + (nz * .75 + tz * a + bz * b) * r); o += h / 5 * wt[d]; }
      const a = lerp(1, .22, clamp(o * 1.25)); for (let c = 0; c < 3; c++) this.col[k * 4 + c] *= a;
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry(), F = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', F(this.p, 3)); g.setAttribute('normal', F(this.n, 3)); g.setAttribute('uv', F(this.uv, 2)); g.setAttribute('aCol', F(this.col, 4)); g.setAttribute('aSurf', F(this.srf, 4));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(this.si), 4)); g.setAttribute('skinWeight', F(this.sw, 4)); this.solid = this.idx.length; for (const i of this.fine) this.idx.push(i); g.setIndex(new THREE.BufferAttribute(new Uint32Array(this.idx), 1)); return g;
  }
}

// ---------------------------------------------------------------- detail maps: 9 tiling layers. rg = normal, b = cavity, a = roughness wobble
function detailTexture() {
  const S = 256, L = 9, data = new Uint8Array(S * S * L * 4), h = new Float32Array(S * S), r = rng(77);
  const lat = new Float32Array(64 * 64); for (let i = 0; i < 4096; i++) lat[i] = r();
  const vn = (x, y, f) => { x = x / S * f; y = y / S * f; const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), g = (i, j) => lat[(((j % f) + f) % f % 64) * 64 + ((i % f) + f) % f % 64]; return lerp(lerp(g(xi, yi), g(xi + 1, yi), a), lerp(g(xi, yi + 1), g(xi + 1, yi + 1), a), b); };
  const fbm = (x, y, f) => vn(x, y, f) * .5 + vn(x, y, f * 2) * .27 + vn(x, y, f * 4) * .15 + vn(x, y, Math.min(64, f * 8)) * .08;
  const scr = new Float32Array(S * S);
  for (let k = 0; k < 170; k++) { let x = r() * S, y = r() * S; const a = r() * TAU, l = 10 + r() * 70, d = (.2 + r() * .8) * (r() < .5 ? 1 : .5), cv = (r() - .5) * .02; for (let i = 0; i < l; i++) { const b = a + cv * i; x += Math.cos(b); y += Math.sin(b); scr[((y & 255) * S) + (x & 255)] -= d * Math.sin(i / l * Math.PI); } }
  for (let z = 0; z < L; z++) {
    let k = 3;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x; let H = 0;
      if (z === 0 || z === 8) H = fbm(x, y, 6) * (z ? .25 : 1.0) + scr[i] * (z ? .06 : .16);
      else if (z === 1) { const a = vn(x, y, 32), b = vn(x + 31, y + 17, 64); H = Math.abs(a - .5) * 1.2 + b * .4 + fbm(x, y, 4) * .8; }
      else if (z === 2) { const u = x / S * 32, v = y / S * 32, a = Math.abs(Math.sin(u * Math.PI)), b = Math.abs(Math.sin(v * Math.PI)), c = ((Math.floor(u) + Math.floor(v)) & 1); H = (c ? a * .8 + b * .25 : b * .8 + a * .25) * .55 + fbm(x, y, 5) * .9; }
      else if (z === 3) { const u = x / S * 8, v = y / S * 10, best = [0]; for (let ry = -1; ry <= 1; ry++) for (let rx = -1; rx <= 1; rx++) { const cy = Math.floor(v) + ry, off = (cy & 1) * .5, cx = Math.floor(u - off) + rx + off + .5, dx = u - cx, dy = (v - cy - .5) * .78, d = Math.hypot(dx, dy), ring = Math.exp(-(((d - .52) / .13) ** 2)); best[0] = Math.max(best[0], ring * (.62 + .38 * Math.sin(Math.atan2(dy, dx) + 1.0))); } H = best[0] * 1.5; }
      else if (z === 4) H = fbm(x * 3 % S, y, 8) * .9;
      else if (z === 5) { const u = x / S * 4, a = Math.abs(Math.sin(u * Math.PI)), w = Math.abs(Math.sin(x / S * 64 * Math.PI) * Math.sin(y / S * 64 * Math.PI)); H = Math.pow(a, .45) * 1.6 + w * .16 + fbm(x, y, 6) * .7; const st = (y / S * 24) % 1; if (a < .1 && st < .6) H += .35; }
      h[i] = H;
    }
    k = z === 3 ? 5 : z === 5 ? 5.5 : z === 0 ? 4 : z === 2 ? 3.5 : z === 8 ? 5 : 4;
    let mn = 1e9, mx = -1e9; for (const q of h) { mn = Math.min(mn, q); mx = Math.max(mx, q); }
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const i = y * S + x, dx = (h[y * S + ((x + 1) & 255)] - h[y * S + ((x + 255) & 255)]) * k, dy = (h[((y + 1) & 255) * S + x] - h[((y + 255) & 255) * S + x]) * k, l = 1 / Math.sqrt(dx * dx + dy * dy + 1), q = (z * S * S + i) * 4;
      data[q] = (-dx * l * .5 + .5) * 255; data[q + 1] = (-dy * l * .5 + .5) * 255; data[q + 2] = (h[i] - mn) / (mx - mn || 1) * 255; data[q + 3] = fbm(x + 90, y + 40, 5) * 255;
    }
  }
  const t = new THREE.DataArrayTexture(data, S, S, L); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
function runeTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 1024; const g = c.getContext('2d'), r = rng(12); g.fillStyle = '#000'; g.fillRect(0, 0, 64, 1024); g.strokeStyle = '#fff'; g.lineWidth = 5; g.lineCap = 'square';
  for (let i = 0; i < 17; i++) { const y = 24 + i * 58, h = 40; g.beginPath(); g.moveTo(32, y); g.lineTo(32, y + h); const n = 1 + (r() * 3 | 0); for (let k = 0; k < n; k++) { const s = r() < .5 ? -1 : 1, a = y + 4 + r() * 26, b = a + (r() < .5 ? 12 : -8); g.moveTo(32, a); g.lineTo(32 + s * 17, b); if (r() < .35) g.lineTo(32 + s * 17, b + 12); } g.stroke(); }
  g.globalAlpha = .55; g.filter = 'blur(3px)'; g.drawImage(c, 0, 0); g.filter = 'none'; g.globalAlpha = 1;
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; t.wrapT = THREE.RepeatWrapping; return t;
}

// ---------------------------------------------------------------- shader
export const heroUniforms = {
  uDet: { value: null }, uRune: { value: null }, uSnow: { value: .25 }, uCharge: { value: 0 }, uFire: { value: 0 }, uHTime: { value: 0 }, uHurt: { value: 0 }, uLamp: { value: 1 }, uDissolve: { value: 0 }, uBlood: { value: 0 },
  uRimCol: { value: new THREE.Color(.50, .70, 1.0) }, uRim: { value: 1.0 },
};
const VARY = 'varying vec2 vHUv; varying vec4 vHCol; varying vec4 vHSurf; varying vec3 vHWn; varying vec3 vHB;';
const COMMON = `
uniform highp sampler2DArray uDet; uniform sampler2D uRune; uniform float uBlood,uSnow,uCharge,uFire,uHTime,uHurt,uLamp,uDissolve,uRim; uniform vec3 uRimCol; float hSnow; vec4 hDet;
vec3 hPerturb(vec3 eye, vec3 N, vec2 uv, vec2 b){ vec3 q0=dFdx(eye),q1=dFdy(eye); vec2 s0=dFdx(uv),s1=dFdy(uv); vec3 a=cross(q1,N),c=cross(N,q0); vec3 T=a*s0.x+c*s1.x,B=a*s0.y+c*s1.y; float d=max(dot(T,T),dot(B,B)); float s=d==0.?0.:inversesqrt(d); return normalize(T*(b.x*s)+B*(b.y*s)+N); }
float hNoise(vec3 p){ return texture(uDet, vec3(p.xy*1.7+p.z*.9,4.)).b*.5+texture(uDet, vec3(p.zy*1.3+p.x*.7,0.)).b*.5; }`;
function patch(mat, cloth) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, heroUniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + (cloth ? '' : 'attribute vec4 aCol; attribute vec4 aSurf;') + VARY)
      .replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\n vHWn = inverseTransformDirection(transformedNormal, viewMatrix);' + (cloth ? ' vHUv=uv*vec2(9.,8.); vHCol=vec4(1.); vHSurf=vec4(0.,.95,2.,0.); vHB=vec3(uv*vec2(1.4,1.2),0.);' : ' vHUv=uv; vHCol=aCol; vHSurf=aSurf; vHB=position;'));
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + VARY + COMMON)
      .replace('#include <color_fragment>', `
        float hL=floor(vHSurf.z+.5); hDet=texture(uDet, vec3(vHUv,hL==7.?8.:hL)); float hN=hNoise(vHB); float hE=vHCol.a*.05; float wear=0.;
        if(uDissolve>0.){ float d=hNoise(vHB*2.3)+vHB.y*.12; if(d<uDissolve*1.25) discard; }
        ${cloth ? `if(!gl_FrontFacing) diffuseColor.rgb=vec3(.020,.017,.016)*(.6+hDet.b); else diffuseColor.rgb*=.62+hDet.b*.7;` : `
        vec3 hc=vHCol.rgb; if(vHSurf.x>.5){ wear=smoothstep(.011,.001,hE+(hN-.5)*.016)*step(hL,1.); float grime=smoothstep(.0,.014,hE)*smoothstep(.05,.012,hE)*.45+smoothstep(.45,.8,hN)*.35; hc*=1.-grime*.7; hc=mix(hc,hc*1.7+.05,wear); hc=mix(hc,hc*vec3(.75,.48,.32),smoothstep(.58,.78,hN)*.45*step(hL,.5)); }
        if(hL==3.) hc*=.10+hDet.b*1.25; else hc*=.70+hDet.b*.55; diffuseColor.rgb=hc;`}
        // what he has done tonight stays on him: the blade first, then arms and chest, then the cloak
        float hBl=0.; if(uBlood>0.){ float bn=texture(uDet, vec3(vHB.xy*2.1+vHB.zx*1.7,1.)).a*.55+texture(uDet, vec3(vHB.zy*5.3+vHB.x*3.1,0.)).a*.45; float where_=${cloth ? '.17' : '(hL>=7.?.46:.15+.07*smoothstep(.02,.22,abs(vHB.x))*smoothstep(.75,1.0,vHB.y)+.06*smoothstep(-.05,.12,vHB.z))'}; float bT=.82-uBlood*where_; hBl=smoothstep(bT,bT+.035,bn)*step(vHSurf.w,.01); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.070,.003,.002),hBl*.9); }
        float hUp=vHWn.y; float hThr=1.18-uSnow*.75; hSnow=smoothstep(hThr,hThr+.16,hUp*.62+(hN+hDet.b*.35)*.62)*step(vHSurf.w,.01)*clamp(uSnow*4.,0.,1.); ${cloth ? '' : 'hSnow*=step(hL,6.);'}
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.52,.60,.70),hSnow*.88);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor=roughness*vHSurf.y; roughnessFactor=mix(roughnessFactor,.26,wear*.7)+(hDet.a-.5)*.28*step(.5,vHSurf.x)+(1.-hDet.b)*.08; roughnessFactor=clamp(mix(mix(roughnessFactor,.24,hBl*.8),.82,hSnow),.12,1.);`)
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vHSurf.x*(1.-hSnow)*(1.-hBl);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n if(!(dot(normal,normal)>1e-6)) normal=vec3(0.,0.,1.);\n normal=hPerturb(-vViewPosition,normal,vHUv,(hDet.rg*2.-1.)*(vHSurf.x>.5&&hL<1.?.38:hL==1.?.34:.8)*(1.-hSnow*.5));`)
      .replace('#include <emissivemap_fragment>', cloth ? '' : `#include <emissivemap_fragment>
        if(vHSurf.w>0.) totalEmissiveRadiance+=vHCol.rgb*vHSurf.w*uLamp*(.55+.75*hDet.b);
        if(hL==7.){ float ru=texture2D(uRune,vec2(vHUv.x,vHUv.y)).r; float run=clamp(uCharge*1.35-vHUv.y*.35,0.,1.); totalEmissiveRadiance+=ru*vec3(1.,.52,.16)*(.10+run*run*14.+uFire*9.); }
        if(hL>=7.&&uCharge>0.){ float c2=uCharge*uCharge, full=smoothstep(.96,1.,uCharge); totalEmissiveRadiance+=vec3(1.,.47,.13)*(c2*(hL==7.?.5:1.5)+full*(2.6+1.2*sin(uHTime*26.))); }
        if(hL>=7.&&uFire>0.){ float f=hNoise(vec3(vHB.x*3.,vHB.y*3.-uHTime*.9,vHB.z*1.2-uHTime*1.4)); totalEmissiveRadiance+=vec3(1.,.34,.06)*uFire*(smoothstep(.35,.85,f)*5.+.35); }`)
      .replace('#include <opaque_fragment>', `
        float hF=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.); outgoingLight+=uRimCol*uRim*hF*(.10+${cloth ? '.16' : '.22*vHSurf.x+.06'})*(.4+.6*clamp(vHWn.y*.6+.6,0.,1.))*step(vHSurf.w,.01);
        outgoingLight=mix(outgoingLight,outgoingLight*vec3(1.9,.42,.36)+vec3(.05,.002,.001),uHurt*.8)+vec3(1.,.08,.05)*uHurt*hF*.7;   // struck: he reddens but keeps his shading
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'hero' + (cloth ? 'C' : 'S');
  return mat;
}

// ---------------------------------------------------------------- the sculpt
const TORSO = [[1.075, .150, .124, 0, 0, 2.3], [1.12, .147, .127, 0, .002, 2.3], [1.19, .160, .143, 0, .004, 2.3], [1.28, .178, .156, 0, .004, 2.3], [1.36, .170, .147, 0, .002, 2.2], [1.415, .140, .120, 0, 0, 2.1], [1.45, .105, .095, 0, -.004, 2]];
const HELM = [[1.515, .066, .074, 0, .014], [1.56, .080, .096, 0, .012], [1.61, .087, .107, 0, .010], [1.66, .090, .110, 0, .008], [1.71, .088, .105, 0, .004], [1.752, .072, .085, 0, .0], [1.780, .042, .050, 0, -.004], [1.790, .006, .008, 0, -.006]].map(r => [1.52 + (r[0] - 1.52) * .95, r[1] * .93, r[2] * .93, 0, r[4]]);
const torsoSkin = (x, y) => { const a = smooth(.96, 1.10, y), b = smooth(1.12, 1.26, y), c = smooth(1.45, 1.53, y); return { hips: 1 - a, spine: a * (1 - b), chest: b * (1 - c), neck: c }; };
const legSkin = (x, y) => { const a = smooth(.96, .84, y), k = smooth(.55, .43, y); return { hips: 1 - a, thighL: a * (1 - k), shinL: a * k }; };
const armSkin = (x, y) => { const c = smooth(1.47, 1.38, y), k = smooth(1.17, 1.08, y); return { clavL: 1 - c, upArmL: c * (1 - k), foreArmL: c * k }; };
const skirtSkin = k => (x, y) => { const d = smooth(1.0, .72, y) * k, l = smooth(-.09, .09, x); return { hips: 1 - d, thighL: d * l, thighR: d * (1 - l) }; };

function sculpt(B, hi) {
  const q = hi ? 1 : .7, N = n => Math.max(3, Math.round(n * q));
  const trim = (f, side, n, r, skin, o, m = M.brass) => B.add(tube(edgeLine(f, side, n, .001), r, 6), m, skin, o);
  const rivet = (p, skin, o, r = .0052, m = M.brass) => B.add(blob(p.x, p.y, p.z, r, r, r, 2, 6, 4), m, skin, o);
  // --- torso: quilted coat, mail, breast and back plates
  B.add(surf(rings([[.86, .150, .120, 0, -.004, 2.3], [.96, .150, .120], [1.06, .138, .112], [1.16, .150, .122], [1.28, .168, .136], [1.38, .152, .126], [1.44, .110, .100], [1.53, .062, .066, 0, -.004]]), N(28), N(16), { closeU: true, noV: true, cen: (v, o) => o.set(0, lerp(.86, 1.53, v), 0) }), M.quilt, torsoSkin);
  const am = v => lerp(100, 58, smooth(.5, .97, v)), breast = rings(TORSO.map(r => [r[0], r[1] + .006, r[2] + .008, r[3], r[4], r[5]]), v => -am(v), v => am(v), (a, v) => .020 * gauss(a, .17) * (1 - v * .7) + .004 * Math.sin(v * 3.1));
  B.add(shell(breast, N(40), N(22), .005, { cen: breast.cen }), M.steel, 'chest');
  for (const s of ['v0', 'v1', 'u0', 'u1']) trim(breast, s, N(24), s === 'v1' ? .0075 : .0052, 'chest');
  const plk = (u, v, o) => { const top = lerp(.24, .52, (1 - Math.abs(2 * u - 1)) ** 1.6); breast(lerp(.06, .94, u), v * top, o); const l = Math.hypot(o.x, o.z); o.x *= 1 + .0065 / l; o.z *= 1 + .0065 / l; }; plk.cen = (v, o) => o.set(0, 1.12, 0);
  B.add(shell(plk, N(30), N(6), .004, { cen: plk.cen }), M.steel, 'chest'); trim(plk, 'v1', N(30), .0045, 'chest');
  for (let i = 0; i < 9; i++) { const p = V(); plk(.08 + i * .105, .86, p); rivet(p, 'chest', {}, .0045); }
  const back = rings(TORSO.map(r => [r[0], r[1] + .004, r[2] + .006, r[3], r[4], r[5]]), v => 180 - am(v), v => 180 + am(v), a => -.010 * gauss(Math.abs(a) - Math.PI, .15)); B.add(shell(back, N(26), N(12), .005, { cen: back.cen }), M.dark, 'chest');
  // the north star on his chest, brass inlay
  { const star = (u, v, o) => { const a = u * TAU, k = Math.abs(((a / TAU * 8) % 1) - .5) * 2, r = v * (.014 + (.046 + .016 * (Math.floor(a / TAU * 8 + .5) % 2 ? 0 : 1)) * k ** 2.6); onBody(TORSO, Math.atan2(Math.sin(a) * r, .165) / D, 1.315 + Math.cos(a) * r * 1.15, .031 - .010 * (Math.abs(Math.sin(a) * r) / .05) + .004 * (1 - v), o); }; B.add(surf(star, 64, 3, { closeU: true, noV: true, cen: (v, o) => o.set(0, 1.315, 0) }), M.brass, 'chest', { r: .3 }); }
  // sword belt across the chest
  { const L = [], pth = t => onBody(TORSO, lerp(-38, 62, t), lerp(1.43, 1.085, t), .021), s = V(), w = .019; const f = (u, v, o) => { const c = pth(v), d = pth(Math.min(1, v + .02)).sub(pth(Math.max(0, v - .02))).normalize(), n = V(c.x, 0, c.z).normalize(); s.crossVectors(d, n); o.copy(c).addScaledVector(s, (u - .5) * 2 * w).addScaledVector(n, .004); }; B.add(shell(f, 3, N(22), .005, { cen: (v, o) => { const c = pth(v); o.set(0, c.y, 0); } }), M.strap, 'chest'); for (let i = 0; i < 4; i++) rivet(pth(.16 + i * .2).multiplyScalar(1).add(V(0, 0, .009)), 'chest', {}, .005); }
  // faulds, belt, mail skirt, tassets
  const F = [[[1.092, .160, .136], [1.05, .168, .144], [1.03, .173, .149]], [[1.046, .165, .141], [1.0, .179, .153], [.982, .184, .158]], [[.998, .176, .150], [.952, .191, .163], [.934, .197, .168]]];
  F.forEach((R, i) => { const f = rings(R); B.add(shell(f, N(40), 5, .004, { closeU: true, cen: f.cen }), M.steel, [{ spine: .6, hips: .4 }, { hips: .85, spine: .15 }, 'hips'][i]); trim(f, 'v1', N(40), .0036, [{ spine: .6, hips: .4 }, { hips: .85, spine: .15 }, 'hips'][i], {}, i === 2 ? M.brass : M.dark); });
  { const f = rings([[1.022, .184, .158], [1.0, .188, .162], [.978, .189, .163]]); B.add(shell(f, N(40), 3, .006, { closeU: true, cen: f.cen }), M.strap, 'hips'); const c = [], z = .172; for (const [x, y] of [[-.024, -.02], [.024, -.02], [.024, .02], [-.024, .02]]) c.push(V(x, 1 + y, z)); const cc = []; for (let i = 0; i < 4; i++) for (let t = 0; t < 4; t++) cc.push(c[i].clone().lerp(c[(i + 1) % 4], t / 4)); B.add(tube(cc, .0052, 6, true), M.brass, 'hips'); B.add(tube([V(-.022, 1, z + .004), V(.026, 1, z + .006)], .004, 6), M.brass, 'hips'); }
  { const f = rings([[1.0, .158, .132], [.90, .176, .148], [.78, .190, .164], [.66, .200, .176], [.60, .206, .182]], -180, 180, (a, v) => .009 * Math.cos(a * 9) * v + .006 * Math.cos(a * 4 + 1) * v); B.add(shell(f, N(54), N(9), .004, { inner: true, closeU: true, cen: f.cen }), M.mail, skirtSkin(.8)); }
  for (const [a0, a1, y1, k] of [[5, 58, .70, 1], [72, 122, .74, .7]]) {
    const f0 = rings([[.962, .198, .172], [.88, .206, .184], [.79, .214, .194], [y1, .212, .192]], a0, a1, (a, v) => .0065 * Math.abs(Math.sin(v * 3 * Math.PI)) + .006 * gauss(a - (a0 + a1) / 2 * D, .12));
    const f = (u, v, o) => { f0(u, v, o); o.y -= .035 * v * (1 - (2 * u - 1) ** 2) - .012; }; f.cen = f0.cen;
    B.add(shell(f, N(14), N(20), .005, { cen: f.cen }), M.steel, { hips: .45, thighL: .55 }, { mirror: true }); for (const s of ['v1', 'u0', 'u1']) trim(f, s, N(14), .0045, { hips: .45, thighL: .55 }, { mirror: true });
    for (const u of [.2, .8]) { const p = V(); f(u, .06, p); rivet(p, { hips: .45, thighL: .55 }, { mirror: true }); }
  }
  B.add(blob(-.150, .925, .125, .034, .040, .024, 3.4, 14, 10), M.leather, 'hips'); B.add(blob(-.152, .950, .130, .036, .020, .026, 3, 14, 8), M.strap, 'hips'); rivet(V(-.158, .938, .156), 'hips', {}, .006);
  // --- legs
  B.add(surf(rings([[.95, .080, .088, .088, -.004], [.80, .080, .088, .095, -.002], [.65, .068, .074, .098], [.54, .055, .060, .1, .002], [.49, .052, .057, .1, .003], [.42, .052, .060, .1, -.006], [.33, .054, .064, .1, -.013], [.2, .042, .048, .1, -.008], [.07, .036, .042, .1, -.004]]), N(18), N(24), { closeU: true, noV: true, cen: (v, o) => o.set(.098, lerp(.95, .07, v), 0) }), M.quilt, legSkin, { mirror: true });
  { const f = rings([[.80, .091, .098, .097], [.72, .089, .095, .098, .001], [.63, .079, .085, .099, .002], [.565, .068, .075, .1, .003], [.548, .073, .080, .1, .004]], -112, 150, (a, v) => .009 * gauss(a, .16)); B.add(shell(f, N(24), N(12), .005, { cen: f.cen }), M.steel, 'thighL', { mirror: true }); trim(f, 'v0', N(18), .0042, 'thighL', { mirror: true }); trim(f, 'v1', N(18), .0045, 'thighL', { mirror: true }); }
  { const k = { thighL: .5, shinL: .5 }, f = rings([[.580, .060, .066, .1, .004], [.545, .068, .077, .1, .006], [.500, .071, .086, .1, .008], [.455, .066, .077, .1, .005], [.418, .060, .068, .1, .002]], -118, 118, (a, v) => .016 * gauss(a, .3) * gauss(v - .5, .22) + .003 * Math.cos(v * 25) * smooth(.2, .5, Math.abs(v - .5))); B.add(shell(f, N(24), N(16), .005, { cen: f.cen }), M.steel, k, { mirror: true }); trim(f, 'v0', N(16), .0038, k, { mirror: true }); trim(f, 'v1', N(16), .0038, k, { mirror: true });
    const w = (u, v, o) => { const a = u * TAU, r = v * .047 * (1 + .10 * Math.cos(a * 5)); o.set(.178 + .010 * (1 - v * v) - .012 * v, .498 + Math.cos(a) * r, -.002 + Math.sin(a) * r); }; B.add(shell(w, 30, 4, .004, { closeU: true, cen: (v, o) => o.set(.1, .498, 0) }), M.steel, k, { mirror: true }); rivet(V(.189, .498, -.002), k, { mirror: true }, .009); }
  { const f = rings([[.440, .063, .070, .1, -.002], [.36, .066, .076, .1, -.011], [.27, .058, .066, .1, -.010], [.17, .046, .052, .1, -.006], [.125, .046, .053, .1, -.003], [.102, .052, .060, .1, 0]], -180, 180, (a, v) => .008 * gauss(a, .17) * (1 - v)); B.add(shell(f, N(26), N(16), .004, { closeU: true, cen: f.cen }), M.steel, 'shinL', { mirror: true }); trim(f, 'v0', N(26), .0045, 'shinL', { mirror: true }); trim(f, 'v1', N(26), .0038, 'shinL', { mirror: true });
    for (const y of [.34, .215]) { const r = []; for (let i = 0; i < 20; i++) r.push(onBody([[.440, .063, .070, .1, -.002], [.36, .066, .076, .1, -.011], [.27, .058, .066, .1, -.010], [.17, .046, .052, .1, -.006]], i * 18, y, .004)); B.add(tube(r, .0055, 5, true), M.strap, 'shinL', { mirror: true }); } }
  { const K = [[-.064, .026, .062], [-.03, .041, .098], [.03, .043, .104], [.08, .047, .080], [.13, .047, .056], [.18, .038, .038], [.222, .010, .016]];
    const at = z => { let i = 0; while (i < K.length - 2 && z > K[i + 1][0]) i++; const t = smooth(0, 1, (z - K[i][0]) / (K[i + 1][0] - K[i][0])); return [lerp(K[i][1], K[i + 1][1], t), lerp(K[i][2], K[i + 1][2], t)]; };
    [[-.064, .05, 5, 'footL'], [.028, .09, 4, 'footL'], [.072, .13, 3, { footL: .7, toeL: .3 }], [.112, .165, 2, 'toeL'], [.148, .222, 1, 'toeL']].forEach(([z0, z1, off, sk]) => { const f = (u, v, o) => { const z = lerp(z0, z1, v), [w, h] = at(z), a = lerp(-104, 104, u) * D, m = off * .0014 + .003 * smooth(.7, 1, v); o.set(.1 + Math.sin(a) * (w + m), .012 + Math.max(-.1, Math.cos(a)) * (h + m) + .004 * gauss(a, .15), z); }; B.add(shell(f, N(16), 6, .004, { cen: (v, o) => o.set(.1, .02, lerp(z0, z1, v)) }), M.steel, sk, { mirror: true }); });
    B.add(surf((u, v, o) => { const z = lerp(-.068, .226, v), [w] = at(clamp(z, -.064, .222)), a = u * TAU, e = Math.sin(clamp(v) * Math.PI) ** .25; o.set(.1 + Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** .5 * (w + .006) * e, .010 + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** .5 * .011, z); }, 16, 12, { closeU: true, noV: true, cen: (v, o) => o.set(.1, .01, lerp(-.068, .226, v)) }), M.leather, (x, y, z) => ({ footL: 1 - smooth(.1, .14, z), toeL: smooth(.1, .14, z) }), { mirror: true }); }
  // --- arms
  B.add(surf(rings([[1.46, .046, .052, .185, -.004], [1.40, .056, .062, .200, -.005], [1.3, .053, .057, .205, -.005], [1.2, .046, .050, .205, -.005], [1.125, .042, .046, .205, -.005], [1.05, .044, .047, .205, -.004], [.95, .036, .039, .205, -.002], [.865, .027, .032, .205, 0]]), N(16), N(24), { closeU: true, noV: true, cen: (v, o) => o.set(.204, lerp(1.46, .865, v), -.004) }), M.mail, armSkin, { mirror: true });
  const pauldron = (g, only) => {
    const o = { only }, S = (r, a0, a1, mod, sk, nv, m = M.steel) => { const f = rings(r.map(k => [k[0] , k[1] * g, k[2] * g, k[3], -.005]), a0, a1, mod); B.add(shell(f, N(30), N(nv), .005, { cen: f.cen }), m, sk, o); trim(f, 'v1', N(30), .0055, sk, o); return f; };
    S([[1.352, .080, .084, .216], [1.302, .085, .090, .221], [1.262, .088, .093, .224]], -26, 206, null, 'upArmL', 5);
    S([[1.386, .088, .094, .212], [1.342, .094, .100, .217], [1.306, .097, .103, .221]], -30, 210, null, { clavL: .15, upArmL: .85 }, 5);
    const f = S([[1.512, .010, .012, .150], [1.507, .048, .056, .160], [1.484, .080, .090, .178], [1.445, .101, .110, .194], [1.395, .106, .114, .206], [1.350, .104, .110, .214]], -46, 226, (a, v) => .008 * gauss(a - Math.PI / 2, .2) * v + .003 * Math.cos(v * 30) * smooth(.55, .75, v), { clavL: .6, upArmL: .4 }, 14);
    for (let i = 0; i < 7; i++) { const p = V(); f(.1 + i * .133, .90, p); rivet(p, { clavL: .6, upArmL: .4 }, o, .0055); }
  };
  pauldron(1.02, 'L'); pauldron(.92, 'R');
  { const k = { upArmL: .5, foreArmL: .5 }, f = rings([[1.192, .048, .051, .205, -.005], [1.158, .058, .061, .205, -.007], [1.125, .062, .070, .205, -.009], [1.092, .058, .061, .205, -.007], [1.058, .050, .053, .205, -.005]], 48, 312, (a, v) => .020 * gauss(Math.abs(a) - Math.PI, .38) * gauss(v - .5, .2)); B.add(shell(f, N(22), N(12), .004, { cen: f.cen }), M.steel, k, { mirror: true }); trim(f, 'v0', N(16), .0036, k, { mirror: true }); trim(f, 'v1', N(16), .0036, k, { mirror: true });
    const w = (u, v, o) => { const a = u * TAU, r = v * .040 * (1 + .09 * Math.cos(a * 5)); o.set(.273 + .008 * (1 - v * v) - .010 * v, 1.125 + Math.cos(a) * r, -.012 + Math.sin(a) * r); }; B.add(shell(w, 24, 3, .004, { closeU: true, cen: (v, o) => o.set(.205, 1.125, 0) }), M.brass, k, { mirror: true }); }
  { const R = [[1.066, .051, .055, .205, -.004], [1.0, .054, .058, .205, -.003], [.935, .045, .049, .205, -.001], [.895, .040, .044, .205, 0]], f = rings(R, -180, 180, a => .004 * gauss(a - Math.PI / 2, .3)); B.add(shell(f, N(22), N(10), .004, { closeU: true, cen: f.cen }), M.steel, 'foreArmL', { mirror: true }); trim(f, 'v0', N(20), .0042, 'foreArmL', { mirror: true });
    for (const y of [1.03, .965]) { const r = []; for (let i = 0; i < 18; i++) r.push(onBody(R, i * 20, y, .004)); B.add(tube(r, .005, 5, true), M.strap, 'foreArmL', { mirror: true }); }
    const g = rings([[.955, .058, .062, .205, 0], [.915, .049, .053, .205, 0], [.882, .036, .042, .205, 0], [.862, .034, .043, .205, 0]]); B.add(shell(g, N(22), 7, .004, { closeU: true, cen: g.cen }), M.steel, { foreArmL: .45, handL: .55 }, { mirror: true }); trim(g, 'v0', N(20), .0045, { foreArmL: .45, handL: .55 }, { mirror: true }); }
  B.add(surf(rings([[.885, .026, .034, .205, 0, 2.6], [.85, .027, .042, .204, 0, 3], [.81, .025, .046, .203, 0, 3], [.782, .017, .042, .203, 0, 3]]), 14, 6, { closeU: true, noV: true, cen: (v, o) => o.set(.204, lerp(.885, .782, v), 0) }), M.leather, 'handL', { mirror: true });
  { const f = rings([[.868, .032, .044, .206, 0, 2.6], [.835, .032, .049, .206, 0, 3], [.800, .031, .051, .206, 0, 3], [.780, .026, .049, .206, 0, 3]], 14, 166, (a, v) => .004 * Math.abs(Math.sin(v * 9))); B.add(shell(f, 12, 9, .004, { cen: f.cen }), M.steel, 'handL', { mirror: true }); }
  for (let i = 0; i < 4; i++) { const z = .034 - i * .0225, k = i === 3 ? .88 : i === 1 ? 1.05 : 1, c = V(.175, .790, z), pts = []; for (let j = 0; j <= 9; j++) { const a = lerp(62, 318, j / 9) * D, r = lerp(.036, .027, j / 9) * k; pts.push(V(c.x + Math.sin(a) * r, c.y + Math.cos(a) * r, z)); } B.add(tube(pts, t => .0118 * (1 - .22 * t) * (1 + .10 * Math.sin(t * 9.4)), 7), M.dark, 'handL', { mirror: true }); }
  B.add(tube([V(.200, .852, .036), V(.186, .826, .055), V(.166, .803, .060), V(.150, .785, .046), V(.143, .772, .030)], t => .0135 * (1 - .25 * t), 7), M.dark, 'handL', { mirror: true });
  // --- helm: narrow slit, breaths, brass cross
  { const mod = (a, v) => .016 * gauss(a, .24) * Math.sin(clamp(v * 1.15) * Math.PI) ** .7, f = rings(HELM, -180, 180, mod); B.add(surf(f, N(44), N(26), { closeU: true, noV: true, cen: f.cen }), M.steel, 'head');
    const P = (a, y, off) => onBody(HELM, a, y, off + .016 * gauss(a * D, .24) * Math.sin(clamp((y - 1.515) / .228) * Math.PI) ** .7);
    const slit = (u, v, o) => P(lerp(-56, 56, u), 1.668 + (v - .5) * .015 * (1 - .5 * (2 * u - 1) ** 4) - .004 * Math.cos((u - .5) * 3), .0022, o); const sf = (u, v, o) => o.copy(slit(u, v)); B.add(surf(sf, 28, 2, { cen: (v, o) => o.set(0, 1.668, 0) }), M.black, 'head');
    for (const s of [-1, 1]) { const r = []; for (let i = 0; i <= 24; i++) { const u = i / 24; r.push(P(lerp(-60, 60, u), 1.668 + s * .0098 - .004 * Math.cos((u - .5) * 3), .002)); } B.add(tube(r, .0042, 6), M.steel, 'head', { r: .3 }); }
    { const r = []; for (let i = 0; i <= 14; i++) r.push(P(0, lerp(1.528, 1.652, i / 14), .001)); B.add(tube(r, t => .0056 * (1 - .3 * t), 6), M.brass, 'head'); const r2 = []; for (let i = 0; i <= 10; i++) r2.push(P(0, lerp(1.684, 1.768, i / 10), .001)); B.add(tube(r2, .005, 6), M.brass, 'head'); }
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { const p = P(s * (20 + i * 11 + (j & 1) * 5), 1.565 + j * .017, .0002); B.add(blob(p.x, p.y, p.z, .0036, .0036, .0036, 2, 6, 4), M.black, 'head'); }
    for (const s of [-1, 1]) { const p = P(s * 21, 1.666, -.0005); B.add(blob(p.x, p.y, p.z, .0070, .0022, .0036, 2, 8, 6), { ...M.glow, e: 1.3 }, 'head', { c: [.95, .42, .12] }); } }
  // --- hood: deep, with a brim that throws a shadow and a drooping peak
  { const f = (u, v, o) => {
      const amx = lerp(166, 180, smooth(0, .30, v)), pole = smooth(1, .86, v), th = lerp(-amx, amx, u) * D, ph = v * Math.PI / 2, r = Math.cos(ph) ** .92, up = Math.cos(th), sd = Math.sin(th), top = smooth(.15, 1, up);
      const fold = (.0095 * Math.sin(th * 5 + v * 6) + .006 * Math.sin(th * 9 - v * 10) + .0035 * Math.sin(th * 15 + v * 4)) * smooth(0, .30, v) * smooth(1, .72, v), peak = gauss(up - 1, .24) * gauss(v - .74, .13) * pole;
      const crown = top * (.014 * Math.sin(clamp(v * 1.5) * Math.PI) - .040 * smooth(.32, 0, v)), wid = .108 + .021 * Math.sin(v * 2.6) + fold, hi_ = (up > 0 ? .160 + .010 * top : .168) + fold;
      const brim = .030 * smooth(.0, 1, up) - .070 * smooth(-.1, -1, up), cy = 1.648 + .030 * v * v;
      o.set(Math.sign(sd) * Math.abs(sd) ** .92 * wid * r, cy + up * hi_ * r + crown + .020 * peak, .146 + brim * (1 - v) - .290 * Math.sin(ph) - .070 * peak - .014 * smooth(-.2, -1, up) * smooth(.4, .8, v) * pole);
    }; const sk = (x, y, z) => { const h = smooth(1.50, 1.60, y); return { head: h, chest: (1 - h) * .55, neck: (1 - h) * .45 }; };
    B.add(shell(f, N(60), N(26), .010, { inner: true, cen: (v, o) => o.set(0, 1.655, lerp(.12, -.12, v)) }), M.hood, sk);
    const ed = []; for (let i = 0; i <= 50; i++) { const p = V(); f(i / 50, 0, p); p.z += .002; ed.push(p); } B.add(tube(ed, t => .0052 + .0012 * Math.sin(t * 190), 7), M.thread, sk); const ed2 = []; for (let i = 0; i <= 50; i++) { const p = V(); f(i / 50, .115, p); const c = V(0, 1.655, p.z); p.addScaledVector(p.clone().sub(c).normalize(), .002); ed2.push(p); } B.add(tube(ed2, .0026, 5), M.thread, sk);
    const seam = []; for (let i = 0; i <= 20; i++) { const p = V(); f(.5, .06 + i / 20 * .70, p); p.y += .001; seam.push(p); } B.add(tube(seam, .0032, 5), M.thread, sk); }
  // --- wolf-fur mantle: thousands of tapering locks over a dark hide
  { const R = [[1.545, .080, .088, 0, -.014], [1.515, .122, .116, 0, -.014], [1.478, .182, .146, 0, -.012], [1.428, .232, .172, 0, -.010], [1.375, .254, .186, 0, -.010], [1.335, .254, .188, 0, -.010]], mod = a => .012 * gauss(Math.abs(a) - Math.PI, .7) - .012 * gauss(a, .35), f = rings(R, -180, 180, mod);
    const sk = (x, y) => { const s = smooth(.10, .24, Math.abs(x)) * .55; return { chest: 1 - s, clavL: x > 0 ? s : 0, clavR: x < 0 ? s : 0 }; };
    B.add(surf(f, N(40), 10, { closeU: true, noV: true, cen: f.cen }), M.fur, sk, { c: [.035, .031, .030] });
    const r = rng(5), g = { p: [], n: [], uv: [], e: [], idx: [], col: [] }, p = V(), p1 = V(), du = V(), dn = V(), nr = V(), dir = V(), side = V(), c = V(), n = hi ? 3600 : 1700;
    for (let i = 0; i < n; i++) {
      const u = r(), v = r() ** .8 * .97; f(u, v, p); f(u, Math.min(1, v + .04), p1); dn.copy(p1).sub(p).normalize(); f((u + .01) % 1, v, p1); du.copy(p1).sub(p).normalize(); nr.crossVectors(dn, du).normalize(); f.cen(v, c); if (nr.dot(c.sub(p)) > 0) nr.negate();
      const L = (.050 + r() * .058) * (1 + .3 * v), w = .0034 + r() * .0044; dir.copy(dn).multiplyScalar(.95).addScaledVector(nr, .42 + r() * .35).addScaledVector(du, (r() - .5) * .8).normalize(); side.crossVectors(dir, nr).normalize().applyAxisAngle(dir, (r() - .5) * 1.7);
      const b = g.p.length / 3, sh = .45 + r() * .85, warm = r() < .3 ? 1 : 0, nn = nr.clone().multiplyScalar(.75).addScaledVector(dir, .45).normalize();
      for (let k = 0; k < 4; k++) { const t = k / 3, ww = w * (k === 0 ? .8 : k === 1 ? 1 : k === 2 ? .62 : 0), q = p.clone().addScaledVector(dir, L * t).addScaledVector(nr, -.45 * L * t * t).add(V(0, -.30 * L * t * t, 0)), cl = lerp(.030, .46, t ** 1.35) * sh; for (const s of k === 3 ? [0] : [-1, 1]) { g.p.push(q.x + side.x * ww * s, q.y + side.y * ww * s, q.z + side.z * ww * s); g.n.push(nn.x + side.x * s * .3, nn.y + side.y * s * .3, nn.z + side.z * s * .3); g.uv.push(s * .004, t * L); g.e.push(1); g.col.push(cl * (1 + .10 * warm), cl * .97, cl * (.93 - .10 * warm)); } }
      g.idx.push(b, b + 2, b + 3, b, b + 3, b + 1, b + 2, b + 4, b + 5, b + 2, b + 5, b + 3, b + 4, b + 6, b + 5);
      const A = V(g.p[b * 3], g.p[b * 3 + 1], g.p[b * 3 + 2]), C = V(g.p[b * 3 + 6], g.p[b * 3 + 7], g.p[b * 3 + 8]), E = V(g.p[b * 3 + 9], g.p[b * 3 + 10], g.p[b * 3 + 11]); if (C.sub(A).cross(E.sub(A)).dot(nr) < 0) for (let k = g.idx.length - 15; k < g.idx.length; k += 3) { const t = g.idx[k]; g.idx[k] = g.idx[k + 1]; g.idx[k + 1] = t; }
    }
    B.add(g, M.fur, sk);
    // brooch and chain
    const ch = []; for (let i = 0; i <= 12; i++) { const t = i / 12 - .5; ch.push(V(t * .17, 1.405 - .040 * (1 - 4 * t * t), .196 - .10 * t * t * 4 * .35)); } B.add(tube(ch, t => .0036 + .0016 * Math.abs(Math.sin(t * 60)), 5), M.brass, 'chest'); for (const s of [-1, 1]) B.add(blob(s * .086, 1.408, .186, .018, .018, .009, 2, 12, 6), M.brass, 'chest'); }
  // --- lantern (own bone, swings)
  { const x = .205, y0 = .98, sk = 'lantern', L = (R, m, o) => { const f = rings(R.map(r => [y0 + r[0], r[1], r[1], x, 0])); B.add(surf(f, 14, (R.length - 1) * 2, { closeU: true, noV: true, cen: f.cen }), m, sk, o); };
    const hx = .035; const ring = []; for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; ring.push(V(x + Math.cos(a) * .014, y0 - .045 + Math.sin(a) * .014, 0)); } B.add(tube(ring, .0032, 5, true), M.brass, sk);
    B.add(tube([V(x, y0, 0), V(x, y0 - .032, 0)], .0036, 5), M.brass, sk);
    L([[-.056, .004], [-.066, .016], [-.080, .026], [-.092, .050], [-.098, .054], [-.102, .050]], M.brass); L([[-.100, .034], [-.112, .037], [-.140, .040], [-.168, .038], [-.180, .034]], M.glow); L([[-.178, .048], [-.186, .054], [-.198, .052], [-.206, .030], [-.210, .004]], M.brass);
    for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, c = Math.cos(a), s = Math.sin(a), r = []; for (let k = 0; k <= 5; k++) r.push(V(x + c * (.046 + .003 * Math.sin(k / 5 * Math.PI)), y0 - .098 - k / 5 * .084, s * (.046 + .003 * Math.sin(k / 5 * Math.PI)))); B.add(tube(r, .0032, 5), M.brass, sk); }
    { const r = []; for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; r.push(V(x + Math.cos(a) * .049, y0 - .140, Math.sin(a) * .049)); } B.add(tube(r, .0026, 5, true), M.brass, sk); } void hx; }
  // --- cocoa canteen (own bone, goes to the hand when he drinks)
  { const x = -.2 - .016, y = .93 - .055, z = .055, sk = 'flask', f = (u, v, o) => { const a = u * TAU, r = .058 * Math.min(1, Math.sin(v * Math.PI) ** .35), h = Math.cos(v * Math.PI); o.set(x + Math.sign(h) * Math.abs(h) ** .55 * .026, y + Math.cos(a) * r, z + Math.sin(a) * r); };
    B.add(surf(f, 26, 14, { closeU: true, noV: true, cen: (v, o) => o.set(x, y, z) }), M.enamel, sk); const r = []; for (let i = 0; i < 26; i++) { const a = i / 26 * TAU; r.push(V(x, y + Math.cos(a) * .059, z + Math.sin(a) * .059)); } B.add(tube(r, .0065, 6, true), M.strap, sk); B.add(tube([V(x, y + .055, z), V(x, y + .078, z)], .012, 10), M.dark, sk); B.add(tube([V(x, y + .076, z), V(x, y + .094, z), V(x, y + .096, z)], t => t > .9 ? .001 : .010, 10), M.cork, sk); }
  // --- the sword: grip at the prop bone, blade along +Z, edge up/down
  { const O = [-.175, .79, 0], sk = 'propR', at = [O[0], O[1], O[2]], Z0 = .118, LEN = 1.02, W = k => lerp(.0285, .0195, k) * (k > .86 ? Math.sqrt(Math.max(0, 1 - ((k - .86) / .14) ** 1.7)) : 1), T = k => lerp(.0062, .0042, k) * (k > .9 ? lerp(1, .25, (k - .9) / .1) : 1);
    const pt = (k, j, s, o) => { const w = W(k), t = T(k), fd = lerp(.42, 1, smooth(.60, .68, k)), P = [[0, w], [t, w * .36], [t * fd, w * .25], [t * fd, -w * .25], [t, -w * .36], [0, -w]][j]; return o.set(P[0] * s, P[1], Z0 + k * LEN); };
    for (const s of [1, -1]) for (let j = 0; j < 5; j++) { const g = surf((u, v, o) => { const a = V(), b = V(); pt(v, j, s, a); pt(v, j + 1, s, b); o.lerpVectors(a, b, u); }, 1, 26, { cen: (v, o) => o.set(0, 0, Z0 + v * LEN) }); if (j === 2) for (let k = 0; k < g.uv.length / 2; k++) { g.uv[k * 2] = k % 2; g.uv[k * 2 + 1] = (g.p[k * 3 + 2] - Z0) / LEN / .66; } if (j === 0 || j === 4) for (let k = 0; k < g.e.length; k++) g.e[k] = .02; B.add(g, j === 2 ? M.rune : M.blade, sk, { at, r: j === 0 || j === 4 ? .16 : .24 }); }
    const cg = []; for (let i = 0; i <= 16; i++) { const t = i / 8 - 1; cg.push(V(0, t * .125, .104 + .026 * t * t)); } B.add(tube(cg, t => .0088 + .0052 * Math.abs(2 * t - 1) ** 3, 8), M.dark, sk, { at }); for (const s of [-1, 1]) B.add(blob(0, s * .128, .131, .0125, .0125, .0125, 2, 10, 8), M.brass, sk, { at }); B.add(blob(0, 0, .108, .014, .027, .020, 3, 14, 10), M.brass, sk, { at });
    B.add(surf((u, v, o) => { const a = u * TAU, r = (.0135 + .0022 * Math.sin(v * Math.PI)) + .0011 * Math.sin(v * 70 + a); o.set(Math.sin(a) * r * .85, Math.cos(a) * r, lerp(-.098, .096, v)); }, 12, 46, { closeU: true, noV: true, cen: (v, o) => o.set(0, 0, lerp(-.098, .096, v)) }), M.leather, sk, { at }); B.add(blob(0, 0, -.122, .017, .026, .026, 2.5, 14, 10), M.brass, sk, { at }); B.add(blob(0, 0, -.150, .006, .006, .007, 2, 8, 6), M.brass, sk, { at }); }
}

// ----------------------------------------------------------------
export function createHero(_T, { renderer, quality = 'high' } = {}) {
  const hi = quality !== 'low', sk = makeSkeleton(), index = {}; sk.list.forEach((b, i) => index[b.name] = i);
  const group = new THREE.Group(); group.name = 'hero'; group.add(sk.root); group.updateMatrixWorld(true);
  heroUniforms.uDet.value = detailTexture(); heroUniforms.uRune.value = runeTexture();
  const B = new Builder(index); sculpt(B, hi); B.bakeAO();
  const mat = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1 }), false);
  const geo = B.geometry(), mesh = new THREE.SkinnedMesh(geo, mat);
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'heroBody';
  // rivets, trims and fur throw no shadow of their own
  mesh.onBeforeShadow = () => { geo.drawRange.count = B.solid; }; mesh.onAfterShadow = () => { geo.drawRange.count = Infinity; };
  group.add(mesh); mesh.bind(new THREE.Skeleton(sk.list), new THREE.Matrix4());
  // cloak + tabard: cloth in world space
  const tex = makeCloakTexture(renderer), cmat = patch(new THREE.MeshStandardMaterial({ map: tex.map, normalMap: tex.normal, normalScale: new THREE.Vector2(.9, .9), roughness: 1, metalness: 0, alphaTest: .5, side: THREE.DoubleSide }), true);
  const cloak = new Cloth(sk.bones.chest, { nx: 22, ny: 17, sub: 2, reach: 1.12, back: .10, mat: cmat, rest(u, v, o) { const a = (u * 2 - 1) * 116 * D, r = lerp(.84, 1.62, v ** .75), f = .042 * Math.cos(a * 7.5) * smooth(.0, .5, v), y = lerp(1.435, .20, v) - .03 * (1 - Math.abs(2 * u - 1)) * v; return o.set(Math.sin(a) * (.232 * r + f), y - .02 * Math.cos(a) , -Math.cos(a) * (.176 * r + f) - .012); }, bind: sk.bind.chest, uv: (u, v) => [u, 1 - v] });
  const tabard = new Cloth(sk.bones.hips, { nx: 6, ny: 9, sub: 2, reach: .95, mat: cmat, rest(u, v, o) { const a = (u * 2 - 1) * lerp(24, 26, v) * D; return o.set(Math.sin(a) * .19 * (1 + v * .12), lerp(.985, .42, v), .158 * Math.cos(a) + .018 + v * .045); }, bind: sk.bind.hips, uv: (u, v) => [lerp(.36, .64, u), lerp(.52, 0, v)], flip: true });
  const world = new THREE.Group(); world.name = 'heroCloth'; world.add(cloak.mesh, tabard.mesh);
  const light = new THREE.PointLight(0xffa04a, 3, 9, 1.35); light.name = 'heroLantern'; const lampAt = V(.52, .95, .50);   // it stands in the scene, not in the group: hiding him must not change the number of lights
  // the cloth lives in world space, so it hangs beside the group in the scene
  group.addEventListener('added', () => { if (group.parent && world.parent !== group.parent) group.parent.add(world, light); });

  const hero = {
    group, world, bones: sk.bones, bind: sk.bind, list: sk.list, mesh, cloak, tabard, light, uniforms: heroUniforms, height: 1.78, clothMat: cmat,
    sword: { bone: sk.bones.propR, base: V(0, 0, .13), tip: V(0, 0, 1.135) }, swordBase: V(), swordTip: V(), lanternPos: V(),
    snow: .22, lampPower: 11, life: 1, lifeS: 1, flare: 0, charge: 0, fire: 0, hurt: 0, lamp: 1, visible: true, time: 0, wind: V(.6, 0, .3),
    setSnow(x) { hero.snow = x; }, addSnow(x) { hero.snow = Math.min(.44, hero.snow + x); }, blood: 0, addBlood(x) { hero.blood = Math.min(.85, hero.blood + x); }, setCharge(x) { hero.charge = x; }, setFire(x) { hero.fire = x; }, flash(k = 1) { hero.hurt = k; }, setDissolve(x) { heroUniforms.uDissolve.value = x; },
    setVisible(b) { hero.visible = b; group.visible = b; if (b && hero._vis === false) { hero._vis = world.visible = true; group.updateMatrixWorld(true); for (const c of [cloak, tabard]) { c.reset(); c.step(1e-3, hero, hero.wind, 0); } } }, reset() { hero.snow = .22; hero.charge = hero.fire = hero.hurt = 0; hero.lamp = 1; hero.life = hero.lifeS = 1; hero.flare = 0; hero.blood = 0; heroUniforms.uBlood.value = 0; heroUniforms.uDissolve.value = 0; cloak.reset(); tabard.reset(); },
    /** shader state, sockets and cloth. Runs after the pose is written. */
    update(dt, env = {}) {
      hero.time += dt; const U = heroUniforms; U.uHTime.value = hero.time; hero.snow = Math.max(.20, hero.snow - dt * .07); U.uSnow.value += (hero.snow - U.uSnow.value) * Math.min(1, dt * 9); U.uCharge.value = hero.charge; U.uBlood.value += (hero.blood - U.uBlood.value) * Math.min(1, dt * 6); U.uFire.value = hero.fire; hero.hurt = Math.max(0, hero.hurt - Math.max(dt * 5, .035)); U.uHurt.value = hero.hurt;
      // his lantern burns with his life: it gutters when he is close to death, flares when he drinks or strikes true, and goes out with him
      hero.lifeS += (hero.life - hero.lifeS) * Math.min(1, dt * 3.5); hero.flare *= Math.exp(-dt * 3); const weak = 1 - hero.lifeS, gut = weak > .55 ? Math.max(0, Math.sin(hero.time * 7.3) * Math.sin(hero.time * 3.1 + 2) - .35) * (weak - .5) * 1.6 : 0;
      const fl = (1 + .07 * Math.sin(hero.time * 13.1) + .05 * Math.sin(hero.time * 23.7 + 1) + .04 * Math.sin(hero.time * 5.3)) * Math.max(0, (hero.lifeS <= .001 ? hero.lifeS * 100 : .17 + .83 * hero.lifeS) - gut) + hero.flare; U.uLamp.value = hero.lamp * fl; light.intensity = hero.lampPower * hero.lamp * fl;
      // in the sack: cloak and lantern go with him, and the cloth starts fresh when he is shaken out
      const vis = group.visible && hero.visible; if (vis !== hero._vis) { hero._vis = vis; world.visible = vis; if (vis) { cloak.reset(); tabard.reset(); } } if (!vis) light.intensity = 0; lampAt.y += (sk.bones.hips.position.y * .75 + .22 - lampAt.y) * Math.min(1, dt * 6);
      group.updateMatrixWorld(true); light.position.copy(lampAt).applyMatrix4(group.matrixWorld); const m = sk.bones.propR.matrixWorld; hero.swordBase.copy(hero.sword.base).applyMatrix4(m); hero.swordTip.copy(hero.sword.tip).applyMatrix4(m); hero.lanternPos.set(0, -.14, 0).applyMatrix4(sk.bones.lantern.matrixWorld);
      if (dt > 0) { const w = env.wind || hero.wind; cloak.step(dt, hero, w, env.ground || 0); tabard.step(dt, hero, w, env.ground || 0); } else { cloak.follow(); tabard.follow(); }
    },
  };
  hero.update(1e-4); return hero;
}
