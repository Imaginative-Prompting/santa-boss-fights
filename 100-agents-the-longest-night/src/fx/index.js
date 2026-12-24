// @module key=fx order=66
// What the fight looks like when something happens: listens to the bus and to direct calls, and hands the work to the effect files.
//   G.fx.burst(kind, pos, {dir, n, speed, size, color, life})   kinds: snow sparks blood embers soot gift splinter breath gold glass
//                                                                      coal ice paper feather candy stone dust steam ash
//   G.fx.ring(pos, radius, dur)   G.fx.decal(kind, pos, size, rot)   G.fx.trail(on, who)   G.fx.explode(pos, radius, 'gift'|'coal')
//   G.fx.emit(spec) -> handle     G.fx.P / G.fx.SPR = the particle engine itself
import * as THREE from 'three';
import { P, SPR } from './particles.js';
import { groundHeight } from '../world/terrain.js';

const UP = [0, 1, 0];
const SNOW = 0xc9d6ee;

/* ------------------------------------------------------------ recipes: kind -> list of [count, spec] */
const R = {
  snow: [
    [12, { spread: .22, cone: 1.2, speed: [1.2, 4.2], life: [.35, .8], size: [.25, .5], sizeEnd: [.8, 1.5], color: SNOW, alpha: [.16, .32], drag: 3.6, gravity: 1.2, sprite: SPR.SNOWPUFF, lit: 1, spin: .8, fadeOut: .75 }],
    [16, { spread: .15, cone: 1, speed: [1.8, 6], life: [.5, 1.1], size: [.02, .075], color: 0xd9e4f6, gravity: 13, drag: .6, sprite: SPR.CHUNK, lit: 1, mode: 'tumble', spin: 9, bounce: .15, fadeOut: .2 }],
    [6, { spread: .3, cone: 1.3, speed: [.6, 2.4], life: [.7, 1.6], size: [.35, .6], sizeEnd: [.7, 1.2], color: 0xdfe8f8, alpha: [.35, .7], drag: 2.4, gravity: 1, turb: .3, sprite: SPR.GRAINS, lit: 1, spin: .5, fadeOut: .7 }],
  ],
  sparks: [
    [26, { cone: 1, speed: [3, 12], life: [.2, .75], size: [.022, .046], color: [9, 6.6, 3.8], colorEnd: [3.2, .5, .06], gravity: 10, drag: 1.6, sprite: SPR.SPARK, add: 1, stretch: .06, bounce: .45, fadeOut: .4 }],
    [1, { life: .09, size: .8, sizeEnd: .35, rot: [-.15, .15], sprite: SPR.STAR, add: 1, color: [5, 3.7, 1.9], fadeIn: 0, fadeOut: .8 }],
    [1, { life: .14, size: .9, sizeEnd: 1.3, sprite: SPR.GLOW, add: 1, color: [.9, .5, .18], fadeIn: 0, fadeOut: 1 }],
  ],
  blood: [
    [16, { cone: .7, speed: [1.5, 6.5], life: [.35, .9], size: [.03, .085], color: 0x5e0a10, gravity: 12, drag: .8, sprite: SPR.DROP, lit: .8, stretch: .03, fadeOut: .15 }],
    [4, { cone: .9, speed: [.6, 2.4], life: [.2, .45], size: [.18, .3], sizeEnd: [.45, .8], color: 0x4c080d, alpha: [.25, .5], drag: 5, gravity: 2, sprite: SPR.SMOKE, lit: .8, fadeOut: .8 }],
  ],
  embers: [
    [18, { spread: .3, cone: 1.2, speed: [.8, 4], life: [.7, 2.2], size: [.035, .1], color: [9, 2.7, .5], colorEnd: [2, .2, .02], drag: 1.3, gravity: -1.1, turb: .55, sprite: SPR.EMBER, add: 1, stretch: .014, fadeOut: .5, floor: null }],
  ],
  soot: [
    [8, { spread: .35, cone: 1.1, speed: [.8, 3], life: [.8, 1.7], size: [.5, .9], sizeEnd: [1.4, 2.4], color: 0x15110f, alpha: [.55, .85], drag: 2.2, gravity: -.6, sprite: SPR.SMOKE, lit: 1, spin: .5, fadeOut: .7 }],
    [10, { spread: .4, cone: 1.3, speed: [1, 4], life: [.8, 2], size: [.015, .05], color: 0x0c0a09, gravity: 2.5, drag: 1.4, turb: .3, sprite: SPR.CHUNK, lit: 1, mode: 'tumble', spin: 6, fadeOut: .3 }],
  ],
  ash: [[14, { spread: .7, cone: 1.4, speed: [.2, 1.2], life: [1.5, 3.5], size: [.02, .05], color: [0x2a2624, 0x6b625c], gravity: .5, drag: 1.4, turb: .7, sprite: SPR.CHUNK, lit: .9, mode: 'tumble', spin: 3, fadeOut: .5 }]],
  gift: [
    [14, { spread: .25, cone: 1.2, speed: [2.5, 8], life: [.7, 1.5], size: [.07, .2], color: [0x4a1c1e, 0xb5853a], gravity: 11, drag: .9, sprite: SPR.PAPER, lit: .9, mode: 'tumble', spin: 8, fadeOut: .25 }],
    [10, { spread: .2, cone: 1.2, speed: [3, 9], life: [.6, 1.3], size: [.08, .22], color: 0x5a4632, gravity: 13, drag: .4, sprite: SPR.SPLINTER, lit: .9, mode: 'tumble', spin: 11, bounce: .2, fadeOut: .2 }],
    [10, { spread: .2, cone: 1.3, speed: [2, 7], life: [.8, 1.8], size: [.04, .1], color: [5, 3, 1], colorEnd: [1.6, .7, .2], gravity: 4, drag: 1.4, turb: .3, sprite: SPR.STAR, add: 1, spin: 5, fadeOut: .5 }],
  ],
  splinter: [
    [16, { spread: .2, cone: .95, speed: [2.5, 9], life: [.7, 1.5], size: [.07, .26], color: [0x2e2622, 0x5a4632], gravity: 13, drag: .4, sprite: SPR.SPLINTER, lit: .9, mode: 'tumble', spin: 12, bounce: .22, fadeOut: .2 }],
    [5, { spread: .25, cone: 1.2, speed: [.6, 2.2], life: [.5, 1], size: [.3, .5], sizeEnd: [.9, 1.4], color: 0x8d8478, alpha: [.18, .34], drag: 3, sprite: SPR.SMOKE, lit: 1, spin: .5, fadeOut: .8 }],
  ],
  breath: [[3, { spread: .04, cone: .28, speed: [.5, 1.2], life: [.7, 1.3], size: [.1, .16], sizeEnd: [.45, .75], color: SNOW, alpha: [.1, .2], drag: 1.8, gravity: -.25, sprite: SPR.WISP, lit: .9, spin: .6, fadeIn: .2, fadeOut: .7, floor: null }]],
  gold: [
    [22, { spread: .35, cone: 1.2, speed: [.4, 2], life: [.7, 1.8], size: [.04, .1], color: [6, 3.6, 1.3], colorEnd: [2.2, .9, .2], gravity: -1.1, drag: 1.6, turb: .5, sprite: SPR.STAR, add: 1, spin: 2, fadeIn: .12, fadeOut: .5, floor: null }],
    [1, { life: .5, size: 1.3, sizeEnd: 2.1, sprite: SPR.GLOW, add: 1, color: [.42, .25, .09], fadeIn: .15, fadeOut: .8 }],
  ],
  glass: [
    [26, { spread: .2, cone: 1.4, speed: [2.5, 9], life: [.6, 1.4], size: [.03, .12], color: [0x9fb6d8, 0xffffff], gravity: 13, drag: .5, sprite: SPR.SHARD, lit: .75, mode: 'tumble', spin: 13, bounce: .3, fadeOut: .2 }],
    [14, { spread: .2, cone: 1.4, speed: [2, 8], life: [.25, .7], size: [.05, .13], color: [3.4, 3.8, 4.8], colorEnd: [.8, 1, 1.6], gravity: 12, drag: .8, sprite: SPR.STAR, add: 1, spin: 9, bounce: .3, fadeOut: .5 }],
  ],
  ice: [
    [22, { spread: .25, cone: 1.05, speed: [2, 8], life: [.7, 1.6], size: [.05, .2], color: [0x8fa9c8, 0xdce9fb], gravity: 13, drag: .4, sprite: SPR.SHARD, lit: .8, mode: 'tumble', spin: 10, bounce: .25, fadeOut: .2 }],
    [8, { spread: .3, cone: 1.2, speed: [1, 3.4], life: [.4, .9], size: [.3, .5], sizeEnd: [.9, 1.5], color: SNOW, alpha: [.16, .3], drag: 3.4, sprite: SPR.SNOWPUFF, lit: 1, fadeOut: .8 }],
  ],
  coal: [
    [20, { spread: .25, cone: 1.05, speed: [2.5, 9], life: [.8, 1.7], size: [.05, .17], color: 0x1b1614, gravity: 13, drag: .3, sprite: SPR.CHUNK, lit: .9, mode: 'tumble', spin: 10, bounce: .3, fadeOut: .2 }],
    [26, { spread: .3, cone: 1.2, speed: [1.5, 7], life: [.5, 1.6], size: [.035, .1], color: [9, 2.7, .5], colorEnd: [2, .2, .02], drag: 1.2, gravity: 1.5, turb: .3, sprite: SPR.EMBER, add: 1, stretch: .014, bounce: .3, fadeOut: .5 }],
  ],
  paper: [[12, { spread: .3, cone: 1.2, speed: [1, 4.5], life: [1.6, 3.6], size: [.16, .34], color: 0xd8c7a0, gravity: 2.4, drag: 2.2, turb: .5, sprite: SPR.PAPER, lit: .9, mode: 'tumble', spin: 3, wind: .5, fadeOut: .2 }]],
  feather: [[12, { spread: .3, cone: 1.3, speed: [.8, 3.4], life: [1.5, 3.4], size: [.1, .24], color: 0xd9d6cc, gravity: 1.4, drag: 2.6, turb: .6, sprite: SPR.FEATHER, lit: .9, mode: 'tumble', spin: 2.4, wind: .5, fadeOut: .25 }]],
  candy: [[16, { spread: .1, cone: .9, speed: [2.5, 8], life: [.6, 1.3], size: [.03, .1], color: [0x9e1420, 0xd9d6cc], gravity: 13, drag: .4, sprite: SPR.SHARD, lit: .85, mode: 'tumble', spin: 12, bounce: .3, fadeOut: .2 }]],
  stone: [
    [20, { spread: .25, cone: 1, speed: [2.5, 9], life: [.8, 1.6], size: [.04, .18], color: [0x3a4254, 0x5b6478], gravity: 14, drag: .3, sprite: SPR.CHUNK, lit: 1, mode: 'tumble', spin: 9, bounce: .25, fadeOut: .2 }],
    [6, { spread: .3, cone: 1.2, speed: [.8, 3], life: [.5, 1.1], size: [.4, .7], sizeEnd: [1.2, 2], color: 0x8f99ad, alpha: [.2, .36], drag: 3, sprite: SPR.SMOKE, lit: 1, spin: .5, fadeOut: .8 }],
  ],
  dust: [[7, { spread: .3, cone: 1.3, speed: [.6, 2.4], life: [.5, 1.1], size: [.3, .55], sizeEnd: [1, 1.7], color: 0x9aa3b5, alpha: [.14, .28], drag: 3.2, sprite: SPR.SMOKE, lit: 1, spin: .5, fadeOut: .8 }]],
  steam: [[6, { spread: .15, cone: .6, speed: [.6, 1.6], life: [.8, 1.6], size: [.2, .35], sizeEnd: [.8, 1.4], color: 0xc9d6ee, alpha: [.12, .24], drag: 1.6, gravity: -.7, sprite: SPR.WISP, lit: .9, spin: .5, fadeIn: .15, fadeOut: .7 }]],
};

