// @module key=breakables order=46
// Everything in the arena that can be smashed: gift graves, toy crates, frozen challengers, glass baubles, candy canes.
// Roll, sprint or swing through it, or let HIM go through it. The pieces are real little bodies: they fly the way the blow
// went, bounce, roll, come to rest in the snow, and hop again when he stamps next to them.
// One BatchedMesh = one draw call for whole props and pieces together.
import * as THREE from 'three';
import { buildPrototypes, buildScraps } from './breakable-models.js';
import { groundHeight } from './terrain.js';
import { rng } from './fracture.js';
import { camFade } from '../camfade.js';
import { quality } from '../quality.js';
import { TUNING } from '../tuning.js';

const MAX_BITS = 1000, GRAV = -21, STEP_MAX = 1 / 30, HEAVY = 0.6;

// kind of prop, x, z, yaw, scale, lean. The middle (r < 9.5) stays free: that is where the fight is.
function layout() {
  const R = rng(77), out = [];
  const put = (name, x, z, yaw, s = 1, lean = 0.05) => out.push({ name, x, z, yaw, s, lx: (R() - 0.5) * 2 * lean, lz: (R() - 0.5) * 2 * lean, tint: Math.floor(R() * 4) });
  const ring = (deg, r) => { const a = deg * Math.PI / 180; return [Math.sin(a) * r, Math.cos(a) * r]; };   // 0 = south (gate)
  const cluster = (deg, r, list) => { const [cx, cz] = ring(deg, r); const c = Math.cos(deg * Math.PI / 180), s = Math.sin(deg * Math.PI / 180); for (const [n, dx, dz, yaw, sc, lean] of list) put(n, cx + dx * c + dz * s, cz - dx * s + dz * c, deg * Math.PI / 180 + Math.PI + yaw, sc, lean); };
  // little family graves of presents
  cluster(32, 19.5, [['grave', 0, 0, 0.1, 1.05, 0.12], ['cube', 1.25, 0.4, 0.5, 0.85], ['flat', -1.3, 0.5, -0.3, 0.9], ['bauble1', 0.5, -1.35, 1, 0.8]]);
  cluster(62, 17.2, [['grave', 0, 0, -0.2, 1.15, 0.13], ['grave', 1.35, 0.7, 0.25, 0.85, 0.16], ['candy', -1.1, -0.4, 0.8, 1.1, 0.2]]);
  cluster(96, 19.8, [['crate', 0, 0, 0.3, 1.05], ['crate', 1.15, 0.5, -0.25, 0.9], ['cube', -1.15, 0.2, 0.7, 0.9], ['bauble0', 0.2, -1.6, 2, 0.95]]);
  cluster(128, 17.6, [['grave', 0, 0, 0.15, 1.0, 0.14], ['cube', 1.2, 0.2, -0.4, 0.75], ['candy', -1, 0.3, 2.2, 0.95, 0.2]]);
  cluster(152, 20.2, [['grave', 0, 0, 0, 1.2, 0.1], ['flat', 1.4, 0, 0.3, 1], ['bauble1', -1.2, -0.4, 0.4, 1]]);
  cluster(206, 20.4, [['grave', 0, 0, 0.1, 1.1, 0.1], ['cube', -1.3, 0.2, 0.4, 1], ['bauble0', 1.4, -0.3, 0, 0.8]]);
  cluster(234, 18, [['grave', 0, 0, -0.1, 0.95, 0.15], ['grave', -1.25, 0.6, 0.2, 1.15, 0.12], ['candy', 1, -0.3, 0.2, 1.05, 0.2]]);
  cluster(262, 20, [['crate', 0, 0, -0.2, 1], ['cube', 1.15, 0.1, 0.2, 0.95], ['flat', -1.3, 0.3, 0.1, 1.05], ['bauble1', 0.1, -1.4, 0, 0.75]]);
  cluster(300, 18.6, [['grave', 0, 0, 0.2, 1.08, 0.13], ['cube', -1.2, 0.3, 0.9, 0.8], ['candy', 1.1, -0.2, 1.9, 1, 0.2]]);
  cluster(330, 19.6, [['grave', 0, 0, -0.15, 1, 0.13], ['flat', 1.3, 0.3, -0.2, 0.85], ['bauble0', -1.4, -0.5, 1, 0.7]]);
  // those who came before you, each looking at the place where he stood
  for (const [d, r, n, s] of [[20, 13.2, 'knight0', 1], [75, 13.4, 'knight1', 0.96], [112, 14.6, 'knight0', 1.04], [170, 15.8, 'knight1', 1], [222, 13.6, 'knight0', 0.94], [281, 14.4, 'knight1', 1.05], [338, 13, 'knight1', 0.98]]) {
    const [x, z] = ring(d, r); put(n, x, z, Math.atan2(-x, -z) + (R() - 0.5) * 0.7, s, 0.07);
  }
  // a few lonely ones nearer to the fight: the first to go
  for (const [d, r, n, s] of [[46, 11.4, 'cube', 0.8], [140, 11.8, 'bauble1', 0.72], [196, 12.4, 'candy', 1], [250, 10.8, 'flat', 0.85], [314, 11.2, 'candy', 0.95], [8, 21.2, 'bauble0', 0.75], [352, 21, 'cube', 0.9]]) { const [x, z] = ring(d, r); put(n, x, z, R() * 6.28, s, 0.14); }
  return out;
}

const VERT = /* glsl */`
attribute vec3 aCol; attribute vec3 aObj; attribute vec4 aMat;
varying vec3 vCol; varying vec3 vObj; varying vec4 vMat; varying vec4 vInst; varying vec3 vWp;`;

