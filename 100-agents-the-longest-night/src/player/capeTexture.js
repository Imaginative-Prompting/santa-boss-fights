// Fabric for the knight's cape: heavy ink-blue wool, tarnished gold thread (a candle inside a wreath of thorns),
// sewn gores, two honest patches, a hem that has been dragged through forty nights of snow.
// owner: cape. Plain library file, used by cape.js only.
import * as THREE from 'three';

/** The flat pattern the cape is cut from (metres). u: 0 = wearer's left edge, 1 = right edge. v: 0 = shoulders, 1 = hem. */
export const PATTERN = {
  top: 0.60, hem: 1.42, len: 1.24, panels: 4,
  slit: [0.70, 0.84, 0.56],           // where each seam has come open, as v
};
export const widthAt = (v) => PATTERN.top + (PATTERN.hem - PATTERN.top) * v;

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

/* ---------- small periodic value noise ---------- */
const LAT = new Float32Array(4096);
{ let s = 90125; for (let i = 0; i < 4096; i++) { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; LAT[i] = s / 4294967296; } }
function noise(x, y, px, py) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const x0 = ((xi % px) + px) % px, y0 = ((yi % py) + py) % py, x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = LAT[(y0 * 61 + x0 * 7) & 4095], b = LAT[(y0 * 61 + x1 * 7) & 4095], c = LAT[(y1 * 61 + x0 * 7) & 4095], d = LAT[(y1 * 61 + x1 * 7) & 4095];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (u, v, p, q) => noise(u * p, v * q, p, q) * 0.52 + noise(u * p * 2, v * q * 2, p * 2, q * 2) * 0.28 + noise(u * p * 4, v * q * 4, p * 4, q * 4) * 0.2;

/* ---------- where the cloth ends ---------- */
// Long on the left, ripped away on the right (the sword side), every gore torn at its own height.
const GORE_END = [0.985, 0.93, 0.86, 0.70];
export function hemAt(u) {
  const p = Math.min(PATTERN.panels - 1, Math.floor(u * PATTERN.panels)), f = u * PATTERN.panels - p;
  const slope = [0.03, -0.05, 0.07, -0.10][p];
  const rag = (noise(u * 23, 3.3, 64, 64) - 0.5) * 0.075 + (noise(u * 61, 9.1, 64, 64) - 0.5) * 0.045;
  const tip = -0.05 * Math.pow(Math.abs(f - 0.5) * 2, 3);         // corners of a strip wear off first
  return GORE_END[p] + slope * (f - 0.5) + rag + tip;
}
// Half width (m) of the gap that has frayed open along seam k (1..3) at height v.
function gapAt(k, v) {
  const s = PATTERN.slit[k - 1]; if (v < s) return 0;
  return smooth(s, s + 0.22, v) * 0.012 + (v - s) * 0.045 + (noise(v * 40, k * 5.7, 64, 64) - 0.35) * 0.02 * smooth(s, s + 0.06, v);
}

