// His hat, lying where he was. Origin = middle of the brim, brim down, the tip slumped to its left.
const RED = '#9E1420', DARK = '#5A0A12', FUR = '#D9D6CC';

export default { rig: 'static', cell: 0.011, tris: 11000, aoScale: 0.18, build(k) {
  const { fbm, ridged, smoothstep } = k;
  const mix = (p, q, t) => [0, 1, 2].map((i) => p[i] + (q[i] - p[i]) * t), C = k.toLinear;

  const cap = k.part('cap', { mat: 'coat', color: RED, rough: 0.92, smooth: 0.05, cell: 0.010, tris: 5000 });
  cap.path([[0, 0.05, 0], [0.01, 0.22, -0.02], [0.08, 0.40, -0.05], [0.24, 0.49, -0.05], [0.42, 0.42, 0.00], [0.55, 0.26, 0.06], [0.60, 0.14, 0.09]], [0.345, 0.315, 0.240, 0.165, 0.110, 0.072, 0.050], { steps: 8 });
  cap.ellipsoid([0, -0.16, 0], [0.32, 0.30, 0.32], { op: 'sub', smooth: 0.02, color: '#2A0C10' }).box([0, -0.62, 0], [1, 0.62, 1], 0.01, { op: 'sub', smooth: 0.01, color: '#2A0C10' });
  cap.displace((x, y, z) => {
    const a = Math.atan2(z, x - y * 0.4);
    return -0.030 * (ridged(x * 3.4, y * 8.5 + x * 2, z * 3.4, 3) - 0.62) * 1.5 - 0.012 * Math.sin(a * 7 + y * 9) * smoothstep(0.05, 0.3, y) + 0.006 * fbm(x * 22, y * 22, z * 22, 2);
  }, 0.05);
  cap.paint((x, y, z, a, { n, ao }) => {
    let c = mix(a.color, C(DARK), (1 - smoothstep(0.35, 0.9, ao)) * 0.8);
    c = mix(c, C('#1B100F'), smoothstep(0.1, 0.5, fbm(x * 5, y * 5, z * 5 + 3, 3) + 0.1) * 0.4);
    c = mix(c, C('#A9B8D0'), smoothstep(0.72, 0.98, n[1]) * smoothstep(0.0, 0.25, fbm(x * 9, 4, z * 9, 3) + 0.03) * 0.8);
    a.color = c; return a;
  });

  const fur = k.part('fur', { mat: 'fur', color: FUR, rough: 1, smooth: 0.05, cell: 0.0105, tris: 6000 });
  fur.torus([0, 0.075, 0], 0.345, 0.098, { squash: 0.95 });
  fur.sphere([0.635, 0.105, 0.115], 0.105);
  fur.displace((x, y, z) => -0.042 * ridged(x * 19, y * 15 + 2 * fbm(x * 5, y * 5, z * 5, 2), z * 19, 3) + 0.028 + 0.012 * fbm(x * 50, y * 50, z * 50, 2), 0.05);
  fur.paint((x, y, z, a, { ao }) => {
    let c = mix(C('#7F7970'), a.color, smoothstep(0.35, 0.95, ao));
    c = mix(c, C('#5B4A40'), smoothstep(0.15, 0.45, fbm(x * 4, y * 4 + 7, z * 4, 3)) * 0.45);
    a.color = c; return a;
  });
} };
