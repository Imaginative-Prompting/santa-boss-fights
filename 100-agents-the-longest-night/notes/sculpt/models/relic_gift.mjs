// The last present: night-blue cloth with small gold stars, folded by hand, a dried-red ribbon, a tag, one sprig of holly.
// Same parcel as on the victory screen. Origin = middle of its bottom.
const PAPER = '#2A3350', RIBBON = '#6B1F1A', STAR = '#D9A648', LEAF = '#14281F', TAG = '#D8C7A0';

export default { rig: 'static', cell: 0.005, tris: 15000, aoScale: 0.07, build(k) {
  const { fbm, ridged, smoothstep } = k, W = 0.185, H = 0.135, D = 0.165;

  const paper = k.part('paper', { mat: 'plain', color: PAPER, rough: 0.86, smooth: 0.006, cell: 0.0045, tris: 7400 });
  paper.box([0, H, 0], [W, H, D], 0.014);
  // the folded ends: two flaps, one over the other, on the short sides
  for (const s of [-1, 1]) { paper.box([s * W, H * 0.80, 0], [0.004, H * 0.62, D * 0.80], 0.003, { rot: [0, 0, s * 2] }); paper.box([s * (W + 0.003), H * 0.98, 0], [0.004, D * 0.46, D * 0.46], 0.003, { rot: [45, 0, 0] }); }
  paper.box([0, H * 2 + 0.001, 0.045], [W * 0.98, 0.0035, D * 0.60], 0.003, { rot: [1.2, 0, 0] });
  paper.displace((x, y, z) => -0.0055 * (ridged(x * 13 + 2, y * 13, z * 13, 3) - 0.6) + 0.004 * fbm(x * 5, y * 5, z * 5, 2), 0.008);
  paper.paint((x, y, z, a, { ao }) => {
    const mix = (p, q, t) => [0, 1, 2].map((i) => p[i] + (q[i] - p[i]) * t), C = k.toLinear;
    const wear = smoothstep(0.1, 0.5, fbm(x * 16, y * 16, z * 16, 3) + 0.15);
    let c = mix(a.color, C('#3B4668'), wear * 0.5); c = mix(C('#10131F'), c, smoothstep(0.25, 0.8, ao));
    // tiny stamped stars in rows, half rubbed off
    const u = (Math.abs(x) > W - 0.012 ? z : x) / 0.055, v = (y > H * 2 - 0.012 ? z : y) / 0.055, fu = u - Math.round(u), fv = v - Math.round(v), star = Math.abs(fu) + Math.abs(fv) - 0.13 * Math.cos(4 * Math.atan2(fv, fu));
    if (star < 0.19) { c = mix(c, C(STAR), 0.92); a.rough = 0.4; a.metal = 0.6; }
    a.color = c; return a;
  });

  const band = k.part('ribbon', { mat: 'plain', color: RIBBON, rough: 0.46, metal: 0, smooth: 0.004, cell: 0.0042, tris: 6200 });
  band.box([0, H, 0], [W + 0.0045, H + 0.0045, 0.024], 0.004).box([0, H, 0], [0.024, H + 0.0045, D + 0.0045], 0.004);
  // the bow: four loops, two tails, a knot
  const top = H * 2 + 0.008, loop = (ang, len, lift, w) => {
    const c = Math.cos(ang), s = Math.sin(ang), pt = (r, y, off) => [c * r - s * off, top + y, s * r + c * off];
    const ring = [[0.012, 0.006], [len * 0.45, lift * 0.95], [len * 0.86, lift], [len, lift * 0.55], [len * 0.80, lift * 0.16], [0.03, 0.004]];
    for (const o of [-1, -0.5, 0, 0.5, 1]) band.path(ring.map(([r, y]) => pt(r, y, o * w * (0.45 + 0.75 * Math.min(1, r / len)))), 0.0056, { steps: 7, smooth: 0.007 });
  };
  loop(0.35, 0.135, 0.080, 0.021); loop(Math.PI + 0.25, 0.140, 0.074, 0.021); loop(1.75, 0.105, 0.062, 0.018); loop(-1.35, 0.110, 0.060, 0.018);
  for (const [a, l] of [[0.95, 0.165], [2.75, 0.150]]) { const c = Math.cos(a), s = Math.sin(a); for (const o of [-0.013, -0.0065, 0, 0.0065, 0.013]) band.path([[0, top + 0.004, 0], [c * l * 0.5 - s * o, top + 0.020, s * l * 0.5 + c * o], [c * l - s * o * 1.3, top + 0.004, s * l + c * o * 1.3]], 0.0045, { steps: 6, smooth: 0.007 }); }
  band.ellipsoid([0, top + 0.014, 0], [0.026, 0.020, 0.024]);
  band.displace((x, y, z) => 0.0011 * Math.sin((x + z) * 420) * (y > top - 0.004 ? 1 : 0), 0.002);

  const holly = k.part('holly', { mat: 'plain', color: LEAF, rough: 0.42, smooth: 0.004, cell: 0.0045, tris: 2000 });
  const leaf = (ox, oz, ang, L) => holly.sdf((x, y, z) => {
    const c = Math.cos(ang), s = Math.sin(ang), dx = x - ox, dz = z - oz, u = (dx * c + dz * s) / L, v = -dx * s + dz * c, t = Math.min(1, Math.max(0, u));
    const w = L * (0.30 * Math.sin(Math.PI * Math.pow(t, 0.85)) * (0.72 + 0.28 * Math.abs(Math.sin(t * Math.PI * 3.5))) + 0.004), yy = y - (top + 0.030 + 0.030 * Math.sin(t * 2.6) + 0.35 * Math.abs(v));
    const d = Math.max(Math.abs(v) - w, Math.abs(yy) - 0.0035, (Math.abs(u - 0.5) - 0.5) * L); return d * 0.6;
  }, [ox - L * 1.1, top - 0.01, oz - L * 1.1], [ox + L * 1.1, top + 0.13, oz + L * 1.1]);
  leaf(0.004, 0.010, 2.2, 0.092); leaf(-0.004, 0.006, 0.9, 0.084);
  const berry = k.part('berry', { mat: 'plain', color: '#5B2A28', rough: 0.25, smooth: 0.002, cell: 0.0038, tris: 700 });
  berry.sphere([0.012, top + 0.044, 0.016], 0.0125).sphere([-0.012, top + 0.043, 0.020], 0.0118).sphere([0.001, top + 0.050, 0.002], 0.0120);

  const tag = k.part('tag', { mat: 'plain', color: TAG, rough: 0.85, smooth: 0.002, cell: 0.004, tris: 700 });
  tag.box([0.085, H * 1.18, D + 0.016], [0.045, 0.030, 0.0022], 0.002, { rot: [-9, 6, -14] }).capsule([0.045, H * 1.36, D + 0.010], [0.012, H * 2 + 0.004, D * 0.60], 0.0018);
  tag.paint((x, y, z, a) => { const v = (y - H * 1.18) * 1 + (x - 0.085) * 0.25; if (Math.abs(Math.abs(v) - 0.007) < 0.0022 && Math.abs(x - 0.085) < 0.030 && z > D) a.color = '#2A1C10'; return a; });
} };
