// What a hit leaves behind: sparks, blood that really lands where it falls, candy splinters, embers from his wounds.
// Library file: fx/index.js calls initImpacts(G) once, updateImpacts(dt) every frame, resetImpacts() on a new attempt.
import * as THREE from 'three';
import { P, SPR } from './particles.js';
import { groundHeight } from '../world/terrain.js';
import { settings } from '../settings.js';

const V = THREE.Vector3;
const UP = new V(0, 1, 0);
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

// linear HDR colours (tuned against the art bible: gold = answered, dark blood, ember only once he burns)
const WHITE_GOLD = [1.0, 0.86, 0.58];
const GOLD = [1.0, 0.52, 0.14];
const ORANGE = [1.0, 0.24, 0.035];
const IRON_RED = [0.55, 0.05, 0.01];
const STEEL = [0.72, 0.82, 1.0];
const BLOOD = [0.17, 0.0055, 0.0085];
const BLOOD_DARK = [0.05, 0.0018, 0.0028];
const EMBER = [1.0, 0.18, 0.025];
const EMBER_CORE = [1.0, 0.62, 0.26];
const SOOT = [0.010, 0.008, 0.007];
const HURT = [1.0, 0.20, 0.07];
const CANDY_RED = [0.30, 0.008, 0.012];
const CANDY_WHITE = [0.62, 0.58, 0.52];
const FUR = [0.58, 0.56, 0.50];
const WOOL = [0.22, 0.006, 0.010];
const FROST = [0.40, 0.49, 0.68];
const DUST = [0.58, 0.67, 0.85];
const BURLAP = [0.20, 0.13, 0.065];
const CHAFF = [0.34, 0.26, 0.17];

let G = null;
let calm = 1;                                // comfort setting 'reduce flashes': smaller, softer stars and light
const _n = new V(), _s = new V(), _u = new V(), _d = new V(), _p = new V(), _o = new V(), _t = new V();
const tipPrev = new V(), tipVel = new V();
let tipReady = false;
let alight = false;                          // the sword was drawn through his flames and burns

const N = (n) => Math.max(1, Math.round(n));   // the engine scales counts by the quality setting itself

/* ---------- droplets whose landing point is known: the stain appears exactly where and when the drop lands ---------- */
const MAXL = 96;
const land = [];
for (let i = 0; i < MAXL; i++) land.push({ on: false, t: 0, x: 0, z: 0, size: 0, rot: 0, kind: 0 });
let landI = 0;
const heroSpec = {
  pos: [0, 0, 0], vel: [0, 0, 0], speed: 0, cone: 0, life: 1, size: 0.05, sizeEnd: 0.045, color: BLOOD, glow: 1, alpha: 1,
  fadeIn: 0, fadeOut: 0, gravity: 11, drag: 0, sprite: SPR.DROP, add: 0, lit: 1, stretch: 0.028, floor: null, bounce: 0,
};
// kind 0 = blood, 1 = molten (hisses, leaves a small burn), 2 = spark that only hisses
function hero(p, vx, vy, vz, size, kind) {
  const g = 11; let y0 = Math.max(0.02, p.y - groundHeight(p.x, p.z) - 0.02);
  let t = (vy + Math.sqrt(vy * vy + 2 * g * y0)) / g;
  y0 = Math.max(0.02, p.y - groundHeight(p.x + vx * t, p.z + vz * t) - 0.02);
  t = (vy + Math.sqrt(vy * vy + 2 * g * y0)) / g;
  const s = heroSpec;
  s.pos[0] = p.x; s.pos[1] = p.y; s.pos[2] = p.z;
  s.vel[0] = vx; s.vel[1] = vy; s.vel[2] = vz;
  const w = kind === 0 ? size * 0.5 : size * 0.65; s.life = t; s.size = w; s.sizeEnd = w * 0.8; s.gravity = g;
  if (kind === 0) { s.color = BLOOD; s.colorEnd = BLOOD_DARK; s.glow = 1; s.add = 0; s.lit = 0.6; s.sprite = SPR.DROP; s.stretch = 0.014; }
  else { s.color = EMBER_CORE; s.colorEnd = EMBER; s.glow = kind === 1 ? 7 : 5; s.add = 1; s.lit = 0; s.sprite = SPR.SPARK; s.stretch = 0.03; }
  P.burst(1, s);
  const l = land[landI]; landI = (landI + 1) % MAXL;
  l.on = true; l.t = t; l.x = p.x + vx * t; l.z = p.z + vz * t; l.kind = kind;
  const h = Math.hypot(vx, vz);
  l.size = size * (kind === 0 ? rnd(3.2, 6.0) : 3.2) * (1 + h * 0.05);
  l.rot = Math.atan2(vx, vz);
}

