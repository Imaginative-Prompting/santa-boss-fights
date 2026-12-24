// SAINT NICHOLAS, KEEPER OF THE LIST - the brain.
// Every attack is a small script (a generator) that owns the clock of its clip: wind-up, the held breath, the commit, the blow, the opening.
// What he picks, how long he holds it and where he aims it depends on what THE LIST (list.js) says about the player.
import * as THREE from 'three';
import { CLIPS } from './moves.js';

const PI = Math.PI, TAU = PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = (a) => { a = (a + PI) % TAU; if (a < 0) a += TAU; return a - PI; };
const rnd = (a, b) => a + Math.random() * (b - a);
const chance = (p) => Math.random() < p;
const V3 = () => new THREE.Vector3();

// what each blow does. reach = distance root->player he wants at the moment of impact, lunge = how far he may step in for it
export const BLOWS = {
  sack_slam:    { dmg: 30, kind: 'heavy', knock: 5.5, reach: 2.6, lunge: 3.2, r: 0.62, guard: 'break', parry: true, posture: 22, slam: { radius: 2.5, power: 1, kind: 'slam' } },
  sack_sweep_r: { dmg: 21, kind: 'heavy', knock: 5.0, reach: 2.15, lunge: 2.8, r: 0.58, guard: 'ok', parry: true, posture: 16 },
  sack_sweep_l: { dmg: 21, kind: 'heavy', knock: 5.0, reach: 2.15, lunge: 2.6, r: 0.58, guard: 'ok', parry: true, posture: 16 },
  sack_spin:    { dmg: 18, kind: 'heavy', knock: 6.0, reach: 2.2, lunge: 1.6, r: 0.60, guard: 'ok', parry: true, posture: 14, again: 0.52 },
  sack_grab:    { dmg: 0, kind: 'grab',  knock: 0.0, reach: 2.2, lunge: 3.4, r: 0.72, guard: 'no', parry: false },
  stomp:        { dmg: 17, kind: 'heavy', knock: 6.5, reach: 1.2, lunge: 0.4, guard: 'ok', parry: false, slam: { radius: 3.1, power: 0.7, kind: 'stomp' } },
  backhand:     { dmg: 15, kind: 'light', knock: 4.5, reach: 1.45, lunge: 1.8, r: 0.5, guard: 'ok', parry: true, posture: 12, hand: 'handL' },
  leap_land:    { dmg: 34, kind: 'launch', knock: 8.0, guard: 'break', parry: false, slam: { radius: 3.6, power: 1, kind: 'land' } },
  cz_slash_r:   { dmg: 20, kind: 'light', knock: 3.5, reach: 2.9, lunge: 3.2, r: 0.24, guard: 'ok', parry: true, posture: 15 },
  cz_slash_l:   { dmg: 20, kind: 'light', knock: 3.5, reach: 2.9, lunge: 3.0, r: 0.24, guard: 'ok', parry: true, posture: 15 },
  cz_overhead:  { dmg: 32, kind: 'heavy', knock: 5.0, reach: 3.1, lunge: 3.4, r: 0.28, guard: 'break', parry: true, posture: 24, slam: { radius: 1.9, power: 0.85, kind: 'slam' } },
  cz_thrust:    { dmg: 27, kind: 'heavy', knock: 6.0, reach: 3.2, lunge: 6.4, r: 0.30, guard: 'break', parry: true, posture: 24 },
  cz_spin:      { dmg: 18, kind: 'heavy', knock: 5.5, reach: 2.6, lunge: 2.0, r: 0.28, guard: 'ok', parry: true, posture: 14, again: 0.44 },
  cz_hook:      { dmg: 8,  kind: 'light', knock: 0.0, reach: 3.2, lunge: 4.6, r: 0.42, guard: 'no', parry: true, posture: 20 },
  ho_ho_ho:     { dmg: 10, kind: 'light', knock: 6.0, guard: 'ok', parry: true, posture: 6 },
  gift:         { dmg: 19, kind: 'heavy', knock: 7.0, guard: 'ok', parry: false },
  coal:         { dmg: 15, kind: 'light', knock: 4.0, guard: 'ok', parry: false },
  fire:         { dmg: 16, kind: 'light', knock: 4.0, guard: 'ok', parry: false },
  coal_rain:    { dmg: 15, kind: 'heavy', knock: 4.0, guard: 'ok', parry: false },
  stampede:     { dmg: 22, kind: 'launch', knock: 8.0, guard: 'break', parry: false },
  sack_grab_hit:{ dmg: 16, kind: 'launch', knock: 6.0, guard: 'no', parry: false },
};
const EIGHT = ['Dasher', 'Dancer', 'Prancer', 'Vixen', 'Comet', 'Cupid', 'Donder', 'Blitzen'];
const PHASE2_AT = 0.62, PHASE3_AT = 0.28;

export function createBoss(ctx) { return new Boss(ctx); }

export class Boss {
  constructor(ctx) {
    this.ctx = ctx;
    this.bus = ctx.bus; this.world = ctx.world; this.vfx = ctx.vfx; this.model = ctx.model; this.anim = ctx.anim;
    this.player = ctx.player; this.list = ctx.list; this.G = ctx.G || {};
    this.pos = V3(); this.yaw = 0; this.radius = 1.0;
    this.hpMax = 3900; this.might = 0.82; this.postureMax = 150;
    this.lockPoint = V3(); this.home = new THREE.Vector3(0, 0, -9);
    this.active = null;               // the blow that can hurt right now
    this.rings = []; this.shots = []; this.falls = []; this.deer = []; this.later = [];
    this.cool = {}; this.shapes = [];
    this.w0 = V3(); this.w1 = V3(); this.p0 = V3(); this.p1 = V3(); this.t0 = V3(); this.t1 = V3();
    this.fx = null; this.hitId = 0; this.time = 0;
    for (const p of ['body', 'chest', 'head', 'legL', 'legR']) this.shapes.push({ a: V3(), b: V3(), r: 0.5, part: p });
    const on = (n, f) => this.bus && this.bus.on(n, f);
    on('p:heal', () => this.sawHeal());
    on('p:charge', () => { if (this.state === 'neutral' && this.dist() < 4.2 && chance(0.35 + 0.4 * this.w('greed'))) this.snap = this.time + 0.28; });
    on('p:swing', () => { this.swungAt = this.time; this.swings = (this.swings || 0) + 1; });
    on('p:dodge', (d) => { this.lastDodge = { t: this.time, side: d && d.side }; });
    on('p:dead', (d) => { this.playerDied(d); });
    on('list:write', () => { this.wantWrite = true; });
    on('deer:broken', (d) => { if (!this.over && this.state !== 'dormant') this.grief = d; });
    this.only = this.G.params && this.G.params.get ? this.G.params.get('move') : null;
    this.reset();
  }

  // ------------------------------------------------------------------------------------------------ life cycle
  reset() {
    this.clearHazards(); if (this.heroHidden) this.showHero(true);
    this.pos.copy(this.home); this.yaw = 0; this.y = 0; this.vy = 0;
    this.hp = this.hpMax; this.phase = 1; this.posture = 0; this.postureHold = 0;
    this.holding = false; this.torn = false; this.pulled = false; this.counting = false; this.countAt = -99;
    this.staggered = false; this.riposting = false; this.invuln = true; this.airborne = false; this.hidden = false;
    this.co = null; this.move = 'idle'; this.state = 'dormant'; this.active = null; this.pending = 0;
    this.cool = {}; this.lastMove = ''; this.worked = {}; this.current = ''; this.walkUntil = 0; this.lastBig = 0; this.bowed = false; this.lastTut = -99; this.bornAt = this.time || 0; this.lowSaid = false; this.grief = null; this.furyT = -99; this.mercy = ''; this.mercyT = 0; this.healPunish = 0; this.recovering = false; this.hitsTaken = 0; this.swings = 0; this.swungAt = -9;
    this.intro = false; this.listUntil = 0; this.sayUntil = 0; this.sayPr = 0; this.parried = 0; this.tagNext = null; this.wantWrite = false; this.heat = 0; this.stringN = 0; this.over = false; this.lastDodge = null; this.snap = 0; this.hurtT = 0; this.told = {};
    this.moving = 0; this.speed = 1; this.t = 0; this.mv = { x: 0, z: 0 };
    this.call('setWeapon', 'sack'); this.call('setRage', 0); this.call('setDissolve', 0); this.call('setPhase', 1); this.candles = [0, 0, 0, 0, 0, 0, 0, 0]; this.call('setCandles', this.candles); this.showL = 0; this.showLT = 0; this.call('showList', 0); this.call('showGift', false); this.call('setBulge', 0);
    if (this.model && this.model.group) this.model.group.visible = true;
    this.play('idle', { fade: 0 });
    this.place(); this.sockets();
  }
  /** the fight is on (after the intro, or at once on a retry). phase: start in a later phase (practice, tests) */
  start(o = {}) {
    this.invuln = false; this.over = false; this.state = 'neutral'; this.co = null; this.intro = false; this.showLT = 0;
    this.cool = { ho: 9, leap: 12, grab: 7, gifts: 3 };
    if (o.phase > 1) this.debugPhase(o.phase);
    if (o.fresh) { const g = this.list && this.list.greeting && this.list.greeting(true); if (typeof g === 'string' && g) this.say('greeting', g, 'calm', 3); }
    this.openT = o.fresh ? 3.4 : 1.8; this.opener = ''; this.walkUntil = this.time + 4.2; this.lastBig = this.time; this.bornAt = this.time;
    const last = this.list && this.list.mem && this.list.mem.last;                  // he opens with whatever killed you last time
    if (last && this.phase === 1) { this.opener = { sack_slam: 'slam', sack_sweep_r: 'sweeps', sack_sweep_l: 'sweeps', sack_spin: 'spin', sack_grab: 'grab', gift: 'gifts', ho_ho_ho: 'ho', leap_land: 'leap' }[last.move] || ''; this.openerUntil = this.time + 14; if (this.opener) this.cool[this.opener] = 0; }
  }
  /** jump into a later phase (practice, tests) */
  debugPhase(ph) {
    ph = clamp(ph | 0, 1, 3); this.phase = ph; this.hp = this.hpMax * (ph === 1 ? 1 : ph === 2 ? PHASE2_AT : PHASE3_AT) - (ph > 1 ? 1 : 0); this.pending = 0;
    this.call('setWeapon', ph > 1 ? 'crozier' : 'sack'); this.call('setPhase', ph); this.call('setRage', ph === 1 ? 0 : ph === 2 ? 0.55 : 1);
    for (let i = 0; i < 8; i++) this.candles[i] = ph > 1 && !this.gone(i) ? 1 : 0; this.call('setCandles', this.candles);
    if (ph > 1) this.emit('boss:phase', { phase: ph, n: ph, quiet: true });
    this.co = null; this.cool = { ho: 6, leap: 5, stampede: 4, coal: 3, grab: 5, gifts: 3 };
  }
  playIntro() { this.state = 'dormant'; this.play('intro', { fade: 0.3 }); this.intro = true; }
  idleTitle() { this.state = 'dormant'; this.play('idle', { fade: 0 }); this.showLT = 1; if (this.anim && this.anim.playUpper) this.anim.playUpper('read_list', { fade: 0.01 }); }   // on the title he is reading about you
  get solid() { return !(this.airborne || this.hidden || this.holding); }
  call(fn, ...a) { try { if (this.model && typeof this.model[fn] === 'function') this.model[fn](...a); } catch (e) { this.bus.report && this.bus.report(e); } }
  emit(n, d) { this.bus.emit(n, d || {}); }
  clearHazards() {
    for (const s of this.shots || []) s.pr && s.pr.remove && s.pr.remove();
    for (const d of this.deer || []) d.fx && d.fx.fade && d.fx.fade();
    this.rings = []; this.shots = []; this.falls = []; this.deer = []; this.later = [];
  }

