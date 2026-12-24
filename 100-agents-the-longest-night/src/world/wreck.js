// @module key=wreck order=46
// The wrecked sleigh and the eight reindeer that died pulling it. One material, three parts, light and snow baked offline.
//
// It is dead, until you notice that it isn't:
//  - while you are not looking, the skulls turn to face you. Look back, and they are still again.
//  - every heavy blow makes the bones and chains rattle; the last lantern swings, and goes out when he roars.
//  - in phase 2 they no longer hide it: embers in the eye sockets, heads that follow you.
//  - when he whistles for the wild hunt, the fire runs along the harness from the sleigh to the lead pair, and out they come.
//  - when you die, all eight look at you. When you break the hunt on your blade, or him, their eyes go out and they bow.
// G.wreck: rattle(power), awaken(0..1), lookAt(on), skulls[{pos, dir}], sleighPos, leadPos
import * as THREE from 'three';
import { parseSculpt } from '../sculpt.js';
import { loadBin } from '../bin.js';
import { noiseTexture } from './lib.js';

const N = 8, Q0 = new THREE.Quaternion();
const V = () => new THREE.Vector3();

const VERT_PARS = /* glsl */`
attribute vec4 aMat; attribute vec4 aGlow; attribute vec4 aKind; attribute vec4 aLen; attribute float aLoose;
uniform float uWT, uWRattle; uniform vec3 uWSkP[8]; uniform vec4 uWSkQ[8]; uniform vec3 uWPiv; uniform vec4 uWSw;
varying vec4 vWMat; varying vec3 vWPos, vWNor; varying vec2 vWLen; varying float vWGlow, vWPhase; flat varying float vWKind, vWId, vWSnow;
vec3 wRot(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
`;
const VERT_NORMAL = /* glsl */`
vec3 objectNormal = vec3(normal);
float wId = aKind.z;
if (wId > 0.5 && wId < 8.5) objectNormal = wRot(uWSkQ[int(wId + 0.5) - 1], objectNormal);
else if (wId > 8.5 && wId < 9.5) objectNormal = wRot(uWSw, objectNormal);
#ifdef USE_TANGENT
  vec3 objectTangent = vec3(tangent.xyz);
#endif`;
const VERT_POS = /* glsl */`
vec3 transformed = position;
if (wId > 0.5 && wId < 8.5) { int k = int(wId + 0.5) - 1; transformed = uWSkP[k] + wRot(uWSkQ[k], transformed - uWSkP[k]); }
else if (wId > 8.5 && wId < 9.5) transformed = uWPiv + wRot(uWSw, transformed - uWPiv);
transformed += aLoose * uWRattle * 0.03 * vec3(sin(uWT * 71.0 + position.x * 9.0), sin(uWT * 63.0 + position.z * 7.0) * 0.8, sin(uWT * 79.0 + position.y * 11.0));
vWMat = aMat; vWPos = transformed; vWNor = objectNormal; vWLen = aLen.xy * vec2(12.75, 2.55); vWGlow = aGlow.x; vWKind = aKind.x; vWPhase = aKind.y / 255.0; vWId = wId; vWSnow = aKind.w / 255.0;`;

