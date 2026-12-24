// Everything he throws. The things themselves live in ../projectiles.js; here is when, where and why he throws them.
// Gold is a present: hit it and it flies home. Red is coal: leave it alone.
// Where a throw lands depends on you: where you stand, where you are heading, and what THE LIST knows about your feet.
import * as THREE from 'three';
import { G } from '../../core/game.js';

const from = new THREE.Vector3(), to = new THREE.Vector3(), last = new THREE.Vector3(), vel = new THREE.Vector3();
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const T = () => G.projectiles;

/** Run fn once, when the move passes time `at`. */
function cue(c, t, at, key, fn) {
  const s = c.boss.moveMem || (c.boss.moveMem = {});
  if (t >= at && !s[key]) { s[key] = true; fn(); }
}
const begin = (c) => { c.boss.moveMem = {}; if (c.player) last.copy(c.player.pos); vel.set(0, 0, 0); };

/** Where you are going, averaged over the wind-up so that a last-moment twitch does not fool him, but a decision does. */
function watch(c, dt) {
  const p = c.player; if (!p || dt <= 0) return;
  const k = 1 - Math.exp(-dt * 9);
  vel.x += (clamp((p.pos.x - last.x) / dt, -8, 8) - vel.x) * k;
  vel.z += (clamp((p.pos.z - last.z) / dt, -8, 8) - vel.z) * k;
  last.copy(p.pos);
}

/** The mouth of the sack (or where it would be). */
function mouth(c, out = from) {
  const m = G.sack?.mouthPos || c.boss.sack?.pos;
  if (m && m.y > 0.6) return out.copy(m);
  const y = c.boss.yaw;
  return out.set(c.boss.pos.x + Math.sin(y) * 1.2 + Math.cos(y) * 0.9, 3.4, c.boss.pos.z + Math.cos(y) * 1.2 - Math.sin(y) * 0.9);
}

/** A spot near the player: ahead = seconds of his own movement, side = metres to the left (+) of the line from him to you. */
function spot(c, ahead, side, far = 0) {
  const p = c.player.pos, b = c.boss.pos;
  const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
  return to.set(p.x + vel.x * ahead + uz * side + ux * far, 0, p.z + vel.z * ahead - ux * side + uz * far);
}

/** Does the list say which way you always roll? As a side for spot(): your left is his right (-). */
function habitSide() {
  const l = G.list; if (!l?.active) return 0;
  if (l.active('rollleft')) return -1;
  return l.active('rollright') ? 1 : 0;
}

const jingle = (v) => { G.sack?.setOpen?.(v); };

