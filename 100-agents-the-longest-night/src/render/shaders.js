// All full-screen shaders of the picture: depth, ambient occlusion + moon shafts, blur, bloom, depth of field, final grade, anti-aliasing.
export const VERT = /* glsl */`
out vec2 vUv;
void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** Half-size linear depth in metres. */
export const DEPTH = /* glsl */`
precision highp sampler2D;
in vec2 vUv; out vec4 o;
uniform sampler2D tRaw; uniform float uNear, uFar;
void main() {
  float d = texelFetch(tRaw, min(ivec2(gl_FragCoord.xy) * 2, textureSize(tRaw, 0) - 1), 0).r;
  o = vec4(uNear * uFar / (uFar - d * (uFar - uNear)), 0.0, 0.0, 1.0);
}
`;

/** r = ambient occlusion, g = distance, b = moonlight caught by the mist along the view ray. */
export const AO = /* glsl */`
precision highp sampler2D;
precision highp sampler2DShadow;
in vec2 vUv; out vec4 o;
uniform sampler2D tDepth;
uniform vec2 uTexel, uTan, uFull;   // 1 / half size, tan(half fov) x and y, 1 / full size
uniform float uAoRadius, uAoPower;
uniform mat4 uCamWorld;
uniform sampler2DShadow tShadow;
uniform mat4 uShadowMat;
uniform vec3 uCamPos, uMoonDir;
uniform float uShaftFar, uShaftHeight, uTime;
uniform int uTaps, uSteps;          // 0 = that effect is off
#define PI 3.14159265

vec3 at(ivec2 p) {                    // the point really seen by that half-size pixel
  p = clamp(p, ivec2(0), textureSize(tDepth, 0) - 1);
  float z = texelFetch(tDepth, p, 0).r;
  return vec3(((vec2(p * 2) + 0.5) * uFull * 2.0 - 1.0) * uTan * z, z);
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }

void main() {
  ivec2 px = ivec2(gl_FragCoord.xy);
  vec3 P = at(px);
  float z = P.z;
  float n = ign(gl_FragCoord.xy);
  float ao = 1.0;

  if (uTaps > 0 && z < 60.0) {
    // normal from the two nearer neighbours: no dark lines along silhouettes
    vec3 r = at(px + ivec2(1, 0)), l = at(px - ivec2(1, 0));
    vec3 t = at(px + ivec2(0, 1)), b = at(px - ivec2(0, 1));
    vec3 dx = abs(r.z - P.z) < abs(P.z - l.z) ? r - P : P - l;
    vec3 dy = abs(t.z - P.z) < abs(P.z - b.z) ? t - P : P - b;
    vec3 N = normalize(cross(dy, dx));
    if (N.z > 0.0) N = -N;
    float rad = min(uAoRadius / (z * uTan.y) * 0.5, 0.16);
    float sum = 0.0, bias = 0.012 + z * 0.0018;
    float ang = n * 6.2831853;
    for (int i = 0; i < uTaps; i++) {
      float k = (float(i) + 0.5 + fract(n * 7.31) * 0.6) / float(uTaps);
      float a = ang + float(i) * 2.39996323;
      vec2 q = vUv + vec2(cos(a) * uTan.y / uTan.x, sin(a)) * rad * k;
      vec3 v = at(ivec2(q / uTexel)) - P;
      float vv = dot(v, v), vn = dot(v, N) - bias;
      float f = max(uAoRadius * uAoRadius - vv, 0.0) / (uAoRadius * uAoRadius);
      sum += f * f * max(vn / (sqrt(vv) + 0.02), 0.0);
    }
    ao = max(0.0, 1.0 - sum * uAoPower * 2.4 / float(uTaps));
    ao = mix(ao, 1.0, smoothstep(30.0, 60.0, z));
  }

  float shaft = 0.0;
  if (uSteps > 0) {
  vec3 dir = mat3(uCamWorld) * vec3(P.xy / z, -1.0);
  float len = min(z, uShaftFar);
  float stepLen = len / float(uSteps);
  float realStep = stepLen * length(dir);
  for (int i = 0; i < uSteps; i++) {
    vec3 w = uCamPos + dir * stepLen * (float(i) + n);
    vec4 s = uShadowMat * vec4(w, 1.0);
    vec3 c = s.xyz / s.w;
    float lit = 1.0;
    if (c.x > 0.0 && c.x < 1.0 && c.y > 0.0 && c.y < 1.0 && c.z < 1.0) lit = textureLod(tShadow, vec3(c.xy, c.z - 0.002), 0.0);
    float dens = exp(-max(w.y, 0.0) * uShaftHeight);
    dens *= 0.72 + 0.28 * sin(w.x * 0.31 + uTime * 0.12 + sin(w.z * 0.23 - uTime * 0.09) * 1.7);
    shaft += lit * dens * realStep;
  }
  float mu = dot(normalize(dir), uMoonDir);
  float g = 0.62;
  shaft *= (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) * 0.0796;
  }
  o = vec4(ao, z, shaft, 1.0);
}
`;

/** Blur that stays inside surfaces. */
export const AO_BLUR = /* glsl */`
precision highp sampler2D;
in vec2 vUv; out vec4 o;
uniform sampler2D tMap; uniform vec2 uDir;
void main() {
  vec4 c = textureLod(tMap, vUv, 0.0);
  vec2 sum = c.rb; float w = 1.0;
  for (int i = 1; i <= 3; i++) {
    float g = i == 1 ? 0.85 : i == 2 ? 0.6 : 0.35;
    vec4 a = textureLod(tMap, vUv + uDir * float(i), 0.0), b = textureLod(tMap, vUv - uDir * float(i), 0.0);
    float wa = g * max(0.0, 1.0 - abs(a.g - c.g) * 14.0 / (c.g * 0.35 + 1.0));
    float wb = g * max(0.0, 1.0 - abs(b.g - c.g) * 14.0 / (c.g * 0.35 + 1.0));
    sum += a.rb * wa + b.rb * wb; w += wa + wb;
  }
  sum /= w;
  o = vec4(sum.x, c.g, sum.y, 1.0);
}
`;

/** Bloom, way down: 13 taps, the first step also cuts out what is not bright and calms single hot pixels. */
export const DOWN = /* glsl */`
in vec2 vUv; out vec4 o;
uniform sampler2D tMap; uniform vec2 uTexel;
#ifdef FIRST
uniform float uThreshold, uHaze;
vec3 pick(vec3 c) {
  c = min(max(c, 0.0), vec3(24.0));
  float b = max(c.r, max(c.g, c.b));
  float soft = clamp(b - uThreshold + 0.4, 0.0, 0.8); soft = soft * soft / 1.6;
  return c * (max(soft, b - uThreshold) / max(b, 1e-4) + uHaze);
}
vec4 kw(vec3 a, vec3 b, vec3 c, vec3 d) { vec3 s = pick((a + b + c + d) * 0.25); float w = 1.0 / (1.0 + max(s.r, max(s.g, s.b)) * 0.25); return vec4(s * w, w); }
#endif
#ifdef FIRST
// not a number, or endless? Read from the bits: isnan() would switch off fast maths for the whole shader and double its cost
bool broken(vec3 c) { return (floatBitsToUint(c.r + c.g + c.b) & 0x7f800000u) == 0x7f800000u; }
// one broken pixel (not a number) must never grow into a black square
vec3 T(float x, float y) { vec3 c = textureLod(tMap, vUv + vec2(x, y) * uTexel, 0.0).rgb; return broken(c) ? vec3(0.0) : clamp(c, 0.0, 10.0); }   // and one white-hot pixel is not a lamp
#else
vec3 T(float x, float y) { return textureLod(tMap, vUv + vec2(x, y) * uTexel, 0.0).rgb; }
#endif
void main() {
  vec3 a = T(-2., 2.), b = T(0., 2.), c = T(2., 2.), d = T(-2., 0.), e = T(0., 0.), f = T(2., 0.), g = T(-2., -2.), h = T(0., -2.), i = T(2., -2.);
  vec3 j = T(-1., 1.), k = T(1., 1.), l = T(-1., -1.), m = T(1., -1.);
#ifdef FIRST
  vec4 s = kw(j, k, l, m) * 0.5 + (kw(a, b, d, e) + kw(b, c, e, f) + kw(d, e, g, h) + kw(e, f, h, i)) * 0.125;
  o = vec4(s.rgb / s.a, 1.0);
#else
  o = vec4(e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125, 1.0);
#endif
}
`;

/** Bloom, way up: soft tent, added to the next bigger picture. */
export const UP = /* glsl */`
in vec2 vUv; out vec4 o;
uniform sampler2D tMap; uniform vec2 uTexel; uniform float uGain;
vec3 T(float x, float y) { return textureLod(tMap, vUv + vec2(x, y) * uTexel, 0.0).rgb; }
void main() {
  vec3 s = T(0., 0.) * 4.0 + (T(-1., 0.) + T(1., 0.) + T(0., -1.) + T(0., 1.)) * 2.0 + T(-1., -1.) + T(1., -1.) + T(-1., 1.) + T(1., 1.);
  o = vec4(s * uGain / 16.0, 1.0);
}
`;

/** Wide lens streak of the very brightest things (glints, deflects, the moon). */
export const STREAK = /* glsl */`
in vec2 vUv; out vec4 o;
uniform sampler2D tMap; uniform vec2 uDir; uniform float uCut;
void main() {
  vec3 s = vec3(0.0); float w = 0.0;
  for (int i = -7; i <= 7; i++) {
    float g = exp(-float(i * i) * 0.045);
    s += max(textureLod(tMap, vUv + uDir * float(i), 0.0).rgb - uCut, 0.0) * g; w += g;
  }
  o = vec4(s / w, 1.0);
}
`;

/** Depth of field, half size: a = how far out of focus. */
export const DOF = /* glsl */`
precision highp sampler2D;
in vec2 vUv; out vec4 o;
uniform sampler2D tMap, tDepth; uniform vec2 uAspect; uniform float uFocus, uRange, uMaxBlur;
// not a number, or endless? Read from the bits: isnan() would switch off fast maths for the whole shader and double its cost
bool broken(vec3 c) { return (floatBitsToUint(c.r + c.g + c.b) & 0x7f800000u) == 0x7f800000u; }
vec3 P(vec2 q) { vec3 c = textureLod(tMap, q, 0.0).rgb; return broken(c) ? vec3(0.0) : clamp(c, 0.0, 12.0); }   // a broken pixel must not become a disc
float coc(float z) { return clamp((abs(z - uFocus) - uRange * 0.25) / (uRange + z * 0.35), 0.0, 1.0); }
void main() {
  float z = textureLod(tDepth, vUv, 0.0).r, c = coc(z);
  vec3 s = P(vUv); float w = 1.0, big = c;
  if (c < 0.01 && uMaxBlur < 0.004) { o = vec4(s, 0.0); return; }
  for (int i = 1; i <= 42; i++) {
    float r = sqrt(float(i) / 42.0), a = float(i) * 2.39996323;
    vec2 q = vUv + vec2(cos(a), sin(a)) * uAspect * r * uMaxBlur;
    float zz = textureLod(tDepth, q, 0.0).r, cc = coc(zz);
    if (zz > z + 0.4) cc = min(cc, c * 1.6);
    float k = smoothstep(r - 0.12, r + 0.12, cc);
    s += P(q) * k; w += k; big = max(big, k * cc * 0.9);
  }
  o = vec4(s / w, max(c, big));
}
`;

const COMMON_OUT = /* glsl */`
uniform float uGrain, uSeed;
float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 film(vec3 c, vec2 px) {
  float g = hash12(px + uSeed) + hash12(px + 17.7 + uSeed) - 1.0;       // triangular noise: grain and dither in one
  float l = dot(c, vec3(0.3, 0.6, 0.1));
  return c + g * (uGrain * (1.0 - l * 0.7) + 1.0 / 255.0);
}
`;

/** Everything comes together: lens, light, film curve, grade. */
export const FINAL = (lens) => /* glsl */`
precision highp sampler2D;
in vec2 vUv; out vec4 o;
uniform sampler2D tScene, tBloom, tStreak, tAo, tDepthFull, tDof;
uniform vec2 uPx, uHalfTexel, uAspect, uNearFar;
uniform float uTime, uBloom, uStreak, uExposure, uContrast, uSaturation, uVignette, uShaft, uAoOn, uDofOn, uBright;
uniform vec3 uShaftColor, uGain, uLift, uHigh, uAoTint;
uniform float uColdSat;
uniform float uChroma, uRadial, uBlurX, uHurt, uFrost, uDesat, uFlash, uDark;
uniform vec2 uCenter; uniform vec3 uFlashColor;
uniform sampler2D tWarp; uniform float uWarp;
${COMMON_OUT}
${lens || 'vec2 lensUV(vec2 uv) { return uv; } vec3 lensShade(vec3 c, vec2 uv) { return c; }'}

