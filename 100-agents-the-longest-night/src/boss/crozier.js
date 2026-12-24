// @module key=crozier order=36
// The Crozier of Saint Nicholas: a four-and-a-half-metre candy cane of black iron and cloisonné enamel.
//
// Local frame: origin = centre of the right-hand grip, +Y along the shaft to the head,
// the hook opens towards +Z. Metres. It runs from y = -1.5 (spike) to y = +2.92 (crest).
//
//   const c = createCrozier({ quality });
//   handBone.add(c.object);
//   c.update(dt, { time, wind });            // every frame, after the skeleton has moved
//   c.set({ heat, damage, blood, frost, flash });   // all 0..1, eased inside
//   c.glint('white' | 'red' | 'gold');       // a gleam that runs up the shaft: the tell of a strike
//   c.sockets.{tip,hook,knop,grip,butt,bell,lantern}     Object3D
//   c.hit      -> [{ a:[x,y,z], b:[x,y,z], r }]          local capsules
//   c.emitters(n, out) -> n world points on the molten stripes
//   c.bellSpeed -> 0..1, how hard the bell inside the hook is being shaken right now
import * as THREE from 'three';
import { camFade } from '../camfade.js';

const TAU = Math.PI * 2;
const PITCH = 0.36;                       // metres of cane per turn of the stripe
const K = { candy: 0, iron: 1, window: 2, leather: 3, berry: 4, brass: 5, bell: 6, core: 7 };

const KNOP_Y = 1.66;                      // bottom of the lantern drum
const KNOP_H = 0.32;
const NECK_Y = 2.06;                      // the cane leaves the knop here
const HOOK_R = 0.375;
const TIP_LEN = 0.56;
const BREAK_AT = 0.10;                    // the licked point snaps off this far into its taper
const PIECE = PITCH * 300;                // marks the loose piece in the stripe coordinate (whole turns: same stripes)
const S0 = -1.03;                         // the cane starts above the spike
const GRIP0 = -0.40, GRIP1 = 0.78;        // leather: the hand may slide along here

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

/* ------------------------------------------------------------------ spine */

// The cane lies in the YZ plane. psi = heading measured from +Y towards +Z.
function buildSpine() {
  const ds = 0.01, neck = 0.25, lean = -0.40;
  const hookLen = (Math.PI - lean) * HOOK_R;
  const sNeck = NECK_Y, sHook = sNeck + neck, sTip = sHook + hookLen, sEnd = sTip + TIP_LEN;
  const heading = (s) => {
    if (s <= sNeck) return 0;
    if (s <= sHook) return lean * smooth(0, 1, (s - sNeck) / neck);
    if (s <= sTip) return lean + (s - sHook) / HOOK_R;
    const t = (s - sTip) / TIP_LEN;
    return Math.PI + 0.42 * t * t;
  };
  const Y = [], Z = [];
  let y = S0, z = 0;
  const n = Math.ceil((sEnd - S0) / ds);
  for (let i = 0; i <= n; i++) {
    Y.push(y); Z.push(z);
    const psi = heading(S0 + (i + 0.5) * ds);
    y += Math.cos(psi) * ds; z += Math.sin(psi) * ds;
  }
  const at = (s) => {
    const f = Math.min(n - 1e-6, Math.max(0, (s - S0) / ds)), i = Math.floor(f), k = f - i;
    const psi = heading(s);
    return { y: mix(Y[i], Y[i + 1], k), z: mix(Z[i], Z[i + 1], k), c: Math.cos(psi), s: Math.sin(psi) };
  };
  return { at, sNeck, sHook, sTip, sEnd };
}

/* ---------------------------------------------------------------- builder */

class Geo {
  constructor() { this.pos = []; this.nor = []; this.c = []; this.idx = []; }
  get count() { return this.pos.length / 3; }

  vert(x, y, z, nx, ny, nz, c0, c1, c2, c3) {
    this.pos.push(x, y, z); this.nor.push(nx, ny, nz); this.c.push(c0, c1, c2, c3);
    return this.count - 1;
  }

  // smooth parametric surface, normals by finite differences (exact across the seam)
  surf(f, nu, nv, kind, uv, sign = 1) {
    const base = this.count, e = 1e-3;
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const u = i / nu, v = j / nv, p = f(u, v);
        let vv = v, nx = 0, ny = 0, nz = 0, l = 0;
        for (let tries = 0; tries < 4 && l < 1e-12; tries++) {
          const a = f(u - e, vv), b = f(u + e, vv), c = f(u, Math.max(0, vv - e)), d = f(u, Math.min(1, vv + e));
          const ax = b[0] - a[0], ay = b[1] - a[1], az = b[2] - a[2], bx = d[0] - c[0], by = d[1] - c[1], bz = d[2] - c[2];
          nx = ay * bz - az * by; ny = az * bx - ax * bz; nz = ax * by - ay * bx;
          l = Math.hypot(nx, ny, nz);
          vv = v > 0.5 ? vv - 0.004 : vv + 0.004;
        }
        l = (l || 1) * sign;
        const c = uv(u, v);
        this.vert(p[0], p[1], p[2], nx / l, ny / l, nz / l, c[0], c[1], kind, c[2] || 0);
      }
    }
    const w = nu + 1;
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * w + i, b = a + 1, c = a + w, d = c + 1;
      if (sign > 0) this.idx.push(a, b, c, b, d, c); else this.idx.push(a, c, b, b, c, d);
    }
  }

  // flat convex polygon (counter-clockwise seen from outside)
  poly(pts, kind, cs) {
    const [a, b, c] = pts;
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const base = this.count;
    pts.forEach((p, i) => { const q = cs ? cs[i] : [0, 0, 0]; this.vert(p[0], p[1], p[2], nx, ny, nz, q[0], q[1], kind, q[2] || 0); });
    for (let i = 1; i < pts.length - 1; i++) this.idx.push(base, base + i, base + i + 1);
  }

  // round moulding
  lathe(profile, seg, kind, wear = 0) {
    const n = profile.length - 1;
    const f = (u, v) => {
      const t = Math.min(n - 1e-6, Math.max(0, v * n)), i = Math.floor(t), k = t - i;
      const r = mix(profile[i][0], profile[i + 1][0], k), y = mix(profile[i][1], profile[i + 1][1], k), a = u * TAU;
      return [Math.cos(a) * r, y, -Math.sin(a) * r];
    };
    // one strip per profile segment keeps the edges of the moulding crisp
    for (let i = 0; i < n; i++) this.surf((u, v) => f(u, (i + Math.min(0.9999, Math.max(0.0001, v))) / n), seg, 1, kind, (u, v) => [u, f(u, (i + v) / n)[1], wear]);
  }

  // faceted moulding: n flat sides
  facet(profile, n, rot, kind, wear = 0) {
    for (let i = 0; i < n; i++) {
      const a0 = rot + (i / n) * TAU, a1 = rot + ((i + 1) / n) * TAU;
      for (let j = 0; j < profile.length - 1; j++) {
        const [r0, y0] = profile[j], [r1, y1] = profile[j + 1];
        const p = [
          [Math.sin(a0) * r0, y0, Math.cos(a0) * r0], [Math.sin(a1) * r0, y0, Math.cos(a1) * r0],
          [Math.sin(a1) * r1, y1, Math.cos(a1) * r1], [Math.sin(a0) * r1, y1, Math.cos(a0) * r1],
        ];
        const c = [[-1, 0, wear], [1, 0, wear], [1, 1, wear], [-1, 1, wear]];
        if (r1 < 1e-4) this.poly(p.slice(0, 3), kind, c); else if (r0 < 1e-4) this.poly([p[0], p[2], p[3]], kind, c); else this.poly(p, kind, c);
      }
    }
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('aC', new THREE.Float32BufferAttribute(this.c, 4));
    g.setIndex(this.idx);
    g.computeBoundingSphere();
    return g;
  }
}

/* ------------------------------------------------------------------ parts */

function caneRadius(s, sp) {
  if (s > sp.sTip) {                       // the end he has licked to a point
    const t = (s - sp.sTip) / TIP_LEN;
    return 0.1 * (1 - 0.36 * smooth(0, 0.42, t)) * Math.pow(Math.max(0, 1 - t), 0.8) + 0.0012;
  }
  if (s > sp.sNeck) return mix(0.082, 0.106, smooth(sp.sNeck, sp.sHook + 0.5, s)) - 0.006 * smooth(sp.sHook + 0.6, sp.sTip, s);
  return mix(0.060, 0.080, smooth(0.5, 1.5, s)) + 0.006 * smooth(-0.45, -1.0, s);
}

function addCane(g, sp, q) {
  const lick = (s) => smooth(sp.sTip - 0.05, sp.sTip + 0.22, s);
  const surf = (s0, s1, step) => {
    const len = s1 - s0, nv = Math.max(4, Math.round(len / step));
    g.surf((u, v) => {
      const s = s0 + v * len, p = sp.at(s), a = u * TAU;
      const h = u + s / PITCH, lk = lick(s);
      const r = caneRadius(s, sp) * (1 + (0.062 * Math.cos(TAU * (h - 0.21)) + 0.02 * Math.cos(TAU * 2 * (h - 0.21))) * (1 - lk));
      const cx = Math.cos(a) * r, cb = Math.sin(a) * r;
      return [cx, p.y + p.s * cb, p.z - p.c * cb];
    }, q.seg, nv, K.candy, (u, v) => [u, s0 + v * len, lick(s0 + v * len)]);
  };
  surf(S0, GRIP0, q.step); surf(GRIP1, KNOP_Y - 0.2, q.step);
  surf(NECK_Y - 0.08, sp.sEnd, q.step * 0.85);
}

