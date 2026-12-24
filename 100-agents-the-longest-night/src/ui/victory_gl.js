// The painted half of the NICE screen: one transparent WebGL2 canvas over the game. It draws the word as real gold leaf
// (written in red clay, then gilded, then lit by a candle that follows your hand), gold dust in the dawn wind, and the
// gift he leaves behind, which can be turned around.
import { giftShader } from './gifts.js';

const QUAD_VERT = `#version 300 es
in vec2 a;
uniform vec4 uRect;   // centre x, y and half width, height in canvas pixels
uniform vec2 uRes;
out vec2 vUv; out vec2 vPx;
void main(){
  vUv = a * .5 + .5;
  vPx = uRect.xy + a * uRect.zw;
  gl_Position = vec4(vPx.x / uRes.x * 2. - 1., 1. - vPx.y / uRes.y * 2., 0., 1.);
}`;

const NOISE = `
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++){ s += a * noise(p); p = p * 2.03 + 17.7; a *= .5; } return s; }
`;

const WORD_FRAG = `#version 300 es
precision highp float;
in vec2 vUv; in vec2 vPx; out vec4 o;
uniform sampler2D uMap;               // r: covered, g: when the pen gets here, b: height, a: soft halo
uniform vec2 uTexel, uRes, uLight;    // uLight in canvas pixels
uniform float uTime, uWrite, uLeaf, uGlow, uAlpha, uScale;
${NOISE}
// what the gold reflects: a dark sky, the sun's band on the horizon, dim snow below
vec3 dawn(vec3 r){
  float y = r.y;
  vec3 sky = mix(vec3(.92, .50, .22), vec3(.115, .085, .085), smoothstep(.0, .62, y));
  vec3 snow = mix(vec3(.60, .31, .14), vec3(.070, .050, .055), smoothstep(.0, .50, -y));
  vec3 c = mix(snow, sky, smoothstep(-.04, .04, y));
  c += vec3(1.9, 1.20, .62) * exp(-pow(abs((y - .13) / .10), 2.)) * (.60 + .40 * smoothstep(-1., .8, r.x));
  c += vec3(1.2, .80, .46) * exp(-pow(abs((y - .66) / .09), 2.)) * .42;
  return c;
}
float ridge(vec2 p){ float r = 1. - abs(fbm(p) - .47) * 5.; return r > 0. ? r * r : 0.; }
float leafBumps(vec2 p){ return fbm(p * .009) * 2.6 + ridge(p * .016 + 31.) * .22 + fbm(p * .07 + 9.) * .10; }
void main(){
  vec2 uv = vUv; vec2 p = vPx / uScale;
  vec4 m = texture(uMap, uv);
  float edgeNoise = fbm(p * .11) - .5;
  m.r = smoothstep(.28, .72, m.r);                             // the map is smaller than the word: keep its edge crisp
  float wet = smoothstep(m.g, m.g + .010, uWrite) * m.r;
  float settle = uLeaf - m.g + edgeNoise * .07;
  float leaf = smoothstep(.0, .030, settle);
  float front = exp(-pow(abs((settle - .018) / .030), 2.)) * step(m.g, uLeaf + .1);

  // relief: the pillow of the raised clay plus the wrinkles of the leaf
  vec2 e = uTexel * 1.4;                                       // eight samples: the crest of a thin stroke is only a pixel or two wide
  float q1 = texture(uMap, uv - e).b, q2 = texture(uMap, uv - vec2(0, e.y)).b, q3 = texture(uMap, uv + vec2(e.x, -e.y)).b;
  float q4 = texture(uMap, uv - vec2(e.x, 0)).b, q6 = texture(uMap, uv + vec2(e.x, 0)).b;
  float q7 = texture(uMap, uv + vec2(-e.x, e.y)).b, q8 = texture(uMap, uv + vec2(0, e.y)).b, q9 = texture(uMap, uv + e).b;
  float hx = (q3 + q9 - q1 - q7) * .25 + (q6 - q4) * .5;
  float hy = (q7 + q9 - q1 - q3) * .25 + (q8 - q2) * .5;
  float b0 = leafBumps(p), bx = leafBumps(p + vec2(1.6, 0)), by = leafBumps(p + vec2(0, 1.6));
  vec2 g = vec2(hx, hy) * 5.2 + vec2(bx - b0, by - b0) * mix(.7, 1.7, leaf);
  vec3 N = normalize(vec3(-g.x, g.y, 1.));
  vec3 V = normalize(vec3((uRes.x * .5 - vPx.x) / uRes.y * .7, (vPx.y - uRes.y * .5) / uRes.y * .7, 1.));
  vec3 R = reflect(-V, N);

  // the candle in your hand
  vec3 L = vec3((uLight.x - vPx.x) / uRes.y, (vPx.y - uLight.y) / uRes.y, .34);
  float d2 = dot(L, L); L = normalize(L);
  vec3 H = normalize(L + V);
  float nh = max(dot(N, H), 0.);
  float candle = .30 / (d2 + .16);

  // red clay under the leaf, still wet
  vec3 clay = vec3(.17, .035, .022) * (.55 + .75 * max(dot(N, L), 0.) * candle) + vec3(1., .8, .6) * pow(nh, 90.) * .55 * candle;

  // the leaf
  vec3 F0 = mix(vec3(1.00, .69, .27), vec3(1.0, .78, .40), noise(p * .03));
  float crack = smoothstep(.012, .0, abs(fbm(p * .055 + 70.) - .5)) * smoothstep(.45, .7, noise(p * .013 + 5.));
  float worn = smoothstep(.64, .78, fbm(p * .022 + 120.)) * .40 + crack * .55;
  float inline_ = smoothstep(.030, .008, abs(m.b - .905));      // one engraved line, a hand's breadth in from the edge
  vec3 gold = F0 * dawn(R) * .92;
  gold += F0 * (pow(nh, 26.) * .85 + pow(nh, 260.) * 2.6) * candle;
  gold += F0 * .16 * max(dot(N, L), 0.) * candle;
  gold *= mix(1., .42, smoothstep(.34, .0, m.b));            // deeper at the rim
  gold *= 1. - .46 * inline_;
  gold = mix(gold, clay * 1.7, clamp(worn, 0., 1.) * .50);
  // single flakes that flash when the light finds them
  vec2 cell = floor(p * .22); float hs = hash(cell);
  float flash = step(.93, hs) * pow(max(0., sin(uTime * (1.2 + hs * 2.) + hs * 80. + (uLight.x + uLight.y) * .012)), 24.);
  gold += vec3(1.6, 1.25, .7) * flash * smoothstep(.5, .1, length(fract(p * .22) - .5)) * .8;

  vec3 col = mix(clay, gold, leaf);
  col += vec3(2.6, 1.7, .8) * front * m.r * .9;               // the leaf glows where it lands
  float a = wet;

  // light around it, and a shadow under it so that it reads in front of the sunrise
  float written = smoothstep(m.g - .02, m.g + .12, uLeaf);
  float halo = m.a * written;
  vec3 add = vec3(1., .62, .25) * halo * halo * uGlow * (.62 + .10 * sin(uTime * 1.7) + .05 * sin(uTime * 4.3));
  add += vec3(1., .74, .38) * front * m.a * .35;
  float shade = m.a * smoothstep(m.g - .1, m.g + .05, uWrite) * .50;

  col = col / (1. + max(max(col.r, col.g), col.b) * .22);
  col = pow(max(col, 0.), vec3(1. / 2.2));
  vec3 rgb = col * a + pow(add, vec3(1. / 1.5)) * (1. - a) * .55;
  float alpha = max(a, shade * (1. - a));
  o = vec4(rgb, alpha) * uAlpha;
}`;

