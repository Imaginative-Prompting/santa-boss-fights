// Big ink words, really written: every letter is a set of pen strokes, swept with a broad nib held at 40 degrees.
// The strokes are drawn once into a texture that stores WHEN each spot of ink touches the page, so the shader can write
// the word live, keep the fresh ink wet, let it run down, and burn a line of light through it. Plain library file.
//
//   layoutWord('Naughty', {tail:true})      -> {strokes:[{pts:[{x,y,w,t}], angle}], width, dur, tail:{x0,x1,y,t0}}   units: x-height = 1
//   wordStamps('Nice', size)                -> {stamps:[{x,y,w,angle,t}], width, height, base}  pixels, y down, t 0..1
//   createInkScreen(canvas, {word, tail})   -> {resize(w,h), render(o), layout}

const NIB = 0.262;               // nib width in x-heights
const THICK = 0.03;              // nib thickness
const ANGLE = (40 * Math.PI) / 180;

// One entry per letter. a = advance. s = strokes: d = path (y up, baseline 0, x-height 1), w = nib width along the stroke,
// v = speed, dry = how empty the pen is at the end of the stroke.
const GLYPHS = {
  N: { a: 1.44, s: [
    { d: 'M -.10 1.18 C -.06 1.52 .20 1.72 .44 1.50 C .56 1.38 .52 1.20 .52 1.02 L .52 .46 C .52 .14 .30 -.14 -.18 -.06', w: [0.55, 1, 1, 1, 0.35], dry: 0.35 },
    { d: 'M .40 1.66 C .56 1.60 .62 1.46 .70 1.26 L 1.17 .06', w: [0.8, 1.08, 1.08] },
    { d: 'M .97 1.60 C 1.10 1.62 1.20 1.54 1.20 1.36 L 1.20 .04', w: [0.7, 1, 1] },
    { d: 'M 1.12 1.52 C 1.24 1.74 1.42 1.76 1.56 1.62', w: [0.7, 0.4] },
    { d: 'M .24 1.16 L .24 .30', w: [0.2, 0.2], v: 1.6 },
    { d: 'M .17 .80 L .31 .68', w: [0.55, 0.55] },
  ] },
  a: { a: 0.93, s: [
    { d: 'M .10 .80 C .18 .96 .36 1.02 .50 .92 L .62 .80 L .62 .20 L .73 .06 L .90 .20', w: [0.8, 1, 1, 1, 0.9, 0.5] },
    { d: 'M .60 .62 L .30 .52 C .16 .46 .13 .38 .13 .28 L .13 .20 L .27 .05 L .58 .28', w: [0.5, 0.9, 1, 1, 0.55] },
  ] },
  u: { a: 0.98, s: [
    { d: 'M .02 .93 L .16 .79 L .16 .24 L .30 .06 L .60 .28', w: [0.95, 1, 1, 1, 0.5] },
    { d: 'M .50 .95 L .65 .80 L .65 .20 L .77 .06 L .94 .20', w: [0.95, 1, 1, 0.95, 0.5] },
  ] },
  g: { a: 0.96, s: [
    { d: 'M .46 .98 L .16 .76 L .16 .30 L .31 .08 L .60 .30', w: [0.8, 1, 1, 1, 0.55] },
    { d: 'M .40 .99 L .63 .80 L .63 .02 C .63 -.36 .38 -.52 .12 -.50 C -.02 -.49 -.10 -.42 -.14 -.32', w: [0.9, 1, 1, 0.9, 0.45] },
    { d: 'M .58 .90 C .70 .84 .78 .96 .94 .98', w: [0.8, 0.55] },
  ] },
  h: { a: 0.96, s: [
    { d: 'M .00 1.60 L .16 1.46 L .16 .20 L .30 .03', w: [0.95, 1, 1, 0.9] },
    { d: 'M .16 1.52 C .26 1.70 .36 1.72 .46 1.62', w: [0.6, 0.35] },
    { d: 'M .16 .74 L .44 .97 L .64 .80 L .64 .34 C .64 .06 .52 -.16 .28 -.30', w: [0.5, 0.95, 1, 1, 0.35], dry: 0.3 },
  ] },
  t: { a: 0.70, s: [
    { d: 'M .24 1.36 L .22 1.10 L .22 .24 L .36 .05 L .62 .24', w: [0.7, 1, 1, 1, 0.45] },
    { d: 'M -.06 .88 C .10 .98 .34 .88 .60 .97', w: [0.85, 0.9], v: 1.3 },
  ] },
  y: { a: 1.0, s: [
    { d: 'M .02 .93 L .16 .79 L .16 .26 L .31 .06 L .62 .30', w: [0.95, 1, 1, 1, 0.55] },
    { d: 'M .52 .95 L .67 .80 L .67 .10 C .67 -.26 .44 -.50 .10 -.56', w: [0.95, 1, 1, 1, 0.55] },
  ] },
  i: { a: 0.52, s: [
    { d: 'M .02 .93 L .16 .79 L .16 .20 L .28 .06 L .46 .20', w: [0.95, 1, 1, 0.95, 0.5] },
    { d: 'M .08 1.44 L .24 1.28', w: [0.95, 0.95] },
  ] },
  c: { a: 0.74, s: [
    { d: 'M .46 .98 L .16 .76 L .16 .28 L .32 .05 L .66 .30', w: [0.8, 1, 1, 1, 0.5] },
    { d: 'M .36 .98 C .48 .98 .54 .92 .64 .80', w: [0.9, 1] },
  ] },
  e: { a: 0.76, s: [
    { d: 'M .46 .98 L .16 .76 L .16 .28 L .32 .05 L .68 .30', w: [0.8, 1, 1, 1, 0.5] },
    { d: 'M .36 .99 L .60 .80 L .56 .60 L .18 .46', w: [0.9, 1, 0.9, 0.5] },
  ] },
};

