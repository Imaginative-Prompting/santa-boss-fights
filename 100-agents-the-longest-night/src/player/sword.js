// @module key=sword order=26
// The knight's longsword "Mistletoe": one mesh, one material, one draw call.
// It answers to the fight: runes along the fuller burn down like a fuse while a perfect dodge's damage bonus lasts and climb
// while a heavy blow is charged; blood gathers towards the point, frost creeps over a blade that is not used and bursts off
// with the first hit, deflecting his molten crozier leaves the steel glowing, and every death is one more notch by the guard.
// Local space: origin = grip, +Y = point (tip y 1.15), +Z = cutting edge, flats face +-X.
import * as THREE from 'three';
import { Builder, lin, seeded } from './geo.js';

const Y0 = 0.092, Y1 = 1.15, LEN = Y1 - Y0;           // blade from guard to point
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

/* ------------------------------------------------ shared noise ------------------------------------------------ */
let _noise = null;
/** 128x128 tileable noise: r = soft, g = medium, b = fine, a = white. Shared by sword and lantern. */
export function noiseTex() {
  if (_noise) return _noise;
  const N = 128, d = new Uint8Array(N * N * 4), r = seeded(77);
  const layer = (cells) => {
    const L = new Float32Array(cells * cells); for (let i = 0; i < L.length; i++) L[i] = r();
    return (x, y) => { const X = x / N * cells, Y = y / N * cells, xi = Math.floor(X), yi = Math.floor(Y), f = X - xi, g = Y - yi, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
      const at = (i, j) => L[(((yi + j) % cells) * cells) + ((xi + i) % cells)]; return mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), v); };
  };
  const a = layer(8), b = layer(16), c = layer(32), e = layer(64);
  for (let y = 0, i = 0; y < N; y++) for (let x = 0; x < N; x++, i += 4) {
    d[i] = 255 * (a(x, y) * 0.6 + b(x, y) * 0.28 + c(x, y) * 0.12); d[i + 1] = 255 * (b(x, y) * 0.6 + c(x, y) * 0.4); d[i + 2] = 255 * (c(x, y) * 0.4 + e(x, y) * 0.6); d[i + 3] = 255 * r();
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true; return (_noise = t);
}

/* ------------------------------------------------ engraving ------------------------------------------------ */
// Twelve invented signs, strokes on a 2 x 4 grid. Red channel: signs, green: border lines, blue: one notch per death.
const SIGNS = [
  [[1, 0, 1, 4], [1, 4, 0, 3], [1, 4, 2, 3]], [[0, 0, 0, 4], [0, 4, 2, 3], [2, 3, 0, 2]], [[1, 0, 1, 4], [0, 1, 2, 3]], [[0, 0, 0, 4], [2, 0, 2, 4], [0, 3, 2, 1]],
  [[1, 0, 1, 4], [0, 4, 2, 2], [0, 2, 2, 4]], [[0, 0, 1, 4], [1, 4, 2, 0]], [[1, 0, 1, 4], [1, 2, 2, 4], [1, 2, 0, 4]], [[0, 4, 2, 2], [2, 2, 0, 0]],
  [[1, 0, 1, 4], [0, 3, 1, 4], [1, 0, 2, 1]], [[0, 1, 1, 0], [1, 0, 2, 1], [2, 1, 1, 4], [1, 4, 0, 1]], [[0, 0, 2, 4], [0, 4, 2, 0]], [[1, 0, 1, 4], [0, 1, 1, 2], [2, 1, 1, 2], [1, 4, 0, 3], [1, 4, 2, 3]],
];
const RUNE_W = 64, RUNE_H = 1024;
function drawRunes(ctx, notches) {
  ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, RUNE_W, RUNE_H);
  ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'square'; ctx.lineJoin = 'miter';
  const Y = (v) => RUNE_H * (1 - v);                       // canvas y grows down, the blade grows up
  // border lines and little stars between the signs
  ctx.strokeStyle = '#0f0'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(5, Y(0.085)); ctx.lineTo(5, Y(0.6)); ctx.moveTo(59, Y(0.085)); ctx.lineTo(59, Y(0.6)); ctx.stroke();
  const n = SIGNS.length, a = 0.095, b = 0.6, step = (b - a) / n;
  ctx.strokeStyle = '#f00'; ctx.lineWidth = 6.5;
  for (let i = 0; i < n; i++) {
    const y = a + step * i, h = step * 0.62;
    ctx.beginPath(); for (const [x0, y0, x1, y1] of SIGNS[i]) { ctx.moveTo(15 + x0 * 17, Y(y + h * y0 / 4)); ctx.lineTo(15 + x1 * 17, Y(y + h * y1 / 4)); } ctx.stroke();
    const cy = Y(y + step * 0.81); ctx.fillStyle = '#f00'; ctx.beginPath(); ctx.moveTo(32, cy - 6); ctx.lineTo(37, cy); ctx.lineTo(32, cy + 6); ctx.lineTo(27, cy); ctx.fill();
  }
  // the tally: cut across the flat just above the guard, in fives, the fifth one slanted
  ctx.strokeStyle = '#00f'; ctx.lineWidth = 2.6;
  for (let i = 0; i < Math.min(notches, 25); i++) {
    const g = Math.floor(i / 5), k = i % 5, y = 0.012 + g * 0.0148;
    ctx.beginPath();
    if (k < 4) { ctx.moveTo(14 + k * 10, Y(y)); ctx.lineTo(15 + k * 10, Y(y + 0.0105)); } else { ctx.moveTo(7, Y(y + 0.002)); ctx.lineTo(52, Y(y + 0.009)); }
    ctx.stroke();
  }
}

