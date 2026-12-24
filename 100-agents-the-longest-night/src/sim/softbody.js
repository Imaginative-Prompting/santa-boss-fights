// Soft bodies for coats, capes, beards and hat tails.
// Position-based dynamics in world space, plain typed arrays, no allocations per frame.
//
//   ClothSheet  a grid of particles hung from a moving anchor, colliding with capsules, can be cut
//   LatticeSim  a small ClothSheet that reports offsets in the anchor's space (bends hair in a vertex shader)
//   BoneChain   spring bones: hat tail, tassels, anything that dangles from a skeleton
import { Matrix4, Quaternion, Vector3 } from 'three';

const MAX_SPEED = 16;
const SHORTEST = 1 / 240; // corrections are never turned into speed over less time than this: in a hit freeze millimetres would become a whip crack

// Tapered capsules, rewritten by the owner every frame. A sphere is a capsule with a == b.
export class Capsules {
  constructor(max = 16) {
    this.d = new Float32Array(max * 9);
    this.max = max;
    this.n = 0;
  }
  clear() { this.n = 0; }
  // inside: the capsule belongs under the cloth (a leg), so its victims always leave on the outside
  add(ax, ay, az, bx, by, bz, ra, rb = ra, inside = true) {
    if (this.n >= this.max) return;
    const o = this.n++ * 9, d = this.d;
    d[o] = ax; d[o + 1] = ay; d[o + 2] = az;
    d[o + 3] = bx; d[o + 4] = by; d[o + 5] = bz;
    d[o + 6] = ra; d[o + 7] = rb; d[o + 8] = inside ? 1 : 0;
  }
}

// Interpolation weights for one direction of the smooth render grid: 4 source indices + 4 weights per output point.
function splineTaps(srcCount, factor, soft, closed) {
  const cells = closed ? srcCount : srcCount - 1;
  const out = cells * factor + 1;
  const idx = new Int16Array(out * 4), w = new Float32Array(out * 4);
  for (let k = 0; k < out; k++) {
    let t = k / factor;
    let i = Math.floor(t);
    if (!closed && i >= cells) i = cells - 1;
    const f = t - i, f2 = f * f, f3 = f2 * f;
    // Catmull-Rom goes through the particles, the B-spline smooths them: "soft" mixes the two
    const cr = [-0.5 * f3 + f2 - 0.5 * f, 1.5 * f3 - 2.5 * f2 + 1, -1.5 * f3 + 2 * f2 + 0.5 * f, 0.5 * f3 - 0.5 * f2];
    const g = 1 - f;
    const bs = [g * g * g / 6, (3 * f3 - 6 * f2 + 4) / 6, (-3 * f3 + 3 * f2 + 3 * f + 1) / 6, f3 / 6];
    for (let q = 0; q < 4; q++) {
      let j = i - 1 + q;
      let v = cr[q] * (1 - soft) + bs[q] * soft;
      const o = k * 4 + q;
      if (closed) {
        j = ((j % srcCount) + srcCount) % srcCount;
      } else if (j < 0) { // mirror past the border so edges stay straight
        w[k * 4 + 1] += 2 * v; // tap 1 is source 0 here
        w[k * 4 + 2] -= v;
        j = 0; v = 0;
      } else if (j > srcCount - 1) {
        w[k * 4 + 2] += 2 * v; // tap 2 is the last source here
        w[k * 4 + 1] -= v;
        j = srcCount - 1; v = 0;
      }
      idx[o] = j;
      w[o] += v;
    }
  }
  return { out, idx, w };
}

