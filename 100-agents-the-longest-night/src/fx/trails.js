// @module key=trails order=70
// Weapon trails. Every ribbon in the game (sword, crozier, sack, thrown gifts, ghost sleigh...) is one mesh, one material, ONE draw call.
//
//   G.trails.blade(id, base, tip, {style, k, life})     call every frame while something sharp moves; stop calling and it fades by itself
//   G.trails.point(id, pos, width, {style, k, life})    same for a round thing (projectile, eye, hoof): a ribbon that always faces the camera
//   G.trails.flash(id, power)   G.trails.kill(id)   G.trails.clear()
// base/tip/pos are world-space {x,y,z}. id is any string or object. Nothing is allocated per frame.
//
// Sword, crozier and sack drive themselves: the ribbon appears from the real speed of the blade, is strongest exactly while the
// blade can hurt, and its colour says what it is (pale = steel, gold = a perfect answer, striped = deflect it, hot red = dodge it).
import * as THREE from 'three';
import { depthUniforms } from '../render/depth.js';

const NV = 5;                      // vertices across a ribbon
const VP = [0, 0.32, 0.62, 0.86, 1];
const MAX_RINGS = 1100;
const CAP = 72;                    // samples a trail remembers
const F = 10;                      // bx by bz  dx dy dz  len  t  k  s
const POOL = 40;
const MIN_DT = 1 / 100;

const D = {
  core: '#ffffff', coreI: 2, mid: '#ffffff', midI: 1, tail: '#8899bb', tailI: 0.5,
  opacity: 0,      // 0 = pure light, 1 = covers what is behind it
  streak: 0.8,     // how much it breaks into brush hairs
  tip: 1,          // bright line drawn by the point
  freq: 9, stretch: 0.35, stripes: 0, flame: 0, rise: 0, from: 0.2, wobble: 0, gain: 1,
  life: 0.18,
};
export const STYLES = {
  // --- player: moonlight on steel, candle gold when he does something well
  steel:   { core: '#eaf1ff', coreI: 2.0, mid: '#a9c1ff', midI: 0.75, tail: '#4a6296', tailI: 0.35, opacity: 0.10, tip: 1.1, freq: 8, from: 0.40, life: 0.16, gain: 0.8 },
  heavy:   { core: '#fff3dc', coreI: 2.8, mid: '#aebfee', midI: 1.0, tail: '#5a6c98', tailI: 0.45, opacity: 0.14, tip: 1.5, freq: 8, from: 0.28, life: 0.21, gain: 0.95 },
  gold:    { core: '#ffd27a', coreI: 4.2, mid: '#ff9c34', midI: 1.35, tail: '#b8601c', tailI: 0.6,  opacity: 0.16, tip: 1.7, freq: 9,  from: 0.10, life: 0.27, gain: 1.05 },
  thrust:  { core: '#ffffff', coreI: 4.0, mid: '#b9ccff', midI: 1.0,  tail: '#4a6296', tailI: 0.4,  opacity: 0.05, tip: 1.0, freq: 5,  from: -1,   life: 0.22, gain: 1.0 },
  fire:    { core: '#ffe0a8', coreI: 2.6, mid: '#ff8a2c', midI: 1.5, tail: '#5a1c0a', tailI: 0.6, opacity: 0.25, tip: 1.2, freq: 7, flame: 0.8, rise: 0.22, wobble: 0.05, from: 0.10, life: 0.26, gain: 1.0 },
  // --- Santa, first half: candy stripes. Red only ever belongs to him
  candy:   { core: '#fff1df', coreI: 1.7, mid: '#a8121e', midI: 1.25, tail: '#4a0a12', tailI: 0.55, opacity: 0.55, tip: 1.1, freq: 9, stripes: -0.40, from: 0.0, life: 0.20, gain: 0.95 },
  danger:  { core: '#ffd9c8', coreI: 3.2, mid: '#ff2a18', midI: 1.7, tail: '#5a0a12', tailI: 0.7, opacity: 0.42, tip: 1.8, freq: 9, from: 0.0, life: 0.26, gain: 1.1 },
  // --- Santa, second half: he burns
  ember:   { core: '#ffd79a', coreI: 1.75, mid: '#ff7a22', midI: 1.25, tail: '#1a1412', tailI: 0.6, opacity: 0.45, tip: 0.7, freq: 6, flame: 1.0, rise: 0.40, wobble: 0.13, from: 0.05, life: 0.26, gain: 0.95 },
  inferno: { core: '#ffc08a', coreI: 1.7, mid: '#ff3a18', midI: 1.4, tail: '#1a0c0a', tailI: 0.7, opacity: 0.50, tip: 0.8, freq: 6, flame: 1.0, rise: 0.42, wobble: 0.14, from: 0.05, life: 0.22, gain: 1.0 },
  // --- blunt things: you see the air, not the thing
  sack:    { core: '#c9d6ee', coreI: 0.55, mid: '#7f8db0', midI: 0.34, tail: '#1b2338', tailI: 0.25, opacity: 0.55, tip: 0, freq: 13, stretch: 0.22, from: -1, life: 0.34, gain: 0.6 },
  wind:    { core: '#dfe8ff', coreI: 0.8, mid: '#a9b9dc', midI: 0.4, tail: '#5a6c98', tailI: 0.2, opacity: 0.12, tip: 0, freq: 15, stretch: 0.2, from: -1, life: 0.28, gain: 0.6 },
  soot:    { core: '#3a302c', coreI: 0.6, mid: '#1c1614', midI: 0.5, tail: '#0c0a0a', tailI: 0.3, opacity: 0.92, tip: 0, freq: 6, flame: 0.8, rise: 0.5, wobble: 0.22, from: -1, life: 0.7, gain: 0.95 },
  // --- thrown and ridden things
  gift:    { core: '#ffe2a8', coreI: 4.0, mid: '#ffb45a', midI: 1.3, tail: '#6a4a2a', tailI: 0.35, opacity: 0.08, tip: 0, freq: 4, from: -1, life: 0.32, gain: 0.9 },
  coal:    { core: '#ffe3b0', coreI: 5.0, mid: '#ff6a1e', midI: 1.8, tail: '#15110f', tailI: 0.6, opacity: 0.55, tip: 0, freq: 4, flame: 0.9, rise: 0.4, wobble: 0.12, from: -1, life: 0.55, gain: 1.0 },
  ghost:   { core: '#dbe8ff', coreI: 2.6, mid: '#6f95e8', midI: 0.9, tail: '#1c2c5a', tailI: 0.4, opacity: 0.10, tip: 0, freq: 7, flame: 0.45, rise: 0.25, wobble: 0.10, from: -1, life: 0.9, gain: 0.9 },
  eye:     { core: '#ffe3b0', coreI: 9.0, mid: '#ff6a1e', midI: 3.0, tail: '#5a1a08', tailI: 0.8, opacity: 0.0, tip: 0, streak: 0.15, freq: 3, from: -1, life: 0.30, gain: 1.0 },
};
const NAMES = Object.keys(STYLES);
for (const n of NAMES) { STYLES[n] = { ...D, ...STYLES[n] }; }
const INDEX = Object.fromEntries(NAMES.map((n, i) => [n, i]));