/* ------------------------------------------------ geometry ------------------------------------------------ */
const NICKS = [[0.31, 1, 0.0028, 0.006], [0.47, 1, 0.0019, 0.005], [0.52, -1, 0.0024, 0.006], [0.66, 1, 0.0034, 0.008], [0.71, 1, 0.0016, 0.004], [0.78, -1, 0.0021, 0.005], [0.84, 1, 0.0022, 0.005]];
const halfWidth = (s) => mix(0.0315, 0.0205, Math.pow(s, 0.9)) * (s > 0.84 ? 1 - Math.pow((s - 0.84) / 0.16, 1.75) : 1);
const halfThick = (s) => Math.max(0.0003, mix(0.0062, 0.0033, s) * (s > 0.88 ? Math.sqrt(Math.max(0, 1 - Math.pow((s - 0.88) / 0.12, 2.4))) : 1));
const fullerDepth = (s) => ss(0.0, 0.03, s) * (1 - ss(0.6, 0.665, s));
const FULLER = 0.36;                                       // share of the half width

function buildBlade(b) {
  const vs = new Set([0, 1]); for (let i = 0; i <= 24; i++) vs.add(i / 24); for (let i = 0; i <= 9; i++) vs.add(0.86 + 0.14 * i / 9);
  for (const [y, , , w] of NICKS) for (const k of [-1, 0, 1]) vs.add(y + w * k);
  const V = [...vs].sort((p, q) => p - q), white = [1, 1, 1], nv = V.length - 1;
  const edgeZ = (s, side) => { let w = halfWidth(s); for (const [y, sd, d, wd] of NICKS) if (sd === side) w -= d * Math.max(0, 1 - Math.abs(s - y) / wd); return Math.max(0, w); };
  const blunt = (s) => 0.5 * (1 - ss(0.04, 0.075, s)) + 0.02;
  const sh = (s) => mix(0.62, 0.05, ss(0.58, 0.8, s));      // the flat narrows to a ridge towards the point
  const ext = (sx) => (u, v, P) => [P.z / Math.max(1e-4, halfWidth(v)), v, sx];
  for (const face of [1, -1]) for (const side of [1, -1]) {
    const out = (p, o) => o.set(face, 0, side * 0.3);
    b.grid(2, nv, (u, s, o) => { const w = halfWidth(s), t = halfThick(s), z0 = edgeZ(s, side), z1 = Math.min(z0, w * sh(s)); o.set(face * mix(t * blunt(s), t, u), Y0 + s * LEN, side * mix(z0, z1, u)); },
      { vs: V, col: white, mat: [0.2, 1, 1, 1], outward: out, extFn: ext(1) });
    b.grid(1, nv, (u, s, o) => { const w = halfWidth(s), t = halfThick(s), a = sh(s), f = Math.min(a, FULLER); o.set(face * t, Y0 + s * LEN, side * w * mix(a, f, u)); },
      { vs: V, col: white, mat: [0.34, 1, 1, 1], outward: out, extFn: ext(0.5) });
    b.grid(3, nv, (u, s, o) => { const w = halfWidth(s), t = halfThick(s), f = Math.min(sh(s), FULLER), k = 1 - u; o.set(face * t * (1 - 0.56 * fullerDepth(s) * Math.sqrt(Math.max(0, 1 - k * k))), Y0 + s * LEN, side * w * f * k); },
      { vs: V, col: white, mat: [0.42, 1, 1, 0.8], outward: out, extFn: ext(0) });
    if (face === 1) b.grid(1, nv, (u, s, o) => { const t = halfThick(s) * blunt(s); o.set(mix(-t, t, u), Y0 + s * LEN, side * edgeZ(s, side)); },
      { vs: V, col: white, mat: [0.16, 1, 1, 1], outward: (p, o) => o.set(0, 0, side), extFn: ext(1) });
  }
}