  // ------------------------------------------------------------------------------------------------ frame
  update(dt) {
    if (!(dt >= 0)) return;
    this.time += dt; this.dt = dt;
    this.t += dt * this.speed;
    this.mv.x = this.mv.z = 0;
    const px = this.pos.x, pz = this.pos.z, py = this.yaw;
    if (this.state !== 'dormant') this.think(dt); else if (this.intro) this.showLT = this.t < CLIPS.intro.look + 0.2 ? 1 : 0;
    // walk on: collisions with the churchyard, then with the player
    if (this.world && this.world.collide && !this.airborne) {
      const bx = this.pos.x, bz = this.pos.z;
      const l = Math.hypot(bx, bz), m = (this.world.radius || 22) - 1.6;
      if (l > m) { this.pos.x *= m / l; this.pos.z *= m / l; }
      if (this.world.smash && (this.active || this.moving > 4)) this.world.smash(this.pos.x, this.pos.z, 1.1, 0.6, Math.sin(this.yaw), Math.cos(this.yaw));
    }
    if (dt > 0) { this.velX = (this.pos.x - px) / dt; this.velZ = (this.pos.z - pz) / dt; this.turnRate = wrap(this.yaw - py) / dt; }
    // pose him
    if (this.anim) { this.anim.speed = this.speed; this.anim.update && this.anim.update(dt, { player: this.player, boss: this }); }
    this.place();
    this.sockets();
    { const want = this.time < (this.listUntil || 0) ? 1 : this.showLT || 0; if (Math.abs(want - this.showL) > 0.001) { this.showL += clamp(want - this.showL, -dt * 5, dt * 5); this.call('showList', this.showL); } }
    this.call('update', dt, { wind: this.world && this.world.wind, player: this.player });
    // hurt
    if (this.active) this.checkBlow(dt);
    this.hazards(dt);
    if (this.list && this.list.update) this.list.update(dt, this);
    // posture bleeds off when he is left alone
    if (this.postureHold > 0) this.postureHold -= dt; else if (!this.staggered) this.posture = Math.max(0, this.posture - dt * (this.phase === 1 ? 5 : 6.5));
    for (const k in this.cool) this.cool[k] -= dt;
    this.hurtT = Math.max(0, this.hurtT - dt);
    const near = 1 - clamp((this.dist() - 3) / 12, 0, 1);
    this.heat = lerp(this.heat, this.state === 'attack' ? 1 : 0.35 + 0.4 * near, 1 - Math.exp(-dt * 1.6));
  }
  think(dt) {
    if (this.pending && !this.over && this.canBreakOff()) { const n = this.pending; this.pending = 0; this.disarm(); this.run(n === 2 ? this.toPhase2() : this.toPhase3()); }
    if (this.grief && !this.over && !this.pending && !this.active && this.canBreakOff() && !this.invuln && !this.staggered && !this.holding && this.state !== 'phase' && this.player.hp > 0) { const g = this.grief; this.grief = null; this.run(this.mourn(g)); }
    if (!this.co) { if (this.over) return; this.run(this.neutral()); }
    let r; try { r = this.co.next(dt); } catch (e) { console.error('[boss script]', this.move, e); r = { done: true }; this.disarm(); }
    if (r.done) { this.co = null; this.disarm(); this.recovering = false; }
  }
  run(gen) { this.co = gen; }
  canBreakOff() { return !this.active && !this.riposting && !this.airborne && this.move !== 'sack_grab_hit'; }
  place() {
    const g = this.model && this.model.group; if (!g) return;
    const gy = this.world && this.world.groundHeight ? (this.world.groundHeight(this.pos.x, this.pos.z) || 0) : 0;
    g.position.set(this.pos.x, gy + this.y, this.pos.z); g.rotation.y = this.yaw; g.visible = !this.hidden;
    g.updateMatrixWorld(true);
  }
  bone(n) { const m = this.model; return m && ((m.bones && m.bones[n]) || (m.sockets && m.sockets[n])) || null; }
  at(n, out, fx = 0, fy = 2, fz = 0) {   // world position of a bone, or a sensible point if the mesh is not there
    const b = this.bone(n);
    if (b && b.matrixWorld) { out.setFromMatrixPosition(b.matrixWorld); if (out.x === out.x && out.y === out.y && out.z === out.z) return out; }
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    return out.set(this.pos.x + fx * c + fz * s, this.y + fy, this.pos.z - fx * s + fz * c);
  }
  sockets() {
    const kn = this.staggered ? 0.7 : 1;
    const [body, chest, head, lL, lR] = this.shapes;
    this.at('hips', body.a, 0, 1.0 * kn, 0); this.at('spine', body.b, 0, 1.9 * kn, 0); body.r = 0.72;
    this.at('spine', chest.a, 0, 1.9 * kn, 0); this.at('chest', chest.b, 0, 2.5 * kn, 0); chest.r = 0.68;
    this.at('head', head.a, 0, 2.9 * kn, 0.13); head.b.copy(head.a); head.b.y += 0.34; head.r = 0.36;
    this.at('legL', lL.a, 0.27, 1.5 * kn, 0); this.at('footL', lL.b, 0.3, 0.1, 0); lL.r = 0.42;
    this.at('legR', lR.a, -0.27, 1.5 * kn, 0); this.at('footR', lR.b, -0.3, 0.1, 0); lR.r = 0.42;
    // the point to lock on to: his chest, but calm (no jitter), and it stays low when he is in the sky
    const ty = this.airborne ? 2.2 : chest.b.y; const k = 1 - Math.exp(-(this.dt || 0.016) * 14);
    this.lockPoint.set(lerp(this.pos.x, chest.b.x, 0.5), this.lockPoint.y ? lerp(this.lockPoint.y, ty, k) : ty, lerp(this.pos.z, chest.b.z, 0.5));
  }
  hurtShapes() { return this.airborne || this.hidden ? [] : this.shapes; }
  hurtCapsules() { return this.hurtShapes(); }

  // ------------------------------------------------------------------------------------------------ geometry
  dist() { const p = this.player.pos; return Math.hypot(p.x - this.pos.x, p.z - this.pos.z); }
  aim() { const p = this.player.pos; return Math.atan2(p.x - this.pos.x, p.z - this.pos.z); }
  off() { return wrap(this.aim() - this.yaw); }                               // signed angle to the player, + = to his left
  face(dt, rate, yaw = this.aim()) { const d = wrap(yaw - this.yaw); const m = rate * dt; this.yaw = wrap(this.yaw + clamp(d * Math.min(1, dt * 9), -m, m)); }
  go(dist, yaw = this.yaw) { this.pos.x += Math.sin(yaw) * dist; this.pos.z += Math.cos(yaw) * dist; }
  /** where the player is about to be, if he does what he always does. side: +1 = the player's left (seen by the player, facing the boss) */
  habitAim(metres) {
    const h = this.list && this.list.habit ? this.list.habit() : null;
    if (!h || h.w <= 0.05 || (h.dir !== 'left' && h.dir !== 'right' && h.dir !== 'back')) return null;
    const p = this.player.pos, a = this.aim();
    if (h.dir === 'back') return { yaw: a, extra: metres * h.w, w: h.w, dir: h.dir };
    // facing him, the player's left is his right: -X when he looks down +Z
    const s = h.dir === 'left' ? -1 : 1, k = metres * h.w;
    const x = p.x + Math.cos(a) * s * k, z = p.z - Math.sin(a) * s * k;
    return { yaw: Math.atan2(x - this.pos.x, z - this.pos.z), extra: 0, w: h.w, dir: h.dir };
  }

  // ------------------------------------------------------------------------------------------------ script helpers
  play(name, { fade = 0.18, speed = 1, start = 0 } = {}) {
    this.clip = name; this.t = start; this.speed = speed;
    if (this.anim && this.anim.play) this.anim.play(name, { fade, speed, start });
  }
  loop(name, fade = 0.3, speed = 1) { if (this.clip !== name) this.play(name, { fade, speed }); else this.speed = speed; }
  *until(t, fn) { while (this.t < t) { if (fn) fn(this.dt); yield; } }
  *wait(s, fn) { while (s > 0) { s -= this.dt; if (fn) fn(this.dt); yield; } }
  w(id) { return this.list && this.list.w ? this.list.w(id) || 0 : 0; }
  get tempo() { return (this.phase === 1 ? 1 : this.phase === 2 ? 1.04 : 1.12) * (this.time < this.furyT ? 1.1 : 1); }
  /** the stone of one of the eight is broken: that one does not run again tonight */
  gone(i) { return !!(this.world && this.world.deerAlive && !this.world.deerAlive(EIGHT[i])); }
  say(id, text, mood = 'calm', pr = 1) {
    if (this.time < this.sayUntil && pr <= this.sayPr) return false;
    const dur = 0.9 + text.length * 0.068; this.sayUntil = this.time + dur + 0.7; this.sayPr = pr;
    this.emit('boss:say', { id, text, mood, dur, secs: dur, pos: this.lockPoint }); return true;
  }
  arm(name, o = {}) {
    const b = BLOWS[name];
    this.active = { name, b, id: 'b' + (++this.hitId), t: 0, turn: 0, has: false, weapon: o.weapon ?? !b.slam, tag: o.tag || null, r: b.r || 0.4 };
    this.emit('boss:swing', { name, clip: this.clip, kind: b.kind });
  }
  disarm() { if (this.active) { const n = this.active.name; this.active = null; this.emit('boss:swingEnd', { name: n }); } }

