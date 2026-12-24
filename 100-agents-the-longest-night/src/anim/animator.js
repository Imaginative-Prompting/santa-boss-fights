// Plays clips on one character: cross-fades that keep the momentum of the old motion, upper-body overlays, delayed swings,
// root motion, events, a head that looks at things and springy hit reactions on top.
import { RIGS, evalClip, solvePose, makeBody, mix, resolve, compiled, clipDuration, qmul, qrot, MASKS, CHANNELS as CH, CHANNEL_COUNT as N } from './pose.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (x) => x * x * x * (x * (6 * x - 15) + 10);
const wrap = (a) => a - 360 * Math.round(a / 360);
const R2D = 180 / Math.PI;

export class Animator {
  constructor(who, clips = {}, bones = null) {
    this.rig = RIGS[who];
    this.who = who;
    this.clips = new Map();
    this.addClips(clips);
    this.body = makeBody(this.rig);
    this.now = new Float64Array(N);        // what is on screen
    this.before = new Float64Array(N);
    this.fresh = new Float64Array(N);
    this.from = new Float64Array(N);       // where a cross-fade started ...
    this.speed = new Float64Array(N);      // ... and how fast it was moving
    this.fadeT = 1; this.fadeDur = 0;
    this.top = { clip: null, name: '', t: 0, w: 0, target: 0, rate: 1, fade: 0.12, mask: MASKS.upper, F: new Float64Array(N), done: true };
    this.clip = null; this.name = ''; this.t = 0; this.rate = 1; this.done = true;
    this.hold = null;
    this.ctx = {};
    this.root = [0, 0, 0, 0]; this.lastRoot = [0, 0, 0, 0];
    this.rootDelta = { x: 0, z: 0, yaw: 0 };
    this.target = null; this.look = [0, 0]; this.lookV = [0, 0]; this.lookWeight = 1;
    this.rise = 0;                         // how much of the pelvis' give is left after this tick (solve)
    this.sway = [0, 0, 0]; this.swayV = [0, 0, 0]; this.bump = [0, 0, 0]; this.bumpV = [0, 0, 0];
    this.whip = [0, 0, 0]; this.whipV = [0, 0, 0]; this.dip = [0, 0]; this.dipV = [0, 0];     // head behind the blow, struck shoulder
    this.world = { x: 0, y: 0, z: 0, yaw: 0 };
    this.life = 0; this.lifeW = 0; this.strain = 0; this.all = [0, 0, 0];
    this.opt = { look: this.look, sway: this.all, root: false };
    this.onEvent = null;                   // called for every clip event, besides the one given to play()
    this.missing = new Set();
    this.solved = false;
    this.footPlant = true;                 // see plant()
    this.onStep = null;                    // (side, [x, z], strength) when plant() puts a foot down
    this.feet = ['L', 'R'].map((side) => ({ side, a: CH[`a${side}`], y: CH[`fy${side}`], q: CH[`fq${side}`], b: CH[`toe${side}`], mode: 'follow', x: 0, z: 0, yaw: 0, h: 0, ox: 0, oz: 0, oy: 0, oh: 0, sx: 0, sz: 0, sy: 0, sh: 0, u: 0, dur: 0, up: 0, px: 0, pz: 0, tx: 0, tz: 0, air: 0, drop: 0, vx: 0, vz: 0, vy: 0, vh: 0, wx: 0, wz: 0, lx: 0, lz: 0 }));
    this.lastX = this.lastZ = 0; this.placed = false; this.refoot = false;
    resolve(this.rig, this.rig.guard, this.now);
    this.before.set(this.now);
    this.setBones(bones);
    this.solve();
  }

  addClips(clips) {
    if (Array.isArray(clips)) { for (const c of clips) { if (!c) continue; if (c.name) this.clips.set(c.name, c); else this.addClips(c); } } else if (clips) for (const [name, c] of Object.entries(clips)) if (c && (c.keys || c.fn || c.sample)) this.clips.set(name, c);
    return this;
  }
  has(name) { return this.clips.has(name); }
  duration(name) { const c = this.clips.get(name); return c ? clipDuration(this.rig, c) : 0; }