const VERT = /* glsl */`
precision highp float;
#define N_STYLES ${NAMES.length}
uniform vec4 uS[N_STYLES * 5];
uniform float uTime;
attribute vec4 aUv;       // age 0..1, across 0..1, metres along, intensity
attribute vec2 aStyle;    // style (+ .25 when it is a round ribbon), seed
out vec4 vU;
out float vSeed;
out float vDist;
out vec3 vView;
flat out int vS;
flat out float vRound;
void main() {
  int s = int(aStyle.x + 0.5);
  vec4 Q = uS[s * 5 + 4];
  vec3 p = position;
  float a2 = aUv.x * aUv.x;
  // hot air: the old end of the ribbon climbs and waves
  p.y += Q.x * a2 * (0.6 + 0.4 * sin(aUv.z * 2.3 + aStyle.y * 9.0));
  float w = Q.z * aUv.x;
  p += w * vec3(sin(aUv.z * 3.1 + uTime * 7.0 + aStyle.y), sin(aUv.z * 4.3 - uTime * 9.0) * 0.7, cos(aUv.z * 3.7 - uTime * 6.0));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vDist = -mv.z; vView = mv.xyz;
  vU = aUv; vSeed = aStyle.y; vS = s; vRound = fract(aStyle.x);
  gl_Position = projectionMatrix * mv;
  // The knight's blade goes INTO the coat, and the best cuts would be the invisible ones: his ribbon is lifted towards the lens
  // (in depth only) and decides for itself in the fragment shader what may cover it.
  float lift = s < 5 ? 3.0 : 0.12, d = max(vDist, 0.2);
  vec4 q = projectionMatrix * vec4(mv.xyz * max(0.1, 1.0 - lift / d), 1.0);
  gl_Position.z = q.z / q.w * gl_Position.w;
}`;

