// @module key=magic order=44
// Explosions and magic. Four instanced draw calls, all made at load:
//   balls  : raymarched fireballs that cool into moonlit smoke; marched in a small buffer, then laid over the picture edge by edge (cheap even full screen)
//   marks  : glowing cracks, falling shadows, star light, sleigh tracks, scorch; projected onto the real snow through the depth buffer
//   beams  : columns of light, fire or soot
//   novas  : expanding dome shells
// Telegraphs run on simulation time (they stand still in a hitstop, like the attack they announce), everything else on fx time.
import * as THREE from 'three';
import { depthUniforms } from '../render/depth.js';

const MAX_BALL = 10, MAX_MARK = 44, MAX_BEAM = 8, MAX_NOVA = 5;
const TAU = Math.PI * 2;

// hot / body: linear HDR colours of the fire, smoke: how much soot is left, life: seconds, rise: metres (x radius) it climbs
const KIND = {
  gift:     { hot: [6.0, 3.5, 1.3], body: [3.7, 1.0, 0.14], smoke: 0.75, tint: [0.10, 0.085, 0.08], life: 1.45, rise: 0.55, flash: [1.0, 0.62, 0.28], light: 60 },
  coal:     { hot: [4.4, 1.8, 0.42], body: [2.9, 0.46, 0.04], smoke: 1.0,  tint: [0.05, 0.042, 0.04], life: 1.7,  rise: 0.75, flash: [1.0, 0.42, 0.14], light: 60 },
  ember:    { hot: [4.6, 2.1, 0.6], body: [2.9, 0.62, 0.07],  smoke: 0.35, tint: [0.07, 0.055, 0.05], life: 0.85, rise: 0.6,  flash: [1.0, 0.48, 0.16], light: 36 },
  ornament: { hot: [7.0, 5.4, 3.0], body: [3.4, 1.7, 0.45],  smoke: 0.2,  tint: [0.22, 0.20, 0.17],  life: 0.6,  rise: 0.25, flash: [1.0, 0.76, 0.42], light: 36 },
  holy:     { hot: [7.5, 6.4, 4.4], body: [3.6, 2.3, 0.95],  smoke: 0.12, tint: [0.42, 0.40, 0.36],  life: 0.95, rise: 0.4,  flash: [1.0, 0.86, 0.60], light: 60 },
  soot:     { hot: [0.5, 0.16, 0.03], body: [0.22, 0.05, 0.01], smoke: 1.15, tint: [0.022, 0.018, 0.017], life: 1.15, rise: 0.35, flash: null, light: 0 },
  ghost:    { hot: [2.2, 3.3, 5.0], body: [0.45, 0.85, 1.9], smoke: 0.35, tint: [0.32, 0.38, 0.50],  life: 1.0,  rise: 0.4,  flash: [0.45, 0.65, 1.0], light: 34 },
};
for (const k in KIND) { const f = KIND[k].flash; KIND[k].hex = f ? new THREE.Color(f[0], f[1], f[2]) : null; }
const M = { CRACKS: 0, SHADOW: 1, STAR: 2, TRACKS: 3, SCORCH: 4, GLOW: 5, RING: 6 };

// ---------------------------------------------------------------- a small tiling 3D noise: R = billows (cauliflower), G = soft noise
function makeNoise3D(n = 40) {
  const data = new Uint8Array(n * n * n * 2);
  let s = 9176263;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  const cells = (c) => { const a = new Float32Array(c * c * c * 3); for (let i = 0; i < a.length; i++) a[i] = rnd(); return { c, a }; };
  const A = cells(4), B = cells(8);
  const lat = (c) => { const a = new Float32Array(c * c * c); for (let i = 0; i < a.length; i++) a[i] = rnd(); return { c, a }; };
  const L1 = lat(5), L2 = lat(10);
  const worley = ({ c, a }, x, y, z) => {
    x *= c; y *= c; z *= c;
    const ix = x | 0, iy = y | 0, iz = z | 0;
    let best = 9;
    for (let k = -1; k <= 1; k++) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const cx = ix + i, cy = iy + j, cz = iz + k;
      const q = ((((cz + c) % c) * c + ((cy + c) % c)) * c + ((cx + c) % c)) * 3;
      const dx = cx + a[q] - x, dy = cy + a[q + 1] - y, dz = cz + a[q + 2] - z, d = dx * dx + dy * dy + dz * dz;
      if (d < best) best = d;
    }
    return Math.max(0, 1 - Math.sqrt(best));
  };
  const value = ({ c, a }, x, y, z) => {
    x *= c; y *= c; z *= c;
    const ix = x | 0, iy = y | 0, iz = z | 0;
    let fx = x - ix, fy = y - iy, fz = z - iz;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
    const g = (i, j, k) => a[(((iz + k) % c) * c + ((iy + j) % c)) * c + ((ix + i) % c)];
    const l = (p, q, t) => p + (q - p) * t;
    return l(l(l(g(0, 0, 0), g(1, 0, 0), fx), l(g(0, 1, 0), g(1, 1, 0), fx), fy), l(l(g(0, 0, 1), g(1, 0, 1), fx), l(g(0, 1, 1), g(1, 1, 1), fx), fy), fz);
  };
  let o = 0;
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, w = z / n;
    data[o++] = Math.min(255, (worley(A, u, v, w) * 0.66 + worley(B, u, v, w) * 0.34) * 300);
    data[o++] = (value(L1, u, v, w) * 0.65 + value(L2, u, v, w) * 0.35) * 255;
  }
  const t = new THREE.Data3DTexture(data, n, n, n);
  t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType;
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
  t.unpackAlignment = 1; t.needsUpdate = true;
  return t;
}

// ---------------------------------------------------------------- shared GLSL
const COMMON = /* glsl */`
precision highp float; precision highp sampler3D;
uniform sampler3D uNoise; uniform highp sampler2D tDepth; uniform float uTime; uniform vec2 uRes; uniform vec3 uMoon;
vec3 camFwd(){ return -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); }
// distance along the view ray to the nearest solid thing
float sceneT(vec3 rd){ return texture(tDepth, gl_FragCoord.xy / uRes).r / max(1e-3, dot(rd, camFwd())); }
#define TAU 6.2831853
float h11(float p){ return fract(sin(p * 127.1) * 43758.5453); }
vec2 h22(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
`;

