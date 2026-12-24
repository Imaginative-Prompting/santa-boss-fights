// The first thing you see: a sealed letter on a dark table, lit by a candle that you hold.
// One full-screen shader draws the table, the envelope, the wax, the sheet, the wet ink and the fire.
// No imports, so it can be on screen before the rest of the game has loaded. Used by loading.js.

const VERT = `#version 300 es
in vec2 a; out vec2 uv;
void main(){ uv = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }`;

const NOISE_LIB = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p, float per, float s){
  vec2 i = floor(p), f = fract(p); f = f*f*f*(f*(f*6.-15.)+10.);
  vec2 a = mod(i, per) + s, b = mod(i + 1., per) + s;
  return mix(mix(h21(a), h21(vec2(b.x, a.y)), f.x), mix(h21(vec2(a.x, b.y)), h21(b), f.x), f.y);
}
float fbm(vec2 p, float per, int n, float s){
  float v = 0., a = .5;
  for (int i = 0; i < n; i++) { v += a * vn(p, per, s + float(i) * 17.3); p *= 2.; per *= 2.; a *= .5; }
  return v;
}`;

// Tiling texture, made once. r: paper grain and fibres, g: stains, b: how the fire eats, a: fine grain
const BAKE_NOISE = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
${NOISE_LIB}
float fibres(vec2 u, float n, float s){
  vec2 g = u * n, id = floor(g); float v = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = id + vec2(x, y), k = mod(c, n) + s;
    float r1 = h21(k), r2 = h21(k + 7.7), r3 = h21(k + 3.1), an = r3 * 6.2832;
    vec2 p = g - c - vec2(r1, r2), d = vec2(cos(an), sin(an));
    float al = clamp(dot(p, d), -.62, .62); p -= d * al; p += vec2(-d.y, d.x) * (al * al * (r1 - .5) * 1.2);
    v = max(v, smoothstep(.05, .012, length(p)) * (.35 + .65 * r2));
  }
  return v;
}
void main(){
  float grain = fbm(uv * 64., 64., 4, 3.);
  float f = max(fibres(uv, 18., 5.), max(fibres(uv, 30., 41.) * .8, fibres(uv, 47., 83.) * .55));
  float stain = fbm(uv * 4., 4., 6, 11.);
  float w = fbm(uv * 5., 5., 7, 29.);
  float rid = 1. - abs(2. * fbm(uv * 9., 9., 5, 53.) - 1.);
  o = vec4(clamp(grain * .62 + f * .42, 0., 1.), stain, mix(w, rid, .28), vn(uv * 256., 256., 71.));
}`;

