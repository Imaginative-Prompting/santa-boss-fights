// Shared cinematic kit: camera shots along splines, timed beats, skipping, clean hand-back.
//
//   const cine = new Cinematic({
//     name: 'intro',
//     shots: [
//       { dur: 4, pos: [[0,30,40],[0,8,30]], look: [[0,20,-40],[0,2,0]], fov: [50,38],
//         roll: 0, ease: 'inOut', hand: .4, blend: .8, dof: { focus: 6, strength: .6 } },
//     ],
//     beats: [ { at: 1.2, fn(ctx) {} }, { at: 5, must: true, fn(ctx) {} } ],  // must = also runs when skipped
//     handback: 1.0,      // seconds to ease into the live gameplay camera (skipBlend: the same after a skip, 0 = cut)
//     onStart(ctx, opts) {}, onEnd(ctx, skipped) {},
//   });
//   cine.start(ctx, opts);  each frame: cine.update(dtReal, ctx) -> true while playing;  cine.skip();  cine.stop();
//
// A point is [x,y,z], a Vector3, or a function (ctx, u, t) => [x,y,z] | Vector3 (so a shot can follow a bone).
// pos / look are one point or a list of points (Catmull-Rom through them); fov / roll one number or a list.
import * as THREE from 'three';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export const ease = {
  linear: (t) => t,
  in: (t) => t * t,
  out: (t) => 1 - (1 - t) * (1 - t),
  inOut: (t) => t * t * (3 - 2 * t),
  soft: (t) => t * t * t * (t * (t * 6 - 15) + 10),
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  outExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  inCubic: (t) => t * t * t,
  // starts already moving and only settles: for cuts into motion
  settle: (t) => 1 - Math.pow(1 - t, 2.4),
};

// Smooth pseudo-noise for a hand-held camera, about -1..1
export function drift(t, seed = 0) {
  return Math.sin(t * 1.13 + seed) * 0.5 + Math.sin(t * 2.37 + seed * 1.7) * 0.3 + Math.sin(t * 4.71 + seed * 2.9) * 0.2;
}

function isPoint(p) {
  return typeof p === 'function' || (p && p.isVector3) || (Array.isArray(p) && typeof p[0] === 'number');
}

function resolve(p, ctx, u, t, out) {
  const v = typeof p === 'function' ? p(ctx, u, t) : p;
  if (!v) return out.set(0, 1.6, 0);
  if (v.isVector3) return out.copy(v);
  return out.set(v[0], v[1], v[2]);
}

const P = [];
for (let i = 0; i < 12; i++) P.push(new THREE.Vector3());

function catmull(a, b, c, d, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
}

export function samplePath(path, ctx, u, t, out) {
  if (isPoint(path)) return resolve(path, ctx, u, t, out);
  const n = Math.min(path.length, P.length);
  if (n === 1) return resolve(path[0], ctx, u, t, out);
  for (let i = 0; i < n; i++) resolve(path[i], ctx, u, t, P[i]);
  const x = clamp(u, 0, 1) * (n - 1);
  const i = Math.min(n - 2, Math.floor(x));
  const f = x - i;
  const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n - 1, i + 2)];
  return out.set(catmull(a.x, b.x, c.x, d.x, f), catmull(a.y, b.y, c.y, d.y, f), catmull(a.z, b.z, c.z, d.z, f));
}

export function sampleNum(v, u, dflt) {
  if (v === undefined || v === null) return dflt;
  if (typeof v === 'number') return v;
  const n = v.length;
  if (n === 1) return v[0];
  const x = clamp(u, 0, 1) * (n - 1);
  const i = Math.min(n - 2, Math.floor(x));
  return v[i] + (v[i + 1] - v[i]) * (x - i);
}

const _fwd = new THREE.Vector3(), _right = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

