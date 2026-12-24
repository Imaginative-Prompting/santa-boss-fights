// The snow that has blown up around the wrecked sleigh and the dead team in front of it. Plain library, no imports.
// sleighDrift(x, z) = metres to add to the ground there. terrain.js adds it; the bones were posed on exactly this ground.
const M = [ // x, z, radius, height, stretch in z
  [-34.2, -13.6, 5.6, 1.5, 0.8], [-32.4, -8.7, 5.2, 0.75, 1.2], [-36.4, -8.0, 5.5, 1.35, 1], [-30.9, -3.6, 3.0, 0.45, 1],
  [-31.7, -0.4, 2.5, 0.58, 1], [-34.2, -0.4, 2.6, 0.60, 1], [-31.5, 3.2, 2.5, 0.62, 1], [-33.9, 3.5, 2.6, 0.62, 1],
  [-30.9, 6.7, 2.5, 0.60, 1], [-33.4, 7.3, 2.7, 0.70, 1], [-30.1, 10.2, 2.5, 0.85, 1], [-32.1, 10.9, 2.6, 0.62, 1],
];
const h = (x, z) => { let a = Math.imul(x, 374761393) + Math.imul(z, 668265263) | 0; a = Math.imul(a ^ (a >>> 13), 1274126177); return ((a ^ (a >>> 16)) >>> 0) / 4294967296; };
const n = (x, z) => { const i = Math.floor(x), j = Math.floor(z); let u = x - i, v = z - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = h(i, j), b = h(i + 1, j), c = h(i, j + 1), d = h(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
export function sleighDrift(x, z) {
  if (x > -26 || x < -44 || z < -21 || z > 15) return 0;
  let y = 0;
  for (const m of M) { const dx = (x - m[0]) / m[2], dz = (z - m[1]) / (m[2] * m[4]), d = dx * dx + dz * dz; if (d < 1) y += m[3] * (1 - d) * (1 - d) * (0.75 + 0.5 * n(x * 0.9 + 5, z * 0.9)); }
  const t = Math.min(1, Math.max(0, (Math.hypot(x, z) - 27.4) / 3));
  return y * t * t * (3 - 2 * t);
}
