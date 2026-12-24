// The snow over the frozen lake. One mesh from the fighting circle out to the hills.
// Reads the snowfield map (what the fight did to the snow) and bares black ice where the snow is gone.
import * as THREE from 'three';
import { fbm, vnoise, smooth, lerp } from './util.js';

export const RADIUS = 22;
export const TERRACE_Z = -31, TERRACE_H = 2.7;

export function terrain(x, z) {
  const r = Math.hypot(x, z);
  if (r < 21.6) return 0;
  // snow bank round the lake
  let h = smooth(21.6, 28, r) * (1.35 + 1.3 * (vnoise(x * 0.16 + 9, z * 0.16) - 0.35));
  h += smooth(26, 60, r) * (fbm(x * 0.03 + 4, z * 0.03 + 8, 4) * 6.5 - 1.6);
  h += smooth(70, 260, r) * (fbm(x * 0.009 + 40, z * 0.009, 4) * 46 - 8);
  // way in from the south, with banks on both sides
  const px = Math.abs(x - 0.8 * Math.sin(z * 0.11) * smooth(26, 40, z));
  if (z > 0) h = lerp(h, 0.12 + smooth(30, 90, z) * 2, (1 - smooth(2.6, 6.5, px)) * smooth(18, 23, z));
  // terrace the cathedral stands on
  const tz = 1 - smooth(TERRACE_Z, -23.5, z), tx = 1 - smooth(37, 52, Math.abs(x));
  const flat = TERRACE_H + 0.12 * (vnoise(x * 0.3, z * 0.3) - 0.5);
  h = lerp(h, lerp(h, flat, tz), tx * (1 - smooth(-130, -190, z) * 0));
  if (z < 0) h = lerp(h, lerp(-0.2, TERRACE_H - 0.35, tz), (1 - smooth(8.2, 9.4, Math.abs(x))) * smooth(20, 23, -z) * (z > TERRACE_Z - 1 ? 1 : 0));
  return h;
}

// shadow of the two clock hands; p = -1..1 across the window, y up; h = their angles
export const HANDS_GLSL = /* glsl */`
float handMask(vec2 p, vec2 h, float w){ float m = 1.;
  for (int i = 0; i < 2; i++) { float a = i == 0 ? h.x : h.y, ln = i == 0 ? 1.0 : .66; vec2 d = vec2(-sin(a), cos(a)); float al = dot(p, d), ac = abs(dot(p, vec2(d.y, -d.x)));
    float th = .055 + .06 * smoothstep(ln * .5, ln * .66, al) * (1. - smoothstep(ln * .66, ln, al));
    m *= 1. - .94 * (1. - smoothstep(th - w * .5, th + w, ac)) * smoothstep(-.22, -.18, al) * (1. - smoothstep(ln - .04, ln, al)); }
  return m * (1. - .9 * (1. - smoothstep(.09, .13, length(p)))); }`;
const FOG_GLSL = /* glsl */`
uniform vec3 uFogCol, uMoonCol, uMoonDir; uniform float uFogDen, uMist, uMoonGlow, uTime;
vec3 worldFog(vec3 col, vec3 wpos, vec3 cam){
  vec3 v = wpos - cam; float dist = length(v); vec3 d = v / max(dist, 1e-3);
  float f = 1. - exp(-pow(dist * uFogDen, 1.35));
  // ground mist: thicker low down and far away
  float m = uMist * .8 * (1. - exp(-dist * .017)) * exp(-max(wpos.y, 0.) * .20) * smoothstep(20., 70., dist);
  f = clamp(f + m * (1. - f), 0., 1.);
  vec3 fc = uFogCol + uMoonCol * uMoonGlow * .06 * pow(max(dot(d, uMoonDir), 0.), 6.);
  return mix(col, fc, f);
}`;
export { FOG_GLSL };