function addGrip(g, q) {
  const y0 = GRIP0, y1 = GRIP1, wrap = 0.062;
  g.surf((u, v) => {
    const y = mix(y0, y1, v), h = u + y / wrap, k = h - Math.floor(h);
    const r = 0.0585 + 0.0045 * Math.pow(Math.sin(Math.PI * k), 0.6);
    const a = u * TAU;
    return [Math.cos(a) * r, y, -Math.sin(a) * r];
  }, q.seg, Math.round(84 * q.k), K.leather, (u, v) => [u, mix(y0, y1, v) / wrap, 0]);
  for (const y of [y0, y1]) {
    g.lathe([[0.058, y - 0.05], [0.082, y - 0.045], [0.088, y - 0.02], [0.074, y - 0.012], [0.074, y + 0.012], [0.088, y + 0.02], [0.082, y + 0.045], [0.058, y + 0.05]], q.seg, K.iron, 0.6);
  }
}

function addBands(g, q) {
  const band = (y, r) => g.lathe([[r - 0.02, y - 0.04], [r + 0.006, y - 0.036], [r + 0.012, y - 0.02], [r, y - 0.012], [r, y + 0.012], [r + 0.012, y + 0.02], [r + 0.006, y + 0.036], [r - 0.02, y + 0.04]], q.seg, K.brass, 0.4);
  band(1.12, 0.080); band(-0.70, 0.070);
  // the spike he plants in the snow
  g.lathe([[0.058, -0.94], [0.092, -0.96], [0.102, -0.99], [0.102, -1.02], [0.084, -1.04], [0.084, -1.07], [0.104, -1.09], [0.096, -1.13], [0.05, -1.15]].reverse(), q.seg, K.iron, 0.8);
  g.facet([[0, -1.5], [0.105, -1.20], [0.05, -1.11]], 4, Math.PI / 4, K.iron, 1);
}

function addKnop(g, q) {
  const y = KNOP_Y, h = KNOP_H, n = 8, rot = Math.PI / 8, ap = 0.165, R = ap / Math.cos(Math.PI / 8);
  // corbel
  g.lathe([[0.07, y - 0.27], [0.098, y - 0.262], [0.106, y - 0.24], [0.098, y - 0.22], [0.086, y - 0.21]], q.seg, K.brass, 0.5);
  g.facet([[0.086, y - 0.21], [0.092, y - 0.14], [0.118, y - 0.085], [0.168, y - 0.05], [R + 0.022, y - 0.042], [R + 0.022, y - 0.012], [R, y]], n, rot, K.iron, 0.6);
  // the drum: each side is a lancet window, drawn by the shader
  g.facet([[R, y], [R, y + h]], n, rot, K.window, 0);
  // cornice and roof
  g.facet([[R, y + h], [R + 0.024, y + h + 0.006], [R + 0.024, y + h + 0.03], [R - 0.012, y + h + 0.05], [0.128, y + h + 0.1], [0.108, y + h + 0.17], [0.104, y + h + 0.2]], n, rot, K.iron, 0.6);
  g.lathe([[0.08, y + h + 0.18], [0.12, y + h + 0.19], [0.128, y + h + 0.212], [0.12, y + h + 0.234], [0.09, y + h + 0.25]], q.seg, K.brass, 0.5);

  for (let i = 0; i < n; i++) {
    // buttress and pinnacle on every corner
    const a = rot + (i / n) * TAU, sx = Math.sin(a), sz = Math.cos(a), tx = Math.cos(a), tz = -Math.sin(a);
    const P = (r, t, yy) => [sx * r + tx * t, yy, sz * r + tz * t];
    const box = (r0, r1, w, ya, yb, w2 = w, ri = r0, ro = r1) => {
      const A = [P(r1, -w, ya), P(r1, w, ya), P(r0, w, ya), P(r0, -w, ya)], B = [P(ro, -w2, yb), P(ro, w2, yb), P(ri, w2, yb), P(ri, -w2, yb)];
      for (let k = 0; k < 4; k++) { const m = (k + 1) % 4; g.poly([A[k], A[m], B[m], B[k]], K.iron, [[0, 0, 0.8], [1, 0, 0.8], [1, 1, 0.8], [0, 1, 0.8]]); }
    };
    box(R - 0.02, R + 0.034, 0.017, y - 0.06, y + h * 0.55);
    box(R - 0.02, R + 0.022, 0.014, y + h * 0.55, y + h + 0.05);
    const rc = R + 0.004, top = y + h + 0.05;
    box(rc - 0.02, rc + 0.02, 0.02, top, top + 0.014);
    box(rc - 0.016, rc + 0.016, 0.016, top + 0.014, top + 0.15, 0.0008, rc - 0.0008, rc + 0.0008);
    g.surf((u, v) => { const t = u * TAU, p = v * Math.PI, rr = 0.011; return [sx * rc + Math.cos(t) * Math.sin(p) * rr, top + 0.15 - Math.cos(p) * rr, sz * rc - Math.sin(t) * Math.sin(p) * rr]; }, 6, 4, K.brass, () => [0, 0, 1]);
    // gable over every window
    const b = ((i + 0.5) / n) * TAU + rot, gx = Math.sin(b), gz = Math.cos(b), ux = Math.cos(b), uz = -Math.sin(b);
    const Q = (r, t, yy) => [gx * r + ux * t, yy, gz * r + uz * t];
    const w = 0.058, yb = y + h + 0.004, yt = y + h + 0.115, rf = ap + 0.03, rb = ap - 0.03, lean = 0.02;
    const F = [Q(rf, -w, yb), Q(rf, w, yb), Q(rf - lean, 0, yt)], Bk = [Q(rb, -w, yb), Q(rb, w, yb), Q(rb - lean, 0, yt)];
    g.poly(F, K.iron, [[0, 0, 0.7], [1, 0, 0.7], [0.5, 1, 1]]);
    g.poly([F[1], Bk[1], Bk[2], F[2]], K.iron); g.poly([Bk[0], F[0], F[2], Bk[2]], K.iron);
  }
}

// One wrought-iron holly leaf. o = base, F = direction, U = its upper side
const LEAF = [[0, 0.10], [0.10, 0.34], [0.19, 0.92], [0.29, 0.44], [0.41, 1.0], [0.52, 0.46], [0.63, 0.84], [0.73, 0.32], [0.83, 0.42], [1, 0.0]];
function addLeaf(g, o, F, U, len, wid, curl) {
  const S = cross(F, U);
  const P = (a, b, lift) => {
    const bend = curl * a * a, x = a * len, up = Math.abs(b) * wid * 0.42 + bend * len + lift;
    return [0, 1, 2].map((i) => o[i] + F[i] * x + S[i] * b * wid + U[i] * up);
  };
  for (const side of [1, -1]) for (let i = 0; i < LEAF.length - 1; i++) {
    const [a0, w0] = LEAF[i], [a1, w1] = LEAF[i + 1];
    for (const lift of [0.007, -0.007]) {
      const q = [P(a0, 0, lift), P(a1, 0, lift), P(a1, w1 * side, lift * 0.3), P(a0, w0 * side, lift * 0.3)];
      const c = [[0, a0, 0.2], [0, a1, 0.2], [1, a1, 1], [1, a0, 1]];
      const flip = (side > 0) === (lift > 0);
      if (flip) { q.reverse(); c.reverse(); }
      if (w1 < 1e-3) { const m = flip ? [0, 2, 3] : [0, 1, 3]; g.poly(m.map((k) => q[k]), K.iron, m.map((k) => c[k])); } else g.poly(q, K.iron, c);
    }
  }
}
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };

function addHolly(g, sp) {
  const ball = (c, r) => g.surf((u, v) => { const t = u * TAU, p = v * Math.PI; return [c[0] + Math.cos(t) * Math.sin(p) * r, c[1] - Math.cos(p) * r, c[2] - Math.sin(t) * Math.sin(p) * r]; }, 10, 7, K.berry, (u, v) => [u, v, 0]);
  const n = 9, a = sp.sHook - 0.02, b = sp.sTip + 0.02;
  for (let i = 0; i < n; i++) {
    const s = mix(a, b, i / (n - 1)), p = sp.at(s), r = caneRadius(s, sp);
    const T = [0, p.c, p.s], B = [0, p.s, -p.c];
    const big = i === 3 || i === 4, size = (big ? 0.27 : 0.2) * (1 - 0.25 * Math.abs(i - 3.5) / 4.5);
    const o = [0, p.y + B[1] * r * 0.86, p.z + B[2] * r * 0.86];
    const F = norm([0, B[1] * 0.92 + T[1] * 0.5, B[2] * 0.92 + T[2] * 0.5]);
    addLeaf(g, o, F, norm(cross([1, 0, 0], F)), size, size * 0.34, -0.22);
    // a pair hugging the flanks of the cane
    for (const sd of [1, -1]) {
      const o2 = [sd * r * 0.72, p.y + B[1] * r * 0.55, p.z + B[2] * r * 0.55];
      const F2 = norm([sd * 0.62, B[1] * 0.45 + T[1] * 0.75, B[2] * 0.45 + T[2] * 0.75]);
      const U2 = norm(cross(F2, norm(cross([sd, B[1], B[2]], F2))));
      if (i % 2 === 0 || big) addLeaf(g, o2, F2, U2.map((x) => -x), size * 0.72, size * 0.25, 0.16);
    }
    if (i % 3 === 0 || big) for (let k = 0; k < 3; k++) {
      const an = (k / 3) * TAU + i, off = 0.026;
      ball([Math.cos(an) * off, o[1] + F[1] * 0.02 + T[1] * Math.sin(an) * off, o[2] + F[2] * 0.02 + T[2] * Math.sin(an) * off], 0.023);
    }
  }
}

function buildBell(q) {
  const g = new Geo(), L = 0.25, r = 0.098;
  // three links of chain
  for (let i = 0; i < 3; i++) {
    const y = -0.028 - i * 0.045, flip = i % 2;
    g.surf((u, v) => {
      const a = u * TAU, b = v * TAU, R = 0.022 + 0.0062 * Math.cos(b), st = 0.0062 * Math.sin(b);
      const x = Math.cos(a) * R, yy = Math.sin(a) * R * 1.35;
      return flip ? [st, y + yy, x] : [x, y + yy, -st];
    }, 12, 6, K.iron, () => [0, 0, 0.5]);
  }
  g.surf((u, v) => {
    const t = u * TAU, p = v * Math.PI, c = Math.cos(p), eq = 1 + 0.07 * Math.exp(-Math.pow(c * 9, 2));
    const rr = Math.sin(p) * r * eq;
    return [Math.cos(t) * rr, -L - c * r, -Math.sin(t) * rr];
  }, Math.round(22 * q.k), Math.round(16 * q.k), K.bell, (u, v) => { const t = u * TAU, p = v * Math.PI; return [Math.cos(t) * Math.sin(p), -Math.sin(t) * Math.sin(p), -Math.cos(p)]; });
  return { geometry: g.build(), length: L };
}

