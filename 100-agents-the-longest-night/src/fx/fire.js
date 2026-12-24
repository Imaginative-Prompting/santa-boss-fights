// @module key=fire order=56
// Fire. Flame tongues that stand on the ground, licks of flame that trail behind anything that burns,
// walls, lines and pillars of fire, and the light they throw on the snow.
// Every flame in the game is one draw call, every pool of firelight is a second one. Embers go through the
// shared particle engine, burnt snow through the shared stain map.
//
//   G.fire.burst(pos, power, dir?)                      a fireball
//   G.fire.patch(pos, {r, dur, h}) -> {alive, stop()}   burning coals in the snow
//   G.fire.line(a, b, {w, speed, dur, h}) -> {headAt(t), alive}
//   G.fire.ring({pos, r0, r1, speed, h, delay}) -> {radiusAt(t), alive}
//   G.fire.pillar(pos, {r, h, warn, dur}) -> {alive, stage}
//   G.fire.breath(from, dir, {dur, len, spread}) -> {alive, stop()}
//   G.fire.attach(object3D | () => Vector3, {r, h, rate, heat, off}) -> {rate, stop()}
//   G.fire.at(x, z) -> 0..1, is the ground burning here      G.fire.near(pos) -> 0..1, how loud it crackles there
// By itself: in phase 2 the beard, the shoulders and the crozier burn, higher while he strikes; a knight hit by fire
// burns until he rolls through the snow (bus: fire:out); a sword swung through burning ground burns too (bus: fire:blade).
import * as THREE from 'three';
import { depthUniforms, SOFT_DEPTH_GLSL } from '../render/depth.js';
import { TUNING } from '../tuning.js';

// What fire does to you: standing in it costs `floor` every `tick` seconds, cloth that caught fire costs `after` until it
// burns out or you roll through the snow. Never deadly, never while you are lying on the ground.
const RULE = { tick: 0.25, floor: 2.5, after: 1, afterTime: 2, blade: 1.2, bladeTime: 7, ...(TUNING.fire || {}) };
const HELPLESS = new Set(['hurt', 'knockdown', 'getup', 'grabbed', 'thrown', 'stagger', 'guardbreak', 'dead', 'riposte', 'busy', 'rise']);

const TONGUES = 200;            // flames that stand
const LICKS = 330;              // flames that fly
const FLAMES = TONGUES + LICKS;
const GLOWS = 40;
const STRIDE = 16;
const FOREVER = 1e6;

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3(), v3 = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const TAU = Math.PI * 2;

// small repeatable random: no garbage, the same fire every time
let seed = 4177;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const range = (a, b) => a + (b - a) * rnd();
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);

// ------------------------------------------------------------------ noise, tiles without a seam