/* ---------- embroidery, drawn with a canvas ---------- */
function drawGold(S) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.scale(S / 1024, S / 1024);
  g.strokeStyle = g.fillStyle = '#fff'; g.lineCap = g.lineJoin = 'round';
  const lozenge = (x, y, a, b) => { g.beginPath(); g.moveTo(x, y - b); g.lineTo(x + a, y); g.lineTo(x, y + b); g.lineTo(x - a, y); g.closePath(); g.stroke(); };
  // bands down both edges and along the hem
  for (const x of [38, 986]) {
    g.lineWidth = 6; for (const o of [-26, 26]) { g.beginPath(); g.moveTo(x + o, 0); g.lineTo(x + o, 1024); g.stroke(); }
    for (let y = 18; y < 1024; y += 50) { g.lineWidth = 5; lozenge(x, y, 15, 20); g.beginPath(); g.arc(x, y, 4.5, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - 9, y + 25); g.lineTo(x + 9, y + 25); g.stroke(); }
  }
  g.lineWidth = 6; for (const y of [868, 928]) { g.beginPath(); g.moveTo(64, y); g.lineTo(960, y); g.stroke(); }
  for (let x = 92; x < 950; x += 46) { g.lineWidth = 5; lozenge(x, 898, 17, 19); g.beginPath(); g.arc(x, 898, 4.5, 0, 7); g.fill(); }
  // the emblem: a candle in a wreath of thorns. Wider than tall here, because the pattern is narrow up there.
  g.save(); g.translate(512, 372); g.scale(PATTERN.len / widthAt(0.36), 1);
  const R = 158;
  g.lineWidth = 11; g.beginPath(); g.arc(0, 0, R, 0, 7); g.stroke();
  g.lineWidth = 6; g.beginPath(); g.arc(0, 0, R - 17, 0, 7); g.stroke();
  for (let i = 0; i < 22; i++) { // thorns and holly leaves, alternating
    const a = i / 22 * Math.PI * 2, s = i % 2 ? 1 : -1;
    g.save(); g.rotate(a); g.translate(R, 0);
    if (i % 2) { g.beginPath(); g.moveTo(0, -9); g.quadraticCurveTo(12, -4, 27, 14 * s); g.quadraticCurveTo(8, 6, 0, 10); g.fill(); }
    else { g.lineWidth = 6; g.beginPath(); g.moveTo(3, 0); g.quadraticCurveTo(14, -20, 32, -8); g.quadraticCurveTo(24, 2, 33, 13); g.quadraticCurveTo(14, 18, 3, 0); g.stroke(); }
    g.restore();
  }
  g.lineWidth = 9; // candle
  g.beginPath(); g.moveTo(-25, 98); g.lineTo(-25, 0); g.quadraticCurveTo(-25, -12, -10, -8); g.quadraticCurveTo(2, -3, 10, -9); g.quadraticCurveTo(26, -14, 25, 6); g.lineTo(25, 98); g.stroke();
  g.lineWidth = 7; g.beginPath(); g.moveTo(-8, 12); g.lineTo(-8, 46); g.moveTo(9, 10); g.lineTo(9, 30); g.stroke();
  g.lineWidth = 10; g.beginPath(); g.moveTo(-62, 92); g.quadraticCurveTo(0, 128, 62, 92); g.stroke();
  g.beginPath(); g.moveTo(0, -18); g.bezierCurveTo(-34, -34, -20, -66, 0, -104); g.bezierCurveTo(22, -68, 34, -36, 0, -18); g.fill(); // flame
  g.fillStyle = '#000'; g.beginPath(); g.moveTo(1, -27); g.bezierCurveTo(-13, -36, -8, -52, 1, -68); g.bezierCurveTo(12, -52, 14, -36, 1, -27); g.fill();
  g.lineWidth = 7; g.strokeStyle = '#fff';
  for (let i = 0; i < 13; i++) { const a = -Math.PI * (0.5 + (i - 6) * 0.118), r0 = 66 + (i % 2) * 12, r1 = 96 + (i % 2 ? 0 : 22); if (i === 6) continue; g.beginPath(); g.moveTo(Math.cos(a) * r0, -52 + Math.sin(a) * r0 * 0.78); g.lineTo(Math.cos(a) * r1, -52 + Math.sin(a) * r1 * 0.72); g.stroke(); }
  g.restore();
  const d = g.getImageData(0, 0, S, S).data, out = new Float32Array(S * S);
  for (let i = 0; i < out.length; i++) out[i] = d[i * 4] / 255;
  return out;
}

