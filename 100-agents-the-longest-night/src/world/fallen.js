// @module key=fallen order=64
// What you leave behind. Where you died, the next attempt finds your sword in the snow and your lantern still
// burning: walk over it and you win back a cocoa. It waits for one attempt only, so where you die matters.
// Older deaths stay as snowed-in swords. He tramples them, and your own blade rings against them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TUNING } from '../tuning.js';
import { groundHeight } from './terrain.js';
import { snowy } from './lib.js';
import { depthUniforms } from '../render/depth.js';

const MAX = 24;                       // swords in the snow, the newest last
const STAIN = { flask: 1, heal: 0, radius: 1.15, ...(TUNING.stain || {}) };
const TAKE_TIME = 0.95;               // the light flies back to you

const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// ---------- shapes ----------
function paint(geo, hex, shade) {
  geo.computeVertexNormals();                  // round things have shared corners and stay smooth, the blade has none and stays sharp
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const c = new THREE.Color(hex), p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const s = shade ? shade(p.getX(i), p.getY(i), p.getZ(i)) : 1;
    col[i * 3] = c.r * s; col[i * 3 + 1] = c.g * s; col[i * 3 + 2] = c.b * s;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// Blade down, pommel up. y = 0 is where the snow closes around it.
function swordGeometry() {
  const parts = [];
  const blade = (() => {                       // diamond section with a fuller, tapering towards the buried tip
    const rows = [[-0.34, 0.026, 0.006], [0.0, 0.031, 0.008], [0.30, 0.034, 0.0095], [0.60, 0.037, 0.011]];
    const pos = [];
    const ring = ([y, w, d]) => [[w, y, 0], [w * 0.42, y, d], [0, y, d * 0.62], [-w * 0.42, y, d], [-w, y, 0], [-w * 0.42, y, -d], [0, y, -d * 0.62], [w * 0.42, y, -d]];
    for (let i = 0; i < rows.length - 1; i++) {
      const a = ring(rows[i]), b = ring(rows[i + 1]);
      for (let k = 0; k < 8; k++) { const n = (k + 1) % 8; pos.push(...a[k], ...b[k], ...b[n], ...a[k], ...b[n], ...a[n]); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    return paint(g, 0x8b95a8, (x) => (Math.abs(x) > 0.024 ? 3.0 : 1.15));
  })();
  parts.push(blade);
  const guard = new THREE.CylinderGeometry(0.016, 0.022, 0.30, 8, 4).rotateZ(Math.PI / 2);
  { const p = guard.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - Math.abs(p.getX(i)) ** 2 * 1.5); }   // arms bend towards the blade
  parts.push(paint(guard.translate(0, 0.615, 0), 0x6d7484));
  parts.push(paint(new THREE.CylinderGeometry(0.0165, 0.019, 0.21, 9, 7).translate(0, 0.735, 0), 0x2a1f1a, (x, y) => (Math.round(y * 60) % 2 ? 0.75 : 1.15)));
  parts.push(paint(new THREE.SphereGeometry(0.031, 10, 7).scale(1, 0.8, 0.72).translate(0, 0.862, 0), 0x6b6455));
  // a night's snow on everything that faces up
  const snow = 0xb4c2d8;
  parts.push(paint(new THREE.SphereGeometry(0.032, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.62, 0.9).translate(0, 0.878, 0), snow));
  for (const s of [-1, 1]) parts.push(paint(new THREE.SphereGeometry(0.06, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.05, 0.42, 0.42).translate(s * 0.075, 0.622, 0), snow));
  // a strip of your cape, frozen to the guard
  const rag = new THREE.PlaneGeometry(0.13, 0.42, 3, 7);
  { const p = rag.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), k = (0.21 - y) / 0.42; p.setXYZ(i, 0.10 + x * (1 - k * 0.55) + k * k * 0.10, 0.41 + y + 0.02 * Math.sin(x * 60), 0.024 + 0.05 * k + 0.02 * Math.sin(k * 9 + x * 20)); } }
  const back = rag.clone(); { const ix = back.index.array; for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } back.translate(0, 0, -0.003); }
  parts.push(paint(rag, 0x272d3e), paint(back, 0x3a2f2a));
  return mergeGeometries(parts, false);
}