const FRAG_PARS = /* glsl */`
uniform sampler2D uWNoise; uniform vec3 uWLan; uniform float uWT, uWAwake, uWFront, uWFlame, uWHeat; uniform vec3 uWEye, uWFire, uWSnowC;
varying vec4 vWMat; varying vec3 vWPos, vWNor; varying vec2 vWLen; varying float vWGlow, vWPhase; flat varying float vWKind, vWId, vWSnow;
float wSnow, wBump;
vec4 wTri(vec3 p, vec3 n) { vec3 w = n * n; w *= w; w /= (w.x + w.y + w.z + 1e-4); return texture2D(uWNoise, p.zy) * w.x + texture2D(uWNoise, p.xz) * w.y + texture2D(uWNoise, p.xy) * w.z; }
vec3 wPerturb(vec3 pos, vec3 N, float h) { vec3 dx = dFdx(pos), dy = dFdy(pos), r1 = cross(dy, N), r2 = cross(N, dx); float det = dot(dx, r1); vec3 g = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2); return normalize(max(abs(det), 1e-9) * N - g); }
`;
const FRAG_COLOR = /* glsl */`
#include <color_fragment>
vec3 wN = normalize(vWNor);
vec4 wT = wTri(vWPos * 0.55, wN);
vec4 wF = wTri(vWPos * 2.3, wN);
wBump = 0.0; wSnow = 0.0;
if (vWKind < 0.5) {                                        // bone: stained in the hollows, bleached on the ridges, fine cracks
  diffuseColor.rgb *= vec3(1.50, 1.56, 1.66) * (0.74 + 0.52 * wF.r); diffuseColor.rgb = mix(diffuseColor.rgb * vec3(0.60, 0.53, 0.45), diffuseColor.rgb, smoothstep(0.10, 0.65, vWMat.z));
  diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(0.86, 0.98, wF.b); wBump = wF.g * 0.006;
} else if (vWKind < 2.5) {                                 // wood: grain along the board; painted boards have lost most of their paint
  vec4 g = texture2D(uWNoise, vec2(vWLen.x * 0.16, vWLen.y * 2.6 + vWPos.y * 0.13)); vec4 g2 = texture2D(uWNoise, vec2(vWLen.x * 0.05, vWLen.y * 0.9 + vWPos.x * 0.07));
  vec3 wood = vec3(0.040, 0.027, 0.020) * (0.45 + 1.5 * g.r) * (0.7 + 0.6 * g2.r);
  if (vWKind < 1.5) diffuseColor.rgb = diffuseColor.rgb * (0.42 + 1.25 * g.r) * (0.7 + 0.6 * g2.r);
  else { float keep = smoothstep(0.38, 0.46, g2.g * 0.55 + wT.r * 0.45 + 0.06); diffuseColor.rgb = mix(wood, diffuseColor.rgb * (0.75 + 0.5 * wF.g), keep); wBump += keep * 0.004; }
  diffuseColor.rgb *= 1.0 - 0.55 * smoothstep(0.80, 0.96, g.b); wBump += g.r * 0.010 - smoothstep(0.80, 0.96, g.b) * 0.006;
} else if (vWKind < 4.5) {                                 // iron and old gold: frost in patches, rubbed edges
  float rub = smoothstep(0.75, 1.0, vWMat.z); diffuseColor.rgb *= (0.55 + 0.75 * wF.r) * (0.75 + 0.45 * rub); wBump = wF.g * 0.004;
  if (vWKind > 3.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.030, 0.020), 0.75 * smoothstep(0.52, 0.66, wT.g * 0.6 + wF.r * 0.4));
} else if (vWKind < 5.5) { diffuseColor.rgb *= 0.55 + 0.9 * wF.r; wBump = wF.b * 0.007; }
else if (vWKind > 7.5) { diffuseColor.rgb *= 0.6 + 0.8 * wF.r; wBump = wF.g * 0.006; }
if (vWKind > 5.5 && vWKind < 6.5) wSnow = 1.0;             // snow that lies on it
else if (vWKind < 5.5 || vWKind > 7.5) {
  wSnow = smoothstep(0.50, 0.80, wN.y + (wT.r - 0.5) * 0.45 + (wF.g - 0.5) * 0.35) * vWSnow * 0.92;
  wSnow = max(wSnow, 0.55 * vWSnow * smoothstep(0.60, 0.82, wF.r * 0.55 + wT.g * 0.5) * smoothstep(-0.5, 0.4, wN.y));   // rime
}
if (vWGlow > 0.02) wSnow = 0.0;
diffuseColor.rgb = mix(diffuseColor.rgb, uWSnowC * (0.90 + 0.18 * wF.g), wSnow);
wBump = mix(wBump, wT.r * 0.05 + wF.g * 0.008, wSnow);`;

