// @module key=p2form order=27
// PHASE 2 OF SAINT NICHOLAS. Three things happen to the body when he swallows the coal:
//   ANTLERS  grow out of the skull, branch by branch, and carry the candle flames that died on the tree.
//            Every flame is a piece of the life he has left: as his HP falls they go out, one by one.
//   HEARTH   the coat burns open from the breastbone down; his ribs are the grate, the coal beats behind them.
//            It blazes up while he winds up a blow, so the fire itself is the tell.
//   COAL     black shards push through the right shoulder, the back and the left forearm.
// Everything is generated here at load. 3 draw calls (+1 shadow), none at all in phase 1.
import * as THREE from 'three';
import { camFadeUniform, CAMFADE_GLSL } from '../camfade.js';
import { TUNING } from '../tuning.js';

// rest joints (notes/CONTRACTS.md 5): all rest rotations are identity, so inverse bind = translate(-rest)
const REST = {
  head: [0, 3.70, .08], chest: [0, 2.95, -.04], clavR: [-.25, 3.35, 0], upperArmR: [-.72, 3.32, -.02],
  clavL: [.25, 3.35, 0], upperArmL: [.72, 3.32, -.02], foreArmL: [1.22, 2.72, 0], foreArmR: [-1.22, 2.72, 0],
};
const SLOTS = ['head', 'chest', 'clavR', 'upperArmR', 'clavL', 'upperArmL', 'foreArmL', 'foreArmR'];
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function mulberry(a) { return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function h3(x, y, z) { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 ^ 0x5bd1e995); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let u = x - xi, v = y - yi, w = z - zi; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const l = (a, b, t) => a + (b - a) * t;
  return l(l(l(h3(xi, yi, zi), h3(xi + 1, yi, zi), u), l(h3(xi, yi + 1, zi), h3(xi + 1, yi + 1, zi), u), v),
    l(l(h3(xi, yi, zi + 1), h3(xi + 1, yi, zi + 1), u), l(h3(xi, yi + 1, zi + 1), h3(xi + 1, yi + 1, zi + 1), u), v), w) * 2 - 1;
}

// ---------------------------------------------------------------- one tileable texture for everything
// R big cracks (distance to a cell border), G soft noise, B fine cracks, A second soft noise
function makeTexture(N = 256) {
  const d = new Uint8Array(N * N * 4);
  const cellGrid = (C, seed) => { const r = mulberry(seed), p = new Float32Array(C * C * 2); for (let i = 0; i < p.length; i++) p[i] = .12 + r() * .76; return p; };
  const A = 7, B = 19, ga = cellGrid(A, 11), gb = cellGrid(B, 29);
  const edge = (u, v, C, g) => {
    const x = u * C, y = v * C, xi = Math.floor(x), yi = Math.floor(y); let f1 = 81, f2 = 81;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const ci = xi + i, cj = yi + j, cx = ci < 0 ? ci + C : ci >= C ? ci - C : ci, cy = cj < 0 ? cj + C : cj >= C ? cj - C : cj, k = (cy * C + cx) * 2;
      const dx = ci + g[k] - x, dy = cj + g[k + 1] - y, q = dx * dx + dy * dy;
      if (q < f1) { f2 = f1; f1 = q; } else if (q < f2) f2 = q;
    }
    return Math.sqrt(f2) - Math.sqrt(f1);
  };
  const lat = (P, seed) => { const r = mulberry(seed), a = new Float32Array(P * P); for (let i = 0; i < a.length; i++) a[i] = r(); return a; };
  const oct = (seed) => [4, 8, 16, 32].map((P, i) => [P, lat(P, seed + i)]);
  const o1 = oct(101), o2 = oct(211);
  const grid = [4, 8, 16, 32].map((P) => { const i0 = new Uint16Array(N), i1 = new Uint16Array(N), f = new Float64Array(N); for (let i = 0; i < N; i++) { const x = i / N * P, xi = Math.floor(x), q = x - xi; f[i] = q * q * (3 - 2 * q); i0[i] = xi % P; i1[i] = (xi + 1) % P; } return { P, i0, i1, f }; });
  const fbm = (x, y, o) => { let s = 0, w = .5, t = 0; for (let i = 0; i < 4; i++) { const { P, i0, i1, f } = grid[i], a = o[i][1], fx = f[x], fy = f[y];
    const x0 = i0[x], x1 = i1[x], y0 = i0[y] * P, y1 = i1[y] * P; s += w * ((a[y0 + x0] * (1 - fx) + a[y0 + x1] * fx) * (1 - fy) + (a[y1 + x0] * (1 - fx) + a[y1 + x1] * fx) * fy); t += w; w *= .5; } return s / t; };
  for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k += 4) {
    const u = x / N, v = y / N, n = fbm(x, y, o1), m = fbm(x, y, o2);
    const uu = (u + (n - .5) * .06 + 1) % 1, vv = (v + (m - .5) * .06 + 1) % 1;
    d[k] = 255 * clamp01(edge(uu, vv, A, ga) * 1.5); d[k + 1] = 255 * n; d[k + 2] = 255 * clamp01(edge(uu, vv, B, gb) * 1.5); d[k + 3] = 255 * m;
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------- geometry
const RAGS = 23;                                                                                       // the torn hat around the roots: hidden when the hat is gone
function bag() { return { tines: [], p: [], uv: [], c: [], k: [], b: [], idx: [], groups: [] }; }

// A bent, tapering, grooved tube. Every vertex knows the centre line behind it (c.xyz) and how far along the growth it sits (c.w),
// so the shader can let it grow out of nothing.
function tube(o, pts, rad, { s0 = 0, slot = 0, sides = 12, step = .018, groove = .1, rough = .16, flare = 0, burr = 0, broken = 0, seed = 1, capStart = false, thick = 1, id = 0 } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), L = curve.getLength(), n = Math.max(8, Math.round(L / step)), i0 = o.idx.length;
  const fr = curve.computeFrenetFrames(n, false), start = o.p.length / 3, lobes = 5 + (seed % 3);
  const radius = (u) => { const x = u * (rad.length - 1), i = Math.min(rad.length - 2, Math.floor(x)), f = x - i, g = f * f * (3 - 2 * f); return (rad[i] + (rad[i + 1] - rad[i]) * g) * thick; };
  const c = V(), q = V();
  for (let i = 0; i <= n; i++) {
    const u = i / n, s = u * L; curve.getPointAt(u, c);
    let r = radius(u); r *= 1 + flare * Math.exp(-s / .05);
    const N = fr.normals[i], B = fr.binormals[i], T = fr.tangents[i];
    const burrK = burr ? Math.exp(-Math.pow((s - burr) / .032, 2)) : 0;
    for (let j = 0; j <= sides; j++) {
      const a = (j % sides) / sides * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      const nx = N.x * ca + B.x * sa, ny = N.y * ca + B.y * sa, nz = N.z * ca + B.z * sa;
      const w = vnoise(c.x * 9 + nx * .8 + seed, c.y * 9 + ny * .8, c.z * 9 + nz * .8), w2 = vnoise(c.x * 34 + nx * 2 + seed, c.y * 34 + ny * 2, c.z * 34 + nz * 2);
      let k = 1 + groove * Math.sin(a * lobes + u * 5 + w * 2.2) * (1 - u * .7) + rough * w * .7 + rough * .55 * w2;
      k += burrK * (.55 + .45 * Math.abs(Math.sin(a * 6.5 + seed)) + .3 * w2);                       // the pearled crown at the skull
      let rr = r * k; q.set(c.x + nx * rr, c.y + ny * rr, c.z + nz * rr);
      if (broken && i === n) q.addScaledVector(T, broken * (.6 * vnoise(j * 1.7 + seed, 3.1, 7.7) + .25));  // snapped off: a ragged stump
      o.p.push(q.x, q.y, q.z); o.uv.push(j / sides * Math.max(1, Math.round(r * 9)), s * .62 + seed * .37); o.c.push(c.x, c.y, c.z, s0 + s); o.k.push(-id); o.b.push(slot);
    }
  }
  const W = sides + 1;
  for (let i = 0; i < n; i++) for (let j = 0; j < sides; j++) { const a = start + i * W + j, b = a + 1, d = a + W, e = d + 1; o.idx.push(a, b, d, b, e, d); }
  const cap = (ring, flip) => { curve.getPointAt(ring / n, c); const T = fr.tangents[ring], k = o.p.length / 3, dd = broken && !flip ? -broken * .3 : 0;
    o.p.push(c.x + T.x * dd, c.y + T.y * dd, c.z + T.z * dd); o.uv.push(.5, ring / n * L * .62); o.c.push(c.x, c.y, c.z, s0 + ring / n * L); o.k.push(-id); o.b.push(slot);
    for (let j = 0; j < sides; j++) { const a = start + ring * W + j; if (flip) o.idx.push(k, a + 1, a); else o.idx.push(k, a, a + 1); } };
  cap(n, false); if (capStart) cap(0, true);
  return { curve, L, s0, radius, start, n, W, i0, i1: o.idx.length };
}

