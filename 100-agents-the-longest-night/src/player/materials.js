// Player knight materials: one MeshStandardMaterial for the whole merged, skinned mesh.
// Per-vertex data picks the material (aMat = roughness, metalness, AO, patternId/15; color = albedo).
// Micro detail (weave, grain, scratches, rings) comes from a small generated texture array, sampled
// triplanar in REST space, so it sticks to the body while it moves and needs no UVs.
// The knight also wears the fight: snow after a roll, blood after a hit, frost when he dies.
import * as THREE from 'three';
import { offload } from '../core/offload.js';
import { SIZE, LAYERS } from './detail_gen.js';

export const PAT = { plain: 0, wool: 1, leather: 2, steel: 3, gold: 4, fur: 5, skin: 6, mail: 7, wood: 8 };
let _detail = null, _baking = null;
/** 256x256x9 RGBA array: rg = tangent normal, b = roughness variation, a = albedo variation. Built in a worker, neutral grey until then. */
export function detailArray() {
  if (_detail) return _detail;
  const t = new THREE.DataArrayTexture(new Uint8Array(SIZE * SIZE * 4 * LAYERS).fill(127), SIZE, SIZE, LAYERS);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
  t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
  return (_detail = t);
}
/** Resolves when the real detail is in the texture (await it behind the loading screen). */
export function detailReady() {
  return (_baking ||= Promise.resolve(offload(new URL('./detail_gen.js', import.meta.url), 'buildDetail')).then((d) => {
    const t = detailArray(); if (d?.length === t.image.data.length) { t.image.data = d; t.needsUpdate = true; } return t;
  }).catch((e) => { console.warn('knight detail:', e?.message || e); return detailArray(); }));
}