const TAIL_N = 6, TAILS = 2;
function buildHilt(b) {
  const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
  const steel = lin(0x7b8496), dark = lin(0x4a5162), brass = lin(0xb5853a), leather = lin(0x2a1c15), cord = lin(0x1a1210), cloth = lin(0x6e3430);
  const S = [0.36, 0.95, 0, 1], B = [0.36, 1, 0, 1], L = [0.62, 0, 0, 1];
  // quillons: swept a little towards the point, flared and split at the ends
  for (const s of [1, -1]) {
    b.bar((t, o) => o.set(0, 0.079 + 0.019 * Math.pow(t, 2.2), s * (0.012 + 0.108 * t)), (t) => [mix(0.0088, 0.0062, ss(0, 0.75, t)) + 0.0035 * ss(0.78, 1, t), mix(0.0100, 0.0070, ss(0, 0.7, t)) + 0.0055 * ss(0.78, 1, t)], X, Y, { n: 12, col: steel, mat: S, chamfer: 0.42 });
    b.sphere(0, 0.099, s * 0.1255, 0.0072, { col: brass, mat: B, seg: 10, rings: 6 });
    b.wire((t, o) => { const a = t * Math.PI * 2; o.set(Math.cos(a) * 0.0084, 0.0925 + Math.sin(a) * 0.0100, s * 0.104); }, 0.0016, { n: 14, seg: 5, col: brass, mat: B, closed: true });
  }
  // centre block with a pointed langet lying on each flat of the blade
  b.bar((t, o) => o.set(0, 0.079, mix(-0.030, 0.030, t)), (t) => [0.0125 + 0.0022 * Math.sin(t * Math.PI), 0.0120 + 0.0030 * Math.sin(t * Math.PI)], X, Y, { n: 6, col: steel, mat: S, chamfer: 0.36 });
  for (const f of [1, -1]) {
    const c = new THREE.Vector3(0, 0.1, 0), pt = (x, y, z) => new THREE.Vector3(f * x, y, z), top = pt(0.0060, 0.150, 0), l = pt(0.0066, 0.088, 0.0135), r = pt(0.0066, 0.088, -0.0135), ridge = pt(0.0118, 0.094, 0);
    b.tri(top, l, ridge, c, dark, S); b.tri(top, ridge, r, c, dark, S);
    // eight-pointed star in brass, on the block and larger on the pommel
    for (const [cy, R, q, x0, x1] of [[0.0785, 0.0115, 0.0050, 0.0148, 0.0182], [-0.186, 0.0200, 0.0085, 0.0125, 0.0178]]) for (let i = 0; i < 16; i++) {
      const at = (k) => { const a = (k / 16) * Math.PI * 2, rr = k % 2 ? q : (k % 4 ? R * 0.72 : R); return pt(x0, cy + Math.cos(a) * rr, Math.sin(a) * rr); };
      b.tri(pt(x1, cy, 0), at(i), at(i + 1), new THREE.Vector3(0, cy, 0), brass, B);
    }
  }
  // grip: waisted wood under a strap wound around it, three cord risers
  const rG = (v) => 0.0128 + 0.0022 * Math.sin(Math.min(1, v * 1.05) * Math.PI) + 0.0012 * (1 - v);
  b.grid(14, 56, (u, v, o) => {
    const y = mix(-0.158, 0.068, v), a = u * Math.PI * 2, w = (y * 62 + u) % 1, f = w < 0 ? w + 1 : w;
    let r = rG(v) + 0.0011 * Math.pow(Math.sin(f * Math.PI), 0.35) - 0.0004;
    for (const c of [0.04, 0.5, 0.96]) r += 0.0017 * Math.exp(-Math.pow((v - c) / 0.014, 2));
    o.set(Math.cos(a) * r, y, Math.sin(a) * r * 1.22);
  }, { col: leather, mat: L, outward: (p, o) => o.set(p.x, 0, p.z), colFn: (u, v) => { const y = mix(-0.158, 0.068, v), w = (y * 62 + u) % 1, f = w < 0 ? w + 1 : w, k = 0.55 + 0.6 * Math.sin(f * Math.PI); return Math.abs(v - 0.5) < 0.012 ? cord : [leather[0] * k, leather[1] * k, leather[2] * k]; } });
  // wheel pommel, axis across the flats, with a peened button
  b.place(new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(0, -0.186, 0));
  b.lathe([[0.0001, -0.0128], [0.0215, -0.0128], [0.0285, -0.0078], [0.0305, 0], [0.0285, 0.0078], [0.0215, 0.0128], [0.0001, 0.0128]], 28, { col: steel, mat: S });
  b.place(null);
  b.lathe([[0.0001, -0.2250], [0.0052, -0.2225], [0.0062, -0.2175], [0.0050, -0.2130]], 10, { col: brass, mat: B });
  b.lathe([[0.0150, -0.166], [0.0165, -0.161], [0.0150, -0.156]], 14, { col: steel, mat: S });
  // mistletoe, bound under the guard on the outer side: pairs of leaves and pale berries
  const leafC = lin(0x24382c), leafD = lin(0x16261f), berry = lin(0xc9cfd0), r = seeded(9), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  for (let i = 0; i < 9; i++) {
    const a = -0.7 + i * 0.2 + r() * 0.25, up = 0.35 + r() * 0.9, len = 0.032 + r() * 0.016;
    M.compose(new THREE.Vector3(-0.0165, 0.050 - i * 0.0012, 0.004 * (i % 3 - 1)), Q.setFromEuler(E.set(a * 1.5, 0, 1.15 + up * 0.75, 'YXZ')), new THREE.Vector3(1, 1, 1));
    b.place(M).grid(4, 7, (u, v, o) => { const w = 0.0058 * Math.sin(Math.pow(v, 0.72) * Math.PI) * (u * 2 - 1); o.set(-0.010 * v * v - 0.16 * Math.abs(w), v * len, w); }, { col: leafC, mat: [0.55, 0, 0, 1], outward: (p, o) => o.set(-1, 0, 0), colFn: (u, v) => { const k = Math.abs(u * 2 - 1); return [mix(leafC[0], leafD[0], k), mix(leafC[1], leafD[1], k), mix(leafC[2], leafD[2], k)]; } });
  }
  b.place(null);
  for (const [x, y, z, q] of [[-0.0245, 0.050, 0.003, 0.0046], [-0.0262, 0.043, -0.004, 0.0042], [-0.0232, 0.041, 0.008, 0.0040], [-0.0290, 0.049, -0.006, 0.0038]]) b.sphere(x, y, z, q, { col: berry, mat: [0.3, 0, 0, 1], seg: 8, rings: 6 });
  for (let i = 0; i < 4; i++) b.wire((t, o) => { const a = t * Math.PI * 2; o.set(Math.cos(a) * 0.0163, 0.049 + i * 0.0030 + Math.sin(a * 2 + i) * 0.0006, Math.sin(a) * 0.0195); }, 0.0015, { n: 16, seg: 5, col: lin(0x6a5b42), mat: [0.9, 0, 0, 1], closed: true });
  // two torn ribbon tails: their vertices are placed in the vertex shader along simulated threads (aExt = node index, side, tail)
  for (let k = 0; k < TAILS; k++) for (let f = 0; f < 1; f++) b.grid(2, 15, (u, v, o) => o.set(-0.017 + u * 1e-5, 0.052 + v * 1e-5, 0), { col: cloth, mat: [0.92, 0, 2, 1], extFn: (u, v) => [v * (TAIL_N - 1), (u * 2 - 1) * mix(0.0085, 0.0062, v) * (k ? 0.85 : 1), k] });
}

