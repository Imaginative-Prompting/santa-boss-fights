// @module key=bossDamage order=860
// What you did to him stays on him. Owner: damage states.
//  - every hit opens a cut exactly where the blade passed, stored in bind-pose space so it moves with his body
//  - blood runs down from it and dries; the cloth around it ripples from the blow
//  - in phase 2 the fire inside him shines out through the same cuts
//  - after you die he comes back with your cuts sewn shut; when he burns, the stitches give way
//  - scraps of coat, fur and gold buttons fly off and stay lying in the snow
//
// Materials: patchDamage(material, { kind }) chains onto any MeshStandardMaterial. All state lives in shared uniforms.
import * as THREE from 'three';
import { groundHeight } from '../world/terrain.js';
import { uniforms as SKIN } from './materials.js';

const MAX = 32;            // rows in the wound texture = bits in the mask each vertex hands down
const MAX_FRESH = 22;
const MAX_SEWN = 10;
const RIPS = 4;

const data = new Float32Array(MAX * 4 * 4);
const tex = new THREE.DataTexture(data, 4, MAX, THREE.RGBAFormat, THREE.FloatType);
tex.minFilter = tex.magFilter = THREE.NearestFilter;
tex.generateMipmaps = false;
tex.needsUpdate = true;

/** Shared by every patched material. */
export const damageUniforms = {
  uDmgTex: { value: tex },
  uDmgN: { value: 0 },
  uDmgTime: { value: 0 },
  uDmgHeat: { value: 0 },     // 0 cold, 1 burning inside (phase 2)
  uDmgRip: { value: Array.from({ length: RIPS }, () => new THREE.Vector4(0, -99, 0, 0)) },   // bind xyz, amplitude (m)
  uDmgRipT: { value: new THREE.Vector4(-99, -99, -99, -99) },
};
const U = damageUniforms;

export const DAMAGE_VERT_PARS = /* glsl */`
varying vec3 vDmgP;
flat varying uint vDmgMask;
uniform highp sampler2D uDmgTex;
uniform int uDmgN;
uniform float uDmgTime;
// One bit per cut within reach of this vertex: a pixel then only looks at those (mostly none, rarely more than three).
uint dmgNear(vec3 p){
  uint m = 0u;
  for (int i = 0; i < uDmgN; i++) {
    vec4 A = texelFetch(uDmgTex, ivec2(0, i), 0);
    vec3 q = p - A.xyz; float r = A.w + 0.74;
    if (dot(q, q) < r * r) m |= 1u << uint(i);
  }
  return m;
}
uniform vec4 uDmgRip[${RIPS}];
uniform vec4 uDmgRipT;
float dmgRipple(vec3 p){
  float s = 0.0;
  for (int i = 0; i < ${RIPS}; i++) {
    float t = uDmgTime - uDmgRipT[i];
    if (t < 0.0 || t > 0.9) continue;
    float r = distance(p, uDmgRip[i].xyz);
    if (r > 1.3) continue;
    float dent = exp(-r * r * 16.0) * cos(t * 26.0) * exp(-t * 7.5);
    float wave = sin((r - t * 3.4) * 19.0) * exp(-r * 2.6) * exp(-t * 5.0) * smoothstep(0.0, 0.05, t) * 0.42;
    s += uDmgRip[i].w * (wave - dent);
  }
  return s;
}
`;

