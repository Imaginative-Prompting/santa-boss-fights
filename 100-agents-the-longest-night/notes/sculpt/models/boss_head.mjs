// Head, face, teeth and hat of Saint Nicholas. The shapes live in ../boss_head.mjs (head-bone space); here they get bones, colours and budget.
import * as H from '../boss_head.mjs';
export default { rig: 'boss', cell: 0.007, lip: 2.4, tris: 35500, aoScale: 0.22, nweight: 0.7, build(k, B) {
  const [hx, hy, hz] = B.head; const at = (f) => (x, y, z) => f(x - hx, y - hy, z - hz), W = (p) => [p[0] + hx, p[1] + hy, p[2] + hz]; const S = H.S, O = H.O, cm = (x, y, z) => W([x * S, y * S + O[1], z * S + O[2]]);
  const jaw = at(H.jawWeight);
  k.part('skin', { mat: 'skin', rough: 0.55, smooth: 0, cell: 0.0060, tris: 22000, color: '#a87862' })
    .sdf(at(H.skinSdf), cm(-9, -13, -12), cm(9, 14, 15.5), { bone: (x, y, z) => { const w = jaw(x, y, z); return { jaw: w, head: 1 - w }; } })
    .paint((x, y, z, a) => { a.color = H.lin(H.skinColor(x - hx, y - hy, z - hz)); const Y = (y - hy - O[1]) / S, Z = (z - hz - O[2]) / S; const X = (x - hx) / S, m = H.mouthCavityCm(X, Y, Z); if (m < 0.3) { a.ao = Math.max(a.ao, Z > 9.2 ? 0.7 : 0.38); if (m < 0.1) { a.rough = 0.3; return a; } } a.rough = 0.58 - 0.16 * Math.exp(-((Y + 2.5) ** 2) / 9) * (Z > 9 ? 1 : 0); return a; });
  k.part('teeth', { mat: 'bone', rough: 0.35, smooth: 0, cell: 0.0045, tris: 1500, color: '#8f7a55' }).sdf(at(H.teethSdf), cm(-3.4, -8, 4), cm(3.4, -3.4, 10.5), { bone: (x, y) => ((y - hy - O[1]) / S < H.MOUTH_Y - 0.1 ? 'jaw' : 'head') });
  k.part('stumps', { mat: 'antler', rough: 0.72, smooth: 0, cell: 0.0055, tris: 900, color: '#6d5c49' }).sdf(at(H.stumpsSdf), cm(-9.5, 7.2, -1.5), cm(9.5, 14, 4.5), { bone: 'head' })
    .paint((x, y, z, a, { n }) => { const X = Math.abs((x - hx) / S), Z = (z - hz - O[2]) / S; if (n[1] > 0.8) { const r = Math.hypot(X - 6.4, Z - 1.5); a.color = r > 0.85 ? '#54432f' : r > 0.5 ? '#a08c6c' : '#5d1f16'; } a.ao = Math.max(a.ao, 0.75); return a; });
  const red = (x, y, z) => H.lin(H.hatColor(x - hx, y - hy, z - hz)), fur = (x, y, z) => H.lin(H.furColor(x - hx, y - hy, z - hz));
  k.part('hat', { mat: 'velvet', rough: 0.92, smooth: 0, cell: 0.0095, tris: 8000, color: red }).sdf(at(H.hatSdf), cm(-10, 3, -14), cm(16, 27, 11), { bone: at(H.hatWeights) });
  k.part('hatfur', { mat: 'fur', rough: 1, smooth: 0, cell: 0.010, tris: 3000, color: fur }).sdf(at(H.bandSdf), cm(-11.5, 1.0, -14), cm(11.5, 12.5, 12.5), { bone: 'head' }).sdf(at(H.pomSdf), cm(7, 0, -12), cm(18.5, 12.5, 0), { bone: 'hat4' });
} };
