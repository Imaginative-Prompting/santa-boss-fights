// The camera: free orbit, and a lock-on that keeps a 3.6 m giant and a 1.75 m hero readable in one frame.
//   rig.yaw is the heading it looks along: forward = (sin yaw, 0, cos yaw)
import * as THREE from 'three';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const wrap = (a) => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
const ease = (k, dt) => 1 - Math.exp(-k * dt);
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

const FOV = 52;

export class CameraRig {
  constructor(camera, { world, bus, audio } = {}) {
    this.camera = camera; this.world = world; this.bus = bus; this.audio = audio;
    this.yaw = Math.PI; this.pitch = 0.16; this.yawV = 0;
    this.dist = 5.4;
    this.locked = false;
    this.shakeScale = 1;
    this.pivot = new THREE.Vector3(0, 1.5, 15);      // smoothed point over the hero's shoulders
    this.look = new THREE.Vector3();
    this.focus = new THREE.Vector3(0, 2, 0);         // smoothed lock point
    this.trauma = 0;
    this.kickV = new THREE.Vector3(); this.kickP = new THREE.Vector3();
    this.fovKick = 0; this.fovVel = 0; this.fov = FOV;
    this.clip = 1; this.clipV = 0;
    this.freeX = 0; this.freeY = 0;                  // the little look-around allowed under lock-on
    this.lockBlend = 0;
    this.t = 0;
    this.speedPull = 0;
    this._p = new THREE.Vector3(); this._q = new THREE.Vector3(); this._d = new THREE.Vector3(); this._e = new THREE.Euler(0, 0, 0, 'YXZ'); this._m = new THREE.Vector3();
    this.override = null;                            // (camera, dt) => true while a cutscene owns the picture
    this.critT = 0; this.critA = 0; this.critB = 0; this.critSide = 1;
    this.deathT = 0;
    this.push = new THREE.Vector2();
  }

  // ------------------------------------------------------------------ effects
  /** 0..1, adds up and dies away by itself */
  shake(power = 0.3) { this.trauma = Math.min(1, Math.max(this.trauma, power * 0.75) + power * 0.25); }
  /** a shove along a world direction: the blow travels through the picture */
  kick(dir, power = 0.5) { this.kickV.x += dir.x * power * 2.6; this.kickV.z += dir.z * power * 2.6; this.kickV.y -= power * 0.7; }
  /** the killing-blow angle: swings low to the side of the two of you, and back */
  crit(secs = 1.6) { if (this.critB < 0.02) this.critSide = -this.critSide; this.critT = Math.max(this.critT, secs); }
  /** degrees; negative = closer */
  punch(deg) { this.fovVel += deg * 9; }

  setLock(on, quiet) {
    if (this.locked === on) return;
    this.locked = on;
    this.freeX = this.freeY = 0;
    if (!quiet && this.audio && this.audio.play) this.audio.play(on ? 'lock_on' : 'lock_off', { vol: 0.5 });
    if (this.bus) this.bus.emit('cam:lock', { on });
  }

  /** put it behind the hero at once (start of a fight, end of a cutscene) */
  snap(player, boss) {
    const p = player.pos;
    this.yaw = boss ? Math.atan2(boss.pos.x - p.x, boss.pos.z - p.z) : player.yaw;
    this.pitch = 0.15; this.dist = 5.3; this.clip = 1;
    this.pivot.set(p.x, 1.55, p.z);
    if (boss) { this._lockPoint(boss, this.focus); this.locked = true; this.lockBlend = 1; }
    this.trauma = 0; this.kickV.set(0, 0, 0); this.kickP.set(0, 0, 0); this.fovKick = this.fovVel = 0; this.freeX = this.freeY = 0;
    this.critT = this.critA = this.critB = 0; this.deathT = 0; this.yawV = 0;
    this._solve(1, player, boss, true);
  }

  _lockPoint(boss, out) {
    const l = boss.lockPoint;
    if (typeof l === 'function') { const r = boss.lockPoint(out); if (r && r !== out) out.copy(r); }
    else if (l && l.isVector3) out.copy(l);
    else out.set(boss.pos.x, (boss.pos.y || 0) + 2.2, boss.pos.z);
    if (!Number.isFinite(out.x + out.y + out.z)) out.set(boss.pos.x, 2.2, boss.pos.z);   // never let one bad bone take the picture down
    return out;
  }