export const DAMAGE_FRAG_PARS = /* glsl */`
varying vec3 vDmgP;
flat varying uint vDmgMask;
uniform highp sampler2D uDmgTex;
uniform int uDmgN;
uniform float uDmgTime;
uniform float uDmgHeat;
float dmgCut = 0.0, dmgRim = 0.0, dmgWet = 0.0, dmgStain = 0.0, dmgHot = 0.0, dmgFlash = 0.0;
float dmgGlow = 0.0, dmgDeep = 1.0, dmgThread = 0.0, dmgStripe = 0.0, dmgChar = 0.0, dmgHeight = 0.0, dmgDry = 0.0;
float dmgHash(float n){ return fract(sin(n * 127.1 + 3.7) * 43758.5453); }
float dmgHash3(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float dmgNoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dmgHash3(i), dmgHash3(i + vec3(1,0,0)), f.x), mix(dmgHash3(i + vec3(0,1,0)), dmgHash3(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(dmgHash3(i + vec3(0,0,1)), dmgHash3(i + vec3(1,0,1)), f.x), mix(dmgHash3(i + vec3(0,1,1)), dmgHash3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void dmgEval(vec3 P){
  uint left = vDmgMask;
  if (left == 0u) return;
  float nz = -1.0, nl = 0.0;
  for (int i = 0; i < 32 && left != 0u; i++, left >>= 1) {
    if ((left & 1u) == 0u) continue;
    vec4 A = texelFetch(uDmgTex, ivec2(0, i), 0);            // centre, half length
    vec3 q = P - A.xyz;
    float L = A.w, reach = L + 0.62;
    if (dot(q, q) > reach * reach) continue;
    vec4 B = texelFetch(uDmgTex, ivec2(1, i), 0);            // normal of the blade's plane, half width
    vec4 C = texelFetch(uDmgTex, ivec2(2, i), 0);            // surface normal, time of the hit
    vec4 D = texelFetch(uDmgTex, ivec2(3, i), 0);            // 1 sewn, or minus the time of the last blow; seed; strength; bend
    if (dot(q, C.xyz) < -0.34) continue;                     // other side of the body
    if (nz < 0.0) { nz = dmgNoise(P * 46.0); nl = dmgNoise(P * 11.0 + 3.1); }
    float age = uDmgTime - C.w;
    vec3 T = cross(B.xyz, C.xyz);
    float al = dot(q, T), a = al / L;
    float raw = dot(q, B.xyz) + D.w * al * al;
    float inside = step(abs(a), 1.0);
    if (D.x < 0.5) {
      // open cut
      float open = smoothstep(0.0, 0.06, age - (a * 0.5 + 0.5) * 0.05);
      float side = step(0.0, raw * (B.y < 0.0 ? 1.0 : -1.0));                       // the lower flap hangs open
      float fib = dmgNoise(vec3(al * 125.0 + D.y * 50.0, raw * 21.0, D.y * 7.0));    // threads lie across the cut
      float d = abs(raw + (nl - 0.5) * 0.046 + (nz - 0.5) * 0.016) + (fib - 0.5) * 0.015 * min(1.0, B.w * 60.0);
      float w = max(1e-4, B.w * pow(max(0.0, 1.0 - a * a), 0.7) * open * (0.65 + 0.7 * nl));
      float cut = smoothstep(w, w * 0.5, d) * inside * open;
      float rim = smoothstep(w + 0.006 + fib * 0.026, w * 0.85, d) * (1.0 - cut) * inside * open * mix(0.22, 1.0, side) * smoothstep(1.0, 0.7, abs(a));
      float soak = smoothstep(w + 0.030 + 0.075 * nl * min(1.0, age * 0.7 + 0.25), w * 0.8, d) * smoothstep(1.08, 0.86, abs(a)) * open;
      dmgCut = max(dmgCut, cut);
      if (cut > 0.0) dmgDeep = mix(1.0, 0.25, smoothstep(-0.2, 0.9, raw * (B.y < 0.0 ? -1.0 : 1.0) / max(w, 0.001)));
      dmgRim = max(dmgRim, rim * (0.30 + 0.85 * smoothstep(0.42, 0.80, fib)));
      dmgHeight += (rim * 0.6 - cut * 0.8) * 0.0055;
      dmgFlash = max(dmgFlash, (cut * 1.0 + soak * 0.18) * exp(-max(0.0, uDmgTime + D.x) * 13.0) * D.z);
      // blood finds its way down
      vec3 G = vec3(0.0, -1.0, 0.0) + C.xyz * C.y;
      float gl = length(G);
      float drip = 0.0;
      if (gl > 0.25) {
        G /= gl;
        vec3 H = cross(C.xyz, G);
        float u = dot(q, H) + sin(dot(q, G) * 23.0 + D.y * 40.0) * 0.006, v = dot(q, G);
        float tu = dot(T, H), tv = dot(T, G);
        const float CW = 0.052;
        float cell = floor(u / CW + D.y * 17.0);
        float uc = (cell + 0.5 - D.y * 17.0) * CW;
        float r1 = dmgHash(cell + D.y * 91.0), r2 = dmgHash(cell * 3.1 + D.y * 57.0);
        float off = u - uc + (r2 - 0.5) * CW * 0.5;
        float v0 = abs(tu) > 0.25 ? clamp(uc / tu, -L, L) * tv : L * abs(tv) * 0.7;
        float len = r1 * r1 * 0.58 * D.z * (1.0 - exp(-age * (0.35 + r2)));
        float dv = v - v0;
        float wd = mix(0.0050, 0.0105, r2);
        float bead = exp(-pow(abs((dv - len + 0.016) / 0.017), 2.0));
        wd *= 0.8 + 0.75 * bead;
        float ds = length(vec2(off, max(dv - len + wd, 0.0)));
        drip = smoothstep(wd, wd * 0.5, ds) * step(0.0, dv) * step(abs(uc), L * max(abs(tu), 0.10) * 0.86) * step(0.25, r1);
      }
      float wet = max(max(soak * 0.85, drip), cut);
      dmgStain = max(dmgStain, wet);
      dmgWet = max(dmgWet, wet * exp(-age * 0.045));
      dmgDry = max(dmgDry, wet * (1.0 - exp(-age * 0.03)));
      dmgChar = max(dmgChar, max(smoothstep(w + 0.105 + 0.07 * nl, w, d) * smoothstep(1.2, 0.9, abs(a)), drip * 0.7));
      float past = max(abs(al) - L * 0.94, 0.0), dd = length(vec2(max(d - w, 0.0), past));
      float near = exp(-dd * 46.0) * (0.30 + 0.70 * pow(max(0.0, 1.0 - a * a), 0.5));
      float speck = smoothstep(0.80, 0.88, dmgNoise(P * 92.0 + vec3(0.0, uDmgTime * 0.5, D.y * 9.0))) * exp(-dd * 20.0);
      dmgHot = max(dmgHot, cut * (0.42 + 0.58 * smoothstep(0.0, 0.024, w - d)));
      dmgGlow = max(dmgGlow, max(near * 0.55, speck) * open);
    } else {
      // sewn shut: a puckered seam and slanted candy-twist thread. Phase 2 burns the thread and the seam opens.
      float d = raw + (nl - 0.5) * 0.022;
      float ad = abs(d);
      float torn = abs(raw + (nl - 0.5) * 0.046 + (nz - 0.5) * 0.018) + (dmgNoise(vec3(al * 125.0 + D.y * 50.0, raw * 21.0, D.y * 7.0)) - 0.5) * 0.016;
      const float SP = 0.080;
      float sx = al + d * 0.42;
      float id = floor(sx / SP + 0.5);
      float fx = sx - id * SP;
      float burnt = smoothstep(0.0, 0.16, uDmgHeat - 0.15 - 0.7 * dmgHash(id + D.y * 31.0));
      float sd = length(vec2(fx, max(ad - 0.044, 0.0)));
      float live = step(abs(id * SP), L * 0.92) * (1.0 - burnt);
      float th = smoothstep(0.0145, 0.0105, sd) * live;
      float seam = smoothstep(0.013, 0.003, ad) * inside;
      float w = max(1e-4, B.w * 0.70 * pow(max(0.0, 1.0 - a * a), 0.7) * smoothstep(0.25, 1.0, uDmgHeat) * (0.5 + 0.9 * nl));
      float cut = smoothstep(w, w * 0.45, torn) * inside * step(0.002, w);
      dmgThread = max(dmgThread, th);
      if (th > 0.0) dmgStripe = step(0.52, fract((d * 1.4 + fx) / 0.032));
      dmgCut = max(dmgCut, max(cut, seam * 0.8));
      dmgHot = max(dmgHot, cut * (0.42 + 0.58 * smoothstep(0.0, 0.022, w - torn)));
      dmgGlow = max(dmgGlow, exp(-length(vec2(max(ad - w, 0.0), max(abs(al) - L * 0.9, 0.0))) * 55.0) * 0.42 * smoothstep(0.3, 1.0, uDmgHeat));
      dmgChar = max(dmgChar, smoothstep(w + 0.08 + 0.05 * nl, w, ad) * smoothstep(1.15, 0.9, abs(a)));
      dmgHeight += th * 0.010 - exp(-ad * 42.0) * 0.010 * smoothstep(1.1, 0.9, abs(a)) * (1.0 - th);
    }
  }
}
`;

