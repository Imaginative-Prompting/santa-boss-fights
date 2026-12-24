// @module key=pondtrap order=67
// The pond bears you. It was never asked to bear him.
// His heavy blows crack the ice. When it has taken enough it gives way under him: he drops to the thighs into black water, and
// the ones below, your own earlier selves, reach up and hold him by the coat. The more often you have died, the more hands there
// are and the longer they hold. Once per phase. Then he tears himself free and the hole freezes over.
//
//   G.pondtrap.strength     1 = sound ice .. 0 = the next step breaks it
//   G.pondtrap.spring()     let it happen now (tests)
// Bus: 'pond:crack' {pos, strength}   'pond:break' {pos, hands, hold}   'pond:free' {pos}
import * as THREE from 'three';
import { POND } from './layout.js';
import { loadSculpt } from '../sculpt.js';

const R_HOLE = 2.35, SINK = 0.66, HANDS = 16, FLOES = 15;     // he also goes down on his knees: together that is up to the belt
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const ease = (t) => { t = clamp(t); return t * t * (3 - 2 * t); };

function floeGeometry() {                    // an irregular slab, 13 cm thick, top a little smaller, one chipped corner
  const N = 7, pos = [], col = [], idx = [], ring = [];
  const top = new THREE.Color(0x3a5468), rimC = new THREE.Color(0x2c4a60), side = new THREE.Color(0x4d7f9e), low = new THREE.Color(0x274a66);   // dark on top, light where it broke: his fire is close, a pale plate would turn into paper
  for (let i = 0; i < N; i++) { const a = (i / N) * 6.2832 + Math.sin(i * 5.1) * 0.24, r = 0.36 + 0.13 * Math.sin(i * 2.7 + 1); ring.push([Math.cos(a) * r, Math.sin(a) * r]); }
  const v = (x, y, z, c) => { pos.push(x, y, z); col.push(c.r, c.g, c.b); return pos.length / 3 - 1; };
  const c0 = v(0, 0.075, 0, top), t = ring.map(([x, z]) => v(x * 0.94, 0.065, z * 0.94, rimC));
  for (let i = 0; i < N; i++) idx.push(c0, t[(i + 1) % N], t[i]);
  for (let i = 0; i < N; i++) {
    const [x0, z0] = ring[i], [x1, z1] = ring[(i + 1) % N];
    const a = v(x0 * 0.94, 0.065, z0 * 0.94, side), b = v(x1 * 0.94, 0.065, z1 * 0.94, side), c = v(x1, -0.07, z1, low), d = v(x0, -0.07, z0, low);
    idx.push(a, b, c, a, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}
const rim = (mat, k, key) => {               // cold moonlight along the edges, so a dark hand reads against dark water
  mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    totalEmissiveRadiance += vec3(0.42, 0.56, 0.86) * ${k.toFixed(2)} * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.6);`); };
  mat.customProgramCacheKey = () => key; return mat;
};

export default function create(G) {
  const group = new THREE.Group(); group.name = 'pond trap'; G.scene.add(group);
  const floes = new THREE.InstancedMesh(floeGeometry(), rim(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 }), 0.25, 'pond-floe'), FLOES);
  floes.frustumCulled = false; floes.visible = false; floes.receiveShadow = true; group.add(floes);
  let hands = null;
  const F = [], H = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), at = new THREE.Vector3();
  for (let i = 0; i < FLOES; i++) { const inner = i < 5; F.push({ a: i * 2.39996 + 0.4, r: inner ? 1.25 : 1.75 + 0.45 * ((i * 0.618) % 1), s: (inner ? 0.62 : 0.95) + 0.45 * ((i * 0.377) % 1), yaw: i * 1.7, ph: i * 2.1, tx: 0.10 + 0.24 * ((i * 0.73) % 1) }); }
  for (let i = 0; i < HANDS; i++) H.push({ a: i * 2.39996 + 0.9, r: 1.86 + 0.26 * ((i * 0.618) % 1), wait: 0.35 + i * 0.07, s: 1.5 + 0.35 * ((i * 0.41) % 1), ph: i * 1.9, lean: 0.20 + 0.22 * ((i * 0.29) % 1), up: 0.30 + 0.55 * ((i * 0.53) % 1) });

  // you cannot walk on open water. Parked far away while there is none.
  const post = { x: 1e4, z: 1e4, r: 0.01, h: 0.3 };
  const listOf = () => G.world?.colliders || G.layout?.colliders || (G.colliders ||= []);

  let strength = 1, used = 0, t = -1, stage = '', freeT = 0, quick = false, warned = false, lift = 0, count = 0, hold = 0, said = false, voice = false, cx = 0, cz = 0, creak = 0;
  const audio = (name, o, spare) => { try { const a = G.audio; if (!a?.play) return; const has = a.has ? a.has(name) : true; const r = has ? a.play(name, o) : null; if (!r && spare) a.play(spare, o); } catch { /* silence is no reason to stop */ } };
  const phase = () => G.boss?.phase || 1;
  const armed = () => t < 0 && !(used & phase()) && G.state === 'fight' && !!G.ice;

  function bite(pos, amount) {               // the ice takes a blow
    if (!armed() || !G.ice.on(pos.x, pos.z, 0.6)) return;
    const was = strength; strength = Math.max(0, strength - amount);
    if (amount > 0.1) {
      G.bus.emit('pond:crack', { pos, strength });
      at.set(pos.x, 0.05, pos.z); audio('iceCrack', { pos: at, gain: 0.7 + 0.6 * (1 - strength), rate: 0.75 + 0.3 * strength });
      G.breakables?.debris?.('ice', at, { n: 4 + Math.round(8 * (1 - strength)), power: 3.5, spread: 0.7, size: 0.8 });
      if (!warned && strength > 0) {               // he knows who lies down there. So now you know, too.
        warned = true;
        G.after?.(1.1, () => { if (t < 0 && G.state === 'fight') G.bus.emit('boss:say', phase() >= 2 ? { text: 'Not the ice.', voice: 'fire', dur: 1.8 } : { text: 'Not here. The ice is thin.', voice: 'stern', dur: 2.6 }); });
      }
      if (was > 0.4 && strength <= 0.4) for (let i = 0; i < 3; i++) G.ice.crack(POND.x + Math.sin(i * 2.1 + pos.x) * 2.2, POND.z + Math.cos(i * 2.1 + pos.x) * 2.2, 3.6, 0.55);   // you can see: not much longer
    }
  }
  function tryBreak() {
    const b = G.boss; if (!armed() || strength > 0 || !b?.pos || b.dead || b.asleep || b.staggered || b.hidden || G.player?.state === 'grabbed') return;
    if (!G.ice.on(b.pos.x, b.pos.z, -1.15)) return;
    spring();
  }
  function spring() {
    const b = G.boss; if (!b || t >= 0) return false;
    count = Math.min(HANDS, 7 + (G.ice?.bodies || 0)); hold = 4.2 + Math.min(2.5, 0.35 * (G.ice?.bodies || 0));
    if (b.stagger ? !b.stagger(hold, 'pond') : !(G.combat?.breakPoise?.('pond'), true)) return false;
    used |= phase(); t = 0; freeT = 0; quick = false; stage = 'down'; said = voice = false; b.stuck = true;
    let dx = b.pos.x - POND.x, dz = b.pos.z - POND.z; const d = Math.hypot(dx, dz), m = 2.75; if (d > m) { dx *= m / d; dz *= m / d; }
    cx = POND.x + dx; cz = POND.z + dz; group.position.set(cx, 0.03, cz);
    const l = listOf(); if (!l.includes(post)) l.push(post);
    post.x = cx; post.z = cz; post.r = 0.05;
    at.set(cx, 0.1, cz);
    for (let i = 0; i < 2; i++) G.ice.crack(cx, cz, 4.4 - i, 1);
    G.hitstop?.(0.1); G.slowmo?.(0.4, 0.55); G.cam?.shakeAt?.(at, 1, 40);
    G.breakables?.debris?.('ice', at, { n: 18, power: 6.5, spread: 1.6, size: 1.15 });
    G.wind?.push?.(cx, cz, 0.7, 14);
    G.lights?.flash?.(new THREE.Vector3(cx, 0.4, cz), 0xffb45a, 70, hold, 9);
    splash(1); audio('pondBreak', { pos: at.clone(), near: 12, gain: 1.15 }, 'iceCrack');
    G.input?.rumble?.('boom'); G.list?.note?.('pond');
    G.bus.emit('pond:break', { pos: at.clone(), hands: count, hold });
    if (hands) hands.visible = true; floes.visible = true;
    return true;
  }
  function splash(k) {
    const p = G.fx?.P, s = G.fx?.SPR; at.set(cx, 0.1, cz);
    if (!p?.burst || !s) { G.fx?.burst?.('snow', at, { n: 40, speed: 6 }); return; }
    try {
      p.burst(Math.round(90 * k), { pos: at, spread: 1.7, dir: [0, 1, 0], cone: 0.55, speed: [2.5, 9.5 * k], life: [0.6, 1.3], size: [0.03, 0.10], color: 0xb7cbe2, gravity: 13, drag: 0.5, sprite: s.DROP, lit: 1, stretch: 0.035, fadeOut: 0.2 });
      p.burst(Math.round(16 * k), { pos: at, spread: 1.8, dir: [0, 1, 0], cone: 0.9, speed: [1.2, 4.5], life: [0.5, 1.1], size: [0.6, 1.1], sizeEnd: [1.6, 2.6], color: 0xb4c6de, alpha: [0.14, 0.28], drag: 2.8, gravity: 2.2, sprite: s.SNOWPUFF, lit: 1, spin: 0.7, fadeOut: 0.8 });
    } catch (e) { G.report?.('pond splash', e); }
  }
  function free() { if (t < 0 || stage === 'free') return; stage = 'free'; freeT = 0; splash(0.55); G.cam?.shakeAt?.(at.set(cx, 0.1, cz), 0.5, 30); audio('iceCrack', { pos: at.clone(), gain: 0.9, rate: 0.7 }); G.bus.emit('pond:free', { pos: at.clone() }); if (G.boss) G.boss.stuck = false; }
  function clear(ice = true) {                 // ice = false: the young ice stays where he went through
    t = -1; stage = ''; lift = 0; quick = false; if (G.boss) { G.boss.lift = 0; G.boss.stuck = false; }
    post.x = post.z = 1e4; post.r = 0.01; floes.visible = false; if (hands) hands.visible = false;
    G.ice?.call?.(0); if (ice) G.ice?.hole?.(cx, cz, 0, 0);
  }

  G.bus.on('impact', (e) => { const p = e?.pos; if (!p) return; const w = clamp(e.power ?? 0.6, 0, 1.2); bite(p, e.kind === 'gift' ? 0.10 : w < 0.3 ? 0.06 : 0.16 + 0.30 * w); if (e.kind !== 'gift') tryBreak(); });
  G.bus.on('boss:step', (e) => { const p = e?.pos; if (!p || !armed() || !G.ice.on(p.x, p.z, -0.2)) return; strength = Math.max(0, strength - 0.012); if (strength < 0.45 && creak <= 0) { creak = 0.7; audio('iceCrack', { pos: at.set(p.x, 0.05, p.z).clone(), gain: 0.35, rate: 1.25 }); } tryBreak(); });
  G.bus.on('boss:rise', free);

  function place(dt) {
    const down = stage === 'free' ? ease(freeT / (quick ? 0.35 : 1.1)) : 0, freeze = stage === 'free' ? clamp((freeT - (quick ? 0.1 : 0.7)) / (quick ? 0.9 : 3.4)) : 0;
    const open = ease(t / 0.16);
    G.ice?.hole?.(cx, cz, R_HOLE * open, freeze);
    G.ice?.call?.(clamp((t - 0.3) / 0.9) * (1 - clamp(freeT / 1.6)));
    post.r = Math.max(0.05, (R_HOLE * ease(t / 0.35) - 0.45) * (1 - freeze)); if (freeze > 0.85) post.x = post.z = 1e4;
    // him
    const u = clamp(t / 0.42), fall = u < 1 ? u * u * (2.6 - 1.6 * u) : 1 + 0.10 * Math.exp(-(t - 0.42) * 3) * Math.sin((t - 0.42) * 9);
    const tug = t > 1 && stage !== 'free' ? 0.05 * Math.max(0, Math.sin(t * 2.3)) + 0.03 * Math.sin(t * 5.1) : 0;
    lift = -(SINK * fall + tug) * (1 - down); if (G.boss) G.boss.lift = lift;
    // slabs: thrown up, fall back, rock, and are caught by the young ice
    for (let i = 0; i < FLOES; i++) {
      const f = F[i], hop = Math.max(0, Math.sin(clamp(t / (0.5 + 0.25 * f.tx)) * Math.PI)) * (0.5 + f.tx), calm = Math.exp(-Math.max(0, t - 0.5) * 0.7), k = 1 - freeze;
      const rock = (0.10 + 0.5 * calm) * k, out = 1 + 0.10 * ease(t / 0.6);
      P.set(Math.cos(f.a) * f.r * out, hop + (0.02 * Math.sin(t * 2.1 + f.ph) - 0.02) * k - 0.10 * freeze, Math.sin(f.a) * f.r * out);
      E.set((f.tx + Math.sin(t * 1.9 + f.ph) * 0.3) * rock + hop * 0.8 * Math.sin(f.ph), f.yaw + t * 0.05 * k, (Math.cos(t * 1.6 + f.ph * 1.3) * 0.32 - f.tx * 0.5) * rock + hop * 0.7 * Math.cos(f.ph));
      const s = f.s * open * (freeze > 0.8 ? 1 - (freeze - 0.8) * 5 : 1); S.set(s, s, s);
      floes.setMatrixAt(i, M.compose(P, Q.setFromEuler(E), S));
    }
    floes.instanceMatrix.needsUpdate = true;
    // the hands
    if (hands) {
      for (let i = 0; i < HANDS; i++) {
        const h = H[i], on = i < count;
        const up = on ? ease((t - h.wait) / 0.55) * (1 - ease((freeT - 0.05 * (i % 4)) / 0.42)) : 0, grab = ease((t - h.wait - 0.5) / 0.35);
        const pull = Math.sin(t * 2.3 + h.ph * 0.3) * 0.05, r = h.r - 0.16 * grab;
        P.set(Math.cos(h.a) * r, -1.35 + (0.95 + h.up) * up - 0.10 * grab + pull * up, Math.sin(h.a) * r);
        E.set(h.lean * (0.35 + grab) + 0.06 * Math.sin(t * 3.1 + h.ph), Math.atan2(-Math.cos(h.a), -Math.sin(h.a)) + 0.14 * Math.sin(t * 1.7 + h.ph) * (1 - 0.6 * grab), 0.10 * Math.sin(t * 2.6 + h.ph * 2), 'YXZ');
        const s = up > 0.001 ? h.s : 0.0001; S.set(s, s, s);
        hands.setMatrixAt(i, M.compose(P, Q.setFromEuler(E), S));
      }
      hands.instanceMatrix.needsUpdate = true;
    }
  }

  return {
    object: group, spring,
    get strength() { return strength; }, set strength(v) { strength = v; }, get active() { return t >= 0; },
    async init() {
      try {
        const { geometry } = await loadSculpt('drowned_arm');
        hands = new THREE.InstancedMesh(geometry, rim(new THREE.MeshStandardMaterial({ color: new THREE.Color(1.7, 1.8, 1.95), vertexColors: true, roughness: 0.34, metalness: 0.05 }), 0.8, 'pond-hand'), HANDS);
        hands.name = 'the drowned'; hands.frustumCulled = false; hands.castShadow = true; hands.visible = false; group.add(hands);
        for (let i = 0; i < HANDS; i++) hands.setMatrixAt(i, M.makeScale(0.0001, 0.0001, 0.0001));
      } catch (e) { G.report?.('world/pondtrap', e); }
    },
    fixed(dt) {
      if (creak > 0) creak -= dt;
      if (t < 0) return;
      t += dt; if (stage === 'free') freeT += dt;
      if (!voice && t > 0.55) { voice = true; audio('pondHands', { pos: at.set(cx, 0.4, cz).clone(), near: 12, gain: 1 }); splash(0.25); }
      if (!said && t > 1.5) { said = true; if (G.speech?.say) G.speech.say('pond', { n: count }, 0, 'returned'); else G.bus.emit('boss:say', { text: 'Children... let go.', voice: 'frail', dur: 2.6 }); }
      if (stage !== 'free' && (t > hold + 4 || (t > 1.2 && G.boss && !G.boss.staggered))) free();
      if (stage === 'free' && freeT > (quick ? 1.1 : 4.3)) { clear(false); strength = 1; warned = false; }
    },
    update(dt) { if (t >= 0) place(dt); },
    reset() { clear(); strength = 1; warned = false; used = 0; creak = 0; freeT = 0; },
    state(now) {
      if (t < 0) return;
      if (now === 'transition' || now === 'won') { free(); quick = true; }       // his rage (or his end) is stronger than their hands
      else if (now !== 'fight' && now !== 'dead') clear();
    },
  };
}
