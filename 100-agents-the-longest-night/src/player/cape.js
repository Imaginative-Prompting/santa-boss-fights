// @module key=cape order=32
// The knight's cape. It is the thing the player looks at for the whole fight, so it answers to everything:
// wind and gusts, sprinting, the roll (it comes up white with snow), the air of a crozier that just missed,
// shockwaves, hits (it tears, seam by seam, and stays torn), fire (it burns along the edges).
// Four sewn gores, position-based cloth, smoothed to a dense mesh with B-splines. One draw call.
// owner: cape
import * as THREE from 'three';
import { PATTERN, widthAt, capeTextures, capeMaterial } from './capeTexture.js';
import { wind } from '../world/wind.js';
import { quality } from '../quality.js';

const PANELS = PATTERN.panels, PC = 5, COLS = PANELS * PC, ROWS = 18, N = COLS * ROWS, LEN = PATTERN.len;
const SUB_C = 3, SUB_R = 3;                       // render cells per cloth cell
const at = (r, c) => r * COLS + c;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const ease = (h, r) => 1 - Math.exp(-h * r);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const colA = new Float32Array(COLS);              // -1 = wearer's left .. +1 = right
for (let p = 0; p < PANELS; p++) for (let j = 0; j < PC; j++) colA[p * PC + j] = -1 + 2 * (p + j / (PC - 1)) / PANELS;

/* ------------------------------------ body the cloth lies on ------------------------------------ */
// [boneA, x,y,z, boneB, x,y,z, radius]  offsets in metres from the joints (rest axes = world axes)
const CAPS = [
  ['hips', .070, .00, 0, 'chest', .085, .10, 0, .120], ['hips', -.070, .00, 0, 'chest', -.085, .10, 0, .120],
  ['chest', .11, .15, -.01, 'chest', -.11, .15, -.01, .085],
  ['thighL', 0, .02, 0, 'shinL', 0, 0, 0, .118], ['thighR', 0, .02, 0, 'shinR', 0, 0, 0, .118],
  ['shinL', 0, 0, 0, 'footL', 0, 0, 0, .075], ['shinR', 0, 0, 0, 'footR', 0, 0, 0, .075],
  ['upperArmL', 0, 0, 0, 'foreArmL', 0, 0, 0, .070], ['upperArmR', 0, 0, 0, 'foreArmR', 0, 0, 0, .070],
  ['foreArmL', 0, 0, 0, 'handL', 0, 0, 0, .058], ['foreArmR', 0, 0, 0, 'handR', 0, 0, 0, .058],
  ['hips', .058, .03, -.030, 'hips', .062, -.38, -.040, .150], ['hips', -.058, .03, -.030, 'hips', -.062, -.38, -.040, .150],      // coat skirt, belt pouch
];
// The empty scabbard (hips space): the cape is lifted by it and drapes over it.
const SH = (() => { const a = [.198, .035, .052], b = [.266, -.470, -.358], d = b.map((x, i) => x - a[i]), l = Math.hypot(...d), u = d.map((x) => x / l), n = [0, -u[2], u[1]], m = Math.hypot(...n); return { a, u, l, n: n.map((x) => x / m) }; })();
const NC = CAPS.length;
// which rows / how far out from the spine each of them can matter
const R0 = [1, 1, 1, 5, 5, 8, 8, 1, 1, 3, 3, 5, 5], R1 = [11, 11, 6, 17, 17, 17, 17, 12, 12, 15, 15, 17, 17], A0 = [0, 0, 0, 0, 0, 0, 0, .3, .3, .3, .3, 0, 0];
const CHEST_REST = [0, 1.26, -.015], AIR = new Float32Array(9);

