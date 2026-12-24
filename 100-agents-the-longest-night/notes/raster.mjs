// Tiny software renderer for looking at poses without a browser (used by notes/strip.mjs).
// drawStrip(frames, opts) -> PNG Buffer. frame = { t, capsules:[{a:[x,y,z], b:[x,y,z], r0, r1, c:[r,g,b]}] }
import zlib from 'node:zlib';

const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc = b => { let c = 0xffffffff; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => { const o = Buffer.alloc(12 + data.length); o.writeUInt32BE(data.length, 0); o.write(type, 4, 'ascii'); data.copy(o, 8); o.writeUInt32BE(crc(o.subarray(4, 8 + data.length)), 8 + data.length); return o; };
export function png(w, h, rgb) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; Buffer.from(rgb.buffer, rgb.byteOffset + y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 4 })), chunk('IEND', Buffer.alloc(0))]);
}

// 3x5 font, one string of 15 bits per glyph
const F = { 0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001', 5: '111100111001111', 6: '111100111101111', 7: '111001010010010', 8: '111101111101111', 9: '111101111001111',
  '.': '000000000000010', '-': '000000111000000', '_': '000000000000111', '/': '001001010100100', ':': '000010000010000', a: '010101111101101', b: '110101110101110', c: '011100100100011', d: '110101101101110', e: '111100110100111', f: '111100110100100', g: '011100101101011', h: '101101111101101', i: '111010010010111', j: '001001001101010', k: '101101110101101', l: '100100100100111', m: '101111111101101', n: '110101101101101', o: '010101101101010', p: '110101110100100', q: '010101101110011', r: '110101110101101', s: '011100010001110', t: '111010010010010', u: '101101101101111', v: '101101101101010', w: '101101111111101', x: '101101010101101', y: '101101010010010', z: '111001010100111' };
export function text(img, W, x, y, s, col, k = 2) {
  for (const ch of String(s).toLowerCase()) { const g = F[ch]; if (g) for (let i = 0; i < 15; i++) if (g[i] === '1') for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) { const px = x + (i % 3) * k + a, py = y + ((i / 3) | 0) * k + b, o = (py * W + px) * 3; if (px >= 0 && px < W && o >= 0 && o + 2 < img.length) { img[o] = col[0]; img[o + 1] = col[1]; img[o + 2] = col[2]; } } x += 4 * k; }
}

// yaw = direction we look FROM, in degrees: 0 = from the front (character faces us), 90 = from its left, -90 = from its right
export function drawStrip(frames, { views = [90, 0, 40], cellW = 190, cellH = 230, height = 2.3, title = '', groundPitch = 8, follow = true, perRow = 0 } = {}) {
  const N = frames.length, cols = perRow || N, blocks = Math.ceil(N / cols);
  const W = cols * cellW, H = 18 + blocks * views.length * cellH, img = new Uint8Array(W * H * 3), scale = cellH / (height * 1.12);
  for (let i = 0; i < img.length; i += 3) { img[i] = 26; img[i + 1] = 31; img[i + 2] = 44; }
  text(img, W, 6, 4, title, [255, 220, 140]);
  const z = new Float32Array(cellW * cellH), pitch = groundPitch * Math.PI / 180, cp = Math.cos(pitch), sp = Math.sin(pitch);
  const L = norm([-0.45, 0.75, 0.6]);
  frames.forEach((fr, fi) => views.forEach((deg, vi) => {
    const X0 = (fi % cols) * cellW, Y0 = 18 + ((fi / cols | 0) * views.length + vi) * cellH, a = deg * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    const cx = follow && fr.center ? fr.center : [0, 0, 0];
    // camera basis: right = (ca,0,-sa), toward viewer = (sa,0,ca)
    const P = p => { const x = p[0] - cx[0], y = p[1], zz = p[2] - cx[2]; const r = x * ca - zz * sa, d = x * sa + zz * ca; return [cellW / 2 + r * scale, cellH * 0.93 - (y * cp - d * sp) * scale, (d * cp + y * sp) * scale]; };
    z.fill(-1e9);
    // ground: 0.5 m grid
    for (let py = 0; py < cellH; py++) for (let px = 0; px < cellW; px++) {
      const r = (px - cellW / 2) / scale, d = (py - cellH * 0.93) / scale / sp; if (Math.abs(d) > 2.2 || Math.abs(r) > 6) continue;
      const wx = r * ca + d * sa + cx[0], wz = -r * sa + d * ca + cx[2], g = ((Math.floor(wx * 2) + Math.floor(wz * 2)) & 1) ? 58 : 48, o = ((Y0 + py) * W + X0 + px) * 3;
      img[o] = g; img[o + 1] = g + 6; img[o + 2] = g + 20; z[py * cellW + px] = (d * cp) * scale;
    }
    for (const c of fr.capsules) {
      const A = P(c.a), B = P(c.b), ra = (c.r0 ?? 0.05) * scale, rb = (c.r1 ?? c.r0 ?? 0.05) * scale, m = Math.max(ra, rb) + 1, dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], dd = dx * dx + dy * dy;
      const x0 = Math.max(0, Math.floor(Math.min(A[0], B[0]) - m)), x1 = Math.min(cellW - 1, Math.ceil(Math.max(A[0], B[0]) + m)), y0 = Math.max(0, Math.floor(Math.min(A[1], B[1]) - m)), y1 = Math.min(cellH - 1, Math.ceil(Math.max(A[1], B[1]) + m));
      for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
        const t = dd > 1e-6 ? Math.min(1, Math.max(0, ((px - A[0]) * dx + (py - A[1]) * dy) / dd)) : (B[2] > A[2] ? 1 : 0), r = ra + (rb - ra) * t, ox = px - A[0] - dx * t, oy = py - A[1] - dy * t, q = r * r - ox * ox - oy * oy;
        if (q < 0) continue; const h = Math.sqrt(q), dep = A[2] + dz * t + h, zi = py * cellW + px; if (dep <= z[zi]) continue; z[zi] = dep;
        const l = 0.32 + 0.68 * Math.max(0, (ox * L[0] - oy * L[1] + h * L[2]) / r), o = ((Y0 + py) * W + X0 + px) * 3; img[o] = Math.min(255, c.c[0] * l); img[o + 1] = Math.min(255, c.c[1] * l); img[o + 2] = Math.min(255, c.c[2] * l);
      }
    }
    for (let py = 0; py < cellH; py++) { const o = ((Y0 + py) * W + X0) * 3; img[o] = 70; img[o + 1] = 76; img[o + 2] = 96; }
    if (vi === 0) text(img, W, X0 + 6, Y0 + 4, (fr.t ?? 0).toFixed(2) + (fr.note ? ' ' + fr.note : ''), [180, 210, 255]);
  }));
  return png(W, H, img);
}
function norm(v) { const l = Math.hypot(...v); return v.map(x => x / l); }