// ---------------------------------------------------------------- fireballs
const BALL_VS = /* glsl */`
attribute vec4 iA; attribute vec4 iB; attribute vec4 iHot; attribute vec4 iBody; attribute vec4 iTint;
flat varying vec4 vA; flat varying vec4 vB; flat varying vec4 vHot; flat varying vec4 vBody; flat varying vec4 vTint; varying vec3 vW;
void main(){
  vA = iA; vB = iB; vHot = iHot; vBody = iBody; vTint = iTint;
  float R = iA.w * 1.5;
  vec3 to = iA.xyz - cameraPosition; float d = max(length(to), .001); vec3 f = to / d;
  vec3 r = normalize(cross(f, vec3(0., 1., 0.)) + vec3(1e-4, 0., 0.)), u = cross(r, f);
  if (d > R * 1.35){                                               // seen from outside: a card that just covers the ball
    float dq = max(d - R, .4), h = R / sqrt(d * d - R * R) * dq * 1.02;
    vW = cameraPosition + f * dq + (r * position.x + u * position.y) * h;
  } else {                                                         // the lens is in it: cover the whole picture
    mat3 V = transpose(mat3(viewMatrix));
    vW = cameraPosition + (V[0] * position.x * 2.6 + V[1] * position.y * 1.35 - V[2]) * .35;
  }
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`;
const BALL_FS = /* glsl */`
flat varying vec4 vA; flat varying vec4 vB; flat varying vec4 vHot; flat varying vec4 vBody; flat varying vec4 vTint; varying vec3 vW;
uniform int uSteps; uniform vec4 uKnight;
// vB: x = seconds, y = 0..1 of life, z = seed, w = rise
float dens(vec3 p, float front, float erode, out vec2 n){
  vec3 q = p * .34 + vec3(vB.z, vB.z * 1.7 - vB.x * .12, vB.z * .6);
  n = texture(uNoise, q).rg;
  n.r = mix(n.r, texture(uNoise, q * 2.6 + .37).r, .34);
  float len = length(p * vec3(1., 1.08, 1.)) * (1. + (n.g - .5) * .52);               // big lumps, never a ball
  return (front - len + (n.r - .55) * .85 - erode * (1.05 - n.r * .55)) * 5.5;
}
void main(){
  vec3 rd = normalize(vW - cameraPosition), ro = (cameraPosition - vA.xyz) / vA.w;
  float R = 1.5, b = dot(ro, rd), c = dot(ro, ro) - R * R, h = b * b - c;
  if (h < 0.) discard;
  h = sqrt(h);
  float t0 = max(-b - h, .02), t1 = min(-b + h, sceneT(rd) / vA.w);
  if (t1 <= t0) discard;
  float t = vB.x, a = vB.y;
  float front = min(1., sqrt(t / .10)) * 1.02 + a * .18;
  float erode = smoothstep(.16, 1., a) * 1.5;
  float cool = exp(-t * vBody.w), fade = 1. - smoothstep(.55, 1., a);
  float jit = ign(gl_FragCoord.xy), dt = max(.105, (t1 - t0) / float(uSteps) * .62), tt = t0 + dt * jit;
  vec3 kv = uKnight.xyz - cameraPosition; float kd = dot(kv, rd); kv -= rd * kd;      // the player always sees himself: the fire is thin between the lens and him
  float veil = mix(1., .10 + .90 * smoothstep(.50, 1.50, length(vec2(length(kv.xz) / .66, kv.y / 1.10))), uKnight.w * step(.5, kd));
  vec3 acc = vec3(0.); float T = 1.;
  for (int i = 0; i < uSteps; i++){
    if (tt > t1) break;
    vec3 p = ro + rd * tt;
    p.y -= vB.w * a; p.y *= 1. - .18 * a;                         // climbs and stretches
    vec2 n; float d = dens(p, front, erode, n);
    if (d <= .01){ jit = fract(jit + .618); tt += max(dt * (.34 + .42 * jit), -d * (.085 + .045 * jit)); continue; }
    float edge = smoothstep(0., dt * 1.2, t1 - tt), thin = mix(veil, 1., smoothstep(kd - .3, kd + .5, tt * vA.w)); tt += dt;
    d = min(d, 1.) * thin * smoothstep(.5, 2.8, tt * vA.w);               // never blind the player: fire dissolves close to the lens
    float len = length(p);
    float pocket = smoothstep(.72, .22, n.r);                      // the creases between the billows hold the heat
    float temp = cool * (1.38 - len * .72) * (.52 + .85 * pocket) + pocket * exp(-t * vBody.w * .42) * .55 - .10 - a * .30;
    temp = clamp(temp, 0., 1.35);
    vec3 fire = vBody.rgb * (temp * temp * 1.7) + vHot.rgb * pow(smoothstep(.70, 1.30, temp), 2.);
    vec2 n2; float occ = clamp(dens(p + uMoon * .24, front, erode, n2) * .5, 0., 1.);
    vec3 smoke = vTint.rgb * (vec3(.10, .15, .27) + vec3(1.5, 1.85, 2.6) * (1. - occ) * (1. - occ) + vBody.rgb * exp(-t * vBody.w * .7) * 3.2 * pocket);
    float al = d * clamp(vTint.w * (1. - .35 * a) + temp * 1.1, 0., 1.) * fade * mix(.35, 1., edge);
    al = 1. - exp(-al * dt * 11.);
    acc += T * al * (smoke * min(vTint.w, 1.) + fire * vHot.w); T *= 1. - al;
    if (T < .03) break;
  }
  float al = 1. - T;
  if (al < .003) discard;
  gl_FragColor = vec4(acc, al * mix(.55, 1., clamp(vTint.w, 0., 1.)));
}`;

// The small buffer back over the full picture. Of the four nearest texels the ones at our own depth count, so silhouettes stay sharp.
const OVER_VS = 'uniform vec4 uRect; void main(){ gl_Position = vec4(mix(uRect.xy, uRect.zw, position.xy * .5 + .5), 0., 1.); }';
const OVER_FS = /* glsl */`
uniform sampler2D tBall; uniform vec2 uBall;
void main(){
  vec2 uv = gl_FragCoord.xy / uRes, px = uv * uBall - .5, b = floor(px), f = px - b; float z = max(texture(tDepth, uv).r, .05), W = 0.; vec4 sum = vec4(0.);
  for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++){
    vec2 o = vec2(i, j), q = (b + o + .5) / uBall, m = mix(1. - f, f, o); float w = m.x * m.y / (.03 + abs(texture(tDepth, q).r - z) / z) + 1e-5;
    sum += texture(tBall, q) * w; W += w;
  }
  gl_FragColor = sum / W;
}`;

// ---------------------------------------------------------------- marks on the ground
const MARK_VS = /* glsl */`
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC; attribute vec4 iD;
flat varying vec4 vA; flat varying vec4 vB; flat varying vec4 vC; flat varying vec4 vD; varying vec3 vW;
void main(){
  vA = iA; vB = iB; vC = iC; vD = iD;
  float c = cos(iB.x), s = sin(iB.x);
  vec3 p = vec3(position.x * iB.y, position.y * .85, position.z * iA.w);
  vW = iA.xyz + vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`;