  setBones(bones) {
    this.bones = bones;
    this.bound = null;
    if (!bones) return this;
    // [bone object, name, parent name] for everything clips move
    this.bound = this.rig.bones.filter((b) => this.rig.driven.includes(b.name) && bones[b.name]).map((b) => ({ o: bones[b.name], name: b.name, parent: b.parent, rest: b.offset }));
    if (this.solved) this.write();
    return this;
  }

  // opts: fade, rate (or speed), from, holdAt + holdFor (hang in the wind-up), onEvent(name, data, t), onEnd(), restart (default true)
  play(name, opts = {}) {
    const clip = this.clips.get(name);
    if (!clip) { if (!this.missing.has(name)) { this.missing.add(name); console.warn(`${this.who}: no clip "${name}"`); } return false; }
    if (this.clip === clip && opts.restart !== true && (clip.loop || opts.restart === false) && !this.done) { this.rate = opts.rate ?? opts.speed ?? this.rate; return true; }
    const fade = opts.fade ?? 0.15;
    if (fade > 0 && this.clip) {
      this.from.set(this.now);
      const dt = this.lastDt || 1 / 60;
      for (let i = 0; i < N; i++) this.speed[i] = (this.now[i] - this.before[i]) / dt;
      for (const k of [CH.hipE, CH.hipE + 1, CH.hipE + 2, CH.root + 3]) this.speed[k] = wrap(this.now[k] - this.before[k]) / dt;
      this.fadeT = 0; this.fadeDur = fade;
    } else { this.fadeT = 1; this.fadeDur = 0; }
    this.clip = clip; this.name = name; this.t = opts.from ?? 0; this.done = false; this.refoot = true;
    this.rate = opts.rate ?? opts.speed ?? 1;
    this.hold = opts.holdFor > 0 ? { at: opts.holdAt ?? 0, left: opts.holdFor } : null;
    this.cb = opts.onEvent ?? null; this.onEnd = opts.onEnd ?? null;
    this.dur = clipDuration(this.rig, clip);
    this.events = clip.events ? clip.events.map((e) => (Array.isArray(e) ? { t: e[0], name: e[1], data: e[2] } : e)).sort((a, b) => a.t - b.t) : null;
    this.fired = 0;
    if (this.events) while (this.fired < this.events.length && this.events[this.fired].t < this.t - 1e-6) this.fired++;
    evalClip(this.rig, clip, this.t, this.ctx, this.fresh);
    for (let i = 0; i < 4; i++) this.lastRoot[i] = this.fresh[CH.root + i];
    return true;
  }
  // delay the swing that is running right now by so many seconds (from clip time at, default: here)
  delay(seconds, at) { this.hold = { at: at ?? this.t, left: seconds }; }

  overlay(name, opts = {}) {
    const clip = this.clips.get(name), o = this.top;
    if (!clip) { if (!this.missing.has(name)) { this.missing.add(name); console.warn(`${this.who}: no clip "${name}"`); } return false; }
    if (o.clip === clip && !o.done && o.target === 1 && opts.restart !== true && (clip.loop || opts.restart === false)) return true;
    o.clip = clip; o.name = name; o.t = opts.from ?? 0; o.rate = opts.rate ?? opts.speed ?? 1; o.fade = opts.fade ?? 0.12; o.out = opts.out ?? o.fade;
    o.mask = MASKS[opts.mask ?? 'upper'] ?? MASKS.upper; o.target = 1; o.done = false; o.dur = clipDuration(this.rig, clip);
    o.events = clip.events ? clip.events.map((e) => (Array.isArray(e) ? { t: e[0], name: e[1], data: e[2] } : e)).sort((a, b) => a.t - b.t) : null;
    o.fired = 0; o.cb = opts.onEvent ?? null; o.onEnd = opts.onEnd ?? null; o.stay = opts.stay ?? false;
    if (o.w <= 0) { o.w = o.fade > 0 ? 0 : 1; }
    return true;
  }
  clearOverlay(fade = 0.12) { this.top.target = 0; this.top.out = fade; }

