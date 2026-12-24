// The vigil: small hooded elves with lanterns who hide behind the ring kerb. Owner: elves.
// Two draw calls: all bodies (instanced, bent in the vertex shader), all lantern light (instanced glow cards).
import * as THREE from 'three';

/** Surface from a grid of points fn(u 0..1, v 0..1) -> [x,y,z], coloured by col(u,v) -> [r,g,b,emissive]. */
function sheet(out, nu, nv, fn, col, part, tip = () => 0, close = true) {
  const base = out.pos.length / 3; if (close) out.closed.push([base, nu, nv]);
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu, v = j / nv, p = fn(close && i === nu ? 0 : u, v), c = col(u, v, p);
    out.pos.push(p[0], p[1], p[2]); out.col.push(c[0], c[1], c[2]); out.part.push(part, c[3] || 0, tip(v), 0);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    out.idx.push(a, b, c, b, d, c);
  }
}
const TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b, 0]; };

/** One elf, 1.18 m to the bend of the hat, faces +Z. Parts: 0 cloak, 1 head, 2 arms + lantern. */
function buildElf() {
  const o = { pos: [], col: [], part: [], idx: [], closed: [] };
  const wool = lin(0x3a4152), dark = lin(0x1b2030), skin = lin(0xb98068), hood = lin(0x4a2a2c), brass = lin(0x8a6a34), hole = lin(0x0b0c12);
  const tone = (c, k) => [c[0] * k, c[1] * k, c[2] * k, 0];
  // cloak: a bell with deep folds, open a little in front
  const prof = [[0, .37], [.12, .345], [.30, .29], [.48, .235], [.62, .205], [.72, .185], [.80, .13], [.86, .085]];
  const rad = (y) => { for (let i = 1; i < prof.length; i++) if (y <= prof[i][0]) { const a = prof[i - 1], b = prof[i]; return mix(a[1], b[1], smooth(a[0], b[0], y)); } return .085; };
  sheet(o, 18, 6, (u, v) => {
    const a = u * TAU, y = v * .86, low = 1 - smooth(.1, .75, v), f = Math.sin(a * 9 + Math.sin(a * 2) * 1.4) * .055 * low + Math.sin(a * 4 + 1) * .03 * low;
    const front = Math.exp(-Math.pow(Math.atan2(Math.sin(a), Math.cos(a)) / .22, 2)) * .10 * low;
    const r = rad(y) * (1 + f - front) * (1 + .05 * Math.cos(a)), jag = v < .001 ? .02 * Math.sin(a * 13) : 0;
    return [Math.sin(a) * r * 1.06, y + jag, Math.cos(a) * r * .94];
  }, (u, v) => { const a = u * TAU, fold = .72 + .34 * Math.sin(a * 9 + Math.sin(a * 2) * 1.4) * (1 - v); return tone(v > .80 ? hood : wool, fold * mix(.62, 1.05, v)); }, 0);
  // shoulder cape with a zigzag hem
  sheet(o, 18, 3, (u, v) => {
    const a = u * TAU, zig = Math.abs(((u * 9) % 1) - .5) * 2, y = mix(.60 + zig * .085, .845, v), r = mix(.262 - zig * .02, .095, Math.pow(v, 1.5));
    return [Math.sin(a) * r * 1.1, y, Math.cos(a) * r * .95];
  }, (u, v) => tone(hood, .62 + .5 * v), 0);
  // head: egg with a chin, a big nose, cheeks
  const hy = .965;
  sheet(o, 12, 8, (u, v) => {
    const a = u * TAU, b = (v - .5) * Math.PI, y = Math.sin(b), r = Math.cos(b), z = Math.cos(a) * r, x = Math.sin(a) * r;
    const nose = Math.exp(-(x * x * 26 + (y + .06) * (y + .06) * 34)) * (z > 0 ? .20 : 0), brow = Math.exp(-Math.pow((y - .24) / .12, 2)) * (z > .4 ? .06 : 0);
    const socket = Math.exp(-(Math.pow((Math.abs(x) - .40) / .17, 2) + Math.pow((y - .07) / .13, 2))) * (z > 0 ? .11 : 0);
    return [x * .148 * (1 - .20 * smooth(0, -1, y)), hy + y * .152, z * .142 * (1 + nose + brow - socket) + .012];
  }, (u, v, p) => {
    const a = u * TAU, front = Math.max(0, Math.cos(a)), y = (p[1] - hy) / .152, x = p[0] / .148;
    const sock = Math.exp(-(Math.pow((Math.abs(x) - .40) / .2, 2) + Math.pow((y - .07) / .16, 2))) * front;
    const red = Math.exp(-(x * x * 12 + (y + .1) * (y + .1) * 10)) * front;
    return [skin[0] * (1 - .72 * sock) * (1 + .2 * red), skin[1] * (1 - .8 * sock) * (1 - .3 * red), skin[2] * (1 - .75 * sock) * (1 - .3 * red), 0];
  }, 1);
  // eyes: small wet beads, a little light of their own so they never vanish in the dark
  for (const s of [-1, 1]) sheet(o, 5, 3, (u, v) => {
    const a = u * TAU, b = (v - .5) * Math.PI; return [s * .056 + Math.sin(a) * Math.cos(b) * .021, hy + .004 + Math.sin(b) * .024, .143 + Math.cos(a) * Math.cos(b) * .017];
  }, (u, v) => (v > .6 && v < .8 && (u < .1 || u > .9) ? [.95, .86, .66, .9] : [.022, .017, .014, .05]), 1);
  sheet(o, 6, 4, (u, v) => {                                            // a proper round nose, red from the cold
    const a = u * TAU, b = (v - .5) * Math.PI; return [Math.sin(a) * Math.cos(b) * .029, hy - .022 + Math.sin(b) * .027, .158 + Math.cos(a) * Math.cos(b) * .034];
  }, () => [skin[0] * 1.05, skin[1] * .62, skin[2] * .60, 0], 1);
  // long ears out of the hood
  for (const s of [-1, 1]) sheet(o, 5, 3, (u, v) => {
    const a = u * TAU, r = (1 - v) * (.55 + 1.7 * v) * .050 + .002;
    return [s * (.130 + v * .165), hy - .012 + v * .150 - v * v * .015 + Math.sin(a) * r, .004 - v * .085 + Math.cos(a) * r * .32];
  }, (u, v) => tone(skin, mix(.82, 1.12, v)), 1);
  // hood + long pointed hat that hangs over
  const path = (v) => { const over = Math.pow(Math.max(0, v - .55) / .45, 1.6); return [0, mix(1.03, 1.37, smooth(0, .74, v)) - over * .25, -.016 - .12 * v - .03 * over]; };
  sheet(o, 12, 9, (u, v) => {
    const a = u * TAU, c = path(v), r = v < .12 ? mix(.146, .152, v / .12) : mix(.152, .026, Math.pow((v - .12) / .88, .95));
    const wr = 1 + .055 * Math.sin(v * 34 + a) * (v > .2 ? 1 : 0), face = v < .10 && Math.cos(a) > .35 ? .012 : 0;
    return [c[0] + Math.sin(a) * r * wr, c[1] + face + (v < .1 ? -.012 : 0), c[2] + Math.cos(a) * r * wr * .97];
  }, (u, v) => tone(hood, .8 + .5 * v), 1, (v) => smooth(.30, 1, v));
  sheet(o, 14, 4, (u, v) => { const a = u * TAU, b = v * TAU; const n = 1 + .16 * Math.sin(a * 17 + b * 3) * Math.sin(b * 2 + a * 5), q = .031 * n; return [Math.sin(a) * (.141 + Math.cos(b) * q), 1.050 + .010 * Math.cos(a) + Math.sin(b) * q, -.006 + Math.cos(a) * (.139 + Math.cos(b) * q)]; }, () => lin(0xb9b6ac), 1);
  const end = path(1);
  sheet(o, 5, 3, (u, v) => { const a = u * TAU, b = (v - .5) * Math.PI, r = .031; return [end[0] + Math.sin(a) * Math.cos(b) * r, end[1] - .012 + Math.sin(b) * r, end[2] - .01 + Math.cos(a) * Math.cos(b) * r]; }, () => brass, 1, () => 1);
  // sleeves meet in front around the ring of the lantern
  const hands = [0, .60, .285];
  for (const s of [-1, 1]) {
    const A = [s * .165, .715, .02], M = [s * .205, .575, .135], B = [s * .032, hands[1], hands[2]];
    sheet(o, 6, 5, (u, v) => {
      const a = u * TAU, k = 1 - v, x = k * k * A[0] + 2 * k * v * M[0] + v * v * B[0], y = k * k * A[1] + 2 * k * v * M[1] + v * v * B[1], z = k * k * A[2] + 2 * k * v * M[2] + v * v * B[2];
      const r = mix(.066, .058, v) + (v > .8 ? .012 : 0);
      return [x + Math.cos(a) * r * .8, y + Math.sin(a) * r, z + Math.cos(a) * r * -s * .5];
    }, (u, v) => tone(wool, v > .8 ? .55 : .95), 2);
    sheet(o, 5, 3, (u, v) => { const a = u * TAU, b = (v - .5) * Math.PI; return [B[0] - s * .006 + Math.sin(a) * Math.cos(b) * .034, B[1] + Math.sin(b) * .034, B[2] + .030 + Math.cos(a) * Math.cos(b) * .036]; }, () => tone(dark, 1.3), 2);
  }
  // lantern: roof, cage, base; the glass burns
  const L = [0, .43, .315];
  const ring = (r0, y0, r1, y1, c, n = 6) => sheet(o, n, 1, (u, v) => { const a = u * TAU + .52; return [L[0] + Math.sin(a) * mix(r0, r1, v), mix(y0, y1, v), L[2] + Math.cos(a) * mix(r0, r1, v)]; }, () => c, 2);
  ring(.004, L[1] + .135, .068, L[1] + .075, brass); ring(.068, L[1] + .075, .052, L[1] + .068, brass);
  ring(.054, L[1] - .070, .060, L[1] - .086, brass); ring(.060, L[1] - .086, .002, L[1] - .090, brass);
  ring(.046, L[1] + .068, .046, L[1] - .070, [1, .62, .26, 1]);
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + .52, x = L[0] + Math.sin(a) * .053, z = L[2] + Math.cos(a) * .053; sheet(o, 3, 1, (u, v) => [x + Math.sin(u * TAU) * .0055, L[1] + mix(-.072, .072, v), z + Math.cos(u * TAU) * .0055], () => brass, 2); }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(o.pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(o.col, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(o.part, 4));
  g.setIndex(o.idx); g.computeVertexNormals();
  const N = g.attributes.normal, a3 = new THREE.Vector3(), b3 = new THREE.Vector3();
  for (const [b0, nu, nv] of o.closed) for (let j = 0; j <= nv; j++) {
    const i0 = b0 + j * (nu + 1), i1 = i0 + nu; a3.fromBufferAttribute(N, i0).add(b3.fromBufferAttribute(N, i1)).normalize();
    N.setXYZ(i0, a3.x, a3.y, a3.z); N.setXYZ(i1, a3.x, a3.y, a3.z);
  }
  return { geo: g, lantern: L };
}

