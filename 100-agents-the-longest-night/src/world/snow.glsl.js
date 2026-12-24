// Shaders of the snow ground (used by snow.js).

export const QUAD_VERT = /* glsl */`varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
export const FADE_FRAG = /* glsl */`uniform vec2 uKeep; void main() { gl_FragColor = vec4(uKeep, 1.0, 1.0); }`;

const HASH = /* glsl */`
float h21(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 h23(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
float vnoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
`;

// ------------------------------------------------------------------ marks
export const STAMP_VERT = /* glsl */`
attribute vec4 aA, aB, aC;
varying vec2 vL, vW; varying vec4 vB, vC;
void main() {
  vec2 ext = aB.xy * 1.28 + 0.14;
  vL = position.xy * ext; vB = aB; vC = aC;
  vec2 w = aA.xy + vL.x * vec2(aA.z, -aA.w) + vL.y * vec2(aA.w, aA.z);
  vW = w; gl_Position = vec4(w / 28.0, 0.0, 1.0);
}`;

export const STAMP_FRAG = /* glsl */`
varying vec2 vL, vW; varying vec4 vB, vC;
${HASH}
float bump(float x, float at, float w) { float d = (x - at) / w; return exp(-d * d); }
float seg(vec2 p, vec2 a, vec2 b) { vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0)); }
void main() {
  vec2 H = vB.xy, q = vL / H;
  float type = vB.z, seed = vB.w, depth = vC.x, rim = vC.y, press = 0.0, pile = 0.0;
  if (type > 3.5 && type < 4.5) { float r = length(vL); if (r < H.x * vC.z - 0.15 || r > H.x + 0.45) discard; }
  float nz = vnoise(vW * 8.0 + 311.0) - 0.5, nf = vnoise(vW * 26.0 + 773.0) - 0.5;             // noise of the place, not of the stamp: a row of stamps grows together
  if (type < 0.5) {                                   // disc
    float d = length(q) + nz * 0.24;
    press = 1.0 - smoothstep(0.58, 1.0, d);
    pile = bump(d, 1.10, 0.22) * (0.7 + nf * 1.2);
  } else if (type < 1.5) {                            // boot: heel, sole, toes point along +y
    float heel = length((q - vec2(0.0, -0.64)) / vec2(0.70, 0.36));
    float ball = length((q - vec2(0.05, 0.36)) / vec2(0.98, 0.64));
    float d = min(heel, ball);
    press = max(1.0 - smoothstep(0.74, 1.02, d + nz * 0.10), 0.6 * (1.0 - smoothstep(0.35, 0.7, abs(q.x))) * (1.0 - smoothstep(0.55, 0.8, abs(q.y))));
    pile = bump(d, 1.24, 0.22) * (0.55 + 0.45 * smoothstep(-0.2, 0.9, q.y)) * (0.8 + nf);
  } else if (type < 2.5) {                            // furrow: a line with round ends
    float d = length(vec2(vL.x, max(abs(vL.y) - (H.y - H.x), 0.0))) / H.x + nz * 0.26;
    press = 1.0 - smoothstep(0.50, 1.0, d);
    float end = (abs(vL.y) - (H.y - H.x)) / H.x;                // snow is pushed aside, never left standing across the track
    pile = bump(d, 1.12, 0.24) * (0.75 + nf * 1.5) * (1.0 - smoothstep(-0.15, 0.45, end));
  } else if (type < 3.5) {                            // crater: blown open, with rays
    float a = atan(vL.x, vL.y + 1e-5), d = length(q);
    float ray = vnoise(vec2(a * 3.2 + 20.0, seed)) * 0.55 + vnoise(vec2(a * 9.5 + 40.0, seed + 5.0)) * 0.45;
    float edge = 0.60 + 0.42 * ray * ray + nz * 0.10;
    press = 1.0 - smoothstep(edge - 0.13, edge + 0.05, d);
    pile = bump(d, edge + 0.13, 0.10) * (0.8 + nf * 1.3) * (1.25 - ray * 0.6);
  } else if (type < 4.5) {                            // one step of a shockwave: a ring, or a slice of it
    float r = length(vL), out_ = r - H.x, cut = 1.0;
    if (vC.w > 0.0) cut = 1.0 - smoothstep(vC.w - 0.08, vC.w + 0.02, abs(atan(vL.x, vL.y + 1e-5)) + nz * 0.12);
    press = smoothstep(-0.03, 0.03, r - H.x * vC.z) * (1.0 - smoothstep(-0.30, 0.02, out_ + nz * 0.25)) * cut * (0.92 + nf * 0.5);
    pile = bump(out_, 0.03 + nz * 0.12, 0.12) * (0.75 + nf * 1.3) * cut;
  } else if (type < 5.5) {                            // a blade went through
    float w = sqrt(max(0.0, 1.0 - q.y * q.y)), d = abs(vL.x) / max(H.x * w, 0.002);
    press = (1.0 - smoothstep(0.35, 1.05, d)) * step(abs(q.y), 1.0);
    pile = bump(vL.x / max(H.x, 0.02), 1.5 * w, 0.55) * w * step(abs(q.y), 1.0) * (0.7 + nf);
  } else if (type < 6.5) {                            // somebody lay here
    vec2 p = vec2(abs(q.x), q.y);
    float d = length((p - vec2(0.0, 0.12)) / vec2(0.40, 0.36));
    d = min(d, length((p - vec2(0.0, 0.70)) / vec2(0.23, 0.17)));
    d = min(d, seg(p, vec2(0.36, 0.32), vec2(0.88, -0.02)) / 0.12);
    d = min(d, seg(p, vec2(0.17, -0.20), vec2(0.30, -0.90)) / 0.14);
    d += nz * 0.22;
    press = 1.0 - smoothstep(0.70, 1.05, d);
    pile = bump(d, 1.25, 0.3) * (0.7 + nf * 1.2);
  } else {                                            // clods that were thrown out
    float r = length(q), a = atan(vL.x, vL.y + 1e-5), lane = vnoise(vec2(a * 2.6 + 30.0, seed));               // thrown out in streaks
    float keep = smoothstep(vC.z - 0.05, vC.z + 0.06, r) * (1.0 - smoothstep(0.45, 1.0, r)) * smoothstep(0.30, 0.75, lane);
    for (int k = 0; k < 2; k++) {
      float s = k == 0 ? 0.34 : 0.15; vec2 g = vL / s + seed * 3.7 + float(k) * 17.0, id = floor(g); vec3 h = h23(id);
      float on = step(1.0 - 0.42 * keep, h.z), size = 0.08 + 0.26 * h.y * h.y * h.y;
      float d = length((fract(g) - 0.5 - (h.xy - 0.5) * 0.6) * vec2(1.0, 0.7 + h.x * 0.6)) / size + nf * 0.5;
      pile = max(pile, on * (1.0 - smoothstep(0.3, 1.0, d)) * (0.35 + 0.65 * h.y));
      press = max(press, on * 0.3 * bump(d, 1.3, 0.3));
    }
  }
  gl_FragColor = vec4(clamp(press, 0.0, 1.0) * depth, max(pile, 0.0) * rim, 0.0, 0.0);
}`;

// ------------------------------------------------------------------ fine relief, tiles: rg = normal, b = height, a = grain
export const DETAIL_FRAG = /* glsl */`
varying vec2 vUv;
${HASH}
float pn(vec2 p, vec2 per, float s) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  #define PH(o) h21(mod(i + o, per) + s)
  return mix(mix(PH(vec2(0, 0)), PH(vec2(1, 0)), f.x), mix(PH(vec2(0, 1)), PH(vec2(1, 1)), f.x), f.y); }