// The seal, made once: normal.xy, height, light that reaches the cracks. Antlers, and his crozier between them.
const BAKE_SEAL = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
${NOISE_LIB}
float seg(vec2 p, vec2 a, vec2 b, float ra, float rb){
  vec2 q = p - a, d = b - a; float t = clamp(dot(q, d) / dot(d, d), 0., 1.);
  return length(q - d * t) - mix(ra, rb, t);
}
float bump(float d, float w){ float t = clamp((.010 - d) / (w + .010), 0., 1.); return mix(t * t * (3. - 2. * t), sqrt(1. - (1. - t) * (1. - t)), .35); }
float join(float a, float b){ float h = clamp(.5 + .5 * (b - a) / .030, 0., 1.); return mix(b, a, h) - .030 * h * (1. - h); }
float edge(vec2 p){
  float t = atan(p.y, p.x), r = length(p);
  float R = .885 + .032 * sin(t * 3. + 1.3) + .026 * sin(t * 5. - .7) + .015 * sin(t * 8. + 2.1) + .008 * sin(t * 15.);
  R += .085 * exp(-pow(abs((t + 1.02) / .2), 2.)) + .06 * exp(-pow(abs((t - 2.5) / .26), 2.)) + .05 * exp(-pow(abs((t + 2.35) / .15), 2.));
  return r - R;
}
float emblem(vec2 p){
  vec2 bp = p; p = p * .94 + vec2(0., -.012);
  vec2 q = vec2(abs(p.x), p.y);
  float a = seg(q, vec2(.045, -.40), vec2(.19, -.315), .036, .044);
  a = join(a, seg(q, vec2(.19, -.315), vec2(.335, -.17), .044, .042));
  a = join(a, seg(q, vec2(.335, -.17), vec2(.42, .03), .042, .037));
  a = join(a, seg(q, vec2(.42, .03), vec2(.415, .22), .037, .030));
  a = join(a, seg(q, vec2(.415, .22), vec2(.33, .40), .030, .013));
  a = join(a, seg(q, vec2(.20, -.31), vec2(.215, -.09), .034, .012));
  a = join(a, seg(q, vec2(.345, -.15), vec2(.265, .085), .034, .012));
  a = join(a, seg(q, vec2(.42, .05), vec2(.535, .20), .030, .011));
  a = join(a, seg(q, vec2(.415, .20), vec2(.27, .275), .028, .011));
  a = join(a, seg(q, vec2(.10, -.375), vec2(.13, -.52), .030, .014));
  a -= .008; float h = bump(a, .050) * .105;
  vec2 c = p - vec2(-.055, 0.);
  float s = seg(c, vec2(0., -.50), vec2(0., .27), .044, .047), al = c.y;
  vec2 k = c - vec2(.112, .27); float an = atan(k.y, k.x);
  if (an > -.75) { float hk = abs(length(k) - .112) - .047; if (hk < s) { s = hk; al = .27 + (3.1416 - an) * .112; } }
  s = min(s, length(k - .112 * vec2(cos(-.75), sin(-.75))) - .047) - .010;
  float band = smoothstep(-.35, .35, sin((al + c.x * .8) * 46.));
  h = max(h * smoothstep(-.004, .030, s), bump(s, .056) * (.135 + .030 * band));
  float bead = 1e9; { float t = atan(bp.y, bp.x), n = 40.; t = (fract(t / 6.2832 * n) - .5) / n * 6.2832; float r = length(bp); bead = length(vec2(r * cos(t) - .612, r * sin(t))) - .022; }
  h = max(h, bump(bead, .026) * .050);
  return h;
}
float height(vec2 p){
  float d = edge(p), r = length(p + vec2(.012, -.01));
  if (d > 0.) return 0.;
  float t = clamp(-d / .15, 0., 1.);
  float b = sqrt(1. - (1. - t) * (1. - t)) * .50;
  float a = atan(p.y, p.x);
  b += .10 * exp(-pow(abs((r - .765) / .06), 2.)) * (.75 + .25 * sin(a * 4. + .5) + .2 * sin(a * 7.));
  float k = smoothstep(.705, .665, r);
  float dish = .35 + .015 * smoothstep(.2, .66, r) + emblem(p + vec2(.012, -.01));
  b = mix(b, dish, k);
  return b + .030 * fbm(p * 2.6 + 9., 512., 2, 2.) + .0035 * fbm(p * 14. + 40., 512., 2, 5.);
}
void main(){
  vec2 p = (uv * 2. - 1.) * 1.08; float e = .0032;
  float h = height(p);
  vec2 g = vec2(height(p + vec2(e, 0.)) - height(p - vec2(e, 0.)), height(p + vec2(0., e)) - height(p - vec2(0., e))) / (2. * e);
  vec3 n = normalize(vec3(-g * .62, 1.));
  float occ = 0.;
  for (int i = 0; i < 16; i++) { float a = float(i) * .3927; vec2 d = vec2(cos(a), sin(a));
    occ += max(0., height(p + d * .022) - h) * 1.4 + max(0., height(p + d * .055) - h) + max(0., height(p + d * .11) - h) * .5; }
  o = vec4(n.xy * .5 + .5, h, clamp(1. - occ * .30, 0., 1.));
}`;

const MAIN = `#version 300 es
precision highp float;
in vec2 uv; out vec4 o;
uniform sampler2D uNoise, uSeal, uInk;
uniform vec2 uRes;
uniform vec3 uL;            // candle: x, y, height
uniform float uT, uFlick, uIn, uProg, uStamp, uBreak, uFlap, uRise, uFront, uUnfold, uWrite, uBurn, uZoom, uShow, uGone;
uniform vec4 uLine[20];     // per line of writing: start, seconds, red?, -
uniform vec2 uFire;

const vec2 E = vec2(1.13, .71);     // envelope, half size
const vec2 SC = vec2(0., -.045);    // seal centre
const float SR = .285;              // seal radius
const vec2 SH = vec2(.80, .93);     // sheet, half size

struct S { vec3 col; vec3 n; float gloss; float spec; vec3 glow; float shade; };

float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
vec4 nz(vec2 p){ return texture(uNoise, p); }

// Soft shadow of something \`h\` above what lies under it: pushed away from the candle.
vec2 shed(vec2 p, float h){ return p - (p - uL.xy) * h / (uL.z + h); }

const vec3 PARCH = vec3(.630, .520, .345);

void paper(inout S s, vec2 p, float tone, float seed){
  vec4 a = nz(p * .55 + seed), b = nz(p * 1.7 + seed * 1.7), c = nz(p * .21 + seed * .3);
  float e = 1. / 1024. * 2.;
  float gx = nz(p * 1.7 + seed * 1.7 + vec2(e, 0.)).r - b.r, gy = nz(p * 1.7 + seed * 1.7 + vec2(0., e)).r - b.r;
  float st = smoothstep(.36, .70, c.g), st2 = smoothstep(.42, .66, a.g);
  s.col = PARCH * tone * mix(1.06, .74, st * .8) * mix(1.03, .86, st2);
  s.col = mix(s.col, s.col * vec3(.80, .66, .48), smoothstep(.56, .74, a.g) * .55);
  s.col *= .90 + .20 * b.r;
  s.n = normalize(vec3(-gx * 1.15 - (c.g - .5) * .12, -gy * 1.15 - (a.g - .5) * .12, 1.));
  s.gloss = 14.; s.spec = .05; s.glow = vec3(0.); s.shade = 1.;
}

// Ink: rgb = place in the line, line number, red?; alpha = how much ink. Times are looked up, so writing costs nothing.
vec3 inkAt(vec2 q, float lod){
  vec4 k = textureLod(uInk, q, lod);
  if (k.a < .02) return vec3(0., -1., 0.);
  vec3 v = k.rgb / k.a; int i = int(v.g * 20.); vec4 L = uLine[clamp(i, 0, 19)];
  float t = uWrite - (L.x + v.r * L.y);
  float red = step(.2, v.b);
  if (v.b > .2 && v.b < .8 && t < 0.) { t += .45; red = 0.; }        // a letter that will be struck out: ink first, then the red line
  return vec3(k.a * smoothstep(0., .05, t), t, red);
}

