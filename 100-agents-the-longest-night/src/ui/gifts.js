// What he leaves you. Nine gifts; which one you get depends on how you fought, and he prefers one you don't have yet.
// Every gift is a small sculpture described by a distance function and drawn by victory_gl.js.

// ------------------------------------------------------------------------------------------------ which one
const KEY = 'tln.gifts';

/** { orange: {n: 2, pic: 'data:…'}, … } */
export function ownedGifts() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}
export function keepGift(id, pic) {
  const all = ownedGifts();
  const g = all[id] || { n: 0 };
  if (pic) g.pic = pic; else g.n++;
  all[id] = g;
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* private window: the gift is still yours tonight */ }
  return g;
}

/** What he has left you so far, as a quiet row of little pictures (for the title page). null before the first win. */
export function giftRow({ size = 54 } = {}) {
  const have = ownedGifts(), ids = [...SHELF, 'coal'].filter((id) => have[id]?.pic);
  if (!ids.length) return null;
  const row = document.createElement('div'), u = (n) => `calc(var(--u, 1px) * ${n})`;
  row.className = 'gift-row';
  row.style.cssText = `display:flex;gap:${u(4)};pointer-events:none`;
  for (const id of ids) {
    const img = document.createElement('img');
    img.src = have[id].pic; img.alt = GIFTS[id].name;
    img.style.cssText = `width:${u(size)};height:${u(size)};display:block`;
    row.appendChild(img);
  }
  return row;
}

/** Order on the shelf. The lump of coal belongs to the dream (practice) and is not counted. */
export const SHELF = ['orange', 'musicbox', 'top', 'soldier', 'cup', 'horse', 'tumbler', 'candle'];

export const GIFTS = {
  orange: { name: 'An Orange', hint: 'for one who fought plainly and well', why: { plain: 'Sweet, in the middle of winter. In the first years it was all I had to give.' } },
  musicbox: { name: 'A Music Box', hint: 'for one who answers steel with steel', why: { deflect: 'You turned my iron aside {deflects} times, and always on the beat. Turn it. Tonight it reaches the last note.' } },
  top: { name: 'A Spinning Top', hint: 'for one who is never where the blow lands', why: { rolls: 'You threw yourself into the snow {rolls} times. This one never stands still either.', perfect: '{perfect} times I struck the place where you had just been.' } },
  soldier: { name: 'A Tin Soldier', hint: 'for one who does not stop striking', why: { greed: 'He does not know when to stop. I thought you would get along.', fast: '{time}. Nobody has ever been in such a hurry to see me.' } },
  cup: { name: 'A Cup of Cocoa', hint: 'for one who drinks before my eyes, or never', why: { drank: 'Drink slowly this time. Nobody is going to strike you.', dry: 'A whole flask on your belt, and you never drank. Here. It is still warm.' } },
  horse: { name: 'A Rocking Horse', hint: 'for one who runs, and comes back', why: { ran: 'It runs all night and never gets away. You came back. That is the difference.', slow: '{time}. You let the night be long. So did I.' } },
  tumbler: { name: 'A Tumbler Doll', hint: 'for one who gets up again and again', why: { again: 'Push it over. It gets up. {falls} times I put you in the snow.' } },
  candle: { name: 'A Candle That Won’t Go Out', hint: 'for one I could not touch', why: { unhurt: 'I never touched you. Not once. Keep it lit for the others.' } },
  coal: { name: 'A Lump of Coal', hint: '', why: { dream: 'Still warm. You could not die tonight, and we both know it. Come back awake.' } },
};

const clamp01 = (x) => Math.max(0, Math.min(1, x));

/**
 * chooseGift({ stats, attempt, practice, count(key) }) → { id, reason, name, text }
 * count(key) = how often the list caught you doing that (keys of src/boss/list.js), 0 if unknown.
 */
export function chooseGift({ stats = {}, attempt = 1, practice = false, count = () => 0, time = '', number = String }) {
  if (practice) return describe('coal', 'dream', { stats, attempt, time, number });
  const s = { rolls: 0, perfect: 0, deflects: 0, heals: 0, hitsTaken: 0, attacks: 0, time: 0, ...stats };
  const min = Math.max(1, s.time / 60), answers = s.deflects + s.rolls || 1;
  const have = ownedGifts();
  const wish = [
    ['candle', 'unhurt', s.hitsTaken === 0 && s.time > 0 ? 9 : 0],
    ['tumbler', 'again', attempt >= 4 ? 0.75 + Math.min(0.9, (attempt - 4) * 0.06) : 0],
    ['musicbox', 'deflect', s.deflects >= 8 ? 0.35 + 1.1 * clamp01(s.deflects / answers) : 0],
    ['top', s.perfect >= 12 && s.perfect > s.rolls * 0.45 ? 'perfect' : 'rolls', s.rolls >= 15 ? 0.25 + 0.75 * clamp01(s.rolls / min / 16) + 0.05 * Math.min(6, count('panicroll')) : 0],
    ['soldier', s.time && s.time < 150 ? 'fast' : 'greed', (s.time && s.time < 150 ? 1.1 : 0) + 0.45 * clamp01(s.attacks / min / 30) + 0.12 * Math.min(6, count('greed') + count('interrupted'))],
    ['cup', s.heals === 0 ? 'dry' : 'drank', s.heals === 0 ? 1.25 : 0.10 * s.heals + 0.17 * Math.min(6, count('healface'))],
    ['horse', s.time > 420 ? 'slow' : 'ran', (s.time > 420 ? 0.95 : 0) + 0.18 * Math.min(6, count('runaway') + count('turtle'))],
    ['orange', 'plain', 0.5],
  ];
  let best = wish[7], top = -1;
  for (const w of wish) {
    const v = w[2] <= 0 ? -1 : w[2] * 0.55 ** Math.min(6, have[w[0]]?.n || 0);   // he does not like to give the same thing twice
    if (v > top) { top = v; best = w; }
  }
  return describe(best[0], best[1], { stats: s, attempt, time, number });
}

