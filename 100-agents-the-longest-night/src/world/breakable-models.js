// The smashable props of the arena, each built twice from one description: whole, and in the pieces it breaks into.
import * as THREE from 'three';
import { box, prism, ball, lump, clip, shatter, shellShards, massOf, faceNormal, rng } from './fracture.js';

const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
// pattern numbers, see the shader in breakables.js
export const PAT = { plain: 0, wood: 1, paper: 2, candy: 3, snow: 4, glass: 5, coal: 6, metal: 7, cloth: 8, bone: 9 };
const M = (hex, rough, metal, pat, emis = 0) => ({ c: lin(hex), rough, metal, pat, emis });
const MAT = {
  paper: M(0x4a1c1e, 0.62, 0, PAT.paper), card: M(0x6b5a45, 0.95, 0, PAT.plain), ribbon: M(0xb79c66, 0.5, 0, PAT.cloth),
  snow: M(0xa9b8d0, 0.86, 0, PAT.snow), coal: M(0x101014, 0.5, 0, PAT.coal),
  wood: M(0x57432f, 0.82, 0, PAT.wood), woodIn: M(0x8a6b48, 0.95, 0, PAT.wood), dark: M(0x33271f, 0.85, 0, PAT.wood),
  iron: M(0x767e8f, 0.42, 0.25, PAT.metal), steel: M(0xb4bdcc, 0.32, 0.25, PAT.metal), gold: M(0xd0a055, 0.38, 0.2, PAT.metal),
  bone: M(0xb8ae98, 0.7, 0, PAT.bone), scarf: M(0x5b2a28, 0.95, 0, PAT.cloth), leather: M(0x2a201b, 0.7, 0, PAT.cloth),
  glassR: M(0x7486a3, 0.08, 0.1, PAT.glass, 1), glassG: M(0xa8823e, 0.1, 0.2, PAT.glass, 1), glassIn: M(0xd8c090, 0.25, 0.6, PAT.plain),
  carrot: M(0x8a4a22, 0.7, 0, PAT.cloth), ice: M(0x7d9cc0, 0.14, 0, PAT.plain), stone: M(0x59637a, 0.92, 0, PAT.bone), brick: M(0x5a3a34, 0.95, 0, PAT.bone),
  candy: M(0xb9ad9a, 0.22, 0, PAT.candy), drum: M(0xb3a897, 0.4, 0, PAT.candy), candyIn: M(0xcfc4b2, 0.55, 0, PAT.plain), void: M(0x05060a, 1, 0, PAT.plain),
};

const m4 = (at = [0, 0, 0], rot = [0, 0, 0], s = 1) => new THREE.Matrix4().compose(
  new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
  Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));

/** Lumpy hand-packed snow: moves points along the normal by smooth waves. */
const lumpy = (amp, f, o = 0) => (p) => {
  const n = Math.sin(p[0] * f + o) * Math.sin(p[1] * f * 1.13 + o * 2 + 1) + 0.6 * Math.sin(p[2] * f * 1.7 + o * 3 + p[0] * f) + 0.35 * Math.sin(p[1] * f * 3.1 + p[2] * f * 2.3 + o);
  const k = 1 + amp * n; return [p[0] * k, p[1] * k, p[2] * k];
};

/** Snow lying on a ball: thick in the middle (direction a), its wandering edge runs out under the surface at angle T. */
const cushion = (a, r, T, o) => (p) => {
  const d = p[0] * a[0] + p[1] * a[1] + p[2] * a[2], x = p[0] - a[0] * d, y = p[1] - a[1] * d, z = p[2] - a[2] * d, s = Math.hypot(x, y, z) || 1e-9;
  const t = Math.atan2(s, d), f = Math.atan2(z, x), k = Math.min(1.15, t / T);
  const q = t * (1 + k * (0.15 * Math.sin(3 * f + o) + 0.08 * Math.sin(5 * f + 2 * o + 1) + 0.05 * Math.sin(11 * f + o)));
  const R = r * (1.06 - 0.08 * k ** 3 + 0.007 * Math.sin(p[0] * 21 + o) * Math.sin(p[2] * 19 + 2 * o)), S = Math.sin(q) * R / s, C = Math.cos(q) * R;
  return [a[0] * C + x * S, a[1] * C + y * S, a[2] * C + z * S];
};

