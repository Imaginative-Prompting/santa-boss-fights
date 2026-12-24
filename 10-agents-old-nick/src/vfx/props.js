// Things that fly and charge: presents with a lit fuse, burning coal, iron
// ornaments, and the eight. Built from lofted tubes and boxes, one draw call each.
import * as THREE from 'three';

class Build {
  constructor() { this.p = []; this.n = []; this.c = []; this.a = []; this.i = []; }
  vert(p, n, c, a) { this.p.push(p.x, p.y, p.z); this.n.push(n.x, n.y, n.z); this.c.push(c[0], c[1], c[2]); this.a.push(a[0], a[1], a[2], a[3]); return this.p.length / 3 - 1; }
  add(geo, col, m = null, a = [0, 0, 0, 0]) {
    if (m) geo.applyMatrix4(m); const P = geo.attributes.position, N = geo.attributes.normal, o = this.p.length / 3;
    for (let i = 0; i < P.count; i++) this.vert({ x: P.getX(i), y: P.getY(i), z: P.getZ(i) }, { x: N.getX(i), y: N.getY(i), z: N.getZ(i) }, col, a);
    if (geo.index) for (const k of geo.index.array) this.i.push(k + o); else for (let i = 0; i < P.count; i++) this.i.push(i + o);
    geo.dispose(); return this;
  }
  // pts: [x, y, z, r]; smooth tube with round caps
  tube(pts, col, a = [0, 0, 0, 0], seg = 9, sub = 3, flat = 1) {
    const cv = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(q[0], q[1], q[2])), false, 'centripetal');
    const M = (pts.length - 1) * sub, o = this.p.length / 3, T = new THREE.Vector3(), U = new THREE.Vector3(), W = new THREE.Vector3(), up = new THREE.Vector3(1, 0, 0);
    for (let i = 0; i <= M; i++) {
      const t = i / M, q = t * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(q)), f = q - k, r = pts[k][3] + (pts[k + 1][3] - pts[k][3]) * (f * f * (3 - 2 * f));
      const c = cv.getPoint(t); cv.getTangent(t, T); U.copy(up).addScaledVector(T, -up.dot(T)).normalize(); W.crossVectors(T, U);
      for (let j = 0; j <= seg; j++) { const an = j / seg * Math.PI * 2, cs = Math.cos(an) * flat, sn = Math.sin(an); const nn = new THREE.Vector3().addScaledVector(U, cs).addScaledVector(W, sn);
        this.vert({ x: c.x + nn.x * r, y: c.y + nn.y * r, z: c.z + nn.z * r }, nn.normalize(), col, a); }
    }
    for (let i = 0; i < M; i++) for (let j = 0; j < seg; j++) { const q = o + i * (seg + 1) + j, w = q + seg + 1; this.i.push(q, q + 1, w, q + 1, w + 1, w); }
    return this;
  }
  done() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aAnim', new THREE.Float32BufferAttribute(this.a, 4)); g.setIndex(this.i); return g; }
}

