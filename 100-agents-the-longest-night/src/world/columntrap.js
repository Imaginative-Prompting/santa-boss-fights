// @module key=columntrap order=36
// His own hall against him. The candy-cane columns are only stone: stand in front of one, make him strike, step aside.
//   a heavy blow at the foot of a column splits it (white cracks, shards), the next one snaps it;
//   a full charge (javelin, shoulder, antlers, leap) snaps it at once
//   it leans in for one second and comes down over a lane towards the middle: whoever stands there is hit, him or you
// If it takes him: damage, a long stagger, a line, a good entry on the list. Every column falls once per attempt.
//
// Bus in:  impact {pos, r, power, kind}   column:break {i, pos}   column:hit {i, pos}      (both from the columns themselves)
// Bus out: column:trap {i, pos}  it took him        column:dodge {i}  you got out from under it
import { COLUMNS, ARENA } from './layout.js';

const CHARGE = new Set(['cz_javelin', 'bd_shoulder', 'p2_gore_run', 'p2_gore_stuck', 'p2_leap', 'p2_gore_scoop']);
const SNAP = 2.9, CRACK = 3.5;            // metres between the blow and the middle of the column
const PAUSE = 22;                         // seconds before the next one may come down
const HALF = 1.25;                        // half width of the lane it falls across
const DAMAGE = 0.04, PLAYER_DAMAGE = 34;
const STUN = [3.6, 3.0, 2.6];             // he learns: each time it holds him a little less

