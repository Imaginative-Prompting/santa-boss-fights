// Sculptor: describes each figure as blended distance-field shapes hung on bones, then turns it into a skinned mesh.
// node notes/tools/bake.mjs [santa|hero|deer|sack|all] [cell scale]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HERO, SANTA, SKIRT_N } from '../../src/rigdef.js';
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../assets');
const { sin, cos, sqrt, abs, min, max, exp, floor, atan2, PI, hypot } = Math;
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
function h3(i, j, k) { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 2147483647 ^ 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function noise(x, y, z) {
  const i = floor(x), j = floor(y), k = floor(z); let u = x - i, v = y - j, w = z - k; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  return lerp(lerp(lerp(h3(i, j, k), h3(i + 1, j, k), u), lerp(h3(i, j + 1, k), h3(i + 1, j + 1, k), u), v), lerp(lerp(h3(i, j, k + 1), h3(i + 1, j, k + 1), u), lerp(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), u), v), w) * 2 - 1;
}
const fbm = (x, y, z) => noise(x, y, z) * 0.6 + noise(x * 2.1, y * 2.1, z * 2.1) * 0.3 + noise(x * 4.3, y * 4.3, z * 4.3) * 0.15;
const smin = (a, b, k) => { if (k <= 0) return min(a, b); const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
// ---- shapes
const P = (bone, mat, k, bs, f, op) => ({ bone, mat, k, bs, f, op: op || 'u' });
function ell(bone, mat, c, r, k = 0.05, op) { const m = max(...r); return P(bone, mat, k, [...c, m], (x, y, z) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2]; const k0 = sqrt(a * a + b * b + d * d), k1 = sqrt((a / r[0]) ** 2 + (b / r[1]) ** 2 + (d / r[2]) ** 2); return k1 < 1e-6 ? -min(...r) : k0 * (k0 - 1) / k1; }, op); }
function cap(bone, mat, a, b, ra, rb, k = 0.05, op, sx = 1) {
  const A = [a[0] * sx, a[1], a[2]], B = [b[0] * sx, b[1], b[2]]; const ba = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], L = ba[0] ** 2 + ba[1] ** 2 + ba[2] ** 2;
  const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  return P(bone, mat, k, [...c, hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 2 + max(ra, rb) / min(sx, 1)], (x, y, z) => { x *= sx; const px = x - A[0], py = y - A[1], pz = z - A[2]; const t = clamp((px * ba[0] + py * ba[1] + pz * ba[2]) / L, 0, 1); return hypot(px - ba[0] * t, py - ba[1] * t, pz - ba[2] * t) - lerp(ra, rb, t); }, op);
}
function box(bone, mat, c, h, r, k = 0.02, ry = 0, rx = 0, rz = 0, op) {
  const cy = cos(ry), sy = sin(ry), cx = cos(rx), sx = sin(rx), cz = cos(rz), sz = sin(rz);
  return P(bone, mat, k, [...c, hypot(...h) + r], (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; let t = x * cy - z * sy; z = x * sy + z * cy; x = t; t = y * cx + z * sx; z = -y * sx + z * cx; y = t; t = x * cz + y * sz; y = -x * sz + y * cz; x = t; const qx = abs(x) - h[0], qy = abs(y) - h[1], qz = abs(z) - h[2]; return hypot(max(qx, 0), max(qy, 0), max(qz, 0)) + min(max(qx, qy, qz), 0) - r; }, op);
}
function ring(bone, mat, c, Rx, Rz, r, k = 0.03, ry = 1, tilt = 0) { const ct = cos(tilt), st = sin(tilt); return P(bone, mat, k, [...c, max(Rx, Rz) + r], (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; const t = y * ct + z * st; z = -y * st + z * ct; y = t; const m = hypot(x / Rx, z / Rz); const d = (m - 1) * min(Rx, Rz); return hypot(d, y / ry) * min(1, ry) - r; }); }
const V = { add: (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], n: a => { const l = hypot(...a); return a.map(v => v / l); }, x: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]] };
// materials: colour (sRGB), roughness, metal, fur length (m), detail kind (0 plain,1 wool,2 leather,3 metal,4 skin,5 hair)
const M = {
  red: { c: [122, 10, 12], r: .82, m: 0, d: 1 }, redIn: { c: [40, 6, 8], r: .95, m: 0, d: 1 }, fur: { c: [226, 220, 210], r: .95, m: 0, f: 1, d: 5 }, black: { c: [20, 18, 19], r: .5, m: 0, d: 2 }, iron: { c: [74, 76, 82], r: .42, m: .95, d: 3 }, gold: { c: [212, 152, 58], r: .3, m: 1, d: 3 },
  skin: { c: [150, 116, 104], r: .62, m: 0, d: 4 }, beard: { c: [214, 214, 216], r: .8, m: 0, f: 2, d: 5 }, burlap: { c: [92, 70, 46], r: .95, m: 0, d: 1 }, rope: { c: [130, 104, 66], r: .9, m: 0, d: 1 },
  coal: { c: [48, 45, 50], r: .85, m: 0, d: 1 }, coat: { c: [62, 58, 66], r: .8, m: 0, d: 1 }, leather: { c: [104, 66, 42], r: .6, m: 0, d: 2 }, steel: { c: [128, 130, 140], r: .36, m: .95, d: 3 }, wrap: { c: [140, 126, 106], r: .95, m: 0, d: 1 }, void: { c: [4, 4, 5], r: 1, m: 0, d: 0 }, scarf: { c: [150, 34, 16], r: .9, m: 0, d: 1 },
  ice: { c: [150, 200, 255], r: .3, m: 0, d: 0 },
};
const MN = Object.keys(M);
const J = {}; const joint = (def) => { for (const [n, , p] of def.bones) J[n] = p; return def.bones.map(b => b[0]); };
function both(fn) { return [...fn('L', 1), ...fn('R', -1)]; }