  // ------------------------------------------------------------------ frame (dt is real time: hitstop never freezes the camera)
  update(dt, { player, boss, input }) {
    if (dt <= 0) { this._solve(0, player, boss, false); return; }
    this.t += dt;
    if (this.override) { if (this.override(this.camera, dt)) return; this.override = null; }

    const alive = boss && !boss.dead && boss.hp > 0;
    const on = input && input.enabled !== false;
    if (on && input.pressed('lock')) {
      if (this.locked) this.setLock(false);
      else if (alive) this.setLock(true);
      else this._recentre = 0.3;
    }
    if (this.locked && !alive) this.setLock(false, true);
    this.lockBlend += ((this.locked ? 1 : 0) - this.lockBlend) * ease(7, dt);

    const lx = on ? input.look.x : 0, ly = on ? input.look.y : 0;
    const p = player.pos;
    this.critT = Math.max(0, this.critT - dt);
    this.critA += ((this.critT > 0 ? 1 : 0) - this.critA) * ease(this.critT > 0 ? 16 : 7, dt);   // two in a row: it sets off softly too
    this.critB += (this.critA - this.critB) * ease(this.critT > 0 ? 13 : 6, dt);
    this.deathT = player.dead ? this.deathT + dt : 0;

    if (this.locked && boss) {
      this._lockPoint(boss, this._m);
      // he can leap off the top of the screen; the camera follows him only as far as you stay in the picture
      this._m.y = Math.min(this._m.y, 3.6);
      this.focus.x += (this._m.x - this.focus.x) * ease(16, dt);
      this.focus.z += (this._m.z - this.focus.z) * ease(16, dt);
      this.focus.y += (this._m.y - this.focus.y) * ease(5, dt);
      const dx = this.focus.x - p.x, dz = this.focus.z - p.z, d = Math.hypot(dx, dz);
      // close to him the bearing swings wildly: follow it softer there
      const k = lerp(3.2, 11, clamp((d - 0.8) / 3.2, 0, 1));
      const want = Math.atan2(dx, dz);
      // and when he passes right over your head it must turn, not whip: a capped, sprung turning speed
      const cap = lerp(0.5, 5.4, clamp((d - 0.45) / 1.7, 0, 1));
      const rate = clamp(wrap(want - this.yaw) * k, -cap, cap);
      this.yawV += (rate - this.yawV) * ease(30, dt);
      this.yaw = wrap(this.yaw + this.yawV * dt);
      // a glance aside, springing back
      this.freeX = clamp(this.freeX - lx * 0.55, -0.5, 0.5) * Math.exp(-(Math.abs(lx) > 0.0005 ? 0.4 : 3.2) * dt);
      this.freeY = clamp(this.freeY + ly * 0.5, -0.25, 0.3) * Math.exp(-(Math.abs(ly) > 0.0005 ? 0.4 : 3.2) * dt);
      const wantPitch = lerp(0.265, 0.12, clamp((d - 1.6) / 8, 0, 1));
      this.pitch += (wantPitch - this.pitch) * ease(4, dt);
    } else {
      this.yawV = 0;
      this.yaw = wrap(this.yaw - lx);
      this.pitch = clamp(this.pitch + ly, -0.35, 1.15);
      this.freeX *= Math.exp(-8 * dt); this.freeY *= Math.exp(-8 * dt);
      if (this._recentre > 0) { this._recentre -= dt; this.yaw += wrap(player.yaw - this.yaw) * ease(14, dt); }
      // running with a controller and not steering the camera: it swings in behind you by itself
      const mv = input ? input.move : null;
      if (mv && on && input.device === 'pad' && Math.abs(lx) < 0.0005 && player.speed > 2) this.yaw -= mv.x * 0.75 * dt;
    }
    this._solve(dt, player, boss, false);
  }

