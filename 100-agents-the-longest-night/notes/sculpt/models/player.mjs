// The Hooded Knight. Sculpted with kit.mjs; armour plates come from player_armor.mjs.
// Rebuild assets/player.bin (about 30 s):  node notes/sculpt/build.mjs player --cell 0.0058 --no-png     one part only, quickly:  ONLY=gloves node ... --out some/other.bin
// Bind pose = the rig's A-pose, joints from src/anim/rig.js (ANIM.md section 1). Character faces +Z, LEFT = +X.
let addArmor = null; // the plates; missing file = the knight simply has none yet, a broken file is reported loudly
try { ({ addArmor } = await import('./player_armor.mjs')); } catch (e) { if (e.code !== 'ERR_MODULE_NOT_FOUND') console.warn('player_armor.mjs FAILED:', e.message); }

// joints (left side; right = mirrored). Same numbers as src/anim/rig.js; build.mjs passes the live rig over these.
export const JOINTS = {
  hips: [0, .95, 0], spine: [0, 1.08, -.01], chest: [0, 1.26, -.015], neck: [0, 1.49, 0], head: [0, 1.58, .02],
  clavL: [.06, 1.43, 0], upperArmL: [.19, 1.42, -.01], foreArmL: [.37, 1.20, -.01], handL: [.53, .98, .03], fingersL: [.5707, .924, .0402],
  thighL: [.10, .92, 0], shinL: [.115, .50, .01], footL: [.12, .09, -.02], toeL: [.12, .03, .11],
};
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export default {
  name: 'player', rig: 'player', res: 0.0055, tris: 50000,
  bounds: [[-.72, -.02, -.34], [.72, 1.94, .32]],
  build(kit, joints) {
    const J = { ...JOINTS, ...(joints || {}) };
    const { fbm, ridged, noise, clamp, mix, smin, smax } = kit;
    // the hand's frame, exactly as rig.js builds its grip: d = along the hand, th = thumb side (a weapon's +Y), np = out of the palm
    const d = norm(add(J.handL, J.foreArmL, -1)), th = norm(add([0, 0, 1], d, -d[2])), np = cross(d, th);
    const H0 = (a, b, c) => add(add(add(J.handL, d, a), np, b), th, c); // point in hand space: along, palmwards, thumbwards

    // ---- gambeson: padded wool coat, stitched in channels ------------------------------------------------------------
    const G = kit.part('gambeson', { mat: 'wool', color: '#1F2430', rough: .92, smooth: .05, tris: 3800 });
    G.ellipsoid([0, 1.275, .002], [.148, .15, .104], { bone: 'chest' });
    G.ellipsoid([0, 1.36, -.006], [.160, .078, .094], { bone: 'chest' });
    G.ellipsoid([0, 1.085, .002], [.122, .125, .094], { bone: 'spine' });
    G.ellipsoid([0, .965, .0], [.140, .095, .112], { bone: 'hips' });
    G.capsule([0, 1.41, -.006], [0, 1.52, .004], .060, .052, { bone: 'neck' });
    G.capsule(J.clavL, J.upperArmL, .068, .068, { bone: 'clavL', mirror: true });
    G.capsule(J.upperArmL, J.foreArmL, .068, .053, { bone: 'upperArmL', mirror: true });
    G.capsule(J.foreArmL, J.handL, .053, .038, { bone: 'foreArmL', mirror: true });
    G.displace((x, y, z, d) => {
      if (d > .03) return 0;
      const ax = Math.abs(x);
      const arm = clamp((ax - .17) / .05);
      let u;
      if (arm > .5) u = ((ax - J.upperArmL[0]) * .634 - (y - J.upperArmL[1]) * .775) / .036; // rings along the sleeve
      else u = Math.atan2(x, z) / (Math.PI * 2) * 18;                       // vertical channels round the body
      const s = Math.abs(Math.sin(u * Math.PI));
      let disp = -.0055 * Math.pow(s, .45) + .0035;
      if (arm < .5) { const h = Math.abs((((y - .9) / .11) % 1 + 1) % 1 - .5) * 2; disp += .0025 * Math.exp(-Math.pow((1 - h) / .08, 2)); }
      disp += .004 * fbm(x * 9 + 3, y * 9, z * 9);
      return disp;
    }, .012);

    // ---- coat skirt: split front and back, folds, ragged hem -----------------------------------------------------------
    const S = kit.part('skirt', { mat: 'wool', color: '#191D28', rough: .95, smooth: 0, tris: 4000 });
    const skirt = (x, y, z) => {
      const t = clamp((1.03 - y) / .50), a = Math.atan2(x, z), back = .5 - .5 * Math.cos(a);           // back: 0 front .. 1 behind
      const rx = mix(.150, .218, Math.pow(t, .8)), rz = mix(.120, .172, Math.pow(t, .8)) * (1 + .10 * back * t);
      const u = a * 9 / 2 + 1.6 * Math.sin(a * 1.5 + .6) + .9 * Math.sin(a * 3.1 + 1.1) + .5 * fbm(a * 1.4, y * 1.6, 3.3); // uneven spacing
      const tri = Math.abs(((u / Math.PI) % 1 + 1) % 1 - .5) * 2, fold = tri * tri * (3 - 2 * tri);     // round ridges, sharp valleys
      const w = 1 + t * (.17 * (fold - .5) + .035 * Math.sin(a * 23 + 4 * y)) + .02 * fbm(a * 4, y * 9, 1.7);
      const ex = x / (rx * w), ez = z / (rz * w), q = Math.sqrt(ex * ex + ez * ez), r = Math.sqrt(x * x + z * z);
      let d = Math.abs((q - 1) * (r / Math.max(q, 1e-3)) * .72) - .0065;
      const tear = Math.max(0, ridged(a * 4.7, 3.1, 0, 2) - .52) * .34;                                  // long narrow rips
      const hem = .600 - .125 * back + .020 * Math.sin(a * 7 + 2) + .014 * fbm(a * 16, 2.3, 0) + tear;
      d = smax(d, (hem - y) * .8, .004);
      d = smax(d, y - 1.03, .006);
      if (y < .87) { const s = (.004 + .20 * Math.max(0, .86 - y)) * (z > 0 ? 1 : .55) - Math.abs(x + .012 * Math.sin(y * 14)); d = smax(d, s, .006); }
      return d;
    };
    const clipX = (f, sgn) => (x, y, z) => smax(f(x, y, z), -sgn * x - .01, .004);
    S.sdf((x, y, z) => smax(skirt(x, y, z), .86 - y, .004), [-.29, .84, -.26], [.29, 1.05, .24], { bone: 'hips' });
    S.sdf(clipX((x, y, z) => smax(skirt(x, y, z), y - .88, .004), 1), [-.03, .42, -.27], [.32, .90, .25], { bone: { hips: .42, thighL: .58 } });
    S.sdf(clipX((x, y, z) => smax(skirt(x, y, z), y - .88, .004), -1), [-.32, .42, -.27], [.03, .90, .25], { bone: { hips: .42, thighR: .58 } });

    // ---- legs + boots --------------------------------------------------------------------------------------------------
    const L = kit.part('trousers', { mat: 'wool', color: '#1A1E28', rough: .95, smooth: .035, tris: 1000 });
    L.capsule(J.thighL, J.shinL, .082, .057, { bone: 'thighL', mirror: true });
    L.sphere(J.shinL, .056, { bone: { thighL: .5, shinL: .5 }, mirror: true });
    L.capsule(J.shinL, lerp(J.shinL, J.footL, .5), .054, .046, { bone: 'shinL', mirror: true });
    L.displace((x, y, z, d) => d > .02 ? 0 : .005 * fbm(x * 16, y * 9, z * 16) + .003 * Math.sin(y * 90 + 5 * fbm(x * 8, y * 4, z * 8)) * clamp(1 - Math.abs(y - J.shinL[1]) / .12), .01);

    const B = kit.part('boots', { mat: 'leather', color: '#1D1714', rough: .52, smooth: .022, tris: 2000 });
    const top = [J.shinL[0], .435, J.shinL[2] - .003], ank = [J.footL[0], .10, -.012];
    B.capsule(top, [J.footL[0], .13, -.010], .058, .046, { bone: 'shinL', mirror: true });
    B.torus([top[0], .438, top[2]], .055, .010, { bone: 'shinL', mirror: true, squash: .9, color: '#2A211B' });
    B.capsule(ank, [J.toeL[0], .046, .100], .046, .043, { bone: 'footL', mirror: true });
    B.ellipsoid([J.toeL[0], .037, .135], [.044, .034, .060], { bone: 'toeL', mirror: true });
    B.ellipsoid([J.footL[0], .048, -.030], [.041, .046, .040], { bone: 'footL', mirror: true });
    B.box([J.footL[0] + .001, .010, .006], [.038, .010, .068], .008, { bone: 'footL', mirror: true, color: '#120E0C', smooth: .01 });
    B.box([J.toeL[0], .010, .125], [.041, .010, .060], .009, { bone: 'toeL', mirror: true, color: '#120E0C', smooth: .01 });
    for (const y of [.36, .25, .165]) B.torus([mix(J.footL[0], J.shinL[0], (y - .09) / .41), y, mix(-.01, .012, (y - .09) / .41)], .050 + (y - .165) * .04, .0055, { bone: 'shinL', mirror: true, color: '#33281F', smooth: .004 });
    B.box([0, -.1, 0], [1, .1, 1], .001, { op: 'sub', smooth: .003 });
    B.displace((x, y, z, d) => d > .02 ? 0 : .003 * fbm(x * 20, y * 12, z * 20) + .0025 * Math.sin(y * 120 + 4 * fbm(x * 10, 1, z * 10)) * clamp(1 - Math.abs(y - .13) / .06), .008);

    // ---- gloves: open hand, fingers bent a little; the 'fingers' bone closes them round a grip that runs through the knuckles --
    const H = kit.part('gloves', { mat: 'leather', cell: .0045, color: '#2B221C', rough: .58, smooth: .012, tris: 3600 });
    H.capsule(lerp(J.foreArmL, J.handL, .52), J.handL, .052, .041, { bone: 'foreArmL', mirror: true });
    H.torus(lerp(J.foreArmL, J.handL, .54), .047, .0085, { rot: [8, 0, -36], bone: 'foreArmL', mirror: true, color: '#3A2E24' });
    const pc = H0(.036, -.013, -.001), ph = [.042, .0125, .037];           // palm: a slab on the BACK of the grip axis
    const palm = (x, y, z) => {
      const v = [x - pc[0], y - pc[1], z - pc[2]], q = [d, np, th].map((e, i) => Math.abs(v[0] * e[0] + v[1] * e[1] + v[2] * e[2]) - ph[i] + .012);
      return Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)) + Math.min(Math.max(q[0], q[1], q[2]), 0) - .012;
    };
    H.sdf(palm, pc.map(v => v - .07), pc.map(v => v + .07), { bone: 'handL', mirror: true });
    [[.0318, .93], [.0106, 1], [-.0106, .96], [-.0312, .80]].forEach(([dz, l]) => { // four separate fingers: gaps stay open, creases stay sharp
      const k0 = H0(.060, -.012, dz * .94), k1 = H0(.074 + .030 * l, -.011, dz), k2 = H0(.074 + .056 * l, .001, dz), k3 = H0(.074 + .072 * l, .017, dz * .96);
      H.capsule(k0, k1, .0102, .0096, { bone: { handL: .25, fingersL: .75 }, mirror: true, smooth: .0024 });
      H.capsule(k1, k2, .0098, .0090, { bone: 'fingersL', mirror: true, smooth: .0024 });
      H.capsule(k2, k3, .0091, .0080, { bone: 'fingersL', mirror: true, smooth: .0024 });
      H.sphere(H0(.068, -.0195, dz * .98), .0088, { bone: 'handL', mirror: true, smooth: .0035 }); // knuckle
    });
    H.capsule(H0(.012, -.006, .026), H0(.040, .004, .048), .0155, .0132, { bone: 'handL', mirror: true });
    H.capsule(H0(.040, .004, .048), H0(.066, .018, .050), .0126, .0108, { bone: 'handL', mirror: true });
    H.displace((x, y, z, d) => d > .01 ? 0 : .0016 * fbm(x * 40, y * 40, z * 40), .003);

    // ---- hood: pointed, deep, falling over the shoulders ------------------------------------------------------------------
    const O = kit.part('hood', { mat: 'wool', color: '#171B26', rough: .95, smooth: .035, tris: 5200 });
    O.ellipsoid([0, 1.660, -.002], [.115, .136, .132], { bone: 'head' });
    O.path([[0, 1.715, -.030], [0, 1.775, -.082], [0, 1.808, -.140], [0, 1.812, -.192], [0, 1.796, -.232]], [.088, .058, .032, .016, .006], { bone: 'head', steps: 5, smooth: .03 });
    O.ellipsoid([0, 1.555, -.020], [.122, .115, .118], { bone: { head: .55, neck: .45 } });
    O.ellipsoid([0, 1.452, -.012], [.200, .052, .132], { bone: 'chest', smooth: .05 });
    O.ellipsoid([0, 1.650, .044], [.082, .114, .096], { op: 'sub', bone: 'head', smooth: .016 });
    O.capsule([0, 1.668, .070], [0, 1.655, .28], .066, .078, { op: 'sub', bone: 'head', smooth: .016 });
    O.capsule([0, 1.60, .085], [0, 1.58, .28], .055, .070, { op: 'sub', bone: 'head', smooth: .016 });
    O.displace((x, y, z, d) => {
      if (d > .03) return 0;
      const a = Math.atan2(x, z), low = clamp((1.62 - y) / .18), ax = clamp((Math.hypot(x, z) - .022) / .055), off = ax * ax * (3 - 2 * ax); // folds run round the head: none on the crown, they would meet in a star
      return .007 * fbm(x * 11, y * 5.5, z * 11) + off * (.0045 * low * Math.sin(a * 11 + 3 * fbm(a * 2, y * 4, 0)) + .003 * (1 - low) * Math.sin(a * 5 + y * 18));
    }, .02);
    O.paint((x, y, z, m, i) => { // worn, faintly lighter edge round the face, dirt towards the shoulders
      const edge = Math.exp(-Math.pow((Math.hypot(x / .075, (y - 1.655) / .105) - 1) / .12, 2)) * clamp((z - .04) / .04);
      m.color = m.color.map((c, k) => mix(c, [.05, .055, .075][k], edge * .7) * (1 - .25 * clamp((1.5 - y) / .1)));
      return m;
    });

    { // rolled hem: for each direction from the face, walk the hood's outer surface outwards until the opening ends
      const outer = O.prims.filter(p => p.op === 'add'), cuts = O.prims.filter(p => p.op === 'sub');
      const out = (x, y, z) => { let e = 1e9; for (const p of outer) e = smin(e, p.f(x, y, z), .035); return e + O.disp(x, y, z, 0) + .0055; }; // the lip's ridge lies 5.5 mm under the uncut surface
      const front = (x, y) => { let lo = 0, hi = .24; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2; if (out(x, y, m) < 0) lo = m; else hi = m; } return lo; };
      const pts = [], N = 26, cy = 1.640;
      for (let i = 0; i < N; i++) {
        const a = i / N * Math.PI * 2, cx = Math.sin(a), sy = Math.cos(a) * 1.25; let r = .03;
        for (; r < .15; r += .0012) { const x = cx * r, y = cy + sy * r, z = front(x, y); if (z < .005) break; if (Math.min(...cuts.map(p => p.f(x, y, z))) > .0050) break; }
        pts.push([cx * r, cy + sy * r, front(cx * r, cy + sy * r)]);
      }
      const T = kit.part('hoodHem', { mat: 'wool', color: '#2A2E39', rough: .95, smooth: .004, tris: 1200 });
      T.path(pts, .0072, { closed: true, steps: 3, bone: 'head' });
      T.displace((x, y, z, d) => d > .01 ? 0 : .0010 * Math.sin(Math.atan2(x, y - cy) * 34) + .0015 * fbm(x * 50, y * 50, z * 50), .004);
    }

    // ---- mask: a plain steel face, a slit for the eyes --------------------------------------------------------------------
    const M = kit.part('mask', { mat: 'steel', color: '#59616F', rough: .42, metal: .95, smooth: .01, tris: 3000 });
    M.ellipsoid([0, 1.643, .024], [.068, .100, .062], { bone: 'head' });
    M.capsule([0, 1.735, .066], [0, 1.560, .079], .0055, .0045, { bone: 'head', smooth: .012 });
    M.path([[-.060, 1.684, .056], [-.032, 1.692, .077], [0, 1.689, .087], [.032, 1.692, .077], [.060, 1.684, .056]], .0062, { bone: 'head', smooth: .008 });
    M.box([0, 1.6675, .07], [.044, .0046, .045], .003, { op: 'sub', bone: 'head', smooth: .003 });
    for (const x of [.018, .031]) M.box([x, 1.600, .07], [.0026, .015, .045], .002, { op: 'sub', bone: 'head', mirror: true, smooth: .002 });
    M.paint((x, y, z, m, i) => {
      const slit = (Math.abs(y - 1.6675) < .006 && Math.abs(x) < .046) || (Math.abs(y - 1.6) < .018 && (Math.abs(Math.abs(x) - .018) < .004 || Math.abs(Math.abs(x) - .031) < .004));
      if (slit && i.ao < .8) { m.color = [.004, .005, .008]; m.metal = 0; m.rough = 1; }
      else { const n = fbm(x * 40, y * 40, z * 40); m.rough = clamp(m.rough + .12 * n, .2, .8); m.color = m.color.map(c => c * (1 - .25 * clamp(-n * 2))); }
      return m;
    });

    // ---- wolf-fur collar: hides the cape's pin line ------------------------------------------------------------------------
    const F = kit.part('collar', { mat: 'fur', color: '#37322D', rough: 1, smooth: .012, tris: 2000 });
    const COLLAR = [[0, 1.425, .098, .022], [.095, 1.440, .066, .029], [.158, 1.456, -.005, .036], [.120, 1.472, -.078, .041], [0, 1.478, -.108, .043], [-.120, 1.472, -.078, .041], [-.158, 1.456, -.005, .036], [-.095, 1.440, .066, .029]];
    F.path(COLLAR.map(p => p.slice(0, 3)), COLLAR.map(p => p[3]), { closed: true, bone: 'chest', steps: 5 });
    F.displace((x, y, z, d) => d > .03 ? 0 : .007 - .015 * ridged(x * 42, y * 17, z * 42, 2), .018); // core only: the strands are src/player/fur.js
    F.paint((x, y, z, m, i) => { const core = F.prims[0].f(x, y, z), k = clamp((core - .004) / .045) * (.65 + .35 * noise(x * 60, y * 25, z * 60)); m.color = m.color.map((c, j) => mix(c * .42, [.150, .134, .118][j], clamp(k))); return m; });

    // ---- belt pouch (the cocoa flask is src/player/flask.js) -------------------------------------------------------------------------------------
    const P = kit.part('pouch', { mat: 'leather', color: '#3A2C20', rough: .6, smooth: .01, bone: 'hips', tris: 250 });
    P.box([-.148, .925, -.075], [.030, .042, .034], .014, { rot: [0, 28, 0] });
    P.box([-.152, .952, -.075], [.032, .018, .037], .010, { rot: [0, 28, 0], color: '#2D2219' });
    P.sphere([-.180, .935, -.086], .006, { color: '#B5853A', metal: 1, rough: .4, smooth: .002 });

    // ---- empty scabbard on the left hip: the diagonal in his back view ----------------------------------------------------------
    const K = kit.part('scabbard', { mat: 'leather', color: '#15110F', rough: .45, smooth: .004, bone: 'hips', tris: 600 });
    const s0 = [.198, .985, .052], s1 = [.262, .505, -.335], sd = norm(add(s1, s0, -1)), sn = norm(cross(sd, [.9, .1, .45])), sw = cross(sn, sd), sl = Math.hypot(...add(s1, s0, -1));
    const sheath = (r0, r1, t0, t1, th2) => (x, y, z) => { // flat, tapering, rounded
      const v = [x - s0[0], y - s0[1], z - s0[2]], l = v[0] * sd[0] + v[1] * sd[1] + v[2] * sd[2], h = v[0] * sw[0] + v[1] * sw[1] + v[2] * sw[2], n = v[0] * sn[0] + v[1] * sn[1] + v[2] * sn[2];
      const k = clamp(l / sl), wd = mix(r0, r1, k), dq = Math.sqrt((h / wd) ** 2 + (n / th2) ** 2), e = (dq - 1) * th2;
      return smax(e, Math.max(t0 - l, l - t1), .004);
    };
    const slo = [.14, .52, -.46], shi = [.36, 1.03, .10];
    K.sdf(sheath(.030, .021, 0, sl, .0125), slo, shi);
    for (const [t, w, c] of [[0, .030, '#5A4526'], [.17, .018, '#2A211B'], [.36, .018, '#2A211B'], [sl - .085, .085, '#5A4526']])
      K.sdf(sheath(.0325, .0235, t, t + w, .0150), slo, shi, c === '#5A4526' ? { color: c, metal: .95, rough: .45 } : { color: c });
    K.capsule([.172, .990, -.045], [.216, .905, -.030], .008, .007, { color: '#2A211B' });
    K.capsule([.185, .990, .075], [.212, .955, .035], .008, .007, { color: '#2A211B' });

    // ---- armour plates --------------------------------------------------------------------------------------------------
    if (typeof addArmor === 'function') addArmor(kit, J, { steel: { tris: 9500 }, dark: { tris: 3800 }, gold: { tris: 6500 }, hide: { tris: 3200 } }); // every part has its own budget, ~50k in all; the game draws 42 % of it at fighting distance
    const only = globalThis.process?.env?.ONLY; if (only) kit.parts = kit.parts.filter((p) => only.split(',').includes(p.name)); // quick look at single parts
  },
};