const V = new THREE.Vector3(), spec = {};
function run(kind, pos, o = {}) {
  const list = R[kind] || R.snow; const n = o.n, total = list[0][0];
  for (let i = 0; i < list.length; i++) {
    const [count, base] = list[i]; if (count === 1 && n && n < 8) continue; for (const k in spec) spec[k] = undefined;
    Object.assign(spec, base); spec.pos = pos; if (o.dir) spec.dir = o.dir; else if (!spec.dir) spec.dir = UP;
    if (o.cone !== undefined) spec.cone = o.cone;
    if (o.vel) spec.vel = o.vel;
    if (o.spread !== undefined) spec.spread = o.spread;
    if (o.speed) { const m = Array.isArray(o.speed) ? (o.speed[0] + o.speed[1]) / 2 : o.speed, b = base.speed ? (base.speed[0] + base.speed[1]) / 2 : 1, f = m / b * (i ? .85 : 1); if (base.speed) spec.speed = [base.speed[0] * f, base.speed[1] * f]; }
    if (o.size) { // below 0.32 it is metres, above it a factor
      const s = Array.isArray(o.size) ? (o.size[0] + o.size[1]) / 2 : o.size, b0 = list[0][1].size; const f = Math.min(6, Math.max(.2, s < .32 ? s / (Array.isArray(b0) ? (b0[0] + b0[1]) / 2 : b0) : s)); spec.size = mul(base.size, f); if (base.sizeEnd !== undefined) spec.sizeEnd = mul(base.sizeEnd, f); }
    if (o.life) { const l = Array.isArray(o.life) ? (o.life[0] + o.life[1]) / 2 : o.life, b = Array.isArray(base.life) ? (base.life[0] + base.life[1]) / 2 : base.life; spec.life = mul(base.life, Math.min(4, l / b)); }
    if (o.color !== undefined && i === 0) { spec.color = o.color; if (base.colorEnd !== undefined) spec.colorEnd = o.color; }
    P.burst(n ? Math.max(count === 1 ? 1 : 0, count * n / total) : count, spec);
  }
}
const mul = (v, f) => typeof v === 'number' ? v * f : [v[0] * f, v[1] * f];

