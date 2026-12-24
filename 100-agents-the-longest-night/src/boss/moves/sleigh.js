// THE WILD HUNT (phase 2). He lifts the crozier, whistles, and his dead team comes down out of the sky.
// Three passes. Where they run is his answer to how you move: the second one runs the way you always roll,
// so that your roll keeps you in its path. The last one is two teams that cross over the spot you stand on.
// He conducts and does not defend himself meanwhile. A blade raised in time breaks the team, and the hunt is over.
import * as THREE from 'three';
import { G } from '../../core/game.js';
import { HABITS } from '../list.js';

HABITS.brokesleigh ??= { text: 'Broke my sleigh', good: true, tags: [] };
HABITS.outran ??= { text: 'Let all my reindeer pass', good: true, tags: [] };

const V = new THREE.Vector3();
const TAU = Math.PI * 2;
const PASS = [1.05, 3.45, 5.75], CROSS = 0.7, WARN = [1.25, 1.1, 1.1];
const END = 8.35, DUR = 9.7;

const view = () => { G.camera.getWorldDirection(V); return Math.hypot(V.x, V.z) > 0.05 ? Math.atan2(V.x, V.z) : Math.PI; };
const has = (key) => { const e = G.list?.entries?.().find?.((x) => x.key === key); return !!e && !e.struck && (e.level ?? 1) > 0; };

// a point a little ahead of the player: standing still, walking and running all have to move
function spot(c, lead = 0.35) {
  const p = c.player?.pos || c.boss.pos, v = c.player?.vel, k = v ? Math.min(1, 5 / (Math.hypot(v.x, v.z) || 1)) * lead : 0;
  let x = p.x + (v ? v.x * k : 0), z = p.z + (v ? v.z * k : 0); const r = Math.hypot(x, z); if (r > 22) { x *= 22 / r; z *= 22 / r; }
  return { x, z };
}
// Lanes come from what the camera sees. side: -1 it runs to the left of the screen, +1 to the right, 0 straight at you.
function lane(c, side, slant) {
  const f = view();                        // right of the screen = (-cos f, sin f) = heading f - 90 deg
  const yaw = side === 0 ? f + Math.PI + slant : f - side * (Math.PI / 2 + slant);
  return { ...spot(c), yaw: ((yaw % TAU) + TAU) % TAU };
}
const once = (c, t, at, key, fn) => { const m = c.boss.moveMem; if (t >= at && !m[key]) { m[key] = true; fn(); } };

function send(c, i, l) {
  const mem = c.boss.moveMem;
  G.sleigh?.launch?.({ ...l, warn: WARN[i], dmg: 30, id: 'sleigh', onHit: (res) => {
    if (res === 'deflected') mem.broken = true;
    c.landed = c.landed || res === 'hit'; if (res === 'hit' || res === 'dead') mem.hit = true;
  } });
  mem.aim = l.yaw + Math.PI;               // he points to where they come from
}

const say = (text, voice, dur, key) => G.bus.emit('boss:say', { text, voice, dur, key: 'sleigh_' + key });

const HUNT =
  {
    id: 'sleigh', name: 'The Wild Hunt', clip: 'sl_hunt', phase: 2,
    dur: DUR, windup: 2.9, hits: [], armor: [0, END],
    root: [{ t0: 0.05, t1: 0.75, fwd: -2.6 }],
    track: [{ t0: 0, t1: 1.0, rate: 200 }, { t0: 1.6, t1: END, rate: 70 }],
    start: { phase: [2, 2], range: [0, 26], arc: 180, weight: 0.8, cooldown: 34 },
    tags: ['zone', 'gapclose'], open: [0.8, DUR],
    dodge: 'side',
    on: {
      start(c, m) {
        c.boss.moveMem = { m };
        say(G.attempt > 1 && G.rand() < 0.5 ? 'Comet. Cupid. Up. We are not done.' : 'Dasher. Dancer. … Get up.', 'calm', 2.2, 'call');
        G.audio?.play?.('sleigh.whistle', { pos: c.boss.headPoint || c.boss.pos, delay: 0.42 });
        G.sky?.flyBy?.(4.5, { rider: false });
        G.bus.emit('sleigh:call', { pos: c.boss.pos });
      },
      update(c, t) {
        const mem = c.boss.moveMem;
        // the team broke on your blade: the conductor has nothing left to conduct
        if (mem.broken && !mem.over) {
          mem.over = true;
          HUNT.start.phase = [9, 9];                    // there is nothing left to call: not again in this fight
          G.after(1.5, () => { if (G.state !== 'fight') return; say('Oh … my good ones.', 'frail', 2.4, 'broken'); G.list?.note?.('brokesleigh'); });
          const at = (c.boss.lockPoint || c.boss.pos).clone(), dir = at.clone().sub(c.player.pos).setY(0).normalize();
          G.after(0.32, () => {
            G.magic?.nova?.(at, { r: 4, dur: 0.5, kind: 'fire' });
            G.combat?.hitBoss?.({ id: 'sleigh_broken', kind: 'recoil', dmg: 70, poise: 0, pos: at, dir, heavy: true });
            // it can happen once in a fight: it brings him to his knees, whatever his stance was
            if (!c.boss.stagger?.(5.6, 'sleigh') && c.boss.move?.id === 'sleigh' && mem.m) { mem.m.t = Math.max(mem.m.t, END); c.boss.playClip?.('sl_broken', { fade: 0.1 }); }
          });
          return;
        }
        if (mem.over) return;
        once(c, t, 0.98, 'thump', () => { G.cam?.shake?.(0.3, 0.4); G.lights?.surge?.(0.4); });
        once(c, t, PASS[0], 'p1', () => send(c, 0, lane(c, 0, G.rand(-0.22, 0.22))));
        once(c, t, PASS[1], 'p2', () => {
          const side = has('rollleft') ? -1 : has('rollright') ? 1 : has('rollback') ? 0 : G.rand() < 0.5 ? -1 : 1;
          if (side === -1 && has('rollleft')) G.list?.answered?.('rollleft', 'sleigh');
          if (side === 1 && has('rollright')) G.list?.answered?.('rollright', 'sleigh');
          // facing you, his right is the left of your screen: the crozier sweeps the way they will run
          if (side === -1) c.boss.playClip?.('sl_hunt_r', { fade: 0.2, rate: mem.m?.speed || 1, from: t });
          send(c, 1, lane(c, side, side === 0 ? 0 : 0.45));
        });
        once(c, t, PASS[2], 'p3', () => { mem.first = G.rand() < 0.5 ? -1 : 1; send(c, 2, lane(c, mem.first, 0.8)); });
        once(c, t, PASS[2] + CROSS, 'p4', () => send(c, 2, lane(c, -mem.first, 0.8)));
        // four teams, and not one hoof on you: that has not happened to him often
        once(c, t, END + 0.35, 'clean', () => { if (!mem.hit) { say('They never missed before.', 'calm', 2.0, 'missed'); G.list?.note?.('outran'); } });
      },
      end(c, interrupted) { if (interrupted && !c.boss.moveMem?.over) for (const t of G.sleigh?.teams || []) G.sleigh.dismiss?.(t); },
    },
  };

G.bus.on('reset', () => { HUNT.start.phase = [2, 2]; });

export default [HUNT];
