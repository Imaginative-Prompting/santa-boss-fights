// Solid chunks: ice, wood, stone, coal, iron. One instanced mesh; flight, bounce
// and tumble are solved in the vertex shader from the moment of birth.
import * as THREE from 'three';

const VERT = /* glsl */`
precision highp float;
uniform mat4 viewMatrix, projectionMatrix; uniform float uTime; uniform vec3 uMoon, uMoonC, uAmbT, uAmbB; uniform vec4 uFog;
uniform vec4 uL0, uL1; uniform vec3 uL0c, uL1c;
in vec3 position, normal; in vec4 c0, c1, c2, c3, c4;
// c0 pos+birth  c1 vel+life  c2 scale xyz + seed  c3 axis xyz + spin  c4 rgb + glow
out vec3 vC; out vec3 vN; out vec3 vV; out vec3 vO; flat out float vGlow; out float vFog; out vec3 vL;
mat3 rot(vec3 a, float t){ float c = cos(t), s = sin(t), k = 1. - c; return mat3(c + a.x*a.x*k, a.x*a.y*k + a.z*s, a.x*a.z*k - a.y*s, a.x*a.y*k - a.z*s, c + a.y*a.y*k, a.y*a.z*k + a.x*s, a.x*a.z*k + a.y*s, a.y*a.z*k - a.x*s, c + a.z*a.z*k); }
void main(){
  float t = uTime - c0.w, u = t / c1.w;
  if (u < 0. || u >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float g = 15.; float fl = min(c2.x, min(c2.y, c2.z)) * .6;
  vec3 p = c0.xyz, v = c1.xyz; float rem = t, sp = 0.;
  for (int i = 0; i < 4; i++) {
    float h = max(p.y - fl, 0.); float th = (v.y + sqrt(max(v.y * v.y + 2. * g * h, 0.))) / g;
    if (rem < th || i == 3) { float q = i == 3 ? 0. : rem; p += vec3(v.x * q, v.y * q - .5 * g * q * q, v.z * q); sp += q; break; }
    p += vec3(v.x * th, 0., v.z * th); p.y = fl; sp += th; rem -= th; v = vec3(v.x * .5, (g * th - v.y) * .34, v.z * .5);
    if (v.y < .35) { break; }
  }
  mat3 R = rot(normalize(c3.xyz), c2.w * 6.28 + c3.w * sp);
  float nd = -(viewMatrix * vec4(p, 1.)).z; float shrink = (1. - smoothstep(.86, 1., u)) * smoothstep(.7, 2.2, nd); vO = position * 2.;
  vec3 l = R * (position * c2.xyz * shrink); p.y = max(p.y, fl * shrink);
  vec3 n = normalize(R * (normal / c2.xyz)); vec3 w = p + l; w.y = max(w.y, .004);
  vec3 d0 = uL0.xyz - w, d1 = uL1.xyz - w;
  vL = uL0c * uL0.w * max(dot(n, normalize(d0)), 0.) / (1. + dot(d0, d0) * .35) + uL1c * uL1.w * max(dot(n, normalize(d1)), 0.) / (1. + dot(d1, d1) * .35);
  vec4 mv = viewMatrix * vec4(w, 1.);
  vN = n; vC = c4.rgb; vGlow = c4.w * (1. - smoothstep(0., .8, u)); vV = (inverse(viewMatrix) * vec4(0., 0., 0., 1.)).xyz - w; vFog = exp(-uFog.w * uFog.w * mv.z * mv.z);
  gl_Position = projectionMatrix * mv; if (shrink < .02) gl_Position = vec4(2., 2., 2., 1.);
}`;
const FRAG = /* glsl */`
precision highp float; uniform vec3 uMoon, uMoonC, uAmbT, uAmbB; uniform vec4 uFog;
in vec3 vC; in vec3 vN; in vec3 vV; in vec3 vO; flat in float vGlow; in float vFog; in vec3 vL; out vec4 o;
void main(){
  vec3 n = normalize(vN), v = normalize(vV);
  float nl = max(dot(n, uMoon), 0.); vec3 h = normalize(uMoon + v);
  float ice = smoothstep(.25, .8, vC.b - vC.r * .6);
  float fr = pow(max(1. - max(dot(n, v), 0.), 0.), 3.);
  vec3 c = vC * (uMoonC * nl + mix(uAmbB, uAmbT, n.y * .5 + .5) + vL);
  c += uMoonC * pow(max(dot(n, h), 0.), mix(18., 90., ice)) * mix(.12, 1.4, ice) + fr * uAmbT * (.4 + ice * 1.6);
  if (vGlow > .01) { vec3 q = vO * 2.3; float k = abs(sin(q.x * 2.1 + sin(q.y * 3.1) * 1.3) * sin(q.y * 1.9 + sin(q.z * 2.7) * 1.2) + sin(q.z * 2.3 + q.x) * .4); c += (vec3(3.4, .62, .06) * (1. - smoothstep(.04, .34, k)) + vec3(.5, .05, .0) * .6) * vGlow; }
  if (!(c.r + c.g + c.b < 1e4)) c = vec3(0.); o = vec4(mix(uFog.rgb, c, vFog), 1.);
}`;