const DUST_VERT = `#version 300 es
in vec4 s;               // four random numbers per grain
uniform vec2 uRes, uNib; uniform float uTime, uAmount, uScale, uBurst;
out float vA; out float vHot;
void main(){
  float life = 5. + s.w * 7.;
  float t = fract(uTime / life + s.z);
  vec2 p = vec2(s.x * 1.2 - .1, 1.12 - t * 1.25 * (.5 + .5 * s.y));
  p.x += sin(t * 9. + s.w * 40.) * .018 + t * (.05 + .10 * s.y);
  vA = smoothstep(0., .12, t) * smoothstep(1., .55, t) * (.35 + .65 * pow(abs(sin(uTime * (1.5 + s.w * 3.) + s.x * 90.)), 3.));
  vHot = s.w;
  vec2 px = p * uRes;
  float size = mix(1.4, 4.2, pow(s.y, 4.)) * uScale;
  if (uBurst >= 0. && s.x < .55){                       // these are the grains the brush lets fall while gilding
    float k = fract(s.z * 7.31 + uTime * .55);
    px = uNib + vec2((s.y - .5) * 190. * k + (s.w - .5) * 26., (s.w * 90. + 210. * k) * k) * uScale;
    vA = (1. - k) * uBurst * (.4 + .6 * fract(s.y * 31.));
    size = mix(1.5, 4.5, s.w * s.w) * uScale * (1. - .5 * k);
  }
  vA *= uAmount;
  gl_Position = vec4(px.x / uRes.x * 2. - 1., 1. - px.y / uRes.y * 2., 0., 1.);
  gl_PointSize = size * 3.;
}`;
const DUST_FRAG = `#version 300 es
precision mediump float;
in float vA; in float vHot; out vec4 o;
void main(){
  float d = length(gl_PointCoord - .5) * 2.;
  float c = exp(-d * d * 9.) + .22 * exp(-d * d * 2.4);
  vec3 col = mix(vec3(1., .62, .24), vec3(1., .86, .58), vHot);
  o = vec4(col * c * vA * smoothstep(1., .7, d), 0.);
}`;

