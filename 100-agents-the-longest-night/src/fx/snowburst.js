// @module key=snowfx order=62
// Snow under force: slam plumes, the travelling snow wall of a shock wave, roll and step puffs, ploughed spray.
// The wall is real geometry (one instanced draw call, lit by the scene's lights); the loose snow goes through the particle engine.
// owner: snowburst
import * as THREE from 'three';
import { MOON_DIR, COLUMNS, POND } from '../world/layout.js';

const TAU = Math.PI * 2;
const MAX_WAVES = 14;
const SEG = 384, ROW = 28;                 // around the ring, across the wave
const SURFACE = 0.12;                      // where the untouched snow lies above y = 0
const DUST = 0xc9d6ee, CLOD = 0xa2b3d4, GLINT = [1.5, 1.9, 2.6];
const EMBER = [5.5, 1.7, 0.35];
const POWDER = [0.47, 0.45, 0.43];         // albedo of the flying powder under blue moonlight: never brighter than the snow it came from

// ---------------------------------------------------------------- the snow wall (GPU)

const NOISE = /* glsl */`
float sbHash(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float sbN(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(sbHash(i),sbHash(i+vec3(1,0,0)),f.x), mix(sbHash(i+vec3(0,1,0)),sbHash(i+vec3(1,1,0)),f.x), f.y),
             mix(mix(sbHash(i+vec3(0,0,1)),sbHash(i+vec3(1,0,1)),f.x), mix(sbHash(i+vec3(0,1,1)),sbHash(i+vec3(1,1,1)),f.x), f.y), f.z);
}
float sbF(vec3 p){ return sbN(p)*.58 + sbN(p*2.17+7.1)*.28 + sbN(p*4.61+3.7)*.14; }
`;

const VERT_PARS = /* glsl */`
attribute vec4 aA;   // centre xyz, time of birth
attribute vec4 aB;   // start radius, end radius, duration, height
attribute vec4 aC;   // direction (yaw), half arc, heat, seed
attribute float aD;  // half width in m if it runs straight ahead, 0 = it opens up as a ring
attribute vec4 aE;   // the gap where somebody went through it: direction, half width in m, depth 0..1; and how soft it is: 0 = a wall, 1 = powder
uniform float uT;
varying vec4 vSb;    // height 0..1, life 0..1, heat, seed
varying vec3 vSw;    // world position
varying vec3 vSx;    // how much of it is there across its arc, row, softness
varying vec3 vSq;    // place on the wall, in its own space: along it (x, y), over it (z). The pattern travels with the wave.
${NOISE}
vec3 sbWave(float u, float v, out float h01, out float life, out float arc, out vec3 q3){
  life = clamp((uT-aA.w)/aB.z, 0., 1.);
  float r = mix(aB.x, aB.y, life), side = u*2.-1., ang, cell;      // cell: distance between two vertices along the crest
  vec2 b;
  if (aD > 0.) {
    ang = aC.x + side*min(1.3, 1.12*aD/max(.6, r));
    float e = side*side*(1.+.5*(sbN(vec3(side*4., aC.w, life*6.))-.5));
    arc = max(0., 1.-e*e)*(.78+.44*sbN(vec3(side*2.7+aC.w*3., life*4., 2.5)));
    b = vec2(side*aD*1.12, 3.);
    cell = aD*2.24/${SEG}.;
  } else {
    float ha = min(3.14159265, aC.y), ref = mix(aB.x, aB.y, .55);
    ang = aC.x + side*ha;
    arc = aC.y > 3.1 ? 1. : 1.-smoothstep(.78, 1., abs(side));
    b = vec2(sin(ang), cos(ang))*ref;
    cell = 2.*ha*ref/${SEG}.;
  }
  float f1 = 1.-smoothstep(.11, .22, cell), f2 = 1.-smoothstep(.05, .09, cell), f3 = 1.-smoothstep(.014, .03, cell);   // nothing finer than the mesh can carry
  vec2 d = vec2(sin(ang), cos(ang));
  float age = life*aB.z, roll = v*3.2 - age*4.2;                 // the surface tumbles forward over the lip
  q3 = vec3(b, roll);
  float n = sbN(vec3(b*.8, aC.w+age*1.6))*.6 + sbN(vec3(b*2.1, aC.w+4.+age*2.8))*.4;
  float spike = mix(.5, sbN(vec3(b*5.2, aC.w+9.+age*5.)), f2);
  float env = smoothstep(0., .09, life)*(1.-smoothstep(.70, 1., life));
  float H = aB.w*env*arc*(.45+.70*n+.40*spike*spike)*(1.+f3*.3*(sbN(vec3(b*9.5, aC.w+17.+age*9.))-.5));
  H *= 1.-aE.z*(1.-smoothstep(aE.y*.4, aE.y*1.2, abs(mod(ang-aE.x+3.14159265, 6.2831853)-3.14159265)*r));
  float w = .45+.55*aB.w, x, y, s = clamp((v-.14)/.86, 0., 1.);
  if (v < .14)      { float q = v/.14;        x = mix(-w-.9, -w, q);              y = .05*q*env;         h01 = 0.; }
  else if (s < .52) { float q = s/.52;        x = mix(-w, -.08, q);               y = H*pow(q, 1.6);     h01 = pow(q, 1.6); }
  else if (s < .74) { float q = (s-.52)/.22;  x = mix(-.08, .30*H, sin(q*1.5708)); y = H*(1.-.2*q*q);    h01 = 1.-.2*q*q; }
  else              { float q = (s-.74)/.26;  x = mix(.30*H, .10, pow(q, .55));    y = H*.8*(1.-q);      h01 = .8*(1.-q); }
  // lumps: a wall of snow is made of clods and billows
  float body = smoothstep(0., .25, s)*(1.-smoothstep(.9, 1., s))*min(1., H*1.6);
  float lump = (sbN(vec3(b*2.7, roll*1.5+aC.w))-.5)*.19*f1 + (sbN(vec3(b*6.3, roll*2.6-aC.w))-.5)*.15*f2 + (sbN(vec3(b*13., roll*3.4+aC.w))-.5)*.10*f3;
  float out_ = smoothstep(.25, .9, s);
  x += lump*body*mix(-.5, 1., out_);
  y = max(0., y + lump*body*(1.-.65*out_));
  return vec3(aA.x+d.x*(r+x), aA.y+y, aA.z+d.y*(r+x));
}
`;

const FRAG_PARS = /* glsl */`
varying vec4 vSb; varying vec3 vSw; varying vec3 vSx; varying vec3 vSq;
uniform vec3 uMoonDir; uniform sampler2D tStatic;
${NOISE}
vec3 sbBump(vec3 p, vec3 n, float h, float face){
  vec3 sx = dFdx(p), sy = dFdy(p);
  vec2 dh = vec2(dFdx(h), dFdy(h));
  vec3 r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1)*face;
  vec3 o = abs(det)*n - sign(det)*(dh.x*r1 + dh.y*r2);
  return dot(o, o) > 1e-24 ? normalize(o) : n;
}
`;