const BEND = /* glsl */`
vec3 spinX(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(p.x, c * p.y - s * p.z, s * p.y + c * p.z); }
vec3 spinY(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z); }
vec3 spinZ(vec3 p, float a) { float c = cos(a), s = sin(a); return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z); }
// iPose: crouch/jump y, lean to the side, head yaw, head pitch.  iPose2: hat sway, arm lift, lantern light, seed
vec3 bendElf(vec3 p, float part, float tip, bool isDir) {
  vec3 o;
  if (part > .5 && part < 1.5) {
    o = isDir ? vec3(0.) : vec3(0., .84, 0.);
    p -= o; if (!isDir) p.x += iPose2.x * tip * .46;
    p = spinX(p, iPose.w); p = spinY(p, iPose.z); p += o;
  } else if (part > 1.5) {
    o = isDir ? vec3(0.) : vec3(0., .70, .03);
    p -= o; float reach = isDir ? 0. : clamp(p.z * 3.6, 0., 1.); p = spinX(p, -iPose2.y); p.x += max(iPose2.y, 0.) * .20 * reach * (iPose2.w > .5 ? 1. : -1.); p += o;
  }
  float bow = max(iPose.w, 0.) * .35;
  p = spinX(p, bow + iPose2.x * .02); p = spinZ(p, iPose.y);
  if (!isDir) p.y += iPose.x;
  return p;
}`;

