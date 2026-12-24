// @module key=tree order=42
// The candle tree. A 40 m fir behind the arena: snow-laden boughs, ~400 candles, glass and brass, and a star.
//  - Slams shake it: boughs whip, snow falls off them for good, candles gutter and relight by themselves.
//  - Phase 2: the candles die from star to root, then the whole tree burns.
//  - Every death hangs one more caged helm with a cold light on it. Win, and all those lights are set free.
import * as THREE from 'three';
import { TREE } from './layout.js';
import { wind } from './wind.js';

const H = 40, K = TREE.h / H, R0 = TREE.r / K;         // built 40 m tall, then scaled to the size the layout wants
const FRONT = Math.atan2(-TREE.x, -TREE.z);            // azimuth from the tree towards the arena
const BINS = 16, GUSTS = 3, MAX_TROPHY = 30;

const mulberry = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

// ---------------------------------------------------------------- shared GLSL
const SWAY = /* glsl */`
uniform float uT, uWind;
uniform vec4 uGustP[${GUSTS}];
uniform float uGustA[${GUSTS}];
vec3 treeSway(float baseY, float ang, float w, float seed){
  vec3 dir = vec3(sin(ang), 0., cos(ang));
  vec3 side = vec3(dir.z, 0., -dir.x);
  vec3 o = vec3(0.);
  o.y += w * uWind * (.028 * sin(uT * 1.1 + seed * 6.283) + .014 * sin(uT * 2.3 + seed * 17.));
  o += side * w * uWind * .026 * sin(uT * .83 + seed * 9.1 + baseY * .15);
  for (int i = 0; i < ${GUSTS}; i++) {
    vec3 d = vec3(0., baseY, 0.) + dir * 4. - uGustP[i].xyz;
    float l = length(d);
    float t = uT - uGustP[i].w - l * .016;
    if (t > 0. && t < 5.) {
      float e = uGustA[i] * exp(-t * 1.25);
      o += (vec3(d.x, 0., d.z) / max(l, 1.) * (.10 * e * cos(t * 3.1)) + vec3(0., .15 * e * sin(t * 6.4 + seed * 2.), 0.)) * w;
    }
  }
  return o;
}`;
const BURN = /* glsl */`
uniform float uT, uBurn, uFireLight, uHeal;
uniform sampler2D uNoise;
float burnAt(float y, float n){ float h = y / ${H.toFixed(1)}; return smoothstep(0., .11, uBurn - h - n * .10) * (1. - smoothstep(0., .12, uHeal - h - n * .06)); }`;

// ---------------------------------------------------------------- textures (drawn here, once)
function noiseTexture(rnd) {
  const N = 128, data = new Uint8Array(N * N * 4);
  for (let c = 0; c < 4; c++) {
    const oct = [];
    for (let o = 0; o < 5; o++) { const n = 4 << o, g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = rnd(); oct.push([n, g]); }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      let v = 0, a = .5, s = 0;
      for (const [n, g] of oct) {
        const fx = x / N * n, fy = y / N * n, ix = fx | 0, iy = fy | 0;
        let tx = fx - ix, ty = fy - iy; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        const x1 = (ix + 1) % n, y1 = (iy + 1) % n;
        v += a * lerp(lerp(g[iy * n + ix], g[iy * n + x1], tx), lerp(g[y1 * n + ix], g[y1 * n + x1], tx), ty);
        s += a; a *= .55;
      }
      data[(y * N + x) * 4 + c] = clamp((v / s - .5) * 1.7 + .5) * 255;
    }
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

// One fir bough. R = needle brightness, G = snow, B = wood. Left 3/4: seen from above. Right 1/4: twigs hanging below it.
function boughTexture(rnd) {
  const W = 1024, HH = 2048, TOP = 768, c = document.createElement('canvas');
  c.width = W; c.height = HH;
  const g = c.getContext('2d');
  const shades = [58, 88, 120, 156, 196, 236], paths = shades.map(() => new Path2D()), wood = [new Path2D(), new Path2D(), new Path2D()];
  const needles = (x0, y0, x1, y1, len, bright) => {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, n = Math.max(3, L / 3.1 | 0);
    for (let i = 0; i < n; i++) {
      const k = (i + rnd()) / n, px = x0 + dx * k, py = y0 + dy * k, l = len * (1 - k * .45) * (.75 + rnd() * .5);
      for (let s = -1; s <= 1; s += 2) {
        const a = .62 + rnd() * .35, nx = ux * Math.cos(a) - s * uy * Math.sin(a), ny = uy * Math.cos(a) + s * ux * Math.sin(a);
        const q = clamp(bright + k * .35 + rnd() * .3 - .1, 0, .999) * shades.length | 0;
        paths[q].moveTo(px, py); paths[q].lineTo(px + nx * l, py + ny * l);
      }
    }
  };
  const twig = (x, y, a, len, nl, bright, w) => {
    const bend = (rnd() - .5) * .3, x1 = x + Math.sin(a + bend) * len, y1 = y - Math.cos(a + bend) * len;
    wood[w].moveTo(x, y); wood[w].lineTo(x1, y1); needles(x, y, x1, y1, nl, bright);
    return [x1, y1];
  };
  g.save(); g.beginPath(); g.rect(0, 0, TOP, HH); g.clip();
  const cx = TOP / 2;
  wood[0].moveTo(cx, HH); wood[0].lineTo(cx, 60);
  needles(cx, HH - 500, cx, 30, 26, .5);
  const n = 27;
  for (let i = 0; i < n; i++) for (let s = -1; s <= 1; s += 2) {
    const k = (i + .5 + rnd() * .5) / n, y = HH * (1 - .02 - k * .94);
    const prof = Math.min(1, .55 + k * 1.9) * Math.pow(1 - k, .62) * (.82 + rnd() * .3), a = lerp(1.12, .55, k) + (rnd() - .5) * .16;
    const len = Math.min(cx * .95 / Math.sin(a), (prof * cx * 1.02 + 22) * (i % 3 === 1 ? .72 : 1));
    let px = cx, py = y; const seg = 7; let ang = a;
    for (let j = 0; j < seg; j++) {
      const q = j / seg, sl = len / seg; ang -= .035;
      const nx = px + s * Math.sin(ang) * sl, ny = py - Math.cos(ang) * sl;
      wood[1].moveTo(px, py); wood[1].lineTo(nx, ny); needles(px, py, nx, ny, 17, .2 + q * .5);
      for (let t = -1; t <= 1; t += 2) for (let m = 0; m < (rnd() < .35 ? 2 : 1); m++) {
        const f = rnd(), tl = (78 - q * 34) * (.6 + rnd() * .6) * (.5 + prof * .6);
        twig(lerp(px, nx, f), lerp(py, ny, f), s * ang + t * (.62 + rnd() * .3), tl, 15, .12 + q * .55, 2);
      }
      px = nx; py = ny;
    }
  }
  const flush = () => {
    g.lineCap = 'round';
    [7, 3.4, 1.8].forEach((w, i) => { g.strokeStyle = 'rgb(90,0,255)'; g.lineWidth = w; g.stroke(wood[i]); wood[i] = new Path2D(); });
    shades.forEach((v, i) => { g.strokeStyle = `rgb(${v},0,0)`; g.lineWidth = 1.9; g.stroke(paths[i]); paths[i] = new Path2D(); });
  };
  flush();
  // hanging twigs: x = down from the bough (left edge = bough), y = along it
  g.restore(); g.save(); g.beginPath(); g.rect(TOP + 2, 0, W - TOP - 2, HH); g.clip();
  for (let i = 0; i < 62; i++) {
    const k = rnd(), y = HH * (1 - k), len = (60 + rnd() * rnd() * 200) * (1 - k * .45);
    const [ex, ey] = twig(TOP, y, 1.2 + rnd() * .55, len, 15, .02 + rnd() * .25, 1);
    for (let j = 0; j < 4; j++) { const f = .2 + rnd() * .7; twig(lerp(TOP, ex, f), lerp(y, ey, f), .7 + rnd() * 1.7, 46 + rnd() * 34, 13, .05 + rnd() * .3, 2); }
  }
  flush(); g.restore();
  // snow caught in the needles (only where there are needles)
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 420; i++) {
    const k = rnd(), y = HH * (1 - k), hw = cx * Math.min(1, .5 + k * 1.9) * Math.pow(1 - k, .5), x = cx + (rnd() + rnd() - 1) * hw, r = 12 + rnd() * 46;
    const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, 'rgba(225,255,0,.85)'); q.addColorStop(.55, 'rgba(210,235,0,.45)'); q.addColorStop(1, 'rgba(200,220,0,0)');
    g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}

// ---------------------------------------------------------------- geometry helpers
class Mesher {
  constructor(extra = {}) { this.p = []; this.n = []; this.u = []; this.i = []; this.x = {}; for (const k in extra) this.x[k] = { size: extra[k], a: [] }; }
  v(p, n, u, x) { this.p.push(...p); this.n.push(...n); this.u.push(...u); for (const k in this.x) { const q = x[k]; if (this.x[k].size === 1) this.x[k].a.push(q); else this.x[k].a.push(...q); } return this.p.length / 3 - 1; }
  grid(nu, nv, fn, flip) {
    const base = this.p.length / 3;
    for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) this.v(...fn(a / nu, b / nv));
    for (let b = 0; b < nv; b++) for (let a = 0; a < nu; a++) { const q = base + b * (nu + 1) + a, r = q + nu + 1; flip ? this.i.push(q, r, q + 1, q + 1, r, r + 1) : this.i.push(q, q + 1, r, q + 1, r + 1, r); }
  }
  build(normals) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    for (const k in this.x) g.setAttribute(k, new THREE.Float32BufferAttribute(this.x[k].a, this.x[k].size));
    g.setIndex(this.i); if (normals) g.computeVertexNormals();
    const n = g.attributes.normal; for (let i = 0; i < n.count; i++) if (!(Math.abs(n.getX(i)) + Math.abs(n.getY(i)) + Math.abs(n.getZ(i)) > .1)) n.setXYZ(i, 0, 1, 0);   // a normal of length 0 becomes a NaN pixel
    return g;
  }
}
const droop = (z) => -.20 * Math.pow(z, 1.6) + .075 * z * z * z * z;           // shape of a bough, z 0..1
const roof = (x) => -.085 * Math.pow(Math.abs(x), 1.5);                         // it sags to both sides