float hgt(vec2 u) {
  float w1 = pn(u * vec2(4, 4), vec2(4), 3.0), w2 = pn(u * vec2(7, 7), vec2(7), 9.0);
  vec2 p = u + vec2(w1 - 0.5, w2 - 0.5) * 0.10;
  float rip = pn(p * vec2(5, 17), vec2(5, 17), 21.0); rip = 1.0 - abs(rip * 2.0 - 1.0);      // wind ripples, sharp crests
  float h = rip * 0.40 + pn(p * vec2(11, 19), vec2(11, 19), 5.0) * 0.24;
  h += pn(u * 38.0, vec2(38.0), 1.0) * 0.17 + pn(u * 74.0, vec2(74.0), 2.0) * 0.11 + pn(u * 150.0, vec2(150.0), 7.0) * 0.08;
  return h;
}
void main() {
  float e = 1.0 / 512.0, h = hgt(vUv);
  vec2 s = vec2(hgt(vUv + vec2(e, 0.0)) - hgt(vUv - vec2(e, 0.0)), hgt(vUv + vec2(0.0, e)) - hgt(vUv - vec2(0.0, e))) * 7.0;
  gl_FragColor = vec4(clamp(s * 0.5 + 0.5, 0.0, 1.0), h, h21(floor(vUv * 512.0)));
}`;

// ------------------------------------------------------------------ the ground
export const GROUND_PARS = /* glsl */`
uniform sampler2D tTerrain, tDeform, tDetail;
uniform vec2 uFocus; uniform float uCell, uHalf;
varying vec3 vSnowW, vSnowN;
vec2 marksAt(vec2 p) { vec2 a = abs(p); return max(a.x, a.y) > 27.8 ? vec2(0.0) : textureLod(tDeform, p / 56.0 + 0.5, 0.0).rg; }
float gCrust = 0.0;                                             // snow that stays, metres (the shore of the pond)
float surfaceAt(vec2 d, float fresh) { float pr = clamp(d.x, 0.0, 1.0); return mix(fresh, min(fresh, gCrust), pr) + d.y * 0.115 * (1.0 - smoothstep(0.25, 0.85, pr)); }
`;

export const GROUND_VERT = /* glsl */`
vec3 snowVertex() {
  float l = position.y, c = uCell * exp2(l);
  vec2 g = position.xz, mid = floor(uFocus / (2.0 * c) + 0.5) * 2.0 * c;
  float m = smoothstep(0.78, 0.96, max(abs(g.x), abs(g.y)) / uHalf);
  g -= fract(g * 0.5) * 2.0 * m;                               // slide onto the coarser grid towards the edge: no cracks, no popping
  vec2 p = mid + g * c;
  float w = 0.25 * c * (1.0 + m);
  vec4 T = textureLod(tTerrain, p / 192.0 + 0.5, 0.0);
  vec2 d = 0.25 * (marksAt(p + vec2(w, w)) + marksAt(p + vec2(-w, w)) + marksAt(p + vec2(w, -w)) + marksAt(p - vec2(w, w)));
  // small uneven waves, as real relief: breaks up the shore of the pond and the feet of things
  float small = textureLod(tDetail, p * 0.115, max(0.0, log2(c * (1.0 + m) * 58.9))).b;       // (1 + m): on the edge both levels read the same, or a crack shows
  float fresh = T.x + (small - 0.42) * 0.075;
  gCrust = T.a * (0.055 + 0.06 * small);
  float y = surfaceAt(d, fresh);
  if (l > 0.5) {                                               // tuck the coarse level away where the finer one lies
    float cf = c * 0.5; vec2 mf = floor(uFocus / (2.0 * cf) + 0.5) * 2.0 * cf, a = abs(p - mf);
    if (max(a.x, a.y) < uHalf * cf - 0.25 * c) y -= 1.0;
  }
  vSnowW = vec3(p.x, y, p.y);
  vSnowN = normalize(vec3(-T.g, 1.0, -T.b));
  return vSnowW;
}
`;

export const NO_STAINS = /* glsl */`void applyStains(inout vec3 a, inout float r, inout vec3 e, vec2 p) {}\n`;

export const GROUND_FRAG_PARS = /* glsl */`
uniform sampler2D tNames, tSeal, tStatic;
uniform float uTexel, uPix, uSnowTime, uHeat, uGlint;
uniform vec3 uMoon, uSnow, uPacked, uStone, uBoss;
uniform vec4 uForgive, uHeatWave, uStep, uPulse[3]; uniform vec2 uKnight; uniform vec3 uPulseCol[3];
${HASH}
float sAO, sRough, sBare, sDist; vec3 sNormal, sGlow, sView; vec2 sP, sMoonlit;
const float SEAL_R = 3.4, RING_W = 0.92, TAU = 6.2831853;

