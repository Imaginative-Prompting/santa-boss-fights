// @module key=kill order=880
// HE DIES. The last blow, his knees in the snow, what he says, what he leaves behind, and the morning after.
//
// Beats go out on the bus, seconds of real time after the last hit (everything else listens to them):
//   0.0 kill:start | 2.6 kill:knees | 3.4 kill:face | 5.4 kill:gift | 7.1 kill:last | 7.6 kill:letgo | 10.0 kill:hat | 10.4 kill:dawn | 14.6 won:show
// 'dawn' {k 0..1} every frame while the sun comes up. Skipping goes straight to kill:dawn + won:show.
import * as THREE from 'three';
import { Cinematic, ease } from './kit.js';
import { createDissolve } from './dissolve.js';
import { createRelics } from './relics.js';
import { createSkip, createBars } from './skip.js';
import { groundHeight } from '../world/terrain.js';

const T = { cut: 0.95, knees: 2.62, face: 3.4, lineA: 3.55, bow: 4.78, gift: 5.4, lineB: 5.6, last: 7.2, lineC: 7.25, letgo: 7.6, hat: 10.0, dawn: 10.4 };
const GONE = 2.55;            // seconds he takes to come apart
const SHOW = 4.2;             // seconds of sunrise before the word NICE
const RISE = 6.5;             // seconds from first light to full sun
const SUN = new THREE.Vector3(0.93, 0, -0.36).normalize(), UP = new THREE.Vector3(0, 1, 0);
const ROOM = 9;               // he is moved this close to the middle at the first cut, so no column stands in a shot
const NEAR = 3.05;            // metres between the two of them

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export default function create(G) {
  const V = () => new THREE.Vector3();
  const self = { active: false, t: 0, phase: 'off', beats: T };
  const melt = createDissolve({ count: 2800 });
  G.scene.add(melt.object);
  const relics = createRelics(G);
  G.scene.add(relics.object);
  const skip = createSkip(G, { after: 1.3, hold: 0.65 });
  const bars = createBars(G);

  // ---------- the stage: d = from him to the knight, r = the side the camera lives on ----------
  const S = { b: V(), p: V(), m: V(), d: new THREE.Vector3(0, 0, 1), r: new THREE.Vector3(1, 0, 0), s: 1, lines: [] };
  const A = { head: V(), hand: V(), chest: V() }, raw = { head: V(), hand: V(), chest: V() };
  const tmp = V(), tmp2 = V(), q = new THREE.Quaternion();
  let late = 4, standing = null, face = null, plantT = -1, meltT = -1, dawnT = -1, shown = false, hatAt = -1, giftAt = -1, beat = 0, waited = 0;

  const setAxes = (dx, dz, side) => { const l = Math.hypot(dx, dz) || 1; S.s = side; S.d.set(dx / l, 0, dz / l); S.r.set(S.d.z * side, 0, -S.d.x * side); };
  // metres along the line between them (from `base`), to the side, and height
  const spot = (out, base, along, side, y) => out.set(base.x + S.d.x * along + S.r.x * side, y, base.z + S.d.z * along + S.r.z * side);
  const near = (out, ref, along, side, up) => spot(out, ref, along, side, ref.y + up);

  function joint(name, out, x, y, z) {
    try {
      const o = G.bossBody?.bones?.[name] || G.boss?.bones?.[name];
      if (o?.isObject3D) { o.getWorldPosition(out); if (Number.isFinite(out.x + out.y + out.z)) return out; }
    } catch { /* the rest pose will do */ }
    return spot(out, S.b, z, x, y);
  }
  const turn = (name, out) => {
    const o = G.bossBody?.bones?.[name] || G.boss?.bones?.[name];
    return o?.isObject3D ? o.getWorldQuaternion(out) : null;
  };
  function read(k) {
    const down = smooth(1.1, T.knees, self.t);
    joint('head', raw.head, 0, 3.75 - 1.25 * down, 0.15); joint('chest', raw.chest, 0, 2.95 - 1.2 * down, 0.05);
    joint('handL', raw.hand, -0.5, 2.1 - 0.95 * down, 0.4 + 0.8 * down);
    A.head.lerp(raw.head, k); A.chest.lerp(raw.chest, k); A.hand.lerp(raw.hand, k);
  }

  // ---------- the camera ----------
  const P = Array.from({ length: 4 }, V);
  const L = (a, b, u) => a + (b - a) * u;
  const WIDE = 7.4, lens = (deg) => 2 * Math.atan(Math.tan(deg * Math.PI / 360) / S.k) * 180 / Math.PI;
  const shots = [
    // the blow, from the side of his staff: everything hangs in the air
    // (measured with notes/s89/frame-blow.mjs: hat, both heads and the ground stay in the picture)
    { dur: T.cut, ease: 'out', hand: 0.3, fov: [45, 42], roll: [0.05, 0.015],
      pos: (c, u) => spot(P[0], S.m, L(1.5, 0.9, u), L(WIDE, 6.6, u) * S.k, L(1.2, 0.95, u)),
      look: (c, u) => spot(P[1], S.m, -0.25, 0, L(2.15, 2.35, u)) },
    // over your shoulder: a tower comes down until you can look it in the eye
    { dur: T.face - T.cut, ease: 'inOut', hand: 0.9, fov: [47, 40], enter: () => read(1),
      pos: (c, u) => spot(P[0], S.p, L(1.75, 1.35, u), L(1.0, 0.8, u), L(1.05, 1.5, u)),
      look: () => near(P[1], A.head, 0.2, 0.1, -0.42) },
    // his face
    { dur: T.gift - T.face, ease: 'out', hand: 0.55, fov: [31, 26], enter: () => read(1), dof: { strength: 0.65 },
      pos: (c, u) => near(P[0], A.head, L(2.35, 2.0, u), L(0.75, 0.55, u), L(-0.12, 0.0, u)),
      look: () => near(P[1], A.head, 0.1, 0.12, 0.02) },
    // what he had with him all night
    { dur: T.last - T.gift, ease: 'inOut', hand: 0.5, fov: [36, 30], enter: () => read(1),
      dof: { strength: 0.6, focus: () => G.camera.position.distanceTo(A.hand) },
      pos: (c, u) => near(P[0], A.hand, L(1.95, 1.6, u), L(1.15, 0.95, u), L(0.4, 0.3, u)),
      look: (c, u) => near(P[1], A.hand, -0.25, 0.05, L(0.12, 0.26, u)) },
    // and his own name, said to the one who is still standing: from where the knight looks up at him
    { dur: T.letgo - T.last, ease: 'inOut', hand: 0.45, fov: [38, 34], enter: () => read(1),
      dof: { strength: 0.5, focus: () => G.camera.position.distanceTo(A.head) },
      pos: (c, u) => spot(P[0], S.b, L(2.42, 2.28, u), 0.1 * S.s, L(1.08, 1.16, u)),
      look: () => near(P[1], A.head, 0.05, 0, -0.1) },
    // both of them, and he lets go
    { dur: T.dawn - T.letgo, ease: 'inOut', hand: 0.6, fov: [40, 47], enter: () => read(1),
      dof: { strength: 0.1, focus: () => G.camera.position.distanceTo(tmp2.copy(S.b).addScaledVector(S.d, 1.2).setY(1.3)) },
      pos: (c, u) => spot(P[0], S.b, L(2.5, 2.0, u), L(5.6, 6.1, u), L(0.95, 1.55, u)),
      look: (c, u) => spot(P[1], S.b, L(1.35, 1.1, u), 0, L(1.35, 3.1, u * u)) },
  ];
  const cine = new Cinematic({ name: 'kill', shots, handback: 0.05, skippable: true });

  // The morning. One endless shot: low behind the knight, up and back, then only breathing.
  const morning = new Cinematic({ name: 'morning', handback: 0.4, shots: [
    { dur: 3600, ease: 'linear', hand: 0.35, fov: 44,
      pos: (c, u, t) => {
        const k = ease.soft(clamp(t / 6.2, 0, 1)), slow = Math.sin(t * 0.045) * smooth(6, 14, t);
        return spot(P[0], S.p, L(2.1, 6.2, k) + slow * 0.4, L(0.95, 1.6, k) + slow * 1.2, L(0.8, 1.75, k) + Math.sin(t * 0.031) * 0.1 * smooth(6, 14, t));
      },
      look: (c, u, t) => {
        const k = ease.soft(clamp(t / 6.2, 0, 1));
        return spot(P[1], S.p, -14, L(0.6, 1.25, k), L(3.8, 2.6, k));
      } },
  ] });

  // ---------- small helpers ----------
  const emit = (name, pos, extra) => G.bus.emit(name, { pos: (pos || S.b).clone(), ...extra });
  function clip(name, o) {
    try { if (G.boss?.playClip) G.boss.playClip(name, o); else G.boss?.rig?.play?.(name, o); } catch (e) { G.report?.('cine/kill:clip', e); }
  }
  // the knight's own part in it: win_watch while he dies, win_dawn when the sun comes up
  function hero(name, sec) {
    try { G.player?.busy?.(name, sec); } catch (e) { G.report?.('cine/kill:hero', e); }
  }
  function put(who, x, z, yaw) {
    if (!who) return;
    try {
      if (who.teleport) who.teleport(x, z, yaw);
      else { who.pos.x = x; who.pos.z = z; who.yaw = yaw; }
    } catch (e) { G.report?.('cine/kill:put', e); }
  }
  let text = null;
  import('../text.js').then((m) => { text = m; }).catch(() => {});
  const FALLBACK = ['There. That is all of them. All but one.', 'I had this with me. All night.', 'The last name is mine.'];
  function words() {
    S.lines.length = 0;
    try {
      const entries = typeof G.list?.entries === 'function' ? G.list.entries() : G.list?.entries || [];
      for (const l of text?.scene?.('last', { entries, attempt: G.attempt }) || []) S.lines.push(l);
    } catch (e) { G.report?.('cine/kill:words', e); }
    FALLBACK.forEach((t, i) => { if (!S.lines[i]?.text) S.lines[i] = { text: t, voice: 'frail', dur: 2 }; });
    for (const l of S.lines) { try { G.voice?.prepare?.(l.text, 'frail'); } catch { /* spoken a little late, then */ } }
  }
  const hatless = () => !!G.bossHat?.off;       // a good riposte may have taken it off him long ago
  const say = (i) => { const l = S.lines[i]; if (l) G.bus.emit('boss:say', { key: l.key, text: l.text, voice: 'frail', dur: l.dur || 2 }); };
  // An old man is not hurried: the clock slows down so that the next beat comes just after he has finished speaking.
  // After his last word there is a moment of silence.
  let tempo = 1, breath = 0;
  function pace(rdt) {
    const left = Math.min(G.voice?.remaining || 0, 6);
    if (waited > 9 || self.t < T.lineA || self.t >= T.letgo) return 1;      // never longer than nine seconds in all
    const next = self.t < T.lineB ? T.lineB : self.t < T.lineC ? T.lineC : T.letgo;
    if (left > 0.05) { breath = next === T.letgo ? 0.85 : 0.22; return (tempo = clamp((next - self.t) / (left + breath), 0.05, 1)); }
    if (breath > 0) { breath -= rdt; return tempo; }
    return 1;
  }
  // and the knight, who answers what he does, waits with it
  function slow(k) { const a = G.player?.anim; if (a?.clipName === 'win_watch') a.rate = k; }

  // ---------- the crozier stays standing where he let go of it ----------
  const ground = (x, z) => { try { const h = groundHeight(x, z); return Number.isFinite(h) ? h : 0.12; } catch { return 0.12; } };
  const UPRIGHT = new THREE.Quaternion(), from = { p: V(), q: new THREE.Quaternion() }, to = V();
  // plants it at (x, z), hook towards `yaw`, and remembers both poses so that it can swing from the hand into the snow
  function plantAt(x, z, yaw, lean, leanYaw) {
    const c = G.crozier?.object;
    if (!c || !G.crozier.plant) return false;
    c.updateWorldMatrix(true, false); c.matrixWorld.decompose(from.p, from.q, tmp2);
    G.crozier.plant({ x, z, y: ground(x, z), yaw, lean, leanYaw, depth: 0.42 });
    standing = c; to.copy(c.position); UPRIGHT.copy(c.quaternion);
    return true;
  }
  function letGoOfCrozier() {
    const c = G.crozier?.object;
    if (!c || standing) return;
    // straight down from the fist, but clear of where his knees will land
    c.getWorldPosition(tmp); tmp.sub(S.b).setY(0);
    const l = Math.max(tmp.length(), 0.01), k = Math.max(l, 1.55) / l;
    if (plantAt(S.b.x + tmp.x * k, S.b.z + tmp.z * k, Math.atan2(S.d.x, S.d.z), 0.055, Math.atan2(-S.d.x, -S.d.z))) { plantT = 0; stepCrozier(0); }
  }
  function stepCrozier(dt) {
    if (!standing || plantT < 0 || plantT > 5) return;
    const was = plantT; plantT += dt;
    const k = smooth(0, 0.42, plantT);
    standing.position.lerpVectors(from.p, to, k);
    // it rings like a struck post
    q.setFromAxisAngle(tmp2.copy(S.r), 0.16 * k * Math.exp(-2.6 * plantT) * Math.cos(plantT * 11)).multiply(UPRIGHT);
    standing.quaternion.slerpQuaternions(from.q, q, k);
    if (was < 0.36 && plantT >= 0.36) {
      G.audio?.play?.('crozierPlant', { pos: to });
      G.fx?.burst?.('snow', tmp.set(to.x, 0.2, to.z), { n: 26, speed: 2.6, dir: UP });
    }
  }
  function returnCrozier() { if (standing) { try { G.crozier?.hold?.(); } catch { /* its own reset does it */ } } standing = null; plantT = -1; }

  // ---------- the beats ----------
  function start() {
    if (self.active || G.state !== 'won') return;          // a blow that lands after the knight has fallen does not count
    self.active = true; self.t = 0; self.phase = 'kill'; beat = 0; waited = breath = 0; tempo = 1; shown = false; meltT = dawnT = hatAt = giftAt = -1;
    const b = G.boss?.pos || tmp.set(0, 0, 0), p = G.player?.pos || tmp2.set(0, 0, 4);
    S.b.set(b.x, 0, b.z); S.p.set(p.x, 0, p.z);
    let dx = p.x - b.x, dz = p.z - b.z;
    if (Math.hypot(dx, dz) < 0.4) { const y = G.boss?.yaw || 0; dx = Math.sin(y); dz = Math.cos(y); }
    // the last blow must be seen: from the side of his staff, never the side of the sack. Close to the ring
    // the camera comes nearer; only where there is no room at all does it change sides.
    const mx = (b.x + p.x) / 2, mz = (b.z + p.z) / 2, yaw = G.boss?.yaw ?? Math.atan2(dx, dz);
    let side = dx * Math.sin(yaw) + dz * Math.cos(yaw) >= 0 ? -1 : 1;
    const l = Math.hypot(dx, dz) || 1, out = (s, m) => Math.hypot(mx + (dz / l) * s * m, mz - (dx / l) * s * m);
    S.k = 1;
    while (S.k > 0.7 && out(side, WIDE * S.k) > 23.5) S.k -= 0.04;
    if (out(side, WIDE * S.k) > 23.5 && out(-side, WIDE) < out(side, WIDE)) { side = -side; S.k = 1; }
    shots[0].fov[0] = lens(45); shots[0].fov[1] = lens(42);          // nearer, so wider: he keeps his size in the picture
    setAxes(dx, dz, side);
    S.m.copy(S.b).addScaledVector(S.d, Math.min(l * 0.5, 1.7));
    if (G.boss) { G.boss.hidden = false; if (G.boss.pos) G.boss.pos.y = 0; }      // he may have been smoke, or in the air
    words(); read(1);
    G.player?.setControl?.(false);
    G.slowmo?.(0.06, T.cut);
    G.input?.flush?.();
    // struck down while he was already on his knee: he tries once more to push himself up
    const rig = G.boss?.rig, was = rig?.clipName || '', low = /^(break_loop|riposte_)/.test(was) || (/^(break_fall|column_down)/.test(was) && (rig?.t || 0) > 0.45);
    clip(low && rig?.has?.('death_stagger_low') ? 'death_stagger_low' : 'death_stagger', { fade: 0.1, from: 0.05 });
    if (G.cineui?.bars) G.cineui.bars(true, 0.35); else bars.show(0.35);
    G.render?.setGrade?.(G.boss?.phase === 2 ? 'p2' : 'p1', 0.4);
    skip.start();
    cine.start(G);
    emit('kill:start', S.b);
  }

  const beats = [
    // hidden by the cut: both of them to the middle of the arena, face to face
    [T.cut, () => {
      const R = Math.hypot(S.b.x, S.b.z), k = R > ROOM ? ROOM / R : 1;
      S.b.x *= k; S.b.z *= k;
      S.p.copy(S.b).addScaledVector(S.d, NEAR);
      setAxes(S.d.x, S.d.z, -1);                        // he faces the knight now, whichever side the blow came from
      put(G.boss, S.b.x, S.b.z, Math.atan2(S.d.x, S.d.z));
      put(G.player, S.p.x, S.p.z, Math.atan2(-S.d.x, -S.d.z));
      hero('win_watch', 60);
      read(1);
      G.slowmo?.(0.55, 0.3);
    }],
    [1.9, letGoOfCrozier],
    [T.knees, () => {
      emit('kill:knees', S.b);
      G.bus.emit('impact', { pos: S.b.clone(), r: 3.2, power: 0.85, kind: 'body' });
      G.audio?.play?.('bossKnee', { pos: S.b });
      G.cam?.shake?.(0.55, 0.7);
    }],
    [T.face, () => {
      try { G.sack?.placeAt?.(S.b.x - S.d.x * 7 - S.r.x, S.b.z - S.d.z * 7 - S.r.z); } catch (e) { G.report?.('cine/kill:sack', e); }
      if (standing) { plantAt(S.b.x - S.d.x * 1.15 - S.d.z * 1.6, S.b.z - S.d.z * 1.15 + S.d.x * 1.6, Math.atan2(S.d.x, S.d.z), 0.05, Math.atan2(-S.d.x, -S.d.z)); plantT = 9; }      // never between him and the camera
      face = G.lights?.borrow?.('kill') || null;
      clip('death_kneel', { fade: 0.35, loop: true }); G.render?.setGrade?.('p1', 2.5); emit('kill:face', raw.head); }],
    [T.lineA, () => say(0)],
    [T.bow, () => clip('death_bow', { fade: 0.4 })],          // his palm is open 1.15 s into it
    [T.gift, () => { face = null; giftAt = 0; relics.gift.show(); emit('kill:gift', raw.hand); }],
    [T.lineB, () => say(1)],
    [T.last - 0.1, () => emit('kill:last', raw.head)],        // he lifts his head once more
    [T.lineC, () => say(2)],
    [T.letgo, () => {
      meltT = 0;
      relics.lay(S.b, Math.atan2(S.d.x, S.d.z));
      melt.begin(G.boss?.group, S.b, tmp.copy(SUN).addScaledVector(S.d, -0.3), GONE);
      relics.gift.drop(S.b, S.d, S.r);
      G.sky?.setPhase?.(1, 2.6); G.lights?.setPhase?.(1, 2.6);      // the red goes out of the night with him
      emit('kill:letgo', S.b);
    }],
    [T.hat - 0.75, () => { if (!hatless()) relics.hat.fall(raw.head); }],
    [T.hat, () => { if (!hatless()) emit('kill:hat', S.b); }],
  ];

  function hideBody() {
    melt.uniforms.uDisK.value = 1.001;
    if (G.boss) G.boss.hidden = true;
    if (G.boss?.group) G.boss.group.visible = false;
  }

  // The sun comes up in the east. The knight stands with his back to us, what is left lies before him.
  function sunrise(quick) {
    self.phase = 'dawn'; dawnT = 0;
    if (cine.playing) cine.stop();
    skip.stop();
    hideBody();
    const R = Math.hypot(S.b.x, S.b.z), k = R > 5 ? 5 / R : 1;
    S.b.x *= k; S.b.z *= k;
    setAxes(-SUN.x, -SUN.z, 1);                         // the camera stands to his right
    S.p.copy(S.b).addScaledVector(S.d, 2.7).addScaledVector(S.r, -0.55);
    put(G.boss, S.b.x, S.b.z, Math.atan2(S.d.x, S.d.z));
    if (G.boss) G.boss.hidden = true;
    put(G.player, S.p.x, S.p.z, Math.atan2(SUN.x, SUN.z));
    G.player?.setControl?.(false);
    hero('win_dawn', 3600);
    relics.lay(S.b, Math.atan2(S.d.x, S.d.z), true, hatless());
    try { G.sack?.place?.(S.b.x - S.d.x * 0.3 + S.r.x * 2.95, S.b.z - S.d.z * 0.3 + S.r.z * 2.95); } catch (e) { G.report?.('cine/kill:sack', e); }
    G.sky?.setPhase?.(1, 0.8); G.lights?.setPhase?.(1, 0.8);
    plantAt(S.b.x - S.d.x * 1.3 + S.r.x * 4.25, S.b.z - S.d.z * 1.3 + S.r.z * 4.25, Math.atan2(S.d.x, S.d.z) + 0.7, 0.07, Math.atan2(S.r.x, S.r.z));
    plantT = 9;
    morning.start(G); morning.update(1e-4, G);          // the new shot from this very frame on
    G.render?.setDof?.(false, 4, 0);
    emit('kill:dawn', S.b, { skipped: !!quick });
    try { G.tree?.setLit?.(0); G.tree?.release?.(); } catch (e) { G.report?.('cine/kill:tree', e); }
    G.render?.setGrade?.('victory', 2.5);
    if (quick) showWord(true);
  }
  function showWord(skipped) {
    if (shown) return;
    shown = true;
    if (G.cineui?.bars) G.cineui.bars(false, 1.2); else bars.hide(1.2);
    G.bus.emit('won:show', { skipped: !!skipped });
  }

  function clear() {
    if (cine.playing) cine.stop();
    if (morning.playing) morning.stop();
    skip.stop(); bars.hide(0.2);
    returnCrozier(); slow(1);
    if (face) { face.intensity = 0; G.lights?.release?.('kill'); face = null; }
    melt.reset(); relics.reset();
    const was = self.active;
    self.active = false; self.phase = 'off'; self.t = 0; meltT = dawnT = -1; shown = false;
    if (was) {
      G.bus.emit('dawn', { k: 0 });
      if (G.boss) { G.boss.hidden = false; if (G.boss.group) G.boss.group.visible = true; }
      G.player?.setControl?.(true);
    }
  }

  G.bus.on('boss:death', start);

  return Object.assign(self, {
    start, melt, relics,
    skip() { if (self.phase === 'kill') sunrise(true); },
    async init() {
      melt.patch(G.boss?.group);
      await relics.init();
    },
    update(dt) {
      // parts of him arrive late (eyes on the first frame, his second shape behind the letter): whatever is new by the time the fight begins, burns with him
      if (!self.active && G.state !== 'fight' && G.state !== 'transition') { if (late > 0) late--; melt.patch(G.boss?.group, late <= 0); }
      if (!self.active || G.paused) return;
      const rdt = Math.min(G.rdt || dt || 0, 0.1) * (G.speed ?? 1);
      const rate = self.phase === 'kill' ? pace(rdt) : 1;
      self.t += rdt * rate; waited += rdt * (1 - rate);
      const h = G.renderer?.domElement?.height || 1080;
      if (self.phase === 'kill') {
        if (skip.update(rdt)) { sunrise(true); return; }
        read(1 - Math.exp(-rdt * 9)); slow(rate);
        if (face) {
          near(face.position, A.head, 1.0, 0.6, -0.3);
          face.color?.setRGB?.(1, 0.72, 0.44); face.distance = 4; face.intensity = 1.7 * smooth(T.face, T.face + 0.5, self.t);
        }
        while (beat < beats.length && self.t >= beats[beat][0]) { const f = beats[beat++][1]; try { f(); } catch (e) { G.report?.('cine/kill:beat', e); } }
        if (self.t >= T.dawn) { sunrise(false); return; }
        cine.update(self.t - cine.t, G);
      } else if (self.phase === 'dawn') {
        dawnT += rdt;
        const k = smooth(0, RISE, dawnT);
        G.bus.emit('dawn', { k });
        try { G.tree?.setLit?.(smooth(0.6, 4.6, dawnT)); } catch { /* the tree is optional */ }
        morning.update(dawnT - morning.t, G);
        if (dawnT >= SHOW) showWord(false);
      }
      stepCrozier(rdt);
      if (giftAt >= 0 && meltT < 0) relics.gift.carry(joint('handL', tmp, -0.5, 1.15, 1.2), turn('handL', q), S.d);
      if (meltT >= 0) {
        meltT += rdt;
        melt.set(clamp(meltT / GONE, 0, 1), meltT, h);
        if (meltT > GONE && self.phase === 'kill') hideBody();
      }
      relics.update(rdt, G.rtime);
    },
    reset() { clear(); },
    state(now) { if (now !== 'won' && self.active) clear(); },
  });
}
