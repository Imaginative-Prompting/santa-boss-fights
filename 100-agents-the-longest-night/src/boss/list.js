// @module key=list order=40
// THE LIST. He watches how you fight. A habit that repeats is written down, he answers it with the moves that beat it,
// and he crosses it out when you change. The list survives your death: he remembers you.
//
//   note(key, n)          write (or count up) an entry; other modules may use it too (e.g. 'guess' from the three chimneys)
//   weight(tags)          how much more he wants a move with these tags right now (>= 1)
//   counterFor(c)         the habit he wants to answer at this moment, or null
//   answered(key, move)   tell the list (and the quill) that he is answering a habit
//   entries()             [{key, text, count, good, level, struck}] for the end screens
//   memory                {deaths, wins, sins, nice, worst, killer} across all attempts
// Events: list:entry {key, text, count, good, isNew}, list:strike {key, text}, list:counter {key, moveId},
//         list:remember {key, text, count, deaths}
import { TUNING } from '../tuning.js';
import { entry as written } from '../text.js';

const T = TUNING.list || {};

/** Every habit he knows. tags = the moves that punish it (see TAGS in boss/moves). */
export const HABITS = {
  // naughty
  panicroll: { text: 'Rolls in panic.', good: false, tags: ['rollcatch'] },
  healface: { text: 'Drinks in front of me.', good: false, tags: ['healpunish'] },
  backhug: { text: 'Hides behind my back.', good: false, tags: ['backguard'] },
  runaway: { text: 'Runs from me.', good: false, tags: ['gapclose', 'ranged'] },
  greed: { text: 'Swings without thinking.', good: false, tags: ['armor', 'slow'] },
  rollleft: { text: 'Always rolls left.', good: false, tags: ['leftcatch'] },
  rollright: { text: 'Always rolls right.', good: false, tags: ['rightcatch'] },
  rollback: { text: 'Always rolls away.', good: false, tags: ['long', 'gapclose'] },
  turtle: { text: 'Hides behind the sword.', good: false, tags: ['grab'] },
  guess: { text: 'Guesses.', good: false, tags: [] },
  // nice
  perfectdodge: { text: 'Slips away at the last breath.', good: true, tags: [] },
  deflect: { text: 'Answers steel with steel.', good: true, tags: [] },
  patience: { text: 'Waits for the opening.', good: true, tags: [] },
  nohit: { text: 'Not one scratch.', good: true, tags: [] },
  returned: { text: 'Returns my presents.', good: true, tags: [] },
  column: { text: 'Brought the roof down on me.', good: true, tags: [] },
  pond: { text: 'Let the drowned hold me.', good: true, tags: [] },
  fireout: { text: 'Puts out what I light.', good: true, tags: [] },
  looked: { text: 'Looked before striking.', good: true, tags: [] },
  escaped: { text: 'Got out of the sack.', good: true, tags: [] },
  grabbed: { text: 'Went into the sack.', good: false, tags: [] },
  fireblade: { text: 'Takes fire from my hand.', good: true, tags: [] },
  beardcut: { text: 'Cut my beard.', good: false, tags: [] },
  oldseam: { text: 'Remembers where to cut.', good: true, tags: [] },
};

// small notes that only have words, no answer: everything text.js can write is welcome on the parchment
const GOOD = new Set(['listened', 'letterRead', 'sealPatient', 'brave', 'comeback', 'cameBack', 'noFlask', 'noflask', 'unhurt', 'riposte', 'reclaim', 'firstBlood', 'courtesy', 'salute', 'offering', 'helped', 'brokeCrook', 'tookHat', 'hisSong', 'fireblade', 'bells']);
function known(key) {
  if (HABITS[key]) return HABITS[key];
  let text = null;
  try { text = written(key, { n: 1 }); } catch { /* no words for it */ }
  return text ? (HABITS[key] = { text, good: GOOD.has(key), tags: [], small: true }) : null;
}
const DIR = { rollleft: 'left', rollright: 'right', rollback: 'back' };
const STORE = 'tln.memory';
const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

function loadMemory() {
  const blank = { deaths: 0, wins: 0, sins: {}, nice: {}, worst: null, killer: null, phase: 1 };
  try {
    if (typeof localStorage === 'undefined') return blank;
    return Object.assign(blank, JSON.parse(localStorage.getItem(STORE) || '{}'));
  } catch { return blank; }
}

function saveMemory(m) {
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(STORE, JSON.stringify(m)); } catch { /* private mode */ }
}