const hissSpec = {
  pos: [0, 0, 0], spread: 0.02, dir: [0, 1, 0], cone: 0.35, speed: [0.25, 0.7], life: [0.45, 0.9], size: [0.07, 0.13], sizeEnd: [0.28, 0.5],
  color: FROST, alpha: 0.16, fadeIn: 0.15, fadeOut: 0.8, gravity: -0.25, drag: 1.2, turb: 0.05, spin: [-1, 1], sprite: SPR.SMOKE, add: 0, lit: 1, floor: null,
};
// fresh blood is warm, the night is not
const warmth = {
  pos: [0, 0, 0], spread: 0.05, dir: [0, 1, 0], cone: 0.3, speed: [0.15, 0.45], life: [0.9, 1.7], size: [0.10, 0.18], sizeEnd: [0.4, 0.7],
  color: FROST, alpha: [0.05, 0.1], fadeIn: 0.25, fadeOut: 0.7, gravity: -0.18, drag: 1, turb: 0.08, spin: [-0.7, 0.7], sprite: SPR.WISP, add: 0, lit: 0.9, floor: null,
};
const coalSpec = {
  pos: [0, 0, 0], spread: 0.015, speed: 0, life: [0.7, 1.4], size: [0.05, 0.09], sizeEnd: 0.02, color: EMBER, colorEnd: IRON_RED,
  glow: 4, alpha: 1, fadeIn: 0, fadeOut: 0.7, gravity: 0, drag: 0, sprite: SPR.GLOW, add: 1, lit: 0, floor: null,
};

/* ---------- stains in the snow ---------- */
const mark = { size: 0.2, rot: 0, a: 0.7 };
function stain(kind, x, z, size, rot) {
  const d = G?.decals; if (!d) return;
  if (kind === 'blood' && d.add) { _t.set(x, 0, z); d.add('blood', _t, size, rot); return; }     // a fat drop, stretched along its flight
  mark.size = size; mark.rot = rot; d.stamp?.(kind, x, z, mark);
}

/* ---------- light ---------- */
function flash(pos, color, power, dur, radius) { G?.lights?.flash?.(pos, color, power * calm, dur, radius); }

/* ---------- specs (mutated in place, never re-allocated) ---------- */
const v3 = (v, a) => { a[0] = v.x; a[1] = v.y; a[2] = v.z; return a; };
const mk = (o) => ({ pos: [0, 0, 0], dir: [0, 1, 0], ...o });

