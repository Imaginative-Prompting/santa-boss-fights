// Surfaces of the coat skirts: the same velvet as his torso, plus what only the skirt has: rips that open the cloth,
// a hem that burns away in phase 2, and a thick fur trim made of shells.
import * as THREE from 'three';
import { bossMaterials, uniforms as BOSS } from './materials.js';

export const clothUniforms = {
  uBurn: { value: 0 },       // 0..1 how far the fire has climbed
  uEmber: { value: 0 },      // 0..1 glowing edges
  uClothTime: { value: 0 },
  uHem: { value: 7 },        // length of the hem in metres, from one front edge round to the other
  uLayers: { value: 15 },    // shells of fur that are drawn right now (follows the quality setting)
};

const NOISE = /* glsl */`
float cHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float cNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cHash(i), cHash(i + vec2(1.0, 0.0)), f.x), mix(cHash(i + vec2(0.0, 1.0)), cHash(i + vec2(1.0, 1.0)), f.x), f.y); }
// height of the fire above the hem, in tongues. The front panels go to above the knee, the back stays long: ragged tails
float cBurnLine(float s) {
  float front = 1.0 - smoothstep(0.30, 1.75, min(s, uHem - s));
  return uBurn * (0.05 + 0.62 * cNoise(vec2(s * 1.9, 4.7)) * cNoise(vec2(s * 0.8, 1.3)) + 0.26 * cNoise(vec2(s * 6.5, 9.2)) + front * (0.42 + 0.22 * cNoise(vec2(s * 3.1, 2.2))));
}
`;

const FRAG = /* glsl */`
#include <color_fragment>
{
  float n = cNoise(vCoat.xy * vec2(15.0, 10.0)) * 0.6 + cNoise(vCoat.xy * 41.0) * 0.4;
  float cut = vWear + (n - 0.5) * 0.55 * smoothstep(0.02, 0.35, vWear);
  if (cut > 0.70) discard;
  float lip = smoothstep(0.30, 0.70, cut);
  diffuseColor.rgb *= 1.0 - 0.55 * lip;
  cGlow += lip * lip * lip * uEmber;
  if (uBurn > 0.001) {
    float d = vCoat.y - cBurnLine(vCoat.x) - (n - 0.5) * 0.15;
    if (d < 0.0) discard;
    // what is left of the red has gone dark; the lower half is char, in uneven tongues
    float ash = 1.0 - smoothstep(0.18, 0.62, d + (n - 0.5) * 0.30);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.0232, 0.0030, 0.0037) * (0.6 + 0.9 * n), 0.80 * smoothstep(0.0, 0.7, uBurn));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.0085, 0.0065, 0.0058) * (0.5 + n), ash * 0.95);
    float flick = 0.6 + 0.4 * sin(uClothTime * 6.0 + vCoat.x * 17.0) * sin(uClothTime * 3.7 + vCoat.x * 5.0 + vCoat.y * 21.0);
    cGlow += (exp(-d * 44.0) + 0.42 * (1.0 - smoothstep(0.0, 0.45, d)) * smoothstep(0.70, 0.86, cNoise(vCoat.xy * vec2(30.0, 19.0) + vec2(0.0, -uClothTime * 0.25)))) * flick * uEmber;
  }
}
`;