function describe(id, reason, { stats, attempt, time, number }) {
  const g = GIFTS[id], value = (k) => (k === 'falls' ? attempt - 1 : stats[k] ?? 0);
  const times = (n) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${number(n)} times`);
  const text = (g.why[reason] || Object.values(g.why)[0]).replace(/\{time\}/g, time)
    .replace(/\{(\w+)\} times/g, (_, k) => times(value(k)))
    .replace(/(^|[.!?] )([a-z])/g, (_, start, c) => start + c.toUpperCase());
  return { id, reason, name: g.name, text };
}

// ------------------------------------------------------------------------------------------------ how they look
const HEAD = `#version 300 es
precision highp float;
in vec2 vUv; in vec2 vPx; out vec4 o;
uniform vec4 uRect; uniform vec2 uRes, uTurn, uLight;
uniform float uTime, uAppear, uAlpha, uPoke, uPx;
#define PI 3.14159265
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float h3(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float n3(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fb(vec3 p){ return n3(p) * .55 + n3(p * 2.1 + 7.) * .28 + n3(p * 4.3 + 3.) * .17; }
float box(vec3 p, vec3 b, float r){ vec3 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, max(q.y, q.z)), 0.) - r; }
float cyl(vec3 p, float r, float h, float e){ vec2 d = vec2(length(p.xz) - r, abs(p.y) - h) + e; return min(max(d.x, d.y), 0.) + length(max(d, 0.)) - e; }
float cap(vec3 p, vec3 a, vec3 b, float r1, float r2){ vec3 q = p - a, d = b - a; float h = clamp(dot(q, d) / dot(d, d), 0., 1.); return length(q - d * h) - mix(r1, r2, h); }
float ell(vec3 p, vec3 r){ float a = length(p / r), b = length(p / (r * r)); return a * (a - 1.) / b; }
float tor(vec3 p, float R, float r){ return length(vec2(length(p.xz) - R, p.y)) - r; }
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
vec2 U(vec2 a, vec2 b){ return a.x < b.x ? a : b; }
struct Mat { vec3 c; float rough, metal; vec3 glow; };
const vec3 GOLD = vec3(.95, .62, .24), IVORY = vec3(.72, .65, .52), DRYRED = vec3(.16, .030, .028), WOOD = vec3(.15, .070, .032), NIGHT = vec3(.030, .042, .085), FIR = vec3(.022, .060, .045);
`;

// Every gift defines: vec2 gift(vec3 p) → distance, material; Mat paint(float id, vec3 p, vec3 n); and may define
// AIR (light that hangs around it, e.g. a flame). Its front looks to +z.
const TAIL = `
#ifndef GROUND
#define GROUND 1
#endif
vec3 toGift(vec3 p){
  p.y -= uPoke * .10;
  p.y -= .6; p.yz = rot(uTurn.y) * p.yz; p.y += .6;
  p.xz = rot(uTurn.x) * p.xz;
  return p / uAppear * 1.;
}
float snow(vec3 p){ return (p.y + .30 * dot(p.xz, p.xz) * .42 - .030 * n3(p * 3.1) - .012 * n3(p * 9.) + .02) * .8; }
vec2 map(vec3 p){
  vec2 d = gift(toGift(p)); d.x *= uAppear;
  #if GROUND
  float s = snow(p);
  if (s < d.x) d = vec2(s, 0.);
  #endif
  return d;
}
vec3 normal(vec3 p){
  vec3 n = vec3(0.);
  for (int i = 0; i < 4; i++){ vec3 e = .5773 * (2. * vec3((((i + 3) >> 1) & 1), ((i >> 1) & 1), (i & 1)) - 1.); n += e * map(p + e * .0014).x; }
  return normalize(n);
}
float shadow(vec3 p, vec3 l, float far){
  float r = 1., t = .02;
  for (int i = 0; i < 18; i++){ float h = map(p + l * t).x; r = min(r, 9. * h / t); t += clamp(h, .025, .16); if (r < .01 || t > far) break; }
  return smoothstep(0., 1., clamp(r, 0., 1.));
}
vec3 env(vec3 r){
  vec3 c = mix(vec3(.05, .06, .11), vec3(.11, .15, .30), smoothstep(-.2, .8, r.y));
  c += vec3(1.7, .82, .32) * exp(-pow(abs((r.y - .12) / .16), 2.)) * smoothstep(-.7, .9, dot(normalize(r.xz + 1e-4), vec2(.70, -.71)));
  c += vec3(1.4, .85, .42) * smoothstep(.80, .97, dot(r, normalize(vec3(-.55, .45, .75))));
  return c;
}
vec3 spec(vec3 n, vec3 v, vec3 l, vec3 f0, float rough){
  vec3 h = normalize(l + v); float a = rough * rough, a2 = a * a, nh = max(dot(n, h), 0.), nl = max(dot(n, l), 0.), nv = max(dot(n, v), .05);
  float d = nh * nh * (a2 - 1.) + 1.; float D = a2 / (PI * d * d + 1e-5); float k = (rough + 1.) * (rough + 1.) / 8.;
  float g = 1. / ((nl * (1. - k) + k) * (nv * (1. - k) + k)); vec3 F = f0 + (1. - f0) * pow(1. - max(dot(h, v), 0.), 5.);
  return min(D * g * .25 * F * nl, vec3(6.));
}
void main(){
  vec2 q = vec2(vUv.x * 2. - 1., 1. - vUv.y * 2.);
  vec3 ro = vec3(0., 1.28, 3.55), ta = vec3(0., .56, 0.);
  vec3 f = normalize(ta - ro), r = normalize(cross(f, vec3(0, 1, 0))), up = cross(r, f);
  vec3 rd = normalize(f * 3.55 + r * q.x + up * q.y);
  float t = 2.2, near = 1e9; vec2 h = vec2(0.); bool hit = false;
  for (int i = 0; i < 84; i++){
    h = map(ro + rd * t);
    near = min(near, h.x / (t * uPx * .30));
    if (h.x < .0009 * t){ hit = true; break; }
    t += h.x * .92; if (t > 5.8) break;
  }
  float cover = hit ? 1. : clamp(1. - near, 0., 1.);
  vec3 col = vec3(0.); float alpha = 0.;
  if (cover > 0. && t < 5.8){
    vec3 p = ro + rd * t, n = normal(p), v = -rd;
    Mat m; bool ground = h.y < .5;
    if (ground){
      float g = n3(p * 60.);
      m = Mat(vec3(.42, .48, .60), .8, 0., vec3(0.));
      n = normalize(n + (vec3(n3(p * 26.), n3(p * 26. + 9.), n3(p * 26. + 5.)) - .5) * .25);
      m.glow = vec3(1., .85, .6) * step(.985, hash(floor(p.xz * 90.))) * pow(max(0., sin(uTime * 1.3 + g * 40.)), 8.) * .5;
    } else m = paint(h.y, toGift(p), n);
    vec3 lp = vec3(uLight.x * 1.25, 1.35 + uLight.y * .9, 1.7), l1 = lp - p; float d1 = dot(l1, l1); l1 = normalize(l1);
    vec3 l2 = normalize(vec3(.80, .42, -.62));
    float s1 = shadow(p + n * .004, l1, 1.6), s2 = shadow(p + n * .004, l2, 1.6);
    float ao = 0., w = 1.; for (int i = 1; i <= 4; i++){ float e = .045 * float(i); ao += (e - map(p + n * e).x) * w; w *= .7; } ao = clamp(1. - ao * 2.6, 0., 1.);
    vec3 c1 = vec3(1., .66, .34) * 5.2 / (1. + d1), c2 = vec3(1., .52, .26) * 1.9;
    vec3 f0 = mix(vec3(.04), m.c, m.metal), dif = m.c * (1. - m.metal);
    vec3 fill = mix(vec3(.10, .10, .15), vec3(.20, .27, .48), n.y * .5 + .5) * .62;
    col = dif * (c1 * max(dot(n, l1), 0.) * s1 + c2 * max(dot(n, l2), 0.) * s2 + fill * ao);
    col += spec(n, v, l1, f0, m.rough) * c1 * s1 + spec(n, v, l2, f0, m.rough) * c2 * s2;
    vec3 F = f0 + (max(vec3(1. - m.rough), f0) - f0) * pow(1. - max(dot(n, v), 0.), 5.);
    col += env(reflect(rd, n)) * F * mix(ao, 1., .25) * (1. - .55 * m.rough);
    if (!ground) col += vec3(1., .60, .30) * pow(1. - max(dot(n, v), 0.), 3.) * .16 * ao;
    col += m.glow;
    alpha = cover;
    if (ground){ float e = length(vec2(p.x, p.z * 1.05)); alpha *= smoothstep(1.02, .42, e + .10 * n3(p * 5.)); }
  }
  col = col / (1. + max(col.r, max(col.g, col.b)) * .30) * 1.12;
  vec3 rgb = pow(max(col, 0.), vec3(1. / 2.2)) * alpha;
  float born = 1. - uAppear;
  float gl = exp(-dot(q - vec2(0., -.05), q - vec2(0., -.05)) * 3.2) * smoothstep(1., .72, length(q));
  rgb += vec3(1., .66, .30) * gl * (.085 + born * 1.5);
  #ifdef AIR
  { vec4 a = air(q, ro, rd); rgb = rgb * (1. - a.a) + a.rgb; alpha = max(alpha, a.a); }
  #endif
  o = vec4(rgb, alpha) * uAlpha;
}`;

const MODELS = {
  // The parcel he held out to you. uPoke is the lid here: 0 closed, 1 open.
  // the present he holds out in the last scene: midnight paper with gilded stars, a satin bow, a tag in his hand
  box: `
vec3 lidOf(vec3 p, float open){ vec3 l = p - vec3(0., .335, 0.) - vec3(-.62, .30, -.18) * open; l.xy = rot(-1.05 * open) * l.xy; l.yz = rot(.35 * open) * l.yz; return l; }
vec3 tagOf(vec3 p){ vec3 g = p - vec3(.262, -.015, .476); g.xy = rot(.17) * g.xy; g.yz = rot(.05) * g.yz; return g; }
vec2 gift(vec3 p){
  float open = smoothstep(0., 1., uPoke);
  p.y -= .40;
  vec3 a = p; float wob = .010 * sin(p.x * 9. + p.y * 5.) * sin(p.z * 8.);
  vec2 d = vec2(box(a - vec3(0., -.05, 0.), vec3(.46, .33, .46), .035) + wob * .5, 1.);
  d.x = max(d.x, -box(a - vec3(0., .20, 0.), vec3(.415, .42, .415), .02));
  float rib = min(box(a - vec3(0., -.05, 0.), vec3(.075, .340, .468), .012), box(a - vec3(0., -.05, 0.), vec3(.468, .340, .075), .012));
  rib = max(rib, -box(a - vec3(0., .20, 0.), vec3(.42, .43, .42), .02));
  d = U(d, vec2(rib, 2.));
  d = U(d, vec2(box(tagOf(p), vec3(.128, .084, .006), .004), 3.));
  vec3 l = lidOf(p, open);
  d = U(d, vec2(box(l, vec3(.49, .070, .49), .03) + wob * .4, 4.));
  d = U(d, vec2(min(box(l, vec3(.078, .078, .498), .012), box(l, vec3(.498, .078, .078), .012)), 2.));
  vec3 b = l - vec3(0., .135, 0.); b.x = abs(b.x); b.z += b.x * .10 * sign(l.x);
  if (length(b) < .52){
    vec3 k = b - vec3(.185, .060, 0.); k.xy = rot(-.36) * k.xy;
    float slim = mix(.50, 1., smoothstep(-.17, .06, k.x)), fold = sin(atan(k.y, k.x + .24) * 19. + k.z * 14.) * .0085 * smoothstep(.15, -.10, k.x);
    float loop = ell(k / vec3(1., slim, 1.), vec3(.185, .112, .092)) * .62 + fold;
    loop = max(loop, -ell(k - vec3(.030, -.012, .078), vec3(.118, .054, .070)));
    vec3 e = b - vec3(.205, -.066, .115); e.xz = rot(-.55) * e.xz; e.y += .30 * e.x * e.x - .014 * sin(e.x * 16.);
    float tail = max(box(e, vec3(.185, .008, .052), .006), (.20 - e.x) * -1. - abs(e.z) * .9);
    d = U(d, vec2(min(min(loop, tail * .8), ell(b - vec3(0., .012, 0.), vec3(.058, .062, .078)) + .004 * sin(b.z * 60.)) * .85, 2.));
  }
  return d;
}
float star4(vec2 q){ q = abs(q); return min(q.x * 3.3 + q.y, q.y * 3.3 + q.x); }
Mat paint(float id, vec3 p, vec3 n){
  float open = smoothstep(0., 1., uPoke); vec3 m = n; m.yz = rot(uTurn.y) * m.yz; m.xz = rot(uTurn.x) * m.xz;
  vec3 c0 = p - vec3(0., .40, 0.);
  if (id > 1.5 && id < 2.5) return Mat(vec3(.25, .013, .015) * (.82 + .36 * n3(p * vec3(60., 9., 60.))), .46, 0., vec3(.10, .02, .01) * uPoke);
  if (id > 2.5 && id < 3.5){
    vec3 g = tagOf(c0); float ink = 0.;                      // two lines in a hand you know by now
    for (int i = 0; i < 2; i++){ float y = g.y - (i == 0 ? .026 : -.026), w = i == 0 ? .088 : .060; ink = max(ink, smoothstep(.0085, .0035, abs(y + .010 * sin(g.x * 150. + float(i) * 2.) * (.6 + .4 * sin(g.x * 47.)))) * step(abs(g.x + (i == 0 ? 0. : .026)), w)); }
    ink = max(ink, smoothstep(.013, .008, length(g.xy - vec2(-.108, .058))));
    return Mat(mix(vec3(.62, .53, .37), vec3(.05, .025, .015), ink * step(.0, g.z)), .8, 0., vec3(0.));
  }
  vec3 g = c0;
  if (id > 3.5){ g = lidOf(c0, open); m.xy = rot(-1.05 * open) * m.xy; m.yz = rot(.35 * open) * m.yz; }
  vec3 an = abs(m); vec2 s = (an.y > max(an.x, an.z) ? g.xz : an.x > an.z ? g.zy : g.xy) / .128;
  vec2 k = fract(s) - .5, ic = floor(s); float odd = mod(ic.x + ic.y, 2.);
  float st = odd < .5 ? smoothstep(.40, .31, star4(k)) : smoothstep(.115, .075, length(k)) * .8;
  float inside = step(length(p.xz), .60) * step(.02, p.y) * step(max(abs(p.x), abs(p.z)), .425) * step(id, 1.5);
  st *= 1. - inside;
  vec3 c = mix(vec3(.013, .024, .088) * (.8 + .4 * n3(p * 5.)), GOLD, st);
  return Mat(c, mix(.50, .30, st), st * .92, vec3(2.6, 1.55, .62) * inside * uPoke);
}
#define AIR
vec4 air(vec2 q, vec3 ro, vec3 rd){
  float open = smoothstep(.1, 1., uPoke); vec2 c = q - vec2(0., -.02);
  float beam = exp(-pow(abs(c.x / (.34 + max(c.y, 0.) * .5)), 2.)) * smoothstep(-.12, .08, c.y) * exp(-max(c.y, 0.) * 1.9);
  float ray = .7 + .3 * sin(atan(c.x, c.y + .35) * 26. + uTime * 1.6) * sin(atan(c.x, c.y + .35) * 11. - uTime);
  return vec4(vec3(1., .70, .34) * beam * ray * open * 1.25 * smoothstep(1., .8, length(q)), 0.);
}`,

  orange: `
vec3 bend(vec3 p){ return p; }
vec2 gift(vec3 p){
  vec3 q = p - vec3(0., .47, 0.);
  float r = length(q);
  float dim = .035 * exp(-dot(q.xz, q.xz) * 55.) * step(0., q.y);
  vec2 d = vec2(r - .47 + dim + .0035 * n3(q * 34.), 1.);
  // cloves in two spirals, as they were stuck into oranges in winter
  float a = atan(q.z, q.x), y = q.y / max(r, .001);
  for (int i = 0; i < 2; i++){
    float lat = asin(clamp(y, -1., 1.)); float s = i == 0 ? 1. : -1.;
    float u = (a * s / (2. * PI)) * 4. + lat * 1.05; float band = (fract(u) - .5) / 4. * 2. * PI * cos(lat) * .80;
    float along = (fract(lat * 8.5) - .5) / 8.5;
    if (abs(lat) < 1.12){ vec3 c = vec3(band * .47, along * .47, r - .475); d = U(d, vec2(min(length(c * vec3(1., 1., .9)) - .017, length(c + vec3(0., 0., .012)) - .023) * .8, 2.)); }
  }
  vec3 s = q - vec3(0., .43, 0.);
  d = U(d, vec2(cap(s, vec3(0.), vec3(.02, .10, .01), .024, .017), 3.));
  vec3 l = s - vec3(.03, .06, .01); l.xz = rot(.5) * l.xz; float lx = l.x - .23; l.y -= .10 * sin(clamp(l.x, 0., .5) * 5.2) ;
  float w = .105 * (1. - pow(abs(abs(lx) / .24), 2.));
  d = U(d, vec2(max(max(abs(l.y + abs(l.z) * -.35) - .006, abs(l.z) - w), abs(lx) - .235) * .7, 4.));
  return d;
}
Mat paint(float id, vec3 p, vec3 n){
  if (id < 1.5){ float s = n3(p * 3.); return Mat(mix(vec3(.80, .235, .018), vec3(.88, .33, .03), s) * (.85 + .3 * n3(p * 60.)), .36, 0., vec3(.03, .006, 0.)); }
  if (id < 2.5) return Mat(vec3(.055, .028, .016), .75, 0., vec3(0.));
  if (id < 3.5) return Mat(vec3(.09, .06, .03), .8, 0., vec3(0.));
  vec3 q = p - vec3(.03, .96, .01); q.xz = rot(.5) * q.xz; float v = smoothstep(.006, .0, abs(q.z)) + .5 * smoothstep(.006, .0, abs(abs(q.z) * .8 - fract(q.x * 14.) / 14.));
  return Mat(mix(vec3(.030, .095, .034), vec3(.10, .17, .06), v), .40, 0., vec3(0.));
}`,

  musicbox: `
const float LID = 1.05;
float comb(vec3 p){ vec3 c = p; c.x -= clamp(floor(c.x / .042 + .5), -8., 8.) * .042; return box(c, vec3(.014, .006, .115), .003); }
vec2 gift(vec3 p){
  p.y -= .30;
  vec2 d = vec2(max(box(p, vec3(.56, .28, .40), .03), -box(p - vec3(0., .14, 0.), vec3(.50, .30, .34), .01)), 1.);
  d = U(d, vec2(max(abs(box(p, vec3(.565, .285, .405), .03)) - .004, abs(abs(p.y) - .235) - .016), 2.));
  vec3 l = p - vec3(0., .285, -.40); l.yz = rot(-LID) * l.yz; l -= vec3(0., .035, .40);
  d = U(d, vec2(max(box(l, vec3(.57, .045, .41), .028), -box(l + vec3(0., .05, 0.), vec3(.50, .055, .34), .01)), 1.));
  d = U(d, vec2(max(abs(box(l, vec3(.575, .05, .415), .03)) - .003, abs(l.y - .012) - .010), 2.));
  d = U(d, vec2(box(p - vec3(0., .02, 0.), vec3(.49, .02, .33), .01), 5.));
  // the cylinder with its pins, turning
  vec3 c = p - vec3(0., .155, -.10); float tr = uTime * (.55 + uPoke * 2.); c.yz = rot(tr) * c.yz;
  float R = length(c.yz), an = atan(c.z, c.y);
  d = U(d, vec2(max(R - .115, abs(c.x) - .36), 2.));
  float cx = floor(c.x / .042 + .5), ca = floor(an / (2. * PI) * 16. + .5);
  if (abs(cx) < 8.5 && hash(vec2(cx + 20., mod(ca, 16.) + 3.)) > .62){ float da = an - ca / 16. * 2. * PI; d = U(d, vec2(length(vec3(c.x - cx * .042, sin(da) * R, R - .117)) - .011, 6.)); }
  d = U(d, vec2(cyl(vec3(c.y, abs(c.x) - .375, c.z), .135, .012, .004), 2.));
  d = U(d, vec2(comb(p - vec3(0., .168, .145)), 6.));
  d = U(d, vec2(box(p - vec3(0., .155, .255), vec3(.37, .022, .04), .006), 2.));
  // the crank
  vec3 k = p - vec3(.60, .10, -.10);
  float cr = cyl(k.yxz, .022, .07, .005); k.yz = rot(tr) * k.yz; k.x -= .055;
  cr = min(cr, cap(k, vec3(0.), vec3(0., .17, 0.), .017, .015));
  d = U(d, vec2(cr, 2.)); d = U(d, vec2(cap(k, vec3(.02, .17, 0.), vec3(.115, .17, 0.), .028, .036), 7.));
  return d;
}
float star8(vec2 p, float r){ float a = atan(p.y, p.x), l = length(p); float k = abs(fract(a / (2. * PI) * 8.) - .5) * 2.; return l - r * mix(1., .42, k); }
Mat paint(float id, vec3 p, vec3 n){
  p.y -= .30;
  if (id < 1.5){
    float g = fb(vec3(p.x * 2.2, p.y * 26., p.z * 26.)); vec3 c = mix(WOOD * .75, WOOD * 1.9, g);
    float in1 = smoothstep(.004, -.004, star8(p.xy - vec2(0., -.01), .15)) * step(.38, p.z);
    float ring = smoothstep(.006, .002, abs(length(p.xy - vec2(0., -.01)) - .185)) * step(.38, p.z);
    float s = max(in1, ring);
    return Mat(mix(c, GOLD, s), mix(.32, .28, s), s, vec3(0.));
  }
  if (id < 2.5) return Mat(GOLD * (.75 + .35 * n3(p * 14.)), .27, 1., vec3(0.));
  if (id < 5.5) return Mat(DRYRED * .8, .95, 0., vec3(0.));
  if (id < 6.5) return Mat(vec3(.62, .64, .68), .24, 1., vec3(0.));
  return Mat(IVORY, .35, 0., vec3(0.));
}`,

  top: `
vec3 lean(vec3 p){ float pr = uTime * 1.15, k = .15 + .05 * sin(uTime * .37); p.xz = rot(pr) * p.xz; p.xy = rot(k) * p.xy; p.xz = rot(-pr) * p.xz; return p; }
vec2 gift(vec3 p){
  p = lean(p);
  vec2 q = vec2(length(p.xz), p.y);
  float up = dot(q - vec2(0., .84), normalize(vec2(.40, 1.))), low = dot(q - vec2(0., .04), normalize(vec2(1., -.98)));
  float d = -smin(-up, -low, .16) ;
  d = max(d, q.x - .56) - .012;
  d += .008 * smoothstep(.02, .0, abs(q.x - .30)) * step(.6, p.y);
  vec2 r = vec2(d, 1.);
  r = U(r, vec2(cap(p, vec3(0., .0, 0.), vec3(0., .12, 0.), .012, .055), 2.));
  r = U(r, vec2(cyl(p - vec3(0., .93, 0.), .042, .13, .012), 3.));
  r = U(r, vec2(ell(p - vec3(0., 1.09, 0.), vec3(.075, .060, .075)), 2.));
  r = U(r, vec2(tor(p - vec3(0., .835, 0.), .060, .022), 2.));
  return r;
}
Mat paint(float id, vec3 p, vec3 n){
  p = lean(p);
  float sp = uTime * (5. + 9. * uPoke), r = length(p.xz), a = atan(p.z, p.x) + sp;
  if (id < 1.5){
    float s = fract((a / (2. * PI)) * 6. + r * 2.2 + p.y * .8); float e = .05;
    float k = smoothstep(.0, e, s) * smoothstep(.5 + e, .5, s);
    vec3 c = mix(NIGHT * 1.5, IVORY, k);
    float g = max(smoothstep(.022, .012, abs(r - .30)) * step(.6, p.y), smoothstep(.030, .020, abs(p.y - .505)));
    c = mix(c, GOLD, g); c = mix(c, DRYRED * 1.6, smoothstep(.30, .29, r) * step(.6, p.y) * k);
    return Mat(c, mix(.28, .30, g), g, vec3(0.));
  }
  if (id < 2.5) return Mat(GOLD, .25, 1., vec3(0.));
  return Mat(WOOD * 1.6, .5, 0., vec3(0.));
}`,

  soldier: `
vec2 gift(vec3 p){
  p.y -= .02; p *= 1.02;
  float jaw = .030 * (uPoke * abs(sin(uTime * 9.)) + .12);
  vec3 m = vec3(abs(p.x), p.y, p.z);
  vec2 d = vec2(cyl(p - vec3(0., .035, 0.), .30, .035, .012), 1.);
  float leg = cap(m, vec3(.085, .10, .0), vec3(.080, .40, 0.), .068, .074);
  leg = min(leg, ell(m - vec3(.090, .10, .055), vec3(.072, .050, .120))); d = U(d, vec2(leg, 2.));
  vec3 b = p - vec3(0., .56, 0.); float w = mix(.155, .195, clamp(b.y / .36 + .5, 0., 1.));
  float coat = (length(vec2(length(b.xz * vec2(1., 1.12)) - w, max(abs(b.y) - .165, 0.))) - .02); coat = max(max(length(b.xz * vec2(1., 1.12)) - w - .01, abs(b.y) - .185), -1.);
  coat = smin(coat, cyl(p - vec3(0., .40, 0.), .185, .035, .02), .04); d = U(d, vec2(coat, 3.));
  d = U(d, vec2(cyl(p - vec3(0., .455, 0.), .190, .020, .006), 4.));
  float arm = cap(m, vec3(.245, .705, 0.), vec3(.262, .50, .02), .056, .050); arm = min(arm, cap(m, vec3(.262, .50, .02), vec3(.215, .47, .12), .049, .045)); d = U(d, vec2(arm, 3.));
  d = U(d, vec2(length(m - vec3(.205, .465, .155)) - .048, 5.));
  d = U(d, vec2(ell(m - vec3(.238, .745, 0.), vec3(.092, .034, .088)), 4.));
  vec3 h = p - vec3(0., .885, 0.);
  float head = cyl(h, .138, .125, .045); head = max(head, -box(h - vec3(0., -.062 - jaw * .5, .14), vec3(.062, .012 + jaw, .10), .004)); d = U(d, vec2(head, 6.));
  d = U(d, vec2(ell(h - vec3(0., .010, .142), vec3(.026, .030, .034)), 6.));
  float mo = cap(vec3(abs(h.x), h.yz), vec3(.008, -.026, .142), vec3(.098, .002, .112), .023, .008);
  float be = ell(h - vec3(0., -.150 - jaw, .098), vec3(.088, .092, .055)); d = U(d, vec2(min(mo, be) + .003 * sin(h.x * 210.), 7.));
  float hat = cyl(p - vec3(0., 1.145, 0.), .150, .135, .02); hat = min(hat, max(ell(p - vec3(0., 1.015, .07), vec3(.150, .018, .155)), -p.z)); d = U(d, vec2(hat, 8.));
  d = U(d, vec2(min(cyl(p - vec3(0., 1.035, 0.), .154, .014, .004), cyl(p - vec3(0., 1.268, 0.), .154, .012, .004)), 4.));
  d = U(d, vec2(cap(p, vec3(0., 1.18, .150), vec3(0., 1.36, .120), .020, .040) + .006 * n3(p * 40.), 7.));
  vec3 s = p - vec3(-.205, .465, .160);
  d = U(d, vec2(min(box(s - vec3(0., .33, 0.), vec3(.018, .29, .006), .004), box(s - vec3(0., .055, 0.), vec3(.055, .010, .018), .005)), 9.));
  return d;
}
Mat paint(float id, vec3 p, vec3 n){
  p.y -= .02; p *= 1.02; float wear = smoothstep(.70, .82, n3(p * 11.) * .7 + n3(p * 31.) * .3);
  Mat m = Mat(vec3(.3), .35, 0., vec3(0.));
  if (id < 1.5) m.c = FIR * 1.6; else if (id < 2.5) m.c = p.y < .24 ? vec3(.018) : IVORY * .9;
  else if (id < 3.5){ m.c = NIGHT * 2.3; if (p.z > 0. && p.y > .43 && p.y < .78 && abs(p.x) < .16){ float by = fract((p.y - .47) / .075) - .5; float bt = smoothstep(.016, .012, length(vec2(abs(p.x) - .062, by * .075))); float br = smoothstep(.007, .004, abs(by * .075)) * step(abs(p.x), .062); m.c = mix(m.c, GOLD, max(bt, br)); m.metal = max(bt, br); } }
  else if (id < 4.5) return Mat(GOLD * mix(1., .5, wear), .30, 1., vec3(0.));
  else if (id < 5.5) m.c = IVORY;
  else if (id < 6.5){ vec3 h = p - vec3(0., .885, 0.); m.c = vec3(.62, .36, .24); float ax = abs(h.x);
    m.c = mix(m.c, vec3(.46, .13, .09), smoothstep(.040, .015, length(vec2(ax - .078, h.y + .005))) * step(0., h.z) * .7);
    float ey = length(vec2(ax - .046, (h.y - .045) * .9)); if (h.z > 0.){ m.c = mix(m.c, vec3(.80, .76, .68), smoothstep(.026, .022, ey)); m.c = mix(m.c, vec3(.01), smoothstep(.013, .010, ey)); m.c = mix(m.c, vec3(.05, .03, .02), smoothstep(.009, .005, abs(h.y - .088 + ax * .16 - .006)) * step(.018, ax) * step(ax, .085)); } }
  else if (id < 7.5) m.c = vec3(.66, .63, .57); else if (id < 8.5) m.c = vec3(.014, .015, .020); else return Mat(vec3(.70, .72, .76), .22, 1., vec3(0.));
  m.c = mix(m.c, vec3(.30, .29, .28), wear * .8); m.metal = max(m.metal, wear * .8); return m;
}`,

  cup: `
vec2 gift(vec3 p){
  p.y -= .40;
  float r = length(p.xz), body = cyl(p, .36, .38, .035);
  body = max(body, -cyl(p - vec3(0., .08, 0.), .325, .39, .03));
  vec2 d = vec2(body, 1.);
  d = U(d, vec2(tor(p - vec3(0., .372, 0.), .345, .021), 2.));
  vec3 h = p - vec3(.40, .02, 0.); h.y *= .86; float han = max(length(vec2(length(h.xy) - .185, h.z * .72)) - .030, -(p.x - .345));
  d = U(d, vec2(han, 1.));
  float wave = .004 * sin(r * 34. - uTime * 2.4) * exp(-r * 6.) ;
  d = U(d, vec2(cyl(p - vec3(0., .05 + wave, 0.), .33, .20, .01), 3.));
  vec3 k = p - vec3(-.10, .275, -.02); k.xz = rot(.5) * k.xz; k.xy = rot(-.12) * k.xy; d = U(d, vec2(box(k, vec3(.085, .050, .075), .032), 4.));
  k = p - vec3(.10, .268, .10); k.xz = rot(-.7) * k.xz; k.xy = rot(.2) * k.xy; d = U(d, vec2(box(k, vec3(.075, .046, .075), .032), 4.));
  return d;
}
Mat paint(float id, vec3 p, vec3 n){
  p.y -= .40; float a = atan(p.z, p.x);
  if (id < 1.5){
    float chip = smoothstep(.70, .74, n3(p * 7.5) * .75 + n3(p * 22.) * .25);
    vec3 c = NIGHT * 2.0 * (1. - .0 * a); float sn = 0.;
    vec2 g = vec2(a / (2. * PI) * 12., p.y * 5.2 + .3); vec2 f = fract(g) - .5; f.x *= .95; float an = atan(f.y, f.x), l = length(f);
    sn = smoothstep(.03, .0, abs(sin(an * 3.)) * l - .012) * step(l, .34) + smoothstep(.02, .0, abs(l - .20) - .01) * step(.86, abs(cos(an * 3.)));
    c = mix(c, IVORY, clamp(sn, 0., 1.) * step(abs(p.y), .29));
    if (n.y > .5 || length(p.xz) < .335) c = IVORY * .95;
    c = mix(c, vec3(.05, .035, .030), chip); return Mat(c, mix(.18, .7, chip), 0., vec3(0.));
  }
  if (id < 2.5) return Mat(vec3(.03, .032, .04), .25, 0., vec3(0.));
  if (id < 3.5) return Mat(mix(vec3(.105, .040, .018), vec3(.24, .115, .055), smoothstep(.20, .33, length(p.xz) + .06 * n3(p * 16.))), .16, 0., vec3(.012, .004, .001));
  return Mat(vec3(.80, .74, .66), .85, 0., vec3(.03, .02, .012));
}
#define AIR
vec4 air(vec2 q, vec3 ro, vec3 rd){
  vec2 p = q - vec2(0., .26); float y = p.y; if (y < -.1) return vec4(0.);
  float n = n3(vec3(p.x * 5. + sin(y * 6. - uTime * 1.1) * .5, y * 3.2 - uTime * .55, uTime * .12)), m = n3(vec3(p.x * 10., y * 7. - uTime * .9, 4.));
  float s = smoothstep(.40, .80, n * .72 + m * .28) * exp(-pow(abs(p.x / (.16 + max(y, 0.) * .34)), 2.)) * smoothstep(-.08, .10, y) * smoothstep(.72, .12, y);
  return vec4(vec3(.62, .54, .50), 1.) * s * .42;
}`,

  horse: `
vec3 rock(vec3 p){ float a = (.085 + .10 * uPoke) * sin(uTime * 2.1); p.y -= 1.5; p.xy = rot(a) * p.xy; p.y += 1.5; p.x += a * .4; return p; }
vec2 gift(vec3 p){
  p = rock(p); vec3 m = vec3(p.xy, abs(p.z));
  vec3 c = vec3(p.x, p.y - 1.5, m.z - .185);
  float ro = max(length(vec2(length(c.xy) - 1.475, c.z)) - .026, abs(p.x) - .66);
  ro = min(ro, cap(p, vec3(.40, .085, -.185), vec3(.40, .085, .185), .020, .020)); ro = min(ro, cap(p, vec3(-.40, .085, -.185), vec3(-.40, .085, .185), .020, .020));
  vec2 d = vec2(ro, 1.);
  float b = ell(p - vec3(-.02, .60, 0.), vec3(.34, .165, .150)); b = smin(b, ell(p - vec3(-.22, .635, 0.), vec3(.165, .165, .145)), .08); b = smin(b, ell(p - vec3(.20, .645, 0.), vec3(.150, .165, .135)), .08);
  b = smin(b, cap(p, vec3(.25, .70, 0.), vec3(.405, .99, 0.), .115, .072), .09);
  float hd = cap(p, vec3(.405, 1.02, 0.), vec3(.595, .885, 0.), .082, .050); hd = smin(hd, ell(p - vec3(.455, .965, 0.), vec3(.085, .085, .062)), .05); b = smin(b, hd, .05);
  b = smin(b, cap(m, vec3(.375, 1.075, .035), vec3(.370, 1.155, .048), .026, .006), .02);
  float lg = cap(m, vec3(.235, .60, .085), vec3(.345, .355, .140), .070, .036); lg = min(lg, cap(m, vec3(.345, .355, .140), vec3(.405, .115, .180), .036, .030));
  float lb = cap(m, vec3(-.255, .60, .085), vec3(-.300, .360, .140), .080, .038); lb = min(lb, cap(m, vec3(-.300, .360, .140), vec3(-.405, .115, .180), .038, .030));
  b = smin(b, min(lg, lb), .045); d = U(d, vec2(b, 2.));
  d = U(d, vec2(min(ell(m - vec3(.412, .095, .182), vec3(.050, .040, .034)), ell(m - vec3(-.400, .095, .182), vec3(.050, .040, .034))), 5.));
  float wv = .012 * sin(p.y * 46. + p.x * 30.);
  float mane = ell((p - vec3(.265, .935, 0.)) , vec3(.085, .235, .042)); vec3 q = p - vec3(.275, .92, 0.); q.xy = rot(.48) * q.xy; mane = ell(q, vec3(.070, .245, .040)) + wv * .6;
  mane = min(mane, cap(p, vec3(.395, 1.12, 0.), vec3(.475, 1.045, 0.), .034, .018) + wv * .4);
  float tail = cap(p, vec3(-.370, .72, 0.), vec3(-.500, .60, 0.), .036, .056); tail = smin(tail, cap(p, vec3(-.500, .60, 0.), vec3(-.545, .36, 0.), .056, .016), .05) + wv * .7; d = U(d, vec2(min(mane, tail) * .8, 3.));
  float sad = max(ell(p - vec3(-.02, .615, 0.), vec3(.205, .180, .172)), -(p.y - .60 + p.x * p.x * 2.)); d = U(d, vec2(sad, 4.));
  float strap = max(abs(ell(p - vec3(-.02, .60, 0.), vec3(.345, .172, .157))) - .004, abs(p.x + .02) - .022); d = U(d, vec2(strap, 6.));
  float br = max(abs(hd) - .008, abs(dot(p.xy - vec2(.535, .930), normalize(vec2(.82, -.57)))) - .009); d = U(d, vec2(br, 6.));
  return d;
}
Mat paint(float id, vec3 p, vec3 n){
  p = rock(p); float worn = smoothstep(.62, .78, n3(p * 9.) * .7 + n3(p * 27.) * .3);
  if (id < 1.5) return Mat(mix(DRYRED * 1.3, WOOD * 2., worn), .45, 0., vec3(0.));
  if (id < 2.5){
    float da = smoothstep(.34, .22, abs(n3(p * 13.) - .55) * 2.) * smoothstep(.45, .75, p.y) * .5; vec3 c = mix(IVORY * .95, vec3(.20, .19, .20), da);
    c = mix(c, WOOD * 2.4, worn * .75); float e = length(vec2(p.x - .470, p.y - .985)); if (abs(p.z) > .03){ c = mix(c, vec3(.012), smoothstep(.019, .014, e)); }
    c = mix(c, vec3(.10, .06, .05), smoothstep(.010, .006, length(vec2(p.x - .612, p.y - .893)))); return Mat(c, .38, 0., vec3(0.));
  }
  if (id < 3.5) return Mat(vec3(.050, .030, .020) * (.7 + .8 * n3(p * 45.)), .7, 0., vec3(0.));
  if (id < 4.5){ float s = smoothstep(.012, .006, abs(abs(p.x + .02) - .165)); return Mat(mix(NIGHT * 2.2, GOLD, s), .6, s, vec3(0.)); }
  if (id < 5.5) return Mat(vec3(.03), .4, 0., vec3(0.));
  return Mat(GOLD, .3, 1., vec3(0.));
}`,

  tumbler: `
vec3 sway(vec3 p){
  float k = .10 + uPoke * .62; float a = k * sin(uTime * 3.1), b = k * .55 * sin(uTime * 2.47 + 1.);
  p.x -= a * .40; p.z -= b * .40; p.y -= .40; p.xy = rot(a) * p.xy; p.zy = rot(b) * p.zy; p.y += .40; p.xz = rot(.35 + .25 * sin(uTime * .31)) * p.xz; return p;
}
vec2 gift(vec3 p){
  p = sway(p);
  float d = smin(length(p - vec3(0., .40, 0.)) - .40, length(p - vec3(0., .915, 0.)) - .255, .10);
  vec2 r = vec2(d, 1.);
  float ka = max(abs(length(p - vec3(0., .915, 0.)) - .262) - .006, -1.); float face = length((p.xy - vec2(0., .905)) * vec2(1., .94)) - .170;
  r = U(r, vec2(max(ka, -max(face, -p.z)) - .003, 2.));
  r = U(r, vec2(tor((p - vec3(0., .700, 0.)), .205, .028), 3.));
  vec3 k = p - vec3(0., .690, .225); k.x = abs(k.x); r = U(r, vec2(min(length(k) - .036, ell(vec3(rot(.6) * (k.xy - vec2(.060, -.030)), k.z), vec3(.066, .028, .022))), 3.));
  r = U(r, vec2(ell(p - vec3(0., .895, .250), vec3(.022, .020, .022)), 4.));
  return r;
}
Mat paint(float id, vec3 p, vec3 n){
  p = sway(p); vec3 c; float met = 0.;
  if (id < 1.5){
    if (p.y > .70){
      c = vec3(.70, .50, .38); float ax = abs(p.x); vec2 q = vec2(ax, p.y);
      c = mix(c, vec3(.62, .17, .11), smoothstep(.052, .018, length(q - vec2(.092, .868))) * .75);
      float e = length((q - vec2(.066, .938)) * vec2(1., .72)); c = mix(c, vec3(.012), smoothstep(.0205, .0175, e)); c = mix(c, vec3(.9), smoothstep(.0065, .0045, length(q - vec2(.071, .946))));
      c = mix(c, vec3(.06, .03, .02), smoothstep(.006, .003, abs(length(q - vec2(.066, .955)) - .036)) * step(.955, p.y) * step(abs(ax - .066), .034));
      c = mix(c, vec3(.34, .06, .05), smoothstep(.007, .003, abs(length(p.xy - vec2(0., .872)) - .050)) * step(p.y, .848));
      c = mix(c, vec3(.13, .07, .03), smoothstep(.0, .012, length((p.xy - vec2(0., .855)) * vec2(1., .80)) - .152 ) * step(.94, p.y));
    } else {
      c = NIGHT * 2.1; float a = atan(p.z, p.x), y = p.y;
      float ap = length((p.xy - vec2(0., .37)) * vec2(1., .90)) - .235; float fr = step(0., p.z);
      vec2 g = vec2(a / (2. * PI) * 14., (y - .02) * 11.); g.x += .5 * mod(floor(g.y), 2.); vec2 f = fract(g) - .5; float s = smoothstep(.15, .10, length(f)); c = mix(c, GOLD * .8, s * step(.0, ap + (1. - fr)));
      if (ap < 0. && fr > .5){ c = IVORY; vec2 q = p.xy - vec2(0., .37); float an = atan(q.y, q.x) + PI * .5, l = length(q); float pet = smoothstep(.012, .0, l - .115 * (.55 + .45 * abs(cos(an * 3.)))); c = mix(c, DRYRED * 2.0, pet); c = mix(c, GOLD, smoothstep(.036, .030, l));
        float lf = smoothstep(.01, .0, abs(l - .165) - .012) * step(.2, sin(an * 6.)); c = mix(c, FIR * 2.4, lf); }
      c = mix(c, GOLD, smoothstep(.014, .009, abs(ap)) * fr); met = smoothstep(.014, .009, abs(ap)) * fr;
    }
  } else if (id < 2.5){ c = DRYRED * 1.5; vec3 g = p * 13.; c = mix(c, IVORY, smoothstep(.20, .14, length(fract(g.xy) - .5)) * .8); }
  else if (id < 3.5) c = DRYRED * 1.7; else c = vec3(.66, .30, .22);
  float worn = smoothstep(.72, .84, n3(p * 10.) * .7 + n3(p * 33.) * .3); c = mix(c, WOOD * 2.2, worn * .7);
  return Mat(c, .24 + worn * .4, met, vec3(0.));
}`,

  candle: `
vec2 gift(vec3 p){
  float r = length(p.xz), a = atan(p.z, p.x);
  float dish = max(abs(length(p - vec3(0., .80, 0.)) - .78) - .012, max(r - .46, p.y - .4)); dish = min(dish, tor(p - vec3(0., .175, 0.), .463, .018));
  vec3 h = p - vec3(.60, .16, 0.); dish = min(dish, length(vec2(length(h.xy) - .105, h.z)) - .020);
  dish = smin(dish, cyl(p - vec3(0., .10, 0.), .165, .075, .02), .03); vec2 d = vec2(dish, 1.);
  float top = .80 + .020 * sin(a * 2. + 1.) ; float rr = .128 - .010 * p.y;
  float wax = max(r - rr, abs(p.y - top * .5) - top * .5) - .012; wax = max(wax, -(length(p - vec3(0., top + .085, 0.)) - .115));
  for (int i = 0; i < 5; i++){ float an = float(i) * 1.257 + .4, l = .18 + .32 * fract(float(i) * .618); vec3 c = vec3(cos(an) * .132, 0., sin(an) * .132); wax = smin(wax, cap(p, c + vec3(0., top, 0.), c * 1.06 + vec3(0., top - l, 0.), .016, .032), .03); }
  wax = smin(wax, ell(p - vec3(0., .155, 0.), vec3(.21, .035, .20)), .05); d = U(d, vec2(wax, 2.));
  d = U(d, vec2(cap(p, vec3(0., .72, 0.), vec3(.012, .885, 0.), .010, .008), 3.));
  return d;
}
Mat paint(float id, vec3 p, vec3 n){
  if (id < 1.5) return Mat(GOLD * (.62 + .45 * n3(p * 9.)), .30, 1., vec3(0.));
  if (id < 2.5){ float g = smoothstep(.25, .92, p.y); return Mat(vec3(.72, .60, .42), .42, 0., vec3(1.05, .50, .16) * g * g * .75); }
  return Mat(vec3(.02), .9, 0., vec3(1.6, .5, .1) * smoothstep(.85, .89, p.y));
}
#define AIR
vec4 air(vec2 q, vec3 ro, vec3 rd){
  // where the wick is on the screen: the camera looks slightly down
  vec2 p = q - vec2(0., .335); p.x += .018 * sin(uTime * 2.3) * max(p.y + .02, 0.) * 6. + uTurn.x * .0; float fl = 1. + .05 * sin(uTime * 11.) + .04 * sin(uTime * 7.3) + uPoke * .35;
  p.y /= fl; float w = .052 * smoothstep(-.045, .03, p.y) * (1. - smoothstep(.01, .27, p.y));
  float body = smoothstep(w, w * .25, abs(p.x)) * step(.001, w), core = smoothstep(w * .75, .0, abs(p.x)) * smoothstep(-.02, .04, p.y) * smoothstep(.20, .05, p.y);
  float gl = exp(-dot(p - vec2(0., .06), p - vec2(0., .06)) * 9.) * .42 + exp(-dot(p - vec2(0., .06), p - vec2(0., .06)) * 60.) * .55;
  vec3 c = vec3(1., .56, .16) * body * .85 + vec3(1., .88, .62) * core * .75; c = mix(c, vec3(.16, .26, .75) * body, smoothstep(.02, -.03, p.y) * .7);
  return vec4(c + vec3(1., .58, .22) * gl * (.92 + .08 * sin(uTime * 9.)) * smoothstep(1., .7, length(q)), body * .55);
}`,

  coal: `
vec2 gift(vec3 p){
  p.y -= .40; float d = -1.;
  for (int i = 0; i < 13; i++){ float f = float(i); float z = 1. - 2. * (f + .5) / 13., a = f * 2.399963, r = sqrt(1. - z * z); vec3 n = vec3(r * cos(a), z, r * sin(a)); d = max(d, dot(p, n * vec3(1., 1.12, 1.) ) - .385 - .085 * fract(sin(f * 12.9) * 43.5)); }
  d += .040 * (n3(p * 5.) - .5) + .018 * (n3(p * 15.) - .5) - .01;
  return vec2(d * .85, 1.);
}
Mat paint(float id, vec3 p, vec3 n){
  p.y -= .40; float a = n3(p * 3.6 + 11.), b = n3(p * 7.5 + 2.); float cr = abs(a * .7 + b * .3 - .5); float beat = .62 + .38 * sin(uTime * 1.5) + uPoke * .9;
  float g = smoothstep(.040, .0, cr), g2 = smoothstep(.13, .0, cr); float sh = n3(p * 24.);
  return Mat(vec3(.018, .017, .019) * (.6 + sh), mix(.20, .55, sh), .0, (vec3(2.9, .85, .12) * g + vec3(.42, .06, .008) * g2) * beat);
}`,
};

export function giftShader(id) { return HEAD + (MODELS[id] || MODELS.orange) + TAIL; }
