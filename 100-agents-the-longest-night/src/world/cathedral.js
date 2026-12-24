// @module key=facade order=13
// The cathedral-workshop behind the great tree. One building, one draw call: geometry and its light (sky, moon shadow,
// warm light from windows, rose, door and fire bowls) were baked offline by notes/cathedral/build.mjs.
// The rose window keeps count: 24 panes, and one goes dark for every 24th of his life.
//   G.facade: windows, chimneys, door, rose, setWindows(0..n), setDoor(0..1), pulse(power), setRose(0..1), paneAt(i, out)
import * as THREE from 'three';
import { loadBin } from '../bin.js';
import { windows, chimneys, DOOR, ROSE, PETALS, CLOCK, GABLE, Z } from './cathedral-plan.js';
import { FACADE, TREE } from './layout.js';
import { TUNING } from '../tuning.js';
import { flames } from './flames.js';

const GOLD = [1.0, 0.56, 0.2], EMBER = [1.0, 0.27, 0.06], DAWN = [1.0, 0.72, 0.42];
const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

export default function create(G) {
  const uni = {
    uTex: { value: null }, uWin: { value: 1 }, uRoseL: { value: 1 }, uDoorL: { value: 1 }, uFireL: { value: 1 }, uDoor: { value: 0 },
    uWarm: { value: new THREE.Vector3(...GOLD) }, uSky: { value: new THREE.Vector3(0.235, 0.35, 0.68) }, uTime: { value: 0 }, uTreeC: { value: new THREE.Vector3(0, 0, 0) },
  };
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9, metalness: 0 });
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = s.vertexShader.replace('#include <common>', /* glsl */`#include <common>
      attribute vec4 aBake; attribute vec4 aData; attribute vec4 aFire; attribute vec2 aUv;
      uniform float uDoor;
      varying vec4 vBake; varying vec3 vMat; varying vec2 vFire; varying vec2 vTuv; varying vec3 vWn; varying float vTree; flat varying int vLayer;`)
      .replace('#include <beginnormal_vertex>', /* glsl */`#include <beginnormal_vertex>
      float hinge = floor(aData.w * 255.0 + 0.5) - 1.0, dA = -hinge * uDoor * 1.32, dC = cos(dA), dS = sin(dA);
      if (hinge != 0.0) objectNormal.xz = mat2(dC, -dS, dS, dC) * objectNormal.xz;`)
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
      if (hinge != 0.0) { vec2 piv = vec2(hinge * ${(DOOR.w / 2).toFixed(3)}, ${((DOOR.z - 0.42 + 55)).toFixed(3)}) / 65.0; transformed.xz = piv + mat2(dC, -dS, dS, dC) * (transformed.xz - piv); }
      vBake = aBake; vFire = aFire.xy; vMat = vec3(aData.y, aData.z * 255.0 / 128.0, 0.0); vTuv = aUv * (32767.0 / 256.0); vWn = objectNormal; vLayer = int(aData.x * 255.0 + 0.5);
      { vec3 w = transformed * 65.0 + vec3(0.0, 32.0, -55.0), L = vec3(${TREE.x.toFixed(2)} - w.x, clamp(w.y, 4.0, 21.0) - w.y, ${TREE.z.toFixed(2)} - w.z); float d2 = dot(L, L); vTree = max(0.0, dot(objectNormal, L) * inversesqrt(d2) * 0.85 + 0.15) * 90.0 / (d2 + 60.0); }   // the great tree, a pillar of light in front of the wall`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      precision highp sampler2DArray;
      uniform sampler2DArray uTex; uniform float uWin, uRoseL, uDoorL, uFireL; uniform vec3 uWarm, uSky, uTreeC;
      varying vec4 vBake; varying vec3 vMat; varying vec2 vFire; varying vec2 vTuv; varying vec3 vWn; varying float vTree; flat varying int vLayer;
      const vec3 cAlb[6] = vec3[6](vec3(0.088, 0.108, 0.156), vec3(0.108, 0.128, 0.176), vec3(0.05, 0.06, 0.085), vec3(0.036, 0.024, 0.018), vec3(0.05, 0.056, 0.072), vec3(0.40, 0.48, 0.63));
      const float cTile[6] = float[6](0.25, 0.3333, 0.3333, 0.5, 0.6667, 0.3333);
      vec3 cTexel; float cSnow;`)
      .replace('#include <map_fragment>', /* glsl */`
      cTexel = texture(uTex, vec3(vTuv * cTile[vLayer], float(vLayer))).rgb;
      float cBig = texture(uTex, vec3(vTuv * 0.043 + 0.37, 1.0)).b, cMid = texture(uTex, vec3(vTuv.yx * 0.17 + 0.11, 5.0)).b;
      vec3 cN = normalize(vWn + vec3(0.0, 1e-4, 1e-4));
      cSnow = vLayer == 5 ? 1.0 : clamp(smoothstep(0.42, 0.72, cN.y + (cTexel.b - 0.5) * 0.5 + (cMid - 0.45) * 0.7) + 0.55 * smoothstep(0.50, 0.66, cBig * 0.7 + cMid * 0.35 + cN.y * 0.12), 0.0, 1.0) * vMat.x;
      vec3 cStone = cAlb[vLayer] * vMat.y * cTexel.b * 2.0 * mix(0.62, 1.38, smoothstep(0.3, 0.7, cBig));
      cStone *= mix(vec3(0.90, 0.97, 1.10), vec3(1.05, 1.0, 0.95), smoothstep(0.35, 0.65, cMid));
      diffuseColor.rgb = mix(cStone, cAlb[5] * (vLayer == 5 ? cTexel.b * 2.0 * vMat.y : 0.92), cSnow);`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = vLayer == 4 ? 0.5 : mix(0.98 - 0.3 * cTexel.b, 0.86, cSnow);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = 0.0;`)
      .replace('#include <normal_fragment_maps>', /* glsl */`{
        vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition); vec2 du1 = dFdx(vTuv), du2 = dFdy(vTuv);
        vec3 p2 = cross(dp2, normal), p1 = cross(normal, dp1); vec3 T = p2 * du1.x + p1 * du2.x, B = p2 * du1.y + p1 * du2.y;
        float inv = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-12)); vec2 nm = (cTexel.rg * 2.0 - 1.0) * mix(1.5, 0.55, cSnow);
        normal = normalize(normal + (T * nm.x + B * nm.y) * inv);
      }`)
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
      {
        float ao = vBake.x, moon = vBake.y;
        reflectedLight.directDiffuse *= moon; reflectedLight.directSpecular *= moon * 0.5;
        reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao * 0.4;
        vec3 wn = inverseTransformDirection(normal, viewMatrix);
        // cold sky and snow light from the front, so the walls stand in front of the night instead of drowning in it
        reflectedLight.indirectDiffuse += diffuseColor.rgb * uSky * ao * (0.72 + 0.5 * wn.y - 0.34 * wn.x);
        float fine = 0.75 + 0.5 * clamp(dot(wn, vWn), 0.0, 1.0) + 0.6 * (cTexel.g - 0.5);
        vec4 e = vec4(vBake.zw, vFire); e *= e * 6.0;
        vec3 warm = uWarm * (e.x * 1.9 * uWin + e.y * 1.3 * uRoseL + e.z * uDoorL + e.w * uFireL) + uTreeC * (vTree * ao);
        totalEmissiveRadiance += (diffuseColor.rgb * 0.86 + 0.012) * warm * fine * 2.1;
      }`);
  };
  material.customProgramCacheKey = () => 'cathedral-1';
  // stands in for the building until the file is here (and if it never comes)
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(9), 3));
  const mesh = new THREE.Mesh(geo, material); mesh.name = 'cathedral'; mesh.visible = false;
  mesh.renderOrder = 45;   // drawn after everything that stands in front of it: hidden stone costs nothing
  mesh.scale.setScalar(65); mesh.position.set(0, 32, -55); mesh.updateMatrixWorld(); mesh.matrixAutoUpdate = false; mesh.receiveShadow = false; mesh.castShadow = false;
  G.scene.add(mesh);

  // ---- glass: rose, clock face, gable lights, belfry, all in one mesh
  const pane = new Float32Array(PETALS), want = new Float32Array(PETALS), vel = new Float32Array(PETALS), flash = new Float32Array(PETALS); pane.fill(1); want.fill(1);
  const gu = { uPane: { value: pane }, uFlash: { value: flash }, uTime: uni.uTime, uHub: { value: 1 }, uTint: { value: new THREE.Vector3(...GOLD) }, uHeat: { value: 0 }, uGain: { value: 1 }, uClock: { value: new THREE.Vector2() } };
  const P = [], K = [], I = []; const disc = (x, y, z, r, kind, n) => { const b = P.length / 3; P.push(x, y, z); K.push(0, 0, kind, r); for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); P.push(x + c * r, y + s * r, z); K.push(c * r, s * r, kind, r); if (i) I.push(b, b + i, b + i + 1); } };
  const rect = (x, y, z, w, h, kind) => { const b = P.length / 3; for (const [a, c] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { P.push(x + a * w / 2, y + c * h, z); K.push(a, c, kind, h / w); } I.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  disc(ROSE.x, ROSE.y, ROSE.z + 0.02, ROSE.r, 0, 64); disc(CLOCK.x, CLOCK.y, CLOCK.z - 0.045, CLOCK.r, 1, 40);
  for (const [x, w, y, h] of [[0, 1.8, 1.2, 6.5], [-2.6, 1.5, 1.2, 4.3], [2.6, 1.5, 1.2, 4.3], [-5, 1.2, 1.2, 2.4], [5, 1.2, 1.2, 2.4]]) rect(x, GABLE.y0 + y, Z + 0.03, w, h, 2);
  for (const dx of [-2.35, 2.35]) rect(-21 + dx, 23.6, FACADE.z + 0.6, 2.3, 8.6, 3);
  rect(0, DOOR.y, DOOR.z - 6.9, DOOR.w, DOOR.h, 4);
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); gg.setAttribute('aK', new THREE.Float32BufferAttribute(K, 4)); gg.setIndex(I);
  const glass = new THREE.Mesh(gg, new THREE.ShaderMaterial({ uniforms: gu, vertexShader: /* glsl */`
    attribute vec4 aK; varying vec4 vK; varying vec3 vV; void main() { vK = aK; vec4 w = modelMatrix * vec4(position, 1.0); vV = w.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * w; }`, fragmentShader: /* glsl */`
    uniform float uPane[${PETALS}], uFlash[${PETALS}]; uniform float uTime, uHub, uHeat, uGain; uniform vec3 uTint; uniform vec2 uClock; varying vec4 vK; varying vec3 vV;
    float clockHand(vec2 p, float a, float l, float w, float px) { float c = cos(a), s = sin(a); vec2 q = vec2(p.x * c - p.y * s, p.x * s + p.y * c); float t = q.y / l; float r = max(mix(w, w * 0.45, clamp(t, 0.0, 1.0)), w * 2.3 * (1.0 - abs(t - 0.74) / 0.13)); if (t > 0.86) r = w * 0.9 * (1.0 - t) / 0.14; float d = max(abs(q.x) - r, max(-q.y - 0.55, q.y - l)); return clamp(0.5 - d / px, 0.0, 1.0); }
    float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); } float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
    const float TAU = 6.2831853;
    #define LEAD(d, w) (1.0 - clamp(((w) - (d)) / px + 0.5, 0.0, 1.0) * min(1.0, 2.0 * (w) / px) * 0.92)   // thin lines fade instead of growing with distance
    vec3 pal(float h) { return h < 0.36 ? vec3(1.0, 0.50, 0.10) : h < 0.60 ? vec3(0.95, 0.31, 0.045) : h < 0.80 ? vec3(1.0, 0.66, 0.24) : h < 0.92 ? vec3(0.42, 0.055, 0.035) : vec3(0.05, 0.13, 0.36); }
    void main() {
      vec3 c; float px = fwidth(vK.x) + fwidth(vK.y);
      if (vK.z < 0.5) {                                     // the rose
        vec2 p = vK.xy; float r = length(p), a = atan(p.y, p.x); float ring = r < 1.25 ? 0.0 : r < 3.75 ? 1.0 : 2.0, n = ring < 1.5 ? 12.0 : 24.0;
        float s = a / TAU * n + 0.5, id = mod(floor(s), n), u = (fract(s) - 0.5) * TAU / n * r;
        float mid = ring < 1.5 ? 2.45 : 5.1, v = r - mid; vec2 q = vec2(u, v);
        int k = int(mod(6.0 - (ring < 1.5 ? id * 2.0 : id) + 24.0, 24.0));            // counted clockwise from the top
        float lit = ring < 0.5 ? uHub : ring < 1.5 ? 0.5 * (uPane[k] + uPane[(k + 1) % 24]) : uPane[k], fl = ring < 0.5 ? 0.0 : uFlash[k];
        // leaded glass in each petal: amber border, a net of honey-coloured quarries, a lozenge with a warm heart
        float hw = (ring < 1.5 ? 0.2618 : 0.1309) * r, e = hw - abs(u), dM = abs(q.x) * 1.5 + abs(q.y) * 0.62, med = ring < 1.5 ? 0.62 : 0.52; vec2 g = vec2(q.x + q.y * 0.62, q.x - q.y * 0.62) * 2.7, gi = floor(g), gf = 0.5 - abs(fract(g) - 0.5);
        float cell, lead = LEAD(abs(dM - med) * 0.7, 0.022);
        if (dM < med) { cell = 0.7; lead *= LEAD(abs(q.x), 0.014) * LEAD(abs(q.y), 0.014); } else { cell = 0.72 * h2(gi + id * 7.0 + ring * 31.0) + (h2(gi * 1.7 + id) > 0.93 ? 0.24 : 0.0); lead *= LEAD(min(gf.x, gf.y) / 2.7, 0.012); }
        if (e < 0.16) { cell = mod(floor(v * 1.9 + id), 2.0) < 0.5 ? 0.5 : 0.84; lead *= LEAD(abs(e - 0.16), 0.016); }
        if (ring < 0.5) { cell = 0.1 + 0.6 * h1(floor(a / TAU * 12.0)); lead = 1.0; dM = r; med = 1.25; }
        float hand = 0.62 + 0.75 * vn(p * 5.0) * vn(p * 1.7 + 3.0) + 0.3 * vn(p * 22.0);
        vec3 col = pal(cell); col = mix(col, vec3(dot(col, vec3(0.4, 0.45, 0.15))) * vec3(1.0, 0.34, 0.08), uHeat * 0.85) * uTint / vec3(1.0, 0.56, 0.2);
        float back = 0.7 + 0.75 * exp(-r * r * 0.03) + 0.10 * sin(uTime * 2.1 + id * 1.7) * sin(uTime * 3.7 + id);
        c = col * hand * back * lead * (1.0 + 0.7 * smoothstep(med, 0.0, dM)) * (1.05 * lit * uGain); c += vec3(1.0, 0.72, 0.4) * fl * fl * 5.0 * lead;
        float sheen = pow(clamp(1.0 - abs(normalize(vV).z), 0.0, 1.0), 2.0); c += (vec3(0.010, 0.017, 0.032) + vec3(0.02, 0.035, 0.07) * vn(p * 3.0) * (0.4 + sheen)) * lead * (0.5 + pal(cell));
      } else if (vK.z < 1.5) { float r = length(vK.xy) / vK.w; c = uTint * (0.34 * exp(-r * r * 1.4) + 0.05) * (0.7 + 0.5 * vn(vK.xy * 3.0)) * uGain;
        float hs = max(clockHand(vK.xy + vec2(-0.05, 0.07), uClock.x, 1.7, 0.15, px * 3.0), clockHand(vK.xy + vec2(-0.07, 0.1), uClock.y, 2.6, 0.11, px * 3.0)); c *= 1.0 - 0.45 * hs;
        float hh = max(max(clockHand(vK.xy, uClock.x, 1.7, 0.14, px), clockHand(vK.xy, uClock.y, 2.6, 0.1, px)), clamp((0.2 - r * vK.w) / px + 0.5, 0.0, 1.0)); c = mix(c, vec3(0.010, 0.009, 0.010) + uTint * 0.012, hh); }
      else if (vK.z > 3.5) {                                 // the nave behind the doors: pillars, a river of candles, someone's empty chair
        vec3 d = normalize(vV); vec2 w0 = vec2(vK.x * 4.0, vK.y * 10.0); float zf = 30.0 / max(-d.z, 0.05); vec2 qf = w0 + d.xy * zf;      // far end: a tall window over a hearth
        vec3 col = vec3(0.055, 0.026, 0.010) + vec3(1.0, 0.50, 0.15) * (0.85 * exp(-dot(qf * vec2(0.5, 0.28), qf * vec2(0.5, 0.28))) + 0.35 * smoothstep(1.7, 1.4, abs(qf.x)) * smoothstep(7.0, 7.4, qf.y) * smoothstep(17.0 - abs(qf.x) * 2.0, 16.4 - abs(qf.x) * 2.0, qf.y));
        for (int i = 5; i >= 0; i--) { float z = 1.5 + float(i) * 4.6, k = z / max(-d.z, 0.05); vec2 q = w0 + d.xy * k; float fade = exp(-float(i) * 0.16), ar = abs(q.x) - 3.3;
          float rib = max(smoothstep(0.34, 0.26, abs(abs(q.x) - 3.6)), smoothstep(0.30, 0.22, abs(length(vec2(q.x, max(q.y - 7.5, 0.0))) - 3.6)) * step(7.5, q.y));                 // pillars that close into arches
          col = mix(col, vec3(0.20, 0.095, 0.034) * fade * (0.35 + 0.8 * exp(-abs(q.y - 1.4) * 0.45)), rib); col *= mix(0.80, 1.0, smoothstep(0.4, -0.2, ar));
          vec2 g = vec2(q.x * 1.5 + float(i) * 0.37, q.y); float id = floor(g.x), h = 0.55 + h1(id + float(i) * 17.0) * 1.3; vec2 e = vec2((fract(g.x) - 0.5) / 1.5, g.y - h); float fl = 0.8 + 0.2 * sin(uTime * (7.0 + 5.0 * h1(id)) + id * 9.0);
          if (abs(q.x) < 3.2 && abs(q.x) > 0.95) col += vec3(1.0, 0.60, 0.24) * fade * fl * (0.010 / (dot(e, e) + 0.0035)); }
        c = mix(col, col.rrr * vec3(1.0, 0.26, 0.05), uHeat) * uTint / vec3(1.0, 0.56, 0.2) * uGain; }
      else { float y = vK.y, x = vK.x; float top = 1.0 - 0.866 / vK.w; float inside = y < top ? 1.0 : step(length(vec2(abs(x) + 1.0, (y - top) * vK.w * 2.0)), 2.0); if (inside < 0.5) discard;
        vec2 g = vec2(x * 1.5 + y * vK.w * 1.7, x * 1.5 - y * vK.w * 1.7); float net = max(abs(fract(g.x) - 0.5), abs(fract(g.y) - 0.5)); float k = vK.z < 2.5 ? 0.95 : 0.28;
        c = mix(vec3(1.0, 0.6, 0.22), vec3(1.0, 0.36, 0.1), step(0.6, h2(floor(g)))) * uTint / vec3(1.0, 0.56, 0.2) * k * (0.35 + 0.8 * exp(-y * 1.6)) * (1.0 - 0.8 * smoothstep(0.42, 0.47, net)) * uGain * (0.7 + 0.5 * vn(vK.xy * 6.0)); }
      gl_FragColor = vec4(c, 1.0);
    }` }));
  glass.name = 'cathedral glass'; glass.renderOrder = 45; glass.matrixAutoUpdate = false; G.scene.add(glass);

  // ---- light in the air: halo of the rose, beam from the door, glow of the clock. One additive mesh.
  const hP = [], hK = [], hI = []; const card = (x, y, z, w, h, kind) => { const b = hP.length / 3; for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { hP.push(x + a * w / 2, y + c * h / 2, z); hK.push(a, c, kind); } hI.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  card(ROSE.x, ROSE.y, Z + 0.9, 30, 30, 0); card(CLOCK.x, CLOCK.y, Z + 2.4, 11, 11, 1); card(0, DOOR.y + 3.5, Z + 1.2, 13, 16, 2);
  { const b = hP.length / 3, y = 0.06; for (const [x, z, a, c] of [[-2.4, FACADE.steps.z1 + 0.4, -1, 0], [2.4, FACADE.steps.z1 + 0.4, 1, 0], [8, FACADE.steps.z0 + 7, 1, 1], [-8, FACADE.steps.z0 + 7, -1, 1]]) { hP.push(x, c ? y + 0.25 : FACADE.steps.y1 + 0.12, z); hK.push(a, c, 3); } hI.push(b, b + 2, b + 1, b, b + 3, b + 2); }
  const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hP, 3)); hg.setAttribute('aK', new THREE.Float32BufferAttribute(hK, 3)); hg.setIndex(hI);
  const hu = { uTint: gu.uTint, uRose: { value: 1 }, uDoorG: { value: 0.3 }, uGain: gu.uGain, uTime: uni.uTime };
  const halo = new THREE.Mesh(hg, new THREE.ShaderMaterial({ uniforms: hu, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: `attribute vec3 aK; varying vec3 vK; void main() { vK = aK; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`, fragmentShader: /* glsl */`
    uniform vec3 uTint; uniform float uRose, uDoorG, uGain, uTime; varying vec3 vK;
    void main() { float r = length(vK.xy), e = max(0.0, 1.0 - r), k;
      if (vK.z < 0.5) { float a = atan(vK.y, vK.x); float ray = 0.75 + 0.25 * sin(a * 12.0 + sin(uTime * 0.21) * 0.6) * sin(a * 5.0 - uTime * 0.05); k = (e * e * 0.16 + 0.22 * exp(-r * r * 12.0)) * uRose * ray; }
      else if (vK.z < 1.5) k = e * e * 0.07 * uGain; else if (vK.z < 2.5) k = e * e * 0.34 * uDoorG; else k = (1.0 - vK.y) * (1.0 - vK.y) * smoothstep(1.0, 0.1, abs(vK.x)) * 0.30 * uDoorG;
      gl_FragColor = vec4(uTint * k, 1.0); }` }));
  halo.name = 'cathedral glow'; halo.renderOrder = 3; halo.matrixAutoUpdate = false; G.scene.add(halo);

  // ---- the tower clock creeps towards midnight as he weakens (its hands are drawn in the glass shader)
  const setClock = (min) => gu.uClock.value.set((11 + min / 60) / 12 * Math.PI * 2, min / 60 * Math.PI * 2);
  setClock(48);

  // ---- fire bowls left and right of the steps
  for (const q of [-1, 1]) {
    const x = q * (FACADE.steps.w / 2 + 0.65), z = FACADE.steps.z0 + 0.05, pool = flames.addPool?.(x, 0.2, z + 0.6, 5.5, 0.55) ?? -1;
    for (const [a, b, h] of [[0, 0, 1.15], [-0.3, 0.12, 0.8], [0.3, 0.1, 0.85], [0.05, -0.25, 0.95], [-0.12, 0.28, 0.6]]) flames.add(x + a, 4.02, z + b, { size: h, pool });
  }

  // ---- what it does
  const s = { win: 1, winT: 1, door: 0, doorT: 0, pulse: 0, dark: 1, darkT: 1, heat: 0, heatT: 0, dawn: 0, dawnT: 0, all: 1, minute: 48, last: PETALS, hubT: 1 };
  const paneAt = (i, out = new THREE.Vector3()) => { const a = Math.PI / 2 - i / PETALS * Math.PI * 2; return out.set(ROSE.x + Math.cos(a) * 5.1, ROSE.y + Math.sin(a) * 5.1, ROSE.z + 0.6); };
  const tmp = new THREE.Vector3();
  const cut = TUNING.boss?.phase2At ?? 0.5;
  function count() {                                        // panes left = life left in this phase
    const b = G.boss; if (!b || !b.maxHp || G.state === 'title' || G.state === 'intro' || G.state === 'won' || s.dawnT > 0) return PETALS;
    const h = b.hp / b.maxHp, f = s.heatT ? h / cut : (h - cut) / (1 - cut); return Math.ceil(clamp(f) * PETALS - 1e-4);
  }
  function relight(wave = 0.05) { for (let i = 0; i < PETALS; i++) { want[i] = 1; vel[i] = -i * wave; } s.last = PETALS; }
  const on = (n, f) => G.bus?.on?.(n, f);
  on('impact', (e) => { if (e?.power > 0.45) s.pulse = Math.max(s.pulse, 0.35 * e.power); });
  on('p2:dark', (e) => { s.darkT = 0; if (e?.skipped) s.dark = 0; });
  on('p2:roar', (e) => { s.darkT = 1; s.heatT = 1; s.pulse = 1; s.doorT = 0.2; relight(e?.skipped ? 0 : 0.012); if (e?.skipped) { s.dark = 1; s.heat = 1; } });
  on('boss:phase', (e) => { if (e?.n === 2 && s.heatT < 1 && s.darkT > 0) { s.heatT = 1; s.doorT = 0.2; relight(0.02); } });
  on('boss:death', () => { s.hubT = 0; });
  const dawn = () => { if (s.dawnT) return; s.dawnT = 1; s.heatT = 0; s.hubT = 1; s.doorT = 1; relight(0.06); };   // all panes gold again, the doors open
  on('dawn', dawn); on('kill:dawn', dawn); on('won:show', dawn);

  const api = {
    object: mesh, windows, chimneys, door: DOOR, rose: ROSE, paneAt,
    setWindows(v) { s.winT = Math.max(0, v); }, setDoor(v) { s.doorT = clamp(v); }, setRose(v) { s.all = Math.max(0, v); }, pulse(p = 0.5) { s.pulse = Math.max(s.pulse, p); },
    get lit() { return s.last; }, get minute() { return s.minute; }, clock: gu.uClock.value,
    async init() {
      const [buf, img] = await Promise.all([loadBin(new URL('../../assets/world/cathedral.bin', import.meta.url)), new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = new URL('../../assets/world/cathedral_tex.jpg', import.meta.url).href; })]);
      const [, nV, nI] = new Uint32Array(buf, 0, 4); let o = 16; const take = (T, n) => { const a = new T(buf, o, n); o += n * T.BYTES_PER_ELEMENT; return a; };
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(take(Int16Array, nV * 4), 4, true)); g.setAttribute('normal', new THREE.BufferAttribute(take(Int8Array, nV * 4), 4, true)); g.setAttribute('aUv', new THREE.BufferAttribute(take(Int16Array, nV * 2), 2, true));
      for (const n of ['aBake', 'aData', 'aFire']) g.setAttribute(n, new THREE.BufferAttribute(take(Uint8Array, nV * 4), 4, true));
      const d = take(Int32Array, nI), idx = new Uint32Array(nI); let p = 0; for (let i = 0; i < nI; i++) idx[i] = p += d[i]; g.setIndex(new THREE.BufferAttribute(idx, 1));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1); mesh.geometry.dispose(); mesh.geometry = g;
      const S = img.width, cv = document.createElement('canvas'); cv.width = S; cv.height = img.height; const cx = cv.getContext('2d', { willReadFrequently: true }); cx.drawImage(img, 0, 0);
      const t = new THREE.DataArrayTexture(new Uint8Array(cx.getImageData(0, 0, S, img.height).data.buffer), S, S, 6); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
      uni.uTex.value = t; mesh.visible = true;
    },
    reset() { s.darkT = s.dark = 1; s.heatT = s.heat = 0; s.dawnT = s.dawn = 0; s.pulse = 0; s.hubT = 1; s.doorT = 0; s.minute = 48; s.last = PETALS; want.fill(1); vel.fill(0); flash.fill(0); },
    update() {
      const dt = Math.min(0.05, G.rdt || 0.016), k = (r) => 1 - Math.exp(-dt * r); uni.uTime.value += dt; const t = uni.uTime.value;
      s.dark += clamp(s.darkT - s.dark, -dt / 0.8, dt / 0.4); s.heat += (s.heatT - s.heat) * k(4); s.dawn += (s.dawnT - s.dawn) * k(0.8); s.win += (s.winT - s.win) * k(8); s.door += (s.doorT - s.door) * k(0.8); s.pulse *= Math.exp(-dt * 2.6);
      const n = count();
      if (n < s.last) for (let i = n; i < s.last; i++) { want[i] = 0; flash[i] = 1; vel[i] = 0; G.fx?.burst?.('glass', paneAt(i, tmp), { n: 10, speed: 3 }); G.audio?.play?.('ornamentShatter', { pos: tmp, gain: 0.35, rate: 0.8 }); G.bus?.emit?.('rose:pane', { i, left: n }); }
      else if (n > s.last) for (let i = s.last; i < n; i++) want[i] = 1;
      s.last = n; let sum = 0;
      for (let i = 0; i < PETALS; i++) { if (vel[i] < 0) { vel[i] = Math.min(0, vel[i] + dt); continue; } pane[i] += (want[i] - pane[i]) * k(want[i] ? 5 : 9); flash[i] *= Math.exp(-dt * 5); sum += pane[i]; }
      gu.uHub.value += (s.hubT - gu.uHub.value) * k(3);
      const fl = 1 + 0.05 * Math.sin(t * 7.3) * Math.sin(t * 2.9) + 0.03 * Math.sin(t * 13.1), mu = G.music, beat = 1 + (mu?.level || 0) * (s.heatT ? 0.14 * (mu?.barPulse || 0) : 0.05 * (mu?.beatPulse || 0)), gain = s.dark * s.all * fl * beat * (1 + s.pulse * 0.9) * (1 + s.dawn * 0.7);
      gu.uGain.value = gain; gu.uHeat.value = s.heat; const T = gu.uTint.value, W = uni.uWarm.value; for (let i = 0; i < 3; i++) { const c = GOLD[i] + (EMBER[i] - GOLD[i]) * s.heat; T.setComponent(i, c + (DAWN[i] - c) * s.dawn); } W.copy(T);
      const tr = G.tree, fi = (tr?.fire || 0) * (1 + 0.16 * Math.sin(t * 11.3) * Math.sin(t * 4.1) + 0.08 * Math.sin(t * 23.7)), gl = (tr?.glow ?? 1) * (1 - Math.min(1, tr?.fire || 0)) * s.dark * 0.22;
      uni.uTreeC.value.set(gl + fi * 1.15, gl * 0.58 + fi * 0.36, gl * 0.22 + fi * 0.07);
      const d = s.dawn, h = s.heat * (1 - d); uni.uSky.value.set(0.235 + 0.36 * d - 0.02 * h, 0.35 + 0.05 * d - 0.09 * h, 0.68 - 0.32 * d - 0.22 * h);
      const lit = sum / PETALS; uni.uRoseL.value = gain * (0.25 + 0.75 * lit); hu.uRose.value = gain * (0.3 + 0.7 * lit); uni.uWin.value = s.win * s.dark * fl * (1 + s.pulse * 0.5); uni.uFireL.value = s.dark * (1 + 0.12 * Math.sin(t * 9.1) * Math.sin(t * 5.3));
      uni.uDoor.value = s.door; const dl = s.dark * (0.35 + s.door * 1.5) * fl; uni.uDoorL.value = dl; hu.uDoorG.value = dl;
      s.minute += ((s.dawnT ? 524 : G.state === 'title' ? 48 : s.heatT ? 60 : 48 + 11 * (1 - lit)) - s.minute) * k(s.dawnT ? 0.55 : 1.5); setClock(s.minute);   // at dawn the hands run on to morning: time moves again
    },
  };
  G.cathedral = api;
  return api;
}