  setLoco(ctx) { this.ctx = ctx; }
  lookAt(p) { this.target = p; }
  // A blow on top of whatever is playing. Hands are kept as a line from the shoulder in the character's own space, so the weapon
  // stays on its path and a wind-up reads and lands exactly as before: only the body under it answers.
  flinch(dir, strength = 1, part = '') {       // dir = world direction the blow travels, part = 'body' | 'head' | 'legs'
    const y = this.world.yaw, c = Math.cos(y), s = Math.sin(y), x = dir[0] ?? dir.x ?? 0, z = dir[2] ?? dir.z ?? 0, boss = this.who === 'boss';
    const lx = c * x - s * z, lz = s * x + c * z, k = strength * (boss ? 290 : 260), m = strength * 1.4 * this.rig.scale;
    this.swayV[0] += lz * k; this.swayV[2] -= lx * k; this.swayV[1] += lx * k * 0.7;
    this.bumpV[0] += lx * m; this.bumpV[2] += lz * m; this.bumpV[1] -= Math.abs(strength) * (part === 'legs' ? 1.3 : 0.5) * this.rig.scale;
    if (!boss) return;
    // the head is heavy: it stays behind and then swings through; a blow to the head itself throws it along
    const h = part === 'head' ? 1.6 : -0.85;
    this.whipV[0] += lz * k * h; this.whipV[1] += lx * k * h * 0.8; this.whipV[2] -= lx * k * h * 0.8;
    this.dipV[lx > 0 ? 1 : 0] -= Math.abs(strength) * 2.6;        // a blow that travels to his left has hit his right shoulder
  }

  get time() { return this.t; }
  get clipName() { return this.name; }

  // one step: world = {x, y, z, yaw} of the character
  update(dt, world) {
    const W = this.world;
    if (world) { W.x = world.x ?? 0; W.y = world.y ?? 0; W.z = world.z ?? 0; W.yaw = world.yaw ?? 0; }
    const D = this.rootDelta;
    D.x = D.z = D.yaw = 0;
    if (dt > 0) {
      this.lastDt = dt; this.rise = Math.exp(-dt / 0.08);
      this.before.set(this.now);
      if (this.clip) this.advance(dt, W);
      this.springs(dt);
    }
    if (this.clip) {
      if (this.fadeT < 1 && this.fadeDur > 0) {
        this.fadeT = Math.min(1, this.fadeT + dt / this.fadeDur);
        const el = this.fadeT * this.fadeDur, carry = 0.07 * (1 - Math.exp(-el / 0.07)) * 0.8;
        const src = this.src ??= new Float64Array(N);
        for (let i = 0; i < N; i++) src[i] = this.from[i] + this.speed[i] * carry;
        mix(this.now, src, this.fresh, smooth(this.fadeT));
        for (let i = 0; i < 4; i++) if (i !== 1) this.now[CH.root + i] = this.fresh[CH.root + i];
      } else this.now.set(this.fresh);
    }
    this.layer(dt);
    if (this.clip && this.footPlant) this.plant(dt);
    this.solve();
    return this;
  }

