// @module key=weather order=12
// Falling snow (moon- and candle-lit, streaking with the wind and the camera), snow smoke that runs over the
// ground, and the haze and mist of heightfog.js. Everything here is stateless on the GPU: 2 draw calls in all.
// The air reacts to the fight: it holds its breath before his heaviest blows, slams blow the snow outwards,
// in phase 2 embers rise through the snow, and when it is over the night goes still.
//
//   G.weather.setMood('title'|'p1'|'p2'|'dead'|'won', seconds)
//   G.weather.slam(pos, power, radius)     shockwave through snow, mist and everything that listens to the wind
//   G.weather.wave(pos, r, g, b, power, speed, life)   a ring of light through the snowfall (linear colour)
//   G.weather.flash(pos, power, color, s)  an explosion lights the air
//   G.weather.setEmbers(0..1), G.weather.setSnow(0..1.5)
import * as THREE from 'three';
import { wind } from './wind.js';
import { heightFog } from './heightfog.js';
import { MOON_DISC } from './layout.js';
import { depthUniforms, SOFT_DEPTH_GLSL } from '../render/depth.js';

const COUNTS = { high: [3200, 6200, 300], medium: [2200, 4200, 200], low: [1100, 2200, 90] };
const LIGHTS = 6;

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// R: soft tiling noise, G: finer tiling noise, B: a loose handful of far flakes
function makeTexture() {
  const N = 128, r = rng(77), data = new Uint8Array(N * N * 4);
  const lattice = (cells) => { const a = new Float32Array(cells * cells); for (let i = 0; i < a.length; i++) a[i] = r(); return a; };
  const octaves = [4, 8, 16, 32, 64].map((c) => [c, lattice(c), lattice(c)]);
  const val = (c, g, u, v) => {
    const x = u * c, y = v * c, xi = Math.floor(x), yi = Math.floor(y);
    let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    const a = g[(yi % c) * c + (xi % c)], b = g[(yi % c) * c + ((xi + 1) % c)];
    const d = g[((yi + 1) % c) * c + (xi % c)], e = g[((yi + 1) % c) * c + ((xi + 1) % c)];
    return (a + (b - a) * fx) * (1 - fy) + (d + (e - d) * fx) * fy;
  };
  const dots = [];
  for (let i = 0; i < 26; i++) dots.push([r(), r(), 0.0075 + r() * 0.0065, 0.3 + r() * 0.7]);
  const wrap = (d) => d - Math.round(d);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = (y * N + x) * 4;
    let a = 0, b = 0, w = 0, amp = 1;
    for (const [c, g1, g2] of octaves) { a += val(c, g1, u, v) * amp; w += amp; amp *= 0.55; }
    amp = 1; let w2 = 0;
    for (let o = 1; o < 5; o++) { b += val(octaves[o][0], octaves[o][2], u, v) * amp; w2 += amp; amp *= 0.6; }
    let f = 0;
    for (const [dx, dy, s, k] of dots) { const q = (wrap(u - dx) ** 2 + wrap(v - dy) ** 2) / (s * s); if (q < 9) f += k * Math.exp(-q); }
    data[i] = a / w * 255; data[i + 1] = b / w2 * 255; data[i + 2] = Math.min(1, f) * 255; data[i + 3] = 255;
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

const SNOW_VERT = /* glsl */`
attribute vec4 aSeed;
attribute vec2 aKind;
uniform vec3 uWindDrift, uCamVel, uCenter, uMoonDir, uAmbient, uMoonTint, uEmberTint;
uniform float uShutter, uFocal, uSnow, uEmber, uRise, uCalm;
uniform vec4 uPL[${LIGHTS * 2}];
varying vec2 vUv;
varying vec4 vCol;
varying float vLong;
varying float vFar;
varying vec2 vOff;
varying float vTile;
uniform vec4 uWake[12];
uniform vec4 uWave[6];
uniform vec4 uHim;
uniform vec4 uPull;
${wind.glsl}
float e_width(float r) { return 0.9 + r * 0.07; }
void main() {
  float kind = aKind.x, w = aSeed.w;
  float isFar = step(1.5, kind);
  float size = aKind.y;
  vec3 B = kind < 0.5 ? vec3(15.0, 11.0, 15.0) : kind < 1.5 ? vec3(46.0, 20.0, 46.0) : vec3(120.0, 40.0, 120.0);

  // some of the flakes turn into embers, some into soot; around the border they are invisible, so nobody sees the change
  float pick = fract(w * 17.31);
  float ember = (1.0 - isFar) * (1.0 - step(uEmber, pick));
  float edge = smoothstep(0.0, 0.05, abs(pick - uEmber)) ;
  float shown = mix(1.0, edge, step(0.001, uEmber) * (1.0 - isFar));

  float fall = 0.7 + 0.65 * fract(w * 7.13);
  float glide = 0.72 + 0.5 * fract(w * 3.71);
  vec3 p = aSeed.xyz * B;
  p.xz += uWindDrift.xz * mix(glide, 0.55, ember);
  p.y += mix(uWindDrift.y * fall, uRise * (0.6 + fall), ember);
  float ph = uWindTime * (0.8 + aSeed.x * 0.9) + aSeed.z * 41.0;
  float fl = mix(0.34, 0.6, ember) * (1.0 - isFar);
  p += vec3(sin(ph), 0.25 * sin(ph * 1.7), cos(ph * 0.83 + aSeed.y * 9.0)) * fl;
  vec3 v = vec3(uWind.x * mix(glide, 0.55, ember) + cos(ph) * fl, mix(-(0.95 + uWind.w * 0.06) * fall, 1.4, ember), uWind.y * mix(glide, 0.55, ember) - sin(ph * 0.83) * fl);

  vec3 c = uCenter;
  c.y = max(c.y, B.y * 0.5 - 0.3);
  p = c + mod(p - c + 0.5 * B, B) - 0.5 * B;
  vec3 push = windPush(p);
  p += push * 1.5;
  v += push * 7.0;
  // he draws breath before the fire: the snow streams towards his mouth
  if (uPull.w > 0.005) {
    vec3 e = uPull.xyz - p;
    float f = uPull.w * (1.0 - smoothstep(2.0, 11.0, length(e))) * (1.0 - isFar);
    p += e * f;
    v += e * f * 3.0;
  }
  // behind his crozier the snow is torn along
  for (int i = 0; i < 6; i++) {
    vec4 k = uWake[i * 2], g = uWake[i * 2 + 1];
    if (g.w < 0.01) continue;
    vec3 e = p - k.xyz;
    float f = g.w * exp(-dot(e, e) / (k.w * k.w)) * (1.0 - isFar);
    p += g.xyz * f;
    v += g.xyz * f * 5.0;
  }

  vec3 q = (viewMatrix * vec4(p, 1.0)).xyz;
  float z = max(-q.z, 0.001);
  float px = uFocal / z;                     // pixels per metre here

  // light: the night, the moon behind it, and every candle, lamp and fire nearby
  vec3 rd = normalize(p - cameraPosition);
  float m = max(dot(rd, uMoonDir), 0.0);
  vec3 light = uAmbient + uMoonTint * (0.35 + 1.5 * m * m * m * m);
  for (int i = 0; i < ${LIGHTS}; i++) {
    vec4 l = uPL[i * 2], k = uPL[i * 2 + 1];
    vec3 d = l.xyz - p;
    float d2 = dot(d, d), r = d2 / (l.w * l.w);
    float a = max(0.0, 1.0 - r * r);
    light += k.rgb * (a * a / (0.6 + d2));
  }
  // a ring of light that runs outwards through the falling snow
  for (int i = 0; i < 3; i++) {
    vec4 o = uWave[i * 2], k = uWave[i * 2 + 1];
    if (k.a < 0.01) continue;
    float e = (length(p - o.xyz) - o.w) / (e_width(o.w));
    light += k.rgb * (k.a * exp(-e * e));
  }
  float flick = 0.65 + 0.35 * sin(uWindTime * (9.0 + 8.0 * aSeed.x) + w * 60.0);
  vec3 col = mix(light, uEmberTint * flick, ember);

  float alpha = shown * step(fract(w * 5.77), uSnow);
  // the air right in front of the lens stays free; far away a flake is never thinner than a pixel
  float blur = smoothstep(4.0, 1.6, z);
  size *= mix(1.0, 0.7, ember) * (1.0 + blur * 0.25);
  alpha *= (1.0 - blur * 0.5) * smoothstep(1.3, 2.8, z);
  float least = 1.15 / px;
  if (size < least) { float s = size / least; alpha *= max(s * s, 0.12) ; size = least; }
  vec3 rel = abs(p - c) / (0.5 * B);
  alpha *= 1.0 - smoothstep(0.72, 1.0, max(rel.x, rel.z));
  alpha *= smoothstep(-0.02, 0.12, p.y);
  // when he burns, no flake reaches him
  float near = length(vec3(p.x - uHim.x, max(0.0, p.y - 3.6), p.z - uHim.z));
  alpha *= 1.0 - (1.0 - ember) * uHim.w * (1.0 - smoothstep(1.7, 3.4, near));
  if (isFar > 0.5) alpha *= smoothstep(20.0, 38.0, z) * 0.55;

  // stretched along its path over the ground glass
  vec3 rv = mat3(viewMatrix) * (v - uCamVel);
  vec2 sv = (rv.xy - q.xy * (rv.z / min(q.z, -0.001))) * uShutter * (1.0 - isFar);
  float sl = length(sv);
  float maxL = size * 9.0;
  if (sl > maxL) { sv *= maxL / sl; sl = maxL; }
  vec2 ax = sl > 1e-5 ? sv / sl : vec2(1.0, 0.0);
  vec2 ay = vec2(-ax.y, ax.x);
  float len = size + sl * 0.5;
  alpha *= mix(1.0, size / len, 0.55);
  if (isFar > 0.5) { float a = w * 6.283; ax = vec2(cos(a), sin(a)); ay = vec2(-ax.y, ax.x); len = size; }
  q.xy += ax * (position.x * len) + ay * (position.y * size);

  vUv = position.xy;
  vLong = len / size;
  vFar = isFar;
  vOff = aSeed.zw * 3.0;
  vTile = size / 3.0;
  vCol = vec4(col, alpha);
  gl_Position = alpha < 0.004 ? vec4(0.0, 0.0, 2.0, 1.0) : projectionMatrix * vec4(q, 1.0);
}`;

const SNOW_FRAG = /* glsl */`
uniform sampler2D uTex;
varying vec2 vUv;
varying vec4 vCol;
varying float vLong;
varying float vFar;
varying vec2 vOff;
varying float vTile;
void main() {
  float a;
  if (vFar > 0.5) {
    float r = length(vUv);
    if (r > 1.0) discard;
    a = texture2D(uTex, vUv * vTile + vOff).b * (1.0 - smoothstep(0.55, 1.0, r));
  }
  else {
    vec2 q = vec2(max(abs(vUv.x) * vLong - (vLong - 1.0), 0.0), vUv.y);
    a = 1.0 - smoothstep(0.1, 1.0, length(q));
    a *= 1.0 - min(1.0, (vLong - 1.0) * 0.5) * 0.75 * vUv.x * vUv.x;
  }
  a *= vCol.a;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vCol.rgb, a);
}`;

const DRIFT_VERT = /* glsl */`
attribute vec2 aLayer;
uniform vec3 uFoot;
varying vec3 vP;
varying vec2 vLayer;
varying float vZ;
void main() {
  vec3 p = vec3(position.x + uFoot.x, aLayer.x, position.z + uFoot.z);
  vP = p; vLayer = aLayer;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  vZ = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const DRIFT_FRAG = /* glsl */`
uniform sampler2D uTex;
uniform vec4 uWind;
uniform vec4 uPush[4];
uniform vec3 uFoot, uSmoke, uMoonDir;
uniform float uTravel, uAmount, uTime;
uniform vec4 uPL[${LIGHTS * 2}];
varying vec3 vP;
varying vec2 vLayer;
varying float vZ;
${SOFT_DEPTH_GLSL}
void main() {
  vec2 dir = uWind.xy / max(length(uWind.xy), 0.001);
  vec2 q = vec2(dot(vP.xz, dir), dot(vP.xz, vec2(-dir.y, dir.x)));
  float s = vLayer.y;
  q.x -= uTravel * (1.25 + s * 0.5);
  float big = texture2D(uTex, vec2(q.x * 0.013, q.y * 0.028) + s * 0.37).r;
  float env = smoothstep(0.40, 0.66, big) * uAmount;
  float front = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 u = uPush[i];
    if (u.w < 0.01) continue;
    float k = (length(vP.xz - u.xy) - u.z) / (1.1 + u.z * 0.12);
    front += u.w * exp(-k * k);
  }
  if (env + front < 0.02) discard;
  float bend = (big - 0.5) * 3.0;
  float n = texture2D(uTex, vec2(q.x * 0.034, (q.y + bend) * 0.17) + s * 0.61).g;
  float f = texture2D(uTex, vec2(q.x * 0.11, (q.y + bend) * 0.43) + s * 0.23).g;
  float ribbon = smoothstep(0.50, 0.80, n * 0.72 + f * 0.28);
  float a = ribbon * env * (0.75 - s * 0.35);

  // slams roll a wall of snow smoke outwards
  float wall = front * (0.35 + 0.9 * f);
  a += min(wall * 0.30, 0.45) * (1.0 - s * 0.35);

  vec3 toEye = cameraPosition - vP;
  float d = length(toEye);
  float r = length(vP.xz - uFoot.xz);
  a *= (1.0 - smoothstep(24.0, 34.0, r)) * smoothstep(0.6, 2.4, d);
  // seen flat from the side the layers would add up to a milky line
  a *= smoothstep(0.0, 0.14, abs(toEye.y) / d);
  if (a < 0.004) discard;
  // no hard edge where the smoke meets a leg, a crate or a snowman
  a *= softFade(vZ, 0.28);
  if (a < 0.004) discard;
  vec3 c = uSmoke;
  for (int i = 0; i < ${LIGHTS}; i++) {
    vec4 l = uPL[i * 2], k = uPL[i * 2 + 1];
    vec3 e = l.xyz - vP;
    float d2 = dot(e, e), x = d2 / (l.w * l.w), g = max(0.0, 1.0 - x * x);
    c += k.rgb * (0.45 * g * g / (1.0 + d2));
  }
  gl_FragColor = vec4(c, min(a, 0.42));
}`;

export default function create(G) {
  const scene = G.scene;
  if (!scene.fog || !scene.fog.isFogExp2) scene.fog = new THREE.FogExp2(0x1c2c4e, 0.006);

  const tex = makeTexture();
  const group = new THREE.Group();
  group.name = 'weather';
  scene.add(group);

  const waveData = new Float32Array(24), waves = [0, 1, 2].map(() => ({ age: 9, life: 1, speed: 10, power: 0 }));
  let waveNext = 0;
  const wakeData = new Float32Array(48), wakes = [];
  for (let i = 0; i < 6; i++) wakes.push({ age: 9, power: 0 });
  let wakeNext = 0;
  const tipLast = new THREE.Vector3(), tipVel = new THREE.Vector3(), lastWake = new THREE.Vector3();
  let tipKnown = false;

  const lights = new Float32Array(LIGHTS * 8);
  for (let i = 0; i < LIGHTS; i++) lights[i * 8 + 3] = 1;

  // ---- falling snow ----
  const [nNear, nMid, nFar] = COUNTS.high;
  const total = nNear + nMid + nFar;
  const r = rng(24);
  // shuffled so that a lower count still holds all three kinds
  const kinds = [];
  for (let i = 0; i < total; i++) kinds.push(i < nNear ? 0 : i < nNear + nMid ? 1 : 2);
  for (let i = total - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = kinds[i]; kinds[i] = kinds[j]; kinds[j] = t; }
  const seeds = new Float32Array(total * 4), kind = new Float32Array(total * 2);
  for (let i = 0; i < total; i++) {
    seeds[i * 4] = r(); seeds[i * 4 + 1] = r(); seeds[i * 4 + 2] = r(); seeds[i * 4 + 3] = r();
    const k = kinds[i], big = r() ** 3;
    kind[i * 2] = k;
    kind[i * 2 + 1] = k === 0 ? 0.0055 + big * 0.0075 : k === 1 ? 0.012 + big * 0.016 : 1.5 + r() * 1.2;
  }
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  geo.setAttribute('aKind', new THREE.InstancedBufferAttribute(kind, 2));
  geo.instanceCount = total;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);

  const u = {
    uTex: { value: tex },
    uWind: wind.uniforms.uWind, uWindTime: wind.uniforms.uWindTime, uWindDrift: wind.uniforms.uWindDrift, uPush: wind.uniforms.uPush,
    uCamVel: { value: new THREE.Vector3() }, uCenter: { value: new THREE.Vector3() },
    uMoonDir: { value: new THREE.Vector3(MOON_DISC[0], MOON_DISC[1], MOON_DISC[2]) },
    uAmbient: { value: new THREE.Color(0.17, 0.215, 0.32) },
    uMoonTint: { value: new THREE.Color(0.16, 0.20, 0.29) },
    uEmberTint: { value: new THREE.Color(5.2, 1.55, 0.28) },
    uShutter: { value: 0.012 }, uFocal: { value: 1100 }, uSnow: { value: 0.8 }, uEmber: { value: 0 }, uRise: { value: 0 }, uCalm: { value: 0 },
    uPL: { value: lights }, uWake: { value: wakeData }, uWave: { value: waveData }, uHim: { value: new THREE.Vector4(0, 0, -8, 0) }, uPull: { value: new THREE.Vector4(0, 3.6, -8, 0) },
  };
  const snow = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: u, vertexShader: SNOW_VERT, fragmentShader: SNOW_FRAG, transparent: true, depthWrite: false, fog: false, toneMapped: false,
  }));
  snow.frustumCulled = false; snow.renderOrder = 60; snow.name = 'falling snow';
  snow.castShadow = snow.receiveShadow = false;
  group.add(snow);

  // ---- snow smoke over the ground ----
  const disc = new THREE.CircleGeometry(34, 40); disc.rotateX(-Math.PI / 2);
  const dg = new THREE.InstancedBufferGeometry();
  dg.setAttribute('position', disc.attributes.position); dg.setIndex(disc.index);
  dg.setAttribute('aLayer', new THREE.InstancedBufferAttribute(new Float32Array([0.21, 0, 0.33, 0.5, 0.52, 1]), 2));
  dg.instanceCount = 2;
  dg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
  const du = {
    uTex: u.uTex, uWind: u.uWind, uPush: u.uPush, uPL: u.uPL, uMoonDir: u.uMoonDir,
    uFoot: { value: new THREE.Vector3() }, uSmoke: { value: new THREE.Color(0.36, 0.43, 0.60) },
    uTravel: { value: 0 }, uAmount: { value: 0.3 }, uTime: u.uWindTime,
    ...depthUniforms,
  };
  const smoke = new THREE.Mesh(dg, new THREE.ShaderMaterial({
    uniforms: du, vertexShader: DRIFT_VERT, fragmentShader: DRIFT_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false,
  }));
  smoke.frustumCulled = false; smoke.renderOrder = 40; smoke.name = 'snow smoke';
  group.add(smoke);

  // ---- state ----
  const camLast = new THREE.Vector3(), camVel = new THREE.Vector3(), fwd = new THREE.Vector3(), tmp = new THREE.Vector3(), lp = new THREE.Vector3();
  let first = true, scan = 0;
  const found = [];
  const want = { snow: 0.8, ember: 0, warm: 1 };
  const cur = { snow: 0.8, ember: 0, warm: 1 };
  let own = 0, fire = 0, dawn = 0, quality = G.quality || 'high';
  const night = { amb: [0.17, 0.215, 0.32], tint: [0.16, 0.20, 0.29] }, day = { amb: [0.42, 0.30, 0.24], tint: [1.10, 0.62, 0.34] };
  const chest = { x: 0, y: 2.8, z: -8 };
  const pull = { on: false, age: 0, dur: 1 };

  const MOOD = {
    title: { storm: 0.12, snow: 0.72, ember: 0, smoke: 0.55 },
    p1:    { storm: 0.28, snow: 0.80, ember: 0, smoke: 0.80 },
    p2:    { storm: 0.80, snow: 0.95, ember: 0.17, smoke: 0.72 },
    dead:  { storm: 0.02, snow: 0.60, ember: 0, smoke: 0.2 },
    won:   { storm: 0.00, snow: 0.45, ember: 0, smoke: 0.1 },
  };
  let mood = '', smokeWant = 0.8, smokeNow = 0.8;

  function setMood(name, seconds = 3) {
    const m = MOOD[name];
    if (!m) return;
    mood = name;
    wind.setStorm(m.storm, seconds);
    want.snow = m.snow; want.ember = m.ember; smokeWant = m.smoke;
    heightFog.setMood(name, seconds);
    if (seconds <= 0) { cur.snow = want.snow; cur.ember = want.ember; smokeNow = smokeWant; }
  }

  // q.snow (0..1) comes from the quality tiers; eco 1 / 2 = the machine is struggling in the middle of a fight
  function setQuality(level, q = null, eco = 0) {
    quality = COUNTS[level] ? level : level === 'ultra' ? 'high' : 'medium';
    const c = COUNTS[quality], n = c[0] + c[1] + c[2];
    geo.instanceCount = Math.max(600, Math.min(total, Math.round(q && q.snow > 0 ? Math.min(n, total * q.snow) : n * (1 - 0.3 * eco))));
    dg.instanceCount = Math.max(1, (quality === 'low' ? 1 : 2) - eco);
  }

  const xyz = (p, fallback) => (p && typeof p.x === 'number' ? p : fallback);
  function slam(pos, power = 1, radius = 12) {
    const p = xyz(pos, G.boss?.pos || chest);
    wind.push(p.x, p.z, power, radius);
    if (power > 0.4) heightFog.clear(p.x, p.z, radius * 0.8, Math.min(1, power * 0.8));
  }

  // Follows the head of his crozier; every metre and a half of a fast swing leaves a wake in the falling snow.
  function readWakes(dt) {
    const tip = G.boss && G.boss.crozier && G.boss.crozier.tip;
    if (tip && dt > 0.0005) {
      if (tipKnown) {
        tipVel.copy(tip).sub(tipLast).multiplyScalar(1 / dt);
        const sp = tipVel.length();
        if (sp > 9 && sp < 90 && tip.distanceToSquared(lastWake) > 2.2) {
          const o = wakeNext * 8, w = wakes[wakeNext];
          wakeNext = (wakeNext + 1) % 6;
          const reach = Math.min(2.4, sp * 0.075) / sp;
          wakeData[o] = tip.x; wakeData[o + 1] = tip.y; wakeData[o + 2] = tip.z; wakeData[o + 3] = 1.9;
          wakeData[o + 4] = tipVel.x * reach; wakeData[o + 5] = tipVel.y * reach * 0.6 + 0.25; wakeData[o + 6] = tipVel.z * reach;
          w.age = 0; w.power = 1;
          lastWake.copy(tip);
        }
      }
      tipLast.copy(tip); tipKnown = true;
    } else if (!tip) tipKnown = false;
    for (let i = 0; i < 6; i++) {
      const w = wakes[i];
      w.age += dt;
      wakeData[i * 8 + 7] = w.age < 3 ? w.power * Math.min(1, w.age * 9) * Math.exp(-w.age * 1.7) : 0;
    }
  }

  // A ring of coloured light through the snowfall. color: linear r, g, b
  function wave(pos, r, g, b, power = 1, speed = 15, life = 1.5) {
    const p = xyz(pos, chest), o = waveNext * 8, w = waves[waveNext];
    waveNext = (waveNext + 1) % 3;
    waveData[o] = p.x; waveData[o + 1] = (p.y || 0) + 1.1; waveData[o + 2] = p.z; waveData[o + 3] = 0;
    waveData[o + 4] = r; waveData[o + 5] = g; waveData[o + 6] = b;
    w.age = 0; w.life = life; w.speed = speed; w.power = power;
  }
  function readWaves(dt) {
    for (let i = 0; i < 3; i++) {
      const w = waves[i]; w.age += dt;
      const k = w.age / w.life;
      waveData[i * 8 + 3] = w.speed * w.age * (1 - 0.3 * Math.min(1, k));
      waveData[i * 8 + 7] = k < 1 ? w.power * (1 - k) * (1 - k) : 0;
    }
  }

  // The more he has bled, the wilder the night.
  function weatherOfTheFight() {
    if (G.state !== 'fight' || (mood !== 'p1' && mood !== 'p2')) return;
    const b = G.boss; if (!b || !b.maxHp) return;
    const f = Math.max(0, Math.min(1, b.hp / b.maxHp));
    wind.setStorm(mood === 'p2' ? 0.66 + 0.34 * (1 - Math.min(1, f * 2)) : 0.16 + 0.34 * Math.min(1, (1 - f) * 2), 6);
  }

  // The strongest point lights near the camera light the snowflakes too.
  function readLights() {
    if (--scan <= 0) {
      scan = 150; found.length = 0;
      scene.traverse((o) => { if (o.isPointLight) found.push(o); });
    }
    const cam = G.camera.position;
    let n = 0;
    for (let i = 0; i < found.length && n < LIGHTS; i++) {
      const l = found[i];
      if (l.intensity <= 0.001 || !l.visible) continue;
      lp.setFromMatrixPosition(l.matrixWorld);
      const range = l.distance > 0 ? l.distance * 1.15 : 14;
      const reach = range + 26;
      if (lp.distanceToSquared(cam) > reach * reach) continue;
      const o = n * 8, k = l.intensity * 0.22;
      lights[o] = lp.x; lights[o + 1] = lp.y; lights[o + 2] = lp.z; lights[o + 3] = range;
      lights[o + 4] = l.color.r * k; lights[o + 5] = l.color.g * k; lights[o + 6] = l.color.b * k;
      n++;
    }
    for (; n < LIGHTS; n++) lights[n * 8 + 4] = lights[n * 8 + 5] = lights[n * 8 + 6] = 0;
  }

  const bus = G.bus;
  // His heavy blows: the wind dies away first, so a careful player can hear and see them coming.
  bus.on('boss:move', (e) => { if (e && e.windup >= 1.05) wind.hush(Math.min(1.8, e.windup)); });
  bus.on('impact', (e) => {
    if (!e) return;
    const power = Math.min(2.2, (e.power ?? 0.6) * 1.15);
    if (power > 0.25) slam(e.pos, power, 5 + (e.r || 3) * 2.2);
  });
  bus.on('boss:step', (e) => { if (e && e.pos) wind.push(e.pos.x, e.pos.z, 0.22 * (e.weight || 1), 3.2); });
  bus.on('boss:phase', (e) => { if (e && e.n === 2) setMood('p2', 5); });
  bus.on('p2:dark', () => { wind.hush(2.5); });
  bus.on('p2:roar', () => { slam(G.boss?.pos, 2.4, 26); setMood('p2', 1.2); });
  bus.on('boss:stagger', () => slam(G.boss?.pos, 0.7, 8));
  bus.on('boss:death', () => wind.hush(1.5));
  // Good play is written into the snowfall in gold, his displeasure in red.
  bus.on('player:perfect', () => { const p = G.player?.pos; if (!p) return; wind.push(p.x, p.z, 0.5, 5); wave(p, 3.2, 1.9, 0.75, 1, 17, 1.3); });
  bus.on('player:deflect', (e) => { const p = xyz(e && e.pos, G.player?.pos); if (!p) return; wind.push(p.x, p.z, 0.4, 4); wave({ x: p.x, y: 0.4, z: p.z }, 3.0, 1.9, 0.85, 0.7, 14, 0.9); });
  bus.on('list:entry', (e) => {
    if (!e || !e.isNew) return;
    if (e.good) wave(G.player?.pos, 2.8, 1.7, 0.7, 0.9, 11, 2.2);
    else wave(G.boss?.pos, 1.5, 0.10, 0.06, 0.8, 12, 2.0);
  });
  // He listened: a bad habit is struck off the list, and the whole night breathes out.
  bus.on('list:strike', () => { wind.hush(1.6); wave(G.player?.pos, 3.4, 2.2, 1.0, 1.2, 9, 3.2); });
  // Run from him and the wind turns: it blows you back to him.
  const against = (e) => {
    if (!e || e.key !== 'runAway' || !G.player?.pos || !G.boss?.pos) return;
    const p = G.player.pos, b = G.boss.pos;
    wind.face(b.x - p.x, b.z - p.z, 7, 0.95);
  };
  bus.on('list:entry', against); bus.on('list:counter', against);
  bus.on('boss:inhale', (e) => { pull.on = true; pull.age = 0; pull.dur = Math.max(0.2, (e && e.dur) || 1); });
  bus.on('boss:breath', () => { pull.on = false; const b = G.boss?.pos; if (b) wind.push(b.x, b.z, 0.9, 12); });
  for (const n of ['boss:end', 'boss:stagger', 'boss:death']) bus.on(n, () => { pull.on = false; });
  bus.on('boss:roar', (e) => slam(e && e.pos, 1.3 * ((e && e.power) ?? 1), 20));
  bus.on('boss:teleport', (e) => { if (e && e.pos) wind.push(e.pos.x, e.pos.z, 0.9, 7); });
  bus.on('sleigh:pass', (e) => { if (!e || !e.pos) return; wind.face(Math.sin(e.yaw || 0), Math.cos(e.yaw || 0), 2.2, 1); wind.push(e.pos.x, e.pos.z, 1.2, 14); });
  bus.on('gift:blast', (e) => { if (e && e.pos) heightFog.flash(e.pos.x, (e.pos.y || 0) + 0.6, e.pos.z, 0.35, null, 0.45); });
  // You can see a bell ring: its sound runs through the falling snow.
  const toll = (e, r, g, b, power, speed, life) => { if (e && e.pos) { wave(e.pos, r, g, b, power, speed, life); wind.push(e.pos.x, e.pos.z, 0.45 * power, 24); } };
  bus.on('bell:rung', (e) => toll(e, 0.9, 1.15, 1.7, 0.45 + 0.6 * Math.min(1, (e && e.power) || 0.5), 24, 2.2));
  bus.on('bell:struck', (e) => { wind.hush(1.8); toll(e, 1.0, 1.25, 1.8, 1.1, 26, 3); });
  bus.on('bell:toll', (e) => toll(e, 0.9, 1.1, 1.6, 0.5, 28, 3));
  bus.on('bell:morning', (e) => toll(e, 2.6, 1.7, 0.8, 0.9, 26, 4));
  bus.on('sack:burst', (e) => toll(e, 2.6, 1.9, 1.0, 1, 9, 3.6));
  // While he reads the list aloud nothing moves, not even the snow.
  bus.on('reading:start', () => { wind.stand(true); heightFog.setMood('dead', 2.5); });
  bus.on('reading:end', () => { wind.stand(false); heightFog.setMood(mood || 'p2', 3); const b = G.boss?.pos; if (b) wind.push(b.x, b.z, 1.2, 18); });
  bus.on('dawn', (e) => { dawn = Math.max(0, Math.min(1, (e && e.k) || 0)); });
  bus.on('boss:hurt', weatherOfTheFight);
  bus.on('player:roll', () => { const p = G.player?.pos; if (p) wind.push(p.x, p.z, 0.2, 2.4); });
  bus.on('player:death', () => { const p = G.player?.pos; if (p) wind.push(p.x, p.z, 0.6, 6); });
  bus.on('quality', (e) => setQuality((e && e.level) || quality, e && e.q));
  bus.on('quality:eco', (e) => { if (e) setQuality(quality, e.q, e.eco || 0); });

  setMood('title', 0);
  setQuality(quality);

  return {
    object: group, uniforms: u, fog: heightFog, wind, setMood, slam, wave, setQuality,
    flash(pos, power = 1, color = null, seconds = 0.5) { const p = xyz(pos, chest); heightFog.flash(p.x, p.y ?? 1, p.z, power, color, seconds); },
    setEmbers(v) { want.ember = Math.min(0.6, Math.max(0, v)); },
    setSnow(v) { want.snow = Math.max(0, v); },
    hush(seconds) { wind.hush(seconds); },
    setFire(v) { fire = v; },
    get mood() { return mood; },

    // runs after the camera has moved
    late(dt) {
      if (!G.simulating && !G.paused) dt = G.rdt;
      const cam = G.camera, real = Math.max(0.001, G.rdt || 0.016);
      const ease = 1 - Math.exp(-real * 0.9);
      cur.snow += (want.snow - cur.snow) * ease;
      cur.ember += (want.ember - cur.ember) * ease * 0.6;
      smokeNow += (smokeWant - smokeNow) * ease;
      if (Math.abs(want.ember) < 1e-4 && cur.ember < 0.004) cur.ember = 0;

      cam.getWorldDirection(fwd);
      tmp.setFromMatrixPosition(cam.matrixWorld);
      if (first || tmp.distanceToSquared(camLast) > 9) { camVel.set(0, 0, 0); first = false; }
      else {
        lp.copy(tmp).sub(camLast).multiplyScalar(1 / real);
        camVel.lerp(lp, 0.35);
      }
      camLast.copy(tmp);
      u.uCamVel.value.copy(camVel).multiplyScalar(0.55);
      u.uCenter.value.copy(tmp).addScaledVector(fwd, 6.2);
      const slow = G.paused ? 0 : G.simulating ? Math.min(1, (G.timeScale ?? 1) * 1.15) : 1;
      u.uShutter.value = 0.013 * slow;
      const h = G.renderer ? G.renderer.domElement.height : 1080;
      u.uFocal.value = h * 0.5 * cam.projectionMatrix.elements[5];
      u.uAmbient.value.setRGB(night.amb[0] + (day.amb[0] - night.amb[0]) * dawn, night.amb[1] + (day.amb[1] - night.amb[1]) * dawn, night.amb[2] + (day.amb[2] - night.amb[2]) * dawn);
      u.uMoonTint.value.setRGB(night.tint[0] + (day.tint[0] - night.tint[0]) * dawn, night.tint[1] + (day.tint[1] - night.tint[1]) * dawn, night.tint[2] + (day.tint[2] - night.tint[2]) * dawn);
      // the glow in the haze changes over from the moon to the rising sun
      const sun = G.sky && G.sky.sunDir;
      if (dawn < 0.35) u.uMoonDir.value.set(MOON_DISC[0], MOON_DISC[1], MOON_DISC[2]);
      else if (sun) u.uMoonDir.value.set(sun.x, Math.max(0.05, sun.y), sun.z).normalize();
      else u.uMoonDir.value.set(0.93, 0.08, -0.36).normalize();
      heightFog.setGlow(u.uMoonDir.value, dawn);
      u.uSnow.value = cur.snow; u.uEmber.value = cur.ember;
      u.uRise.value += (0.9 + wind.speed * 0.05) * dt;

      du.uFoot.value.set(tmp.x + fwd.x * 12, 0, tmp.z + fwd.z * 12);
      du.uTravel.value = wind.travel;
      du.uAmount.value = smokeNow * Math.min(1, 0.10 + wind.level * 0.75 + wind.gust * 0.35);

      const b = G.boss;
      if (b && b.pos) {
        const l = b.lockPoint;
        chest.x = l ? l.x : b.pos.x; chest.y = l ? l.y : 2.8; chest.z = l ? l.z : b.pos.z;
      }
      heightFog.update(dt, wind.time, wind.drift.x, wind.drift.z, chest, b && b.phase === 2 ? 1 + fire : 0, G.lights?.warm?.level ?? 1);
      // far things dissolve into exactly the colour the sky has at the horizon
      const hz = G.sky && G.sky.horizonColor;
      own += ((mood === 'p2' ? 0.8 : mood === 'dead' || mood === 'won' ? 0.55 : 0) - own) * ease;
      if (hz && hz.isColor) scene.fog.color.copy(hz).lerp(heightFog.color, Math.max(own, Math.min(1, dawn * 2))); else scene.fog.color.copy(heightFog.color);
      readLights();
      readWakes(dt);
      readWaves(dt);
      const pl = u.uPull.value, mouth = b && b.headPoint;
      if (mouth) { pl.x = mouth.x; pl.y = mouth.y; pl.z = mouth.z; }
      pull.age += dt;
      if (pull.on) { const k = Math.min(1, pull.age / pull.dur); pl.w = 0.82 * k * k; if (pull.age > pull.dur + 0.6) pull.on = false; }
      else pl.w *= Math.exp(-dt * 11);
      const h2 = u.uHim.value; h2.x = chest.x; h2.z = chest.z;
      h2.w += ((b && b.phase === 2 && !b.hidden ? 1 : 0) - h2.w) * ease * 2.0;
    },

    reset() {
      wind.reset(); heightFog.clear(0, 0, 1, 0);
      first = true; fire = 0; dawn = 0; scan = 0; tipKnown = false;
      for (const w of waves) w.age = 9;
      u.uHim.value.w = 0; u.uPull.value.w = 0; pull.on = false;
      for (const w of wakes) w.age = 9;
      setMood(G.state === 'title' ? 'title' : 'p1', G.attempt > 1 ? 0 : 2);
    },
    state(now) {
      if (now === 'title') setMood('title', 1.5);
      else if (now === 'intro') setMood('p1', 6);
      else if (now === 'fight') setMood(G.boss?.phase === 2 ? 'p2' : 'p1', 2);
      else if (now === 'dead') { wind.hush(3); setMood('dead', 2.5); }
      else if (now === 'won') setMood('won', 7);
    },
  };
}
