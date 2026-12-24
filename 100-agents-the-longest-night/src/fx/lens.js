// The glass between you and the night: frost that grows in from the edges as the cold takes you and melts when you
// drink, blood, snow and soot that land on it and run down, the ripple of a perfect parry, the colour draining out of
// everything but him. The renderer's last pass calls lensUV() before it reads the picture and lensShade() at the very end.
// src/fx/screenfx.js decides what happens when; nothing in here knows about the fight.
import * as THREE from 'three';
import { offload } from '../core/offload.js';

const blank = (r, g, b, a) => {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.needsUpdate = true;
  return t;
};

export const lensUniforms = {
  uLensOn: { value: 0 },                                  // 0 = nothing on the glass: the shader does no work at all
  uLensTime: { value: 0 },
  uLensAspect: { value: 16 / 9 },
  uLensFrostTex: { value: blank(128, 128, 0, 255) },      // rg normal, b crystal height, a moment it freezes (0 first)
  uLensWetTex: { value: blank(0, 0, 0, 0) },              // r blood, g snow, b soot, a water
  uLensWetPx: { value: new THREE.Vector2(1 / 480, 1 / 270) },
  uLensFrost: { value: 0 },                               // 0..1 how far the ice has come in
  uLensWipeTex: { value: blank(0, 0, 0, 0) },             // r scratched white by a fingernail, g rubbed thin around it
  uLensWipe: { value: 0 },
  uLensThick: { value: 1 },                               // how solid the ice is: thin in the fight, full when you die or wake
  uLensHud: { value: 0 },                                 // 1 keeps the ice off your bars and his
  uLensInk: { value: new THREE.Vector2(0, 0) },            // x how far his ink has crept in, y it is burning away
  uLensBurn: { value: 0 },                                // you are on fire
  uLensFire: { value: 0 },                                // 0 the ice is lit by the moon, 1 by him burning
  uLensWet: { value: 0 },                                 // is anything on the glass
  uLensPulse: { value: 0 },                               // heartbeat of a dying knight
  uLensHurt: { value: new THREE.Vector4(0, 0, 0, 0) },    // xy where it came from on the screen, z how much of it is one-sided, w strength
  uLensRippleA: { value: new THREE.Vector4(.5, .5, 0, 0) }, // xy centre, z radius in screen heights, w strength
  uLensRippleB: { value: new THREE.Vector4(.5, .5, 0, 0) },
  uLensDrain: { value: 0 },                               // colour leaves the world, his red stays
  uLensReach: { value: 0 },                               // and only as far as he is: what glows behind him goes silver
  uLensPunch: { value: 0 },                               // hard contrast for a frame or two
  uLensWarm: { value: 0 },                                // cocoa
  uLensSteam: { value: 0 },
  uLensHeat: { value: 0 },                                // air shimmering over fire
  uLensSack: { value: 0 },                                // you are being stuffed into it
  uLensDark: { value: 0 },
  uLensEdge: { value: new THREE.Vector4(0, 0, 0, 0) },    // rgb light along the rim of the screen, w strength
  uLensWarn: { value: new THREE.Vector4(0, 0, 0, 0) },    // xy side of the screen he is on while you cannot see him, z 0 gold 1 red, w strength
  uLensFlash: { value: new THREE.Vector4(1, 1, 1, 0) },   // rgb colour, w strength
};

