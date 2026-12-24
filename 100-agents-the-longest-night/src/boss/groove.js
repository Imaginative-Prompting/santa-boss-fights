// He fights to the music. When the brain has chosen a blow, it asks here how long to wait so that the blow LANDS on a beat.
// Only the start moves (at most `max` seconds, and he was looking for an opening anyway): the wind-up you learn never changes.
const ACCENT = { p1: [0, 1.5], p2: [0, 1.5, 3] };      // strong places in a bar, in quarter notes: 6/8 and 3+3+2

/** @returns seconds to wait before starting something whose first hit comes `sec` seconds after its start */
export function beatWait(G, sec, max = 0.32) {
  try {
    const M = G.music, A = G.audio, ctx = A?.ctx;
    if (!ctx || ctx.state !== 'running' || (G.speed ?? 1) !== 1 || !(sec > 0)) return 0;
    const n = M?.now?.(), acc = ACCENT[n?.section];
    if (!acc) return 0;
    const len = n.section === 'p1' ? 3 : 4, q = 0.4;       // both pieces: 150 quarters a minute
    const land = n.beat + sec / q;                     // where the hit would fall, in quarters
    let best = Infinity;
    for (let bar = Math.floor(land / len); bar <= Math.floor(land / len) + 1; bar++) for (const a of acc) { const w = (bar * len + a - land) * q; if (w >= -0.012 && w < best) best = w; }
    if (best <= max) return Math.max(0, best);
    const e = (Math.ceil(land * 2 - 0.03) / 2 - land) * q;      // no strong beat near: the next eighth will do (0.2 s at most)
    return Math.max(0, Math.min(e, max));
  } catch { return 0; }
}
