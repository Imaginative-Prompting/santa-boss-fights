// @module key=bells order=62
// Bells, garlands and chains.
//  - fir garlands with small lights hang from crook to crook, iron chains hang from every hook
//  - all ropes are simulated (wind, shockwaves, blades); the GPU reads them from one tiny texture,
//    so every needle, link and light is a static instance
//  - four bells hang low enough to be struck by the sword; the great bell stands in its gallows in the north-west
//  - in phase 2 fire runs along the garlands and leaves them black
//
//   G.bells.toll(count, gap)   the great bell rings: now, then every `gap` seconds
//   G.bells.ring(i, power)     low bell i = 0..3 rings by itself
//   G.bells.burn(seconds)      sets the garlands on fire
//   G.bells.drop(i)            column i broke: everything that hung on its hook comes down
//   G.bells.low                [{pos, rung}] the four low bells
//   bus: bell:rung {i, pos, by:'player'|'boss', power, first, count, all}   bell:sway {i, pos, power}   bell:toll {n, of, pos}   bell:all {pos}
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { COLUMNS, BELL } from './layout.js';
import { wind } from './wind.js';
import { groundHeight } from './terrain.js';

const N = 20;                      // points per rope
const H = 1 / 30;                  // the ropes move in steps of this many seconds, shown smoothly in between
const LOW = [2, 5, 9, 12];         // columns whose bell hangs within reach of a sword
const LOW_PITCH = [1, 1.189, 1.335, 1.498];      // D F G A
const GREAT_H = 2.9;

// ---------- small helpers ----------
let seed = 7;
const rnd = (a = 1, b) => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  const r = seed / 4294967296;
  return b === undefined ? r * a : a + r * (b - a);
};
const col = (hex) => new THREE.Color(hex);
const C = {
  iron: col(0x3a3e48), brass: col(0xb5853a), bronze: col(0x5e4424), wood: col(0x2e2622), woodPale: col(0x40352e),
  ribbon: col(0x5b2a28), shingle: col(0x25262e), rope: col(0x6a5a42),
};

// Every solid part carries: colour, (metalness, roughness, snow on top), grain coordinates.
function paint(geo, color, metal, rough, snow = 1, grain = null) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  const p = g.attributes.position, n = p.count;
  const c = new Float32Array(n * 3), m = new Float32Array(n * 3), t = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    c[i * 3] = color.r; c[i * 3 + 1] = color.g; c[i * 3 + 2] = color.b;
    m[i * 3] = metal; m[i * 3 + 1] = rough; m[i * 3 + 2] = snow;
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (grain) grain(t, i * 3, x, y, z); else { t[i * 3] = x; t[i * 3 + 1] = y; t[i * 3 + 2] = z; }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', p.clone());
  out.setAttribute('normal', g.attributes.normal.clone());
  out.setAttribute('color', new THREE.BufferAttribute(c, 3));
  out.setAttribute('aMRS', new THREE.BufferAttribute(m, 3));
  out.setAttribute('aTex', new THREE.BufferAttribute(t, 3));
  return out;
}

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _m = new THREE.Matrix4(), _up = new THREE.Vector3();
// A rough-hewn timber (or iron bar) from a to b, w x h thick.
function beam(a, b, w, h, color, { metal = 0, rough = 0.82, snow = 1, crook = 0.02, bevel = 0.05 } = {}) {
  _a.fromArray(a); _b.fromArray(b);
  const len = _a.distanceTo(_b);
  let g = Math.min(w, h) >= 0.4 ? new RoundedBoxGeometry(w, h, len, 1, Math.min(bevel, w * 0.3, h * 0.3)) : new THREE.BoxGeometry(w, h, len).toNonIndexed();
  const p = g.attributes.position, s = rnd(100);
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i), k = z / len;
    const bend = Math.sin(k * 3.1 + s) * crook * len * 0.12, taper = 1 - k * 0.08;
    p.setXYZ(i, p.getX(i) * taper + bend + Math.sin(z * 5 + s) * 0.008, p.getY(i) * taper + Math.cos(z * 4 + s) * 0.008, z);
  }
  g.computeVertexNormals();
  const off = rnd(40);
  const out = paint(g, color, metal, rough, snow, (t, i, x, y, z) => { t[i] = x * 3 + off; t[i + 1] = y * 3; t[i + 2] = z * 0.35; });
  _up.set(0, 1, 0);
  if (Math.abs(_b.y - _a.y) > len * 0.95) _up.set(0, 0, 1);
  _m.lookAt(_b, _a, _up);
  out.applyMatrix4(_m);
  out.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return out;
}