const FRAG = /* glsl */`
precision highp float;
#define N_STYLES ${NAMES.length}
uniform vec4 uS[N_STYLES * 5];
uniform float uTime;
in vec4 vU;
in float vSeed;
in float vDist;
in vec3 vView;
flat in int vS;
flat in float vRound;
uniform sampler2D tDepth; uniform vec2 uRes; uniform float uSelf;
out vec4 outColor;
float h21(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec4 C0 = uS[vS * 5], C1 = uS[vS * 5 + 1], C2 = uS[vS * 5 + 2], P = uS[vS * 5 + 3], Q = uS[vS * 5 + 4];
  float age = clamp(vU.x, 0.0, 1.0), v = vU.y, s = vU.z, k = vU.w;
  float fade = 1.0 - age;
  bool both = vRound > 0.1;                                  // round things: symmetric across
  float e = both ? 1.0 - abs(v * 2.0 - 1.0) : v;             // 0 at the soft side, 1 at the hard edge
  float aw = max(fwidth(v), 1e-4);

  // brush hairs that run along the swing
  float n = vn(vec2(v * P.x + vSeed * 17.0, s * P.y + vSeed * 5.0)) * 0.62
          + vn(vec2(v * P.x * 2.9 - vSeed * 9.0, s * P.y * 2.3 + 7.0)) * 0.38;
  // flame: tongues that run back along the ribbon and eat it from the outside
  float fl = vn(vec2(s * 2.1 + uTime * 5.0 + vSeed * 3.0, v * 3.4 - uTime * 2.2)) * 0.6
           + vn(vec2(s * 5.3 + uTime * 9.0, v * 7.0 - uTime * 4.0 + vSeed * 11.0)) * 0.4;
  float hair = mix(n, fl, P.w * 0.75);

  float body = both ? smoothstep(0.0, 0.75, e) : smoothstep(Q.y, 1.0, v);
  body = mix(body, body * body, 0.5);
  float eaten = smoothstep(age * 1.30 - 0.34, age * 1.30 + 0.16, hair);   // hair by hair the tail lets go
  float a = body * mix(1.0, eaten * (0.45 + 0.85 * hair), C1.a) * pow(fade, 1.15);

  float lead = exp(-age * 11.0);                                          // hot where the blade is right now
  float edge = both ? exp(-(1.0 - e) * 9.0) * 0.8 : exp(-(1.0 - v) * 24.0) * C2.a;
  edge *= fade * fade;

  vec3 col = mix(C2.rgb, C1.rgb, smoothstep(0.02, 0.62, fade * (0.55 + 0.75 * hair)));
  if (P.z > 0.0) {                                                        // candy stripes wind along the arc
    float x = s * P.z * 2.0 + v * 1.7;
    float st = abs(fract(x) - 0.5) * 2.0, w = fwidth(x) * 1.2 + 0.05;
    st = smoothstep(0.5 - w, 0.5 + w, st);
    col = mix(col, vec3(0.80, 0.77, 0.70) * (0.35 + 0.65 * fade), st * 0.85);
  }
  float line = 0.0;
  if (P.z < 0.0) {                                                        // one bone-white line runs inside the red, like the enamel on the staff
    line = smoothstep(0.075 + aw, 0.045, abs(v + P.z - 0.02 * sin(s * 2.0))) * fade * (0.55 + 0.6 * hair);
    col = mix(col, vec3(1.05, 0.98, 0.86), line);
  }
  col = mix(col, C0.rgb, clamp(lead * 0.75 * body + edge, 0.0, 1.0));
  a = clamp(max(a * Q.w, line * 0.6) + edge * 0.55 + lead * body * 0.25, 0.0, 1.5);

  if (!both) a *= smoothstep(0.0, 1.6, (1.0 - v) / aw + 0.4);             // clean outer edge
  a *= k * exp(-vDist * vDist * 0.0002);
  a *= vS < 5 ? smoothstep(1.3, 3.4, vDist) : smoothstep(1.8, 6.0, vDist);  // never a wall in front of the lens; his are far wider than the knight's
  if (vS < 5) {
    float sz = texture(tDepth, gl_FragCoord.xy / uRes).r, behind = vDist - sz;
    // his own back (or anything nearer than him) covers the ribbon, the coat he cuts into only dims it
    a *= sz < uSelf + 0.45 ? 1.0 - smoothstep(0.0, 0.2, behind) : 1.0 - 0.25 * smoothstep(0.1, 0.8, behind) - 0.75 * smoothstep(1.3, 2.3, behind);
  }
  if (vS > 4 && !both) {                                                  // a slam seen edge-on is a swing, not a laser
    vec3 nrm = cross(dFdx(vView), dFdy(vView)); float nl = length(nrm);
    float facing = nl > 1e-9 ? abs(dot(nrm / nl, normalize(vView))) : 0.0;
    a *= mix(0.07, 1.0, smoothstep(0.04, 0.40, facing));
  }
  if (a < 0.003) discard;
  outColor = vec4(col * a, clamp(a, 0.0, 1.0) * C0.a);
}`;