// One antler. side = +1 his left, -1 his right. The two are brothers, not mirror images: he has been fighting with them for 1700 years.
function antler(o, side, tips, rnd) {
  const m = (x, y, z, j = .03) => V(side * (x + (rnd() - .5) * j), y + (rnd() - .5) * j, z + (rnd() - .5) * j), left = side > 0;
  const beam = tube(o, [m(.10, 4.06, .10, 0), m(.18, 4.19, .10, 0), m(.30, 4.40, .02), m(.50, 4.60, -.12), m(.78, 4.76, -.20), m(1.02, 5.02, -.17), m(1.13, 5.34, -.05), m(1.08, 5.64, .10), m(1.00, 5.80, .19)],
    [.078, .080, .070, .064, .060, .054, .044, .028, .003], { sides: 14, step: .019, groove: .085, burr: .20, seed: left ? 3 : 5, thick: 1.28 });
  const tine = (u, dirPts, rad, opt = {}) => {
    const id = o.tines.length + 1;
    const p = beam.curve.getPointAt(u), t = beam.curve.getTangentAt(u).multiplyScalar(.05), s = u * beam.L;
    const b = tube(o, [p.clone().sub(t), p.clone().add(t.multiplyScalar(.6)), ...dirPts], [Math.min(rad * 1.25, beam.radius(u) * .75), rad * 1.12, rad, rad * .8, rad * .5, opt.broken ? rad * .72 : .003], { s0: s - .05, sides: 9, thick: 1.25, step: .022, groove: .08, flare: .35, seed: opt.seed || 7, broken: opt.broken || 0, id });
    const e = dirPts[dirPts.length - 1]; tips.push({ p: e.clone(), s: b.s0 + b.L, size: opt.size || 1, broken: !!opt.broken, id }); o.tines.push({ ...b, id, side, front: opt.seed === 11 || opt.seed === 12, stump: !!opt.broken }); return b;
  };
  tips.push({ p: beam.curve.getPointAt(1), s: beam.L, size: 1.25 });
  tine(.115, [m(.33, 4.40, .22), m(.40, 4.43, .44), m(.41, 4.55, .64), m(.37, 4.76, .75)], .046, { seed: 11, size: 1.05 });                    // brow tine: points at you
  tine(.235, [m(.52, 4.56, .12), m(.64, 4.62, .32), m(.70, 4.78, .47), m(.68, 4.98, .52)], .042, { seed: 12, size: .95 });
  if (left) tine(.50, [m(1.00, 4.76, -.02), m(1.20, 4.86, .12), m(1.31, 5.05, .17), m(1.30, 5.28, .15)], .045, { seed: 13, size: 1.1 });
  else tine(.50, [m(1.00, 4.76, -.02), m(1.16, 4.82, .08), m(1.25, 4.90, .12)], .047, { seed: 14, broken: .05, size: .7 });                     // the broken one
  tine(.565, [m(.98, 4.86, -.36), m(1.09, 4.97, -.53), m(1.14, 5.17, -.62), m(1.10, 5.38, -.62)], .039, { seed: 15, size: .9 });
  tine(.34, [m(.55, 4.80, -.27), m(.53, 4.97, -.35), m(.47, 5.16, -.36)], .032, { seed: 16, size: .8 });
  tine(.745, [m(1.27, 5.40, -.13), m(1.40, 5.54, -.12), m(1.47, 5.74, -.04)], .036, { seed: 17, size: 1 });
  tine(.80, [m(1.00, 5.56, -.12), m(.90, 5.70, -.18), m(.84, 5.90, -.16)], .033, { seed: 18, size: 1 });
  if (left) tine(.885, [m(1.20, 5.68, .10), m(1.27, 5.80, .18), m(1.29, 5.93, .24)], .024, { seed: 19, size: .8 });
  // the hat (and the skin under it) torn outward around the root: short curled, burnt rags
  const root = beam.curve.getPointAt(.055), up = beam.curve.getTangentAt(.055), x = V(1, 0, 0).cross(up).normalize(), y = up.clone().cross(x);
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2 + rnd() * .5, d = x.clone().multiplyScalar(Math.cos(a)).addScaledVector(y, Math.sin(a)), l = .05 + rnd() * .055;
    const p0 = root.clone().addScaledVector(d, .055).addScaledVector(up, -.05);
    tube(o, [p0, p0.clone().addScaledVector(d, .035).addScaledVector(up, .045), p0.clone().addScaledVector(d, .06 + l * .7).addScaledVector(up, .06 + l * .4), p0.clone().addScaledVector(d, .085 + l).addScaledVector(up, .035 + l * .1)], [.022, .026, .017, .003], { s0: .02, id: RAGS, sides: 4, step: .03, groove: 0, rough: .5, seed: 30 + i });
  }
  return beam;
}

// A lump of coal that grew like a crystal: flat facets, sharp ridge. Not indexed, so the facets stay hard.
function shard(o, base, dir, len, r, slot, delay, rnd, kind = 1) {
  const up = dir.clone().normalize(), x = (Math.abs(up.y) < .9 ? V(0, 1, 0) : V(1, 0, 0)).cross(up).normalize(), y = up.clone().cross(x), n = 5 + Math.floor(rnd() * 2);
  const ring = (h, k, off) => { const a = []; for (let i = 0; i < n; i++) { const t = (i + off + (rnd() - .5) * .5) / n * Math.PI * 2, q = r * k * (.72 + rnd() * .5); a.push(base.clone().addScaledVector(up, len * (h + (rnd() - .5) * .09)).addScaledVector(x, Math.cos(t) * q).addScaledVector(y, Math.sin(t) * q)); } return a; };
  const R = [ring(-.05, .9, 0), ring(.28, 1, .1), ring(.64, .74, .25), ring(.88, .36, .3)], apex = base.clone().addScaledVector(up, len).addScaledVector(x, (rnd() - .5) * r * .4);
  const tri = (a, b, c) => { for (const v of [a, b, c]) { const h = v.clone().sub(base).dot(up) / len; o.p.push(v.x, v.y, v.z);
    const ax = Math.abs(up.y) > .6 ? v.x + v.z : v.z * .8 + v.x * .6; o.uv.push(ax * 1.1 + slot * .3, (v.y + v.z * .5) * 1.1); o.c.push(base.x, base.y, base.z, delay); o.k.push(kind + clamp01(h) * .9); o.b.push(slot); o.idx.push(o.p.length / 3 - 1); } };
  for (let l = 0; l < 3; l++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; tri(R[l][i], R[l][j], R[l + 1][i]); tri(R[l][j], R[l + 1][j], R[l + 1][i]); }
  for (let i = 0; i < n; i++) tri(R[3][i], R[3][(i + 1) % n], apex);
}

