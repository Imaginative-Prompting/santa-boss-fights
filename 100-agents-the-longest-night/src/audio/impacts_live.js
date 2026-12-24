// @module key=impactSound order=57
// Things that break off him: the point of his crozier, his beard. And his song: every deflect in a row rings the next note of
// his own theme (deflect0..8 in sfx/impacts.js, the bells under them in music.js). At the fifth he knows the tune; the ninth ends it.
// If he hits you in the middle of it, the note that would have come next goes flat and dies.
import * as words from '../text.js';

const SAYS = { songStart: 'That tune. Do not finish it.', songEnd: 'My mother sang that. You played it with a sword.' };
const LOST = ['Wrong note.', 'You lost the tune.', 'From the beginning.', 'Everybody stops there.'];
const THEME = [0, 7, 8, 5, 7, 3, 2, -1, 0];       // half tones above D, as in sfx/impacts.js

export default function create(G) {
  const play = (name, o) => { try { return G.audio?.play?.(name, o); } catch { return null; } };
  const on = (n, f) => G.bus.on(n, (e) => f(e || {}));
  const spot = (p) => (p ? { x: p.x, y: p.y || 0, z: p.z } : undefined);
  let cutAt = -9, knows = false, tune = 0, lost = 0;

  on('crozier:broken', (e) => { play('crookSnap', { pos: spot(e.pos) || G.boss?.pos, near: 13 }); G.audio?.duck?.('music', -8, 0.01, 0.35, 1); });
  // a few hairs whisper, a whole lock tears
  on('beard:cut', (e) => { if (G.time - cutAt < 0.12) return; cutAt = G.time; const n = Math.min(1, (e.n || 1) / 14); play('beardCut', { pos: spot(e.pos) || G.boss?.headPoint, near: 9, gain: 0.45 + 0.75 * n, rate: 1.12 - 0.22 * n }); });

  function say(key, after, own) {
    G.after?.(after, () => {
      const b = G.boss; if (G.state !== 'fight' || !b || b.dead || b.hp <= 0) return;
      if (own && (G.player?.hp ?? 1) <= 0) return;          // the death screen has the word
      let l = null; try { l = own ? null : words.line?.(key, { n: 1, phase: b.phase || 1 }); } catch { /* no words of its own yet */ }
      G.bus.emit('boss:say', l?.text ? l : { key, text: own || SAYS[key], voice: key === 'songEnd' ? 'frail' : 'calm' });
    });
  }
  function broken() {
    const at = tune % 9; tune = 0; if (at < 3) return;
    play('songBreak', { exact: true, rate: 2 ** (THEME[at] / 12), delay: 0.14 });
    if (at >= 5) say('songBroken', 1, LOST[Math.min(lost++, LOST.length - 1)]);
  }
  on('player:hurt', (e) => { if ((e.dmg || 0) > 0) broken(); }); on('player:guardbreak', broken);
  on('player:deflect', (e) => {
    tune = e.chain || 0;
    if (e.chain === 5 && !knows) { knows = true; say('songStart', 0.4); }
    if (!(e.chain > 0) || e.chain % 9) return;
    try { G.list?.note?.('hisSong'); } catch { /* the list can do without it */ }
    try { const p = G.player?.pos; if (p) G.snow?.pulse?.(p.x, p.z, 'gold', 27, 2.4, 1.2); G.sky?.flare?.(1, 'gold'); } catch { /* only light */ }
    say('songEnd', 1.1);
  });

  return { reset() { cutAt = -9; knows = false; tune = 0; } };
}
