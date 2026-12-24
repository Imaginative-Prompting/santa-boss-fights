// The hero: everything the player's hands do. Movement, stamina, attacks, dodges, deflects, cocoa, the lantern, getting hurt.
// Timings live in heroMoves.js. The clips are in place; this file moves the root.
import * as THREE from 'three';
import { HERO, SPEED } from './heroMoves.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
const turnTo = (a, b, max) => { const d = wrap(b - a); return Math.abs(d) <= max ? b : a + Math.sign(d) * max; };
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

const BUFFER = 0.30;          // seconds an input waits for the current move to let go
const PERFECT = 0.21;         // an attack that meets the first part of a roll was dodged on purpose
const LIGHTS = ['light1', 'light2', 'light3', 'light4'];
const ATTACKS = new Set([...LIGHTS, 'heavy', 'sprint_attack', 'roll_attack', 'counter']);
const NONE = {};
// the List (list.js) knows some of these under its own names
const ALIAS = { 'p:dodge': 'player:roll', 'p:swing': 'player:attack', 'p:heal': 'player:heal', 'p:healed': 'player:healed', 'p:hurt': 'player:hurt', 'p:evade': 'player:dodge', 'p:dead': 'player:death', 'p:deflect': 'player:deflect', 'p:block': 'player:block' };

export class Player {
  constructor({ input, camera, world, vfx, audio, anim, model, bus, boss }) {
    Object.assign(this, { input, camera, world, audio, anim, model, bus, boss });
    this._vfx = vfx || NONE;
    this.forceInvuln = false;
    this.pos = new THREE.Vector3(0, 0, 15);
    this.vel = new THREE.Vector3();
    this.radius = 0.38;
    this.height = 1.75;
    this.hpMax = 100; this.stMax = 100; this.emberMax = 100; this.flasksMax = 4;
    this.spawn = { x: 0, z: 15, yaw: Math.PI };
    this.practice = false;
    this.control = true;                         // false while a cutscene owns him
    this.dmgScale = 1;                           // damage the hero takes (s1/s3 tune)
    this._f = new THREE.Vector3(); this._w = new THREE.Vector3(); this._a = new THREE.Vector3(); this._b = new THREE.Vector3(); this._c = new THREE.Vector3();
    this._hitDir = new THREE.Vector3(); this._point = new THREE.Vector3();
    this._pull = null;
    this.trail = null;
    if (bus) bus.on('boss:break', () => { this._riposted = false; });
    // a crook-lantern you break spills its fire into yours
    if (bus) bus.on('break', (d) => { if (d && d.by === 'player' && d.what === 'lantern' && !this._dead) { this._addEmber(15); this._sound('lantern_ready', { pos: this.pos, vol: 0.35 }); } });
    if (anim) anim.onStep = (side, at) => { if (this.control !== false) this.onStep(side, at); };
    this.reset();
  }

  // ------------------------------------------------------------------ public state
  get immortal() { return this.practice || !!(globalThis.G && globalThis.G.practice); }
  /** particles: silent once vfx listens to the bus by itself */
  get vfx() { return this._vfx.bound ? NONE : this._vfx; }
  get dead() { return this._dead; }
  get maxHp() { return this.hpMax; }
  get stamina() { return this.st; }
  get maxStamina() { return this.stMax; }
  /** the player's hands are on him: no cutscene, no menu */
  get active() { return this.control && this.input.enabled !== false; }
  get grounded() { return this.pos.y <= this.ground + 0.02; }
  get locked() { return !!(this.camera && this.camera.locked); }
  get iframes() { return this._iframes(); }
  get invulnerable() { return this.forceInvuln || this._iframes(); }
  set invulnerable(v) { this.forceInvuln = !!v; }
  get deflecting() { return !!(this.act && this.act.name === 'guard' && this.act.window > 0); }
  /** 0..1 while a heavy attack is being charged */
  get charge() { const a = this.act; return a && a.name === 'heavy_charge' ? clamp(a.t / HERO.heavy_charge.full, 0, 1) : 0; }
  get state() {
    if (this._dead) return 'dead';
    const a = this.act;
    if (!a) return this.speed > 5.4 ? 'sprint' : this.speed > 0.4 ? 'move' : 'idle';
    switch (a.name) {
      case 'roll': case 'backstep': return 'roll';
      case 'drink': return 'heal';
      case 'guard': case 'block_hit': case 'deflect': return 'guard';
      case 'hit_light': case 'hit_heavy': case 'guard_break': return 'hurt';
      case 'knockdown': case 'getup': return 'down';
      case 'grabbed': return 'grabbed';
      case 'rise': return 'idle';
      case 'rest': case 'victory': case 'scripted': return 'scripted';
      default: return 'attack';
    }
  }

  reset(at) {
    if (at && at.pos) { this.spawn.x = at.pos.x; this.spawn.z = at.pos.z; if (at.yaw !== undefined) this.spawn.yaw = at.yaw; }
    this.pos.set(this.spawn.x, 0, this.spawn.z);
    this.vel.set(0, 0, 0);
    this.yaw = this.spawn.yaw;
    this.forceInvuln = false; this.control = true; this.cutscene = false;
    this.hp = this.hpMax; this.st = this.stMax; this.flasks = this.flasksMax; this.ember = 0;
    this.kindled = 0;                            // seconds the blade still burns
    this.quick = 0;
    this.counterT = 0;                           // seconds in which a light attack is a counter
    this.counterLeft = 0;
    this.act = null;
    this.buf = null;
    this.invuln = 0;
    this.speed = 0;
    this.vy = 0; this.ground = 0;
    this.stWait = 0; this.exhausted = false;
    this.now = 0;
    this.serial = 0;
    this.lastGuard = -9; this.guardSpam = 0;
    this.seen = new Map();
    this.stepDist = 0; this.stepSide = 0; this.sprintT = 0;
    this.turnRate = 0;
    this._dead = false;
    this._pull = null;
    this._wasSprint = false; this._riposted = false;
    this.regenT = 0;
    this.combo = 0;
    this.stats = { hits: 0, swings: 0, dodges: 0, perfect: 0, deflects: 0, blocks: 0, hurt: 0, heals: 0, arts: 0, crits: 0 };
    this._stopTrail();
    this._overlay(null);
    this.setHidden(false);
    if (this.anim && this.anim.reset) this.anim.reset();
    if (this.anim && this.anim.setCharge) this.anim.setCharge(0);
    this._sync(0);
  }

  teleport(p, yaw) { this.pos.set(p.x, p.y || 0, p.z); if (yaw !== undefined) this.yaw = yaw; this.vel.set(0, 0, 0); this._sync(0); }
  setHidden(h) {
    const m = this.model; if (!m) return;
    if (m.setVisible) m.setVisible(!h); else if (m.group) m.group.visible = !h;   // the cloak lives beside the body in the scene
  }

  /** cutscenes: play a clip and hold still; control comes back with free() */
  script(name) { this._drop(); this.act = { name: 'scripted', clip: name, t: 0, d: HERO[name] || {} }; this._play(name, 0.25); this.vel.set(0, 0, 0); }
  free() { if (this.act && this.act.name === 'scripted') { this.act = null; this._loco(true); } this.control = true; }

  /** the fight begins: up from his knees, and yours at once */
  wake() {
    this.control = true;
    const kneeling = this.anim && this.anim.name === 'rest';
    this._drop();
    if (kneeling) this._begin('rise', { fade: 0.2 }); else this._loco(true);
  }
  /** kneeling in the snow: title and intro */
  rest() { this._drop(); this.act = { name: 'scripted', clip: 'rest', t: 0, d: HERO.rest }; this._play('rest', 0); this.vel.set(0, 0, 0); }
  /** only the picture: for the title screen, where the fight stands still */
  visual(dt) { this._sync(dt); }