  advance(dt, W) {
    let step = dt * this.rate;
    const h = this.hold;
    if (h && this.t + step >= h.at) {       // hanging in the air: still creeping, never frozen
      if (h.left > 0) { h.left -= dt; step *= 0.06; if (h.left <= 0) this.hold = null; }
    }
    const was = this.t;
    this.t += step;
    const loop = this.clip.loop;
    let wrapped = false;
    if (!loop && this.t >= this.dur) this.t = this.dur;
    else if (loop && this.clip.keys && this.t >= this.dur) { this.t -= this.dur; wrapped = true; }
    const clip = this.clip;
    evalClip(this.rig, clip, this.t, this.ctx, this.fresh);
    // root motion, turned into the direction he faces now
    const F = this.fresh, L = this.lastRoot, r = CH.root;
    let dx = F[r] - L[0], dz = F[r + 2] - L[2], dy = F[r + 3] - L[3];
    if (wrapped && clip.keys) {
      const V = compiled(this.rig, clip).V, a = V[0], b = V[V.length - 1];
      dx += b[r] - a[r]; dz += b[r + 2] - a[r + 2]; dy += b[r + 3] - a[r + 3];
    }
    if (dx || dz || dy) {
      const base = W.yaw - L[3] / R2D, c = Math.cos(base), s = Math.sin(base);
      this.rootDelta.x = c * dx + s * dz; this.rootDelta.z = -s * dx + c * dz; this.rootDelta.yaw = dy / R2D;
    }
    for (let i = 0; i < 4; i++) L[i] = F[r + i];
    if (this.events) this.fire(this, was, wrapped);
    if (!loop && this.t >= this.dur && !this.done && this.clip === clip) { this.done = true; const e = this.onEnd; this.onEnd = null; e?.(); }
  }

  fire(o, was, wrapped) {
    const clip = o.clip, ev = o.events;
    if (wrapped) { while (o.fired < ev.length) this.send(o, ev[o.fired++]); o.fired = 0; }
    while (o.clip === clip && o.fired < ev.length && ev[o.fired].t <= o.t + 1e-9) this.send(o, ev[o.fired++]);
  }
  send(o, e) { o.cb?.(e.name, e.data, e.t); this.onEvent?.(e.name, e.data, e.t, o.name); }

  layer(dt) {
    const o = this.top;
    if (!o.clip) return;
    if (dt > 0 && !o.done) {
      const was = o.t;
      o.t += dt * o.rate;
      let wrapped = false;
      if (o.clip.loop) { if (o.t >= o.dur && o.clip.keys) { o.t -= o.dur; wrapped = true; } } else if (o.t >= o.dur) { o.t = o.dur; o.done = true; if (!o.stay) { o.target = 0; } }
      if (o.events) this.fire(o, was, wrapped);
      if (o.done) { const e = o.onEnd; o.onEnd = null; e?.(); }
    }
    const f = o.target > o.w ? o.fade : (o.out ?? o.fade);
    o.w = f > 0 ? clamp(o.w + Math.sign(o.target - o.w) * dt / f, 0, 1) : o.target;
    if (o.target === 0 && o.w <= 0) { o.clip = null; o.name = ''; return; }
    evalClip(this.rig, o.clip, o.t, this.ctx, o.F);
    mix(this.now, this.now, o.F, smooth(o.w), o.mask);
  }

  // the boot leaves its place for the one in the clip: no jump in place, height or speed
  follow(f, dx, dz, turn, h, tx, tz, dt, own) {
    const k = this.rig.scale;
    f.mode = 'follow'; f.ox = -dx; f.oz = -dz; f.oy = -turn;
    f.oh = f.h - h - (own ? 0 : Math.min(0.05 * k, Math.hypot(dx, dz) * 0.18));
    // speed against the new place, never more than a fast step: in a hit freeze even a small push would count as enormous
    f.vx = clamp(f.wx - (dt > 0 ? (tx - f.tx) / dt : 0), -6, 6); f.vz = clamp(f.wz - (dt > 0 ? (tz - f.tz) / dt : 0), -6, 6); f.vy = f.vh = 0;
  }

