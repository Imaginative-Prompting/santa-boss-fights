// THE LONGEST NIGHT - everything Saint Nicholas can do, in one table. Pure data in, pure data out (no THREE, no DOM here).
// Every kind of attack has its own file in ./moves/ (default export = array of moves). This file only gathers them:
// a file that is missing or broken is left out and never takes the others down with it.
//
// ONE MOVE  { id, name, clip, dur, windup,
//             hits:  [{ t0, t1, shape, r?, dmg, posture, weight, parry, block, dodge }],
//             root:  [{ t0, t1, fwd }]   metres he walks in that time      track: [{ t0, t1, rate }]  deg/s he turns after you
//             start: { phase:[from,to], range:[min,max], arc, weight, cooldown }
//             tags, chain, branch, armor:[t0,t1], open:[t0,t1], on:{ start, update, hit, end } }
// Times count from the first frame of the move and are the same in the clip of the same name.
import { applyMoveTuning } from '../tuning.js';

const FILES = ['crozier', 'sack', 'grab', 'gifts', 'body', 'p2combos', 'soot', 'sleigh', 'hearth', 'reading'];

export const MOVES = {};
export const MOVE_LIST = [];
export const MISSING = [];   // files that did not load, with the reason

const found = await Promise.all(FILES.map((f) => import(`./moves/${f}.js`).then(
  (m) => ({ f, list: m.default }),
  (err) => { MISSING.push([f, String(err?.message || err)]); return null; },
)));

const HIT = { posture: 12, weight: 'light', parry: true, block: true, dodge: 'roll' };
const START = { phase: [1, 2], range: [0, 6], arc: 60, weight: 0, cooldown: 4 };

for (const file of found) {
  if (!file?.list) continue;
  const rows = Array.isArray(file.list) ? file.list : Object.entries(file.list).map(([id, m]) => ({ id, ...m }));
  for (const m of rows) {
    if (!m?.id || !(m.dur > 0)) { MISSING.push([file.f, `a move without id or dur: ${m?.id}`]); continue; }
    if (MOVES[m.id]) { MISSING.push([file.f, `${m.id} exists twice, the first one stays`]); continue; }
    m.file = file.f;
    m.name ??= m.id;
    m.clip ??= m.id;
    m.hits = (m.hits || []).map((h) => ({ ...HIT, ...h }));
    if (!Array.isArray(m.root)) m.root = [];   // 'clip' = the steps are in the clip itself
    m.track ??= []; m.tags ??= []; m.chain ??= []; m.branch ??= [];
    m.start = { ...START, ...(m.phase ? { phase: m.phase } : null), ...m.start };
    m.start.phase = [...new Set([].concat(m.start.phase))];     // 2, [2] and [2, 2] all mean: phase 2 only
    m.windup ??= m.hits.length ? Math.min(...m.hits.map((h) => h.t0)) : m.dur;
    const last = m.hits.length ? Math.max(...m.hits.map((h) => h.t1)) : 0;
    m.open ??= [Math.min(m.dur, last + 0.08), m.dur];
    MOVES[m.id] = m;
    MOVE_LIST.push(m);
  }
}
applyMoveTuning(MOVES);

/** His answers to a habit, best first, per phase. Ids that don't exist (yet) are dropped below. */
export const COUNTERS = {
  panicroll: { 1: ['cz_slam', 'sk_slam'], 2: ['p2_triple', 'chimney_dive', 'cz_slam'] },     // all of these hold the blow when you roll too soon
  healface: { 1: ['pj_coal', 'cz_javelin', 'cz_hook', 'bd_shoulder'], 2: ['soot_step', 'pj_coal', 'p2_leap', 'cz_javelin', 'p2_beard', 'bd_shoulder'] },
  backhug: { 1: ['bd_kick', 'cz_spin', 'sk_whirl'], 2: ['p2_mule', 'p2_kick', 'p2_spin', 'cz_spin', 'sk_whirl'] },
  runaway: { 1: ['cz_hook', 'cz_javelin', 'sk_heave', 'pj_volley', 'pj_coal'], 2: ['p2_gore', 'soot_step', 'cz_javelin', 'pj_coal'] },
  greed: { 1: ['bd_shoulder', 'cz_stomp'], 2: ['bd_shoulder', 'p2_beard'] },
  rollleft: { 1: ['cz_back2'], 2: ['cz_back2', 'p2_triple'] },
  rollright: { 1: ['cz_sweep2'], 2: ['cz_sweep2', 'p2_triple'] },
  rollback: { 1: ['cz_javelin', 'cz_hook'], 2: ['p2_hook', 'cz_javelin'] },
  turtle: { 1: ['grab', 'gr_sack', 'gr_grab', 'sk_slam'], 2: ['grab', 'gr_sack', 'gr_grab', 'p2_breath'] },
  frontguard: { 1: ['cz_stomp', 'sk_drop', 'bd_shoulder'], 2: ['p2_beard', 'sk_drop', 'p2_breath'] },   // you live in his coat
};
// (a move without a weight begins in the middle of another one's swing: it can follow, but never open)
for (const byPhase of Object.values(COUNTERS)) for (const p of [1, 2]) byPhase[p] = byPhase[p].filter((id) => MOVES[id]?.start?.weight > 0);

/** Moves that come when his health first falls below a share of the whole, whatever the dice say. Once each. */
export const SETPIECES = [
  { at: 0.80, ids: ['pj_gifts', 'gift_toss', 'gf_toss'] },
  { at: 0.68, ids: ['grab', 'gr_sack'] },
  { at: 0.50, ids: ['p2_triple'] },          // the first thing he does with the coal in him
  { at: 0.46, ids: ['chimney_dive'] },
  { at: 0.40, ids: ['p2_twelve'] },
  { at: 0.33, ids: ['three_chimneys'] },
  { at: 0.27, ids: ['sleigh', 'sl_hunt'] },
  { at: 0.12, ids: ['p2_reading'] },
].map((s) => ({ at: s.at, id: s.ids.find((id) => MOVES[id]) })).filter((s) => s.id)
  .sort((a, b) => a.at - b.at);     // when two are due, the later scene goes first: the reading must never be missed
for (const s of SETPIECES) if (s.id !== 'p2_triple' && s.id !== 'pj_gifts') MOVES[s.id].start.setpiece ??= s.at;   // kept back until then

/** The first thing he ever does in a fight: slow, honest, readable. */
export const OPENER = ['cz_sweep2', 'cz_slam'].find((id) => MOVES[id]) || MOVE_LIST[0]?.id;

export default MOVES;
