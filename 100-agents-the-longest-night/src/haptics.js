// @module key=haptics order=68
// What the controller tells the hands. Two kinds of touch:
//   short  - something happened: a blade in cloth, a blade on iron, a deflect, his boots, his staff on the stone
//   long   - something is coming: a wind-up that swells and goes silent just before the blow, a heavy attack charging, his grip
// Everything a player sees as a warning can be felt as one: the golden star is a tick in the palm (answer it with the guard),
// the red one a dull knock (get away), and the heart beats with the one on the screen.
// input.js mixes everything (the strongest one is felt) and does nothing when no controller is in use.

const SWELL = 0.55;             // seconds before a hit lands in which the wind-up can be felt
const QUIET = 0.09;             // ...and the last moment is silent
const EVERY = 0.06;             // seconds between two messages to the motors while something lasts

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export default function create(G) {
  let sinceSent = 0, buzzing = false, muteSwell = 0;

  const feel = (strong, weak, ms, curve, trigger) => { buzzing = true; G.input?.rumble?.(clamp01(strong), clamp01(weak), ms, curve, trigger); };
  const hush = () => { if (buzzing) { buzzing = false; G.input?.stopRumble?.(); } };

  /** 1 = right here, 0 = too far away to feel. */
  const near = (pos, full, none) => {
    const p = G.player?.pos;
    return !p || !pos ? 1 : 1 - clamp01((Math.hypot(pos.x - p.x, pos.z - p.z) - full) / (none - full));
  };

  // ---------------------------------------------------------------- short: one event, one touch
  const on = {
    'boss:hurt': (e) => {
      const iron = e.part === 'crozier', big = e.heavy || e.crit;
      if (e.crit) feel(1, 0.85, 320, 1.1, 0.8);
      else if (iron) feel(0.18, big ? 0.85 : 0.6, 75, 2.4);                    // hard and short: iron
      else feel(big ? 0.62 : 0.32, big ? 0.35 : 0.22, big ? 170 : 105, 1.4);    // dull and deep: cloth and what is under it
    },
    'player:swing': (e) => { if (e.heavy) feel(0.16 + 0.24 * (e.charge || 0), 0.22, 90, 1.6, 0.35); },
    'player:charged': () => feel(0.1, 0.75, 55, 2.2, 1),
    'player:deflect': (e) => feel(0.5 + (e.heavy ? 0.3 : 0), 1, 95 + Math.min(4, e.chain || 0) * 12, 2.6),
    'player:perfect': () => feel(0.75, 1, 240, 2),
    'player:dodge': () => feel(0, 0.3, 70, 1.6),
    'player:graze': () => feel(0, 0.22, 60, 1.6),
    'player:hurt': (e) => { const k = clamp01((e.dmg || 20) / 45); feel(0.62 + 0.38 * k, 0.45 + 0.25 * k, 200 + 190 * k, 1.4); muteSwell = 0.35; },
    'player:land': () => feel(0.55, 0.2, 130, 1.8),
    'player:exhausted': () => feel(0, 0.3, 60, 1),
    'player:noflask': () => feel(0, 0.3, 60, 1),
    'player:heal': () => feel(0.04, 0.24, 440, 0.8),
    'player:death': () => feel(1, 0.4, 1100, 1),
    'boss:step': (e) => { const k = near(e.pos, 3, 16) * (e.weight || 1); if (k > 0.06) feel(0.24 * k, 0, 95, 1.3); },
    'boss:staff': (e) => { const k = near(e.pos, 2.5, 11); if (k > 0.1) feel(0.07 * k, 0.14 * k, 45, 2); },
    'boss:tell': (e) => {
      const k = near(e.pos, 6, 15); if (k < 0.1) return;
      if (e.kind === 'gold') feel(0, 0.62 * k, 50, 2.4); else feel(0.4 * k, 0.08, 105, 1.5);
    },
    'fx:heartbeat': (e) => { const s = clamp01(e.strength ?? 0.5); feel((e.beat ? 0.13 : 0.22) + (e.beat ? 0.14 : 0.24) * s, 0.03, e.beat ? 70 : 85, 1.6); },
    'player:block': (e) => feel(e.heavy ? 0.62 : 0.4, 0.3, e.heavy ? 170 : 110, 1.6),
    'player:guardbreak': () => feel(1, 0.75, 340, 1.3),
    'player:tech': () => feel(0.18, 0.4, 80, 1.8),
    'fence:hit': (e) => { if (e.by === 'player') { if (e.what === 'iron') feel(0.16, 0.8, 95, 2.2); else feel(0.42, 0.4, 110, 1.8); } },   // steel on the edge of the arena
    'bell:rung': (e) => { if (e.by === 'player') feel(0.35, 0.85, 480, 0.8); else { const k = near(e.pos, 4, 18); if (k > 0.1) feel(0.3 * k, 0.2 * k, 300, 1); } },   // the blade goes on humming
    'boss:roar': (e) => { const k = near(e.pos, 8, 30); feel(0.45 * k, 0.6 * k, 900, 0.8); },
    'boss:stagger': () => feel(0.85, 0.7, 330, 1.5),
    'boss:phase': () => feel(0.6, 0.8, 1400, 0.7),
    'boss:death': () => feel(1, 0.7, 700, 1.2),
    impact: (e) => { const k = near(e.pos, 2.5, 18) * clamp01(e.power ?? 0.6); if (k > 0.05) feel(k, 0.55 * k, 180 + 260 * k, 1.6); },
    break: (e) => { const k = near(e.pos, 1.5, 7); if (k > 0.1) feel(0.4 * k, 0.55 * k, 90, 1.7); },
  };
  for (const name of Object.keys(on)) G.bus.on(name, (e) => { if (G.state !== 'title' && !G.paused) on[name](e || {}); });

  // ---------------------------------------------------------------- long: as long as it lasts
  /** 0..1: how close the next blow is, if it can reach the player at all. */
  function dread() {
    const b = G.boss, m = b?.move, p = G.player;
    if (!m || !m.hits || !p?.pos || !b.pos) return 0;
    let next = -1, reach = 5;
    for (let i = 0; i < m.hits.length; i++) { const h = m.hits[i]; if (h.t0 > m.t) { next = h.t0 - m.t; reach = h.reach ?? h.len ?? h.r ?? 5; break; } }
    if (next < QUIET || next > SWELL) return 0;
    const d = Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z), far = Math.max(4.5, Math.min(reach, 12)) + 2.5;
    if (d > far) return 0;
    const k = 1 - (next - QUIET) / (SWELL - QUIET);
    return k * k * (d > far - 1.5 ? 0.6 : 1);
  }

  return {
    update() {
      const p = G.player, dt = G.rdt || 0;
      if (!p || G.paused || G.input?.device !== 'pad') return hush();
      if (G.state !== 'fight') return;

      if (muteSwell > 0) muteSwell -= dt;
      sinceSent += dt;
      if (sinceSent >= EVERY) {
        sinceSent = 0;
        const d = muteSwell > 0 ? 0 : dread();
        if (d > 0.04) feel(0.05 + 0.16 * d, 0.34 * d, 80, 0.6);
        if (p.state === 'charge') { const c = clamp01(p.charge || 0); feel(0.22 * c * c, 0.08 + 0.34 * c, 80, 0.6, 0.15 + 0.5 * c); }
        else if (p.state === 'grabbed') feel(0.42 + 0.2 * Math.sin(G.rtime * 9), 0.25 + 0.4 * (p.struggle || 0), 80, 0.6);
      }

    },
    reset() { sinceSent = 0; muteSwell = 0; hush(); },
    state(now) { if (now === 'title') hush(); },
  };
}
