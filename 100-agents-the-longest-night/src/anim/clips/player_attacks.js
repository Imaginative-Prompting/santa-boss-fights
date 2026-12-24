// @clips player
// owner: player attacks. Every swing of the sword, authored as a handful of poses and played back as smooth curves.
// Timings (total / hit window / step) follow the player controller's move list; the blade crosses straight ahead
// in the middle of the hit window. Pure data + maths: runs in node as well.
//
// How a pose is written here (all scalars, so every channel is one smooth curve and the blade moves on true arcs):
//   body   hx hy hz  pelvis offset (m)      hp hw hr  pelvis pitch / yaw / roll (deg)
//          sp sw sr  spine                  cp cw cr  chest            np nw  extra head pitch / yaw
//   grip   ga gr gy  the right fist on a cylinder around the body: angle (0 ahead, -90 right, +90 left), radius, height
//   blade  a         angle inside the cutting plane (0 = straight ahead)
//          pl        tilt of that plane: 0 flat, -35 falls from upper right to lower left, 90 straight overhead
//          pp        lifts the whole plane at its front (deg)       tw  twist of the blade around its own length
//   left   w         1 = left hand on the pommel, 0 = free at la lr ly (cylinder, like the grip)
//   feet   Ly Lp Ry Rp   yaw and heel lift; where the feet stand comes from `steps`
//   turn   whole-body spin around Y (deg)   up  jump height (m)
import { RIGS, evalClip, solvePose, makeBody } from '../pose.js';
import { EDGES } from '../player_edges.js';

const D = Math.PI / 180;
const CH = ['hx', 'hy', 'hz', 'hp', 'hw', 'hr', 'sp', 'sw', 'sr', 'cp', 'cw', 'cr', 'np', 'nw', 'ga', 'gr', 'gy',
  'a', 'pl', 'pp', 'tw', 'w', 'la', 'lr', 'ly', 'Ly', 'Lp', 'Ry', 'Rp', 'turn', 'up', 'su', 'sf'];
const IX = Object.fromEntries(CH.map((c, i) => [c, i]));
const N = CH.length;
const REST = { hy: -.05, ga: -45, gr: .36, gy: 1.04, la: 55, lr: .36, ly: 1.02, Ly: 8, Ry: -34 };

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (u) => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };

/** How far along its step the body is at time t (0..1). The controller moves the character with the same curve. */
export function stepCurve(step, t) { return smooth((t - step[0]) / (step[1] - step[0])); }

function compile(def) {
  const keys = def.keys, n = keys.length;
  const T = new Float64Array(n), V = new Float64Array(n * N), I = new Float64Array(n * N), O = new Float64Array(n * N);
  for (let k = 0; k < n; k++) {
    T[k] = keys[k].t;
    for (let c = 0; c < N; c++) {
      const v = keys[k][CH[c]];
      V[k * N + c] = v !== undefined ? v : k ? V[(k - 1) * N + c] : (REST[CH[c]] || 0);
    }
  }
  for (let k = 0; k < n; k++) {
    const e = keys[k].e || 'auto';
    for (let c = 0; c < N; c++) {
      const v = V[k * N + c];
      const dIn = k ? (v - V[(k - 1) * N + c]) / (T[k] - T[k - 1]) : 0;
      const dOut = k < n - 1 ? (V[(k + 1) * N + c] - v) / (T[k + 1] - T[k]) : 0;
      let m = 0;
      if (e === 'auto' && k && k < n - 1 && dIn * dOut > 0) {
        // smooth through the key, weighted by the shorter side, never overshooting (Fritsch-Carlson)
        const a = T[k] - T[k - 1], b = T[k + 1] - T[k];
        m = (dIn * b + dOut * a) / (a + b);
        const lim = 3 * Math.min(Math.abs(dIn), Math.abs(dOut));
        m = clamp(m, -lim, lim);
      }
      I[k * N + c] = e === 'hit' ? dIn * 1.4 : m;
      O[k * N + c] = e === 'hit' ? 0 : m;
    }
  }
  return { T, V, I, O, n };
}

function evalCurves(C, t, out) {
  const { T, V, I, O, n } = C;
  if (t <= T[0]) { for (let c = 0; c < N; c++) out[c] = V[c]; return; }
  if (t >= T[n - 1]) { for (let c = 0; c < N; c++) out[c] = V[(n - 1) * N + c]; return; }
  let k = 0;
  while (k < n - 2 && t >= T[k + 1]) k++;
  const h = T[k + 1] - T[k], u = (t - T[k]) / h, u2 = u * u, u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1, h10 = u3 - 2 * u2 + u, h01 = 3 * u2 - 2 * u3, h11 = u3 - u2;
  const p = k * N, q = p + N;
  for (let c = 0; c < N; c++) out[c] = h00 * V[p + c] + h10 * h * O[p + c] + h01 * V[q + c] + h11 * h * I[q + c];
}

// A foot stands still in the snow while the body travels over it, then steps. Positions relative to the body.
// `slip`: 0 = the body really travels the step, 1 = it is blocked (you stand right in front of him). Then the planted foot is
// lifted as well, and he changes feet on the spot instead of sliding one of them backwards.
function footAt(track, def, t, out, slip = 0) {
  const move = def.step ? def.step[2] : 0;
  const k = (s) => (move ? move * stepCurve(def.step, s) : 0);
  const hop = (gone, all) => (slip && all > .15 ? slip * .08 * Math.sin(Math.PI * Math.min(1, gone / all)) : 0);
  let x = track.at[0], z = track.at[1], y = track.at[2] || 0, since = 0;
  for (const s of track.steps || []) {
    if (t < s.t0) break;
    const g0 = k(s.t0) - k(since), fx = x, fz = z - g0, fy = y + hop(g0, move - k(since));
    if (t < s.t1) {
      const u = (t - s.t0) / (s.t1 - s.t0), e = smooth(u);
      out[0] = fx + (s.to[0] - fx) * e; out[2] = fz + (s.to[1] - fz) * e;
      out[1] = fy + ((s.to[2] || 0) - fy) * e + (s.lift || 0) * Math.sin(Math.PI * Math.pow(u, .8));
      return;
    }
    x = s.to[0]; z = s.to[1]; y = s.to[2] || 0; since = s.t1;
  }
  const gone = k(t) - k(since);
  out[0] = x; out[1] = y + hop(gone, move - k(since)); out[2] = z - gone;
}

const newPose = () => ({
  hip: [0, 0, 0], hipR: [0, 0, 0], spine: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0],
  hR: [0, 0, 0], tip: [0, 1, 0], edge: [0, 0, 1], hL: [0, 0, 0], two: null,
  fL: [0, 0, 0, 0, 0], fR: [0, 0, 0, 0, 0], clR: [0, 0], clL: [0, 0], fistR: 1, fistL: .7, look: 0, root: [0, 0, 0, 0],
});