const MARK_FS = /* glsl */`
flat varying vec4 vA; flat varying vec4 vB; flat varying vec4 vC; flat varying vec4 vD; varying vec3 vW;
// vA xyz centre, w half length | vB yaw, half width, kind, seed | vC progress, intensity, heat, age | vD colour, alpha
vec2 vor(vec2 x){
  vec2 n = floor(x), f = fract(x), mr = vec2(0.), mg = vec2(0.); float md = 8.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){ vec2 g = vec2(i, j), r = g + h22(n + g) - f; float d = dot(r, r); if (d < md){ md = d; mr = r; mg = g; } }
  md = 8.;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){ vec2 g = mg + vec2(i, j), r = g + h22(n + g) - f, e = r - mr; if (dot(e, e) > 1e-5) md = min(md, dot(.5 * (mr + r), normalize(e))); }
  return vec2(md, h11(dot(n + mg, vec2(7.1, 3.3))));
}
float speck(vec2 p){
  float a = texture(uNoise, vec3(mat2(.80, .60, -.60, .80) * p * .47, vB.w)).r, b = texture(uNoise, vec3(mat2(.55, -.83, .83, .55) * p * 1.13 + a * .35, vB.w + .5)).r;
  return smoothstep(.60, .82, a * .42 + b * .62);
}
vec3 heatRamp(float h){ return vec3(1., .20, .03) * smoothstep(0., .5, h) * 2.2 + vec3(1.6, 1.0, .35) * smoothstep(.45, 1.1, h) * 3.; }
void main(){
  vec3 rd = normalize(vW - cameraPosition);
  if (rd.y > -.004) discard;
  vec3 S = cameraPosition + rd * sceneT(rd), P = cameraPosition + rd * (cameraPosition.y - vA.y - .14) / -rd.y, d = P - vA.xyz;
  float up = 1. - smoothstep(.10, .22, abs(S.y - P.y));             // something stands here: leave it alone
  float c = cos(vB.x), s = sin(vB.x);
  vec3 L = vec3(c * d.x - s * d.z, 0., s * d.x + c * d.z);
  int k = int(vB.z + .5);
  if (k == 5){ up = 1. - smoothstep(.06, .34, abs(S.y - P.y)); L.xz = S.xz - vA.xz; }
  if (up <= 0. || abs(L.x) > vB.y || abs(L.z) > vA.w) discard;
  float R = vA.w, pr = vC.x, I = vC.y, heat = vC.z;
  vec2 q = L.xz / R; float r = length(q);
  vec2 n = texture(uNoise, vec3(P.xz * .11, vB.w)).rg, nf = texture(uNoise, vec3(P.xz * .43, vB.w + .4)).rg;
  vec3 col = vec3(0.); float a = 0.;
  if (k == 0){                                                     // fissures run outward from the centre, fork, and never close
    float K = 9., th = atan(q.y, q.x) / TAU + .5, front = pr * 1.03, best = 9., w = 0., tip = 0.;
    vec2 j = vec2(texture(uNoise, vec3(P.xz * .16, vB.w * .7)).g - .5, texture(uNoise, vec3(P.xz * .62, vB.w * .3)).g - .5);
    float jag = j.x * .62 * smoothstep(.0, .5, r) + j.y * .20;
    float ci = floor(th * K);
    for (int i = -1; i <= 1; i++){
      float id = mod(ci + float(i), K), h1 = h11(id + vB.w * 3.1), h2 = h11(id * 1.7 + vB.w * 5.3), len = .62 + .42 * h1;
      float ce = (ci + float(i) + .5 + (h2 - .5) * .7) / K, off = (th - ce) * TAU * max(r, .02) + jag * .55;
      float wm = .030 * smoothstep(len, len * .25, r) + .003, dm = abs(off) / wm;
      if (r < min(len, front) && dm < best){ best = dm; w = wm; tip = smoothstep(front - .16, front, r); }
      for (int b = 0; b < 2; b++){
        float hb = h11(id * 3.3 + float(b) * 7.7 + vB.w), rb = .16 + .50 * hb, sg = b == 0 ? 1. : -1., run = r - rb;
        if (run < 0.) continue;
        float db = abs(off - sg * run * (.62 + .5 * h1)) / (.018 * smoothstep(.42, .0, run) + .0028);
        if (run < .44 && r < front && db < best){ best = db; tip = smoothstep(front - .16, front, r); }
      }
    }
    float aa = fwidth(best) + .15, line = 1. - smoothstep(1., 1. + aa, best), deep = 1. - smoothstep(.0, .62, best), halo = exp(-best * best * .02) * step(best, 8.9);
    float zone = smoothstep(front, front * .72, r + (n.g - .5) * .30) * smoothstep(1., .82, r);
    float hh = heat * (1. - .45 * r + tip * .8);
    col = vec3(.006, .009, .018) * line + (vD.rgb * 1.5 * deep + heatRamp(hh) * deep * smoothstep(.45, 1., hh) * .7) * hh * I + vD.rgb * halo * hh * hh * I * .10;
    a = clamp(line * .92 + zone * .42 + halo * .20 * hh, 0., 1.) * vD.a; col *= vD.a;
  } else if (k == 1){                                              // shadow of something falling
    float e = r / max(pr, .02) + (n.g - .5) * mix(.30, .08, pr) + (nf.g - .5) * .12;
    float body = smoothstep(1.02, mix(.0, .66, pr * pr), e);
    float hot = speck(P.xz); hot = smoothstep(.55, 1., hot) * smoothstep(1.0, .55, e) * smoothstep(.80, 1., pr) * .6;
    a = body * mix(.35, .92, pr) * vD.a; col = vec3(.004, .006, .012) * a + vD.rgb * hot * I * 1.1;
  } else if (k == 2){                                              // star light lying on the snow
    float g = .5 + .9 * nf.g, sc = max(pr, .02); vec2 z = q / sc; z.y *= .82; float zr = length(z);
    vec2 d2 = vec2(z.x + z.y, z.x - z.y) * .7071;
    float ray = exp(-abs(z.x) * 34. * (.25 + zr)) + exp(-abs(z.y) * 34. * (.25 + zr)) + .55 * exp(-abs(d2.x) * 60. * (.3 + zr)) + .55 * exp(-abs(d2.y) * 60. * (.3 + zr));
    float dust = speck(P.xz) * smoothstep(1.05, .15, zr);
    float v = (ray * smoothstep(1.02, .12, zr) + .22 * pow(max(0., 1. - zr), 1.6) + dust * .55) * g;
    col = vD.rgb * v * I; a = min(.55, v * .45) * vD.a;
  } else if (k == 3){                                              // two burning runner tracks, z runs along the charge
    float hw = vB.y, z = (L.z / R) * .5 + .5, head = pr * 1.02;
    float on = smoothstep(head + .002, head - .01, z) * smoothstep(0., .03, z) * smoothstep(1., .985, z), behind = (head - z) * R * 2.;
    float x = abs(L.x) - hw * .58 + (n.g - .5) * .10;
    float w = .075 + .05 * nf.g, core = exp(-pow(abs(x / w), 2.)), wide = exp(-pow(abs(x / (w * 4.5)), 2.));
    float hz = fract(L.z / 1.35) - .5, foot = mod(floor(L.z / 1.35), 2.) * 2. - 1.;
    vec2 hv = vec2(L.x - foot * .26, hz * 1.35) / vec2(.15, .21); float hoof = exp(-dot(hv, hv) * 1.6) * (1. - .8 * exp(-dot(hv + vec2(0., .5), hv + vec2(0., .5)) * 5.));
    float hh = heat * (.45 + .75 * exp(-behind * .22)) * (.6 + .7 * nf.r), v = max(core, hoof * .9);
    col = (heatRamp(hh) * v + vD.rgb * wide * hh * .5) * on * I; a = on * (v * .7 + wide * .35) * vD.a;
    float pre = exp(-pow(abs(x / .05), 2.)) * smoothstep(.45, .7, nf.r) * (1. - on) * smoothstep(0., .05, z) * smoothstep(1., .95, z);
    col += vD.rgb * pre * .30 * I * heat;
  } else if (k == 4){                                              // scorch: burnt hole, wet rim, embers dying in it
    float e = r + (n.r - .5) * .42 + (nf.g - .5) * .20, hole = smoothstep(.92, .30, e), wet = smoothstep(1., .72, e) * (1. - hole);
    float fine = texture(uNoise, vec3(P.xz * 1.35, vB.w + .7)).r, grit = texture(uNoise, vec3(P.xz * 3.1, vB.w)).r;
    float em = smoothstep(.56, .80, fine * .62 + grit * .38 + .16 * (n.g - .5)) * smoothstep(.92, .35, e) + .8 * exp(-pow(abs((e - .68) / .05), 2.)) * smoothstep(.45, .8, grit);
    float fl = .8 + .2 * sin(uTime * 5. + n.g * 40.);
    col = vec3(.012, .011, .013) * hole + vec3(.05, .07, .11) * wet * .5 + heatRamp(em * heat * fl * .85) * em * heat * I * .55;
    a = (hole * .86 + wet * .42) * vD.a;
    col *= vD.a;
  } else if (k == 5){                                              // the light an explosion throws on the snow
    float v = pow(max(0., 1. - r), 2.2); col = vD.rgb * v * I * (.75 + .5 * nf.g); a = min(.55, v * I * .22);
  } else {                                                         // pressure ring
    float w = .16 * (1.15 - pr) + .03, e = r - pr * .94 + (n.g - .5) * .16, v = exp(-pow(abs(e / w), 2.)) * smoothstep(.30, .75, nf.r + .15);
    col = vD.rgb * v * I * .55; a = v * .30 * vD.a * (1. - pr);
  }
  gl_FragColor = vec4(col * up, clamp(a, 0., 1.) * up);
}`;

