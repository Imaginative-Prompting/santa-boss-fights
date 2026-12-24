// S12: head, face and hat of Saint Nicholas, as signed distance fields.
// Space: HEAD-BONE LOCAL. Origin = head joint (skull base, between the ears), +Y up, +Z = where he looks, +X = HIS LEFT. Metres.
// Inside I think in human centimetres (a real head is 23 tall) and scale by S at the edges.
export const S = 0.029;                        // metres per 'human centimetre': chin..crown = 0.66 m
export const O = [0, 0.192, -0.015];           // where the ear line sits above the head joint
const { sqrt, abs, min, max, sin, cos, exp, floor } = Math;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v, sst = (a, b, v) => { v = clamp((v - a) / (b - a), 0, 1); return v * v * (3 - 2 * v); }, mix = (a, b, t) => a + (b - a) * t;
const len = (x, y, z) => sqrt(x * x + y * y + z * z);
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => { x -= cx; y -= cy; z -= cz; const k0 = len(x / rx, y / ry, z / rz), k1 = len(x / (rx * rx), y / (ry * ry), z / (rz * rz)); return k1 < 1e-6 ? -min(rx, ry, rz) : k0 * (k0 - 1) / k1; };
const cap = (x, y, z, ax, ay, az, bx, by, bz, r1, r2) => { const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az; const t = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz), 0, 1); return len(px - dx * t, py - dy * t, pz - dz * t) - (r1 + (r2 - r1) * t); };
const hash = (x, y, z) => { let h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
export const noise = (x, y, z) => { const ix = floor(x), iy = floor(y), iz = floor(z); let fx = x - ix, fy = y - iy, fz = z - iz; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz); const L = (a, b, t) => a + (b - a) * t; return L(L(L(hash(ix, iy, iz), hash(ix + 1, iy, iz), fx), L(hash(ix, iy + 1, iz), hash(ix + 1, iy + 1, iz), fx), fy), L(L(hash(ix, iy, iz + 1), hash(ix + 1, iy, iz + 1), fx), L(hash(ix, iy + 1, iz + 1), hash(ix + 1, iy + 1, iz + 1), fx), fy), fz) * 2 - 1; };
const gauss = (d, w) => exp(-d * d / (w * w));

