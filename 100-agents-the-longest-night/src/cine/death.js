// @module key=deathCine order=85
// The player's death, filmed. The shot is picked by HOW you died, so the last thing you see is your own mistake:
//   cup     you were drinking        your flask runs out in the snow, he stands behind it
//   sword   you were swinging        your sword lands upright in front of the lens
//   back    you had turned away      low, in front of you; he comes up from behind
//   crush   a blow from above        straight down on the crater
//   launch  a sweep or a charge      the camera slides along with you and is left alone with you
//   blast   gifts, coal              up and away from the black star in the snow
//   burn    his fire                 your last embers rise, the camera follows them up to the moon
//   sack    the grab                 from inside: the drawstring closes over the sky, and you are not alone in there
//   fair    everything else          low two-shot, your lantern gutters
// Timeline in real seconds: the blow in slow motion (0 - BLOW), then the shot, which slowly comes to rest behind his handwriting.
// Bus: 'death:shot' {kind, shot, move} at the cut, 'death:hold' when the picture has come to rest.
import * as THREE from 'three';
import { applyCamera, releaseCamera, drift, ease, safely } from './kit.js';
import { MOON_DISC } from '../world/layout.js';
import { makeDeathProps } from './death_props.js';

const BLOW = 0.62;
const REST = 2.8;                 // after this long the picture only creeps; it is his handwriting that moves now
const R_MAX = 24.2;               // the camera stays inside the kerb
const X = -0.44, Y = -0.4;         // where the subject stands in the picture (-1..1): under the great word, left of his handwriting

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a + (b - a) * k;