  // ------------------------------------------------------------------ frame
  update(dt) {
    if (!(dt >= 0)) return;
    if (this.quick > 0) { this.quick -= dt; dt *= 2.5; }   // after a perfect dodge the night slows down. He does not
    this.now += dt;
    this.invuln = Math.max(0, this.invuln - dt);
    this.counterT = Math.max(0, this.counterT - dt);
    if (this.kindled > 0) { this.kindled = Math.max(0, this.kindled - dt); if (this.kindled === 0) this._emit('p:kindleEnd'); }
    this._listen(dt);
    this._staminaTick(dt);
    if (this.act) this._runAct(dt); else this._free(dt);
    this._physics(dt);
    this._practiceTick(dt);
    this._sync(dt);
  }

  // ------------------------------------------------------------------ input
  _listen(dt) {
    if (this.buf) { this.buf.age += dt; if (this.buf.age > BUFFER) this.buf = null; }
    if (!this.active || this._dead) { this.buf = null; return; }
    const I = this.input;
    if (I.pressed('light')) this.buf = { a: 'light', age: 0 };
    if (I.pressed('heavy')) this.buf = { a: 'heavy', age: 0 };
    if (I.pressed('art')) this.buf = { a: 'art', age: 0 };
    if (I.pressed('flask')) this.buf = { a: 'flask', age: 0 };
    if (I.pressed('guard')) this.buf = { a: 'guard', age: 0 };
    if (I.pressed('dodge')) this.buf = { a: 'dodge', age: 0 };
  }

  /** the direction the stick asks for, in the world. Under lock-on "forward" is toward him, so circling stays a circle. */
  _wish() {
    const I = this.input, w = this._w;
    if (!this.active) { w.set(0, 0, 0); return 0; }
    let yaw = this.camera ? this.camera.yaw : this.yaw;
    if (this.locked && this.boss) {
      const by = Math.atan2(this.boss.pos.x - this.pos.x, this.boss.pos.z - this.pos.z);
      const near = this._distToBoss() > 0.6 ? 0.85 : 0.3;
      yaw = yaw + wrap(by - yaw) * near;
    }
    const s = Math.sin(yaw), c = Math.cos(yaw), mx = I.move.x, my = I.move.y;
    w.set(s * my - c * mx, 0, c * my + s * mx);
    const l = w.length();
    if (l > 1e-4) w.multiplyScalar(1 / l);
    return Math.min(1, l);
  }

  _bossYaw() { return Math.atan2(this.boss.pos.x - this.pos.x, this.boss.pos.z - this.pos.z); }
  _distToBoss() { return this.boss ? Math.hypot(this.boss.pos.x - this.pos.x, this.boss.pos.z - this.pos.z) - (this.boss.radius || 1) : 99; }
  _bossUp() { const b = this.boss; return !!(b && b.pos && !b.dead && b.hp > 0 && b.state !== 'dead' && b.state !== 'gone'); }

  /** start whatever is waiting in the buffer, if the running move lets it (gate = seconds since it began) */
  _consume(allow) {
    const b = this.buf;
    if (!b || !allow(b.a)) return false;
    switch (b.a) {
      case 'dodge':
        if (!this._canPay(b)) return false;
        this.buf = null; this._dodge(); return true;
      case 'light':
        if (this._riposteReady()) { this.buf = null; this._riposte(); return true; }
        if (!this._canPay(b)) return false;
        this.buf = null; this._light(); return true;
      case 'heavy':
        if (this._riposteReady()) { this.buf = null; this._riposte(); return true; }
        if (!this._canPay(b)) return false;
        this.buf = null; this._heavyCharge(); return true;
      case 'guard': this.buf = null; this._guard(true); return true;
      case 'flask': this.buf = null; return this._drink();
      case 'art': this.buf = null; return this._art();
    }
    return false;
  }

  /** out of breath: the press waits in the buffer, so it comes out the moment he has any stamina again */
  _canPay(b) {
    if (this.st > 0) return true;
    if (!b.told) { b.told = true; this._sound('no_stamina', { vol: 0.7 }); this._emit('p:nostamina', { st: this.st }); }
    return false;
  }
  _spend(n) { if (this.st > 0 && this.st - n <= 0) this._emit('p:exhausted', {}); this.st = Math.max(-22, this.st - n); this.stWait = Math.max(this.stWait, 0.42); }

  _staminaTick(dt) {
    if (this.stWait > 0) { this.stWait -= dt; return; }
    const a = this.act;
    let r = 46;
    if (a && a.name === 'guard') r = 17;
    else if (a && a.name === 'heavy_charge') r = 0;
    else if (a && (a.name === 'drink')) r = 30;
    if (this.state === 'sprint' && this._wasSprint) r = 0;
    this.st = Math.min(this.stMax, this.st + r * dt);
  }

  // ------------------------------------------------------------------ free movement
  _free(dt) {
    if (this._consume(() => true)) return;
    if (this.active && this.input.held('guard')) { this._guard(false); return; }
    const mag = this._wish();
    const wantSprint = mag > 0.5 && this.input.sprinting && this.active;
    let sprint = wantSprint && this.st > 0 && !(this.exhausted);
    if (this.st <= 0) this.exhausted = true;
    if (this.exhausted && (this.st > 25 || !wantSprint)) this.exhausted = false;
    if (sprint) { this.st = Math.max(-1, this.st - 10.5 * dt); this.stWait = 0.25; this.sprintT += dt; }
    else this.sprintT = 0;
    this._wasSprint = sprint;
    this._move(dt, mag, sprint, 1);
  }

  /** accelerate toward the wish direction; scale < 1 slows him (guarding, drinking) */
  _move(dt, mag, sprint, scale, face = true) {
    const w = this._w, lock = this.locked && this._bossUp() && !sprint;
    let sp = 0;
    if (mag > 0.05) {
      const walkish = mag < 0.55 ? SPEED.walk : lerp(SPEED.walk, SPEED.run, smooth((mag - 0.5) / 0.35));
      sp = sprint ? SPEED.sprint : walkish;
      if (lock) {
        // back-pedalling and strafing are a little slower than running at him
        const along = w.x * Math.sin(this.yaw) + w.z * Math.cos(this.yaw);
        const k = along >= 0 ? lerp(SPEED.strafe, SPEED.run, along) : lerp(SPEED.strafe, SPEED.back, -along);
        sp *= k / SPEED.run;
      }
    }
    sp *= scale;
    const tx = w.x * sp, tz = w.z * sp;
    const dvx = tx - this.vel.x, dvz = tz - this.vel.z, dl = Math.hypot(dvx, dvz);
    const acc = (sp > 0.1 ? (sprint ? 30 : 42) : 36) * dt;
    if (dl <= acc || dl === 0) { this.vel.x = tx; this.vel.z = tz; }
    else { this.vel.x += dvx / dl * acc; this.vel.z += dvz / dl * acc; }
    if (!face) return;
    const before = this.yaw;
    if (lock) this.yaw = this.yaw + wrap(this._bossYaw() - this.yaw) * (1 - Math.exp(-16 * dt));
    else if (mag > 0.05) this.yaw = this.yaw + wrap(Math.atan2(w.x, w.z) - this.yaw) * (1 - Math.exp(-(sprint ? 9 : 15) * dt));
    if (dt > 0) this.turnRate = damp(this.turnRate, wrap(this.yaw - before) / dt, 12, dt);
  }