const streak = mk({ cone: 0, color: WHITE_GOLD, alpha: 1, fadeIn: 0, fadeOut: 0.7, gravity: 0, drag: 0, sprite: SPR.SPARK, add: 1, lit: 0, floor: null });
const star = mk({ speed: 0, life: 0.075, size: 1.5, sizeEnd: 0.5, color: WHITE_GOLD, glow: 7, alpha: 1, fadeIn: 0, fadeOut: 0.7, rot: [-0.12, 0.12], sprite: SPR.STAR, add: 1, floor: null, gravity: 0 });
const halo = mk({ speed: 0, life: 0.14, size: 0.7, sizeEnd: 1.7, color: GOLD, glow: 0.8, alpha: 0.55, fadeIn: 0, fadeOut: 1, sprite: SPR.GLOW, add: 1, floor: null, gravity: 0 });
const ring = mk({ speed: 0, life: 0.15, size: 0.5, sizeEnd: 2.4, color: WHITE_GOLD, glow: 0.8, alpha: 0.12, fadeIn: 0, fadeOut: 1, sprite: SPR.SHOCK, add: 1, floor: null, gravity: 0 });
const fan = mk({ spread: 0.05, cone: 0.62, speed: [5, 17], life: [0.22, 0.75], size: [0.016, 0.034], sizeEnd: 0.006, color: WHITE_GOLD, colorEnd: ORANGE, glow: [3.5, 9], alpha: 1, fadeIn: 0, fadeOut: 0.35, gravity: 13, drag: 1.7, sprite: SPR.SPARK, add: 1, lit: 0, stretch: 0.024, floor: 0.015, bounce: 0.38 });
const ball = mk({ spread: 0.04, cone: Math.PI, speed: [2, 8], life: [0.16, 0.45], size: [0.014, 0.026], sizeEnd: 0.004, color: WHITE_GOLD, colorEnd: GOLD, glow: [5, 10], alpha: 1, fadeIn: 0, fadeOut: 0.4, gravity: 9, drag: 2.4, sprite: SPR.SPARK, add: 1, lit: 0, stretch: 0.02, floor: 0.015, bounce: 0.3 });
const splinter = mk({ spread: 0.06, cone: 0.95, speed: [2.2, 7], life: [1.6, 3.2], size: [0.03, 0.085], color: CANDY_RED, glow: 1, alpha: 1, fadeIn: 0, fadeOut: 0.12, gravity: 9.8, drag: 0.35, spin: [-22, 22], rot: [0, 6.28], sprite: SPR.SHARD, add: 0, lit: 1, mode: 'tumble', floor: 0.02, bounce: 0.36 });
const slashLine = mk({ cone: 0, speed: 9, life: 0.1, size: 0.085, sizeEnd: 0.03, color: STEEL, glow: 5, alpha: 1, fadeIn: 0, fadeOut: 0.6, gravity: 0, drag: 0, sprite: SPR.SPARK, add: 1, lit: 0, stretch: 0.19, floor: null });
const splash = mk({ speed: [0.6, 1.6], cone: 0.4, life: [0.15, 0.22], size: [0.26, 0.42], sizeEnd: [0.7, 1.05], color: BLOOD, colorEnd: BLOOD_DARK, alpha: 0.95, fadeIn: 0, fadeOut: 0.6, gravity: 0, drag: 0, rot: [0, 6.28], sprite: SPR.SPLAT, add: 0, lit: 0.6, floor: null });
const drops = mk({ spread: 0.05, cone: 0.34, speed: [2.5, 8.5], life: [0.55, 1.1], size: [0.024, 0.050], sizeEnd: 0.016, color: BLOOD, colorEnd: BLOOD_DARK, alpha: 0.9, fadeIn: 0, fadeOut: 0.1, gravity: 11.5, drag: 0.9, sprite: SPR.DROP, add: 0, lit: 0.8, stretch: 0.016, floor: 0.012, bounce: 0 });
const specks = mk({ spread: 0.07, cone: 0.46, speed: [3, 11], life: [0.4, 0.9], size: [0.011, 0.024], sizeEnd: 0.009, color: BLOOD, colorEnd: BLOOD_DARK, alpha: 0.9, fadeIn: 0, fadeOut: 0.2, gravity: 11, drag: 1.6, sprite: SPR.DROP, add: 0, lit: 0.7, stretch: 0.013, floor: 0.012, bounce: 0 });
const spray = mk({ spread: 0.08, cone: 0.35, speed: [1.6, 4.2], life: [0.2, 0.36], size: [0.22, 0.34], sizeEnd: [0.6, 0.95], color: BLOOD, colorEnd: BLOOD_DARK, alpha: 0.75, fadeIn: 0, fadeOut: 0.75, gravity: 3, drag: 3.2, rot: [0, 6.28], sprite: SPR.GRAINS, add: 0, lit: 0.6, floor: null });
const lint = mk({ spread: 0.12, cone: 1.1, speed: [0.8, 3.2], life: [1.1, 2.4], size: [0.035, 0.09], color: WOOL, alpha: 0.95, fadeIn: 0, fadeOut: 0.35, gravity: 1.5, drag: 2.6, turb: 0.35, spin: [-6, 6], rot: [0, 6.28], sprite: SPR.FEATHER, add: 0, lit: 1, mode: 'tumble', floor: 0.02, bounce: 0 });
const dust = mk({ spread: 0.12, cone: 1.0, speed: [0.7, 2.4], life: [0.35, 0.7], size: [0.22, 0.4], sizeEnd: [0.6, 1.0], color: DUST, alpha: 0.24, fadeIn: 0.05, fadeOut: 0.85, gravity: 1.2, drag: 2.2, spin: [-1.4, 1.4], rot: [0, 6.28], sprite: SPR.SNOWPUFF, add: 0, lit: 1, floor: null });
const coals = mk({ spread: 0.06, cone: 0.5, speed: [3, 10], life: [0.4, 1.1], size: [0.015, 0.04], sizeEnd: 0.01, color: EMBER_CORE, colorEnd: EMBER, glow: [3.5, 8], alpha: 1, fadeIn: 0, fadeOut: 0.4, gravity: 10, drag: 1.3, sprite: SPR.SPARK, add: 1, lit: 0, stretch: 0.02, floor: 0.015, bounce: 0.3 });
const cinders = mk({ spread: 0.2, cone: 1.2, speed: [0.6, 2.4], life: [1.0, 2.2], size: [0.015, 0.035], sizeEnd: 0.006, color: EMBER, colorEnd: IRON_RED, glow: [3, 6], alpha: 1, fadeIn: 0, fadeOut: 0.5, gravity: -1.1, drag: 1.4, turb: 0.5, sprite: SPR.EMBER, add: 1, lit: 0, floor: null });
const sootPuff = mk({ spread: 0.1, cone: 0.9, speed: [0.5, 1.6], life: [0.5, 0.95], size: [0.2, 0.34], sizeEnd: [0.7, 1.1], color: SOOT, alpha: 0.42, fadeIn: 0.05, fadeOut: 0.85, gravity: -0.8, drag: 1.8, spin: [-1.2, 1.2], rot: [0, 6.28], sprite: SPR.SMOKE, add: 0, lit: 1, floor: null });
const grind = mk({ spread: 0.04, cone: 0.42, speed: [2.5, 8], life: [0.18, 0.5], size: [0.012, 0.026], sizeEnd: 0.004, color: WHITE_GOLD, colorEnd: ORANGE, glow: [4, 9], alpha: 1, fadeIn: 0, fadeOut: 0.4, gravity: 11, drag: 1.8, sprite: SPR.SPARK, add: 1, lit: 0, stretch: 0.022, floor: 0.012, bounce: 0.35 });