function buildBody(rnd, reachOf) {
  const o = bag(), tips = [];
  const beams = [antler(o, 1, tips, rnd), antler(o, -1, tips, rnd)];
  const tubeEnd = o.p.length / 3, idxEnd = o.idx.length;
  const S = (n) => SLOTS.indexOf(n), hot = [];
  const cluster = (slot, c, axis, spread, count, lens, rads, reach, d0, d1) => {
    const ax = V(...axis).normalize();
    for (let i = 0; i < count; i++) {
      const f = i / count, d = ax.clone().add(V((rnd() - .5) * spread, (rnd() - .5) * spread, (rnd() - .5) * spread)).normalize();
      const L = lens[0] + (lens[1] - lens[0]) * Math.pow(rnd(), 1.4) * (1 - f * .45), r = rads[0] + (rads[1] - rads[0]) * rnd();
      const cv = V(...c), far = reachOf ? reachOf(cv, d) : 0, base = far > .05 ? cv.addScaledVector(d, Math.max(.05, far - .07 - r * .5)) : cv.add(V(d.x * reach[0], d.y * reach[1], d.z * reach[2]));
      shard(o, base, d.clone().add(V((rnd() - .5) * .5, .22 + rnd() * .25, (rnd() - .5) * .5)), L, r, S(slot), d0 + (d1 - d0) * rnd(), rnd);
      if (i % 4 === 0) hot.push({ p: base.clone().addScaledVector(d, L * .55), slot: S(slot) });
    }
  };
  cluster('upperArmR', [-.66, 3.30, -.02], [-.55, 1, -.10], .55, 3, [.62, .82], [.105, .135], [.26, .28, .27], 0, .25);                     // the big ones: his new silhouette
  cluster('upperArmR', [-.70, 3.28, -.02], [-.6, 1, -.05], 1.5, 15, [.26, .58], [.055, .10], [.26, .28, .27], .1, .75);
  cluster('clavR', [-.42, 3.40, -.10], [-.1, 1, -.55], 1.1, 9, [.22, .50], [.05, .095], [.20, .20, .26], .15, .9);
  cluster('chest', [0, 3.22, -.18], [0, .45, -1], 1.3, 13, [.22, .52], [.05, .10], [.42, .26, .34], .3, 1);
  cluster('clavL', [.45, 3.38, -.12], [.3, 1, -.5], 1.0, 6, [.12, .27], [.03, .06], [.18, .19, .24], .4, 1);
  for (let i = 0; i < 11; i++) {                                                                     // along the back of the left forearm: a gauntlet of coal
    const f = .10 + i / 11 * .74, a = V(1.22, 2.72, 0).lerp(V(1.66, 2.15, .06), f), n = V(.62, .48, -.35 + (rnd() - .5) * 1.5).normalize();
    const far = reachOf ? reachOf(a, n) : 0; shard(o, a.clone().addScaledVector(n, far > .05 ? far - .05 : .10), n.clone().add(V(-.35, .55, 0)), .17 + rnd() * .22, .040 + rnd() * .036, S('foreArmL'), .2 + rnd() * .8, rnd);
  }
  let maxS = 0; for (let i = 0; i < tubeEnd; i++) maxS = Math.max(maxS, o.c[i * 4 + 3]);
  for (let i = 0; i < tubeEnd; i++) o.c[i * 4 + 3] /= maxS;
  for (const t of tips) t.s = Math.min(.985, t.s / maxS);
  const g = new THREE.BufferGeometry(), n = o.p.length / 3, si = new Uint8Array(n * 4), sw = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) { si[i * 4] = o.b[i]; sw[i * 4] = 255; }
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2));
  g.setAttribute('aC', new THREE.Float32BufferAttribute(o.c, 4)); g.setAttribute('aK', new THREE.Float32BufferAttribute(o.k, 1));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  g.setIndex(o.idx); g.computeVertexNormals();
  // heal the seam of every tube: first and last vertex of a ring share a position, so they share a normal
  const N = g.attributes.normal, seen = new Map();
  for (let i = 0; i < tubeEnd; i++) { const k = (o.p[i * 3] * 2e4 | 0) + '_' + (o.p[i * 3 + 1] * 2e4 | 0) + '_' + (o.p[i * 3 + 2] * 2e4 | 0), j = seen.get(k);
    if (j === undefined) seen.set(k, i); else { const x = N.getX(i) + N.getX(j), y = N.getY(i) + N.getY(j), z = N.getZ(i) + N.getZ(j), l = Math.hypot(x, y, z) || 1; N.setXYZ(i, x / l, y / l, z / l); N.setXYZ(j, x / l, y / l, z / l); } }
  g.boundingSphere = new THREE.Sphere(V(0, 4, 0), 4);
  // the same tines once more as loose pieces: when one snaps off, this is what lands in the snow
  for (const t of o.tines) {
    const r0 = Math.round(t.n * .42), v0 = t.start + r0 * t.W, v1 = t.start + (t.n + 1) * t.W, c = V(), a = [], nn = [], uv = [], ix = [];
    t.curve.getPointAt(.7, c); t.cut = (t.s0 + t.L * .42) / maxS; t.center = c.clone(); t.half = t.L * .27;
    for (let i = v0; i < v1; i++) { a.push(o.p[i * 3] - c.x, o.p[i * 3 + 1] - c.y, o.p[i * 3 + 2] - c.z); nn.push(N.getX(i), N.getY(i), N.getZ(i)); uv.push(o.uv[i * 2], o.uv[i * 2 + 1]); }
    for (let i = t.i0; i < t.i1; i += 3) if (o.idx[i] >= v0 && o.idx[i + 1] >= v0 && o.idx[i + 2] >= v0 && o.idx[i] < v1 && o.idx[i + 1] < v1 && o.idx[i + 2] < v1) ix.push(o.idx[i] - v0, o.idx[i + 1] - v0, o.idx[i + 2] - v0);
    const k = a.length / 3; a.push(0, 0, 0); for (let q = 0; q < 3; q++) a[k * 3 + q] = (a[q] + a[Math.floor(t.W / 2) * 3 + q]) / 2; nn.push(0, 1, 0); uv.push(0, 0); for (let j = 0; j < t.W - 1; j++) ix.push(k, j + 1, j);
    t.piece = new THREE.BufferGeometry(); t.piece.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); t.piece.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); t.piece.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); t.piece.setIndex(ix);
  }
  return { geometry: g, tips, beams, maxS, hot, tines: o.tines, tris: o.idx.length / 3, idxEnd };
}

// ---------------------------------------------------------------- shaders
const EMBER = /* glsl */`
vec3 p2ember(float h){ h=max(h,0.); return vec3(1.,.235,.035)*h*h*1.6 + vec3(1.,.30,.05)*h*.9 + vec3(1.,.72,.34)*pow(max(h-.75,0.),1.5)*5.; }`;
const GROW_PARS = /* glsl */`
attribute vec4 aC; attribute float aK; uniform float uAntler, uCoal, uSnap[24]; varying vec4 vG; varying vec2 vP2uv;`;
const GROW = /* glsl */`
float p2k, p2lim=9.; { if(aK<.5){ p2lim=uSnap[int(.5-aK)]; p2k=smoothstep(0.,.15,uAntler*1.16-aC.w)*(1.-smoothstep(p2lim-.004,p2lim+.004,aC.w)); } else { float q=clamp((uCoal*1.45-aC.w)/.42,0.,1.); float w=q-1.; p2k=q<=0.?0.:1.+2.2*w*w*w+1.2*w*w; } }
vec3 transformed = mix(aC.xyz, position, p2k);
vG = vec4(aC.w, aK, uAntler<.995?uAntler*1.16-aC.w:p2lim-aC.w, position.y); vP2uv = uv;`;

function bodyMaterial(U, tex) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .7, metalness: 0, envMapIntensity: .8 });
  m.name = 'p2form'; m.customProgramCacheKey = () => 'p2form-body';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U, { uTex: { value: tex } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + GROW_PARS).replace('#include <begin_vertex>', GROW);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vG; varying vec2 vP2uv; uniform sampler2D uTex; uniform float uT,uHeat,uFlare,uAntler,uAsh,uBeat,uStump; vec4 p2t; float p2coal;\n' + EMBER)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        p2t = texture2D(uTex, vP2uv); p2coal = step(.5, vG.y);
        if(uAsh>0. && p2t.g*.6+p2t.b*.4 < uAsh*1.05-.03) discard;
        vec3 bone = mix(vec3(.045,.033,.026), vec3(.27,.195,.14), smoothstep(.30,.75,p2t.g)*smoothstep(.05,.45,p2t.r));
        bone = mix(bone, vec3(.36,.33,.30), smoothstep(.55,1.,vG.x)*smoothstep(.45,.7,p2t.a)*.55);           // ash-grey towards the tips
        bone *= mix(.35,1.,smoothstep(0.,.22,p2t.r));                                                          // soot sits in the cracks
        vec3 coal = mix(vec3(.010,.0095,.0105), vec3(.040,.037,.040), p2t.g);
        diffuseColor.rgb = mix(bone, coal, p2coal);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.55+.35*p2t.g, mix(.16,.62,smoothstep(.35,.7,p2t.a)), p2coal);')
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
        { vec2 dx=dFdx(vP2uv), dy=dFdy(vP2uv); float h0=min(p2t.r,.35)*1.5+p2t.g*.8+min(p2t.b,.3)*.7; vec4 ta=texture2D(uTex,vP2uv+dx), tb=texture2D(uTex,vP2uv+dy);
          float hx=min(ta.r,.35)*1.5+ta.g*.8+min(ta.b,.3)*.7-h0, hy=min(tb.r,.35)*1.5+tb.g*.8+min(tb.b,.3)*.7-h0;
          vec3 px=dFdx(-vViewPosition), py=dFdy(-vViewPosition), r1=cross(py,normal), r2=cross(normal,px); float det=dot(px,r1);
          vec3 gr=sign(det)*(hx*r1+hy*r2)*mix(.030,.016,p2coal); normal=normalize(abs(det)*normal-gr); }`)
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
        { float w=fwidth(p2t.r)+.012; float big=1.-smoothstep(.035,.105+w,p2t.r), fine=1.-smoothstep(.03,.10+w,p2t.b);
          float flow=.5+.5*sin(vG.x*17.-uT*3.1+p2t.g*6.);                                                      // heat climbs from the skull to the tips
          float breathe=.82+.18*sin(uT*1.7+vG.w*3.)+uBeat*.25;
          if(p2coal<.5){
            float root=exp(-vG.x*7.5)*(.35+.65*smoothstep(.5,1.,uAntler)), k=uHeat*breathe*(1.+uFlare*.40*smoothstep(.3,1.,uAntler));
            float where=smoothstep(.40,.66,p2t.a+root*.30+uFlare*.04-.05*uAsh);                                 // only some cracks go deep enough to glow
            float h=big*where*(.40+.60*flow*flow+root*.55)+fine*where*(.06+.22*flow*root+uFlare*.10)+root*.16*smoothstep(.35,.7,p2t.a);
            h=min(h*k,.78); h+=smoothstep(.115,.015,vG.z)*step(uAntler,.995)*1.15*(.35+.65*p2t.g); h+=smoothstep(.040,.0,vG.z)*step(.995,uAntler)*uStump*(.5+.5*p2t.g);                             // the growing end is white hot
            totalEmissiveRadiance+=p2ember(min(h,.92))*1.05;                                                     // ember, never a lamp
          } else {
            float up=clamp((vG.y-1.)/.9,0.,1.), k=uHeat*breathe*(1.+uFlare*.40);
            float h=big*(.95-up*.80)*smoothstep(.36,.60,p2t.a+.22*(1.-up))+fine*.22*(1.-up)*(1.-up)+pow(max(1.-up,0.),5.)*.60*(.4+.6*p2t.a);
            totalEmissiveRadiance+=p2ember(min(h*k,.78));
          }
        }`);
  };
  return m;
}
function depthMaterial(U) {
  const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.customProgramCacheKey = () => 'p2form-depth';
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + GROW_PARS.replace('attribute vec4 aC;', 'attribute vec4 aC;')).replace('#include <begin_vertex>', GROW.replace('vP2uv = uv;', 'vP2uv = vec2(0.);')); };
  return m;
}