  // ------------------------------------------------------------------ starting moves
  _begin(name, extra) {
    this._drop();
    const d = HERO[name];
    this.act = Object.assign({ name, d, t: 0, id: ++this.serial, landed: false, smashed: false }, extra);
    this._play(name, extra && extra.fade !== undefined ? extra.fade : 0.07, extra && extra.start);
    return this.act;
  }
  /** leave the running move cleanly */
  _drop() {
    this._stopTrail();
    this._overlay(null);
    if (this.anim && this.anim.setCharge) this.anim.setCharge(0);
    if (this._chargeSnd) { this._chargeSnd.stop && this._chargeSnd.stop(0.08); this._chargeSnd = null; }
    this.act = null;
  }
  _end() { this._drop(); this._loco(true); }

  _light() {
    const a = this.act;
    if (this.counterT > 0) { this.counterT = 0; return this._attack('counter'); }
    if (a && (a.name === 'roll' || a.name === 'backstep')) return this._attack('roll_attack');
    if (this._wasSprint && this.speed > 5.2) return this._attack('sprint_attack');
    let n = 0;
    if (a && a.name.startsWith('light')) n = (LIGHTS.indexOf(a.name) + 1) % 4;
    else if (a && a.name === 'counter') n = 2;
    else if (a && a.name === 'heavy') n = 1;
    else if (a && (a.name === 'roll_attack' || a.name === 'sprint_attack')) n = 1;
    else if (this.now - (this.comboEnd || -9) < 0.28 && this.comboNext) n = this.comboNext;
    this._attack(LIGHTS[n]);
  }

  _attack(name, extra) {
    const act = this._begin(name, extra);
    const d = act.d;
    this._spend(d.st);
    this.stats.swings++;
    act.kind = name === 'heavy' ? (act.power >= 1 ? 'charged' : 'heavy') : name === 'counter' ? 'counter' : name === 'sprint_attack' ? 'sprint' : name === 'roll_attack' ? 'roll' : 'light';
    act.aim = this._aimYaw(name === 'counter' ? 7 : 4.2);
    act.carry = this._carry(d);
    const i = LIGHTS.indexOf(name);
    this.combo = i >= 0 ? i + 1 : 1;
    this._emit('p:swing', { kind: act.kind === 'charged' || name === 'heavy' ? 'heavy' : 'light', name, combo: this.combo, i: this.combo, n: this.combo, stamina: this.st, dist: this._distToBoss() });
    return act;
  }

  /** where a swing goes: at him if he is roughly there, else where the stick points, else straight on */
  _aimYaw(range) {
    const mag = this._wish();
    const want = mag > 0.2 ? Math.atan2(this._w.x, this._w.z) : this.yaw;
    if (this._bossUp()) {
      const by = this._bossYaw(), dist = this._distToBoss();
      if (this.locked && dist < 14) return by;
      if (dist < range && Math.abs(wrap(by - want)) < 1.15) return by;
    }
    return want;
  }

  /** metres the lunge carries: never through him, a little longer when he is just out of reach */
  _carry(d) {
    let m = d.move;
    if (this._bossUp()) {
      const off = Math.abs(wrap(this._bossYaw() - (this.act ? this.act.aim : this.yaw)));
      if (off < 0.7) {
        const gap = this._distToBoss() - this.radius - 0.35;
        if (this.act && this.act.name === 'counter') m = clamp(gap, 0.3, 4.6);
        else if (gap < m) m = Math.max(0, gap);
        else if (gap < m + 1.0) m = Math.min(gap, m * 1.35);
      }
    }
    return m;
  }

  _heavyCharge() {
    const a = this._begin('heavy_charge', { fade: 0.09, full: false });
    a.aim = this._aimYaw(5);
    this._chargeSnd = this._sound('charge_up', { vol: 0.55, pos: this.pos });
    this._emit('p:charge', {});
  }

  _dodge() {
    const mag = this._wish(), from = this.act;
    this._wasSprint = false;
    if (mag < 0.25) {
      const a = this._begin('backstep', { fade: 0.05 });
      a.dir = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      this._spend(a.d.st);
      this._sound('backstep', { pos: this.pos });
      this.vfx.dust && this.vfx.dust(this.pos, { power: 0.35 });
      this._emit('p:dodge', { dir: a.dir, side: 'back', back: true, step: true });
    } else {
      const dir = this._w.clone();
      const side = this._sideOf(dir);
      const a = this._begin('roll', { fade: 0.05 });
      a.dir = dir; a.side = side;
      a.yaw = Math.atan2(dir.x, dir.z);
      this._spend(a.d.st);
      this._sound('roll', { pos: this.pos });
      this.vfx.dust && this.vfx.dust(this.pos, { power: 0.7 });
      this._emit('p:dodge', { dir: a.dir, side, back: side === 'back', step: false, from: from ? from.name : 'free' });
      this._body('addSnow', 0.35);
    }
    this.stats.dodges++;
    this._rumble(0.0, 0.25, 60);
  }

  _sideOf(dir) {
    const y = this._bossUp() ? this._bossYaw() : this.yaw;
    const f = dir.x * Math.sin(y) + dir.z * Math.cos(y), r = -dir.x * Math.cos(y) + dir.z * Math.sin(y);
    return Math.abs(f) > Math.abs(r) ? (f > 0 ? 'forward' : 'back') : (r > 0 ? 'right' : 'left');
  }

  _guard(fresh) {
    // hammering the button shrinks the deflect window; a calm press gets all of it
    const since = this.now - this.lastGuard;
    if (fresh) {
      this.guardSpam = since < 0.55 ? Math.min(3, this.guardSpam + 1) : 0;
      this.lastGuard = this.now;
    }
    this._drop();
    const w = fresh ? HERO.guard.window * [1, 0.7, 0.45, 0.3][this.guardSpam] : 0;
    this.act = { name: 'guard', d: HERO.guard, t: 0, id: ++this.serial, window: w };
    this._overlay('guard');
    if (fresh) this._sound('guard', { pos: this.pos, vol: 0.5 });
  }

  _drink() {
    if (this.flasks <= 0) {
      this._sound('no_stamina', { vol: 0.7 });
      this._emit('p:noflask', {});
      return false;
    }
    this._drop();
    this.act = { name: 'drink', d: HERO.drink, t: 0, id: ++this.serial, done: false };
    this._overlay('drink');
    this._sound('drink', { pos: this.pos });
    this._emit('p:heal', { dist: this._distToBoss(), flasks: this.flasks });
    return true;
  }

  _art() {
    if (this.ember < 50) { this._sound('no_stamina', { vol: 0.6 }); this._emit('p:noember', {}); return false; }
    this.ember -= 50;
    const a = this._begin('art', { fade: 0.08 });
    a.aim = this._aimYaw(8);
    this.stats.arts++;
    this._sound('charge_up', { pos: this.pos, vol: 0.8, pitch: 1.4 });
    this._emit('p:art', { ember: this.ember });
    return true;
  }

  _riposteReady() {
    const b = this.boss;
    if (!this._bossUp() || !b.staggered || b.riposting || this._riposted || this._distToBoss() > 2.4) return false;
    return Math.abs(wrap(this._bossYaw() - this.yaw)) < 1.4;
  }

  _riposte() {
    const b = this.boss;
    if (b.beginRiposte && b.beginRiposte() === false) { this._light(); return; }
    this._riposted = true;                       // one per fall
    const a = this._begin('riposte', { fade: 0.08 });
    this.stats.crits++;
    // glide to the spot in front of him
    const by = b.yaw || 0, r = (b.radius || 1) + 0.62;
    a.from = this.pos.clone();
    a.to = new THREE.Vector3(b.pos.x + Math.sin(by) * r, 0, b.pos.z + Math.cos(by) * r);
    this.invuln = Math.max(this.invuln, a.d.dur + 0.3);
    this._emit('p:riposte', { pos: this.pos });
    if (this.camera && this.camera.crit) this.camera.crit(a.d.dur - 0.15);
  }