function santa() {
  joint(SANTA); const L = [];
  const fold = (x, y, z) => fbm(x * 3.2, y * 5.5, z * 3.2) * 0.022 + noise(x * 1.7, y * 9 + x * 2, z * 1.7) * 0.012;
  L.push(ell('spine', 'red', [0, 1.9, 0.2], [.79, .64, .71], .1), ell('chest', 'red', [0, 2.36, 0.02], [.68, .48, .52], .2), ell('chest', 'red', [0, 2.5, -.2], [.58, .4, .36], .2), ell('pelvis', 'red', [0, 1.6, .06], [.72, .32, .66], .12));
  L.push(...both((s, m) => [ell('chest', 'red', [m * .46, 2.56, -.02], [.32, .27, .32], .16)]));
  // skirt of the coat: hollow bell, folds, open in front
  const skR = h => lerp(.69, 1.02, h ** .85);
  const skirt = (x, y, z) => { z = (z - .03) / .94; const a = atan2(x, z), r = hypot(x, z), h = clamp((1.62 - y) / 1.2, 0, 1); const f = (.015 + .06 * h) * sin(a * 9 + sin(a * 3 + 1.3) * 1.3 + y * .8) + .02 * h * noise(a * 5, y * 3, 2); return { a, r, h, d: (r - skR(h) - f) * .9, ga: .03 + .2 * h }; };
  L.push(P('SK', 'red', .06, [0, 1.05, 0, 1.35], (x, y, z) => { const q = skirt(x, y, z); let d = q.d; if (y < 1.35) d = max(d, -(q.d + .06)); d = max(d, y - 1.68, .44 - y); return max(d, (q.ga - abs(q.a)) * q.r * .8); }));
  L.push(P('SK', 'fur', .02, [0, .5, 0, 1.3], (x, y, z) => { const q = skirt(x, y, z); return max(hypot(q.d + .02, (y - .48) * .72) - .085, (q.ga - .02 - abs(q.a)) * q.r * .8); }));
  L.push(P('SK', 'fur', .02, [0, 1.05, .8, .9], (x, y, z) => { if (z < 0) return 1; const q = skirt(x, y, z); const e = (abs(q.a) - q.ga - .03) * q.r; return max(hypot(q.d + .02, e * .75) - .07, y - 1.6, .45 - y); }));
  // front strip of the coat, belt, buckle
  L.push(P('spine', 'fur', .02, [0, 2.15, .6, .75], (x, y, z) => { if (z < 0) return 1; const a = x / .79, b = (y - 1.9) / .64, c = (z - .2) / .71; const k = sqrt(a * a + b * b + c * c); let d1 = (k - 1) * .68; const a2 = x / .68, b2 = (y - 2.36) / .48, c2 = (z - .02) / .52; d1 = smin(d1, (sqrt(a2 * a2 + b2 * b2 + c2 * c2) - 1) * .5, .2); return max(hypot(d1, x * .62) - .066, 1.62 - y, y - 2.62); }));
  L.push(ring('pelvis', 'black', [0, 1.6, .09], .745, .7, .035, .01, 2.6));
  L.push(box('pelvis', 'gold', [0, 1.6, .81], [.17, .14, .018], .02, .0), box('pelvis', 'black', [0, 1.6, .835], [.105, .08, .03], .01, 0));
  L.push(box('pelvis', 'gold', [0, 1.6, .85], [.012, .1, .012], .008, 0));
  // harness of sleigh bells across the chest
  for (let i = 0; i < 9; i++) { const t = i / 8, x = lerp(.5, -.56, t), y = lerp(2.6, 1.78, t); let z = .2 + .72 * sqrt(max(.05, 1 - (x / .82) ** 2 - ((y - 1.9) / .74) ** 2)); if (y > 2.3) z = max(z, .5 * sqrt(max(.1, 1 - (x / .7) ** 2 - ((y - 2.36) / .5) ** 2)) + .08); L.push(ell(y > 2.15 ? 'chest' : 'spine', 'gold', [x, y, z + .015], [.052, .052, .052], 0)); }
  { const a = [.52, 2.62, .36], b = [0, 2.2, .86], c = [-.6, 1.74, .72]; L.push(cap('chest', 'black', a, b, .035, .035, 0), cap('spine', 'black', b, c, .035, .035, 0)); }
  // mantle of fur, sleeves, cuffs, gauntlets
  L.push(ring('chest', 'fur', [0, 2.68, .03], .37, .33, .15, .08));
  L.push(...both((s, m) => {
    const sh = J['uarm' + s], el = J['farm' + s], ha = J['hand' + s], f = V.n(V.sub(ha, el)), g = V.add(ha, f, .17), up = [0, 0, 1], side = V.x(f, up);
    const o = [ell('chest', 'fur', [m * .43, 2.72, -.01], [.33, .16, .33], .1), ell('uarm' + s, 'iron', [m * .64, 2.6, 0], [.235, .2, .27], .02),
      cap('uarm' + s, 'red', sh, el, .24, .205, .06), cap('farm' + s, 'red', el, V.add(ha, f, -.12), .205, .225, .08), cap('farm' + s, 'fur', V.add(ha, f, -.15), V.add(ha, f, -.09), .225, .225, .03), cap('farm' + s, 'black', V.add(ha, f, -.12), ha, .125, .115, .02),
      ell('hand' + s, 'black', V.add(ha, f, .1), [.12, .12, .13], .05)];
    for (let i = 0; i < 4; i++) { const z = .085 - i * .058; const c0 = V.add(V.add(g, side, -m * -.085), up, z), c1 = V.add(V.add(g, f, .1), up, z), c2 = V.add(V.add(g, side, -m * .1), up, z); o.push(cap('hand' + s, 'black', c0, c1, .042, .04, .02), cap('hand' + s, 'black', c1, c2, .04, .034, .02)); }
    o.push(cap('hand' + s, 'black', V.add(V.add(ha, f, .06), up, .11), V.add(V.add(g, side, -m * .09), up, .12), .044, .036, .02), box('hand' + s, 'iron', V.add(V.add(ha, f, .1), side, m * .1), [.075, .03, .1], .02, .01, 0, 0, m * -.75));
    return o;
  }));
  // legs, boots
  L.push(...both((s, m) => { const h = J['thigh' + s], k = J['shin' + s], a = J['foot' + s]; return [cap('thigh' + s, 'black', h, k, .23, .17, .05), cap('shin' + s, 'black', k, [a[0], .3, a[2]], .185, .165, .05), cap('shin' + s, 'fur', [a[0], .74, .02], [a[0], .78, .02], .205, .21, .02), ell('foot' + s, 'black', [a[0] + m * .015, .13, .12], [.155, .15, .31], .08), box('foot' + s, 'black', [a[0] + m * .015, .035, .11], [.12, .03, .28], .03, .02), box('foot' + s, 'iron', [a[0] + m * .015, .12, .36], [.09, .07, .05], .04, .02)]; }));
  // head
  const hd = 'head';
  L.push(cap('neck', 'skin', [0, 2.65, .02], [0, 2.95, .08], .19, .18, .05), ell(hd, 'skin', [0, 3.06, .1], [.225, .27, .255], .04), ell(hd, 'skin', [0, 3.05, .37], [.058, .056, .07], .05), cap(hd, 'skin', [0, 3.16, .325], [0, 3.06, .39], .03, .046, .04));
  L.push(...both((s, m) => [ell(hd, 'skin', [m * .115, 3.0, .27], [.09, .07, .085], .05), cap(hd, 'skin', [m * .03, 3.175, .335], [m * .16, 3.165, .27], .04, .034, .04), ell(hd, 'void', [m * .082, 3.108, .345], [.05, .034, .05], .02, 's'), cap(hd, 'beard', [m * .02, 3.19, .372], [m * .19, 3.225, .29], .03, .02, .01), cap(hd, 'beard', [m * .03, 2.985, .39], [m * .2, 2.93, .36], .062, .046, .03), cap(hd, 'beard', [m * .2, 2.93, .36], [m * .3, 2.82, .34], .046, .012, .03), cap(hd, 'beard', [m * .22, 3.1, .13], [m * .2, 2.86, .22], .06, .09, .05)]));
  const S1 = (b, a, c, ra, rb) => cap(b, 'beard', a, c, ra, rb, .1, 'u', .74);
  L.push(S1('beard1', [0, 2.87, .26], [0, 2.56, .57], .185, .235), S1('beard1', [0, 2.56, .57], [0, 2.32, .82], .235, .2), S1('beard2', [0, 2.32, .82], [0, 2.02, .97], .2, .115), S1('beard2', [0, 2.02, .97], [.02, 1.78, .985], .115, .02));
  // hat
  L.push(ring(hd, 'fur', [0, 3.27, .06], .245, .25, .082, .02, 1, -.1), cap(hd, 'red', [0, 3.27, .05], [0, 3.42, .0], .245, .2, .05), cap('hat1', 'red', [0, 3.42, 0], [.01, 3.6, -.14], .2, .145, .08), cap('hat2', 'red', [.01, 3.6, -.14], [.04, 3.6, -.42], .145, .1, .08), cap('hat3', 'red', [.04, 3.6, -.42], [.07, 3.36, -.6], .1, .05, .08), ell('hat3', 'fur', [.07, 3.28, -.62], [.1, .1, .1], .02));
  const disp = (x, y, z, m, d) => { if (m === 'red') return d + fold(x, y, z); if (m === 'fur') return d + fbm(x * 9, y * 9, z * 9) * .022; if (m === 'beard') return d + sin(x * 38 + 5 * noise(x * 3, y * 2.2, z * 3)) * .011 + noise(x * 22, y * 3, z * 9) * .014; if (m === 'skin') return d + fbm(x * 16, y * 24, z * 16) * .006; if (m === 'iron') return d + noise(x * 13, y * 13, z * 13) * .005; return d + noise(x * 7, y * 9, z * 7) * .004; };
  const SKW = (x, y, z) => { const a = (atan2(x, z) / (2 * PI) + 1) % 1 * SKIRT_N, i = floor(a) % SKIRT_N, j = (i + 1) % SKIRT_N, f = a - floor(a), v = ss(1.6, 1.25, y), lo = ss(1.12, .8, y); return [['pelvis', 1 - v], ['ska' + i, (1 - f) * v * (1 - lo)], ['ska' + j, f * v * (1 - lo)], ['skb' + i, (1 - f) * v * lo], ['skb' + j, f * v * lo]]; };
  return { name: 'santa', def: SANTA, prims: L, disp, fnBones: { SK: SKW }, bmin: [-1.75, -.03, -1.2], bmax: [1.75, 3.95, 1.25], cell: .025, soft: .06 };
}
function sack() {
  const L = [ell('root', 'burlap', [0, .0, -.05], [.62, .66, .52], .2), ell('root', 'burlap', [.18, -.3, -.02], [.5, .42, .46], .2), ell('root', 'burlap', [-.22, -.18, .0], [.42, .46, .44], .2), cap('root', 'burlap', [0, .5, 0], [.03, .82, .06], .22, .1, .12), cap('root', 'burlap', [.03, .82, .06], [.05, 1.02, .1], .1, .24, .08), ring('root', 'rope', [.03, .83, .06], .12, .12, .035, .01),
    box('root', 'burlap', [.32, .1, -.3], [.16, .16, .16], .03, .12, .5, .4, .2), box('root', 'burlap', [-.3, .16, -.28], [.14, .19, .14], .03, .12, .9, -.3, .5), box('root', 'burlap', [.05, -.3, -.38], [.2, .13, .13], .03, .12, .2, .2, .6), box('root', 'burlap', [.4, -.3, .1], [.12, .16, .16], .03, .1, .2, .6, .1)];
  return { name: 'sack', def: { bones: [['root', '', [0, 0, 0]]] }, prims: L, disp: (x, y, z, m, d) => d + fbm(x * 4, y * 3, z * 4) * .03 + noise(x * 12, y * 5, z * 12) * .008 * ss(.2, .8, y), bmin: [-.85, -.95, -.75], bmax: [.95, 1.35, .7], cell: .027, soft: .05 };
}
function hero() {
  joint(HERO); const L = [];
  L.push(ell('pelvis', 'leather', [0, .98, 0], [.15, .115, .112], .04), cap('spine', 'coat', [0, 1.02, 0], [0, 1.2, 0], .125, .135, .06), ell('chest', 'coat', [0, 1.33, -.005], [.19, .17, .125], .06), ell('chest', 'steel', [0, 1.33, .03], [.165, .14, .115], .01), ell('chest', 'leather', [0, 1.36, -.07], [.15, .14, .075], .02));
  const sk = (x, y, z) => { const a = atan2(x, z), r = hypot(x, z / .9), h = clamp((1.02 - y) / .4, 0, 1); return { a, h, r, d: (r - lerp(.142, .235, h) - (.004 + .02 * h) * sin(a * 7 + sin(a * 2) * 1.5)) * .9, j: .62 + .05 * noise(a * 4, 1, 3) }; };
  L.push(P('TN', 'coat', .02, [0, .82, 0, .36], (x, y, z) => { const q = sk(x, y, z); let d = q.d; if (y < .92) d = max(d, -(q.d + .02)); d = max(d, y - 1.03, q.j - y); return max(d, (.12 + .1 * q.h - abs(abs(q.a) - 0)) * q.r); }));
  L.push(ring('pelvis', 'leather', [0, 1.02, 0], .152, .128, .014, .005, 2.2), box('pelvis', 'steel', [0, 1.02, .138], [.026, .024, .006], .005, 0), cap('chest', 'leather', [.15, 1.45, .09], [-.12, 1.1, .125], .015, .015, .005), box('pelvis', 'leather', [-.15, .95, .06], [.035, .045, .03], .012, .01, .4), box('pelvis', 'leather', [.15, .95, -.05], [.045, .05, .03], .012, .01, 1.2));
  L.push(...both((s, m) => {
    const sh = J['uarm' + s], el = J['farm' + s], ha = J['hand' + s], f = V.n(V.sub(ha, el)), g = V.add(ha, f, .075), up = [0, 0, 1], side = V.x(f, up);
    const o = [cap('uarm' + s, 'coat', sh, el, .068, .052, .03), cap('farm' + s, 'wrap', el, ha, .05, .038, .02), cap('farm' + s, m > 0 ? 'steel' : 'leather', V.add(el, f, .06), V.add(ha, f, -.03), .055, .046, .005), ell('hand' + s, 'leather', V.add(ha, f, .04), [.043, .043, .048], .02)];
    for (let i = 0; i < 4; i++) { const z = .034 - i * .022, c0 = V.add(V.add(g, side, m * .03), up, z), c1 = V.add(V.add(g, f, .038), up, z), c2 = V.add(V.add(g, side, -m * .036), up, z); o.push(cap('hand' + s, 'leather', c0, c1, .0155, .015, .006), cap('hand' + s, 'leather', c1, c2, .015, .013, .006)); }
    o.push(cap('hand' + s, 'leather', V.add(V.add(ha, f, .02), up, .04), V.add(V.add(g, side, -m * .032), up, .046), .016, .013, .008));
    const pr = m > 0 ? 1.12 : .9; o.push(ell('uarm' + s, 'steel', [m * .215, 1.455, 0], [.09 * pr, .072 * pr, .098 * pr], .004), ell('uarm' + s, 'steel', [m * .25, 1.4, 0], [.078 * pr, .06 * pr, .088 * pr], .004));
    const h = J['thigh' + s], k = J['shin' + s], a = J['foot' + s];
    o.push(cap('thigh' + s, 'coal', h, k, .088, .06, .03), cap('shin' + s, 'coal', k, a, .06, .044, .02), cap('shin' + s, 'leather', [k[0], .4, k[2] - .004], a, .064, .05, .006), cap('shin' + s, 'wrap', [k[0], .385, k[2] - .004], [k[0], .36, k[2] - .004], .068, .068, .004), ell('shin' + s, 'steel', [k[0], .5, k[2] + .035], [.048, .062, .04], .008), cap('shin' + s, 'steel', [k[0], .4, k[2] + .036], [a[0], .16, .034], .034, .022, .006), ell('foot' + s, 'leather', [a[0] + m * .004, .05, .045], [.048, .052, .128], .025), box('foot' + s, 'leather', [a[0] + m * .004, .014, .04], [.036, .008, .11], .008, .006));
    return o;
  }));
  // hood: a shell with a dark hollow, cowl and scarf
  const hood = (x, y, z) => { const a = x / .128, b = (y - 1.665) / .158, c = (z + .012) / .15; let d = (sqrt(a * a + b * b + c * c) - 1) * .13; d = smin(d, hypot(x, (y - 1.74) * .9, z + .1) - .075, .08); return d; };
  L.push(cap('neck', 'coal', [0, 1.45, 0], [0, 1.6, 0], .06, .055, .02), ell('head', 'void', [0, 1.65, -.012], [.082, .114, .094], 0));
  L.push(P('head', 'coat', .015, [0, 1.68, -.03, .22], (x, y, z) => { let d = hood(x, y, z); d = max(d, -(d + .027)); const e = hypot(x / .1, (y - 1.645) / .128) - 1; if (z > -.01) d = smax(d, -e * .1, .012); return d; }));
  L.push(ring('chest', 'scarf', [0, 1.5, .0], .1, .092, .045, .02, 1.05, .12), ring('neck', 'scarf', [0, 1.55, .008], .088, .085, .034, .02, 1, -.1), cap('chest', 'scarf', [.06, 1.5, .1], [.09, 1.32, .15], .034, .022, .02), cap('chest', 'scarf', [.09, 1.32, .15], [.1, 1.2, .14], .022, .03, .01));
  const disp = (x, y, z, m, d) => { if (m === 'steel') return d + noise(x * 26, y * 26, z * 26) * .0018; if (m === 'coat' || m === 'coal' || m === 'scarf') return d + fbm(x * 9, y * 16, z * 9) * .0065; if (m === 'wrap') return d + sin((x * .7 + y) * 210) * .0022; if (m === 'leather') return d + noise(x * 22, y * 22, z * 22) * .002; return d; };
  const TN = (x, y, z) => { const v = ss(1.0, .78, y), l = ss(-.1, .1, x); return [['pelvis', 1 - v * .75], ['thighL', v * .75 * l], ['thighR', v * .75 * (1 - l)]]; };
  return { name: 'hero', def: HERO, prims: L, disp, fnBones: { TN }, bmin: [-.78, -.02, -.32], bmax: [.78, 1.92, .32], cell: .0115, soft: .022 };
}
function deer() {
  const L = [], b = 'root', m = 'ice';
  L.push(cap(b, m, [0, 1.25, -.55], [0, 1.3, .45], .27, .3, .15), ell(b, m, [0, 1.22, .55], [.24, .36, .3], .15), ell(b, m, [0, 1.3, -.6], [.25, .3, .3], .15), cap(b, m, [0, 1.42, .62], [0, 1.95, 1.05], .2, .125, .12), cap(b, m, [0, 2.0, 1.08], [0, 1.86, 1.5], .125, .07, .08), ell(b, m, [0, 1.84, 1.52], [.075, .07, .09], .04), cap(b, m, [0, 1.42, -.85], [0, 1.28, -1.02], .07, .03, .04));
  for (const s of [-1, 1]) {
    L.push(cap(b, m, [s * .1, 2.06, 1.02], [s * .26, 2.12, .92], .045, .015, .02));
    const A = [[.07, 2.1, 1.02], [.26, 2.45, .82], [.42, 2.8, .72], [.36, 3.12, .82], [.22, 3.3, .98]]; for (let i = 0; i < 4; i++) L.push(cap(b, m, [s * A[i][0], A[i][1], A[i][2]], [s * A[i + 1][0], A[i + 1][1], A[i + 1][2]], .042 - i * .006, .036 - i * .007, .02));
    for (const [i, x, y, z] of [[1, .22, 2.62, 1.12], [1, .5, 2.66, .62], [2, .62, 3.0, .66], [2, .56, 2.92, .98], [3, .5, 3.3, .78]]) L.push(cap(b, m, [s * A[i][0], A[i][1], A[i][2]], [s * x, y, z], .03, .008, .015));
    for (const z of [.55, -.62]) { L.push(cap(b, m, [s * .15, 1.15, z], [s * .16, .72, z + (z > 0 ? .02 : -.08)], .13, .07, .08), cap(b, m, [s * .16, .72, z + (z > 0 ? .02 : -.08)], [s * .16, .14, z + (z > 0 ? 0 : .04)], .062, .045, .03), cap(b, m, [s * .16, .12, z + .01], [s * .16, .04, z + .05], .055, .065, .02)); }
  }
  return { name: 'deer', def: { bones: [['root', '', [0, 0, 0]]] }, prims: L, disp: (x, y, z, m, d) => d + noise(x * 5, y * 5, z * 5) * .012, bmin: [-.8, -.05, -1.15], bmax: [.8, 3.45, 1.7], cell: .036, soft: .05 };
}