/* ---------------------------------- shader ---------------------------------- */
const VERT_PARS = /* glsl */`
#ifdef KN_AMAT
attribute vec4 aMat;
#endif
uniform vec4 uMatDefault; uniform vec3 uHoodLag;
varying vec3 vKnMat; flat varying float vKnPat; varying vec3 vKnRest; varying vec3 vKnRestN; varying mat3 vKnR2V;
`;
const VERT_NORMAL = /* glsl */`
{
#ifdef KN_AMAT
  vec4 knm = aMat;
#else
  vec4 knm = uMatDefault;
#endif
  vKnMat = knm.xyz; vKnPat = floor(knm.w * 15. + .5); vKnRest = position; vKnRestN = normal;
#ifdef USE_SKINNING
  vKnR2V = normalMatrix * mat3(skinMatrix);
#else
  vKnR2V = normalMatrix;
#endif
}
`;
const FRAG_PARS = /* glsl */`
uniform highp sampler2DArray uDetail;
uniform float uSnow, uDust, uBlood, uFrost, uWet, uFlash, uDetailAmt;
uniform vec3 uRim, uFlashColor, uFlashDir; uniform float uAmb, uKFill, uRimPow;
varying vec3 vKnMat; flat varying float vKnPat; varying vec3 vKnRest; varying vec3 vKnRestN; varying mat3 vKnR2V;
const float KN_S[9] = float[9](2.2, 7.5, 5.5, 2.6, 6., 4.5, 7., 7., 3.);   // tiles per metre
const float KN_N[9] = float[9](.35, .5, .7, .5, .8, 1.1, .3, 1.25, .6);  // bump strength
const float KN_A[9] = float[9](.35, .5, .8, .5, .7, 1.0, .3, 1.25, .8);  // albedo contrast
const float KN_R[9] = float[9](.25, .15, .5, .55, .5, .1, .3, .5, .3);    // roughness contrast
float knRough, knMetal, knAO, knCover; vec3 knN, knEmit;
void knTri(vec3 p, vec3 w, float layer, float s, out vec4 c, out vec3 dn) {
  vec4 tx = texture(uDetail, vec3(p.zy * s, layer)), ty = texture(uDetail, vec3(p.xz * s, layer)), tz = texture(uDetail, vec3(p.xy * s, layer));
  c = tx * w.x + ty * w.y + tz * w.z;
  vec2 nx = tx.xy * 2. - 1., ny = ty.xy * 2. - 1., nz = tz.xy * 2. - 1.;
  dn = w.x * vec3(0., nx.y, nx.x) + w.y * vec3(ny.x, 0., ny.y) + w.z * vec3(nz.x, nz.y, 0.);
}
`;
// Runs in place of <color_fragment>: works out everything, later chunks just read it.
const FRAG_COLOR = /* glsl */`
#include <color_fragment>
{
  int id = int(clamp(vKnPat, 0., 8.));
  vec3 rn = normalize(vKnRestN), w = pow(abs(rn), vec3(5.)); w /= w.x + w.y + w.z;
  vec4 c, g; vec3 dn, gn;
  knTri(vKnRest, w, float(id), KN_S[id], c, dn);
  knTri(vKnRest + .37, w, 0., 1.35, g, gn);                       // big soft variation: grime, wear, where things stick
  knRough = vKnMat.x; knMetal = vKnMat.y; knAO = vKnMat.z; knEmit = vec3(0.);
  float amt = uDetailAmt;
  // curvature from derivatives: sharp convex edges get worn bright, hollows collect dirt
  vec3 px = dFdx(vKnRest), py = dFdy(vKnRest), qx = dFdx(vKnRestN), qy = dFdy(vKnRestN);
  float curv = (dot(px, qx) + dot(py, qy)) / max(dot(px, px) + dot(py, py), 1e-8);
  float edge = smoothstep(18., 95., curv) * smoothstep(.25, .6, g.a), dirt = (1. - smoothstep(.45, .95, knAO)) * .75 + smoothstep(.6, 1., g.b) * .35;
  vec3 alb = diffuseColor.rgb * (1. + (c.a - .5) * KN_A[id] * amt * 1.4) * (1. + (g.a - .5) * .42);
  knRough += ((c.b - .5) * KN_R[id] + (g.b - .5) * .20) * amt;
  if (id == 3 || id == 4 || id == 7) {
    alb = mix(alb, alb * vec3(.30, .25, .21), dirt * .7);          // tarnish and old rust in the hollows
    knRough = mix(knRough, .82, dirt * .55); knMetal *= 1. - dirt * .4;
    alb = mix(alb, min(alb * 2.1 + .10, vec3(.93)), edge); knRough = mix(knRough, .24, edge * .75);
  } else {
    alb = mix(alb, alb * vec3(.45, .42, .42), dirt * .5);
    alb *= 1. + edge * (id == 2 ? 1.1 : .35);                      // rubbed leather, threadbare wool
  }
  // hits scar the knight: scratches deepen and blood stays for the rest of the fight
  vec4 q = vec4(.5); vec3 qn;
  if (uDust + uBlood + uFrost > .004) knTri(vKnRest + .11, w, 0., 7.3, q, qn);   // clumps of a centimetre or two break every edge
  float face = smoothstep(-.10, .12, vKnRest.z) * (.55 + .45 * smoothstep(1.75, 1.2, vKnRest.y));
  float bl = smoothstep(-.03, .05, uBlood * (.14 + .42 * face) - (1. - g.a) * .60 - (1. - q.a) * .30) * step(.01, uBlood);
  vec3 blood = vec3(.070, .0036, .0034) * (.55 + c.b * .9);
  alb = mix(alb, blood, bl * .92); knRough = mix(knRough, .34 + g.b * .25, bl * .9); knMetal *= 1. - bl * .85;
  // wet from melting snow
  knRough = mix(knRough, knRough * .55, uWet * (id == 3 || id == 4 ? .3 : .75)); alb *= 1. - uWet * (knMetal > .5 ? 0. : .3);
  // normal in view space
  knN = normalize(vKnR2V * normalize(rn + (dn * KN_N[id] + gn * .16) * amt));
  vec3 wn = inverseTransformDirection(knN, viewMatrix);
  // snow: settles on what faces the sky; after a roll it is packed into everything, cloth most of all
  float rag = (id == 1 || id == 5) ? .16 : (id == 7 ? .1 : (id == 2 ? .04 : -.03));
  float top = smoothstep(.25, .95, wn.y), sn = g.a * .55 + c.a * .35;
  if (id == 3 && abs(vKnRest.x) < .32 && vKnRest.y > .55 && vKnRest.y < .97) { top *= .45; knRough = max(knRough, .58); }   // thigh plates tip up to the sky with every bent knee: no mirror, little snow
  float s1 = smoothstep(.0, .25, top * uSnow * 1.9 + rag * uSnow - sn * .8);
  float s2 = smoothstep(-.34, .30, uDust * (.60 + rag + .30 * wn.y) - g.a * .44 - q.a * .44) * clamp(uDust * 9., 0., 1.) * mix(.40, 1., smoothstep(-.35, .75, wn.y));   // thick on shoulders, hood and knees, a breath of it on the sides
  s2 = s2 * .72 + uDust * (.16 + rag + .22 * q.a) * (.55 + .45 * smoothstep(-.4, .8, wn.y));   // powder first, clumps on top
  knCover = clamp(max(s1, s2), 0., 1.) * (1. - bl * .5);
  // frost: creeps up from the feet and in from the edges. A skin of fine crystals, white where they stand against the light, the cloth still dark beneath
  float fr = smoothstep(-.06, .42, uFrost * 1.85 - (g.a * .14 + q.a * .30 + c.a * .20) - clamp(vKnRest.y * .42, 0., .8) + (1. - knAO) * .1 + edge * .12);
  vec3 ice = vec3(.42, .52, .64) * (.55 + c.a * .5);
  float fv = 1. - clamp(dot(knN, normalize(vViewPosition)), 0., 1.);
  float rime = fr * clamp(.02 + .20 * smoothstep(.35, .95, q.a) + .12 * c.a + .55 * fv * fv + .10 * top, 0., .8);
  alb = mix(alb, ice, rime); knRough = mix(knRough, .42 + c.b * .35, fr * .8); knMetal *= 1. - rime;
  alb = mix(alb, vec3(.50, .56, .66) * (.8 + g.b * .25), knCover); knRough = mix(knRough, .86, knCover); knMetal *= 1. - knCover;
  knN = normalize(mix(knN, normalize(vKnR2V * rn), max(knCover * .7, fr * .2)));
  knRough = clamp(knRough, .12, 1.);
  // a thin cold rim keeps the small knight readable against the dark; the flash answers every hit at once
  float nv = clamp(dot(knN, normalize(vViewPosition)), 0., 1.), f = pow(max(1. - nv, 0.), 3.), edgeF = pow(max(1. - nv, 0.), uRimPow);
  knEmit += uRim * edgeF * (.35 + .65 * clamp(wn.y * .5 + .6, 0., 1.)) * knAO * mix(.6, 1.3, clamp(alb.g * 2., 0., 1.));
  // soft fill from over the camera's shoulder: he is always lit from behind his enemy, and must never be a hole in the picture
  float kf = dot(knN, vec3(-.40, .38, .835)) * .5 + .5;
  knEmit += (alb * .5 + vec3(.012, .015, .024)) * kf * kf * uKFill * mix(.45, 1., knAO);
  float flank = dot(uFlashDir, uFlashDir) > .01 ? smoothstep(-.35, .8, dot(wn, uFlashDir)) * 1.6 : 1.;   // a hit lights up the side it came from
  knEmit += uFlashColor * uFlash * (.02 + f * f * 1.3) * flank;
  knEmit += vec3(.30, .55, .9) * fr * f * .25;
  diffuseColor.rgb = clamp(alb, vec3(0.), vec3(1.));
}
`;
const swap = (src, chunk, code) => {
  const inc = `#include <${chunk}>`; if (!src.includes(inc)) console.warn('player/materials: missing chunk', chunk); return src.replace(inc, code);
};