vec3 aces(vec3 c) {
  c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c;
  vec3 a = c * (c + 0.0245786) - 0.000090537, b = c * (0.983729 * c + 0.4329510) + 0.238081;
  return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * (a / b), 0.0, 1.0);
}
vec3 toSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }

// not a number, or endless? Read from the bits: isnan() would switch off fast maths for the whole shader and double its cost
bool broken(vec3 c) { return (floatBitsToUint(c.r + c.g + c.b) & 0x7f800000u) == 0x7f800000u; }
// the picture as it comes from the scene: never negative, never endless, and a broken pixel is black instead of spreading
vec3 S(vec2 q) { vec3 c = textureLod(tScene, q, 0.0).rgb; return broken(c) ? vec3(0.0) : clamp(c, 0.0, 24.0); }
vec3 scene(vec2 uv) {
  float amount = uChroma * 0.012 + uRadial * 0.0;
  vec2 d = uv - uCenter;
  if (uRadial > 0.001 || uBlurX > 0.001) {
    vec3 s = vec3(0.0); float w = 0.0;
    float n = hash12(gl_FragCoord.xy) - 0.5;
    vec2 stepv = d * uRadial * 0.022 + vec2(uBlurX * 0.006, 0.0);
    for (int i = -4; i <= 4; i++) {
      float k = 1.0 - abs(float(i)) * 0.16;
      s += S(uv - stepv * (float(i) + n)) * k; w += k;
    }
    s /= w;
    if (amount > 0.0002) { s.r = mix(s.r, S(uv - d * amount).r, 0.7); s.b = mix(s.b, S(uv + d * amount).b, 0.7); }
    return s;
  }
  if (amount > 0.0002) {
    float r2 = dot(d, d) * 2.0 + 0.25;
    return vec3(S(uv - d * amount * r2).r, S(uv).g, S(uv + d * amount * r2).b);
  }
  return S(uv);
}

