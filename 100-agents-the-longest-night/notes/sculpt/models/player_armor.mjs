// Armor of the player knight: addArmor(kit, J) adds plates to a sculpt kit. J = {bone: [x,y,z]} rest joints.
// Idea: a pilgrim-knight who has walked a long way. Plain dark steel, thin old-gold rims, one BIG layered left shoulder
// (the side he turns to the enemy), a light right one (sword arm). Every plate is a solid volume that pokes into the body and
// is rigid to ONE bone; the overlap of the plates gives the steps.
import { cappedCone, ellipsoid } from '../kit.mjs';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b, t = 1) => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t], norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// half space: negative side is kept. n points to what gets cut away
const plane = (p, n) => { n = norm(n); const k = dot(p, n); return (x, y, z) => x * n[0] + y * n[1] + z * n[2] - k; };
const inv = (f) => (x, y, z) => -f(x, y, z);
const plate = (A, ...cuts) => (x, y, z) => { let d = A(x, y, z); for (let i = 0; i < cuts.length; i++) { const c = cuts[i](x, y, z); if (c > d) d = c; } return d; };
// a rolled rim along the line where surface A meets the cut C
const rim = (A, C, r, ...others) => (x, y, z) => { const a = A(x, y, z), c = C(x, y, z); let d = Math.sqrt(a * a + c * c) - r; for (let i = 0; i < others.length; i++) { const o = others[i](x, y, z) - r * .4; if (o > d) d = o; } return d; };
const box3 = (c, r) => [c.map((v, i) => v - (r[i] ?? r)), c.map((v, i) => v + (r[i] ?? r))];
// local frame: columns u,v,w at c; f gets local coordinates
const frame = (c, u, v, w, f) => (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; return f(x * u[0] + y * u[1] + z * u[2], x * v[0] + y * v[1] + z * v[2], x * w[0] + y * w[1] + z * w[2]); };

// torso as a tapered ellipse: [y, half width, half depth, centre z]
const T = [[.80, .193, .154, .0], [.90, .175, .140, .0], [.985, .157, .125, .0], [1.06, .138, .108, .002], [1.16, .141, .106, .002], [1.27, .156, .114, .002], [1.36, .164, .107, -.004], [1.42, .134, .094, -.005], [1.48, .086, .078, -.003], [1.56, .070, .072, .002]];
const torsoAt = (y) => { let i = 0; while (i < T.length - 2 && y > T[i + 1][0]) i++; const a = T[i], b = T[i + 1], t = ss(0, 1, Math.min(1, Math.max(0, (y - a[0]) / (b[0] - a[0])))); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t]; };
export const torso = (off = 0) => (x, y, z) => { const [w, d, c] = torsoAt(y), W = w + off, D = d + off; const q = Math.hypot(x / W, (z - c) / D); return (q - 1) * Math.min(W, D) * .96; };

export const STEEL = { mat: 'steel', color: '#5C6577', rough: .42, metal: .95, smooth: 0, tris: 11500 };
export const DARK = { mat: 'steel', color: '#434B5A', rough: .5, metal: .95, smooth: 0, tris: 5200 };
export const GOLD = { mat: 'gold', color: '#A67C3A', rough: .4, metal: 1, smooth: 0, tris: 8500 };
export const HIDE = { mat: 'leather', color: '#33261E', rough: .55, metal: 0, smooth: .004, tris: 4500 };

