// The arena: a frozen lake in a churchyard before the workshop-cathedral at the Pole.
// Owns light, sky, fog, ground, everything that can be smashed, the midnight clock and the sunrise.
import * as THREE from 'three';
import { bakeTile, clamp, lerp } from './world/util.js';
import { createSky } from './world/sky.js';
import { createGround, terrain, FOG_GLSL, HANDS_GLSL, RADIUS } from './world/ground.js';
import { createCathedral, makeRoseTexture, FACADE_Z, ROSE_Y } from './world/cathedral.js';
import { createProps } from './world/props.js';

const c3 = (r, g, b) => new THREE.Color(r, g, b);
const BASE = {
  zenith: c3(.0035, .0085, .024), horizon: c3(.028, .062, .105), aurA: c3(.05, .62, .36), aurB: c3(.16, .12, .62), aurora: .62, stars: 1, dawn: 0, moonCol: c3(.62, .80, 1.12), moonGlow: 1, moonI: 2.7,
  hemiSky: c3(.17, .33, .62), hemiGround: c3(.09, .13, .20), hemiI: .62, fillCol: c3(.42, .62, .80), fillI: .20,
  fogCol: c3(.014, .032, .056), fogDen: .0080, mist: .45, winCol: c3(1.0, .60, .26), winI: 2.6, lampCol: c3(1.0, .50, .17), lamp: 1.0, roseTint: c3(1.0, .72, .42), roseI: 1.9, fire: c3(1.0, .26, .05), pointI: 1, blizzard: .25, wind: [1.2, .5], clockI: 1,
};
const MOODS = {
  title: { ...BASE, aurora: .8, fogDen: .0076, moonGlow: 1.15, blizzard: .2, roseI: 2.2 },
  fight1: { ...BASE },
  fight2: { ...BASE, zenith: c3(.010, .0065, .020), horizon: c3(.082, .040, .070), aurA: c3(.72, .09, .10), aurB: c3(.42, .08, .46), aurora: .95, moonCol: c3(.98, .82, .84), moonI: 2.5, hemiSky: c3(.34, .26, .50), hemiGround: c3(.15, .10, .14), hemiI: .62, fillCol: c3(.72, .44, .48), fillI: .22,
    fogCol: c3(.034, .019, .032), fogDen: .0112, mist: .6, winCol: c3(1.15, .34, .13), winI: 3.1, roseTint: c3(1.25, .42, .24), roseI: 2.3, blizzard: .7, wind: [4.2, 1.6] },
  fight3: { ...BASE, zenith: c3(.008, .003, .007), horizon: c3(.080, .018, .020), aurA: c3(.95, .10, .03), aurB: c3(.62, .05, .14), aurora: .85, stars: .35, moonCol: c3(.66, .64, .90), moonGlow: 1.1, moonI: 1.8, hemiSky: c3(.12, .15, .40), hemiGround: c3(.08, .06, .12), hemiI: .50, fillCol: c3(.86, .60, .56), fillI: .24,
    fogCol: c3(.038, .013, .017), fogDen: .0125, mist: .7, winCol: c3(1.45, .27, .07), winI: 3.3, lampCol: c3(1.2, .28, .07), roseTint: c3(1.5, .40, .13), roseI: 1.35, fire: c3(1.2, .16, .02), blizzard: 1, wind: [6.5, 2.4], clockI: 1.5 },
  death: { ...BASE, aurora: .12, stars: .4, moonI: 1.5, hemiI: .6, fillI: .2, fogDen: .02, mist: .9, winI: .8, lamp: .22, roseI: .4, blizzard: .55, pointI: .3, moonGlow: .55 },
  victory: { ...BASE, zenith: c3(.10, .18, .38), horizon: c3(.9, .42, .22), aurora: .0, stars: 0, dawn: 1, moonCol: c3(1.35, .80, .46), moonGlow: .7, moonI: 4.6, hemiSky: c3(.62, .66, .95), hemiGround: c3(.52, .36, .30), hemiI: 1.7, fillCol: c3(.55, .62, .95), fillI: .8, fogCol: c3(.36, .24, .22), fogDen: .0046, mist: .32, winI: 1.2, lamp: .55, roseI: .3, blizzard: .08, wind: [.5, .2] },
};
const MOON_DIR = new THREE.Vector3(-.50, .315, -.80).normalize();      // where you see it
const LIGHT_DIR = new THREE.Vector3(-.52, .72, -.60).normalize();     // where it shines from (a little higher: shorter, readable shadows)
const DAWN_DIR = new THREE.Vector3(.62, .075, -.78).normalize();