let _geo = null;
export function swordGeometry() {
  if (_geo) return _geo;
  const b = new Builder(); buildBlade(b); buildHilt(b); _geo = b.geometry();
  _geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.45, 0), 1.0);
  return _geo;
}

/* ------------------------------------------------ material ------------------------------------------------ */
const VERT_PARS = /* glsl */`
attribute vec4 aMat; attribute vec3 aExt;
uniform vec3 uRib[${TAIL_N * TAILS}]; uniform vec3 uRibSide;
varying vec4 vSm; varying vec3 vSe; varying vec3 vSo; varying vec3 vSn;
`;
const VERT_NORMAL = /* glsl */`
vSm = aMat; vSe = aExt; vSo = position; vSn = normal;
vec3 swRibPos = vec3(0.);
if (abs(aMat.z - 2.) < .5) {
  int rb = int(aExt.z + .5) * ${TAIL_N}; float rf = clamp(aExt.x, 0., ${(TAIL_N - 1).toFixed(1)}); int ri = int(min(floor(rf), ${(TAIL_N - 2).toFixed(1)})); float rt = rf - float(ri);
  vec3 r0 = uRib[rb + ri], r1 = uRib[rb + ri + 1], rp = ri > 0 ? uRib[rb + ri - 1] : r0 * 2. - r1, rn = ri < ${TAIL_N - 2} ? uRib[rb + ri + 2] : r1 * 2. - r0;
  vec3 m0 = (r1 - rp) * .5, m1 = (rn - r0) * .5; float t2 = rt * rt, t3 = t2 * rt;
  swRibPos = r0 * (2. * t3 - 3. * t2 + 1.) + m0 * (t3 - 2. * t2 + rt) + r1 * (3. * t2 - 2. * t3) + m1 * (t3 - t2);
  vec3 rT = normalize(mix(m0, m1, rt) + vec3(1e-5)), rS = normalize(cross(rT, cross(uRibSide, rT) + vec3(1e-5)));
  swRibPos += rS * aExt.y; objectNormal = normalize(cross(rS, rT) + vec3(0., 1e-5, 0.));
}
`;
const FRAG_PARS = /* glsl */`
#define LAMP_FLAME_Y -.176
#define LAMP_WICK_Y -.200
uniform sampler2D uNoise, uRunes;
uniform float uFrost, uBlood, uHeat, uRune, uRuneGain, uFlash, uGleam, uSwTime, uEnv;
uniform float uLampFlame, uSnowTop, uFill, uCocoa; uniform vec3 uMoonV, uRim, uSoot, uLampGlow;
varying vec4 vSm; varying vec3 vSe; varying vec3 vSo; varying vec3 vSn;
float swRough, swMetal; vec3 swEmit;
vec3 swSky(vec3 d) {   // the night as a polished blade sees it: dark sky, pale horizon, blue snow, the moon and a warm window
  vec3 c = mix(vec3(.25, .29, .38), vec3(.050, .064, .098), smoothstep(.0, .55, d.y));
  c = mix(c, vec3(.10, .12, .165), smoothstep(.03, -.30, d.y)); c *= .70 + .9 * smoothstep(-.35, .75, sin(d.x * 5. + d.z * 3.4 + d.y * 2.));
  float m = max(0., dot(d, uMoonV)); c += vec3(.80, .88, 1.06) * (pow(m, 40.) * 2.2 + pow(m, 6.) * .26);
  c += vec3(1., .55, .2) * pow(max(0., dot(d, normalize(vec3(.05, .28, -1.)))), 14.) * .45;
  return c;
}
`;
const FRAG_COLOR = /* glsl */`
#include <color_fragment>
{
  swRough = clamp(vSm.x, .05, 1.); swMetal = clamp(vSm.y, 0., 1.); swEmit = vec3(0.);   // clamped: antialiasing extrapolates at thin edges
  float blade = step(.5, vSm.z) * step(vSm.z, 1.5), tail = step(1.5, vSm.z) * step(vSm.z, 2.5), s = clamp(vSe.y, 0., 1.);
  vec4 nA = texture2D(uNoise, vec2(vSo.z * 3.1 + vSo.x * 5., vSo.y * 2.3)), nB = texture2D(uNoise, vec2(vSo.z * 46. + .37, vSo.y * 1.15 + vSo.x * 9.)), nC = texture2D(uNoise, vec2(vSo.z * 17. + vSo.y * 6., vSo.y * 19. - vSo.x * 21.));
  if (blade > .5) {
    float edge = smoothstep(.70, .97, abs(vSe.x)), bev = step(.75, vSe.z);
    vec3 steel = vec3(.165, .180, .212);                                 // #6D7687
    steel *= .42 + 1.0 * nA.r + (nB.b - .5) * .42;
    float scratch = smoothstep(.70, .86, nB.g) * (.35 + .65 * nA.g);
    steel = mix(steel, vec3(.44, .465, .51), max(bev * .42, scratch * .55));
    steel = mix(steel, vec3(.86, .88, .92), edge * .9);
    swRough = mix(swRough, swRough * .6, edge) + (nA.g - .5) * .16 + scratch * .10;
    float fu = vSe.x / ${FULLER.toFixed(3)} * .5 + .5; float inF = step(abs(vSe.x), ${(FULLER * 1.02).toFixed(3)});
    steel *= mix(1., .58 + .3 * nA.g, inF * (1. - smoothstep(.58, .66, s)));
    vec4 ru = texture2D(uRunes, vec2(vSo.x > 0. ? fu : 1. - fu, s)) * inF;
    float cut = max(max(ru.r, ru.g * .6), 0.);
    steel *= 1. - .78 * cut; swRough = mix(swRough, .85, cut);
    float tally = texture2D(uRunes, vec2(vSo.x > 0. ? vSe.x * .5 + .5 : .5 - vSe.x * .5, s)).b; steel = mix(steel, vec3(.62, .66, .74), tally * .9);
    // light runs along the signs up to uRune, brightest at its front
    float at = (s - .095) / .505, lit = smoothstep(uRune + .015, uRune - .03, at) * step(.001, uRune), front = exp(-pow(abs((at - uRune) / .045), 2.)) * step(.001, uRune);
    float fl = .82 + .18 * sin(uSwTime * 9. + s * 40.) * (nC.r + .4);
    swEmit += (ru.r + ru.g * .30) * (lit * 2.6 + front * 5.) * uRuneGain * fl * mix(vec3(1., .46, .13), vec3(1., .80, .52), front);
    swEmit += inF * (1. - cut) * lit * uRuneGain * vec3(1., .42, .10) * .10;
    // blood: from the point backwards, thick in the fuller, thin streaks on the flats
    float want = uBlood * 1.25, reach = smoothstep(1.02 - want * .95, 1.02 - want * .35, s + (nB.g - .5) * .5), wetB = reach * smoothstep(.62 - .42 * uBlood, .74 - .30 * uBlood, nC.r * .55 + nB.r * .45 + inF * .12);
    steel = mix(steel, mix(vec3(.075, .0035, .005), vec3(.17, .008, .012), nC.g), wetB * .96); swMetal *= 1. - wetB; swRough = mix(swRough, .17, wetB);
    // heat of the molten crozier, fading from the point
    float hot = clamp(uHeat * (smoothstep(.12, .62, s) - .28 * smoothstep(.86, 1., s)) * (.72 + .5 * nA.r), 0., 1.2);
    swEmit += (vec3(2.6, .30, .03) * hot * hot + vec3(1.5, .80, .16) * pow(hot, 5.)) * .95; steel = mix(steel, uSoot, clamp(hot * .6, 0., .6));
    swEmit += uFlash * (edge * 5.5 + .55 + bev * .8) * vec3(1., .80, .50);
    swEmit += uGleam * (.10 + .34 * bev + 1.15 * edge) * smoothstep(-.1, .75, s) * vec3(.70, .82, 1.) * (1. - .85 * wetB);
    diffuseColor.rgb = steel;
  } else {
    diffuseColor.rgb *= .66 + .68 * nC.r; swRough = clamp(swRough + (nC.g - .5) * .3, .12, 1.);
    if (swMetal > .5) { diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.9 + .03, smoothstep(.62, .82, nB.g) * .5); swEmit += uFlash * diffuseColor.rgb * vec3(3., 2.4, 1.5); }
    if (vSm.z < .5 && vSe.x > .5) { // the slit in the flask: the cocoa behind it sinks with every drink (aExt = 1, height, across)
      float lv = uFill * .94 + .012 * sin(uSwTime * 3.1 + vSe.z * 2.), full = smoothstep(lv + .02, lv - .02, vSe.y), rimC = smoothstep(.05, .0, abs(vSe.y - lv)) * step(.02, uFill);
      swEmit += (mix(vec3(.150, .052, .012), vec3(.235, .094, .026), clamp(vSe.y, 0., 1.)) * (1. - .45 * min(1., vSe.z * vSe.z)) * full + vec3(.42, .26, .13) * rimC * .6) * uCocoa;
    }
    if (vSm.z > 3.5) { // the lantern: iron lit from inside (4), wax that glows near the wick (5)
      vec3 toF = vec3(0., LAMP_FLAME_Y, 0.) - vSo; float d2 = dot(toF, toF), in1 = clamp(dot(normalize(toF), normalize(vSn)) * .7 + .3, 0., 1.);
      if (vSm.z > 4.5) swEmit += uLampGlow * vec3(1., .72, .42) * uLampFlame * .75 * exp(-max(0., LAMP_WICK_Y - vSo.y) * 42.);
      else swEmit += uLampGlow * diffuseColor.rgb * uLampFlame * in1 * .0065 / (d2 + .0014);
    }
    float top = clamp((smoothstep(.55, .85, vSn.y + (nA.r - .5) * .9) + smoothstep(.62, .8, nC.r) * .3) * uSnowTop, 0., 1.) * step(vSm.z, 3.5);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .50, .64), top * .8); swMetal *= 1. - top; swRough = mix(swRough, .85, top);
    if (tail > .5) { diffuseColor.rgb *= .8 + .4 * nB.b; if (vSe.x > ${(TAIL_N - 1).toFixed(1)} - .55 * nC.a - .45 * abs(vSe.y) * 120.) discard; }
  }
  // frost creeps out from the guard and the edges; fresh snow lies on what faces up
  float fw = uFrost * 1.5 * (blade > .5 ? (.62 + .38 * min(1., abs(vSe.x))) * (1.1 - .55 * s) : .55) * (1. - tail * .5);
  float fr = smoothstep(1.02 - fw, 1.22 - fw, nC.r * .55 + nA.g * .45 + .10 * nC.b) * step(.004, uFrost);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.50, .58, .70) * (.75 + .5 * nC.b), fr * .82); swMetal *= 1. - fr * .92; swRough = mix(swRough, .78, fr);
  swEmit += fr * (vec3(.040, .054, .080) + step(.985, nC.a) * vec3(.5, .7, 1.) * .5);
}
`;
const FRAG_EMIT = /* glsl */`
#include <emissivemap_fragment>
{
  vec3 sV = normalize(vViewPosition), sR = inverseTransformDirection(reflect(-sV, normal), viewMatrix);
  float nv = clamp(dot(normal, sV), 0., 1.), fres = pow(1. - nv, 5.);
  vec3 blurred = mix(swSky(sR), vec3(.075, .090, .125), clamp(swRough * 1.1 - .14, 0., 1.));
  totalEmissiveRadiance += blurred * mix(diffuseColor.rgb * 2.1, vec3(1.), fres * (1. - swRough)) * swMetal * uEnv;
  totalEmissiveRadiance += uRim * pow(1. - nv, 3.) * mix(.24, .10, swMetal) + swEmit;
}
`;

