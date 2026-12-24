// @module key=props order=62
// The dressing around the arena: a ring of colossal candy-cane columns, the low kerb with its iron crooks,
// and the graveyard of gift-box headstones for everyone who was ever on the list.
// Everything is built from code at load, shares one material and never breaks (breakables are their own module).
// owner: props
import * as THREE from 'three';
import { COLUMNS, WALL, GRAVES, LAMPS, TREE, FACADE, inClear } from './layout.js';
import { groundHeight } from './terrain.js';
import { noiseTexture } from './lib.js';
import { flames } from './flames.js';

/* ------------------------------------------------------------------ small maths ------------------------------------------------------------------ */

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function hash3(x, y, z) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise3(x, y, z) {                                   // value noise, 0..1
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const f = (t) => t * t * (3 - 2 * t);
  const u = f(x - xi), v = f(y - yi), w = f(z - zi);
  const c = (a, b, d) => hash3(xi + a, yi + b, zi + d);
  return lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), u), lerp(c(0, 1, 0), c(1, 1, 0), u), v),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), u), lerp(c(0, 1, 1), c(1, 1, 1), u), v), w);
}

/* ------------------------------------------------------------------ mesh builder ------------------------------------------------------------------ */

// What a surface is made of. The shader reads it from aProp.x.
const STONE = 0, CANDY = 1, IRON = 2, SNOW = 3, ICE = 4, RIBBON = 5, RAW = 6;

const V = new THREE.Vector3(), W = new THREE.Vector3();
let scratch = new Float64Array(8192);
const sheet = (n) => (n > scratch.length ? (scratch = new Float64Array(n * 2)) : scratch);

class Geo {
  /** lite: 1 = the version for things far away: no bevels, coarse bows; 2 = the back rows: no bows either. */
  constructor(lite = 0) {
    this.lite = lite; this.m = null; this.tag = 0; this.count = 0; this.used = 0; this.room = 2048;
    this.P = new Float32Array(this.room * 3); this.N = new Int8Array(this.room * 4); this.D = new Int8Array(this.room * 4); this.U = new Float32Array(this.room * 2);
    this.I = new Uint32Array(this.room * 6);
  }

  vert(x, y, z, nx, ny, nz, kind, ao, snow, u = 0, v = 0) {
    if (this.m) {
      V.set(x, y, z).applyMatrix4(this.m); x = V.x; y = V.y; z = V.z;
      W.set(nx, ny, nz).transformDirection(this.m); nx = W.x; ny = W.y; nz = W.z;
    }
    const i = this.count++;
    if (i >= this.room) { this.room *= 2; for (const k of 'PNDU') { const old = this[k]; this[k] = new old.constructor(old.length * 2); this[k].set(old); } }
    this.P[i * 3] = x; this.P[i * 3 + 1] = y; this.P[i * 3 + 2] = z;
    this.N[i * 4] = nx * 127; this.N[i * 4 + 1] = ny * 127; this.N[i * 4 + 2] = nz * 127;                     // normals and surface data fit in bytes
    this.D[i * 4] = kind; this.D[i * 4 + 1] = ao * 100; this.D[i * 4 + 2] = snow * 100; this.D[i * 4 + 3] = this.tag;
    this.U[i * 2] = u; this.U[i * 2 + 1] = v;
    return i;
  }

  tri(a, b, c) {
    if (this.used + 3 > this.I.length) { const old = this.I; this.I = new Uint32Array(old.length * 2); this.I.set(old); }
    this.I[this.used++] = a; this.I[this.used++] = b; this.I[this.used++] = c;
  }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }

  /** A smooth sheet: fn(u, v, out) fills out.{x,y,z,ao,snow,tu,tv}; u closes on itself when `closed`. Normals come from the shape. */
  grid(nu, nv, kind, closed, fn, flip = false) {
    const cols = nu + 1, P = sheet((nu + 1) * (nv + 1) * 7), out = { x: 0, y: 0, z: 0, ao: 1, snow: 0, tu: 0, tv: 0 };
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      out.ao = 1; out.snow = 0; out.tu = i / nu; out.tv = j / nv;
      fn(i / nu, j / nv, out);
      const k = (j * cols + i) * 7; P[k] = out.x; P[k + 1] = out.y; P[k + 2] = out.z; P[k + 3] = out.ao; P[k + 4] = out.snow; P[k + 5] = out.tu; P[k + 6] = out.tv;
    }
    const at = (i, j, k) => P[((j * cols) + i) * 7 + k];
    const base = this.count;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      let i0 = i - 1, i1 = i + 1;
      if (closed) { if (i0 < 0) i0 = nu - 1; if (i1 > nu) i1 = 1; } else { i0 = Math.max(0, i0); i1 = Math.min(nu, i1); }
      const j0 = Math.max(0, j - 1), j1 = Math.min(nv, j + 1);
      const ax = at(i1, j, 0) - at(i0, j, 0), ay = at(i1, j, 1) - at(i0, j, 1), az = at(i1, j, 2) - at(i0, j, 2);
      const bx = at(i, j1, 0) - at(i, j0, 0), by = at(i, j1, 1) - at(i, j0, 1), bz = at(i, j1, 2) - at(i, j0, 2);
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
      if (nx * nx + ny * ny + nz * nz < 1e-16) {           // a row pulled together to a point: take the direction round the row next to it, never a zero normal
        const jn = j0 !== j ? j0 : j1, cx = at(i1, jn, 0) - at(i0, jn, 0), cy = at(i1, jn, 1) - at(i0, jn, 1), cz = at(i1, jn, 2) - at(i0, jn, 2);
        nx = cy * bz - cz * by; ny = cz * bx - cx * bz; nz = cx * by - cy * bx;
        if (nx * nx + ny * ny + nz * nz < 1e-16) { nx = 0; ny = flip ? -1 : 1; nz = 0; }
      }
      const l = (Math.hypot(nx, ny, nz) || 1) * (flip ? -1 : 1);
      nx /= l; ny /= l; nz /= l;
      this.vert(at(i, j, 0), at(i, j, 1), at(i, j, 2), nx, ny, nz, kind, at(i, j, 3), at(i, j, 4), at(i, j, 5), at(i, j, 6));
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * cols + i, b = a + 1, c = a + cols + 1, d = a + cols;
      if (flip) this.quad(a, d, c, b); else this.quad(a, b, c, d);
    }
  }

  /** Block with worn, bevelled edges. Centre bottom at (cx, y0, cz). `taper` shrinks the top. */
  block(cx, y0, cz, w, h, d, b, kind, { taper = 1, ao0 = 0.55, ao1 = 1, snow = 0, wear = 0, seed = 0, topKind = kind, skip = 0, flat = false } = {}) {
    const hx = w / 2, hz = d / 2;
    if (this.lite || flat) {
      const X = hx * taper, Z = hz * taper, y1 = y0 + h, face = (nx, ny, nz, P) => {
        const q = P.map(([x, y, z]) => this.vert(cx + x, y, cz + z, nx, ny, nz, ny ? topKind : kind, y > y0 + h * 0.5 ? ao1 : ao0, snow, x, y));
        this.quad(q[0], q[1], q[2], q[3]);
      };
      face(0, 0, 1, [[-hx, y0, hz], [hx, y0, hz], [X, y1, Z], [-X, y1, Z]]); face(0, 0, -1, [[hx, y0, -hz], [-hx, y0, -hz], [-X, y1, -Z], [X, y1, -Z]]);
      face(1, 0, 0, [[hx, y0, hz], [hx, y0, -hz], [X, y1, -Z], [X, y1, Z]]); face(-1, 0, 0, [[-hx, y0, -hz], [-hx, y0, hz], [-X, y1, Z], [-X, y1, -Z]]);
      face(0, 1, 0, [[-X, y1, Z], [X, y1, Z], [X, y1, -Z], [-X, y1, -Z]]);
      return;
    }
    const cor = [];
    for (let k = 0; k < 8; k++) {
      const sx = k & 1 ? 1 : -1, sy = k & 2 ? 1 : 0, sz = k & 4 ? 1 : -1, t = sy ? taper : 1;
      const j = wear ? (q) => (hash3(seed * 31 + k * 7 + q, k, seed) - 0.5) * 2 * wear : () => 0;
      const X = cx + sx * hx * t + j(1), Y = y0 + sy * h + (sy ? j(2) : 0), Z = cz + sz * hz * t + j(3);
      cor.push([X, Y, Z, sx, sy ? 1 : -1, sz, sy ? ao1 : ao0]);
    }
    // three copies of every corner: one per face that meets there
    const id = cor.map(([X, Y, Z, sx, sy, sz, ao]) => [
      this.vert(X, Y - sy * b, Z - sz * b, sx, 0, 0, kind, ao, snow, Z, Y),
      this.vert(X - sx * b, Y, Z - sz * b, 0, sy, 0, sy > 0 ? topKind : kind, ao, snow, X, Z),
      this.vert(X - sx * b, Y - sy * b, Z, 0, 0, sz, kind, ao, snow, X, Y),
    ]);
    const Q = (a, b2, c, d2) => this.quad(a, b2, c, d2);
    const f = (k, ax) => id[k][ax];
    // faces
    Q(f(1, 0), f(3, 0), f(7, 0), f(5, 0)); Q(f(4, 0), f(6, 0), f(2, 0), f(0, 0));
    Q(f(2, 1), f(6, 1), f(7, 1), f(3, 1)); if (!skip) Q(f(0, 1), f(1, 1), f(5, 1), f(4, 1));
    Q(f(4, 2), f(5, 2), f(7, 2), f(6, 2)); Q(f(1, 2), f(0, 2), f(2, 2), f(3, 2));
    // edges
    Q(f(3, 0), f(3, 1), f(7, 1), f(7, 0)); Q(f(6, 0), f(6, 1), f(2, 1), f(2, 0));
    Q(f(7, 1), f(6, 1), f(6, 2), f(7, 2)); Q(f(2, 1), f(3, 1), f(3, 2), f(2, 2));
    Q(f(5, 0), f(7, 0), f(7, 2), f(5, 2)); Q(f(3, 0), f(1, 0), f(1, 2), f(3, 2));
    Q(f(6, 0), f(4, 0), f(4, 2), f(6, 2)); Q(f(0, 0), f(2, 0), f(2, 2), f(0, 2));
    // top corners
    this.tri(f(7, 0), f(7, 1), f(7, 2)); this.tri(f(6, 1), f(6, 0), f(6, 2));
    this.tri(f(2, 0), f(2, 1), f(2, 2)); this.tri(f(3, 1), f(3, 0), f(3, 2));
  }

  /** Turned stone with flat sides: profile = [[r, y], …] from bottom to top. */
  prism(cx, cz, profile, sides, kind, { turn = 0, ao = (y) => 1, snow = 0, squash = 1 } = {}) {
    for (let k = 0; k < sides; k++) {
      const a0 = turn + (k / sides) * TAU, a1 = turn + ((k + 1) / sides) * TAU, am = (a0 + a1) / 2;
      for (let j = 0; j < profile.length - 1; j++) {
        const [r0, y0] = profile[j], [r1, y1] = profile[j + 1];
        const dr = r1 - r0, dy = y1 - y0, l = Math.hypot(dr, dy) || 1;
        const nx = Math.sin(am) * dy / l, ny = -dr / l, nz = Math.cos(am) * dy / l;
        const mk = (r, y, a) => this.vert(cx + Math.sin(a) * r, y, cz + Math.cos(a) * r * squash, nx, ny, nz, kind, ao(y), snow, a * r, y);
        this.quad(mk(r0, y0, a0), mk(r0, y0, a1), mk(r1, y1, a1), mk(r1, y1, a0));
      }
    }
  }

  /** A soft heap of snow: centre, radii, height. */
  heap(cx, cz, rx, rz, h, seed, rings = 5, segs = 14, y0 = -0.06) {
    if (this.lite > 1) return;
    if (this.lite) { rings = 2; segs = 7; }
    this.grid(segs, rings, SNOW, true, (u, v, o) => {
      const a = u * TAU, k = 1 - v, n = noise3(Math.cos(a) * 1.7 + seed, Math.sin(a) * 1.7 + seed * 2.3, k * 2);
      const r = k * (0.78 + 0.44 * n);
      o.x = cx + Math.sin(a) * r * rx; o.z = cz + Math.cos(a) * r * rz;
      o.y = y0 + h * Math.pow(Math.max(0, 1 - k * k), 1.4) * (0.82 + 0.36 * n);
      o.ao = lerp(1, 0.82, k); o.snow = 1;
    });
  }

  icicle(x, y, z, len, r, seed) {
    const lean = (hash3(seed, 3, 1) - 0.5) * 0.12;
    this.grid(3, 2, ICE, true, (u, v, o) => {
      const a = u * TAU, rr = r * Math.pow(1 - v, 0.8) * (1 + 0.25 * Math.sin(v * 9 + seed));
      o.x = x + Math.sin(a) * rr + lean * len * v; o.z = z + Math.cos(a) * rr; o.y = y - len * v; o.snow = 0; o.ao = 1;
    }, true);
  }

  arrays() {
    const n = this.count;
    return { n, position: this.P.slice(0, n * 3), normal: this.N.slice(0, n * 4), prop: this.D.slice(0, n * 4), uv: this.U.slice(0, n * 2), index: this.I.slice(0, this.used) };
  }

}