const V3 = [0, 0, 0];
function plane(a, pl, pp, out) {           // (sin a, 0, cos a) tilted by pl around Z, then by pp around X
  const x0 = Math.sin(a), z0 = Math.cos(a), cr = Math.cos(pl), sr = Math.sin(pl), cq = Math.cos(pp), sq = Math.sin(pp);
  const x = x0 * cr, y = x0 * sr;
  out[0] = x; out[1] = y * cq + z0 * sq; out[2] = z0 * cq - y * sq;
}
function spinY(v, s, c) { const x = v[0], z = v[2]; v[0] = x * c + z * s; v[2] = z * c - x * s; }

function build(def, bake = false) {
  const C = compile(def), S = new Float64Array(N), poses = [newPose(), newPose(), newPose()], look = def.look ?? .25;
  let flip = 0;
  const cut = def.cut || 1;                // +1: the cut runs from right to left (a grows), -1: the other way
  let E = null;
  const clip = {
    dur: def.dur, loop: !!def.loop, events: def.events || [], hit: def.hit, step: def.step, meta: def.meta,
    fn(t, ctx) {
      if (def.loop) t = ((t % def.dur) + def.dur) % def.dur;
      const P = poses[flip = (flip + 1) % 3];
      evalCurves(C, t, S);
      const v = (c) => S[IX[c]];
      const turn = v('turn');
      P.hip[0] = v('hx'); P.hip[1] = v('hy'); P.hip[2] = v('hz');
      let yaw = v('hw') + turn; yaw = ((yaw + 180) % 360 + 360) % 360 - 180;
      P.hipR[0] = v('hp'); P.hipR[1] = yaw; P.hipR[2] = v('hr');
      P.spine[0] = v('sp'); P.spine[1] = v('sw'); P.spine[2] = v('sr');
      P.chest[0] = v('cp'); P.chest[1] = v('cw'); P.chest[2] = v('cr');
      // the eyes stay on the enemy while the body winds up and unwinds
      const lookYaw = -(v('hw') + v('sw') + v('cw')) * .85;
      P.head[0] = v('np') - (v('hp') + v('sp') + v('cp')) * .7; P.head[1] = clamp(lookYaw + v('nw'), -72, 72); P.head[2] = 0;
      const ga = v('ga') * D, gr = v('gr');
      P.hR[0] = Math.sin(ga) * gr + v('hx') * .8; P.hR[1] = v('gy'); P.hR[2] = Math.cos(ga) * gr + v('hz') * .8;
      const a = v('a') * D, pl = v('pl') * D, pp = v('pp') * D;
      plane(a, pl, pp, P.tip);
      plane(a + cut * Math.PI / 2, pl, pp, P.edge);
      const tw = v('tw') * D;
      if (tw) {                            // turn the edge around the blade
        const t0 = P.tip, e0 = P.edge, ct = Math.cos(tw), st = Math.sin(tw);
        V3[0] = t0[1] * e0[2] - t0[2] * e0[1]; V3[1] = t0[2] * e0[0] - t0[0] * e0[2]; V3[2] = t0[0] * e0[1] - t0[1] * e0[0];
        for (let i = 0; i < 3; i++) e0[i] = e0[i] * ct + V3[i] * st;
      }
      const la = v('la') * D, lr = v('lr'), w = clamp(v('w'), 0, 1);
      P.hL[0] = Math.sin(la) * lr + v('hx') * .8; P.hL[1] = v('ly'); P.hL[2] = Math.cos(la) * lr + v('hz') * .8;
      if (turn) {
        const s = Math.sin(turn * D), c = Math.cos(turn * D);
        spinY(P.hR, s, c); spinY(P.tip, s, c); spinY(P.edge, s, c); spinY(P.hL, s, c);
      }
      for (let i = 0; i < 3; i++) P.hL[i] += (P.hR[i] - .15 * P.tip[i] - P.hL[i]) * w;
      P.two = w > .995 ? -.15 : null;
      P.fistL = .55 + .45 * w;
      if (E) {                             // which way the edge faces: worked out once below, so the wrist never breaks
        const f = clamp(t * EDGE_HZ, 0, E.length / 3 - 1.001), i = f | 0, u = f - i, o = i * 3;
        for (let c = 0; c < 3; c++) P.edge[c] = E[o + c] * (1 - u) + E[o + 3 + c] * u;
      }
      const far = ctx?.player?.stepK, slip = def.step && far >= 0 ? Math.min(1, Math.abs(1 - far)) : 0;
      footAt(def.L, def, t, P.fL, slip); footAt(def.R, def, t, P.fR, slip);
      P.fL[3] = v('Ly'); P.fL[4] = v('Lp'); P.fR[3] = v('Ry'); P.fR[4] = v('Rp');
      P.clR[0] = v('su'); P.clR[1] = v('sf'); P.root[1] = v('up'); P.look = look;
      return P;
    },
  };
  if (bake) return edges(clip, def);
  E = ready(def) || edges(clip, def);
  return clip;
}

// The edge leads while the blade cuts. Everywhere else it goes where the fist can hold it: along the forearm, and from one
// to the other by way of "down", the way a real wrist turns over at the end of a cut.
const EDGE_HZ = 100;
let BODY = null;
function edges(clip, def) {
  BODY ||= makeBody(RIGS.player);
  const n = Math.ceil(def.dur * EDGE_HZ) + 2, E = new Float64Array(n * 3), T = new Float64Array(n * 3), S = new Float64Array(n * 3);
  const [h0, h1] = def.hit || [9, 9], free = { fn: (t) => { const p = clip.fn(t); const q = { ...p }; delete q.edge; return q; } };
  const flat = (v, i) => { const d = v[0] * T[i] + v[1] * T[i + 1] + v[2] * T[i + 2]; v[0] -= d * T[i]; v[1] -= d * T[i + 1]; v[2] -= d * T[i + 2]; return v; };
  for (let k = 0; k < n; k++) {
    const t = Math.min(def.dur, k / EDGE_HZ), i = k * 3, pose = clip.fn(t), m = [...pose.edge], tip = pose.tip, l = Math.hypot(...tip) || 1;
    for (let c = 0; c < 3; c++) T[i + c] = tip[c] / l;
    const b = solvePose(RIGS.player, evalClip(RIGS.player, free, t, {}), {}, BODY).p, e = b.foreArmR, h = b.handR;
    const f = [h[0] - e[0], h[1] - e[1], h[2] - e[2]], fl = Math.hypot(...f) || 1;
    for (let c = 0; c < 3; c++) f[c] /= fl;
    flat(f, i); flat(m, i);
    const down = flat([0, -1, 0], i), strike = clamp((t - h0 + .09) / .06, 0, 1) * clamp((h1 + .05 - t) / .06, 0, 1);
    const w = def.edgeFree ? 0 : strike;
    for (let c = 0; c < 3; c++) E[i + c] = f[c] * (1.15 - .45 * w) + m[c] * w + down[c] * .3;
  }
  const v = [0, 0, 0];
  for (let pass = 0; pass < 14; pass++) {
    for (let i = 0; i < E.length; i += 3) { const l = Math.hypot(E[i], E[i + 1], E[i + 2]) || 1; S[i] = E[i] / l; S[i + 1] = E[i + 1] / l; S[i + 2] = E[i + 2] / l; }
    for (let i = 0; i < E.length; i += 3) {
      const a = i ? i - 3 : i, z = i < E.length - 3 ? i + 3 : i;
      for (let c = 0; c < 3; c++) v[c] = S[a + c] + 2 * S[i + c] + S[z + c];
      flat(v, i); E[i] = v[0]; E[i + 1] = v[1]; E[i + 2] = v[2];
    }
  }
  for (let i = 0; i < E.length; i += 3) { const l = Math.hypot(E[i], E[i + 1], E[i + 2]) || 1; for (let c = 0; c < 3; c++) E[i + c] /= l; }
  return E;
}

