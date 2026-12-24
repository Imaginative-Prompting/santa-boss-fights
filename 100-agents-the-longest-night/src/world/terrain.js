// Shape of the untouched snow. Plain library, no THREE:  import { groundHeight } from './terrain.js'
// groundHeight(x, z) = height of the snow surface in metres (inside the arena about +0.15, the stone floor under it is y = 0).
import * as L from './layout.js';
import { sleighDrift } from './sleigh-drift.js';
import BAKED from './terrain.data.js';

export const DEPTH = 0.15;        // how deep the fresh snow lies in the arena
export const DEFORM_SIZE = 56;    // the square around the origin that remembers footprints (u = x / 56 + 0.5, v = z / 56 + 0.5)
export const TERRAIN_SIZE = 192;  // the square covered by the baked height map
export const TERRAIN_RES = 512;

const R = L.ARENA.r;

function hash(ix, iz) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise(x, z) {            // value noise, 0..1
  const ix = Math.floor(x), iz = Math.floor(z);
  let fx = x - ix, fz = z - iz;
  fx = fx * fx * fx * (fx * (fx * 6 - 15) + 10); fz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const a = hash(ix, iz), b = hash(ix + 1, iz), c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// Snow that has gathered at the foot of things: x, z, radius, height
const mounds = [];
for (const c of L.COLUMNS || []) mounds.push([c.x, c.z, c.r * 2.9, 0.42]);
for (const l of L.LAMPS || []) mounds.push([l.x, l.z, 1.0, 0.16]);
if (L.TREE) mounds.push([L.TREE.x, L.TREE.z, L.TREE.r * 1.25, 0.7]);
if (L.BELL) mounds.push([L.BELL.x, L.BELL.z, 4.2, 0.4]);

const angDist = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// Distance to the middle of the pond, bent by noise: the shore is where this is about POND.r.
const shoreDist = (x, z) => Math.hypot(x - L.POND.x, z - L.POND.z) + (noise(x * 0.9 + 60, z * 0.9 + 11) - 0.5) * 1.1;

/** 0..1: here a crust of wet snow stays frozen to the shore of the pond, whatever blows over it. */
export function shoreCrust(x, z) {
  if (!L.POND || Math.abs(x - L.POND.x) > L.POND.r + 4 || Math.abs(z - L.POND.z) > L.POND.r + 4) return 0;
  const d = shoreDist(x, z), pr = L.POND.r, real = Math.hypot(x - L.POND.x, z - L.POND.z);
  return Math.max(ss(pr - 1.0, pr - 0.2, d) * (1 - ss(pr + 0.9, pr + 1.9, d)), ss(pr + 0.2, pr + 0.6, real) * (1 - ss(pr + 1.0, pr + 1.5, real)));
}

// The toy soldier stands in the wind: snow is piled against him, highest where the wind comes from (north-west), with a long
// tail behind him. In his middle it is lowest, so he never shows more of his legs than he should.
function soldierDrift(x, z) {
  const s = L.SOLDIER; if (!s) return 0;
  const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz); if (d > 9.2) return 0;
  const side = -(dx * 0.8 + dz * 0.6) / Math.max(d, 0.001);                        // 1 = windward, -1 = lee
  const high = 0.8 + 0.55 * ss(0.6, 2.4, d) * ss(-0.2, 0.9, side);
  return high * (1 - ss(2.2, 6.4 + 2.6 * ss(0.2, 1, -side), d)) * (0.86 + 0.28 * noise(x * 0.8, z * 0.8));
}