  // ------------------------------------------------------------------ running moves
  _runAct(dt) {
    const a = this.act, d = a.d, t0 = a.t;
    a.t += dt;
    const t = a.t;
    if (ATTACKS.has(a.name)) { this._runAttack(a, d, t0, t, dt); return; }
    switch (a.name) {
      case 'heavy_charge': {
        a.aim = this._aimYaw(6);
        this.yaw = turnTo(this.yaw, a.aim, 7 * dt);
        this._move(dt, this._wish() * 0.99, false, SPEED.charge / SPEED.run, false);
        const c = clamp(t / d.full, 0, 1);
        if (this.anim.setCharge) this.anim.setCharge(c);
        if (c >= 1 && !a.full) {
          a.full = true;
          this._sound('tell_flash', { pos: this.pos, vol: 0.7, pitch: 1.5 });
          if (this.vfx.glint) this.vfx.glint(this._bladeTip(this._c), { color: 0x9fe8ff, size: 0.9 });
          this._rumble(0.3, 0.6, 90);
        }
        if (this._consume(x => x === 'dodge' || x === 'guard')) return;
        if (t >= 0.14 && (!this.input.held('heavy') || t >= d.auto)) {
          const power = clamp((t - 0.2) / (d.full - 0.2), 0, 1);
          this._emit('p:release', { charge: power, secs: t });
          this._attack('heavy', { power, fade: 0.04 });
          this._sound('swing_heavy', { pos: this.pos, pitch: lerp(1.05, 0.85, power) });
        }
        break;
      }
      case 'roll': case 'backstep': {
        const T = a.name === 'roll' ? 0.56 : 0.40;
        // quick out, long glide: the integral of the profile is exactly d.move
        const u0 = clamp(t0 / T, 0, 1), u1 = clamp(t / T, 0, 1);
        const s = (u) => 1 - Math.pow(1 - u, 1.75);
        const v = dt > 0 ? (s(u1) - s(u0)) * d.move / dt : 0;
        this.vel.x = a.dir.x * v; this.vel.z = a.dir.z * v;
        if (a.yaw !== undefined) this.yaw = this.yaw + wrap(a.yaw - this.yaw) * (1 - Math.exp(-30 * dt));
        if (!a.smashed && t > 0.1) { a.smashed = true; this._smash(this.pos.x + a.dir.x * 0.7, this.pos.z + a.dir.z * 0.7, 0.75, 0.5, a.dir.x, a.dir.z); }
        if (a.name === 'roll' && !a.land && t > 0.40) { a.land = true; this.vfx.dust && this.vfx.dust(this.pos, { power: 0.4 }); this._sound('step_snow', { pos: this.pos, vol: 0.8 }); }
        if (t >= d.next && this._consume(x => x !== 'dodge')) return;
        if (t >= d.roll && this._consume(x => x === 'dodge')) return;
        if (t >= d.roll && this._wish() > 0.3) { this._end(); return; }
        if (t >= d.dur) this._end();
        break;
      }
      case 'guard': {
        a.window = Math.max(0, a.window - dt);
        const mag = this._wish();
        this._move(dt, mag, false, SPEED.guard / SPEED.run);
        if (this._consume(x => x !== 'guard')) return;
        if (this.buf && this.buf.a === 'guard') { this.buf = null; this._guard(true); return; }
        // a tap still shows the parry; holding keeps the guard up
        if (!this.input.held('guard') && t > 0.20) this._end();
        break;
      }
      case 'deflect':
        this._slide(dt, 7);
        if (this._bossUp()) this.yaw = this.yaw + wrap(this._bossYaw() - this.yaw) * (1 - Math.exp(-12 * dt));
        if (t >= d.next && this._consume(() => true)) return;
        if (t >= d.dur * 0.6 && (this.input.held('guard'))) { this._guard(false); return; }
        if (t >= d.dur) this._end();
        break;
      case 'block_hit':
        this._slide(dt, 6);
        if (t >= 0.2 && this._consume(() => true)) return;
        if (t >= d.dur) { if (this.input.held('guard')) this._guard(false); else this._end(); }
        break;
      case 'drink': {
        this._move(dt, this._wish(), false, SPEED.drink / SPEED.run);
        if (!a.done && t >= d.heal) {
          a.done = true;
          if (!this.immortal) this.flasks--;
          const before = this.hp;
          this.hp = Math.min(this.hpMax, this.hp + 48);
          this.stats.heals++;
          this._sound('heal', { pos: this.pos });
          if (this.vfx.heal) this.vfx.heal(this.pos);
          this._emit('p:healed', { gained: this.hp - before, hp: this.hp, flasks: this.flasks });
        }
        if (t >= d.roll && this._consume(() => true)) return;
        if (t < d.heal * 0.5 && this._consume(x => x === 'dodge')) return;   // not swallowed yet: may still be thrown away
        if (t >= d.dur) this._end();
        break;
      }
      case 'art': this._runArt(a, d, t, dt); break;
      case 'riposte': this._runRiposte(a, d, t, dt); break;
      case 'hit_light': case 'hit_heavy': case 'guard_break':
        this._slide(dt, a.name === 'hit_heavy' ? 3.6 : 5);
        if (t >= d.roll && this._consume(x => a.name !== 'guard_break' || x === 'dodge')) return;
        if (t >= d.dur) this._end();
        break;
      case 'knockdown':
        if (this.pos.y > this.ground + 0.01 || this.vy > 0) this._slide(dt, 0.35);
        else {
          if (!a.landed) {
            a.landed = true;
            this._body('addSnow', 0.6);
            this._sound('roll', { pos: this.pos, vol: 1.1, pitch: 0.8 });
            this.vfx.dust && this.vfx.dust(this.pos, { power: 1 });
            this._shake(0.3);
          }
          this._slide(dt, 4.5);
        }
        // a dodge pressed as he lands rolls him straight back onto his feet
        if (a.landed && t > d.land + 0.06 && !this._dead && this.buf && this.buf.a === 'dodge') { this.buf = null; this.invuln = 0.1; this._dodge(); return; }
        if (t >= d.dur) { this.invuln = Math.max(this.invuln, HERO.getup.dur + 0.15); this._begin('getup', { fade: 0.1 }); }
        break;
      case 'getup':
        this._slide(dt, 6);
        if (t >= d.roll && this._consume(() => true)) return;
        if (t >= d.dur) this._end();
        break;
      case 'rise':                                  // cosmetic: any input takes over at once
        this._slide(dt, 9);
        if (this._consume(() => true)) return;
        if (t >= d.dur || (t > 0.1 && this._wish() > 0.2)) this._end();
        break;
      case 'dead': this._slide(dt, 5); break;
      case 'grabbed': this.vel.set(0, 0, 0); break;
      case 'scripted': this.vel.set(0, 0, 0); break;
      default: this._end();
    }
  }