function toGeometry(a, name) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 4, true));
  g.setAttribute('aProp', new THREE.BufferAttribute(a.prop, 4));
  g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2));
  g.setIndex(new THREE.BufferAttribute(a.n > 65535 ? a.index : new Uint16Array(a.index), 1));
  g.computeBoundingBox(); g.computeBoundingSphere();
  g.name = name;
  return g;
}

/** Many copies of some shapes in one mesh: jobs = [{ a: arrays, m: Matrix4 (turn, move, even scale), glow: Vector3 of a candle nearby }]. */
function stamp(jobs, name) {
  let n = 0, k = 0; for (const j of jobs) { n += j.a.n; k += j.a.index.length; }
  const position = new Float32Array(n * 3), normal = new Int8Array(n * 4), prop = new Int8Array(n * 4), uv = new Float32Array(n * 2), index = new Uint32Array(k);
  let v = 0, q = 0;
  for (const { a, m, glow } of jobs) {
    const e = m.elements, s = 1 / Math.hypot(e[0], e[1], e[2]), P = a.position, N = a.normal;
    for (let i = 0; i < a.n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], o = (v + i) * 3, w = (v + i) * 4;
      position[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; position[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; position[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
      const nx = N[i * 4] * s, ny = N[i * 4 + 1] * s, nz = N[i * 4 + 2] * s;
      normal[w] = e[0] * nx + e[4] * ny + e[8] * nz; normal[w + 1] = e[1] * nx + e[5] * ny + e[9] * nz; normal[w + 2] = e[2] * nx + e[6] * ny + e[10] * nz;
    }
    prop.set(a.prop, v * 4); uv.set(a.uv, v * 2);
    if (glow) for (let i = v; i < v + a.n; i++) {             // candlelight on the stone, stored where the columns keep their number
      const dx = glow.x - position[i * 3], dy = glow.y - position[i * 3 + 1], dz = glow.z - position[i * 3 + 2], d2 = dx * dx + dy * dy + dz * dz, l = Math.sqrt(d2) || 1;
      const face = Math.max(0, (normal[i * 4] * dx + normal[i * 4 + 1] * dy + normal[i * 4 + 2] * dz) / (l * 127));
      prop[i * 4 + 3] = -100 - 27 * Math.min(1, (0.2 + 0.8 * face) * 1.25 / (1 + 2.6 * d2));
    }
    for (let i = 0; i < a.index.length; i++) index[q + i] = a.index[i] + v;
    v += a.n; q += a.index.length;
  }
  return toGeometry({ n, position, normal, prop, uv, index }, name);
}

/* -------------------------------------------------------------------- the columns -------------------------------------------------------------------- */

// The candy cane as a rope of two strands per turn-start: a fat dried-red one and a pale one with two fine red threads.
const STARTS = 2, PITCH = 3.5, RED_END = 0.44;

function strand(ph) {                                        // ph 0..1 → 0 in the grooves, 1 on the back of a strand
  const red = ph < RED_END, c = red ? RED_END / 2 : (1 + RED_END) / 2, hw = red ? RED_END / 2 : (1 - RED_END) / 2;
  const k = (ph - c) / hw;
  return Math.sqrt(Math.max(0, 1 - k * k));
}

/** The line a crook follows, in its own plane: x = towards the arena, y = up. Returns point and direction at length s. */
function crookLine(h, reach, bow) {
  const R = reach / 2, L1 = h - R, arc = Math.PI * R, tip = 0.42, total = L1 + arc + tip;
  return {
    total, L1, arc, R,
    at(s, o) {
      if (s <= L1) {
        const t = s / L1;
        o.x = -bow * Math.sin(Math.PI * t) * (1 - 0.35 * t); o.y = s;
        const dx = -bow * (Math.PI * Math.cos(Math.PI * t) * (1 - 0.35 * t) - 0.35 * Math.sin(Math.PI * t)) / L1;
        const l = Math.hypot(dx, 1); o.tx = dx / l; o.ty = 1 / l;
      } else if (s <= L1 + arc) {
        const a = (s - L1) / R; o.x = R - R * Math.cos(a); o.y = L1 + R * Math.sin(a); o.tx = Math.sin(a); o.ty = Math.cos(a);
      } else { o.x = 2 * R; o.y = L1 - (s - L1 - arc); o.tx = 0; o.ty = -1; }
      return o;
    },
  };
}

const radiusAt = (s, total) => lerp(0.6, 0.36, Math.pow(clamp(s / total), 1.5));

/** One stretch of candy column from s0 to s1 along the line. cut0/cut1: jagged broken ends. */
function candyTube(g, line, s0, s1, seed, segs, { cut0 = 0, cut1 = 0, k0 = 0, k1 = 9 } = {}) {
  const o = {}, len = s1 - s0, nv = Math.max(4, Math.round(len / 0.5));
  const jag = (a, k) => (noise3(Math.cos(a) * 1.6 + seed * 3.1 + k, Math.sin(a) * 1.6 + 5, seed + k) - 0.5) * 2;
  const shape = (a, s, out) => {
    line.at(s, o);
    const ph0 = (a / TAU) * STARTS + (s / PITCH) * STARTS, ph = ph0 - Math.floor(ph0), b = strand(ph);
    const base = radiusAt(s, line.total);
    const worn = noise3(Math.cos(a) * 1.3 + seed * 7, s * 1.1, Math.sin(a) * 1.3 + seed);
    const chip = smooth(0.72, 0.8, noise3(Math.cos(a) * 2.6 + seed * 3, s * 2.1, Math.sin(a) * 2.6));
    const r = base * (0.93 + 0.115 * b) + (worn - 0.5) * 0.05 - chip * 0.055;
    const c = Math.cos(a) * r, q = Math.sin(a) * r;          // c along the in-plane normal (away from the hook's centre), q sideways
    out.x = o.x - o.ty * c; out.y = o.y + o.tx * c; out.z = q;
    out.ao = (0.42 + 0.58 * Math.sqrt(b)) * (1 - 0.74 * smooth(line.L1 - 0.3, line.L1 + 0.5, s) * smooth(0.75, 0.0, Math.cos(a)));   // the snow cap shades the inside of the bend
    out.snow = -chip; out.tu = ph0; out.tv = s;
  };
  g.grid(segs, nv, CANDY, true, (u, v, out) => {
    const a = u * TAU; let s = lerp(s0, s1, v);
    if (cut0) s += jag(a, k0) * cut0 * Math.pow(1 - v, 6);
    if (cut1) s += jag(a, k1) * cut1 * Math.pow(v, 6);
    shape(a, s, out);
  });
  // raw sugar where it snapped
  const cap = (s, k, cut, dir) => {
    const rings = 1, tmp = {};
    line.at(s, o); const px = o.x, py = o.y, tx = o.tx, ty = o.ty;
    g.grid(segs, rings, RAW, true, (u, v, out) => {
      const a = u * TAU, sj = s + jag(a, k) * cut; shape(a, sj, tmp);
      const w = 1 - v, bump = (noise3(Math.cos(a) * 2 * w + seed, Math.sin(a) * 2 * w + k, seed * 2) - 0.5) * cut * 1.6 * (v > 0 ? 1 : 0);
      const ex = px + tx * bump, ey = py + ty * bump;
      out.x = lerp(ex, tmp.x, w); out.y = lerp(ey, tmp.y, w); out.z = lerp(0, tmp.z, w); out.ao = 0.75 + 0.25 * w; out.snow = 0;
    }, dir < 0);
  };
  if (cut0) cap(s0, k0, cut0, -1);
  if (cut1) cap(s1, k1, cut1, 1);
}

/** Forged band around the line at length s. */
function ironBand(g, line, s, width, extra, segs = 10) {
  const o = {}, prof = [[0, -0.5], [1.1, -0.4], [1.1, 0.4], [0, 0.5]];
  g.grid(segs, prof.length - 1, IRON, true, (u, v, out) => {
    const a = u * TAU, [e, w] = prof[Math.round(v * (prof.length - 1))];
    line.at(s + w * width, o);
    const r = radiusAt(s, line.total) * 0.96 + (e > 0 ? 0.065 + e * extra : 0), c = Math.cos(a) * r, q = Math.sin(a) * r;
    out.x = o.x - o.ty * c; out.y = o.y + o.tx * c; out.z = q; out.ao = e > 0.5 ? 1 : 0.4; out.snow = 0;
  });
}

function ring3(g, cx, cy, cz, R, r, kind, axisX = 0, segs = 7, sides = 3) {      // upright ring, seen from the side
  g.grid(sides, segs, kind, true, (u, v, o) => {
    const a = u * TAU, b = v * TAU, q = R + Math.cos(a) * r;
    const x = Math.cos(b) * q, y = Math.sin(b) * q, z = Math.sin(a) * r;
    o.x = cx + (axisX ? z : x); o.y = cy + y; o.z = cz + (axisX ? x : z); o.ao = 1; o.snow = 0;
  }, !axisX);
}

function snowCap(g, line, seed, high = 0.34) {               // the thick pillow on top of the crook
  const o = {}, a0 = 0.1 * Math.PI, a1 = 0.95 * Math.PI;
  g.grid(8, 11, SNOW, false, (u, v, out) => {
    const phi = lerp(a0, a1, v), th = (u - 0.5) * 2 * 1.45, s = line.L1 + phi * line.R;
    line.at(s, o);
    const up = Math.sin(phi), n = noise3(v * 5 + seed * 3, u * 2.4, seed), edge = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u - 0.5) * 2, 2.4)));
    const ends = smooth(0, 0.12, v) * smooth(1, 0.86, v);
    const t = high * Math.pow(up, 0.7) * edge * ends * (0.62 + 0.76 * n) - 0.03;
    const r = radiusAt(s, line.total) * 1.02 + t, c = Math.cos(th) * r, q = Math.sin(th) * r;
    out.x = o.x - o.ty * c; out.y = o.y + o.tx * c - (1 - edge) * 0.05; out.z = q; out.ao = 0.8 + 0.2 * edge; out.snow = 1;
  });
}

