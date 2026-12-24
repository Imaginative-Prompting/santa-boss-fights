// @module key=spill order=47
// What falls out when you cut his sack open: somebody's cup of cocoa, still warm. It hops into the snow, rights itself
// and steams there until you walk over it (one more drink), or until something heavy comes down on it.
// Bus in:  sack:torn {pos, torn}, impact {pos, r, power}      Bus out: cocoa:out {pos}, cocoa:found {pos}, cocoa:lost {pos}
import * as THREE from 'three';
import * as Cup from './offering.js';
import { TUNING } from '../tuning.js';
import { groundHeight } from '../world/terrain.js';

const COUNT = 2, REACH = 1.2, GRAVITY = 15, SIZE = 1.5 /* a mug for his hands, so you can see it from across the yard */, UP = new THREE.Vector3(0, 1, 0);
const TRAIL = { n: 2, speed: 0.35, size: 0.045, life: 0.7 };
const v = new THREE.Vector3(), q = new THREE.Quaternion(), axis = new THREE.Vector3(), upright = new THREE.Quaternion();

// a plain cup, in case the good one is not to be had
function plainCup() {
  const pts = [[0, 0], [0.085, 0], [0.105, 0.11], [0.115, 0.2], [0.1, 0.2], [0.09, 0.08], [0, 0.07]].map(([x, y]) => new THREE.Vector2(x, y));
  const mat = new THREE.MeshStandardMaterial({ color: '#cfc7b4', roughness: 0.4, metalness: 0.1, side: THREE.DoubleSide });
  const group = new THREE.Group(), mug = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), mat);
  const ear = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.012, 8, 20, Math.PI * 1.1).rotateZ(-Math.PI * 0.55).translate(0.1, 0.1, 0), mat);
  const cocoa = new THREE.Mesh(new THREE.CircleGeometry(0.1, 22).rotateX(-Math.PI / 2).translate(0, 0.165, 0), new THREE.MeshStandardMaterial({ color: '#4a2412', roughness: 0.2, emissive: '#c4571a', emissiveIntensity: 0.55 }));
  mug.castShadow = true; group.add(mug, ear, cocoa);
  return { group, mug, cocoa };
}

