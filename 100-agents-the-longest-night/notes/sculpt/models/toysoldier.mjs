// The colossal toy soldier in the east. One unit here = 5 m in the game. Faces +Z, feet at y 0, snow line at about y .72.
const WOOD = '#4a3a2e', RAW = '#6b5644';
export default { rig: 'static', cell: 0.02, tris: 15000, build(k) {
  const flake = (base, amount = 0.1) => (x, y, z) => {                       // old paint: broad patches gone, a pale edge round every patch
    const n = k.fbm(x * 4.2, y * 2.4, z * 4.2) + 0.45 * k.fbm(x * 15, y * 7, z * 15);
    return n > amount + 0.045 ? WOOD : n > amount ? RAW : typeof base === 'function' ? base(x, y, z) : base;
  };
  const grain = (a = 0.006) => (x, y, z) => a * (k.ridged(x * 7, y * 0.9, z * 7) - 0.6) + a * 0.7 * k.fbm(x * 22, y * 4, z * 22);
  const O = (o) => ({ mat: 'wood', rough: 0.88, smooth: 0.02, ...o });

  const coat = k.part('coat', O({ color: flake('#5b2320', 0.16), smooth: 0.03 }));
  coat.cone([0, 1.18, 0], [0, 1.93, 0], 0.335, 0.435, 0.07).ellipsoid([0, 1.93, 0], [0.5, 0.17, 0.35]).cone([0, 0.86, 0], [0, 1.24, 0], 0.49, 0.35, 0.03);
  coat.box([0, 0.98, 0.46], [0.018, 0.16, 0.1], 0.004, { op: 'sub' });                      // slit of the tails
  coat.cylinder([0.565, 1.89, 0], [0.63, 1.40, 0.03], 0.13, 0.04).sphere([0.635, 1.38, 0.03], 0.125).cylinder([0.635, 1.37, 0.03], [0.62, 0.98, 0.13], 0.115, 0.03);
  coat.cylinder([-0.565, 1.89, 0], [-0.605, 1.58, 0.01], 0.13, 0.03);
  coat.box([-0.70, 1.555, 0.05], [0.12, 0.07, 0.2], 0, { op: 'sub', rot: [0, 0, 38] }).box([-0.54, 1.545, -0.08], [0.1, 0.06, 0.1], 0, { op: 'sub', rot: [22, 0, -30] });
  coat.displace(grain(0.007), 0.02);

  const raw = k.part('raw wood', O({ color: RAW, rough: 0.95 }));                           // what is inside a broken arm
  raw.cylinder([-0.592, 1.68, 0.005], [-0.617, 1.475, 0.012], 0.05, 0.004).box([-0.63, 1.50, 0.02], [0.03, 0.05, 0.05], 0, { op: 'sub', rot: [0, 20, 40] }).displace(grain(0.012), 0.03);

  const legs = k.part('legs', O({ color: flake('#232b3d', 0.14), cell: 0.03 }));
  legs.cylinder([0.2, 1.0, 0], [0.22, 0.25, 0.02], 0.175, 0.03).cylinder([-0.2, 1.0, 0], [-0.23, 0.25, -0.01], 0.175, 0.03).displace(grain(0.006), 0.02);

  const brass = k.part('brass', { mat: 'brass', color: '#8a6a34', rough: 0.5, metal: 1, smooth: 0.012, cell: 0.014 });
  for (const s of [1, -1]) {
    brass.ellipsoid([s * 0.535, 2.0, 0], [0.19, 0.055, 0.19]);
    for (let i = 0; i < 11; i++) { const a = i / 11 * Math.PI * 2, x = s * 0.545 + Math.cos(a) * 0.175, z = Math.sin(a) * 0.175; if (s * Math.cos(a) > -0.75) brass.capsule([x, 1.985, z], [x + Math.cos(a) * 0.02, 1.86 - 0.03 * k.noise(i * 3.1, s, 2), z + Math.sin(a) * 0.02], 0.022, 0.014); }
    for (let i = 0; i < 4; i++) brass.sphere([s * 0.1, 1.36 + i * 0.155, 0.372 + i * 0.022], 0.032);
  }
  brass.box([0, 1.215, 0.36], [0.085, 0.062, 0.022], 0.012).box([0, 1.215, 0.385], [0.045, 0.03, 0.03], 0.004, { op: 'sub' });
  brass.torus([0, 2.80, 0], 0.362, 0.026).torus([0, 3.40, 0], 0.425, 0.024).torus([0.622, 1.02, 0.12], 0.118, 0.022, { rot: [14, 0, 0] });
  brass.ellipsoid([0, 3.10, 0.405], [0.075, 0.075, 0.03]);
  for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, r = i % 2 ? 0.135 : 0.185; brass.capsule([Math.cos(a) * 0.05, 3.10 + Math.sin(a) * 0.05, 0.402], [Math.cos(a) * r, 3.10 + Math.sin(a) * r, 0.398 - Math.abs(Math.cos(a)) * 0.03], 0.02, 0.007); }
  brass.path([[0.37, 3.30, 0.17], [0.2, 3.02, 0.36], [0, 2.93, 0.425], [-0.2, 3.02, 0.36], [-0.37, 3.30, 0.17]], 0.016);
  brass.path([[0.37, 3.30, 0.17], [0.22, 2.94, 0.33], [0.02, 2.86, 0.40], [-0.2, 2.95, 0.34], [-0.37, 3.30, 0.17]], 0.013);

  const belts = k.part('belts', O({ color: flake('#8d8674', 0.2), rough: 0.8, cell: 0.016 }));
  const onChest = (x, y, lift = 0.008) => { const r = 0.335 + (y - 1.18) / 0.75 * 0.10 + lift; return [x, y, Math.sqrt(Math.max(0.01, r * r - x * x))]; };
  for (const s of [1, -1]) belts.path([[s * 0.30, 2.05, 0.18], onChest(s * 0.27, 1.90), onChest(s * 0.14, 1.70, 0.012), onChest(-s * 0.02, 1.52, 0.014), onChest(-s * 0.18, 1.36, 0.012), onChest(-s * 0.29, 1.24)], 0.034);
  belts.cone([0, 1.155, 0], [0, 1.275, 0], 0.362, 0.372, 0.015, { color: '#1d1a1a' });

  const cheeks = (x, y, z) => { const d = Math.hypot(Math.abs(x) - 0.215, y - 2.40, (z - 0.25) * 0.7); return d < 0.075 ? '#74332c' : '#a39a86'; };
  const head = k.part('head', O({ color: flake(cheeks, 0.17), smooth: 0.025, cell: 0.016 }));
  head.cylinder([0, 2.10, 0], [0, 2.80, 0], 0.335, 0.09).cylinder([0, 1.98, 0], [0, 2.16, 0], 0.2, 0.03);
  head.ellipsoid([0, 2.475, 0.365], [0.058, 0.10, 0.085]).sphere([0, 2.425, 0.41], 0.058);
  head.ellipsoid([0.135, 2.56, 0.335], [0.088, 0.07, 0.075], { op: 'sub', mirror: true });
  head.box([0, 2.19, 0.31], [0.142, 0.112, 0.17], 0.01, { op: 'sub' });                    // the mouth is a box, as in every nutcracker
  head.path([[0.10, 2.80, 0.33], [0.16, 2.66, 0.31], [0.12, 2.52, 0.33], [0.21, 2.40, 0.27], [0.19, 2.24, 0.29]], [0.012, 0.018, 0.012, 0.016, 0.006], { op: 'sub' });   // a crack right down the face
  head.displace(grain(0.004), 0.015);

  const eyes = k.part('eyes', O({ color: (x, y, z) => (Math.hypot(Math.abs(x) - 0.13, y - 2.553) < 0.027 && z > 0.3 ? '#101014' : '#b9b19c'), rough: 0.35, cell: 0.012, glow: (x, y, z) => (Math.hypot(Math.abs(x) - 0.13, y - 2.553) < 0.03 && z > 0.3 ? 1 : 0) }));
  eyes.sphere([0.135, 2.556, 0.292], 0.064, { mirror: true });

  const dark = k.part('hair', O({ color: flake('#19191d', 0.22), cell: 0.014 }));
  dark.path([[0.055, 2.625, 0.335], [0.14, 2.69, 0.325], [0.235, 2.67, 0.255]], [0.03, 0.036, 0.014], { mirror: true });
  dark.path([[0.01, 2.375, 0.375], [0.10, 2.345, 0.365], [0.20, 2.36, 0.305], [0.285, 2.44, 0.215]], [0.036, 0.05, 0.036, 0.01], { mirror: true });
  const white = k.part('locks', O({ color: flake('#8f8a7e', 0.25), cell: 0.022 }));
  for (let i = 0; i < 9; i++) { const a = Math.PI * (0.98 + i / 8 * 1.04) , x = Math.cos(a) * 0.335, z = Math.sin(a) * 0.335; white.path([[x, 2.70, z], [x * 1.08, 2.45, z * 1.08], [x * 1.12, 2.22, z * 1.12], [x * 1.22, 2.12, z * 1.22]], [0.06, 0.075, 0.07, 0.03]); }

  const teeth = k.part('teeth', O({ color: '#aaa38f', rough: 0.55, cell: 0.012, smooth: 0.002 }));
  for (let i = -3; i <= 2; i++) teeth.box([(i + 0.5) * 0.044, 2.275 + 0.004 * k.noise(i * 7, 1, 1), 0.325 - Math.abs(i + 0.5) * 0.006], [0.0195, 0.036, 0.02], 0.006);

  const hat = k.part('hat', O({ color: flake('#1b1c23', 0.13), smooth: 0.02 }));
  hat.cone([0, 2.77, 0], [0, 3.42, 0], 0.352, 0.42, 0.035).ellipsoid([0, 2.775, 0.215], [0.33, 0.03, 0.27]).sphere([0.46, 3.38, 0.14], 0.17, { op: 'sub' }).sphere([0.36, 3.50, 0.30], 0.13, { op: 'sub' });
  hat.displace(grain(0.006), 0.02);
  const plume = k.part('plume', O({ color: '#4a1c1e', rough: 1, smooth: 0.02 }));
  plume.path([[-0.06, 3.40, 0.31], [-0.07, 3.58, 0.34], [-0.03, 3.74, 0.30], [0.07, 3.83, 0.21]], [0.045, 0.075, 0.07, 0.02]).displace((x, y, z) => 0.03 * (k.ridged(x * 16, y * 5, z * 16) - 0.6), 0.05);

  const glove = k.part('gloves', O({ color: flake('#9a927f', 0.17), smooth: 0.025, cell: 0.016 }));
  glove.ellipsoid([0.618, 0.86, 0.155], [0.1, 0.135, 0.105]).capsule([0.56, 0.88, 0.24], [0.565, 0.79, 0.275], 0.034, 0.03);
  // the arm he lost reaches out of the snow in front of him
  coat.cylinder([-0.98, 0.52, 0.86], [-0.86, 1.00, 0.98], 0.115, 0.03); brass.torus([-0.857, 1.015, 0.985], 0.118, 0.022, { rot: [14, 0, -14] });
  glove.ellipsoid([-0.835, 1.14, 1.005], [0.105, 0.12, 0.055]);
  [[-0.915, 1.22, 1.01, -0.965, 1.40, 1.055], [-0.86, 1.25, 1.015, -0.875, 1.46, 1.06], [-0.80, 1.25, 1.015, -0.785, 1.44, 1.065], [-0.75, 1.21, 1.01, -0.705, 1.36, 1.06]].forEach(([a, b, c, d, e, f]) => glove.capsule([a, b, c], [(a + d) / 2, (b + e) / 2, c + 0.01], 0.033, 0.031).capsule([(a + d) / 2, (b + e) / 2, c + 0.01], [d, e, f], 0.031, 0.024));
  glove.capsule([-0.74, 1.10, 1.02], [-0.655, 1.17, 1.07], 0.035, 0.028);

  // the jaw: its own piece, turns round (0, 2.17, 0)
  const jaw = k.part('jaw', O({ color: (x, y, z) => (y < 2.035 || z > 0.345 && y < 2.06 ? flake('#a7a193', 0.24)(x, y, z) : flake('#8f8672', 0.2)(x, y, z)), cell: 0.013, smooth: 0.012, noAO: true }));
  jaw.box([0, 2.085, 0.225], [0.128, 0.052, 0.125], 0.012);
  for (let i = -3; i <= 2; i++) jaw.box([(i + 0.5) * 0.041, 2.15 + 0.004 * k.noise(i * 5, 2, 3), 0.322 - Math.abs(i + 0.5) * 0.006], [0.0185, 0.032, 0.02], 0.006, { smooth: 0.003 });
  jaw.ellipsoid([0, 1.955, 0.355], [0.13, 0.15, 0.06]).path([[0, 1.95, 0.36], [0, 1.80, 0.41], [0.015, 1.72, 0.43]], [0.075, 0.05, 0.016]);
  jaw.displace((x, y, z) => (y < 2.05 ? 0.014 * (k.ridged(x * 13, y * 2.2, z * 5) - 0.6) : 0), 0.02);
} };
