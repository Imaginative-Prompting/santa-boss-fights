// @module key=distort order=72
// Bent air. Slams send a dome of pressure through the world, heat shivers above everything that burns, and the big swings
// of the staff and the sack drag the air behind them.
//
//   G.distort.ring(pos, {r, power, dur})            one shock dome: grows to r metres
//   G.distort.haze(id, pos, {w, h, power})          hot air standing on pos; call it every frame, stop and it dies down
//   G.distort.render(renderer, camera, depth, size) → texture with uv offsets in xy, or null when nothing bends (then it costs nothing)
// One target of a quarter of the picture's size, two draw calls while something is going on.
import * as THREE from 'three';
import { STYLES } from '../fx/trails.js';

const RINGS = 10, HAZES = 10, MAX = RINGS + HAZES;

const NOISE = /* glsl */`
float h21(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
`;

const AIR_VERT = /* glsl */`
precision highp float;
attribute vec3 aPos;
attribute vec4 aDim;      // shock: radius, -, progress, power    haze: width, height, -, power
attribute vec2 aKind;     // 0 shock, 1 haze; seed
out vec2 vP; out vec4 vD; out vec2 vK; out vec2 vAmp; out float vZ;
void main() {
  vec3 p = (viewMatrix * vec4(aPos, 1.0)).xyz;
  if (aKind.x < 0.5) p.xy += position.xy * aDim.x;
  else {
    vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz, side = normalize(cross(up, normalize(-p)) + vec3(1e-4, 0.0, 0.0));
    p += side * position.x * aDim.x * 0.5 + up * (position.y * 0.5 + 0.5) * aDim.y;
  }
  vP = position.xy; vD = aDim; vK = aKind; vZ = -p.z;
  vAmp = vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * 0.5 / max(vZ, 1.0);   // metres to picture units
  gl_Position = projectionMatrix * vec4(p, 1.0);
}`;