const asV = (d, out) => (!d ? null : d.isVector3 ? d : Array.isArray(d) ? out.set(d[0], d[1], d[2]) : out.set(d.x || 0, d.y || 0, d.z || 0));
const _in = new V(), _pin = new V();
const own = (p) => (p === _pin ? p : _pin.set(p.x ?? p[0], p.y ?? p[1], p.z ?? p[2]));
function bleed(n, pos, dir) {                               // uses the current speed and cone of `drops`
  emit(n * 0.32, drops, pos, dir);
  specks.cone = Math.min(Math.PI, drops.cone * 1.35); specks.speed[0] = drops.speed[0] * 1.1; specks.speed[1] = drops.speed[1] * 1.3;
  emit(n * 0.95, specks, pos, dir);
}
function emit(n, spec, pos, dir) {
  v3(pos, spec.pos); if (dir) v3(dir, spec.dir);
  if (spec.floor !== null) spec.floor = groundHeight(pos.x, pos.z) + 0.012;
  P.burst(N(n), spec);
}
// one thin streak of light that starts at pos and points along dir
function ray(pos, dir, len, width, color, glow, life) {
  const s = streak; s.color = color; s.glow = glow; s.life = life; s.size = width; s.sizeEnd = width * 0.3; s.stretch = (len - width) / 2; s.speed = 2;
  s.pos[0] = pos.x + dir.x * len * 0.85; s.pos[1] = pos.y + dir.y * len * 0.85; s.pos[2] = pos.z + dir.z * len * 0.85;
  v3(dir, s.dir); P.burst(1, s);
}
const _r = new V(), _q = new V(), _cr = new V(), _cu = new V();
// a small broken star: hot for two frames, gone by the fifth; it must never cover what the fighters do
function glint(pos, size, glow, color = WHITE_GOLD) {
  size *= 0.5 + 0.5 * calm; glow *= calm;
  star.size = size; star.sizeEnd = size * 0.35; star.glow = glow; star.color = color; star.rot[0] = -0.12; star.rot[1] = 0.12; emit(1, star, pos);
  const cam = G?.camera; if (!cam) return;
  _cr.setFromMatrixColumn(cam.matrixWorld, 0); _cu.setFromMatrixColumn(cam.matrixWorld, 1);
  ray(pos, _cr, size * 0.95, size * 0.022, color, glow, 0.085); ray(pos, _r.copy(_cr).negate(), size * 0.95, size * 0.022, color, glow, 0.085);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.257 + rnd(-0.45, 0.45); if (Math.abs(Math.sin(a)) < 0.25) continue;
    ray(pos, _r.copy(_cr).multiplyScalar(Math.cos(a)).addScaledVector(_cu, Math.sin(a)), size * rnd(0.3, 0.6), size * 0.016, color, glow * 0.6, rnd(0.05, 0.08));
  }
}

/* ---------- which way did the blade travel, which way is out of his body ---------- */
function swingDir(given, out) {
  const sp = tipVel.length();
  if (sp > 3.5) return out.copy(tipVel).divideScalar(sp);
  if (given && given.lengthSq?.() > 1e-4) return out.copy(given).normalize();
  return out.set(rnd(-1, 1), 0.2, rnd(-1, 1)).normalize();
}
function outward(pos, centre, out) {
  if (centre) out.set(pos.x - centre.x, 0, pos.z - centre.z); else out.set(0, 0, 0);
  if (out.lengthSq() < 1e-4 && G?.camera) { out.subVectors(G.camera.position, pos); out.y = 0; }
  return out.lengthSq() > 1e-6 ? out.normalize() : out.set(0, 0, 1);
}

// The camera looks over your shoulder, so the point where iron meets iron must sit on the blade, not behind your back.
function onBlade(pos) {
  const w = G?.player?.sword; if (!w?.tip || !w.base) return;
  _q.lerpVectors(w.base, w.tip, 0.6); if (_q.distanceToSquared(pos) > 4) return;
  pos.lerp(_q, 0.65); pos.y += 0.12;
}

/* ==================================================== DEFENCE ==================================================== */
// Sword meets crozier. perfect = answered in time: a white-gold star, a long fan of sparks that bounce and hiss in the snow, enamel flies.
export function deflectSparks(pos, dir, power = 1, perfect = true, streak = 0) {
  pos = own(pos); dir = asV(dir, _in);
  const grow = 1 + Math.min(streak, 6) * 0.09;              // every deflect in a row burns a little brighter
  onBlade(pos);
  outward(pos, G?.boss?.pos, _n);
  if (dir && dir.lengthSq() > 1e-4) _s.copy(dir).normalize(); else swingDir(null, _s);
  _d.copy(_s).multiplyScalar(0.8).addScaledVector(_n, 0.35).addScaledVector(UP, 0.45).normalize();
  if (perfect) {
    glint(pos, 1.7 * grow, 7);
    halo.glow = 0.8; halo.sizeEnd = 1.8 * grow; emit(1, halo, pos);
    ring.sizeEnd = 2.5 * grow; emit(1, ring, pos);
    emit(50 * power * grow, fan, pos, _d);
    _o.copy(_d).multiplyScalar(-0.7).addScaledVector(UP, 0.7).normalize(); emit(14 * power, fan, pos, _o);
    emit(24 * power, ball, pos, _d);
    candy(pos, _d, 9 * power);
    for (let i = 0, n = N(7); i < n; i++) hero(pos, _d.x * rnd(1, 4.5) + rnd(-1.6, 1.6), rnd(1.5, 4.8), _d.z * rnd(1, 4.5) + rnd(-1.6, 1.6), rnd(0.03, 0.05), 2);
  } else {
    glint(pos, 0.7, 4);
    halo.glow = 0.4; halo.sizeEnd = 0.9; emit(1, halo, pos);
    emit(20 * power, fan, pos, _d); emit(12 * power, ball, pos, _d); candy(pos, _d, 3 * power);
    flash(pos, 0xffb45a, 10, 0.1, 8);
  }
}
export function clashSparks(pos, dir, power = 1) { deflectSparks(pos, dir, power, false); }

// your guard is beaten open: sparks torn sideways, a gust of snow off your armour, a little of your blood
export function guardBreak(pos, dir) {
  pos = own(pos); dir = asV(dir, _in);
  deflectSparks(pos, dir, 1.7, false);
  if (dir && dir.lengthSq() > 1e-4) _d.copy(dir).normalize(); else _d.set(0, 0, 1);
  _d.addScaledVector(UP, 0.5).normalize();
  grind.cone = 1.1; emit(30, grind, pos, _d); grind.cone = 0.42;
  emit(8, dust, pos, _d); drops.cone = 0.7; bleed(9, pos, _d); drops.cone = 0.34;
}

