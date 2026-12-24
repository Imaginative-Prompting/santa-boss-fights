// @module key=gate order=34
// The Hearth: all that is left of the last house on his list. A giant's fireplace and its broken chimney; you come
// in through the fire, only that the fire has gone cold and burns as fog. The mantel remembers: one more stocking
// hangs there for every time you have died.
//
//   G.gate.object                       the group (local +Z looks at the arena)
//   G.gate.set({ open, glow })          open 0..1 parts the fog, glow 0..n makes it brighter
//   G.gate.seal()                       the fog slams shut
//   G.gate.openUp(seconds)              the fog parts and lets the light in
//   G.gate.ripple(worldPos, strength)   something touches the fog
//   G.gate.omen(seconds)                the fire is drawn in, and somebody stands in it
//   G.gate.burst()                      it comes roaring out
//
// Lean into the fog in the middle of the fight and it pushes you back: that is his door. He writes it down.
// Bus: gate:refuse {pos, count}
import * as THREE from 'three';
import { GATE, MOON_DIR } from './layout.js';
import { PAL, snowy, rng, noiseTexture } from './lib.js';
import { flames } from './flames.js';

let line = null;                                                      // what he says; the gate works without it
import('../text.js').then((m) => { line = m.line; }).catch(() => {});
import { wind } from './wind.js';

// ---------------------------------------------------------------- the opening: a pointed arch
const A = GATE.w / 2, SPRING = GATE.h * 0.557, RISE = GATE.h - SPRING;
const CX = (RISE * RISE - A * A) / (2 * A), RAD = A + CX;           // each side is struck from beyond the middle
const SLOTS = 10, MANTEL_Y = 8.0, MANTEL_Z = 1.95;
/** Half width of the arch at height y, d metres outside the opening. */
const archX = (y, d = 0) => (y <= SPRING ? A + d : Math.sqrt(Math.max(0, (RAD + d) ** 2 - (y - SPRING) ** 2)) - CX);

const lin = (hex, k = 1) => { const c = new THREE.Color(hex); return [c.r * k, c.g * k, c.b * k]; };
const mixc = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- a small mesher: chamfered stones and curved grids
class Mesher {
  constructor(seed) { this.P = []; this.N = []; this.C = []; this.M = []; this.S = []; this.I = []; this.n = 0; this.r = rng(seed); this.sway = [0, 0, 0, 0]; this.mat = [0.9, 0, 1, 0]; }
  v(p, n, c) {
    this.P.push(p[0], p[1], p[2]); this.N.push(n[0], n[1], n[2]); this.C.push(c[0], c[1], c[2]);
    this.M.push(...this.mat); this.S.push(...this.sway);
    return this.n++;
  }
  /** 8 corners, index = x + 2y + 4z. Chamfered edges that share the face normals, so the light rolls over them. */
  hexa(c, b, col) {
    const mid = [0, 0, 0]; for (const p of c) for (let k = 0; k < 3; k++) mid[k] += p[k] / 8;
    const e = (i, j) => [c[j][0] - c[i][0], c[j][1] - c[i][1], c[j][2] - c[i][2]];
    const [ax, ay, az] = [e(0, 1), e(0, 2), e(0, 4)];
    const vol = ax[0] * (ay[1] * az[2] - ay[2] * az[1]) - ax[1] * (ay[0] * az[2] - ay[2] * az[0]) + ax[2] * (ay[0] * az[1] - ay[1] * az[0]);
    if (vol < 0) c = [c[1], c[0], c[3], c[2], c[5], c[4], c[7], c[6]];
    const F = [[1, 3, 7, 5], [0, 4, 6, 2], [2, 6, 7, 3], [0, 1, 5, 4], [4, 5, 7, 6], [0, 2, 3, 1]];
    const chip = c.map(() => b * (this.r() < 0.12 ? 2.6 : 0.75 + this.r() * 0.6));
    const at = {}, edges = {};
    F.forEach((f, fi) => {
      const [p, q, s, t] = f.map((i) => c[i]);
      const u = [s[0] - p[0], s[1] - p[1], s[2] - p[2]], w = [t[0] - q[0], t[1] - q[1], t[2] - q[2]];
      let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const l = Math.hypot(...n) || 1; n = n.map((x) => x / l);
      const ids = f.map((ci, k) => {
        const o = c[ci], P = c[f[(k + 3) % 4]], X = c[f[(k + 1) % 4]], v = [0, 0, 0];
        for (const d of [P, X]) { const g = [d[0] - o[0], d[1] - o[1], d[2] - o[2]], L = Math.hypot(...g) || 1, m = Math.min(chip[ci], L * 0.42) / L; for (let a = 0; a < 3; a++) v[a] += g[a] * m; }
        return (at[ci + ':' + fi] = this.v([o[0] + v[0], o[1] + v[1], o[2] + v[2]], n, col));
      });
      this.I.push(ids[0], ids[1], ids[2], ids[0], ids[2], ids[3]);
      f.forEach((ci, k) => { const nx = f[(k + 1) % 4]; edges[ci + '>' + nx] = fi; });
    });
    for (const key in edges) {
      const [i, j] = key.split('>').map(Number); if (i > j) continue;
      const f = edges[key], g = edges[j + '>' + i];
      const a = at[j + ':' + f], q = at[i + ':' + f], s = at[i + ':' + g], t = at[j + ':' + g];
      this.I.push(a, q, s, a, s, t);
    }
    for (let i = 0; i < 8; i++) {
      const ids = F.map((f, fi) => (f.includes(i) ? at[i + ':' + fi] : -1)).filter((x) => x >= 0);
      const g = (k) => [this.P[k * 3], this.P[k * 3 + 1], this.P[k * 3 + 2]], [p, q, s] = ids.map(g);
      const u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], w = [s[0] - p[0], s[1] - p[1], s[2] - p[2]];
      const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const out = n[0] * (c[i][0] - mid[0]) + n[1] * (c[i][1] - mid[1]) + n[2] * (c[i][2] - mid[2]);
      this.I.push(ids[0], out > 0 ? ids[1] : ids[2], out > 0 ? ids[2] : ids[1]);
    }
  }
  /** A stone in a wall: chamfered in front, open at the back, without an underside. 16 triangles instead of 44. */
  stone(c, b, col) {
    const sub = (p, q) => [q[0] - p[0], q[1] - p[1], q[2] - p[2]], cross = (u, w) => [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const unit = (n) => { const l = Math.hypot(...n) || 1; return [n[0] / l, n[1] / l, n[2] / l]; };
    const h = cross(sub(c[0], c[1]), sub(c[0], c[2])), d = sub(c[0], c[4]);
    if (h[0] * d[0] + h[1] * d[1] + h[2] * d[2] < 0) c = [c[1], c[0], c[3], c[2], c[5], c[4], c[7], c[6]];
    const F = [4, 5, 7, 6], cut = {}, go = (i, j, k) => { const v = sub(c[i], c[j]), l = Math.hypot(...v) || 1, q = Math.min(k, l * 0.42) / l; return [v[0] * q, v[1] * q, v[2] * q]; };
    for (const i of F) cut[i] = b * (this.r() < 0.12 ? 2.6 : 0.75 + this.r() * 0.6);
    const nf = unit(cross(sub(c[4], c[7]), sub(c[5], c[6]))), front = {};
    F.forEach((i, k) => { const p = go(i, F[(k + 3) % 4], cut[i]), q = go(i, F[(k + 1) % 4], cut[i]), o = c[i]; front[i] = this.v([o[0] + p[0] + q[0], o[1] + p[1] + q[1], o[2] + p[2] + q[2]], nf, col); });
    this.I.push(front[4], front[5], front[7], front[4], front[7], front[6]);
    for (const [f0, f1, b1, b0] of [[7, 5, 1, 3], [4, 6, 2, 0], [6, 7, 3, 2], [5, 4, 0, 1]]) {
      const n = unit(cross(sub(c[f0], c[b1]), sub(c[f1], c[b0]))), e = (i, k) => { const g = go(i, k, cut[i]), o = c[i]; return this.v([o[0] + g[0], o[1] + g[1], o[2] + g[2]], n, col); };
      const p = e(f0, b0), q = e(f1, b1);
      this.I.push(front[f1], front[f0], p, front[f1], p, q);
      if (f0 !== 5) { const r = this.v(c[b1], n, col), t = this.v(c[b0], n, col); this.I.push(p, q, r, p, r, t); this.fix(6); }
      this.fix(6, f0 !== 5 ? 6 : 0);
    }
  }
  /** Turn the last triangles so that they face the way their normals point. */
  fix(n, skip = 0) {
    const g = (k, a) => [a[k * 3], a[k * 3 + 1], a[k * 3 + 2]];
    for (let i = this.I.length - skip - n; i < this.I.length - skip; i += 3) {
      const [a, b, c] = [this.I[i], this.I[i + 1], this.I[i + 2]], p = g(a, this.P), q = g(b, this.P), r = g(c, this.P), u = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], w = [r[0] - p[0], r[1] - p[1], r[2] - p[2]];
      const m = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; let d = 0;
      for (const k of [a, b, c]) { const nn = g(k, this.N); d += nn[0] * m[0] + nn[1] * m[1] + nn[2] * m[2]; }
      if (d < 0) { this.I[i + 1] = c; this.I[i + 2] = b; }
    }
  }
  box(x0, x1, y0, y1, z0, z1, col) {
    for (const [n, p] of [[[1, 0, 0], [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]]], [[-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]], [[0, 1, 0], [[x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]]], [[0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]], [[0, 0, -1], [[x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0]]]]) { const i = p.map((q) => this.v(q, n, col)); this.I.push(i[0], i[1], i[2], i[0], i[2], i[3]); }
  }
  block(x0, x1, y0, y1, z0, z1, col, { b = 0.045, j = 0.02, rot = 0, tilt = 0, full = false } = {}) {
    const c = [], r = this.r, mx = (x0 + x1) / 2, my = (y0 + y1) / 2, mz = (z0 + z1) / 2, cr = Math.cos(rot), sr = Math.sin(rot), ct = Math.cos(tilt), st = Math.sin(tilt);
    for (let i = 0; i < 8; i++) {
      let x = (i & 1 ? x1 : x0) + (r() - 0.5) * 2 * j, y = (i & 2 ? y1 : y0) + (r() - 0.5) * j, z = (i & 4 ? z1 : z0) + (r() - 0.5) * 2 * j;
      if (tilt) { const dx = x - mx, dy = y - my; x = mx + dx * ct - dy * st; y = my + dx * st + dy * ct; }
      if (rot) { const dx = x - mx, dz = z - mz; x = mx + dx * cr + dz * sr; z = mz - dx * sr + dz * cr; }
      c.push([x, y, z]);
    }
    if (full) this.hexa(c, b, col); else this.stone(c, b, col);
  }
  /** A curved sheet: f(u, v) -> [x, y, z], u and v 0..1. Normals come from the neighbours. wrap closes it in u. */
  grid(nu, nv, f, col, { wrap = false, flip = false } = {}) {
    const W = nu + 1, pts = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pts.push(f(wrap && i === nu ? 0 : i / nu, j / nv));
    const g = (i, j) => pts[clamp(j, 0, nv) * W + (wrap ? ((i % nu) + nu) % nu : clamp(i, 0, nu))];
    const base = this.n;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = g(i - 1, j), b = g(i + 1, j), c = g(i, j - 1), d = g(i, j + 1);
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - c[0], d[1] - c[1], d[2] - c[2]];
      let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      let l = Math.hypot(...n); if (l < 1e-9) { n = [w[0], w[1], w[2]]; l = Math.hypot(...n) || 1; }
      const s = (flip ? -1 : 1) / l;
      this.v(pts[j * W + i], [n[0] * s, n[1] * s, n[2] * s], typeof col === 'function' ? col(i / nu, j / nv, pts[j * W + i]) : col);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * W + i, b = a + 1, c = a + W, d = c + 1;
      flip ? this.I.push(a, c, b, b, c, d) : this.I.push(a, b, c, b, d, c);
    }
  }
  /** A round, tapering limb through points; rad(t) or a list of radii. flat squeezes it in z. */
  limb(pts, rad, col, { sides = 8, steps = 10, flat = 1, rough = 0, twist = 0 } = {}) {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const R = typeof rad === 'function' ? rad : (t) => { const k = t * (rad.length - 1), i = Math.min(rad.length - 2, Math.floor(k)); return rad[i] + (rad[i + 1] - rad[i]) * (k - i); };
    const fr = curve.computeFrenetFrames(steps, false), ring = [];
    for (let j = 0; j <= steps; j++) ring.push(curve.getPointAt(j / steps));
    this.grid(sides, steps, (u, v) => {
      const j = Math.round(v * steps), a = u * Math.PI * 2 + v * twist, N = fr.normals[j], B = fr.binormals[j], p = ring[j];
      const q = R(v) * (1 + rough * Math.sin(a * 3 + v * 19) * Math.cos(v * 31 + a));
      const c = Math.cos(a) * q, s = Math.sin(a) * q;
      return [p.x + N.x * c + B.x * s, p.y + N.y * c + B.y * s, p.z + (N.z * c + B.z * s) * flat];
    }, col, { wrap: true });
  }
  lathe(x, z, prof, col, sides = 14, wob = 0) {
    this.grid(sides, prof.length - 1, (u, v) => {
      const [r, y] = prof[Math.round(v * (prof.length - 1))], a = u * Math.PI * 2, q = r * (1 + wob * Math.sin(a * 2 + y * 7) + wob * 0.7 * Math.sin(a * 5 - y * 13));
      return [x + Math.cos(a) * q, y, z - Math.sin(a) * q];
    }, col, { wrap: true });
  }
  ball(c, r, col, sides = 14, rings = 10, f = null) {
    this.grid(sides, rings, (u, v) => {
      const a = u * Math.PI * 2, b = (v - 0.5) * Math.PI, k = f ? f(a, b) : 1;
      return [c[0] + Math.cos(a) * Math.cos(b) * r[0] * k, c[1] + Math.sin(b) * r[1] * k, c[2] - Math.sin(a) * Math.cos(b) * r[2] * k];
    }, col, { wrap: true });
  }
  /** Snow lying on a ledge: a soft loaf that sags over the edges. */
  snowPad(x0, x1, z0, z1, y, h, { over = 0.07, cell = 0.3 } = {}) {
    const keep = this.mat; this.mat = [0.85, 0, 1, 0];
    const w = x1 - x0 + over * 2, d = z1 - z0 + over * 2, nu = Math.max(4, Math.round(w / cell)), nv = Math.max(4, Math.round(d / cell)), s = this.r() * 90, col = lin(PAL.snow);
    this.grid(nu, nv, (u, v) => {
      const px = u * w, pz = v * d, e = Math.min(px, w - px, 9), g = Math.min(pz, d - pz, 9), t = clamp(Math.min(e, g) / Math.min(h * 1.5, d * 0.5)), k = Math.sqrt(1 - (1 - t) ** 2);
      const n = 0.72 + 0.2 * Math.sin(px * 1.9 + s) + 0.14 * Math.sin(px * 4.3 + pz * 3.1 + s * 2) + 0.1 * Math.cos(pz * 5.2 - px * 2.2 + s);
      return [x0 - over + px, y - 0.05 * (1 - k) + h * k * n, z1 + over - pz];
    }, col);
    this.mat = keep;
  }
}