void main() {
  vec2 uv = lensUV(vUv);
  if (uWarp > 0.0) uv = clamp(uv + textureLod(tWarp, uv, 0.0).xy, vec2(0.0), vec2(1.0));   // bent air (distort.js)
  vec3 c = scene(uv);
  if (uDofOn > 0.001) {
    vec2 h = uHalfTexel * 0.75;
    vec4 f = (textureLod(tDof, uv + h, 0.0) + textureLod(tDof, uv - h, 0.0) + textureLod(tDof, uv + vec2(h.x, -h.y), 0.0) + textureLod(tDof, uv + vec2(-h.x, h.y), 0.0)) * 0.25;
    c = mix(c, f.rgb, smoothstep(0.04, 0.45, f.a) * uDofOn);
  }

  if (uAoOn > 0.001) {
    // take the half-size values that belong to the same surface as this pixel
    vec2 g = uv / uHalfTexel - 0.5, f = fract(g), b = (floor(g) + 0.5) * uHalfTexel;
    vec4 a0 = textureLod(tAo, b, 0.0), a1 = textureLod(tAo, b + vec2(uHalfTexel.x, 0.), 0.0), a2 = textureLod(tAo, b + vec2(0., uHalfTexel.y), 0.0), a3 = textureLod(tAo, b + uHalfTexel, 0.0);
    float z = uNearFar.x * uNearFar.y / (uNearFar.y - textureLod(tDepthFull, uv, 0.0).r * (uNearFar.y - uNearFar.x));
    vec4 dz = abs(vec4(a0.g, a1.g, a2.g, a3.g) - z);
    vec4 w = vec4((1. - f.x) * (1. - f.y), f.x * (1. - f.y), (1. - f.x) * f.y, f.x * f.y) / (dz * 6.0 / (z * 0.2 + 1.0) + 0.05) + 1e-5;
    w /= w.x + w.y + w.z + w.w;
    float ao = dot(vec4(a0.r, a1.r, a2.r, a3.r), w), sh = dot(vec4(a0.b, a1.b, a2.b, a3.b), w);
    float lum = max(c.r, max(c.g, c.b));
    ao = mix(1.0, ao, uAoOn * (1.0 - smoothstep(0.7, 2.0, lum)));      // light sources keep their light
    c *= mix(uAoTint, vec3(1.0), ao);
    c += uShaftColor * sh * uShaft;
  }

  c += textureLod(tBloom, uv, 0.0).rgb * uBloom;
  c += textureLod(tStreak, uv, 0.0).rgb * uStreak * vec3(0.75, 0.88, 1.15);

  vec2 q = (vUv - 0.5) * uAspect;
  float vig = 1.0 - smoothstep(0.25, 1.15, dot(q, q) * 1.55) * uVignette;
  c *= vig * uExposure * (1.0 - uDark);
  c = c * uGain;
  c = max((c + c.b * vec3(-0.075, 0.07, 0.0)) / vec3(0.925, 1.07, 1.0), 0.0);   // the curve turns blue into violet: lean against it
  c = aces(c);

  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float mag = max(min(c.r, c.b) - c.g, 0.0);                             // no violet or pink in this night: pull it back to grey
  c += mag * vec3(-0.10, 0.52, -0.30);
  float cold = clamp((c.b - max(c.r, c.g * 0.96)) / (c.b + 0.02) * 1.6, 0.0, 1.0);   // night is steel, not ink: calm the blues only
  c = mix(vec3(l), c, uSaturation * mix(1.0, uColdSat, cold) * (1.0 - uDesat));
  c = toSrgb(c);
  l = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(c, c * c * (3.0 - 2.0 * c), uContrast);                       // S-curve
  c += uLift * (1.0 - l) * (1.0 - l);
  c *= mix(vec3(1.0), uHigh, smoothstep(0.35, 1.0, l));
  c = mix(c, uFlashColor, uFlash);
  c *= uBright;
  c = lensShade(clamp(c, 0.0, 1.0), vUv);
  o = vec4(clamp(c, 0.0, 1.0), 1.0);
}
`;

/** Last step when the picture is smaller than the window or has no hardware anti-aliasing: smooth edges, scale, sharpen. */
export const PRESENT = /* glsl */`
in vec2 vUv; out vec4 o;
uniform sampler2D tMap; uniform vec2 uTexel; uniform float uSharp, uMore;   // uMore = 1: another step follows, no grain yet
${COMMON_OUT}
float L(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
void main() {
  vec3 m = textureLod(tMap, vUv, 0.0).rgb;
  vec3 nw = textureLod(tMap, vUv + vec2(-0.5, -0.5) * uTexel, 0.0).rgb, ne = textureLod(tMap, vUv + vec2(0.5, -0.5) * uTexel, 0.0).rgb;
  vec3 sw = textureLod(tMap, vUv + vec2(-0.5, 0.5) * uTexel, 0.0).rgb, se = textureLod(tMap, vUv + vec2(0.5, 0.5) * uTexel, 0.0).rgb;
  float a = L(nw), b = L(ne), c = L(sw), d = L(se), e = L(m);
  float lo = min(e, min(min(a, b), min(c, d))), hi = max(e, max(max(a, b), max(c, d)));
  if (hi - lo > max(0.032, hi * 0.11)) {
    vec2 dir = vec2(-((a + b) - (c + d)), (a + c) - (b + d));
    float r = max((a + b + c + d) * 0.03125, 0.0078);
    dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + r), -8.0, 8.0) * uTexel;
    vec3 s1 = 0.5 * (textureLod(tMap, vUv + dir * (1.0 / 3.0 - 0.5), 0.0).rgb + textureLod(tMap, vUv + dir * (2.0 / 3.0 - 0.5), 0.0).rgb);
    vec3 s2 = s1 * 0.5 + 0.25 * (textureLod(tMap, vUv - dir * 0.5, 0.0).rgb + textureLod(tMap, vUv + dir * 0.5, 0.0).rgb);
    float k = L(s2);
    m = (k < lo || k > hi) ? s1 : s2;
  } else if (uSharp > 0.001) {
    vec3 n = textureLod(tMap, vUv + vec2(0., uTexel.y), 0.0).rgb, s = textureLod(tMap, vUv - vec2(0., uTexel.y), 0.0).rgb;
    vec3 w = textureLod(tMap, vUv - vec2(uTexel.x, 0.), 0.0).rgb, e2 = textureLod(tMap, vUv + vec2(uTexel.x, 0.), 0.0).rgb;
    vec3 mn = min(m, min(min(n, s), min(w, e2))), mx = max(m, max(max(n, s), max(w, e2)));
    vec3 amp = sqrt(clamp(min(mn, 1.0 - mx) / max(mx, 1e-3), 0.0, 1.0)) * (-uSharp * 0.18);
    m = clamp((m + (n + s + w + e2) * amp) / (1.0 + 4.0 * amp), 0.0, 1.0);
  }
  o = vec4(uMore > 0.5 ? m : film(m, gl_FragCoord.xy), 1.0);
}
`;

/** The picture was drawn smaller than the canvas: bring it up without losing the edges (function: upscale.js). */
export const ENLARGE = (fn) => /* glsl */`
precision highp sampler2D;
in vec2 vUv; out vec4 o;
uniform sampler2D tMap; uniform float uSharp;
${COMMON_OUT}
${fn}
void main() { o = vec4(film(upscale(tMap, vUv, uSharp), gl_FragCoord.xy), 1.0); }
`;

/** ?view=… shows one ingredient of the picture. */
export const VIEW = /* glsl */`
precision highp sampler2D;
in vec2 vUv; out vec4 o;
uniform sampler2D tMap; uniform vec4 uMask; uniform float uScale;
void main() { vec4 c = textureLod(tMap, vUv, 0.0) * uScale; float s = dot(c, uMask); o = vec4(uMask == vec4(0.0) ? c.rgb : vec3(s), 1.0); }
`;