/** One shader for everything the knight carries in iron and leather. engraved: false = no signs (the lantern). shared: uniforms to use instead. */
export function createSwordMaterial({ engraved = true, shared = null } = {}) {
  let ctx = null, runes;
  if (engraved) {
    const canvas = document.createElement('canvas'); canvas.width = RUNE_W; canvas.height = RUNE_H; ctx = canvas.getContext('2d'); drawRunes(ctx, 0);
    runes = new THREE.CanvasTexture(canvas); runes.colorSpace = THREE.NoColorSpace; runes.anisotropy = 8; runes.generateMipmaps = true; runes.minFilter = THREE.LinearMipmapLinearFilter;
  } else { runes = new THREE.DataTexture(new Uint8Array(4), 1, 1); runes.needsUpdate = true; }
  const u = {
    uNoise: { value: noiseTex() }, uRunes: { value: runes }, uFrost: { value: 0.12 }, uBlood: { value: 0 }, uHeat: { value: 0 }, uRune: { value: 0 }, uRuneGain: { value: 1 },
    uFlash: { value: 0 }, uGleam: { value: 0 }, uSwTime: { value: 0 }, uEnv: { value: 1 }, uMoonV: { value: new THREE.Vector3(-0.45, 0.62, -0.64).normalize() },
    uRim: { value: new THREE.Color(0xbfd2ff) }, uSoot: { value: new THREE.Color(0x15110f) }, uLampFlame: { value: 0 }, uLampGlow: { value: new THREE.Color(1, 0.6, 0.25) }, uSnowTop: { value: 0 }, uFill: { value: 1 }, uCocoa: { value: 0 },
    uRib: { value: Array.from({ length: TAIL_N * TAILS }, (_, i) => new THREE.Vector3(-0.017, 0.052 - (i % TAIL_N) * 0.036, 0)) }, uRibSide: { value: new THREE.Vector3(0, 0, 1) }, ...shared,
  };
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.35, metalness: 1, side: THREE.DoubleSide });
  m.name = 'player_sword';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + VERT_NORMAL)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nif (abs(aMat.z - 2.) < .5) transformed = swRibPos;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS).replace('#include <color_fragment>', FRAG_COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = swRough;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = swMetal;')
      .replace('#include <emissivemap_fragment>', FRAG_EMIT);
  };
  m.customProgramCacheKey = () => 'player_iron_3';
  let notched = 0;
  return { material: m, uniforms: u, setNotches(n) { n = Math.max(0, Math.min(25, n | 0)); if (n === notched || !ctx) return; notched = n; drawRunes(ctx, n); runes.needsUpdate = true; } };
}

