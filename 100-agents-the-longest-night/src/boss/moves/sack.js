// Phase 1 attacks with the sack. Seconds are seconds inside the clip of the same name (src/anim/clips/boss_sack.js).
// A move without `root` walks the way its clip does.
//
// What the player learns: steel can be answered with steel, the SACK cannot. It is dodged, or left to fall.
// What it teaches back: after the great slam it sticks in the snow. Then you choose: hit him, or cut the sack
// and see what falls out. Cut it often enough and he has nothing left to throw.

import { HABITS } from '../list.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const SACK = { parry: false, block: true, shape: 'sack' };

// top of the held slam: he looks at what you are doing
function pickSlam(c) {
  if (c.behind && c.dist < 3.6) return 'sk_drop';     // you went round him: it comes down behind his back instead
  return c.rolling && !c.boss.moveMem.held ? 'sk_slam_late' : null;    // you rolled on the way up: he waits for you to finish (once)
}

// ---------------------------------------------------------------- the sack in the snow can be cut
const box = { a: null, b: null, r: 0.86, part: 'sack' };
let game = null, offHurt = null;

function sackAt(c) { return c.boss.sack.pos; }

function openSack(c) {
  const b = c.boss;
  if (b.sackOpen || (b.sackTorn || 0) >= 1) return;
  if (!box.a) { box.a = b.sack.pos.clone(); box.b = b.sack.pos.clone(); }
  b.sackOpen = true;
  b.moveMem.fresh = 0;
  if (!b.hurtboxes.includes(box)) b.hurtboxes.push(box);
  moveBox(c);
  if (game !== c.G) { game = c.G; offHurt?.(); offHurt = c.G.bus.on('boss:hurt', (e) => { if (e.part === 'sack' && b.sackOpen) cut(c, e); }); }
  c.G.bus.emit('sack:open', { pos: sackAt(c) });
}
function moveBox(c) {
  const p = sackAt(c);
  box.a.set(p.x, 0.35, p.z); box.b.set(p.x, Math.max(1.1, p.y + 0.35), p.z);
}
function closeSack(c) {
  const b = c.boss, i = b.hurtboxes.indexOf(box);
  if (i >= 0) b.hurtboxes.splice(i, 1);            // first of all, whatever the flag says: it must never outlive the move
  b.sackOpen = false;
}
// in the second phase the ring that runs from the bag is fire, and fire takes hold of whoever stands in it
function startSlam(c) {
  closeSack(c);
  for (const h of c.boss.move?.hits || []) if (h.shape?.k === 'ring') h.fire = c.boss.phase === 2;
}
function cut(c, e) {
  // every cut stays for the rest of the fight: three light ones, or a heavy and a light one, or one with all your strength
  const b = c.boss, m = b.moveMem;
  m.fresh = (m.fresh || 0) + 1;
  b.sackWounds = (b.sackWounds || 0) + (e.level >= 2 ? 3 : e.heavy ? 2 : 1);
  c.G.sack?.hit?.(e.pos, e.heavy ? 1 : 0.6);
  c.G.fx?.burst?.('gift', e.pos, { n: 8, speed: 3.5 });
  b.sackTorn = Math.min(1, (b.sackTorn || 0) + (b.sackWounds >= 3 ? 0 : 0.1));
  c.G.sack?.setTorn?.(b.sackTorn);
  c.G.bus.emit('sack:cut', { pos: e.pos, wounds: b.sackWounds });
  if (b.sackWounds >= 3) m.rip = true;            // the move itself lets go on its next step, never from inside combat
}
function rip(c) {
  const b = c.boss, G = c.G, p = sackAt(c).clone();
  closeSack(c);
  b.sackTorn = b.sackRips ? 1 : 0.5;
  b.sackRips = (b.sackRips || 0) + 1; b.sackWounds = 0;
  G.sack?.setTorn?.(b.sackTorn);
  HABITS.sacktorn ??= { text: 'Tore my sack open', good: false, tags: [] };
  G.list?.note?.('sacktorn');
  G.bus.emit('sack:torn', { pos: p, torn: b.sackTorn });          // the cup of cocoa rolls out: boss/spill.js
  G.fx?.burst?.('gift', p, { n: 40, speed: 7 });
  G.fx?.burst?.('coal', p, { n: 22, speed: 5 });
  G.fx?.burst?.('snow', p, { n: 26, speed: 4 });
  G.cam?.shake?.(0.4, 0.35);
  // two presents come out alive. They can be sent home like all the others.
  const f = Math.atan2(c.player.pos.x - b.pos.x, c.player.pos.z - b.pos.z);
  for (const s of [-1, 1]) {
    const a = f + s * 0.75, d = 3.4;
    G.projectiles?.throwGift?.({ from: { x: p.x, y: 1.3, z: p.z }, to: { x: p.x + Math.sin(a) * d, y: 0, z: p.z + Math.cos(a) * d }, time: 0.8, fuse: 2.6 });
  }
  b.start('sk_torn');
}

