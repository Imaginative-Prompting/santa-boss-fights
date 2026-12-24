// The empty coat of Saint Nicholas, fallen in on itself in the snow. Origin = where he knelt, +Z = towards the knight.
const RED = '#9E1420', DARK = '#5A0A12', FUR = '#D9D6CC', LINING = '#2A0C10', LEATHER = '#1D1714', GOLD = '#B5853A';

export default { rig: 'static', cell: 0.02, tris: 26000, aoScale: 0.3, build(k) {
  const { fbm, ridged, smoothstep } = k;

  const coat = k.part('coat', { mat: 'coat', color: RED, rough: 0.92, smooth: 0.17, cell: 0.017, tris: 14000 });
  // the skirt, spread where his knees were
  coat.ellipsoid([0, 0.10, -0.12], [1.12, 0.26, 0.92]).ellipsoid([-0.62, 0.07, -0.58], [0.66, 0.17, 0.52]).ellipsoid([0.72, 0.07, -0.46], [0.62, 0.16, 0.56]);
  coat.ellipsoid([0.10, 0.07, 0.62], [0.70, 0.15, 0.46]);
  // what stood upright a moment ago: chest and shoulders, sunk forward
  coat.ellipsoid([0.02, 0.30, 0.02], [0.60, 0.27, 0.50], { rot: [14, 12, 5] }).ellipsoid([-0.26, 0.40, 0.10], [0.30, 0.16, 0.30], { rot: [0, 20, 18] }).ellipsoid([0.30, 0.37, 0.14], [0.30, 0.15, 0.28], { rot: [8, -15, -16] });
  // sleeves: one thrown out to his left, the other folded under towards the knight
  coat.path([[0.38, 0.38, 0.14], [0.80, 0.25, 0.42], [1.10, 0.15, 0.80], [1.18, 0.12, 1.12]], [0.21, 0.19, 0.165, 0.18], { smooth: 0.10 });
  coat.path([[-0.36, 0.38, 0.16], [-0.74, 0.24, 0.46], [-0.72, 0.15, 0.84], [-0.44, 0.13, 1.02]], [0.20, 0.175, 0.15, 0.16], { smooth: 0.10 });
  // the front stands open: a dark mouth you can look into
  coat.capsule([0.03, 0.62, 0.30], [0.08, 0.26, 0.62], 0.10, 0.17, { op: 'sub', smooth: 0.09, color: LINING });
  // heavy cloth folds: long ridges running away from the shoulders, broken by smaller creases
  coat.displace((x, y, z) => {
    const r = Math.hypot(x, z), a = Math.atan2(x, z);
    const long = Math.sin(a * 9 + r * 2.6 + 2.2 * fbm(x * 1.4, y * 1.2, z * 1.4, 2)) * 0.040 * smoothstep(0.18, 0.75, r);
    const cross = (ridged(x * 3.1 + 4, y * 4.2, z * 3.1, 3) - 0.62) * 0.105;
    return -long - cross + 0.010 * fbm(x * 13, y * 13, z * 13, 2);
  }, 0.11);
  coat.paint((x, y, z, a, { n, ao }) => {
    const deep = 1 - smoothstep(0.35, 0.85, ao);
    const mix = (p, q, t) => [0, 1, 2].map((i) => p[i] + (q[i] - p[i]) * t), C = k.toLinear;
    let c = mix(a.color, C(DARK), deep * 0.75);
    const soot = smoothstep(0.05, 0.5, fbm(x * 1.7 + 9, y * 2, z * 1.7, 3) + 0.10) * 0.55; c = mix(c, C('#1B100F'), soot * 0.6);
    // snow and grey ash settle on whatever faces the sky
    const top = smoothstep(0.55, 1.0, n[1]) * smoothstep(-0.02, 0.42, fbm(x * 2.6, 3, z * 2.6, 4)) * smoothstep(0.45, 0.85, ao);
    const low = smoothstep(0.13, 0.02, y + 0.05 * fbm(x * 6, 1, z * 6, 2));
    c = mix(c, C('#A9B8D0'), Math.min(1, top * 0.62 + low * 0.9)); a.color = c; a.rough = 0.92; return a;
  });

  const fur = k.part('fur', { mat: 'fur', color: FUR, rough: 1, smooth: 0.07, cell: 0.016, tris: 8600 });
  // the hem, a ragged white tide line around him, open at the front
  fur.path([[0.42, 0.10, 0.94], [0.92, 0.09, 0.42], [1.24, 0.09, -0.20], [1.06, 0.10, -0.82], [0.40, 0.11, -1.10], [-0.38, 0.10, -1.08], [-1.04, 0.10, -0.86], [-1.24, 0.09, -0.26], [-1.02, 0.10, 0.26]],
    [0.09, 0.115, 0.12, 0.125, 0.12, 0.125, 0.125, 0.115, 0.09]);
  // the open front edges, up to the collar
  fur.path([[0.42, 0.10, 0.94], [0.30, 0.22, 0.66], [0.24, 0.44, 0.36], [0.17, 0.55, 0.12]], [0.085, 0.085, 0.09, 0.11]);
  // the mantle: a thick ring of fur that has slipped off nobody's shoulders
  fur.path([[0.17, 0.53, 0.14], [0.46, 0.46, 0.02], [0.66, 0.31, -0.26], [0.42, 0.33, -0.58], [-0.02, 0.36, -0.50], [-0.34, 0.47, -0.22], [-0.58, 0.37, 0.10], [-0.30, 0.50, 0.24], [-0.06, 0.46, 0.44]], [0.11, 0.16, 0.13, 0.17, 0.12, 0.18, 0.145, 0.10, 0.08]);
  // cuffs
  fur.torus([1.19, 0.13, 1.17], 0.125, 0.085, { rot: [82, 0, 4] }).torus([-0.36, 0.14, 1.07], 0.115, 0.08, { rot: [80, 58, 0] });
  fur.displace((x, y, z) => -0.050 * ridged(x * 15, y * 12 + 2.2 * fbm(x * 4, y * 4, z * 4, 2), z * 15, 3) + 0.036 + 0.016 * fbm(x * 42, y * 42, z * 42, 2), 0.06);
  fur.paint((x, y, z, a, { ao }) => {
    const mix = (p, q, t) => [0, 1, 2].map((i) => p[i] + (q[i] - p[i]) * t), C = k.toLinear;
    let c = mix(C('#7F7970'), a.color, smoothstep(0.35, 0.95, ao));
    c = mix(c, C('#5B4A40'), smoothstep(0.12, 0.42, fbm(x * 2.2, y * 2.2 + 7, z * 2.2, 3)) * 0.5);
    a.color = c; return a;
  });

  const belt = k.part('belt', { mat: 'leather', color: LEATHER, rough: 0.5, smooth: 0.02, cell: 0.012, tris: 1700 });
  const run = k.catmull([[-0.98, 0.20, -0.10], [-0.62, 0.36, 0.16], [-0.24, 0.47, 0.36], [0.22, 0.40, 0.58], [0.44, 0.24, 0.86], [0.60, 0.16, 1.12], [0.86, 0.14, 1.26]], 5);
  for (let i = 1; i < run.length; i++) { const p = run[i - 1], c = run[i]; belt.box([(p[0] + c[0]) / 2, (p[1] + c[1]) / 2 + 0.02, (p[2] + c[2]) / 2], [Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2]) / 2 + 0.02, 0.016, 0.068], 0.012,
    { rot: [0, -Math.atan2(c[2] - p[2], c[0] - p[0]) * 57.3, Math.atan2(c[1] - p[1], Math.hypot(c[0] - p[0], c[2] - p[2])) * 57.3] }); }
  const buckle = k.part('buckle', { mat: 'gold', color: GOLD, rough: 0.38, metal: 1, smooth: 0.008, cell: 0.008, tris: 1300 });
  const R = [24, -26, -14], at = [0.02, 0.475, 0.49];
  buckle.box(at, [0.125, 0.018, 0.10], 0.015, { rot: R }).box(at, [0.082, 0.05, 0.058], 0.01, { rot: R, op: 'sub' }).capsule([at[0] - 0.10, at[1] + 0.035, at[2] - 0.04], [at[0] + 0.09, at[1] + 0.005, at[2] + 0.05], 0.012);
} };