function bake(o, scale) {
  const t0 = Date.now(), cell = o.cell * scale, B = 6, { prims } = o; const names = o.def.bones.map(b => b[0]);
  const nx = Math.ceil((o.bmax[0] - o.bmin[0]) / cell / B) * B + 1, ny = Math.ceil((o.bmax[1] - o.bmin[1]) / cell / B) * B + 1, nz = Math.ceil((o.bmax[2] - o.bmin[2]) / cell / B) * B + 1;
  const F = new Float32Array(nx * ny * nz).fill(9), id = (i, j, k) => i + nx * (j + ny * k);
  let mat = 0; const evalP = (list, x, y, z) => { let d = 9, md = 9; mat = 0; for (const p of list) { const e = p.f(x, y, z); if (p.op === 's') { if (-e > d - .01) mat = p.mat; d = smax(d, -e, p.k); md = max(md, -e); } else { if (e < md) { md = e; mat = p.mat; } d = smin(d, e, p.k); } } return o.disp(x, y, z, mat, d); };
  const half = B * cell * .5, diag = half * 1.7321; const near = (x, y, z, r) => prims.filter(p => hypot(x - p.bs[0], y - p.bs[1], z - p.bs[2]) - p.bs[3] < r + p.k + .05);
  const lists = new Map(); let active = 0;
  for (let k = 0; k < nz - 1; k += B) for (let j = 0; j < ny - 1; j += B) for (let i = 0; i < nx - 1; i += B) {
    const cx = o.bmin[0] + i * cell + half, cy = o.bmin[1] + j * cell + half, cz = o.bmin[2] + k * cell + half; const l0 = near(cx, cy, cz, diag * 1.3); if (!l0.length) continue;
    const c = evalP(l0, cx, cy, cz); if (abs(c) > diag * 1.9 + .05) { if (c < 0) for (let a = 0; a <= B; a++) for (let b = 0; b <= B; b++) for (let d = 0; d <= B; d++) F[id(i + a, j + b, k + d)] = min(F[id(i + a, j + b, k + d)], -.5); continue; }
    lists.set(i / B + 4096 * (j / B + 4096 * (k / B)), l0); active++;
    for (let d = 0; d <= B; d++) for (let b = 0; b <= B; b++) for (let a = 0; a <= B; a++) F[id(i + a, j + b, k + d)] = evalP(l0, o.bmin[0] + (i + a) * cell, o.bmin[1] + (j + b) * cell, o.bmin[2] + (k + d) * cell);
  }
  const VI = new Int32Array(nx * ny * nz).fill(-1), pos = [], cellOf = [];
  const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = C.map(c => F[id(i + c[0], j + c[1], k + c[2])]); let s = 0; for (const x of v) if (x < 0) s++; if (s === 0 || s === 8) continue; let x = 0, y = 0, z = 0, n = 0;
    for (const [a, b] of E) if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); x += lerp(C[a][0], C[b][0], t); y += lerp(C[a][1], C[b][1], t); z += lerp(C[a][2], C[b][2], t); n++; }
    VI[id(i, j, k)] = pos.length; pos.push([o.bmin[0] + (i + x / n) * cell, o.bmin[1] + (j + y / n) * cell, o.bmin[2] + (k + z / n) * cell]);
  }
  const quads = []; const q = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; quads.push(flip ? [a, d, c, b] : [a, b, c, d]); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = F[id(i, j, k)] < 0; if (a !== F[id(i + 1, j, k)] < 0) q(VI[id(i, j - 1, k - 1)], VI[id(i, j, k - 1)], VI[id(i, j, k)], VI[id(i, j - 1, k)], !a);
    if (a !== F[id(i, j + 1, k)] < 0) q(VI[id(i - 1, j, k - 1)], VI[id(i - 1, j, k)], VI[id(i, j, k)], VI[id(i, j, k - 1)], !a); if (a !== F[id(i, j, k + 1)] < 0) q(VI[id(i - 1, j - 1, k)], VI[id(i, j - 1, k)], VI[id(i, j, k)], VI[id(i - 1, j, k)], !a);
  }
  const n = pos.length, N = [], mats = [], ao = [], SI = new Uint8Array(n * 4), SW = new Uint8Array(n * 4); const parent = {}; for (const [a, b] of o.def.bones) parent[a] = b;
  const adj = (a, b) => a === b || parent[a] === b || parent[b] === a || (parent[a] === parent[b] && !/uarm|thigh/.test(a + b)) || parent[parent[a]] === b || parent[parent[b]] === a;
  for (let v = 0; v < n; v++) {
    let [x, y, z] = pos[v]; const list = near(x, y, z, .35 * (o.cell / .02 + .4)); const e = cell * .55; const g = (X, Y, Z) => { const a = evalP(list, X + e, Y, Z) - evalP(list, X - e, Y, Z), b = evalP(list, X, Y + e, Z) - evalP(list, X, Y - e, Z), c = evalP(list, X, Y, Z + e) - evalP(list, X, Y, Z - e), l = hypot(a, b, c) || 1; return [a / l, b / l, c / l]; };
    let m = g(x, y, z), d = evalP(list, x, y, z); d = clamp(d, -cell * .5, cell * .5); x -= m[0] * d * .8; y -= m[1] * d * .8; z -= m[2] * d * .8; pos[v] = [x, y, z]; m = g(x, y, z); N.push(m); evalP(list, x, y, z); mats.push(mat);
    let oc = 0, w = 1; const S = o.cell / .02; for (let i = 1; i <= 5; i++) { const h = (.012 + .05 * i) * S * (i > 3 ? 1.4 : 1); oc += max(0, h - max(-.02, evalP(list, x + m[0] * h, y + m[1] * h, z + m[2] * h))) * w / S; w *= .72; } ao.push(clamp(1 - 2.7 * oc, .06, 1));
    const wb = new Map(); let best = null, bd = 9; for (const p of list) { if (p.op === 's') continue; const e = p.f(x, y, z); if (e < bd) { bd = e; best = p; } }
    for (const p of list) { if (p.op === 's') continue; const e = p.f(x, y, z), w = exp(-(e - bd) / o.soft); if (w < .02) continue; if (o.fnBones && o.fnBones[p.bone]) { for (const [b, bw] of o.fnBones[p.bone](x, y, z)) wb.set(b, max(wb.get(b) || 0, w * bw)); } else if ((o.fnBones && o.fnBones[best.bone]) ? /pelvis|spine/.test(p.bone) : adj(p.bone, best.bone)) wb.set(p.bone, max(wb.get(p.bone) || 0, w)); }
    const arr = [...wb].sort((a, b) => b[1] - a[1]).slice(0, 4), sum = arr.reduce((a, b) => a + b[1], 0); let left = 255; arr.forEach(([b, w], i) => { SI[v * 4 + i] = names.indexOf(b); const q = i === arr.length - 1 ? left : Math.min(left, Math.round(w / sum * 255)); SW[v * 4 + i] = q; left -= q; });
  }
  const col = new Uint8Array(n * 4), par = new Uint8Array(n * 4), nor = new Int8Array(n * 4), P3 = new Float32Array(n * 3); const idx = [];
  for (let v = 0; v < n; v++) { const m = M[mats[v]], [x, y, z] = pos[v]; const t = 1 + .16 * fbm(x * 6 / (o.cell / .02), y * 6, z * 6); for (let i = 0; i < 3; i++) col[v * 4 + i] = clamp(m.c[i] * t, 0, 255); col[v * 4 + 3] = ao[v] * 255; par[v * 4] = m.r * 255; par[v * 4 + 1] = m.m * 255; par[v * 4 + 2] = (m.f || 0) * 100; par[v * 4 + 3] = m.d; for (let i = 0; i < 3; i++) { nor[v * 4 + i] = Math.round(N[v][i] * 127); P3[v * 3 + i] = pos[v][i]; } }
  for (const [a, b, c, d] of quads) { const D = (p, q) => hypot(pos[p][0] - pos[q][0], pos[p][1] - pos[q][1], pos[p][2] - pos[q][2]); if (D(a, c) < D(b, d)) idx.push(a, b, c, a, c, d); else idx.push(a, b, d, b, c, d); }
  const I = n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx); const parts = { position: P3, normal: nor, color: col, param: par, skinIndex: SI, skinWeight: SW, index: I }; const head = { n, tris: idx.length / 3, parts: {} }; let off = 0; for (const k in parts) { head.parts[k] = [parts[k].constructor.name, off, parts[k].length]; off += Math.ceil(parts[k].byteLength / 4) * 4; }
  const js = Buffer.from(JSON.stringify(head)); const pad = (4 - js.length % 4) % 4; const buf = Buffer.alloc(4 + js.length + pad + off); buf.writeUInt32LE(js.length + pad, 0); js.copy(buf, 4); buf.fill(32, 4 + js.length, 4 + js.length + pad); for (const k in parts) Buffer.from(parts[k].buffer, parts[k].byteOffset, parts[k].byteLength).copy(buf, 4 + js.length + pad + head.parts[k][1]);
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, o.name + '.bin'), buf); console.log(o.name, 'verts', n, 'tris', head.tris, 'blocks', active, 'KB', buf.length >> 10, 'ms', Date.now() - t0);
}
const which = process.argv[2] || 'all', sc = +(process.argv[3] || 1); const all = { santa, hero, sack, deer, santalo: () => { const s = santa(); s.name = 'santalo'; s.cell *= 1.75; return s; } }; for (const k in all) if (which === 'all' || which.split(',').includes(k)) bake(all[k](), sc);