// What they stand on to see over the kerb: workshop crates, one for each of them, there from the first night.
// An empty crate is an invitation, a full one is somebody who believes in you. And a crate is a good thing to hide behind.
function createCrates(spots) {
  const P = [], N = [], C = [], I = [], c = new THREE.Color(), wood = [0x4b3322, 0x5a3f2a, 0x432e1e, 0x523824];
  const box = (w, h, d, x, y, z, hex, tilt = 0) => {
    const g = new THREE.BoxGeometry(w, h, d).rotateZ(tilt).translate(x, y, z), p = g.attributes.position, n = g.attributes.normal, b = P.length / 3; c.setHex(hex);
    for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); C.push(c.r, c.g, c.b); }
    for (let i = 0; i < g.index.count; i++) I.push(b + g.index.getX(i));
    g.dispose();
  };
  box(.56, .97, .46, 0, .485, 0, 0x1a110b);                             // the dark between the boards
  for (let i = 0; i < 4; i++) {
    const y = .12 + i * .243;
    for (const k of [1, -1]) { box(.60, .212, .022, 0, y, k * .238, wood[(i + (k > 0 ? 0 : 2)) % 4]); box(.022, .212, .47, k * .29, y, 0, wood[(i + (k > 0 ? 1 : 3)) % 4]); }
  }
  for (const x of [1, -1]) for (const z of [1, -1]) box(.075, .99, .022, x * .266, .495, z * .255, 0x35241a);
  box(.64, .085, .54, 0, 1.0, 0, 0xb9c7dc);                              // snow on the lid
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, metalness: 0 }); mat.name = 'elf crates';
  const mesh = new THREE.InstancedMesh(g, mat, spots.length), o = new THREE.Object3D(), paint = [[1, 1, 1], [.80, .81, .84], [1.12, 1.08, 1.02]];
  spots.forEach((s, i) => {
    const foot = s.ground - .14; o.position.set(s.x, foot, s.z); o.rotation.set(0, s.yaw + (s.seed - .5) * .5, 0); o.scale.set(1 + s.seed * .16, s.y + .015 - foot, 1); o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, c.setRGB(...paint[Math.floor(s.seed * 97) % 3]));
  });
  mesh.name = 'elf crates'; mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.computeBoundingSphere();
  return mesh;
}