function giftGeo(kind) {
  const b = new Build(), red = kind ? [0.02, 0.10, 0.045] : [0.34, 0.012, 0.016], gold = [0.75, 0.47, 0.12], M = new THREE.Matrix4();
  const s = 0.62; b.add(new THREE.BoxGeometry(s, s * 0.86, s), red); b.add(new THREE.BoxGeometry(s * 1.08, s * 0.2, s * 1.08), [red[0] * 1.25, red[1] * 1.25, red[2] * 1.25], M.makeTranslation(0, s * 0.42, 0));
  b.add(new THREE.BoxGeometry(s * 1.1, s * 1.08, s * 0.17), gold, M.makeTranslation(0, s * 0.045, 0)); b.add(new THREE.BoxGeometry(s * 0.17, s * 1.08, s * 1.1), gold, M.makeTranslation(0, s * 0.045, 0));
  for (const sx of [-1, 1]) { b.tube([[0, s * 0.56, 0, 0.03], [sx * 0.12, s * 0.78, 0.02, 0.05], [sx * 0.27, s * 0.80, 0, 0.055], [sx * 0.22, s * 0.62, -0.02, 0.045], [0, s * 0.56, 0, 0.03]], gold, undefined, 7, 3); b.tube([[0, s * 0.56, 0, 0.03], [sx * 0.10, s * 0.60, 0.16, 0.035], [sx * 0.2, s * 0.50, 0.30, 0.02]], gold, undefined, 6, 3); }
  b.add(new THREE.IcosahedronGeometry(0.07, 1), gold, M.makeTranslation(0, s * 0.6, 0));
  b.tube([[0.05, s * 0.6, 0, 0.014], [0.09, s * 0.85, 0.05, 0.013], [0.04, s * 1.02, 0.1, 0.011]], [0.03, 0.025, 0.02], [1, 0, 0, 0], 6, 3);
  return b.done();
}
function ornamentGeo() {
  const b = new Build(), M = new THREE.Matrix4(); b.add(new THREE.SphereGeometry(0.36, 24, 16), [0.3, 0.012, 0.014]);
  b.add(new THREE.TorusGeometry(0.362, 0.018, 6, 28), [0.7, 0.45, 0.12], M.makeRotationX(Math.PI / 2)); b.add(new THREE.CylinderGeometry(0.09, 0.1, 0.1, 14), [0.7, 0.45, 0.12], M.makeTranslation(0, 0.38, 0)); b.add(new THREE.TorusGeometry(0.06, 0.014, 6, 14), [0.7, 0.45, 0.12], M.makeTranslation(0, 0.47, 0)); return b.done();
}
function deerGeo() {
  const b = new Build(), H = [1, 1, 1], no = [0, 0, 0, 0], nk = [9, 0, 0, 0], hd = [10, 0, 0, 0];
  b.tube([[0, 1.20, -0.82, 0.03], [0, 1.22, -0.70, 0.20], [0, 1.20, -0.45, 0.265], [0, 1.15, -0.1, 0.255], [0, 1.13, 0.22, 0.285], [0, 1.17, 0.5, 0.30], [0, 1.28, 0.72, 0.2], [0, 1.34, 0.84, 0.05]], H, no, 14, 3, 0.8);
  b.tube([[0, 1.22, 0.52, 0.24], [0, 1.42, 0.76, 0.175], [0, 1.66, 0.92, 0.13], [0, 1.84, 1.02, 0.115], [0, 1.88, 1.08, 0.09]], H, nk, 12, 4, 0.82);
  for (const z of [0.70, 0.80, 0.88]) b.tube([[0, 1.36 + (z - 0.7) * 1.3, z, 0.09], [0, 1.14 + (z - 0.7) * 1.4, z + 0.05, 0.06], [0, 0.98 + (z - 0.7) * 1.7, z - 0.03, 0.008]], H, nk, 7, 3, 0.7);
  b.tube([[0, 1.80, 0.86, 0.02], [0, 1.85, 0.93, 0.10], [0, 1.88, 1.03, 0.122], [0, 1.83, 1.16, 0.105], [0, 1.74, 1.32, 0.072], [0, 1.68, 1.46, 0.06], [0, 1.65, 1.53, 0.022]], H, hd, 11, 3, 0.82);
  b.tube([[0, 1.24, -0.76, 0.07], [0, 1.30, -0.92, 0.06], [0, 1.20, -1.0, 0.01]], H, no, 7, 3);
  for (const s of [-1, 1]) {
    b.tube([[s * 0.07, 1.94, 0.96, 0.03], [s * 0.18, 2.0, 0.90, 0.045], [s * 0.28, 2.0, 0.84, 0.006]], H, hd, 6, 3, 0.6);
    b.tube([[s * 0.05, 1.95, 1.0, 0.034], [s * 0.18, 2.16, 0.82, 0.032], [s * 0.42, 2.46, 0.66, 0.029], [s * 0.60, 2.80, 0.72, 0.026], [s * 0.58, 3.10, 0.98, 0.021], [s * 0.42, 3.30, 1.26, 0.008]], H, hd, 8, 5);
    b.tube([[s * 0.06, 1.98, 1.0, 0.028], [s * 0.10, 2.08, 1.26, 0.026], [s * 0.05, 2.26, 1.44, 0.02], [s * 0.02, 2.38, 1.44, 0.006]], H, hd, 7, 5);
    b.tube([[s * 0.24, 2.23, 0.78, 0.026], [s * 0.34, 2.38, 1.05, 0.022], [s * 0.30, 2.60, 1.22, 0.007]], H, hd, 6, 3);
    b.tube([[s * 0.52, 2.62, 0.67, 0.024], [s * 0.72, 2.72, 0.50, 0.018], [s * 0.82, 2.90, 0.42, 0.006]], H, hd, 6, 3);
    b.tube([[s * 0.60, 2.86, 0.76, 0.022], [s * 0.78, 3.06, 0.72, 0.016], [s * 0.84, 3.24, 0.80, 0.006]], H, hd, 6, 3);
    b.tube([[s * 0.58, 3.08, 0.96, 0.019], [s * 0.66, 3.30, 0.96, 0.013], [s * 0.64, 3.46, 1.06, 0.005]], H, hd, 6, 3);
    b.add(new THREE.SphereGeometry(0.022, 8, 6), H, new THREE.Matrix4().makeTranslation(s * 0.088, 1.875, 1.12), [11, 0, 0, 0]);
    const fl = s > 0 ? 1 : 2, hl = s > 0 ? 3 : 4;
    b.tube([[s * 0.15, 1.22, 0.50, 0.13], [s * 0.16, 0.95, 0.52, 0.085], [s * 0.16, 0.66, 0.50, 0.052]], H, [fl, 1.12, 0.5, 0.64], 8, 3);
    b.tube([[s * 0.16, 0.68, 0.50, 0.052], [s * 0.16, 0.40, 0.49, 0.036], [s * 0.16, 0.14, 0.48, 0.034], [s * 0.16, 0.10, 0.50, 0.046], [s * 0.16, 0.0, 0.54, 0.055]], H, [fl, 1.12, 0.5, 0.64], 8, 3);
    b.tube([[s * 0.13, 1.24, -0.52, 0.18], [s * 0.17, 0.98, -0.50, 0.14], [s * 0.16, 0.68, -0.68, 0.058]], H, [hl, 1.14, -0.52, 0.66], 8, 3);
    b.tube([[s * 0.16, 0.70, -0.68, 0.056], [s * 0.16, 0.42, -0.62, 0.036], [s * 0.16, 0.14, -0.58, 0.034], [s * 0.16, 0.10, -0.56, 0.046], [s * 0.16, 0.0, -0.52, 0.055]], H, [hl, 1.14, -0.52, 0.66], 8, 3);
  }
  return b.done();
}