// inside of the cut, torn edge, blood on it, [how much blood shows, how wet it is]
const LOOK = {
  cloth:   [0x1c0306, 0xd2bf9c, 0x240407, 0.88, 0.30],
  fur:     [0x2a0507, 0x7d4a44, 0x5e0a10, 0.92, 0.45],
  skin:    [0x3a0508, 0x8a3a34, 0x5e0a10, 0.88, 0.24],
  leather: [0x140405, 0x5a4636, 0x2a0508, 0.70, 0.25],
  hard:    [0x140405, 0x5a4636, 0x3a060a, 0.55, 0.30],
};
const KINDS = Object.keys(LOOK);
const glVec = (hex) => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(5)}, ${c.g.toFixed(5)}, ${c.b.toFixed(5)})`; };
const table = (name, i) => `const vec3 ${name}[5] = vec3[5](${KINDS.map((k) => glVec(LOOK[k][i])).join(', ')});`;
const LOOK_GLSL = `${table('DMG_IN', 0)}\n${table('DMG_RIM', 1)}\n${table('DMG_BLOOD', 2)}
const vec2 DMG_K[5] = vec2[5](${KINDS.map((k) => `vec2(${LOOK[k][3].toFixed(3)}, ${LOOK[k][4].toFixed(3)})`).join(', ')});
int dmgKind(){
  #ifdef B_UBER
    int p = vBPat;
    if (p == 5 || p == 12) return 1;
    if (p == 6) return 2;
    if (p == 2) return 3;
    if (p == 3 || p == 4 || p == 7 || p == 8 || p == 9 || p == 14 || p == 15) return 4;
    return 0;
  #else
    return DMG_KIND;
  #endif
}`;

/**
 * Let a MeshStandard/PhysicalMaterial show the cuts. Safe to call more than once and with other onBeforeCompile hooks.
 * kind: 'cloth' | 'fur' | 'skin' | 'leather'.  rest: name of a vec3 attribute with bind-pose positions, for meshes whose
 * `position` is moved on the CPU (cloth).
 */
export function patchDamage(material, { kind = 'cloth', rest = null, ripple = true } = {}) {
  if (!material || material.userData.dmg) return material;
  if (!(material.isMeshStandardMaterial)) return material;
  const ki = Math.max(0, KINDS.indexOf(kind));
  material.userData.dmg = { kind };
  const before = material.onBeforeCompile;
  const keyBefore = material.customProgramCacheKey ? material.customProgramCacheKey.bind(material) : () => '';
  material.onBeforeCompile = function (shader, renderer) {
    if (before) before.call(this, shader, renderer);
    Object.assign(shader.uniforms, U);
    const put = (src, chunk, add, first = false) => {
      const tag = `#include <${chunk}>`;
      return src.includes(tag) ? src.replace(tag, () => (first ? add + '\n' + tag : tag + '\n' + add)) : src;
    };
    let v = shader.vertexShader, f = shader.fragmentShader;
    const declared = rest && new RegExp(`(attribute|in)\\s+vec3[^;]*\\b${rest}\\b`).test(v);
    v = v.replace('void main() {', () => `${rest && !declared ? `attribute vec3 ${rest};` : ''}\n${DAMAGE_VERT_PARS}\nvoid main() {`);
    v = put(v, 'beginnormal_vertex', 'vec3 dmgN0 = objectNormal;');
    v = put(v, 'begin_vertex', `vDmgP = ${rest || 'position'};\nvDmgMask = dmgNear(vDmgP);\n${ripple ? 'transformed += dmgN0 * dmgRipple(vDmgP);' : ''}`);
    if (!v.includes('vec3 dmgN0')) v = v.replace('dmgN0 *', 'normal *');
    f = f.replace('void main() {', () => `#define DMG_KIND ${ki}\n${DAMAGE_FRAG_PARS}\n${LOOK_GLSL}\nvoid main() {`);
    f = put(f, 'color_fragment', /* glsl */`
      dmgEval(vDmgP);
      int dK = dmgKind();
      if (dK == 4) { dmgCut = dmgRim = dmgHot = dmgThread = dmgHeight = 0.0; dmgGlow *= 0.3; dmgChar *= 0.4; }
      if (vDmgMask != 0u) {
        vec3 c = diffuseColor.rgb;
        vec3 blood = mix(DMG_BLOOD[dK], DMG_BLOOD[dK] * vec3(0.62, 0.50, 0.42), clamp(dmgDry * 1.5, 0.0, 1.0));
        c = mix(c, blood, dmgStain * DMG_K[dK].x * (1.0 - 0.75 * uDmgHeat));
        c = mix(c, vec3(0.010, 0.008, 0.007), dmgChar * uDmgHeat * 0.93);
        c = mix(c, DMG_RIM[dK], dmgRim * (1.0 - 0.9 * uDmgHeat));
        c = mix(c, DMG_IN[dK] * dmgDeep, dmgCut * (1.0 - dmgThread));
        c = mix(c, mix(vec3(0.86, 0.80, 0.66), vec3(0.42, 0.025, 0.04), dmgStripe), dmgThread);
        diffuseColor.rgb = c;
      }`);
    f = put(f, 'roughnessmap_fragment', 'roughnessFactor = mix(roughnessFactor, DMG_K[dK].y, dmgWet * (1.0 - 0.7 * dmgCut) * (1.0 - uDmgHeat));');
    f = put(f, 'metalnessmap_fragment', 'metalnessFactor *= 1.0 - max(dmgCut, max(dmgThread, dmgStain * 0.6));');
    f = put(f, 'normal_fragment_maps', /* glsl */`
      {
        // slopes are taken outside of any branch: derivatives inside one are undefined
        vec3 dpx = dFdx(-vViewPosition), dpy = dFdy(-vViewPosition);
        float hx = clamp(dFdx(dmgHeight), -0.004, 0.004), hy = clamp(dFdy(dmgHeight), -0.004, 0.004);
        if (hx != 0.0 || hy != 0.0) {
          vec3 r1 = cross(dpy, normal), r2 = cross(normal, dpx);
          float det = dot(dpx, r1);
          normal = normalize(max(abs(det), 1e-10) * normal - sign(det) * (hx * r1 + hy * r2));
        }
      }`);
    f = put(f, 'emissivemap_fragment', /* glsl */`
      if (dmgHot + dmgGlow + dmgFlash + dmgThread + dmgRim > 0.0) {
        float fl = 0.62 + 0.55 * dmgNoise(vDmgP * 13.0 - vec3(0.0, uDmgTime * 1.7, 0.0));
        float hh = dmgHot * fl;
        vec3 fire = mix(vec3(1.0, 0.105, 0.012), vec3(1.0, 0.40, 0.085), smoothstep(0.35, 0.95, hh));
        totalEmissiveRadiance += fire * hh * uDmgHeat * (1.5 + 2.6 * smoothstep(0.55, 1.05, hh));
        totalEmissiveRadiance += vec3(1.0, 0.145, 0.013) * dmgGlow * fl * uDmgHeat * 1.05;
        totalEmissiveRadiance += vec3(1.0, 0.66, 0.40) * dmgFlash * 7.0;
        totalEmissiveRadiance += (diffuseColor.rgb * vec3(0.75, 0.85, 1.0)) * (dmgThread * 0.24 + dmgRim * 0.13 * (1.0 - uDmgHeat));   // pale things hold the moonlight
      }`);
    shader.vertexShader = v; shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => `${keyBefore()}|dmg:${rest || ''}:${ripple ? 1 : 0}:${ki}`;
  material.needsUpdate = true;
  return material;
}