// ---------------------------------------------------------------- face (cm)
export const MOUTH_Y = -5.55;                                       // where the lips part
const mouthLine = (ax) => MOUTH_Y - 0.055 * ax * ax * 0.55;          // corners pulled DOWN: a bitter mouth
function faceCm(x0, y, z) {
  // a life has bent this face: nose broken to his right, one brow lower
  const bend = 0.32 * gauss(y - 0.2, 2.4) * sst(9, 12, z); const x = x0 + bend; const ax = sqrt(x * x + 0.03); const sd = x > 0 ? 1 : -1;
  const by = y + (sd > 0 ? 0.26 : -0.10) * gauss(ax - 3.6, 3.2) * gauss(y - 3.6, 2.6);   // his left brow hangs lower
  // skull and the big masses of the face
  let d = ell(ax, y, z, 0, 5.4, -1.2, 7.3, 7.6, 9.2);
  d = smin(d, ell(ax, y, z, 0, 4.9, 4.4, 6.2, 4.8, 4.8), 2.2);
  d = smin(d, ell(ax, y, z, 0, -2.2, 3.4, 5.9, 7.8, 6.2), 2.6);
  d = smin(d, ell(ax, y, z, 0, -2.6, 7.0, 3.9, 4.7, 3.3), 2.4);                   // upper jaw
  d = smax(d, -ell(ax, y, z, 10.0, 3.9, 5.2, 2.9, 3.2, 3.4), 2.6);                // hollow temples
  // jaw + chin (heavy, square)
  d = smin(d, cap(ax, y, z, 5.2, -5.0, -0.2, 3.6, -8.6, 5.4, 1.7, 1.6), 2.4);
  d = smin(d, cap(ax, y, z, 3.6, -8.6, 5.4, 0.9, -9.6, 7.9, 1.6, 1.75), 2.0);
  d = smin(d, ell(ax, y, z, 0.95, -9.1, 8.3, 1.75, 1.6, 1.6), 1.3);
  d = smin(d, cap(ax, y, z, 0, -4, -2.2, 0, -16, -4.2, 5.0, 6.0), 2.0);           // neck stub
  // cheekbone, the cheek hanging from it, the hollow behind
  d = smax(d, -ell(ax, y, z, 7.4, -4.7, 4.6, 1.5, 2.3, 2.8), 2.8);
  d = smin(d, ell(ax, y + (ax - 4.6) * 0.20, z + (ax - 4.6) * 0.45, 4.7, -0.95, 6.75, 2.6, 1.55, 2.0), 2.0);
  d = smin(d, cap(ax, y, z, 5.4, -0.8, 5.2, 6.9, 0.1, 0.2, 1.0, 0.7), 2.0);
  d = smin(d, ell(ax, y, z, 3.75, -3.5, 7.35, 1.75, 2.7, 1.75), 1.6);
  if (z > 2.2) {   // nothing of the front of the face reaches further back: twice as fast
  // brow: one heavy knotted shelf, inner ends pushed down over the eyes
  d = smin(d, cap(ax, by, z, 1.0, 3.15, 9.75, 3.7, 4.2, 9.75, 1.22, 1.5), 1.5);
  d = smin(d, cap(ax, by, z, 3.7, 4.2, 9.75, 6.4, 2.85, 6.8, 1.5, 1.05), 1.5);
  d = smin(d, ell(ax, by, z, 1.35, 3.6, 10.55, 1.05, 1.0, 0.8), 1.1);             // corrugator knots
  // sockets: deep, dark
  d = smax(d, -ell(ax, y, z, 3.4, 1.15, 9.4, 2.0, 1.22, 2.9), 0.9);
  d = smax(d, -ell(ax, y, z, 3.3, 1.15, 7.2, 1.72, 1.55, 2.0), 0.4);
  // lids + bags: the upper one hangs over the top third of the eye, lowest at the outer end = tired
  d = smin(d, cap(ax, by, z, 1.7, 2.4, 9.0, 3.4, 2.55, 8.9, 0.5, 0.62), 0.5);
  d = smin(d, cap(ax, by, z, 3.4, 2.55, 8.9, 5.3, 1.65, 7.2, 0.62, 0.6), 0.5);
  d = smin(d, cap(ax, y, z, 1.8, 0.35, 8.75, 3.4, -0.2, 8.95, 0.32, 0.42), 0.45);
  d = smin(d, cap(ax, y, z, 3.4, -0.2, 8.95, 5.15, 0.45, 7.5, 0.42, 0.34), 0.45);
  d = smin(d, ell(ax, y + (ax - 3.4) * 0.12, z, 3.5, -1.15, 8.75, 1.85, 0.8, 0.95), 0.7);
  // nose: a broad root, a hump, heavy at the tip
  d = smin(d, cap(ax, y, z, 0, 1.6, 8.7, 0, -2.5, 10.2, 1.35, 2.1), 1.3);
  d = smin(d, cap(ax, y, z, 0, 3.1, 9.8, 0, 0.8, 11.45, 1.0, 1.18), 1.1);
  d = smin(d, cap(ax, y, z, 0, 0.8, 11.45, 0, -2.4, 12.6, 1.18, 1.3), 0.8);
  d = smin(d, ell(ax, y, z, 0, -2.9, 12.65, 1.62, 1.42, 1.45), 0.7);
  d = smin(d, ell(ax * 0.96 - (z - 10.8) * -0.18, y - (z - 10.8) * 0.10, z, 1.85, -2.85, 11.0, 1.05, 1.05, 1.55), 0.55);
  d = smax(d, -cap(ax, y, z, 1.45, -1.55, 12.1, 2.7, -2.2, 10.4, 0.08, 0.14), 0.45); // crease above the nostril wing
  d = smax(d, -ell(ax - (z - 11.2) * -0.25, y, z, 0.98, -3.95, 11.4, 0.55, 0.62, 0.95), 0.35);
  // muzzle, lips
  d = smin(d, ell(ax, y, z, 0, -5.4, 7.9, 3.6, 2.5, 2.4), 1.5);
  const ml = mouthLine(ax);
  d = smin(d, ell(ax, y - ml, z, 0, 0.62, 9.95, 2.75, 0.55, 0.75), 0.55);
  d = smin(d, ell(ax, y - ml, z, 0, -0.72, 9.75, 2.45, 0.68, 0.82), 0.5);
  d = smax(d, -cap(ax, y, z, 0, -7.55, 10.1, 1.7, -7.45, 9.6, 0.28, 0.18), 0.8);       // groove under the lip
  d = smax(d, -cap(ax, y, z, 0.0, -3.9, 11.2, 0.0, -4.75, 10.9, 0.24, 0.18), 0.45);     // philtrum
  }
  // ears, close to the skull
  const ex = ax - 7.35, ey = y + 0.3, ez = z + 0.9; { const u = ex * 0.94 - ez * 0.34, w = ez * 0.94 + ex * 0.34; let e = ell(u, ey, w, 0, 0.1, 0, 0.65, 3.0, 1.75);
    e = smax(e, -ell(u, ey, w, 0.78, 0.3, 0.2, 0.62, 2.05, 1.0), 0.35); e = smin(e, ell(u, ey, w, 0.12, -2.4, 0.4, 0.6, 1.15, 0.9), 0.5); d = smin(d, e, 0.7); }
  // wrinkles --------------------------------------------------------------
  if (d < 1.2) {
    let w = 0; const F = sst(4.9, 5.9, y) * (1 - sst(8.6, 10.5, y)) * sst(3.5, 6.0, z);
    w += F * 0.12 * (sin((y + 0.22 * sin(x * 0.75 + 0.6) + 0.10 * noise(x * 0.9, y, z)) * 5.6));                 // forehead furrows
    w -= 0.26 * gauss(ax - 0.62 - (y - 3.6) * 0.10, 0.3) * gauss(y - 3.7, 1.25) * sst(8, 9.5, z);                // frown lines
    w -= 0.24 * gauss(y - 2.1, 0.22) * gauss(ax, 1.3) * sst(9, 10, z);                                         // across the root of the nose
    w -= 0.055 * gauss(ax - 6.1, 1.1) * gauss(y - 0.9, 1.9) * (1 + sin(Math.atan2(y - 1.1, ax - 4.2) * 12)) * sst(3.5, 6, z);    // crow's feet
    w += 0.055 * gauss(ax - 4.4, 2.0) * gauss(y + 4.2, 2.6) * sin((ax * 0.95 + y * 0.30 + 0.3 * noise(x * .7, y * .7, z * .7)) * 5.0);  // cheek creases
    w += 0.04 * noise(x * 1.1, y * 1.1, z * 1.1);
    const front = sst(4.5, 7, z); { const t = clamp((-1.9 - y) / 5.6, 0, 1), lx = 2.75 + 1.25 * t - 0.45 * t * t; w -= front * 0.22 * gauss(ax - lx, 0.34 + 0.16 * t) * sst(-1.5, -2.6, y) * (1 - sst(-6.6, -8.2, y) * 1) - front * 0.16 * gauss(ax - lx - 0.75, 0.6) * sst(-1.8, -3, y) * (1 - sst(-5.5, -7.5, y)); }   // laugh lines
    w -= front * 0.12 * gauss(y + 2.0 + 0.10 * (ax - 3.4) ** 2 * -1, 0.2) * gauss(ax - 3.7, 1.5);                                       // under the bags
    w -= front * 0.10 * gauss(y + 0.62 - 0.12 * (ax - 3.4) ** 2, 0.15) * gauss(ax - 3.4, 1.4);
    // the bald crown: old cuts sewn up by hand, skin risen round the stumps
    if (y > 7.5) { const crown = sst(7.5, 9.5, y); const l1 = z * 0.9 + x * 0.55 + 0.5 * sin(x * 0.9) - 2.2, l2 = x * 0.95 - z * 0.35 + 0.6 * sin(z * 0.8) + 1.9; const m1 = crown * (1 - sst(3.6, 4.6, ax)), m2 = crown * sst(-6.5, -5, z) * (1 - sst(0.5, 1.6, z));
      w -= m1 * (0.17 * gauss(l1, 0.2) - 0.16 * gauss(l1, 0.62) * max(0, sin((x * 0.9 - z * 0.55) * 4.4)) ** 3) + m2 * (0.15 * gauss(l2, 0.18) - 0.13 * gauss(l2, 0.55) * max(0, sin((z * 0.95 + x * 0.35) * 4.8)) ** 3);
      w += 0.45 * gauss(len(ax - 5.75, y - 9.6, z - 1.55) - 1.75, 0.55); }
    // the one deep line: an old wound from brow to cheek on his left, skipping the socket
    if (x > 0) { const t = clamp((5.8 - y) / 11, 0, 1); const sx = 4.6 - 1.6 * t + 1.5 * t * t + 0.16 * sin(y * 1.7); const m = sst(-5.0, -3.4, y) * (1 - sst(5.0, 6.2, y)) * sst(5, 7, z) * (1 - sst(-2.4, -1.7, y) * (1 - sst(2.3, 3.0, y))); w -= m * (0.20 * gauss(x - sx, 0.25) - 0.08 * gauss(abs(x - sx) - 0.46, 0.24)); }
    d -= w;
  }
  return d;
}
// the mouth: cut open so that the jaw bone can open and close it. Modelled slightly open.
export function mouthCavityCm(x, y, z) { const ax = sqrt(x * x + 0.03), ml = mouthLine(ax); let d = ell(ax, y - ml, z, 0, -0.02, 9.6, 2.65, 0.26, 3.0); return smin(d, ell(ax, y, z, 0, -5.4, 6.1, 2.75, 2.0, 2.9), 0.5); }
const cm = (f) => (x, y, z) => f(x / S, (y - O[1]) / S, (z - O[2]) / S) * S;
export const skinSdf = cm((x, y, z) => smax(faceCm(x, y, z), -mouthCavityCm(x, y, z), 0.22));
export const EYE = { x: 3.3 * S, y: 1.15 * S + O[1], z: 7.35 * S + O[2], r: 1.42 * S };