function chunk(g, x, y, z, size, seed, kind) {               // broken lump, flat faces
  const t = (1 + Math.sqrt(5)) / 2;
  const P = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  const F = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  const q = P.map((p, i) => {
    const k = (0.62 + 0.75 * hash3(seed, i, 5)) * size / 1.9;
    return [p[0] * k * (0.6 + 1.1 * hash3(seed, 1, 2)), p[1] * k * (0.5 + 0.5 * hash3(seed, 3, 2)), p[2] * k * (0.6 + 1.1 * hash3(seed, 2, 2))];
  });
  F.forEach((f, fi) => {
    const [a, b, c] = f.map((i) => q[i]);
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
    const kk = kind === CANDY && hash3(seed, fi, 8) > 0.6 ? RAW : kind;
    const w = [a, b, c].map((p) => g.vert(x + p[0], y + p[1], z + p[2], nx / l, ny / l, nz / l, kk, 0.75 + 0.25 * clamp(p[1] / size + 0.5), 0, (p[0] + p[2]) * 0.6 + seed * 0.37, p[1]));
    g.tri(w[0], w[1], w[2]);
  });
}

const PLINTH = [[1.34, -0.3], [1.34, 0.16], [1.28, 0.22], [1.12, 0.22], [1.12, 0.46], [0.93, 0.5], [0.94, 0.74], [0.72, 0.84], [0.6, 1.02]];

function buildColumn(g, c, segs) {
  const rnd = rng(911 + c.i * 77), seed = c.i * 1.37 + 0.5;
  const place = new THREE.Matrix4().makeRotationY(c.yaw - Math.PI / 2).setPosition(c.x, 0, c.z);   // local +X looks into the arena
  g.m = place;
  g.prism(0, 0, PLINTH, 8, STONE, { turn: Math.PI / 8, ao: (y) => 0.5 + 0.5 * smooth(-0.1, 0.5, y) });
  g.heap(-0.35 + rnd() * 0.7, (rnd() - 0.5) * 0.8, 2.3 + rnd() * 0.5, 2.0 + rnd() * 0.5, 0.42 + rnd() * 0.16, seed, 3, 12);

  if (!c.broken) {
    const line = crookLine(c.h, c.reach, 0.16 + rnd() * 0.2);
    // it stands in two halves whose broken faces fit into each other: the upper one can snap off (see breakColumn)
    const cut = c.cut = 2.35 + rnd() * 0.5;
    g.tag = -(c.i + 1);
    candyTube(g, line, 0.6, cut, seed, segs, { cut1: 0.34, k1: 4 }); ironBand(g, line, 1.16, 0.2, 0.05);
    g.tag = c.i + 1; c.from = g.count;
    candyTube(g, line, cut, line.total, seed, segs, { cut0: 0.34, k0: 4 });
    ironBand(g, line, line.L1 * 0.56, 0.16, 0.045); ironBand(g, line, line.L1 - 0.05, 0.18, 0.05);
    ironBand(g, line, line.total - 0.06, 0.24, 0.05);
    const tipY = line.L1 - 0.42;
    g.grid(9, 2, IRON, true, (u, v, o) => { const a = u * TAU, r = 0.4 * Math.cos(v * 1.45); o.x = c.reach + Math.sin(a) * r; o.z = Math.cos(a) * r; o.y = tipY - 0.05 - Math.sin(v * 1.5) * 0.16; }, true);
    ring3(g, c.reach, tipY - 0.3, 0, 0.13, 0.032, IRON, c.i & 1);
    snowCap(g, line, seed);
    const o = {};
    for (let k = 0; k < 7; k++) {                            // icicles under the bend
      const phi = lerp(0.24, 0.98, (k + rnd() * 0.8) / 7) * Math.PI; line.at(line.L1 + phi * line.R, o);
      const r = radiusAt(line.L1 + phi * line.R, line.total) * 0.93;
      g.icicle(o.x + o.ty * r, o.y - o.tx * r + 0.04, (rnd() - 0.5) * 0.3, 0.3 + rnd() * 0.42, 0.027 + rnd() * 0.024, k + seed * 9);
    }
    g.tag = 0; c.to = g.count;
  } else {
    const whole = crookLine(10.4, c.reach, 0.2), cut = c.h - 0.6;
    candyTube(g, whole, 0.6, cut, seed, segs, { cut1: 0.42 });
    ironBand(g, whole, 1.16, 0.2, 0.05); ironBand(g, whole, 3.1, 0.16, 0.045);
    // its other half lies along the ring, half drowned in snow
    const dir = c.i < 7 ? 1 : 1, a = Math.atan2(c.x, c.z), side = a > 0 ? -dir : dir;
    const lie = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, 0, Math.PI / 2 - 0.06));
    const flat = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(side * -1.46, 0, 0));
    const turn = new THREE.Matrix4().makeRotationY(a + (side > 0 ? 0 : Math.PI));
    const lx = c.x * 1.055 + Math.cos(a) * side * 1.9, lz = c.z * 1.055 - Math.sin(a) * side * 1.9;
    g.m = new THREE.Matrix4().makeTranslation(lx, 0.12 + groundHeight(lx + Math.cos(a) * side * 2.5, lz - Math.sin(a) * side * 2.5), lz)
      .multiply(turn).multiply(flat).multiply(lie.clone().invert()).multiply(new THREE.Matrix4().makeTranslation(0, -(cut + 0.5), 0));
    candyTube(g, whole, cut + 0.5, whole.total, seed, segs, { cut0: 0.4 });
    ironBand(g, whole, whole.L1 - 0.05, 0.18, 0.05); ironBand(g, whole, whole.total - 0.06, 0.24, 0.05);
    g.m = place;
    for (let k = 0; k < 15; k++) {
      const q = rnd() * TAU, r = 1.1 + rnd() * 2.2, s = 0.16 + rnd() * rnd() * 0.6;
      if (27 - Math.sin(q) * r * 0.8 < 25.9) continue;
      chunk(g, Math.sin(q) * r * 0.8, s * 0.22, Math.cos(q) * r, s, c.i * 40 + k, rnd() < 0.75 ? CANDY : STONE);
    }
  }
  g.m = null;
}