function compile(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(p, s);
    p[type] = s;
  }
  gl.bindAttribLocation(p, 0, 'a');
  gl.bindAttribLocation(p, 1, 's');
  gl.linkProgram(p);
  return p;
}

/** Ready to draw? With KHR_parallel_shader_compile this never makes the frame wait. */
function programReady(gl, p, ext) {
  if (p.ok !== undefined) return p.ok;
  if (ext && !gl.getProgramParameter(p, ext.COMPLETION_STATUS_KHR)) return false;
  p.ok = !!gl.getProgramParameter(p, gl.LINK_STATUS);
  if (!p.ok) {
    console.error('victory shader:', gl.getProgramInfoLog(p), gl.getShaderInfoLog(p[gl.VERTEX_SHADER]), gl.getShaderInfoLog(p[gl.FRAGMENT_SHADER]));
    return false;
  }
  p.u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) { const { name } = gl.getActiveUniform(p, i); p.u[name] = gl.getUniformLocation(p, name); }
  return true;
}

/** Exact squared distance to the nearest zero, one row or column at a time (Felzenszwalb). */
function edt1d(f, d, v, z, n) {
  let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
  for (let q = 1; q < n; q++) {
    let s;
    do { const r = v[k]; s = (f[q] - f[r] + q * q - r * r) / (q - r) / 2; } while (s <= z[k] && --k > -1);
    k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; const r = v[k]; d[q] = f[r] + (q - r) * (q - r); }
}

function boxBlur(src, w, h, r) {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length), k = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let x = -r; x <= r; x++) s += src[y * w + Math.min(w - 1, Math.max(0, x))];
    for (let x = 0; x < w; x++) { tmp[y * w + x] = s * k; s += src[y * w + Math.min(w - 1, x + r + 1)] - src[y * w + Math.max(0, x - r)]; }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y <= r; y++) s += tmp[Math.min(h - 1, Math.max(0, y)) * w + x];
    for (let y = 0; y < h; y++) { out[y * w + x] = s * k; s += tmp[Math.min(h - 1, y + r + 1) * w + x] - tmp[Math.max(0, y - r) * w + x]; }
  }
  return out;
}

/**
 * Turns pen stamps into the picture the gold shader needs. stamps: [{x,y,w,angle,t,thick}] in map pixels, t = 0..1 in
 * writing order. A generator, so that the work can be spread over many frames; its return value is RGBA8 data:
 * covered, time, height, halo.
 */