// aK: 0 needles, 1 hanging twigs, 2 snow. aE: lump height / edge / flex
function boughGeometry() {
  const m = new Mesher({ aK: 1, aE: 3 });
  const nrm = (x, z) => { const l = Math.hypot(x * .55, 1, z * .25); return [x * .55 / l, 1 / l, z * .25 / l]; };
  m.grid(4, 4, (a, b) => { const x = a * 2 - 1; return [[x, droop(b) + roof(x), b], nrm(x, b), [a * .75, b], { aK: 0, aE: [0, 0, b * b] }]; }, true);
  m.grid(2, 3, (a, b) => { const x = (a * 2 - 1) * .62; return [[x, droop(b) + .055 + roof(x) * 1.6 + .05 * b, .06 + b * .8], nrm(x, b), [.375 + x * .375, b * .92 + .06], { aK: 0, aE: [0, 0, b * b * .8] }]; }, true);
  for (const s of [-1, 1]) m.grid(1, 4, (a, b) => { const x = s * (.10 + a * .34); return [[x, droop(b) - a * .17 - .005, b], [s * .75, .35, .55], [.755 + a * .24, b], { aK: 1, aE: [0, 0, b * b] }]; }, s > 0);
  m.grid(1, 4, (a, b) => [[0, droop(b) - a * .15, .04 + b * .96], [.3, .2, .9], [.755 + a * .24, b], { aK: 1, aE: [0, 0, b * b] }], true);
  for (const [z, w, h, v0] of [[.42, .62, .15, .15], [.66, .56, .17, .42], [.86, .40, .16, .60], [.97, .24, .13, .72]]) m.grid(2, 1, (a, b) => {
    const x = (a * 2 - 1) * w; return [[x, droop(z) + roof(x) * 1.9 + .012 - b * h, z - b * .03 - Math.abs(x) * .10], [x * .5, .45, .74], [.755 + b * .235, v0 + a * .26], { aK: 1, aE: [0, 0, z * z] }];
  }, true);
  m.grid(4, 5, (a, b) => {
    const x = a * 2 - 1, e = Math.max(Math.abs(x), Math.abs(b * 2 - 1) ** 3), dome = Math.sqrt(Math.max(0, 1 - x * x));
    const z = .10 + b * .88, w = .46 * (1 - .58 * b) * (.68 + .32 * Math.sin(b * 21));
    const l = Math.hypot(x * 1.4, 1);
    return [[x * w, droop(z) + roof(x * w) - .012, z], [x * 1.4 / l, 1 / l, 0], [a, b], { aK: 2, aE: [dome * (.062 + .026 * Math.sin(b * 17 + 1)) * Math.min(1, b * 6) * Math.min(1, (1 - b) * 5 + .15), e, z * z] }];
  }, true);
  return m.build(false);
}

function tube(m, pts, rad, seg, rings, bump, rnd, extra) {
  const curve = new THREE.CatmullRomCurve3(pts), fr = curve.computeFrenetFrames(rings, false), P = new THREE.Vector3(), s0 = rnd() * 10;
  m.grid(seg, rings, (a, b) => {
    curve.getPoint(b, P); const k = Math.round(b * rings), t = a * Math.PI * 2, N = fr.normals[k], B = fr.binormals[k], c = Math.cos(t), s = Math.sin(t);
    const r = rad(b) * (1 + bump * (Math.sin(t * 3 + s0 + b * 5) * .5 + Math.sin(t * 7 + s0 * 3 - b * 9) * .3));
    const nx = N.x * c + B.x * s, ny = N.y * c + B.y * s, nz = N.z * c + B.z * s;
    return [[P.x + nx * r, P.y + ny * r, P.z + nz * r], [nx, ny, nz], [a, b], extra || {}];
  });
}