const SHARED = {
  uDetail: { value: null }, uSnow: { value: .28 }, uDust: { value: 0 }, uBlood: { value: 0 }, uFrost: { value: 0 }, uWet: { value: 0 }, uFlash: { value: 0 },
  uDetailAmt: { value: 1 }, uRim: { value: new THREE.Color(.24, .32, .52) }, uAmb: { value: 3.0 }, uKFill: { value: .55 }, uRimPow: { value: 3 }, uHoodLag: { value: new THREE.Vector3() }, uFlashColor: { value: new THREE.Color(1.2, 1.5, 2.2) }, uFlashDir: { value: new THREE.Vector3() },
};

/** Material for a mesh with the team's vertex format. Without an aMat attribute pass {rough, metal, pattern, color}. */
export function knightMaterial(opts = {}) {
  const { aMat = true, rough = .8, metal = 0, ao = 1, pattern = 0, color = null, vertexColors = !color, side = THREE.FrontSide } = opts;
  SHARED.uDetail.value ||= detailArray();
  const m = new THREE.MeshStandardMaterial({ color: color ?? 0xffffff, vertexColors, roughness: 1, metalness: 1, side });
  if (aMat) m.defines.KN_AMAT = 1;
  const def = { value: new THREE.Vector4(rough, metal, ao, pattern / 15) };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, SHARED, { uMatDefault: def });
    s.vertexShader = swap(swap(s.vertexShader, 'common', '#include <common>\n' + VERT_PARS), 'skinnormal_vertex', '#include <skinnormal_vertex>\n' + VERT_NORMAL);
    // the tip of the hood lags behind the head: uHoodLag = world offset of the tip, driven from outside (fur.js)
    s.vertexShader = swap(s.vertexShader, 'skinning_vertex', '#include <skinning_vertex>\n{ float hw = smoothstep(.09, .23, -position.z) * smoothstep(1.70, 1.78, position.y); transformed += (uHoodLag * mat3(modelMatrix)) * hw * hw; }');
    let f = swap(s.fragmentShader, 'common', '#include <common>\n' + FRAG_PARS);
    f = swap(f, 'color_fragment', FRAG_COLOR);
    f = swap(f, 'roughnessmap_fragment', 'float roughnessFactor = knRough;');
    f = swap(f, 'metalnessmap_fragment', 'float metalnessFactor = knMetal;');
    f = swap(f, 'normal_fragment_maps', '#ifdef DOUBLE_SIDED\nnormal = knN * faceDirection;\n#else\nnormal = knN;\n#endif');
    f = swap(f, 'emissivemap_fragment', 'totalEmissiveRadiance += knEmit;');
    f = swap(f, 'aomap_fragment', 'reflectedLight.indirectDiffuse *= knAO * uAmb; reflectedLight.indirectSpecular *= mix(1., uAmb, .7) * clamp(pow(clamp(dot(normal, normalize(vViewPosition)), 0., 1.) + knAO, exp2(-16. * knRough - 1.)) - 1. + knAO, 0., 1.); reflectedLight.directDiffuse *= mix(1., knAO, .35); reflectedLight.directSpecular *= mix(1., knAO, .5);');
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => 'knight' + (aMat ? 1 : 0);
  return m;
}