// How much snow is there at this point: 1 = packed, 0 = nothing. Torn at the lip, thin at the end of its life, no hard line at its foot, never in your face.
const CUT = /* glsl */`
  float sbn = sbF(vec3(vSq.xy*2.6, vSq.z*2.1)+vSb.w), sbAlpha;
  {
    float h = vSb.x, life = vSb.y, grain = sbN(vec3(vSq.xy*12., vSq.z*9.)+vSb.w), near = 1.-smoothstep(1.7, 4.3, distance(cameraPosition, vSw));
    float thin = .30*smoothstep(.4,1.,h) + smoothstep(.55,1.,life)*.85 + .20*vSx.z + .62*near + (vSx.y < .14 ? .6-.6*vSx.y/.14 : 0.);
    sbAlpha = smoothstep(thin-.10, thin+.26, sbn*.78+grain*.22)*(1.-.45*smoothstep(.65,1.,h))*(1.-.3*vSx.z);
    sbAlpha *= 1.-smoothstep(.75,.80,vSx.y)*(1.-smoothstep(0.,.24,h));
    sbAlpha *= smoothstep(0., .45, vSx.x)*(1.-near*near);
    if (sbAlpha < .02) discard;
  }
`;

function patchVertex(shader, normals) {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\n' + VERT_PARS)
    .replace('#include <beginnormal_vertex>', /* glsl */`
      float sbH, sbL, sbA; vec3 sbQ;
      vec3 sbP = sbWave(position.x, position.y, sbH, sbL, sbA, sbQ);
      vec3 objectNormal = vec3(0.,1.,0.);
      { float a,b,c; vec3 q;
        vec3 pu = sbWave(position.x+.003, position.y, a,b,c,q) - sbP;
        vec3 pv = position.y < .97 ? sbWave(position.x, position.y+.024, a,b,c,q) - sbP : sbP - sbWave(position.x, position.y-.024, a,b,c,q);
        vec3 nn = cross(pv, pu);
        objectNormal = length(nn) > 1e-7 ? normalize(nn) : vec3(0.,1.,0.);
      }`)
    .replace('#include <begin_vertex>', /* glsl */`
      ${normals ? '' : 'float sbH, sbL, sbA; vec3 sbQ; vec3 sbP = sbWave(position.x, position.y, sbH, sbL, sbA, sbQ);'}
      vec3 transformed = ${normals ? 'sbP' : 'aE.w > .5 ? vec3(0., -60., 0.) : sbP'};       // loose powder throws no shadow
      vSb = vec4(sbH, sbL, aC.z, aC.w); vSw = sbP; vSx = vec3(sbA, position.y, aE.w); vSq = sbQ;`);
}

function makeWaveMesh(uniforms, moonShadow) {
  const geo = new THREE.InstancedBufferGeometry();
  const pos = new Float32Array((SEG + 1) * ROW * 3), idx = [];
  for (let i = 0, k = 0; i <= SEG; i++) for (let j = 0; j < ROW; j++) { pos[k++] = i / SEG; pos[k++] = j / (ROW - 1); pos[k++] = 0; }
  for (let i = 0; i < SEG; i++) for (let j = 0; j < ROW - 1; j++) {
    const a = i * ROW + j, b = a + ROW;
    idx.push(a, a + 1, b, b, a + 1, b + 1);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(idx);
  const attrs = {};
  for (const [name, n] of [['aA', 4], ['aB', 4], ['aC', 4], ['aD', 1], ['aE', 4]]) {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX_WAVES * n), n);
    a.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(name, attrs[name] = a);
  }
  geo.instanceCount = 0;
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);

  const mat = new THREE.MeshStandardMaterial({ color: 0xa9b8d0, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, transparent: true, depthWrite: true, forceSinglePass: true });
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms, { tStatic: moonShadow() });
    patchVertex(s, true);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + CUT)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        float sbLip = smoothstep(.45, 1., vSb.x), sbAO = 1.-.34*smoothstep(.70, .80, vSx.y)*(1.-smoothstep(0., .6, vSb.x)), sbBack;
        vec2 sbEdge = abs(vSw.xz)/32., sbMoonlit = mix(texture2D(tStatic, vSw.xz/64.+.5).rg, vec2(1.), smoothstep(.93, 1., max(sbEdge.x, sbEdge.y)));
        diffuseColor.rgb *= (.80+.38*sbn)*(.87+.26*sbN(vec3(vSq.xy*21., vSq.z*15.)+vSb.w))*mix(1., .74, vSb.z);
        diffuseColor.a = sbAlpha;`)
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
        { // snow scatters light: whatever side you see of it looks nearly like the ground it was torn from
          vec3 up = (viewMatrix*vec4(0., 1., 0., 0.)).xyz;
          normal = sbBump(-vViewPosition, normal, .10*sbF(vec3(vSq.xy*7.5, vSq.z*6.))+.028*sbN(vec3(vSq.xy*27., vSq.z*22.)), faceDirection);
          sbBack = 1.-smoothstep(-.35, .45, dot(normal, (viewMatrix*vec4(uMoonDir, 0.)).xyz));
          normal = normalize(mix(normal, up, .66)+up*.001);
        }`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('vDirectionalShadowCoord[ i ] ) : 1.0;', 'vDirectionalShadowCoord[ i ] ) : 1.0;\n\t\tdirectLight.color *= sbMoonlit.x;'))
      .replace('#include <aomap_fragment>', /* glsl */`
        reflectedLight.indirectDiffuse *= sbAO*mix(.45, 1., sbMoonlit.y);
        reflectedLight.indirectDiffuse += diffuseColor.rgb*vec3(.010, .019, .042)*sbAO;
        reflectedLight.directDiffuse *= sbAO;
        #if NUM_DIR_LIGHTS > 0
        { // the moon shines through it, most of all through the thin torn lip
          float through = pow(clamp(dot(normalize(vSw-cameraPosition), uMoonDir)*.5+.5, 0., 1.), 5.);
          reflectedLight.directDiffuse += BRDF_Lambert(diffuseColor.rgb)*directionalLights[0].color*(sbMoonlit.x*uMoonDir.y*sbBack*sbAO*(.40+sbLip*(.25+.42*through)));
        }
        #endif`)
      .replace('#include <emissivemap_fragment>', /* glsl */`#include <emissivemap_fragment>
        if (vSb.z > 0.) { // phase 2: the floor burns under it, so it glows from below, in patches, like snow thrown over coals
          float low = 1.-smoothstep(0., .8, vSb.x), patch_ = smoothstep(.36, .70, sbn);
          totalEmissiveRadiance += vSb.z*vec3(1.05,.25,.035)*(low*low*(.16+.84*patch_)+.07*patch_)*(1.-vSb.y*.6);
        }`);
  };
  mat.customProgramCacheKey = () => 'snowburst-wall';

  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    patchVertex(s, false);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + FRAG_PARS)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + CUT + 'if (sbAlpha < .42) discard;');
  };
  depth.customProgramCacheKey = () => 'snowburst-wall-depth';

  const mesh = new THREE.Mesh(geo, mat);
  mesh.customDepthMaterial = depth;
  mesh.name = 'snow-wall';
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = false;                // its own shadow would turn the side you see into rock; still things shade it through the ground's shadow map
  return { mesh, geo, attrs };
}

