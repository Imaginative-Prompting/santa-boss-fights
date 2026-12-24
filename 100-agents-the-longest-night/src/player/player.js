// @module key=player order=20
// The knight you play: movement, roll, sword, guard, cocoa, and everything that happens to them.
// Rules of the hand: a press shows in the very next step; a press that comes too early waits in the buffer;
// nothing is ever dropped silently. All numbers come from TUNING.player.
import * as THREE from 'three';
import { TUNING } from '../tuning.js';
import { START as SPOTS } from '../world/layout.js';

const PI = Math.PI, TAU = PI * 2;
const wrap = (a) => { a = (a + PI) % TAU; return a < 0 ? a + PI : a - PI; };
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const PAIR = ['attack', 'heavy'], ALL = ['attack', 'heavy', 'dodge', 'guard', 'heal'];
const FREE = { roll: true, attack: true, heal: true, chain: false }, CHAIN = { roll: true, attack: true, heal: true, chain: true };
const START = { x: SPOTS?.player?.x ?? 0, z: SPOTS?.player?.z ?? 16, yaw: SPOTS?.player?.yaw ?? PI };
const GRAVITY = 21;

export default function create(G) {
  const T = TUNING.player;
  const p = {
    // --- what others read ---
    pos: new THREE.Vector3(START.x, 0, START.z), vel: new THREE.Vector3(), yaw: START.yaw,
    radius: T.radius, height: T.height,
    hp: T.hp, maxHp: T.hp, stamina: T.stamina, maxStamina: T.stamina, flasks: T.heal.flasks, maxFlasks: T.heal.flasks,
    state: 'idle', stateT: 0, move: null, moveId: null, moveT: 0,
    iframes: false, invulnerable: false, rollT: 99, guard: false, guardT: 99, deflecting: false,
    locked: false, sprinting: false, moving: false, grounded: true, exhausted: false, charge: 0, struggle: 0,
    wish: { x: 0, z: 0, mag: 0 },                      // where the player pushes, world space
    turnRate: 0,                                       // rad/s, for leaning
    group: new THREE.Group(), rig: null, anim: null, gait: null,
    sword: { base: new THREE.Vector3(), tip: new THREE.Vector3() },   // the blade you see (trails, sparks)
    blade: { base: new THREE.Vector3(), tip: new THREE.Vector3() },   // the blade that counts (hits): same swing, honest reach
    control: true, god: false,
  };
  p.group.name = 'player';
  G.scene.add(p.group);

  const prev = { x: p.pos.x, y: 0, z: p.pos.z, yaw: p.yaw };
  const knock = new THREE.Vector3(), v = new THREE.Vector3(), dirV = new THREE.Vector3();
  let vy = 0, mercy = 0, combo = 0, comboT = 0, refused = 0, blockStun = 0;
  let rollYaw = 0, rollBack = false, sprintLatch = false, stepDone = 0, stepLen = 0, stepFrom = 0, stepTo = 0;
  let swing = null, swung = false, drank = false, heavyFrom = null, heavyKey = 'heavy', fullCharge = false;
  let landT = 9, downT = 0, landClip = 'b', holder = null, ripFrom = null, ripTo = null, stabbed = false, walk = null, side = 1;

  // ---------- little helpers ----------
  const inp = () => G.input;
  const held = (a) => p.control && !!inp()?.held?.(a);
  const take = (a, w) => p.control && !!inp()?.take?.(a, w);
  // Plays the first of these clips that exists. layer 'upper' = arms only while the legs keep walking.
  let baseLoco = true, over = false;
  const hasClip = (n) => { const a = p.anim; return !a ? false : a.has ? a.has(n) : !!(a.clips?.[n] ?? a.clips?.get?.(n)); };
  function clip(names, o = {}) {
    const a = p.anim; if (!a) return null;
    const list = Array.isArray(names) ? names : [names];
    for (let i = 0; i < list.length; i++) {
      const n = list[i]; if (!hasClip(n)) continue;
      if (o.dur) { const d = a.duration?.(n) || 0, r = d / o.dur; o.rate = d > 0 && Math.abs(r - 1) > 0.02 ? clamp(r, 0.5, 2) : 1; }
      if (o.layer === 'upper' && (o.always || p.moving)) { a.overlay?.(n, { fade: o.fade ?? 0.08, mask: 'upper', rate: o.rate ?? 1 }); over = true; return n; }
      if (o.layer !== 'upper' || !o.always) { if (over && o.layer !== 'upper') clearOver(0.08); }
      a.play(n, { fade: o.fade ?? 0.1, rate: o.rate ?? 1, from: o.at ?? 0, holdAt: o.holdAt, holdFor: o.holdFor }); baseLoco = false; return n;
    }
    return null;
  }
  function clearOver(fade = 0.12) { if (over) { over = false; p.anim?.clearOverlay?.(fade); } }
  function loco(fade = 0.15) { const a = p.anim; if (!a || baseLoco) return; baseLoco = true; if (hasClip('loco')) { a.play('loco', { fade }); p.gait?.resync?.(a); } }
  const boss = () => { const b = G.boss; return b && b.pos && G.state !== 'title' ? b : null; };
  const bossDist = () => { const b = boss(); return b ? Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) : 99; };
  const bossYaw = () => { const b = boss(); return b ? Math.atan2(b.pos.x - p.pos.x, b.pos.z - p.pos.z) : p.yaw; };
  const spend = (n) => {
    if (G.combat?.spend) return G.combat.spend(n) !== false;
    if (p.stamina <= 0) return false;
    p.stamina -= n; return true;
  };
  function refuse() { if (refused <= 0) { refused = 0.35; if (!G.combat?.spend) G.bus.emit('player:exhausted', { pos: p.pos }); } return false; }
  function camYaw() {
    const c = G.cam; if (c && Number.isFinite(c.yaw)) return c.yaw;
    G.camera.getWorldDirection(v); return Math.atan2(v.x, v.z);
  }
  function readWish() {
    const w = p.wish; w.x = w.z = w.mag = 0;
    if (walk) {
      const dx = walk.x - p.pos.x, dz = walk.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d < 0.08) { const done = walk.done; walk = null; done?.(); return w; }
      w.mag = 1; w.x = dx / d; w.z = dz / d; return w;
    }
    const m = p.control && inp()?.move; if (!m) return w;
    const mag = Math.min(1, m.mag ?? Math.hypot(m.x, m.y)); if (mag < 0.05) return w;
    const len = Math.hypot(m.x, m.y) || 1, mx = m.x / len, my = m.y / len, y = camYaw(), s = Math.sin(y), c = Math.cos(y);
    w.mag = mag; w.x = s * my - c * mx; w.z = c * my + s * mx;
    return w;
  }
  function turnTo(yaw, rate, dt) {
    const d = wrap(yaw - p.yaw), m = rate * dt, s = clamp(d, -m, m);
    p.yaw = wrap(p.yaw + s); p.turnRate = s / Math.max(dt, 1e-4); return Math.abs(d) <= m;
  }
  function setState(s) { p.state = s; p.stateT = 0; }

  // Where a swing should go: the boss if you are locked on or roughly aiming at him, else where you push, else ahead.
  function aimYaw() {
    const w = p.wish, want = w.mag > 0.3 ? Math.atan2(w.x, w.z) : p.yaw, b = boss();
    if (!b) return want;
    const by = bossYaw(), d = bossDist(), bell = G.bells?.aimYaw?.(p, d);
    if (bell != null && Number.isFinite(bell)) return bell;
    if (p.locked) return by;
    return d < 6.5 && Math.abs(wrap(by - want)) < (d < 3.5 ? 1.35 : 0.8) ? by : want;
  }

  // ---------- starting things ----------
  function toIdle() { p.move = null; p.moveId = null; p.charge = 0; setState('idle'); clearOver(0.14); loco(0.15); }

  function startRoll(free = false, down = false) {
    const w = readWish(), back = w.mag < 0.2 && !free && !down, R = back ? T.backstep : T.roll;
    if (!free && !spend(R.stam)) return refuse();
    endSwing();
    rollBack = back; rollYaw = back ? wrap(p.yaw + PI) : w.mag < 0.2 ? wrap(p.yaw + PI) : Math.atan2(w.x, w.z);
    p.guard = false; p.move = null; p.moveId = null; p.charge = 0; p.rollT = 0; knock.set(0, 0, 0); comboT = 0;
    setState(back ? 'backstep' : 'roll');
    if (down && hasClip('tech_' + landClip)) clip('tech_' + landClip, { fade: 0.08, dur: R.total });
    else clip(back ? 'backstep' : 'roll', { fade: down ? 0.1 : 0.075, dur: R.total });
    told = false; if (!back) tellRoll();
    return true;
  }

  // What he learns from it: which way, and whether there was anything to dodge. A step back is reported a moment later (see roll()).
  let told = true;
  function tellRoll() {
    if (told) return; told = true;
    const rel = wrap(rollYaw - (boss() ? bossYaw() : p.yaw)), a = Math.abs(rel), m = G.boss?.move;
    const dir = a < PI / 4 ? 'F' : a > PI * 0.75 ? 'B' : rel > 0 ? 'L' : 'R';
    const wind = m && (m.stage === 'windup') ? (m.windup ?? m.row?.windup ?? 0) - (m.t ?? 0) : 0;
    G.bus.emit('player:roll', { dir, early: !m || m.stage === 'recover' || wind > 0.55, back: rollBack, pos: p.pos });
  }

  const LUNGE = { total: 0.74, hit0: 0.13, hit1: 0.25, chain: 0.46, cancel: 0.40, step: 1.7, stam: 0, dmg: 30, posture: 16, reach: 2.5 };
  const buffed = () => (G.combat?.buffT ?? 0) > 0;
  function startAttack(id, o = {}) {
    const m = T.moves[id === 'heavyRelease' ? 'heavy' : id] || (id === 'lunge' ? LUNGE : null); if (!m) return false;
    if (!o.free && !spend(m.stam)) return refuse();
    endSwing(); readWish();
    p.guard = false; p.move = m; p.moveId = id; p.moveT = 0; p.rollT = 99; swung = false; heavyFrom = o.key || 'attack';
    setState('attack');
    const aim = p.aim = aimYaw();
    // Step in: his body stops us, and when he is just out of reach the swing carries a little further.
    const d = bossDist(), near = boss() && Math.abs(wrap(bossYaw() - aim)) < 0.7, gap = d - (G.boss?.radius ?? 1.1) - p.radius - 0.35;
    const reach = buffed() ? 3.2 : 0.6;               // a perfect dodge has earned a leap at him
    stepLen = near ? Math.max(0, Math.min(gap, m.step + clamp(gap - m.step, 0, reach))) : m.step;
    p.stepK = m.step > 0 ? stepLen / m.step : 1;      // how much of the clip's step is really taken: the feet answer to it
    // the feet in the clips are planted against exactly this curve
    if (id === 'sprintAttack') { stepFrom = 0.08; stepTo = 0.38; }
    else if (id === 'lunge') { stepFrom = 0; stepTo = 0.19; }
    else if (id === 'heavyRelease') { stepFrom = 0; stepTo = 0.20; }
    else { stepFrom = Math.max(0, m.hit0 - 0.14); stepTo = stepFrom + 0.20; }
    stepDone = 0;
    clip(id === 'heavyRelease' && fullCharge ? ['heavyFull', 'heavyRelease'] : id, { fade: o.fade ?? 0.07, dur: m.total });
    G.bus.emit('player:attack', { id, step: combo, pos: p.pos });
    return true;
  }
  function startHeavy(key, from = 0) {
    if (from === 0 && !spend(T.moves.heavy.stam)) return refuse();
    if (from > 0) spend(Math.max(0, T.moves.heavy.stam - T.moves.light1.stam));   // the light swing was already paid for
    heavyKey = key; p.guard = false; p.move = T.moves.heavy; p.moveId = 'heavy'; p.moveT = from; p.charge = 0; fullCharge = false; p.rollT = 99;
    setState('charge'); p.stateT = from;
    clip('heavy', { fade: from > 0 ? 0.05 : 0.08, at: from });
    return true;
  }
  function startHeal() {
    if (p.flasks <= 0) {
      if (refused <= 0) {
        refused = 0.8; G.bus.emit('player:noflask', { pos: p.pos });
        if (p.state === 'idle') clip('healEmpty', { fade: 0.1, layer: 'upper', always: true }), guardWait = 0.8, reactWhole = false;
      }
      return false;
    }
    drank = false; p.guard = false; loco(0.1); setState('heal'); clip('heal', { fade: 0.1, layer: 'upper', always: true, dur: T.heal.total });
    G.bus.emit('player:healstart', { pos: p.pos, dist: bossDist() });
    return true;
  }
  function startRiposte() {
    const b = boss(); if (!b) return false;
    const y = Math.atan2(p.pos.x - b.pos.x, p.pos.z - b.pos.z), r = T.moves.riposte.stand ?? 2.05;
    ripFrom = { x: p.pos.x, z: p.pos.z }; ripTo = { x: b.pos.x + Math.sin(y) * r, z: b.pos.z + Math.cos(y) * r };
    stabbed = false; endSwing(); p.guard = false; p.move = T.moves.riposte; p.moveId = 'riposte'; p.moveT = 0;
    setState('riposte'); clip('riposte', { fade: 0.08, dur: T.moves.riposte.total });
    G.bus.emit('player:attack', { id: 'riposte', step: 0, pos: p.pos }); G.bus.emit('player:riposte', { pos: p.pos });
    return true;
  }
  function endSwing() { if (swing?.end) swing.end(); swing = null; if (swung === true) G.bus.emit('player:swingend', { id: p.moveId }); swung = false; }

  // What the player asked for, oldest rule first: getting out beats hitting.
  function actions({ roll, attack, heal, chain } = FREE) {
    if (!p.control) return false;
    const B = TUNING.input;
    const since = Math.min(0.5, p.moveT + 0.02);                    // presses made during this swing are never forgotten
    if (roll && take('dodge', chain ? Math.max(B.bufferRoll, since) : B.bufferRoll)) { if (startRoll()) return true; }
    if (attack) {
      const heavyFirst = inp()?.newest?.(PAIR) === 'heavy';
      for (let i = 0; i < 2; i++) {
        const a = (i === 0) === heavyFirst ? 'heavy' : 'attack';
        // a press made since this swing began always counts: a quick double tap is two swings
        if (!take(a, chain ? Math.max(B.buffer, p.moveT + 0.02) : B.buffer)) continue;
        inp()?.take?.(a === 'heavy' ? 'attack' : 'heavy', 0.12);      // one press of a shared button = one action
        if (G.combat?.canRiposte?.()) { if (startRiposte()) return true; }
        if ((G.combat?.counterT ?? 0) > 0) { combo = 0; if (startAttack('counter', { key: a })) return true; return false; }
        if (a === 'heavy') return startHeavy('heavy');
        if (buffed() && hasMove('lunge')) { combo = 0; return startAttack('lunge', { key: a }); }        // he saw that dodge: fly at him
        if (p.sprinting || (sprintLatch && speed() > T.runSpeed + 0.4)) { combo = 0; return startAttack('sprintAttack', { key: a }); }
        const n = chain || comboT > 0 ? (combo % 3) + 1 : 1; combo = n;
        return startAttack('light' + n, { key: a });
      }
    }
    if (heal && take('heal', chain ? Math.max(B.buffer, since) : B.buffer)) return startHeal();
    return false;
  }
  const hasMove = (id) => !p.anim || hasClip(id);
  const speed = () => Math.hypot(p.vel.x, p.vel.z);

  // ---------- moving ----------
  function drive(dt, max, faceTarget, mulA = 1) {
    const w = p.wish; let sp = 0;
    if (w.mag > 0.05) sp = w.mag < 0.55 ? T.walkSpeed * clamp(w.mag / 0.5, 0.35, 1) : lerp(T.walkSpeed, T.runSpeed, clamp((w.mag - 0.55) / 0.35));
    if (walk) sp = walk.speed;
    sp = Math.min(sp, max);
    if (p.sprinting) sp = T.sprintSpeed;
    else if (faceTarget && sp > 0) { const c = w.x * Math.sin(p.yaw) + w.z * Math.cos(p.yaw); sp *= c > 0.5 ? 1 : c > -0.35 ? T.lockStrafeMul : T.lockBackMul; }
    const tx = w.x * sp, tz = w.z * sp, dx = tx - p.vel.x, dz = tz - p.vel.z, d = Math.hypot(dx, dz);
    const a = (sp > 0.1 ? T.accel : T.decel) * mulA * dt, k = d > a ? a / d : 1;
    p.vel.x += dx * k; p.vel.z += dz * k;
  }
  function collide(dt) {
    // he is solid; while rolling you can slip past his boots
    const b = boss();
    if (b && !holder && p.state !== 'riposte' && p.state !== 'dead' && b.solid !== false) {
      const rolling = p.state === 'roll' && p.stateT < T.roll.i1 + 0.06, r = (b.radius ?? 1.1) * (rolling ? 0.55 : 1) + p.radius;
      let dx = p.pos.x - b.pos.x, dz = p.pos.z - b.pos.z, d = Math.hypot(dx, dz);
      if (d < r) {
        if (d < 1e-3) { dx = Math.sin(p.yaw + PI); dz = Math.cos(p.yaw + PI); d = 1; }
        const push = Math.min(r - d, 8.4 * dt); p.pos.x += dx / d * push; p.pos.z += dz / d * push;
      }
    }
    const list = G.world?.colliders || G.layout?.colliders || G.colliders;
    if (list) for (let i = 0; i < list.length; i++) {
      const c = list[i]; if (!c || c.off || c.broken) continue;
      const dx = p.pos.x - c.x, dz = p.pos.z - c.z, r = c.r + p.radius, d2 = dx * dx + dz * dz;
      if (d2 < r * r && d2 > 1e-6) { const d = Math.sqrt(d2); p.pos.x = c.x + dx / d * r; p.pos.z = c.z + dz / d * r; }
    }
    const R = (G.ARENA_R || 24) - p.radius, d = Math.hypot(p.pos.x, p.pos.z);
    if (d > R && !(walk || G.state === 'intro')) { p.pos.x *= R / d; p.pos.z *= R / d; }
  }

  // The blade that counts: a clean sweep through the arc of the move, exactly while it cuts.
  const ARC = { light1: [-1.15, 1.05, 1.25, .95], light2: [1.2, -1.1, .95, 1.3], light3: [.12, -.05, 2.5, .35], heavyRelease: [.1, -.05, 2.7, .25],
    sprintAttack: [.25, -.1, 2.6, .35], rollAttack: [-1.2, .9, .5, 1.5], counter: [-1.4, 1.3, 1.2, 1.1], lunge: [-.12, .08, 1.25, 1.45], riposte: [0, 0, 1.3, 1.3] };
  function placeBlade() {
    const m = p.move, B = p.blade; let a = 0.6, h = 0.7, reach = 1.2;
    if (m && p.moveId && ARC[p.moveId] && p.state !== 'charge') {
      const A = ARC[p.moveId], u = clamp((p.moveT - m.hit0) / Math.max(0.01, m.hit1 - m.hit0)), e = u * u * (3 - 2 * u);
      a = lerp(A[0], A[1], e); h = lerp(A[2], A[3], e);
      reach = m.reach ?? (p.moveId === 'heavyRelease' ? 2.35 : p.moveId === 'light3' || p.moveId === 'sprintAttack' ? 2.25 : 2.1);
    }
    const y = p.yaw + a, s = Math.sin(y), c = Math.cos(y);
    B.base.set(p.pos.x + s * 0.35, p.pos.y + 1.15, p.pos.z + c * 0.35);
    B.tip.set(p.pos.x + s * reach, p.pos.y + h, p.pos.z + c * reach);
    if (!p.swordNodes) { p.sword.base.copy(B.base); p.sword.tip.copy(B.tip); }
  }

  // ---------- one step of 1/60 s ----------
  function fixed(dt) {
    prev.x = p.pos.x; prev.y = p.pos.y; prev.z = p.pos.z; prev.yaw = p.yaw;
    p.stateT += dt; p.turnRate = 0;
    if (mercy > 0) mercy -= dt; if (comboT > 0) comboT -= dt; if (refused > 0) refused -= dt; if (blockStun > 0) blockStun -= dt;
    if (p.rollT < 99) p.rollT += dt;
    if (guardWait > 0 && (guardWait -= dt) <= 0 && p.state === 'idle') {
      if (reactWhole) loco(0.12);
      if (guardClip) clip('guard', { fade: 0.1, layer: 'upper', always: true }); else clearOver(0.12);
    }
    if (reactWhole && guardWait > 0 && p.state === 'idle' && p.moving && guardWait < 0.2) { reactWhole = false; loco(0.1); }
    p.locked = !!(G.cam?.locked ?? G.cam?.lock ?? false);
    p.exhausted = p.stamina <= 0;
    readWish();
    p.sprinting = false;
    let friction = 0;
    switch (p.state) {
      case 'idle': idle(dt); break;
      case 'roll': case 'backstep': roll(dt); break;
      case 'attack': attack(dt); break;
      case 'charge': charge(dt); break;
      case 'heal': heal(dt); break;
      case 'riposte': riposte(dt); break;
      case 'hurt': case 'guardbreak': case 'stagger':
        friction = 7;
        if (p.state !== 'guardbreak' && p.stateT >= (p.state === 'hurt' ? T.hurt.rollOut : T.hurt.rollOutHeavy ?? 0.5) && take('dodge', p.stateT + 0.02) && startRoll()) break;
        if (p.stateT >= p.hurtDur) toIdle(); break;
      case 'thrown': case 'knockdown': fall(dt); friction = p.pos.y > 0 ? 0.6 : 6; break;
      case 'getup':
        friction = 8;
        if (p.stateT >= T.hurt.getup * 0.62 && take('dodge', Math.max(TUNING.input.bufferRoll, p.stateT + 0.02)) && startRoll()) break;
        if (p.stateT >= T.hurt.getup) { mercy = Math.max(mercy, T.hurt.mercyGetup); toIdle(); } break;
      case 'grabbed': grabbed(dt); break;
      case 'busy': friction = 12; if (p.stateT >= p.busyDur || p.wish.mag > 0.3) { toIdle(); break; } if (!actions(FREE) && held('guard')) toIdle(); break;
      case 'rise': if (p.stateT >= (p.riseDur || 2.2)) toIdle(); friction = 10; break;
      case 'dead': friction = 5; if (p.pos.y > 0) fall(dt); break;
    }
    if (friction) { const k = Math.exp(-friction * dt); p.vel.x *= k; p.vel.z *= k; }
    if (knock.x || knock.z) {
      p.pos.x += knock.x * dt; p.pos.z += knock.z * dt;
      knock.multiplyScalar(Math.exp(-7 * dt)); if (knock.lengthSq() < 0.01) knock.set(0, 0, 0);
    }
    if (p.state !== 'grabbed') { p.pos.x += p.vel.x * dt; p.pos.z += p.vel.z * dt; collide(dt); }
    p.moving = speed() > 0.35;

    const R = p.state === 'roll' ? T.roll : p.state === 'backstep' ? T.backstep : null;
    p.invulnerable = p.god || p.state === 'riposte' || p.state === 'getup' || p.state === 'rise' || p.state === 'dead' || G.state !== 'fight';
    p.iframes = !!(R && p.stateT >= R.i0 && p.stateT <= R.i1);
    p.deflecting = p.guard && p.guardT <= (G.combat?.deflectWindow ?? TUNING.combat.deflectWindow);
    placeBlade();
    animate(dt);
  }
  const gaitIn = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0, locked: false, sprint: false, stamina01: 1, hp01: 1, active: true };
  function animate(dt) {
    if (p.gait) {
      const g = gaitIn; g.x = p.pos.x; g.z = p.pos.z; g.yaw = p.yaw; g.vx = p.vel.x; g.vz = p.vel.z;
      g.locked = p.locked && !p.sprinting && p.control; g.sprint = p.sprinting;
      g.stamina01 = clamp(p.stamina / p.maxStamina); g.hp01 = clamp(p.hp / p.maxHp); g.active = baseLoco && p.grounded;
      const m = G.boss?.move; g.threat = m && m.stage === 'windup' && bossDist() < 9 ? 1 : 0; p.gait.update(dt, g);
    }
    if (p.anim) {
      const b = boss(), h = b?.headPoint, free = p.state === 'idle' || p.state === 'charge' || p.state === 'heal';
      if (h && free && !walk && !p.sprinting && bossDist() < 26) { lookP[0] = h.x; lookP[1] = h.y; lookP[2] = h.z; p.anim.lookAt?.(lookP); } else p.anim.lookAt?.(null);
      at.x = p.pos.x; at.y = p.pos.y; at.z = p.pos.z; at.yaw = p.yaw; p.anim.update(dt, at);
    }
  }
  const lookP = [0, 0, 0], at = { x: 0, y: 0, z: 0, yaw: 0 };

  // Guard: a press raises the blade at once and opens the deflect window; holding keeps it up. A tap is enough for a deflect.
  const wantsGuard = () => held('guard') || (p.control && !!inp()?.buffered?.('guard', TUNING.input.buffer));
  function guardLogic(dt) {
    const was = p.guard, press = take('guard', TUNING.input.buffer);
    if (tapT > 0) tapT -= dt;
    if (press) { p.guardT = 0; tapT = 0.24; }
    const up = held('guard') || tapT > 0 || (was && blockStun > 0);
    if (up && !was) { if (!press) p.guardT = 99; guardOn(0.05); } else if (press) guardOn(0.03); else if (!up && was) guardOff();
    p.guard = up; if (up !== was) G.bus.emit('player:guard', { up, pos: p.pos });
    if (p.guardT < 99 && !press) p.guardT += dt;
  }
  let tapT = 0, guardClip = false, guardWait = 0;
  // legs are always the gait's; the guard is worn on top of it
  function guardOn(fade) { guardClip = true; if (guardWait <= 0) clip('guard', { fade, layer: 'upper', always: true }); }
  function guardOff() { guardClip = false; if (guardWait <= 0) clearOver(0.12); }

  function idle(dt) {
    if (p.control && !walk) {
      if (blockStun > 0.10) { guardLogic(dt); drive(dt, 0, true, 0.5); faceUp(dt); return; }
      if (actions(FREE)) return;
      guardLogic(dt);
    } else { p.guard = false; }
    // sprint: Shift, or keep holding the dodge button
    const w = p.wish, want = p.control && !p.guard && w.mag > 0.35 && (held('sprint') || (held('dodge') && (inp()?.heldTime?.('dodge') ?? 0) > T.roll.move * 0.6));
    if (!want) sprintLatch = false; else if (!sprintLatch && p.stamina > 8) sprintLatch = true;
    if (sprintLatch && p.stamina <= 0) { sprintLatch = false; refuse(); }
    p.sprinting = sprintLatch && want;
    if (p.sprinting && G.state === 'fight') { if (G.combat?.drain) G.combat.drain(T.sprintCost * dt); else p.stamina -= T.sprintCost * dt; }
    const face = !p.sprinting && !walk && (p.locked || p.guard);
    drive(dt, p.guard ? T.walkSpeed * 1.15 : T.runSpeed, face);
    faceUp(dt, face);
  }
  function faceUp(dt, face = p.locked || p.guard) {
    const w = p.wish;
    if (face && boss() && (p.locked || bossDist() < 12)) turnTo(bossYaw(), T.turnRate, dt);
    else if (w.mag > 0.05) { const y = Math.atan2(w.x, w.z), d = Math.abs(wrap(y - p.yaw)); turnTo(y, T.turnRate * (d > 1.6 ? 1.5 : 1), dt); }
  }

  function roll(dt) {
    // Nobody presses a direction and dodge in the same instant: what comes just after still counts.
    const w = p.wish;
    if (w.mag > 0.5 && p.stateT <= 0.09) {
      const y = Math.atan2(w.x, w.z);
      if (rollBack) {
        rollBack = false; rollYaw = y; p.state = 'roll'; clip('roll', { fade: 0.05, dur: T.roll.total, at: p.stateT });
        const more = T.roll.stam - T.backstep.stam; if (more > 0 && p.stamina > more) spend(more); tellRoll();
      }
      else if (p.stateT <= 0.06) rollYaw = y;
    } else if (rollBack && p.stateT > 0.09) tellRoll();
    const R = rollBack ? T.backstep : T.roll, u = clamp(p.stateT / R.total);
    // rolling at him slips you past his boots instead of into them
    const b = boss(), D = b ? bossDist() : 99;
    if (!rollBack && b && D < 3.2 && p.stateT < R.i1 && b.solid !== false) {
      const off = wrap(rollYaw - bossYaw()), need = Math.asin(Math.min(1, ((b.radius ?? 1.1) * 0.55 + p.radius + 0.12) / Math.max(D, 0.6)));
      if (Math.abs(off) < need) rollYaw = wrap(rollYaw + (off < 0 ? -1 : off > 0 ? 1 : side) * Math.min(need - Math.abs(off), 11 * dt));
    }
    // fast out of the press, easing into a run
    const v0 = R.dist / R.total, sp = rollBack ? v0 * (0.2 + 1.6 * (1 - u)) : v0 * (0.42 + 1.16 * (1 - u));
    p.vel.x = Math.sin(rollYaw) * sp; p.vel.z = Math.cos(rollYaw) * sp;
    if (!rollBack) turnTo(rollYaw, 26, dt); else if (p.locked) turnTo(bossYaw(), 6, dt);
    const leap = buffed() && hasMove('lunge');
    if (p.stateT >= (leap ? R.i1 - 0.04 : R.attack) && p.control) {
      if (take('attack', 0.45)) { inp()?.take?.('heavy', 0.12); if (p.locked && !rollBack) p.yaw = wrap(p.yaw + wrap(bossYaw() - p.yaw) * 0.6);
        if (G.combat?.canRiposte?.() && startRiposte()) return; combo = 0; if (startAttack(leap ? 'lunge' : 'rollAttack', { fade: leap ? 0.08 : 0.11 })) return; }
      if (take('heavy', 0.45) && startHeavy('heavy')) return;
    }
    if (p.stateT >= R.roll && take('dodge', TUNING.input.bufferRoll) && startRoll()) return;
    // roll away, then drink: asked for at any moment of the roll
    if (p.stateT >= R.move && p.control && take('heal', p.stateT + 0.02)) { p.rollT = 99; toIdle(); startHeal(); return; }
    if (p.stateT >= R.move - (wantsGuard() ? 0.06 : 0) && (p.wish.mag > 0.2 || wantsGuard())) { p.rollT = 99; toIdle(); return; }
    if (p.stateT >= R.total) { p.rollT = 99; toIdle(); }
  }

  function attack(dt) {
    const m = p.move, id = p.moveId; p.moveT += dt; const t = p.moveT;
    // aim while winding up, commit when it cuts
    if (t < m.hit0) { if (p.locked || boss()) p.aim = p.locked ? aimYaw() : p.aim; turnTo(p.aim, t < m.hit0 * 0.65 ? 12.6 : T.turnRateAttack, dt); }
    // hold the light button through the wind-up and it becomes the heavy (a mouse habit; the controller has a trigger for it)
    if (t < m.hit0 && (t >= 0.18 || t + dt >= m.hit0) && heavyFrom === 'attack' && inp()?.device !== 'pad' && id.startsWith('light')
      && held('attack') && (inp()?.heldTime?.('attack') ?? 0) >= clamp(t - 0.01, 0.16, 0.175)) {
      startHeavy('attack', Math.min(t, T.moves.heavy.windup * 0.6)); return;
    }
    const su = clamp((t - stepFrom) / (stepTo - stepFrom)), sk = su * su * (3 - 2 * su), move = stepLen * (sk - stepDone); stepDone = sk;
    const b = boss(), wall = b && bossDist() - (b.radius ?? 1.1) - p.radius < 0.22 && Math.abs(wrap(bossYaw() - p.yaw)) < 1;
    const k = Math.exp(-14 * dt), fx = Math.sin(p.yaw), fz = Math.cos(p.yaw);
    if (move > 0 && !wall) { p.vel.x = fx * move / dt; p.vel.z = fz * move / dt; } else if (su >= 1) { p.vel.x = p.vel.z = 0; } else { p.vel.x *= k; p.vel.z *= k; }
    if (!swung && t >= m.hit0) {
      swung = true; const full = id === 'heavyRelease' ? p.charge : 0, most = full >= 1 ? 1 : full * 0.7;
      const heavy = id === 'heavyRelease' || id === 'lunge' || id === 'counter' || id === 'light3' || id === 'sprintAttack';
      const dmg = full > 0 ? lerp(m.dmg, m.fullDmg, most) : m.dmg, poise = full > 0 ? lerp(m.posture, m.fullPosture, most) : m.posture;
      G.bus.emit('player:swing', { id, heavy, charge: full, dur: m.hit1 - m.hit0, pos: p.pos, yaw: p.yaw });
      placeBlade();
      swing = G.combat?.swing?.({ id, dmg, poise, posture: poise, dur: m.hit1 - m.hit0, heavy, charged: full >= 1, r: m.r ?? 0.3, blade: p.blade }) || null;
    }
    if (swung && t > m.hit1 + 0.03 && swing !== undefined) { swing = null; if (swung !== 2) { swung = 2; G.bus.emit('player:swingend', { id }); } }
    if (t < 0.09 && take('dodge', 0.09) && startRoll()) return;             // pressed the wrong thing: the first moments forgive
    if (t >= m.cancel) { CHAIN.attack = t >= m.chain; if (actions(CHAIN)) return; if (wantsGuard() && t >= m.cancel + 0.02) { comboT = 0.2; toIdle(); return; } }
    if (t >= Math.max(m.chain, m.cancel) + 0.14 && p.wish.mag > 0.4) { comboT = 0.3; toIdle(); return; }
    if (t >= m.total) { comboT = 0.3; toIdle(); }
  }

  function charge(dt) {
    const m = T.moves.heavy; p.moveT += dt;
    const k = Math.exp(-10 * dt); p.vel.x *= k; p.vel.z *= k;
    turnTo(aimYaw(), p.moveT < m.windup ? 11 : 3.2, dt);
    const t = p.moveT, was = p.charge; p.charge = clamp((t - m.windup) / m.chargeMax);
    if (was < 1 && p.charge >= 1) { fullCharge = true; G.bus.emit('player:charged', { pos: p.pos }); G.input?.rumble?.('light'); }
    if (take('dodge', TUNING.input.bufferRoll) && startRoll()) return;
    if (heavyKey === 'attack') take('heavy', 1);
    if (t >= m.windup && (!held(heavyKey) || t >= m.windup + m.chargeMax + 0.35)) {
      const c = p.charge; combo = 0; startAttack('heavyRelease', { free: true, fade: 0.03, key: 'heavy' }); p.charge = c < 0.12 ? 0 : c;
    }
  }

  function heal(dt) {
    const H = T.heal, t = p.stateT;
    drive(dt, T.walkSpeed * (H.moveMul > 0.6 ? H.moveMul : H.moveMul * 2), p.locked, 0.6); faceUp(dt, p.locked);
    if (!drank && t >= H.at) {
      drank = true;
      if (G.combat?.drink) G.combat.drink(); else { p.flasks--; p.hp = Math.min(p.maxHp, p.hp + H.amount); G.bus.emit('player:heal', { pos: p.pos }); }
    }
    const bail = Math.min(0.35, H.at - 0.2);                          // he comes for you: the cup can wait (nothing is spent)
    if (t < bail && take('dodge', 0.1) && startRoll()) return;
    if (t >= H.cancel && ((take('dodge', t - bail + 0.02) && startRoll()) || actions(FREE))) return;
    if (t >= H.total) toIdle();
  }

  function riposte(dt) {
    const m = p.move; p.moveT += dt; const t = p.moveT, u = clamp(t / 0.22), e = u * u * (3 - 2 * u);
    p.vel.set(0, 0, 0); if (u < 1) { p.pos.x = lerp(ripFrom.x, ripTo.x, e); p.pos.z = lerp(ripFrom.z, ripTo.z, e); }
    turnTo(bossYaw(), 14, dt);
    if (!stabbed && t >= m.hit0) { stabbed = true; G.bus.emit('player:swing', { id: 'riposte', heavy: true, dur: 0.08, pos: p.pos }); G.combat?.riposteHit?.(); }
    if (t >= m.cancel && actions(FREE)) return;
    if (t >= m.total) toIdle();
  }

  function fall(dt) {
    vy -= GRAVITY * dt; p.pos.y += vy * dt;
    if (p.pos.y <= 0) {
      const hard = vy < -5; p.pos.y = 0; vy = 0;
      if (p.state === 'thrown') { setState('knockdown'); clip(['knockdown_' + landClip, 'knockdown'], { fade: 0.05, at: 0.47 }); p.downDur = 0.68; }
      if (!p.grounded) { landT = 0; if (hard) G.bus.emit('player:land', { pos: p.pos, power: 1 }); }
    }
    p.grounded = p.pos.y <= 0;
    // press dodge as you hit the snow and you roll out of the fall instead of lying there
    if (p.grounded && p.hp > 0 && p.state === 'knockdown' && landT < 0.15) {
      landT += dt; if (take('dodge', 0.2) && startRoll(true, true)) { G.bus.emit('player:tech', { pos: p.pos }); return; }
    }
    // lying there: a dodge gets you up with a roll as soon as the body has come to rest
    if (p.grounded && p.hp > 0 && p.state === 'knockdown') { downT += dt; if (downT > 0.35 && take('dodge', downT) && startRoll(false, true)) return; } else downT = 0;
    if (p.state === 'knockdown' && p.grounded && p.stateT >= p.downDur) {
      mercy = T.hurt.getup + T.hurt.mercyGetup; setState('getup'); clip(['getup_' + landClip, 'getup'], { fade: 0.08, dur: T.hurt.getup });
    }
  }

  function grabbed(dt) {
    if (holder) { const h = holder(); if (h) { p.pos.set(h.x, Math.max(0, h.y ?? 0), h.z); if (h.yaw !== undefined) p.yaw = h.yaw; } }
    p.vel.set(0, 0, 0);
    // fighting it helps: every press counts
    let n = 0; for (const a of ALL) if (take(a, 0.1)) n++;
    if (n) { p.struggle = Math.min(1, p.struggle + 0.07 * n); G.bus.emit('player:struggle', { level: p.struggle }); G.input?.rumble?.('light'); }
    if (p.stateT > (holder ? 45 : 4)) p.release();                       // nobody stays in the sack for ever
  }

  // ---------- what is done to the player. Combat has already decided; this only plays it. ----------
  p.hurt = (hit = {}) => {
    if (!hit.result && G.combat?.hitPlayer) return G.combat.hitPlayer(hit);          // raw hit (projectiles): combat decides
    const res = hit.result || 'hit', d = hit.dir;
    dirV.set(d?.x ?? -Math.sin(p.yaw), 0, d?.z ?? -Math.cos(p.yaw)); if (dirV.lengthSq() < 1e-4) dirV.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)); dirV.normalize();
    if (res === 'perfect' || res === 'dodged') return res;
    if (res === 'deflect' || res === 'deflected') {
      // the blade is thrown against the side the weapon comes from
      const lat = dirV.x * Math.cos(p.yaw) - dirV.z * Math.sin(p.yaw); side = lat > 0.22 ? -1 : lat < -0.22 ? 1 : -side;
      tapT = 0; blockStun = 0; knock.addScaledVector(dirV, hit.weight === 'heavy' || hit.weight === 'launch' ? 3.2 : 1.6);
      if (p.state === 'idle') { react([side > 0 ? 'deflectL' : 'deflectR', 'guardHit'], 0.32); }
      p.guardT = 99; return res;
    }
    if (res === 'block') {
      blockStun = hit.weight === 'light' ? 0.22 : 0.34; knock.addScaledVector(dirV, hit.weight === 'light' ? 3.5 : 6);
      react('guardHit', 0.30); p.anim?.flinch?.(dirV, hit.weight === 'light' ? 0.5 : 1); return res;
    }
    endSwing(); p.guard = false; tapT = 0; p.move = null; p.charge = 0; p.rollT = 99; comboT = 0; sprintLatch = false; p.vel.set(0, 0, 0);
    if (hit.dead) { die(hit); return 'dead'; }
    if (res === 'grab') { holder = null; p.struggle = 0; setState('grabbed'); clip('grabbed', { fade: 0.08 }); return res; }
    if (res === 'guardbreak') {
      p.hurtDur = T.hurt.guardBreak; mercy = 0.1; knock.addScaledVector(dirV, 5); setState('guardbreak');
      clip(['guard_break', 'guardBreak', 'stagger'], { fade: 0.06, dur: T.hurt.guardBreak }); return res;
    }
    mercy = T.hurt.mercy;
    const rel = wrap(Math.atan2(-dirV.x, -dirV.z) - p.yaw), a = Math.abs(rel), from = a < PI / 4 ? 'f' : a > PI * 0.75 ? 'b' : rel > 0 ? 'l' : 'r';
    if (hit.weight === 'launch') { launch(dirV, 6.5, 5.2, a < PI / 2); return 'hit'; }
    if (hit.weight === 'heavy') {
      p.hurtDur = T.hurt.heavy; mercy = T.hurt.heavy + 0.1; knock.copy(dirV).multiplyScalar(8.5); setState('stagger');
      clip(from === 'b' ? ['stagger_b', 'stagger'] : ['stagger', 'hitHeavy'], { fade: 0.06, dur: T.hurt.heavy });
      if (from === 'f') p.yaw = wrap(Math.atan2(-dirV.x, -dirV.z));
      return 'hit';
    }
    p.hurtDur = T.hurt.light; knock.copy(dirV).multiplyScalar(4.8); setState('hurt'); clip(['hit_' + from, 'hitLight'], { fade: 0.055, dur: T.hurt.light });
    return 'hit';
  };
  // Standing still the whole body takes the blow; on the move only the arms do.
  function react(names, dur) {
    guardWait = dur; const whole = speed() < 0.6;
    clip(names, { fade: 0.02, layer: whole ? undefined : 'upper', always: !whole }); reactWhole = whole;
  }
  let reactWhole = false;
  function launch(dir, out, up, facing) {
    landClip = facing ? 'b' : 'f'; p.yaw = Math.atan2(facing ? -dir.x : dir.x, facing ? -dir.z : dir.z);
    p.vel.set(dir.x * out, 0, dir.z * out); vy = up; p.pos.y = Math.max(p.pos.y, 0.02); p.grounded = false; p.downDur = T.hurt.knockdown; mercy = T.hurt.knockdown + 0.2;
    setState('knockdown'); clip(['knockdown_' + landClip, 'knockdown'], { fade: 0.06 });
  }
  const OVERHEAD = /^(cz|sk|p2)_(slam|stomp|leap|third)|^chimney_dive/;
  function die(hit) {
    // right under it: flattened, not thrown. The shock wave further out still throws you.
    const under = hit.crush || hit.weight === 'crush' || hit.moveId === 'column' || (OVERHEAD.test(hit.moveId || '') && hit.weight !== 'light' && p.pos.y < 0.1 && bossDist() < 5.4);
    const front = wrap(Math.atan2(-dirV.x, -dirV.z) - p.yaw), blown = !under && (hit.weight === 'heavy' || hit.weight === 'launch');
    p.hp = 0; holder = null; setState('dead'); knock.copy(dirV).multiplyScalar(under ? 1.2 : blown ? 7 : 2.5);
    p.deathKind = under ? 'crush' : blown && Math.abs(front) < PI / 2 ? 'b' : 'f';
    if (blown) { vy = 3.4; p.pos.y = 0.02; p.yaw = wrap(p.deathKind === 'b' ? Math.atan2(-dirV.x, -dirV.z) : p.yaw); }
    clip(['death_' + p.deathKind, 'death'], { fade: 0.06 });
  }

  // The sack: p.hold(() => Vector3) carries the player along, p.release(velocity) lets go.
  p.hold = (fn) => { holder = fn; if (p.state !== 'grabbed') { p.struggle = 0; setState('grabbed'); clip('grabbed', { fade: 0.08 }); } };
  p.release = (vel) => {
    holder = null; if (p.state !== 'grabbed') return;
    const x = vel?.x ?? Math.sin(G.boss?.yaw ?? 0) * 6, z = vel?.z ?? Math.cos(G.boss?.yaw ?? 0) * 6, l = Math.hypot(x, z) || 1;
    if (p.hp <= 0) return;
    dirV.set(x / l, 0, z / l); launch(dirV, l, vel?.y ?? 4.5, true); setState('thrown'); clip(['thrown', 'knockdown_b'], { fade: 0.06 });
  };

  // ---------- cinematics ----------
  // What he is in the middle of he finishes: the blow that kills cuts through, a roll rolls out. Anything open-ended stops here.
  const ENDS = new Set(['dead', 'grabbed', 'thrown', 'knockdown', 'getup', 'hurt', 'stagger', 'guardbreak', 'attack', 'riposte', 'roll', 'backstep', 'heal']);
  p.setControl = (on) => {
    p.control = !!on;
    if (on) { walk = null; inp()?.flush?.(); return; }
    p.guard = false; tapT = 0; if (!ENDS.has(p.state)) { endSwing(); toIdle(); }
  };
  p.cineWalk = (x, z, speed = T.walkSpeed) => new Promise((done) => { walk = { x, z, speed, done }; if (p.state !== 'idle') toIdle(); });
  p.place = (x, z, yaw) => {
    p.pos.set(x, 0, z); prev.x = x; prev.y = 0; prev.z = z; if (yaw !== undefined) { p.yaw = prev.yaw = yaw; }
    p.vel.set(0, 0, 0); knock.set(0, 0, 0); vy = 0;
  };
  p.teleport = (x, z, yaw) => {
    endSwing(); holder = null; walk = null; p.place(x, z, yaw); p.guard = false; tapT = 0;
    if (p.state !== 'dead') toIdle(); G.bus.emit('player:teleport', { pos: p.pos });
  };
  p.busy = (name, dur = 1) => {
    if (p.state !== 'idle') return false;
    endSwing(); p.guard = false; tapT = 0; p.busyDur = dur; setState('busy'); clip(name, { fade: 0.12 }); return true;
  };
  p.rise = () => { setState('rise'); p.riseDur = 2.2; clip('rise', { fade: 0 }); };
  // The art hangs itself in here: p.setSword(nodeAtGuard, nodeAtTip) makes the visible blade follow the real one.
  p.setSword = (base, tip) => { p.swordNodes = { base, tip }; };

  function reset() {
    p.place(START.x, START.z, START.yaw);
    p.hp = p.maxHp = T.hp; p.stamina = p.maxStamina = T.stamina; p.flasks = p.maxFlasks = T.heal.flasks;
    swing = null; swung = false; mercy = 0; comboT = combo = 0; blockStun = tapT = 0; holder = null; walk = null; sprintLatch = false; p.struggle = 0; p.charge = 0;
    p.guard = false; p.guardT = 99; p.rollT = 99; p.move = null; p.moveId = null; p.iframes = false; p.control = true; p.god = false;
    p.grounded = true; p.sprinting = false;
    guardClip = false; guardWait = 0; reactWhole = false; setState('idle'); clearOver(0); baseLoco = false; loco(0);
    placeBlade();
  }

  // ---------- every drawn frame: glide between the steps, so 144 Hz looks like 144 Hz ----------
  function update() {
    const a = clamp(G.alpha ?? 1), g = p.group;
    g.position.set(lerp(prev.x, p.pos.x, a), lerp(prev.y, p.pos.y, a), lerp(prev.z, p.pos.z, a));
    g.rotation.y = prev.yaw + wrap(p.yaw - prev.yaw) * a;
    if (standIn) standIn.update();
  }
  function late() {
    const n = p.swordNodes; if (n) { n.base.getWorldPosition(p.sword.base); n.tip.getWorldPosition(p.sword.tip); }
  }

  // ---------- until the sculpted knight is mounted (or if his file is missing) ----------
  let standIn = null;
  function makeStandIn() {
    const g = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: '#39435c', roughness: 0.8 });
    const steel = new THREE.MeshStandardMaterial({ color: '#c9d4e6', roughness: 0.3, metalness: 0.8 });
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.27, 0.75, 6, 14), dark); body.position.y = 0.78;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), dark); head.position.y = 1.6;
    const hand = new THREE.Group(), blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.15, 0.014), steel); blade.position.y = 0.58; hand.add(blade);
    body.castShadow = head.castShadow = blade.castShadow = true;
    g.add(body, head, hand); p.group.add(g); const q = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    standIn = { group: g, update() {
      const s = p.state, t = p.stateT;
      g.rotation.x = s === 'roll' ? t / T.roll.total * TAU : s === 'dead' ? -Math.min(1.5, t * 3) : s === 'knockdown' ? -1.4 : s === 'getup' ? -1.4 * (1 - clamp(t / T.hurt.getup)) : 0;
      g.position.y = s === 'roll' ? 0.35 * Math.sin(clamp(t / T.roll.total) * PI) : 0;
      p.group.worldToLocal(q.copy(p.blade.base)); hand.position.copy(q);
      p.group.worldToLocal(q.copy(p.blade.tip)); q.sub(hand.position).normalize(); hand.quaternion.setFromUnitVectors(up, q);
    }, dispose() { p.group.remove(g); standIn = null; } };
  }
  let mounted = false, Animator = null, bones = null; const clipEv = {};
  p.setModel = (obj) => { mounted = true; standIn?.dispose(); if (obj && obj.parent !== p.group) p.group.add(obj); };
  p.bindBones = (b) => { bones = b; p.rig = p.rig || {}; p.rig.bones = b; makeAnim(); };
  function makeAnim() {
    if (!Animator) return;
    if (p.anim && bones) p.anim.setBones(bones); else p.anim = new Animator('player', G.clips?.player || [], bones || undefined);
    p.anim.onEvent = (name, data) => { clipEv.name = name; clipEv.data = data; clipEv.pos = p.sword.tip; G.bus.emit('player:clip', clipEv); };
    p.anim.setLoco?.({ gait: p.gait, player: p }); baseLoco = false; over = false; loco(0);
  }

  Object.assign(p, {
    async init() {
      if (!mounted) makeStandIn();
      try {
        const [A, L] = await Promise.all([import('../anim/animator.js'), import('./locomotion.js')]);
        Animator = A.Animator; p.gait = L.createGait({ onStep: (s) => G.bus.emit('player:step', s) }); makeAnim();
      } catch (e) { G.report?.('player animation', e); }
    },
    fixed, update, late, reset,
  });
  // The contract calls state(now, prev), but `state` is the public field others read: listen on the bus instead.
  G.bus.on('state', ({ now }) => {
    inp()?.flush?.();
    if (now === 'won') p.guard = false;
  });
  return p;
}
