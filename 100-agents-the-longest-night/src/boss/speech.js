// @module key=speech order=33
// When he speaks. text.js knows the words, this file knows the moment: one thought at a time, never over a blow
// that needs your ears, and what he says about YOU always goes first.
//   G.speech.say(key, ctx, delay, kind)     anyone may ask; whether and when he says it is decided here
// It also watches the small things that no move of his answers, but that he does not let pass: presents broken,
// the table left, a present sent back, somebody who should be dead and is not.
import { line, entry } from '../text.js';
import { HABITS } from './list.js';

// how much a thing wants to be said, and how long he then keeps quiet
const RULES = {
  retry: [9, 5], dead: [9, 3], betrayed: [9, 4], paused: [8, 4], strike: [7, 5], returned: [7, 5], phase: [7, 4], entry: [6, 5], firstBlood: [6, 4],
  counter: [5, 5], sackTorn: [5, 8], gift: [5, 6], reclaim: [5, 6], grab: [6, 4], nice: [4, 6], playerLow: [4, 12], bossLow: [5, 5],
  resume: [5, 5], comeback: [4, 20], mercy: [4, 9], clash: [4, 14], practice: [4, 6], stagger: [3, 7], riposte: [3, 7], brave: [3, 25], noFlask: [3, 40], landed: [2, 9],
  exhausted: [2, 14], waiting: [2, 25],
};

// Entries of mine: on the list and in the end screens, but no move of his answers them (no tags).
const SMALL = {
  giftbroken: ['Broke other children’s presents.', false], paused: ['Left the table.', false], practice: ['Asked not to die.', false],
  comeback: ['Should be dead. Is not.', true], brave: ['Would not step back.', true], noflask: ['Has not touched the cocoa.', true],
  returned: ['Gave one back.', true], column: ['Used my own hall against me.', true], ownHall: ['Used my own hall against me.', true], bell: ['Rang the morning bell. Early.', false],
  looked: ['Found me in the chimney.', true], pond: ['Let the drowned hold me.', true], helped: ['Was helped. Did not ask.', true], cameback: ['Came back.', true],
};
for (const key of ['oldseam', 'beardCut', 'fireblade', 'brokeCrook', 'hookLost', 'tookHat', 'sealPatient', 'letterRead', 'listened', 'salute', 'courtesy', 'offering', 'arrived', 'riposte', 'escaped', 'brokeCrown']) SMALL[key] ||= [entry(key) || key, true];
for (const key of ['letterSkipped', 'sealRushed', 'interrupted', 'treacherybow', 'treachery', 'leaving', 'kickedHat']) SMALL[key] ||= [entry(key) || key, false];
for (const [key, [text, good]] of Object.entries(SMALL)) if (!HABITS[key]) HABITS[key] = { text, good, tags: [], small: true };