/* ------------------------------------------------ the object ------------------------------------------------ */
/** A sword on its own (also for the title, trophies, cinematics): { group, mesh, base, tip, uniforms, setNotches, ribbon(dt, wind) }. */
export function createSword() {
  const mat = createSwordMaterial(), group = new THREE.Group(); group.name = 'sword';
  const mesh = new THREE.Mesh(swordGeometry(), mat.material); mesh.name = 'sword_mesh'; mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; group.add(mesh);
  const base = new THREE.Object3D(); base.position.set(0, 0.2, 0); const tip = new THREE.Object3D(); tip.position.set(0, Y1, 0); group.add(base, tip);
  // ribbon tails: two threads of six knots, simulated in the world and handed to the shader in the sword's own space
  const N = TAIL_N * TAILS, P = Array.from({ length: N }, () => new THREE.Vector3()), O = Array.from({ length: N }, () => new THREE.Vector3()), REST = [0.036, 0.031];
  const anchor = [new THREE.Vector3(-0.0175, 0.053, 0.006), new THREE.Vector3(-0.0175, 0.051, -0.006)], inv = new THREE.Matrix4(), a = new THREE.Vector3(), v = new THREE.Vector3(), last = new THREE.Vector3(1e9, 0, 0);
  let clock = 0, owed = 0, was = 1 / 120;   // time is collected: in a hit freeze a frame is far too short for a step, and every correction would come back as speed
  function ribbon(dt, wind) {
    const w = mesh.matrixWorld; a.setFromMatrixPosition(w);
    const jump = a.distanceToSquared(last) > 4; last.copy(a);
    if (jump) for (let k = 0; k < TAILS; k++) { a.copy(anchor[k]).applyMatrix4(w); for (let i = 0; i < TAIL_N; i++) { const q = k * TAIL_N + i; P[q].copy(a); P[q].y -= i * REST[k]; O[q].copy(P[q]); } }
    owed = Math.min(owed + Math.max(0, dt || 0), 1 / 30); const h = owed;
    if (h > 0.002) {
      owed = 0; clock += h; const sub = 2, st = h / sub, drag = Math.pow(0.12, st), same = Math.min(2, st / was); was = st;
      for (let s = 0; s < sub; s++) for (let k = 0; k < TAILS; k++) {
        const b = k * TAIL_N; P[b].copy(anchor[k]).applyMatrix4(w); O[b].copy(P[b]);
        for (let i = 1; i < TAIL_N; i++) {
          const p = P[b + i], o = O[b + i]; v.subVectors(p, o).multiplyScalar(s ? drag : drag * same); o.copy(p); p.add(v);
          const g = Math.sin(clock * 7.3 + i * 0.9 + k * 2) * 1.5;
          p.x += (((wind ? wind.x : 0.5) + g * 0.6) * 0.9) * st * st; p.y += (-6.5 + g * 0.5) * st * st; p.z += (((wind ? wind.z : 0.3) + g) * 0.9) * st * st;
        }
        for (let it = 0; it < 4; it++) for (let i = 1; i < TAIL_N; i++) {
          const p = P[b + i], q = P[b + i - 1]; v.subVectors(p, q); const d = v.length() || 1e-6, f = (d - REST[k]) / d;
          if (i === 1) p.addScaledVector(v, -f); else { p.addScaledVector(v, -f * 0.6); q.addScaledVector(v, f * 0.4); }
        }
      }
    }
    inv.copy(w).invert(); for (let i = 0; i < N; i++) mat.uniforms.uRib.value[i].copy(P[i]).applyMatrix4(inv);
  }
  return { group, mesh, base, tip, material: mat.material, uniforms: mat.uniforms, setNotches: mat.setNotches, ribbon, tails: P };
}