export function createWorld({ scene, renderer, quality = 'high', bus = null, snow = null } = {}) {
  const NOISE = bakeTile(renderer, 512, `void main(){ o = vec4(tfbm(vUv, 5., 7), tfbm(vUv + .37, 14., 5), tfbm(vUv + .71, 40., 3), h21(floor(vUv * 512.))); }`);
  // snow: rg slope, b height, a glitter grain
  const snowTex = bakeTile(renderer, 512, /* glsl */`
    float hgt(vec2 u){ vec2 w = u + .035 * vec2(tfbm(u + .2, 4., 3) - .5, tfbm(u + .6, 4., 3) - .5); float d = tfbm(w, 4., 6); float rip = .5 + .5 * sin((w.y * 9. + w.x * 3. + tfbm(w + .11, 5., 4) * 1.5) * 6.28318); return d * .78 + rip * .10 * smoothstep(.35, .7, tfbm(w + .4, 3., 3)) + tfbm(u, 64., 2) * .06; }
    void main(){ float e = 1.5 * TX, h = hgt(vUv); vec2 g = vec2(hgt(vUv + vec2(e, 0.)) - hgt(vUv - vec2(e, 0.)), hgt(vUv + vec2(0., e)) - hgt(vUv - vec2(0., e))) / (2. * e); float gr = h21(floor(vUv * 512.) + 3.); o = vec4(clamp(g * .11 + .5, 0., 1.), clamp((h - .2) * 1.5, 0., 1.), pow(gr, 2.2)); }`, { aniso: 8 });
  // ice: r fracture lines, g cloud, ba slope
  const iceTex = bakeTile(renderer, 1024, /* glsl */`
    float ln(float d, float w){ return 1. - smoothstep(0., w, d); }
    void main(){ vec2 w = vUv + .03 * vec2(tfbm(vUv + .1, 6., 4) - .5, tfbm(vUv + .5, 6., 4) - .5); vec3 a = tvor(w, 5.), b = tvor(w + .37, 13.), c = tvor(w * 1. + .71, 34.);
      float k1 = tfbm(vUv + .23, 4., 3), k2 = tfbm(vUv + .83, 7., 3); float cr = max(ln(a.x, .007 + .010 * k2) * (.18 + 1.0 * smoothstep(.36, .62, k2)), max(ln(b.x, .022) * smoothstep(.42, .62, k1), ln(c.x, .05) * smoothstep(.55, .7, k2) * .7)); cr = max(cr, .42 * ln(a.x, .13) * tfbm(vUv, 60., 2) * smoothstep(.4, .7, k1));
      float e = 1.5 * TX; vec2 g = vec2(tfbm(vUv + vec2(e, 0.), 9., 4) - tfbm(vUv - vec2(e, 0.), 9., 4), tfbm(vUv + vec2(0., e), 9., 4) - tfbm(vUv - vec2(0., e), 9., 4)) / (2. * e); float bub = smoothstep(.93, 1., tn(vUv * 180., 180.)) * smoothstep(.5, .7, k2);
      o = vec4(clamp(cr, 0., 1.), clamp(tfbm(vUv, 5., 5) * 1.1 + bub * .6, 0., 1.), clamp(g * .06 + .5, 0., 1.)); }`, { aniso: 8 });
  const STONE = j => /* glsl */`
    float joint(vec2 u){ ${j ? `vec2 p = u * vec2(4., 8.); float row = floor(p.y); p.x += mod(row, 2.) * .5 + (h21(vec2(row, 3.)) - .5) * .25; vec2 f = fract(p); vec2 d = min(f, 1. - f) * vec2(1., .5); return smoothstep(.0, .035, min(d.x, d.y));` : 'return 1.;'} }
    float tone(vec2 u){ ${j ? `vec2 p = u * vec2(4., 8.); float row = floor(p.y); p.x += mod(row, 2.) * .5 + (h21(vec2(row, 3.)) - .5) * .25; return h21(mod(floor(p), vec2(4., 8.)) + 5.);` : 'return .5;'} }
    float hgt(vec2 u){ return tfbm(u, 8., 6) * .55 + joint(u) * ${j ? '.35' : '0.'} + smoothstep(.55, .75, tfbm(u + .3, 22., 3)) * -.12; }
    void main(){ float e = TX; vec2 g = vec2(hgt(vUv + vec2(e, 0.)) - hgt(vUv - vec2(e, 0.)), hgt(vUv + vec2(0., e)) - hgt(vUv - vec2(0., e))) / (2. * e); float a = (.52 + .75 * (tfbm(vUv + .4, 6., 6) - .3)) * mix(.45, 1., joint(vUv)) * (.78 + .44 * tone(vUv)); o = vec4(clamp(g * .035 + .5, 0., 1.), clamp(a, 0., 1.), tfbm(vUv + .9, 10., 5)); }`;
  const stoneTex = bakeTile(renderer, 512, STONE(false)), blockTex = bakeTile(renderer, 512, STONE(true));
  const roseTex = makeRoseTexture();

  // ---- shared uniforms: one object per value, animated by the mood -------------
  const v = v => ({ value: v });
  const U = {
    uTime: v(0), uZenith: v(c3()), uHorizon: v(c3()), uAurA: v(c3()), uAurB: v(c3()), uAurora: v(1), uStars: v(1), uDawn: v(0), uMoonCol: v(c3()), uMoonGlow: v(1), uMoonDir: v(MOON_DIR.clone()), uDawnDir: v(DAWN_DIR),
    uFogCol: v(c3()), uFogDen: v(.01), uMist: v(.5), uWinCol: v(c3()), uWinI: v(1), uLampCol: v(c3()), uFlick0: v(1), uFlick1: v(1), uRoseTint: v(c3()), uRoseI: v(1), uFire: v(c3()), uFlare: v(0), uSparkle: v(1), uCrackGlow: v(0), uHero: { value: new THREE.Vector3(0, 1, 15) }, uHands: v(new THREE.Vector2()), uWindDir: v(new THREE.Vector2(1, 0)), uWindT: v(0), uBliz: v(.2),
  };

  // ---- baked lantern light ------------------------------------------------------
  const LN = 128, ld = new Uint16Array(LN * LN * 4), lightTex = new THREE.DataTexture(ld, LN, LN, THREE.RGBAFormat, THREE.HalfFloatType); lightTex.magFilter = lightTex.minFilter = THREE.LinearFilter;
  const lightBake = fn => { const hf = THREE.DataUtils.toHalfFloat; let k = 0; for (let j = 0; j < LN; j++) for (let i = 0; i < LN; i++) { const q = fn(((i + .5) / LN - .5) * 96, ((j + .5) / LN - .5) * 96); ld[k++] = hf(q[0]); ld[k++] = hf(q[1]); ld[k++] = hf(q[2]); ld[k++] = 15360; } lightTex.needsUpdate = true; };

  // ---- materials ------------------------------------------------------------------
  const lampGLSL = `vec3 lampAt(vec3 p){ vec3 lm = texture2D(uLightTex, p.xz / 96. + .5).rgb; return uLampCol * (lm.r * uFlick0 * exp(-max(abs(p.y - 2.2) - 1., 0.) * .55) + lm.g * uFlick1 * exp(-max(p.y - 3., 0.) * .115)); }`;
  // things that come too close to the lens dissolve instead of filling the picture
  // ... and so does anything that stands between the lens and the hero: he is never hidden behind a stone
  const NEAR = `{ vec3 q = vWp - cameraPosition; float cd = length(q), nf = smoothstep(1.9, 2.6, cd); vec3 ab = uHero - cameraPosition; float L = length(ab); vec3 dn = ab / max(L, .01); float s = dot(q, dn); if (s > 0. && s < L - .5) nf = min(nf, mix(.15, 1., smoothstep(.45, 1., length(q - dn * s)))); if (nf < .999 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) >= nf) discard; }`;
  function patchStatic(mat, o) {
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, U, { uStone: v(o.blocks ? blockTex : stoneTex), uLightTex: v(lightTex), uCarve: v(o.carve || null) });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 aux; varying vec2 vAux; varying vec3 vWp, vWn, vLp; ${o.carve ? 'attribute float slot; varying vec2 vCuv;' : ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        { vec4 q = vec4(transformed, 1.); vec3 on = objectNormal;
        #ifdef USE_INSTANCING
          q = instanceMatrix * q; on = mat3(instanceMatrix) * on;
        #endif
          vWp = (modelMatrix * q).xyz; vWn = mat3(modelMatrix) * on; vLp = position; ${o.carve ? 'vAux = vec2(0., 1.); vCuv = (vec2(mod(slot, 4.), 3. - floor(slot / 4.)) + uv) * .25;' : 'vAux = aux;'} }`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec2 vAux; varying vec3 vWp, vWn, vLp; ${o.carve ? 'varying vec2 vCuv; uniform sampler2D uCarve;' : ''}
        uniform sampler2D uStone, uLightTex; uniform vec3 uLampCol, uWinCol, uHero; uniform float uFlick0, uFlick1, uWinI, uFlare, uAurora; uniform vec3 uAurA;
        ${FOG_GLSL} ${lampGLSL}`)
        .replace('#include <clipping_planes_fragment>', `${o.blocks ? '' : NEAR}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 raw = diffuseColor.rgb; vec3 nW = normalize(vWn), dp = ${o.local ? 'vLp * 1.3' : 'vWp'}, an = abs(nW), tu, tv; vec2 duv;
        if (an.x > an.y && an.x > an.z) { duv = dp.zy; tu = vec3(0., 0., 1.); tv = vec3(0., 1., 0.); } else if (an.y > an.z) { duv = dp.xz; tu = vec3(1., 0., 0.); tv = vec3(0., 0., 1.); } else { duv = dp.xy; tu = vec3(1., 0., 0.); tv = vec3(0., 1., 0.); }
        vec4 st = texture2D(uStone, duv * ${(o.scale || .5).toFixed(3)});
        float grime = texture2D(uStone, duv * ${((o.scale || .5) * .21).toFixed(3)} + .3).a;
        diffuseColor.rgb *= mix(1., st.b * 1.75, ${(o.rough ?? 1).toFixed(2)}) * (.62 + .76 * grime);
        ${o.carve ? 'float cv = smoothstep(.10, .52, texture2D(uCarve, vCuv).r), lip = clamp(smoothstep(.10, .52, texture2D(uCarve, vCuv + vec2(0., .0011)).r) - cv, 0., 1.); if (cv + lip < .02) discard; diffuseColor.rgb = mix(' + (o.gold ? 'vec3(.62, .40, .13)' : 'vec3(.010, .011, .015)') + ', ' + (o.gold ? 'vec3(.05, .04, .03)' : 'vec3(.46, .48, .55)') + ', lip * step(cv, .5)); diffuseColor.a = max(cv, lip * ' + (o.gold ? '.8' : '.55') + ');' : ''}`)
        .replace('#include <normal_fragment_begin>', `
        vec3 nB = normalize(nW + (tu * (st.r - .5) + tv * (st.g - .5)) * ${(o.bump ?? 1.5).toFixed(2)});
        float sn = smoothstep(.40, .74, mix(nW.y, nB.y, .4) + (st.a - .5) * .8 + (grime - .5) * .35) * (1. - vAux.y);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.46, .53, .62), sn);
        vec3 normal = normalize((viewMatrix * vec4(nB, 0.)).xyz); vec3 nonPerturbedNormal = normal;`)
        .replace('#include <envmap_fragment>', `
        outgoingLight += diffuseColor.rgb * lampAt(vWp) * (.72 + .28 * nB.y);${o.blocks ? `
        { // aurora from the right, glow of the great window on the stone round it
          outgoingLight += diffuseColor.rgb * uAurA * uAurora * .38 * max(dot(nB, vec3(.78, .28, .56)), 0.);
          float wd = length(vWp - vec3(0., 22.6, -54.5)); outgoingLight += diffuseColor.rgb * uWinCol * uWinI * .62 * exp(-max(wd - 8., 0.) * .16) * smoothstep(-.6, .5, dot(nB, normalize(vec3(0., 22.6, -52.) - vWp)));
          outgoingLight *= .62 + .38 * smoothstep(0., 1., st.b) ; }` : ''}
        { vec3 Vw = normalize(cameraPosition - vWp); float fr = pow(clamp(1. - dot(nB, Vw), 0., 1.), 4.);
          outgoingLight += uMoonCol * uMoonGlow * fr * ${o.ice ? '.07' : '.016'} * (.35 + .65 * smoothstep(-.4, .8, dot(nB, uMoonDir)));
          ${o.ice ? 'outgoingLight = outgoingLight * .42 + vec3(.010, .030, .046) * (.4 + .9 * st.a) + directLight.color * pow(max(dot(reflect(-Vw, nB), uMoonDir), 0.), 40.) * .16;' : ''} }
        if (vAux.x > 0.) { float id = fract(sin(dot(floor(vWp.xz * .21 + vWp.y * .07), vec2(12.9, 78.2))) * 43758.5);
          outgoingLight = mix(outgoingLight, vec3(0.), step(.3, vAux.x)); outgoingLight += raw * vAux.x * ${o.lamp ? '(uLampCol * 1.35 + .1) * uFlick0 * 1.6' : 'uWinCol * uWinI * (.80 + .25 * sin(uTime * (.6 + id) + id * 40.)) * (1. + uFlare * 1.6)'}; }`)
        .replace('#include <fog_fragment>', 'gl_FragColor.rgb = worldFog(gl_FragColor.rgb, vWp, cameraPosition);');
    };
    mat.customProgramCacheKey = () => 'w' + JSON.stringify({ ...o, carve: !!o.carve });
    return mat;
  }
  const L = (o = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, ...o });
  const mats = {
    noise: NOISE,
    stone: patchStatic(L(), { blocks: true, scale: .22, bump: 1.15 }),
    prop: patchStatic(L(), { scale: .62, bump: 1.25, lamp: true }),
    ice: patchStatic(L(), { scale: .8, bump: 1.4, ice: true }),
    cloth: patchStatic(L(), { scale: 1.3, bump: .55, rough: .45, local: false }),
    debris: patchStatic(L(), { scale: .9, bump: 1.3, local: true }),
    carved: (tex, gold = false) => patchStatic(new THREE.MeshLambertMaterial({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, transparent: true, depthWrite: false }), { carve: tex, scale: .6, gold }),
    patchFoliage(mat) {
      mat.onBeforeCompile = sh => { Object.assign(sh.uniforms, U, { uLightTex: v(lightTex) });
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
          { vec4 q = vec4(transformed, 1.);
          #ifdef USE_INSTANCING
            q = instanceMatrix * q;
          #endif
            vWp = (modelMatrix * q).xyz; }`);
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; uniform sampler2D uLightTex; uniform vec3 uLampCol; uniform float uFlick0, uFlick1; ${FOG_GLSL} ${lampGLSL}`)
          .replace('#include <map_fragment>', `vec4 tx = texture2D(map, vMapUv); { vec2 td = vMapUv * 400.; float ml = max(0., .5 * log2(max(dot(dFdx(td), dFdx(td)), dot(dFdy(td), dFdy(td))))); tx.rgb /= max(tx.a, .2); tx.a = min(1., tx.a * (1. + ml * .3)); } diffuseColor *= tx;`)
          .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;')
          .replace('#include <envmap_fragment>', 'outgoingLight += diffuseColor.rgb * lampAt(vWp) * .8;')
          .replace('#include <fog_fragment>', 'gl_FragColor.rgb = worldFog(gl_FragColor.rgb, vWp, cameraPosition);'); };
      mat.customProgramCacheKey = () => 'foliage'; return mat;
    },
  };

  // ---- lights: this set never changes in number -------------------------------------
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const moon = new THREE.DirectionalLight(0xffffff, 3); moon.position.copy(LIGHT_DIR).multiplyScalar(60); moon.target.position.set(0, 0, 0); moon.castShadow = true;
  const sm = quality === 'low' ? 1024 : 2048; moon.shadow.mapSize.set(sm, sm); Object.assign(moon.shadow.camera, { left: -26, right: 26, top: 24, bottom: -24, near: 5, far: 110 }); moon.shadow.bias = -.0006; moon.shadow.normalBias = .035; moon.shadow.radius = 2.2;
  const hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  const pts = [new THREE.PointLight(0xffffff, 1, 34, 1.7), new THREE.PointLight(0xffffff, 1, 34, 1.7), new THREE.PointLight(0xffffff, 1, 46, 1.4)];
  pts[0].position.set(0, 6.5, -22.5); pts[1].position.set(0, 15, -13); pts[2].position.set(3, 10, 24); // fires on the stairs, the window, a soft key for faces from the gate
  const ptBase = [230, 420, 120];
  scene.add(moon, moon.target, hemi, ...pts);
  scene.fog = new THREE.FogExp2(0x0a1420, .008);

  // ---- things -----------------------------------------------------------------------------
  const sky = createSky({ noiseTex: NOISE, U }); scene.add(sky);
  const cath = createCathedral({ mats, U, roseTex }); scene.add(cath.group);
  const props = createProps({ mats, U, lightBake, quality }); scene.add(props.group);
  const cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cubeCam = new THREE.CubeCamera(.5, 900, cubeRT); cubeCam.position.set(0, 2, 0); cubeCam.layers.set(1); scene.add(cubeCam);
  const inCube = o => o.traverse(q => q.layers.enable(1));
  inCube(sky); inCube(cath.group); for (const o of props.group.children) if (/fir|forest|pillars|posts/.test(o.name)) o.layers.enable(1); for (const l of [moon, hemi, ...pts]) l.layers.enable(1);
  const ground = createGround({ U, snow, snowTex, iceTex, lightTex, roseTex, envCube: cubeRT.texture, quality }); scene.add(ground);

  let shafts = null;
  // ---- the window's light standing in the freezing air: slices of the pattern between glass and snow
  { const n = 11, p = [], uvs = [], k = []; for (let i = 0; i < n; i++) { const t = (i + 1.4) / (n + .8); for (const [u, w] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) { const W = [u * 7.2, ROSE_Y + w * 7.2, FACADE_Z + .5], G = [u * (11.2 - w * 2.2), .05, -1.5 - w * 17.5]; p.push(lerp(W[0], G[0], t), lerp(W[1], G[1], t), lerp(W[2], G[2], t)); uvs.push(u * .5 + .5, w * .5 + .5); k.push(t); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); g.setAttribute('k', new THREE.Float32BufferAttribute(k, 1));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: Object.assign({ uRose: v(roseTex), uNoise: v(NOISE) }, U),
      vertexShader: 'attribute float k; varying vec2 vUv; varying float vK, vD; varying vec3 vP; void main(){ vUv = uv; vK = k; vP = position; vec4 m = viewMatrix * vec4(position, 1.); vD = -m.z; gl_Position = projectionMatrix * m; }',
      fragmentShader: `varying vec2 vUv; varying float vK, vD; varying vec3 vP; uniform sampler2D uRose, uNoise; uniform vec3 uRoseTint; uniform float uRoseI, uTime, uFlare; uniform vec2 uHands; ${HANDS_GLSL}
        void main(){ float r = length(vUv - .5) * 2.; if (r > 1.) discard; vec3 c = texture2D(uRose, vUv, 3.4).rgb * handMask(vUv * 2. - 1., uHands, .05); float dust = texture2D(uNoise, vP.xy * .045 + vec2(uTime * .011, -uTime * .017) + vP.z * .013).r; dust = .35 + 1.5 * smoothstep(.35, .72, dust);
          gl_FragColor = vec4(c * uRoseTint * uRoseI * dust * (1. - smoothstep(.55, 1., r)) * smoothstep(3., 16., vD) * (1. - .72 * vK) * ${(.30 / n).toFixed(4)} * (1. + uFlare * 2.), 1.); }` }));
    m.frustumCulled = false; m.renderOrder = 70; m.name = 'shafts'; scene.add(m); shafts = m; }

  // ---- mood ---------------------------------------------------------------------------------
  const cur = clone(MOODS.title); let from = null, to = null, tt = 0, td = 1, moodName = 'title', envDirty = 2;
  function clone(m) { const o = {}; for (const k in m) o[k] = m[k].isColor ? m[k].clone() : Array.isArray(m[k]) ? m[k].slice() : m[k]; return o; }
  function mix(a, b, t) { for (const k in cur) { const x = a[k], y = b[k]; if (x.isColor) cur[k].copy(x).lerp(y, t); else if (Array.isArray(x)) for (let i = 0; i < x.length; i++) cur[k][i] = lerp(x[i], y[i], t); else cur[k] = lerp(x, y, t); } }
  const lightDir = LIGHT_DIR.clone(), sunLight = new THREE.Vector3(.60, .36, -.72).normalize();
  const wind = new THREE.Vector3(1.2, 0, .5); let flick = [1, 1], flare = 0, clockK = 0, clockT = 0, doorK = 0, doorT = 0, quake = 0;
  function apply() {
    U.uZenith.value.copy(cur.zenith); U.uHorizon.value.copy(cur.horizon); U.uAurA.value.copy(cur.aurA); U.uAurB.value.copy(cur.aurB); U.uAurora.value = cur.aurora; U.uStars.value = cur.stars; U.uDawn.value = cur.dawn; U.uMoonCol.value.copy(cur.moonCol); U.uMoonGlow.value = cur.moonGlow; U.uFogCol.value.copy(cur.fogCol); U.uFogDen.value = cur.fogDen; U.uMist.value = cur.mist;
    U.uWinCol.value.copy(cur.winCol); U.uWinI.value = cur.winI; U.uLampCol.value.copy(cur.lampCol); U.uRoseTint.value.copy(cur.roseTint); U.uRoseI.value = cur.roseI * (1 + flare * 1.2); U.uFire.value.copy(cur.fire); U.uFlare.value = flare;
    moon.color.copy(cur.moonCol); moon.intensity = cur.moonI; hemi.color.copy(cur.hemiSky); hemi.groundColor.copy(cur.hemiGround); hemi.intensity = cur.hemiI * 2.1;
    lightDir.copy(LIGHT_DIR).lerp(sunLight, cur.dawn).normalize(); moon.position.copy(lightDir).multiplyScalar(60);
    pts[0].color.copy(cur.lampCol); pts[1].color.copy(cur.roseTint); pts[2].color.copy(cur.fillCol);
    pts[0].intensity = ptBase[0] * cur.pointI * flick[1]; pts[1].intensity = ptBase[1] * cur.pointI * cur.roseI * .5 * (1 + flare); pts[2].intensity = ptBase[2] * cur.fillI * 6;
    scene.fog.color.copy(cur.fogCol); scene.fog.density = cur.fogDen * .62; wind.set(cur.wind[0], 0, cur.wind[1]);
  }
  function capture() { const a = renderer.shadowMap.autoUpdate, f = scene.fog, prev = renderer.getRenderTarget(); renderer.shadowMap.autoUpdate = false; const m = U.uMist.value; cubeCam.update(renderer, scene); U.uMist.value = m; renderer.setRenderTarget(prev); renderer.shadowMap.autoUpdate = a; }

  // env map for metal and wet things on the characters (only MeshStandard materials get it)
  let env = null; const pmrem = new THREE.PMREMGenerator(renderer);
  function makeEnv() { capture(); const old = env; env = pmrem.fromCubemap(cubeRT.texture); world.env = env.texture; applyEnv(scene, old && old.texture); if (old) old.dispose(); }
  function applyEnv(root, old) { root.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) if (m.isMeshStandardMaterial && (!m.envMap || m.envMap === old)) { const fresh = !m.envMap; m.envMap = env.texture; if (fresh) m.needsUpdate = true; } }); }

  const mv = [{ x: 0, z: 0, vx: 0, vz: 0, sp: 0, r: .75 }, { x: 0, z: 0, vx: 0, vz: 0, sp: 0, r: 1.5 }]; let first = true, frames = 0;
  const craters = []; let struck = false;
  if (bus && bus.on) { bus.on('p:hurt', d => props.cheer(.45)); bus.on('p:dead', () => props.cheer(2.2)); bus.on('boss:phase', d => { if (d && d.phase === 3) struck = true; props.cheer(1.6); flare = Math.max(flare, 1.2); props.shake(.8); }); bus.on('p:riposte', () => props.duck(1.4)); bus.on('p:deflect', () => props.duck(.45)); bus.on('boss:death', () => props.duck(6)); bus.on('boss:roar', () => { flare = Math.max(flare, .55); }); bus.on('boss:deer', d => props.wakeDeer(d && d.name)); }
  const world = {
    radius: RADIUS, arenaRadius: RADIUS, moon, keyLight: moon, moonDir: MOON_DIR.clone(), lightDir, wind, blizzard: .25, env: null, onBreak: null, props, cathedral: cath, mood: () => moodName, uniforms: U, ground,
    groundHeight: terrain, heightAt: terrain,
    update(dt, time, o = {}) {
      if (typeof time !== 'number') { o = time || o; time = U.uTime.value + dt; }
      U.uTime.value += dt; const t = U.uTime.value; frames++;
      if (to) { tt += dt; const k = clamp(tt / td, 0, 1); mix(from, to, k * k * (3 - 2 * k)); if (k >= 1) { to = null; envDirty = Math.max(envDirty, 1); } }
      flick[0] = 1 + .07 * Math.sin(t * 9.1) * Math.sin(t * 4.3) + .05 * Math.sin(t * 23.7); flick[1] = 1 + .12 * Math.sin(t * 7.3 + 1) * Math.sin(t * 3.1) + .07 * Math.sin(t * 17.9 + 2);
      quake = Math.max(0, quake - dt * 1.6); const dip = quake > .01 ? 1 - quake * .55 * (.5 + .5 * Math.sin(t * 41)) : 1;
      U.uFlick0.value = flick[0] * cur.lamp * dip; U.uFlick1.value = flick[1] * lerp(1, cur.lamp, .6) * dip; flare = Math.max(0, flare - dt * 1.5);
      // the window tells how late it is for you: a minute to twelve as his last change comes, twelve when it does, and on into the morning once he is beaten
      if (moodName === 'victory') clockK += clamp((23.5 - clockK) * dt, 0, 1.05 * dt); else { const late = struck || moodName === 'fight3'; if (clockK > 1.01) clockK = 0; clockK += ((late ? 1 : Math.min(.95, clockT / .72 * .95)) - clockK) * Math.min(1, dt * (late ? 3 : 1.6)); }
      cath.setClock(clockK); doorK += clamp(doorT - doorK, -dt * .55, dt * .55); cath.setDoors(doorK * doorK * (3 - 2 * doorK));
      apply(); world.blizzard = cur.blizzard; { const w = Math.hypot(wind.x, wind.z) || 1; U.uWindDir.value.set(wind.x / w, wind.z / w); U.uWindT.value = (U.uWindT.value + dt * w * 1.7) % 1e5; U.uBliz.value = .12 + .88 * cur.blizzard * (.8 + .2 * Math.sin(t * .5)); }
      if (o.playerPos) U.uHero.value.set(o.playerPos.x, terrain(o.playerPos.x, o.playerPos.z) + 1, o.playerPos.z); const ps = [o.playerPos, o.bossPos]; for (let i = 0; i < 2; i++) { const p = ps[i], m = mv[i]; if (!p) { m.sp = 0; continue; } if (dt > 1e-5) { m.vx = (p.x - m.x) / dt; m.vz = (p.z - m.z) / dt; m.sp = Math.hypot(m.vx, m.vz); if (m.sp > 30) m.sp = 0; } m.x = p.x; m.z = p.z; }
      props.update(dt, t, wind, mv, moodName);
      if (first) { first = false; makeEnv(); envDirty = 0; } else if (envDirty === 1 && !to) { envDirty = 0; capture(); } else if (frames === 40 || frames === 200) applyEnv(scene);
    },
    // push a position out of headstones, posts and the edge of the lake; returns true if it touched something
    collide(pos, r = .4) {
      let hit = false; for (const b of props.breakables) { if (!b.alive || !b.solid) continue; const dx = pos.x - b.x, dz = pos.z - b.z, m = b.r + r, d2 = dx * dx + dz * dz; if (d2 < m * m) { const d = Math.sqrt(d2) || 1e-4; pos.x = b.x + dx / d * m; pos.z = b.z + dz / d * m; hit = true; } }
      const d = Math.hypot(pos.x, pos.z), lim = RADIUS - r; if (d > lim) { pos.x *= lim / d; pos.z *= lim / d; hit = true; } return hit;
    },
    // 0..1: how far a camera may go from -> to before it leaves the clearing or dives into the snow
    cameraClip(a, b) { let k = 1; for (let i = 1; i <= 10; i++) { const t = i / 10, x = lerp(a.x, b.x, t), y = lerp(a.y, b.y, t), z = lerp(a.z, b.z, t); if (Math.hypot(x, z) > 24.4 || y < terrain(x, z) + .28) { k = (i - 1) / 10; break; } } return k; },
    // what a boot lands on: craters are bare ice, the stairs are stone
    surface(x, z) { if (z < -23.2 && Math.abs(x) < 8.5) return 'stone'; for (const c of craters) if ((x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r) return 'ice'; return 'snow'; },
    deerAlive(name) { return props.deerAlive(name); },
    smash(x, z, radius = 1.5, power = 1, dx = 0, dz = 0, by = 'boss') {
      if (power >= .55 && radius >= 1.2) { craters.push({ x, z, r: radius * .5 }); if (craters.length > 26) craters.shift(); }
      const out = props.smash(x, z, radius, power, dx, dz);
      for (const b of out) { if (world.onBreak) world.onBreak(b.type, b.x, b.y + b.h * .5, b.z, power); if (bus) bus.emit('break', { what: b.type, point: new THREE.Vector3(b.x, b.y + b.h * .5, b.z), power, by }); }
      if (by === 'boss' && power >= .62) for (const d of props.smashDeer(x, z, radius, power)) { const point = new THREE.Vector3(d.x, d.y + 1.2, d.z); if (world.onBreak) world.onBreak('stone', d.x, d.y + 1.2, d.z, 1); if (bus) { bus.emit('break', { what: 'stone', point, power: 1, by }); bus.emit('deer:broken', { name: d.name[0] + d.name.slice(1).toLowerCase(), i: d.i, left: props.deer.filter(q => q.alive).length, point }); } } return out.length;
    },
    breakAt(p, r, f = 1) { return world.smash(p.x, p.z, r, f); },
    setMood(name, seconds = 3) { if (typeof name === 'number') name = 'fight' + name; if (name === 'win') name = 'victory'; if (!MOODS[name]) return; moodName = name; if (/title|fight1|fight2/.test(name)) struck = false; doorT = name === 'fight3' || name === 'victory' ? 1 : 0; from = clone(cur); to = MOODS[name]; tt = 0; td = Math.max(.01, seconds); },
    setClock(k) { clockT = clamp(k, 0, 1); }, setDoors(k) { doorT = clamp(k, 0, 1); }, flare(k = 1) { flare = Math.max(flare, k); }, shake(p = .5) { quake = Math.min(1.2, quake + p * .8); props.shake(p); },
    addGrave(x, z, text) { return props.addGrave(x, z, text); }, clearGraves() { props.clearGraves(); },
    reset() { props.reset(); craters.length = 0; clockT = 0; clockK = 0; struck = false; doorT = 0; flare = 0; quake = 0; },
    applyEnv, MOODS,
    // picture quality can change in the options menu while the game runs
    setQuality(q) {
      const size = q === 'low' ? 1024 : 2048; if (moon.shadow.mapSize.x !== size) { moon.shadow.mapSize.set(size, size); if (moon.shadow.map) { moon.shadow.map.dispose(); moon.shadow.map = null; } }
      if (shafts) shafts.geometry.setDrawRange(0, (q === 'low' ? 6 : 11) * 6);
      ground.userData.setQuality(q);
    },
  };
  world.setQuality(quality);
  mix(MOODS.title, MOODS.title, 0); cath.setClock(0); apply();
  return world;
}
export default createWorld;
