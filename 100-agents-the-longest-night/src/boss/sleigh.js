// @module key=sleigh order=36
// THE WILD HUNT. His eight reindeer and the sleigh, burnt to soot and ember, still running because he says so.
// This file is the team itself: how it looks, how it runs down out of the sky, across the arena and away, and what
// happens when it meets the player. When and where it runs is decided in boss/moves/sleigh.js.
//
//   launch({x, z, yaw, warn, dmg, id, onHit}) -> lane    the team passes over the point x,z in direction yaw.
//       The nose is at the edge of the arena exactly `warn` seconds later; the snow shows the lane until then.
//   lane.live, lane.broken, lane.eta (seconds until the nose is at x,z)        clear()       SPEED
// Bus: sleigh:launch {x,z,yaw,eta}   sleigh:pass {pos}   sleigh:broken {pos}
import * as THREE from 'three';
import { MOON_DIR } from '../world/layout.js';
import { loadBin as fetchBin } from '../bin.js';

export const SPEED = 33;
const TEAMS = 2, DEER = 8, SCALE = 0.9, SIDE = 0.84;
const PAIR_Z = [15.1, 11.8, 8.5, 5.2];            // lead pair first
const NOSE = 17, TAIL = -2.4, HALF = (NOSE - TAIL) / 2, MID = (NOSE + TAIL) / 2;
const EDGE = 25.5, HALF_W = 1.3, STRIDE_HZ = 3.7;
const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

async function loadMesh(url) {
  const buf = await fetchBin(url);
  const len = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))), base = 4 + len;
  const T = { Float32Array, Int8Array, Uint8Array, Uint16Array, Uint32Array }, g = new THREE.BufferGeometry();
  for (const k in head) {
    const { o, n, t } = head[k], a = new T[t](buf, base + o, n);
    if (k === 'index') g.setIndex(new THREE.BufferAttribute(a, 1));
    else g.setAttribute(k, new THREE.BufferAttribute(a, k === 'position' ? 3 : k === 'aLeg' ? 1 : 4, k !== 'position'));
  }
  return g;
}

