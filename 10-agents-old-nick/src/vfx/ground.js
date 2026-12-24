// Everything that lies flat on the snow: danger markers, stampede lanes, glowing
// cracks, light pools, and the standing wave of a shock ring.
import * as THREE from 'three';

const N = 64;
export const MARK = { TELL: 0, LANE: 1, CRACK: 2, POOL: 3, RING: 4, RUNE: 5 };

const NOISE = /* glsl */`
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ return vn(p) * .55 + vn(p * 2.13 + 7.1) * .3 + vn(p * 4.7 + 3.3) * .15; }
`;

const VERT = /* glsl */`
precision highp float;
uniform mat4 viewMatrix, projectionMatrix; uniform float uTime;
in vec3 position; in vec4 b0, b1, b2, b3;   // b0 pos+birth  b1 half x,half z,yaw,life  b2 rgb,type  b3 lead,seed,gain,-
out vec2 vP; out vec2 vW; flat out vec4 vA; flat out vec4 vB; flat out vec4 vC; out float vDist;
void main(){
  float u = (uTime - b0.w) / b1.w;
  if (u < 0. || u >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float c = cos(b1.z), s = sin(b1.z);
  vec2 l = position.xy * b1.xy;
  vec3 w = b0.xyz + vec3(c * l.x + s * l.y, 0., -s * l.x + c * l.y);
  vP = position.xy; vW = w.xz; vA = vec4(u, uTime - b0.w, b1.w, b2.w); vB = vec4(b2.rgb, b3.y); vC = vec4(b1.xy, b3.x, b3.z);
  vec4 mv = viewMatrix * vec4(w, 1.); vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const FRAG = /* glsl */`