const drift = (P, w, d, seed) => {
  P.solid(clip(ball(0.5, 14, 6), [0, -1, 0], 0.02), MAT.snow, { at: [0, -0.065, 0], scale: [w * 1.3, 0.29, d * 1.3], warp: lumpy(0.05, 4, seed), pieces: [] });
  for (let i = 0; i < 4; i++) P.solid(lump(0.07 + 0.03 * (i % 3), seed * 7 + i, 16), MAT.snow, { at: [(i % 2 - 0.5) * w * 0.8, 0.08, ((i >> 1) - 0.5) * d * 0.8], hidden: true });
};

class Mesh3 {
  constructor() { this.k = 0; this.cap = 0; this.p = new Float64Array(0); this.n = this.c = this.o = this.m = new Float32Array(0); }
  /** Room for so many more vertices. */
  room(more) {
    if (this.k + more <= this.cap) return;
    const cap = this.cap = this.k ? Math.max(this.k + more, this.cap * 2) : more, big = (A, a, w) => { const b = new A(cap * w); b.set(a); return b; };
    this.p = big(Float64Array, this.p, 3); this.n = big(Float32Array, this.n, 3); this.c = big(Float32Array, this.c, 3); this.o = big(Float32Array, this.o, 3); this.m = big(Float32Array, this.m, 4);
  }
  put(px, py, pz, nx, ny, nz, o, mat) {
    if (this.k === this.cap) this.room(Math.max(64, this.cap));
    const i = this.k * 3, j = this.k * 4, c = mat.c, { p, n, m } = this; this.k++;
    p[i] = px; p[i + 1] = py; p[i + 2] = pz; n[i] = nx; n[i + 1] = ny; n[i + 2] = nz;
    this.o[i] = o[0]; this.o[i + 1] = o[1]; this.o[i + 2] = o[2]; this.c[i] = c[0]; this.c[i + 1] = c[1]; this.c[i + 2] = c[2];
    m[j] = mat.rough; m[j + 1] = mat.metal; m[j + 2] = mat.emis; m[j + 3] = mat.pat;
  }
  vert(p, n, o, mat) { this.put(p[0], p[1], p[2], n[0], n[1], n[2], o, mat); }
  geometry(center) {
    const g = new THREE.BufferGeometry(), k = this.k, p = new Float32Array(this.p.subarray(0, k * 3)), cut = (a, w) => new THREE.BufferAttribute(a.length === k * w ? a : a.slice(0, k * w), w);
    if (center) { const x = center[0], y = center[1], z = center[2]; for (let i = 0; i < p.length; i += 3) { p[i] -= x; p[i + 1] -= y; p[i + 2] -= z; } }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', cut(this.n, 3));
    g.setAttribute('aCol', cut(this.c, 3)); g.setAttribute('aObj', cut(this.o, 3)); g.setAttribute('aMat', cut(this.m, 4));
    return g;
  }
}

const _v = new THREE.Vector3(), _nm = new THREE.Matrix3(), PX = [], NX = [];
function emitSolid(out, solid, mat, inner, matrix, warp) {
  _nm.getNormalMatrix(matrix);
  const flip = matrix.determinant() < 0, W = warp; let more = 0;
  for (const f of solid.faces) more += (f.pts.length - 2) * 3;
  out.room(more);
  for (const f of solid.faces) {
    const use = f.inner ? inner : mat, F = f.pts, pts = W ? F.map(W) : F, bent = f.nf && !f.inner, flat = bent ? null : faceNormal(pts);
    for (let i = 0; i < pts.length; i++) {
      let n = flat;
      if (bent) {
        n = f.nf(f.pts[i]);
        if (warp) {                                          // slope of the lumps, by differences along two tangents
          const p = f.pts[i], u = Math.abs(n[1]) < 0.9 ? [n[2], 0, -n[0]] : [1, 0, 0], e = 0.01;
          const t = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]];
          const a = W([p[0] + u[0] * e, p[1] + u[1] * e, p[2] + u[2] * e]), b = W([p[0] + t[0] * e, p[1] + t[1] * e, p[2] + t[2] * e]), q = pts[i];
          const A = [a[0] - q[0], a[1] - q[1], a[2] - q[2]], B = [b[0] - q[0], b[1] - q[1], b[2] - q[2]];
          const c = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]];
          const l = Math.hypot(c[0], c[1], c[2]) || 1; c[0] /= l; c[1] /= l; c[2] /= l;
          if (c[0] * n[0] + c[1] * n[1] + c[2] * n[2] < 0) { c[0] = -c[0]; c[1] = -c[1]; c[2] = -c[2]; }
          n = c;
        }
      }
      const q = pts[i], j = i * 3;
      _v.set(q[0], q[1], q[2]).applyMatrix4(matrix); PX[j] = _v.x; PX[j + 1] = _v.y; PX[j + 2] = _v.z;
      _v.set(n[0], n[1], n[2]).applyMatrix3(_nm).normalize(); NX[j] = _v.x; NX[j + 1] = _v.y; NX[j + 2] = _v.z;
    }
    for (let i = 1; i + 1 < pts.length; i++) for (let e = 0; e < 3; e++) {
      const k = e === 0 ? 0 : (e === 1) === flip ? i + 1 : i, j = k * 3;
      out.put(PX[j], PX[j + 1], PX[j + 2], NX[j], NX[j + 1], NX[j + 2], F[k], use);
    }
  }
}
function emitRaw(out, geo, mat, matrix) {
  const g = geo.index ? geo.toNonIndexed() : geo, P = g.attributes.position, N = g.attributes.normal;
  _nm.getNormalMatrix(matrix); out.room(P.count);
  for (let i = 0; i < P.count; i++) {
    const o = [P.getX(i), P.getY(i), P.getZ(i)];
    _v.fromBufferAttribute(P, i).applyMatrix4(matrix); const p = [_v.x, _v.y, _v.z];
    _v.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize(); out.vert(p, [_v.x, _v.y, _v.z], o, mat);
  }
}