// ---------------------------------------------------------------- teeth (own part): big, worn, a few missing
function teethCm(x, y, z) {
  const ax = abs(x); if (ax > 3.4 || y < -8 || y > -3.4 || z < 4) return max(0.5, len(max(ax - 3, 0), max(abs(y + 5.6) - 1.6, 0), max(4 - z, 0)));
  let d = 9; for (const up of [1, -1]) for (let i = -5; i <= 5; i++) { if (up > 0 && (i === 2) || up < 0 && (i === -1 || i === 4)) continue; const a = (i + (up > 0 ? 0 : 0.5)) * 0.295, r = 2.55; const cx = sin(a) * r, cz = 6.55 + cos(a) * r * 1.02; const dx = x - cx, dz = z - cz; const u = dx * cos(a) - dz * sin(a), w = dx * sin(a) + dz * cos(a); const h = (up > 0 ? 0.78 : 0.62) * (0.85 + 0.3 * hash(i, up, 3)); const cy = MOUTH_Y + up * (0.72 + 0.1 * hash(i, 7, up)); d = min(d, ell(u + 0.05 * (hash(i, 9, up) - .5), y - cy, w, 0, 0, 0, 0.42, h, 0.34)); }
  return d;
}
export const teethSdf = cm(teethCm);

// ---------------------------------------------------------------- what the hat hides: two antlers, sawn off again every spring
const SA = [5.75, 9.4, 1.55], SB = [6.55, 11.7, 1.5], SN = [0.33, 0.944, -0.02];
function stumpsCm(x, y, z) { const ax = abs(x); if (y < 6 || ax > 11) return max(1, len(max(ax - 9, 0), max(8 - y, 0), max(abs(z - 1.5) - 3, 0))); const k = x > 0 ? 0 : 0.55; // one was cut lower
  let d = cap(ax, y, z, ...SA, ...SB, 1.42, 1.18); const a = Math.atan2(z - 1.5, ax - 6.1); d += 0.10 * abs(sin(a * 4.5 + y * 0.6)) + 0.05 * noise(x * 2.2, y * 1.1, z * 2.2) - 0.35 * gauss(y - 9.9, 0.5) * (0.6 + 0.4 * sin(a * 7));
  const cut = (ax - SB[0]) * SN[0] + (y - SB[1] + k) * SN[1] + (z - SB[2]) * SN[2]; return smax(d, cut + 0.06 * sin(ax * 9 + z * 4) + 0.55, 0.16); }