precision highp float; float sq(float x){ return x * x; } ${NOISE}
uniform float uTime; uniform vec4 uFog;
in vec2 vP; in vec2 vW; flat in vec4 vA; flat in vec4 vB; flat in vec4 vC; in float vDist; out vec4 o;
// a blow breaks the ground into plates: Voronoi cells in polar space, so the breaks run outwards and ring the impact
float cracks(vec2 p, float seed){
  const float N = 11.;
  float r = length(p);
  vec2 q = p + (vec2(vn(p * 5. + seed * 31.), vn(p * 5. + 40. + seed * 17.)) - .5) * .07;
  vec2 x = vec2((atan(q.y, q.x) / 6.2831853 + .5) * N, pow(max(length(q), .0001), .8) * 3.4 + seed * 5.);
  vec2 n = floor(x), f = fract(x), mr = vec2(0.), mg = vec2(0.); float md = 9.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j)), id = vec2(mod(n.x + g.x + N, N), n.y + g.y + 3.);
    vec2 d = g + vec2(h21(id + seed * 3.), h21(id * 1.31 + 9.2)) * .86 + .07 - f; float dd = dot(d, d);
    if (dd < md) { md = dd; mr = d; mg = g; } }
  md = 9.;
  for (int j = -2; j <= 2; j++) for (int i = -2; i <= 2; i++) {
    vec2 g = mg + vec2(float(i), float(j)), id = vec2(mod(n.x + g.x + N + N, N), n.y + g.y + 3.);
    vec2 d = g + vec2(h21(id + seed * 3.), h21(id * 1.31 + 9.2)) * .86 + .07 - f, e = d - mr;
    if (dot(e, e) > .0001) md = min(md, dot(.5 * (mr + d), normalize(e))); }
  float d = max(md, 0.) * min(6.2831853 * max(r, .05) / N, .36);
  float keep = 1. - smoothstep(.35, 1.05, r + (vn(p * 3.3 + seed * 13.) - .5) * .9);
  float w = .010 * max(0., 1. - r) + .002;
  return ((1. - smoothstep(w * .4, w, d)) + .20 * exp(-d * 30.) * (1. - r)) * keep;
}
void main(){
  float u = vA.x, t = vA.y, life = vA.z; int type = int(vA.w + .5);
  vec3 col = vB.rgb; float seed = vB.w, lead = vC.z, gain = vC.w;
  float r = length(vP), n = fbm(vW * 2.2 + seed * 9.), a = 0., dark = 0.;
  if (type == 0) {                 // danger circle: rim burns at once, the heat closes in from the rim to the middle
    float in0 = smoothstep(0., .12, u), out0 = 1. - smoothstep(.93, 1., u);
    float m = vC.x / 1.4; r *= 1.4; float rr = r + (n - .5) * .12 / m;
    float rim = exp(-sq((rr - 1.) * m * 7.)) * 1.35 + exp(-abs(rr - 1.) * m * 3.2) * .22;
    float fill = smoothstep(1.02 - u * 1.08, 1.02 - u * 1.08 + .12, rr) * (1. - smoothstep(.97, 1.03, rr));
    float vein = (.30 + .75 * smoothstep(.30, .85, fbm(vW * 3.1 + vec2(t * .2, t * .35)))) * (.35 + .65 * rr * rr);
    a = (rim + fill * vein * (.30 + .75 * u)) * in0 * out0 * (.85 + .15 * sin(t * (8. + 14. * u))) * (1. - smoothstep(1.2, 1.38, r));
    dark = fill * .34 * in0 * out0;
  } else if (type == 1) {          // stampede lane: spectral wind racing along +y
    float x = abs(vP.x); float len = vC.y * 2.;
    float y = (vP.y * .5 + .5);
    float run = smoothstep(0., .25, u) * (1. - smoothstep(.8, 1., u));
    float st = vn(vec2(vP.x * vC.x * 5. + seed * 7., y * len * .45 - t * 9.)) * .6 + vn(vec2(vP.x * vC.x * 13., y * len * 1.1 - t * 17.)) * .4;
    float body = smoothstep(.45, .85, st) * (1. - smoothstep(.55, 1., x + (n - .5) * .25));
    float edge = exp(-sq((x - .9) * vC.x * 7.)) * (.55 + .8 * n);
    float hoof = 0.; { vec2 g = vec2(vP.x * vC.x / .55, y * len / 1.7 - t * 0.); vec2 id = floor(g); vec2 f = fract(g) - .5; f.x += (h21(id + seed) - .5) * .5; f.y += (h21(id + seed + 4.) - .5) * .4;
      float lit = smoothstep(.0, .12, u * 1.3 - y * .95) ; float hf = (1. - smoothstep(.09, .15, abs(length(f * vec2(1.6, 1.)) - .2))) * step(abs(id.x + .5), 1.); hoof = hf * lit * .7; }
    a = (body * .5 + edge * .8 + hoof) * run * smoothstep(0., .06, y) * (1. - smoothstep(.9, 1., y));
  } else if (type == 2) {          // molten cracks cooling down
    float c = cracks(vP, seed); float cool = 1. - smoothstep(.1, 1., u + r * .35);
    a = c * cool * (1. - smoothstep(.85, 1., r)) * (.8 + .4 * sin(t * 11. + r * 9.)) * smoothstep(0., .02, u - r * .06);
    col = mix(col, col * vec3(1., .35, .12), smoothstep(.0, .6, u + r * .3));
  } else if (type == 3) {          // pool of light
    a = sq(max(0., 1. - r)) * (1. - smoothstep(.1, 1., u));
  } else if (type == 4) {          // expanding thin ring of light
    float R = mix(.08, .96, 1. - pow(max(1. - u, 0.), 2.4)); float d = (r - R) * vC.x;
    a = (exp(-d * d * 60.) + .3 * exp(-abs(d) * 5.) * step(d, 0.)) * (1. - u) * (.6 + .8 * n);
  } else if (type == 5) {          // circle of old letters: summoning
    float an = atan(vP.y, vP.x), m = vC.x; float ap = smoothstep(0., .15, u) * (1. - smoothstep(.75, 1., u));
    float d1 = exp(-sq((r - .96) * m * 14.)), d2 = exp(-sq((r - .76) * m * 18.)), d3 = exp(-sq((r - .42) * m * 20.));
    float seg = 28.; float k = (an + t * .25) / 6.2831853 * seg; vec2 cell = vec2(fract(k) - .5, (r - .86) / .16); float id = mod(floor(k), seg);
    float gl = 0.; for (int i = 0; i < 3; i++) { float q = float(i); float ang = h21(vec2(id, q + seed)) * 3.14159; vec2 cc = (vec2(h21(vec2(id, q + 3.)), h21(vec2(id, q + 7.))) - .5) * .4; vec2 pp = cell - cc; float dl = abs(pp.x * sin(ang) + pp.y * cos(ang)); gl = max(gl, (1. - smoothstep(.02, .07, dl)) * step(abs(pp.x * cos(ang) - pp.y * sin(ang)), .26)); }
    gl *= step(abs(cell.y), .5) * step(abs(cell.x), .4);
    float star = 0.; for (int i = 0; i < 6; i++) { float b = float(i) * 1.0471976 - t * .15; vec2 d = vec2(cos(b), sin(b)); float al = dot(vP, d); float ac = abs(dot(vP, vec2(-d.y, d.x))); star = max(star, exp(-sq(ac * m * 16.)) * step(0., al) * step(al, .76) + exp(-sq((abs(fract(al * 7.) - .5) * .3 + ac * 1.4 - .16) * m * 5.)) * step(.15, al) * step(al, .74) * .6); }
    a = (d1 + d2 + d3 + gl * 1.3 + star * .8) * ap * (.65 + .6 * n);
  }
  a *= gain * exp(-uFog.w * uFog.w * vDist * vDist);
  if (a + dark < .004) discard;
  o = vec4(col * a + vec3(.02, .004, .003) * dark, dark); if (!(o.r + o.g + o.b + o.a < 1e4)) discard;
}`;

// ------- shock ring: a real wall of snow with a radius you can read
const RVERT = /* glsl */`
precision highp float; ${NOISE}
uniform mat4 viewMatrix, projectionMatrix; uniform float uTime;
in vec3 position;                 // x = angle 0..1, y = height 0..1, z = -1 back / 1 front
in vec4 r0, r1, r2;               // r0 pos+birth  r1 speed,max,width,height  r2 rgb,glow
out vec3 vN; out vec2 vS; out float vF; out float vH; flat out vec4 vCol; out float vDist; out vec3 vV; out float vR;
void main(){
  float t = uTime - r0.w; float R = r1.x * t;
  float f = R / r1.y;
  if (t < 0. || f >= 1.08) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float an = position.x * 6.2831853;
  float ragged = vn(vec2(an * 9., t * 2.4 + r0.w)) * .6 + vn(vec2(an * 27., t * 5. + r0.w)) * .4;
  ragged = mix(ragged, vn(vec2((an - 6.2831853) * 9., t * 2.4 + r0.w)) * .6 + vn(vec2((an - 6.2831853) * 27., t * 5. + r0.w)) * .4, smoothstep(.95, 1., position.x));
  float life = smoothstep(0., .08, f) * (1. - smoothstep(.72, 1.06, f));
  float h = r1.w * (.45 + .95 * ragged) * life;
  float prof = position.y;
  float off = mix(-r1.z * .55, 0., pow(max(prof, 0.), .7)) + prof * prof * .22 * r1.w;
  float rad = max(0., R + off + (ragged - .5) * .16);
  vec2 d = vec2(cos(an), sin(an));
  vec3 p = r0.xyz + vec3(d.x * rad, prof * h, d.y * rad);
  vN = normalize(vec3(d.x * .6, .6 + prof * .5, d.y * .6)); vS = vec2(an, prof); vF = f; vH = ragged; vCol = r2; vR = R;
  vec4 mv = viewMatrix * vec4(p, 1.); vDist = -mv.z; vV = mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;
const RFRAG = /* glsl */`
precision highp float; ${NOISE}
uniform vec3 uMoon, uMoonC, uAmbT; uniform vec4 uFog; uniform float uTime;
in vec3 vN; in vec2 vS; in float vF; in float vH; flat in vec4 vCol; in float vDist; in vec3 vV; in float vR; out vec4 o;
void main(){
  float y = vS.y, arc = vS.x * max(vR, 1.);
  float n = fbm(vec2(arc * 2.4, y * 2.2 - uTime * 2.2)), n2 = vn(vec2(arc * 9., y * 5. - uTime * 5.));
  float a = smoothstep(y * 1.02 - .22, y * 1.02 + .22, n * .75 + n2 * .3) * (1. - smoothstep(.7, 1., y));
  float life = smoothstep(0., .05, vF) * (1. - smoothstep(.75, 1.05, vF));
  a *= life;
  vec3 snow = (uMoonC * (clamp(dot(vN, uMoon), 0., 1.) * .7 + .3) + uAmbT * 1.2) * vec3(.82, .9, 1.) * (.65 + .6 * n);
  float crest = smoothstep(.25, .75, y + n * .4) * (1. - smoothstep(.75, 1., y));
  float hot = exp(-y * 5.5);
  vec3 glow = vCol.rgb * (hot * 1.5 + crest * .45) * vCol.a;
  float fg = exp(-uFog.w * uFog.w * vDist * vDist);
  vec3 c = mix(uFog.rgb, snow, fg) * a + glow * life * fg * (a * 1.1 + .35 * hot * hot * smoothstep(0., .1, y + .05));
  float cover = .92;
  if (vCol.r > 10. * vCol.b) {                  // a wall of fire: no snow in it, only heat
    float h = clamp((1.12 - y) * .85 + (n - .5) * 1.1 + (n2 - .5) * .35, 0., 1.);
    c = vec3(2.5, 1.02 * h, .2 * h * h) * h * h * a * 1.25 * fg + glow * life * fg * .3 * hot * hot * smoothstep(0., .1, y + .05);
    cover = mix(.7, .35, h);
  }
  if (a < .003 && hot < .06) discard;
  o = vec4(c, a * cover); if (!(o.r + o.g + o.b + o.a < 1e4)) discard;
}`;

export class Ground {
  constructor(parent, shared) {
    const mk = (attrs, geo, count) => {
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(geo.pos, 3)); g.setIndex(geo.idx);
      const out = attrs.map((nm) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(nm, a); return a; });
      g.instanceCount = count; return [g, out];
    };
    this.time = 0; this.u = Object.assign({ uTime: { value: 0 } }, shared);
    const blend = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor };
    const [g, at] = mk(['b0', 'b1', 'b2', 'b3'], { pos: new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), idx: [0, 2, 1, 0, 3, 2] }, N);
    this.at = at; this.head = 0; for (let i = 0; i < N; i++) { at[0].array[i * 4 + 3] = -1e4; at[1].array[i * 4 + 3] = 0.01; }
    this.marks = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: this.u, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40, ...blend }));
    this.marks.frustumCulled = false; this.marks.renderOrder = 8; this.marks.name = 'vfx-marks'; parent.add(this.marks);
    const SEG = 160, H = 5, pos = new Float32Array((SEG + 1) * (H + 1) * 3), idx = [];
    for (let i = 0; i <= SEG; i++) for (let j = 0; j <= H; j++) pos.set([i / SEG, j / H, 0], (i * (H + 1) + j) * 3);
    for (let i = 0; i < SEG; i++) for (let j = 0; j < H; j++) { const a = i * (H + 1) + j, b = a + H + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    this.RN = 8; const [rg, rt] = mk(['r0', 'r1', 'r2'], { pos, idx }, this.RN);
    this.rt = rt; this.rhead = 0; for (let i = 0; i < this.RN; i++) { rt[0].array[i * 4 + 3] = -1e4; rt[1].array[i * 4] = 100; rt[1].array[i * 4 + 1] = 1; }
    this.rings = new THREE.Mesh(rg, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: RVERT, fragmentShader: RFRAG, uniforms: this.u, ...blend }));
    this.rings.frustumCulled = false; this.rings.renderOrder = 12; this.rings.name = 'vfx-rings'; parent.add(this.rings);
    this.live = []; this.markEnd = 0; this.ringEnd = 0;
  }
  mark(type, x, y, z, hx, hz, yaw, life, col, { lead = 0, gain = 1, delay = 0 } = {}) {
    const i = this.head; this.head = (this.head + 1) % N; const [b0, b1, b2, b3] = this.at, o = i * 4;
    b0.array.set([x, y, z, this.time + delay], o); b1.array.set([hx, hz, yaw, life], o); b2.array.set([col[0], col[1], col[2], type], o); b3.array.set([lead, Math.random(), gain, 0], o);
    for (const a of this.at) a.needsUpdate = true;
    this.markEnd = Math.max(this.markEnd, this.time + delay + life);
    return i;
  }
  /** warnings that no longer warn of anything go out at once */
  hush(types) { const t = this.at[2].array; for (let i = 0; i < N; i++) if (types.includes(t[i * 4 + 3])) this.at[0].array[i * 4 + 3] = -1e4; this.at[0].needsUpdate = true; }
  killMark(i) { this.at[0].array[i * 4 + 3] = -1e4; this.at[0].needsUpdate = true; }
  ring(x, y, z, speed, max, { width = 1.1, height = 0.75, color = [0.6, 0.8, 1], glow = 1 } = {}) {
    const i = this.rhead; this.rhead = (this.rhead + 1) % this.RN; const o = i * 4;
    this.rt[0].array.set([x, y, z, this.time], o); this.rt[1].array.set([speed, max, width, height], o); this.rt[2].array.set([color[0], color[1], color[2], glow], o);
    for (const a of this.rt) a.needsUpdate = true;
    this.ringEnd = Math.max(this.ringEnd, this.time + max / speed * 1.08);
    const L = { x, y, z, speed, max, t: 0, acc: 0 }; this.live.push(L); return L;
  }
  update(dt) {
    this.time += dt; this.u.uTime.value = this.time;
    this.marks.visible = this.time < this.markEnd; this.rings.visible = this.time < this.ringEnd;
    for (let i = this.live.length - 1; i >= 0; i--) { const L = this.live[i]; L.t += dt; if (L.t * L.speed > L.max) this.live.splice(i, 1); }
  }
  clear() {
    for (let i = 0; i < N; i++) this.at[0].array[i * 4 + 3] = -1e4; this.at[0].needsUpdate = true;
    for (let i = 0; i < this.RN; i++) this.rt[0].array[i * 4 + 3] = -1e4; this.rt[0].needsUpdate = true;
    this.live.length = 0; this.markEnd = this.ringEnd = 0;
  }
}