/* ------------------------------------------------------------ module */
const load = (f) => import(`./${f}.js`).catch(() => ({}));

const noop = () => {};

/* things that are drawn IN before something big goes out: the closer to the release, the denser and faster */
const pull = { pos: [0, 0, 0], vel: [0, 0, 0], speed: 0, life: .4, size: [.012, .03], sizeEnd: .006, color: [2.2, 2.7, 3.6], colorEnd: [5, 4, 2.4], glow: 1, alpha: .9, fadeIn: .25, fadeOut: .25, gravity: 0, drag: 0, sprite: SPR.SPARK, add: 1, stretch: .03, floor: null, wind: 0 };
function inhale(n, to, radius, life, o) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.2832, u = Math.random() * 1.7 - .9, q = Math.sqrt(Math.max(0, 1 - u * u)), r = radius * (.55 + .45 * Math.random()), l = life * (.7 + .5 * Math.random());
    const x = Math.cos(a) * q * r, y = Math.max(u * r, .06 - to.y), z = Math.sin(a) * q * r, dx = o?.dir ? o.dir.x * r : 0, dz = o?.dir ? o.dir.z * r : 0;
    pull.pos[0] = to.x + x + dx; pull.pos[1] = to.y + y; pull.pos[2] = to.z + z + dz; pull.vel[0] = -(x + dx) / l; pull.vel[1] = -y / l; pull.vel[2] = -(z + dz) / l; pull.life = l;
    P.burst(1, pull);
  }
}
const PULL_SNOW = { size: [.008, .02], color: [.8, 1, 1.4], colorEnd: [3.4, 2.8, 1.7] }, PULL_FIRE = { size: [.012, .032], color: [2, .4, .05], colorEnd: [8, 3.8, 1] };