export const stumpsSdf = cm(stumpsCm);
// ---------------------------------------------------------------- hat
// band height around the head: high over the brow, low at the nape
const bandY = (z) => 6.9 + (z + 1) * 0.21; const BX = 8.35, BZ = 10.6, BZC = -0.7;
// old matted fur: clumps with clefts and three worn gaps
function bandCm(x, y, z) {
  const dz = z - BZC, a = Math.atan2(x, dz), rr = 1 / sqrt((sin(a) / BX) ** 2 + (cos(a) / BZ) ** 2), rad = sqrt(x * x + dz * dz) - rr, h = y - bandY(z) + 0.35 * sin(a * 3 + 0.7);
  const c = a * 5.5 + 0.9 * sin(a * 3.1) + h * 0.28, clump = 1 - abs(sin(c)) ** 6 * 0.26; let k = clump * (1 + 0.10 * noise(x * .7, y * .7, z * .7) + 0.07 * noise(x * 2, y * 2, z * 2));
  k *= 1 - 0.42 * gauss(a - 0.52, 0.10) - 0.36 * gauss(a + 1.35, 0.13) - 0.4 * gauss(a - 2.3, 0.16); return (sqrt((rad / 1.6) ** 2 + (h / 2.0) ** 2) - k) * 1.45;
}
export const HATTAIL = [[1.2, 17.5, -2.5], [4.6, 20.2, -4.5], [8.6, 18.0, -6.0], [11.4, 12.6, -6.5], [12.6, 6.6, -6.0]];   // hat1..hat4 joints + tuft centre (cm)
// long diagonal folds winding down the cap, deepest where the cloth collapses to his left
function hatFold(x, y, z) { const h = clamp((y - 6) / 15, 0, 1), cx = 0.3 + h * h * 4.6, cz = -1.2 - h * h * 3.0, a = Math.atan2(x - cx, z - cz); const p = a * 1.5 + y * 0.30 + 0.45 * noise(x * .22, y * .22, z * .22) + 0.4; const sp = sin(p), f = sqrt(sp * sp + 0.02) - 0.05; return { f: f ** 0.75, m: sst(6.5, 11, y) * (0.55 + 0.45 * sin(a - 0.4)) }; }
function hatCm(x, y, z) {
  // the cap leans back and folds over: no neat cone
  let d = ell(x, y, z, 0.1, 8.0, -1.0, 8.5, 8.0, 10.3); d = smax(d, -(y - bandY(z) + 1.0), 0.6);
  d = smin(d, cap(x, y, z, 0.2, 11.6, -1.2, ...HATTAIL[0], 6.5, 5.0), 3.6);
  const R = [5.0, 4.0, 3.1, 2.3, 1.1]; for (let i = 0; i < 4; i++) d = smin(d, cap(x, y, z, ...HATTAIL[i], ...HATTAIL[i + 1], R[i], R[i + 1]), 1.5);
  if (d > 3) return d - 1; const F = hatFold(x, y, z); const tail = clamp((x - 2.5) / 5, 0, 1);
  d += (1 - F.f) * 1.25 * F.m * (1 - tail) + tail * 0.5 * (1 - sqrt(sin(y * 0.42 + x * 0.55 - z * 0.25) ** 2 + 0.03));          // valleys
  d += 1.5 * gauss((y - 17.0) + (z + 1.0) * 0.55 + x * 0.35, 1.3) * sst(-1, 4, z + 3) - 0.5 * gauss((y - 15.0) + (z + 1.0) * 0.45 + x * 0.35, 1.4) * sst(-1, 4, z + 3);   // the front buckles in on itself
  return (d + 0.10 * noise(x * .5, y * .5, z * .5)) * 0.9;
}
// what is left of the bobble: a torn, dirty tuft
function pomCm(x, y, z) { const p = HATTAIL[4]; const dx = x - p[0], dy = y - p[1] + 0.9, dz = z - p[2], l = len(dx, dy * 0.82, dz) + 1e-6; const n = noise(dx / l * 3.1 + 5, dy / l * 2.2, dz / l * 3.1) * 0.75 + noise(dx / l * 7, dy / l * 5 + 3, dz / l * 7) * 0.4; return (l - 3.2 - n * (0.9 + 0.5 * sst(1, -3, dy)) ) * 0.7; }
export const bandSdf = cm(bandCm), hatSdf = cm(hatCm), pomSdf = cm(pomCm);