export class CapeSim {
  constructor() {
    this.P = new Float32Array(N * 3); this.Q = new Float32Array(N * 3); this.V = new Float32Array(N * 3); this.Nn = new Float32Array(N * 3);
    this.W = new Float32Array(N * 3);             // air velocity at each particle
    this.pin0 = new Float32Array(COLS * 3); this.pin1 = new Float32Array(COLS * 3); this.pinL = new Float32Array(COLS * 3);
    this.c0 = new Float32Array(NC * 6); this.c1 = new Float32Array(NC * 6); this.cc = new Float32Array(NC * 6); this.cr = new Float32Array(NC);
    this.weld = [0, 0, 0];                        // rows below this are open, per seam
    this.touched = new Uint8Array(N); this.hip = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, .95, 0, 1]);
    this.warm = false; this.time = 0;
    // flat pattern -> rest lengths
    const fx = new Float32Array(N), fy = new Float32Array(N);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const v = r / (ROWS - 1); fx[at(r, c)] = colA[c] * .5 * widthAt(v); fy[at(r, c)] = v * LEN; }
    const I = [], J = [], L = [], S = [], add = (a, b, k) => { I.push(a); J.push(b); L.push(Math.hypot(fx[a] - fx[b], fy[a] - fy[b])); S.push(k); };
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const j = c % PC;
      if (r + 1 < ROWS) add(at(r, c), at(r + 1, c), 1);
      if (j + 1 < PC) add(at(r, c), at(r, c + 1), .95);
      if (r + 1 < ROWS && j + 1 < PC) { add(at(r, c), at(r + 1, c + 1), .30); add(at(r, c + 1), at(r + 1, c), .30); }
      if (r + 2 < ROWS) add(at(r, c), at(r + 2, c), .22);
      if (r + 4 < ROWS && r % 2 === 0) add(at(r, c), at(r + 4, c), .07);
      if (j + 2 < PC) add(at(r, c), at(r, c + 2), .16);
    }
    this.nSolid = I.length;
    // bending across the seams, only while the seam holds
    this.seamL = new Float32Array(ROWS); for (let r = 0; r < ROWS; r++) this.seamL[r] = Math.abs(fx[at(r, PC - 2)] - fx[at(r, PC + 1)]);
    this.I = new Uint16Array(I); this.J = new Uint16Array(J); this.L = new Float32Array(L); this.S = new Float32Array(S); this.nCon = I.length;
    const hang = [], free = []; for (let q = 0; q < this.nSolid; q++) { if (I[q] < COLS && J[q] < COLS) continue; (I[q] < COLS ? hang : free).push(q); }
    const pack = (l) => ({ n: l.length, a: Uint16Array.from(l, (q) => I[q] * 3), b: Uint16Array.from(l, (q) => J[q] * 3), l: Float32Array.from(l, (q) => L[q] * L[q]), s: Float32Array.from(l, (q) => S[q]) });      // l = rest length squared
    this.hang = pack(hang); this.free = pack(free.filter((q) => S[q] > .9));                       // what holds it together: every pass
    this.soft = pack(free.filter((q) => S[q] <= .9)); for (let q = 0; q < this.soft.n; q++) this.soft.s[q] = Math.min(.6, this.soft.s[q] * 2.2);   // how it folds: every other pass
    this.tether = new Float32Array(N);
    for (let r = 1; r < ROWS; r++) for (let c = 0; c < COLS; c++) this.tether[at(r, c)] = Math.hypot(fx[at(r, c)] - fx[c], fy[at(r, c)]) * 1.015;
    // shoulder line in chest space, gathered into soft pleats
    for (let c = 0; c < COLS; c++) {
      const a = colA[c], th = a * 1.40, g = Math.cos(a * Math.PI * 5) * .010;
      this.pinL[c * 3] = -Math.sin(th) * (.200 + g) - CHEST_REST[0];
      this.pinL[c * 3 + 1] = 1.475 - .035 * a * a - CHEST_REST[1];
      this.pinL[c * 3 + 2] = -.030 - Math.cos(th) * (.112 + g) - CHEST_REST[2];
    }
    this.mend();
  }
  mend() { for (let k = 0; k < 3; k++) this.weld[k] = Math.round(PATTERN.slit[k] * (ROWS - 1)); }
  rip(k, rows) { this.weld[k] = Math.max(4, this.weld[k] - rows); }

  /** chest: matrix elements (16) of the chest bone, caps: filled c1 */
  setPins(e) {
    const p = this.pin1, l = this.pinL;
    for (let c = 0; c < COLS; c++) {
      const x = l[c * 3], y = l[c * 3 + 1], z = l[c * 3 + 2];
      p[c * 3] = e[0] * x + e[4] * y + e[8] * z + e[12]; p[c * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; p[c * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
  }
  /** hang it straight down behind the wearer (fx,fz = where the wearer faces) */
  drape(fx, fz) {
    const P = this.P, p = this.pin1; let mx = 0, mz = 0;
    for (let c = 0; c < COLS; c++) { mx += p[c * 3] / COLS; mz += p[c * 3 + 2] / COLS; }
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const v = r / (ROWS - 1), i = at(r, c) * 3, a = colA[c], grow = 1 + v * .55, fold = Math.cos(a * 9.4) * .045 * v;
      P[i] = mx + (p[c * 3] - mx) * grow - fx * (.10 * v + fold); P[i + 1] = p[c * 3 + 1] - LEN * v * .975; P[i + 2] = mz + (p[c * 3 + 2] - mz) * grow - fz * (.10 * v + fold);
    }
    this.V.fill(0); this.Q.set(P); this.pin0.set(p); this.c0.set(this.c1); this.warm = true;
  }
  /** move everything rigidly, for teleports and to take the edge off very fast moves */
  shift(x, y, z) { const P = this.P; for (let i = 0; i < N * 3; i += 3) { P[i] += x; P[i + 1] += y; P[i + 2] += z; } }
  /** he was put somewhere else, or turned round, in a single frame (a cut in a scene): the cloth comes along just as it hangs */
  carry(cos, sin) {
    const { P, pin0, pin1 } = this, m = (COLS >> 1) * 3, ox = pin0[m], oy = pin0[m + 1], oz = pin0[m + 2], nx = pin1[m], ny = pin1[m + 1], nz = pin1[m + 2];
    for (let i = 0; i < N * 3; i += 3) { const x = P[i] - ox, z = P[i + 2] - oz; P[i] = nx + x * cos + z * sin; P[i + 1] += ny - oy; P[i + 2] = nz - x * sin + z * cos; }
    this.V.fill(0); pin0.set(pin1); this.c0.set(this.c1);
  }

  normals() {
    const P = this.P, O = this.Nn;
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const j = c % PC, a = at(r, j > 0 ? c - 1 : c) * 3, b = at(r, j < PC - 1 ? c + 1 : c) * 3, t = at(r > 0 ? r - 1 : 0, c) * 3, d = at(r < ROWS - 1 ? r + 1 : r, c) * 3, i = at(r, c) * 3;
      const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[t], vy = P[d + 1] - P[t + 1], vz = P[d + 2] - P[t + 2];
      const x = vy * uz - vz * uy, y = vz * ux - vx * uz, z = vx * uy - vy * ux, q = 1 / (Math.sqrt(x * x + y * y + z * z) + 1e-9);
      O[i] = x * q; O[i + 1] = y * q; O[i + 2] = z * q;
    }
  }

  /** push the cloth out of the body; touched[i] remembers who was touched, for friction */
  collide() {
    const { P, cc, cr, touched } = this;
    for (let q = 0; q < NC; q++) {
      const o = q * 6, R = cr[q], RR = R * R, ax = cc[o], ay = cc[o + 1], az = cc[o + 2], bx = cc[o + 3] - ax, by = cc[o + 4] - ay, bz = cc[o + 5] - az, bb = bx * bx + by * by + bz * bz, ib = bb > 1e-9 ? 1 / bb : 0;
      const mx = ax + bx * .5, my = ay + by * .5, mz = az + bz * .5, far = Math.sqrt(bb) * .5 + R, f2 = far * far, a0 = A0[q];
      for (let i = R0[q] * COLS, e = Math.min(R1[q] + 1, ROWS) * COLS; i < e; i++) {
        const k = i * 3, x = P[k], y = P[k + 1], z = P[k + 2], qx = x - mx, qy = y - my, qz = z - mz; if (qx * qx + qy * qy + qz * qz > f2) continue;
        if (a0 > 0 && Math.abs(colA[i % COLS]) < a0) continue;
        const dx = x - ax, dy = y - ay, dz = z - az, t = clamp((dx * bx + dy * by + dz * bz) * ib, 0, 1), ex = dx - bx * t, ey = dy - by * t, ez = dz - bz * t, e2 = ex * ex + ey * ey + ez * ez;
        if (e2 < RR) { const l = Math.sqrt(e2) + 1e-6, g = R / l; P[k] = ax + bx * t + ex * g; P[k + 1] = ay + by * t + ey * g; P[k + 2] = az + bz * t + ez * g; touched[i] = 1; }
      }
    }
    const H = this.hip, a = SH.a, u = SH.u, n = SH.n;       // over the scabbard: everything under its line is lifted onto it
    for (let r = 6; r < ROWS; r++) for (let c = 0; c < COLS / 2; c++) {
      const i = at(r, c), k = i * 3, wx = P[k] - H[12], wy = P[k + 1] - H[13], wz = P[k + 2] - H[14];
      const x = H[0] * wx + H[1] * wy + H[2] * wz - a[0], y = H[4] * wx + H[5] * wy + H[6] * wz - a[1], z = H[8] * wx + H[9] * wy + H[10] * wz - a[2];
      const t = x * u[0] + y * u[1] + z * u[2]; if (t < 0 || t > SH.l) continue;
      const side = Math.abs(x - u[0] * t); if (side > .12) continue;
      const h = y * n[1] + z * n[2]; if (h > .042 || h < -.30) continue;
      const g = (.042 - h) * (1 - smooth(.05, .12, side)), ly = n[1] * g, lz = n[2] * g;
      P[k] += H[4] * ly + H[8] * lz; P[k + 1] += H[5] * ly + H[9] * lz; P[k + 2] += H[6] * ly + H[10] * lz; touched[i] = 1;
    }
  }

  /**
   * dt seconds; b = {fx, fz (facing), cx,cy,cz (chest), ax,ay,az (chest forward axis), up (chest up · world up), floor}
   */
  step(dt, b) {
    const { P, Q, V, W, Nn, hang, free, soft, pin0, pin1, c0, c1, cc, tether, touched } = this;
    const n = clamp(Math.round(dt * (b.hz || 120)), 1, 6), h = dt / n, ih = 1 / h, first = COLS;
    this.time += dt;
    const damp = Math.exp(-h * 1.4), floor = b.floor;
    const calm = 1 - Math.exp(-h * (.5 + 11 * (b.calm || 0))), bvx = b.vx || 0, bvz = b.vz || 0;       // how much it moves WITH the wearer (rolls)
    const upright = smooth(.15, .75, b.up);
    const rest = upright * (1 - smooth(2.2, 4.6, Math.sqrt(bvx * bvx + bvz * bvz)));     // he stands: wool that lies bunched on his shoulders must drop at once
    const its = h > .012 ? 5 : 2;                  // one long step (low quality) needs more passes than two short ones
    this.normals();
    for (let s = 1; s <= n; s++) {
      const f = s / n;
      // 1. forces
      for (let i = first; i < N; i++) {
        const k = i * 3, nx = Nn[k], ny = Nn[k + 1], nz = Nn[k + 2];
        const rx = W[k] - V[k], ry = W[k + 1] - V[k + 1], rz = W[k + 2] - V[k + 2];
        let vn = rx * nx + ry * ny + rz * nz; vn = clamp(vn, -13, 13);
        const a = .23 * vn * Math.abs(vn) + .16 * vn;                     // drag of the sheet
        V[k] = (V[k] + (nx * a + rx * .07) * h) * damp;
        let g = 10.8; if (rest > 0) { const e = (P[k + 1] - pin0[(i % COLS) * 3 + 1]) / tether[i] + .55; if (e > 0) g += rest * Math.min(1, e * 3.5) * 18; }
        V[k + 1] = (V[k + 1] + (ny * a + ry * .07 - g) * h) * damp;
        V[k + 2] = (V[k + 2] + (nz * a + rz * .07) * h) * damp;
        V[k] += (bvx - V[k]) * calm; V[k + 1] -= V[k + 1] * (V[k + 1] < 0 ? calm * (1 - .9 * rest) : calm); V[k + 2] += (bvz - V[k + 2]) * calm;
        Q[k] = P[k]; Q[k + 1] = P[k + 1]; Q[k + 2] = P[k + 2];
        P[k] += V[k] * h; P[k + 1] += V[k + 1] * h; P[k + 2] += V[k + 2] * h;
      }
      for (let k = 0; k < COLS * 3; k++) P[k] = pin0[k] + (pin1[k] - pin0[k]) * f;
      for (let k = 0; k < NC * 6; k++) cc[k] = c0[k] + (c1[k] - c0[k]) * f;
      touched.fill(0);
      // 2. cloth
      for (let it = 0; it < its; it++) {
        if (it === 3) this.collide();
        { const { n: m, a: ia, b: ib, l: r2, s: st } = hang;                    // hanging from the shoulder line
          for (let q = 0; q < m; q++) { const a = ia[q], d = ib[q], x = P[d] - P[a], y = P[d + 1] - P[a + 1], z = P[d + 2] - P[a + 2], R = r2[q], g = (1 - 2 * R / (x * x + y * y + z * z + R)) * st[q]; P[d] -= x * g; P[d + 1] -= y * g; P[d + 2] -= z * g; } }
        for (let pass = it % 3 ? 1 : 0; pass < 2; pass++) { const { n: m, a: ia, b: ib, l: r2, s: st } = pass ? free : soft;
          for (let q = 0; q < m; q++) { const a = ia[q], d = ib[q], ax = P[a], ay = P[a + 1], az = P[a + 2], bx = P[d], by = P[d + 1], bz = P[d + 2], x = bx - ax, y = by - ay, z = bz - az, R = r2[q], g = (.5 - R / (x * x + y * y + z * z + R)) * st[q]; P[a] = ax + x * g; P[a + 1] = ay + y * g; P[a + 2] = az + z * g; P[d] = bx - x * g; P[d + 1] = by - y * g; P[d + 2] = bz - z * g; } }
        for (let k = 0; k < PANELS - 1; k++) for (let r = 1; r <= this.weld[k]; r++) {      // bending across a seam
          const a = at(r, k * PC + PC - 2) * 3, d = at(r, k * PC + PC + 1) * 3, x = P[d] - P[a], y = P[d + 1] - P[a + 1], z = P[d + 2] - P[a + 2], l = Math.sqrt(x * x + y * y + z * z) + 1e-9, g = (l - this.seamL[r]) / l * .08;
          P[a] += x * g; P[a + 1] += y * g; P[a + 2] += z * g; P[d] -= x * g; P[d + 1] -= y * g; P[d + 2] -= z * g;
        }
        // seams that still hold
        for (let k = 0; k < PANELS - 1; k++) for (let r = 1; r <= this.weld[k]; r++) {
          const a = at(r, k * PC + PC - 1) * 3, d = a + 3;
          const x = (P[a] + P[d]) * .5, y = (P[a + 1] + P[d + 1]) * .5, z = (P[a + 2] + P[d + 2]) * .5;
          P[a] = P[d] = x; P[a + 1] = P[d + 1] = y; P[a + 2] = P[d + 2] = z;
        }
        // wool does not stretch: never further from its own pin than the cloth is long
        if (it > 0) for (let i = first; i < N; i++) {
          const k = i * 3, p = (i % COLS) * 3, x = P[k] - P[p], y = P[k + 1] - P[p + 1], z = P[k + 2] - P[p + 2], d2 = x * x + y * y + z * z, m = tether[i];
          if (d2 > m * m) { const g = m / Math.sqrt(d2); P[k] = P[p] + x * g; P[k + 1] = P[p + 1] + y * g; P[k + 2] = P[p + 2] + z * g; }
        }
      }
      // 3. body
      this.collide();
      for (let i = first; i < N; i++) {
        const k = i * 3, r = (i / COLS) | 0, v = r / (ROWS - 1), a = Math.abs(colA[i % COLS]);
        let x = P[k], y = P[k + 1], z = P[k + 2], hit = touched[i];
        // the back of the coat: the upper half can never pass through the chest, whatever the body does
        if (v < .55) {
          const lim = -.085 + v * .06 + a * a * .07 + (a > .8 ? .05 : 0), d = (x - b.cx) * b.ax + (y - b.cy) * b.ay + (z - b.cz) * b.az - lim;
          if (d > 0) { const g = d * (1 - v * .8); x -= b.ax * g; y -= b.ay * g; z -= b.az * g; hit = 1; }
        }
        // once the wearer stands again, the cape finds its way back behind them
        if (upright > 0) {
          const lim = -.05 + v * .20 + a * .10, d = (x - b.cx) * b.fx + (z - b.cz) * b.fz - lim;
          if (d > 0) { const g = Math.min(d, .12) * upright * .22; x -= b.fx * g; z -= b.fz * g; }
        }
        // it may fly, but never up over the hood: that would hide the knight and the blade from the player
        { const cap = pin1[(i % COLS) * 3 + 1] - .05 - v * .16; if (upright > 0 && y > cap) { y -= (y - cap) * .5 * upright; hit = 1; } }
        if (y < floor) { y = floor; hit = 2; }
        P[k] = x; P[k + 1] = y; P[k + 2] = z;
        // 4. velocity, with friction where it touches
        const fr = hit === 2 ? .55 : hit === 1 ? .90 : 1;
        const fy = hit === 1 && rest > 0 && y < Q[k + 1] && (y - pin1[(i % COLS) * 3 + 1]) / tether[i] > -.55 ? fr + .08 * rest : fr;      // and slide down the steel, not stick to it
        let vx = (x - Q[k]) * ih * fr, vy = (y - Q[k + 1]) * ih * fy, vz = (z - Q[k + 2]) * ih * fr;
        const s2 = vx * vx + vy * vy + vz * vz; if (s2 > 196) { const g = 14 / Math.sqrt(s2); vx *= g; vy *= g; vz *= g; }
        V[k] = vx; V[k + 1] = vy; V[k + 2] = vz;
      }
    }
    // keep sewn particles identical after the body pass
    for (let k = 0; k < PANELS - 1; k++) for (let r = 1; r <= this.weld[k]; r++) { const a = at(r, k * PC + PC - 1) * 3, d = a + 3; for (let q = 0; q < 3; q++) P[a + q] = P[d + q] = (P[a + q] + P[d + q]) * .5; }
    pin0.set(pin1); c0.set(c1);
  }
}