/* ------------------------------- the fight, worn ------------------------------- */
/**
 * createPlayerMaterials() -> { body, make(opts), set(values), on(event, data), update(dt, view) }
 *   on('roll'|'land'|'swing'|'hit'|'heal'|'deflect'|'perfectDodge'|'death'|'reset', {amount, dir})
 *   update(dt, { hp01, speed, dead, heat })  everything optional
 */
export function createPlayerMaterials({ quality = 'high' } = {}) {
  const u = SHARED, body = knightMaterial();
  const t = { dust: 0, blood: 0, frost: 0, wet: 0, flash: 0, snow: .28 }, white = [1.2, 1.5, 2.2], gold = [3.2, 2.0, .8], red = [1.7, .16, .08], warm = [2.0, 1.1, .4];
  let dead = false, still = 0, dustGoal = 0;
  u.uDetailAmt.value = quality === 'low' ? .6 : 1;
  const flash = (c, v, from) => { u.uFlashColor.value.setRGB(c[0], c[1], c[2]); if (from) u.uFlashDir.value.set(-from.x || 0, 0.25, -from.z || 0).normalize(); else u.uFlashDir.value.set(0, 0, 0); t.flash = Math.max(t.flash, v); };
  const api = {
    body, ready: detailReady(), make: knightMaterial, uniforms: u, detail: detailArray,
    set(v) { for (const k in v) if (k in t) t[k] = v[k]; },
    on(e, d = {}) {
      const a = d.amount ?? 1;
      if (e === 'roll' || e === 'land') dustGoal = Math.min(.5, Math.max(dustGoal, t.dust) + (e === 'land' ? .5 : .36) * a);
      else if (e === 'swing') dustGoal *= .8;                          // every cut shakes some of it off
      else if (e === 'hit') { flash(red, .8, d.dir); t.blood = Math.min(.95, t.blood + .16 * a); dustGoal *= .5; }
      else if (e === 'heal') { flash(warm, .7); t.blood *= .72; t.wet = Math.min(1, t.wet + .3); dustGoal *= .3; }
      else if (e === 'deflect') { flash(gold, .7); dustGoal *= .35; }
      else if (e === 'perfectDodge') flash(white, .8);
      else if (e === 'death') dead = true;
      else if (e === 'reset') { dead = false; Object.assign(t, { dust: 0, blood: 0, frost: 0, wet: 0, flash: 0, snow: .28 }); dustGoal = 0; still = 0; push(); }
    },
    update(dt, s = {}) {
      const k = (r) => 1 - Math.exp(-r * dt), speed = s.speed ?? 0;
      if (s.dead !== undefined) dead = s.dead;
      // shaken off by moving, melted slowly by the body underneath
      const heat = s.heat ?? 0;                                       // phase 2: the fire melts the snow off him and leaves wet, dark cloth
      dustGoal = Math.max(0, dustGoal - dt * (.045 + speed * .022 + heat * .55));
      t.dust += (dustGoal - t.dust) * k(dustGoal > t.dust ? 14 : 2.5);
      t.wet = Math.max(0, Math.min(1, t.wet + (dustGoal > .15 ? dt * .05 : -dt * .025)));
      if (heat > .05) t.wet += (Math.max(t.wet, .75 * heat) - t.wet) * k(1.2);
      u.uRim.value.setRGB(.24 - .17 * heat, .32 - .12 * heat, .52 - .02 * heat); u.uRimPow.value = 3 + .8 * heat;   // in the fire: a thin, purely cold edge parts him from a warm world
      still = speed < .4 ? still + dt : Math.max(0, still - dt * 4);
      const snowGoal = (.28 + Math.min(.5, still * .035)) * (1 - heat);
      t.snow += (snowGoal - t.snow) * k(speed > 3 || heat > .3 ? 1.6 : .8);
      t.frost += ((dead ? 1 : 0) - t.frost) * (dead ? k(.55) : k(3));
      t.flash *= Math.exp(-dt * 11);
      if (s.hp01 !== undefined && !dead) t.blood += (Math.max(t.blood, (1 - s.hp01) * .62) - t.blood) * k(5);
      push();
    },
    dispose() { body.dispose(); },
  };
  function push() { u.uDust.value = t.dust; u.uBlood.value = t.blood; u.uFrost.value = t.frost; u.uWet.value = t.wet; u.uFlash.value = t.flash; u.uSnow.value = t.snow; }
  push();
  return api;
}
