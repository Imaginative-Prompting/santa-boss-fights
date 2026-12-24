// THE READING. Once, when there is almost nothing left of him: he stops, unrolls the list and reads YOUR worst habits aloud.
// After every line comes the attack that punishes exactly that habit. Then the paper burns and he goes down on one knee.
// A clean list gives him nothing to read, and he does not know what to do with that.
// He can be hurt all the time. Break his stance while he reads and he never gets to the end.
import { G } from '../../core/game.js';

let words = null;
import('../../text.js').then((m) => { words = m; }, () => {});

const PLAIN = {
  open: 'Let me see what the year has to say of you.',
  panicroll: 'Rolls, when nothing is there.',
  healface: 'Drinks, while I am speaking.',
  backhug: 'Stands where I cannot see. I always see.',
  runaway: 'Runs. So did the others.',
  greed: 'Takes one more. Always one more.',
  rollleft: 'Goes left. Always left.',
  rollright: 'Goes right. Always right.',
  rollback: 'Steps back. And back. And back.',
  turtle: 'Hides behind a blade.',
  clean: 'There is nothing here. There is nothing written here.',
  end: 'And one name more. That one I cannot read.',
};
const say = (key) => words?.READING_LINES?.[key] || PLAIN[key] || PLAIN.open;

// habit -> what he does about it, first one that exists
const ANSWER = {
  panicroll: ['cz_slam', 'p2_slam_late', 'chimney_dive'],       // flinch again and he holds the blow until you are done
  healface: ['soot_step', 'cz_javelin'],
  backhug: ['p2_spin', 'cz_spin', 'sk_whirl'],
  runaway: ['p2_gore', 'cz_javelin'],
  greed: ['bd_shoulder'],
  rollleft: ['cz_back2', 'p2_triple'],
  rollright: ['cz_sweep2', 'p2_triple'],
  rollback: ['p2_leap', 'cz_javelin'],
  turtle: ['grab', 'cz_slam'],
  guess: ['soot_step', 'cz_sweep2'],
  treachery: ['cz_slam', 'p2_slam_late'],
  leaving: ['p2_hook', 'p2_leap', 'cz_javelin'],
  clean: [],        // nothing to punish. He does not raise his hand again until the paper is ash
};

// standing too far for the right answer? then the one that gets to you
const FAR = ['p2_leap', 'cz_javelin', 'soot_step'];
function answer(c, key) {
  const rows = new Map((c.boss.moves?.() || []).map((m) => [m.id, m]));
  const can = (id) => { const r = rows.get(id); try { return !!r && !(r.start?.when && !r.start.when(c)); } catch { return false; } };   // a broken crook hooks nobody
  const all = (ANSWER[key] || []).filter(can);
  if (!all.length) return null;
  const reaches = (id) => { const r = rows.get(id).start?.range; return !r || (c.dist >= r[0] - 0.8 && c.dist <= r[1] + 1); };
  return all.find(reaches) || FAR.find((id) => can(id) && reaches(id)) || all[0];
}

// what is being read right now; the paper in his hand and the parchment on the screen look at this
export const reading = { on: false, lines: [], i: -1, k: 0, burn: 0 };
if (typeof G.bus?.on === 'function') {
  const stop = (e) => { if (reading.on && e !== false) G.bus.emit('reading:end', { cut: true }); reading.on = false; reading.lines = []; reading.i = -1; reading.k = 0; reading.burn = 0; };
  G.bus.on('boss:stagger', stop); G.bus.on('boss:death', stop);
  G.bus.on('reset', () => stop(false));       // a new night: everybody has just cleared his own things, there is nothing to announce
}

/** Something called him away in the middle of it (a bell, a trap): when he has nothing else to do he goes on where he stopped. */
let idle = 0;
export function resume(dt) {
  const b = G.boss;
  if (!reading.on || !b || b.move || b.taken || b.staggered || b.asleep || b.dead || G.state !== 'fight') { idle = 0; return; }
  if ((idle += dt) < 0.3) return;
  idle = 0;
  const rest = [];
  for (const l of reading.lines.slice(reading.i + 1)) { rest.push('p2_read_line'); if (l.move) rest.push(l.move); }
  b.queue?.([...rest, 'p2_read_end']);
}