const NOISE = /* glsl */`
float gH(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p, p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float gN(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(mix(gH(i),gH(i+vec3(1,0,0)),f.x), mix(gH(i+vec3(0,1,0)),gH(i+vec3(1,1,0)),f.x), f.y),
             mix(mix(gH(i+vec3(0,0,1)),gH(i+vec3(1,0,1)),f.x), mix(gH(i+vec3(0,1,1)),gH(i+vec3(1,1,1)),f.x), f.y), f.z); }
`;
// The gallop: every joint turns in the plane of the leg, deepest joint first, about the pivots the mesh was sculpted with.
const GAIT = /* glsl */`
attribute float aLeg; attribute vec4 aW;
vec3 gR(vec3 p, vec2 o, float a){ float s = sin(a), c = cos(a), y = p.y-o.x, z = p.z-o.y; return vec3(p.x, o.x+y*c-z*s, o.y+y*s+z*c); }
void gallop(inout vec3 p, inout vec3 n, float ph){
  float leg = floor(aLeg*3.+.5), right = mod(leg, 2.); bool hind = leg > 1.5;
  float f = fract(ph - (hind ? right*.09 : .43+right*.12))*6.2831853;
  float swing = -cos(f), fold = pow(max(0., -sin(f)), .8), push = max(0., sin(f));
  vec4 a = hind ? vec4(swing*.8+.08, fold*.95-push*.12, -fold*1.45+push*.1, fold*1.0+push*.25)
                : vec4(swing*.86-.14, -fold*.6, fold*1.9, fold*.9-push*.2);
  a *= aW;
  p = gR(p, hind ? vec2(.2,-.95) : vec2(.2,.5), a.w); p = gR(p, hind ? vec2(.76,-1.06) : vec2(.7,.56), a.z);
  p = gR(p, hind ? vec2(1.24,-.6) : vec2(1.2,.46), a.y); p = gR(p, hind ? vec2(1.68,-.82) : vec2(1.62,.62), a.x);
  float b = ph*6.2831853, rump = -.24*cos(b)*aBody.y, neck = (.13*sin(b+1.)+.1)*aBody.x, pitch = .12*sin(b+.7);
  p = gR(p, vec2(1.7,-.05), rump); p = gR(p, vec2(1.8,.62), neck); p = gR(p, vec2(1.5,0.), pitch);
  p.y += .19*sin(b-.9)+.16;
  float t = a.x+a.y+a.z+a.w+rump+neck+pitch, s = sin(t), c = cos(t); n = vec3(n.x, n.y*c-n.z*s, n.y*s+n.z*c);
}`;
const FRAG = /* glsl */`
uniform float uT; uniform vec3 uMoon; varying vec3 vP; varying vec3 vNw; varying vec3 vWp; varying vec4 vB; varying vec4 vI; varying float vFray;
${NOISE}
vec3 metal(vec3 N, vec3 V){ vec3 R = reflect(-V, N);
  return mix(vec3(.50,.14,.035), vec3(.045,.06,.12), smoothstep(-.5,.25,R.y))+vec3(1.,.42,.12)*pow(max(0., 1.-abs(R.y-.12)), 10.)*.6+vec3(.75,.88,1.2)*pow(max(dot(R,uMoon),0.), 48.)*3.; }
vec3 ghost(){
  vec3 N = normalize(vNw+vec3(0.,1e-5,0.)), V = normalize(cameraPosition-vWp);
#ifdef SLEIGH
  // planks: lengthwise under the belly and round the dash, stacked on the flanks
  vec3 bn = abs(cross(dFdx(vP), dFdy(vP))); float flank = step(bn.y+bn.z, bn.x), pk = mix(vP.x, vP.y+.11, flank)*4.4, along = vP.z+(1.-flank)*vP.y*.6, aa = clamp(fwidth(pk)*1.5, .02, .45), row = floor(pk);
#endif
  float slow = gN(vP*2.6+vec3(vI.w*17., -uT*.7, uT*2.6)), fine = gN(vP*8.1+vec3(vI.w*31., uT*.6, uT*4.2)), n = slow*.62+fine*.38;
#ifdef SLEIGH
  float solid = step(.5, vI.x); // the wreck stays wood until the lens all but touches it
#else
  float solid = 0.;
#endif
  float lens = smoothstep(mix(2.7, 1.3, solid), mix(1.1, .5, solid), distance(cameraPosition, vWp)), cut = vI.y*1.12+vFray*.46-.02+lens*1.1; if (n < cut) discard;
  float edge = (cut > .01 ? smoothstep(.10, 0., n-cut) : 0.)*(1.-min(1., lens*2.5));
  float nv = min(abs(dot(N,V)), 1.), rim = pow(max(1.-nv, 0.), 3.), moon = max(dot(N,uMoon), 0.), ao = clamp(vB.w, 0., 1.), mat = vB.z, heat = vI.z;
  float where = smoothstep(.46,.74, gN(vP*1.5+vI.w*23.)), vein = max(0., 1.-abs(gN(vP*vec3(3.4,3.4,2.5)+vI.w*9.+fine*.22)*2.-1.)); vein = pow(vein, 34.)*(.12+where)+.35*pow(max(0., 1.-abs(gN(vP*9.+5.)*2.-1.)), 40.)*where;
  float breathe = .72+.28*sin(uT*7.+vI.w*20.+vP.z*2.), hollow = pow(max(1.-ao, 0.), 2.6);
  vec3 hot = vec3(1.,.36,.07), deep = vec3(1.,.085,.012);
  vec3 col = vec3(.011,.012,.016)*(.4+ao);
#ifndef SLEIGH
  col += vec3(.42,.54,.86)*(moon*.15*ao+rim*(.3+.7*ao)*1.05+.012*ao);
  float glow = heat*breathe*(vein*1.7+hollow*.85);
#else
  float wood = 1.-smoothstep(.1,.25,mat), iron = smoothstep(.1,.25,mat)*(1.-smoothstep(.38,.46,mat)), cloth = smoothstep(.4,.48,mat)*(1.-smoothstep(.55,.62,mat));
  float burnt = clamp(vI.x, 0., 1.), charred = burnt*clamp(wood+cloth, 0., 1.), inner = smoothstep(.92,1.2,vP.y); // coals lie in the tub, not under its belly
  float seam = smoothstep(.90-aa, .99, abs(fract(pk)-.5)*2.), grain = smoothstep(.72-aa, .99, abs(fract(pk*3.+gN(vec3(along*1.5, row*3., 2.))*1.6)-.5)*2.)*burnt;
  float split = smoothstep(.70-aa, .99, abs(fract(along*13.+row*.41+gN(vP*7.)*2.2)-.5)*2.)*smoothstep(.42,.62, gN(vec3(pk*3.1, along*5., row*2.)))*burnt, ridge = max(seam, max(grain*.45, split*.6));
  float alive = smoothstep(.50,.76, gN(vP*1.5+vec3(3., -uT*.05, vI.w*9.))), torn = 0.;
  if (burnt > .5 && wood > .5) { // some planks are gone, with splintered ends that still burn
    float h = fract(sin(row*12.9898+flank*78.233)*43758.5453), gone = step(.45, h);
    float d = abs(along-mix(-1.5, 1.7, fract(h*7.31)))-gone*(.25+.6*fract(h*3.17))+gN(vec3(fract(pk)*6., along*3., row*5.))*.34;
    if (gone > .5 && d < 0.) discard;
    torn = gone*smoothstep(.10, 0., d);
  }
  col += vec3(.42,.54,.86)*(moon*.15*ao+rim*(.3+.7*ao)*1.05*(1.-iron*.45)+.012*ao)*(1.-burnt*.6);
  float glow = heat*breathe*(vein*1.7*(1.-iron*.65)+hollow*.85*(.15+.85*inner));
  col += wood*(1.-burnt)*vec3(.20,.022,.024)*(moon*.5+.10+rim*.5)*ao*(1.-seam*.7);
  col += iron*(vec3(.50,.55,.66)*metal(N,V)*.9+vec3(.34,.38,.46)*(moon*.2+rim*.35));
  col += cloth*vec3(.09,.07,.06)*(moon*.8+.1)*ao*(1.-burnt*.7); glow = min(glow*(1.+cloth*.3), 1.1);
  col = mix(col, vec3(.017,.014,.013)*(.35+.65*ao)*(1.-ridge*.8)+vec3(.42,.54,.86)*(moon*.11*ao*(1.-ridge)+rim*.15)+vec3(.30,.10,.03)*max(0., .35-N.y*.65)*.10
    +vec3(.10,.10,.105)*smoothstep(.5,.75,gN(vP*7.))*max(N.y, 0.)*(.2+moon), charred);
  glow = mix(glow, min(heat*(mix(seam+grain*.28+split*.40, vein*1.3, cloth)*alive*1.25+alive*alive*.05+torn*1.3+hollow*inner*alive*.35)*(.7+.3*breathe), 1.25), charred);
  float lamp = smoothstep(.6,.66,mat)*(1.-smoothstep(.7,.8,mat))*(1.-burnt*.85), gold = smoothstep(.9,.98,mat), dull = 1.-burnt*.6;
#endif
#ifndef SLEIGH
  // harness straps, cut out of the hide along the planes they were sculpted on
  float b1 = abs(dot(vP.yz-vec2(1.8,.86), vec2(.64,.77)))/.055, b2 = abs(dot(vP.yz-vec2(1.6,.16), vec2(.12,.99)))/.05;
  float b3 = max(abs(vP.y-1.62-.06*vP.z)/.036, abs(vP.z+.1)/.95), b4 = max(abs(dot(vP.yz-vec2(2.2,1.68), vec2(-.45,.89)))/.022, step(vP.z,1.2)*9.);
  float bd = min(min(b1,b2), min(b3,b4)), strap = (1.-smoothstep(.88,1.02,bd))*(1.-step(.5,mat)), trim = smoothstep(.60,.70,bd)*strap;
  col = mix(col, vec3(.020,.014,.012)*(.4+ao)+vec3(.42,.54,.86)*(moon*.05+rim*.25), strap)+trim*vec3(1.,.64,.28)*metal(N,V)*1.2; glow *= 1.-strap*.8;
  float lamp = smoothstep(.6,.66,mat)*(1.-smoothstep(.7,.8,mat)), hard = smoothstep(.9,.98,mat), bone = hard*step(2.28,vP.y), gold = hard-bone, dull = 1.;
  col = mix(col, vec3(.20,.19,.185)*(.07+moon*.85)+vec3(.42,.54,.86)*rim*.55, bone); glow = mix(glow, heat*(smoothstep(3.7,4.75,vP.y)*.42+vein*.8*where), bone);
#endif
  col = mix(col, vec3(1.,.64,.28)*metal(N,V)*1.5*dull+vec3(.42,.54,.86)*rim*.3*dull, gold); glow *= 1.-gold;
  col += mix(deep, hot, clamp(glow*.5,0.,1.))*glow*2.3;
  col += mix(deep, hot, .35)*edge*edge*heat*2.3;
  col += lamp*hot*heat*6.*(.8+.2*breathe);
  return clamp(col, 0., 14.);
}`;