export default function create(G) {
  let hit = {}, drawn = 0, breathT = 0, breathDur = 1;

  // Snow, smoke and paper hang in the same light as everything else: moon, eclipse in phase 2, the sun at dawn, lantern, flashes, his fire.
  const cc = [0, 0, 0];
  const lamp = (i, l) => {
    const I = l ? l.intensity : 0; if (!(I > .05)) { P.setLight(i, null); return; }
    const k = Math.min(2.2, I * .3); cc[0] = l.color.r * k; cc[1] = l.color.g * k; cc[2] = l.color.b * k;
    P.setLight(i, l.position, Math.min(l.distance || 20, Math.max(2.5, Math.sqrt(I) * 1.6)), cc);
  };
  // the sky's own colour is a strong blue; what falls through it looks greyer than that
  const pale = (c, a) => { const l = c.r * .2126 + c.g * .7152 + c.b * .0722; c.r += (l - c.r) * a; c.g += (l - c.g) * a; c.b += (l - c.b) * a; };
  function readLight() {
    const L = G.lights, U = P.uniforms; if (!L?.moon) return false;
    const key = U.uKeyCol.value, amb = U.uAmb.value, m = L.moon, h = L.hemi, f = L.fill;
    key.copy(m.color).multiplyScalar(m.intensity * .24); pale(key, .35); P.moonDir.copy(m.position).sub(m.target.position).normalize();
    amb.setRGB(0, 0, 0);
    if (h) { const a = h.intensity * .8, b = h.intensity * .5; amb.setRGB(h.color.r * a + h.groundColor.r * b, h.color.g * a + h.groundColor.g * b, h.color.b * a + h.groundColor.b * b); pale(amb, .3); }
    if (f) { const a = f.intensity * .05; amb.r += f.color.r * a; amb.g += f.color.g * a; amb.b += f.color.b * a; }
    lamp(0, L.pool?.[4]); lamp(1, L.pool?.[0]); lamp(2, L.pool?.[5]);
    return true;
  }
  const at = (e, fallback) => (e && e.pos) || fallback;
  const chest = () => G.boss?.lockPoint || (G.boss?.pos ? V.set(G.boss.pos.x, 2.9, G.boss.pos.z) : V.set(0, 2.9, -8));

  const fx = {
    P, SPR,
    burst: (kind, pos, o) => run(kind, pos, o),
    emit: (s) => P.emitter(s),
    ring(pos, radius = 4, dur = .6, o = {}) {
      const x = pos.x ?? pos[0], z = pos.z ?? pos[2], y = Math.max(pos.y ?? pos[1] ?? 0, groundHeight(x, z) + .02);   // it lies on the snow, not under it
      P.burst(1, { pos: [x, y, z], life: dur, size: radius * .25, sizeEnd: radius * 2, sprite: SPR.SHOCK, mode: 'flat', color: o.color ?? SNOW, add: o.add ?? 0, lit: o.add ? 0 : .6, glow: o.glow ?? 1, alpha: o.alpha ?? .7, fadeIn: 0, fadeOut: .85, floor: null });
    },
    decal(kind, pos, size = 1, rot = 0) { const d = G.decals; const x = pos.x ?? pos[0], z = pos.z ?? pos[2]; if (d?.stamp) d.stamp(kind, x, z, { size, rot }); },
    trail(on, who) { G.trails?.enable?.(who, on); },
    explode(pos, radius = 3, kind = 'gift') {
      if (G.magic?.explode) return G.magic.explode(pos, radius, kind);
      const k = radius / 3; run(kind === 'coal' ? 'coal' : 'gift', pos, { n: 30, size: 1.2 * k }); run('soot', pos, { n: 8, size: 1.3 * k }); run('embers', pos, { n: 40 });
      P.burst(1, { pos, life: .22, size: radius, sizeEnd: radius * 2.4, sprite: SPR.GLOW, add: 1, color: [6, 3, .9], fadeIn: 0, fadeOut: 1 });
      fx.ring(pos, radius * 1.3, .5); fx.decal('scorch', pos, radius * 1.1); G.lights?.flash?.(pos, 0xff9a3c, 60, .25, radius * 4);
    },

    async init() {
      P.init(G.renderer, G.scene);
      hit = await load('blood_sparks');
      try { hit.initImpacts?.(G); } catch (e) { console.warn('blood_sparks', e); hit = {}; }
      P.setMoon(new THREE.Vector3(-.45, .62, -.64));
      // the first burst of each kind must not cost a frame in the fight: draw everything once, far below the floor
      for (const k in R) run(k, [0, -60, 0], { n: 2 });
    },
    update(dt) {
      // bodies freeze on a hit, sparks and snow keep flying at a crawl
      const d = !G.paused && G.simulating && dt > 0 && G.timeScale < .05 ? G.rdt * .4 : dt;
      hit.updateImpacts?.(d); fx._d = d;
      const b = G.boss; readLight();
      // a heavy blow is being held: snow and light run up into the blade
      const w = G.player; if (d > 0 && w?.state === 'charge' && w.sword?.tip) {
        const c = Math.min(1, w.charge || 0); drawn += d * (26 + 90 * c); const n = Math.floor(drawn); drawn -= n;
        if (n) { Object.assign(pull, PULL_SNOW); inhale(Math.min(n, 8), w.sword.tip, .75 + .5 * c, .34 - .1 * c); }
      }
      // he draws breath: the night's embers stream into his mouth, that is the warning
      if (breathT > 0 && d > 0) {
        breathT -= d; const m = G.bossEyes?.mouthWorld || G.boss?.headPoint; const k = 1 - Math.max(0, breathT) / breathDur;
        if (m && b) { drawn += d * (60 + 200 * k); const n = Math.floor(drawn); drawn -= n; if (n) { Object.assign(pull, PULL_FIRE); inhale(Math.min(n, 12), m, 2.2 + 1.2 * k, .5 - .2 * k, { dir: { x: Math.sin(b.yaw || 0) * .7, z: Math.cos(b.yaw || 0) * .7 } }); } }
      }
    },
    late() { P.update(fx._d ?? 0, G.camera); },
    reset() { P.clear(); hit.resetImpacts?.(); breathT = 0; drawn = 0; },
  };

  const setQ = (e) => { const q = e?.q?.particles; if (q > 0) P.quality = q; };
  G.bus.on('quality', setQ); G.bus.on('quality:eco', setQ);

  /* ---------------- the fight speaks, the effects answer */
  const on = (name, fn) => G.bus.on(name, (e) => { try { fn(e || {}); } catch (err) { console.warn('fx ' + name, err); } });
  // snow plumes, shock waves, steps and rolls belong to snowburst.js, smoke to smoke.js, fire to fire.js: here only what is left
  on('impact', (e) => {
    const pos = at(e, G.boss?.pos); if (!pos) return; const pw = Math.min(1.6, e.power ?? 1);
    if (e.kind === 'crozier' && hit.groundSparks) hit.groundSparks(pos, pw, e.dir);
    if (pw > .7 && e.kind !== 'gift') run('stone', pos, { n: 12 * pw });
    if (!G.snowfx) { run('snow', pos, { n: 14 + 26 * pw, size: 1 + pw, speed: 2.5 + 3 * pw }); fx.ring(pos, e.r || 2 + 2 * pw, .5); }
  });
  on('player:deflect', (e) => {
    const pos = at(e, G.player?.sword?.tip); if (!pos) return; const b = G.boss?.pos, p = G.player?.pos;
    const dir = b && p ? { x: (p.x - b.x), y: 1.2, z: (p.z - b.z) } : { x: 0, y: 1, z: 0 };
    if (hit.deflectSparks) hit.deflectSparks(pos, dir, e.power ?? 1, e.perfect !== false, e.chain ?? 0); else run('sparks', pos, { dir, n: 60 });
  });
  on('player:guardbreak', (e) => { const pos = at(e, G.player?.sword?.tip); if (pos) hit.guardBreak?.(pos, e.dir); });
  on('player:block', (e) => { const pos = at(e, G.player?.sword?.tip); if (pos) (hit.clashSparks ? hit.clashSparks(pos, e.dir || UP, .6) : run('sparks', pos, { n: 14 })); });
  on('boss:hurt', (e) => {
    const pos = at(e, chest()); const pw = e.heavy ? 1.4 : 1, dir = e.dir || UP;
    if (hit.bossBlood) hit.bossBlood(pos, dir, pw, e); else run('blood', pos, { dir, n: 16 * pw });
    (G.snowfx?.shed || noop)(pos, e.heavy ? 16 : 8);
  });
  on('boss:stagger', () => { breathT = 0; const c = chest(); hit.staggerBurst ? hit.staggerBurst(c) : run('gold', c, { n: 40, size: 1.6 }); });
  on('player:hurt', (e) => { const p = G.player?.pos; const pos = at(e, p && { x: p.x, y: p.y + 1.1, z: p.z }); if (!pos) return; hit.playerBlood ? hit.playerBlood(pos, e.dir || UP, e.dmg || 20) : run('blood', pos, { dir: e.dir }); });
  on('player:perfect', () => { // the world holds its breath: a ring of snow and light where the blow should have landed
    const p = G.player?.pos; if (!p) return; const y = { x: p.x, y: p.y + .9, z: p.z };
    P.burst(1, { pos: [p.x, .1, p.z], life: .45, size: .6, sizeEnd: 4.4, sprite: SPR.RING, mode: 'flat', add: 1, color: [1.5, 2, 3], alpha: .55, fadeIn: 0, fadeOut: .9, floor: null });
    P.burst(26, { pos: y, spread: .5, shell: 1, speed: [.4, 1.6], life: [.5, 1.2], size: [.05, .13], color: [3.2, 3.8, 5], colorEnd: [.8, 1.1, 2], drag: 2.4, turb: .3, sprite: SPR.STAR, add: 1, spin: 4, fadeOut: .6, floor: null });
  });
  on('player:heal', () => { const p = G.player?.pos; if (p) { run('gold', { x: p.x, y: p.y + .9, z: p.z }, { n: 34 }); run('steam', { x: p.x, y: p.y + 1.5, z: p.z }, { n: 6 }); } });
  on('break', (e) => { if (!e.pos || e.fx === false) return; const k = String(e.kind || ''); run(/glass|window|bauble|orn/.test(k) ? 'glass' : /ice/.test(k) ? 'ice' : /cane|candy/.test(k) ? 'candy' : /gift|crate|box|present/.test(k) ? 'gift' : /stone|grave|wall|column/.test(k) ? 'stone' : 'splinter', e.pos, { n: 26 }); G.snowfx?.shed?.(e.pos, 14); });
  on('player:charged', () => { // full: the blade answers
    const t = G.player?.sword?.tip, p = G.player?.pos; if (!t || !p) return;
    P.burst(1, { pos: t, life: .2, size: .9, sizeEnd: .3, rot: .4, spin: 2, sprite: SPR.STAR, add: 1, color: [7, 5.6, 3.4], fadeIn: 0, fadeOut: .8, floor: null });
    P.burst(1, { pos: [p.x, .16, p.z], life: .38, size: .7, sizeEnd: 3.2, sprite: SPR.SHOCK, mode: 'flat', color: SNOW, alpha: .4, lit: .8, fadeIn: 0, fadeOut: .9, floor: null });
    P.burst(14, { pos: [p.x, .15, p.z], spread: .5, spreadY: 0, shell: 1, out: [1.6, 3], life: [.5, .9], size: [.2, .3], sizeEnd: [.6, .9], color: SNOW, alpha: [.12, .24], drag: 4, gravity: .4, sprite: SPR.SNOWPUFF, lit: 1, fadeOut: .8 });
  });
  on('boss:riposte', (e) => { // the one blow he can't forget
    const pos = at(e, chest()), p = G.player?.pos;
    P.burst(1, { pos, life: .12, size: 1.4, sizeEnd: .5, rot: .2, sprite: SPR.STAR, add: 1, color: [6, 4.8, 3], fadeIn: 0, fadeOut: .8, floor: null });
    run('gold', pos, { n: 46, speed: 3.4, size: 1.3 }); run('feather', pos, { n: 10, speed: 3 });
    if (p) P.burst(1, { pos: [p.x, .16, p.z], life: .5, size: 1, sizeEnd: 6, sprite: SPR.SHOCK, mode: 'flat', color: SNOW, alpha: .5, lit: .8, fadeIn: 0, fadeOut: .9, floor: null });
  });
  on('boss:inhale', (e) => { breathDur = Math.max(.2, e.dur || 1); breathT = breathDur; });
  on('boss:roar', (e) => { const pos = at(e, G.boss?.pos); if (pos) { G.snowfx?.blast?.(pos, e.power ?? 1); G.puffs?.blow?.(pos.x, pos.z, 10, 12); } });
  on('player:tech', (e) => { const p = at(e, G.player?.pos); if (p) P.burst(1, { pos: [p.x, .16, p.z], life: .3, size: .6, sizeEnd: 2.6, sprite: SPR.RING, mode: 'flat', add: 1, color: [1.2, 1.5, 2.2], alpha: .5, fadeIn: 0, fadeOut: .9, floor: null }); });
  on('list:entry', () => { // the list is written: a page tears loose from the sack
    const s = G.boss?.sack?.pos || chest(); run('paper', s, { n: 3 });
  });
  on('boss:death', () => { const c = chest(); run('paper', c, { n: 60, speed: 5, size: 1.3 }); run('gold', c, { n: 90, speed: 3, size: 1.5 }); });
  return fx;
}
