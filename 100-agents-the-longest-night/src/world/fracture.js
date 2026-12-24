// Cuts solid things into solid pieces. A solid is convex: { faces:[{ pts:[[x,y,z]..], inner, nf }] }.
// inner = a fresh break surface; nf(p) = smooth outer normal at a point (missing = flat face).
// No three.js in here: plain numbers, so it runs in node too.

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** Small seeded generator, so every player sees the same props and the same breaks. */
export function rng(seed) {
  let s = (seed * 2654435761) >>> 0 || 1;
  return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}

/** Newell normal: right for any flat polygon, also with near-double points. */
export function faceNormal(pts) {
  let x = 0, y = 0, z = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    x += (a[1] - b[1]) * (a[2] + b[2]); y += (a[2] - b[2]) * (a[0] + b[0]); z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return norm([x, y, z]);
}

const D = [];                                                         // distances of one face's points, used again and again
/** Keep the part of a solid where n·p <= d. Faces are never changed in place, so untouched ones are shared. */
export function clip(solid, n, d, inner = true) {
  const faces = [], cut = [], n0 = n[0], n1 = n[1], n2 = n[2];
  let touched = false;
  for (const f of solid.faces) {
    const P = f.pts, L = P.length; let out = 0;
    for (let i = 0; i < L; i++) { const a = P[i], da = a[0] * n0 + a[1] * n1 + a[2] * n2 - d; D[i] = da; if (!(da <= 0)) out++; else if (da === 0) cut.push(a); }
    if (out === 0) { if (L >= 3) faces.push(f); continue; }          // most faces lie wholly on one side: nothing to copy
    touched = true; if (out === L) continue;
    const res = [];
    for (let i = 0; i < L; i++) {
      const a = P[i], j = i + 1 === L ? 0 : i + 1, b = P[j], da = D[i], db = D[j];
      if (da <= 0) res.push(a);
      if ((da < 0 && db > 0) || (da > 0 && db < 0)) {
        const t = da / (da - db), p = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
        res.push(p); cut.push(p);
      }
    }
    if (res.length >= 3) faces.push({ ...f, pts: res });
  }
  if (!touched) return solid;
  if (faces.length < 1) return null;
  const uniq = [];
  next: for (const p of cut) {
    for (let i = 0; i < uniq.length; i++) { const q = uniq[i]; if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) < 1e-5) continue next; }
    uniq.push(p);
  }
  if (uniq.length >= 3) {
    const c = [0, 0, 0];
    for (const p of uniq) { c[0] += p[0] / uniq.length; c[1] += p[1] / uniq.length; c[2] += p[2] / uniq.length; }
    const u = norm(Math.abs(n[1]) < 0.9 ? cross(n, [0, 1, 0]) : cross(n, [1, 0, 0])), v = cross(n, u);
    const round = uniq.map((p) => { const q = sub(p, c); return { p, a: Math.atan2(dot(q, v), dot(q, u)) }; }).sort((a, b) => a.a - b.a);
    faces.push({ pts: round.map((o) => o.p), inner });
  }
  return { faces };
}

export function box(w, h, d, bevel = 0) {
  const x = w / 2, y = h / 2, z = d / 2;
  const q = (...p) => ({ pts: p });
  let s = { faces: [
    q([-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]), q([x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]),
    q([x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]), q([-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]),
    q([-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]), q([-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]),
  ] };
  if (bevel > 0) {
    const r = Math.SQRT1_2;
    for (const [i, j] of [[0, 1], [0, 2], [1, 2]]) for (const a of [-1, 1]) for (const b of [-1, 1]) {
      const n = [0, 0, 0]; n[i] = a * r; n[j] = b * r;
      const e = [x, y, z];
      s = clip(s, n, (e[i] + e[j] - bevel) * r, false);
    }
  }
  return s;
}

/** Upright cylinder or cone, centred. */
export function prism(rTop, rBot, h, seg = 14) {
  const faces = [], y = h / 2, slope = (rBot - rTop) / h;
  const nf = (p) => norm([p[0], Math.hypot(p[0], p[2]) * slope, p[2]]);
  const ring = (r, yy) => Array.from({ length: seg }, (_, i) => { const a = (i / seg) * Math.PI * 2; return [Math.sin(a) * r, yy, Math.cos(a) * r]; });
  const bot = ring(rBot, -y), top = ring(Math.max(rTop, 1e-4), y);
  for (let i = 0; i < seg; i++) { const j = (i + 1) % seg; faces.push({ pts: [bot[i], bot[j], top[j], top[i]], nf }); }
  faces.push({ pts: top }); faces.push({ pts: bot.slice().reverse() });
  return { faces };
}

