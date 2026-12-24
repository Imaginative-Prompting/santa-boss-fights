// What you see THROUGH the lit panes of the workshop-cathedral: a warm room with real depth, frost on the glass,
// tally marks scratched into the frost, and elves standing at the sill. Owner: elves.
// One draw call for all windows. Every elf is a drawing made of distance fields, posed by 3 texels of a data texture.
import * as THREE from 'three';
import './heightfog.js';          // the shared air: must have rewritten the fog chunks before this material is built

export const TEXELS = 3;          // per elf: [x,y,lean,turn] [pitch,sway,armL,elbowL] [armR,elbowR,light,open]
export const PER_WINDOW = 3;

/** Tiling noise made once: R = soft clouds, G = frost needles, B = fine grain, A = big blotches. */
function makeNoise(n = 128) {
  let s = 1234567;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const lattice = (p) => { const a = new Float32Array(p * p); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; };
  const layer = (p) => {
    const g = lattice(p);
    return (x, y) => {
      const fx = x * p, fy = y * p, ix = Math.floor(fx), iy = Math.floor(fy);
      let u = fx - ix, v = fy - iy; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      const x0 = ix % p, x1 = (ix + 1) % p, y0 = (iy % p) * p, y1 = ((iy + 1) % p) * p;
      const a = g[y0 + x0] + (g[y0 + x1] - g[y0 + x0]) * u, b = g[y1 + x0] + (g[y1 + x1] - g[y1 + x0]) * u;
      return a + (b - a) * v;
    };
  };
  const L = [4, 8, 16, 32, 64].map(layer), M = [6, 12, 24, 48].map(layer), big = layer(3);
  const data = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, o = (y * n + x) * 4;
    let c = 0, amp = 0.5; for (const f of L) { c += f(u, v) * amp; amp *= 0.5; }
    let r = 0; amp = 0.5; for (const f of M) { r += (1 - Math.abs(f(u, v) * 2 - 1)) * amp; amp *= 0.55; }
    data[o] = c * 262; data[o + 1] = Math.min(255, r * r * 235); data[o + 2] = rnd() * 255; data[o + 3] = big(u, v) * 255;
  }
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

const VERT = /* glsl */`
attribute vec3 iPos; attribute vec4 iSize; attribute vec4 iElf; attribute vec4 iState; attribute float iYaw;
varying vec2 vP; varying vec3 vRay;
flat varying vec4 fSize; flat varying vec4 fElf; flat varying vec4 fState;
#include <fog_pars_vertex>
void main() {
  float c = cos(iYaw), s = sin(iYaw);
  vec3 right = vec3(c, 0., -s), n = vec3(s, 0., c);
  vP = vec2(position.x * iSize.x, (position.y + .5) * iSize.y);
  vec3 w = iPos + right * vP.x + vec3(0., vP.y, 0.);
  vec3 v = w - cameraPosition;
  vRay = vec3(dot(v, right), v.y, dot(v, -n));
  fSize = iSize; fElf = iElf; fState = iState;
  vec4 mvPosition = viewMatrix * vec4(w, 1.);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FRAG = /* glsl */`
precision highp float;
uniform float uTime, uCoal, uMoonlit;
uniform sampler2D uPose, uNoise;
uniform vec3 uGold, uEmber;
varying vec2 vP; varying vec3 vRay;
flat varying vec4 fSize;   // w, h, arch share, seed
flat varying vec4 fElf;    // first texel row, how many, scale, spare
flat varying vec4 fState;  // light 0..1.6, tally marks, terror 0..1, dawn 0..1

#include <fog_pars_fragment>
float cap(vec2 p, vec2 a, vec2 b, float r1, float r2) {
  vec2 q = p - a, d = b - a; float h = clamp(dot(q, d) / dot(d, d), 0., 1.);
  return length(q - d * h) - mix(r1, r2, h);
}
float ell(vec2 p, vec2 r) { float k = length(p / r), m = length(p / (r * r)); return k * (k - 1.) / max(m, 1e-4); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }

// The room behind the glass: a box we look into, so it shifts as the camera moves.
vec3 room(vec2 p, vec2 par, vec4 size, vec3 tint, float light, float det) {
  float D = 3.4, hx = size.x * .5 + 1.2, lo = -1.0, hi = size.y + .5;
  float tx = abs(par.x) < 1e-3 ? 1e3 : ((par.x > 0. ? hx : -hx) - p.x) / par.x;
  float ty = abs(par.y) < 1e-3 ? 1e3 : ((par.y > 0. ? hi : lo) - p.y) / par.y;
  float t = min(D, min(tx, ty));
  vec3 q = vec3(p + par * t, t);
  float seed = size.w;
  // two hanging lamps and the glow of the forge below
  vec3 l1 = vec3((fract(seed * 7.13) - .5) * size.x, size.y * (.60 + .16 * fract(seed * 3.7)), 1.5);
  vec3 l2 = vec3((fract(seed * 5.71) - .5) * size.x * 1.7, size.y * (.40 + .12 * fract(seed * 9.1)), 2.7);
  float flick = .93 + .07 * sin(uTime * 7. + seed * 40.) * sin(uTime * 3.1 + seed * 11.);
  float a = .55 / (.5 + dot(q - l1, q - l1)) + .7 / (.7 + dot(q - l2, q - l2));
  float forge = exp(-max(q.y + .8, 0.) * .55) * (.7 + .3 * sin(uTime * 2.3 + seed * 20.) * sin(uTime * 5.7 + seed));
  float lum = (.34 + a * 1.25 + forge * .55) * flick;
  float shade = 1.;
  if (t >= D - .01) {            // back wall: shelves crowded with unfinished toys
    float row = q.y / .74, k = fract(row), id = floor(row);
    float cell = q.x / .27 + id * 3.7 + seed * 17., ci = floor(cell), cf = fract(cell);
    float hsh = fract(sin(ci * 12.9 + id * 78.2 + seed * 37.) * 43758.5), hgt = .22 + .52 * hsh;
    float toy = smoothstep(.02, .09, cf) * smoothstep(.98, .86, cf) * step(k, hgt * (1. - .45 * step(.6, fract(hsh * 7.)) * abs(cf - .5) * 2.));
    shade = mix(1., .58, toy); shade *= mix(1., .48, step(.93, k)); shade = mix(.80, shade, det);
  } else if (ty < tx) {          // ceiling beams, floor boards
    shade = par.y > 0. ? mix(.52, mix(.30, .62, smoothstep(.10, .24, abs(fract(q.z * 1.1 + .2) - .5))), det) : .6;
  } else shade = mix(.76, mix(.5, .85, smoothstep(.04, .08, abs(fract(q.y * .9) - .5))), det);
  vec3 col = tint * lum * shade;
  vec2 g1 = p + par * l1.z - l1.xy, g2 = p + par * l2.z - l2.xy;
  float b1 = dot(g1, g1), b2 = dot(g2, g2);
  col += tint * (exp(-b1 * 60.) * 5. + exp(-b1 * 7.) * .7) * flick + tint * (exp(-b2 * 90.) * 3.6 + exp(-b2 * 8.) * .55);
  return col * light;
}