export class ClothSheet {
  /**
   * cols x rows particles, row 0 on top. rest: Float32Array(cols*rows*3), in the anchor's space, order row*cols+col.
   * follow: per row, how strongly it is pulled to the rest shape in 1/60 s (1 = pinned).
   */
  constructor(o) {
    const { cols, rows, rest } = o;
    const n = cols * rows;
    this.cols = cols; this.rows = rows; this.n = n;
    this.closed = !!o.closed;
    this.rest = Float32Array.from(rest);
    this.follow = new Float32Array(rows);
    for (let r = 0; r < rows; r++) this.follow[r] = o.follow ? o.follow[Math.min(r, o.follow.length - 1)] : (r === 0 ? 1 : 0);
    this.gravity = o.gravity ?? 11;
    this.damping = o.damping ?? 1.6;       // per second
    this.windPush = o.windPush ?? 0.9;
    this.inertia = o.inertia ?? 0.35;      // share of the anchor's movement the cloth feels as inertia
    this.iterations = o.iterations ?? 3;
    this.friction = o.friction ?? 0.35;
    this.margin = o.margin ?? 0.035;
    this.ground = o.ground ?? 0.04;
    this.wrap = o.wrap ?? 0.95;
    this.hz = o.hz ?? 120;                 // sub-steps per second
    this.outward = o.outward !== false;    // push colliders' victims away from the sheet's axis (skirts, never through a leg)

    this.pos = new Float32Array(n * 3);
    this.prev = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.nrm = new Float32Array(n * 3);
    this.goal = new Float32Array(n * 3);
    this.out = new Float32Array(cols * 2);  // per column: outward direction in the anchor's xz plane
    for (let c = 0; c < cols; c++) {
      const i = ((rows - 1) * cols + c) * 3;
      const x = rest[i], z = rest[i + 2], l = Math.hypot(x, z) || 1;
      this.out[c * 2] = x / l; this.out[c * 2 + 1] = z / l;
    }
    this._buildLinks(o.stretch ?? 1, o.shear ?? 0.45, o.bend ?? 0.12);
    this._last = new Matrix4();
    this._delta = new Matrix4();
    this._inv = new Matrix4();
    this._ready = false;
    this.caps = null;
    this.time = 0;
  }

  _buildLinks(stretch, shear, bend) {
    const { cols, rows, closed, rest } = this;
    const a = [], b = [], k = [], kind = [], cell = [];
    const id = (c, r) => r * cols + (closed ? (c + cols) % cols : c);
    const link = (i, j, s, t, c, r) => { a.push(i); b.push(j); k.push(s); kind.push(t); cell.push(r * cols + c); };
    const lastC = closed ? cols : cols - 1;
    for (let r = 0; r < rows; r++) {
      if (r > 0) for (let c = 0; c < cols; c++) link(id(c, r - 1), id(c, r), stretch, 0, c, r - 1);
      for (let c = 0; c < lastC; c++) link(id(c, r), id(c + 1, r), stretch, 1, c, r);
      if (r > 0) for (let c = 0; c < lastC; c++) { // one diagonal per cell, alternating: half the work, no bias
        if ((c + r) & 1) link(id(c, r - 1), id(c + 1, r), shear, 2, c, r - 1);
        else link(id(c + 1, r - 1), id(c, r), shear, 2, c, r - 1);
      }
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < (closed ? cols : cols - 2); c++) link(id(c, r), id(c + 2, r), bend, 3, c, r);
    for (let r = 0; r < rows - 2; r++) for (let c = 0; c < cols; c++) link(id(c, r), id(c, r + 2), bend, 4, c, r);
    const m = a.length;
    this.la = Uint16Array.from(a); this.lb = Uint16Array.from(b);
    this.lk = Float32Array.from(k); this.lk0 = Float32Array.from(k);
    this.kind = Uint8Array.from(kind); this.cell = Uint16Array.from(cell);
    this.len0 = new Float32Array(m); this.len = new Float32Array(m);
    for (let i = 0; i < m; i++) {
      const p = a[i] * 3, q = b[i] * 3;
      this.len0[i] = Math.hypot(rest[p] - rest[q], rest[p + 1] - rest[q + 1], rest[p + 2] - rest[q + 2]);
    }
    this.len.set(this.len0);
    this.links = m;
  }

