// @module key=mountains order=17
// The far world: a range of real, eroded mountains under the moon, wooded hills at their feet, and the wood itself (forest.js).
// The range is a heightfield of our own (11 km, carved by three million raindrops), looked at once from the arena and stored as
// "how much moon, how much sky, how much air": so its light, haze and weather stay live and cost one draw call.
//  - Snow blows off the summits, the stronger the storm the longer the banners.
//  - When he roars, avalanches come down on both sides of the cathedral.
//   G.mountains.shock(x, z, power)      a wave through the wood
//   G.mountains.avalanche(power)        both slopes let go (bus 'avalanche' {power}, for the sound)
//   G.mountains.watchers(0..1)          at least that many eyes in the wood, for scenes
import * as THREE from 'three';
import { heightFog, fogGLSL } from './heightfog.js';
import { wind } from './wind.js';
import { snowy, PAL, noiseTexture } from './lib.js';
import { groundHeight } from './terrain.js';
import { MOON_DIR } from './layout.js';
import { buildForest } from './forest.js';

const R0 = 430, TANMAX = 0.5, EYE = 2, asset = (f) => new URL('../../assets/world/' + f, import.meta.url);
const ss = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const waves = (x, z) => Math.sin(x * 0.031 + 1.7 * Math.sin(z * 0.021)) * Math.sin(z * 0.034 + 1.9 * Math.sin(x * 0.018 + 1)) * 0.5 + 0.5;

/** Height of the wooded hills. They come up out of the plain at about 68 m and keep rising. */
export function hill(x, z) {
  const r = Math.hypot(x, z), g = groundHeight(x, z);
  const h = -0.7 * (1 - ss(62, 72, r)) + ss(64, 118, r) * (1.4 + 4.6 * waves(x, z)) + ss(105, 230, r) * (7 + 11 * waves(x * 0.6 + 90, z * 0.6));
  return g + h;
}