// ---------------------------------------------------------------- columns
const BEAM_VS = /* glsl */`
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC;
flat varying vec4 vB; flat varying vec4 vC; varying vec2 vU; varying vec3 vW; varying float vH;
void main(){
  vB = iB; vC = iC; vU = vec2(position.x, uv.y);
  vec3 base = iA.xyz, to = base - cameraPosition; to.y = 0.; vec3 r = normalize(vec3(-to.z, 0., to.x) + vec3(1e-4, 0., 0.));
  float flare = iB.z > 1.5 ? 1. + 1.6 * uv.y * uv.y : 1. + .35 * (1. - uv.y);
  vW = base + r * position.x * iA.w * 2.4 * flare + vec3(0., uv.y * iB.x, 0.); vH = uv.y * iB.x;
  gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.);
}`;
const BEAM_FS = /* glsl */`
flat varying vec4 vB; flat varying vec4 vC; varying vec2 vU; varying vec3 vW; varying float vH;
// vB height, 0..1 age, kind (0 light, 1 fire, 2 soot), seed | vC colour, intensity
void main(){
  vec3 rd = vW - cameraPosition; float t = length(rd); rd /= t;
  float soft = clamp((sceneT(rd) - t) / .8, 0., 1.); if (soft <= 0.) discard;
  float a = vB.y, x = vU.x, y = vU.y, win = 1. - x * x, foot = smoothstep(0., .035, y - .020 * x * x); win *= win; float env = smoothstep(0., .08, a) * (1. - smoothstep(.45, 1., a));
  if (vB.z < .5){
    float thin = mix(.55, .10, smoothstep(.2, 1., a)), core = exp(-pow(abs(x / (thin * .30)), 2.)), halo = exp(-pow(abs(x / (thin * 1.15)), 2.));
    float st = texture(uNoise, vec3(x * 1.3 + vB.w, vH * .025 - uTime * .22, vB.w)).g;
    float v = (core * 1.7 + halo * (.28 + .5 * st)) * env * (1. - .75 * y) * soft * win;
    gl_FragColor = vec4(vC.rgb * v * vC.w, v * .12);
  } else {
    float sp = vB.z < 1.5 ? 1.15 : .75;
    vec2 n = texture(uNoise, vec3(x * .42 + vB.w, vH * .085 - uTime * sp, vB.w * 3. + uTime * .12)).rg;
    n.r = mix(n.r, texture(uNoise, vec3(x * 1.1 - vB.w, vH * .24 - uTime * sp * 1.9, vB.w)).r, .42);
    float body = (1. - abs(x + (n.g - .5) * .55) * 1.55) + (n.r - .55) * 1.25 - (1. - env) * 1.1 - y * .35;
    float d = smoothstep(.02, .42, body) * soft * foot * min(1., win * 2.2) * smoothstep(1., .7, y);
    if (vB.z < 1.5){ float T = clamp(body * 1.25 - y * .55 - a * .5, 0., 1.3); gl_FragColor = vec4((vC.rgb * T * T * 1.7 + vec3(7., 4.2, 1.5) * smoothstep(.7, 1.25, T)) * d * vC.w, d * .55); }
    else { float e = smoothstep(.62, .92, 1. - n.r) * smoothstep(.45, .0, y) * (1. - a); gl_FragColor = vec4((vec3(.006, .006, .008) + vec3(.022, .030, .052) * smoothstep(.55, .95, n.r) + vC.rgb * e * 1.1) * d, d * .97); }
  }
}`;

// ---------------------------------------------------------------- waves: a low torn wall of fire racing outwards
const NOVA_VS = /* glsl */`
attribute vec4 iA; attribute vec4 iB; attribute vec4 iC;
flat varying vec4 vB; flat varying vec4 vC; varying vec3 vW; varying vec3 vN;
void main(){ vB = iB; vC = iC; vN = position; vW = iA.xyz + position * iA.w * vec3(1., .72, 1.); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.); }`;
const NOVA_FS = /* glsl */`
flat varying vec4 vB; flat varying vec4 vC; varying vec3 vW; varying vec3 vN;
void main(){
  if (vW.y < 0.) discard;
  vec3 rd = vW - cameraPosition; float t = length(rd); rd /= t; float gap = sceneT(rd) - t; if (gap < 0.) discard;
  float f = clamp(1. - abs(dot(normalize(vN * vec3(1., 1.39, 1.) + vec3(0., 1e-4, 0.)), rd)), 0., 1.), a = vB.x, big = clamp(vB.y * .1, .55, 1.5);
  vec2 dir = vN.xz / max(length(vN.xz), 1e-3);
  float n = texture(uNoise, vec3(dir * 1.7, vB.z + a * .35)).r, n2 = texture(uNoise, vec3(dir * 4.6, vB.z + vW.y * .30 - a * 1.1)).r;
  float y = vW.y / (big * (.16 + 1.5 * smoothstep(.34, .78, n * .7 + n2 * .3)));                 // tongues of different height
  float torn = smoothstep(.30 + a * .34, .66 + a * .26, n2 * .62 + n * .38);
  float touch = exp(-gap * 3.4) * smoothstep(.25, .7, n2), low = exp(-vW.y * 4.5);
  float v = (exp(-y * y * 1.5) * torn * (.42 + .75 * f) + (touch * .55 + low * .45) * (.2 + torn)) * exp(-y * .7) * pow(max(1. - a, 0.), 1.6) * smoothstep(.8, 3., t);
  gl_FragColor = vec4(vC.rgb * v * vC.w * .62, min(.9, v) * vB.w);
}`;

