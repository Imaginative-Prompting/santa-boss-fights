// @module key=titleBreath order=66
// The title screen breathes with its music. While the hand winds the box only the lower boughs burn; every note of the motif
// lights one more ring of candles, the star on the last one; when the spring runs down they go out note by note, and so on.
const LIGHT = [[6, .46], [7, .53], [8, .6], [9, .67], [10, .74], [12, .81], [13, .88], [14, .95], [15, 1.08]];           // beat, height
const FADE = [[90, .94], [91.05, .86], [92.2, .78], [93.45, .7], [94.85, .62], [97.85, .54], [99.55, .46], [101.35, .38]];
const LOW = 0.38;                        // his halo: this much always burns behind him

export default function create(G) {
  let h = 1, on = false, beat = -1, still = 0;

  function goal(b) {
    if (b < LIGHT[0][0]) return LOW;
    let v = LOW; for (const [t, k] of LIGHT) if (b >= t) v = k;
    for (const [t, k] of FADE) if (b >= t) v = k;
    return v;
  }
  // a new night resets the tree by itself; only while the title stays does it have to be lit again from here
  function leave() { if (!on) return; on = false; h = 1; if (G.state === 'title') G.tree?.setLit?.(1.2); }

  return {
    get level() { return on ? h : 1; },
    state(now) { if (now !== 'title') leave(); },
    update(dt) {
      if (G.state !== 'title' || !G.tree?.setLit) return leave();
      const n = G.music?.now?.(), r = Math.min(0.1, G.rdt || dt || 0.016);
      // no sound yet (nothing pressed, or only a controller so far): the tree simply burns
      still = n && n.section === 'title' && n.beat !== beat ? 0 : still + r; beat = n ? n.beat : -1;
      const quiet = !n || n.section !== 'title' || still > 0.5;
      if (quiet && !on) return;
      const g = quiet ? 1.2 : goal(n.beat);
      if (!on) { on = true; h = n && n.beat < 1.5 ? LOW : 1; }
      h += (g - h) * (1 - Math.exp(-r * (g > h ? 5 : n && n.beat < 6 ? 2.2 : 3.4)));     // a ring catches fast, dies slowly
      G.tree.setLit(h);
      if (quiet && h > 1.1) leave();
    },
  };
}