export function createList(G) {
  const memory = loadMemory();
  const bus = G.bus;
  let entries;      // key -> {key, text, good, count, level, t, struck}
  let s;            // everything that is counted during one attempt
  let t = 0;        // fight time
  let lastCounter = -99;
  let owed = null;  // {key, t}: a new bad mark is always answered, soon. Mark, then blow: that is how you learn he is watching

  function clear() {
    entries = new Map();
    t = 0; lastCounter = -99; owed = null;
    s = {
      rolls: [], swings: [], greedHits: 0, behind: 0, away: 0, guard: 0, perfect: 0, deflect: 0,
      opening: null, patient: 0, clean: 0, met: false, quiet: { panicroll: 0, rollside: 0, greed: 0 },
    };
    // He remembers: your worst habit of the last life is on the list from the first second.
    const worst = memory.worst;
    if (memory.deaths > 0 && worst && HABITS[worst]) {
      const h = HABITS[worst];
      entries.set(worst, { key: worst, text: h.text, good: h.good, count: 0, level: 1, t: 0, struck: false, old: true });
    }
  }
  clear();

  const threat = () => {
    const m = G.boss?.move;
    return !!m && (m.stage === 'windup' || m.stage === 'active');
  };

  function note(key, n = 1) {
    const h = known(key);
    if (!h || G.state === 'dead' || G.state === 'won') return null;
    let e = entries.get(key);
    // one habit, one line: he waits a while before he counts it up again
    if (e && !h.good && !e.struck && e.count > 0 && t - (e.noted ?? -99) < num(T.entryCooldown, 12)) { e.t = t; return e; }
    // what he has just forgiven he does not write down again in the same breath
    if (e?.struck && t - (e.struckAt ?? -99) < 12) return e;
    const isNew = !e || (e.old && e.count === 0) || e.struck;
    if (!e) { e = { key, text: h.text, good: h.good, count: 0, level: 0, t, struck: false }; entries.set(key, e); }
    e.count += n;
    try { e.text = written(key, { n: e.count, dir: DIR[key] }) || h.text; } catch { e.text = h.text; }
    e.level = Math.min(3, e.level + 1);
    e.t = t; e.noted = t;
    e.struck = false;
    if (isNew && !h.good && h.tags.length) owed = { key, t };
    const book = h.good ? memory.nice : memory.sins;
    book[key] = (book[key] || 0) + n;
    bus?.emit('list:entry', { key, text: e.text, count: e.count, good: h.good, isNew, level: e.level });
    return e;
  }

  /** Praise is worth something only when it is rare: every further mark of the same kind takes longer. */
  const more = (key) => 1 + (entries.get(key)?.count || 0);

  /** The habit is gone: he crosses it out and stops answering it. */
  function strike(key) {
    const e = entries.get(key);
    if (!e || e.struck || e.good) return;
    e.struck = true; e.struckAt = t; e.level = 0;
    bus?.emit('list:strike', { key, text: e.text });
  }

  const active = (key) => { const e = entries.get(key); return e && !e.struck && !e.good ? e.level : 0; };

  function weight(tags) {
    if (!tags || !tags.length) return 1;
    let w = 1;
    for (const e of entries.values()) {
      if (e.good || e.struck || e.level <= 0) continue;
      if (HABITS[e.key].tags.some((g) => tags.includes(g))) w *= 1 + 0.75 * e.level;
    }
    return Math.min(4, w);
  }

  /** Which habit does he want to answer now? Only habits that show at this very moment, or that he may set a trap for. */
  function counterFor(c) {
    if (owed && t - owed.t > 16) owed = null;
    if (owed && active(owed.key) && t - owed.t > 0.6) return { key: owed.key, tags: HABITS[owed.key].tags, owed: true };
    if (t - lastCounter < num(T.counterCooldown, 6)) return null;
    const now = [];
    if (active('healface') && c.healing) now.push('healface');
    if (active('backhug') && c.behind && c.dist < 5) now.push('backhug');
    if (active('runaway') && c.dist > 9) now.push('runaway');
    if (active('turtle') && c.guarding && c.dist < 5) now.push('turtle');
    if (!now.length && c.dist < 7) {
      for (const k of ['panicroll', 'greed', 'rollleft', 'rollright', 'rollback']) if (active(k)) now.push(k);
    }
    if (!now.length || G.rng() > num(T.counterChance, 0.65)) return null;
    now.sort((a, b) => active(b) - active(a));
    return { key: now[0], tags: HABITS[now[0]].tags };
  }

  function answered(key, moveId) {
    lastCounter = t;
    if (owed?.key === key) owed = null;
    const e = entries.get(key);
    if (e) e.t = t;
    bus?.emit('list:counter', { key, text: HABITS[key]?.text, moveId });
  }

  // ---- what he watches ------------------------------------------------------------------------------------------

  bus?.on('player:roll', (p = {}) => {
    if (G.state !== 'fight') return;
    const dir = p.dir || 'B';
    // early = nothing to roll from yet; the second roll inside one and the same wind-up is just as blind
    const move = G.boss?.move || null, again = !!move && move === s.rolledIn;
    s.rolledIn = move;
    s.rolls.push({ t, dir, danger: threat() && !p.early && !again });
    if (s.rolls.length > 12) s.rolls.shift();

    // Rolling although nothing is coming, again and again.
    const pr = T.panicRoll || { rolls: 3, within: 2.2 };
    const recent = s.rolls.filter((r) => t - r.t < pr.within && !r.danger);
    if (recent.length >= pr.rolls) { note('panicroll'); s.rolls.forEach((r) => { r.danger = true; }); s.quiet.panicroll = 0; }
    else if (threat() && !p.early && ++s.quiet.panicroll >= 5) { strike('panicroll'); s.quiet.panicroll = 0; }

    // Always the same way out.
    const rs = T.rollSide || { of: 6, same: 5 };
    const last = s.rolls.slice(-rs.of);
    if (last.length >= rs.of) {
      const n = { L: 0, R: 0, B: 0, F: 0 };
      for (const r of last) n[r.dir]++;
      const key = n.L >= rs.same ? 'rollleft' : n.R >= rs.same ? 'rollright' : n.B >= rs.same ? 'rollback' : null;
      if (key) { note(key); s.rolls.length = 0; s.quiet.rollside = 0; }
      // crossed out only when you really go every way now, not after one roll to the other side
      else if (Math.max(n.L, n.R, n.B) > rs.same - 2) s.quiet.rollside = 0;
      else if (++s.quiet.rollside >= 4) { ['rollleft', 'rollright', 'rollback'].forEach(strike); s.quiet.rollside = 0; }
    }
  });

  bus?.on('player:healstart', () => {
    if (G.state !== 'fight') return;
    const d = s.dist ?? 99;
    const m = G.boss?.move;
    if (d < (T.healInFace?.dist ?? 8) && !(m && m.stage === 'recover') && !G.boss?.staggered) note('healface');
  });

  bus?.on('player:attack', () => {
    if (G.state !== 'fight') return;
    // Greed is swinging into his blow. Between two attacks and after them, hitting him is fair play.
    if (!threat() || G.boss?.staggered || G.boss?.stuck || G.boss?.dead) return;
    const g = T.greed || { swings: 3, within: 6 };
    s.swings.push(t);
    while (s.swings.length && t - s.swings[0] > g.within) s.swings.shift();
    if (s.swings.length >= g.swings) { note('greed'); s.swings.length = 0; s.quiet.greed = 0; }
  });

  bus?.on('player:hurt', (p = {}) => {
    if (G.state !== 'fight' && G.state !== 'dead') return;
    memory.killer = p.moveId || memory.killer;
    s.clean = 0;
    if (s.opening) s.opening.hurt = true;
    if (G.player?.state === 'attack' || G.player?.attacking) {
      if (++s.greedHits >= 2) { note('greed'); s.greedHits = 0; s.quiet.greed = 0; }
    }
  });

  bus?.on('player:perfect', () => { if (++s.perfect >= (T.perfectDodge?.count ?? 3) * more('perfectdodge')) { s.perfect = 0; note('perfectdodge'); } });
  bus?.on('player:deflect', () => { if (++s.deflect >= (T.deflect?.count ?? 4) * more('deflect')) { s.deflect = 0; note('deflect'); } });

  // small stories that count as good
  let sentBack = 0, putOut = 0;
  bus?.on('gift:returned', (e = {}) => { if (++sentBack === 2 || e.rally === 2) note('returned'); });
  bus?.on('fire:out', () => { if (++putOut === 2) note('fireout'); });
  bus?.on('fire:blade', (e = {}) => { if (e.on && !entries.has('fireblade')) note('fireblade'); });
  bus?.on('beard:cut', (e = {}) => { if (e.total > 30 && !entries.has('beardcut')) note('beardcut'); });
  bus?.on('chimney:right', () => note('looked'));
  bus?.on('reset', () => { sentBack = putOut = 0; });

  bus?.on('boss:recover', () => { s.opening = { hits: 0, t, hurt: false }; });
  bus?.on('boss:hurt', (e = {}) => { if (s.opening) s.opening.hits++; if (e.back) s.behind += 0.35; });
  bus?.on('boss:move', () => {
    const o = s.opening; s.opening = null;
    if (!o) return;
    // One or two clean hits, then out of reach: that is patience. Four or more is greed that got away with it.
    if (o.hits >= 1 && o.hits <= 2 && !o.hurt && ++s.patient >= (T.patience?.openings ?? 3) * more('patience')) { s.patient = 0; note('patience'); }
    // three openings in a row used with restraint: he takes 'greed' back
    if (o.hits > 2 || o.hurt) s.quiet.greed = 0;
    else if (o.hits >= 1 && ++s.quiet.greed >= 3) { s.quiet.greed = 0; strike('greed'); }
  });
  bus?.on('player:death', () => {
    memory.deaths++;
    let worst = null, most = 0;
    for (const e of entries.values()) if (!e.good && HABITS[e.key]?.tags?.length && e.count > most) { most = e.count; worst = e.key; }
    if (worst) memory.worst = worst;
    memory.phase = G.boss?.phase || 1;
    memory.bossHp = G.boss ? G.boss.hp / G.boss.maxHp : 1; memory.time = t;
    saveMemory(memory);
  });
  bus?.on('boss:death', () => { if (G.practice) return; memory.wins++; memory.worst = null; saveMemory(memory); });

  /** Every fixed step of the fight. c is the snapshot the brain uses too. */
  function watch(dt, c) {
    if (G.state !== 'fight' || !c) return;
    t += dt;
    s.dist = c.dist;
    if (t - lastRemember > 1e9) lastRemember = t;

    const hb = T.hugBack || { time: 2.6, arc: 100 };
    // he keeps turning after you, so living behind him means: again and again, a moment at a time
    const back = Math.abs(c.angle) > 180 - (hb.arc ?? 100) * 0.75 && c.dist < 4.5;
    s.behind = back ? s.behind + dt : Math.max(0, s.behind - dt * 0.07);
    if (s.behind > hb.time) { s.behind = 0; note('backhug'); }
    else if (active('backhug') && t - (entries.get('backhug')?.t ?? 0) > num(T.forgetAfter, 25)) strike('backhug');

    const ra = T.runAway || { time: 4.5, dist: 12 };
    if (c.dist < 7 || t > 14) s.met = true;          // the walk towards him at the start is not running away
    s.away = s.met && c.dist > ra.dist && !c.far ? s.away + dt : Math.max(0, s.away - dt);
    if (s.away > ra.time) { s.away = 0; note('runaway'); }
    else if (active('runaway') && t - (entries.get('runaway')?.t ?? 0) > num(T.forgetAfter, 25)) strike('runaway');

    s.guard = c.guarding ? s.guard + dt : Math.max(0, s.guard - dt * 1.5);
    if (s.guard > (T.turtle?.time ?? 3.5)) { s.guard = 0; note('turtle'); }
    else if (active('turtle') && t - (entries.get('turtle')?.t ?? 0) > num(T.forgetAfter, 25)) strike('turtle');

    if (active('healface') && t - (entries.get('healface')?.t ?? 0) > 60) strike('healface');

    s.clean += dt;
    if (s.clean > 30 * more('nohit') && c.dist < 10) { s.clean = 0; note('nohit'); }

    // Old answers fade, even before a habit is crossed out.
    for (const e of entries.values()) {
      if (!e.good && e.level > 1 && t - e.t > num(T.forgetAfter, 25)) { e.level--; e.t = t; }
    }
  }
  let lastRemember = 0;

  return {
    HABITS, memory, note, strike, weight, counterFor, answered, watch, active,
    entries: () => [...entries.values()].filter((e) => e.count > 0 || e.old),
    get worst() { return memory.worst; },
    reset() {
      clear();
      const w = memory.deaths > 0 && memory.worst && HABITS[memory.worst];
      if (w) bus?.emit('list:remember', { key: memory.worst, text: w.text, count: memory.sins[memory.worst] || 1, deaths: memory.deaths });
    },
  };
}

export default function create(G) {
  return createList(G);
}
