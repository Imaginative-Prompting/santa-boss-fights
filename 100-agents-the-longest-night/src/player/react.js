// @module key=knightReact order=33
// The knight is part of the place he stands in: his knees take up the shock of a blow that lands near him, he pulls his head in
// when iron passes close over him, and he leans against the wind. All of it is added to the walk (locomotion.js), nothing interrupts.
export default function create(G) {
  const away = [0, 0, 0];
  const ready = () => { const p = G.player; return p?.gait && p.pos && p.state !== 'dead' ? p : null; };

  G.bus.on('impact', (e) => {
    const p = ready(); if (!p || !e?.pos) return;
    const dx = p.pos.x - e.pos.x, dz = p.pos.z - e.pos.z, d = Math.hypot(dx, dz), r = e.r || 2;
    const near = 1 - Math.min(1, Math.max(0, d - r) / 9), k = near * near * Math.min(1, e.power ?? 0.5);
    if (!(k > 0.08)) return;
    p.gait.jolt?.(k);
    if (k > 0.4 && p.state === 'idle' && d > 0.2) { away[0] = dx / d; away[2] = dz / d; p.anim?.flinch?.(away, k * 0.35); }
  });
  G.bus.on('player:graze', () => ready()?.gait.duck?.(1));

  return {
    fixed() { const w = G.wind, p = ready(); if (w && p && Number.isFinite(w.x)) p.gait.wind?.(w.x, w.z); },
  };
}
