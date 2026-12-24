// Writes the .bin format that src/sculpt.js reads. out = plain arrays: position (floats, 3), normal (int8, 4), color (uint8 sqrt(linear) + glow, 4), aMat (uint8, 4), skinIndex, skinWeight (uint8, 4), index
import zlib from 'node:zlib';
export function pack(H, out) {
  const n = out.position.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < n * 3; i++) { const v = out.position[i], k = i % 3; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } const size = lo.map((v, k) => hi[k] - v || 1);
  const q = new Uint16Array(n * 3); for (let i = 0; i < n * 3; i++) q[i] = Math.round((out.position[i] - lo[i % 3]) / size[i % 3] * 65535);
  const A = [['position', q, 3], ['normal', Int8Array.from(out.normal), 4], ['color', Uint8Array.from(out.color), 4], ['aMat', Uint8Array.from(out.aMat), 4]]; if (H.bones?.length) A.push(['skinIndex', Uint8Array.from(out.skinIndex), 4], ['skinWeight', Uint8Array.from(out.skinWeight), 4]); A.push(['index', Uint32Array.from(out.index), 1]); if (out.shadow?.length) A.push(['shadow', Uint32Array.from(out.shadow), 1]); if (out.mid?.length) A.push(['mid', Uint32Array.from(out.mid), 1]); // shadow = a much coarser index list over the same vertices
  let off = 0; const attrs = {}, B = [];
  for (const [name, a, s] of A) { const L = a.length / s, bytes = a.BYTES_PER_ELEMENT, d = new Uint8Array(a.length * bytes); let o = 0; // channel by channel, differences, low bytes first then high bytes
    for (let c = 0; c < s; c++) { let prev = 0; const t = new Uint32Array(L); for (let i = 0; i < L; i++) { const v = a[i * s + c]; let e = v - prev; prev = v; if (bytes === 4) e = e < 0 ? -e * 2 - 1 : e * 2; t[i] = e >>> 0; } for (let b = 0; b < bytes; b++) for (let i = 0; i < L; i++) d[o++] = t[i] >>> (8 * b); }
    attrs[name] = { type: a.constructor.name, size: s, off, len: a.length }; off += d.length; B.push(d); }
  H = { ...H, enc: 2, box: [lo, size], attrs }; let hj = JSON.stringify(H); while ((hj.length + 4) % 4) hj += ' '; const h = Buffer.alloc(4); h.writeUInt32LE(hj.length, 0); return Buffer.concat([h, Buffer.from(hj, 'latin1'), zlib.deflateSync(Buffer.concat(B), { level: 9 })]);
}
export function unpack(file) { // -> { H, position (Float32), normal, color, aMat, skinIndex, skinWeight, index }
  const n = file.readUInt32LE(0), H = JSON.parse(file.toString('latin1', 4, 4 + n)), T = { Float32Array, Int8Array, Uint8Array, Uint16Array, Uint32Array }, o = { H };
  if (!H.enc) { for (const [k, a] of Object.entries(H.attrs)) { const C = T[a.type], at = file.byteOffset + 4 + n + a.off; o[k] = new C(file.buffer.slice(at, at + a.len * C.BYTES_PER_ELEMENT)); } return o; }
  const d = zlib.inflateSync(file.subarray(4 + n)); for (const [k, a] of Object.entries(H.attrs)) o[k] = decode(d, a, T[a.type]); const p = new Float32Array(o.position.length), [lo, size] = H.box; for (let i = 0; i < p.length; i++) p[i] = lo[i % 3] + o.position[i] / 65535 * size[i % 3]; o.position = p; return o;
}
export function decode(d, a, C) { const out = new C(a.len), s = a.size, L = a.len / s, bytes = C.BYTES_PER_ELEMENT; let o = a.off; for (let c = 0; c < s; c++) { let prev = 0; for (let i = 0; i < L; i++) { let e = 0; for (let b = 0; b < bytes; b++) e |= d[o + i + b * L] << (8 * b); if (bytes === 4) { e >>>= 0; e = e & 1 ? -((e + 1) / 2) : e / 2; } prev += e; out[i * s + c] = prev; } o += L * bytes; } return out; }