// Working that out for every move takes a tenth of a second, so the results lie ready in player_edges.js, each under the
// fingerprint of its move. Change a move and it is worked out here again until `node notes/bake_player_edges.mjs` has run.
function fingerprint(def) {
  const s = JSON.stringify(def);
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
function ready(def) {
  const packed = EDGES[fingerprint(def)], n = (Math.ceil(def.dur * EDGE_HZ) + 2) * 3;
  if (!packed) return null;
  const s = atob(packed), E = new Float64Array(n);
  if (s.length !== n * 2) return null;
  for (let i = 0; i < n; i++) E[i] = ((s.charCodeAt(i * 2) | (s.charCodeAt(i * 2 + 1) << 8)) << 16 >> 16) / 32767;
  return E;
}
/** For the bake script: { fingerprint: [name, Float64Array] }, always worked out afresh. */
export function bakeEdges() {
  return Object.fromEntries(Object.entries(DEFS).map(([name, def]) => [fingerprint(def), [name, build(def, true)]]));
}

// ---------------------------------------------------------------------------------------------------------------------
// The moves. `step`: [from, to, metres]. `hit`: [from, to].
const DEFS = {
  // 1. Diagonal cut from the right shoulder down to the left hip; the right foot steps through.
  light1: {
    dur: .72, hit: [.20, .30], step: [.06, .26, .7], events: [[.18, 'swing', { n: 1 }], [.235, 'foot', { foot: 'R' }]],
    L: { at: [.11, .17], steps: [{ t0: .42, t1: .62, to: [.14, .20], lift: .04 }] },
    R: { at: [-.14, -.20], steps: [{ t0: .05, t1: .235, to: [-.11, .27], lift: .075 }] },
    keys: [
      { t: 0, hy: -.05, hz: -.02, hw: -16, sw: -6, cw: -8, ga: -58, gr: .38, gy: 1.20, a: -92, pl: -40, pp: 8, la: 30, lr: .34, ly: 1.16, Ly: 6, Ry: -34 },
      { t: .11, hy: -.03, hz: -.08, hw: -36, hr: 3, sp: -2, sw: -12, cp: -5, cw: -17, cr: 5, ga: -100, gr: .36, gy: 1.54, a: -158, pl: -38, pp: 0, su: .04, la: 12, lr: .44, ly: 1.30, Ry: -30 },
      { t: .20, hy: -.09, hz: .05, hw: -4, hr: 0, sp: 6, sw: 1, cp: 6, cw: 2, cr: 0, ga: -38, gr: .58, gy: 1.38, a: -84, pl: -36, su: .02, sf: .04, la: 48, lr: .36, ly: 1.18, Lp: 14, Ry: -14 },
      { t: .25, hy: -.13, hz: .10, hw: 15, sp: 10, sw: 7, cp: 11, cw: 9, cr: -4, ga: 3, gr: .69, gy: 1.17, a: 0, pl: -36, sf: .05, la: 78, lr: .36, ly: 1.04, Lp: 26, Ry: -8 },
      { t: .30, hy: -.14, hz: .11, hw: 28, sp: 11, sw: 10, cp: 13, cw: 14, cr: -6, ga: 39, gr: .57, gy: 1.00, a: 74, la: 100, lr: .36, ly: .98, Lp: 34, Ry: -6 },
      { t: .375, hy: -.13, hz: .10, hw: 34, sp: 10, sw: 12, cp: 12, cw: 17, cr: -7, ga: 62, gr: .43, gy: .92, a: 124, sf: .02, la: 112, lr: .37, ly: .98, Lp: 38 },
      { t: .46, hy: -.12, hz: .08, hw: 33, sp: 9, sw: 11, cp: 10, cw: 15, ga: 66, gr: .41, gy: .92, a: 132, la: 108, lr: .37, ly: 1.0, Lp: 30, e: 'stop' },
      { t: .72, hy: -.075, hz: 0, hp: 0, hw: -18, hr: 0, sp: 3, sw: 1, sr: 0, cp: 3, cw: 1, cr: 0, ga: -26, gr: .35, gy: 1.09, a: 0, pl: 0, pp: 37, tw: 0, w: 1, su: 0, sf: 0, Ly: 8, Lp: 0, Ry: -38, Rp: 0, e: 'stop' },
    ],
  },

  // 2. Backhand out of the first cut, left to right, slightly rising; the left foot steps through.
  light2: {
    dur: .70, hit: [.18, .28], step: [.04, .24, .7], cut: -1, events: [[.16, 'swing', { n: 2 }], [.215, 'foot', { foot: 'L' }]],
    L: { at: [.13, -.40], steps: [{ t0: .02, t1: .215, to: [.12, .27], lift: .07 }] },
    R: { at: [-.11, .27], steps: [{ t0: .42, t1: .60, to: [-.17, -.20], lift: .03 }] },
    keys: [
      { t: 0, hy: -.12, hz: .06, hw: 33, sp: 9, sw: 11, cp: 10, cw: 15, cr: -6, ga: 64, gr: .42, gy: .96, a: 128, pl: -20, pp: 0, la: 100, lr: .36, ly: 1.02, Lp: 30, Ry: -6, Ly: 8 },
      { t: .09, hy: -.10, hz: -.04, hw: 42, sp: 6, sw: 14, cp: 4, cw: 20, cr: -4, ga: 80, gr: .40, gy: 1.16, a: 152, pl: -13, la: 70, lr: .34, ly: 1.12, Lp: 20 },
      { t: .18, hy: -.10, hz: .05, hw: 12, sp: 6, sw: 5, cp: 5, cw: 8, cr: 0, ga: 34, gr: .56, gy: 1.17, a: 78, pl: -9, la: 88, lr: .42, ly: 1.14, Lp: 0, Rp: 14 },
      { t: .23, hy: -.12, hz: .09, hw: -8, sp: 5, sw: -4, cp: 4, cw: -5, cr: 3, ga: -6, gr: .70, gy: 1.21, a: 0, pl: -10, sf: .04, la: 104, lr: .48, ly: 1.16, Rp: 24, Ry: -14 },
      { t: .28, hy: -.12, hz: .09, hw: -24, sp: 3, sw: -9, cp: 2, cw: -12, cr: 5, ga: -44, gr: .66, gy: 1.27, a: -72, pl: -13, la: 112, lr: .52, ly: 1.18, Rp: 32, Ry: -22 },
      { t: .355, hy: -.10, hz: .07, hw: -32, sp: 1, sw: -11, cp: -1, cw: -15, cr: 6, ga: -76, gr: .56, gy: 1.36, a: -122, pl: -17, la: 110, lr: .50, ly: 1.16, Rp: 34, Ry: -30 },
      { t: .44, hy: -.09, hz: .05, hw: -32, sw: -11, cp: -1, cw: -14, ga: -82, gr: .52, gy: 1.38, a: -132, la: 104, lr: .46, ly: 1.12, Rp: 24, e: 'stop' },
      { t: .70, hy: -.075, hz: 0, hp: 0, hw: -18, hr: 0, sp: 3, sw: 1, sr: 0, cp: 3, cw: 1, cr: 0, ga: -26, gr: .35, gy: 1.09, a: 0, pl: 0, pp: 37, tw: 0, w: 1, su: 0, sf: 0, Ly: 8, Lp: 0, Ry: -38, Rp: 0, e: 'stop' },
    ],
  },

  // 3. The finisher: both hands, straight overhead, all the weight behind it. The blade bites into the snow.
  light3: {
    dur: .92, hit: [.30, .42], step: [.16, .36, 1.1], cut: -1, look: .15,
    events: [[.27, 'swing', { n: 3 }], [.345, 'foot', { foot: 'R', hard: 1 }], [.42, 'ground', { at: 'tip', power: .35 }]],
    L: { at: [.12, .24], steps: [{ t0: .20, t1: .40, to: [.13, -.40], lift: .03 }, { t0: .62, t1: .82, to: [.14, .20], lift: .04 }] },
    R: { at: [-.14, -.30], steps: [{ t0: .08, t1: .345, to: [-.11, .34], lift: .16 }] },
    keys: [
      { t: 0, hy: -.09, hz: .04, hw: -28, sw: -10, cw: -12, cr: 4, ga: -72, gr: .54, gy: 1.36, a: 118, pl: 163, pp: 0, tw: 180, w: 0, la: 40, lr: .36, ly: 1.24, Ly: 6, Ry: -30, Rp: 22 },
      { t: .11, hy: -.07, hz: -.05, hw: -20, sp: -4, sw: -5, cp: -8, cw: -7, cr: 2, ga: -36, gr: .30, gy: 1.68, a: 132, pl: 112, tw: 50, w: 1, su: .06, Rp: 18, Ry: -22 },
      { t: .23, hy: .02, hz: -.04, hp: -6, hw: -9, sp: -9, sw: -2, cp: -14, cw: -2, cr: 0, ga: -14, gr: .17, gy: 1.86, a: 168, pl: 92, tw: 0, w: 1, su: .09, up: .05, Rp: 0, Ry: -14, Lp: 10 },
      { t: .30, hy: -.06, hz: .06, hp: 2, hw: -2, sp: 4, sw: 0, cp: 4, cw: 0, ga: -8, gr: .46, gy: 1.76, a: 84, pl: 90, w: 1, su: .06, sf: .03, up: .02, Lp: 34, Ry: -8 },
      { t: .36, hy: -.19, hz: .15, hp: 9, hw: 4, sp: 14, cp: 17, cw: 2, ga: -3, gr: .66, gy: 1.24, a: 8, pl: 90, w: 1, su: 0, sf: .05, up: 0, Lp: 44 },
      { t: .42, hy: -.29, hz: .18, hp: 13, hw: 7, sp: 18, cp: 23, cw: 3, ga: 2, gr: .56, gy: .78, a: -44, pl: 90, w: 1, sf: .04, Lp: 50, e: 'hit' },
      { t: .47, hy: -.315, hz: .175, hp: 14, sp: 19, cp: 24, gy: .755, a: -43, Lp: 50 },
      { t: .58, hy: -.28, hz: .15, hp: 12, sp: 16, cp: 20, gy: .80, a: -39, Lp: 44 },
      { t: .92, hy: -.075, hz: 0, hp: 0, hw: -18, hr: 0, sp: 3, sw: 1, sr: 0, cp: 3, cw: 1, cr: 0, ga: -26, gr: .35, gy: 1.09, a: 0, pl: 0, pp: 37, tw: 0, w: 1, su: 0, sf: 0, Ly: 8, Lp: 0, Ry: -38, Rp: 0, e: 'stop' },
    ],
  },

  // Hold the button: the first tenth of a second is the light cut's, then the left hand joins and he coils up.
  // From .30 on he gathers strength, trembling harder the longer it is held (the controller stays in this clip).
  heavy: {
    dur: 1.7, look: .4, events: [[.20, 'grip']],
    L: { at: [.11, .17], steps: [{ t0: .10, t1: .24, to: [.12, .27], lift: .03 }] },
    R: { at: [-.14, -.20], steps: [{ t0: .02, t1: .14, to: [-.16, -.26], lift: .02 }] },
    keys: [
      { t: 0, hy: -.05, hz: -.02, hw: -16, sw: -6, cw: -8, ga: -58, gr: .38, gy: 1.20, a: -92, pl: -40, pp: 8, la: 30, lr: .34, ly: 1.16, Ly: 6, Ry: -34 },
      { t: .11, hy: -.05, hz: -.08, hw: -34, hr: 3, sp: -2, sw: -11, cp: -5, cw: -16, cr: 5, ga: -92, gr: .36, gy: 1.52, a: -150, pl: -46, pp: 0, su: .04, la: -10, lr: .38, ly: 1.34, Ry: -40 },
      { t: .20, hy: -.10, hz: -.13, hw: -42, hr: 4, sp: -3, sw: -13, cp: -6, cw: -18, cr: 6, ga: -72, gr: .31, gy: 1.60, a: -158, pl: -58, w: 1, su: .06, Ry: -46, Lp: 10 },
      { t: .30, hy: -.13, hz: -.15, hw: -45, hr: 5, sp: -3, sw: -14, cp: -6, cw: -19, cr: 7, ga: -70, gr: .30, gy: 1.62, a: -163, pl: -60, w: 1, su: .07, Ry: -48, Lp: 16, e: 'stop' },
      ...Array.from({ length: 28 }, (_, i) => {
        const f = i / 27, s = i % 2 ? 1 : -1, q = .25 + .75 * f;
        return { t: .35 + i * .05, hy: -.135 - .035 * f + .004 * s * q, hw: -45 - 5 * f + .5 * s * q, cp: -6 - 3 * f, gy: 1.62 + .02 * f + .005 * s * q, a: -163 - 5 * f + 1.5 * s * q, pl: -60 + .8 * s * q, su: .07 + .02 * f, Lp: 16 + 8 * f, e: 'stop' };
      }),
    ],
  },

  // Let go: one enormous cut out of the coil, driven by both legs, buried in the ground at the end.
  heavyRelease: {
    dur: .70, hit: [.10, .24], step: [0, .20, 1.2], look: .1,
    events: [[.07, 'swing', { n: 4 }], [.185, 'foot', { foot: 'R', hard: 1 }], [.24, 'ground', { at: 'tip', power: .8 }]],
    L: { at: [.12, .27], steps: [{ t0: .04, t1: .20, to: [.14, -.42], lift: .03 }, { t0: .44, t1: .62, to: [.14, .20], lift: .04 }] },
    R: { at: [-.16, -.26], steps: [{ t0: .0, t1: .185, to: [-.11, .40], lift: .12 }] },
    keys: [
      { t: 0, hy: -.13, hz: -.13, hw: -45, hr: 5, sp: -3, sw: -14, cp: -6, cw: -19, cr: 7, ga: -70, gr: .30, gy: 1.62, a: -163, pl: -60, w: 1, su: .07, Ly: 6, Ry: -48, Lp: 16 },
      { t: .045, hy: -.09, hz: -.04, hw: -26, sp: -4, sw: -12, cp: -6, cw: -17, cr: 5, ga: -58, gr: .34, gy: 1.72, a: -142, pl: -63, up: .02 },
      { t: .10, hy: -.10, hz: .08, hw: -4, hr: 0, sp: 4, sw: -2, cp: 5, cw: -2, cr: 0, ga: -26, gr: .52, gy: 1.66, a: -72, pl: -66, sf: .04, up: .02, Lp: 40, Ry: -16 },
      { t: .165, hy: -.22, hz: .18, hp: 8, hw: 14, sp: 14, sw: 5, cp: 17, cw: 7, cr: -4, ga: 3, gr: .68, gy: 1.18, a: 0, pl: -66, su: .02, up: 0, Lp: 52, Ry: -8 },
      { t: .24, hy: -.34, hz: .21, hp: 13, hw: 25, sp: 18, sw: 8, cp: 24, cw: 10, cr: -7, ga: 20, gr: .57, gy: .74, a: 48, pl: -66, su: 0, Lp: 58, e: 'hit' },
      { t: .30, hy: -.365, hz: .205, hp: 14, hw: 27, sp: 19, cp: 25, gy: .71, a: 47, Lp: 58 },
      { t: .44, hy: -.32, hz: .17, hp: 12, hw: 26, sp: 16, cp: 21, gy: .77, a: 43, Lp: 48 },
      { t: .70, hy: -.075, hz: 0, hp: 0, hw: -18, hr: 0, sp: 3, sw: 1, sr: 0, cp: 3, cw: 1, cr: 0, ga: -26, gr: .35, gy: 1.09, a: 0, pl: 0, pp: 37, tw: 0, w: 1, su: 0, sf: 0, Ly: 8, Lp: 0, Ry: -38, Rp: 0, e: 'stop' },
    ],
  },

  // The same cut after a full charge: he leaves the ground with it, and the snow feels it when he lands.
  heavyFull: {
    dur: .70, hit: [.10, .24], step: [0, .20, 1.2], look: .1,
    events: [[.03, 'jump'], [.07, 'swing', { n: 9 }], [.20, 'foot', { foot: 'R', hard: 1 }], [.24, 'ground', { at: 'tip', power: 1 }]],
    L: { at: [.12, .27], steps: [{ t0: .02, t1: .22, to: [.14, -.44], lift: .08 }, { t0: .48, t1: .64, to: [.14, .20], lift: .04 }] },
    R: { at: [-.16, -.26], steps: [{ t0: .0, t1: .20, to: [-.11, .42], lift: .20 }] },
    keys: [
      { t: 0, hy: -.17, hz: -.15, hw: -50, hr: 5, sp: -3, sw: -14, cp: -9, cw: -19, cr: 7, ga: -70, gr: .30, gy: 1.64, a: -168, pl: -60, w: 1, su: .09, Ly: 6, Ry: -48, Lp: 24 },
      { t: .045, hy: -.03, hz: -.02, hp: -6, hw: -24, sp: -9, sw: -10, cp: -13, cw: -14, cr: 4, ga: -46, gr: .26, gy: 1.86, a: -152, pl: -66, su: .10, up: .13, Lp: 46 },
      { t: .10, hy: -.04, hz: .08, hp: 0, hw: -3, hr: 0, sp: 1, sw: -2, cp: 2, cw: -2, cr: 0, ga: -20, gr: .50, gy: 1.80, a: -76, pl: -70, sf: .04, up: .19, Lp: 54, Ry: -16 },
      { t: .165, hy: -.21, hz: .19, hp: 10, hw: 14, sp: 16, sw: 5, cp: 20, cw: 7, cr: -4, ga: 3, gr: .68, gy: 1.20, a: 0, pl: -70, su: .02, up: .06, Lp: 56, Ry: -8 },
      { t: .24, hy: -.42, hz: .23, hp: 16, hw: 25, sp: 21, sw: 8, cp: 28, cw: 10, cr: -7, ga: 17, gr: .57, gy: .68, a: 38, pl: -70, su: 0, up: 0, Lp: 62, e: 'hit' },
      { t: .30, hy: -.45, hz: .22, hp: 17, hw: 27, sp: 22, cp: 29, gy: .655, a: 37, Lp: 62 },
      { t: .46, hy: -.40, hz: .18, hp: 14, hw: 26, sp: 19, cp: 25, gy: .71, a: 36, Lp: 54 },
      { t: .70, hy: -.075, hz: 0, hp: 0, hw: -18, hr: 0, sp: 3, sw: 1, cp: 3, cw: 1, cr: 0, ga: -26, gr: .35, gy: 1.09, a: 0, pl: 0, pp: 37, w: 1, su: 0, sf: 0, Ly: 8, Lp: 0, Ry: -38, Rp: 0, e: 'stop' },
    ],
  },

  // Out of a sprint: a leap, both hands, coming down with the blade.
  sprintAttack: {
    dur: .88, hit: [.30, .44], step: [.08, .38, 2.6], cut: -1, look: .15,
    events: [[.09, 'jump'], [.28, 'swing', { n: 5 }], [.375, 'foot', { foot: 'R', hard: 1 }], [.44, 'ground', { at: 'tip', power: .6 }]],
    L: { at: [.11, .10], steps: [{ t0: .11, t1: .37, to: [.13, -.42], lift: .22 }, { t0: .62, t1: .80, to: [.14, .20], lift: .04 }] },
    R: { at: [-.12, -.34], steps: [{ t0: .0, t1: .20, to: [-.10, .30, .16], lift: .18 }, { t0: .20, t1: .375, to: [-.11, .36], lift: .0 }] },
    keys: [
      { t: 0, hy: -.10, hz: .06, hp: 10, hw: -16, sp: 8, sw: -6, cp: 6, cw: -8, ga: -64, gr: .42, gy: 1.06, a: 128, pl: 60, w: .4, la: 40, lr: .38, ly: 1.12, Ly: 4, Ry: -12, Rp: 40, Lp: 6 },
      { t: .10, hy: -.02, hz: .04, hp: -2, hw: -14, sp: -3, sw: -4, cp: -6, cw: -6, ga: -34, gr: .30, gy: 1.62, a: 134, pl: 82, w: 1, su: .06, up: .04, Lp: 44, Rp: 6 },
      { t: .21, hy: .03, hz: -.02, hp: -8, hw: -7, sp: -11, sw: -1, cp: -17, cw: -1, ga: -14, gr: .16, gy: 1.88, a: 172, pl: 88, w: 1, su: .10, up: .44, Lp: 58, Rp: -10 },
      { t: .30, hy: -.05, hz: .05, hp: 4, hw: -1, sp: 6, sw: 0, cp: 5, cw: 0, ga: -7, gr: .48, gy: 1.76, a: 86, pl: 90, w: 1, su: .06, sf: .04, up: .24, Lp: 50, Rp: -14 },
      { t: .37, hy: -.21, hz: .15, hp: 11, hw: 4, sp: 16, cp: 19, cw: 2, ga: -2, gr: .67, gy: 1.20, a: 6, pl: 90, su: 0, sf: .05, up: 0, Lp: 54, Rp: 0 },
      { t: .44, hy: -.38, hz: .19, hp: 15, hw: 7, sp: 20, cp: 25, cw: 3, ga: 2, gr: .56, gy: .72, a: -42, pl: 90, sf: .04, Lp: 58, e: 'hit' },
      { t: .50, hy: -.41, hz: .185, hp: 16, sp: 21, cp: 26, gy: .69, a: -41, Lp: 58 },
      { t: .62, hy: -.35, hz: .15, hp: 13, sp: 17, cp: 21, gy: .75, a: -37, Lp: 48 },
      { t: .88, hy: -.075, hz: 0, hp: 0, hw: -18, hr: 0, sp: 3, sw: 1, sr: 0, cp: 3, cw: 1, cr: 0, ga: -26, gr: .35, gy: 1.09, a: 0, pl: 0, pp: 37, tw: 0, w: 1, su: 0, sf: 0, Ly: 8, Lp: 0, Ry: -38, Rp: 0, e: 'stop' },
    ],
  },

  // Out of a roll: a low cut that rises with the body, from the snow up to the left shoulder.
  rollAttack: {
    dur: .66, hit: [.16, .27], step: [.02, .22, .9], events: [[.14, 'swing', { n: 6 }], [.20, 'foot', { foot: 'R' }]],
    L: { at: [.13, .20], steps: [{ t0: .05, t1: .19, to: [.13, -.36], lift: .065 }, { t0: .40, t1: .58, to: [.14, .20], lift: .04 }] },
    R: { at: [-.15, -.22], steps: [{ t0: .02, t1: .20, to: [-.11, .30], lift: .05 }] },
    keys: [
      { t: 0, hy: -.46, hz: -.03, hp: 14, hw: -22, sp: 16, sw: -8, cp: 14, cw: -10, ga: -84, gr: .44, gy: .62, a: -112, pl: 24, la: 28, lr: .40, ly: .74, Ly: 6, Ry: -30, Rp: 34 },
      { t: .08, hy: -.46, hz: -.06, hp: 14, hw: -40, sp: 16, sw: -13, cp: 13, cw: -17, cr: 5, ga: -108, gr: .46, gy: .60, a: -146, pl: 26, la: 10, lr: .44, ly: .86, Rp: 24 },
      { t: .16, hy: -.37, hz: .05, hp: 10, hw: -8, sp: 12, sw: 0, cp: 10, cw: 0, cr: 0, ga: -46, gr: .62, gy: .74, a: -84, pl: 28, sf: .04, la: 52, lr: .38, ly: .94, Lp: 26, Rp: 0, Ry: -14 },
      { t: .215, hy: -.25, hz: .10, hp: 6, hw: 14, sp: 7, sw: 7, cp: 5, cw: 9, cr: -2, ga: 0, gr: .68, gy: .99, a: 0, pl: 31, la: 84, lr: .40, ly: 1.02, Lp: 36, Ry: -8 },
      { t: .27, hy: -.15, hz: .11, hp: 2, hw: 27, sp: 1, sw: 10, cp: -2, cw: 14, cr: -4, ga: 38, gr: .55, gy: 1.27, a: 74, pl: 34, su: .04, la: 104, lr: .42, ly: 1.04, Lp: 42 },
      { t: .345, hy: -.09, hz: .09, hp: 0, hw: 33, sp: -3, sw: 12, cp: -6, cw: 17, cr: -5, ga: 62, gr: .42, gy: 1.47, a: 126, pl: 36, su: .07, la: 110, lr: .42, ly: 1.03, Lp: 40 },
      { t: .43, hy: -.08, hz: .07, hw: 32, sp: -3, sw: 11, cp: -5, cw: 15, ga: 66, gr: .40, gy: 1.50, a: 136, la: 106, lr: .40, ly: 1.03, Lp: 28, e: 'stop' },
      { t: .66, hy: -.075, hz: 0, hp: 0, hw: -18, hr: 0, sp: 3, sw: 1, sr: 0, cp: 3, cw: 1, cr: 0, ga: -26, gr: .35, gy: 1.09, a: 0, pl: 0, pp: 37, tw: 0, w: 1, su: 0, sf: 0, Ly: 8, Lp: 0, Ry: -38, Rp: 0, e: 'stop' },
    ],
  },

  // After a deflect: he rides the recoil all the way round and the blade comes with him.
  counter: {
    dur: .74, hit: [.15, .27], step: [.01, .21, .8], look: 0,
    events: [[.05, 'spin'], [.13, 'swing', { n: 7 }], [.215, 'foot', { foot: 'L' }]],
    L: { at: [.11, .17], steps: [{ t0: .07, t1: .215, to: [.15, .24], lift: .05 }] },
    R: { at: [-.14, -.20], steps: [{ t0: .0, t1: .115, to: [.05, .20], lift: .05 }, { t0: .17, t1: .30, to: [-.15, -.30], lift: .02 }] },
    keys: [
      { t: 0, turn: 0, hy: -.08, hz: 0, hw: 4, sw: 4, cw: 6, ga: -8, gr: .40, gy: 1.24, a: -40, pl: -8, pp: 0, la: 44, lr: .34, ly: 1.16, Ly: 8, Ry: -34 },
      { t: .045, turn: 74, nw: 34, hy: -.13, hw: -8, sp: 4, sw: -8, cp: 4, cw: -10, ga: -52, gr: .36, gy: 1.22, a: -104, pl: -10, la: 20, lr: .32, ly: 1.16, Ly: 60, Ry: 60, Lp: 30 },
      { t: .10, turn: 205, nw: 48, hy: -.17, hz: .02, hw: -14, sp: 6, sw: -10, cp: 5, cw: -14, cr: 3, ga: -78, gr: .42, gy: 1.22, a: -122, pl: -11, la: 26, lr: .34, ly: 1.14, Ly: 150, Ry: 150, Lp: 40 },
      { t: .15, turn: 304, nw: 22, hy: -.17, hz: .05, hw: -8, sp: 6, sw: -3, cp: 6, cw: -4, ga: -44, gr: .60, gy: 1.20, a: -82, pl: -12, sf: .04, la: 56, lr: .38, ly: 1.12, Ly: 300, Ry: 250, Lp: 20, Rp: 30 },
      { t: .21, turn: 352, nw: 0, hy: -.16, hz: .09, hw: 8, sp: 6, sw: 5, cp: 6, cw: 7, cr: -2, ga: -2, gr: .70, gy: 1.17, a: 0, pl: -12, la: 88, lr: .44, ly: 1.10, Ly: 366, Ry: 318, Lp: 0, Rp: 36 },
      { t: .27, turn: 362, hy: -.15, hz: .10, hw: 24, sp: 6, sw: 10, cp: 6, cw: 14, cr: -4, ga: 40, gr: .58, gy: 1.12, a: 76, pl: -13, la: 104, lr: .46, ly: 1.08, Ly: 372, Ry: 326, Rp: 30 },
      { t: .35, turn: 360, hy: -.13, hz: .08, hw: 34, sp: 5, sw: 12, cp: 5, cw: 17, cr: -5, ga: 64, gr: .44, gy: 1.07, a: 128, la: 108, lr: .42, ly: 1.06, Ry: 328, Rp: 20 },
      { t: .43, hy: -.12, hz: .06, hw: 33, sw: 11, cw: 15, ga: 68, gr: .42, gy: 1.07, a: 136, la: 104, lr: .40, ly: 1.05, Rp: 10, e: 'stop' },
      { t: .74, turn: 360, hy: -.075, hz: 0, hp: 0, hw: -18, hr: 0, sp: 3, sw: 1, sr: 0, cp: 3, cw: 1, cr: 0, ga: -26, gr: .35, gy: 1.09, a: 0, pl: 0, pp: 37, tw: 0, w: 1, su: 0, sf: 0, Ly: 368, Lp: 0, Ry: 322, Rp: 0, e: 'stop' },
    ],
  },

  // The answer to a perfect dodge: he is suddenly there. A thrust with the whole body behind the point, torn upwards and out.
  lunge: {
    dur: .74, hit: [.13, .25], step: [0, .19, 1.7], look: .1,
    events: [[.02, 'dash'], [.11, 'swing', { n: 10 }], [.17, 'foot', { foot: 'R', hard: 1 }], [.18, 'stab', { at: 'tip' }]],
    L: { at: [.12, .10], steps: [{ t0: .03, t1: .20, to: [.13, -.62], lift: .03 }, { t0: .42, t1: .64, to: [.14, .20], lift: .05 }] },
    R: { at: [-.15, -.26], steps: [{ t0: 0, t1: .17, to: [-.10, .46], lift: .09 }] },
    keys: [
      { t: 0, hy: -.20, hz: -.10, hp: 8, hw: -40, sp: 6, sw: -13, cp: 5, cw: -18, ga: -98, gr: .34, gy: .98, a: 4, pl: 0, pp: 9, tw: 90, la: 14, lr: .50, ly: 1.24, Ly: 6, Ry: -46 },
      { t: .06, hy: -.24, hz: -.02, hp: 14, hw: -44, sp: 9, sw: -14, cp: 7, cw: -19, ga: -96, gr: .32, gy: 1.02, a: 4, pp: 8, tw: 90, la: 10, lr: .56, ly: 1.24, Lp: 24, Ry: -30 },
      { t: .13, hy: -.27, hz: .14, hp: 15, hw: -8, sp: 9, sw: -1, cp: 7, cw: -2, ga: -30, gr: .52, gy: 1.16, a: 1, pp: 9, tw: 90, sf: .05, la: 74, lr: .40, ly: 1.12, Lp: 46, Ry: -10 },
      { t: .18, hy: -.29, hz: .22, hp: 15, hw: 20, sp: 8, sw: 9, cp: 6, cw: 14, ga: -4, gr: .72, gy: 1.27, a: 0, pp: 12, tw: 90, sf: .07, la: 118, lr: .52, ly: 1.16, Lp: 56, Ry: -4, e: 'hit' },
      { t: .22, hy: -.29, hz: .22, ga: -4, gr: .71, gy: 1.29, pp: 13, tw: 80, la: 122, lr: .54, ly: 1.18 },
      { t: .30, hy: -.20, hz: .14, hp: 4, hw: 6, sp: -2, sw: 2, cp: -6, cw: 3, ga: -16, gr: .60, gy: 1.62, a: 0, pp: 58, tw: 0, su: .06, sf: .03, la: 108, lr: .46, ly: 1.12, Lp: 44 },
      { t: .38, hy: -.14, hz: .06, hp: 0, hw: -14, sp: -4, sw: -5, cp: -7, cw: -7, ga: -42, gr: .48, gy: 1.66, a: 0, pp: 96, la: 84, lr: .38, ly: 1.08, Lp: 30, Ry: -16, e: 'stop' },
      { t: .74, hy: -.075, hz: 0, hp: 0, hw: -18, hr: 0, sp: 3, sw: 1, sr: 0, cp: 3, cw: 1, cr: 0, ga: -26, gr: .35, gy: 1.09, a: 0, pl: 0, pp: 37, tw: 0, w: 1, su: 0, sf: 0, Ly: 8, Lp: 0, Ry: -38, Rp: 0, e: 'stop' },
    ],
  },

  // Before the first blow: feet together, the blade upright before his face, then the sword low and wide, fist on the heart.
  salute: {
    dur: 2.1, look: .5, events: [[.24, 'foot', { foot: 'R' }], [.30, 'foot', { foot: 'L' }], [.42, 'raise'], [1.12, 'sweep'], [1.9, 'foot', { foot: 'R' }]],
    L: { at: [.14, .20], steps: [{ t0: .14, t1: .32, to: [.085, .05], lift: .03 }, { t0: 1.62, t1: 1.82, to: [.14, .20], lift: .035 }] },
    R: { at: [-.17, -.20], steps: [{ t0: .02, t1: .24, to: [-.085, .03], lift: .04 }, { t0: 1.70, t1: 1.94, to: [-.17, -.20], lift: .035 }] },
    keys: [
      { t: 0, hy: -.075, hw: -18, sp: 3, sw: 1, cp: 3, cw: 1, ga: -26, gr: .35, gy: 1.09, a: 0, pp: 37, w: 1, Ly: 8, Ry: -38 },
      { t: .30, hy: -.02, hw: -4, sp: 0, sw: 0, cp: -2, cw: 0, ga: -6, gr: .33, gy: 1.30, a: 0, pp: 84, w: 1, Ly: 14, Ry: -14 },
      { t: .48, hy: 0, hz: -.01, hw: 0, sp: -1, cp: -4, ga: -2, gr: .29, gy: 1.40, a: 0, pp: 91, w: 1, np: 2, su: .02, e: 'stop' },
      { t: .80, hy: 0, gy: 1.41, pp: 91, w: 1, np: 12, e: 'stop' },
      { t: .94, hy: -.01, ga: -14, gr: .33, gy: 1.42, a: 0, pp: 96, w: .5, np: 8, la: 14, lr: .22, ly: 1.26 },
      { t: 1.12, hy: -.03, hw: -6, sp: 3, sw: -3, cp: 4, cw: -4, ga: -52, gr: .52, gy: 1.16, a: -58, pp: 14, w: 0, np: 8, la: 8, lr: .185, ly: 1.27, su: 0 },
      { t: 1.26, hy: -.05, hz: -.03, hp: 5, hw: -8, sp: 13, sw: -3, cp: 14, cw: -4, ga: -72, gr: .50, gy: .90, a: -66, pp: -64, w: 0, np: 34, la: 6, lr: .18, ly: 1.27, e: 'stop' },
      { t: 1.56, hy: -.06, hz: -.035, hp: 6, sp: 15, cp: 16, gy: .89, a: -66, pp: -66, w: 0, np: 40, e: 'stop' },
      { t: 2.1, hy: -.075, hz: 0, hw: -18, sp: 3, sw: 1, cp: 3, cw: 1, ga: -26, gr: .35, gy: 1.09, a: 0, pl: 0, pp: 37, w: 1, np: 0, Ly: 8, Ry: -38, e: 'stop' },
    ],
  },

  // He is on his knee. Aim with the open hand, drive it in, both hands, lean on it, turn it, boot against him, rip it out.
  riposte: {
    dur: 1.6, hit: [.50, .60], step: null, look: .35,
    events: [[.30, 'breath'], [.47, 'swing', { n: 8 }], [.55, 'stab', { at: 'tip' }], [.56, 'foot', { foot: 'R', hard: 1 }], [.80, 'twist', { at: 'tip' }], [1.06, 'brace'], [1.17, 'rip', { at: 'tip' }], [1.34, 'foot', { foot: 'R' }]],
    L: { at: [.12, .16] },
    R: { at: [-.15, -.24], steps: [{ t0: .40, t1: .555, to: [-.12, .46], lift: .10 }, { t0: .94, t1: 1.06, to: [-.10, .62, .52], lift: .05 }, { t0: 1.14, t1: 1.34, to: [-.17, -.30], lift: .04 }] },
    keys: [
      { t: 0, hy: -.05, hw: -14, sw: -5, cw: -7, ga: -50, gr: .36, gy: 1.06, a: -4, pl: 0, pp: 34, la: 40, lr: .36, ly: 1.10, Ly: 6, Ry: -34 },
      { t: .24, hy: -.12, hz: -.14, hw: -44, sp: 2, sw: -13, cp: 2, cw: -18, ga: -92, gr: .30, gy: 1.16, a: 6, pp: 11, tw: 90, la: 8, lr: .60, ly: 1.36, Ry: -52, Lp: 0 },
      { t: .41, hy: -.17, hz: -.20, hw: -50, sp: 3, sw: -15, cp: 3, cw: -20, cr: 3, ga: -100, gr: .34, gy: 1.17, a: 6, pp: 11, tw: 90, la: 6, lr: .60, ly: 1.38, e: 'stop' },
      { t: .55, hy: -.20, hz: .22, hp: 6, hw: 18, sp: 6, sw: 9, cp: 5, cw: 14, cr: 0, ga: -3, gr: .70, gy: 1.32, a: -1, pp: 15, tw: 90, sf: .06, la: 70, lr: .36, ly: 1.12, Lp: 44, Ry: -10, e: 'hit' },
      { t: .63, hy: -.21, hz: .20, gr: .67, gy: 1.32, la: 46, lr: .42, ly: 1.20 },
      { t: .72, hy: -.20, hz: .14, hw: 8, sw: 4, cw: 5, sp: 8, cp: 8, ga: -4, gr: .58, gy: 1.31, w: 1, tw: 90 },
      { t: .82, hy: -.25, hz: .27, hp: 9, hw: 4, sp: 10, sw: 1, cp: 9, cw: 1, ga: -2, gr: .64, gy: 1.36, a: 0, pp: 20, tw: 10, w: 1, Lp: 54, e: 'hit' },
      { t: .94, hy: -.23, hz: .24, gr: .63, gy: 1.36, pp: 21, tw: 0, w: 1 },
      { t: 1.06, hy: -.14, hz: .08, hp: -6, hw: -4, sp: 4, sw: -3, cp: 6, cw: -4, ga: -5, gr: .60, gy: 1.32, pp: 18, w: 1, Lp: 6, Ry: 0, Rp: -30, e: 'stop' },
      { t: 1.12, hy: -.12, hz: .04, hp: -9, hw: -8, sp: 1, cp: 2, cw: -7, ga: -10, gr: .54, gy: 1.30, a: -4, pp: 16, w: 1, Rp: -34 },
      { t: 1.21, hy: -.10, hz: -.10, hp: -4, hw: -30, sp: 0, sw: -11, cp: -3, cw: -16, cr: 5, ga: -62, gr: .60, gy: 1.34, a: -82, pl: 14, pp: 4, tw: 0, w: 0, sf: 0, la: 34, lr: .46, ly: 1.24, Rp: 10, Ry: -20 },
      { t: 1.31, hy: -.14, hz: -.10, hp: 2, hw: -40, sp: 5, sw: -13, cp: 4, cw: -18, ga: -92, gr: .58, gy: .98, a: -112, pl: 24, la: 40, lr: .42, ly: 1.12, Rp: 0, Ry: -42 },
      { t: 1.42, hy: -.13, hz: -.07, hw: -38, sw: -12, cw: -16, ga: -94, gr: .54, gy: .92, a: -116, pl: 26, e: 'stop' },
      { t: 1.60, hy: -.075, hz: 0, hp: 0, hw: -18, hr: 0, sp: 3, sw: 1, sr: 0, cp: 3, cw: 1, cr: 0, ga: -26, gr: .35, gy: 1.09, a: 0, pl: 0, pp: 37, tw: 0, w: 1, su: 0, sf: 0, Ly: 8, Lp: 0, Ry: -38, Rp: 0, e: 'stop' },
    ],
  },
};

const clips = {};
for (const name of Object.keys(DEFS)) { clips[name] = build(DEFS[name]); clips[name].name = name; }

/** The same numbers for everyone else (trails, sound, combat): hit window, length, step, seconds and metres. */
export const ATTACK_TIMES = Object.fromEntries(Object.entries(DEFS).map(([k, d]) => [k, { dur: d.dur, hit: d.hit, step: d.step }]));
export default clips;