void ink(inout S s, vec2 q){
  if (q.x < 0. || q.x > 1. || q.y < 0. || q.y > 1. || uWrite <= 0.) return;
  vec3 a = inkAt(q, 0.), hal = inkAt(q, 2.4);
  vec2 px = vec2(1.3) / vec2(textureSize(uInk, 0));
  float gx = inkAt(q + vec2(px.x, 0.), 0.).x - inkAt(q - vec2(px.x, 0.), 0.).x, gy = inkAt(q + vec2(0., px.y), 0.).x - inkAt(q - vec2(0., px.y), 0.).x;
  float wet = exp(-max(a.y, 0.) * .85);
  vec3 dry = mix(vec3(.014, .008, .0055), vec3(.235, .008, .008), a.z), fresh = mix(vec3(.006, .005, .007), vec3(.30, .006, .008), a.z);
  s.col *= 1. - .22 * hal.x * smoothstep(0., 1.4, hal.y);
  float c = clamp(a.x * 1.45, 0., 1.);
  s.col = mix(s.col, mix(dry, fresh, wet), c * mix(.965, 1., wet));
  s.n = normalize(mix(s.n, vec3(-gx * .30, gy * .30, 1.), c * wet));
  s.gloss = mix(s.gloss, mix(20., 110., wet), c); s.spec = mix(s.spec, mix(.004, .040, wet), c);
}

vec4 sealTex(vec2 p){ return texture(uSeal, p / 1.08 * .5 + .5); }

// One piece of wax. p: seal space (radius 1). Returns how much of it covers this pixel.
float wax(inout S s, vec2 p, float turn){
  float grow = mix(.26, 1., smoothstep(0., .92, uProg)), setw = uStamp;
  vec2 q = p / grow; vec4 k = sealTex(q);
  if (max(abs(q.x), abs(q.y)) > 1.07) return 0.;
  float cov = smoothstep(.015, .075, k.b);
  if (cov <= 0.) return 0.;
  float r = length(q);
  vec3 n = vec3(k.rg * 2. - 1., 0.);
  vec2 pool = q * pow(clamp(r, 0., 1.), 5.) * .95 + (nz(q * .10 + uT * .013).gb - .5) * .34 * (1. - setw);
  n.xy = mix(pool, n.xy, setw);
  n.xy = n.xy * rot(-turn); n.z = sqrt(max(.04, 1. - dot(n.xy, n.xy)));
  float hot = 1. - setw, m = nz(q * .16 - uT * .02).g;
  vec3 base = mix(vec3(.265, .0065, .011), vec3(.42, .016, .012), hot);
  base *= mix(1., mix(.42, 1., k.a), setw) * (.82 + .36 * nz(q * .23).g);
  S w; w.col = base; w.n = normalize(n); w.gloss = mix(46., 130., hot); w.spec = mix(.27, .55, hot); w.shade = 1.;
  w.glow = vec3(1., .16, .02) * hot * (.10 + .75 * pow(m, 2.6) * 2.2) * (1.15 - .75 * r);
  s.col = mix(s.col, w.col, cov); s.n = normalize(mix(s.n, w.n, cov)); s.gloss = mix(s.gloss, w.gloss, cov);
  s.spec = mix(s.spec, w.spec, cov); s.glow = mix(s.glow, w.glow, cov); s.shade = mix(s.shade, 1., cov);
  return cov;
}

float jag(float t){ return .050 * sin(t * 5.3 + .8) + .034 * (abs(fract(t * 2.7 + .13) - .5) * 4. - 1.) + .016 * (abs(fract(t * 8.1 + .4) - .5) * 4. - 1.); }
float crack(vec2 p){ vec2 d = vec2(.966, .259); return dot(p, vec2(-d.y, d.x)) + jag(dot(p, d)); }

float flapD(vec2 e, float tip){ // the triangle that closes the envelope; <0 inside
  vec2 n = normalize(vec2(E.y - tip, E.x)); float x = sqrt(e.x * e.x + .0022) ;
  return max(dot(vec2(x, tip - e.y), n), e.y - E.y);
}

void crease(inout S s, float d, vec2 dir, float w, float k){ // paper edge that catches the light
  float a = smoothstep(w, 0., abs(d));
  s.n = normalize(s.n + vec3(dir * a * k, 0.)); s.col *= 1. + .10 * a;
}