// ---------------------------------------------------------------- the building
function build() {
  const m = new Mesher(52), r = m.r, spots = [], boxes = [];
  const stone = lin(PAL.stone), dark = lin(PAL.stoneDark), warm = lin(0x5a5250), core = lin(0x10131b), wood = lin(PAL.wood), iron = lin(PAL.iron), bone = lin(PAL.bone), wax = lin(PAL.wax), fur = lin(0xb9b4a6);
  const rock = () => { const t = r(), c = mixc(mixc(dark, stone, 0.4 + r() * 0.6), warm, t < 0.16 ? 0.4 : 0.06 * r()), k = 1.05 + r() * 0.62; return [c[0] * k, c[1] * k, c[2] * k]; };
  const STONE = [0.9, 0, 1, 0], IRON = [0.45, 0.85, 0.6, 0], WOOD = [0.8, 0, 1, 0], BONE = [0.65, 0, 0.8, 0], WAX = [0.55, 0, 0.25, 0.12], WOOL = [0.97, 0, 0.35, 0];
  const solid = (x0, x1, y0, y1, z0, z1, inset = 0.07) => {
    boxes.push([x0, x1, y0, y1, z0, z1]);
    m.mat = [1, 0, 0, 0]; m.box(x0 + inset, x1 - inset, y0 + inset, y1 - inset, z0 + 0.01, z1 - inset, core); m.mat = STONE;
  };
  // one layer of stones from x0 to x1; some sit proud, some have sunk back
  const course = (x0, x1, y0, y1, z0, z1, avg, o = {}) => {
    let x = x0;
    while (x < x1 - 0.02) {
      let w = avg * (0.65 + r() * 0.75); if (x1 - x - w < avg * 0.45) w = x1 - x;
      if (!(o.miss && r() < o.miss)) { const q = r() * 0.07 - 0.02; m.block(x + 0.008, x + w - 0.008, y0 + 0.006, y1 - 0.006, z0 - q * 0.5, z1 + q, rock(), { b: o.b ?? 0.045, j: 0.016 }); }
      x += w;
    }
  };
  m.mat = STONE;

  // the two piers, with the curve of the arch cut out of them
  for (const s of [-1, 1]) {
    const lay = (x0, x1, y0, y1, z0, z1, avg, o) => (s > 0 ? course(x0, x1, y0, y1, z0, z1, avg, o) : course(-x1, -x0, y0, y1, z0, z1, avg, o));
    solid(...(s > 0 ? [2.95, 4.2] : [-4.2, -2.95]), 0, MANTEL_Y, -1.1, 0.9);
    lay(2.52, 4.62, -0.3, 0.5, -1.25, 1.2, 1.1, { b: 0.07 }); lay(2.52, 4.5, 0.5, 0.72, -1.2, 1.08, 1.4, { b: 0.08 });
    m.snowPad(...(s > 0 ? [3.0, 4.55] : [-4.55, -3.0]), 0.86, 1.14, 0.7, 0.16);
    let y = 0.72;
    while (y < MANTEL_Y - 0.05) {
      const h = Math.min(0.4 + r() * 0.14, MANTEL_Y - y), y1 = MANTEL_Y - y - h < 0.2 ? MANTEL_Y : y + h;
      const a = Math.max(0.05, archX(y, 0.42)), b = Math.max(0.05, archX(y1, 0.42));
      if (y < SPRING) lay(2.9, 4.2 + (r() < 0.4 ? 0.06 : 0), y, y1, -1.1, 0.9, 0.78);
      else {                                                           // stones that end on the curve
        const cut = Math.min(4.1, a + 0.5 + r() * 0.5), z = 0.88 + r() * 0.05, xs = [a, cut, b, cut], c = [];
        for (let i = 0; i < 8; i++) c.push([s * xs[i & 3], (i & 2 ? y1 : y) + (i & 2 ? -0.006 : 0.006), i & 4 ? z : -1.1]);
        m.stone(c, 0.04, rock());
        lay(cut, 4.2 + (r() < 0.4 ? 0.06 : 0), y, y1, -1.1, 0.9, 0.7);
      }
      y = y1;
    }
    // inner order of the jamb and its slender shafts
    for (let q = 0, yy = 0.72; yy < SPRING - 0.01; q++) { const y1 = Math.min(SPRING, yy + 0.62 + r() * 0.2); m.block(s * 2.5, s * 2.97, yy, y1, -0.6, 0.5, rock(), { j: 0.012 }); yy = y1; }
    const shaft = (x, z, q) => m.lathe(s * x, z, [[q * 1.75, 0.5], [q * 1.8, 0.62], [q * 1.35, 0.7], [q * 1.5, 0.78], [q, 0.88], [q * 0.97, 2.0], [q * 1.22, 2.06], [q * 1.22, 2.16], [q * 0.97, 2.22], [q * 0.95, SPRING - 0.62], [q * 1.25, SPRING - 0.55], [q * 1.05, SPRING - 0.47], [q * 1.45, SPRING - 0.2], [q * 2.1, SPRING - 0.08], [q * 2.1, SPRING + 0.04]], rock(), 8);
    shaft(2.72, 0.66, 0.13); shaft(3.12, 1.0, 0.15);

    // two rings of voussoirs
    const ring = (ri, ro, z0, z1, N, b) => {
      const top = Math.acos(clamp(CX / (RAD + ri)));
      for (let i = 0; i < N; i++) {
        const t0 = (i / N) * top + 0.004, t1 = ((i + 1) / N) * top - 0.004, zz = z1 + (r() - 0.5) * 0.06, c = [];
        for (let k = 0; k < 8; k++) { const a = k & 2 ? t1 : t0, q = RAD + (k & 1 ? ro : ri); c.push([s * Math.max(0.0, Math.cos(a) * q - CX), SPRING + Math.sin(a) * q, k & 4 ? zz : z0]); }
        m.stone(c, b, rock());
      }
    };
    ring(0, 0.44, -0.6, 0.62, 9, 0.05); ring(0.42, 0.92, -0.2, 1.08, 8, 0.055); ring(0.9, 1.06, 0.6, 1.24, 12, 0.03);

    // corbels that carry the beam, a wall that has fallen away in steps
    [[6.75, 7.2, 1.16], [7.2, 7.62, 1.46], [7.62, 8.02, 1.78]].forEach(([y0, y1, z]) => m.block(s * 3.35, s * 4.08, y0, y1, 0.8, z, rock(), { b: 0.09, full: true }));
    let hgt = 3.5 + r() * 0.5;
    for (let x = 4.2; x < 6.5; x += 0.78) {
      const x1 = x + 0.78, h = Math.max(0.42, hgt); let yy = -0.2;
      while (yy < h) { const y1 = yy + 0.36 + r() * 0.12; lay(x, x1, yy, y1, -0.95, -0.2, 0.55, { miss: yy > h - 0.6 ? 0.25 : 0 }); yy = y1; }
      solid(...(s > 0 ? [x, x1] : [-x1, -x]), 0, h, -0.95, -0.2, 0.05);
      m.snowPad(...(s > 0 ? [x, x1] : [-x1, -x]), -0.95, -0.2, yy - 0.02, 0.2);
      hgt -= 0.75 + r() * 0.5;
    }
  }
  // keystone and what lies in front of the hearth
  m.hexa([0, 1, 2, 3, 4, 5, 6, 7].map((k) => [(k & 1 ? 1 : -1) * (k & 2 ? 0.46 : 0.27), k & 2 ? MANTEL_Y + 0.02 : GATE.h - 0.12, k & 4 ? 1.42 : 0.1]), 0.07, stone);
  for (let i = 0, x = -2.9; i < 5; i++) { const w = 1.0 + r() * 0.35; m.block(x, Math.min(3.0, x + w), -0.25, 0.03, -1.6, 1.9 + r() * 0.3, mixc(rock(), core, 0.45), { b: 0.05, j: 0.03, full: true }); x += w; }
  [[4.9, 1.6], [5.7, 0.9], [-5.3, 1.3], [-4.7, 2.1], [6.2, 2.0], [-6.1, 0.6]].forEach(([x, z]) => { const w = 0.3 + r() * 0.35; m.block(x - w, x + w, -0.12, 0.2 + r() * 0.3, z - 0.28, z + 0.28, rock(), { b: 0.07, j: 0.05, rot: r() * 3, tilt: (r() - 0.5) * 0.7, full: true }); });

  // the oak beam, hewn with an axe
  m.mat = WOOD; boxes.push([-5.1, 5.1, MANTEL_Y, MANTEL_Y + 0.56, 0.1, MANTEL_Z]);
  const sq = (a) => { const c = Math.cos(a), s = Math.sin(a), p = 0.28; return [Math.sign(c) * Math.abs(c) ** p, Math.sign(s) * Math.abs(s) ** p]; };
  const beam = (u, v) => { const [a, b] = sq(u * Math.PI * 2), x = -5.15 + v * 10.3, n = 0.028 * Math.sin(x * 5.1 + a * 2) + 0.02 * Math.sin(x * 11.7 + b * 5) + 0.014 * Math.sin(x * 23 + a * 9); return [x, MANTEL_Y + 0.28 + b * (0.28 + n) - 0.05 * Math.cos(x * 0.3), 1.02 - a * (0.93 + n)]; };
  m.grid(12, 26, beam, (u, v, p) => { const k = 0.75 + 0.5 * Math.abs(Math.sin(p[1] * 41 + Math.sin(p[0] * 1.7) * 2)) * (0.6 + 0.4 * Math.sin(p[0] * 3)); return [wood[0] * k, wood[1] * k, wood[2] * k]; }, { wrap: true });
  for (const e of [0, 1]) m.grid(12, 1, (u, v) => (v < 0.5 ? beam(u, e) : [e ? 5.17 : -5.17, MANTEL_Y + 0.23, 1.02]), mixc(wood, warm, 0.4), { wrap: true, flip: !e });
  m.snowPad(-4.98, 4.98, 0.62, MANTEL_Z - 0.06, MANTEL_Y + 0.47, 0.29, { over: 0.05, cell: 0.27 });
  // icicles where the warmth of the candles has been melting the snow
  m.mat = [0.12, 0, 0, 0.0];
  for (let x = -4.9; x < 4.95; x += 0.2 + r() * 0.42) { const l = 0.14 + r() * r() * 0.75, q = 0.022 + l * 0.034, z = MANTEL_Z - 0.09 + r() * 0.05; m.limb([[x, MANTEL_Y + 0.1, z], [x, MANTEL_Y - l * 0.45, z], [x + 0.01, MANTEL_Y - l, z]], [q, q * 0.62, 0.004], lin(PAL.ice, 1.7), { sides: 4, steps: 3 }); }
  m.mat = STONE;

  // chimney breast in crow steps, then the stack
  m.mat = STONE;
  let y = MANTEL_Y + 0.5, half = 3.55;
  for (let i = 0; y < 12.9; i++) {
    const h = 0.42 + r() * 0.06, nh = Math.max(1.5, half - (i % 2 ? 0.44 + r() * 0.12 : 0));
    course(-half, half, y, y + h, -1.0, 0.66, 0.85); if (i % 2) boxes[boxes.length - 1][3] = y + h; else boxes.push([-half, half, y, y + h, -1.0, 0.66]);
    if (half - nh > 0.1) for (const s of [-1, 1]) m.snowPad(...(s > 0 ? [nh - 0.02, half] : [-half, -nh + 0.02]), -1.0, 0.66, y + h - 0.02, 0.2, { over: 0.05 });
    y += h; half = nh;
  }
  m.mat = [1, 0, 0, 0]; for (let q = 8.6; q < 17.2; q += 0.8) m.box(-1.32, 1.32, q, q + 0.84, -0.94, 0.5, core); m.mat = STONE;
  const stackY = y; boxes.push([-1.4, 1.4, stackY, 18, -0.95, 0.6]);
  course(-1.62, 1.62, y, y + 0.24, -1.12, 0.78, 0.8); y += 0.24; m.snowPad(-1.6, 1.6, 0.6, 0.76, y - 0.02, 0.1);
  for (let i = 0; y < 19; i++) {
    const h = 0.34 + r() * 0.06, up = smooth(16.6, 18.8, y), cap = y > 16.9 && y < 17.6 ? 0.16 : 0;
    // broken from the right: the higher, the less of it is left
    course(-1.4 - cap, 1.4 + cap - up * 2.3, y, y + h, -0.95 - cap, 0.6 + cap, 0.62, { miss: up * 0.3, b: 0.035 });
    y += h;
  }
  m.snowPad(-1.45, -0.95, -0.9, 0.55, y - 0.03, 0.22); m.snowPad(0.3, 1.45, -0.95, 0.6, 17.55, 0.24);
  m.mat = [0.8, 0, 1, 0]; m.lathe(-0.62, -0.15, [[0.36, 18.3], [0.38, 18.6], [0.29, 18.7], [0.26, 19.5], [0.31, 19.56], [0.31, 19.68], [0.22, 19.7], [0.21, 19.2]], lin(0x4a3630), 10, 0.02);

  // firedogs: twisted iron, a curl of antler on each
  m.mat = IRON;
  for (const s of [-1, 1]) {
    const x = s * 2.06, z = 0.95;
    m.limb([[x, 0, z], [x, 0.8, z], [x, 1.6, z + 0.02]], (t) => 0.062 * (t < 0.16 || t > 0.86 ? 1.12 : 1), iron, { sides: 4, steps: 16, twist: 9 });
    for (const q of [0.3, 1.36]) m.ball([x, q, z], [0.1, 0.045, 0.1], iron, 7, 4);
    m.limb([[x - 0.3, 0, z + 0.1], [x - 0.14, 0.24, z], [x, 0.36, z], [x + 0.14, 0.24, z], [x + 0.3, 0, z + 0.1]], [0.05, 0.05], iron, { sides: 4, steps: 8 });
    m.ball([x, 1.58, z + 0.02], [0.13, 0.13, 0.13], iron, 8, 6);
    for (const q of [-1, 1]) { m.limb([[x, 1.64, z], [x + q * 0.2, 1.86, z + 0.05], [x + q * 0.3, 2.2, z + 0.1], [x + q * 0.2, 2.5, z + 0.16]], [0.045, 0.035, 0.014], iron, { sides: 4, steps: 6 }); m.limb([[x + q * 0.26, 2.0, z + 0.07], [x + q * 0.44, 2.16, z + 0.16], [x + q * 0.46, 2.36, z + 0.22]], [0.03, 0.01], iron, { sides: 4, steps: 3 }); }
  }

  // one of the old team, nailed over the fire; candles on every tine
  m.mat = BONE;
  const sy = MANTEL_Y + 0.62, sz = MANTEL_Z + 0.12, shade = (u, v, p) => { const k = 0.8 + 0.25 * Math.sin(p[1] * 9 + p[0] * 5) + 0.12 * Math.sin(p[1] * 31); return [bone[0] * k, bone[1] * k, bone[2] * k]; };
  const prof = [[0, 0.03, 0.03], [0.05, 0.2, 0.17], [0.16, 0.33, 0.28], [0.27, 0.385, 0.31], [0.36, 0.37, 0.29], [0.47, 0.25, 0.24], [0.62, 0.185, 0.2], [0.8, 0.165, 0.165], [0.92, 0.17, 0.13], [0.975, 0.12, 0.085], [1, 0.02, 0.02]];
  const size = (t) => { let i = 0; while (i < prof.length - 2 && t > prof[i + 1][0]) i++; const f = smooth(prof[i][0], prof[i + 1][0], t); return [prof[i][1] + (prof[i + 1][1] - prof[i][1]) * f, prof[i][2] + (prof[i + 1][2] - prof[i][2]) * f]; };
  // how deep a point lies in a hollow: the eyes to the sides, one long opening over the nose
  const bump2 = (da, dt) => Math.exp(-da * da - dt * dt), front = (u) => { const a = u * 2 * Math.PI - Math.PI / 2; return Math.atan2(Math.sin(a), Math.cos(a)); };
  const hollow = (u, v) => { const a = front(u); return Math.min(1, Math.max(bump2((Math.abs(a) - 0.95) / 0.44, (v - 0.345) / 0.072), 0.95 * bump2(a / 0.5, (v - 0.85) / 0.088))); };
  const rim = (u, v) => { const a = front(u); return bump2((Math.abs(a) - 0.95) / 0.62, (v - 0.29) / 0.05) - 0.5 * bump2(a / 0.3, (v - 0.5) / 0.14); };
  m.grid(26, 24, (u, v) => {
    const a = u * Math.PI * 2, [w, d] = size(v), k = 1 - 0.5 * hollow(u, v) + 0.16 * rim(u, v), ax = v * 1.72, bend = 0.3 * v * v;
    // u = 0.25 looks forward
    return [Math.cos(a) * w * k, sy + 0.5 - ax * 0.965 + Math.sin(a) * d * k * 0.26, sz - 0.12 + ax * 0.36 - bend * 0.35 + Math.sin(a) * d * k];
  }, (u, v, p) => { const c = shade(u, v, p), k = 1 - 0.93 * smooth(0.35, 0.8, hollow(u, v)), crack = 1 - 0.35 * smooth(0.93, 1, Math.sin(p[1] * 17 + Math.sin(p[0] * 23) * 1.4)); return [c[0] * k * crack, c[1] * k * crack, c[2] * k * crack]; }, { wrap: true });
  const candle = (x, y0, z, q, h) => {
    const keep = m.mat; m.mat = WAX;
    m.lathe(x, z, [[q * 1.35, y0], [q * 1.12, y0 + h * 0.12], [q, y0 + h * 0.4], [q * 1.04, y0 + h * 0.8], [q * 1.1, y0 + h * 0.96], [q * 0.8, y0 + h], [0.004, y0 + h - q * 0.35]], (u, v) => { const k = 0.55 + 0.5 * v; return [wax[0] * k, wax[1] * k * 0.94, wax[2] * k * 0.86]; }, 7, 0.06);
    m.mat = keep; spots.push([x, y0 + h + 0.02, z, 0.13 + q * 0.75]);
  };
  for (const s of [-1, 1]) {
    m.mat = BONE;
    const main = [[s * 0.16, sy + 0.24, sz - 0.12], [s * 0.62, sy + 0.72, sz - 0.42], [s * 1.35, sy + 1.12, sz - 0.5], [s * 2.05, sy + 1.95, sz - 0.3], [s * 2.2, sy + 3.0, sz - 0.02], [s * 1.95, sy + 3.75, sz + 0.12]];
    m.limb(main, [0.12, 0.115, 0.1, 0.085, 0.06, 0.025], shade, { sides: 7, steps: 14, rough: 0.04 });
    const tine = (a, b, c, q) => { m.limb([a, b, c], [q, q * 0.75, 0.02], shade, { sides: 5, steps: 5, rough: 0.04 }); candle(c[0], c[1] - 0.05, c[2], 0.052, 0.2 + r() * 0.12); };
    tine([s * 0.55, sy + 0.66, sz - 0.36], [s * 0.72, sy + 1.05, sz - 0.02], [s * 0.7, sy + 1.6, sz + 0.12], 0.075);
    tine([s * 1.2, sy + 1.02, sz - 0.5], [s * 1.28, sy + 1.6, sz - 0.3], [s * 1.18, sy + 2.35, sz - 0.12], 0.075);
    tine([s * 1.85, sy + 1.62, sz - 0.4], [s * 2.5, sy + 1.85, sz - 0.2], [s * 2.85, sy + 2.4, sz], 0.065);
    tine([s * 2.18, sy + 2.55, sz - 0.14], [s * 2.62, sy + 2.95, sz], [s * 2.78, sy + 3.5, sz + 0.1], 0.05);
    candle(s * 1.95, sy + 3.68, sz + 0.12, 0.05, 0.24);
  }
  // candles that have been burning on the mantel for as long as anyone remembers
  for (const [x, z, q, h] of [[-4.65, 1.25, 0.11, 0.52], [-4.38, 1.5, 0.09, 0.3], [-4.12, 1.2, 0.12, 0.78], [-3.82, 1.52, 0.08, 0.22], [-2.5, 1.42, 0.1, 0.42], [-1.6, 1.3, 0.08, 0.26], [1.75, 1.35, 0.1, 0.5], [2.02, 1.55, 0.08, 0.24], [3.3, 1.4, 0.09, 0.36], [3.95, 1.25, 0.12, 0.66], [4.24, 1.52, 0.09, 0.34], [4.6, 1.3, 0.1, 0.5]]) candle(x, MANTEL_Y + 0.56, z, q, h);

  // the stockings, in the order in which they are hung
  const slots = [-2.95, 2.2, 3.75, -1.42, -4.5, 1.4, -3.72, 2.98, -2.18, 4.52], reds = [lin(PAL.driedRed, 2.3), lin(0x6a5c4a, 1.2), lin(PAL.driedRedDark, 2.5), lin(0x4a5266, 1.5), lin(0x2a4238, 1.3)];
  const first = m.I.length;
  const hang = slots.map((x, i) => {
    const s = 0.86 + r() * 0.38, dir = r() < 0.5 ? -1 : 1, hx = x, hy = MANTEL_Y + 0.16, hz = MANTEL_Z + 0.1, a = reds[i % reds.length], b = i % 3 === 1 ? lin(PAL.ivory, 0.8) : mixc(a, fur, 0.4), full = 0.9 + r() * 0.35;
    m.mat = IRON; m.sway = [0, 0, 0, 0]; m.limb([[hx, hy + 0.03, hz - 0.2], [hx, hy + 0.05, hz + 0.06]], [0.035, 0.05], iron, { sides: 4, steps: 1 });
    m.mat = WOOL; m.sway = [hx, hy, hz, i + 1];
    const P = [[0, -0.12], [0, -0.6], [0.0, -1.02], [0.06, -1.36], [0.3, -1.56], [0.6, -1.58], [0.8, -1.52]], Rr = [0.24, 0.225, 0.23, 0.27, 0.22, 0.2, 0.05];
    const at = (t) => { const k = t * 6, j = Math.min(5, Math.floor(k)), f = k - j, e = f * f * (3 - 2 * f); return [P[j][0] + (P[j + 1][0] - P[j][0]) * f, P[j][1] + (P[j + 1][1] - P[j][1]) * f, Rr[j] + (Rr[j + 1] - Rr[j]) * e]; };
    m.grid(11, 20, (u, v) => {
      const [px, py, q] = at(v), g = at(Math.min(1, v + 0.02)), h = at(Math.max(0, v - 0.02)), L = Math.hypot(g[0] - h[0], g[1] - h[1]) || 1, nx = (g[1] - h[1]) / L, ny = -(g[0] - h[0]) / L, c = Math.cos(u * Math.PI * 2), n = Math.sin(u * Math.PI * 2);
      const lump = 1 + 0.07 * Math.sin(v * 17 + i * 3) * Math.sin(u * 6.28 * 2 + i) + 0.05 * Math.sin(v * 31 + u * 12);
      return [hx + dir * (px - nx * c * q * lump) * s, hy + (py - ny * c * q * lump) * s, hz + (0.03 + dir * n * q * 0.62 * full * lump) * s];
    }, (u, v) => { const heel = smooth(0.42, 0.5, v) * (1 - smooth(0.6, 0.66, v)) * (Math.cos(u * 6.283) > 0.1 ? 1 : 0), toe = smooth(0.84, 0.88, v), stripe = i % 2 ? (Math.floor(v * 15) % 2 ? 1 : 0) : 0, c = mixc(a, b, Math.max(heel, toe, stripe * 0.85)), k = 0.85 + 0.15 * Math.sin(v * 210); return [c[0] * k, c[1] * k, c[2] * k]; }, { wrap: true });
    m.lathe(hx, hz + 0.03 * s, [[0.02, hy - 0.05 * s], [0.25 * s, hy - 0.04 * s], [0.31 * s, hy - 0.1 * s], [0.32 * s, hy - 0.22 * s], [0.3 * s, hy - 0.33 * s], [0.22 * s, hy - 0.37 * s]].reverse(), fur, 11, 0.045);
    m.sway = [0, 0, 0, 0];
    return { x: hx, y: hy, z: hz, s };
  });
  return { m, spots, boxes, hang, first, each: (m.I.length - first) / slots.length };
}

