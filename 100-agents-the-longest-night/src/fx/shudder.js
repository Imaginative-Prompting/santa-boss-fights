// @module key=shudder order=66
// While the world holds its breath for a blow (hit-stop), the body that took it trembles along the line of the blow.
// Only the picture moves: the drawn group is pushed a few centimetres after everything else has placed it, the fight never sees it.
export default function create(G) {
  const make = (who) => ({ who, amp: 0, t: 0, x: 0, z: 1 });
  const boss = make('boss'), player = make('player');
  const D = { x: 0, z: 0 };

  function strike(s, amp, dir) {
    const k = G.settings?.shake ?? 1;
    amp *= typeof k === 'number' ? Math.min(1, k) : k === false ? 0 : 1;
    if (!(amp > s.amp * 0.6)) return;
    s.amp = amp; s.t = 0;
    let x = dir?.x, z = dir?.z;
    if (!(Math.hypot(x, z) > 0.01)) {           // no direction given: away from the other one
      const a = G.boss?.pos, b = G.player?.pos;
      x = a && b ? a.x - b.x : 0; z = a && b ? a.z - b.z : 1;
    }
    const l = Math.hypot(x, z) || 1;
    s.x = x / l; s.z = z / l;
  }

  G.bus.on('boss:hurt', (e) => strike(boss, e?.crit ? 0.11 : e?.heavy ? 0.075 : 0.04, e?.dir));
  G.bus.on('player:hurt', (e) => strike(player, 0.03 + Math.min(0.035, (e?.dmg || 10) * 0.001), e?.dir));
  G.bus.on('player:deflect', () => { strike(player, 0.022, null); strike(boss, 0.05, null); });
  G.bus.on('block', (e) => strike(player, 0.03, e?.dir));
  G.bus.on('boss:stagger', () => strike(boss, 0.1, null));

  function apply(s, group, rdt) {
    if (s.amp <= 0.0008 || !group) return;
    // full strength through the freeze, then gone within a tenth of a second
    s.t += rdt;
    const wave = Math.sin(s.t * 2 * Math.PI * 27 + 1.2);
    group.position.x += s.x * s.amp * wave; group.position.z += s.z * s.amp * wave;
    D.x = -s.z; D.z = s.x;
    const side = Math.sin(s.t * 2 * Math.PI * 19) * 0.35;
    group.position.x += D.x * s.amp * side; group.position.z += D.z * s.amp * side;
    s.amp *= Math.exp(-rdt / (s.t < 0.05 ? 0.2 : 0.045));
  }

  return {
    strike: (who, amp, dir) => strike(who === 'player' ? player : boss, amp, dir),
    late() {
      if (G.paused) return;
      const rdt = Math.min(0.05, G.rdt || 0.016);
      apply(boss, G.boss?.group, rdt);
      apply(player, G.player?.group, rdt);
    },
    reset() { boss.amp = player.amp = 0; },
  };
}