  _runAttack(a, d, t0, t, dt) {
    // he turns with you until the blade is out, then the swing is committed
    if (t < d.on) {
      if (this._bossUp() && this.locked) a.aim = this._bossYaw();
      this.yaw = turnTo(this.yaw, a.aim, (a.name === 'counter' ? 26 : 13) * dt);
    }
    // lunge, eased; the integral over m0..m1 is a.carry
    const u = (x) => smooth((x - d.m0) / Math.max(0.01, d.m1 - d.m0));
    const v = dt > 0 ? (u(t) - u(t0)) * a.carry / dt : 0;
    this.vel.x = Math.sin(this.yaw) * v; this.vel.z = Math.cos(this.yaw) * v;

    const heavy = a.kind === 'heavy' || a.kind === 'charged' || a.name === 'light4';
    if (!a.whoosh && t >= d.on - 0.05) {
      a.whoosh = true;
      if (a.name !== 'heavy') this._sound(heavy || a.name === 'counter' || a.name === 'sprint_attack' ? 'swing_heavy' : 'swing_light', { pos: this.pos, pitch: 1 + (this.combo - 1) * 0.05 });
    }
    if (t >= d.on - 0.06 && t <= d.off + 0.05) this._pushTrail(a); else if (t > d.off + 0.05) this._stopTrail();
    if (t >= d.on && t0 < d.off) {
      if (!a.landed && t >= d.hit - 0.014) this._tryHit(a, d);   // not before the steel is in him: the freeze must show the blade where the blood is
      if (!a.smashed) {
        a.smashed = true;
        const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
        const n = this._smash(this.pos.x + fx * 1.2, this.pos.z + fz * 1.2, 1.05, heavy ? 1 : 0.6, fx, fz);
        if (n > 0) { this._stop(35); this._shake(0.18); this._rumble(0.3, 0.3, 70); }
      }
    }
    if (t >= d.roll && this._consume(x => x === 'dodge' || x === 'guard' || x === 'flask' || x === 'art')) return;
    if (t >= d.next && this._consume(() => true)) return;
    if (t >= d.dur * 0.86 && this._wish() > 0.3) { this._finishAttack(a); return; }
    if (t >= d.dur) this._finishAttack(a);
  }
  _finishAttack(a) {
    this.comboEnd = this.now;
    const i = LIGHTS.indexOf(a.name);
    this.comboNext = i >= 0 ? (i + 1) % 4 : 0;
    this._end();
  }

  // ------------------------------------------------------------------ hitting him
  _tryHit(a, d) {
    if (!this._bossUp()) return;
    const hit = this._sector(d.arc, d.reach, this._point);
    if (!hit) return;
    a.landed = true;
    const sw = this.anim && this.anim.sword;
    if (sw && sw.base && sw.tip) { const y = sw.base.y + (sw.tip.y - sw.base.y) * 0.8; if (Number.isFinite(y)) this._point.y = clamp(y, 0.5, 2.6); }
    const burning = this.kindled > 0;
    let dmg = d.dmg, poise = d.poise, power = 0.45;
    if (a.name === 'heavy') { dmg = lerp(d.dmg, d.dmg * 2.05, a.power); poise = lerp(d.poise, d.poise * 2.1, a.power); power = lerp(0.65, 1, a.power); }
    if (a.name === 'light4' || a.name === 'counter' || a.name === 'sprint_attack') power = 0.75;
    if (burning) dmg *= 1.25;
    this._strike({ dmg, poise, kind: a.kind, name: a.name, power, part: hit.part });
  }

  _strike({ dmg, poise, kind, name, power, part }) {
    const p = this._point, dir = this._hitDir.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    dmg = Math.round(dmg);
    const crit = kind === 'riposte';
    let r = null;
    try {
      r = this.boss.takeHit({ id: this.serial, dmg, damage: dmg, posture: poise, poise, kind: crit ? 'crit' : (kind === 'charged' || kind === 'heavy' || kind === 'art') ? 'heavy' : 'light', style: kind, name, point: p, dir, part, burning: this.kindled > 0, source: 'hero' });
    } catch (e) { if (this.bus && this.bus.report) this.bus.report(e); }
    const res = typeof r === 'string' ? r : r ? (r.result || (r.blocked ? 'immune' : r.dead ? 'dead' : 'hit')) : 'hit';
    if (res === 'dead' && this.boss.hp <= 0 && !(r && r.dealt) && r && r.crit === undefined) return r;   // he was already gone
    if (res === 'immune' || res === 'blocked') {
      if (this.vfx.hit) this.vfx.hit(p, dir, { kind: 'armor', power: 0.5 });
      this._sound('hit_armor', { pos: p });
      this._stop(40); this._shake(0.12);
      return r;
    }
    const dealt = r && typeof r === 'object' ? (r.dealt ?? r.dmg ?? dmg) : dmg;
    this.stats.hits++;
    const big = power > 0.7;
    if (this.vfx.hit) this.vfx.hit(p, dir, { kind: crit ? 'crit' : big ? 'heavy' : 'flesh', power, fire: this.kindled > 0 });
    this._sound(big ? 'hit_heavy' : 'hit_flesh', { pos: p, vol: 0.8 + power * 0.4, pitch: 1.04 - power * 0.1 });
    this._stop(crit ? 130 : lerp(38, 105, power));
    this._shake(lerp(0.12, 0.42, power));
    if (this.camera && this.camera.kick) this.camera.kick(dir, power * 0.6);
    this._rumble(power * 0.9, 0.3 + power * 0.5, 70 + power * 110);
    if (kind !== 'art') this._addEmber(kind === 'counter' ? 12 : kind === 'charged' ? 14 : big ? 10 : 6);
    this._emit('p:hitBoss', { dmg: dealt, point: p, dir, kind, name, crit, power, combo: this.combo, part });
    return r;
  }

  /** is any part of him inside the swing? writes the contact point. The sector is what the blade sweeps, so what looks like a hit is one. */
  _sector(arc, reach, out) {
    const b = this.boss, half = arc * Math.PI / 360;
    let list = null;
    if (b.hurtShapes) list = b.hurtShapes(); else if (b.hurtCapsules) list = b.hurtCapsules();
    if (!list || !list.length) {
      this._fallback = this._fallback || [{ a: new THREE.Vector3(), b: new THREE.Vector3(), r: 0.85, part: 'body' }];
      const s = this._fallback[0]; s.r = (b.radius || 1) * 0.85;
      s.a.set(b.pos.x, b.pos.y + 0.6, b.pos.z); s.b.set(b.pos.x, b.pos.y + 3, b.pos.z);
      list = this._fallback;
    }
    let best = null, bestD = 1e9;
    const px = this.pos.x, pz = this.pos.z, hy = this.pos.y + 1.15;
    for (const s of list) {
      // the point of the capsule axis nearest to the blade's height, then nearest in plan
      const lowY = Math.min(s.a.y, s.b.y) - s.r, highY = Math.max(s.a.y, s.b.y) + s.r;
      if (lowY > this.pos.y + 2.75 || highY < this.pos.y + 0.05) continue;
      const ax = s.a.x, az = s.a.z, bx = s.b.x - ax, bz = s.b.z - az, by = s.b.y - s.a.y;
      const L = bx * bx + bz * bz;
      let k = L > 1e-6 ? clamp(((px - ax) * bx + (pz - az) * bz) / L, 0, 1) : 0;
      if (L <= 1e-3 && Math.abs(by) > 1e-3) k = clamp((hy - s.a.y) / by, 0, 1);
      const cx = ax + bx * k, cz = az + bz * k, cy = s.a.y + by * k;
      if (cy - s.r > this.pos.y + 2.75) continue;
      const dx = cx - px, dz = cz - pz, d = Math.hypot(dx, dz);
      const gap = d - s.r;
      if (gap > reach) continue;
      if (d > s.r + 0.1) {
        const off = Math.abs(wrap(Math.atan2(dx, dz) - this.yaw)) - Math.asin(clamp(s.r / d, 0, 1));
        if (off > half) continue;
      }
      if (gap < bestD) {
        bestD = gap; best = s;
        const q = d > 1e-3 ? Math.max(0, d - s.r) / d : 0;
        out.set(px + dx * q, clamp(hy + 0.15, cy - s.r, cy + s.r), pz + dz * q);
      }
    }
    return best;
  }