class Proto {
  constructor(kind, o) { Object.assign(this, { kind, r: 0.5, h: 1, tough: 1 }, o); this.whole = new Mesh3(); this.chunks = []; this.groups = {}; }
  /** A solid part. k = into how many pieces; hidden = only seen once it is broken (what's inside). */
  solid(s, mat, { at, rot, scale, k = 1, seed = 1, inner = mat, warp, hidden = false, round = 0, dens = 1, pieces } = {}) {
    const X = m4(at, rot, scale), det = Math.abs(X.determinant());
    if (!hidden) emitSolid(this.whole, s, mat, inner, X, warp);
    for (const q of pieces || shatter(s, k, seed)) {
      const out = new Mesh3(); emitSolid(out, q, mat, inner, X, warp);
      const w = massOf(q), c = new THREE.Vector3(...w.c).applyMatrix4(X);
      this.chunk(out, [c.x, c.y, c.z], Math.max(w.v * det * dens, 1e-5), mat, round);
    }
    return this;
  }
  /** Any three.js geometry, stays in one piece. Same group = one piece together. */
  raw(geo, mat, { at, rot, scale, group, hidden = false, dens = 1 } = {}) {
    const X = m4(at, rot, scale);
    if (!hidden) emitRaw(this.whole, geo, mat, X);
    const key = group || 'g' + Object.keys(this.groups).length;
    const g = (this.groups[key] ||= { mesh: new Mesh3(), mat, dens });
    emitRaw(g.mesh, geo, mat, X);
    return this;
  }
  chunk(mesh, c, mass, mat, round = 0) {
    const P = mesh.p, end = mesh.k * 3, sup = [];
    for (let i = 0; i < 8; i++) {                            // 8 points it can stand on
      const x = i & 1 ? 1 : -1, y = i & 2 ? 1 : -1, z = i & 4 ? 1 : -1; let b = -1e9, at = 0;
      for (let j = 0; j < end; j += 3) { const v = P[j] * x + P[j + 1] * y + P[j + 2] * z; if (v > b) { b = v; at = j; } }
      sup.push(P[at] - c[0], P[at + 1] - c[1], P[at + 2] - c[2]);
    }
    let k2 = 0, R = 0; for (let i = 0; i < 24; i += 3) { const q = sup[i] ** 2 + sup[i + 1] ** 2 + sup[i + 2] ** 2; k2 += q / 8; R = Math.max(R, Math.sqrt(q)); }
    this.chunks.push({ mesh, c, mass, sup: new Float32Array(sup), k2: Math.max(k2 * 0.55, 1e-4), R, pat: mat.pat, round });
  }
  done() {
    for (const g of Object.values(this.groups)) {
      const P = g.mesh.p, end = g.mesh.k * 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (let a = 0; a < 3; a++) { let l = 1e9, h = -1e9; for (let i = a; i < end; i += 3) { const v = P[i]; if (v < l) l = v; if (v > h) h = v; } lo[a] = l; hi[a] = h; }
      const c = [0, 1, 2].map((a) => (lo[a] + hi[a]) / 2);
      this.chunk(g.mesh, c, (hi[0] - lo[0]) * (hi[1] - lo[1]) * (hi[2] - lo[2]) * 0.3 * g.dens, g.mat);
    }
    this.geometry = this.whole.geometry();
    for (const c of this.chunks) { c.geometry = c.mesh.geometry(c.c); c.mesh = null; }
    this.whole = this.groups = null;
    return this;
  }
}

