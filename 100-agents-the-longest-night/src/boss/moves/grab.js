// INTO THE SACK. He holds the sack open for you and fetches you with the crook. It cannot be blocked, only dodged.
// If he gets you: up to his face, into the dark (src/fx/sackworld.js). In there a needle sews your sin into the cloth;
// every press of a button cuts a real rip. Out before the word is finished: the sack is torn for the rest of the night,
// he reels and is wide open. Too slow: once over his shoulder, once on the ground.
import * as THREE from 'three';
import { G } from '../../core/game.js';
import { TUNING } from '../../tuning.js';

// need: strength of all cuts together (1 a cut, 2 on the worn seam, 3 in his eye). limit: seconds until the word is sewn, per phase.
// burst*: what the escape does to him, as a share of his life and of his stance. quick: faster than this = it hurts his stance more.
const N = { catchDmg: 8, slamDmg: 30, need: 8, limit: [5.0, 4.4], gap: 0.17, burstDmg: 0.03, burstPoise: 0.35, quick: 2.3, quickPoise: 0.75, eyePoise: 0.35, ...TUNING.grab };
const V3 = THREE.Vector3, UP = new V3(0, 1, 0);
const S = { on: false, stage: '', t: 0, taken: 0, power: 0, cool: 0, tremor: 0, eye: false, wired: false, first: true, leap: null, through: false, fell: false };
const a = new V3(), b = new V3(), feet = new V3(), look = new V3(), pos = new V3(), from = new V3(), to = new V3();
const spot = { x: 0, y: 0, z: 0, yaw: 0 };

const WORD = { panicroll: 'PANIC', healface: 'THIRSTY', backhug: 'SNEAK', runaway: 'COWARD', greed: 'GREEDY', rollleft: 'RESTLESS', rollright: 'RESTLESS', rollback: 'RESTLESS', turtle: 'HIDING', frontguard: 'CLINGING', mash: 'FRANTIC', grabbed: 'CAUGHT' };
const world = () => G.sackworld;
const play = (name, o) => { try { G.audio?.play?.(name, o); } catch { /* no sound yet */ } };
const dry = (name, gain = 1, rate = 1) => play(name, { gain, rate, bus: 'ui', send: 0 });      // inside the sack: right at your ear, past the muffler
const fx = (o) => { const f = G.render?.fx; if (f) Object.assign(f, o); };

/** a point in his own space: x = his left, z = ahead of him */
function at(x, y, z, out) {
  const B = G.boss, s = Math.sin(B.yaw), c = Math.cos(B.yaw);
  return out.set(B.pos.x + x * c + z * s, y, B.pos.z - x * s + z * c);
}
/** the inside of the crook, in the world */
function crook(out) {
  const w = G.boss.rig?.weapon?.('R', 2.55);
  if (w && Number.isFinite(w[0])) return out.set(w[0], w[1], w[2]);
  return out.copy(G.boss.crozier?.tip || at(-0.2, 3.3, 2, out));
}
const sackAt = (out) => (G.boss.sack?.pos ? out.copy(G.boss.sack.pos) : at(0.8, 1.6, 1.4, out));

function sin() {
  const list = G.list?.entries?.() || []; let best = null;
  for (const e of list) if (!e.good && !e.struck && WORD[e.key] && e.key !== 'grabbed' && (!best || e.count > best.count)) best = e;
  return best;
}
async function say(key, delay = 0) {
  try {
    const T = await import('../../text.js'); const l = T.line?.(key, { phase: G.boss?.phase || 1, attempt: G.attempt, n: S.taken });
    if (l?.text) G.after(Math.max(0.01, delay), () => { if (S.on || S.leap) G.bus.emit('boss:say', { ...l, key }); });
  } catch { /* silent then */ }
}
function show(on) { const g = G.player?.group; if (g) g.visible = on; if (G.player) G.player.hidden = !on; if (G.cape) G.cape.hidden = !on; }
function hold(fn) { G.player?.hold?.(() => { const p = fn(); spot.x = p.x; spot.y = p.y; spot.z = p.z; spot.yaw = Math.atan2(G.boss.pos.x - p.x, G.boss.pos.z - p.z); return spot; }); }