  _runArt(a, d, t, dt) {
    if (t < d.hit) {
      if (this._bossUp()) a.aim = this._bossYaw();
      this.yaw = turnTo(this.yaw, a.aim, 10 * dt);
    }
    this._slide(dt, 9);
    if (!a.fired && t >= d.hit) {
      a.fired = true;
      this.kindled = 9;
      const f = this._f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      const c = this._c.copy(this.pos).addScaledVector(f, 1.2); c.y = 1.1;
      if (this.vfx.lanternBurst) this.vfx.lanternBurst(c, f, { radius: d.reach });
      else {
        if (this.vfx.explosion) this.vfx.explosion(c, { radius: d.reach * 0.6, kind: 'fire' });
        if (this.vfx.shockwave) this.vfx.shockwave(this.pos, { radius: d.reach, duration: 0.4, color: 0xffa040 });
      }
      if (this.vfx.flash) this.vfx.flash(c, { color: 0xffa040, intensity: 60, duration: 0.5 });
      this._sound('lantern_burst', { pos: this.pos, vol: 1.2 });
      this._shake(0.5); this._rumble(0.9, 0.9, 220);
      if (this.camera && this.camera.punch) this.camera.punch(6);
      this._smash(this.pos.x + f.x * 2, this.pos.z + f.z * 2, 3.2, 1, f.x, f.z);
      this._emit('p:burst', { pos: this.pos, radius: d.reach, dir: f });
      if (this._bossUp() && this._sector(d.arc, d.reach, this._point)) this._strike({ dmg: d.dmg, poise: d.poise, kind: 'art', name: 'art', power: 1 });
    }
    if (t >= d.roll && this._consume(x => x === 'dodge' || x === 'guard')) return;
    if (t >= d.next && this._consume(() => true)) return;
    if (t >= d.dur) this._end();
  }

  _runRiposte(a, d, t, dt) {
    const k = smooth(t / 0.26);
    this.vel.set(0, 0, 0);
    this.pos.x = lerp(a.from.x, a.to.x, k); this.pos.z = lerp(a.from.z, a.to.z, k);
    if (this.boss) this.yaw = this.yaw + wrap(this._bossYaw() - this.yaw) * (1 - Math.exp(-20 * dt));
    const b = this.boss, face = this._f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    if (!a.stab && t >= d.hit) {
      a.stab = true;
      this._point.copy(this.pos).addScaledVector(face, 0.95); this._point.y = 1.35;
      this._strike({ dmg: d.dmg, poise: 0, kind: 'riposte', name: 'riposte', power: 1 });
      this._sound('riposte', { pos: this._point });
      this._slow(0.32, 0.55);
      this._shake(0.6);
    }
    if (!a.pulled && t >= d.pull) {
      a.pulled = true;
      this._point.copy(this.pos).addScaledVector(face, 0.95); this._point.y = 1.35;
      if (this._bossUp()) {
        try { b.takeHit({ id: ++this.serial, dmg: d.dmgPull, damage: d.dmgPull, posture: 0, poise: 0, kind: 'crit', style: 'ripostePull', point: this._point, dir: face, source: 'hero' }); } catch (e) { if (this.bus && this.bus.report) this.bus.report(e); }
      }
      if (this.vfx.hit) this.vfx.hit(this._point, face.clone().negate(), { kind: 'crit', power: 1 });
      this._sound('hit_heavy', { pos: this._point, pitch: 0.8 });
      this._stop(90); this._shake(0.5); this._rumble(1, 1, 260);
      this._addEmber(20);
    }
    if (t >= d.pull + 0.3 && this._consume(() => true)) return;
    if (t >= d.dur) this._end();
  }

  _addEmber(n) {
    const was = this.ember;
    this.ember = Math.min(this.emberMax, this.ember + n);
    if (Math.floor(was / 50) < Math.floor(this.ember / 50)) { this._emit('p:emberReady', { ember: this.ember }); this._sound('lantern_ready', { pos: this.pos, vol: 0.6 }); }
  }

  // ------------------------------------------------------------------ being hit
  _iframes() {
    if (this._dead || this.forceInvuln) return true;
    if (this.invuln > 0) return true;
    const a = this.act;
    if (!a) return false;
    if (a.name === 'roll' || a.name === 'backstep') return a.t >= a.d.i0 && a.t <= a.d.i1;
    return a.name === 'riposte' || a.name === 'grabbed' || a.name === 'scripted';
  }

  /** the boss calls this every frame a hitbox touches the hero. One swing (id, or move name) counts once. */
  receiveHit(h) { return this.takeHit(h); }
  takeHit(h) {
    if (this._dead || this.forceInvuln) return 'ignored';
    const a = this.act;
    if (a && (a.name === 'grabbed' || a.name === 'riposte' || a.name === 'scripted') && h.kind !== 'slam') return 'ignored';
    const key = h.id !== undefined ? 'id' + h.id : 'm' + (h.move || h.kind);
    const seen = this.seen.get(key);
    if (seen !== undefined && (h.id !== undefined ? this.now - seen < 6 : this.now - seen < 0.45)) { if (h.id === undefined) this.seen.set(key, this.now); return 'ignored'; }
    const mark = () => { this.seen.set(key, this.now); if (this.seen.size > 40) this.seen.delete(this.seen.keys().next().value); };

    const dmg = Math.max(0, h.dmg ?? h.damage ?? 10), kind = h.kind || 'light';
    // the way the blow travels
    const dir = this._hitDir;
    if (h.dir && (h.dir.x || h.dir.z)) dir.set(h.dir.x, 0, h.dir.z);
    else if (h.from) dir.set(this.pos.x - h.from.x, 0, this.pos.z - h.from.z);
    else if (this.boss) dir.set(this.pos.x - this.boss.pos.x, 0, this.pos.z - this.boss.pos.z);
    if (dir.lengthSq() < 1e-6) dir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    dir.normalize();
    const src = h.from || (this.boss && this.boss.pos) || this.pos;

    // ---- rolled through it
    if (a && (a.name === 'roll' || a.name === 'backstep') && a.t >= a.d.i0 && a.t <= a.d.i1) {
      mark();
      const perfect = a.t <= PERFECT;
      if (!a.dodged) {
        a.dodged = true;
        if (perfect) this._perfect(h);
        else { this._addEmber(6); this._sound('dodge', { pos: this.pos, vol: 0.5 }); }
        this._emit('p:evade', { move: h.move, perfect, dir: a.side || 'back', pos: this.pos, yaw: this.yaw });
        if (perfect) return 'perfect';
      }
      return 'dodged';
    }
    if (this.invuln > 0) return 'ignored';

    // ---- blade in the way?
    const no = h.unblockable || h.guard === 'no' || kind === 'grab';
    const toSrc = Math.atan2(src.x - this.pos.x, src.z - this.pos.z);
    const facing = Math.abs(wrap(toSrc - this.yaw)) < 1.9;
    const guarding = a && (a.name === 'guard' || a.name === 'block_hit' || (a.name === 'deflect' && this.input.held('guard')));
    if (guarding && facing && !no) {
      if (a.name === 'guard' && a.window > 0 && h.parry !== false) { mark(); return this._deflected(h, dir, toSrc); }
      mark();
      return this._blocked(h, dir, dmg, toSrc);
    }

    // ---- it lands
    mark();
    return this._hurt(h, dir, dmg, kind);
  }

  _perfect(h) {
    this.stats.perfect++;
    this.counterT = 1.15;
    this.st = Math.min(this.stMax, this.st + 14);
    this._addEmber(18);
    this._slow(0.28, 0.36); this.quick = 0.10;
    this._sound('perfect_dodge', { pos: this.pos });
    if (this.vfx.perfectDodge) this.vfx.perfectDodge(this.pos, this.yaw);
    else if (this.vfx.glint) this.vfx.glint(this._c.set(this.pos.x, 1.2, this.pos.z), { color: 0xbfeaff, size: 1.6 });
    if (this.camera && this.camera.punch) this.camera.punch(5);
    this._rumble(0.1, 0.8, 90);
  }