export function ball(r, seg = 16, rings = 10, sy = 1) {
  const faces = [], nf = (p) => norm([p[0], p[1] / (sy * sy), p[2]]);
  const at = (i, j) => { const t = (j / rings) * Math.PI, a = (i / seg) * Math.PI * 2, s = Math.sin(t); return [Math.sin(a) * s * r, Math.cos(t) * r * sy, Math.cos(a) * s * r]; };
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
    const a = at(i, j + 1), b = at(i + 1, j + 1), c = at(i + 1, j), d = at(i, j);
    faces.push({ pts: j === 0 ? [a, b, d] : j === rings - 1 ? [a, c, d] : [a, b, c, d], nf });
  }
  return { faces };
}

/** An irregular lump (coal, ice, rubble): a ball cut flat by random planes. */
export function lump(r, seed, cuts = 14) {
  const R = rng(seed);
  let s = box(r * 2.2, r * 2.2, r * 2.2);
  for (let i = 0; i < cuts; i++) {
    const z = R() * 2 - 1, a = R() * 6.283, q = Math.sqrt(1 - z * z);
    s = clip(s, [q * Math.cos(a), z, q * Math.sin(a)], r * (0.72 + R() * 0.3), false) || s;
  }
  return s;
}

export function bounds(solid) {
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const f of solid.faces) for (const p of f.pts) for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; }
  return { lo, hi };
}

/** Voronoi break into about k pieces. `seeds` can be given (e.g. crowded around the hit point). */
export function shatter(solid, k, seed = 1, seeds = null) {
  if (k <= 1) return [solid];
  if (!seeds) {
    const R = rng(seed), { lo, hi } = bounds(solid);
    seeds = [];
    for (let i = 0; i < k; i++) {                       // best of 6 tries keeps the pieces from being splinters only
      let best = null, bd = -1;
      for (let t = 0; t < 6; t++) {
        const p = [0, 1, 2].map((a) => lo[a] + (hi[a] - lo[a]) * (0.06 + 0.88 * R()));
        let m = 1e9; for (const q of seeds) m = Math.min(m, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
        if (m > bd) { bd = m; best = p; }
      }
      seeds.push(best);
    }
  }
  const out = [];
  for (let i = 0; i < seeds.length; i++) {
    let s = solid;
    for (let j = 0; j < seeds.length && s; j++) {
      if (i === j) continue;
      const a = seeds[i], b = seeds[j], n = norm(sub(b, a));
      s = clip(s, n, dot(n, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]));
    }
    if (s && s.faces.length >= 4) out.push(s);
  }
  return out;
}

/** Breaks a hollow ball into curved shards: returns solids that are thin shells (not convex, but close enough to lie down well). */
export function shellShards(r, k, thick, seed = 1, seg = 20, rings = 12) {
  const R = rng(seed), dirs = [];
  for (let i = 0; i < k; i++) {
    let best = null, bd = -9;
    for (let t = 0; t < 5; t++) {
      const z = R() * 2 - 1, a = R() * 6.283, q = Math.sqrt(1 - z * z), p = [q * Math.cos(a), z, q * Math.sin(a)];
      let m = 9; for (const o of dirs) m = Math.min(m, 1 - dot(p, o));
      if (m > bd) { bd = m; best = p; }
    }
    dirs.push(best);
  }
  const src = ball(r, seg, rings), out = [], f = 1 - thick / r;
  for (let i = 0; i < k; i++) {
    let s = src;
    for (let j = 0; j < k && s; j++) if (i !== j) s = clip(s, norm(sub(dirs[j], dirs[i])), 0, true);
    if (!s) continue;
    const outer = s.faces.filter((x) => !x.inner);
    if (!outer.length) continue;
    const faces = outer.slice(), edges = new Map(), key = (p) => p.map((v) => Math.round(v * 1e4)).join(',');
    for (const o of outer) {
      const inn = o.pts.map((p) => [p[0] * f, p[1] * f, p[2] * f]).reverse();
      faces.push({ pts: inn, nf: (p) => norm([-p[0], -p[1], -p[2]]), back: true });
      for (let e = 0; e < o.pts.length; e++) {
        const a = o.pts[e], b = o.pts[(e + 1) % o.pts.length], ab = key(a) + '|' + key(b), ba = key(b) + '|' + key(a);
        if (edges.has(ba)) edges.delete(ba); else edges.set(ab, [a, b]);
      }
    }
    for (const [a, b] of edges.values()) faces.push({ pts: [b, a, a.map((v) => v * f), b.map((v) => v * f)], inner: true });
    out.push({ faces, shell: true });
  }
  return out;
}

/** Volume and centre of a closed solid. */
export function massOf(solid) {
  let V = 0; const c = [0, 0, 0];
  for (const f of solid.faces) for (let i = 1; i + 1 < f.pts.length; i++) {
    const a = f.pts[0], b = f.pts[i], d = f.pts[i + 1], v = dot(a, cross(b, d)) / 6;
    V += v; for (let k = 0; k < 3; k++) c[k] += v * (a[k] + b[k] + d[k]) / 4;
  }
  if (Math.abs(V) < 1e-9) { const { lo, hi } = bounds(solid); return { v: 1e-6, c: [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2) }; }
  return { v: Math.abs(V), c: [c[0] / V, c[1] / V, c[2] / V] };
}