// one thing, once per move, when its moment has come
function at(c, t, when, key, fn) { const m = c.boss.moveMem; if (t >= when && !m[key]) { m[key] = true; fn(); } }

function thump(c, power, r, p = sackAt(c)) {
  c.G.bus.emit('impact', { pos: p.clone().setY(0.05), r, power, kind: 'sack' });
  c.G.snow?.stamp?.(p.x, p.z, 1.25, 0.2 * power + 0.06);
}
const swing = (c, rate = 1) => c.G.audio?.play?.('sackSwing', { pos: sackAt(c), rate });

// the presents leave the mouth of the bag in a fan: a = degrees off his nose (+ = his left), d = metres
function spill(c, list) {
  const { boss: b, G } = c, mouth = G.sack?.mouthPos || b.sack.pos, from = { x: mouth.x, y: Math.max(1.4, mouth.y), z: mouth.z };
  for (const [a, d, time, fuse] of list) {
    const y = b.yaw + (a * Math.PI) / 180;
    G.projectiles?.throwGift?.({ from, to: { x: b.pos.x + Math.sin(y) * d, y: 0, z: b.pos.z + Math.cos(y) * d }, time, fuse });
  }
  G.bus.emit('sack:spill', { pos: b.sack.pos, dir: { x: Math.sin(b.yaw), y: 0.3, z: Math.cos(b.yaw) } });
}

// What happens after the bag has come down, seconds counted from the impact: shared by both slams.
const afterSlam = (hit) => (c, t) => {
  const m = c.boss.moveMem;
  at(c, t, hit - 0.18, 'swing', () => swing(c, 0.85));
  at(c, t, hit, 'land', () => {
    thump(c, 1, 3.8);
    if (c.boss.phase === 2) c.G.fire?.ring?.({ pos: sackAt(c).clone().setY(0), r0: 0.9, r1: 3.6, speed: 14, h: 0.7 });
  });
  at(c, t, hit + 0.12, 'open', () => openSack(c));
  if (c.boss.sackOpen) { moveBox(c); if (m.rip) { rip(c); return; } }
  at(c, t, hit + 1.30, 'close', () => {
    const untouched = c.boss.sackOpen && !m.fresh;
    closeSack(c);
    c.G.bus.emit('sack:free', { pos: sackAt(c), untouched });
    c.G.fx?.burst?.('snow', sackAt(c), { n: 22, speed: 4.5 });
    if (c.boss.phase === 2) c.G.fire?.patch?.(sackAt(c).clone().setY(0), { r: 1.7, dur: 4, h: 0.8 });     // it burns inside now, and some of that stays
    swing(c, 1.1);
  });
};
const slamHits = (h) => [
  { ...SACK, t0: h - 0.08, t1: h + 0.07, r: 0.95, dmg: 34, posture: 0, weight: 'heavy', dodge: 'side', once: 'slam' },
  // the ground passes it on: small, but it reaches the ones who stepped just out of range
  { t0: h + 0.01, t1: h + 0.2, shape: { k: 'ring', off: [0.28, 0, 3.25], r0: 0.9, r1: 3.4, speed: 14, w: 0.45, h: 0.7 }, dmg: 14, posture: 0, weight: 'light', parry: false, block: true, dodge: 'roll', once: 'slam' },
];