  // Feet belong to the ground, not to the body: while a clip keeps a foot still, it stays where it stands in the world even if
  // the body turns or is pushed over it. When it gets left too far behind it takes a step of its own to where the clip wants it.
  plant(dt) {
    const F = this.now, C = this.fresh, W = this.world, k = this.rig.scale, boss = this.who === 'boss';
    const own = !!(this.clip.fn || this.clip.sample), c = Math.cos(W.yaw), s = Math.sin(W.yaw), rest = this.rig.rest.footL[1];
    const air = C[CH.root + 1] > 0.03 * k || W.y > 0.05 * k, jump = !this.placed || Math.hypot(W.x - this.lastX, W.z - this.lastZ) > 0.5 * k;
    this.lastX = W.x; this.lastZ = W.z;
    const limit = own ? 0.09 * k : boss ? 0.36 : 0.3, turnLimit = own ? 12 : boss ? 30 : 38;
    for (let j = 0; j < 2; j++) {
      const f = this.feet[j], o = this.feet[1 - j], cx = C[f.a], cz = C[f.a + 2], h = C[f.a + 1];
      const tx = W.x + c * cx + s * cz, tz = W.z - s * cx + c * cz, ty = W.yaw * R2D + C[f.y];
      const moves = own || air || h - rest > 0.03 * k || (dt > 0 && Math.hypot(cx - f.px, cz - f.pz) / dt > 0.22 * k);
      f.px = cx; f.pz = cz;
      // a new clip starts from where the boots really are
      if (this.refoot) { f.mode = 'plant'; f.drop = f.h - h; f.air = 0; f.tx = tx; f.tz = tz; }
      if (jump) { f.mode = 'follow'; f.ox = f.oz = f.oy = f.oh = f.drop = f.vx = f.vz = f.vy = f.vh = f.wx = f.wz = 0; }
      const dx = tx - f.x, dz = tz - f.z, far = Math.hypot(dx, dz), off = Math.abs(wrap(ty - f.yaw));
      if (f.mode === 'plant') {
        if (moves && !own) { this.follow(f, dx, dz, wrap(ty - f.yaw), h, tx, tz, dt, own); }
        else if (far > limit || off > turnLimit) {
          if (o.mode !== 'step' || far > limit * 2.2 || off > turnLimit * 2.4) {
            f.mode = 'step'; f.sx = f.x; f.sz = f.z; f.sy = f.yaw; f.sh = f.h; f.u = 0;
            f.dur = boss ? 0.3 : 0.16; f.up = Math.min(0.1 * k, 0.03 * k + far * 0.16);
          }
        } else if (own) { this.follow(f, dx, dz, wrap(ty - f.yaw), h, tx, tz, dt, own); }
      }
      if (f.mode === 'step') {
        if (air) { this.follow(f, dx, dz, wrap(ty - f.yaw), h, tx, tz, dt, own); }
        else {
          f.u = Math.min(1, f.u + dt / f.dur);
          const e = f.u * f.u * (3 - 2 * f.u);
          f.x = f.sx + (tx - f.sx) * e; f.z = f.sz + (tz - f.sz) * e; f.yaw = f.sy + wrap(ty - f.sy) * e;
          f.h = f.sh + (h - f.sh) * e + f.up * 4 * f.u * (1 - f.u);
          if (f.u >= 1) { f.mode = own ? 'follow' : 'plant'; f.ox = f.oz = f.oy = f.oh = f.vx = f.vz = f.vy = f.vh = 0; const w = Math.min(1, f.up / (0.1 * k)); this.bumpV[1] -= 0.22 * k * w; this.swayV[0] += (boss ? 13 : 18) * w; this.onStep?.(f.side, [f.x, f.z], w); }
        }
      }
      if (f.mode === 'follow') {
        // the gap closes like a leg does it: it gathers speed first, then settles
        const g = Math.exp(-26 * dt);
        let w = f.vx + 26 * f.ox; f.ox = (f.ox + w * dt) * g; f.vx = (f.vx - w * 26 * dt) * g;
        w = f.vz + 26 * f.oz; f.oz = (f.oz + w * dt) * g; f.vz = (f.vz - w * 26 * dt) * g;
        w = f.vy + 26 * f.oy; f.oy = (f.oy + w * dt) * g; f.vy = (f.vy - w * 26 * dt) * g;
        const up42 = Math.exp(-42 * dt); w = f.vh + 42 * f.oh; f.oh = (f.oh + w * dt) * up42; f.vh = (f.vh - w * 42 * dt) * up42;   // up and off the snow first
        const slide = Math.hypot(f.ox, f.oz);
        // a boot that travels over the snow is in the air, however flat the clip holds it
        const v = dt > 0 && !jump ? Math.hypot(tx - f.tx, tz - f.tz) / dt : 0, up = own || air ? 0 : clamp((v - 0.5) * 0.05, 0, 0.055 * k) * clamp(1 - (h - rest) / (0.05 * k), 0, 1);
        f.air += (up - f.air) * (1 - Math.exp(-dt / 0.035));
        f.x = tx + f.ox; f.z = tz + f.oz; f.yaw = ty + f.oy; f.h = h + f.oh + (own ? 0 : Math.max(f.air, Math.min(0.05 * k, slide * 0.18)));
        if (!moves && Math.hypot(f.ox, f.oz) < limit * 0.8 && Math.abs(f.oy) < turnLimit * 0.8) { f.mode = 'plant'; f.drop = f.h - h; }
      } else f.air = 0;
      if (f.mode === 'plant') { f.drop = (f.drop || 0) * Math.exp(-dt / 0.03); f.h = h + f.drop; }
      if (dt > 0) { const q = Math.min(1, 6 / (Math.hypot(f.x - f.lx, f.z - f.lz) / dt || 1)); f.wx = (f.x - f.lx) / dt * q; f.wz = (f.z - f.lz) / dt * q; }
      f.lx = f.x; f.lz = f.z; f.tx = tx; f.tz = tz;
      // back into the pose
      const rx = f.x - W.x, rz = f.z - W.z, lx = c * rx - s * rz, lz = s * rx + c * rz;
      F[f.a] = lx; F[f.a + 1] = f.h; F[f.a + 2] = lz; F[f.y] = wrap(f.yaw - W.yaw * R2D);
      // a leg that trails behind lifts its heel instead of pulling the pelvis down
      if (!own && f.mode !== 'follow' && !air) {
        const fy = F[f.y] / R2D, fs = Math.sin(fy), fc = Math.cos(fy), back = -((lx - (j ? -0.1 : 0.1) * k) * fs + (lz - F[CH.hip + 2]) * fc);
        const lift = clamp((back - 0.2 * k) / (0.3 * k), 0, 1) * 42, was = 2 * Math.atan2(F[f.q], F[f.q + 3]) * R2D;
        if (lift > was + 0.5) {
          const A = this.rig.rest.footL, B = this.rig.rest.toeL, dy = B[1] - A[1], dzz = B[2] - A[2];
          const a0 = was / R2D, a1 = lift / R2D, y0 = dy * Math.cos(a0) - dzz * Math.sin(a0), z0 = dy * Math.sin(a0) + dzz * Math.cos(a0), y1 = dy * Math.cos(a1) - dzz * Math.sin(a1), z1 = dy * Math.sin(a1) + dzz * Math.cos(a1);
          F[f.a] += fs * (z0 - z1); F[f.a + 2] += fc * (z0 - z1); F[f.a + 1] += y0 - y1;
          F[f.q] = Math.sin(a1 / 2); F[f.q + 1] = 0; F[f.q + 2] = 0; F[f.q + 3] = Math.cos(a1 / 2);
          F[f.b] = -Math.min(lift, 60);
        }
      }
    }
    this.refoot = false; this.placed = true;
  }