export function candy(pos, dir, n) {
  splinter.color = CANDY_RED; emit(n * 0.5, splinter, pos, dir);
  splinter.color = CANDY_WHITE; emit(n * 0.5, splinter, pos, dir);
}

/* ==================================================== HE BLEEDS ==================================================== */
// pos = contact point. The spray follows the real path of the blade: a slash throws a sheet along the cut, a thrust a jet back out of the wound.
// a thrust or a deep cut touches him far inside the coat: bring the wound out to the cloth, on the side where you stand
function toCloth(pos) {
  const b = G?.boss?.pos, p = G?.player?.pos; if (!b || !p) return;
  const y = pos.y - (b.y || 0), R = y > 3 ? 0.62 : y > 1.9 ? 0.92 : 0.86, x = pos.x - b.x, z = pos.z - b.z;
  if (!(x * x + z * z < R * R)) return;
  let dx = p.x - pos.x, dz = p.z - pos.z; const l = Math.hypot(dx, dz); if (!(l > 0.05)) return;
  dx /= l; dz /= l;
  const h = x * dx + z * dz, t = Math.min(l, Math.sqrt(Math.max(0, h * h - x * x - z * z + R * R)) - h);
  if (t > 0) { pos.x += dx * t; pos.z += dz * t; }
}
export function bossBlood(pos, dir, power = 1, o = null) {
  pos = own(pos); dir = asV(dir, _in);
  toCloth(pos);
  const heavy = !!o?.heavy, crit = !!o?.crit, part = o?.part || 'coat', burning = (o?.phase ?? G?.boss?.phase ?? 1) >= 2;
  if (part === 'sack') {                                     // burlap, straw and dust: nothing in there bleeds any more
    outward(pos, G?.boss?.pos, _n); _d.copy(_n).addScaledVector(UP, 0.4).normalize();
    lint.color = BURLAP; emit(heavy ? 14 : 9, lint, pos, _d); lint.color = WOOL;
    dust.color = CHAFF; emit(heavy ? 7 : 4, dust, pos, _d); dust.color = DUST;
    ball.color = STEEL; emit(4, ball, pos, _d); ball.color = WHITE_GOLD;
    return;
  }
  swingDir(dir, _s); outward(pos, G?.boss?.pos, _n);
  pos.addScaledVector(_n, 0.26);                             // in front of the heavy cloth, not inside it
  const thrust = -_s.dot(_n);                                // 1 = straight into him
  const k = power * (crit ? 2.1 : heavy ? 1.45 : 1);
  _d.copy(_s).multiplyScalar(thrust > 0.75 ? -0.35 : 0.85).addScaledVector(_n, thrust > 0.75 ? 1 : 0.55).addScaledVector(UP, 0.32).normalize();

  // the cut itself: one steel-bright line, then it opens (a returned gift bruises, only steel cuts)
  const steel = !/^(pj_|world|bell|tree|sleigh)/.test(o?.id || '');
  v3(_p.copy(pos).addScaledVector(_s, -0.55).addScaledVector(_n, 0.06), slashLine.pos); v3(_s, slashLine.dir);
  slashLine.size = heavy || crit ? 0.11 : 0.08; slashLine.glow = heavy ? 9 : 7; slashLine.color = STEEL; if (steel) P.burst(1, slashLine);          // white in both phases: white always means that YOU struck
  if (!crit && steel) glint(pos, heavy ? 1.0 : burning ? 0.75 : 0.62, heavy ? 6 : 4.5, burning ? STEEL : WHITE_GOLD);        // you hit him: one clear, small light
  if (o?.buffed) {                                           // the blow a perfect dodge has earned: gold breaks out of the cut
    glint(pos, 1.5, 7, WHITE_GOLD); halo.glow = 0.8; halo.sizeEnd = 2; emit(1, halo, pos); ring.sizeEnd = 2.6; emit(1, ring, pos);
    emit(36, fan, pos, _d); flash(pos, 0xffc25a, 16, 0.14, 10);
  }
  if (alight && steel) {                                     // your sword carries his own fire: it sears where it lands
    coals.cone = 0.9; emit(16, coals, pos, _d); coals.cone = 0.55; emit(7, cinders, pos, _d); emit(2, sootPuff, pos, _d); flash(pos, 0xff7a24, 9, 0.16, 7);
  }

  if (!burning) {
    emit(heavy || crit ? 3 : 1, splash, pos, _d); emit(crit ? 6 : heavy ? 4 : 2, spray, pos, _d);
    emit(heavy ? 12 : 8, ball, pos, _d);
    const parts = 6, each = 4.2 * k;
    for (let i = 0; i < parts; i++) {                        // droplets peel off along the whole length of the cut
      const f = i / (parts - 1) - 0.5;
      _p.copy(pos).addScaledVector(_s, f * 0.75).addScaledVector(_n, 0.04);
      _o.copy(_d).addScaledVector(_s, f * 0.7).addScaledVector(UP, 0.15 - f * 0.25).normalize();
      drops.speed[0] = 2 + (f + 0.5) * 2; drops.speed[1] = (5 + (f + 0.5) * 5) * (heavy ? 1.15 : 1);
      bleed(each, _p, _o);
    }
    for (let i = 0, n = N(6 * k); i < n; i++) {
      const sp = rnd(1.4, 5.2);
      hero(pos, _d.x * sp + rnd(-0.7, 0.7), _d.y * sp + rnd(0, 2.0), _d.z * sp + rnd(-0.7, 0.7), rnd(0.045, 0.09), 0);
    }
    lint.color = WOOL; emit(4 * k, lint, pos, _d);
    lint.color = FUR; emit((part === 'head' ? 10 : part === 'legs' ? 1 : 3) * k, lint, pos, _d);
    emit((part === 'legs' ? 7 : 4) * k, dust, pos, _n);      // snow shaken out of the coat
  } else {
    coals.cone = 0.55; emit(34 * k, coals, pos, _d);
    emit(12 * k, cinders, pos, _d);
    emit(3 * k, sootPuff, pos, _d);
    for (let i = 0, n = N(5 * k); i < n; i++) {
      const sp = rnd(1.2, 4.6);
      hero(pos, _d.x * sp + rnd(-0.7, 0.7), _d.y * sp + rnd(0.4, 2.4), _d.z * sp + rnd(-0.7, 0.7), rnd(0.04, 0.075), 1);
    }
    flash(pos, 0xff6a1e, 11 * k, 0.14, 8);
  }
  if (crit) { glint(pos, 2.4, 8, burning ? STEEL : WHITE_GOLD); ring.sizeEnd = 3.6; emit(1, ring, pos); flash(pos, 0xffd9a0, 32, 0.18, 12); spurts(pos, _d, burning); }
}

