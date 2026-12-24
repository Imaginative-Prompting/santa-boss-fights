// @module key=soot order=41
// Everything that smokes: he crumbles into soot, travels as soot, comes down out of the sky as soot, and burns from the inside.
// Clouds go through puffs.js (volumetric look), flakes and embers through the particle engine. G.soot (= G.smoke):
//   puff(pos, size, {heat, color, n, up})     a small belch of smoke
//   column(from, to, dur, {r, heat, rate})    smoke racing along a line: up into the sky, or down out of it
//   trail(obj | () => pos, on, {rate, size, heat, id})   smoke behind anything that moves; trail(sameObj, false) stops it
//   chimneySmoke(pos, on, ember 0..1, {size}) lasting smoke from an opening; call again to change it
//   vanish(pos, {h, dur})   he falls apart from the feet up; dash(from, to, dur)   the soot rushes along the snow; appear(pos, {h, r})
//   rise(pos, dur)   the column shoots up into the sky (call vanish too);  dive(pos, dur)   the thing that comes down: lands exactly at dur;  land(pos, r)
//   wisp(pos, dur, size)   a candle that was just blown out;  smolder(pos, dur, size, heat)   burnt ground;  steam(pos)
// Automatic: smoke from his body in phase 2, blown-out lamps, the workshop's chimneys, steam from the cup.
import { chimneys } from '../world/cathedral-plan.js';
import { LAMPS, TREE } from '../world/layout.js';

const SMOKY = [.24, .23, .24], PALE = [.42, .43, .46], TAU = Math.PI * 2, R = (a, b) => a + Math.random() * (b - a);
const xyz = (p, o) => { if (Array.isArray(p)) { o.x = p[0]; o.y = p[1]; o.z = p[2]; } else { o.x = p.x; o.y = p.y || 0; o.z = p.z; } return o; };