export function createGround({ U, snow, snowTex, iceTex, lightTex, roseTex, envCube, quality = 'high' }) {
  if (!(snow && snow.texture && snow.texture.isTexture)) snow = null;
  // grid: 0.2 m inside the circle, growing to the hills
  const N = 224, inner = 0.84, R0 = 25.5, R1 = 520, K = 5.2;
  const warp = u => { const a = Math.abs(u), s = Math.sign(u); if (a <= inner) return s * a / inner * R0; const t = (a - inner) / (1 - inner); return s * (R0 + (Math.exp(K * t) - 1) / (Math.exp(K) - 1) * (R1 - R0)); };
  const pos = new Float32Array((N + 1) * (N + 1) * 3), nor = new Float32Array(pos.length);
  let k = 0;
  const H = (x, z) => terrain(x, z);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = warp(i / N * 2 - 1), z = warp(j / N * 2 - 1);
    pos[k] = x; pos[k + 1] = H(x, z); pos[k + 2] = z;
    const e = Math.max(0.25, Math.hypot(x, z) * 0.01);
    const dx = (Math.hypot(x, z) < 21) ? 0 : (H(x + e, z) - H(x - e, z)) / (2 * e), dz = (Math.hypot(x, z) < 21) ? 0 : (H(x, z + e) - H(x, z - e)) / (2 * e);
    const l = Math.hypot(dx, 1, dz); nor[k] = -dx / l; nor[k + 1] = 1 / l; nor[k + 2] = -dz / l; k += 3;
  }
  const idx = new Uint32Array(N * N * 6); k = 0;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const a = j * (N + 1) + i, b = a + 1, c = a + N + 1, d = c + 1;
    if ((i + j) & 1) { idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d; }
    else { idx[k++] = a; idx[k++] = c; idx[k++] = d; idx[k++] = a; idx[k++] = d; idx[k++] = b; }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));

  const uniforms = Object.assign({
    uSnowMapTex: { value: snow ? snow.texture : blankTex() }, uSnowSize: { value: snow ? snow.size : 52 }, uSnowRes: { value: snow ? (snow.res || 2048) : 2 },
    uSnowTex: { value: snowTex }, uIceTex: { value: iceTex }, uLightTex: { value: lightTex }, uRose: { value: roseTex }, uEnvCube: { value: envCube },
  }, U);
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  mat.envMapIntensity = 0;
  mat.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', /* glsl */`#include <common>
      uniform sampler2D uSnowMapTex; uniform float uSnowSize; varying vec3 vWp;
      float sdep(vec2 xz){ return texture2D(uSnowMapTex, xz / uSnowSize + .5).r; }`)
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
      { float rr = length(position.xz);
        if (rr < 25.) { float c = sdep(position.xz), e = .2;
          float s = max(max(sdep(position.xz + vec2(e, 0.)), sdep(position.xz - vec2(e, 0.))), max(sdep(position.xz + vec2(0., e)), sdep(position.xz - vec2(0., e))));
          float edge = 1. - smoothstep(22., 25., rr);
          transformed.y += (.075 - .125 * smoothstep(.0, .85, c) + .07 * max(s - c, 0.) * (1. - c)) * edge; } }
      vWp = transformed;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      varying vec3 vWp;
      uniform sampler2D uSnowMapTex, uSnowTex, uIceTex, uLightTex, uRose; uniform samplerCube uEnvCube;
      uniform float uSnowSize, uSnowRes, uRoseI, uFlick0, uFlick1, uSparkle, uCrackGlow, uDawn;
      uniform vec3 uLampCol, uRoseTint; uniform vec2 uHands, uWindDir; uniform float uWindT, uBliz;
      ${FOG_GLSL} ${HANDS_GLSL}
      float gIce, gDep, gSoot, gBlood, gGlint; vec3 gN;`)
      .replace('#include <color_fragment>', /* glsl */`
      vec2 xz = vWp.xz; float rad = length(xz);
      vec3 Vw = normalize(cameraPosition - vWp);
      float camD = length(cameraPosition - vWp);
      vec2 suv = xz / uSnowSize + .5; float tx = 1. / uSnowRes;
      vec4 sm = vec4(0.); vec2 grad = vec2(0.);
      if (rad < 25.5) {
        float ek = tx * (1.2 + camD * .06);
        sm = texture2D(uSnowMapTex, suv);
        float hx = texture2D(uSnowMapTex, suv + vec2(ek, 0.)).r - texture2D(uSnowMapTex, suv - vec2(ek, 0.)).r;
        float hz = texture2D(uSnowMapTex, suv + vec2(0., ek)).r - texture2D(uSnowMapTex, suv - vec2(0., ek)).r;
        grad = vec2(hx, hz) * .13 / (2. * ek * uSnowSize);
      }
      vec4 n1 = texture2D(uSnowTex, xz * .043), n2 = texture2D(uSnowTex, xz * .21 + .3), n3 = texture2D(uSnowTex, xz * 1.35);
      // the wind keeps parts of the lake bare
      float bare = smoothstep(.43, .505, texture2D(uSnowTex, xz * .0125 + vec2(.62, .18)).b + (n2.b - .4) * .22 + (n1.b - .4) * .12) * (1. - smoothstep(15., 19.5, rad));
      float dep = max(sm.r, bare * .97);
      gDep = dep; gSoot = sm.b; gBlood = sm.a;
      gIce = smoothstep(.62, .88, dep + (n3.b - .5) * .3) * step(rad, 25.);
      vec2 slope = (n1.rg - .5) * .55 + (n2.rg - .5) * .5 * (1. - .6 * dep) + (n3.rg - .5) * .34 * (1. - .5 * smoothstep(10., 45., camD));
      vec4 ic = texture2D(uIceTex, xz * .092);
      vec2 par = Vw.xz / max(Vw.y, .18);
      vec4 icD = texture2D(uIceTex, xz * .061 + .37 - par * .035);
      slope = mix(slope, (ic.ba - .5) * .075, gIce);
      gN = normalize(vec3(-slope.x, 1., -slope.y) + vec3(grad.x, 0., grad.y) * 1.15 * (1. - gIce * .8));
      // snow colour
      vec3 snowC = mix(vec3(.150, .205, .275), vec3(.315, .365, .415), smoothstep(.1, .8, n2.b * .5 + n3.b * .3 + n1.b * .3));
      snowC *= mix(vec3(1.), vec3(.56, .69, .86), smoothstep(.04, .6, dep));
      // black ice: depth clouds, trapped white fractures at two depths
      float crackTop = smoothstep(.62, .95, ic.r), crackDeep = smoothstep(.55, .95, icD.r);
      float hitCrack = sm.g;
      vec3 iceC = mix(vec3(.003, .009, .016), vec3(.012, .036, .054), icD.g) + vec3(.10, .17, .21) * crackDeep * .55 + vec3(.34, .45, .52) * crackTop * .26;
      iceC += vec3(.55, .70, .80) * hitCrack * .5;
      vec3 alb = mix(snowC, iceC, gIce);
      alb = mix(alb, vec3(.016, .014, .015), smoothstep(.05, .8, gSoot) * .9);
      float bl = smoothstep(.06, .7, gBlood);
      alb = mix(alb, mix(vec3(.155, .007, .010), vec3(.045, .0015, .003), smoothstep(.35, .95, gBlood)), bl * .93);
      gGlint = (1. - gIce) * (1. - smoothstep(.1, .5, gSoot)) * (1. - bl);
      diffuseColor.rgb = alb;`)
      .replace('#include <normal_fragment_begin>', /* glsl */`
      vec3 nWorld = normalize(inverseTransformDirection(normalize(vNormal), viewMatrix) + vec3(gN.x, 0., gN.z) * 1.);
      vec3 normal = normalize((viewMatrix * vec4(nWorld, 0.)).xyz); vec3 nonPerturbedNormal = normal;`)
      .replace('#include <lights_fragment_end>', /* glsl */`#include <lights_fragment_end>
      vec3 moonL = vec3(0.), moonDirV = vec3(0., 1., 0.);
      #if NUM_DIR_LIGHTS > 0
        moonL = directLight.color; moonDirV = directLight.direction;
      #endif`)
      .replace('#include <envmap_fragment>', /* glsl */`
      // lanterns round the lake and fires, baked, flickering in groups
      vec3 lm = texture2D(uLightTex, xz / 96. + .5).rgb;
      vec3 lampL = uLampCol * (lm.r * uFlick0 + lm.g * uFlick1);
      outgoingLight += diffuseColor.rgb * lampL * (1. - gIce * .6);
      outgoingLight *= mix(1., .35 + .65 * lm.b, .85);
      // the rose window thrown across the snow, with the shadow of the clock hands creeping towards twelve
      { float gz = (vWp.z + 1.5) / 17.5; vec2 rp = vec2(xz.x / (11.2 + gz * 2.2), -gz); float rl = length(rp);
        if (rl < 1.02) {
          vec3 rc = texture2D(uRose, rp * .5 + .5, 2.9).rgb; rc = (rc * rc * 1.5 + rc * .25) * vec3(1.15, .86, .62);
          float hd = handMask(rp, uHands, .03);
          float nl = max(dot(nWorld, normalize(vec3(0., .55, -1.))), 0.) * 1.4;
          outgoingLight += rc * hd * uRoseTint * uRoseI * nl * (1. - smoothstep(.93, 1.02, rl)) * mix(diffuseColor.rgb, vec3(.030), gIce * .85); } }
      // light scattering inside the snow: shadows stay blue and alive
      outgoingLight += (1. - gIce) * diffuseColor.rgb * uMoonCol * .03 * (1. - .5 * gDep);
      float vis = dot(moonL, vec3(.33));
      #ifndef LOW
      // crystals
      { float s1 = texture2D(uSnowTex, xz * 3.1).a, s2 = texture2D(uSnowTex, xz * 2.3 + Vw.xz * .35 + Vw.y * .11).a;
        float gl = smoothstep(.72, .98, s1 * s2 * 1.35) * (1. - smoothstep(7., 26., camD));
        outgoingLight += gGlint * gl * (moonL * 2.1 + lampL * 3. + uMoonCol * .12) * uSparkle; }
      #endif
      // grazing sheen of packed snow towards the moon
      { vec3 Hh = normalize(moonDirV + normalize(vViewPosition)); float sp = pow(max(dot(normal, Hh), 0.), 26.);
        outgoingLight += (1. - gIce) * moonL * sp * .10 * gGlint; }
      // black ice mirrors sky, moon and window
      if (gIce > .01) {
        vec3 In = -Vw, R = reflect(In, normalize(mix(vec3(0., 1., 0.), nWorld, .65))); R.y = abs(R.y);
        float F = .045 + .955 * pow(clamp(1. - Vw.y, 0., 1.), 5.);
        vec3 dir = R;
        if (R.z < -.05) { float tt = (-55. - vWp.z) / R.z; vec3 q = vWp + R * tt; if (abs(q.x) < 30. && q.y < 90.) dir = q - vec3(0., 2., 0.); }
        vec3 rf = textureCube(uEnvCube, dir).rgb;
        rf = min(rf, vec3(3.2)) + moonL * pow(max(dot(normalize(R), uMoonDir), 0.), 500.) * 2.2;
        float rough = clamp(crackTop * .5 + hitCrack * .55 + gBlood * .3, 0., .8);
        vec3 mir = F * .62 * rf * (1. - rough) * (.35 + 1.1 * icD.g); outgoingLight += gIce * mir * (1. - bl * .75) / (1. + max(mir.r, max(mir.g, mir.b)) * 2.6);
        outgoingLight += gIce * hitCrack * uCrackGlow * uLampCol * .8;
      }
      #ifndef LOW
      // spindrift: loose snow snaking downwind, thin on a quiet night, sheets of it in the storm
      { vec2 wd = uWindDir, q = vec2(dot(xz, wd), dot(xz, vec2(-wd.y, wd.x))); q.y += (n1.b - .5) * 2.2;
        float a = texture2D(uSnowTex, vec2(q.x * .017 - uWindT * .017, q.y * .085)).b, b = texture2D(uSnowTex, vec2(q.x * .043 - uWindT * .060, q.y * .23 + .4)).b;
        float dr = smoothstep(.36, .62, a * .62 + b * .38) * uBliz * (.35 + .65 * smoothstep(.3, .6, b));
        outgoingLight = mix(outgoingLight, uMoonCol * (.055 + .05 * vis) + lampL * .12 + uRoseTint * uRoseI * .012, clamp(dr * .62, 0., .7)); }
      #endif
      // wet blood
      { vec3 Hh = normalize(moonDirV + normalize(vViewPosition)); outgoingLight += bl * (1. - gIce) * moonL * pow(max(dot(normal, Hh), 0.), 60.) * .16; }`)
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = worldFog(gl_FragColor.rgb, vWp, cameraPosition);');
  };
  const mesh = new THREE.Mesh(g, mat);
  mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'ground'; mesh.renderOrder = 10;
  mesh.userData.setQuality = q => { const low = q === 'low', had = !!(mat.defines && 'LOW' in mat.defines); if (low === had) return; mat.defines = mat.defines || {}; if (low) mat.defines.LOW = ''; else delete mat.defines.LOW; mat.needsUpdate = true; };
  if (quality === 'low') mesh.userData.setQuality('low');
  mesh.userData.setSnow = s => { uniforms.uSnowMapTex.value = s.texture; uniforms.uSnowSize.value = s.size; uniforms.uSnowRes.value = s.res || 2048; };
  return mesh;
}
function blankTex() { const t = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); t.needsUpdate = true; return t; }
