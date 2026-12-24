// @module key=puffs order=40
// Big soft clouds: soot, smoke, blown snow, dust. One draw call for all of them, sorted back to front.
// Every puff plays a flipbook of a simulated, rolling burst (baked by notes/bake/smoke_bake.py). The flipbook stores how the
// smoke looks when lit from six sides, so moon, lamps, lantern, flashes and embers all shade it like a real volume.
//
//   G.puffs.emit({ x,y,z, vx,vy,vz, ... })     one puff
//   G.puffs.burst(n, { x,y,z, spread, speed, ... })   many. Every number may be a [min, max] range.
// size0,size1  width in m at birth / at the end (the visible cloud fills ~75 % of it)      life  s
// color [r,g,b] linear albedo, or a preset: 'soot' 'smoke' 'snow' 'dust'      alpha 0..1
// heat   glow of the embers inside (0 none, 1 warm, 3 white hot), cool = how fast it goes out (1/s)
// drag 1/s, rise m/s2 upward, wind 0..1 how much it drifts, spin rad/s, f0,f1 part of the flipbook (0 = tight ball, 1 = wisps)
// soft  0.3 hazy .. 1 dense billows      spread m (sphere), spreadY scale, speed m/s outward from the centre, delay s, ground: false = may sink through the snow, keep: true = survives a restart
import * as THREE from 'three';
import { depthUniforms, SOFT_DEPTH_GLSL } from '../render/depth.js';
import { wind } from '../world/wind.js';
import { MOON_DIR } from '../world/layout.js';
import { heightFog } from '../world/heightfog.js';

const MAX = 420, STRIDE = 16, LIGHTS = 8;
export const ALBEDO = {
  soot: [0.046, 0.043, 0.045], smoke: [0.115, 0.105, 0.105], snow: [0.62, 0.70, 0.84], dust: [0.30, 0.30, 0.33],
};
const A = import.meta.url.replace(/src\/fx\/puffs\.js.*$/, 'assets/');

const VERT = /* glsl */`
attribute vec4 a0, a1, a2, a3;
uniform vec3 uMoonDir, uMoon, uFillDir, uFill, uSky, uGround;
uniform vec4 uLP[${LIGHTS}]; uniform vec3 uLC[${LIGHTS}];
varying vec2 vUv; varying float vZ; flat varying vec3 cA;
flat varying vec4 vF; flat varying vec4 vC; flat varying vec4 vE;
flat varying vec3 cR, cL, cT, cB, cF, cK;
vec3 r3, l3, t3, b3, f3, k3;
void add(vec3 d, vec3 c, float back) {           // spread one light over the six sides of the puff
  vec3 w = d * d; float iso = max(0.0, 1.0 - w.x - w.y - w.z) * 0.16; vec3 i = c * iso;
  r3 += c * (d.x > 0.0 ? w.x : 0.0) + i; l3 += c * (d.x < 0.0 ? w.x : 0.0) + i;
  t3 += c * (d.y > 0.0 ? w.y : 0.0) + i; b3 += c * (d.y < 0.0 ? w.y : 0.0) + i;
  f3 += c * (d.z > 0.0 ? w.z : 0.0) + i; k3 += c * (d.z < 0.0 ? w.z * back : 0.0) + i;
}
void main() {
  vec3 P = a0.xyz; float size = a0.w, c = cos(a1.x), s = sin(a1.x), flip = a1.z;
  vec4 mv = viewMatrix * vec4(P, 1.0);
  vec2 q = position.xy;                              // -0.5 .. 0.5
  vec2 o = vec2(q.x * c - q.y * s, q.x * s + q.y * c) * size;
  mv.xy += o; mv.z += size * 0.12;                    // a little towards the camera: it wraps around what stands in it
  gl_Position = projectionMatrix * mv; vZ = -mv.z;
  vUv = vec2(q.x * flip + 0.5, q.y + 0.5);
  float fr = clamp(a1.y, 0.0, 62.999); vF = vec4(floor(fr), fract(fr), a3.x, a3.y);
  vC = vec4(a2.rgb, a1.w); vE = vec4(a2.w, a3.z, P.y, size);
  // light directions in the turned frame of the sprite (x right, y up, z to the camera)
  mat3 V = mat3(viewMatrix); r3 = l3 = t3 = b3 = f3 = k3 = vec3(0.0);
  #define LOC(v) vec3((v.x * c + v.y * s) * flip, -v.x * s + v.y * c, v.z)
  vec3 d = V * uMoonDir; add(LOC(d), uMoon, 3.6);      // light from behind glows through the rim
  d = V * uFillDir; add(LOC(d), uFill, 1.0);
  d = V * vec3(0.0, 1.0, 0.0); vec3 up = LOC(d); add(up, uSky, 1.0); add(-up, uGround, 1.0);
  vec3 amb = (uSky + uGround) * 0.16; r3 += amb; l3 += amb; t3 += amb; b3 += amb; f3 += amb; k3 += amb;
  for (int i = 0; i < ${LIGHTS}; i++) {
    if (uLP[i].w <= 0.0) continue;
    vec3 v = uLP[i].xyz - P; float d2 = dot(v, v), dist = sqrt(d2), f = dist / uLP[i].w;
    if (f >= 1.0) continue;
    float win = 1.0 - f * f * f * f; float at = win * win / max(d2, 0.35 + size * size * 0.10);
    d = V * (v / sqrt(d2 + size * size * 0.05)); add(LOC(d), uLC[i] * at, 1.5);
  }
  cA = (uSky + uGround) * 1.3 * smoothstep(0.15, 0.40, a2.g);     // light bounces about inside pale clouds: snow never goes black, soot does
  cR = r3; cL = l3; cT = t3; cB = b3; cF = f3; cK = k3;
}`;