const num = /-?\d*\.?\d+/g;
/** Path string -> dense points, evenly spaced. */
function sample(d, step) {
  const raw = [], cmds = d.match(/[MLC][^MLC]*/g);
  let px = 0, py = 0;
  for (const c of cmds) {
    const n = c.slice(1).match(num).map(Number);
    if (c[0] === 'M') { px = n[0]; py = n[1]; raw.push([px, py]); continue; }
    if (c[0] === 'L') { raw.push([n[0], n[1]]); px = n[0]; py = n[1]; continue; }
    for (let i = 1; i <= 40; i++) {
      const t = i / 40, u = 1 - t;
      raw.push([u * u * u * px + 3 * u * u * t * n[0] + 3 * u * t * t * n[2] + t * t * t * n[4], u * u * u * py + 3 * u * u * t * n[1] + 3 * u * t * t * n[3] + t * t * t * n[5]]);
    }
    px = n[4]; py = n[5];
  }
  const out = [{ x: raw[0][0], y: raw[0][1], s: 0 }];
  let s = 0;
  for (let i = 1; i < raw.length; i++) {
    const [ax, ay] = raw[i - 1], [bx, by] = raw[i], L = Math.hypot(bx - ax, by - ay);
    if (L < 1e-6) continue;
    const n = Math.max(1, Math.ceil(L / step));
    for (let k = 1; k <= n; k++) out.push({ x: ax + ((bx - ax) * k) / n, y: ay + ((by - ay) * k) / n, s: s + (L * k) / n });
    s += L;
  }
  return out;
}
const widthAt = (w, f) => { const p = f * (w.length - 1), i = Math.min(w.length - 2, Math.floor(p)); return w[i] + (w[i + 1] - w[i]) * (p - i); };

let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