// ---- flames: camera-facing cards, one draw call. They lean away from the way he moves.
const FLAME_VS = /* glsl */`
attribute vec3 iPos; attribute vec4 iA; /* size, seed, growth s, order in which they go out */ attribute vec2 iB; /* slot, kind */
uniform mat4 uSlot[8]; uniform float uAntler,uCoal,uLit,uFlare,uHeat,uT,uPuff; uniform vec3 uWind; varying vec2 vU; varying vec3 vI; varying vec3 vVP;
void main(){
  vec3 base=(uSlot[int(iB.x+.5)]*vec4(iPos,1.)).xyz;
  float grown=iB.y<.5?smoothstep(.0,.05,uAntler*1.16-iA.z-.12):smoothstep(.75,1.,uCoal);
  float lit=smoothstep(iA.w-.018,iA.w+.004,uLit);                                                              // his life, counted in candles
  float die=lit*(1.-lit)*4.;
  float fl=.86+.14*sin(uT*(9.+iA.y*5.)+iA.y*40.)+.10*sin(uT*23.*(.7+iA.y*.4)+iA.y*17.);
  float k=iA.x*grown*max(lit,0.)*min(fl+uFlare*.40+uPuff*.35+die*.5,1.5)*(.45+.55*min(uHeat,1.2))*smoothstep(0.,.25,uHeat);                          // no fire in him, no flame anywhere
  vec3 vd=normalize(cameraPosition-base), up=vec3(0.,1.,0.);
  float y=position.y; vec3 bend=uWind*(y*y)*(.65+.35*iA.y); vec3 axis=normalize(up+uWind*.9*y);
  vec3 right=normalize(cross(axis,vd)+1e-4);
  float w=.125*k, h=.33*k*(1.+length(uWind)*.10);
  vec3 p=base+vd*.02+right*position.x*w+up*(y-.17)*h/(1.+dot(uWind,uWind)*.35)+bend*h*.95;
  vU=vec2(position.x,position.y); vI=vec3(iA.y,k,uFlare+uPuff);
  vec4 vp4=viewMatrix*vec4(p,1.); vVP=vp4.xyz; gl_Position=k<.004?vec4(2.,2.,2.,1.):projectionMatrix*vp4;
}`;
const FLAME_FS = CAMFADE_GLSL + /* glsl */`
uniform sampler2D uTex; uniform float uT; varying vec2 vU; varying vec3 vI; varying vec3 vVP;
void main(){
  camFadeCut(vVP); float y=vU.y, sd=vI.x*7.3; float n=texture2D(uTex,vec2(vU.x*.10+sd,y*.22-uT*.62)).a, n2=texture2D(uTex,vec2(vU.x*.23-sd,y*.50-uT*1.15)).g;
  float x=vU.x+((n-.5)*1.5+(n2-.5)*.8)*y*(.55+.35*vI.z);
  float w=.80*pow(max(y,.0001),.42)*pow(max(1.-y,0.),.72)*1.55;
  float d=1.-abs(x)/max(w,.001); d-=(n2-.42)*y*1.15; if(d<=0.) discard;
  float body=smoothstep(0.,.42,d), core=smoothstep(.30,.95,d)*(1.-smoothstep(.30,.82,y));
  float foot=smoothstep(0.,.08,y), top=1.-smoothstep(.62,1.,y);
  vec3 c=mix(vec3(1.,.105,.010)*.60, vec3(1.,.285,.040)*1.15, smoothstep(.10,.65,d)*(1.-y*.55)); c=mix(c, vec3(1.,.56,.20)*1.9, core);
  gl_FragColor=vec4(c*body*foot*(.35+.65*top),0.);
}`;

function flameGeometry(flames) {
  const g = new THREE.InstancedBufferGeometry(), pos = [], idx = [], R = 6;
  for (let i = 0; i <= R; i++) { const y = i / R; pos.push(-1, y, 0, 1, y, 0); if (i < R) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const P = new Float32Array(flames.length * 3), A = new Float32Array(flames.length * 4), B = new Float32Array(flames.length * 2);
  flames.forEach((f, i) => { P.set([f.p.x, f.p.y, f.p.z], i * 3); A.set([f.size, f.seed, f.s, f.order], i * 4); B.set([f.slot, f.kind], i * 2); });
  g.setAttribute('iPos', new THREE.InstancedBufferAttribute(P, 3)); g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 2));
  g.instanceCount = flames.length; return g;
}

// ---- the hearth: the body's own triangles over the breastbone, lifted 6 mm, with a window ray-marched into them.
const HEARTH = { c: [0, 2.74], r: [.40, .60] };
const HEARTH_VS = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
varying vec3 vP; varying vec3 vNn; varying vec3 vVP;
void main(){
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  vP=position; vNn=normal; vec3 transformed=position+normal*.007;
  #include <skinning_vertex>
  vec4 vp4=modelViewMatrix*vec4(transformed,1.); vVP=vp4.xyz; gl_Position=projectionMatrix*vp4;
}`;
const HEARTH_FS = CAMFADE_GLSL + /* glsl */`
varying vec3 vVP; uniform sampler2D uTex; uniform float uT,uHeat,uHearth,uFlare,uBeat; uniform vec3 uCam; uniform vec4 uWin; varying vec3 vP; varying vec3 vNn;
${EMBER}
// q: x across, y up, z = depth below the skin (positive = deeper)
float ribs(vec3 q){
  float ax=abs(q.x), s=.128, y=q.y+ax*ax*1.05-.02*sin(q.x*9.); float id=floor(y/s+.5); float fy=y-id*s;
  float z=q.z-(.052-.10*ax*ax+.012*sin(id*2.3));
  float r=.0235+.006*sin(id*5.1+q.x*13.)+.004*sin(q.x*41.+id*3.);
  float d=length(vec2(fy*.92,z))-r;
  float gone=step(-.5,id)*step(id,1.5), cut=.030+.022*sin(id*3.1+1.), end=.205+.03*sin(id*4.7);                    // two ribs snapped: here the coal beat its way out
  d=mix(d,max(d,min(q.x-cut-.012*sin(fy*160.),end-q.x-.012*sin(fy*130.+2.))),gone);
  float st=length(vec2(q.x*.62+.004*sin(q.y*30.),q.z-.042))-.026-.006*sin(q.y*49.);                            // breastbone
  float u=min(d,st), h=clamp(.5+.5*(d-st)/.03,0.,1.); return mix(d,st,h)-.03*h*(1.-h);
}
const vec3 HC=vec3(.105,.045,.175);
float heart(vec3 q){ vec3 c=q-HC; float r=.138*(1.+uBeat*.10+uFlare*.07); float l=length(c*vec3(1.,.86,1.));
  return (l-r-.018*sin(c.x*29.+1.)*sin(c.y*25.)*sin(c.z*27.+2.)-.010*sin(c.x*61.)*sin(c.y*57.+1.))*.8; }