  springs(dt) {
    const boss = this.who === 'boss', k = boss ? 130 : 260, d = boss ? 13 : 20;
    for (let i = 0; i < 3; i++) {
      this.swayV[i] += (-k * this.sway[i] - d * this.swayV[i]) * dt; this.sway[i] = clamp(this.sway[i] + this.swayV[i] * dt, -35, 35);
      this.bumpV[i] += (-k * this.bump[i] - d * 1.2 * this.bumpV[i]) * dt; this.bump[i] = clamp(this.bump[i] + this.bumpV[i] * dt, -0.12 * this.rig.scale, 0.12 * this.rig.scale);
    }
    // nobody ever holds perfectly still: he breathes through every pose, and a heavy weapon held up high makes him tremble
    const own = this.clip && (this.clip.fn || this.clip.sample), F = this.now, B = this.before, r = CH.dR;
    const v = Math.hypot(F[r] - B[r], F[r + 1] - B[r + 1], F[r + 2] - B[r + 2]) / dt;
    const effort = own ? 0 : clamp((F[r + 1] - 0.1) * 1.6, 0, 1) * clamp(1 - v * 0.9, 0, 1);
    this.life += dt; this.lifeW += ((own ? 0 : 1) - this.lifeW) * Math.min(1, dt * 5); this.strain += (effort - this.strain) * Math.min(1, dt * 7);
    const l = this.life, b = this.lifeW * (boss ? 0.9 : 0.55), e = this.strain * (boss ? 0.34 : 0.3);
    this.all[0] = this.sway[0] + b * Math.sin(l * 2.3) + e * Math.sin(l * 55);
    this.all[1] = this.sway[1] + b * 0.45 * Math.sin(l * 1.31 + 1) + e * 0.6 * Math.sin(l * 47 + 2);
    this.all[2] = this.sway[2] + b * 0.5 * Math.sin(l * 0.93 + 2) + e * 0.7 * Math.sin(l * 62 + 1);
    if (boss) {
      for (let i = 0; i < 3; i++) { this.whipV[i] += (-95 * this.whip[i] - 8.5 * this.whipV[i]) * dt; this.whip[i] = clamp(this.whip[i] + this.whipV[i] * dt, -32, 32); }
      for (let i = 0; i < 2; i++) { this.dipV[i] += (-150 * this.dip[i] - 15 * this.dipV[i]) * dt; this.dip[i] = clamp(this.dip[i] + this.dipV[i] * dt, -0.2, 0.1); }
    }
    // head: turn towards the target, a person's speed, never past what a neck can do
    let wy = 0, wp = 0;
    const T = this.target;
    if (T) {
      const W = this.world, H = this.body.p.head, c = Math.cos(W.yaw), s = Math.sin(W.yaw);
      const x = (T[0] ?? T.x) - W.x, y = (T[1] ?? T.y) - W.y, z = (T[2] ?? T.z) - W.z;
      const lx = c * x - s * z - H[0], lz = s * x + c * z - H[2], ly = y - (H[1] + 0.1 * this.rig.scale);
      const C = this.body.q.chest, v = this.lv ??= [0, 0, 0], q = this.lq ??= [0, 0, 0, 1];
      q[0] = -C[0]; q[1] = -C[1]; q[2] = -C[2]; q[3] = C[3];
      v[0] = lx; v[1] = ly; v[2] = lz; qrot(v, q, v);
      const flat = Math.hypot(v[0], v[2]), yaw = Math.atan2(v[0], v[2]) * R2D;
      const w = this.now[CH.look] * this.lookWeight * clamp((150 - Math.abs(yaw)) / 40, 0, 1);
      wy = (clamp(yaw, -72, 72) - this.now[CH.head + 1]) * w;
      wp = (clamp(-Math.atan2(v[1], flat) * R2D, -45, 50) - this.now[CH.head]) * w;
    }
    const f = boss ? 60 : 140, g = 2 * Math.sqrt(f);
    this.lookV[0] += ((wy - this.look[0]) * f - this.lookV[0] * g) * dt; this.look[0] += this.lookV[0] * dt;
    this.lookV[1] += ((wp - this.look[1]) * f - this.lookV[1] * g) * dt; this.look[1] += this.lookV[1] * dt;
  }