export default function create(G) {
  const cracked = new Float32Array(COLUMNS.length);
  let lastSnap = -99, lastBlow = -99, taken = 0, falling = -1, held = false, touched = '', carry = -1, p1 = { x: 0, z: 0 };

  /** Distance of a point from the strip the falling half covers, and how far along it lies. */
  function lane(i, x, z) {
    const c = COLUMNS[i], l = Math.hypot(c.x, c.z), ix = -c.x / l, iz = -c.z / l;
    const along = (x - c.x) * ix + (z - c.z) * iz, side = Math.abs((x - c.x) * iz - (z - c.z) * ix);
    const len = c.h - 2.4 + 0.9;
    return { side, along, inside: along > 0.2 && along < len, len, ix, iz };
  }

  function blow(x, z, power, charge, r = 1.6) {
    if (G.state !== 'fight' || falling >= 0 || G.time - lastBlow < 0.4) return false;
    p1.x = x; p1.z = z;
    const n = G.props?.nearestColumn?.(p1), more = Math.max(0, Math.min(0.8, (r - 1.6) * 0.35));     // a wide blow shakes the ground further out
    if (!n || n.i < 0 || n.dist > (power >= 0.65 ? CRACK : SNAP) + more) return false;
    lastBlow = G.time;
    const i = n.i, ready = G.time - lastSnap > PAUSE;
    if (ready && n.dist <= (charge ? CRACK : SNAP) + more && (charge || cracked[i] > 0)) return snap(i, power);
    if (cracked[i] < 1) { cracked[i] = Math.min(1, cracked[i] + 0.55); G.props?.crackColumn?.(i, cracked[i]); G.bus.emit('column:crack', { i, pos: { x: n.x, y: 2.2, z: n.z } }); }
    return true;
  }

  function snap(i, power) {
    if (!G.props?.breakColumn?.(i, { power: Math.max(0.8, power) })) return false;
    lastSnap = G.time; falling = i;
    const c = COLUMNS[i];
    G.audio?.play?.('columnSnap', { pos: { x: c.x, y: 2.4, z: c.z } });
    G.hitstop?.(0.07); G.input?.rumble?.(0.7, 0.5, 260);
    const b = G.boss;
    if (b && !b.dead && !b.asleep && !b.staggered && !b.hidden && under(i, b.pos, b.radius || 1.15)) {
      // he hears it, looks up, and it is too late to go anywhere
      held = true; b.stuck = true;
      b.takeOver?.({ update() {}, onLost() { held = false; b.stuck = false; } });
      b.play?.('column_look', { fade: 0.08 });
    }
    return true;
  }

  function under(i, p, radius) {
    const l = lane(i, p.x, p.z);
    return l.side < HALF + radius * 0.8 && l.along > 0.2 && l.along < l.len + radius * 0.6;
  }

  G.bus.on('column:hit', (e) => {
    const i = e?.i ?? falling; falling = -1;
    if (i < 0 || i === undefined) return;
    const b = G.boss, p = G.player, c = COLUMNS[i], pos = { x: e.pos?.x ?? c.x * 0.8, y: 1.6, z: e.pos?.z ?? c.z * 0.8 };
    G.audio?.play?.('columnCrash', { pos, near: 14 });
    G.input?.rumble?.(1, 0.8, 420);
    const wasHeld = held; held = false;
    if (G.state !== 'fight') { if (b) { b.stuck = false; if (wasHeld) b.release?.(0.2); } return; }      // it still falls, but the fight is over
    if (b && !b.dead && !b.asleep && !b.hidden && (wasHeld || under(i, b.pos, b.radius || 1.15))) {
      if (wasHeld) { b.stuck = false; b.release?.(0.2); }
      const at = b.headPoint || b.lockPoint || b.pos;
      const T = G.THREE, l = lane(i, b.pos.x, b.pos.z);
      G.combat?.hitBoss?.({ id: 'column', kind: 'column', dmg: Math.round((b.maxHp || 3000) * DAMAGE), poise: 0, pos: new T.Vector3(at.x, at.y, at.z), dir: new T.Vector3(l.ix * 0.4, -1, l.iz * 0.4).normalize(), heavy: true });
      if (!b.dead && !b.asleep) {
        if (b.stagger?.(STUN[Math.min(taken, STUN.length - 1)], 'column')) b.play?.('column_down', { fade: 0.04 });
        taken++;
        G.hitstop?.(0.13); G.after?.(0.02, () => G.slowmo?.(0.45, 0.5));
        G.cam?.shake?.(0.9, 0.6);
        G.bus.emit('column:trap', { i, pos });
      }
    }
    if (p?.pos && p.hp > 0 && under(i, p.pos, p.radius || 0.38)) {
      const r = G.combat?.hitPlayer?.({ id: 'column', from: 'world', dmg: PLAYER_DAMAGE, weight: 'launch', deflectable: false, blockable: false, dodge: 'roll', pos: new G.THREE.Vector3(p.pos.x, 1.6, p.pos.z) });
      if (r === 'dodged') G.bus.emit('column:dodge', { i });
    }
  });

  G.bus.on('impact', (e) => {
    if (!e?.pos || e.kind === 'column' || e.kind === 'foot' || e.kind === 'step') return;
    const id = G.boss?.move?.id;
    if (!id && e.kind !== 'gift') return;                    // only what he does himself
    const power = e.power ?? 0.5;
    if (power >= 0.55) blow(e.pos.x, e.pos.z, power, e.kind !== 'gift' && CHARGE.has(id), e.r);
  });

  return {
    /** For tests and cinematics. */
    snap, blow, cracked, get falling() { return falling; },

    fixed(dt) {
      const b = G.boss; if (!b?.pos || G.state !== 'fight') return;
      const R = Math.hypot(b.pos.x, b.pos.z), ring = ARENA.bossR || 22;
      // whatever carried him over the edge of the ring: he comes back in steps, never in one jump
      if (R > ring + 0.02 && !b.move) b.maxR = Math.max(ring, R - 1.7 * dt);
      const m = b.move;
      if (!m) { touched = ''; return; }
      if (R < 17.5 || falling >= 0) return;
      const fx = Math.sin(b.yaw), fz = Math.cos(b.yaw);

      // the javelin: with a column at the end of his line nothing stops him, he carries on until the spike is in the stone
      if (m.id === 'cz_javelin' && m.t > 0.79 && m.t < 1.05) {
        if (carry < 0) {
          carry = 0; p1.x = b.pos.x + fx * 5.5; p1.z = b.pos.z + fz * 5.5;
          const n = G.props?.nearestColumn?.(p1);
          if (n && n.i >= 0) {
            const dx = n.x - b.pos.x, dz = n.z - b.pos.z, ahead = dx * fx + dz * fz, off = Math.abs(dx * fz - dz * fx), w = m.row?.root?.[0];
            const own = w?._fwd ? w._fwd * Math.max(0, (w.t1 - m.t) / (w.t1 - w.t0)) : 0;                      // what his own lunge still has in it
            if (off < 1.5 && ahead < 10) carry = Math.max(0, Math.min(3.6, ahead - 3.9 - own)) / (1.05 - m.t);
          }
        }
        if (carry > 0) { b.maxR = 23; b.stepBy?.(fx * carry * dt, fz * carry * dt, false); }
      } else carry = -1;

      // antlers down, and a column at the end of his line: too fast to stop for a scoop, he runs on into the stone
      if (m.id === 'p2_gore_run' && m.t > 0.3) {
        p1.x = b.pos.x + fx * 5; p1.z = b.pos.z + fz * 5;
        const n = G.props?.nearestColumn?.(p1);
        if (n && n.i >= 0) {
          const dx = n.x - b.pos.x, dz = n.z - b.pos.z, ahead = dx * fx + dz * fz, off = Math.abs(dx * fz - dz * fx);
          if (off < 1.5 && ahead > 0 && ahead < 8) {
            if (b.moveMem) b.moveMem.far = Math.min(b.moveMem.far, 0.9);
            b.maxR = 22.6;
            if (ahead < 4.3) { b.start?.('p2_gore_stuck'); return; }
          }
        }
      }

      // the shoulder: he runs into the wall in front of the column with everything he has
      if (m.id === 'bd_shoulder' && m.t > 0.5 && m.t < 0.95 && touched !== m.id) {
        p1.x = b.pos.x + fx * 2.4; p1.z = b.pos.z + fz * 2.4;
        const n = G.props?.nearestColumn?.(p1);
        if (n && n.i >= 0) {
          const dx = n.x - b.pos.x, dz = n.z - b.pos.z, ahead = dx * fx + dz * fz, off = Math.abs(dx * fz - dz * fx);
          if (ahead > 0 && off < 1.7) {
            b.maxR = 24.1;
            if (ahead < 3.75) { touched = m.id; G.bus.emit('impact', { pos: { x: b.pos.x + fx * 1.9, y: 1.4, z: b.pos.z + fz * 1.9 }, r: 2.4, power: 0.85, kind: 'body' }); }
          }
        }
      }

      // the staff itself: a swing that really touches the stone
      if (m.stage === 'active' && b.crozier?.tip && touched !== m.id + (m.hits?.findIndex?.((h) => m.t >= h.t0 && m.t <= h.t1) ?? 0)) {
        const a = b.crozier.base, t = b.crozier.tip;
        for (let i = 0; i < COLUMNS.length; i++) {
          const c = COLUMNS[i]; if (Math.abs(c.x - b.pos.x) + Math.abs(c.z - b.pos.z) > 9 || G.props?.isBroken?.(i)) continue;
          const dx = t.x - a.x, dz = t.z - a.z, k = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
          const px = a.x + dx * k - c.x, pz = a.z + dz * k - c.z;
          if (px * px + pz * pz > 0.95 * 0.95) continue;
          const hit = m.hits?.findIndex?.((h) => m.t >= h.t0 && m.t <= h.t1) ?? 0;
          touched = m.id + hit;
          const at = { x: c.x + px, y: a.y + (t.y - a.y) * k, z: c.z + pz };
          G.fx?.burst?.('sparks', at, { n: 18, speed: 6 }); G.audio?.play?.('hitStone', { pos: at }); G.cam?.shakeAt?.(at, 0.3, 14);
          blow(c.x, c.z, (m.hits?.[hit]?.dmg ?? 20) >= 28 ? 0.85 : 0.6, CHARGE.has(m.id));
          break;
        }
      }
    },
    reset() { cracked.fill(0); lastSnap = lastBlow = -99; taken = 0; falling = carry = -1; held = false; touched = ''; },
  };
}
