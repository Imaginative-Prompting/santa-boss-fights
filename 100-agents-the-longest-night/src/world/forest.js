// The wood around the arena. Plain library, used by mountains.js:  const f = await buildForest(G, hill, { quality })
//  - ~2900 snow-laden firs and dead claw trees. Every one is a flat card, but each texel knows how it answers light from
//    five sides (measured from our own fully grown trees, see notes/mountains/bake_trees.mjs), so the moon lights them live:
//    dark with a silver rim in the north, bright in the south, ember-lit when the candle tree burns.
//  - They lean in the same wind as everything else. A slam runs through them as a wave and shakes the snow off their boughs,
//    a little more with every blow: after a long fight the wood stands darker than it did at the start.
//  - Something lives between the trunks. It looks at you as long as you don't look at it, and it comes for the naughty.
import * as THREE from 'three';
import './heightfog.js';
import { wind } from './wind.js';
import { rng, noiseTexture } from './lib.js';
import { KEEP_CLEAR, inClear } from './layout.js';
import { offload } from '../core/offload.js';

const CELL_W = 7.3, CELL_H = 14.6, SINK = 0.35;              // metres shown by one atlas cell, and what lies under the snow
const SHOCKS = 3, WAVE = 46;                                 // metres per second

async function loadAtlas(url) {
  const layers = await offload(new URL('./forest-atlas.js', import.meta.url), 'unpack', String(url));
  return layers.map((data) => {
    const t = new THREE.DataTexture(data, 1024, 1024, THREE.RGBAFormat);
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2; t.needsUpdate = true;
    return t;
  });
}