/* ------------------------------------------------------------------ kerb and iron crooks ------------------------------------------------------------------ */

const SECTORS = 6, sectorOf = (a) => Math.floor((((a / TAU) % 1) + 1) % 1 * SECTORS) % SECTORS;
const angDist = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

function buildWall(pick, detail) {
  const R = WALL.r, rnd = rng(4242), n = Math.round((TAU * R) / 1.3), M = new THREE.Matrix4(), E = new THREE.Euler();
  const inGap = (a, pad = 0) => WALL.gaps.some((q) => angDist(a, q.a) < q.half + pad);
  const nearLamp = (a) => LAMPS.some((l) => angDist(a, Math.atan2(l.x, l.z)) < 0.03);
  const steps = 240, heights = new Float32Array(steps + 1);
  for (let k = 0; k <= steps; k++) { const a = (k / steps) * TAU; heights[k] = Math.max(0, groundHeight(Math.sin(a) * R, Math.cos(a) * R) - 0.26); }
  const foot = (a) => { const q = clamp(a / TAU) * steps, k = Math.min(steps - 1, Math.floor(q)); return lerp(heights[k], heights[k + 1], q - k); };
  const ruin = (a) => noise3(Math.cos(a) * 2.7 + 9, Math.sin(a) * 2.7 + 4, 1.5);                                    // 0..1, where time was unkind
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU; if (inGap(a)) continue;
    const g = pick(a);
    const bad = ruin(a), gone = bad > 0.70 && rnd() < 0.7, out = (rnd() - 0.5) * 0.05;
    const tilt = bad > 0.6 ? (rnd() - 0.5) * 0.3 : (rnd() - 0.5) * 0.02;
    M.makeRotationFromEuler(E.set(tilt * 0.6, a, tilt)).setPosition(Math.sin(a) * (R + out), foot(a) - (gone ? 0.16 : 0), Math.cos(a) * (R + out));
    g.m = M;
    g.block(0, -0.2, 0, 1.26, 0.5 + rnd() * 0.02, 0.62, 0.035, STONE, { wear: 0.02, seed: k, ao0: 0.45, ao1: 0.8, flat: true });
    if (!gone) g.block(0, 0.3, 0, 1.28, 0.2, 0.74, 0.05, STONE, { wear: 0.022, seed: k + 500, ao0: 0.62, ao1: 1, snow: 0.35 });
    g.m = null;
  }

  const posts = 30, stood = [];                              // stone posts with a small gift on top
  for (let k = 0; k < posts; k++) {
    const a = ((k + 0.5) / posts) * TAU; if (inGap(a, 0.012) || nearLamp(a)) continue;
    const g = pick(a);
    const bad = ruin(a), h = bad > 0.72 ? 0.62 : 0.98; stood.push({ a, h: h + (bad > 0.72 ? 0 : 0.36) });
    M.makeRotationFromEuler(E.set((rnd() - 0.5) * 0.05, a, (rnd() - 0.5) * 0.05)).setPosition(Math.sin(a) * R, foot(a), Math.cos(a) * R); g.m = M;
    g.block(0, -0.2, 0, 0.8, h + 0.1, 0.86, 0.05, STONE, { wear: 0.02, seed: k + 900, ao0: 0.5, ao1: 0.95, flat: true });
    if (bad <= 0.72) {
      g.block(0, h - 0.1, 0, 0.94, 0.13, 1.0, 0.04, STONE, { wear: 0.015, seed: k + 940, ao0: 0.6, ao1: 1, snow: 0.3 });
      if (rnd() < 0.8) { g.lite = 1; giftBox(g, 0, h + 0.03, 0, 0.46, 0.36, 0.46, rnd() * 0.6 - 0.3, k, true); g.lite = 0; }
      else g.heap(0, 0, 0.44, 0.44, 0.17, k, 4, 11, h + 0.02);
    }
    g.m = null;
  }

  const step = detail ? 0.46 : 0.8, bars = Math.round((TAU * R) / step);                                           // wrought-iron crooks
  const o = {};
  for (let k = 0; k < bars; k++) {
    const a = (k / bars) * TAU; if (inGap(a, 0.006)) continue;
    const g = pick(a);
    const bad = ruin(a); if (bad > 0.62 && rnd() < smooth(0.6, 0.74, bad)) continue;
    const lean = bad > 0.55 ? (rnd() - 0.5) * 0.9 * smooth(0.5, 0.72, bad) : (rnd() - 0.5) * 0.03, flip = k & 1 ? 1 : -1;
    if (stood.some((p) => angDist(a, p.a) * R < 0.44)) continue;                                                   // not through the middle of a post
    M.makeRotationFromEuler(E.set((rnd() - 0.5) * lean, a, lean)).setPosition(Math.sin(a) * R, foot(a) + 0.44, Math.cos(a) * R); g.m = M;
    const top = k % 6 === 0 ? 0.92 : 0.72, line = { L1: top - 0.1, R: 0.1 };
    g.grid(3, 6, IRON, true, (u, v, q) => {
      const s = v < 0.3 ? (v / 0.3) * line.L1 : line.L1 + ((v - 0.3) / 0.7) * Math.PI * 1.15 * line.R, r = 0.021, an = u * TAU + Math.PI / 4;
      if (s <= line.L1) { o.x = 0; o.y = s; o.tx = 0; o.ty = 1; } else { const w = (s - line.L1) / line.R; o.x = line.R - line.R * Math.cos(w); o.y = line.L1 + line.R * Math.sin(w); o.tx = Math.sin(w); o.ty = Math.cos(w); }
      const c = Math.cos(an) * r; q.x = (o.x - o.ty * c) * flip; q.y = o.y + o.tx * c; q.z = Math.sin(an) * r; q.ao = 0.7 + 0.3 * v;
    }, flip < 0);
    g.m = null;
  }
  for (const [y, w] of [[0.6, 0.032], [0.98, 0.028]]) {       // the two rails they are riveted to
    let run = null;
    const flush = (a1) => { if (run !== null && a1 - run > 0.02) rail(pick((run + a1) / 2), R, run, a1, y, w, foot); run = null; };
    const N = 260;
    for (let k = 0; k <= N; k++) { const a = (k / N) * TAU, ok = !inGap(a, 0.004) && ruin(a) < 0.645 + (y > 0.8 ? 0 : 0.03); if (!ok) flush(a); else if (run === null) run = a; else if (sectorOf(a) !== sectorOf(run)) { flush(a); run = a; } }
    flush(TAU);
  }

  /** What a blade meets at a place on the ring: 'stone' (post or kerb), 'iron' (rails and crooks) or null (gap, ruin, thin air). */
  return (x, y, z) => {
    const r = Math.hypot(x, z); if (r < R - 0.52 || r > R + 1.4) return null;
    const a = (Math.atan2(x, z) + TAU) % TAU; if (inGap(a, 0.012)) return null;
    const up = y - foot(a); if (up < -0.1 || up > 1.36) return null;
    for (const p of stood) if (up < p.h && angDist(a, p.a) * R < 0.47) return 'stone';
    if (up < 0.52) return r > R - 0.36 ? 'stone' : null;
    return r > R - 0.2 && up < 1.3 && ruin(a) < 0.62 ? 'iron' : null;
  };
}

function rail(g, R, a0, a1, y, w, foot) {
  const n = Math.max(1, Math.round((a1 - a0) * R / 1.1));
  g.grid(3, n, IRON, true, (u, v, o) => {
    const a = lerp(a0, a1, v), q = u * TAU + Math.PI / 4, r = R + Math.cos(q) * w * 0.8;
    o.x = Math.sin(a) * r; o.z = Math.cos(a) * r; o.y = foot(a) + y + Math.sin(q) * w + Math.sin(a * 37) * 0.008; o.ao = 0.9; o.snow = 0.25;
  }, true);
}

/* ------------------------------------------------------------------------ gifts in stone ------------------------------------------------------------------------ */

function bow(g, x, y, z, s, kind = RIBBON, lean = 0) {
  if (g.lite > 1) return;
        // two loops, a knot and two tails, cut from stone
  for (const side of [-1, 1]) {
    g.grid(g.lite ? 3 : 4, g.lite ? 5 : 8, kind, true, (u, v, o) => {
      const t = v * TAU, lx = (1 - Math.cos(t)) * 0.5, ly = Math.sin(t) * 0.3 * (0.35 + 0.65 * lx) + lx * 0.2;      // teardrop
      const q = u * TAU + Math.PI / 4, wide = Math.cos(q) * 0.17 * (0.45 + 0.75 * lx), thick = Math.sin(q) * 0.045;
      const nl = Math.hypot(lx - 0.5, ly) || 1;
      o.x = x + side * (lx * 0.62 + ((lx - 0.5) / nl) * thick) * s; o.y = y + (ly + 0.1 + (ly / nl) * thick) * s; o.z = z + (wide + lean * ly) * s; o.ao = 0.55 + 0.45 * lx;
    }, side > 0);
    if (!g.lite) g.grid(3, 2, kind, true, (u, v, o) => {
      const q = u * TAU + Math.PI / 4, wide = Math.cos(q) * 0.13 * (0.7 + 0.5 * v), thick = Math.sin(q) * 0.035;
      o.x = x + side * (0.06 + v * 0.42 + thick * 0.4) * s; o.y = y + (0.09 - v * v * 0.12 + thick) * s; o.z = z + (wide + 0.16 * v) * s; o.ao = 0.7;
    }, side > 0);
  }
  if (!g.lite) g.block(x, y - 0.01 * s, z, 0.2 * s, 0.22 * s, 0.24 * s, 0.05 * s, kind, { ao0: 0.6, flat: true });
}