export function* wordMapSteps(stamps, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  const quad = (s, col) => {
    const ca = Math.cos(s.angle), sa = Math.sin(s.angle), hw = s.w / 2, ht = (s.thick || s.w * .16) / 2;
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(s.x - ca * hw + sa * ht, s.y - sa * hw - ca * ht);
    g.lineTo(s.x + ca * hw + sa * ht, s.y + sa * hw - ca * ht);
    g.lineTo(s.x + ca * hw - sa * ht, s.y + sa * hw + ca * ht);
    g.lineTo(s.x - ca * hw - sa * ht, s.y - sa * hw + ca * ht);
    g.fill();
  };
  // the pen moves on between two stamps: fill in the way, or the edges look like a saw
  const dense = [];
  stamps.forEach((s, i) => {
    const a = stamps[i - 1];
    if (a && !s.first) for (let k = 1; k < 7; k++) { const q = k / 7, m = (n) => a[n] + (s[n] - a[n]) * q; dense.push({ x: m('x'), y: m('y'), w: m('w'), angle: m('angle'), t: m('t'), thick: s.thick }); }
    dense.push(s);
  });
  stamps = dense;
  // time first, last stamp to first, so that every pixel keeps the earliest moment; a bit wider than the ink
  for (let i = stamps.length - 1; i >= 0; i--) {
    const s = stamps[i], v = Math.round(4 + s.t * 247);
    quad({ ...s, w: s.w + 8, thick: (s.thick || s.w * .16) + 8 }, `rgb(${v},${v},${v})`);
  }
  yield;
  const time = g.getImageData(0, 0, w, h).data;
  yield;
  g.clearRect(0, 0, w, h);
  for (const s of stamps) quad(s, '#fff');
  yield;
  const ink = g.getImageData(0, 0, w, h).data;

  const n = w * h, f = new Float32Array(n), INF = 1e9;
  for (let i = 0; i < n; i++) f[i] = ink[i * 4 + 3] > 127 ? INF : 0;
  const m = Math.max(w, h), a = new Float32Array(m), d = new Float32Array(m), v = new Int32Array(m), z = new Float32Array(m + 1);
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) a[y] = f[y * w + x]; edt1d(a, d, v, z, h); for (let y = 0; y < h; y++) f[y * w + x] = d[y]; if (x % 320 === 319) yield; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) a[x] = f[y * w + x]; edt1d(a, d, v, z, w); for (let x = 0; x < w; x++) f[y * w + x] = d[x]; if (y % 180 === 179) yield; }

  const round = h * .046;            // how far in from the edge the clay keeps rising
  let height = new Float32Array(n), cover = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const k = Math.min(1, Math.sqrt(f[i]) / round);
    height[i] = Math.sqrt(1 - (1 - k) * (1 - k));
    cover[i] = ink[i * 4 + 3] / 255;
  }
  yield;
  height = boxBlur(boxBlur(height, w, h, 2), w, h, 1);
  yield;
  let halo = boxBlur(cover, w, h, Math.round(h * .035));
  halo = boxBlur(halo, w, h, Math.round(h * .06));
  yield;
  halo = boxBlur(halo, w, h, Math.round(h * .06));
  yield;

  // spread the writing time past the ink, so that the halo knows when it may appear
  let tv = new Float32Array(n), tw = new Float32Array(n);
  for (let i = 0; i < n; i++) if (time[i * 4 + 3] > 200) { tw[i] = 1; tv[i] = time[i * 4] / 255; }
  const bw = boxBlur(tw, w, h, Math.round(h * .09)), bv = boxBlur(tv, w, h, Math.round(h * .09));
  yield;

  const out = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    out[i * 4] = cover[i] * 255;
    out[i * 4 + 1] = (tw[i] ? tv[i] : bw[i] > .0005 ? bv[i] / bw[i] : 1) * 255;
    out[i * 4 + 2] = height[i] * 255;
    out[i * 4 + 3] = Math.min(1, halo[i] * 1.5) * 255;
  }
  return out;
}