/* ------------------------------------------------ in the game ------------------------------------------------ */
export default function create(G) {
  const sw = createSword(), u = sw.uniforms, baseW = new THREE.Vector3(), tipW = new THREE.Vector3(), prevTip = new THREE.Vector3(), flick = new THREE.Vector3(), wind = new THREE.Vector3();
  let parent = null, planted = false, buff = 0, buffLen = 2.2, counter = 0, flash = 0, blood = 0, frost = 0.12, heat = 0, rune = 0, gain = 1, idle = 0, gleam = 0, cineRune = -1, heavyGlow = 0;
  sw.group.visible = false; G.scene.add(sw.group);

  const socket = () => { const own = G.playerBody?.bones; if (own) return own.gripR || own.handR || null; const p = G.player; if (!p) return null; const r = p.rig; return p.gripR || r?.gripR || r?.bones?.gripR || r?.nodes?.gripR || (p.group && p.group.getObjectByName('gripR')) || r?.bones?.handR || (p.group && p.group.getObjectByName('handR')) || null; };
  function attach() {
    if (planted) return;
    const s = socket();
    if (s && s !== parent) { parent = s; s.add(sw.group); sw.group.position.set(0, 0, 0); sw.group.quaternion.identity(); sw.group.scale.set(1, 1, 1); sw.group.visible = true; }
  }
  const on = (n, f) => G.bus.on(n, f);
  on('player:perfect', () => { buffLen = buff = G.combat?.buffT || 2.2; flash = Math.max(flash, 0.5); });
  on('player:deflect', () => { flash = 1; counter = 0.5; if ((G.boss?.phase || 1) > 1) heat = Math.max(heat, Math.min(0.72, heat + 0.4)); });
  on('boss:hurt', (e) => {
    if (e?.buffed) { flash = 1; heavyGlow = 1; }
    idle = 0; blood = Math.min(1, blood + (e?.heavy || e?.crit ? 0.26 : 0.13)); if (e?.heavy) heavyGlow = 1;
    if (frost > 0.16) { G.fx?.burst?.('snow', tipW, { n: Math.round(6 + frost * 16), speed: 2.2, size: 0.05 }); frost = Math.max(0, frost - 0.55); }
    if ((G.boss?.phase || 1) > 1) heat = Math.max(heat, Math.min(0.6, heat + (e?.heavy || e?.crit ? 0.42 : 0.27)));   // under the coat he is embers now
  });
  on('fire:blade', (e) => { if (e?.on) { flash = Math.max(flash, 0.6); frost = 0; } });   // drawn through his fire: it burns for some seconds
  on('player:charged', () => { flash = Math.max(flash, 0.55); });
  on('player:swing', () => { // the swing throws off what is on the blade
    if (blood > 0.3) { flick.subVectors(tipW, prevTip); if (flick.lengthSq() > 1e-6) G.fx?.burst?.('blood', tipW, { dir: flick.normalize(), n: 5, speed: 5, size: 0.03 }); }
    blood = Math.max(0, blood - 0.05); idle = 0;
  });

  const api = {
    ...sw, baseW, tipW,
    /** Cinematics: light the signs by hand (0..1), null = back to the fight. */
    setRune(k) { cineRune = k == null ? -1 : k; },
    flash(k = 1) { flash = Math.max(flash, k); },
    setBlood(k) { blood = k; }, setFrost(k) { frost = k; }, setHeat(k) { heat = k; },
    /** Leave it standing in the snow, point down, leaning. Comes back to the hand on reset or with unplant(). */
    plant(x, z, { yaw = 0, lean = 0.16, depth = 0.3, y = 0 } = {}) {
      planted = true; parent = null; G.scene.add(sw.group); sw.group.visible = true;
      sw.group.rotation.set(0, 0, 0); sw.group.quaternion.setFromEuler(new THREE.Euler(Math.PI + lean, yaw, 0, 'YXZ')); sw.group.position.set(0, -Y1 + depth, 0).applyQuaternion(sw.group.quaternion).add(new THREE.Vector3(x, y, z)); sw.group.updateMatrixWorld(true);
    },
    unplant() { planted = false; parent = null; attach(); },
    init() { attach(); G.player?.setSword?.(sw.base, sw.tip); },
    reset() {
      planted = false; parent = null; attach(); buff = counter = flash = blood = heat = idle = rune = heavyGlow = 0; frost = 0.12; cineRune = -1;
      sw.setNotches(G.practice ? 0 : (G.attempt || 1) - 1); u.uEnv.value = G.scene.environment ? 1.15 : 1.4;
    },
    fixed(dt) {
      buff = Math.max(0, buff - dt); counter = Math.max(0, counter - dt); idle += dt;
      const burns = (G.fire?.blade || 0) > 0; heat = burns ? Math.min(0.95, heat + dt * 1.1) : Math.max(0, heat - dt * 0.17);
      if (burns) { frost = 0; blood = Math.max(0, blood - dt * 0.35); }
      heavyGlow = Math.max(0, heavyGlow - dt * 3);
      const warm = (G.boss?.phase || 1) > 1; if (idle > 3) frost = Math.min(warm ? 0.12 : 0.62, frost + dt * 0.022); else if (warm) frost = Math.max(0, frost - dt * 0.1);
    },
    update(dt) {
      if (!parent && !planted) attach();
      const p = G.player, ch = p ? (p.charge ?? 0) : 0;            // 0..1 while a heavy blow is held
      const C = G.combat, bt = C ? (C.buffT || 0) : buff, ct = C ? (C.counterT || 0) : counter, streak = Math.min(12, C?.deflectChain || 0) / 12;
      if (bt > buffLen) buffLen = bt;
      // Signals first, at full glow: the open counter, the bonus of a perfect dodge burning down like a fuse, a heavy blow being charged.
      // Between them the deflects in a row stay on the blade as embers, one sign each: that can last for minutes, so it must never look like a signal.
      const sig = cineRune >= 0 ? cineRune : ct > 0 ? 1 : Math.max(bt > 0 ? bt / buffLen : 0, ch);
      const want = sig > 0 || cineRune >= 0 ? sig : streak > 0 ? 0.06 + streak * 0.94 : 0, r = G.rdt || 0.016;
      rune += (want - rune) * Math.min(1, r * (want > rune ? 16 : 9)); if (rune < 0.004 && want === 0) rune = 0;
      const g = (sig > 0 || streak === 0 ? 1 : 0.4) + (ch >= 0.99 ? 1.2 + Math.sin(G.rtime * 30) * 0.4 : 0) + (ct > 0 ? 0.8 : 0) + heavyGlow * 0.6; gain += (g - gain) * Math.min(1, r * 14);
      flash *= Math.exp(-(dt || r * 0.3) * 8.5); if (flash < 0.003) flash = 0;
      u.uRune.value = rune; u.uRuneGain.value = gain; u.uFlash.value = flash; u.uBlood.value = blood; u.uFrost.value = frost; u.uHeat.value = heat; u.uSwTime.value = G.rtime;
    },
    late(dt) {
      if (!sw.group.visible) return;
      sw.group.updateWorldMatrix(true, true); prevTip.copy(tipW); baseW.setFromMatrixPosition(sw.base.matrixWorld); tipW.setFromMatrixPosition(sw.tip.matrixWorld);
      wind.set(0.5, 0, 0.3); G.wind?.at?.(baseW.x, baseW.y, baseW.z, wind); if (!Number.isFinite(wind.x + wind.z)) wind.set(0.5, 0, 0.3); wind.y = 0; wind.clampLength(0, 9);
      // a fast blade catches the moon: the swing reads as a bright line against the snow
      const step = Math.max(dt || 0, 1e-4), v = dt > 1e-4 ? Math.min(40, prevTip.distanceTo(tipW) / step) : 0, want = Math.min(1, Math.max(0, (v - 5) / 13));
      if (dt > 1e-4) gleam += (want - gleam) * Math.min(1, dt * (want > gleam ? 40 : 11)); u.uGleam.value = 0.10 + gleam * 0.95;
      sw.ribbon(dt, wind);
    },
  };
  return api;
}