let tag = null;
async function button(on) {
  try {
    if (!on) { if (tag) tag.style.opacity = '0'; return; }
    if (!tag) {
      const { layer } = await import('../../ui/ui.js'); if (tag) return; tag = document.createElement('div');
      tag.style.cssText = 'position:absolute;left:50%;bottom:6%;transform:translateX(-50%);display:flex;gap:.7em;align-items:center;font:600 34px var(--font-caps,serif);letter-spacing:.08em;color:#f0dcb4;text-shadow:0 2px 10px #000,0 0 26px #000;opacity:0;transition:opacity .15s;pointer-events:none;white-space:nowrap';
      tag.innerHTML = '<span style="display:inline-block;font-size:1.5em"><k-glyph action="attack"></k-glyph></span><span>Cut your way out</span>'; layer('prompts').append(tag);
    }
    if (S.stage === 'in') tag.style.opacity = '1';
  } catch { /* the prompt is a courtesy */ }
}
function jump() { tag?.firstChild?.animate?.([{ transform: 'scale(.78)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], { duration: 170 }); }

function wire() {
  if (S.wired) return; S.wired = true;
  G.bus.on('player:struggle', () => press());
  G.bus.on('reset', () => { S.taken = 0; S.fell = false; stop(true); show(true); if (G.boss) { G.boss.inSack = false; G.boss.sackTorn = 0; } });
  G.bus.on('player:death', () => { if (S.on) stop(false, true); });
  G.bus.on('state', (e) => {
    if (e?.now === 'title' && S.on) stop(true);
    if (e?.now === 'won' && (S.on || S.leap)) {                  // the cut that got you out was his last wound: the scene that begins now finds you on your feet in front of him
      const p = G.player; stop(true); at(-0.3, 0, 3.4, to); if (p.state === 'grabbed') p.teleport?.(to.x, to.z, Math.atan2(G.boss.pos.x - to.x, G.boss.pos.z - to.z));
    }
  });
  if (world()) world().tick = tick;
}

/** Everything back the way it was, whatever happened. */
function stop(hard, dead) {
  const was = S.on || S.leap; S.on = false; S.stage = ''; S.leap = null;
  world()?.exit?.(); G.sack?.setOpen?.(0); G.boss.inSack = false; button(false);
  if (!was) return;
  if (dead) { const p = G.player; sackAt(a); p.pos.set(a.x, 0, a.z); } else show(true);          // the dead stay in the sack
  fx({ dark: 0, radial: 0, flash: 0 }); G.screenfx?.sack?.(0, hard ? 0.01 : 0.25); G.cam?.endCine?.(hard ? 0 : dead ? 0.01 : 0.4); G.audio?.muffle?.(0, 0.2);
}

// ------------------------------------------------------------------------------------------ in the dark
function press() {
  if (S.stage === 'take') { S.early = Math.min(3, (S.early || 0) + 1); play('player.sack.struggle', { gain: 0.8 }); return; }
  const w = world(); if (S.stage !== 'in' || S.cool > 0 || !w?.active || S.t < 0.25) return;
  // a heavy press is one deep stab: as much as two cuts, for as long as two cuts. A dodge throws you against the cloth
  const I = G.input, m = I?.move || { x: 0, y: 0 }, deep = (I?.sincePress?.('heavy') ?? 1) < 0.12, r = w.slash(m.x || 0, m.y || 0, deep);
  if ((I?.sincePress?.('dodge') ?? 1) < 0.12) { w.jolt(0.45); w.squeeze(0.7); dry('sackThud', 0.35, 1.1); }
  S.cool = deep ? N.gap * 2.1 : N.gap; S.power += r.power; w.sewn -= 0.035 * r.power;            // the thread snaps, he has to pick it up again
  jump();
  dry(deep ? 'swingHeavy' : 'swingLight', 0.45, 1.05); dry('hitSack', 0.55 + 0.15 * r.power, 0.92 + Math.random() * 0.2); dry('sack.rip', 0.5 + 0.25 * r.power, 1.15 - 0.12 * r.power + Math.random() * 0.1);
  G.input?.rumble?.(0.25 + 0.2 * r.power, 0.5, 90); G.sack?.struggle?.(0.6 + 0.2 * r.power);
  if (r.eye) { S.eye = true; w.jolt(1); dry('hitCrit', 0.9); G.hitstop?.(0.09); G.bus.emit('boss:say', { text: 'Agh! ', voice: 'pain', dur: 0.8, key: 'eye' }); }
  G.bus.emit('sack:cut', { power: S.power, need: N.need, seam: r.seam, eye: r.eye });
  if (S.power >= N.need) escape();
}

function escape() {
  button(false); S.stage = 'burst'; S.quick = S.t < N.quick; S.t = 0; world().burst();
  dry('sack.rip', 1.2, 0.8); play('sackSpit', { gain: 1.2 }); G.input?.rumble?.('perfect'); G.slowmo?.(0.45, 0.22);
}

/** You tore it earlier tonight: in at the top, out at the bottom. He has to look twice. */
function through() {
  const p = G.player; S.fell = true; S.on = false; S.stage = ''; G.boss.inSack = false; show(true);
  sackAt(from); from.y = Math.max(0.5, from.y - 1.3); at(0.3, 0, 3.9, to); const r = Math.hypot(to.x, to.z), max = (G.ARENA_R || 24) - 1.6; if (r > max) { to.x *= max / r; to.z *= max / r; }
  S.leap = { t: 0, from: from.clone(), to: to.clone(), yaw: Math.atan2(to.x - from.x, to.z - from.z), low: true };
  p.hold(() => spot); p.anim?.play?.('sack_leap', { fade: 0.04, from: 0.12 }); play('sackSpit', { pos: from }); G.sack?.setOpen?.(0); G.sack?.spit?.();
  G.breakables?.debris?.('coal', S.leap.from, { n: 7, power: 2.5, spread: 0.7 }); G.breakables?.debris?.('gold', S.leap.from, { n: 3, power: 2.5, spread: 0.7 }); G.fx?.burst?.('snow', S.leap.from, { n: 16, speed: 3 });
  G.list?.note?.('escaped'); G.bus.emit('sack:through', { pos: S.leap.from }); G.boss.start('grab_fell');
}

const MINE = new Set(['grab', 'grab_take', 'grab_in', 'grab_slam', 'grab_burst', 'grab_fell']);
/** A column fell on him, the second half began, he is dead: nobody stays in a sack that nobody holds. */
function cutOff() {
  const p = G.player, held = p.hp > 0 && p.state === 'grabbed'; sackAt(from); from.y = Math.max(0.6, from.y - 1);
  stop(false); if (!held) return;
  at(-0.4, 0, 3.8, to); const r = Math.hypot(to.x, to.z), max = (G.ARENA_R || 24) - 1.6; if (r > max) { to.x *= max / r; to.z *= max / r; }
  if (G.state !== 'fight') { p.teleport?.(to.x, to.z, Math.atan2(G.boss.pos.x - to.x, G.boss.pos.z - to.z)); return; }      // a scene has begun: it finds him on his feet
  S.leap = { t: 0, from: from.clone(), to: to.clone(), yaw: Math.atan2(to.x - from.x, to.z - from.z), low: true };
  p.hold(() => spot); p.anim?.play?.('sack_leap', { fade: 0.04, from: 0.12 }); play('sackSpit', { pos: from }); G.sack?.spit?.();
}

/** Runs every sim step while he has you, no matter what his own move is doing. */
function tick(dt) {
  if (S.cool > 0) S.cool -= dt;
  const p = G.player; if (!p) return;
  if (S.on && p.state === 'grabbed') p.stateT = Math.min(p.stateT, 1);      // S.on decides how long, nobody else
  if (S.on && S.stage !== 'burst') { S.lost = MINE.has(G.boss?.move?.id) && G.state === 'fight' ? 0 : (S.lost || 0) + dt; if (S.lost > 0.05) { S.lost = 0; cutOff(); } }
  if (S.stage === 'burst') {
    S.t += dt;
    if (S.t > 0.13) {                                                        // out, over his arm, down in front of him
      world().exit(); G.audio?.muffle?.(0, 0.15); G.screenfx?.sack?.(0, 0.01); fx({ flash: 0.55, dark: 0 }); show(true);
      sackAt(from); from.y = Math.max(1.0, from.y - 0.9); at(-0.5, 0, 5.0, to); const r = Math.hypot(to.x, to.z), max = (G.ARENA_R || 24) - 1.6; if (r > max) { to.x *= max / r; to.z *= max / r; }
      S.leap = { t: 0, from: from.clone(), to: to.clone(), yaw: Math.atan2(to.x - from.x, to.z - from.z) }; S.on = false; S.stage = ''; G.boss.inSack = false;
      p.hold(() => spot); p.anim?.play?.('sack_leap', { fade: 0.02 });
      G.boss.sackTorn = Math.max(G.boss.sackTorn || 0, 1); G.sack?.setTorn?.(1); G.sack?.setOpen?.(0); G.sack?.spit?.(); G.bus.emit('sack:torn', { by: 'escape', pos: from.clone() });
      G.breakables?.debris?.('coal', S.leap.from, { n: 9, power: 6, spread: 0.9 }); G.breakables?.debris?.('wood', S.leap.from, { n: 7, power: 6, spread: 0.9 }); G.breakables?.debris?.('gold', S.leap.from, { n: 5, power: 6, spread: 0.9 });
      for (const k of ['gift', 'splinter', 'snow']) G.fx?.burst?.(k, S.leap.from, { n: k === 'snow' ? 40 : 22, speed: 7, size: 1.1, dir: UP });
      G.cam?.shake?.(0.55, 0.5); G.slowmo?.(0.32, 0.30); G.list?.note?.('escaped'); say('grabEscape', 1.1);
      G.boss.start('grab_burst'); const poise = ((S.quick ? N.quickPoise : N.burstPoise) + (S.eye ? N.eyePoise : 0)) * (G.boss.poiseMax || 100);
      G.combat?.hitBoss?.({ id: 'sack_escape', dmg: N.burstDmg * (G.boss.maxHp || 1750) * (S.eye ? 1.5 : 1), poise, heavy: true, pos: S.leap.from });
      G.bus.emit('sack:escape', { quick: S.quick, eye: S.eye, taken: S.taken });
    }
  }
  if (S.leap) {
    const L = S.leap, D = 0.62; L.t += dt; const u = Math.min(1, L.t / D);
    spot.x = L.from.x + (L.to.x - L.from.x) * u; spot.z = L.from.z + (L.to.z - L.from.z) * u; spot.y = Math.max(0, L.from.y * (1 - u) + 4 * (L.low ? 0.35 : 1.5) * u * (1 - u)); spot.yaw = L.yaw + Math.PI * Math.min(1, u * 1.15);
    if (L.t < 0.75) { if (L.low) at(3.0, 1.15, 7.0, pos); else at(1.9, 0.75, 8.2, pos); look.set(spot.x, spot.y + 1.1, spot.z).lerp(G.boss.headPoint || L.from, 0.42); G.cam?.setCine?.({ pos, look, fov: 47, roll: 0.03 }); }
    if (u >= 1 && !L.down) { L.down = true; G.snow?.stamp?.(spot.x, spot.z, 0.8, 0.14); G.fx?.burst?.('snow', a.set(spot.x, 0.1, spot.z), { n: 26, speed: 4 }); G.cam?.shake?.(0.22, 0.2); G.input?.rumble?.('heavy'); play('player.land', { pos: a }); }
    if (L.t > 0.78) { S.leap = null; const yaw = Math.atan2(G.boss.pos.x - spot.x, G.boss.pos.z - spot.z); if (p.hp > 0) p.teleport?.(spot.x, spot.z, yaw); G.cam?.endCine?.(0.45); }
    if (G.render?.fx && !L.low) G.render.fx.flash = Math.max(0, 0.55 - L.t * 2.4);
  }
}

// ------------------------------------------------------------------------------------------ the film of it
function filmTake(t, len) {
  const k = Math.min(1, t / 0.5), e = k * k * (3 - 2 * k);
  if (t < len - 0.42) {
    at(2.12 - 0.16 * t, 2.60 + e * 1.0, 4.30 - e * 0.55, pos); look.copy(G.boss.headPoint || at(0, 3.8, 0.4, look)).lerp(crook(a), 0.30); look.y -= 0.10;
    G.cam?.setCine?.({ pos, look, fov: 52 - e * 9, roll: 0.05 * e, weight: e });
  }
  else { crook(a); at(0.15, 4.3, 2.9, pos); sackAt(look).lerp(a, 0.35); G.cam?.setCine?.({ pos, look, fov: 50, roll: 0.06 }); }
}

function filmSlam(t) {
  const k = Math.min(1, t / 0.9), d = Math.max(0, Math.min(1, (t - 0.8) / 0.15));
  at(5.0 - k * 0.8, 1.0 + 0.4 * k, 6.4 - k * 0.6, pos); at(0.3, 2.5 - 1.0 * d, 1.5, look); G.cam?.setCine?.({ pos, look, fov: 46, roll: -0.04 });
}

const never = { phase: [1, 2], range: [0, 0], arc: 0, weight: 0, cooldown: 999 };

export default [
  {
    id: 'grab', name: 'Into the Sack', clip: 'grab', dur: 3.2, windup: 1.04,
    hits: [{ t0: 1.02, t1: 1.22, shape: { k: 'box', off: [-0.15, 0, 2.95], hx: 0.72, hz: 1.45, h: 2.2, tied: true }, dmg: N.catchDmg, posture: 0, weight: 'grab', parry: false, block: false, dodge: 'side' }],
    root: [{ t0: 0.84, t1: 1.10, fwd: (c) => Math.max(0.2, Math.min(2.4, c.dist - 2.9)) }, { t0: 2.0, t1: 2.5, fwd: -0.3 }],
    track: [{ t0: 0, t1: 0.80, rate: 200 }],
    start: { phase: [1, 2], range: [1.9, 5.6], arc: 55, weight: 0.8, cooldown: 24, when: () => !G.crozier?.broken && !S.fell },   // no crook, no catch. And he does not make the same fool of himself twice
    tags: ['grab', 'slow'],
    on: {
      start() { wire(); play('tellRed'); G.sack?.setFear?.(1); },
      update(c, t, dt) {
        // the mouth of the sack turns to you: the bag lies back along his arm
        if (t < 1.25) G.sack?.drive?.(at(1.22, 1.86, 0.05, a), 0.9 * Math.max(0, Math.min(1, (t - 0.25) / 0.3)) * Math.max(0, Math.min(1, (1.25 - t) / 0.2))); else if (t - dt < 1.25) G.sack?.drive?.(null, 0);
        G.sack?.setOpen?.(t < 0.25 ? 0 : t < 1.5 ? Math.min(1, (t - 0.25) / 0.3) : Math.max(0, 1 - (t - 2.7) / 0.3));
        if (t >= 0.84 && t - dt < 0.84) play('crozierHook', { pos: G.boss.pos });
        if (t >= 1.06 && t - dt < 1.06) { at(-0.3, 0.1, 3.4, a); G.fx?.burst?.('snow', a, { n: 24, speed: 5, size: 1 }); G.snow?.stamp?.(a.x, a.z, 0.7, 0.10); }
        if (G.player?.state === 'grabbed' && G.player.hp > 0 && c.landed) c.boss.start('grab_take');
      },
      end() { G.sack?.drive?.(null, 0); G.sack?.setFear?.(0.3); if (!S.on) G.sack?.setOpen?.(0); },
    },
  },
  {
    id: 'grab_take', name: 'Into the Sack', clip: 'grab_take', dur: 9, windup: 9, hits: [], start: never, tags: [],
    on: {
      start(c) {
        wire(); S.on = true; S.stage = 'take'; S.t = 0; S.early = 0; S.taken++; S.len = 2.26; S.leap = null; S.said = false; S.through = G.boss.sackTorn >= 0.99 && !S.fell && !G.boss.only; G.boss.inSack = true;      // (whoever repeats this move in practice wants to be inside)
        if (!S.first) { S.len = 1.52; c.boss.play('grab_take2', { fade: 0.05 }); }                  // he need not introduce himself twice
        S.first = false; play('grabCatch', { pos: G.player.pos }); G.cam?.shake?.(0.4, 0.3);
        hold(() => { crook(feet); feet.y = Math.max(0, feet.y - 1.52); return feet; });
        if (S.len > 2) say('grab', 0.55); G.list?.note?.('grabbed');
      },
      update(c, t, dt) {
        S.t += dt; filmTake(S.t, S.len); G.sack?.setOpen?.(Math.min(1, Math.max(0, (S.t - S.len + 0.7) / 0.35)));
        const drop = S.t - (S.len - 0.12);
        if (drop > 0) { const k = Math.min(1, drop / 0.2); hold(() => { crook(a); sackAt(b); b.y += 0.5; a.y -= 1.52; return feet.lerpVectors(a, b, k * k); }); }
        if (S.through) { if (S.t > S.len + 0.02) through(); return; }
        if (S.t > S.len - 0.20 && !S.said) { S.said = true; if (G.screenfx?.sack) G.screenfx.sack(1, 0.26); }
        if (!G.screenfx?.sack) fx({ dark: Math.min(1, Math.max(0, (S.t - S.len + 0.10) / 0.16)) });
        if (S.t > S.len + 0.10) c.boss.start('grab_in');
      },
    },
  },
  {
    id: 'grab_in', name: 'Into the Sack', clip: 'grab_hold', dur: 30, windup: 30, hits: [], start: never, tags: [],
    on: {
      start() {
        const s = sin(); S.stage = 'in'; S.t = 0; S.power = Math.min(2, (S.early || 0) * 0.7); S.eye = false; S.tremor = 1.35; S.cool = 0.1; S.beat = 0.25; S.stitch = 0; show(false);
        G.sack?.swallow?.(); G.audio?.muffle?.(1, 0.1); play('player.sack.struggle'); hold(() => sackAt(feet).setY(Math.max(0, feet.y - 0.9)));
        world()?.enter?.({ deaths: Math.max(0, (G.attempt || 1) - 1), word: s ? WORD[s.key] : 'NAUGHTY' }); G.cam?.endCine?.(0); G.screenfx?.sack?.(0, 0.22); fx({ dark: 0 });
        button(true);
      },
      update(c, t, dt) {
        if (S.stage !== 'in') return; S.t += dt; const w = world(), lim = N.limit[G.boss.phase >= 2 ? 1 : 0];
        if (!w) { c.boss.start('grab_slam'); return; }
        w.sewn += dt / lim;
        if ((S.tremor -= dt) <= 0) { S.tremor = 1.25 + Math.random() * 0.5; w.jolt(0.55); w.squeeze(1); dry('sackThud', 0.4); dry('player.sack.struggle', 0.8); G.input?.rumble?.(0.6, 0.3, 160); if (Math.random() < 0.6) G.bus.emit('boss:say', { text: 'Ho. Ho. Ho.', voice: 'laugh', dur: 1.2, key: 'laugh' }); }
        // your heart runs faster the further the needle gets, and you hear every pull of the thread
        const k = w.sewn; if ((S.beat -= dt) <= 0) { S.beat = 0.92 - 0.50 * k; dry('player.heart.lub', 0.7 + 0.5 * k); G.after(0.15, () => { if (S.stage === 'in') dry('player.heart.dub', 0.6 + 0.4 * k); }); }
        const st = Math.floor(k * 16); if (st > S.stitch) dry('player.cloth', 0.30 + 0.25 * k, 1.45 + Math.random() * 0.25); S.stitch = st;
        if (w.sewn >= 1) c.boss.start('grab_slam');
      },
    },
  },
  {
    id: 'grab_slam', name: 'Into the Sack', clip: 'grab_slam', dur: 3.2, windup: 0.93, hits: [], start: never, tags: [],
    root: [{ t0: 0.78, t1: 0.93, fwd: 0.5 }],
    on: {
      start() { S.stage = 'slam'; world()?.exit?.(); filmSlam(0); G.audio?.muffle?.(0, 0.1); fx({ dark: 0 }); button(false); play('sackSwing', { pos: G.boss.pos }); hold(() => sackAt(feet).setY(Math.max(0, feet.y - 0.9))); },
      update(c, t, dt) {
        const hit = (x) => t >= x && t - dt < x;
        if (t > 0.42 && t < 1.12) {                                                    // over the top in one arc, down exactly on the beat
          const k = Math.max(0, Math.min(1, (t - 0.76) / 0.17)), f = -1.25 + 3.30 * k * k * (1.6 - 0.6 * k), r = 2.2 + 0.9 * k, y = 3.5 - 1.25 * k;
          G.sack?.drive?.(at(0.62 - 0.3 * k, Math.max(0.72, y + r * Math.cos(f)), 0.1 + r * Math.sin(f), b), Math.min(1, (t - 0.42) / 0.25));
        } else if (hit(1.12)) G.sack?.drive?.(null, 0);
        if (t < 2.05 && S.on) filmSlam(t);
        if (hit(0.93)) {
          sackAt(a).setY(0.05); G.bus.emit('impact', { pos: a.clone(), r: 4, power: 1, kind: 'sack' }); G.fx?.burst?.('snow', a, { n: 60, speed: 9, size: 1.5 }); G.fx?.ring?.(a, 4.5, 0.5); G.snow?.stamp?.(a.x, a.z, 1.4, 0.24); play('sackThud', { pos: a, gain: 1.2 });
          const r = G.combat?.hitPlayer?.({ id: 'grab_slam', dmg: N.slamDmg, weight: 'grab', deflectable: false, blockable: false, pos: a });
          if (r === 'dead' || G.player.hp <= 0) return;
          hold(() => sackAt(feet).setY(Math.max(0, feet.y - 0.9)));
        }
        if (hit(2.02) && S.on && G.player.hp > 0) {                                    // out with you
          show(true); at(0.1, 0, 1, a).sub(G.boss.pos).setY(0).normalize(); G.player.release?.({ x: a.x * 8.5, y: 5, z: a.z * 8.5 }); play('sackSpit', { pos: G.boss.pos }); G.sack?.setOpen?.(1); G.sack?.spit?.();
          S.on = false; S.stage = ''; G.boss.inSack = false; G.cam?.endCine?.(0.5); G.bus.emit('sack:thrown', {});
        }
        if (hit(2.6)) G.sack?.setOpen?.(0);
      },
      end() { G.sack?.drive?.(null, 0); },                                             // cut short? tick() sees that nobody holds you any more
    },
  },
  {
    id: 'grab_fell', name: 'Into the Sack', clip: 'grab_fell', dur: 3.1, windup: 0, hits: [], start: never, tags: [], open: [0, 3.1],
    on: {
      update(c, t, dt) {
        const hit = (x) => t >= x && t - dt < x;
        if (hit(0.95) || hit(1.13)) play('sackBells', { pos: G.boss.pos, gain: 0.7 });
        if (hit(1.75)) G.bus.emit('boss:say', { text: 'Hm.', voice: 'calm', dur: 1.1, key: 'hm' });
      },
    },
  },
  { id: 'grab_burst', name: 'Into the Sack', clip: 'grab_burst', dur: 3.0, windup: 0, hits: [], start: never, tags: [], root: [{ t0: 0.02, t1: 0.7, fwd: -1.5 }], open: [0, 3.0], on: {} },
];