const FRAG = /* glsl */`
varying vec3 vCol; varying vec3 vObj; varying vec4 vMat; varying vec4 vInst; varying vec3 vWp;
uniform float uTime; uniform float uPhase;
float bH(vec3 p){ p = fract(p*vec3(.1031,.1030,.0973)); p += dot(p,p.yxz+33.33); return fract((p.x+p.y)*p.z); }
float bN(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(bH(i),bH(i+vec3(1,0,0)),f.x),mix(bH(i+vec3(0,1,0)),bH(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(bH(i+vec3(0,0,1)),bH(i+vec3(1,0,1)),f.x),mix(bH(i+vec3(0,1,1)),bH(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec3 bBase; float bRough, bMetal, bEmis, bSnow; vec3 bGlow;
vec3 paperA(float t){ return t<.5 ? vec3(.070,.0115,.013) : t<1.5 ? vec3(.0135,.0235,.058) : t<2.5 ? vec3(.42,.36,.27) : vec3(.0075,.0215,.0165); }
vec3 paperB(float t){ return t<.5 ? vec3(.40,.34,.25) : t<1.5 ? vec3(.46,.33,.13) : t<2.5 ? vec3(.10,.018,.02) : vec3(.40,.27,.09); }
void bSurface(vec3 wn){
  int pat = int(vMat.w+.5); vec3 o = vObj; bBase = vCol; bRough = vMat.x; bMetal = vMat.y; bGlow = vec3(0.);
  float n = bN(o*7.+vInst.r*5.), f = bN(o*46.);
  if (pat==1) { float g = bN(vec3(o.x*3.+vInst.r, o.y*42., o.z*42.)), k = smoothstep(.62,.8,bN(vec3(o.x*2.5,o.y*9.,o.z*9.)+3.));
    bBase *= .55+.75*g; bBase = mix(bBase, bBase*.35, k*.6); bRough = .75+.2*g; }
  else if (pat==2) { float t = vInst.r; vec3 A = paperA(t), B = paperB(t); vec2 q = abs(o.z)>abs(o.x)*.0+.0 ? o.xy+o.zz*vec2(1.,0.) : o.xy; float m;
    if (t<.5) { float s = fract((q.x+q.y)*4.2); m = smoothstep(.0,.04,s)-smoothstep(.22,.26,s); m = max(m, (smoothstep(.36,.38,s)-smoothstep(.41,.43,s))); }
    else if (t<1.5) { vec2 c = q*5.; c.x += .5*mod(floor(c.y),2.); vec2 l = fract(c)-.5; float a = atan(l.y,l.x), r = length(l); m = 1.-smoothstep(.0,.05, r-(.11+.09*pow(abs(cos(a*2.5)),3.))); }
    else if (t<2.5) { vec2 l = fract(q*6.+vec2(.5*mod(floor(q.y*6.),2.),0.))-.5; m = 1.-smoothstep(.15,.19,length(l)); }
    else { vec2 l = fract(q*4.)-.5; m = 1.-smoothstep(.02,.045, min(abs(l.x+l.y),abs(l.x-l.y))); m = max(m, 1.-smoothstep(.07,.1,length(l))); }
    bBase = mix(A,B,clamp(m,0.,1.)*(.8+.2*n)); bBase *= .72+.5*n; float crease = smoothstep(.5,.53,bN(o*9.+7.))-smoothstep(.53,.58,bN(o*9.+7.)); bBase *= 1.-.25*crease;
    bRough = .5+.3*n; }
  else if (pat==3) { float a = atan(o.x,o.z)/6.2831853, s = fract(a+o.y*2.1), s2 = fract(a+o.y*2.1+.33); float m = smoothstep(.0,.03,s)-smoothstep(.42,.45,s), l = smoothstep(.0,.02,s2-.62)-smoothstep(.05,.07,s2-.62);
    bBase = mix(vCol, vec3(.165,.026,.027), clamp(max(m,l),0.,1.)); bBase *= .7+.5*n; bRough = .2+.35*n; }
  else if (pat==4) { bBase *= .82+.3*bN(o*4.+2.)+.1*f; bRough = .8+.15*f; float g = step(.985,bH(floor(vWp*110.))); bGlow += g*vec3(.10,.13,.2)*pow(max(dot(normalize(cameraPosition-vWp),wn),0.),2.); }
  else if (pat==5) { vec3 V = normalize(cameraPosition-vWp), Rf = reflect(-V,wn); float nv = abs(dot(V,wn)), fr = .05+.95*pow(max(1.-nv, 0.),4.); float band = 1.-smoothstep(.0,.004,min(abs(abs(o.y)-.15)-.016, abs(abs(o.y)-.21)-.005));
    float hz = exp(-abs(Rf.y)*5.); vec3 sky = mix(vec3(.018,.035,.09), vec3(.09,.15,.30), hz); sky += vec3(1.3,1.55,2.)*pow(max(dot(Rf,normalize(vec3(-.45,.62,-.64))),0.),260.)*3.;
    float az = atan(Rf.x,Rf.z); sky += vec3(1.6,.78,.26)*exp(-abs(Rf.y-.03)*26.)*pow(.5+.5*sin(az*14.),10.)*.8; sky = Rf.y<-.08 ? mix(sky, vec3(.045,.07,.15), smoothstep(-.08,-.3,Rf.y)) : sky;
    sky = mix(sky, sky*vec3(1.5,.5,.34), uPhase);
    float fl = .85+.15*sin(uTime*7.3+vInst.a*9.)*sin(uTime*3.1+vInst.a); vec3 warm = mix(vec3(1.,.50,.16), vec3(1.,.2,.04), uPhase); float core = pow(nv,9.)*.5+pow(nv,2.5)*.07;
    bGlow += sky*fr*(1.-.4*band) + vInst.b*fl*warm*core*(vCol*2.2+.10)*(1.-band);
    bBase = mix(vCol*(.28+.3*n), vec3(.44,.29,.10), band); bMetal = .4*band; bRough = mix(.1+.25*smoothstep(.5,.85,n), .32, band); }
  else if (pat==6) { float c = smoothstep(.09,.0,abs(bN(o*17.+vInst.r*3.)-.5)); float h = max(vInst.b, uPhase*.75); bGlow += h*(.35+c)*vec3(1.,.27,.045)*2.4*(.75+.25*sin(uTime*5.+vWp.x*9.+vWp.z*7.)); bBase *= .6+.9*n; bRough = .35+.5*f; }
  else if (pat==7) { float s = bN(vec3(o.x*90.,o.y*6.,o.z*90.)); bBase *= .6+.6*n; bRough = clamp(vMat.x+.35*(n-.4)+.15*s,.12,1.); float ru = smoothstep(.55,.75,bN(o*13.+4.))*step(vCol.b,vCol.r*1.35+.02)*0.; bBase = mix(bBase,vec3(.09,.035,.015),ru); }
  else if (pat==8) { float w = .8+.2*sin(o.x*420.)*sin(o.y*420.+o.z*420.); bBase *= w*(.7+.5*n); }
  else if (pat==9) { bBase *= .62+.5*n+.1*f; }
  else { bBase *= .75+.35*n+.15*f; }
  float cover = smoothstep(.42,.72, wn.y+(bN(vWp*9.)-.5)*.55 - (1.-vInst.g)*1.5);
  if (pat!=4 && pat!=5) { bBase = mix(bBase, vec3(.397,.479,.63), cover); bRough = mix(bRough,.87,cover); bMetal *= 1.-cover; bGlow *= 1.-cover; }
  if (pat!=5 && pat!=6) bGlow += bBase*mix(vec3(.045,.065,.11), vec3(.075,.04,.036), uPhase)*(pat==7 ? 2.4 : 1.)*(.6+.4*wn.y);
  if (pat!=6) { float frost = smoothstep(.35,.95,bN(vWp*3.1)+.35*f)*vInst.g*.34; bBase = mix(bBase, vec3(.30,.37,.50), frost*(1.-bMetal*.5)); }
}`;