// the wound: a slice of cane, sugar round an iron core
function addCore(g, sp, s, up, o = [0, 0, 0]) {
  const p = sp.at(s), r = caneRadius(s, sp) * 0.985;
  g.surf((u, v) => {
    const a = u * TAU, q = r * v, h = (1 - v * v) * 0.012 * up + 0.004 * Math.sin(a * 5 + v * 9) * v;
    const cx = Math.cos(a) * q, cb = Math.sin(a) * q;
    return [cx - o[0], p.y + p.s * cb + p.c * h - o[1], p.z - p.c * cb + p.s * h - o[2]];
  }, 20, 4, K.core, (u, v) => [u, v, up > 0 ? 0 : 1], up > 0 ? -1 : 1);
}

function buildPiece(sp, q) {
  const s0 = sp.sTip + BREAK_AT, len = sp.sEnd - s0, m = sp.at(s0 + len * 0.42), o = [0, m.y, m.z], g = new Geo();
  const lick = (s) => smooth(sp.sTip - 0.05, sp.sTip + 0.22, s);
  g.surf((u, v) => {
    const s = s0 + v * len, p = sp.at(s), a = u * TAU, h = u + s / PITCH, lk = lick(s);
    const r = caneRadius(s, sp) * (1 + (0.062 * Math.cos(TAU * (h - 0.21)) + 0.02 * Math.cos(TAU * 2 * (h - 0.21))) * (1 - lk));
    const cx = Math.cos(a) * r, cb = Math.sin(a) * r;
    return [cx, p.y + p.s * cb - o[1], p.z - p.c * cb - o[2]];
  }, q.seg, 20, K.candy, (u, v) => [u, s0 + v * len + PIECE, lick(s0 + v * len)]);
  addCore(g, sp, s0, -1, o);
  const tip = sp.at(sp.sEnd);
  return { geometry: g.build(), center: o, tipDown: o[1] - tip.y };
}

/* --------------------------------------------------------------- material */

const GLSL_PARS = /* glsl */`
varying vec4 vC;
varying vec3 vOP;
uniform float uHeat, uDamage, uBlood, uFrost, uFlash, uCzTime, uFlicker, uLamp;
uniform vec4 uGlint;
uniform float uCut, uCrack;
uniform float uBFill, uBDissolve, uBGold; uniform vec3 uBFillColor;
float czHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float czN(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(czHash(i), czHash(i + vec3(1,0,0)), f.x), mix(czHash(i + vec3(0,1,0)), czHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(czHash(i + vec3(0,0,1)), czHash(i + vec3(1,0,1)), f.x), mix(czHash(i + vec3(0,1,1)), czHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float czFbm(vec3 p){ return czN(p) * 0.55 + czN(p * 2.13 + 7.1) * 0.28 + czN(p * 4.31 + 3.7) * 0.17; }
float czBand(float x, float a, float b, float w){ return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x); }
vec3 czHotRamp(float t){ return mix(vec3(0.42, 0.016, 0.0), mix(vec3(2.1, 0.26, 0.018), vec3(4.4, 1.55, 0.26), smoothstep(0.55, 1.0, t)), smoothstep(0.05, 0.65, t)); }
// smooth value of h, sloped by its screen derivatives
vec3 czBump(vec3 pos, vec3 n, float h){
  vec3 sx = dFdx(pos), sy = dFdy(pos);
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1);
  vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
  return normalize(abs(det) * n - g);
}
`;

const GLSL_SURFACE = /* glsl */`
int czK = int(vC.z + 0.5);
vec3 czA = vec3(0.05), czE = vec3(0.0); float czR = 0.5, czM = 0.8, czH = 0.0, czWet = 0.0;
float czGr = czFbm(vOP * 21.0), czBig = czFbm(vOP * 6.5 + 3.0);
// he goes up in soot, and so does the staff
float czGone = 1.0, czDis = uBDissolve * (1.0 - uBGold);
if ((czK == 0 && vC.y > 50.0) || (czK == 7 && vC.w > 0.5)) czDis = 0.0;      // the broken point stays where it fell
if (czDis > 0.001) { czGone = (vOP.y + 1.55) * 0.20 + czBig * 0.45 - czDis * 1.55 + 0.03; if (czGone < 0.0) discard; }
float czHeatHere = uHeat * smoothstep(-0.7, 2.3, vOP.y + (czBig - 0.5) * 1.2);
// forged iron: the base everything else sits on
vec3 iron = mix(vec3(0.050, 0.052, 0.060), vec3(0.115, 0.112, 0.118), czGr);
iron = mix(iron, vec3(0.13, 0.055, 0.026), smoothstep(0.56, 0.78, czBig) * 0.55);
float ironR = mix(0.36, 0.66, czBig), ironH = czGr * 0.0035;
vec3 ironE = czHotRamp(czGr) * czHeatHere * czHeatHere * 0.30 * smoothstep(0.42, 0.72, czBig);

if (czK == 0) {
  float sC = vC.y > 50.0 ? vC.y - __PIECE__ : vC.y, jag = 0.0;
  if (uCrack > 0.01 || uCut < 50.0) jag = (czFbm(vec3(cos(vC.x * 6.2832) * 3.0, sin(vC.x * 6.2832) * 3.0, 2.0)) - 0.5) * 0.05;
  if (vC.y < 50.0 && sC > uCut + jag) discard;
  float hh = vC.x + vC.y / ${PITCH.toFixed(3)}, x = fract(hh), w = max(fwidth(hh) * 0.75, 0.006);
  float lick = vC.w;
  float soft = w + lick * 0.02;
  float white = czBand(x, 0.47, 0.645, soft) + czBand(x, 0.715, 0.945, soft);
  float wire = (czBand(x, 0.420, 0.470, w) + czBand(x, 0.945, 0.992, w)) * (1.0 - lick);
  float fine = smoothstep(0.12, 0.02, fwidth(hh));          // detail fades out far away
  // enamel: deep glassy red, stained bone white
  vec3 red = mix(vec3(0.30, 0.004, 0.008), vec3(0.52, 0.018, 0.016), czGr);
  vec3 bone = mix(vec3(0.44, 0.36, 0.25), vec3(0.80, 0.76, 0.67), smoothstep(0.25, 0.6, czBig + czGr * 0.25));
  vec3 enamel = mix(red, bone, white);
  float craze = smoothstep(0.022, 0.0, abs(czN(vOP * 58.0 + czGr * 2.5) - 0.5)) * fine * 0.34 * smoothstep(0.42, 0.62, czBig + 0.1 * czGr);
  enamel *= 1.0 - craze * white;
  // grime collects against the wires
  float gutter = exp(-28.0 * min(min(abs(x - 0.47), abs(x - 0.945)), min(abs(x - 0.42), min(abs(x - 0.992), x + 0.008))));
  enamel *= 1.0 - 0.55 * gutter * (1.0 - lick);
  // where the enamel has been knocked off the iron
  float th = mix(0.745, 0.47, uDamage) + lick * 0.4, cn = czFbm(vOP * 8.0 + 11.0) + gutter * 0.05;
  float chip = smoothstep(th, th + 0.018, cn) * step(0.001, 1.0 - lick);
  float rim = smoothstep(th - 0.05, th, cn) * (1.0 - chip);
  enamel = mix(enamel, vec3(0.85, 0.80, 0.72), rim * 0.35 * white);
  czA = mix(enamel, iron, chip); czR = mix(mix(0.17, 0.30, czGr) + white * 0.06, ironR, chip); czM = mix(0.0, 0.85, chip);
  czR = mix(czR, 0.09, lick * 0.8);
  czH = mix(0.0, ironH - 0.005, chip) - gutter * 0.0018;
  czA = mix(czA, vec3(0.17, 0.15, 0.13), wire); czR = mix(czR, 0.34, wire); czM = mix(czM, 1.0, wire); czH += wire * 0.0065;
  // phase two: the sugar melts and runs
  float flow = 0.5; if (uHeat > 0.005) flow = czFbm(vec3(vOP.x * 9.0, sC * 7.0 - uCzTime * 0.55, vOP.z * 9.0));
  float melt = czHeatHere * (white * (0.35 + 0.65 * smoothstep(0.3, 0.7, flow)) + chip * 0.8 + wire * 0.35);
  czE = czHotRamp(clamp(flow * 0.9 + 0.12 * white, 0.0, 1.0)) * melt * (0.9 + 0.25 * sin(uCzTime * 2.3 + vC.y * 3.0));
  czA = mix(czA, czA * vec3(0.30, 0.16, 0.12), czHeatHere * 0.75);
  // the crack that will be the end of it, and the raw edge afterwards (or, in the heat, the new point growing)
  float ring = abs(sC - __CUT__ - jag), crk = smoothstep(0.010, 0.002, ring) + smoothstep(0.006, 0.001, abs(czN(vOP * 24.0) - 0.5) * 0.09 + ring * 0.12) * step(ring, 0.09) * 0.8;
  crk *= smoothstep(0.18, 0.95, uCrack) * step(sC, uCut + 0.2);
  czA *= 1.0 - 0.94 * min(1.0, crk); czR = mix(czR, 0.9, min(1.0, crk)); czH -= min(1.0, crk) * 0.004;
  czE += vec3(7.5, 2.2, 0.3) * smoothstep(0.09, 0.0, uCut + jag - sC) * uHeat * step(uCut, 4.3);
  // blood on the point, running back up the hook
  float run = smoothstep(4.02 - uBlood * 1.35, 4.12, sC + (czFbm(vec3(vC.x * 9.0, vC.y * 2.2, 1.0)) - 0.5) * 1.1);
  float bl = run * smoothstep(0.02, 0.25, uBlood);
  czA = mix(czA, vec3(0.085, 0.0015, 0.002), bl); czR = mix(czR, 0.14, bl); czM *= 1.0 - bl; czWet = bl; czE *= 1.0 - bl * 0.6;
} else if (czK == 2) {
  // a lancet window with leaded glass, candlelight behind it
  vec2 p = vec2(vC.x * 0.0685, vC.y * ${KNOP_H.toFixed(2)});
  float w = max(fwidth(p.x), 0.0006);
  float half_ = 0.041, spring = 0.185, d;
  if (p.y < spring) d = abs(p.x) - half_; else { vec2 q = vec2(abs(p.x) + half_ * 0.72, p.y - spring); d = length(q) - half_ * 1.72; }
  d = max(d, 0.035 - p.y);
  float glass = 1.0 - smoothstep(-w, w, d);
  float lead = max(smoothstep(0.0026 + w, 0.0026, abs(p.x)), smoothstep(0.0026 + w, 0.0026, abs(abs(fract(p.y / 0.052 + 0.5) - 0.5) * 0.052)));
  lead = max(lead, smoothstep(0.003 + w, 0.003, abs(length(p - vec2(0.0, spring + 0.004)) - 0.024)));
  float mould = smoothstep(0.012, 0.0, d) * (1.0 - glass);
  czA = iron * (1.0 + mould * 0.8); czR = ironR; czM = 0.85; czH = ironH + mould * 0.006 * smoothstep(0.0, 0.006, d) - glass * 0.01;
  float side = fract(vC.w * 0.37 + floor(atan(vOP.x, vOP.z) * 1.2732) * 0.31);
  float body = exp(-pow(abs((p.y - 0.10 - 0.02 * uFlicker) * 9.0), 2.0)) * 1.15 + 0.28;
  vec3 pane = mix(vec3(1.0, 0.36, 0.055), vec3(0.95, 0.075, 0.02), step(0.55, fract(floor(p.y / 0.052 + 0.5) * 0.5 + step(0.0, p.x) * 0.5 + side * 0.2)));
  czE = pane * glass * (1.0 - lead) * body * (1.35 + 0.75 * uFlicker) * (1.0 + 1.6 * uHeat) * uLamp;
  czA = mix(czA, vec3(0.02), glass); czR = mix(czR, 0.12, glass * (1.0 - lead));
  czE += ironE;
} else if (czK == 3) {
  float x = fract(vC.x + vC.y);
  czA = mix(vec3(0.030, 0.014, 0.008), vec3(0.105, 0.052, 0.026), czGr * smoothstep(0.0, 0.3, x) * smoothstep(1.0, 0.7, x));
  czR = mix(0.48, 0.8, czGr); czM = 0.0; czH = czGr * 0.0016;
} else if (czK == 4) {
  czA = vec3(0.42, 0.006, 0.010); czR = 0.12; czM = 0.0; czE = vec3(2.8, 0.25, 0.04) * uHeat * (0.7 + 0.5 * sin(uCzTime * 3.1 + vOP.y * 9.0));
} else if (czK == 5 || czK == 6) {
  czA = mix(vec3(0.42, 0.24, 0.075), vec3(0.95, 0.63, 0.24), smoothstep(0.3, 0.65, czGr)); czR = mix(0.24, 0.5, czBig); czM = 1.0; czH = czGr * 0.001;
  czA = mix(czA, vec3(0.05, 0.07, 0.05), smoothstep(0.6, 0.8, czBig) * 0.6);
  if (czK == 6) {
    vec3 q = vec3(vC.x, vC.w, vC.y);                       // on the unit sphere
    float s = min(abs(q.x), abs(q.z)), ends = min(length(q - vec3(sign(q.x) * 0.93, -0.36, 0.0)), length(q - vec3(0.0, -0.36, sign(q.z) * 0.93)));
    float slit = max(smoothstep(0.075, 0.055, s) * step(q.y, -0.36), smoothstep(0.17, 0.15, ends));
    czA = mix(czA, vec3(0.004), slit); czR = mix(czR, 1.0, slit); czM *= 1.0 - slit; czH -= slit * 0.004; czE = vec3(1.6, 0.35, 0.05) * slit * uHeat;
  }
} else if (czK == 7) {
  // broken candy: bone white sugar, the red wound into it like the grain of a tree, iron at the heart
  float an = vC.x + vC.y * 0.42, sw = czBand(fract(an * 3.0), 0.30, 0.62, 0.06) * smoothstep(0.24, 0.4, vC.y);
  czA = mix(vec3(0.78, 0.74, 0.66), vec3(0.45, 0.012, 0.014), max(sw, smoothstep(0.90, 0.95, vC.y) * 0.8)) * (0.72 + 0.4 * czGr);
  float core = 1.0 - smoothstep(0.20, 0.23, vC.y); czA = mix(czA, iron * 1.6, core); czM = core * 0.85; czR = mix(0.42, 0.5, core); czH = czGr * 0.004;
  czE = czHotRamp(czGr) * czHeatHere * 0.9;
} else {
  czA = iron * (1.0 + 0.9 * vC.w * smoothstep(0.35, 0.7, czGr)); czR = ironR; czM = 0.85; czH = ironH; czE = ironE;
}
diffuseColor.rgb = czA;
`;

