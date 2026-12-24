// OLD NICK: the camera's darkroom. The scene is drawn in linear HDR with MSAA into one big target; everything after that happens here:
// ambient occlusion, bloom, moon shafts, depth of field for the cutscenes, film curve, grade, frost on the lens, grain, dither.
// Dynamic resolution only moves the viewport inside that target, so a change of size never allocates and never hitches.
import * as THREE from 'three';

const VS = `precision highp float; in vec3 position; out vec2 v; void main(){ v = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
const HEAD = `precision highp float; precision highp sampler2D; in vec2 v; out vec4 o;
vec3 ok(vec3 c){ return (c.r >= 0. && c.g >= 0. && c.b >= 0. && c.r < 1e5 && c.g < 1e5 && c.b < 1e5) ? min(c, vec3(200.)) : vec3(0.); }
float lum(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float a=.5, r=0.; for(int i=0;i<4;i++){ r += a*vn(p); p = mat2(1.6,1.2,-1.2,1.6)*p + 3.1; a *= .5; } return r; }
`;
const DEPTH = `uniform sampler2D tDepth; uniform vec2 uS; uniform vec4 uCam; // near far tanX tanY
float linZ(vec2 u){ float d = texture(tDepth, u * uS).r; return uCam.x * uCam.y / (uCam.y - d * (uCam.y - uCam.x)); }
vec3 vpos(vec2 u){ float z = linZ(u); return vec3((u * 2. - 1.) * uCam.zw * z, -z); }
`;

// first step down: the bright parts, with Karis weights so one hot pixel cannot sparkle
const FS_PRE = HEAD + `uniform sampler2D t; uniform vec2 uS, px; uniform float thr;
vec3 S(vec2 d){ return min(ok(texture(t, min((v + d * px) * uS, uS - px * uS * .5)).rgb), vec3(60.)); }
vec3 K(vec3 a, vec3 b, vec3 c, vec3 d){ vec4 w = 1. / (1. + vec4(lum(a), lum(b), lum(c), lum(d))); return (a*w.x + b*w.y + c*w.z + d*w.w) / (w.x+w.y+w.z+w.w); }
void main(){ vec3 a=S(vec2(-2,2)),b=S(vec2(0,2)),c=S(vec2(2,2)),d=S(vec2(-2,0)),e=S(vec2(0)),f=S(vec2(2,0)),g=S(vec2(-2,-2)),h=S(vec2(0,-2)),i=S(vec2(2,-2)),j=S(vec2(-1,1)),k=S(vec2(1,1)),l=S(vec2(-1,-1)),m=S(vec2(1,-1));
vec3 r = K(j,k,l,m)*.5 + (K(a,b,d,e)+K(b,c,e,f)+K(d,e,g,h)+K(e,f,h,i))*.125;
float q = max(r.r, max(r.g, r.b)); r *= .05 + .95 * smoothstep(thr*.55, thr*1.7, q); o = vec4(max(r, 0.), 1.); }`;
const FS_DOWN = HEAD + `uniform sampler2D t; uniform vec2 px;
#define S(x,y) texture(t, v + vec2(x,y)*px).rgb
void main(){ vec3 r = S(0,0)*.125 + (S(-2,2)+S(2,2)+S(-2,-2)+S(2,-2))*.03125 + (S(0,2)+S(-2,0)+S(2,0)+S(0,-2))*.0625 + (S(-1,1)+S(1,1)+S(-1,-1)+S(1,-1))*.125; o = vec4(r, 1.); }`;
const FS_UP = HEAD + `uniform sampler2D t; uniform vec2 px; uniform float k;
#define S(x,y) texture(t, v + vec2(x,y)*px).rgb
void main(){ o = vec4((S(0,0)*4. + (S(-1,0)+S(1,0)+S(0,-1)+S(0,1))*2. + S(-1,-1)+S(1,-1)+S(-1,1)+S(1,1)) * .0625 * k, 1.); }`;

const FS_AO = HEAD + DEPTH + `uniform vec2 res; uniform float frame, radius;
void main(){ vec3 p = vpos(v); float z = -p.z; if (z > 70.) { o = vec4(1., z, 0., 1.); return; }
vec2 e = 1. / res; vec3 r = vpos(v+vec2(e.x,0.))-p, l = p-vpos(v-vec2(e.x,0.)), u = vpos(v+vec2(0.,e.y))-p, d = p-vpos(v-vec2(0.,e.y));
vec3 dx = abs(r.z) < abs(l.z) ? r : l, dy = abs(u.z) < abs(d.z) ? u : d; vec3 n = cross(dx, dy); float nl = length(n); if (!(nl > 1e-12)) { o = vec4(1., z, 0., 1.); return; } n /= nl;
float R = radius * (1. + z * .03), sr = R / (z * uCam.w) * .5, rot = ign(gl_FragCoord.xy) * 6.2832, occ = 0.; sr = min(sr, .22);
for (int i = 0; i < NS; i++) { float a = (float(i) + .5) / float(NS); a *= a * .7 + .3; float g = float(i) * 2.39996 + rot; vec2 s = v + vec2(cos(g) * res.y / res.x, sin(g)) * sr * a;
 if (any(lessThan(s, vec2(0.))) || any(greaterThan(s, vec2(1.)))) continue; vec3 w = vpos(s) - p; float vv = dot(w, w), vnn = dot(w, n) - .018 * (1. + z * .06); float f = max(1. - vv / (R * R), 0.); occ += f * f * max(vnn, 0.) / sqrt(vv + 1e-4); }
o = vec4(clamp(1. - occ / float(NS) * 2.7, 0., 1.), z, 0., 1.); }`;
const FS_AOB = HEAD + `uniform sampler2D t; uniform vec2 px; void main(){ vec2 c = texture(t, v).rg; float s = 0., w = 0.;
for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) { vec2 q = texture(t, v + (vec2(x, y) - .5) * px).rg; float k = exp(-abs(q.y - c.y) * 5. / (.2 + c.y * .08)); s += q.x * k; w += k; } o = vec4(mix(1., max(s / max(w, 1e-4), .22), smoothstep(3., 8., w)), c.y, 0., 1.); }`;

// moon shafts: open sky near the moon, smeared towards the eye in two passes
const FS_RAY0 = HEAD + `uniform sampler2D t, tDepth; uniform vec2 uS, sun, dir; uniform float asp; void main(){ float d = texture(tDepth, v * uS).r; vec2 q = (v - sun) * vec2(asp, 1.); float r = length(q); vec3 c = min(ok(texture(t, v * uS).rgb), vec3(4.)); o = vec4(d >= .99999 ? (c * .55 + .25) * exp(-r * r * 9.) : vec3(0.), 1.); }`;
const FS_RAY = HEAD + `uniform sampler2D t; uniform vec2 sun; uniform float len; void main(){ vec2 d = (sun - v) * len; vec3 c = vec3(0.); float j = ign(gl_FragCoord.xy), w = 0.; for (int i = 0; i < 12; i++) { float a = (float(i) + j) / 12.; float k = 1. - a * .55; c += texture(t, v + d * a).rgb * k; w += k; } o = vec4(c / w, 1.); }`;

const FS_DOF = HEAD + DEPTH + `uniform sampler2D t; uniform float foc, str; uniform vec2 res;
float coc(float z){ return clamp((1. - foc / z) * str, -1., 1.); }
void main(){ float c0 = abs(coc(linZ(v))); vec3 s = vec3(0.); float w = 0., rot = ign(gl_FragCoord.xy) * 6.2832;
for (int i = 0; i < 22; i++) { float r = sqrt((float(i) + .5) / 22.), a = float(i) * 2.39996 + rot; vec2 u = v + vec2(cos(a) * res.y / res.x, sin(a)) * r * .013; float c = abs(coc(linZ(u))); float k = smoothstep(r - .25, r + .05, max(c, c0 * .6)) + .001; vec3 q = min(ok(texture(t, u * uS).rgb), vec3(24.)); s += q * k; w += k; } o = vec4(s / w, 1.); }`;

const FS_FROST = HEAD + `uniform sampler2D t; void main(){ float c = texture(t, v).r, n = fbm(v * vec2(14., 8.)), m = fbm(v * vec2(90., 50.)); float s = smoothstep(.985, 1., h21(floor(v * vec2(1100., 620.)))); o = vec4(clamp(c * (.72 + m * .5) + s * .4 * n + (m - .5) * .22, 0., 1.), n, 0., 1.); }`;

const FS_OUT = HEAD + `uniform sampler2D t, tB, tAO, tR, tF, tD; uniform vec2 uS, res; uniform vec3 rayC, slope, power, shTint, hiTint, hitC; uniform vec4 shock[3];
uniform float asp, time, exposure, bloom, sat, vig, grain, chroma, frost, fade, sharp, aoK, dofK, foc, desat, hit, lift; uniform vec4 uCam;
vec3 S(vec2 u){ return ok(texture(t, clamp(u, vec2(.0005), vec2(.9995)) * uS).rgb); }
vec3 curve(vec3 x){ vec3 a = x*x, b = a*a; return 15.5*b*a - 40.14*b*x + 31.96*b - 6.868*a*x + .4298*a + .1191*x - .00232; }
vec3 film(vec3 c){ c = mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104) * c;
 c = clamp((log2(max(c, 1e-10)) + 12.47393) / 16.5, 0., 1.); c = curve(c);
 c = pow(max(c * slope + lift, 0.), power); float l = lum(c); c = mix(vec3(l), c, sat); c += shTint * (1. - smoothstep(0., .45, l)) * (.25 + l) + hiTint * smoothstep(.35, 1., l);
 return mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116) * c; }