export default function create(G) {
  const bus = G.bus;
  let quietT = 0, pending = null, t = 0, quillT = 0;
  const spoken = new Map(), counts = {};
  let life = fresh(), everBled = false, hatGone = 0, hatSewn = 0, pausedAt = 0, pauses = 0;

  function fresh() { return { low: false, ownLow: false, idle: 0, acted: false, gifts: 0, lowT: 0, lowHits: 0, stayT: 0, comeback: false, brave: false, noflask: false, staggers: 0, dead: false }; }
  const hpOf = (who) => (who ? who.hp / (who.maxHp || 1) : 1);
  const note = (key) => { try { return G.list?.note?.(key); } catch { return null; } };

  function say(key, ctx = {}, delay = 0, kind = key) {
    const [prio, pause] = RULES[kind] || [3, 8];
    if (G.state !== 'fight' && !(kind === 'retry' || (kind === 'dead' && G.state === 'dead'))) return false;
    let at = t + delay;
    if (quietT > 0 && prio < 7) {
      if (prio < 5 || quietT > 4.5) return false;                // small talk is dropped, what matters waits for its turn
      at = Math.max(at, t + quietT);
    }
    if (pending && pending.prio >= prio) return false;
    pending = { key, ctx, prio, pause, at, until: at + 2.5 };
    return true;
  }

  function speak(p) {
    const n = (counts[p.key] = (counts[p.key] || 0) + 1);
    let l = null;
    try { l = line(p.key, { phase: G.boss?.phase || 1, attempt: G.attempt, n, ...p.ctx }); } catch (e) { G.report('speech ' + p.key, e); }
    if (!l?.text) return;
    if (spoken.get(l.text) > t - 90 && p.prio < 7) return;       // he does not repeat himself
    spoken.set(l.text, t);
    const out = { ...l, key: p.key, mine: true, keep: p.prio >= 7 || p.key === 'firstBlood' };   // keep: no blow cuts this one short
    bus.emit('boss:say', out);
    cur = { key: p.key, text: l.text, at: t };
    quietT = Math.max(p.pause, (out.dur || 2) + 1.5);            // voice.js has put the true length in by now
  }

  // somebody else let him speak (the reading, the cup, a cinematic): then this one holds its tongue
  let foreign = null, cur = null, reading = false;               // while he reads your list aloud he makes no remarks
  bus.on('reading:start', () => { reading = true; });
  bus.on('reading:end', () => { reading = false; quietT = Math.max(quietT, 0.8); });
  let sad = false;                                               // a frail line is never taken up again: it would turn into a joke
  bus.on('boss:say', (p) => { sad = p?.voice === 'frail' || p?.mood === 'frail'; if (!p?.mine) { foreign = p; if (cur?.key === 'lastLight' && t - cur.at < 1.5) { spoken.delete(cur.text); life.oneLight = true; } cur = null; quietT = Math.max(quietT, (p.delay || 0) + (p.dur || 2.4) + 1.2); if (pending && pending.prio < 9) pending = null; } });

  // Your blade cut him short. He is a patient man: he starts the sentence again.
  let cuts = 0;
  for (const ev of ['boss:hurt', 'boss:stagger']) bus.on(ev, () => { api.struckAt = G.rtime; });
  bus.on('voice:cut', (e) => {
    if (G.rtime - api.struckAt > 0.25) return;                   // he broke off by himself, for a heavy swing
    const rest = String(e?.text || '');
    if (sad || /morning|not yet/i.test(rest)) return;
    if (G.state !== 'fight' || rest.split(/\s+/).length < 5 || rest.length > 56 || cuts > 1) return;
    quietT = Math.min(quietT, 2.4); cuts++;
    if (/^(As I was saying|I will finish my sentences)\./.test(rest)) { cuts = 9; say('neverMind', {}, 2.4, 'resume'); }   // twice is enough, even for him
    else say('resume', { n: cuts, rest }, 2.6);
  });

  // ---- the list -------------------------------------------------------------------------------------------------------
  const dir = { rollleft: 'left', rollright: 'right', rollback: 'back' };
  const known = (key) => (G.list?.memory?.sins?.[key] || 0);
  bus.on('list:entry', (e) => {
    quillT = 1.15;                                               // the pen first, then the voice
    if (HABITS[e.key]?.small) return;
    if (e.good) say(e.key, { n: e.count }, 0.2, 'nice');
    else if (e.isNew) say(e.key, { n: e.count, dir: dir[e.key], before: G.attempt > 1 && e.count <= 1 && known(e.key) > e.count }, 0.15, 'entry');
    else say(e.key, { n: e.count, dir: dir[e.key] }, 0.15, 'counter');
  });
  bus.on('list:counter', (e) => { if (G.rng() < 0.4) say(e.key, { n: Math.max(2, G.list?.entries?.().find((x) => x.key === e.key)?.count || 2), dir: dir[e.key] }, 0, 'counter'); });
  bus.on('list:strike', (e) => { quillT = 1.0; say('strike', { habit: e.key, dir: dir[e.key] }, 0.4); });

  // ---- the fight ------------------------------------------------------------------------------------------------------
  bus.on('boss:stagger', () => say('stagger', { n: ++life.staggers }, 0.9));
  bus.on('boss:riposte', () => say('riposte', {}, 1.0));
  bus.on('player:clash', () => say('clash', {}, 0.6));
  bus.on('player:exhausted', () => say('exhausted'));
  bus.on('sack:torn', () => say('sackTorn', {}, 0.3));
  bus.on('sack:free', () => say('sackFree', {}, 0.1, 'sackTorn'));
  bus.on('elves:brave', (e) => { if (e?.level >= 2) say('elvesBrave', { n: e.level - 1 }, 0.8, 'elves'); });
  bus.on('column:trap', () => { note('column'); say('column', {}, 1.2, 'returned'); });
  bus.on('bell:struck', () => { note('bell'); say('bell', {}, 1.4, 'returned'); });
  // things you take from him
  bus.on('boss:tine', (e) => { note('brokeCrown'); say('tine', { n: e?.broken || 1 }, 0.9, 'returned'); });
  bus.on('boss:candle', (e) => { if (e?.left === 1 && !life.lastLight) life.lastLight = life.oneLight = true; });   // said as soon as he is quiet, see fixed()
  bus.on('seam:open', () => { if (!life.seam) { life.seam = true; say('seam', {}, 0.5, 'returned'); } });
  bus.on('beard:cut', (e) => { if (e?.n >= 20) { say('beardCut', { n: (life.cuts = (life.cuts || 0) + 1) }, 0.9, 'returned'); } });
  bus.on('sack:empty', () => say('sackEmpty', {}, 0.9, 'returned'));
  bus.on('boss:move', (e) => { if (e?.id === 'cz_hook_lost') { note('hookLost'); say('hookLost', {}, 0.7, 'returned'); } });
  bus.on('list:entry', (e) => { if (e.key === 'tookHat') { hatGone++; say('tookHat', { n: hatGone }, 1.0, 'returned'); } });
  bus.on('hat:kick', (e) => { if (e?.by === 'player' && !life.kick) { life.kick = true; note('kickedHat'); say('kickedHat', {}, 0.6, 'returned'); } });
  bus.on('frozen:break', (e) => { if (e?.by === 'player') say(/heal|attack|roll/.test(e.state || '') ? 'frozen_' + e.state.match(/heal|attack|roll/)[0] : 'frozen', {}, 0.5, 'reclaim'); });
  let burnt = 0, putOut = 0;
  bus.on('fire:burntout', () => say('burntOut', { n: ++burnt }, 0.3, 'comeback'));
  bus.on('fire:out', () => { if (++putOut <= 2) say('fireOut', { n: putOut }, 0.4, 'nice'); });
  bus.on('reclaim', () => say('reclaim', {}, 0.6));
  bus.on('stain:taken', () => say('stain', {}, 0.6, 'reclaim'));
  let back = 0;
  bus.on('gift:returned', (e) => { back++; say('returned', { n: e?.total ?? back }, 0.7); });
  bus.on('gift:rally', () => say('giftRally', {}, 0.15, 'returned'));
  bus.on('bauble:silenced', () => say('silenced', {}, 0.9, 'returned'));
  bus.on('star:returned', () => { note('returned'); say('starReturned', {}, 0.9, 'returned'); });
  bus.on('gift:nice', (e) => say('giftNice', { n: e?.n }, 0.5, 'returned'));
  bus.on('elves:gift', (e) => { if (e?.stage === 'thrown') say('elvesGift', {}, 0.6, 'returned'); else if (e?.stage === 'taken') note('helped'); });
  bus.on('player:attack', () => { life.acted = true; });
  bus.on('player:hurt', () => {
    life.stayT = 0;
    const hp = hpOf(G.player);
    if (hp > 0 && hp < 0.25 && !life.low) { life.low = true; life.lowT = 0; life.lowHits = 0; say('playerLow', {}, 0.6); }
  });
  bus.on('player:heal', () => { life.low = false; });
  bus.on('boss:hurt', () => {
    if (!everBled) { everBled = true; if (G.attempt === 1) say('firstBlood', {}, 0.7); }
    if (life.low) life.lowHits++;
    const hp = hpOf(G.boss);
    if (!life.ownLow && hp < 0.07 && hp > 0) { life.ownLow = true; say('bossLow', {}, 0.6); }
  });
  bus.on('p2:end', () => { life.changed = true; });              // said as soon as he may speak again, see fixed()
  bus.on('boss:death', () => { pending = null; quietT = 1e6; }); // from here on the last words are the only ones

  // ---- small things ---------------------------------------------------------------------------------------------------
  bus.on('break', (e) => {
    if (e?.by !== 'player' || e.nice || !/gift|present/.test(e.kind || '')) return;
    const n = ++life.gifts;
    if (n === 1) say('giftBroken', { n: 1 }, 0.4, 'gift');
    else if (n === 3) { note('giftbroken'); say('giftBroken', { n: 3 }, 0.4, 'gift'); }
    else if (n === 7) say('giftBroken', { n: 7 }, 0.4, 'gift');
  });
  bus.on('pause', (e) => {
    if (e?.paused) { pausedAt = G.rtime; return; }
    if (G.state !== 'fight' || G.rtime - pausedAt < 3) return;   // a glance at the controls is not leaving
    pauses++; note('paused'); say('paused', { n: pauses }, 0.5);
  });
  bus.on('practice:saved', () => say('mercy', {}, 0.5));
  // Over your body he either says one thing or laughs, slowly: src/audio/voice.js looks at lineOnDeath before it lets him.
  bus.on('player:death', () => { life.dead = false; pending = null; quietT = 0; api.lineOnDeath = G.attempt <= 2 || hpOf(G.boss) < 0.1 || G.rng() < 0.6; });
  const lastRites = (e) => { if (life.dead || G.state !== 'dead') return; life.dead = true; say('dead', { kind: e?.kind, moveId: G.list?.memory?.killer, bossHp: hpOf(G.boss), n: 1 }, api.lineOnDeath ? 0.5 : 2.6); };
  bus.on('death:shot', lastRites);

  const api = {
    say, lineOnDeath: false, struckAt: -9, get quiet() { return quietT <= 0 && !pending; },
    fixed(dt) {
      t += dt;
      if (quietT > 0) quietT -= dt;
      if (quillT > 0) quillT -= dt;
      if (foreign) { quietT = Math.max(quietT, (foreign.delay || 0) + (foreign.dur || 2.4) + 0.8); foreign = null; }   // by now voice.js has put the true length in
      const p = G.player, b = G.boss;
      if (G.state === 'fight' && life.changed && !life.noflask) {
        life.noflask = true;
        if (!(G.stats?.heals > 0)) { note('noflask'); say('noFlask', {}, 3.2); }
      }
      if (life.oneLight && G.state === 'fight' && quietT <= 0 && !pending && !reading) { life.oneLight = false; say('lastLight', {}, 0.3, 'returned'); }
      if (G.state === 'fight' && p?.pos && b?.pos) {
        const d = Math.hypot(p.pos.x - b.pos.x, p.pos.z - b.pos.z);
        // standing far away, doing nothing: he waits, and says so
        const still = Math.hypot(p.vel?.x || 0, p.vel?.z || 0) < 0.4 && d > 9 && !b.move && !b.taken;
        life.idle = still ? life.idle + dt : 0;
        if (life.idle > 6) { life.idle = -24; say('waiting'); }
        // nearly dead, for a long time, and still hitting back
        if (life.low) { life.lowT += dt; if (!life.comeback && life.lowT > 16 && life.lowHits >= 4) { life.comeback = true; note('comeback'); say('comeback', {}, 0.3); } }
        // toe to toe, in front of him, unhurt
        const front = ((p.pos.x - b.pos.x) * Math.sin(b.yaw || 0) + (p.pos.z - b.pos.z) * Math.cos(b.yaw || 0)) / (d || 1);
        if (!life.brave && d < 5.2 && front > 0.35 && !b.staggered && (life.stayT += dt) > 24) { life.brave = true; note('brave'); say('brave', {}, 0.3); }
      } else if (G.state === 'dead' && !life.dead && G.stateTime > 1.9) lastRites();
      if (pending && G.state !== 'fight' && pending.key !== 'dead') { if (G.state !== 'restart') pending = null; return; }
      if (!pending || t < pending.at) return;
      if (reading && pending.key !== 'dead') { if (t > pending.until) pending = null; return; }
      if (quillT > 0 && t < pending.until + 1) { pending.until += dt; return; }
      const m = b?.move;
      // the last beat before a blow belongs to the sound of the blow
      const soon = G.state === 'fight' && m && m.stage === 'windup' && ((m.hits?.[0]?.t0 ?? 1) - m.t) < 0.45;
      if (soon && t < pending.until) return;
      const p2 = pending; pending = null;
      if (t < p2.until + 0.5) speak(p2);
    },
    reset() {
      const m = G.list?.memory || {};
      quietT = 0; quillT = 0; pending = null; life = fresh(); cuts = 0; t += 1; foreign = cur = null; reading = false;
      if (G.attempt > 1 && !G.practice) {
        const hat = hatGone > hatSewn && G.attempt % 5 && G.attempt > 2; if (hat) hatSewn = hatGone;
        pending = { key: hat ? 'retry_hat' : 'retry', ctx: { attempt: G.attempt, moveId: m.killer, phase: m.phase, habit: m.worst, bossHp: m.bossHp, time: m.time }, prio: 9, pause: 5, at: t + 0.7, until: t + 4 };
      } else if (G.practice) pending = { key: 'practice', ctx: {}, prio: 4, pause: 6, at: t + 1.2, until: t + 6 };
    },
  };
  return api;
}