function lathe(m, prof, seg, extra) {
  for (let i = 0; i < prof.length - 1; i++) {
    const [r0, y0] = prof[i], [r1, y1] = prof[i + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, ny = -(r1 - r0) / l, nr = (y1 - y0) / l;
    m.grid(seg, 1, (a, b) => { const t = a * Math.PI * 2, r = b ? r1 : r0; return [[Math.sin(t) * r, b ? y1 : y0, Math.cos(t) * r], [Math.sin(t) * nr, ny, Math.cos(t) * nr], [a, b], extra(b ? y1 : y0, r)]; });
  }
}

export default function create(G) {
  const rnd = mulberry(24121225), root = new THREE.Group();
  root.name = 'tree'; root.position.set(TREE.x, 0, TREE.z); root.scale.setScalar(K);

  // ------------------------------------------------------------ uniforms shared by every part
  const U = {
    uT: { value: 0 }, uWind: { value: 1 },
    uGustP: { value: Array.from({ length: GUSTS }, () => new THREE.Vector4(0, 0, 0, -99)) }, uGustA: { value: new Array(GUSTS).fill(0) },
    uBurn: { value: -.5 }, uFireLight: { value: 0 }, uNoise: { value: noiseTexture(rnd) }, uAtlas: { value: boughTexture(rnd) },
    uBins: { value: new Array(BINS).fill(1) }, uFlame: { value: new THREE.Color(1, .47, .15) }, uFog: { value: .016 }, uRelease: { value: 0 }, uGoal: { value: new THREE.Vector4(0, 0, 0, 0) }, uStar: { value: 1 }, uK: { value: K }, uNew: { value: new THREE.Vector2(-1, 1) }, uHeal: { value: -1 }, uGain: { value: 1 },
  };
  const useU = (sh, names) => { for (const n of names) sh.uniforms[n] = U[n]; };
  const BASEU = ['uT', 'uWind', 'uGustP', 'uGustA', 'uBurn', 'uFireLight', 'uHeal', 'uNoise', 'uBins', 'uFlame'];
  const patch = (mat, key, names, { vp = '', vb = '', vs = '', fp = '', fc = '', fn = '', fe = '' }) => {
    mat.onBeforeCompile = (sh) => {
      useU(sh, BASEU.concat(names));
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>\n${SWAY}\nvarying vec3 vTree;\n${vp}`)
        .replace('#include <begin_vertex>', `vec3 transformed = vec3(position);\n${vb}`)
        .replace('#include <project_vertex>', `
          vec4 mvPosition = vec4(transformed, 1.);
          #ifdef USE_INSTANCING
            mvPosition = instanceMatrix * mvPosition;
          #endif
          ${vs}
          vTree = mvPosition.xyz;
          mvPosition = modelViewMatrix * mvPosition;
          gl_Position = projectionMatrix * mvPosition;`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\n${BURN}\nuniform float uBins[${BINS}];\nuniform vec3 uFlame;\nvarying vec3 vTree;
          float litAt(float y){ float f = clamp(y / ${H.toFixed(1)}, 0., .999) * ${(BINS - 1).toFixed(1)}; int i = int(f); return mix(uBins[i], uBins[min(i + 1, ${BINS - 1})], fract(f)); }\n${fp}`)
        .replace('#include <map_fragment>', fc)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${fn}`)
        .replace('#include <emissivemap_fragment>', fe);
    };
    mat.customProgramCacheKey = () => 'tree-' + key;
    return mat;
  };
  const add = (mesh, name) => { mesh.name = 'tree-' + name; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false; root.add(mesh); return mesh; };

  // ------------------------------------------------------------ layout of boughs, candles, glass
  const boughs = [], candles = [], glass = [], beads = [];
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
  const radius = (y) => R0 * 1.12 * Math.pow(1 - clamp((y - 5.5) / (H - 6.4)), .86) + .3;
  for (let y = 7.4, tier = 0; y < H - 2.2; tier++) {
    const k = (y - 7.4) / (H - 9.6), R = radius(y), n = Math.round(lerp(21, 6, Math.pow(k, .85))), off = rnd() * 6.28;
    for (let i = 0; i < n; i++) {
      const ang = off + (i + (rnd() - .5) * .55) / n * Math.PI * 2, back = angDiff(ang, FRONT);
      if (back > 2.35 || (back > 2 && rnd() < .55)) continue;             // nobody ever stands behind it
      const L = R * (.84 + rnd() * .26), pitch = lerp(-.20, .34, Math.pow(k, 1.3)) + (rnd() - .5) * .14;
      const W = L * lerp(.30, .40, k) * (.85 + rnd() * .3), by = y + (rnd() - .5) * .8;
      E.set(-pitch, ang, (rnd() - .5) * .22, 'YXZ'); Q.setFromEuler(E);
      M.compose(V.set(0, by, 0), Q, S.set(W, L, L));
      const b = { m: M.clone(), ang, y: by, L, W, seed: rnd(), back, zc: -9, candle: -1, k, snow: 1 };
      boughs.push(b);
      const at = (x, z, up = 0) => new THREE.Vector3(x, droop(z) + roof(x), z).applyMatrix4(b.m).add(V.set(0, up, 0));
      if (rnd() < (back < 1.9 ? lerp(.80, .42, k) : .18)) {
        const z = .80 + rnd() * .12, p = at(0, z, .04); b.zc = z; b.candle = candles.length;
        candles.push({ p, by, ang, seed: b.seed, w: z * z * L, h: (.62 + rnd() * .5) * lerp(1.08, .66, k), bough: boughs.length - 1 });
      }
      if (back < 1.9 && k < .8 && rnd() < .30) { const z = .5 + rnd() * .14, x = (rnd() - .5) * .3; candles.push({ p: at(x, z, .05), by, ang, seed: b.seed, w: z * z * L, h: .5 + rnd() * .4, bough: -1 }); }
      if (back < 1.9 && rnd() < .46) {
        const z = .55 + rnd() * .38, x = (rnd() < .5 ? -1 : 1) * (.25 + rnd() * .4), r = lerp(.40, .20, k) * (.7 + rnd() * .6);
        glass.push({ p: at(x, z, -.30 - r - rnd() * .5), by, ang, seed: b.seed, w: z * z * L, r, t: rnd() });
      }
      b.tip = at(0, .93);
    }
    y += lerp(1.30, .62, Math.pow(k, .8));
  }
  // brass chains hang from bough to bough
  const front = boughs.filter((b) => b.back < 1.9);
  for (const b of front) {
    let best = null, bd = 99;
    for (const c of front) { const da = c.ang - b.ang, a = Math.atan2(Math.sin(da), Math.cos(da)); if (a > .12 && Math.abs(c.y - b.y) < 1.6) { const d = a * 6 + Math.abs(c.y - b.y); if (d < bd) { bd = d; best = c; } } }
    if (!best || rnd() < .35) continue;
    const d = b.tip.distanceTo(best.tip), n = Math.min(13, d / .40 | 0);
    for (let i = 0; i < n; i++) {
      const t = (i + .5) / n, sag = d * .24 * (1 - (2 * t - 1) ** 2);
      beads.push({ p: b.tip.clone().lerp(best.tip, t).add(V.set(0, -sag - .06, 0)), by: lerp(b.y, best.y, t), ang: b.ang, seed: b.seed, w: lerp(b.L, best.L, t) * .86 * .86, r: i % 5 === 2 ? .105 : .062, t: .1 });
    }
  }
  // candles that people left between the roots
  for (let i = 0; i < 46; i++) { const a = FRONT + (rnd() - .5) * 3.2, r = 3.4 + rnd() * 4.6; candles.push({ p: new THREE.Vector3(Math.sin(a) * r, .05 + rnd() * .1, Math.cos(a) * r), by: 0, ang: a, seed: rnd(), w: 0, h: .35 + rnd() * .75, bough: -1 }); }
  const NC = candles.length, inOrder = boughs.slice(), near = (b) => Math.cos(b.ang - FRONT) * b.L;
  boughs.sort((a, b) => near(b) - near(a));                            // the front ones first: what they hide costs nothing
  { const at = new Map(boughs.map((b, i) => [b, i])); for (const c of candles) if (c.bough >= 0) c.bough = at.get(inOrder[c.bough]); }

  // warm light each bough gets from the candles near it (baked)
  const iGlow = new Float32Array(boughs.length * 3), P = new THREE.Vector3();
  boughs.forEach((b, i) => [.28, .6, .92].forEach((z, j) => {
    P.set(0, droop(z), z).applyMatrix4(b.m); let g = 0;
    for (const c of candles) { const d2 = P.distanceToSquared(c.p); if (d2 < 30 && c.bough !== i) g += (c.p.y < P.y ? .55 : 1) / (1 + d2 * 1.5); }
    iGlow[i * 3 + j] = Math.min(1.6, g);
  }));

  // ------------------------------------------------------------ boughs
  const bg = boughGeometry(), NB = boughs.length;
  const iA = new Float32Array(NB * 4), iLit = new Float32Array(NB).fill(1), iSnow = new Float32Array(NB).fill(1);
  boughs.forEach((b, i) => iA.set([b.ang, b.seed, b.L, b.zc], i * 4));
  const aLit = new THREE.InstancedBufferAttribute(iLit, 1).setUsage(THREE.DynamicDrawUsage), aSnow = new THREE.InstancedBufferAttribute(iSnow, 1).setUsage(THREE.DynamicDrawUsage);
  bg.setAttribute('iA', new THREE.InstancedBufferAttribute(iA, 4)); bg.setAttribute('iGlow', new THREE.InstancedBufferAttribute(iGlow, 3)); bg.setAttribute('iLit', aLit); bg.setAttribute('iSnow', aSnow);
  const boughMat = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 'bough', ['uAtlas'], {
    vp: `attribute float aK; attribute vec3 aE; attribute vec4 iA; attribute vec3 iGlow; attribute float iLit, iSnow;
      varying vec4 vA; varying vec3 vG; varying vec4 vL; varying vec2 vU;`,
    vb: `
      float am = .55 + .75 * sin(iA.y * 40. + position.z * 5.) * .5 + .35 * fract(iA.y * 7.3);
      if (aK > 1.5) transformed.y += aE.x * (am * iSnow * 1.25 - (1. - iSnow) * .8);
      vU = uv; vA = vec4(aK, aE.y, iSnow, iA.y);
      float gl = position.z < .6 ? mix(iGlow.x, iGlow.y, clamp((position.z - .28) / .32, 0., 1.)) : mix(iGlow.y, iGlow.z, clamp((position.z - .6) / .32, 0., 1.));
      vG = vec3(gl, iLit, position.z);
      vL = vec4(position.x * .36 * iA.z, (position.z - iA.w) * iA.z, iA.w, position.x);`,
    vs: `mvPosition.xyz += treeSway(instanceMatrix[3].y, iA.x, aE.z * iA.z, iA.y);`,
    fp: `uniform sampler2D uAtlas; varying vec4 vA; varying vec3 vG; varying vec4 vL; varying vec2 vU; float gSnow, gBurn, gN, gBr, tx0 = 1., thr = 0.;`,
    fc: `
      vec4 nz = texture2D(uNoise, vTree.xz * .21 + vTree.y * .17);
      gN = nz.r; gBurn = burnAt(vTree.y, nz.g);
      if (vA.x < 1.5) {
        vec4 tx = texture2D(uAtlas, vU);
        vec2 px = vU * vec2(1024., 2048.);
        float lod = .5 * log2(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px))));
        float a = tx.a * (1. + max(0., lod) * .17);
        tx0 = a; thr = mix(.40, .74 + nz.b * .55, gBurn); if (a < thr) discard;
        float br = tx.r / max(tx.a, .3);
        gBr = br; vec3 fir = mix(vec3(.0060, .016, .014), vec3(.046, .090, .070), br * br);
        fir = mix(fir, vec3(.045, .032, .024), step(.5, tx.b));
        fir *= mix(.35, 1.15, smoothstep(.05, .85, vG.z)) * (vA.x > .5 ? .55 : 1.) * (.8 + .4 * vA.w);
        gSnow = (vA.x < .5 && gl_FrontFacing) ? smoothstep(.34, .86, tx.g + nz.r * .5 - .18) * vA.z : 0.;
        diffuseColor.rgb = mix(fir, vec3(.40, .47, .62), gSnow * .82);
      } else {
        vec4 n2 = texture2D(uNoise, vTree.xz * .62 + vTree.y * .5 + .21);
        float e = vA.y + (nz.a - .5) * 1.0 + (n2.r - .5) * .9;
        vec4 n3 = texture2D(uNoise, vTree.xz * 2.7 + vTree.y * 1.3);
        e += (texture2D(uNoise, vTree.zx * 1.45 + vTree.y).g - .5) * .70 + (n3.g - .5) * .62;
        if (e > .70 || vA.z < .06) discard;
        gSnow = 1.; gBr = 1.;
        diffuseColor.rgb = vec3(.40, .47, .62) * (.52 + .55 * n2.g + .42 * n3.r);
      }
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.005, .004, .004), gBurn);`,
    fn: `
      if (vA.x > 1.5) { vec3 nw = texture2D(uNoise, vTree.xz * .62 + vTree.y * .5 + .21).rgb + texture2D(uNoise, vTree.zx * 1.45 + vTree.y).gbr * .6 - .8 + (texture2D(uNoise, vTree.xz * 2.7 + vTree.y * 1.3).brg - .5) * 1.1; normal = normalize(normal + (viewMatrix * vec4(nw * 1.1, 0.)).xyz); }`,
    fe: `
      {
        float lit = litAt(vTree.y);
        float d2 = vL.x * vL.x + vL.y * vL.y;
        float own = vG.y * step(0., vL.z) * 1.5 / (1. + d2 * 1.6);
        vec3 body = mix(vec3(.050, .060, .030) * (.25 + 1.5 * gBr), vec3(.34, .31, .29), gSnow);
        float up = vA.x > .5 && vA.x < 1.5 ? .6 : 1.;
        totalEmissiveRadiance += uFlame * body * (own * 1.5 + vG.x * lit * .34) * up * (1. - gBurn);
        float edge = gBurn * (1. - gBurn) * 4.;
        float vein = pow(clamp(texture2D(uNoise, vTree.xy * .33 + vec2(uT * .03, -uT * .05)).g * 1.18, 0., 1.), 8.);
        totalEmissiveRadiance += vec3(1., .30, .05) * (edge * 1.0 + gBurn * uFireLight * (vein * .75 + .004 + .22 * smoothstep(.20, .0, tx0 - thr) * step(vA.x, 1.5)));
        totalEmissiveRadiance += vec3(1., .36, .08) * body * uFireLight * .30 * (1. - gBurn);
      }`,
  });
  const boughMesh = add(new THREE.InstancedMesh(bg, boughMat, NB), 'boughs');
  boughs.forEach((b, i) => boughMesh.setMatrixAt(i, b.m));

  // ------------------------------------------------------------ one shader for everything solid (every program costs loading time)
  // iC = colour + kind: a < 1.5 glass and metal of that strength, 2 the star, 3 wax, 4 bark
  const solid = patch(new THREE.MeshLambertMaterial(), 'solid', ['uStar'], {
    vp: 'attribute vec4 iB; attribute vec4 iC; attribute float iLit; varying vec4 vC; varying vec4 vP; varying vec3 vN0;',
    vb: 'vC = iC; vP = vec4(position, iLit); vN0 = normal;',
    vs: 'mvPosition.xyz += treeSway(iB.w, iB.x, iB.z, iB.y); if (iC.a < 1.5) mvPosition.x += sin(uT * 1.3 + iB.y * 60.) * .03;',
    fp: 'varying vec4 vC; varying vec4 vP; varying vec3 vN0; uniform float uStar; float gBurn = 0., fur = 0.;',
    fc: `
      if (vC.a > 3.5) {
        float ang = atan(vTree.x, vTree.z);
        vec2 bu = length(vTree.xz) < 2.6 ? vec2(ang * 1.6, vTree.y * .10) : vec2(ang * 5., length(vTree.xz) * .16);
        vec4 b1 = texture2D(uNoise, bu), b2 = texture2D(uNoise, bu * 3.1 + .37);
        fur = smoothstep(.30, .62, b1.r * .65 + b2.g * .35); gBurn = burnAt(vTree.y, b1.g);
        float sn = smoothstep(.45, .80, vN0.y + (b2.r - .5) * .7) * smoothstep(5., 1.5, vTree.y) * (1. - gBurn);
        diffuseColor.rgb = mix(mix(vec3(.009, .008, .009), vec3(.060, .052, .047), fur), vec3(.40, .47, .62), sn);
      } else {
        gBurn = burnAt(vTree.y, .5);
        if (vC.a < 1.5) diffuseColor.rgb = vC.rgb * .28;
        else if (vC.a < 2.5) diffuseColor.rgb = vec3(.45, .30, .11);
        else diffuseColor.rgb = vP.y < .068 ? vec3(.33, .19, .055) : vec3(.62, .50, .33);
      }`,
    fn: `
      { float hgt = fur * .16; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
        float dt = dot(sx, r1); vec3 gr = sign(dt) * (dFdx(hgt) * r1 + dFdy(hgt) * r2); if (vC.a > 3.5) normal = normalize((abs(dt) + 1e-7) * normal - gr); }`,
    fe: `
      if (vC.a > 3.5) {
        float lit = litAt(vTree.y), near = exp(-max(0., vTree.y - 1.) * .30);
        totalEmissiveRadiance += uFlame * (diffuseColor.rgb * 1.4 + .004) * lit * (.35 + near * 1.1) * (1. - gBurn * .7);
        totalEmissiveRadiance += vec3(1., .27, .04) * gBurn * uFireLight * (pow(1. - fur, 3.) * 1.1 + .012);
      } else if (vC.a > 2.5) {
        totalEmissiveRadiance += (vP.y < .068 ? vec3(.30, .16, .04) : uFlame * (.10 + 1.7 * vP.y * vP.y * vP.y)) * vP.w + vec3(1., .3, .05) * gBurn * uFireLight * .22;
      } else if (vC.a > 1.5) {
        totalEmissiveRadiance += vec3(1., .66, .28) * uStar * (.75 + 2.4 * exp(-length(vP.xyz) * 1.3));
      } else {
        vec3 vd = normalize(vViewPosition), rf = reflect(-vd, normal), rw = normalize((vec4(rf, 0.) * viewMatrix).xyz);
        float fr = pow(1. - clamp(dot(normal, vd), 0., 1.), 3.), lit = litAt(vTree.y);
        vec3 env = mix(vec3(.012, .020, .040), vec3(.035, .060, .13), smoothstep(-.2, .7, rw.y)) + vec3(.055, .075, .12) * smoothstep(-.15, -.7, rw.y);
        env += vec3(1.5, 1.8, 2.4) * pow(max(0., dot(rw, normalize(vec3(-.45, .60, -.66)))), 60.) * 2.;
        vec4 sp = texture2D(uNoise, rw.xy * .8 + vTree.xz * .37);
        env += uFlame * lit * (smoothstep(.60, .84, sp.r) * 1.9 + smoothstep(.64, .86, sp.g) * 1.3 + .10);
        env += vec3(1., .32, .06) * uFireLight * (.30 + 1.6 * smoothstep(.45, .85, sp.b));
        totalEmissiveRadiance += env * mix(vC.rgb, vec3(1.), fr * .7) * vC.a * (1. - gBurn * .55);
      }`,
  });
  const single = (geo, kind, name) => {                                                                     // one of a kind, drawn as an instance so that it can share the shader
    geo.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(4), 4)); geo.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 1, kind]), 4));
    geo.setAttribute('iLit', new THREE.InstancedBufferAttribute(new Float32Array(1), 1)); const m = add(new THREE.InstancedMesh(geo, solid, 1), name); m.setMatrixAt(0, M.identity()); return m;
  };

  // ------------------------------------------------------------ trunk and roots
  const tm = new Mesher();
  tube(tm, [new THREE.Vector3(0, -.6, 0), new THREE.Vector3(.25, 6, .1), new THREE.Vector3(-.2, 16, -.1), new THREE.Vector3(.05, 28, .1), new THREE.Vector3(0, H - 1.6, 0)], (b) => 1.75 * Math.pow(1 - b, .8) + .10 + 1.1 * Math.exp(-b * 26), 20, 30, .10, rnd);
  for (let i = 0; i < 11; i++) {
    const a = i / 11 * 6.283 + rnd() * .4, l = 5.2 + rnd() * 3.6, a2 = a + (rnd() - .5) * .7, a3 = a2 + (rnd() - .5) * .9, r = .62 + rnd() * .35;
    tube(tm, [[.7, 2.9, a], [1.9, 1.25, a], [l * .55, .42 + rnd() * .35, a2], [l * .82, .16, a3], [l, -.55, a3]].map(([d, y, q]) => new THREE.Vector3(Math.sin(q) * d, y, Math.cos(q) * d)), (b) => r * Math.pow(1 - b, .7) + .06, 9, 11, .16, rnd);
  }
  single(tm.build(true), 4, 'trunk');

  // ------------------------------------------------------------ wax
  const wm = new Mesher();
  lathe(wm, [[.35, 0], [.35, .055], [.17, .07], [.155, .97], [.03, .985]], 6, () => ({}));
  const wg = wm.build(false), wp = wg.attributes.position;
  for (let i = 0; i < wp.count; i++) { const x = wp.getX(i), y = wp.getY(i), z = wp.getZ(i); if (y > .1 && y < .99) { const a = Math.atan2(x, z), q = 1 + .20 * Math.max(0, Math.sin(a * 2 + y * 2)) * smooth(.1, .9, y); wp.setX(i, x * q); wp.setZ(i, z * q); } }
  const iB = new Float32Array(NC * 4), cLit = new Float32Array(NC).fill(1), aCL = new THREE.InstancedBufferAttribute(cLit, 1).setUsage(THREE.DynamicDrawUsage);
  candles.forEach((c, i) => iB.set([c.ang, c.seed, c.w, c.by], i * 4));
  const aB = new THREE.InstancedBufferAttribute(iB, 4);
  wg.setAttribute('iB', aB); wg.setAttribute('iLit', aCL);
  wg.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(NC * 4).map((_, i) => (i % 4 === 3 ? 3 : 1)), 4));
  const wax = add(new THREE.InstancedMesh(wg, solid, NC), 'wax');
  candles.forEach((c, i) => { M.compose(c.p, Q.identity(), S.set(lerp(.75, 1.1, c.seed), c.h, lerp(.8, 1.25, c.seed))); wax.setMatrixAt(i, M); });

  // ------------------------------------------------------------ candle flames: a halo and a flame per candle
  const flameVS = /* glsl */`
    attribute vec4 iP; attribute vec4 iB; attribute float iLit;
    varying vec2 vQ; varying vec4 vF; uniform float uK; ${SWAY}
    void main(){
      vec3 p = iP.xyz + treeSway(iB.w, iB.x, iB.z, iB.y);
      float halo = position.z, s = iP.w;
      float n = sin(uT * 9. + iB.y * 90.) * .5 + sin(uT * 14.3 + iB.y * 47.) * .3 + sin(uT * 3.1 + iB.y * 21.) * .4;
      vec4 c = modelViewMatrix * vec4(p, 1.);
      vec2 q = position.xy;
      if (halo < .5) { float k = iLit * (1. + n * .09); q = vec2(q.x * .17 * (1.05 - n * .05), (q.y + .84) * .33 * k) * s; q.x += n * .035 * (position.y + 1.) * s; }
      else { q *= (1.25 + n * .06) * s * (.4 + .6 * iLit); q.y += .22 * s; c.z += .35; }
      c.xy += q * uK; vQ = position.xy; vF = vec4(halo, iLit, n, length(c.xyz));
      gl_Position = projectionMatrix * c;
      if (iLit < .01) gl_Position = vec4(2., 2., 2., 1.);
    }`;
  const flameFS = /* glsl */`
    varying vec2 vQ; varying vec4 vF; uniform vec3 uFlame; uniform float uFog;
    void main(){
      float f = exp(-pow(abs(uFog * vF.w), 2.) * .75); vec3 c;
      if (vF.x < .5) {
        float y = vQ.y * .5 + .5, w = .80 * pow(max(0., 1. - y), .62) * smoothstep(-.02, .22, y) + .02;
        float a = smoothstep(w, w * .35, abs(vQ.x));
        c = mix(uFlame * 2.6, vec3(1., .74, .42) * 3.8, smoothstep(.75, 0., abs(vQ.x) / w) * smoothstep(.95, .25, y)) * a;
        c = mix(c, vec3(.10, .22, .8) * a, smoothstep(.16, .0, y) * .7);
      } else { float r = length(vQ); float a = max(0., 1. - r); c = uFlame * (a * a * a * .15 + a * a * a * a * a * a * .30) * (1. + vF.z * .10) * mix(.45, 1., smoothstep(2., 12., vF.w)); }
      gl_FragColor = vec4(c * vF.y * f, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`;
  const quads = (list) => { const p = [], ix = []; list.forEach((z, k) => { p.push(-1, -1, z, 1, -1, z, 1, 1, z, -1, 1, z); ix.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3); }); const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); return g; };
  const additive = (vs, fs, names) => { const u = {}; names.forEach((n) => { u[n] = U[n]; }); return new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }); };
  const fg = quads([1, 0]), iP = new Float32Array(NC * 4);
  candles.forEach((c, i) => iP.set([c.p.x, c.p.y + c.h * .97, c.p.z, .8 + c.seed * .55], i * 4));
  fg.setAttribute('iP', new THREE.InstancedBufferAttribute(iP, 4)); fg.setAttribute('iB', aB); fg.setAttribute('iLit', aCL); fg.instanceCount = NC;
  const flames = add(new THREE.Mesh(fg, additive(flameVS, flameFS, ['uT', 'uWind', 'uGustP', 'uGustA', 'uFlame', 'uFog', 'uK'])), 'flames'); flames.renderOrder = 5;

  // ------------------------------------------------------------ glass, brass, iron: one metal look with a painted sky in it
  const metal = (geo, list, name, tint, max) => {
    const n = max || list.length, b = new Float32Array(n * 4), c = new Float32Array(n * 4);
    list.forEach((o, i) => { b.set([o.ang, o.seed, o.w, o.by], i * 4); c.set(tint(o), i * 4); });
    geo.setAttribute('iB', new THREE.InstancedBufferAttribute(b, 4)); geo.setAttribute('iC', new THREE.InstancedBufferAttribute(c, 4));
    geo.setAttribute('iLit', new THREE.InstancedBufferAttribute(new Float32Array(n), 1)); const m = add(new THREE.InstancedMesh(geo, solid, n), name);
    m.count = list.length; return m;
  };
  const gm = new Mesher();
  lathe(gm, Array.from({ length: 7 }, (_, i) => { const a = i / 6 * Math.PI; return [Math.sin(a) + 1e-3, -Math.cos(a)]; }), 9, () => ({}));
  const nBall = gm.p.length / 3; lathe(gm, [[.20, .96], [.17, 1.24], [.02, 2.1]], 4, () => ({}));
  const gg = gm.build(false); { const p = gg.attributes.position, n = gg.attributes.normal; for (let i = 0; i < nBall; i++) n.setXYZ(i, p.getX(i), p.getY(i), p.getZ(i)); }
  const TINT = [[.80, .52, .20, 1], [.62, .68, .78, 1], [.16, .20, .30, 1.1], [.34, .13, .12, 1], [.72, .46, .20, .8]];
  const balls = metal(gg, glass, 'glass', (o) => TINT[o.t * TINT.length | 0]);
  glass.forEach((o, i) => balls.setMatrixAt(i, M.compose(o.p, Q.identity(), S.setScalar(o.r))));
  const og = new THREE.OctahedronGeometry(1.15, 0); og.setAttribute('normal', og.attributes.position.clone()); og.normalizeNormals();
  const chain = metal(og, beads, 'chain', () => [.86, .56, .22, .9]);
  beads.forEach((o, i) => chain.setMatrixAt(i, M.compose(o.p, Q.identity(), S.setScalar(o.r))));

  // ------------------------------------------------------------ the cages: one for every time you died
  const spots = inOrder.map((b) => ({ b })).filter(({ b }) => b.back < 1.15 && b.y > 7 && b.y < 24)
    .map(({ b }) => ({ b, s: Math.abs(b.y - 10.5) * .16 + b.back * .8 + b.seed * .7 })).sort((a, c) => a.s - c.s);
  const trophies = [];
  for (const { b } of spots) {
    const p = new THREE.Vector3(0, droop(.98), .98).applyMatrix4(b.m).add(V.set(Math.sin(b.ang) * 1.45, -1.25, Math.cos(b.ang) * 1.45));
    if (trophies.length < MAX_TROPHY && trophies.every((t) => t.p.distanceTo(p) > 2.5)) trophies.push({ p, by: b.y, ang: b.ang, seed: b.seed, w: .9 * b.L, t: 0 });
  }
  // aM: 0 iron, 1 brass, 2 snow, 3 the helm, 4 ice, 5 the tag with your tally on it
  const cm = new Mesher({ aM: 1 }), mat = (m) => () => ({ aM: m }), V3 = (x, y, z) => new THREE.Vector3(x, y, z), polar = (a, r, y) => V3(Math.sin(a) * r, y, Math.cos(a) * r);
  lathe(cm, [[.015, -.70], [.05, -.66], [.07, -.60], [.12, -.55], [.20, -.50], [.43, -.44], [.47, -.42], [.48, -.38], [.46, -.35], [.40, -.345], [.02, -.34]], 24, mat(0));   // foot
  lathe(cm, [[.36, .62], [.49, .60], [.52, .62], [.51, .66], [.42, .76], [.27, .90], [.13, 1.00], [.085, 1.05], [.10, 1.09], [.07, 1.14], [.03, 1.16], [.02, 1.22]], 24, mat(0));  // roof
  lathe(cm, [[.505, .655], [.53, .69], [.45, .80], [.30, .945], [.17, 1.03], [.10, 1.06]], 24, mat(2));                                                                          // snow on it
  for (const [y, r, m] of [[.13, .505, 0], [-.30, .455, 1], [.57, .47, 1]]) tube(cm, Array.from({ length: 13 }, (_, i) => polar(i / 12 * 6.2832, r, y)), () => .017, 4, 24, 0, rnd, { aM: m });
  for (let i = 0; i < 8; i++) { const a = (i + .5) / 8 * 6.2832; tube(cm, [0, .2, .4, .6, .8, 1].map((k) => polar(a, .44 + .068 * Math.sin(k * Math.PI), lerp(-.37, .63, k))), () => .019, 5, 6, 0, rnd, { aM: 0 }); }
  for (let i = 0; i < 9; i++) { const a = i / 9 * 6.2832 + rnd() * .5, l = .10 + rnd() * .22; tube(cm, [polar(a, .455, -.40), polar(a, .457, -.40 - l * .5), polar(a, .458, -.40 - l)], (k) => .026 * (1 - k) + .002, 5, 4, .1, rnd, { aM: 4 }); }
  for (let i = 0; i < 3; i++) tube(cm, Array.from({ length: 9 }, (_, k) => { const a = k / 8 * 6.2832, x = Math.sin(a) * .045, y = 1.25 + i * .115 + Math.cos(a) * .075; return i % 2 ? V3(0, y, x) : V3(x, y, 0); }), () => .013, 4, 12, 0, rnd, { aM: 0 });
  tube(cm, [V3(0, 1.50, .02), V3(0, 1.60, .10), V3(0, 1.74, .06), V3(0, 1.80, -.16), V3(0, 1.72, -.55), V3(0, 1.52, -1.1), V3(0, 1.30, -1.8), V3(0, 1.2, -2.5)], (k) => .034 + .012 * k, 7, 26, .04, rnd, { aM: 0 });   // the crook that holds it
  // the helm: a face of steel with a ridge, everything else (slit, breaths, rivets, the blow that killed you) is painted in the shader
  cm.grid(36, 26, (a, b) => {
    const t = (a - .5) * Math.PI * 2, q = b < .74 ? 0 : b < .88 ? 1 : 2;                                          // walls, shoulder, lid
    const y = q === 0 ? lerp(-.335, .245, b / .74) : q === 1 ? lerp(.245, .335, (b - .74) / .14) : lerp(.335, .372, Math.sqrt((b - .88) / .12));
    let r = q === 0 ? .192 + .030 * Math.sin(b / .74 * 2.3) + .020 * Math.exp(-b * 30) : q === 1 ? lerp(.214, .176, Math.pow((b - .74) / .14, 1.6)) : .176 * (1 - (b - .88) / .12);
    const f = Math.max(0, 1 - Math.abs(t) / 1.2);
    if (q === 0) r += .050 * f * f * smooth(.10, .42, b) * smooth(.74, .50, b) + .011 * Math.exp(-Math.pow(t * 12, 2)) + .010 * Math.exp(-Math.pow((y - .035) * 55, 2)) * smooth(1.5, 1.2, Math.abs(t));
    r -= .028 * Math.exp(-Math.pow((t + .62) * 4, 2) - Math.pow((y - .20) * 9, 2));                             // a dent
    return [[Math.sin(t) * r, y, Math.cos(t) * r * 1.10], [Math.sin(t), 0, Math.cos(t)], [a, b], { aM: 3 }];
  });
  cm.grid(1, 1, (a, b) => [[(a - .5) * .30 + .02, -1.02 + b * .40, .50 + (1 - b) * .03], [0, 0, 1], [a, b], { aM: 5 }]);
  tube(cm, [V3(.02, -.40, .47), V3(.03, -.52, .49), V3(.02, -.63, .505)], () => .006, 4, 3, 0, rnd, { aM: 0 });
  const cg = cm.build(true), nC = Math.max(1, trophies.length), cB = new Float32Array(nC * 4);
  trophies.forEach((o, i) => cB.set([o.ang, o.seed, o.w, o.by], i * 4)); cg.setAttribute('iB', new THREE.InstancedBufferAttribute(cB, 4));
  const cages = add(new THREE.InstancedMesh(cg, patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 'cage', ['uNew', 'uRelease'], {
    vp: 'attribute float aM; attribute vec4 iB; uniform vec2 uNew; uniform float uRelease; varying float vM; varying vec3 vH, vN0; varying vec4 vI; varying vec2 vUv2;',
    vb: 'vM = aM; vH = position; vN0 = normal; vUv2 = uv; vI = vec4(float(gl_InstanceID) + 1., (gl_InstanceID == int(uNew.x) ? uNew.y : 1.) * (1. - smoothstep(0., 1., uRelease - iB.y * 2.4)), iB.x, iB.y);',
    vs: 'mvPosition.xyz += treeSway(iB.w, iB.x, iB.z, iB.y);',
    fp: 'varying float vM; varying vec3 vH, vN0; varying vec4 vI; varying vec2 vUv2; float cHole = 0., cSpec = .5; vec3 cBase = vec3(0.);',
    fc: `
      vec4 n1 = texture2D(uNoise, vH.xy * 1.1 + vH.z * .8 + vI.w * 7.), n2 = texture2D(uNoise, vec2(atan(vH.x, vH.z) * .9, vH.y * 3.1) + vI.w * 3.);
      int m = int(vM + .5); float gBurn = 0., tally = 0.;
      if (m == 0) { cBase = mix(vec3(.020, .022, .028), vec3(.085, .052, .036), smoothstep(.52, .78, n1.r)); cSpec = .45; }
      else if (m == 1) { cBase = vec3(.27, .155, .045) * (.5 + n1.g); cSpec = .9; }
      else if (m == 2) { cBase = vec3(.40, .47, .62) * (.75 + .4 * n1.g); cSpec = 0.; }
      else if (m == 4) { cBase = vec3(.10, .15, .23); cSpec = 1.3; }
      else if (m == 3) {
        float an = atan(vH.x, vH.z), aa = abs(an), y = vH.y;
        float w = .0125 + .006 * smoothstep(.1, .6, aa);
        cHole = smoothstep(w, w - .006, abs(y - .098 + .05 * aa * aa * .3)) * smoothstep(.055, .085, aa) * smoothstep(1.00, .94, aa);
        vec2 g = vec2(an * .235, y) / .034; vec2 f = fract(g) - .5;
        cHole = max(cHole, smoothstep(.27, .17, length(f)) * step(-.17, y) * step(y, -.02) * step(.13, an) * step(an, .78));
        float gash = abs(y - .190 - (an + .55) * .34) + (n2.r - .5) * .02, gm = smoothstep(.55, .3, abs(an + .62));
        float cut = smoothstep(.014, .004, gash) * gm;
        float scr = smoothstep(.60, .74, texture2D(uNoise, vec2(an * 6. + y * 9., y * 1.2 - an * .6) + vI.w).r);
        cBase = mix(vec3(.050, .057, .073), vec3(.020, .022, .029), smoothstep(.35, .7, n1.r)) + vec3(.045, .050, .060) * scr;
        cBase += vec3(.16, .17, .20) * smoothstep(.030, .012, gash) * gm * (1. - cut); cBase *= 1. - cut * .9;
        float trim = max(smoothstep(.013, .008, abs(y - .035)) * step(aa, 1.35), max(smoothstep(.016, .010, abs(an) * .235) * step(-.2, y), max(smoothstep(.014, .009, abs(y + .315)), smoothstep(.016, .010, abs(y - .243)))));
        cBase = mix(cBase, vec3(.36, .20, .060) * (.55 + n1.g * .8), trim * .95);
        vec2 rv = vec2(fract(an * 3.) - .5, (y + .285) * 14.); cBase = mix(cBase, vec3(.27, .155, .045), smoothstep(.17, .11, length(rv * vec2(.30, .30))) * .8);
        cBase = mix(cBase, vec3(.004), cHole); cSpec = mix(.95, 0., max(cHole, cut));
      } else {
        vec2 u = vUv2; float edge = min(min(u.x, 1. - u.x), min(u.y, 1. - u.y)) + (n1.r - .5) * .07; if (edge < .012) discard;
        cBase = mix(vec3(.30, .225, .125), vec3(.62, .50, .32), smoothstep(.2, .7, n1.g) * smoothstep(0., .16, edge));
        // one stroke for every time you hung here before, the fifth crosses the four
        float n = min(vI.x, 40.), rows = ceil(n / 10.), s = max(.115, .20 - .02 * rows); vec2 q = vec2(u.x - .5, .80 - u.y);
        for (int i = 0; i < 40; i++) {
          float k = float(i); if (k >= n) break;
          float grp = floor(k / 5.), idx = mod(k, 5.), row = floor(grp / 2.), inRow = min(2., ceil(n / 5.) - row * 2.);
          vec2 c = vec2((mod(grp, 2.) - (inRow - 1.) * .5) * .42 , .16 + row * s * 1.15); vec2 e = q - c; e.x += (n2.a - .5) * .016;
          float dl = idx < 4. ? max(abs(e.x - (idx - 1.5) * .072 + e.y * .12) - .010, abs(e.y) - s * .42) : max(abs(e.y + e.x * .55) - .012, abs(e.x) - .165);
          tally = max(tally, smoothstep(.010, -.002, dl));
        }
        cBase = mix(cBase, vec3(.030, .012, .010), tally * .94); cSpec = 0.;
      }
      float fr0 = smoothstep(.55, .95, vN0.y + (n1.b - .5) * .9) * step(vM, 3.5) * step(.5, abs(vM - 2.));
      cBase = mix(cBase, vec3(.34, .41, .55), fr0 * .75 * (1. - cHole)); cSpec *= 1. - fr0 * .8;
      diffuseColor.rgb = cBase;`,
    fe: `
      { vec3 vd = normalize(vViewPosition), nn = normal, rf = reflect(-vd, nn), rw = normalize((vec4(rf, 0.) * viewMatrix).xyz), cold = vec3(.40, .62, 1.);
        float fr = pow(1. - clamp(dot(nn, vd), 0., 1.), 3.), lit = litAt(vTree.y), fl = vI.y * (1. + .10 * sin(uT * 5.3 + vI.w * 47.) + .07 * sin(uT * 2.1 + vI.w * 90.));
        vec3 L = vec3(0., .08, 0.) - vH; float d2 = dot(L, L), nl = max(0., dot(normalize(vN0), normalize(L))); if (int(vM + .5) == 3) nl = 0.;
        totalEmissiveRadiance += cold * (cBase * 1.2 + .015) * (nl * .50 / (d2 + .03) + .10 / (d2 + .2)) * fl;                    // its own cold light
        vec3 wn = normalize((vec4(nn, 0.) * viewMatrix).xyz);
        totalEmissiveRadiance += uFlame * cBase * lit * (.55 * max(0., dot(wn, normalize(vec3(-.75, .45, .5)))) + .30 * max(0., dot(wn, normalize(vec3(.8, .1, .4)))) + .10);   // candles around it
        float sp = pow(max(0., dot(rw, normalize(vec3(-.75, .45, .45)))), 22.) + .6 * pow(max(0., dot(rw, normalize(vec3(.82, .22, .35)))), 34.);
        totalEmissiveRadiance += uFlame * sp * cSpec * lit * .85 * (.5 + n1.a);
        totalEmissiveRadiance += (vec3(.020, .032, .065) * smoothstep(-.3, .8, rw.y) + cold * fr * .11 * fl) * cSpec;
        totalEmissiveRadiance += mix(cold, vec3(.85, .94, 1.), .45) * cHole * 2.2 * fl;                                             // and out of the visor
        totalEmissiveRadiance += vec3(1., .3, .05) * cBase * uFireLight * 1.6; }`,
  }), nC), 'cages');
  trophies.forEach((o, i) => cages.setMatrixAt(i, M.compose(o.p, Q.setFromEuler(E.set(0, o.ang + (o.seed - .5) * .7, 0)), S.setScalar(1.15))));
  const sg = quads([1, 0]), sP = new Float32Array(Math.max(1, trophies.length) * 4), sB = new Float32Array(Math.max(1, trophies.length) * 4);
  trophies.forEach((o, i) => { sP.set([o.p.x, o.p.y + .1, o.p.z, 1 + o.seed * .3], i * 4); sB.set([o.ang, o.seed, o.w, o.by], i * 4); });
  sg.setAttribute('iP', new THREE.InstancedBufferAttribute(sP, 4)); sg.setAttribute('iB', new THREE.InstancedBufferAttribute(sB, 4));
  const souls = add(new THREE.Mesh(sg, additive(/* glsl */`
    attribute vec4 iP; attribute vec4 iB; varying vec2 vQ; varying vec4 vF; varying float vGold; uniform float uRelease, uK; uniform vec2 uNew; uniform vec4 uGoal; ${SWAY}
    void main(){
      vec3 p = iP.xyz + treeSway(iB.w, iB.x, iB.z, iB.y);
      float t = max(0., uRelease - iB.y * 2.4), up = t * t * 1.5 / (1. + t * .16), a = iB.x + t * (.5 + iB.y * .5);
      float r = length(iP.xz) * mix(1., .45, smoothstep(0., 7., t));
      if (t > 0.) p = vec3(sin(a) * r, iP.y + up, cos(a) * r);
      float gold = 0.;
      if (uGoal.w > .5) {                                       // morning: out of the tree, over the knight's head and into the sunrise
        t = max(0., uRelease - .1 - iB.y * 1.7); float k = min(1., t / 3.), e = mix(k * k, k, .35), h1 = fract(iB.y * 17.3) - .5, h2 = fract(iB.y * 41.7);
        vec3 sun = vec3(.933, 0., -.361), C = uGoal.xyz + (sun * 26. + vec3(.361, 0., .933) * h1 * 17. + vec3(0., 5. + h2 * 5.5, 0.)) / uK, B = C - (sun * 12. + vec3(0., 1.2, 0.)) / uK;
        p = mix(mix(iP.xyz, B, e), mix(B, C, e), e) + (C - B) * 1.10 * max(0., t - 3.);
        p += vec3(sin(uT * 1.3 + iB.y * 50.), cos(uT * 1.7 + iB.y * 31.), sin(uT * 1.1 + iB.y * 77.)) * .45 / uK * smoothstep(0., 1.2, t); gold = smoothstep(.4, 2.2, t);
      }
      float n = sin(uT * 2.1 + iB.y * 90.) * .5 + sin(uT * 5.3 + iB.y * 47.) * .3, fade = 1. - smoothstep(8., 13., t);
      float nw = gl_InstanceID == int(uNew.x) ? uNew.y : 1.;
      vec4 c = modelViewMatrix * vec4(p, 1.); vec2 q = position.xy * nw;
      if (position.z < .5) q = vec2(q.x * .27 * (1. - .25 * (q.y + 1.) * .5), (q.y + .62 * (1. - gold)) * .40 * (1. + n * .12)) * iP.w; else { q *= (1.9 + n * .15) * iP.w * mix(1. + smoothstep(0., 2., t) * .5, .9, gold); c.z += .5 * (1. - gold); }
      if (position.z < .5) c.z -= .10;
      c.xy += q * uK; vQ = position.xy; vF = vec4(position.z, fade, n, length(c.xyz)); vGold = gold; gl_Position = projectionMatrix * c;
    }`, /* glsl */`
    varying vec2 vQ; varying vec4 vF; varying float vGold; uniform float uFog;
    void main(){
      float f = exp(-pow(abs(uFog * vF.w), 2.) * .6), r = length(vQ), a = max(0., 1. - r); vec3 col = mix(vec3(.42, .62, 1.), vec3(1., .68, .30) * 1.25, vGold);
      vec3 c = vF.x < .5 ? mix(mix(vec3(.10, .26, .95), vec3(.95, .40, .08), vGold), mix(vec3(.42, .66, 1.), vec3(1., .84, .55), vGold) * 1.5, smoothstep(.25, .95, a)) * smoothstep(0., .55, a) * 1.1 : col * (a * a * a * .55 + pow(a, 7.) * .7) * (1. + vF.z * .2) * mix(.12, 1., smoothstep(3., 14., vF.w));
      gl_FragColor = vec4(c * vF.y * f, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, ['uT', 'uWind', 'uGustP', 'uGustA', 'uFog', 'uRelease', 'uK', 'uNew', 'uGoal'])), 'souls'); souls.renderOrder = 6;

  // ------------------------------------------------------------ the star
  const st = [], sn = [], starPos = new THREE.Vector3(0, H - .4, 0), DIRS = [];
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; DIRS.push([new THREE.Vector3(Math.sin(a), Math.cos(a), 0), i === 4 ? 3.4 : i % 2 ? 1.0 : 2.1]); }
  for (const z of [-1, 1]) DIRS.push([new THREE.Vector3(0, 0, z), 1.1]);
  for (const [d, l] of DIRS) {
    const u = new THREE.Vector3(0, 0, 1); if (Math.abs(d.z) > .9) u.set(0, 1, 0); const v = u.clone().cross(d), w = l > 2 ? .34 : .26, q = [u, v, u.clone().negate(), v.clone().negate()].map((x) => x.clone().multiplyScalar(w).addScaledVector(d, .22)), tip = d.clone().multiplyScalar(l);
    for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], n = b.clone().sub(a).cross(tip.clone().sub(a)).normalize(); const out = n.dot(a) < 0; if (out) n.negate(); for (const x of out ? [b, a, tip] : [a, b, tip]) { st.push(x.x, x.y, x.z); sn.push(n.x, n.y, n.z); } }
  }
  const sgeo = new THREE.BufferGeometry(); sgeo.setAttribute('position', new THREE.Float32BufferAttribute(st, 3)); sgeo.setAttribute('normal', new THREE.Float32BufferAttribute(sn, 3));
  const star = single(sgeo, 2, 'star'); star.setMatrixAt(0, M.makeRotationY(FRONT).setPosition(starPos));
  const flare = add(new THREE.Mesh(quads([0]), additive(/* glsl */`
    varying vec2 vQ; varying float vD; uniform float uT, uK;
    void main(){ vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); vD = length(c.xyz); c.z += 1.5; c.xy += position.xy * 11. * uK; vQ = position.xy; gl_Position = projectionMatrix * c; }`, /* glsl */`
    varying vec2 vQ; varying float vD; uniform float uStar, uFog, uT;
    void main(){
      float r = length(vQ), a = max(0., 1. - r), s = 1. + .06 * sin(uT * 1.7) + .04 * sin(uT * 4.1);
      float ray = .012 / (abs(vQ.x) + .012) * exp(-abs(vQ.y) * 4.2) + .010 / (abs(vQ.y) + .010) * exp(-abs(vQ.x) * 6.);
      vec3 c = vec3(1., .60, .24) * (pow(a, 5.) * .16 + pow(a, 18.) * .55 + ray * a * a * .55) * s;
      gl_FragColor = vec4(c * uStar * exp(-pow(abs(uFog * vD), 2.) * .5), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, ['uT', 'uStar', 'uFog', 'uK'])), 'flare'); flare.geometry.instanceCount = 1; flare.position.copy(starPos); flare.renderOrder = 7;

  // ------------------------------------------------------------ fire: sheets of flame on the boughs + sparks
  const fireSpots = [];
  inOrder.forEach((b) => { if (b.back > 2.1) return; const n = b.back < 1.75 ? 1 + (rnd() < .45 ? 1 : 0) : 1; for (let i = 0; i < n; i++) { const z = i ? .62 + rnd() * .34 : .16 + rnd() * .46; const p = new THREE.Vector3((rnd() - .5) * .9, droop(z), z).applyMatrix4(b.m); fireSpots.push([p.x, p.y, p.z, rnd(), lerp(2.7, 1.35, b.k) * (.65 + rnd() * .75)]); } });
  for (let i = 0; i < 34; i++) { const y = 3 + rnd() * 35, r = radius(y) * .25; const a = FRONT + (rnd() - .5) * 2.4; fireSpots.push([Math.sin(a) * r, y, Math.cos(a) * r, rnd(), lerp(3.6, 2.6, y / H)]); }
  const ff = quads([0]); { const rows = [[-1, .42], [-.8, .61], [-.5, .79], [-.28, .86], [.6, .86], [.95, .66]], p = [], ix = []; rows.forEach(([y, w], i) => { p.push(-w, y, 0, w, y, 0); if (i) { const q = i * 2; ix.push(q - 2, q - 1, q + 1, q - 2, q + 1, q); } }); ff.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); ff.setIndex(ix); }   // cut to where a flame can ever be seen
  ff.setAttribute('iP', new THREE.InstancedBufferAttribute(new Float32Array(fireSpots.flatMap((s) => s.slice(0, 4))), 4)); ff.setAttribute('iS', new THREE.InstancedBufferAttribute(new Float32Array(fireSpots.map((s) => s[4])), 1)); ff.instanceCount = fireSpots.length;
  const fire = add(new THREE.Mesh(ff, additive(/* glsl */`
    attribute vec4 iP; attribute float iS; varying vec2 vQ; varying vec4 vF; uniform float uT, uBurn, uFireLight, uK, uGain;
    void main(){
      float b = smoothstep(0., .10, uBurn - iP.y / ${H.toFixed(1)} - .02) * uFireLight, f = b * (1. + (1. - smoothstep(0., .5, uBurn - iP.y / ${H.toFixed(1)})) * .5);
      vec4 c = modelViewMatrix * vec4(iP.xyz, 1.);
      float n = sin(uT * 3.1 + iP.w * 60.) * .14 + sin(uT * 7.7 + iP.w * 31.) * .08;
      f *= .62 + .38 * uGain;
      vec2 q = vec2(position.x * (1.05 + .5 * fract(iP.w * 7.)), (position.y + .80) * (1.45 + .6 * fract(iP.w * 13.)) * (1. + n * .5)) * iS * f; q.x += n * (position.y + 1.) * iS * .5;
      c.xy += q * uK; vQ = position.xy; vF = vec4(iP.w, b, length(c.xyz), iS); gl_Position = projectionMatrix * c;
      if (b < .01) gl_Position = vec4(2., 2., 2., 1.);
    }`, /* glsl */`
    varying vec2 vQ; varying vec4 vF; uniform float uT, uFog, uGain; uniform sampler2D uNoise;
    void main(){
      float y = vQ.y * .5 + .5, sp = .75 + vF.x * .5;
      vec2 u = vec2(vQ.x * .30 + vF.x * 7., vQ.y * .34 - uT * .62 * sp + vF.x * 3.);
      float n = texture2D(uNoise, u).r * .6 + texture2D(uNoise, u * 2.1 + vec2(.3, -uT * .40)).g * .4;
      float x = vQ.x + (n - .5) * .85 * y;                                                      // the higher, the more it wavers
      float tongue = texture2D(uNoise, vec2(x * .27 + vF.x * 5., uT * .21 * sp + vF.x)).b * .62 + texture2D(uNoise, vec2(x * .62 - vF.x * 3., uT * .47 * sp)).a * .38;
      float dome = max(0., 1. - x * x * 1.15), top = dome * (.16 + 1.02 * smoothstep(.20, .76, tongue));      // how high it burns here
      float d = clamp((top - y) * 1.30 + (n - .5) * 1.25 * smoothstep(.0, .35, y), 0., 1.);
      d *= smoothstep(.02, .50, y * 1.9 - vQ.x * vQ.x * 1.15 + (n - .5) * .75) * smoothstep(1., .55, abs(vQ.x)) * smoothstep(1., .84, y);
      vec3 c = mix(vec3(.16, .010, .002), vec3(.52, .070, .008), smoothstep(.03, .30, d)); c = mix(c, vec3(.92, .21, .026) * .95, smoothstep(.26, .72, d)); c = mix(c, vec3(1., .43, .10) * 1.22, smoothstep(.80, 1.05, d));
      c *= uGain; float al = smoothstep(.02, .30, d) * vF.y, fg = exp(-pow(abs(uFog * vF.z), 2.) * .55);
      gl_FragColor = vec4(c * al * fg, al * .66);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, ['uT', 'uBurn', 'uFireLight', 'uNoise', 'uFog', 'uK', 'uGain'])), 'fire'); fire.renderOrder = 4; fire.visible = false;
  Object.assign(fire.material, { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const NE = 460, eg = quads([0]), ed = new Float32Array(NE * 4); for (let i = 0; i < NE * 4; i++) ed[i] = rnd();
  eg.setAttribute('iE', new THREE.InstancedBufferAttribute(ed, 4)); eg.instanceCount = NE;
  const embers = add(new THREE.Mesh(eg, additive(/* glsl */`
    attribute vec4 iE; varying vec2 vQ; varying vec2 vF; uniform float uT, uFireLight, uBurn, uK;
    void main(){
      float life = 5. + iE.x * 6., k = fract(uT / life + iE.y), y0 = iE.z * 30. * clamp(uBurn, 0., 1.), a = iE.w * 6.283, r = (1. - y0 / 42.) * 9.;
      vec3 p = vec3(sin(a) * r, y0 + k * (12. + iE.x * 22.), cos(a) * r);
      p.x += sin(uT * 1.1 + iE.y * 40.) * (1. + k * 4.) - k * 9.; p.z += cos(uT * .9 + iE.w * 50.) * (1. + k * 3.) + k * 6.;
      vec4 c = modelViewMatrix * vec4(p, 1.); c.xy += position.xy * uK * (.05 + .09 * iE.y * iE.y) * (1. - k * .6);
      vQ = position.xy; vF = vec2(uFireLight * smoothstep(0., .06, k) * (1. - k), iE.x); gl_Position = projectionMatrix * c;
    }`, /* glsl */`
    varying vec2 vQ; varying vec2 vF;
    void main(){ float a = max(0., 1. - length(vQ)); gl_FragColor = vec4(mix(vec3(1., .22, .03), vec3(1., .46, .12), vF.y) * a * vF.x * 4.5, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`, ['uT', 'uFireLight', 'uBurn', 'uK'])), 'embers'); embers.renderOrder = 6; embers.visible = false;

  const kg = quads([0]), kd = new Float32Array(18 * 4); for (let i = 0; i < kd.length; i++) kd[i] = i % 4 === 1 ? ((i >> 2) * 7 % 18) / 18 : rnd();
  kg.setAttribute('iE', new THREE.InstancedBufferAttribute(kd, 4)); kg.instanceCount = 18;
  const smoke = add(new THREE.Mesh(kg, new THREE.ShaderMaterial({
    uniforms: { uT: U.uT, uNoise: U.uNoise, uFireLight: U.uFireLight, uBurn: U.uBurn, uK: U.uK }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      attribute vec4 iE; varying vec2 vQ; varying vec3 vF; uniform float uT, uK, uBurn, uFireLight;
      void main(){
        float k = fract(uT * .075 + iE.y), top = 37. * clamp(uBurn, 0., 1.);
        vec3 p = vec3((iE.x - .5) * 5. - k * k * 17., top - 9. + k * 34., (iE.z - .5) * 5. - 1.5);
        vec4 c = modelViewMatrix * vec4(p, 1.); float a = iE.w * 6.28 + uT * .06 * (iE.x - .5), sz = (3.6 + k * 12.) * uK;
        c.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * sz; vQ = position.xy; vF = vec3(iE.x, k, uFireLight * smoothstep(0., .14, k) * smoothstep(1., .45, k)); gl_Position = projectionMatrix * c;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vQ; varying vec3 vF; uniform sampler2D uNoise; uniform float uT;
      void main(){
        float n = texture2D(uNoise, vQ * .26 + vF.x * 9. + uT * .012).r * .65 + texture2D(uNoise, vQ * .7 + vF.x * 5. - uT * .02).g * .35;
        float a = smoothstep(1., .25, length(vQ) + (n - .5) * 1.3) * vF.z * .46;
        vec3 c = mix(vec3(.23, .070, .020), vec3(.017, .016, .020), smoothstep(-.02, .34, vF.y + (n - .5) * .22)) * (.6 + n * .8);
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })), 'smoke'); smoke.renderOrder = 3; smoke.visible = false;

  // ------------------------------------------------------------ snow that slides off when something shakes the tree
  const NS = 260, pg = quads([0]), s0 = new Float32Array(NS * 4).fill(-99), s1 = new Float32Array(NS * 4);
  const aS0 = new THREE.InstancedBufferAttribute(s0, 4).setUsage(THREE.DynamicDrawUsage), aS1 = new THREE.InstancedBufferAttribute(s1, 4).setUsage(THREE.DynamicDrawUsage);
  pg.setAttribute('i0', aS0); pg.setAttribute('i1', aS1); pg.instanceCount = NS;
  const shedMat = new THREE.ShaderMaterial({
    uniforms: { uT: U.uT, uNoise: U.uNoise, uFireLight: U.uFireLight, uFog: U.uFog, uK: U.uK }, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
      attribute vec4 i0, i1; varying vec2 vQ; varying vec3 vF; uniform float uT, uK;
      void main(){
        float t = uT - i0.w, l = 2.6; vec3 p = i0.xyz; float d = t < 0. ? 0. : t;
        p.y -= 5.2 / uK * (d - (1. - exp(-1.4 * d)) / 1.4); p.xz += i1.xy * (1. - exp(-1.2 * d));
        vec4 c = modelViewMatrix * vec4(p, 1.); c.xy += position.xy * uK * i1.z * (.45 + d * 1.15) * vec2(1., 1.35);
        vQ = position.xy; vF = vec3(i1.w, smoothstep(0., .12, t) * smoothstep(l, .5, t), length(c.xyz)); gl_Position = projectionMatrix * c;
        if (t < 0. || t > l) gl_Position = vec4(2., 2., 2., 1.);
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vQ; varying vec3 vF; uniform sampler2D uNoise; uniform float uFireLight, uFog;
      void main(){
        float n = texture2D(uNoise, vQ * .28 + vF.x * 9.).r, a = smoothstep(1., .15, length(vQ) + (n - .5) * .9) * vF.y * .52;
        vec3 c = mix(vec3(.24, .31, .47), vec3(.95, .42, .14), uFireLight * .55) * (.75 + n * .6);
        gl_FragColor = vec4(mix(c, vec3(.045, .075, .15), 1. - exp(-pow(abs(uFog * vF.z), 2.))), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const shed = add(new THREE.Mesh(pg, shedMat), 'shed'); shed.renderOrder = 3;

  G.scene.add(root);
  const ball = new THREE.Sphere(new THREE.Vector3(0, H * .5, 0), 27), wide = new THREE.Sphere(new THREE.Vector3(-4, 34, 2), 52);
  for (const m of root.children) { const b = m === embers || m === smoke || m === souls ? wide : ball; if (m.isInstancedMesh) m.boundingSphere = b; else if (m !== star && m !== flare) m.geometry.boundingSphere = b; m.frustumCulled = m !== star && m !== flare && m !== souls; }
  shed.visible = false;

  // ------------------------------------------------------------ life
  const lit = cLit, out = new Float32Array(NC).fill(-1), back = new Float32Array(NC).fill(-1), offBy = new Float32Array(NC);   // out/back: when it goes out / comes back
  let time = 0, wave = 1, waveOn = false, dark = -1, burnT = -1, burnSpeed = 1, relT = -1, shedHead = 0, gustHead = 0, lastGust = -9, deaths = 0, seenP2 = false, phaseT = -1, dirty = true;
  const lastCandle = candles.reduce((b, c, i) => (c.w > 0 && angDiff(c.ang, FRONT) < .5 && (b < 0 || c.p.y < candles[b].p.y) ? i : b), -1);
  const binSum = new Float32Array(BINS), binN = new Float32Array(BINS), bin = candles.map((c) => clamp(Math.round(c.p.y / H * (BINS - 1)), 0, BINS - 1));
  bin.forEach((b) => { binN[b]++; });
  const flameC = new THREE.Color(1, .47, .15), warm = flameC.clone(), ember = new THREE.Color(1, .27, .05), tmp = new THREE.Vector3();
  try { deaths = +sessionStorage.getItem('tln-tree') || 0; } catch { /* private mode */ }
  const hang = () => { const n = Math.min(trophies.length, deaths); cages.count = n; sg.instanceCount = n; cages.visible = souls.visible = n > 0; };
  cages.count = sg.instanceCount = 1;                                   // one is drawn behind the loading screen, so the first death does not stutter

  const api = {
    object: root, fire: 0, glow: 1, starPos: new THREE.Vector3(TREE.x, (H - .4) * K, TREE.z),
    stats: { boughs: NB, candles: NC, glass: glass.length, beads: beads.length, spots: trophies.length, fires: fireSpots.length },

    /** A shock wave from `pos` (world) hits the tree. power 0..1 */
    gust(pos, power = .6) {
      const d = pos ? Math.hypot(pos.x - TREE.x, pos.z - TREE.z) : 20, a = clamp(power) * clamp(1.25 - d / 75, .15, 1);
      if (a < .1 || time - lastGust < .12) return; lastGust = time;
      const i = gustHead++ % GUSTS;
      if (pos) U.uGustP.value[i].set((pos.x - TREE.x) / K, 1.5, (pos.z - TREE.z) / K, time); else U.uGustP.value[i].set(-12, 1, 12, time);
      U.uGustA.value[i] = a * 1.5;
      for (let k = 0, n = a * 34 | 0; k < n; k++) {                                          // snow slides off the boughs it reaches, and stays off
        const j = Math.random() * NB | 0, b = boughs[j]; if (b.back > 2 || iSnow[j] < .25) continue;
        const drop = .25 + Math.random() * .5; iSnow[j] = Math.max(0, iSnow[j] - drop); aSnow.needsUpdate = true;
        for (let q = 0; q < 2; q++) { const h = shedHead++ % NS, z = Math.random(); s0.set([b.tip.x * (.55 + z * .45), lerp(b.y, b.tip.y, .55 + z * .45) - .2, b.tip.z * (.55 + z * .45), time + d * .016 + .1 + Math.random() * .45], h * 4); s1.set([(Math.random() - .5) * 1.6, (Math.random() - .5) * 1.6, (.55 + Math.random() * .7) * lerp(1.3, .7, b.k), Math.random()], h * 4); }
        aS0.needsUpdate = aS1.needsUpdate = true; shed.visible = true; shedT = time;
      }
      if (burnT < 0 && dark < 0) for (let k = 0; k < NC; k++) if (Math.random() < a * .42 * (1 - candles[k].p.y / H * .6)) { out[k] = time + d * .016 + Math.random() * .3; back[k] = out[k] + 1.6 + Math.random() * 5; }
    },
    /** Candles burn up to this height, 0 = none, 1 = all, wave from root to star. Puts the big fire out. */
    setLit(v) { waveOn = true; wave = v; dark = -1; if (burnT >= 0 && api.fire > 0) burnT = -2; },
    /** All candles die, from star to root, in `sec`. */
    goDark(sec = 1) { dark = time; waveOn = false; for (let k = 0; k < NC; k++) offBy[k] = k === lastCandle ? sec + .4 : (1 - candles[k].p.y / H) * sec * .95 + Math.random() * .06; },
    /** The tree catches fire from the roots and keeps burning. */
    ignite(sec = 6) { if (burnT >= 0) return; burnT = time; burnSpeed = 1.12 / sec; dark = -1; waveOn = false; fire.visible = embers.visible = smoke.visible = true; },
    /** Your deaths, set free. With `pos` (where he fell) they fly over it into the sunrise, without it they rise around the tree. */
    release(pos) {
      if (relT >= 0 && (!pos || U.uGoal.value.w > 0)) return;
      if (pos) U.uGoal.value.set((pos.x - TREE.x) / K, 0, (pos.z - TREE.z) / K, 1);
      relT = time; U.uRelease.value = 0; freed = !G.practice;
    },
    setDeaths(n) { deaths = n | 0; hang(); },
    /** World position of the newest cage (for a camera). */
    trophyPos(o = new THREE.Vector3()) { const t = trophies[clamp(deaths - 1, 0, trophies.length - 1)]; return o.copy(t.p).multiplyScalar(K).add(root.position); },

    init() {
      const h = G.snow && G.snow.heightAt; if (!h) return;
      candles.forEach((c, i) => { if (c.w > 0) return; c.p.y = (h(TREE.x + c.p.x * K, TREE.z + c.p.z * K) || 0) / K - .05; M.compose(c.p, Q.identity(), S.set(lerp(.75, 1.1, c.seed), c.h, lerp(.75, 1.1, c.seed))); wax.setMatrixAt(i, M); iP[i * 4 + 1] = c.p.y + c.h * .97; });
      wax.instanceMatrix.needsUpdate = true; fg.attributes.iP.needsUpdate = true;
    },
    reset() {
      hangT = newT = dawnT = deadT = -1; mood = 0; U.uNew.value.set(-1, 1); dark = -1; burnT = -1; relT = -1; waveOn = false; wave = 1; seenP2 = false; phaseT = -1; api.fire = 0;
      U.uBurn.value = -.5; U.uHeal.value = -1; U.uFireLight.value = 0; U.uRelease.value = 0; U.uGoal.value.set(0, 0, 0, 0); flameC.copy(warm); U.uFlame.value.copy(warm); fire.visible = embers.visible = smoke.visible = false;
      out.fill(-1); back.fill(-1); lit.fill(1); iSnow.fill(1); s0.fill(-99); U.uGustA.value.fill(0); aSnow.needsUpdate = aS0.needsUpdate = true; dirty = true;
      if (freed) { freed = fresh = false; deaths = 0; try { sessionStorage.setItem('tln-tree', 0); } catch { /* private mode */ } }   // the next night starts with empty boughs
      if (G.attempt > 1 && !G.practice) deaths = Math.max(deaths, G.attempt - 1);
      hang();
      if (fresh && !G.practice && trophies.length) { fresh = false; newT = time + 1.1; chime = true; }
    },
    state(now) { if (now === 'won') phaseT = -1; if (now === 'title') api.reset(); },

    update(dt) {
      time += dt; const t = time; U.uT.value = t;
      if (hangT >= 0 && t > hangT) { hangT = -1; hang(); newT = t; }
      if (newT >= 0) { const k = (t - newT) / 1.6; if (chime && k > .05) { chime = false; if (G.audio && G.audio.play) G.audio.play('death.tree', { pos: api.trophyPos(tmp), gain: .6 }); } U.uNew.value.set(Math.min(deaths, trophies.length) - 1, k >= 1 ? 1 : smooth(.05, .35, k) * (1 + 1.9 * Math.exp(-Math.pow((k - .38) * 5, 2)))); if (k >= 1) newT = -1; }
      if (dawnT >= 0) { dawnT += dt; api.setLit(clamp(dawnT / 5)); if (dawnT > 5) dawnT = -1; }
      U.uWind.value += (.7 + 1.5 * (wind.gust || 0) - U.uWind.value) * clamp(dt * 1.2);
      if (G.scene.fog && G.scene.fog.density) U.uFog.value = G.scene.fog.density;
      if (phaseT >= 0 && !seenP2 && t - phaseT > 1) { api.ignite(6); phaseT = -1; }
      if (G.state === 'won' && relT < 0 && dt > 0) { winT += dt; if (winT > 45) api.release(); } else if (G.state !== 'won') winT = 0;
      if (relT >= 0 && dt > 0) U.uRelease.value += G.rdt || dt;                                                      // real seconds, like the scene it belongs to, also in slow practice
      // the big fire
      if (burnT >= 0) { U.uBurn.value = -.02 + (t - burnT) * burnSpeed; U.uGain.value = 1 - .50 * smooth(17, 34, t - burnT); api.fire = clamp((t - burnT) * burnSpeed / .9) * (.72 + .28 * U.uGain.value); U.uFireLight.value = smooth(0, .12, (t - burnT) * burnSpeed) * (1 + .05 * Math.sin(t * 7.3) + .04 * Math.sin(t * 11.9)); }
      else if (burnT === -2) { api.fire = Math.max(0, api.fire - dt * .5); U.uFireLight.value = api.fire; if (api.fire <= 0) { burnT = -1; fire.visible = embers.visible = smoke.visible = false; } }
      flameC.lerp(burnT >= 0 ? ember : warm, clamp(dt * 1.5));
      const mu = G.music, lv = mu && mu.level || 0;                                                            // it breathes with the score
      U.uFlame.value.copy(flameC).multiplyScalar((1 + .07 * lv * (mu && mu.beatPulse || 0)) * (1 + mood)); mood *= Math.exp(-dt * (mood > 0 ? 3.4 : 2.2)); U.uFireLight.value *= 1 + .14 * lv * (mu && mu.barPulse || 0);
      // each candle
      binSum.fill(0); let change = dirty, sum = 0;
      for (let k = 0; k < NC; k++) {
        let want = 1; const y = candles[k].p.y / H;
        if (deadT >= 0 && burnT < 0) want = candles[k].seed < .6 && t - deadT > .3 + candles[k].seed * 5 ? 0 : 1;     // they go out for you, one by one
        else if (waveOn) want = y <= wave * 1.02 && wave > 0 ? 1 : 0;
        else if (dark >= 0) want = t - dark > offBy[k] ? 0 : 1;
        else if (burnT >= 0) want = U.uBurn.value - y > .02 && candles[k].w > 0 ? 0 : 1;
        if (out[k] >= 0 && t > out[k]) { if (t < back[k]) want = 0; else out[k] = -1; }
        const v = lit[k]; if (v !== want) { const s = dt * (want ? 3.2 : 9); lit[k] = want > v ? Math.min(want, v + s) : Math.max(want, v - s); change = true; }
        binSum[bin[k]] += lit[k]; sum += lit[k];
      }
      api.glow = sum / NC * (1 + mood * .6);
      if (change) {
        aCL.needsUpdate = true; for (let i = 0; i < NB; i++) iLit[i] = boughs[i].candle >= 0 ? lit[boughs[i].candle] : 0; aLit.needsUpdate = true; dirty = false;
        for (let i = 0; i < BINS; i++) U.uBins.value[i] = binN[i] ? binSum[i] / binN[i] : sum / NC;
      }
      if (waveOn && U.uBurn.value > -.4 && burnT < 0) U.uHeal.value = wave > 0 ? wave * 1.25 - .03 : -1;     // morning: green again, from root to star
      if (shed.visible && t - shedT > 4) shed.visible = false;
      const sv = waveOn ? smooth(.92, 1, wave) * 1.7 : dark >= 0 ? 0 : burnT >= 0 ? .25 + 1.1 * smooth(.9, 1.1, U.uBurn.value) : 1;
      const away = !!(G.projectiles && G.projectiles.star && G.projectiles.star.on);
      if (away !== starAway) { starAway = away; star.visible = !away; if (!away) U.uStar.value = 3.2; else api.gust(null, .35); }
      U.uStar.value += ((away ? 0 : sv) - U.uStar.value) * clamp(dt * (away ? 14 : 4));
    },
  };
  let winT = 0, freed = false, fresh = false, chime = false, mood = 0, deadT = -1, starAway = false, shedT = -9, hangT = -1, newT = -1, dawnT = -1;

  const on = (n, f) => G.bus && G.bus.on && G.bus.on(n, f);
  const detail = () => { const k = G.quality === 'low' ? 0 : G.quality === 'medium' ? 1 : 2; eg.instanceCount = [150, 300, NE][k]; kg.instanceCount = [9, 14, 18][k]; chain.visible = k > 0; balls.count = k ? glass.length : glass.length >> 1; };
  detail(); on('quality', detail);
  on('impact', (e) => e && api.gust(e.pos, e.power ?? .5));
  on('p2:start', () => { seenP2 = true; });
  on('p2:dark', () => { seenP2 = true; api.goDark(1); });
  on('p2:roar', (e) => { seenP2 = true; api.gust(e && e.pos ? e.pos : G.boss && G.boss.pos, 1); });
  on('p2:tree', (e) => { seenP2 = true; api.ignite(e && e.full === false ? 5 : 6); });
  on('p2:end', () => { if (burnT < 0) api.ignite(5); });
  on('boss:phase', (e) => { if (e && e.n === 2) phaseT = time; });
  on('player:perfect', () => { mood = Math.max(mood, .38); });
  on('player:deflect', () => { mood = Math.max(mood, .50); });
  on('boss:stagger', () => { mood = .9; });
  on('player:hurt', () => { mood = Math.min(mood, -.38); });
  on('death:hold', () => { if (G.practice || !deaths) return; hangT = -1; hang(); newT = time + .45; });       // your light is lit while you watch
  on('kill:dawn', (e) => { dawnT = 0; api.release(e && e.pos); });
  on('player:death', () => { deadT = time; if (!G.practice) { fresh = true; deaths++; hangT = time + 1.1; try { sessionStorage.setItem('tln-tree', deaths); } catch { /* private mode */ } } });
  return api;
}