// A body the snow has almost covered: long axis along z, the sword stands at its head. The rim runs out flat into the snow.
function moundGeometry() {
  const R = 11, A = 30, pos = [], idx = [];
  const bump = (d, w) => Math.exp(-(d * d) / (w * w));
  for (let r = 0; r <= R; r++) for (let a = 0; a < A; a++) {
    const t = r / R, an = (a / A) * Math.PI * 2, x = Math.cos(an) * t * 0.95, z = Math.sin(an) * t * 1.5;
    let h = 0.20 * bump(x, 0.30) * bump(z, 0.72);                                        // back
    h += 0.10 * bump(z - 0.40, 0.20) * bump(Math.abs(x) - 0.20, 0.17);                    // shoulders
    h += 0.09 * bump(z - 0.66, 0.15) * bump(x, 0.14);                                     // hood
    h += 0.07 * bump(z + 0.52, 0.22) * bump(x - 0.14, 0.13) + 0.05 * bump(z + 0.70, 0.24) * bump(x + 0.13, 0.12);   // legs
    h += 0.012 * Math.sin(x * 11 + z * 6) + 0.010 * Math.sin(z * 13 - x * 5);
    pos.push(x, h * (1 - t ** 5) - 0.10 * t ** 4, z - 0.42);
    if (r < R) { const i = r * A + a, j = r * A + ((a + 1) % A); idx.push(i, j, i + A, j, j + A, i + A); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setIndex(idx);
  return paint(g, 0xa9b8d0, (x, y) => 0.84 + Math.max(0, y) * 0.7);
}

function lanternGeometry() {
  const parts = [], iron = 0x33363f;
  parts.push(paint(new THREE.CylinderGeometry(0.062, 0.074, 0.022, 8).translate(0, 0.011, 0), iron));
  parts.push(paint(new THREE.CylinderGeometry(0.018, 0.074, 0.05, 8).translate(0, 0.205, 0), iron));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; parts.push(paint(new THREE.BoxGeometry(0.008, 0.16, 0.008).translate(Math.cos(a) * 0.06, 0.10, Math.sin(a) * 0.06), iron)); }
  parts.push(paint(new THREE.TorusGeometry(0.034, 0.0055, 5, 12).translate(0, 0.258, 0), iron));
  parts.push(paint(new THREE.CylinderGeometry(0.02, 0.023, 0.05, 7).translate(0, 0.045, 0), 0xe8d3a8));
  parts.push(paint(new THREE.SphereGeometry(0.05, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.2, 0.42, 1.2).translate(0, 0.216, 0), 0xb4c2d8));
  return mergeGeometries(parts, false);
}

// All light of the lantern in one draw call: 0 what it shines on (worked out from the scene depth, so snow, swords and boots
// all catch it without a real light), 1 halo, 2 flame, 3 motes.
function lightGeometry(motes) {
  const n = 3 + motes, pos = new Float32Array(n * 12), uv = new Float32Array(n * 8), kind = new Float32Array(n * 4), seed = new Float32Array(n * 16), idx = [];
  for (let i = 0; i < n; i++) {
    const k = Math.min(i, 3);
    for (let v = 0; v < 4; v++) {
      const j = i * 4 + v;
      uv[j * 2] = v === 1 || v === 2 ? 1 : 0; uv[j * 2 + 1] = v >= 2 ? 1 : 0;
      kind[j] = k;
      for (let s = 0; s < 4; s++) seed[j * 4 + s] = hash(i * 7.31 + s * 3.77 + 1);
    }
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  g.setIndex(idx);
  return g;
}

const LIGHT_VERT = /* glsl */`
attribute float aKind; attribute vec4 aSeed;
uniform float uTime, uTake, uShow; uniform vec3 uFlame, uTo;
varying vec2 vP; varying float vKind, vA, vS; varying vec3 vRay, vC, vUp;
void main(){
  vRay = vC = vec3(0.); vUp = normalize((modelViewMatrix * vec4(0., 1., 0., 0.)).xyz);
  vP = uv * 2. - 1.; vKind = aKind; vA = uShow; vS = aSeed.x;
  float flick = 1. + .07 * sin(uTime * 9.1) + .05 * sin(uTime * 23.7 + 1.3);
  vec4 mv;
  if (aKind < .5) {                                   // the part of the screen the light can reach
    vec4 c = modelViewMatrix * vec4(uFlame.x, uFlame.y + .34, uFlame.z, 1.); vec2 f = vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
    float d = -c.z;
    vec2 p = d < 4.2 ? vP : clamp(f * (c.xy + vP * 3.5) / (d - 1.6), -1., 1.);
    if (d < -3.2 || uShow < .001) p = vec2(2.);
    vRay = vec3(p / f, -1.); vC = c.xyz; vA *= flick * (1. - uTake);
    gl_Position = vec4(p, -.9999, 1.);
    return;
  } else if (aKind < 1.5) {                           // halo
    mv = modelViewMatrix * vec4(uFlame, 1.); mv.xyz *= 1. - min(.4, 1.5 / max(length(mv.xyz), .1));       // a step nearer, so the snow does not cut it
    mv.xy += vP * max(.52, -mv.z * .030) * flick * (1. + uTake * 1.6);    // from afar it stays a small star
    vA *= flick * (1. - uTake) * (1. + uTake * 4.);
  } else if (aKind < 2.5) {                           // the flame, leaning a little
    mv = modelViewMatrix * vec4(uFlame, 1.);
    vec2 s = vec2(.026, .058) * (1. - uTake);
    mv.xy += vec2(vP.x * s.x + (vP.y + 1.) * .012 * sin(uTime * 5.3), vP.y * s.y * flick);
  } else {                                            // motes rise; taken, they stream into you
    float life = fract(uTime * (.09 + .08 * aSeed.y) + aSeed.z);
    float a = aSeed.z * 6.2832 + uTime * (.4 + aSeed.w) * .7;
    float r = .10 + .42 * aSeed.w * (.35 + life);
    vec3 p = uFlame + vec3(cos(a) * r, life * (.6 + aSeed.y * .6) - .04, sin(a) * r);
    float t = clamp((uTake * 1.55 - aSeed.x * .55), 0., 1.); t = t * t * (3. - 2. * t);
    vec3 mid = mix(p, uTo, .45) + vec3(0., .9 + aSeed.y, 0.);
    p = mix(mix(p, mid, t), mix(mid, uTo, t), t);
    mv = modelViewMatrix * vec4(p, 1.);
    float s = (.011 + .013 * aSeed.y) * (1. + 1.4 * step(.001, uTake));
    mv.xy += vP * s;
    vA *= mix(sin(life * 3.1416) * step(aSeed.x, .24), 1.3, step(.001, uTake)) * (1. - smoothstep(.92, 1., t));   // a handful of embers; taken, all of them
  }
  gl_Position = projectionMatrix * mv;
}`;

const LIGHT_FRAG = /* glsl */`
uniform float uTime; uniform highp sampler2D tDepth; uniform vec2 uRes;
varying vec2 vP; varying float vKind, vA, vS; varying vec3 vRay, vC, vUp;
void main(){
  vec3 gold = vec3(1., .455, .105); float r = length(vP), a = 0.; vec3 c;
  if (vKind < .5) {
    vec3 P = vRay * texture2D(tDepth, gl_FragCoord.xy / uRes).r, L = vC - P; float d2 = dot(L, L);
    vec3 N = normalize(cross(dFdx(P), dFdy(P)) + vec3(0., 0., 1e-9));
    float w = max(0., 1. - d2 / 10.2), e = w * w * (.28 + .72 * max(0., dot(N, normalize(L)))) / (.30 + 1.5 * d2);
    e *= 1. - .9 * smoothstep(-.12, .12, -dot(L, vUp));     // snow drinks the light, steel and cloth above it take little
    c = gold * e * .62; a = min(.5, e * .42);
  }
  else if (vKind < 1.5) { float f = max(0., 1. - r); c = gold * (f * f * f * .62); }
  else if (vKind < 2.5) {
    float w = .75 - .62 * smoothstep(-.2, 1., vP.y); float f = smoothstep(w, w * .25, abs(vP.x)) * smoothstep(-1., -.6, vP.y) * smoothstep(1., .55, vP.y);
    c = mix(vec3(1., .40, .06), vec3(1., .80, .46), smoothstep(.2, .9, f)) * f * 9.;
  } else { float f = max(0., 1. - r); c = vec3(1., .62, .24) * f * f * 5.; }
  gl_FragColor = vec4(c * vA, a * vA);     // premultiplied: a = 0 only adds light, the pool also takes the blue out of the snow
}`;

export default function create(G) {
  const root = new THREE.Group(); root.name = 'fallen';
  G.scene.add(root);

  const swordMat = snowy({ metal: 0.12, rough: 0.42, emissive: 0x2a3a5c, emissiveIntensity: 0.75, snow: 0.8, snowLo: 0.55, snowHi: 0.95, foot: 0.5, bump: 0.004, blotch: 0.35, scale: 6 });
  const snowMat = snowy({ rough: 0.88, snow: 1, snowLo: 0, snowHi: 0.3, foot: 1, bump: 0.02 });
  const swords = new THREE.InstancedMesh(swordGeometry(), swordMat, MAX);
  const mounds = new THREE.InstancedMesh(moundGeometry(), snowMat, MAX);
  const lantern = new THREE.Mesh(lanternGeometry(), swordMat);
  swords.name = 'fallen.swords'; mounds.name = 'fallen.mounds'; lantern.name = 'fallen.lantern';
  swords.frustumCulled = mounds.frustumCulled = false;
  swords.castShadow = true; swords.receiveShadow = mounds.receiveShadow = lantern.receiveShadow = true;   // same flags, same shader
  swords.count = mounds.count = 0;

  const u = { ...depthUniforms, uTime: { value: 0 }, uTake: { value: 0 }, uShow: { value: 0 }, uFlame: { value: new THREE.Vector3(0, 0.13, 0) }, uTo: { value: new THREE.Vector3() } };
  const glow = new THREE.Mesh(lightGeometry(38), new THREE.ShaderMaterial({
    uniforms: u, vertexShader: LIGHT_VERT, fragmentShader: LIGHT_FRAG,
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  }));
  glow.name = 'fallen.light'; glow.frustumCulled = false; glow.renderOrder = 6;
  const spot = new THREE.Group(); spot.add(lantern, glow); spot.visible = false;
  root.add(swords, mounds, spot);

  // ---------- memory ----------
  const falls = [];          // {x, z, yaw, attempt, seed, y, tilt, tiltDir, wob, wobV, knocked, k}
  let pending = null;        // died, not placed yet
  let stain = null;          // the newest one, while it still burns
  let take = 0;              // seconds left of the light flying home
  let settle = false;        // ask the snow for its height and press the body into it, one step after the reset
  let wipe = false, awake = 0, tellT = 0, tells = 0, hint = null;

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), v = new THREE.Vector3(), s1 = new THREE.Vector3(1, 1, 1), axis = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

  function pose(i) {
    const f = falls[i];
    axis.set(Math.cos(f.tiltDir), 0, -Math.sin(f.tiltDir));
    q.setFromAxisAngle(axis, f.tilt + f.wob);
    q2.setFromAxisAngle(UP, f.yaw + f.seed * 5);
    q.multiply(q2);
    v.set(f.x, f.y - f.sink, f.z);
    swords.setMatrixAt(i, m.compose(v, q, s1));
    q.setFromAxisAngle(UP, f.yaw);
    v.set(f.x, f.y - f.age * 0.012, f.z);
    mounds.setMatrixAt(i, m.compose(v, q, s1));
    swords.instanceMatrix.needsUpdate = mounds.instanceMatrix.needsUpdate = true;
  }

  function layAll() {
    for (let i = 0; i < falls.length; i++) {
      const f = falls[i];
      f.age = falls.length - 1 - i;
      f.y = groundHeight(f.x, f.z);
      f.sink = Math.min(0.20, f.age * 0.03);
      f.wob = f.wobV = 0; f.knocked = false; f.k = 0;
      f.tilt = 0.10 + 0.24 * f.seed; f.tiltDir = f.seed * 40;
      pose(i);
    }
    swords.count = mounds.count = falls.length;
    if (stain) {
      // the lantern lies at the hand, a step beside the blade
      const a = stain.yaw + 0.9;
      spot.position.set(stain.x + Math.sin(a) * 0.55, 0, stain.z + Math.cos(a) * 0.55);
      spot.position.y = groundHeight(spot.position.x, spot.position.z) - 0.012;
      lantern.rotation.set(0.16, stain.seed * 6, -0.20);
    }
  }

  function remember() {
    const p = G.player?.pos; if (!p || G.practice) return;
    const r = Math.hypot(p.x, p.z), k = r > 21.5 ? 21.5 / r : 1;
    pending = { x: p.x * k, z: p.z * k, yaw: G.player.yaw || 0, attempt: G.attempt || falls.length + 1, seed: hash((falls.length + 1) * 3.3 + p.x), y: 0, sink: 0, tilt: 0.2, tiltDir: 0, wob: 0, wobV: 0, knocked: false, k: 0, age: 0 };
  }

  function knock(i, dx, dz, power) {
    const f = falls[i];
    if (f.knocked || (stain && f === stain)) return;       // the burning one is never taken from you
    f.knocked = true; f.k = 0; f.tiltDir = Math.atan2(dx, dz) ; f.from = f.tilt; awake = 1;
    v.set(f.x, f.y + 0.1, f.z);
    G.fx?.burst?.('snow', v, { n: 14 + 10 * power, speed: 2.4, size: 0.16 });
    G.audio?.play?.('crozierDrop', { pos: v, gain: 0.35, rate: 1.7 });
  }

  function takeStain() {
    const f = stain, p = G.player; stain = null; take = TAKE_TIME; tells = 9; hint?.close?.(true); hint = null;
    const max = (p.maxFlasks ?? TUNING.player?.flask?.count ?? 4) + 1;
    if (STAIN.flask && typeof p.flasks === 'number') p.flasks = Math.min(max, p.flasks + STAIN.flask);
    if (STAIN.heal && p.hp > 0) p.hp = Math.min(p.maxHp ?? 100, p.hp + STAIN.heal);
    v.copy(spot.position); v.y += 0.2;
    G.fx?.burst?.('gold', v, { n: 26, speed: 1.6, size: 0.05, life: 0.9 });
    G.lights?.flash?.(v, 0xffb45a, 70, 0.55, 9);
    G.audio?.play?.('player.heal.swell', { pos: v, gain: 0.9 });
        G.bus?.emit?.('stain:taken', { pos: { x: f.x, y: f.y, z: f.z }, attempt: f.attempt });
  }

  G.bus?.on?.('player:death', remember);
  G.bus?.on?.('state', (e) => { if ((e?.now ?? e) === 'won') wipe = true; });
  G.bus?.on?.('impact', (e) => {
    if (!e?.pos) return; const R = (e.r || 2) + 0.4;
    for (let i = 0; i < falls.length; i++) { const dx = falls[i].x - e.pos.x, dz = falls[i].z - e.pos.z; if (dx * dx + dz * dz < R * R) knock(i, dx, dz, e.power ?? 0.6); }
  });
  G.bus?.on?.('player:swing', () => {                      // your blade finds the old ones: they ring and shiver
    const p = G.player; if (!p?.pos || !falls.length) return;
    const fx = Math.sin(p.yaw), fz = Math.cos(p.yaw); let rung = false;
    for (let i = 0; i < falls.length; i++) {
      const f = falls[i], dx = f.x - p.pos.x, dz = f.z - p.pos.z, d = Math.hypot(dx, dz);
      if (f.knocked || d > 2.1 || (d > 0.4 && (dx * fx + dz * fz) / d < 0.3)) continue;
      f.wobV += 5.5; awake = 1;
      if (!rung) { rung = true; v.set(f.x, f.y + 0.5, f.z); G.fx?.burst?.('sparks', v, { n: 8, speed: 3 }); G.audio?.play?.('hitIron', { pos: v, gain: 0.4, rate: 1.3 }); }
    }
  });

  return {
    /** The burning one, if it is still there: {x, z, attempt}. */
    get stain() { return stain; },
    get count() { return falls.length; },
    /** For tests: pretend you died here. */
    plant(x, z, yaw = 0) { pending = null; remember(); if (!pending) pending = { attempt: 1, seed: hash(x + z), y: 0, sink: 0, wob: 0, wobV: 0, k: 0, age: 0 }; Object.assign(pending, { x, z, yaw }); this.reset(); },

    reset() {
      if (wipe) { falls.length = 0; stain = null; wipe = false; }
      if (pending) { falls.push(pending); if (falls.length > MAX) falls.shift(); stain = pending; pending = null; }
      take = 0; u.uTake.value = 0; u.uShow.value = 0; tellT = 0; hint = null;
      settle = true; awake = 0;
      layAll();
      spot.visible = !!stain && !G.practice;
    },

    fixed(dt) {
      if (settle) {                                        // now the snow has been smoothed again
        settle = false; layAll();
        if (stain && !G.practice) {
          const sx = Math.sin(stain.yaw), sz = Math.cos(stain.yaw);
          for (let i = 0; i < 3; i++) G.snow?.stamp?.(stain.x - sx * (0.1 + i * 0.42), stain.z - sz * (0.1 + i * 0.42), 0.42 - i * 0.05, 0.09);
          v.set(stain.x - sx * 0.3, stain.y, stain.z - sz * 0.3);
          G.fx?.decal?.('blood', v, 1.3, stain.yaw);
        }
      }
      if (stain && G.state === 'fight' && !G.practice) {
        const p = G.player;
        if (tells < 2 && (tellT += dt) > 3.2) { tells++; tellT = -1e9; hint = G.tutorial?.prompt?.(undefined, 'Your lantern still burns where you fell. Reach it, and a cup comes back', { id: 'stain', time: 5, rank: 1 }); }
        if (p?.pos && p.hp > 0) { const dx = p.pos.x - spot.position.x, dz = p.pos.z - spot.position.z; if (dx * dx + dz * dz < STAIN.radius * STAIN.radius) takeStain(); }
      }
      if (falls.length > 1 || awake) {
        const b = G.boss?.pos;
        let moving = false;
        for (let i = 0; i < falls.length; i++) {
          const f = falls[i];
          if (b && !f.knocked) { const dx = f.x - b.x, dz = f.z - b.z; if (dx * dx + dz * dz < 0.95) knock(i, dx, dz, 0.5); }
          if (f.knocked && f.k < 1) {                      // falls over, bounces once, stays down
            f.k = Math.min(1, f.k + dt / 0.55);
            const k = f.k < 0.62 ? (f.k / 0.62) ** 2 : 1 - 0.13 * Math.sin(((f.k - 0.62) / 0.38) * Math.PI);
            f.tilt = f.from + (1.46 - f.from) * k; f.sink = Math.min(0.20, f.age * 0.03) * (1 - k) - 0.02 * k;
            pose(i); moving = true;
          } else if (f.wob || f.wobV) {
            f.wobV += (-f.wob * 900 - f.wobV * 5) * dt; f.wob += f.wobV * dt;
            if (Math.abs(f.wob) + Math.abs(f.wobV) * 0.03 < 0.002) f.wob = f.wobV = 0;
            pose(i); moving = true;
          }
        }
        awake = moving ? 1 : 0;
      }
    },

    update(dt) {
      if (!spot.visible) return;
      u.uTime.value += dt;
      if (stain) { u.uShow.value = Math.min(1, u.uShow.value + dt * 0.9); return; }
      take -= dt;
      const p = G.player;
      if (p?.pos) u.uTo.value.set(p.pos.x - spot.position.x, 1.05 - spot.position.y + (p.pos.y || 0), p.pos.z - spot.position.z);
      u.uTake.value = 1 - Math.max(0, take) / TAKE_TIME;
      if (take <= 0) { u.uShow.value = Math.max(0, u.uShow.value - dt * 6); if (u.uShow.value <= 0) spot.visible = false; }
    },
  };
}