export default [
  // DEAD WEIGHT: up, a beat too long, down. Then it sticks.
  {
    id: 'sk_slam', name: 'Dead Weight', clip: 'sk_slam', dur: 3.35, windup: 1.20,
    hits: slamHits(1.28),
    track: [{ t0: 0, t1: 0.98, rate: 180 }],
    start: { phase: [1, 2], range: [1.8, 4.8], arc: 60, weight: 7, cooldown: 10 },
    tags: ['slow', 'rollcatch'], open: [1.42, 3.2],
    branch: [{ at: 1.0, pick: pickSlam }],
    on: { start: startSlam, update: afterSlam(1.28), end: closeSack },
  },
  // the same blow from the top of the swing: for early rolls, and as the second half of the heave
  {
    id: 'sk_slam_late', name: 'Dead Weight, a Breath Later', clip: 'sk_slam_late', dur: 2.90, windup: 0.75,
    hits: slamHits(0.83),
    track: [{ t0: 0, t1: 0.5, rate: 200 }],
    start: { phase: [1, 2], range: [0, 6], arc: 90, weight: 0, cooldown: 0 },
    tags: ['slow', 'rollcatch'], open: [0.97, 2.75],
    on: { start: startSlam, update: afterSlam(0.83), end: closeSack },
  },

  // ALL THE WAY ROUND: the first turn is close, the second is wide. Stay out, or go in and stay in.
  {
    id: 'sk_whirl', name: 'All the Way Round', clip: 'sk_whirl', dur: 3.35, windup: 0.74,
    hits: [
      { ...SACK, t0: 0.74, t1: 1.22, r: 0.82, dmg: 22, posture: 0, weight: 'light', dodge: 'roll' },
      { ...SACK, t0: 1.36, t1: 1.94, r: 0.9, dmg: 28, posture: 0, weight: 'heavy', dodge: 'roll' },
    ],
    track: [{ t0: 0, t1: 0.5, rate: 200 }],
    start: { phase: [1, 2], range: [0, 4.0], arc: 180, weight: 5, cooldown: 11 },
    tags: ['backguard', 'zone'], open: [2.05, 3.2],
    on: {
      update(c, t, dt) {
        // between the two turns he comes after you: one roll away is not far enough, a roll IN is
        if (t > 0.98 && t < 1.5 && c.dist > 3.7) {
          const v = Math.min(3.4, (c.dist - 3.6) * 6) * dt;
          c.boss.stepBy(Math.sin(c.dirToPlayer) * v, Math.cos(c.dirToPlayer) * v, false);
        }
        at(c, t, 0.68, 's1', () => swing(c, 1));
        at(c, t, 1.24, 's2', () => swing(c, 1.12));
        at(c, t, 1.66, 's3', () => swing(c, 1.2));
        at(c, t, 2.12, 'land', () => thump(c, 0.45, 2));
      },
    },
  },

  // SPECIAL DELIVERY: he runs, the bag ploughs the snow behind him, and everything goes into one swing from below.
  // Still standing in front of him when it is over his head? Then it comes down again.
  {
    id: 'sk_heave', name: 'Special Delivery', clip: 'sk_heave', dur: 3.05, windup: 1.50,
    hits: [{ ...SACK, t0: 1.50, t1: 1.70, r: 1.0, dmg: 30, posture: 0, weight: 'launch', dodge: 'roll' }],
    root: [
      { t0: 0.46, t1: 1.38, fwd: (c) => clamp(c.dist - 3.3, 1.8, 7.8) },
      { t0: 1.38, t1: 1.62, fwd: 1.0 },
    ],
    track: [{ t0: 0, t1: 0.46, rate: 220 }, { t0: 0.46, t1: 1.28, rate: 110 }],
    start: { phase: [1, 2], range: [5.0, 12.5], arc: 70, weight: 8, cooldown: 9 },
    tags: ['gapclose', 'healpunish', 'long'], open: [1.8, 2.9],
    chain: [{ to: 'sk_slam_late', at: 1.86, p: 0.6, when: (c) => c.dist < 4.4 && Math.abs(c.angle) < 65 && !c.landed }],
    on: {
      update(c, t, dt) {
        const G = c.G, s = sackAt(c), m = c.boss.moveMem;
        if (t > 0.46 && t < 1.42) {           // a furrow, and snow thrown up behind him
          m.plough = (m.plough || 0) + dt;
          if (m.plough > 0.07) { m.plough = 0; G.snow?.stamp?.(s.x, s.z, 0.75, 0.14); G.fx?.burst?.('snow', s, { n: 7, speed: 3 }); }
        }
        at(c, t, 0.46, 'drag', () => { m.from = s.clone().setY(0); G.audio?.play?.('sackSwing', { pos: s, rate: 0.6, gain: 0.8 }); });
        at(c, t, 1.42, 'swing', () => {
          swing(c, 0.95);
          if (c.boss.phase === 2 && m.from) G.fire?.line?.(m.from, s.clone().setY(0), { w: 0.8, speed: 26, dur: 3, h: 0.8 });   // the furrow catches fire
        });
        at(c, t, 2.42, 'land', () => thump(c, 0.4, 1.8));
      },
    },
  },

  // SOMETHING FOR EVERYONE: he empties the bag at you, three throws, then looks inside whether that was all.
  {
    id: 'sk_shake', name: 'Something for Everyone', clip: 'sk_shake', dur: 4.1, windup: 0.8,
    hits: [], root: [],
    track: [{ t0: 0, t1: 0.7, rate: 160 }, { t0: 1.02, t1: 1.3, rate: 120 }, { t0: 1.62, t1: 1.95, rate: 140 }],
    start: { phase: [1], range: [4.5, 13], arc: 60, weight: 4, cooldown: 24, when: (c) => !c.boss.sackKnown && !c.G.projectiles?.busy },
    tags: ['zone', 'healpunish'], open: [2.3, 3.8],
    // you have cut it open twice and everything is gone: nothing comes out
    branch: [{ at: 1.04, pick: (c) => ((c.boss.sackTorn || 0) >= 1 ? 'sk_empty' : null) }],
    on: {
      end(c) { c.G.sack?.setOpen?.(0); },
      update(c, t) {
        at(c, t, 0.55, 'mouth', () => c.G.sack?.setOpen?.(0.9));
        if ((c.boss.sackTorn || 0) >= 1) {
          at(c, t, 0.7, 's1', () => swing(c, 1.05));
          at(c, t, 0.82, 'crumbs', () => { c.G.fx?.burst?.('coal', sackAt(c), { n: 5, speed: 3 }); c.G.fx?.burst?.('paper', sackAt(c), { n: 4, speed: 2.5 }); });
          return;
        }
        const near = clamp(c.dist, 4.5, 11);
        at(c, t, 0.7, 's1', () => swing(c, 1.05));
        at(c, t, 0.82, 'v1', () => spill(c, [[-4, near - 1.2, 0.8, 1.5], [-22, near + 0.6, 0.9, 1.7], [-42, near - 0.4, 0.95, 1.9]]));
        at(c, t, 1.28, 's2', () => swing(c, 1.1));
        at(c, t, 1.4, 'v2', () => spill(c, [[6, near + 0.4, 0.85, 1.3], [25, near - 0.8, 0.9, 1.5], [44, near + 0.8, 0.95, 1.7]]));
        at(c, t, 1.92, 's3', () => swing(c, 0.85));
        at(c, t, 2.04, 'v3', () => spill(c, [[0, near, 1.05, 1.1], [-14, near + 2.4, 1.2, 1.2], [15, near + 2.2, 1.2, 1.3]]));
      },
    },
  },

  // Nothing left. The longest look he ever takes away from you.
  {
    id: 'sk_empty', name: 'Nothing Left to Give', clip: 'sk_empty', dur: 2.6, windup: 2.6,
    hits: [], root: [], track: [],
    start: { phase: [1, 2], range: [0, 20], arc: 180, weight: 0, cooldown: 0 },
    tags: [], open: [0, 2.3],
    on: {
      start(c) { c.G.sack?.setOpen?.(1); },
      end(c) { c.G.sack?.setOpen?.(0); },
      update(c, t) {
        at(c, t, 0.05, 'known', () => { c.boss.sackKnown = true; c.G.bus.emit('sack:empty', { pos: sackAt(c) }); });
        at(c, t, 0.75, 'look', () => c.G.fx?.burst?.('ash', sackAt(c), { n: 6 }));
      },
    },
  },

  // OFF THE SHOULDER: for whoever thinks his back is a safe place.
  {
    id: 'sk_drop', name: 'Off the Shoulder', clip: 'sk_drop', dur: 2.0, windup: 0.76,
    hits: [
      { ...SACK, t0: 0.76, t1: 0.9, r: 0.95, dmg: 24, posture: 0, weight: 'heavy', dodge: 'side', once: 'drop' },
      { t0: 0.81, t1: 0.9, shape: { k: 'disc', off: [0.35, 0, -2.0], r: 1.9, h: 1.4 }, dmg: 20, posture: 0, weight: 'heavy', parry: false, block: true, dodge: 'side', once: 'drop' },
    ],
    root: [], track: [],
    start: { phase: [1, 2], range: [0, 3.6], minArc: 112, arc: 180, weight: 6, cooldown: 7 },
    tags: ['backguard'], open: [0.95, 1.9],
    on: {
      update(c, t) {
        at(c, t, 0.6, 'swing', () => swing(c, 1.05));
        at(c, t, 0.82, 'land', () => thump(c, 0.7, 2.6));
      },
    },
  },

  // You cut it open. He looks at the hole, then at you.
  {
    id: 'sk_torn', name: 'What You Have Done', clip: 'sk_torn', dur: 3.4, windup: 3.4,
    hits: [], root: [], track: [{ t0: 1.6, t1: 2.4, rate: 120 }],
    start: { phase: [1, 2], range: [0, 9], arc: 180, weight: 0, cooldown: 0 },
    tags: [], open: [0, 2.3],
    on: {
      update(c, t) {
        at(c, t, 2.42, 'roar', () => {
          c.G.bus.emit('boss:roar', { pos: c.boss.pos });
          c.G.wind?.push?.(c.boss.pos.x, c.boss.pos.z, 1.2, 9);
          c.G.cam?.shake?.(0.45, 0.7);
        });
      },
    },
  },
];
