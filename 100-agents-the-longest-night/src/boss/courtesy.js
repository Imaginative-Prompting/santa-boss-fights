// @module key=courtesy order=36
// The bow. Before the first blow you may lower your blade to him (interact). Nobody has in a very long time.
//   he returns it        slowly, the staff planted, his neck bare; it goes on the list as nice, and then he waits:
//                        the first blow is yours
//   you hit him then     the best free hit of the fight. "I bent my neck to you." It is written down, and he keeps it
//                        across your deaths: bow again and he uses the moment
//   you bow all the same twice, and do not strike: he lets it go, and says so
// Bus: bow:knight, bow:returned {first}, bow:broken {pos}, bow:refused, bow:forgiven
// G.courtesy.open is true while the button means "bow"
import { TUNING } from '../tuning.js';
import { line } from '../text.js';

const T = {
  window: 14,          // s after the start of the fight in which a bow is still a greeting and not a mistake
  minDist: 3.2,        // m; closer than this he takes it for a trick
  seen: 0.5,           // s into your bow until he understands
  wait: 6,             // s he leaves you the first blow
  crit: 150,           // what a blow costs him with his neck bare
  forgive: 2,          // bows it takes
  ...(TUNING.courtesy || {}),
};
const STORE = 'tln.bow';

export const LINES = {
  first: { text: 'You bow. … Then we shall do this properly.', voice: 'calm', dur: 3.4 },
  again: { text: 'Again, then. Properly.', voice: 'calm', dur: 2.2 },
  often: { text: 'You never forget. I have written that down too.', voice: 'warm', dur: 3.2 },
  yours: { text: 'The first blow is yours.', voice: 'calm', dur: 2.0 },
  broken: { text: 'I bent my neck to you.', voice: 'stern', dur: 2.4 },
  refused: { text: 'No. I bent my neck to you once.', voice: 'stern', dur: 2.6 },
  forgiven: { text: 'Twice you have lowered your blade to me. … Very well.', voice: 'warm', dur: 3.8 },
};
const HABITS = {
  courtesy: { text: 'Bowed first.', good: true, tags: [] },
  treacherybow: { text: 'Struck me while I bowed.', good: false, tags: ['gapclose'] },
};