/** Writes the word on an endless page. Times in seconds; o.dur = seconds for the letters, the tail comes on top. */
export function layoutWord(word, o = {}) {
  seed = 7;
  const gap = o.gap ?? 0.1, strokes = [];
  let x = 0;
  for (const ch of word) {
    const g = GLYPHS[ch]; if (!g) { x += 0.5; continue; }
    for (const st of g.s) {
      const pts = sample(st.d, 0.02), len = pts[pts.length - 1].s || 1e-3;
      for (const p of pts) { p.f = p.s / len; p.x += x; p.w = widthAt(st.w, p.f); }
      strokes.push({ pts, len, v: st.v || 1, dry: st.dry || 0.12, angle: ANGLE, letter: ch });
    }
    x += g.a + gap;
  }
  const width = x - gap;
  // The pen: quick on long strokes, a short lift between two of them.
  let t = 0; const lift = 0.05;
  for (const st of strokes) {
    const T = (0.10 + st.len * 0.16) / st.v;
    for (const p of st.pts) p.t = t + T * (0.65 * p.f + 0.35 * p.f * p.f * (3 - 2 * p.f));
    t += T + lift;
  }
  const k = (o.dur ?? 1.35) / t;
  for (const st of strokes) for (const p of st.pts) p.t *= k;
  let dur = o.dur ?? 1.35, tail = null;
  if (o.tail) {
    // The last stroke runs on: back under the whole word, in one fast sweep.
    const last = strokes[strokes.length - 1], e = last.pts[last.pts.length - 1], x1 = e.x, x0 = -0.34, y = -0.80;
    const d = `M ${e.x.toFixed(3)} ${e.y.toFixed(3)} C ${(x1 - 0.6).toFixed(3)} -.70 ${(x1 - 1.3).toFixed(3)} -.90 ${(x1 - 2.4).toFixed(3)} -.86 C ${(x1 - 3.6).toFixed(3)} -.80 ${(x0 + 1.6).toFixed(3)} -.72 ${x0} ${y + 0.02}`;
    const pts = sample(d, 0.02), len = pts[pts.length - 1].s, T = o.tailDur ?? 0.34;
    for (const p of pts) { p.f = p.s / len; p.w = 0.55 - 0.17 * Math.min(1, p.f * 3) + 0.05 * Math.sin(p.f * 9) - 0.2 * Math.max(0, p.f - 0.82) / 0.18; p.t = dur + T * (1 - (1 - p.f) ** 1.6); }
    strokes.push({ pts, len, v: 1, dry: 0.72, angle: ANGLE, letter: '_' });
    tail = { x0: x0 + 0.05, x1: x1 - 0.05, y, t0: dur, t1: dur + T };
    dur += T;
  }
  return { strokes, width, dur, tail };
}

export function wordStamps(word, size = 200, o = {}) {
  const L = layoutWord(word, o), k = size, stamps = [];
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const st of L.strokes) for (const p of st.pts) { x0 = Math.min(x0, p.x - NIB / 2); x1 = Math.max(x1, p.x + NIB / 2); y0 = Math.min(y0, p.y - NIB / 2); y1 = Math.max(y1, p.y + NIB / 2); }
  for (const st of L.strokes) st.pts.forEach((p, i) => stamps.push({ x: (p.x - x0) * k, y: (y1 - p.y) * k, w: p.w * NIB * k, angle: -st.angle, t: p.t / L.dur, first: i === 0 }));
  return { stamps, width: (x1 - x0) * k, height: (y1 - y0) * k, base: y1 * k };
}

// ---------------------------------------------------------------- the ink, on the graphics card

function buildMesh(L) {
  const v = [];                      // x, y, time, u (0..1 across the nib), dryness, kind
  const quad = (a, b, c, d) => { v.push(...a, ...b, ...c, ...b, ...d, ...c); };
  let id = 0;
  for (const st of L.strokes) {
    const ca = Math.cos(st.angle), sa = Math.sin(st.angle), P = st.pts, off = (id++ * 0.37) % 1;
    const V = (p, side, h) => [p.x + ca * NIB * 0.5 * p.w * side - sa * h, p.y + sa * NIB * 0.5 * p.w * side + ca * h, p.t, side * 0.5 + 0.5, st.dry * p.f * p.f, off];
    const H = THICK / 2;
    for (let i = 0; i < P.length; i++) {
      const p = P[i], q = P[i + 1];
      if (i === 0 || !q) quad(V(p, -1, -H), V(p, 1, -H), V(p, -1, H), V(p, 1, H));
      if (!q) break;
      quad(V(p, -1, -H), V(p, 1, -H), V(q, -1, -H), V(q, 1, -H));
      quad(V(p, -1, H), V(p, 1, H), V(q, -1, H), V(q, 1, H));
      quad(V(p, -1, -H), V(p, -1, H), V(q, -1, -H), V(q, -1, H));
      quad(V(p, 1, -H), V(p, 1, H), V(q, 1, -H), V(q, 1, H));
    }
    // Drops thrown off where the pen leaves the page.
    const e = P[P.length - 1], b = P[Math.max(0, P.length - 6)], dx = e.x - b.x, dy = e.y - b.y, dl = Math.hypot(dx, dy) || 1;
    const n = st.letter === '_' ? 16 : st.len > 1 ? 4 : 2;
    for (let i = 0; i < n; i++) {
      const far = 0.08 + rnd() * rnd() * (st.letter === '_' ? 0.9 : 0.5), sp = (rnd() - 0.5) * (st.letter === '_' ? 0.34 : 0.7) * far;
      const cx = e.x + (dx / dl) * far - (dy / dl) * sp, cy = e.y + (dy / dl) * far + (dx / dl) * sp, r = 0.007 + rnd() * rnd() * 0.034 * (1 - far * 0.6), t = e.t + far * 0.08, st2 = 1 + far * 1.4;
      for (let k = 0; k < 14; k++) for (const a of [null, k, k + 1]) {
        const an = a === null ? 0 : (a / 14) * Math.PI * 2, rr = a === null ? 0 : r, ux = Math.cos(an) * rr * st2, uy = Math.sin(an) * rr;
        v.push(cx + ux * (dx / dl) - uy * (dy / dl), cy + ux * (dy / dl) + uy * (dx / dl), t, 0.5, 0, off);
      }
    }
  }
  return new Float32Array(v);
}

