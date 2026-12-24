// A real hand. Every letter is a set of pen strokes (not a font): a broad nib held at 40 degrees is swept along
// them, so thick and thin come out the way they do on paper, and a quill can be seen writing it.
//
//   import { createScribe, measure, paintParchment, paintFeather } from './quill.js';
//   const s = createScribe({ width: 900, height: 600 });      // its own ink layer, in the units you draw in
//   const id = s.write('He rolled in panic.', { x: 80, y: 120, size: 40, color: '#2a0d08' });   // y = baseline
//   s.strike(id); s.underline(id); s.tally(id, 3); s.tick(id); // all of these queue up, one pen does them in order
//   s.update(dt); s.draw(ctx);                                 // ink, wet shine, then the quill on top
//   s.busy                                                     // is the pen still at work
//   s.finish()                                                 // everything still queued is on the page at once
// Units inside a glyph: x-height 10, capitals 16.5, ascender 17.4, descender -7. `size` is the capital height in px.

const CAP = 16.5;
const SLANT = 0.13;
const NIB = (40 * Math.PI) / 180;
const NX = Math.cos(NIB), NY = Math.sin(NIB);

// advance | stroke | stroke | ...     each stroke is x,y points on a smooth curve (y up, baseline 0)
const SRC = {
  a: '9.4|7.2,8.8 5,10 2.4,8.6 1,5 1.4,1.6 3,.2 5,1.6 6.8,5 7.6,9.8|7.6,9.8 7,4 7,1 8,.1 9.6,1.4',
  b: '9.3|1.2,16 2.8,17.4 2.4,10 2,2.2|2,5 3.6,8.6 6,10 8,8.4 8,4 6.4,.8 4,0 2,1.6',
  c: '7.8|7.4,8.4 5.4,10 2.6,8.4 1.2,4.8 1.8,1.4 4,0 6.2,.6 7.6,2',
  d: '9.6|7.2,8.8 5,10 2.4,8.6 1,5 1.4,1.6 3,.2 5,1.6 7.2,5.4|6.6,16.2 8.2,17.4 7.6,9 7.2,2 8,.1 9.6,1.4',
  e: '7.8|1.4,4.8 4.4,5.6 6.6,7.4 6,9.6 4,10 1.8,7.6 1.2,4 2.4,.8 4.6,0 7.6,2',
  f: '6|7.6,16.2 5.8,17.6 4.2,16 3.5,11 3,4 2.5,-2 1.3,-5.6 -.8,-6|.8,9.6 6,10.1',
  g: '9.2|7.2,8.8 5,10 2.4,8.6 1,5 1.4,1.6 3,.2 5,1.6 6.8,5 7.6,9.8|7.6,9.8 7.1,3 6.6,-3.4 4.4,-6.6 1.6,-6.4 .2,-4.6',
  h: '10|1.4,16 3,17.4 2.5,9 2,0|2.3,5 4.2,8.8 6.6,10 8,8.6 7.6,4 7.6,1 8.6,.1 10.1,1.4',
  i: '4.6|.6,8.2 2.4,10 2.1,5 1.9,1.2 2.9,.1 4.5,1.4|2.6,14.2 3.6,13.3',
  j: '4.6|.8,8.4 2.6,10 2.3,3 1.7,-3.6 0,-6.4 -2,-6|2.8,14.2 3.8,13.3',
  k: '9.2|1.4,16 3,17.4 2.5,9 2,0|2.4,4.6 5,8.8 7.2,10 8,8.4 6,6 3,5.2|3.4,5.2 6,2.4 7.6,.2 9.4,1.2',
  l: '4.8|1.2,16 2.8,17.4 2.4,9 2.1,1.8 3,.1 4.7,1.4',
  m: '14|.6,8.2 2.4,10 2.1,5 1.8,0|2.1,5 3.8,8.8 5.8,10 7,8.6 6.7,4 6.5,0|6.8,5 8.6,8.8 10.6,10 11.9,8.6 11.5,4 11.4,1 12.4,.1 14,1.4',
  n: '9.8|.6,8.2 2.4,10 2.1,5 1.8,0|2.1,5 4,8.8 6.4,10 7.8,8.6 7.4,4 7.3,1 8.3,.1 9.9,1.4',
  o: '9|5,10 2.4,8.6 1,5 1.8,1.2 4.2,0 6.8,1.4 8.2,5 7.6,8.6 5,10 4,9.8',
  p: '9.4|.8,8.4 2.6,10 2.2,4 1.7,-3 1.4,-7.2|2.2,5.4 4,8.8 6.4,10 8.2,8.4 8.2,4.2 6.6,.8 4.2,0 2.2,1.6',
  q: '9.4|7.2,8.8 5,10 2.4,8.6 1,5 1.4,1.6 3,.2 5,1.6 6.8,5 7.6,9.8|7.6,9.8 7,3 6.5,-4 6.4,-7 8.6,-5.4',
  r: '6.9|.6,8.2 2.4,10 2.1,5 1.8,0|2.1,5 3.8,8.8 5.6,10 7.2,9.2',
  s: '7.2|6.7,8.6 4.8,10 2.6,9.2 2.4,7 4.6,5.2 6.2,3 5,.6 2.8,0 .6,1.5',
  t: '6.3|3.5,14.2 3,8 2.6,2.4 3.4,.1 5.2,.4 6.4,1.7|.6,9.7 6.2,10.2',
  u: '9.7|.6,8.2 2.3,10 2,4.6 2.2,1 4,0 6,1.6 7.4,5|7.8,10 7.3,4 7.2,1 8.2,.1 9.8,1.4',
  v: '8.3|.6,8.2 2.2,10 3,5 4,.2|4,.2 6.4,4 8,8.6 7.1,10.1',
  w: '12.4|.6,8.2 2.2,10 2.8,5 3.8,.2|3.8,.2 5.8,4 7,9|7,9 7.5,4 8.4,.2|8.4,.2 10.6,4 12.1,8.6 11.2,10.1',
  x: '8.8|.8,8.6 2.6,10 4.4,6 6,1.2 7.6,.1 9,1.6|8.5,9.6 6.8,9.4 4.4,5 2.2,.6 .5,.5',
  y: '9.4|.6,8.2 2.3,10 2,4.6 2.2,1 4,0 6,1.6 7.4,5|7.8,10 7.2,3 6.4,-3.4 4,-6.6 1,-6.2',
  z: '8.4|1,8.8 2.8,10 7.4,9.6|7.4,9.6 4.2,5 .8,.4|.8,.4 3.4,1 6,.1 8.4,1.5',
  A: '13.4|8.8,17 6,10 3.4,3 1,-.4 -1.8,1|8.8,17 9.6,9 10.6,1.4 12,0 13.6,1.4|2.6,5.8 7,6.8 11.4,6.2',
  B: '11.6|3.6,15.6 3.3,8 2.8,.8|.2,13.6 3.4,16.6 7.8,16.6 9.5,13.4 7.6,10 4,9|4,9 8.2,8.8 10.8,5.4 9,1.4 5,0 .8,1.4',
  C: '11.6|10.8,13.8 9,16.8 5.4,16.2 2.2,12 1.2,6.4 3.2,1.4 7,0 10.4,1.6 12,4',
  D: '13.2|3.8,15.6 3.3,8 2.9,.8|0,13.6 3.6,16.8 8.4,16.4 12,12 11.8,5.4 8.4,1 4.2,0 .6,1.5',
  E: '10.8|10.2,14.2 7.8,16.8 4.2,16 3,13 4.4,10 7.6,9|7.6,9 3.6,8.4 1.4,5 2.8,1.2 6.6,0 10.8,2.6',
  F: '10.4|5.2,15.8 4.8,8 3.7,1.6 1.6,-.4 -.8,1|0,13.6 2.8,16.4 8,16 12,17.4|1.8,8.6 5,9 9.4,9.6',
  G: '12.8|11,14 9,16.8 5.4,16.2 2.2,12 1.2,6.4 3.2,1.4 6.6,0 9.8,2 10.8,7|7,6.8 10.8,7.4 13.2,6.8|10.8,7.2 10.4,-1 8,-4.8 4.4,-4.6',
  H: '14|.2,14.4 3,16.8 3.2,9 2.6,2 .6,-.3|3,8.2 7,9.3 11,8.8|13,17 10.9,14 10.6,6 11,1 12.4,0 14.2,1.5',
  I: '6.4|1.6,16 3.6,16.8 6.8,16.4|4.4,16.4 3.9,9 3.4,.6|.2,.4 3.2,.1 5.8,.9',
  J: '7.6|.8,13.8 3.6,16.6 8.8,16.2|6,16 5.7,6 4.6,-2 2.2,-5 -1,-3.8',
  K: '12.8|.2,14.4 3,16.8 3,8 2.3,-.2|11.4,16.6 8.6,14.4 5.6,10 3,8.4|4.4,9 7.4,5 9.8,1 12,0 13.8,1.6',
  L: '11.2|7.8,14 6.5,16.8 4.3,15.4 3.8,9 3.2,3 1,.5|1,.5 4.6,1 8,0 11.6,2',
  M: '17|-.8,1 1.4,0 3,6 4.4,12 5.3,16.6|5.3,16.6 6.8,9 8.6,2|8.6,2 10.8,9 13.2,16.6|13.2,16.6 13.3,8 13.8,1 15.2,0 17,1.6',
  N: '13.4|-.6,.9 1.6,0 2.7,6 3.4,12 3.8,16.6|3.8,16.6 6.8,9 10.4,.4|10.4,.4 10.9,8 11.7,14 14,17',
  O: '13|7,16.8 3,14.6 1.2,9 2.4,3 6,0 10,1.8 12,7.4 11,13.6 7.6,16.7 4.4,14.8',
  P: '11|4,15.8 3.7,8 3,1.6 .8,-.3|0,13.4 3.4,16.6 8,16.4 10.6,12.6 8.4,8.4 3.6,7.4',
  Q: '13.4|7,16.8 3,14.6 1.2,9 2.4,3 6,0 10,1.8 12,7.4 11,13.6 7.6,16.7 4.4,14.8|6.2,4 9.4,.6 13.4,-2.4 16.4,-.8',
  R: '12.4|4,15.8 3.7,8 3,1.6 .8,-.3|0,13.4 3.4,16.6 8,16.4 10.4,12.8 8.4,8.8 4.4,7.8|5.6,8 8,4 10.4,.6 12.2,0 14,1.6',
  S: '10.6|10.2,13.6 8.6,16.8 5,16.6 2.8,13.6 4.4,10.2 8,7.4 9.3,3.6 6.6,.2 3,0 .2,2.6',
  T: '11.4|-.4,13.8 .8,16.2 6,15.8 13,16.9|6.8,15.9 6.3,8 5.7,.6|3.2,.4 5.8,.1 8.2,.9',
  U: '13.8|.2,14.2 2.8,16.8 2.8,9 3.2,2.4 6,0 9,2 10.8,7|11.6,16.8 11,8 11,1.4 12.4,0 14.2,1.6',
  V: '12.4|.2,14 2.8,16.8 4.4,8 6.2,.2|6.2,.2 9.6,8 12.4,15 14.4,17',
  W: '18|.2,14 2.8,16.8 3.8,8 5.2,.2|5.2,.2 8,8 10,14.8|10,14.8 11,7 12.4,.2|12.4,.2 15.6,8 18,15 20,17',
  X: '12.4|.4,14.2 3,16.8 6,10 9.4,2 11.4,0 13.4,1.8|12,16.6 9.4,14.6 5.4,7 2.4,1 -.4,.2',
  Y: '11.4|.2,14.2 2.8,16.8 3.4,11 5.6,8.2 9.6,10.6|11.4,16.8 10,9 8,1 5,-4.4 1.2,-4.4',
  Z: '11.6|1,13.4 3,16.4 11,16|11,16 6,8 .6,.4|.6,.4 5,1.2 8.6,0 12,2',
  0: '9.4|5,12 2,9.6 1.2,5.6 2.6,1 5,0 7.8,2.4 8.6,6.6 7.2,10.8 4.6,12',
  1: '5.8|1.2,9.2 3.8,12 3.6,6 3.4,0',
  2: '8.8|1.2,9.4 3.6,12 6.6,11.4 6.8,8.4 4,4 .8,.4|.8,.4 4,1 6.4,0 8.6,1.4',
  3: '8.4|1.2,10.2 4,12 6.8,10.6 6,7.6 3.4,6.6|3.4,6.6 6.8,5.8 7.5,2.4 4.6,0 1,1.2',
  4: '8.8|5.8,12.2 3,7.6 .6,3.8|.6,3.8 4.4,4.2 8.6,4.4|6.3,8 5.8,3 5.5,-1.8',
  5: '8.2|2.8,11.6 2,6.6|2,6.6 5,7.6 7.5,5 6.6,1.6 4,0 .8,1.2|2.8,11.6 5,11.4 8,12.5',
  6: '8.6|7.2,12.2 3.6,9.6 1.4,5.4 2.4,1 5,0 7.5,2.2 7,5.6 4.6,6.8 2,4.8',
  7: '8|.8,10 2.4,11.8 8,11.4|8,11.4 5.2,6 3.4,0',
  8: '8.4|6.9,10.4 4.4,12 2.2,10 3.6,7.2 6.6,4.6 7,1.8 4.4,0 1.8,1.6 2.4,4.8 5.4,7 7,9.4 6.6,10.8',
  9: '8.6|7,9.6 4.6,12 2,9.8 2.2,6.4 4.6,5.2 7,7.4 7.3,9.8|7.3,9.8 6.8,4 5.4,0 3.4,-2.2',
  '.': '4|1.3,.9 2.3,0',
  ',': '4|1.5,1 2.5,0 .9,-2.8',
  "'": '3.6|2.4,17.2 1.4,13.4',
  '"': '6|2.2,17.2 1.4,13.6|4.6,17.2 3.8,13.6',
  '!': '5|2.8,17 2.2,10 1.9,4.6|1.4,.9 2.4,0',
  '?': '8|.8,13.4 3,16.6 6.4,15.6 6.7,12 4,9 3.4,4.8|2.8,.9 3.8,0',
  '-': '7|1,5.4 5.8,6.2',
  '\u2014': '13|.6,5.4 6,6.4 12,5.8',
  ':': '4.2|1.8,7.4 2.8,6.5|1.3,.9 2.3,0',
  ';': '4.2|1.8,7.4 2.8,6.5|1.5,1 2.5,0 .9,-2.8',
  '&': '11.6|10.8,.6 6.4,5.4 3.6,10.6 4.8,13.6 7.2,11.8 5.2,7.6 1.6,4 2.6,.4 6,.2 9.2,4.4 10.4,7.4',
  '(': '5|4.4,17.4 1.8,11 1.8,4 4.4,-2.4',
  ')': '5|.8,17.4 3.2,11 3.2,4 .4,-2.4',
  '/': '7|6.4,17 3.6,7 .6,-2.6',
  '\u00d7': '8|1.2,8 6.4,1.4|6.6,8 1,1.4',
};