  /** One blow of a weapon, from wind-up to the moment he may move on. */
  *swing(name, o = {}) {
    const c = CLIPS[name], b = BLOWS[name], hit = c.hits[0], sp = (o.speed || 1) * this.tempo;
    this.state = 'attack'; this.move = name; this.recovering = false;
    this.play(name, { fade: o.fade ?? 0.16, speed: sp, start: o.start || 0 });
    this.emit('boss:move', { name, clip: name, kind: b.kind });
    if (b.kind === 'grab') this.emit('boss:danger', { name, kind: 'grab', pos: this.lockPoint });
    const want = () => this.dist() - (o.reach ?? b.reach);
    // wind-up: he follows you
    yield* this.until(c.hold, (dt) => { this.face(dt, o.turn ?? 3.4); if (o.approach) this.go(clamp(want(), 0, o.approach * dt)); });
    // the held breath: this is what beats a panic roll
    let hold = Array.isArray(o.hold) ? this.held(o.hold[0], o.hold[1]) : o.hold || 0, tag = o.tag || null;
    if (hold > 0 && !tag && this.w('panic') > 0.15) tag = 'panic';
    if (hold > 0) {
      let told = false;
      while (hold > 0) { hold -= this.dt; this.speed = 0.06; this.face(this.dt, 2.0); if (!told && hold < 0.13) { told = true; this.emit('boss:tell', { name, pos: this.at('gripR', this.t0, -0.7, 2, 0.5).clone() }); } yield; }
      this.speed = sp;
    }
    // commit: step in, aim (at the habit if the List knows one)
    let yaw = null, extra = 0;
    if (o.lead) { const h = this.habitAim(o.lead); if (h && chance(0.25 + 0.65 * h.w)) { yaw = h.yaw; extra = h.extra; tag = 'habit'; } }
    const need = clamp(want() + extra, -0.9, o.lunge ?? b.lunge), T = Math.max(0.05, hit[0] - c.hold); let gone = 0;
    yield* this.until(hit[0], (dt) => { const s = need * Math.min(1, dt * this.speed / T); if (Math.abs(gone) < Math.abs(need)) { this.go(s, this.yaw); gone += s; } this.face(dt, o.commitTurn ?? 1.9, yaw ?? undefined); });
    // the blow
    this.arm(name, { tag });
    if (b.slam) { this.active.weapon = true; }
    yield* this.until(hit[1], (dt) => { if (o.drive) { this.go(o.drive * dt); this.face(dt, o.driveTurn ?? 0.6); } });
    if (b.slam && !(this.active && this.active.landed === 'deflected')) this.crash(b, name, tag);      // turned aside: it never reaches the ground
    const landed = this.active && this.active.landed;
    this.disarm();
    // the opening
    this.recovering = true; this.recoverHits = 0;
    const end = o.last ? c.dur * 0.97 : c.cancel;
    if (o.last) this.state = 'recover';
    while (this.t < end) { if (o.last && this.greedy()) { yield* this.punishGreed(); return landed; } if (o.last && this.t > c.cancel) this.face(this.dt, 1.2); yield; }
    this.recovering = false;
    return landed;
  }
  /** a blow that ends in the ground */
  crash(b, name, tag) {
    const p = V3();
    if (name === 'stomp') this.at('footR', p, -0.3, 0, 0.7);
    else if (name === 'leap_land') p.copy(this.pos);
    else if (name.startsWith('cz')) { this.at('crozierTip', p, 0, 0, 2.9); }
    else this.at('sackTip', p, 0, 0, 2.6);
    p.y = 0;
    this.emit('boss:impact', { pos: p, point: p, radius: b.slam.radius, power: b.slam.power, kind: b.slam.kind, name });
    if (this.phase === 3 && name === 'cz_overhead') this.fireLine(p, this.yaw);
    const q = this.player.pos, d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < b.slam.radius + 0.2 && this.active && !this.active.landed) this.strike(this.active, p);
  }
  fireLine(p, yaw, n = 5) {
    const cam = this.G.camera && this.G.camera.position;
    for (let i = 1; i <= n; i++) {
      const x = p.x + Math.sin(yaw) * 2.1 * i, z = p.z + Math.cos(yaw) * 2.1 * i; if (Math.hypot(x, z) > (this.world.radius || 22)) break; if (cam && Math.hypot(x - cam.x, z - cam.z) < 2.6) break;   // never in the lens
      const T = 0.3 + i * 0.13; if (this.vfx && this.vfx.firePillar) this.vfx.firePillar(new THREE.Vector3(x, 0, z), { delay: T, radius: 0.85, duration: 0.2 });
      this.falls.push({ x, z, t: T, r: 0.9, id: 'f' + (++this.hitId), kind: 'fire' });
    }
    this.emit('boss:fire', { pos: p, yaw, n });
  }
  *stringOf(steps) {
    for (let i = 0; i < steps.length; i++) {
      const [name, o = {}] = steps[i];
      let last = i === steps.length - 1;
      if (!last && i > 0 && this.dist() > (o.max || 7.5)) last = true;                    // you got away: he does not flail at the air
      if (i > 0 && Math.abs(this.off()) > 2.3 && name !== 'stomp' && !name.endsWith('spin')) { // you are behind him: the string turns into something that reaches you
        yield* this.swing(this.phase === 1 || chance(0.4) ? 'stomp' : 'cz_spin', { last: true, tag: 'behind' }); return;
      }
      yield* this.swing(name, { ...o, last });
      if (last) break;
    }
  }

  // ------------------------------------------------------------------------------------------------ what the List does to him
  /** how long he keeps a swing in the air. grows with every panicked roll */
  held(base = 0.12, max = 0.5) { const w = this.w('panic') + Math.min(0.3, this.parried * 0.1); if (!chance(base + 0.62 * w)) return 0; return rnd(0.22, max) + 0.28 * w; }
  greedy() {
    const w = this.w('greed'), need = w > 0.55 ? 2 : 3;
    if (this.recoverHits < need || this.staggered) return false;
    if (w > 0.3 && this.counting) { if (this.recoverHits < 3) return false; this.recoverHits = 0; return true; }   // he counted. he keeps his word
    this.recoverHits = 0; return chance(0.22 + 0.5 * w);
  }
  *punishGreed() {
    this.counting = false;
    this.disarm(); this.recovering = false;
    if (Math.abs(this.off()) > 1.7) yield* this.swing('stomp', { last: true, tag: 'greed', speed: 1.1 });
    else yield* this.swing('backhand', { tag: 'greed', turn: 7 });
    this.after = 0.25;
  }
  sawHeal() {
    if (this.state === 'dormant' || this.over || this.staggered) return;
    const w = this.w('heal'); const d = this.dist();
    if (d < 15 && chance(0.4 + 0.6 * w)) this.healPunish = { t: this.time + 0.22, until: this.time + 1.3 };
  }
  pick(a) { return a[(Math.random() * a.length) | 0]; }

  // ------------------------------------------------------------------------------------------------ between blows: he walks, watches, writes
  *neutral() {
    this.state = 'neutral'; this.move = 'neutral'; this.disarm();
    const eager = (this.phase === 1 ? 1.05 : this.phase === 2 ? 0.95 : 0.7) * (this.time < this.furyT ? 0.4 : 1);
    let wait = this.openT || (this.after ?? rnd(0.35, 1.05) * eager * (1 - 0.4 * this.w('rude'))); this.openT = 0; this.after = undefined;
    const idle = this.phase === 1 ? 'idle' : 'idle2', walk = this.phase === 1 ? 'walk' : 'walk2';
    let side = chance(0.5) ? 1 : -1, strafe = 0, long = 0;
    for (;;) {
      const dt = this.dt, d = this.dist(), a = this.off(), aa = Math.abs(a);
      wait -= dt; long += dt;
      if (this.player.st < 18) wait -= dt * 2.2 * this.w('tired');                     // he hears you panting
      if (this.time - this.swungAt > 5) wait -= dt * 1.4 * this.w('sloth');
      if (this.wantWrite && !this.active) { this.wantWrite = false; if (d > 3 && this.anim && this.anim.playUpper) { this.anim.playUpper('write_list', { fade: 0.25 }); this.writing = this.time + 1.7; this.listUntil = this.time + 1.75; } }
      if (this.healPunish && this.time > this.healPunish.t) { const h = this.healPunish; this.healPunish = 0; if (this.time < h.until && this.player.hp > 0) { yield* this.punishHeal(); return; } }
      if (this.snap && this.time > this.snap) { this.snap = 0; if (d < 4.2 && aa < 1.4) { yield* this.stringOf(this.phase === 1 ? [['backhand', { turn: 6 }], ['sack_sweep_r', {}]] : [['cz_slash_l', { speed: 1.12 }], ['cz_slash_r', {}]]); return; } }
      this.face(dt, aa > 1.6 ? 3.6 : 2.6);
      const keep = this.phase === 1 ? 3.3 : 3.8, coward = this.w('coward');
      if (d > keep + (this.moving ? 0 : 0.9)) {
        const runIt = d > (this.phase === 1 ? 11 - 5 * coward : 8.5 - 3 * coward) && this.time > this.walkUntil;
        const v = runIt ? 6.3 : (this.phase === 1 ? 2.2 : 2.9) + 0.6 * coward;
        this.moving = lerp(this.moving, v, 1 - Math.exp(-dt * 5));
        this.go(this.moving * dt, lerp(this.yaw, this.yaw, 1));
        this.loop(runIt ? 'run' : walk, 0.25, this.moving / (CLIPS[runIt ? 'run' : walk].speed));
        strafe = 0;
      } else if (d < keep && wait > 0.35 && aa < 1) {
        // circles you, never quite still
        if (strafe <= 0) { strafe = rnd(0.7, 1.6); side = chance(0.5) ? 1 : -1; }
        strafe -= dt; this.moving = lerp(this.moving, 1.35, 1 - Math.exp(-dt * 4));
        const back = d < 2.0 ? 0.9 : 0;
        this.go(this.moving * dt, this.yaw + side * PI / 2); if (back) this.go(-back * dt);
        this.loop(side > 0 ? 'strafe_l' : 'strafe_r', 0.3, this.moving / 1.6);
      } else { this.moving = lerp(this.moving, 0, 1 - Math.exp(-dt * 8)); this.loop(idle, 0.35, 1); }
      if (wait <= 0 && this.only && this.player.hp > 0 && aa < 1.2 && (d < 6.5 || /gifts|ho|leap|coal|stampede|hook|thrust/.test(this.only))) { const g = this.one(this.only); if (g) { this.current = this.only; yield* g(); return; } }
      if (wait <= 0 && !this.only && this.player.hp > 0 && this.player.state !== 'dead') {
        if (wait <= 0 && !this.only && !this.bowed && d > 3 && d < 9 && aa < 0.7 && this.time - this.bornAt > 22 && this.list && this.list.worthy && this.list.worthy() && this.player.hp > 0) { this.moving = 0; yield* this.bow(); return; }
        if (d > 11 && this.w('coward') > 0.2 && this.time - this.lastTut > 25 && chance(0.4)) { this.moving = 0; yield* this.tut(); return; }
        const m = this.choose(d, a, long); if (m) { this.moving = 0; this.lastMove = this.current = m.id; if (/^(ho|leap|stampede|hook|gifts|coal|spin|grab)$/.test(m.id)) this.lastBig = this.time; if (m.cd) this.cool[m.key || m.id] = m.cd; yield* m.go(); return; }
      }
      yield;
    }
  }
  /** tests: index.html?auto=1&move=grab shows one move again and again */
  one(id) {
    return { sweeps: () => this.stringOf([['sack_sweep_r'], ['sack_sweep_l'], ['sack_slam', { hold: 0.3 }]]), slam: () => this.stringOf([['sack_slam', { lead: 1.7 }]]), grab: () => this.grab(), stomp: () => this.stringOf([['stomp']]), backhand: () => this.stringOf([['backhand']]),
      spin: () => this.spin(), gifts: () => this.throwGifts(), ho: () => this.hoHoHo(), leap: () => this.chimney(), slashes: () => this.stringOf([['cz_slash_r'], ['cz_slash_l'], ['cz_overhead', { hold: 0.3 }]]), overhead: () => this.stringOf([['cz_overhead']]),
      czspin: () => this.czSpin(), thrust: () => this.stringOf([['cz_thrust']]), hook: () => this.hook(), coal: () => this.throwCoal(), stampede: () => this.stampede(), leap2: () => this.chimney(2) }[id];
  }
  ready(k) { return !(this.cool[k] > 0); }
  choose(d, a, long) {
    const aa = Math.abs(a), P = this.phase, L = (id) => this.w(id), opts = [];
    const since = this.time - (this.lastBig || 0), big = clamp((since - 7) / 9, 0.15, 3.2);
    const add = (id, w, go, cd = 0, key) => { if (id === 'ho' || id === 'leap' || id === 'stampede' || id === 'hook' || id === 'gifts' || id === 'coal' || id === 'spin' || id === 'grab') w *= big; if (w > 0 && this.ready(key || id)) opts.push({ id, w: (id === this.lastMove ? w * 0.3 : w) * (1 + 0.4 * Math.min(3, this.worked[id] || 0)), go, cd, key }); };
    const behind = aa > 1.9, close = d < 3.4, mid = d < 6.2, far = d >= 8.5;
    const lead = 1.7, hab = this.list && this.list.habit ? this.list.habit() : { dir: '', w: 0 };
    // which side does the sweep start from? one that travels WITH the way you always roll
    const withRoll = hab.w > 0.2 && hab.dir === 'left' ? 'l' : hab.w > 0.2 && hab.dir === 'right' ? 'r' : null;
    if (behind && d < 4.5) {
      add('stomp', 3 + 3 * L('behind'), () => this.stringOf([['stomp', { tag: 'behind' }], ['sack_sweep_r', {}]].slice(0, P === 1 && chance(0.4) ? 2 : 1)));
      if (P === 1) add('spin', 1.4, () => this.spin(), 6); else add('czspin', 2.2, () => this.czSpin(), 5);
      if (opts.length) return this.roll(opts);
    }
    if (aa > 1.2) return null;                        // he turns first
    if (P === 1) {
      if (mid) {
        const first = withRoll && chance(0.75) ? 'sack_sweep_' + withRoll : 'sack_sweep_r', second = first.endsWith('r') ? 'sack_sweep_l' : 'sack_sweep_r';
        const n = this.hp < this.hpMax * 0.85 ? 3 : 2, tg = withRoll && first.endsWith(withRoll) ? 'habit' : null;
        add('sweeps', 3.2, () => this.stringOf([[first, { hold: [0.1, 0.5], tag: tg }], [second, { fade: 0.12 }], ['sack_slam', { hold: [0.3, 0.6], lead }]].slice(0, chance(0.55) ? n : 1 + (chance(0.6) ? 1 : 0))));
        add('slam', 2.8, () => this.stringOf([['sack_slam', { hold: [0.2, 0.55], lead }], ['sack_sweep_l', {}]].slice(0, chance(0.35) ? 2 : 1)));
        add('grab', 0.9 + 3.2 * L('turtle') + 0.8 * L('sloth'), () => this.grab(), 15 - 5 * L('turtle'));
      }
      if (close) add('stomp', 0.9 + 1.4 * L('behind'), () => this.stringOf([['stomp', {}]]), 4);
      if (d > 2.4 && d < 8) add('spin', 1.1, () => this.spin(), 8);
      if (d > 4.2) add('gifts', 1.8 + 1.6 * L('coward') + 3.5 * L('early'), () => this.throwGifts(), 8);
      add('ho', 1.3, () => this.hoHoHo(), 24);
      add('leap', (d > 7.5 ? 1.4 : 0.6) + 3 * L('coward'), () => this.chimney(), 20 - 9 * L('coward'));
      if (far && long > 1.6) add('slamrun', 1.2, () => this.stringOf([['sack_slam', { approach: 5.5, lunge: 4.2, lead }]]));
    } else {
      const three = P === 3;
      const first = withRoll && chance(0.75) ? 'cz_slash_' + withRoll : chance(0.6) ? 'cz_slash_r' : 'cz_slash_l', second = first.endsWith('r') ? 'cz_slash_l' : 'cz_slash_r';
      const tg = withRoll && first.endsWith(withRoll) ? 'habit' : null;
      if (mid) {
        add('slashes', 3.2, () => {
          const s = [[first, { hold: [0.08, 0.35], tag: tg }], [second, { fade: 0.1 }]];
          const r = Math.random();
          if (r < 0.4) s.push(['cz_overhead', { hold: [0.35, 0.55], lead }]);
          else if (r < 0.65) s.push(['cz_thrust', { hold: [0.2, 0.4], lead: 1.3 }]);
          else if (three || r < 0.8) s.push([first, { hold: [0.3, 0.5] }], ['cz_spin', { max: 6 }]);
          return this.stringOf(s);
        });
        add('overhead', 2.0, () => this.stringOf([['cz_overhead', { hold: [0.25, 0.6], lead }], [second, {}], ['cz_spin', {}]].slice(0, three && chance(0.6) ? 3 : chance(0.4) ? 2 : 1)));
        add('czspin', 1.2, () => this.czSpin(), 6);
      }
      if (d > 3.6 && d < 10.5) add('thrust', 2.6 + 1.2 * L('coward'), () => this.stringOf([['cz_thrust', { hold: [0.15, 0.4], lead: 1.3 }], ['cz_slash_l', {}], ['cz_overhead', { hold: [0.3, 0.5], lead }]].slice(0, chance(0.5) ? 1 : three ? 3 : 2)), 3);
      if (d > 3.0 && d < 8.5) add('hook', 1.5 + 2.6 * L('coward') + 1.4 * L('turtle'), () => this.hook(), 10 - 4 * L('coward'));
      if (d > 4.5) add('coal', 1.6 + 1.2 * L('coward') + 1.5 * L('early'), () => this.throwCoal(), 7);
      add('ho', 1.0, () => this.hoHoHo(), 26);
      add('leap', (d > 5 ? 1.6 : 0.9) + 2.6 * L('coward'), () => this.chimney(three && chance(0.6) ? 2 : 1), 13 - 5 * L('coward'));
      add('stampede', EIGHT.every((n, i) => this.gone(i)) ? 0 : d > 4 ? 2.2 : 1.6, () => this.stampede(), three ? 24 : 28);
      if (close) add('stomp', 0.7 + 1.4 * L('behind'), () => this.stringOf([['stomp', {}], [second, {}]].slice(0, chance(0.5) ? 2 : 1)), 5);
    }
    if (!opts.length) return null;
    if (this.opener) { const o = opts.find((x) => x.id === this.opener); if (o) { this.opener = ''; return o; } if (this.time > this.openerUntil) this.opener = ''; }
    return this.roll(opts);
  }
  roll(opts) { let s = 0; for (const o of opts) s += o.w; let r = Math.random() * s; for (const o of opts) { r -= o.w; if (r <= 0) return o; } return opts[opts.length - 1]; }

  // ------------------------------------------------------------------------------------------------ the repertoire
  *spin() { yield* this.swing('sack_spin', { drive: 3.7, driveTurn: 1.5, last: true, hold: [0.05, 0.3] }); }
  *czSpin() { yield* this.swing('cz_spin', { drive: 2.6, driveTurn: 1.8, last: true }); }

  *grab() {
    this.emit('boss:danger', { name: 'sack_grab', kind: 'grab', pos: this.lockPoint, bell: true });
    const got = yield* this.swing('sack_grab', { turn: 4.4, commitTurn: 2.6, last: true });
    if (got === 'hit' && this.player.hp > 0) return;       // (handled in swallow)
  }
  /** INTO THE SACK. The player is inside for two seconds, and then he is not. */
  *swallow() {
    const c = CLIPS.sack_grab_hit, p = this.player, tip = this.t1;
    this.state = 'attack'; this.move = 'sack_grab_hit'; this.holding = true;
    this.play('sack_grab_hit', { fade: 0.12, speed: 1 });
    p.setGrabbed && p.setGrabbed(true); p.setHidden && p.setHidden(true); this.showHero(false);
    this.call('setBulge', 1); this.emit('boss:grab', { pos: this.at('sackTip', tip, 0, 0.6, 2).clone() });
    this.say('sack', this.pick(['Into the sack with you.', 'Room for one more.', 'In you go.']), 'roar', 2);
    // the camera stays with the spot where he will come down, not with the sack flying round behind him
    const carry = () => { this.at('sackTip', tip, 0, 0.6, 2); const k = 1 - Math.exp(-this.dt * 6), fx = this.pos.x + Math.sin(this.yaw) * 2.5, fz = this.pos.z + Math.cos(this.yaw) * 2.5; p.pos.x = lerp(p.pos.x, fx, k); p.pos.z = lerp(p.pos.z, fz, k); if (p.vel) p.vel.set(0, 0, 0); };
    yield* this.until(c.slam, carry);
    carry(); const g = tip.clone(); g.y = 0;
    this.emit('boss:impact', { pos: g, point: g, radius: 2.6, power: 1, kind: 'slam', name: 'sack_grab_hit' });
    this.emit('boss:sackslam', { pos: g }); this.bite(15, 'sack_grab', g);
    yield* this.until(c.release, carry);
    carry();
    this.call('setBulge', 0); p.setHidden && p.setHidden(false); this.showHero(true); this.holding = false; this.emit('boss:ungrab', { pos: tip.clone() });
    const b = BLOWS.sack_grab_hit;
    if (p.receiveHit) p.receiveHit({ id: 'g' + (++this.hitId), dmg: b.dmg, kind: 'slam', from: this.pos, dir: V3().set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), guard: 'no', parry: false, knock: b.knock, move: 'sack_grab' });
    if (p.act && p.act.name === 'grabbed' && p.setGrabbed) p.setGrabbed(false);
    yield* this.until(c.dur * 0.97);
    this.after = 0.9;
  }

  showHero(v) { const h = this.G && this.G.hero; if (h && h.setVisible) h.setVisible(v); this.heroHidden = !v; }
  /** damage while he cannot be hit in the usual way (he is in the sack). never kills: the throw does */
  bite(dmg, move, at) {
    const p = this.player; p.hp = Math.max(1, p.hp - dmg);
    this.emit('p:hurt', { damage: dmg, dmg, point: at.clone().setY(1), dir: V3().set(0, -1, 0), move, hp: p.hp, kind: 'heavy', power: 0.8, state: 'grabbed' }); this.emit('time:stop', { ms: 90 });
  }

  /** HO. HO. HO. The laugh is the attack: three rings. */
  *hoHoHo() {
    const c = CLIPS.ho_ho_ho, sp = this.phase === 3 ? 1.12 : 1;
    this.state = 'attack'; this.move = 'ho_ho_ho';
    this.play('ho_ho_ho', { fade: 0.25, speed: sp });
    this.emit('boss:move', { name: 'ho_ho_ho', clip: 'ho_ho_ho', kind: 'ring' }); this.emit('boss:laugh', {});
    this.ringRun = { dodged: 0, hit: false };
    for (let n = 0; n < 3; n++) {
      let told = false; const at = c.beats[n], lead = 0.5 * sp;                                 // the snow around his boots shivers before every HO
      yield* this.until(at, (dt) => { this.face(dt, 1.4); if (!told && this.t > at - lead) { told = true; this.emit('boss:warn', { pos: this.pos.clone().setY(0), radius: 1.5, time: 0.5, kind: 'ho', n: n + 1 }); } });
      this.ring(n + 1);
    }
    this.recovering = true; this.recoverHits = 0; this.state = 'recover';
    yield* this.until(c.dur * 0.97);
    this.recovering = false;
  }
  ring(n) {
    const pos = this.pos.clone(); pos.y = 0;
    const speed = 11.5, max = 25, width = 1.1;
    this.emit('boss:ho', { n, pos });                                             // you hear it first. a breath later the ring leaves him
    this.after2(0.12, () => { this.rings.push({ pos, r: 0, speed, max, width, n, id: 'r' + (++this.hitId), done: false }); this.emit('boss:ring', { pos, speed, max, width, duration: max / speed, n }); });
  }

  *throwGifts() {
    const c = CLIPS.throw_gifts; this.state = 'attack'; this.move = 'throw_gifts';
    this.play('throw_gifts', { fade: 0.2, speed: this.tempo });
    this.emit('boss:move', { name: 'throw_gifts', clip: 'throw_gifts', kind: 'throw' });
    let held = false; yield* this.until(c.release, (dt) => { this.face(dt, 3.2); if (!held && this.t > 0.4) { held = true; this.call('showGift', true); } }); this.call('showGift', false);
    const n = this.hp < this.hpMax * 0.82 ? 4 : 3, from = this.at('handL', V3(), 0.7, 2.6, 0.8), pv = this.player.vel || { x: 0, z: 0 };
    for (let i = 0; i < n; i++) {
      const T = 0.85 + 0.1 * i, spread = i === 0 ? 0.3 : 2.6, an = rnd(0, TAU);
      const tx = this.player.pos.x + pv.x * T * 0.55 + Math.cos(an) * spread * rnd(0.6, 1), tz = this.player.pos.z + pv.z * T * 0.55 + Math.sin(an) * spread * rnd(0.6, 1);
      this.shoot('gift', from, tx, tz, T);
    }
    this.emit('boss:release', { n, kind: 'gift', pos: from });
    this.recovering = true; this.recoverHits = 0; this.state = 'recover';
    yield* this.until(c.dur * 0.97);
    this.recovering = false; this.after = 0.2;
  }
  *throwCoal(n = this.phase === 3 ? 5 : 3) {
    const c = CLIPS.throw_gifts; this.state = 'attack'; this.move = 'throw_coal';
    this.play('throw_gifts', { fade: 0.18, speed: 1.12 * this.tempo });
    this.emit('boss:move', { name: 'throw_coal', clip: 'throw_gifts', kind: 'throw' });
    yield* this.until(c.release, (dt) => this.face(dt, 4));
    const h = this.habitAim(2.2);
    for (let i = 0; i < n; i++) {
      const from = this.at('handL', V3(), 0.7, 2.4, 0.8), T = clamp(this.dist() / 19, 0.3, 0.85), pv = this.player.vel || { x: 0, z: 0 };
      let tx = this.player.pos.x + pv.x * T * 0.7, tz = this.player.pos.z + pv.z * T * 0.7;
      if (h && i % 2 === 1) { const D = this.dist() + h.extra; tx = this.pos.x + Math.sin(h.yaw) * D; tz = this.pos.z + Math.cos(h.yaw) * D; }
      this.shoot('coal', from, tx, tz, T); if (i === 0) this.emit('boss:release', { n, kind: 'coal', pos: from });
      yield* this.wait(0.17, (dt) => this.face(dt, 3));
    }
    this.recovering = true; this.recoverHits = 0; this.state = 'recover';
    yield* this.until(c.cancel + 0.2); this.recovering = false; this.after = 0.15;
    if (this.dist() < 9 && chance(0.5)) yield* this.stringOf([['cz_thrust', { lead: 1.3 }]]);
  }
  shoot(kind, from, tx, tz, T) {
    const g = kind === 'gift' ? 17 : 6, y1 = kind === 'gift' ? 0.32 : 0.7;
    const vel = new THREE.Vector3((tx - from.x) / T, (y1 - from.y + 0.5 * g * T * T) / T, (tz - from.z) / T);
    const pr = this.vfx && this.vfx.projectile ? this.vfx.projectile(kind) : null;
    if (pr && pr.set) pr.set(from.x, from.y, from.z);
    this.shots.push({ kind, pr, pos: from.clone(), vel, g, y1, t: 0, T, fuse: kind === 'gift' ? 1.05 : 0, state: 'fly', id: 's' + (++this.hitId) });
  }

  /** up the chimney, down on your head */
  *chimney(times = 1) {
    for (let i = 0; i < times; i++) {
      this.state = 'attack'; this.move = 'leap_up';
      const sp = (i ? 1.5 : 1) * this.tempo;
      this.play('leap_up', { fade: 0.18, speed: sp }); this.emit('boss:move', { name: 'leap_up', clip: 'leap_up', kind: 'leap' });
      yield* this.until(CLIPS.leap_up.takeoff, (dt) => this.face(dt, 3));
      this.airborne = true; this.state = 'gone'; this.emit('boss:vanish', { pos: this.pos.clone(), point: this.pos.clone() });
      let v = 30; while (this.y < 26) { this.y += v * this.dt; v += 40 * this.dt; yield; }
      this.hidden = true;
      // his shadow hunts you, then it stops: that is the moment to move
      const time = i ? 0.95 : 1.25, lock = 0.42; let left = time; const s = this.player.pos.clone(); let warned = false;
      this.emit('boss:shadow', { time, radius: BLOWS.leap_land.slam.radius });
      while (left > 0) {
        left -= this.dt;
        if (left > lock) { const k = 1 - Math.exp(-this.dt * 7); s.x = lerp(s.x, this.player.pos.x, k); s.z = lerp(s.z, this.player.pos.z, k); }
        else if (!warned) {
          warned = true; const h = this.habitAim(2.4); if (h && h.dir !== 'back' && chance(h.w * 0.7)) { const q = this.player.pos, a = this.aim(); void a; s.x = lerp(s.x, q.x + (this.sideOf(h.dir).x) * 2.2, 0.8); s.z = lerp(s.z, q.z + (this.sideOf(h.dir).z) * 2.2, 0.8); this.tagNext = 'habit'; }
          this.emit('boss:warn', { pos: s.clone(), radius: BLOWS.leap_land.slam.radius, time: lock + 0.06, kind: 'land' });
        }
        this.pos.x = s.x; this.pos.z = s.z; yield;
      }
      this.yaw = this.aim(); this.hidden = false; this.y = 7; this.play('leap_land', { fade: 0, speed: 1 }); this.speed = 0;
      while (this.y > 0) { this.y = Math.max(0, this.y - 95 * this.dt); yield; }
      this.speed = 1; this.airborne = false; this.state = 'attack'; this.move = 'leap_land';
      this.arm('leap_land', { weapon: false, tag: this.tagNext }); this.tagNext = null;
      this.crash(BLOWS.leap_land, 'leap_land'); this.emit('boss:appear', { pos: this.pos.clone(), point: this.pos.clone() });
      this.ringAt(this.pos, 9.5, 8.5);
      yield; this.disarm();
      if (i < times - 1) { yield* this.until(0.55); continue; }
      this.recovering = true; this.recoverHits = 0; this.state = 'recover';
      yield* this.until(CLIPS.leap_land.dur * 0.97); this.recovering = false;
    }
  }
  /** unit vector to the player's left/right as the player sees it, facing the boss */
  sideOf(dir) { const a = this.aim(), s = dir === 'left' ? -1 : 1; return { x: Math.cos(a) * s, z: -Math.sin(a) * s }; }
  ringAt(pos, speed, max) {
    const p = pos.clone(); p.y = 0;
    if (this.phase === 1) return;
    this.rings.push({ pos: p, r: 0, from: 3.6, speed, max, width: 0.9, n: 0, id: 'r' + (++this.hitId), done: false, dmg: 12 });
    this.emit('boss:ring', { pos: p, speed, max, width: 0.9, duration: max / speed, n: 0 });
  }

  light(i, on) { if (on && this.gone(i)) return; this.candles[i] = on ? 1 : 0; this.call('setCandles', this.candles); this.emit(on ? 'boss:candle' : 'boss:candleOut', { i, name: EIGHT[i] }); }
  *bow() {
    this.bowed = true; this.state = 'bow'; this.move = 'bow'; this.play('bow', { fade: 0.35 }); this.say('bow', this.pick(['You have manners in your feet. Let us see the rest.', 'Well fought, child.', 'I have not bowed in a long time.']), 'calm', 3);
    const h0 = this.hitsTaken; let rude = false;
    yield* this.until(CLIPS.bow.dur * 0.95, (dt) => { this.face(dt, 1.5); if (!rude && this.hitsTaken > h0) { rude = true; } });
    if (rude) { this.sayPr = 0; this.sayUntil = 0; this.emit('list:sin', { id: 'rudebow' }); this.say('rude', 'I was bowing.', 'angry', 4); this.after = 0; if (this.dist() < 5) yield* this.stringOf(this.phase === 1 ? [['sack_sweep_r', { speed: 1.1 }], ['sack_sweep_l', { speed: 1.1 }], ['sack_slam', {}]] : [['cz_slash_r', { speed: 1.1 }], ['cz_slash_l', { speed: 1.1 }], ['cz_spin', {}]]); }
    else { this.emit('list:nice', { id: 'bowed' }); this.after = 0.8; }
  }
  *tut() {
    this.lastTut = this.time; this.state = 'neutral'; this.move = 'taunt'; this.play('taunt', { fade: 0.3 });
    this.say('tut', this.pick(['Running? In this snow?', 'Come back, child.', 'The field is round.']), 'calm', 1);
    yield* this.until(CLIPS.taunt.dur * 0.9, (dt) => { this.face(dt, 2.2); if (this.healPunish) this.t = 99; }); this.after = 0;
  }
  /** he has broken the stone of one of his own. Twice it brings him to his knees; the third time it does not */
  *mourn(d) {
    const p = d.point || this.pos, yaw = Math.atan2(p.x - this.pos.x, p.z - this.pos.z), nth = 8 - (d.left ?? 7), name = d.name || '';
    this.disarm(); this.recovering = false; this.airborne = false; this.y = 0; this.later = []; this.state = 'recover'; this.move = 'mourn'; this.sayPr = 0; this.sayUntil = 0;
    if (d.i != null) this.light(d.i, false);
    this.emit('list:sin', { id: 'deer' }); this.emit('boss:mourn', { name, n: nth, pos: this.lockPoint });
    if (nth >= 3) {
      this.furyT = this.time + 20; this.play('taunt', { fade: 0.2, speed: 1.25 }); this.say('enough', nth === 3 ? 'ENOUGH.' : name + '. You will answer for ' + name + '.', 'roar', 5); this.emit('boss:roar', { phase: this.phase, pos: this.lockPoint });
      yield* this.until(CLIPS.taunt.dur * 0.6, (dt) => this.face(dt, 5)); this.after = 0; return;
    }
    this.play('idle', { fade: 0.35 }); yield* this.wait(0.55, (dt) => this.face(dt, 5, yaw));
    this.say('mourn', '... ' + name + '.', 'whisper', 5); this.play('stagger', { fade: 0.25, speed: 0.8 }); this.staggered = true; this.state = 'stagger';
    yield* this.until(CLIPS.stagger.dur, (dt) => this.face(dt, 2, yaw));
    this.play('stagger_loop', { fade: 0.15 }); yield* this.wait(1.9);
    yield* this.standUp();
  }
  /** the crook: shepherds pull their sheep */
  *hook() {
    this.pulled = false;
    yield* this.swing('cz_hook', { lead: 1.2, turn: 4, tag: this.w('coward') > 0.2 ? 'coward' : null });
    if (!this.pulled) { this.recovering = true; this.recoverHits = 0; this.state = 'recover'; yield* this.until(CLIPS.cz_hook.dur * 0.97); this.recovering = false; return; }
    this.say('hook', this.pick(['Come here.', 'Closer, child.', 'Where are you going?']), 'angry', 1);
    if (chance(0.5)) yield* this.swing('cz_overhead', { hold: [0.7, 0.4], last: true, lunge: 1.6, lead: 1.5 });
    else yield* this.stringOf([['backhand', { turn: 6 }], ['cz_spin', {}]]);
  }

  /** NOW, DASHER! Eight ghosts, four waves, every lane drawn on the snow before it is run */
  *stampede() {
    const c = CLIPS.cz_plant; this.state = 'attack'; this.move = 'cz_plant';
    this.play('cz_plant', { fade: 0.25, speed: this.tempo });
    this.emit('boss:move', { name: 'cz_plant', clip: 'cz_plant', kind: 'summon' });
    yield* this.until(c.plant, (dt) => this.face(dt, 2));
    const p = this.at('crozierEnd', V3(), -0.7, 0, 0.8); p.y = 0;
    this.emit('boss:impact', { pos: p, point: p, radius: 2.2, power: 0.8, kind: 'plant' }); this.emit('boss:summon', { pos: p });
    const three = this.phase === 3;
    const left = EIGHT.filter((n, i) => !this.gone(i)), k = left.length;
    this.say('eight', k === 8 ? (three ? 'On, Comet! On, Cupid! On, Donder and Blitzen!' : 'Now, Dasher! Now, Dancer! Now, Prancer and Vixen!') : 'Now, ' + left.slice(three ? -3 : 0, three ? undefined : 3).join('! Now, ') + '!', 'roar', 3);
    let a = this.aim() + PI / 2 + rnd(-0.3, 0.3);
    for (let w = 0; w < 4; w++) {
      const gap = w === 0 ? 0.25 : three ? 0.95 : 1.15;
      const ang = a, off = w % 2 ? 1 : -1, i0 = w * 2;
      this.after2(0.25 + w * gap + (w ? 0 : 0), () => { this.lane(ang, 0, i0); this.lane(ang + (w > 1 ? 0.55 * off : 0), (w > 1 ? 0 : 2.9 * off), i0 + 1); });
      a += PI / 2 + rnd(-0.35, 0.35);
    }
    yield* this.until(c.cancel); this.after = three ? 0.1 : 0.7;
  }
  after2(t, fn) { this.later.push({ t, fn }); }
  lane(ang, side, i) {
    if (this.gone(i)) return; const name = EIGHT[i];
    // through where the player is NOW (plus a sidestep): he has a second and a half to be somewhere else, or to roll through
    const R0 = (this.world.radius || 22) + 3, p = this.player.pos, dx = Math.sin(ang), dz = Math.cos(ang);
    const cx = p.x + dz * side, cz = p.z - dx * side, b = cx * dx + cz * dz, q = Math.sqrt(Math.max(1, R0 * R0 - (cx * cx + cz * cz) + b * b));
    const from = new THREE.Vector3(cx + dx * (-b - q), 0, cz + dz * (-b - q)), to = new THREE.Vector3(cx + dx * (-b + q), 0, cz + dz * (-b + q));
    const time = 0.95; this.emit('boss:lane', { from, to, width: 1.9, time, name });
    this.deer.push({ from, to, dir: new THREE.Vector3(dx, 0, dz), yaw: ang, len: 2 * q, s: 0, wait: time - 0.25, speed: 24, name, i, id: 'd' + (++this.hitId), fx: null });
  }
  coalRain(n = 9, every = 0.42) {
    for (let i = 0; i < n; i++) this.after2(0.3 + i * every, () => {
      const p = this.player.pos, v = this.player.vel || { x: 0, z: 0 }, s = i % 3 === 0 ? 0.2 : rnd(1.5, 4.2), an = rnd(0, TAU);
      const x = p.x + v.x * 0.5 + Math.cos(an) * s, z = p.z + v.z * 0.5 + Math.sin(an) * s, T = 1.15;
      if (this.vfx && this.vfx.coalFall) this.vfx.coalFall(x, z, T); else this.emit('boss:warn', { pos: new THREE.Vector3(x, 0, z), radius: 1.9, time: T, kind: 'coal' });
      this.falls.push({ x, z, t: T, r: 1.9, id: 'c' + (++this.hitId) });
    });
  }
  *punishHeal() {
    const d = this.dist(); this.emit('boss:heal', { d });
    if (this.w('heal') > 0.12 && !this.told.heal) { this.told.heal = 1; this.say('heal_hit', 'Put. The cup. Down.', 'angry', 2); }
    if (this.phase === 1) {
      if (d < 5.6) yield* this.swing(chance(0.5) ? 'sack_sweep_r' : 'sack_slam', { tag: 'heal', speed: 1.12, last: true, lunge: 3.6 });
      else if (chance(0.45) && this.ready('leap')) { this.cool.leap = 12; yield* this.chimney(); } else yield* this.swing('sack_slam', { approach: 8, lunge: 4.5, tag: 'heal', last: true });
    } else if (d < 9.5) yield* this.swing('cz_thrust', { tag: 'heal', speed: 1.1, last: true, lunge: 7.5 });
    else yield* this.throwCoal(3);
  }

  // ------------------------------------------------------------------------------------------------ turning points
  *toPhase2() {
    const c = CLIPS.phase2; this.phase = 2; this.state = 'phase'; this.move = 'phase2'; this.invuln = true; this.posture = 0; this.staggered = false; this.recovering = false;
    this.clearHazards(); this.play('phase2', { fade: 0.3 });
    const v = this.list && this.list.judge ? this.list.judge() : { nice: false, score: 0 };
    this.emit('boss:phase', { phase: 2, n: 2, dur: c.dur - 0.12, title: 'The Judge of Winter', nice: v.nice });
    let told = false, read = false;
    yield* this.until(c.draw, (dt) => {
      this.face(dt, 1.2);
      this.showLT = this.t > 0.6 && this.t < 2.9 ? 1 : 0;
      if (!told && this.t > 0.7) { told = true; this.say('verdict1', 'Let us see what the List says.', 'calm', 5); }
      if (!read && this.t > 2.4) { read = true; this.emit('list:verdict', v); }
    });
    this.call('setWeapon', 'crozier'); this.call('setPhase', 2); this.emit('boss:draw', { pos: this.lockPoint });
    let lit = 0; const l0 = this.t; yield* this.until(c.burn, (dt) => { this.face(dt, 2); while (lit < 8 && this.t > l0 + 0.1 + lit * 0.12) this.light(lit++, true); }); while (lit < 8) this.light(lit++, true);
    this.call('setRage', 0.55); this.emit('boss:roar', { phase: 2, pos: this.lockPoint });
    if (v.nice) { this.say('nice', v.line || 'Nice. Here. You have earned it.', 'calm', 6); this.gift(); }
    else this.say('naughty', v.line || 'Naughty.', 'roar', 6);
    yield* this.until(c.dur - 0.05, (dt) => this.face(dt, 2));
    if (!v.nice) this.coalRain(10);
    this.invuln = false; this.cool = { ho: 12, stampede: 5, leap: 9, coal: 4 }; this.after = 0.5;
  }
  gift() {
    const p = this.player; if (p.giveFlask) p.giveFlask(1); else if (p.flasks != null) p.flasks = Math.min((p.flasksMax || 4) + 1, p.flasks + 1);
    this.emit('boss:gift', { pos: p.pos.clone() });
  }
  *toPhase3() {
    const c = CLIPS.phase3; this.phase = 3; this.state = 'phase'; this.move = 'phase3'; this.invuln = true; this.posture = 0; this.staggered = false; this.recovering = false;
    this.clearHazards(); this.play('phase3', { fade: 0.25 }); this.emit('boss:phase', { phase: 3, n: 3, dur: c.dur - 0.1, title: 'Midnight' });
    this.say('midnight', this.list && this.list.midnight ? this.list.midnight() : 'It is midnight.', 'whisper', 6);
    yield* this.until(c.roar, (dt) => this.face(dt, 2));
    this.call('setPhase', 3); this.call('setRage', 1); this.emit('boss:roar', { phase: 3, pos: this.lockPoint });
    yield* this.until(c.dur - 0.05, (dt) => this.face(dt, 2));
    this.invuln = false; this.cool = { ho: 14, stampede: 2, leap: 6, coal: 3 }; this.after = 0.2;
  }
  *kneel() {
    this.disarm(); this.state = 'stagger'; this.move = 'stagger'; this.recovering = false; this.airborne = false; this.y = 0;
    this.play('stagger', { fade: 0.1 }); this.emit('boss:break', { pos: this.lockPoint }); this.emit('boss:stagger', { pos: this.lockPoint });
    this.staggered = true;
    yield* this.until(CLIPS.stagger.dur);
    this.play('stagger_loop', { fade: 0.15 });
    yield* this.wait(3.6, () => { this.posture = this.postureMax * 0.6; });
    yield* this.standUp();
  }
  *standUp() { this.posture = 0; this.play('stagger_end', { fade: 0.2 }); yield* this.until(CLIPS.stagger_end.dur * 0.4); this.staggered = false; yield* this.until(CLIPS.stagger_end.dur); this.after = 0.15; }
  /** the player drives the sword in (player.js calls this, then takeHit kind 'riposte') */
  beginRiposte() {
    if (!this.staggered || this.riposting) return false;
    this.riposting = true; const self = this;
    this.run((function* () {
      self.state = 'stagger'; self.move = 'riposte'; self.play('stagger_loop', { fade: 0.1 }); self.torn = false;
      let left = 2.4; while (left > 0 && !self.torn) { left -= self.dt; yield; }
      if (self.torn) { self.play('crit_hit', { fade: 0.05 }); yield* self.until(CLIPS.crit_hit.dur * 0.92); }
      self.riposting = false; self.torn = false; yield* self.standUp();
    })());
    return true;
  }

  // ------------------------------------------------------------------------------------------------ being hit
  takeHit(h = {}) {
    if (this.hp <= 0 || this.over) return { result: 'dead' };
    if (this.invuln || this.airborne || this.hidden) return { result: 'immune' };
    const crit = h.kind === 'riposte' || h.kind === 'crit';
    let dmg = h.dmg || 0;
    if (this.staggered && !crit) dmg *= 1.2;
    else if (!crit && this.state === 'attack' && !this.recovering && h.kind !== 'gift') dmg *= 0.72;                // steel finds more flesh in the opening than in the middle of his swing
    if (h.part === 'head') dmg *= 1.15;
    const before = this.hp; this.hp = Math.max(0, this.hp - dmg);
    this.hitsTaken++; if (this.recovering) this.recoverHits = (this.recoverHits || 0) + 1;
    if (this.state === 'neutral' && h.kind !== 'gift') { this.idleHits = (this.time - (this.idleHitAt || -9) < 1.6 ? this.idleHits || 0 : 0) + 1; this.idleHitAt = this.time; if (this.idleHits >= 3) { this.idleHits = 0; this.snap = this.time + 0.05; } }
    if (this.recovering && !crit && !this.staggered && this.w('greed') > 0.3 && this.state === 'recover' && h.kind !== 'gift') {
      const n = this.recoverHits; if (n === 1) { this.counting = this.time - this.countAt > 14; if (this.counting) this.countAt = this.time; }
      if (n <= 3 && this.counting) { this.sayPr = 0; this.sayUntil = 0; this.say('count' + n, ['One.', 'Two.', 'Three.'][n - 1], n === 3 ? 'angry' : 'whisper', 2); }
    }
    if (this.list && this.list.struck) this.list.struck(this, h);
    if (!this.staggered) { this.posture = Math.min(this.postureMax, this.posture + (h.posture ?? h.poise ?? (h.kind === 'light' ? 5 : 14)) * (this.recovering ? 1.2 : this.state === 'attack' ? 0.35 : 0.6));   // his balance breaks when you strike in the opening, not when you hack at a wall
      this.postureHold = 2.6; }
    this.emit('boss:hurt', { damage: dmg, dmg, point: h.point, dir: h.dir, crit, kind: h.kind, state: this.state });
    if (crit) { if (h.style === 'ripostePull' || h.kind === 'riposte') this.torn = true; else this.riposteUpper(); this.emit('boss:crit', { point: h.point, dmg }); }
    else if (this.state !== 'attack' && !this.staggered && this.anim && this.anim.playUpper && this.hurtT <= 0) { this.hurtT = 0.25; this.anim.playUpper('hurt', { fade: 0.05 }); }
    if (this.hp <= 0) { this.die(); return { result: 'dead', crit }; }
    if (this.phase === 1 && this.hp <= this.hpMax * PHASE2_AT) this.pending = 2;
    else if (this.phase === 2 && this.hp <= this.hpMax * PHASE3_AT) this.pending = 3;
    // he will not be skipped: a phase cannot be cut away by one huge blow
    if (this.pending === 2) this.hp = Math.max(this.hp, this.hpMax * (PHASE3_AT + 0.12)); if (this.pending === 3) this.hp = Math.max(this.hp, this.hpMax * 0.1);
    if (this.posture >= this.postureMax && !this.staggered && !this.pending && !this.airborne && !this.holding) this.run(this.kneel());
    return { result: 'hit', crit, dealt: before - this.hp };
  }
  riposteUpper() { if (this.anim && this.anim.playUpper) this.anim.playUpper('hurt', { fade: 0.03 }); }
  addPosture(n) {
    if (this.staggered || this.invuln || this.over) return;
    this.posture = Math.min(this.postureMax, this.posture + n); this.postureHold = 3;
    if (this.posture >= this.postureMax && !this.airborne && !this.pending && !this.holding) this.run(this.kneel());
  }
  die() {
    this.over = true; this.state = 'dead'; this.disarm(); this.clearHazards(); this.staggered = false; this.riposting = false; this.y = 0; this.airborne = false; this.hidden = false;
    this.sayPr = 0; this.sayUntil = 0; const words = this.list && this.list.lastWords ? this.list.lastWords() : 'Nice.';
    this.emit('boss:death', { pos: this.pos.clone() }); this.emit('boss:die', {});
    const self = this;
    this.run((function* () { self.play('death', { fade: 0.15 }); self.state = 'dead'; let g = false, w = false; yield* self.until(CLIPS.death.dur - 0.05, () => { if (!w && self.t > CLIPS.death.knee + 1.0) { w = true; self.say('last', words, 'whisper', 9); } if (!g && self.t > CLIPS.death.knee + 0.8) { g = true; self.call('showGift', true); for (let i = 0; i < 8; i++) self.after2(0.3 + i * 0.32, () => self.light(i, false)); } }); self.speed = 0; for (;;) yield; })());
  }
  playerDied(d) {
    if (this.over || this.state === 'dormant') return;
    this.over = true; const self = this, held = this.holding; this.clearHazards();
    this.run((function* () {
      if (self.active) { yield* self.wait(0.25); } self.disarm(); self.holding = false; self.airborne = false; self.hidden = false;
      while (self.y > 0) { self.y = Math.max(0, self.y - 40 * self.dt); yield; }
      yield* self.wait(held ? 0.6 : 0.35);
      self.state = 'victory'; self.move = 'victory'; self.play('victory', { fade: 0.4 });
      yield* self.until(CLIPS.victory.dur - 0.05, (dt) => { if (self.t < 1) self.face(dt, 1.5); self.showLT = self.t > 0.7 && self.t < 4.2 ? 1 : 0; });
      self.play(self.phase === 1 ? 'idle' : 'idle2', { fade: 0.6 }); for (;;) yield;
    })());
  }

  // ------------------------------------------------------------------------------------------------ hurting the player
  segment(a, b) {
    const k = this.active, name = k.name;
    if (k.b.hand) { this.at(k.b.hand, b, 0.5, 1.4, 1.7); this.at('foreL', a, 0.6, 1.8, 1.0); return; }
    if (name.startsWith('cz')) { this.at('gripR', a, -0.4, 1.4, 1.0); this.at('crozierTip', b, 0, 1.0, 3.2); a.lerp(b, 0.12); return; }
    this.at('gripR', a, -0.4, 1.6, 1.0); this.at('sackTip', b, 0, 0.9, 2.5);
  }
  checkBlow(dt) {
    const k = this.active; if (!k.weapon) return;
    k.t += dt; if (k.b.again && k.t > k.b.again) { k.t = 0; k.id = 'b' + (++this.hitId); k.landed = null; k.dodged = false; }
    this.segment(this.w0, this.w1);
    if (!k.has) { this.p0.copy(this.w0); this.p1.copy(this.w1); k.has = true; }
    const p = this.player.pos, pr = this.player.radius || 0.38, R0 = k.r + pr;
    let hit = null;
    for (let i = 1; i <= 5 && !hit; i++) {
      const u = i / 5; this.t0.lerpVectors(this.p0, this.w0, u); this.t1.lerpVectors(this.p1, this.w1, u);
      if (capDist(this.t0, this.t1, p.x, (p.y || 0) + 0.3, (p.y || 0) + 1.45, p.z, tmp) < R0) hit = tmp.clone();
    }
    this.p0.copy(this.w0); this.p1.copy(this.w1);
    if (hit && !k.landed) this.strike(k, hit);
  }
  /** a blow has reached the player. what happens next is up to him */
  strike(k, at) {
    const b = k.b, p = this.player; if (!p.receiveHit) return;
    const dir = V3().set(p.pos.x - this.pos.x, 0, p.pos.z - this.pos.z).normalize();
    const res = p.receiveHit({ id: k.id, dmg: b.dmg * this.might * (this.time - this.swungAt < 0.55 ? 1.1 : 1), kind: b.kind, from: this.pos, dir, guard: b.guard, parry: b.parry, knock: b.knock, move: k.name, point: at });
    if (!res || res === 'ignored' || res === 'none') return;
    if (res === 'dodged' || res === 'perfect') { if (!k.dodged) { k.dodged = true; this.emit('boss:missed', { move: k.name, perfect: res === 'perfect' }); if (res === 'perfect') this.addPosture(4); } return; }
    k.landed = res;
    if (res === 'deflected') { this.addPosture(b.posture || 14); this.parried++; this.emit('boss:deflected', { move: k.name, point: at }); if (this.parried === 4) this.say('parry', 'You have done this before.', 'calm', 1); return; }
    if (res === 'blocked') return;
    this.landed(k.name, k.tag, res); this.parried = Math.max(0, this.parried - 2);
    if (k.name === 'sack_grab' && res === 'hit') { this.disarm(); this.run(this.swallow()); }
    if (k.name === 'cz_hook' && res === 'hit') {
      this.pulled = true; const to = V3().set(this.pos.x + Math.sin(this.yaw) * 1.9, 0, this.pos.z + Math.cos(this.yaw) * 1.9);
      if (p.pull) p.pull(to, 0.38); else { const s = p.pos.clone(); let u = 0; const self = this; this.later.push({ t: 0, loop: (dt) => { u = Math.min(1, u + dt / 0.36); const e = u * u * (3 - 2 * u); p.pos.x = lerp(s.x, to.x, e); p.pos.z = lerp(s.z, to.z, e); return u < 1 && !self.over; } }); }
      this.emit('boss:hooked', { pos: p.pos.clone(), to });
    }
  }
  landed(move, tag, res) {
    this.emit('boss:landed', { move, tag, res }); if (this.current) this.worked[this.current] = (this.worked[this.current] || 0) + 1;
    if (!this.lowSaid && this.player.hp > 0 && this.player.hp < (this.player.hpMax || 100) * 0.25) { this.lowSaid = true; this.say('low', this.pick(['You are tired. Lie down.', 'Nearly bedtime.', 'It is warm, under the snow.']), 'calm', 1); }
    if (tag && this.list && this.list.caught) { const l = this.list.caught(tag, move); if (l) this.say('caught_' + tag, l, 'calm', 1); }
  }
  blast(id, name, x, z, r, dmg) {
    const p = this.player.pos, d = Math.hypot(p.x - x, p.z - z); if (d > r + 0.3) return null;
    if (name === this.mercy && this.time < this.mercyT) return null;                 // what already knocked you down does not get to do it twice in one breath
    const b = BLOWS[name], from = new THREE.Vector3(x, 0, z), dir = d > 0.05 ? new THREE.Vector3((p.x - x) / d, 0, (p.z - z) / d) : new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const res = this.player.receiveHit ? this.player.receiveHit({ id, dmg: (dmg || b.dmg) * this.might, kind: b.kind, from, dir, guard: b.guard, parry: b.parry, knock: b.knock, move: name, point: new THREE.Vector3(p.x, 1, p.z) }) : null;
    if (res === 'hit' && name !== 'ho_ho_ho') { this.mercy = name; this.mercyT = this.time + 0.95; }
    if (res === 'hit' || res === 'dead') this.landed(name, name === 'gift' && this.w('early') > 0.2 ? 'early' : null, res);
    if (res === 'deflected' && b.posture) this.addPosture(b.posture);
    return res;
  }
  hazards(dt) {
    if (this.later.length) { const l = this.later; this.later = []; for (const e of l) { if (e.loop) { if (e.loop(dt)) this.later.push(e); } else if ((e.t -= dt) <= 0) e.fn(); else this.later.push(e); } }
    if (dt <= 0) return;
    const p = this.player.pos;
    // rings of laughter
    for (const r of this.rings) {
      const r0 = r.r; r.r += r.speed * dt; const d = Math.hypot(p.x - r.pos.x, p.z - r.pos.z);
      if (!r.done && !(r.from > r.r) && r.r + 0.3 > d && r0 - 0.45 < d) {
        const res = this.blast(r.id, 'ho_ho_ho', r.pos.x, r.pos.z, 99, r.dmg);
        if (res === 'hit' || res === 'blocked' || res === 'deflected' || res === 'dead') { r.done = true; if (this.ringRun && r.n) this.ringRun.hit = this.ringRun.hit || res === 'hit'; }
        else if ((res === 'dodged' || res === 'perfect') && !r.dodged) { r.dodged = true; if (r.n && this.ringRun && ++this.ringRun.dodged === 3 && !this.ringRun.hit) this.emit('boss:laughed', {}); }
      }
    }
    if (this.rings.length) this.rings = this.rings.filter((r) => r.r < r.max);
    // presents and coal
    for (const s of this.shots) this.shot(s, dt);
    if (this.shots.length) this.shots = this.shots.filter((s) => !s.gone);
    for (const f of this.falls) { f.t -= dt; if (f.t <= 0 && f.kind === 'fire') { f.gone = 1; this.blast(f.id, 'fire', f.x, f.z, f.r); } else if (f.t <= 0) { f.gone = 1; const q = new THREE.Vector3(f.x, 0, f.z); this.emit('boss:impact', { pos: q, point: q, radius: f.r, power: 0.45, kind: 'coal', drawn: !!(this.vfx && this.vfx.coalFall) }); this.blast(f.id, 'coal_rain', f.x, f.z, f.r); } }
    if (this.falls.length) this.falls = this.falls.filter((f) => !f.gone);
    // the eight
    for (const d of this.deer) {
      if (d.wait > 0) { d.wait -= dt; continue; }
      if (!d.out) { d.out = true; d.fx = this.vfx && this.vfx.reindeer ? this.vfx.reindeer(d.name) : null; this.emit('boss:deer', { name: d.name, pos: d.from }); this.light(d.i, false); this.after2(9 + d.i * 0.35, () => { if (this.phase > 1 && !this.over) this.light(d.i, true); }); }
      const s0 = d.s; d.s += d.speed * dt; const x = d.from.x + d.dir.x * d.s, z = d.from.z + d.dir.z * d.s;
      if (d.fx && d.fx.set) d.fx.set(x, z, d.yaw, d.speed);
      const along = (p.x - d.from.x) * d.dir.x + (p.z - d.from.z) * d.dir.z, across = Math.abs((p.x - d.from.x) * d.dir.z - (p.z - d.from.z) * d.dir.x);
      if (!d.hit && across < 1.15 && along > s0 - 1.1 && along < d.s + 1.1) { const r = this.blast(d.id, 'stampede', x, z, 99); if (r === 'hit' || r === 'blocked' || r === 'dead') d.hit = true; }
      if (d.s > d.len) { d.gone = 1; d.fx && d.fx.fade && d.fx.fade(); }
    }
    if (this.deer.length) this.deer = this.deer.filter((d) => !d.gone);
  }
  shot(s, dt) {
    const p = this.player.pos; s.t += dt;
    if (s.state === 'fly' || s.state === 'back') {
      s.vel.y -= s.g * dt; s.pos.addScaledVector(s.vel, dt);
      if (s.state === 'back') { // return to sender
        if (Math.hypot(s.pos.x - this.pos.x, s.pos.z - this.pos.z) < 1.3 || s.t > 1.4) { this.boom(s, true); return; }
      } else {
        const near = Math.hypot(p.x - s.pos.x, (p.y || 0) + 1 - s.pos.y, p.z - s.pos.z);
        if (s.kind === 'coal' && near < 0.85) { const r = this.blast(s.id, 'coal', s.pos.x, s.pos.z, 2); if (r !== 'dodged' && r !== 'perfect' && r !== 'ignored') { this.boom(s, false, true); return; } }
        if (s.pos.y <= s.y1 && s.vel.y < 0) {
          if (s.kind === 'coal') { this.boom(s); return; }
          s.pos.y = s.y1; s.state = 'tick'; s.t = 0; s.vel.set(s.vel.x * 0.18, 0, s.vel.z * 0.18); this.emit('boss:tick', { pos: s.pos.clone(), secs: s.fuse });
        }
      }
    } else if (s.state === 'tick') {
      s.pos.x += s.vel.x * dt; s.pos.z += s.vel.z * dt; s.vel.multiplyScalar(Math.exp(-dt * 6));
      if (s.pr && s.pr.arm) s.pr.arm(clamp(s.t / s.fuse, 0, 1));
      if (s.t >= s.fuse) { this.boom(s); return; }
    }
    // a sword can send a present back where it came from
    if (s.kind === 'gift' && s.state !== 'back' && this.time - this.swungAt > 0.08 && this.time - this.swungAt < 0.42) {
      const dx = s.pos.x - p.x, dz = s.pos.z - p.z, d = Math.hypot(dx, dz), a = Math.abs(wrap(Math.atan2(dx, dz) - (this.player.yaw || 0)));
      if (d < 2.3 && s.pos.y < 2.4 && (a < 1.35 || d < 0.7)) {
        const T = clamp(Math.hypot(this.pos.x - s.pos.x, this.pos.z - s.pos.z) / 20, 0.18, 0.9); s.state = 'back'; s.t = 0; s.g = 9;
        s.vel.set((this.pos.x - s.pos.x) / T, (1.9 - s.pos.y + 0.5 * s.g * T * T) / T, (this.pos.z - s.pos.z) / T); this.emit('boss:return', { pos: s.pos.clone() }); this.emit('time:stop', { ms: 70 });
      }
    }
    if (s.pr && s.pr.set) s.pr.set(s.pos.x, s.pos.y, s.pos.z);
  }
  boom(s, atHim = false, direct = false) {
    s.gone = true; const q = s.pos.clone(); if (s.pr && s.pr.explode) s.pr.explode();
    this.emit('boss:impact', { pos: new THREE.Vector3(q.x, 0, q.z), point: q, radius: s.kind === 'gift' ? 2.4 : 1.3, power: s.kind === 'gift' ? 0.6 : 0.35, kind: s.kind, drawn: !!s.pr });
    if (atHim) { this.emit('list:nice', { id: 'returned' }); this.takeHit({ dmg: 55, posture: 26, kind: 'gift', point: q, dir: V3() }); if (!this.over) this.say('returned', this.pick(['I gave you that.', 'Ungrateful.', 'Hm. Returned to sender.']), 'angry', 2); return; }
    if (!direct) this.blast(s.id, s.kind, q.x, q.z, s.kind === 'gift' ? 2.4 : 1.35);
  }
}

// distance between the segment a-b and the vertical segment (x, y0..y1, z). out = the point on a-b
const tmp = V3();
function capDist(a, b, x, y0, y1, z, out) {
  const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, vy = y1 - y0, wx = a.x - x, wy = a.y - y0, wz = a.z - z;
  const A = ux * ux + uy * uy + uz * uz, B = uy * vy, C = vy * vy, D = ux * wx + uy * wy + uz * wz, E = vy * wy, F = A * C - B * B;
  let s = F > 1e-7 ? clamp((B * E - C * D) / F, 0, 1) : 0, t = (B * s + E) / C;
  if (t < 0) { t = 0; s = A > 1e-7 ? clamp(-D / A, 0, 1) : 0; } else if (t > 1) { t = 1; s = A > 1e-7 ? clamp((B - D) / A, 0, 1) : 0; }
  out.set(a.x + ux * s, a.y + uy * s, a.z + uz * s);
  return Math.hypot(out.x - x, out.y - (y0 + vy * t), out.z - z);
}