const GLSL_NORMAL = /* glsl */`
{
  float px = length(fwidth(vViewPosition));
  normal = czBump(-vViewPosition, normal, czH * smoothstep(0.03, 0.004, px));
  // frost and snow settle on whatever faces the sky
  float up = inverseTransformDirection(normal, viewMatrix).y;
  float fr = smoothstep(1.02 - uFrost * 0.62, 1.10 - uFrost * 0.40, up + (czFbm(vOP * 13.0) - 0.5) * 0.75) * (1.0 - czHeatHere) * (1.0 - czWet) * min(1.0, uFrost * 3.0);
  if (czK == 2) fr *= step(length(czE), 0.05);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.70, 0.82), fr); roughnessFactor = mix(roughnessFactor, 0.72, fr); metalnessFactor *= 1.0 - fr;
  float run = exp(-pow(abs(((czK == 0 ? vC.y : vOP.y) - uGlint.w) * 5.0), 2.0));
  float rimL = pow(abs(1.0 - saturate(abs(dot(normal, normalize(vViewPosition))))), 2.0);
  float fl = dot(normal, vec3(-0.40, 0.38, 0.835)) * 0.5 + 0.5;
  czE += diffuseColor.rgb * (1.0 - 0.45 * metalnessFactor) * uBFillColor * (uBFill * fl * fl * 0.34) + rimL * rimL * vec3(0.16, 0.20, 0.30) * (0.12 + diffuseColor.rgb);
  czE += vec3(7.0, 1.3, 0.12) * smoothstep(0.07, 0.0, czGone) * step(0.001, czDis);
  czE += uGlint.rgb * run * (0.35 + rimL) + vec3(1.0, 0.85, 0.65) * uFlash * (0.25 + 1.6 * rimL);
}
`;

function makeMaterial(cut) {
  const uniforms = {
    uCut: { value: 99 }, uCrack: { value: 0 },
    uHeat: { value: 0 }, uDamage: { value: 0 }, uBlood: { value: 0 }, uFrost: { value: 0.55 }, uFlash: { value: 0 },
    uCzTime: { value: 0 }, uFlicker: { value: 0 }, uLamp: { value: 1 }, uGlint: { value: new THREE.Vector4(0, 0, 0, -9) },
    // these four are swapped for the boss's own uniforms when he is there, so staff and coat sit in the same light
    uBFill: { value: 1 }, uBFillColor: { value: new THREE.Color(0xb9b4cc) }, uBDissolve: { value: 0 }, uBGold: { value: 0 },
  };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.5 });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 aC; varying vec4 vC; varying vec3 vOP;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvC = aC; vOP = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\n' + GLSL_PARS)
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + GLSL_SURFACE.replaceAll('__PIECE__', PIECE.toFixed(4)).replaceAll('__CUT__', cut.toFixed(4)))
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = czR;')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = czM;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + GLSL_NORMAL)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance = czE;');
  };
  m.customProgramCacheKey = () => 'crozier';
  return { material: m, uniforms };
}

/* ------------------------------------------------- the veil: torn linen */

const VEIL = { cols: 3, rows: 11, width: 0.19, seg: 0.076 };