const VERT = /* glsl */`
attribute vec4 aTree;      // x, y, z, scale
attribute vec4 aKind;      // cell u, cell v, mirror, seed
uniform float uTime;
uniform vec4 uShock[${SHOCKS}];   // x, z, age, power
uniform vec3 uToMoon;
varying vec2 vUv; varying vec4 vL; varying vec3 vTint;
${wind.glsl}
#include <fog_pars_vertex>
void main() {
  vec3 base = aTree.xyz;
  vec2 toCam = normalize(cameraPosition.xz - base.xz);
  vec3 right = vec3(toCam.y, 0.0, -toCam.x);
  float h = position.y, top = h * h;
  float hm = h * ${CELL_H.toFixed(2)} * aTree.w;
  vec3 p = base + right * (position.x * ${CELL_W.toFixed(2)} * aTree.w) + vec3(0.0, hm - ${SINK.toFixed(2)} * aTree.w, 0.0);
  float ph = aKind.w * 6.283;
  p.xz += uWind.xy * top * (0.030 + 0.022 * sin(uTime * (0.9 + 0.5 * aKind.w) + ph)) ;
  for (int i = 0; i < ${SHOCKS}; i++) {
    vec4 s = uShock[i];
    vec2 d = base.xz - s.xy; float l = length(d) + 0.01, tau = s.z - l / ${WAVE.toFixed(1)};
    if (tau > 0.0 && s.w > 0.0) p.xz += d / l * top * s.w * exp(-tau * 1.5) * sin(tau * (9.0 + 4.0 * aKind.w)) * 1.15;
  }
  float mir = aKind.z;
  vUv = vec2((aKind.x + 0.5 + position.x * mir * 0.992) * 0.25, (aKind.y + 1.0 - (0.004 + h * 0.992)) * 0.5);
  vL = vec4(dot(uToMoon, right) * mir, uToMoon.y, dot(uToMoon.xz, toCam), 0.0);
  float far = length(base.xz);
  vL.w = 900.0 / (300.0 + far * far) * (0.65 + 0.35 * h);           // how much of the arena's warm light arrives
  vTint = vec3(0.86 + 0.28 * fract(aKind.w * 7.13)) * mix(0.55, 1.0, smoothstep(0.0, 0.34, h));   // darker down between the trunks
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */`
uniform sampler2D tA, tB;
uniform vec3 uMoon, uSkyC, uWarm, uSnow, uFir;
uniform float uShed;
varying vec2 vUv; varying vec4 vL; varying vec3 vTint;
#include <fog_pars_fragment>
void main() {
  vec4 a = texture2D(tA, vUv);
  float lod = max(0.0, log2(max(length(dFdx(vUv)), length(dFdy(vUv))) * 1024.0));
  float cover = a.a * (1.0 + lod * 0.28);                             // keep thin twigs in the distance
  float alpha = clamp((cover - 0.42) / max(fwidth(cover), 0.06) + 0.5, 0.0, 1.0);
  if (alpha < 0.12) discard;
  vec4 b = texture2D(tB, vUv);
  a.rgb *= a.rgb; b.rg *= b.rg;
  float moon = a.r * max(vL.x, 0.0) + a.g * max(-vL.x, 0.0) + a.b * vL.y + b.r * max(vL.z, 0.0) + b.g * max(-vL.z, 0.0);
  float sky = b.a * b.a;
  float left = b.b * (1.0 - uShed * (1.0 - smoothstep(0.25, 0.85, a.b)));                 // sheltered snow goes first
  vec3 alb = mix(uFir, uSnow, left) * vTint;
  vec3 col = alb * (uMoon * moon + uSkyC * sky + uWarm * b.r * vL.w);
  col += uMoon * b.g * b.b * pow(max(-vL.z, 0.0), 2.0) * 0.05;       // snow lets some light through from behind
  gl_FragColor = vec4(col, alpha);
  #include <fog_fragment>
}`;

const EYE_VERT = /* glsl */`
attribute vec4 aEye;       // x, y, z, seed
attribute float aRank;     // 0..1: when this one dares to come
uniform float uTime, uCrowd, uHeat, uPulse;
uniform vec3 uLook;
varying vec2 vQ; varying float vK;
void main() {
  vec3 c = aEye.xyz; float s = aEye.w;
  vec3 to = normalize(cameraPosition - c); vec3 right = normalize(vec3(to.z, 0.0, -to.x));
  float walk = sin(uTime * (0.10 + 0.07 * s) + s * 40.0);
  c += right * walk * 1.2; c.y += 0.10 * sin(uTime * 0.7 + s * 20.0);
  float blink = smoothstep(0.02, 0.05, abs(fract(uTime * (0.11 + 0.10 * s) + s * 9.0) - 0.5));
  float shy = 1.0 - smoothstep(0.9870, 0.9955, dot(normalize(c - cameraPosition), uLook));                // gone when you look at it
  float turn = 1.0 - smoothstep(0.90, 0.985, abs(walk));                                                  // looks away before it turns round
  vK = smoothstep(aRank - 0.04, aRank + 0.04, uCrowd) * shy * turn;
  float d = distance(cameraPosition, c), size = (0.26 + d * 0.0062) * (1.0 + 0.30 * uPulse);
  float gap = (0.115 + 0.05 * s) * (1.0 + d * 0.015);
  vQ = position.xy * 2.0;
  vec3 p = c + right * (position.x * size + position.z * gap) + vec3(0.0, position.y * size * mix(0.05, 0.80 + 0.20 * uPulse, blink), 0.0);
  gl_Position = vK > 0.01 ? projectionMatrix * viewMatrix * vec4(p + to * 1.2, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  vK *= exp(-d * 0.006) * (1.0 + 0.8 * uPulse);
}`;
const EYE_FRAG = /* glsl */`
uniform float uHeat;
varying vec2 vQ; varying float vK;
void main() {
  float r = length(vQ); if (r > 1.0) discard;
  float core = 1.0 - smoothstep(0.12, 0.46, r), halo = pow(max(1.0 - r, 0.), 3.0);
  vec3 c = mix(vec3(0.42, 0.70, 1.0), vec3(1.0, 0.30, 0.07), uHeat);
  gl_FragColor = vec4(c * (core * mix(1.7, 4.2, uHeat) + halo * 0.70) * vK, 1.0);
}`;

// the snow that comes down: one soft veil in front of each tree at the edge, only while a wave is passing
const VEIL_VERT = /* glsl */`
attribute vec4 aTree; attribute float aSeed;
uniform vec4 uShock[${SHOCKS}];
varying vec2 vQ; varying vec4 vS;
#include <fog_pars_vertex>
void main() {
  vec3 base = aTree.xyz; float k = 0.0, age = 0.0;
  for (int i = 0; i < ${SHOCKS}; i++) {
    vec4 s = uShock[i]; float tau = s.z - length(base.xz - s.xy) / ${WAVE.toFixed(1)} - 0.12;
    float w = s.w > 0.45 && tau > 0.0 ? s.w * smoothstep(0.0, 0.3, tau) * (1.0 - smoothstep(1.2, 4.6, tau)) : 0.0;
    if (w > k) { k = w; age = tau; }
  }
  vec2 toCam = normalize(cameraPosition.xz - base.xz); vec3 right = vec3(toCam.y, 0.0, -toCam.x);
  float H = 12.0 * aTree.w, W = 6.4 * aTree.w * (1.0 + age * 0.16);
  vec3 p = base + right * position.x * W + vec3(toCam.x, 0.0, toCam.y) * 1.8 + vec3(0.0, position.y * H, 0.0);
  p.xz += vec2(0.8, 0.5) * age * 0.5;
  vQ = position.xy; vS = vec4(k, age, aSeed, 0.0);
  vec4 mvPosition = viewMatrix * vec4(p, 1.0);
  gl_Position = k > 0.01 ? projectionMatrix * mvPosition : vec4(2.0, 2.0, 2.0, 1.0);
  #include <fog_vertex>
}`;
const VEIL_FRAG = /* glsl */`
uniform sampler2D tNoise; uniform vec3 uMoon, uSkyC;
varying vec2 vQ; varying vec4 vS;
#include <fog_pars_fragment>
void main() {
  float x = vQ.x * 2.0, y = vQ.y, t = vS.y;
  float n = texture2D(tNoise, vec2(vQ.x * 0.55 + vS.z, y * 0.30 + t * 0.17)).r * 0.6 + texture2D(tNoise, vec2(vQ.x * 1.5 + vS.z * 3.0, y * 0.55 + t * 0.30)).g * 0.4;
  float shape = (1.0 - smoothstep(0.1, 1.0, abs(x) + 0.25 * y)) * smoothstep(0.0, 0.10, y);
  float fall = (1.0 - smoothstep(0.80 - t * 0.24, 1.02 - t * 0.24, y));                                  // the upper edge sinks
  float a = shape * fall * smoothstep(0.34, 0.74, n) * min(vS.x, 1.0) * 0.85;
  if (a < 0.004) discard;
  gl_FragColor = vec4((uMoon * 0.36 + uSkyC * 0.9), a);
  #include <fog_fragment>
}`;

export async function buildForest(G, hill, { seed = 5 } = {}) {
  const [tA, tB] = await loadAtlas(new URL('../../assets/world/forest.bin', import.meta.url));
  const R = rng(seed), group = new THREE.Group(); group.name = 'forest';

  // ---- where they stand: thick and wild, a lane in the south (the way you came), nothing in front of the cathedral
  const trees = [], cell = 4.2, grid = new Map(), key = (x, z) => Math.floor(x / cell) * 4096 + Math.floor(z / cell);
  const free = (x, z, d) => { for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const l = grid.get(key(x + i * cell, z + j * cell)); if (l) for (const t of l) if ((t[0] - x) ** 2 + (t[1] - z) ** 2 < d * d) return false; } return true; };
  const lane = (x, z) => z > 20 && Math.abs(x - 6 * Math.sin((z - 40) * 0.028)) < 5.5 + Math.max(0, 90 - z) * 0.05;
  for (let i = 0, n = 0; i < 26000 && n < 1750; i++) {
    const r = 61 + 128 * Math.pow(R(), 0.86), a = R() * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (inClear(x, z, 3) || lane(x, z) || (Math.abs(x) < 46 && z < -40 && z > -84)) continue;
    const clump = Math.sin(x * 0.061 + 1.3 * Math.sin(z * 0.043)) * Math.sin(z * 0.057 + 1.7 * Math.sin(x * 0.037));
    if (r < 84 && clump < -0.35 + (84 - r) * 0.012) continue;                       // clearings along the edge
    if (!free(x, z, r < 90 ? 3.3 : 2.7)) continue;
    const edge = r < 74, dead = R() < (edge ? 0.20 : 0.045);
    let kind = dead ? 6 + (R() * 2 | 0) : R() < 0.07 ? 5 : edge && R() < 0.35 ? 4 : R() * 4 | 0;
    const s = (dead ? 0.85 + R() * 0.45 : 0.78 + R() * 0.58) * (edge ? 0.88 : 1), t = [x, z, r, kind, s, R() < 0.5 ? -1 : 1, R()];
    trees.push(t); const k = key(x, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(t); n++;
  }
  for (let i = 0; i < 1150; i++) {                            // the far slopes, thinner
    const r = 186 + 150 * R(), a = R() * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r; if (lane(x, z) && z < 260) continue;
    trees.push([x, z, r, R() * 5 | 0, 1.0 + R() * 0.7, R() < 0.5 ? -1 : 1, R()]);
  }
  trees.sort((p, q) => p[2] - q[2]);                          // near ones first: they hide the rest from the pixel shader

  const quad = new THREE.PlaneGeometry(1, 1, 1, 5); quad.translate(0, 0.5, 0);
  const geo = new THREE.InstancedBufferGeometry(); geo.index = quad.index; geo.setAttribute('position', quad.attributes.position);
  const n = trees.length, aTree = new Float32Array(n * 4), aKind = new Float32Array(n * 4);
  trees.forEach(([x, z, , k, s, m, sd], i) => { aTree.set([x, hill(x, z), z, s], i * 4); aKind.set([k % 4, k >> 2, m, sd], i * 4); });
  geo.setAttribute('aTree', new THREE.InstancedBufferAttribute(aTree, 4)); geo.setAttribute('aKind', new THREE.InstancedBufferAttribute(aKind, 4));
  geo.instanceCount = n; geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 360);

  const shocks = Array.from({ length: SHOCKS }, () => new THREE.Vector4(0, 0, 99, 0)); let nextShock = 0;
  const U = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...wind.uniforms,
    tA: { value: tA }, tB: { value: tB }, uTime: { value: 0 }, uShock: { value: shocks }, uToMoon: { value: new THREE.Vector3(-0.45, 0.62, -0.64).normalize() },
    uMoon: { value: new THREE.Color() }, uSkyC: { value: new THREE.Color() }, uWarm: { value: new THREE.Color() },
    uShed: { value: 0 }, uSnow: { value: new THREE.Color(0x93a4c0) }, uFir: { value: new THREE.Color(0x0e1f1a) },
  };
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: U, fog: true, side: THREE.DoubleSide, alphaToCoverage: true });
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'forest trees'; mesh.frustumCulled = false; mesh.renderOrder = 50; group.add(mesh);

  const near = trees.filter((t) => t[2] < 82 && t[3] !== 6 && t[3] !== 7).slice(0, 150), vg = new THREE.InstancedBufferGeometry(), vq = new THREE.PlaneGeometry(1, 1); vq.translate(0, 0.5, 0);
  vg.index = vq.index; vg.setAttribute('position', vq.attributes.position); vg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 120);
  vg.setAttribute('aTree', new THREE.InstancedBufferAttribute(new Float32Array(near.flatMap(([x, z, , , sc]) => [x, hill(x, z), z, sc])), 4)); vg.setAttribute('aSeed', new THREE.InstancedBufferAttribute(new Float32Array(near.map((t) => t[6])), 1)); vg.instanceCount = near.length;
  const veil = new THREE.Mesh(vg, new THREE.ShaderMaterial({ vertexShader: VEIL_VERT, fragmentShader: VEIL_FRAG, fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uShock: U.uShock, uMoon: U.uMoon, uSkyC: U.uSkyC, tNoise: { value: noiseTexture() } } }));
  veil.name = 'falling snow of the wood'; veil.frustumCulled = false; veil.renderOrder = 55; group.add(veil);

  // ---- the ones who watch
  // Only where somebody in the arena can really see them: every place is tested from seven others, past every tree in between.
  const eyes = [], wood = trees.filter((t) => t[2] < 82), seats = [[0, 0], [12, 0], [-12, 0], [0, 12], [0, -12], [9, 9], [-9, -9]];
  const seenFrom = ([sx, sz], x, z) => {
    const dx = x - sx, dz = z - sz, l = Math.hypot(dx, dz);
    for (const q of wood) { const ax = q[0] - sx, az = q[1] - sz, along = (ax * dx + az * dz) / l; if (along < l - 1.1 && along > 0 && Math.abs(ax * dz - az * dx) / l < (q[3] > 5 ? 0.6 : 2.5) * q[4]) return false; }
    return true;
  };
  for (let i = 0; i < 3000 && eyes.length < 84; i++) {
    const t = wood[(R() * wood.length) | 0], k = (t[2] - 2.6 + R() * 2.4) / t[2], x = t[0] * k + R(-2.8, 2.8), z = t[1] * k + R(-2.8, 2.8);
    if ((z > 50 && Math.abs(x) < 9) || eyes.some((e) => (e[0] - x) ** 2 + (e[2] - z) ** 2 < 10)) continue;
    let missed = 0; for (const s of seats) if (!seenFrom(s, x, z) && ++missed > 2) break;
    if (missed < 3) eyes.push([x, hill(x, z) + 0.95 + R() * 1.2, z, R()]);
  }
  const eg = new THREE.InstancedBufferGeometry(), pos = [], ix = []; for (const sd of [-1, 1]) { const b = pos.length / 3; pos.push(-0.5, -0.5, sd, 0.5, -0.5, sd, 0.5, 0.5, sd, -0.5, 0.5, sd); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
  eg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); eg.setIndex(ix);
  eg.setAttribute('aEye', new THREE.InstancedBufferAttribute(new Float32Array(eyes.flat()), 4)); eg.setAttribute('aRank', new THREE.InstancedBufferAttribute(new Float32Array(eyes.map((e, i) => (i * 0.618034) % 1)), 1));
  eg.instanceCount = eyes.length; eg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 120);
  const EU = { uTime: U.uTime, uCrowd: { value: 0 }, uHeat: { value: 0 }, uPulse: { value: 0 }, uLook: { value: new THREE.Vector3(0, 0, -1) } };
  const eyeMesh = new THREE.Mesh(eg, new THREE.ShaderMaterial({ vertexShader: EYE_VERT, fragmentShader: EYE_FRAG, uniforms: EU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  eyeMesh.name = 'eyes in the wood'; eyeMesh.frustumCulled = false; eyeMesh.renderOrder = 60; group.add(eyeMesh);

  let veils = true;
  return {
    group, count: n, uniforms: U, eyes: EU,
    /** A slam at x, z runs outwards through the wood. power 0..1+ */
    shock(x, z, power = 1) { if (power > 0.5) U.uShed.value = Math.min(0.6, U.uShed.value + 0.035 * power); const s = shocks[nextShock = (nextShock + 1) % SHOCKS]; s.set(x, z, 0, Math.min(1.6, power)); },
    /** Fewer trees at the back and no falling veils on slow machines. */
    quality(level) { geo.instanceCount = level === 'low' ? Math.round(n * 0.55) : level === 'medium' ? Math.round(n * 0.8) : n; veils = level !== 'low'; },
    reset() { U.uShed.value = 0; for (const s of shocks) s.w = 0; EU.uPulse.value = 0; },
    update(dt, light) {
      EU.uPulse.value *= Math.exp(-dt * 2.2); let live = false; for (const s of shocks) live = live || (s.w > 0.45 && s.z < 8); veil.visible = veils && (live || !dt);
      U.uTime.value += dt; for (const s of shocks) if (s.w > 0) { s.z += dt; if (s.z > 7) s.w = 0; }
      U.uMoon.value.copy(light.moon); U.uSkyC.value.copy(light.sky); U.uWarm.value.copy(light.warm); U.uToMoon.value.copy(light.toMoon);
      const cam = G.camera; if (cam) cam.getWorldDirection(EU.uLook.value);
    },
  };
}
export { KEEP_CLEAR };