export class Debris {
  constructor(parent, shared, max = 320) {
    this.max = max; this.head = 0; this.time = 0; this.end = 0;
    let src = new THREE.IcosahedronGeometry(0.5, 0);
    const P = src.attributes.position, seen = {};
    for (let i = 0; i < P.count; i++) { const k = [P.getX(i), P.getY(i), P.getZ(i)].map((v) => v.toFixed(3)).join(); const s = seen[k] || (seen[k] = 0.62 + Math.abs(Math.sin(i * 12.9 + 1)) * 0.6); P.setXYZ(i, P.getX(i) * s, P.getY(i) * s, P.getZ(i) * s); }
    src.computeVertexNormals();
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', P); g.setAttribute('normal', src.attributes.normal); g.instanceCount = max;
    this.a = ['c0', 'c1', 'c2', 'c3', 'c4'].map((n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; });
    for (let i = 0; i < max; i++) { this.a[0].array[i * 4 + 3] = -1e4; this.a[1].array[i * 4 + 3] = 0.01; }
    this.u = Object.assign({ uTime: { value: 0 } }, shared);
    this.mesh = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u }));
    this.mesh.frustumCulled = false; this.mesh.name = 'vfx-debris'; this.mesh.visible = false; parent.add(this.mesh);
    this.lo = Infinity; this.hi = -1;
  }
  put(x, y, z, vx, vy, vz, sx, sy, sz, col, life = 4, glow = 0, spin = 12) {
    const o = this.head * 4, a = this.a; if (this.head < this.lo) this.lo = this.head; if (this.head > this.hi) this.hi = this.head;
    this.head = (this.head + 1) % this.max;
    a[0].array.set([x, y, z, this.time], o); a[1].array.set([vx, vy, vz, life], o); a[2].array.set([sx, sy, sz, Math.random()], o);
    a[3].array.set([Math.random() - .5, Math.random() - .5, Math.random() - .5, (Math.random() - .5) * 2 * spin], o); a[4].array.set([col[0], col[1], col[2], glow], o);
    this.end = Math.max(this.end, this.time + life);
  }
  update(dt) {
    this.time += dt; this.u.uTime.value = this.time; this.mesh.visible = this.time < this.end;
    if (this.hi >= 0) { for (const a of this.a) { a.clearUpdateRanges(); a.addUpdateRange(this.lo * 4, (this.hi - this.lo + 1) * 4); a.needsUpdate = true; } this.lo = Infinity; this.hi = -1; }
  }
  clear() { for (let i = 0; i < this.max; i++) this.a[0].array[i * 4 + 3] = -1e4; this.lo = 0; this.hi = this.max - 1; this.end = 0; }
}