const FRAG = /* glsl */`
uniform sampler2D tA, tB, tN; uniform float uTime, uHeat; uniform vec3 uFog; uniform float uFogD, uClear; uniform vec4 uPl;
varying vec2 vUv; varying float vZ; flat varying vec3 cA;
flat varying vec4 vF; flat varying vec4 vC; flat varying vec4 vE;
flat varying vec3 cR, cL, cT, cB, cF, cK;
${SOFT_DEPTH_GLSL}
vec2 cell(float f, vec2 uv) { return (vec2(mod(f, 8.0), floor(f / 8.0)) + vec2(uv.x, 1.0 - uv.y)) * 0.125; }
void main() {
  vec2 n = texture2D(tN, vUv * 1.35 + vF.w + vec2(0.0, -uTime * 0.035)).rg;
  vec2 uv = clamp(vUv + (n - 0.5) * 0.035, 0.004, 0.996);           // fine curls the flipbook is too small for
  vec2 u0 = cell(vF.x, uv), u1 = cell(vF.x + 1.0, uv);
  vec4 a = mix(texture2D(tA, u0), texture2D(tA, u1), vF.y);
  float al = a.a; if (al < 0.004) discard;
  vec4 b = mix(texture2D(tB, u0), texture2D(tB, u1), vF.y);
  float fine = texture2D(tN, vUv * 3.1 - vF.w).g * 0.6 + n.r * 0.4;
  float er = vF.z; al = clamp((al - er * (1.15 - fine) * (1.0 - al * 0.55)) / max(0.05, 1.0 - er * 0.55), 0.0, 1.0);
  al = 1.0 - pow(1.0 - al * 0.999, vE.y);                                                  // thinner smoke: hazy edges, a dark heart where clouds overlap
  al *= 1.0 - smoothstep(0.345, 0.475, length(vUv - 0.5) + (n.y - 0.5) * 0.11);           // never a visible edge of the flipbook cell
  if (vZ < uPl.z) { vec2 q = gl_FragCoord.xy / uRes - uPl.xy; q.x *= uRes.x / uRes.y; al *= 0.34 + 0.66 * smoothstep(0.35, 1.25, length(q) * uPl.w); }   // you can always see yourself
  al = min(1.0, al * vC.a) * softFade(vZ, min(0.9, 0.12 + vE.w * 0.22)) * smoothstep(uClear * 0.26, uClear, vZ);
  if (al < 0.003) discard;
  vec3 l = a.rgb * a.rgb, k = b.rgb * b.rgb;
  float crev = 0.82 + 0.36 * fine;
  vec3 lit = (l.x * cR + l.y * cL + l.z * cT + k.x * cB + k.y * cF + k.z * cK) * crev + cA;
  vec3 col = vC.rgb * lit;
  float crack = 1.0 - smoothstep(0.10, 0.85, k.y * 0.75 + k.z * 0.35 + l.z * 0.15);     // deep between the billows: little outside light gets there
  float h = b.a * vE.x * (0.62 + 0.55 * n.r) * (0.30 + 1.05 * crack); h = h * h;
  vec3 em = vec3(1.0, 0.31, 0.05) * h + vec3(0.28, 0.40, 0.16) * max(0.0, h - 1.0);
  float hot = min(1.0, h * 1.6); al = mix(al, min(1.0, al * 2.2), hot);                // hot smoke is thick: it must not tint the sky pink
  col = mix(col, uFog, 1.0 - exp(-uFogD * uFogD * vZ * vZ));
  gl_FragColor = vec4(col * al + em * uHeat * al * min(1.0, 0.35 + al), al);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function noiseTexture(S = 128) {            // tiling, two channels: r soft billows, g finer ones
  let s = 4242; const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const r = new Float32Array(S * S), g = new Float32Array(S * S), I = new Int32Array(S), J = new Int32Array(S), W = new Float32Array(S); let wr = 0, wg = 0;
  for (let o = 0; o < 5; o++) {
    const n = 4 << o, grid = Float32Array.from({ length: n * n }, rnd), k = 1 / (1 << o), k2 = o < 2 ? .25 : 1 / (o - .5); wr += k; wg += k2;
    for (let x = 0; x < S; x++) { const u = x * n / S, i = Math.floor(u), f = u - i; I[x] = i % n; J[x] = (i + 1) % n; W[x] = f * f * (3 - 2 * f); }
    for (let y = 0; y < S; y++) {
      const a = I[y] * n, b = J[y] * n, v = W[y];
      for (let x = 0; x < S; x++) {
        const i = I[x], j = J[x], u = W[x], top = grid[a + i] + (grid[a + j] - grid[a + i]) * u, low = grid[b + i] + (grid[b + j] - grid[b + i]) * u, e = Math.abs((top + (low - top) * v) * 2 - 1);
        r[y * S + x] += e * k; g[y * S + x] += e * k2;
      }
    }
  }
  const d = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) { d[i * 4] = Math.min(255, r[i] / wr * 535); d[i * 4 + 1] = Math.min(255, g[i] / wg * 510); d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

export default function create(G) {
  const px = new Float32Array(MAX), py = new Float32Array(MAX), pz = new Float32Array(MAX), vx = new Float32Array(MAX), vy = new Float32Array(MAX), vz = new Float32Array(MAX);
  const age = new Float32Array(MAX), life = new Float32Array(MAX), s0 = new Float32Array(MAX), s1 = new Float32Array(MAX), rot = new Float32Array(MAX), spin = new Float32Array(MAX);
  const drag = new Float32Array(MAX), rise = new Float32Array(MAX), windy = new Float32Array(MAX), alpha = new Float32Array(MAX), heat = new Float32Array(MAX), cool = new Float32Array(MAX);
  const f0 = new Float32Array(MAX), f1 = new Float32Array(MAX), flip = new Float32Array(MAX), seed = new Float32Array(MAX), erode = new Float32Array(MAX), grow = new Float32Array(MAX), fin = new Float32Array(MAX), soft = new Float32Array(MAX);
  const cr = new Float32Array(MAX), cg = new Float32Array(MAX), cb = new Float32Array(MAX), depth = new Float32Array(MAX), floor = new Uint8Array(MAX), keep = new Uint8Array(MAX);
  const order = new Int16Array(MAX); let alive = 0, dirty = 0, hurry = 1;

  const data = new Float32Array(MAX * STRIDE), ib = new THREE.InstancedInterleavedBuffer(data, STRIDE, 1).setUsage(THREE.DynamicDrawUsage);
  const geo = new THREE.InstancedBufferGeometry();
  const oct = []; for (let i = 0; i < 8; i++) { const a = (i + .5) * Math.PI / 4, q = .5 / Math.cos(Math.PI / 8); oct.push(Math.cos(a) * q, Math.sin(a) * q, 0); }   // the cloud lives in a circle: 17 % fewer pixels than a square
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(oct), 3)); geo.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7]);
  for (let i = 0; i < 4; i++) geo.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(ib, 4, i * 4));
  geo.instanceCount = 0;

  const one = new THREE.DataTexture(new Uint8Array([200, 200, 220, 0]), 1, 1); one.needsUpdate = true;
  const U = {
    ...depthUniforms, tA: { value: one }, tB: { value: one }, tN: { value: noiseTexture() }, uTime: { value: 0 }, uHeat: { value: 3.2 }, uClear: { value: 4.6 },
    uMoonDir: { value: new THREE.Vector3(...MOON_DIR) }, uMoon: { value: new THREE.Color(0.24, 0.33, 0.62) }, uSky: { value: new THREE.Color(0.06, 0.10, 0.22) }, uGround: { value: new THREE.Color(0.03, 0.045, 0.085) },
    uLP: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector4()) }, uLC: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector3()) },
    uFillDir: { value: new THREE.Vector3(0, .3, 1).normalize() }, uFill: { value: new THREE.Color(0, 0, 0) },
    uPl: { value: new THREE.Vector4(.5, .5, 0, 1) },
    uFog: { value: new THREE.Color(0.012, 0.025, 0.075) }, uFogD: { value: 0.012 },
  };
  const mat = new THREE.ShaderMaterial({
    name: 'puffs', vertexShader: VERT, fragmentShader: FRAG, uniforms: U, transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'puffs'; mesh.frustumCulled = false; mesh.renderOrder = 20; mesh.matrixAutoUpdate = false; mesh.userData.noDepth = true;
  G.scene.add(mesh);

  const r = (v, d) => (v === undefined ? d : typeof v === 'number' ? v : v[0] + Math.random() * (v[1] - v[0]));
  function slot() {
    if (alive < MAX) { order[alive] = alive; return alive++; }
    let best = 0, b = -1; for (let i = 0; i < MAX; i++) { const q = age[i] / life[i]; if (q > b) { b = q; best = i; } } // full: the oldest one makes room
    return best;
  }
  function put(o, x, y, z, ux, uy, uz) {
    const i = slot(); px[i] = x; py[i] = y; pz[i] = z; vx[i] = ux; vy[i] = uy; vz[i] = uz;
    age[i] = -r(o.delay, 0); life[i] = Math.max(.05, r(o.life, 1.6)); s0[i] = r(o.size0, 1); s1[i] = r(o.size1, s0[i] * 2.2);
    rot[i] = o.rot === undefined ? (Math.random() - .5) * 1.5 : r(o.rot); spin[i] = r(o.spin, (Math.random() - .5) * .5); drag[i] = r(o.drag, 1.6); rise[i] = r(o.rise, .35); windy[i] = r(o.wind, .5);
    alpha[i] = r(o.alpha, .9); heat[i] = r(o.heat, 0); cool[i] = r(o.cool, 2.2); f0[i] = r(o.f0, .07); f1[i] = r(o.f1, 1); grow[i] = o.grow ?? .5; fin[i] = o.fadeIn ?? .05; erode[i] = o.erode ?? .32; soft[i] = o.soft ?? 1;
    flip[i] = Math.random() < .5 ? -1 : 1; seed[i] = Math.random(); floor[i] = o.ground === false ? 0 : 1; keep[i] = o.keep ? 1 : 0;
    const c = typeof o.color === 'string' ? (ALBEDO[o.color] || ALBEDO.smoke) : o.color || ALBEDO.smoke, v = .85 + Math.random() * .3; cr[i] = c[0] * v; cg[i] = c[1] * v; cb[i] = c[2] * v;
    return i;
  }
  const api = {
    max: MAX, get count() { return alive; }, uniforms: U, albedo: ALBEDO, mesh,
    emit(o) { return put(o, o.x || 0, o.y || 0, o.z || 0, r(o.vx, 0), r(o.vy, 0), r(o.vz, 0)); },
    burst(n, o) {
      n = Math.max(1, Math.round(n * (G.quality === 'low' ? .5 : G.quality === 'medium' ? .75 : 1)));
      const sp = o.spread ?? .3, sy = o.spreadY ?? 1, x = o.x || 0, y = o.y || 0, z = o.z || 0;
      for (let k = 0; k < n; k++) {
        const a = (k + Math.random()) / n * Math.PI * 2, h = Math.random() * 2 - 1, q = Math.sqrt(1 - h * h), rr = Math.cbrt(Math.random()) * sp, s = r(o.speed, 0);
        const dx = Math.cos(a) * q, dz = Math.sin(a) * q, dy = h * sy;
        put(o, x + dx * rr, y + dy * rr, z + dz * rr, dx * s + r(o.vx, 0), dy * s + r(o.vy, 0), dz * s + r(o.vz, 0));
      }
    },
    // everything near (x,z) is shoved outward: a slam or a roar tears holes in the smoke
    blow(x, z, power = 6, radius = 6) {
      for (let k = 0; k < alive; k++) { const i = order[k], dx = px[i] - x, dz = pz[i] - z, d = Math.hypot(dx, dz) + .01; if (d < radius) { const f = power * (1 - d / radius); vx[i] += dx / d * f; vz[i] += dz / d * f; vy[i] += f * .25; } }
    },
    clear() { alive = 0; geo.instanceCount = 0; },
  };

  const lights = []; let scan = true;        // lights are made once at load and never after, so looking for them once is enough
  const eye = new THREE.Vector3();
  function readPlayer() {                    // where the knight stands on the screen: x, y (0..1), distance, 1 / radius
    const p = G.player?.pos, v = U.uPl.value; if (!p || G.state === 'title') { v.z = 0; return; }
    eye.set(p.x, p.y + .85, p.z).applyMatrix4(G.camera.matrixWorldInverse); const z = -eye.z; if (z < .3) { v.z = 0; return; }
    eye.applyMatrix4(G.camera.projectionMatrix); v.set(eye.x * .5 + .5, eye.y * .5 + .5, z - .1, z / (G.camera.projectionMatrix.elements[5] * .5 * 1.15));
  }
  function readLights() {
    if (scan) { scan = false; lights.length = 0; G.scene.traverse((o) => { if (o.isPointLight) lights.push(o); }); }
    if (heightFog?.color?.isColor) U.uFog.value.copy(heightFog.color);
    const L = G.lights;                        // the same moon and sky as everything else: red in phase 2, the sun at dawn
    if (L?.moon) {
      const m = L.moon, h = L.hemi, f = L.fill;
      U.uMoon.value.copy(m.color).multiplyScalar(m.intensity * .26); U.uMoonDir.value.copy(m.position).sub(m.target.position).normalize();
      if (h) { U.uSky.value.copy(h.color).multiplyScalar(h.intensity * .62); U.uGround.value.copy(h.groundColor).multiplyScalar(h.intensity * .42); }
      if (f) { U.uFill.value.copy(f.color).multiplyScalar(f.intensity * .22); U.uFillDir.value.copy(f.position).sub(f.target.position).normalize(); }
    }
    for (let k = 0; k < LIGHTS; k++) U.uLP.value[k].w = 0;
    let n = 0;
    for (let i = 0; i < lights.length && n < LIGHTS; i++) {
      const l = lights[i]; if (l.intensity <= .01 || !l.visible) continue;
      const e = l.matrixWorld.elements, q = l.intensity / Math.PI; U.uLP.value[n].set(e[12], e[13], e[14], l.distance || 30); U.uLC.value[n++].set(l.color.r * q, l.color.g * q, l.color.b * q);
    }
  }
  // Blades cut the smoke, bodies drag it along: who moves through a cloud leaves a hole in it.
  const stirs = [[1.0, 2.6, .55], [.9, 2.2, .3], [1.5, 4.0, .5], [1.7, 1.6, .8]].map(([r, k, p]) => ({ r, k, p, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, on: false }));
  function track(s, v, up, dt) {
    if (!v || dt <= 0) { s.on = false; return; }
    const x = v.x, y = v.y + up, z = v.z, was = s.on;
    s.vx = (x - s.x) / dt; s.vy = (y - s.y) / dt; s.vz = (z - s.z) / dt; s.x = x; s.y = y; s.z = z;
    const sp = Math.hypot(s.vx, s.vy, s.vz); s.on = sp < 90; if (!was || !s.on) { s.vx = s.vy = s.vz = 0; }  // a teleport is not a movement
    if (sp > 22 && s.on) { const f = 22 / sp; s.vx *= f; s.vy *= f; s.vz *= f; }
  }
  function stir(dt) {
    const P = G.player, B = G.boss;
    track(stirs[0], P?.sword?.tip, 0, dt); track(stirs[1], P?.pos, .9, dt); track(stirs[2], B?.hidden ? null : B?.crozier?.tip, 0, dt); track(stirs[3], B?.hidden ? null : B?.pos, 2, dt);
    for (const s of stirs) {
      const sp = Math.abs(s.vx) + Math.abs(s.vy) + Math.abs(s.vz); if (!s.on || sp < 1.2) continue;
      for (let k = 0; k < alive; k++) {
        const i = order[k]; if (keep[i] || age[i] < 0) continue;
        const dx = px[i] - s.x, dy = py[i] - s.y, dz = pz[i] - s.z, R = s.r + .8, d2 = dx * dx + dy * dy + dz * dz; if (d2 > R * R) continue;
        const d = Math.sqrt(d2) + .05, f = 1 - d / R, c = Math.min(1, s.k * f * dt * 2.2), o = s.p * sp * f * dt * 2.4 / d;
        vx[i] += (s.vx * .6 - vx[i]) * c + dx * o; vy[i] += (s.vy * .4 - vy[i]) * c * .6 + dy * o * .5; vz[i] += (s.vz * .6 - vz[i]) * c + dz * o;
        spin[i] += (dx * s.vz - dz * s.vx) * c * .05; age[i] += life[i] * c * .10;
      }
    }
  }
  function sim(dt) {
    for (let k = 0; k < alive; k++) {
      const i = order[k]; age[i] += age[i] > life[i] * .3 ? dt * hurry : dt; if (age[i] < 0) continue;
      if (age[i] >= life[i]) { // remove: the last slot moves into the hole
        const last = alive - 1;
        if (i !== last) { for (const a of all) a[i] = a[last]; for (let j = 0; j < alive; j++) if (order[j] === last) { order[j] = i; break; } }
        for (let j = k; j < last; j++) order[j] = order[j + 1];
        alive--; k--; continue;
      }
      const e = Math.exp(-drag[i] * dt), q = windy[i] * (1 - e) * .9;
      vx[i] = vx[i] * e + wind.x * q; vz[i] = vz[i] * e + wind.z * q; vy[i] = vy[i] * e + rise[i] * dt;
      px[i] += vx[i] * dt; py[i] += vy[i] * dt; pz[i] += vz[i] * dt; rot[i] += spin[i] * dt;
      if (floor[i]) { const t = age[i] / life[i], half = (s0[i] + (s1[i] - s0[i]) * Math.pow(t, grow[i])) * .24; if (py[i] < half) { const push = vy[i] < 0 ? -vy[i] * .5 : 0; if (push) { const h = Math.hypot(vx[i], vz[i]) + .3; vx[i] += vx[i] / h * push; vz[i] += vz[i] / h * push; vy[i] *= .1; } py[i] = half; } }
    }
  }
  const all = [px, py, pz, vx, vy, vz, age, life, s0, s1, rot, spin, drag, rise, windy, alpha, heat, cool, f0, f1, flip, seed, erode, grow, fin, soft, cr, cg, cb, floor, keep, depth];

  function write() {
    const m = G.camera.matrixWorldInverse.elements, a = m[2], b = m[6], c = m[10];
    for (let k = 0; k < alive; k++) { const i = order[k]; depth[i] = a * px[i] + b * py[i] + c * pz[i]; }  // more negative = further away
    for (let k = 1; k < alive; k++) { const i = order[k], d = depth[i]; let j = k - 1; while (j >= 0 && depth[order[j]] > d) { order[j + 1] = order[j]; j--; } order[j + 1] = i; }
    let n = 0, cover = 0; const pe = G.camera.projectionMatrix.elements[5], budget = G.quality === 'low' ? 2 : G.quality === 'medium' ? 3.8 : 6.5;
    const zc = m[14];
    for (let k = 0; k < alive; k++) {
      const i = order[k]; if (age[i] < 0) continue;
      const t = age[i] / life[i], fi = fin[i] > 0 ? Math.min(1, t / fin[i]) : 1, fo = t > .6 ? 1 - (t - .6) / .4 : 1, z = -(depth[i] + zc), sz = s0[i] + (s1[i] - s0[i]) * Math.pow(t, grow[i]);
      if (z < .8 - sz * .1 || alpha[i] * fi * fo < .02) continue;                 // behind the lens, or nothing left to see
      const nf = Math.min(1, Math.max(0, (z - 1.2) / 3.4)); if (alpha[i] * fi * fo * nf * nf * (3 - 2 * nf) < .09 && z < 4.6) continue;   // right on the lens it would only cost pixels
      const w1 = sz * pe / Math.max(z, .8) * .5, big = w1 > .7 ? (1.3 - w1) / .6 : 1; if (big < .04) continue;   // w1: how much of the screen's height it fills. A cloud that would hide everything dissolves instead
      cover += w1 * w1 * .47;      // how many screens of pixels all this costs
      const o = n++ * STRIDE;
      data[o] = px[i]; data[o + 1] = py[i]; data[o + 2] = pz[i]; data[o + 3] = sz;
      data[o + 4] = rot[i]; data[o + 5] = (f0[i] + (f1[i] - f0[i]) * Math.pow(t, .72)) * 63; data[o + 6] = flip[i]; data[o + 7] = alpha[i] * fi * fo * (2 - fo) * big;
      data[o + 8] = cr[i]; data[o + 9] = cg[i]; data[o + 10] = cb[i]; data[o + 11] = heat[i] * Math.exp(-cool[i] * age[i]);
      data[o + 12] = erode[i] + .42 * t * t * t; data[o + 13] = seed[i]; data[o + 14] = soft[i]; data[o + 15] = 0;
    }
    geo.instanceCount = n; dirty = n; api.cover = cover;
    hurry = cover > budget ? Math.min(3, cover / budget) : 1;                      // too much smoke for the graphics card: it clears faster
    if (n) { ib.clearUpdateRanges(); ib.addUpdateRange(0, n * STRIDE); ib.needsUpdate = true; }
  }

  return Object.assign(api, {
    async init() {
      const load = async (name) => {
        const b = await (await fetch(A + name)).blob(); let im;
        try { im = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch { im = await createImageBitmap(b); }   // older browsers know no options
        const t = new THREE.Texture(im); t.flipY = false; t.premultiplyAlpha = false; t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 1; t.needsUpdate = true;
        G.renderer?.initTexture?.(t); return t;
      };
      const [a, b] = await Promise.all([load('smoke_a.webp'), load('smoke_b.webp')]); U.tA.value = a; U.tB.value = b;
    },
    update(dt) {
      // smoke keeps crawling a little during hitstop: frozen bodies in moving air
      const d = G.paused ? 0 : Math.max(dt, (G.rdt || 0) * .25 * (G.simulating ? 1 : 0)); U.uTime.value += d;
      const h = Math.min(d, .05); if (alive) { if (dt > 0) stir(dt); sim(h); }
    },
    late() {
      if (!alive) { if (dirty) { geo.instanceCount = 0; dirty = 0; } return; }
      readLights(); readPlayer(); write();
    },
    state(now) { if (now === 'title') scan = true; },
    reset() { for (let i = 0; i < alive; i++) if (!keep[i]) age[i] = life[i]; if (alive) sim(0); },
  });
}
