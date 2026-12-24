// What Saint Nicholas wants to do next. Three things decide it: where you stand, what THE LIST knows about you,
// and what he did a moment ago (he does not like to repeat himself).
// Pacing: strike, pause, look at you, strike. After a long run of attacks he always gives you a breath.
import { TUNING } from '../tuning.js';
import { beatWait } from './groove.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

export function createBrain(G, boss, getBook) {
  const rnd = (a, b) => a + G.rng() * (b - a);
  const P = () => (boss.phase === 2 ? 'p2' : 'p1');
  const list = () => G.list;

  let lastGo = 0, wantAt = 0, openAt = -1, hunt = null, pend = null;
  let opener = true, first = null, oldSin = null, sinceScene = 0, gotYou = 0, laughAt = -9, pressure = 0;
  let wait, used, recent, streak, mood, moodT, side, setDone, heal, taunt, wantWrite, reactT, quiet;
  function reset() {
    wait = TUNING.boss.first?.quiet ?? 1.6;
    used = new Map(); recent = []; streak = 0;
    mood = 'approach'; moodT = 0; side = 1; setDone = new Set();
    heal = null; taunt = null; wantWrite = null; reactT = 0; quiet = wait; lastGo = G.time || 0; opener = true; first = null; openAt = -1; hunt = null; pend = null; sinceScene = 0; gotYou = 0; laughAt = -9; pressure = 0;
  }
  reset();

  // a new bad habit: he would like to stop and write it down
  G.bus.on('list:entry', (e) => { if (e.isNew && !e.good && boss.phase === 1 && list()?.HABITS?.[e.key]?.tags?.length) { wantWrite = e.key; wantAt = G.time; } });
  // cocoa: the moment his patience ends (he needs a blink to notice)
  G.bus.on('player:healstart', () => { heal = { t: 0, delay: rnd(0.12, 0.26) }; });

  const gentle = () => (G.attempt || 1) === 1 && !G.practice && boss.phase === 1 && (G.stats?.time ?? 99) < 30 && !(list()?.memory?.deaths > 0) && !(list()?.entries?.().some((e) => !e.good && list().HABITS?.[e.key]?.tags?.length));
  boss.gentle = gentle;

  const eye = { x: 0, y: 0, z: 0 };
  function outOfSight() {
    const cam = G.camera; if (!cam?.matrixWorld || G.cam?.locked) return false;
    const e = cam.matrixWorld.elements;      // the camera looks along its own -Z
    eye.x = boss.pos.x - e[12]; eye.y = 2.6 - e[13]; eye.z = boss.pos.z - e[14];
    const l = Math.hypot(eye.x, eye.y, eye.z) || 1;
    return (-(e[8] * eye.x + e[9] * eye.y + e[10] * eye.z)) / l < 0.55;
  }

  // ---------- which move ---------------------------------------------------------------------------------------------
  const may = (m, c) => { try { return !m.start.when || !!m.start.when(c); } catch { return false; } };
  function fits(m, c, slack = 0) {
    const s = m.start;
    if (!s || !s.weight || !s.phase.includes(boss.phase)) return false;
    if (c.dist < s.range[0] - slack || c.dist > s.range[1] + slack) return false;
    const a = Math.abs(c.angle);
    if (a > (s.arc ?? 90) || a < (s.minArc || 0)) return false;
    if (G.time - (used.get(m.id) ?? -99) < (s.cooldown || 0)) return false;
    return may(m, c);
  }

  function weigh(m, c) {
    const s = m.start, tags = m.tags || [];
    let w = s.weight;
    if (recent[0] === m.id) w *= 0.15; else if (recent[1] === m.id) w *= 0.4; else if (recent[2] === m.id) w *= 0.7;
    const mid = (s.range[0] + s.range[1]) / 2, half = Math.max(0.5, (s.range[1] - s.range[0]) / 2);
    w *= 1.25 - 0.5 * clamp(Math.abs(c.dist - mid) / half, 0, 1);
    if (c.behind && tags.includes('backguard')) w *= 3;
    if (c.healing && tags.includes('healpunish')) w *= 4;
    if (c.dist > 8 && tags.includes('gapclose')) w *= 1.8;
    // you stand in his coat and keep swinging: he wants room
    if (pressure > 2.5 && c.dist < 4 && (tags.includes('frontguard') || tags.includes('armor') || (c.behind && tags.includes('backguard')))) w *= 1 + pressure * 0.6;
    if (boss.phase === 2 && s.phase.length === 1 && s.phase[0] === 2) w *= 1.7;
    return w * (list()?.weight?.(tags) || 1);
  }

  function choose(rows, c) {
    let sum = 0;
    const ws = rows.map((m) => { const w = weigh(m, c); sum += w; return w; });
    if (sum <= 0) return null;
    let r = G.rng() * sum;
    for (let i = 0; i < rows.length; i++) if ((r -= ws[i]) <= 0) return rows[i];
    return rows[rows.length - 1];
  }

  function go(m) {
    if (!m || !boss.start(m.id)) return false;
    used.set(m.id, G.time); lastGo = G.time;
    recent.unshift(m.id); recent.length = Math.min(recent.length, 4);
    streak++; heal = null; taunt = null;
    return true;
  }

  /** From the second life on he often opens with the answer to what beat you. */
  function remembered() {
    const key = (G.attempt || 1) > 1 && !G.practice && G.rng() < 0.6 ? list()?.memory?.worst : null, book = getBook();
    if (!key || !list().active?.(key)) return null;
    return (book.counters?.[key]?.[boss.phase] || []).find((id) => {
      const s = book.get(id)?.start;      // only what he can do to somebody who walks up to him
      return s && s.phase.includes(boss.phase) && !s.when && !s.minArc && s.setpiece === undefined && s.range[1] >= 3;
    }) || null;
  }

  function pick(c) {
    if (boss.only) {      // practice: the same move again and again
      const m = getBook()?.get(boss.only);
      return m && c.dist >= m.start.range[0] - 0.6 && c.dist <= m.start.range[1] + 0.8 ? m : null;
    }
    const rows = getBook() ? [...getBook().values()].filter((m) => fits(m, c)) : [];
    if (opener) {     // his first stroke is the slow, honest one, unless he remembers you
      if (first === null) { first = remembered(); oldSin = first ? list().memory.worst : null; first ||= getBook()?.opener; }
      const o = getBook()?.get(first);
      if (o && c.dist > o.start.range[1]) {
        // somebody who never comes near still gets his attention, just not the opening lesson
        if (openAt < 0) openAt = G.time;
        if (G.time - openAt < 5) return null;
        opener = false;
      } else {
        opener = false;
        if (o && oldSin) list().answered(oldSin, first);
        if (o) return o;
      }
    }
    if (!rows.length) {
      // nothing fits for a long time (you found a strange corner): then anything that reaches you, tired or not
      if (G.time - lastGo < 5 || c.dist > 14) return null;
      const any = [...getBook().values()].filter((m) => m.start?.weight && m.start.phase.includes(boss.phase) && m.start.setpiece === undefined && !(m.start._crook && !may(m, c)) && c.dist >= m.start.range[0] - 0.5 && c.dist <= m.start.range[1] + 1.5);
      return choose(any, c);
    }

    // big scenes at set moments of the fight, two ordinary moves apart at least
    const book = getBook(), hp = boss.hp / boss.maxHp;
    sinceScene++;
    const finale = hp <= 0.13;
    const due = (book.setpieces || []).filter((sc) => hp <= sc.at && !setDone.has(sc.id) && book.get(sc.id)?.start.phase.includes(boss.phase));
    for (const sc of due) {
      const m = book.get(sc.id);
      if (!may(m, c)) continue;      // his hook is broken off, no catch: the scene waits until it has grown back
      // his first answer with the coal in him, and the last scene, do not wait their turn
      if (sinceScene < (sc.at >= 0.5 && boss.phase === 2 ? 0 : finale && sc.at <= 0.13 ? 1 : 3)) continue;
      if (c.dist < m.start.range[0] - 1 || c.dist > m.start.range[1] + 1.5) continue;
      setDone.add(sc.id); sinceScene = 0; return m;
    }
    // a scene never comes by chance before its moment
    const normal = rows.filter((m) => m.start.setpiece === undefined || setDone.has(m.id));

    // THE LIST: answer a habit
    const want = list()?.counterFor?.(c);
    if (want) {
      // a habit costs you, but it never makes a machine of him: no answer comes back until he has done two other things
      const fresh = want.owed ? normal : normal.filter((r) => r.id !== recent[0] && r.id !== recent[1]);
      const best = (book.counters?.[want.key]?.[boss.phase] || []).map((id) => fresh.find((m) => m.id === id)).filter(Boolean);
      const m = best.length && G.rng() < 0.75 ? best[0] : choose(fresh.filter((r) => r.tags.some((g) => want.tags.includes(g))), c);
      if (m) { hunt = null; list().answered(want.key, m.id); return m; }
      if (want.owed) {      // no answer reaches you from here: he walks to where one does (or lets you come)
        const id = (book.counters?.[want.key]?.[boss.phase] || [])[0], st = id && book.get(id)?.start, r = st && !st.minArc && st.range;      // an answer for somebody behind him is not worth waiting for in front
        if (r && !hunt) hunt = { t: 0, lo: r[0] + 0.3, hi: r[1] - 0.4 };
        if (hunt && hunt.t < 3.5) return null;
      }
    }
    return choose(normal, c);
  }

  // ---------- every tick between two moves ------------------------------------------------------------------------------
  function think(dt, c) {
    wait -= dt; quiet -= dt; pressure = Math.max(0, pressure - dt * 0.55);
    if (taunt && (taunt.t += dt) > taunt.dur) taunt = null;

    // drinking in his face
    if (boss.only) heal = null;
    if (heal) {
      heal.t += dt;
      if (!c.healing && heal.t > 0.3) heal = null;
      else if (heal.t > heal.delay && quiet <= 0) {
        const chance = list()?.active?.('healface') ? 0.9 : c.dist < 6 ? 0.45 : 0.3;
        heal = null;
        if (G.rng() < chance) {
          const m = choose([...getBook().values()].filter((r) => fits(r, c) && r.tags.includes('healpunish')), c);
          if (m) { if (list()?.active?.('healface')) list().answered('healface', m.id); go(m); return; }
        }
      }
    }

    if (wait > 0) return;
    if (pend) {      // he has decided, and waits for the beat
      if ((pend.t -= dt) > 0) return;
      const p = pend.m; pend = null;
      if (go(p)) { mood = 'fight'; return; }
    }
    if (taunt && c.dist > 3.2 && taunt.t < taunt.dur - 0.2) return;

    // He writes your new habit down where you can see it. It is an opening, and he knows it.
    if (wantWrite && !boss.only && c.dist < 3.4 && !c.behind && G.time - wantAt > 4 && mood !== 'back') {
      mood = 'back'; moodT = 0; wait = 0.9;       // you never give him room: he makes some
      return;
    }
    if (wantWrite && !boss.only && !c.behind && (c.dist > 3.4 || G.time - wantAt > 5.5) && G.rng() < 0.75) {
      taunt = { clip: 'write_list', t: 0, dur: 2.2 }; wantWrite = null; wait = 2.1; mood = 'hold';
      G.bus.emit('boss:write', {});
      return;
    }

    if (G.time - laughAt < 3 && c.dist > 7 && !boss.only && G.rng() < 0.5) {
      taunt = { clip: 'laugh', t: 0, dur: 3.2 }; laughAt = -9; wait = 2.6; mood = 'hold';
      G.bus.emit('boss:laugh', {});
      return;
    }

    // a breath for both of you after a long run of attacks
    const most = TUNING.boss.maxChain?.[P()] ?? 3;
    if (streak > most && mood !== 'breath' && !boss.only) {
      streak = 0; mood = 'breath'; moodT = 0; wait = rnd(1.1, 1.9); side = G.rng() < 0.5 ? -1 : 1;
      if (G.rng() < 0.4 && c.dist > 5) { taunt = { clip: ['point', 'beckon', 'tap'][Math.floor(G.rng() * 3)], t: 0, dur: 1.7 }; }
      return;
    }

    const m = pick(c);
    if (m) {
      const h = (m.hits || []).reduce((a, b) => (!a || b.t0 < a.t0 ? b : a), null);
      const v = (TUNING.boss.speed?.[P()] || 1) * (m.speed || 1);
      const unseen = outOfSight();
      const w = unseen ? 0.3 : h && !c.healing ? beatWait(G, (h.t0 + Math.min(0.08, (h.t1 - h.t0) / 2)) / v) : 0;
      if (unseen) G.bus.emit('boss:warn', { id: m.id });      // never an unannounced blow from outside the picture
      if (w > 0.02) { pend = { m, t: Math.min(w, 0.35) }; return; }
      if (go(m)) { mood = 'fight'; return; }
    }
    if (mood !== 'approach') { mood = 'approach'; moodT = 0; }
    wait = 0.12;        // look again in a moment, on the way
  }

  function moveEnded(m, c) {
    const [a, b] = TUNING.boss.idle?.[P()] || [0.6, 1.3];
    const openLeft = Math.max(0, (m.dur - m.lastHit) / m.speed);
    // the very first minute of the very first try is a lesson: he leaves you a little more air
    const kind = gentle() ? 0.45 : 0;
    // the more of your habits he knows, the surer he gets; break one and he has to think again
    const known = (list()?.entries?.() || []).filter((e) => !e.good && list().HABITS?.[e.key]?.tags?.length && list().active?.(e.key)).length;
    const sure = 1 - Math.min(0.32, (TUNING.boss.readPace ?? 0) * known);
    wait = Math.max(rnd(a, b) * sure + kind, (TUNING.boss.minOpening ?? 0.85) - openLeft, 0.35);
    if (c.dist < 3 && G.rng() < 0.35) { mood = 'back'; moodT = 0; }
    else if (c.dist > 4 && c.dist < 8 && G.rng() < 0.5) { mood = 'circle'; moodT = 0; side = G.rng() < 0.5 ? -1 : 1; }
    else { mood = 'approach'; moodT = 0; }
  }

  // ---------- his feet ----------------------------------------------------------------------------------------------------
  const out = { x: 0, z: 0, speed: 0, turn: 2.3, clip: null };
  /** Where his feet want to go. He limps when his legs have been cut and towards the end. */
  function walk(dt, c) {
    const w = stepTo(dt, c);
    w.speed *= 1 - 0.15 * (boss.limp || 0);
    return w;
  }
  function stepTo(dt, c) {
    moodT += dt;
    const B = TUNING.boss, dx = Math.sin(c.dirToPlayer), dz = Math.cos(c.dirToPlayer);
    out.turn = boss.phase === 2 ? B.turnRateP2 ?? 2.9 : B.turnRate ?? 2.3;
    out.clip = taunt ? taunt.clip : null;
    if (taunt) out.turn = taunt.clip === 'write_list' ? 0 : 0.5;     // he does not turn away from what he writes
    if (taunt || (quiet > 0 && c.dist < 14)) { out.x = out.z = 0; out.speed = 0; return out; }
    if (mood === 'circle' || mood === 'breath') {
      // keeps his distance and goes round you, eyes on you
      const pull = clamp((c.dist - 5.2) / 2.5, -0.8, 0.8);
      out.x = dz * side + dx * pull; out.z = -dx * side + dz * pull;
      const l = Math.hypot(out.x, out.z) || 1; out.x /= l; out.z /= l;
      out.speed = B.strafeSpeed ?? 1.7;
      if (moodT > 2.6) { mood = 'approach'; moodT = 0; }
      return out;
    }
    if (mood === 'back' && c.dist < 5 && moodT < 1.2) { out.x = -dx; out.z = -dz; out.speed = (B.strafeSpeed ?? 1.7) * 1.1; return out; }
    if (hunt) {
      hunt.t += dt;
      if (hunt.t > 4) hunt = null;
      else if (c.dist < hunt.lo) { out.x = -dx; out.z = -dz; out.speed = (B.strafeSpeed ?? 1.7) * 1.25; return out; }
    }
    // approach: at a walk when he's near, at a run when you try to get away
    out.x = dx; out.z = dz;
    const near = boss.radius + 1.3;
    out.speed = c.dist > (boss.phase === 2 ? 8 : 10.5) ? B.runSpeed ?? 5.6 : c.dist > near ? B.walkSpeed ?? 2.3 : 0;
    return out;
  }

  return {
    think, walk, moveEnded, reset,
    wake(s) { pend = null; wait = Math.max(0.2, s); mood = 'approach'; moodT = 0; streak = 0; },
    /** He hit you twice in a row and you stand far away: he laughs, and it costs him time. */
    landed(hit, c) { if (++gotYou >= 2) { gotYou = 0; laughAt = G.time; } },
    deflected() { streak++; wait += 0.25; gotYou = 0; },
    hurt(hit) { gotYou = 0; pressure = Math.min(6, pressure + (hit?.weight === 'heavy' ? 1.6 : 1)); if (pressure > 3 && !boss.move) wait = Math.min(wait, 0.25); },
    get mood() { return mood; },
    get taunt() { return taunt?.clip || null; },
  };
}