export default function create(G) {
  const bus = G.bus;
  const B = new THREE.Vector3(), S = new THREE.Vector3();          // body, boss (smoothed)
  const P0 = new THREE.Vector3(), L0 = new THREE.Vector3();         // the camera as the fight left it
  const v = new THREE.Vector3(), w = new THREE.Vector3(), hitDir = new THREE.Vector3(0, 0, 1);
  const out = { pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: 45, roll: 0, weight: 1 };
  const last = { move: '', t: -9, during: '', weight: '', fire: false, heal: -9, attack: -9 };
  let on = false, T = 0, kind = 'fair', shot = 'fair', prevShot = '', stage = 0, fov0 = 50;
  let A = 0, side = 1, floor = 0, moves = null, props = null, fxT = 0, reach = 2, from = 0, lanternBase = -1, lamp = null;

  // ---------- what was the player doing? ----------
  bus.on('player:hurt', (e) => {
    last.move = e.moveId || G.boss?.move?.id || ''; last.t = G.time; last.during = e.during || ''; last.weight = e.weight || ''; last.fire = !!e.fire;
    if (e.dir) hitDir.set(e.dir.x || 0, 0, e.dir.z || 0);
  });
  bus.on('player:healstart', () => { last.heal = G.time; });
  bus.on('player:heal', () => { last.heal = -9; });
  bus.on('player:attack', () => { last.attack = G.time; last.heal = -9; });
  bus.on('player:roll', () => { last.heal = -9; last.attack = -9; });

  const moveData = (id) => (moves && (Array.isArray(moves) ? moves.find((m) => m.id === id) : moves[id])) || null;

  // Every reason that fits, the most telling one first.
  function reasons() {
    const id = String(last.move || '').toLowerCase(), data = moveData(last.move), t = G.time;
    const raw = data?.hits?.[0]?.shape, shape = (typeof raw === 'string' ? raw : raw?.k) || '', list = [];
    if (last.weight === 'grab' || /grab|stuff|swallow/.test(id)) return ['sack'];
    if ((last.during === 'heal' || t - last.heal < 1.2) && G.flask) list.push('cup');
    if ((/attack|light|heavy|charg|swing|riposte/i.test(last.during) || t - last.attack < 0.6) && props?.sword.ready) list.push('sword');
    const p = G.player, b = G.boss;
    if (p?.pos && b?.pos) {
      const toBoss = Math.atan2(b.pos.x - p.pos.x, b.pos.z - p.pos.z);
      if (Math.abs(wrap(toBoss - (p.yaw || 0))) > 1.9) list.push('back');
    }
    if (/slam|stomp|leap|chimney|drop|twelve|third|column/.test(id)) list.push('crush');
    if (/^pj_|gift|bomb|coal|shake|bauble/.test(id)) list.push('blast');
    if (last.fire || /breath|beard|read|fire|flame/.test(id)) list.push('burn');
    if (last.weight === 'launch' || /sweep|golf|spin|hook|back|shoulder|kick|gore|sleigh|whirl|triple|heave/.test(id)) list.push('launch');
    if (!list.length && /disc|circle|ring/.test(shape)) list.push('crush');
    list.push('fair');
    return list;
  }

  // ---------- where may the camera stand? ----------
  // Your frozen selves from earlier deaths and the snowmen, crates and presents: none of them may fill the lens.
  function inTheWay(x, z) {
    let c = 0; const lx = B.x - x, lz = B.z - z, l2 = lx * lx + lz * lz || 1;
    const test = (o, r) => {
      if (!o || o.dead || o.alive === false) return; const ox = o.x - x, oz = o.z - z; if (!(ox * ox + oz * oz < 30)) return;
      const k = clamp((ox * lx + oz * lz) / l2, 0, 1), d = Math.hypot(ox - lx * k, oz - lz * k);
      if (d < r && Math.hypot(o.x - B.x, o.z - B.z) > 0.35) c += 5 * (1 - d / r) + 2;
    };
    const f = G.frozen?.slots; if (Array.isArray(f)) for (const o of f) test(o, 0.8);
    const b = G.breakables?.props; if (Array.isArray(b)) for (const o of b) test(o, 0.35 + (o.r || 0.4));
    return c;
  }
  // Angle around the body (0 = +Z) as near as possible to the wish: inside the ring, clear of him, he not in between.
  function pickAngle(wish, dist, { clear = 2.3, moon = 0, head = null } = {}) {
    let best = wish, bestCost = 1e9;
    const moonA = Math.atan2(-MOON_DISC[0], -MOON_DISC[2]);       // from here the moon stands behind the body
    for (let i = 0; i < 25; i++) {
      const off = (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.26, a = wish + off;
      const x = B.x + Math.sin(a) * dist, z = B.z + Math.cos(a) * dist;
      let cost = Math.abs(off) + moon * (1 - Math.cos(a - moonA));
      const r = Math.hypot(x, z); if (r > R_MAX) cost += 20 + (r - R_MAX) * 10;
      const d = Math.hypot(x - S.x, z - S.z); if (d < clear) cost += 15 + (clear - d) * 10;
      const k = clamp(((S.x - x) * (B.x - x) + (S.z - z) * (B.z - z)) / (dist * dist), 0, 1);
      if (Math.hypot(x + (B.x - x) * k - S.x, z + (B.z - z) * k - S.z) < 1.0) cost += 8;
      cost += inTheWay(x, z);
      if (head !== null) cost += 4 * Math.max(0, Math.cos(a - head) - 0.6);      // he falls that way: his hood would fill the lens
      if (cost < bestCost) { bestCost = cost; best = a; }
    }
    return best;
  }
  const ground = (x, z) => G.snow?.heightAt?.(x, z) || 0;
  // never under the drifts, wherever the shot has put us,
  const lift = () => {
    const p = out.pos, r = Math.hypot(p.x, p.z);
    if (r > R_MAX && shot !== 'sack') { p.x *= R_MAX / r; p.z *= R_MAX / r; }         // nor outside the kerb, where candles and fences stand in the way
    const g = ground(p.x, p.z) + 0.16; if (p.y < g) p.y = g;
  };
  const around = (a, d, y) => out.pos.set(B.x + Math.sin(a) * d, floor + y, B.z + Math.cos(a) * d);

  // Aim so that something low (the body) stands at (x, y) of the picture and his head still fits under the upper edge.
  function fitTwo(lx, ly, lz, hx, hy, hz, { min = 30, max = 60, x = X, y = Y, top = 0.94 } = {}) {
    lift(); const p = out.pos, e1 = Math.atan2(ly - p.y, Math.hypot(lx - p.x, lz - p.z)), e2 = Math.atan2(hy - p.y, Math.hypot(hx - p.x, hz - p.z));
    frame(lx, ly, lz, x, y, clamp(THREE.MathUtils.radToDeg((e2 - e1) * 2 / (top - y)), min, max));
  }
  function aim(yaw, pitch) {
    const c = Math.cos(pitch) * 10;
    out.look.set(out.pos.x + Math.sin(yaw) * c, out.pos.y + Math.sin(pitch) * 10, out.pos.z + Math.cos(yaw) * c);
  }
  // One subject at a given place of the picture (nx: -1 left .. 1 right, ny: -1 bottom .. 1 top), exact at any steepness.
  function frame(x, y, z, nx, ny, fov) {
    lift(); const p = out.pos, dx = x - p.x, dy = y - p.y, dz = z - p.z, tv = Math.tan(THREE.MathUtils.degToRad(fov) / 2), th = tv * (G.camera.aspect || 1.78);
    let yaw = Math.atan2(dx, dz), pitch = Math.atan2(dy, Math.hypot(dx, dz));
    for (let i = 0; i < 6; i++) {
      const sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(pitch), cp = Math.cos(pitch);
      const f = Math.max(0.05, dx * sy * cp + dy * sp + dz * cy * cp), r = dz * sy - dx * cy, u = dy * cp - (dx * sy + dz * cy) * sp;
      yaw -= clamp((r / f / th - nx) * th / Math.max(0.25, cp), -0.5, 0.5) * 0.85;
      pitch = clamp(pitch + (u / f / tv - ny) * tv * 0.85, -1.5, 1.5);
    }
    aim(yaw, pitch); out.fov = fov;
  }
  const render = () => G.render || G.post;
  function focus(dist, strength) { render()?.setDof?.(strength > 0, Math.max(0.2, dist), strength); }
  // One borrowed light, close to the ground on the lens side, so that what matters is not a black shape. null = give it back.
  function key(x, y, z, color, power) {
    if (x === null) { if (lamp) { lamp = null; G.lights?.release?.('death'); } return; }
    if (!lamp) { lamp = G.lights?.borrow?.('death') || null; if (!lamp) return; lamp.distance = 7; lamp.decay = 2; }
    lamp.position.set(x, y, z); lamp.color.set(color); lamp.intensity = power;
  }

  // Your lantern lies between the two of you: it lights him from below and makes a dark shape of you.
  function between(power, t) {
    const dx = S.x - B.x, dz = S.z - B.z, d = Math.max(0.5, Math.hypot(dx, dz)), q = Math.min(0.42, 1.7 / d);
    const f = (1 - 0.45 * smooth(1.2, 4, t)) * (0.9 + 0.1 * Math.sin(T * 23) * Math.sin(T * 9.1 + 1));
    key(B.x + dx * q, floor + 1.35, B.z + dz * q, '#ffa652', power * f);
  }

  // ---------- the shots ----------
  const awayFromBoss = () => {
    const dx = B.x - S.x, dz = B.z - S.z;
    return Math.hypot(dx, dz) < 0.4 ? G.boss?.yaw || 0 : Math.atan2(dx, dz);
  };
  const dBoss = () => Math.hypot(out.pos.x - S.x, out.pos.z - S.z);

  const shots = {
    fair: {
      enter() { side = 1; A = pickAngle(awayFromBoss() + 0.55, 2.7, { moon: 0.3 }); },
      run(t) {
        const k = ease.outCubic(clamp(t / 7, 0, 1));
        around(A - side * 0.3 * k, 2.7 + 0.5 * k, 0.42 + 0.22 * k);
        fitTwo(B.x, floor + 0.25, B.z, S.x, floor + 4.5, S.z);
        between(9, t); focus(mix(2.7, dBoss(), smooth(0.4, 1.0, t)), 0.22);
      },
    },
    cup: {
      enter() {
        // thrown on his back his head comes to lie away from the blow, on his face it lies where he looked
        const p = G.player, head = (p?.yaw || 0) + (p?.deathKind === 'b' ? Math.PI : 0), away = awayFromBoss();
        side = 1; A = pickAngle(away + (Math.cos(head - away) > 0.3 ? 1.05 : 0.25), 1.75, { moon: 0.12, head });
        v.set(B.x + Math.sin(A - side * 0.24) * 1.12, floor, B.z + Math.cos(A - side * 0.24) * 1.12);
        props.cup.drop(v, A, side);
        G.audio?.play?.('death.cup', { pos: v, delay: 0.12 });
      },
      run(t) {
        const k = ease.outCubic(clamp(t / 6, 0, 1)), c = props.cup.object.position;
        out.pos.set(c.x + Math.sin(A) * (0.62 + 0.1 * k), c.y + 0.17 + 0.03 * k, c.z + Math.cos(A) * (0.62 + 0.1 * k));
        fitTwo(c.x, c.y + 0.05, c.z, S.x, floor + 4.4, S.z, { max: 54, x: -0.42, y: -0.3 });
        key(c.x + Math.sin(A - side * 0.9) * 0.5, c.y + 0.5, c.z + Math.cos(A - side * 0.9) * 0.5, '#ffb060', 0.75 * (1 - 0.6 * smooth(1.2, 2.4, t)));
        // first the flask, then the one who watched you drink
        focus(mix(0.62, dBoss(), smooth(1.05, 1.8, t)), 0.6);
      },
    },
    sword: {
      enter() {
        side = 1; A = pickAngle(awayFromBoss() + 0.45, 3.0, { moon: 0.4 });
        v.set(B.x + Math.sin(A - 0.32) * 1.2, floor, B.z + Math.cos(A - 0.32) * 1.2);
        props.sword.drop(v, A);
        G.audio?.play?.('death.sword', { pos: v, delay: 0.26 });
        G.after?.(0.3, () => { G.fx?.burst?.('snow', v.copy(props.sword.object.position), { n: 24, speed: 2.2, size: 0.5 }); });
      },
      run(t) {
        const k = ease.outCubic(clamp(t / 7, 0, 1)), c = props.sword.object.position;
        out.pos.set(c.x + Math.sin(A) * (1.75 + 0.25 * k), floor + 0.4 + 0.12 * k, c.z + Math.cos(A) * (1.75 + 0.25 * k));
        fitTwo(c.x, c.y + 0.02, c.z, S.x, floor + 4.5, S.z, { min: 40, max: 54, x: -0.5, y: -0.66 });
        between(8, t);
        G.sword?.setRune?.(clamp(1.5 * Math.exp(-Math.max(0, t - 0.3) * 0.9), 0, 1));       // the signs on the blade burn out
        const hit = t - 0.3; if (hit > 0 && hit < 0.35) out.pos.y += Math.sin(hit * 60) * 0.02 * (1 - hit / 0.35);
        focus(mix(1.75, dBoss(), smooth(0.65, 1.3, t)), 0.3);
      },
    },
    back: {
      enter() { side = 1; A = pickAngle(awayFromBoss() + 0.1, 1.9, { clear: 2.6 }); },
      run(t) {
        const k = clamp(t / 7, 0, 1);
        around(A + side * (0.16 - 0.1 * k), 1.95 - 0.25 * ease.out(k), 0.26);
        fitTwo(B.x, floor + 0.2, B.z, S.x, floor + 4.6, S.z);
        between(8, t); focus(mix(1.9, dBoss(), smooth(0.3, 0.9, t)), 0.3);
      },
    },
    crush: {
      enter() { A = awayFromBoss(); },
      run(t) {
        const k = ease.outCubic(clamp(t / 6, 0, 1)), h = 6.2 + 4.2 * k, off = 0.5 + 0.35 * k;
        around(A + side * 0.5 * k, off, h);
        frame(B.x, floor, B.z, 0, 0, 42 - 4 * k);
        // seen from above, "left and low" is a shift of the whole picture
        w.subVectors(out.look, out.pos).normalize(); v.set(-w.z, 0, w.x).normalize(); w.cross(v).negate();
        const half = h * Math.tan(THREE.MathUtils.degToRad(out.fov) / 2), sx = -X * half * 1.6, sy = -Y * half * 0.7;
        out.pos.addScaledVector(v, sx).addScaledVector(w, sy); out.look.addScaledVector(v, sx).addScaledVector(w, sy);
        out.roll = side * (0.1 + 0.22 * k);
        between(7, t); focus(h, 0);
      },
    },
    launch: {
      enter() {
        let a = hitDir.lengthSq() > 0.01 ? Math.atan2(hitDir.x, hitDir.z) : awayFromBoss();
        if (Math.cos(a - awayFromBoss()) < 0) a = awayFromBoss();
        A = a;
        // he belongs on the right behind you; the other side only if the kerb is in the way
        const over = (q) => Math.max(0, Math.hypot(B.x + Math.sin(a) * 2.2 + Math.cos(a) * 1.5 * q, B.z + Math.cos(a) * 2.2 - Math.sin(a) * 1.5 * q) - R_MAX);
        side = over(1) > over(-1) + 0.6 ? -1 : 1; reach = Math.max(0.4, 2.2 - Math.min(over(1), over(-1)) * 1.6);
        // close up he still stands where the ride begins, coat, sack and all: then get on further along
        const bag = G.sack?.center, r = G.sack?.radius || 0.8;
        for (from = 0; from < 0.8; from += 0.04) {
          const al = mix(-2.7, reach, from), off = mix(2.7, 1.45, from) * side;
          const x = B.x + Math.sin(a) * al + Math.cos(a) * off, z = B.z + Math.cos(a) * al - Math.sin(a) * off, lx = B.x - x, lz = B.z - z;
          const clearOf = (o, lens, line) => {
            const q = clamp(((o.x - x) * lx + (o.z - z) * lz) / (lx * lx + lz * lz || 1), 0, 1);
            return Math.hypot(o.x - x, o.z - z) > lens && Math.hypot(x + lx * q - o.x, z + lz * q - o.z) > line;
          };
          if (clearOf(S, 2.3, 1) && (!bag || clearOf(bag, r + 1, r * 0.8))) break;
        }
      },
      run(t) {
        const k = mix(from, 1, ease.outCubic(clamp(t / 1.9, 0, 1))), slow = clamp(t / 8, 0, 1);
        const along = mix(-2.7, reach, k) + 0.3 * slow, off = mix(2.7, 1.45, k) * side;
        out.pos.set(B.x + Math.sin(A) * along + Math.cos(A) * off, floor + 0.45 + 0.15 * slow, B.z + Math.cos(A) * along - Math.sin(A) * off);
        fitTwo(B.x, floor + 0.2, B.z, S.x, floor + 4.4, S.z, { min: 42, max: 56, x: mix(-0.1, X, k) });
        out.roll = side * 0.05 * (1 - k);
        between(9, t); focus(mix(2.5, dBoss(), smooth(0.7, 1.4, t)), 0.2);
      },
    },
    blast: {
      enter() { A = pickAngle(awayFromBoss() + side * 0.4, 3); },
      run(t) {
        const k = ease.outCubic(clamp(t / 3.4, 0, 1)), slow = clamp(t / 9, 0, 1);
        around(A + side * (0.8 * k + 0.25 * slow), 1.6 + 3.6 * k, 0.5 + 5.4 * k + slow);
        frame(B.x, floor + 0.15, B.z, X, Y * k, 50 - 4 * k);
        between(7, t); focus(6, 0);
      },
    },
    burn: {
      enter() { A = pickAngle(Math.atan2(-MOON_DISC[0], -MOON_DISC[2]), 1.6, { clear: 2.4 }); fxT = 0; },
      run(t, dt) {
        const k = ease.soft(clamp((t - 0.9) / 2.3, 0, 1)), slow = clamp(t / 9, 0, 1);
        around(A, 1.5 + 0.3 * k, 0.42 + 0.35 * k);
        frame(B.x, floor + 0.3, B.z, X, Y, 44);
        // and up, after the embers
        v.set(out.pos.x + MOON_DISC[0] * 10, out.pos.y + (MOON_DISC[1] - 0.05 - 0.05 * slow) * 10, out.pos.z + MOON_DISC[2] * 10);
        out.look.lerp(v, k); out.fov = mix(44, 36, k);
        fxT -= dt;
        if (fxT <= 0 && t < 5) { fxT = 0.09; w.set(B.x, floor + 0.35, B.z); G.fx?.burst?.('embers', w, { dir: UP, n: 3, speed: 1.6, size: 0.7, life: 3 }); }
        focus(mix(1.6, 60, k), 0.4);
      },
    },
    sack: {
      enter() { props.sack.open(G.attempt || 1); G.audio?.play?.('death.sack'); G.audio?.muffle?.(0.8, 3.2); },
      run(t, dt) {
        const f = G.boss?.yaw || 0;
        out.pos.set(S.x + Math.sin(f) * 2.7, 0.95, S.z + Math.cos(f) * 2.7);
        w.set(S.x + Math.sin(f) * 0.35, 3.75, S.z + Math.cos(f) * 0.35);
        if (G.boss?.headPoint?.y > 1) w.copy(G.boss.headPoint);
        frame(w.x, w.y, w.z, -0.36, -0.3, 34);
        const jolt = Math.exp(-((t * 1.7) % 1) * 7) * (t < 1.7 ? 0.05 : 0.012);      // he shakes you down
        out.pos.y -= jolt; out.roll = 0.12 + drift(t * 2.2, 3) * 0.05 + jolt * side;
        props.sack.run(t, dt);
        focus(3, 0);
      },
    },
  };
  const UP = new THREE.Vector3(0, 1, 0);

  // ---------- running ----------
  function begin() {
    safely('death.begin', () => {
      if (!props) props = makeDeathProps(G);                       // set up late, behind the letter: never film without them
      B.copy(G.player?.pos || UP.clone().setY(0)); S.copy(G.boss?.pos || B);
      floor = ground(B.x, B.z);
      P0.copy(G.camera.position); G.camera.getWorldDirection(v); L0.copy(P0).addScaledVector(v, Math.max(3, P0.distanceTo(B)));
      fov0 = G.camera.fov;
      const list = reasons(); kind = list[0];
      shot = kind === 'sack' ? 'sack' : list.find((s) => s !== prevShot) || list[0];
      prevShot = shot; side = (G.attempt || 1) % 2 ? 1 : -1;
      T = shot === 'sack' ? BLOW - 0.25 : 0; stage = 0; on = true;
      if (shot !== 'sack') G.slowmo?.(0.16, BLOW - 0.05);
      lanternBase = G.lights?.lantern?.intensity ?? -1;
      G.sackworld?.exit?.(); lamp = null;
    });
  }
  function end() {
    if (!on) return;
    on = false; stage = 0;
    safely('death.end', () => {
      props?.hide(); render()?.setDof?.(false, 10, 0); key(null); G.sword?.setRune?.(null);
      G.audio?.muffle?.(0);
      G.lantern?.gutter?.(0); if (!G.lantern?.gutter && lanternBase >= 0 && G.lights?.lantern) G.lights.lantern.intensity = lanternBase;
      out.roll = 0; releaseCamera(G, 0);
    });
  }

  function blow(t) {
    const k = ease.outExpo(clamp(t / BLOW, 0, 1));
    v.set(mix(B.x, S.x, 0.42), 1.35, mix(B.z, S.z, 0.42));
    out.pos.lerpVectors(P0, v, 0.34 * k); out.pos.y = Math.max(0.9, mix(P0.y, 1.5, 0.45 * k));
    out.look.lerpVectors(L0, v, clamp(k * 1.05, 0, 1));
    out.fov = mix(fov0, fov0 * 0.8, k); out.roll = side * 0.075 * k;
  }

  function drive(dt) {
    T += dt;
    // both may still be moving (he follows through, the body slides): follow softly
    const f = 1 - Math.exp(-dt * 7);
    if (G.player?.pos) B.lerp(G.player.pos, f);
    if (G.boss?.pos) S.lerp(G.boss.pos, f);
    out.roll = 0;
    const t = T - BLOW;
    if (t < 0) blow(T);
    else {
      if (stage === 0) {
        stage = 1; bus.emit('death:shot', { kind, shot, move: last.move });
        G.audio?.play?.('death.cut'); shots[shot].enter();
      }
      shots[shot].run(t, dt);
      // he may step into the lens: give way
      const d = dBoss(); if (shot !== 'sack' && out.pos.y < 5.2 && d < 1.55 && d > 0.01) { const m = (1.55 - d) / d; out.pos.x += (out.pos.x - S.x) * m; out.pos.z += (out.pos.z - S.z) * m; }
      if (stage === 1 && t > REST) { stage = 2; bus.emit('death:hold', { shot }); if (shot !== 'sack') G.audio?.muffle?.(0.3, 1.5); }
    }
    // breath of the operator
    if (t >= 0) { out.pos.y += drift(T, 5) * 0.008; out.look.x += drift(T * 0.8, 9) * 0.03; out.look.y += drift(T * 0.8, 13) * 0.025; }
    applyCamera(G, out);
    lens(t);
  }

  // Your lantern gutters down to an ember.
  function lens(t) {
    const g = smooth(0.5, 1.9, t), flick = 0.72 + 0.28 * Math.sin(T * 31) * Math.sin(T * 13.7 + 2), left = 1 - g * 0.86;
    if (G.lantern?.gutter) G.lantern.gutter(clamp(1 - left * (g > 0.05 ? flick : 1), 0, 1));
    else if (lanternBase >= 0 && G.lights?.lantern) G.lights.lantern.intensity = lanternBase * left * (g > 0.05 && g < 0.98 ? flick : 1);
  }

  return {
    init() {
      import('../boss/moves.js').then((m) => { moves = m.MOVES || null; }).catch(() => {});       // nobody has to wait for it
      props ||= makeDeathProps(G);
    },
    state(now) { if (now === 'dead') begin(); else end(); },
    reset() { end(); last.heal = last.attack = last.t = -9; last.move = last.during = last.weight = ''; last.fire = false; },
    update() { if (on && !G.paused) { drive(Math.min(0.1, G.rdt || 0.016)); props.update(G.rdt); } },
    late() { if (on) props.late(); },
    get playing() { return on; }, get kind() { return kind; }, get shot() { return shot; }, get time() { return T; },
    /** For tests: film one kind of death from where things stand now. */
    film(name) { begin(); if (shots[name]) { shot = kind = name; if (name === 'sack') T = BLOW - 0.25; } },
  };
}
