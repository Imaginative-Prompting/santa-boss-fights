// The sack: its geometry and its generated textures. Owner: sack.
// Bind space: origin = the fist that holds the neck, +Y = out of the fist, the belly hangs below. Metres.
import * as THREE from 'three';

export const TAU = Math.PI * 2;
export const ARC = 3.3;                 // metres of cloth from the bottom to the rim
export const BELLY_R = 0.92;
export const REST_L = 1.25;             // fist to the middle of the belly
export const BONE_Y = [0.25, -0.12, -0.62, -1.25, -1.9];   // rim, neck, shoulder, belly, bottom
export const BELL_BONE = 5;             // bones 5, 6, 7 = the three bells
export const BELL_AT = [0.5, 2.7, 4.6]; // angles around the neck
export const BELL_PIVOT = { y: -0.27, r: 0.20, yOpen: -0.20, rOpen: 0.86 };

// v (0 bottom, 1 rim), height, radius. Tied shut, and held wide open.
const CLOSED = [
  [0.00, -2.06, 0.00], [0.05, -2.045, 0.32], [0.12, -1.95, 0.62], [0.22, -1.70, 0.85], [0.34, -1.34, 0.92],
  [0.46, -1.01, 0.83], [0.57, -0.75, 0.63], [0.67, -0.53, 0.39], [0.75, -0.36, 0.215], [0.80, -0.24, 0.15],
  [0.86, -0.02, 0.135], [0.91, 0.13, 0.17], [0.96, 0.27, 0.26], [1.00, 0.37, 0.34],
];
const OPEN = [
  [0.00, -2.06, 0.00], [0.05, -2.045, 0.32], [0.12, -1.95, 0.62], [0.22, -1.70, 0.85], [0.34, -1.34, 0.92],
  [0.46, -1.02, 0.88], [0.57, -0.76, 0.82], [0.67, -0.52, 0.78], [0.75, -0.34, 0.77], [0.80, -0.22, 0.78],
  [0.86, -0.08, 0.81], [0.91, 0.04, 0.85], [0.96, 0.11, 0.92], [1.00, 0.07, 1.00],
];

function profile(table, v, out) {
  let i = 0;
  while (i < table.length - 2 && v > table[i + 1][0]) i++;
  const a = table[Math.max(0, i - 1)], b = table[i], c = table[i + 1], d = table[Math.min(table.length - 1, i + 2)];
  const h = c[0] - b[0], t = (v - b[0]) / h, t2 = t * t, t3 = t2 * t;
  for (let k = 1; k <= 2; k++) {
    const m0 = (c[k] - a[k]) / (c[0] - a[0] || 1) * h, m1 = (d[k] - b[k]) / (d[0] - b[0] || 1) * h;
    out[k - 1] = (2 * t3 - 3 * t2 + 1) * b[k] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * c[k] + (t3 - t2) * m1;
  }
  if (out[1] < 0) out[1] = 0;
  return out;
}

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------------------------------------------------------------- geometry