export function addArmor(kit, J, opt = {}) {
  const has = (...n) => n.find((k) => J[k]) || n[0];
  const B = { arm: has('upperArmL', 'armL'), fore: has('foreArmL', 'foreL'), hand: 'handL', thigh: 'thighL', shin: 'shinL', foot: 'footL', toe: 'toeL' };
  const R = (n) => n.replace(/L$/, 'R');
  const steel = kit.part('armorSteel', { ...STEEL, ...opt.steel }), dark = kit.part('armorDark', { ...DARK, ...opt.dark });
  const gold = kit.part('armorGold', { ...GOLD, ...opt.gold }), hide = kit.part('armorHide', { ...HIDE, ...opt.hide });
  const put = (part, f, c, r, bone, mirror = false, o = {}) => part.sdf(f, ...box3(c, r), { bone, mirror, ...o });

  /* breastplate: keeled, wasp waist, V-shaped lower edge */
  const base = torso(.016);
  const chest = (x, y, z) => base(x, y, z) - (z > 0 ? .020 * Math.exp(-Math.abs(x) / .038) * ss(1.10, 1.24, y) + .012 * Math.exp(-(((x / .11) ** 2) + ((y - 1.29) / .075) ** 2)) : 0);
  const neck = inv(ellipsoid([0, 1.485, .055], [.100, .086, .115])), armhole = (x, y, z) => .088 - Math.hypot(Math.abs(x) - .224, (y - 1.375) * .82, z * .55);
  const backCut = (x, y, z) => -z - .012, low = (x, y, z) => (1.128 + .30 * Math.min(Math.abs(x), .13) - .012 - y) * .92;
  const lid = (x, y, z) => y - 1.452;
  put(steel, plate(chest, neck, armhole, backCut, low, lid), [0, 1.28, .07], [.21, .19, .13], 'chest');
  put(gold, rim(chest, neck, .0052, armhole, backCut, low, lid), [0, 1.40, .09], [.15, .08, .1], 'chest');
  put(gold, rim(chest, low, .0045, neck, armhole, backCut), [0, 1.15, .07], [.21, .07, .12], 'chest');
  put(gold, rim(chest, armhole, .0042, neck, backCut, low, (x, y, z) => y - 1.40), [0, 1.33, .07], [.21, .12, .12], 'chest');
  // two flutes on each side fan out from the waist
  for (const k of [.32, .62]) put(dark, (x, y, z) => { const w = .020 + k * (y - 1.12) * .95; const d = Math.abs(chest(x, y, z)) - .0062, l = Math.abs(Math.abs(x) - w) - .0055; return Math.max(d, l, y - 1.355, 1.165 - y + k * .05, -z); }, [0, 1.26, .1], [.17, .12, .1], 'chest');
  /* gorget: only in front, the fur collar and cape own the back */
  const gor = cappedCone([0, 1.405, .006], [0, 1.492, .012], .108, .080, .004), gc = plane([0, 0, .010], [0, 0, -1]);
  put(dark, plate(gor, gc), [0, 1.45, .05], [.13, .06, .08], 'chest');

  /* fauld: overlapping hoops, front and sides */
  const hoop = (y0, y1, off, bone) => { const A = (x, y, z) => torso(off + (y1 - y) * .22)(x, y, z), lo = (x, y, z) => y0 - .010 * (1 - Math.min(1, Math.abs(x) / .12)) - y, hi = (x, y, z) => y - y1, bk = (x, y, z) => -z - .045;
    put(steel, plate(A, lo, hi, bk), [0, (y0 + y1) / 2, .04], [.22, .06, .15], bone); put(gold, rim(A, lo, .0048, hi, bk), [0, (y0 + y1) / 2, .04], [.22, .06, .15], bone); };
  hoop(1.082, 1.135, .012, 'spine'); hoop(1.026, 1.090, .017, 'spine');

  /* belt, buckle, hanging tongue, pouch on the right (lantern and flask live on the left) */
  const beltA = torso(.030), beltT = (x, y, z) => Math.abs(y - .985 + x * .06) - .019;
  put(hide, plate(beltA, beltT), [0, .985, 0], [.21, .04, .17], 'hips');
  put(gold, (x, y, z) => { const a = Math.max(Math.abs(x) - .026, Math.abs(y - .985) - .026), b = Math.max(Math.abs(x) - .016, Math.abs(y - .985) - .016); return Math.max(a, -b, Math.abs(z - .157) - .007); }, [0, .985, .157], [.03, .03, .012], 'hips');
  put(gold, (x, y, z) => Math.max(Math.abs(x) - .0035, Math.abs(y - .985) - .02, Math.abs(z - .161) - .005), [0, .985, .16], [.01, .03, .012], 'hips');
  hide.box([.030, .905, .160], [.014, .075, .005], .003, { bone: 'hips', rot: [-8, 0, 4] });

  /* baldric: right shoulder to left hip, over the breastplate */
  { const n = norm([.62, .78, 0]), c = [.0, 1.27, 0], A = (x, y, z) => chest(x, y, z) - .0075, w = (x, y, z) => Math.abs((x - c[0]) * n[0] + (y - c[1]) * n[1]) - .017;
    put(hide, plate(A, w, backCut, (x, y, z) => 1.135 - y, (x, y, z) => y - 1.415, armhole), [0, 1.27, .08], [.2, .15, .13], 'chest');
    const q = [-.052, 1.311], u = [n[1], -n[0]]; // brass buckle on the strap
    put(gold, (x, y, z) => { const a = (x - q[0]) * u[0] + (y - q[1]) * u[1], b = (x - q[0]) * n[0] + (y - q[1]) * n[1]; const o = Math.max(Math.abs(a) - .015, Math.abs(b) - .024), i = Math.max(Math.abs(a) - .008, Math.abs(b) - .017); return Math.max(o, -i, chest(x, y, z) - .0125, .002 - chest(x, y, z), -z); }, [q[0], q[1], .12], [.035, .035, .06], 'chest'); }

  /* shoulders */
  const S = J[B.arm], E = J[B.fore], W = J.handL, ax = norm(sub(E, S)), out = norm(cross([0, 0, 1], ax)).map((v) => v); if (out[0] < 0) out.forEach((v, i) => { out[i] = -v; });
  const at = (s, o = 0, f = 0) => add(add(S, ax, s), out, o).map((v, i) => v + (i === 2 ? f : 0));
  const cup = (s0, s1, r0, r1, wrap) => { const a = at(s0), b = at(s1); return [plate(cappedCone(a, b, r0, r1, .002), plane(at(0, -wrap), out.map((v) => -v))), cappedCone(a, b, r0, r1, .002), b, r1]; };
  const ring = (c, a, Rr, r) => (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; const u = x * a[0] + y * a[1] + z * a[2], q = Math.sqrt(Math.max(0, x * x + y * y + z * z - u * u)) - Rr; return Math.sqrt(q * q + u * u) - r; };
  const lames = (list, side, wrap) => list.forEach(([s0, s1, r0, r1, bone, col], i) => {
    const [f, , b, r] = cup(s0, s1, r0, r1, wrap), M = side < 0 ? (g) => (x, y, z) => g(-x, y, z) : (g) => g, mid = at((s0 + s1) / 2); mid[0] *= side; const cut = plane(at(0, -wrap), out.map((v) => -v));
    put(col || steel, M(f), mid, r1 + .035, side < 0 ? R(bone) : bone); put(gold, M(plate(ring(b, ax, r - .0005, .0050), cut)), mid, r1 + .04, side < 0 ? R(bone) : bone);
  });
  // left: big domed cop with a standing guard, three lames under it
  { const c = at(-.004, .006), cop = ellipsoid(c, [.112, .104, .118], [0, 0, -50]), cut = plane(at(.050), ax), inn = plane([.092, 1.43, 0], [-1, .15, 0]);
    const keel = (x, y, z) => cop(x, y, z) - .010 * Math.exp(-Math.abs(z - c[2]) / .016);
    put(steel, plate(keel, cut, inn), c, .15, 'clavL'); put(gold, rim(keel, cut, .0050, inn), c, .15, 'clavL');
    // eight-pointed star, the only ornament
    const fc = at(.0, .104), star = frame(fc, [0, 0, 1], ax, out, (a, b, d) => { const r = Math.hypot(a, b), t = Math.atan2(b, a), k2 = Math.pow(1 - Math.abs(((t / (Math.PI / 4)) % 1 + 1.5) % 1 - .5) * 2, 1.8), long = (Math.round(t / (Math.PI / 4)) & 1) ? .027 : .046; return Math.max(r - (.011 + (long - .011) * k2), Math.abs(d) - .014 + r * .15) * .5; });
    put(gold, star, fc, .055, 'clavL'); }
  lames([[.028, .084, .088, .101, B.arm], [.062, .116, .080, .092, B.arm], [.096, .146, .071, .082, B.arm]], 1, .030);
  // right: only a small hardened-leather cap with a steel boss, the sword arm stays free
  { const c = at(.014, .004), C = [-c[0], c[1], c[2]], cop = ellipsoid(C, [.098, .084, .096], [0, 0, 50]), cut0 = plane(at(.056), ax), cut = (x, y, z) => cut0(-x, y, z), inn = plane([-.125, 1.43, 0], [1, .15, 0]);
    put(hide, plate(cop, cut, inn), C, .11, B.arm.replace(/L$/, 'R'), false, { color: '#2A211C' }); put(dark, rim(cop, cut, .0052, inn), C, .11, B.arm.replace(/L$/, 'R'));
    const f = at(.006, .086), F2 = [-f[0], f[1], f[2]], o2 = [-out[0], out[1], out[2]], a2 = [-ax[0], ax[1], ax[2]];
    put(steel, frame(F2, [0, 0, 1], a2, o2, (a, d, o) => (Math.hypot(a / .034, d / .034, o / .012) - 1) * .012), F2, .045, B.arm.replace(/L$/, 'R')); }

  /* elbow, vambrace, gauntlet */
  const b = norm(sub(W, E)), n = norm(cross([0, 0, 1], b)); if (n[0] < 0) n.forEach((v, i) => { n[i] = -v; }); const side = norm(cross(b, n)), fa = (s, o = 0, f = 0) => add(add(add(E, b, s), n, o), side, f);
  const L = Math.hypot(...sub(W, E));
  const ec = add(E, [.010, .004, -.016]); put(steel, (x, y, z) => ellipsoid(ec, [.054, .054, .056])(x, y, z) - .006 * Math.exp(-Math.abs(z - ec[2]) / .012), ec, .075, B.fore, true);
  { const fc = add(ec, n, .036), fan = frame(fc, b, side, n, (a, s, d) => { const r = Math.hypot(a * 1.15, s), t = Math.atan2(s, a); return Math.max(r - .050 + .004 * Math.cos(t * 7), Math.abs(d + r * r * 3.2) - .0042) * .8; }); put(steel, fan, fc, .065, B.fore, true);
    put(gold, frame(fc, b, side, n, (a, s, d) => Math.hypot(a, s, d * .9) - .0105), fc, .02, B.fore, true); }
  { const a0 = fa(.050), a1 = fa(L - .050), V = cappedCone(a0, a1, .0535, .0425, .003), ridge = (x, y, z) => { const p = [x - E[0], y - E[1], z - E[2]], s = dot(p, side); return V(x, y, z) - (dot(p, n) > 0 ? .0075 * Math.exp(-Math.abs(s) / .011) : 0); };
    const m = fa(L * .5); put(steel, ridge, m, [.10, .12, .08], B.fore, true); put(gold, ring(a0, b, .0530, .0040), a0, .065, B.fore, true);
    put(hide, ring(fa(L * .40), b, .0500, .0062), fa(L * .40), .065, B.fore, true); put(hide, ring(fa(L * .62), b, .0470, .0058), fa(L * .62), .06, B.fore, true);
    const c0 = fa(L - .082), c1 = fa(L + .006); put(dark, cappedCone(c0, c1, .0620, .0415, .003), fa(L - .04), .085, B.fore, true); put(gold, ring(c0, b, .0612, .0040), c0, .075, B.fore, true); }
  { const h = (s, o, f) => add(add(add(W, b, s), n, o), side, f); // back of the hand and knuckles
    const hp = frame(h(.046, .010, 0), b, n, side, (a, o, s) => Math.max((Math.hypot(a / .050, o / .0335, s / .0440) - 1) * .032, -o - .002)); put(steel, hp, h(.046, .02, 0), .060, 'handL', true);
    const h2 = frame(h(.088, .008, 0), b, n, side, (a, o, s) => Math.max((Math.hypot(a / .026, o / .0320, s / .0460) - 1) * .024, -o - .004)); put(dark, h2, h(.088, .02, 0), .055, 'handL', true);
    for (let i = 0; i < 4; i++) gold.sphere(h(.082, .0385 - Math.abs(i - 1.5) * .0035, (i - 1.5) * .0205), .0068, { bone: 'handL', mirror: true }); }

  /* tassets: one plate in front of each thigh, moves with it */
  { const TH = J.thighL, c = [TH[0] + .040, TH[1] - .085, .122], w = norm([.60, .16, .78]), u = norm([.78, 0, -.60]), v = norm(cross(w, u));
    const sh = (a, d, o) => { const k = -(a - .02) * .12, half = .066 + k; return Math.max(Math.abs(d) - half, a - .078, -a - .092 - .02 * (1 - (d / .07) ** 2), Math.abs(o + d * d * 2.4 - .006 * Math.exp(-Math.abs(d) / .012)) - .0055); };
    const f = frame(c, v, u, w, sh); put(steel, f, c, .12, B.thigh, true);
    put(gold, frame(c, v, u, w, (a, d, o) => { const e = -a - .092 - .02 * (1 - (d / .07) ** 2); return Math.max(Math.hypot(e, o + d * d * 2.4) - .0062, Math.abs(d) - .078); }), c, .125, B.thigh, true);
    put(hide, frame(add(c, v, .085), v, u, w, (a, d, o) => Math.max(Math.abs(Math.abs(d) - .034) - .009, Math.abs(a) - .035, Math.abs(o + .004) - .005)), add(c, v, .085), .065, B.thigh, true); }

  /* knee, greave, sabaton */
  const K = J.shinL, F = J.footL, TO = J.toeL;
  { const kc = add(K, [0, .006, .034]), cop = ellipsoid(kc, [.058, .064, .050]); put(steel, (x, y, z) => cop(x, y, z) - .010 * Math.exp(-Math.abs(x - kc[0]) / .012), kc, .085, B.shin, true);
    for (const [dy, r] of [[.058, .058], [-.056, .059]]) { const c = add(kc, [0, dy, -.014]); put(dark, plate(ellipsoid(c, [r, .034, .050]), plane([0, 0, K[2] - .012], [0, 0, -1])), c, .075, dy > 0 ? B.shin : B.shin, true); put(gold, (x, y, z) => { const q = Math.hypot((x - c[0]) / r, (z - c[2]) / .050); return Math.max(Math.hypot((q - 1) * .05, y - c[1] - (dy > 0 ? .004 : -.004)) - .0034, K[2] - .012 - z); }, c, .075, B.shin, true); }
    const wc = add(K, [.052, .004, .004]); put(steel, (x, y, z) => { const p = y - wc[1], q = z - wc[2], r = Math.hypot(p, q * .92), t = Math.atan2(p, q); return Math.max(r - .052 + .005 * Math.cos(t * 5), Math.abs(x - wc[0] + r * r * 3.5) - .0048) * .8; }, wc, .068, B.shin, true); }
  { const a = [K[0] + .001, K[1] - .062, K[2] - .002], c = [F[0], F[1] + .040, F[2] + .004], d = norm(sub(c, a)), LL = Math.hypot(...sub(c, a));
    const G = (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2], s = px * d[0] + py * d[1] + pz * d[2], t = Math.min(1, Math.max(0, s / LL)), r = .0665 - .0065 * t + .0040 * Math.sin(Math.PI * Math.min(1, t * 1.5)); const qx = px - s * d[0], qz = pz - s * d[2]; return Math.hypot(qx, qz * .94) - r - (qz > 0 ? .012 * Math.exp(-Math.abs(qx) / .011) : 0); };
    const top = plane(a, d.map((v) => -v)), bot = plane(c, d), bk = (x, y, z) => -(z - (a[2] - .020)); const m = a.map((v, i) => (v + c[i]) / 2);
    put(steel, plate(G, top, bot, bk), m, [.090, .20, .10], B.shin, true); put(gold, rim(G, top, .0040, bk), a, .085, B.shin, true); put(gold, rim(G, bot, .0044, bk), c, .080, B.shin, true);
    for (const t of [.28, .68]) { const p = a.map((v, i) => v + (c[i] - v) * t); put(hide, (x, y, z) => Math.max(Math.abs(y - p[1]) - .0095, G(x, y, z) - .0035, z - (a[2] - .012)), [p[0], p[1], p[2] - .03], [.08, .02, .06], B.shin, true); } }
  { const A = [F[0], .102, F[2] + .010], Z = [TO[0], .050, TO[2] - .008], u = sub(Z, A), p = (t) => add(A, u, t), sole = (x, y, z) => .024 - y;
    // lobster tail over the boot; the last lame follows the toes
    const seg = (t0, t1, r0, r1, bone, col) => { const a = p(t0), c = p(t1); put(col, plate(cappedCone(a, c, r0, r1, .002), sole), a.map((v, i) => (v + c[i]) / 2), .085, bone, true); };
    seg(.10, .46, .0600, .0545, B.foot, steel); seg(.40, .74, .0580, .0520, B.foot, dark); seg(.68, 1.02, .0560, .0500, B.foot, steel);
    const tc = [TO[0], .036, TO[2] + .026]; put(dark, plate(ellipsoid(tc, [.0530, .0440, .0720]), sole, plane([0, 0, TO[2] - .014], [0, 0, -1])), tc, .085, B.toe, true); }
  return { steel, dark, gold, hide };
}
