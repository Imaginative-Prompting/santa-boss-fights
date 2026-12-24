// One part (closed SDF surface) -> smooth triangle mesh. Surface nets on a sparse grid, vertices pulled onto the true surface, normals from the field.
export function meshPart({ near, bounds, cell, lip = 1.25 }) {
  const N = 8, [lo, hi] = bounds, nb = [0, 1, 2].map(k => Math.max(1, Math.ceil((hi[k] - lo[k]) / (cell * N)) )); const org = lo.map((v, k) => (lo[k] + hi[k]) / 2 - nb[k] * N * cell / 2);
  const S = N + 1, R = cell * N * Math.sqrt(3) / 2, bricks = new Map(), key = (a, b, c) => (a * 4096 + b) * 4096 + c;
  for (let a = -1; a <= nb[0]; a++) for (let b = -1; b <= nb[1]; b++) for (let c = -1; c <= nb[2]; c++) {
    const cx = org[0] + (a + .5) * N * cell, cy = org[1] + (b + .5) * N * cell, cz = org[2] + (c + .5) * N * cell; const f = near(cx, cy, cz, R * 1.15); const d = f(cx, cy, cz);
    if (Math.abs(d) > R * lip + cell) continue; const v = new Float32Array(S * S * S); let p = 0, neg = 0;
    for (let i = 0; i < S; i++) for (let j = 0; j < S; j++) for (let k = 0; k < S; k++) { const e = f(org[0] + (a * N + i) * cell, org[1] + (b * N + j) * cell, org[2] + (c * N + k) * cell); v[p++] = e; if (e < 0) neg++; }
    bricks.set(key(a + 1, b + 1, c + 1), { a, b, c, v, f });
  }
  // neighbours evaluate a slightly different (culled) field: give shared faces one owner, so that signs always agree and nothing tears
  const F = [[(u, w) => u * S + w, (u, w) => (N * S + u) * S + w, 1, 0, 0], [(u, w) => u * S * S + w, (u, w) => (u * S + N) * S + w, 0, 1, 0], [(u, w) => (u * S + w) * S, (u, w) => (u * S + w) * S + N, 0, 0, 1]];
  for (const [to, from, da, db, dc] of F) for (const B of bricks.values()) { const L = bricks.get(key(B.a + 1 - da, B.b + 1 - db, B.c + 1 - dc)); if (L) for (let u = 0; u < S; u++) for (let w = 0; w < S; w++) B.v[to(u, w)] = L.v[from(u, w)]; }
  for (const [k, B] of bricks) { let neg = 0; for (let i = 0; i < B.v.length; i++) if (B.v[i] < 0) neg++; if (!neg || neg === B.v.length) bricks.delete(k); }
  const pos = [], nor = [], vid = new Map(), idx = []; const vk = (x, y, z) => (x * 65536 + y) * 65536 + z; const C = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float64Array(8), h = cell * 0.35;
  for (const B of bricks.values()) { const { a, b, c, v, f } = B;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) {
      let m = 0; for (let q = 0; q < 8; q++) { const e = v[((i + C[q][0]) * S + j + C[q][1]) * S + k + C[q][2]]; cv[q] = e; if (e < 0) m |= 1 << q; } if (m === 0 || m === 255) continue;
      let x = 0, y = 0, z = 0, n = 0; for (const [p, q] of E) if ((m >> p & 1) !== (m >> q & 1)) { const t = cv[p] / (cv[p] - cv[q]); x += C[p][0] + (C[q][0] - C[p][0]) * t; y += C[p][1] + (C[q][1] - C[p][1]) * t; z += C[p][2] + (C[q][2] - C[p][2]) * t; n++; }
      const gx = a * N + i, gy = b * N + j, gz = c * N + k; const ox = org[0] + gx * cell, oy = org[1] + gy * cell, oz = org[2] + gz * cell;
      x = ox + x / n * cell; y = oy + y / n * cell; z = oz + z / n * cell; let nx = 0, ny = 1, nz = 0;
      for (let it = 0; it < 3; it++) { const d = f(x, y, z); nx = f(x + h, y, z) - f(x - h, y, z); ny = f(x, y + h, z) - f(x, y - h, z); nz = f(x, y, z + h) - f(x, y, z - h); const g2 = nx * nx + ny * ny + nz * nz; if (g2 < 1e-14) break; if (it === 2) break; let s = d * 2 * h / g2; const l = Math.abs(s) * Math.sqrt(g2); if (l > cell * .7) s *= cell * .7 / l;
        x = Math.min(Math.max(x - nx * s, ox - .15 * cell), ox + 1.15 * cell); y = Math.min(Math.max(y - ny * s, oy - .15 * cell), oy + 1.15 * cell); z = Math.min(Math.max(z - nz * s, oz - .15 * cell), oz + 1.15 * cell); }
      const l = Math.hypot(nx, ny, nz) || 1; vid.set(vk(gx + 16, gy + 16, gz + 16), pos.length / 3); pos.push(x, y, z); nor.push(nx / l, ny / l, nz / l);
    } }
  const g = (x, y, z) => vid.get(vk(x + 16, y + 16, z + 16)); const D2 = (p, q) => (pos[p * 3] - pos[q * 3]) ** 2 + (pos[p * 3 + 1] - pos[q * 3 + 1]) ** 2 + (pos[p * 3 + 2] - pos[q * 3 + 2]) ** 2; let holes = 0, open = 0, edge = false; const M0 = -N, M1 = nb.map(v => (v + 1) * N - 1);
  const quad = (p, q, r, s, flip) => { if (p === undefined || q === undefined || r === undefined || s === undefined) { if (edge) open++; else holes++; return; } if (flip) [q, s] = [s, q]; if (D2(p, r) <= D2(q, s)) idx.push(p, q, r, p, r, s); else idx.push(p, q, s, q, r, s); };
  for (const B of bricks.values()) { const { a, b, c, v } = B;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let k = 0; k < N; k++) { const o = (i * S + j) * S + k, s0 = v[o] < 0, x = a * N + i, y = b * N + j, z = c * N + k; edge = x <= M0 || y <= M0 || z <= M0 || x >= M1[0] || y >= M1[1] || z >= M1[2];
      if (s0 !== v[o + S * S] < 0) quad(g(x, y - 1, z - 1), g(x, y, z - 1), g(x, y, z), g(x, y - 1, z), !s0);
      if (s0 !== v[o + S] < 0) quad(g(x - 1, y, z - 1), g(x - 1, y, z), g(x, y, z), g(x, y, z - 1), !s0);
      if (s0 !== v[o + 1] < 0) quad(g(x - 1, y - 1, z), g(x, y - 1, z), g(x, y, z), g(x - 1, y, z), !s0); } }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint32Array(idx), holes, open };
}