export default function create(G) {
  const uT = { value: 0 }, uMoon = { value: new THREE.Vector3(...MOON_DIR).normalize() };
  const root = new THREE.Group(); root.name = 'wildhunt'; G.scene.add(root);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), sc = new THREE.Vector3(SCALE, SCALE, SCALE);

  function ghostMaterial(sleigh) {
    const m = new THREE.MeshBasicMaterial({ color: 0xffffff }); m.defines = sleigh ? { SLEIGH: 1 } : {};
    m.onBeforeCompile = (s) => {
      s.uniforms.uT = uT; s.uniforms.uMoon = uMoon;
      s.vertexShader = `attribute vec4 aBody; attribute vec4 iA; varying vec3 vP; varying vec3 vNw; varying vec3 vWp; varying vec4 vB; varying vec4 vI; varying float vFray;\n${sleigh ? '' : GAIT}\n` + s.vertexShader.replace('#include <begin_vertex>', `
        vec3 transformed = position, gn = normal.xyz; vP = position; vB = aBody; vI = iA;
        ${sleigh ? 'vFray = (smoothstep(-.6,-2.6,position.z)*.8+smoothstep(.5,.0,position.y)*.25)*(1.-iA.x*.7)+iA.x*smoothstep(3.02,3.5,position.z)*3.;'
          : 'vFray = max(aW.z*.55+aW.w*.5, smoothstep(-.75,-1.4,position.z)*.8); gallop(transformed, gn, iA.x);'}
        mat4 gm = modelMatrix*instanceMatrix; vNw = mat3(gm)*gn; vWp = (gm*vec4(transformed,1.)).xyz;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG}`).replace('#include <opaque_fragment>', 'outgoingLight = ghost();\n#include <opaque_fragment>');
    };
    m.customProgramCacheKey = () => 'wildhunt' + (sleigh ? 1 : 0);
    return m;
  }

  // ---------- snow thrown aside + soot dragged behind: one mesh of soft veils ----------
  function veilGeometry() {
    const K = [], I = [];
    const sheet = (kind, nu, nv) => { const b = K.length / 3; for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) K.push(i / nu, j / nv, kind); for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = b + i * (nv + 1) + j; I.push(a, a + nv + 1, a + 1, a + 1, a + nv + 1, a + nv + 2); } };
    sheet(-1, 56, 6); sheet(1, 56, 6); sheet(-1.4, 56, 6); sheet(1.4, 56, 6); sheet(2, 30, 5); sheet(3, 30, 5); sheet(4, 30, 5);
    const g = new THREE.InstancedBufferGeometry(); g.setIndex(I);
    g.setAttribute('position', new THREE.Float32BufferAttribute(K, 3)); return g;
  }
  const veilMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uT },
    vertexShader: `attribute vec4 iA; attribute vec4 iP; uniform float uT; varying vec3 vK; varying vec4 vI; varying float vD; ${NOISE}
      void main(){ float u = position.x, w = position.y, k = position.z; vK = position; vI = iA; vec3 p; float sd = sign(k);
        if (abs(k) < 1.5) { float outer = abs(k) > 1.2 ? 1. : 0., g = smoothstep(0., .42, u);
          float wob = gN(vec3(u*11.+uT*7., w*2.4, k*7.+iA.w*9.)), z = mix(16.6, -13., u);
          p = vec3(sd*(1.05+outer*.5+w*(.5+1.7*g+outer*.9)+(wob-.5)*.8*w), w*(.55+1.9*g-outer*.7*g)*(.5+wob), z-w*w*2.4-outer*1.4);
        } else { float a = (k-3.)*1.05, r = mix(.7, 2.5, u), h = (w-.5)*2.*r; vec2 d = vec2(sin(a), cos(a));
          vec3 o = vec3(gN(vec3(u*5.+uT*5., 1., iA.w*7.)), gN(vec3(u*5.+uT*5., 7., iA.w*7.)), 0.)-.5; p = vec3(d.x*h, 1.7+d.y*h+u*1.1, mix(1.2, -21., u))+o*u*2.6; }
        vec4 mv = viewMatrix*instanceMatrix*vec4(p, 1.); vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform float uT; varying vec3 vK; varying vec4 vI; varying float vD; ${NOISE}
      void main(){ float u = vK.x, w = vK.y, k = vK.z, s = vI.w*13., near = smoothstep(1.4, 7.5, vD); // no hard sheets right in front of the lens
        if (abs(k) < 1.5) { float n = gN(vec3(u*26.+uT*16., w*3.2-uT*2.2, k*5.+s))*.6+gN(vec3(u*61.+uT*30., w*8.-uT*4., s))*.4;
          float a = smoothstep(w*.58-.02, w*.58+.42, n)*smoothstep(0., .07, u)*smoothstep(1., .5, u)*smoothstep(1., .7, w)*smoothstep(-.02, .22, w)*vI.x*near*.46;
          vec3 c = mix(vec3(.24,.31,.47), vec3(.62,.72,.95), smoothstep(.22,.75,n)*(.55+.45*w))+vec3(1.,.26,.05)*vI.z*pow(max(1.-w, 0.), 6.)*.22;
          gl_FragColor = vec4(c*a, a);
        } else { float n = gN(vec3(u*9.+uT*6., w*3., k*3.+s))*.6+gN(vec3(u*22.+uT*13., w*7., k+s))*.4, e = 1.-abs(w-.5)*2.;
          float a = smoothstep(.36+u*.34, .8, n*(.45+e*.75))*smoothstep(0., .08, u)*(1.-u)*vI.y*near*.72;
          float em = pow(max(0., n*e*1.35-.46-u*.30), 2.)*6.*vI.y*vI.z*near*smoothstep(.35,.75,gN(vec3(u*40.+uT*20., w*13., k*2.+s)));
          gl_FragColor = vec4(vec3(.012,.011,.013)*a+mix(vec3(.9,.10,.018), vec3(1.,.38,.09), clamp(em*1.4,0.,1.))*em*1.5, a); } }`,
  });
  // glow of the coals on the snow under them
  const poolMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, uniforms: { uT },
    vertexShader: 'attribute vec4 iA; varying vec2 vU; varying vec4 vI; void main(){ vU = position.xy; vI = iA; gl_Position = projectionMatrix*viewMatrix*instanceMatrix*vec4(position.x*4.6, .0, position.y*14.+6., 1.); }',
    fragmentShader: 'uniform float uT; varying vec2 vU; varying vec4 vI; void main(){ float d = length(vec2(vU.x, max(0., abs(vU.y)-.45)/.55)); float a = pow(max(0., 1.-d), 2.2)*vI.x*vI.z*(.85+.15*sin(uT*23.+vU.y*9.)); gl_FragColor = vec4(vec3(1.,.27,.05)*a*.55, 1.); }' });

  let deer = null, sleigh = null, veil = null, pool = null;
  const inst = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; };
  const deerA = inst(TEAMS * DEER), sleighA = inst(TEAMS + 1), veilA = inst(TEAMS), poolA = inst(TEAMS);

  const teams = Array.from({ length: TEAMS }, (_, i) => ({
    i, live: false, broken: 0, t: 0, s: 0, warn: 1, sIn: 0, sOut: 0, x: 0, z: 0, yaw: 0, dx: 0, dz: 1, fade: 1, eta: 9, entered: false, passed: false, left: false, tick: 0, atk: null,
    c: new THREE.Vector3(), src: new THREE.Vector3(), star: new THREE.Vector3(), starred: false, at: new THREE.Vector3(), snd: [], tells: [], light: null, onHit: null, id: 'sleigh',
    body: {}, deer: Array.from({ length: DEER }, (_, k) => ({ k, pair: k >> 1, side: k % 2 ? 1 : -1, ph: ((k * 0.377) % 1), seed: ((k * 0.61803 + i * 0.37) % 1), vx: 0, vy: 0, vz: 0, spin: 0, px: 0, py: 0, pz: 0, roll: 0, tilt: 0 })),
  }));

  // what is left of it when it has met a blade: it stays in the snow for the rest of the fight
  const wreck = { on: false, coming: false, t: 0, m: new THREE.Matrix4(), pos: new THREE.Vector3(), fire: null };
  let lastHit = -9;
  const solid = { x: 0, z: 0, r: 1.7, h: 1.4, off: true };
  const block = (on) => {                                             // nobody walks through it
    const arr = G.world?.colliders || G.layout?.colliders || (G.colliders ||= []), at = arr.indexOf(solid); solid.off = !on;
    if (on) { solid.x = wreck.pos.x; solid.z = wreck.pos.z; if (at < 0) arr.push(solid); } else if (at >= 0) arr.splice(at, 1);
  };
  const clearWreck = () => { wreck.on = wreck.coming = false; wreck.fire?.stop?.(); wreck.fire = null; block(false); };

  // height of the road through the air at distance q along the lane: down from the sky, level over the arena, up again
  const roadY = (t, q) => { const d = q < t.sIn - 1 ? t.sIn - 1 - q : q > t.sOut + 1 ? q - t.sOut - 1 : 0; return 0.55 * d * d / (d + 15); };
  const put = (t, q, side, out) => out.set(t.x + t.dx * q + t.dz * side, roadY(t, q), t.z + t.dz * q - t.dx * side);

  function launch({ x = 0, z = 0, yaw = 0, warn = 1.15, dmg = 30, id = 'sleigh', onHit = null } = {}) {
    const t = teams.find((k) => !k.live) || teams.reduce((a, b) => (a.t > b.t ? a : b));
    if (t.live) stop(t);
    if (wreck.on || wreck.coming) clearWreck();                       // practice may call it again
    const dx = Math.sin(yaw), dz = Math.cos(yaw), b = x * dx + z * dz, disc = Math.sqrt(Math.max(1, b * b - x * x - z * z + EDGE * EDGE));
    Object.assign(t, { live: true, broken: 0, t: 0, x, z, yaw, dx, dz, warn, sIn: -b - disc, sOut: -b + disc, fade: 1, entered: false, passed: false, left: false, spare: false, starred: false, gone: 0, tick: 0, dmg, id, onHit, atk: null });
    t.s = t.sIn - NOSE - SPEED * warn; t.eta = -(t.s + NOSE) / SPEED;
    for (const d of t.deer) { d.ph = ((d.k * 0.377) % 1) * 0.5 + d.pair * 0.16; d.px = d.py = d.pz = d.vx = d.vy = d.vz = d.roll = d.tilt = 0; }
    Object.assign(t.body, { q: undefined, crashed: false, hop: false, roll: 0, tilt: 0, yaw: 0, y: 0 });
    const a = new THREE.Vector3(x + dx * t.sIn, 0.12, z + dz * t.sIn), c = new THREE.Vector3(x + dx * t.sOut, 0.12, z + dz * t.sOut);
    t.a = a; t.b = c; t.tells.length = 0;
    const line = G.magic?.telegraphLine?.(a, c, HALF_W * 2 + 0.3, warn); if (line) t.tells.push(line);
    const crack = G.decals?.tell?.({ x: a.x, z: a.z, x2: c.x, z2: c.z, w: HALF_W * 2 + 0.3, time: warn + 0.25 }); if (crack !== undefined) t.crack = crack;
    const play = (n, o) => { const h = G.audio?.play?.(n, o); if (h) t.snd.push(h); };
    put(t, t.s + NOSE, 0, t.at); play('sleigh.bells', { pos: t.at, gain: 1 }); play('sleigh.gallop', { pos: t.at, gain: 1 });
    root.visible = true;
    G.bus.emit('sleigh:launch', { x, z, yaw, eta: t.eta, a, b: c, width: HALF_W * 2 });
    return t;
  }

  function meet(t, res) {
    t.onHit?.(res, t);
    // whoever lies in the snow is not run over a second time
    if (res === 'hit') { lastHit = G.time; for (const o of teams) if (o !== t && o.live) { o.spare = true; o.atk?.end?.(); } }
    if (res === 'deflected') shatter(t);
    else if (res === 'hit' || res === 'dead') { G.fx?.burst?.('snow', G.player.pos, { n: 60, speed: 9 }); G.cam?.shake?.(0.7, 0.5); }
  }

  // The lead pair breaks on a blade raised in time: the team parts around the player and comes to pieces.
  function shatter(t) {
    if (t.broken) return;
    t.broken = 0.0001; t.atk?.end?.();
    for (const o of teams) if (o !== t && o.live) { o.spare = true; o.atk?.end?.(); dismiss(o, true); }
    const p = G.player?.pos || t.at;
    for (const d of t.deer) {
      const late = d.pair * 0.075, out = 7.5 + (d.k * 2.7) % 4;
      Object.assign(d, { late, vx: d.side * out, vy: 3.5 + ((d.k * 1.93) % 3), vz: -4 - d.pair * 2.2, spin: d.side * (3 + (d.k * 1.3) % 3), nose: 2.2 + (d.k % 3) });
    }
    const far = Math.max(7, t.sOut - 0.3 - t.s);                       // to the low wall at the end of its lane
    Object.assign(t.body, { s0: t.s, far, time: clamp(far / 24, 0.5, 1.5), side: t.i ? -1 : 1, crashed: false, beat: 0 });
    wreck.coming = true;
    v.set(p.x - t.dx * 1.2, 1.5, p.z - t.dz * 1.2);
    G.magic?.explode?.(v, { kind: 'ember', r: 3.2, power: 1.2 }); G.fire?.burst?.(v, 1.4); G.snowfx?.blast?.(v, 1);
    G.fx?.burst?.('embers', v, { n: 120, speed: 14 }); G.fx?.burst?.('gold', v, { n: 50, speed: 11 });
    G.lights?.flash?.(v, 0xffa24a, 90, 0.5, 26); G.breakables?.debris?.('coal', v, { n: 10, power: 7, heat: 1 }); G.cam?.shake?.(0.85, 0.7); G.input?.rumble?.(1, 1, 380);
    for (const h of t.snd) h?.stop?.(0.25); t.snd.length = 0; G.audio?.play?.('sleigh.break', { pos: v });
    G.bus.emit('sleigh:broken', { pos: v.clone() });
  }

  // The sleigh alone, on its last few metres: over and over, and into the wall.
  function tumble(t, dt) {
    const b = t.body, u = clamp(t.broken / b.time, 0, 1), q = b.s0 + b.far * (1 - Math.pow(1 - u, 1.25));
    b.u = u; b.q = q; b.y = 0.05 + 0.85 * sstep(0, 0.3, u) + 2.1 * Math.abs(Math.sin(u * TAU)) * (1 - 0.45 * u);
    b.roll = b.side * (u * TAU + 1.32 * u); b.yaw = b.side * 0.75 * u; b.tilt = 0.4 * Math.sin(u * 9) * (1 - u);
    if (b.crashed) return;
    put(t, q, 0, P1); P1.y = 0.3; const now = beat60(b, dt); if (now) b.beat++;
    if (now) G.breakables?.plow?.(P1.x, P1.z, 1.7, t.dx * 22, t.dz * 22);
    if (now && b.beat % 3 === 0) { G.fx?.burst?.('snow', P1, { n: 14, speed: 7, size: 1.2 }); G.fx?.burst?.('embers', P1, { n: 12, speed: 6 }); }
    if (!b.hop && u > 0.5) { b.hop = true; G.snowfx?.slam?.(P1, 0.9); G.cam?.shakeAt?.(P1, 0.5, 26); G.audio?.play?.('crateBreak', { pos: P1 }); G.breakables?.debris?.('wood', P1, { n: 9, power: 6, dir: D.set(t.dx, 0.7, t.dz) }); }
    if (u < 1) return;
    b.crashed = true; b.hop = false; P1.y = 0.7;
    G.magic?.explode?.(P1, { kind: 'coal', r: 3.6, power: 1.3 }); G.fire?.burst?.(P1, 1.6); G.snowfx?.slam?.(P1, 1.25);
    D.set(-t.dx * 0.8, 1, -t.dz * 0.8); G.breakables?.debris?.('wood', P1, { n: 16, power: 8, dir: D, spread: 1.2, heat: 0.5 }); G.breakables?.debris?.('coal', P1, { n: 14, power: 7, dir: D, heat: 1 }); G.breakables?.debris?.('gold', P1, { n: 8, power: 6, dir: D });
    G.cam?.shakeAt?.(P1, 0.95, 40); G.input?.rumble?.(0.8, 0.6, 300); G.lights?.flash?.(P1, 0xff8a3a, 140, 0.7, 30);
    G.audio?.play?.('columnCrash', { pos: P1 }); G.audio?.play?.('coalExplode', { pos: P1, delay: 0.03 });
    G.decals?.stamp?.('scorch', P1.x, P1.z, { size: 6, rot: t.yaw });
    wreck.on = true; wreck.t = 0; wreck.pos.copy(P1); wreck.fire = G.fire?.patch?.(P1.clone().setY(0.1), { r: 1.7, dur: 240, h: 1.5 }) || null;
    G.bus.emit('sleigh:wreck', { pos: P1.clone() });
  }

  // he was struck down before they arrived, or the hunt was broken: they blow away like the smoke they are
  function dismiss(t, all) { if (t.live && (all || !t.entered) && !t.broken && !t.gone) { t.gone = 0.0001; for (const h of t.snd) h?.stop?.(0.5); t.snd.length = 0; } }

  function stop(t) {
    if (!t.live) return; t.live = false; t.eta = 9; t.atk?.end?.(); t.atk = null;
    for (const h of t.snd) h?.stop?.(0.4); t.snd.length = 0;
    if (t.light) { t.light.intensity = 0; G.lights?.release?.('sleigh' + t.i); t.light = null; }
    if (!t.entered) { for (const h of t.tells) h?.cancel?.(); if (t.crack !== undefined) G.decals?.untell?.(t.crack); } t.tells.length = 0; t.crack = undefined;
    root.visible = wreck.on || teams.some((k) => k.live);
  }

  // ---------- what it does to the world while it crosses ----------
  const P1 = new THREE.Vector3(), P2 = new THREE.Vector3(), D = new THREE.Vector3();
  // tracks, snow and shaking come at most 60 times a second, on faster screens too
  const beat60 = (o, dt) => { o.due = (o.due || 0) + dt * 60; if (o.due < 0.98) return false; o.due = Math.min(1, Math.max(0, o.due - 1)); return true; };
  function plough(t, dt) {
    if (!beat60(t, dt)) return;
    const nose = t.s + NOSE, inside = (q) => q > t.sIn && q < t.sOut; t.tick++;
    if (inside(nose - 1.5) && G.fx?.burst) {
      put(t, nose - 1.5, SIDE, P1); put(t, nose - 1.5, -SIDE, P2); P1.y = P2.y = 0.15; D.set(-t.dx * 0.2, 0.9, -t.dz * 0.2);
      G.fx.burst('snow', P1, { n: 5, dir: D, speed: 7, size: 1.1 }); G.fx.burst('snow', P2, { n: 5, dir: D, speed: 7, size: 1.1 });
    }
    if (inside(nose - 1)) { put(t, nose - 1, 0, P1); G.breakables?.plow?.(P1.x, P1.z, 1.6, t.dx * SPEED, t.dz * SPEED); }
    if (inside(t.s)) {
      put(t, t.s, 0, P1); G.breakables?.plow?.(P1.x, P1.z, 1.5, t.dx * SPEED, t.dz * SPEED);
      for (const s of [0.86, -0.86]) { put(t, t.s - 1.4, s, P1); G.snow?.stamp?.(P1.x, P1.z, 0.36, 0.16); if (t.tick % 2) G.snowfx?.drag?.(P1, [t.dx * 12, t.dz * 12], 1); }
      if (t.tick % 3 === 0) { put(t, t.s - 1, 0, P1); G.decals?.stamp?.('runners', P1.x, P1.z, { size: 1.7, rot: t.yaw, a: 0.9 }); }
    }
    if (t.tick % 3 === 1 && inside(nose - 3)) { put(t, nose - 3, t.tick % 2 ? SIDE : -SIDE, P1); G.decals?.stamp?.('hoof', P1.x, P1.z, { size: 0.7, rot: t.yaw, a: 0.9 }); G.snow?.stamp?.(P1.x, P1.z, 0.3, 0.12); }
    if (t.tick % 7 === 0 && nose > t.sIn && t.s + TAIL < t.sOut) {
      const p = G.player?.pos, q = p ? clamp((p.x - t.x) * t.dx + (p.z - t.z) * t.dz, t.s + TAIL, nose) : t.s; put(t, q, 0, P1);
      const near = p ? 1 - clamp((P1.distanceTo(p) - 2) / 16, 0, 1) : 0; if (near > 0.02) { G.cam?.shake?.(0.30 * near, 0.2); G.input?.rumble?.(0.55 * near, 0.35 * near, 110); }
    }
  }

  function fixed(dt) {
    let any = false;
    if (wreck.on && solid.off) { const p = G.player?.pos; if (!p || Math.hypot(p.x - wreck.pos.x, p.z - wreck.pos.z) > solid.r + 0.6) block(true); }
    for (const t of teams) {
      if (!t.live) continue; any = true;
      t.t += dt; t.s += SPEED * dt * (t.broken ? Math.max(0.15, 1 - t.broken * 1.6) : 1); t.eta = -(t.s + NOSE) / SPEED;
      const nose = t.s + NOSE;
      put(t, t.s + MID, 0, t.c); t.c.y = 1.0; put(t, nose - 6, 0, t.src);
      if (t.gone && (t.gone += dt) > 0.6) { stop(t); continue; }
      if (!t.entered && nose >= t.sIn && !t.gone) {
        t.entered = true;
        if (!t.spare && G.time - lastHit > 1.95) t.atk = G.combat?.attack?.({ id: t.id, dmg: t.dmg, weight: 'launch', dur: (t.sOut - t.sIn + HALF * 2) / SPEED + 0.05, shape: { k: 'box', c: () => t.c, yaw: t.yaw, hx: HALF_W, hz: HALF, h: 2.6 }, src: () => t.src, deflectable: true, blockable: false, dodge: 'side', onHit: (res) => meet(t, res) });
        put(t, t.sIn + 1.5, 0, P1); G.snowfx?.slam?.(P1, 0.8); G.magic?.tracksStay?.(t.a, t.b, HALF_W * 2, 5);
      }
      // the gold star every blow carries that steel can turn: between the antlers of the lead pair, one reflex ahead
      put(t, nose - 1.2, 0, t.star); t.star.y += 2.5;
      if (!t.starred && t.eta < 0.38 && !t.spare && !t.broken) { t.starred = true; G.bossEyes?.glint?.('gold', t.star, 0, 0.42); G.audio?.play?.('tellGold', { pos: t.star }); }
      if (!t.passed && !t.gone && t.eta < 0.42) { t.passed = true; put(t, 0, 0, P1); G.audio?.play?.('sleigh.pass', { pos: P1, gain: 1 }); G.bus.emit('sleigh:pass', { pos: P1.clone(), yaw: t.yaw }); }
      if (t.entered && !t.broken && !t.gone) plough(t, dt);
      if (t.broken) {
        t.broken += dt;
        tumble(t, dt);
        for (const d of t.deer) { if (t.broken < d.late) continue; d.vy -= 11 * dt; d.px += d.vx * dt; d.py = Math.max(d.py + d.vy * dt, -0.3); d.pz += d.vz * dt; d.roll += d.spin * dt; d.tilt += d.nose * dt; }
        if (t.broken > 1.7) stop(t);
      } else if (t.s + TAIL > t.sOut + 34) stop(t);
    }
    if (any) for (const t of teams) { put(t, t.s + NOSE * 0.6, 0, t.at); for (const h of t.snd) h?.set?.({ pos: t.at }); }
  }

  function draw(dt) {
    if (!deer || !root.visible) return;
    uT.value += dt; let nD = 0, nS = 0, nR = 0;
    for (const t of teams) {
      if (!t.live) continue;
      const inAt = sstep(0, 0.45, t.t), tail = t.s + TAIL - t.sOut, away = sstep(4, 32, tail), heat = 1.0 + 0.5 * sstep(-0.3, 0, -Math.abs(t.eta));
      for (const d of t.deer) {
        const own = t.broken > d.late ? t.broken - d.late : 0, z0 = PAIR_Z[d.pair] + d.side * 0.16, qz = t.s + z0;
        d.ph = (d.ph + dt * STRIDE_HZ * (own ? 0.5 : 1)) % 1;
        put(t, qz, d.side * SIDE, v); const slope = (roadY(t, qz + 0.6) - roadY(t, qz - 0.6)) / 1.2;
        v.x += t.dz * d.px + t.dx * d.pz; v.z += -t.dx * d.px + t.dz * d.pz; v.y += d.py + (own ? 0 : 0.03 * Math.sin(t.t * 9 + d.k));
        e.set(-Math.atan(slope) + d.tilt * 0.35, t.yaw + d.side * d.tilt * 0.3, -d.roll + d.side * 0.02); q.setFromEuler(e);
        deer.setMatrixAt(nD, m4.compose(v, q, sc));
        deerA.setXYZW(nD++, d.ph, Math.max(1 - sstep(d.pair * 0.07, 0.4 + d.pair * 0.07, t.t), away, sstep(0, 0.55, t.gone), own ? sstep(0, 0.62, own) : 0), heat * (own ? 2.4 : 1), d.seed);
      }
      const b = t.body, slope = (roadY(t, t.s + 1.5) - roadY(t, t.s - 1.5)) / 3; put(t, t.broken ? b.q ?? t.s : t.s, 0, v); const air = clamp(v.y / 3, 0, 1);
      if (t.broken && b.q !== undefined) { v.y = b.y; e.set(b.tilt, t.yaw + b.yaw, -b.roll); }
      else { v.y += 0.05 + 0.04 * Math.abs(Math.sin(t.t * 21)); e.set(-Math.atan(slope) + 0.012 * Math.sin(t.t * 17), t.yaw + 0.02 * Math.sin(t.t * 7.3), 0.03 * Math.sin(t.t * 11)); }
      q.setFromEuler(e); m4.compose(v, q, one);
      if (b.crashed) wreck.m.copy(m4);
      else { sleigh.setMatrixAt(nR, m4); sleighA.setXYZW(nR++, t.broken ? Math.min(1, t.broken * 5) : 0, t.broken ? 0 : Math.max(1 - sstep(0.2, 0.75, t.t), away, sstep(0, 0.55, t.gone)), heat * (t.broken ? 1.8 : 1), 0.31 + t.i * 0.4); }
      const calm = (1 - away) * inAt * (1 - sstep(0, 0.4, t.gone)) * (t.broken ? Math.max(0, 1 - t.broken * 2.2) : 1); e.set(-Math.atan(slope), t.yaw, 0); q.setFromEuler(e); put(t, t.s, 0, v);
      veil.setMatrixAt(nS, m4.compose(v, q, one)); veilA.setXYZW(nS, calm * (1 - air) * (t.entered ? 1 : 0), calm, heat, 0.2 + t.i * 0.5);
      v.y = 0.17; e.set(0, t.yaw, 0); q.setFromEuler(e); pool.setMatrixAt(nS, m4.compose(v, q, one)); poolA.setXYZW(nS, calm * (1 - air), 0, heat, 0); nS++;
      if (!t.light && G.lights?.borrow) { t.light = G.lights.borrow('sleigh' + t.i) || null; if (t.light) { t.light.color.setRGB(1, 0.36, 0.1); t.light.distance = 22; } }
      if (t.light) { put(t, t.s + 8, 0, v); t.light.position.set(v.x, v.y + 2.2, v.z); t.light.intensity = 46 * calm * (0.9 + 0.1 * Math.sin(t.t * 31)); }
    }
    if (wreck.on) { wreck.t += dt; sleigh.setMatrixAt(nR, wreck.m); sleighA.setXYZW(nR++, 1, 0.1 + 0.1 * sstep(0, 40, wreck.t), 0.75 + 1.3 / (1 + wreck.t * 0.5), 0.31); }
    deer.count = nD; sleigh.count = nR; veil.count = pool.count = nS;
    deer.visible = nD > 0; sleigh.visible = nR > 0; veil.visible = pool.visible = nS > 0;
    for (const m of [deer, sleigh, veil, pool]) m.instanceMatrix.needsUpdate = true;
    deerA.needsUpdate = sleighA.needsUpdate = veilA.needsUpdate = poolA.needsUpdate = true;
  }

  return {
    teams, launch, shatter, dismiss, SPEED, root,
    busy: () => teams.some((t) => t.live),
    get wrecked() { return wreck.on || wreck.coming; }, wreck,
    clear() { for (const t of teams) stop(t); },
    async init() {
      const at = (f) => new URL(`../../assets/${f}`, import.meta.url).href;
      const [gd, gs] = await Promise.all([loadMesh(at('reindeer.bin')), loadMesh(at('sleigh.bin'))]);
      gd.setAttribute('iA', deerA); gs.setAttribute('iA', sleighA);
      const gv = veilGeometry(); gv.setAttribute('iA', veilA); const gp = new THREE.PlaneGeometry(2, 2); gp.setAttribute('iA', poolA);
      const mk = (g, m, n, order) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.castShadow = o.receiveShadow = false; o.renderOrder = order; o.count = 0; root.add(o); return o; };
      deer = mk(gd, ghostMaterial(false), TEAMS * DEER, 0); sleigh = mk(gs, ghostMaterial(true), TEAMS + 1, 0); pool = mk(gp, poolMat, TEAMS, 3); veil = mk(gv, veilMat, TEAMS, 14);
      root.visible = false;
    },
    // may be called once behind the loading screen: draws everything one time, so the first pass never hitches
    prewarm() { if (!deer) return; root.visible = true; for (const m of [deer, sleigh, veil, pool]) { m.count = 1; m.visible = true; } return () => { root.visible = teams.some((t) => t.live); }; },
    fixed, update: draw,
    reset() { clearWreck(); lastHit = -9; for (const t of teams) stop(t); root.visible = false; },
    state(now) { if (now === 'title' || now === 'transition' || now === 'won') for (const t of teams) stop(t); },
  };
}