function giftBox(g, x, y, z, w, h, d, turn, seed, small = false) {
  const keep = g.m, M = new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z);
  g.m = keep ? keep.clone().multiply(M) : M;
  const lid = h * 0.24, b = Math.min(w, h) * 0.05, rw = Math.min(w, d) * 0.2, e = Math.min(w, d) * 0.035;
  g.block(0, 0, 0, w, h - lid, d, b, STONE, { ao0: 0.5, ao1: 0.82, wear: b * 0.5, seed, skip: 1 });
  g.block(0, h - lid, 0, w * 1.09, lid, d * 1.09, b, STONE, { ao0: 0.72, ao1: 1, wear: b * 0.4, seed: seed + 3 });
  g.block(0, 0, 0, rw, h - lid, d + e * 2, e * 0.6, RIBBON, { ao0: 0.5, ao1: 0.8, flat: true });
  g.block(0, 0, 0, w + e * 2, h - lid, rw, e * 0.6, RIBBON, { ao0: 0.5, ao1: 0.8, flat: true });
  g.block(0, h - lid, 0, rw * 1.05, lid + e, d * 1.09 + e * 2, e * 0.6, RIBBON, { ao0: 0.75, ao1: 1, flat: true });
  g.block(0, h - lid, 0, w * 1.09 + e * 2, lid + e, rw * 1.05, e * 0.6, RIBBON, { ao0: 0.75, ao1: 1, flat: true });
  if (!small || hash3(seed, 1, 1) < 0.75) bow(g, 0, h + e * 0.5, 0, Math.min(w, d) * 0.72);
  g.m = keep;
}

/** Headstones. Each one a present nobody got. */
const STONES = [
  { name: 'box', weight: 5, make(g) { giftBox(g, 0, -0.08, 0, 1.0, 0.92, 0.92, 0, 11); g.heap(0, 0, 1.25, 1.2, 0.3, 2.2, 3, 12); } },
  { name: 'tall', weight: 4, make(g) { giftBox(g, 0, -0.08, 0, 0.78, 1.5, 0.62, 0, 23); g.heap(0, 0.1, 1.05, 1.0, 0.28, 3.1, 3, 12); } },
  {
    name: 'slab', weight: 5, make(g) {                       // pointed headstone, the ribbon is its cross
      const w = 0.5, d = 0.14, top = 1.62, sh = 1.02, N = g.lite ? 3 : 6, side = [];
      for (let k = 0; k <= N; k++) { const t = k / N, a = t * 1.02; side.push([w - w * 2 * (1 - Math.cos(a)) * 1.0, sh + Math.sin(a) * (top - sh) / Math.sin(1.02)]); }
      const right = [[w, -0.1], [w, sh * 0.5], ...side.map(([x, y]) => [Math.max(0, x), y])];
      right[right.length - 1][0] = 0;
      for (const s of [-1, 1]) for (const f of [-1, 1]) for (let k = 0; k < right.length - 1; k++) {                // front and back
        const [x0, y0] = right[k], [x1, y1] = right[k + 1], ao = (y) => 0.5 + 0.5 * smooth(0, 0.6, y);
        const a = g.vert(0, y0, f * d, 0, 0, f, STONE, ao(y0), 0), b = g.vert(s * x0, y0, f * d, 0, 0, f, STONE, ao(y0), 0), c = g.vert(s * x1, y1, f * d, 0, 0, f, STONE, ao(y1), 0), e = g.vert(0, y1, f * d, 0, 0, f, STONE, ao(y1), 0);
        if (s * f > 0) g.quad(a, b, c, e); else g.quad(a, e, c, b);
      }
      for (const s of [-1, 1]) for (let k = 0; k < right.length - 1; k++) {                                         // rim
        const [x0, y0] = right[k], [x1, y1] = right[k + 1], l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = s * (y1 - y0) / l, ny = -(x1 - x0) / l;
        const a = g.vert(s * x0, y0, d, nx, ny, 0, STONE, 0.9, 0.2), b = g.vert(s * x0, y0, -d, nx, ny, 0, STONE, 0.9, 0.2), c = g.vert(s * x1, y1, -d, nx, ny, 0, STONE, 1, 0.2), e = g.vert(s * x1, y1, d, nx, ny, 0, STONE, 1, 0.2);
        if (s > 0) g.quad(a, b, c, e); else g.quad(a, e, c, b);
      }
      g.block(0, -0.1, 0, 0.17, 1.55, d * 2 + 0.08, 0.02, RIBBON, { ao0: 0.5, flat: true }); g.block(0, 0.86, 0, 1.06, 0.17, d * 2 + 0.08, 0.02, RIBBON, { ao0: 0.85, flat: true });
      bow(g, 0, 0.92, d + 0.05, 0.62);
      g.heap(0, 0, 1.0, 0.85, 0.3, 4.7, 3, 12);
      if (!g.lite) g.heap(0, 0, 0.26, 0.16, 0.1, 1.2, 2, 6, 1.52);
    },
  },
  {
    name: 'cross', weight: 3, make(g) {                      // two ribbons, one bow: the poorest graves
      g.block(0, -0.1, 0, 0.22, 1.7, 0.2, 0.03, STONE, { ao0: 0.45, wear: 0.015, seed: 5 }); g.block(0, 0.94, 0, 0.98, 0.2, 0.19, 0.03, STONE, { ao0: 0.85, wear: 0.015, seed: 8 });
      bow(g, 0, 0.98, 0.1, 0.72); g.heap(0, 0, 0.85, 0.85, 0.32, 5.9, 3, 11);
    },
  },
  {
    name: 'stack', weight: 2, make(g) {                      // a whole family
      giftBox(g, 0, -0.1, 0, 1.35, 0.72, 1.1, 0.05, 31); giftBox(g, 0.05, 0.62, 0, 0.86, 0.58, 0.8, 0.32, 37); giftBox(g, 0.02, 1.2, 0.02, 0.5, 0.4, 0.5, -0.2, 41);
      g.heap(0, 0, 1.6, 1.4, 0.34, 7.3, 3, 12);
    },
  },
];

function graveSpots(quality) {
  const rnd = rng(20261224), out = STONES.map(() => ({ near: [], far: [], back: [] }));
  const total = STONES.reduce((s, q) => s + q.weight, 0), want = quality === 'low' ? 140 : quality === 'medium' ? 220 : 290, taken = [];
  let guard = 0, n = 0;
  while (n < want && guard++ < want * 30) {
    const t = Math.pow(rnd(), 1.35), r0 = lerp(GRAVES.r0, GRAVES.r1, t), row = Math.round(r0 / 3.1) * 3.1, r = row + (rnd() - 0.5) * 0.7;   // rough rows around the ring
    const a = rnd() * TAU, x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (r < GRAVES.r0 || inClear(x, z, 1)) continue;
    if (r < 39 && x < -22 && z > -20 && z < 14) continue;    // the reindeer lie here
    if (COLUMNS.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < 9)) continue;
    if (taken.some((q) => (q[0] - x) ** 2 + (q[1] - z) ** 2 < 3.4)) continue;
    taken.push([x, z]); n++;
    let pick = rnd() * total, kind = 0; while ((pick -= STONES[kind].weight) > 0) kind++;
    const s = 0.82 + rnd() * 0.5 + (rnd() < 0.06 ? 0.5 : 0), old = rnd() * rnd();
    out[kind][r < 35 ? 'near' : r < 46 ? 'far' : 'back'].push({ x, z, s, sink: old * 0.4 * s, yaw: a + Math.PI + (rnd() - 0.5) * 0.7, tx: (rnd() - 0.5) * 0.5 * old, tz: (rnd() - 0.5) * 0.62 * old, light: rnd() < (r < 38 ? 0.36 : 0.15) ? 1 + Math.floor(rnd() * 3) : 0 });
  }
  return out;
}

/* ------------------------------------------------------------------------- the material ------------------------------------------------------------------------- */

const lin = (hex) => new THREE.Color(hex);

