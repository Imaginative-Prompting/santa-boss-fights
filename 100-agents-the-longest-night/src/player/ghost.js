// @module key=ghost order=66
// The blow lands on where you WERE. A perfect dodge leaves a moonlit shape of the knight standing exactly where the roll began,
// cape and all; his weapon goes through it and it bursts into snow. The lunge that a perfect dodge earns leaves short echoes behind.
// Three shapes that take turns, two draw calls each and only while they are seen; the coarse shadow mesh is all they need.
//   G.ghost.capture()   remember this pose      G.ghost.show({dir, power, life, drift})   let the remembered pose stand there
import * as THREE from 'three';

const POOL = 3;

const NOISE = /* glsl */`
float gh(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float gn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(gh(i), gh(i + vec3(1, 0, 0)), f.x), mix(gh(i + vec3(0, 1, 0)), gh(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(gh(i + vec3(0, 0, 1)), gh(i + vec3(1, 0, 1)), f.x), mix(gh(i + vec3(0, 1, 1)), gh(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
`;
const VERT = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
uniform float uT, uDrift; uniform vec3 uBlow, uAt;
varying vec3 vN, vV; varying float vGone;
${NOISE}
void main() {
  #include <skinbase_vertex>
  #include <beginnormal_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec3 q = transformed - uAt;
  // it goes from the side the blow comes from, in scraps
  float when = 0.16 + 0.34 * gn(transformed * 5.0) + 0.24 * clamp(dot(q, uBlow) * 0.7 + 0.5, 0.0, 1.0);
  vGone = clamp((uT - when) / 0.42, -1.0, 1.0);
  float g = max(vGone, 0.0);
  vec3 swirl = vec3(gn(transformed * 3.0 + 7.0), gn(transformed * 3.0 + 19.0), gn(transformed * 3.0 + 31.0)) - 0.5;
  transformed += (uBlow * (0.5 + gn(transformed * 9.0)) * 1.6 + vec3(0.0, 0.35, 0.0) + swirl * 1.3) * g * g * uDrift + objectNormal * 0.012;
  vec4 mv = viewMatrix * vec4(transformed, 1.0);
  vN = normalize((viewMatrix * vec4(objectNormal, 0.0)).xyz); vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */`
uniform float uT, uPower; uniform vec3 uCool, uWarm;
varying vec3 vN, vV; varying float vGone;
void main() {
  if (vGone > 0.96) discard;
  float rim = pow(abs(1.0 - abs(dot(normalize(vN), normalize(vV)))), 2.0);
  float born = smoothstep(0.0, 0.05, uT), g = max(vGone, 0.0);
  float edge = smoothstep(-0.05, 0.0, vGone) * (1.0 - smoothstep(0.0, 0.15, vGone));    // the seam where it comes apart glows
  float flash = exp(-uT * 16.0);
  vec3 c = uCool * (0.05 + rim * 0.95) * (1.0 + flash * 2.2) + uWarm * edge * 0.45 * uPower;
  float a = born * (1.0 - g) * (1.0 - smoothstep(0.75, 1.0, uT)) * uPower;
  a *= smoothstep(0.8, 2.2, length(vV));
  gl_FragColor = vec4(c * a, a * (0.10 + 0.20 * rim));
}`;

export default function create(G) {
  const slots = [], bag = { n: 0, bones: null, cape: null, normal: null, x: 0, y: 0, z: 0 };
  let ready = false, turn = 0, echo = 0, echoT = 0, echoFor = 0, lastX = 0, lastZ = 0;
  const opt = { dir: null, power: 1, life: 0.9, drift: 1 };

  function build() {
    const body = G.playerBody?.mesh, list = G.playerBody?.list;
    if (!body?.isSkinnedMesh || !list?.length) return;
    const src = body.geometry, coarse = src.userData.shadowIndex || src.index, cape = G.scene.getObjectByName('knight cape');
    const geo = new THREE.BufferGeometry();
    for (const n of ['position', 'normal', 'skinIndex', 'skinWeight']) geo.setAttribute(n, src.attributes[n]);
    geo.setIndex(coarse); geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    bag.bones = new Float32Array(list.length * 16);
    const cg = cape?.geometry, cp = cg?.attributes?.position, cn = cg?.attributes?.normal;
    if (cp && cn && cg.index && cp.array.length === cn.array.length) { bag.cape = new Float32Array(cp.array.length); bag.normal = new Float32Array(cn.array.length); bag.src = cg; }
    for (let i = 0; i < POOL; i++) {
      const uniforms = { uT: { value: 1 }, uPower: { value: 0 }, uDrift: { value: 1 }, uBlow: { value: new THREE.Vector3(0, 0, 1) }, uAt: { value: new THREE.Vector3() }, uCool: { value: new THREE.Color('#9fbcff') }, uWarm: { value: new THREE.Color('#e8f0ff').multiplyScalar(1.9) } };
      const mat = () => new THREE.ShaderMaterial({ name: 'dodge ghost', vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide,
        blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor });
      const bones = list.map(() => new THREE.Bone());                        // loose bones: their world matrices are written straight from the memory
      const m = new THREE.SkinnedMesh(geo, mat());
      m.bind(new THREE.Skeleton(bones, body.skeleton.boneInverses.map((x) => x.clone())), new THREE.Matrix4());
      m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);         // given, so that nobody skins 25,000 points for it at the first perfect dodge
      const s = { m, c: null, bones, u: uniforms, t: 1, life: 1 };
      if (bag.cape) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bag.cape.length), 3).setUsage(THREE.DynamicDrawUsage));
        g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(bag.normal.length), 3).setUsage(THREE.DynamicDrawUsage));
        g.setIndex(cg.index); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
        s.c = new THREE.Mesh(g, mat());
      }
      for (const o of [m, s.c]) if (o) { o.name = 'dodge ghost'; o.frustumCulled = false; o.visible = false; o.castShadow = o.receiveShadow = false; o.renderOrder = 28; o.userData.noCamFade = true; G.scene.add(o); }
      slots.push(s);
    }
    ready = true;
  }

  function capture() {
    if (!ready) return;
    const list = G.playerBody.list, p = G.player.pos;
    for (let i = 0; i < list.length; i++) bag.bones.set(list[i].matrixWorld.elements, i * 16);
    if (bag.cape) { bag.cape.set(bag.src.attributes.position.array); bag.normal.set(bag.src.attributes.normal.array); }
    bag.x = p.x; bag.y = p.y + 1; bag.z = p.z; bag.n = 1;
  }

  function show(o) {
    if (!ready || !bag.n) return;
    const s = slots[turn = (turn + 1) % POOL];
    for (let i = 0; i < s.bones.length; i++) s.bones[i].matrixWorld.fromArray(bag.bones, i * 16);
    if (s.c) { const a = s.c.geometry.attributes; a.position.array.set(bag.cape); a.normal.array.set(bag.normal); a.position.needsUpdate = a.normal.needsUpdate = true; }
    s.u.uAt.value.set(bag.x, bag.y, bag.z); s.u.uPower.value = o?.power ?? 1; s.u.uDrift.value = o?.drift ?? 1;
    if (o?.dir) s.u.uBlow.value.set(o.dir.x, 0, o.dir.z).normalize(); else s.u.uBlow.value.set(0, 0, 0);
    s.t = 0; s.life = o?.life ?? 0.9; s.u.uT.value = 0; s.m.visible = true; if (s.c) s.c.visible = true;
  }

  G.bus.on('player:roll', capture);
  G.bus.on('player:perfect', (e) => {
    opt.dir = e?.dir ?? null; opt.power = 1; opt.life = 0.95; opt.drift = 1; show(opt);
    if (bag.n) { at.set(bag.x, bag.y, bag.z); puff.dir = opt.dir || up; G.fx?.burst?.('snow', at, puff); }
  });
  G.bus.on('player:swing', (e) => { if (e?.id === 'lunge') { echo = 3; echoT = 0; echoFor = 0.25; } });
  const at = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), puff = { dir: up, n: 16, speed: 3.2, size: 0.4, life: 0.8 };

  return {
    capture, show,
    init() { try { build(); } catch (e) { ready = false; G.report?.('ghost', e); } },
    late(dt) {
      if (!ready || G.paused) return;
      if (echo > 0 && dt > 0 && (echoT -= dt) <= 0) {
        const p = G.player.pos, far = Math.hypot(p.x - lastX, p.z - lastZ);
        if (echo === 3 || far > 0.6) { echo--; echoT = 0.05; lastX = p.x; lastZ = p.z; capture(); opt.dir = null; opt.power = 0.34; opt.life = 0.30; opt.drift = 0.25; show(opt); }     // only where he really flew
        else if ((echoFor -= dt) <= 0) echo = 0;
      }
      const step = Math.max(dt, G.rdt * 0.5);
      for (let i = 0; i < POOL; i++) {
        const s = slots[i]; if (!s.m.visible) continue;
        s.t += step / s.life; s.u.uT.value = s.t;
        if (s.t >= 1) { s.m.visible = false; if (s.c) s.c.visible = false; }
      }
    },
    reset() { bag.n = 0; echo = 0; for (const s of slots) { s.t = 1; s.m.visible = false; if (s.c) s.c.visible = false; } },
  };
}