  _deflected(h, dir, toSrc) {
    this.stats.deflects++;
    this.yaw = toSrc;
    this._drop();
    this.act = { name: 'deflect', d: HERO.deflect, t: 0, id: ++this.serial };
    this._play('deflect', 0.03);
    this.vel.copy(dir).multiplyScalar(3.2);
    this.counterT = 0.85;
    this.guardSpam = 0;
    this.st = Math.min(this.stMax, this.st + 16);
    this._addEmber(15);
    const p = this._blockPoint(h);
    if (this.vfx.hit) this.vfx.hit(p, dir, { kind: 'clash', power: 1 });
    if (this.vfx.flash) this.vfx.flash(p, { color: 0xffe0a0, intensity: 40, duration: 0.16 });
    this._sound('parry', { pos: p });
    this._stop(95); this._shake(0.38); this._rumble(0.7, 1, 120);
    if (this.camera && this.camera.punch) this.camera.punch(-4);
    this._emit('p:deflect', { point: p, move: h.move });
    return 'deflected';
  }

  _blocked(h, dir, dmg, toSrc) {
    this.stats.blocks++;
    const p = this._blockPoint(h);
    const cost = dmg * 0.95 * (h.guard === 'break' ? 2 : 1);
    this.st -= cost; this.stWait = 0.7;
    const chip = Math.round(dmg * 0.14);
    this.yaw = this.yaw + wrap(toSrc - this.yaw) * 0.7;
    if (this.vfx.hit) this.vfx.hit(p, dir, { kind: 'clash', power: 0.45 });
    if (this.st <= 0) {
      this.st = -10;
      this._drop();
      this.act = { name: 'guard_break', d: HERO.guard_break, t: 0, id: ++this.serial };
      this._play('guard_break', 0.05);
      this.vel.copy(dir).multiplyScalar(6);
      this._sound('guard_break', { pos: p });
      this._stop(120); this._shake(0.5); this._rumble(1, 0.6, 240);
      this._emit('p:guardBreak', { move: h.move });
    } else {
      this._drop();
      this.act = { name: 'block_hit', d: HERO.block_hit, t: 0, id: ++this.serial };
      this._play('block_hit', 0.03);
      this.vel.copy(dir).multiplyScalar(3 + dmg * 0.09);
      this._sound('block', { pos: p });
      this._stop(50); this._shake(0.25); this._rumble(0.5, 0.4, 110);
    }
    if (this.anim && this.anim.flinch) this.anim.flinch(dir, clamp(dmg / 40, 0.3, 1));
    this.hp = this.immortal ? Math.max(1, this.hp - chip) : this.hp - chip;
    this._emit('p:block', { point: p, dmg, chip, move: h.move });
    if (this.hp <= 0) { this._die(h, dir); return 'dead'; }
    return 'blocked';
  }

  _blockPoint(h) {
    const p = new THREE.Vector3();
    if (h.point) p.copy(h.point); else p.set(this.pos.x + Math.sin(this.yaw) * 0.6, this.pos.y + 1.2, this.pos.z + Math.cos(this.yaw) * 0.6);
    p.y = clamp(p.y, this.pos.y + 0.5, this.pos.y + 1.7);
    return p;
  }

  _hurt(h, dir, dmg, kind) {
    const a = this.act;
    if (kind === 'grab') {                         // he has you: the boss runs the rest
      this._emit('p:grabbed', { move: h.move });
      this.setGrabbed(true);
      return 'hit';
    }
    const healing = a && a.name === 'drink' && !a.done;
    const real = Math.round(dmg * this.dmgScale * (healing ? 1.15 : 1));
    this.hp -= real;
    if (this.immortal) this.hp = Math.max(1, this.hp);
    this.regenT = 0;
    this.stats.hurt++;
    const point = h.point ? new THREE.Vector3().copy(h.point) : new THREE.Vector3(this.pos.x, this.pos.y + 1.1, this.pos.z);
    const power = clamp(dmg / 45, 0.25, 1);
    if (this.vfx.playerHit) this.vfx.playerHit(point, dir, power);
    this._body('flash', power);
    this._sound('hero_hurt', { pos: this.pos, vol: 0.7 + power * 0.4 });
    this._sound(power > 0.6 ? 'hit_heavy' : 'hit_flesh', { pos: this.pos, vol: 0.9, pitch: 0.9 });
    this._stop(lerp(55, 120, power)); this._shake(lerp(0.35, 0.85, power)); this._rumble(power, 0.7, 180 + power * 160);
    if (this.camera && this.camera.kick) this.camera.kick(dir, power);
    if (healing) this._emit('p:healPunished', { move: h.move });
    this._emit('p:hurt', { damage: real, dmg: real, point, dir, move: h.move, hp: this.hp, kind, power, state: a ? a.name : 'free' });
    if (this.hp <= 0) { this._die(h, dir); return 'dead'; }

    // a lantern burst or a charged release shrugs off small blows
    if (kind === 'light' && a && (a.name === 'art' || (a.name === 'heavy' && a.t < a.d.off))) { this.invuln = 0.3; if (this.anim && this.anim.flinch) this.anim.flinch(dir, 0.8); return 'hit'; }
    this._knock(kind, dir, h.knock);
    return 'hit';
  }

  _knock(kind, dir, knock) {
    this._drop();
    if (kind === 'launch' || kind === 'slam') {
      const k = clamp(knock ?? 8, 3, 13);
      this.act = { name: 'knockdown', d: HERO.knockdown, t: 0, id: ++this.serial, landed: false };
      this.vel.copy(dir).multiplyScalar(k);
      this.vy = clamp(3.0 + k * 0.16, 3, 5);
      this.pos.y += 0.05;
      this.yaw = Math.atan2(-dir.x, -dir.z);
      this._play('knockdown', 0.05);
      this.invuln = Math.max(this.invuln, HERO.knockdown.dur + 0.05);
    } else {
      const heavy = kind === 'heavy';
      const name = heavy ? 'hit_heavy' : 'hit_light';
      this.act = { name, d: HERO[name], t: 0, id: ++this.serial };
      this.vel.copy(dir).multiplyScalar(clamp(knock ?? (heavy ? 6 : 3.4), 0, 11));
      if (heavy) this.yaw = this.yaw + wrap(Math.atan2(-dir.x, -dir.z) - this.yaw) * 0.8;
      this._play(name, 0.04);
      this.invuln = Math.max(this.invuln, heavy ? 0.62 : 0.34);
    }
  }

  _die(h, dir) {
    if (this._dead) return;
    this.hp = 0;
    this._drop();
    this._dead = true;
    this.act = { name: 'dead', d: HERO.death, t: 0, id: ++this.serial };
    this.vel.copy(dir).multiplyScalar(4);
    this._play('death', 0.08);
    this._sound('hero_death', { pos: this.pos });
    this._slow(0.25, 0.9);
    this._shake(0.7); this._rumble(1, 1, 500);
    this._emit('p:dead', { move: h.move, pos: this.pos });
  }

  // ------------------------------------------------------------------ things he does to you
  setGrabbed(on) {
    if (on) {
      this._drop();
      this.act = { name: 'grabbed', d: HERO.grabbed, t: 0, id: ++this.serial };
      this.vel.set(0, 0, 0);
      this._play('grabbed', 0.08);
      this.invuln = 0;
    } else if (this.act && this.act.name === 'grabbed') {
      const d = this._hitDir;
      if (this.boss) d.set(Math.sin(this.boss.yaw || 0), 0, Math.cos(this.boss.yaw || 0)); else d.set(0, 0, 1);
      if (!this._dead) this._knock('launch', d, 5);
    }
  }
  /** dragged to a point, whatever he was doing */
  pull(to, secs = 0.4) {
    if (this._dead) return;
    this._drop();
    this.act = { name: 'hit_heavy', d: HERO.hit_heavy, t: 0, id: ++this.serial };
    this._play('hit_heavy', 0.05);
    this._pull = { from: this.pos.clone(), to: new THREE.Vector3(to.x, 0, to.z), t: 0, secs };
  }

