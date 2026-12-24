// OLD NICK - every spark, puff of snow, drop of blood, ember and page.
// createVFX() owns the particle pools and the deformable snow map; bind() listens to
// the event bus and turns what happens in the fight into things you can see.
import * as THREE from 'three';
import { createSnowfield } from './snowfield.js';
import { Particles, TILE } from './vfx/particles.js';
import { Trail } from './vfx/trails.js';
import { Ground, MARK } from './vfx/ground.js';
import { Debris } from './vfx/debris.js';
import { Snowfall } from './vfx/snowfall.js';
import { createProps } from './vfx/props.js';

const R = Math.random, TAU = Math.PI * 2;
const rr = (a, b) => a + (b - a) * R();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// looks ----------------------------------------------------------------------
const K = {
  powder: { tile: TILE.PUFF, tiles: 4, c0: [1.0, 1.0, 1.02], c1: [0.86, 0.9, 0.98], a: 0.42, lit: 1, drag: 2.6, grav: 0.9, turb: 0.18, spin: 0.7 },
  jet: { tile: TILE.PUFF, tiles: 4, c0: [1.12, 1.1, 1.1], c1: [0.9, 0.94, 1.0], a: 0.5, lit: 1, drag: 2.0, grav: 5.5, stretch: 0.16 },
  mist: { tile: TILE.PUFF, tiles: 4, c0: [0.75, 0.86, 1.0], c1: [0.6, 0.74, 0.92], a: 0.2, lit: 1, drag: 1.1, grav: 0.02, turb: 0.35, spin: 0.25 },
  grain: { tile: TILE.FLAKE, c0: [1.5, 1.65, 1.9], c1: [1.0, 1.2, 1.5], a: 0.95, lit: 0, drag: 0.7, grav: 9, bounce: 0.1, stretch: 0.012 },
  spark: { tile: TILE.SPARK, c0: [9, 4.6, 1.5], c1: [3.2, 0.55, 0.06], a: 1, add: 1, drag: 1.3, grav: 11, bounce: 0.38, stretch: 0.028 },
  sparkCold: { tile: TILE.SPARK, c0: [4.5, 6.5, 9], c1: [0.6, 1.4, 3.2], a: 1, add: 1, drag: 1.6, grav: 9, bounce: 0.3, stretch: 0.028 },
  ember: { tile: TILE.EMBER, c0: [6.5, 2.0, 0.35], c1: [1.8, 0.14, 0.02], a: 1, add: 1, drag: 0.9, grav: -0.9, turb: 0.55, spin: 3 },
  smoke: { tile: TILE.PUFF, tiles: 4, c0: [0.075, 0.066, 0.07], c1: [0.05, 0.05, 0.058], a: 0.62, lit: 1, drag: 1.5, grav: -0.55, turb: 0.3, spin: 0.6 },
  flame: { tile: TILE.FLAME, tiles: 2, c0: [1.75, 0.42, 0.045], c1: [0.62, 0.045, 0.006], a: 0.85, add: 0.55, drag: 1.6, grav: -2.6, turb: 0.16, spin: 0.4, rot: 0.9 },
  fireball: { tile: TILE.PUFF, tiles: 4, c0: [1, 1, 1], c1: [0.85, 0.85, 0.85], a: 0.95, lit: -1, drag: 3.4, grav: -1.8, turb: 0.12, spin: 1.2 },
  tongue: { tile: TILE.FLAME, tiles: 2, c0: [2.3, 0.62, 0.075], c1: [0.8, 0.07, 0.006], a: 0.8, add: 0.95, drag: 3.6, grav: -2.2, stretch: 0.13, turb: 0.1 },
  lick: { tile: TILE.FLAME, tiles: 2, c0: [2.0, 0.55, 0.07], c1: [0.9, 0.08, 0.008], a: 0.75, add: 0.9, drag: 1.2, grav: -2.6, stretch: 0.17, turb: 0.04 },
  blood: { tile: TILE.BLOOD, tiles: 2, c0: [0.34, 0.012, 0.014], c1: [0.22, 0.006, 0.01], a: 1, lit: 0.85, drag: 0.8, grav: 13, bounce: 0, spin: 4 },
  bloodDrop: { tile: TILE.GLOW, c0: [0.42, 0.012, 0.014], c1: [0.24, 0.005, 0.008], a: 1.0, lit: 0, drag: 0.5, grav: 13, bounce: 0, stretch: 0.02 },
  bloodMist: { tile: TILE.PUFF, tiles: 4, c0: [0.40, 0.03, 0.035], c1: [0.22, 0.012, 0.02], a: 0.5, lit: 0.8, drag: 4, grav: 2, spin: 1 },
  glow: { tile: TILE.GLOW, c0: [3, 2, 1], c1: [1, 0.4, 0.1], a: 1, add: 1, drag: 2 },
  star: { tile: TILE.STAR, c0: [6, 5, 4], c1: [2, 1, 0.5], a: 1, add: 1 },
  ring: { tile: TILE.RING, c0: [3, 3.6, 4.4], c1: [0.6, 1, 1.8], a: 0.8, add: 1 },
  gold: { tile: TILE.GLOW, c0: [6, 3.4, 0.9], c1: [2.2, 0.8, 0.12], a: 1, add: 1, drag: 1.4, grav: -0.6, turb: 0.4 },
  steam: { tile: TILE.PUFF, tiles: 4, c0: [0.8, 0.86, 0.95], c1: [0.6, 0.7, 0.85], a: 0.2, lit: 1, drag: 2.2, grav: -0.5, turb: 0.12, spin: 0.6 },
  page: { tile: TILE.PAPER, c0: [0.72, 0.62, 0.44], c1: [0.6, 0.48, 0.32], a: 1, lit: 0.8, drag: 1.6, grav: 1.5, turb: 0.7, bounce: 0, spin: 3 },
  wool: { tile: TILE.PUFF, tiles: 4, c0: [0.85, 0.84, 0.82], c1: [0.8, 0.8, 0.82], a: 0.9, lit: 1, drag: 3.2, grav: 1.4, turb: 0.4, spin: 3 },
  redCloth: { tile: TILE.SHARD, c0: [0.30, 0.012, 0.014], a: 1, lit: 1, drag: 2.4, grav: 3.5, turb: 0.5, bounce: 0, spin: 9 },
  spectral: { tile: TILE.PUFF, tiles: 4, c0: [0.30, 0.95, 1.4], c1: [0.05, 0.22, 0.42], a: 0.22, add: 1, drag: 2.4, grav: -0.4, turb: 0.35, spin: 0.8 },
};
const ICE = [0.95, 1.15, 1.35], WOOD = [0.16, 0.085, 0.04], STONE = [0.17, 0.18, 0.2], COAL = [0.02, 0.018, 0.018], IRON = [0.12, 0.11, 0.1];