function makeMaterial(uniforms) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  mat.name = 'props';
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aProp; uniform mat4 uFall[14]; uniform float uCrack[14]; uniform vec3 uRap; varying float vCrack, vGlow; varying vec3 vProp, vPw, vNw; varying vec2 vPuv;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        int pTag = int(floor(aProp.w + 0.5)) - 1;
        if (pTag >= 0) objectNormal = mat3(uFall[pTag]) * objectNormal;
        vec3 pN = objectNormal;
        #ifdef USE_INSTANCING
          pN = mat3(instanceMatrix) * pN;
        #endif
        vNw = normalize(mat3(modelMatrix) * pN);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        if (pTag >= 0) transformed = (uFall[pTag] * vec4(transformed, 1.0)).xyz;
        #ifndef USE_INSTANCING
          if (aProp.x > 1.5 && aProp.x < 2.5) {            // iron that was struck shivers
            vec2 rapD = transformed.xz - uRap.xy; transformed.xz += transformed.xz / max(length(transformed.xz), 1.0) * uRap.z * exp(-dot(rapD, rapD) * 0.55) * smoothstep(0.4, 1.0, transformed.y);
          }
        #endif`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 pW = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          pW = instanceMatrix * pW;
        #endif
        vPw = (modelMatrix * pW).xyz; vProp = vec3(aProp.x, aProp.yz * 0.01); vPuv = uv;
        int pCol = int(abs(aProp.w) + 0.5) - 1;
        vGlow = aProp.w < -99.5 ? (-aProp.w - 100.0) / 27.0 : 0.0;
        vCrack = pCol >= 0 && pCol < 14 ? uCrack[min(pCol, 13)] * (1.0 - smoothstep(0.7, 3.2, abs(position.y - 2.6))) : 0.0;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vProp, vPw, vNw; varying vec2 vPuv; varying float vCrack, vGlow;
        uniform sampler2D uPNoise; uniform vec3 uGlowA, uGlowB, uGlowC, uGlowAPos, uGlowBPos, uBounce, uPal[8]; uniform float uFrost; uniform vec4 uHeat;
        float pH, pRough, pMetal, pAo, pSnow, pShine; vec3 pEmit;
        // r broad clouds, g 0 inside a crack, b grain, a blotches
        vec4 pTri(vec3 p, vec3 w) { vec4 t = texture2D(uPNoise, p.zy) * w.x + texture2D(uPNoise, p.xz) * w.y + texture2D(uPNoise, p.xy) * w.z; return vec4(t.r, 1.0 - smoothstep(0.80, 0.93, t.b), t.a, t.g); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec3 N = normalize(vNw), w = pow(abs(N), vec3(4.0)); w /= (w.x + w.y + w.z);
          vec4 a = pTri(vPw * 0.19, w), b = pTri(vPw * 0.83 + 0.37, w);
          float kind = floor(vProp.x + 0.5), dist = length(vViewPosition), wear = max(0.0, -vProp.z);
          pAo = vProp.y; pEmit = vec3(0.0); pMetal = 0.0; pShine = 0.8;
          vec3 col; float snowy = 1.0;
          if (kind < 0.5 || kind > 5.5) {                                     // old stone, or raw sugar where it broke
            col = kind < 0.5 ? mix(uPal[0], uPal[1], a.a) : uPal[5];
            col *= 0.62 + 0.55 * a.r + 0.32 * (b.r - 0.5);
            float crack = mix(1.0, b.g, 0.55) * mix(1.0, a.g, 0.5); col *= 0.55 + 0.45 * crack;
            pRough = 0.86 + 0.12 * b.b; pH = (b.r * 0.4 + b.b * 0.06 + crack * 0.5) * 0.026;
          } else if (kind < 1.5) {                                            // candy marble
            float ph = fract(vPuv.x), aa = fwidth(vPuv.x) + 0.012, q = (a.r - 0.5) * 0.02 + (b.b - 0.5) * 0.014; ph += q;
            float red = smoothstep(0.012, 0.012 + aa, ph) * (1.0 - smoothstep(0.428, 0.428 + aa, ph));
            red = max(red, 1.0 - smoothstep(0.013, 0.013 + aa, abs(ph - 0.63))); red = max(red, 1.0 - smoothstep(0.013, 0.013 + aa, abs(ph - 0.81)));
            float worn = smoothstep(0.6, 0.95, a.a * 0.45 + b.r * 0.55 + 0.12 * b.b);
            col = mix(uPal[2], uPal[3], red * (1.0 - 0.6 * worn));
            col *= 0.8 + 0.3 * a.a + 0.24 * (b.r - 0.5);
            float crack = mix(1.0, a.g, 0.6) * mix(1.0, b.g, 0.12); col *= 0.5 + 0.5 * crack;
            col = mix(col, uPal[5], clamp(wear * 0.9, 0.0, 0.85));
            float near = uHeat.w * (1.0 - smoothstep(5.0, 14.0, length(vPw - uHeat.xyz)));                                   // he burns, and the sugar feels it
            pEmit += vec3(1.0, 0.16, 0.025) * near * red * (0.25 + 1.5 * b.r * b.r); snowy *= 1.0 - 0.7 * near;
            // struck once: white fractures run round the marble at the height where it will snap, drawn on the column itself so they fall with it
            float pxH = min(fwidth(vPuv.y), 0.03);
            if (vCrack > 0.01) {
              float s = vPuv.y, turn = vPuv.x / ${STARTS.toFixed(1)} - s / ${PITCH.toFixed(3)}, y = s - 2.6, wide = 1.0 - 0.55 * smoothstep(0.2, 1.6, abs(y));
              float n = textureLod(uPNoise, vec2(turn, s * 0.21), 0.0).r - 0.5, zig = abs(fract(turn * 5.0 + n) - 0.5) * 0.5 + abs(fract(turn * 13.0) - 0.5) * 0.2 - 0.17;
              vec3 fr = abs(vec3(y - zig - n * 0.9, y - 0.95 * sin(turn * 6.2832 + 0.6) - zig * 0.8 + n * 0.7, y - 1.25 * sin(turn * 6.2832 + 3.4) + zig * 1.1 - n * 0.8));
              vec3 fw = vec3(0.046, 0.032, 0.026) * wide + pxH * 0.6;
              vec3 on = 1.0 - smoothstep(fw * 0.75, fw * 1.25, fr), core = 1.0 - smoothstep(fw * 0.14, fw * 0.34, fr);
              float k = smoothstep(0.02, 0.4, vCrack), split = max(on.x, max(on.y, on.z)) * k, deep = max(core.x, max(core.y, core.z)) * k * (1.0 - smoothstep(6.0, 16.0, dist));
              col = mix(col, uPal[5] * 1.3, split); col = mix(col, uPal[3] * 0.12, deep); pEmit += uPal[5] * split * (1.0 - deep) * 0.2;
            }
            pRough = mix(0.36, 0.7, worn) + 0.25 * wear + 0.12 * (b.b - 0.5); pH = (b.r * 0.22 + crack * 0.6) * 0.03;
          } else if (kind < 2.5) {                                            // wrought iron
            col = uPal[4] * (0.7 + 0.6 * b.r); pMetal = 0.85; pRough = 0.42 + 0.3 * a.r; pH = b.r * 0.02; snowy = 0.55;
            float frost = smoothstep(0.55, 0.8, a.a + 0.25 * b.b); col = mix(col, uPal[6], frost * 0.4); pMetal *= 1.0 - 0.6 * frost; pRough += 0.25 * frost;
          } else if (kind < 3.5) { col = uPal[6]; pRough = 0.86; pH = (a.r * 0.8 + b.r * 0.3) * 0.12; snowy = 0.0; pAo = mix(1.0, pAo, 0.7);
          } else if (kind < 4.5) { col = uPal[7] * (0.7 + 0.6 * a.r); pRough = 0.24; pH = b.r * 0.01; snowy = 0.0; pEmit = uPal[7] * 0.05; pShine = 0.3;
          } else {                                                            // ribbon, cut from the same stone, the paint nearly gone
            float left = 1.0 - smoothstep(0.34, 0.62, a.r + (b.r - 0.5) * 0.7); col = mix(uPal[1] * 1.12, uPal[3] * 1.15, left);
            col *= 0.66 + 0.5 * b.r; pRough = 0.8; pH = b.r * 0.016;
          }
          // snow on every top face, blown against the weather side, frost creeping up from the ground
          float lie = N.y + (a.r - 0.5) * 0.55 + (b.r - 0.5) * 0.25 + max(0.0, vProp.z) * 0.45 + max(0.0, dot(N, vec3(-0.62, 0.1, -0.35))) * 0.42;
          pSnow = snowy * smoothstep(0.52, 0.72, lie + 0.42 * (1.0 - smoothstep(0.0, 0.75, vPw.y)));
          col = mix(col, uPal[6] * (0.9 + 0.2 * a.r), pSnow); pRough = mix(pRough, 0.86, pSnow); pMetal *= 1.0 - pSnow; pH = mix(pH, 0.05 + a.r * 0.06, pSnow);
          float rime = snowy * uFrost * smoothstep(0.35, 0.95, b.b * 0.5 + a.a * 0.6); col = mix(col, uPal[6] * 0.85, rime * 0.34);
          if (kind > 0.5 && kind < 1.5) col = mix(col, uPal[6], (1.0 - pSnow) * 0.8 * smoothstep(0.86, 1.06, dot(N.xz, vec2(-0.575, -0.818)) + (b.r - 0.5) * 0.42));
          pH *= 1.0 - smoothstep(14.0, 46.0, dist);
          // light that comes from the cathedral windows and the great tree, without costing a lamp
          vec3 la = uGlowAPos - vPw, lb = uGlowBPos - vPw; float da = dot(la, la), db = dot(lb, lb);
          pEmit += col * pAo * (uGlowA * (max(0.0, dot(N, la * inversesqrt(da)) * 0.94 + 0.06) / (1.0 + da * 0.0016)) + uGlowB * (max(0.0, dot(N, lb * inversesqrt(db)) * 0.92 + 0.08) / (1.0 + db * 0.004)));
          // the moonlit snow all around throws light back up at everything that stands in it
          pEmit += col * uBounce * pAo * (0.62 - 0.38 * N.y) * (1.0 - 0.45 * smoothstep(0.0, 14.0, vPw.y)) * (kind > 0.5 && kind < 1.5 ? 1.9 : 1.0);
          pEmit += col * uGlowC * vGlow;
          diffuseColor.rgb = col;
        }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(pRough, 0.05, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = pMetal;')
      .replace('#include <normal_fragment_maps>', `{
          vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), r1 = cross(py, normal), r2 = cross(normal, px);
          float det = dot(px, r1) * faceDirection; vec3 gr = sign(det) * (dFdx(pH) * r1 + dFdy(pH) * r2);
          normal = normalize((abs(det) + 1e-9) * normal - gr);
        }`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += pEmit;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= pAo; reflectedLight.indirectSpecular *= pAo; reflectedLight.directDiffuse *= mix(1.0, pAo, 0.45); reflectedLight.directSpecular = min(reflectedLight.directSpecular * pAo, vec3(0.8, 0.94, 1.2) * pShine); reflectedLight.indirectSpecular = min(reflectedLight.indirectSpecular, vec3(0.8, 0.94, 1.2) * pShine);');
  };
  mat.customProgramCacheKey = () => 'props-14';
  return mat;
}

