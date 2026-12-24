// How the mix breathes with the fight: what steps back when something important happens, plus breaking things, his list, and menus.
// The bodies speak for themselves elsewhere: player_live.js (player:*), boss_live.js (boss:*, impact), voice.js (words, grunts), ambience_live.js.
export default function wireEvents(G, A) {
  const on = (n, f) => G.bus.on(n, f), play = A.play; let low = false, lastMove = -9;
  const duck = (dB, hold, rel = .6, amb = dB - 4) => { A.duck('music', dB, .008, hold, rel); A.duck('ambience', amb, .008, hold, rel + .2); };

  // the louder the moment, the more room it gets
  on('player:deflect', () => duck(-3.5, .09, .45));
  on('player:perfect', () => duck(-8, .3, .8, -16));
  on('boss:hurt', (e) => { if (e.crit) duck(-7, .22, .7); else if (e.heavy) duck(-3, .08, .4); });
  on('boss:stagger', () => duck(-8, .5, 1));
  // The warning decides whether you live: for a third of a second it has the night to itself, and nothing small may jingle over it.
  on('boss:tell', () => { duck(-5, .3, .35, -9); A.hush(.42); });
  on('player:hurt', (e) => { const big = (e.dmg || 0) > 28; duck(big ? -9 : -5, big ? .25 : .12, .8); if (big) A.muffle(low ? .5 : .55, low ? 0 : .45); });
  on('impact', (e) => { if ((e.power ?? .5) > .7) duck(-5, .12, .5); });
  on('boss:phase', () => duck(-6, .6, 1.4));

  // things that break make their own noise (breakables.js, lamps.js); one of them close to you also makes the music flinch
  on('break', (e) => { const p = G.player?.pos; if (p && e.pos && (p.x - e.pos.x) ** 2 + (p.z - e.pos.z) ** 2 < 25) A.duck('music', -2.5, .005, .06, .35); });

  // menus
  on('ui:move', () => { if (performance.now() - lastMove > 40) { lastMove = performance.now(); play('ui.move', { gap: .02 }); } });
  for (const k of ['ok', 'back', 'tab', 'slider', 'toggle', 'deny', 'start', 'pause', 'resume', 'practice']) on('ui:' + k, () => play('ui.' + k, { gap: .03 }));

  return {
    update() {
      // close to death the world moves a little further away (the heartbeat itself: player_live.js)
      const p = G.player; if (!p) return; const now = G.state === 'fight' && p.hp > 0 && p.hp / (p.maxHp || 1) < .3;
      if (now !== low) { low = now; A.muffle(low ? .2 : 0); }
    },
    reset() { low = false; },
    state(now) { if (now === 'dead') { A.muffle(.6, 2.2); A.duck('ambience', -6, .05, 1.2, 1.5); } },
  };
}
