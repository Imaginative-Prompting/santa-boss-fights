// @module key=bossWeight order=33
// His weight. When the picture shows a knee, a boot or the crozier landing, or your blade turning in the wound, the world answers in
// that very tick: snow, camera, bells, lamps, controller. The moments are written as events in anim/clips/boss_hurt.js.

export default function create(G) {
  const fwd = { x: 0, y: 0, z: 1 };
  const spot = (name, y = 0) => { const b = G.boss?.rig?.bone?.(name); return b?.p && isFinite(b.p[0]) ? { x: b.p[0], y: y ?? b.p[1], z: b.p[2] } : G.boss?.pos ? { x: G.boss.pos.x, y: y ?? 1.5, z: G.boss.pos.z } : null; };
  // from him towards you: the way everything flies when the blade comes out
  const toYou = () => {
    const b = G.boss?.pos, p = G.player?.pos; if (!b || !p) return fwd;
    const x = p.x - b.x, z = p.z - b.z, l = Math.hypot(x, z) || 1;
    fwd.x = x / l; fwd.z = z / l; return fwd;
  };
  const wound = () => { const h = G.player?.sword?.tip, b = G.boss?.lockPoint, w = spot('chest', null); return w ? { x: w.x + toYou().x * 0.75, y: Math.min(w.y + 0.1, (h?.y ?? b?.y ?? w.y) + 0.2), z: w.z + fwd.z * 0.75 } : null; };
  const fx = (kind, pos, o) => { if (pos) G.fx?.burst?.(kind, pos, o); };
  const burning = () => (G.boss?.phase ?? 1) >= 2;

  const ACT = {
    knee(d, clip) {
      const pos = spot('shin' + (d.foot || 'R')); if (!pos) return;
      const k = clip === 'break_fall' ? 0.62 : 0.5;
      G.bus.emit('impact', { pos, r: 1.6, power: k * (d.weight || 1), kind: 'body' });
      G.input?.rumble?.(0.5, 0.35, 160);
    },
    // the end: the kill scene lets the ground shake on its own beat
    knees() { if (!G.kill) { const pos = spot('hips'); if (pos) G.bus.emit('impact', { pos, r: 2.6, power: 0.85, kind: 'body' }); } },
    step(d) { const pos = spot('foot' + (d.foot || 'R')); if (pos) G.bus.emit('boss:step', { pos, weight: d.weight ?? 0.8, foot: d.foot || 'R' }); },
    butt() {
      const w = G.boss?.rig?.weapon?.('R', -1.6); if (!w) return; const pos = { x: w[0], y: 0, z: w[2] };
      G.bus.emit('boss:staff', { pos, r: 0.9, power: 0.35, kind: 'staff' });
      G.snow?.stamp?.(pos.x, pos.z, 0.3, 0.35); fx('snow', pos, { n: 12, speed: 2.4, size: 0.5 });
    },
    exhale() { G.bossEyes?.exhale?.(burning() ? 1.1 : 0.9); },
    // you turn the blade
    twist() {
      const pos = wound(), dir = toYou(); if (!pos) return;
      G.hitstop?.(0.05); G.cam?.kick?.({ x: -dir.z, y: 0.2, z: dir.x }, 0.35);
      if (G.hits?.twist) G.hits.twist(pos, dir);
      else fx(burning() ? 'embers' : 'blood', pos, { dir: { x: dir.x * 0.6 - dir.z * 0.5, y: 0.5, z: dir.z * 0.6 + dir.x * 0.5 }, n: 20, speed: 3.4 });
      G.input?.rumble?.(0.35, 0.8, 90);
    },
    // and tear it out
    rip() {
      const pos = wound(), dir = toYou(); if (!pos) return;
      G.hitstop?.(0.08); G.cam?.kick?.(dir, 0.6); G.cam?.punch?.(3);
      const d = { x: dir.x, y: 0.45, z: dir.z };
      if (G.hits?.ripOut) G.hits.ripOut(pos, dir);
      else { fx(burning() ? 'embers' : 'blood', pos, { dir: d, n: 50, speed: 6.5, size: 1.25 }); G.fx?.decal?.('blood', { x: pos.x + dir.x * 1.1, y: 0, z: pos.z + dir.z * 1.1 }, 1.5); }
      if (burning()) fx('coal', pos, { dir: d, n: 10, speed: 4.5 });
      fx('snow', { x: pos.x, y: pos.y + 0.5, z: pos.z }, { n: 10, speed: 2, size: 0.6 });
      G.input?.rumble?.(1, 0.6, 190);
    },
  };

  G.bus.on('boss:clip', (e) => {
    const act = e && ACT[e.name];
    if (!act || !/^(break_|riposte_|p2_|death_|column_)/.test(e.clip || '')) return;
    try { act(e.data || {}, e.clip); } catch (err) { G.report?.('bossWeight ' + e.clip + ' ' + e.name, err); }
  });
  // Nearly broken. After his own swing he has to catch himself: his body says what the thin bar says, and says it when it is
  // your turn. Never before or during a blow, so no warning of his ever looks different.
  let falter = -1, second = -1;
  const worn = () => { const b = G.boss; return !!b && G.state === 'fight' && !b.staggered && !b.dead && b.hp > 0 && !G.phase2?.active && (b.poise ?? 1) < 0.36 * (b.poiseMax || 1); };
  const lurch = (k, side, part) => {
    const b = G.boss, s = Math.sin(b.yaw), c = Math.cos(b.yaw), f = Math.sign(k) / Math.hypot(1, side);
    b.rig?.flinch?.([(s + c * side) * f, 0, (c - s * side) * f], Math.abs(k), part);
  };
  G.bus.on('boss:recover', (e) => { const left = e?.left ?? 1; if (worn() && left > 0.7) falter = Math.max(0.12, Math.min(left * 0.5, left - 0.6)); });   // just as he straightens up again
  G.bus.on('boss:move', () => { falter = second = -1; });

  return {
    fixed(dt) {
      const b = G.boss, r = b?.rig;
      if (r) r.worn = b.dead || b.staggered ? 0 : Math.max(0, Math.min(1, 1 - (b.poise ?? 1) / (b.poiseMax || 1)));
      if (falter < 0 && second < 0) return;
      try {
        if (falter >= 0 && (falter -= dt) < 0 && worn()) {            // his weight runs away over his own feet
          lurch(1.5, 0.35, 'legs'); second = 0.24;
          G.bossEyes?.exhale?.(1);
        }
        if (second >= 0 && (second -= dt) < 0 && worn()) { lurch(-0.6, -0.5); ACT.step({ foot: 'L', weight: 0.9 }); }   // a foot stops him
      } catch (err) { falter = second = -1; G.report?.('bossWeight falter', err); }
    },
    reset() { falter = second = -1; },
  };
}