void main(){ vec2 u = v, q = v - .5; float r2 = dot(q * vec2(asp, 1.), q * vec2(asp, 1.)); float ring = 0.;
 for (int i = 0; i < 3; i++) { vec4 s = shock[i]; if (s.w > .001) { vec2 d = (v - s.xy) * vec2(asp, 1.); float l = length(d), rq = (l - s.z) * 9., k = exp(-rq * rq) * s.w; u -= d / max(l, .01) / vec2(asp, 1.) * k * .035; ring += k; } }
 vec4 fr = vec4(0.); float fm = 0.; if (frost > .003) { fr = texture(tF, v); vec2 a = abs(q) * 2.; float e = max(a.x, a.y) * .55 + length(q * vec2(1.25, 1.1)) * .75; fm = smoothstep(1.2 - frost * .62, 1.32 - frost * .28, e + (fr.g - .5) * .42 + fr.r * .1); u += (fr.r - .35) * fm * .012 * normalize(q + 1e-4); }
 vec3 c; float ca = chroma * (.4 + r2 * 3.) + ring * .006;
 if (ca > .0004) { vec2 d = q * ca; c = vec3(S(u + d).r, S(u).g, S(u - d).b); } else c = S(u);
 if (sharp > .01) { vec2 e = 1. / res; vec3 a = S(u + vec2(0., -e.y)), b = S(u + vec2(0., e.y)), l = S(u - vec2(e.x, 0.)), r = S(u + vec2(e.x, 0.)); vec3 mn = min(c, min(min(a, b), min(l, r))), mx = max(c, max(max(a, b), max(l, r))); vec3 w = sqrt(clamp(min(mn, 2. - min(mx, vec3(2.))) / max(mx, 1e-4), 0., 1.)) * -mix(.0, .19, sharp); c = max((c + (a + b + l + r) * w) / (1. + 4. * w), 0.); }
 vec2 ao = texture(tAO, u).rg; if (!(ao.x >= 0. && ao.x <= 1.)) ao.x = 1.;
 if (dofK > .003) { float k = smoothstep(.12, .6, abs(clamp((1. - foc / max(ao.y, .01)) * dofK, -1., 1.))); c = mix(c, texture(tD, u).rgb, k); }
 float A = mix(1., ao.x, aoK * (1. - .55 * smoothstep(.15, 1.4, lum(c)))); c *= mix(vec3(A * A * .6 + A * .4), vec3(A), vec3(.0, .15, .4));
 vec3 b = texture(tB, u).rgb; c += b * bloom; c += texture(tR, u).rgb * rayC;
 c *= exposure; c *= 1. - vig * smoothstep(.12, 1.05, r2);
 if (hit > .002) c = mix(c, c * hitC + hitC * .02, hit * smoothstep(.02, .75, r2 + .05));
 if (fm > 0.) { float w = fm * (.16 + fr.r * .75 + fr.g * .1); c = mix(c, c * .5 + vec3(.40, .56, .72) * (.05 + lum(c) * .3 + .34 * fr.r), clamp(w * 1.2, 0., .94)); }
 c = film(c); if (desat > .001) { float l = lum(c); vec3 g = mix(vec3(l), c, smoothstep(.02, .3, c.r - max(c.g, c.b))); c = mix(c, g, desat); }
 float n = h21(gl_FragCoord.xy * .37 + fract(time * 7.13) * 91.7) - .5, l = lum(c); c += n * grain * (1. - l * .7);
 c *= 1. - fade; c += (ign(gl_FragCoord.xy + 5.588 * mod(floor(time * 60.), 64.)) - .5) / 255.; o = vec4(clamp(c, 0., 1.), 1.); }`;

// The grade of every part of the night. slope/power per channel work on the film curve; tints are added to shadows and highlights.
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const BASE = { exposure: 1.04, bloom: 0.11, thr: 1.0, sat: 1.36, vig: 0.66, grain: 0.03, chroma: 0.0006, ray: 0.5, ao: 1, desat: 0, lift: -0.012, slope: V3(1.06, 1.06, 1.05), power: V3(1.52, 1.45, 1.42), sh: V3(-0.014, 0.004, 0.012), hi: V3(0.018, 0.006, -0.012) };
const LOOKS = {
  title: { exposure: 1.08, vig: 0.72, bloom: 0.14 },
  phase1: {},
  phase2: { exposure: 1.06, sat: 1.32, slope: V3(1.0, 1.05, 1.11), power: V3(1.56, 1.49, 1.39), sh: V3(-0.016, 0.004, 0.03), bloom: 0.13 },
  phase3: { exposure: 0.98, sat: 1.3, slope: V3(1.04, 1.04, 1.07), power: V3(1.6, 1.5, 1.4), sh: V3(-0.02, 0.0, 0.034), hi: V3(0.03, 0.008, -0.016), bloom: 0.13, vig: 0.78 },
  death: { exposure: 1.18, sat: 1.15, desat: 0.72, vig: 0.8, bloom: 0.1, chroma: 0.0016, power: V3(1.56, 1.58, 1.54) },
  victory: { exposure: 0.98, sat: 1.36, slope: V3(1.09, 1.04, 0.99), power: V3(1.56, 1.6, 1.58), sh: V3(-0.004, 0.0, 0.02), hi: V3(0.04, 0.018, -0.018), bloom: 0.13, vig: 0.55, ray: 0.7 },
};

// window frost: ferns of ice that grow from the rim of the glass towards the middle, side needles at sixty degrees, like the real thing
function frostFerns(w = 1024, h = 576) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
  let sd = 9; const R = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  // a plume: a curved spine whose close-set needles lean forward and shrink towards the tip, denser on one side
  const plume = (x, y, a, len, wd, dep) => {
    const st = 2.6, n = Math.max(4, Math.round(len / st)), bend = (R() - 0.5) * 0.03, side = R() < 0.5 ? 1 : -1; let next = 10 + R() * 14;
    for (let i = 0; i < n; i++) {
      const k = 1 - i / n, body = Math.sin(Math.min(1, (i / n) * 3.2) * 1.57); a += bend + (R() - 0.5) * 0.06; const nx = x + Math.cos(a) * st, ny = y + Math.sin(a) * st;
      g.strokeStyle = `rgba(255,0,0,${0.1 + 0.3 * k})`; g.lineWidth = Math.max(0.5, wd * k); g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke(); x = nx; y = ny;
      g.lineWidth = 0.7;
      for (const s of [1, -1]) { const l = len * (dep ? 0.2 : 0.13) * (0.25 + 0.75 * k) * body * (0.45 + R() * 0.8) * (s === side ? 1.25 : 0.8), an = a + s * (0.62 + R() * 0.32); g.strokeStyle = `rgba(255,0,0,${(0.09 + R() * 0.17) * (0.4 + 0.6 * k)})`; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(an) * l * 0.55, y + Math.sin(an) * l * 0.55, x + Math.cos(an - s * 0.3) * l, y + Math.sin(an - s * 0.3) * l); g.stroke(); }
      if (dep < 2 && --next <= 0) { next = 7 + R() * 16; plume(x, y, a + (R() < 0.62 ? side : -side) * (0.5 + R() * 0.45), len * (0.26 + 0.34 * k) * (0.6 + R() * 0.6), wd * 0.6, dep + 1); }
    }
  };
  for (let i = 0; i < 40; i++) { const u = ((i + R()) / 40) * 2 * (w + h); let x, y, a; if (u < w) { x = u; y = -6; a = 1.57; } else if (u < w + h) { x = w + 6; y = u - w; a = 3.14; } else if (u < 2 * w + h) { x = u - w - h; y = h + 6; a = -1.57; } else { x = -6; y = u - 2 * w - h; a = 0; } const cx = Math.abs(x / w - 0.5) * 2, cy = Math.abs(y / h - 0.5) * 2; plume(x, y, a + (R() - 0.5) * 1.5, (80 + R() * 170) * (0.5 + 0.7 * cx * cy), 2.2, 0); }
  const t = new THREE.CanvasTexture(c); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; return t;
}

/** a first guess at what this computer can do, from the name of its graphics card; the controller takes it from there */
export function guessCard(renderer) {
  let n = ''; try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); n = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* some browsers keep it secret */ }
  const r = (tier, scale, samples) => ({ name: n, tier, scale, samples });
  if (/swiftshader|llvmpipe|software|basic render/i.test(n)) return r('low', 0.5, 0);
  if (/RTX|GTX 1[06]|Radeon RX|RX \d{4}|Arc.*A\d|M\d (Pro|Max|Ultra)/i.test(n)) return r('high', 1, 4);
  if (/Apple/i.test(n)) return r('high', 0.875, 4);
  if (/HD Graphics|UHD Graphics|Mali|Adreno|PowerVR/i.test(n)) return r('low', 0.5625, 0);
  if (/Intel|Iris|Radeon|Vega|GeForce (MX|9|8|7)/i.test(n)) return r('medium', 0.6875, 2);
  return r('high', 0.875, 4);
}

export function createPost({ renderer, quality = 'high' } = {}) {
  const gl = renderer.getContext(), auto = !/^(low|medium)$/.test(quality);
  const isTest = !!navigator.webdriver && !/[?&]dyn=/.test(location.search);                                  // the picture-taking browser has no real clock: keep full size there
  const HF = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false };
  const SOFT = { ...HF, format: THREE.RGBFormat, type: THREE.UnsignedInt101111Type };
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), fs = new THREE.Scene();
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const quad = new THREE.Mesh(geo, null); quad.frustumCulled = false; fs.add(quad); fs.matrixWorldAutoUpdate = false;
  const mat = (fsrc, u, extra = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VS, fragmentShader: fsrc, uniforms: Object.fromEntries(Object.entries(u).map(([k, val]) => [k, { value: val }])), depthTest: false, depthWrite: false, ...extra });
  const V2 = () => new THREE.Vector2(1, 1), uS = V2(), uCam = new THREE.Vector4(0.1, 400, 1, 1), sun = V2();
  const card = guessCard(renderer), tierOf = (q) => (/^(low|medium|high)$/.test(q) ? q : isTest ? 'high' : card.tier);
  let tier = tierOf(quality); const NS = tier === 'low' ? 6 : tier === 'medium' ? 8 : 12;
  // glow and contact shadows are worked out at 1/2, 1/3 or 1/4 of the picture: the weaker the card, the smaller
  const sizeOf = (t) => (t === 'low' ? 4 : t === 'medium' ? 3 : 2); let DIV = sizeOf(tier);
  let adaptive = auto;

  const M = {
    pre: mat(FS_PRE, { t: null, uS, px: V2(), thr: 1 }), down: mat(FS_DOWN, { t: null, px: V2() }),
    up: mat(FS_UP, { t: null, px: V2(), k: 1 }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true }),
    ao: mat(FS_AO.replaceAll('NS', String(NS)), { tDepth: null, uS, uCam, res: V2(), frame: 0, radius: 0.85 }), aob: mat(FS_AOB, { t: null, px: V2() }),
    ray0: mat(FS_RAY0, { t: null, tDepth: null, uS, sun, dir: V2(), asp: 1 }), ray: mat(FS_RAY, { t: null, sun, len: 0.5 }),
    dof: mat(FS_DOF, { t: null, tDepth: null, uS, uCam, foc: 5, str: 0, res: V2() }), frost: mat(FS_FROST, { t: null }),
    out: mat(FS_OUT, { t: null, tB: null, tAO: null, tR: null, tF: null, tD: null, uS, res: V2(), uCam, rayC: V3(0, 0, 0), slope: V3(1, 1, 1), power: V3(1, 1, 1), shTint: V3(0, 0, 0), hiTint: V3(0, 0, 0), hitC: V3(1.5, 0.12, 0.08), shock: [0, 1, 2].map(() => new THREE.Vector4()), asp: 1, time: 0, exposure: 1, bloom: 0.1, sat: 1, vig: 0.5, grain: 0.03, chroma: 0, frost: 0, fade: 0, sharp: 0, aoK: 1, dofK: 0, foc: 5, desat: 0, hit: 0, lift: 0 }),
  };
  const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true;
  const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true;

  let W = 0, H = 0, scale = quality === 'low' ? 0.7 : quality === 'medium' ? 0.85 : 1, samples = quality === 'low' ? 0 : quality === 'medium' ? 2 : 4;
  let maxScale = quality === 'low' ? 0.8 : 1; const minScale = 0.5;
  // begin well below what the card should manage and climb while the title is up: a soft first second is better than a stutter
  if (auto && !isTest) { scale = Math.max(minScale, card.scale - 0.1875); samples = card.samples; }
  let main = null, mips = [], ao = null, aoB = null, rayA = null, rayB = null, dof = null, frostT = null;

  // optional stopwatch per pass (tests): post.profile() times the next frame pass by pass
  let prof = null, profWant = false;
  function timed(name, fn) { if (!prof) return fn(); const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); fn(); gl.endQuery(ext.TIME_ELAPSED_EXT); prof.push([name, q]); }
  function pass(m, target) { quad.material = m; renderer.setRenderTarget(target); if (prof) timed(Object.keys(M).find((k) => M[k] === m), () => renderer.render(fs, cam)); else renderer.render(fs, cam); }

  function build() {
    if (main) { main.depthTexture.dispose(); main.dispose(); }
    main = new THREE.WebGLRenderTarget(W, H, { ...HF, depthBuffer: true, samples });
    main.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); main.depthTexture.minFilter = main.depthTexture.magFilter = THREE.NearestFilter;
    main.scissorTest = true;
    for (const r of [...mips, ao, aoB, rayA, rayB, dof]) if (r) r.dispose();
    mips = []; let w = Math.max(2, Math.floor(W / DIV)), h = Math.max(2, Math.floor(H / DIV));
    for (let i = 0; i < (DIV > 2 ? 5 : 6) && w > 6 && h > 6; i++) { mips.push(new THREE.WebGLRenderTarget(w, h, SOFT)); w >>= 1; h >>= 1; }
    const hw = Math.max(2, Math.floor(W / DIV)), hh = Math.max(2, Math.floor(H / DIV));
    ao = new THREE.WebGLRenderTarget(hw, hh, { ...HF, format: THREE.RGFormat }); aoB = ao.clone();
    rayA = new THREE.WebGLRenderTarget(Math.max(2, W >> 2), Math.max(2, H >> 2), SOFT); rayB = rayA.clone(); dof = null;
    if (!frostT) { frostT = new THREE.WebGLRenderTarget(1024, 576, { ...HF, type: THREE.UnsignedByteType }); const p = renderer.getRenderTarget(), ice = frostFerns(); M.frost.uniforms.t.value = ice; pass(M.frost, frostT); renderer.setRenderTarget(p); ice.dispose(); }
    applyScale();
  }
  function applyScale() {
    const w = Math.max(2, Math.round(W * scale)), h = Math.max(2, Math.round(H * scale));
    main.viewport.set(0, 0, w, h); main.scissor.set(0, 0, w, h); uS.set(w / W, h / H); api.renderWidth = w; api.renderHeight = h; api.scale = scale;
  }

  // ─── dynamic resolution: the card's own stopwatch when the browser offers one, frame times otherwise
  const ext = isTest ? null : gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const pool = [], flying = []; let gpu = 0, gpuN = 0, slowN = 0, goodT = 0, coolT = 2.5, ema = 16.7, ceil = maxScale, ceilT = 0, downAt = 0, clock = 0;
  function readTimers() {
    if (!ext) return;
    if (gl.getParameter(ext.GPU_DISJOINT_EXT)) { for (const q of flying) pool.push(q); flying.length = 0; return; }
    while (flying.length && gl.getQueryParameter(flying[0], gl.QUERY_RESULT_AVAILABLE)) { const q = flying.shift(), ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; pool.push(q); if (ms > 0.05 && ms < 200) { gpu = gpuN++ ? gpu + (ms - gpu) * 0.08 : ms; } }
  }
  function setScale(s) { s = Math.round(Math.min(ceil, Math.max(minScale, s)) * 32) / 32; if (s !== scale) { scale = s; applyScale(); } coolT = 0.45; }
  function adapt(dt) {
    if (isTest || !adaptive) return;
    clock += dt; coolT -= dt; if (dt < 0.1) ema += (dt * 1000 - ema) * 0.06;
    if (ceil < maxScale && clock > ceilT) ceil = Math.min(maxScale, ceil + 0.0625);
    if (coolT > 0) return;
    if (gpuN > 20) {
      if (gpu > 14.2) setScale(scale * Math.max(0.82, Math.sqrt(12 / gpu)));
      else if ((gpu < 8 || (gpu < 10 && ema < 18.5)) && scale < ceil) setScale(scale + (gpu < 5 ? 0.125 : gpu < 7.5 ? 0.0625 : 0.03125));      // slow frames with an idle card are not the card's fault: a smaller picture would not help
      else if (ema > 21 && gpu > 12) setScale(scale - 0.0625);
    } else if (ema > 19.4) { if (scale > minScale) { if (clock - downAt < 6) { ceil = Math.max(minScale, scale - 0.03125); ceilT = clock + 25; } setScale(scale - 0.0625); goodT = 0; ema = 17; } }
    else if (ema < 17.6) { goodT += dt; if (goodT > (clock < 14 ? 0.9 : 4) && scale < ceil) { goodT = 0; downAt = clock; setScale(scale + 0.0625); } } else goodT = 0;
    // still too slow at the smallest size: first the edge smoothing goes, then the game is asked for its simplest snow and sparks
    if (scale <= minScale && (gpuN > 20 ? gpu > 14 : ema > 24) && clock > 6) { clock = 0; if (samples) { samples = 0; build(); } else if (tier !== 'low') { tier = 'low'; DIV = sizeOf(tier); build(); if (api.onSlow) api.onSlow(); } }
  }

  // ─── what the game says, eased here
  const now = structured(BASE), goal = structured(BASE); let rate = 3, hit = 0, frost = 0, fadeV = 0, fadeG = 0, fadeR = 1, t = 0;
  function structured(b) { const r = {}; for (const k in b) r[k] = b[k].isVector3 ? b[k].clone() : b[k]; return r; }
  const shocks = [0, 1, 2].map(() => ({ p: V3(0, 0, 0), t: 9, k: 0 })); let shockI = 0;
  const moonD = V3(0.3, 0.6, -0.7), moonC = V3(0.55, 0.7, 1.0); let moonK = 1; const tmp = V3(0, 0, 0), fwd = V3(0, 0, 0);
  const focus = { on: false, p: V3(0, 0, 0), k: 0, goal: 0, d: 6 };

  const profOut = [];
  function render(scene, camera, dt = 1 / 60) {
    const w = renderer.domElement.width, h = renderer.domElement.height; if (w !== W || h !== H || !main) { W = w; H = h; build(); }
    dt = dt > 0 ? Math.min(dt, 0.1) : 0; t += dt; readTimers(); adapt(dt);
    const a = 1 - Math.exp(-dt * rate); for (const k in now) { if (now[k].isVector3) now[k].lerp(goal[k], a); else now[k] += (goal[k] - now[k]) * a; }
    hit = Math.max(0, hit - dt * 2.6); frost += (Math.max(0, Math.min(1, +api.frost || 0)) - frost) * Math.min(1, dt * 2.2);
    if (fadeV !== fadeG) { const s = dt / Math.max(0.001, fadeR); fadeV = fadeV < fadeG ? Math.min(fadeG, fadeV + s) : Math.max(fadeG, fadeV - s); }

    const oldAuto = renderer.autoClear; let q = null;
    if (profWant && ext) { profWant = false; prof = []; }
    if (ext && !prof && flying.length < 4) { q = pool.pop() || gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); }
    renderer.setRenderTarget(main); renderer.autoClear = true; if (prof) timed('scene', () => renderer.render(scene, camera)); else renderer.render(scene, camera); renderer.autoClear = false;
    const shadowAuto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;

    const asp = W / H, ty = 1 / camera.projectionMatrix.elements[5], tx = 1 / camera.projectionMatrix.elements[0]; uCam.set(camera.near, camera.far, tx, ty);
    const O = M.out.uniforms;
    // ambient occlusion
    if (now.ao > 0.02 && !api.off.ao) { M.ao.uniforms.tDepth.value = main.depthTexture; M.ao.uniforms.res.value.set(ao.width, ao.height); pass(M.ao, ao); M.aob.uniforms.t.value = ao.texture; M.aob.uniforms.px.value.set(1 / ao.width, 1 / ao.height); pass(M.aob, aoB); O.tAO.value = aoB.texture; } else O.tAO.value = white;
    // bloom
    M.pre.uniforms.t.value = main.texture; M.pre.uniforms.px.value.set(1 / (W * uS.x), 1 / (H * uS.y)); M.pre.uniforms.thr.value = now.thr; pass(M.pre, mips[0]);
    if (!api.off.bloom) for (let i = 1; i < mips.length; i++) { const s = mips[i - 1]; M.down.uniforms.t.value = s.texture; M.down.uniforms.px.value.set(1 / s.width, 1 / s.height); pass(M.down, mips[i]); }
    if (!api.off.bloom) for (let i = mips.length - 1; i > 0; i--) { const s = mips[i]; M.up.uniforms.t.value = s.texture; M.up.uniforms.px.value.set(1 / s.width, 1 / s.height); M.up.uniforms.k.value = i === mips.length - 1 ? (DIV > 2 ? 2.9 : 1.6) : i > 3 ? 1.15 : 1; pass(M.up, mips[i - 1]); }
    // moon shafts, only while the moon is near the picture
    tmp.copy(moonD).multiplyScalar(200).add(camera.position); camera.getWorldDirection(fwd); const facing = fwd.dot(moonD); tmp.project(camera); sun.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5);
    const off = Math.max(Math.abs(tmp.x), Math.abs(tmp.y)), rk = facing > 0.1 ? now.ray * moonK * Math.max(0, Math.min(1, (1.7 - off) / 0.7)) : 0;
    if (rk > 0.01 && !api.off.rays) { M.ray0.uniforms.t.value = main.texture; M.ray0.uniforms.tDepth.value = main.depthTexture; M.ray0.uniforms.asp.value = asp; pass(M.ray0, rayA); M.ray.uniforms.t.value = rayA.texture; M.ray.uniforms.len.value = 0.85; pass(M.ray, rayB); M.ray.uniforms.t.value = rayB.texture; M.ray.uniforms.len.value = 0.28; pass(M.ray, rayA); O.tR.value = rayA.texture; O.rayC.value.copy(moonC).multiplyScalar(rk); } else { O.tR.value = black; O.rayC.value.set(0, 0, 0); }
    // depth of field, cutscenes only
    focus.k += ((focus.on ? focus.goal : 0) - focus.k) * Math.min(1, dt * 4);
    if (focus.k > 0.02) { if (!dof) dof = new THREE.WebGLRenderTarget(Math.max(2, W >> 1), Math.max(2, H >> 1), HF); tmp.copy(focus.p).applyMatrix4(camera.matrixWorldInverse); const d = Math.max(0.3, -tmp.z); focus.d += (d - focus.d) * Math.min(1, dt * 8); const D = M.dof.uniforms; D.t.value = main.texture; D.tDepth.value = main.depthTexture; D.foc.value = focus.d; D.str.value = focus.k; D.res.value.set(dof.width, dof.height); pass(M.dof, dof); O.tD.value = dof.texture; O.dofK.value = focus.k; O.foc.value = focus.d; } else { O.tD.value = black; O.dofK.value = 0; }
    // everything together
    O.t.value = main.texture; O.tB.value = mips[0].texture; O.tF.value = frostT.texture; O.res.value.set(W * uS.x, H * uS.y); O.asp.value = asp; O.time.value = t % 1000;
    O.exposure.value = now.exposure * api.exposure; O.bloom.value = now.bloom * api.bloom; O.sat.value = now.sat; O.vig.value = now.vig; O.grain.value = now.grain; O.chroma.value = now.chroma + hit * 0.011; O.desat.value = now.desat; O.lift.value = now.lift; O.aoK.value = now.ao; O.hit.value = Math.min(1, hit);
    O.slope.value.copy(now.slope); O.power.value.copy(now.power); O.shTint.value.copy(now.sh); O.hiTint.value.copy(now.hi); O.frost.value = frost; O.fade.value = fadeV; O.sharp.value = scale < 0.99 ? 0.75 : 0.32;
    for (let i = 0; i < 3; i++) { const s = shocks[i]; s.t += dt; const u = O.shock.value[i]; if (s.t < 0.75) { tmp.copy(s.p).project(camera); u.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5, s.t * 1.7, tmp.z < 1 ? s.k * (1 - s.t / 0.75) * Math.min(1, s.t * 14) : 0); } else u.w = 0; }
    pass(M.out, null);
    if (q) { gl.endQuery(ext.TIME_ELAPSED_EXT); flying.push(q); }
    if (prof) { profOut.push(prof); prof = null; }
    renderer.autoClear = oldAuto; renderer.shadowMap.autoUpdate = shadowAuto;
  }

  const api = {
    render, off: {}, looks: LOOKS, frost: 0, exposure: 1, bloom: 1, scale, renderWidth: 1, renderHeight: 1,
    /** the depth of the last frame (0..1, sub-rectangle uvScale of the texture), for soft particles */
    get depthTexture() { return main && main.depthTexture; }, uvScale: uS,
    resize() { /* read from the canvas at the next frame */ },
    look(name, secs = 1) { const l = LOOKS[name]; if (!l) return api; for (const k in goal) { const val = l[k] ?? BASE[k]; if (val.isVector3) goal[k].copy(val); else goal[k] = val; } rate = 3.2 / Math.max(0.02, secs); if (secs < 0.06) for (const k in now) { if (now[k].isVector3) now[k].copy(goal[k]); else now[k] = goal[k]; } api.lookName = name; return api; },
    hit(k = 0.6) { if (!(k > 0)) return api; hit = Math.max(hit, Math.min(1.2, k)); return api; },
    shock(p, k = 0.6) { if (!p || !(k > 0) || !isFinite(p.x + p.y + p.z)) return api; const s = shocks[shockI = (shockI + 1) % 3]; s.p.copy(p); s.t = 0; s.k = Math.min(1.4, k); return api; },
    moon(dir, color, strength = 1) { if (dir && isFinite(dir.x + dir.y + dir.z)) moonD.copy(dir).normalize(); if (color) { if (color.isColor) moonC.set(color.r, color.g, color.b); else moonC.copy(color); } moonK = strength; return api; },
    fade(v, secs = 0.5) { fadeG = v; fadeR = secs; if (secs <= 0.001) fadeV = v; return api; },
    focus(p, k = 0.5) { if (!p) { focus.on = false; return api; } if (!focus.on) focus.d = 0; focus.p.copy(p); if (!focus.d) focus.d = 6; focus.on = true; focus.goal = k; return api; },
    setQuality(q) { adaptive = !/^(low|medium)$/.test(q); maxScale = q === 'low' ? 0.7 : q === 'medium' ? 0.85 : 1; ceil = maxScale; scale = q === 'auto' && !isTest ? Math.max(minScale, card.scale - 0.1875) : maxScale; const n = q === 'low' ? 0 : q === 'medium' ? 2 : q === 'auto' && !isTest ? card.samples : 4; tier = tierOf(q); const d = sizeOf(tier); if ((n !== samples || d !== DIV) && main) { samples = n; DIV = d; build(); } else if (main) applyScale(); return api; },
    debug: () => ({ now: JSON.parse(JSON.stringify(now)), hit, frost, fadeV, fadeG, sun: sun.toArray(), W, H }),
    /** tests only */
    setSamples(n) { samples = n; build(); }, setFixedScale(x) { adaptive = false; scale = x; applyScale(); }, resetGpu() { gpuN = 0; gpu = 0; },
    /** tests only: feed the controller made-up times, get the size it chose */
    simulate(secs, model) { const keep = [gpu, gpuN, ema, scale]; gpuN = 0; clock = 0; coolT = 0; const out = []; for (let i = 0; i < secs * 60; i++) { const m = model(scale, i / 60); if (m.gpu) { gpu = gpuN++ ? gpu + (m.gpu - gpu) * 0.08 : m.gpu; } adapt(m.dt); if (i % 60 === 59) out.push(+scale.toFixed(3)); } [gpu, gpuN, ema] = keep; return out; },
    profile() { profWant = true; },
    profileRead() { const o = {}; for (const f of profOut.splice(0)) { for (const [n, q] of f) { const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; o[n] = +((o[n] || 0) + ms).toFixed(3); gl.deleteQuery(q); } } return o; },
    card, stats: () => ({ card: card.tier, scale, gpu: +gpu.toFixed(2), frame: +ema.toFixed(2), samples, timer: !!ext, look: api.lookName }),
  };
  // every pass is compiled now, not at its first use in the middle of the fight
  try { for (const k in M) { quad.material = M[k]; renderer.compile(fs, cam); } } catch (e) { console.warn('[post]', e); }
  return api;
}