function makeNoise(size = 128) {
  const layer = new Float64Array(size * size), data = new Uint8Array(size * size * 4);
  const cell = new Int32Array(size), next = new Int32Array(size), frac = new Float64Array(size), ease = new Float64Array(size);
  const stacks = [[4, 8, 16, 32], [6, 12, 24, 48], [9, 18, 36], [3, 6, 12]];
  // one slope per lattice point, worked out once; the pictures are the same as asking for it at every pixel
  const lattices = stacks.map((stack) => stack.map((cells) => {
    const n = cells * cells, gx = new Float64Array(n), gy = new Float64Array(n);
    for (let i = 0; i < n; i++) { const a = Math.fround(rnd() * TAU); gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
    return { cells, gx, gy };
  }));
  for (let c = 0; c < 4; c++) {
    layer.fill(0);
    let amp = 1, norm = 0;
    for (const { cells, gx, gy } of lattices[c]) {
      for (let i = 0; i < size; i++) {
        const f = (i / size) * cells, i0 = Math.floor(f), t = f - i0;
        cell[i] = i0; next[i] = (i0 + 1) % cells; frac[i] = t; ease[i] = t * t * t * (t * (t * 6 - 15) + 10);
      }
      for (let y = 0; y < size; y++) {
        const r0 = cell[y] * cells, r1 = next[y] * cells, ty = frac[y], sy = ease[y];
        for (let x = 0; x < size; x++) {
          const x0 = cell[x], x1 = next[x], tx = frac[x], sx = ease[x];
          const a = gx[r0 + x0] * tx + gy[r0 + x0] * ty, b = gx[r0 + x1] * (tx - 1) + gy[r0 + x1] * ty;
          const d = gx[r1 + x0] * tx + gy[r1 + x0] * (ty - 1), e = gx[r1 + x1] * (tx - 1) + gy[r1 + x1] * (ty - 1);
          const low = a + (b - a) * sx;
          layer[y * size + x] += (low + (d + (e - d) * sx - low) * sy) * amp;
        }
      }
      norm += amp; amp *= 0.52;
    }
    for (let i = 0; i < size * size; i++) data[i * 4 + c] = clamp(0.5 + (layer[i] / norm) * 1.05) * 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

// ------------------------------------------------------------------ shaders

const FLAME_VERT = /* glsl */`
attribute vec4 iPos;    // where it was lit, when
attribute vec4 iVel;    // how it moves, how long it lives
attribute vec4 iShape;  // width, height, seed, 0 standing .. 1 flying
attribute vec4 iLook;   // heat, gain, how much the wind has a say, turn
uniform float uTime;
uniform vec4 uWind;
varying vec2 vUv;
varying vec4 vA;        // seed, kind, age 0..1, heat
varying vec3 vB;        // width / height, gain, height above the ground
varying float vZ;       // distance from the lens
void main() {
  float age = uTime - iPos.w;
  float life = iVel.w;
  float k = age / life;
  if (age < 0.0 || k > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float s = iShape.z;
  float kind = iShape.w;
  vec2 q = position.xy;                       // x -0.5 .. 0.5, y 0 .. 1
  vUv = vec2(q.x * 2.0, q.y);
  vec3 p;
  vec4 mv;
  if (kind < 0.5) {
    float up = 1.0 - pow(1.0 - clamp(age / 0.34, 0.0, 1.0), 3.0);
    float down = 1.0 - smoothstep(max(life - 0.7, 0.0), life, age);
    float puls = 0.74 + 0.20 * sin(uTime * (3.3 + s * 2.4) + s * 40.0) + 0.12 * sin(uTime * 7.9 + s * 91.0);
    float over = 1.0 + 0.35 * exp(-age * 5.0);
    float h = 1.45 * iShape.y * up * (0.12 + 0.88 * down) * puls * over;
    float w = iShape.x * (0.5 + 0.5 * up) * (0.55 + 0.45 * down) * (1.1 - 0.2 * puls);
    vec3 base = iPos.xyz + iVel.xyz * min(age, life);
    vec3 tc = cameraPosition - base;
    vec2 d = normalize(tc.xz + vec2(1e-4, 0.0));
    vec3 right = vec3(d.y, 0.0, -d.x);
    float bend = q.y * q.y * h;
    p = base + right * (q.x * w) + vec3(0.0, q.y * h, 0.0);
    vec2 lean = uWind.xy * 0.085 * iLook.z - iVel.xz * 0.16;
    lean += vec2(sin(uTime * 2.3 + s * 33.0), cos(uTime * 1.9 + s * 57.0)) * 0.13;
    p.xz += lean * bend;
    // seen from above a flat flame gets short: lean it back so it keeps its height on the screen
    float above = clamp(tc.y / (length(tc.xz) + 0.01), 0.0, 1.0);
    p.xz -= d * q.y * h * above * 0.55;
    mv = viewMatrix * vec4(p, 1.0);
    vB = vec3(w / max(h, 0.01), iLook.y * (0.35 + 0.65 * up) * (0.4 + 0.6 * down), p.y);
    vA = vec4(s, 0.0, k, iLook.x * (0.72 + 0.28 * down));
  } else {
    float drag = 2.4;
    vec3 c = iPos.xyz + iVel.xyz * (1.0 - exp(-drag * age)) / drag;
    c.y += 1.25 * age * age;
    c.xz += uWind.xy * age * age * 0.55 * iLook.z;
    vec3 v = iVel.xyz * exp(-drag * age) + vec3(uWind.x * age * iLook.z, 1.3 + 2.5 * age, uWind.y * age * iLook.z);
    mv = viewMatrix * vec4(c, 1.0);
    vec3 vv = mat3(viewMatrix) * v;
    vec2 ax = normalize(vv.xy + vec2(1e-4));
    float size = mix(0.55, 1.25, sqrt(k)) * (1.0 - 0.35 * k);
    float along = iShape.y * size * (1.0 + 0.10 * min(length(vv.xy), 9.0));
    vec2 side = vec2(ax.y, -ax.x);
    mv.xy += side * q.x * iShape.x * size + ax * (q.y - 0.42) * along;
    vB = vec3(iShape.x / max(iShape.y, 0.01), iLook.y, c.y + (q.y - 0.42) * along);
    vA = vec4(s, 1.0, k, iLook.x);
  }
  // flying flames sit a little in front of what burns, same place on the screen: beard and coat do not swallow them
  if (kind > 0.5) mv.xyz *= 1.0 - min(0.34 / max(1.0, -mv.z), 0.2);
  vZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const FLAME_FRAG = /* glsl */`
uniform sampler2D uNoise;
uniform float uTime;
uniform float uGain;
varying vec2 vUv;
varying vec4 vA;
varying vec3 vB;
varying float vZ;
${SOFT_DEPTH_GLSL}
// from soot to white heat, linear HDR
vec3 fireColor(float x) {
  vec3 c = mix(vec3(0.10, 0.008, 0.002), vec3(0.62, 0.060, 0.006), smoothstep(0.0, 0.20, x));
  c = mix(c, vec3(1.45, 0.215, 0.014), smoothstep(0.16, 0.46, x));
  c = mix(c, vec3(2.15, 0.58, 0.046), smoothstep(0.42, 0.74, x));
  c = mix(c, vec3(3.0, 1.50, 0.30), smoothstep(0.74, 1.02, x));
  return mix(c, vec3(5.0, 3.5, 1.5), smoothstep(1.02, 1.45, x));
}
void main() {
  float s = vA.x, k = vA.z, heat = vA.w;
  float x = clamp(vUv.x, -1.0, 1.0), y = clamp(vUv.y, 0.0, 1.0);   // smoothed edges read a hair outside the card: pow() of that is not a number
  float asp = clamp(vB.x, 0.25, 2.5);
  float f, a;
  if (vA.y < 0.5) {
    if (abs(x) > 0.72 + 0.62 * y) discard;
    float t = uTime * (0.85 + 0.3 * s);
    vec4 n1 = texture2D(uNoise, vec2(x * 0.16 * asp + s * 7.13, y * 0.23 - t * 0.36));
    vec4 n2 = texture2D(uNoise, vec2(x * 0.34 * asp - s * 3.71 + (n1.g - 0.5) * 0.22, y * 0.46 - t * 0.74));
    float n3 = texture2D(uNoise, vec2(x * 0.8 * asp + s * 1.9 + (n2.r - 0.5) * 0.2, y * 0.95 - t * 1.25)).b;
    float xx = x + (n1.r - 0.5) * 1.9 * y * (1.0 - 0.3 * y) + (n2.g - 0.5) * 0.5 * y;
    float w = mix(0.68, 0.12, pow(y, 0.8)) * (0.70 + 0.30 * smoothstep(0.0, 0.26, y));
    float d = 1.0 - abs(xx) / w;
    float n = n2.r * 0.62 + n3 * 0.38;
    f = d * 0.60 + 0.26 + (n - 0.5) * (1.3 + 3.0 * y) - y * y * 0.62;
    f = min(f, d * 1.6 + 0.35);
    f *= 1.0 - smoothstep(0.80, 1.0, abs(x));
    f *= 1.0 - smoothstep(0.86, 1.0, y);
    a = smoothstep(0.03, 0.36, f) * smoothstep(0.0, 0.20, y + 0.05 * (1.0 - abs(x)));
    f = f * (1.22 - 0.62 * y) * (0.52 + 0.48 * smoothstep(0.0, 0.24, y));
  } else {
    float yy = (y - 0.40) * 1.7;
    float reach = max(abs(x) - 0.46 * smoothstep(-0.4, 1.0, yy), 0.0) * (yy > 0.0 ? 1.0 + yy * 1.25 : 1.0);
    if (1.52 - sqrt(reach * reach + yy * yy * (yy > 0.0 ? 0.82 : 1.9)) - k * k * 0.95 < 0.0) discard;
    float t = uTime * 0.9 + s * 9.0;
    vec4 n1 = texture2D(uNoise, vec2(x * 0.20 + s * 5.3, y * 0.24 - t * 0.33));
    float n2 = texture2D(uNoise, vec2(x * 0.46 - s * 2.7 + (n1.g - 0.5) * 0.3, y * 0.52 - t * 0.66)).r;
    // round below, drawn out to a tip above
    float narrow = yy > 0.0 ? 1.0 + yy * 1.25 : 1.0;
    float xx = (x + (n1.r - 0.5) * 1.1 * smoothstep(-0.4, 1.0, yy)) * narrow;
    float r = sqrt(xx * xx + yy * yy * (yy > 0.0 ? 0.82 : 1.9));
    f = 0.92 - r + (n2 - 0.5) * 1.35 + (n1.b - 0.5) * 0.5;
    f -= k * k * 0.95 + (1.0 - smoothstep(0.0, 0.10, k)) * 0.25;
    f *= 1.0 - smoothstep(0.78, 1.0, max(abs(x), abs(y * 2.0 - 1.0)));
    a = smoothstep(0.0, 0.34, f);
    f *= 1.22 - 0.72 * k;
  }
  if (a < 0.004) discard;
  vec3 col = fireColor(f * (0.48 + 0.62 * heat)) * uGain * vB.y;
  // the ground swallows the lower edge instead of cutting it
  a *= smoothstep(-0.10, 0.10, vB.z);
  a *= softFade(vZ, mix(0.30, 0.16, vA.y));
  a *= smoothstep(mix(1.3, 2.4, vA.y * vA.z), mix(3.4, 5.2, vA.y * vA.z), vZ);   // never a curtain in front of the lens
  // flames cover each other instead of adding up, so a big fire stays orange and does not burn out to white
  float cover = a * mix(0.74, 0.50, vA.y * k);
  gl_FragColor = vec4(col * a, cover);
}`;

// Firelight. A box around every fire; for each pixel in it the scene depth says which point of snow, stone or coat
// is there, and that point gets brighter. It multiplies what is already on the screen, so the light keeps every
// grain of the surface and costs no real light.
const GLOW_VERT = /* glsl */`
attribute vec4 iPos;    // centre, radius
attribute vec4 iTint;   // colour, strength already flickered
varying vec3 vRay;
varying float vZ;
varying vec4 vLight;
varying vec4 vTint;
void main() {
  vec3 p = iPos.xyz + position * 2.0 * iPos.w;
  vRay = p - cameraPosition;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vZ = -mv.z;
  vLight = iPos;
  vTint = iTint;
  gl_Position = projectionMatrix * mv;
}`;

const GLOW_FRAG = /* glsl */`
varying vec3 vRay;
varying float vZ;
varying vec4 vLight;
varying vec4 vTint;
${SOFT_DEPTH_GLSL}
void main() {
  float dist = sceneDistance();
  if (dist > 200.0) discard;
  vec3 p = cameraPosition + vRay * (dist / vZ);
  vec3 to = p - vLight.xyz;
  float r2 = dot(to, to) / (vLight.w * vLight.w);
  if (r2 > 1.0) discard;
  float fall = (1.0 - r2) * (1.0 - r2) / (1.0 + 9.0 * r2);
  gl_FragColor = vec4(max(vec3(0.25), 1.0 + vTint.rgb * (vTint.a * fall)), 1.0);
}`;

// ------------------------------------------------------------------ module

export default function create(G) {
  let clock = 0;
  let P = null, SPR = null, wind = null;
  const noise = makeNoise();
  const windU = { value: new THREE.Vector4(1.5, 1, 0, 2) };

  // ---- flames
  const quad = new THREE.PlaneGeometry(1, 1, 1, 6);
  quad.translate(0, 0.5, 0);
  const flameGeo = new THREE.InstancedBufferGeometry();
  flameGeo.index = quad.index;
  flameGeo.setAttribute('position', quad.attributes.position);
  const flames = new Float32Array(FLAMES * STRIDE);
  for (let i = 0; i < FLAMES; i++) { flames[i * STRIDE + 3] = -FOREVER; flames[i * STRIDE + 7] = 0.001; }
  const flameBuf = new THREE.InstancedInterleavedBuffer(flames, STRIDE, 1);
  flameBuf.setUsage(THREE.DynamicDrawUsage);
  flameGeo.setAttribute('iPos', new THREE.InterleavedBufferAttribute(flameBuf, 4, 0));
  flameGeo.setAttribute('iVel', new THREE.InterleavedBufferAttribute(flameBuf, 4, 4));
  flameGeo.setAttribute('iShape', new THREE.InterleavedBufferAttribute(flameBuf, 4, 8));
  flameGeo.setAttribute('iLook', new THREE.InterleavedBufferAttribute(flameBuf, 4, 12));
  flameGeo.instanceCount = FLAMES;
  const flameMat = new THREE.ShaderMaterial({
    name: 'flames',
    uniforms: { uTime: { value: 0 }, uNoise: { value: noise }, uWind: windU, uGain: { value: 1 }, ...depthUniforms },
    vertexShader: FLAME_VERT,
    fragmentShader: FLAME_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const flameMesh = new THREE.Mesh(flameGeo, flameMat);
  flameMesh.name = 'flames';
  flameMesh.frustumCulled = false;
  flameMesh.renderOrder = 30;
  flameMesh.visible = false;
  G.scene.add(flameMesh);

  // ---- firelight on the snow
  const glowGeo = new THREE.InstancedBufferGeometry();
  const box = new THREE.BoxGeometry(1, 1, 1);
  glowGeo.index = box.index;
  glowGeo.setAttribute('position', box.attributes.position);
  const glowPos = new THREE.InstancedBufferAttribute(new Float32Array(GLOWS * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const glowTint = new THREE.InstancedBufferAttribute(new Float32Array(GLOWS * 4), 4).setUsage(THREE.DynamicDrawUsage);
  glowGeo.setAttribute('iPos', glowPos);
  glowGeo.setAttribute('iTint', glowTint);
  glowGeo.instanceCount = GLOWS;
  const glowMat = new THREE.ShaderMaterial({
    name: 'firelight',
    uniforms: { ...depthUniforms },
    vertexShader: GLOW_VERT,
    fragmentShader: GLOW_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    side: THREE.BackSide,
    blending: THREE.CustomBlending,       // screen * (1 + light)
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.ZeroFactor,
  });
  const glowMesh = new THREE.Mesh(glowGeo, glowMat);
  glowMesh.name = 'firelight';
  glowMesh.frustumCulled = false;
  glowMesh.renderOrder = -5;
  glowMesh.visible = false;
  G.scene.add(glowMesh);

  // ---------------------------------------------------------------- pools
  let nextLick = 0, tongueHint = 0, lastFlameEnd = -1;
  // slower computers get fewer flying flames, never a different fight
  const share = () => (G.quality === 'low' ? 0.5 : G.quality === 'medium' ? 0.75 : 1);

  function write(i, x, y, z, birth, vx, vy, vz, life, w, h, s, kind, heat, gain, windy, turn) {
    const o = i * STRIDE;
    flames[o] = x; flames[o + 1] = y; flames[o + 2] = z; flames[o + 3] = birth;
    flames[o + 4] = vx; flames[o + 5] = vy; flames[o + 6] = vz; flames[o + 7] = life;
    flames[o + 8] = w; flames[o + 9] = h; flames[o + 10] = s; flames[o + 11] = kind;
    flames[o + 12] = heat; flames[o + 13] = gain; flames[o + 14] = windy; flames[o + 15] = turn;
    flameBuf.needsUpdate = true;
    if (birth + life > lastFlameEnd) lastFlameEnd = birth + life;
  }

  /** a flying lick of flame */
  function lick(x, y, z, vx, vy, vz, life, w, h, heat = 0.6, gain = 1, windy = 1, delay = 0) {
    const i = TONGUES + nextLick;
    nextLick = (nextLick + 1) % LICKS;
    write(i, x, y, z, clock + delay, vx, vy, vz, life, w, h, rnd(), 1, heat, gain, windy, 0);
  }

  /** a standing flame; takes a dead slot, or the one that would have died first */
  function tongue(x, y, z, life, w, h, heat = 0.6, gain = 1, delay = 0, vx = 0, vz = 0) {
    let best = -1, bestEnd = Infinity;
    for (let n = 0; n < TONGUES; n++) {
      const i = (tongueHint + n) % TONGUES;
      const o = i * STRIDE, end = flames[o + 3] + flames[o + 7];
      if (end < clock) { best = i; break; }
      if (end < bestEnd) { bestEnd = end; best = i; }
    }
    tongueHint = (best + 1) % TONGUES;
    write(best, x, y, z, clock + delay, vx, 0, vz, life, w, h, rnd(), 0, heat, gain, 1, 0);
    return best;
  }

  /** let a standing flame die down now */
  function douse(i, over = 0.7) {
    const o = i * STRIDE, end = flames[o + 3] + flames[o + 7];
    if (end > clock + over) { flames[o + 7] = Math.max(0.05, clock + over - flames[o + 3]); flameBuf.needsUpdate = true; }
  }

  // ---- lights that fires hold while they burn
  const glows = [];
  const raw = new Float32Array(GLOWS);
  for (let i = 0; i < GLOWS; i++) glows.push({ on: false, x: 0, y: 0, z: 0, r: 1, power: 0, birth: 0, life: 1, rise: 0.15, fall: 0.6, heat: 0.6, s: rnd() });
  /** Every light multiplies the picture, so two that overlap would multiply each other and burn the snow out to white.
   *  Real light adds: each one gets the share that makes all of them together come out as their sum, colour by colour. */
  const BRIGHTEST = 2.2;
  function addUp(lit) {
    const pa = glowPos.array, ta = glowTint.array;
    for (let i = 0; i < lit; i++) {
      const a = i * 4, own = raw[i];
      let all = own;
      for (let j = 0; j < lit; j++) {
        if (j === i) continue;
        const b = j * 4, d = Math.hypot(pa[a] - pa[b], pa[a + 1] - pa[b + 1], pa[a + 2] - pa[b + 2]) / (0.8 * Math.max(pa[a + 3], pa[b + 3]));
        if (d < 1) all += raw[j] * (1 - d);
      }
      const sum = Math.min(all, BRIGHTEST), share = all > 1e-6 ? own / all : 0;
      ta[a] = Math.pow(1 + 6.4 * sum, share) - 1;
      ta[a + 1] = Math.pow(1 + ta[a + 1] * sum, share) - 1;
      ta[a + 2] = Math.pow(Math.max(0.25, 1 - 0.45 * sum), share) - 1;
      ta[a + 3] = 1;
    }
  }
  function glow(x, y, z, r, power, life, heat = 0.6, rise = 0.12, fall = 0.6, delay = 0) {
    let g = null, weakest = null;
    for (const c of glows) {
      if (!c.on) { g = c; break; }
      if (!weakest || c.birth + c.life < weakest.birth + weakest.life) weakest = c;
    }
    g = g || weakest;
    g.on = true; g.x = x; g.y = y; g.z = z; g.r = r; g.power = power; g.birth = clock + delay; g.life = life; g.heat = heat; g.rise = rise; g.fall = fall;
    return g;
  }

  let groundHeight = null;
  const ground = (x, z) => {
    const h = groundHeight ? groundHeight(x, z) : 0;
    return h > 0 && h < 4 ? h : 0;
  };

  function embers(pos, n, o = {}) {
    if (!P || !P.burst) return;
    P.burst(Math.round(n), {
      pos, spread: o.spread ?? 0.4, spreadY: o.spreadY ?? 0.5,
      dir: o.dir || [0, 1, 0], cone: o.cone ?? 0.9, speed: o.speed || [1.5, 6],
      life: o.life || [0.8, 2.4], size: o.size || [0.03, 0.085], sizeEnd: 0.01,
      color: [7, 2.4, 0.42], colorEnd: [2.2, 0.22, 0.02], glow: o.glow ?? 1,
      gravity: o.gravity ?? -1.1, drag: o.drag ?? 1.5, turb: o.turb ?? 0.55, sprite: SPR.EMBER ?? SPR.DOT,
      add: 1, stretch: 0.035, fadeIn: 0.02, fadeOut: 0.45, floor: 0.02, bounce: 0.1,
    });
  }

  function smoke(pos, n, r, o = {}) {
    if (!P || !P.burst) return;
    P.burst(Math.round(n), {
      pos, spread: r * 0.6, spreadY: 0.5, dir: [0, 1, 0], cone: 0.5, speed: o.speed || [0.8, 2.2],
      life: o.life || [1.0, 2.0], size: [r * 0.7, r * 1.1], sizeEnd: r * 2.3,
      color: 0x15110f, colorEnd: 0x0c0a0a, alpha: o.alpha ?? 0.32, fadeIn: 0.18, fadeOut: 0.6,
      gravity: -0.8, drag: 0.8, turb: 0.5, rot: [0, 6.28], spin: [-0.6, 0.6], sprite: SPR.SMOKE, add: 0, lit: 0.6, floor: null,
      delay: o.delay || 0,
    });
  }

  const stain = (kind, x, z, size, a = 1) => { G.decals?.stamp?.(kind, x, z, { size, a, rot: rnd() * TAU }); };
  const light = (pos, power, sec, r) => { G.lights?.flash?.(pos, 0xff7a22, power, sec, r); };

  // ---------------------------------------------------------------- things that go on for a while
  const jobs = [];
  const spots = [];   // burning ground: {x, z, r, from, to}
  function job(o) { jobs.push(o); o.t = 0; o.alive = true; return o; }
  function spot(x, z, r, from, to, burns = false) { const s = { x, z, r, from, to, burns }; spots.push(s); return s; }

  function fxPos(at, out) {
    if (!at) return out.set(0, 0, 0);
    if (typeof at === 'function') { const p = at(); return p ? out.copy(p) : null; }
    if (at.isObject3D) { at.updateWorldMatrix(true, false); return out.setFromMatrixPosition(at.matrixWorld); }
    return Array.isArray(at) ? out.fromArray(at) : out.copy(at);
  }

  // ---------------------------------------------------------------- public

  function burst(pos, power = 1, dir = null) {
    const p = Math.sqrt(Math.max(0.05, power));
    const n = Math.round((11 + 13 * p) * share());
    for (let i = 0; i < n; i++) {
      const a = rnd() * TAU, e = Math.acos(1 - rnd() * 1.15), sp = range(2.0, 8.5) * p;
      let vx = Math.cos(a) * Math.sin(e) * sp, vy = Math.abs(Math.cos(e)) * sp * 0.9 + 1, vz = Math.sin(a) * Math.sin(e) * sp;
      if (dir) { vx += dir.x * 6 * p; vy += dir.y * 6 * p; vz += dir.z * 6 * p; }
      const w = range(0.55, 1.25) * p;
      lick(pos.x + vx * 0.03, pos.y + vy * 0.03, pos.z + vz * 0.03, vx, vy, vz, range(0.30, 0.72) * (0.8 + 0.2 * p), w, w * range(1.1, 1.6), range(0.6, 1), 1.15, 0.6, rnd() * 0.05);
    }
    // the white heart of it, two frames of glare
    lick(pos.x, pos.y - 0.2 * p, pos.z, 0, 0.5, 0, 0.20, 2.3 * p, 2.3 * p, 1.25, 1.5, 0, 0);
    embers(pos, 26 * p, { speed: [3 * p, 11 * p], cone: 1.5, spread: 0.3 * p });
    embers(pos, 14 * p, { speed: [0.5, 3], cone: 0.8, spread: 0.7 * p, life: [1.6, 3.6] });
    smoke(pos, 5 + 3 * p, 0.9 * p, { delay: 0.12 });
    glow(pos.x, ground(pos.x, pos.z) + 0.06, pos.z, 6.5 * p, 1.0, 0.7, 0.8, 0.02, 0.66);
    light(pos, 40 * p, 0.3, 12 * p);
    if (pos.y < 1.6) stain('scorch', pos.x, pos.z, 2.6 * p, 0.9);
  }

  function patch(pos, { r = 1.5, dur = 5, h = 1.2, heat = 0.6, delay = 0, burns = false } = {}) {
    const n = Math.round(clamp(4 + r * r * 4.0, 5, 24));
    const ids = [];
    for (let i = 0; i < n; i++) {
      const q = Math.sqrt((i + 0.5) / n), a = i * 2.39996 + rnd() * 0.7, d = q * r * 0.92;
      const x = pos.x + Math.cos(a) * d, z = pos.z + Math.sin(a) * d;
      const tall = h * (1.2 - 0.6 * q) * range(0.75, 1.25);
      ids.push(tongue(x, ground(x, z) - 0.05, z, dur * range(0.72, 1) + 0.3, tall * range(0.75, 1.1), tall, heat * range(0.75, 1.15), 1, delay + q * 0.18 + rnd() * 0.08));
    }
    const y = ground(pos.x, pos.z) + 0.07;
    const g = glow(pos.x, y + 0.25, pos.z, r * 2.7 + 2.6, 1.7, dur + 0.5, heat, 0.3, 1.2, delay);
    const s = spot(pos.x, pos.z, r, clock + delay + 0.3, clock + delay + dur * 0.88, burns);
    stain('melt', pos.x, pos.z, r * 2.5, 0.9);
    stain('scorch', pos.x, pos.z, r * 1.9, 0.9);
    stain('ember', pos.x, pos.z, r * 1.7, 1);
    const c = new THREE.Vector3(pos.x, y, pos.z);
    let acc = 0, puff = 0.4;
    return job({
      len: dur + delay, r, pos: c,
      step(dt) {
        if (this.t < delay) return;
        acc += dt * (9 + 9 * r);
        while (acc >= 1) { acc -= 1; embers(c, 1, { spread: r * 0.8, spreadY: 0.1, speed: [0.6, 2.6], life: [1.2, 3.2], cone: 0.4 }); }
        puff -= dt;
        if (puff <= 0) { puff = 0.55; v1.copy(c); v1.y += h; smoke(v1, 1, 0.5 + r * 0.35, { alpha: 0.2 }); }
      },
      stop() {
        for (const i of ids) douse(i, 0.7);
        g.life = Math.min(g.life, clock - g.birth + 0.7); g.fall = 0.7;
        s.to = Math.min(s.to, clock + 0.2);
        this.alive = false;
      },
    });
  }

  function line(a, b, { w = 1, speed = 14, dur = 2.5, h = 1.4, heat = 0.65 } = {}) {
    const from = new THREE.Vector3(a.x, 0, a.z), to = new THREE.Vector3(b.x, 0, b.z);
    const len = Math.max(0.01, from.distanceTo(to));
    const dx = (to.x - from.x) / len, dz = (to.z - from.z) / len;
    const step = 0.52;
    let done = 0;
    return job({
      len: len / speed + dur,
      headAt: (t) => Math.min(len, Math.max(0, t * speed)),
      step() {
        const head = Math.min(len, this.t * speed);
        while (done <= head && done <= len) {
          const j = (rnd() - 0.5) * w * 0.8;
          const x = from.x + dx * done - dz * j, z = from.z + dz * done + dx * j, y = ground(x, z);
          const tall = h * range(0.7, 1.25);
          tongue(x, y - 0.05, z, dur * range(0.65, 1), tall * range(0.6, 0.85), tall, heat * range(0.8, 1.15), 1, 0, dx * 0.12, dz * 0.12);
          // the head of the fire throws itself forward
          lick(x, y + 0.25, z, dx * speed * 0.45 + range(-1, 1), range(1.5, 4), dz * speed * 0.45 + range(-1, 1), range(0.25, 0.5), 0.8 * h * 0.7, 1.1 * h * 0.7, 0.95, 1.1, 0.4);
          embers(v1.set(x, y + 0.2, z), 2, { speed: [1.5, 5], cone: 0.7, spread: w * 0.4 });
          if (Math.floor(done / step) % 3 === 0) {
            glow(x, y + 0.25, z, 3.2 + w, 1.15, dur, heat, 0.08, 0.9);
            stain('scorch', x, z, 1.5 + w * 0.5, 0.8); stain('ember', x, z, 1.1 + w * 0.4, 1);
            spot(x, z, w * 0.5 + 0.25, clock + 0.1, clock + dur * 0.75, true);
          }
          done += step;
        }
      },
      stop() { this.alive = false; },
    });
  }

  function ring({ pos, r0 = 0.5, r1 = 12, speed = 9, h = 1.6, delay = 0, heat = 0.7 }) {
    const c = new THREE.Vector3(pos.x, 0, pos.z);
    const dur = (r1 - r0) / speed;
    const n = 54;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + rnd() * 0.06, ca = Math.cos(a), sa = Math.sin(a);
      // it stays closed while it grows: flames get wider with the distance they have to cover
      tongue(c.x + ca * r0, -0.05, c.z + sa * r0, dur + 0.25, (TAU * (r0 + r1) * 0.62) / n * 2.1, h * range(0.8, 1.2), heat * range(0.9, 1.15), 1, delay, ca * speed, sa * speed);
    }
    glow(c.x, 0.08, c.z, r1 * 1.15, 0.45, delay + dur + 0.4, heat, 0.2, 0.5);
    let next = 0;
    return job({
      len: delay + dur,
      radiusAt: (t) => Math.min(r1, r0 + Math.max(0, t - delay) * speed),
      step() {
        if (this.t < delay || this.t < next) return;
        next = this.t + 0.045;
        const r = this.radiusAt(this.t);
        for (let i = 0; i < 5; i++) {
          const a = rnd() * TAU;
          v1.set(c.x + Math.cos(a) * r, 0.3, c.z + Math.sin(a) * r);
          embers(v1, 2, { speed: [1, 4], cone: 0.8, spread: 0.3 });
        }
        const a = rnd() * TAU;
        stain('scorch', c.x + Math.cos(a) * r, c.z + Math.sin(a) * r, 1.6, 0.6);
      },
      stop() { this.alive = false; },
    });
  }

  function pillar(pos, { r = 1.2, h = 7, warn = 0.8, dur = 1.2, heat = 0.85 } = {}) {
    const c = new THREE.Vector3(pos.x, ground(pos.x, pos.z), pos.z);
    // the warning: the crack glows and grows to its full size exactly when it blows
    glow(c.x, c.y + 0.07, c.z, r * 3, 0.9, warn + 0.15, 0.35, warn, 0.12);
    stain('cracks', c.x, c.z, r * 2.2, 1);
    let next = 0, blown = false, acc = 0;
    return job({
      len: warn + dur, r, pos: c, stage: 'warn',
      step(dt) {
        if (this.t < warn) {
          const k = this.t / warn;
          acc += dt * (6 + 40 * k);
          while (acc >= 1) {
            acc -= 1;
            const a = rnd() * TAU, d = Math.sqrt(rnd()) * r * k;
            embers(v1.set(c.x + Math.cos(a) * d, c.y + 0.05, c.z + Math.sin(a) * d), 1, { speed: [1, 3 + 5 * k], cone: 0.15, spread: 0.05, life: [0.4, 1.1] });
          }
          return;
        }
        if (!blown) {
          blown = true; this.stage = 'burn';
          burst(v1.set(c.x, c.y + 0.4, c.z), 0.8);
          glow(c.x, c.y + 0.08, c.z, r * 5 + 3, 1.6, dur + 0.5, heat, 0.04, 0.5);
          for (let i = 0; i < 9; i++) {
            const a = (i / 9) * TAU, d = i ? r * 0.8 : 0;
            tongue(c.x + Math.cos(a) * d, c.y - 0.05, c.z + Math.sin(a) * d, dur + range(0.1, 0.7), r * 1.3, h * (i ? 0.32 : 0.5) * range(0.8, 1.2), heat, 1);
          }
          this.fire = spot(c.x, c.z, r, clock, clock + dur, true);
        }
        if (this.t < next) return;
        next = this.t + 0.022;
        const fade = clamp((this.len - this.t) / 0.35);
        for (let i = 0; i < 2; i++) {
          // four arms of fire that wind round each other, each with its own height
          const arm = Math.floor(rnd() * 4), a = arm * 1.571 + this.t * 5.5 + rnd() * 0.7, d = r * (0.25 + 0.35 * rnd());
          const tall = h * (0.55 + 0.45 * Math.sin(this.t * (6.1 + arm * 1.7) + arm * 2.1) ** 2) * range(0.55, 1.1) * (0.4 + 0.6 * fade);
          lick(c.x + Math.cos(a) * d, c.y + rnd() * 0.4, c.z + Math.sin(a) * d, -Math.sin(a) * 2.2, tall * 3.1, Math.cos(a) * 2.2, range(0.42, 0.8), r * range(0.8, 1.35), r * range(1.7, 2.9), heat * range(0.8, 1.15), 1.05, 0.5);
        }
        embers(v1.set(c.x, c.y + 0.6, c.z), 3, { speed: [6, 16], cone: 0.35, spread: r * 0.5 });
      },
      stop() { if (this.fire) this.fire.to = clock; this.alive = false; },
    });
  }

  function breath(from, dir, { dur = 1.5, len = 8, spread = 0.35, heat = 0.85, ground: burns = true } = {}) {
    const p = new THREE.Vector3(), d = new THREE.Vector3();
    let acc = 0, mark = 0;
    return job({
      len: dur,
      step(dt) {
        if (!fxPos(from, p) || !fxPos(dir, d) || d.lengthSq() < 1e-6) return;
        d.normalize();
        acc += dt * 88 * share();
        const fly = 0.62, sp = (len * 2.4) / (1 - Math.exp(-2.4 * fly));
        while (acc >= 1) {
          acc -= 1;
          const back = rnd() * dt;
          v2.set(range(-1, 1), range(-0.7, 0.7), range(-1, 1)).multiplyScalar(spread).add(d).normalize().multiplyScalar(sp * range(0.75, 1.05));
          lick(p.x + v2.x * back, p.y + v2.y * back, p.z + v2.z * back, v2.x, v2.y, v2.z, fly * range(0.8, 1.1), range(0.9, 1.7), range(1.3, 2.3), heat * range(0.85, 1.2), 1.0, 0.3);
        }
        embers(p, 2, { dir: [d.x, d.y, d.z], cone: spread, speed: [len, len * 2.4], spread: 0.15 });
        mark -= dt;
        if (mark <= 0 && burns && d.y < 0.1) {
          mark = 0.16;
          const reach = len * range(0.45, 0.95);
          v3.copy(d).multiplyScalar(reach).add(p);
          v3.x += range(-1, 1) * spread * reach; v3.z += range(-1, 1) * spread * reach;
          tongue(v3.x, ground(v3.x, v3.z) - 0.05, v3.z, range(0.9, 1.9), 0.9, range(0.7, 1.3), heat * 0.8);
          glow(v3.x, ground(v3.x, v3.z) + 0.07, v3.z, 3.2, 0.7, 1.4, heat, 0.1, 0.8);
          stain('scorch', v3.x, v3.z, 1.8, 0.7);
          spot(v3.x, v3.z, 0.6, clock + 0.1, clock + 0.9, true);
        }
      },
      stop() { this.alive = false; },
    });
  }

  // ---- things that burn while they move
  const holders = [];
  function attach(on, { r = 0.2, h = 0.6, rate = 26, heat = 0.6, off = null, life = 0.5, gain = 1, sparks = 0.25, tag = '' } = {}) {
    const e = {
      on, r, h, rate, heat, life, gain, sparks, tag, alive: true, acc: rnd(),
      off: off ? new THREE.Vector3().fromArray(off) : null,
      was: new THREE.Vector3(), has: false,
      stop() { this.alive = false; },
    };
    holders.push(e);
    return e;
  }

  function runHolder(e, dt) {
    if (e.rate <= 0) { e.has = false; return; }
    if (e.on && e.on.isObject3D) {
      e.on.updateWorldMatrix(true, false);
      if (e.off) v1.copy(e.off).applyMatrix4(e.on.matrixWorld); else v1.setFromMatrixPosition(e.on.matrixWorld);
    } else { if (!fxPos(e.on, v1)) { e.has = false; return; } if (e.off) v1.add(e.off); }
    if (!Number.isFinite(v1.x + v1.y + v1.z)) return;
    if (!e.has || e.was.distanceToSquared(v1) > 9) { e.was.copy(v1); e.has = true; }
    // carried along a little, so that fast swings leave a banner of fire behind them
    const inv = dt > 0 ? 1 / dt : 0;
    const cx = clamp((v1.x - e.was.x) * inv, -14, 14), cy = clamp((v1.y - e.was.y) * inv, -14, 14), cz = clamp((v1.z - e.was.z) * inv, -14, 14);
    const fast = Math.hypot(cx, cy, cz);
    e.acc += dt * e.rate * share() * (1 + Math.min(1.3, fast * 0.11));
    while (e.acc >= 1) {
      e.acc -= 1;
      const f = rnd();                              // spread along the way it went during this frame
      const a = rnd() * TAU, d = Math.sqrt(rnd()) * e.r;
      const x = e.was.x + (v1.x - e.was.x) * f + Math.cos(a) * d;
      const y = e.was.y + (v1.y - e.was.y) * f + range(-0.4, 0.4) * e.r;
      const z = e.was.z + (v1.z - e.was.z) * f + Math.sin(a) * d;
      const s = range(0.75, 1.25);
      lick(x, y, z, cx * 0.32 + range(-0.3, 0.3), cy * 0.25 + range(0.5, 1.4), cz * 0.32 + range(-0.3, 0.3), e.life * range(0.7, 1.25), e.h * 0.72 * s, e.h * s, e.heat * range(0.8, 1.2), e.gain, 0.8);
      if (rnd() < e.sparks) embers(v2.set(x, y, z), 1, { speed: [0.3, 2.2], cone: 0.7, spread: e.r, life: [0.9, 2.6] });
    }
    e.was.copy(v1);
  }

  function at(x, z) {
    let best = 0;
    for (const s of spots) {
      if (clock < s.from || clock > s.to) continue;
      const d = Math.hypot(x - s.x, z - s.z);
      if (d < s.r) best = Math.max(best, 1 - (d / s.r) * 0.5);
    }
    return best;
  }

  function clear() {
    for (let i = 0; i < FLAMES; i++) { flames[i * STRIDE + 3] = -FOREVER; flames[i * STRIDE + 7] = 0.001; }
    flameBuf.needsUpdate = true;
    lastFlameEnd = -1;
    jobs.length = 0; spots.length = 0;
    for (const e of holders) e.alive = false;
    holders.length = 0;
    ablaze = []; hook = null; onHim = []; onBlade = []; burnLeft = 0; bladeLeft = 0;
    for (const g of glows) g.on = false;
    glowTint.array.fill(0); glowTint.needsUpdate = true;
  }

  // ---------------------------------------------------------------- the burning saint
  let ablaze = [], hook = null;
  const bone = (name) => {
    const b = (G.bossBody && G.bossBody.bones) || (G.boss && (G.boss.bones || (G.boss.rig && G.boss.rig.bones)));
    return (b && b[name]) || null;
  };
  function ignite() {
    quench();
    const add = (name, o) => { const b = bone(name); if (b) ablaze.push(attach(b, { tag: 'boss', ...o })); };
    add('beard3', { r: 0.20, h: 0.62, rate: 22, heat: 0.60, off: [0, -0.15, 0.10] });
    add('beard2', { r: 0.24, h: 0.50, rate: 12, heat: 0.50, off: [0, 0, 0.10] });
    add('clavL', { r: 0.30, h: 0.52, rate: 9, heat: 0.52, off: [0.45, 0.20, -0.08] });
    add('clavR', { r: 0.30, h: 0.52, rate: 9, heat: 0.52, off: [-0.45, 0.20, -0.08] });
    for (const e of ablaze) e.base = e.rate;
    // the hook of the crozier: glows by itself, and drags a banner of fire through every swing
    hook = attach(hookPos, { r: 0.13, h: 0.55, rate: 12, heat: 0.7, life: 0.42, sparks: 0.35, tag: 'boss' });
    ablaze.push(hook); hook.base = 12;
  }
  const hookAt = new THREE.Vector3();
  function hookPos() {
    const h = G.crozier && G.crozier.sockets && G.crozier.sockets.hook;
    if (h) { h.updateWorldMatrix(true, false); return hookAt.setFromMatrixPosition(h.matrixWorld); }
    return G.boss && G.boss.crozier && G.boss.crozier.tip;
  }
  function quench() { for (const e of ablaze) e.stop(); ablaze = []; hook = null; }

  // ---------------------------------------------------------------- the burning knight: a roll in the snow puts it out
  let onHim = [], burnLeft = 0;
  const knight = (up, side) => () => {
    const p = G.player; if (!p || !p.pos) return null;
    const c = Math.cos(p.yaw || 0), n = Math.sin(p.yaw || 0);
    const low = p.state === 'dead' || p.state === 'down' ? 0.35 : 1;
    return v3.set(p.pos.x + c * side - n * 0.10, (p.pos.y || 0) + up * low, p.pos.z - n * side - c * 0.10);
  };
  function scorchHim(sec) {
    burnLeft = Math.max(burnLeft, sec);
    if (onHim.length) return;
    onHim = [
      attach(knight(1.25, 0.12), { r: 0.16, h: 0.42, rate: 20, heat: 0.6, life: 0.4, tag: 'knight' }),
      attach(knight(0.75, -0.14), { r: 0.16, h: 0.36, rate: 14, heat: 0.55, life: 0.36, tag: 'knight' }),
    ];
    for (const e of onHim) e.base = e.rate;
  }
  function putOut(hiss) {
    if (!onHim.length) return;
    for (const e of onHim) e.stop();
    onHim = []; burnLeft = 0;
    const p = G.player && G.player.pos;
    if (hiss && p) {
      v1.set(p.x, (p.y || 0) + 0.5, p.z);
      G.fx?.burst?.('steam', v1, { n: 10 }); embers(v1, 14, { speed: [1, 4], cone: 1.2 });
      G.bus?.emit?.('fire:out', { pos: { x: p.x, y: 0.5, z: p.z } });
    }
  }

  const on = (name, fn) => { if (G.bus && G.bus.on) G.bus.on(name, (e) => { try { fn(e || {}); } catch (err) { /* fire never breaks the fight */ } }); };
  on('boss:phase', (e) => { if (e.n >= 2) { if (!ablaze.length) ignite(); } else quench(); });
  on('p2:ignite', () => { if (!ablaze.length) ignite(); });
  on('boss:death', () => quench());
  on('player:burn', (e) => { if (e.from !== 'cloth') scorchHim(0.7); });
  on('player:hurt', (e) => {
    if (e.dead || !(e.fire || /coal|breath|ember/.test(String(e.moveId || '')))) return;
    scorchHim(RULE.afterTime);
    if (told < 2) { told++; G.tutorial?.prompt?.('dodge', 'Roll! The snow puts it out', { time: 2.6 }); }
  });
  on('player:roll', () => putOut(true));

  let told = 0, tick = 0;
  function burnRule(dt) {
    const p = G.player;
    if (G.state !== 'fight' || !p || !p.pos || !(p.hp > 1) || (!spots.length && burnLeft <= 0)) return;
    tick -= dt;
    if (tick > 0) return;
    tick = RULE.tick;
    if (p.iframes || p.invulnerable || HELPLESS.has(p.state)) return;
    let floor = false;
    for (const s of spots) if (s.burns && clock > s.from && clock < s.to && Math.hypot(p.pos.x - s.x, p.pos.z - s.z) < s.r) { floor = true; break; }
    if (!floor && !onHim.length) return;
    const dmg = floor ? RULE.floor : RULE.after;
    if (dmg <= 0) return;
    p.hp = Math.max(1, p.hp - dmg);
    G.bus?.emit?.('player:burn', { dmg, from: floor ? 'floor' : 'cloth', pos: { x: p.pos.x, y: 0.4, z: p.pos.z } });
  }

  // ---------------------------------------------------------------- his fire on your blade
  // A swing that passes through burning ground sets the sword alight: for some seconds it cuts deeper, and it shows.
  let bladeLeft = 0, onBlade = [], owned = false;
  const along = (k) => { const out = new THREE.Vector3(); return () => { const w = G.player && G.player.sword; return w && w.tip ? out.copy(w.base).lerp(w.tip, k) : null; }; };
  function lightBlade(sec = RULE.bladeTime) {
    const fresh = bladeLeft <= 0;
    bladeLeft = Math.max(bladeLeft, sec);
    if (!fresh) return;
    onBlade = [0.34, 0.62, 0.92].map((k, i) => attach(along(k), { r: 0.035, h: 0.30 + 0.05 * i, rate: 17, heat: 0.75, life: 0.30, sparks: 0.10, tag: 'blade' }));
    const tip = G.player.sword.tip;
    embers(tip, 22, { speed: [2, 6], cone: 1.4 });
    light(tip, 26, 0.3, 7);
    G.audio?.play?.('fireSwing', { pos: tip, gain: 0.8 });
    G.input?.rumble?.('light');
    G.bus?.emit?.('fire:blade', { on: true, pos: { x: tip.x, y: tip.y, z: tip.z } });
    if (!owned && G.boss && !G.boss.staggered) { owned = true; G.after?.(0.7, () => { if (G.state === 'fight') G.bus?.emit?.('boss:say', { text: 'That fire is mine.', voice: 'fire', dur: 1.8, key: 'fire_blade' }); }); }
  }
  function coolBlade() {
    for (const e of onBlade) e.stop();
    onBlade = [];
    if (bladeLeft > 0) G.bus?.emit?.('fire:blade', { on: false });
    bladeLeft = 0;
  }
  function bladeRule(dt) {
    const p = G.player, w = p && p.sword;
    if (bladeLeft > 0) { bladeLeft -= dt; if (bladeLeft <= 0) { bladeLeft = 0.001; coolBlade(); } }
    if (!w || !w.tip || !spots.length || p.state !== 'attack') return;
    for (const s of spots) {
      if (clock < s.from || clock > s.to) continue;
      for (let i = 1; i <= 3; i++) {
        const k = i / 3, x = w.base.x + (w.tip.x - w.base.x) * k, y = w.base.y + (w.tip.y - w.base.y) * k, z = w.base.z + (w.tip.z - w.base.z) * k;
        if (y < 1.7 && Math.hypot(x - s.x, z - s.z) < s.r + 0.25) { lightBlade(); return; }
      }
    }
  }
  on('boss:hurt', (e) => {
    if (bladeLeft <= 0 || !e.pos) return;
    const p = e.pos;
    for (let i = 0; i < 7; i++) { const a = rnd() * TAU; lick(p.x, p.y, p.z, Math.cos(a) * range(1, 3), range(0.5, 3), Math.sin(a) * range(1, 3), range(0.22, 0.42), 0.42, 0.62, 0.85, 1.1, 0.6); }
    embers(v2.set(p.x, p.y, p.z), 10, { speed: [2, 7], cone: 1.3 });
  });

  // he burns higher while he winds up and strikes
  function tend(dt) {
    if (ablaze.length) {
      const m = G.boss && G.boss.move, st = m && m.stage;
      const want = st === 'active' ? 1 : st === 'windup' ? 0.55 : 0;
      rage += (want - rage) * Math.min(1, dt * 9);
      for (const e of ablaze) { e.rate = G.boss.hidden ? 0 : e.base * (1 + rage * (e === hook ? 2.8 : 0.7)); }
      if (hook) { hook.h = 0.50 + 0.28 * rage; hook.r = 0.12 + 0.06 * rage; }
    }
    if (onHim.length) {
      burnLeft -= dt;
      const k = clamp(burnLeft / 0.8, 0.15, 1);
      for (const e of onHim) e.rate = e.base * k;
      if (burnLeft <= 0) { putOut(false); G.bus?.emit?.('fire:burntout', {}); }
    }
    // the air above the biggest fire near the lens shivers
    if (G.distort && G.distort.haze) {
      let best = null, bd = 400;
      for (const j of jobs) { if (!j.r || !j.pos || j.stage === 'warn') continue; const d = j.pos.distanceToSquared(G.camera.position); if (d < bd) { bd = d; best = j; } }
      if (best) G.distort.haze('fire', v2.set(best.pos.x, best.pos.y + 1.3, best.pos.z), { w: best.r * 1.6, h: 2.6, power: 0.5 });
    }
  }
  let rage = 0;

  /** 0..1, how loud fire is at this place: for the crackle in the ambience */
  function near(p) {
    let sum = 0;
    for (const g of glows) { if (!g.on || clock < g.birth) continue; const d = Math.hypot(p.x - g.x, p.z - g.z); sum += Math.max(0, 1 - d / (g.r + 7)) * Math.min(1, g.power) * 0.5; }
    if (ablaze.length && G.boss && G.boss.pos) sum += Math.max(0, 1 - Math.hypot(p.x - G.boss.pos.x, p.z - G.boss.pos.z) / 14) * (0.35 + 0.4 * rage);
    if (onHim.length) sum += 0.4;
    return clamp(sum);
  }


  return {
    async init() {
      try { const m = await import('./particles.js'); P = m.P; SPR = m.SPR; } catch (e) { P = null; }
      try { wind = (await import('../world/wind.js')).wind; } catch (e) { wind = null; }
      try { groundHeight = (await import('../world/terrain.js')).groundHeight; } catch (e) { groundHeight = null; }
    },

    fixed(dt) { burnRule(dt); bladeRule(dt); },

    update(dt) {
      clock += dt;
      flameMat.uniforms.uTime.value = clock;
      if (wind) windU.value.set(wind.x, wind.z, wind.gust || 0, wind.speed || 0);

      if (dt > 0) tend(dt);
      for (let i = jobs.length - 1; i >= 0; i--) {
        const j = jobs[i];
        if (j.alive && dt > 0) { j.t += dt; j.step(dt); if (j.t > j.len) j.alive = false; }
        if (!j.alive) { jobs[i] = jobs[jobs.length - 1]; jobs.pop(); }
      }
      for (let i = spots.length - 1; i >= 0; i--) if (clock > spots[i].to) { spots[i] = spots[spots.length - 1]; spots.pop(); }
      for (let i = holders.length - 1; i >= 0; i--) {
        const e = holders[i];
        if (!e.alive) { holders[i] = holders[holders.length - 1]; holders.pop(); continue; }
        if (dt > 0) runHolder(e, dt);
      }

      let lit = 0;
      const pa = glowPos.array, ta = glowTint.array;
      for (const g of glows) {
        if (!g.on) continue;
        const age = clock - g.birth;
        if (age > g.life) { g.on = false; continue; }
        if (age < 0) continue;
        const env = Math.min(1, age / Math.max(0.001, g.rise)) * Math.min(1, (g.life - age) / Math.max(0.001, g.fall));
        const fl = 0.86 + 0.09 * Math.sin(clock * 11.3 + g.s * 50) + 0.07 * Math.sin(clock * 23.7 + g.s * 90);
        const o = lit * 4;
        pa[o] = g.x; pa[o + 1] = g.y; pa[o + 2] = g.z; pa[o + 3] = g.r;
        ta[o + 1] = 0.88 + 0.36 * g.heat;
        raw[lit++] = g.power * env * env * fl;
      }
      addUp(lit);
      glowGeo.instanceCount = lit;
      glowMesh.visible = lit > 0;
      if (lit) { glowPos.needsUpdate = true; glowTint.needsUpdate = true; }
      flameMesh.visible = clock <= lastFlameEnd;
    },

    reset() { quench(); onHim = []; burnLeft = 0; rage = 0; tick = 0; onBlade = []; bladeLeft = 0; owned = false; clear(); },
    state(now) { if (now === 'title') { quench(); clear(); } },

    burst, patch, line, ring, pillar, breath, attach, at, near, clear, ignite, quench, scorchHim, putOut, lick, tongue,
    glow: (pos, r, power, life, heat) => glow(pos.x, pos.y, pos.z, r, power, life, heat),
    get active() { return jobs.length + holders.length; },
    /** seconds his fire stays on your blade, and what it does to the damage of your swings */
    get blade() { return bladeLeft; },
    get bladeMul() { return bladeLeft > 0 ? RULE.blade : 1; },
    lightBlade, coolBlade,
    /** 0..1, how much the knight himself is burning */
    get burning() { return onHim.length ? clamp(burnLeft / 0.8, 0.15, 1) : 0; },
    get spots() { return spots; },
    meshes: [flameMesh, glowMesh],
  };
}