export function buildGeometry(quality = 'high') {
  const NU = quality === 'low' ? 88 : 132, NV = quality === 'low' ? 60 : 92;
  const P = [], N = [], UV = [], OD = [], ON = [], SK = [], SI = [], SW = [], IX = [], LO = [];      // LO = the few triangles that throw its shadow

  // A closed-around grid. at(u, v, open, out) writes a point; meta(u, v) gives [kind, ao, uvx, uvy, bones[4], weights[4]].
  function grid(nu, nv, at, meta, su = 0, sv = 0) {
    const base = P.length / 3, row = nu + 1, count = row * (nv + 1);
    const A = new Float32Array(count * 3), B = new Float32Array(count * 3), t = [0, 0, 0];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const o = (j * row + i) * 3;
      at((i % nu) / nu, j / nv, 0, t); A[o] = t[0]; A[o + 1] = t[1]; A[o + 2] = t[2];
      at((i % nu) / nu, j / nv, 1, t); B[o] = t[0]; B[o + 1] = t[1]; B[o + 2] = t[2];
    }
    const nrm = (S, i, j, out) => {
      const l = ((i - 1 + nu) % nu), r = (i + 1) % nu, d = Math.max(0, j - 1), up = Math.min(nv, j + 1);
      const a = (j * row + l) * 3, b = (j * row + r) * 3, c = (d * row + (i % nu)) * 3, e = (up * row + (i % nu)) * 3;
      const ux = S[b] - S[a], uy = S[b + 1] - S[a + 1], uz = S[b + 2] - S[a + 2];
      const vx = S[e] - S[c], vy = S[e + 1] - S[c + 1], vz = S[e + 2] - S[c + 2];
      let x = vy * uz - vz * uy, y = vz * ux - vx * uz, z = vx * uy - vy * ux;
      const len = Math.hypot(x, y, z);
      if (len < 1e-9) { x = 0; y = j === 0 ? -1 : 1; z = 0; } else { x /= len; y /= len; z /= len; }
      out[0] = x; out[1] = y; out[2] = z;
    };
    const n0 = [0, 0, 0], n1 = [0, 0, 0];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const o = (j * row + i) * 3;
      nrm(A, i, j, n0); nrm(B, i, j, n1);
      P.push(A[o], A[o + 1], A[o + 2]); N.push(n0[0], n0[1], n0[2]);
      OD.push(B[o] - A[o], B[o + 1] - A[o + 1], B[o + 2] - A[o + 2]); ON.push(n1[0], n1[1], n1[2]);
      const m = meta(i / nu, j / nv, A[o + 1]);
      SK.push(m[0], m[1]); UV.push(m[2], m[3]);
      SI.push(m[4][0], m[4][1], m[4][2], m[4][3]); SW.push(m[5][0], m[5][1], m[5][2], m[5][3]);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * row + i, b = a + 1, c = a + row, d = c + 1;
      IX.push(a, c, b, b, c, d);
    }
    if (su) for (let j = 0; j < nv; j += sv) for (let i = 0; i < nu; i += su) { const a = base + j * row + i, b = a + su, c = a + row * sv, d = c + su; LO.push(a, c, b, b, c, d); }
  }

  // Two nearest bones along the spine, eased.
  const bones = [0, 0, 0, 0], weights = [0, 0, 0, 0];
  function spine(y) {
    let k = 0;
    while (k < BONE_Y.length - 2 && y < BONE_Y[k + 1]) k++;
    const w = smooth(0, 1, (BONE_Y[k] - y) / (BONE_Y[k] - BONE_Y[k + 1]));
    bones[0] = k; bones[1] = k + 1; bones[2] = bones[3] = 0;
    weights[0] = 1 - w; weights[1] = w; weights[2] = weights[3] = 0;
  }

  // What is inside pushes the cloth out: [direction, how far, how wide]
  const rnd = seeded(2412), lumps = [];
  for (let i = 0; i < 20; i++) {
    const a = i * 2.39996 + rnd() * 0.6, y = -0.85 + 1.5 * (i + 0.5) / 20 + (rnd() - 0.5) * 0.2, r = Math.sqrt(Math.max(0, 1 - y * y));
    const sharp = rnd() < 0.45;
    lumps.push([Math.cos(a) * r, y, Math.sin(a) * r, sharp ? 0.10 + rnd() * 0.05 : 0.05 + rnd() * 0.06, sharp ? 26 + rnd() * 14 : 7 + rnd() * 6]);
  }
  const waves = [];
  for (let i = 0; i < 9; i++) waves.push([2 + Math.floor(rnd() * 9), (rnd() - 0.5) * 26, rnd() * TAU, 0.5 + rnd()]);

  const pleat = (th, n) => {
    const w = th + 0.21 * Math.sin(2 * th + 0.6) + 0.09 * Math.sin(5 * th + 2.1);
    return Math.abs(Math.sin(w * n * 0.5)) * 2 - 1;
  };
  const foldTied = (v) => 0.035 * smooth(0.28, 0.5, v) + 0.15 * smooth(0.48, 0.70, v) + 0.17 * smooth(0.68, 0.82, v) - 0.05 * smooth(0.9, 1, v);
  const foldOpen = (v) => 0.02 * smooth(0.28, 0.5, v) + 0.035 * smooth(0.6, 1, v);
  const pr = [0, 0], kept = new Float32Array((NU + 1) * (NV + 1));

  function bump(th, v, y, r) {
    const body = smooth(0.0, 0.10, v) * (1 - smooth(0.50, 0.70, v));
    let b = 0;
    if (body > 0) {
      let x = Math.cos(th) * r, z = Math.sin(th) * r, yy = (y + 1.3) * 1.05;
      const l = Math.hypot(x, yy, z) || 1; x /= l; yy /= l; z /= l;
      let top = 0;
      for (const q of lumps) { const d = 1 - (x * q[0] + yy * q[1] + z * q[2]); if (d * q[4] < 5) { const e = q[3] * Math.exp(-d * q[4]); top = Math.max(top, e) + 0.3 * Math.min(top, e); } }
      let w = 0;
      for (const q of waves) w += (1 - Math.abs(Math.sin(th * q[0] * 0.5 + v * q[1] + q[2]))) * q[3];
      b = body * (top + (w / 9 - 0.36) * 0.075);
    }
    return b;
  }

  // 1. the cloth
  grid(NU, NV, (u, v, open, out) => {
    const th = u * TAU;
    const at = Math.round(v * NV) * (NU + 1) + Math.round(u * NU); let b;
    if (open) { b = kept[at]; profile(OPEN, v, pr); } else { profile(CLOSED, v, pr); b = kept[at] = bump(th, v, pr[0], pr[1]); }
    const lip = smooth(0.84, 0.95, v), f = pleat(th, 15) * (1 - lip) + lip * (0.62 * Math.sin(th * 7 + 1.4 * Math.sin(th * 2)) + 0.30 * Math.sin(th * 4 + 2)), r = pr[1] * (1 + (open ? foldOpen(v) : foldTied(v)) * f) + b;
    out[0] = Math.cos(th) * r; out[1] = pr[0] + b * 0.25 + (v > 0.93 ? (0.045 * Math.sin(th * 3 + 1) + 0.03 * Math.sin(th * 7 + 4)) * (v - 0.93) * 14 : 0); out[2] = Math.sin(th) * r;
  }, (u, v, y) => {
    spine(y);
    const f = pleat((u % 1) * TAU, 15) * 0.5 + 0.5;
    const ao = 1 - smooth(0.45, 0.8, v) * (1 - smooth(0.86, 0.97, v)) * 0.75 * (1 - f) * (1 - f) - 0.45 * (1 - smooth(0.0, 0.16, v));
    return [0, ao, u, v, bones, weights];
  }, 4, 4);

  // 2. what you see through a rip (the side of the heap) or down the open mouth (its top): presents, coal
  const heap = (th, y) => 0.79 * Math.sqrt(Math.max(0, 1 - Math.pow((y + 1.42) / 0.66, 4))) * (1 + 0.05 * Math.sin(th * 5 + y * 7) + 0.05 * Math.sin(th * 3 - y * 9 + 2));
  grid(44, 12, (u, v, open, out) => {
    const th = u * TAU, y = -2.0 + v * 1.12, r = Math.max(0.12, heap(th, y));
    out[0] = Math.cos(th) * r; out[1] = y; out[2] = Math.sin(th) * r;
  }, (u, v, y) => { spine(y); return [3, 1, Math.round(TAU * 0.74 * 3.7) / 3.7 * u, y, bones, weights]; });
  grid(44, 8, (u, v, open, out) => {
    const th = u * TAU, r = (1 - v) * heap(th, -0.88);
    out[0] = Math.cos(th) * r; out[1] = -0.88 + 0.10 * (1 - (1 - v) * (1 - v)) + 0.035 * Math.sin(Math.cos(th) * r * 9) * Math.sin(Math.sin(th) * r * 8 + 1); out[2] = Math.sin(th) * r;
  }, (u, v, y) => { spine(y); const th = u * TAU, r = (1 - v) * heap(th, -0.88); return [3, 1, Math.cos(th) * r, Math.sin(th) * r, bones, weights]; });

  // 3. the rope: three turns around the neck and two loose ends
  const tube = (n, sides, path, rad, bone) => {
    const c = [0, 0, 0], d = [0, 0, 0];
    grid(sides, n, (u, v, open, out) => {
      path(v, open, c); path(Math.min(1, v + 0.004), open, d);
      if (v > 0.995) { const q = [0, 0, 0]; path(v - 0.004, open, q); d[0] = 2 * c[0] - q[0]; d[1] = 2 * c[1] - q[1]; d[2] = 2 * c[2] - q[2]; }
      let tx = d[0] - c[0], ty = d[1] - c[1], tz = d[2] - c[2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      let ax = -tz, ay = 0, az = tx; let m = Math.hypot(ax, ay, az); if (m < 1e-3) { ax = 1; ay = 0; az = 0; m = 1; } ax /= m; az /= m;
      const bx = ty * az - tz * ay, by = tz * ax - tx * az, bz = tx * ay - ty * ax, a = u * TAU, R = rad * (v < 0.02 || v > 0.98 ? 0.55 : 1);
      const ca = Math.cos(a) * R, sa = Math.sin(a) * R;
      out[0] = c[0] + ax * ca + bx * sa; out[1] = c[1] + ay * ca + by * sa; out[2] = c[2] + az * ca + bz * sa;
    }, (u, v, y) => { spine(y); return [1, 1, u, v * n * 0.5, bones, weights]; });
  };
  tube(104, 7, (t, open, o) => {
    const th = t * TAU * 3 + 0.4, y = -0.30 + t * 0.115 + Math.sin(t * 40) * 0.004;
    const r = open ? 0.835 : 0.168 + 0.05 * Math.abs(t - 0.55);
    o[0] = Math.cos(th) * r; o[1] = y + (open ? 0.06 : 0); o[2] = Math.sin(th) * r;
  }, 0.031);
  for (let k = 0; k < 2; k++) tube(18, 6, (t, open, o) => {
    const th = 0.4 + k * 0.5 + Math.sin(t * 3) * 0.10, y = -0.28 - t * (0.40 + k * 0.13);
    profile(open ? OPEN : CLOSED, 0.79 - t * (0.20 + k * 0.05), pr);
    const r = pr[1] * 1.10 + 0.055 + Math.sin(t * 9 + k) * 0.012;
    o[0] = Math.cos(th) * r; o[1] = y; o[2] = Math.sin(th) * r;
  }, 0.026 - k * 0.003);

  // 4. three iron sleigh bells on short cords
  for (let k = 0; k < 3; k++) {
    const bone = [BELL_BONE + k, 0, 0, 0], one = [1, 0, 0, 0], th = BELL_AT[k], R = 0.078 + 0.012 * k;
    const cx = Math.cos(th) * BELL_PIVOT.r, cz = Math.sin(th) * BELL_PIVOT.r;
    grid(16, 12, (u, v, open, o) => {
      const a = u * TAU, ph = v * Math.PI, belt = 1 + 0.10 * Math.exp(-Math.pow((v - 0.5) / 0.05, 2));
      o[0] = cx + Math.cos(a) * Math.sin(ph) * R * belt; o[1] = BELL_PIVOT.y - 0.19 - Math.cos(ph) * R; o[2] = cz + Math.sin(a) * Math.sin(ph) * R * belt;
    }, (u, v) => [2, 1, u, v, bone, one]);
    grid(5, 3, (u, v, open, o) => {
      const a = u * TAU, r = 0.014;
      o[0] = cx + Math.cos(a) * r; o[1] = BELL_PIVOT.y - 0.13 + v * 0.15; o[2] = cz + Math.sin(a) * r;
    }, (u, v) => [1, 1, u, v * 4, bone, one]);
  }

  const g = new THREE.BufferGeometry();
  const f32 = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
  g.setAttribute('position', f32(P, 3)); g.setAttribute('normal', f32(N, 3)); g.setAttribute('uv', f32(UV, 2));
  g.setAttribute('aOD', f32(OD, 3)); g.setAttribute('aON', f32(ON, 3)); g.setAttribute('aSk', f32(SK, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(SI), 4)); g.setAttribute('skinWeight', f32(SW, 4));
  const index = (a) => new THREE.BufferAttribute(P.length / 3 > 65535 ? new Uint32Array(a) : new Uint16Array(a), 1);
  g.setIndex(index(IX)); g.userData.shadowIndex = index(LO);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, -1, 0), 2.4);
  return g;
}