export default function create(G) {
  const noise = makeNoise3D();
  const moon = new THREE.Vector3(-0.45, 0.62, -0.64).normalize();
  const shared = {
    uNoise: { value: noise }, tDepth: depthUniforms.tDepth, uRes: depthUniforms.uRes, uTime: { value: 0 }, uMoon: { value: moon }, uSteps: { value: 18 }, uKnight: { value: new THREE.Vector4(0, 1, 0, 0) },
  };

  // ---- one instanced mesh per family; attributes are plain float arrays we rewrite while something is alive
  function family(geo, max, attrs, vs, fs, opts, scene = G.scene, uniforms = shared) {
    const g = new THREE.InstancedBufferGeometry();
    g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
    const a = {};
    for (const n of attrs) { a[n] = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a[n]); }
    g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const mat = new THREE.ShaderMaterial({
      uniforms, vertexShader: 'precision highp float;\n' + vs, fragmentShader: COMMON + fs, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor, ...opts,
    });
    mat.name = 'magic';
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.name = 'fx-magic';
    mesh.castShadow = mesh.receiveShadow = false;
    scene.add(mesh);
    return { g, a, mesh, names: attrs, set(name, i, x, y, z, w) { const t = a[name].array; i *= 4; t[i] = x; t[i + 1] = y; t[i + 2] = z; t[i + 3] = w; },
      done(n) { mesh.visible = n > 0; if (g.instanceCount === 0 && n === 0) return; g.instanceCount = n; for (const k of attrs) { a[k].clearUpdateRanges(); a[k].addUpdateRange(0, n * 4); a[k].needsUpdate = true; } } };
  }
  const marks = family(new THREE.BoxGeometry(2, 2, 2), MAX_MARK, ['iA', 'iB', 'iC', 'iD'], MARK_VS, MARK_FS, { side: THREE.BackSide, depthTest: false });
  const beams = family(new THREE.PlaneGeometry(2, 1, 1, 8), MAX_BEAM, ['iA', 'iB', 'iC'], BEAM_VS, BEAM_FS, { side: THREE.DoubleSide });
  const novas = family(new THREE.SphereGeometry(1, 72, 18, 0, TAU, 0, Math.PI / 2), MAX_NOVA, ['iA', 'iB', 'iC'], NOVA_VS, NOVA_FS, { side: THREE.DoubleSide });
  // fireballs: own little scene, own little buffer
  const ballScene = new THREE.Scene(), ballRes = { value: new THREE.Vector2(864, 486) };
  const balls = family(new THREE.PlaneGeometry(2, 2), MAX_BALL, ['iA', 'iB', 'iHot', 'iBody', 'iTint'], BALL_VS, BALL_FS, { side: THREE.DoubleSide, depthTest: false }, ballScene, { ...shared, uRes: ballRes });
  const rt = new THREE.WebGLRenderTarget(864, 486, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false });
  const over = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    name: 'magic-over', uniforms: { ...shared, tBall: { value: rt.texture }, uBall: ballRes, uRect: { value: new THREE.Vector4(-1, -1, 1, 1) } },
    vertexShader: OVER_VS, fragmentShader: COMMON + OVER_FS, transparent: true, depthTest: false, depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  }));
  over.frustumCulled = false; over.matrixAutoUpdate = false; over.visible = false; over.name = 'fx-magic'; G.scene.add(over);
  (G.warm ||= []).push({ scene: ballScene, camera: G.camera, target: rt });          // its shader is built behind the loading screen, not with the first bomb
  marks.mesh.renderOrder = 2; novas.mesh.renderOrder = 11; beams.mesh.renderOrder = 12; over.renderOrder = 13;

  // ---- pools
  const mk = (n, f) => Array.from({ length: n }, f);
  const B = mk(MAX_BALL, () => ({ on: false, x: 0, y: 0, z: 0, r: 1, t: 0, life: 1, seed: 0, k: KIND.gift, delay: 0 }));
  const D = mk(MAX_MARK, () => ({ on: false, k: 0, x: 0, y: 0, z: 0, hw: 1, hl: 1, yaw: 0, seed: 0, t: 0, dur: 1, stay: 0.3, r: 1, g: 1, b: 1, a: 1, I: 1, sim: false, follow: null, cut: 0, id: 0, prog: 0 }));
  const C = mk(MAX_BEAM, () => ({ on: false, x: 0, y: 0, z: 0, r: 1, h: 10, t: 0, dur: 1, k: 0, seed: 0, cr: 1, cg: 1, cb: 1, I: 1, follow: null, delay: 0 }));
  const N = mk(MAX_NOVA, () => ({ on: false, x: 0, y: 0, z: 0, r: 5, t: 0, dur: 1, seed: 0, cr: 1, cg: 1, cb: 1, I: 1, op: 0, delay: 0 }));
  const gathers = mk(4, () => ({ on: false, fn: null, x: 0, y: 0, z: 0, t: 0, dur: 1, r: 4, kind: 'ember', acc: 0, end: null }));
  const take = (pool) => { let o = null; for (const p of pool) { if (!p.on) return p; if (!o || p.t / (p.life || p.dur) > o.t / (o.life || o.dur)) o = p; } return o; };
  const takeMark = (weak) => { for (const p of D) if (!p.on) return p; let o = null; for (const p of D) if ((p.k === M.SCORCH || p.k === M.GLOW || p.k === M.RING) && (!o || p.t > o.t)) o = p; return o || (weak ? null : D[0]); };
  let seedN = 0; const seed = () => (seedN = (seedN + 0.6180339) % 1) * 7.31 + 0.13;
  const _v = new THREE.Vector3();
  const xyz = (p, out = _v) => (typeof p === 'function' ? xyz(p(), out) : !p ? out.set(0, 0, 0) : Array.isArray(p) ? out.set(p[0], p[1] || 0, p[2]) : out.set(p.x, p.y || 0, p.z));

  // ---- neighbours; all optional
  let P = null, SPR = {};
  import('./particles.js').then((m) => { P = m.P; SPR = m.SPR || {}; }).catch(() => {});
  const burst = (n, spec) => { if (!P) return; try { P.burst(Math.max(1, Math.round(n)), spec); } catch (e) { G.report?.('fx/magic', e); P = null; } };
  let qn = 1, steps = 18;

  function mark(k, x, y, z, hw, hl, o = {}) {
    const m = takeMark(o.weak); if (!m) return null;
    m.on = true; m.k = k; m.x = x; m.y = y; m.z = z; m.hw = hw; m.hl = hl; m.yaw = o.yaw || 0; m.seed = seed(); m.t = 0; m.dur = o.dur ?? 1; m.stay = o.stay ?? 0.3;
    const c = o.color || [1, 0.42, 0.12]; m.r = c[0]; m.g = c[1]; m.b = c[2]; m.a = o.alpha ?? 1; m.I = o.I ?? 1; m.sim = !!o.sim; m.follow = o.follow || null; m.cut = 0; m.prog = 0; m.id++;
    return m;
  }
  function handle(m, dur) {
    if (!m) return { set() {}, cancel() {}, get done() { return true; }, get progress() { return 1; } };
    const id = m.id, alive = () => m.on && m.id === id;
    return { set(p) { if (alive()) { xyz(p); m.x = _v.x; m.z = _v.z; } }, cancel() { if (alive() && !m.cut) m.cut = 1e-4; }, get done() { return !alive() || m.t >= dur; }, get progress() { return alive() ? Math.min(1, m.t / dur) : 1; } };
  }

  const api = {
    /** A blast. r = damage radius; the fire front gets there after 0.10 s. */
    explode(pos, o = {}, kind) {
      if (typeof o === 'number') o = { r: o, kind: kind || 'gift' }; else if (typeof o === 'string') o = { kind: o };
      const K = KIND[o.kind] || KIND.gift, r = o.r ?? 3, pw = o.power ?? 1; xyz(pos); const x = _v.x, y = Math.max(_v.y, r * 0.22), z = _v.z;
      const b = take(B); b.on = true; b.x = x; b.y = y; b.z = z; b.r = r * 0.98; b.t = 0; b.life = K.life * (o.long ?? 1) * (0.85 + 0.05 * r); b.seed = seed(); b.k = K; b.delay = 0;
      if (K.flash) {
        const c = K.flash, near = y < r * 1.2;
        if (near) mark(M.GLOW, x, 0, z, r * 3.4, r * 3.4, { dur: 0.55, stay: 0, color: c, I: 2.6 * pw, weak: true });
        G.lights?.flash?.(_v.set(x, y + r * 0.35, z), K.hex, K.light * pw * r * 0.5, 0.32, r * 6);
      }
      if (y < r * 0.9 && o.kind !== 'soot') {
        mark(M.RING, x, 0, z, r * 2.1, r * 2.1, { dur: 0.42, stay: 0, color: K.flash || [0.3, 0.3, 0.35], I: 1.1 * pw, weak: true });
        if (o.scorch !== false && o.kind !== 'ornament' && o.kind !== 'holy' && o.kind !== 'ghost') api.scorch([x, 0, z], r * 0.8, o.scorchLife ?? 16);
        G.snow?.stamp?.(x, z, r * 0.62, 0.16);
        if (o.kind === 'gift' || o.kind === 'coal') {
          G.soot?.smolder?.([x, 0.15, z], 4.5, r * 0.32, 0.55);
          G.breakables?.debris?.('coal', _v.set(x, y, z), { n: o.kind === 'coal' ? 9 : 5, power: 5.5, up: 1.3, spread: r * 0.2, size: 0.9, heat: 1 });
          if (o.kind === 'gift') G.breakables?.debris?.('candy', _v.set(x, y, z), { n: 6, power: 6, up: 1.4, spread: r * 0.2, size: 0.8 });
        }
      }
      const p = [x, y, z], up = [0, 1, 0];
      if (o.kind === 'soot') {
        burst(26 * pw, { pos: p, spread: r * 0.45, dir: up, cone: 2.4, speed: [2, 7], life: [0.5, 1.1], size: [0.03, 0.07], sizeEnd: 0.01, color: 0xff7a22, colorEnd: 0x5a1004, glow: 5, gravity: -1.2, drag: 2.2, turb: 0.6, sprite: SPR.EMBER, add: 1, floor: null });
      } else if (o.kind === 'holy' || o.kind === 'ghost') {
        const c = o.kind === 'holy' ? [2.6, 2.1, 1.2] : [0.9, 1.4, 2.6];
        burst(46 * pw, { pos: p, spread: r * 0.3, speed: [3, 13], cone: Math.PI, dir: up, life: [0.4, 1.0], size: [0.05, 0.12], sizeEnd: 0, color: c, glow: 2.4, gravity: 1.5, drag: 3.2, sprite: SPR.STAR ?? SPR.SPARK, add: 1, stretch: 0.02 });
      } else {
        burst(54 * pw, { pos: p, spread: r * 0.15, dir: up, cone: 1.45, speed: [r * 2.4, r * 6.5], life: [0.35, 0.95], size: [0.022, 0.05], sizeEnd: 0.008, color: [3.2, 1.5, 0.5], colorEnd: [1.4, 0.2, 0.02], glow: 2.4, gravity: 13, drag: 1.5, sprite: SPR.SPARK, add: 1, stretch: 0.035, floor: 0.02, bounce: 0.35 });
        burst(34 * pw, { pos: p, spread: r * 0.5, dir: up, cone: 1.1, speed: [1, 6], life: [0.9, 2.3], size: [0.022, 0.055], sizeEnd: 0.008, color: 0xff8a32, colorEnd: 0x7a1505, glow: 4, gravity: -0.9, drag: 1.3, turb: 1.1, sprite: SPR.EMBER, add: 1, floor: null });
        if (o.kind === 'gift' || !o.kind) {
          burst(26 * pw, { pos: p, spread: r * 0.2, dir: up, cone: 1.2, speed: [4, 11], life: [1.6, 3.2], size: [0.10, 0.26], sizeEnd: [0.08, 0.2], color: 0x8a1a1c, colorEnd: 0x3a0c0c, gravity: 5.5, drag: 2.4, turb: 0.8, spin: [-9, 9], sprite: SPR.PAPER, mode: 'tumble', lit: 1, floor: 0.03, bounce: 0 });
          burst(12 * pw, { pos: p, spread: r * 0.2, dir: up, cone: 1.2, speed: [4, 10], life: [1.8, 3.4], size: [0.08, 0.2], color: 0xb5853a, colorEnd: 0x5a3c14, gravity: 5, drag: 2.6, turb: 0.9, spin: [-9, 9], sprite: SPR.PAPER, mode: 'tumble', lit: 1, floor: 0.03, bounce: 0 });
        } else if (o.kind === 'ornament') {
          burst(34 * pw, { pos: p, spread: r * 0.12, dir: up, cone: 1.5, speed: [5, 13], life: [0.8, 1.8], size: [0.05, 0.14], color: 0xd9b46a, colorEnd: 0x6a4a1e, glow: 1.4, gravity: 15, drag: 0.9, spin: [-20, 20], sprite: SPR.SHARD, mode: 'tumble', lit: 1, floor: 0.02, bounce: 0.35 });
        } else if (o.kind === 'coal') {
          burst(24 * pw, { pos: p, spread: r * 0.2, dir: up, cone: 1.2, speed: [5, 12], life: [1.2, 2.4], size: [0.08, 0.2], color: 0x1a1412, colorEnd: 0x120e0c, gravity: 16, drag: 0.5, spin: [-14, 14], sprite: SPR.CHUNK, lit: 1, floor: 0.04, bounce: 0.3 });
        }
      }
    },

    /** Ground tell. Full size exactly at dur (sim time). */
    telegraph(pos, r = 3, dur = 1, o = {}) {
      if (typeof o === 'string') o = { kind: o };
      xyz(pos);
      if ((o.kind === 'cracks' || !o.kind) && !o.follow && !o.own && G.decals?.tell) {
        const id = G.decals.tell({ x: _v.x, z: _v.z, r, time: dur }), t0 = G.time;
        return { set() {}, cancel() { G.decals.untell?.(id); }, get done() { return G.time - t0 >= dur; }, get progress() { return Math.min(1, (G.time - t0) / dur); } };
      }
      const k = o.kind === 'shadow' ? M.SHADOW : o.kind === 'star' ? M.STAR : M.CRACKS;
      const color = o.color || (k === M.STAR ? [2.2, 1.6, 0.75] : k === M.SHADOW ? [1.5, 0.35, 0.08] : [1.5, 0.36, 0.07]);
      const m = mark(k, _v.x, o.y ?? 0, _v.z, r, r, { dur, stay: o.stay ?? (k === M.CRACKS ? 1.6 : 0.22), color, sim: true, I: o.I ?? 1, follow: o.follow });
      return handle(m, dur);
    },
    /** Two burning runner tracks racing from a to b. */
    telegraphLine(a, b, width = 3, dur = 1, o = {}) {
      xyz(a); const ax = _v.x, az = _v.z; xyz(b); const dx = _v.x - ax, dz = _v.z - az, L = Math.hypot(dx, dz) || 1;
      const m = mark(M.TRACKS, ax + dx / 2, 0, az + dz / 2, width / 2, L / 2, { yaw: Math.atan2(dx, dz), dur, stay: o.stay ?? 2.6, color: o.color || [1.5, 0.36, 0.07], sim: true, I: o.I ?? 1 });
      return handle(m, dur);
    },
    tracksStay(a, b, width = 3, life = 5) { return api.telegraphLine(a, b, width, 0.05, { stay: life }); },
    scorch(pos, r = 2, life = 16) {
      xyz(pos); const x = _v.x, z = _v.z, stain = !!G.decals?.stamp;
      if (stain) G.decals.stamp('scorch', x, z, { size: r * 1.8 });
      mark(M.SCORCH, x, 0, z, r, r, { dur: stain ? Math.min(life, 9) : life, stay: 0, I: 1, alpha: stain ? 0.55 : 1, weak: true });
    },
    /** A pool of light on the snow, no real lamp needed. */
    glow(pos, r = 5, dur = 0.5, color = [1, 0.6, 0.25], I = 1.5) { xyz(pos); mark(M.GLOW, _v.x, 0, _v.z, r, r, { dur, stay: 0, color, I, weak: true }); },

    pillar(pos, o = {}) {
      const c = take(C), k = o.kind === 'fire' ? 1 : o.kind === 'soot' ? 2 : 0; xyz(pos);
      c.on = true; c.follow = typeof pos === 'function' ? pos : null; c.x = _v.x; c.y = _v.y; c.z = _v.z; c.r = o.r ?? 1; c.h = o.h ?? 14; c.t = 0; c.dur = o.dur ?? 0.8; c.k = k; c.seed = seed(); c.delay = o.delay || 0; c.I = o.I ?? 1;
      const col = o.color || (k === 0 ? [3.2, 2.5, 1.35] : [3.6, 0.95, 0.12]); c.cr = col[0]; c.cg = col[1]; c.cb = col[2];
      if (k === 0) api.glow([c.x, 0, c.z], c.r * 5, c.dur, [1, 0.8, 0.45], 1.6 * c.I);
    },

    nova(pos, o = {}) {
      const n = take(N), k = o.kind || 'fire'; xyz(pos);
      n.on = true; n.x = _v.x; n.y = 0; n.z = _v.z; n.r = o.r ?? 9;          // a wave runs along the ground, wherever the blast was
      n.t = 0; n.dur = o.dur ?? 0.6; n.seed = seed(); n.delay = o.delay || 0; n.I = o.I ?? 1;
      const c = k === 'gold' ? [2.6, 1.9, 0.9] : k === 'ghost' ? [0.7, 1.2, 2.4] : k === 'soot' ? [0.02, 0.02, 0.025] : [3.4, 0.95, 0.16]; n.cr = c[0]; n.cg = c[1]; n.cb = c[2]; n.op = k === 'soot' ? 0.95 : 0.25;
    },

    /** Embers, soot or light sucked into a point: a charge-up. pos may be a function. */
    gather(pos, dur = 1, o = {}) {
      const g = take(gathers); g.on = true; g.fn = typeof pos === 'function' ? pos : null; xyz(pos); g.x = _v.x; g.y = _v.y; g.z = _v.z; g.t = 0; g.dur = dur; g.r = o.r ?? 4; g.kind = o.kind || 'ember'; g.acc = 0; g.end = o.end || null;
      return { cancel() { g.on = false; g.end = null; } };
    },

    /** Phase 2: he eats the coal. The blast lands exactly at dur. */
    ignite(pos, dur = 1.6, o = {}) {
      const r = o.r ?? 7; xyz(pos); const m = mark(M.CRACKS, _v.x, 0, _v.z, r, r, { dur, stay: 6, color: [1.6, 0.4, 0.07], sim: false, I: 1.15 });
      if (m && typeof pos === 'function') m.follow = pos;
      return api.gather(pos, dur, { r: r * 0.9, kind: 'ember', end: (x, y, z) => { api.nova([x, y, z], { r: r * 2, dur: 0.75, kind: 'fire', I: 1.2 }); api.pillar([x, 0, z], { kind: 'fire', r: 1.7, h: 17, dur: 1.5 }); api.explode([x, y, z], { kind: 'coal', r: r * 0.62, power: 1.5, scorch: false }); api.scorch([x, 0, z], r * 0.55, 40); } });
    },

    /** Everything off at once (fight restarts). */
    clear() { for (const pool of [B, D, C, N, gathers]) for (const p of pool) { p.on = false; p.follow = null; p.fn = null; p.end = null; } flush(); },
  };

  function flush() {
    let n = 0;
    for (const b of B) if (b.on && b.delay <= 0) {
      const a = b.t / b.life, K = b.k, i = n++;
      balls.set('iA', i, b.x, b.y, b.z, b.r); balls.set('iB', i, b.t, a, b.seed, K.rise);
      balls.set('iHot', i, K.hot[0], K.hot[1], K.hot[2], 1); balls.set('iBody', i, K.body[0], K.body[1], K.body[2], 4.6 / Math.sqrt(K.life)); balls.set('iTint', i, K.tint[0], K.tint[1], K.tint[2], K.smoke);
    }
    shared.uSteps.value = n > 3 ? Math.round(steps * 0.6) : n > 1 ? Math.round(steps * 0.8) : steps;   // several blasts at once share the budget
    balls.done(n); n = 0;
    for (const m of D) if (m.on) {
      const i = n++, u = m.dur > 0 ? Math.min(1, m.t / m.dur) : 1, over = m.t - m.dur;
      let pr = u, I = m.I, heat = 1, al = m.a;
      if (m.k === M.CRACKS || m.k === M.TRACKS) {
        pr = m.k === M.TRACKS ? u : 1 - (1 - u) * (1 - u) * (0.6 + 0.4 * (1 - u));
        const pulse = 0.88 + 0.12 * Math.sin(m.t * (9 + u * 26));
        heat = over < 0 ? (0.42 + 0.58 * u * u) * pulse : Math.max(0, 1 - over / m.stay); if (over >= 0) heat *= heat;
        I *= over < 0 ? 0.55 + 0.75 * u * u : 1 + 2.2 * Math.exp(-over * 9);
        if (over > 0) al *= Math.min(1, 2.2 * (1 - over / m.stay));
      } else if (m.k === M.SHADOW) { pr = 0.28 + 0.72 * u * u * (1.6 - 0.6 * u); I *= 0.35 + u * u * 1.4; if (over > 0) al *= 1 - over / m.stay, I *= 1 - over / m.stay; }
      else if (m.k === M.STAR) { pr = 1 - (1 - u) ** 2; I *= 0.35 + 0.65 * u * u + (over > 0 ? 2.5 * Math.exp(-over * 14) : 0); if (over > 0) { const f = 1 - over / m.stay; al *= f; I *= f; } }
      else if (m.k === M.SCORCH) { heat = Math.exp(-m.t * 0.42) * 1.15; al = Math.min(1, m.t * 9) * Math.min(1, (m.dur - m.t) / 4) * 0.9; pr = 1; }
      else if (m.k === M.GLOW) { I *= (1 - u) * (1 - u) * Math.min(1, m.t * 40 + 0.3); }
      else if (m.k === M.RING) { pr = 1 - (1 - u) ** 3; I *= (1 - u) ** 1.5; }
      if (m.cut) { const f = Math.max(0, 1 - m.cut / 0.18); al *= f; I *= f; }
      marks.set('iA', i, m.x, m.y, m.z, m.hl); marks.set('iB', i, m.yaw, m.hw, m.k, m.seed); marks.set('iC', i, pr, I, heat, m.t); marks.set('iD', i, m.r, m.g, m.b, al);
    }
    marks.done(n); n = 0;
    for (const c of C) if (c.on && c.delay <= 0) { const i = n++; beams.set('iA', i, c.x, c.y, c.z, c.r); beams.set('iB', i, c.h, c.t / c.dur, c.k, c.seed); beams.set('iC', i, c.cr, c.cg, c.cb, c.I); }
    beams.done(n); n = 0;
    for (const v of N) if (v.on && v.delay <= 0) { const i = n++, u = v.t / v.dur; novas.set('iA', i, v.x, v.y, v.z, v.r * (1 - (1 - u) ** 2.4) + 0.2); novas.set('iB', i, u, v.r, v.seed, v.op); novas.set('iC', i, v.cr, v.cg, v.cb, v.I); }
    novas.done(n);
  }

  // after the camera has moved: march the balls small, and frame them on the screen
  const _c = new THREE.Vector3(), _old = new THREE.Color();
  function drawBalls() {
    const R = G.renderer, cam = G.camera; over.visible = false;
    if (!R || !balls.mesh.visible) return;
    cam.updateMatrixWorld(); const P0 = cam.projectionMatrix.elements, q = over.material.uniforms.uRect.value; let x0 = 1, y0 = 1, x1 = -1, y1 = -1;
    for (const b of B) if (b.on) {
      const r = b.r * 1.5; _c.set(b.x, b.y, b.z).applyMatrix4(cam.matrixWorldInverse); const zb = r - _c.z; if (zb < 0) continue;
      if (_c.length() < r * 1.36) { x0 = y0 = -1; x1 = y1 = 1; break; }
      const zf = Math.max(0.2, -_c.z - r), e = (v, k) => (v * k) / (v > 0 ? zf : zb), g = (v, k) => (v * k) / (v < 0 ? zf : zb);
      x0 = Math.min(x0, g(_c.x - r, P0[0])); x1 = Math.max(x1, e(_c.x + r, P0[0])); y0 = Math.min(y0, g(_c.y - r, P0[5])); y1 = Math.max(y1, e(_c.y + r, P0[5]));
    }
    x0 = Math.max(-1, x0); y0 = Math.max(-1, y0); x1 = Math.min(1, x1); y1 = Math.min(1, y1); if (x1 <= x0 || y1 <= y0) return;
    q.set(x0, y0, x1, y1); over.visible = true;
    const me = G.player?.pos; if (me) shared.uKnight.value.set(me.x, me.y + 0.95, me.z, 1); else shared.uKnight.value.w = 0;
    const was = R.getRenderTarget(), ac = R.autoClear, al = R.getClearAlpha(); R.getClearColor(_old);
    R.autoClear = true; R.setClearColor(0x000000, 0); R.setRenderTarget(rt); R.render(ballScene, cam);
    R.setRenderTarget(was); R.autoClear = ac; R.setClearColor(_old, al);
  }

  const gp = [0, 0, 0], gd = [0, 0, 0];
  function runGather(g, dt) {
    g.t += dt; if (g.fn) { xyz(g.fn); g.x = _v.x; g.y = _v.y; g.z = _v.z; }
    const left = g.dur - g.t;
    if (left <= 0) { g.on = false; const e = g.end; g.end = null; if (e) e(g.x, g.y, g.z); return; }
    g.acc += dt * (40 + 110 * (g.t / g.dur)) * qn;
    while (g.acc >= 1) {
      g.acc -= 1; const life = Math.min(left + 0.05, 0.35 + Math.random() * 0.5), an = Math.random() * TAU, el = Math.random() * 1.5 - 0.25, R = g.r * (0.55 + Math.random() * 0.45), ce = Math.cos(el);
      const ox = Math.cos(an) * ce * R, oy = Math.max(0.05 - g.y, Math.sin(el) * R), oz = Math.sin(an) * ce * R, v = 1 / life, sw = 0.55 * v;
      gp[0] = g.x + ox; gp[1] = g.y + oy; gp[2] = g.z + oz; gd[0] = -ox * v - oz * sw * 0.4; gd[1] = -oy * v; gd[2] = -oz * v + ox * sw * 0.4;
      const soot = g.kind === 'soot', gold = g.kind === 'light' || g.kind === 'gold' || g.kind === 'holy';
      burst(1, { pos: gp, dir: [0, 1, 0], cone: 0, speed: 0, vel: gd, life, size: soot ? 0.5 : 0.06, sizeEnd: soot ? 0.12 : 0.025, color: soot ? 0x15110f : gold ? [2.4, 1.8, 0.9] : [3, 0.95, 0.16], glow: soot ? 1 : 2.2, alpha: soot ? 0.6 : 1, fadeIn: 0.3, fadeOut: 0.12, gravity: 0, drag: 0, sprite: soot ? SPR.SMOKE : SPR.SPARK, add: soot ? 0 : 1, stretch: soot ? 0 : 0.05, floor: null });
    }
  }

  const setQuality = (q) => { steps = q === 'low' ? 11 : q === 'medium' ? 16 : 21; const w = q === 'low' ? 512 : q === 'medium' ? 672 : 864, h = Math.round(w * 9 / 16); if (rt.width !== w) { rt.setSize(w, h); ballRes.value.set(w, h); } qn = q === 'low' ? 0.5 : q === 'medium' ? 0.75 : 1; };
  G.bus?.on?.('quality', (e) => setQuality(e?.level ?? G.quality));

  return Object.assign(api, {
    init() { setQuality(G.quality); },
    late() { drawBalls(); },
    update(dt) {
      const fx = G.paused ? 0 : dt > 0 ? dt : Math.min(G.rdt || 0, 0.05);
      shared.uTime.value = (shared.uTime.value + fx) % 1000;
      for (const g of gathers) if (g.on) runGather(g, fx);
      for (const b of B) if (b.on) { if (b.delay > 0) b.delay -= fx; else if ((b.t += fx) >= b.life) b.on = false; }
      for (const c of C) if (c.on) { if (c.delay > 0) c.delay -= fx; else if ((c.t += fx) >= c.dur) c.on = false; if (c.follow) { xyz(c.follow); c.x = _v.x; c.y = _v.y; c.z = _v.z; } }
      for (const n of N) if (n.on) { if (n.delay > 0) n.delay -= fx; else if ((n.t += fx) >= n.dur) n.on = false; }
      for (const m of D) if (m.on) {
        const d = m.sim ? dt : fx; m.t += d; if (m.cut) { m.cut += fx; if (m.cut > 0.18) { m.on = false; continue; } }
        if (m.follow && m.t < m.dur) { xyz(m.follow); m.x = _v.x; m.z = _v.z; }
        if (m.t >= m.dur + m.stay) { m.on = false; m.follow = null; }
      }
      flush();
    },
    reset() { api.clear(); },
  });
}