export function createVigil(spots) {
  const n = spots.length, { geo: base, lantern } = buildElf();
  const geo = new THREE.InstancedBufferGeometry(); geo.index = base.index;
  for (const k of ['position', 'normal', 'color', 'aPart']) geo.setAttribute(k, base.attributes[k]);
  const pose = new Float32Array(n * 4), pose2 = new Float32Array(n * 4);
  const aPose = new THREE.InstancedBufferAttribute(pose, 4).setUsage(THREE.DynamicDrawUsage), aPose2 = new THREE.InstancedBufferAttribute(pose2, 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iPose', aPose); geo.setAttribute('iPose2', aPose2);
  const uniforms = { uWarm: { value: new THREE.Color(0xffb45a) }, uFlare: { value: 1 } };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, metalness: 0, side: THREE.DoubleSide });
  mat.name = 'elf vigil';
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\nattribute vec4 aPart; attribute vec4 iPose; attribute vec4 iPose2;\nvarying float vEm; varying float vLamp; varying vec3 vObj; varying vec3 vUp;\n${BEND}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\nobjectNormal = bendElf(objectNormal, aPart.x, 0., true);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvec3 lampRest = bendElf(vec3(0., .43, .315), 2., 0., false);\ntransformed = bendElf(transformed, aPart.x, aPart.z, false);\nvEm = aPart.y; vLamp = min(iPose2.z / (1.1 + dot(transformed - lampRest, transformed - lampRest) * 8.), .62);\nvObj = transformed; vUp = objectNormal; vec3 toLamp = normalize(lampRest - transformed + 1e-4); vLamp *= .35 + .65 * max(dot(objectNormal, toLamp), 0.);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vEm; varying float vLamp; varying vec3 vObj; varying vec3 vUp;\nuniform vec3 uWarm; uniform float uFlare;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        float snowUp = smoothstep(.62, .98, normalize(vUp).y + .16 * sin(vObj.x * 41.) * sin(vObj.z * 37.)) * step(vEm, .2);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .50, .66), snowUp * .6);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * uWarm * vLamp * 2.9 * uFlare * (1. - step(.9, vEm));
        totalEmissiveRadiance += vColor.rgb * (vEm > .9 ? 7.5 * min(vLamp * 1.8, 1.2) * uFlare : vEm * (.10 + vLamp * 1.6));`);
  };
  const mesh = new THREE.InstancedMesh(geo, mat, n);
  mesh.name = 'elf vigil'; mesh.castShadow = false; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;

  // light cards: even = halo that faces the camera, odd = warm pool on the snow in front of him
  const quad = new THREE.PlaneGeometry(1, 1), glow = new THREE.InstancedBufferGeometry();
  glow.index = quad.index; glow.setAttribute('position', quad.attributes.position);
  const gp = new Float32Array((n + 1) * 2 * 4), gs = new Float32Array((n + 1) * 2 * 2);   // the first pair belongs to the thrown flask
  gs.set([0, .37, 1, .37], 0);
  const aG = new THREE.InstancedBufferAttribute(gp, 4).setUsage(THREE.DynamicDrawUsage);
  glow.setAttribute('iGlow', aG); glow.setAttribute('iKind', new THREE.InstancedBufferAttribute(gs, 2)); glow.instanceCount = (n + 1) * 2;
  const gmat = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uTime: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`attribute vec4 iGlow; attribute vec2 iKind; varying vec2 vQ; varying float vI; uniform float uTime;
      void main() { vQ = position.xy * 2.; float f = .92 + .08 * sin(uTime * 8.3 + iKind.y * 50.) * sin(uTime * 3.7 + iKind.y * 21.); vI = iGlow.w * f; vec4 p;
        if (iKind.x < .5) { p = viewMatrix * vec4(iGlow.xyz, 1.); float far = smoothstep(7., 32., -p.z); p.xyz += normalize(-p.xyz) * .28; p.xy += position.xy * (1.35 + .25 * iGlow.w) * (1. + .55 * far); p = projectionMatrix * p; vI *= .34 + .30 * far; }
        else { vec3 w = iGlow.xyz + vec3(position.x, 0., position.y) * 5.6; p = projectionMatrix * viewMatrix * vec4(w, 1.); p.z -= .0006 * p.w; vI *= .20; }
        gl_Position = vI < .004 ? vec4(2., 2., 2., 1.) : p; }`,
    fragmentShader: /* glsl */`uniform vec3 uWarm; uniform float uFlare; varying vec2 vQ; varying float vI;
      void main() { float r = dot(vQ, vQ); if (r > 1.) discard; float a = exp(-r * 5.5) - .0041 + .55 * exp(-r * 60.); gl_FragColor = vec4(uWarm * a * vI * uFlare, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  gmat.name = 'elf lantern glow';
  const cards = new THREE.Mesh(glow, gmat); cards.name = 'elf lantern glow'; cards.matrixAutoUpdate = false; cards.renderOrder = 5;

  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), sc = new THREE.Vector3(), l = new THREE.Vector3();
  const box = new THREE.Box3();
  spots.forEach((s, i) => { pose2[i * 4 + 3] = s.seed; gs.set([0, s.seed, 1, s.seed], (i + 1) * 4); box.expandByPoint(p.set(s.x, s.y, s.z)); });
  box.expandByScalar(3); mesh.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); mesh.boundingBox = box; glow.boundingSphere = mesh.boundingSphere.clone();
  const lamps = new Float32Array(n * 3);
  return {
    mesh, cards, crates: createCrates(spots), uniforms, glowUniforms: gmat.uniforms,
    /** draw elf i as number `slot`: body yaw + pose from the crowd's springs */
    set(slot, i, yaw, y, lean, headYaw, pitch, sway, lift, light) {
      const s = spots[i], a = slot * 4;
      const back = 1 + Math.min(1, Math.max(0, -y - .14) * 1.6) * .56 / (Math.hypot(s.x, s.z) || 1);   // to hide he hops down behind his crate
      q.setFromAxisAngle(up, yaw); m.compose(p.set(s.x * back, s.y, s.z * back), q, sc.setScalar(s.scale)); m.toArray(mesh.instanceMatrix.array, slot * 16);
      pose[a] = y; pose[a + 1] = lean; pose[a + 2] = headYaw; pose[a + 3] = pitch; pose2[a] = sway; pose2[a + 1] = lift; pose2[a + 2] = light; pose2[a + 3] = s.seed;
      // where his lantern is now (same bend as the shader, arms only)
      const c = Math.cos(-lift), sn = Math.sin(-lift), ly = lantern[1] - .70, lz = lantern[2] - .03;
      l.set(-Math.sin(lean) * .5 + Math.max(0, lift) * .20 * (s.seed > .5 ? 1 : -1), (c * ly - sn * lz) + .70 + y, (sn * ly + c * lz) + .03).multiplyScalar(s.scale).applyQuaternion(q).add(p);
      lamps[i * 3] = l.x; lamps[i * 3 + 1] = l.y; lamps[i * 3 + 2] = l.z;
      const b = (slot + 1) * 8, hid = y < -.4 ? Math.max(0, 1 + (y + .4) * 1.9) : 1;
      gp[b] = l.x; gp[b + 1] = l.y; gp[b + 2] = l.z; gp[b + 3] = light * hid;
      gp[b + 4] = l.x + Math.sin(yaw) * .35; gp[b + 5] = s.ground + .05; gp[b + 6] = l.z + Math.cos(yaw) * .35; gp[b + 7] = light * hid;
    },
    /** the extra lamp: halo at x,y,z and a pool on the snow */
    lamp(x, y, z, ground, i, halo = i * .8) { const b = 0; gp[b] = x; gp[b + 1] = y; gp[b + 2] = z; gp[b + 3] = halo; gp[b + 4] = x; gp[b + 5] = ground + .05; gp[b + 6] = z; gp[b + 7] = i; },
    lantern(i, out) { return out.fromArray(lamps, i * 3); },
    flush(count) { mesh.count = count; glow.instanceCount = (count + 1) * 2; mesh.instanceMatrix.needsUpdate = true; aPose.needsUpdate = true; aPose2.needsUpdate = true; aG.needsUpdate = true; },
  };
}