  // ------------------------------------------------------------------ body
  _slide(dt, k) { const f = Math.exp(-k * dt); this.vel.x *= f; this.vel.z *= f; }

  _physics(dt) {
    const p = this.pos, a = this.act;
    if (this._pull) {
      const q = this._pull; q.t += dt;
      const k = smooth(q.t / q.secs);
      p.x = lerp(q.from.x, q.to.x, k); p.z = lerp(q.from.z, q.to.z, k);
      this.vel.set(0, 0, 0);
      if (q.t >= q.secs) this._pull = null;
    } else if (!(a && a.name === 'grabbed')) {
      p.x += this.vel.x * dt; p.z += this.vel.z * dt;
    }
    if (!(a && a.name === 'grabbed')) {
      this.ground = this.world.groundHeight ? (this.world.groundHeight(p.x, p.z) || 0) : 0;
      if (this.vy !== 0 || p.y > this.ground + 0.03) {
        this.vy -= 15 * dt; p.y += this.vy * dt;
        if (p.y <= this.ground) { p.y = this.ground; this.vy = 0; }
      } else p.y = this.ground;
      // he is solid, but a roll slips between his boots
      const b = this.boss;
      if (b && b.pos && this._bossUp() && b.solid !== false && (b.pos.y || 0) < 1.6 && !(a && a.name === 'riposte')) {
        const through = a && a.name === 'roll' && a.t < 0.46;
        const R = (b.radius || 1) * 0.86 + this.radius;
        const dx = p.x - b.pos.x, dz = p.z - b.pos.z, d = Math.hypot(dx, dz);
        if (d < R && !through) {
          const nx = d > 1e-3 ? dx / d : Math.sin(this.yaw + Math.PI), nz = d > 1e-3 ? dz / d : Math.cos(this.yaw + Math.PI);
          const push = Math.min(R - d, 7 * dt + (R - d) * (1 - Math.exp(-14 * dt)));
          p.x += nx * push; p.z += nz * push;
        }
      }
      if (this.world.collide) this.world.collide(p, this.radius);
    }
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    if (!a || a.name === 'guard' || a.name === 'drink' || a.name === 'heavy_charge') this._steps(dt);
  }

  // footfalls by distance, unless the animation reports the real contacts
  _steps(dt) {
    if (this.anim && this.anim.reportsSteps) return;
    if (this.speed < 0.5) { this.stepDist = 0.5; return; }
    this.stepDist += this.speed * dt;
    const len = this.speed > 5.4 ? 1.45 : this.speed > 3 ? 1.08 : 0.72;
    if (this.stepDist >= len) { this.stepDist = 0; this.stepSide ^= 1; this.onStep(this.stepSide ? 'L' : 'R'); }
  }
  onStep(side, at) {
    const s = side === 'L' ? 1 : -1;
    const p = this._a;
    if (at) p.copy(at); else p.set(this.pos.x + Math.cos(this.yaw) * 0.12 * s, this.pos.y, this.pos.z - Math.sin(this.yaw) * 0.12 * s);
    const run = this.speed > 5.4;
    if (this.vfx.footstep) this.vfx.footstep(p, { yaw: this.yaw, size: 0.3, side, run });
    this._sound(this._surface(p), { pos: p, vol: run ? 0.75 : this.speed > 3 ? 0.5 : 0.3, pitch: 0.94 + Math.random() * 0.12 });
    this._emit('p:step', { point: p, foot: side, run, yaw: this.yaw });
  }
  _surface(p) {
    const s = this.world.surface ? this.world.surface(p.x, p.z) : 'snow';
    return s === 'ice' ? 'step_ice' : s === 'stone' ? 'step_stone' : 'step_snow';
  }

  _smash(x, z, r, power, dx, dz) { try { return this.world.smash ? (this.world.smash(x, z, r, power, dx, dz, 'player') || 0) : 0; } catch (e) { return 0; } }

  _practiceTick(dt) {
    if (!this.immortal) return;
    this.regenT += dt;
    if (this.regenT > 2.2 && this.hp < this.hpMax && (this.hp <= 30 || this._topping)) { this._topping = true; this.hp = Math.min(this.hpMax, this.hp + 55 * dt); }
    if (this.hp >= this.hpMax) this._topping = false;
  }

  // ------------------------------------------------------------------ picture and sound
  _bladeTip(out) { const s = this.anim && this.anim.sword; return s && s.tip ? out.copy(s.tip) : out.set(this.pos.x, 1.6, this.pos.z); }
  _pushTrail(a) {
    const s = this.anim && this.anim.sword;
    if (!s || !s.base || !this._vfx.trail) return;
    if (!this.trail) {
      const fire = this.kindled > 0;
      const strong = a.kind === 'charged' || a.kind === 'counter';
      this.trail = this._vfx.trail({ color: fire ? 0xff8a30 : strong ? 0x9fe4ff : 0xcfe6ff, width: 1, life: fire ? 0.26 : 0.17, intensity: fire ? 3.4 : strong ? 2.6 : 1.1, fire });
    }
    if (this.trail && this.trail.push) this.trail.push(s.base, s.tip);
  }
  _stopTrail() { if (this.trail) { if (this.trail.stop) this.trail.stop(); this.trail = null; } }

  _play(name, fade = 0.08, start) { if (this.anim && this.anim.play) this.anim.play(name, { fade, speed: 1, start: start || 0, dur: HERO[name] ? HERO[name].dur : undefined }); }
  _overlay(name) { if (this._ov === name) return; this._ov = name; if (this.anim && this.anim.overlay) this.anim.overlay(name); if (name && this.anim && this.anim.play) this.anim.play(null, { fade: 0.1 }); }
  _loco(now) { if (this.anim && this.anim.play) this.anim.play(null, { fade: now ? 0.14 : 0.2 }); }

  _sync(dt) {
    const g = this.model && this.model.group;
    if (g) { g.position.copy(this.pos); g.rotation.y = this.yaw; }
    const an = this.anim;
    if (an && an.locomotion) {
      const s = Math.sin(this.yaw), c = Math.cos(this.yaw), v = this.vel;
      this._lv = this._lv || { x: 0, z: 0 };
      this._lv.x = v.x * c - v.z * s; this._lv.z = v.x * s + v.z * c;
      an.locomotion(this._lv, { speed: this.speed, locked: this.locked && this._bossUp(), sprint: this._wasSprint && !this.act, turn: this.turnRate, exhausted: this.st < 12, hurt: this.hp / this.hpMax });
    }
    if (an && an.setKindle) an.setKindle(this.kindled > 0 ? Math.min(1, this.kindled) : 0);
    if (an && an.lookAt && this.boss) an.lookAt(this.locked && this._bossUp() ? this.boss.lockPoint || this.boss.pos : null);
    if (an && an.update) an.update(dt);
    if (this.model && this.model.update) this.model.update(dt);
  }

  _emit(name, data = {}) {
    if (!this.bus) return;
    this.bus.emit(name, data);
    const old = ALIAS[name];
    if (old) this.bus.emit(old, data);
  }
  _sound(name, o) { try { return this.audio && this.audio.play ? this.audio.play(name, o) : null; } catch (e) { return null; } }
  _body(fn, x) { const m = this.model; try { if (m && typeof m[fn] === 'function') m[fn](x); } catch (e) { /* only looks */ } }
  _shake(p) { if (this.camera && this.camera.shake) this.camera.shake(p); }
  _rumble(s, w, ms) { if (this.input && this.input.rumble) this.input.rumble(s, w, ms); }
  _stop(ms) { this._emit('time:stop', { ms }); }
  _slow(scale, secs) { this._emit('time:slow', { scale, secs }); }
}

export default Player;