function noiseTile(n = 256) {
  const out = new Uint8Array(n * n * 4);
  const lattice = (px, py) => { const g = new Float32Array(px * py); for (let i = 0; i < g.length; i++) g[i] = rnd(); return (x, y) => { const X = x * px, Y = y * py, xi = Math.floor(X), yi = Math.floor(Y), fx = X - xi, fy = Y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), a = (i, j) => g[(j % py) * px + (i % px)]; return (a(xi, yi) * (1 - sx) + a(xi + 1, yi) * sx) * (1 - sy) + (a(xi, yi + 1) * (1 - sx) + a(xi + 1, yi + 1) * sx) * sy; }; };
  const R = [4, 8, 16, 32, 64].map((k) => lattice(k, k)), G = [lattice(6, 90), lattice(90, 6), lattice(120, 120)], A = [lattice(3, 48), lattice(5, 110)];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = i / n, y = j / n, o = (j * n + i) * 4;
    let f = 0, amp = 0.5; for (const r of R) { f += r(x, y) * amp; amp *= 0.5; }
    out[o] = 255 * Math.min(1, f * 1.03); out[o + 1] = 255 * (G[0](x, y) * 0.35 + G[1](x, y) * 0.35 + G[2](x, y) * 0.3); out[o + 2] = 255 * rnd(); out[o + 3] = 255 * (A[0](x, y) * 0.45 + A[1](x, y) * 0.55);
  }
  return out;
}

const VS_STROKE = `#version 300 es
layout(location=0) in vec3 a; layout(location=1) in vec3 b; uniform vec4 uBox; out vec4 v;
void main(){ v = vec4(a.z, b); vec2 p = (a.xy - uBox.xy) / uBox.zw; gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const FS_STROKE = `#version 300 es
precision highp float; in vec4 v; uniform float uSpan; out vec4 o;
void main(){ o = vec4(v.x / uSpan, v.y * .98, 1. - (1. - v.z), 1.); }`;
const VS_FULL = `#version 300 es
out vec2 uv; void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); uv = p; gl_Position = vec4(p * 2. - 1., 0., 1.); }`;
const FS_GROW = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D uTex; uniform int uStep; out vec4 o;
void main(){ ivec2 p = ivec2(gl_FragCoord.xy), s = textureSize(uTex, 0); vec4 c = texelFetch(uTex, p, 0), m = c;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec4 q = texelFetch(uTex, clamp(p + ivec2(i, j) * uStep, ivec2(0), s - 1), 0); if (q.r < m.r && c.r > .999) m = q; }
  o = vec4(m.rgb, c.a); }`;
// What is written so far, small and with mips: gives glow, shadow and the roundness of the ink.
const FS_REVEAL = `#version 300 es
precision highp float; in vec2 uv; uniform sampler2D uInk; uniform float uT, uSpan; uniform vec4 uBox; uniform vec4 uDrip[8]; out vec4 o;
void main(){ vec4 m = texture(uInk, uv); float age = uT - m.r * uSpan; float c = textureLod(uInk, uv, 1.).a * smoothstep(0., .02, age);
  vec2 p = uBox.xy + uv * uBox.zw; float d = 0.;
  for (int i = 0; i < 8; i++) { vec4 q = uDrip[i]; float len = q.z; if (len <= 0.) continue; float y = q.y - p.y; float k = clamp(y / len, 0., 1.);
    float r = q.w * (mix(1., .45, smoothstep(0., .5, k)) + .75 * smoothstep(.82, 1., k)); vec2 e = vec2(p.x - q.x - .012 * sin(p.y * 9. + q.x * 40.), y - clamp(y, 0., len)); d = max(d, 1. - smoothstep(r * .72, r, length(e))); }
  o = vec4(max(c, d), exp(-max(age, 0.) * .9), d, 1.); }`;