export const LENS_GLSL = /* glsl */`
uniform float uLensThick, uLensHud, uLensBurn, uLensFire, uLensWipe, uLensOn, uLensTime, uLensAspect, uLensFrost, uLensWet, uLensPulse, uLensDrain, uLensReach, uLensPunch, uLensWarm, uLensSteam, uLensHeat, uLensSack, uLensDark;
uniform sampler2D uLensFrostTex, uLensWetTex, uLensWipeTex;
uniform vec2 uLensWetPx, uLensInk;
uniform vec4 uLensWarn, uLensHurt, uLensRippleA, uLensRippleB, uLensEdge, uLensFlash;

vec4 lensIce = vec4(0.0);     // rg normal, b height, a how much of it has frozen here
vec4 lensDrops = vec4(0.0);   // what lies on the glass here
vec2 lensSlope = vec2(0.0);   // slope of the drops
float lensGash = 0.0;         // frozen blood: ferns that shot in from where the blow came from
float lensRing = 0.0;
float lensInk = 0.0;          // what he reads about you creeps in from the rim
float lensEmber = 0.0;        // its edge, where it burns away
float lensScratch = 0.0;      // tally marks in the ice

float lensHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float lensNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(lensHash(i), lensHash(i + vec2(1, 0)), f.x), mix(lensHash(i + vec2(0, 1)), lensHash(i + vec2(1, 1)), f.x), f.y);
}
float lensFbm(vec2 p) { return lensNoise(p) * 0.55 + lensNoise(p * 2.13 + 7.1) * 0.3 + lensNoise(p * 4.41 + 3.7) * 0.15; }

vec2 lensRippleAt(vec2 uv, vec4 r) {
  vec2 d = (uv - r.xy) * vec2(uLensAspect, 1.0);
  float l = length(d) + 1e-4, w = (l - r.z) / (0.018 + r.z * 0.12);
  float ring = exp(-w * w) * r.w;
  lensRing += ring;
  return -(d / l) * ring * w * 0.030;
}

vec2 lensUV(vec2 uv) {
  if (uLensOn < 0.5) return uv;
  vec2 off = vec2(0.0);
  if (uLensFrost > 0.001 || uLensHurt.w > 0.002 || uLensInk.x > 0.001) {
    vec4 f = texture(uLensFrostTex, uv);
    lensIce = vec4(f.rg * 2.0 - 1.0, f.b, smoothstep(f.a - 0.015, f.a + 0.11, uLensFrost * 1.12));
    if (uLensFrost < 0.001) lensIce.a = 0.0;
    float free = 1.0;
    if (uLensHud > 0.001) {
      float bars = (1.0 - smoothstep(0.31, 0.38, uv.x)) * smoothstep(0.82, 0.88, uv.y), his = smoothstep(0.18, 0.25, uv.x) * (1.0 - smoothstep(0.75, 0.82, uv.x)) * (1.0 - smoothstep(0.09, 0.14, uv.y));
      float middle = smoothstep(0.92, 1.30, length((uv - 0.5) / vec2(0.32, 0.34)));                 // the middle belongs to the fight
      free = mix(1.0, (1.0 - max(bars, his) * 0.88) * middle, uLensHud);
    }
    lensIce.a *= uLensThick * free;
    if (uLensWipe > 0.001) {
      vec2 w = texture(uLensWipeTex, uv).rg * uLensWipe;
      lensScratch = smoothstep(0.18, 0.60, w.r);
      lensIce.a *= 1.0 - smoothstep(0.05, 0.70, w.g) * 0.62;
    }
    if (uLensInk.x > 0.001) { float k = smoothstep(f.a - 0.010, f.a + 0.055, uLensInk.x), m = mix(1.0, free, 0.8); lensInk = k * m; lensEmber = k * (1.0 - k) * 4.0 * m; }
    if (uLensHurt.w > 0.002) {
      vec2 q = normalize((uv - 0.5) * vec2(uLensAspect * 0.8, 1.0) + 1e-4);
      float side = pow(max(dot(q, uLensHurt.xy) * 0.5 + 0.5, 0.0), 3.0);
      float grow = (uLensFrost * 0.75 + 0.22) * uLensHurt.w * mix(0.70, 0.50 + 0.85 * side, uLensHurt.z);
      lensGash = smoothstep(f.a - 0.01, f.a + 0.075, grow) * mix(1.0, free, 0.7);
    }
    off += lensIce.rg * max(lensIce.a, lensGash) * 0.020 * mix(0.16, 1.0, smoothstep(0.24, 0.55, lensIce.b));   // the crystals bend the light, the film hardly
  }
  if (uLensWet > 0.001) {
    const vec4 h = vec4(0.55, 0.9, 0.05, 1.0);
    lensDrops = texture(uLensWetTex, uv);
    float a = dot(texture(uLensWetTex, uv + vec2(uLensWetPx.x, 0.0)), h) - dot(texture(uLensWetTex, uv - vec2(uLensWetPx.x, 0.0)), h);
    float b = dot(texture(uLensWetTex, uv + vec2(0.0, uLensWetPx.y)), h) - dot(texture(uLensWetTex, uv - vec2(0.0, uLensWetPx.y)), h);
    lensSlope = vec2(a, b);
    off += clamp(lensSlope, -1.0, 1.0) * 0.045 * vec2(1.0 / uLensAspect, 1.0);
  }
  if (uLensRippleA.w > 0.002) off += lensRippleAt(uv, uLensRippleA) / vec2(uLensAspect, 1.0);
  if (uLensRippleB.w > 0.002) off += lensRippleAt(uv, uLensRippleB) / vec2(uLensAspect, 1.0);
  if (uLensHeat > 0.002) {
    float y = uv.y * 46.0 - uLensTime * 3.1, x = uv.x * 31.0;
    float rim = smoothstep(0.10, 0.62, length((uv - vec2(0.5, 0.55)) * vec2(1.0, 0.95)));
    off += vec2(sin(y + 2.1 * sin(x * 0.7 + uLensTime)), cos(y * 0.8 + x)) * 0.0021 * uLensHeat * (0.25 + rim);
  }
  return clamp(uv + off, vec2(0.0005), vec2(0.9995));
}

vec3 lensScreen(vec3 c, vec3 add) { return 1.0 - (1.0 - min(c, 1.0)) * (1.0 - clamp(add, 0.0, 1.0)); }

vec3 lensShade(vec3 c, vec2 uv) {
  if (uLensOn < 0.5) return c;
  vec2 p = (uv - 0.5) * vec2(uLensAspect, 1.0);
  float rim = length((uv - 0.5) * vec2(1.62, 1.80));      // 0 middle, ~0.8 at the sides, 1.2 in the corners

  if (uLensPunch > 0.002) {                                // hard light that leaves the hue alone: steel, not ink
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722)), h = smoothstep(0.04, 0.72, l);
    c = mix(c, clamp(c * min(h / max(l, 0.02), 1.6), 0.0, 1.0), uLensPunch);
  }
  if (uLensDrain > 0.002) {                                // silver world, red giant
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float red = smoothstep(0.24, 0.50, (c.r - max(c.g, c.b)) / (c.r + 0.012)) * smoothstep(0.012, 0.05, c.r);
    red *= 1.0 - smoothstep(0.07, 0.20, (c.g - c.b) / (c.r + 0.012)) * (1.0 - 0.55 * uLensFire);                   // candle light is orange, not red: it goes silver too
    if (uLensReach > 0.5) {
      float z = uNearFar.x * uNearFar.y / (uNearFar.y - textureLod(tDepthFull, uv, 0.0).r * (uNearFar.y - uNearFar.x));   // both belong to the final pass (render/shaders.js)
      red *= 1.0 - smoothstep(uLensReach, uLensReach + 5.0, z);
    }
    vec3 cold = l * vec3(0.87, 0.96, 1.11);
    c = mix(c, mix(cold, c * vec3(1.16, 0.92, 0.92), red), uLensDrain);
  }
  if (lensRing > 0.002) c = lensScreen(c, vec3(0.60, 0.72, 0.95) * lensRing * 0.22);

  if (uLensHurt.w > 0.002) {                               // the frost on that side is suddenly full of blood
    float h = lensIce.b, dark = smoothstep(0.62, 1.15, rim) * uLensHurt.w * mix(0.70, 0.46 + 0.70 * clamp(dot(p / (length(p) + 1e-4), uLensHurt.xy), 0.0, 1.0), uLensHurt.z);
    c = mix(c, c * vec3(0.50, 0.16, 0.11), clamp(dark, 0.0, 0.8));
    vec3 nrm = normalize(vec3(lensIce.rg * 1.7, 0.75));
    float lit = max(dot(nrm, normalize(vec3(-0.50, 0.62, 0.60))), 0.0);
    c = mix(c, c * vec3(0.42, 0.07, 0.09) + vec3(0.285, 0.013, 0.022) * (0.25 + 1.15 * h) * (0.5 + 0.9 * lit), lensGash * (0.34 + 0.62 * h));
    c = lensScreen(c, vec3(0.95, 0.34, 0.32) * pow(lit, 9.0) * h * lensGash * 0.30);
  }
  if (lensInk > 0.002) {
    c = mix(c, c * vec3(0.13, 0.11, 0.13) + vec3(0.004, 0.003, 0.006), lensInk * (0.40 + 0.55 * smoothstep(0.12, 0.5, lensIce.b)));
    float front = lensEmber * lensEmber * uLensInk.y * (0.10 + 0.90 * smoothstep(0.16, 0.48, lensIce.b));   // the strokes glow, not the air between them
    c = lensScreen(c, mix(vec3(0.80, 0.13, 0.01), vec3(1.0, 0.56, 0.16), front) * front);
  }
  if (uLensPulse > 0.002) {
    float e = smoothstep(0.46, 1.18, rim) * uLensPulse;
    c = mix(c, c * vec3(0.46, 0.16, 0.12) + vec3(0.040, 0.003, 0.008), clamp(e, 0.0, 0.9));
  }
  if (uLensFrost > 0.001 && lensIce.a > 0.001) {
    float h = lensIce.b, a = lensIce.a;
    vec3 nrm = normalize(vec3(lensIce.rg * 1.7, 0.75));
    float lit = max(dot(nrm, normalize(vec3(-0.50, 0.62, 0.60))), 0.0);
    float l = dot(c, vec3(0.3, 0.5, 0.2));
    vec3 ice = mix(vec3(0.37, 0.47, 0.65), vec3(0.60, 0.40, 0.33), uLensFire) * (0.30 + 0.85 * h) * (0.55 + 0.75 * lit);
    c = mix(c, mix(c, vec3(l) * mix(vec3(0.72, 0.86, 1.08), vec3(1.02, 0.80, 0.72), uLensFire), 0.7) * 0.72 + ice * 0.42, a * (0.30 + 0.62 * h));
    c = lensScreen(c, mix(vec3(0.62, 0.76, 1.0), vec3(1.0, 0.50, 0.18), uLensFire) * pow(lit, 9.0) * h * a * (0.38 + 0.20 * uLensFire));
    if (lensScratch > 0.01) c = mix(c, vec3(0.74, 0.83, 0.98) * (0.72 + 0.28 * lit), lensScratch * (0.45 + 0.50 * lensNoise(uv * vec2(560.0, 310.0))) * 0.92);
    // the front of the ice glints while it is moving
    float front = a * (1.0 - a) * 4.0;
    c = lensScreen(c, vec3(0.55, 0.70, 0.95) * front * h * 0.20);
  }
  if (uLensBurn > 0.002) {                                  // flames lick up over the lower rim of the glass
    float n = lensFbm(vec2(p.x * 7.5, uv.y * 4.2 - uLensTime * 1.9)) * 0.62 + lensFbm(vec2(p.x * 19.0 + 4.0, uv.y * 8.0 - uLensTime * 3.3)) * 0.38;
    float low = uv.y / (0.065 + 0.095 * uLensBurn) + (0.5 - abs(uv.x - 0.5)) * 0.9;
    float f = smoothstep(0.64, 1.30, n + 0.72 - low * 0.72) * uLensBurn;
    c = lensScreen(c, mix(vec3(0.85, 0.16, 0.03), vec3(1.0, 0.50, 0.12), f * f) * f * 0.80);
    c *= 1.0 + vec3(0.10, 0.01, -0.06) * uLensBurn * smoothstep(0.5, 1.1, rim);
  }
  if (uLensSteam > 0.002) {
    float n = lensFbm(vec2(p.x * 2.3, p.y * 2.9 - uLensTime * 0.22) + 11.0);
    float m = smoothstep(0.30, 0.85, n + (0.44 - uv.y) * 0.9 + (rim - 0.6) * 0.35) * uLensSteam;
    c = mix(c, c * 0.66 + vec3(0.185, 0.185, 0.195), m * 0.55);
  }
  if (uLensWarm > 0.002) {
    float g = exp(-uv.y * 3.1) * 0.75 + smoothstep(0.50, 1.20, rim) * 0.65;
    c = lensScreen(c, vec3(1.0, 0.60, 0.25) * g * uLensWarm * 0.26);
  }
  if (uLensEdge.w > 0.002) {
    float b = min(min(uv.x, 1.0 - uv.x) * uLensAspect, min(uv.y, 1.0 - uv.y));      // a thin line of light, never a haze over the fight
    c = lensScreen(c, uLensEdge.rgb * uLensEdge.w * (0.75 * exp(-b / 0.006) + 0.25 * exp(-b / 0.018)));
  }
  if (uLensWarn.w > 0.002) {                                // he is about to strike from where you are not looking
    float b = min(min(uv.x, 1.0 - uv.x) * uLensAspect, min(uv.y, 1.0 - uv.y));
    float side = pow(max(dot(normalize(vec2(p.x * 0.62, p.y) + 1e-4), uLensWarn.xy), 0.0), 5.0);
    float g = side * (0.70 * exp(-b / 0.020) + 0.45 * exp(-b / 0.085)) * uLensWarn.w;
    c = lensScreen(c, mix(vec3(1.0, 0.70, 0.30), vec3(0.95, 0.09, 0.05), uLensWarn.z) * g);
  }
  if (uLensWet > 0.001) {
    vec4 w = clamp(lensDrops, 0.0, 1.0);
    vec3 nrm = normalize(vec3(-lensSlope * 2.4, 0.55));
    float gl = pow(max(dot(nrm, normalize(vec3(-0.45, 0.70, 0.55))), 0.0), 18.0);
    float sn = smoothstep(0.02, 0.85, w.g);
    float bl = smoothstep(0.04, 0.70, w.r);
    c *= 1.0 - smoothstep(0.02, 0.9, w.b) * 0.62;                                                   // soot
    c = mix(c, vec3(0.44, 0.51, 0.64) * (0.86 + 0.16 * nrm.y), sn * 0.62);                           // snow
    c = mix(c, c * vec3(0.40, 0.10, 0.12) + vec3(0.050, 0.004, 0.008), bl * 0.42);                   // blood
    c = lensScreen(c, vec3(0.75, 0.85, 1.0) * gl * smoothstep(0.03, 0.3, w.a) * 0.36);
  }
  if (uLensSack > 0.002) {                                  // coarse cloth closing over your head
    float ang = atan(p.y - 0.06, p.x), len = length(p - vec2(0.0, 0.06));
    float folds = sin(ang * 13.0 + 2.0 * lensNoise(vec2(ang * 3.0, len * 2.0))) * 0.5 + 0.5;
    float mouth = mix(1.35, -0.12, smoothstep(0.0, 0.86, uLensSack)) * (0.90 + 0.13 * folds);
    float cloth = smoothstep(mouth, mouth + 0.05, len);
    vec2 q = p * 74.0 + vec2(lensNoise(p * 9.0), lensNoise(p * 9.0 + 5.0)) * 1.8;
    float over = mod(floor(q.x) + floor(q.y), 2.0);
    float thread = mix(sin(fract(q.x) * 3.14159), sin(fract(q.y) * 3.14159), over);
    float hole = smoothstep(0.62, 1.0, (1.0 - sin(fract(q.x) * 3.14159)) * (1.0 - sin(fract(q.y) * 3.14159)) * 1.9) * (0.25 + 1.1 * lensHash(floor(q) * 0.071));
    vec3 fab = vec3(0.115, 0.072, 0.040) * (0.20 + 0.80 * thread) * (0.35 + 0.80 * folds) * (0.6 + 0.6 * lensNoise(p * 6.0));
    fab += (c * 0.8 + vec3(0.10, 0.075, 0.04)) * hole * (1.0 - 0.6 * smoothstep(0.5, 1.0, uLensSack));
    fab *= 1.0 - 0.55 * smoothstep(0.75, 1.0, uLensSack);
    c = mix(c, fab, cloth);
    c *= 1.0 - 0.55 * smoothstep(mouth - 0.22, mouth, len) * (1.0 - cloth);
  }
  c *= 1.0 - uLensDark;
  if (uLensFlash.w > 0.002) { vec3 f = uLensFlash.rgb * uLensFlash.w; c = lensScreen(c * (1.0 + f * 1.2), f * 0.35); }      // light, not fog: black stays black
  return c;
}
`;