/* ------------------------------------ smooth skin over the cloth ------------------------------------ */
export class CapeSkin {
  constructor(sim) {
    this.sim = sim;
    const nc = (PC - 1) * SUB_C + 1, nr = (ROWS - 1) * SUB_R + 1; this.nc = nc; this.nr = nr;
    const V = nc * nr * PANELS; this.count = V;
    const uv = new Float32Array(V * 2), index = [], bs = (t) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6];
    // weights along one direction of m points, phantom points mirrored outward so the border stays exactly on the cloth's edge
    const line = (count, sub, m) => {
      const I = new Uint16Array(count * 4), F = new Float32Array(count * 4);
      for (let e = 0; e < count; e++) {
        const w = new Float32Array(m), x = e / sub, i = Math.min(Math.floor(x), m - 2), b = bs(x - i);
        for (let q = 0; q < 4; q++) { const j = i - 1 + q; if (j < 0) { w[0] += 2 * b[q]; w[1] -= b[q]; } else if (j >= m) { w[m - 1] += 2 * b[q]; w[m - 2] -= b[q]; } else w[j] += b[q]; }
        const s0 = clamp(i - 1, 0, m - 4); for (let q = 0; q < 4; q++) { I[e * 4 + q] = s0 + q; F[e * 4 + q] = w[s0 + q]; }
      }
      return { I, F };
    };
    this.cw = line(nc, SUB_C, PC); this.rw = line(nr, SUB_R, ROWS); this.tmp = new Float32Array(ROWS * nc * PANELS * 3);
    let o = 0;
    for (let p = 0; p < PANELS; p++) for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++, o++) {
      uv[o * 2] = (p + c / (nc - 1)) / PANELS; uv[o * 2 + 1] = r / (nr - 1);
      if (r + 1 < nr && c + 1 < nc) { const a = o, b = o + 1, d = o + nc, e = d + 1; index.push(a, d, b, b, d, e); }
    }
    const g = (this.geometry = new THREE.BufferGeometry());
    this.pos = new THREE.BufferAttribute(new Float32Array(V * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.nor = new THREE.BufferAttribute(new Float32Array(V * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos); g.setAttribute('normal', this.nor); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(index);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.9);
  }
  update() {
    const { cw, rw, tmp, nc, nr, sim } = this, S = sim.P, A = this.pos.array, B = this.nor.array, wide = nc * PANELS * 3;
    for (let r = 0, o = 0; r < ROWS; r++) for (let p = 0; p < PANELS; p++) { const base = at(r, p * PC) * 3; for (let c = 0; c < nc; c++, o += 3) {
      const q = c * 4, i = base + cw.I[q] * 3, w0 = cw.F[q], w1 = cw.F[q + 1], w2 = cw.F[q + 2], w3 = cw.F[q + 3];
      tmp[o] = S[i] * w0 + S[i + 3] * w1 + S[i + 6] * w2 + S[i + 9] * w3; tmp[o + 1] = S[i + 1] * w0 + S[i + 4] * w1 + S[i + 7] * w2 + S[i + 10] * w3; tmp[o + 2] = S[i + 2] * w0 + S[i + 5] * w1 + S[i + 8] * w2 + S[i + 11] * w3;
    } }
    for (let p = 0, o = 0; p < PANELS; p++) for (let r = 0; r < nr; r++) {
      const q = r * 4, a0 = rw.I[q] * wide + p * nc * 3, a1 = a0 + wide, a2 = a1 + wide, a3 = a2 + wide, w0 = rw.F[q], w1 = rw.F[q + 1], w2 = rw.F[q + 2], w3 = rw.F[q + 3];
      for (let k = 0, e = nc * 3; k < e; k++, o++) A[o] = tmp[a0 + k] * w0 + tmp[a1 + k] * w1 + tmp[a2 + k] * w2 + tmp[a3 + k] * w3;
    }
    for (let p = 0, o = 0; p < PANELS; p++) for (let r = 0; r < nr; r++) for (let c = 0; c < nc; c++, o++) {
      const a = (c > 0 ? o - 1 : o) * 3, b = (c < nc - 1 ? o + 1 : o) * 3, t = (r > 0 ? o - nc : o) * 3, d = (r < nr - 1 ? o + nc : o) * 3, k = o * 3;
      const ux = A[b] - A[a], uy = A[b + 1] - A[a + 1], uz = A[b + 2] - A[a + 2], vx = A[d] - A[t], vy = A[d + 1] - A[t + 1], vz = A[d + 2] - A[t + 2];
      const x = vy * uz - vz * uy, y = vz * ux - vx * uz, z = vx * uy - vy * ux, d2 = x * x + y * y + z * z;
      if (d2 > 1e-18) { const l = 1 / Math.sqrt(d2); B[k] = x * l; B[k + 1] = y * l; B[k + 2] = z * l; } else { B[k] = 0; B[k + 1] = 1; B[k + 2] = 0; }      // folded flat: never a normal without length
    }
    // one surface across every seam that still holds
    const pv = nc * nr;
    for (let k = 0; k < PANELS - 1; k++) { const last = sim.weld[k] * SUB_R; for (let r = 0; r <= last; r++) {
      const a = (k * pv + r * nc + nc - 1) * 3, b = ((k + 1) * pv + r * nc) * 3, x = B[a] + B[b], y = B[a + 1] + B[b + 1], z = B[a + 2] + B[b + 2], d2 = x * x + y * y + z * z; if (d2 < 1e-6) continue; const l = 1 / Math.sqrt(d2);
      B[a] = B[b] = x * l; B[a + 1] = B[b + 1] = y * l; B[a + 2] = B[b + 2] = z * l;
    } }
    this.pos.needsUpdate = this.nor.needsUpdate = true;
  }
}