// ---------------------------------------------------------------- what presses from the inside: 8 reliefs, 4 x 2
// 0 hand, 1 hand (mirrored), 2 clawing hand, 3 screaming face, 4 a knight's helm, 5 fist + forearm, 6 corner of a present, 7 face between two hands
export function buildReliefs(T = 144) {
  const W = T * 4, H = T * 2, out = new Float32Array(W * H);
  const tile = new Float32Array(T * T), tmp = new Float32Array(T * T);
  const S = T / 2;
  // a rounded limb from a to b, sunk by z
  const limb = (ax, ay, bx, by, r1, r2, top = 1) => {
    const R = Math.max(r1, r2), x0 = Math.max(0, Math.floor((Math.min(ax, bx) - R + 1) * S)), x1 = Math.min(T - 1, Math.ceil((Math.max(ax, bx) + R + 1) * S));
    const y0 = Math.max(0, Math.floor((Math.min(ay, by) - R + 1) * S)), y1 = Math.min(T - 1, Math.ceil((Math.max(ay, by) + R + 1) * S));
    const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1e-6;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const x = i / S - 1, y = j / S - 1, t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / L));
      const r = r1 + (r2 - r1) * t, d = Math.hypot(x - ax - dx * t, y - ay - dy * t) / r;
      if (d < 1) { const h = Math.sqrt(1 - d * d) * top, o = j * T + i; tile[o] = Math.max(tile[o], h) + 0.12 * Math.min(tile[o], h); }
    }
  };
  const dent = (cx, cy, rx, ry, k) => {
    const x0 = Math.max(0, Math.floor((cx - rx * 2.5 + 1) * S)), x1 = Math.min(T - 1, Math.ceil((cx + rx * 2.5 + 1) * S)), y0 = Math.max(0, Math.floor((cy - ry * 2.5 + 1) * S)), y1 = Math.min(T - 1, Math.ceil((cy + ry * 2.5 + 1) * S));
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const x = (i / S - 1 - cx) / rx, y = (j / S - 1 - cy) / ry, d = x * x + y * y;
      if (d < 6) tile[j * T + i] -= k * Math.exp(-d);
    }
  };
  const hand = (m, x, y, s, claw, turn = 0) => {
    const c = Math.cos(turn), n = Math.sin(turn);
    const q = (a, b) => [x + (a * m * c - b * n) * s, y + (a * m * n + b * c) * s];
    const seg = (a, b, r1, r2, top) => { const p = q(a[0], a[1]), e = q(b[0], b[1]); limb(p[0], p[1], e[0], e[1], r1 * s, r2 * s, top); };
    seg([-0.16, -0.30], [0.16, -0.26], 0.25, 0.25, claw ? 0.42 : 0.62); seg([-0.14, -0.05], [0.18, -0.03], 0.22, 0.2, claw ? 0.5 : 0.66);
    seg([0.0, -0.45], [0.0, -1.1], 0.2, 0.24, claw ? 0.3 : 0.42);
    const f = [[-0.30, 0.05, -0.46, 0.62, 0.095], [-0.10, 0.12, -0.15, 0.82, 0.10], [0.10, 0.12, 0.14, 0.80, 0.10], [0.28, 0.05, 0.40, 0.60, 0.085]];
    for (const [ax, ay, bx, by, r] of f) {
      const k = claw ? 0.72 : 1, mx = ax + (bx - ax) * 0.55, my = ay + (by - ay) * 0.55 * k;
      seg([ax, ay], [mx, my], r * 1.05, r, claw ? 0.95 : 0.72); seg([mx, my], [ax + (bx - ax) * k, ay + (by - ay) * k], r, r * 0.92, claw ? 0.7 : 0.86);
      seg([ax + (bx - ax) * k, ay + (by - ay) * k], [ax + (bx - ax) * k, ay + (by - ay) * k + 0.01], r * 1.08, r * 1.08, 1);
    }
    seg([-0.28, -0.32], [-0.66, 0.0], 0.13, 0.105, 0.75); seg([-0.66, 0.0], [-0.74, 0.22], 0.105, 0.10, 0.95);
  };
  const face = (x, y, s) => {
    limb(x, y + 0.18 * s, x, y - 0.22 * s, 0.56 * s, 0.40 * s, 0.66);
    limb(x - 0.24 * s, y + 0.24 * s, x + 0.24 * s, y + 0.24 * s, 0.15 * s, 0.15 * s, 0.86);           // brow
    limb(x, y + 0.20 * s, x, y - 0.04 * s, 0.075 * s, 0.115 * s, 1.12);                               // nose
    limb(x - 0.30 * s, y - 0.02 * s, x - 0.22 * s, y - 0.14 * s, 0.14 * s, 0.12 * s, 0.86); limb(x + 0.30 * s, y - 0.02 * s, x + 0.22 * s, y - 0.14 * s, 0.14 * s, 0.12 * s, 0.86);
    limb(x - 0.10 * s, y - 0.60 * s, x + 0.10 * s, y - 0.60 * s, 0.17 * s, 0.17 * s, 0.86);           // chin
    dent(x - 0.20 * s, y + 0.09 * s, 0.12 * s, 0.085 * s, 0.62); dent(x + 0.20 * s, y + 0.09 * s, 0.12 * s, 0.085 * s, 0.62);
    dent(x, y - 0.33 * s, 0.135 * s, 0.185 * s, 0.74);                                                // the scream
  };
  const draw = [
    () => hand(1, 0.02, -0.02, 0.98, false), () => hand(-1, -0.02, -0.02, 0.98, false), () => hand(1, 0, 0.05, 1.0, true, 0.15),
    () => face(0, 0.02, 1.15),
    () => { limb(0, 0.30, 0, -0.35, 0.60, 0.50, 0.95); limb(0, 0.6, 0, -0.7, 0.07, 0.07, 1.10); limb(-0.44, 0.10, 0.44, 0.10, 0.07, 0.07, 1.06); dent(-0.24, 0.02, 0.17, 0.035, 0.75); dent(0.24, 0.02, 0.17, 0.035, 0.75); for (let i = 0; i < 4; i++) { dent(-0.24, -0.22 - i * 0.12, 0.09, 0.022, 0.4); dent(0.24, -0.22 - i * 0.12, 0.09, 0.022, 0.4); } },
    () => { limb(0, -1.2, 0, 0.0, 0.26, 0.19, 0.6); limb(-0.20, 0.22, 0.20, 0.22, 0.24, 0.23, 0.95); for (let i = 0; i < 4; i++) limb(-0.27 + i * 0.18, 0.36, -0.27 + i * 0.18, 0.37, 0.115, 0.115, 1.1); limb(-0.30, 0.02, 0.05, -0.02, 0.10, 0.10, 0.9); },
    () => { for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const x = i / S - 1, y = j / S - 1, a = Math.atan2(y, x), k = Math.cos(((a + 9.42 + 0.5) % (TAU / 3)) - TAU / 6) * Math.hypot(x, y); tile[j * T + i] = Math.max(0, 1 - k * 1.35); } },
    () => { face(0, 0.10, 0.80); hand(1, -0.60, -0.30, 0.50, false, 0.35); hand(-1, 0.60, -0.30, 0.50, false, -0.35); },
  ];
  const blur = (r) => {
    const n = 2 * r + 1;
    for (let j = 0; j < T; j++) { let s = 0; for (let i = -r; i <= r; i++) s += tile[j * T + Math.min(T - 1, Math.max(0, i))]; for (let i = 0; i < T; i++) { tmp[j * T + i] = s / n; s += tile[j * T + Math.min(T - 1, i + r + 1)] - tile[j * T + Math.max(0, i - r)]; } }
    for (let i = 0; i < T; i++) { let s = 0; for (let j = -r; j <= r; j++) s += tmp[Math.min(T - 1, Math.max(0, j)) * T + i]; for (let j = 0; j < T; j++) { tile[j * T + i] = s / n; s += tmp[Math.min(T - 1, j + r + 1) * T + i] - tmp[Math.max(0, j - r) * T + i]; } }
  };
  const sharp = new Float32Array(T * T);
  for (let k = 0; k < 8; k++) {
    tile.fill(0); draw[k]();
    for (let i = 0; i < tile.length; i++) if (tile[i] < 0) tile[i] = 0;
    blur(1); sharp.set(tile);
    blur(4); blur(3);                                                  // cloth spans the gaps between the fingers
    let top = 0.001;
    for (let i = 0; i < tile.length; i++) { tile[i] = Math.max(sharp[i] * 0.92, tile[i] * 1.02) * 0.75 + sharp[i] * 0.25; }
    blur(1);
    for (let i = 0; i < tile.length; i++) top = Math.max(top, tile[i]);
    const ox = (k % 4) * T, oy = Math.floor(k / 4) * T;
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
      const e = Math.min(i, j, T - 1 - i, T - 1 - j) / (T * 0.12);     // fade out at the border of the tile
      out[(oy + j) * W + ox + i] = tile[j * T + i] / top * smooth(0, 1, e);
    }
  }
  const half = new Uint16Array(out.length);
  for (let i = 0; i < out.length; i++) half[i] = THREE.DataUtils.toHalfFloat(out[i]);
  const tex = new THREE.DataTexture(half, W, H, THREE.RedFormat, THREE.HalfFloatType);
  tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  return tex;
}

