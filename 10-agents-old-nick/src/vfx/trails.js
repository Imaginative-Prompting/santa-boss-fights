// Weapon trails: a ribbon through the last few blade positions, smoothed with
// Catmull-Rom so a fast swing at 60 fps still draws a clean arc.
import * as THREE from 'three';

const MAXS = 40, SUB = 4, ROWS = (MAXS - 1) * SUB + 1;

const VERT = /* glsl */`
precision highp float;
uniform mat4 viewMatrix, projectionMatrix;
in vec3 position; in vec3 aUV; out vec3 vUV; out float vD;
void main(){ vUV = aUV; vec4 mv = viewMatrix * vec4(position, 1.); vD = -mv.z; gl_Position = projectionMatrix * mv; }`;

const FRAG = /* glsl */`
precision highp float; float sq(float x){ return x * x; }
uniform vec3 uCore, uEdge; uniform float uGain, uDark, uSeed, uTime, uStripe, uEdgeK, uBodyK;
in vec3 vUV; in float vD; out vec4 o;
float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){
  float age = vUV.x, v = vUV.y, arc = vUV.z;          // age 0 = newest
  float fade = pow(max(1. - age, 0.), 1.6);
  float streak = vn(vec2(arc * 1.1 + uSeed, v * 26.)) * .6 + vn(vec2(arc * 2.7, v * 61. + uSeed)) * .4;
  float body = pow(max(v, 0.), 2.4) * (.25 + 1.1 * streak);
  float eat = smoothstep(age * 1.05 - .25, age * 1.05 + .3, streak * .55 + v * .55);
  float edge = exp(-sq((v - .955) * 26.)) * (1. - age * .8);
  float lead = exp(-age * 16.) * pow(max(v, 0.), 1.4);
  float k = (body * .55 * eat * uBodyK + (edge * 1.5 + lead * .7) * uEdgeK) * fade * smoothstep(0., .06, v) * mix(1., 1. - smoothstep(.8, 1., v), 1. - uEdgeK);
  vec3 c = mix(uEdge, uCore, clamp(edge * .9 + lead + streak * .2, 0., 1.));
  if (uStripe > .5) c = mix(c, mix(vec3(1.25, .06, .05), vec3(1.2, 1.15, 1.1), step(.5, fract(v * 7. + arc * .6))), .55);
  float a = clamp((body * eat * .8 + lead * .5) * fade, 0., 1.) * uDark;
  k *= smoothstep(.2, 1.2, vD);
  o = vec4(c * k * uGain + vec3(.03, .035, .05) * a, a * .8); if (!(o.r + o.g + o.b + o.a < 1e4)) discard;
}`;