// Chain rips and fire onto a material that already has its own look.
function tearable(mat) {
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = function (s, r) {
    before?.call(this, s, r);
    Object.assign(s.uniforms, clothUniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aWear; attribute vec3 aCoat; varying float vWear; varying vec3 vCoat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWear = aWear; vCoat = aCoat;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uBurn, uEmber, uClothTime, uHem; varying float vWear; varying vec3 vCoat; float cGlow = 0.0;\n' + NOISE)
      .replace('#include <color_fragment>', FRAG)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += mix(vec3(1.0, 0.13, 0.012), vec3(1.0, 0.55, 0.16), min(cGlow, 1.0)) * cGlow * 4.5;');
  };
  mat.customProgramCacheKey = function () { return 'skirt|' + (key ? key.call(this) : ''); };
  return mat;
}

function furMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xd9d6cc, roughness: 1, metalness: 0 });
  mat.name = 'coat_skirt_fur';
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, clothUniforms, { uBFill: BOSS.uBFill || { value: 0 }, uBFillColor: BOSS.uBFillColor || { value: new THREE.Color(0) }, uBDissolve: BOSS.uBDissolve, uBGold: BOSS.uBGold });
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uLayers; attribute vec3 aRest; attribute vec2 aEdge; varying vec2 vEdge; varying float vH; varying vec3 vFur; varying float vRestY;')
      .replace('#include <begin_vertex>', /* glsl */`
#include <begin_vertex>
vH = float(gl_InstanceID) / (uLayers - 1.0);
vFur = vec3(uv.x, uv.y, normal.y); vRestY = aRest.y; vEdge = aEdge;
// strands lean with gravity towards their tips (positions are world space here)
transformed += normalize(objectNormal + vec3(0.0, -0.75, 0.0) * vH) * vH * 0.058;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uBurn, uEmber, uClothTime, uHem, uBFill, uBDissolve, uBGold; uniform vec3 uBFillColor; varying float vH; varying vec3 vFur; varying float vRestY; varying vec2 vEdge;\n' + NOISE)
      .replace('#include <color_fragment>', /* glsl */`
#include <color_fragment>
float furGlow = 0.0;
if (uBDissolve > 0.0) { // he turns to soot, or to light: from the feet up
  float left = vRestY * 0.168 + cNoise(vFur.xy * vec2(4.0, 3.0)) * 0.4 - uBDissolve * 1.46 + 0.04;
  if (left < 0.0) discard;
  furGlow = (1.0 - smoothstep(0.0, 0.10, left)) * (0.6 + uBGold);
}
{
  // locks first, single strands inside them
  float lock = cNoise(vec2(vFur.x * 21.0, vFur.y * 9.0));
  vec2 g = vec2(vFur.x * 105.0 + (lock - 0.5) * 2.4, vFur.y * 44.0 + vH * 0.7);
  float far = clamp((fwidth(g.x) + fwidth(g.y)) * 0.55 - 0.25, 0.0, 1.0);
  g.x += 0.5 * mod(floor(g.y), 2.0) + (cNoise(vFur.xy * vec2(33.0, 14.0)) - 0.5) * 1.7;
  vec2 c = floor(g), f = fract(g) - 0.5;
  float r = cHash(c), q = cHash(c + 17.3);
  f -= (vec2(r, q) - 0.5) * 0.62;
  float tall = mix(0.30 + 0.70 * q, 0.78, far) * (0.50 + 0.75 * lock);
  float thick = mix(0.60 * (1.0 - vH / max(tall, 0.01)), 0.72, far);
  if (vH > 0.03 && (vH > tall || length(f) > thick)) discard;
  float root = smoothstep(0.0, 0.75, vH / max(tall, 0.05));
  diffuseColor.rgb *= mix(0.20, 1.0, root) * (0.80 + 0.30 * r) * mix(0.72, 1.06, lock);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42, 0.50, 0.65), 0.35 * smoothstep(0.55, 0.8, cNoise(vFur.xy * vec2(5.0, 3.0))));  // frost
  if (uBurn > 0.001) {
    float d = vEdge.y - cBurnLine(vEdge.x) + 0.05 + (lock - 0.5) * 0.07;   // the same line that eats the cloth
    if (d < 0.0) discard;
    float char_ = 1.0 - smoothstep(0.10, 0.55, d);
    diffuseColor.rgb *= 1.0 - 0.95 * max(char_, 0.86 * smoothstep(0.0, 0.7, uBurn));
    furGlow += char_ * smoothstep(0.72, 0.95, r) * smoothstep(0.35, 0.8, vH) * uEmber * (0.6 + 0.4 * sin(uClothTime * 5.0 + r * 40.0));
  }
}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.30, 0.05) * furGlow * 3.0;\n{ float fr = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
  totalEmissiveRadiance += vec3(0.52, 0.64, 1.0) * diffuseColor.rgb * fr * fr * 0.16;
  float fl = dot(normal, vec3(-0.40, 0.38, 0.835)) * 0.5 + 0.5; totalEmissiveRadiance += diffuseColor.rgb * uBFillColor * uBFill * fl * fl; }`);
  };
  mat.customProgramCacheKey = () => 'skirt-fur';
  return mat;
}

export function skirtMaterials(G) {
  const M = bossMaterials(G);
  // clones: the torso shares the originals and must not get skirt attributes
  const own = (m) => { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; c.defines = { ...m.defines }; return c; };
  // seen from behind, the same material paints the plain dark lining
  const outer = tearable(own(M.get('coat', { rest: true, alphaAO: true, vertexColors: true, embroidery: true, lining: true, hem: [0.64, 0.95, 17], front: [8, 9, 0, 1], side: THREE.DoubleSide })));
  outer.name = 'coat_skirt_cloth';
  outer.shadowSide = THREE.DoubleSide;
  return { outer, fur: furMaterial() };
}