/** A band of cloth along a line of points in the XY plane, `w` wide in Z, `t` thick. */
function strip(pts, w, t) {
  const g = new THREE.BufferGeometry(), p = [], n = pts.length;
  const nor = pts.map((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l * t / 2, (b[0] - a[0]) / l * t / 2]; });
  const quad = (a, b, c, d) => p.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i + 1 < n; i++) {
    const A = pts[i], B = pts[i + 1], a = nor[i], b = nor[i + 1], z = w / 2;
    quad([A[0] + a[0], A[1] + a[1], z], [B[0] + b[0], B[1] + b[1], z], [B[0] + b[0], B[1] + b[1], -z], [A[0] + a[0], A[1] + a[1], -z]);
    quad([A[0] - a[0], A[1] - a[1], -z], [B[0] - b[0], B[1] - b[1], -z], [B[0] - b[0], B[1] - b[1], z], [A[0] - a[0], A[1] - a[1], z]);
    quad([A[0] - a[0], A[1] - a[1], z], [B[0] - b[0], B[1] - b[1], z], [B[0] + b[0], B[1] + b[1], z], [A[0] + a[0], A[1] + a[1], z]);
    quad([A[0] + a[0], A[1] + a[1], -z], [B[0] + b[0], B[1] + b[1], -z], [B[0] - b[0], B[1] - b[1], -z], [A[0] - a[0], A[1] - a[1], -z]);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
  return g;
}
const loop = (rx, ry, a0, a1, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [Math.cos(a) * rx, Math.sin(a) * ry]; });
/** Turned on a lathe. The outside is right only if its points run from bottom to top (else you look into it). */
const lathe = (pts, seg = 18) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);

function gift(name, w, h, d, k) {
  const P = new Proto('gift', { name, r: Math.hypot(w, d) * 0.5, h: h + 0.15, hx: w / 2, hz: d / 2 }), t = 0.035, in2 = { inner: MAT.card };
  P.solid(box(w, h, t), MAT.paper, { at: [0, h / 2, d / 2 - t / 2], k, seed: 11, ...in2 });
  P.solid(box(w, h, t), MAT.paper, { at: [0, h / 2, -d / 2 + t / 2], k, seed: 12, ...in2 });
  P.solid(box(t, h, d - 2 * t), MAT.paper, { at: [w / 2 - t / 2, h / 2, 0], k: k - 1, seed: 13, ...in2 });
  P.solid(box(t, h, d - 2 * t), MAT.paper, { at: [-w / 2 + t / 2, h / 2, 0], k: k - 1, seed: 14, ...in2 });
  P.solid(box(w + 0.07, 0.12, d + 0.07, 0.018), MAT.paper, { at: [0, h - 0.02, 0], k: 3, seed: 15, ...in2 });
  const b = 0.13 * Math.min(1, w), cy = h * 0.62, R = MAT.ribbon;            // the ribbon crosses high: from afar it is a grave
  for (const s of [1, -1]) {
    P.solid(box(b, h - 0.08, 0.02), R, { at: [0, (h - 0.08) / 2, s * (d / 2 + 0.008)], k: 2, seed: 20 + s });
    P.solid(box(w + 0.03, b, 0.02), R, { at: [0, cy, s * (d / 2 + 0.01)], k: 2, seed: 24 + s });
    P.solid(box(0.02, b, d + 0.02), R, { at: [s * (w / 2 + 0.01), cy, 0], k: 1 });
    P.solid(box(b, 0.14, 0.02), R, { at: [0, h - 0.02, s * (d / 2 + 0.043)] });
  }
  P.solid(box(b, 0.022, d + 0.1), R, { at: [0, h + 0.048, 0], k: 2, seed: 30 });
  P.solid(box(w + 0.1, 0.022, b), R, { at: [0, h + 0.05, 0], k: 2, seed: 31 });
  for (const s of [1, -1]) {                                                // the bow: two loops and two tails
    P.raw(strip(loop(0.17, 0.085, Math.PI, -Math.PI, 9).map(([x, y]) => [x + 0.17, y + 0.02 + x * 0.35]), b * 0.9, 0.014), R, { at: [0, h + 0.1, 0], rot: [0, s > 0 ? 0.4 : Math.PI + 0.4, 0], group: 'bow' });
    P.raw(strip([[0, 0], [0.09, 0.05], [0.19, 0.03], [0.29, -0.03]], b * 0.8, 0.012), R, { at: [0, h + 0.08, 0], rot: [0, 1.5 + (s > 0 ? 0 : Math.PI), 0], group: 'bow' });
  }
  P.raw(new THREE.SphereGeometry(0.05, 7, 5), R, { at: [0, h + 0.11, 0], scale: [1, 0.8, 1.2], group: 'bow' });
  const dome = clip(ball(0.5, 13, 8), [0, -1, 0], 0.02);
  P.solid(dome, MAT.snow, { at: [-w * 0.07, h + 0.045, -d * 0.04], scale: [w * 0.92, 0.21, d * 1.02], warp: lumpy(0.07, 7, w * 3), k: 4, seed: 41 });
  drift(P, w * 1.75, d * 2.1, 42);
  for (let i = 0; i < 6; i++) P.solid(lump(0.085 + 0.02 * (i % 3), 60 + i + (w * 100 | 0)), MAT.coal, { at: [((i % 3) - 1) * w * 0.24, 0.18 + 0.17 * i * Math.min(h, 1) * 0.9, (i % 2 - 0.5) * d * 0.3], hidden: true, dens: 1.6 });
  return P.done();
}