void main(){
  vec2 e=(vP.xy-uWin.xy)/uWin.zw; vec4 t0=texture2D(uTex,vP.xy*1.15), t1=texture2D(uTex,vP.xy*3.1+.3);
  float shape=length(e*vec2(1.+.35*smoothstep(-.2,1.,e.y),1.)); float jag=(t0.g-.5)*.75+(t1.a-.5)*.34+(.30-min(t0.r,.30))*.5;
  float open=uHearth*1.12-shape-jag*(.55+.45*uHearth); if(uHearth<=.001||open<-.24||vNn.z<.05) discard; camFadeCut(vVP);
  vec3 ro=vP, rd=normalize(vP-uCam); float glow=min(uHeat,1.15)*(1.+uFlare*.62+uBeat*.26);
  if(open<0.){                                                                                                // charred cloth around the hole, with the last sparks eating into it
    float k=smoothstep(-.24,-.02,open); float worm=smoothstep(.10,.0,abs(fract(t1.g*3.+uT*.10)-.5))*smoothstep(-.17,-.04,open);
    float rim=smoothstep(-.045,0.,open); vec3 c=p2ember(min(rim*.62*glow+worm*.38*glow,.80));
    gl_FragColor=vec4(c,k*.94); return;
  }
  vec3 q=vec3(ro.xy-uWin.xy,0.), d=vec3(rd.xy,-rd.z); d.z=max(d.z,.16); d=normalize(d);
  float t=0., hit=0., acc=0.; vec3 p=q;
  for(int i=0;i<26;i++){ p=q+d*t; float a=ribs(p), b=heart(p); acc+=.010/(.030+abs(b)); if(a<.0022){hit=1.;break;} if(b<.0022){hit=2.;break;} t+=max(min(a,b)*.82,.003); if(p.z>.40) break; }
  // fire at the back of the grate
  vec2 fp=q.xy+d.xy/d.z*.30; float f1=texture2D(uTex,vec2(fp.x*.75,fp.y*.42-uT*.33)).a, f2=texture2D(uTex,vec2(fp.x*1.7+.4,fp.y*.95-uT*.71)).g;
  float fire=clamp((f1*.75+f2*.55-.42)*2.4+.20-fp.y*.75,0.,1.6); vec3 col=p2ember(min((fire*fire*.46+fire*.20+.04)*glow,.98));
  if(hit>.5){
    vec2 h=vec2(.0035,0.); vec3 n; bool isRib=hit<1.5;
    if(isRib) n=normalize(vec3(ribs(p+h.xyy)-ribs(p-h.xyy),ribs(p+h.yxy)-ribs(p-h.yxy),ribs(p+h.yyx)-ribs(p-h.yyx)));
    else n=normalize(vec3(heart(p+h.xyy)-heart(p-h.xyy),heart(p+h.yxy)-heart(p-h.yxy),heart(p+h.yyx)-heart(p-h.yyx)));
    vec4 tx=texture2D(uTex,p.xy*2.6+p.z);
    if(isRib){                                                                                                 // burnt bone, lit from behind by what he swallowed
      vec3 L=HC-p; float dl=length(L); L/=dl; float back=max(dot(n,L),0.), wrap=pow(abs(1.-abs(dot(n,d))),2.);
      col=vec3(.030,.021,.017)*(.4+tx.g)+p2ember((back*.62+wrap*.55)*glow*smoothstep(.42,.06,dl)*1.25);
      col+=p2ember((1.-smoothstep(.03,.11,tx.b))*.45*glow*smoothstep(.34,.10,dl));
    } else {
      float ck=1.-smoothstep(.03,.15,tx.r), fc=1.-smoothstep(.03,.12,tx.b);
      float fr=pow(abs(1.-abs(dot(n,d))),2.); col=vec3(.012,.0105,.010)*(.5+tx.g)+p2ember(min((ck*(.80+uBeat*.55)+fc*.26*(.3+uBeat)+.03+fr*.18)*glow,1.12));
    }
    col+=p2ember(fire*.35*glow)*smoothstep(.10,.30,p.z);
  }
  col+=vec3(1.,.22,.035)*acc*.016*glow;                                                                         // light hanging in the smoke of the chest
  col*=mix(1.,.55,smoothstep(.10,.0,open)); col+=p2ember(min(smoothstep(.040,.0,open)*.58*glow,.72));                    // burning edge
  gl_FragColor=vec4(col,1.);
}`;

const isIdentity = (m) => m.elements.every((e, i) => e === (i % 5 ? 0 : 1));
function hearthGeometry(meshes) {
  const P = [], N = [], I = [], W = [], idx = [], v = V(), n = V(), [cx, cy] = HEARTH.c, [rx, ry] = [HEARTH.r[0] * 1.55, HEARTH.r[1] * 1.45];
  for (const m of meshes) {
    const g = m.geometry, p = g.attributes.position, nn = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight; if (!p || !nn || !si || !sw) continue;
    const map = new Map(), ok = new Uint8Array(p.count);
    const flat = isIdentity(m.bindMatrix);
    for (let i = 0; i < p.count; i++) { if (flat && Math.abs(p.getY(i) - cy) > ry) continue; v.fromBufferAttribute(p, i); if (!flat) v.applyMatrix4(m.bindMatrix); const x = (v.x - cx) / rx, y = (v.y - cy) / ry; ok[i] = x * x + y * y < 1 && v.z > .12 && nn.getZ(i) > -.05 ? 1 : 0; }
    const ix = g.index, T = ix ? ix.count : p.count, at = (k) => (ix ? ix.getX(k) : k);
    const add = (i) => { let j = map.get(i); if (j === undefined) { j = P.length / 3; map.set(i, j); v.fromBufferAttribute(p, i).applyMatrix4(m.bindMatrix); n.fromBufferAttribute(nn, i).normalize(); P.push(v.x, v.y, v.z); N.push(n.x, n.y, n.z); I.push(si.getX(i), si.getY(i), si.getZ(i), si.getW(i)); W.push(sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)); } return j; };
    for (let k = 0; k < T; k += 3) { const a = at(k), b = at(k + 1), c = at(k + 2); if (ok[a] && ok[b] && ok[c]) idx.push(add(a), add(b), add(c)); }
  }
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(I, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(W, 4)); g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(V(0, 3, 0), 4); return g;
}

// ---------------------------------------------------------------- the module
// how far the sculpted surface lies from c in direction d (bind pose), so the coal grows out of the coat we really have
function surfaceProbe(meshes) {
  const pts = [], v = V(); for (const m of meshes) { const p = m.geometry.attributes.position, flat = isIdentity(m.bindMatrix); for (let i = 0; i < p.count; i += 2) { if (flat && p.getY(i) <= 2) continue; v.fromBufferAttribute(p, i); if (!flat) v.applyMatrix4(m.bindMatrix); if (v.y > 2) pts.push(v.x, v.y, v.z); } }
  return (c, d) => { let best = 0; for (let i = 0; i < pts.length; i += 3) { const x = pts[i] - c.x, y = pts[i + 1] - c.y, z = pts[i + 2] - c.z, t = x * d.x + y * d.y + z * d.z; if (t > best && t < 1.1 && x * x + y * y + z * z - t * t < .0036) best = t; } return best; };
}

export function createPhase2Form({ scene, bones, bodyMeshes = null, world = scene, ground = () => .1, warmFrames = 6 } = {}) {
  bodyMeshes = (Array.isArray(bodyMeshes) ? bodyMeshes : [bodyMeshes]).filter((m) => m && m.isSkinnedMesh);
  const rnd = mulberry(1225), tex = makeTexture(256), built = buildBody(rnd, bodyMeshes.length ? surfaceProbe(bodyMeshes) : null);
  const U = { uT: { value: 0 }, uAntler: { value: 0 }, uCoal: { value: 0 }, uHeat: { value: 1 }, uHearth: { value: 0 }, uFlare: { value: 0 }, uAsh: { value: 0 }, uBeat: { value: 0 }, uLit: { value: 1.02 }, uSnap: { value: new Array(24).fill(9) }, uStump: { value: 0 }, uPuff: { value: 0 }, uWind: { value: V(0, 0, 0) }, uCam: { value: V(0, 3, 5) } };
  const get = (n) => (bones instanceof Map ? bones.get(n) : bones && bones[n]) || null;
  const slotBones = SLOTS.map((n) => get(n) || get('chest') || get('head') || new THREE.Bone());
  const inv = SLOTS.map((n) => new THREE.Matrix4().makeTranslation(-REST[n][0], -REST[n][1], -REST[n][2]));

  const body = new THREE.SkinnedMesh(built.geometry, bodyMaterial(U, tex));
  body.name = 'p2form.body'; body.castShadow = true; body.receiveShadow = false; body.frustumCulled = false; body.customDepthMaterial = depthMaterial(U);
  body.bind(new THREE.Skeleton(slotBones, inv), new THREE.Matrix4()); scene.add(body);

  // the flames: one on every tip (his life), small ones along the beams and on the coal
  const flames = [], order = built.tips.map((_, i) => i).sort((a, b) => built.tips[a].p.y - built.tips[b].p.y);              // they go out from the lowest to the highest, both sides mixed
  built.tips.forEach((t, i) => flames.push({ p: t.p, size: t.size * (t.broken ? .8 : 1), seed: rnd(), s: t.s, order: (order.indexOf(i) + 1) / (built.tips.length + 1), slot: 0, kind: 0, tip: true }));
  for (const b of built.beams) for (let u = .13; u < .9; u += .10) { const p = b.curve.getPointAt(u); p.y += b.radius(u) * .7; flames.push({ p, size: .40 + rnd() * .28, seed: rnd(), s: u * b.L / built.maxS, order: -1, slot: 0, kind: 0 }); }
  for (const h of built.hot) flames.push({ p: h.p, size: .42 + rnd() * .3, seed: rnd(), s: 0, order: -1, slot: h.slot, kind: 1 });
  // order counts down with uLit: a tip is lit while uLit > order
  const slotM = SLOTS.map(() => new THREE.Matrix4());
  const flameMesh = new THREE.Mesh(flameGeometry(flames), new THREE.ShaderMaterial({ name: 'p2form.flames', uniforms: { ...U, uTex: { value: tex }, uSlot: { value: slotM }, uCamFade: camFadeUniform }, vertexShader: FLAME_VS, fragmentShader: FLAME_FS, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide }));
  const syncSlots = () => { for (let i = 0; i < SLOTS.length; i++) slotM[i].multiplyMatrices(slotBones[i].matrixWorld, inv[i]); };
  flameMesh.onBeforeRender = () => { syncSlots(); flameMesh.material.uniformsNeedUpdate = true; };
  flameMesh.name = 'p2form.flames'; flameMesh.frustumCulled = false; flameMesh.renderOrder = 6; scene.add(flameMesh);

  let hearth = null; const mInv = new THREE.Matrix4();
  const hearthMat = new THREE.ShaderMaterial({ name: 'p2form.hearth', uniforms: { ...U, uTex: { value: tex }, uCamFade: camFadeUniform, uWin: { value: new THREE.Vector4(HEARTH.c[0], HEARTH.c[1], HEARTH.r[0], HEARTH.r[1]) } }, vertexShader: HEARTH_VS, fragmentShader: HEARTH_FS, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  /** Give me the sculpted torso (one or several SkinnedMeshes in bind pose): I cut the hearth's window out of its own triangles. */
  function attachBody(meshes) {
    meshes = (Array.isArray(meshes) ? meshes : [meshes]).filter((m) => m && m.isSkinnedMesh); if (!meshes.length) return false;
    const g = hearthGeometry(meshes); if (!g) return false;
    if (hearth) { hearth.removeFromParent(); hearth.geometry.dispose(); }
    hearth = new THREE.SkinnedMesh(g, hearthMat); hearth.name = 'p2form.hearth'; hearth.frustumCulled = false; hearth.renderOrder = 3; hearth.bind(meshes[0].skeleton, new THREE.Matrix4()); scene.add(hearth);
    hearth.onBeforeRender = (r, sc, cam) => { syncSlots(); U.uCam.value.setFromMatrixPosition(cam.matrixWorld).applyMatrix4(mInv.copy(slotM[1]).invert()); hearthMat.uniformsNeedUpdate = true; }; hearth.visible = body.visible; return true;
  }

  if (bodyMeshes.length) attachBody(bodyMeshes);
  const pieceMat = new THREE.MeshStandardMaterial({ name: 'p2form.tine', color: 0x4a382b, roughness: .8, emissive: 0xff5a14, emissiveMap: tex, emissiveIntensity: 0, bumpMap: tex, bumpScale: 1.5 });
  const loose = [0, 1, 2, 3].map((i) => { const m = new THREE.Mesh(built.tines[i].piece, pieceMat); m.name = 'p2form.tine'; m.castShadow = true; m.visible = false; m.userData = { v: V(), w: V(), on: false, rest: false, half: .2 }; world.add(m); return m; });

  // ------------------------------------------------------------ state
  const cur = { grow: 0, hearth: 0, coal: 0, heat: 1, ash: 0 }, to = { grow: 0, hearth: 0, coal: 0, heat: 1, ash: 0 }, rate = { grow: 3, hearth: 1.2, coal: 2, heat: 1.2, ash: .5 };
  let phase = 1, time = 0, seq = null, flareV = 0, flareTo = 0, litV = 1.02, litTo = 1.02, hurtV = 0, warm = warmFrames, tickOut = 0, lastLit = built.tips.length;
  let later = null; const gustV = V(0, 0, 0);
  const prevHead = V(0, 0, 0), headVel = V(0, 0, 0), tmp = V(0, 0, 0), wind = V(0, 0, 0); let hadHead = false;
  const N_TIPS = built.tips.length, snapped = [], home = flames.slice(0, N_TIPS).map((q) => q.order), iA = flameMesh.geometry.attributes.iA;
  // the eruption: three jerks, not one smooth slide (bone does not grow politely)
  const JERK = (t) => (t < .10 ? .34 * smooth(0, .10, t) : t < .30 ? .34 + .03 * (t - .10) / .2 : t < .42 ? .37 + .33 * smooth(.30, .42, t) : t < .62 ? .70 + .03 * (t - .42) / .2 : .73 + .27 * smooth(.62, .80, t));

  function flyPieces(dt) {
    if (U.uStump.value > .25) { U.uStump.value = Math.max(.25, U.uStump.value - dt * .35); }
    if (pieceMat.emissiveIntensity > .02) pieceMat.emissiveIntensity *= Math.exp(-dt * .28);
    for (const m of loose) { const q = m.userData; if (!q.on || q.rest) continue;
      q.v.y -= 13 * dt; m.position.addScaledVector(q.v, dt); const w = q.w.length(); if (w > .01) m.rotateOnWorldAxis(tmp.copy(q.w).divideScalar(w), w * dt);
      const y = ground(m.position.x, m.position.z) + .06; if (m.position.y < y) { m.position.y = y; if (Math.abs(q.v.y) > 1.4) api.onPieceLand && api.onPieceLand(m.position, Math.abs(q.v.y)); q.v.y *= -.28; q.v.x *= .45; q.v.z *= .45; q.w.multiplyScalar(.35);
        if (q.v.lengthSq() < .12) { q.rest = true; } } }
  }
  const tipWorld = (i, out) => out.copy(built.tips[i].p).applyMatrix4(slotM[0]);
  const api = {
    object: body, flames: flameMesh, get hearth() { return hearth; }, uniforms: U, tips: built.tips, attachBody,
    stats: { tris: built.tris, tips: N_TIPS, flames: flames.length },
    get grow() { return cur.grow; }, get active() { return body.visible; },
    get candlesLeft() { return lastLit; },
    set(o) { for (const k in o) if (k in cur) { cur[k] = to[k] = o[k]; seq = null; } },
    ease(o, sec = 1) { for (const k in o) if (k in to) { to[k] = o[k]; rate[k] = Math.max(.01, Math.abs(o[k] - cur[k])) / Math.max(.01, sec); } },
    /** the antlers break out: ~0.8 s, in three jerks */
    erupt() { if (!seq) seq = { t: 0, j: 0, from: cur.grow, quick: cur.grow > .08 }; to.hearth = Math.max(to.hearth, 1); },
    /** a bone spike of this length (0..1) breaks through, hot, in a tenth of a second */
    pierce(k) { if (seq || cur.grow >= k) return; rate.grow = (k - cur.grow) / .10; to.grow = k; flareV = Math.max(flareV, .7); api.onCrack && api.onCrack(0, slotM[0]); },
    burst(full) { phase = 2; to.hearth = 1; rate.hearth = full ? .9 : 2; seq = { t: full ? -1.0 : -.35, j: 0 }; },
    flare(k = 1) { flareTo = Math.max(flareTo, k); },
    setPhase(n) { phase = n; if (n >= 2) { if (cur.grow < 1 && !seq) api.burst(false); } else api.reset(); },
    extinguish(sec = 1.5) { litTo = -.05; api.ease({ heat: 0 }, sec); flareTo = 0; },
    crumble(sec = 2.4) { api.ease({ ash: 1 }, sec); },
    /** the fire leaves him: candles out, bone goes cold, then antlers and coal fall to ash and the coat closes over the hearth */
    mourn() { if (cur.grow < .01) return; api.extinguish(1.3); later = [[.75, () => api.ease({ hearth: 0 }, 1.5)], [1.15, () => api.ease({ ash: 1 }, 2.1)]]; },
    /** a breath of wind hits the flames: v = world direction, k = strength */
    gust(v, k = 1) { gustV.set(v.x || 0, 0, v.z || 0); if (gustV.lengthSq() > 1e-6) gustV.normalize(); gustV.multiplyScalar(1.5 * k); gustV.y = k; },
    reset() { phase = 1; seq = null; Object.assign(cur, { grow: 0, hearth: 0, coal: 0, heat: 1, ash: 0 }); Object.assign(to, cur); flareV = flareTo = hurtV = 0; litV = litTo = 1.02; lastLit = N_TIPS; hadHead = false; later = null; gustV.set(0, 0, 0);
      U.uSnap.value.fill(9); U.uStump.value = 0; snapped.length = 0; pieceMat.emissiveIntensity = 0; for (const m of loose) { m.visible = false; m.userData.on = false; }
      built.tips.forEach((t, i) => { flames[i].order = home[i]; iA.setW(i, home[i]); }); iA.needsUpdate = true; },
    snapped,
    /** One tine breaks off and flies (dir = world direction). front: the ones that point at you. Returns its world position or null. */
    snap(dir, front = false) {
      if (cur.grow < 1) return null; const left = built.tines.filter((t) => !t.stump && !snapped.includes(t.id)), pool = front && left.some((t) => t.front) ? left.filter((t) => t.front) : left.filter((t) => !t.front);
      if (snapped.length >= loose.length || !pool.length) return null; const t = pool[Math.floor(Math.random() * pool.length)], m = loose[snapped.length], q = m.userData;
      snapped.push(t.id); U.uSnap.value[t.id] = t.cut; U.uStump.value = 1.5; pieceMat.emissiveIntensity = 1.1;
      const i = built.tips.findIndex((x) => x.id === t.id); if (i >= 0) { flames[i].order = 9; iA.setW(i, 9); iA.needsUpdate = true; }
      m.geometry = t.piece; m.position.copy(t.center).applyMatrix4(slotM[0]); m.quaternion.setFromRotationMatrix(slotM[0]); m.visible = true; q.on = true; q.rest = false;
      q.v.set((dir && dir.x || 0) * 3.2 + (Math.random() - .5) * 2, 3.4 + Math.random() * 1.6, (dir && dir.z || 0) * 3.2 + (Math.random() - .5) * 2); q.w.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize().multiplyScalar(9 + Math.random() * 6);
      hurtV = 1; return m.position;
    },
    /** n random burning points in the world (embers, smoke) */
    emitters(n, out = []) { let k = 0; if (cur.grow > .5) for (; k < n; k++) { const i = Math.floor(Math.random() * N_TIPS); (out[k] || (out[k] = V(0, 0, 0))); tipWorld(i, out[k]); } out.length = k; return out; },
    at(x, y, z, o) { return o.set(x, y, z).applyMatrix4(slotM[0].multiplyMatrices(slotBones[0].matrixWorld, inv[0])); },      // a point given in the rest pose, carried by the head
    tipWorld, isLit: (i) => litV > flames[i].order,
    update(dt, s = {}) {
      time += dt; const t = time; U.uT.value = t % 1000;
      for (const k in cur) { const d = to[k] - cur[k], m = rate[k] * dt; cur[k] += Math.abs(d) <= m ? d : Math.sign(d) * m; }
      if (seq) { seq.t += dt; const g = seq.t <= 0 ? 0 : seq.quick ? seq.from + (1 - seq.from) * (1 - Math.pow(1 - clamp01(seq.t / .26), 3)) : JERK(seq.t), was = cur.grow; cur.grow = to.grow = Math.max(cur.grow, g);
        for (const [j, at] of seq.quick ? [[3, .0]] : [[1, .0], [2, .30], [3, .62]]) if (seq.j < j && seq.t >= at) { seq.j = j; flareV = 1.2; api.onCrack && api.onCrack(j, slotM[0]); }
        if (seq.t > (seq.quick ? .2 : .45)) { to.coal = 1; rate.coal = 1.7; }
        if (seq.t > 1.2 && was >= 1) seq = null; }
      U.uSnap.value[RAGS] = s.hatOff ? -1 : 9;
      if (later) { for (const q of later) if (q[0] > 0 && (q[0] -= dt) <= 0) q[1](); if (later.every((q) => q[0] <= 0)) later = null; }
      const shown = cur.grow > .001 || cur.hearth > .001 || cur.coal > .001 || warm > 0; if (warm > 0) warm--;                  // the first frames draw empty: shaders + texture are ready before the fight
      body.visible = flameMesh.visible = shown && cur.ash < .999; if (hearth) hearth.visible = shown && cur.ash < .999;
      flyPieces(dt); if (!shown) return;
      flareV += (flareTo - flareV) * Math.min(1, dt * (flareTo > flareV ? 9 : 2.6)); flareTo = Math.max(0, flareTo - dt * .9); hurtV = Math.max(0, hurtV - dt * 3.2);
      const beatHz = 1.05 + flareV * .9 + (1 - clamp01(litTo)) * .8, bp = s.beat !== undefined ? s.beat : (t * beatHz) % 1, beat = Math.exp(-bp * 9) + .6 * Math.exp(-Math.pow((bp - .26) * 11, 2));
      if (s.life !== undefined && to.heat > .2) { litTo = s.life > 0 ? .02 + s.life : -.05; const left = Math.max(0, Math.min(N_TIPS, Math.ceil(s.life * (N_TIPS + 1) - 1e-6) - 1));
        if (left < lastLit && cur.grow >= 1) { for (let i = 0; i < N_TIPS; i++) { const o = flames[i].order * (N_TIPS + 1); if (o > left + .5 - 1e-6 && o <= lastLit + .5) { tipWorld(i, tmp); api.onCandle && api.onCandle(tmp, left); } } } lastLit = left; }
      litV += (litTo - litV) * Math.min(1, dt * 5);
      U.uLit.value = litV; U.uAntler.value = cur.grow; U.uCoal.value = cur.coal; U.uHearth.value = cur.hearth; U.uAsh.value = cur.ash; U.uBeat.value = beat * cur.heat; U.uFlare.value = flareV; U.uPuff.value = hurtV;
      U.uHeat.value = cur.heat * (.80 + .50 * (1 - clamp01(litV)) + flareV * .15 + hurtV * .35);                                   // fewer candles, hotter bone
      syncSlots();
      tipWorld(0, tmp); if (hadHead && dt > 1e-5) { headVel.lerp(prevHead.sub(tmp).divideScalar(dt).clampLength(0, 14), Math.min(1, dt * 9)); } prevHead.copy(tmp); hadHead = true;
      wind.set(Math.sin(t * .7) * .10 + .06, 0, Math.cos(t * .53) * .08).addScaledVector(headVel, .11); if (s.wind) wind.addScaledVector(s.wind, .05); if (gustV.y > .01) { wind.x += gustV.x * gustV.y; wind.z += gustV.z * gustV.y; gustV.y *= Math.exp(-dt * 4.5); } wind.y = Math.max(-.25, Math.min(.30, wind.y)); U.uWind.value.lerp(wind.clampLength(0, 1.05), Math.min(1, dt * 10));
    },
    hurt(k = 1) { hurtV = Math.min(1, hurtV + k); },
    dispose() { body.removeFromParent(); flameMesh.removeFromParent(); hearth && hearth.removeFromParent(); },
  };
  return api;
}

export default function create(G) {
  let f = null, tries = 0, sawBeat = -99, buds = null; const d = V(0, 0, 0);
  const bonesOf = (b) => (b && ((b.rig && (b.rig.bones || b.rig.bone)) || b.bones)) || null;
  const life = () => { const b = G.boss; if (!b || !b.maxHp) return 1; const top = b.maxHp * (G.p2form && G.p2form.top || .5); return clamp01(b.hp / top); };
  function build() {
    const bones = (G.bossBody && G.bossBody.bones) || bonesOf(G.boss); if (!bones || !bones.head) return false;
    const meshes = []; const root = (G.bossBody && G.bossBody.group) || (G.boss && G.boss.group) || G.scene;
    root.traverse((o) => { if (o.isSkinnedMesh && !/p2form|beard|hair|fur|head|face|hat|cloth|crozier|sack/i.test(o.name + ' ' + (o.material && o.material.name || ''))) meshes.push(o); });
    if (!meshes.length && tries < 400) return false;                                                  // wait for the sculpted body
    f = createPhase2Form({ scene: root, bones, bodyMeshes: meshes, world: G.scene, ground: (x, z) => (G.snow?.heightAt?.(x, z) ?? .1), warmFrames: G.perf?.warmup ? 0 : 6 });      // perf.js builds the shaders in the background; drawing them here first would stop the picture
    f.onPieceLand = (p, v) => { G.fx?.burst?.('snow', p, { n: 6, speed: 1.2, size: .6 }); G.snow?.stamp?.(p.x, p.z, .22, .06); if (v > 2.5) G.audio?.play?.('hitWood', { pos: p, gain: .5, rate: .8 }); };
    f.onCrack = (j, m) => {                                                                            // each jerk throws bone, soot and sparks
      const p = V(0, 4.35, .05).applyMatrix4(m); const big = j > 0; G.fx?.burst?.('splinter', p, { n: big ? 14 : 6, speed: big ? 5 : 3, size: big ? 1 : .6 }); G.fx?.burst?.('embers', p, { n: big ? 40 : 14, speed: big ? 6 : 3, size: 1.2 }); if (big) { G.fx?.burst?.('soot', p, { n: 8, speed: 2 }); G.breakables?.debris?.('coal', p, { n: 4, power: 5, spread: 1, size: .7, heat: 1 }); }
      G.audio?.play?.('antlerCrack', { pos: p, gain: .7 + j * .1, rate: 1.12 - j * .08 }); G.cam?.shake?.(.22 + j * .06, .25);
    };
    f.onCandle = (p) => { G.fx?.burst?.('soot', p, { n: 3, speed: .5, dir: V(0, 1, 0), size: .5 }); G.fx?.burst?.('embers', p, { n: 6, speed: 1.5 }); G.audio?.play?.('candleOut', { pos: p, gain: .5 }); G.bus.emit('boss:candle', { pos: p.clone(), left: f.candlesLeft }); };
    if (G.boss && G.boss.phase >= 2) f.setPhase(2);
    return true;
  }
  const on = (n, fn) => G.bus.on(n, (e) => { if (f) try { fn(e || {}); } catch (err) { G.report && G.report('p2form', err); } });
  on('p2:start', () => { sawBeat = G.rtime; });
  on('p2:ignite', (e) => {
    sawBeat = G.rtime; const full = e.full !== false; f.ease({ hearth: 1 }, full ? 1.1 : .4); if (e.skipped) return;
    buds = full ? [[.40, .13], [.70, .27]] : [[.16, .14]];                                             // seconds after the fire, length of the spike
  });
  on('p2:antlers', () => { sawBeat = G.rtime; buds = null; f.erupt(); });
  on('p2:roar', (e) => { sawBeat = G.rtime; if (e.full !== false && !e.skipped && G.after) G.after(.65, () => f.flare(1.05)); else f.flare(1.05); });   // in the long scene his face comes first, then the fire
  on('p2:end', () => { f.ease({ grow: 1, hearth: 1, coal: 1 }, .15); });
  on('boss:phase', (e) => { if (e.n >= 2) { const at = G.rtime; const go = () => { if (f.grow < .5 && sawBeat < at - 1) f.setPhase(2); }; if (G.after) G.after(.6, go); else go(); } else f.reset(); });
  on('boss:move', (e) => { if (f.grow > .5) f.flare(.35 + Math.min(.75, (e.windup || .6) * .6)); });
  on('boss:active', () => { if (f.grow > .5) f.flare(1.05); });
  on('boss:hurt', (e) => { if (f.grow > .5) { f.hurt(e.heavy || e.crit ? 1 : .55); if (e.dir) f.gust(e.dir, e.heavy || e.crit ? .9 : .45); } });
  // his crown keeps what you did to it: a tine snaps when he rams the stone, and under heavy blows to the head
  let headHits = 0;
  const snap = (dir, front) => { const p = f.snap(dir, front); if (!p) return; G.fx?.burst?.('splinter', p, { n: 10, speed: 5, size: .8 }); G.fx?.burst?.('embers', p, { n: 26, speed: 4 }); G.audio?.play?.('antlerCrack', { pos: p, gain: .9, rate: 1.15 }); G.cam?.shake?.(.2, .2); G.bus.emit('boss:tine', { pos: p.clone(), broken: f.snapped.length }); };
  on('boss:move', (e) => { if (e.id === 'p2_gore_stuck') G.after?.(1.9, () => { const b = G.boss; if (b && !b.dead && b.move?.id === 'p2_gore_stuck') snap(d.set(-Math.sin(b.yaw), 0, -Math.cos(b.yaw)), true); }); });
  on('boss:hurt', (e) => { if (f.grow >= 1 && e.part === 'head' && (e.heavy || e.crit) && ++headHits % 2 === 0) snap(e.dir, false); });
  on('column:trap', () => snap(null, true));
  on('reset', () => { headHits = 0; });
  on('boss:stagger', () => { if (f.grow > .5) f.flare(.2); });
  on('kill:start', () => { if (f.grow > .5) f.flare(1.4); });
  on('kill:face', () => f.mourn());
  on('kill:letgo', () => { if (f.grow > .01) f.ease({ ash: 1, hearth: 0 }, .8); });
  // the crown answers what you do: a perfect answer blows the flames back, drinking in front of him makes them leap
  const away = () => { const p = G.player, b = G.boss; if (!p || !b) return d.set(0, 0, 0); return d.set(b.pos.x - p.pos.x, 0, b.pos.z - p.pos.z); };
  on('player:deflect', () => { if (f.grow > .5) f.gust(away(), 1.1); });
  on('player:perfect', () => { if (f.grow > .5) f.gust(away(), .8); });
  on('player:healstart', () => { if (f.grow > .5) f.flare(.8); });
  on('player:hurt', () => { if (f.grow > .5) f.flare(.6); });
  on('player:death', () => { if (f.grow > .5) f.flare(2); });
  on('reset', () => { buds = null; f.reset(); });
  let drip = 0; const spot = V(0, 0, 0), rise = { n: 1, speed: .5, dir: V(0, 1, 0), size: .8 }, fall = { n: 3, speed: .25, dir: V(0, -1, 0), size: 1 };
  const beatOf = () => { const mu = G.music?.now?.(); if (!mu || mu.section !== 'p2' || (G.speed ?? 1) !== 1 || !(mu.beat >= 0)) return undefined; return (mu.beat / (life() < .35 ? 1 : 2)) % 1; };
  const antlers = { pos: V(0, 4.6, 1), left: V(0, 0, 0), right: V(0, 0, 0), r: 1.05 };
  const place = () => { if (!f || !G.boss) return; f.at(0, 5.12, .22, antlers.pos); f.at(1.05, 5.2, .12, antlers.left); f.at(-1.05, 5.2, .12, antlers.right); G.boss.antlers = f.grow > .5 ? antlers : null; };
  const out = {
    top: TUNING?.boss?.phase2At || .5,                                                                                           // phase 2 starts at this share of his HP: all candles burn there
    // everything is built behind the loading screen (as soon as the sculpted body is there), so perf.warmup() can draw it once and nothing hitches at the phase change
    async init() { for (let i = 0; i < 400 && !(G.bossBody && G.bossBody.ready); i++) await new Promise((r) => setTimeout(r, 15)); if (!f) { tries = 400; build(); } }, reset() { f && f.reset(); },
    fixed() { place(); },
    late(dt) { if (buds && f) { for (const b of buds) if (b[0] > 0 && (b[0] -= dt) <= 0) f.pierce(b[1]); }
      if (!f) { if (tries++ < 600 && tries % 20 === 0) build(); return; } f.update(dt || (G.state === 'title' ? G.rdt || 0 : 0), { hatOff: !!G.bossHat?.off, beat: beatOf(), life: f.grow > .98 && !(G.boss && G.boss.dead) ? life() : undefined });
      if (f.grow > .9 && f.active && dt > 0 && G.boss?.group?.visible !== false && (drip += dt) > .11) {      // sparks climb from the tines; at the end, ash comes down
        drip = 0; const i = Math.floor(Math.random() * f.tips.length); f.tipWorld(i, spot); const ash = f.uniforms.uAsh.value;
        if (ash > .05) { spot.y -= Math.random() * .7; G.fx?.burst?.('ash', spot, fall); } else if (f.uniforms.uHeat.value > .3 && f.isLit(i)) G.fx?.burst?.('embers', spot, rise);
      } },
    get form() { return f; }, get tips() { return f ? f.tips : []; }, get candlesLeft() { return f ? f.candlesLeft : 0; },
    emitters: (n, o) => (f ? f.emitters(n, o) : []), flare: (k) => f && f.flare(k), set: (o) => f && f.set(o), burst: (full) => f && f.burst(full), extinguish: (s) => f && f.extinguish(s), crumble: (s) => f && f.crumble(s), setPhase: (n) => f && f.setPhase(n),
  };
  return out;
}