  // Put every particle on its rest place under the given anchor matrix.
  reset(m) {
    if (m) this._last.copy(m);
    const e = this._last.elements, r = this.rest, p = this.pos;
    for (let i = 0; i < this.n; i++) {
      const x = r[i * 3], y = r[i * 3 + 1], z = r[i * 3 + 2];
      p[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
      p[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      p[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    this.prev.set(p); this.goal.set(p); this.vel.fill(0);
    const s = Math.cbrt(Math.abs(this._last.determinant())) || 1;
    for (let i = 0; i < this.links; i++) this.len[i] = this.len0[i] * s;
    this._ready = true;
  }

  // Undo all cuts.
  mend() { this.lk.set(this.lk0); }

  /** dt in seconds, m = anchor matrixWorld, caps = Capsules, wind = {x,z} or {at(x,y,z,out)} in m/s */
  update(dt, m, caps, wind) {
    if (!(dt > 0)) return;
    // in a hit freeze time all but stands still: save it up until there is a step worth taking
    this._pend = Math.min((this._pend || 0) + dt, 1 / 20);
    const frozen = this._pend < 0.002 && this._ready;
    if (!this._ready) { this.reset(m); }
    const p = this.pos, v = this.vel;
    // The anchor's own movement: most of it carries the cloth along, the rest is felt as inertia
    this._inv.copy(this._last).invert();
    this._delta.multiplyMatrices(m, this._inv);
    const d = this._delta.elements;
    const lx = m.elements[12] - this._last.elements[12], ly = m.elements[13] - this._last.elements[13], lz = m.elements[14] - this._last.elements[14];
    // a cut: put somewhere else, or turned on the spot by more than 53 degrees at once. Go along completely and start at rest
    const jump = lx * lx + ly * ly + lz * lz > 2.6 * 2.6 || d[0] + d[5] + d[10] < 2.2;
    const carry = jump || frozen ? 1 : 1 - this.inertia; // in a frozen picture it still travels along, or a cut would leave it behind
    if (jump) v.fill(0);
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2];
      p[i] += (d[0] * x + d[4] * y + d[8] * z + d[12] - x) * carry;
      p[i + 1] += (d[1] * x + d[5] * y + d[9] * z + d[13] - y) * carry;
      p[i + 2] += (d[2] * x + d[6] * y + d[10] * z + d[14] - z) * carry;
    }
    this._last.copy(m);
    if (frozen) return;
    dt = this._pend; this._pend = 0;
    const e = m.elements, rest = this.rest, goal = this.goal;
    for (let i = 0; i < goal.length; i += 3) {
      const x = rest[i], y = rest[i + 1], z = rest[i + 2];
      goal[i] = e[0] * x + e[4] * y + e[8] * z + e[12];
      goal[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
      goal[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    this._coarseNormals();
    this._wind(dt, wind);
    const steps = Math.max(1, Math.min(4, Math.round(dt * this.hz)));
    const h = Math.min(dt, 1 / 20) / steps;
    for (let s = 0; s < steps; s++) this._step(h, caps, e);
    // Never let one bad frame poison the rest of the fight
    if (!Number.isFinite(p[0] + p[(this.n * 3) >> 1] + p[this.n * 3 - 1] + v[this.n * 3 - 2])) this.reset(m);
    this.time += dt;
  }

  _coarseNormals() {
    const { cols, rows, pos: p, nrm, closed } = this;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const cl = closed ? (c + cols - 1) % cols : (c > 0 ? c - 1 : 0), cr = closed ? (c + 1) % cols : (c < cols - 1 ? c + 1 : c);
      const l = (r * cols + cl) * 3, q = (r * cols + cr) * 3;
      const u = ((r > 0 ? r - 1 : 0) * cols + c) * 3, w = ((r < rows - 1 ? r + 1 : r) * cols + c) * 3;
      const ax = p[q] - p[l], ay = p[q + 1] - p[l + 1], az = p[q + 2] - p[l + 2];
      const bx = p[w] - p[u], by = p[w + 1] - p[u + 1], bz = p[w + 2] - p[u + 2];
      const x = by * az - bz * ay, y = bz * ax - bx * az, z = bx * ay - by * ax;
      const k = 1 / (Math.sqrt(x * x + y * y + z * z) || 1), i = (r * cols + c) * 3;
      nrm[i] = x * k; nrm[i + 1] = y * k; nrm[i + 2] = z * k;
    }
  }

  _wind(dt, wind) {
    const { pos: p, vel: v, nrm, cols, rows, windPush } = this;
    const at = wind && typeof wind.at === 'function';
    const gx = wind ? wind.x || 0 : 0, gz = wind ? wind.z || 0 : 0;
    const w = this._w || (this._w = { x: 0, y: 0, z: 0 });
    const t = this.time;
    const k = Math.min(0.9, windPush * dt * 60 * 0.055);
    for (let r = 1; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = (r * cols + c) * 3;
      let wx = gx, wy = 0, wz = gz;
      // sampling the shared wind field once per 4x3 patch is plenty
      if (at) {
        if ((c & 3) === 0) { w.x = gx; w.y = 0; w.z = gz; const g = wind.at(p[i], p[i + 1], p[i + 2], w) || w; w.x = g.x || 0; w.y = g.y || 0; w.z = g.z || 0; }
        wx = w.x; wy = w.y; wz = w.z;
      }
      const flutter = 0.55 + 0.45 * Math.sin(t * 5.1 + c * 0.55 - r * 0.8) * Math.sin(t * 2.3 + c * 0.21);
      wx *= flutter; wz *= flutter;
      const nx = nrm[i], ny = nrm[i + 1], nz = nrm[i + 2];
      const rel = (wx - v[i]) * nx + (wy - v[i + 1]) * ny + (wz - v[i + 2]) * nz;
      const f = rel * k;
      v[i] += nx * f; v[i + 1] += ny * f; v[i + 2] += nz * f;
    }
  }

  _step(h, caps, e) {
    const { pos: p, prev: q, vel: v, goal, n, cols, rows, follow } = this;
    const g = -this.gravity * h, damp = Math.exp(-this.damping * h), rate = h * 60;
    for (let i = 0; i < n * 3; i += 3) {
      q[i] = p[i]; q[i + 1] = p[i + 1]; q[i + 2] = p[i + 2];
      let vx = v[i] * damp, vy = v[i + 1] * damp + g, vz = v[i + 2] * damp;
      const s2 = vx * vx + vy * vy + vz * vz;
      if (s2 > MAX_SPEED * MAX_SPEED) { const s = MAX_SPEED / Math.sqrt(s2); vx *= s; vy *= s; vz *= s; }
      v[i] = vx; v[i + 1] = vy; v[i + 2] = vz;
      p[i] += vx * h; p[i + 1] += vy * h; p[i + 2] += vz * h;
    }
    for (let r = 0; r < rows; r++) {
      const f = follow[r];
      if (f <= 0) continue;
      const k = f >= 1 ? 1 : 1 - Math.pow(1 - f, rate);
      for (let i = r * cols * 3, end = i + cols * 3; i < end; i++) p[i] += (goal[i] - p[i]) * k;
    }
    const pinned = follow[0] >= 1 ? cols : 0; // particles below this index do not move
    const { la, lb, lk, len, links } = this;
    for (let it = this.iterations; it > 0; it--) {
      for (let j = 0; j < links; j++) {
        const s = lk[j];
        if (s === 0) continue;
        const ia = la[j], ib = lb[j], a = ia * 3, b = ib * 3;
        const x = p[b] - p[a], y = p[b + 1] - p[a + 1], z = p[b + 2] - p[a + 2];
        const l = Math.sqrt(x * x + y * y + z * z);
        if (l < 1e-6) continue;
        const wa = ia < pinned ? 0 : 1, wb = ib < pinned ? 0 : 1, ws = wa + wb;
        if (ws === 0) continue;
        const c = (l - len[j]) / l * s / ws;
        if (wa) { p[a] += x * c; p[a + 1] += y * c; p[a + 2] += z * c; }
        if (wb) { p[b] -= x * c; p[b + 1] -= y * c; p[b + 2] -= z * c; }
      }
    }
    this._collide(caps, pinned, e);
    const ih = 1 / Math.max(h, SHORTEST);
    for (let i = 0; i < n * 3; i++) v[i] += (p[i] - q[i] - v[i] * h) * ih;
  }

  _collide(caps, first, e) {
    const { pos: p, prev: q, cols, n, margin, out, ground, outward } = this;
    const keep = 1 - this.friction;
    const m = caps ? caps.n : 0, d = caps ? caps.d : null;
    for (let i = first; i < n; i++) {
      const o = i * 3;
      let x = p[o], y = p[o + 1], z = p[o + 2], touched = false;
      for (let j = 0; j < m; j++) {
        const k = j * 9;
        const ax = d[k], ay = d[k + 1], az = d[k + 2];
        const bx = d[k + 3] - ax, by = d[k + 4] - ay, bz = d[k + 5] - az;
        const px = x - ax, py = y - ay, pz = z - az;
        const bb = bx * bx + by * by + bz * bz;
        let t = bb > 1e-8 ? (px * bx + py * by + pz * bz) / bb : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const R = d[k + 6] + (d[k + 7] - d[k + 6]) * t + margin;
        let nx = px - bx * t, ny = py - by * t, nz = pz - bz * t;
        const l2 = nx * nx + ny * ny + nz * nz;
        if (l2 >= R * R) continue;
        const cx = x - nx, cy = y - ny, cz = z - nz;
        let l = Math.sqrt(l2);
        if (l > 1e-5) { nx /= l; ny /= l; nz /= l; } else { nx = ny = nz = 0; }
        if (outward && d[k + 8] > 0) {
          const c = i % cols, ox = out[c * 2], oz = out[c * 2 + 1];
          const wx = e[0] * ox + e[8] * oz, wy = e[1] * ox + e[9] * oz, wz = e[2] * ox + e[10] * oz;
          const s = nx * wx + ny * wy + nz * wz;
          if (s < this.wrap) {
            // beside or behind the leg: the way out leads round its front, so two neighbours never end up
            // left and right of it with the cloth stretched through the middle
            const f = (this.wrap - s) * 1.6;
            nx += wx * f; ny += wy * f; nz += wz * f;
            const ln = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
            nx /= ln; ny /= ln; nz /= ln;
          }
        }
        x = cx + nx * R; y = cy + ny * R; z = cz + nz * R;
        touched = true;
      }
      if (y < ground) { y = ground; touched = true; }
      if (touched) {
        p[o] = x; p[o + 1] = y; p[o + 2] = z;
        q[o] = x - (x - q[o]) * keep; q[o + 1] = y - (y - q[o + 1]) * keep; q[o + 2] = z - (z - q[o + 2]) * keep;
      }
    }
  }

  // Velocity kick around a point (sword hit): dir is a world direction.
  impulse(x, y, z, dx, dy, dz, strength, radius) {
    const { pos: p, vel: v } = this;
    const r2 = radius * radius;
    for (let i = this.cols * 3; i < p.length; i += 3) {
      const a = p[i] - x, b = p[i + 1] - y, c = p[i + 2] - z, d2 = a * a + b * b + c * c;
      if (d2 > r2) continue;
      const f = 1 - d2 / r2, s = strength * f * f;
      v[i] += dx * s; v[i + 1] += dy * s; v[i + 2] += dz * s;
    }
  }

  // Everything is blown away from a point (slam, landing, roar).
  blast(x, y, z, strength, radius) {
    const { pos: p, vel: v } = this;
    for (let i = this.cols * 3; i < p.length; i += 3) {
      let a = p[i] - x, b = p[i + 1] - y + 0.6, c = p[i + 2] - z;
      const l = Math.sqrt(a * a + b * b + c * c) || 1;
      if (l > radius) continue;
      const s = strength * (1 - l / radius) / l;
      v[i] += a * s; v[i + 1] += b * s; v[i + 2] += c * s;
    }
  }

  // Nearest particle to a world point: { index, col, row, dist }
  nearest(x, y, z, out = {}) {
    const p = this.pos;
    let best = -1, bd = Infinity;
    for (let i = 0; i < this.n; i++) {
      const a = p[i * 3] - x, b = p[i * 3 + 1] - y, c = p[i * 3 + 2] - z, d2 = a * a + b * b + c * c;
      if (d2 < bd) { bd = d2; best = i; }
    }
    out.index = best; out.col = best % this.cols; out.row = (best / this.cols) | 0; out.dist = Math.sqrt(bd);
    return out;
  }

  // Cut the links that cross the segment (c0,r0)-(c1,r1), in grid units.
  cut(c0, r0, c1, r1) {
    const { cols, la, lb, lk, links } = this;
    const dx = c1 - c0, dy = r1 - r0;
    let count = 0;
    for (let j = 0; j < links; j++) {
      if (lk[j] === 0) continue;
      const ax = la[j] % cols, ay = (la[j] / cols) | 0, bx = lb[j] % cols, by = (lb[j] / cols) | 0;
      const ex = bx - ax, ey = by - ay;
      const den = dx * ey - dy * ex;
      if (Math.abs(den) < 1e-6) continue;
      const t = ((ax - c0) * ey - (ay - r0) * ex) / den, u = ((ax - c0) * dy - (ay - r0) * dx) / den;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) { lk[j] = 0; count++; }
    }
    return count;
  }
}

// A smooth, finer grid over a ClothSheet, with normals: what actually gets drawn.
export class ClothSurface {
  constructor(sheet, { fu = 3, fv = 3, soft = 0.35 } = {}) {
    this.sheet = sheet;
    this.u = splineTaps(sheet.cols, fu, soft, sheet.closed);
    this.v = splineTaps(sheet.rows, fv, soft, false);
    this.fu = fu; this.fv = fv;
    this.cols = this.u.out; this.rows = this.v.out;
    this.count = this.cols * this.rows;
    this.position = new Float32Array(this.count * 3);
    this.normal = new Float32Array(this.count * 3);
    this._mid = new Float32Array(sheet.cols * this.rows * 3);
  }

  // source: any grid of 3-vectors with the sheet's layout (default: the live particles)
  sample(source, out) {
    const { sheet, u, v, cols, rows, _mid: mid } = this;
    const sc = sheet.cols;
    for (let r = 0; r < rows; r++) {
      const o = r * 4;
      const w0 = v.w[o], w1 = v.w[o + 1], w2 = v.w[o + 2], w3 = v.w[o + 3];
      const r0 = v.idx[o] * sc * 3, r1 = v.idx[o + 1] * sc * 3, r2 = v.idx[o + 2] * sc * 3, r3 = v.idx[o + 3] * sc * 3;
      const b = r * sc * 3;
      for (let k = 0; k < sc * 3; k++) mid[b + k] = source[r0 + k] * w0 + source[r1 + k] * w1 + source[r2 + k] * w2 + source[r3 + k] * w3;
    }
    for (let c = 0; c < cols; c++) {
      const o = c * 4;
      const w0 = u.w[o], w1 = u.w[o + 1], w2 = u.w[o + 2], w3 = u.w[o + 3];
      const c0 = u.idx[o] * 3, c1 = u.idx[o + 1] * 3, c2 = u.idx[o + 2] * 3, c3 = u.idx[o + 3] * 3;
      for (let r = 0; r < rows; r++) {
        const b = r * sc * 3, d = (r * cols + c) * 3;
        out[d] = mid[b + c0] * w0 + mid[b + c1] * w1 + mid[b + c2] * w2 + mid[b + c3] * w3;
        out[d + 1] = mid[b + c0 + 1] * w0 + mid[b + c1 + 1] * w1 + mid[b + c2 + 1] * w2 + mid[b + c3 + 1] * w3;
        out[d + 2] = mid[b + c0 + 2] * w0 + mid[b + c1 + 2] * w1 + mid[b + c2 + 2] * w2 + mid[b + c3 + 2] * w3;
      }
    }
    return out;
  }

  normals(p, out) {
    const { cols, rows } = this, closed = this.sheet.closed;
    for (let r = 0; r < rows; r++) {
      const up = (r > 0 ? -cols : 0) * 3, dn = (r < rows - 1 ? cols : 0) * 3;
      for (let c = 0; c < cols; c++) {
        const i = (r * cols + c) * 3;
        const l = c > 0 ? -3 : closed ? (cols - 2) * 3 : 0, q = c < cols - 1 ? 3 : closed ? -(cols - 2) * 3 : 0;
        const ax = p[i + q] - p[i + l], ay = p[i + q + 1] - p[i + l + 1], az = p[i + q + 2] - p[i + l + 2];
        const bx = p[i + dn] - p[i + up], by = p[i + dn + 1] - p[i + up + 1], bz = p[i + dn + 2] - p[i + up + 2];
        const x = by * az - bz * ay, y = bz * ax - bx * az, z = bx * ay - by * ax;
        const k = 1 / (Math.sqrt(x * x + y * y + z * z) || 1);
        out[i] = x * k; out[i + 1] = y * k; out[i + 2] = z * k;
      }
    }
    return out;
  }

  update() {
    this.sample(this.sheet.pos, this.position);
    this.normals(this.position, this.normal);
  }

  // Triangles, outward side in front (columns run counter-clockwise seen from above: front -> +X)
  index() {
    const { cols, rows } = this, a = new (this.count > 65535 ? Uint32Array : Uint16Array)((cols - 1) * (rows - 1) * 6);
    let k = 0;
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < cols - 1; c++) {
      const p = r * cols + c, q = p + cols;
      a[k++] = p; a[k++] = q; a[k++] = p + 1;
      a[k++] = p + 1; a[k++] = q; a[k++] = q + 1;
    }
    return a;
  }
}

// Beard, hair, veils: simulate a few control points, hand the bending to a vertex shader.
export class LatticeSim {
  constructor({ anchor, cols, rows, rest, chest = null, chestCenter = [0, 0, 0], chestRadius = 0, chestWidth = 0.45, stiffness = 0.35, gravity = 7, inertia = 0.55, damping = 3.2, windPush = 0.7, ground = 0.05 }) {
    const follow = [1];
    for (let r = 1; r < rows; r++) follow.push(stiffness * Math.pow(1 - r / rows, 1.4) * 0.6 + 0.025);
    this.anchor = anchor; this.chest = chest;
    this.chestCenter = new Vector3().fromArray(chestCenter);
    this.chestRadius = chestRadius;
    this.chestWidth = chestWidth;
    this.sheet = new ClothSheet({ cols, rows, rest, follow, gravity, inertia, damping, windPush, ground, iterations: 5, bend: 0.3, shear: 0.6, margin: 0.01, outward: false });
    this.caps = new Capsules(4);
    this.offsets = new Float32Array(cols * rows * 3);
    this._inv = new Matrix4(); this._v = new Vector3();
  }
  update(dt, wind) {
    const s = this.sheet, m = this.anchor.matrixWorld;
    this.caps.clear();
    if (this.chest && this.chestRadius > 0) {
      const c = this._v.copy(this.chestCenter).applyMatrix4(this.chest.matrixWorld);
      const e = this.chest.matrixWorld.elements, k = Math.cbrt(Math.abs(this.chest.matrixWorld.determinant())) || 1;
      // a roller across the chest, not a ball: the hair is pushed forward and never parted down the middle
      const w = this.chestWidth, x = e[0] * w, y = e[1] * w, z = e[2] * w;
      this.caps.add(c.x - x, c.y - y, c.z - z, c.x + x, c.y + y, c.z + z, this.chestRadius * k);
    }
    s.update(dt, m, this.caps, wind);
    const e = this._inv.copy(m).invert().elements, p = s.pos, r = s.rest, o = this.offsets;
    for (let i = s.cols * 3; i < o.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2];
      o[i] = e[0] * x + e[4] * y + e[8] * z + e[12] - r[i];
      o[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13] - r[i + 1];
      o[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14] - r[i + 2];
    }
  }
  impulse(dir, strength = 3) {
    const v = this.sheet.vel, c = this.sheet.cols * 3;
    for (let i = c; i < v.length; i += 3) {
      const f = strength * (i / v.length);
      v[i] += dir.x * f; v[i + 1] += dir.y * f; v[i + 2] += dir.z * f;
    }
  }
  reset() { this.sheet.reset(this.anchor.matrixWorld); this.offsets.fill(0); }
}

const _q = new Quaternion(), _qi = new Quaternion(), _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _s = new Vector3(), _p = new Vector3();

// Spring bones, root to tip. Run it after the animation has posed the skeleton.
export class BoneChain {
  constructor(bones, { stiffness = 14, drag = 4, gravity = 9, tip = null, spheres = [], windPush = 0.6, limit = 1.25 } = {}) {
    this.bones = bones.filter(Boolean);
    this.stiffness = stiffness; this.drag = drag; this.gravity = gravity; this.windPush = windPush; this.limit = limit;
    this.spheres = spheres; // [{ bone, center: Vector3 (bone space), r }]
    this.links = this.bones.map((bone, i) => {
      const next = this.bones[i + 1];
      const axis = next ? next.position.clone() : (tip ? new Vector3().fromArray(tip) : bone.position.clone());
      if (axis.lengthSq() < 1e-8) axis.set(0, -0.2, 0);
      return { bone, rest: bone.quaternion.clone(), axis: axis.clone().normalize(), local: axis, tail: new Vector3(), vel: new Vector3(), ready: false };
    });
  }
  reset() { for (const l of this.links) l.ready = false; }
  impulse(dir, strength = 3) { for (const l of this.links) l.vel.addScaledVector(dir, strength); }
  update(dt, wind) {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 1 / 20);
    if (!this.links.length) return;
    // The resting pose already hangs. Gravity only acts by how far the body has tilted away from upright.
    const u = this.links[0].bone.parent.matrixWorld.elements, ul = Math.hypot(u[4], u[5], u[6]) || 1;
    const gx = this.gravity * u[4] / ul * dt, gy = this.gravity * (u[5] / ul - 1) * dt, gz = this.gravity * u[6] / ul * dt;
    for (const l of this.links) {
      const { bone } = l, parent = bone.parent;
      bone.quaternion.copy(l.rest);
      bone.updateMatrix();
      bone.matrixWorld.multiplyMatrices(parent.matrixWorld, bone.matrix);
      _a.setFromMatrixPosition(bone.matrixWorld);                   // joint
      _b.copy(l.local).applyMatrix4(bone.matrixWorld);              // where the tail wants to be
      const len = _a.distanceTo(_b);
      if (!l.ready || l.tail.distanceToSquared(_b) > 4) { l.tail.copy(_b); l.vel.set(0, 0, 0); l.ready = true; }
      // spring + gravity + wind, then back onto the right length
      _c.subVectors(_b, l.tail).multiplyScalar(this.stiffness * this.stiffness * 0.35);
      l.vel.addScaledVector(_c, dt);
      l.vel.x += gx; l.vel.y += gy; l.vel.z += gz;
      if (wind) { l.vel.x += (wind.x || 0) * this.windPush * dt; l.vel.z += (wind.z || 0) * this.windPush * dt; }
      l.vel.multiplyScalar(Math.exp(-this.drag * dt));
      _p.copy(_c.copy(l.tail).addScaledVector(l.vel, dt));
      for (const s of this.spheres) {
        _s.copy(s.center).applyMatrix4(s.bone.matrixWorld);
        const d = _c.distanceTo(_s);
        if (d < s.r) _c.sub(_s).multiplyScalar(s.r / (d || 1)).add(_s);
      }
      _c.sub(_a).setLength(len || 1e-3);
      // don't let it fold back over itself
      _s.subVectors(_b, _a);
      const ang = _s.angleTo(_c);
      if (ang > this.limit) _c.lerp(_s, 1 - this.limit / ang).setLength(len || 1e-3);
      _c.add(_a);
      l.vel.addScaledVector(_p.subVectors(_c, _p), 1 / Math.max(dt, SHORTEST)).clampLength(0, 12);
      l.tail.copy(_c);
      if (!Number.isFinite(_c.x + _c.y + _c.z)) { l.ready = false; continue; }
      // turn the bone so its axis points at the tail
      _q.setFromRotationMatrix(_m.extractRotation(bone.matrixWorld));
      _s.copy(l.axis).applyQuaternion(_q);
      _c.sub(_a).normalize();
      _qi.setFromUnitVectors(_s, _c).multiply(_q);                  // new world rotation
      _q.setFromRotationMatrix(_m.extractRotation(parent.matrixWorld)).invert();
      bone.quaternion.copy(_q.multiply(_qi));
      bone.updateMatrix();
      bone.matrixWorld.multiplyMatrices(parent.matrixWorld, bone.matrix);
    }
  }
}
const _m = new Matrix4();