const NOISE = 'float h31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); } float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }\n';

const DEER_V = `precision highp float; ${NOISE}
uniform mat4 modelMatrix, viewMatrix, projectionMatrix; uniform float uPh, uSeed, uTime;
in vec3 position, normal; in vec4 aAnim; out vec3 vN; out vec3 vW; out vec3 vL; flat out float vHot;
void rx(inout vec3 p, inout vec3 n, vec2 c, float a){ float s = sin(a), k = cos(a); p.yz -= c; p.yz = vec2(k * p.y - s * p.z, s * p.y + k * p.z) + c; n.yz = vec2(k * n.y - s * n.z, s * n.y + k * n.z); }
void main(){
  vec3 p = position, n = normal; float ph = uPh * 6.2831853, id = aAnim.x; vHot = step(10.5, id);
  if (id > .5 && id < 4.5) { float off = id < 1.5 ? 3.1 : (id < 2.5 ? 3.75 : (id < 3.5 ? 0. : .7)); float front = step(id, 2.5);
    float sw = sin(ph + off); float kn = pow(max(0., sin(ph + off + 1.25)), 1.4) * mix(1.15, 1.45, front);
    if (p.y < aAnim.w) rx(p, n, vec2(aAnim.w, aAnim.z + mix(-.16, 0., front)), kn);
    rx(p, n, vec2(aAnim.y, aAnim.z), -sw * mix(.95, .85, front) + mix(.12, -.1, front)); }
  if (id > 8.5) { rx(p, n, vec2(1.25, .6), .20 + .16 * sin(ph + 1.9)); if (id > 9.5) rx(p, n, vec2(1.85, .95), -.10 - .15 * sin(ph + 1.5)); }
  rx(p, n, vec2(1.15, 0.), .10 * sin(ph + .4)); p.y += .14 * sin(ph + 2.2) + .10;
  float trail = smoothstep(.3, -1.1, position.z) * .10; p += (vec3(n3(position * 5. + uTime * 3.), n3(position * 5. + 9. + uTime * 3.), 0.) - vec3(.5, .5, 0.)) * trail; vL = p;
  vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; vN = mat3(modelMatrix) * n; gl_Position = projectionMatrix * viewMatrix * w; }`;
