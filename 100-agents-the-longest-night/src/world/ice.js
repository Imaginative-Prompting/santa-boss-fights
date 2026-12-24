// @module key=ice order=19
// The pond. Wind keeps its ice bare, so you can look down: the ones who came before you lie in it, with their hands
// against the ice. After every death one more hooded knight is down there, his lantern still faintly burning.
// Heavy blows and his steps leave fractures that stay for the whole fight; in phase 2 embers glow up through them.
//
//   G.ice.crack(x, z, r, power 0..1)   fractures in the ice (world position; ignored when it's not on the pond)
//   G.ice.on(x, z, pad = 0)            true when that spot is bare ice (footstep sounds, sparks instead of snow)
//   G.ice.bodies                       how many of your earlier selves lie there
//   G.ice.setHeat(0..1, seconds)       ember glow from below
//   G.ice.hole(x, z, r, frozen 0..1)   open water where he went through (pondtrap.js); G.ice.call(0..1) the lanterns below flare
// One draw call, plus a small mirror pass that draws only him and you, and only while the pond is on screen.
import * as THREE from 'three';
import { POND } from './layout.js';
import { stainUniforms, EXTENT } from './decals.js';
import { wind } from './wind.js';

const MAP = 12.6;                    // metres covered by the fracture map and the map of what lies below
const Y = 0.03, DEEP = 1.6, R_MESH = 6.4;
const L_MIRROR = 7, L_WORLD = 8;     // camera layers: him and you / the world that stands still
const KEEP = 12, STORE = 'tln.graves';
const url = (f) => new URL('../../assets/world/' + f, import.meta.url).href;