// ---------------------------------------------------------------- colour (sRGB 0..1)
const hex = (h) => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255], mx = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
export const lin = (c) => c.map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const SKIN = hex(0xB98068), RED = hex(0xA8483C), PALE = hex(0xB3958A), DARK = hex(0x2A1814), GREY = hex(0x8F7F80), SCAR = hex(0xD6A79A), LIP = hex(0x7C3F3A), MOUTH = hex(0x2A0D0C);
export function skinColor(X, Y, Z) {
  const x = X / S, y = (Y - O[1]) / S, z = (Z - O[2]) / S, ax = abs(x); let c = mx(SKIN, PALE, sst(4, 8, y) * 0.55);
  c = mx(c, RED, 0.6 * exp(-((ax / 1.8) ** 2 + ((y + 2.6) / 1.9) ** 2 + ((z - 12.6) / 2.0) ** 2)));               // cold nose
  c = mx(c, RED, 0.42 * exp(-(((ax - 4.9) / 1.6) ** 2 + ((y + 1.2) / 1.3) ** 2)) * sst(3, 6, z));                 // cheeks
  c = mx(c, RED, 0.45 * sst(6.9, 8.4, ax) * gauss(y + 0.6, 4));                                                 // ears
  c = mx(c, DARK, clamp(1.15 * exp(-(((ax - 3.4) / 2.1) ** 2 + ((y - 1.1) / 1.35) ** 2)) * (1 - 0.6 * sst(9.3, 10.4, z)) + 0.6 * exp(-(((ax - 3.4) / 1.9) ** 4 + ((y - 1.1) / 1.4) ** 4)) * (1 - sst(8.4, 9.4, z)), 0, 1) * sst(4, 6, z));              // sockets
  c = mx(c, GREY, 0.35 * exp(-(((ax - 3.5) / 2.0) ** 2 + ((y + 0.9) / 0.9) ** 2)) * sst(6, 8, z));                 // bags
  c = mx(c, LIP, 0.75 * exp(-((ax / 2.5) ** 4 + ((y - mouthLine(ax)) / 1.05) ** 4)) * sst(8.6, 9.6, z));
  c = mx(c, GREY, 0.3 * sst(-6, -9, y));
  if (x > 0) { const t = clamp((5.8 - y) / 11, 0, 1), sx = 4.6 - 1.6 * t + 1.5 * t * t + 0.16 * sin(y * 1.7); c = mx(c, SCAR, 0.75 * gauss(x - sx, 0.42) * sst(-5.0, -3.4, y) * (1 - sst(5.0, 6.2, y))); }
  if (y > 7.5) { const r = len(ax - 5.75, y - 9.6, z - 1.55); c = mx(c, RED, 0.75 * gauss(r - 1.8, 0.8)); c = mx(c, SCAR, 0.55 * sst(8, 9.5, y) * max(gauss(z * 0.9 + x * 0.55 + 0.5 * sin(x * 0.9) - 2.2, 0.4) * (1 - sst(3.6, 4.6, ax)), gauss(x * 0.95 - z * 0.35 + 0.6 * sin(z * 0.8) + 1.9, 0.35) * sst(-6.5, -5, z) * (1 - sst(0.5, 1.6, z)))); c = mx(c, DARK, 0.25 * sst(0.25, 0.6, noise(x * 0.8 + 7, y * 0.8, z * 0.8))); }
  { const m = mouthCavityCm(x, y, z); if (m < 0.25) c = mx(c, mx(hex(0x6B2A28), MOUTH, sst(9.4, 7.6, z)), 0.95 * (1 - sst(0.10, 0.25, m))); }
  const m = 0.93 + 0.10 * noise(x * 1.3, y * 1.3, z * 1.3) + 0.05 * noise(x * 5, y * 5, z * 5); return [c[0] * m, c[1] * m * 0.99, c[2] * m * 0.985];
}
export function hatColor(X, Y, Z) { const x = X / S, y = (Y - O[1]) / S, z = (Z - O[2]) / S; const F = hatFold(x, y, z), n = 0.5 + 0.5 * noise(x * .5, y * .5, z * .5); return mx(hex(0x8A121D), hex(0xC4202C), clamp(F.f * F.f * (0.4 + 0.6 * n), 0, 1)); }
export function furColor(X, Y, Z) { const n = 0.5 + 0.5 * noise(X / S * .8, Y / S * .8, Z / S * .8); return mx(hex(0xBDB9AE), hex(0xE6E3DA), n); }