/* ---------- patches: he had the elves mend your cape too. One for every death ---------- */
// u, v (centre), radius that contains it (m), half width, half height (m), turn, cloth
export const PATCHES = [
  [.300, .610, .135, .066, .058, .22, '#5b2a28'], [.705, .560, .130, .054, .066, -.30, '#5e4c36'], [.430, .775, .125, .062, .050, -.12, '#22382f'], [.165, .440, .110, .048, .054, .35, '#4b5060'],
  [.600, .735, .120, .050, .056, .15, '#4a1c1e'], [.840, .400, .105, .046, .050, -.20, '#6a5a44'], [.150, .740, .130, .064, .054, -.28, '#3d3f4e'], [.500, .600, .105, .046, .046, .78, '#5b2a28'],
];
export function capePatches(S = 1024) {
  const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d', { willReadFrequently: true });
  let sd = 7; const rnd = () => ((sd = (Math.imul(sd, 1664525) + 1013904223) >>> 0) / 4294967296);
  PATCHES.forEach(([u, v, , hw, hh, turn, col], n) => {
    g.save(); g.translate(u * S, v * S); g.scale(S / widthAt(v), S / PATTERN.len); g.rotate(turn);           // from here on: metres
    const P = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => [x * (.86 + rnd() * .26), y * (.86 + rnd() * .26)]);
    const path = () => { g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };
    g.fillStyle = col; path(); g.fill(); g.save(); g.clip();
    for (let i = 0; i < 420; i++) { g.fillStyle = rnd() < .5 ? 'rgba(0,0,0,.16)' : 'rgba(255,240,215,.07)'; g.fillRect((rnd() * 2 - 1) * hw, (rnd() * 2 - 1) * hh, .004 + rnd() * .02, .0016); }
    if (n % 3 === 1) { g.strokeStyle = 'rgba(20,14,10,.55)'; g.lineWidth = .004; for (let x = -hw; x < hw; x += .017) { g.beginPath(); g.moveTo(x, -hh); g.lineTo(x, hh); g.stroke(); } for (let y = -hh; y < hh; y += .017) { g.beginPath(); g.moveTo(-hw, y); g.lineTo(hw, y); g.stroke(); } }
    if (n % 4 === 2) { g.fillStyle = 'rgba(216,199,160,.5)'; for (let i = 0; i < 9; i++) { g.beginPath(); g.arc((rnd() * 2 - 1) * hw * .8, (rnd() * 2 - 1) * hh * .8, .0055, 0, 7); g.fill(); } }
    g.restore(); g.strokeStyle = 'rgba(8,6,6,.8)'; g.lineWidth = .004; path(); g.stroke();
    for (let e = 0; e < 4; e++) { // overcast stitches, candy striped, sewn by someone very small and very tired
      const a = P[e], b = P[(e + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / l, ty = (b[1] - a[1]) / l, k = Math.max(3, Math.round(l / .021));
      for (let i = 0; i < k; i++) {
        const t = (i + .5 + (rnd() - .5) * .4) / k * l, x = a[0] + tx * t, y = a[1] + ty * t, L = .0135 + rnd() * .006, q = (rnd() - .5) * .5 + .35, dx = -ty + tx * q, dy = tx + ty * q;
        g.lineCap = 'round'; g.strokeStyle = '#0b0a0c'; g.lineWidth = .0085; g.beginPath(); g.moveTo(x - dx * L, y - dy * L); g.lineTo(x + dx * L, y + dy * L); g.stroke();
        g.strokeStyle = '#d6cfc0'; g.lineWidth = .0062; g.beginPath(); g.moveTo(x - dx * L, y - dy * L); g.lineTo(x + dx * L, y + dy * L); g.stroke();
        g.strokeStyle = '#94161c'; g.lineCap = 'butt'; for (let w = -.7; w < .8; w += .5) { g.beginPath(); g.moveTo(x + dx * L * w, y + dy * L * w); g.lineTo(x + dx * L * (w + .26), y + dy * L * (w + .26)); g.stroke(); }
      }
    }
    g.restore();
  });
  return c;
}

/* ---------- the maps ---------- */
export function capeMaps(S = 1024) {
  const gold = drawGold(S), L = 256, bil = (F, u, v) => {
    const x = Math.min(u * (L - 1), L - 1.001), y = Math.min(v * (L - 1), L - 1.001), xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi, i = yi * L + xi;
    return (F[i] * (1 - fx) + F[i + 1] * fx) * (1 - fy) + (F[i + L] * (1 - fx) + F[i + L + 1] * fx) * fy;
  };
  const field = (f) => { const F = new Float32Array(L * L); for (let y = 0, i = 0; y < L; y++) for (let x = 0; x < L; x++, i++) F[i] = f(x / (L - 1), y / (L - 1)); return F; };
  const big = field((u, v) => fbm(u, v, 4, 3)), mid = field((u, v) => fbm(u + 0.3, v, 9, 6)), hole = field((u, v) => fbm(u, v + 0.41, 12, 11));
  const crease = field((u, v) => { const n = fbm(u + 0.7, v, 11, 4), m = Math.abs(fbm(u, v, 7, 5) - 0.5) * 2; return n * 0.6 + smooth(0, 0.22, m) * 0.4; });
  const patches = [[0.34, 0.60, 0.060, 0.050, 0.2], [0.80, 0.33, 0.055, 0.042, -0.25]];

  const color = new Uint8ClampedArray(S * S * 4), orm = new Uint8Array(S * S * 4), nrm = new Uint8Array(S * S * 4), H = new Float32Array(S * S);
  const hem = new Float32Array(S); for (let x = 0; x < S; x++) hem[x] = hemAt((x + 0.5) / S);
  const K = PATTERN.panels, fibre = new Float32Array(S); for (let x = 0; x < S; x++) fibre[x] = LAT[(x * 13) & 4095];

  for (let y = 0, i = 0; y < S; y++) {
    const v = (y + 0.5) / S, W = widthAt(v), gaps = [0, gapAt(1, v), gapAt(2, v), gapAt(3, v), 0];
    const hemDirt = smooth(0.45, 1, v), sun = 1 - smooth(0, 0.42, v);
    for (let x = 0; x < S; x++, i++) {
      const u = (x + 0.5) / S, n0 = bil(big, u, v), n1 = bil(mid, u, v), cr = bil(crease, u, v), fb = fibre[(x + ((y >> 4) * 5)) & (S - 1)];
      // twill
      const tw = Math.sin((x + y) * 1.0472) * 0.5 + 0.5, th = Math.sin(y * 2.0944 + (x >> 1)) * 0.5 + 0.5, spec = LAT[(x * 131 + y * 977) & 4095];
      // distance (m) to the nearest edge of the cloth
      const pf = u * K, pk = Math.floor(pf), dl = (pf - pk) / K * W, dr = (pk + 1 - pf) / K * W;
      const dSeam = Math.min(dl, dr);
      let d = (hem[x] - v) * PATTERN.len * 0.9;
      d = Math.min(d, pk > 0 && v > PATTERN.slit[pk - 1] ? dl - gaps[pk] : 1, pk < K - 1 && v > PATTERN.slit[pk] ? dr - gaps[pk + 1] : 1);
      d = Math.min(d, u * W - 0.004 - n1 * 0.006 * hemDirt * 2, (1 - u) * W - 0.004 - n1 * 0.006 * hemDirt * 2);
      const frayed = d + (fb - 0.62) * 0.022 * smooth(0.05, 0, d) * smooth(0.2, 0.5, v);
      let a = clamp01(0.5 + frayed / 0.085);
      const holes = smooth(0.50, 0.74, bil(hole, u, v)) * smooth(0.22, 0.75, v);     // where it will tear next
      a = Math.min(a, 1 - holes * 0.52);
      const near = smooth(0.05, 0.0, d);                                            // worn band along every edge

      // cloth colour: ink blue, bleached on the shoulders, muddy and salt-stained below
      let r = 31, g = 35, b = 46;
      const k = 0.70 + n0 * 0.42 + n1 * 0.22 + tw * 0.10 + (spec - 0.5) * 0.10 + sun * 0.22 - near * 0.12;
      r *= k; g *= k; b *= k;
      const mud = hemDirt * smooth(0.30, 0.75, n1 * 0.6 + v * 0.5);
      r = mix(r, 33, mud * 0.7); g = mix(g, 30, mud * 0.7); b = mix(b, 31, mud * 0.7);
      const salt = smooth(0.03, 0.0, Math.abs(v - 0.80 - (n0 - 0.5) * 0.24)) * 0.35 * smooth(0.35, 0.65, n1);
      r = mix(r, 104, salt); g = mix(g, 112, salt); b = mix(b, 128, salt);
      let h = tw * 0.16 + th * 0.10 + spec * 0.10 + cr * 1.9, rough = 0.92, metal = 0;

      // seams with a running stitch
      const seam = smooth(0.006, 0.0, dSeam) * (pk > 0 || dl > dr ? 1 : 0) * (pk < K - 1 || dl < dr ? 1 : 0);
      if (seam > 0) { h -= seam * 0.8; r *= 1 - seam * 0.35; g *= 1 - seam * 0.35; b *= 1 - seam * 0.35; }
      if (dSeam > 0.0075 && dSeam < 0.0125 && (y % 18) < 10 && u > 0.05 && u < 0.95) { r = mix(r, 122, 0.6); g = mix(g, 112, 0.6); b = mix(b, 98, 0.6); h += 0.5; }
      // patches
      for (let q = 0; q < 2; q++) {
        const P = patches[q], cu = (u - P[0]) * W / 1.0, cv = (v - P[1]) * PATTERN.len, cs = Math.cos(P[4]), sn = Math.sin(P[4]);
        const px = Math.abs(cu * cs - cv * sn) - P[2], py = Math.abs(cu * sn + cv * cs) - P[3], e = Math.max(px, py) + (n1 - 0.5) * 0.006;
        if (e < 0) {
          const t = q ? [52, 44, 42] : [46, 54, 66], kk = 0.75 + tw * 0.2 + n1 * 0.4; r = t[0] * kk; g = t[1] * kk; b = t[2] * kk; h += 0.55 * smooth(0, -0.006, e);
          if (e > -0.012 && e < -0.006 && ((x + y) % 16) < 7) { r = 128; g = 118; b = 102; h += 0.5; }
        }
      }
      // gold thread: satin stitch, tarnished, worn through in places
      const gm = gold[i];
      if (gm > 0.02) {
        const satin = Math.sin((x - y) * 1.35) * 0.5 + 0.5, worn = smooth(0.30, 0.50, n1 * 0.55 + n0 * 0.35 + spec * 0.14 + 0.10 * (1 - hemDirt)), t = gm * (0.25 + 0.75 * worn);
        const lum = 0.55 + satin * 0.35 + n0 * 0.35 - mud * 0.35;
        r = mix(r, 190 * lum, t); g = mix(g, 142 * lum, t); b = mix(b, 68 * lum, t);
        h += gm * (0.7 + satin * 0.5); rough = mix(rough, 0.46 + (1 - satin) * 0.16 + mud * 0.2, t); metal = t * 0.82 * (1 - mud * 0.6);
      }
      const o = i * 4;
      color[o] = r; color[o + 1] = g; color[o + 2] = b; color[o + 3] = a * 255;
      orm[o] = clamp01(n1 * 0.65 + spec * 0.12 + n0 * 0.25) * 255; orm[o + 1] = clamp01(rough) * 255; orm[o + 2] = clamp01(metal) * 255; orm[o + 3] = 255;
      H[i] = h;
    }
  }
  for (let y = 0, i = 0; y < S; y++) for (let x = 0; x < S; x++, i++) {
    const l = H[x > 0 ? i - 1 : i], r = H[x < S - 1 ? i + 1 : i], t = H[y > 0 ? i - S : i], b = H[y < S - 1 ? i + S : i];
    const dx = (l - r) * 0.9, dy = (t - b) * 0.9, q = 1 / Math.sqrt(dx * dx + dy * dy + 1), o = i * 4;
    nrm[o] = 127.5 + dx * q * 127; nrm[o + 1] = 127.5 + dy * q * 127; nrm[o + 2] = 127.5 + q * 127; nrm[o + 3] = 255;
  }
  const tex = (data, srgb) => {
    const t = new THREE.DataTexture(data instanceof Uint8ClampedArray ? new Uint8Array(data.buffer) : data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
    return t;
  };
  return { map: tex(color, true), orm: tex(orm, false), normal: tex(nrm, false) };
}

/** The baked fabric (assets/cape_*.webp, made from capeMaps() above). Falls back to weaving it on the spot. */
export function capeTextures() {
  const mk = (srgb) => { const t = new THREE.Texture(); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.flipY = false; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
  const o = { map: mk(true), orm: mk(false), normal: mk(false), patch: mk(true), ready: null };
  const load = (t, name) => new Promise((ok, no) => { const i = new Image(); i.onload = () => { t.image = i; t.needsUpdate = true; ok(); }; i.onerror = () => no(new Error('cape: ' + name)); i.src = new URL('../../assets/' + name, import.meta.url).href; });
  o.ready = Promise.all([load(o.map, 'cape_color.webp'), load(o.orm, 'cape_orm.webp'), load(o.normal, 'cape_normal.webp'), load(o.patch, 'cape_patch.webp')]).catch((e) => {
    console.warn(e.message, '(weaving it now)'); const m = capeMaps(512);
    for (const k of ['map', 'orm', 'normal']) { o[k].image = m[k].image; o[k].isDataTexture = true; o[k].needsUpdate = true; }
    o.patch.image = capePatches(512); o.patch.needsUpdate = true;
  });
  return o;
}

/** One material for outside, lining, snow, soot, ember edges and rim light. Only uniforms ever change. */
export function capeMaterial(maps, knight = null) {      // knight: the armour's uniforms, so cloth and steel flash together
  const U = {
    uCpSnow: { value: 0 }, uCpWet: { value: 0 }, uCpBurn: { value: 0 }, uCpChar: { value: 0 }, uCpBlood: { value: 0 }, uCpTime: { value: 0 },
    uCpRim: { value: new THREE.Color(0xbfd2ff).multiplyScalar(0.22) }, uCpLining: { value: new THREE.Color(0x3a2f2a) },
    uCpFill: { value: .55 }, uCpLit: { value: 0 }, uCpFlash: knight?.uFlash || { value: 0 }, uCpFlashCol: knight?.uFlashColor || { value: new THREE.Color(1, 1, 1) }, uCpMended: { value: 0 }, uCpPatch: { value: maps.patch }, uCpAt: { value: PATCHES.map((p) => new THREE.Vector3(p[0], p[1], p[2])) },
  };
  const m = new THREE.MeshStandardMaterial({
    map: maps.map, normalMap: maps.normal, roughnessMap: maps.orm, metalnessMap: maps.orm, roughness: 1, metalness: 1,
    side: THREE.DoubleSide, alphaTest: 0.5,
  });
  m.normalScale.set(0.8, 0.8); m.name = 'knight cape'; m.envMapIntensity = 0.8;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uCpSnow, uCpWet, uCpBurn, uCpChar, uCpBlood, uCpTime; uniform float uCpFill, uCpLit, uCpFlash; uniform vec3 uCpFlashCol; uniform vec3 uCpRim, uCpLining; uniform int uCpMended; uniform sampler2D uCpPatch; uniform vec3 uCpAt[8];`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  float cpP = 0.0;
  if (uCpMended > 0) {
    vec4 cpT = texture2D(uCpPatch, vMapUv); vec2 cpM = vec2(mix(${PATTERN.top.toFixed(3)}, ${PATTERN.hem.toFixed(3)}, vMapUv.y), ${PATTERN.len.toFixed(3)});
    for (int i = 0; i < 8; i++) { if (i >= uCpMended) break; vec2 q = (vMapUv - uCpAt[i].xy) * cpM; if (dot(q, q) < uCpAt[i].z * uCpAt[i].z) cpP = step(0.5, cpT.a); }
    diffuseColor = mix(diffuseColor, vec4(cpT.rgb / max(cpT.a, 0.01), 1.0), cpP);          // a patch also closes the hole beneath it
  }`)
      // the woven border holds, however much he has taken: without it the lower left flap would hang in the air
      .replace('#include <alphatest_fragment>', `diffuseColor.a = min(1.0, diffuseColor.a + 0.34 * smoothstep(0.018, 0.032, vMapUv.x) * (1.0 - smoothstep(0.062, 0.080, vMapUv.x)) * smoothstep(0.50, 0.55, vMapUv.y) * (1.0 - smoothstep(0.68, 0.73, vMapUv.y)));
  float cpA = diffuseColor.a;
#include <alphatest_fragment>`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  vec3 cpO = texture2D(roughnessMap, vRoughnessMapUv).rgb;
  float cpV = vRoughnessMapUv.y, cpN = cpO.r; metalnessFactor *= 1.0 - cpP; roughnessFactor = mix(roughnessFactor, 0.94, cpP);
  vec3 cpW = inverseTransformDirection(normal, viewMatrix);
  if (!gl_FrontFacing) { diffuseColor.rgb = uCpLining * (0.55 + cpN * 0.7) * (1.0 - 0.45 * smoothstep(0.5, 1.0, cpV)) + diffuseColor.rgb * cpO.b * 0.18; metalnessFactor = 0.0; roughnessFactor = 0.96; }
  float cpEdge = 1.0 - smoothstep(alphaTest, alphaTest + 0.22, cpA);
  // blood soaks in from the torn places, dark, never bright
  float cpB = uCpBlood * smoothstep(0.62, 0.30, cpN) * (1.0 - metalnessFactor);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.040, 0.004, 0.005), cpB * 0.8); roughnessFactor = mix(roughnessFactor, 0.42, cpB * 0.7);
  diffuseColor.rgb *= 1.0 - 0.35 * uCpWet; roughnessFactor = mix(roughnessFactor, 0.55, uCpWet * 0.6);
  // charred, then glowing along the edge of the hole
  float cpC = uCpChar * smoothstep(0.25, 0.95, cpEdge + (cpN - 0.5) * 0.5 + smoothstep(0.55, 1.0, cpV) * 0.55);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.010, 0.009, 0.009), cpC * 0.92);
  float cpG = uCpBurn * smoothstep(0.35, 1.0, cpEdge) * (0.55 + 0.45 * sin(uCpTime * 9.0 + cpN * 40.0 + cpV * 25.0));
  totalEmissiveRadiance += vec3(1.0, 0.24, 0.035) * cpG * 5.0;
  // snow lies on what faces up and clings to the hem
  float cpS = uCpSnow * (0.40 + 0.75 * clamp(cpW.y, 0.0, 1.0) + 0.35 * smoothstep(0.55, 1.0, cpV) + 0.20 * cpEdge);
  cpS = smoothstep(0.52, 0.80, cpS + (cpN - 0.5) * 0.85) * (1.0 - cpG);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.40, 0.48, 0.62), cpS * 0.92); metalnessFactor *= 1.0 - cpS; roughnessFactor = mix(roughnessFactor, 0.88, cpS);
  // the embroidered candle: well played, it burns (every deflect, every perfect dodge); one hit puts it out
  float cpM = smoothstep(0.10, 0.55, cpO.b) * (1.0 - cpP) * (1.0 - cpC) * (1.0 - cpS) * (gl_FrontFacing ? 1.0 : 0.0);
  vec2 cpQ = (vRoughnessMapUv - vec2(0.5, 0.300)) / vec2(0.060, 0.062); float cpFl = exp(-dot(cpQ, cpQ)) * (gl_FrontFacing ? 1.0 : 0.0);
  float cpLk = uCpLit * (0.88 + 0.12 * sin(uCpTime * 11.0 + sin(uCpTime * 5.3) * 2.0));
  totalEmissiveRadiance += vec3(1.0, 0.50, 0.14) * cpLk * (cpM * (0.22 + 3.6 * cpFl) + cpFl * 0.10);
  // a little light from the camera's side, so the back of the knight is never a black hole
  float cpK = dot(normal, vec3(-0.40, 0.38, 0.835)) * 0.5 + 0.5;
  totalEmissiveRadiance += (diffuseColor.rgb * 0.5 + vec3(0.012, 0.015, 0.024) * (1.0 - cpC * 0.6)) * cpK * cpK * uCpFill;
  // wool catches the moon along its silhouette
  float cpF = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
  totalEmissiveRadiance += uCpRim * cpF * (0.45 + 0.55 * clamp(cpW.y + 0.6, 0.0, 1.0)) * (0.7 + 0.6 * cpN) * (1.0 - cpC);
  totalEmissiveRadiance += uCpFlashCol * uCpFlash * (0.012 + cpF * 0.5);
}`)
      // the lantern hangs a hand's breadth from the wool: keep its light a warm edge, never a white burn
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{
  float cpL = max(reflectedLight.directDiffuse.r, max(reflectedLight.directDiffuse.g, reflectedLight.directDiffuse.b));
  reflectedLight.directDiffuse /= 1.0 + cpL * cpL * 60.0 / (0.6 + cpL * 5.0);
  float cpH = max(reflectedLight.directSpecular.r, max(reflectedLight.directSpecular.g, reflectedLight.directSpecular.b));
  reflectedLight.directSpecular /= 1.0 + cpH * mix(9.0, 1.6, metalnessFactor);
}`);
  };
  m.customProgramCacheKey = () => 'knight-cape-7';
  return { material: m, uniforms: U };
}
