// @module key=screenfx order=48
// What the fight does to the glass you see it through. Every answer is tied to something that really happened:
// the side a blow came from, how close you are to freezing, how many parries you have strung together, how near the slam was.
//
// For others (all safe to call at any time):
//   G.screenfx.sack(0..1, sec)            coarse cloth closes over the picture (grab)
//   G.screenfx.dark(0..1, sec)            fade to black / back
//   G.screenfx.frost(0..1 | null, sec)    ice on the glass; null = back to automatic (it follows your health)
//   G.screenfx.drain(0..1, sec)           colour leaves everything but his red; stays until you set it back to 0
//   G.screenfx.heat(0..1, sec)            shimmering air
//   G.screenfx.flash('gold'|'white'|'ember'|'red'|'moon', 0..1, sec)
//   G.screenfx.edge('gold'|..., 0..1, sec)  light along the rim of the screen
//   G.screenfx.ripple(worldPos | {x,y in 0..1}, 0..1)
//   G.screenfx.splash('snow'|'blood'|'soot'|'water', n, {x,y} side of the screen or null, size = 1)
//   G.screenfx.punch(0..1)   G.screenfx.radial(0..1, sec, worldPos?)   G.screenfx.chroma(0..1, sec)   G.screenfx.vignette(0..1, sec)
//   G.screenfx.clear()
// Emits 'fx:heartbeat' {strength, beat: 0|1} while you are nearly dead: the pulse you see, the thump you hear and the rumble are one.
import * as THREE from 'three';
import { lensUniforms as U, bakeFrost, WetGlass, Tally, WET } from './lens.js';
import { settings } from '../settings.js';

const TINT = { gold: [1, .74, .36], white: [1, .97, .92], ember: [1, .42, .12], red: [.80, .05, .05], moon: [.66, .78, 1], ghost: [.55, .80, .92] };
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); };
const near = (v, to, rate, dt) => v + (to - v) * (1 - Math.exp(-rate * dt));

// a value on its way somewhere
class Glide {
  constructor(v = 0) { this.v = v; this.a = v; this.b = v; this.t = 0; this.d = 0; }
  to(v, sec = 0) { this.a = this.v; this.b = v; this.t = 0; this.d = sec; if (!(sec > 0)) this.v = v; }
  set(v) { this.v = this.a = this.b = v; this.d = 0; }
  step(dt) { if (this.d > 0) { this.t += dt; const u = clamp(this.t / this.d); this.v = this.a + (this.b - this.a) * u * u * (3 - 2 * u); if (u >= 1) { this.d = 0; this.v = this.b; } } return this.v; }
}
// a value that was struck and rings out: stays for `hold`, then falls to nothing in `sec`
class Strike {
  constructor() { this.p = 0; this.t = 0; this.sec = 1; this.hold = 0; this.v = 0; }
  hit(p, sec = .3, hold = 0) { if (p < this.v) return; this.p = p; this.t = 0; this.sec = Math.max(.01, sec); this.hold = hold; this.v = p; }
  kill() { this.p = this.v = 0; }
  step(dt) { if (this.p <= 0) return (this.v = 0); this.t += dt; const u = (this.t - this.hold) / this.sec; if (u >= 1) this.p = 0; this.v = u <= 0 ? this.p : this.p * (1 - u) * (1 - u); return this.v; }
}