// a deep wound keeps pumping for a moment
const pump = { on: false, t: 0, next: 0, burning: false, pos: new V(), dir: new V() };
function spurts(pos, dir, burning) { pump.on = true; pump.t = 0; pump.next = 0.12; pump.burning = burning; pump.pos.copy(pos); pump.dir.copy(dir); }

// the blade is turned in the wound / torn out of it: dir = the way the steel is pulled (towards you)
export function twist(pos, dir) {
  pos = own(pos); dir = asV(dir, _in); outward(pos, G?.boss?.pos, _n);
  _d.copy(dir && dir.lengthSq() > 1e-4 ? dir : _n).normalize().addScaledVector(UP, 0.1).normalize();
  if ((G?.boss?.phase || 1) >= 2) { coals.cone = 0.4; emit(18, coals, pos, _d); coals.cone = 0.55; emit(2, sootPuff, pos, _d); flash(pos, 0xff6a1e, 14, 0.18, 8); return; }
  emit(2, splash, pos, _d); drops.speed[0] = 0.8; drops.speed[1] = 3.4; drops.cone = 0.5; bleed(18, pos, _d); drops.cone = 0.34;
  for (let i = 0; i < 4; i++) hero(pos, _d.x * rnd(0.3, 1.6) + rnd(-0.3, 0.3), rnd(-0.4, 0.6), _d.z * rnd(0.3, 1.6) + rnd(-0.3, 0.3), rnd(0.05, 0.08), 0);
}
export function ripOut(pos, dir) {
  twist(pos, dir); pos = own(pos);                            // twist leaves _d = the way out
  const burning = (G?.boss?.phase || 1) >= 2;
  v3(pos, slashLine.pos); v3(_d, slashLine.dir); slashLine.size = 0.09; slashLine.color = burning ? EMBER_CORE : STEEL; P.burst(1, slashLine);
  if (burning) { coals.cone = 0.28; coals.speed[1] = 13; emit(46, coals, pos, _d); coals.cone = 0.55; coals.speed[1] = 10; emit(16, cinders, pos, UP); }
  else {
    drops.cone = 0.2; drops.speed[0] = 3; drops.speed[1] = 10; bleed(50, pos, _d); emit(4, spray, pos, _d); drops.cone = 0.34;
    lint.color = FUR; emit(7, lint, pos, _d);
    v3(pos, warmth.pos); warmth.alpha[0] = 0.12; warmth.alpha[1] = 0.2; P.burst(3, warmth); warmth.alpha[0] = 0.05; warmth.alpha[1] = 0.1;
  }
  for (let i = 0; i < 10; i++) {                              // a line of drops in the snow, from him to where your blade came to rest
    const sp = 0.6 + i * 0.55; hero(pos, _d.x * sp + rnd(-0.25, 0.25), rnd(0.6, 2.2), _d.z * sp + rnd(-0.25, 0.25), rnd(0.045, 0.085), burning ? 1 : 0);
  }
  spurts(pos, _d, burning);
}

// poise broken: everything he holds up gives way at once
export function staggerBurst(pos) {
  pos = own(pos);
  glint(pos, 3.4, 8);
  halo.glow = 0.9; halo.sizeEnd = 3.6; emit(1, halo, pos);
  ring.life = 0.32; ring.sizeEnd = 7; emit(1, ring, pos); ring.life = 0.17;
  fan.cone = Math.PI; emit(90, fan, pos, UP); fan.cone = 0.62;
  candy(pos, UP, 18);
  lint.color = FUR; emit(14, lint, pos, UP);
  dust.cone = Math.PI; emit(12, dust, pos, UP); dust.cone = 1.0;
  flash(pos, 0xffd27a, 45, 0.28, 16);
}