// Where a point lies in the carved floor: uv in the name texture, its gradients, and the frame of the ring it is on.
// Names are in red, the lines that strike them out in green: those heal when the list is forgiven.
float gStruck = 1.0;
float carvedAt(vec2 uv, vec2 gx, vec2 gy, bool seal) { if (seal) return textureGrad(tSeal, uv, gx, gy).r; vec2 t = textureGrad(tNames, uv, gx, gy).rg; return max(t.r, t.g * gStruck); }

struct Floor { vec3 col; float rough, carve, groove; vec2 slope; };
Floor carvedFloor(vec2 p, vec2 dx, vec2 dy, float foot, float blur, float fine, bool full) {
  Floor o; o.slope = vec2(0.0); o.groove = 0.0;
  float r = max(length(p), 0.001), th = atan(p.x, p.y + 1e-5);
  vec2 rh = p / r, tg = vec2(rh.y, -rh.x);                     // outwards, and along the ring (left to right for somebody looking in)
  bool seal = r < SEAL_R;
  vec2 uv, gx, gy; float id = 0.0, joint = 1.0, rowEdge = 1.0, v = 0.0, ring = -1.0, perU = 1.0;
  if (seal) {
    uv = vec2(p.x, -p.y) / (2.0 * SEAL_R) + 0.5; gx = vec2(dx.x, -dx.y) / (2.0 * SEAL_R); gy = vec2(dy.x, -dy.y) / (2.0 * SEAL_R);
    rowEdge = SEAL_R - r;
  } else {
    float k = (r - SEAL_R) / RING_W; ring = floor(k); v = k - ring;
    float mid = SEAL_R + (ring + 0.5) * RING_W, L = TAU * mid, h = h21(vec2(ring, 3.7)), reps = max(1.0, floor(L / 21.9 + 0.5));
    uv = vec2(th / TAU * reps + h * 7.3, 1.0 - (mod(ring * 5.0 + 1.0, 16.0) + v) / 16.0);
    perU = reps / (TAU * r);
    gx = vec2(dot(tg, dx) * perU, -dot(rh, dx) / (RING_W * 16.0)); gy = vec2(dot(tg, dy) * perU, -dot(rh, dy) / (RING_W * 16.0));
    float ns = floor(L / (1.25 + 0.8 * h)), a = th / TAU * ns + h * 5.0, f = fract(a);
    id = mod(floor(a), ns) + ring * 57.0;
    joint = min(f, 1.0 - f) * TAU * r / ns; rowEdge = min(v, 1.0 - v) * RING_W;
    if (full) {
      float j = min(joint, rowEdge); vec2 dir = joint < rowEdge ? tg * (f < 0.5 ? -1.0 : 1.0) : rh * (v < 0.5 ? -1.0 : 1.0);
      o.slope += dir * 0.55 * (1.0 - smoothstep(0.0, 0.055 + foot, j));
      vec3 t = h23(vec2(id, 1.0)); o.slope += (t.xy - 0.5) * 0.10;                               // no stone lies quite level
    }
  }
  o.carve = carvedAt(uv, gx * blur, gy * blur, seal);
  float edge = min(joint, rowEdge) + (fine - 0.5) * 0.03;
  o.groove = 1.0 - smoothstep(0.006, 0.026 + foot, edge);
  if (full) {
    if (seal) {
      float e = 1.0 / 1024.0, k = 0.016 / (2.0 * e * 2.0 * SEAL_R);
      o.slope += vec2(-(carvedAt(uv + vec2(e, 0.0), gx, gy, true) - carvedAt(uv - vec2(e, 0.0), gx, gy, true)), carvedAt(uv + vec2(0.0, e), gx, gy, true) - carvedAt(uv - vec2(0.0, e), gx, gy, true)) * k;
    } else {
      vec2 e = vec2(1.0 / 2048.0, 1.0 / 1024.0);
      float a = carvedAt(uv + vec2(e.x, 0.0), gx, gy, false) - carvedAt(uv - vec2(e.x, 0.0), gx, gy, false);
      float b = carvedAt(uv - vec2(0.0, e.y), gx, gy, false) - carvedAt(uv + vec2(0.0, e.y), gx, gy, false);
      o.slope += -0.016 * (tg * a / (2.0 * e.x) * perU + rh * b / (2.0 * e.y * RING_W * 16.0));
    }
  }
  float tone = 0.72 + 0.5 * h21(vec2(id, 9.0));
  o.col = uStone * tone * (0.75 + 0.5 * fine);
  o.rough = 0.88;
  return o;
}

