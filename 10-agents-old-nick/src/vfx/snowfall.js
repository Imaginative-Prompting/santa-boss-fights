// Falling snow: a box of flakes that wraps around the camera, bent by the wind.
// At full blizzard the same flakes stretch into streaks.
import * as THREE from 'three';

const VERT = /* glsl */`
precision highp float;
uniform mat4 viewMatrix, projectionMatrix; uniform vec3 uCam, uOff, uVel; uniform float uTime, uAmt, uPx; uniform vec4 uFog;
uniform vec3 uMoonC, uAmbT; uniform vec4 uL0, uL1; uniform vec3 uL0c, uL1c;
in vec3 position; in vec4 s0; // hash xyz, size/phase
out vec2 vP; out vec3 vC; out float vA;
void main(){
  if (s0.w > uAmt) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 B = vec3(30., 15., 30.);
  float ph = fract(s0.w * 57.31) * 6.283;
  float w = .72 + .56 * fract(s0.w * 191.7);
  vec3 p = s0.xyz * B + uOff * w;
  p.xz += vec2(sin(uTime * (.7 + w) + ph), cos(uTime * (.6 + w) + ph * 2.)) * .22;
  p = mod(p - uCam + B * .5, B) - B * .5 + uCam;
  vec4 mv = viewMatrix * vec4(p, 1.); float d = -mv.z;
  vec3 rel = abs(p - uCam) / (B * .5); float edge = 1. - smoothstep(.7, 1., max(rel.x, max(rel.y, rel.z)));
  float sz = mix(.011, .030, pow(max(fract(s0.w * 31.7), 0.), 2.2));
  float mn = max(d, .1) * uPx * 1.35; float vis = clamp(sz / mn, .0, 1.); sz = max(sz, mn);
  vec3 vv = (viewMatrix * vec4(uVel * w, 0.)).xyz; float sp = length(vv.xy); vec2 dir = sp > .01 ? vv.xy / sp : vec2(0., 1.);
  float len = max(sz, sp * .016);
  mv.xy += dir * position.y * len + vec2(-dir.y, dir.x) * position.x * sz;
  vP = position.xy * 2.;
  vec3 d0 = uL0.xyz - p, d1 = uL1.xyz - p;
  vC = uMoonC * .55 + uAmbT * 1.3 + (uL0c * uL0.w / (1. + dot(d0, d0) * .35) + uL1c * uL1.w / (1. + dot(d1, d1) * .35));
  vA = edge * vis * vis * smoothstep(.35, 1.4, d) * (p.y > 0. ? 1. : 0.) * mix(1., .75, clamp(sp * .06, 0., 1.)) * exp(-uFog.w * uFog.w * d * d * .4);
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */`
precision highp float; in vec2 vP; in vec3 vC; in float vA; out vec4 o;
void main(){ float r = dot(vP, vP); float a = (1. - smoothstep(.15, 1., r)) * vA; if (a < .004) discard; o = vec4(vC * a, a * .8); }`;

export class Snowfall {
  constructor(parent, shared, count = 5200) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const s = new Float32Array(count * 4); for (let i = 0; i < s.length; i++) s[i] = Math.random(); for (let i = 0; i < count; i++) s[i * 4 + 3] = (i + .5) / count;
    g.setAttribute('s0', new THREE.InstancedBufferAttribute(s, 4)); g.instanceCount = count; this.count = count; this.g = g;
    this.off = new THREE.Vector3(); this.vel = new THREE.Vector3(0.4, -1.1, 0.2); this.amount = 0.45; this.target = 0.45; this.time = 0;
    this.u = Object.assign({ uCam: { value: new THREE.Vector3() }, uOff: { value: this.off }, uVel: { value: this.vel }, uTime: { value: 0 }, uAmt: { value: .45 }, uPx: { value: .001 } }, shared);
    this.mesh = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 24; this.mesh.name = 'vfx-snowfall'; parent.add(this.mesh);
  }
  update(dt, camera, wind, viewH) {
    this.time += dt; this.u.uTime.value = this.time;
    this.amount += (this.target - this.amount) * Math.min(1, dt * 0.8); this.u.uAmt.value = this.amount; this.g.instanceCount = Math.max(1, Math.ceil(this.count * Math.min(1, this.amount)));
    const k = Math.min(1, dt * 1.5), storm = this.amount;
    this.vel.x += (wind.x * 1.15 - this.vel.x) * k; this.vel.z += (wind.z * 1.15 - this.vel.z) * k; this.vel.y += (-(1.05 + storm * 1.6) - this.vel.y) * k;
    this.off.addScaledVector(this.vel, dt);
    for (const a of ['x', 'z']) if (Math.abs(this.off[a]) > 3000) this.off[a] %= 30;
    camera.getWorldPosition(this.u.uCam.value);
    this.u.uPx.value = 2 * Math.tan((camera.fov || 50) * Math.PI / 360) / (viewH || 1080);
  }
}