// ---------------------------------------------------------------- module

export default function create(G) {
  let P = null, SPR = null;
  const uniforms = {
    uT: { value: 0 },
    uMoonDir: { value: new THREE.Vector3(...MOON_DIR).normalize() },
  };
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;
  const wall = makeWaveMesh(uniforms, () => G.snow?.uniforms?.tStatic || { value: white });
  G.scene.add(wall.mesh);

  let T = 0, lastBlast = -9;
  const live = [];            // { slot, end, handle }
  const freeSlots = Array.from({ length: MAX_WAVES }, (_, i) => i);

  const R = (a, b) => a + Math.random() * (b - a);
  const tmp = new THREE.Vector3();
  const v3 = (p) => (p && p.isVector3 ? p : Array.isArray(p) ? tmp.set(p[0], p[1], p[2]) : tmp.set(p?.x || 0, p?.y || 0, p?.z || 0));

  function put(o) {
    let slot = freeSlots.length ? Math.min(...freeSlots) : -1;
    if (slot >= 0) freeSlots.splice(freeSlots.indexOf(slot), 1);
    else { const old = live.shift(); old.handle.alive = false; slot = old.slot; }      // all in use: the oldest one goes
    const { attrs } = wall, t0 = T + (o.delay || 0);
    attrs.aA.setXYZW(slot, o.x, SURFACE * 0.4, o.z, t0);
    attrs.aB.setXYZW(slot, o.r0, o.r1, o.time, o.height);
    attrs.aC.setXYZW(slot, o.yaw || 0, o.arc ?? 4, o.heat || 0, Math.random() * 40);
    attrs.aD.setX(slot, o.width || 0);
    attrs.aE.setXYZW(slot, 0, 1, 0, o.soft || 0);
    for (const k in attrs) attrs[k].needsUpdate = true;
    const handle = { alive: true, slot, x: o.x, z: o.z, r0: o.r0, r1: o.r1, time: o.time, t0 };
    live.push({ slot, handle });
    count();
    return handle;
  }
  function count() { let n = 0; for (const w of live) n = Math.max(n, w.slot + 1); wall.geo.instanceCount = n; wall.mesh.visible = n > 0; }
  // An unused slot must draw nothing: no height, no width, far below the ground.
  function clearSlot(i) {
    wall.attrs.aA.setXYZW(i, 0, -50, 0, 0); wall.attrs.aB.setXYZW(i, 0, 0.01, 0.01, 0);
    wall.attrs.aA.needsUpdate = wall.attrs.aB.needsUpdate = true;
  }
  for (let i = 0; i < MAX_WAVES; i++) clearSlot(i);

  // How much loose snow lies here: 1 = fresh, little on the swept floor, next to nothing on the ice of the pond.
  function loose(x, z) {
    if (Math.hypot(x - POND.x, z - POND.z) < POND.r - 0.4) return 0.12;
    return 1 - 0.7 * Math.min(1, G.snow?.depthAt?.(x, z) || 0);
  }

  // One soft cloud of blown snow. The simulated, relightable puffs if they are there, a plain sprite if not.
  const C = {};
  function cloud(x, y, z, vx, vy, vz, size0, size1, life, alpha, { delay = 0, drag = 2.4, rise = -0.6, wind = 0.25, f0 = 0.6, f1 = 0.98, ground, color = POWDER, heat = 0, fadeIn = 0.04 } = {}) {
    if (G.puffs?.emit) {
      C.x = x; C.y = y; C.z = z; C.vx = vx; C.vy = vy; C.vz = vz; C.size0 = size0; C.size1 = size1 * 1.12; C.life = life; C.alpha = alpha * 0.95;
      C.delay = delay; C.drag = drag; C.rise = rise; C.wind = wind; C.f0 = f0; C.f1 = f1; C.ground = ground; C.color = color; C.heat = heat; C.cool = 2.6; C.fadeIn = fadeIn; C.erode = 0.10;
      G.puffs.emit(C);
    } else if (P) {
      P.burst(1, { pos: [x, y, z], vel: [vx, vy, vz], speed: 0, life, size: size0 * 0.75, sizeEnd: size1 * 0.75, color: DUST, alpha: alpha * 0.7, fadeIn, fadeOut: 0.8, gravity: -rise, drag, turb: 0.25, rot: [0, TAU], spin: [-1, 1], sprite: SPR.SNOWPUFF, lit: 1, floor: 0, delay });
    }
  }
  const clouds = (n) => Math.max(1, Math.round(n * (G.quality === 'low' ? 0.5 : G.quality === 'medium' ? 0.75 : 1)));

  /** Clods of packed snow: they fly, land, roll a little and stay for a moment. */
  function clods(n, pos, s) {
    if (P) P.burst(n, { pos, speed: [1, 4], life: [0.6, 1.3], size: [0.03, 0.09], color: CLOD, alpha: 1, fadeOut: 0.2, gravity: 11, drag: 0.35, rot: [0, TAU], spin: [-9, 9], sprite: SPR.CHUNK, mode: 'tumble', lit: hot() ? 0.85 : 0.5, floor: 0.07, bounce: 0.2, dir: [0, 1, 0], cone: 1, ...s });
  }
  /** Jets: powder torn upward in thin streaks, gone in half a second. steep 0 = flat along the ground .. 1 = straight up */
  function jets(n, x, z, r, speed, steep, { dx = 0, dz = 0, size = 0.2, alpha = 0.42, delay = 0 } = {}) {
    if (!P) return;
    for (let i = 0; i < n; i++) {
      const a = ((i + Math.random()) / n) * TAU, sx = Math.sin(a), sz = Math.cos(a), k = Math.min(0.97, Math.max(0.05, steep + R(-0.22, 0.22)));
      const v = speed * R(0.45, 1), up = Math.sin(k * 1.5708) * v, flat = Math.cos(k * 1.5708) * v, o = r * R(0.15, 0.75);
      P.burst(1, { pos: [x + sx * o, SURFACE, z + sz * o], vel: [sx * flat + dx, up, sz * flat + dz], speed: 0, life: R(0.32, 0.62), size: size * R(0.5, 1.1), sizeEnd: size * R(1.8, 3), stretch: 0.075, color: DUST, alpha: alpha * R(0.6, 1), fadeIn: 0, fadeOut: 0.85, gravity: 8.5, drag: 1.5, sprite: SPR.SNOWPUFF, lit: 1, floor: 0, delay });
    }
  }
  const glitter = (n, pos, r) => P && P.burst(n, { pos, spread: r, spreadY: 0.6, dir: [0, 1, 0], cone: 1.2, speed: [0.5, 3], life: [1, 2.3], size: [0.012, 0.026], color: GLINT, alpha: 0.9, fadeIn: 0.15, fadeOut: 0.6, gravity: 0.7, drag: 1.7, turb: 0.5, sprite: SPR.STAR, add: 1, lit: 0, floor: 0 });
  const embers = (n, pos, r) => P && P.burst(n, { pos, spread: r, spreadY: 0, dir: [0, 1, 0], cone: 0.9, speed: [3, 9], life: [0.6, 1.5], size: [0.03, 0.07], sizeEnd: 0.01, color: EMBER, colorEnd: [1.4, 0.2, 0.03], alpha: 1, fadeOut: 0.5, gravity: 3, drag: 1.2, turb: 0.6, sprite: SPR.EMBER, add: 1, floor: 0.08, bounce: 0.3 });

  // A straight wall ploughs a trench: cut it piece by piece, just behind the front.
  const cutSpec = { type: 'furrow', x: 0, z: 0, x2: 0, z2: 0, sx: 1, depth: 0.85, rim: 0.7 };
  function carveLane(h) {
    const r = h.r0 + (h.r1 - h.r0) * Math.min(1, (T - h.t0) / h.time);
    if (r - h.cut < 0.9 || !G.snow?.stamp) return;
    const sx = Math.sin(h.yaw), sz = Math.cos(h.yaw);
    cutSpec.x = h.x + sx * h.cut; cutSpec.z = h.z + sz * h.cut; cutSpec.x2 = h.x + sx * r; cutSpec.z2 = h.z + sz * r;
    cutSpec.sx = h.width * 1.7; cutSpec.depth = 0.9 * (1 - 0.45 * (r / h.r1));
    G.snow.stamp(cutSpec);
    h.cut = r;
  }

  const api = {
    /**
     * A wall of snow running outward at constant speed: radius(t) = r0 + (r1 - r0) * t / time. Its front is the hit line.
     * { pos, r0=1, r1=14, time=1.2, height=0.95, yaw=0, arc (half angle, rad; leave out = full ring), width (half width in m: runs
     *   straight ahead along yaw instead of opening up), heat 0..1 (phase 2), carve=true (blow the snow off the floor behind it) }
     */
    shockwave({ pos, r0 = 1, r1 = 14, time = 1.2, height = 0.95, yaw = 0, arc, width = 0, heat = 0, delay = 0, soft = 0, carve = true } = {}) {
      const p = v3(pos), x = p.x, z = p.z, len = r1 - r0, speed = len / time, hot = heat > 0.5;
      if (hot) height *= 0.72;                               // in phase 2 the flames stand on it: a lower wall leaves them room
      const h = put({ x, z, r0, r1, time, height, yaw, arc, width, heat, delay, soft });
      h.radius = () => h.r0 + (h.r1 - h.r0) * Math.min(1, Math.max(0, (T - h.t0) / h.time));
      h.main = true; h.speed = speed; h.height = height;
      const half = width ? 0 : arc ?? Math.PI;
      // the powder that rolls along with the wall and boils over its lip
      let n = clouds((width ? 18 : Math.min(22, 7 + r1 * 1.4) * (half / Math.PI)) * (hot ? 0.6 : 1));
      for (let i = 0; i < n; i++) {
        const a = width ? yaw : yaw + ((i + R(0.1, 0.9)) / n * 2 - 1) * half, sx = Math.sin(a), sz = Math.cos(a), off = width ? ((i + Math.random()) / n * 2 - 1) * 0.92 * width : 0;
        const sp = speed * (width ? R(0.94, 1) : R(0.86, 0.98)), r = r0 + (width ? R(-0.6, 0.25) : 0.2);
        cloud(x + sx * r + sz * off, SURFACE + (width ? R(0.1, 0.85) : height * R(0.25, 0.6)), z + sz * r - sx * off, sx * sp, R(0.1, 0.5), sz * sp, width ? R(0.4, 0.6) : R(0.6, 0.9), width ? R(1, 1.45) : R(1.3, 1.9) + height * 0.5 + r1 * 0.05, time * R(0.95, 1.25), width ? R(0.48, 0.62) : R(0.34, 0.5), { drag: 0.04, rise: 0, wind: 0, delay: delay + R(0, 0.08), f0: width ? 0.4 : 0.5, f1: 0.96, heat: heat * R(0, 0.5) });
      }
      // what it leaves in the air behind it
      n = clouds((width ? 6 : 4 + r1 * 0.6) * (width ? 1 : half / Math.PI));
      for (let i = 0; i < n; i++) {
        const k = R(0.1, 0.9), a = width ? yaw : yaw + R(-half, half), sx = Math.sin(a), sz = Math.cos(a), off = width ? R(-0.8, 0.8) * width : 0, r = r0 + len * k;
        cloud(x + sx * r + sz * off, SURFACE + height * 0.4, z + sz * r - sx * off, sx * speed * 0.3, R(0.3, 1), sz * speed * 0.3, R(0.6, 1), R(1.7, 2.6), R(0.6, 0.95), R(0.2, 0.32), { delay: delay + k * time, drag: 2.2, rise: -0.3 });
      }
      n = Math.round((width ? 44 : 40 + r1 * 5) * (width ? 1 : half / Math.PI));
      for (let i = 0; i < n; i++) {
        const k = 0.04 + 0.86 * ((i + Math.random()) / n), a = width ? yaw : yaw + R(-half, half), sx = Math.sin(a), sz = Math.cos(a), off = width ? R(-0.9, 0.9) * width : 0, r = r0 + len * k;
        const at = [x + sx * r + sz * off, SURFACE + height * R(0.5, 0.95), z + sz * r - sx * off];
        clods(1, at, { vel: [sx * speed * 0.5, R(0.8, 2.6), sz * speed * 0.5], speed: [0.1, 1], cone: Math.PI, size: [0.03, 0.1], delay: delay + k * time });
        if (heat > 0 && i % 3 === 0) embers(1, at, 0.1);
      }
      if (width) Object.assign(h, { width, carve, yaw, cut: r0 + 0.4 });
      else if (carve) G.snow?.shock?.({ x, z, r0, r1, time, depth: 0.85, yaw, arc: arc || 0, delay });
      return h;
    },

    /** The same wall, straight down a lane: { pos, yaw, half = half width, len, speed, height }. Live 'wave' hits get it by themselves. */
    lane({ pos, yaw = 0, half = 0.95, len = 14, speed = 15, height = 1.1, heat = 0, delay = 0 } = {}) {
      return api.shockwave({ pos, r0: 0, r1: len, time: len / speed, height, yaw, width: half * 1.05, heat, delay });
    },

    /** Something heavy meets the ground. power 0..1+ ; opt: { r (m), dir: [x, z], kind: 'crozier'|'sack'|'body'|'gift', heat 0..1 } */
    slam(pos, power = 1, opt = {}) {
      const p = v3(pos), x = p.x, z = p.z, y = SURFACE;
      const r = Math.min(3.4, opt.r ?? 1 + power), heat = opt.heat || 0, dx = opt.dir ? opt.dir[0] : 0, dz = opt.dir ? opt.dir[1] : 0;
      const flat = opt.kind === 'sack' || opt.kind === 'body';
      // the ground itself is pushed outward in a low ridge, and streaks of powder leap up from the middle
      put({ x, z, r0: r * 0.3, r1: r * (flat ? 1.65 : 1.4), time: 0.3 + 0.08 * power, height: (flat ? 0.52 : 0.4) * (0.45 + 0.6 * power), heat, soft: 1 });
      const n0 = Math.round(26 + 40 * power);
      if (flat) jets(n0, x, z, r, 5 + 4.5 * power, 0.42, { dx: dx * 2, dz: dz * 2, size: 0.24 });
      else { jets(n0 * 0.55, x, z, r * 0.5, 6 + 6.5 * power, 0.84, { dx: dx * 2, dz: dz * 2 }); jets(n0 * 0.45, x, z, r * 0.8, 5 + 4 * power, 0.5, { dx: dx * 2, dz: dz * 2 }); }
      // the plume
      let n = clouds(3 + 3 * power);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + R(-0.4, 0.4), sx = Math.sin(a), sz = Math.cos(a), o = R(0.4, 2.4);
        cloud(x + sx * r * 0.25, y + 0.3, z + sz * r * 0.25, sx * o + dx * 2, R(3, 5.5) * (0.5 + power * 0.6), sz * o + dz * 2, R(0.7, 1), R(1.7, 2.5) * (0.6 + power * 0.4), R(0.55, 0.95), R(0.36, 0.5), { drag: 2.7, rise: -3.2, f0: 0.42, heat: heat * R(0.1, 0.9) });
      }
      // the ring that rolls out along the ground
      n = clouds(6 + 5 * power);
      for (let i = 0; i < n; i++) {
        const a = ((i + Math.random()) / n) * TAU, sx = Math.sin(a), sz = Math.cos(a), sp = R(5, 7.5 + 4 * power) * (flat ? 1.2 : 1);
        cloud(x + sx * r * 0.45, y + 0.12, z + sz * r * 0.45, sx * sp + dx * 3, R(0, 0.4), sz * sp + dz * 3, R(0.5, 0.8), R(1.7, 2.6), R(0.5, 0.85), R(0.26, 0.38), { drag: 3.3, rise: -0.4 });
      }
      clods(24 + 44 * power, [x, y, z], { spread: r * 0.5, spreadY: 0, dir: [dx * 0.6, 1, dz * 0.6], cone: 0.95, speed: [3, 6 + 5 * power], life: [0.8, 1.7], size: [0.04, 0.08 + 0.1 * power] });
      glitter(10 + 16 * power, [x, y + 0.6, z], r);
      if (heat > 0) embers(22 * heat * (0.5 + power), [x, y, z], r * 0.5);
    },

    /** The crozier's whole length lands: snow jumps up along the line a -> b, running outward from a. */
    slamLine(a, b, power = 1, heat = 0) {
      const ax = a.x, az = a.z, bx = b.x, bz = b.z, len = Math.hypot(bx - ax, bz - az) || 0.01;
      const nx = (bz - az) / len, nz = -(bx - ax) / len, steps = Math.max(3, Math.round(len / 0.7));
      for (let i = 0; i < steps; i++) {
        const k = (i + 0.5) / steps, x = ax + (bx - ax) * k, z = az + (bz - az) * k, delay = k * 0.07;
        for (const side of [-1, 1]) {
          cloud(x + nx * side * 0.15, SURFACE + 0.1, z + nz * side * 0.15, nx * side * R(1.5, 3.5), R(1.5, 4) * power, nz * side * R(1.5, 3.5), R(0.4, 0.6), R(1.1, 1.8), R(0.45, 0.8), R(0.3, 0.42), { drag: 2.5, rise: -2.6, delay });
          clods(3, [x, SURFACE, z], { vel: [nx * side * R(1, 3), R(3, 6) * power, nz * side * R(1, 3)], speed: [0, 1.2], size: [0.04, 0.12], delay });
        }
      }
      jets(24 * power, bx, bz, 0.7, 9 * power, 0.75);
    },

    /** A roar, or the push of a teleport: air drives the loose snow outward along the ground, no wall. */
    blast(pos, power = 1) {
      if (T - lastBlast < 0.3) return;                         // one roar can arrive by two ways
      lastBlast = T;
      const p = v3(pos), x = p.x, z = p.z, n = clouds(26 * power);
      for (let i = 0; i < n; i++) {
        const a = ((i + Math.random()) / n) * TAU, sx = Math.sin(a), sz = Math.cos(a), sp = R(9, 16) * (0.6 + 0.4 * power), o = R(0.8, 1.6);
        cloud(x + sx * o, SURFACE + R(0.1, 0.4), z + sz * o, sx * sp, R(0, 0.7), sz * sp, R(0.5, 0.8), R(1.8, 2.8), R(0.7, 1.15), R(0.22, 0.34), { drag: 2, rise: -0.1, delay: R(0, 0.12) });
      }
      glitter(24 * power, [x, SURFACE + 0.8, z], 3);
    },

    /** The player throws themself through the snow: a kick at the start, a trail, a puff where they come up. dir = [x, z] */
    rollPuff(pos, dir = [0, 0]) {
      const p = v3(pos), x = p.x, z = p.z, [dx, dz] = dir, some = loose(x + dx * 1.5, z + dz * 1.5);
      for (let i = 0; i < 6; i++) {
        const k = i / 5, end = i === 0 || i === 5, v = 2.6 - k * 1.2;
        if (some < 0.3 && i % 2) continue;
        cloud(x + dx * k * 3.1 + R(-0.2, 0.2), SURFACE + 0.12, z + dz * k * 3.1 + R(-0.2, 0.2), dx * v + R(-0.5, 0.5), R(0.5, 1.3), dz * v + R(-0.5, 0.5), 0.38, end ? R(1.2, 1.6) : R(0.9, 1.2), R(0.45, 0.7), (end ? 0.48 : 0.32) * (0.6 + 0.4 * some), { drag: 2.8, rise: -0.8, f0: 0.45, delay: k * 0.36 });
      }
      clods(20 * some, [x + dx * 0.8, SURFACE, z + dz * 0.8], { spread: 0.45, spreadY: 0, vel: [dx * 3, 1.7, dz * 3], cone: 1.2, speed: [0.6, 2.4], life: [0.45, 0.8], size: [0.03, 0.075], bounce: 0.1 });
      clods(8 * some, [x + dx * 3, SURFACE, z + dz * 3], { spread: 0.35, spreadY: 0, vel: [dx * 1.6, 0.8, dz * 1.6], cone: 1.2, speed: [0.5, 1.8], life: [0.4, 0.7], size: [0.025, 0.055], bounce: 0.1, delay: 0.36 });
    },

    /** Any foot. weight: 0.1 = the player walking, 1 = Santa. dir = [x, z] of travel (snow is kicked along it) */
    footPuff(pos, weight = 0.1, dir = [0, 0]) {
      const p = v3(pos), x = p.x, z = p.z, w = Math.min(1.4, weight), some = loose(x, z), n = w > 0.4 ? clouds(3 + 4 * w) : some > 0.3 ? 1 : 0;
      for (let i = 0; i < n; i++) {
        const a = R(0, TAU), o = w > 0.4 ? 0.3 * w : 0.05, sp = w > 0.4 ? R(1, 2.8) * w : 0.3;
        cloud(x + Math.sin(a) * o, SURFACE + 0.06, z + Math.cos(a) * o, Math.sin(a) * sp + dir[0] * (0.8 + w), 0.3 + 0.5 * w, Math.cos(a) * sp + dir[1] * (0.8 + w), 0.2 + 0.4 * w, 0.55 + 1.1 * w, 0.32 + 0.4 * w, (0.15 + 0.15 * w) * (0.3 + 0.7 * some), { drag: 3, rise: -0.6 });
      }
      clods((3 + 12 * w) * some, [x, SURFACE, z], { spread: 0.08 + 0.3 * w, spreadY: 0, vel: [dir[0] * (1 + w), 0.8, dir[1] * (1 + w)], speed: [0.5, 1.4 + 2.6 * w], life: [0.4, 0.8], size: [0.018, 0.035 + 0.07 * w], bounce: 0.1 });
    },

    /** Something ploughs through the snow. vel = [x, z] m/s. The module calls it for crozier, sack and blade by itself. */
    drag(pos, vel, amount = 1) {
      const p = v3(pos), sp = Math.hypot(vel[0], vel[1]);
      if (sp < 0.8) return;
      const nx = vel[1] / sp, nz = -vel[0] / sp, some = loose(p.x, p.z);
      if (some < 0.2) return;
      for (const side of [-1, 1]) {
        if (amount >= 0.5) cloud(p.x + nx * side * 0.12, SURFACE + 0.08, p.z + nz * side * 0.12, vel[0] * 0.3 + nx * side * R(0.6, 1.8), R(0.4, 1 + sp * 0.1), vel[1] * 0.3 + nz * side * R(0.6, 1.8), 0.3 + 0.15 * amount, 0.8 + 0.55 * amount, R(0.4, 0.7), (0.22 + 0.08 * amount) * some, { drag: 2.6, rise: -0.8 });
        clods((2 + amount * 1.5) * some, [p.x, SURFACE, p.z], { vel: [vel[0] * 0.4 + nx * side * R(0.8, 2.4), R(1, 2 + sp * 0.18), vel[1] * 0.4 + nz * side * R(0.8, 2.4)], speed: [0, 0.6], life: [0.4, 0.8], size: [0.02, 0.045 + 0.04 * amount], bounce: 0.1 });
      }
    },

    /** The knight's blade buries itself at the end of a heavy swing: a fan of snow leaves along the cut (sparks where the floor is bare). */
    chop(pos, power = 0.7, yaw = 0) {
      const p = v3(pos), x = p.x, z = p.z, fx = Math.sin(yaw), fz = Math.cos(yaw), some = loose(x, z);
      if (some < 0.45) G.fx?.burst?.('sparks', new THREE.Vector3(x, SURFACE, z), { n: 5 + 8 * power });
      if (some < 0.2) return;
      put({ x: x - fx * 0.25, z: z - fz * 0.25, r0: 0.2, r1: 1.1 + 0.9 * power, time: 0.26 + 0.06 * power, height: (0.26 + 0.2 * power) * (0.5 + 0.5 * some), yaw, arc: 1.7, soft: 0.6 });
      jets(16 + 20 * power, x, z, 0.35, 5 + 4 * power, 0.68, { dx: fx * 1.6, dz: fz * 1.6, size: 0.2, alpha: 0.5 });
      for (let i = 0, n = clouds(4 + 5 * power); i < n; i++) {
        const a = yaw + ((i + Math.random()) / n * 2 - 1) * 1.9, s = R(1.6, 3.4 + 1.6 * power);
        cloud(x, SURFACE + 0.1, z, Math.sin(a) * s, R(1.4, 3.2) * (0.5 + 0.5 * power), Math.cos(a) * s, R(0.35, 0.5), R(1.1, 1.5 + 0.4 * power), R(0.4, 0.7), R(0.34, 0.46), { drag: 2.8, rise: -2.4, f0: 0.42 });
      }
      clods((14 + 20 * power) * (0.4 + 0.6 * some), [x, SURFACE, z], { spread: 0.25, spreadY: 0, vel: [fx * 1.5, 2.4 + power, fz * 1.5], speed: [0.5, 2 + 2.5 * power], cone: 1.3, life: [0.45, 0.9], size: [0.02, 0.05 + 0.03 * power], bounce: 0.1 });
    },

    /** Steel meets iron: the shock knocks a thin ring of dust out from under both of them. */
    clash(pos) {
      const p = v3(pos), x = p.x, z = p.z, n = clouds(12);
      for (let i = 0; i < n; i++) {
        const a = ((i + 0.5) / n) * TAU, sx = Math.sin(a), sz = Math.cos(a);
        cloud(x + sx * 0.5, SURFACE + 0.1, z + sz * 0.5, sx * 7, 0.2, sz * 7, 0.32, R(0.9, 1.25), R(0.3, 0.45), 0.22, { drag: 5, rise: 0, wind: 0.1 });
      }
    },

    /** Snow slides off something (his shoulders, a branch, a column). */
    shed(pos, n = 12, spread = 0.6) {
      const p = v3(pos), x = p.x, y = p.y, z = p.z;
      clods(n, [x, y, z], { spread, spreadY: 0.15, dir: [0, -1, 0], cone: 1.2, speed: [0.1, 0.6], life: [0.7, 1.4], size: [0.018, 0.05], gravity: 5, drag: 1.1, bounce: 0 });
      for (let i = 0; i < n * 0.25; i++) cloud(x + R(-spread, spread), y - 0.1, z + R(-spread, spread), 0, -0.6, 0, 0.25, R(0.7, 1), R(0.6, 1), 0.2, { drag: 1.4, rise: -0.8, ground: false });
    },

    /** Somebody stands in the way of a wave: it breaks open around them and runs on with the gap. Returns true if there was one. */
    part(pos, half = 1.1, depth = 1, splash = 1) {
      const p = v3(pos), x = p.x, z = p.z;
      for (const w of live) {
        const h = w.handle;
        if (!h.main) continue;
        const dx = x - h.x, dz = z - h.z, d = Math.hypot(dx, dz);
        if (Math.abs(d - h.radius()) > 1.7) continue;
        if (h.gap && h.width) return true;                        // it is broken already
        const ang = Math.atan2(dx, dz), ux = dx / (d || 1), uz = dz / (d || 1), v = h.speed * 0.45;
        // a ring gets a gap; a narrow wall running straight at you breaks down altogether
        h.gap = { ang, half: h.width ? h.width * 3 : half, depth: h.width ? 0.86 : depth, k: 0 };
        if (h.width) for (let i = 0; i < 4; i++) cloud(x + uz * R(-0.8, 0.8) * h.width - ux * 0.3, SURFACE + R(0.2, 0.8), z - ux * R(-0.8, 0.8) * h.width - uz * 0.3, ux * v * R(0.4, 1) + R(-1, 1), R(0.8, 2.2) * splash, uz * v * R(0.4, 1) + R(-1, 1), R(0.5, 0.7), R(1.3, 1.8), R(0.4, 0.65), 0.28, { drag: 2.4, rise: -2 });
        for (const side of [-1, 1]) {
          const px = uz * side, pz = -ux * side;
          for (let i = 0; i < 2; i++) cloud(x + px * 0.5, SURFACE + R(0.2, 0.7), z + pz * 0.5, px * R(2, 4) + ux * v, R(1, 2.4) * splash, pz * R(2, 4) + uz * v, 0.5, R(1.3, 1.8), R(0.45, 0.7), 0.29, { drag: 2.6, rise: -2 });
          clods(12 * splash, [x + px * 0.4, SURFACE + 0.3, z + pz * 0.4], { spread: 0.25, vel: [px * 2.6 + ux * v, 2.4 * splash, pz * 2.6 + uz * v], speed: [0.4, 2.2], cone: Math.PI, size: [0.025, 0.09] });
        }
        return true;
      }
      return false;
    },

    /** The blow travels through the ground: snow slides off the candy-cane columns near it. */
    shake(x, z, power = 1, reach = 16) {
      for (const c of COLUMNS) {
        const d = Math.hypot(c.x - x, c.z - z);
        if (d > reach || (!c.broken && G.props?.isBroken?.(c.i))) continue;      // one that fell in this fight has nothing left to shed
        const k = 1 - d / reach, ux = c.hook[0] - c.x, uz = c.hook[2] - c.z;
        const go = () => { for (let i = 0; i < 3; i++) api.shed([c.x + ux * i * 0.35, c.top - 0.1, c.z + uz * i * 0.35], 4 + 12 * k * power, 0.4); };
        if (G.after) G.after(0.08 + d / 60, go); else go();
      }
    },

    waves: live,
  };

  // ---------------------------------------------------------------- the fight talks, the snow answers

  const hot = () => ((G.boss?.phase ?? 1) >= 2 ? 1 : 0);
  const on = (name, fn) => G.bus?.on?.(name, fn);

  on('impact', (e) => {
    if (!e?.pos) return;
    const power = Math.min(1.3, e.power ?? 0.7);
    if (power >= 0.7) api.shake(e.pos.x, e.pos.z, power, 10 + 12 * power);
    if (e.kind === 'foot') api.slam(e.pos, power * 0.55, { r: e.r ?? 1 });
    else if (e.kind === 'gift' || e.kind === 'coal') api.slam(e.pos, power * 0.7, { r: e.r ?? 1.4, heat: 0.7 });
    else api.slam(e.pos, power, { r: e.r, kind: e.kind, heat: hot() * 0.8 });
  });
  // Every live 'ring' or running 'wave' attack in combat gets its wall of snow. The wall is steered by the attack's own clock,
  // so what the player sees and what hits them is the same line.
  const seen = new WeakSet(), driven = [];
  function followAttacks() {
    const list = G.combat?.active;
    if (list) for (const atk of list) {
      const s = atk.shape;
      if (!s || seen.has(atk) || (s.k !== 'ring' && s.k !== 'wave') || atk.from === 'player') continue;
      seen.add(atk);
      if (s.visual === false) continue;
      const c = typeof s.c === 'function' ? s.c() : s.c, yaw = (typeof s.yaw === 'function' ? s.yaw() : s.yaw) || 0;
      if (!c) continue;
      const heat = atk.fire || s.fire || hot() ? 1 : 0, speed = s.speed || (s.k === 'ring' ? 10 : 14);
      const r0 = s.k === 'ring' ? s.r0 ?? 0.4 : 0, r1 = s.k === 'ring' ? s.r1 ?? 10 : s.len || 10, small = s.k === 'ring' && r1 < 5;      // small = the last push of a slam that throws its own snow
      const wave = api.shockwave({
        pos: [c.x, 0, c.z], r0, r1, time: (r1 - r0) / speed, height: small || s.k === 'wave' ? 0.5 : Math.min(1.35, (s.h ?? 0.8) + 0.2), soft: small || s.k === 'wave' ? 0.6 : 0, yaw, heat,
        arc: s.k === 'ring' && s.arc != null ? s.arc / 2 : undefined, width: s.k === 'wave' ? (s.hx || 1) * 1.05 : 0,
      });
      driven.push({ atk, wave, r0, speed, ring: s.k === 'ring' });
    }
    for (let i = driven.length - 1; i >= 0; i--) {
      const d = driven[i];
      if (!d.atk.live || !d.wave.alive) { driven.splice(i, 1); continue; }
      const t = d.ring ? (d.atk.ringR - d.r0) / d.speed : d.atk.t;
      if (Math.abs(T - t - d.wave.t0) > 0.012) { d.wave.t0 = T - t; wall.attrs.aA.setW(d.wave.slot, d.wave.t0); wall.attrs.aA.needsUpdate = true; }
    }
  }
  on('player:roll', () => {
    const p = G.player; if (!p?.pos) return;
    const s = Math.hypot(p.vel?.x || 0, p.vel?.z || 0);
    api.rollPuff(p.pos, s > 0.2 ? [p.vel.x / s, p.vel.z / s] : [Math.sin(p.yaw || 0), Math.cos(p.yaw || 0)]);
  });
  // His voice alone moves the snow (the roar that opens phase 2 brings its own wall, see above).
  on('boss:clip', (e) => {
    const b = G.boss?.pos; if (!b || (e.name !== 'roar' && e.name !== 'scream') || /^p2_(full|short)/.test(e.clip || '')) return;
    api.blast([b.x, 0, b.z], e.name === 'roar' ? 0.9 : 0.55);
  });
  // The wave meets the player: a clean roll cuts a gap into it, a guard splits it, a body only slows it down.
  const meets = (half, depth, splash) => () => { if (G.player?.pos) api.part(G.player.pos, half, depth, splash); };
  on('player:perfect', meets(1.5, 1, 1.3));
  on('player:dodge', meets(1.15, 0.95, 1));
  on('player:block', meets(0.95, 0.9, 1.3));
  on('player:hurt', meets(0.8, 0.75, 1.5));
  on('player:step', (e) => {
    if (!e?.pos || (e.speed ?? 0) < 1) return;
    const p = G.player, s = Math.hypot(p?.vel?.x || 0, p?.vel?.z || 0) || 1;
    api.footPuff(e.pos, 0.04 + Math.min(1, e.speed / 7) * 0.12, [(p?.vel?.x || 0) / s, (p?.vel?.z || 0) / s]);
  });
  on('boss:step', (e) => { if (e?.pos) api.footPuff(e.pos, 0.55 + (e.weight ?? 0.5) * 0.5); });
  on('player:deflect', () => { if (G.player?.pos) api.clash(G.player.pos); });
  on('player:land', (e) => { if (e?.pos) api.slam(e.pos, 0.32 * (e.power ?? 1), { r: 0.9, kind: 'body' }); });          // thrown down hard
  on('boss:stagger', () => { const lp = G.boss?.lockPoint; if (lp) api.shed([lp.x, lp.y + 0.8, lp.z], 22, 0.9); });      // his knee landing comes as 'impact'
  on('boss:move', () => {
    const lp = G.boss?.lockPoint; if (!lp) return;
    api.shed([lp.x, lp.y + 0.75, lp.z], 9, 0.7);
  });
  on('p2:roar', (e) => {                                    // the blow itself comes as 'impact'
    const b = G.boss?.pos; if (!b || e?.skipped) return;
    const full = e?.full !== false;
    api.shockwave({ pos: [b.x, 0, b.z], r0: 0.6, r1: full ? 16 : 6.5, time: full ? 0.9 : 0.45, height: full ? 1.2 : 0.9, heat: 1 });
    api.shake(b.x, b.z, 1.3, 50);
  });

  // You brake hard out of a run: your heels throw snow the way you were going.
  let fast = 0, wasX = 0, wasZ = 0;
  function skid(dt) {
    const p = G.player, v = p?.vel;
    if (!v || dt <= 0) return;
    const s = Math.hypot(v.x || 0, v.z || 0);
    if (s > fast) { fast = s; wasX = v.x / s; wasZ = v.z / s; } else fast = Math.max(s, fast - 26 * dt);
    if (fast > 4.6 && s < 1.6 && p.state !== 'roll' && p.hp > 0) {
      const some = loose(p.pos.x, p.pos.z);
      for (let i = 0; i < 3 * some; i++) cloud(p.pos.x + wasX * 0.35 + R(-0.15, 0.15), SURFACE + 0.08, p.pos.z + wasZ * 0.35 + R(-0.15, 0.15), wasX * R(1.6, 3) + R(-0.4, 0.4), R(0.5, 1), wasZ * R(1.6, 3) + R(-0.4, 0.4), 0.25, R(0.8, 1.1), R(0.35, 0.55), 0.24, { drag: 3, rise: -1 });
      clods(12 * some, [p.pos.x + wasX * 0.3, SURFACE, p.pos.z + wasZ * 0.3], { spread: 0.18, spreadY: 0, vel: [wasX * 3, 1.3, wasZ * 3], speed: [0.3, 1.6], life: [0.4, 0.75], size: [0.02, 0.06], bounce: 0.1 });
      fast = 0;
    }
  }

  // Things that plough: the crozier's hook, its butt, the sack. Spray by distance travelled, not by frame.
  const ploughs = [
    { get: () => G.boss?.crozier?.tip, top: 0.35, amount: 1, last: new THREE.Vector3(), acc: 0, seen: false },
    { get: () => G.boss?.crozier?.base, top: 0.35, amount: 0.7, last: new THREE.Vector3(), acc: 0, seen: false },
    { get: () => G.boss?.sack?.pos, top: (G.boss?.sack?.r ?? 1) + 0.35, amount: 1.6, last: new THREE.Vector3(), acc: 0, seen: false },
    { get: () => G.player?.sword?.tip, top: 0.22, amount: 0.25, last: new THREE.Vector3(), acc: 0, seen: false, blade: true },
  ];
  const vel2 = [0, 0];
  let chop = 0, chopUntil = 0;                              // a heavy swing is on its way down
  on('player:swing', (e) => { chop = e.heavy && e.id !== 'riposte' ? 0.5 + 0.7 * (e.charge || 0) : 0; chopUntil = T + 0.5; });
  function plough(dt) {
    if (dt <= 0) return;
    for (const w of ploughs) {
      const p = w.get();
      if (!p) { w.seen = false; continue; }
      const dx = p.x - w.last.x, dz = p.z - w.last.z, d = Math.hypot(dx, dz);
      if (w.blade && chop && w.seen && p.y < 0.17 && w.last.y >= 0.17) {
        if (T < chopUntil) { api.chop(p, chop, G.player.yaw || 0); G.cam?.shakeAt?.(p, 0.05 + 0.1 * chop, 8); G.bus.emit('player:chop', { pos: p, power: chop }); }
        chop = 0;
      }
      if (w.seen && p.y < w.top && d < 3) {
        w.acc += d;
        const step = w.amount > 1 ? 0.35 : 0.42;
        if (w.acc > step && d / dt > 1.2) {
          vel2[0] = THREE.MathUtils.clamp(dx / dt, -12, 12); vel2[1] = THREE.MathUtils.clamp(dz / dt, -12, 12);
          api.drag(p, vel2, w.amount);
          w.acc = 0;
        }
      }
      w.last.copy(p); w.seen = true;
    }
  }

  return Object.assign(api, {
    async init() {
      try { ({ P, SPR } = await import('./particles.js')); } catch { P = null; }
    },
    update(dt) {
      T += dt;
      uniforms.uT.value = T;
      followAttacks();
      for (let i = live.length - 1; i >= 0; i--) {
        if (T >= live[i].handle.t0 + live[i].handle.time) {
          live[i].handle.alive = false;
          clearSlot(live[i].slot);
          freeSlots.push(live[i].slot);
          live.splice(i, 1);
          count();
        }
      }
      for (const w of live) {
        const h = w.handle, g = h.gap;
        if (h.width && h.carve && !g) carveLane(h);
        if (g && g.k < 1) { g.k = Math.min(1, g.k + dt / 0.07); wall.attrs.aE.setXYZ(w.slot, g.ang, g.half, g.depth * g.k); wall.attrs.aE.needsUpdate = true; }
      }
      // The mesh stays in the scene for the first frames so its shader is compiled behind the loading screen.
      if (!live.length && G.frame > 5) wall.mesh.visible = false;
      plough(dt);
      skid(dt);
    },
    reset() {
      for (const w of live) { w.handle.alive = false; clearSlot(w.slot); freeSlots.push(w.slot); }
      live.length = 0; driven.length = 0; count();
      for (const w of ploughs) { w.seen = false; w.acc = 0; }
      fast = 0; chop = 0;
    },
    dispose() { G.scene.remove(wall.mesh); wall.geo.dispose(); wall.mesh.material.dispose(); },
  });
}
