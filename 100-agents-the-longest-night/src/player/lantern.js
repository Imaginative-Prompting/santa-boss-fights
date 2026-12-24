// @module key=lantern order=27
// The knight's lantern: a gothic iron lamp swinging from the belt.
// Its flame IS the player's life: it shrinks and turns from gold to ember as HP goes, leans away from him, ducks when he
// winds up for something that cannot be blocked, flares on a perfect dodge or deflect, swells again when he drinks, and
// goes out with a wisp of smoke at death. The light it throws on the snow follows, so the night closes in as you weaken.
// Local space: origin = top of the hook, the lamp hangs down -Y (0.27 m).
import * as THREE from 'three';
import { Builder, lin } from './geo.js';
import { noiseTex, createSwordMaterial } from './sword.js';

const WICK_Y = -0.196, FLAME_Y = -0.176, LEN = 0.17;
const mix = (a, b, t) => a + (b - a) * t;
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

/* ------------------------------------------------ geometry ------------------------------------------------ */
function buildBody() {
  const b = new Builder(), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0);
  const iron = lin(0x3a3e48), dark = lin(0x262932), brass = lin(0xb5853a), wax = lin(0xe8d3a8), strap = lin(0x2a1c15);
  const I = [0.45, 0.9, 0, 1], B = [0.36, 1, 0, 1];
  // leather loop on the belt, iron hook, ring
  b.bar((t, o) => o.set(0, mix(0.030, -0.012, t), 0.0035 * Math.sin(t * 5)), () => [0.011, 0.0028], X, Z, { n: 5, col: strap, mat: [0.7, 0, 0, 1], chamfer: 0.4 });
  b.wire((t, o) => { const a = mix(-2.2, 2.6, t); o.set(Math.sin(a) * 0.0105, -0.020 - Math.cos(a) * -0.0105, 0); }, 0.0022, { n: 14, seg: 6, col: iron, mat: I });
  b.wire((t, o) => { const a = t * Math.PI * 2; o.set(0, -0.045 + Math.cos(a) * 0.0165, Math.sin(a) * 0.0165); }, 0.0025, { n: 20, seg: 6, col: iron, mat: I, closed: true });
  // finial, chimney with vents, hexagonal witch's-hat roof
  b.lathe([[0.0045, -0.056], [0.0085, -0.061], [0.0050, -0.066], [0.0120, -0.070], [0.0135, -0.074], [0.0105, -0.078], [0.0105, -0.088]], 14, { col: brass, mat: B, smooth: true });
  b.lathe([[0.0200, -0.084], [0.0235, -0.089], [0.0215, -0.092]], 12, { col: iron, mat: I });
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; b.bar((t, o) => o.set(Math.cos(a) * 0.0180, mix(-0.090, -0.104, t), Math.sin(a) * 0.0180), () => [0.0026, 0.0026], X, Z, { n: 1, col: iron, mat: I }); }
  b.lathe([[0.0190, -0.1035], [0.0275, -0.1080], [0.0430, -0.1180], [0.0665, -0.1290], [0.0690, -0.1330], [0.0600, -0.1345]], 6, { col: iron, mat: I, facet: true });
  // body: six posts, pointed arches between them, brass rails
  const R = 0.0545, corner = (i, r, y, o) => o.set(Math.cos(i / 6 * Math.PI * 2) * r, y, Math.sin(i / 6 * Math.PI * 2) * r), A = new THREE.Vector3(), C = new THREE.Vector3();
  for (let i = 0; i < 6; i++) {
    b.wire((t, o) => corner(i, R + 0.0010, mix(-0.133, -0.235, t), o), (t) => 0.0034 + 0.0012 * Math.exp(-Math.pow((t - 0.5) / 0.05, 2)), { n: 16, seg: 6, col: iron, mat: [0.45, 0.9, 4, 1] });
    for (const s of [0, 1]) b.wire((t, o) => { corner(i, R, 0, A); corner(i + 1, R, 0, C); const k = s ? 1 - t * 0.5 : t * 0.5; o.lerpVectors(A, C, k); o.y = -0.171 + 0.034 * Math.sin(Math.min(1, t) * Math.PI * 0.5) * (0.62 + 0.38 * t); }, 0.0018, { n: 8, seg: 5, col: iron, mat: [0.45, 0.9, 4, 1] });
    for (const y of [-0.1365, -0.2330]) b.wire((t, o) => { corner(i, R + 0.0015, y, A); corner(i + 1, R + 0.0015, y, C); o.lerpVectors(A, C, t); }, 0.0030, { n: 2, seg: 6, col: brass, mat: [0.36, 1, 4, 1] });
  }
  // foot
  b.lathe([[0.0560, -0.2345], [0.0670, -0.2380], [0.0690, -0.2440], [0.0600, -0.2500], [0.0500, -0.2530], [0.0001, -0.2530]].reverse(), 6, { col: iron, mat: I, facet: true });
  b.lathe([[0.0001, -0.2360], [0.0560, -0.2355]], 6, { col: dark, mat: [0.6, 0.6, 4, 1] });
  b.lathe([[0.0001, -0.2680], [0.0060, -0.2650], [0.0080, -0.2600], [0.0050, -0.2530]], 10, { col: brass, mat: B, smooth: true });
  // candle, melted unevenly, with runs of wax and a wick
  b.grid(14, 8, (u, v, o) => { const a = u * Math.PI * 2, y = mix(-0.2355, WICK_Y - 0.007 + 0.004 * Math.sin(a * 2 + 1), v), r = 0.0165 + 0.0016 * Math.sin(a * 3) * (1 - v) + 0.003 * Math.pow(1 - v, 4); o.set(Math.cos(a) * r, y, Math.sin(a) * r); }, { col: wax, mat: [0.55, 0, 5, 1], outward: (p, o) => o.set(p.x, 0, p.z) });
  b.grid(14, 3, (u, v, o) => { const a = u * Math.PI * 2, r = 0.0165 * v; o.set(Math.cos(a) * r, WICK_Y - 0.012 + (0.005 + 0.004 * Math.sin(a * 2 + 1)) * v * v, Math.sin(a) * r); }, { col: wax, mat: [0.4, 0, 5, 1], outward: (p, o) => o.set(0, 1, 0) });
  b.wire((t, o) => o.set(0.0015 * t * t, WICK_Y - 0.013 + t * 0.013, 0), 0.0011, { n: 4, seg: 5, col: lin(0x0c0a09), mat: [1, 0, 0, 1] });
  void Y;
  return b.geometry();
}
function buildGlass() {
  const b = new Builder(), A = new THREE.Vector3(), C = new THREE.Vector3(), R = 0.0520;
  for (let i = 0; i < 6; i++) b.grid(2, 5, (u, v, o) => { const a0 = i / 6 * Math.PI * 2, a1 = (i + 1) / 6 * Math.PI * 2, y = mix(-0.234, -0.134, v); A.set(Math.cos(a0) * R, y, Math.sin(a0) * R); C.set(Math.cos(a1) * R, y, Math.sin(a1) * R); o.lerpVectors(A, C, u); }, { col: [1, 1, 1], mat: [0.1, 0, i, 1], outward: (p, o) => o.set(p.x, 0, p.z), extFn: (u, v) => [u, v, i] });
  return b;
}
// everything that glows or shines through, in one draw: aKind 3 = panes of glass, 1 = halo, 2 = smoke, 0 = flame
function buildFlame() {
  const g = new THREE.BufferGeometry(), p = [], uv = [], k = [], idx = [], n = [], ex = [], gl = buildGlass();
  p.push(...gl.pos); n.push(...gl.nor); ex.push(...gl.ext); idx.push(...gl.idx); for (let i = 0; i < gl.pos.length / 3; i++) { uv.push(0, 0); k.push(3); }
  for (const kind of [1, 2, 0]) { const o = p.length / 3; p.push(-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0); uv.push(0, 0, 1, 0, 1, 1, 0, 1); k.push(kind, kind, kind, kind); for (let i = 0; i < 4; i++) { n.push(0, 0, 1); ex.push(0, 0, 0); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(k, 1)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aExt', new THREE.Float32BufferAttribute(ex, 3)); g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2); return g;
}
let _geos = null;
const geos = () => (_geos ||= { body: buildBody(), flame: buildFlame() });

/* ------------------------------------------------ materials ------------------------------------------------ */
function makeUniforms() {
  return { uNoise: { value: noiseTex() }, uTime: { value: 0 }, uFlame: { value: 1 }, uGlow: { value: new THREE.Color(1, 0.6, 0.25) }, uHot: { value: new THREE.Color(1, 0.8, 0.5) }, uLean: { value: new THREE.Vector2() },
    uFlare: { value: 0 }, uSmoke: { value: 0 }, uFrost: { value: 0.35 }, uCenter: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uCrack: { value: 0 }, uHalo: { value: 1 } };
}
function flameMaterial(u) {
  return new THREE.ShaderMaterial({ name: 'player_lantern_flame', uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute float aKind; attribute vec3 aExt; varying vec3 vE, vN, vV; uniform vec3 uCenter, uUp; uniform float uFlame, uFlare, uSmoke, uHalo; uniform vec2 uLean; varying vec2 vUv; varying float vK;
      void main(){ vUv = uv; vK = aKind; vE = aExt; vN = normalMatrix * normal; vec4 c = viewMatrix * vec4(uCenter, 1.); vV = -(modelViewMatrix * vec4(position, 1.)).xyz; if (aKind > 2.5) { gl_Position = projectionMatrix * vec4(-vV, 1.); return; } vec2 p = position.xy;
        vec3 up = normalize((viewMatrix * vec4(uUp, 0.)).xyz); vec2 u2 = normalize(up.xy + vec2(0., 1e-4)); vec2 r2 = vec2(u2.y, -u2.x);
        if (aKind < .5) { float h = .105 * (.35 + .65 * uFlame) * (1. + uFlare * .5), w = .062 * (.55 + .45 * uFlame); vec2 q = r2 * p.x * w + u2 * ((p.y + .5) * h - .017); q += uLean * pow(max(0., p.y + .5), 1.6) * h * .8; c.xy += q; }
        else if (aKind < 1.5) { float s = (.62 + .5 * uFlare) * (.45 + .55 * uFlame) * uHalo; c.xy += p * s; c.xyz *= 1. - min(.4, .11 / max(.3, -c.z)); }
        else { c.xy += vec2(p.x * .16, p.y * .5 + .30); c.xyz *= 1. - min(.4, .12 / max(.3, -c.z)); }
        gl_Position = projectionMatrix * c; if (aKind > 1.5 && uSmoke < .01) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: `uniform sampler2D uNoise; uniform float uTime, uFlame, uFlare, uSmoke, uFrost; uniform vec3 uGlow, uHot; varying vec2 vUv; varying float vK; varying vec3 vE, vN, vV;
      vec4 pane(){ vec4 n = texture2D(uNoise, vec2(vE.x * .21 + vE.z * .37, vE.y * .3)), f = texture2D(uNoise, vec2(vE.x * 1.3 + vE.z * .71, vE.y * 1.9));
        vec2 q = vec2((vE.x - .5) * .9, (vE.y - .58)); float r2 = dot(q, q), ed = clamp(max(abs(vE.x - .5) * 2., abs(vE.y - .5) * 2.), 0., 1.), rime = smoothstep(.55, 1.05, ed + (f.r - .5) * .8) * uFrost * 1.5;
        float glow = exp(-r2 * 7.) * (.75 + .5 * n.r), fres = pow(1. - min(1., abs(dot(normalize(vN), normalize(vV)))), 3.), soot = smoothstep(.45, 1.05, vE.y + (n.g - .5) * .5) * .5;
        return vec4(uGlow * uFlame * (glow * .42 * (1. - soot) + rime * .22) + vec3(.35, .5, .8) * (fres * .16 + rime * .05), clamp(.10 + soot * .35 + rime * .45 + fres * .2, 0., .85)); }
      void main(){ if (vK > 2.5) { gl_FragColor = pane(); return; } vec2 p = vUv - vec2(.5, 0.);
        if (vK < .5) { float n = texture2D(uNoise, vec2(p.x * .6 + .3, vUv.y * .55 - uTime * 1.35)).g - .5, n2 = texture2D(uNoise, vec2(.7, uTime * .9)).r - .5;
          p.x += (n * .20 + n2 * .16) * vUv.y * vUv.y; float y = vUv.y, w = .30 * pow(clamp(y * 2.9 + .06, 0., 1.), .55) * pow(clamp(1. - y, 0., 1.), .72);
          float d = abs(p.x) / max(w, .001), body = smoothstep(1., .35, d) * smoothstep(0., .07, y) * smoothstep(1., .80, y), core = smoothstep(.72, .05, d) * smoothstep(.10, .30, y) * smoothstep(.86, .40, y);
          vec3 c = uGlow * body * 1.25 + uHot * core * 2.6; c = mix(c, vec3(.10, .22, .9) * body, smoothstep(.20, .02, y) * .85); float a = smoothstep(.02, .12, uFlame);
          gl_FragColor = vec4(c * a * (1. + uFlare * .8), 0.); }
        else if (vK < 1.5) { vec2 q = vUv * 2. - 1.; float r = length(q), g = pow(clamp(1. - r, 0., 1.), 2.6) * .055 + pow(clamp(1. - r, 0., 1.), 8.) * .10; gl_FragColor = vec4(uGlow * g * uFlame * (1. + uFlare * 1.6), 0.); }
        else { float y = vUv.y, n = texture2D(uNoise, vec2(.2, y * .5 - uTime * .22)).r - .5; float x = p.x + n * .55 * y; float w = .05 + y * .20; float s = smoothstep(w, 0., abs(x)) * smoothstep(0., .08, y) * smoothstep(1., .35, y) * uSmoke * (.6 + .8 * texture2D(uNoise, vec2(p.x + .5, y * .8 - uTime * .35)).g);
          gl_FragColor = vec4(vec3(.16, .19, .26) * s * .5, s * .42); } }` });
}

/* ------------------------------------------------ the object ------------------------------------------------ */
const GOLD = new THREE.Color(0xffa94d), EMBER = new THREE.Color(0xe04a14), DREAM = new THREE.Color(0xbfd6ff), HOT = new THREE.Color(0xffd9a0), HOT_LOW = new THREE.Color(0xff8a3a);
/** A lantern on its own (title, death screen tree, cinematics): place .group, call setFlame(0..1), then tick(dt, time, camera) every frame. */
export function createLantern({ light: withLight = true } = {}) {
  const g = geos(), u = makeUniforms(), group = new THREE.Group(); group.name = 'lantern';
  const iron = createSwordMaterial({ engraved: false, shared: { uLampFlame: u.uFlame, uLampGlow: u.uGlow, uFrost: { value: 0 }, uSnowTop: { value: 0.6 } } }).material;
  const body = new THREE.Mesh(g.body, iron); body.castShadow = false; body.receiveShadow = true; body.name = 'lantern_body';
  const flame = new THREE.Mesh(g.flame, flameMaterial(u)); flame.renderOrder = 7; flame.frustumCulled = false; flame.name = 'lantern_flame';
  group.add(body, flame);
  const light = withLight ? new THREE.PointLight(0xffa94d, 0, 7, 2) : null; if (light) { light.position.set(0, FLAME_Y, 0); light.name = 'lantern_light'; group.add(light); }
  const s = { flame: 1, target: 1, flare: 0, smoke: 0, duck: 0, dream: 0, power: 2.0, lean: new THREE.Vector2(), leanTo: new THREE.Vector3(), flick: 1, time: 0 };
  const v = new THREE.Vector3(), c = new THREE.Vector3();
  return {
    group, body, flame, light, uniforms: u, s,
    setFlame(k, now = false) { s.target = clamp01(k); if (now) s.flame = s.target; },
    flare(k = 1) { s.flare = Math.max(s.flare, k); },
    /** leanTo: world vector the flame bends along. */
    tick(dt, time, camera) {
      if (!(dt > 0)) dt = 0; s.time += dt;
      const before = s.flame; s.flame += (s.target - s.flame) * Math.min(1, dt * (s.target > s.flame ? 5 : 3.2)); if (Math.abs(s.target - s.flame) < 0.002) s.flame = s.target;
      if (before > 0.03 && s.flame <= 0.03 && s.target === 0) s.smoke = 1;
      s.smoke = Math.max(0, s.smoke - dt * 0.32); s.flare *= Math.exp(-dt * 3.4); if (s.flare < 0.004) s.flare = 0;
      const t = s.time, low = 1 - clamp01((s.flame - 0.12) / 0.45), n = 0.5 * Math.sin(t * 9.1) + 0.3 * Math.sin(t * 15.7 + 1.3) + 0.2 * Math.sin(t * 27.3 + 4);
      const gutter = low * Math.max(0, Math.sin(t * 5.3) * Math.sin(t * 2.17 + 0.7)) * 0.55;
      s.flick = Math.max(0.12, 1 + n * (0.055 + 0.10 * low) - gutter);
      const f = s.flame * s.flick * (1 - s.duck * 0.5);
      u.uTime.value = t % 1000; u.uFlame.value = f; u.uFlare.value = s.flare; u.uSmoke.value = s.smoke;
      u.uGlow.value.copy(EMBER).lerp(GOLD, clamp01(s.flame * 1.9 - 0.25)); u.uHot.value.copy(HOT_LOW).lerp(HOT, clamp01(s.flame * 2 - 0.3)).lerp(DREAM, s.dream * 0.5);
      group.updateWorldMatrix(true, false); u.uCenter.value.set(0, WICK_Y, 0).applyMatrix4(group.matrixWorld);
      if (camera) { v.copy(s.leanTo).transformDirection(camera.matrixWorldInverse); const l = Math.min(1.1, s.leanTo.length()); s.lean.x += (v.x * l - s.lean.x) * Math.min(1, dt * 9); s.lean.y += (v.y * l * 0.4 - s.lean.y) * Math.min(1, dt * 9); u.uLean.value.copy(s.lean); }
      if (light) { light.color.copy(u.uGlow.value); light.intensity = s.power * (0.10 + 0.90 * f) * (f > 0.01 ? 1 : 0) * (1 + s.flare * 2.4); light.distance = 5 + 2.6 * s.flame + s.flare * 4; }
      void c;
    },
  };
}

/* ------------------------------------------------ in the game ------------------------------------------------ */
const HOOK = new THREE.Vector3(-0.285, 0.012, 0.0);        // from the hips bone: clear of the cape, so you see it from behind
export default function create(G) {
  const L = createLantern({ light: false }), s = L.s, SIZE = 1.14, group = L.group; group.visible = false; group.userData.noCamFade = true; G.scene.add(group);   // it belongs to the knight: the camera fade must not take it for a prop
  const hook = new THREE.Vector3(), bob = new THREE.Vector3(), old = new THREE.Vector3(), v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(), fw = new THREE.Vector3(), rt = new THREE.Vector3(), prevV = new THREE.Vector3(), acc = new THREE.Vector3(), wind = new THREE.Vector3(), toBoss = new THREE.Vector3();
  const m = new THREE.Matrix4(), q = new THREE.Quaternion();
  let hips = null, thigh = null, shin = null, fresh = true, guttered = 0, twist = 0, twistV = 0, lastYaw = 0, heldFlame = -1;
  const bone = (n) => { const p = G.player; if (!p) return null; return G.playerBody?.bones?.[n] || p.rig?.bones?.[n] || p.bones?.[n] || (p.group && p.group.getObjectByName(n)) || null; };

  function unblockable(hits) { if (hits) for (let i = 0; i < hits.length; i++) if (hits[i].parry === false || hits[i].deflectable === false) return true; return false; }
  let owed = 0, was = 1 / 180;   // time is collected: a frame inside a hit freeze is too short for a step, the flame would be blown flat by every hit
  function pendulum(dt) {
    hips.updateWorldMatrix(true, false); hook.copy(HOOK).applyMatrix4(hips.matrixWorld);
    if (fresh || bob.distanceToSquared(hook) > 1.5) { bob.copy(hook); bob.y -= LEN; old.copy(bob); prevV.set(0, 0, 0); fresh = false; }
    owed = Math.min(owed + Math.max(0, dt || 0), 1 / 30); const h = owed; if (!(h > 0.002)) return; owed = 0;
    const n = 3, st = h / n, drag = Math.pow(0.35, st), same = Math.min(2, st / was), wx = wind.x * 0.18, wz = wind.z * 0.18;
    if (thigh && shin) { a.setFromMatrixPosition(thigh.matrixWorld); b.setFromMatrixPosition(shin.matrixWorld); b.sub(a); }
    for (let i = 0; i < n; i++) {
      v.subVectors(bob, old).multiplyScalar(i ? drag : drag * same); old.copy(bob); bob.add(v); bob.y -= 9.81 * st * st; bob.x += wx * st * st; bob.z += wz * st * st;
      if (thigh && shin) { // keep it off the leg
        const l2 = b.lengthSq() || 1, t = clamp01(rt.subVectors(bob, a).dot(b) / l2); rt.copy(a).addScaledVector(b, t); v.subVectors(bob, rt); const d = v.length(), need = 0.155; if (d < need && d > 1e-5) bob.addScaledVector(v, (need - d) / d * 0.6);
      }
      v.subVectors(bob, hook); let d = v.length() || 1e-6;
      if (v.y > -0.4 * d) { v.y = -0.4 * d; d = v.length(); }   // after a hard stop it swings out to about 66 degrees, never over its hook
      bob.copy(hook).addScaledVector(v, LEN / d);
    }
    was = st; v.subVectors(bob, old).multiplyScalar(1 / st); acc.subVectors(v, prevV).multiplyScalar(1 / h); prevV.copy(v);
  }
  function pose(dt) {
    up.subVectors(hook, bob).normalize(); fw.set(0, 0, 1).transformDirection(hips.matrixWorld); const yaw = Math.atan2(fw.x, fw.z); let dy = yaw - lastYaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); lastYaw = yaw;
    twist -= dy; const h = Math.min(dt, 1 / 30); twistV += (-twist * 60 - twistV * 3.2) * h; twist += twistV * h; twist = Math.max(-1.6, Math.min(1.6, twist));
    fw.set(Math.sin(yaw + twist + 0.3), 0, Math.cos(yaw + twist + 0.3)); rt.crossVectors(up, fw).normalize(); fw.crossVectors(rt, up); m.makeBasis(rt, up, fw); q.setFromRotationMatrix(m);
    group.position.copy(hook); group.quaternion.copy(q); group.scale.setScalar(SIZE);
  }
  const on = (n, f) => G.bus.on(n, f);
  on('player:perfect', () => L.flare(1)); on('player:deflect', () => L.flare(0.7)); on('player:heal', () => L.flare(0.9));
  on('player:hurt', () => { s.flame *= 0.55; twistV += 6; }); // the blow almost puts it out, then it steadies at what is left

  const api = {
    ...L,
    /** For the cinematics: 0 = burns as the player's life says, 1 = out. */
    gutter(k) { guttered = clamp01(k); },
    /** Hold the flame at a level (title, intro), null = follow the player's life. */
    hold(k) { heldFlame = k == null ? -1 : clamp01(k); },
    get pos() { return L.uniforms.uCenter.value; },
    reset() { fresh = true; guttered = 0; heldFlame = -1; s.smoke = 0; s.flare = 0; s.duck = 0; s.flame = s.target = 1; twist = twistV = 0; L.flare(0.6); },
    late(dt) {
      if (!hips) { hips = bone('hips'); thigh = bone('thighR'); shin = bone('shinR'); if (!hips) return; group.visible = true; }
      const p = G.player, rdt = Math.min(0.05, G.rdt || 0.016), live = dt > 0 || G.state === 'title';
      group.visible = !p.group || p.group.visible !== false;
      wind.set(0.4, 0, 0.2); G.wind?.at?.(hook.x, hook.y, hook.z, wind); if (!Number.isFinite(wind.x + wind.z)) wind.set(0.4, 0, 0.2); wind.clampLength(0, 14);
      const step = dt > 0 ? dt : (G.state === 'title' ? rdt : 0);
      pendulum(step); pose(step);
      // the flame: life, fear, wind
      const hp = clamp01((p.hp ?? 100) / (p.maxHp || 100)); let want = hp <= 0 ? 0 : 0.16 + 0.84 * Math.pow(hp, 0.8);
      if (G.practice) { want = Math.max(want, 0.3); s.dream += (1 - s.dream) * Math.min(1, rdt * 2); } else s.dream = 0;
      if (heldFlame >= 0) want = heldFlame; if (guttered > 0) want *= 1 - guttered; L.setFlame(want);
      const bs = G.boss, mv = bs?.move; let fear = 0; s.leanTo.set(0, 0, 0);
      if (bs?.pos && p.pos) { toBoss.set(p.pos.x - bs.pos.x, 0, p.pos.z - bs.pos.z); const d = toBoss.length() || 1; const near = clamp01(1 - (d - 2) / 14); toBoss.multiplyScalar(1 / d);
        if (mv && mv.stage === 'windup') { fear = unblockable(mv.hits) ? 1 : 0.35; }
        s.leanTo.addScaledVector(toBoss, near * (0.22 + 0.5 * fear)); }
      s.duck += (fear * 0.55 - s.duck) * Math.min(1, rdt * (fear > s.duck ? 9 : 4));
      s.leanTo.addScaledVector(prevV, -0.16).addScaledVector(wind, 0.022); s.leanTo.y = 0; s.leanTo.clampLength(0, 1.1);
      if (live || G.simulating) L.tick(rdt * Math.max(0.15, G.timeScale ?? 1), G.rtime, G.camera); else L.tick(0, G.rtime, G.camera);
      const lamp = G.lights?.lantern; if (lamp) { // the pooled light: it hangs exactly where the flame is, and is as strong as the flame
        const f = L.uniforms.uFlame.value; v.set(-0.26, -0.10, 0.13).transformDirection(hips.matrixWorld); v.y = 0; if (v.lengthSq() > 1e-4) v.setLength(0.29); lamp.position.copy(L.uniforms.uCenter.value).add(v); lamp.position.y = Math.max(0.45, lamp.position.y); lamp.decay = 1; lamp.color.copy(L.uniforms.uGlow.value);
        lamp.intensity = group.visible ? s.power * (f > 0.01 ? 0.12 + 0.88 * f : 0) * (1 + s.flare * 2.2) * (1 - 0.6 * (G.lights.dawn ?? 0)) : 0; lamp.distance = 5 + 2.5 * s.flame + s.flare * 4;
      }
    },
  };
  return api;
}