const ALIAS = { '\u2019': "'", '\u2018': "'", '\u201c': '"', '\u201d': '"', '\u2013': '\u2014', '\u2026': '...' };
const KERN = {
  T: { a: -1.6, e: -1.8, o: -1.8, r: -1.2, u: -1, h: 0.4, i: -0.6, y: -1.2 },
  V: { a: -1.4, e: -1.4, o: -1.4 }, W: { a: -1.2, e: -1.2, o: -1.2, h: 0.4 }, Y: { o: -1.6, e: -1.4, a: -1.4 },
  F: { a: -1, o: -1, r: -0.6 }, P: { a: -0.8, o: -0.6 }, r: { a: -0.5, o: -0.4, e: -0.4 }, f: { o: -0.4, e: -0.4, l: 1, i: 0.8 }, A: { l: 0.4 },
};

const STEP = 0.55;
const cache = new Map();

// smooth curve through the points, re-sampled at even steps: [x, y, x, y, ...]
function curve(pts) {
  const n = pts.length / 2;
  if (n === 2) {
    const d = Math.hypot(pts[2] - pts[0], pts[3] - pts[1]), k = Math.max(2, Math.ceil(d / STEP)), out = [];
    for (let i = 0; i <= k; i++) out.push(pts[0] + ((pts[2] - pts[0]) * i) / k, pts[1] + ((pts[3] - pts[1]) * i) / k);
    return out;
  }
  const px = (i) => pts[2 * Math.max(0, Math.min(n - 1, i))], py = (i) => pts[2 * Math.max(0, Math.min(n - 1, i)) + 1];
  const raw = [];
  for (let i = 0; i < n - 1; i++) {
    const x0 = px(i - 1), x1 = px(i), x2 = px(i + 1), x3 = px(i + 2), y0 = py(i - 1), y1 = py(i), y2 = py(i + 1), y3 = py(i + 2);
    const a = Math.max(1e-3, Math.sqrt(Math.hypot(x1 - x0, y1 - y0))), b = Math.max(1e-3, Math.sqrt(Math.hypot(x2 - x1, y2 - y1))), c = Math.max(1e-3, Math.sqrt(Math.hypot(x3 - x2, y3 - y2)));
    // centripetal tangents: no loops, no overshoot
    const m = (p0, p1, p2, p3) => {
      let t1 = p2 - p1, t2 = p2 - p1;
      if (i > 0) t1 = b * ((p1 - p0) / a - (p2 - p0) / (a + b) + (p2 - p1) / b);
      if (i < n - 2) t2 = b * ((p2 - p1) / b - (p3 - p1) / (b + c) + (p3 - p2) / c);
      return [t1, t2];
    };
    const [tx1, tx2] = m(x0, x1, x2, x3), [ty1, ty2] = m(y0, y1, y2, y3);
    for (let k = i ? 1 : 0; k <= 12; k++) {
      const t = k / 12, t2 = t * t, t3 = t2 * t, h1 = 2 * t3 - 3 * t2 + 1, h2 = t3 - 2 * t2 + t, h3 = -2 * t3 + 3 * t2, h4 = t3 - t2;
      raw.push(h1 * x1 + h2 * tx1 + h3 * x2 + h4 * tx2, h1 * y1 + h2 * ty1 + h3 * y2 + h4 * ty2);
    }
  }
  const out = [raw[0], raw[1]];
  let left = STEP;
  for (let i = 2; i < raw.length; i += 2) {
    let ax = raw[i - 2], ay = raw[i - 1];
    const bx = raw[i], by = raw[i + 1];
    let d = Math.hypot(bx - ax, by - ay);
    while (d >= left) {
      const f = left / d;
      ax += (bx - ax) * f; ay += (by - ay) * f;
      out.push(ax, ay);
      d -= left; left = STEP;
    }
    left -= d;
  }
  out.push(raw[raw.length - 2], raw[raw.length - 1]);
  return out;
}