const PARS = /* glsl */`
varying vec3 vIceW;
uniform sampler2D uIceSurf; uniform sampler2D uIceUnder; uniform sampler2D uIceCrack; uniform sampler2D uIceMirror; uniform sampler2D uIceStain;
uniform samplerCube uIceEnv;
uniform mat4 uIceMirrorM;
uniform vec4 uIceT;      // time, heat, mirror on, world reflection on
uniform vec4 uIceHim;    // his place relative to the pond (x, z), 1 / glow radius, gust
uniform vec4 uIceWind;   // direction x, z, drift, -
uniform vec3 uIceC;      // pond centre x, z, -
uniform vec4 uIceHole;   // open water: place x, z relative to the pond, radius, how far it has frozen over again
uniform vec3 uIceCall;   // x: the ones below answer, their lanterns flare; y, z: your place, they notice you too
uniform vec3 uIceLit;    // light that gets into the ice
uniform vec3 uIceSnow;
uniform vec2 uIceQ;      // steps into the depth: figures, fractures
float iceFrost = 0.0; vec3 iceIn = vec3(0.0); vec3 iceN = vec3(0.0, 1.0, 0.0); vec3 iceRefl = vec3(0.0); float iceF = 0.0; float iceRough = 0.1;
vec3 iceSafe(vec3 c) { float m = c.r + c.g + c.b; return (isnan(m) || isinf(m) || m < 0.0 || m > 1000.0) ? vec3(0.0) : c; }     // no infinity, no NaN
vec2 iceRot(vec2 p) { return vec2(0.8 * p.x + 0.6 * p.y, -0.6 * p.x + 0.8 * p.y); }
void iceShade(vec3 wp) {
  vec2 p = wp.xz - uIceC.xy;
  float rad = length(p), t = uIceT.x, heat = uIceT.y;
  vec3 V = normalize(cameraPosition - wp);
  vec2 k = p / ${MAP.toFixed(1)} + 0.5;
  vec2 dx = dFdx(p), dy = dFdy(p);
  float lm = 0.25 * log2(max(dot(dx, dx) * dot(dy, dy), 1e-20));            // how big a pixel is on the ice: one level for all the lookups that repeat
  vec3 s = texture2D(uIceSurf, p * 0.21).rgb;
  vec3 b = texture2D(uIceSurf, iceRot(p) * 0.083 + 0.31).rgb;
  vec3 hit = texture2D(uIceCrack, k).rgb;
  float g0 = textureLod(uIceSurf, iceRot(p) * 0.083 + 0.31, lm + 8.1).g;
  float gx = textureLod(uIceSurf, iceRot(p + vec2(0.06, 0.0)) * 0.083 + 0.31, lm + 8.1).g - g0;
  float gz = textureLod(uIceSurf, iceRot(p + vec2(0.0, 0.06)) * 0.083 + 0.31, lm + 8.1).g - g0;
  // every broken plate lies a little differently
  vec2 tilt = (hit.b > 0.05 ? vec2(fract(hit.b * 7.31) - 0.5, fract(hit.b * 13.7) - 0.5) : vec2(0.0));
  iceN = normalize(vec3(-gx * 0.20 + tilt.x * 0.15, 1.0, -gz * 0.20 + tilt.y * 0.15));
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));     // breaks up the steps of the loops below

  // snow: the shore, crushed ice under blows, old patches, and dust that the wind drives across
  float n = b.g * 0.6 + s.g * 0.4;
  float edge = 5.85 + (n - 0.5) * 1.5 + (s.g - 0.5) * 0.35;                 // the ice ends in a ragged crust, not in a circle
  if (rad > edge) discard;
  float shore = smoothstep(4.55, 5.75, rad + (n - 0.5) * 1.9) * (1.0 - 0.8 * heat);
  shore = max(shore, (1.0 - smoothstep(0.0, 0.42, edge - rad)) * (0.55 + 0.45 * s.g));
  vec2 w = vec2(dot(p, uIceWind.xy), dot(p, vec2(-uIceWind.y, uIceWind.x)));
  float d1 = texture2D(uIceSurf, vec2((w.x - uIceWind.z) * 0.055, w.y * 0.30 + 0.05 * sin(w.x * 0.9 + t * 0.7))).g;
  float d2 = texture2D(uIceSurf, vec2((w.x - uIceWind.z * 1.7) * 0.10, w.y * 0.62 + 0.43)).g;
  float dust = smoothstep(0.22, 1.10, d1 * d2 * 1.45) * uIceHim.w * (1.0 - 0.45 * heat);
  float rime = smoothstep(0.70, 1.0, n) * 0.30 * (1.0 - 0.8 * heat);
  // where he went through: broken edge, black water, and later young ice that closes from the rim
  float water = 0.0, rim = 0.0;
  if (uIceHole.z > 0.01) {
    vec2 h = p - uIceHole.xy; float a = atan(h.y, h.x), l = length(h);
    float r0 = uIceHole.z * (0.74 + 0.40 * texture2D(uIceSurf, vec2(cos(a), sin(a)) * 0.16 + 0.23, 2.0).g + 0.10 * (s.g - 0.5)), r1 = r0 * (1.0 - uIceHole.w * 1.08) - uIceHole.w * 0.25 * (b.g + s.g - 1.0);
    water = (1.0 - smoothstep(-0.025, 0.025, l - r1)) * step(uIceHole.w, 0.995);
    rim = (1.0 - smoothstep(0.0, 0.16, abs(l - max(r1, 0.0)))) * (1.0 - water) * (1.0 - smoothstep(0.9, 1.0, uIceHole.w));
    float young = (1.0 - smoothstep(-0.03, 0.03, l - r0)) * (1.0 - water) * uIceHole.w;
    rime = max(rime, young * (0.30 + 0.45 * s.g) * (1.0 - 0.6 * smoothstep(0.8, 1.0, uIceHole.w)));
    vec2 wd = (h / max(l, 0.05)) * cos(l * 9.0 - t * 7.0) * 0.11 + vec2(cos(p.x * 13.0 + t * 4.1), cos(p.y * 11.0 - t * 3.3)) * 0.05;
    iceN = normalize(mix(iceN, vec3(-wd.x, 1.0, -wd.y), water));
    rime *= 1.0 - water; dust *= 1.0 - water; hit *= 1.0 - water; s.r *= 1.0 - water;
  }
  iceFrost = clamp(shore + hit.g * 0.85 + rime + dust * 0.34 + rim * 0.75, 0.0, 1.0) * (1.0 - water);

  // looking down into it: the ray bends at the surface, so the depth stays believable at every angle
  vec3 T = refract(-V, iceN, 1.0 / 1.31);
  vec2 par = T.xz / max(-T.y, 0.3);
  float sheet = 0.0, hot = 0.0;
  bool clear = iceFrost < 0.985;                                         // under closed snow there is nothing to see
  bool cracked = clear && textureLod(uIceCrack, k + par * 0.18 / ${MAP.toFixed(1)}, 5.0).r > 0.003;
  if (clear) for (int i = 0; i < 7; i++) {                                        // fractures are walls that go down, not lines
    if (float(i) >= uIceQ.y) break;
    float e = (float(i) + jit * 0.95) / uIceQ.y, d = 0.004 + 0.364 * e, fall = 1.0 - e;
    vec2 q = p + par * d;
    float own = textureLod(uIceSurf, q * 0.21, lm + 7.9).r * 0.42;
    float blow = cracked ? textureLod(uIceCrack, q / ${MAP.toFixed(1)} + 0.5, lm + 6.5).r : 0.0;
    sheet = max(sheet, max(own, blow) * fall * fall);
    hot = max(hot, blow * (0.35 + 0.65 * (1.0 - fall)) + own * 0.22 * (1.0 - fall));
  }
  float wide = texture2D(uIceSurf, iceRot(p + par * 0.05) * 0.083 + 0.31).r;
  sheet = max(sheet, wide * 0.8) * (1.0 - water); hot *= 1.0 - water;
  float bub = 0.0;
  if (clear) for (int i = 0; i < 3; i++) {
    float d = 0.09 + 0.15 * float(i);
    vec2 q = p + par * d;
    bub = max(bub, textureLod(uIceSurf, q * (0.33 - 0.06 * float(i)) + 0.37 * float(i), lm + 8.4).b * (1.0 - 0.27 * float(i)));
  }
  // the ones below
  vec3 T2 = refract(-V, vec3(0.0, 1.0, 0.0), 1.0 / 1.31);                // no ripples down there
  vec2 par2 = T2.xz / max(-T2.y, 0.3) + iceN.xz * 0.2;
  float d = 0.0, dp = 0.0, hp = 0.0, s1 = 0.0, s2 = 0.0; bool under = false; vec3 u = vec3(0.0); float found = ${DEEP.toFixed(1)};
  vec2 pm = par2 / ${MAP.toFixed(1)}; float lu = lm + 7.5, press = 0.0, tone = 0.0;
  // is anybody near this ray at all? three looks at a very coarse level spare most of the pond the walk down
  bool some = clear && max(textureLod(uIceUnder, k + pm * 0.24, 6.0).r, max(textureLod(uIceUnder, k + pm * 0.71, 6.0).r, textureLod(uIceUnder, k + pm * 1.19, 6.0).r)) > 0.006;
  if (!some) u.b = clear ? textureLod(uIceUnder, k + pm * 1.42, lu).b : 0.0;
  else for (int i = 0; i < 22; i++) {
    if (float(i) >= uIceQ.x) { u = vec3(0.0, 0.0, u.b); break; }
    float f = (float(i) + 0.08 + 0.75 * jit) / uIceQ.x; d = f * (0.35 + 0.65 * f) * 1.42;
    u = textureLod(uIceUnder, k + pm * d, lu).rgb;
    float top = (1.0 - u.r) * ${DEEP.toFixed(1)}, h = top - d;           // h > 0: still above whatever lies here
    if (h >= 0.0) { under = false; }
    else if (!under) {
      if (i > 0 && max(s1, s2) - top > 0.28) under = true;               // came in from the side, below it: goes on behind
      else { float a = i > 0 ? hp / max(hp - h, 1e-4) : 1.0; found = mix(dp, d, clamp(a, 0.0, 1.0));
             u = textureLod(uIceUnder, k + pm * found, lu).rgb; break; }
    }
    dp = d; hp = h; s2 = s1; s1 = top;
    if (i == 21) u = vec3(0.0, 0.0, u.b);
  }
  float path = found * length(vec3(par2, 1.0));
  vec3 absorb = exp(-vec3(1.55, 0.74, 0.46) * path * 1.05);
  if (some) for (int i = 0; i < 4; i++) {                                 // hands against the ice: four looks at one depth, so their edges are soft
    vec2 o = i == 0 ? vec2(-0.25, -0.70) : i == 1 ? vec2(0.70, -0.25) : i == 2 ? vec2(0.25, 0.70) : vec2(-0.70, 0.25);
    vec2 w = textureLod(uIceUnder, k + pm * 0.03 + (dx * o.x + dy * o.y) / ${MAP.toFixed(1)}, lu - 0.6).rg;
    float on = smoothstep(0.88, 0.95, w.r) * 0.25; press += on; tone += on * w.g;
  }
  vec3 body = u.g * smoothstep(0.045, 0.12, found) * vec3(0.66, 0.78, 0.92) * absorb * uIceLit * 1.75;
  body = mix(body, (0.13 + 0.10 * tone / max(press, 0.01)) * (0.8 + 0.4 * s.g) * vec3(0.41, 0.67, 0.92) * uIceLit * 2.1, press);
  float breathe = 0.82 + 0.12 * sin(t * 1.7 + p.x * 2.0) + 0.06 * sin(t * 5.3 + p.y * 3.0);
  body += u.b * u.b * vec3(1.0, 0.47, 0.13) * exp(-vec3(0.25, 0.5, 0.9) * path) * breathe * (0.85 + 5.0 * uIceCall.x + 2.2 * exp(-0.55 * dot(p - uIceCall.yz, p - uIceCall.yz)));
  vec3 deep = vec3(0.020, 0.052, 0.088) * uIceLit * (0.55 + 0.9 * b.g);
  iceIn = body + deep;
  float him = 1.0 - smoothstep(0.0, 1.0, length(p - uIceHim.xy) * uIceHim.z);
  iceIn += heat * vec3(0.30, 0.036, 0.006) * (0.07 + 0.55 * him) * (0.25 + b.g) * (0.8 + 0.2 * sin(t * 1.3 + rad));
  iceIn = mix(iceIn, vec3(0.52, 0.66, 0.82) * uIceLit, clamp(sheet * 0.72 + bub * 0.42 * (1.0 - water), 0.0, 0.9));
  iceIn += vec3(0.10, 0.16, 0.22) * uIceLit * smoothstep(0.35, 0.9, s.g * 0.55 + b.g * 0.5) * 0.55 * (1.0 - water);
  iceIn = mix(iceIn, iceIn * 0.55, water);
  iceIn += heat * hot * hot * (0.30 + 1.9 * him) * vec3(3.4, 0.85, 0.13) * (0.75 + 0.25 * sin(t * 3.1 + p.x * 5.0 + p.y * 4.0));

  // mirror: him and you exactly, the world behind from a picture taken at the pond
  vec3 N2 = normalize(vec3(iceN.x * 1.4 + (s.g - 0.5) * 0.004, 1.0, iceN.z * 1.4 + (b.g - 0.5) * 0.004));
  vec3 R = reflect(-V, N2); R.y = abs(R.y) + 0.002;
  vec3 sky = mix(vec3(0.040, 0.066, 0.125), vec3(0.008, 0.013, 0.030), smoothstep(0.0, 0.55, R.y));
  if (uIceT.w > 0.5) sky = iceSafe(textureLod(uIceEnv, R, 2.7 + 1.5 * n).rgb) * 1.25 * (1.0 + heat * (0.35 + 0.22 * sin(t * 11.0 + R.x * 9.0) * sin(t * 7.3)));
  if (uIceT.z > 0.5) {
    vec4 m = uIceMirrorM * vec4(wp, 1.0);
    vec2 mu = m.xy / m.w + iceN.xz * vec2(0.13, 0.20);
    vec4 c = texture2D(uIceMirror, mu, 1.5 + 1.4 * n);
    vec2 e = smoothstep(vec2(0.0), vec2(0.03), mu) * smoothstep(vec2(0.0), vec2(0.03), 1.0 - mu); c *= e.x * e.y;
    c.a = c.a >= 0.0 && c.a <= 1.01 ? c.a : 0.0;
    sky = sky * (1.0 - c.a) + iceSafe(c.rgb);
  }
  iceRefl = sky / (1.0 + 0.45 * max(sky.r, max(sky.g, sky.b)));
  iceF = 0.035 + 0.92 * pow(1.0 - clamp(dot(N2, V), 0.0, 1.0), 4.4);
  iceRough = mix(0.17 + 0.10 * n + 0.25 * hit.g, 0.15, water);

  // blood and soot lie on top
  vec4 st = texture2D(uIceStain, wp.xz / ${EXTENT.toFixed(1)} + 0.5);
  float bl = smoothstep(0.06, 0.5, st.r); float so = smoothstep(0.1, 0.8, st.g);
  iceIn = mix(iceIn, vec3(0.028, 0.0020, 0.0016), bl * 0.92); iceIn *= 1.0 - so * 0.85;
}
`;