function crate() {
  const s = 0.95, P = new Proto('crate', { name: 'crate', r: 0.62, h: 1.05, tough: 1.2 }), t = 0.045, pw = s / 4, opt = { inner: MAT.woodIn };
  const plank = (at, rot, seed, len = s, mat = MAT.wood, w = pw - 0.014, k = 2) => P.solid(box(len, w, t), mat, { at, rot, k, seed, ...opt });
  for (let side = 0; side < 4; side++) {
    const a = side * Math.PI / 2, S = Math.sin(a), C = Math.cos(a), off = s / 2 - t / 2;
    for (let i = 0; i < 4; i++) plank([S * off, pw * (i + 0.5) + 0.02, C * off], [0, a, 0], 100 + side * 8 + i, side % 2 ? s - 2 * t : s);
    for (const x of [-1, 1]) plank([S * (off + t) + C * x * (s / 2 - 0.06), s / 2 + 0.02, C * (off + t) - S * x * (s / 2 - 0.06)], [0, a, Math.PI / 2], 140 + side * 3 + x, s + 0.02, MAT.dark, 0.12, 1);
    plank([S * (off + t * 0.9), s / 2 + 0.02, C * (off + t * 0.9)], [0, a, side % 2 ? 0.72 : -0.72], 160 + side, s * 1.12, MAT.dark, 0.1, 2);
  }
  for (let i = 0; i < 4; i++) plank([0, s + 0.02, pw * (i + 0.5) - s / 2], [Math.PI / 2, 0, (i - 1.5) * 0.012], 180 + i, s + 0.06);
  const dome = clip(ball(0.5, 13, 8), [0, -1, 0], 0.02);
  P.solid(dome, MAT.snow, { at: [0.03, s + 0.04, -0.03], scale: [0.86, 0.24, 0.88], warp: lumpy(0.07, 6, 2), k: 4, seed: 43 });
  drift(P, 1.85, 1.85, 44);
  for (let i = 0; i < 4; i++) P.solid(ball(0.13, 10, 7), i % 2 ? MAT.glassG : MAT.glassR, { at: [(i % 2 - 0.5) * 0.4, 0.25 + 0.2 * i, ((i >> 1) - 0.5) * 0.4], hidden: true, round: 0.13, dens: 0.35 });
  return P.done();
}

function bone(len) { const r = 0.028; return lathe([[0, -len / 2 - r], [r * 1.5, -len / 2 - r * 0.5], [r * 1.6, -len / 2 + r], [r * 0.8, -len / 2 + r * 3], [r * 0.75, len / 2 - r * 3], [r * 1.7, len / 2 - r], [r * 1.5, len / 2 + r * 0.6], [0, len / 2 + r]], 9); }