function makeVeil(uniforms) {
  const strips = 2, n = strips * VEIL.cols * VEIL.rows;
  const g = new THREE.BufferGeometry(), uv = [], idx = [];
  for (let s = 0; s < strips; s++) for (let r = 0; r < VEIL.rows; r++) for (let c = 0; c < VEIL.cols; c++) {
    uv.push(c / (VEIL.cols - 1) + s * 2, r / (VEIL.rows - 1));
    if (r < VEIL.rows - 1 && c < VEIL.cols - 1) { const a = (s * VEIL.rows + r) * VEIL.cols + c, b = a + 1, d = a + VEIL.cols, e = d + 1; idx.push(a, d, b, b, d, e); }
  }
  const pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', pos); g.setAttribute('normal', nor); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHeat = uniforms.uHeat; sh.uniforms.uCzTime = uniforms.uCzTime; sh.uniforms.uDamage = uniforms.uDamage;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vVe;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvVe = uv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vVe; uniform float uHeat, uCzTime, uDamage;
float vH(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float vN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(vH(i), vH(i + vec2(1,0)), f.x), mix(vH(i + vec2(0,1)), vH(i + vec2(1,1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float st = floor(vVe.x * 0.5); vec2 q = vec2(vVe.x - st * 2.0, vVe.y);
float fray = vN(vec2(q.x * 7.0 + st * 9.0, q.y * 3.0)) * 0.6 + vN(vec2(q.x * 26.0, q.y * 7.0 + st * 5.0)) * 0.4;
float life = 1.0 - uHeat * 0.30 - uDamage * 0.10;
float edge = min(q.x, 1.0 - q.x) * 3.2 + 0.12, cut = min((life - q.y) * 2.4 + 0.10, edge + 0.55 * (1.0 - q.y));
float burn = fray * 0.62 - cut;
if (burn > 0.0) discard;
float weave = 0.86 + 0.14 * sin(q.x * 190.0) * sin(q.y * 720.0);
vec3 linen = mix(vec3(0.34, 0.29, 0.21), vec3(0.66, 0.61, 0.52), vN(q * vec2(3.0, 6.0) + st * 4.0)) * weave;
float hem = step(0.055, q.x) * step(q.x, 0.13) + step(0.87, q.x) * step(q.x, 0.945);
float cr = step(abs(q.x - 0.5), 0.05) * step(abs(q.y - 0.60), 0.055) + step(abs(q.x - 0.5), 0.17) * step(abs(q.y - 0.585), 0.013);
linen = mix(linen, vec3(0.33, 0.012, 0.014), clamp(hem + cr, 0.0, 1.0) * 0.92);
linen *= 1.0 - 0.75 * smoothstep(0.35, 1.0, q.y) * vN(q * vec2(5.0, 4.0) + 8.0);
linen = mix(linen, vec3(0.012), smoothstep(-0.16, -0.02, burn) * uHeat);
diffuseColor.rgb = linen;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
totalEmissiveRadiance = vec3(4.0, 0.7, 0.06) * uHeat * smoothstep(-0.045, 0.0, burn) * (0.6 + 0.4 * sin(uCzTime * 9.0 + q.x * 20.0));`);
  };
  m.customProgramCacheKey = () => 'crozier-veil';
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.name = 'crozierVeil';

  const p = new Float32Array(n * 3), o = new Float32Array(n * 3), pin = [];
  for (let s = 0; s < strips; s++) for (let c = 0; c < VEIL.cols; c++) {
    const a = s * Math.PI * 1.08 + 0.75 + (c / (VEIL.cols - 1) - 0.5) * 1.25;
    pin.push(new THREE.Vector3(Math.sin(a) * 0.112, KNOP_Y - 0.235, Math.cos(a) * 0.112));
  }
  return { mesh, p, o, pin, strips, n, pos, nor, ready: false };
}

/* ------------------------------------------------------------- the crozier */

export function createCrozier({ quality = 'high', veil: wantVeil = true, shadows = true } = {}) {
  const k = quality === 'low' ? 0.6 : quality === 'medium' ? 0.8 : 1;
  const q = { k, seg: Math.round(22 * k), step: 0.03 / k };
  const sp = buildSpine(), g = new Geo();
  addCane(g, sp, q); addGrip(g, q); addBands(g, q); addKnop(g, q); addHolly(g, sp);
  const cut = sp.sTip + BREAK_AT;
  addCore(g, sp, cut - 0.03, 1);

  const { material, uniforms } = makeMaterial(cut);
  const object = new THREE.Group(); object.name = 'crozier';
  const mesh = new THREE.Mesh(g.build(), material); mesh.name = 'crozierBody'; mesh.castShadow = shadows; mesh.receiveShadow = shadows;
  object.add(mesh);

  const socket = (name, x, y, z) => { const o = new THREE.Object3D(); o.name = 'crozier_' + name; o.position.set(x, y, z); object.add(o); return o; };
  const crest = sp.at(sp.sHook + (Math.PI / 2 + 0.4) * HOOK_R), end = sp.at(sp.sEnd);
  const hookC = { y: crest.y - HOOK_R, z: crest.z };
  const sockets = {
    tip: socket('tip', 0, crest.y + 0.08, crest.z + 0.12),           // leading edge for trails
    point: socket('point', 0, end.y, end.z),                          // the licked point
    hook: socket('hook', 0, hookC.y, hookC.z),
    knop: socket('knop', 0, KNOP_Y - 0.1, 0),
    lantern: socket('lantern', 0, KNOP_Y + KNOP_H * 0.5, 0),
    grip: socket('grip', 0, 0, 0), grip2: socket('grip2', 0, 0.62, 0),
    butt: socket('butt', 0, -1.5, 0),
    bell: socket('bell', 0, crest.y - 0.1, crest.z),
  };

  const bell = buildBell(q), bellMesh = new THREE.Mesh(bell.geometry, material);
  bellMesh.position.copy(sockets.bell.position); bellMesh.name = 'crozierBell';
  object.add(bellMesh);

  // the point, when it has come off: not a child of the staff, whoever breaks it puts it where it lands
  const pc = buildPiece(sp, q), piece = new THREE.Mesh(pc.geometry, material);
  piece.visible = false; piece.castShadow = shadows; piece.receiveShadow = shadows; piece.name = 'crozierPoint';

  const veil = wantVeil ? makeVeil(uniforms) : null;
  if (veil) object.add(veil.mesh);

  // world capsules are computed by the caller: transform a and b with object.matrixWorld
  const V = (o) => o.position.toArray();
  const hit = [
    { name: 'shaft', a: [0, 0.8, 0], b: [0, KNOP_Y, 0], r: 0.16 },
    { name: 'knop', a: [0, KNOP_Y - 0.05, 0], b: [0, NECK_Y, 0], r: 0.26 },
    { name: 'hook', a: [0, hookC.y - 0.1, hookC.z - 0.3], b: [0, crest.y, crest.z], r: 0.38 },
    { name: 'point', a: [0, hookC.y, sp.at(sp.sTip).z], b: V(sockets.point), r: 0.2 },
    { name: 'butt', a: [0, -1.0, 0], b: [0, -1.5, 0], r: 0.2 },
  ];

  const target = { heat: 0, damage: 0, blood: 0, frost: 0.55, lamp: 1 };
  const cur = { ...target };
  const rate = { heat: 1.6, damage: 3, blood: 5, frost: 0.8, lamp: 1.8 };
  const gl = { t: 9, color: new THREE.Vector3(1, 1, 1), dur: 0.34 };
  const GLINT = { white: [9, 9.5, 11], red: [14, 1.2, 0.6], gold: [12, 7, 2] };

  const inv = new THREE.Matrix4(), qw = new THREE.Quaternion(), qi = new THREE.Quaternion();
  const pv = new THREE.Vector3(), pvOld = new THREE.Vector3(), b0 = new THREE.Vector3(), b1 = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), dir = new THREE.Vector3();
  const DOWN = new THREE.Vector3(0, -1, 0), loc = new THREE.Vector3(), axA = new THREE.Vector3(), axB = new THREE.Vector3();
  const pvVeil = new THREE.Vector3();
  let started = false, time = 0, flash = 0, veilDt = 0, veilTick = 0, pend = 0, hOld = 1 / 120;

  const api = {
    object, mesh, bellMesh, material, uniforms, sockets, hit, bellSpeed: 0,
    piece, pieceCenter: pc.center, pieceDown: pc.tipDown, CUT: cut, END: sp.sEnd + 0.1,
    /** 0..1 how far the crack has gone. */
    crack(k) { uniforms.uCrack.value = k; },
    /** Where the cane ends: CUT = broken, END = whole. */
    cutAt(s) { uniforms.uCut.value = s; },
    veil: veil && veil.mesh, HOOK_CENTER: [0, hookC.y, hookC.z],

    set(s) {
      for (const n in target) if (s[n] !== undefined) target[n] = Math.min(1, Math.max(0, s[n]));
      if (s.flash !== undefined) flash = Math.max(flash, s.flash);
      if (s.now) Object.assign(cur, target);
      return api;
    },
    get look() { return target; },
    /** Something struck it: the bell jumps. dir = world direction, k = strength. */
    knock(dir, k = 1) { const a = Math.random() * TAU, q = 0.022 * k; b1.x -= (dir?.x || 0) * 0.03 * k + Math.cos(a) * q; b1.z -= (dir?.z || 0) * 0.03 * k + Math.sin(a) * q; },
    glint(kind = 'white') { const c = GLINT[kind] || GLINT.white; gl.color.set(c[0], c[1], c[2]); gl.t = 0; },
    reset() { Object.assign(target, { heat: 0, damage: 0, blood: 0, frost: 0.55, lamp: 1 }); Object.assign(cur, target); flash = 0; gl.t = 9; started = false; if (veil) veil.ready = false; },

    // n random world positions on the bright stripes (more of them near the hook)
    emitters(n = 1, out = []) {
      object.updateWorldMatrix(true, false);
      for (let i = 0; i < n; i++) {
        const s = mix(0.85, Math.min(sp.sEnd - 0.1, uniforms.uCut.value - 0.05), Math.pow(Math.random(), 0.6));
        const h = (0.5 + Math.random() * 0.4) - s / PITCH, a = h * TAU, r = caneRadius(s, sp) * 1.02, p = sp.at(s);
        const v = out[i] || (out[i] = new THREE.Vector3());
        v.set(Math.cos(a) * r, p.y + p.s * Math.sin(a) * r, p.z - p.c * Math.sin(a) * r).applyMatrix4(object.matrixWorld);
      }
      out.length = n;
      return out;
    },

    update(dt, state = {}) {
      dt = Math.min(0.05, Math.max(0, dt || 0));
      time += dt;
      for (const n in target) cur[n] += (target[n] - cur[n]) * (1 - Math.exp(-dt * rate[n]));
      flash *= Math.exp(-dt * 9);
      uniforms.uHeat.value = cur.heat; uniforms.uDamage.value = cur.damage; uniforms.uBlood.value = cur.blood; uniforms.uFrost.value = cur.frost; uniforms.uLamp.value = cur.lamp; uniforms.uFlash.value = flash;
      uniforms.uCzTime.value = time;
      uniforms.uFlicker.value = 0.5 + 0.28 * Math.sin(time * 11.3) * Math.sin(time * 4.7 + 1) + 0.22 * Math.sin(time * 23.1 + 2 * Math.sin(time * 3));
      gl.t += dt;
      const gt = gl.t / gl.dur, ga = gt < 1 ? Math.sin(Math.PI * Math.min(1, gt)) : 0;
      uniforms.uGlint.value.set(gl.color.x * ga, gl.color.y * ga, gl.color.z * ga, mix(0.3, 4.6, gt * gt * (3 - 2 * gt)));

      object.updateWorldMatrix(true, false);
      const mw = object.matrixWorld;
      sockets.bell.getWorldPosition(pv);
      qw.setFromRotationMatrix(mw); qi.copy(qw).invert();
      const jump = pvOld.distanceToSquared(pv) > 6.25;
      if (!started || jump) { pvOld.copy(pv); b0.copy(pv).addScaledVector(DOWN, bell.length); b1.copy(b0); if (veil) veil.ready = false; started = true; }
      pend += dt;
      if (pend >= 0.003) {                                 // in a hit freeze time crawls: cloth and bell wait for it to go on
        // the bell: a point mass on a short chain, hanging in the world while the staff moves
        const step = pend, h = step / 2, damp = Math.exp(-h * 3.6); let ring = 0, k = damp * Math.min(4, Math.max(0.1, h / hOld)); pend = 0; hOld = h;
        for (let i = 0; i < 2; i++) {
          tmp.subVectors(b0, b1).multiplyScalar(k); k = damp; b1.copy(b0);
          b0.add(tmp); b0.y -= 9.81 * 2.6 * h * h;
          tmp2.lerpVectors(pvOld, pv, (i + 1) / 2);
          dir.subVectors(b0, tmp2); const l = dir.length() || 1;
          dir.multiplyScalar(1 / l); b0.copy(tmp2).addScaledVector(dir, bell.length);
          // it lives inside the hook: sideways it swings free, forwards and back it knocks against the cane
          loc.copy(dir).applyQuaternion(qi);
          const al = Math.atan2(loc.z, -loc.y), lim = 0.66 + 2.4 * smooth(0.66, 0.92, Math.abs(loc.x));
          if (Math.abs(al) > lim) {
            const a2 = al > 0 ? lim : -lim, rr = Math.hypot(loc.y, loc.z);
            loc.set(loc.x, -Math.cos(a2) * rr, Math.sin(a2) * rr); dir.copy(loc).applyQuaternion(qw);
            b0.copy(tmp2).addScaledVector(dir, bell.length);
            const hitV = b0.distanceTo(b1) / h - pv.distanceTo(pvOld) / step; ring += Math.max(0, hitV) * 0.6;
            b1.copy(b0).addScaledVector(pv, -0.5).addScaledVector(pvOld, 0.5);
          }
          ring += tmp.length() / h;
        }
        const rel = Math.max(0, ring / 2 - tmp.subVectors(pv, pvOld).length() / step * 0.75) * 0.17;
        api.bellSpeed += (Math.min(1, rel) - api.bellSpeed) * (1 - Math.exp(-step * 18));
        pvOld.copy(pv);
      }
      dir.subVectors(b0, pv).normalize().applyQuaternion(qi);
      bellMesh.quaternion.setFromUnitVectors(DOWN, dir);

      if (veil) {                                          // a calm cloth needs only every second frame
        veilDt += dt; const calm = tmp.subVectors(pv, pvVeil).lengthSq() < 0.0009 * 4;
        if (!veil.ready || (veilDt >= 0.003 && (!calm || (veilTick ^= 1)))) { stepVeil(veil, Math.min(0.045, veilDt), mw, state.wind); veilDt = 0; pvVeil.copy(pv); }
      }
    },

    dispose() { mesh.geometry.dispose(); piece.geometry.dispose(); bellMesh.geometry.dispose(); material.dispose(); if (veil) { veil.mesh.geometry.dispose(); veil.mesh.material.dispose(); } },
  };

  function stepVeil(v, dt, mw, wind) {
    const { cols, rows, width, seg } = VEIL, { p, o } = v, strip = rows * cols;
    for (let s = 0; s < v.strips; s++) for (let c = 0; c < cols; c++) {
      tmp.copy(v.pin[s * cols + c]).applyMatrix4(mw);
      const i = (s * strip + c) * 3;
      if (!v.ready) for (let r = 0; r < rows; r++) { const j = i + r * cols * 3; p[j] = o[j] = tmp.x; p[j + 1] = o[j + 1] = tmp.y - r * seg; p[j + 2] = o[j + 2] = tmp.z; }
      p[i] = o[i] = tmp.x; p[i + 1] = o[i + 1] = tmp.y; p[i + 2] = o[i + 2] = tmp.z;
    }
    v.ready = true;
    axA.set(0, 0.3, 0).applyMatrix4(mw); axB.set(0, KNOP_Y - 0.1, 0).applyMatrix4(mw);
    const ax = axB.x - axA.x, ay = axB.y - axA.y, az = axB.z - axA.z, al = ax * ax + ay * ay + az * az || 1;
    if (dt > 0) {
      const damp = Math.exp(-dt * 2.6) * Math.min(1, Math.max(0.1, dt / (v.h || dt))), g2 = 9.81 * dt * dt, d2 = dt * dt; v.h = dt;
      const wx = (wind ? wind.x : 0.9) * 2.2 * d2, wz = (wind ? wind.z : 0.35) * 2.2 * d2;
      for (let s = 0; s < v.strips; s++) for (let r = 1; r < rows; r++) {
        const row = 0.6 + 0.7 * Math.sin(time * 2.1 + r * 0.55 + s * 2.2) + 0.3 * Math.sin(time * 5.7 + r * 1.1 + s);
        for (let c = 0; c < cols; c++) {
          const i = (s * strip + r * cols + c) * 3, gust = row + 0.16 * c;
          let vx = (p[i] - o[i]) * damp, vy = (p[i + 1] - o[i + 1]) * damp, vz = (p[i + 2] - o[i + 2]) * damp;
          const vl = vx * vx + vy * vy + vz * vz; if (vl > 0.36) { const f = 0.6 / Math.sqrt(vl); vx *= f; vy *= f; vz *= f; }
          o[i] = p[i]; o[i + 1] = p[i + 1]; o[i + 2] = p[i + 2];
          p[i] += vx + wx * gust; p[i + 1] += vy - g2 + 0.35 * gust * d2; p[i + 2] += vz + wz * gust;
        }
      }
      const cw = width / (cols - 1);
      for (let it = 0; it < 3; it++) for (let s = 0; s < v.strips; s++) for (let r = 1; r < rows; r++) {
        const across = cw * (0.62 + 0.38 * Math.min(1, r / 5)), wi = r === 1 ? 0 : 0.5, wj = r === 1 ? 1 : 0.5;
        for (let c = 0; c < cols; c++) {
          const i = (s * strip + r * cols + c) * 3, u = i - cols * 3;
          let dx = p[i] - p[u], dy = p[i + 1] - p[u + 1], dz = p[i + 2] - p[u + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, f = (d - seg) / d;
          p[u] += dx * f * wi; p[u + 1] += dy * f * wi; p[u + 2] += dz * f * wi; p[i] -= dx * f * wj; p[i + 1] -= dy * f * wj; p[i + 2] -= dz * f * wj;
          if (c) {
            const l = i - 3; dx = p[i] - p[l]; dy = p[i + 1] - p[l + 1]; dz = p[i + 2] - p[l + 2]; d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6; f = (d - across) / d * 0.5;
            p[l] += dx * f; p[l + 1] += dy * f; p[l + 2] += dz * f; p[i] -= dx * f; p[i + 1] -= dy * f; p[i + 2] -= dz * f;
          }
        }
      }
      // a ribbon does not stretch: from the knot down, no point is further from the one above than its own length
      for (let s = 0; s < v.strips; s++) for (let r = 1; r < rows; r++) for (let c = 0; c < cols; c++) {
        const i = (s * strip + r * cols + c) * 3, u = i - cols * 3, dx = p[i] - p[u], dy = p[i + 1] - p[u + 1], dz = p[i + 2] - p[u + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz), f = d > seg * 1.05 ? seg * 1.05 / d - 1 : 0;
        if (f) { const x = dx * f, y = dy * f, z = dz * f; p[i] += x; p[i + 1] += y; p[i + 2] += z; o[i] += x * 0.7; o[i + 1] += y * 0.7; o[i + 2] += z * 0.7; }
      }
      for (let i = 0; i < v.n * 3; i += 3) {            // outside the shaft, above the snow
        let t = ((p[i] - axA.x) * ax + (p[i + 1] - axA.y) * ay + (p[i + 2] - axA.z) * az) / al; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const dx = p[i] - axA.x - ax * t, dy = p[i + 1] - axA.y - ay * t, dz = p[i + 2] - axA.z - az * t, d = dx * dx + dy * dy + dz * dz;
        if (d < 0.0121) { const f = 0.11 / (Math.sqrt(d) || 1e-6) - 1; p[i] += dx * f; p[i + 1] += dy * f; p[i + 2] += dz * f; }
        if (p[i + 1] < 0.03) p[i + 1] = 0.03;
      }
    }
    // back into the crozier's own space, then normals
    inv.copy(mw).invert(); const e = inv.elements, a = v.pos.array, m = v.nor.array;
    for (let i = 0; i < v.n * 3; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2];
      a[i] = e[0] * x + e[4] * y + e[8] * z + e[12]; a[i + 1] = e[1] * x + e[5] * y + e[9] * z + e[13]; a[i + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    }
    for (let s = 0; s < v.strips; s++) for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = (s * strip + r * cols + c) * 3, l = c ? i - 3 : i, rr = c < cols - 1 ? i + 3 : i, u = r ? i - cols * 3 : i, d = r < rows - 1 ? i + cols * 3 : i;
      const x1 = a[rr] - a[l], y1 = a[rr + 1] - a[l + 1], z1 = a[rr + 2] - a[l + 2], x2 = a[u] - a[d], y2 = a[u + 1] - a[d + 1], z2 = a[u + 2] - a[d + 2];
      const nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2, k = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      m[i] = nx * k; m[i + 1] = ny * k; m[i + 2] = nz * k;
    }
    v.pos.needsUpdate = true; v.nor.needsUpdate = true;
  }

  return api;
}

/* ------------------------------------------------------------ in the game */

// In his fist: hangs under the grip node of the boss rig. Out of it: stands planted in the snow, or falls like the
// two and a half hundredweight of iron it is.  G.crozier.plant({x,z,yaw,lean,depth})  .drop({vel,spin})  .hold()
export default function create(G) {
  const c = createCrozier({ quality: G.quality || 'high' });
  const { object } = c;
  camFade(c.material); if (c.veil) camFade(c.veil.material);
  object.visible = false; G.scene.add(object);

  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), m = new THREE.Matrix4(), v = new THREE.Vector3(), w = new THREE.Vector3();
  const tipNow = new THREE.Vector3(), tipOld = new THREE.Vector3(), pts = [new THREE.Vector3()], UP = new THREE.Vector3(0, 1, 0);
  let mode = 'hand', parent = null, look = 0, drip = 0, rung = 0, look2 = 0, speed = 0, placed = false;
  // the falling staff: butt and head as two heavy points joined by a rod
  const rod = { a: new THREE.Vector3(), b: new THREE.Vector3(), a0: new THREE.Vector3(), b0: new THREE.Vector3(), z: new THREE.Vector3(), len: 4.1, hits: 0, rest: false, t: 0 };
  const BUTT = -1.45, HEAD = BUTT + rod.len;

  /* ---- the point can be broken off: the reward for standing in front of it with a raised sword */
  const NEED = 7, hookMoves = ['cz_hook', 'p2_hook'];
  const MEND = 1.5, REMELT = 20;                          // seconds: at the change of phase; by itself while he burns
  let broken = false, blows = 0, grow = 0, growT = MEND, remelt = 0, told = false, patched = false;
  const fly = { on: false, t: 0, T: 1, p0: new THREE.Vector3(), v: new THREE.Vector3(), q0: new THREE.Quaternion(), q1: new THREE.Quaternion(), sp: new THREE.Quaternion(), turns: 3 };
  const AX = new THREE.Vector3(1, 0, 0);
  G.scene.add(c.piece);
  function wear(k) {
    if (broken || mode !== 'hand') return;
    blows += k; c.crack(Math.min(1, blows / NEED));
    if (blows >= NEED) snap();
  }
  function snap() {
    if (broken) return;
    broken = true; c.cutAt(c.CUT); object.updateWorldMatrix(true, false);
    const pc = c.piece; v.fromArray(c.pieceCenter).applyMatrix4(object.matrixWorld);
    pc.position.copy(v); object.getWorldQuaternion(pc.quaternion); pc.visible = true;
    // it flies past the knight's shoulder and comes down where both can see it
    const b = G.boss?.pos, p = G.player?.pos, at = v;
    let dx = (p?.x ?? 0) - (b?.x ?? 0), dz = (p?.z ?? 1) - (b?.z ?? 0); const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const side = at.x * dz - at.z * dx - ((b?.x ?? 0) * dz - (b?.z ?? 0) * dx) > 0 ? 1 : -1;
    let lx = (p?.x ?? at.x) + dz * side * 2.1 + dx * 0.6, lz = (p?.z ?? at.z) - dx * side * 2.1 + dz * 0.6;
    const rr = Math.hypot(lx, lz), max = (G.ARENA_R || 24) - 2.5; if (rr > max) { lx *= max / rr; lz *= max / rr; }
    const y1 = snowAt(lx, lz) + c.pieceDown - 0.15, T = fly.T = 0.95, f = fly;
    f.on = true; f.t = 0; f.p0.copy(at); f.q0.copy(pc.quaternion); f.v.set((lx - at.x) / T, (y1 - at.y) / T + 0.5 * 13 * T, (lz - at.z) / T);
    f.q1.setFromAxisAngle(UP, Math.atan2(dx, dz) + side * 0.7).multiply(f.sp.setFromAxisAngle(AX, 0.26)); f.turns = 3;
    const pos = at.clone();
    G.bus.emit('crozier:broken', { pos, phase: G.boss?.phase || 1 });
    G.fx?.burst?.('candy', pos, { n: 26, speed: 6 }); G.breakables?.debris?.('candy', pos, { n: 9, power: 5, spread: 0.8 });
    
    c.set({ flash: 1, damage: Math.max(0.55, c.look.damage) }); c.knock(UP, 6);
    G.hitstop?.(0.13); G.slowmo?.(0.35, 0.4); G.cam?.shake?.(0.45, 0.35); G.input?.rumble?.(0.9, 0.7, 220);
    G.list?.note?.('brokeCrook');
    const fire = (G.boss?.phase || 1) > 1;
    if (!fire || !told) speak('brokeCrook');
    if (fire) { told = true; remelt = 2.6; }              // "It melts. It mends. Watch."
  }
  let words = null, ground = null;
  const snowAt = (x, z) => { let y = 0.15; try { const h = ground?.(x, z); if (Number.isFinite(h)) y = h; const d = G.snow?.depthAt?.(x, z); if (d > 0) y -= 0.15 * Math.min(1, d); } catch { /* flat */ } return y; };
  function speak(key) { G.after?.(1.1, () => { if ((G.state || 'fight') !== 'fight') return; try { const l = words?.line?.(key, { n: 1, phase: G.boss?.phase || 1 }); if (l?.text && !G.boss?.dead) G.bus.emit('boss:say', l); } catch { /* he keeps it to himself */ } }); }
  function mend() { remelt = 0; if (!broken) { blows = 0; c.crack(0); return; } grow = 1e-4; growT = MEND; blows = 0; }
  function whole() { broken = false; blows = 0; grow = 0; growT = MEND; remelt = 0; told = false; fly.on = false; c.piece.visible = false; c.crack(0); c.cutAt(99); }
  function loosePiece(dt) {
    const alive = !G.boss?.dead;
    if (remelt > 0 && dt > 0 && alive) { remelt -= dt; if (remelt <= 0) { grow = 1e-4; growT = REMELT; } }
    if (grow > 0 && dt > 0 && alive) {                    // the melted sugar draws a new point
      const slow = growT > 5; grow = Math.min(1, grow + dt / growT);
      c.crack(0); c.cutAt(mix(c.CUT, c.END, slow ? grow : grow * grow * (3 - 2 * grow)));
      if (slow && !fly.on) c.piece.position.y -= 0.62 * dt / growT;      // while the old one goes down into the wet snow
      if (grow >= 1) { grow = 0; blows = 0; broken = false; c.cutAt(99); if (slow) c.piece.visible = false; G.bus.emit('crozier:mended', {}); }
    }
    if (!fly.on || !(dt > 0)) return;
    const f = fly, pc = c.piece; f.t = Math.min(f.T, f.t + dt); const t = f.t, k = t / f.T;
    pc.position.copy(f.p0).addScaledVector(f.v, t); pc.position.y -= 0.5 * 13 * t * t;
    pc.quaternion.copy(f.q0).slerp(f.q1, k * k * (3 - 2 * k)).multiply(f.sp.setFromAxisAngle(AX, (1 - k) * TAU * f.turns));
    if (k >= 1) {
      f.on = false; pc.quaternion.copy(f.q1);
      G.fx?.burst?.('snow', pc.position, { n: 14, speed: 2.2 });
      G.audio?.play?.('crozierPlant', { pos: pc.position, gain: 0.55, rate: 1.5 });
    }
  }
  // without the point there is nothing to pull you with
  function patchMoves() {
    let book = null; try { book = typeof G.boss?.moves === 'function' ? G.boss.moves() : G.boss?.moves; } catch { return; }
    if (!book) return;
    const find = (id) => (book.get ? book.get(id) : Array.isArray(book) ? book.find((r) => r.id === id) : book[id]);
    let n = 0;
    for (const id of hookMoves) {
      const r = find(id); if (!r?.start) continue; n++;
      if (r.start._crook) continue;
      const was = r.start.when; r.start._crook = true; r.start.when = (x) => !broken && (!was || was(x));
    }
    if (n === hookMoves.length) patched = true;
  }

  function socket() {
    const b = G.boss, r = b?.rig, bones = G.bossBody?.bones || b?.bones || r?.bones;
    const s = r?.gripR || bones?.gripR || G.bossBody?.gripR || b?.group?.getObjectByName?.('gripR') || null;
    return s && s.isObject3D ? s : null;
  }
  function toScene() {
    if (object.parent === G.scene) return;
    object.updateWorldMatrix(true, false); object.matrixWorld.decompose(object.position, object.quaternion, object.scale); object.scale.set(1, 1, 1);
    G.scene.add(object); parent = null;
  }
  const axes = (origin, y, z) => { X.crossVectors(y, z).normalize(); Z.crossVectors(X, y).normalize(); m.makeBasis(X, y, Z); object.quaternion.setFromRotationMatrix(m); object.position.copy(origin); };

  function inHand() {
    if (!parent && (look++ % 12 === 0)) {
      const s = socket();
      if (s) { parent = s; s.add(object); object.position.set(0, 0, 0); object.quaternion.identity(); object.scale.set(1, 1, 1); }
    }
    const b = G.boss;
    if (parent) { object.visible = !b?.hidden; return; }
    // no rig yet: lay the staff through the two points the fight itself uses
    const k = b?.crozier; if (!k?.base || !k?.tip) { object.visible = false; return; }
    Y.subVectors(k.tip, k.base); const l = Y.length(); if (!(l > 0.1)) { object.visible = false; return; } Y.divideScalar(l);
    Z.set(Math.sin(b.yaw || 0), 0, Math.cos(b.yaw || 0)); if (Math.abs(Z.dot(Y)) > 0.97) Z.copy(UP);
    v.copy(k.base).addScaledVector(Y, -0.3); axes(v, Y, Z); object.visible = !b.hidden;
  }

  function fall(dt) {
    const r = rod; r.t += dt; r.ya = snowAt(r.a.x, r.a.z) + 0.03; r.yb = snowAt(r.b.x, r.b.z) + 0.13;
    if (!r.rest && dt > 0) {
      const n = 3, h = dt / n;
      for (let s = 0; s < n; s++) {
        for (const [p, q] of [[r.a, r.a0], [r.b, r.b0]]) { v.subVectors(p, q); q.copy(p); p.addScaledVector(v, 0.999); p.y -= 9.81 * h * h; }
        for (let k = 0; k < 3; k++) {
          v.subVectors(r.b, r.a); const l = v.length() || 1, f = (l - r.len) / l * 0.5; r.a.addScaledVector(v, f); r.b.addScaledVector(v, -f);
          for (const [p, q, y] of [[r.a, r.a0, rod.ya], [r.b, r.b0, rod.yb]]) if (p.y < y) {
            const vy = (p.y - q.y) / h; p.y = y;
            if (vy < -2.5 && r.hits < 6) { land(p, -vy, p === r.b); r.hits++; }
            q.y = p.y + vy * h * (p === r.b ? 0.16 : 0.05); q.x += (p.x - q.x) * 0.55; q.z += (p.z - q.z) * 0.55;
          }
        }
      }
      if (r.t > 1.2 && r.a.distanceToSquared(r.a0) + r.b.distanceToSquared(r.b0) < 1e-7) r.rest = true;
    }
    Y.subVectors(r.b, r.a).normalize();
    // the hook rolls over until it lies flat
    const lie = Math.max(0, 1 - Math.abs(Y.y) * 1.6);
    if (lie > 0) { w.crossVectors(Y, UP).normalize(); if (w.dot(r.z) < 0) w.negate(); r.z.lerp(w, 1 - Math.exp(-dt * 7 * lie)); }
    v.copy(r.a).addScaledVector(Y, -BUTT); axes(v, Y, r.z);
  }
  function land(p, power, head) {
    const k = Math.min(1, power / 9);
    G.bus.emit('crozier:land', { pos: p.clone(), power: k, head });
    G.fx?.burst?.('snow', p, { n: 10 + k * 26, speed: 1.6 + k * 3 });
    G.snow?.stamp?.(p.x, p.z, head ? 0.6 : 0.3, 0.12);
    G.cam?.shake?.(0.12 + k * 0.22, 0.25);
    G.audio?.play?.(head ? 'crozierDrop' : 'crozierPlant', { pos: p, gain: 0.35 + 0.65 * k });
    c.knock(UP, 2 + k * 3);
  }

  const api = {
    ...c,
    get broken() { return broken; }, snap, mend,
    async init() {
      try { words = await import('../text.js'); } catch { /* silent */ }
      try { ground = (await import('../world/terrain.js')).groundHeight; } catch { /* flat snow */ }
      try { const B = (await import('./materials.js')).uniforms; for (const n of ['uBFill', 'uBFillColor', 'uBDissolve', 'uBGold']) if (B?.[n]) c.uniforms[n] = B[n]; } catch { /* its own values will do */ }
    },
    get bellSpeed() { return c.bellSpeed; }, get tipSpeed() { return speed; }, get mode() { return mode; }, look: c.look,
    /** Stands in the snow by itself. yaw = where the hook points. */
    plant({ x = 0, z = 0, y = 0, yaw = 0, lean = 0.1, leanYaw = yaw, depth = 0.32 } = {}) {
      toScene(); mode = 'planted';
      Y.set(Math.sin(leanYaw) * Math.sin(lean), Math.cos(lean), Math.cos(leanYaw) * Math.sin(lean)); Z.set(Math.sin(yaw), 0, Math.cos(yaw));
      v.set(x, y - depth, z).addScaledVector(Y, 1.5); axes(v, Y, Z); object.visible = true;
      return api;
    },
    /** His hand opens. vel = world velocity of the staff, spin = push on the head (world vector). */
    drop({ vel, spin } = {}) {
      if (mode === 'falling') return api;
      toScene(); object.visible = true; mode = 'falling'; object.updateMatrixWorld(true);
      const e = object.matrixWorld;
      rod.a.set(0, BUTT, 0).applyMatrix4(e); rod.b.set(0, HEAD, 0).applyMatrix4(e); rod.z.setFromMatrixColumn(e, 2).normalize();
      const h = 1 / 180, s = spin || w.setFromMatrixColumn(e, 2).setY(0).normalize().multiplyScalar(0.9);
      rod.a0.copy(rod.a).addScaledVector(vel || v.set(0, 0, 0), -h); rod.b0.copy(rod.b).addScaledVector(vel || v.set(0, 0, 0), -h).addScaledVector(s, -h);
      rod.hits = 0; rod.rest = false; rod.t = 0;
      return api;
    },
    /** Back into his fist. */
    hold() { mode = 'hand'; parent = null; look = 0; return api; },

    update(dt) {
      if (mode === 'falling') fall(dt);
      loosePiece(dt);
      if (!patched && (look2 = (look2 + 1) % 30) === 0) patchMoves();
      const t = c.look;
      if (t.blood > 0 && dt) t.blood = Math.max(0, t.blood - dt * 0.012);
      if (t.heat < 0.2 && dt) t.frost = Math.min(0.62, t.frost + dt * 0.02);
      if (t.heat > 0.4 && object.visible && dt > 0) {
        // molten sugar drips off the hook; a swing throws it
        drip += dt * (7 + Math.min(70, speed * 5.5)); let n = Math.min(6, Math.floor(drip)); drip -= Math.floor(drip);
        const P = G.fx?.P, S = G.fx?.SPR;
        for (; n > 0 && P?.burst; n--) {
          c.emitters(1, pts);
          P.burst(1, { pos: pts[0], spread: 0.02, cone: 1.2, speed: [0.05, 0.5], vel: [(tipNow.x - tipOld.x) / dt * 0.22, (tipNow.y - tipOld.y) / dt * 0.16, (tipNow.z - tipOld.z) / dt * 0.22], life: [0.45, 1.15], size: [0.018, 0.05], sizeEnd: 0.008, color: [7, 2.0, 0.28], colorEnd: [1.8, 0.16, 0.01], gravity: 9, drag: 0.5, sprite: S?.EMBER ?? 15, add: 1, stretch: 0.02, bounce: 0.18, fadeOut: 0.4 });
        }
      }
    },
    // after the skeleton: the bell and the veil need this frame's hand
    late(dt) {
      if (mode === 'hand') inHand();
      if (!object.visible) { placed = false; return; }
      c.update(dt, { wind: G.wind && Number.isFinite(G.wind.x) ? G.wind : null });
      tipOld.copy(tipNow); c.sockets.tip.getWorldPosition(tipNow);
      if (!placed) { tipOld.copy(tipNow); placed = true; }
      const s = dt > 0 ? tipNow.distanceTo(tipOld) / dt : 0; speed += ((s < 60 ? s : 0) - speed) * Math.min(1, dt * 20);
      rung -= dt;
      if (c.bellSpeed > 0.6 && rung < 0 && G.simulating && !G.bossSound?.quiet) { rung = 0.9; G.audio?.play?.('bossBells', { pos: tipNow, gain: 0.3 + 0.6 * c.bellSpeed, rate: 1.22 }); }
    },
    reset() { c.reset(); whole(); drip = 0; speed = 0; placed = false; api.hold(); if ((G.boss?.phase || 1) > 1) c.set({ heat: 1, frost: 0, now: true }); },
  };

  /* ---------------------------------------------------- it lives through the fight with him */
  const on = (n, f) => G.bus.on(n, (p) => f(p || {}));
  const row = (id) => { const mv = G.boss?.move; return mv && (!id || mv.id === id) ? mv.row || mv : null; };
  const mine = (id) => !!row(id)?.hits?.some?.((h) => h.shape === 'crozier');       // not the sack, not a thrown parcel
  // the gleam that runs up to the hook goes with the star of the tell (boss/eyes.js): gold = guard it, red = get out of the way
  on('boss:tell', (p) => { if (p.at === 'crozier' || p.at === undefined) c.glint(p.kind === 'red' ? 'red' : 'gold'); });
  on('boss:stagger', (p) => { c.knock(UP, 3); if (blows >= 3 && /deflect|clash/.test(p.by || '')) snap(); });
  on('player:deflect', (p) => { if (!mine(p.moveId)) return; const t = c.look; c.set({ flash: 1, damage: t.damage + 0.055 }); wear(p.clash ? 2 : p.heavy ? 1.4 : 1); c.knock(G.boss?.pos && G.player?.pos ? v.subVectors(G.boss.pos, G.player.pos).normalize() : UP, 3); });
  on('player:hurt', (p) => { if (mine(p.moveId)) c.set({ blood: c.look.blood + 0.34 }); });
  on('impact', (p) => {
    if (p.kind !== 'crozier') return;
    const t = c.look; c.set({ damage: t.damage + 0.018, flash: 0.25 * (p.power || 1) }); c.knock(UP, 2 + 2 * (p.power || 0.5));
    if (t.frost > 0.3 && t.heat < 0.2) { c.sockets.hook.getWorldPosition(w); G.fx?.burst?.('snow', w, { n: 8, speed: 1.2, size: 0.12 }); t.frost = 0.22; }
  });
  on('p2:dark', () => c.set({ lamp: 0.05 }));
  on('p2:ignite', () => { c.set({ heat: 1, frost: 0, lamp: 1, flash: 1 }); mend(); });
  on('boss:phase', (p) => { if (p.n > 1) { c.set({ heat: 1, frost: 0, lamp: 1 }); if (!grow) mend(); } });
  // the bell in the hook rings as the blow falls
  on('boss:active', () => { if (mode !== 'hand' || !mine()) return; c.sockets.bell.getWorldPosition(w); G.audio?.play?.('bossBellsHard', { pos: w, gain: 0.8, rate: 1.3 }); });
  // when he stops being what he was, so does it: cold iron and old enamel, and a candle that goes out
  on('kill:face', () => c.set({ heat: 0, lamp: 0.25 }));
  on('kill:letgo', () => { c.set({ lamp: 0 }); if (mode === 'hand') api.drop(); });
  on('kill:dawn', () => { if (mode === 'hand') api.drop(); c.set({ frost: 0.62 }); });
  return api;
}