const FS_SCREEN = `#version 300 es
precision highp float; in vec2 uv; out vec4 o;
uniform sampler2D uInk, uRev, uNoise; uniform vec4 uBox, uRect; uniform vec2 uRes; uniform float uT, uSpan, uTime, uDark, uFlood, uFade, uTailT, uTailY, uX0, uX1, uGot, uHead, uRead;
uniform vec3 uInkCol;
vec3 n3(vec2 p){ return texture(uNoise, p).rgb; }
void main(){
  vec2 px = uv * uRes; float asp = uRes.x / uRes.y; vec2 c = (uv - .5) * vec2(asp, 1.);
  // --- night closing in from the edges like spilled ink, a calm dark band behind the word
  float f1 = texture(uNoise, c * .42 + vec2(uTime * .006, -uTime * .004)).r, f2 = texture(uNoise, c * 1.35 - vec2(uTime * .011, 0.)).r;
  float edge = length(c * vec2(.86, 1.06)) + (f1 - .5) * .62 + (f2 - .5) * .22;
  float ring = mix(1.75, .66, uDark);
  float a = smoothstep(ring - .34, ring + .30, edge) * .93;
  float band = exp(-pow(abs((uv.y - uRect.y - uRect.w * .52) / (uRect.w * .62)), 2.)) * smoothstep(1.35, .35, abs(c.x) + (f1 - .5) * .5);
  a = max(a, band * .80 * uDark); a = max(a, mix(.34, .60, uRead) * uDark);
  // calm places for the small writing: his list on the right, the advice at the foot
  vec2 r1 = (uv - vec2(.5 + .17 * 1.778 / asp, .285)) / vec2(.36 * 1.778 / asp, .19);
  float page = max(smoothstep(.46, .04, uv.y + (f1 - .5) * .12) * .66, exp(-dot(r1, r1)) * .74 * (.9 + (f1 - .5) * .4)); a = max(a, page * uRead);
  vec3 col = vec3(.010, .012, .020) * (.6 + f2 * .8) * a;
  // --- the word
  vec2 w = (uv - uRect.xy) / uRect.zw;
  if (w.x > -.12 && w.x < 1.12 && w.y > -.2 && w.y < 1.2) {
    vec3 nz = n3(px / 540.), nf = n3(px / 170.);
    vec2 wob = (nz.rg - .5) * vec2(.0030, .0066) + (nf.rg - .5) * vec2(.0006, .0013);
    vec2 q = w + wob;
    float glow = textureLod(uRev, w, 5.2).r * .55 + textureLod(uRev, w, 3.6).r * .45;
    float shade = textureLod(uRev, w - vec2(.002, -.006), 3.).r;
    float da = clamp(glow * .55 + shade * .45, 0., 1.) * .85; col = mix(col, vec3(.006, .005, .008), da * (1. - .15)); a = a + (1. - a) * da;
    float inside = step(0., w.x) * step(w.x, 1.) * step(0., w.y) * step(w.y, 1.);
    vec4 m = texture(uInk, q); float age = uT - m.r * uSpan, shown = smoothstep(0., .018, age);
    float cov = (textureLod(uInk, q, 1.2).a * .65 + textureLod(uInk, q, 2.4).a * .35);
    float dripC = textureLod(uRev, q, 0.).b;
    float spread = 1. - exp(-max(age, 0.) * 2.2);                     // ink creeps into the fibres
    float th = mix(.60, .43, spread) + (nf.g - .5) * .34 * spread;
    float body = smoothstep(th - .07, th + .07, cov) * shown;
    float streak = texture(uNoise, vec2(m.g * .55 + m.b * 3.1, m.r * uSpan * .8)).a;
    float dry = m.b; body *= 1. - smoothstep(.62 - dry * .62, .86 - dry * .5, streak) * smoothstep(.10, .5, dry) * .9;
    body = max(body, smoothstep(.25, .6, dripC)) * inside;
    // height of the wet ink -> light
    vec2 e = vec2(1.6 / float(textureSize(uRev, 0).x), 1.6 / float(textureSize(uRev, 0).y));
    #define HH(p) (textureLod(uRev, p, 1.6).r * .55 + textureLod(uRev, p, 2.8).r * .45)
    float pool = texture(uNoise, vec2(m.g * .22 + m.b * 2.3, m.r * uSpan * .42)).r - .5;
    vec3 N = normalize(vec3((HH(q - vec2(e.x, 0.)) - HH(q + vec2(e.x, 0.))), (HH(q - vec2(0., e.y)) - HH(q + vec2(0., e.y))), .50));
    N.xy += (nz.gr - .5) * .55 + (nf.rg - .5) * .10;
    float fl = .93 + .05 * sin(uTime * 7.1) + .04 * sin(uTime * 12.7 + 1.);
    vec3 Lp = normalize(vec3(.42 - w.x * .9 + .06 * sin(uTime * .7), 1.05 - w.y * .4, .55)), Hv = normalize(Lp + vec3(0., 0., 1.));
    float wet = .30 + .70 * exp(-max(age, 0.) * .55), nl = max(dot(N, Lp), 0.), sp = pow(max(dot(N, Hv), 0.), mix(26., 90., wet)) * wet;
    vec3 moon = normalize(vec3(-.6, .35, .5)); float sm = pow(max(dot(N, normalize(moon + vec3(0., 0., 1.))), 0.), 46.) * wet;
    float thick = smoothstep(.45, .95, textureLod(uRev, q, 2.2).r);
    float rimInk = smoothstep(.95, .55, cov) ;
    vec3 ink = uInkCol * mix(.95, .62, rimInk) * (.34 + .86 * nl) * fl * (.80 + pool * 1.1 + (streak - .5) * .28);
    ink = mix(ink, ink * vec3(.62, .45, .5), smoothstep(.35, 1.1, w.y * 0. + thick) * .35 * (1. - wet));
    ink += vec3(1., .62, .40) * sp * .75 * fl + vec3(.45, .55, .85) * sm * .30;
    ink += vec3(1.5, .42, .16) * exp(-max(age, 0.) * 16.) * .55 * shown;  // the point of the pen
    if (uHead > 0.) {                                                      // the burning tip lights the letters from below
      vec2 hp = (vec2((uX0 + (uX1 - uX0) * uGot - uBox.x) / uBox.z, (uTailY - uBox.y) / uBox.w) - w) * vec2(uRect.z * asp, uRect.w); float hr = dot(hp, hp);
      vec3 hl = normalize(vec3(hp, .045)); ink += vec3(1., .46, .14) * (max(dot(N, hl), 0.) * .55 + pow(max(dot(N, normalize(hl + vec3(0., 0., 1.))), 0.), 40.) * 1.1) * uHead * fl / (1. + hr * 150.);
    }
    // --- the line under the word is the night: gold up to where you got
    if (uTailT > 0. && m.r < .985 && m.r * uSpan >= uTailT - .001 && dripC < .1) {
      float wx = uBox.x + q.x * uBox.z; float u = (wx - uX0) / (uX1 - uX0);
      float lit = smoothstep(uGot + .004, uGot - .004, u) * step(.0005, uGot) * smoothstep(-.03, -.005, u);
      float pulse = .8 + .2 * sin(uTime * 3. - u * 24.) + (nf.r - .5) * .6;
      float core = smoothstep(.40, .80, cov), hot = exp(-max(uGot - u, 0.) * 5.);          // molten near the tip, cooling metal behind it
      vec3 gold = vec3(1., .50, .15) * (.22 + .62 * nl + .30 * pulse * (.5 + hot)) + vec3(1., .80, .48) * (sp * 1.3 + core * core * (.10 + .55 * hot));
      gold = mix(vec3(.42, .085, .02) * (.6 + pulse * .5), gold, core);
      ink = mix(ink * .75, gold, lit * .94);
      float hd = exp(-abs(u - uGot) * 70.); ink += vec3(1., .72, .36) * hd * uHead * 1.6;
    }
    col = mix(col, ink, body); a = a + (1. - a) * body;
    vec3 halo = uInkCol * glow * .34 * fl; col += halo;                   // light that the ink gives to the air
    if (uHead > 0.) { float gx = (uX0 + (uX1 - uX0) * uGot - uBox.x) / uBox.z, gy = (uTailY - uBox.y) / uBox.w; vec2 g = (w - vec2(gx, gy)) * vec2(uRect.z * asp, uRect.w); float r = length(g);
      float fk = .9 + .1 * sin(uTime * 9.) + .06 * sin(uTime * 23.); col += vec3(1., .56, .20) * (exp(-r * 34.) * .42 + exp(-r * 130.) * 1.3) * uHead * fk;
      if (r < .16) for (int i = 0; i < 9; i++) { float k = float(i), ph = fract(uTime * (.55 + .07 * mod(k, 4.)) + k * .377), h1 = fract(sin((k + floor(uTime * (.55 + .07 * mod(k, 4.)) + k * .377)) * 78.23) * 437.58), h2 = fract(h1 * 57.31);
        vec2 sp2 = vec2((h1 - .5) * .10 * ph + .006 * sin(ph * 9. + k), .115 * ph * (.45 + h2) - .03 * ph * ph); float q2 = length((g - sp2) * vec2(1., .8)); col += vec3(1., .58, .22) * exp(-q2 * 900.) * (1. - ph) * 1.5 * uHead; } }
  }
  // --- black ink over everything (dying -> the next try)
  if (uFlood > 0.) {
    float d = length(c * vec2(.8, 1.)) ; float k = mix(1.55, -.55, uFlood); float fl2 = smoothstep(k + .05, k + .16, d + (f1 - .5) * .75 + (f2 - .5) * .30);
    float rim = fl2 * (1. - smoothstep(k + .16, k + .30, d + (f1 - .5) * .75 + (f2 - .5) * .30));
    col = mix(col, vec3(.007, .008, .013) + uInkCol * rim * .20, fl2); a = a + (1. - a) * fl2;
  }
  float dth = (n3(px / 256.).b - .5) / 160.; col = max(col + dth * a, 0.);
  o = vec4(col, clamp(a, 0., 1.)) * uFade; }`;