function helm(P, y, tilt) {
  const o = { at: [0, y, 0.01], rot: tilt, group: 'helm', dens: 3 };
  P.raw(lathe([[0.001, 0.335], [0.03, 0.31], [0.1, 0.26], [0.165, 0.17], [0.185, 0.06], [0.185, -0.08], [0.2, -0.13], [0.185, -0.14], [0.172, -0.08], [0.172, 0.05]].reverse(), 14), MAT.iron, o);
  const X = m4(o.at, tilt), at = (p, r) => {                   // everything on it tilts with it
    const c = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
    X.clone().multiply(m4(p, r)).decompose(c, q, new THREE.Vector3()); e.setFromQuaternion(q);
    return { ...o, at: c.toArray(), rot: [e.x, e.y, e.z] };
  };
  P.raw(new THREE.TorusGeometry(0.18, 0.015, 4, 9, 1.9), MAT.void, at([0, 0.03, 0], [Math.PI / 2, 0, Math.PI / 2 - 0.95]));   // the eye slit, bent round the front
  P.raw(new THREE.BoxGeometry(0.03, 0.27, 0.05), MAT.gold, at([0, 0.03, 0.178], [0, 0, 0]));
  P.raw(new THREE.TorusGeometry(0.187, 0.013, 4, 14), MAT.gold, at([0, 0.075, 0], [Math.PI / 2, 0, 0]));
}
function sword(P, at, rot, group = 'sword', hidden = false) {
  const X = m4(at, rot), put = (geo, mat, y, r = [0, 0, 0], s = 1) => { const m = X.clone().multiply(m4([0, y, 0], r, s)); const p = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(); m.decompose(p, q, sc); const e = new THREE.Euler().setFromQuaternion(q); P.raw(geo, mat, { at: p.toArray(), rot: [e.x, e.y, e.z], scale: sc.toArray(), group, hidden, dens: 4 }); };
  put(new THREE.CylinderGeometry(0.036, 0.03, 0.92, 4), MAT.steel, -0.5, [0, Math.PI / 4, 0], [1, 1, 0.28]);
  put(new THREE.BoxGeometry(0.3, 0.035, 0.045), MAT.iron, 0); put(new THREE.CylinderGeometry(0.016, 0.019, 0.22, 8), MAT.leather, 0.12); put(new THREE.SphereGeometry(0.034, 10, 8), MAT.gold, 0.25);
}

function knight(v) {
  const P = new Proto('knight', { name: 'knight' + v, r: 0.55, h: 1.95, tough: 1.3 }), wob = v * 1.7;
  P.solid(ball(0.56, 21, 12, 0.86), MAT.snow, { at: [0, 0.42, 0], warp: lumpy(0.045, 6, wob), k: 15, seed: 50 + v });
  P.solid(ball(0.41, 19, 11, 0.92), MAT.snow, { at: [0.03 * v, 1.04, 0.02], warp: lumpy(0.05, 8, wob + 1), k: 11, seed: 60 + v });
  const hx = 0.02 * v, lean = v ? -0.1 : 0.08;
  P.solid(ball(0.27, 17, 10, 0.95), MAT.snow, { at: [hx, 1.56, 0.03], warp: lumpy(0.035, 11, wob + 2), k: 5, seed: 70 + v });
  helm(P, 1.76, [-0.3, 0.12 - 0.3 * v, lean]);
  P.solid(clip(ball(0.5, 13, 8), [0, -1, 0], 0.02), MAT.snow, { at: [hx - 0.01, 1.9, -0.045], rot: [-0.3, 0, lean], scale: [0.4, 0.46, 0.4], warp: lumpy(0.05, 8, v + 2), k: 2, seed: 75 + v });
  for (const e of [-1, 1]) P.solid(lump(0.04, 90 + e + v), MAT.coal, { at: [hx + e * 0.095, 1.585 + (e > 0 ? 0.012 * v : 0), 0.275], scale: [1, 1.15, 0.8] });
  for (let i = 0; i < 5; i++) P.solid(lump(0.02, 95 + i), MAT.coal, { at: [hx + (i - 2) * 0.046, 1.445 + (i - 2) ** 2 * (v ? 0.008 : -0.005), 0.268 - Math.abs(i - 2) * 0.012] });
  P.raw(new THREE.ConeGeometry(0.032, 0.27, 9), MAT.carrot, { at: [hx + 0.01, 1.52, 0.41], rot: [Math.PI / 2 + 0.12, 0, 0.1 - 0.25 * v], group: 'nose' });
  P.raw(new THREE.TorusGeometry(0.245, 0.06, 6, 15), MAT.scarf, { at: [0.02 * v, 1.335, 0.03], rot: [Math.PI / 2 - 0.12, 0.08, 0], scale: [1, 1, 1.15], group: 'scarf' });
  P.raw(strip([[0, 0], [0.03, -0.14], [-0.01, -0.3], [0.05, -0.47], [0.03, -0.6]], 0.15, 0.03), MAT.scarf, { at: [0.15, 1.3, 0.24], rot: [0, 1.2, 0], group: 'scarf' });
  for (let i = 0; i < 3; i++) P.solid(lump(0.042, 80 + i), MAT.coal, { at: [0.02 * v, 1.2 - i * 0.16, 0.4 - (i === 1 ? -0.015 : 0.01)] });
  if (v === 0) sword(P, [0.4, 1.12, 0.36], [-0.12, 0.5, 0.1]);                        // planted in front of him, both hands gone
  else sword(P, [0.0, 1.17, 0.66], [Math.PI / 2 - 0.25, 0, 0.15]);                     // run through with his own sword
  P.raw(new THREE.CylinderGeometry(0.02, 0.028, 0.85, 7), MAT.dark, { at: [-0.62, 1.22, 0.05], rot: [0.2, 0.2, 1.05], group: 'arm' });
  P.raw(new THREE.CylinderGeometry(0.009, 0.014, 0.25, 5), MAT.dark, { at: [-0.86, 1.43, 0.168], rot: [0.5, 0, 0.35], group: 'arm' });
  P.raw(new THREE.SphereGeometry(0.115, 14, 11), MAT.bone, { at: [0, 1.5, 0.02], scale: [0.86, 1, 1.05], group: 'skull', hidden: true });
  P.raw(new THREE.BoxGeometry(0.11, 0.075, 0.1), MAT.bone, { at: [0, 1.4, 0.06], group: 'skull', hidden: true });
  for (const s of [-1, 1]) P.raw(new THREE.SphereGeometry(0.03, 8, 6), MAT.void, { at: [s * 0.042, 1.495, 0.118], group: 'skull', hidden: true });
  for (let i = 0; i < 6; i++) P.raw(bone(0.3 + (i % 3) * 0.07), MAT.bone, { at: [(i % 2 - 0.5) * 0.25, 0.4 + i * 0.13, (i % 3 - 1) * 0.12], rot: [i, i * 2, i * 0.7], hidden: true });
  return P.done();
}