/** The exact formula (slow). Everything else reads the baked grid below. */
export function rawHeight(x, z, near = mounds) {
  const r = Math.hypot(x, z), a = Math.atan2(x, z);
  // inside: nearly flat, soft waves you can only see in the light
  let h = DEPTH + (noise(x * 0.31 + 7, z * 0.31 - 3) - 0.5) * 0.075 + (noise(x * 0.9 + 1, z * 0.62 + 9) - 0.5) * 0.035;
  // outside: rolling drifts, higher the further you go, all combed by the same wind
  const wx = x * 0.8 + z * 0.6, wz = z * 0.8 - x * 0.6;
  const out = ss(R + 1.0, 46, r);
  const far = out === 0 && z > -R ? 0 : noise(wx * 0.045 + 31, wz * 0.09 + 17) * 0.62 + noise(wx * 0.11 + 3, wz * 0.21 + 5) * 0.28 + noise(wx * 0.3, wz * 0.55) * 0.1;
  h += out * (far * 2.1 - 0.22);
  // snow lies against both sides of the low wall
  if (L.WALL && Math.abs(r - L.WALL.r) < 7.5) {
    let open = 1;
    for (const g of L.WALL.gaps || []) open = Math.min(open, ss(g.half, g.half + 0.09, angDist(a, g.a)));
    const d = r - L.WALL.r;
    const side = d < 0 ? 1.15 : 1.9;
    h += open * Math.exp(-(d * d) / (side * side)) * (0.24 + 0.34 * noise(a * 9 + 40, 2.5)) ;
  }
  // the way in from the south stays walkable, the forecourt in the north too
  if (z > R - 3 && Math.abs(x) < 6.5) h = mix(h, 0.14 + (noise(x * 0.7, z * 0.4) - 0.5) * 0.06, (1 - ss(2.6, 6.5, Math.abs(x))) * ss(R - 3, R, z) * (1 - ss(60, 90, z)));
  if (L.FACADE && z < -R) {
    const s = L.FACADE.steps || { z0: -29, z1: -44, w: 18 };
    const inCourt = (1 - ss(L.FACADE.w * 0.5 + 2, L.FACADE.w * 0.5 + 14, Math.abs(x - L.FACADE.x))) * ss(-(R + 0.5), -(R + 4), z) ;
    h = mix(h, 0.16 + (far - 0.4) * 0.35, inCourt);
    // under the steps the snow has to stay out of sight
    h = mix(h, -0.5, (1 - ss(s.w * 0.5 - 0.9, s.w * 0.5 - 0.1, Math.abs(x - L.FACADE.x))) * ss(s.z0 - 0.5, s.z0 - 1.4, z));
  }
  for (let i = 0; i < near.length; i++) {
    const m = near[i], dx = x - m[0], dz = z - m[1], d2 = (dx * dx + dz * dz) / (m[2] * m[2]);
    if (d2 < 4) h += m[3] * Math.exp(-d2 * 2.2) * (0.75 + 0.5 * noise(x * 1.3, z * 1.3));
  }
  h += soldierDrift(x, z);
  h += sleighDrift(x, z);                                   // the storm has half buried the wreck
  // the wind keeps the pond bare: a noisy shore with a small lip
  if (L.POND && Math.abs(x - L.POND.x) < L.POND.r + 4 && Math.abs(z - L.POND.z) < L.POND.r + 4) {
    const d = shoreDist(x, z);
    const pr = L.POND.r;
    h += 0.05 * Math.exp(-((d - pr - 0.75) ** 2) / 0.32);
    h = mix(-0.09, h, ss(pr - 0.75, pr + 0.55, d));
  }
  // the edge of the baked square is flat, so nothing jumps where the map ends
  const e = Math.max(Math.abs(x), Math.abs(z));
  return mix(h, 0.7, ss(TERRAIN_SIZE * 0.5 - 14, TERRAIN_SIZE * 0.5 - 2, e));
}

// The grid is baked into terrain.data.js by `node notes/s40/bake.mjs` (one byte per height: how far it is from what its
// neighbours predict). If that file does not fit, the same heights are worked out here, which only costs time.
let grid = null;
function unpack() {
  const n = TERRAIN_RES, text = BAKED && BAKED.data ? atob(BAKED.data) : '';
  if (text.length !== n * n) return null;
  const g = new Float32Array(n * n), q = new Int32Array(n * n), step = BAKED.step, big = BAKED.big;
  let b = 0;
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) {
    const l = i ? q[k - 1] : 0, u = j ? q[k - n] : 0, c = i && j ? q[k - n - 1] : 0;
    const d = text.charCodeAt(k);
    q[k] = (d ? d - 128 : big[b++]) + (i && j ? l + u - c : l + u);
    g[k] = q[k] * step;
  }
  return g;
}

/** Float32Array RES x RES of heights, row = z, column = x. */
export function terrainGrid() {
  return grid || (grid = unpack() || computeGrid());
}

export function computeGrid() {
  const n = TERRAIN_RES, s = TERRAIN_SIZE, grid = new Float32Array(n * n);
  for (let j = 0; j < n; j++) {
    const z = ((j + 0.5) / n - 0.5) * s;
    const near = mounds.filter((m) => Math.abs(z - m[1]) < 2 * m[2]);
    for (let i = 0; i < n; i++) grid[j * n + i] = rawHeight(((i + 0.5) / n - 0.5) * s, z, near);
  }
  return grid;
}

/** Height of the untouched snow at x, z (what the ground mesh shows, without footprints). */
export function groundHeight(x, z) {
  const g = terrainGrid(), n = TERRAIN_RES;
  let u = (x / TERRAIN_SIZE + 0.5) * n - 0.5, v = (z / TERRAIN_SIZE + 0.5) * n - 0.5;
  u = Math.min(n - 1.001, Math.max(0, u)); v = Math.min(n - 1.001, Math.max(0, v));
  const i = u | 0, j = v | 0, fu = u - i, fv = v - j, k = j * n + i;
  const a = g[k], b = g[k + 1], c = g[k + n], d = g[k + n + 1];
  return a + (b - a) * fu + (c - a) * fv + (a - b - c + d) * fu * fv;
}

export default groundHeight;