export default function create(G) {
  const u = {
    uWT: { value: 0 }, uWRattle: { value: 0 }, uWAwake: { value: 0 }, uWFront: { value: 0 }, uWFlame: { value: 1 }, uWHeat: { value: 0 },
    uWEye: { value: new THREE.Color(0xff6a1e) }, uWFire: { value: new THREE.Color(0xffb45a) }, uWSnowC: { value: new THREE.Color(0xa9b8d0) }, uWNoise: { value: null }, uWLan: { value: V() },
    uWSkP: { value: Array.from({ length: N }, V) }, uWSkQ: { value: Array.from({ length: N }, () => new THREE.Vector4(0, 0, 0, 1)) },
    uWPiv: { value: V() }, uWSw: { value: new THREE.Vector4(0, 0, 0, 1) },
  };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 1, vertexColors: true });
  mat.name = 'wreck';
  mat.onBeforeCompile = (s) => {
    u.uWNoise.value = noiseTexture(); Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_PARS).replace('#include <beginnormal_vertex>', VERT_NORMAL).replace('#include <begin_vertex>', VERT_POS);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace('#include <color_fragment>', FRAG_COLOR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(vWMat.x + (wF.g - 0.5) * 0.4, 0.12, 1.0), 0.86, wSnow);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vWMat.y * (1.0 - wSnow);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = wPerturb(-vViewPosition, normal, wBump);')
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
        // soft fill from the camera's side and a cold rim, so the dead wood reads against the dark
        { vec3 wV = normalize(vViewPosition); float nv = clamp(dot(normal, wV), 0.0, 1.0); vec3 wAl = diffuseColor.rgb * mix(1.0, 0.8, vWMat.y);
          totalEmissiveRadiance += wAl * vec3(0.34, 0.45, 0.68) * vWMat.z * (0.18 + 0.36 * nv) * (1.0 - 0.25 * wSnow);
          totalEmissiveRadiance += (0.03 + wAl * 0.5) * vec3(0.42, 0.55, 0.90) * pow(1.0 - nv, 3.0) * vWMat.z * (0.25 + 0.75 * vWMat.w) * smoothstep(-0.5, 0.6, wN.y + 0.2);
          vec3 ld = uWLan - vWPos; float d2 = dot(ld, ld); if (vWId < 8.5 || vWId > 9.5) totalEmissiveRadiance += mix(wAl, vec3(dot(wAl, vec3(0.33))), 0.45) * uWFire * uWFlame * 3.0 * (0.2 + 0.8 * max(dot(wN, ld * inversesqrt(d2 + 1e-4)), 0.0)) / (0.5 + d2 * 1.2 + d2 * d2 * 0.30) * (0.9 + 0.1 * sin(uWT * 9.0)); }
        if (vWKind > 6.5 && vWKind < 7.5) totalEmissiveRadiance += uWFire * uWFlame * (5.0 + 2.0 * sin(uWT * 11.0) * sin(uWT * 7.3 + vWPos.y * 9.0)) * (0.6 + 0.6 * smoothstep(-0.2, 1.0, wN.y));
        else {
          float lit = smoothstep(vWPhase - 0.02, vWPhase + 0.10, uWFront);
          if (vWGlow > 0.02 && vWId > 0.5 && vWId < 8.5) { float f = max(dot(normal, normalize(vViewPosition)), 0.0); totalEmissiveRadiance += uWEye * uWAwake * lit * (0.5 + 6.5 * pow(f, 3.0)) * (0.85 + 0.15 * sin(uWT * 5.0 + vWId * 2.1)); }
          if (vWId > 19.5) { float p = abs(vWPhase - uWFront); totalEmissiveRadiance += uWEye * (uWHeat * 5.0 * exp(-p * p * 160.0) + 0.55 * uWAwake * uWHeat * lit); }
        }`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= vWMat.w;'))
      .replace('#include <aomap_fragment>', /* glsl */`
        reflectedLight.indirectDiffuse *= vWMat.z; reflectedLight.indirectSpecular *= vWMat.z; reflectedLight.directDiffuse *= 0.45 + 0.55 * vWMat.z;`);
  };
  mat.customProgramCacheKey = () => 'wreck-1';

  let parts = [], ready = false, swx = 0, swz = 0, vx = 0, vz = 0, rattle = 0, awake = 0, awakeTo = 0, front = 2, frontTo = 2, heat = 0, flame = 1, flameTo = 1, hunt = 0, stare = false, freed = false, t = 0;
  const skulls = [], tmp = V(), dir = V(), cam = V(), q = new THREE.Quaternion(), qa = new THREE.Quaternion(), ax = V(), GOLD = new THREE.Color(0xffb45a), EMBER = new THREE.Color(0xff6a1e);
  const puffAt = [[-31.0, 6.1, -4.2], [-32.0, 3.6, -9.0], [-34.6, 5.0, -13.6], [-31.4, 1.4, 3.2], [-30.4, 1.6, 10.2]].map((p) => new THREE.Vector3(...p));
  const api = {
    skulls, sleighPos: new THREE.Vector3(-33, 2, -9), leadPos: new THREE.Vector3(-30.5, 1.5, 11),
    rattle(p = 1) { rattle = Math.min(1.6, Math.max(rattle, p)); vx += (Math.sin(t * 9) * 0.5 + 0.5) * p * 1.6; vz += Math.cos(t * 7) * p * 1.6; },
    awaken(v = 1, sec = 1.2) { awakeTo = v; if (v > 0.5) { freed = false; front = -0.05; frontTo = 1.15; heat = 1; hunt = sec; for (const k of skulls) k.lit = false; } },
    lookAt(on = true) { stare = on; },
    free() { if (freed) return; freed = true; stare = false; awakeTo = 0; hunt = heat = 0; for (const k of skulls) G.fx?.burst?.('gold', k.pos, { n: 5, speed: 0.6 }); },
    async init() {
      const { geometry: g, header } = await parseSculpt(await loadBin(new URL('../../assets/world/wreck.bin', import.meta.url)));
      const n = g.attributes.position.count, nn = g.attributes.normal, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, loose = new Uint8Array(n);
      for (let i = 0; i < n; i++) loose[i] = Math.max(0, nn.array[i * 4 + 3]) * 2;
      g.setAttribute('aLoose', new THREE.BufferAttribute(loose, 1, true));
      g.setAttribute('aKind', new THREE.BufferAttribute(si.array, 4, false)); g.setAttribute('aLen', new THREE.BufferAttribute(sw.array, 4, true));
      g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight');
      header.skulls.forEach((s, i) => { const k = { pos: new THREE.Vector3(...s.p), rest: new THREE.Quaternion(...s.q), dir: new THREE.Vector3(0, 0, 1), cur: new THREE.Quaternion(), to: new THREE.Quaternion(), lim: 1.05, wait: i * 0.13, phase: s.phase || 0, lit: false, jolt: 0, ax: new THREE.Vector3(Math.sin(i * 2.3), 0.35, Math.cos(i * 2.3)).normalize(), bow: new THREE.Quaternion() };
        k.bow.setFromAxisAngle(ax.set(1, 0, 0).applyQuaternion(k.rest), 0.42); k.dir.applyQuaternion(k.rest); skulls.push(k); u.uWSkP.value[i].copy(k.pos); });
      u.uWPiv.value.fromArray(header.lantern);
      // three parts over the same buffers: the frustum drops what is behind the lens, far away a coarse list is drawn
      parts = header.spheres.map((s, i) => {
        const p = new THREE.BufferGeometry(); for (const k in g.attributes) p.setAttribute(k, g.attributes[k]); p.setIndex(g.index);
        p.boundingSphere = new THREE.Sphere(new THREE.Vector3(s[0], s[1], s[2]), s[3]); p.boundingBox = new THREE.Box3().setFromCenterAndSize(p.boundingSphere.center, new THREE.Vector3(s[3] * 2, s[3] * 2, s[3] * 2));
        const m = new THREE.Mesh(p, mat); m.name = 'wreck' + i; m.castShadow = false; m.receiveShadow = true; m.userData.staticShadow = true; m.matrixAutoUpdate = false; m.updateMatrix();
        const q = { m, p, lists: [0, 3, 6].map((k) => header.ranges[i + k] || header.ranges[i + 3]), c: p.boundingSphere.center, r: s[3], lod: 0 }; p.setDrawRange(q.lists[0][0], q.lists[0][1]); G.scene.add(m); return q;
      });
      ready = true;

    },
    reset() { awake = awakeTo = heat = hunt = rattle = 0; front = frontTo = 2; flame = flameTo = 1; stare = freed = false; u.uWFire.value.copy(GOLD); },
    state(now) { if (now === 'dead') { if (!freed) { stare = true; awakeTo = Math.max(awakeTo, 0.55); } } else if (now === 'won') { api.free(); u.uWFire.value.copy(GOLD); flameTo = 1; } else if (now === 'title') api.reset(); },
    update(dt) {
      if (!ready) return; t += dt; u.uWT.value = t % 1000; if (dt <= 0) return; const d = Math.min(dt, 0.05), p2 = (G.boss?.phase || 1) > 1;
      rattle *= Math.exp(-d * 2.6); u.uWRattle.value = rattle;
      if (hunt > 0) { front = Math.min(frontTo, front + d * 1.25 / 1.0); hunt -= d; if (front >= frontTo) heat = Math.max(0, heat - d * 0.35); rattle = Math.max(rattle, 0.5 * heat); if (hunt <= 0 && heat > 0) hunt = 0.1; } else if (awakeTo <= 0.5) heat = Math.max(0, heat - d);
      awake += (awakeTo - awake) * Math.min(1, d * 2.2); u.uWAwake.value = awake; u.uWFront.value = front; u.uWHeat.value = heat;
      // the lantern: a pendulum in the wind
      const w = G.wind, wx = (w?.x || 0) * 0.05 * (0.6 + (w?.gust || 0)), wz = (w?.z || 0) * 0.05 * (0.6 + (w?.gust || 0));
      vx += (wx * 6 - swx * 8.5 - vx * 0.5) * d; vz += (wz * 6 - swz * 8.5 - vz * 0.5) * d; swx = Math.max(-1.1, Math.min(1.1, swx + vx * d)); swz = Math.max(-1.1, Math.min(1.1, swz + vz * d));
      ax.set(swz, 0, -swx); const a = ax.length(); if (a > 1e-4) q.setFromAxisAngle(ax.multiplyScalar(1 / a), -a); else q.identity(); u.uWSw.value.set(q.x, q.y, q.z, q.w);
      flame += (flameTo - flame) * Math.min(1, d * 1.6); u.uWFlame.value = flame; 
      u.uWLan.value.set(swx, -1.31, swz).multiplyScalar(1).add(u.uWPiv.value);
      for (const q of parts) { const dd = q.c.distanceTo(G.camera.position) - q.r + (G.quality === 'low' ? 8 : 0), l = dd > (q.lod > 1 ? 18 : 20) ? 2 : dd > (q.lod > 0 ? 9 : 11) ? 1 : 0; if (l !== q.lod) { q.lod = l; q.p.setDrawRange(q.lists[l][0], q.lists[l][1]); } }
      // the dead look at you
      const P = G.player?.pos; if (!P || !G.camera) return; cam.setFromMatrixColumn(G.camera.matrixWorld, 2).negate(); const cp = G.camera.position, busy = !freed && (p2 || stare);
      for (let i = 0; i < N; i++) {
        const k = skulls[i]; k.wait -= d;
        if (k.wait <= 0) {
          k.wait = busy ? 0.10 + (i * 37 % 10) * 0.018 : 0.5 + (i * 29 % 10) * 0.07;
          tmp.set(P.x, (P.y || 0) + 1.3, P.z).sub(k.pos).normalize(); const c = Math.max(-1, Math.min(1, k.dir.dot(tmp))), an = Math.acos(c);
          if (an > 1e-3) { ax.crossVectors(k.dir, tmp); if (ax.lengthSq() > 1e-8) { ax.normalize(); k.to.setFromAxisAngle(ax, Math.min(an, k.lim)); } }
          if (!busy && !freed) { tmp.copy(k.pos).sub(cp).normalize(); if (tmp.dot(cam) < 0.42) k.cur.copy(k.to); }        // only when nobody sees it
        }
        if (freed) k.cur.slerp(k.bow, 1 - Math.exp(-d * 1.3)); else if (busy) k.cur.slerp(k.to, 1 - Math.exp(-d * (stare ? 2.2 : 3.2)));
        // the fire reaches it: it jerks awake and spits embers
        if (heat > 0.5 && !k.lit && front > k.phase) { k.lit = true; k.jolt = 1; G.fx?.burst?.('embers', k.pos, { n: 9, speed: 1.6 }); G.fx?.burst?.('soot', k.pos, { n: 3, speed: 0.7 }); }
        k.jolt *= Math.exp(-d * 4.5); const jig = rattle * 0.045 + k.jolt * 0.30; q.copy(k.cur);
        if (jig > 0.002) q.premultiply(qa.setFromAxisAngle(k.ax, Math.sin(t * (34 + i * 3.1) + i * 1.7) * jig));
        u.uWSkQ.value[i].set(q.x, q.y, q.z, q.w);
      }
    },
  };
  const on = (n, f) => G.bus?.on?.(n, f);
  let heard = -9; const noise = (name, pos, gain, rate = 1) => { if (t - heard < 0.9) return; heard = t; G.audio?.play?.(name, { pos, gain, rate }); };
  on('impact', (e) => {
    const p = e?.pos, pw = e?.power ?? 0.5; if (!p) return; const dist = Math.hypot(p.x + 32, p.z - (p.z < -4 ? -8 : 4)), k = pw * Math.max(0, 1 - dist / 46); if (k > 0.05) api.rattle(k * 0.9);
    if (k > 0.35) noise('chain.rattle', p.z < -4 ? api.sleighPos : api.leadPos, 0.22 + 0.35 * k, 0.85);
    if (pw > 0.6 && dist < 30 && ready) for (let i = 0; i < puffAt.length; i += dist < 14 ? 1 : 2) G.fx?.burst?.('snow', puffAt[i], { n: 7, speed: 0.8, size: 0.16 });
  });
  on('boss:phase', (e) => { if ((e?.n || 0) < 2) return; api.rattle(1.4); noise('chain.rattle', api.sleighPos, 0.8, 0.7); flameTo = 0; front = 2; awakeTo = 0.5; G.after?.(2.6, () => { u.uWFire.value.copy(EMBER); flameTo = 1.1; }); });
  on('p2:roar', () => api.rattle(1.5));
  on('sleigh:pass', () => api.rattle(1));
  on('boss:move', (e) => { if (e?.id === 'sleigh' || /hunt/.test(e?.id || '')) { api.awaken(1, 1.6); api.rattle(1.2); noise('chain.rattle', api.leadPos, 1, 0.75); G.after?.(10, () => { if (awakeTo > 0.5 && !freed) awakeTo = 0.5; }); } });
  on('sleigh:broken', () => { api.rattle(1); api.free(); });
  on('boss:death', () => { api.rattle(0.8); api.free(); });
  return api;
}