function bauble(v) {
  const r = v ? 0.52 : 0.68, y = r * 0.72, P = new Proto('bauble', { name: 'bauble' + v, r: r * 0.95, h: y + r + 0.15, tough: 0.7 }), mat = v ? MAT.glassG : MAT.glassR;
  const tilt = v ? [0.35, 0, 0.5] : [0.25, 0, -0.42];
  P.solid(ball(r, 24, 14), mat, { at: [0, y, 0], rot: tilt, pieces: shellShards(r, v ? 20 : 26, 0.022, 7 + v, 14, 9), inner: MAT.glassIn });
  const up = new THREE.Vector3(0, r, 0).applyEuler(new THREE.Euler(...tilt)).add(new THREE.Vector3(0, y, 0)).toArray();
  P.raw(lathe([[0.001, 0.1], [0.1, 0.095], [0.125, 0.07], [0.125, 0], [0.145, -0.03]].reverse(), 11), MAT.gold, { at: up, rot: tilt, group: 'cap', dens: 2 });
  P.raw(new THREE.TorusGeometry(0.06, 0.012, 4, 10), MAT.gold, { at: new THREE.Vector3(0, r + 0.14, 0).applyEuler(new THREE.Euler(...tilt)).add(new THREE.Vector3(0, y, 0)).toArray(), rot: tilt, group: 'cap' });
  drift(P, r * 3, r * 3, 45 + v);
  const lie = [v ? -0.287 : 0.306, 0.94, v ? 0.172 : -0.184], n = Math.hypot(...lie), a = lie.map((c) => c / n), T = 0.56;   // where the snow lies, how far down it reaches
  P.solid(clip(ball(r, 26, 22), a.map((c) => -c), -r * Math.cos(T), true), MAT.snow, { at: [0, y, 0], warp: cushion(a, r, T, v * 2 + 1), k: 2, seed: 47 });
  return P.done();
}