export default function create(G) {
  let memory = { broken: false, bows: 0, sorry: 0 };
  try { Object.assign(memory, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { /* private window */ }
  const save = () => { try { localStorage.setItem(STORE, JSON.stringify(memory)); } catch { /* private window */ } };

  // none → knight (you bow, he has not reacted) → his (he bows) → waiting (first blow is yours) → none
  let stage = 'none', t = 0, fightT = 0, used = false, blood = false, bowing = false, spoke = false, noted = false, prompted = false, hint = null;
  const go = (s) => { stage = s; t = 0; };
  const say = (key) => {
    let l = null;
    try { l = key === 'broken' ? line('saluteBetrayed') : key === 'first' || key === 'again' ? line('salute', { n: memory.bows + 1, attempt: G.attempt }) : null; } catch { /* his own words then */ }
    if (!l?.text) l = LINES[key];
    if (l) G.bus.emit('boss:say', { ...l, key: 'bow_' + key });
  };
  const dist = () => { const p = G.player, b = G.boss; return p?.pos && b?.pos ? Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) : 0; };
  function note(key) {
    const book = G.list?.HABITS;
    if (book && !book[key]) book[key] = HABITS[key];
    try { G.list?.note?.(key); } catch (e) { G.report?.('courtesy note', e); }
  }

  const api = {
    LINES, memory,
    get stage() { return stage; },
    /** True while the interact button means "bow". */
    get open() { return G.state === 'fight' && !used && !blood && fightT < T.window && !!G.boss && !G.boss.dead && G.boss.phase !== 2; },
    bow,
  };

  /* ---------------------------------------------------------- you */
  /** clip: 'bow' starts from the lowered blade, 'salute' from the raised one. */
  function bow(clip, dur = 2.1) {
    const p = G.player;
    if (typeof clip !== 'string') clip = p?.locked && p.rig?.has?.('salute') !== false ? 'salute' : 'bow';
    if (!api.open || !p || p.state !== 'idle' || p.control === false || dist() < T.minDist) return false;
    if (!p.busy?.(clip, dur)) return false;              // any other press ends it: he may not have agreed to this
    used = true; bowing = true; spoke = noted = held = false;
    hint?.close?.(true); hint = null;
    G.audio?.play?.('player.cloth', { pos: p.pos, gain: 0.7 });
    G.bus.emit('bow:knight', { pos: p.pos });
    go('knight');
    if (free()) hold();                                  // he stops in his tracks, whatever he was about to do
    return true;
  }
  function knight(dt) {
    const p = G.player;
    if (p.state !== 'busy') { bowing = false; return; }
    const b = G.boss;
    if (b?.pos) { const to = Math.atan2(b.pos.x - p.pos.x, b.pos.z - p.pos.z); let d = (to - p.yaw) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; p.yaw += d * Math.min(1, dt * 7); }
  }

  /* ---------------------------------------------------------- him */
  const loco = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0, yawRate: 0, speed: 0, phase: 1, dt: 1 / 60, tick: 0, mood: 0 };
  const eyes = [0, 1.5, 0];
  let alive = -9;                                        // last time he really listened to this file
  const director = {
    update(dt) {
      const b = G.boss, p = G.player; alive = G.time;
      eyes[0] = p.pos.x; eyes[2] = p.pos.z; b.rig?.lookAt?.(eyes);
      const to = Math.atan2(p.pos.x - b.pos.x, p.pos.z - b.pos.z);
      if (stage === 'his') {
        if (t < 1.1) b.turnTo?.(to, 1.4, dt);
        if (!spoke && t > 0.7) { spoke = true; say(memory.broken ? 'forgiven' : memory.bows === 0 ? 'first' : memory.bows < 4 ? 'again' : 'often'); }
        if (!noted && t > 2.1) { noted = true; honoured(); }
        if (t >= 3.6) { go('waiting'); b.play('loco', { fade: 0.35, loop: true }); if (dist() > 4) say('yours'); }
        return;
      }
      const y0 = b.yaw; b.turnTo?.(to, 1.6, dt);
      loco.x = b.pos.x; loco.z = b.pos.z; loco.yaw = b.yaw; loco.dt = dt; loco.tick++; loco.phase = b.phase; loco.yawRate = (b.yaw - y0) / Math.max(dt, 1e-4);
      b.rig?.setLoco?.(loco);
      if (t > T.wait) finish(0.25);
    },
    onLost() { if (stage !== 'none') go('none'); },
  };
  function honoured() {
    const first = memory.bows === 0;
    if (memory.broken) { memory.broken = false; memory.sorry = 0; G.bus.emit('bow:forgiven', {}); G.list?.strike?.('treacherybow'); }
    memory.bows++; save(); note('courtesy');
    G.bus.emit('bow:returned', { first });
  }
  const mine = () => G.boss?.taken && G.time - alive < 0.2;   // a bell or a scene may have called him away meanwhile
  function finish(wait) { if (stage === 'none') return; const m = mine(); go('none'); if (m) G.boss.release(wait); }

  const free = () => { const b = G.boss; return !!b && !b.dead && !b.move && !b.staggered && !b.asleep && !b.taken && !b.hidden; };
  let held = false;
  function hold() { held = true; G.boss.takeOver(director); G.boss.play('loco', { fade: 0.25, loop: true }); }
  function answer() {
    const b = G.boss;
    if (!b || b.dead) return go('none');
    if (!held) { if (t > 2.4) go('none'); else if (free()) hold(); return; }   // he was already swinging: he finishes that first
    if (t > 0.1 && !mine()) return go('none');           // something else has his attention
    if (t < T.seen) return;
    if (memory.broken && ++memory.sorry < T.forgive) {
      save(); say('refused'); go('none'); G.bus.emit('bow:refused', {}); b.release?.(0.05);
      for (const id of dist() > 7 ? ['cz_javelin', 'cz_slam'] : ['cz_sweep2', 'cz_slam']) if (b.force?.(id)) return;
      return;
    }
    go('his'); b.play('bow_return', { fade: 0.35 });
    G.wind?.hush?.(3.4);
    G.cam?.focus?.({ dist: -0.8, fov: -5, dur: 3.3, in: 0.7, out: 0.9 });
  }

  G.bus.on('boss:hurt', (e) => {
    blood = true;
    if (stage === 'waiting') { finish(0.5); return; }                   // that is what he waited for
    if (stage !== 'his' || e?.id === 'betrayal' || e?.kind === 'betrayal') return;
    const b = G.boss, deep = t > 1.2 && t < 3.1;
    memory.broken = true; memory.sorry = 0; save(); go('none');
    note('treacherybow'); say('broken');
    G.bus.emit('bow:broken', { pos: e?.pos, deep });
    if (deep) G.after(0.05, () => { G.combat?.hitBoss?.({ id: 'betrayal', kind: 'betrayal', dmg: T.crit, posture: 0, pos: e?.pos, heavy: true, crit: true }); });
    b.play('hurt_front', { fade: 0.06 });
    b.release(deep ? 1.1 : 0.7);
    G.after(deep ? 1.4 : 0.95, () => { if (G.state === 'fight' && !b.move && !b.staggered && !b.asleep) for (const id of ['cz_slam', 'cz_sweep2', 'cz_back2']) if (b.force?.(id)) break; });
  });
  // the other way in: you raise your blade to him from afar, standing still. A short raise greets; holding it up stays a guard.
  let raised = -9;
  G.bus.on('player:guard', (e) => {
    if (e?.up) { raised = G.time; return; }
    if (G.time - raised < 0.32 && api.open && stage === 'none' && fightT > 0.3 && dist() > 7.5 && !G.boss.move && (G.player.wish?.mag || 0) < 0.15) G.after(0, () => bow('salute'));
  });
  G.bus.on('player:hurt', () => { blood = true; if (stage === 'waiting' || stage === 'his') finish(0.3); });

  Object.assign(api, {
    fixed(dt) {
      if (G.state !== 'fight') return;
      t += dt; fightT += dt;
      if (stage === 'none' && !used) {
        if (fightT > 0.7 && G.input?.pressed?.('interact') && api.open) bow();   // not the press that ended the death screen
        // told in the first seconds of a fight, until you have done it once
        if (!prompted && !G.practice && fightT > 1.1 && api.open && !memory.bows && G.attempt <= 4) { prompted = true; hint = G.tutorial?.prompt?.('interact', 'Bow to him', { time: 5, live: () => api.open, rank: 2 }) || null; }
      }
      if (bowing) knight(dt);
      if (stage === 'knight') answer();
      else if (stage !== 'none' && t > 0.3 && !mine()) go('none');
    },
    reset() {
      stage = 'none'; t = fightT = 0; held = false; used = blood = bowing = spoke = noted = prompted = false; hint = null;
    },
    state(now) { if (now !== 'fight') { bowing = false; if (stage !== 'none') finish(0.4); } else fightT = 0; },
  });
  return api;
}