export function createVFX({ scene, camera, renderer, quality = 'high', bus = null, snowRes } = {}) {
  let Q = quality === 'low' ? 0.5 : quality === 'medium' ? 0.75 : 1;
  const root = new THREE.Group(); root.name = 'vfx'; scene.add(root);
  const shared = {
    uWind: { value: new THREE.Vector3() }, uFog: { value: new THREE.Vector4(0.02, 0.035, 0.06, 0.012) },
    uL0: { value: new THREE.Vector4() }, uL1: { value: new THREE.Vector4() }, uL0c: { value: new THREE.Vector3(1, 1, 1) }, uL1c: { value: new THREE.Vector3(1, 1, 1) },
    uMoon: { value: new THREE.Vector3(0.4, 0.7, 0.5).normalize() }, uMoonC: { value: new THREE.Vector3(0.62, 0.78, 1.05) },
    uAmbT: { value: new THREE.Vector3(0.13, 0.19, 0.30) }, uAmbB: { value: new THREE.Vector3(0.07, 0.10, 0.17) },
  };
  const snow = createSnowfield({ renderer, res: snowRes || (quality === 'low' ? 1024 : 2048) });
  const P = new Particles({ renderer, max: quality === 'low' ? 3600 : 6500, shared }); root.add(P.mesh);
  const G = new Ground(root, shared), D = new Debris(root, shared), F = new Snowfall(root, shared, quality === 'low' ? 2600 : 5200);
  const lights = [0, 1].map((i) => { const l = new THREE.PointLight(0xffffff, 0, 16, 1.8); l.name = 'vfx-light' + i; l.castShadow = false; root.add(l); return { l, t: 0, dur: 1, peak: 0, hold: false }; });
  const trails = new Set(), jobs = [], timers = [];
  const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Color();
  let time = 0, clock = 0, hemi = null, ref = {}, wind = new THREE.Vector3(1.2, 0, 0.5), phase = 1;
  const n = (c) => Math.max(1, Math.round(c * Q));
  const gy = (x, z) => (vfx.world && vfx.world.groundHeight ? vfx.world.groundHeight(x, z) || 0 : 0);
  const later = (t, fn) => timers.push({ t: time + t, fn });
  const every = (dur, fn) => jobs.push({ t: 0, dur, fn });
  const rgb = (c, k = 1) => { if (Array.isArray(c)) return c.map((v) => v * k); _c.set(c); return [_c.r * k, _c.g * k, _c.b * k]; };
  const V = (p) => (p && p.isVector3 ? p : Array.isArray(p) ? new THREE.Vector3(...p) : new THREE.Vector3(p?.x || 0, p?.y || 0, p?.z || 0));
  const flatDir = (d) => { if (!d || d.x === undefined) return null; const l = Math.hypot(d.x, d.z); return l > 1e-4 ? { x: d.x / l, z: d.z / l } : null; };

  const vfx = {
    snow, world: null, bound: false, eye: new THREE.Vector3(), K, particles: P, ground: G, debris: D, root,

    // ------------------------------------------------------------------ building blocks
    flash(pos, { color = 0xffc080, intensity = 60, duration = 0.18 } = {}) {
      pos = V(pos);
      const s = lights[0].l.intensity <= lights[1].l.intensity ? lights[0] : lights[1];
      s.l.position.copy(pos); s.l.color.set(color); s.peak = intensity; s.t = 0; s.dur = duration; s.l.intensity = intensity;
    },
    glint(pos, { color = 0xffffff, size = 1 } = {}) {
      pos = V(pos); const c = rgb(color, 7);
      P.put({ ...K.star, c0: c, c1: rgb(color, 2.5) }, pos.x, pos.y, pos.z, 0, 0, 0, 0.42, 3.4 * size, 0.5 * size);
      P.put({ ...K.star, c0: c, c1: rgb(color, 2.5) }, pos.x, pos.y, pos.z, 0, 0, 0, 0.26, 1.2 * size, 4.6 * size, 0.6);
      P.put({ ...K.glow, c0: rgb(color, 2.2), c1: rgb(color, 0.6) }, pos.x, pos.y, pos.z, 0, 0, 0, 0.5, 2.0 * size, 0.6 * size);
      vfx.flash(pos, { color, intensity: 16 * size, duration: 0.35 });
    },
    puffRing(x, y, z, r0, speed, count, size, life = 1.1, up = 0.7, gain = 1) {
      const c = n(count);
      for (let i = 0; i < c; i++) {
        const a = (i + R()) / c * TAU, s = speed * rr(0.6, 1.25);
        P.put(K.powder, x + Math.cos(a) * r0, y + rr(0.05, 0.3), z + Math.sin(a) * r0, Math.cos(a) * s, up * rr(0.4, 1.7), Math.sin(a) * s, life * rr(0.7, 1.25), size * 0.35, size * rr(0.9, 1.5), gain);
      }
    },
    grains(x, y, z, count, spread, up, dir = null, bias = 0) {
      const c = n(count);
      for (let i = 0; i < c; i++) {
        const a = R() * TAU, s = spread * Math.sqrt(R());
        P.put(K.grain, x + Math.cos(a) * 0.15 * spread * R(), y, z + Math.sin(a) * 0.15 * spread * R(), Math.cos(a) * s + (dir ? dir.x * bias * R() : 0), up * rr(0.25, 1.1), Math.sin(a) * s + (dir ? dir.z * bias * R() : 0), rr(0.7, 1.5), rr(0.02, 0.05), rr(0.015, 0.03));
      }
    },
    sparks(pos, dir, count = 24, power = 1, cold = false) {
      const c = n(count), k = cold ? K.sparkCold : K.spark, dx = dir ? dir.x || 0 : 0, dy = dir ? dir.y || 0 : 0.3, dz = dir ? dir.z || 0 : 0;
      for (let i = 0; i < c; i++) {
        const s = rr(2, 11) * (0.6 + power * 0.7), a = R() * TAU, u = rr(-0.5, 1), q = Math.sqrt(1 - u * u * 0.9);
        P.put(k, pos.x, pos.y, pos.z, (Math.cos(a) * q * 0.75 + dx * 0.8) * s, (u * 0.75 + dy * 0.6 + 0.2) * s, (Math.sin(a) * q * 0.75 + dz * 0.8) * s, rr(0.18, 0.75) * (0.7 + power * 0.5), rr(0.012, 0.032), 0.006, rr(0.6, 1.3));
      }
    },
    chunks(pos, count, col, { speed = 5, up = 5, size = 0.16, life = 4, glow = 0, long = 1, dir = null } = {}) {
      const c = n(count);
      for (let i = 0; i < c; i++) {
        const a = R() * TAU, s = speed * rr(0.3, 1), z = size * rr(0.45, 1.35), t = rr(0.75, 1.25);
        D.put(pos.x + Math.cos(a) * 0.2, Math.max(0.08, pos.y + rr(0, 0.2)), pos.z + Math.sin(a) * 0.2, Math.cos(a) * s + (dir ? dir.x * speed * 0.8 : 0), up * rr(0.4, 1.15), Math.sin(a) * s + (dir ? dir.z * speed * 0.8 : 0),
          z * rr(0.5, 1), z * long * rr(0.7, 1.4), z * rr(0.5, 1), [col[0] * t, col[1] * t, col[2] * t], life * rr(0.7, 1.2), glow);
      }
    },
    bloodAt(x, z, radius, amount, dir, delay = 0) { const d = flatDir(dir); later(delay, () => snow.blood(x, z, radius, amount, d ? d.x : 0, d ? d.z : 0)); },

    // ------------------------------------------------------------------ steel, flesh
    blood(pos, dir, count = 24, power = 1) {
      pos = V(pos); const d = flatDir(dir) || { x: 0, z: 0 }, c = n(count);
      for (let i = 0; i < c; i++) {
        const s = rr(0.8, 6.2) * (0.6 + power * 0.55), a = R() * TAU;
        const vx = d.x * s + Math.cos(a) * 1.5, vz = d.z * s + Math.sin(a) * 1.5, vy = rr(0.2, 4.2) * (0.6 + 0.5 * power);
        P.put(R() < 0.7 ? K.bloodDrop : K.blood, pos.x, pos.y, pos.z, vx, vy, vz, rr(0.7, 1.5), rr(0.03, 0.075), rr(0.02, 0.06));
      }
      for (let i = 0; i < n(3 + 4 * power); i++) P.put(K.bloodMist, pos.x, pos.y, pos.z, d.x * rr(0.5, 4) + rr(-1, 1), rr(0, 2), d.z * rr(0.5, 4) + rr(-1, 1), rr(0.25, 0.5), 0.08, rr(0.35, 0.7) * (0.6 + 0.5 * power));
      const g = Math.max(0, pos.y), fall = 0.25 + Math.sqrt(2 * g / 13);
      for (let i = 0; i < 1 + power * 2; i++) { const q = rr(0.4, 2.2) * (0.5 + power * 0.6); vfx.bloodAt(pos.x + d.x * q + rr(-0.4, 0.4), pos.z + d.z * q + rr(-0.4, 0.4), rr(0.3, 0.75) * (0.7 + power * 0.5), rr(0.6, 1), dir, fall); }
    },
    hit(pos, dir, { kind = 'flesh', power = 0.5 } = {}) {
      pos = V(pos).clone(); const d = flatDir(dir) || { x: 0, z: 0 };
      if (kind === 'armor' || kind === 'clash') return vfx.clash(pos, dir, power);
      const crit = kind === 'crit', p = crit ? 1.6 : kind === 'heavy' ? Math.max(0.9, power) : power;
      const molten = phase >= 3;
      const o = { x: -d.x, z: -d.z }; pos.x += o.x * 0.22; pos.z += o.z * 0.22;                     // wounds open towards the blade, where you can see them
      vfx.blood(pos, o, 14 + 30 * p, 0.5 + p * 0.8);
      const big = p >= 0.75;                                                                      // small cuts must not hide his next wind-up
      P.put({ ...K.star, c0: big ? [3.4, 1.9, 1.0] : [3, 2.2, 1.6], c1: [1.2, 0.25, 0.12] }, pos.x, pos.y, pos.z, 0, 0, 0, big ? 0.13 : 0.09, big ? 0.8 + 0.75 * p : 0.62, big ? 0.35 : 0.2);
      if (big) P.put({ ...K.glow, c0: [0.9, 0.3, 0.16], c1: [0.3, 0.04, 0.02] }, pos.x, pos.y, pos.z, 0, 0, 0, 0.12, 0.5 + p * 0.3, 0.8 + p * 0.4);
      for (let i = 0; i < n(3 + 5 * p); i++) P.put(K.wool, pos.x, pos.y, pos.z, o.x * rr(0.4, 3) + rr(-1.8, 1.8), rr(0.5, 3), o.z * rr(0.4, 3) + rr(-1.8, 1.8), rr(0.6, 1.4), rr(0.05, 0.09), rr(0.06, 0.16), 0.9);
      for (let i = 0; i < n(2 + 5 * p); i++) P.put(K.redCloth, pos.x, pos.y, pos.z, o.x * rr(0.4, 3.5) + rr(-2.2, 2.2), rr(0.5, 4), o.z * rr(0.4, 3.5) + rr(-2.2, 2.2), rr(0.8, 1.8), rr(0.04, 0.1), rr(0.04, 0.09));
      for (let i = 0; i < n(3 + 3 * p); i++) P.put(K.powder, pos.x, pos.y, pos.z, o.x * rr(0.2, 1.8) + rr(-1.3, 1.3), rr(0, 1.7), o.z * rr(0.2, 1.8) + rr(-1.3, 1.3), rr(0.3, 0.6), 0.06, rr(0.22, 0.46), 1.1);   // frost jumps off his coat
      vfx.sparks(pos, { x: o.x * 0.5, y: 0.5, z: o.z * 0.5 }, molten ? 14 + 18 * p : 4 + 8 * p, 0.35 + 0.5 * p);
      if (molten) for (let i = 0; i < n(8 + 10 * p); i++) P.put(K.ember, pos.x, pos.y, pos.z, d.x * rr(0, 4) + rr(-2, 2), rr(0, 4), d.z * rr(0, 4) + rr(-2, 2), rr(0.7, 1.8), rr(0.03, 0.08), 0.01);
      vfx.flash({ x: pos.x - d.x * 1.2, y: pos.y + 0.7, z: pos.z - d.z * 1.2 }, { color: molten ? 0xff7a30 : 0xff9468, intensity: big ? 6 : 4.5, duration: big ? 0.14 : 0.1 });
      if (crit) {
        every(0.7, (u, dt) => { const c = 70 * dt * (1 - u) * Q; for (let i = 0; i < c || (i < 1 && R() < c); i++) P.put(R() < 0.6 ? K.bloodDrop : K.blood, pos.x, pos.y, pos.z, o.x * rr(0.3, 2.6) + rr(-2.6, 2.6), rr(1.5, 5.5) * (1 - u * 0.5), o.z * rr(0.3, 2.6) + rr(-2.6, 2.6), rr(0.8, 1.5), rr(0.05, 0.11), 0.05); });
        vfx.bloodAt(pos.x + o.x * 0.7, pos.z + o.z * 0.7, 1.7, 1, o, 0.5);
      }
    },
    clash(pos, dir, power = 0.7) {
      pos = V(pos);
      vfx.sparks(pos, dir ? { x: dir.x || 0, y: 0.35, z: dir.z || 0 } : null, 18 + 34 * power, 0.5 + power * 0.7);
      P.put({ ...K.star, c0: [5, 3.4, 1.7], c1: [1.4, 0.5, 0.1] }, pos.x, pos.y, pos.z, 0, 0, 0, 0.15, 0.9 + 1.9 * power, 0.4);
      vfx.flash({ x: pos.x, y: pos.y + 0.4, z: pos.z }, { color: 0xffc070, intensity: 14 + 24 * power, duration: 0.15 });
    },
    // the big one: a perfectly timed guard
    deflect(pos, dir) {
      pos = V(pos);
      vfx.sparks(pos, dir ? { x: dir.x || 0, y: 0.5, z: dir.z || 0 } : null, 64, 1.35);
      vfx.sparks(pos, null, 18, 1, true);
      P.put({ ...K.star, c0: [5.5, 3.9, 2.0], c1: [1.6, 0.7, 0.2] }, pos.x, pos.y, pos.z, 0, 0, 0, 0.28, 3.6, 0.5);
      P.put({ ...K.star, c0: [3.4, 3.2, 3.0], c1: [0.8, 0.6, 0.4] }, pos.x, pos.y, pos.z, 0, 0, 0, 0.14, 0.8, 5.4, 0.7);
      P.put({ ...K.ring, c0: [1.5, 1.0, 0.5], c1: [0.4, 0.16, 0.05] }, pos.x, pos.y, pos.z, 0, 0, 0, 0.22, 0.25, 2.3);
      P.put({ ...K.glow, c0: [1.5, 0.9, 0.4], c1: [0.3, 0.12, 0.03] }, pos.x, pos.y, pos.z, 0, 0, 0, 0.2, 2.0, 0.6);
      vfx.puffRing(pos.x, gy(pos.x, pos.z), pos.z, 0.5, 5.5, 14, 0.9, 0.7, 0.3, 0.7);
      vfx.flash({ x: pos.x, y: pos.y + 0.5, z: pos.z }, { color: 0xffd090, intensity: 42, duration: 0.26 });
    },
    playerHit(pos, dir, power = 0.6) {
      pos = V(pos);
      vfx.blood(pos, dir, 18 + 26 * power, 0.5 + power * 0.7);
      vfx.sparks(pos, dir, 8 + 10 * power, 0.7);
      P.put({ ...K.star, c0: [4.2, 0.9, 0.45], c1: [1.4, 0.1, 0.05] }, pos.x, pos.y, pos.z, 0, 0, 0, 0.12, 0.9 + power * 0.9, 0.4);
      vfx.flash({ x: pos.x, y: pos.y + 0.9, z: pos.z }, { color: 0xff6040, intensity: 12 + 12 * power, duration: 0.15 });
      vfx.puffRing(pos.x, gy(pos.x, pos.z), pos.z, 0.3, 3, 8, 0.8, 0.9, 0.5, 0.7);
    },

    // ------------------------------------------------------------------ ground
    slam(pos, { radius = 2.4, power = 0.8, crack = true } = {}) {
      pos = V(pos); const x = pos.x, z = pos.z, y = gy(x, z), r = radius, p = clamp(power, 0.15, 1.3);
      snow.crater(x, z, r * (0.75 + 0.35 * p), 0.55 + 0.5 * p, crack ? clamp(p * 1.15 - 0.15, 0, 1) : 0);
      vfx.puffRing(x, y, z, r * 0.25, 8 + 7 * p, 24 + 22 * p, r * 0.6, 0.85, 0.7);
      for (let i = 0, m = n(16 + 26 * p); i < m; i++) { const a = R() * TAU, el = rr(0.35, 1.25), s = rr(5, 13) * (0.55 + 0.55 * p), ce = Math.cos(el); P.put(K.jet, x + Math.cos(a) * r * 0.2, y + 0.1, z + Math.sin(a) * r * 0.2, Math.cos(a) * s * ce, Math.sin(el) * s, Math.sin(a) * s * ce, rr(0.45, 0.95), r * 0.10, r * rr(0.28, 0.5)); }
      const c = n(6 + 7 * p);                                                                    // the plume
      for (let i = 0; i < c; i++) { const a = R() * TAU, q = r * 0.45 * Math.sqrt(R()); P.put(K.powder, x + Math.cos(a) * q, y + 0.1, z + Math.sin(a) * q, Math.cos(a) * rr(0.3, 2.4), rr(2.5, 8.5) * (0.5 + p * 0.6), Math.sin(a) * rr(0.3, 2.4), rr(0.5, 1.0), r * 0.14, r * rr(0.36, 0.66)); }
      vfx.grains(x, y + 0.1, z, 60 + 90 * p, 5 + 3 * p, 6 + 4.5 * p);
      vfx.chunks({ x, y: y + 0.1, z }, 10 + 22 * p, ICE, { speed: 4 + 4 * p, up: 4 + 5 * p, size: 0.055 + 0.075 * p, long: 1.3 });
      if (p > 0.6) vfx.chunks({ x, y: y + 0.1, z }, 5, ICE, { speed: 3, up: 5, size: 0.24, long: 1.4 });
      for (let i = 0; i < n(3 + 3 * p); i++) { const a = R() * TAU; P.put(K.mist, x + Math.cos(a) * r * 0.9, y + 0.3, z + Math.sin(a) * r * 0.9, Math.cos(a) * 3, rr(0.1, 0.4), Math.sin(a) * 3, rr(1.4, 2.4), r * 0.6, r * rr(1, 1.5), 0.7); }
      if (phase >= 3 && p > 0.5) {
        G.mark(MARK.CRACK, x, y + 0.05, z, r * 1.6, r * 1.6, R() * TAU, 2.6, [4.6, 1.15, 0.14], { gain: 1.1 });
        snow.scorch(x, z, r * 0.9, 0.7);
        for (let i = 0; i < n(26); i++) { const a = R() * TAU, s = rr(1, 6); P.put(K.ember, x, y + 0.2, z, Math.cos(a) * s, rr(1, 7), Math.sin(a) * s, rr(0.8, 2.2), rr(0.04, 0.1), 0.012); }
        for (let i = 0; i < n(10); i++) { const a = R() * TAU; P.put(K.fireball, x + Math.cos(a) * r * 0.3, y + 0.3, z + Math.sin(a) * r * 0.3, Math.cos(a) * 5, rr(1, 3.4), Math.sin(a) * 5, rr(0.4, 0.75), 0.35, rr(0.8, 1.3)); }
        vfx.flash({ x, y: y + 0.8, z }, { color: 0xff6a20, intensity: 60 * p, duration: 0.5 });
      } else vfx.flash({ x, y: y + 1, z }, { color: 0xbcd8ff, intensity: 26 * p, duration: 0.16 });
    },
    shockwave(pos, { radius = 12, duration = 1.1, color = 0xbfe4ff, width = 1.2, height = 0.8, glow = 1, hot = false } = {}) {
      pos = V(pos); const y = gy(pos.x, pos.z), speed = radius / duration, col = hot ? [3.3, 0.78, 0.09] : rgb(color, 1.5);
      const L = G.ring(pos.x, y, pos.z, speed, radius, { width: Math.max(1, width), height, color: col, glow });
      let last = 0;
      every(duration * 0.96, (u, dt, t) => {
        const rad = speed * t; let c = (rad * TAU) * dt * 7 * Q * (1 - u * 0.5); c = Math.min(c, 14);
        for (let i = 0; i < c || (i < 1 && R() < c); i++) {
          const a = R() * TAU, ca = Math.cos(a), sa = Math.sin(a);
          P.put(K.powder, pos.x + ca * rad, y + rr(0.05, 0.4), pos.z + sa * rad, ca * speed * 0.5, rr(0.4, 2.2), sa * speed * 0.5, rr(0.4, 0.8), 0.22, rr(0.6, 1.15), 0.7);
          if (R() < 0.6) P.put(hot ? K.ember : K.grain, pos.x + ca * rad, y + 0.15, pos.z + sa * rad, ca * speed * 0.55, rr(1.5, 4), sa * speed * 0.55, rr(0.4, 0.9), 0.035, 0.015);
        }
        if (rad - last > 1.1 && rad > 1) { snow.ring(pos.x, pos.z, rad, 0.75, 0.34); last = rad; }
      });
      return L;
    },
    dust(pos, { power = 0.5 } = {}) {
      pos = V(pos); const y = gy(pos.x, pos.z);
      vfx.puffRing(pos.x, y, pos.z, 0.15, 2 + 2 * power, 5 + 9 * power, 0.6 + 0.5 * power, 0.9, 0.6, 0.8);
      vfx.grains(pos.x, y + 0.05, pos.z, 6 + 20 * power, 2.5, 3);
    },
    roll(pos, dir) {
      pos = V(pos); const d = flatDir(dir) || { x: 0, z: 1 }, y = gy(pos.x, pos.z), yaw = Math.atan2(d.x, d.z);
      for (let i = 0; i < n(12); i++) P.put(K.powder, pos.x + rr(-0.3, 0.3), y + 0.1, pos.z + rr(-0.3, 0.3), -d.x * rr(0.5, 3.4) + rr(-1.2, 1.2), rr(0.4, 1.9), -d.z * rr(0.5, 3.4) + rr(-1.2, 1.2), rr(0.6, 1.15), 0.2, rr(0.6, 1.1), 0.85);
      vfx.grains(pos.x, y + 0.05, pos.z, 26, 2, 3.4, { x: -d.x, z: -d.z }, 3.5);
      every(0.46, (u, dt) => {
        const q = ref.player ? ref.player.pos : pos;
        snow.sweep(q.x, q.z, yaw, 0.42, 0.55, 0.42 * (1 - u * 0.5));
        if (R() < dt * 34 * Q) P.put(K.powder, q.x + rr(-0.3, 0.3), gy(q.x, q.z) + 0.15, q.z + rr(-0.3, 0.3), rr(-1, 1) + d.x * 1.5, rr(0.5, 1.8), rr(-1, 1) + d.z * 1.5, rr(0.5, 0.9), 0.2, rr(0.5, 0.9), 0.75);
      });
    },
    footstep(pos, { yaw = 0, size = 1, side = 0, run = false } = {}) {
      pos = V(pos); const y = gy(pos.x, pos.z), big = size > 1.4, s = typeof side === 'string' ? (/^l/i.test(side) ? 1 : -1) : side;
      snow.footprint(pos.x, pos.z, yaw, size * (big ? 1.25 : 1), big ? 0.95 : run ? 0.62 : 0.5, s);
      if (big) {
        snow.crack(pos.x, pos.z, 0.9, 0.35);
        vfx.puffRing(pos.x, y, pos.z, 0.25, 3, 11, 0.95, 1, 0.55, 0.85); vfx.grains(pos.x, y + 0.05, pos.z, 16, 2.6, 2.8);
      } else {
        const c = run ? 3 : 1; for (let i = 0; i < c; i++) P.put(K.powder, pos.x, y + 0.05, pos.z, -Math.sin(yaw) * rr(0.2, 1.4) + rr(-0.5, 0.5), rr(0.3, 1), -Math.cos(yaw) * rr(0.2, 1.4) + rr(-0.5, 0.5), rr(0.4, 0.8), 0.1, rr(0.25, 0.5), 0.7);
        if (run) vfx.grains(pos.x, y + 0.04, pos.z, 5, 1, 1.8, { x: -Math.sin(yaw), z: -Math.cos(yaw) }, 1.6);
      }
    },
    telegraph(pos, { radius = 2, duration = 1, shape = 'circle', length = 10, yaw = 0, color } = {}) {
      pos = V(pos); const y = gy(pos.x, pos.z) + 0.07;
      if (shape === 'line') {
        const cx = pos.x + Math.sin(yaw) * length / 2, cz = pos.z + Math.cos(yaw) * length / 2;
        return G.mark(MARK.LANE, cx, y, cz, radius, length / 2, yaw, duration, color ? rgb(color, 2) : [0.28, 0.95, 1.5], { gain: 1.0 });
      }
      return G.mark(MARK.TELL, pos.x, y, pos.z, radius * 1.4, radius * 1.4, 0, duration, color ? rgb(color, 2.4) : [2.3, 0.15, 0.03], { gain: 1.0 });
    },
    rune(pos, { radius = 4, duration = 2.5, color = 0x7fd0ff } = {}) { pos = V(pos); G.mark(MARK.RUNE, pos.x, gy(pos.x, pos.z) + 0.07, pos.z, radius, radius, R() * TAU, duration, rgb(color, 2.4)); },

    // ------------------------------------------------------------------ fire and powder
    explosion(pos, { radius = 2.4, kind = 'gift' } = {}) {
      pos = V(pos); const x = pos.x, y = Math.max(pos.y, gy(pos.x, pos.z) + 0.25), z = pos.z, r = radius;
      snow.scorch(x, z, r * 0.85, 1); snow.crater(x, z, r * 0.7, 0.9, 0.55);
      G.mark(MARK.RING, x, gy(x, z) + 0.08, z, r * 1.7, r * 1.7, 0, 0.36, [1.6, 0.5, 0.1], { gain: 0.6 });
      vfx.tongues(x, y, z, 26, r * 5.2, r * 0.1);
      for (let i = 0; i < n(15); i++) { const a = R() * TAU, u = rr(0, 1), s = rr(1, 7) * r * 0.42; P.put(K.fireball, x + Math.cos(a) * 0.15, y + 0.1, z + Math.sin(a) * 0.15, Math.cos(a) * s * (1 - u * 0.55), u * s * 1.05, Math.sin(a) * s * (1 - u * 0.55), rr(0.4, 0.85), r * 0.2, r * rr(0.36, 0.66)); }
      for (let i = 0; i < n(9); i++) { const a = R() * TAU, s = rr(0.6, 3.2) * r * 0.4; P.put(K.smoke, x, y + 0.2, z, Math.cos(a) * s, rr(0.8, 3.4), Math.sin(a) * s, rr(0.8, 1.5), r * 0.25, r * rr(0.45, 0.8), 0.6, rr(0.05, 0.2)); }
      P.put({ ...K.glow, c0: [3.4, 1.4, 0.35], c1: [0.7, 0.12, 0.02] }, x, y, z, 0, 0, 0, 0.14, r * 0.9, r * 1.7, 0.7);
      P.put({ ...K.star, c0: [5, 2.3, 0.7], c1: [1, 0.25, 0.04] }, x, y, z, 0, 0, 0, 0.12, r * 0.8, r * 1.9, 0.8);
      vfx.sparks({ x, y, z }, null, 40, 1.4);
      for (let i = 0; i < n(18); i++) { const a = R() * TAU, s = rr(1, 5); P.put(K.ember, x, y, z, Math.cos(a) * s, rr(1, 6), Math.sin(a) * s, rr(1, 2.6), rr(0.03, 0.08), 0.01); }
      vfx.puffRing(x, gy(x, z), z, r * 0.4, 9, 20, r * 0.5, 0.95, 0.6, 0.85);
      vfx.grains(x, y, z, 40, 6, 7);
      if (kind === 'gift') { for (let i = 0; i < n(16); i++) { const a = R() * TAU, s = rr(1, 5); P.put({ ...K.redCloth, c0: R() < 0.5 ? [0.5, 0.02, 0.02] : R() < 0.5 ? [0.05, 0.22, 0.08] : [0.75, 0.5, 0.12] }, x, y, z, Math.cos(a) * s, rr(2, 7), Math.sin(a) * s, rr(1.2, 2.6), rr(0.07, 0.16), 0.1); } vfx.chunks({ x, y, z }, 9, WOOD, { speed: 6, up: 6, size: 0.085, long: 2, life: 3 }); }
      else vfx.chunks({ x, y, z }, 16, COAL, { speed: 5, up: 5, size: 0.10, glow: 1, life: 3.2 });
      vfx.flash({ x, y: y + 0.6, z }, { color: 0xff7a2a, intensity: 62, duration: 0.45 });
    },
    // many small flames torn along their own flight
    tongues(x, y, z, count, speed, size, up = 0.75, dir = null) {
      for (let i = 0, m = n(count); i < m; i++) { const a = R() * TAU, e = rr(-0.1, 1.2) * up, s = speed * rr(0.45, 1.15), ce = Math.cos(e); P.put(K.tongue, x, y + rr(0, 0.25), z, (Math.cos(a) * ce + (dir ? dir.x * 0.6 : 0)) * s, Math.sin(e) * s, (Math.sin(a) * ce + (dir ? dir.z * 0.6 : 0)) * s, rr(0.22, 0.55), size * rr(0.8, 1.6), size * rr(1.4, 3.2), rr(0.7, 1.3)); }
    },
    // lands exactly after `secs`: tell on the snow, a burning line from the sky
    coalFall(x, z, secs = 1.1, { radius = 1.7 } = {}) {
      const y = gy(x, z), H = 26, ox = rr(-7, 7), oz = rr(-7, 7);
      vfx.telegraph({ x, y, z }, { radius, duration: secs });
      const pr = vfx.projectile('coal'), t0 = Math.max(0, secs - 0.62); pr.set(x + ox, y + H + 40, z + oz);
      every(secs, (u, dt, t) => {
        const k = clamp((t - t0) / (secs - t0), 0, 1); if (t < t0) return;
        const px = x + ox * (1 - k), py = y + 0.2 + H * (1 - k), pz = z + oz * (1 - k); pr.set(px, py, pz);
        for (let i = 0; i < 2; i++) P.put(K.flame, px + rr(-0.1, 0.1), py + rr(0, 0.9), pz + rr(-0.1, 0.1), rr(-0.5, 0.5), rr(1, 3), rr(-0.5, 0.5), rr(0.2, 0.42), 0.45, 0.12);
        if (R() < 0.7) P.put(K.smoke, px, py + 0.5, pz, rr(-0.4, 0.4), 0.5, rr(-0.4, 0.4), rr(0.6, 1.2), 0.25, 0.8, 0.7);
        if (u >= 1) pr.remove();
      });
      later(secs, () => { pr.remove(); });
    },
    firePillar(pos, { delay = 0.8, radius = 1.4, duration = 1.2 } = {}) {
      pos = V(pos); const y = gy(pos.x, pos.z);
      if (delay > 0) vfx.telegraph(pos, { radius, duration: delay });
      later(delay, () => {
        snow.scorch(pos.x, pos.z, radius * 1.3, 1); vfx.flash({ x: pos.x, y: 1.6, z: pos.z }, { color: 0xff7a28, intensity: 190, duration: duration });
        every(duration, (u, dt) => { const c = 95 * dt * Q; for (let i = 0; i < c; i++) { const a = R() * TAU, q = radius * 0.8 * Math.sqrt(R()); P.put(R() < 0.8 ? K.flame : K.smoke, pos.x + Math.cos(a) * q, y + rr(0, 0.5), pos.z + Math.sin(a) * q, rr(-0.5, 0.5), rr(6, 12), rr(-0.5, 0.5), rr(0.35, 0.7), radius * 0.7, radius * 0.9); } });
      });
    },
    breath(pos, dir, { duration = 0.1, kind = 'frost', speed = 9 } = {}) {
      pos = V(pos); const d = V(dir).clone().normalize(), fire = kind === 'fire';
      for (let i = 0; i < n(5); i++) P.put(fire ? K.flame : K.powder, pos.x, pos.y, pos.z, d.x * speed * rr(0.7, 1.2) + rr(-1, 1), d.y * speed + rr(-0.8, 0.8), d.z * speed * rr(0.7, 1.2) + rr(-1, 1), rr(0.4, 0.9), 0.2, rr(0.9, 1.6), 0.8);
      if (!fire) for (let i = 0; i < n(5); i++) P.put(K.sparkCold, pos.x, pos.y, pos.z, d.x * speed * 1.3 + rr(-2, 2), d.y * speed + rr(-1, 1), d.z * speed * 1.3 + rr(-2, 2), rr(0.3, 0.7), 0.012, 0.006, 0.6);
    },

    // ------------------------------------------------------------------ the hero
    heal(pos) {
      const at = () => (ref.player ? ref.player.pos : V(pos));
      const p0 = at(); G.mark(MARK.POOL, p0.x, gy(p0.x, p0.z) + 0.07, p0.z, 2.6, 2.6, 0, 1.1, [2.6, 1.2, 0.3], { gain: 0.8 });
      vfx.flash({ x: p0.x, y: 1.5, z: p0.z }, { color: 0xffb050, intensity: 20, duration: 0.8 });
      every(0.85, (u, dt) => { const p = at(), c = 60 * dt * (1 - u) * Q; for (let i = 0; i < c || (i < 1 && R() < c); i++) { const a = R() * TAU, q = rr(0.3, 0.75); P.put(K.gold, p.x + Math.cos(a) * q, p.y + rr(0, 0.9), p.z + Math.sin(a) * q, -Math.sin(a) * 1.4, rr(0.8, 2.4), Math.cos(a) * 1.4, rr(0.6, 1.3), rr(0.03, 0.07), 0.01); } if (R() < dt * 14) P.put(K.steam, p.x, p.y + 1.6, p.z, rr(-0.2, 0.2), rr(0.4, 0.9), rr(-0.2, 0.2), rr(0.9, 1.6), 0.12, 0.6, 1.4); });
    },
    perfectDodge(pos) {
      pos = V(pos);
      G.mark(MARK.RING, pos.x, gy(pos.x, pos.z) + 0.07, pos.z, 2.5, 2.5, 0, 0.38, [0.35, 0.9, 1.6], { gain: 0.9 });
      for (let i = 0; i < n(22); i++) { const a = R() * TAU; P.put(K.sparkCold, pos.x + Math.cos(a) * 0.5, pos.y + rr(0.2, 1.7), pos.z + Math.sin(a) * 0.5, Math.cos(a) * rr(1, 5), rr(-0.5, 2.5), Math.sin(a) * rr(1, 5), rr(0.25, 0.6), 0.016, 0.006); }
      vfx.flash({ x: pos.x, y: pos.y + 1, z: pos.z }, { color: 0x90c8ff, intensity: 22, duration: 0.3 });
    },
    lanternBurst(pos, dir) {
      pos = V(pos); const d = flatDir(dir) || { x: 0, z: 0 }, y = gy(pos.x, pos.z), h = Math.max(pos.y, y + 1.1);
      G.mark(MARK.RING, pos.x, y + 0.08, pos.z, 6.4, 6.4, 0, 0.55, [2.6, 1.0, 0.2], { gain: 1.1 }); G.mark(MARK.POOL, pos.x, y + 0.07, pos.z, 6.5, 6.5, 0, 0.9, [0.9, 0.32, 0.06]);
      P.put({ ...K.star, c0: [5, 2.7, 0.9], c1: [1.4, 0.4, 0.08] }, pos.x, h, pos.z, 0, 0, 0, 0.3, 4.4, 0.8);
      P.put({ ...K.glow, c0: [1.9, 0.8, 0.2], c1: [0.4, 0.1, 0.02] }, pos.x, h, pos.z, 0, 0, 0, 0.34, 1.6, 5);
      vfx.tongues(pos.x, h - 0.2, pos.z, 90, 17, 0.17, 0.45, d); vfx.tongues(pos.x, y + 0.3, pos.z, 40, 20, 0.14, 0.15, d);
      for (let i = 0; i < n(8); i++) { const a = R() * TAU, s = rr(1, 4); P.put(K.smoke, pos.x + Math.cos(a) * 1.4, y + rr(0.4, 1.6), pos.z + Math.sin(a) * 1.4, Math.cos(a) * s, rr(0.4, 1.8), Math.sin(a) * s, rr(0.8, 1.5), 0.4, rr(1, 1.7), 0.5, rr(0.12, 0.3)); }
      vfx.shockwave({ x: pos.x, y, z: pos.z }, { radius: 6.6, duration: 0.42, height: 0.62, width: 1.1, hot: true, glow: 0.9 });
      for (let i = 0; i < n(12); i++) { const a = R() * TAU, s = rr(0.6, 2.6); P.put(K.fireball, pos.x + Math.cos(a) * 0.7, y + rr(0.5, 1.5), pos.z + Math.sin(a) * 0.7, Math.cos(a) * s, rr(0.4, 1.8), Math.sin(a) * s, rr(0.22, 0.42), 0.7, rr(1.2, 1.7), 0.8); }
      for (let i = 0; i < n(46); i++) { const a = R() * TAU, s = rr(2, 9); P.put(K.ember, pos.x, h, pos.z, Math.cos(a) * s, rr(0, 5), Math.sin(a) * s, rr(0.8, 2.4), rr(0.03, 0.09), 0.01); }
      vfx.puffRing(pos.x, y, pos.z, 0.8, 10, 26, 1.3, 1, 0.6); snow.scorch(pos.x, pos.z, 2.2, 0.55); snow.crater(pos.x, pos.z, 3.4, 0.45);
      vfx.flash({ x: pos.x, y: h + 0.4, z: pos.z }, { color: 0xffa040, intensity: 85, duration: 0.6 });
    },
    chargeSpark(pos, k = 1) { if (R() < 0.6 * Q) P.put(K.gold, pos.x + rr(-0.35, 0.35), pos.y + rr(-0.35, 0.35), pos.z + rr(-0.35, 0.35), 0, rr(0.1, 0.8), 0, rr(0.2, 0.5), 0.02 + 0.03 * k, 0.005); },

    // ------------------------------------------------------------------ great moments
    phaseBurst(pos, { hot = false } = {}) {
      pos = V(pos); const y = gy(pos.x, pos.z);
      vfx.shockwave(pos, { radius: 20, duration: 1.3, height: 1.5, width: 2, hot, glow: 1.4 });
      vfx.slam(pos, { radius: 4, power: 1.25 });
      P.put({ ...K.star, c0: hot ? [6, 2.2, 0.5] : [2.6, 3.8, 5.6], c1: hot ? [1.4, 0.3, 0.05] : [0.4, 0.9, 1.8] }, pos.x, y + 2.4, pos.z, 0, 0, 0, 0.42, 5.5, 1, 0.7);
      const c = n(90); for (let i = 0; i < c; i++) { const a = R() * TAU, q = rr(0.3, 1.6), s = rr(3, 12); P.put(hot ? K.ember : K.sparkCold, pos.x + Math.cos(a) * q, y + rr(0.2, 3.2), pos.z + Math.sin(a) * q, Math.cos(a) * s, rr(1, 9), Math.sin(a) * s, rr(0.8, 2.6), hot ? rr(0.05, 0.13) : 0.022, 0.01); }
      if (hot) { vfx.tongues(pos.x, y + 1.4, pos.z, 90, 19, 0.24, 0.95); for (let i = 0; i < n(26); i++) { const a = R() * TAU, s = rr(0.6, 4.6); P.put(K.fireball, pos.x + Math.cos(a) * 0.6, y + rr(0.3, 2.6), pos.z + Math.sin(a) * 0.6, Math.cos(a) * s, rr(1, 6.5), Math.sin(a) * s, rr(0.45, 0.95), 0.9, rr(1.5, 2.5)); } }
      vfx.pages(pos, 26, 7);
      vfx.flash({ x: pos.x, y: y + 2.4, z: pos.z }, { color: hot ? 0xff7020 : 0xa8d8ff, intensity: 75, duration: 0.9 });
    },
    pages(pos, count = 14, power = 4) { for (let i = 0; i < n(count); i++) { const a = R() * TAU, s = rr(0.5, 1) * power; P.put(K.page, pos.x + Math.cos(a) * 0.4, (pos.y || 0) + rr(1, 2.6), pos.z + Math.sin(a) * 0.4, Math.cos(a) * s, rr(0.3, 1.2) * power, Math.sin(a) * s, rr(4, 8), rr(0.13, 0.22), rr(0.13, 0.22)); } },
    deathDissolve(pos, secs = 3.2) {
      pos = V(pos); const y = gy(pos.x, pos.z);
      vfx.pages(pos, 34, 4);
      every(secs, (u, dt) => {
        const c = 170 * dt * Q * (u < 0.1 ? u * 10 : 1 - (u - 0.1) * 0.7);
        for (let i = 0; i < c || (i < 1 && R() < c); i++) {
          const a = R() * TAU, q = rr(0.1, 1.5), h = rr(0.1, 2.6) * (1 - u * 0.6), k = R() < 0.55 ? K.gold : K.ember;
          P.put(k, pos.x + Math.cos(a) * q, y + h, pos.z + Math.sin(a) * q, -Math.sin(a) * rr(0.6, 2.4), rr(1.2, 4.2), Math.cos(a) * rr(0.6, 2.4), rr(1.4, 3.8), rr(0.03, 0.1), 0.01);
        }
        if (R() < dt * 12 * Q) P.put(K.smoke, pos.x + rr(-1, 1), y + rr(0.2, 1.4), pos.z + rr(-1, 1), rr(-0.4, 0.4), rr(0.6, 1.6), rr(-0.4, 0.4), rr(1.6, 3.2), 0.6, 2, 0.6);
      });
      later(secs * 0.85, () => {
        P.put({ ...K.star, c0: [6, 4, 1.7], c1: [1.6, 0.8, 0.2] }, pos.x, y + 1.2, pos.z, 0, 0, 0, 0.9, 8, 1.4);
        P.put({ ...K.glow, c0: [1.9, 1.1, 0.4], c1: [0.4, 0.18, 0.04] }, pos.x, y + 1.2, pos.z, 0, 0, 0, 1.1, 2, 8);
        vfx.shockwave(pos, { radius: 22, duration: 2.2, height: 0.7, color: 0xffd080, glow: 1.4 });
        for (let i = 0; i < n(140); i++) { const a = R() * TAU, s = rr(1, 9); P.put(K.gold, pos.x, y + rr(0.4, 1.8), pos.z, Math.cos(a) * s, rr(1, 8), Math.sin(a) * s, rr(2, 5), rr(0.03, 0.09), 0.012); }
        vfx.flash({ x: pos.x, y: y + 1.6, z: pos.z }, { color: 0xffc870, intensity: 190, duration: 1.8 });
      });
    },
    shatter(what, pos, power = 0.6, dir = null) {
      pos = V(pos); const p = clamp(power, 0.2, 1.2), d = flatDir(dir), k = /lantern|lamp/.test(what) ? 'l' : /crate|gift|present|wood|tree|fence|sleigh|post/.test(what) ? 'w' : /ice|icicle/.test(what) ? 'i' : 's';
      const at = { x: pos.x, y: Math.max(pos.y, 0.4), z: pos.z };
      vfx.dust(pos, { power: 0.5 + p * 0.5 });
      vfx.chunks(at, 5 + 9 * p, k === 'w' ? WOOD : k === 'i' ? ICE : k === 'l' ? IRON : STONE, { speed: 4, up: 4, size: k === 'l' ? 0.09 : 0.18, long: k === 'w' ? 2.4 : 1, dir: d });
      for (let i = 0; i < n(5); i++) P.put(k === 's' ? { ...K.powder, c0: [0.42, 0.43, 0.46], c1: [0.36, 0.38, 0.42] } : K.powder, at.x, at.y, at.z, rr(-2, 2), rr(0.4, 2.2), rr(-2, 2), rr(0.8, 1.6), 0.3, rr(0.9, 1.7), 0.8);
      if (k === 'l') { vfx.sparks(at, null, 26, 0.9); for (let i = 0; i < n(12); i++) P.put(K.flame, at.x, at.y, at.z, rr(-2, 2), rr(0, 3), rr(-2, 2), rr(0.3, 0.7), 0.3, rr(0.5, 1), 1); vfx.flash(at, { color: 0xffa040, intensity: 90, duration: 0.4 }); snow.scorch(at.x, at.z, 0.7, 0.7); }
      if (k === 'w' && /gift|present|crate/.test(what)) for (let i = 0; i < n(9); i++) P.put({ ...K.redCloth, c0: R() < 0.5 ? [0.5, 0.02, 0.02] : [0.7, 0.45, 0.1] }, at.x, at.y, at.z, rr(-3, 3), rr(1, 5), rr(-3, 3), rr(1.2, 2.4), rr(0.06, 0.13), 0.08);
    },
    // he goes up the chimney: a column of soot, and gone
    sootBurst(pos, { power = 1 } = {}) {
      pos = V(pos); const y = gy(pos.x, pos.z);
      for (let i = 0; i < n(26 * power); i++) { const a = R() * TAU; P.put(K.smoke, pos.x + Math.cos(a) * 0.7, y + rr(0.2, 3), pos.z + Math.sin(a) * 0.7, Math.cos(a) * rr(0.4, 3), rr(0.5, 5), Math.sin(a) * rr(0.4, 3), rr(0.9, 2.2), 0.7, rr(1.4, 2.8), 1.2); }
      for (let i = 0; i < n(30 * power); i++) { const a = R() * TAU; P.put(K.ember, pos.x + Math.cos(a) * 0.5, y + rr(0.2, 2.8), pos.z + Math.sin(a) * 0.5, Math.cos(a) * 2, rr(1, 6), Math.sin(a) * 2, rr(0.8, 2), rr(0.03, 0.08), 0.01); }
      snow.scorch(pos.x, pos.z, 1.6, 0.6);
    },

    // ------------------------------------------------------------------ continuous
    trail(opts = {}) {
      const o = { ...opts };
      if (opts.color !== undefined && !opts.core) { o.core = rgb(opts.color, 2.2).map((v) => v + 1.1); o.edge = rgb(opts.color, 1.1); o.bodyK = 2.1; o.life = (opts.life || 0.17) * 1.3; }      // the hero's blade: a full crescent, not only its tip
      if (opts.fire) { o.core = [6, 3.1, 1.1]; o.edge = [2.2, 0.55, 0.08]; }
      if (opts.intensity !== undefined) o.gain = 1.25 * opts.intensity;
      const t = new Trail(root, o); trails.add(t); t.remove = () => { trails.delete(t); root.remove(t.mesh); t.g.dispose(); t.mesh.material.dispose(); }; return t;
    },
    weather({ snow: s, wind: w, embers } = {}) { if (s !== undefined) { F.target = clamp(s, 0, 1); vfx.manualSnow = true; } if (w) wind.copy(w); if (embers !== undefined) vfx.embers = embers; },
    embers: 0,

    // ------------------------------------------------------------------ listen to the fight
    bind(b, refs) {
      ref = refs || {}; vfx.world = ref.world || vfx.world; vfx.bound = true;
      const pt = (d, up = 0) => { const p = d && (d.point || d.pos); if (p && p.x !== undefined) return new THREE.Vector3(p.x, p.y ?? up, p.z); return null; };
      const hero = (up = 1.15) => { const p = ref.player.pos; return new THREE.Vector3(p.x, (p.y || 0) + up, p.z); };
      const nick = (up = 1.8) => { const p = ref.boss.pos; return new THREE.Vector3(p.x, (p.y || 0) + up, p.z); };
      const between = () => { const h = hero(), s = nick(1.4); return h.lerp(s, clamp(0.7 / Math.max(h.distanceTo(s), 0.7), 0.1, 0.5)); };
      const away = (d) => (d && d.dir && d.dir.x !== undefined ? d.dir : { x: ref.player.pos.x - ref.boss.pos.x, y: 0.2, z: ref.player.pos.z - ref.boss.pos.z });
      const unit = (d) => { const l = Math.hypot(d.x, d.y || 0, d.z) || 1; return { x: d.x / l, y: (d.y || 0) / l, z: d.z / l }; };
      const on = (name, fn) => b.on(name, (d) => fn(d || {}));
      const head = () => { const s = ref.santa && (ref.santa.sockets?.head || ref.santa.bones?.head); if (s) return s.getWorldPosition(new THREE.Vector3()); return nick(3.1); };
      // Santa
      on('boss:impact', (d) => { const p = pt(d) || nick(0), k = d.kind || 'slam', r = d.radius || 2.4, w = d.power ?? 0.8;
        if (k === 'gift' || k === 'coal') vfx.explosion(p, { radius: Math.min(r, 3), kind: k }); else vfx.slam(p, { radius: Math.min(r, 3.6), power: k === 'stomp' ? Math.max(w, 0.7) : w, crack: true });
        if (k === 'plant') vfx.rune(p, { radius: 5, duration: 3 }); });
      on('boss:step', (d) => vfx.footstep(pt(d) || nick(0), { yaw: d.yaw ?? ref.boss.yaw ?? 0, size: 1.9, side: d.side ?? d.foot ?? 0 }));
      on('boss:ring', (d) => { const max = d.max ?? 14, sp = d.speed ?? 11; vfx.shockwave(pt(d) || nick(0), { radius: max, duration: max / sp, width: d.width ?? 1.2, hot: phase >= 3, height: d.height ?? 0.85 }); });
      on('boss:ho', (d) => { const h = head(), y = ref.boss.yaw || 0, f = { x: Math.sin(y), y: 0.05, z: Math.cos(y) }; for (let i = 0; i < 4; i++) vfx.breath({ x: h.x + f.x * 0.4, y: h.y - 0.15, z: h.z + f.z * 0.4 }, f, { speed: 5 + i }); });
      on('boss:warn', (d) => { const p = pt(d); if (p) vfx.telegraph(p, { radius: d.radius ?? 2, duration: d.time ?? 1 }); });
      on('boss:lane', (d) => { if (!d.from || !d.to) return; const dx = d.to.x - d.from.x, dz = d.to.z - d.from.z; vfx.telegraph(d.from, { shape: 'line', radius: (d.width ?? 2.4) / 2, length: Math.hypot(dx, dz), yaw: Math.atan2(dx, dz), duration: (d.time ?? 1) + 0.6 }); });
      on('boss:danger', () => vfx.glint(head(), { color: 0xff2410, size: 1.5 }));
      on('boss:tick', (d) => { const p = pt(d); if (p) vfx.telegraph(p, { radius: d.radius ?? 2.4, duration: d.secs ?? 1 }); });      // a present has landed: the circle is its reach
      on('boss:swing', (d) => { st.swing = true; st.clip = d.clip || d.name || ''; });
      on('boss:swingEnd', () => { st.swing = false; });
      on('boss:break', () => { const p = nick(2); vfx.sparks(p, null, 60, 1.5); vfx.glint(p, { color: 0xffc060, size: 2.2 }); vfx.pages(p, 12, 3); });
      on('boss:draw', () => { const p = nick(0); vfx.glint(nick(2.4), { color: 0xffe0c0, size: 1.6 }); vfx.pages(p, 22, 5); vfx.puffRing(p.x, gy(p.x, p.z), p.z, 0.8, 7, 22, 1.4); });
      on('boss:phase', (d) => { const n2 = d.phase || d.n || 2; if (d.quiet) phase = n2; });
      on('boss:vanish', (d) => vfx.sootBurst(pt(d) || nick(0)));
      on('boss:appear', (d) => vfx.sootBurst(pt(d) || nick(0), { power: 0.6 }));
      on('boss:death', (d) => { st.swing = false; G.hush([MARK.TELL, MARK.LANE, MARK.RUNE]); later(d.dissolve ?? 4.6, () => { const q = nick(0); if (ref.santa && boneSeg(ref.santa, ['chest', 'spine2', 'hips'], _v) && Math.hypot(_v.x - q.x, _v.z - q.z) < 5) { q.x = _v.x; q.z = _v.z; } vfx.deathDissolve(q); }); later((d.dissolve ?? 4.6) + 1.5, () => { F.target = 0.22; phase = 1; }); });
      on('boss:roar', (d) => { if (d.phase) { phase = d.phase; vfx.phaseBurst(nick(0), { hot: phase >= 3 }); } else vfx.shockwave(nick(0), { radius: 9, duration: 0.8, height: 0.6 }); });
      on('list:write', () => { const h = ref.santa && ref.santa.bones && (ref.santa.bones.handL || ref.santa.bones['hand.L']); if (h) { h.getWorldPosition(_v); for (let i = 0; i < n(8); i++) P.put(K.gold, _v.x + rr(-0.15, 0.15), _v.y + rr(-0.15, 0.15), _v.z + rr(-0.15, 0.15), rr(-0.4, 0.4), rr(0.1, 1), rr(-0.4, 0.4), rr(0.5, 1.2), 0.035, 0.008); } });
      // hero
      let lastHit = -1;
      on('p:hitBoss', (d) => { lastHit = time; const k = d.kind || 'light'; const p = pt(d, 1.4) || between();
        const dir = d.dir && d.dir.x !== undefined ? d.dir : { x: ref.boss.pos.x - ref.player.pos.x, z: ref.boss.pos.z - ref.player.pos.z };
        if (d.result === 'armor' || d.result === 'immune') return vfx.clash(p, { x: -dir.x, z: -dir.z }, 0.6);
        const l = Math.hypot(dir.x, dir.z) || 1; vfx.hit(p, { x: dir.x / l, z: dir.z / l }, { kind: /riposte|crit/.test(k) || d.crit ? 'crit' : /heavy|charged|art|counter/.test(k) || d.power >= 0.75 ? 'heavy' : 'flesh', power: /charged|riposte|art/.test(k) ? 1.2 : /heavy|counter/.test(k) ? 1 : Math.min(0.7, 0.35 + (d.combo || 0) * 0.1) }); });
      on('boss:hurt', (d) => { if (time - lastHit > 0.08) { const p = pt(d, 1.4); if (p) vfx.hit(p, { x: ref.boss.pos.x - ref.player.pos.x, z: ref.boss.pos.z - ref.player.pos.z }, { kind: d.crit ? 'crit' : 'flesh' }); } });
      on('p:hurt', (d) => vfx.playerHit(pt(d, 1.1) || hero(), unit(away(d)), clamp((d.dmg || 25) / 50, 0.3, 1.2)));
      on('p:deflect', (d) => vfx.deflect(pt(d, 1.3) || between(), unit(away(d))));
      on('p:block', (d) => vfx.clash(pt(d, 1.2) || between(), unit(away(d)), 0.55));
      on('p:guardBreak', (d) => { const p = pt(d, 1.2) || between(); vfx.clash(p, unit(away(d)), 1.2); });
      on('p:evade', (d) => { if (d.perfect) vfx.perfectDodge(hero(0)); });
      on('p:dodge', (d) => { if (d.back) return vfx.dust(hero(0), { power: 0.6 }); if (d.dir && d.dir.x !== undefined) return vfx.roll(hero(0), d.dir); { const y = d.yaw ?? (d.vec ? Math.atan2(d.vec.x, d.vec.z) : ref.player.rollYaw ?? ref.player.yaw ?? 0); vfx.roll(hero(0), d.vec || { x: Math.sin(y), z: Math.cos(y) }); } });
      on('p:perfect', () => vfx.perfectDodge(hero(0)));
      on('p:emberReady', () => vfx.glint(hero(1), { color: 0xffa040, size: 0.7 }));
      on('p:healed', () => vfx.heal(hero(0)));
      on('p:burst', (d) => vfx.lanternBurst(pt(d, 1.2) || hero(1.3), { x: Math.sin(ref.player.yaw || 0), z: Math.cos(ref.player.yaw || 0) }));
      on('p:dead', () => { const p = hero(0.9); vfx.blood(p, { x: Math.sin((ref.player.yaw || 0) + Math.PI), z: Math.cos((ref.player.yaw || 0) + Math.PI) }, 40, 1.2); later(1.6, () => { for (let i = 0; i < 5; i++) snow.blood(ref.player.pos.x + rr(-0.5, 0.5), ref.player.pos.z + rr(-0.5, 0.5), rr(0.6, 1.1), 1); }); });
      const step = (d) => { st.steps = true; vfx.footstep(pt(d) || hero(0), { yaw: d.yaw ?? ref.player.yaw ?? 0, size: 1, side: d.side ?? d.foot ?? 0, run: d.run ?? true }); };
      on('p:step', step); on('player:step', step); on('hero:step', step);
      on('p:land', (d) => vfx.dust(pt(d) || hero(0), { power: 0.9 }));
      const wd = (d) => vfx.shatter(String(d.what || d.type || 'stone'), pt(d) || { x: d.x || 0, y: d.y || 0.5, z: d.z || 0 }, d.power ?? 0.6, d.dir);
      on('break', wd);
      return vfx;
    },

    setQuality(q) { Q = q === 'low' ? 0.5 : q === 'medium' ? 0.75 : 1; F.count = Math.round((q === 'low' ? 0.5 : q === 'medium' ? 0.75 : 1) * F.g.getAttribute('s0').count); },

    // ------------------------------------------------------------------ frame
    update(dt, info = {}) {
      if (!(dt >= 0)) dt = 0; dt = Math.min(dt, 0.1); time += dt;
      const now = performance.now(), wall = clamp((now - clock) / 1000, 0, 0.05); clock = now;      // flash lights fade in real time, so a hit-stop never freezes a white screen
      const w = vfx.world;
      if (w) {
        if (w.wind) wind.copy(w.wind);
        if (w.moon && w.moon.color) {                                          // smoke and snow take the colour of the night they hang in
          if (hemi === null) { hemi = false; scene.traverse((o) => { if (o.isHemisphereLight) hemi = o; }); }
          const m = w.moon, k = m.intensity / Math.PI; shared.uMoonC.value.set(m.color.r * k, m.color.g * k, m.color.b * k);
          if (hemi) { const h = hemi.intensity / Math.PI, a = hemi.color, g = hemi.groundColor; shared.uAmbT.value.set(a.r * h + m.color.r * k * 0.05, a.g * h + m.color.g * k * 0.05, a.b * h + m.color.b * k * 0.05); shared.uAmbB.value.set(g.r * h + m.color.r * k * 0.08, g.g * h + m.color.g * k * 0.08, g.b * h + m.color.b * k * 0.08); }
        }
        if (w.blizzard !== undefined && !vfx.manualSnow) F.target = clamp(0.2 + 0.8 * w.blizzard, 0, 1);
        if (w.lightDir || w.moonDir) shared.uMoon.value.copy(w.lightDir || w.moonDir).normalize(); else if (w.moon && w.moon.position) { shared.uMoon.value.copy(w.moon.position).sub(w.moon.target ? w.moon.target.position : _v.set(0, 0, 0)).normalize(); }
      }
      if (scene.fog) { const f = scene.fog, c = f.color; shared.uFog.value.set(c.r, c.g, c.b, f.density !== undefined ? f.density : 1.6 / f.far); }
      shared.uWind.value.copy(wind);
      for (let i = timers.length - 1; i >= 0; i--) if (time >= timers[i].t) { const f = timers[i].fn; timers.splice(i, 1); f(); }
      for (let i = jobs.length - 1; i >= 0; i--) { const j = jobs[i]; j.t += dt; const u = Math.min(1, j.t / j.dur); j.fn(u, dt, j.t); if (u >= 1) { const k = jobs.indexOf(j); if (k >= 0) jobs.splice(k, 1); } }
      if (ref.player) follow(dt);
      ambient(dt, info);
      lights.forEach((s, i) => {
        s.t += Math.max(dt, wall * 0.75); const k = Math.max(0, 1 - s.t / s.dur); s.l.intensity = s.peak * k * k;
        const u = i ? shared.uL1.value : shared.uL0.value, c = i ? shared.uL1c.value : shared.uL0c.value;
        u.set(s.l.position.x, s.l.position.y, s.l.position.z, s.l.intensity * 0.055); c.set(s.l.color.r, s.l.color.g, s.l.color.b);
      });
      vfx.eye.setFromMatrixPosition(camera.matrixWorld); props.update(dt); P.update(dt); G.update(dt); D.update(dt);
      for (const t of trails) t.update(dt);
      F.update(dt, camera, wind, renderer.domElement.height || 1080);
      snow.update(dt);
    },
    reset() {
      timers.length = 0; jobs.length = 0; phase = 1; st.swing = false; F.target = 0.45; vfx.embers = 0;
      P.clear(); G.clear(); D.clear(); props.clear(); snow.clear(); for (const t of trails) t.clear();
      for (const s of lights) { s.peak = 0; s.l.intensity = 0; }
    },
  };

  const props = createProps({ root, shared, vfx, P, K, rr });
  vfx.projectile = props.projectile; vfx.reindeer = props.reindeer;

  // ---- things that follow the fighters every frame
  const st = { swing: false, clip: '', steps: false, walked: 0, foot: 1, breathH: 0, breathS: 0, last: new THREE.Vector3(), drag: new THREE.Vector3(), hasDrag: false, tipH: new THREE.Vector3(), tipS: new THREE.Vector3(), velS: new THREE.Vector3() };
  let tSack = null, tCane = null;
  function boneSeg(o, names, out) { for (const s of names) { const b = o && ((o.sockets && o.sockets[s]) || (o.bones && o.bones[s])); if (b && b.getWorldPosition) { b.updateWorldMatrix(true, false); b.getWorldPosition(out); return true; } } return false; }
  function follow(dt) {
    const pl = ref.player, bo = ref.boss, hero = ref.hero, santa = ref.santa; if (dt <= 0) return;
    // sword
    let sw = pl.sword || (pl.anim && pl.anim.sword) || (hero && hero.anim && hero.anim.sword) || null, ok = false;
    if (sw && sw.base && sw.base.isVector3) { _a.copy(sw.base); _b.copy(sw.tip); ok = true; }
    else if (hero && hero.sword && hero.sword.obj) { hero.sword.obj.updateWorldMatrix(true, false); hero.sword.obj.getWorldPosition(_a); _b.set(0, 0, hero.sword.length || 1.15).applyMatrix4(hero.sword.obj.matrixWorld); ok = true; }
    if (ok) {
      const sp = _b.distanceTo(st.tipH) / dt; st.tipH.copy(_b);
      const s = pl.state || '', att = /attack|art|riposte|counter|heavy|light|swing/.test(s);
      if (att && sp > 5.5 && sp < 160) {
        if (_b.y < 0.22) { if (st.hasDrag) snow.groove(st.drag.x, st.drag.z, _b.x, _b.z, 0.09, 0.7); st.drag.copy(_b); st.hasDrag = true; if (R() < 0.5) vfx.grains(_b.x, 0.05, _b.z, 3, 1.4, 2); } else st.hasDrag = false;
      } else st.hasDrag = false;
    }
    // sack and crozier
    if (santa && bo) {
      const cane = (bo.phase || 1) >= 2;
      const got = cane ? boneSeg(santa, ['crozierGrip', 'crozier', 'gripR'], _a) && boneSeg(santa, ['crozierTip'], _b) : boneSeg(santa, ['sackNeck', 'sack', 'gripR'], _a) && boneSeg(santa, ['sackHead', 'sackTip', 'sackBody'], _b);
      if (got) {
        const sp = _b.distanceTo(st.tipS) / dt; st.velS.copy(_b).sub(st.tipS).divideScalar(dt); st.tipS.copy(_b); const t = cane ? tCane : tSack;
        if (st.swing && sp > 5 && sp < 260) {
          if (cane) { if (phase >= 3) t.color([7, 3, 0.8], [2.6, 0.5, 0.06], 1.3); else t.color([3, 2.6, 2.4], [1.7, 0.16, 0.12], 1.15); t.push(_w.copy(_a).lerp(_b, 0.35), _b); }
          else { _w.copy(_b).sub(_a).normalize(); t.push(_v.copy(_b).addScaledVector(_w, -0.95), _a.copy(_b).addScaledVector(_w, 0.72)); }
          const low = _b.y - (cane ? 0.1 : 0.7);
          if (low < 1.5) { const g1 = gy(_b.x, _b.z), q = Math.min(1, 14 / Math.max(sp, 1)); for (let i = 0; i < n(3); i++) P.put(K.jet, _b.x + rr(-0.4, 0.4), g1 + rr(0.05, 0.3), _b.z + rr(-0.4, 0.4), st.velS.x * q * rr(0.25, 0.75) + rr(-1.5, 1.5), rr(0.6, 3.2), st.velS.z * q * rr(0.25, 0.75) + rr(-1.5, 1.5), rr(0.35, 0.7), 0.16, rr(0.5, 0.95), 0.9); vfx.grains(_b.x, g1 + 0.1, _b.z, 4, 2, 3, st.velS, 0.35 * q); }
          if (low < 1.1 && R() < 0.8) { const g0 = gy(_b.x, _b.z); P.put(K.powder, _b.x + rr(-0.4, 0.4), g0 + 0.15, _b.z + rr(-0.4, 0.4), rr(-1.5, 1.5), rr(0.6, 2), rr(-1.5, 1.5), rr(0.6, 1.1), 0.3, rr(0.8, 1.5), 0.6); if (low < 0.5) snow.sweep(_b.x, _b.z, R() * TAU, 0.5, 0.5, 0.35); }
        } else t.stop();
        if (cane && phase >= 3 && !bo.dead) { // the crozier burns
          const pA = st.pA || (st.pA = _a.clone()), pB = st.pB || (st.pB = _b.clone()); if (pB.distanceToSquared(_b) > 16) { pA.copy(_a); pB.copy(_b); }
          const c = (sp < 6 ? 60 : 110) * dt * Q; for (let i = 0; i < c; i++) { if (i + 1 > c && R() > c - i) break; const q = rr(0.4, 1.02), h = R(); _w.copy(_a).lerp(_b, q); _w.x += (pA.x + (pB.x - pA.x) * q - _w.x) * h; _w.y += (pA.y + (pB.y - pA.y) * q - _w.y) * h; _w.z += (pA.z + (pB.z - pA.z) * q - _w.z) * h; P.put(K.ember, _w.x + rr(-0.04, 0.04), _w.y, _w.z + rr(-0.04, 0.04), rr(-0.35, 0.35), rr(0.5, 1.9), rr(-0.35, 0.35), rr(0.5, 1.3), rr(0.016, 0.036), 0.006); } pA.copy(_a); pB.copy(_b);
        }
      }
      if ((bo.y || 0) > 0.8 && !bo.hidden) { const c = n(3), fall = (bo.y - (st.yS || 0)) < 0; for (let i = 0; i < c; i++) { const hot = fall && phase >= 3 && R() < 0.4; P.put(hot ? K.fireball : K.smoke, bo.pos.x + rr(-0.6, 0.6), bo.y + rr(0, 2.2), bo.pos.z + rr(-0.6, 0.6), rr(-0.7, 0.7), rr(-0.5, 1), rr(-0.7, 0.7), rr(0.5, 1.1), 0.16, rr(0.8, 1.4), 0.9); for (let j = 0; j < 3; j++) P.put(K.ember, bo.pos.x + rr(-0.7, 0.7), bo.y + rr(0, 2.4), bo.pos.z + rr(-0.7, 0.7), rr(-1, 1), rr(-1, 2), rr(-1, 1), rr(0.5, 1.4), rr(0.025, 0.065), 0.01); } }
      st.yS = bo.y || 0;
      // his breath
      st.breathS -= dt; if (st.breathS < 0 && !bo.dead) { st.breathS = bo.staggered ? 0.9 : rr(1.9, 2.8); if (boneSeg(santa, ['head'], _v)) { const y = bo.yaw || 0; for (let i = 0; i < 4; i++) P.put(phase >= 3 ? K.smoke : K.steam, _v.x + Math.sin(y) * 0.45, _v.y + 0.02, _v.z + Math.cos(y) * 0.45, Math.sin(y) * rr(0.7, 1.7), rr(-0.15, 0.2), Math.cos(y) * rr(0.7, 1.7), rr(1, 1.9), 0.14, rr(0.6, 1.1), phase >= 3 ? 0.5 : 1.5, i * 0.07); } }
    }
    // hero: breath and footprints when nobody sends steps
    st.breathH -= dt; if (st.breathH < 0) { const tired = pl.stMax ? 1 - (pl.st || 0) / pl.stMax : 0; st.breathH = rr(1.5, 2.2) - tired * 0.9; const y = pl.yaw || 0; for (let i = 0; i < 2; i++) P.put(K.steam, pl.pos.x + Math.sin(y) * 0.2, (pl.pos.y || 0) + 1.58, pl.pos.z + Math.cos(y) * 0.2, Math.sin(y) * rr(0.4, 0.9), rr(0, 0.2), Math.cos(y) * rr(0.4, 0.9), rr(0.7, 1.2), 0.05, rr(0.25, 0.4), 1.2, i * 0.08); }
    const mv = Math.hypot(pl.pos.x - st.last.x, pl.pos.z - st.last.z);
    if (!st.steps && mv < 1.5 && !/roll|dodge|down|dead|grab|back/.test(pl.state || '')) {
      st.walked += mv; const run = mv / dt > 3.2; if (st.walked > (run ? 1.05 : 0.7)) { st.walked = 0; st.foot = -st.foot; const y = Math.atan2(pl.pos.x - st.last.x, pl.pos.z - st.last.z); vfx.footstep({ x: pl.pos.x + Math.cos(y) * 0.11 * st.foot, y: 0, z: pl.pos.z - Math.sin(y) * 0.11 * st.foot }, { yaw: y, side: st.foot, run }); }
    }
    st.last.copy(pl.pos);
  }

  let drift = 0;
  function ambient(dt, info) {
    const amt = F.amount, sp = Math.hypot(wind.x, wind.z);
    drift += dt * (1.5 + sp * 0.9 + amt * 5) * Q;                            // spindrift crawling over the snow
    camera.getWorldPosition(_v); camera.getWorldDirection(_w);
    while (drift > 1) {
      drift--; const a = rr(-0.9, 0.9), q = rr(4, 22), h = Math.atan2(_w.x, _w.z) + a, x = _v.x + Math.sin(h) * q, z = _v.z + Math.cos(h) * q;
      if (x * x + z * z < 900) P.put(K.mist, x, gy(x, z) + rr(0.1, 0.5), z, wind.x * rr(0.8, 1.6), rr(0, 0.25), wind.z * rr(0.8, 1.6), rr(1.8, 3.6), rr(0.5, 1), rr(1.6, 3.2), 0.5 + amt * 0.55);
      if (vfx.embers > 0 || phase >= 3) { const c = phase >= 3 ? 2 : 1; for (let i = 0; i < c; i++) { const b = R() * TAU, d = rr(2, 16), o = info.bossPos || _v; P.put(K.ember, o.x + Math.cos(b) * d, rr(0, 1.2), o.z + Math.sin(b) * d, rr(-0.6, 0.6), rr(0.5, 1.8), rr(-0.6, 0.6), rr(1.8, 4), rr(0.02, 0.05), 0.008); } }
    }
  }
  // everything that appears in the fight exists before it starts, so nothing is compiled in the middle of a swing
  tSack = vfx.trail({ core: [0.85, 0.95, 1.15], edge: [0.42, 0.26, 0.26], gain: 0.9, dark: 0.7, life: 0.3, edgeK: 0.1, bodyK: 2.4 });
  tCane = vfx.trail({ core: [3, 2.6, 2.4], edge: [1.7, 0.16, 0.12], gain: 1.15, life: 0.24, stripe: 1, dark: 0.3 });
  const warm = [];
  for (const k of ['gift', 'gift', 'gift', 'coal', 'coal', 'ornament']) warm.push(vfx.projectile(k));
  for (let i = 0; i < 8; i++) warm.push(vfx.reindeer());
  for (const h of warm) h.remove();
  return vfx;
}