const VERT = /* glsl */`
attribute float aEdge;
varying vec2 vUv; varying vec3 vW; varying float vEdge;
void main() { vUv = uv; vEdge = aEdge; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

const FRAG = /* glsl */`
uniform sampler2D tPan, tSky, tNoise, tSun;
uniform vec3 uMoon, uSkyC, uGlowC, uSun, fogColor;
uniform float uTime, uBlow, uSlideT, uSlideP, uClear;
varying vec2 vUv; varying vec3 vW; varying float vEdge;
${fogGLSL}
float n2(vec2 p) { return texture2D(tNoise, p).g; }
void main() {
  float s = texture2D(tSky, vec2(vUv.x, 0.5)).r, v = vUv.y;
  float cover = clamp((s - v) / max(fwidth(v), 1e-5) + 0.5, 0.0, 1.0);
  vec3 rd = normalize(vW - cameraPosition);
  float toMoon = pow(max(dot(rd, uHfMoonDir), 0.0), uHfC.w);
  vec3 glow = uHfMoon * toMoon * uHfC.z;
  vec3 col = vec3(0.0);
  float a = cover;
  if (cover > 0.0) {
    vec3 t = texture2D(tPan, vUv).rgb;
    col = uMoon * t.r * t.r + uSkyC * t.g * t.g;
    if (uSun.r > 0.001) { float d = texture2D(tSun, vUv).r; col += uSun * d * d; }                 // the first light touches the summits
    // the slopes let go: a front of powder runs down the gullies on both sides of the cathedral
    if (uSlideP > 0.0) {
      float qx = vUv.x * 16.0, age = 1.0 - exp(-uSlideT * 0.30), R = 0.045 + 0.20 * age, h = v - mix(0.66, 0.14, age);
      float sx = (abs(qx - 10.62) < abs(qx - 5.90) ? qx - 10.62 : qx - 5.90) - (texture2D(tNoise, vec2(v * 0.42 + 0.1, 0.31)).r - 0.5) * 0.62;   // it follows a gully
      float aw = sx / (R * mix(1.25, 0.42, smoothstep(0.0, 0.42, h)));
      float prof = smoothstep(-0.5 * R, 0.5 * R, h) * mix(1.0, 0.34, smoothstep(R, R + 0.26, h)) * (1.0 - smoothstep(0.24, 0.52, h));   // a heavy head, a thinning tail
      vec2 pq = vec2(sx * 2.4, h * 2.4 + uTime * 0.03);
      float puff = 1.0 - texture2D(tNoise, pq).b * 0.62 - texture2D(tNoise, vec2(pq.x * 2.3 + 0.4, pq.y * 2.3 + uTime * 0.05)).b * 0.38;
      float k = smoothstep(0.02, 0.50, (1.0 - aw * aw) * prof - 0.62 * (1.0 - puff) + 0.12) * uSlideP;
      col = mix(col, uMoon * (0.24 + 0.30 * puff + 0.08 * smoothstep(0.2, 1.4, h / R)) + uSkyC * (0.45 + 0.40 * puff), k * 0.94);
    }
    // air: the same haze as everywhere, but the big shapes stay readable
    float T = mix(uClear, uHfA.y, t.b * t.b);
    T *= mix(0.0, 0.72, smoothstep(0.015, 0.17, v)) + 0.28 * smoothstep(0.17, 0.42, v);
    col = col * T + (fogColor + glow) * (1.0 - T);
  }
  // banners of snow, torn off the summits downwind: soft veils that catch the moon
  if (cover < 1.0 && uBlow > 0.0) {
    float sum = 0.0;
    for (int i = 0; i < 5; i++) {
      float f = float(i), off = 0.0007 + f * f * 0.0013;
      float su = texture2D(tSky, vec2(vUv.x - off, 0.5)).r;
      float y = v - su - 0.002 - f * 0.005, w = 0.009 + f * 0.0095;
      sum += exp(-(y * y) / (w * w)) * smoothstep(0.52, 0.80, su) * (1.0 - f * 0.17);
    }
    vec2 q = vec2(vUv.x * 21.0 - uTime * 0.034, v * 1.5 - uTime * 0.006);
    float n = texture2D(tNoise, q).r * 0.72 + texture2D(tNoise, q * vec2(2.3, 2.9) + 0.3).r * 0.28;
    float k = clamp(sum * smoothstep(0.22, 0.95, n) * uBlow, 0.0, 0.42) * (1.0 - cover) * (1.0 - smoothstep(0.84, 0.985, vEdge));
    vec3 pc = uGlowC * (0.80 + 1.3 * toMoon) + (fogColor + glow) * 0.75;
    col = mix(pc, col, cover / max(cover + k, 1e-4)); a = cover + k;
  }
  if (a < 0.003) discard;
  gl_FragColor = vec4(col, a);
}`;

// Decoded beside the main thread where the browser can, so the loading screen never stalls.
async function image(url) {
  try {
    const b = await createImageBitmap(await (await fetch(url)).blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const t = new THREE.Texture(b); t.flipY = false; return t;
  } catch { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(new THREE.Texture(i)); i.onerror = () => no(new Error('mountains: ' + url)); i.src = url; }); }
}

export default function create(G) {
  const group = new THREE.Group(); group.name = 'far world'; G.scene.add(group);
  const U = {
    ...THREE.UniformsUtils.clone(heightFog.uniforms), fogColor: { value: new THREE.Color(PAL.fog) },
    tPan: { value: null }, tSun: { value: null }, tSky: { value: null }, uSun: { value: new THREE.Color(0) }, tNoise: { value: noiseTexture() }, uTime: { value: 0 }, uBlow: { value: 0.5 }, uClear: { value: 0.62 },
    uMoon: { value: new THREE.Color() }, uSkyC: { value: new THREE.Color() }, uGlowC: { value: new THREE.Color() }, uSlideT: { value: 0 }, uSlideP: { value: 0 },
  };
  for (const k in heightFog.uniforms) U[k] = heightFog.uniforms[k];                                   // live, not copies
  const light = { moon: new THREE.Color(), sky: new THREE.Color(), warm: new THREE.Color(), toMoon: new THREE.Vector3(...MOON_DIR) };
  const c = new THREE.Color(); let forest = null, sun = null, hemi = null, slide = 0, crowd = 0.2, heat = 0, naughty = 0, floor = 0;
  const blood = new THREE.Color(0.62, 0.22, 0.15);

  function readLights() {
    sun ||= G.lights?.moon || G.scene.children.find((o) => o.isDirectionalLight);
    hemi ||= G.lights?.hemi || G.scene.children.find((o) => o.isHemisphereLight);
    if (sun) { light.moon.copy(sun.color).multiplyScalar(sun.intensity / Math.PI); light.toMoon.copy(sun.position).sub(sun.target.position); if (light.toMoon.lengthSq() < 1) light.toMoon.set(...MOON_DIR); light.toMoon.normalize(); } else light.moon.set(0xa9c1ff).multiplyScalar(0.7);
    if (hemi) light.sky.copy(hemi.color).lerp(hemi.groundColor, 0.35).multiplyScalar(hemi.intensity / Math.PI); else light.sky.set(0x3a5690).multiplyScalar(0.18);
    const env = G.scene.environment ? (G.scene.environmentIntensity ?? 1) : 0;                            // the sky's own light on top
    light.sky.add(c.copy(G.scene.fog?.color || heightFog.color).multiplyScalar(0.55 * env));
    const w = G.lights?.warm; light.warm.copy(w?.color || c.set(0xffb45a)).multiplyScalar((w ? w.level : 1) * (0.10 + 0.55 * heat));
  }

  async function panorama() {
    const [img, first, sky] = await Promise.all([image(asset('mountains.jpg')), image(asset('mountains_dawn.jpg')), fetch(asset('skyline.bin')).then((r) => r.arrayBuffer())]);
    const pan = img; pan.wrapS = THREE.RepeatWrapping; pan.minFilter = THREE.LinearMipmapLinearFilter; pan.generateMipmaps = true; pan.needsUpdate = true;
    const sunT = first; sunT.wrapS = THREE.RepeatWrapping; sunT.format = THREE.RedFormat; sunT.minFilter = THREE.LinearMipmapLinearFilter; sunT.generateMipmaps = true; sunT.needsUpdate = true; U.tSun.value = sunT;
    const h = new Uint16Array(sky), W = h.length, half = new Uint16Array(W); for (let i = 0; i < W; i++) half[i] = THREE.DataUtils.toHalfFloat(h[i] / 65535);
    const line = new THREE.DataTexture(half, W, 1, THREE.RedFormat, THREE.HalfFloatType); line.wrapS = THREE.RepeatWrapping; line.magFilter = line.minFilter = THREE.LinearFilter; line.needsUpdate = true;
    U.tPan.value = pan; U.tSky.value = line;
    // a ring that follows the skyline, so the sky above it costs nothing
    const N = 320, p = [], uv = [], edge = [], ix = [];
    for (let i = 0; i <= N; i++) {
      let top = 0; const from = Math.floor(((i - 1) / N - 0.0215) * W), to = Math.ceil(((i + 1) / N) * W); for (let k = from; k <= to; k++) top = Math.max(top, h[((k % W) + W) % W] / 65535);
      const a = (i / N) * Math.PI * 2, x = Math.sin(a) * R0, z = Math.cos(a) * R0, vt = Math.min(1.15, top + 0.10);
      for (const v of [0, vt * 0.5, vt]) { p.push(x, EYE + v * TANMAX * R0, z); uv.push(i / N, v); edge.push(v / vt); }
      if (i < N) for (let k = 0; k < 2; k++) { const b = i * 3 + k; ix.push(b, b + 3, b + 1, b + 1, b + 3, b + 4); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1)); g.setIndex(ix);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false }));
    m.name = 'mountains'; m.frustumCulled = false; m.renderOrder = -900; group.add(m);                    // after stars and moon, before everything that floats
  }

  function hills() {
    const A = 176, rs = [62, 67, 72, 78, 85, 93, 102, 113, 126, 142, 162, 186, 215, 250, 300, 380], p = [], col = [], ix = [], snow = new THREE.Color(PAL.snow), dark = new THREE.Color(0x4a5a78);
    for (let j = 0; j < rs.length; j++) for (let i = 0; i <= A; i++) { const a = (i / A) * Math.PI * 2, x = Math.sin(a) * rs[j], z = Math.cos(a) * rs[j]; p.push(x, hill(x, z), z); c.copy(snow).lerp(dark, 0.62 * ss(66, 96, rs[j])); col.push(c.r, c.g, c.b); }
    for (let j = 0; j < rs.length - 1; j++) for (let i = 0; i < A; i++) { const b = j * (A + 1) + i; ix.push(b, b + A + 1, b + 1, b + 1, b + A + 1, b + A + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ix); g.computeVertexNormals();
    const m = new THREE.Mesh(g, snowy({ snow: 0, foot: 0, bump: 0.05, blotch: 0.12, crack: 0, rough: 0.9 })); m.name = 'hills'; m.frustumCulled = false; group.add(m);
  }

  const api = {
    group,
    async init() {
      try { hills(); } catch (e) { console.error('hills', e); }
      const jobs = [panorama(), buildForest(G, hill).then((f) => { forest = f; api.forest = f; group.add(f.group); f.quality(G.quality); })];
      for (const r of await Promise.allSettled(jobs)) if (r.status === 'rejected') console.error('mountains:', r.reason);
      api.update(0);
    },
    update(dt) {
      const d = dt || 0; U.uTime.value += d; U.fogColor.value.copy(G.scene.fog?.color || heightFog.color); readLights();
      const day = (G.lights?.dawn || 0) > 0.4;                                                             // the one directional light is the sun now
      const lum = light.moon.r * 0.3 + light.moon.g * 0.55 + light.moon.b * 0.15;
      U.uMoon.value.copy(light.moon).lerp(c.copy(blood).multiplyScalar(lum * 1.5), 0.6 * heat).multiplyScalar(day ? 0 : 0.95);     // the eclipse reddens the snow up there
      U.uSun.value.copy(light.moon).multiplyScalar(day ? 1.35 : 0); U.uSkyC.value.copy(light.sky).multiplyScalar(2.1); U.uGlowC.value.copy(light.moon).multiplyScalar(0.5);
      U.uBlow.value += ((0.42 + 0.75 * (wind.storm ?? 0.25) + 0.35 * (wind.gust || 0)) * (1 - 0.65 * (G.lights?.dawn || 0)) - U.uBlow.value) * Math.min(1, d * 1.5);
      if (slide > 0) { U.uSlideT.value += d; const t = U.uSlideT.value; U.uSlideP.value = slide * ss(0, 0.5, t) * (1 - ss(9, 15, t)); if (t > 15) { slide = 0; U.uSlideP.value = 0; } }
      // they gather while the fight goes badly for you, and when he burns
      const p2 = (G.boss?.phase || 1) > 1 && G.state !== 'title', hurt = G.player ? 1 - G.player.hp / (G.player.maxHp || 1) : 0;
      const want = Math.max(floor, G.state === 'won' ? 0 : G.state === 'title' ? 0.3 : Math.min(1, 0.22 + 0.055 * naughty + 0.04 * Math.min(8, (G.attempt || 1) - 1) + (p2 ? 0.3 : 0) + 0.25 * (hurt > 0 ? hurt : 0)));
      crowd += (want - crowd) * Math.min(1, d * 0.8); heat += ((p2 ? 1 : 0) - heat) * Math.min(1, d * 0.5);
      if (forest) { forest.eyes.uCrowd.value = crowd; forest.eyes.uHeat.value = heat; forest.update(d, light); }
    },
    watchers(k) { floor = Math.min(1, Math.max(0, k || 0)); },
    reset() { naughty = 0; floor = 0; forest?.reset(); slide = 0; U.uSlideP.value = 0; heat = 0; crowd = Math.min(crowd, 0.3); },
    shock(x, z, power) { forest?.shock(x, z, power); },
    avalanche(power = 1) { if (slide > 0 && U.uSlideT.value < 6) return; slide = power; U.uSlideT.value = 0; G.bus?.emit('avalanche', { power }); },
  };
  G.bus?.on('impact', (e) => { if (e && (e.power || 0) > 0.35 && e.pos) forest?.shock(e.pos.x, e.pos.z, e.power * 0.8); });
  G.bus?.on('p2:roar', () => { api.avalanche(1); forest?.shock(G.boss?.pos?.x || 0, G.boss?.pos?.z || 0, 1.5); });
  G.bus?.on('quality', (e) => forest?.quality(e?.level || G.quality));
  // they know when you slip, and they know when you don't
  const pulse = (k) => { if (forest) forest.eyes.uPulse.value = Math.max(forest.eyes.uPulse.value, k); };
  G.bus?.on('list:entry', (e) => { if (e && !e.good) { naughty++; pulse(0.8); } });
  G.bus?.on('player:hurt', () => pulse(1));
  G.bus?.on('player:perfect', () => pulse(0.5));
  return api;
}