function glyph(ch) {
  let g = cache.get(ch);
  if (g) return g;
  const src = SRC[ch];
  if (!src) return null;
  const parts = src.split('|');
  g = { adv: +parts[0], strokes: parts.slice(1).map((s) => curve(s.split(/[ ,]/).map(Number))) };
  cache.set(ch, g);
  return g;
}

function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
function normal(text) {
  return String(text).replace(/[\u2018\u2019\u201c\u201d\u2013\u2026]/g, (c) => ALIAS[c]);
}

// width in px of a line at a capital height of `size` px
export function measure(text, size = 34, tracking = 0) {
  let x = 0, prev = '';
  for (const ch of normal(text)) {
    if (ch === ' ') x += 6.2;
    else {
      const g = glyph(ch);
      if (g) x += g.adv + (KERN[prev]?.[ch] || 0) + tracking;
    }
    prev = ch;
  }
  return (x * size) / CAP;
}

// split a text into lines no wider than maxWidth px
export function wrap(text, size, maxWidth) {
  const out = [];
  let line = '';
  for (const word of normal(text).split(/\s+/)) {
    const next = line ? line + ' ' + word : word;
    if (line && measure(next, size) > maxWidth) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  return out;
}

// text -> strokes in px, with the small unevenness of a hand
function shape(text, x, y, size, tracking, wobble, tremor = 0) {
  const k = size / CAP, strokes = [], r = rng(hash(text) ^ Math.round(y * 7 + x));
  let pen = 0, prev = '';
  for (const ch of normal(text)) {
    if (ch === ' ') { pen += 6.2; prev = ch; continue; }
    const g = glyph(ch);
    if (!g) { prev = ch; continue; }
    pen += KERN[prev]?.[ch] || 0;
    const dy = (r() - 0.5) * 0.7 * wobble, sc = 1 + (r() - 0.5) * 0.07 * wobble, ro = (r() - 0.5) * 0.05 * wobble, co = Math.cos(ro), si = Math.sin(ro);
    for (const st of g.strokes) {
      const out = new Float32Array(st.length), sh = tremor * 0.34, ph = tremor ? r() * 6.28 : 0;      // tremor 0..1: an old, cold hand
      for (let i = 0; i < st.length; i += 2) {
        const gx = st[i] * sc + (sh && sh * Math.sin(i * 0.56 + ph)), gy = st[i + 1] * sc + dy + (sh && sh * (Math.sin(i * 0.71 + ph * 2) + 0.6 * Math.sin(i * 0.29 + ph))), xx = gx * co - gy * si, yy = gx * si + gy * co;
        out[i] = x + (pen + xx + yy * SLANT) * k;
        out[i + 1] = y - yy * k;
      }
      strokes.push(out);
    }
    pen += g.adv + tracking;
    prev = ch;
  }
  return { strokes, width: pen * k, k };
}

function toRgb(c) {
  if (Array.isArray(c)) return c;
  const h = c.replace('#', ''), f = h.length === 3 ? [...h].map((v) => v + v).join('') : h;
  return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16));
}