function worst(c) {
  let all = [];
  try { all = (c.list?.entries?.() || G.list?.entries?.() || []); } catch { /* no list, nothing to read */ }
  return all.filter((e) => !e.good && !e.struck && ANSWER[e.key])
    .sort((a, b) => (b.count || 0) - (a.count || 0) || (b.level || 0) - (a.level || 0)).slice(0, 3);
}
const LIT = 0.65; let lit = false;
function speak(key, voice = 'stern', dur = 2.4) { G.bus?.emit('boss:say', { text: say(key), voice, dur, key: 'read_' + key }); }

export default [
  {
    id: 'p2_reading', name: 'The Reading', dur: 3.0, windup: 3.0, hits: [], root: [],
    track: [{ t0: 0, t1: 3.0, rate: 110 }],
    start: { phase: [2, 2], range: [0, 40], arc: 180, weight: 0.001, cooldown: 9999, setpiece: 0.13 },
    tags: ['set'], open: [0.2, 3.0],
    on: {
      start(c) {
        const lines = worst(c);
        reading.on = true; reading.i = -1; reading.k = 0; reading.burn = 0;
        reading.lines = (lines.length ? lines : [{ key: 'clean', count: 0 }]).map((e) => ({ key: e.key, text: say(e.key), n: e.count || 0, move: answer(c, e.key) }));
        const run = [];
        for (const l of reading.lines) { run.push('p2_read_line'); if (l.move) run.push(l.move); }
        run.push('p2_read_end');
        c.boss.queue?.(run);
        G.bus?.emit('reading:start', { lines: reading.lines, clean: !lines.length });
        speak('open', 'calm', 2.8);
      },
      update(c, t) { reading.k = t < 1.15 ? 0 : t < 1.7 ? 0.14 : Math.min(1, 0.14 + (t - 1.7) / 0.7); },
    },
  },
  {
    id: 'p2_read_line', name: 'The Reading', dur: 1.7, windup: 1.7, hits: [], root: [],
    track: [{ t0: 0, t1: 1.6, rate: 150 }],
    start: { phase: [2, 2], range: [0, 40], arc: 180, weight: 0, cooldown: 0 },
    tags: ['set'], open: [0.1, 1.3],
    on: {
      start(c) {
        reading.i++;
        const l = reading.lines[reading.i];
        if (!l) return;
        l.move = answer(c, l.key);                         // where do you stand NOW?
        const rest = l.move ? [l.move] : [];
        for (const m of reading.lines.slice(reading.i + 1)) { rest.push('p2_read_line'); if (m.move) rest.push(m.move); }
        c.boss.queue?.([...rest, 'p2_read_end']);
        G.bus?.emit('reading:line', { i: reading.i, n: reading.lines.length, key: l.key, text: l.text, moveId: l.move });
        speak(l.key, l.key === 'clean' ? 'frail' : 'stern', 2.2);
      },
    },
  },
  {
    // the paper burns from below, he sinks down on the crozier. This is the end, take it.
    id: 'p2_read_end', name: 'The Last Name', dur: 5.2, windup: 5.2, hits: [], root: [],
    track: [], start: { phase: [2, 2], range: [0, 40], arc: 180, weight: 0, cooldown: 0 },
    tags: ['set'], open: [0.6, 4.6],
    on: {
      start() { lit = false; speak('end', 'frail', 3.2); },
      update(c, t) {
        // he holds it up whole once more; then it catches fire from below, and is gone when his hand falls open
        if (t >= LIT && !lit) { lit = true; G.bus?.emit('reading:burn', {}); }
        reading.burn = Math.min(1, Math.max(0, (t - LIT) / 1.35));
      },
      end(c, interrupted) {
        if (!reading.on) return;                           // his stance broke: that has been said already
        reading.on = false; reading.k = 0; G.bus?.emit('reading:end', { cut: !!interrupted });
      },
    },
  },
];