// ---------------------------------------------------------------- weights
// how much a point (head-local metres) follows the jaw: a sharp cut between the lips, soft stretch in the cheeks, nothing in the neck
export function jawWeight(X, Y, Z) {
  const x = X / S, y = (Y - O[1]) / S, z = (Z - O[2]) / S, ax = abs(x); const lips = (1 - sst(2.35, 3.9, ax)) * sst(3.0, 5.0, z);
  const line = mix(-3.4, mouthLine(ax), sst(0.5, 7.5, z)), soft = mix(2.3, 0.16, lips); return clamp(1 - sst(line - soft, line + soft, y), 0, 1) * sst(-1.5, 3.6, z + clamp(y + 9, -9, 0) * 0.55) ;
}
// along the hat: head -> hat1..hat4
export function hatWeights(X, Y, Z) {
  const p = [X / S, (Y - O[1]) / S, (Z - O[2]) / S], J = HATTAIL; const a = sst(9.5, 16.5, p[1] - p[2] * 0.25); if (a <= 0) return { head: 1 };
  let best = 1e9, u = 0; for (let i = 0; i < 4; i++) { const A = J[i], B = J[i + 1], d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], q = [p[0] - A[0], p[1] - A[1], p[2] - A[2]]; const t = clamp((q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2), 0, 1); const e = len(q[0] - d[0] * t, q[1] - d[1] * t, q[2] - d[2] * t); if (e < best) { best = e; u = i + t; } }
  const W = { head: 1 - a }; const f = clamp(u - 0.35, 0, 3.0), i = min(2, floor(f)), t = sst(0.1, 0.9, f - i); W['hat' + (i + 1)] = a * (1 - t); W['hat' + (i + 2)] = a * t; return W;
}

