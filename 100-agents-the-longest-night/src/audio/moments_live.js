// @module key=momentSound order=56
// Single moments that belong to nobody's body: the candle on the title, being spared in practice,
// the list being read aloud, the sack giving way. (Blows, steps, voices, weather and music live in their own files.)
export default function create(G) {
  const last = new Map();
  const play = (name, o, gap = 0) => {
    if (gap) { const t = G.rtime ?? performance.now() / 1000; if (t - (last.get(name) ?? -99) < gap) return; last.set(name, t); }
    try { G.audio?.play?.(name, o); } catch { /* a missing sound never matters more than the fight */ }
  };
  const on = (n, f) => G.bus.on(n, (e) => f(e || {}));
  const near = () => G.boss?.pos;

  on('title:ignite', () => play('title.ignite'));
  on('title:leave', () => play('title.blowout'));
  on('title:out', () => play('title.blowout', { from: 0.34, fade: 0.03, gain: 0.85 }));      // you waved it out: no slow breath first, it is gone at once
  on('title:gust', (e) => play('title.snow', { gain: 0.3 + 0.7 * Math.min(1, e.power ?? 0.5) }, 0.2));

  on('practice:saved', () => play('ui.practice', { gain: 0.8 }, 1.2));
  on('tutorial:crossed', () => play('quill.strike', { gain: 0.6 }));

  // he reads your worst habits aloud, one after the other, then the parchment burns in his hand
  on('reading:line', () => play('list.naughty', { gain: 0.9 }));
  on('reading:burn', () => play('letter.burn', { pos: near(), bus: 'world', send: 0.35 }));

  // the sack tears, and spills what is in it
  // Each cut from outside sounds deeper and wider than the one before: you can hear how much the cloth will still take. The one that
  // opens it leaves the word to the big rip. (Inside the sack, and on the way out of it, boss/moves/grab.js makes its own noise.)
  on('sack:cut', (e) => { const n = e.wounds || 1; if (e.pos && n < 3) play('sack.rip', { pos: e.pos, gain: 0.35 + 0.15 * n, rate: 1.55 - 0.2 * n }, 0.12); });
  on('sack:torn', (e) => { if (e.by !== 'escape') play('sack.rip', { pos: e.pos }); });
  on('sack:spill', (e) => play('debrisTick', { pos: e.pos, gain: 0.7, rate: 0.8 }, 0.09));

  return { reset() { last.clear(); } };
}