const DEER_F = `precision highp float; ${NOISE}
uniform vec3 uEye, uCol; uniform float uA, uTime, uSeed; in vec3 vN; in vec3 vW; in vec3 vL; flat in float vHot; out vec4 o;
void main(){ vec3 n = normalize(vN), v = normalize(uEye - vW); float f = pow(max(1. - abs(dot(n, v)), 0.), 1.8);
  float s = n3(vec3(vL.x * 6., vL.y * 6., vL.z * 1.6 + uTime * 9.) + uSeed), s2 = n3(vL * 11. + vec3(0., 0., uTime * 14.));
  float low = smoothstep(-.1, .9, vL.y); float ero = smoothstep(uA * 1.3 - 1.3, uA * 1.3 - .0, uA * 1.3 - s * .9);
  float dis = smoothstep(1. - uA, 1. - uA + .25, s * .6 + .4 * s2 + .12);
  vec3 c = uCol * (f * 2.6 + .16 + .55 * s * s) + vec3(.8, 1., 1.1) * pow(max(f, 0.), 5.) * 2.2; c = mix(c, vec3(9., 2.2, .5), vHot);
  float a = clamp(.42 + f * .6 + s * .2, 0., 1.) * mix(.55, 1., low) * dis * smoothstep(1.4, 4.6, length(uEye - vW)); if (a < .01) discard; o = vec4(c * a, a * .72); if (!(o.r + o.g + o.b + o.a < 1e4)) discard; }`;

const COAL_V = `precision highp float; ${NOISE}
uniform mat4 modelMatrix, viewMatrix, projectionMatrix; in vec3 position, normal; out vec3 vN; out vec3 vP; out vec3 vW;
void main(){ vec3 d = normalize(position); float r = .72 + .5 * n3(d * 2.6 + 3.) + .16 * n3(d * 7.); vec3 p = d * r * .36; vP = d; vec4 w = modelMatrix * vec4(p, 1.); vW = w.xyz; vN = mat3(modelMatrix) * d; gl_Position = projectionMatrix * viewMatrix * w; }`;
const COAL_F = `precision highp float; ${NOISE}
uniform vec3 uMoon, uMoonC, uAmbT; uniform float uTime; in vec3 vN; in vec3 vP; in vec3 vW; out vec4 o;
void main(){ vec3 cn = cross(dFdx(vW), dFdy(vW)); vec3 n = dot(cn, cn) > 1e-20 ? normalize(cn) : normalize(vN); float c = abs(n3(vP * 3.4 + 1.) - .5) + .5 * abs(n3(vP * 8.) - .5); float crack = 1. - smoothstep(.02, .16, c); float pul = .75 + .35 * sin(uTime * 13. + vP.x * 4.);
  vec3 k = vec3(.02, .017, .017) * (uMoonC * max(dot(n, uMoon), 0.) + uAmbT) + vec3(8., 2.0, .3) * crack * pul + vec3(1.2, .2, .03) * .35; if (!(k.r + k.g + k.b < 1e4)) k = vec3(0.); o = vec4(k, 1.); }`;