// ---------------------------------------------------------------------------------------------- the quill itself
const feathers = new Map();
export function paintFeather(length = 260, tint = [246, 240, 228]) {
  const key = length + ':' + tint;
  if (feathers.has(key)) return feathers.get(key);
  const pad = 18, W = Math.ceil(length * 0.78 + pad * 2), H = Math.ceil(length + pad * 2), c = document.createElement('canvas');
  c.width = W * 2; c.height = H * 2;
  const g = c.getContext('2d');
  g.scale(2, 2);
  const r = rng(77);
  // the shaft: from the nib (bottom left) up and over to the right
  const P = [[pad, H - pad], [pad + length * 0.16, H - pad - length * 0.42], [pad + length * 0.34, H - pad - length * 0.78], [pad + length * 0.66, pad + length * 0.03]];
  const at = (t) => {
    const u = 1 - t, a = u * u * u, b = 3 * u * u * t, d = 3 * u * t * t, e = t * t * t;
    return [a * P[0][0] + b * P[1][0] + d * P[2][0] + e * P[3][0], a * P[0][1] + b * P[1][1] + d * P[2][1] + e * P[3][1]];
  };
  const dir = (t) => { const [x0, y0] = at(Math.max(0, t - 0.01)), [x1, y1] = at(Math.min(1, t + 0.01)), l = Math.hypot(x1 - x0, y1 - y0); return [(x1 - x0) / l, (y1 - y0) / l]; };
  g.lineCap = 'round';
  const split = [0.44, 0.63, 0.81];
  for (let side = -1; side <= 1; side += 2) {
    const wide = side < 0 ? 0.125 : 0.2;
    for (let i = 0; i < 620; i++) {
      const t = 0.27 + 0.73 * (i / 620), [x, y] = at(t), [dx, dy] = dir(t), u = (t - 0.27) / 0.73;
      let len = length * wide * Math.pow(Math.sin(Math.PI * Math.min(1, 0.09 + u * 0.93)), 0.62) * (0.93 + r() * 0.1);
      let open = 0.62 + (1 - u) * 0.3;
      for (const s of split) { const d = t - s; if (d > 0 && d < 0.022) { len *= 0.55 + d * 18; open -= 0.12; } }
      const nx = -dy * side, ny = dx * side, bx = dx * (1 - open) + nx * open, by = dy * (1 - open) + ny * open;
      const shade = (side < 0 ? 0.98 : 0.82) - 0.22 * (1 - u) + (r() - 0.5) * 0.13;
      g.strokeStyle = `rgba(${tint.map((v, j) => Math.max(0, Math.min(255, v * shade + (j === 2 ? 12 * (1 - shade) * 4 : 0)))).map(Math.round)},${0.72 + r() * 0.2})`;
      g.lineWidth = 0.75;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + bx * len * 0.55, y + by * len * 0.55, x + bx * len + dx * len * 0.34, y + by * len + dy * len * 0.34);
      g.stroke();
    }
  }
  // down at the foot of the vane
  for (let i = 0; i < 60; i++) {
    const t = 0.24 + r() * 0.07, [x, y] = at(t), a = r() * Math.PI * 2, l = length * (0.02 + r() * 0.045);
    g.strokeStyle = `rgba(236,232,226,${0.18 + r() * 0.3})`; g.lineWidth = 0.6;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.6, y + Math.sin(a) * l * 0.6 - l * 0.2, x + Math.cos(a + 0.6) * l, y + Math.sin(a + 0.6) * l); g.stroke();
  }
  // the shaft over it, horn at the bottom and ivory at the top
  for (let i = 0; i < 90; i++) {
    const t0 = i / 90, t1 = (i + 1.2) / 90, [x0, y0] = at(t0), [x1, y1] = at(Math.min(1, t1)), w = Math.max(0.5, (1 - t0) * length * 0.021 * (t0 < 0.03 ? 0.35 + t0 * 21 : 1));
    const horn = Math.max(0, 1 - t0 / 0.34);
    g.strokeStyle = t0 < 0.045 ? '#1d0f0a' : `rgb(${Math.round(232 - 52 * horn)},${Math.round(222 - 74 * horn)},${Math.round(202 - 104 * horn)})`;
    g.lineWidth = w; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
    g.strokeStyle = `rgba(255,252,240,${0.5 - horn * 0.15})`; g.lineWidth = w * 0.28;
    g.beginPath(); g.moveTo(x0 - w * 0.2, y0 - w * 0.1); g.lineTo(x1 - w * 0.2, y1 - w * 0.1); g.stroke();
  }
  // the same shape in black, for the shadow it throws on the page
  const sh = document.createElement('canvas');
  sh.width = c.width / 2; sh.height = c.height / 2;
  const sg = sh.getContext('2d');
  sg.shadowColor = '#160804'; sg.shadowBlur = 6; sg.shadowOffsetX = 4000;     // the feather itself is drawn out of the picture
  sg.drawImage(c, -4000, 0, sh.width, sh.height);
  const f = { image: c, shadow: sh, w: W, h: H, ax: pad, ay: H - pad };
  feathers.set(key, f);
  return f;
}