const lin = new THREE.Color();
function styleTable() {
  const out = [];
  const c = (hex, i, w) => { lin.set(hex); out.push(new THREE.Vector4(lin.r * i, lin.g * i, lin.b * i, w)); };
  for (const n of NAMES) {
    const o = STYLES[n];
    c(o.core, o.coreI, o.opacity); c(o.mid, o.midI, o.streak); c(o.tail, o.tailI, o.tip);
    out.push(new THREE.Vector4(o.freq, o.stretch, o.stripes, o.flame), new THREE.Vector4(o.rise, o.from, o.wobble, o.gain));
  }
  return out;
}

class Trail {
  constructor() { this.d = new Float32Array(CAP * F); this.cut = new Uint8Array(CAP); this.id = null; this.free(); }
  free() { this.id = null; this.n = 0; this.head = 0; this.style = 0; this.life = 0.2; this.seed = 0; this.flash = 0; this.hurry = 0; this.fed = false; this.gap = true; this.round = false; }
}

export class Trails {
  constructor(scene) {
    const geo = this.geo = new THREE.BufferGeometry();
    const nV = MAX_RINGS * NV;
    const dyn = (arr, size) => { const a = new THREE.BufferAttribute(arr, size); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.pos = new Float32Array(nV * 3); this.uv = new Float32Array(nV * 4); this.st = new Float32Array(nV * 2);
    this.idx = new Uint16Array(MAX_RINGS * (NV - 1) * 6);
    geo.setAttribute('position', this.aPos = dyn(this.pos, 3));
    geo.setAttribute('aUv', this.aUv = dyn(this.uv, 4));
    geo.setAttribute('aStyle', this.aSt = dyn(this.st, 2));
    geo.setIndex(this.aIdx = dyn(this.idx, 1));
    geo.setDrawRange(0, 0);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.mat = new THREE.ShaderMaterial({
      name: 'trails', glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG,
      uniforms: { uS: { value: styleTable() }, uTime: { value: 0 }, uSelf: { value: 5 }, tDepth: depthUniforms.tDepth, uRes: depthUniforms.uRes },
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide, toneMapped: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.name = 'fx-trails'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 30;
    this.mesh.castShadow = this.mesh.receiveShadow = false;
    scene.add(this.mesh);
    this.pool = Array.from({ length: POOL }, () => new Trail());
    this.map = new Map();
    this.time = 0; this.rings = 0; this.ni = 0; this.seeds = 0;
  }

  _get(id) {
    let t = this.map.get(id);
    if (!t) {
      t = this.pool.find((x) => x.id === null);
      if (!t) return null;
      t.free(); t.id = id; t.seed = (this.seeds = (this.seeds + 0.618034) % 1);
      this.map.set(id, t);
    }
    return t;
  }

  _push(t, bx, by, bz, dx, dy, dz, len, k) {
    const d = t.d;
    let len1 = Math.hypot(dx, dy, dz) || 1; dx /= len1; dy /= len1; dz /= len1;
    let s = 0, fresh = true;
    if (t.n > 0 && !t.gap) {
      const h = t.head * F;
      const ax = d[h] + d[h + 3] * d[h + 6], ay = d[h + 1] + d[h + 4] * d[h + 6], az = d[h + 2] + d[h + 5] * d[h + 6];
      const far = Math.hypot(bx + dx * len - ax, by + dy * len - ay, bz + dz * len - az);
      s = d[h + 9] + far;
      if (far > 6) { t.gap = true; s = 0; }                // it was somewhere else a moment ago: a new ribbon, not a banner across the sky
      if (t.n > 1 && !t.gap) {                             // too soon after the last fixed sample: move the live end instead of adding one
        const p = ((t.head + 1) % CAP) * F;
        if (!t.cut[t.head] && this.time - d[p + 7] < MIN_DT) fresh = false;
      } 
    }
    if (fresh) {
      t.head = (t.head + CAP - 1) % CAP; t.n = Math.min(t.n + 1, CAP);
      t.cut[t.head] = t.gap ? 1 : 0;
    }
    const h = t.head * F;
    d[h] = bx; d[h + 1] = by; d[h + 2] = bz; d[h + 3] = dx; d[h + 4] = dy; d[h + 5] = dz; d[h + 6] = len; d[h + 7] = this.time; d[h + 8] = k; d[h + 9] = s;
    t.gap = false; t.fed = true;
  }

  blade(id, base, tip, o) {
    const t = this._get(id); if (!t) return;
    const st = o?.style ?? 'steel', i = INDEX[st] ?? 0;
    t.style = i; t.life = o?.life ?? STYLES[NAMES[i]].life; t.round = false;
    const dx = tip.x - base.x, dy = tip.y - base.y, dz = tip.z - base.z;
    this._push(t, base.x, base.y, base.z, dx, dy, dz, Math.hypot(dx, dy, dz), o?.k ?? 1);
  }

  point(id, pos, width, o) {
    const t = this._get(id); if (!t) return;
    const st = o?.style ?? 'wind', i = INDEX[st] ?? 0;
    t.style = i; t.life = o?.life ?? STYLES[NAMES[i]].life; t.round = true;
    this._push(t, pos.x, pos.y, pos.z, 0, 1, 0, 0, o?.k ?? 1);
    t.d[t.head * F + 3] = width;
  }

  flash(id, power = 1) { const t = this.map.get(id); if (t) t.flash = Math.max(t.flash, power); }
  shatter(id) { const t = this.map.get(id); if (t) t.hurry = 1; }
  kill(id) { const t = this.map.get(id); if (t) { t.free(); this.map.delete(id); } }
  clear() { for (const t of this.map.values()) t.free(); this.map.clear(); this.geo.setDrawRange(0, 0); this.mesh.visible = false; }

  _ring(x0, y0, z0, x1, y1, z1, age, s, k, t) {
    if (this.rings >= MAX_RINGS) return;
    let p = this.rings * NV;
    for (let j = 0; j < NV; j++, p++) {
      const v = VP2(j, t.round), p3 = p * 3, p4 = p * 4, p2 = p * 2;
      this.pos[p3] = x0 + (x1 - x0) * v; this.pos[p3 + 1] = y0 + (y1 - y0) * v; this.pos[p3 + 2] = z0 + (z1 - z0) * v;
      this.uv[p4] = age; this.uv[p4 + 1] = v; this.uv[p4 + 2] = s; this.uv[p4 + 3] = k;
      this.st[p2] = t.round ? t.style + 0.25 : t.style; this.st[p2 + 1] = t.seed;
    }
    this.rings++;
  }
  _link() {                                               // joins the last two rings
    if (this.rings < 2 || this.rings >= MAX_RINGS) return;
    const a = (this.rings - 2) * NV, b = a + NV, ix = this.idx;
    let n = this.ni;
    for (let j = 0; j < NV - 1; j++) {
      ix[n++] = a + j; ix[n++] = b + j; ix[n++] = a + j + 1;
      ix[n++] = a + j + 1; ix[n++] = b + j; ix[n++] = b + j + 1;
    }
    this.ni = n;
  }

  tick(dt) { this.time += dt; }          // game time: it stands still in hitstop, so the ribbon hangs in the air with the blade
  update(dt, rdt, cam) {
    this.time += dt; this.mat.uniforms.uTime.value = this.time % 100;
    this.rings = 0; this.ni = 0;
    for (let p = 0; p < POOL; p++) {
      const t = this.pool[p]; if (t.id === null) continue;
      if (!t.fed && (t.n === 0 || this.time - t.d[t.head * F + 7] > 0.03)) t.gap = true;      // (hitstop skips sim steps: that is no gap)
      t.fed = false;
      t.flash = Math.max(0, t.flash - rdt * 9);
      if (t.hurry > 0) { const d = t.d; for (let i = 0; i < t.n; i++) d[((t.head + i) % CAP) * F + 7] -= rdt * 2.2; t.hurry = Math.max(0, t.hurry - rdt * 3); }
      while (t.n > 0 && this.time - t.d[((t.head + t.n - 1) % CAP) * F + 7] > t.life * 1.15) t.n--;
      if (t.n === 0) { if (t.gap) { this.map.delete(t.id); t.free(); } continue; }
      if (t.n > 1) (t.round ? this._buildRound(t, cam) : this._buildBlade(t));
    }
    const nV = this.rings * NV;
    this.mesh.visible = this.ni > 0;
    this.geo.setDrawRange(0, this.ni);
    if (this.ni > 0) {
      up(this.aPos, nV * 3); up(this.aUv, nV * 4); up(this.aSt, nV * 2); up(this.aIdx, this.ni);
    }
  }

  _buildBlade(t) {
    const d = t.d, H = (i) => ((t.head + Math.max(0, Math.min(t.n - 1, i))) % CAP) * F;
    const boost = 1 + t.flash * 1.6;
    let open = false;
    for (let i = 0; i < t.n - 1; i++) {
      const b = H(i), c = H(i + 1);
      if (t.cut[(t.head + i) % CAP] || (d[b + 8] < 0.012 && d[c + 8] < 0.012)) { open = false; continue; }
      const a = i > 0 && !t.cut[(t.head + i - 1) % CAP] ? H(i - 1) : b;
      const e = i + 2 < t.n && !t.cut[(t.head + i + 1) % CAP] ? H(i + 2) : c;
      const cosA = d[b + 3] * d[c + 3] + d[b + 4] * d[c + 4] + d[b + 5] * d[c + 5];
      const ang = Math.acos(Math.max(-1, Math.min(1, cosA)));
      const n = Math.max(1, Math.min(14, Math.ceil(Math.max((d[b + 9] - d[c + 9]) / 0.2, ang / 0.085))));
      for (let q = open ? 1 : 0; q <= n; q++) {
        const f = q / n;
        const bx = cr(d[a], d[b], d[c], d[e], f), by = cr(d[a + 1], d[b + 1], d[c + 1], d[e + 1], f), bz = cr(d[a + 2], d[b + 2], d[c + 2], d[e + 2], f);
        let dx = cr(d[a + 3], d[b + 3], d[c + 3], d[e + 3], f), dy = cr(d[a + 4], d[b + 4], d[c + 4], d[e + 4], f), dz = cr(d[a + 5], d[b + 5], d[c + 5], d[e + 5], f);
        const l = (d[b + 6] + (d[c + 6] - d[b + 6]) * f) / (Math.hypot(dx, dy, dz) || 1);     // the blade keeps its length between samples
        const age = (this.time - (d[b + 7] + (d[c + 7] - d[b + 7]) * f)) / t.life;
        this._ring(bx, by, bz, bx + dx * l, by + dy * l, bz + dz * l, age, d[b + 9] + (d[c + 9] - d[b + 9]) * f, (d[b + 8] + (d[c + 8] - d[b + 8]) * f) * boost, t);
        if (open || q > 0) this._link();
        open = true;
      }
    }
  }

  _buildRound(t, cam) {
    const d = t.d, H = (i) => ((t.head + Math.max(0, Math.min(t.n - 1, i))) % CAP) * F;
    const cx = cam.x, cy = cam.y, cz = cam.z, boost = 1 + t.flash * 1.6;
    let open = false, px = 0, py = 1, pz = 0;
    for (let i = 0; i < t.n - 1; i++) {
      const b = H(i), c = H(i + 1);
      if (t.cut[(t.head + i) % CAP]) { open = false; continue; }
      const a = i > 0 && !t.cut[(t.head + i - 1) % CAP] ? H(i - 1) : b;
      const e = i + 2 < t.n && !t.cut[(t.head + i + 1) % CAP] ? H(i + 2) : c;
      const n = Math.max(1, Math.min(8, Math.ceil((d[b + 9] - d[c + 9]) / 0.35)));
      for (let q = open ? 1 : 0; q <= n; q++) {
        const f = q / n, f2 = f + 0.05;
        const x = cr(d[a], d[b], d[c], d[e], f), y = cr(d[a + 1], d[b + 1], d[c + 1], d[e + 1], f), z = cr(d[a + 2], d[b + 2], d[c + 2], d[e + 2], f);
        const tx = x - cr(d[a], d[b], d[c], d[e], f2), ty = y - cr(d[a + 1], d[b + 1], d[c + 1], d[e + 1], f2), tz = z - cr(d[a + 2], d[b + 2], d[c + 2], d[e + 2], f2);
        const vx = cx - x, vy = cy - y, vz = cz - z;
        let nx = ty * vz - tz * vy, ny = tz * vx - tx * vz, nz = tx * vy - ty * vx;
        const l = Math.hypot(nx, ny, nz), side = l / ((Math.hypot(tx, ty, tz) * Math.hypot(vx, vy, vz)) || 1);   // 0 when it flies straight at the lens
        const seen = Math.min(1, Math.max(0, (side - 0.06) / 0.3));
        if (l > 1e-6) { nx /= l; ny /= l; nz /= l; if (nx * px + ny * py + nz * pz < 0) { nx = -nx; ny = -ny; nz = -nz; } px = nx; py = ny; pz = nz; } else { nx = px; ny = py; nz = pz; }
        const age = (this.time - (d[b + 7] + (d[c + 7] - d[b + 7]) * f)) / t.life;
        const w = (d[b + 3] + (d[c + 3] - d[b + 3]) * f) * 0.5 * (1 - 0.55 * Math.min(1, Math.max(0, age)));
        this._ring(x - nx * w, y - ny * w, z - nz * w, x + nx * w, y + ny * w, z + nz * w, age, d[b + 9] + (d[c + 9] - d[b + 9]) * f, (d[b + 8] + (d[c + 8] - d[b + 8]) * f) * boost * seen, t);
        if (open || q > 0) this._link();
        open = true;
      }
    }
  }
}
const VPR = [0, 0.25, 0.5, 0.75, 1];
const VP2 = (j, round) => (round ? VPR[j] : VP[j]);
const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
function up(attr, count) { attr.clearUpdateRanges(); attr.addUpdateRange(0, count); attr.needsUpdate = true; }

// How fast a point moves in its owner's own frame: running, dashing and turning on the spot draw nothing, a swing does.
class Meter {
  constructor() { this.x = this.y = this.z = this.t = 0; this.ok = false; this.v = 0; }
  read(p, pos, yaw, dt) {
    const c = Math.cos(yaw), s = Math.sin(yaw), rx = p.x - pos.x, rz = p.z - pos.z;
    const x = c * rx - s * rz, y = p.y - pos.y, z = s * rx + c * rz;
    this.t += dt;
    if (!this.ok || this.t > 0.007) {                      // hitstop runs on tiny steps: wait until there is something to measure
      this.v = this.ok ? Math.hypot(x - this.x, y - this.y, z - this.z) / this.t : 0;
      this.x = x; this.y = y; this.z = z; this.t = 0; this.ok = true;
    }
    return this.v;
  }
  reset() { this.ok = false; this.v = this.t = 0; }
}
const ramp = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export default function create(G) {
  const T = new Trails(G.scene);
  const sword = new Meter(), staff = new Meter(), bag = new Meter();
  const base = new THREE.Vector3(), tip = new THREE.Vector3(), last = new THREE.Vector3(), dir = new THREE.Vector3(), cam = new THREE.Vector3();
  const zero = { x: 0, y: 0, z: 0 };
  const opt = { style: 'steel', k: 0, life: undefined };
  let seenS, seenM, striking = false, off = false, kind = 'steel';
  let kS = 0, kC = 0, kB = 0, swing = '', gold = 0, scrapeT = 0, broken = 0;

  G.bus?.on?.('player:swing', (e) => { swing = e?.id ?? ''; });
  G.bus?.on?.('player:deflect', () => { gold = 0.9; T.flash('sword', 1.4); T.flash('crozier', 1.2); T.shatter('crozier'); broken = 0.22; });
  G.bus?.on?.('player:perfect', () => { gold = 1.1; });
  G.bus?.on?.('boss:hurt', (e) => { T.flash('sword', e?.crit ? 1.6 : e?.heavy ? 1.2 : 0.8); });
  G.bus?.on?.('player:hurt', () => { T.flash('crozier', 1); T.flash('sack', 0.6); });

  function player(dt) {
    const p = G.player, w = p?.sword;
    if (!w?.tip || !w?.base) return;
    const ps = p.state, pm = p.moveId ?? p.move?.id ?? swing;
    if (ps !== seenS || pm !== seenM) {
      seenS = ps; seenM = pm;
      const st = String(ps ?? '').toLowerCase(), all = st + ' ' + String(pm ?? '').toLowerCase();
      striking = /attack|ripost/.test(st);
      off = !striking && /roll|dodge|step|hurt|hit|knock|dead|death|grab|thrown|getup|heal/.test(st);
      kind = !striking ? 'steel' : /ripost/.test(all) ? 'thrust' : /counter|lunge/.test(all) ? 'gold' : /heavy|charge|sprint|light3/.test(all) ? 'heavy' : 'steel';
    }
    const v = sword.read(w.tip, p.pos ?? zero, p.yaw ?? 0, dt);
    const m = p.move, wind = striking && m?.hit0 !== undefined && (p.moveT ?? 9) < m.hit0 - 0.07;       // lifting the sword is not a cut
    const stab = kind === 'thrust', back = striking && m?.hit1 !== undefined && (p.moveT ?? 0) > m.hit1 + (stab ? 0.14 : 0.10);      // and neither is bringing it back
    const want = off ? 0 : ramp(7, 13, v) * (back ? (stab && p.moveT < m.hit1 + 0.75 ? 0.4 : 0) : wind ? 0.22 : striking ? 1 : 0.3);      // pulling it out of him: a thin arc, not a fan
    if (dt > 0) kS += (want - kS) * (1 - Math.exp(-dt * (want > kS ? 60 : 26)));
    if (kS < 0.02) return;
    const C = G.combat, earned = gold > 0 || C?.buffT > 0 || C?.counterT > 0;                      // gold is something you earn: a perfect dodge or a parry
    opt.style = G.fire?.blade > 0 ? 'fire' : earned && !stab ? 'gold' : back ? 'steel' : kind;            // his own fire can be carried off on the blade
    opt.k = kS; opt.life = undefined;
    // a hand's width of grip has no edge
    base.copy(w.tip).lerp(w.base, 0.82);
    T.blade('sword', base, w.tip, opt);
  }

  function boss(dt) {
    const b = G.boss; if (!b) return;
    const mv = b.move, stage = mv?.stage, pos = b.pos ?? zero, yaw = b.yaw ?? 0, p2 = (b.phase ?? 1) >= 2;
    const gate = b.hidden || (pos.y ?? 0) > 1.2 ? 0 : stage === 'active' ? 1 : stage === 'windup' ? 0.12 : stage === 'recover' ? 0.12 : 0.06;      // lifting it and taking it back are not blows
    const hits = mv?.hits;
    let dodge = false;
    if (hits?.length) { const t = mv.t ?? 0; let h = hits[0]; for (let i = 1; i < hits.length; i++) if (t >= hits[i].t0 - 0.35) h = hits[i]; dodge = h.parry === false; }

    const c = b.crozier;
    if (c?.tip && c?.base) {
      const v = staff.read(c.tip, pos, yaw, dt);
      const want = ramp(7, 15, v) * gate;
      if (dt > 0) kC += (want - kC) * (1 - Math.exp(-dt * (want > kC ? 50 : 20)));
      if (kC > 0.02) {
        opt.style = broken > 0 ? 'gold' : p2 ? (dodge ? 'inferno' : 'ember') : dodge ? 'danger' : 'candy';
        opt.k = kC; opt.life = undefined;
        // only the upper part cuts the air; the whole five metres would be a wall
        base.copy(c.tip).lerp(c.base, p2 ? 0.26 : 0.30);
        T.blade('crozier', base, c.tip, opt);
      }
      scrape(dt, c.tip, v, p2);
    }
    const s = b.sack;
    if (s?.pos) {
      const v = bag.read(s.pos, pos, yaw, dt);
      const want = ramp(5, 11, v) * gate;
      if (dt > 0) kB += (want - kB) * (1 - Math.exp(-dt * (want > kB ? 40 : 14)));
      if (kB > 0.02) { opt.style = 'sack'; opt.k = kB; opt.life = undefined; T.point('sack', s.pos, (s.r ?? 0.8) * 1.9, opt); }
    }
  }

  // the hook ploughs through the snow: spray, and a cue for whoever wants one ('scrape' on the bus). The furrow itself: world/decals.js
  const msg = { pos: new THREE.Vector3(), dir: new THREE.Vector3(), speed: 0, who: 'boss', hot: false };
  function scrape(dt, p, v, hot) {
    if (dt > 0.002) { dir.subVectors(p, last).divideScalar(dt); last.copy(p); }
    scrapeT -= dt;
    if (p.y > 0.28 || v < 5 || scrapeT > 0 || dt <= 0) return;
    scrapeT = 0.03;
    msg.pos.set(p.x, 0.04, p.z); msg.dir.copy(dir).normalize(); msg.speed = v; msg.hot = hot;
    G.fx?.burst?.('snow', msg.pos, { dir: msg.dir, n: 4, speed: Math.min(7, v * 0.3), size: 0.5, life: 0.5 });
    if (hot) G.fx?.burst?.('embers', msg.pos, { dir: msg.dir, n: 2, speed: 4 });
    G.bus?.emit?.('scrape', msg);
  }

  return {
    lib: T, styles: STYLES,
    blade: (id, b, t, o) => T.blade(id, b, t, o),
    point: (id, p, w, o) => T.point(id, p, w, o),
    flash: (id, p) => T.flash(id, p),
    shatter: (id) => T.shatter(id),
    kill: (id) => T.kill(id),
    clear: () => T.clear(),
    fixed(dt) {                                            // every sim step, so a slow frame still draws a round arc
      T.tick(dt);
      gold = Math.max(0, gold - dt); broken = Math.max(0, broken - dt);
      boss(dt);
    },
    late(dt) {
      const rdt = G.paused ? 0 : G.rdt ?? dt;              // frozen: nothing fades, but whoever looks around still sees the arc from the right side
      if (G.simulating && !G.paused) player(dt);
      G.camera ? cam.setFromMatrixPosition(G.camera.matrixWorld) : cam.set(0, 3, 10);
      if (G.player?.pos) T.mat.uniforms.uSelf.value = Math.hypot(G.player.pos.x - cam.x, G.player.pos.y + 1 - cam.y, G.player.pos.z - cam.z);
      T.update(0, rdt, cam);
    },
    reset() { T.clear(); sword.reset(); staff.reset(); bag.reset(); kS = kC = kB = 0; gold = broken = 0; swing = ''; },
  };
}