export default function create(G) {
  const loader = new THREE.TextureLoader();
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
  const U = {
    uIceSurf: { value: black }, uIceUnder: { value: black }, uIceCrack: { value: black }, uIceMirror: { value: black },
    uIceStain: stainUniforms.uStainMap, uIceEnv: { value: null }, uIceMirrorM: { value: new THREE.Matrix4() },
    uIceT: { value: new THREE.Vector4(0, 0, 0, 0) }, uIceHim: { value: new THREE.Vector4(99, 99, 1 / 6.5, 0.6) },
    uIceWind: { value: new THREE.Vector4(0.8, 0.6, 0, 0) }, uIceC: { value: new THREE.Vector3(POND.x, POND.z, 0) },
    uIceLit: { value: new THREE.Color(0.30, 0.33, 0.38) }, uIceSnow: { value: new THREE.Color(0xa9b8d0) },
    uIceHole: { value: new THREE.Vector4(0, 0, 0, 0) }, uIceCall: { value: new THREE.Vector3(0, 99, 99) }, uIceQ: { value: new THREE.Vector2(20, 6) },
  };
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.1, metalness: 0 });
  mat.name = 'pond ice';
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIceW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvIceW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + PARS)
      .replace('#include <color_fragment>', `#include <color_fragment>
        iceShade(vIceW);
        diffuseColor.rgb = mix(vec3(0.012, 0.022, 0.034), uIceSnow, iceFrost);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(iceRough, 0.86, iceFrost);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize((viewMatrix * vec4(iceN, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += mix(iceIn, iceRefl, iceF) * (1.0 - iceFrost);')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { vec3 sp = iceSafe(reflectedLight.directSpecular) * mix(0.42, 1.0, iceFrost); reflectedLight.directSpecular = sp * vec3(0.90, 0.96, 1.0) / (1.0 + 1.7 * max(sp.r, max(sp.g, sp.b))); }`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.rgb = min(iceSafe(gl_FragColor.rgb), vec3(8.0));')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n#if defined( RE_IndirectSpecular )\nradiance *= iceFrost;\n#endif');
  };
  mat.customProgramCacheKey = () => 'pond-ice';

  const geo = new THREE.CircleGeometry(R_MESH, 72); geo.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'pond'; mesh.position.set(POND.x, Y, POND.z); mesh.receiveShadow = true; mesh.renderOrder = 6;  // after everything solid: hidden ice costs nothing
  mesh.updateMatrixWorld(); mesh.matrixAutoUpdate = false;
  G.scene.add(mesh);
  const ball = new THREE.Sphere(new THREE.Vector3(POND.x, Y, POND.z), R_MESH);

  // ---------------------------------------------------------------- two maps of the pond that are drawn into, now and then
  const low = () => G.quality === 'low';
  const target = (n) => { const t = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); t.texture.anisotropy = 4; return t; };
  const crackRT = target(1024), underRT = target(2048);
  const stampCam = new THREE.OrthographicCamera(-MAP / 2, MAP / 2, MAP / 2, -MAP / 2, 0, 2);
  stampCam.position.set(0, 0, 1);
  const stampU = { map: { value: null }, cell: { value: new THREE.Vector4(0, 0, 1, 1) }, gain: { value: new THREE.Vector3(1, 1, 1) }, drop: { value: 0 } };
  const stamp = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
    name: 'pond stamp', uniforms: stampU, depthTest: false, depthWrite: false, transparent: true, fog: false, toneMapped: false,
    blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D map; uniform vec4 cell; uniform vec3 gain; uniform float drop; varying vec2 vUv;
      void main() { vec3 c = texture2D(map, cell.xy + vUv * cell.zw).rgb; c.r = max(0.0, c.r - drop * step(0.01, c.r)); gl_FragColor = vec4(c * gain, 1.0); }`,
  }));
  stamp.frustumCulled = false;
  const stampScene = new THREE.Scene(); stampScene.add(stamp);
  const queue = [];                        // {to, map, x, z, size, rot, flip, cell, gain, drop} drawn in update()
  const clearCol = new THREE.Color();
  // Both maps: u = x, v = z (so image rows from the baked files, top = -z, are flipped back by flipY = false + the scale below).
  function drawStamp(q) {
    const r = G.renderer, old = r.getRenderTarget(), auto = r.autoClear, sh = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(q.to);
    if (q.clear) { r.getClearColor(clearCol); const a = r.getClearAlpha(); r.setClearColor(0x000000, 1); r.clear(true, false, false); r.setClearColor(clearCol, a); }
    if (q.map) {
      stampU.map.value = q.map; stampU.drop.value = q.drop || 0;
      const c = q.cell; if (c) stampU.cell.value.set(c[0], c[1], c[2], c[3]); else stampU.cell.value.set(0, 0, 1, 1);
      const g = q.gain; if (g) stampU.gain.value.set(g[0], g[1], g[2]); else stampU.gain.value.set(1, 1, 1);
      stamp.position.set(q.x || 0, q.z || 0, 0); stamp.rotation.set(0, 0, q.rot || 0); stamp.scale.set(q.size * (q.flip ? -1 : 1), q.size, 1);
      r.autoClear = false; r.render(stampScene, stampCam); r.autoClear = auto;
    }
    r.setRenderTarget(old); r.shadowMap.autoUpdate = sh;
  }
  stamp.material.side = THREE.DoubleSide;

  // ---------------------------------------------------------------- the ones below
  let texUnder = null, texBodies = null, texCrack = null;
  let graves = [];
  try { graves = (JSON.parse(localStorage.getItem(STORE)) || []).filter((g) => g && isFinite(g.x) && isFinite(g.z)).slice(-KEEP); } catch { graves = []; }
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(graves)); } catch { /* private window: he forgets */ } };
  const queueBody = (g) => {
    const c = (g.p | 0) % 4, r = ((g.p | 0) >> 2) % 2;
    queue.push({ to: underRT, map: texBodies, x: g.x, z: g.z, size: 2.64, rot: g.r, cell: [c / 4, r / 2, 1 / 4, 1 / 2], drop: 0.015, gain: [1, 1.1, 1] });
  };
  function paintUnder() {
    if (!texUnder) return;
    queue.push({ to: underRT, clear: true, map: texUnder, size: MAP });
    for (const g of graves) queueBody(g);
  }
  let fell = null;
  function addBody(x, z, yaw) {
    let dx = x - POND.x, dz = z - POND.z, d = Math.hypot(dx, dz);
    if (d > 4.2) {                        // fell somewhere else: he dragged you here. A free place in the spiral.
      let best = -1;
      for (let i = 0; i < 26; i++) {
        const a = (graves.length * 7 + i) * 2.39996, rr = 0.9 + 3.2 * Math.sqrt(((i * 5 + graves.length * 3) % 26) / 26), px = Math.cos(a) * rr, pz = Math.sin(a) * rr;
        let near = 9; for (const g of graves) near = Math.min(near, Math.hypot(g.x - px, g.z - pz));
        if (near > best + 0.05) { best = near; dx = px; dz = pz; }
      }
    }
    const g = { x: +dx.toFixed(2), z: +dz.toFixed(2), r: +(-yaw).toFixed(2), p: (graves.length * 3 + ((x * 13 + z * 7) & 3)) & 7 };
    graves.push(g);
    if (graves.length > KEEP) { graves = graves.slice(-KEEP); paintUnder(); } else if (texBodies) queueBody(g);
    save();
  }

  // ---------------------------------------------------------------- fractures
  let nCracks = 0;
  const on = (x, z, pad = 0) => { const dx = x - POND.x, dz = z - POND.z, r = 5.1 + pad; return dx * dx + dz * dz < r * r; };
  function crack(x, z, r = 2, power = 1) {
    if (!texCrack || !on(x, z, r * 0.6)) return;
    if (queue.length > 24) return;
    const k = (nCracks++ * 2.39996) % 6.283;
    queue.push({ to: crackRT, map: texCrack, x: x - POND.x, z: z - POND.z, size: r * 2, rot: k, flip: nCracks & 1, gain: [Math.min(1, 0.45 + 0.6 * power), Math.min(1, power * power), power > 0.45 ? 1 : 0] });
  }

  // ---------------------------------------------------------------- mirror: only him and you. 8 bits are enough for ripples, and they
  // cannot hold infinity: one over-bright highlight would spread as black and white blocks through the mip levels.
  let mirrorRT = null, mirrorOn = false, skip = false;
  const vcam = new THREE.PerspectiveCamera(); vcam.layers.set(L_MIRROR); vcam.matrixAutoUpdate = false; vcam.matrixWorldAutoUpdate = false;
  const frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), rot = new THREE.Matrix4(), v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), eye = new THREE.Vector3();
  const plane = new THREE.Plane(), clip = new THREE.Vector4(), q4 = new THREE.Vector4(), UP = new THREE.Vector3(0, 1, 0);
  const TM = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  let tagT = 1;
  // fur shells, eyes, linings and trails cost a lot and nobody can tell in rippled ice
  const SKIP = /shell|fur|eye|lining|flask|trail|glow|halo|breath|card/i;
  const tagMirror = (o) => { if (o.isMesh && !SKIP.test(o.name) && !SKIP.test(o.material?.name || '')) o.layers.enable(L_MIRROR); else if (o.isMesh) o.layers.disable(L_MIRROR); };
  const tagLight = (o) => { if (o.isLight) { o.layers.enable(L_MIRROR); o.layers.enable(L_WORLD); } };
  function tag() {
    const b = G.boss?.group || G.boss?.object, p = G.player?.group || G.player?.object;
    if (b) b.traverse(tagMirror); if (p) p.traverse(tagMirror);
    G.scene.traverse(tagLight);
  }
  function mirror() {
    const cam = G.camera, r = G.renderer; if (!r || G.state === 'boot') return;     // not in the dry frames: every shader in the world would be built here, one after another
    if (mirrorOn && (skip = !skip) && G.state !== 'title') return;          // every second frame: the picture and its matrix stay a pair
    U.uIceT.value.z = 0; mirrorOn = false;
    if (low() || !mesh.visible || (G.qualityCtl?.q?.eco ?? 0) >= 1) return;
    cam.updateMatrixWorld();
    pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frustum.setFromProjectionMatrix(pm);
    eye.setFromMatrixPosition(cam.matrixWorld);
    if (eye.y < Y + 0.05 || Math.hypot(eye.x - POND.x, eye.z - POND.z) > 19 || !frustum.intersectsSphere(ball)) return;
    const b = G.boss?.group || G.boss?.object, p = G.player?.group || G.player?.object;
    if (!b && !p) return;
    const near = (o) => { if (!o) return false; const e = o.matrixWorld.elements; return Math.hypot(e[12] - POND.x, e[14] - POND.z) < 10.5; };
    if (!near(b) && !near(p)) return;
    if (!mirrorRT) { mirrorRT = new THREE.WebGLRenderTarget(960, 540, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true }); U.uIceMirror.value = mirrorRT.texture; }
    if (tagT > 0) { tagT = 0; tag(); }
    // the camera, turned upside down below the ice
    rot.extractRotation(cam.matrixWorld);
    v0.set(0, 0, -1).applyMatrix4(rot).add(eye); v0.y = 2 * Y - v0.y;
    vcam.position.set(eye.x, 2 * Y - eye.y, eye.z);
    vcam.up.set(0, 1, 0).applyMatrix4(rot).reflect(UP);
    vcam.lookAt(v0); vcam.updateMatrix(); vcam.matrixWorld.copy(vcam.matrix); vcam.matrixWorldInverse.copy(vcam.matrixWorld).invert();
    vcam.near = cam.near; vcam.far = cam.far; vcam.projectionMatrix.copy(cam.projectionMatrix);
    U.uIceMirrorM.value.copy(TM).multiply(vcam.projectionMatrix).multiply(vcam.matrixWorldInverse);
    // cut away what is below the ice
    plane.setFromNormalAndCoplanarPoint(UP, v1.set(POND.x, Y - 0.01, POND.z)); plane.applyMatrix4(vcam.matrixWorldInverse);
    clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const e = vcam.projectionMatrix.elements;
    q4.x = (Math.sign(clip.x) + e[8]) / e[0]; q4.y = (Math.sign(clip.y) + e[9]) / e[5]; q4.z = -1; q4.w = (1 + e[10]) / e[14];
    clip.multiplyScalar(2 / clip.dot(q4));
    e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
    vcam.projectionMatrixInverse.copy(vcam.projectionMatrix).invert();

    const old = r.getRenderTarget(), sh = r.shadowMap.autoUpdate, bg = G.scene.background, mu = G.scene.matrixWorldAutoUpdate, a = r.getClearAlpha(), ac = r.autoClear;
    r.getClearColor(clearCol);
    if (b) b.updateMatrixWorld(true); if (p) p.updateMatrixWorld(true);
    r.shadowMap.autoUpdate = false; G.scene.background = null; G.scene.matrixWorldAutoUpdate = false; r.autoClear = true;
    try { r.setClearColor(0x000000, 0); r.setRenderTarget(mirrorRT); r.render(G.scene, vcam); mirrorOn = true; U.uIceT.value.z = 1; }
    finally { r.setRenderTarget(old); r.setClearColor(clearCol, a); r.shadowMap.autoUpdate = sh; G.scene.background = bg; G.scene.matrixWorldAutoUpdate = mu; r.autoClear = ac; }
  }

  // ---------------------------------------------------------------- the world in the ice: a picture taken from the pond, one side per frame
  const cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.UnsignedByteType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cube = new THREE.CubeCamera(0.5, 900, cubeRT); cube.position.set(POND.x, 1.2, POND.z); cube.layers.set(L_WORLD);
  for (const c of cube.children) c.layers = cube.layers;
  U.uIceEnv.value = cubeRT.texture;
  const FACES = [2, 5, 0, 1, 4];           // up, north (cathedral and tree) first; down is never needed
  let face = -1, wait = 0, again = 0;
  const WORLD = /cathedral|sky|tree|far world|mountain|props|column|lamp|gate|hearth|garland|bell|wreck|sleigh|flame|elves|window|aurora|moon|star/i;     // names of what the ice shows
  const KEYS = ['sky', 'facade', 'tree', 'mountains', 'props', 'lamps', 'gate', 'bells', 'wreck'];
  const tagWorld = (o) => { o.layers.enable(L_WORLD); };
  function takePicture() { face = 0; }
  function pictureStep() {
    const r = G.renderer; if (face < 0 || !r) return;
    if (face === 0) {
      let any = false;
      for (const k of KEYS) { const m = G[k], o = m && (m.object || m.group || m.mesh); if (o && o.isObject3D) { o.traverse(tagWorld); any = true; } }
      for (const o of G.scene.children) if (!o.isLight && o !== mesh && WORLD.test(o.name || '')) { o.traverse(tagWorld); any = true; }
      G.scene.traverse(tagLight);
      if (!any && !G.scene.userData.iceTest) { face = -1; wait = 2; return; }
      if (cube.coordinateSystem !== r.coordinateSystem) { cube.coordinateSystem = r.coordinateSystem; cube.updateCoordinateSystem(); }
      cube.updateMatrixWorld(true);
    }
    const f = FACES[face], old = r.getRenderTarget(), sh = r.shadowMap.autoUpdate, ac = r.autoClear;
    r.shadowMap.autoUpdate = false; r.autoClear = true;
    cubeRT.texture.generateMipmaps = face === FACES.length - 1;
    const him = G.boss?.group, you = G.player?.group; const hv = him?.visible, yv = you?.visible;
    if (him) him.visible = false; if (you) you.visible = false;
    try { r.setRenderTarget(cubeRT, f); r.render(G.scene, cube.children[f]); }
    finally { r.setRenderTarget(old); r.shadowMap.autoUpdate = sh; r.autoClear = ac; if (him) him.visible = hv; if (you) you.visible = yv; }
    if (++face >= FACES.length) { face = -1; U.uIceT.value.w = 1; }
  }

  // ---------------------------------------------------------------- what happens to it
  let heat = 0, heatTo = 0, heatV = 1, drift = 0, gust = 0.5;
  const setHeat = (h, sec = 1) => { heatTo = h; heatV = 1 / Math.max(0.01, sec); };
  const P = (e) => e?.pos || e;
  G.bus?.on('impact', (e) => { const p = P(e); if (!p) return; const w = e.power ?? 0.6; crack(p.x, p.z, Math.max(1.3, Math.min(5.5, (e.r || 2) * 1.25)), Math.min(1, 0.35 + w * 0.7)); });
  let stepN = 0;
  G.bus?.on('boss:step', (e) => { const p = P(e); if (p && on(p.x, p.z, -0.3)) crack(p.x, p.z, 0.75 + 0.5 * ((stepN++ * 7) % 5) / 5, 0.32 + 0.12 * (e.weight || 0)); });
  G.bus?.on('player:death', () => { const p = G.player; if (p?.pos && !G.practice) fell = { x: p.pos.x, z: p.pos.z, yaw: p.yaw || 0 }; });
  G.bus?.on('boss:phase', (e) => { if ((e?.n ?? 2) >= 2) { setHeat(1, 5); again = 6; } });
  G.bus?.on('boss:death', () => setHeat(0, 6));
  let dawn = -1;                           // morning: every lantern down there burns up once more, then they are free
  G.bus?.on('kill:dawn', () => { dawn = 0; });

  const tex = (f) => new Promise((ok) => loader.load(url(f), (t) => { t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; ok(t); }, undefined, () => { G.report?.('world/ice', new Error('missing ' + f)); ok(null); }));
  const drain = (n) => { for (let i = 0; i < n && queue.length; i++) { const q = queue.shift(); if (q.map || q.clear) drawStamp(q); } };

  return {
    object: mesh, crack, on, setHeat, addBody, takePicture, uniforms: U,
    hole(x, z, r, frozen = 0) { U.uIceHole.value.set(x - POND.x, z - POND.z, r, frozen); },
    call(v) { U.uIceCall.value.x = v; },
    get bodies() { return graves.length; },
    async init() {
      const [s, u, b, c] = await Promise.all(['ice_surf.webp', 'ice_under.webp', 'ice_bodies.webp', 'ice_crack.webp'].map(tex));
      if (s) { s.wrapS = s.wrapT = THREE.RepeatWrapping; s.anisotropy = 8; U.uIceSurf.value = s; }
      texUnder = u; texBodies = b; texCrack = c;
      queue.push({ to: crackRT, clear: true }); U.uIceCrack.value = crackRT.texture;
      if (u) { paintUnder(); U.uIceUnder.value = underRT.texture; }
      if (G.renderer) drain(99);
    },
    update(dt) {
      const t = U.uIceT.value; t.x += dt;
      const sp = Math.hypot(wind.x, wind.z) || 1; gust += ((0.35 + 0.65 * (wind.gust || 0)) - gust) * Math.min(1, dt * 1.5);
      const w = U.uIceWind.value; w.x += (wind.x / sp - w.x) * Math.min(1, dt * 0.15); w.y += (wind.z / sp - w.y) * Math.min(1, dt * 0.15);
      const l = Math.hypot(w.x, w.y) || 1; w.x /= l; w.y /= l; drift += dt * (0.8 + sp * 0.28); w.z = drift;
      if (heat !== heatTo) { const s = dt * heatV; heat = Math.abs(heatTo - heat) <= s ? heatTo : heat + Math.sign(heatTo - heat) * s; }
      t.y = heat;
      const b = G.boss?.pos, h = U.uIceHim.value; if (b) { h.x = b.x - POND.x; h.y = b.z - POND.z; } h.w = gust;
      if (dawn >= 0) {
        dawn += dt; U.uIceCall.value.x = Math.sin(Math.PI * Math.min(1, dawn / 8));
        if (dawn > 8) { dawn = -1; U.uIceCall.value.x = 0; if (!G.practice && graves.length) { graves = []; save(); paintUnder(); } }
      }
      const y = G.player?.pos, c = U.uIceCall.value; if (y) { c.y = y.x - POND.x; c.z = y.z - POND.z; }
      if (G.frame % 60 === 0) { const q = G.qualityCtl?.q?.tier || G.quality; U.uIceQ.value.set(q === 'low' ? 8 : q === 'medium' ? 12 : 20, q === 'low' ? 3 : q === 'medium' ? 4 : 6); }
      if (queue.length) drain(3);
      if (G.state !== 'boot') {
        if (wait > 0) { wait -= G.rdt; if (wait <= 0) takePicture(); }
        if (again > 0) { again -= G.rdt; if (again <= 0) takePicture(); }
        if (face >= 0 && G.frame % 5 === 0) pictureStep();
      }
    },
    late() { mirror(); },
    reset() {
      queue.push({ to: crackRT, clear: true }); nCracks = 0; stepN = 0;
      heat = heatTo = 0; again = 0; dawn = -1; U.uIceHole.value.set(0, 0, 0, 0); U.uIceCall.value.x = 0;
      if (fell) { addBody(fell.x, fell.z, fell.yaw); fell = null; }
    },
    state(now) { tagT = 1; if (now === 'title' || now === 'intro' || now === 'fight') { if (U.uIceT.value.w < 0.5 && face < 0) wait = 0.3; } },
  };
}