const AIR_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tDepth; uniform vec2 uInv; uniform float uTime;
in vec2 vP; in vec4 vD; in vec2 vK; in vec2 vAmp; in float vZ;
out vec4 o;
${NOISE}
void main() {
  float z = texture(tDepth, gl_FragCoord.xy * uInv).r;
  vec2 d;
  if (vK.x < 0.5) {
    float r = length(vP); if (r > 1.0) discard;
    float x = (r - 0.80) / 0.085, fade = 1.0 - vD.z;
    float prof = x * exp(-x * x) * 1.6 + 0.25 * exp(-x * x);
    float vis = smoothstep(0.0, 0.6, z - (vZ - vD.x * 0.85));               // a dome: its near side stands in front of the centre
    d = vP / max(r, 1e-3) * prof * vD.w * fade * fade * vis * 0.05 * min(vD.x, 7.0);
    d *= 1.0 - smoothstep(0.55, 1.0, vD.x / max(vZ, 0.5));                    // the dome is over before it swallows the lens
  } else {
    float m = (1.0 - vP.x * vP.x); m *= m;
    float y = vP.y * 0.5 + 0.5; m *= smoothstep(0.0, 0.12, y) * (1.0 - smoothstep(0.35, 1.0, y));
    m *= smoothstep(-0.2, 0.5, z - vZ + 0.6);
    vec2 q = vec2(vP.x * vD.x * 1.5, y * vD.y * 0.9 - uTime * 2.1) + vK.y * 31.0;
    d = vec2(vn(q * 1.6) - 0.5 + (vn(q * 3.7 + 9.0) - 0.5) * 0.6, (vn(q * 1.6 + 40.0) - 0.5) * 0.6) * m * vD.w * 0.10;
  }
  d *= vAmp;
  float l = length(d); if (l > 0.010) d *= 0.010 / l;                       // never more than a hundredth of the picture
  o = vec4(d, 0.0, 0.0);
}`;

const names = Object.keys(STYLES);
// metres of air each ribbon drags along; round ribbons are negative
const DRAG = { sack: 0.30, candy: 0.10, danger: 0.16, ember: 0.15, inferno: 0.20, gold: 0.09, heavy: 0.05, thrust: 0.05, ghost: 0.22, coal: 0.07, soot: 0.16, wind: 0.10 };
const WAKE_VERT = /* glsl */`
precision highp float;
uniform float uDrag[${names.length}];
attribute vec4 aUv; attribute vec2 aStyle;
out vec4 vU; out float vDrag; out vec2 vAmp; out float vZ;
void main() {
  vec4 p = modelViewMatrix * vec4(position, 1.0);
  vU = aUv; vDrag = uDrag[int(aStyle.x + 0.5)] * (fract(aStyle.x) > 0.1 ? -1.0 : 1.0); vZ = -p.z;
  vAmp = vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * 0.5 / max(vZ, 1.0);
  gl_Position = projectionMatrix * p;
}`;
const WAKE_FRAG = /* glsl */`
precision highp float;
uniform sampler2D tDepth; uniform vec2 uInv;
in vec4 vU; in float vDrag; in vec2 vAmp; in float vZ;
out vec4 o;
void main() {
  float z = texture(tDepth, gl_FragCoord.xy * uInv).r;
  vec2 g = vec2(dFdx(vU.z), dFdy(vU.z)); float l = length(g);
  if (l < 1e-6) discard;
  float e = vDrag < 0.0 ? 1.0 - abs(vU.y * 2.0 - 1.0) : vU.y * (1.0 - smoothstep(0.9, 1.0, vU.y));
  float fade = 1.0 - clamp(vU.x, 0.0, 1.0);
  float m = smoothstep(0.0, 0.7, e) * fade * smoothstep(0.0, 0.12, vU.x) * min(vU.w, 1.0) * smoothstep(-0.1, 0.4, z - vZ + 0.2);
  vec2 d = g / l * abs(vDrag) * m * vAmp;
  l = length(d); if (l > 0.010) d *= 0.010 / l;
  o = vec4(d, 0.0, 0.0);
}`;

export default function create(G) {
  const add = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false, side: THREE.DoubleSide, glslVersion: THREE.GLSL3,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneFactor };
  const shared = { tDepth: { value: null }, uInv: { value: new THREE.Vector2() }, uTime: { value: 0 } };

  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const inst = (n, name) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * n), n); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a; };
  const aPos = inst(3, 'aPos'), aDim = inst(4, 'aDim'), aKind = inst(2, 'aKind');
  geo.instanceCount = 0;
  const air = new THREE.Mesh(geo, new THREE.ShaderMaterial({ name: 'air', vertexShader: AIR_VERT, fragmentShader: AIR_FRAG, uniforms: shared, ...add }));
  air.frustumCulled = false;

  const wake = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ name: 'air wake', vertexShader: WAKE_VERT, fragmentShader: WAKE_FRAG,
    uniforms: { ...shared, uDrag: { value: names.map((n) => DRAG[n] || 0) } }, ...add }));
  wake.frustumCulled = false; wake.visible = false;
  const scene = new THREE.Scene(); scene.add(air, wake); scene.matrixWorldAutoUpdate = true;

  const target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false });

  const rings = Array.from({ length: RINGS }, () => ({ x: 0, y: 0, z: 0, r: 1, power: 0, t: 1, dur: 0, wait: 0, seed: 0 }));
  const hazes = Array.from({ length: HAZES }, (_, i) => ({ id: null, x: 0, y: 0, z: 0, w: 1, h: 1, power: 0, want: 0, fed: 0, seed: i * 0.37 }));
  let next = 0, power = 1, any = 0;

  function ring(pos, o) {
    if (!pos) return;
    const s = rings[next = (next + 1) % RINGS];
    s.x = pos.x; s.y = pos.y ?? 0; s.z = pos.z; s.r = o?.r ?? 4; s.power = o?.power ?? 1; s.dur = o?.dur ?? 0.45; s.t = 0; s.wait = o?.delay ?? 0;
  }
  function haze(id, pos, o) {
    let s = null;
    for (let i = 0; i < HAZES; i++) if (hazes[i].id === id) { s = hazes[i]; break; }
    if (!s) for (let i = 0; i < HAZES; i++) if (hazes[i].id === null) { s = hazes[i]; s.id = id; s.power = 0; break; }
    if (!s) return;
    s.x = pos.x; s.y = pos.y ?? 0; s.z = pos.z; s.w = o?.w ?? 2; s.h = o?.h ?? 3; s.want = o?.power ?? 1; s.fed = 0.12;
  }

  const at = new THREE.Vector3();
  const R1 = { r: 4, power: 1, dur: 0.45, delay: 0 };
  const go = (pos, r, p, dur, delay = 0) => { R1.r = r; R1.power = p; R1.dur = dur; R1.delay = delay; ring(pos, R1); };
  const on = (n, f) => G.bus?.on?.(n, f);
  on('impact', (e) => {
    if (!e?.pos) return;
    const p = Math.min(1.4, e.power ?? 0.6);
    if (p < 0.25) return;
    at.set(e.pos.x, 0.3, e.pos.z); go(at, 2.2 + (e.r ?? 1.5) * 1.5 + p * 2.5, 0.35 + p * 0.75, 0.32 + p * 0.22);
  });
  // (parry, perfect dodge, stagger and his roar ring on the glass itself: fx/lens.js)

  (G.warm ||= []).push({ scene, camera: G.camera, target });        // compiled behind the loading screen, not at the first slam

  const hz = { w: 3.4, h: 5.2, power: 1 };
  return {
    ring, haze,
    get power() { return power; }, set power(v) { power = v; },
    get texture() { return target.texture; },
    late() {
      if (G.paused) return;
      const b = G.boss, rdt = G.rdt, step = rdt * Math.max(0.45, Math.min(1, G.timeScale ?? 1));      // air does not wait for slow motion
      for (let i = 0; i < RINGS; i++) { const s = rings[i]; if (s.t < 1) { if (s.wait > 0) s.wait -= step; else s.t = Math.min(1, s.t + step / Math.max(0.05, s.dur)); } }
      if (G.simulating && b?.pos && (b.phase ?? 1) >= 2 && !b.hidden) { at.set(b.pos.x, 1.4, b.pos.z); hz.power = b.dead ? 0.3 : 1; haze('boss', at, hz); }
      for (let i = 0; i < HAZES; i++) {
        const s = hazes[i]; if (s.id === null) continue;
        s.fed -= rdt; if (s.fed < 0) s.want = 0;
        s.power += (s.want - s.power) * Math.min(1, rdt * 4);
        if (s.want === 0 && s.power < 0.02) s.id = null;
      }
      let n = 0;
      for (let i = 0; i < RINGS; i++) {
        const s = rings[i]; if (s.t >= 1 || s.wait > 0 || s.t <= 0) continue;
        const g = 1 - (1 - s.t) * (1 - s.t) * (1 - s.t);
        aPos.setXYZ(n, s.x, s.y, s.z); aDim.setXYZW(n, s.r * (0.12 + 0.88 * g), 0, s.t, s.power * power); aKind.setXY(n, 0, s.seed); n++;
      }
      for (let i = 0; i < HAZES; i++) { const s = hazes[i]; if (s.id === null) continue; aPos.setXYZ(n, s.x, s.y, s.z); aDim.setXYZW(n, s.w, s.h, 0, s.power * power); aKind.setXY(n, 1, s.seed); n++; }
      geo.instanceCount = n; air.visible = n > 0;
      if (n) { aPos.needsUpdate = aDim.needsUpdate = aKind.needsUpdate = true; }
      const m = G.trails?.lib?.mesh;
      if (m) { if (wake.geometry !== m.geometry) wake.geometry = m.geometry; wake.visible = m.visible; }
      any = n + (wake.visible ? 1 : 0);
    },
    render(renderer, camera, depth, size) {
      if (!any || power <= 0 || G.quality === 'low') return null;
      const w = Math.max(16, (size?.w ?? 1920) >> 2), h = Math.max(16, (size?.h ?? 1080) >> 2);
      if (target.width !== w || target.height !== h) target.setSize(w, h);
      shared.tDepth.value = depth; shared.uInv.value.set(1 / w, 1 / h); shared.uTime.value = (G.time ?? 0) % 300;
      const old = renderer.getRenderTarget(), auto = renderer.autoClear;
      renderer.getClearColor(clearC); const ca = renderer.getClearAlpha();
      renderer.setClearColor(0x000000, 0); renderer.autoClear = true;
      renderer.setRenderTarget(target); renderer.render(scene, camera);
      renderer.setRenderTarget(old); renderer.autoClear = auto; renderer.setClearColor(clearC, ca);
      return target.texture;
    },
    reset() { for (const s of rings) s.t = 1; for (const s of hazes) { s.id = null; s.power = 0; } geo.instanceCount = 0; any = 0; },
  };
}
const clearC = new THREE.Color();