// ---------------------------------------------------------------------------------------------------------------
// Wounds
const fresh = [];          // { c, n, s, L, W, t, seed, str }
const sewn = [];
let writeAt = 0;

function writeRow(i, w, isSewn) {
  const o = i * 16;
  data[o] = w.c.x; data[o + 1] = w.c.y; data[o + 2] = w.c.z; data[o + 3] = w.L;
  data[o + 4] = w.n.x; data[o + 5] = w.n.y; data[o + 6] = w.n.z; data[o + 7] = w.W;
  data[o + 8] = w.s.x; data[o + 9] = w.s.y; data[o + 10] = w.s.z; data[o + 11] = w.t;
  data[o + 12] = isSewn ? 1 : -Math.max(0, w.hit ?? w.t); data[o + 13] = w.seed; data[o + 14] = w.str; data[o + 15] = w.bend || 0;
}
function upload() {
  let i = 0;
  for (const w of fresh) writeRow(i++, w, false);
  for (const w of sewn) writeRow(i++, w, true);
  U.uDmgN.value = i;
  tex.needsUpdate = true;
}

// ---------------------------------------------------------------------------------------------------------------
// From a point in the world to a point on his resting body
const targets = [];        // { mesh, skinned, pos, nor, si, sw, rest, idx: Uint32Array(sample vertices), w }