/* ==================================================== YOU BLEED ==================================================== */
export function playerBlood(pos, dir, dmg = 20) {
  pos = own(pos); dir = asV(dir, _in);
  const k = clamp(dmg / 24, 0.6, 2);
  if (dir && dir.lengthSq() > 1e-4) _d.copy(dir).normalize(); else outward(pos, G?.boss?.pos, _d);
  _d.addScaledVector(UP, 0.35).normalize();
  splash.size[0] = 0.16; splash.size[1] = 0.26; emit(2, splash, pos, _d); splash.size[0] = 0.22; splash.size[1] = 0.36;
  drops.speed[0] = 2; drops.speed[1] = 7.5; drops.cone = 0.6; bleed(30 * k, pos, _d); emit(2 + k, spray, pos, _d); drops.cone = 0.34;
  for (let i = 0, n = N(7 * k); i < n; i++) {
    const sp = rnd(1, 4.6);
    hero(pos, _d.x * sp + rnd(-0.9, 0.9), rnd(0.4, 2.8), _d.z * sp + rnd(-0.9, 0.9), rnd(0.03, 0.06), 0);
  }
  emit(5, dust, pos, _d);
  ball.color = STEEL; emit(9, ball, pos, _d); ball.color = WHITE_GOLD;    // plate armour takes some of it
  // the blow lands on his far side, hidden by his own back: a short red star on the side you can see.
  // Never white or gold, those mean that YOU struck.
  const cam = G?.camera; _t.copy(pos); if (cam) _t.addScaledVector(_o.subVectors(cam.position, pos).normalize(), 0.55);
  glint(_t, Math.min(1.25, 0.9 * k), 6, HURT);
  halo.color = HURT; halo.glow = 0.8; halo.sizeEnd = Math.min(2, 1.5 * k); emit(1, halo, _t); halo.color = GOLD;
  drops.cone = 0.9; bleed(12 * k, _t, _d); drops.cone = 0.34;
  flash(pos, 0xff3a1c, Math.min(26, 16 * k), 0.12, 6);
}

/* ==================================================== IRON ON ICE ==================================================== */
export function groundSparks(pos, power = 1, dir = null) {
  pos = own(pos); dir = asV(dir, _in);
  _p.set(pos.x, groundHeight(pos.x, pos.z) + 0.04, pos.z);
  grind.cone = 1.25; emit(34 * power, grind, _p, dir && dir.lengthSq() > 1e-4 ? _d.copy(dir).setY(0).normalize().addScaledVector(UP, 0.8).normalize() : UP); grind.cone = 0.42;
  flash(_t.set(pos.x, 0.6, pos.z), 0xffb45a, 9 * power, 0.1, 8);
}
let scrapeAcc = 0;
export function scrape(pos, dir, amount, dt) {
  scrapeAcc += amount * dt * 130;
  const n = scrapeAcc | 0; if (!n) return;
  scrapeAcc -= n;
  grind.floor = groundHeight(pos.x, pos.z) + 0.012; v3(_p.set(pos.x, grind.floor + 0.03, pos.z), grind.pos); v3(_d.copy(dir).setY(0).normalize().addScaledVector(UP, 0.42).normalize(), grind.dir);
  P.burst(Math.min(n, 14), grind);
}

/* ==================================================== STATE + PER FRAME ==================================================== */
const cPrevA = new V(), cPrevB = new V(); let cReady = false;
let dripB = 0, dripP = 0;

const lock = { on: false, t: 0, power: 1, pos: new V(), dir: new V() };
const scraps = mk({ spread: 0.18, cone: 0.9, speed: [0.8, 3], life: [1.6, 3], size: [0.05, 0.13], color: [0.05, 0.06, 0.092], alpha: 1, fadeIn: 0, fadeOut: 0.25, gravity: 1.7, drag: 2.4, turb: 0.4, spin: [-7, 7], rot: [0, 6.28], sprite: SPR.PAPER, add: 0, lit: 1, mode: 'tumble', floor: 0.02, bounce: 0 });

function onClash(e) {
  if (!e?.pos) return;
  lock.on = true; lock.t = 0; lock.power = e.full ? 1.5 : 1; lock.pos.copy(own(e.pos)); onBlade(lock.pos);
  const d = asV(e.dir, _in); if (d && d.lengthSq() > 1e-4) lock.dir.copy(d).normalize(); else lock.dir.set(0, 0, 1);
  lock.dir.addScaledVector(UP, 0.7).normalize();
  candy(lock.pos, lock.dir, 14 * lock.power);
}
function onGraze(e) {
  const p = G.player, b = G.boss; if (!p?.pos || !b?.pos) return;
  outward(p.pos, b.pos, _n); _s.set(-_n.z, 0.35, _n.x); if (Math.random() < 0.5) { _s.x = -_s.x; _s.z = -_s.z; }
  _p.set(p.pos.x + _n.x * 0.25, p.pos.y + 1.15, p.pos.z + _n.z * 0.25);
  emit(e?.near < 0.25 ? 6 : 3, scraps, _p, _s);
}

// the licked point of his crook snaps off: a cloud of red and white sugar glass
function onCrookBreak(e) {
  if (!e?.pos) return; const p = own(e.pos);
  glint(p, 2.4, 8); ring.sizeEnd = 4; emit(1, ring, p);
  fan.cone = Math.PI; emit(56, fan, p, UP); fan.cone = 0.62;
  candy(p, UP, 44); flash(p, 0xffd27a, 40, 0.25, 14);
}