export class Trail {
  constructor(parent, { core = [1, 1, 1], edge = [0.5, 0.7, 1], gain = 1.4, dark = 0, life = 0.2, stripe = 0, edgeK = 1, bodyK = 1 } = {}) {
    this.life = life; this.n = 0; this.time = 0; this.on = false; this.arc = 0;
    this.b = Array.from({ length: MAXS }, () => new THREE.Vector3());
    this.t = Array.from({ length: MAXS }, () => new THREE.Vector3());
    this.ts = new Float32Array(MAXS); this.ar = new Float32Array(MAXS); this.brk = new Uint8Array(MAXS);
    const g = this.g = new THREE.BufferGeometry();
    this.pos = new THREE.BufferAttribute(new Float32Array(ROWS * 6), 3).setUsage(THREE.DynamicDrawUsage);
    this.uv = new THREE.BufferAttribute(new Float32Array(ROWS * 6), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos); g.setAttribute('aUV', this.uv);
    const idx = new Uint16Array((ROWS - 1) * 6);
    for (let i = 0; i < ROWS - 1; i++) { const a = i * 2; idx.set([a, a + 1, a + 2, a + 1, a + 3, a + 2], i * 6); }
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, 0);
    this.u = {
      uCore: { value: new THREE.Vector3(...core) }, uEdge: { value: new THREE.Vector3(...edge) }, uGain: { value: gain },
      uDark: { value: dark }, uSeed: { value: Math.random() * 50 }, uTime: { value: 0 }, uStripe: { value: stripe }, uEdgeK: { value: edgeK }, uBodyK: { value: bodyK },
    };
    this.mesh = new THREE.Mesh(g, new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, transparent: true, depthWrite: false,
      side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 22; this.mesh.visible = false; this.mesh.name = 'vfx-trail';
    parent.add(this.mesh);
  }
  color(core, edge, gain) { this.u.uCore.value.fromArray(core); this.u.uEdge.value.fromArray(edge); if (gain !== undefined) this.u.uGain.value = gain; return this; }
  push(base, tip) {
    if (this.n && !this.on) this.brkNext = true;
    const n = this.n;
    if (n && this.on && this.t[0].distanceToSquared(tip) < 0.0004) { this.ts[0] = this.time; this.b[0].copy(base); this.t[0].copy(tip); return; }
    const lb = this.b[Math.min(n, MAXS - 1)], lt = this.t[Math.min(n, MAXS - 1)];
    for (let i = Math.min(n, MAXS - 1); i > 0; i--) { this.b[i] = this.b[i - 1]; this.t[i] = this.t[i - 1]; this.ts[i] = this.ts[i - 1]; this.ar[i] = this.ar[i - 1]; this.brk[i] = this.brk[i - 1]; }
    this.b[0] = lb.copy(base); this.t[0] = lt.copy(tip); this.ts[0] = this.time;
    if (n) this.arc += this.t[0].distanceTo(this.t[1]);
    this.ar[0] = this.arc; this.brk[0] = this.brkNext ? 1 : 0; this.brkNext = false; this.on = true;
    this.n = Math.min(n + 1, MAXS);
  }
  stop() { this.on = false; }
  clear() { this.n = 0; this.on = false; this.mesh.visible = false; }
  update(dt) {
    this.time += dt;
    while (this.n && this.time - this.ts[this.n - 1] > this.life) this.n--;
    const n = this.n;
    if (n < 2) { this.mesh.visible = false; return; }
    this.mesh.visible = true;
    const P = this.pos.array, U = this.uv.array; let r = 0;
    const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    for (let i = 0; i < n - 1; i++) {
      const i0 = Math.max(i - 1, 0), i2 = i + 1, i3 = Math.min(i + 2, n - 1);
      const last = i === n - 2 ? SUB : SUB - 1;
      const broken = this.brk[i];
      for (let s = 0; s <= last; s++) {
        const t = s / SUB, o = r * 6;
        const B0 = this.b[i0], B1 = this.b[i], B2 = this.b[i2], B3 = this.b[i3], T0 = this.t[i0], T1 = this.t[i], T2 = this.t[i2], T3 = this.t[i3];
        P[o] = cr(B0.x, B1.x, B2.x, B3.x, t); P[o + 1] = cr(B0.y, B1.y, B2.y, B3.y, t); P[o + 2] = cr(B0.z, B1.z, B2.z, B3.z, t);
        P[o + 3] = cr(T0.x, T1.x, T2.x, T3.x, t); P[o + 4] = cr(T0.y, T1.y, T2.y, T3.y, t); P[o + 5] = cr(T0.z, T1.z, T2.z, T3.z, t);
        const age = broken ? 1 : Math.min(1, (this.time - (this.ts[i] * (1 - t) + this.ts[i2] * t)) / this.life);
        const ar = this.ar[i] * (1 - t) + this.ar[i2] * t;
        U[o] = age; U[o + 1] = 0; U[o + 2] = ar; U[o + 3] = age; U[o + 4] = 1; U[o + 5] = ar;
        r++;
      }
    }
    this.g.setDrawRange(0, (r - 1) * 6);
    this.pos.clearUpdateRanges(); this.pos.addUpdateRange(0, r * 6); this.pos.needsUpdate = true;
    this.uv.clearUpdateRanges(); this.uv.addUpdateRange(0, r * 6); this.uv.needsUpdate = true;
  }
}