// ---------------------------------------------------------------- the ice: grown once, branch by branch, at load (frost-grow.js)
const growing = offload(new URL('./frost-grow.js', import.meta.url), 'growFrost', 1024, 576, 7);

export async function bakeFrost() {
  const f = await growing;
  const t = new THREE.DataTexture(f.data, f.width, f.height, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
  lensUniforms.uLensFrostTex.value = t;
  return t;
}

// ---------------------------------------------------------------- one scratch in the ice for every time you died
export class Tally {
  constructor() {
    this.c = document.createElement('canvas'); this.c.width = 640; this.c.height = 360;
    this.g = this.c.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.c);
    this.tex.generateMipmaps = false; this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.tex.colorSpace = THREE.NoColorSpace;
    lensUniforms.uLensWipeTex.value = this.tex;
  }
  // n marks; the last one only as far as `part` (0..1): it is being scratched right now
  draw(n, part = 1) {
    const g = this.g, W = this.c.width, H = this.c.height;
    n = Math.min(n, 90);
    const small = n > 30, k = small ? .62 : 1, perRow = small ? 3 : 2, tall = 58 * k, gap = 15 * k, group = 104 * k, rows = Math.ceil(n / 5 / perRow);
    g.globalCompositeOperation = 'source-over'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
    const cols = Math.min(perRow, Math.ceil(n / 5)), left = W * .945 - cols * group + gap * 1.4;
    let top = H * .47; if (rows > 3) top = H * .42;
    const wob = (i, j) => (Math.abs(Math.sin(i * 12.9898 + j * 78.233) * 43758.5453) % 1) - .5;
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
      const u = i === n - 1 ? part : 1; if (u <= 0) continue;
      const gi = Math.floor(i / 5), x0 = left + (gi % perRow) * group, y0 = top + Math.floor(gi / perRow) * (tall + 20 * k), m = i % 5;
      let ax, ay, bx, by;
      if (m < 4) { ax = x0 + m * gap + wob(i, 1) * 5 * k; ay = y0 + wob(i, 2) * 7 * k; bx = ax + wob(i, 3) * 8 * k - 2 * k; by = ay + tall + wob(i, 4) * 9 * k; }
      else { ax = x0 - gap * .75; ay = y0 + tall * .80; bx = x0 + gap * 3.8; by = y0 + tall * .16; }
      const at = (t, q) => [ax + (bx - ax) * t + wob(i * 9 + q, 5) * 1.3 * k + Math.sin(t * 3.1) * wob(i, 6) * 6 * k, ay + (by - ay) * t];
      g.strokeStyle = pass ? 'rgb(255,0,0)' : 'rgb(0,150,0)';
      let [px, py] = at(0, 0);
      for (let q = 1; q <= 10; q++) {                          // digs in, then slips off
        const t = (q / 10) * u, [x, y] = at(t, q); g.beginPath(); g.moveTo(px, py); g.lineTo(x, y);
        g.lineWidth = (pass ? 1.5 + 2.6 * Math.sin(Math.min(1, t * 1.15 + .12) * 2.9) : 10) * (small ? .75 : 1); g.stroke(); px = x; py = y;
      }
      this.endX = (ax + (bx - ax) * u) / W; this.endY = 1 - (ay + (by - ay) * u) / H;
    }
    this.tex.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- what lands on the glass: a small picture that remembers
export const WET = { BLOOD: 0, SNOW: 1, SOOT: 2, DROP: 3, BLOOD_DROP: 4 };
const MAX = 128;

export class WetGlass {
  constructor(w = 480, h = 270) {
    this.w = w; this.h = h; this.n = 0; this.left = 0;       // left: seconds until the glass is certainly dry
    const o = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false };
    this.a = new THREE.WebGLRenderTarget(w, h, o); this.b = new THREE.WebGLRenderTarget(w, h, o);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    // pass 1: yesterday's picture, dried a little, melted a little, sagged a little
    this.fade = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
      uniforms: { tPrev: { value: null }, uDt: { value: 0 }, uPx: { value: new THREE.Vector2(1 / w, 1 / h) }, uMelt: { value: 1 } },
      vertexShader: 'in vec3 position; out vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `precision highp float; in vec2 vUv; out vec4 o; uniform sampler2D tPrev; uniform float uDt, uMelt; uniform vec2 uPx;
        float hs(float x){ return fract(sin(x * 91.7) * 4373.1); }
        void main(){
          vec4 c = texture(tPrev, vUv);
          float col = floor(vUv.x / uPx.x / 3.0), run = 0.35 + 0.65 * hs(col);
          vec4 up = texture(tPrev, vUv + vec2(0.0, uPx.y * 1.6));
          float sag = min(1.0, uDt * 7.0 * run);
          c.g = mix(c.g, max(c.g, up.g), sag * 0.6 * smoothstep(0.3, 0.9, up.g));
          float melt = min(c.g, uDt * (0.55 + 0.9 * (1.0 - c.g)) * uMelt);
          c.g -= melt; c.a = min(1.0, c.a + melt * 0.75);
          c.r = max(0.0, c.r * exp(-uDt * 1.6) - uDt * 0.30);
          c.b = max(0.0, c.b * exp(-uDt * 0.45) - uDt * 0.05);
          c.a = max(0.0, c.a * exp(-uDt * 1.10) - uDt * 0.09);
          o = c;
        }`,
    });
    // pass 2: new splashes and running drops
    const quad = new THREE.PlaneGeometry(2, 2);
    this.full = new THREE.Mesh(quad, this.fade); this.full.frustumCulled = false;
    this.fadeScene = new THREE.Scene(); this.fadeScene.add(this.full);
    const g = new THREE.InstancedBufferGeometry(); g.index = quad.index; g.setAttribute('position', quad.attributes.position);
    this.A = new Float32Array(MAX * 4); this.B = new Float32Array(MAX * 4);
    this.aA = new THREE.InstancedBufferAttribute(this.A, 4).setUsage(THREE.DynamicDrawUsage); this.aB = new THREE.InstancedBufferAttribute(this.B, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aA', this.aA); g.setAttribute('aB', this.aB); g.instanceCount = 0;
    this.geo = g;
    this.stamp = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      uniforms: { uAspect: { value: w / h } },
      vertexShader: `in vec3 position; in vec4 aA, aB; out vec2 vP; flat out vec4 vB; uniform float uAspect;
        void main(){ vP = position.xy; vB = aB; float c = cos(aA.w), s = sin(aA.w); vec2 q = position.xy * vec2(1.0, 1.0 + aB.w);
          q = mat2(c, s, -s, c) * q * aA.z; gl_Position = vec4((aA.x * 2.0 - 1.0) + q.x * 2.0 / uAspect, (aA.y * 2.0 - 1.0) + q.y * 2.0, 0.0, 1.0); }`,
      fragmentShader: `precision highp float; in vec2 vP; flat in vec4 vB; out vec4 o;
        float hs(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + vec2(1, 1)), f.x), f.y); }
        void main(){
          float kind = vB.x, seed = vB.y, k = vB.z, d = length(vP), a = atan(vP.y, vP.x);
          o = vec4(0.0);
          if (d > 1.0) discard;
          if (kind < 0.5) {                       // blood: a thick heart, thrown fingers, drops around it
            float arm = vn(vec2(cos(a), sin(a)) * 2.6 + seed * 17.0), thin = pow(vn(vec2(cos(a), sin(a)) * 7.5 + seed * 5.0), 3.0);
            float r = 0.24 + 0.24 * arm + 0.55 * thin;
            float body = (1.0 - smoothstep(r - 0.17, r, d));
            vec2 q = vP * 5.5 + seed * 9.0; vec2 i = floor(q); vec2 f = fract(q) - 0.5; float h = hs(i + seed);
            float dr = step(0.70, h) * (1.0 - smoothstep(0.08, 0.34 * h, length(f))) * (1.0 - smoothstep(0.7, 1.0, d));
            o.r = max(body * (0.62 + 0.38 * vn(vP * 4.0 + seed)), dr * 0.8) * k * (1.0 - smoothstep(0.5, 1.0, d));
          } else if (kind < 1.5) {                // wet snow
            float n = vn(vP * 2.6 + seed * 13.0) * 0.6 + vn(vP * 6.5 + seed * 7.0) * 0.4;
            float r = 0.42 + 0.58 * n;
            o.g = (1.0 - smoothstep(r - 0.72, r, d)) * k;
          } else if (kind < 2.5) {                // soot
            float n = vn(vP * 2.1 + seed * 11.0) * 0.55 + vn(vP * vec2(5.0, 12.0) + seed) * 0.45;
            o.b = smoothstep(0.30, 0.85, n + 0.45 - d * 0.75) * k;
          } else {                                // a drop
            float h = sqrt(max(0.0, 1.0 - d * d)) * k;
            if (kind < 3.5) o.a = h; else o.r = h;
          }
        }`,
    });
    const m = new THREE.Mesh(g, this.stamp); m.frustumCulled = false;
    this.stampScene = new THREE.Scene(); this.stampScene.add(m);
    this.clearNext = true;
  }
  // x, y in 0..1 of the screen (y up), r in screen heights
  add(kind, x, y, r, k = 1, rot = 0, stretch = 0, seed = Math.random()) {
    if (this.n >= MAX) return;
    const i = this.n++ * 4;
    this.A[i] = x; this.A[i + 1] = y; this.A[i + 2] = r; this.A[i + 3] = rot;
    this.B[i] = kind; this.B[i + 1] = seed; this.B[i + 2] = k; this.B[i + 3] = stretch;
    this.left = Math.max(this.left, kind === WET.SOOT ? 5.5 : 3.6);
  }
  clear() { this.n = 0; this.left = 0; this.clearNext = true; lensUniforms.uLensWet.value = 0; }
  render(renderer, dt, melt = 1) {
    if (this.left <= 0 && !this.n) { lensUniforms.uLensWet.value = 0; return; }
    this.left -= dt;
    const old = renderer.getRenderTarget(), auto = renderer.autoClear;
    renderer.autoClear = false;
    if (this.clearNext) { this.clearNext = false; const cc = renderer.getClearColor(WetGlass._c), ca = renderer.getClearAlpha(); renderer.setClearColor(0, 0); renderer.setRenderTarget(this.a); renderer.clear(true, false, false); renderer.setRenderTarget(this.b); renderer.clear(true, false, false); renderer.setClearColor(cc, ca); }
    this.fade.uniforms.tPrev.value = this.a.texture; this.fade.uniforms.uDt.value = Math.min(dt, 0.05); this.fade.uniforms.uMelt.value = melt;
    renderer.setRenderTarget(this.b); renderer.render(this.fadeScene, this.cam);
    if (this.n) {
      this.aA.needsUpdate = true; this.aB.needsUpdate = true; this.geo.instanceCount = this.n;
      renderer.render(this.stampScene, this.cam); this.n = 0;
    }
    renderer.setRenderTarget(old); renderer.autoClear = auto;
    const t = this.a; this.a = this.b; this.b = t;
    lensUniforms.uLensWetTex.value = this.a.texture; lensUniforms.uLensWetPx.value.set(1 / this.w, 1 / this.h);
    lensUniforms.uLensWet.value = this.left > 0 ? 1 : 0;
    if (this.left <= 0) this.clearNext = true;
  }
}
WetGlass._c = new THREE.Color();