export default [
  {
    // SOMETHING FOR EVERYONE. One where you stand, one where you are going, one where you always go.
    id: 'pj_gifts', name: 'Something for Everyone', clip: 'pj_gifts', dur: 2.7, windup: 1.04, hits: [],
    root: [{ t0: .88, t1: 1.08, fwd: .5 }],
    track: [{ t0: 0, t1: .84, rate: 200 }],
    start: { phase: [1, 2], range: [4.5, 15], arc: 70, weight: 8, cooldown: 12 },
    tags: ['zone', 'ranged'], open: [1.3, 2.7],
    on: {
      start(c) { begin(c); jingle(.4); },
      update(c, t, dt) {
        watch(c, dt);
        const p2 = c.boss.phase === 2, h = habitSide();
        cue(c, t, .86, 'open', () => jingle(1));
        cue(c, t, 1.02, 'a', () => T()?.throwGift({ from: mouth(c), to: spot(c, .25, 0), time: .95, fuse: 1.25 }));
        cue(c, t, 1.10, 'b', () => T()?.throwGift({ from: mouth(c), to: spot(c, h ? .3 : 1.0, h * 2.8, h ? 0 : -1.2), time: 1.02, fuse: 1.4, coal: p2 }));
        cue(c, t, 1.18, 'c', () => T()?.throwGift({ from: mouth(c), to: spot(c, .4, h ? h * 1.4 : (G.rand(0, 1) < .5 ? 3.2 : -3.2), c.dist > 9 ? -2.6 : -.9), time: 1.1, fuse: 1.55 }));
      },
      end() { jingle(0); },
    },
  },
  {
    // COAL FOR YOU. The answer to a flask. Black parcel on the hook, flat and fast, and it does not wait.
    id: 'pj_coal', name: 'Coal for You', clip: 'pj_coal', dur: 2.0, windup: .70, hits: [],
    root: [{ t0: .56, t1: .72, fwd: .4 }],
    track: [{ t0: 0, t1: .52, rate: 220 }],
    start: { phase: [1, 2], range: [4, 18], arc: 60, weight: 4, cooldown: 8 },
    tags: ['healpunish', 'ranged'], open: [.95, 2.0],
    on: {
      start(c) { begin(c); },
      update(c, t, dt) {
        watch(c, dt);
        cue(c, t, .20, 'pick', () => { c.boss.moveMem.coal = T()?.holdCoal?.(c.boss.crozier.tip); });
        cue(c, t, .71, 'throw', () => {
          const time = clamp(c.dist / 17, .36, .8);
          T()?.throwGift({ held: c.boss.moveMem.coal, from: from.copy(c.boss.crozier.tip), to: spot(c, time * .75, 0), time, fuse: .12, coal: true, dmg: 20, radius: 2.5 });
          c.boss.moveMem.coal = null;
        });
      },
      end(c) { const g = c.boss.moveMem?.coal; if (g) T()?.drop?.(g); },
    },
  },
  {
    // GLASS CAROL. Five notes up, five notes back at you, same rhythm. Hit him hard while he sings and the glass falls.
    id: 'pj_volley', name: 'Glass Carol', clip: 'pj_volley', dur: 5.4, windup: 1.80, hits: [],
    track: [{ t0: 0, t1: 4.2, rate: 90 }],
    start: { phase: [1, 2], range: [6, 17], arc: 60, weight: 6, cooldown: 19 },
    tags: ['ranged', 'antiturtle'], open: [4.3, 5.4],
    on: {
      start(c) { begin(c); jingle(1); c.boss.moveMem.hp = c.boss.hp; if (T()) T().glassBack = 0; },
      update(c, t) {
        const p2 = c.boss.phase === 2, n = 5;
        for (let i = 0; i < n; i++) cue(c, t, .40 + i * .22, 'r' + i, () => T()?.raiseBauble(i, n, p2 ? 19 : 17));
        // the player's answer to a singer: hit him
        // (what his own glass does to him on the way back is not counted: play the whole tune if you can)
        const lost = (c.boss.moveMem.hp - c.boss.hp - (T()?.glassBack || 0)) / c.boss.maxHp;
        if (lost > .017 && !c.boss.moveMem.broken) {
          c.boss.moveMem.broken = true;
          T()?.dropBaubles(); G.bus.emit('bauble:silenced', {});
          c.boss.cancel(); return;
        }
        [1.80, 2.46, 3.12, 3.37, 4.05].forEach((at, i) => cue(c, t, at, 'l' + i, () => T()?.launchBauble(p2 ? 20 : 17)));
      },
      end(c, interrupted) { jingle(0); if (interrupted) T()?.dropBaubles(); },
    },
  },
  {
    // THE STAR. Out past you and home again. Send it home faster than he expects.
    id: 'pj_star', name: 'What Sat on Top of the Tree', clip: 'pj_star', dur: 5.0, windup: 1.38, hits: [],
    track: [{ t0: 0, t1: 1.18, rate: 200 }, { t0: 1.7, t1: 3.5, rate: 60 }],
    start: { phase: [2, 2], range: [5, 18], arc: 60, weight: 9, cooldown: 20 },
    tags: ['ranged'], open: [1.7, 3.6],
    on: {
      start(c) { begin(c); },
      update(c, t) {
        cue(c, t, .40, 'call', () => T()?.callStar?.(c.boss.crozier.tip, .5));
        cue(c, t, 1.40, 'throw', () => T()?.throwStar({ from: from.copy(c.boss.crozier.tip).setY(clamp(c.boss.crozier.tip.y, 1.4, 3.2)), side: G.rand(0, 1) < .5 ? -1 : 1, time: 2.5 }));
      },
      end(c, interrupted) { if (interrupted) T()?.loseStar?.(); },
    },
  },
  {
    // EVERYBODY GETS ONE. Presents and coal, mixed. What you learned about gold and red is worth something now.
    id: 'pj_rain', name: 'Everybody Gets One', clip: 'pj_rain', dur: 4.0, windup: 1.02, hits: [],
    track: [{ t0: 0, t1: .8, rate: 200 }],
    start: { phase: [2, 2], range: [0, 20], arc: 120, weight: 6, cooldown: 24 },
    tags: ['zone', 'ranged'], open: [2.2, 4.0], armor: [.5, 1.1],
    on: {
      start(c) { begin(c); jingle(.5); c.boss.moveMem.turn = G.rand(0, 6.28); },
      update(c, t, dt) {
        watch(c, dt);
        for (let i = 0; i < 9; i++) cue(c, t, 1.02 + i * .11, 'g' + i, () => {
          jingle(1);
          // a ring that closes round you, then one on your head. Every second one can be sent back.
          const a = i * 2.4 + c.boss.moveMem.turn, r = i === 8 ? 0 : 5.6 - i * .45;
          const p = spot(c, i === 8 ? .5 : .2, 0);
          to.set(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r);
          T()?.throwGift({ from: mouth(c), to, time: 1.75 + i * .05, fuse: 1.0, coal: i % 2 === 1, dmg: 18, radius: 2.5 });
        });
      },
      end() { jingle(0); },
    },
  },
  {
    // He hits your present back. Only ever started by ../projectiles.js.
    id: 'pj_answer', name: 'No, You', clip: 'pj_answer', dur: 1.15, windup: .34, hits: [],
    start: { phase: [1, 2], range: [0, 0], arc: 0, weight: 0, cooldown: 0 },
    tags: [], open: [.5, 1.15],
    on: { start(c) { begin(c); } },
  },
];