export function createVictoryGL(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  if (!gl) return null;
  const par = gl.getExtension('KHR_parallel_shader_compile');
  const word = compile(gl, QUAD_VERT, WORD_FRAG);
  const dust = compile(gl, DUST_VERT, DUST_FRAG);
  const gifts = new Map();             // id -> program

  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const GRAINS = 420, seeds = new Float32Array(GRAINS * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  const grains = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, grains);
  gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);

  const tex = gl.createTexture();
  let map = null;
  const lost = { v: false };
  canvas.addEventListener('webglcontextlost', () => { lost.v = true; });

  const api = {
    gl, canvas,
    setWord(data, w, h) {
      map = { w, h };
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    },
    /** Starts compiling the shader of that gift in the background. */
    setGift(id) { if (!gifts.has(id)) gifts.set(id, compile(gl, QUAD_VERT, giftShader(id))); },
    giftReady: (id) => gifts.has(id) && programReady(gl, gifts.get(id), par),
    draw(s) {
      if (lost.v) return;
      const W = canvas.width, H = canvas.height, { k, ox, oy } = s, gift = gifts.get(s.gift);
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.disableVertexAttribArray(1);

      if (map && s.wordAlpha > 0 && programReady(gl, word, par)) {
        const u = word.u;
        gl.useProgram(word);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        const hh = s.wordH * k / 2, hw = hh * map.w / map.h;
        gl.uniform4f(u.uRect, (s.wordX + ox) * k, (s.wordY + oy) * k, hw, hh);
        gl.uniform2f(u.uRes, W, H);
        gl.uniform2f(u.uTexel, 1 / map.w, 1 / map.h);
        gl.uniform2f(u.uLight, (s.lightX + ox) * k, (s.lightY + oy) * k);
        gl.uniform1f(u.uTime, s.time);
        gl.uniform1f(u.uWrite, s.write);
        gl.uniform1f(u.uLeaf, s.leaf);
        gl.uniform1f(u.uGlow, s.glow);
        gl.uniform1f(u.uAlpha, s.wordAlpha);
        gl.uniform1f(u.uScale, k * s.wordH / 420);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (gift && s.giftAlpha > 0 && programReady(gl, gift, par)) {
        const u = gift.u, r = s.giftSize * k / 2;
        gl.useProgram(gift);
        gl.uniform4f(u.uRect, (s.giftX + ox) * k, (s.giftY + oy) * k, r, r);
        gl.uniform2f(u.uRes, W, H);
        gl.uniform1f(u.uTime, s.time);
        gl.uniform1f(u.uAppear, s.giftAppear);
        gl.uniform1f(u.uAlpha, s.giftAlpha);
        gl.uniform2f(u.uTurn, s.giftYaw, s.giftPitch);
        gl.uniform1f(u.uPoke, s.giftPoke);
        gl.uniform2f(u.uLight, (s.lightX - s.giftX) / 540, (s.giftY - s.lightY) / 540);
        gl.uniform1f(u.uPx, 2 / (s.giftSize * k));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
      if (s.dust > 0 && programReady(gl, dust, par)) {
        const u = dust.u;
        gl.useProgram(dust);
        gl.bindBuffer(gl.ARRAY_BUFFER, grains);
        gl.disableVertexAttribArray(0);
        gl.enableVertexAttribArray(1);
        gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
        gl.uniform2f(u.uRes, W, H);
        gl.uniform2f(u.uNib, (s.nibX + ox) * k, (s.nibY + oy) * k);
        gl.uniform1f(u.uTime, s.time);
        gl.uniform1f(u.uAmount, s.dust);
        gl.uniform1f(u.uScale, k);
        gl.uniform1f(u.uBurst, s.burst);
        gl.drawArrays(gl.POINTS, 0, GRAINS);
      }
    },
    /** A small picture of the gift, for the shelf: reads back the pixels just drawn. Call right after draw(). */
    snapGift(s, size = 120) {
      const { k, ox, oy } = s, r = Math.round(s.giftSize * k * .5);
      const out = document.createElement('canvas'); out.width = out.height = size;
      out.getContext('2d').drawImage(canvas, Math.round((s.giftX + ox) * k) - r, Math.round((s.giftY + oy) * k) - r, r * 2, r * 2, 0, 0, size, size);
      return out.toDataURL('image/webp', .82);
    },
  };
  return api;
}