// One elf, waist up. q: his own space, 1 unit = about his height. Returns distance; part: 0 cloth 1 skin 2 hat 3 held candle.
float elf(vec2 q, vec4 A, vec4 B, vec4 C, float who, out float part, out vec2 face, out vec2 flame) {
  float turn = A.w, pitch = B.x, sway = B.y;
  float body = cap(q, vec2(0., -.6), vec2(0., .26), .25, .13);
  body = smin(body, cap(q, vec2(-.13, .31), vec2(.13, .31), .068, .068), .06);
  float col = 1e3;                                                     // jagged collar
  for (int i = -2; i <= 2; i++) { float x = float(i) * .075; col = min(col, cap(q, vec2(x * .8, .43), vec2(x * 1.5, .335 + abs(x) * .25), .045, .008)); }
  body = min(body, col);
  vec2 s1 = vec2(.165, .32), e1 = s1 + .20 * vec2(sin(B.z), -cos(B.z)), h1 = e1 + .20 * vec2(sin(B.z + B.w), -cos(B.z + B.w));
  vec2 s2 = vec2(-.165, .32), e2 = s2 + .20 * vec2(-sin(C.x), -cos(C.x)), h2 = e2 + .20 * vec2(-sin(C.x + C.y), -cos(C.x + C.y));
  float arm = min(cap(q, s1, e1, .062, .05), cap(q, e1, h1, .055, .062));
  arm = min(arm, min(cap(q, s2, e2, .062, .05), cap(q, e2, h2, .055, .062)));
  float hand = min(length(q - h1 - (h1 - e1) * .18), length(q - h2 - (h2 - e2) * .18)) - .046;
  hand = min(hand, min(cap(q, h1, h1 + vec2(-.05, .035), .022, .016), cap(q, h2, h2 + vec2(.05, .035), .022, .016)));
  vec2 hc = vec2(turn * .035, .60 - pitch * .035), h = q - hc; face = h;
  float head = smin(ell(h, vec2(.168, .15)), ell(h - vec2(turn * .03, -.075), vec2(.10, .085)), .05);
  head = smin(head, length(h - vec2(turn * .172, -.022 - pitch * .03)) - .033, .035);                // nose shows in profile
  float back = 1. - .35 * max(turn, 0.), back2 = 1. - .35 * max(-turn, 0.), droop = .10 - .13 * pitch;
  head = min(head, cap(h, vec2(.135 - turn * .05, .0), vec2(.135 - turn * .05 + .215 * back, droop), .052, .005));
  head = min(head, cap(h, vec2(-.135 - turn * .05, .0), vec2(-.135 - turn * .05 - .215 * back2, droop), .052, .005));
  vec2 b0 = hc + vec2(-turn * .01, .105 - pitch * .015);
  vec2 p1 = b0 + vec2(sway * .06 + turn * .01, .19), p2 = p1 + vec2(sway * .15, .155 - abs(sway) * .05), p3 = p2 + vec2(sway * .19, .03 - abs(sway) * .13);
  float hat = min(cap(q, b0 + vec2(0., .02), p1, .135, .092), min(cap(q, p1, p2, .092, .048), cap(q, p2, p3, .048, .018)));
  float brim = cap(q, b0 + vec2(-.145, 0.), b0 + vec2(.145, 0.), .036, .036);
  hat = min(min(hat, brim), length(q - p3 - vec2(sway * .02, -.022)) - .036);
  flame = h2 + vec2(0., .20);
  float candle = C.z > .02 ? max(abs(q.x - h2.x) - .022, abs(q.y - h2.y - .07) - .075) : 1e3;
  float d = min(min(body, arm), min(head, min(hand, hat)));
  part = 0.; if (head <= d || hand <= d) part = 1.; if (hat <= d) part = 2.;
  if (candle < d) { d = candle; part = 3.; }
  return d;
}