/* --------------------------------------------------------------------------- module --------------------------------------------------------------------------- */

export default function create(G) {
  const root = new THREE.Group(); root.name = 'props';
  const uniforms = {
    uPNoise: { value: noiseTexture() }, uFrost: { value: 0.8 }, uHeat: { value: new THREE.Vector4(0, 0, 0, 0) }, uFall: { value: COLUMNS.map(() => new THREE.Matrix4()) }, uCrack: { value: COLUMNS.map(() => 0) }, uRap: { value: new THREE.Vector3() }, uBounce: { value: new THREE.Color(0.11, 0.16, 0.30) },
    uGlowA: { value: lin(0xffb25e).multiplyScalar(0.5) }, uGlowAPos: { value: new THREE.Vector3(FACADE.rose.x, FACADE.rose.y * 0.6, FACADE.rose.z) },
    uGlowB: { value: lin(0xffb45a).multiplyScalar(0.9) }, uGlowBPos: { value: new THREE.Vector3(TREE.x, TREE.h * 0.35, TREE.z) },
    uGlowC: { value: lin(0xffa040).multiplyScalar(2.4) },
    uPal: { value: [lin(0x434b5e), lin(0x5a6275), lin(0xbdb5a5), lin(0x6a2420), lin(0x3a3e48), lin(0xb9b3ab), lin(0x90a6cc), lin(0x7d9cbd)] },
  };
  const mat = makeMaterial(uniforms), meshes = [];
  const quality = G.quality || 'high', fine = quality === 'high' ? 22 : 18;

  const add = (geo, cast, name) => { const m = new THREE.Mesh(geo, mat); m.castShadow = false; m.receiveShadow = false; m.userData.staticShadow = cast; m.matrixAutoUpdate = false; m.name = name; root.add(m); meshes.push(m); return m; };

  // One mesh per sixth of the ring (columns, kerb and the first graves together), so that what is behind the camera is not drawn.
  const cols = COLUMNS.map((c) => ({ ...c })), ring = Array.from({ length: SECTORS }, () => new Geo());
  for (const c of cols) buildColumn(ring[sectorOf(Math.atan2(c.x, c.z))], c, fine);
  const meets = buildWall((a) => ring[sectorOf(a)], quality !== 'low');

  const spots = graveSpots(quality), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
  const one = new THREE.Matrix4(), heaps = {};
  ring.forEach((g, k) => { heaps['ring ' + k] = [{ a: g.arrays(), m: one }]; }); for (let k = 0; k < 4; k++) heaps['graves ' + k] = [];
  const wax = [0, 1, 2].map((k) => { const g = new Geo(1); g.prism(0, 0, [[0.052, -0.12], [0.05, 0.1 + k * 0.07], [0.0, 0.11 + k * 0.07]], 5, RAW, {}); return g.arrays(); });
  const lightRnd = rng(1224);
  STONES.forEach((stone, k) => {
    const [A, B, C] = [0, 1, 2].map((lite) => { const g = new Geo(lite); stone.make(g); return g.arrays(); });
    for (const [list, a] of [[spots[k].near, A], [spots[k].far, B], [spots[k].back, C]]) for (const q of list) {
      const m = new THREE.Matrix4().compose(P.set(q.x, groundHeight(q.x, q.z) - 0.06 - q.sink, q.z), Q.setFromEuler(E.set(q.tx, q.yaw, q.tz)), S.set(q.s, q.s, q.s));
      const turn = Math.atan2(q.x, q.z), heap = heaps[a === A ? 'ring ' + sectorOf(turn) : 'graves ' + Math.floor((turn / TAU + 1) % 1 * 4)], job = { a, m };
      heap.push(job);
      if (!q.light) continue;
      const fx = Math.sin(q.yaw), fz = Math.cos(q.yaw);      // somebody still lights candles for these
      for (let c = 0; c < q.light; c++) {
        const side = (c - (q.light - 1) / 2) * 0.24 + (lightRnd() - 0.5) * 0.1, out = (0.72 + lightRnd() * 0.22) * q.s, k = Math.floor(lightRnd() * 3);
        const x = q.x + fx * out + fz * side, z = q.z + fz * out - fx * side, y = groundHeight(x, z), size = 0.12 + lightRnd() * 0.05 + (a !== A ? 0.05 : 0);
        heap.push({ a: wax[k], m: new THREE.Matrix4().makeTranslation(x, y, z), glow: new THREE.Vector3(x, y + 0.42, z) });
        flames.add(x, y + 0.115 + k * 0.07, z, { size });
        if (!c) job.glow = new THREE.Vector3(q.x + fx * out, y + 0.3, q.z + fz * out);
      }
    }
  });
  for (const name in heaps) {
    if (!heaps[name].length) continue;
    const mesh = add(stamp(heaps[name], name), name[0] === 'r', name);
    for (const c of cols) if (name === 'ring ' + sectorOf(Math.atan2(c.x, c.z))) c.mesh = mesh;
  }

  root.updateMatrixWorld(true);
  G.scene.add(root);

  // warm light: gold in the first half of the night, ember once the tree burns
  const gold = lin(0xffb25e), ember = lin(0xff6a1e), a = uniforms.uGlowA.value, b = uniforms.uGlowB.value, candle = uniforms.uGlowC.value, amber = lin(0xffa040), coal = lin(0xff4a18);
  let phase = 0, want = 0, dark = 0, wantDark = 0, heat = 0, wantHeat = 0, t = 0;
  const paint = () => {
    const flick = 1 + 0.06 * Math.sin(t * 7.3) + 0.05 * Math.sin(t * 12.7 + 1.3) + phase * 0.12 * Math.sin(t * 19.1), on = 1 - dark;
    a.copy(gold).lerp(ember, phase * 0.6).multiplyScalar(lerp(0.5, 0.42, phase) * on);
    b.copy(gold).lerp(ember, phase).multiplyScalar(lerp(0.9, 3.4, phase) * on * flick);
    candle.copy(amber).lerp(coal, phase).multiplyScalar(2.4 * on * (0.94 + 0.05 * Math.sin(t * 9.1) + 0.04 * Math.sin(t * 15.7 + 2)));
  };
  paint();
  G.bus?.on?.('p2:dark', () => { wantDark = 1; });
  G.bus?.on?.('p2:roar', () => { wantDark = 0; want = wantHeat = 1; });
  G.bus?.on?.('boss:phase', (e) => { want = wantHeat = e && e.n >= 2 ? 1 : 0; });
  G.bus?.on?.('kill:face', () => { wantHeat = 0; });          // his fire goes out, and the sugar cools
  G.bus?.on?.('kill:dawn', () => { want = wantHeat = 0; });   // the tree has stopped burning: candle gold again, not ember

  /* A column that is hit hard enough snaps, leans in over the arena and shatters where it lands. */
  const FALL = 1.0, LEAN = 1.24;                             // seconds from the crack to the crash, radians it has turned by then
  const falls = cols.map((c) => {
    const l = Math.hypot(c.x, c.z), ix = -c.x / l, iz = -c.z / l;
    return { i: c.i, broken: c.broken, was: c.broken, buried: false, t: -1, power: 1, c, ix, iz, pivot: new THREE.Vector3(c.x + ix * 0.5, c.cut || 2.4, c.z + iz * 0.5), axis: new THREE.Vector3(iz, 0, -ix), base: new THREE.Vector3(c.x, 2.4, c.z) };
  });
  const R4 = new THREE.Matrix4(), T4 = new THREE.Matrix4(), at = new THREE.Vector3(), dirIn = new THREE.Vector3(), puff = { dir: null, n: 0, speed: 3, size: 1.4, life: 1.4 };
  const near = { i: -1, x: 0, z: 0, hook: null, dist: 1e9, broken: false };
  const rebake = () => { try { G.lights?.bakeShadows?.(); } catch { /* the old shadow stays */ } };
  // The baked moon shadow sees the plain mesh, so a fallen half is also moved underground there.
  const bury = (f, down) => {
    const c = f.c; if (c.from === undefined || f.buried === down) return;
    const pos = c.mesh.geometry.attributes.position, a = pos.array, d = down ? -60 : 60;
    for (let k = c.from; k < c.to; k++) a[k * 3 + 1] += d;
    pos.addUpdateRange(c.from * 3, (c.to - c.from) * 3); pos.needsUpdate = true; f.buried = down;
  };

  function nearestColumn(pos) {
    near.i = -1; near.dist = 1e9; near.hook = null;
    for (const f of falls) {
      if (f.broken) continue;
      const d = Math.hypot(f.c.x - pos.x, f.c.z - pos.z);
      if (d < near.dist) { near.i = f.i; near.x = f.c.x; near.z = f.c.z; near.hook = f.c.hook; near.dist = d; }
    }
    return near;
  }

  /** 0 whole .. 1 about to go: white splits around the height where it will snap */
  function crackColumn(i, amount = 1) {
    const f = falls[i]; if (!f || f.broken) return false;
    uniforms.uCrack.value[i] = clamp(amount);
    dirIn.set(f.ix, 0.3, f.iz); puff.dir = dirIn; puff.n = 12; puff.size = 0.9;
    G.fx?.burst?.('snow', f.base, puff); G.breakables?.debris?.('candy', f.base, { n: 4, dir: dirIn, power: 3.5, spread: 0.7, size: 0.7 });
    G.audio?.play?.('columnCrack', { pos: f.base, gain: 0.6, rate: 1.25 });
    return true;
  }

  function breakColumn(i, { power = 1 } = {}) {
    const f = falls[i];
    if (!f || f.broken) return false;
    f.broken = true; f.t = 0; f.power = power; uniforms.uCrack.value[i] = 1;
    dirIn.set(f.ix, 0.35, f.iz);
    G.breakables?.debris?.('candy', f.base, { n: 9, dir: dirIn, power: 5, spread: 0.8, size: 1.1 });
    puff.dir = dirIn; puff.n = 26; puff.size = 1.3; G.fx?.burst?.('snow', f.base, puff);
    G.audio?.play?.('columnCrack', { pos: f.base });
    G.cam?.shakeAt?.(f.base, 0.7, 26);
    G.bus?.emit?.('column:break', { i, pos: f.base });
    return true;
  }

  function land(f) {
    uniforms.uFall.value[f.i].makeScale(0, 0, 0);            // gone in the same moment the pieces fly
    const len = f.c.h - (f.c.cut || 2.4), sin = Math.sin(LEAN), cos = Math.cos(LEAN);
    dirIn.set(f.ix * 0.6, 0.8, f.iz * 0.6);
    for (let k = 0; k < 5; k++) {                            // pieces along the whole length of the fallen half
      const d = (0.12 + k * 0.2) * len;
      at.set(f.pivot.x + f.ix * d * sin, Math.max(0.5, f.pivot.y + d * cos), f.pivot.z + f.iz * d * sin);
      G.breakables?.debris?.(k & 1 ? 'stone' : 'candy', at, { n: 7, dir: dirIn, power: 4.5, spread: 0.9, size: 1.7 - k * 0.15 });
      G.breakables?.debris?.('column', at, { n: 1, dir: dirIn, power: 2.4, spread: 0.3, up: 0.6, size: 1.15 - k * 0.12 });   // the heavy drums stay where they fall
      puff.dir = dirIn; puff.n = 22; puff.size = 2; G.fx?.burst?.('snow', at, puff);
    }
    const p = new THREE.Vector3(f.pivot.x + f.ix * 4.2, 0, f.pivot.z + f.iz * 4.2);
    G.bus?.emit?.('impact', { pos: p, r: 3.2, power: 1, kind: 'column' });
    G.bus?.emit?.('column:hit', { i: f.i, pos: p, r: 3.2, power: f.power });
    bury(f, true); rebake();
  }

  const fall = (dt) => {
    for (const f of falls) {
      if (f.t < 0) continue;
      f.t += dt;
      const q = Math.min(1, f.t / FALL), a = 0.035 * smooth(0, 0.08, f.t) + (LEAN - 0.035) * Math.pow(q, 2.7), sink = 0.12 * smooth(0, 0.2, f.t);
      const m = uniforms.uFall.value[f.i];                   // turn about the inner edge of the stump
      m.makeTranslation(f.pivot.x, f.pivot.y - sink, f.pivot.z).multiply(R4.makeRotationAxis(f.axis, a)).multiply(T4.makeTranslation(-f.pivot.x, -f.pivot.y, -f.pivot.z));
      if (q >= 1) { f.t = -1; land(f); }
    }
  };

  /* Steel on the edge of the arena: a blade or his staff that reaches the fence rings on the iron and chips the stone. */
  const rap = { t: 9, amp: 0 }, hands = { player: { tip: new THREE.Vector3(), on: false, wait: 0, rang: 0 }, boss: { tip: new THREE.Vector3(), on: false, wait: 0, rang: 0 } };
  const hitAt = new THREE.Vector3(), away = new THREE.Vector3(), spark = { dir: away, n: 0, speed: 5, size: 0.7 }, chips = { dir: away, n: 0, speed: 3, size: 0.45 }, dust = { dir: new THREE.Vector3(0, -1, 0), n: 0, speed: 0.8, size: 0.7, life: 1.1 };
  const shiver = (x, z, amp) => { if (amp < rap.amp * Math.exp(-6 * rap.t)) return; uniforms.uRap.value.x = x; uniforms.uRap.value.y = z; rap.amp = amp; rap.t = 0; };
  function strike(who, base, tip, dt, swinging, heavy) {
    const h = hands[who]; h.wait -= dt; h.rang -= dt;
    if (!swinging || !tip || !base) { h.on = false; return; }
    const speed = h.on && dt > 0 ? tip.distanceTo(h.tip) / dt : 0; h.tip.copy(tip); h.on = true;
    if (speed < 5 || speed > 160 || h.wait > 0 || tip.x * tip.x + tip.z * tip.z < 24.8 * 24.8) return;
    for (let k = 0; k < 4; k++) {                            // from the tip down the blade
      hitAt.copy(tip).lerp(base, k * 0.17); const what = meets(hitAt.x, hitAt.y, hitAt.z); if (!what) continue;
      const l = Math.hypot(hitAt.x, hitAt.z), first = h.rang <= 0; h.wait = 0.05;
      away.set(-hitAt.x / l, 0.55, -hitAt.z / l);
      spark.n = what === 'iron' ? (first ? (heavy ? 16 : 9) : 5) : (first ? 4 : 1); spark.speed = heavy ? 7 : 5; G.fx?.burst?.('sparks', hitAt, spark);
      if (what === 'stone') { chips.n = first ? (heavy ? 9 : 5) : 2; G.fx?.burst?.('stone', hitAt, chips); }
      shiver(hitAt.x, hitAt.z, what === 'iron' ? (heavy ? 0.11 : 0.06) : 0.02);
      if (first) {                                           // one sound, one knock in the hand per swing
        dust.n = heavy ? 16 : 9; G.fx?.burst?.('snow', hitAt, dust);
        G.audio?.play?.(what === 'iron' ? 'hitIron' : 'hitStone', { pos: hitAt, near: 9, gain: who === 'boss' ? 0.55 : 0.7, rate: (what === 'iron' ? 1.15 : 1) * (heavy ? 0.8 : 1) });
        if (who === 'player') { G.cam?.shake?.(0.08, 0.12); G.input?.rumble?.(0.12, 0.35, 70); }
        G.bus?.emit?.('fence:hit', { pos: hitAt, what, by: who });
      }
      h.rang = 0.3; return;
    }
  }
  G.bus?.on?.('impact', (e) => {                             // whatever lands heavily near the edge makes the iron rattle
    if (!e?.pos || !(e.power > 0.3)) return;
    const l = Math.hypot(e.pos.x, e.pos.z); if (l < 12) return;
    shiver(e.pos.x / l * WALL.r, e.pos.z / l * WALL.r, 0.07 * Math.min(1, e.power) * smooth(13, 3, WALL.r - l));
  });
  const touch = (dt) => {
    const p = G.player, b = G.boss, on = G.state === 'fight';
    strike('player', p?.sword?.base, p?.sword?.tip, dt, on && /att|swing|heavy|light|combo|charge|ripost|slash|thrust/i.test(String(p?.state || '')), /heavy|charge/i.test(String(p?.state || '')));
    strike('boss', b?.crozier?.base, b?.crozier?.tip, dt, on && !b?.hidden, true);
    rap.t += dt; uniforms.uRap.value.z = rap.t < 1 ? rap.amp * Math.sin(rap.t * 105) * Math.exp(-6 * rap.t) : 0;
  };

  return {
    nearestColumn, crackColumn, breakColumn, isBroken: (i) => !!falls[i]?.broken,
    /** the falling half takes the game's time, so hitstop and slow motion hold it too */
    fixed(dt) { fall(dt); },
    object: root, columns: COLUMNS, material: mat, uniforms,
    colliders: COLUMNS.map((c) => ({ x: c.x, z: c.z, r: 0.75, h: c.h })),
    update(dt) {
      t += dt;
      phase += clamp(want - phase, -dt * 1.2, dt * 1.2); heat += clamp(wantHeat - heat, -dt * 1.2, dt * 1.2); dark += clamp(wantDark - dark, -dt * 5, dt * 1.6);
      paint();
      try { touch(dt); } catch { /* the fence stays quiet */ }
      const b = G.boss, h = uniforms.uHeat.value;
      if (b?.pos) h.set(b.pos.x, 2.6, b.pos.z, heat * (1 - dark) * (b.hidden ? 0 : 0.9) * (0.9 + 0.1 * Math.sin(t * 5.3)));
    },
    reset() {
      want = phase = wantHeat = heat = 0; wantDark = dark = 0; paint(); rap.t = 9; uniforms.uRap.value.z = 0; hands.player.on = hands.boss.on = false;
      let any = false;
      for (const f of falls) { if (f.broken !== f.was) any = true; f.broken = f.was; f.t = -1; bury(f, false); uniforms.uFall.value[f.i].identity(); uniforms.uCrack.value[f.i] = 0; }
      if (any) rebake();
    },
    stats() { return meshes.map((m) => ({ name: m.name, tris: m.geometry.index.count / 3 })); },
  };
}