  solve() {
    const F = this.now;
    F[CH.hip] += this.bump[0]; F[CH.hip + 1] += this.bump[1]; F[CH.hip + 2] += this.bump[2];
    const boss = this.who === 'boss', S = this.sway, H = this.whip;
    if (boss) { for (let i = 0; i < 3; i++) { F[CH.spine + i] += S[i] * 0.3; F[CH.head + i] += H[i]; } F[CH.clL] += this.dip[0]; F[CH.clR] += this.dip[1]; }
    this.body.sunk = (this.body.sink || 0) * this.rise;
    solvePose(this.rig, F, this.opt, this.body);
    F[CH.hip] -= this.bump[0]; F[CH.hip + 1] -= this.bump[1]; F[CH.hip + 2] -= this.bump[2];
    if (boss) { for (let i = 0; i < 3; i++) { F[CH.spine + i] -= S[i] * 0.3; F[CH.head + i] -= H[i]; } F[CH.clL] -= this.dip[0]; F[CH.clR] -= this.dip[1]; }
    this.solved = true;
    if (this.bound) this.write();
  }

  write() {
    const P = this.body.p, Q = this.body.q, q = this.wq ??= [0, 0, 0, 1], i4 = this.iq ??= [0, 0, 0, 1];
    const root = this.bones.root;
    if (root) root.position.y = this.body.lift || 0;
    for (const b of this.bound) {
      const w = Q[b.name];
      if (b.name === 'hips') { b.o.position.set(P.hips[0], P.hips[1], P.hips[2]); b.o.quaternion.set(w[0], w[1], w[2], w[3]); continue; }
      const p = Q[b.parent];
      i4[0] = -p[0]; i4[1] = -p[1]; i4[2] = -p[2]; i4[3] = p[3];
      qmul(q, i4, w);
      b.o.quaternion.set(q[0], q[1], q[2], q[3]);
    }
    for (const s of ['R', 'L']) {
      const g = this.bones[`grip${s}`];
      if (!g) continue;
      const h = Q[`hand${s}`], hp = P[`hand${s}`], w = this.body[`weapon${s}`], v = this.gv ??= [0, 0, 0];
      i4[0] = -h[0]; i4[1] = -h[1]; i4[2] = -h[2]; i4[3] = h[3];
      v[0] = w.p[0] - hp[0]; v[1] = w.p[1] - hp[1]; v[2] = w.p[2] - hp[2];
      qrot(v, i4, v); g.position.set(v[0], v[1], v[2]);
      qmul(q, i4, w.q); g.quaternion.set(q[0], q[1], q[2], q[3]);
    }
  }

  // ---- world-space answers (valid after update)
  toWorld(p, o = [0, 0, 0]) {
    const W = this.world, c = Math.cos(W.yaw), s = Math.sin(W.yaw), x = p[0], y = p[1], z = p[2];
    o[0] = W.x + c * x + s * z; o[1] = W.y + y + (this.body.lift || 0); o[2] = W.z - s * x + c * z;
    return o;
  }
  bone(name) {
    const W = this.world, y = [0, Math.sin(W.yaw / 2), 0, Math.cos(W.yaw / 2)];
    const s = this.body[name] ?? { p: this.body.p[name], q: this.body.q[name] };
    return s.p ? { p: this.toWorld(s.p), q: qmul([0, 0, 0, 1], y, s.q) } : null;
  }
  // point y metres up the weapon in that hand
  weapon(side = 'R', y = 0, o = [0, 0, 0]) {
    const w = this.body[side === 'L' ? 'weaponL' : 'weaponR'], v = this.vv ??= [0, 0, 0];
    v[0] = 0; v[1] = y; v[2] = 0;
    qrot(v, w.q, v);
    v[0] += w.p[0]; v[1] += w.p[1]; v[2] += w.p[2];
    return this.toWorld(v, o);
  }
}
