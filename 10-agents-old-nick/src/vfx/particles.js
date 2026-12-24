// One draw call for every spark, puff, ember, droplet and page in the game.
// Particles are stateless: the CPU writes 28 floats at birth, the vertex shader
// solves drag + gravity + one bounce analytically until death.
import * as THREE from 'three';

export const TILE = { PUFF: 0, GLOW: 4, SPARK: 5, FLAKE: 6, STAR: 7, SHARD: 8, EMBER: 9, FLAME: 10, BLOOD: 12, PAPER: 14, RING: 15 };

const NOISE = /* glsl */`
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = .5, s = 0.; for (int i = 0; i < 5; i++) { s += a * vn(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= .5; } return s; }
`;

// ---- atlas, rendered once on the GPU: RG = normal, B = mask, A = hot core
function makeAtlas(renderer) {
  const rt = new THREE.WebGLRenderTarget(1024, 1024, {
    depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
  });
  const mat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false,
    vertexShader: 'precision highp float; in vec3 position; out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */`precision highp float; float sq(float x){ return x * x; } in vec2 vUv; out vec4 o; ${NOISE}
    float puff(vec2 p, float s){
      vec2 w = vec2(fbm(p * 1.7 + s * 13.1), fbm(p * 1.7 + s * 7.7 + 9.)) - .5;
      vec2 q = p + w * .75;
      float base = 1. - smoothstep(.1, .86, length(q));
      float b = fbm(q * 2.6 + s * 5.3) * .75 + fbm(q * 6.2 + s) * .35;
      float d = base * (.35 + 1.15 * b);
      return clamp(d * 1.25 - .06, 0., 1.) * (1. - smoothstep(.78, .98, length(p)));
    }
    float flame(vec2 p, float s){
      float y = p.y * .5 + .5;
      vec2 q = p; q.x += (fbm(vec2(p.x * 1.6 + s * 9., p.y * 1.8 - s * 4.)) - .5) * 1.1 * y;
      float w = mix(.52, .04, pow(max(y, 0.), .85)) * smoothstep(-.02, .22, y);
      float d = 1. - smoothstep(w * .2, w + .12, abs(q.x));
      d *= .55 + .9 * fbm(vec2(q.x * 3.2 + s * 5., p.y * 2.3 + s * 3.));
      return clamp(d, 0., 1.) * smoothstep(0., .12, y) * (1. - smoothstep(.72, 1., y));
    }
    float hex(vec2 p){ p = abs(p); return max(p.x * .866 + p.y * .5, p.y); }
    void main(){
      vec2 g = vUv * 4.; vec2 id = floor(g); int t = int(id.x + id.y * 4. + .5);
      vec2 p = (fract(g) * 2. - 1.) * 1.03; float r = length(p);
      vec3 n = vec3(0., 0., 1.); float m = 0., c = 0.;
      if (t < 4) {
        float s = float(t) + 1.; float e = .035;
        m = puff(p, s);
        float dx = puff(p + vec2(e, 0.), s) - puff(p - vec2(e, 0.), s);
        float dy = puff(p + vec2(0., e), s) - puff(p - vec2(0., e), s);
        n = normalize(vec3(p * .95 - vec2(dx, dy) * 1.5, .75)); c = m * m;
      } else if (t == 4) { m = exp(-r * r * 5.) - exp(-5.); m = max(m, 0.); c = exp(-r * r * 26.); }
      else if (t == 5) { float x = abs(p.x), y = p.y; float taper = smoothstep(-1., -.1, y) * (1. - smoothstep(.72, 1., y));
        m = exp(-x * x * 26.) * taper; c = exp(-x * x * 150.) * taper; }
      else if (t == 6) { float a = atan(p.y, p.x); float s6 = abs(cos(a * 3.));
        m = (1. - smoothstep(.0, .9, r)) * (.55 + .45 * s6); m = max(m, 1. - smoothstep(.2, .42, r)); c = 1. - smoothstep(.0, .35, r); }
      else if (t == 7) { vec2 a = abs(p); float s1 = exp(-a.y * 34.) * exp(-a.x * 2.6), s2 = exp(-a.x * 34.) * exp(-a.y * 3.4);
        vec2 q = mat2(.707, -.707, .707, .707) * p; q = abs(q); float s3 = (exp(-q.x * 46.) * exp(-q.y * 7.) + exp(-q.y * 46.) * exp(-q.x * 7.)) * .5;
        m = (s1 + s2 + s3 + exp(-r * r * 40.)) * (1. - smoothstep(.75, 1., r)); c = exp(-r * r * 90.) + (s1 + s2) * .5; }
      else if (t == 8) { vec2 q = p; q.x += p.y * .25; float d = max(abs(q.x) * 2.1 + abs(p.y + .15) * .8, hex(p * vec2(1.6, 1.)));
        m = 1. - smoothstep(.72, .8, d); float f = step(0., q.x + p.y * .3); n = normalize(vec3(f * 1.3 - .65, .4 - f * .5, .8)); c = m * f; }
      else if (t == 9) { float d = r + (fbm(p * 3. + 4.) - .5) * .7; m = 1. - smoothstep(.2, .62, d); m = max(m, .35 * exp(-r * r * 5.)); m *= 1. - smoothstep(.85, 1., r); c = 1. - smoothstep(.05, .4, d); }
      else if (t < 12) { m = flame(p, float(t) * 1.37); c = smoothstep(.45, .95, m); }
      else if (t < 14) { float s = float(t); float a = atan(p.y, p.x);
        float arm = sq(vn(vec2(a * 2.6 + s * 8., s))) * .95; float d = r - .16 - arm * .7 + (fbm(p * 5. + s) - .5) * .22;
        m = 1. - smoothstep(-.02, .05, d); vec2 g2 = p * 4.5 + s; vec2 i2 = floor(g2); float rn = h21(i2);
        m = max(m, step(.62, rn) * (1. - smoothstep(.2, .27, length(fract(g2) - .5) + .12 * (1. - rn))) * (1. - smoothstep(.7, .95, r)));
        n = normalize(vec3(p * .8, .7)); c = smoothstep(.25, .0, length(p - vec2(-.12, .14))) * m; }
      else if (t == 14) { vec2 q = p; q += (vec2(vn(p.yx * 5.), vn(p * 5. + 3.)) - .5) * .13; float d = max(abs(q.x) * 1.35, abs(q.y));
        m = 1. - smoothstep(.76, .8, d); float ln = step(.5, fract(p.y * 5.5)) * step(abs(p.x), .42 + .1 * vn(vec2(floor(p.y * 5.5), 2.))) * step(.32, vn(vec2(p.x * 17., floor(p.y * 5.5) * 7.)));
        c = ln; n = normalize(vec3(sin(p.x * 3.) * .5, sin(p.y * 2.) * .4, 1.)); }
      else { float d = abs(r - .8); m = exp(-d * d * 420.) + .3 * exp(-d * 9.) * step(r, .98); c = exp(-d * d * 1600.); }
      o = vec4(n.xy * .5 + .5, clamp(m, 0., 1.), clamp(c, 0., 1.)); if (!(o.r + o.g + o.b + o.a < 1e4)) o = vec4(.5, .5, 0., 0.);
    }`,
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
  const sc = new THREE.Scene(); sc.add(mesh);
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(rt); renderer.render(sc, new THREE.Camera()); renderer.setRenderTarget(prev);
  geo.dispose(); mat.dispose();
  return rt.texture;
}

const VERT = /* glsl */`
precision highp float;
uniform mat4 viewMatrix, projectionMatrix;
uniform float uTime; uniform vec3 uWind;
uniform vec4 uFog;         // rgb, density (exp2)
uniform vec4 uL0, uL1; uniform vec3 uL0c, uL1c;   // flash lights, world pos + power
uniform vec3 uMoon;        // world direction towards the moon
in vec3 position;
in vec4 a0, a1, a2, a3, a4, a5, a6;
out vec2 vUv; out vec4 vC0; out vec4 vM; out vec3 vLit; out vec3 vMoonV; out float vH;
flat out float vTile; flat out float vSeed;
float Y(float t, float k, float y0, float v0, float vt){ return y0 + (v0 - vt) * (1. - exp(-k * t)) / k + vt * t; }
void main(){
  float age = uTime - a0.w; float u = age / a1.w;
  if (u < 0. || u >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float k = max(a3.x, .06);
  vec3 vt = vec3(uWind.x, 0., uWind.z) * clamp(k * .12, 0., .8) + vec3(0., -a3.y / k, 0.);
  float ek = exp(-k * age);
  vec3 p = a0.xyz + (a1.xyz - vt) * (1. - ek) / k + vt * age;
  vec3 v = (a1.xyz - vt) * ek + vt;
  float floorY = a6.y, rest = 0.;
  if (a6.z >= 0. && p.y < floorY && a3.y > 0.) {
    float h = max(a0.y - floorY, .001);
    float t1 = (a1.y + sqrt(a1.y * a1.y + 2. * a3.y * h)) / a3.y;
    for (int i = 0; i < 3; i++) { float f = Y(t1, k, a0.y, a1.y, vt.y) - floorY; float d = (a1.y - vt.y) * exp(-k * t1) + vt.y; t1 -= f / min(d, -.05); }
    t1 = clamp(t1, 0., age);
    float e1 = exp(-k * t1);
    vec3 pH = a0.xyz + (a1.xyz - vt) * (1. - e1) / k + vt * t1;
    vec3 vH2 = ((a1.xyz - vt) * e1 + vt) * vec3(.62, -a6.z, .62);
    float t2 = age - t1; float tb = 2. * vH2.y / a3.y;
    float tt = min(t2, tb);
    p = pH + vec3(vH2.x * tt, vH2.y * tt - .5 * a3.y * tt * tt, vH2.z * tt); p.y = max(p.y, floorY) + .012;
    v = t2 < tb ? vec3(vH2.x, vH2.y - a3.y * tt, vH2.z) : vec3(0.);
    rest = step(tb, t2);
  }
  float tb2 = a6.w;
  if (tb2 > 0.) { vec3 s = a0.xyz * 3.7 + vec3(a2.z * 3.); float g = tb2 * smoothstep(0., .5, age);
    p += g * vec3(sin(s.x + age * 2.3) + .5 * sin(s.z * 1.7 + age * 5.1), .5 * sin(s.y + age * 2.9), cos(s.z + age * 2.1) + .5 * cos(s.x * 1.3 + age * 4.3)); }
  float grow = 1. - pow(max(1. - u, 0.), 2.2);
  float size = mix(a2.x, a2.y, grow);
  vec4 mv = viewMatrix * vec4(p, 1.);
  vec2 c;
  float dist = max(-mv.z, .05);
  if (a3.w > 0.) {
    vec3 vv = (viewMatrix * vec4(v, 0.)).xyz; float sp = length(vv.xy);
    vec2 d = sp > .02 ? vv.xy / sp : vec2(0., 1.);
    size = max(size, dist * .0011);
    float len = max(size, sp * a3.w);
    c = d * position.y * len + vec2(-d.y, d.x) * position.x * size;
  } else {
    float an = a2.z + a2.w * age * (1. - .5 * u) * (1. - rest); float cs = cos(an), sn = sin(an);
    c = mat2(cs, sn, -sn, cs) * position.xy * size;
    if (a3.z > 13.5 && a3.z < 14.5) c.x *= mix(1., cos(age * 7. + a2.z * 5.), 1. - rest) ;   // pages flutter
  }
  mv.xy += c;
  vH = p.y + viewMatrix[1][0] * c.x + viewMatrix[1][1] * c.y - floorY;
  vUv = position.xy + .5;
  vTile = a3.z; vSeed = a2.z;
  vC0 = mix(vec4(a4.rgb, 1.), vec4(a5.rgb, 1.), smoothstep(0., .85, u));
  float fade = smoothstep(.25, 1.1, dist);
  vM = vec4(a4.w * fade, u, a5.w, a6.x);
  float fg = exp(-uFog.w * uFog.w * dist * dist);
  vC0.a = mix(1., fg, 1. - .7 * a5.w);
  vec3 L = vec3(0.);
  if (a6.x != 0.) {
    vec3 d0 = uL0.xyz - p, d1 = uL1.xyz - p;
    L = min(uL0c * uL0.w / (1. + dot(d0, d0) * .35) + uL1c * uL1.w / (1. + dot(d1, d1) * .35), vec3(1.3));
  }
  vLit = L;
  vMoonV = (viewMatrix * vec4(uMoon, 0.)).xyz;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */`
precision highp float;
uniform sampler2D uAtlas; uniform vec4 uFog; uniform vec3 uMoonC, uAmbT, uAmbB;
in vec2 vUv; in vec4 vC0; in vec4 vM; in vec3 vLit; in vec3 vMoonV; in float vH;
flat in float vTile; flat in float vSeed;
out vec4 o;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
void main(){
  float t = floor(vTile + .5);
  vec2 cell = vec2(mod(t, 4.), floor(t / 4.));
  vec4 tx = texture(uAtlas, (cell + clamp(vUv, .012, .988)) * .25);
  float u = vM.y, a;
  vec3 col = vC0.rgb;
  if (t < 3.5 && vM.w < 0.) {                 // fireball: heat lives in the dense heart, the rim is already smoke
    vec2 q = vUv * 3.4 + vSeed * 7.; q.y -= u * 2.2; q += (vn(q * 1.3 + 4.) - .5) * 1.1;
    float fl = 1. - abs(vn(q) * 2. - 1.); fl = fl * .62 + (1. - abs(vn(q * 2.3 + 9.) * 2. - 1.)) * .38;   // ridged: tongues, not lumps
    float h = clamp(tx.b * 1.2 * (1.02 - u) + (fl - .64) * 1.35 - u * .38, 0., 1.);
    a = smoothstep(u * .4 + .03, u * .4 + .85, tx.b + (fl - .55) * .5) * (1. - smoothstep(.45, 1., u)) * smoothstep(-.02, .3, vH);
    vec3 n = vec3(tx.rg * 2. - 1., .6);
    vec3 fire = vec3(2.9, 1.25 * h, .42 * h * h * h) * h * h * 1.25;                     // black-body ramp: ember red, orange, straw
    vec3 soot = vec3(.055, .045, .045) * (uMoonC * .5 + uAmbT + vLit * .6) * (.6 + .4 * n.y);
    a *= vM.x; if (a < .004) discard;
    col = mix(uFog.rgb, soot + fire * vC0.r, vC0.a);
    o = vec4(col * a, a * mix(.86, .35, smoothstep(.2, .8, h)));
    if (!(o.r + o.g + o.b + o.a < 1e4)) discard;
    return;
  }
  if (t < 3.5) {                              // powder and smoke: thins out while it erodes
    float er = u * .5;
    a = smoothstep(er, er + .6, tx.b) * (1. - u) * (1. - smoothstep(.7, 1., u)) * 1.35 * smoothstep(0., .04, u + .02);
    a = min(a, 1.) * smoothstep(-.02, .45, vH);
    vec3 n = vec3(tx.rg * 2. - 1., 0.); n.z = sqrt(max(0., 1. - dot(n.xy, n.xy)));
    float dif = clamp(dot(n, normalize(vMoonV)) * .62 + .38, 0., 1.);
    vec3 lit = uMoonC * dif + mix(uAmbB, uAmbT, n.y * .5 + .5) + vLit * (.55 + .45 * n.z);
    lit = mix(vec3(dot(lit, vec3(.3, .5, .2))), lit, .55);        // moonlit snow is grey-blue, not blue
    col *= mix(vec3(1.), lit, clamp(vM.w, 0., 1.));
  } else if (t > 9.5 && t < 11.5) {           // flame tongues: white-hot heart, eaten from the edge
    a = smoothstep(u * .8, u * .8 + .35, tx.b) * (1. - smoothstep(.6, 1., u));
    col = mix(col, col * 1.35 + vec3(.62, .36, .10) * col.r, tx.a * (1. - u));
  } else if (t > 13.5 && t < 14.5) {          // pages of the List
    a = tx.b * (1. - smoothstep(.85, 1., u));
    vec3 n = vec3(tx.rg * 2. - 1., .8);
    col = mix(col, vec3(.05, .02, .01), tx.a * .8) * mix(vec3(1.), uMoonC * clamp(dot(normalize(n), normalize(vMoonV)) * .5 + .5, 0., 1.) + uAmbT + vLit, vM.w);
  } else if ((t > 11.5 && t < 13.5) || (t > 7.5 && t < 8.5)) {   // droplets, chips
    a = tx.b * (1. - smoothstep(.8, 1., u));
    vec3 n = vec3(tx.rg * 2. - 1., .7);
    vec3 lit = uMoonC * clamp(dot(normalize(n), normalize(vMoonV)) * .6 + .4, 0., 1.) + uAmbT + vLit;
    col = col * mix(vec3(1.), lit, vM.w) + tx.a * .35 * uMoonC * vM.w;
  } else {                                    // light
    a = tx.b * (1. - smoothstep(.45, 1., u));
    col = col * (1. + tx.a * 2.5);
  }
  a *= vM.x;
  if (a < .003) discard;
  col = mix(uFog.rgb * (1. - vM.z), col, vC0.a);
  o = vec4(col * a, a * (1. - vM.z)); if (!(o.r + o.g + o.b + o.a < 1e4)) discard;
}`;

export class Particles {
  constructor({ renderer, max = 6000, shared }) {
    this.max = max; this.head = 0; this.time = 0; this.lo = Infinity; this.hi = -1; this.wrapped = false; this.floor = 0.02;
    this.data = new Float32Array(max * 28);
    for (let i = 0; i < max; i++) { this.data[i * 28 + 3] = -1e4; this.data[i * 28 + 7] = 0.01; }
    const ib = new THREE.InstancedInterleavedBuffer(this.data, 28, 1).setUsage(THREE.DynamicDrawUsage);
    this.ib = ib;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (let i = 0; i < 7; i++) g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(ib, 4, i * 4));
    g.instanceCount = max;
    this.atlas = makeAtlas(renderer);
    this.uniforms = Object.assign({ uAtlas: { value: this.atlas }, uTime: { value: 0 } }, shared);
    this.mat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms,
      transparent: true, depthWrite: false, depthTest: true, side: THREE.DoubleSide,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; this.mesh.name = 'vfx-particles';
  }
  // k = preset: {tile, tiles, drag, grav, stretch, c0:[r,g,b], c1:[r,g,b], a, add, lit, bounce, turb, spin}
  put(k, x, y, z, vx, vy, vz, life, s0, s1, gain = 1, delay = 0) {
    const d = this.data, i = this.head * 28;
    d[i] = x; d[i + 1] = y; d[i + 2] = z; d[i + 3] = this.time + delay;
    d[i + 4] = vx; d[i + 5] = vy; d[i + 6] = vz; d[i + 7] = life;
    d[i + 8] = s0; d[i + 9] = s1; d[i + 10] = k.rot === undefined ? Math.random() * 6.283 : (Math.random() - 0.5) * k.rot; d[i + 11] = (Math.random() - 0.5) * 2 * (k.spin || 0);
    d[i + 12] = k.drag || 0; d[i + 13] = k.grav || 0; d[i + 14] = k.tile + (k.tiles ? (Math.random() * k.tiles) | 0 : 0); d[i + 15] = k.stretch || 0;
    const c0 = k.c0, c1 = k.c1 || c0;
    d[i + 16] = c0[0] * (k.add ? gain : 1); d[i + 17] = c0[1] * (k.add ? gain : 1); d[i + 18] = c0[2] * (k.add ? gain : 1); d[i + 19] = k.a * (k.add ? 1 : gain);
    d[i + 20] = c1[0] * (k.add ? gain : 1); d[i + 21] = c1[1] * (k.add ? gain : 1); d[i + 22] = c1[2] * (k.add ? gain : 1); d[i + 23] = k.add || 0;
    d[i + 24] = k.lit || 0; d[i + 25] = k.floor !== undefined ? k.floor : this.floor; d[i + 26] = k.bounce === undefined ? -1 : k.bounce; d[i + 27] = k.turb || 0;
    if (this.head < this.lo) this.lo = this.head;
    if (this.head > this.hi) this.hi = this.head;
    if (++this.head >= this.max) this.head = 0;
  }
  update(dt) {
    this.time += dt; this.uniforms.uTime.value = this.time;
    if (this.hi >= 0) {
      this.ib.clearUpdateRanges();
      this.ib.addUpdateRange(this.lo * 28, (this.hi - this.lo + 1) * 28);
      this.ib.needsUpdate = true; this.lo = Infinity; this.hi = -1;
    }
  }
  clear() {
    for (let i = 0; i < this.max; i++) this.data[i * 28 + 3] = -1e4;
    this.lo = 0; this.hi = this.max - 1;
  }
}