export default function create(G) {
  const cups = [];
  for (let i = 0; i < COUNT; i++) {
    const { group } = Cup.buildCup?.() || plainCup(), glow = Cup.buildGlow?.() || null, steam = Cup.buildSteam?.() || null;
    const root = new THREE.Group();
    root.name = 'spilled_cup'; root.visible = false; root.scale.setScalar(SIZE); root.add(group);
    if (glow) root.add(glow);
    if (steam) root.add(steam);
    G.scene.add(root);
    if (steam?.material.uniforms.hot) steam.material.uniforms.hot.value = 0.6;       // warm steam: you find it by that
    cups.push({ root, group, glow, steam, on: false, rest: false, t: 0, warm: 0, spark: 0, bounces: 0, pos: new THREE.Vector3(), vel: new THREE.Vector3(), spin: new THREE.Vector3(), lean: 0 });
  }
  const ground = (x, z) => { try { return groundHeight(x, z) || 0; } catch { return 0; } };

  /** A cup leaves the bag at `from` and comes down to one side of you, clear of the presents that fall out with it. */
  function drop(from) {
    const c = cups.find((x) => !x.on); if (!c) return null;
    const p = G.player?.pos, b = G.boss?.pos;
    const base = p && b ? Math.atan2(p.x - b.x, p.z - b.z) : 0, a = base + (G.rng() < 0.5 ? -1 : 1) * (1.5 + G.rng() * 0.35), d = 3.0;
    let x = from.x + Math.sin(a) * d, z = from.z + Math.cos(a) * d;
    const r = Math.hypot(x, z), max = (G.ARENA_R || 24) - 2; if (r > max) { x *= max / r; z *= max / r; }
    const T = 0.85, y = 1.2;
    c.pos.set(from.x, y, from.z);
    c.vel.set((x - from.x) / T, (ground(x, z) - y) / T + 0.5 * GRAVITY * T, (z - from.z) / T);
    c.spin.set(7 + G.rng() * 5, 2, 5 * (G.rng() - 0.5));
    Object.assign(c, { on: true, rest: false, t: 0, warm: 0, bounces: 0, lean: G.rng() * 6.28 });
    c.root.visible = true; c.group.rotation.set(0, 0, 0);
    G.bus.emit('cocoa:out', { pos: c.pos });
    return c;
  }

  function gone(c) { c.on = false; c.root.visible = false; }

  function take(c) {
    const p = G.player, max = (p.maxFlasks ?? TUNING.player.heal.flasks) + 1;
    p.flasks = Math.min(max, (p.flasks || 0) + 1);
    v.copy(c.pos); v.y += 0.3;
    G.fx?.burst?.('gold', v, { n: 22, speed: 1.5, size: 0.05, life: 0.9 });
    G.fx?.burst?.('steam', v, { n: 6 });
    G.lights?.flash?.(v, 0xffb45a, 60, 0.5, 8);
    G.audio?.play?.('player.heal.swell', { pos: v, gain: 0.85, rate: 1.12 });
    G.bus.emit('cocoa:found', { pos: c.pos.clone(), flasks: p.flasks });
    gone(c);
  }

  function crush(c) {
    v.copy(c.pos); v.y += 0.1;
    G.fx?.burst?.('stone', v, { n: 9, size: 0.4, speed: 2.6, color: 0xcfc7b4 });
    G.fx?.burst?.('steam', v, { n: 7 });
    G.audio?.play?.('giftBreak', { pos: v, gain: 0.7, rate: 1.25 });
    G.bus.emit('cocoa:lost', { pos: c.pos.clone() });
    gone(c);
  }

  G.bus.on('boss:held', () => { if (G.boss?.moveMem) G.boss.moveMem.held = true; });       // he already waited for you once in this blow
  G.bus.on('sack:torn', (e) => { if (e?.pos) drop(e.pos); });
  G.bus.on('impact', (e) => {
    if (!e?.pos) return;
    const r = Math.min(2.2, (e.r || 2) * 0.55);
    for (const c of cups) if (c.on && c.rest && Math.hypot(c.pos.x - e.pos.x, c.pos.z - e.pos.z) < r) crush(c);
  });

  return {
    cups, drop,
    fixed(dt) {
      for (const c of cups) {
        if (!c.on) continue;
        c.t += dt;
        if (!c.rest) {
          c.vel.y -= GRAVITY * dt; c.pos.addScaledVector(c.vel, dt);
          if ((c.spark += dt) > 0.045) { c.spark = 0; G.fx?.burst?.('gold', c.pos, TRAIL); }        // the eye follows it down
          const g = ground(c.pos.x, c.pos.z);
          if (c.pos.y <= g && c.vel.y < 0) {
            c.pos.y = g; c.bounces++;
            G.fx?.burst?.('snow', c.pos, { n: 6, speed: 1.6, size: 0.6 });
            G.audio?.play?.('cup.set', { pos: c.pos, gain: c.bounces > 1 ? 0.35 : 0.7, rate: 1.1 });
            if (c.bounces >= 3 || c.vel.y > -1.2) { c.rest = true; G.snow?.stamp?.(c.pos.x, c.pos.z, 0.3, 0.04); }
            c.vel.y *= -0.38; c.vel.x *= 0.42; c.vel.z *= 0.42; c.spin.multiplyScalar(0.45);
          }
        }
        const p = G.player;
        if (c.t > 0.45 && p?.pos && p.hp > 0 && Math.hypot(p.pos.x - c.pos.x, p.pos.z - c.pos.z) < REACH) take(c);
      }
    },
    update(dt) {
      for (const c of cups) {
        if (!c.on) continue;
        c.warm += ((c.rest ? 1 : 0.35) - c.warm) * (1 - Math.exp(-dt * 3));
        c.root.position.set(c.pos.x, c.pos.y - (c.rest ? 0.03 : 0), c.pos.z);
        if (c.rest) { upright.setFromAxisAngle(axis.set(Math.sin(c.lean), 0, Math.cos(c.lean)), 0.09); c.group.quaternion.slerp(upright, 1 - Math.exp(-dt * 9)); }
        else { const w = c.spin.length(); if (w > 0.01) { q.setFromAxisAngle(axis.copy(c.spin).divideScalar(w), w * dt); c.group.quaternion.premultiply(q); } }
        if (c.glow) { c.glow.position.y = 0.05; c.glow.material.uniforms.k.value = (1.15 + 0.15 * Math.sin(c.t * 2.6)) * c.warm; c.glow.material.uniforms.t.value += dt; }
        if (c.steam) { c.steam.position.y = 0.2; c.steam.material.uniforms.k.value = c.rest ? c.warm : 0; c.steam.material.uniforms.t.value += dt; }
      }
    },
    reset() {
      for (const c of cups) gone(c);
      if (G.boss) { G.boss.sackTorn = 0; G.boss.sackWounds = 0; G.boss.sackRips = 0; G.boss.sackKnown = false; G.boss.sackOpen = false; }
      G.sack?.setTorn?.(0);
    },
    state(now) { if (now === 'transition' || now === 'won' || now === 'title') for (const c of cups) if (now !== 'transition') gone(c); },
  };
}
