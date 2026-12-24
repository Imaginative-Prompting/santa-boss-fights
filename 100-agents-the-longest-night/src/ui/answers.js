// What beats each of his moves. Plain library, used by the practice coach and the hints in the fight.
// Written per move; a move that is not in the table gets an answer worked out from its hit data.

let table = null, words = null;
import('../boss/moves.js').then((m) => { table = m.MOVES || m.default || null; }).catch(() => {});
import('../text.js').then((m) => { words = m.MOVES || null; }).catch(() => {});

const HOW = {
  // the crook
  cz_sweep2: 'Two strokes. Roll through the first, wait, roll through the second.',
  cz_back2: 'Two backhands. Stay close and turn both aside.',
  cz_third: 'Straight down. Roll to either side, then punish.',
  cz_slam: 'He holds his breath. Roll when he lets it go, sideways.',
  cz_slam_late: 'He waited for your roll. Watch the hook, not his shoulders.',
  cz_hook: 'Turn the hook aside and he falls on one knee. Or roll through it.',
  cz_stomp: 'His boot. One roll back, then return.',
  cz_javelin: 'One straight line. Roll to the side of it.',
  cz_spin: 'All the way round. Roll towards him as it comes.',
  cz_golf: 'The snow flies too. Roll sideways, late.',
  // the sack: steel cannot answer it
  sk_slam: 'A beat too long, then down. Roll sideways. It sticks: him, or the sack?',
  sk_slam_late: 'He waited for your roll. Watch the sack, not his shoulders.',
  sk_whirl: 'Two turns, the second one wide. Roll sideways at each, or be gone before it starts.',
  sk_heave: 'It comes from below. Be beside him when it is over his head.',
  sk_shake: 'Three throws. Keep walking sideways, then close in.',
  sk_drop: 'His back is no safe place. Roll away to the side.',
  grab: 'The open sack cannot be blocked. Roll sideways, or straight in under him.',
  // too close, too long
  bd_kick: 'He looks over his shoulder first. Leave his back when he does.',
  bd_shoulder: 'One swing too many: he walks through you. Stop, and roll past.',
  // what he throws
  pj_gifts: 'Gold presents: strike one and it flies home to him.',
  pj_coal: 'The answer to your cup. Flat and fast: roll towards him.',
  pj_volley: 'Five notes up, five back, same rhythm. Turn them aside, or hit him while he sings.',
  pj_star: 'Out past you, and home again. Roll through it both ways, or turn it aside.',
  pj_rain: 'Gold you may strike. Red is coal: leave it alone.',
  pj_answer: 'He hits it back. Hit it again.',
  // after the coal
  p2_breath: 'Roll through the fire as it reaches you, or run out of its reach.',
  p2_triple: 'Two strokes, then the word falls. Watch the hook, not the count.',
  p2_slam: 'Straight down, and the fire runs on. Roll sideways.',
  p2_slam_late: 'He saw you roll. Wait until the hook moves.',
  p2_spin: 'All the way round, burning. Roll towards him.',
  p2_leap: 'He lands where you are. Roll forward, under him.',
  p2_hook: 'Turn the hook aside and it sticks in the ice. Or roll through.',
  p2_hook_toss: 'Up you go. Roll the moment you can.',
  p2_gore: 'Antlers first. Lead him into the stone, and step aside.',
  p2_gore_run: 'Step aside. At the rim his antlers go into the stone.',
  p2_gore_scoop: 'He scoops. Roll through it.',
  p2_twelve: 'Twelve, on the beat. Turn eleven aside with the music. Roll through the last.',
  p2_beard: 'You are too close to a fire. Step out of his beard.',
  soot_step: 'He is behind you now. Turn, then roll through it.',
  chimney_dive: 'Leave the burning mark when it stops. Roll through the ring.',
  three_chimneys: 'One of them has a fire in it. Strike that one first.',
  sleigh: 'Step beside the burning tracks. Or meet the lead pair with steel, once.',
  hearth_door: 'When the fire sinks, he is in it. Roll, or turn the blow aside, as he strides out.',
  p2_reading: 'He reads your list aloud. Each line is his next move.',
  p2_read_line: 'He tells you what comes next. Be ready for it.',
  p2_read_end: 'He cannot read the last name. Strike now.',
  // he is open
  cz_hook_lost: 'He pulled too hard. Strike now.',
  p2_hook_stuck: 'The hook is in the ice. Strike now.',
  p2_gore_stuck: 'Antlers in the stone. He is all yours.',
  chimney_stuck: 'He does not fit. Strike now.',
  sk_torn: 'A warm cup fell out: walk over it for one more drink. Or strike while he looks.',
  sk_empty: 'Nothing left to throw. Strike while he looks inside.',
  grab_burst: 'You are out. Strike now.',
};
// Two of his moves carry the same name. On your list they must not.
const NAMES = { sk_shake: 'Was That All?' };
// No hit of their own in the table, but what comes flying can be answered with steel.
const STEEL = new Set(['pj_gifts', 'pj_volley', 'pj_star', 'pj_answer', 'sleigh']);
const BY_DODGE = {
  roll: 'Roll through it.',
  side: 'Roll to the side.',
  jump: 'Roll through the wave.',
  far: 'Get away from him.',
  deflect: 'Stay, and deflect.',
};
const WEAPON = /crozier|butt|antlers|sack/;