export default function create(G) {
  let glass = null, tally = null, wake = 0, deaths = 0;          // wake: seconds since you opened your eyes again
  const calm = () => (settings.get('reduceFlash') ? .3 : 1);     // the comfort setting
  const right = new THREE.Vector3(), fwd = new THREE.Vector3(), v = new THREE.Vector3(), from = new THREE.Vector3(), chest = new THREE.Vector3();

  const g = { sack: new Glide(), dark: new Glide(), drain: new Glide(), heat: new Glide(), frost: new Glide(), vig: new Glide(), burn: new Glide(), ink: new Glide(), paper: new Glide() };
  const s = { warn: new Strike(), hurt: new Strike(), drain: new Strike(), punch: new Strike(), chroma: new Strike(), radial: new Strike(), warm: new Strike(), steam: new Strike(), flash: new Strike(), edge: new Strike(), vig: new Strike(), dark: new Strike(), blur: new Strike() };
  let frostHeld = false, frost = 0, thaw = 0, burning = 0, thick = 1, heart = .9, beat = 0, streak = 0, streakT = 0, phase2 = false;
  let radialAt = null; const radialPos = new THREE.Vector3(), radialUv = { x: .5, y: .5 };
  const ripples = [{ on: false, world: false, p: new THREE.Vector3(), x: .5, y: .5, t: 0, dur: .5, reach: 1, w: 0, u: U.uLensRippleA.value }, { on: false, world: false, p: new THREE.Vector3(), x: .5, y: .5, t: 0, dur: .5, reach: 1, w: 0, u: U.uLensRippleB.value }];
  const DROPS = 44, drops = Array.from({ length: DROPS }, () => ({ on: false, x: 0, y: 0, r: 0, vy: 0, go: 0, kind: 3, life: 0 }));
  const uv = { x: 0, y: 0, behind: false }, side = { x: 0, y: 0 };

  const rnd = (a, b) => a + Math.random() * (b - a);           // looks only: never touches the fight's own dice
  const chestOf = (who, h) => { const p = who?.pos; return p ? chest.set(p.x, (p.y || 0) + h, p.z) : null; };
  const isWorld = (p) => p && Number.isFinite(p.z);

  function project(p) {
    v.copy(p).project(G.camera);
    uv.behind = v.z > 1; uv.x = clamp(v.x * .5 + .5, -.2, 1.2); uv.y = clamp(v.y * .5 + .5, -.2, 1.2);
    if (uv.behind) { uv.x = .5; uv.y = -.1; }
    return uv;
  }
  // which side of the screen something in the world is on, seen from the knight: ahead = top, behind = bottom
  function sideOf(p) {
    const me = G.player?.pos; side.x = 0; side.y = 0;
    if (!p || !me) return side;
    right.setFromMatrixColumn(G.camera.matrixWorld, 0); fwd.setFromMatrixColumn(G.camera.matrixWorld, 2).multiplyScalar(-1);
    fwd.y = 0; right.y = 0; fwd.normalize(); right.normalize();
    from.set(p.x - me.x, 0, p.z - me.z);
    const l = from.length(); if (l < .05) return side;
    from.multiplyScalar(1 / l); side.x = from.dot(right); side.y = from.dot(fwd);
    return side;
  }
  // snow thrown up by a slam comes from below, from the side the slam was on
  function low(p) { const d = sideOf(p); d.y = -.55 - Math.abs(d.y) * .3; return d; }
  function ripple(p, w = .6, dur = .5, reach = 1.1) {
    const r = !ripples[0].on || ripples[0].t > ripples[1].t ? ripples[0] : ripples[1];
    r.on = true; r.t = 0; r.w = w * (.4 + .6 * calm()); r.dur = dur; r.reach = reach; r.world = isWorld(p);
    if (r.world) r.p.copy(p); else { r.x = p?.x ?? .5; r.y = p?.y ?? .5; }
  }
  function centre(p) { if (isWorld(p)) { radialAt = 'world'; radialPos.copy(p); } else if (p) { radialAt = 'uv'; radialUv.x = p.x; radialUv.y = p.y; } else radialAt = null; }
  function drip(x, y, r, kind = WET.DROP, wait = 0) {
    const d = drops.find((q) => !q.on); if (!d) return;
    d.on = true; d.x = x; d.y = y; d.r = r; d.vy = 0; d.go = wait; d.kind = kind; d.life = rnd(1.1, 2.4);
  }
  // a point near the rim of the screen, on one side if asked: the middle stays free for reading his hands
  const spot = { x: 0, y: 0 };
  function rimSpot(d, width = .9) {
    const a = d && (d.x || d.y) ? Math.atan2(d.y, d.x) + rnd(-width, width) : rnd(0, Math.PI * 2);
    const k = rnd(.88, 1.06), cx = Math.cos(a), cy = Math.sin(a), m = Math.max(Math.abs(cx), Math.abs(cy));
    spot.x = .5 + (cx / m) * .5 * k; spot.y = .5 + (cy / m) * .5 * k;
    return spot;
  }
  function splash(kind, n = 4, d = null, size = 1) {
    if (!glass) return;
    for (let i = 0; i < n; i++) {
      const p = rimSpot(d, kind === 'snow' ? 1.3 : .85);
      if (kind === 'blood') { glass.add(WET.BLOOD, p.x, p.y, rnd(.025, .070) * size, rnd(.7, 1), rnd(0, 6.28), rnd(0, .5)); }
      else if (kind === 'snow') { glass.add(WET.SNOW, p.x, p.y, (Math.random() < .8 ? rnd(.006, .020) : rnd(.022, .040)) * size, rnd(.5, .95), rnd(0, 6.28), rnd(0, .4)); if (Math.random() < .22) drip(p.x, p.y, rnd(.0035, .0065) * size, WET.DROP, rnd(.4, 1.2)); }
      else if (kind === 'soot') glass.add(WET.SOOT, p.x, p.y, rnd(.05, .16) * size, rnd(.45, .85), rnd(0, 6.28), rnd(0, .8));
      else drip(p.x, clamp(p.y, .1, 1.05), rnd(.0045, .0095) * size, WET.DROP, rnd(0, .8));
    }
  }

  // ------------------------------------------------------------------ what happened, and what the glass says about it
  const on = (n, fn) => G.bus.on(n, fn);
  const alive = () => G.state === 'fight' || G.state === 'transition' || G.state === 'intro';

  const origin = new THREE.Vector3();
  on('player:hurt', (e = {}) => {
    const me = G.player?.pos, q = e.dir, flying = /^(pj_|gift|bauble|star|sleigh)/.test(e.moveId || '');      // thrown things come from where they fly, not from him
    if (me && flying && q && (q.x || q.z)) origin.set(me.x - q.x * 3, 0, me.z - q.z * 3); else if (G.boss?.pos) origin.copy(G.boss.pos); else origin.set(0, 0, 0);
    const p = clamp((e.dmg || 18) / 40, .3, 1), d = sideOf(origin);
    U.uLensHurt.value.x = d.x; U.uLensHurt.value.y = d.y; U.uLensHurt.value.z = d.x || d.y ? .85 : 0;
    s.hurt.hit(.62 + .38 * p, .30 + .30 * p, .07);
    s.chroma.hit(.22 + .38 * p, .26); centre(null); s.radial.hit(.05 + .12 * p, .22);
    s.dark.hit(.10 + .16 * p, .14);
    if ((e.dmg || 0) > 25 || e.heavy) splash('blood', 2 + (p > .8 ? 1 : 0), d, .8);
    frost += (frostFor() - frost) * .35;                       // the cold jumps in through the wound
    streak = 0; s.warm.kill(); s.steam.kill();
  });
  on('player:perfect', () => {
    const c = chestOf(G.player, 1.1); streak++; streakT = 6;
    s.drain.hit(1, .55, .34); s.radial.hit(.30, .55, .1); centre(c); s.chroma.hit(.22, .4);
    if (c) ripple(c, .75, .62, 1.25);
  });
  on('player:deflect', (e = {}) => {
    const c = isWorld(e.pos) ? e.pos : chestOf(G.player, 1.2); streak++; streakT = 6;
    const k = clamp(.55 + streak * .11, 0, 1);                  // every parry in a row rings louder
    if (c) ripple(c, k, .34 + .12 * k, .7 + .5 * k);
    flash('white', .10 + .08 * k, .11); s.chroma.hit(.20 + .3 * k, .2); s.radial.hit(.16 + .22 * k, .24); centre(c);
    if (streak >= 3) edge('gold', clamp(.12 + .06 * streak, 0, .5), .5);
  });
  on('boss:hurt', (e = {}) => {
    const c = isWorld(e.pos) ? e.pos : null;
    if (e.crit) { s.punch.hit(.42, .26, .10); s.drain.hit(.95, .5, .16); s.radial.hit(.55, .45, .06); centre(c); s.chroma.hit(.55, .32); if (c) ripple(c, .9, .6, 1.3); splash('blood', 3, null, .9); }
    else if (e.heavy) { s.punch.hit(.20, .16, .03); s.radial.hit(.20, .22); centre(c); s.chroma.hit(.12, .16); }
  });
  on('boss:stagger', () => {
    const c = G.boss?.lockPoint || chestOf(G.boss, 2.6);
    if (c) { ripple(c, 1, .8, 1.6); centre(c); } s.radial.hit(.42, .6, .05); s.punch.hit(.28, .3, .05); edge('gold', .45, 1.2, .4); flash('gold', .12, .22);
  });
  on('player:healstart', () => { s.steam.hit(.55, .9, .55); });
  on('player:heal', () => {
    s.warm.hit(1, 1.7, .12); s.steam.hit(.9, 1.6, .1); thaw = 1.1; tint(U.uLensEdge.value, 'gold');
    const n = Math.round(4 + frost * 30); for (let i = 0; i < n; i++) { const p = rimSpot(null); drip(p.x, clamp(p.y, .15, 1), rnd(.0045, .0105), WET.DROP, rnd(0, .7)); }
  });
  // you cannot see him, but he is winding up: the edge of the picture he is behind lights up, gold = turn it aside, red = roll
  on('boss:tell', (e = {}) => {
    const b = G.boss, me = G.player?.pos; if (!b?.pos || !me || G.state !== 'fight') return;
    const d = Math.hypot(b.pos.x - me.x, b.pos.z - me.z); if (d > 17) return;
    project(chestOf(b, 2.6)); if (!uv.behind && uv.x > .02 && uv.x < .98) return;
    const q = sideOf(b.pos); let x = q.x, y = q.y; if (Math.abs(x) < .35 && y > 0) y = 0;
    const l = Math.hypot(x, y) || 1, u = U.uLensWarn.value;
    u.x = x / l; u.y = y / l; u.z = e.kind === 'red' ? 1 : 0;
    s.warn.kill(); s.warn.hit(1, .35, clamp(e.lead ?? .4, .25, .8));
  });
  // he reads your habits aloud: line by line the ink creeps in, until the paper burns or you make him stop
  on('reading:start', (e = {}) => { g.paper.set(0); if (!e.clean) g.ink.to(.045, 1.2); });
  on('reading:line', (e = {}) => { if (e.key === 'clean') return; g.ink.to(.05 + .10 * clamp(((e.i || 0) + 1) / (e.n || 3)), .9); s.vig.hit(.16, .9, .3); });
  on('reading:burn', () => { g.paper.to(1, .15); g.ink.to(0, 1.5); });
  on('reading:end', () => { if (g.ink.b > 0) { g.paper.to(1, .08); g.ink.to(0, .55); } });
  // you are burning, you have rolled it out in the snow
  on('player:burn', () => { burning = 1.0; });
  on('fire:out', () => { if (burning > 0 || g.burn.v > .1) { s.steam.hit(.8, 1.1, .1); for (let i = 0; i < 6; i++) { const p = rimSpot({ x: 0, y: -1 }); drip(p.x, .1 + Math.random() * .1, rnd(.004, .008), WET.DROP, rnd(0, .4)); } } burning = 0; });
  on('fire:burntout', () => { burning = 0; });
  const nearMe = (p, reach) => { const me = G.player?.pos; return isWorld(p) && me ? clamp(1 - Math.hypot(p.x - me.x, p.z - me.z) / reach) : 0; };
  on('boss:roar', (e = {}) => { const c = chestOf(G.boss, 3.6); if (c) ripple(c, .55, .8, 1.5); const f = .4 + .6 * nearMe(e.pos, 14); centre(c); s.radial.hit(.30 * f, .7, .25); s.chroma.hit(.25 * f, .6, .2); splash('snow', Math.round(8 * f), low(G.boss?.pos), .8); });
  on('avalanche', (e = {}) => { splash('snow', Math.round(9 * (e.power || 1)), null, .9); });
  on('pond:break', (e = {}) => { const f = nearMe(e.pos, 9); if (f > .15) splash('water', Math.round(12 * f), { x: 0, y: -.2 }, 1.3); });
  on('bell:rung', (e = {}) => { if (isWorld(e.pos)) { v.copy(e.pos); if (e.pos.y < 1) v.y = 2.6; ripple(from.copy(v), .35 + .25 * (e.power || 1), .9, 1.4); } });
  on('bell:morning', () => { edge('gold', .5, 1.4, .3); });
  on('sleigh:pass', (e = {}) => { const f = nearMe(e.pos, 11); if (f < .1) return; s.radial.hit(.45 * f, .4, .08); centre(null); s.chroma.hit(.3 * f, .3); splash('snow', Math.round(14 * f), sideOf(e.pos), 1); });
  on('player:riposte', () => { s.vig.hit(.34, .5, .9); s.drain.hit(.30, .5, .75); });
  on('player:charged', () => { const c = chestOf(G.player, 1.5); if (c) ripple(c, .22, .3, .35); });
  on('player:tech', () => { edge('moon', .35, .4); });
  on('crozier:broken', (e = {}) => { s.punch.hit(.35, .3, .06); s.drain.hit(.6, .6, .2); if (isWorld(e.pos)) { ripple(e.pos, .95, .7, 1.5); centre(e.pos); s.radial.hit(.35, .45); } edge('gold', .6, 1.4, .3); });
  on('player:exhausted', () => { s.vig.hit(.28, .7, .1); s.drain.hit(.22, .6); });
  on('impact', (e = {}) => {
    const me = G.player?.pos; if (!me || !isWorld(e.pos) || !alive()) return;
    const reach = (e.r || 2.5) + 6.5, d = Math.hypot(e.pos.x - me.x, e.pos.z - me.z), f = clamp(1 - d / reach) * clamp(e.power ?? .7, 0, 1.5);
    if (f < .12 || e.kind === 'foot' && f < .5) return;
    s.radial.hit(.20 * f, .26); centre(e.pos); s.chroma.hit(.20 * f, .2);
    if (e.kind !== 'foot') splash('snow', Math.round(f * 20), low(e.pos), .7 + .6 * f);
    if (phase2 && f > .3) splash('soot', Math.round(f * 3), sideOf(e.pos), .8);
  });
  on('list:entry', (e = {}) => {                                // he looked up from the parchment, at you
    const k = e.isNew === false ? .45 : 1;                      // the first time it chills you, after that it is a nod
    if (e.good) { edge('gold', .4 * k, 1.1, .15); return; }
    s.drain.hit(.26 * k, .9, .3 * k); s.vig.hit(.26 * k, 1.0, .3 * k);
  });

  on('player:death', () => { frostHeld = true; g.frost.set(frost); s.punch.hit(.15, .35, .10); s.chroma.hit(.7, .6); s.hurt.hit(1, 1.6, .25); G.after ? later(1.5, () => { g.frost.to(.34, 3.6); }) : 0; g.drain.to(.75, .12); later(.95, () => g.drain.to(.32, 1.7)); g.vig.to(.16, 2.4); g.heat.to(0, 1); });

  // he eats the coal
  on('p2:start', () => { s.punch.hit(.32, .5, .08); g.drain.to(.55, .5); });
  on('p2:coal', () => { g.drain.to(.12, .8); });
  on('p2:eat', () => { s.punch.hit(.35, .22, .05); s.dark.hit(.35, .4); });
  on('p2:dark', () => { g.vig.to(.8, .8); g.drain.to(.6, .7); });
  on('p2:ignite', () => { g.drain.to(0, .8); g.vig.to(.3, .8); g.heat.to(.4, .9); });
  on('p2:roar', (e = {}) => {
    phase2 = true; g.vig.to(0, .3); g.drain.to(0, .2); g.heat.to(1, .15);
    const c = chestOf(G.boss, 3.8); if (c) { ripple(c, 1, 1.1, 2.0); centre(c); }
    s.radial.hit(.85, 1.1, e.full === false ? .35 : 1.0); s.chroma.hit(.7, 1.2, .2); flash('ember', .34, .25);
    splash('snow', 26, null, 1.1); splash('soot', 3, null, .9);
  });
  on('p2:end', () => { g.vig.to(0, .4); g.drain.to(0, .3); g.heat.to(.25, 1.2); });
  on('boss:phase', (e = {}) => { phase2 = (e.n || 1) >= 2; });

  // the end of the longest night
  on('kill:start', () => { frostHeld = true; g.frost.set(frost); s.punch.hit(.45, .5, .12); g.drain.to(.85, .15); g.vig.to(.4, .6); g.heat.to(0, 2); s.chroma.hit(.6, .9, .1); });
  on('kill:knees', () => { g.drain.to(.35, 2.5); s.dark.hit(.2, .4); });
  on('kill:dawn', () => {                                       // the sun takes the ice off the glass
    g.drain.to(0, 2.5); g.vig.to(0, 2.5); g.frost.set(Math.max(g.frost.v, .24)); g.frost.to(0, 4.5); s.warm.hit(.30, 4, .5);
    for (let i = 0; i < 22; i++) { const p = rimSpot(null); drip(p.x, clamp(p.y, .2, 1), rnd(.004, .009), WET.DROP, rnd(0, 3.5)); }
  });
  on('dawn', (e = {}) => { if (G.state === 'won' && e.k > 0) { frostHeld = true; g.frost.set(Math.min(g.frost.v, .30 * clamp(1 - e.k / .6))); } });   // clean glass by the time NICE is written
  for (const n of ['practice:mercy', 'practice:saved', 'practice:revive']) on(n, () => { flash('gold', .30, .5); edge('gold', .8, 1.2, .2); s.warm.hit(1, 1.4, .1); thaw = 1.4; });
  on('stain:taken', () => { edge('gold', .5, 1.0, .1); s.warm.hit(.5, 1.0); });

  // ------------------------------------------------------------------ small tools
  function tint(u, name) { const c = TINT[name] || TINT.white; u.x = c[0]; u.y = c[1]; u.z = c[2]; }
  function flash(name, p, sec = .15, hold = 0) { p *= calm(); if (p < s.flash.v) return; tint(U.uLensFlash.value, name); s.flash.hit(p, sec, hold); }
  function edge(name, p, sec = .6, hold = 0) { if (p < s.edge.v) return; tint(U.uLensEdge.value, name); s.edge.hit(p, sec, hold); }
  const waits = [];                                             // in real seconds: hitstop and slow motion do not stretch them
  function later(sec, fn) { waits.push({ t: sec, fn }); }

  // how far the ice has come in: nothing above two thirds of your health, a narrow window when one more blow is the end
  function frostFor() {
    const p = G.player; if (!p || !(p.maxHp > 0)) return 0;
    const lost = clamp((.66 - p.hp / p.maxHp) / .66);           // a thin rim while you can still fight, closing in for the last few blows
    return .155 * smooth(0, .62, lost) + .19 * smooth(.66, 1, lost);
  }

  function clear() {
    for (const k in g) g[k].set(0); for (const k in s) s[k].kill();
    for (const r of ripples) { r.on = false; r.u.w = 0; } for (const d of drops) d.on = false;
    frostHeld = false; frost = 0; thaw = 0; wake = 0; burning = 0; U.uLensWipe.value = 0; heart = .9; streak = 0; waits.length = 0; phase2 = false; radialAt = null;
    glass?.clear();
  }

  function step(dt) {
    U.uLensTime.value = (U.uLensTime.value + dt) % 1000;
    U.uLensAspect.value = G.camera?.aspect || 16 / 9;
    for (let i = waits.length - 1; i >= 0; i--) if ((waits[i].t -= dt) <= 0) { const w = waits.splice(i, 1)[0]; w.fn(); }
    for (const k in g) g[k].step(dt); for (const k in s) s[k].step(dt);
    if (streakT > 0 && (streakT -= dt) <= 0) streak = 0;

    // ice. After a death you wake behind frozen glass, one more scratch in it, and it melts while he turns his head
    if (wake > 0) {
      const was = wake; wake += dt;
      if (tally && was < .40) tally.draw(deaths, smooth(.10, .32, wake));
      if (tally && was < .32 && wake >= .32) { drip(tally.endX, tally.endY, .0065, WET.DROP, .15); drip(tally.endX - .012, tally.endY + .03, .005, WET.DROP, .5); }
      const left = clamp(1 - (wake - .42) / .95);
      frost = Math.max(frostFor(), .86 * left * left * (3 - 2 * left)); U.uLensWipe.value = clamp(left * 3);
      if (Math.random() < dt * 16 && left < .8) { const p = rimSpot(null); drip(p.x, clamp(p.y, .25, 1), rnd(.004, .009), WET.DROP, 0); }
      if (left <= 0) { wake = 0; U.uLensWipe.value = 0; }
    } else if (frostHeld) frost = g.frost.v;
    else if (alive()) {
      const want = frostFor();
      if (thaw > 0) thaw -= dt;
      if (frost < want) frost = Math.min(want, frost + dt * .055);
      else if (frost > want) frost = Math.max(want, frost - dt * (thaw > 0 ? .42 : .10));
      if (frost > want + .03 && Math.random() < dt * 9) { const p = rimSpot(null); drip(p.x, clamp(p.y, .2, 1), rnd(.004, .008), WET.DROP, 0); }
    } else frost = near(frost, G.state === 'title' ? .20 : 0, 1.2, dt);

    // heart
    const hp = G.player && G.player.maxHp > 0 ? G.player.hp / G.player.maxHp : 1;
    const weak = G.state === 'fight' && hp > 0 ? smooth(.34, .08, hp) : 0;
    if (weak > .01) {
      // one heart for eyes, ears and hands: the sound (player_live.js) follows this event
      const was = heart;
      heart += dt * (1.05 + .75 * weak);                        // in beats, faster the closer the end
      const second = .19 * (1.05 + .75 * weak);
      if (heart >= 1) { heart -= 1; G.bus.emit('fx:heartbeat', { strength: weak, beat: 0 }); if (weak > .3) G.input?.rumble?.(.17 * weak, 0, 60); }
      else if (was < second && heart >= second) G.bus.emit('fx:heartbeat', { strength: weak, beat: 1 });
      const u = heart / (1.05 + .75 * weak);                    // seconds since the first thump
      beat = Math.exp(-u * 9) + (heart >= second ? .65 * Math.exp(-(u - .19) * 8) : 0);
    } else { beat = near(beat, 0, 6, dt); heart = .9; }
    const soft = calm();
    U.uLensPulse.value = weak > .01 ? weak * (.30 + .62 * beat * (.5 + .5 * soft)) : beat * .2;

    // air over fire, and his light in the ice on your side of it
    let heat = g.heat.v, fire = phase2 ? .45 : 0;
    if (phase2 && G.state === 'fight' && G.boss?.pos && G.player?.pos) {
      const d = Math.hypot(G.boss.pos.x - G.player.pos.x, G.boss.pos.z - G.player.pos.z);
      heat = Math.max(heat, .15 + .6 * smooth(10, 3, d)); fire = .45 + .55 * smooth(12, 3, d);
    }

    if (burning > 0) burning -= dt;
    g.burn.v = near(g.burn.v, burning > 0 && G.state !== 'title' ? 1 : 0, burning > 0 ? 7 : 5, dt); U.uLensBurn.value = g.burn.v < .004 ? 0 : g.burn.v;
    const fighting = G.state === 'fight' && !wake;                // in the fight the ice is thin and leaves the bars alone
    thick = near(thick, fighting ? .42 + .13 * smooth(.20, .03, hp) : 1, fighting ? 1.6 : 6, dt); U.uLensThick.value = thick;
    U.uLensHud.value = near(U.uLensHud.value, fighting ? 1 : 0, 2.5, dt);
    U.uLensInk.value.x = g.ink.v; U.uLensInk.value.y = g.paper.v;
    U.uLensFire.value = Math.max(near(U.uLensFire.value, fire, 3, dt), Math.min(1, s.hurt.v * 1.5));   // blood in the ice: warm, never mauve
    U.uLensFrost.value = frost;
    U.uLensHurt.value.w = s.hurt.v * (.6 + .4 * soft);
    U.uLensDrain.value = clamp(Math.max(g.drain.v, s.drain.v));
    U.uLensReach.value = U.uLensDrain.value > .002 && G.boss?.pos ? G.camera.position.distanceTo(G.boss.pos) + 4.5 : 0;
    U.uLensPunch.value = s.punch.v * soft;
    U.uLensWarm.value = s.warm.v; U.uLensSteam.value = s.steam.v;
    U.uLensHeat.value = heat; U.uLensSack.value = g.sack.v;
    U.uLensDark.value = clamp(1 - (1 - g.dark.v) * (1 - s.dark.v * soft));
    U.uLensWarn.value.w = s.warn.v * (.88 + .12 * Math.sin(G.rtime * 26)); U.uLensEdge.value.w = s.edge.v; U.uLensFlash.value.w = s.flash.v;
    for (const r of ripples) {
      if (!r.on) { r.u.w = 0; continue; }
      r.t += dt; const u = r.t / r.dur; if (u >= 1) { r.on = false; r.u.w = 0; continue; }
      if (r.world) { project(r.p); r.u.x = uv.x; r.u.y = uv.y; } else { r.u.x = r.x; r.u.y = r.y; }
      r.u.z = r.reach * (1 - (1 - u) * (1 - u)); r.u.w = r.w * (1 - u) * (1 - u) * smooth(0, .08, u);
    }

    // running drops: they cling, let go, race, cling again
    for (const d of drops) {
      if (!d.on) continue;
      if (d.go > 0) { d.go -= dt; if (d.kind === WET.BLOOD_DROP) glass?.add(d.kind, d.x, d.y, d.r, .8, 0, 0, .5); continue; }
      d.life -= dt; if (d.life <= 0 || d.y < -.05) { d.on = false; continue; }
      if (Math.random() < dt * 5) d.vy = Math.random() < .35 ? rnd(.02, .05) : rnd(.10, .34) * (.4 + d.r * 90);
      d.y -= d.vy * dt; d.x += Math.sin(d.y * 60 + d.r * 900) * dt * .012;
      glass?.add(d.kind, d.x, d.y, d.r * clamp(d.life * 2), .95, 0, clamp(d.vy * 3, 0, .8), .5);
    }

    // the renderer's own lens
    const f = G.render?.fx || G.post?.fx;
    if (f) {
      f.chroma = clamp(s.chroma.v * soft); f.radial = clamp(s.radial.v); f.vignette = clamp(Math.max(g.vig.v, s.vig.v)); f.blurX = clamp(s.blur.v);
      if (radialAt === 'world' && s.radial.v > 0) { project(radialPos); f.radialCx = uv.x; f.radialCy = uv.y; }
      else if (radialAt === 'uv') { f.radialCx = radialUv.x; f.radialCy = radialUv.y; }
      else { f.radialCx = .5; f.radialCy = .5; }
    }
  }

  return {
    async init() {
      await bakeFrost();
      glass = new WetGlass(480, 270);
      try { tally = new Tally(); tally.draw(1, 0); } catch { tally = null; }
      if (G.renderer) { glass.add(WET.DROP, .5, 2, .01, 0); glass.render(G.renderer, .016); glass.clear(); }   // shaders ready before the fight
    },
    late() {
      const dt = G.paused ? 0 : Math.min(G.rdt || 0, .05);
      step(dt);
      if (glass && G.renderer && dt > 0) glass.render(G.renderer, dt, thaw > 0 || phase2 ? 2.2 : 1);
      const u = U;
      u.uLensOn.value = u.uLensFrost.value > .001 || u.uLensWet.value > 0 || u.uLensPulse.value > .002 || u.uLensHurt.value.w > .002 || u.uLensRippleA.value.w > .002 || u.uLensRippleB.value.w > .002
        || u.uLensDrain.value > .002 || u.uLensPunch.value > .002 || u.uLensWarm.value > .002 || u.uLensSteam.value > .002 || u.uLensHeat.value > .002 || u.uLensSack.value > .002 || u.uLensDark.value > .002
        || u.uLensInk.value.x > .001 || u.uLensBurn.value > .002 || u.uLensWarn.value.w > .002 || u.uLensEdge.value.w > .002 || u.uLensFlash.value.w > .002 ? 1 : 0;
    },
    reset() {
      const cold = G.state === 'dead';                            // you were frozen solid a moment ago: come to
      clear();
      if (cold) {
        deaths = Math.max(1, (G.attempt || 2) - 1); wake = .0001; frost = .86;
        s.steam.hit(.45, .9); s.dark.hit(.85, .35, .03); G.bus.emit('fx:tally', { n: deaths });
      }
    },
    state(now, prev) {
      if (now === 'title') { clear(); frost = .20; }
      if (prev === 'title') { thaw = 2; s.steam.hit(.4, 1.4); }
    },
    sack(p, sec = 0) { g.sack.to(clamp(p), sec); }, dark(p, sec = 0) { g.dark.to(clamp(p), sec); }, drain(p, sec = 0) { g.drain.to(clamp(p), sec); }, heat(p, sec = 0) { g.heat.to(clamp(p), sec); },
    vignette(p, sec = 0) { g.vig.to(clamp(p), sec); },
    frost(p, sec = 0) { if (p == null) { frostHeld = false; return; } if (!frostHeld) { frostHeld = true; g.frost.set(frost); } g.frost.to(clamp(p), sec); },
    flash, edge, ripple, splash, clear,
    punch(p, sec = .2) { s.punch.hit(clamp(p), sec, .04); }, chroma(p, sec = .3) { s.chroma.hit(clamp(p), sec); },
    radial(p, sec = .3, at = null) { centre(at); s.radial.hit(clamp(p), sec); },
    warm(p, sec = 1) { s.warm.hit(clamp(p), sec); },
    uniforms: U,
    get glass() { return glass; },
  };
}