/** Tell the wound finder about a mesh he can be cut on. Called by itself for every patched mesh under G.boss.group. */
export function addTarget(mesh, { rest = null, weight = 0 } = {}) {
  if (!mesh || targets.some((t) => t.mesh === mesh)) return;
  const g = mesh.geometry, pos = g.attributes.position;
  if (!pos) return;
  const skinned = !!mesh.isSkinnedMesh && !!g.attributes.skinIndex;
  const step = Math.max(1, Math.ceil(pos.count / 2600));
  const idx = new Uint32Array(Math.ceil(pos.count / step));
  for (let i = 0, k = 0; k < idx.length; i += step, k++) idx[k] = Math.min(i, pos.count - 1);
  targets.push({ mesh, skinned, pos, nor: g.attributes.normal, si: g.attributes.skinIndex, sw: g.attributes.skinWeight, rest: rest ? g.attributes[rest] : null, idx, weight });
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _n = new THREE.Vector3(), _m = new THREE.Matrix4(), _b = new THREE.Matrix4();
const _q = new THREE.Vector3(), _vel = new THREE.Vector3(), _blade = new THREE.Vector3(), _to = new THREE.Vector3();
const _skin = new THREE.Matrix4();

function skinMatrix(t, i, out) {
  const e = out.elements; e.fill(0);
  const sk = t.mesh.skeleton, bones = sk.bones, inv = sk.boneInverses;
  for (let k = 0; k < 4; k++) {
    const w = t.sw.getComponent(i, k);
    if (w <= 0) continue;
    const bi = t.si.getComponent(i, k);
    if (!bones[bi]) continue;
    _b.multiplyMatrices(bones[bi].matrixWorld, inv[bi]);
    const s = _b.elements;
    for (let j = 0; j < 16; j++) e[j] += s[j] * w;
  }
  return out.multiply(t.mesh.bindMatrix);
}

const found = { t: null, i: -1, m: new THREE.Matrix4(), world: new THREE.Vector3(), bind: new THREE.Vector3(), nBind: new THREE.Vector3(), nWorld: new THREE.Vector3(), d: 0 };
const _from = new THREE.Vector3();
function locate(at, from, frame) {
  // look from half a metre outside, on the player's side: that finds the outermost layer (coat before leg)
  const point = _from.copy(from).setY(Math.max(from.y + 1.0, Math.min(at.y, from.y + 1.9))).sub(at);
  point.setLength(Math.min(0.5, point.length() * 0.6)).add(at);
  let best = Infinity;
  found.t = null;
  for (const t of targets) {
    if (!t.mesh.visible) continue;
    const skel = t.skinned ? t.mesh.skeleton : null;
    const bm = skel && skel.boneMatrices;
    const mw = t.mesh.matrixWorld;
    for (let k = 0; k < t.idx.length; k++) {
      const i = t.idx[k];
      _v.fromBufferAttribute(t.pos, i);
      if (skel) {
        // the bone matrices of the last drawn frame are good enough to choose a vertex
        _v.applyMatrix4(t.mesh.bindMatrix);
        const x = _v.x, y = _v.y, z = _v.z;
        let X = 0, Y = 0, Z = 0;
        for (let j = 0; j < 4; j++) {
          const w = t.sw.getComponent(i, j);
          if (w <= 0) continue;
          const o = t.si.getComponent(i, j) * 16;
          X += w * (bm[o] * x + bm[o + 4] * y + bm[o + 8] * z + bm[o + 12]);
          Y += w * (bm[o + 1] * x + bm[o + 5] * y + bm[o + 9] * z + bm[o + 13]);
          Z += w * (bm[o + 2] * x + bm[o + 6] * y + bm[o + 10] * z + bm[o + 14]);
        }
        _w.set(X, Y, Z);
      } else _w.copy(_v).applyMatrix4(mw);
      let d = _w.distanceToSquared(point) + t.weight;
      if (d >= best) continue;
      best = d; found.t = t; found.i = i; found.world.copy(_w);
    }
  }
  if (!found.t) return null;
  const { t, i } = found;
  if (t.skinned) skinMatrix(t, i, found.m); else found.m.copy(t.rest && frame ? frame : t.mesh.matrixWorld);
  found.bind.fromBufferAttribute(t.rest || t.pos, i);
  if (t.nor) found.nBind.fromBufferAttribute(t.nor, i).normalize(); else found.nBind.set(0, 0, 1);
  found.nWorld.copy(found.nBind).transformDirection(found.m);
  if (t.rest) {
    // cloth: `normal` belongs to the moving sheet; at rest it hangs round him like a bell
    if (t.nor) found.nWorld.copy(found.nBind); else found.nWorld.copy(found.world).sub(from).setY(0).normalize().negate();
    if (found.nWorld.dot(_to.copy(from).sub(found.world)) < 0) found.nWorld.negate();
    found.nBind.set(found.bind.x, 0.12, found.bind.z).normalize();
  }
  found.d = Math.sqrt(best);
  return found;
}

// ---------------------------------------------------------------------------------------------------------------
export default function create(G) {
  let clock = 0;           // sim time for the shader; never jumps back within a fight
  let seenAt = -1; const seen = new THREE.Vector3();
  let heatTo = 0, ripAt = 0, swingAt = 0, late = 0;
  const lastTip = new THREE.Vector3(), lastBase = new THREE.Vector3(), tipVel = new THREE.Vector3(), bladeDir = new THREE.Vector3(0, 1, 0);
  let hasTip = false, step = 1 / 60;
  const patched = new Set();

  const scraps = createScraps(G);

  /** Find his meshes and give them the wound shader. Runs while loading, before shaders are compiled. */
  function adopt() {
    const root = G.boss && (G.boss.group || G.boss.object);
    if (!root) return 0;
    root.traverse((o) => {
      if (!o.isMesh || patched.has(o) || o.userData.noDamage) return;
      const tag = `${o.name} ${(Array.isArray(o.material) ? o.material : [o.material]).map((m) => m && m.name).join(' ')}`.toLowerCase();
      if (/crozier|sack|eye|tooth|antler|coal|bell|lantern|candy|iron|gold|shell|glow|trail|scrap|button|breath|lid|p2form|flame|smoke/.test(tag)) return;
      const at = o.geometry.attributes, rest = at.aRest ? 'aRest' : at.restPosition ? 'restPosition' : null;
      if (!o.isSkinnedMesh && !rest) return;
      const kind = /fur|beard|trim|hair/.test(tag) ? 'fur' : /skin|head|face|hand/.test(tag) ? 'skin' : /leather|boot|belt|glove/.test(tag) ? 'leather' : 'cloth';
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) patchDamage(m, { kind, rest });
      patched.add(o);
      if (!/lining/.test(tag)) addTarget(o, { rest, weight: kind === 'cloth' ? 0 : 0.004 });   // the lining is the same sheet again
    });
    return patched.size;
  }

  function ripple(c, amp) {
    U.uDmgRip.value[ripAt].set(c.x, c.y, c.z, Math.min(0.12, amp));
    U.uDmgRipT.value.setComponent(ripAt, clock);
    ripAt = (ripAt + 1) % RIPS;
  }

  function wound({ pos, dir, dmg = 20, heavy = false, crit = false, part }) {
    const p = G.player, b = G.boss;
    if (!pos || !targets.length || part === 'sack') return null;
    const from = (p && p.pos) || _q.set(0, 0, 0);
    const hit = seenAt === clock && seen.distanceToSquared(pos) < 1e-8 ? found : locate(pos, from, G.bossBody?.bones?.hips?.matrixWorld);
    seenAt = -1;
    if (!hit) return null;

    // the plane the blade swept through: along the blade and along its motion
    _vel.copy(tipVel);
    if (_vel.lengthSq() < 4 && dir) _vel.set(dir.x || 0, dir.y || 0, dir.z || 0);
    _blade.copy(bladeDir);
    let ok = _vel.lengthSq() > 1e-4;
    if (ok) { _n.crossVectors(_blade, _vel.normalize()); ok = _n.lengthSq() > 0.02; }
    if (!ok) _n.set((swingAt % 2 ? 1 : -1) * 0.62, 0.75, 0.1);
    _n.normalize();
    // a cut that runs straight into him leaves no line: bend it to the nearest slash across the surface
    const s = hit.nWorld;
    _n.addScaledVector(s, -_n.dot(s));
    if (_n.lengthSq() < 0.05) _n.set(0.55, 0.8, 0).addScaledVector(s, -(0.55 * s.x + 0.8 * s.y));
    _n.normalize();
    // no two cuts quite alike
    _n.applyAxisAngle(s, (Math.random() - 0.5) * 0.5);

    // world → resting body: plane normals go through the transpose
    const e = hit.m.elements;
    const nb = new THREE.Vector3(e[0] * _n.x + e[1] * _n.y + e[2] * _n.z, e[4] * _n.x + e[5] * _n.y + e[6] * _n.z, e[8] * _n.x + e[9] * _n.y + e[10] * _n.z);
    const sb = hit.nBind.clone();
    nb.addScaledVector(sb, -nb.dot(sb)).normalize();

    const big = crit ? 1.6 : heavy ? 1.28 : 1;
    const w = {
      c: hit.bind.clone(), n: nb, s: sb,
      L: Math.min(0.50, (0.135 + dmg * 0.0046) * (0.8 + Math.random() * 0.45)), bend: (Math.random() < 0.5 ? -1 : 1) * (0.12 + Math.random() * 0.42),
      W: (0.013 + Math.min(0.022, dmg * 0.00034)) * big,
      t: clock, seed: Math.random(), str: Math.min(1.5, 0.75 + dmg * 0.008),
    };
    // Striking the same place again opens the old cut wider instead of piling lines on one spot.
    let near = null, nd = 0.13;
    for (const o of fresh) { const d = o.c.distanceTo(w.c); if (d < nd && Math.abs(o.n.dot(w.n)) > 0.75) { nd = d; near = o; } }
    if (near) {
      near.L = Math.min(0.58, Math.max(near.L, w.L) * 1.12);
      near.W = Math.min(0.052, near.W * 1.28);
      near.str = Math.min(1.7, near.str + 0.2);
      near.hit = clock;                       // it flashes again; the blood that already ran stays
    } else {
      if (fresh.length >= MAX_FRESH) {
        let k = 0;
        for (let i = 1; i < fresh.length; i++) if (fresh[i].L * fresh[i].W * (1 + fresh[i].t * 0.004) < fresh[k].L * fresh[k].W * (1 + fresh[k].t * 0.004)) k = i;
        fresh.splice(k, 1);
      }
      fresh.push(w);
    }
    upload();

    ripple(w.c, (0.035 + dmg * 0.0009) * (heavy || crit ? 1.35 : 1));
    return { world: hit.world, normal: hit.nWorld, wound: near || w };
  }

  function sew() {
    // his elves mend the coat: your biggest cuts become seams
    const all = fresh.concat(sewn);
    all.sort((a, b) => b.L * b.W - a.L * a.W);
    sewn.length = 0;
    for (const w of all) {
      if (sewn.length >= MAX_SEWN) break;
      if (sewn.some((o) => o.c.distanceTo(w.c) < 0.16)) continue;
      w.t = -999; w.L = Math.max(0.15, w.L * 0.9);
      sewn.push(w);
    }
    fresh.length = 0;
    remember();
  }

  // the coat is still mended when you come back tomorrow
  const KEY = 'longestnight.seams', r3 = (x) => Math.round(x * 1000) / 1000;
  function remember() {
    if (G.practice) return;
    try { localStorage.setItem(KEY, JSON.stringify(sewn.map((w) => [...w.c.toArray(), ...w.n.toArray(), ...w.s.toArray(), w.L, w.W, w.seed, w.bend || 0].map(r3)))); } catch { /* private window */ }
  }
  function recall() {
    fresh.length = sewn.length = 0;
    try {
      for (const a of JSON.parse(localStorage.getItem(KEY) || '[]')) {
        if (sewn.length >= MAX_SEWN || !Array.isArray(a) || a.length !== 13 || !a.every(Number.isFinite)) continue;
        sewn.push({ c: new THREE.Vector3(a[0], a[1], a[2]), n: new THREE.Vector3(a[3], a[4], a[5]).normalize(), s: new THREE.Vector3(a[6], a[7], a[8]).normalize(), L: a[9], W: a[10], seed: a[11], bend: a[12], t: -999, str: 1 });
      }
    } catch { /* nothing kept */ }
  }
  recall();
  upload();

  // Your old cuts were sewn up overnight. Strike one of those seams and it tears open again.
  let ripped = null, opened = 0, dreamt = false;
  function openSeam(pos) {
    ripped = null;
    if (!sewn.length || !pos || !targets.length) return false;
    const hit = locate(pos, G.player?.pos || _q.set(0, 0, 0), G.bossBody?.bones?.hips?.matrixWorld);
    if (!hit) return false;
    seen.copy(pos); seenAt = clock;                 // the cut that follows in this same tick need not search again
    let bi = -1, bd = 0.34;
    for (let i = 0; i < sewn.length; i++) {
      const w = sewn[i];
      _v.copy(hit.bind).sub(w.c);
      if (_v.dot(w.s) < -0.4) continue;
      _w.crossVectors(w.n, w.s);
      const d = _v.addScaledVector(_w, -Math.max(-w.L, Math.min(w.L, _v.dot(_w)))).length();
      if (d < bd) { bd = d; bi = i; }
    }
    if (bi < 0) return false;
    const w = sewn.splice(bi, 1)[0];
    w.L = Math.min(0.58, w.L * 1.12); w.W = Math.min(0.05, Math.max(0.022, w.W * 1.5)); w.str = 1.5; w.t = w.hit = clock;
    if (fresh.length >= MAX_FRESH) fresh.shift();
    fresh.push(w);
    ripped = { wound: w, world: hit.world.clone(), normal: hit.nWorld.clone() };
    opened++;
    return true;
  }

  let hpSeen = 1;
  const api = {
    /** combat: ask before the damage is counted. True once per seam: that blow lands in an old wound. */
    openSeam,
    patch: patchDamage, uniforms: U, addTarget, adopt,
    /** Tests: force the fire in the cuts. */
    heat(k) { heatTo = k; },
    /** 0..1, how battered he is; how many seams from earlier nights he wears. For anyone who wants to react to it. */
    get level() { return 1 - hpSeen; },
    get cuts() { return fresh.length; },
    get seams() { return sewn.length; },
    wound,

    async init() { adopt(); },

    fixed(dt) {
      step = dt || 1 / 60;
      clock += dt;
      const sw = G.player && G.player.sword;
      if (sw && sw.tip && sw.base) {
        if (hasTip) { _v.copy(sw.tip).sub(lastTip).divideScalar(step); if (_v.lengthSq() > 1) tipVel.lerp(_v, 0.7); else tipVel.multiplyScalar(0.8); }
        lastTip.copy(sw.tip); lastBase.copy(sw.base); hasTip = true;
        bladeDir.copy(sw.tip).sub(sw.base).normalize();
      }
      const b = G.boss;
      if (b && b.maxHp) hpSeen = Math.max(0, b.hp / b.maxHp);
      scraps.fixed(step);
    },

    update(dt) {
      U.uDmgTime.value = clock;
      const r = Math.min(0.05, G.rdt || 0.016);
      const h = U.uDmgHeat, ember = SKIN.uBEmber.value, want = Math.max(heatTo, Math.min(1, Math.max(0, (ember - 0.04) / 0.5)));
      h.value += Math.max(-r * 3, Math.min(r * 0.8, want - h.value));
      const wear = SKIN.uBDamage, w = Math.min(0.9, (1 - hpSeen) * 1.05);
      if (wear.value < w) wear.value = Math.min(w, wear.value + r * 0.25);
      if (patched.size < 2 && G.state === 'title' && (late -= r) < 0) { late = 0.7; adopt(); }
      scraps.update(dt);
    },

    reset() {
      if (dreamt) recall(); else if (fresh.length) sew();     // practice is a dream: he wakes up as he was
      dreamt = false;
      heatTo = 0; U.uDmgHeat.value = 0; hpSeen = 1; hasTip = false; ripped = null; opened = 0;
      for (let i = 0; i < RIPS; i++) U.uDmgRipT.value.setComponent(i, -99);
      upload();
      scraps.reset();
    },

    state(now) {
      // a new night after a victory or from the title: he has never met you
      if (now === 'won') { api._beaten = true; }
      if (now === 'title' && api._beaten) { api._beaten = false; fresh.length = 0; sewn.length = 0; remember(); upload(); }
      if (now === 'title' && !patched.size) adopt();
    },
  };

  const lost = { buttons: 0 };
  G.bus.on('boss:hurt', (e) => {
    if (!e || !e.pos) return;
    swingAt++;
    if (G.practice) dreamt = true;
    const seam = ripped; ripped = null;
    if (seam) {
      upload(); ripple(seam.wound.c, 0.10);
      scraps.burst(seam.world, seam.normal, 9, 3); scraps.burst(seam.world, seam.normal, 5, 0); scraps.burst(seam.world, seam.normal, 3, 1);
      G.audio?.play?.('riposteRip', { pos: seam.world, gain: 0.8, rate: 1.12 });
      G.bus.emit('seam:open', { pos: seam.world, left: sewn.length, count: opened });
      if (opened === 1) G.list?.note?.('oldseam');
      return;
    }
    const r = wound(e);
    const at = r ? r.world : e.pos, nrm = r ? r.normal : null;
    const big = e.heavy || e.crit || (e.dmg || 0) > 40;
    SKIN.uBSnow.value = Math.max(0.1, SKIN.uBSnow.value - (big ? 0.07 : 0.03));   // every blow shakes snow off him
    scraps.burst(at, nrm, big ? 5 : 2, 0);
    scraps.burst(at, nrm, big ? 5 : 2, 1);
    // buttons go one by one, on big blows only
    if (big && lost.buttons < 6 && Math.random() < 0.6) { lost.buttons++; scraps.burst(at, nrm, 1, 2); }
  });
  G.bus.on('boss:stagger', () => { const b = G.boss; if (b && b.lockPoint) { scraps.burst(b.lockPoint, null, 5, 0); scraps.burst(b.lockPoint, null, 2, 2); } });
  G.bus.on('boss:phase', (e) => {
    if (!e || e.n < 2) return;
    const b = G.boss;
    if (b && b.lockPoint) { scraps.burst(b.lockPoint, null, 14, 0); scraps.burst(b.lockPoint, null, 10, 1); scraps.burst(b.lockPoint, null, 2, 2); }
  });
  G.bus.on('reset', () => { lost.buttons = 0; });

  return api;
}