export function createProps({ root, shared, vfx, P, K, rr }) {
  const G = {}, pool = [], deer = []; let time = 0; const R = Math.random;
  const geo = (k) => G[k] || (G[k] = k === 'gift' ? giftGeo(0) : k === 'gift2' ? giftGeo(1) : k === 'ornament' ? ornamentGeo() : k === 'coal' ? new THREE.IcosahedronGeometry(1, 3) : deerGeo());
  const uT = { value: 0 }, uEye = { value: new THREE.Vector3() };
  const coalMat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: COAL_V, fragmentShader: COAL_F, uniforms: { ...shared, uTime: uT } });

  function projectile(kind = 'gift') {
    const g = kind === 'gift' ? (R() < 0.5 ? 'gift' : 'gift2') : kind === 'icicle' ? 'ornament' : kind;
    let it = pool.find((q) => !q.live && q.g === g);
    if (!it) {
      const mat = g === 'coal' ? coalMat : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: g === 'ornament' ? 0.16 : 0.5, metalness: g === 'ornament' ? 0.75 : 0.12, emissive: 0xff2a06, emissiveIntensity: 0, side: THREE.DoubleSide });
      it = { g, mesh: new THREE.Mesh(geo(g), mat), pos: new THREE.Vector3(), prev: new THREE.Vector3() }; it.mesh.castShadow = g !== 'coal'; it.mesh.frustumCulled = false; root.add(it.mesh); pool.push(it);
      it.h = {
        mesh: it.mesh, kind,
        set(x, y, z) { if (x && x.x !== undefined) { z = x.z; y = x.y; x = x.x; } if (!it.live) return; if (it.fresh) { it.prev.set(x, y, z); it.fresh = false; } it.pos.set(x, y, z); it.mesh.position.copy(it.pos); it.mesh.visible = true; return it.h; },
        arm(k) { it.arm = k; return it.h; }, spin(k) { it.spin = k; return it.h; },
        explode(o = {}) { if (!it.live) return; vfx.explosion(it.pos, { radius: 2.4, kind: g === 'coal' ? 'coal' : 'gift', ...o }); it.h.remove(); },
        remove() { it.live = false; it.mesh.visible = false; },
        get live() { return it.live; },
      };
    }
    it.live = true; it.fresh = true; it.arm = 0; it.spin = 1; it.t = 0; it.mesh.visible = false; it.ax = new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize(); it.mesh.scale.setScalar(1); it.mesh.quaternion.random();
    if (it.mesh.material.emissiveIntensity !== undefined) it.mesh.material.emissiveIntensity = 0;
    return it.h;
  }

  function reindeer({ scale = 1.3, color = [0.42, 1.15, 1.75] } = {}) {
    let d = deer.find((q) => !q.live);
    if (!d) {
      const u = { uPh: { value: 0 }, uSeed: { value: R() * 40 }, uTime: uT, uEye, uCol: { value: new THREE.Vector3() }, uA: { value: 0 } };
      const m = new THREE.Mesh(geo('deer'), new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: DEER_V, fragmentShader: DEER_F, uniforms: u, transparent: true, depthWrite: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }));
      m.frustumCulled = false; m.renderOrder = 15; root.add(m); d = { u, m, h: null }; deer.push(d);
      d.h = {
        mesh: m,
        set(x, z, yaw, speed = 14) { if (!d.live) return; m.position.set(x, (vfx.world && vfx.world.groundHeight ? vfx.world.groundHeight(x, z) || 0 : 0), z); m.rotation.y = yaw; d.yaw = yaw; d.speed = speed; m.visible = true; return d.h; },
        fade() { d.out = true; }, remove() { d.live = false; m.visible = false; }, get live() { return d.live; },
      };
    }
    d.live = true; d.out = false; d.a = 0; d.speed = 14; d.yaw = 0; d.step = 0; d.u.uPh.value = R(); d.u.uCol.value.fromArray(color); d.m.scale.setScalar(scale); d.m.visible = false; d.scale = scale; return d.h;
  }

  return {
    projectile, reindeer,
    warm() { return ['gift', 'gift2', 'ornament', 'coal', 'deer'].map(geo); },
    update(dt) {
      time += dt; uT.value = time; if (vfx.eye) uEye.value.copy(vfx.eye);
      for (const it of pool) {
        if (!it.live || it.fresh) continue; it.t += dt; const v = it.pos.distanceTo(it.prev) / Math.max(dt, 1e-3); it.prev.copy(it.pos);
        if (it.spin && v > 0.6) it.mesh.rotateOnWorldAxis(it.ax, dt * Math.min(v, 14) * 0.85 * it.spin);
        const m = it.mesh.material, p = it.pos;
        if (it.g !== 'coal') { const k = it.arm; m.emissiveIntensity = k > 0 ? k * k * 0.55 * (0.5 + 0.5 * Math.sin(it.t * (12 + 40 * k))) : 0; it.mesh.scale.setScalar(1 + k * 0.10 * (0.5 + 0.5 * Math.sin(it.t * (12 + 40 * k)))); }
        if (R() < dt * (it.g === 'coal' ? 0 : 55)) P.put(K.spark, p.x + rr(-0.1, 0.1), p.y + 0.42, p.z + rr(-0.1, 0.1), rr(-1.5, 1.5), rr(0.5, 2.5), rr(-1.5, 1.5), rr(0.15, 0.4), 0.012, 0.006, 0.9);
        if (v > 3 && R() < dt * 26) P.put(K.smoke, p.x, p.y, p.z, rr(-0.3, 0.3), rr(0, 0.5), rr(-0.3, 0.3), rr(0.5, 1), 0.14, rr(0.4, 0.7), 0.55);
      }
      for (const d of deer) {
        if (!d.live) continue; d.a += ((d.out ? 0 : 1) - d.a) * Math.min(1, dt * (d.out ? 5 : 6)); d.u.uA.value = d.a; d.u.uPh.value += dt * Math.max(1.6, d.speed / 6.2);
        if (d.out && d.a < 0.03) { d.live = false; d.m.visible = false; continue; }
        if (!d.m.visible) continue; const p = d.m.position, sx = Math.sin(d.yaw), cz = Math.cos(d.yaw), c = dt * 46;
        for (let i = 0; i < c || (i < 1 && R() < c); i++) { const b = rr(-1.3, 0.7), s = rr(-0.35, 0.35); P.put(K.spectral, p.x + sx * b + cz * s, rr(0.1, 1.9), p.z + cz * b - sx * s, sx * d.speed * 0.35, rr(0, 0.9), cz * d.speed * 0.35, rr(0.35, 0.8), 0.25, rr(0.6, 1.2), 0.75); }
        d.step += dt * d.speed; if (d.step > 1.5) { d.step = 0; vfx.snow.footprint(p.x + cz * rr(-0.25, 0.25), p.z - sx * rr(-0.25, 0.25), d.yaw, 1.1, 0.7, 0); vfx.puffRing(p.x, 0, p.z, 0.2, 3, 4, 0.9, 0.7, 0.9, 0.8); if (R() < 0.6) vfx.grains(p.x, 0.05, p.z, 8, 2, 4, { x: sx, z: cz }, 4); }
      }
    },
    clear() { for (const it of pool) { it.live = false; it.mesh.visible = false; } for (const d of deer) { d.live = false; d.m.visible = false; } },
  };
}