const cache = new Map();
const source = (G) => { const m = G?.boss?.moves; return (typeof m === 'function' ? m() : m) || table; };
const pretty = (id) => String(id || '').replace(/^[a-z0-9]{2}_/, '').replace(/[_-]+/g, ' ').replace(/^./, (c) => c.toUpperCase());

/** All move rows as an array, whatever shape the boss offers them in. */
export function rowsOf(G) {
  const src = source(G);
  if (!src) return [];
  const list = Array.isArray(src) ? src : src instanceof Map ? [...src.values()] : Object.values(src);
  return list.filter((m) => m && m.id && (m.hits?.length || HOW[m.id]) && !/stuck|_lost|_torn|_burst|read_/.test(m.id) && (!m.start || (m.start.phase?.length && m.start.weight !== 0))).map((m) => ({ ...m, phase: m.phase ?? m.start?.phase, drill: !(m.once || m.start?.setpiece !== undefined || m.tags?.includes?.('set')) && !/^(stuck|stagger|recoil)/.test(m.id) && !(Array.isArray(m.phase) && !m.phase.length) }));
}

function rowOf(G, id) {
  const src = source(G);
  if (!src) return null;
  if (Array.isArray(src)) return src.find((m) => m.id === id) || table?.[id] || null;
  return (src instanceof Map ? src.get(id) : src[id]) || table?.[id] || null;
}

/** Can a guard raised in time throw this blow back? */
export function canDeflect(row, hit) {
  const hits = hit ? [hit] : row?.hits || [];
  return hits.some((h) => {
    if (h.deflectable != null) return !!h.deflectable;
    if (h.parry != null) return !!h.parry;
    const what = h.on || h.shape?.k || h.shape || '';
    return WEAPON.test(what) && h.weight !== 'grab';
  });
}

/** { name, how, deflect, row } for a move id. */
export function answerFor(G, id) {
  let a = cache.get(id);
  if (a && (a.row || !table)) return a;
  const row = rowOf(G, id), deflect = STEEL.has(id) || (row ? canDeflect(row) : true);
  let how = HOW[id];
  if (!how && words?.[id]?.how) how = words[id].how;
  if (!how && row?.hits?.length) {
    const first = row.hits?.find((h) => h.dodge) || row.hits?.[0], what = first?.on || first?.shape?.k || first?.shape;
    how = BY_DODGE[first?.dodge] || (what === 'ring' ? BY_DODGE.jump : what === 'disc' ? 'Leave the circle.' : what === 'cone' || what === 'lane' || what === 'line' ? BY_DODGE.side : BY_DODGE.roll);
    if (deflect) how = how.replace(/\.$/, '') + ', or deflect it.';
  }
  // Names in brackets are notes for the team, the player sees the plain name.
  const name = String(NAMES[id] || row?.name || words?.[id]?.name || pretty(id)).replace(/\s*\(.*\)\s*$/, '');
  a = { name, how: how || (row && !row.hits?.length ? '' : BY_DODGE.roll), deflect, row };
  if (id) cache.set(id, a);
  return a;
}