// ---------------------------------------------------------------- burlap: r height, g brightness, b holes between the threads
export function buildWeave(S = 256) {
  const n = 32, c = S / n, d = new Uint8Array(S * S * 4), rnd = seeded(77);
  const wa = [], wb = [], ca = [], cb = [];
  for (let i = 0; i < n; i++) { wa.push(0.74 + rnd() * 0.18); wb.push(0.74 + rnd() * 0.18); ca.push(0.84 + rnd() * 0.26); cb.push(0.84 + rnd() * 0.26); }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = Math.floor(x / c), j = Math.floor(y / c), fx = ((x + 0.5) / c - i) * 2 - 1, fy = ((y + 0.5) / c - j) * 2 - 1, over = (i + j) & 1;
    const ax = Math.abs(fx) / wa[i], ay = Math.abs(fy) / wb[j];
    const warp = ax < 1 ? Math.sqrt(1 - ax * ax) * (over ? 0.62 + 0.38 * Math.cos(fy * 1.5) : 0.34) : 0;
    const weft = ay < 1 ? Math.sqrt(1 - ay * ay) * (over ? 0.34 : 0.62 + 0.38 * Math.cos(fx * 1.5)) : 0;
    const h = Math.max(warp, weft), col = (warp > weft ? ca[i] : cb[j]) * (0.86 + 0.28 * rnd()), o = (y * S + x) * 4;
    d[o] = h * 255; d[o + 1] = Math.min(255, col * (0.35 + 0.65 * h) * 175); d[o + 2] = h < 0.12 ? 255 : Math.max(0, 0.42 - h) * 260; d[o + 3] = 255;
  }
  const t = new THREE.DataTexture(d, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------- the cloth's own history: stains, seams, patches, and a stitch for each of you
export class SackPaint {
  constructor(size = 1024) {
    this.S = size;
    this.base = document.createElement('canvas'); this.base.width = this.base.height = size;
    this.canvas = document.createElement('canvas'); this.canvas.width = this.canvas.height = size;
    this.ctx = this.canvas.getContext('2d');
    const mk = document.createElement('canvas'); mk.width = mk.height = size / 2; this.mk = mk.getContext('2d'); this.mk.fillStyle = '#000'; this.mk.fillRect(0, 0, size, size); this.mk.scale(0.5, 0.5);
    this.paintBase(this.base.getContext('2d'));
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.wrapS = THREE.RepeatWrapping; this.texture.anisotropy = 8;
    this.mask = new THREE.CanvasTexture(mk); this.mask.wrapS = THREE.RepeatWrapping; this.mask.anisotropy = 4;
    this.count = -1; this.tally(0);
  }

  /** A slit that lets light out: a thin bright line in a soft one. */
  leak(path, k = 1) {
    const M = this.mk, s = this.S / 1024; M.lineJoin = 'round';
    for (const [w, g] of [[20, 26], [11, 52], [4.5, 178]]) { M.strokeStyle = `rgb(0,${Math.round(g * k)},0)`; M.lineWidth = w * s; path(); M.stroke(); }
  }

  paintBase(c) {
    const S = this.S, rnd = seeded(1206), k = S / 1024;
    // the stains are soft: painted at a quarter of the size nobody sees the difference, and it is done in a sixteenth of the time
    const soft = document.createElement('canvas'); soft.width = soft.height = S / 4;
    const m = soft.getContext('2d'); m.scale(0.25, 0.25); m.fillStyle = '#7a6143'; m.fillRect(0, 0, S, S);
    const blot = (x, y, rx, ry, col, a) => {
      for (const o of [-S, 0, S]) {
        if (x + o + rx < 0 || x + o - rx > S) continue;
        m.save(); m.translate(x + o, y); m.scale(rx, ry); const g = m.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, col); g.addColorStop(1, col.slice(0, 7) + '00');
        m.globalAlpha = a; m.fillStyle = g; m.fillRect(-1, -1, 2, 2); m.restore();
      }
    };
    for (let i = 0; i < 110; i++) blot(rnd() * S, rnd() * S, (30 + rnd() * 130) * k, (50 + rnd() * 200) * k, rnd() < 0.6 ? '#2b1e13' : '#8d7350', 0.10 + rnd() * 0.22);
    for (let i = 0; i < 9; i++) blot(rnd() * S, S * (0.52 + rnd() * 0.4), (26 + rnd() * 60) * k, (40 + rnd() * 90) * k, '#24100e', 0.55);   // old blood
    c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high'; c.drawImage(soft, 0, 0, S, S);
    let g = c.createLinearGradient(0, S, 0, S * 0.70); g.addColorStop(0, 'rgba(18,13,10,.88)'); g.addColorStop(0.5, 'rgba(24,17,12,.5)'); g.addColorStop(1, 'rgba(24,17,12,0)'); c.fillStyle = g; c.fillRect(0, 0, S, S);
    g = c.createLinearGradient(0, S * 0.34, 0, S * 0.12); g.addColorStop(0, 'rgba(20,14,10,0)'); g.addColorStop(0.7, 'rgba(20,14,10,.42)'); g.addColorStop(1, 'rgba(20,14,10,.06)'); c.fillStyle = g; c.fillRect(0, S * 0.02, S, S * 0.32);
    c.lineCap = 'round';
    const stitch = (x, y, a, len, w, col) => {
      const dx = Math.cos(a) * len / 2, dy = Math.sin(a) * len / 2;
      c.strokeStyle = 'rgba(12,8,5,.75)'; c.lineWidth = w + 3 * k; c.beginPath(); c.moveTo(x - dx + 1.5 * k, y - dy + 2 * k); c.lineTo(x + dx + 1.5 * k, y + dy + 2 * k); c.stroke();
      c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x - dx, y - dy); c.lineTo(x + dx, y + dy); c.stroke();
    };
    this.stitch = stitch;
    // seams from top to bottom
    for (let i = 0; i < 5; i++) {
      const x0 = (i + 0.1 + rnd() * 0.12) / 5 * S, w = rnd() * 6;
      const at = (y) => x0 + Math.sin(y / S * 5 + w) * 9 * k;
      c.strokeStyle = 'rgba(14,9,6,.8)'; c.lineWidth = 5 * k; c.beginPath(); for (let y = 0; y <= S; y += 16) c.lineTo(at(y), y); c.stroke();
      const M = this.mk; M.globalCompositeOperation = 'lighter'; M.strokeStyle = '#700'; M.lineWidth = 17 * k; M.beginPath(); for (let y = 0; y <= S; y += 16) M.lineTo(at(y), y); M.stroke();
      this.leak(() => { M.beginPath(); for (let y = 40 * k; y <= S * 0.94; y += 16) M.lineTo(at(y), y); });
      c.strokeStyle = 'rgba(150,124,84,.35)'; c.lineWidth = 2 * k; c.beginPath(); for (let y = 0; y <= S; y += 16) c.lineTo(at(y) + 5 * k, y); c.stroke();
      for (let y = 60 * k; y < S - 40 * k; y += (24 + rnd() * 9) * k) stitch(at(y), y, (rnd() - 0.5) * 0.5, (17 + rnd() * 6) * k, 3.4 * k, '#a08a62');
    }
    // patches from other people's clothes
    const cols = ['#4a1c1e', '#2d3444', '#7a6442', '#2b211b', '#3c3b2c', '#4a1c1e', '#59503f', '#262c3b', '#6e5436'];
    for (let i = 0; i < 11; i++) {
      const x = ((i * 0.381 + 0.06) % 1) * S, y = S * (1 - (0.20 + ((i * 0.618) % 1) * 0.42)), w = (62 + rnd() * 62) * k, h = (100 + rnd() * 100) * k, a = (rnd() - 0.5) * 0.7, pts = [];
      for (const [px, py] of [[-1, -1], [0, -1.05], [1, -1], [1.04, 0], [1, 1], [0, 0.97], [-1, 1], [-0.97, 0]]) pts.push([px * w / 2 * (0.9 + rnd() * 0.2), py * h / 2 * (0.9 + rnd() * 0.2)]);
      for (const o of [-S, 0, S]) {
        if (x + o < -w * 1.5 || x + o > S + w * 1.5) continue;
        c.save(); c.translate(x + o, y); c.rotate(a);
        const path = (g) => { c.beginPath(); pts.forEach((p, q) => (q ? c.lineTo(p[0] * g, p[1] * g) : c.moveTo(p[0] * g, p[1] * g))); c.closePath(); };
        c.fillStyle = 'rgba(8,5,3,.55)'; c.translate(3 * k, 5 * k); path(1.07); c.fill(); c.translate(-3 * k, -5 * k);
        c.fillStyle = cols[i % cols.length]; path(1); c.fill(); c.save(); path(1); c.clip();
        if (i % 3 === 0) { c.strokeStyle = 'rgba(190,170,130,.16)'; c.lineWidth = 5 * k; for (let q = -w; q < w; q += 20 * k) { c.beginPath(); c.moveTo(q, -h); c.lineTo(q, h); c.stroke(); } c.strokeStyle = 'rgba(0,0,0,.22)'; for (let q = -h; q < h; q += 24 * k) { c.beginPath(); c.moveTo(-w, q); c.lineTo(w, q); c.stroke(); } }
        for (let q = 0; q < 6; q++) { c.fillStyle = q % 2 ? 'rgba(0,0,0,.14)' : 'rgba(255,240,210,.05)'; c.beginPath(); c.ellipse((rnd() - 0.5) * w, (rnd() - 0.5) * h, w * 0.4 * rnd() + 8, h * 0.3 * rnd() + 8, rnd() * 3, 0, TAU); c.fill(); }
        c.restore(); c.strokeStyle = 'rgba(210,190,150,.16)'; c.lineWidth = 2 * k; path(0.97); c.stroke();
        for (let q = 0; q < pts.length; q++) {
          const p = pts[q], n = pts[(q + 1) % pts.length], len = Math.hypot(n[0] - p[0], n[1] - p[1]), m = Math.max(1, Math.round(len / (17 * k)));
          for (let s = 0; s < m; s++) { const t = (s + 0.5) / m; stitch(p[0] + (n[0] - p[0]) * t, p[1] + (n[1] - p[1]) * t, Math.atan2(n[1] - p[1], n[0] - p[0]) + 1.57 + (rnd() - 0.5) * 0.5, (13 + rnd() * 5) * k, 3 * k, '#b39b6e'); }
        }
        c.restore();
        const M = this.mk; M.save(); M.translate(x + o, y); M.rotate(a); M.globalCompositeOperation = 'source-over'; M.fillStyle = '#f00'; const edge = () => { M.beginPath(); pts.forEach((p, q) => (q ? M.lineTo(p[0], p[1]) : M.moveTo(p[0], p[1]))); M.closePath(); }; edge(); M.fill(); M.globalCompositeOperation = 'lighter'; this.leak(edge, 0.8); M.restore();
      }
    }
  }

  /** One stitched mark for every time he has beaten you. */
  tally(n) {
    n = Math.max(0, Math.min(40, n | 0));
    if (n === this.count) return;
    this.count = n;
    const c = this.ctx, S = this.S, k = S / 1024;
    c.drawImage(this.base, 0, 0);
    const rnd = seeded(5);
    for (const u of [0.10, 0.60]) for (let i = 0; i < n; i++) {        // on both sides, so one of them always shows
      const five = Math.floor(i / 5), q = i % 5, col = five % 4, row = Math.floor(five / 4);
      const x = u * S + col * 62 * k + (q < 4 ? q * 11 * k : 17 * k), y = S * 0.535 + row * 84 * k;
      this.stitchOn(c, x + (rnd() - 0.5) * 3 * k, y + (rnd() - 0.5) * 6 * k, q < 4 ? 1.57 + (rnd() - 0.5) * 0.16 : 0.62 + (rnd() - 0.5) * 0.1, q < 4 ? 54 * k : 66 * k, 5.2 * k, '#c9b489');
    }
    this.texture.needsUpdate = true;
  }

  stitchOn(c, x, y, a, len, w, col) {
    const dx = Math.cos(a) * len / 2, dy = Math.sin(a) * len / 2, k = this.S / 1024;
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(10,6,4,.85)'; c.lineWidth = w + 4 * k; c.beginPath(); c.moveTo(x - dx + 1.5 * k, y - dy + 2 * k); c.lineTo(x + dx + 1.5 * k, y + dy + 2 * k); c.stroke();
    c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x - dx, y - dy); c.lineTo(x + dx, y + dy); c.stroke();
  }
}