function makeMaterial(G) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1 });
  const u = { uTime: { value: 0 }, uPhase: { value: 0 } };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT)
      .replace('#include <color_vertex>', '')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vCol = aCol; vObj = aObj; vMat = aMat;
        #ifdef USE_BATCHING_COLOR
          vInst = getBatchingColor(getIndirectIndex(gl_DrawID));
        #else
          vInst = vec4(0.,1.,1.,1.);
        #endif
        #ifdef USE_BATCHING
          vWp = (modelMatrix * batchingMatrix * vec4(transformed,1.)).xyz;
        #else
          vWp = (modelMatrix * vec4(transformed,1.)).xyz;
        #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG)
      .replace('#include <color_fragment>', 'bSurface(normalize(inverseTransformDirection(normalize(vNormal), viewMatrix)) ); diffuseColor.rgb = bBase;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float am = vMat.w > 3.5 && vMat.w < 4.5 ? .62 : vMat.w > 5.5 && vMat.w < 6.5 ? .5 : vMat.w > 8.5 ? .45 : vMat.w < 2.5 ? .16 : 0.;
          if (am > 0.) { vec3 bp = vWp*0. + vObj*(vMat.w > 3.5 && vMat.w < 4.5 ? 17. : 34.); vec3 bv = vec3(bN(bp), bN(bp+vec3(19.1,7.7,3.3)), bN(bp+vec3(5.3,31.7,11.9)))-.5; normal = normalize(normal + (viewMatrix*vec4(bv,0.)).xyz*am); } }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = bRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = bMetal;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += bGlow;');
  };
  mat.customProgramCacheKey = () => 'breakables6';
  mat.userData.u = u;
  return mat;
}

const FX = { gift: ['gift', 26], crate: ['splinter', 22], knight: ['snow', 34], bauble: ['glass', 26], candy: ['candy', 14] };
const WARM = new THREE.Color(0xffb45a);
const NICE = { heal: 0.18, max: 2, ...(TUNING.giftNice || {}) };          // what a present holds for the good: share of full health, how many a night
const SOUND = { gift: 'giftBreak', crate: 'crateBreak', knight: 'knightBreak', bauble: 'bauble.shatter', candy: 'candyBreak' };