// ---------------------------------------------------------------- light that never moves is worked out once, per vertex
function bake({ m, spots, boxes }) {
  const n = m.n, P = m.P, N = m.N, L = new Float32Array(n * 4), r = rng(9);
  const hit = (ox, oy, oz, dx, dy, dz, far) => {
    for (const b of boxes) {
      if (ox > b[0] && ox < b[1] && oy > b[2] && oy < b[3] && oz > b[4] && oz < b[5]) continue;
      const ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
      const a = (b[0] - ox) * ix, c = (b[1] - ox) * ix, d = (b[2] - oy) * iy, e = (b[3] - oy) * iy, f = (b[4] - oz) * iz, g = (b[5] - oz) * iz;
      const t0 = Math.max(Math.min(a, c), Math.min(d, e), Math.min(f, g)), t1 = Math.min(Math.max(a, c), Math.max(d, e), Math.max(f, g));
      if (t1 > Math.max(t0, 0) && t0 > 0.02 && t0 < far) return true;
    }
    return false;
  };
  const moon = [-MOON_DIR[0], MOON_DIR[1], -MOON_DIR[2]], dirs = [];
  for (let i = 0; i < 7; i++) { const a = i * 2.39996, y = 1 - ((i + 0.5) / 7) * 1.6, q = Math.sqrt(Math.max(0, 1 - y * y)); dirs.push([Math.cos(a) * q, y, Math.sin(a) * q]); }
  const fog = []; for (const x of [-1.5, 0, 1.5]) for (const y of [0.8, 2.8, 4.8]) fog.push([x, y, 0.1]);
  for (let i = 0; i < n; i++) {
    const nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2], x = P[i * 3] + nx * 0.06, y = P[i * 3 + 1] + ny * 0.06, z = P[i * 3 + 2] + nz * 0.06;
    let open = 0, all = 0;
    for (const d of dirs) { const c = d[0] * nx + d[1] * ny + d[2] * nz; if (c < 0.08) continue; all += c; if (!(d[1] < 0 && y + d[1] * 2.6 < 0) && !hit(x, y, z, d[0], d[1], d[2], 2.8)) open += c; }
    let lit = 0; if (nx * moon[0] + ny * moon[1] + nz * moon[2] > 0) for (let k = 0; k < 2; k++) if (!hit(x, y, z, moon[0] + (r() - 0.5) * 0.05, moon[1] + (r() - 0.5) * 0.05, moon[2], 30)) lit += 0.5;
    let warm = 0; for (const s of spots) { const dx = s[0] - x, dy = s[1] - y, dz = s[2] + 0.05 - z, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 16) continue; const c = (dx * nx + dy * ny + dz * nz) / Math.sqrt(d2 + 1e-4); warm += Math.max(0, c * 0.8 + 0.2) / (0.35 + d2 * 2.4); }
    let cold = 0; for (const s of fog) { const dx = s[0] - x, dy = s[1] - y, dz = s[2] - z, d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2) + 1e-4; cold += (Math.max(0, (dx * nx + dy * ny + dz * nz) / d) * clamp(0.25 + Math.abs(dz) / d)) / (0.8 + d2); }
    L[i * 4] = 0.25 + 0.75 * (all ? open / all : 1); L[i * 4 + 1] = lit; L[i * 4 + 2] = Math.min(2.5, warm * 0.55); L[i * 4 + 3] = Math.min(4, cold * 1.5);
  }
  return L;
}