function program(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error('ink shader: ' + gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
  gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('ink program: ' + gl.getProgramInfoLog(p));
  const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, name); }
  return { p, u };
}

/** A full-screen canvas that writes one word. Everything heavy happens once, here. */
export function createInkScreen(canvas, { word = 'Naughty', tail = true, dur = 1.35, tailDur = 0.34, color = [0.62, 0.035, 0.05] } = {}) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const half = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
  const L = layoutWord(word, { tail, dur, tailDur }), span = L.dur + 0.3;
  const box = [-1.5, -1.7, L.width + 2.7, 3.95];                       // x, y, w, h in x-heights
  const W = 2048, H = Math.round((W * box[3]) / box[2]);
  const tex = (w, h, fmt, type, data, wrap, mip) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, fmt, w, h, 0, gl.RGBA, type, data); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); return t; };
  const target = (w, h, mip) => { const t = half ? tex(w, h, gl.RGBA16F, gl.HALF_FLOAT, null, gl.CLAMP_TO_EDGE, mip) : tex(w, h, gl.RGBA8, gl.UNSIGNED_BYTE, null, gl.CLAMP_TO_EDGE, mip); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w, h }; };
  const pStroke = program(gl, VS_STROKE, FS_STROKE), pGrow = program(gl, VS_FULL, FS_GROW), pRev = program(gl, VS_FULL, FS_REVEAL), pScr = program(gl, VS_FULL, FS_SCREEN);

  // 1. the pen strokes, once: earliest time and wettest ink win where strokes cross
  const mesh = buildMesh(L), vao = gl.createVertexArray(), vb = gl.createBuffer(), empty = gl.createVertexArray();
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 24, 12);
  let A = target(W, H, true), B = target(W, H, true);
  gl.bindFramebuffer(gl.FRAMEBUFFER, A.f); gl.viewport(0, 0, W, H); gl.clearColor(1, 1, 1, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.BLEND); gl.blendEquationSeparate(gl.MIN, gl.MAX); gl.useProgram(pStroke.p); gl.uniform4fv(pStroke.u.uBox, box); gl.uniform1f(pStroke.u.uSpan, span);
  gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 6); gl.disable(gl.BLEND); gl.bindVertexArray(empty);
  gl.useProgram(pGrow.p); gl.activeTexture(gl.TEXTURE0);
  for (const s of [1, 2, 4, 6]) { gl.bindFramebuffer(gl.FRAMEBUFFER, B.f); gl.bindTexture(gl.TEXTURE_2D, A.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.uniform1i(pGrow.u.uTex, 0); gl.uniform1i(pGrow.u.uStep, s); gl.drawArrays(gl.TRIANGLES, 0, 3); [A, B] = [B, A]; }
  gl.bindTexture(gl.TEXTURE_2D, A.t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.generateMipmap(gl.TEXTURE_2D);
  gl.deleteFramebuffer(B.f); gl.deleteTexture(B.t); gl.deleteBuffer(vb); gl.deleteVertexArray(vao);
  const rev = target(1024, Math.round((1024 * box[3]) / box[2]), true);
  const noise = tex(256, 256, gl.RGBA, gl.UNSIGNED_BYTE, noiseTile(256), gl.REPEAT, true); gl.generateMipmap(gl.TEXTURE_2D);

  // Drips: from the feet of the letters, each starts when its letter is done.
  const drips = new Float32Array(32), spec = [];
  const feet = L.strokes.filter((s) => s.letter !== '_' && s.len > 0.7);
  for (let i = 0; i < 8 && feet.length; i++) {
    const s = feet[Math.floor(((i + 0.5) / 8) * feet.length)]; let low = s.pts[0]; for (const p of s.pts) if (p.y < low.y && p.w > 0.75) low = p;
    spec.push({ x: low.x + (rnd() - 0.5) * 0.05, y: low.y - 0.02, t: low.t + 0.25 + rnd() * 0.5, len: 0.16 + rnd() * rnd() * 0.75, r: 0.020 + rnd() * 0.017, k: 0.5 + rnd() * 0.7 });
  }
  let vw = 0, vh = 0;
  return {
    layout: L, canvas,
    resize(w, h) { if (w !== vw || h !== vh) { vw = canvas.width = w; vh = canvas.height = h; } },
    /** rect of the word on the canvas in 0..1 (y up): used to put marks on the line. xAt(0..1) = place on the night line. */
    rect(cx = 0.5, cy = 0.64, wide = 0.6) { const w = (wide * box[2]) / L.width, h = (w * (vw / vh) * box[3]) / box[2]; return [cx - w / 2, cy - h * ((0.5 - box[1]) / box[3]), w, h]; },
    xAt(r, k) { return r[0] + (r[2] * ((L.tail ? L.tail.x0 + (L.tail.x1 - L.tail.x0) * k : 0) - box[0])) / box[2]; },
    yAt(r, y) { return r[1] + (r[3] * (y - box[1])) / box[3]; },
    /** t = seconds since the pen touched the page (negative: nothing yet). dark, flood, fade, read 0..1; got = how much of the night (0..1), head = brightness of its tip. */
    render({ t = 0, time = 0, dark = 1, flood = 0, fade = 1, got = 0, head = 0, read = 1, rect } = {}) {
      rect = rect || this.rect();
      gl.disable(gl.BLEND); gl.bindVertexArray(empty);
      for (let i = 0; i < 8; i++) { const d = spec[i], q = d ? Math.max(0, t - d.t) : 0; drips[i * 4] = d ? d.x : 0; drips[i * 4 + 1] = d ? d.y : 0; drips[i * 4 + 2] = d && q > 0 ? d.len * (1 - Math.exp(-q * d.k)) : 0; drips[i * 4 + 3] = d ? d.r : 0; }
      gl.bindFramebuffer(gl.FRAMEBUFFER, rev.f); gl.viewport(0, 0, rev.w, rev.h); gl.useProgram(pRev.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A.t); gl.uniform1i(pRev.u.uInk, 0); gl.uniform1f(pRev.u.uT, t); gl.uniform1f(pRev.u.uSpan, span); gl.uniform4fv(pRev.u.uBox, box); gl.uniform4fv(pRev.u.uDrip, drips);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, rev.t); gl.generateMipmap(gl.TEXTURE_2D);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, noise);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, vw, vh); gl.useProgram(pScr.p); const u = pScr.u;
      gl.uniform1i(u.uInk, 0); gl.uniform1i(u.uRev, 1); gl.uniform1i(u.uNoise, 2);
      gl.uniform4fv(u.uBox, box); gl.uniform4fv(u.uRect, rect); gl.uniform2f(u.uRes, vw, vh);
      gl.uniform1f(u.uT, t); gl.uniform1f(u.uSpan, span); gl.uniform1f(u.uTime, time); gl.uniform1f(u.uDark, dark); gl.uniform1f(u.uFlood, flood); gl.uniform1f(u.uFade, fade);
      gl.uniform1f(u.uTailT, L.tail ? L.tail.t0 : -1); gl.uniform1f(u.uTailY, L.tail ? L.tail.y : 0); gl.uniform1f(u.uX0, L.tail ? L.tail.x0 : 0); gl.uniform1f(u.uX1, L.tail ? L.tail.x1 : 1); gl.uniform1f(u.uGot, got); gl.uniform1f(u.uHead, head); gl.uniform1f(u.uRead, read);
      gl.uniform3fv(u.uInkCol, color);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    clear() { gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); },
  };
}