/* ------------------------------------ the module ------------------------------------ */
export default function create(G) {
  const sim = new CapeSim(), skin = new CapeSkin(sim), maps = capeTextures(), { material, uniforms: U } = capeMaterial(maps, G.playerBody?.materials?.uniforms);
  const mesh = new THREE.Mesh(skin.geometry, material);
  mesh.name = 'knight cape'; mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.frustumCulled = true; mesh.userData.noCamFade = true;
  G.scene.add(mesh);

  const body = { fx: 0, fz: -1, cx: 0, cy: 1.26, cz: 0, ax: 0, ay: 0, az: 1, up: 1, floor: 0.02, vx: 0, vz: 0, calm: 0 };
  const bones = new Map(), fallback = new THREE.Matrix4(), air = { x: 0, y: 0, z: 0 };
  const cro = { ok: false, bx: 0, by: 0, bz: 0, tx: 0, ty: 0, tz: 0, vbx: 0, vby: 0, vbz: 0, vtx: 0, vty: 0, vtz: 0 };
  const st = { snow: .12, dust: 0, tear: 0, burn: 0, char: 0, wet: 0, blood: 0, frost: 0, hot: 0, emberT: 0, lit: 0, litPeak: 0, litNow: 0, won: false }, rim = U.uCpRim.value.clone();
  let rigSeen = null, dustGoal = 0, faceX = 0, faceZ = 1, lastX = 0, lastZ = 0, speed = 0, still = 0, pend = 0;

  function bone(name) {
    const pl = G.player; if (!pl) return null;
    if (rigSeen !== pl.group) { rigSeen = pl.group; bones.clear(); }
    let b = bones.get(name);
    if (b || (b === null && G.frame % 30)) return b;      // the body is mounted after us: keep looking now and then
    const set = pl.bones || pl.rig?.bones;
    b = (set && set[name]) || pl.group?.getObjectByName?.(name) || null;
    if (b && !b.matrixWorld) b = null;
    bones.set(name, b);
    return b;
  }
  const put = (e, x, y, z, out, o) => { out[o] = e[0] * x + e[4] * y + e[8] * z + e[12]; out[o + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; out[o + 2] = e[2] * x + e[6] * y + e[10] * z + e[14]; };
  const REST = { hips: [0, .95, 0], chest: CHEST_REST, thighL: [.10, .92, 0], shinL: [.115, .50, .01], footL: [.12, .09, -.02], upperArmL: [.19, 1.42, -.01], foreArmL: [.37, 1.20, -.01], handL: [.53, .98, .03] };
  for (const k of ['thigh', 'shin', 'foot', 'upperArm', 'foreArm', 'hand']) { const a = REST[k + 'L']; REST[k + 'R'] = [-a[0], a[1], a[2]]; }

  function readBody() {
    const pl = G.player, grp = pl?.group; if (!pl) return false;
    grp?.updateMatrixWorld?.(true);
    if (!grp) { fallback.makeRotationY(pl.yaw || 0).setPosition(pl.pos?.x || 0, pl.pos?.y || 0, pl.pos?.z || 0); }
    const base = grp ? grp.matrixWorld.elements : fallback.elements, ch = bone('chest');
    let e;
    if (ch) e = ch.matrixWorld.elements;
    else { fallback.makeTranslation(CHEST_REST[0], CHEST_REST[1], CHEST_REST[2]); if (grp) fallback.premultiply(grp.matrixWorld); e = fallback.elements; }
    sim.setPins(e);
    body.cx = e[12]; body.cy = e[13]; body.cz = e[14]; body.ax = e[8]; body.ay = e[9]; body.az = e[10]; body.up = e[5];
    const yaw = pl.yaw || 0; body.fx = Math.sin(yaw); body.fz = Math.cos(yaw);
    const hp = bone('hips'); if (hp) sim.hip.set(hp.matrixWorld.elements); else { fallback.makeTranslation(0, .95, 0); if (grp) fallback.premultiply(grp.matrixWorld); sim.hip.set(fallback.elements); }
    for (let q = 0; q < NC; q++) {
      const C = CAPS[q], a = bone(C[0]), b = bone(C[4]); sim.cr[q] = C[8];
      if (a) put(a.matrixWorld.elements, C[1], C[2], C[3], sim.c1, q * 6); else { const r = REST[C[0]]; put(base, r[0] + C[1], r[1] + C[2], r[2] + C[3], sim.c1, q * 6); }
      if (b) put(b.matrixWorld.elements, C[5], C[6], C[7], sim.c1, q * 6 + 3); else { const r = REST[C[4]]; put(base, r[0] + C[5], r[1] + C[6], r[2] + C[7], sim.c1, q * 6 + 3); }
    }
    return true;
  }

  function readAir(dt) {
    const { P, W } = sim, t = sim.time;
    // a weapon that passes close drags its air through the cloth: a near miss you can see
    const c = G.boss?.crozier, tip = c?.tip, base = c?.base;
    if (tip && base) {
      const k = dt > 0 ? 1 / Math.max(dt, .004) : 0;
      if (cro.ok) { cro.vtx = (tip.x - cro.tx) * k; cro.vty = (tip.y - cro.ty) * k; cro.vtz = (tip.z - cro.tz) * k; cro.vbx = (base.x - cro.bx) * k; cro.vby = (base.y - cro.by) * k; cro.vbz = (base.z - cro.bz) * k; }
      cro.tx = tip.x; cro.ty = tip.y; cro.tz = tip.z; cro.bx = base.x; cro.by = base.y; cro.bz = base.z; cro.ok = true;
    }
    const vt2 = cro.vtx * cro.vtx + cro.vty * cro.vty + cro.vtz * cro.vtz, near = cro.ok && vt2 > 36 && vt2 < 6400;
    const ex = cro.tx - cro.bx, ey = cro.ty - cro.by, ez = cro.tz - cro.bz, ee = ex * ex + ey * ey + ez * ez + 1e-6;
    for (let g = 0; g < 3; g++) { const i = at(Math.round(1 + g * (ROWS - 2) / 2), 9 + (g % 2)) * 3; wind.at(P[i], P[i + 1], P[i + 2], air); AIR[g * 3] = air.x; AIR[g * 3 + 1] = air.y; AIR[g * 3 + 2] = air.z; }
    for (let r = 1; r < ROWS; r++) {
      const f = (r - 1) / (ROWS - 2) * 2, g = Math.min(1, Math.floor(f)), u = f - g, o = g * 3;
      const wx = AIR[o] + (AIR[o + 3] - AIR[o]) * u, wy = AIR[o + 1] + (AIR[o + 4] - AIR[o + 1]) * u, wz = AIR[o + 2] + (AIR[o + 5] - AIR[o + 2]) * u;
      // small eddies that run down the cloth, stronger the faster the air moves past it
      const ax = wx - body.vx, az = wz - body.vz, raw = Math.sqrt(ax * ax + az * az);
      const sp = raw > 6 ? 6 + (raw - 6) * .3 : raw, ka = raw > 6 ? sp / raw : 1, rx = ax * ka, rz = az * ka;      // heavy wet wool: a sprint into the wind lifts it, but never to a flat board
      const ox = body.vx + rx, oz = body.vz + rz, am = .25 + sp * .22, p0 = t * (5 + sp * .9) - r * .62;
      for (let q = 0; q < COLS; q++) {
        const i = at(r, q) * 3, ph = p0 + colA[q] * 2.3, s1 = Math.sin(ph), ed = (s1 * .6 + Math.sin(ph * 1.83 + q * .9) * .4) * am;
        W[i] = ox + body.fz * ed; W[i + 1] = wy + s1 * sp * .08; W[i + 2] = oz - body.fx * ed;
        if (near) {
          const x = P[i], y = P[i + 1], z = P[i + 2], w0 = clamp(((x - cro.bx) * ex + (y - cro.by) * ey + (z - cro.bz) * ez) / ee, 0, 1), dx = x - cro.bx - ex * w0, dy = y - cro.by - ey * w0, dz = z - cro.bz - ez * w0, d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < 4.4) { const w = (1 - d2 / 4.4) ** 2 * .55; W[i] += (cro.vbx + (cro.vtx - cro.vbx) * w0) * w; W[i + 1] += (cro.vby + (cro.vty - cro.vby) * w0) * w; W[i + 2] += (cro.vbz + (cro.vtz - cro.vbz) * w0) * w; }
        }
      }
    }
  }

  /** push the cloth: dir in m/s at pos, fading over r metres */
  function blow(pos, dx, dy, dz, r = 1.2) {
    const { P, V } = sim, r2 = r * r;
    for (let i = COLS; i < N; i++) { const k = i * 3, x = P[k] - pos.x, y = P[k + 1] - pos.y, z = P[k + 2] - pos.z, w = 1 - (x * x + y * y + z * z) / r2; if (w > 0) { V[k] += dx * w; V[k + 1] += dy * w; V[k + 2] += dz * w; } }
  }
  function tear(amount) {
    const before = st.tear; st.tear = clamp(st.tear + amount, 0, 1);
    if (Math.floor(before * 5) !== Math.floor(st.tear * 5)) sim.rip([1, 0, 2, 1, 0][Math.floor(before * 5)] ?? 1, 3);   // another seam gives
  }
  const pick = new THREE.Vector3();
  /** a random point near the hem, for embers and scraps */
  function hemPoint(out = pick) { const i = at(ROWS - 1 - ((Math.random() * 5) | 0), (Math.random() * COLS) | 0) * 3; return out.set(sim.P[i], sim.P[i + 1], sim.P[i + 2]); }

  const on = (n, f) => G.bus?.on?.(n, f);
  on('player:roll', () => { dustGoal = Math.min(.55, Math.max(dustGoal, st.dust) + .4); st.wet = Math.min(1, st.wet + .08); });
  on('player:hurt', (d = {}) => {
    st.lit = 0; st.litPeak = 0;
    const mv = String(d.moveId || ''), dir = d.dir, f = clamp((d.dmg || 20) / (G.player?.maxHp || 100), .05, .7);
    if (dir && G.player?.pos) { pick.copy(G.player.pos); pick.y += 1; blow(pick, (dir.x || 0) * 9, 2.5, (dir.z || 0) * 9, 1.8); }
    tear(f * .8); st.blood = Math.min(1, st.blood + f * .6); dustGoal *= .5;
    if (!G.fire && /^p2|fire|breath|coal|ember/.test(mv)) api.ignite(.6 + f);
    for (let i = 0; i < 2; i++) G.fx?.burst?.('splinter', hemPoint(), { n: 1, speed: 2, size: .5, color: 0x262c3b, life: 1.2 });
  });
  on('player:heal', () => { st.blood *= .7; });
  // the candle on the cape is the player's own scoreboard
  const kindle = (a) => { st.lit = Math.min(1, st.lit + a); st.litPeak = 1; };
  on('player:deflect', () => kindle(.20)); on('player:perfect', () => kindle(.20)); on('player:riposte', () => kindle(.35)); on('boss:stagger', () => kindle(.15)); on('boss:death', () => { st.lit = 1; st.won = true; });
  on('player:burn', () => api.ignite(.95));                     // he is alight: the hem burns with him
  on('fire:out', () => api.douse());

  const api = {
    mesh, sim, skin, material, uniforms: U, state: st, blow, tear, hemPoint,
    init: () => maps.ready,
    /** out, with a hiss */
    douse() { if (st.burn > .05) { for (let i = 0; i < 4; i++) G.fx?.burst?.('breath', hemPoint(), { n: 2, speed: .8, size: 1.4 }); } st.burn = 0; st.wet = Math.min(1, st.wet + .35); },
    ignite(power = 1) { st.burn = Math.min(1.4, Math.max(st.burn, power)); st.char = Math.min(1, st.char + .25 * power); },
    late(dt) {
      if (!readBody()) { mesh.visible = false; return; }
      const pl = G.player; if (pl.group && pl.group.visible === false) { mesh.visible = false; sim.warm = false; return; }
      mesh.visible = !api.hidden;
      const p0 = sim.pin0, p1 = sim.pin1, mid = (COLS >> 1) * 3, dx = p1[mid] - p0[mid], dy = p1[mid + 1] - p0[mid + 1], dz = p1[mid + 2] - p0[mid + 2], d2 = dx * dx + dy * dy + dz * dz;
      let drawn = true;
      if (!sim.warm || !Number.isFinite(d2)) { sim.drape(body.fx, body.fz); drawn = false; }
      else { const turn = body.fx * faceX + body.fz * faceZ; if (d2 > 1.4 || turn < .3) { sim.carry(turn, body.fx * faceZ - body.fz * faceX); drawn = false; } }
      faceX = body.fx; faceZ = body.fz;
      // in hitstop time all but stands still: wait until there is a step worth solving (tiny steps would shake the cloth)
      pend = Math.min(pend + Math.max(0, dt), .05); const h = pend >= .002 ? pend : 0, fresh = !drawn; if (h) pend = 0;
      if (h > 0) {
        const ix = 1 / h, vx = (body.cx - lastX) * ix, vz = (body.cz - lastZ) * ix, k = 1 - Math.exp(-h * 14);
        if (vx * vx + vz * vz < 900) { body.vx += (vx - body.vx) * k; body.vz += (vz - body.vz) * k; }
        speed = Math.hypot(body.vx, body.vz);
        const wild = pl.state === 'roll' || body.up < .45 ? 1 : pl.state === 'backstep' ? .35 : 0;
        body.calm += (wild - body.calm) * (1 - Math.exp(-h * (wild > body.calm ? 30 : 4.5)));
        sim.shift(dx * .25, dy * .92, dz * .25);                    // a pelvis that drops must not leave the cape standing in the air
        body.floor = (G.snow?.height?.(body.cx, body.cz) ?? (pl.pos?.y || 0)) + .025;
        body.hz = quality?.q?.clothHz || 120; readAir(h); sim.step(h, body);
        if (!Number.isFinite(sim.P[N * 3 - 1])) sim.drape(body.fx, body.fz);
        // what it carries
        still = speed < .5 ? still + h : Math.max(0, still - h * 4);
        dustGoal = Math.max(0, dustGoal - h * (.03 + speed * .024)); st.dust += (dustGoal - st.dust) * ease(h, dustGoal > st.dust ? 12 : 1.6);
        st.snow += (.12 + Math.min(.42, still * .03) - st.snow) * ease(h, speed > 3 ? 1.2 : .6);
        st.wet = Math.max(0, st.wet - h * .02);
        const kn = G.playerBody?.materials?.uniforms;           // cloth and armour wear the same fight
        if (kn) { st.dust = kn.uDust.value; st.wet = Math.max(st.wet, kn.uWet.value); st.blood = Math.max(st.blood, kn.uBlood.value * .7); st.frost += (kn.uFrost.value - st.frost) * ease(h, 6); }
        if (st.burn > 0) {
          st.burn = Math.max(0, st.burn - h * .34); st.tear = Math.min(1, st.tear + h * .03 * st.burn); st.emberT -= h;
          if (st.emberT <= 0) { st.emberT = .06; G.fx?.burst?.('embers', hemPoint(), { n: 1, speed: .8, size: .6 }); }
        }
        material.alphaTest = .5 + st.tear * .32;
        if (!st.won) st.lit = Math.max(0, st.lit - h * .055);                                  // it needs feeding
        st.litPeak *= Math.exp(-h * 4); st.litNow += (st.lit + st.litPeak * .9 * Math.min(1, st.lit * 4) - st.litNow) * ease(h, st.lit > 0 ? 16 : 9); U.uCpLit.value = st.litNow;
        // phase 2 is a furnace: snow melts off within moments, the wool turns wet and dark, a figure against the fire
        const hot = clamp(G.lights?.phase || (G.boss?.phase >= 2 ? 1 : 0), 0, 1); st.hot += (hot - st.hot) * ease(h, 1.6);
        U.uCpFill.value = .55 + .45 * hot; U.uCpRim.value.copy(rim).multiplyScalar(1 - .5 * st.hot);
        U.uCpTime.value += h; U.uCpSnow.value = clamp((st.snow + Math.min(.55, st.dust) * .85 + st.frost * .55) * (1 - .9 * st.hot), 0, .82);      // powdered, never plaster: he stays the dark figure
        U.uCpWet.value = Math.max(st.wet, st.hot * .6); U.uCpBurn.value = st.burn; U.uCpChar.value = st.char; U.uCpBlood.value = st.blood;
      }
      if (h > 0) { lastX = body.cx; lastZ = body.cz; }
      if (h > 0 || fresh) skin.update();
      const c = skin.geometry.boundingSphere.center; c.set(body.cx, body.cy - .5, body.cz);
    },
    reset() {
      api.hidden = false;                                         // whoever dies inside the sack has it back in the next fight
      Object.assign(st, { snow: .12, dust: 0, tear: 0, burn: 0, char: 0, wet: 0, blood: 0, frost: 0, hot: 0, emberT: 0, lit: 0, litPeak: 0, litNow: 0, won: false }); dustGoal = 0; still = 0; cro.ok = false;
      cro.vtx = cro.vty = cro.vtz = cro.vbx = cro.vby = cro.vbz = 0;
      sim.mend(); sim.warm = false; material.alphaTest = .5;
      U.uCpMended.value = Math.min(8, G.list?.memory?.deaths ?? Math.max(0, (G.attempt || 1) - 1));      // every death: one more patch, sewn with candy-striped thread
    },
  };
  return api;
}