// ---------------------------------------------------------------------------------------------------------------
// Bits of him: 0 cloth scraps, 1 fur tufts, 2 gold buttons (shared debris). One instanced draw. They land and stay until the night restarts.
function createScraps(G) {
  const N = 90;
  const cloth = new THREE.BufferGeometry();
  {
    // a torn patch: ragged outline, slightly curled
    const n = 11, pos = [0, 0, 0.012], ix = [];
    const edge = [1, .72, .95, .6, 1.08, .8, .98, .66, .9, 1.05, .7];
    for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, r = edge[i] * 0.082; const x = Math.cos(a) * r * 1.25, y = Math.sin(a) * r; pos.push(x, y, x * x * 3.2 - Math.abs(y) * 0.16); }
    for (let i = 0; i < n; i++) ix.push(0, i + 1, (i + 1) % n + 1);
    cloth.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cloth.setIndex(ix);
    cloth.computeVertexNormals();
  }
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
  mat.name = 'bossScraps';
  const mesh = new THREE.InstancedMesh(cloth, mat, N);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3);
  for (const m of [mesh]) {
    m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.count = 1; m.setMatrixAt(0, new THREE.Matrix4().makeScale(0, 0, 0)); m.setColorAt(0, new THREE.Color(1, 1, 1)); m.userData.noDamage = true;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    G.scene.add(m);
  }

  const mk = (n) => Array.from({ length: n }, () => ({ on: false, rest: false, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), ax: new THREE.Vector3(0, 1, 0), sp: 0, s: 1, k: 0, a: 0, t: 0 }));
  const A = mk(N);
  let ia = 0, live = 0, dirty = false;
  const COAT = new THREE.Color(0x7a0f18), COAT2 = new THREE.Color(0x4a0a10), FUR = new THREE.Color(0xcfcabd), THREAD = new THREE.Color(0xe9dfc6), THREAD2 = new THREE.Color(0xa01624), c = new THREE.Color();
  const M = new THREE.Matrix4(), S = new THREE.Vector3(), dq = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  const R = (a, b) => a + Math.random() * (b - a);

  const ground = (x, z) => { const h = groundHeight(x, z); return Number.isFinite(h) ? h : 0; };

  function burst(pos, normal, n, kind) {
    if (kind === 2) { G.breakables?.debris?.('gold', pos, { n, dir: normal || undefined, power: 4, spread: 0.7, size: 0.6 }); return; }
    for (let j = 0; j < n; j++) {
      const o = A[ia]; ia = (ia + 1) % N;
      o.on = true; o.rest = false; o.t = 0; o.k = kind;
      o.p.set(pos.x + R(-.12, .12), pos.y + R(-.12, .12), pos.z + R(-.12, .12));
      const out = kind === 1 ? R(.8, 2.4) : R(1.4, 3.6);
      o.v.set(R(-1, 1), R(.2, 1.3), R(-1, 1));
      if (normal) o.v.addScaledVector(normal, 1.1);
      o.v.normalize().multiplyScalar(out);
      o.q.set(R(-1, 1), R(-1, 1), R(-1, 1), R(-1, 1)).normalize();
      o.ax.set(R(-1, 1), R(-1, 1), R(-1, 1)).normalize();
      o.sp = R(3, 9);
      o.s = kind === 1 ? R(.28, .6) : R(.55, 1.5);
      o.a = R(0, 6.28);
      { c.copy(kind === 1 ? FUR : kind === 3 ? (Math.random() < .6 ? THREAD : THREAD2) : (Math.random() < .5 ? COAT : COAT2)).multiplyScalar(R(.75, 1.1)); mesh.setColorAt(A.indexOf(o), c); mesh.instanceColor.needsUpdate = true; }
    }
    live = 1; dirty = true;
  }

  function sim(list, dt) {
    let moving = 0;
    for (const o of list) {
      if (!o.on || o.rest) continue;
      moving++; o.t += dt;
      {
        // light things fall like leaves: strong drag, sideways slips
        o.v.y -= (o.k === 1 ? 2.2 : 5.0) * dt;
        const dr = Math.exp(-(o.k === 1 ? 2.6 : 1.9) * dt);
        o.v.multiplyScalar(dr);
        o.v.x += Math.cos(o.t * 4.2 + o.a) * 2.0 * dt; o.v.z += Math.sin(o.t * 3.4 + o.a) * 2.0 * dt;
        const w = G.wind;
        if (w) { o.v.x += (w.x || 0) * dt * .6; o.v.z += (w.z || 0) * dt * .6; }
      }
      o.p.addScaledVector(o.v, dt);
      dq.setFromAxisAngle(o.ax, o.sp * dt); o.q.premultiply(dq);
      const g = ground(o.p.x, o.p.z) + .015;
      if (o.p.y <= g) {
        o.p.y = g;
        o.rest = true; o.q.setFromAxisAngle(up, o.a).multiply(flat);
      }
      if (o.t > 9) o.rest = true;
    }
    return moving;
  }

  function write(m, list) {
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const o = list[i];
      if (o.on) { if (o.k === 3) S.set(o.s * 1.5, o.s * 0.16, o.s); else S.setScalar(o.s); M.compose(o.p, o.q, S); n = i + 1; } else M.makeScale(0, 0, 0);
      m.setMatrixAt(i, M);
    }
    m.count = Math.max(1, n); m.visible = n > 0;   // never 0: the warm-up has to draw it once
    m.instanceMatrix.needsUpdate = true;
  }

  return {
    burst,
    fixed(dt) { if (live) { live = sim(A, dt); dirty = true; } },
    update() { if (dirty) { write(mesh, A); dirty = false; } },
    reset() { for (const o of A) o.on = false; live = 0; dirty = true; },
  };
}