// One chain link: a stadium-shaped ring, 1 unit long, its long side along Z.
function linkGeometry(wire = 0.095, around = 6, ring = 3) {
  const half = 0.5 - wire, r = 0.27 - wire * 0.5, straight = half - r;
  const pos = [], nor = [], idx = [];
  for (let i = 0; i < around; i++) {
    const a = (i / around) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
    const cx = ca * r, cz = sa * r + Math.sign(sa) * straight;
    for (let j = 0; j < ring; j++) {
      const b = (j / ring) * Math.PI * 2, cb = Math.cos(b), sb = Math.sin(b);
      nor.push(ca * cb, sb, sa * cb);
      pos.push(cx + ca * cb * wire, sb * wire, cz + sa * cb * wire);
      const i2 = (i + 1) % around, j2 = (j + 1) % ring;
      idx.push(i * ring + j, i * ring + j2, i2 * ring + j, i2 * ring + j, i * ring + j2, i2 * ring + j2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return paint(g, C.iron, 0.9, 0.46, 0.7);
}

// A bell, 1 unit tall, hanging from the origin down to y = -1. Cast bands, thick sound bow, open mouth, clapper.
function bellGeometry(around, along, color) {
  const key = [[0.02, 0], [0.17, -0.004], [0.265, -0.03], [0.312, -0.09], [0.33, -0.2], [0.343, -0.35], [0.366, -0.5],
    [0.405, -0.65], [0.462, -0.78], [0.532, -0.89], [0.59, -0.955], [0.6, -0.985], [0.585, -1], [0.545, -0.985],
    [0.45, -0.86], [0.375, -0.68], [0.325, -0.48], [0.295, -0.25], [0.2, -0.1], [0.02, -0.07]].map(([x, y]) => new THREE.Vector2(x, y));
  const pts = new THREE.SplineCurve(key).getPoints(along);
  const band = (y, at, w, h) => h * Math.exp(-(((y - at) / w) ** 2));
  let outer = true, last = 0;
  for (const p of pts) {
    if (p.y > last + 0.0005 && last < -0.9) outer = false;
    last = p.y;
    if (outer) p.x += band(p.y, -0.13, 0.013, 0.017) + band(p.y, -0.172, 0.009, 0.012) + band(p.y, -0.262, 0.01, 0.012)
      + band(p.y, -0.695, 0.013, 0.018) + band(p.y, -0.742, 0.009, 0.012) + band(p.y, -0.865, 0.013, 0.018);
  }
  const body = new THREE.LatheGeometry(pts, around);
  // the lathe starts at the top and goes down on the outside: flip so the normals look outward
  const parts = [paint(body, color, 0.96, 0.3, 2)];
  const nrm = parts[0].attributes.normal, ps = parts[0].attributes.position;
  let sum = 0;
  for (let i = 0; i < nrm.count; i++) if (ps.getY(i) > -0.6 && ps.getY(i) < -0.3) sum += ps.getX(i) * nrm.getX(i) + ps.getZ(i) * nrm.getZ(i);
  if (sum < 0) {
    for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, -nrm.getX(i), -nrm.getY(i), -nrm.getZ(i));
    for (const at of Object.values(parts[0].attributes)) {      // and the triangles with them, or you look into the bell
      const v = at.array, k = at.itemSize;
      for (let t = 0; t + 3 * k <= v.length; t += 3 * k) for (let c = 0; c < k; c++) { const h = v[t + k + c]; v[t + k + c] = v[t + 2 * k + c]; v[t + 2 * k + c] = h; }
    }
  }
  {
    const q = parts[0].attributes, bands = [-0.13, -0.172, -0.262, -0.695, -0.742, -0.865];
    for (let i = 0; i < ps.count; i++) {
      const y = ps.getY(i), rr = Math.hypot(ps.getX(i), ps.getZ(i)) + 1e-5;
      const inside = (q.normal.getX(i) * ps.getX(i) + q.normal.getZ(i) * ps.getZ(i)) / rr < -0.05;
      let k = inside ? 0.12 : 1;
      if (!inside) for (const b of bands) { const d = Math.abs(y - b); if (d < 0.05) k *= d < 0.012 ? 1.3 : 0.62 + 0.38 * Math.min(1, (d - 0.012) / 0.038); }
      q.color.setXYZ(i, q.color.getX(i) * k, q.color.getY(i) * k, q.color.getZ(i) * k);
      if (inside) q.aMRS.setZ(i, 0);
    }
  }
  // crown: four loops and a ring to hang from
  for (let i = 0; i < 4; i++) {
    const loop = new THREE.TorusGeometry(0.075, 0.024, 4, 8);
    loop.rotateY((i * Math.PI) / 2); loop.translate(Math.cos((i * Math.PI) / 2) * 0.085, 0.05, -Math.sin((i * Math.PI) / 2) * 0.085);
    parts.push(paint(loop, color, 0.95, 0.45, 0.8));
  }
  const rod = new THREE.CylinderGeometry(0.018, 0.022, 0.5, 4); rod.translate(0, -0.7, 0);
  const ball = new THREE.SphereGeometry(0.085, 8, 5); ball.translate(0, -0.95, 0);
  const foot = new THREE.CylinderGeometry(0.03, 0.02, 0.12, 6); foot.translate(0, -1.06, 0);
  for (const g of [rod, ball, foot]) parts.push(paint(g, C.iron, 0.9, 0.5, 0));
  return mergeGeometries(parts);
}

// A ribbon bow with a round sleigh bell under it. Hangs from the origin, looks to +Z.
function ornamentGeometry() {
  const parts = [];
  const strip = (fn, width, n) => {
    const pos = [], idx = [];
    for (let i = 0; i <= n; i++) {
      const [x, y, z, lean] = fn(i / n), w = width * (0.75 + 0.25 * Math.sin((i / n) * Math.PI));
      pos.push(x, y + lean, z - w, x, y - lean, z + w);
      if (i < n) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    return paint(g, C.ribbon, 0, 0.7, 0.9);
  };
  for (const s of [-1, 1]) {
    parts.push(strip((t) => { const a = t * Math.PI * 2; return [s * (0.17 - 0.17 * Math.cos(a)), 0.07 * Math.sin(a) + 0.045 * (1 - Math.cos(a)), 0.02, 0.01]; }, 0.055, 6));
    parts.push(strip((t) => [s * (0.02 + 0.15 * t + 0.02 * Math.sin(t * 7)), -0.42 * t, 0.03 + 0.035 * Math.sin(t * 5 + s), 0.015 * t], 0.05, 2));
  }
  const knot = new THREE.SphereGeometry(0.055, 5, 3); knot.scale(1, 0.8, 1); knot.translate(0, 0.01, 0.02);
  parts.push(paint(knot, C.ribbon, 0, 0.7, 0.9));
  const prof = [];
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * Math.PI, belt = 0.012 * Math.exp(-(((a - Math.PI / 2) / 0.12) ** 2));
    prof.push(new THREE.Vector2(Math.max(0.001, Math.sin(a) * (0.1 + belt)), -Math.cos(a) * 0.1));
  }
  const ball = new THREE.LatheGeometry(prof, 7); ball.translate(0, -0.17, 0.05);
  const p = paint(ball, C.brass, 1, 0.34, 0.6);
  // the dark slit in the lower half
  const pc = p.attributes.position, cc = p.attributes.color;
  for (let i = 0; i < pc.count; i++) if (pc.getY(i) < -0.2 && Math.abs(pc.getX(i)) < 0.022) cc.setXYZ(i, 0.01, 0.008, 0.006);
  parts.push(p);
  return mergeGeometries(parts);
}

// A tuft of fir: needles leaning along +Z around a twig.
function sprigGeometry() {
  const pos = [], nor = [], needle = [], K = 17;
  const r = new THREE.Vector3(), d = new THREE.Vector3(), s = new THREE.Vector3(), b = new THREE.Vector3(), n = new THREE.Vector3();
  for (let k = 0; k < K; k++) {
    const a = k * 2.39996 + rnd(-0.3, 0.3), z = (k / K - 0.5) * 0.26, len = rnd(0.13, 0.27);
    r.set(Math.cos(a), Math.sin(a), 0);
    d.copy(r).multiplyScalar(rnd(0.75, 1)).add(b.set(0, 0, rnd(0.35, 0.85))).normalize();
    s.crossVectors(d, r).normalize();
    if (s.lengthSq() < 0.5) s.set(0, 0, 1).cross(r).normalize();
    b.copy(r).multiplyScalar(0.02); b.z += z;
    n.copy(r).addScaledVector(d, 0.35).normalize();
    const w = 0.031, h = rnd();
    pos.push(b.x - s.x * w, b.y - s.y * w, b.z - s.z * w, b.x + s.x * w, b.y + s.y * w, b.z + s.z * w, b.x + d.x * len, b.y + d.y * len, b.z + d.z * len);
    for (let i = 0; i < 3; i++) { nor.push(n.x, n.y, n.z); needle.push(i === 2 ? 1 : 0, h); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aNeedle', new THREE.Float32BufferAttribute(needle, 2));
  return g;
}

// ---------- shaders ----------
const GLSL_ROPE = /* glsl */`
uniform sampler2D uRope;
attribute vec4 aRope;   // row, place on the rope in points, roll, size
attribute vec4 aVar;    // seed, sideways offset, lean, stay upright (0 follows the rope, 1 hangs, 2 end of a chain)
vec4 ropeTex(float row, float i) { return texelFetch(uRope, ivec2(int(clamp(i, 0.0, ${N - 1}.0)), int(row)), 0); }
void ropeAt(out vec3 P, out mat3 B, out float lit) {
  float row = aRope.x * 2.0, k = min(floor(aRope.y), ${N - 2}.0), f = aRope.y - k;
  vec4 a = ropeTex(row, k), b = ropeTex(row, k + 1.0);
  vec3 p0 = ropeTex(row, k - 1.0).xyz, p3 = ropeTex(row, k + 2.0).xyz;
  vec4 swing = ropeTex(row + 1.0, floor(aRope.y + 0.5));
  vec3 T;
  if (ropeTex(row + 1.0, k).z > 0.5) {           // cut here: each half keeps its own end
    if (f < 0.5) { T = a.xyz - p0; P = a.xyz + T * f; } else { T = p3 - b.xyz; P = b.xyz - T * (1.0 - f); }
  } else {
    if (k < 0.5) p0 = 2.0 * a.xyz - b.xyz;
    if (k > ${N - 3}.5) p3 = 2.0 * b.xyz - a.xyz;
    vec3 m0 = (b.xyz - p0) * 0.5, m1 = (p3 - a.xyz) * 0.5;
    float f2 = f * f, f3 = f2 * f;
    P = (2.0*f3 - 3.0*f2 + 1.0) * a.xyz + (f3 - 2.0*f2 + f) * m0 + (3.0*f2 - 2.0*f3) * b.xyz + (f3 - f2) * m1;
    T = (6.0*f2 - 6.0*f) * a.xyz + (3.0*f2 - 4.0*f + 1.0) * m0 + (6.0*f - 6.0*f2) * b.xyz + (3.0*f2 - 2.0*f) * m1;
  }
  T = normalize(T + vec3(1e-5, 0.0, 0.0));
  lit = mix(a.w, b.w, f);
  float c = cos(aRope.z), s = sin(aRope.z);
  if (aVar.w > 1.5) {                            // a bell at the end of a chain: hangs along the last links
    vec3 Y = -T, X = normalize(cross(Y, vec3(0.31, 0.0, 0.95))), Z = cross(X, Y);
    B = mat3(X * c + Z * s, Y, Z * c - X * s);
  } else if (aVar.w > 0.5) {                     // an ornament: hangs down, swings
    vec3 Y = normalize(vec3(swing.x, 1.0, swing.y)), side = normalize(vec3(T.x, 0.0, T.z) + vec3(1e-4, 0.0, 0.0));
    vec3 Z = normalize(cross(side, Y)), X = cross(Y, Z);
    B = mat3(X * c + Z * s, Y, Z * c - X * s);
  } else {
    vec3 ref = abs(T.y) > 0.8 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
    vec3 X = normalize(cross(ref, T)), Y = cross(T, X);
    B = mat3(X * c + Y * s, Y * c - X * s, T);
  }
  P += (B[0] * cos(aVar.x * 40.0) + B[1] * sin(aVar.x * 40.0)) * aVar.y;
}`;

const GLSL_NOISE = /* glsl */`
float h31(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vn(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z);
}
vec3 bumped(vec3 vp, vec3 n, float h) {
  vec3 dx = dFdx(vp), dy = dFdy(vp), r1 = cross(dy, n), r2 = cross(n, dx);
  float det = dot(dx, r1);
  return normalize(abs(det) * n - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
}`;

export default function create(G) {
  const scene = G.scene, bus = G.bus;
  const root = new THREE.Group(); root.name = 'bells'; scene.add(root);

  // ---------- ropes ----------
  const ropes = [];
  const addRope = (a, b, length, kind, n = N, tip = 1) => {
    const r = { row: ropes.length, a, b, n, seg: length / (n - 1), kind, tip, cut: -1, o: ropes.length * N * 3,
      drag: kind === 'chain' ? 0.006 : 0.03, sound: rnd(1), out: new Float32Array(N), cool: 0, wasX: 0, wasZ: 0, peak: 0, low: -1, size: 0, loose: 0, colA: -1, colB: -1 };
    ropes.push(r); return r;
  };
  const garland = (i, j, slack) => {
    const a = COLUMNS[i].hook, b = COLUMNS[j].hook, d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    const r = addRope(a, b, d * slack, 'garland'); r.colA = i; r.colB = j; return r;
  };
  for (const s of [0, 7]) for (let k = 0; k < 6; k++) garland(s + k, s + k + 1, 1.1 + 0.05 * ((k * 5) % 3));
  for (const [i, x] of [[0, 4.9], [7, -4.9]]) {                // beside the gate they end at the corners of the hearth
    const a = COLUMNS[i].hook, b = [x, 8.3, 23.6];
    addRope(a, b, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 1.3, 'garland').colA = i;
  }
  const GARLANDS = ropes.length;
  const chains = COLUMNS.map((c, i) => {
    const low = LOW.indexOf(i), end = low >= 0 ? 2.12 : c.broken ? 1.5 : rnd(4.2, 6.8);
    const r = addRope([c.hook[0], c.hook[1] - 0.05, c.hook[2]], null, c.hook[1] - end, 'chain', N, 0.07);
    r.colA = i; r.low = low; r.size = low >= 0 ? 0.86 : c.broken ? 0 : rnd(0.55, 0.75);
    return r;
  });
  const M = ropes.length;
  const pos = new Float32Array(M * N * 3), old = new Float32Array(M * N * 3), prev = new Float32Array(M * N * 3), swing = new Float32Array(M * N * 4);
  const tex = new Float32Array(N * M * 2 * 4);
  const ropeTex = new THREE.DataTexture(tex, N, M * 2, THREE.RGBAFormat, THREE.FloatType);
  ropeTex.minFilter = ropeTex.magFilter = THREE.NearestFilter;

  function layRope(r) {
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1), k = r.o + i * 3;
      if (r.b) {
        const sag = Math.sqrt(Math.max(0, (r.seg * (N - 1)) ** 2 - Math.hypot(r.a[0] - r.b[0], r.a[1] - r.b[1], r.a[2] - r.b[2]) ** 2)) * 0.61;
        for (let c = 0; c < 3; c++) pos[k + c] = r.a[c] + (r.b[c] - r.a[c]) * t;
        pos[k + 1] -= sag * 4 * t * (1 - t);
      } else { pos[k] = r.a[0]; pos[k + 1] = r.a[1] - r.seg * i; pos[k + 2] = r.a[2]; }
      old[k] = pos[k]; old[k + 1] = pos[k + 1]; old[k + 2] = pos[k + 2];
      const s = (r.row * N + i) * 4; swing[s] = swing[s + 1] = swing[s + 2] = swing[s + 3] = 0;
    }
  }

  // ---------- materials ----------
  const uni = { uRope: { value: ropeTex }, uTime: { value: 0 }, uBurn: { value: 0 }, uEmber: { value: 0 }, uWarm: { value: 1 } };

  // Solid parts: timber, iron, bronze and ribbon in one material, snow on whatever looks up.
  const solid = (roped) => {
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: roped ? THREE.DoubleSide : THREE.FrontSide });
    m.name = roped ? 'bells-roped' : 'bells-solid';
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uni);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>
attribute vec3 aMRS; attribute vec3 aTex; varying vec3 vMRS; varying vec3 vTex; varying vec3 vObj;
${roped ? GLSL_ROPE : ''}`)
        .replace('#include <beginnormal_vertex>', `vMRS = aMRS; vTex = aTex; vObj = ${roped ? 'position' : `(position + vec3(0.0, 0.42, 0.0)) / ${GREAT_H.toFixed(2)}`};
${roped ? 'vec3 ropeP; mat3 ropeB; float ropeL; ropeAt(ropeP, ropeB, ropeL); vTex += aVar.x * 17.0; vec3 objectNormal = ropeB * normal;' : 'vec3 objectNormal = normal;'}`)
        .replace('#include <begin_vertex>', roped ? 'vec3 transformed = ropeP + ropeB * (position * aRope.w);' : 'vec3 transformed = position;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 vMRS; varying vec3 vTex; varying vec3 vObj; uniform float uWarm;
${GLSL_NOISE}
// a ring of n round beads at height y0 on a wall of radius r
float beads(float ang, float y, float y0, float n, float r, float size) {
  vec2 q = vec2((fract(ang * n) - 0.5) / n * 6.2832 * r, y - y0);
  float l = length(q) / size;
  return sqrt(max(0.0, 1.0 - l * l));
}
float ring(float y, float y0, float w) { float d = abs(y - y0) / w; return sqrt(max(0.0, 1.0 - d * d)); }
// eight-pointed stars
float stars(float ang, float y, float y0, float n, float r, float size) {
  vec2 q = vec2((fract(ang * n) - 0.5) / n * 6.2832 * r, y - y0);
  float a = atan(q.y, q.x), l = length(q);
  float edge = size * (0.5 + 0.5 * abs(cos(a * 2.0)) * abs(cos(a * 2.0)) * (0.72 + 0.28 * cos(a * 4.0)));
  return clamp((1.0 - l / edge) * 1.7, 0.0, 1.0);
}`)
        .replace('#include <map_fragment>', '#include <map_fragment>')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  metalnessFactor = vMRS.x; roughnessFactor = vMRS.y;
  float metal0 = step(0.5, metalnessFactor), bell = step(1.5, vMRS.z), snowAmt = min(vMRS.z, 1.0);
  float n1 = vn(vTex * 3.1), n2 = vn(vTex * 13.0), n3 = vn(vTex * 47.0);
  float big = n1 * 0.6 + n2 * 0.4, dist = length(vViewPosition);
  float nearK = 1.0 - smoothstep(3.5, 11.0, dist);
  float ang = atan(vObj.z, vObj.x) / 6.2832, y = vObj.y, relief = 0.0;
  if (bell > 0.5) {
    relief = beads(ang, y, -0.214, 30.0, 0.335, 0.021) + beads(ang, y, -0.785, 42.0, 0.47, 0.021)
           + stars(ang, y, -0.375, 6.0, 0.347, 0.085) + beads(ang + 0.0833, y, -0.375, 6.0, 0.347, 0.026)
           + ring(y, -0.166, 0.013) + ring(y, -0.262, 0.013) + ring(y, -0.5, 0.009) + ring(y, -0.732, 0.012) + ring(y, -0.838, 0.013) + ring(y, -0.868, 0.008);
    relief *= step(-0.93, y);
  }
  normal = bumped(-vViewPosition, normal, (n2 * 0.6 + n3 * 0.4) * mix(0.016, 0.0010, metal0) * nearK + relief * ${roped ? '0.013' : '0.036'} * (1.0 - smoothstep(9.0, 20.0, dist * ${roped ? '1.0' : '0.4'})));
  diffuseColor.rgb *= mix(0.55 + 0.9 * big, 0.82 + 0.3 * big, metal0);
  // old bronze: verdigris runs down from every band, the lip is rubbed bright where the clapper and blades meet it
  float drip = vn(vec3(normalize(vObj.xz + 1e-5) * 7.3, y * 2.2 + n1 * 0.8)), hollow = bell * (1.0 - relief);
  float patina = bell * smoothstep(0.44, 0.76, drip * 0.62 + n1 * 0.34 + 0.12 * smoothstep(-0.15, -0.7, y)) * (1.0 - relief * 0.8) * (1.0 - smoothstep(-0.86, -0.95, y));
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.12, 0.105) * (0.7 + 0.6 * n2), patina * 0.7);
  diffuseColor.rgb *= mix(1.0, 0.62 + relief * 0.75, bell) + bell * 0.5 * smoothstep(-0.86, -0.97, y);
  metalnessFactor *= 1.0 - patina * 0.75;
  roughnessFactor = clamp(roughnessFactor + (n2 - 0.5) * mix(0.3, 0.16, metal0) + patina * 0.45 - relief * 0.06, 0.16, 1.0);
  vec3 wn = inverseTransformDirection(normal, viewMatrix);
  float up = bell > 0.5 ? inverseTransformDirection(normalize(vNormal), viewMatrix).y + relief * 0.05 : wn.y;
  float snowy = smoothstep(0.0, 0.16, up - mix(0.44, 0.8, metal0) + (n1 - 0.5) * 0.36 + (n2 - 0.5) * 0.10) * snowAmt;
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.375, 0.45, 0.6), snowy);
  metalnessFactor *= 1.0 - snowy; roughnessFactor = mix(roughnessFactor, 0.9, snowy);
  // what the metal mirrors: snow below, a dark sky above, lights along the horizon, the candle tree in the north, the moon
  vec3 wv = inverseTransformDirection(normalize(vViewPosition), viewMatrix), rf = reflect(-wv, wn);
  float hz = rf.y * 3.4; hz = exp(-hz * hz);
  float north = max(-rf.z, 0.0); north *= north; north *= north;
  vec3 env = mix(vec3(0.085, 0.115, 0.19), vec3(0.012, 0.02, 0.05), smoothstep(-0.14, 0.16, rf.y));
  env += vec3(1.0, 0.5, 0.18) * uWarm * hz * (0.07 + 1.5 * north);
  env += vec3(1.0, 0.56, 0.24) * uWarm * 1.3 * pow(max(dot(rf, normalize(vec3(0.0, 0.3, -1.0))), 0.0), 22.0);
  env += vec3(0.62, 0.74, 1.0) * 2.6 * pow(max(dot(rf, normalize(vec3(-0.45, 0.62, -0.64))), 0.0), 60.0);