// moonlight caught by single crystals: sparse, only where light falls, moving with the eye
vec3 snowGlints(vec2 p, vec3 V, float dist) {
  float fade = 1.0 - smoothstep(16.0, 34.0, dist); if (fade <= 0.0) return vec3(0.0);
  vec3 H = normalize(uMoon + V); float l = max(0.0, log2(dist * 0.36)), l0 = floor(l), f = l - l0, s = 0.0;
  #ifdef SNOW_LITE
  f = 0.0;
  #endif
  for (int i = 0; i < 2; i++) {
    float c = 0.0085 * exp2(l0 + float(i)); vec2 g = p / c, id = floor(g); vec3 h = h23(id + float(i) * 31.0 + l0 * 7.0);
    vec3 n = normalize(sNormal + (h * 2.0 - 1.0) * vec3(0.85, 0.0, 0.85));
    float dotp = 1.0 - smoothstep(0.10, 0.38, length(fract(g) - 0.5 - (h.yz - 0.5) * 0.4));
    s += pow(max(dot(n, H), 0.0), 900.0) * dotp * h.y * h.y * (i == 0 ? 1.0 - f : f);          // most are faint, a few are bright
  }
  return vec3(1.0, 1.02, 1.08) * s * fade * 60.0;
}
`;

// Replaces <color_fragment>: works out everything about this point of the ground.
export const GROUND_SURFACE = /* glsl */`
{
  sP = vSnowW.xz; vec3 toCam = cameraPosition - vSnowW; sDist = length(toCam); sView = toCam / sDist;
  vec2 dpx = dFdx(sP), dpy = dFdy(sP);
  float foot = sDist * uPix, r = length(sP);
  vec4 T = texture2D(tTerrain, sP / 192.0 + 0.5);
  vec4 dA = texture2D(tDetail, sP * 0.23), dB = texture2D(tDetail, mat2(0.8, 0.6, -0.6, 0.8) * sP * 1.37), dC = texture2D(tDetail, sP * 0.031 + 0.37);
  float near = 1.0 - smoothstep(10.0, 34.0, sDist);
  vec2 ss_ = abs(sP) / 32.0; sMoonlit = mix(texture2D(tStatic, sP / 64.0 + 0.5).rg, vec2(1.0), smoothstep(0.93, 1.0, max(ss_.x, ss_.y)));

  gCrust = T.a * 0.085;
  // marks: pressed, piled up, blown clear
  vec2 C = vec2(0.0), slope = vec2(0.0); sAO = 1.0; float hC = T.x;
  if (max(abs(sP.x), abs(sP.y)) < 27.8) {
    vec2 q = sP + (dB.xy - 0.5) * 0.034 * near + (dA.xy - 0.5) * 0.03;
    float e = max(uTexel, foot * 1.3);
    C = marksAt(q); hC = surfaceAt(C, T.x);
    slope = vec2(surfaceAt(marksAt(q + vec2(e, 0.0)), T.x) - surfaceAt(marksAt(q - vec2(e, 0.0)), T.x),
                 surfaceAt(marksAt(q + vec2(0.0, e)), T.x) - surfaceAt(marksAt(q - vec2(0.0, e)), T.x)) / (2.0 * e);
    float sl = length(slope); slope *= min(1.0, 1.7 / max(sl, 1e-4));
    #ifndef SNOW_LITE
    if (sDist < 26.0) {
      float w = 0.13, o = surfaceAt(marksAt(q + vec2(w, 0.0)), T.x) + surfaceAt(marksAt(q - vec2(w, 0.0)), T.x) + surfaceAt(marksAt(q + vec2(0.0, w)), T.x) + surfaceAt(marksAt(q - vec2(0.0, w)), T.x);
      sAO = 1.0 - clamp((o * 0.25 - hC) * 5.5, 0.0, 0.62) + clamp((hC - o * 0.25) * 1.2, 0.0, 0.10);
    }
    #else
    sAO = 1.0 - 0.35 * clamp(C.x, 0.0, 1.0);
    #endif
  }
  float pr = clamp(C.x, 0.0, 1.0);
  sBare = smoothstep(0.70, 0.92, pr + (dA.z - 0.5) * 0.24 + (dB.z - 0.5) * 0.16) * (1.0 - smoothstep(25.4, 26.0, r)) * (1.0 - smoothstep(0.22, 0.62, T.a + (dA.z - 0.45) * 0.9 + (dB.z - 0.45) * 0.4));
  float packed_ = smoothstep(0.12, 0.70, pr) * (1.0 - sBare);

  vec3 alb = mix(uSnow, uPacked, clamp(packed_ * 0.8 + (dC.z - 0.5) * 0.7, 0.0, 1.0)) * (0.86 + 0.26 * dA.z);
  sRough = mix(0.86, 0.72, packed_);
  vec2 grain = (dA.xy - 0.5) * 0.62 * (1.0 - packed_ * 0.55) + (dB.xy - 0.5) * 0.50 * near;
  vec2 S = T.gb + slope + grain; sGlow = vec3(0.0);

  // the floor under the snow, and the light that lives in its letters
  float fire = 0.0, hot = 0.0; vec3 lit = vec3(0.0);
  if (r < 26.0) {
    vec2 bd = sP - uBoss.xy;
    float flick = 0.55 + 0.45 * sin(uSnowTime * 1.7 + dC.z * 40.0 + dA.z * 6.0) * sin(uSnowTime * 2.9 + sP.x * 0.7 + sP.y * 0.9);
    float him = length(bd);                                     // brightest around him, a quarter at 12 m, embers beyond
    fire = uHeat * (mix(0.07, 0.24, 1.0 - smoothstep(10.0, 21.0, him)) + 0.86 * (1.0 - smoothstep(4.0, 12.0, him)) * uBoss.z) * flick;
    float st = (length(sP - uStep.xy) - uStep.z) / 1.1; fire += uStep.w * exp(-st * st);          // every step of his sends a ring through the coals
    float wr = length(sP - uHeatWave.xy) - uHeatWave.z; fire += uHeatWave.w * 2.6 * exp(-wr * wr * (wr > 0.0 ? 2.5 : 0.16));
    fire *= mix(0.40, 1.0, smoothstep(1.3, 2.9, length(sP - uKnight)));                            // your own outline stays readable
    lit = vec3(1.0, 0.36, 0.05) * fire * 2.6; hot = fire * 1.6;
    for (int i = 0; i < 3; i++) { vec4 u = uPulse[i]; if (u.w > 0.002) { float k = (length(sP - u.xy) - u.z) / 1.5; k = u.w * exp(-k * k); lit += uPulseCol[i] * k * 1.9; hot += k * 1.5; } }
    if (uForgive.w > 0.0) {
      float g = 1.0 - smoothstep(uForgive.z - 3.0, uForgive.z, length(sP - uForgive.xy)); gStruck = 1.0 - g;
      lit = lit * (1.0 - g) + vec3(1.0, 0.60, 0.20) * g * uForgive.w * (0.75 + 0.25 * flick); hot += g * uForgive.w * 0.6;
    }
    float any = max(lit.r, lit.b);
    if (sBare > 0.003 || any > 0.01) {
      Floor f = carvedFloor(sP, dpx, dpy, foot, mix(9.0, 1.0, smoothstep(0.1, 0.8, pr)), dA.z * 0.6 + dB.z * 0.4, sBare > 0.003);
      float ice = smoothstep(0.52, 0.66, dC.z + (dA.z - 0.5) * 0.2);
      float held = max(f.carve, f.groove * 0.75) * (1.0 - uHeat * 0.9);                             // snow stays in the letters and joints
      vec3 fc = mix(mix(f.col * mix(1.0, 0.55, uHeat), vec3(0.060, 0.090, 0.130), ice * mix(0.26, 0.6, uHeat)), alb * 0.95, clamp(held, 0.0, 1.0));   // wind-swept and pale, wet and dark once it burns
      float dust = max(smoothstep(0.44, 0.76, dB.z * 0.6 + dA.z * 0.5) * 0.46, 0.72 * (1.0 - smoothstep(0.76, 1.0, pr))) * (1.0 - 0.5 * uHeat); fc = mix(fc, alb, dust);
      alb = mix(alb, fc, sBare); sRough = mix(sRough, mix(f.rough, 0.24, ice * (1.0 - held) * (1.0 - dust)), sBare);
      S = mix(S, f.slope * (1.0 - 0.6 * held) + grain * 0.22, sBare);
      sAO *= 1.0 - sBare * f.groove * 0.35;
      float melt = clamp(f.carve * hot, 0.0, 0.88) * (1.0 - sBare); alb *= 1.0 - melt * vec3(0.72, 0.86, 0.94); sRough = mix(sRough, 0.35, melt);
      S += (dA.xy - 0.5) * melt * 1.2;
      // not paint but coals: crusted dark, with white-hot spots that breathe
      float coal = dB.z * 0.55 + dA.z * 0.45 + 0.06 * sin(uSnowTime * 1.9 + dC.z * 37.0 + dA.z * 9.0);
      float ember = mix(1.0, 0.30 + 1.9 * smoothstep(0.34, 0.66, coal), clamp(uHeat * 1.4, 0.0, 1.0));
      sGlow += lit * ember * (f.carve + f.groove * 0.10 * uHeat) * mix(0.34, 1.0, sBare) + lit * 0.035 * (1.0 - sBare);
    }
  }
  applyStains(alb, sRough, sGlow, sP);
  sNormal = normalize(vec3(-S.x, 1.0, -S.y));
  diffuseColor.rgb = alb;
}
`;