const DITHER = /* glsl */`
uniform float uFade;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float archD(vec2 p) { p.x = abs(p.x); return p.y < ${SPRING.toFixed(3)} ? p.x - ${A.toFixed(3)} : length(p - vec2(${(-CX).toFixed(4)}, ${SPRING.toFixed(3)})) - ${RAD.toFixed(4)}; }
`;

export default function create(G) {
  const group = new THREE.Group(); group.name = 'gate';
  group.position.set(GATE.x, 0, GATE.z); group.rotation.y = GATE.yaw; group.updateMatrixWorld(true);
  G.scene.add(group);

  const made = build(), { m, spots, hang } = made, L = bake(made);
  // the stack has been leaning for a long time
  const leanAt = (y) => (y > 8.6 ? 0.0085 * (y - 8.6) ** 2 : 0);
  for (let i = 0; i < m.n; i++) if (m.P[i * 3 + 2] < 1.2) m.P[i * 3] += leanAt(m.P[i * 3 + 1]);

  const geo = new THREE.BufferGeometry();
  const f32 = (a, k) => new THREE.BufferAttribute(a instanceof Float32Array ? a : new Float32Array(a), k);
  geo.setAttribute('position', f32(m.P, 3)); geo.setAttribute('normal', f32(m.N, 3)); geo.setAttribute('color', f32(m.C, 3));
  geo.setAttribute('aMat', f32(m.M, 4)); geo.setAttribute('aSway', f32(m.S, 4)); geo.setAttribute('aLit', f32(L, 4));
  geo.setIndex(m.n > 65535 ? new THREE.BufferAttribute(new Uint32Array(m.I), 1) : new THREE.BufferAttribute(new Uint16Array(m.I), 1));

  const show = (n) => geo.setDrawRange(0, made.first + made.each * n);

  const swing = hang.map(() => new THREE.Vector4(0, 0, 1, 0));
  const U = {
    uFade: { value: 1 }, uCandle: { value: new THREE.Color(0, 0, 0) }, uFogL: { value: new THREE.Color(0, 0, 0) }, uSwing: { value: swing },
    uTime: { value: 0 }, uOpen: { value: 0 }, uGlow: { value: 1 }, uSeal: { value: 0 }, uNoise: { value: null },
    uDeep: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uCore: { value: new THREE.Color() },
    uRip: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 99, 0)) }, uTouch: { value: new THREE.Vector4(0, 1, 0, 0) },
    uDrift: { value: 0 }, uBeyond: { value: 0 }, uFigure: { value: new THREE.Vector2(0, 0.7) },
  };

  const mat = snowy({ rough: 0.9, bump: 0.035, blotch: 0.34, crack: 0.4, foot: 0.8 });
  const base = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, rd) => {
    base.call(mat, s, rd);
    for (const k of ['uFade', 'uCandle', 'uFogL', 'uSwing']) s.uniforms[k] = U[k];
    s.vertexShader = s.vertexShader
      .replace('#include <common>', /* glsl */`#include <common>
        attribute vec4 aMat, aSway, aLit; varying vec4 vM, vLt; varying vec3 vLoc; uniform vec4 uSwing[${SLOTS}];
        vec3 swayBy(vec3 q, vec2 a) { float c = cos(a.x), s = sin(a.x); q.yz = vec2(c * q.y - s * q.z, s * q.y + c * q.z); c = cos(a.y); s = sin(a.y); q.xy = vec2(c * q.x - s * q.y, s * q.x + c * q.y); return q; }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        int slot = int(aSway.w + 0.5); vec4 sw = slot > 0 ? uSwing[slot - 1] : vec4(0.0);
        if (slot > 0) objectNormal = swayBy(objectNormal, sw.xy);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vM = aMat; vLt = aLit; vLoc = position;
        if (slot > 0) { vec3 q = (transformed - aSway.xyz) * sw.z; transformed = aSway.xyz + swayBy(q, sw.xy * (0.7 + 0.35 * smoothstep(0.0, 1.8, -q.y))); }`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec4 vM, vLt; varying vec3 vLoc; uniform vec3 uCandle, uFogL;${DITHER}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (uFade < 0.995 && ign(gl_FragCoord.xy) >= uFade) discard;')
      .replace('diffuseColor.rgb = mix(diffuseColor.rgb, uLnSnow', /* glsl */`
        float soot = vLoc.y < 8.7 && vM.z > 0.9 ? exp(-max(archD(vLoc.xy) - 0.05, 0.0) * 1.35) * (0.5 + 0.9 * lnT.r) * smoothstep(-0.5, 4.5, vLoc.y) : 0.0;
        soot = clamp(soot, 0.0, 1.0);
        float worn = vM.z > 0.9 ? 1.0 - smoothstep(0.74, 0.985, length(vLnN)) : 0.0;
        diffuseColor.rgb = mix(diffuseColor.rgb, uLnSnow * 0.55, worn * (0.25 + 0.75 * lnT.g) * 0.75);
        diffuseColor.rgb *= mix(1.0, 0.27, soot);
        lnSn *= vM.z * (1.0 - 0.75 * soot);
        diffuseColor.rgb = mix(diffuseColor.rgb, uLnSnow`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = vM.x;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = vM.y;')
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
        reflectedLight.directDiffuse *= mix(0.30, 1.0, vLt.y); reflectedLight.directSpecular *= vLt.y;
        reflectedLight.indirectDiffuse *= vLt.x; reflectedLight.indirectSpecular *= vLt.x;
        reflectedLight.indirectDiffuse += diffuseColor.rgb * (uCandle * vLt.z + uFogL * vLt.w) + uCandle * vM.w * diffuseColor.rgb * 3.0;`);
  };
  mat.customProgramCacheKey = () => 'ln-snowy-gate';
  const body = new THREE.Mesh(geo, mat);
  body.name = 'gate:hearth'; body.receiveShadow = true; body.castShadow = false; body.userData.staticShadow = true;
  group.add(body);

  // -------------------------------------------------------------- the fog: two curtains, a sheet that creeps out over
  // the snow, puffs that roll with it, and what is left of the smoke above the chimney
  const Q = { p: [], c: [], k: [], i: [], n: 0 };
  const quad = (kind, seed, pts, cs) => { pts.forEach((p, i) => { Q.p.push(...p); Q.c.push(...cs[i]); Q.k.push(kind, seed); }); Q.i.push(Q.n, Q.n + 1, Q.n + 2, Q.n, Q.n + 2, Q.n + 3); Q.n += 4; };
  const wall = (kind, w, z) => quad(kind, kind, [[-w, -0.1, z], [w, -0.1, z], [w, 7.3, z], [-w, 7.3, z]], [[0, 0], [1, 0], [1, 1], [0, 1]]);
  wall(1, 2.95, -0.8); wall(0, 2.8, 0.12);
  quad(2, 0, [[-5, 0.3, -0.1], [-5, 0.24, 5.4], [5, 0.24, 5.4], [5, 0.3, -0.1]], [[0, 0], [0, 1], [1, 1], [1, 0]]);
  const unit = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (let i = 0; i < 12; i++) quad(3, (i + 0.5) / 12, unit.map(() => [0, 0, 0]), unit);
  const top = [-0.62 + leanAt(19.6), 19.6, -0.15];
  quad(4, 0.3, unit.map(() => top), [[-1, 0], [1, 0], [1, 1], [-1, 1]]);
  const fogGeo = new THREE.BufferGeometry();
  fogGeo.setAttribute('position', f32(Q.p, 3)); fogGeo.setAttribute('aC', f32(Q.c, 2)); fogGeo.setAttribute('aK', f32(Q.k, 2)); fogGeo.setIndex(Q.i);
  fogGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 9, 1), 19);
  U.uNoise.value = noiseTexture();
  const fogMat = new THREE.ShaderMaterial({
    name: 'HearthFog', uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */`
      attribute vec2 aC, aK; varying vec3 vP; varying vec2 vC, vK; varying float vLife;
      uniform float uTime, uOpen, uDrift;
      void main() {
        vec3 p = position; vC = aC; vK = aK; vLife = 1.0;
        if (aK.x > 2.5 && aK.x < 3.5) {                                 // puffs roll out of the hearth, low over the snow
          float t = fract(uTime * 0.075 + aK.y * 7.31), side = fract(aK.y * 13.7) * 2.0 - 1.0;
          p = vec3(side * (1.6 + t * 2.4), 0.28 + 0.5 * t * (1.0 - t), 0.2 + t * 4.8);
          float size = 0.6 + t * 1.2; vLife = smoothstep(0.0, 0.15, t) * (1.0 - smoothstep(0.45, 1.0, t));
          vec4 mv = modelViewMatrix * vec4(p, 1.0); mv.xy += aC * vec2(size * 1.5, size * 0.62); vP = p;
          gl_Position = projectionMatrix * mv; return;
        }
        if (aK.x > 3.5) {                                               // smoke
          vec3 side = normalize(vec3(viewMatrix[0][0], 0.0, viewMatrix[2][0]) * mat3(modelMatrix));
          p += vec3(uDrift * aC.y * aC.y * 3.4, aC.y * 9.0, 0.0) + side * aC.x * (0.3 + aC.y * 1.7);
        }
        vP = p; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vP; varying vec2 vC, vK; varying float vLife;
      uniform float uTime, uOpen, uGlow, uSeal, uBeyond; uniform vec3 uDeep, uMid, uCore; uniform vec4 uRip[4], uTouch; uniform sampler2D uNoise;
      ${DITHER}
      #define TX(p) texture2D(uNoise, p)
      uniform vec2 uFigure;
      float limb(vec2 p, vec2 a, vec2 b, float r) { vec2 q = p - a, e = b - a; return length(q - e * clamp(dot(q, e) / dot(e, e), 0.0, 1.0)) - r; }
      float figure(vec2 p) {                                             // he, seen against his own fire
        vec2 s = vec2(abs(p.x), p.y);
        float d = max(s.x - mix(1.34, 0.74, clamp(p.y / 3.3, 0.0, 1.0)), p.y - 3.4);
        d = min(d, (length((p - vec2(0.0, 3.12)) / vec2(1.26, 0.74)) - 1.0) * 0.74);
        d = min(d, length((p - vec2(0.0, 4.12)) / vec2(0.9, 1.0)) - 0.46);
        d = min(d, min(limb(s, vec2(0.24, 4.42), vec2(0.82, 4.98), 0.095), limb(s, vec2(0.82, 4.98), vec2(1.05, 5.75), 0.06)));
        d = min(d, min(limb(s, vec2(0.62, 4.80), vec2(0.56, 5.42), 0.055), limb(s, vec2(0.92, 5.24), vec2(1.36, 5.50), 0.045)));
        d = min(d, limb(p, vec2(-1.62, 0.1), vec2(-1.52, 4.75), 0.075));
        vec2 h = p - vec2(-1.14, 4.78); d = min(d, max(abs(length(h) - 0.40) - 0.075, -h.y - 0.05));
        return d;
      }
      void main() {
        float t = uTime; vec3 col = vec3(0.0); float a = 0.0;
        if (vK.x < 1.5) {
          bool back = vK.x > 0.5; vec2 p = vP.xy; if (back) { p.x = -p.x * 0.9 + 3.7; t *= 0.8; }
          float hot = 0.0;
          for (int i = 0; i < 4; i++) {                                  // rings where something touched it
            vec4 q = uRip[i]; if (q.w < 0.01) continue;
            vec2 d = vP.xy - q.xy; float l = length(d) + 0.001, w = (l - q.z * 3.4) / (0.22 + q.z * 0.35), k = exp(-w * w) * q.w * exp(-q.z * 1.5);
            p -= d / l * k * 0.75; hot += k;
          }
          vec2 td = vP.xy - uTouch.xy; float touch = exp(-dot(td, td) * 1.1) * uTouch.z; p -= td * touch * 0.5;
          // the draught: everything is pulled up the chimney, like a fire filmed too slowly
          vec2 w = vec2(TX(p * 0.045 + vec2(0.011, -0.019) * t).r, TX(p * 0.05 + vec2(-0.013, -0.024) * t + 0.37).g) - 0.5;
          vec2 q = p + w * vec2(2.3, 2.9);
          float n1 = TX(q * vec2(0.088, 0.036) + vec2(0.0, -0.040) * t).b;
          float n2 = TX(q * vec2(0.150, 0.066) + vec2(0.007, -0.074) * t + 0.21).r;
          float n3 = TX(q * vec2(0.330, 0.140) + vec2(-0.01, -0.130) * t).g;
          float n = n1 * 0.5 + n2 * 0.36 + n3 * 0.22, y = vP.y / 7.0, d = -archD(vP.xy);
          float tongue = smoothstep(0.42, 0.98, n + (1.0 - y) * 0.34 - 0.09); tongue *= 0.35 + 0.65 * tongue;
          float vein = smoothstep(0.60, 0.92, n1 * 0.64 + n3 * 0.40) * (1.2 - y * 0.75);
          col = mix(uDeep, uMid, tongue) + uCore * vein * vein * 1.05;
          col += uMid * exp(-max(d, 0.0) * 3.4) * (0.10 + 0.6 * n2) + uCore * (hot * 0.9 + touch * 0.55 + uSeal * (0.12 + 0.30 * tongue + 0.90 * vein));
          col += uMid * exp(-vP.y * 1.3) * 0.42;
          a = mix(0.80, 0.985, tongue);
          float cut = uOpen * 1.85, parted = smoothstep(cut - 0.5, cut, abs(vP.x) / ${A.toFixed(2)} + (n - 0.5) * 0.8 + 0.52);
          a *= parted; col *= parted * uGlow;
          col += uCore * uOpen * smoothstep(0.02, 0.4, parted) * (1.0 - parted) * 0.32;   // the torn edge glows
          if (!back) { float sun = exp(-length(vec2(vP.x * 0.5, (vP.y - 1.7) * 0.42)) * 1.7); col += (uMid * (0.14 + 0.32 * n2) + uCore * sun * sun * 0.30) * uBeyond * (1.0 - parted); a = max(a, uBeyond * (0.28 + 0.36 * sun) * (1.0 - parted)); }
          if (uFigure.x > 0.01) {                                        // the fire bends round something large that is walking towards you
            float f = figure((vP.xy + w * 0.30) / uFigure.y) * uFigure.y, in_ = smoothstep(0.12, -0.10, f) * uFigure.x;
            col = col * (1.0 - 0.95 * in_) + uCore * exp(-abs(f) * 5.0) * uFigure.x * (0.10 + 0.5 * n3); a = mix(a, 1.0, in_);
          }
          if (back) { col *= 0.65; a *= 0.92; }
          col *= mix(0.92, 1.0, a);
        } else if (vK.x < 2.5) {
          float r = length(vec2(vP.x * 0.62, max(vP.z, 0.0) * 0.92)), n = TX(vP.xz * 0.075 + vec2(0.006, -0.030) * t).r * 0.6 + TX(vP.xz * 0.17 + vec2(-0.01, -0.052) * t).g * 0.5;
          float f = smoothstep(4.2, 0.2, r) * smoothstep(5.0, 3.4, abs(vP.x)) * (1.0 - 0.8 * uOpen);
          a = f * smoothstep(0.26, 0.80, n) * 0.72; col = mix(uDeep, uMid, 0.55) * a * 1.15 * uGlow + uMid * f * f * (0.20 * uGlow + 0.55 * uBeyond);
        } else if (vK.x < 3.5) {
          float l = length(vC), n = TX(vC * 0.13 + vK.y * 3.1 + vec2(0.0, -0.02) * t).r * 0.7 + TX(vC * 0.3 + vK.y * 5.7).g * 0.45;
          a = smoothstep(1.0, 0.15, l + (n - 0.5) * 0.7) * vLife * 0.42 * (1.0 - 0.8 * uOpen); col = mix(uDeep, uMid, 0.55) * a * uGlow;
        } else {
          float n = TX(vec2(vC.x * 0.12, vC.y * 0.42) + vec2(0.0, -0.030) * t).r * 0.65 + TX(vec2(vC.x * 0.3, vC.y * 0.9) + vec2(0.01, -0.055) * t).g * 0.5;
          a = smoothstep(1.0, 0.1, abs(vC.x) + (0.55 - n) * 0.9) * smoothstep(0.0, 0.06, vC.y) * pow(max(1.0 - vC.y, 0.), 1.4) * 0.42;
          col = mix(vec3(0.045, 0.062, 0.105), uMid * 0.55, 0.22 * (1.0 - vC.y)) * a;
        }
        if (vK.x < 1.5 || vK.x > 3.5) { col *= uFade; a *= uFade; }
        if (a + col.b + col.r < 0.003) discard;
        gl_FragColor = vec4(col, a);
      }`,
  });
  const fog = new THREE.Mesh(fogGeo, fogMat); fog.name = 'gate:fog'; fog.renderOrder = 4;
  group.add(fog);

  // -------------------------------------------------------------- candles come from the shared candle system
  const toWorld = (x, y, z, out = new THREE.Vector3()) => out.set(x, y, z).applyMatrix4(group.matrixWorld);
  const wicks = spots.map(([x, y, z, size]) => { const w = toWorld(x + (z < 1.2 ? leanAt(y) : 0), y, z); return flames.add(w.x, w.y, w.z, { size, shelter: 0.45 }); });

  // -------------------------------------------------------------- moods
  const C = (r, g, b) => new THREE.Color(r, g, b);
  const MOODS = {
    cold: { deep: C(0.016, 0.030, 0.078), mid: C(0.22, 0.34, 0.62), core: C(0.95, 1.28, 1.90), light: C(0.34, 0.54, 1.02) },
    burning: { deep: C(0.050, 0.010, 0.004), mid: C(0.98, 0.20, 0.034), core: C(4.8, 1.75, 0.46), light: C(2.10, 0.64, 0.15) },
    dawn: { deep: C(0.16, 0.08, 0.04), mid: C(1.05, 0.58, 0.25), core: C(2.6, 1.65, 0.80), light: C(1.90, 1.10, 0.50) },
    ash: { deep: C(0.020, 0.028, 0.055), mid: C(0.13, 0.17, 0.28), core: C(0.40, 0.46, 0.66), light: C(0.16, 0.22, 0.38) },
  };
  const now = { deep: MOODS.cold.deep.clone(), mid: MOODS.cold.mid.clone(), core: MOODS.cold.core.clone(), light: MOODS.cold.light.clone() };
  let mood = 'cold', open = 0, openTo = 0, openRate = 2, glow = 1, glowTo = 1, seal = 0, time = 0, ripAt = 0, count = 3, shown = 3, lastSide = 0, touchT = 0, was = 0;
  const pend = hang.map((h, i) => ({ ax: 0, az: 0, vx: 0, vz: 0, k: 9.8 / (1.15 * h.s), s: i < 3 ? 1 : 0, ph: i * 1.7 }));
  const tmp = new THREE.Vector3(), inv = group.matrixWorld.clone().invert(), windV = { x: 0, y: 0, z: 0 };

  function ripple(pos, strength = 1) {
    if (!pos) return;
    tmp.copy(pos).applyMatrix4(inv);
    const u = U.uRip.value[ripAt = (ripAt + 1) & 3];
    u.set(clamp(tmp.x, -A, A), clamp(tmp.y || 1, 0.2, 6.5), 0, strength);
  }
  function shove(x, z, power) {                                         // a blow somewhere in the arena reaches the stockings
    const d = Math.hypot(x - GATE.x, z - GATE.z), k = power * clamp(1.25 - d / 34);
    if (k < 0.02) return;
    pend.forEach((p, i) => { p.vx -= k * (1.4 + 0.8 * Math.sin(i * 2.4)); p.vz += k * 0.9 * Math.sin(i * 5.1 + x); });
    if (k > 0.45 && G.state === 'fight') for (const x0 of [-3.4, 0.6, 3.2]) G.fx?.burst?.('snow', toWorld(x0 + Math.random(), MANTEL_Y + 0.5, MANTEL_Z, new THREE.Vector3()), { n: 5, speed: 0.6, size: 0.25, life: 1.4 });
  }
  // -------------------------------------------------------------- "Tried to leave by my chimney."
  const AWAY = [0, 0, -1];                                              // out of the hearth, into the ring
  let lean = 0, again = 0, breath = 0, tried = 0, omen = 0, omenFor = 1, figure = 0, home = 0, visited = false, strokes = 0;
  G.bus.on('boss:move', (e) => { if (G.boss?.phase === 2) strokes++; if (e?.id === 'hearth_door') visited = true; });      // called or by chance: that was the visit
  function refuse(pos) {
    again = 12; breath = 0.42; lean = 0; tried++; seal = 1; G.player?.anim?.flinch?.(AWAY, 1);
    const at = new THREE.Vector3(pos.x, 1.2, pos.z);
    ripple(at, 1.6); shove(GATE.x, GATE.z, 0.6);
    G.cam?.shake?.(0.24, 0.45); G.input?.rumble?.('boom'); G.audio?.play?.('gateSeal', { pos: at });
    G.fx?.burst?.('snow', at, { dir: new THREE.Vector3(0, 0.25, -1), n: 26, speed: 6, size: 0.5, life: 0.8 });
    G.bus.emit('gate:refuse', { pos: at, count: tried });
    const H = G.list?.HABITS;
    if (H && !H.leaving) H.leaving = { text: 'Tried to leave by my chimney.', good: false, tags: ['gapclose'] };
    G.list?.note?.('leaving');
    let l = null; try { l = line?.('leaving', { n: tried, phase: G.boss?.phase, attempt: G.attempt }); } catch { /* his own words are missing: use mine */ }
    if (G.boss?.phase === 2) G.after?.(0.3, () => { if (G.state === 'fight' && !G.boss.move && !G.boss.staggered && !G.boss.taken && !G.boss.asleep) G.boss.start?.('hearth_door'); });   // it is his door: he comes through it
    G.bus.emit('boss:say', l?.text ? { ...l, key: 'leaving' } : { text: 'That is my door, child. Not yours.', voice: 'saint', dur: 2.8, key: 'leaving' });
  }

  const api = {
    object: group, noFade: false, stockings: () => count,
    set(o = {}) { if (o.open !== undefined) { openTo = open = clamp(o.open); } if (o.glow !== undefined) glowTo = o.glow; },
    ripple,
    seal() {
      openTo = 0; openRate = 4.5; seal = 1;
      ripple(toWorld(0, 2.2, 0, new THREE.Vector3()), 1.2); shove(GATE.x, GATE.z, 0.7);
      G.cam?.shake?.(0.22, 0.5); G.audio?.play?.('gateSeal', { pos: toWorld(0, 2, 0, new THREE.Vector3()) });
    },
    openUp(sec = 3) { mood = 'dawn'; openTo = 1; openRate = 3 / Math.max(0.2, sec); },
    omen(sec = 1.1) { omen = omenFor = Math.max(0.2, sec); pend.forEach((p) => { p.vx += 1.2; }); },
    burst() {
      omen = 0; seal = 1.45;
      const p = G.player?.pos;                                          // whoever stands in the opening is blown back into the ring
      if (p && G.state === 'fight' && Math.hypot(p.x - GATE.x, p.z - GATE.z + 1.1) < 2.9) { breath = 0.30; G.player.anim?.flinch?.(AWAY, 1); }
      const at = toWorld(0, 2.2, 0.6, new THREE.Vector3());
      ripple(toWorld(0, 2.6, 0, new THREE.Vector3()), 1.8); shove(GATE.x, GATE.z, 1.4);
      G.lights?.flash?.(at, mood === 'burning' ? 0xff6a1e : 0x9fc4ff, 260, 0.8, 24);
      G.fx?.burst?.('embers', at, { dir: new THREE.Vector3(0, 0.35, -1), n: 60, speed: 9, size: 1.1 });
      G.fx?.burst?.('soot', at, { dir: new THREE.Vector3(0, 0.2, -1), n: 26, speed: 6, size: 1.5 });
    },
    /** The hearth's mood: 'cold' | 'burning' | 'dawn' | 'ash' */
    mood(name) { if (MOODS[name]) mood = name; },

    fixed(dt) {
      const p = G.player, b = G.boss, w = p?.wish;
      if (G.state !== 'fight' || !p?.pos) { lean = breath = 0; return; }
      if (breath > 0) {                                                 // the fog breathes out: his legs run backwards under him, the rest is wind
        const k = breath / 0.42, run = Math.min(9, 9 * k);
        if (p.vel) { p.vel.x *= 0.8; p.vel.z = Math.min(p.vel.z, -run); }
        p.pos.z -= (17 * k - (p.state === 'idle' ? run : 0)) * Math.min(breath, dt); breath -= dt;
      }
      again -= dt;
      // the burning hearth is his way in: whoever settles down beside it gets a visit, once a night (boss/moves/hearth.js)
      if (b?.phase === 2 && !visited && !b.only && strokes > 2 && !b.asleep) {      // his own first words with the coal in him come first
        const m = Math.hypot(p.pos.x - GATE.x, p.pos.z - GATE.z + 1.1), here = m > 2.4 && m < 9.8;
        home = here ? home + dt : Math.max(0, home - dt * 0.2);
        if (home > 5 && here && Math.hypot(b.pos.x - GATE.x, b.pos.z - GATE.z) > 3.5 && !b.move && !b.staggered && !b.hidden && !b.taken && b.start?.('hearth_door')) visited = true;
      }
      tmp.copy(p.pos).applyMatrix4(inv);
      const at = Math.abs(tmp.x) < A + 0.2 && tmp.z > 0 && tmp.z < 2.05, out = w && w.mag > 0.4 && w.z > 0.35;
      lean = at && out ? lean + dt : Math.max(0, lean - dt * 2);
      // never while he is close: it must not push anybody into a blow
      if (lean > 0.8 && again <= 0 && (!b?.pos || Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) > 6.5)) refuse(p.pos);
    },
    update(dt) {
      const rdt = Math.min(0.05, G.rdt || 0.016), d = G.state === 'title' ? rdt : dt;   // the title has no game time
      time += d; U.uTime.value = time;
      const k = 1 - Math.exp(-d * 1.8);
      for (const c of ['deep', 'mid', 'core', 'light']) now[c].lerp(MOODS[mood][c], k);
      open += clamp(openTo - open, -d * openRate, d * openRate); glow += (glowTo - glow) * k; seal *= Math.exp(-d * 2.6);
      const breath = 1 + 0.10 * Math.sin(time * 1.3) + 0.07 * Math.sin(time * 3.7 + 1) + (mood === 'burning' ? 0.13 * Math.sin(time * 9.1) * Math.sin(time * 5.3) : 0);
      U.uDeep.value.copy(now.deep); U.uMid.value.copy(now.mid); U.uCore.value.copy(now.core);
      U.uBeyond.value += ((mood === 'dawn' ? open : 0) - U.uBeyond.value) * k; U.uOpen.value = open; U.uGlow.value = glow * breath; U.uSeal.value = seal;
      U.uFogL.value.copy(now.light).multiplyScalar(glow * breath * (1 - 0.55 * open) + seal * 1.4);
      if (omen > 0) { omen -= d; const q = 1 - Math.max(0, omen) / omenFor; figure = Math.min(1, q * 1.7); U.uFigure.value.set(figure, 0.62 + 0.36 * q * q); U.uGlow.value *= 0.62 + 0.18 * Math.sin(q * 34) * q; if (omen <= 0) seal = Math.max(seal, 0.6); }
      else if (figure > 0) { figure = Math.max(0, figure - d * 5); U.uFigure.value.x = figure; }
      let lv = 0, hue = 0; for (const i of wicks) { lv += flames.level(i); hue += flames.hue(i); }
      lv /= wicks.length || 1; hue /= wicks.length || 1;
      U.uCandle.value.setRGB(1.75, 0.80 - 0.42 * hue, 0.30 - 0.22 * hue).multiplyScalar(lv);

      for (const q of U.uRip.value) if (q.z < 5) q.z += d;
      // whoever stands close enough to feel it, the fog feels too
      const pl = G.player, T = U.uTouch.value; let near = 0;
      if (pl?.pos && G.state !== 'title') {
        tmp.copy(pl.pos).applyMatrix4(inv);
        near = Math.abs(tmp.x) < A + 0.4 ? smooth(2.6, 1.3, Math.abs(tmp.z)) : 0;
        if (near > 0) { T.x += (tmp.x - T.x) * (T.z < 0.05 ? 1 : 1 - Math.exp(-d * 9)); T.y = 1.15; }
        const side = Math.sign(tmp.z);
        if (side && lastSide && side !== lastSide && near > 0) { ripple(toWorld(tmp.x, 1.2, 0, new THREE.Vector3()), 1.5); G.audio?.play?.('gatePass', { pos: pl.pos }); }
        if (near > 0.55 && was <= 0.55 && touchT <= 0) { ripple(toWorld(tmp.x, 1.2, 0, new THREE.Vector3()), 0.8); touchT = 0.9; G.audio?.play?.('gateTouch', { pos: pl.pos }); }
        lastSide = side; was = near;
      }
      touchT -= d; T.z += (near - T.z) * (1 - Math.exp(-d * 6));

      // stockings: ten pendulums in the shared wind
      const w = wind.at ? wind.at(GATE.x, 7, GATE.z - 2, windV) : windV;
      U.uDrift.value += (clamp(-w.x * 0.28, -2.2, 2.2) - U.uDrift.value) * (1 - Math.exp(-d * 1.2));
      const h = Math.min(d, 1 / 30);
      pend.forEach((p, i) => {
        const gust = 0.75 + 0.5 * Math.sin(time * (0.9 + i * 0.07) + p.ph);
        p.vx += (-p.k * Math.sin(p.ax) - p.vx * 0.9 + clamp(w.z, -9, 9) * 0.16 * gust) * h; p.vz += (-p.k * Math.sin(p.az) - p.vz * 0.8 - w.x * 0.16 * gust) * h;
        p.ax += p.vx * h; p.az = clamp(p.az + p.vz * h, -0.9, 0.9);
        if (p.ax > 0.03) { p.ax = 0.03; p.vx *= -0.35; } else if (p.ax < -1.1) { p.ax = -1.1; p.vx *= -0.3; }   // the beam is behind them
        const on = i < shown ? 1 : 0; p.s += (on - p.s) * (1 - Math.exp(-d * 7));
        swing[i].set(p.ax, p.az, p.s < 0.004 ? 0 : p.s, 0);
      });
    },
    late() {
      // never stand between the camera and the fight
      const c = tmp.copy(G.camera.position).applyMatrix4(inv), box = Math.abs(c.x) < 9 && c.y < 20;
      const on = !api.noFade && (G.state === 'fight' || G.state === 'transition' || G.state === 'dead');
      const f = box && on ? smooth(2.4, 4.4, c.z) : 1;
      U.uFade.value += (f - U.uFade.value) * (1 - Math.exp(-Math.min(0.05, G.rdt || 0.016) * 10));
      if (U.uFade.value > 0.996) U.uFade.value = 1;
      body.visible = U.uFade.value > 0.01;
    },
    state(s, prev) {
      if (s === 'intro') { mood = 'cold'; open = openTo = 0.55; }
      if (s === 'fight') { if (prev === 'intro' && openTo > 0) api.seal(); else if (prev !== 'transition') { open = openTo = 0; } }
      if (s === 'title') { mood = 'cold'; open = openTo = 0; }
      if (s === 'dead') { mood = 'ash'; }
      if (s === 'won') G.after?.(20, () => { if (G.state === 'won' && openTo < 1) api.openUp(5); });   // normally kill:dawn does it
    },
    reset() {
      lean = again = breath = home = 0; tried = strokes = 0; visited = false; omen = figure = 0; U.uFigure.value.x = 0;
      mood = 'cold'; for (const c of ['deep', 'mid', 'core', 'light']) now[c].copy(MOODS.cold[c]);
      open = openTo = 0; glow = glowTo = 1; seal = 0; lastSide = 0; was = 0; U.uBeyond.value = 0;
      for (const q of U.uRip.value) q.set(0, 0, 99, 0);
      const n = Math.min(SLOTS, 2 + (G.attempt || 1));
      if (n > count) { shown = count; const p = pend[n - 1]; p.s = 0; p.vz = 2.2; p.vx = -1.6; G.after?.(1.1, () => { shown = n; p.vz += 2.4; }); } else shown = n;   // yours is hung while you watch
      count = n; show(n);
    },
  };
  G.bus.on('impact', (e) => { if (e?.pos) shove(e.pos.x, e.pos.z, clamp((e.power ?? 0.5) * 1.1, 0, 1.6)); });
  const ignite = () => { if (mood === 'burning') return; mood = 'burning'; for (const c of ['deep', 'mid', 'core', 'light']) now[c].lerp(MOODS.burning[c], 0.6); api.burst(); G.audio?.play?.('fireSlam', { pos: toWorld(0, 2, 0, new THREE.Vector3()), gain: 0.8 }); };
  G.bus.on('p2:dark', () => { mood = 'ash'; });                          // he takes every light there is ...
  G.bus.on('p2:roar', ignite);                                           // ... and gives it back as fire
  G.bus.on('p2:end', ignite);
  G.bus.on('boss:phase', (e) => { if (e.n > 1) G.after?.(3, () => { if (G.boss?.phase === 2 && G.state === 'fight') ignite(); }); });   // if there was no scene
  G.bus.on('kill:start', () => { mood = 'ash'; });
  G.bus.on('kill:dawn', () => api.openUp(6));
  return api;
}