${roped ? '  env += vec3(1.0, 0.52, 0.2) * uWarm * 0.3 * smoothstep(-0.25, -0.8, rf.y);\n' : ''}  totalEmissiveRadiance += env * diffuseColor.rgb * metalnessFactor * (1.0 - roughnessFactor * 0.5) * 2.1;
  totalEmissiveRadiance += vec3(0.6, 0.75, 1.0) * 0.05 * pow(1.0 - max(dot(wn, wv), 0.0), 4.0);`);
    };
    m.customProgramCacheKey = () => m.name;
    return m;
  };
  const solidMat = solid(false), ropedMat = solid(true);

  const needleMat = new THREE.MeshStandardMaterial({ roughness: 0.88, side: THREE.DoubleSide });
  needleMat.name = 'bells-fir';
  needleMat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 aNeedle; varying vec3 vFir; varying vec3 vGlow; uniform float uTime, uBurn;
${GLSL_ROPE}`)
      .replace('#include <beginnormal_vertex>', `
  vec3 ropeP; mat3 ropeB; float ropeL; ropeAt(ropeP, ropeB, ropeL);
  vec3 objectNormal = normalize(ropeB * normal);
  float rh = fract(aRope.x * 0.618034), along = aRope.y / ${N - 1}.0;
  along = rh > 0.5 ? along : 1.0 - along;
  float fire = uBurn * 1.6 - rh * 0.45 - along + (aNeedle.y - 0.5) * 0.06;     // > 0: the front has passed
  float burnt = uBurn > 0.0 ? smoothstep(0.0, 0.07, fire) : 0.0;
  float front = uBurn > 0.0 && uBurn < 1.0 ? exp(-pow(abs((fire - 0.02) / 0.045), 2.0)) : 0.0;
  float snowN = smoothstep(0.25, 0.8, objectNormal.y + (aNeedle.y - 0.5) * 0.7) * (0.35 + 0.65 * aNeedle.x) * (1.0 - burnt);
  vFir = mix(mix(vec3(0.0045, 0.012, 0.010), vec3(0.018, 0.045, 0.036), aNeedle.x) * (0.6 + 0.8 * aNeedle.y), vec3(0.33, 0.41, 0.56), snowN * 0.85);
  vFir = mix(vFir, vec3(0.006, 0.005, 0.005), burnt);
  float spark = step(0.86, aNeedle.y) * aNeedle.x * burnt * (0.5 + 0.5 * sin(uTime * (2.0 + aNeedle.y * 5.0) + aVar.x * 60.0));
  vGlow = vec3(1.0, 0.36, 0.08) * (front * (5.0 + 3.0 * sin(uTime * 23.0 + aVar.x * 90.0)) + spark * 2.4)
        + vec3(1.0, 0.55, 0.22) * ropeL * 0.012 * (1.0 - burnt);`)
      .replace('#include <begin_vertex>', `
  vec3 transformed = ropeP + ropeB * (position * vec3(vec2(1.0 - burnt * 0.45), 1.0) * aRope.w);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vFir; varying vec3 vGlow;
${GLSL_NOISE}`)
      .replace('#include <map_fragment>', `diffuseColor.rgb = vFir;`)
      .replace('#include <normal_fragment_maps>', `normal = normalize(vNormal);
  totalEmissiveRadiance += vGlow;`);
  };
  needleMat.customProgramCacheKey = () => 'bells-fir';

  const lightMat = new THREE.ShaderMaterial({
    name: 'bells-lights', uniforms: uni,
    vertexShader: `${GLSL_ROPE}
uniform float uTime, uEmber; varying vec3 vC;
void main() {
  vec3 P; mat3 B; float lit; ropeAt(P, B, lit);
  float f = 0.86 + 0.14 * sin(uTime * (3.0 + aVar.x * 4.0) + aVar.x * 80.0) * sin(uTime * 7.3 + aVar.x * 31.0);
  vec3 gold = mix(vec3(1.0, 0.44, 0.13), vec3(1.0, 0.62, 0.28), fract(aVar.x * 7.7));
  vec3 ember = vec3(1.0, 0.17, 0.03) * 0.55;
  vC = mix(gold, ember, uEmber) * (0.02 + lit * f * 4.2);
  vec4 mv = viewMatrix * vec4(P + B * (position * aRope.w), 1.0);
  vC *= smoothstep(1.2, 3.4, -mv.z);
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: 'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.0); }',
  });

  // ---------- instances ----------
  const quarter = (r) => { const m = r.b || r.a; return (r.a[0] + m[0] >= 0 ? 0 : 1) + (r.a[2] + m[2] >= 0 ? 0 : 2); };
  const weld = (geo) => (geo.index ? geo : mergeVertices(geo, 1e-4));                   // shared corners run the rope shader once
  const quarters = (geo, list, mat, name, one = weld(geo)) => [0, 1, 2, 3].map((q) => {
    const mine = list.filter((v) => quarter(ropes[v[0]]) === q); if (!mine.length) return null;
    const mesh = instanced(one, mine, mat, name), box = new THREE.Box3();
    for (const r of ropes) if (quarter(r) === q) { box.expandByPoint(tmpV.fromArray(r.a)); if (r.b) box.expandByPoint(tmpV.fromArray(r.b)); }
    box.min.y = 0; box.expandByScalar(2.2);
    mesh.geometry.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); mesh.frustumCulled = true;
    return mesh;
  }).filter(Boolean);
  const tmpV = new THREE.Vector3();
  const instanced = (geo, list, mat, name) => {
    geo = weld(geo);
    const g = new THREE.InstancedBufferGeometry();
    for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    if (geo.index) g.setIndex(geo.index);
    const a = new Float32Array(list.length * 4), b = new Float32Array(list.length * 4);
    list.forEach((v, i) => { a.set(v.slice(0, 4), i * 4); b.set(v.slice(4, 8), i * 4); });
    g.setAttribute('aRope', new THREE.InstancedBufferAttribute(a, 4));
    g.setAttribute('aVar', new THREE.InstancedBufferAttribute(b, 4));
    g.instanceCount = list.length;
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = name; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false;
    root.add(mesh);
    return mesh;
  };
  const sprigs = [], bulbs = [], ornaments = [], links = [], bells = [];
  for (const r of ropes) {
    const L = r.seg * (N - 1), at = (m) => (m / L) * (N - 1);
    if (r.kind === 'garland') {
      for (let m = 0.02; m < L; m += 0.145) sprigs.push([r.row, at(Math.min(L - 0.01, m + rnd(0.05))), rnd(6.28), rnd(1.6, 2.35), rnd(), rnd(0.1), 0, 0]);
      for (let m = 0.25; m < L - 0.2; m += rnd(0.36, 0.52)) bulbs.push([r.row, at(m), rnd(6.28), rnd(0.042, 0.06), rnd(), 0.27, 0, 0]);
      for (let m = L / 6; m < L - 0.3; m += L / 3) ornaments.push([r.row, at(m), rnd(-0.3, 0.3), rnd(1.9, 2.4), rnd(), 0, 0, 1]);
    } else {
      const pitch = 0.285;
      let k = 0;
      for (let m = 0; m < L - 0.02; m += pitch, k++) links.push([r.row, at(Math.min(L, m + pitch / 2)), (k % 2) * 1.5708 + rnd(-0.12, 0.12), 0.42, rnd(), 0, 0, 0]);
      if (r.size) bells.push([r.row, N - 1, rnd(6.28), r.size, rnd(), 0, 0, 2]);
    }
  }
  for (let i = sprigs.length - 1; i > 0; i--) { const j = Math.floor(rnd(i + 1)), t = sprigs[i]; sprigs[i] = sprigs[j]; sprigs[j] = t; }   // a lower quality thins them out evenly
  const needles = quarters(sprigGeometry(), sprigs, needleMat, 'garland needles');
  instanced(new THREE.OctahedronGeometry(1.15, 0), bulbs, lightMat, 'garland lights');
  instanced(ornamentGeometry(), ornaments, ropedMat, 'bows and sleigh bells');
  quarters(linkGeometry(), links.filter((v) => !LOW.some((c) => chains[c].row === v[0])), ropedMat, 'chain links');
  quarters(linkGeometry(0.092, 12, 5), links.filter((v) => LOW.some((c) => chains[c].row === v[0])), ropedMat, 'low chain links');
  const lowRows = LOW.map((c) => chains[c].row), isLow = (v) => lowRows.includes(v[0]);
  instanced(bellGeometry(12, 14, C.brass), bells.filter((v) => !isLow(v)), ropedMat, 'high bells');
  quarters(bellGeometry(30, 44, C.brass), bells.filter(isLow), ropedMat, 'low bells');

  // ---------- the great bell ----------
  const gallows = new THREE.Group();
  const baseY = Math.max(0, Math.min(1.2, groundHeight(BELL.x, BELL.z) || 0)) - 0.12;
  gallows.position.set(BELL.x, baseY, BELL.z); gallows.rotation.y = BELL.yaw; root.add(gallows);
  const AX = 6.05;                                             // height of the axle
  {
    const p = [], W = C.wood, Wp = C.woodPale;
    for (const s of [-1, 1]) {
      const x = s * 3.0, xt = s * 2.8;
      for (const f of [-1, 1]) p.push(beam([x, -0.4, f * 2.0], [xt, 7.4, f * 0.42], 0.5, 0.46, W, { crook: 0.05 }));
      p.push(beam([x, 0.16, -2.7], [x, 0.16, 2.7], 0.56, 0.5, W));
      p.push(beam([s * 2.94, 2.7, -1.5], [s * 2.94, 2.7, 1.5], 0.34, 0.36, Wp));
      p.push(beam([s * 2.86, 5.0, -1.0], [s * 2.86, 5.0, 1.0], 0.3, 0.32, Wp));
      p.push(beam([s * 2.98, 0.4, -1.75], [s * 2.9, 4.9, 0.8], 0.24, 0.26, Wp));
      p.push(beam([s * 2.84, 5.3, 0], [s * 1.75, 7.25, 0], 0.3, 0.3, W));              // knee brace
      p.push(beam([s * 2.1, AX - 0.35, 0], [s * 2.1, 7.6, 0], 0.32, 0.5, W));           // hanger
      p.push(beam([s * 2.1, AX - 0.42, 0.3], [s * 2.1, 7.2, 0.3], 0.42, 0.05, C.iron, { metal: 0.9, rough: 0.5 }));
      p.push(beam([s * 2.1, AX - 0.42, -0.3], [s * 2.1, 7.2, -0.3], 0.42, 0.05, C.iron, { metal: 0.9, rough: 0.5 }));
      p.push(beam([s * 2.1, AX - 0.44, -0.33], [s * 2.1, AX - 0.44, 0.33], 0.44, 0.09, C.iron, { metal: 0.9, rough: 0.5 }));
      for (const y of [1.1, 6.6]) for (const f of [-1, 1]) {                             // iron collars on the posts
        const t = (y + 0.4) / 7.8, cx = x + (xt - x) * t, cz = f * (2.0 + (0.42 - 2.0) * t);
        p.push(beam([cx, y - 0.09, cz], [cx, y + 0.09, cz], 0.6, 0.56, C.iron, { metal: 0.9, rough: 0.55 }));
      }
      p.push(beam([s * 3.35, 7.45, 0], [s * 3.35, 9.0, 0], 0.26, 0.26, Wp));             // king post
    }
    for (const f of [-1, 1]) p.push(beam([-3.9, 7.5, f * 0.46], [3.9, 7.5, f * 0.46], 0.36, 0.42, W, { crook: 0.04 }));
    p.push(beam([-4.3, 9.02, 0], [4.3, 9.02, 0], 0.26, 0.28, W, { crook: 0.05 }));
    // roof: rows of split shingles, some slipped, some gone
    const slope = Math.atan2(1.45, 1.75);
    for (const f of [-1, 1]) for (let row = 0; row < 6; row++) for (let i = 0; i < 15; i++) {
      if (rnd() < 0.05) continue;
      const w = rnd(0.5, 0.62), g = new THREE.BoxGeometry(w, 0.05, 0.58);
      const d = (row + 0.5) / 6, x = -4.15 + (i + (row % 2) * 0.5) * 0.575 + rnd(-0.03, 0.03);
      const q = paint(g, C.shingle, 0, 0.86, 1, (t, k, a, b, c) => { t[k] = a * 5 + i * 3; t[k + 1] = b; t[k + 2] = c * 1.2 + row * 7; });
      q.rotateY(rnd(-0.05, 0.05)); q.rotateX(-f * (slope - 0.05 + rnd(-0.04, 0.06)) * -1); q.rotateZ(rnd(-0.03, 0.03));
      q.translate(x, 9.1 - d * 1.5 + rnd(-0.02, 0.03), f * (0.08 + d * 1.8));
      p.push(q);
    }
    const mesh = new THREE.Mesh(mergeGeometries(p), solidMat);
    mesh.name = 'gallows'; mesh.userData.staticShadow = true;
    gallows.add(mesh);
  }
  const great = new THREE.Group(); great.position.y = AX; gallows.add(great);
  {
    const p = [];
    const body = bellGeometry(28, 30, C.bronze); body.scale(GREAT_H, GREAT_H, GREAT_H); body.translate(0, -0.42, 0); p.push(body);
    p.push(beam([-1.95, -0.02, 0], [1.95, -0.02, 0], 0.5, 0.62, C.wood, { snow: 1 }));  // headstock
    for (const s of [-1, 1]) {
      p.push(beam([s * 0.42, -0.62, 0], [s * 0.42, 0.36, 0], 0.13, 0.7, C.iron, { metal: 0.9, rough: 0.5 }));
      p.push(beam([s * 1.9, 0, 0], [s * 2.3, 0, 0], 0.15, 0.15, C.iron, { metal: 0.9, rough: 0.4 }));
    }
    // the wheel
    const rim = new THREE.TorusGeometry(1.12, 0.075, 4, 28); rim.rotateY(Math.PI / 2); rim.translate(1.62, 0, 0);
    p.push(paint(rim, C.woodPale, 0, 0.8, 1));
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; p.push(beam([1.62, 0, 0], [1.62, Math.cos(a) * 1.1, Math.sin(a) * 1.1], 0.09, 0.11, C.woodPale)); }
    const mesh = new THREE.Mesh(mergeGeometries(p), solidMat); mesh.name = 'great bell'; great.add(mesh);
  }
  const greatPos = new THREE.Vector3(BELL.x, baseY + AX - 1.6, BELL.z);
  const bellState = { a: 0, v: 0, left: 0, n: 0, of: 0, gap: 2.2, t: 0 };

  // ---------- the low bells ----------
  const low = LOW.map((c, i) => ({ i, rope: chains[c], pos: new THREE.Vector3(), rung: false, wait: 0 }));
  let rungCount = 0, swingId = 0, burnT = 0, burnLen = 0, acc = 0, sparkT = 0;
  const hitThisSwing = [-1, -1, -1, -1];
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), W3 = { x: 0, y: 0, z: 0 };
  const lastCroz = new THREE.Vector3();

  function kick(r, x, y, z) {                                   // push the end of a rope: metres per second
    const k = r.o + (N - 1) * 3;
    old[k] -= x * H; old[k + 1] -= y * H; old[k + 2] -= z * H;
  }
  function sound(name, p, gain, rate = 1) { G.audio?.play?.(name, { pos: p, gain, rate }); }

  function rung(b, by, power) {
    if (by === 'wind') {                                        // only swinging: heard, but nobody answers
      sound('bell.low', b.pos, 0.1 + power * 0.4, LOW_PITCH[b.i]);
      bus.emit('bell:sway', { i: b.i, pos: b.pos, power });
      return;
    }
    const first = !b.rung && by === 'player';
    if (first) { b.rung = true; rungCount++; }
    let all = first;                                            // a bell that came down with its column is not missed
    if (first) for (const o of low) if (!o.rung && !o.rope.loose) all = false;
    sound('bell.low', b.pos, Math.min(1, 0.35 + power * 0.65), LOW_PITCH[b.i]);
    G.fx?.burst?.('sparks', b.pos, { n: 16, speed: 5 });
    G.fx?.burst?.('snow', b.pos, { n: 14, speed: 2 });
    bus.emit('bell:rung', { i: b.i, pos: b.pos, by, power, first, count: rungCount, all });
    if (all) bus.emit('bell:all', { pos: b.pos });
  }

  // squared distance between a point and the segment a-b
  function segDist2(p, a, b) {
    tmp2.subVectors(b, a);
    const l = tmp2.lengthSq(), t = l > 0 ? Math.min(1, Math.max(0, tmp.subVectors(p, a).dot(tmp2) / l)) : 0;
    return tmp.copy(a).addScaledVector(tmp2, t).distanceToSquared(p);
  }

  function step(h) {
    const g = 9.8 * h * h;
    prev.set(pos);
    for (const r of ropes) {
      const chain = r.kind === 'chain', o = r.o, damp = chain ? 0.993 : 0.976;
      const holdA = !(r.loose & 1), holdB = r.b && !(r.loose & 2), fell = r.loose || r.cut >= 0;
      let zone = -1, sp = 0, d = 0;
      for (let i = 0; i < N; i++) {
        const k = o + i * 3;
        if ((i === 0 && holdA) || (i === N - 1 && holdB)) { old[k] = pos[k]; old[k + 1] = pos[k + 1]; old[k + 2] = pos[k + 2]; continue; }
        const zi = (i * 3 / N) | 0;
        if (zi !== zone) {                                      // the air is felt at three places of every rope
          zone = zi;
          const c = o + (3 + zi * 6) * 3;
          wind.at(pos[c], pos[c + 1], pos[c + 2], W3);
          sp = Math.min(34, Math.sqrt(W3.x * W3.x + W3.y * W3.y + W3.z * W3.z)); d = sp * r.drag * h * h;
        }
        const x = pos[k], y = pos[k + 1], z = pos[k + 2];
        const vx = (x - old[k]) * damp, vy = (y - old[k + 1]) * damp, vz = (z - old[k + 2]) * damp, w = chain && i === N - 1 ? d * 0.6 : d;
        old[k] = x; old[k + 1] = y; old[k + 2] = z;
        pos[k] = x + vx + W3.x * w; pos[k + 1] = y + vy - g + W3.y * w; pos[k + 2] = z + vz + W3.z * w;
        if (!chain) {
          // strong wind blows the little lights out; they catch again one by one
          if (r.out[i] > 0) r.out[i] -= h; else if (sp > 12.5 && rnd() < 0.5) r.out[i] = rnd(1.2, 5);
          const q = (r.row * N + i) * 4;
          swing[q + 2] += (-swing[q] * 38 - swing[q + 2] * 2.2 - vx * 210 + W3.x * 0.55) * h;
          swing[q + 3] += (-swing[q + 1] * 38 - swing[q + 3] * 2.2 - vz * 210 + W3.z * 0.55) * h;
          swing[q] = Math.max(-1.2, Math.min(1.2, swing[q] + swing[q + 2] * h));
          swing[q + 1] = Math.max(-1.2, Math.min(1.2, swing[q + 1] + swing[q + 3] * h));
        }
      }
      for (let it = chain ? 7 : 5; it > 0; it--) for (let i = 0; i < N - 1; i++) {
        if (i === r.cut) continue;
        const k = o + i * 3, dx = pos[k + 3] - pos[k], dy = pos[k + 4] - pos[k + 1], dz = pos[k + 5] - pos[k + 2];
        const l = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6;
        const wa = i === 0 && holdA ? 0 : 1, wb = i + 1 === N - 1 ? (holdB ? 0 : r.tip) : 1;
        const e = (l - r.seg) / l / (wa + wb || 1);
        pos[k] += dx * e * wa; pos[k + 1] += dy * e * wa; pos[k + 2] += dz * e * wa;
        pos[k + 3] -= dx * e * wb; pos[k + 4] -= dy * e * wb; pos[k + 5] -= dz * e * wb;
      }
      if (chain && holdA) for (let i = 1; i < N; i++) {         // iron does not stretch: never further from the hook than its length
        const k = o + i * 3, dx = pos[k] - pos[o], dy = pos[k + 1] - pos[o + 1], dz = pos[k + 2] - pos[o + 2], l2 = dx * dx + dy * dy + dz * dz, m = r.seg * i;
        if (l2 > m * m) { const f = m / Math.sqrt(l2); pos[k] = pos[o] + dx * f; pos[k + 1] = pos[o + 1] + dy * f; pos[k + 2] = pos[o + 2] + dz * f; }
      }
      if (fell) for (let i = 0; i < N; i++) {                   // what came down lies in the snow
        const k = o + i * 3, y = chain && i === N - 1 && r.size ? 0.36 : 0.2;
        if (pos[k + 1] < y) { pos[k + 1] = y; old[k] = pos[k] - (pos[k] - old[k]) * 0.35; old[k + 1] = y; old[k + 2] = pos[k + 2] - (pos[k + 2] - old[k + 2]) * 0.35; }
      }
      if (chain && r.size && !r.loose) {
        // a bell sounds when it swings back: the clapper meets the wall
        r.cool -= h;
        const k = o + (N - 1) * 3, vx = (pos[k] - old[k]) / h, vz = (pos[k + 2] - old[k + 2]) / h, v = Math.hypot(vx, vz);
        r.peak = Math.max(r.peak, v);
        if (vx * r.wasX + vz * r.wasZ < 0 && r.peak > 1.5 && r.cool <= 0) {
          const pw = Math.min(1, r.peak / 7);
          r.cool = 0.35;
          tmp.set(pos[k], pos[k + 1] - 0.5, pos[k + 2]);
          if (r.low >= 0) rung(low[r.low], 'wind', pw * 0.7); else if (r.peak > 2.4) { r.cool = 1.6; sound('bell.high', tmp, pw * 0.5, 1.6 - r.size * 0.8); }
          r.peak = 0;
        }
        if (v > 0.25) { r.wasX = vx; r.wasZ = vz; } else r.peak *= 0.96;
      }
    }
    // the great bell on its axle
    const s = bellState;
    s.v += (-3.6 * Math.sin(s.a) - s.v * (s.left > 0 ? 0.12 : 0.42) - wind.gust * 0.05) * h;
    s.a += s.v * h;
    if (s.left > 0) { s.t -= h; if (s.t <= 0) strikeGreat(); }
  }

  let greatGain = 1;
  function strikeGreat() {
    const s = bellState;
    s.left--; s.n++; s.t = s.gap;
    s.v += (s.v >= 0 ? 1 : -1) * Math.max(0.35, 1.15 - Math.abs(s.v) * 0.6);
    sound('bell.great', greatPos, greatGain);
    G.fx?.burst?.('snow', greatPos, { n: 30, speed: 3 });
    G.cathedral?.pulse?.(0.7);
    for (const r of ropes) if (r.kind === 'chain') { const k = r.o + (N - 1) * 3; old[k] -= 0.024; old[k + 2] -= 0.028; }
    bus.emit('bell:toll', { n: s.n, of: s.of, pos: greatPos });
  }

  // a bell that has not been rung yet stirs when you come near it
  function stir(dt) {
    const p = G.player?.pos; if (!p || G.state !== 'fight') return;
    for (const b of low) {
      if (b.wait > 0) { b.wait -= dt; continue; }
      if (b.rung || b.rope.loose || b.rope.cool > 0) continue;
      const dx = b.pos.x - p.x, dz = b.pos.z - p.z, d = Math.hypot(dx, dz);
      if (d > 5) continue;
      b.wait = 7; b.rope.cool = 1.2;
      kick(b.rope, (-dz / (d + 0.01)) * 1.7, 0, (dx / (d + 0.01)) * 1.7);
      sound('bell.low', b.pos, 0.16, LOW_PITCH[b.i]);
      G.fx?.burst?.('gold', b.pos, { n: 5, speed: 0.6, size: 0.6 });
    }
  }

  // blades and staffs that pass through a bell ring it
  function blades() {
    const pl = G.player, bo = G.boss;
    const sw = pl?.sword, cz = bo?.crozier;
    for (const b of low) {
      const k = b.rope.o + (N - 1) * 3;
      b.pos.set(pos[k], pos[k + 1] - 0.45, pos[k + 2]);
      if (b.rope.cool > 0 || b.rope.loose) continue;
      if (sw?.tip && swinging && hitThisSwing[b.i] !== swingId && segDist2(b.pos, sw.base, sw.tip) < 0.62 * 0.62) {
        struck(b);
      } else if (cz?.tip && bo.move?.stage === 'active' && segDist2(b.pos, cz.base, cz.tip) < 0.9 * 0.9) {
        b.rope.cool = 0.6;
        tmp.subVectors(cz.tip, lastCroz); tmp.y = 0; if (tmp.lengthSq() > 1e-5) tmp.normalize();
        kick(b.rope, tmp.x * 11, 2, tmp.z * 11);
        rung(b, 'boss', 1);
      }
    }
    if (cz?.tip) lastCroz.copy(cz.tip);
    // his staff also tears the garlands down where they hang low
    if (cz?.tip && bo.move?.stage === 'active') for (const r of ropes) {
      if (r.kind !== 'garland' || r.cut >= 0) continue;
      for (let i = 2; i < N - 2; i++) {
        const k = r.o + i * 3; tmp2.set(pos[k], pos[k + 1], pos[k + 2]);
        if (tmp2.y > 6.5) continue;
        cutAt.copy(tmp2);
        if (segDist2(cutAt, cz.base, cz.tip) < 0.3) { cut(r, i); break; }
      }
    }
  }
  const cutAt = new THREE.Vector3(), due = []; let dueT = 0;
  function struck(b) {
    const yaw = G.player?.yaw || 0;
    hitThisSwing[b.i] = swingId; b.rope.cool = 0.4;
    kick(b.rope, Math.sin(yaw) * 6.5, 1.2, Math.cos(yaw) * 6.5);
    G.hitstop?.(0.05); G.cam?.shake?.(0.12, 0.2); G.input?.rumble?.(0.3, 0.7, 120);
    rung(b, 'player', 1);
  }
  let swinging = false, swingEnd = 0;

  function cut(r, i) {
    if (r.cut >= 0) return;
    r.cut = i;
    const k = r.o + i * 3;
    tmp.set(pos[k], pos[k + 1], pos[k + 2]);
    for (let j = Math.max(1, i - 3); j < Math.min(N - 1, i + 4); j++) r.out[j] = 99;
    sound('bell.jingle', tmp, 0.9);
    G.fx?.burst?.('splinter', tmp, { n: 12, speed: 3 }); G.fx?.burst?.('snow', tmp, { n: 20, speed: 2 });
    bus.emit('break', { pos: tmp.clone(), kind: 'garland' });
  }

  let dark = false, darkT = 0;
  function upload(dt, blend) {
    const burn = uni.uBurn.value, soft = Math.min(1, dt * 24);
    for (const r of ropes) {
      const a = r.row * 2 * N * 4, b = a + N * 4, rh = (r.row * 0.618034) % 1, lit = r.kind === 'garland';
      for (let i = 0; i < N; i++) {
        const k = r.o + i * 3, q = (r.row * N + i) * 4, t = a + i * 4, u = b + i * 4;
        tex[t] = prev[k] + (pos[k] - prev[k]) * blend;
        tex[t + 1] = prev[k + 1] + (pos[k + 1] - prev[k + 1]) * blend;
        tex[t + 2] = prev[k + 2] + (pos[k + 2] - prev[k + 2]) * blend;
        tex[u + 2] = i === r.cut ? 1 : 0;
        if (!lit) continue;
        let want = r.out[i] > 0 ? 0 : 1;
        if (burn > 0) {
          const along = rh > 0.5 ? i / (N - 1) : 1 - i / (N - 1);
          if (burn * 1.6 - rh * 0.45 - along > 0) want = (i * 7 + r.row * 3) % 5 < 2 ? 0.7 : 0;    // most of them burst
        }
        if (dark && Math.hypot(pos[k], pos[k + 2] + 34) < darkT * 80) want = 0;                   // the night runs outwards from the tree
        tex[t + 3] += (want - tex[t + 3]) * Math.min(1, dt * (want ? (burn > 0 ? 7 : 2.5) : 14));
        tex[u] += (swing[q] - tex[u]) * soft; tex[u + 1] += (swing[q + 1] - tex[u + 1]) * soft;
      }
    }
    ropeTex.needsUpdate = true;
  }

  let calm = null;                                             // the ropes at rest, made once
  function resetAll() {
    for (const r of ropes) { r.cut = -1; r.loose = 0; r.cool = 0; r.peak = 0; r.out.fill(0); }
    if (!calm) {
      for (const r of ropes) layRope(r);
      for (let i = 0; i < 60; i++) step(H);
      calm = pos.slice();
    }
    pos.set(calm); old.set(calm); prev.set(calm); swing.fill(0);
    bellState.a = bellState.v = bellState.left = bellState.n = 0;
    for (const b of low) { b.rung = false; b.wait = 0; }
    rungCount = 0; uni.uBurn.value = uni.uEmber.value = 0; burnLen = 0; burnT = 0; uni.uWarm.value = 1; swinging = false;
    dark = false; darkT = 0; sawDark = false; due.length = 0; morning = false; greatGain = 1; acc = 0;
    for (const r of ropes) { r.cool = 0; r.peak = 0; }
    upload(1, 1);
  }
  let sawDark = false, morning = false, carillonT = 0;

  // Column i broke: chain and garlands lose their hook.
  function drop(i) {
    for (const r of ropes) {
      if (r.colA === i && !(r.loose & 1)) { r.loose |= 1; if (r.kind === 'chain' && r.size) { tmp.fromArray(pos, r.o + (N - 1) * 3); sound('chain.rattle', tmp, 1); } }
      if (r.colB === i) r.loose |= 2;
      if (r.kind === 'garland' && (r.colA === i || r.colB === i)) for (let j = 0; j < N; j++) if (rnd() < 0.6) r.out[j] = 99;
    }
  }

  const api = {
    object: root, low,
    greatPos,
    // rings `count` times; the first stroke comes at once
    toll(count = 1, gap = 2.2, gain = 1) { const s = bellState; greatGain = gain; s.of = count; s.n = 0; s.left = count; s.gap = gap; s.t = 0; },
    ring(i, power = 1) { const b = low[i]; if (!b) return; b.rope.cool = 0.4; kick(b.rope, rnd(-3, 3), 0, rnd(-3, 3)); rung(b, 'wind', power); },
    drop,
    // the direction a swing should take, if the player stands at a bell he has not rung yet and is not busy with him; else null
    aimYaw(p, bossDist = 99) {
      if (bossDist < 4.2) return null;
      for (const b of low) {
        if (b.rung || b.rope.loose) continue;
        const dx = b.pos.x - p.pos.x, dz = b.pos.z - p.pos.z;
        if (dx * dx + dz * dz < 2.3 * 2.3) return Math.atan2(dx, dz);
      }
      return null;
    },
    burn(seconds = 7) { burnLen = Math.max(0.1, seconds); burnT = 0; },
    cutNear(p, radius = 2) {
      for (const r of ropes) if (r.kind === 'garland' && r.cut < 0) for (let i = 2; i < N - 2; i++) {
        const k = r.o + i * 3; if (Math.hypot(pos[k] - p.x, pos[k + 1] - p.y, pos[k + 2] - p.z) < radius) { cut(r, i); break; }
      }
    },
    reset: resetAll,
    update(dt) {
      if (G.state === 'title') dt = Math.min(0.05, G.rdt || 0);
      if (wind.ticks === api._seen) wind.update(dt);           // nobody else moves the air yet
      if (dt > 0) {
        uni.uTime.value = (uni.uTime.value + dt) % 1000;
        swinging = G.time < swingEnd;
        acc = Math.min(acc + dt, 0.1);
        while (acc >= H) { step(H); acc -= H; }
        if (dark) { darkT += dt; uni.uWarm.value = Math.max(0, uni.uWarm.value - dt * 2); }
        if (morning) {                                           // the night is over: every bell in the ring
          carillonT -= dt;
          if (carillonT <= 0 && morning > 0) {
            carillonT = rnd(0.42, 0.85); morning--;
            const r = chains[Math.floor(rnd(chains.length))];
            if (r.size && !r.loose) { r.cool = 0.3; kick(r, rnd(-4, 4), 0.5, rnd(-4, 4)); const k = r.o + (N - 1) * 3; tmp.set(pos[k], pos[k + 1] - 0.5, pos[k + 2]);
              sound(r.low >= 0 ? 'bell.low' : 'bell.high', tmp, 0.4, r.low >= 0 ? [1, 1.26, 1.335, 1.498][r.low] : [0.75, 1, 1.26, 1.5][Math.floor(rnd(4))]); }
          }
        }
        blades(); stir(dt);
        if (due.length && (dueT -= dt) <= 0) { for (const b of due) if (hitThisSwing[b.i] !== swingId && !b.rope.loose) struck(b); due.length = 0; }
        if (burnLen > 0) {
          burnT += dt; uni.uBurn.value = Math.min(1, burnT / burnLen);
          uni.uWarm.value += (0.5 - uni.uWarm.value) * Math.min(1, dt * 3);
          sparkT -= dt;
          if (uni.uBurn.value < 1 && sparkT <= 0) {            // sparks fall from the burning front
            sparkT = 0.07;
            const r = ropes[Math.floor(rnd(GARLANDS))], rh = (r.row * 0.618034) % 1;
            let along = uni.uBurn.value * 1.6 - rh * 0.45;
            if (along > 0 && along < 1) {
              if (rh <= 0.5) along = 1 - along;
              const k = r.o + Math.round(along * (N - 1)) * 3;
              G.fx?.burst?.('embers', tmp.set(pos[k], pos[k + 1], pos[k + 2]), { n: 3, speed: 1.2 });
            }
          }
        }
        upload(dt, acc / H);
        great.rotation.x = bellState.a + bellState.v * acc;
      }
      api._seen = wind.ticks;
    },
  };

  // ---------- what the world does to them ----------
  bus.on('player:swing', () => {
    swingId++; swingEnd = G.time + 0.22;
    const p = G.player; if (!p?.pos) return;
    for (const b of low) {
      const dx = b.pos.x - p.pos.x, dz = b.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < 2.2 && (dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) / (d + 1e-5) > 0.45) due.push(b);
    }
    dueT = 0.05;
  });
  bus.on('impact', (e) => {
    if (!e?.pos) return;
    const p = Math.min(1.5, e.power ?? 1);
    for (const r of chains) {
      const k = r.o + (N - 1) * 3, dx = pos[k] - e.pos.x, dz = pos[k + 2] - e.pos.z, d = Math.hypot(dx, dz) + 0.1;
      if (d < 22) { const f = (p * 3.4) / (1 + d * 0.16); kick(r, (dx / d) * f, f * 0.3, (dz / d) * f); }
    }
  });
  // phase two: first every light dies, then he roars and fire runs along the garlands
  const ignite = (seconds) => { dark = false; uni.uEmber.value = 1; api.burn(seconds); };
  bus.on('p2:dark', (e) => { sawDark = true; if (!e?.skipped) { dark = true; darkT = 0; } });
  bus.on('p2:roar', (e) => { if (burnLen === 0) ignite(e?.skipped ? 0.1 : 6.5); });
  bus.on('boss:phase', (e) => { if (e?.n === 2 && burnLen === 0 && (!sawDark || e.skipped)) ignite(e.skipped ? 0.1 : 6.5); });
  bus.on('state', (e) => { if (e?.now === 'fight' && dark) ignite(0.1); });
  bus.on('player:death', () => api.toll(1, 2, 0.55));
  bus.on('kill:dawn', (e) => { uni.uEmber.value = 0; uni.uWarm.value = 1; api.toll(e?.skipped ? 1 : 4, 2.6, 0.5); morning = e?.skipped ? 0 : 14; carillonT = 1.2; });
  bus.on('column:break', (e) => { if (e && e.i >= 0) drop(e.i); });
  bus.on('quality', (e) => {
    const k = e?.level === 'low' ? 0.5 : e?.level === 'medium' ? 0.75 : 1;
    for (const m of needles) m.geometry.instanceCount = Math.floor(m.geometry.attributes.aRope.count * k);
  });
  resetAll();
  return api;
}