function candy() {
  const P = new Proto('candy', { name: 'candy', r: 0.2, h: 1.7, tough: 0.6 }), r = 0.078, H = 1.3, R = 0.25, bend = Math.PI * 1.14, L = H + bend * R, seg = 10;
  const axis = (s) => {                                       // point, direction and side of the middle line at length s
    if (s <= H) return { p: [0, s, 0], d: [0, 1] };
    const a = Math.min(bend, (s - H) / R); return { p: [R - Math.cos(a) * R, H + Math.sin(a) * R, 0], d: [Math.sin(a), Math.cos(a)] };
  };
  const tube = (out, s0, s1, cut0, cut1) => {
    const n = Math.max(1, Math.ceil((s1 - s0) / (s1 > H && s0 > 0 ? 0.075 : s1 > H ? 0.13 : 0.3))), at = (i, j) => {
      const a = (j / seg) * Math.PI * 2, f = i / n, sl = (cut0 * (1 - f) + cut1 * f) * Math.sin(a + f), tip = s1 >= L && i === n ? 0.72 : 1;
      const s = s0 + (s1 - s0) * f + sl, x = axis(Math.max(0, Math.min(L, s))), ca = Math.cos(a), sa = Math.sin(a), nx = [x.d[1] * ca, -x.d[0] * ca, sa];
      const w = 1 + 0.03 * Math.sin(s * 23 + a * 2);
      return { p: [x.p[0] + nx[0] * r * w * tip, x.p[1] + nx[1] * r * w * tip, nx[2] * r * w * tip], n: nx, o: [ca * r, s, sa * r], c: x };
    };
    for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j + 1), d = at(i + 1, j); for (const q of [a, c, b, a, d, c]) out.vert(q.p, q.n, q.o, MAT.candy); }
    for (const [i, sg] of [[0, -1], [n, 1]]) { const m = at(i, 0).c, nn = [m.d[0] * sg, m.d[1] * sg, 0]; for (let j = 0; j < seg; j++) { const a = at(i, j), b = at(i, j + 1); for (const q of sg > 0 ? [a.p, m.p, b.p] : [a.p, b.p, m.p]) out.vert(q, nn, [q[0] * 3, q[1] * 3, q[2] * 3], MAT.candyIn); } }
  };
  tube(P.whole, 0, L, 0, 0);
  const cuts = [0, 0.3, 0.62, 0.9, 1.22, 1.5, 1.78, L];
  for (let i = 0; i + 1 < cuts.length; i++) { const out = new Mesh3(), a = i ? 0.05 * (i % 2 ? 1 : -1) : 0, b = i + 2 < cuts.length ? 0.05 * (i % 2 ? -1 : 1) : 0; tube(out, cuts[i], cuts[i + 1], a, b); const c = axis((cuts[i] + cuts[i + 1]) / 2).p; P.chunk(out, c, 0.02 * (cuts[i + 1] - cuts[i]), MAT.candy); }
  drift(P, 0.8, 0.8, 46, 3);
  return P.done();
}

export function buildPrototypes() {
  return [gift('grave', 0.92, 1.3, 0.5, 5), gift('cube', 0.86, 0.78, 0.86, 4), gift('flat', 1.15, 0.42, 0.85, 3), crate(), knight(0), knight(1), bauble(0), bauble(1), candy()];
}

/** Loose pieces for everybody: G.breakables.debris(kind, ...). */
export function buildScraps() {
  const out = {}, add = (kind, make, mat, n, dens = 1) => {
    out[kind] = Array.from({ length: n }, (_, i) => { const P = new Proto('scrap', { name: kind + i }); P.solid(make(i), mat, { hidden: true, dens, inner: mat === MAT.drum ? MAT.candyIn : mat }); return P.done().chunks[0]; });
  };
  add('snow', (i) => lump(0.13, 200 + i, 18), MAT.snow, 4); add('ice', (i) => lump(0.12, 210 + i, 9), MAT.ice, 4);
  add('stone', (i) => lump(0.14, 220 + i, 11), MAT.stone, 4, 2.2); add('coal', (i) => lump(0.09, 230 + i, 13), MAT.coal, 3, 1.6);
  add('brick', (i) => (i ? shatter(box(0.3, 0.1, 0.15, 0.008), 2, 240 + i)[0] : box(0.3, 0.1, 0.15, 0.008)), MAT.brick, 3, 2);
  add('wood', (i) => shatter(box(0.5 + 0.1 * i, 0.09, 0.03, 0.005), 2, 250 + i)[0], MAT.wood, 4); add('candy', (i) => shatter(prism(0.09, 0.09, 0.3, 12), 2, 260 + i)[0], MAT.candyIn, 3);
  // big drums of a fallen crook: candy marble outside, sugar white where it broke
  add('column', (i) => { let d = prism(0.5, 0.5, 0.75 + 0.18 * i, 20); d = clip(d, [0.3 - 0.2 * i, 0.93, 0.2 * (i & 1 ? 1 : -1)].map((v, _, a) => v / Math.hypot(...a)), 0.3 + 0.08 * i) || d; return i ? shatter(d, 2 + (i & 1), 270 + i).sort((a, b) => massOf(b).v - massOf(a).v)[0] : d; }, MAT.drum, 4, 6);
  add('gold', (i) => prism(0.05, 0.05, 0.016, 12), MAT.gold, 1, 3);
  return out;
}