// ---------------------------------------------------------------- preview of everything together (node notes/sdfview.mjs notes/sculpt/boss_head.mjs)
const BARE = !!process.env.BARE;
export default {
  name: 'boss_head', bounds: [[-0.36, -0.22, -0.52], [0.52, 0.95, 0.44]],
  sdf: (x, y, z) => min(skinSdf(x, y, z), stumpsSdf(x, y, z), teethSdf(x, y, z), BARE ? 9 : min(bandSdf(x, y, z), hatSdf(x, y, z), pomSdf(x, y, z)), len(abs(x) - EYE.x, y - EYE.y, z - EYE.z) - EYE.r),
  mat: (x, y, z) => { const a = skinSdf(x, y, z), b = bandSdf(x, y, z), c = hatSdf(x, y, z), d = pomSdf(x, y, z), t = teethSdf(x, y, z), e = len(abs(x) - EYE.x, y - EYE.y, z - EYE.z) - EYE.r, st = stumpsSdf(x, y, z), m = BARE ? min(a, t, e, st) : min(a, b, c, d, t, e, st); if (m === st) return { r: .42, g: .36, b: .29, rough: .7 }; if (m === e) return { r: .75, g: .7, b: .6, rough: .2 }; if (m === t) return { r: .62, g: .52, b: .36, rough: .3 }; const k = m === a ? skinColor(x, y, z) : m === c ? hatColor(x, y, z) : furColor(x, y, z); return { r: k[0], g: k[1], b: k[2], rough: m === a ? .5 : .95 }; },
};