export class Cinematic {
  constructor(def) {
    this.def = def;
    this.name = def.name || 'cine';
    this.shots = def.shots;
    this.total = this.shots.reduce((s, x) => s + x.dur, 0);
    this.beats = (def.beats || []).slice().sort((a, b) => a.at - b.at);
    this.playing = false;
    this.t = 0;
    this.skipped = false;
    this.state = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 45, roll: 0, weight: 1 };
    this._from = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 45, roll: 0 };
    this._cur = -1;
    this._beat = 0;
  }

  start(ctx, opts = {}) {
    this.ctx = ctx;
    this.opts = opts;
    this.t = 0;
    this.skipped = false;
    this._cur = -1;
    this._beat = 0;
    this.playing = true;
    // the pose the camera has now, so that the first shot can blend out of it
    const cam = threeCamera(ctx);
    if (cam) {
      this.state.pos.copy(cam.position);
      cam.getWorldDirection(_fwd);
      this.state.look.copy(cam.position).addScaledVector(_fwd, 12);
      this.state.fov = cam.fov;
      this.state.roll = 0;
    }
    safely(this.name + '.onStart', () => this.def.onStart && this.def.onStart(ctx, opts, this));
    return this;
  }

  // dt in real seconds. Returns true while the cinematic owns the camera.
  update(dt, ctx = this.ctx) {
    if (!this.playing) return false;
    this.ctx = ctx;
    dt = clamp(dt || 0, 0, 0.1);
    this.t += dt;
    this._fire(this.t, false);
    if (!this.playing) return false; // a beat may have stopped us
    if (this.t >= this.total) { this._finish(false); return false; }

    let i = 0, t0 = 0;
    while (i < this.shots.length - 1 && this.t >= t0 + this.shots[i].dur) t0 += this.shots[i++].dur;
    const shot = this.shots[i], t = this.t - t0;
    if (i !== this._cur) {
      this._cur = i;
      this._from.pos.copy(this.state.pos);
      this._from.look.copy(this.state.look);
      this._from.fov = this.state.fov;
      this._from.roll = this.state.roll;
      safely(this.name + '.shot' + i, () => shot.enter && shot.enter(ctx, this));
    }
    const raw = clamp(t / shot.dur, 0, 1);
    const fn = typeof shot.ease === 'function' ? shot.ease : ease[shot.ease] || ease.inOut;
    const u = fn(raw);
    const s = this.state;
    samplePath(shot.pos, ctx, u, t, s.pos);
    samplePath(shot.look, ctx, shot.lookEase ? (ease[shot.lookEase] || shot.lookEase)(raw) : u, t, s.look);
    s.fov = sampleNum(shot.fov, u, 40);
    s.roll = sampleNum(shot.roll, u, 0);
    if (shot.hand) {
      const h = shot.hand, T = this.t;
      const dist = s.pos.distanceTo(s.look);
      s.pos.x += drift(T, 1) * 0.035 * h;
      s.pos.y += drift(T, 5) * 0.03 * h;
      s.look.x += drift(T * 0.9, 9) * 0.008 * h * dist;
      s.look.y += drift(T * 0.9, 13) * 0.007 * h * dist;
      s.roll += drift(T * 0.7, 17) * 0.004 * h;
    }
    if (shot.blend && t < shot.blend) {
      const k = ease.soft(t / shot.blend), f = this._from;
      s.pos.lerpVectors(f.pos, s.pos.clone(), k);
      s.look.lerpVectors(f.look, s.look.clone(), k);
      s.fov = f.fov + (s.fov - f.fov) * k;
      s.roll = f.roll + (s.roll - f.roll) * k;
    }
    applyCamera(ctx, s);
    applyDof(ctx, shot.dof, u, s);
    return true;
  }

  // Jump to the end. Beats marked must still run, so the fight always starts from the same state.
  skip() {
    if (!this.playing || this.def.skippable === false) return false;
    this.skipped = true;
    this._fire(Infinity, true);
    this._finish(true);
    return true;
  }

  // Always safe to call: gives the camera back and restores everything.
  stop() {
    if (this.playing) this._finish(true);
  }

  _fire(upTo, mustOnly) {
    while (this._beat < this.beats.length && this.beats[this._beat].at <= upTo) {
      const b = this.beats[this._beat++];
      if (mustOnly && !b.must) continue;
      safely(this.name + ' beat ' + b.at, () => b.fn(this.ctx, this));
      if (!this.playing) return;
    }
  }

  _finish(skipped) {
    if (!this.playing) return;
    if (!skipped) this._fire(Infinity, false);
    this.playing = false;
    applyDof(this.ctx, null, 0, this.state);
    releaseCamera(this.ctx, skipped ? this.def.skipBlend ?? Math.min(0.45, this.def.handback ?? 0.8) : this.def.handback ?? 0.8);
    safely(this.name + '.onEnd', () => this.def.onEnd && this.def.onEnd(this.ctx, skipped, this));
  }
}

export function safely(what, fn) {
  try { return fn(); } catch (e) { console.error('[cine] ' + what, e); }
}

export function threeCamera(ctx) {
  const c = ctx && (ctx.camera || (ctx.cam && ctx.cam.camera));
  return c && c.isCamera ? c : c && c.camera && c.camera.isCamera ? c.camera : null;
}

export function applyCamera(ctx, s) {
  const api = camApi(ctx);
  if (api && api.setCine) { api.setCine(s); return; }
  const cam = threeCamera(ctx);
  if (!cam) return;
  cam.position.copy(s.pos);
  cam.up.set(0, 1, 0);
  cam.lookAt(s.look);
  if (s.roll) cam.rotateZ(s.roll);
  if (Math.abs(cam.fov - s.fov) > 1e-3) { cam.fov = s.fov; cam.updateProjectionMatrix(); }
}

export function releaseCamera(ctx, blend) {
  const api = camApi(ctx);
  if (api && api.endCine) api.endCine(blend);
}

function camApi(ctx) {
  if (!ctx) return null;
  for (const k of ['cam', 'cameraRig', 'camera']) if (ctx[k] && ctx[k].setCine) return ctx[k];
  return ctx.cam || null;
}

function applyDof(ctx, dof, u, s) {
  const r = ctx && (ctx.render || ctx.renderer);
  if (!r || !r.setDof) return;
  if (!dof) { if (r.__cineDof) { r.__cineDof = false; r.setDof(false, s?.pos && s?.look ? s.pos.distanceTo(s.look) : 10, 0); } return; }   // sharp on the new subject at once, only the background eases
  r.__cineDof = true;
  const focus = typeof dof.focus === 'function' ? dof.focus(ctx, u) : dof.focus === undefined ? s.pos.distanceTo(s.look) : sampleNum(dof.focus, u, 10);
  r.setDof(true, focus, sampleNum(dof.strength, u, 0.6));
}

// World position of a bone (or any Object3D) with an offset in the character's own axes: x = its left, y = up, z = forward.
const _o = new THREE.Vector3();
export function at(obj, off, yaw = 0, out = new THREE.Vector3()) {
  if (!obj) return out.set(off ? off[0] : 0, off ? off[1] : 0, off ? off[2] : 0);
  if (obj.isObject3D) obj.getWorldPosition(out);
  else out.set(obj.x || 0, obj.y || 0, obj.z || 0);
  if (off) {
    const s = Math.sin(yaw), c = Math.cos(yaw);
    _o.set(off[0] * c + off[2] * s, off[1], -off[0] * s + off[2] * c);
    out.add(_o);
  }
  return out;
}