  _solve(dt, player, boss, hard) {
    const cam = this.camera, p = player.pos, b = this.lockBlend;
    const gap = boss ? Math.hypot(boss.pos.x - p.x, boss.pos.z - p.z) : 99;
    const down = player.state === 'down' || player.state === 'dead' ? 1 : 0;

    // the point it hangs from: follows sideways motion a touch late, so speed can be felt
    const wantY = (p.y || 0) * 0.7 + lerp(1.52, 1.62, b) - down * 0.45;
    const kf = hard ? 1 : ease(player.state === 'roll' ? 9 : 13, dt);
    this.pivot.x += (p.x - this.pivot.x) * kf;
    this.pivot.z += (p.z - this.pivot.z) * kf;
    this.pivot.y += (wantY - this.pivot.y) * (hard ? 1 : ease(8, dt));

    // further back when he towers over you, and when you sprint
    const sprint = player.state === 'sprint' ? 1 : 0;
    this.speedPull += (sprint - this.speedPull) * (hard ? 1 : ease(3, dt));
    let want = lerp(4.9, lerp(5.75, 5.2, clamp((gap - 2.5) / 7, 0, 1)), b) + this.speedPull * 0.35;
    if (player.charge > 0) want -= player.charge * 0.55;
    if (player.state === 'grabbed') want += 1.2;
    want = lerp(want, 3.7, smooth(this.critB)); want += smooth(this.deathT / 4) * 1.6;
    this.dist += (want - this.dist) * (hard ? 1 : ease(3.4, dt));

    // the crit angle, and the slow climb away from a dead hero
    const cb = smooth(this.critB), dk = smooth(this.deathT / 3.5);
    const yaw = this.yaw + this.freeX * b + cb * 0.78 * this.critSide + dk * 0.5 + Math.max(0, this.deathT - 1) * 0.035, pitch = this.pitch + this.freeY * b - cb * 0.10 + dk * 0.22;
    const cp = Math.cos(pitch), sp = Math.sin(pitch);
    const fx = Math.sin(yaw) * cp, fy = -sp, fz = Math.cos(yaw) * cp;
    // over the right shoulder, so the hero never hides the wind-up
    const side = lerp(0.42, 0.62, b);
    const rx = -Math.cos(yaw), rz = Math.sin(yaw);
    const px = this.pivot.x + rx * side, py = this.pivot.y, pz = this.pivot.z + rz * side;

    const P = this._p.set(px - fx * this.dist, Math.max(0.35, py - fy * this.dist), pz - fz * this.dist);

    // walls, graves, and the giant himself: come closer at once, back off slowly
    let clip = 1;
    clip = Math.min(clip, this._leaveCircle(px, pz, P.x, P.z, ((this.world && this.world.radius) || 22) + 2.1));
    if (boss && boss.pos && (boss.pos.y || 0) < 2 && !boss.hidden) clip = Math.min(clip, this._clipCylinder(px, pz, P.x, P.z, boss.pos.x, boss.pos.z, (boss.radius || 1) + 0.45));
    clip = Math.max(0.22, clip);
    if (hard) { this.clip = clip; this.clipV = 0; }
    else {      // sprung and capped: when he lands between you and the lens it glides in, it never jumps
      const rate = clamp((clip - this.clip) * (clip < this.clip ? 20 : 2.6), -3.4, 0.9);
      this.clipV += (rate - this.clipV) * ease(24, dt);
      this.clip = clamp(this.clip + this.clipV * dt, 0.2, 1);
    }
    if (this.clip < 0.999) { P.x = lerp(px, P.x, this.clip); P.y = lerp(py, P.y, this.clip) + (1 - this.clip) * 1.5; P.z = lerp(pz, P.z, this.clip); }
    // headstones and lamp posts: slide around them instead of filling the screen with stone
    const edge = ((this.world && this.world.radius) || 22) - 1.2;
    let ox = 0, oz = 0;
    if (this.world && this.world.collide && P.y < 2.6 && P.x * P.x + P.z * P.z < edge * edge) {
      const q = this._q.copy(P); this.world.collide(q, 1.05); ox = q.x - P.x; oz = q.z - P.z;
    }
    const pk = hard ? 1 : ease(Math.hypot(ox, oz) > Math.hypot(this.push.x, this.push.y) ? 12 : 4, dt);
    this.push.x += (ox - this.push.x) * pk; this.push.y += (oz - this.push.y) * pk;
    P.x += this.push.x; P.z += this.push.y;
    const g = this.world && this.world.groundHeight ? (this.world.groundHeight(P.x, P.z) || 0) : 0;
    if (P.y < g + 0.3) P.y = g + 0.3;

    // what it looks at: ahead over the shoulder, or a point between you and him that shows his hands and your feet
    const L = this._q.set(px + fx * 6, py + fy * 6, pz + fz * 6);
    if (b > 0.001 && boss) {
      const w = clamp(0.62 - 0.16 * clamp((4 - gap) / 4, 0, 1), 0.3, 0.62);
      const hy = lerp(this.focus.y - 0.62, this.focus.y - 0.16, clamp((6 - gap) / 4.5, 0, 1));   // low in the frame: you, high: him and the cathedral
      this._m.set(lerp(px, this.focus.x, w), lerp(1.35, hy, 0.8), lerp(pz, this.focus.z, w));
      // keep the look point ahead of the pivot even when he stands on top of you
      const ahead = (this._m.x - px) * Math.sin(yaw) + (this._m.z - pz) * Math.cos(yaw);
      if (ahead < 1.6) { this._m.x += Math.sin(yaw) * (1.6 - ahead); this._m.z += Math.cos(yaw) * (1.6 - ahead); }
      if (Math.abs(this.freeX) > 0.001 || Math.abs(this.freeY) > 0.001) { const r = Math.hypot(this._m.x - P.x, this._m.z - P.z); this._m.y -= Math.tan(this.freeY) * r * 0.6; const a = Math.atan2(this._m.x - P.x, this._m.z - P.z) + this.freeX * 0.6; this._m.x = P.x + Math.sin(a) * r; this._m.z = P.z + Math.cos(a) * r; }
      L.lerp(this._m, b);
      // with your back to the fence the lens has to come close: tip and widen it so your boots and his hat both stay in the picture
      const kw = b * (1 - cb) * (player.state === 'grabbed' ? 0 : 1);
      if (kw > 0.01 ) {
        const hl = Math.hypot(L.x - P.x, L.z - P.z), hp = Math.hypot(p.x - P.x, p.z - P.z), hb = Math.max(1, Math.hypot(this.focus.x - P.x, this.focus.z - P.z)), half = this.fov * Math.PI / 360;
        if (hl > 0.3 && hp > 0.3) {
          let a = Math.atan2(P.y - L.y, hl);
          const boots = Math.atan2(P.y - (p.y || 0) - 0.05, hp) - half * 0.92, hat = Math.atan2(P.y - Math.min(3.55, this.focus.y + 1.35), hb) + half * 0.94;   // a must be above the first and below the second
          if (a < boots) { const to = boots <= hat ? boots : (boots + Math.max(hat, a)) / 2; a += (to - a) * kw; L.y = P.y - Math.tan(a) * hl; }
        }
      }
    }

    // springs: the shove of a blow, the punch of the lens
    if (dt > 0) {
      const h = Math.min(dt, 0.033);
      this.kickV.addScaledVector(this.kickP, -190 * h); this.kickV.multiplyScalar(Math.exp(-15 * h)); this.kickP.addScaledVector(this.kickV, h);
      this.fovVel += -this.fovKick * 170 * h; this.fovVel *= Math.exp(-15 * h); this.fovKick += this.fovVel * h;
      this.trauma = Math.max(0, this.trauma - dt * (0.9 + this.trauma * 0.9));
    }
    const s = this.shakeScale;
    P.addScaledVector(this.kickP, s); L.addScaledVector(this.kickP, s * 0.6);

    cam.position.copy(P);
    cam.up.set(0, 1, 0);
    cam.lookAt(L);

    // rotational shake: layered sines, squared so small hits stay small
    const q = this.trauma * this.trauma * s;
    if (q > 0.0004) {
      const t = this.t;
      const n = (a, c, d) => Math.sin(t * a + c) * 0.6 + Math.sin(t * a * 1.93 + d) * 0.4;
      cam.rotateX(n(41, 0.3, 2.1) * 0.042 * q); cam.rotateY(n(37, 1.7, 0.4) * 0.036 * q); cam.rotateZ(n(29, 4.1, 3.2) * 0.05 * q);
      cam.position.y += n(47, 2.2, 5.1) * 0.10 * q;
    }

    const wantFov = FOV - cb * 7 + this.speedPull * 5 - (player.charge || 0) * 3.5 + b * clamp((4 - gap) / 4, 0, 1) * 3 + b * (1 - cb) * clamp(1 - this.clip, 0, 0.6) * 15;
    this.fov += (wantFov - this.fov) * (hard ? 1 : ease(5, dt));
    const f = clamp(this.fov + this.fovKick * s, 28, 80);
    if (Math.abs(cam.fov - f) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }

  /** fraction of the way from a point inside the clearing to one outside at which it crosses the edge; 1 = stays inside */
  _leaveCircle(ax, az, bx, bz, r) {
    if (bx * bx + bz * bz <= r * r) return 1;
    const dx = bx - ax, dz = bz - az, A = dx * dx + dz * dz, B = 2 * (ax * dx + az * dz), C = ax * ax + az * az - r * r;
    if (C >= 0 || A < 1e-6) return 0.3;
    return clamp((-B + Math.sqrt(B * B - 4 * A * C)) / (2 * A), 0.05, 1);
  }
  /** fraction of the way from (ax,az) to (bx,bz) before it enters a circle; 1 = free */
  _clipCylinder(ax, az, bx, bz, cx, cz, r) {
    const dx = bx - ax, dz = bz - az, fx = ax - cx, fz = az - cz;
    const A = dx * dx + dz * dz, B = 2 * (fx * dx + fz * dz), C = fx * fx + fz * fz - r * r;
    if (C <= 0 || A < 1e-6) return 1;                 // the hero himself is inside: nothing sensible to clip
    const D = B * B - 4 * A * C;
    if (D < 0) return 1;
    const t = (-B - Math.sqrt(D)) / (2 * A);
    return t > 0 && t < 1 ? Math.max(0.05, t - 0.03) : 1;
  }
}

export default CameraRig;