export default function create(G) {
  const jobs = [];                                   // {t, dur, rate, acc, fn(job, k 0..1), key, keep}
  const P = { x: 0, y: 0, z: 0 }, o = {};            // o: one reused spec object
  const S = () => G.puffs;
  const emit = (x, y, z, vx, vy, vz, s) => { const p = S(); if (!p) return; Object.assign(o, BASE, s); o.x = x; o.y = y; o.z = z; o.vx = vx; o.vy = vy; o.vz = vz; p.emit(o); };
  const BASE = { size0: 1, size1: 2.4, life: 1.2, color: 'soot', alpha: .92, heat: 0, cool: 2.4, drag: 2, rise: .6, wind: .5, spin: undefined, rot: undefined, f0: .13, f1: 1, grow: .5, fadeIn: .05, erode: .26, soft: .62, delay: 0, ground: true, keep: false };
  const q = () => (G.quality === 'low' ? .55 : G.quality === 'medium' ? .8 : 1);

  function job(dur, rate, fn, key, keep) {
    let j = key !== undefined ? jobs.find((e) => e.key === key) : null;
    if (!j) { j = {}; jobs.push(j); }
    Object.assign(j, { t: 0, dur, rate, acc: Math.random(), fn, key, keep: !!keep, dead: false });
    j.stop = () => { j.dead = true; };
    return j;
  }
  const flakes = (pos, n, speed, extra) => G.fx?.burst?.('soot', pos, { n: Math.round(n * q()), speed, ...extra });
  const embers = (pos, n, speed, extra) => G.fx?.burst?.('embers', pos, { n: Math.round(n * q()), speed, ...extra });
  const V = (x, y, z) => { const v = G.THREE ? new G.THREE.Vector3(x, y, z) : { x, y, z }; return v; };

  const api = {
    puff(pos, size = 1.4, k = {}) {
      xyz(pos, P); const n = k.n || 1, up = k.up ?? 2.7;
      for (let i = 0; i < n; i++) emit(P.x + R(-.2, .2) * size, P.y + R(-.1, .2) * size, P.z + R(-.2, .2) * size, R(-.5, .5), up * R(.7, 1.3), R(-.5, .5), { size0: size * .8, size1: size * R(2.2, 3.2), life: R(1.4, 2.2), heat: k.heat || 0, color: k.color || 'soot', alpha: k.alpha ?? .85, rise: 1.1, drag: 1, wind: .8, soft: .7, ground: false });
    },

    column(from, to, dur = .5, k = {}) {
      const a = xyz(from, {}), b = xyz(to, {}), r = k.r ?? .8, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz) || 1, sp = L / Math.max(.05, dur);
      return job(dur, (k.rate ?? Math.min(90, L / Math.max(.1, dur) * 1.1)) * q(), (j, t) => {
        const e = Math.min(1, t + R(-.04, .04)), v = sp * .22;
        emit(a.x + dx * e + R(-r, r) * .5, a.y + dy * e, a.z + dz * e + R(-r, r) * .5, dx / L * v + R(-1, 1), dy / L * v, dz / L * v + R(-1, 1),
          { size0: r * 1.5, size1: r * R(3, 4.2), life: R(.8, 1.3), heat: k.heat ?? .8, cool: 3, drag: 2.6, alpha: .95 });
      });
    },

    trail(src, on = true, k = {}) {
      const key = k.id ?? src;
      if (!on) { const j = jobs.find((e) => e.key === key); if (j) j.dead = true; return null; }
      const at = typeof src === 'function' ? src : src.isObject3D ? (() => { const e = src.matrixWorld.elements; P.x = e[12]; P.y = e[13]; P.z = e[14]; return P; }) : () => src;
      const size = k.size ?? 1, last = { x: 0, y: 0, z: 0, ok: false };
      return job(Infinity, (k.rate ?? 34) * q(), () => {
        const p = at(); if (!p) return; const m = last.ok ? Math.random() : 0;
        emit(p.x + (last.x - p.x) * m + R(-.15, .15) * size, p.y + (last.y - p.y) * m + R(-.15, .15) * size, p.z + (last.z - p.z) * m + R(-.15, .15) * size, R(-.4, .4), R(.1, .8), R(-.4, .4),
          { size0: size * .8, size1: size * 2.1, life: R(.6, 1), heat: k.heat ?? .5, cool: 3.4, color: k.color || 'soot', alpha: k.alpha ?? .85 });
        last.x = p.x; last.y = p.y; last.z = p.z; last.ok = true;
      }, key);
    },

    chimneySmoke(pos, on = true, ember = 0, k = {}) {
      const p = xyz(pos, {}), key = `c${p.x.toFixed(1)},${p.z.toFixed(1)}`, old = jobs.find((e) => e.key === key), size = k.size ?? 1.1;
      if (!on) { if (old) old.dead = true; return null; }
      if (old) { old.ember = ember; return old; }
      const j = job(Infinity, (k.rate ?? 9) * q(), (jj) => emit(p.x + R(-.2, .2) * size, p.y + .1, p.z + R(-.2, .2) * size, R(-.3, .3), R(2.2, 3.6), R(-.3, .3),
        { size0: size * .9, size1: size * R(2.8, 4), life: R(1.6, 2.4), heat: jj.ember * 1.5, cool: 1.9, drag: .8, rise: .9, wind: .75, alpha: .8, ground: false }), key);
      j.ember = ember; return j;
    },

    // ---------- he travels ----------
    vanish(pos, k = {}) {
      const p = xyz(pos, {}), h = k.h ?? 4.3, dur = k.dur ?? .3; let ring = true;
      flakes(V(p.x, h * .5, p.z), 46, 5); embers(V(p.x, h * .45, p.z), 26, 4);
      G.lights?.flash?.(V(p.x, 1.8, p.z), 0xff6a1e, 26, .3, 11); G.decals?.stamp?.('sootring', p.x, p.z, { size: 3.4, a: .8 });
      return job(dur, 88 * q() * (.3 / dur), (j, t) => {
        const a = R(0, TAU), rr = (1 - t * .45) * R(.1, 1.1), y = h * t * .92 + R(0, .5), c = Math.cos(a), s = Math.sin(a), sw = 3.4; // swirls round him, feet first
        emit(p.x + c * rr, y, p.z + s * rr, -s * sw - c * 1.6, R(1.5, 4), c * sw - s * 1.6, { size0: 1.5, size1: R(2.7, 3.6), life: R(.8, 1.3), heat: Math.random() < .45 ? R(1, 1.7) : .2, cool: 3.2, drag: 3, alpha: .98, rise: 1.6, f0: .12, f1: .8, erode: .2 });
        if (ring) { ring = false; for (let i = 0, n = Math.round(9 * q()); i < n; i++) { const b = (i + Math.random()) / n * TAU; emit(p.x + Math.cos(b) * .8, .35, p.z + Math.sin(b) * .8, Math.cos(b) * R(4, 6.5), .2, Math.sin(b) * R(4, 6.5), { size0: .9, size1: 2.7, life: R(.8, 1.2), drag: 3.4, rise: .1, heat: .5, cool: 4, alpha: .8 }); } }
      });
    },

    dash(from, to, dur = .35, k = {}) {     // `to` may still move; side = how far it swings out in a curve
      const a = xyz(from, {}), b = xyz(to, {}), side = k.side ?? 0, ph = R(0, TAU), L = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      return job(dur, Math.min(110, 26 + L * 3.4) * q() * (.35 / Math.max(.12, dur)), (j, t) => {
        xyz(to, b); const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz) || 1, nx = dz / L, nz = -dx / L;
        const e = Math.max(0, Math.min(1, t * t * (3 - 2 * t) + R(-.05, .02))), w = Math.sin(e * 9 + ph) * .6 * (k.wave ?? 1) + side * Math.sin(e * Math.PI), y = .7 + Math.sin(e * 6 + ph) * .35 + R(-.3, .9);
        emit(a.x + dx * e + nx * w, y, a.z + dz * e + nz * w, dx / L * 5 + R(-1, 1), R(-.2, 1), dz / L * 5 + R(-1, 1), { size0: 1.5, size1: R(2.1, 2.9), life: R(.5, .85), heat: R(1.0, 1.9), cool: 2.3, drag: 3.6, alpha: .95, rise: .3, soft: .8 });
        if (Math.random() < .3) embers(V(a.x + dx * e + nx * w, y, a.z + dz * e + nz * w), 3, 3);
      });
    },

    appear(pos, k = {}) {
      const p = xyz(pos, {}), h = k.h ?? 4.3, r = Math.min(1.15, k.r ?? 1), n = Math.round(17 * q());
      flakes(V(p.x, h * .45, p.z), 40, 8); embers(V(p.x, h * .4, p.z), 40, 9);
      G.lights?.flash?.(V(p.x, 2, p.z), 0xff7a2a, 30, .3, 12); G.decals?.stamp?.('sootring', p.x, p.z, { size: 4.2 * r });
      for (let i = 0; i < n; i++) { // torn open from the inside: hot first, gone quickly, so his next move stays readable
        const a = i * 2.39996, y = R(.4, h * .85), c = Math.cos(a), s = Math.sin(a), core = i % 4 === 0, sp = (core ? R(1.5, 3) : R(7.5, 11.5)) * r;
        emit(p.x + c * .5, y, p.z + s * .5, c * sp, R(-.5, 2.5), s * sp, { size0: 1.4 * r, size1: R(2.2, 3) * r, life: core ? R(.22, .34) : R(.42, .68), heat: core ? 1.5 : R(.2, 1.2), cool: 5, drag: 3.6, alpha: .95, f0: .16, f1: .9, erode: .24 });
      }
      for (let i = 0, m = Math.round(10 * q()); i < m; i++) { const b = (i + Math.random()) / m * TAU, sp = R(7, 10) * r; emit(p.x + Math.cos(b), .3, p.z + Math.sin(b), Math.cos(b) * sp, .1, Math.sin(b) * sp, { size0: .9, size1: 2.8 * r, life: R(.7, 1), drag: 3.6, rise: .1, heat: .4, cool: 5, alpha: .7 }); }
    },

    rise(pos, dur = .55, k = {}) {
      const p = xyz(pos, {}), top = k.h ?? 34;
      return job(dur, 62 * q(), (j, t) => {
        const y = 1 + top * t * t, w = .9 * (1 - t * .3), a = R(0, TAU);
        emit(p.x + Math.cos(a) * w, y, p.z + Math.sin(a) * w, -Math.sin(a) * 2, 13 * (1 - t * .4), Math.cos(a) * 2, { size0: 1.5 + t, size1: R(3, 4.4) + t * 2, life: R(.8, 1.3), heat: 1.1, cool: 3, drag: 2.2, alpha: .95, ground: false });
      });
    },

    // The tell: soot sifts down out of the sky where he will land. The last third is him.
    dive(pos, dur = 1.2, k = {}) {
      const p = xyz(pos, {}), at = k.follow, top = k.h ?? 36, fall = Math.min(.34, dur * .4), t0 = 1 - fall / dur; let head = 0;
      const j = job(dur, 80 * q(), (jj, t) => {
        if (at) xyz(at(), p);
        if (t < t0) { if ((head++ & 3) === 0) { const a = R(0, TAU), r = Math.sqrt(Math.random()) * 2.8; emit(p.x + Math.cos(a) * r, R(3, 9), p.z + Math.sin(a) * r, 0, R(-6.5, -4), 0, { size0: .8, size1: 2.1, life: R(.7, 1.1), alpha: .28 + .42 * t, heat: .7 * t, drag: .5, rise: -1.2, wind: .2, f0: .2, f1: .75, erode: .22 }); if ((head & 7) === 1) flakes(V(p.x + Math.cos(a) * r, 4.6, p.z + Math.sin(a) * r), 5, 1.6, { dir: V(0, -1, 0) }); } return; }
        const f = (t - t0) / (1 - t0), y = top * (1 - f * f) + 1.2;   // comes down like a stone, smoke tears off behind
        emit(p.x + R(-.7, .7), y + R(0, 3.4), p.z + R(-.7, .7), R(-1.5, 1.5), R(-9, -3), R(-1.5, 1.5), { size0: 1.7, size1: R(3, 4), life: R(.5, .9), heat: 2.1, cool: 3.4, drag: 2.5, alpha: .97, ground: false });
      });
      return j;
    },

    land(pos, r = 4) {
      const p = xyz(pos, {}), n = Math.round(20 * q()), s = r / 4;
      flakes(V(p.x, .8, p.z), 60, 10); embers(V(p.x, .6, p.z), 60, 12); G.decals?.stamp?.('sootring', p.x, p.z, { size: r * 1.7 }); G.lights?.flash?.(V(p.x, 1.6, p.z), 0xff7a2a, 80, .45, 18);
      for (let i = 0; i < n; i++) { const a = (i + Math.random()) / n * TAU, sp = R(9, 14) * s; emit(p.x + Math.cos(a) * .8, .5, p.z + Math.sin(a) * .8, Math.cos(a) * sp, R(0, 1.4), Math.sin(a) * sp, { size0: 1.4 * s, size1: R(3, 4.2) * s, life: R(.8, 1.35), drag: 3.1, heat: 1.5, cool: 4.4, alpha: .93, rise: .4 }); }
      for (let i = 0, m = Math.round(8 * q()); i < m; i++) emit(p.x + R(-.6, .6), R(.4, 1.5), p.z + R(-.6, .6), R(-2, 2), R(6, 12), R(-2, 2), { size0: 1.6 * s, size1: R(3, 4.4) * s, life: R(.9, 1.5), drag: 2.4, heat: 2.2, cool: 3.6, alpha: .95 });
    },

    // ---------- small ones ----------
    wisp(pos, dur = 2.6, size = .16, k = {}) {
      const p = xyz(pos, {}), col = k.color || SMOKY, al = k.alpha ?? .75; let a = R(0, 6);
      return job(dur, 13 * q(), (j, t) => { a += .5; emit(p.x + Math.sin(a) * .02, p.y, p.z, Math.sin(a) * .06, R(.5, .75), Math.cos(a) * .06, { size0: size * .7, size1: size * R(4, 6), life: R(1.5, 2.3), color: col, alpha: al * (1 - t * .6), soft: k.soft ?? .8, drag: .3, rise: .12, wind: .2, f0: .14, f1: .72, erode: .12, ground: false }); });
    },
    smolder(pos, dur = 4, size = 1, heat = .5) {
      const p = xyz(pos, {});
      return job(dur, 5 * q(), (j, t) => { const a = R(0, TAU), r = Math.sqrt(Math.random()) * size * .8; emit(p.x + Math.cos(a) * r, p.y + .1, p.z + Math.sin(a) * r, 0, R(.5, 1.1), 0, { size0: size * .35, size1: size * R(1.1, 1.7), life: R(1.3, 2.1), color: 'smoke', alpha: .5 * (1 - t * .8), heat: heat * (1 - t), cool: 2, rise: .5, wind: .8, f0: .2 }); });
    },
    steam(pos, n = 5, size = .22) {
      xyz(pos, P); const x = P.x, y = P.y, z = P.z;
      for (let i = 0; i < n; i++) emit(x + R(-.05, .05), y, z + R(-.05, .05), R(-.08, .08), R(.35, .6), R(-.08, .08), { size0: size * .5, size1: size * R(2.4, 3.4), life: R(.8, 1.3), color: PALE, alpha: .5, rise: .3, wind: .3, drag: .8, f0: .14, f1: .8, erode: .12, delay: i * .11, ground: false });
    },
    stopAll() { for (const j of jobs) if (!j.keep) j.dead = true; },
  };
  G.smoke = api;

  // ---------- what happens by itself ----------
  let burning = 0, far = false;
  const spots = [['clavL', .28, .25, -.42], ['clavR', -.28, .25, -.42], ['chest', 0, .55, -.55], ['hat1', 0, .1, -.1], ['spine', .35, .1, -.6], ['spine', -.35, .1, -.6]];
  function body(dt) { // he burns inside: smoke leaks from collar, shoulders and back, more of it the closer he is to the end
    const b = G.boss; if (!burning || !b || b.hidden || G.state === 'title') return;
    body.acc = (body.acc || 0) + dt * (7 + 9 * Math.min(1, Math.max(0, 1 - 2 * b.hp / (b.maxHp || 1)))) * burning * q(); if (body.acc > 3) body.acc = 3;
    while (body.acc >= 1) {
      body.acc--; const s = spots[(Math.random() * spots.length) | 0], n = b.bones?.[s[0]], sy = Math.sin(b.yaw || 0), cy = Math.cos(b.yaw || 0);
      const e = n?.matrixWorld?.elements, X = s[1], Z = s[3]; let x, y, z;
      if (e && e[13] > .5) { x = e[12]; y = e[13]; z = e[14]; } else { x = b.pos.x; y = 3.4; z = b.pos.z; }
      emit(x + X * cy + Z * sy, y + s[2], z - X * sy + Z * cy, R(-.4, .4) - sy * .5, R(1.1, 2.1), R(-.4, .4) - cy * .5, { size0: .5, size1: R(1.7, 2.5), life: R(1.1, 1.8), alpha: .62, heat: 1.15, cool: 3.3, rise: 1.1, wind: .8, drag: .9, ground: false });
    }
  }
  const on = (n, f) => G.bus?.on?.(n, f);
  on('p2:dark', () => {
    LAMPS.forEach((l, i) => G.after?.(.1 * i, () => api.wisp([l.x, l.y + .15, l.z], 4.5, .3, { color: [.12, .14, .2], alpha: .45, soft: .6 })));
    for (let i = 0; i < 12; i++) { const k = i / 11, h = TREE.h * (1 - k * .85), r = TREE.r * k * .8, a = i * 2.4; G.after?.(k, () => api.wisp([TREE.x + Math.cos(a) * r, h, TREE.z + Math.abs(Math.sin(a)) * r + 1], 2.4, .5, { color: [.075, .10, .17], alpha: .22, soft: .5 })); }
  });
  on('p2:ignite', () => { burning = Math.max(burning, .7); });
  on('p2:antlers', () => { const h = G.boss?.bones?.head?.matrixWorld?.elements; if (h) for (let i = 0; i < 9; i++) { const a = i * 2.4; emit(h[12], h[13] + .5, h[14], Math.cos(a) * R(2, 5), R(2, 6), Math.sin(a) * R(2, 5), { size0: .7, size1: 2.4, life: R(.7, 1.2), heat: 1.7, cool: 3.4, drag: 3 }); } });
  on('p2:roar', () => { burning = 1; const b = G.boss?.pos; if (b) G.puffs?.blow?.(b.x, b.z, 14, 14); });
  on('boss:phase', (e) => { if (e.n > 1 && !G.phase2) burning = 1; });
  on('impact', (e) => {
    const p = e.pos; if (!p) return; const pw = e.power ?? .6;
    G.puffs?.blow?.(p.x, p.z, 5 * pw, (e.r || 3) + 2);
    if (burning && pw > .55 && (e.kind === 'crozier' || e.kind === 'sack')) for (let i = 0, n = Math.round(6 * q()); i < n; i++) { const a = (i + Math.random()) / n * TAU; emit(p.x, .3, p.z, Math.cos(a) * R(3, 6), R(.5, 2), Math.sin(a) * R(3, 6), { size0: .7, size1: 2.2, life: R(.7, 1.1), heat: 1.1, cool: 3.8, drag: 3, alpha: .8 }); }
  });
  on('boss:hurt', (e) => { // cut him in phase 2 and the furnace vents through the wound
    const b = G.boss; if (burning < .3 || !b || !e.pos) return;
    const p = e.pos, dx = p.x - b.pos.x, dz = p.z - b.pos.z, d = Math.hypot(dx, dz) || 1, n = Math.round((e.heavy || e.crit ? 6 : 3) * q());
    for (let i = 0; i < n; i++) emit(p.x, p.y ?? 2, p.z, dx / d * R(1.5, 4) + R(-1, 1), R(.8, 2.8), dz / d * R(1.5, 4) + R(-1, 1), { size0: .3, size1: R(1.1, 1.7), life: R(.5, .85), heat: R(1.5, 2.3), cool: 4.5, drag: 3.2, alpha: .8, rise: 1.6, delay: i * .02, ground: false });
  });
  on('boss:death', () => { burning = Math.min(burning, .5); });
  on('kill:face', () => { burning = Math.min(burning, .16); });
  on('kill:letgo', () => { // the last of it leaves him: a thin breath off his back and shoulders, no cloud
    burning = 0; const e = G.boss?.bones?.chest?.matrixWorld?.elements, l = G.boss?.headPoint || G.boss?.pos; if (!e && !l) return;
    const x = e ? e[12] : l.x, y = Math.max(1.2, e ? e[13] + .35 : l.y), z = e ? e[14] : l.z;
    job(2, 8, (j, t) => emit(x + R(-.6, .6), y + R(-.25, .35), z + R(-.6, .6), R(-.12, .12), R(.7, 1.2), R(-.12, .12), { size0: .3, size1: R(1.3, 2), life: R(1.6, 2.5), color: [.30, .33, .40], alpha: .26 * (1 - t * .6), rise: .4, wind: .5, drag: .6, f0: .32, f1: .95, fadeIn: .3, erode: .3, soft: .42, ground: false }), 'last');
  });
  on('gift:blast', (e) => { if (e.pos && jobs.length < 26) api.smolder(e.pos, 3.4, Math.min(1.3, (e.r || 2.4) * .42), .8); });
  on('fire:out', (e) => { // rolled it out: hiss
    const p = e.pos; if (p) for (let i = 0; i < 6; i++) emit(p.x + R(-.35, .35), .4 + R(0, .5), p.z + R(-.35, .35), R(-.6, .6), R(1.1, 2.2), R(-.6, .6), { size0: .35, size1: R(1.1, 1.7), life: R(.8, 1.3), color: i & 1 ? PALE : SMOKY, alpha: .6, rise: .7, drag: 1.4, wind: .5, f0: .14, f1: .85, erode: .18, delay: i * .03, ground: false });
  });
  on('player:burn', (e) => { const p = e.pos; if (p) emit(p.x + R(-.15, .15), 1.1, p.z + R(-.15, .15), R(-.3, .3), R(.8, 1.4), R(-.3, .3), { size0: .3, size1: R(.9, 1.4), life: R(.7, 1.1), heat: .9, cool: 3, alpha: .6, rise: .8, wind: .6, ground: false }); });
  on('boss:breath', (e) => { // black smoke rolls off the end of the fire, and he goes on smoking from the mouth
    const dur = e.dur || 1, r = e.r || 6;
    job(dur + .8, 15 * q(), (j, t) => {
      const b = G.boss; if (!b || !b.pos) return; const yaw = (b.yaw || 0) + R(-.42, .42), h = b.headPoint, tail = j.t > dur, d = tail ? .7 : R(.5, 1.02) * r, sx = Math.sin(yaw), cz = Math.cos(yaw);
      if (tail && h) emit(h.x + sx * d, h.y - .25, h.z + cz * d, sx * .8, R(.4, .9), cz * .8, { size0: .35, size1: R(1.1, 1.6), life: R(.7, 1.1), heat: .7, alpha: .6, rise: 1.1, ground: false });
      else emit(b.pos.x + sx * d, R(.5, 1.6), b.pos.z + cz * d, sx * R(2, 4), R(.8, 2.2), cz * R(2, 4), { size0: .9, size1: R(2.2, 3), life: R(.8, 1.3), heat: 1.5, cool: 3.6, alpha: .7, rise: 1.5, drag: 1.6 });
    });
  });
  on('sleigh:wreck', (e) => { const p = e.pos; if (!p) return; api.puff([p.x, .8, p.z], 2.6, { n: 9, heat: 1.6, up: 3.4 }); api.smolder([p.x, .2, p.z], 9, 2.2, 1.1); });
  const cup = (on2) => (e) => {
    const j = jobs.find((k) => k.key === 'cup'); if (j) j.dead = true; const p = e?.pos; if (!on2 || !p) return; const x = p.x, y = (p.y || 0) + .12, z = p.z;
    job(60, 5, () => emit(x, y, z, R(-.05, .05), R(.3, .5), R(-.05, .05), { size0: .12, size1: R(.4, .65), life: R(1.1, 1.7), color: PALE, alpha: .42, rise: .15, wind: .22, drag: .5, f0: .14, f1: .8, erode: .12, ground: false }), 'cup');
  };
  on('offering:placed', cup(true)); on('offering:drink', cup(false)); on('offering:done', cup(false));
  on('offering:boiled', (e) => { cup(false)(); const p = e.pos; if (p) for (let i = 0; i < 9; i++) emit(p.x, (p.y || 0) + .2, p.z, R(-.7, .7), R(1.6, 3.4), R(-.7, .7), { size0: .3, size1: R(1.2, 2), life: R(.9, 1.6), color: PALE, alpha: .6, rise: .5, drag: 1.7, f0: .14, erode: .16, delay: i * .05, ground: false }); });
  on('player:healstart', () => { const p = G.player; if (p) G.after?.(.35, () => { if (p.state === 'heal' || true) api.steam([p.pos.x + Math.sin(p.yaw) * .3, 1.52, p.pos.z + Math.cos(p.yaw) * .3]); }); });

  function workshop() { // six slow plumes far behind him, tilted by the wind
    for (const c of chimneys) job(Infinity, .62, () => emit(c.x, c.y + .4, c.z, R(-.3, .3), R(1.6, 2.4), R(-.3, .3), { size0: c.r * 2.2, size1: R(9, 13), life: R(8, 11), color: 'smoke', alpha: .62, heat: .55, cool: .9, drag: .12, rise: .05, wind: .9, grow: .7, spin: R(-.12, .12), f0: .1, f1: .85, erode: .22, fadeIn: .03, ground: false, keep: true }), 'w' + c.x, true);
    far = true;
  }

  function run(dt) {
    for (let i = 0; i < jobs.length; i++) {
      const j = jobs[i]; j.t += dt;
      if (!j.dead) { j.acc += j.rate * Math.min(dt, Math.max(0, j.dur - (j.t - dt))); const n = Math.min(14, Math.floor(j.acc)); j.acc -= Math.floor(j.acc); for (let m = 0; m < n; m++) j.fn(j, j.dur === Infinity ? 0 : Math.min(1, (j.t - dt * (1 - (m + 1) / n)) / j.dur)); }
      if (j.dead || j.t >= j.dur) { jobs[i] = jobs[jobs.length - 1]; jobs.pop(); i--; }
    }
  }
  Object.defineProperty(api, 'burning', { get: () => burning, set: (v) => { burning = v; } });   // 0..1 how much he smokes
  return Object.assign(api, {
    async init() { if (G.quality !== 'low') workshop(); for (let i = 0; i < 90; i++) { run(.1); G.puffs?.update?.(.05); G.puffs?.update?.(.05); } },
    update(dt) { if (!far && G.quality !== 'low') workshop(); run(Math.min(dt, .05)); body(dt); },
    reset() { for (let i = jobs.length - 1; i >= 0; i--) if (!jobs[i].keep) jobs.splice(i, 1); burning = 0; body.acc = 0; },
  });
}
