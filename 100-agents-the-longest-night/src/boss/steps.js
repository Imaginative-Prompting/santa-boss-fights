// @module key=bossSteps order=32
// Every boot and every plant of the crozier while he walks: tells sound, snow, camera and controller, in time with the picture.
// And what he does when you are dead: he comes over and writes your name in the snow, or bows his head if you fought well.
import { gait } from './gait.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export default function create(G) {
  const pos = { x: 0, y: 0, z: 0 }, staffPos = { x: 0, y: 0, z: 0 };
  const step = { pos, weight: 1, foot: 'L' };
  const plant = { pos: staffPos, r: 0.5, power: 0.12, kind: 'staff' };
  const walks = () => G.state === 'fight' || G.state === 'intro' || G.state === 'transition' || G.state === 'dead';

  // the clip asks where he really is; in the title he only breathes
  gait.host = (o) => {
    const b = G.boss;
    if (!b || !b.pos) return false;
    o.x = b.pos.x; o.z = b.pos.z; o.yaw = b.yaw || 0; o.phase = b.phase || 1;
    o.tick = G.tick; o.frame = G.frame; o.idle = !G.simulating; o.dt = G.simulating ? G.dt : G.rdt;
    o.mood = b.enraged ? 1 : 0;
    return true;
  };
  // where the last attack has left his boots; null if they are in the air or nowhere sensible
  const feet = [0, 0, 0, 0, 0, 0], yawOf = (q) => Math.atan2(2 * (q[0] * q[2] + q[3] * q[1]), 1 - 2 * (q[0] * q[0] + q[1] * q[1]));
  gait.feetNow = () => {
    const b = G.boss, l = b?.rig?.bone?.('footL'), r = b?.rig?.bone?.('footR');
    if (!l || !r) return null;
    const odd = (f) => !(f.p[1] < 0.6) || !(Math.hypot(f.p[0] - b.pos.x, f.p[2] - b.pos.z) < 1.7);
    if (odd(l) || odd(r)) return null;
    feet[0] = l.p[0]; feet[1] = l.p[2]; feet[2] = r.p[0]; feet[3] = r.p[2]; feet[4] = yawOf(l.q); feet[5] = yawOf(r.q);
    return feet;
  };
  gait.events.step = (foot, x, z, weight) => {
    if (!walks()) return;
    pos.x = x; pos.z = z; step.weight = weight; step.foot = foot;
    G.bus.emit('boss:step', step);
  };
  gait.events.staff = (x, z, weight) => {
    if (!walks()) return;
    staffPos.x = x; staffPos.z = z; plant.power = 0.08 + weight * 0.1;
    G.bus.emit('boss:staff', plant);
    G.snow?.stamp?.(x, z, 0.16, 0.2);
  };

  // clips with a crozier thud in them ('tap'): heard, felt, seen
  const thud = { pos: { x: 0, y: 0, z: 0 }, r: 1.1, power: 0.3, kind: 'staff' };
  G.bus.on('boss:clip', (e) => {
    const b = G.boss;
    if (e?.name !== 'staff' || !b?.pos) return;
    const s = Math.sin(b.yaw), c = Math.cos(b.yaw), lx = -1.12, lz = 0.55;
    thud.pos.x = b.pos.x + lx * c + lz * s; thud.pos.z = b.pos.z - lx * s + lz * c;
    thud.power = e.data?.power || 0.35;
    G.bus.emit('boss:staff', thud);
    G.snow?.stamp?.(thud.pos.x, thud.pos.z, 0.35, 0.3);
    G.fx?.burst?.('snow', thud.pos, { n: 14, speed: 2.2, size: 0.5 });
    G.cam?.shakeAt?.(thud.pos, 0.16 + thud.power * 0.3, 18);
  });

  // steps he takes in the middle of an attack (the animator tells which boot, where, how hard)
  const attackStep = (side, at, k) => { if (at && isFinite(at[0])) gait.events.step(side, at[0], at[1], 0.5 + 0.5 * (k ?? 1)); };

  // ---------- what he makes of you, in his shoulders and the angle of his head ----------
  let tilt = 0, tiltT = 0, puff = 0, puffT = 0, shakeT = 0;
  G.bus.on('player:healstart', () => { tilt = (G.rng() < 0.5 ? -1 : 1) * 15; tiltT = 1.0; });        // cocks his head: really?
  G.bus.on('player:exhausted', () => { puff = 9; puffT = 1.3; });                                         // out of breath: he stands taller
  G.bus.on('player:hurt', (e) => { if ((e?.dmg || 0) > 0) { shakeT = 0.9; puff = 5; puffT = 0.8; } });    // chuckles without a sound
  G.bus.on('player:perfect', () => { tilt = 7; tiltT = 0.8; });                                           // that one he did not expect
  function feel(dt) {
    const b = G.boss;
    if (!b) return;
    const k = 1 - Math.exp(-9 * dt), hp = (b.hp ?? 1) / (b.maxHp || 1);
    tiltT -= dt; puffT -= dt; shakeT -= dt;
    gait.tilt += ((tiltT > 0 ? tilt : 0) - gait.tilt) * k;
    gait.puff += ((puffT > 0 ? puff : 0) - gait.puff) * k;
    gait.shake += ((shakeT > 0 ? 1 : 0) - gait.shake) * k;
    // he limps in the last third of phase 2, or because you went for his legs
    const hurt = Math.max(b.phase >= 2 ? (0.32 - hp) / 0.14 : 0, (b.wounds?.legs || 0) * 4);
    gait.limp += (Math.max(0, Math.min(1, hurt)) - gait.limp) * (1 - Math.exp(-1.5 * dt));
    b.limp = gait.limp;                                                                                    // 0..1: he also walks slower
    if (b.rig && !b.rig.onStep) b.rig.onStep = attackStep;
  }

  // ---------- phase 2: you ran, and he takes his time. The hook scrapes over the stone behind him. ----------
  let sparkT = 0, trailing = false, calm = 0, fresh = true;      // calm: seconds since his last blow; fresh: he has not struck yet
  const sparkAt = { x: 0, y: 0.1, z: 0 }, sparkDir = { x: 0, y: 1, z: 0 }, few = { dir: sparkDir, n: 2, speed: 2.6, size: 0.7 }, spray = { dir: sparkDir, n: 2, speed: 1.6, size: 0.45, life: 0.5 };
  function trail(dt) {
    const b = G.boss, p = G.player;
    if (!b?.pos || !p?.pos) return;
    if (b.move) { calm = 0; if (b.phase === 2) fresh = false; } else calm += dt;
    const d = Math.hypot(p.pos.x - b.pos.x, p.pos.z - b.pos.z), comes = gait.fwd > 0.9 && Math.abs(gait.side) < gait.fwd * 0.8;
    // only when there is time for it: on his first walk as the burning one, or after a long pause
    trailing = G.state === 'fight' && b.phase === 2 && !b.move && b.rig?.clipName === 'loco' && gait.limp < 0.35 && comes
      && (trailing ? d > 3.4 : d > 5 && (fresh || calm > 0.9));
    gait.dragTo = trailing ? 1 : 0;
    const tip = b.crozier?.tip;
    if (gait.drag < 0.8 || !tip || tip.y > 0.3 || gait.speed < 0.8 || (sparkT -= dt) > 0) return;
    sparkT = 0.075 - Math.min(0.045, gait.speed * 0.008);
    const s = Math.sin(b.yaw), c = Math.cos(b.yaw);
    sparkAt.x = tip.x; sparkAt.z = tip.z; sparkDir.x = -s * 0.8; sparkDir.y = 0.55; sparkDir.z = -c * 0.8;
    G.fx?.burst?.('embers', sparkAt, few); G.fx?.burst?.('snow', sparkAt, spray);
  }

  // ---------- you are dead ----------
  let act = '', t = 0, pace = 0, kind = 'fair', since = 0;
  G.bus.on('death:shot', (e) => { kind = e?.kind || 'fair'; });
  function gloat(dt) {
    const b = G.boss, p = G.player;
    if (!b?.pos || !p?.pos || !b.play || b.dead) return;
    t += dt; since += dt;
    if (act === 'wait') {
      if (b.move || t < 0.45) return;                     // the blow swings out first
      act = 'walk'; t = 0; pace = 0; b.play('loco', { fade: 0.35, loop: true });
    }
    const dx = p.pos.x - b.pos.x, dz = p.pos.z - b.pos.z, d = Math.hypot(dx, dz), dir = Math.atan2(dx, dz);
    if (act === 'walk') {
      const off = Math.abs(wrap(dir - b.yaw)), far = d > 4.1;
      b.turnTo?.(dir, 1.5, dt);
      // from far away he strides, so that he is with you before you get up again
      pace += ((far && off < 0.9 ? 1.7 + Math.max(0, Math.min(2.1, (d - 5) * 0.6)) : 0) - pace) * Math.min(1, dt * 2.6);
      if (pace > 0.02) b.stepBy?.(Math.sin(b.yaw) * pace * dt, Math.cos(b.yaw) * pace * dt, true);
      if ((!far && off < 0.2 && pace < 0.35) || t > 7) {
        if (since > 3.6) act = 'stand';                    // too late for words: he only stands over you
        else { act = 'write'; t = 0; b.play(kind === 'fair' ? 'nod' : 'write_name', { fade: 0.4 }); }
      }
    } else if (act === 'write' && t > (kind === 'fair' ? 3.5 : 4.1)) {
      act = 'stand'; b.play('loco', { fade: 0.4, loop: true });
    }
  }

  return {
    gait,
    fixed(dt) { feel(dt); trail(dt); if (G.state === 'dead' && act) gloat(dt); },
    state(now) { act = now === 'dead' ? 'wait' : ''; t = since = 0; if (now === 'dead') kind = 'fair'; },
    reset() { gait.ready = false; gait.dragTo = gait.drag = 0; trailing = false; fresh = true; calm = 0; act = ''; gait.limp = gait.tilt = gait.puff = gait.shake = 0; tiltT = puffT = shakeT = 0; },
  };
}