void main(){
  float asp = uRes.x / uRes.y;
  vec2 p = (uv * 2. - 1.) * vec2(asp, 1.) / uZoom;
  vec2 sp = p;
  S s;

  // the table: old oak, almost black
  vec2 wp = p * vec2(.13, 1.05) + vec2(.0, .31);
  float plank = floor(p.y / .62 + .37), pf = fract(p.y / .62 + .37);
  wp.x += plank * .37; vec4 w1 = nz(wp * .55), w2 = nz(wp * vec2(1., 3.1)), w3 = nz(p * .5);
  float gr = w1.g * .6 + w2.g * .4;
  s.col = vec3(.040, .024, .015) * mix(.62, 1.40, smoothstep(.30, .70, gr)) * (.7 + .6 * w3.g);
  float gap = smoothstep(.0, .012, pf) * smoothstep(1., .988, pf);
  s.col *= mix(.12, 1., gap);
  s.n = normalize(vec3(-(w2.r - .45) * .10, -(gr - nz((wp + vec2(0., .004)) * .55).g) * 1.6 - (1. - gap) * .5, 1.));
  float fine = nz(vec2(p.x * .10 + plank * .21, p.y * 3.3)).r * .6 + nz(vec2(p.x * .31 + plank * .4, p.y * 7.1)).r * .4; float pore = nz(vec2(p.x * .55 + plank * .3, p.y * 11.7)).a * .5 + nz(vec2(p.x * .9, p.y * 6.3)).r * .5; s.col *= (.34 + 1.35 * fine) * mix(.62, 1.22, smoothstep(.25, .62, pore)); s.n = normalize(s.n + vec3(0., (fine - .42) * .55, 0.));
  s.gloss = 22.; s.spec = .040 * gap * (.4 + fine); s.glow = vec3(0.); s.shade = 1.;

  // ---- envelope
  float ang = -.030;
  vec2 eo = vec2(0., .062) + vec2(0., -1.27) * uFront * uFront;
  vec2 e = (p - eo) * rot(ang);
  float env = box(e, E, .018);
  float lift = .018;
  s.shade *= 1. - .82 * smoothstep(.085, -.02, box((shed(p, .06) - eo) * rot(ang), E, .02));

  float fa = uFlap * 3.02, ca = cos(fa), sa = sin(fa);
  float tip = SC.y - .13;
  // the flap stands up or lies open behind everything
  if (uFlap > 0.) {
    float sy = (E.y - e.y) / (abs(ca) < .02 ? .02 : ca);
    vec2 f = vec2(e.x / (1. + .20 * sa * sy), E.y - sy);
    float d = flapD(f, tip);
    if (ca < 0. && sy > 0.) {
      s.shade *= 1. - .6 * smoothstep(.07, -.01, flapD(f + vec2((e.x - uL.x) * .03, .035), tip)) * step(env, 9.);
      if (d < 0.) { paper(s, f, .74, .63); s.n = normalize(vec3(s.n.x, s.n.y + sa * .9, max(.12, -ca))); s.shade = 1.; crease(s, d, vec2(0., 1.), .006, .8); }
    }
  }
  float px = 1.6 / uRes.y / uZoom;
  float envA = smoothstep(px, -px, env);
  if (envA > 0.) { // inside of the envelope
    S i; paper(i, e, .50, .41); i.shade = uFlap > 0. ? .55 : 1.;
    s.col = mix(s.col, i.col, envA); s.n = i.n; s.gloss = i.gloss; s.spec = i.spec; s.shade = mix(s.shade, i.shade, envA);
  }

  // ---- the sheet: first folded inside, then in front, then open
  vec2 so = mix(vec2(0., .02) + vec2(0., .98) * uRise, vec2(0., -.005), uFront);
  float ss = mix(.92, 1., uFront), sa2 = mix(ang, .008, uFront);
  vec2 q = (p - so) * rot(sa2) / ss;
  float H = SH.y / 1.5;                         // height of one third of it
  vec2 half3 = vec2(SH.x + .19 * (1. - uUnfold) * (1. - uFront), H * .5);
  float un1 = smoothstep(0., .75, uUnfold), un2 = smoothstep(.25, 1., uUnfold);
  bool sheetOn = uRise > .001;
  S sh; float shA = 0.; float shD = 9.; vec2 sq = q; float fold = 0.;
  if (sheetOn) {
    float dk = (nz(q * vec2(.9, .9) + .2).g - .5) * .020 + (nz(q * 2.9).r - .5) * .008;   // deckled edge
    // middle third
    float dm = max(abs(q.x) - half3.x + dk * uUnfold, abs(q.y) - half3.y - .004 * uUnfold);
    float a1 = (1. - un1) * 3.0, a2 = (1. - un2) * 3.0, c1 = cos(a1), c2 = cos(a2);
    // top third turns about y = +H/2, bottom third about y = -H/2
    float t1 = (q.y - H * .5) / (abs(c1) < .02 ? .02 : c1), t2 = (-H * .5 - q.y) / (abs(c2) < .02 ? .02 : c2);
    float w1p = half3.x * (1. + .10 * sin(a1) * clamp(t1, 0., H)), w2p = half3.x * (1. + .10 * sin(a2) * clamp(t2, 0., H));
    float d1 = max(max(-t1, t1 - H + dk * uUnfold), abs(q.x) - w1p + dk * uUnfold), d2 = max(max(-t2, t2 - H + dk * uUnfold), abs(q.x) - w2p + dk * uUnfold);
    paper(sh, q, 1., .11); shD = dm; shA = smoothstep(px, -px, dm);
    float nyA = 0.;
    if (d2 < 0.) { bool front = c2 > 0.; sq = vec2(q.x, -H * .5 - t2); paper(sh, sq + (front ? 0. : 3.3), front ? 1. : .82, .11); nyA = -sin(a2) * .85; shA = 1.; shD = min(shD, d2); if (!front) fold = 1.; }
    if (d1 < 0.) { bool front = c1 > 0.; sq = vec2(q.x, H * .5 + t1); paper(sh, sq + (front ? 0. : 5.1), front ? 1. : .86, .11); nyA = sin(a1) * .85; shA = 1.; shD = min(shD, d1); if (!front) fold = 1.; }
    sh.n = normalize(vec3(sh.n.x, sh.n.y + nyA, sh.n.z));
    // the two folds stay in the paper
    float y1 = q.y - H * .5, y2 = q.y + H * .5;
    sh.n = normalize(sh.n + vec3(0., (smoothstep(.030, 0., y1) * step(0., y1) - smoothstep(.030, 0., -y1) * step(y1, 0.)) * .20 + (smoothstep(.030, 0., y2) * step(0., y2) - smoothstep(.030, 0., -y2) * step(y2, 0.)) * .20, 0.) * uUnfold);
    sh.col *= 1. - .10 * uUnfold * (smoothstep(.006, 0., abs(y1)) + smoothstep(.006, 0., abs(y2)));
    // browned towards the edges
    float ed = box(q, SH, .01) + dk;
    sh.col *= mix(vec3(1.), vec3(.60, .44, .28), smoothstep(-.14, .0, ed) * .75 * uUnfold);
    sh.col *= 1. - .35 * smoothstep(-.012, 0., ed) * uUnfold;
    if (fold < .5) ink(sh, vec2(q.x / (2. * SH.x) + .5, .5 - q.y / (2. * SH.y)));
  }
  float shSh = 0.;
  if (sheetOn) {
    vec2 qs = (shed(p, .05 + .05 * uFront) - so) * rot(sa2) / ss;
    float hy = mix(H * .5, SH.y, uUnfold);
    shSh = .72 * smoothstep(.10, -.03, box(qs, vec2(half3.x, hy), .02));
  }
  if (sheetOn && uFront < .02) { s.shade *= 1. - shSh * .7; if (shA > 0.) { s.col = mix(s.col, sh.col, shA); s.n = sh.n; s.gloss = sh.gloss; s.spec = sh.spec; s.shade = mix(s.shade, 1., shA); s.glow *= 1. - shA; } }

  // ---- the pocket: two sides, then the bottom flap over them
  float side = dot(vec2(abs(e.x) - .10, -abs(e.y - .05)), normalize(vec2(E.y, -E.x)));
  vec2 bn = normalize(vec2(E.y + .02, E.x)); float bx = sqrt(e.x * e.x + .004);
  float bot = dot(vec2(bx, e.y - .03), bn);
  float mouth = dot(vec2(bx, -(e.y + .10)), normalize(vec2(E.y + .10, E.x)));  // opening left by the open flap
  float pocket = max(env, -mouth - .0 );
  float pk = smoothstep(px, -px, max(env, -dot(vec2(bx, E.y - e.y), vec2(0., 1.))));
  if (pk > 0. && (mouth > 0. || bot < 0.)) {
    S f; paper(f, e, .80, .27); f.shade = 1.;
    crease(f, mouth, normalize(vec2(sign(e.x) * E.y, -E.x)), .006, -.5);
    f.shade *= 1. - .55 * smoothstep(.055, .0, bot) * step(0., bot);
    if (bot < 0.) { paper(f, e + 1.7, .86, .77); f.shade = 1.; crease(f, bot, vec2(bn.x * sign(e.x), bn.y), .007, .75); }
    s.col = mix(s.col, f.col, pk); s.n = f.n; s.gloss = f.gloss; s.spec = f.spec; s.shade = mix(s.shade, f.shade, pk); s.glow *= 1. - pk;
  }
  // the closed flap lies on top until it has turned half way
  if (ca > 0.) {
    float sy = (E.y - e.y) / max(ca, .02);
    vec2 f = vec2(e.x / (1. + .20 * sa * sy), E.y - sy);
    float d = flapD(f, tip);
    vec2 cs = shed(p, .018 + .30 * sa) - eo; cs = cs * rot(ang);
    float sys = (E.y - cs.y) / max(ca, .02);
    if (env < 0.) s.shade *= 1. - .66 * smoothstep(.030 + .10 * sa, -.015, flapD(vec2(cs.x / (1. + .20 * sa * sys), E.y - sys), tip));
    if (d < 0. && sy >= 0.) {
      paper(s, f + 4.1, .93, .53); s.shade = 1.; s.glow = vec3(0.);
      s.n = normalize(vec3(s.n.x, s.n.y - sa * .85, max(.15, ca)));
      vec2 fn = normalize(vec2((E.y - tip) * sign(e.x), -E.x)); crease(s, d, fn, .008, .9);
    }
  }

  // ---- the ring of gold ink that fills while the game loads
  vec2 sc = e - SC; float rr = length(sc);
  float ringA = (1. - smoothstep(.0, .25, uBreak)) * uShow;
  if (ringA > 0.) {
    float th = atan(sc.x, sc.y); th = th < 0. ? th + 6.28319 : th;
    float done = smoothstep(.0, -.012, th - uProg * 6.30), R = SR * 1.27;
    float line = smoothstep(px * 1.2, -px * .4, abs(rr - R) - .0032 - .0022 * nz(sc * 1.3).g);
    float thin = smoothstep(px, -px, abs(rr - R) - .0006) * .45;
    float tick = smoothstep(px, -px, abs(rr - R - .017) - .0065) * smoothstep(.10, .06, abs(fract(th / 6.28319 * 24.) - .5) * 6.2832 * R / 24. / .012 * .1 + .0);
    float g = line * done;
    s.col = mix(s.col, s.col * .45, thin * (1. - done) * ringA);
    vec3 gold = vec3(.66, .40, .115);
    s.col = mix(s.col, gold, g * ringA); s.gloss = mix(s.gloss, 40., g * ringA); s.spec = mix(s.spec, 1.0, g * ringA);
    s.n = normalize(mix(s.n, vec3((nz(sc * 3.7).ra - .5) * .85, 1.), g * ringA));
    float head = exp(-pow(abs(length(sc - R * vec2(sin(uProg * 6.2832), cos(uProg * 6.2832))) / .016), 2.)) * (1. - uStamp);
    s.glow += vec3(1., .52, .14) * head * 1.6 * ringA;
  }

  // ---- the seal
  float gone = clamp(uFront * 1.4, 0., 1.);
  if (uIn > .0) {
    float grow = mix(.26, 1., smoothstep(0., .92, uProg));
    if (uBreak <= 0.) {
      vec2 ssh = (shed(p, .035) - eo) * rot(ang) - SC;
      s.shade *= 1. - .78 * smoothstep(.055, -.03, length(ssh) - SR * .90 * grow);
      s.glow += vec3(1., .13, .015) * (1. - uStamp) * .22 * exp(-max(0., rr - SR * .85 * grow) * 13.) * s.col * 9.;
      wax(s, sc / SR, 0.);
    } else {
      float k = uBreak, op = smoothstep(.10, 1., k);
      // lower piece stays on the pocket and slips a little
      vec2 l = (sc - vec2(.012, -.050) * op) * rot(-.10 * op) / SR;
      float cl = crack(l);
      float width = .010 + .012 * smoothstep(0., .1, k);
      vec2 lsh = (shed(p, .035) - eo) * rot(ang) - SC - vec2(.012, -.050) * op;
      s.shade *= 1. - .70 * smoothstep(.05, -.03, length(lsh) - SR * .9) * smoothstep(.03, -.03, crack(lsh / SR));
      S b = s; float cv = wax(b, l, -.10 * op);
      float ml = smoothstep(width * .5 + .006, width * .5 - .006, cl + width * .5) ;
      float rim = smoothstep(.05, .0, abs(cl)) * cv;
      b.n = normalize(b.n + vec3(-.2, .9, 0.) * rim); b.col *= 1. + .5 * rim;
      s.col = mix(s.col, b.col, cv * ml); s.n = normalize(mix(s.n, b.n, cv * ml)); s.gloss = mix(s.gloss, b.gloss, cv * ml); s.spec = mix(s.spec, b.spec, cv * ml); s.shade = mix(s.shade, 1., cv * ml);
      // upper piece goes with the flap
      if (ca > .03) {
        float sy = (E.y - e.y) / max(ca, .02);
        vec2 f = vec2(e.x / (1. + .20 * sa * sy), E.y - sy) - SC - vec2(-.010, .030) * op;
        vec2 u = f * rot(.05 * op) / SR; float cu = crack(u);
        S c = s; float cw = wax(c, u, .05 * op), mu = smoothstep(-.006, .006, cu - width * .5);
        float rm = smoothstep(.05, .0, abs(cu)) * cw;
        c.n = normalize(c.n + vec3(.2, -.9, 0.) * rm - vec3(0., sa * .8, 0.)); c.col *= 1. + .5 * rm;
        s.col = mix(s.col, c.col, cw * mu); s.n = normalize(mix(s.n, c.n, cw * mu)); s.gloss = mix(s.gloss, c.gloss, cw * mu); s.spec = mix(s.spec, c.spec, cw * mu); s.shade = mix(s.shade, 1., cw * mu);
      }
      // crumbs
      for (int i = 0; i < 16; i++) {
        float fi = float(i), r1 = h21(vec2(fi, 3.1)), r2 = h21(vec2(fi, 8.7)), r3 = h21(vec2(fi, 1.9));
        vec2 dir = normalize(vec2((r1 - .5) * 2.2, (r2 - .5) * 1.5)); float tt = 1. - exp(-k * 5.);
        vec2 c0 = SC + vec2((r1 - .5) * 1.7, (r2 - .5) * .35) * SR + dir * tt * (.05 + .42 * r3 * r3);
        vec2 cp = (e - c0) * rot(r2 * 6. + tt * 5. * (r1 - .5)); float sz = .0045 + .012 * r3 * r3;
        float cd = max(abs(cp.x) * (.8 + r1), max(cp.y * .9 + cp.x * .4, -cp.y)) - sz, ca2 = smoothstep(px, -px, cd) * step(.02, k);
        s.shade *= 1. - .5 * smoothstep(.010, -.004, cd + .001) * (1. - ca2) * step(.02, k);
        s.col = mix(s.col, vec3(.36, .010, .014), ca2); s.n = normalize(mix(s.n, vec3(cp / sz * .5, 1.), ca2)); s.gloss = mix(s.gloss, 50., ca2); s.spec = mix(s.spec, .10, ca2); s.shade = mix(s.shade, 1., ca2);
      }
    }
  }

  if (sheetOn && uFront >= .02) {
    s.shade *= 1. - shSh;
    s.col = mix(s.col, sh.col, shA); s.n = normalize(mix(s.n, sh.n, shA)); s.gloss = mix(s.gloss, sh.gloss, shA); s.spec = mix(s.spec, sh.spec, shA); s.shade = mix(s.shade, 1., shA); s.glow *= 1. - shA;
  }

  // ---- light: one candle, and the moon from a window behind you
  vec3 toL = vec3(uL.xy - p, uL.z); float d2 = dot(toL, toL); vec3 L = toL / sqrt(d2), V = vec3(0., 0., 1.);
  float nl = max(dot(s.n, L), 0.), att = 1. / (.52 + .98 * d2);
  vec3 cand = vec3(1., .605, .320) * 1.90 * uFlick * att;
  vec3 Hh = normalize(L + V); float hl = pow(max(dot(s.n, Hh), 0.), s.gloss) * s.spec * (s.gloss * .06 + .5);
  vec3 M = normalize(vec3(-.62, .66, .42)); float ml2 = max(dot(s.n, M), 0.);
  vec3 moon = vec3(.115, .175, .34) * .27;
  float wrap = .5 + .5 * dot(s.n, L);
  vec3 c = s.col * (cand * nl * s.shade + moon * (.42 + ml2) * mix(.45, 1., s.shade));
  c += s.col * s.col * wrap * cand * .14 * s.shade;
  c += cand * hl * s.shade * 1.1 + moon * pow(max(dot(s.n, normalize(M + V)), 0.), s.gloss) * s.spec * .9;
  c += s.glow;
  c *= uIn;

  // ---- fire
  float alpha = 1.;
  if (uBurn > 0.) {
    float n = nz(p * .34 + .17).b * .62 + nz(p * 1.15 + .4).b * .26 + nz(p * 3.3).b * .12;
    float far = length((p - uFire) * vec2(.80, 1.)) / 2.6;
    float f = uBurn * 1.72 - (n * .62 + far * .82) + .14;
    float ch = smoothstep(-.155, -.040, f), em = smoothstep(-.021, -.001, f), hole = smoothstep(.0, .007, f);
    c *= mix(vec3(1.), vec3(.46, .30, .19), smoothstep(-.30, -.12, f)) * mix(1., .045, ch);
    float fl = nz(p * 2.1 + vec2(uT * .05, -uT * .4)).g;
    c += vec3(1., .20, .022) * em * (.35 + 3.0 * fl * fl * 2.2) + vec3(1., .46, .12) * smoothstep(-.007, .003, f) * 1.7;
    c += vec3(1., .26, .04) * exp(-abs(min(f, 0.)) * 13.) * .11;
    alpha = 1. - hole; c *= alpha;
    // sparks and ash go up with the heat
    for (int k = 0; k < 3; k++) {
      float fk = float(k), sc2 = 9. + fk * 6.; vec2 g = p * sc2; g.y -= uT * (3.6 + fk * 1.3) ; g.x += sin(uT * 1.7 + g.y * .45 + fk) * .35;
      vec2 id = floor(g), cc = fract(g) - .5; float r = h21(id + fk * 31.); cc -= (vec2(h21(id + 4.4), h21(id + 9.2)) - .5) * .7;
      float lit = step(.66, r) * smoothstep(.10, -.02, abs(f - .10) - .09) * (.4 + .6 * sin(uT * 19. + r * 40.));
      float dot1 = smoothstep(.085, .0, length(cc * vec2(1.25, .8))) * max(lit, 0.);
      c += vec3(1., .42, .09) * dot1 * 3.2 * (1. - uGone); alpha = max(alpha, min(dot1, 1.) * (1. - uGone));
    }
  }

  // film: soft shoulder, grain
  c = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14);
  float vg = 1. - .34 * dot(sp * vec2(.5, .72), sp * vec2(.5, .72));
  c *= clamp(vg, 0., 1.);
  c = pow(clamp(c, 0., 1.), vec3(1. / 2.2));
  c += (h21(gl_FragCoord.xy + fract(uT) * 91.) - .5) * .022 * alpha;
  o = vec4(max(c, 0.) * 1., alpha);
}`;

const MAIN_SRC = MAIN.replace('struct S {', NOISE_LIB.split('float vn(')[0] + '\nstruct S {');

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ramp = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** What moves by itself: the flame, the candle that follows your hand, the wax that grows with the loading.
 *  v: the values the shader reads. s: { phase, target 0..1, aim {x,y} | null, shake } */
export function ambient(v, dt, s) {
  v.T += dt; const T = v.T, reading = s.phase === 'write' || s.phase === 'read';
  v.In = ramp(0, .7, T); v.Show = ramp(.15, .8, T);
  if (s.phase === 'load') { v.Prog += (s.target - v.Prog) * (1 - Math.exp(-dt * 7)); v.Prog = Math.min(s.target, v.Prog + dt * .12); }
  else v.Prog = Math.min(1, v.Prog + dt * 3);
  const x = s.aim ? s.aim.x : reading ? -.34 + .12 * Math.sin(T * .4) : -.44 + .16 * Math.sin(T * .43);
  const y = s.aim ? s.aim.y : reading ? .50 + .08 * Math.sin(T * .55) : .36 + .10 * Math.sin(T * .61 + 1);
  const k = 1 - Math.exp(-dt * (s.aim ? 7 : 1.6));
  v.lx += (x - v.lx) * k; v.ly += (y - v.ly) * k; v.lz += ((reading ? .74 : .52) + .012 * Math.sin(T * 11) - v.lz) * (1 - Math.exp(-dt * 6));
  v.Flick = 1 + .045 * Math.sin(T * 9.1) * Math.sin(T * 3.7 + 1) + .035 * Math.sin(T * 23.7 + Math.sin(T * 7)) + .05 * Math.sin(T * 1.9) * Math.sin(T * 5.3) - (s.shake || 0) * .25;
}

/** What happens to the letter: phase, and seconds since it began. Runs the same in the worker and on the page. */
export function timeline(v, phase, t, dt) {
  let zoom = 1.04, kick = 0, k = 2.5;
  if (phase === 'load') zoom = 1.04 + .015 * Math.sin(v.T * .2);
  else v.Stamp = phase === 'stamp' ? ramp(0, .16, t) : 1;
  if (phase === 'stamp') kick = .035 * Math.exp(-t * 9) * Math.sin(t * 34);
  else if (phase === 'wait') zoom = 1.04 + .012 * (1 - Math.cos(t * .5));
  else if (phase === 'open') {
    v.Break = clamp01(t / .5); v.Flap = ramp(.26, .82, t); v.Rise = ramp(.58, 1.12, t); v.Front = ramp(1.02, 1.5, t); v.Unfold = ramp(1.12, 1.92, t);
    zoom = 1.04 - .04 * ramp(1, 1.7, t); kick = .03 * Math.exp(-t * 11) * Math.min(1, t * 30); k = 10;
  } else if (phase === 'write' || phase === 'read' || phase === 'burn') {
    const e = 1 - Math.exp(-dt * 13);          // a skipped opening glides into place
    v.Break += (1 - v.Break) * e; v.Flap += (1 - v.Flap) * e; v.Rise += (1 - v.Rise) * e; v.Front += (1 - v.Front) * e; v.Unfold += (1 - v.Unfold) * e;
    v.Write += dt; zoom = 1 + .016 * ramp(0, 14, v.Write);
    if (phase === 'burn') { v.Burn = Math.pow(clamp01(t / 1.9), 1.15); v.Gone = ramp(1.75, 2.35, t); }
  }
  v.z += (zoom - v.z) * (1 - Math.exp(-dt * k)); v.Zoom = v.z + kick;
}

export function createDesk(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, powerPreference: 'high-performance' });
  if (!gl) return null;

  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const program = (frag) => {
    const p = gl.createProgram();
    const v = shader(gl.VERTEX_SHADER, VERT), f = shader(gl.FRAGMENT_SHADER, frag);
    gl.attachShader(p, v); gl.attachShader(p, f); gl.bindAttribLocation(p, 0, 'a'); gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('desk shader: ' + (gl.getShaderInfoLog(f) || gl.getProgramInfoLog(p)));
    const loc = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace('[0]', ''); loc[name] = gl.getUniformLocation(p, name); }
    return { p, loc };
  };
  const vb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.disable(gl.BLEND);

  const texture = (wrap) => {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return t;
  };
  const bake = (frag, size, wrap) => {
    const t = texture(wrap); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    const pr = program(frag); gl.useProgram(pr.p); gl.viewport(0, 0, size, size); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteProgram(pr.p);
    gl.bindTexture(gl.TEXTURE_2D, t); gl.generateMipmap(gl.TEXTURE_2D);
    return t;
  };
  const noise = bake(BAKE_NOISE, 1024, gl.REPEAT);
  const seal = bake(BAKE_SEAL, 768, gl.CLAMP_TO_EDGE);
  const ink = texture(gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); gl.generateMipmap(gl.TEXTURE_2D);
  const main = program(MAIN_SRC), u = main.loc;
  const lines = new Float32Array(80);

  return {
    gl,
    /** The writing: a canvas whose colours are times (see layout() in loading.js), and when each line starts. */
    setInk(source, times) {
      gl.bindTexture(gl.TEXTURE_2D, ink);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      gl.generateMipmap(gl.TEXTURE_2D);
      lines.fill(1e6); times.forEach((l, i) => { if (i < 20) { lines[i * 4] = l.start; lines[i * 4 + 1] = l.dur; } });
    },
    render(v) {
      const w = canvas.width, h = canvas.height;
      gl.viewport(0, 0, w, h); gl.useProgram(main.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, noise); gl.uniform1i(u.uNoise, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, seal); gl.uniform1i(u.uSeal, 1);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, ink); gl.uniform1i(u.uInk, 2);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform2f(u.uRes, w, h); gl.uniform3f(u.uL, v.lx, v.ly, v.lz); gl.uniform2f(u.uFire, v.fx, v.fy);
      gl.uniform4fv(u.uLine, lines);
      for (const k of ['T', 'Flick', 'In', 'Prog', 'Stamp', 'Break', 'Flap', 'Rise', 'Front', 'Unfold', 'Write', 'Burn', 'Zoom', 'Show', 'Gone']) {
        const loc = u['u' + k]; if (loc) gl.uniform1f(loc, v[k]);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