export function initImpacts(g) {
  G = g;
  G.hits = { twist, ripOut, bossBlood, playerBlood, deflectSparks, groundSparks, candy, guardBreak };       // for everybody who stages a wound
  G.bus?.on?.('player:clash', onClash);
  G.bus?.on?.('player:graze', onGraze);
  G.bus?.on?.('crozier:broken', onCrookBreak);
  G.bus?.on?.('fire:blade', (e) => { alight = !!e?.on; });
}

export function resetImpacts() {
  for (const l of land) l.on = false;
  pump.on = lock.on = alight = false; tipReady = cReady = false; tipVel.set(0, 0, 0); dripB = dripP = 0;
}

function ironOnGround(p, prev, dt) {
  if (p.y > 0.26) return;
  _s.subVectors(p, prev).divideScalar(dt); _s.y = 0;
  const v = _s.length();
  if (v > 2.2 && v < 60) scrape(p, _s, clamp((v - 2) / 9, 0.1, 1), dt);
}

export function updateImpacts(dt) {
  if (!G || dt <= 0) return;
  calm = settings?.get?.('reduceFlash') ? 0.35 : 1;

  for (let i = 0; i < MAXL; i++) {
    const l = land[i]; if (!l.on) continue;
    l.t -= dt; if (l.t > 0) continue;
    l.on = false;
    if (l.kind === 0) {
      stain('blood', l.x, l.z, l.size, l.rot);
      if (l.size > 0.3 && Math.random() < 0.35) { warmth.pos[0] = l.x; warmth.pos[1] = groundHeight(l.x, l.z) + 0.06; warmth.pos[2] = l.z; P.burst(1, warmth); }
    }
    else {
      hissSpec.pos[0] = coalSpec.pos[0] = l.x; hissSpec.pos[2] = coalSpec.pos[2] = l.z; hissSpec.pos[1] = groundHeight(l.x, l.z) + 0.05; coalSpec.pos[1] = hissSpec.pos[1] - 0.02;
      P.burst(l.kind === 1 ? 2 : 1, hissSpec); P.burst(1, coalSpec);
      if (l.kind === 1) stain('ember', l.x, l.z, l.size * 0.9, l.rot);
    }
  }

  const tip = G.player?.sword?.tip;
  if (tip) {
    if (tipReady) tipVel.lerp(_s.subVectors(tip, tipPrev).divideScalar(dt), 0.55);
    tipPrev.copy(tip); tipReady = true;
  }

  const c = G.boss?.crozier;
  if (c?.tip && c.base) {
    if (cReady) { ironOnGround(c.tip, cPrevA, dt); ironOnGround(c.base, cPrevB, dt); }
    cPrevA.copy(c.tip); cPrevB.copy(c.base); cReady = true;
  }

  if (lock.on) {                                             // iron grinding on iron while both of you push
    lock.t += dt; const f = 1 - lock.t / 0.3;
    if (f <= 0) lock.on = false;
    else { grind.cone = 0.75; emit(420 * dt * f * lock.power, grind, lock.pos, lock.dir); grind.cone = 0.42; if (Math.random() < 0.3) ray(lock.pos, lock.dir, rnd(0.3, 0.8), 0.02, WHITE_GOLD, 5 * f, 0.05); }
  }
  if (pump.on) {
    pump.t += dt;
    if (pump.t > pump.next) {
      pump.next += 0.17; const f = 1 - pump.t / 0.75;
      if (f <= 0) pump.on = false;
      else if (pump.burning) { coals.cone = 0.3; emit(16 * f, coals, pump.pos, pump.dir); coals.cone = 0.55; }
      else { drops.speed[0] = 3 * f + 1; drops.speed[1] = 8 * f + 1; drops.cone = 0.2; bleed(20 * f, pump.pos, pump.dir); drops.cone = 0.34; for (let i = 0; i < 3; i++) hero(pump.pos, pump.dir.x * rnd(1, 5) * f, rnd(1, 3), pump.dir.z * rnd(1, 5) * f, rnd(0.04, 0.07), 0); }
    }
  }

  // the wounded leave a trail in the snow: you when you are nearly done, him the further you get
  const pl = G.player, b = G.boss;
  if (pl && pl.hp > 0 && pl.hp < pl.maxHp * 0.36 && !pl.hidden && (pl.pos.y || 0) < 1) {
    dripP -= dt;
    if (dripP <= 0) { dripP = rnd(0.35, 0.9); hero(_p.set(pl.pos.x + rnd(-0.12, 0.12), 0.95, pl.pos.z + rnd(-0.12, 0.12)), 0, 0, 0, rnd(0.028, 0.045), 0); }
  }
  if (b && b.hp > 0 && b.hp < b.maxHp * 0.82 && !b.hidden && (b.pos.y || 0) < 1) {     // not while he rides through the air
    dripB -= dt;
    if (dripB <= 0) {
      const f = b.hp / b.maxHp; dripB = rnd(0.12, 0.3) + f * 0.75;
      const a = Math.random() * 6.283, r = rnd(0.35, 0.95);
      hero(_p.set(b.pos.x + Math.sin(a) * r, rnd(0.9, 1.9), b.pos.z + Math.cos(a) * r), 0, 0, 0, rnd(0.04, 0.07), b.phase >= 2 ? 1 : 0);
    }
  }
}