// ---------------------------------------------------------------------------------------------- old vellum
// strip: only the left and right edge are torn (mirror it to make it endless). ember: just the glowing rim of a burning page.
export function paintParchment(w, h, { seed = 5, edge = 10, burn = 0.55, warm = 1, strip = false, ember = false } = {}) {
  const c = document.createElement('canvas');
  c.width = Math.ceil(w); c.height = Math.ceil(h);
  const g = c.getContext('2d'), img = g.createImageData(c.width, c.height), d = img.data, W = c.width, H = c.height;
  const r = rng(seed * 9176 + 11), lat = new Float32Array(4096);
  for (let i = 0; i < lat.length; i++) lat[i] = r();
  const stains = Array.from({ length: 5 }, () => [r() * W, r() * H, 18 + r() * 60, 0.25 + r() * 0.5]);
  // soft noise, one row of pixels at a time: what depends on the column alone is worked out once for the whole sheet
  const wave = (xs, ys) => {
    const s = { ys, x0: new Int32Array(W), x1: new Int32Array(W), u: new Float64Array(W), out: new Float64Array(W) };
    for (let x = 0; x < W; x++) { const p = xs(x), i = Math.floor(p), f = p - i; s.x0[x] = i & 63; s.x1[x] = (i + 1) & 63; s.u[x] = f * f * (3 - 2 * f); }
    return s;
  };
  const sweep = (s, y) => {
    const { x0, x1, u, out } = s, p = s.ys(y), j = Math.floor(p), k = p - j, v = k * k * (3 - 2 * k), r0 = (j & 63) * 64, r1 = ((j + 1) & 63) * 64;
    for (let x = 0; x < W; x++) {
      const l = x0[x], m = x1[x], t = u[x], a = lat[r0 + l], b = lat[r0 + m], e = lat[r1 + l], f = lat[r1 + m];
      out[x] = a + (b - a) * t + (e - a) * v + (a - b - e + f) * t * v;
    }
  };
  const rag = wave((x) => x / 19 + 40, (y) => y / 19), nick = wave((x) => x / 5, (y) => y / 5 + 60), waves = [rag, nick];
  const more = (a, b) => { const s = wave(a, b); waves.push(s); return s.out; };
  const ro = rag.out, no = nick.out, blank = ro;
  let c1 = blank, c2 = blank, c3 = blank, f1 = blank, f2 = blank, gr = blank, bl = blank, gl = blank;
  if (ember) gl = more((x) => x / 7 + 21, (y) => y / 7);
  else {
    c1 = more((x) => x / 97, (y) => y / 97); c2 = more((x) => x / 37 + 9, (y) => y / 37); c3 = more((x) => x / 13, (y) => y / 13 + 5);
    f1 = more((x) => x / 2.1, (y) => y / 23 + 31); f2 = more((x) => x / 31 + 3, (y) => y / 1.7); gr = more((x) => x * 1.7, (y) => y * 1.7); bl = more((x) => x / 11, (y) => y / 11 + 17);
  }
  const kg = 1 - 0.02 * warm, kb = 1 - 0.06 * warm;
  for (let y = 0; y < H; y++) {
    for (let n = 0; n < waves.length; n++) sweep(waves[n], y);
    for (let x = 0; x < W; x++) {
      const wob = (ro[x] - 0.5) * edge * 1.5 + (no[x] - 0.5) * edge * 0.6, side = x < W - 1 - x ? x : W - 1 - x, lid = y < H - 1 - y ? y : H - 1 - y;
      const e = (strip || side < lid ? side : lid) + wob - edge * 0.62;
      if (e <= 0) continue;
      const i = (y * W + x) * 4;
      if (ember) {
        if (e > edge * 1.3) continue;                                  // too far in to glow
        const q = Math.exp(-e / (edge * 0.32)) * (0.35 + 0.9 * gl[x]);
        if (q < 0.03) continue;
        d[i] = 255; d[i + 1] = Math.min(255, 60 + 170 * q); d[i + 2] = 90 * q * q; d[i + 3] = Math.min(255, 330 * q);
        continue;
      }
      const cloud = c1[x] * 0.55 + c2[x] * 0.3 + c3[x] * 0.15, fibre = f1[x] * 0.5 + f2[x] * 0.5;
      const rim = Math.exp(-e / (edge * 1.5)), far = Math.exp(-e / (edge * 6));
      let v = 0.8 + cloud * 0.26 + (fibre - 0.5) * 0.07 + (gr[x] - 0.5) * 0.05 - far * 0.26 * burn - rim * 0.62 * burn;
      for (let n = 0; n < 5; n++) {
        const s = stains[n], sx = x - s[0], sy = y - s[1], reach = s[2] * 1.2;
        if (sx > reach || sx < -reach || sy > reach || sy < -reach) continue;
        const q = Math.sqrt(sx * sx + sy * sy) / s[2] + (bl[x] - 0.5) * 0.22;
        if (q < 1) v -= 0.035 * s[3] + (q > 0.86 ? 0.07 * s[3] : 0);
      }
      const t = v < 0 ? 0 : v > 1.08 ? 1.08 : v;
      d[i] = 238 * Math.pow(t, 0.92);
      d[i + 1] = 214 * Math.pow(t, 1.12) * kg;
      d[i + 2] = 168 * t * Math.sqrt(t) * kb;
      d[i + 3] = e * 190;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

// ---------------------------------------------------------------------------------------------- the scribe
export function createScribe({ width = 900, height = 600, scale = Math.min(2, globalThis.devicePixelRatio || 1), quill = 230, wobble = 1, onScratch = null } = {}) {
  let layer = document.createElement('canvas'), ink = null, S = scale, W = width, H = height;
  function resize(w, h, s = S) {
    const old = layer, oldS = S;
    layer = document.createElement('canvas');
    W = w; H = h; S = s;
    layer.width = Math.ceil(w * s); layer.height = Math.ceil(h * s);
    ink = layer.getContext('2d');
    if (old.width && old.height && ink) ink.drawImage(old, 0, 0, (old.width / oldS) * s, (old.height / oldS) * s);
    ink.setTransform(s, 0, 0, s, 0, 0);
  }
  layer.width = 0;
  resize(width, height, scale);

  const lines = new Map(), queue = [], wet = [];
  let nextId = 1, job = null, clock = 0, load = 1, rest = 0, seen = 0;
  const shine = { rgb: [255, 236, 206], life: 1.1, k: 0.62, wide: 0.42, add: false, hot: false };      // hot: letters burnt into the page
  const pen = { x: width * 0.8, y: -40, tx: 0, ty: 0, lift: 1, show: 0, lean: 0, vx: 0, vy: 0, bob: 0 };

  // one bit of the nib's sweep
  function mark(ax, ay, bx, by, nib, rgb, hair) {
    const nx = NX * nib, ny = -NY * nib, fade = (1 - load) * 0.42;
    if (shine.hot) { ink.strokeStyle = 'rgba(46,16,5,.016)'; ink.lineCap = 'round'; ink.lineWidth = nib * 6; ink.beginPath(); ink.moveTo(ax, ay); ink.lineTo(bx, by + 0.01); ink.stroke(); }
    ink.fillStyle = ink.strokeStyle = `rgb(${Math.round(rgb[0] + (150 - rgb[0]) * fade)},${Math.round(rgb[1] + (104 - rgb[1]) * fade)},${Math.round(rgb[2] + (62 - rgb[2]) * fade)})`;
    ink.lineWidth = hair; ink.lineJoin = 'round';
    ink.beginPath();
    ink.moveTo(ax - nx, ay - ny); ink.lineTo(ax + nx, ay + ny); ink.lineTo(bx + nx, by + ny); ink.lineTo(bx - nx, by - ny);
    ink.closePath(); ink.fill(); ink.stroke();
  }

  function push(strokes, o) {
    // how long the pen takes: slower round the bends, quick in the air
    let len = 0;
    for (const s of strokes) for (let i = 2; i < s.length; i += 2) len += Math.hypot(s[i] - s[i - 2], s[i + 1] - s[i - 1]);
    const j = { strokes, si: 0, pi: 0, len, color: toRgb(o.color || '#2a0d08'), nib: o.nib, hair: o.hair, pace: 0, delay: o.delay || 0, onDone: o.onDone, onStart: o.onStart, dip: o.dip !== false, glow: o.glow || 0 };
    j.pace = o.duration ? len / o.duration : (o.speed || 1) * 21 * (o.size || 34);
    queue.push(j);
    return j;
  }

  function write(text, o = {}) {
    const size = o.size || 34, w = measure(text, size, o.tracking || 0);
    let x = o.x || 0;
    if (o.align === 'center') x -= w / 2; else if (o.align === 'right') x -= w;
    const y = o.y || 0, s = shape(text, x, y, size, o.tracking || 0, o.wobble ?? wobble, o.tremor || 0), id = nextId++;
    lines.set(id, { text, x, y, size, width: s.width, color: o.color || '#2a0d08', tallies: 0, tx: x + s.width + size * 0.62 });
    const nib = size * 0.058 * (o.weight || 1);
    push(s.strokes, { ...o, size, nib, hair: size * 0.03 * (o.weight || 1) });
    return id;
  }

  function sweep(pts, line, o, nibK = 0.055) {
    push(pts.map((p) => Float32Array.from(curve(p.map((v) => v / line.size * 12)).map((v) => (v * line.size) / 12))), { size: line.size, nib: line.size * nibK, hair: line.size * 0.035, speed: 1.7, color: line.color, ...o });
  }
  function strike(id, o = {}) {
    const l = lines.get(id);
    if (!l) return;
    const y = l.y - l.size * 0.3, r = rng(id * 31), q = () => (r() - 0.5) * l.size * 0.2;
    sweep([[l.x - l.size * 0.3, y + q(), l.x + l.width * 0.35, y + q(), l.x + l.width * 0.7, y + q(), l.x + l.width + l.size * 0.35, y - l.size * 0.12]], l, o);
    if (o.twice) sweep([[l.x + l.width + l.size * 0.2, y + l.size * 0.16, l.x + l.width * 0.5, y + l.size * 0.1 + q(), l.x - l.size * 0.1, y + l.size * 0.22]], l, o);
  }
  function underline(id, o = {}) {
    const l = lines.get(id);
    if (!l) return;
    const y = l.y + l.size * 0.36;
    sweep([[l.x - l.size * 0.2, y, l.x + l.width * 0.5, y + l.size * 0.07, l.x + l.width + l.size * 0.3, y - l.size * 0.08], ...(o.twice ? [[l.x + l.width, y + l.size * 0.17, l.x + l.width * 0.45, y + l.size * 0.22, l.x + l.size * 0.2, y + l.size * 0.17]] : [])], l, o);
  }
  // tally marks after the line: four strokes, then one across
  function tally(id, n = 1, o = {}) {
    const l = lines.get(id);
    if (!l) return;
    for (let i = 0; i < n; i++) {
      const s = l.size, k = l.tallies % 5, r = rng(id * 97 + l.tallies), q = () => (r() - 0.5) * s * 0.09;
      if (k < 4) {
        const x = l.tx + k * s * 0.25;
        sweep([[x + s * 0.1 + q(), l.y - s * 0.86 + q(), x + s * 0.04 + q(), l.y - s * 0.4, x + q(), l.y + s * 0.04 + q()]], l, { speed: 1.4, ...o }, 0.066);
      } else {
        sweep([[l.tx - s * 0.2, l.y - s * 0.12 + q(), l.tx + s * 0.4, l.y - s * 0.44, l.tx + s * 1.02, l.y - s * 0.76 + q()]], l, { speed: 1.4, ...o }, 0.066);
        l.tx += s * 1.42;
      }
      l.tallies++;
    }
  }
  function tick(id, o = {}) {
    const l = lines.get(id);
    if (!l) return;
    const s = l.size, x = l.x - s * 0.95, y = l.y;
    sweep([[x, y - s * 0.36, x + s * 0.12, y - s * 0.2, x + s * 0.22, y - s * 0.02], [x + s * 0.22, y - s * 0.02, x + s * 0.45, y - s * 0.6, x + s * 0.86, y - s * 1.02]], l, o, 0.075);
  }
  // any strokes of your own: arrays of [x,y,x,y,...] in px, smooth through the points
  function draw(strokes, o = {}) { sweep(strokes, { size: o.size || 34, color: o.color || '#2a0d08' }, o, o.nibK || 0.055); }

  function run(j, dist) {
    // lay down `dist` px of the job; false when it's finished
    while (dist > 0) {
      const s = j.strokes[j.si];
      if (!s) return false;
      if (j.pi === 0) {
        // in the air to the start of this stroke
        const dx = s[0] - pen.x, dy = s[1] - pen.y, d = Math.hypot(dx, dy), can = dist * 2.6;
        if (d > can && d > 1.2) { pen.x += (dx / d) * can; pen.y += (dy / d) * can; pen.lift = Math.min(1, pen.lift + 0.2); return true; }
        dist -= d / 2.6; pen.x = s[0]; pen.y = s[1]; j.pi = 2;
        mark(s[0], s[1], s[0] + 0.01, s[1], j.nib, j.color, j.hair);
      }
      const ax = s[j.pi - 2], ay = s[j.pi - 1], bx = s[j.pi], by = s[j.pi + 1], d = Math.hypot(bx - ax, by - ay) || 0.001;
      const press = 0.92 + 0.12 * Math.sin((j.pi + j.si * 7) * 0.37);
      mark(ax, ay, bx, by, j.nib * press, j.color, j.hair);
      wet.push(ax, ay, bx, by, clock, j.nib);
      load = Math.max(0, load - (d / j.nib) * 0.0007);
      pen.x = bx; pen.y = by; pen.lift = 0; dist -= d; j.pi += 2;
      if (j.pi >= s.length) { j.si++; j.pi = 0; }
    }
    return !!j.strokes[j.si];
  }

  const api = {
    write, strike, underline, tally, tick, draw: null, stroke: draw, measure, resize,
    line: (id) => lines.get(id),
    shine,
    // makes room on the page: everything written below y moves down by dy
    shift(y, dy) {
      const c = document.createElement('canvas'), top = Math.round(y * S), h = layer.height - top;
      if (h <= 0) return;
      c.width = layer.width; c.height = h;
      c.getContext('2d').drawImage(layer, 0, -top);
      ink.save(); ink.setTransform(1, 0, 0, 1, 0, 0);
      ink.clearRect(0, top, layer.width, h); ink.drawImage(c, 0, top + Math.round(dy * S));
      ink.restore();
      for (const l of lines.values()) if (l.y > y) l.y += dy;
      for (let i = 0; i < wet.length; i += 6) if (wet[i + 1] > y) { wet[i + 1] += dy; wet[i + 3] += dy; }
    },
    get busy() { return !!job || queue.length > 0; },
    get still() { return !job && !queue.length && !wet.length && pen.show <= 0; },
    get pen() { return pen; },
    get canvas() { return layer; },
    clear() { ink.clearRect(0, 0, W, H); lines.clear(); queue.length = 0; wet.length = 0; job = null; },
    finish() {
      for (;;) {
        if (!job) { job = queue.shift(); if (!job) break; job.onStart?.(); }
        run(job, 1e9);
        const d = job; job = null; d.onDone?.();
      }
      wet.length = 0; pen.show = 0;
    },
    update(dt) {
      clock += dt;
      const px = pen.x, py = pen.y;
      if (!job && queue.length) { job = queue.shift(); if (job.dip) load = 1; job.onStart?.(); }
      if (job) {
        rest = 0;
        pen.show = Math.min(1, pen.show + dt * 7);
        if (job.delay > 0) job.delay -= dt;
        else {
          const more = run(job, job.pace * dt);
          if ((seen += dt) > 0.07) { seen = 0; onScratch?.(1 - pen.lift, pen); }
          if (!more) { const d = job; job = null; d.onDone?.(); }
        }
      } else {
        rest += dt;
        pen.lift = Math.min(1, pen.lift + dt * 5);
        if (rest > 0.45) pen.show = Math.max(0, pen.show - dt * 3.2);
      }
      const k = Math.min(1, dt * 14);
      pen.vx += ((pen.x - px) / Math.max(dt, 1e-3) - pen.vx) * k; pen.vy += ((pen.y - py) / Math.max(dt, 1e-3) - pen.vy) * k;
      pen.lean += (Math.max(-0.34, Math.min(0.34, pen.vx * 0.00038 - pen.vy * 0.00022)) - pen.lean) * k;
      pen.bob += dt * (job ? 17 : 3);
      let old = 0;
      while (old < wet.length && clock - wet[old + 4] > shine.life) old += 6;
      if (old) wet.splice(0, old);
    },
  };
  // ink, the shine on what is still wet, then the quill
  api.draw = (g, { quill: showQuill = true, alpha = 1 } = {}) => {
    g.save();
    g.globalAlpha = alpha;
    g.drawImage(layer, 0, 0, W, H);
    g.lineCap = 'round';
    if (shine.hot && wet.length) {
      // the paper around the newest strokes smoulders, then the strokes: white hot, orange, a dull red, out
      for (let i = 0; i < wet.length; i += 6) {
        const age = (clock - wet[i + 4]) / shine.life;
        if (age > 0.6 || i % 18) continue;
        g.strokeStyle = `rgba(150,36,4,${(0.085 * (1 - age / 0.6) * alpha).toFixed(3)})`; g.lineWidth = wet[i + 5] * 9;
        g.beginPath(); g.moveTo(wet[i], wet[i + 1]); g.lineTo(wet[i + 2], wet[i + 3] + 0.01); g.stroke();
      }
    }
    if (shine.add && !shine.hot) g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < wet.length; i += 6) {
      const age = Math.min(1, (clock - wet[i + 4]) / shine.life);
      let o = 0;
      if (shine.hot) {
        const a = Math.min(1, age * 2.6), b = Math.max(0, age * 1.6 - 0.6);
        g.strokeStyle = `rgba(${Math.round(255 - 130 * b)},${Math.round(232 - 122 * a - 90 * b)},${Math.round(150 - 128 * a - 16 * b)},${(Math.min(1, (1 - age) * 2.2) * alpha).toFixed(3)})`;
      } else {
        g.strokeStyle = `rgba(${shine.rgb},${(shine.k * (1 - age) * (1 - age) * alpha).toFixed(3)})`;
        o = wet[i + 5] * 0.3;
      }
      g.lineWidth = Math.max(0.6, wet[i + 5] * shine.wide);
      g.beginPath(); g.moveTo(wet[i] - o, wet[i + 1] - o); g.lineTo(wet[i + 2] - o, wet[i + 3] - o); g.stroke();
    }
    g.globalCompositeOperation = 'source-over';
    if (showQuill && pen.show > 0.01) api.drawQuill(g, alpha);
    g.restore();
  };
  api.drawQuill = (g, alpha = 1) => {
    if (pen.show <= 0.01) return;
    const f = paintFeather(quill), up = pen.lift * quill * 0.05 + (1 - pen.show) * quill * 0.35, a = pen.lean + Math.sin(pen.bob) * 0.022;
    g.save();
    g.globalAlpha = alpha * pen.show * 0.34;
    g.translate(pen.x + 4 + up * 0.7, pen.y + 3 + up * 0.25); g.rotate(a + 0.34); g.scale(1, 0.86);
    g.drawImage(f.shadow, -f.ax, -f.ay, f.w, f.h);
    g.restore();
    g.save();
    g.globalAlpha = alpha * pen.show;
    g.translate(pen.x + (1 - pen.show) * quill * 0.2, pen.y - up); g.rotate(a);
    g.drawImage(f.image, -f.ax, -f.ay, f.w, f.h);
    g.restore();
  };
  return api;
}
