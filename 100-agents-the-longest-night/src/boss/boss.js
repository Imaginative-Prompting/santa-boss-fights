// @module key=boss order=31
// Saint Nicholas, He Who Keeps the List: the body in the world. The brain (brain.js) decides, this file does:
// it walks him, turns him, plays a move along its timeline, opens its hit windows and reacts to what combat says.
// Pure logic + three.js maths, no DOM: it also runs in node (bots, balance).
import * as THREE from 'three';
import { TUNING } from '../tuning.js';
import { START, ARENA } from '../world/layout.js';
import { createBrain } from './brain.js';
import { loadMoves } from './movebook.js';
import * as react from './react.js';
const { recoil, struck } = react;

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const val = (x, c) => (typeof x === 'function' ? x(c) : x);
const D2R = Math.PI / 180;
const PLAIN = /^(cz|bd|sk|pj)_|^p2_(?!read)/;      // blows without a scene around them

export default function create(G) {
  const T = () => TUNING.boss;
  const boss = {
    pos: new THREE.Vector3(START.boss.x, 0, START.boss.z), yaw: START.boss.yaw, vel: new THREE.Vector3(),
    radius: T().radius || 1.15, height: 4.3,
    hp: T().hp, maxHp: T().hp, phase: 1, poise: T().poise, poiseMax: T().poise,
    move: null,                 // {id, t, stage, hits, row} while he attacks
    staggered: false, dead: false, asleep: false, hidden: false, invuln: false, armored: false,
    lockPoint: new THREE.Vector3(0, 2.9, 0), headPoint: new THREE.Vector3(0, 3.9, 0),
    crozier: { base: new THREE.Vector3(), tip: new THREE.Vector3() },
    sack: { pos: new THREE.Vector3(), r: 0.95 }, sackOpen: false, sackTorn: 0,
    hurtboxes: [
      { a: new THREE.Vector3(), b: new THREE.Vector3(), r: 0.95, part: 'body' },
      { a: new THREE.Vector3(), b: new THREE.Vector3(), r: 0.42, part: 'head' },
      { a: new THREE.Vector3(), b: new THREE.Vector3(), r: 0.45, part: 'legs' },
    ],
    maxR: null,                 // a charge may leave the ring a little (set by the move, cleared at its end)
    gaze: null,                 // [x,y,z]: something in the world he looks at instead of you
    lift: 0,                    // metres the whole man stands higher or (ice!) lower than the snow
    stuck: false,               // held by something (chimney, ice, column): hitting him is fair play
    only: null,                 // practice: repeat this one move
    group: new THREE.Group(), rig: null, bones: null, moveMem: {}, stateT: 0,
  };
  boss.group.name = 'boss';
  G.scene.add(boss.group);

  let book = new Map();          // id -> move row
  let cur = null;                // the running move
  let anim = null;               // the Animator, when it is there
  let standin = null;            // simple body until the sculpted one is in
  let clip = '';
  let q = [];                    // moves that follow without a pause (boss.queue)
  let director = null;           // somebody else holds the strings (boss.takeOver)
  let idleFrame = -9;
  let recoilT = 0, flinchT = 0, transitionAsked = false;
  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), tmp = new THREE.Vector3();

  const dirs = () => { fwd.set(Math.sin(boss.yaw), 0, Math.cos(boss.yaw)); right.set(Math.cos(boss.yaw), 0, -Math.sin(boss.yaw)); };

  // ---------- what everybody may ask about the moment ------------------------------------------------------------
  const c = {
    boss, G, fx: null, list: null, rng: () => G.rng(), player: null,
    dist: 20, angle: 0, behind: false, rolling: false, healing: false, attacking: false, guarding: false,
    landed: false, rolledSince: 0, moveT: 0, far: false,
  };
  let rolledAt = -9;
  G.bus.on('player:roll', () => { rolledAt = G.time; });

  function sense() {
    const p = G.player;
    c.player = p; c.fx = G.fx; c.list = G.list;
    const px = p?.pos ? p.pos.x : 0, pz = p?.pos ? p.pos.z : 16;
    const dx = px - boss.pos.x, dz = pz - boss.pos.z;
    c.dist = Math.hypot(dx, dz);
    const ang = wrap(Math.atan2(dx, dz) - boss.yaw);
    c.angle = ang / D2R;                       // + = his left
    c.behind = Math.abs(c.angle) > 115;
    c.dirToPlayer = Math.atan2(dx, dz);
    const st = p?.state;
    c.rolling = st === 'roll' || st === 'backstep' || G.time - rolledAt < 0.45;
    c.healing = st === 'heal' || st === 'drink' || !!p?.healing;
    c.attacking = st === 'attack' || !!p?.attacking;
    c.guarding = st === 'guard' || st === 'block' || !!p?.guard;
    c.moveT = cur ? cur.t : 0;
    c.far = !!cur && (cur.row.tags || []).includes('gapclose');
    return c;
  }

  // ---------- animation: the real rig if there is one, a plain swinging stick if not ---------------------------
  function play(name, opts = {}) {
    if (!name) return;
    clip = name;
    if (anim) { try { if (!anim.has || anim.has(name)) anim.play(name, opts); } catch (e) { G.report('boss anim ' + name, e); } }
  }
  boss.play = play;
  boss.playClip = play;

  /** World points of the staff and the sack. The Animator writes them if it is there; otherwise the timeline does. */
  const W1 = [0, 0, 0], W2 = [0, 0, 0], W3 = [0, 0, 0];
  function weapons() {
    if (anim) {
      const w = anim.weapon('R', 2.65, W1), b = anim.weapon('R', 0.2, W2);
      boss.crozier.tip.set(w[0] ?? w.x, w[1] ?? w.y, w[2] ?? w.z);
      boss.crozier.base.set(b[0] ?? b.x, b[1] ?? b.y, b[2] ?? b.z);
      const s = anim.weapon('L', -1.1, W3);
      if (!G.sack?.center) boss.sack.pos.set(s[0] ?? s.x, s[1] ?? s.y, s[2] ?? s.z);
    } else standinWeapons();
    if (G.sack?.center) { boss.sack.pos.copy(G.sack.center); boss.sack.r = G.sack.radius || boss.sack.r; }
  }

  // Without a rig the staff swings along the timeline of the move: right to left across the front.
  function standinWeapons() {
    dirs();
    let a = -0.9, up = 0.5, len = 3.2, sackA = 0.7, sackUp = 0.1;
    if (cur) {
      const h = cur.row.hits || [];
      const first = h[0]?.t0 ?? cur.row.windup ?? 0.8;
      const last = h.length ? h[h.length - 1] : null;
      let k = 0;
      if (cur.t < first - 0.25) k = 0; else if (last && cur.t <= last.t1 + 0.05) {
        // position inside the current or next window
        const win = h.find((x) => cur.t <= x.t1 + 0.05) || last;
        k = clamp((cur.t - (win.t0 - 0.12)) / Math.max(0.05, win.t1 - win.t0 + 0.17), 0, 1);
        const idx = h.indexOf(win);
        if (idx % 2) k = 1 - k;
      } else k = 1;
      const useSack = h[0]?.shape === 'sack';
      a = useSack ? -0.9 : -1.5 + k * 3.0;
      sackA = useSack ? 1.4 - k * 2.2 : 0.7;
      sackUp = useSack ? (cur.t < first ? 1.2 : 0.2) : 0.1;
      up = cur.t < first - 0.1 ? 1.1 : -0.3;
    }
    const y = boss.yaw + a;
    boss.crozier.base.copy(boss.pos).addScaledVector(right, -1.0).addScaledVector(fwd, 0.3).setY(2.0);
    tmp.set(Math.sin(y) * Math.cos(up), Math.sin(up), Math.cos(y) * Math.cos(up));
    boss.crozier.tip.copy(boss.crozier.base).addScaledVector(tmp, len);
    const sy = boss.yaw + sackA;
    boss.sack.pos.set(boss.pos.x + Math.sin(sy) * 1.7, 0.95 + sackUp, boss.pos.z + Math.cos(sy) * 1.7);
  }

  function hurtboxes() {
    const [body, head, legs] = boss.hurtboxes;
    const hp = anim?.bone?.('head');
    if (hp?.p) {
      const p = hp.p; head.a.set(p[0], p[1] - 0.1, p[2]); head.b.set(p[0], p[1] + 0.45, p[2]);
      const ch = anim.bone('chest').p, h = anim.bone('hips').p;
      body.a.set(ch[0], ch[1] + 0.3, ch[2]); body.b.set(h[0], h[1] - 0.2, h[2]);
      legs.a.set(h[0], h[1] - 0.3, h[2]); legs.b.set(boss.pos.x, 0.3, boss.pos.z);
    } else {
      body.a.set(boss.pos.x, 1.6, boss.pos.z); body.b.set(boss.pos.x, 3.1, boss.pos.z);
      head.a.set(boss.pos.x, 3.7, boss.pos.z); head.b.set(boss.pos.x, 4.2, boss.pos.z);
      legs.a.set(boss.pos.x, 0.3, boss.pos.z); legs.b.set(boss.pos.x, 1.5, boss.pos.z);
    }
    boss.lockPoint.set((body.a.x + body.b.x) / 2, Math.min(3.0, body.a.y), (body.a.z + body.b.z) / 2);
    boss.headPoint.copy(head.a);
  }

  // ---------- moving through the snow -----------------------------------------------------------------------------
  function turnTo(yaw, rate, dt) {
    const d = wrap(yaw - boss.yaw);
    const step = clamp(d, -rate * dt, rate * dt);
    boss.yaw = wrap(boss.yaw + step);
    return Math.abs(d) - Math.abs(step);
  }
  function stepBy(dx, dz, through) {
    // he never walks through the player: his body stops at arm's length (charges may run through)
    const p = G.player;
    if (!through && p?.pos) {
      const minD = boss.radius + (p.radius || 0.38) + 0.05;
      const nx = boss.pos.x + dx - p.pos.x, nz = boss.pos.z + dz - p.pos.z, nd = Math.hypot(nx, nz);
      const od = Math.hypot(boss.pos.x - p.pos.x, boss.pos.z - p.pos.z);
      if (nd < minD && nd < od) { const k = minD / (nd || 1); dx = p.pos.x + nx * k - boss.pos.x; dz = p.pos.z + nz * k - boss.pos.z; }
    }
    boss.pos.x += dx; boss.pos.z += dz;
    const r = Math.hypot(boss.pos.x, boss.pos.z), max = boss.maxR || cur?.row.maxR || ARENA.bossR || 22;
    if (r > max) { boss.pos.x *= max / r; boss.pos.z *= max / r; }
  }
  boss.stepBy = stepBy;
  boss.turnTo = turnTo;

  // ---------- a move and its timeline --------------------------------------------------------------------------------
  function stageOf(m) {
    const h = m.hits;
    if (!h.length) return m.t < (m.row.windup ?? m.dur) ? 'windup' : 'recover';
    if (m.t < h[0].t0) return 'windup';
    if (m.t <= m.lastHit) return 'active';
    return 'recover';
  }

  boss.start = function start(id, opts = {}) {
    const row = book.get(id);
    if (!row) return false;
    endMove(true);
    const speed = (T().speed?.[boss.phase === 2 ? 'p2' : 'p1'] || 1) * (row.speed || 1);
    const hits = (row.hits || []).slice().sort((a, b) => a.t0 - b.t0);
    const lastHit = hits.reduce((m, h) => Math.max(m, h.t1), 0);
    cur = {
      id, row, t: opts.from || 0, speed, hits, fired: hits.map(() => false), lastHit,
      dur: row.dur || lastHit + (row.recover || 1), branched: 0, chainsAsked: 0, hold: 0, chain: opts.chain || 0,
      quick: !row.tags.includes('slow') && hits.every((h) => h.weight === 'light'),
    };
    boss.moveMem = {};
    boss.move = { id, name: row.name, t: cur.t, stage: 'windup', hits, row };
    boss.stateT = 0; c.landed = false;
    sense();
    play(row.clip || id, { fade: row.fade ?? 0.14, rate: speed, from: cur.t });
    G.bus.emit('boss:move', { id, name: row.name, windup: ((row.windup ?? hits[0]?.t0) || 0) / speed, tags: row.tags || [], chain: cur.chain });
    try { row.on?.start?.(c, cur); } catch (e) { G.report('move ' + id + ' start', e); }
    return true;
  };

  function endMove(interrupted) {
    if (!cur) return;
    const m = cur; cur = null;
    boss.move = null; boss.armored = false; boss.maxR = null;
    try { m.row.on?.end?.(c, interrupted); } catch (e) { G.report('move ' + m.id + ' end', e); }
    if (!interrupted) { G.bus.emit('boss:end', { id: m.id }); brain.moveEnded(m, c); }
  }
  boss.cancel = () => endMove(true);
  /** These run next, back to back, without the brain. */
  boss.queue = (ids) => { q = (ids || []).filter((id) => book.has(id)); };
  /** Somebody else moves him between two moves: d.update(dt) every step until boss.release(). */
  boss.takeOver = (d) => { endMove(true); q = []; boss.vel.set(0, 0, 0); director = d || {}; };
  boss.release = (wait = 0.4) => { director = null; brain.wake(wait); };
  const loseDirector = () => { const d = director; director = null; if (d) try { d.onLost?.(); } catch (e) { G.report('boss director', e); } };
  /** Title and cinematics: he stands, breathes and looks at `look` ([x,y,z] or null). Call it every frame. */
  boss.idle = (dt, look = null) => {
    idleFrame = G.frame;
    if (clip !== 'loco') play('loco', { fade: 0.4, loop: true });
    loco.x = boss.pos.x; loco.z = boss.pos.z; loco.yaw = boss.yaw; loco.dt = dt; loco.tick++; loco.phase = boss.phase; loco.speed = 0; loco.vx = loco.vz = loco.yawRate = 0;
    anim?.setLoco?.(loco); anim?.lookAt?.(look); anim?.update?.(dt, { x: boss.pos.x, y: 0, z: boss.pos.z, yaw: boss.yaw });
    weapons(); hurtboxes();
  };
  Object.defineProperty(boss, 'taken', { get: () => !!director });
  Object.defineProperty(boss, 'queued', { get: () => q.length });

  function runMove(dt) {
    const m = cur, row = m.row, dtRaw = dt;
    if (m.hold > 0) { m.hold -= dt; dt *= 0.08; }      // his weapon bounced off your blade, or he waits for you
    else if (!m.held && c.rolling && G.time - rolledAt < 0.1) {
      // He has seen you roll in panic before. You rolled too early again: he simply lets the blow hang.
      const next = m.hits.find((h, i) => !m.fired[i]);
      const left = next ? (next.t0 - m.t) / m.speed : 0;
      if (next && left > 0.3 && left < 0.85 && next.weight !== 'grab' && G.list?.active?.('panicroll')) {
        const [a, b] = T().lateDelay || [0.18, 0.34];
        m.held = true; m.hold = Math.min(b + 0.12, Math.max(a, 0.62 - left + G.rng() * 0.08));
        G.list.answered?.('panicroll', m.id);
        G.bus.emit('boss:held', { id: m.id, sec: m.hold });
      }
    }
    const quick = boss.phase === 2 && m.quick && m.hits.length && m.t > m.lastHit + 0.12;
    const k = m.speed * dt * (quick ? 1.3 : 1);
    const t0 = m.t; m.t += k; boss.move.t = m.t;
    // the picture follows the clock of the move, whatever stalled it
    if (anim && anim.clipName === (row.clip || m.id) && !anim.hold) { anim.t = t0; anim.rate = dt > 0 ? k / dtRaw : m.speed; }
    sense();

    // turn towards the player, only while the move allows it
    for (const w of row.track || []) if (m.t >= w.t0 && m.t < w.t1) turnTo(c.dirToPlayer, w.rate * D2R, dt * m.speed);

    // the steps that belong to the move
    if (Array.isArray(row.root) && row.root.length) {
      for (const r of row.root) {
        const a = Math.max(t0, r.t0), b = Math.min(m.t, r.t1);
        if (b <= a) continue;
        if (r._fwd === undefined || t0 <= r.t0) r._fwd = val(r.fwd, c) || 0;
        const share = (b - a) / Math.max(0.01, r.t1 - r.t0);
        dirs();
        const f = r._fwd * share, s = (val(r.side, c) || 0) * share;
        stepBy(fwd.x * f + right.x * s, fwd.z * f + right.z * s, row.through);
      }
    } else if (anim?.rootDelta) { stepBy(anim.rootDelta.x || 0, anim.rootDelta.z || 0, row.through); boss.yaw = wrap(boss.yaw + (anim.rootDelta.yaw || 0)); }

    if (row.armor) boss.armored = m.t >= row.armor[0] && m.t < row.armor[1];

    // the hits
    const stage = stageOf(m);
    if (stage !== boss.move.stage) {
      boss.move.stage = stage;
      if (stage === 'recover') G.bus.emit('boss:recover', { id: m.id, left: (m.dur - m.t) / m.speed });
    }
    for (let i = 0; i < m.hits.length; i++) {
      const h = m.hits[i];
      if (m.fired[i] || m.t < h.t0) continue;
      m.fired[i] = true;
      G.bus.emit('boss:active', { id: m.id, hit: i, row: h });
      if (G.combat?.bossHit) G.combat.bossHit(row, h, { speed: m.speed });
    }
    try { row.on?.update?.(c, m.t, dt * m.speed); } catch (e) { G.report('move ' + m.id + ' update', e); m.row = { ...row, on: { ...row.on, update: null } }; }
    if (cur !== m) return;       // the script moved on

    // you are dead: the blow that is under way swings out, and nothing follows it. He has something else to do now.
    const dance = m.id === 'p2_twelve';      // its blows follow each other fast: he breaks it off sooner
    const over = G.state === 'dead' && PLAIN.test(m.id) && (dance || row.start?.setpiece === undefined) && !boss.hidden && !boss.lift && m.hits.every((h) => h.weight !== 'pull');
    if (over) {
      const next = m.hits.find((h, i) => !m.fired[i]);
      const done = m.hits.reduce((a, h, i) => (m.fired[i] ? Math.max(a, h.t1) : a), 0);
      if (m.t > done + (dance ? 0.28 : 0.55) && (!next || next.t0 - m.t > (dance ? 0.12 : 0.4))) { endMove(true); return; }
    }

    // he looks at what you are doing and picks how it goes on
    if (!over) for (const b of row.branch || []) {
      const bit = 1 << (row.branch.indexOf(b) + 1);
      if ((m.branched & bit) || m.t < b.at) continue;
      m.branched |= bit;
      let to = null;
      // no tricks until he knows something about you
      try { to = boss.gentle?.() ? null : b.pick?.(c); } catch (e) { G.report('move ' + m.id + ' branch', e); }
      if (!to) continue;
      const id = book.has(to) ? to : book.has(m.id + to) ? m.id + to : null;
      if (id && boss.start(id, { chain: m.chain })) { G.bus.emit('boss:branch', { from: m.id, to: id }); return; }
      if (!id) play((row.clip || m.id) + to, { fade: 0.1, rate: m.speed, from: m.t });
    }
    (row.chain || []).forEach((ch, i) => {
      const bit = 1 << i;
      if (cur !== m || (m.chainsAsked & bit) || m.t < ch.at || over) return;
      m.chainsAsked |= bit;
      if (m.chain >= (T().maxChain?.[boss.phase === 2 ? 'p2' : 'p1'] || 3)) return;
      if (ch.p !== undefined && G.rng() > ch.p * (G.list?.weight?.(book.get(ch.to)?.tags) || 1)) return;
      try { if (ch.when && !ch.when(c)) return; } catch (e) { G.report('move ' + m.id + ' chain', e); return; }
      if (boss.start(ch.to, { chain: m.chain + 1 })) G.bus.emit('boss:chain', { from: m.id, to: ch.to });
    });
    if (cur === m && m.t >= m.dur) endMove(false);
  }

  // ---------- walking ------------------------------------------------------------------------------------------------
  const loco = { vx: 0, vz: 0, yawRate: 0, phase: 1, dt: 0, speed: 0 };
  function walk(dt) {
    const want = brain.walk(dt, c);     // {x, z (world direction), speed, turn (rad/s)}
    const acc = 5 * dt;
    boss.vel.x += clamp(want.x * want.speed - boss.vel.x, -acc, acc);
    boss.vel.z += clamp(want.z * want.speed - boss.vel.z, -acc, acc);
    stepBy(boss.vel.x * dt, boss.vel.z * dt, false);
    const y0 = boss.yaw;
    turnTo(c.dirToPlayer, want.turn, dt);
    loco.yawRate = wrap(boss.yaw - y0) / dt;
    dirs();
    loco.vz = boss.vel.x * fwd.x + boss.vel.z * fwd.z;
    loco.vx = boss.vel.x * right.x + boss.vel.z * right.z;
    loco.speed = Math.hypot(boss.vel.x, boss.vel.z); loco.phase = boss.phase; loco.dt = dt;
    const name = want.clip || 'loco';          // one gait for standing, walking, running, turning
    if (name !== clip || anim?.done) play(name, { fade: 0.25, loop: !want.clip });
  }

  // ---------- stagger, hits, death (combat decides, he shows it) --------------------------------------------------
  let stagger = null;      // {t, stage:'fall'|'loop'|'riposte'|'rise'}
  /** Brought down by something else than your blade (a column on his head, the ice giving way). */
  boss.stagger = (sec, by = 'trap') => { if (stagger || boss.dead || boss.asleep) return false; G.combat?.breakPoise?.(by, sec); if (stagger && sec) stagger.total = sec; return !!stagger; };
  function startStagger(sec, by) {
    endMove(true);
    boss.staggered = true; stagger = { t: 0, stage: 'fall', total: sec || T().staggerTime || 4 }; q = []; loseDirector();
    boss.vel.set(0, 0, 0);
    play(by === 'column' && anim?.has?.('column_down') ? 'column_down' : 'break_fall', { fade: 0.08 });
  }
  function runStagger(dt) {
    stagger.t += dt;
    const total = stagger.total;
    if (stagger.stage === 'fall' && stagger.t > 1.05) { stagger.stage = 'loop'; play('break_loop', { fade: 0.15, loop: true }); }
    if (stagger.stage === 'riposte' && stagger.t > 1.6) riseUp();
    else if (stagger.stage === 'loop' && stagger.t > total) riseUp();
    else if (stagger.stage === 'rise' && stagger.t > 1.2) {
      stagger = null; boss.staggered = false; boss.poise = boss.poiseMax;
      G.combat?.staggerDone?.();
      brain.wake(0.35);
    }
  }
  function riseUp() { stagger.stage = 'rise'; stagger.t = 0; play('break_rise', { fade: 0.2 }); G.bus.emit('boss:rise', {}); }

  boss.hurt = function hurt(hit = {}) {
    if (boss.dead) return;
    const r = hit.result || 'hit';
    const w = hit.weight === 'heavy' || hit.weight === 'launch' ? 1 : 0.55;
    if (r === 'hit') { if (anim) struck(anim, hit, boss.yaw, !!cur); flinchT = 0.25; }
    else if (r === 'riposte') { anim?.flinch?.(hit.dir ? [hit.dir.x, hit.dir.y, hit.dir.z] : [0, 0, 1], w); }
    if (r === 'landed') { c.landed = true; brain.landed(hit, c); return; }
    if (r === 'deflected') {
      if (cur) { cur.hold = 0.34; recoilT = 0.4; }
      if (anim) recoil(anim, hit);
      brain.deflected(c);
      return;
    }
    if (r === 'stagger') { startStagger(hit.dur, hit.by); return; }
    if (r === 'riposte' && stagger) { stagger.stage = 'riposte'; stagger.t = 0; play((anim && react.riposted?.(anim, hit, boss.yaw)) || 'riposte_hit', { fade: 0.05 }); return; }
    if (r === 'phase') { askPhase(); return; }
    if (r === 'dead') { die(); return; }
    brain.hurt(hit, c);
  };

  // ---------- half way: he eats the coal --------------------------------------------------------------------------------
  function askPhase() {
    if (transitionAsked || boss.phase !== 1) return;
    transitionAsked = true;
    endMove(true); q = []; loseDirector();
    if (stagger) { stagger = null; boss.staggered = false; }
    boss.vel.set(0, 0, 0);
    boss.asleep = true;
    if (G.phase2?.begin) { try { G.phase2.begin(); return; } catch (e) { G.report('phase2.begin', e); } }
    play('p2_short', { fade: 0.15 });
    G.after(1.9, () => G.bus.emit('boss:phase', { n: 2 }));
    G.after(3.6, () => G.bus.emit('p2:end', {}));
  }
  G.bus.on('boss:phase', (e) => {
    if (e?.n === 2 && boss.phase !== 2) {
      boss.phase = 2; boss.poiseMax = T().poiseP2 || boss.poiseMax; boss.poise = boss.poiseMax;
    }
  });
  G.bus.on('p2:end', () => {
    if (!boss.asleep) return;
    boss.phase = 2; boss.asleep = false; G.combat?.phaseDone?.(); brain.wake(0.8);
  });
  boss.setPhase = (n) => { if (n === 2 && boss.phase === 1) { boss.hp = Math.min(boss.hp, boss.maxHp * (T().phase2At || 0.5)); askPhase(); } else if (n === 1) boss.phase = 1; };
  boss.debugPhase2 = () => boss.setPhase(2);
  boss.force = (id) => { if (!book.has(id)) return false; if (stagger || boss.asleep) return false; return boss.start(id); };
  boss.moves = () => [...book.values()];

  function die() {
    if (boss.dead) return;
    boss.dead = true; endMove(true); loseDirector(); stagger = null; boss.staggered = false; boss.asleep = true; boss.vel.set(0, 0, 0);
    if (!G.kill) play('death_stagger', { fade: 0.1, onEnd: () => play('death_kneel', { fade: 0.2 }) });
  }

  boss.teleport = (x, z, yaw) => { boss.pos.set(x, 0, z); if (yaw !== undefined) boss.yaw = yaw; boss.vel.set(0, 0, 0); G.bus.emit('boss:teleport', { pos: boss.pos }); };

  const brain = createBrain(G, boss, () => book);

  // ---------- module ----------------------------------------------------------------------------------------------------
  function buildStandin() {
    standin = new THREE.Group();
    const red = new THREE.MeshStandardMaterial({ color: '#7d1015', roughness: 0.8 });
    const fur = new THREE.MeshStandardMaterial({ color: '#b9bccb', roughness: 1 });
    const iron = new THREE.MeshStandardMaterial({ color: '#33343c', roughness: 0.45, metalness: 0.8 });
    const add = (geo, mat, y, parent = standin) => { const m = new THREE.Mesh(geo, mat); m.position.y = y; m.castShadow = true; parent.add(m); return m; };
    add(new THREE.CapsuleGeometry(0.95, 1.5, 6, 18), red, 2.1);
    add(new THREE.SphereGeometry(0.42, 18, 14), fur, 3.85);
    add(new THREE.ConeGeometry(0.42, 0.9, 16), red, 4.45);
    add(new THREE.TorusGeometry(0.95, 0.16, 8, 24).rotateX(Math.PI / 2), fur, 1.25);
    standin.staff = add(new THREE.CylinderGeometry(0.07, 0.07, 3.4, 8), iron, 0, G.scene);
    standin.bag = add(new THREE.SphereGeometry(0.95, 18, 14), new THREE.MeshStandardMaterial({ color: '#4a3a2c', roughness: 1 }), 0, G.scene);
    boss.group.add(standin);
  }

  Object.assign(boss, {
    async init() {
      book = await loadMoves(G);
      try {
        const { Animator } = await import('../anim/animator.js');
        const a = new Animator('boss', G.clips?.boss || [], null);
        boss.bones = G.bossBody?.bones || null;
        if (boss.bones) a.setBones(boss.bones);
        a.onEvent = (name, data, t, clipName) => G.bus.emit('boss:clip', { clip: clipName, name, data });
        anim = a; boss.rig = a; a.setLoco(loco);
      } catch (e) { G.report('boss animator', e); }
      if (!G.bossBody) buildStandin();
      play('loco', { loop: true });
    },
    fixed(dt) {
      if (boss.dead) { anim?.update?.(dt, boss); weapons(); hurtboxes(); return; }
      sense();
      if (!director) G.list?.watch?.(dt, c);     // while he walks to your cup it is not you who keeps away
      boss.stateT += dt;
      if (boss.phase === 1 && !transitionAsked && boss.hp <= boss.maxHp * (T().phase2At || 0.5) && G.state === 'fight') askPhase();
      if (stagger) runStagger(dt);
      else if (cur) {
        const m = cur;
        m.real = (m.real || 0) + dt;
        try { runMove(dt); } catch (e) { G.report('move ' + m.id, e); if (cur === m) endMove(false); }
        if (cur === m && m.real > m.dur / m.speed + 6) { G.report('move ' + m.id, new Error('ran far past its end, stopped')); endMove(false); }
      }
      else if (director) { try { director.update?.(dt, c); } catch (e) { G.report('boss director', e); boss.release(); } }
      else if (q.length && G.state === 'fight') boss.start(q.shift());
      else if (!boss.asleep && G.state === 'fight') { brain.think(dt, c); if (!cur) walk(dt); }
      if (flinchT > 0) flinchT -= dt;
      if (recoilT > 0) recoilT -= dt;
      anim?.lookAt?.(boss.gaze || (G.player?.pos ? [G.player.pos.x, 1.5, G.player.pos.z] : null));
      loco.x = boss.pos.x; loco.z = boss.pos.z; loco.yaw = boss.yaw; loco.dt = dt; loco.tick = G.tick; loco.phase = boss.phase;
      anim?.setLoco?.(loco);
      anim?.update?.(dt, { x: boss.pos.x, y: 0, z: boss.pos.z, yaw: boss.yaw });
      weapons(); hurtboxes();
    },
    update() {
      // title, menus and cinematics: he goes on breathing (unless somebody else already moves him)
      if (!G.simulating && !G.paused && G.frame - idleFrame > 1) { const f = idleFrame; boss.idle(G.rdt); idleFrame = f; }
      boss.group.position.copy(boss.pos); boss.group.position.y += boss.lift;
      boss.group.rotation.y = boss.yaw;
      boss.group.visible = !boss.hidden;
      if (standin) {
        const { base, tip } = boss.crozier;
        standin.staff.position.copy(base).add(tip).multiplyScalar(0.5);
        tmp.copy(tip).sub(base);
        standin.staff.scale.y = tmp.length() / 3.4;
        standin.staff.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, tmp.normalize());
        standin.bag.position.copy(boss.sack.pos);
        standin.staff.visible = standin.bag.visible = !boss.hidden;
      }
    },
    reset() {
      endMove(true);             // every move cleans up after itself, also when you die in the middle of it
      cur = null; stagger = null; q = []; loseDirector(); boss.only = null; transitionAsked = false; recoilT = flinchT = 0;
      Object.assign(boss, { hp: T().hp, maxHp: T().hp, phase: 1, poise: T().poise, poiseMax: T().poise, move: null, staggered: false, dead: false, asleep: false, hidden: false, invuln: false, armored: false, sackOpen: false, stuck: false, lift: 0, gaze: null, maxR: null, moveMem: {}, stateT: 0 });
      boss.teleport(START.boss.x, START.boss.z, START.boss.yaw);
      brain.reset();
      play('loco', { fade: 0, loop: true });
      sense(); weapons(); hurtboxes();
    },
    state(now) { if (now === 'title') play('loco', { fade: 0.3, loop: true }); },
  });
  return boss;
}