export default function create(G) {
  const scraps = buildScraps(), scrapList = Object.values(scraps).flat(), protos = buildPrototypes(), byName = Object.fromEntries(protos.map((p) => [p.name, p]));
  const places = layout();
  let nv = 0; for (const p of protos) { nv += p.geometry.attributes.position.count; for (const c of p.chunks) nv += c.geometry.attributes.position.count; }
  for (const c of scrapList) nv += c.geometry.attributes.position.count;
  const mat = camFade(makeMaterial(G), true), u = mat.userData.u;
  const mesh = new THREE.BatchedMesh(places.length + MAX_BITS, nv, 0, mat);
  mesh.name = 'breakables'; mesh.castShadow = true; mesh.receiveShadow = true; mesh.sortObjects = false; mesh.frustumCulled = false;
  mesh.matrixAutoUpdate = false;
  const load = (o) => { o.id = mesh.addGeometry(o.geometry); o.geometry.dispose(); o.geometry = null; };       // the batch keeps the only copy
  for (const p of protos) { load(p); p.chunks.forEach(load); }
  scrapList.forEach(load);
  G.scene.add(mesh);

  const m = new THREE.Matrix4(), e = new THREE.Euler(), v = new THREE.Vector3(), v2 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), inst = new THREE.Vector4();
  const R = rng(4242);

  // ---- whole props
  const props = places.map((o, i) => {
    const P = byName[o.name], id = mesh.addInstance(P.id), y = groundHeight(o.x, o.z) - 0.07;
    e.set(o.lx, o.yaw, o.lz, 'YXZ'); const quat = new THREE.Quaternion().setFromEuler(e);
    m.compose(v.set(o.x, y, o.z), quat, v2.set(o.s, o.s, o.s)); mesh.setMatrixAt(id, m);
    mesh.setColorAt(id, inst.set(o.tint, 1, P.kind === 'bauble' ? 1 : 0, i));
    return { i, id, P, kind: P.kind, x: o.x, y, z: o.z, s: o.s, r: P.r * o.s, h: P.h * o.s, quat, m: m.clone(), tint: o.tint, alive: true, lean: 0, burn: 0 };
  });
  const colliders = props;                                        // {x,z,r,h,alive}: the camera slides around these

  // ---- pieces
  const bits = [], live = [];                                     // live = the ones lying around right now: only those cost time
  for (let i = 0; i < MAX_BITS; i++) {
    const id = mesh.addInstance(protos[0].chunks[0].id); mesh.setVisibleAt(id, false); mesh.setColorAt(id, inst.set(0, 0, 0, 1));
    bits.push({ id, on: false, sleep: false, still: 0, c: null, s: 1, mass: 1, px: 0, py: 0, pz: 0, vx: 0, vy: 0, vz: 0, q: new THREE.Quaternion(), wx: 0, wy: 0, wz: 0, tint: 0, heat: 0, snow: 0, age: 0, dirty: false, ground: 0.12, recolor: false, hid: false });
  }
  let phaseTo = 0, cursor = 0, ticks = 0, nextTick = 0, busy = 0, probe = 0;
  /** Where a loose piece comes to lie: on the snow that is left there (he blows it off the stone in phase 2). */
  const floorAt = (x, z) => { const h = groundHeight(x, z), d = G.snow?.depthAt ? G.snow.depthAt(x, z) : 0; return (h > 0 ? h * (1 - Math.min(1, d || 0)) : h) - 0.035 * (1 - (d || 0)); };

  function slot() {
    for (let n = 0; n < 40; n++) { const t = bits[cursor]; cursor = (cursor + 1) % MAX_BITS; if (!t.on || t.sleep) return t; }
    const b = bits[cursor]; cursor = (cursor + 1) % MAX_BITS; return b;
  }
  /**
   * Loose pieces for anybody: debris('brick', pos, { n: 12, dir: Vector3, power: 6, spread: 0.6, size: 1, heat: 0 }).
   * kinds: snow ice stone coal brick wood candy gold column (big drums of a fallen crook). They bounce, roll and stay lying in the snow until the fight restarts.
   */
  function debris(kind, at, { n = 8, dir = null, power = 4, spread = 0.5, size = 1, up = 1, heat = kind === 'coal' ? 0.9 : 0 } = {}) {
    const set = scraps[kind] || scraps.snow;
    for (let i = 0; i < n; i++) {
      const b = slot(), c = set[Math.floor(R() * set.length)], s = size * (kind === 'column' ? 0.85 + 0.3 * R() : 0.45 + 0.85 * R());
      if (!b.on) { b.on = true; live.push(b); }
      b.sleep = false; b.still = 0; b.age = 0; b.c = c; b.s = s; b.mass = c.mass * s ** 3;
      b.px = at.x + (R() - 0.5) * 2 * spread; b.py = Math.max(0.15, at.y + (R() - 0.5) * spread); b.pz = at.z + (R() - 0.5) * 2 * spread;
      b.q.set(R() - 0.5, R() - 0.5, R() - 0.5, R() - 0.5).normalize();
      const f = power * (0.35 + 0.75 * R()); b.vx = (dir ? dir.x * f : 0) + (R() - 0.5) * power * 0.9; b.vz = (dir ? dir.z * f : 0) + (R() - 0.5) * power * 0.9; b.vy = (dir ? dir.y * f : 0) + up * power * (0.25 + 0.5 * R());
      b.wx = (R() - 0.5) * 22; b.wy = (R() - 0.5) * 22; b.wz = (R() - 0.5) * 22; b.tint = 0; b.snow = 0; b.heat = heat * (0.6 + 0.4 * R()); b.ground = floorAt(b.px, b.pz);
      mesh.setGeometryIdAt(b.id, c.id); mesh.setVisibleAt(b.id, true); mesh.setColorAt(b.id, inst.set(0, 0, b.heat, 1)); b.dirty = true;
    }
  }

  function spawn(P, c, prop, dx, dz, power, hx, hy, hz) {
    const b = slot();
    v.set(c.c[0], c.c[1], c.c[2]).applyMatrix4(prop.m);
    if (!b.on) { b.on = true; live.push(b); }
    b.sleep = false; b.still = 0; b.age = 0; b.c = c; b.s = prop.s; b.mass = c.mass * prop.s ** 3;
    b.px = v.x; b.py = v.y; b.pz = v.z; b.q.copy(prop.quat);
    // light pieces fly further; pieces near the blow get most of it; everything bursts a little from the middle
    const light = Math.min(1.5, 0.62 + 0.05 / (Math.cbrt(b.mass) + 0.03)), ddx = b.px - hx, ddy = b.py - hy, ddz = b.pz - hz, d = Math.hypot(ddx, ddy, ddz) + 0.15;
    const near = 1 / (0.55 + d * 0.9), a = power * light * near, out = 1.4 + power * 0.22;
    b.vx = dx * a * (0.55 + 0.7 * R()) + ddx / d * out * (0.5 + R()) + (R() - 0.5) * 1.6;
    b.vz = dz * a * (0.55 + 0.7 * R()) + ddz / d * out * (0.5 + R()) + (R() - 0.5) * 1.6;
    b.vy = (0.9 + R() * 1.6) * (0.7 + power * 0.17) * light + Math.max(0, ddy / d) * out * 0.8;
    const spin = (3 + power * 0.9) * Math.min(1.4, 0.18 / (c.R * b.s + 0.05) + 0.35);
    b.wx = (R() - 0.5) * 2 * spin + dz * power * 0.5; b.wy = (R() - 0.5) * 2 * spin; b.wz = (R() - 0.5) * 2 * spin - dx * power * 0.5;
    b.tint = prop.tint; b.snow = 0; b.heat = c.pat === 6 ? 0.55 + 0.45 * R() : 0; b.ground = floorAt(b.px, b.pz);
    mesh.setGeometryIdAt(b.id, c.id); mesh.setVisibleAt(b.id, true); mesh.setColorAt(b.id, inst.set(b.tint, 0, b.heat, 1));
    b.dirty = true;
  }

  const pos = new THREE.Vector3(); let soundTick = -1, sounds = 0;
  /** Smash one prop. (dx,dz) = which way the blow goes, power ~ 2 (a roll) .. 14 (his crozier). */
  function smash(p, dx, dz, power, by = 'boss', hy = null, quiet = false) {
    if (!p.alive) return false;
    p.alive = false; mesh.setVisibleAt(p.id, false);
    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    const hx = p.x - dx * p.r * 0.9, hz = p.z - dz * p.r * 0.9, yy = hy === null ? p.y + p.h * 0.4 : hy;
    const kind = p.kind === 'gift' && by === 'player' ? verdict() : '', few = (quality?.q?.breakables ?? 1) < 1 || busy > 520;
    for (let i = 0; i < p.P.chunks.length; i++) {
      const c = p.P.chunks[i]; if (kind === 'nice' && c.pat === 6) continue;                      // no coal for you tonight
      if (few && (i & 1) && c.mass < 0.004) continue;
      spawn(p.P, c, p, dx, dz, power, hx, yy, hz);
    }
    pos.set(p.x, p.y + p.h * 0.45, p.z);
    if (!quiet) {
      const f = FX[p.kind], n = Math.round(f[1] * (0.6 + power * 0.06));
      v2.set(dx, 0.7, dz);
      G.fx?.burst?.(f[0], pos, { dir: v2, n, speed: 2.5 + power * 0.35, size: 1 });
      if (p.kind !== 'knight') G.fx?.burst?.('snow', pos, { dir: v2, n: 8, speed: 2 + power * 0.25, size: 1 });
      G.snowfx?.shed?.(pos, 10);
      if (G.tick !== soundTick) { soundTick = G.tick; sounds = 0; }
      if (sounds++ < 4) G.audio?.play?.(SOUND[p.kind], { pos, gain: Math.min(1, 0.55 + power * 0.04), rate: 0.94 + 0.12 * R() });
    }
    if (kind === 'nice') warmGift(p);
    G.snow?.stamp?.(p.x, p.z, p.r * 1.15, 0.55);
    G.bus?.emit?.('break', { pos: pos.clone(), kind: p.kind, by, power, fx: false, nice: kind === 'nice' });
    return true;
  }

  // What lies in a present depends on your list at this moment. Naughty: coal. Nice (more good than bad on it): something warm,
  // twice a night at most.
  let warm = 0;
  function verdict() {
    let good = 0, bad = 0;
    for (const e of G.list?.entries?.() || []) { if (e.struck || !e.count) continue; if (e.good) good += e.count; else bad += e.count; }
    return warm < NICE.max && good >= 2 && good > bad ? 'nice' : 'coal';
  }
  function warmGift(p) {
    warm++; const pl = G.player; pos.set(p.x, p.y + p.h * 0.5, p.z);
    debris('gold', pos, { n: 14, power: 4.5, up: 1.3, spread: 0.25 });
    G.fx?.burst?.('gold', pos, { n: 46, speed: 3.4, size: 1.2 }); G.fx?.burst?.('steam', pos, { n: 8 });
    G.lights?.flash?.(pos, WARM, 60, 0.9, 9);
    if (pl && pl.hp > 0) { pl.hp = Math.min(pl.maxHp, pl.hp + pl.maxHp * NICE.heal); if (pl.maxStamina) pl.stamina = pl.maxStamina; }
    G.audio?.play?.('giftNice', { pos, gain: 0.8 });
    G.bus?.emit?.('gift:nice', { pos: pos.clone(), n: warm });
  }

  /** A blast on the ground: breaks what stands in it and throws up what lies there. */
  function blast(x, z, r, power = 1, by = 'boss') {
    for (const p of props) if (p.alive) { const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); if (d < r + p.r * 0.6) smash(p, dx, dz, 5 + 9 * power * (1 - 0.5 * d / (r + p.r)), by); }
    const R2 = r * 1.7;
    for (const b of live) {
      const dx = b.px - x, dz = b.pz - z, d = Math.hypot(dx, dz); if (d > R2) continue;
      const k = power * (1 - d / R2) * (b.mass > HEAVY ? 0.2 : Math.min(1.5, 0.55 + 0.05 / (Math.cbrt(b.mass) + 0.03)));
      wake(b); b.vy += k * (3.5 + 3.5 * R()); b.vx += dx / (d + 0.3) * k * 4.5; b.vz += dz / (d + 0.3) * k * 4.5; b.wx += (R() - 0.5) * 14 * k; b.wz += (R() - 0.5) * 14 * k;
    }
  }
  /** Something big drives through here (sleigh, reindeer): call it every step with its place and speed. */
  function plow(x, z, r, vx, vz) {
    const sp = Math.hypot(vx, vz);
    for (const p of props) if (p.alive) { const dx = p.x - x, dz = p.z - z, rr = r + p.r * 0.7; if (dx * dx + dz * dz < rr * rr) smash(p, vx + dx * 3, vz + dz * 3, Math.min(14, 4 + sp * 0.4), 'boss', p.y + 0.4); }
    kick(x, z, r, vx, vz, sp, 0.7);
  }
  function wake(b) { b.sleep = false; b.still = 0; if (b.age > 5) b.age = 5; }

  const qi = new THREE.Quaternion();
  function stepBit(b, dt) {
    b.age += dt; b.vy += GRAV * dt;
    if (((ticks + b.id) & 7) === 0) b.ground = floorAt(b.px, b.pz);
    const c = b.c, s = b.s, flat = c.pat === 2 || c.pat === 8 ? 1.5 : 0.25, dr = Math.exp(-flat * dt);
    const W0 = flat > 1 && G.wind ? 0.32 : 0, wx = W0 && (G.wind.x || 0) * W0, wz = W0 && (G.wind.z || 0) * W0; b.vx = wx + (b.vx - wx) * dr; b.vz = wz + (b.vz - wz) * dr; if (b.vy < 0) b.vy *= Math.exp(-flat * 0.9 * dt);
    b.px += b.vx * dt; b.py += b.vy * dt; b.pz += b.vz * dt;
    const w = Math.hypot(b.wx, b.wy, b.wz);
    if (w > 1e-4) { const h = Math.min(w, 40) * dt * 0.5, k = Math.sin(h) / w; qi.set(b.wx * k, b.wy * k, b.wz * k, Math.cos(h)); b.q.premultiply(qi).normalize(); }
    // low kerb around the arena
    const rr = Math.hypot(b.px, b.pz); if (rr > 25 && rr < 26 && b.py < 0.95) { const n = (b.vx * b.px + b.vz * b.pz) / rr; if (n > 0) { b.vx -= 1.3 * n * b.px / rr; b.vz -= 1.3 * n * b.pz / rr; } }
    b.dirty = true;
    if (b.py - c.R * s > b.ground + 0.02) { b.still = 0; return; }
    let hit = 0;
    if (c.round) {                                               // balls really roll
      const r = c.round * s, pen = b.ground - (b.py - r);
      if (pen > 0) {
        hit = -b.vy; b.py += pen * 0.6; if (b.vy < 0) b.vy *= -0.32;
        const k = Math.exp(-0.9 * dt); b.vx *= k; b.vz *= k; b.wx = b.vz / r; b.wz = -b.vx / r; b.wy *= k;
      }
    } else {
      const S = c.sup, k2 = c.k2 * s * s, x = b.q.x, y = b.q.y, z = b.q.z, W = b.q.w; let lift = 0;
      for (let i = 0; i < 24; i += 3) {
        const ax = S[i] * s, ay = S[i + 1] * s, az = S[i + 2] * s;
        const tx = 2 * (y * az - z * ay), ty = 2 * (z * ax - x * az), tz = 2 * (x * ay - y * ax);
        const rx = ax + W * tx + y * tz - z * ty, ry = ay + W * ty + z * tx - x * tz, rz = az + W * tz + x * ty - y * tx;
        const pen = b.ground - (b.py + ry); if (pen <= 0) continue;
        if (pen > lift) lift = pen;
        const vy = b.vy + b.wz * rx - b.wx * rz; if (vy >= 0) continue;
        const vx = b.vx + b.wy * rz - b.wz * ry, vz = b.vz + b.wx * ry - b.wy * rx;
        const j = -(1 + (vy < -2.2 ? 0.24 : 0)) * vy / (1 + (rx * rx + rz * rz) / k2); if (-vy > hit) hit = -vy;
        const vt = Math.hypot(vx, vz), jt = vt > 1e-4 ? Math.min(0.62 * j, vt / (1 + (ry * ry + rx * rx * 0.5 + rz * rz * 0.5) / k2)) / vt : 0, jx = -vx * jt, jz = -vz * jt;
        b.vx += jx; b.vy += j; b.vz += jz;
        b.wx += (ry * jz - rz * j) / k2; b.wy += (rz * jx - rx * jz) / k2; b.wz += (rx * j - ry * jx) / k2;
      }
      if (lift > 0) { b.py += Math.min(lift, 0.25) * 0.5; const k = Math.exp(-5 * dt); b.wx *= k; b.wy *= k; b.wz *= k; b.vx *= Math.exp(-2 * dt); b.vz *= Math.exp(-2 * dt); }
    }
    if (hit > 2.4 && b.mass > 0.0015 && G.time > nextTick) { nextTick = G.time + 0.11 + 0.06 * R(); pos.set(b.px, b.py, b.pz); G.audio?.play?.('debrisTick', { pos, gain: Math.min(0.7, hit * 0.09), rate: 0.8 + 0.5 * R() }); }
    if (b.vx * b.vx + b.vy * b.vy + b.vz * b.vz < 0.17 && b.wx * b.wx + b.wy * b.wy + b.wz * b.wz < 1.6) { if ((b.still += dt) > 0.22) { b.sleep = true; b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; } } else b.still = Math.max(0, b.still - dt * 0.5);
    if (b.age > 9) b.sleep = true;
  }

  const shadowPass = THREE.BatchedMesh.prototype.onBeforeShadow;
  mesh.onBeforeShadow = function (...a) {
    const info = this._instanceInfo; let n = 0;
    if (info) for (const b of live) if (b.c.R * b.s < 0.2 && info[b.id].visible) { info[b.id].visible = false; b.hid = true; n++; }
    shadowPass.apply(this, a);
    if (n) for (const b of live) if (b.hid) { b.hid = false; info[b.id].visible = true; }
  };

  // ---- who touches what
  const last = { ta: new THREE.Vector3(), tb: new THREE.Vector3(), has: false }, lastS = { ta: new THREE.Vector3(), tb: new THREE.Vector3(), has: false }, lastSack = { p: new THREE.Vector3(), has: false };
  let bpx = 0, bpz = 0, bHas = false;
  /** A blade or staff moved from its last place to a..b: break and push whatever lies on the way. */
  function sweep(mem, a, b, thick, dt, minSpeed, gain, by, maxPower) {
    if (!a || !b) { mem.has = false; return; }
    if (mem.has && dt > 0) {
      const vx = (b.x - mem.tb.x) / dt, vy = (b.y - mem.tb.y) / dt, vz = (b.z - mem.tb.z) / dt, sp = Math.hypot(vx, vy, vz);
      if (sp > minSpeed && sp < 160) {
        for (let k = 1; k <= 3; k++) for (let i = 0; i <= 5; i++) {
          const f = i / 5, g = k / 3;
          const x = mem.ta.x + (a.x - mem.ta.x) * g + (mem.tb.x + (b.x - mem.tb.x) * g - mem.ta.x - (a.x - mem.ta.x) * g) * f;
          const y = mem.ta.y + (a.y - mem.ta.y) * g + (mem.tb.y + (b.y - mem.tb.y) * g - mem.ta.y - (a.y - mem.ta.y) * g) * f;
          const z = mem.ta.z + (a.z - mem.ta.z) * g + (mem.tb.z + (b.z - mem.tb.z) * g - mem.ta.z - (a.z - mem.ta.z) * g) * f;
          for (const p of props) if (p.alive && y < p.y + p.h + thick && y > p.y - 0.4) { const dx = x - p.x, dz = z - p.z, rr = p.r * 0.85 + thick; if (dx * dx + dz * dz < rr * rr) smash(p, vx + (p.x - (by === 'boss' ? bpx : G.player.pos.x)) * 0.8, vz + (p.z - (by === 'boss' ? bpz : G.player.pos.z)) * 0.8, Math.min(maxPower, 2 + sp * gain), by, Math.max(p.y + 0.15, y)); }
          if (y < 0.75 && k === 3) for (const c of live) if (c.age > 0.35) { const dx = x - c.px, dz = z - c.pz, rr = thick + 0.28; if (dx * dx + dz * dz < rr * rr) { const h = c.mass > HEAVY ? 0.22 : 1; wake(c); c.vx = vx * gain * h * (0.5 + R()); c.vz = vz * gain * h * (0.5 + R()); c.vy = (1.2 + sp * 0.07 * R()) * h; c.wx += (R() - 0.5) * 16 * h; c.wz += (R() - 0.5) * 16 * h; } }
        }
      }
    }
    mem.ta.copy(a); mem.tb.copy(b); mem.has = true;
  }

  function touch(dt) {
    const pl = G.player, bo = G.boss;
    if (bo?.pos) {
      let vx = bHas ? (bo.pos.x - bpx) / dt : 0, vz = bHas ? (bo.pos.z - bpz) / dt : 0, sp = Math.hypot(vx, vz); if (sp > 26) vx = vz = sp = 0;   // that was a jump through the chimney, not a run
      bpx = bo.pos.x; bpz = bo.pos.z; bHas = true;
      const br = bo.radius || 1;
      if ((bo.pos.y || 0) < 1.5 && !bo.hidden) {
        for (const p of props) if (p.alive) { const dx = p.x - bpx, dz = p.z - bpz, rr = br + p.r * 0.8; if (dx * dx + dz * dz < rr * rr) smash(p, dx + vx * 0.3, dz + vz * 0.3, 3.5 + sp * 0.55, 'boss', p.y + p.h * 0.5); }
        if (sp > 0.4) kick(bpx, bpz, br * 0.85, vx, vz, sp, 0.75);
      }
      if (bo.crozier?.tip) sweep(last, bo.crozier.base, bo.crozier.tip, 0.4, dt, 6, 0.34, 'boss', 14);
      if (bo.sack?.pos) { const S = bo.sack, r = S.r || 0.8; if (lastSack.has) { const sx = (S.pos.x - lastSack.p.x) / dt, sy = (S.pos.y - lastSack.p.y) / dt, sz = (S.pos.z - lastSack.p.z) / dt, ss = Math.hypot(sx, sy, sz); if (ss > 5 && ss < 120) for (const p of props) if (p.alive && S.pos.y - r < p.y + p.h) { const dx = p.x - S.pos.x, dz = p.z - S.pos.z, rr = r + p.r * 0.8; if (dx * dx + dz * dz < rr * rr) smash(p, sx + dx, sz + dz, Math.min(13, 4 + ss * 0.4), 'boss', p.y + p.h * 0.7); } } lastSack.p.copy(S.pos); lastSack.has = true; }
    }
    if (pl?.pos) {
      const vx = pl.vel?.x || 0, vz = pl.vel?.z || 0, sp = Math.hypot(vx, vz), st = String(pl.state || ''), rolling = /roll|dodge/.test(st), fast = rolling || sp > 5.6 || /knock|fly|thrown/.test(st), pr = pl.radius || 0.35;
      const free = G.state === 'fight' && !/grab|busy|dead|rise|riposte/.test(st);        // scenes and grabs place him themselves
      if (free && (pl.pos.y || 0) < 1.2) for (const p of props) if (p.alive) {
        const dx = p.x - pl.pos.x, dz = p.z - pl.pos.z, rr = p.r * 0.82 + pr + (rolling ? 0.12 : 0), d2 = dx * dx + dz * dz; if (d2 > rr * rr) { if (p.lean) p.lean = Math.max(0, p.lean - dt); continue; }
        const d = Math.sqrt(d2) || 1e-3;
        if (fast && (vx * dx + vz * dz > 0 || d < rr * 0.6)) { smash(p, vx + dx * 0.4, vz + dz * 0.4, 2.2 + sp * 0.42, 'player', p.y + 0.45); G.cam?.shake?.(0.1, 0.16); G.input?.rumble?.(0.25, 0.4, 90); }
        else {                                                     // walking: it stops you, but leaning on it for a moment pushes it over
          p.lean = (p.lean || 0) + (sp > 1.5 ? dt : 0);
          if (p.lean > (p.kind === 'knight' || p.P.name === 'grave' ? 0.6 : 0.28)) smash(p, dx, dz, 2, 'player', p.y + p.h * 0.6);
          else { pl.pos.x = p.x - dx / d * rr; pl.pos.z = p.z - dz / d * rr; }
        }
      }
      if (sp > 0.8) kick(pl.pos.x, pl.pos.z, rolling ? 0.55 : 0.3, vx, vz, sp, rolling ? 0.7 : 0.42);
      if (pl.sword?.tip && /att|swing|heavy|light|combo|charge|ripost|slash|thrust/i.test(st)) sweep(lastS, pl.sword.base, pl.sword.tip, 0.14, dt, 7, 0.27, 'player', 7.5); else lastS.has = false;
    }
  }
  /** What stands in fire: snowmen sag and slump, paper and wood give way. */
  function burn(dt) {
    if (!G.fire?.at) return;
    for (const p of props) if (p.alive && p.kind !== 'bauble') {
      if (!(G.fire.at(p.x, p.z) > 0.3)) continue;
      p.burn = (p.burn || 0) + dt; const k = Math.min(1, p.burn / 1.4);
      if (p.kind === 'knight') { m.compose(v.set(p.x, p.y - 0.12 * k, p.z), p.quat, v2.set(p.s * (1 + 0.16 * k), p.s * (1 - 0.38 * k), p.s * (1 + 0.16 * k))); mesh.setMatrixAt(p.id, m); p.m.copy(m); }
      if (p.burn > 1.4) { smash(p, R() - 0.5, R() - 0.5, 1.6, 'fire'); if (p.kind !== 'knight') debris('coal', pos, { n: 5, power: 2, heat: 1 }); }
    }
  }
  /** Feet push loose pieces along; a heavy drum is shoved aside and rolls. */
  function kick(x, z, r, vx, vz, sp, k) {
    for (const b of live) {
      if (b.py > 0.8 || b.age < 0.25) continue;
      const dx = b.px - x, dz = b.pz - z, d2 = dx * dx + dz * dz;
      if (b.mass > HEAVY) {
        const reach = r + b.c.R * b.s * 0.55; if (d2 > reach * reach) continue;
        const d = Math.sqrt(d2) + 0.01; wake(b);
        b.vx += (vx * 0.55 + dx / d * 1.4 - b.vx) * 0.25; b.vz += (vz * 0.55 + dz / d * 1.4 - b.vz) * 0.25;
      } else if (d2 < r * r) {
        const l = Math.min(1.2, 0.5 + 0.04 / (Math.cbrt(b.mass) + 0.03)); wake(b);
        b.vx = vx * k * l + dx * 2; b.vz = vz * k * l + dz * 2; b.vy = Math.max(b.vy, 0.5 + sp * 0.16 * l * R());
        b.wx += (R() - 0.5) * 6; b.wz += (R() - 0.5) * 6;
      }
    }
  }

  G.bus?.on?.('impact', (o) => { if (!o?.pos) return; const pw = Math.min(1.3, o.power ?? 0.6); if ((o.pos.y || 0) < 1.6) blast(o.pos.x, o.pos.z, o.r ?? 2, pw, 'boss'); });
  // a gust picks up torn paper and ribbon and carries them over the snow
  G.bus?.on?.('wind:gust', (o) => {
    const k = Math.min(1.4, o?.power ?? 0.6), gx = G.wind?.x || 0, gz = G.wind?.z || 0; let n = 0;
    for (const b of live) if (b.sleep && (b.c.pat === 2 || b.c.pat === 8) && b.c.R * b.s < 0.42 && R() < 0.45 * k && n++ < 70) { wake(b); b.vy = (1.4 + 2.6 * R()) * k; b.vx = gx * 0.5 * (0.5 + R()); b.vz = gz * 0.5 * (0.5 + R()); b.wx = (R() - 0.5) * 16; b.wy = (R() - 0.5) * 9; b.wz = (R() - 0.5) * 16; b.py += 0.05; }
  });
  G.bus?.on?.('boss:step', (o) => { if (o?.pos) hop(o.pos.x, o.pos.z, 2.6, 0.35 + 0.25 * (o.weight ?? 1)); });
  G.bus?.on?.('boss:phase', (o) => { phaseTo = (o?.n ?? 2) < 2 ? 0 : 1; if (phaseTo && G.boss?.pos) { blast(G.boss.pos.x, G.boss.pos.z, 11, 1.2, 'boss'); hop(0, 0, 26, 1); } });
  G.bus?.on?.('kill:dawn', () => { phaseTo = 0; });                // the coals go out with him
  function hop(x, z, r, k) { for (const b of live) if (b.sleep) { const d = Math.hypot(b.px - x, b.pz - z); if (d < r) { const a = k * (1 - d / r) * (b.mass > HEAVY ? 0.15 : 1); if (a < 0.08) continue; wake(b); b.vy = 2.6 * a * (0.5 + R()); b.wx = (R() - 0.5) * 8 * a; b.wz = (R() - 0.5) * 8 * a; } } }

  function flush(dt) {
    for (const b of live) {
      if (b.heat > 0) { b.heat = Math.max(0, b.heat - dt * 0.055); b.recolor = true; }
      if (b.sleep && b.snow < 0.8) { b.snow = Math.min(0.8, b.snow + dt * 0.02); if (((b.id + ticks) & 31) === 0) b.recolor = true; }
      if (b.recolor) { b.recolor = false; mesh.setColorAt(b.id, inst.set(b.tint, b.snow, b.heat, 1)); }
      if (b.dirty) { b.dirty = false; one.set(b.s, b.s, b.s); m.compose(v.set(b.px, b.py, b.pz), b.q, one); mesh.setMatrixAt(b.id, m); }
    }
  }

  return {
    mesh, props, colliders, bits, smash, blast, plow, hop, debris,
    fixed(dt) { ticks++; dt = Math.min(dt, STEP_MAX); if (dt <= 0) return; touch(dt); if (ticks % 6 === 0) burn(dt * 6); busy = 0; for (const b of live) if (!b.sleep) { busy++; stepBit(b, dt); }
      for (let i = Math.min(16, live.length); i > 0; i--) { probe = (probe + 1) % live.length; const b = live[probe]; if (b.sleep) { const g = floorAt(b.px, b.pz); if (g < b.ground - 0.03) { b.ground = g; b.age = Math.min(b.age, 6); wake(b); } } } },
    update(dt) {
      u.uTime.value = G.rtime || 0;
      if (u.uPhase.value !== phaseTo) { const d = phaseTo - u.uPhase.value, s = (dt || 0) * 0.6; u.uPhase.value = Math.abs(d) <= s ? phaseTo : u.uPhase.value + Math.sign(d) * s; }
      flush(dt || 0);
    },
    reset() {
      for (const p of props) {
        if (p.burn) { p.burn = 0; m.compose(v.set(p.x, p.y, p.z), p.quat, v2.set(p.s, p.s, p.s)); mesh.setMatrixAt(p.id, m); p.m.copy(m); }
        p.lean = 0;
        if (!p.alive) { p.alive = true; mesh.setVisibleAt(p.id, true); }
      }
      for (const b of live) { b.on = false; mesh.setVisibleAt(b.id, false); }
      live.length = 0; probe = 0; cursor = 0; warm = 0; u.uPhase.value = phaseTo = 0; last.has = lastS.has = lastSack.has = bHas = false; nextTick = 0;
    },
  };
}
