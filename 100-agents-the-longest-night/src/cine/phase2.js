// @module key=phase2 order=71
// PHASE CHANGE. He eats the coal that was meant for you, every light goes out, and he catches fire from the inside.
//
//   G.phase2.begin({full})   start it (boss calls this once when he falls to half health). full: true = the whole scene,
//                            false = the short version in live play; left out = whole scene the first time in a sitting, then short
//   G.phase2.active, .full, .t, .bossInvulnerable, .playerSafe, .done
//
// Everything runs off one table of beats in sim time. While he speaks the scene waits for him: between the coal and the bite,
// and again in the dark, the clock (beats, clip and camera together) runs slower, just enough for the sentence to end.
// Each beat is a bus event others listen to (tree, lamps, lights, music,
// eyes, antlers, fire): p2:start reach coal eat dark ignite antlers roar tree look end, payload {full, skipped, pos}.
import * as THREE from 'three';
import { Cinematic } from './kit.js';
import { createCoal } from './coal.js';
import * as LAYOUT from '../world/layout.js';

const FULL = [
  ['start', 0], ['say0', 0.95], ['cut', 1.2], ['reach', 1.2], ['coal', 2.4], ['eat', 4.6], ['dark', 5.3], ['say2', 5.6], ['ignite', 6.6],
  ['antlers', 7.6], ['roar', 7.9], ['tree', 8.3], ['card', 8.75], ['look', 10.4], ['end', 11.6],
];
const SHORT = [
  ['start', 0], ['say0', 0.25], ['reach', 0.4], ['coal', 0.7], ['eat', 1.0], ['dark', 1.1], ['ignite', 1.5],
  ['antlers', 1.9], ['roar', 1.9], ['tree', 2.3], ['look', 3.2], ['end', 3.6],
];
const SILENT = new Set(['cut', 'end', 'say0', 'say2', 'card']);   // cues of this file only, no bus event
const PALM = [0.03, -0.37, 0.05];     // where the coal lies, in the axes of his left hand (fingers down and out, palm in)
const SEEN = 'longest-night-p2';
const SKIP_AFTER = 1.4;     // people are mashing buttons when it starts: skipping needs a deliberate hold
const SKIP_HOLD = 0.7;

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export default function create(G) {
  const V = () => new THREE.Vector3();
  const TREE = LAYOUT.TREE || { x: 0, z: -34, h: 26 };

  // ---------- state ----------
  const self = {
    active: false, full: false, done: false, kneeling: false, t: 0, real: 0, bossInvulnerable: false, playerSafe: false,
    begin, skip, beats: { full: FULL, short: SHORT },
  };
  let beats = FULL, next = 0, skipped = false, camT = 0, hold = 0, wave = null;
  let light = null, glow = 0;

  // ---------- the coal ----------
  const coal = createCoal({ radius: 0.2 });
  coal.object.visible = false;
  G.scene.add(coal.object);
  let coalOn = false, coalT = 0, coalHeat = 0.35;

  // ---------- where his body is (smoothed, so the camera breathes with him instead of shaking with him) ----------
  const A = { head: V(), chest: V(), handL: V(), base: V(), yaw: 0 };
  const raw = { head: V(), chest: V(), handL: V(), mouth: V() };
  const REST = { head: [0, 3.75, 0.15], chest: [0, 2.95, 0.1], handL: [1.7, 2.1, 0.1] };
  const q = new THREE.Quaternion(), tmp = V(), tmp2 = V();

  function joint(name, out) {
    const b = G.boss;
    try {
      const r = b?.rig?.bone?.(name);
      if (r) {
        if (r.isObject3D) return r.getWorldPosition(out);
        if (r.p) return out.set(r.p[0], r.p[1], r.p[2]);
      }
      const o = b?.bones?.[name] || b?.rig?.bones?.[name];
      if (o?.isObject3D) return o.getWorldPosition(out);
    } catch { /* fall through to the rest pose */ }
    return local(REST[name], out);
  }
  // metres in his own axes (x = his left, z = his front) -> world
  function local(o, out) {
    const b = G.boss, yaw = b?.yaw || 0, s = Math.sin(yaw), c = Math.cos(yaw);
    const px = b?.pos?.x || 0, py = b?.pos?.y || 0, pz = b?.pos?.z || 0;
    return out.set(px + o[0] * c + o[2] * s, py + o[1], pz - o[0] * s + o[2] * c);
  }
  function offset(v, x, y, z, out) {
    const yaw = G.boss?.yaw || 0, s = Math.sin(yaw), c = Math.cos(yaw);
    return out.set(v.x + x * c + z * s, v.y + y, v.z - x * s + z * c);
  }
  function mouth(out) {
    try {
      const r = G.boss?.rig?.bone?.('head');
      if (r?.q) {
        q.set(r.q[0], r.q[1], r.q[2], r.q[3]);
        return out.set(0, 0.08, 0.5).applyQuaternion(q).add(tmp2.set(r.p[0], r.p[1], r.p[2]));
      }
    } catch { /* rest pose below */ }
    return offset(joint('head', out), 0, 0.05, 0.45, out);
  }
  function readBody(k) {
    joint('head', raw.head); joint('chest', raw.chest); joint('handL', raw.handL); mouth(raw.mouth);
    A.head.lerp(raw.head, k); A.chest.lerp(raw.chest, k); A.handL.lerp(raw.handL, k);
  }

  // ---------- the camera, full version ----------
  // Every point is a function of his body, so the shots fit whatever pose he is really in.
  const pts = Array.from({ length: 8 }, V);
  const mix = (a, b, u, out) => out.lerpVectors(a, b, u);
  const near = (x0, y0, z0, x1, y1, z1, ref, i) => (ctx, u) =>
    offset(ref(), x0 + (x1 - x0) * u, y0 + (y1 - y0) * u, z0 + (z1 - z0) * u, pts[i]);
  const from = (x0, y0, z0, x1, y1, z1, i) => (ctx, u) => {
    TMP[0] = x0 + (x1 - x0) * u; TMP[1] = y0 + (y1 - y0) * u; TMP[2] = z0 + (z1 - z0) * u;
    return local(TMP, pts[i]);
  };
  const TMP = [0, 0, 0];
  const treeDir = V();
  let side = -1;                       // -1 = from his staff side
  let closeAt = 0;                     // when the coal shot went to his eyes
  function chooseSide() {
    const p = G.player?.pos, b = G.boss?.pos;
    side = -1;
    if (!p || !b) return;
    const yaw = G.boss.yaw || 0, dx = p.x - b.x, dz = p.z - b.z;
    const x = dx * Math.cos(yaw) - dz * Math.sin(yaw), z = dx * Math.sin(yaw) + dz * Math.cos(yaw);
    if (x < -0.5 && z > 0.8) side = 1;
  }
  function inRing(v) { const l = Math.hypot(v.x, v.z), m = 22.5; if (l > m) { v.x *= m / l; v.z *= m / l; } return v; }
  const shots = [
    // 0.0 the blow that brings him down: low, close to the snow, from his weapon side
    { dur: 1.2, blend: 0.32, ease: 'settle', hand: 1.2, fov: [46, 36], roll: [0, 0.025],
      pos: (c, u) => { TMP[0] = side * (3.6 - 0.9 * u); TMP[1] = 0.95 - 0.35 * u; TMP[2] = 5.6 - 1.1 * u; return inRing(local(TMP, pts[0])); },
      look: (c, u) => offset(mix(A.chest, A.head, 0.35, pts[1]), 0, -0.25, 0.2, pts[1]) },
    // 1.2 his hand goes into the sack; what he looks for already glows down there
    { dur: 1.2, ease: 'inOut', hand: 0.8, fov: [43, 40], enter: snap,
      pos: from(3.7, 2.15, 3.3, 3.2, 2.0, 2.9, 0),
      look: (c, u) => mix(A.handL, A.head, 0.55 + 0.13 * u, pts[1]), dof: { strength: 0.35 } },
    // 2.4 the coal, and the face it lights from below; when he tells the truth, a cut to his eyes over the glow
    { dur: 2.2, ease: 'linear', hand: 0.7, fov: [35, 30], enter() { snap(); COAL.fov = [35, 30]; closeAt = 0; },
      pos: (c, u) => {
        if (said >= 2 && !closeAt) { closeAt = self.t; COAL.fov = [23, 23]; snap(); }
        if (closeAt) { const k = smooth(closeAt, 4.6, self.t); return offset(A.head, -0.5 + 0.12 * k, -0.12 + 0.05 * k, 2.75 - 0.3 * k, pts[0]); }
        return offset(A.head, 0.55 - 0.3 * u, -0.15 + 0.12 * u, 3.05 - 0.45 * u, pts[0]);
      },
      look: (c, u) => (closeAt ? offset(mix(A.handL, A.head, 0.86, pts[1]), 0, 0.14, 0, pts[1]) : mix(A.handL, A.head, 0.5 + 0.3 * smooth(0.2, 0.7, u), pts[1])),
      dof: { strength: 0.7, focus: () => G.camera.position.distanceTo(mix(A.handL, A.head, closeAt ? 0.9 : smooth(2.9, 3.4, self.t), tmp)) } },
    // 4.6 he bites, and chews: close, a little from above, over the hand
    { dur: 0.7, ease: 'out', hand: 0.6, fov: [31, 27], enter: snap,
      pos: near(-0.42, 0.06, 2.05, -0.32, 0.04, 1.9, () => A.head, 0),
      look: (c, u) => offset(A.head, 0, 0.09, 0.2, pts[1]), dof: { strength: 0.6 } },
    // 5.3 behind you: every light in the world goes out, from the star down
    { dur: 1.3, ease: 'linear', hand: 1, fov: [43, 40],
      pos: (c, u) => behindPlayer(3.2 - 0.5 * u, 1.25, 1.65, pts[0]),
      look: (c, u) => { treeDir.set(TREE.x - 9, 14, TREE.z); return mix(local([0, 3, 0], tmp), treeDir, 0.4, pts[1]); } },
    // 6.6 the fire comes on inside him: from the snow, up into his face
    { dur: 0.85, ease: 'inOut', hand: 1.4, fov: [47, 41], enter: snap,
      pos: from(-0.5, 0.42, 3.2, -0.25, 0.36, 2.8, 0),
      look: (c, u) => mix(A.chest, A.head, 0.45 + 0.35 * u, pts[1]) },
    // 7.45 antlers: long lens from the snow. He whips forward, brow to the lens, head and antlers exactly in front of the
    // moon, which turns to blood on the roar
    { dur: 1.15, ease: 'out', hand: 1.1, fov: [23, 19.5], roll: [0.0, 0.025], enter: moonShot,
      pos: (c, u) => moonLine(9.7 - 0.7 * u, pts[0]),
      look: (c, u) => crown(pts[1]) },
    // 8.6 the roar throws the camera back; behind him the tree catches
    { dur: 1.8, ease: 'outExpo', hand: 3, fov: [50, 57], roll: [-0.04, 0.012], enter: wideAgain,
      pos: from(-2.3, 0.7, 6.2, -4.4, 1.15, 14.2, 0),
      look: (c, u) => { treeDir.set(TREE.x, 6, TREE.z); return mix(offset(A.head, 0, 0.6 - 2.6 * u, 0, tmp), treeDir, 0.1 + 0.1 * u, pts[1]); } },
    // 10.4 he lowers his head and finds you
    { dur: 1.2, ease: 'soft', hand: 1, fov: [38, 30], enter: snap,
      pos: (c, u) => behindPlayer(0.2 - 0.5 * u, 0.95, 1.72, pts[0]),
      look: (c, u) => offset(A.head, 0, 0.12, 0, pts[1]), dof: { strength: 0.35 } },
  ];
  const COAL = shots[2];
  const cine = new Cinematic({ name: 'phase2', shots, handback: 0.9, skippable: true });

  function snap() { readBody(1); }
  // On the line through his head and the moon, on the far side from it.
  const moon = V();
  function moonDir() {
    const m = G.sky?.moonDir;
    if (m) moon.set(m.x ?? m[0], m.y ?? m[1], m.z ?? m[2]); else moon.fromArray(LAYOUT.MOON_DISC || [-0.537, 0.365, -0.76]);
    return moon.normalize();
  }
  // For this one long-lens shot the building and the sack step out of the way.
  const hidden = [];
  function clearView(on) {
    if (on) {
      if (hidden.length) return;
      for (const o of G.scene.children) if (o.visible && (/^(cathedral|elf|elves|sack|props|bells|garland|column)/i.test(o.name || '') || o === G.sack?.mesh || o === G.sack?.object)) { hidden.push(o); o.visible = false; }
    } else { for (const o of hidden) o.visible = true; hidden.length = 0; }
  }
  let yawBack = null;
  function turn(yaw) { const b = G.boss?.pos; if (b) move(G.boss, b.x, b.z, yaw); }
  function moonShot() {
    const m = moonDir();                                   // his front: straight into the lens
    yawBack = G.boss?.yaw ?? 0;
    turn(Math.atan2(-m.x, -m.z) - 0.1);
    G.sky?.setMoonScale?.(1.5); clearView(true); snap();
  }
  function wideAgain() {
    if (yawBack !== null) { turn(yawBack); yawBack = null; }
    G.sky?.setMoonScale?.(1); clearView(false); snap();
  }
  // the middle of head and antlers
  function crown(out) { return offset(A.head, 0, 0.55, 0, out); }
  function moonLine(dist, out) {
    crown(out).addScaledVector(moonDir(), -dist);
    if (out.y < 0.45) out.y = 0.45;
    return out;
  }
  // a point `back` metres behind the player as seen from the boss, `side` metres to the right
  function behindPlayer(back, side, y, out) {
    const p = G.player?.pos, b = G.boss?.pos;
    const px = p?.x || 0, pz = p?.z ?? 8, bx = b?.x || 0, bz = b?.z || 0;
    let dx = px - bx, dz = pz - bz;
    const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    return out.set(px + dx * back + dz * side, y, pz + dz * back - dx * side);
  }

  // ---------- start, end, skip ----------
  function begin(o = {}) {
    if (self.active || (self.done && !o.force)) return false;
    if (!o.force && (G.state === 'dead' || G.state === 'won')) return false;   // the night is over already: no scene on top of its end
    let seen = false;
    try { seen = sessionStorage.getItem(SEEN) === '1'; } catch { /* private mode */ }
    self.full = typeof o.full === 'boolean' ? o.full : !seen;
    self.active = true; self.t = 0; self.real = 0; talkEnd = 0; said = 0; camT = 0; next = 0; skipped = false; hold = 0; wave = null;
    beats = self.full ? FULL : SHORT;
    self.bossInvulnerable = self.full;
    self.playerSafe = self.full;
    self.kneeling = !self.full;          // the one moment you may cut into him for nothing, if you dare
    readBody(1); chooseSide();
    if (self.full) {
      G.player?.setControl?.(false);
      G.setState?.('transition');
      cine.start(G);
      G.cineui?.bars?.(true, 0.5);
    }
    prepareLines();
    playClip();
    G.hitstop?.(0.16);
    run(0);
    return true;
  }
  function playClip() {
    // a blow that finds him on his knees already (a riposte, a column on his back) must not stand him up first
    const b = G.boss, r = b?.rig, was = r?.clipName || r?.name || '', base = self.full ? 'p2_full' : 'p2_short';
    const low = /^(break_loop|riposte_)/.test(was) || (/^(break_fall|column_down)/.test(was) && (r.t || 0) > 0.45);
    const name = low && r?.has?.(base + '_low') ? base + '_low' : base;
    try {
      if (b?.playClip) b.playClip(name, { fade: 0.14 });
      else b?.rig?.play?.(name, { fade: 0.14 });
    } catch (e) { G.report?.('cine/phase2:clip', e); }
  }
  function skip() {
    if (!self.active) return false;
    skipped = true;
    run(Infinity);
    return true;
  }
  function finish() {
    if (skipped && self.full) apart();
    self.active = false; self.done = true;
    self.bossInvulnerable = false; self.playerSafe = false; self.kneeling = false;
    dropCoal(); releaseLight();
    if (yawBack !== null) wideAgain(); else { G.sky?.setMoonScale?.(1); clearView(false); }
    if (cine.playing) cine.stop();
    prompt(-1);
    if (self.full) {
      G.cineui?.bars?.(false, 0.5);
      G.player?.setControl?.(true);
      G.input?.flush?.();
      if (G.state === 'transition') G.setState('fight');
      try { sessionStorage.setItem(SEEN, '1'); } catch { /* private mode */ }
    }
  }
  // skipped before the cut: he may be on top of you. Nobody starts phase 2 in his arms.
  function apart() {
    const p = G.player?.pos, b = G.boss?.pos;
    if (!p || !b) return;
    let dx = p.x - b.x, dz = p.z - b.z, l = Math.hypot(dx, dz);
    if (l >= 6) return;
    if (l < 0.1) { dx = -b.x; dz = -b.z; l = Math.hypot(dx, dz) || 1; }
    let x = b.x + dx / l * 6.5, z = b.z + dz / l * 6.5;
    if (Math.hypot(x, z) > 21) { const k = Math.hypot(b.x, b.z) || 1; x = b.x - b.x / k * 6.5; z = b.z - b.z / k * 6.5; }   // towards the middle
    move(G.player, x, z, Math.atan2(b.x - x, b.z - z));
  }
  // back to the very beginning, whatever was going on
  function clear() {
    if (cine.playing) { cine.def.handback = 0; cine.stop(); cine.def.handback = 0.9; }
    self.active = false; self.done = false; self.t = 0;
    self.bossInvulnerable = false; self.playerSafe = false; self.kneeling = false;
    next = 0; wave = null; hold = 0; breathIn = -1; yawBack = null;
    G.sky?.setMoonScale?.(1); clearView(false);
    dropCoal(); releaseLight(); prompt(-1);
  }

  // ---------- beats ----------
  const payload = { full: true, skipped: false, pos: V(), short: false };
  function fire(name) {
    payload.full = self.full; payload.short = !self.full; payload.skipped = skipped;
    const at = name === 'coal' || name === 'reach' ? raw.handL : name === 'ignite' ? raw.chest : name === 'eat' || name === 'look' ? raw.mouth : name === 'antlers' ? raw.head : null;
    if (at) payload.pos.copy(at); else local([0, 0, 0], payload.pos);
    G.bus.emit('p2:' + name, payload);
  }
  function run(upTo) {
    while (self.active && next < beats.length && beats[next][1] <= upTo + 1e-6) {
      const name = beats[next++][0];
      readBody(name === 'cut' ? 1 : 0);
      try { on[name]?.(); } catch (e) { G.report?.('cine/phase2:' + name, e); }
      if (!SILENT.has(name)) fire(name);
      if (name === 'end') { finish(); fire('end'); }
    }
  }

  const on = {
    start() {
      G.slowmo?.(self.full ? 0.45 : 0.6, self.full ? 0.5 : 0.25);
      G.cam?.shake?.(0.5, 0.5);
    },
    // hidden by the cut to the close-up: everyone to their mark, tree and cathedral straight behind him
    cut() {
      if (skipped) return;
      let dx = -TREE.x, dz = -TREE.z;
      const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const bx = -dx * 2, bz = -dz * 2, yaw = Math.atan2(dx, dz);
      move(G.boss, bx, bz, yaw);
      move(G.player, bx + dx * 7.6 + dz * 0.7, bz + dz * 7.6 - dx * 0.7, yaw + Math.PI);
      readBody(1);
    },
    reach() {
      light = light || G.lights?.borrow?.('p2') || null;
      G.sack?.setOpen?.(1);
    },
    coal() {
      G.bus.emit('wind:hush', { dur: self.full ? 2.8 : 0.4 });
      coalOn = true; coalT = 0; coalHeat = 0.35;
      coal.bite(0); coal.heat(0.35);
      coal.object.visible = true;
      light = light || G.lights?.borrow?.('p2') || null;
    },
    say0() { said = 1; speak(lines[0]); },
    say2() { said = 3; speak(lines[2]); },
    eat() {
      dropCoal();
      G.sack?.setOpen?.(0);
      if (skipped) return;
      if (self.full) G.fx?.burst?.('embers', raw.mouth, { n: 12, speed: 0.24, size: 0.36, dir: [0, -1, 0] });   // crumbs: the lens is an arm's length away
      else { G.fx?.burst?.('embers', raw.mouth, { n: 14, speed: 1.6, size: 0.7 }); G.fx?.burst?.('soot', raw.mouth, { n: 6, speed: 0.7 }); }
      G.cam?.shake?.(0.12, 0.15);
    },
    dark() { G.lights?.setWarm?.(0); const p = local([0, 0, 0], tmp); G.wind?.push?.(p.x, p.z, 1, 45); },
    ignite() {
      light = light || G.lights?.borrow?.('p2') || null;
      if (skipped) return;
      G.magic?.gather?.(() => raw.chest, self.full ? 1.0 : 0.4, { r: 5, kind: 'fire' });
      // whatever you do to him from here on, he no longer feels it
      self.bossInvulnerable = true; self.kneeling = false;
      shield();
    },
    antlers() {
      if (skipped) return;
      G.fx?.burst?.('splinter', raw.head, { n: 26, speed: 7, size: 0.8, dir: [0, 1, 0] });
      G.fx?.burst?.('embers', raw.head, { n: 60, speed: 6, dir: [0, 1, 0] });
      G.fx?.burst?.('blood', raw.head, { n: 14, speed: 4, dir: [0, 1, 0] });
      G.cam?.shake?.(self.full ? 0.3 : 0.5, 0.4);
    },
    roar() {
      G.bus.emit('boss:phase', { n: 2 });        // the boss sets his own phase and stance on this
      if (G.boss && G.boss.phase !== 2) { try { G.boss.phase = 2; } catch { /* read-only */ } }
      G.render?.setGrade?.('p2', skipped ? 0.2 : 0.8);
      const base = local([0, 0, 0], tmp).clone();
      if (!skipped) {
        breathIn = self.full ? 0.68 : 0;
        if (self.full) G.cam?.shake?.(0.1, 0.6); else blast();
        G.slowmo?.(self.full ? 0.6 : 0.5, 0.22);
      } else G.magic?.scorch?.(base, 4.2, 14);
      if (!self.full && !skipped) wave = { t: 0 };
    },
    tree() {
      G.tree?.ignite?.();
    },
    card() {
      if (self.full && !skipped) G.cineui?.card?.(text?.NAMES?.[2]?.name || 'Nicholas', text?.NAMES?.[2]?.epithet || 'Who Ate the Coal', 2.2, { tone: 'fire' });
    },
    look() { if (!skipped) say(self.full ? 'p2_look' : 'p2_look_short'); },
  };
  let breathIn = -1;
  // what the roar does to the ground around him: at once in the short version, together with the column of fire in the long one
  function blast() {
    const base = local([0, 0, 0], tmp).clone();
    if (!self.full) G.magic?.nova?.(base, { r: 6.5, dur: 0.45, kind: 'fire' });
    G.fx?.ring?.(base, self.full ? 16 : 6.5, self.full ? 0.9 : 0.45);
    G.fx?.burst?.('snow', base, { n: 90, speed: 11, size: 1.4, dir: [0, 0.35, 0] });
    G.bus.emit('impact', { pos: base, r: self.full ? 16 : 6.5, power: 1, kind: 'body' });
    if (self.full) G.cam?.shake?.(0.35, 0.9);
    G.magic?.scorch?.(base, 4.2, 14);
  }
  function breathe() { G.fire?.breath?.(() => raw.mouth, () => roarDir(), { dur: self.full ? 1.25 : 1.2, len: 13, spread: 0.22 }); }
  const up = V();
  function roarDir() {
    // his face decides where the fire goes; never level, so it always reads as a column
    up.copy(raw.mouth).sub(raw.head); up.y = Math.max(up.y, 0) + 0.9;
    return up.normalize();
  }
  function move(who, x, z, yaw) {
    if (!who) return;
    try {
      if (who.teleport) return void who.teleport(x, z, yaw);
      who.pos.x = x; who.pos.z = z; who.yaw = yaw; who.vel?.set?.(0, 0, 0);
    } catch (e) { G.report?.('cine/phase2:move', e); }
  }

  // ---------- the live shockwave of the short version ----------
  function shield() {
    if (self.full) return;
    G.magic?.telegraph?.(local([0, 0, 0], tmp).clone(), 6.5, 0.4, { kind: 'cracks' });
  }
  function stepWave() {
    // one ring, 0 -> 6.5 m in 0.45 s. Roll through it, or be further away.
    if (!wave) return;
    if (!wave.sent) {
      wave.sent = true;
      const c = local([0, 0, 0], V());
      G.combat?.attack?.({
        id: 'p2_burst', from: 'boss', dmg: 26, weight: 'heavy', knock: 'heavy', deflectable: false, dodge: 'roll',
        shape: { k: 'ring', c, r0: 0.5, r1: 6.5, speed: 13.5, w: 0.9, h: 0.9 },
      });
    }
    wave = null;
  }

  // ---------- words ----------
  // What the coal is for (as he reaches for it), the truth (as he holds it up), and, in the dark, the rest of it.
  let text = null, lines = [];
  import('../text.js').then((m) => { text = m; }).catch(() => {});
  const FALLBACK = {
    coal: [{ text: 'This coal was for you.', voice: 'stern', dur: 1.8 }, { text: 'I never gave it to one of them.', voice: 'calm', dur: 1.8 }, { text: 'I ate it.', voice: 'fire', dur: 1 }],
    p2_look: { text: 'Now. Your name.', voice: 'fire', dur: 1.3 },
    p2_look_short: { text: 'Again.', voice: 'fire', dur: 0.8 },
  };
  function prepareLines() {
    let l = null;
    try { l = text?.scene?.('coal', { worst: worstHabit(), first: self.full, attempt: G.attempt, phase: 2 }); } catch { l = null; }
    lines = l?.length ? l : FALLBACK.coal;
    if (self.full) for (const x of lines) try { G.voice?.prepare?.(x.text, x.voice, spoken(x) * 0.86); } catch { /* he will say it anyway */ }
  }
  // the habit he has counted most often in this fight, else the one he remembers; null = nothing to hold against you
  function worstHabit() {
    let best = null, n = 0;
    try {
      for (const e of G.list?.entries?.() || []) if (!e.good && !e.struck && (e.count || 0) >= n) { best = e.key; n = e.count || 0; }
    } catch { /* no list yet */ }
    return best || G.list?.memory?.worst || (G.list ? null : undefined);
  }
  let talkEnd = 0, said = 0;           // when he will have finished (self.real), how many of his lines have begun
  function spoken(l) {
    let d = 0;
    try { d = G.voice?.length?.(l.text, l.voice) || 0; } catch { d = 0; }
    return d || Math.max(l.dur || 0, 0.5 + l.text.length * 0.065);
  }
  const talkLeft = () => { const r = G.voice?.remaining; return Math.max(typeof r === 'number' ? r : 0, talkEnd - self.real, 0); };
  function speak(l) {
    if (!l?.text || skipped) return;
    const d = spoken(l) * 0.86;         // in a scene he may hurry a little
    G.bus.emit('boss:say', { ...l, dur: d, key: 'coal', cine: true });
    const r = G.voice?.remaining;
    talkEnd = self.real + (typeof r === 'number' && r > 0 ? 0 : d + 0.35);
  }
  // how fast the clock runs right now, 1 = normal
  function pace() {
    if (!self.full || skipped) return 1;
    if (self.t >= 2.45 && self.t < 4.5) {
      const need = talkLeft() + 0.2 + (said < 2 && lines[1] ? spoken(lines[1]) * 0.86 + 0.25 : 0);
      return Math.max(0.36, Math.min(1, (4.5 - self.t) / Math.max(0.05, need)));
    }
    if (said >= 3 && self.t >= 5.62 && self.t < 6.5) return Math.max(0.5, Math.min(1, (6.5 - self.t) / Math.max(0.05, talkLeft() + 0.1)));
    if (self.t >= 8.95 && self.t < 10.3) return 0.72;      // time to read his name before he looks at you
    return 1;
  }
  function say(key) {
    let l = null;
    try { l = text?.line?.(key, { phase: 2, attempt: G.attempt }); } catch { l = null; }
    speak(l?.text ? l : FALLBACK[key]);
  }

  // ---------- coal + borrowed light ----------
  function dropCoal() { coalOn = false; coal.object.visible = false; }
  function releaseLight() {
    if (light) { light.intensity = 0; G.lights?.release?.('p2'); }
    light = null; glow = 0;
  }

  // ---------- hold to skip ----------
  let el = null, ring = null, nudge = 0;
  function prompt(k) {
    if (k <= 0) { if (el) el.style.opacity = '0'; return; }
    if (!el) {
      if (typeof document === 'undefined') return;
      el = document.createElement('div');
      el.style.cssText = 'position:absolute;right:3.2vw;bottom:3.4vh;display:flex;align-items:center;gap:.7em;opacity:0;transition:opacity .25s;'
        + 'font:400 20px var(--f-caps,serif);letter-spacing:.08em;color:#d8c7a0;pointer-events:none;z-index:40';
      el.innerHTML = '<k-glyph action="interact"></k-glyph><span>hold to skip</span>'
        + '<span style="position:relative;width:92px;height:2px;background:rgba(216,199,160,.22)"><i style="position:absolute;inset:0;background:#c8923e;transform-origin:0 50%;transform:scaleX(0)"></i></span>';
      ring = el.querySelector('i');
      (G.uiRoot || document.body).appendChild(el);
    }
    el.style.opacity = '1';
    ring.style.transform = `scaleX(${clamp01(k)})`;
  }
  const SKIP_KEYS = ['interact', 'attack', 'dodge', 'heal'];
  function skipInput(dt) {
    if (!self.full || self.t < SKIP_AFTER) return;
    const inp = G.input;
    let down = false;
    try { for (const a of SKIP_KEYS) if (inp?.held?.(a)) down = true; } catch { down = false; }
    hold = down ? hold + dt : Math.max(0, hold - dt * 3);
    nudge = down ? 1.6 : Math.max(0, nudge - dt);
    prompt(nudge > 0 ? Math.max(0.001, hold / SKIP_HOLD) : 0);
    if (hold >= SKIP_HOLD) skip();
  }

  // ---------- module hooks ----------
  return Object.assign(self, {
    fixed(dt) {
      if (!self.active) return;
      const k = pace(), rig = G.boss?.rig;
      self.real += dt; self.t += dt * k;
      if (self.full && rig && 'rate' in rig && !skipped) rig.rate = k;
      if (self.full && said === 1 && self.t >= 2.7 && self.t < 4.4 && talkLeft() < 0.05) { said = 2; speak(lines[1]); }
      run(self.t);
      if (breathIn >= 0) { breathIn -= dt; if (breathIn < 0) { breathIn = -1; if (self.full) blast(); breathe(); } }
      if (wave) stepWave();
    },
    update(dt) {
      if (!self.active) return;
      readBody(1 - Math.exp(-dt * 7));
      if (self.full) {
        if (!G.paused) skipInput(G.rdt || dt);
        if (!self.active) return;
        // the picture follows the sim clock, smoothly
        camT += dt;
        camT += (self.t - camT) * 0.12;
        cine.update(Math.max(0, camT - cine.t), G);
      }
      if (coalOn) {
        coalT = self.t - beatT('coal');
        const life = self.full ? 2.2 : 0.3;
        coalHeat += (0.35 + 0.65 * smooth(0.25, 0.9, coalT / life) - coalHeat) * Math.min(1, dt * 6);
        coal.heat(coalHeat);
        coal.update(G.time);
        placeCoal();
        if (light) {
          light.color?.set?.(0xff8a3c);
          light.position.copy(coal.object.position).add(tmp.set(0, 0.12, 0));
          light.intensity = (1.1 + 2.3 * coalHeat) * (0.9 + 0.1 * Math.sin(G.time * 21) * Math.sin(G.time * 13.7));
          if ('distance' in light) light.distance = 6;
        }
      } else if (light) {
        const ig = beatT('ignite'), eat = beatT('eat'), flick = 0.88 + 0.12 * Math.sin(G.time * 27) * Math.sin(G.time * 16.1);
        light.color?.set?.(self.t < ig ? 0xff8a3c : 0xff6a1e);
        if (self.t < eat) {                    // down in the sack, before he finds it
          offset(raw.handL, 0, 0.3, 0.3, light.position);
          light.intensity = 3.4 * smooth(beatT('reach') + 0.1, beatT('coal') - 0.1, self.t) * flick;
          if ('distance' in light) light.distance = 5;
        } else if (self.t < ig) {              // between his teeth, then swallowed
          offset(raw.mouth, 0.06, -0.3, 0.62, light.position);
          light.intensity = 3.1 * (1 - smooth(eat + 0.4, beatT('dark') + 0.05, self.t)) * flick;
          if ('distance' in light) light.distance = 4;
        } else {                               // from the first glow in the belly to the blaze at the roar
          const t1 = beatT('roar');
          glow = smooth(ig, t1, self.t) * (1 - smooth(t1 + 0.3, t1 + 2.2, self.t));
          offset(raw.chest, 0, -0.5, 1.3, light.position);
          const stag = self.full ? smooth(7.4, 7.6, self.t) * (1 - smooth(8.56, 8.62, self.t)) : 0;   // black against the moon
          light.intensity = glow * 4 * (1 - 0.7 * stag) * flick;
          if ('distance' in light) light.distance = 12;
        }
      }
    },
    reset() { clear(); },
    state(now) {
      if (now === 'transition' && !self.active && !self.done) begin({ full: true });
      if ((now === 'title' || now === 'dead' || now === 'won') && self.active) clear();
    },
  });

  // hand joint -> along the fingers, then out of the palm
  function beatT(name) { for (const b of beats) if (b[0] === name) return b[1]; return 0; }
  function placeCoal() {
    // in the palm, a hand's width past the wrist
    const o = coal.object;
    try {
      const r = G.boss?.rig?.bone?.('handL');
      if (r?.q) {
        q.set(r.q[0], r.q[1], r.q[2], r.q[3]);
        o.position.set(PALM[0], PALM[1], PALM[2]).applyQuaternion(q).add(tmp2.set(r.p[0], r.p[1], r.p[2]));
        o.quaternion.copy(q);
        return;
      }
    } catch { /* below */ }
    o.position.copy(raw.handL);
  }
}
