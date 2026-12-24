// @module key=intro order=70
// The opening. The sky, the knight in the gate, the list, the one who writes it. 25 seconds the first time,
// 15 when you have seen it, none at all after a death. Any button ends it; he takes note of that.
import * as THREE from 'three';
import { START, GATE, MOON_DISC } from '../world/layout.js';
import { Cinematic, safely } from './kit.js';
import { createScroll } from './scroll.js';
import { flames } from '../world/flames.js';
import { pen as fist } from '../anim/clips/intro.js';

const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, k) => a + (b - a) * k;
const BX = START.boss.x, BZ = START.boss.z, PZ = START.player.z;
const SEEN = 'longest-night.intro';

// beats, in seconds from the first frame
const T = { sky: 0, enter: 5.2, list: 10.0, pen: 12.5, stop: 14.6, say: 16.3, grip: 18.5, rise: 19.2, moon: 21.75, blow: 23.62, plant: 23.75, end: 25.2 };
const RISE_PLANT = 5.25;                                            // where the blow falls inside the clip introRise

export default function create(G) {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
  const pen = V(), hand = V(), dir = V(), tmp = V(), up = V(0, 1, 0);
  let scroll = null, quill = null, candles = null, cine = null, short = false, shift = 0;
  let playing = false, burnT = -1, plantT = -1, stood = false, lines = null;

  // ---------- props ----------
  function makeQuill() {
    // a goose feather for a giant: a horn shaft, single barbs that lean to the tip, a few splits, down at the foot of the vane
    const g = new THREE.BufferGeometry(), pos = [], idx = [], col = [], L = 1.02, N = 58, FOOT = 0.25;
    const rnd = (k) => { const x = Math.sin(k * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
    const bend = (y) => 0.17 * (y / L) * (y / L);
    const quad = (a, b, c, d, ca, cb) => { const i = pos.length / 3; pos.push(...a, ...b, ...c, ...d); col.push(...ca, ...ca, ...cb, ...cb); idx.push(i, i + 1, i + 2, i, i + 2, i + 3); };
    const vane = (s) => 0.1 * Math.pow(Math.sin(Math.PI * clamp((s - FOOT + 0.05) / (1.07 - FOOT))), 0.6);
    const SPLIT = [[9, 27, 41], [15, 33, 50]];
    for (const side of [-1, 1]) {
      for (let i = 0; i < N; i++) {
        const s = FOOT + (1 - FOOT) * i / N, y = s * L, k = i + (side > 0 ? 100 : 0), w = vane(s) * (side < 0 ? 1.18 : 0.74) * (0.95 + 0.1 * rnd(k));
        let rise = 0.8 + 0.5 * s;
        for (const q of SPLIT[side < 0 ? 0 : 1]) { const d = i - q; if (d < 0 && d > -6) rise -= 0.34 * (1 + d / 6); else if (d >= 0 && d < 5) rise += 0.2 * (1 - d / 5); }
        const h = (1 - FOOT) * L / N, tone = (0.4 + 0.3 * s) * (0.8 + 0.4 * rnd(k + 7)), dz = 0.004 * (i % 2);
        const at = (u, half) => { const yy = y + w * rise * Math.pow(u, 1.25) + half * h * (1.25 - 0.75 * u * u); return [side * (0.004 + w * u), yy, bend(yy) + w * 0.26 * u * u + dz * u]; };
        const c = (m, warm) => [tone * m * (0.94 + warm), tone * m * 0.94, tone * m * (1.02 - warm)];
        const us = [0, 0.45, 0.8, 1];
        for (let q = 0; q < 3; q++) {
          const A = at(us[q], -0.5), B = at(us[q], 0.5), C = at(us[q + 1], 0.5), D = at(us[q + 1], -0.5), ca = c(0.66 + 0.4 * us[q], 0.05), cb = c(0.66 + 0.4 * us[q + 1], 0.02);
          if (side > 0) quad(D, C, B, A, cb, ca); else quad(A, B, C, D, ca, cb);
        }
      }
      for (let i = 0; i < 9; i++) {                                 // down: loose, thin, every hair its own way
        const y = (FOOT - 0.055 + 0.012 * i) * L, l = 0.045 + 0.04 * rnd(i + side * 31), a = 0.2 + 0.9 * rnd(i * 3 + side), x1 = side * l * Math.cos(a), y1 = y + l * Math.sin(a), t = 0.0022;
        const c = [0.5, 0.5, 0.54], z = bend(y) + 0.01 + 0.03 * rnd(i + 5);
        if (side > 0) quad([x1, y1 + t * 0.4, z], [x1, y1 - t * 0.4, z], [0, y - t, bend(y)], [0, y + t, bend(y)], c, c); else quad([0, y - t, bend(y)], [0, y + t, bend(y)], [x1, y1 + t * 0.4, z], [x1, y1 - t * 0.4, z], c, c);
      }
    }
    const back = pos.length / 3; pos.push(...pos); col.push(...col);                  // the other side of the vanes
    for (let i = 0, e = idx.length; i < e; i += 3) idx.push(idx[i] + back, idx[i + 2] + back, idx[i + 1] + back);
    // the shaft: a tapering tube, cut to a point at the nib and black with ink there
    const RINGS = 16, SIDES = 6, base = pos.length / 3;
    for (let r = 0; r <= RINGS; r++) {
      const s = r < 4 ? [0, 0.012, 0.03, 0.055][r] : 0.055 + 0.93 * (r - 3) / (RINGS - 3), y = s * L;
      const rad = s < 0.055 ? 0.0012 + 0.0068 * (s / 0.055) : 0.008 * (1 - 0.82 * Math.pow((s - 0.055) / 0.945, 0.8)), ink = 1 - smooth(0.03, 0.075, s), hz = 0.55 + 0.35 * s;
      for (let k = 0; k <= SIDES; k++) {
        const a = k / SIDES * TAU; pos.push(Math.cos(a) * rad, y, bend(y) + Math.sin(a) * rad);
        col.push(mix(hz * 0.95, 0.02, ink), mix(hz * 0.8, 0.018, ink), mix(hz * 0.56, 0.022, ink));
        if (r < RINGS && k < SIDES) { const p = base + r * (SIDES + 1) + k, q = p + SIDES + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
      }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
    m.name = 'quill'; m.castShadow = false; m.frustumCulled = false;
    return m;
  }
  // tallow stubs round the end of the parchment, so that he can see what he writes (never right under the lens of the page shot)
  const STUBS = [[-1.42, -1.5, 0.3], [-1.6, -2.45, 0.2], [2.02, -2.0, 0.34], [2.1, -2.9, 0.22], [-1.24, -3.6, 0.26], [1.62, -4.3, 0.2], [-1.0, -5.2, 0.3]];
  function makeCandles(ground) {
    const pos = [], col = [], nor = [], idx = [], prof = [[0.088, 0], [0.078, 0.12], [0.071, 0.5], [0.074, 0.9], [0.06, 1], [0.034, 0.95], [0, 0.945]], N = 12;
    const wicks = [];
    for (const [x, z, h] of STUBS) {
      const y = ground(BX + x, BZ + z) - 0.02, at = pos.length / 3, lean = 0.05 * Math.sin(x * 9 + z * 5);
      prof.forEach(([r, v], j) => {
        for (let k = 0; k <= N; k++) {
          const a = k / N * TAU, drip = 1 + 0.13 * Math.sin(a * 3 + x * 7) * (1 - v), g = 0.35 + 0.65 * v;   // the wax glows near the flame
          pos.push(BX + x + Math.sin(a) * r * drip + lean * v * h, y + v * h, BZ + z + Math.cos(a) * r * drip);
          nor.push(Math.sin(a), j > 3 ? 1 : 0.1, Math.cos(a)); col.push(0.52 * g + 0.2, 0.42 * g + 0.13, 0.27 * g + 0.07);
          if (j < prof.length - 1 && k < N) { const p = at + j * (N + 1) + k; idx.push(p, p + 1, p + N + 1, p + 1, p + N + 2, p + N + 1); }
        }
      });
      wicks.push([BX + x + lean * h, y + h * 0.95 + 0.015, BZ + z]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: '#ff9a3c', emissiveIntensity: 0.05 }));
    m.name = 'intro-candles'; m.matrixAutoUpdate = false;
    // the flames themselves belong to the shared batch: they lean with the wind, and smoke when the blow puts them out
    const pool = flames.addPool(BX + 0.4, -40, BZ - 2.6, 3.4, 0.16);
    const ids = wicks.map(([x, , z]) => flames.add(x, -40, z, { size: 0.17, lit: false, auto: false, pool }));
    m.userData.show = (on) => {
      m.visible = on;
      wicks.forEach(([x, y, z], i) => { flames.move(ids[i], x, on ? y : -40, z); if (on) flames.light(ids[i], 0); else flames.out(ids[i], 0); });
      flames.movePool(pool, BX + 0.4, on ? ground(BX + 0.4, BZ - 2.6) + 0.12 : -40, BZ - 2.6);
    };
    m.userData.snuff = () => ids.forEach((i, k) => flames.out(i, 0.03 * k));
    return m;
  }

  // ---------- the crozier stands beside him until he takes it ----------
  function plantCrozier(on) {
    const c = G.crozier;
    if (on && !stood) { stood = true; safely('crozier', () => c?.plant?.({ x: BX + 1.24, z: BZ - 0.52, yaw: Math.PI, lean: 0.05, depth: 0.12 })); }
    else if (!on && stood) { stood = false; safely('crozier', () => c?.hold?.()); }
  }

  // ---------- small helpers ----------
  const boss = () => G.boss, clip = (name, o) => boss()?.playClip?.(name, o);
  const beat = (name) => G.bus.emit('cine:intro', { beat: name, t: T[name], short });
  const say = (l) => { if (l?.text) G.bus.emit('boss:say', { text: l.text, voice: l.voice, dur: l.dur, key: l.key, cine: true }); };
  // "One name left." while he rises; the rest of it when he is ready for you
  const cut = (t) => { const i = t.indexOf('. '); return i < 0 ? t.length : i + 1; };
  const firstPart = (t) => t.slice(0, cut(t)), restOf = (t) => t.slice(cut(t)).trim();
  const sound = (name, gain, pos) => G.audio?.play?.(name, pos ? { gain, pos } : { gain });
  let nib = null;                                                  // the scratch of the pen is a loop: it runs while ink runs
  function scratch(on) {
    if (on) { scratch(false); nib = G.audio?.loop?.('quill.write', { gain: 1.4 }) || null; } else if (nib) { nib.stop?.(0.05); nib = null; }
  }
  function headAt(out) {
    const h = boss()?.rig?.bone?.('head')?.p;
    if (h) return out.set(h[0], h[1] + 0.28, h[2]);
    return out.copy(boss()?.headPoint || tmp.set(BX, 3, BZ));
  }
  const smoothHead = V();
  const player = () => G.player?.pos || tmp.set(0, 0, PZ);

  // up = away from him: his own view of the page, however the lens is turned
  const page = V(0, 0, -1), r0 = V(), u0 = V(), u1 = V();
  function rollFor(pos, look) {
    dir.subVectors(look, pos).normalize(); r0.crossVectors(dir, up).normalize(); u0.crossVectors(r0, dir);
    u1.copy(page).addScaledVector(dir, -page.dot(dir)).normalize();
    return Math.atan2(-u1.dot(r0), u1.dot(u0));
  }

  // The moon stands behind a tower when you look up at him from the snow. For this one scene it hangs a hand's width
  // further west; during the fight it drifts home so slowly that nobody sees it.
  const MA = 0.955, ME = 0.41;                                     // over the ridge, in the gap between two of the candy-cane columns
  const moonHome = V(), moonBehind = V(-Math.sin(MA) * Math.cos(ME), Math.sin(ME), -Math.cos(MA) * Math.cos(ME)), moonV = V();
  let moonK = 0, moonOwned = false;
  function moon() { return moonV.copy(moonBehind); }
  function setMoon(k) {
    const m = G.sky?.moonDir; if (!m?.isVector3) return;
    if (!moonOwned) { moonHome.copy(m); moonOwned = true; }
    moonK = k; m.copy(moonHome).lerp(moonBehind, k).normalize();
    if (k <= 0) { m.copy(moonHome); moonOwned = false; }
  }
  const moonStart = () => { const m = G.sky?.moonDir; return m?.isVector3 ? m : moonV.set(MOON_DISC[0], MOON_DISC[1], MOON_DISC[2]); };

  // His own eyes: nothing of him may be in the way of the lens. Only the pen is left, and it writes.
  const masks = [];
  function throughHisEyes(on) {
    if (on && !masks.length) {
      const re = /^(boss|coat_|sack)/i, roots = new Set([G.sack?.object, G.sack?.mesh, G.sack?.group].filter((o) => o?.isObject3D));
      const hide = (k) => { if (k.layers.mask) { masks.push([k, k.layers.mask]); k.layers.mask = 0; } };       // each object once, or it would never come back
      G.scene.traverse((o) => { if (re.test(o.name) || roots.has(o)) o.traverse(hide); });
    } else if (!on && masks.length) { for (const [k, m] of masks) k.layers.mask = m; masks.length = 0; }
  }

  // ---------- the shots ----------
  function build(isShort) {
    const D = (a, b) => T[b] - T[a];
    const sky = {
      dur: D('sky', 'enter'), ease: (t) => { const x = clamp((t - 0.24) / 0.76); return 0.012 * t + 0.988 * x * x * x * (x * (x * 6 - 15) + 10); }, hand: 0.5,
      pos: [[7, 47, 57], [6.4, 38, 47], [5.4, 26.5, 33.5], [3.0, 13.5, 19]],
      look: [
        () => { const m = moonStart(); return tmp.set(7 + m.x * 300 + 9, 47 + m.y * 300 - 4, 57 + m.z * 300); },
        [-46, 52, -90], [0, 9, -46], [BX, 0.8, BZ - 1.2]],
      fov: [23, 33, 43, 35],
    };
    const enter = {
      dur: D('enter', 'list'), ease: 'linear', hand: 0.8,
      pos: (c, u) => { const k = smooth(0.42, 0.92, u); return [mix(1.6, 1.2, k), mix(0.6, 1.72, k), mix(PZ + 4.1, PZ + 5.0, k)]; },
      look: (c, u) => {
        const p = player(), k = smooth(0.5, 0.86, u);
        return tmp.set(mix(p.x + 0.05, BX + 0.1, k), mix(1.12 + 0.16 * u, 2.9, k), mix(p.z, BZ, k * k));
      },
      fov: [42, 40, 37, 30, 27],
    };
    // over his own page: north is up, line after line comes into view from below
    const list = {
      dur: D('list', 'stop'), ease: (t) => 1 - Math.pow(1 - t, 2.1), hand: 0.35,
      pos: (c, u) => { const s = mix(7.0, 0.36, u), k = smooth(0.55, 1, u); return [mix(scroll.mid(s + 0.3) + 0.3, 0.3, k), mix(1.7, 1.78, k), BZ - 1.05 - s + mix(1.05, 0.12, k)]; },
      look: (c, u) => { const s = mix(7.0, 0.36, u), k = smooth(0.55, 1, u); return [mix(scroll.mid(s), 0.3, k), 0.05, BZ - 1.05 - s]; },
      fov: [48, 46, 43, 39], topDown: true,
      dof: { focus: () => 1.4, strength: 0.35 },
    };
    const stop = {
      dur: D('stop', 'grip'), ease: 'inOut', hand: 0.45,
      pos: [[-2.75, 2.0, BZ - 3.35], [-2.62, 2.15, BZ - 2.95], [-2.42, 2.22, BZ - 2.6]],
      look: () => tmp.copy(smoothHead).add(dir.set(-0.14, -0.12, -0.05)), fov: [30, 27, 24],
      dof: { focus: () => (cine ? cine.state.pos.distanceTo(smoothHead) : 3), strength: 0.6 },
    };
    // the fist against the moonlit snow; the shaft runs into it and comes out below
    const grip = { dur: D('grip', 'rise'), ease: 'out', hand: 0.6, pos: [[0.2, 1.73, BZ - 2.7], [0.29, 1.71, BZ - 2.5]], look: [[BX + 1.15, 1.43, BZ - 0.5], [BX + 1.15, 1.45, BZ - 0.5]], fov: [30, 29.5] };
    const rise = {
      dur: D('rise', 'moon'), ease: 'linear', hand: 0.7,
      pos: (c, u) => [mix(3.1, 2.5, u), mix(0.55, 0.5, u), mix(BZ + 4.7, BZ + 5.9, u)],
      look: (c, u) => { const k = smooth(0.1, 0.95, u); return [mix(0.25, 0.05, k), mix(1.3, 2.35, k), BZ]; },
      fov: [44, 45],
    };
    // his head comes up into the full moon: the lens stands on the line moon - head - ground
    const HEAD = 4.32, LENS = 0.5;
    const eclipse = {
      dur: D('moon', 'blow'), ease: 'linear', hand: 0.25,
      pos: (c, u) => { const m = moon(), d = (HEAD - LENS) / Math.max(0.12, m.y) * mix(1.02, 0.97, u); return tmp.set(BX, HEAD, BZ - 0.1).addScaledVector(m, -d).setY(LENS); },
      look: (c, u) => [BX - 0.25, mix(3.7, 4.1, smooth(0, 0.7, u)), BZ + 0.1],
      fov: [21.5, 19.5],
    };
    const blow = {
      dur: D('blow', 'end'), ease: 'out', hand: 0.9,
      pos: [[1.8, 0.42, BZ + 6.6], [2.15, 0.66, BZ + 8.6]], look: [[0, 2.5, BZ], [0.1, 2.75, BZ]], fov: [50, 46],
    };
    const shots = isShort ? [list, stop, grip, rise, eclipse, blow] : [sky, enter, list, stop, grip, rise, eclipse, blow];
    shift = isShort ? T.list : 0;
    const at = (t) => t - shift;

    const beats = [
      { at: at(T.sky), fn() { G.cineui?.fade?.(0, 1.6); beat('sky'); } },
      { at: at(T.enter) - 0.02, fn() { beat('enter'); G.player?.teleport?.(0, GATE.z + 1.9, Math.PI); G.player?.cineWalk?.(0, PZ, 2.6); } },
      { at: at(T.list), fn() { beat('list'); } },
      { at: at(T.list) + 1.5, fn() { throughHisEyes(true); } },
      { at: at(T.list) + 0.05, fn() { G.player?.teleport?.(START.player.x, PZ, Math.PI); if (isShort) G.cineui?.fade?.(0, 0.7); } },
      { at: at(T.pen), fn() { scratch(true); } },
      { at: at(T.pen) + 0.46, fn() { scratch(false); } },
      { at: at(T.pen) + 0.86, fn() { sound('quill.strike', 1); } },
      { at: at(T.pen) + 1.2, fn() { scratch(true); } },
      { at: at(T.stop) - 0.24, fn() { scratch(false); } },
      { at: at(T.stop), fn() { throughHisEyes(false); } },
      { at: at(T.stop), fn() { setMoon(1); beat('stop'); clip('introStop', { fade: 0.12 }); G.weather?.hush?.(2); G.bus.emit('wind:hush', { dur: 2.2 }); } },
      { at: at(T.stop) + 1.25, fn() { G.bossEyes?.exhale?.(0.8); } },
      { at: at(T.stop) + 2.3, fn() { G.bossEyes?.mood?.('scorn', 3.4); } },
      { at: at(T.say), fn() { say(lines?.[0]); } },
      { at: at(T.grip), fn() { beat('grip'); clip('introRise', { fade: 0 }); G.audio?.play?.('crozierGrip', { pos: { x: 1.2, y: 1.5, z: BZ } }); } },
      { at: at(T.rise), fn() { beat('rise'); plantCrozier(false); } },
      { at: at(T.rise) + 0.35, fn() { const l = lines?.[1]; if (l) say({ ...l, text: firstPart(l.text), dur: 2 }); } },
      { at: at(T.rise) + 0.7, fn() { burnT = 0; sound('letter.burn', 0.8, { x: BX, y: 0.3, z: BZ - 4 }); } },
      { at: at(T.blow), fn() { setMoon(0.5); } },
      { at: at(T.plant), fn() { plant(); } },
    ];
    return new Cinematic({ name: 'intro', shots: shots.map(topDown), beats: beats.filter((x) => x.at > -0.5), handback: 1.15, skipBlend: 0, onEnd: finish });
  }

  // The camera's own "up" is the sky. For the page we want the page's up: add the roll that does it.
  function topDown(shot) {
    if (shot.topDown) shot.roll = null;
    return shot;
  }

  const crozierFoot = V(BX - 1.1, 0, BZ + 0.66);
  function plant() {
    beat('plant'); plantT = 0;
    G.bus.emit('impact', { pos: crozierFoot.clone(), r: 5, power: 1, kind: 'crozier', cine: true });
    G.audio?.play?.('crozierPlant', { pos: crozierFoot });
    G.fx?.ring?.(crozierFoot, 9, 0.8);
    G.fx?.burst?.('snow', crozierFoot, { n: 90, speed: 7, size: 1 });
    candles.userData.snuff();
    G.lights?.surge?.(1.1);
    G.cam?.shake?.(0.75, 0.7);
    G.cineui?.card?.('Saint Nicholas', 'He Who Keeps the List', 3.7);
  }

  // ---------- start, every frame, end ----------
  function begin() {
    playing = true; burnT = -1; plantT = -1;
    let seen = false; try { seen = localStorage.getItem(SEEN) === '1'; } catch { /* private window */ }
    if (G.params?.has?.('intro')) seen = G.params.get('intro') === 'short';
    short = seen;
    lines = G.text?.scene?.('intro', {}) || lines;
    const mem = G.list?.memory || {};
    safely('list', () => { scroll.paint({ deaths: mem.deaths || 0, won: !!(mem.wins || mem.won), text: 'You.' }); scroll.setBurn(0); scroll.show(true); });
    quill.visible = true; candles.userData.show(true);
    G.player?.setControl?.(false);
    G.boss?.teleport?.(BX, BZ, Math.PI);
    clip('introWrite', { fade: 0, loop: true });
    plantCrozier(true);
    G.cineui?.fade?.(1, 0); G.cineui?.bars?.(true, 0.01);
    if (short) G.player?.teleport?.(START.player.x, PZ, Math.PI); else G.player?.teleport?.(0, GATE.z + 1.9, Math.PI);
    smoothHead.set(BX, 2.2, BZ - 1);
    cine = build(short); cine.start(G);
  }

  function finish(ctx, skipped) {
    if (!playing) return;
    playing = false;
    plantCrozier(false);
    quill.visible = false; candles.userData.show(false);
    if (scroll) { if (skipped) { burnT = -1; scroll.show(false); } }
    if (G.boss) { if (skipped) { G.boss.teleport?.(BX, BZ, START.boss.yaw); clip('loco', { fade: 0, loop: true }); } else G.boss.yaw = START.boss.yaw; }
    G.player?.teleport?.(START.player.x, PZ, START.player.yaw);
    G.player?.setControl?.(true);
    G.gate?.seal?.();
    G.cineui?.bars?.(false, skipped ? 0.35 : 0.7); G.cineui?.skipHint?.(false);
    if (skipped) { G.cineui?.fade?.(1, 0); G.cineui?.fade?.(0, 0.5); } else G.cineui?.fade?.(0, 0.35);   // skipped: a blink, and you stand there
    try { localStorage.setItem(SEEN, '1'); } catch { /* private window */ }
    beat('end');
    if (skipped && plantT < 0) { G.cineui?.card?.('Saint Nicholas', 'He Who Keeps the List', 2.8); }
    throughHisEyes(false); scratch(false);
    if (skipped) setMoon(0);
    if (G.state === 'intro') G.setState('fight');
    if (!skipped && lines?.[1]) { const rest = restOf(lines[1].text); if (rest) G.after?.(2.6, () => say({ ...lines[1], text: rest })); }
    if (!skipped && !short) G.after?.(1.4, () => safely('note', () => G.list?.note?.('listened')));
    if (skipped) { safely('note', () => G.list?.note?.('interrupted')); say(G.text?.line?.('interrupted', { attempt: G.attempt })); }
  }

  // which button ends it: anything that means "go on", but never the press that started it
  const GO = ['attack', 'dodge', 'interact', 'heavy', 'heal'];
  function wantsSkip(t) {
    const inp = G.input; if (!inp) return false;
    let hit = false;
    for (const a of GO) if (inp.take ? inp.take(a, 0.12) : inp.pressed?.(a)) hit = true;
    return hit && t > 0.7;
  }

  const api = {
    play: true, get playing() { return playing; }, get cine() { return cine; }, T, scroll: null,
    skip() { return playing && cine ? cine.skip() : false; },
    async init() {
      let ground = () => 0;
      try { const m = await import('../world/terrain.js'); if (m.groundHeight) ground = (x, z) => Math.max(0, m.groundHeight(x, z) || 0); } catch { /* flat floor then */ }
      try { const m = await import('../text.js'); G.text = G.text || m; } catch { /* he stays silent */ }
      scroll = api.scroll = createScroll({ scene: G.scene, ground, at: { x: BX + 0.45, z: BZ - 1.05 } });
      quill = makeQuill(); candles = makeCandles(ground); G.scene.add(quill, candles);
      scroll.show(false); quill.visible = false; candles.userData.show(false);
      try { await Promise.race([document.fonts.load('60px "LN Hand"'), new Promise((r) => setTimeout(r, 1500))]); scroll.setFont('"LN Hand", "LN Text", Georgia, serif'); } catch { /* the fallback is fine */ }
      scroll.paint({});
    },
    // also when the fight is restarted or left from the pause menu in the middle of it
    state(now) {
      if (now === 'intro') { if (G.attempt > 1) { G.setState('fight'); return; } safely('begin', begin); if (!playing) G.setState('fight'); }
      else if (playing) { playing = false; burnT = -1; cine?.stop(); throughHisEyes(false); scratch(false); setMoon(0); plantCrozier(false); scroll?.show(false); quill.visible = false; candles.userData.show(false); G.cineui?.bars?.(false, 0.3); G.player?.setControl?.(true); }
    },
    reset() { if (!playing) { burnT = -1; scroll?.show(false); } },
    update() {
      if (G.paused) return;
      const dt = Math.min(0.1, G.rdt || 0);
      if (burnT >= 0) {                                            // the names are done with: the page burns, away from him
        burnT += dt; const v = clamp(burnT / 5.2); scroll.setBurn(v);
        if (v < 0.92 && G.frame % 3 === 0) { scroll.burnPoint(v, tmp); G.fx?.burst?.('embers', tmp, { n: 2, speed: 1.4, size: 0.6 }); }
        if (v >= 1) { burnT = -1; scroll.show(false); }
      }
      scroll?.update(dt);
      if (moonOwned && !playing && moonK > 0) setMoon(Math.max(0, moonK - dt / 26));
      if (!playing || !cine) return;
      const t = cine.t + shift;

      // his turn: the feet step in the clip, the body comes round here
      const r = t - T.grip, b = G.boss;
      if (b) b.yaw = Math.PI + Math.PI * smooth(2.2, 3.85, r) + 0.42 * (smooth(2.6, 3.85, r) - smooth(4.98, 5.36, r));   // a little further for the shot against the moon, and back with the blow
      headAt(tmp); smoothHead.lerp(tmp, 1 - Math.exp(-dt * 7));

      // the pen: two letters of a name he does not finish, a breath, then yours
      if (t >= T.pen) scroll.write(clamp((t - T.pen) / (T.stop - T.pen - 0.25)));
      if (quill.visible) {
        const g = b?.rig?.weapon?.('R', 0.0), h = g || b?.rig?.bone?.('handR')?.p;
        scroll.penPoint(pen, t);
        if (t < T.stop) { const f = 1 - Math.exp(-dt * 16); fist.x += (BX - pen.x - 0.3 - fist.x) * f; fist.y += (pen.y + 0.44 - fist.y) * f; fist.z += (BZ - pen.z - 0.13 - fist.z) * f; }
        if (h) hand.set(h[0], h[1], h[2]); else hand.set(BX + 0.2, 0.6, BZ - 1.3);
        if (t > T.stop + 0.15) pen.lerp(tmp.copy(hand).add(dir.set(0, -0.28, -0.12)), smooth(0.15, 0.6, t - T.stop));
        dir.subVectors(hand, pen); if (dir.lengthSq() < 0.001) dir.set(0.2, 1, 0.2); dir.normalize(); dir.y += 0.55; dir.normalize();
        quill.position.copy(pen); quill.quaternion.setFromUnitVectors(up, dir);
        quill.visible = t < T.grip;
      }

      cine.update(dt, G);
      if (!playing) return;
      const s = cine.shots[cine._cur];
      if (s?.topDown) { cine.state.roll = rollFor(cine.state.pos, cine.state.look); G.cam?.setCine?.(cine.state); }
      if (plantT >= 0) plantT += dt;
      G.cineui?.skipHint?.(cine.t > 1.4 && t < T.plant);
      if (wantsSkip(cine.t)) cine.skip();
    },
  };
  return api;
}