void main() {
  float w = fSize.x, hgt = fSize.y, spring = hgt * (1. - fSize.z), seed = fSize.w;
  // pointed arch
  float ha = hgt - spring, cc = (ha * ha - w * w * .25) / w;
  float edge = vP.y > spring ? length(vec2(abs(vP.x) + cc, vP.y - spring)) - (w * .5 + cc) : abs(vP.x) - w * .5;
  if (edge > 0.) discard;
  float px = max(fwidth(vP.y), 1e-4);
  vec2 par = clamp(vRay.xy / max(vRay.z, .05), -2.2, 2.2);

  float light = fState.x, terror = fState.z;
  vec3 tint = mix(uGold, uEmber, uCoal * (1. - fState.w));
  float det = smoothstep(.050, .014, px);
  vec3 back = room(vP, par, fSize, tint, light, det);
  vec3 behind = tint * light;                                       // plain lamp light, without the shelves
  vec3 col = back;
  float halo = max(light, .15);

  int n = int(fElf.y + .5);
  for (int i = 0; i < ${PER_WINDOW}; i++) {
    if (i >= n) break;
    int row = int(fElf.x + .5) + i;
    vec4 A = texelFetch(uPose, ivec2(0, row), 0), B = texelFetch(uPose, ivec2(1, row), 0), C = texelFetch(uPose, ivec2(2, row), 0);
    float who = fract(seed * 13.7 + float(i) * .377), sc = fElf.z * (.92 + .16 * who), z = .40 - .12 * float(i);
    vec2 q = (vP + par * z - vec2(A.x, 0.)) / sc; q.y -= A.y;
    float c = cos(A.z), s = sin(A.z); q.y += .5; q = mat2(c, -s, s, c) * q; q.y -= .5;
    if (abs(q.x) > .85 || q.y > 1.32) continue;
    float part; vec2 f, fl;
    float d = elf(q, A, B, C, who, part, f, fl);
    float aa = px / sc, m = smoothstep(aa * .75, -aa * .75, d);
    vec2 toFlame = q - fl; float near = C.z * exp(-dot(toFlame, toFlame) * 9.);
    if (m > 0.) {
      vec3 cloth = who > .5 ? vec3(.20, .045, .05) : vec3(.035, .085, .065);
      vec3 alb = part < .5 ? cloth * .8 : part < 1.5 ? vec3(.40, .23, .16) : part < 2.5 ? cloth * 1.3 : vec3(.9, .78, .5);
      float up = clamp(.55 + f.y * 1.1, .2, 1.2);
      vec3 e = alb * vec3(.11, .16, .30) * uMoonlit * up;                                  // moonlight that reaches him through the pane
      e += behind * (.012 + .50 * exp(d * 60.)) * (part < 2.5 ? 1. : .4);                    // the lamp behind him bleeds round his edges
      e += alb * uGold * near * 2.6;                                                      // his own candle on his face
      vec2 ec = f - vec2(A.w * .085, .012 - B.x * .045);                                   // eyes: two small wet glints
      float ex = abs(ec.x) - .058 * (1. - .28 * abs(A.w)), er = length(vec2(ex, ec.y * mix(4., 1.35, clamp(C.w, 0., 1.)) - ex * sign(ec.x) * .0)) - .0175;
      float eye = smoothstep(aa, -aa, er) * step(.05, C.w) * step(part, 1.5) * (1. - smoothstep(.75, 1., abs(A.w)) * step(ec.x * A.w, 0.));
      e = mix(e, mix(vec3(.16, .19, .27), tint * 2.6, max(uCoal, terror)) + tint * near, eye);
      col = mix(col, e, m);
    }
    float fd = length(toFlame * vec2(1.9, 1.) - vec2(sin(uTime * 9. + who * 40.) * .008, 0.));
    col += uGold * C.z * (exp(-fd * fd * 900.) * 9. + exp(-fd * 16.) * .9);
  }

  // stained glass in the pointed top, leaded diamonds below
  float lead = 0.;
  if (vP.y > spring) {
    vec2 r = vec2(vP.x, vP.y - spring + w * .10); float ang = atan(r.x, r.y), rad = length(r);
    float k = ang * 3.5 / 1.5708 * 1.5, id = floor(k) + floor(rad / (w * .30)) * 3.;
    vec3 g = fract(id * .37 + seed) > .66 ? vec3(1., .16, .10) : fract(id * .37 + seed) > .33 ? vec3(1., .62, .20) : vec3(.20, .42, .34);
    col = mix(col, back * .25 + dot(back, vec3(.4, .4, .2)) * g * 1.5, .82);
    lead = max(smoothstep(.055, .03, abs(fract(k) - .5) < .5 ? min(fract(k), 1. - fract(k)) * rad : 1.), smoothstep(.05, .03, abs(fract(rad / (w * .30) + .5) - .5) * w * .30));
    lead = max(lead, smoothstep(.05, .03, abs(vP.y - spring)));
  } else {
    vec2 dg = vec2(vP.x + vP.y * .62, vP.x - vP.y * .62) / .46;
    vec2 l = abs(fract(dg) - .5); float ln = (.5 - max(l.x, l.y)) * .46 * .85;
    lead = smoothstep(.014 + px, .006, ln) * clamp(.011 / px, 0., .85);
  }
  col *= 1. - lead * .88 * (vP.y > spring ? clamp(.045 / px, .35, 1.) : 1.);

  // frost creeping in from the edges, and the marks the elves scratch into it
  vec4 nz = texture2D(uNoise, vP * .31 + seed), nf = texture2D(uNoise, vP * .9 + seed * 3.);
  float rim = -edge, low = vP.y;
  float fr = smoothstep(.34, 0., min(rim * 1.5, low * .75) - nz.r * .40 + .17) * (.55 + .45 * nf.g);
  float tally = fState.y;
  if (tally > .5) {
    vec2 t = (vP - vec2(w * .5 - 1.42, spring - 1.05)) / 1.9;            // high on the glass, above their heads, big enough to count from the ring
    float patchF = smoothstep(.12, -.10, max(abs(t.x - .28) - .40, abs(t.y - .16) - .26) + (nz.r - .5) * .16);
    fr = max(fr, patchF * 1.05);
    float mark = 1.;
    for (int i = 0; i < 4; i++) { if (float(i) + .5 > tally) break; float x = float(i) * .15 + .04; mark = min(mark, cap(t, vec2(x + .012 * sin(x * 60.), 0.), vec2(x + .02, .33), .021, .014)); }
    if (tally > 4.5) mark = min(mark, cap(t, vec2(-.06, .05), vec2(.62, .29), .022, .014));
    mark = mark * 1.9 - .006; fr *= smoothstep(-px, px, mark);
  }
  vec3 frost = vec3(.075, .115, .22) * uMoonlit * (.45 + .75 * nf.g) + behind * vec3(.34, .30, .26) * .55;
  col = mix(col, frost, clamp(fr, 0., 1.) * .80);
  // a little cold sky on the glass
  col += vec3(.006, .010, .022) * uMoonlit * (.4 + .6 * nz.a);
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

/**
 * windows: [{x,y,z,yaw,w,h,arch,tier}] bottom centre of each opening, world metres.
 * perWindow(i) -> how many elves stand there. pose: Float32Array(rows * TEXELS * 4), you write it, then call flush().
 */
export function createWindows(windows, counts, rows) {
  const n = windows.length, base = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index; geo.setAttribute('position', base.attributes.position);
  const pos = new Float32Array(n * 3), yaw = new Float32Array(n), size = new Float32Array(n * 4), elf = new Float32Array(n * 4), state = new Float32Array(n * 4);
  const box = new THREE.Box3(), v = new THREE.Vector3();
  let row = 0;
  windows.forEach((w, i) => {
    pos.set([w.x, w.y, w.z], i * 3); yaw[i] = w.yaw || 0;
    size.set([w.w, w.h, w.arch ?? 0.35, (i * 0.6180339 + 0.137) % 1], i * 4);
    elf.set([row, counts[i], Math.min(w.w / 1.02, w.h * 0.50), 0], i * 4); row += counts[i];
    state.set([1, 0, 0, 0], i * 4);
    box.expandByPoint(v.set(w.x - w.w, w.y, w.z - w.w)); box.expandByPoint(v.set(w.x + w.w, w.y + w.h, w.z + w.w));
  });
  geo.setAttribute('iPos', new THREE.InstancedBufferAttribute(pos, 3));
  geo.setAttribute('iYaw', new THREE.InstancedBufferAttribute(yaw, 1));
  geo.setAttribute('iSize', new THREE.InstancedBufferAttribute(size, 4));
  geo.setAttribute('iElf', new THREE.InstancedBufferAttribute(elf, 4));
  const stateAttr = new THREE.InstancedBufferAttribute(state, 4); stateAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iState', stateAttr);
  geo.instanceCount = n; geo.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); geo.boundingBox = box;

  const pose = new Float32Array(Math.max(1, rows) * TEXELS * 4);
  const tex = new THREE.DataTexture(pose, TEXELS, Math.max(1, rows), THREE.RGBAFormat, THREE.FloatType);
  tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
  const uniforms = {
    ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
    uTime: { value: 0 }, uCoal: { value: 0 }, uMoonlit: { value: 1 }, uPose: { value: tex }, uNoise: { value: makeNoise() },
    uGold: { value: new THREE.Color(1.95, 0.80, 0.175) }, uEmber: { value: new THREE.Color(1.55, 0.30, 0.035) },
  };
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, fog: true });
  mat.name = 'elf windows';
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'elf windows'; mesh.matrixAutoUpdate = false; mesh.castShadow = mesh.receiveShadow = false;
  return { mesh, uniforms, pose, state, scaleOf: (i) => elf[i * 4 + 2], flush() { tex.needsUpdate = true; stateAttr.needsUpdate = true; } };
}
