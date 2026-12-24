// @module key=flask order=27
// The cocoa flask: a round pilgrim flask of dented pewter in a leather harness, corked, on the belt at the knight's left front.
// One mesh, one draw call. The slit in its face is the fuel gauge: the cocoa behind it sinks with every drink.
// Local space: origin = middle of the body (where the hand holds it), +Y = mouth of the flask, +Z = its face.
import * as THREE from 'three';
import { Builder, lin, seeded } from './geo.js';
import { createSwordMaterial } from './sword.js';

const R = 0.066, T = 0.034, MOUTH = 0.112;            // body radius, half thickness, height of the mouth
// It hangs by its neck from the belt. The plate on his left thigh comes up in every stance: the flask then lies on that plate.
const BELT = new THREE.Vector3(0.138, 0.036, 0.158), LEN = 0.098;                              // the hook on the belt (from the hips joint), hook to middle of the body
const PLATE = new THREE.Vector3(0.040, -0.085, 0.122), FACE = new THREE.Vector3(0.602, 0.160, 0.782);      // middle and direction of the thigh plate, from the thigh joint
const clamp01 = (v) => v < 0 ? 0 : v > 1 ? 1 : v;

function build() {
  const b = new Builder(), pewter = lin('#6d7687'), dark = lin('#3b414d'), cork = lin('#8a6a46'), hide = lin('#3a2a1e'), brass = lin('#8f6c34');
  const rnd = seeded(11), dents = []; for (let i = 0; i < 9; i++) { const a = rnd() * 6.28, r = R * Math.sqrt(rnd()) * 0.85; dents.push([Math.cos(a) * r, Math.sin(a) * r, 0.010 + rnd() * 0.014, 0.0012 + rnd() * 0.0022, rnd() < 0.7 ? 1 : -1]); }
  const X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
  // depth of the face at x, y: a flat lens with a raised middle field and a few dents
  const face = (x, y, side) => {
    const q = Math.min(1, Math.hypot(x, y) / R); let z = T * Math.pow(1 - q * q, 0.42); z += 0.0022 * (q < 0.60 ? 1 : q < 0.66 ? (0.66 - q) / 0.06 : 0);
    for (const d of dents) if (d[4] === side) { const e = Math.hypot(x - d[0], y - d[1]) / d[2]; if (e < 1) z -= d[3] * (1 - e * e) * (1 - e * e); }
    return z;
  };
  for (const side of [1, -1]) b.grid(30, 10, (u, v, o) => { const a = u * Math.PI * 2, r = R * Math.sin(v * Math.PI / 2); const x = Math.cos(a) * r, y = Math.sin(a) * r; o.set(x, y, side * face(x, y, side)); },
    { col: pewter, mat: [0.42, 0.95], outward: (p, o) => o.set(p.x * 0.3, p.y * 0.3, side), colFn: (u, v, p) => { const q = Math.hypot(p.x, p.y) / R, k = (0.72 + 0.28 * Math.sin(p.x * 210 + Math.sin(p.y * 160) * 2)) * (q > 0.58 && q < 0.68 ? 0.45 : 1); return [pewter[0] * k, pewter[1] * k, pewter[2] * k]; } });
  b.wire((t, o) => { const a = t * Math.PI * 2; o.set(Math.cos(a) * R, Math.sin(a) * R, 0); }, 0.0042, { n: 32, seg: 5, col: dark, mat: [0.5, 0.9], closed: true });
  // neck, lip, cork
  b.lathe([[0.0225, R - 0.006], [0.0165, R + 0.010], [0.0150, R + 0.026], [0.0190, R + 0.028], [0.0190, R + 0.034], [0.0150, R + 0.036], [0.0128, R + 0.034]], 14, { col: pewter, mat: [0.36, 0.95], sz: 0.92 });
  b.lathe([[0.0124, R + 0.030], [0.0138, R + 0.046], [0.0118, R + 0.049], [0, R + 0.049]], 10, { col: cork, mat: [0.95, 0] });
  // harness: a strap round the rim, one across the back, buckle, loops up to the belt
  b.bar((t, o) => { const a = (-0.36 + t * 1.72) * Math.PI - Math.PI / 2 - Math.PI * 0.5; o.set(Math.cos(a) * (R + 0.0062), Math.sin(a) * (R + 0.0062), 0); }, () => [0.0085, 0.0022], Z, new THREE.Vector3(0.0001, 1, 0), { n: 26, col: hide, mat: [0.72, 0], colFn: (u, v) => { const k = 0.75 + 0.25 * Math.sin(v * 60); return [hide[0] * k, hide[1] * k, hide[2] * k]; } });
  for (const s of [1, -1]) b.bar((t, o) => o.set(s * (R * 0.66 + 0.006 * Math.sin(t * 3.1)), R * 0.72 + t * 0.052, -0.006 - t * 0.012), () => [0.0075, 0.0018], X, Z, { n: 3, col: hide, mat: [0.72, 0] });
  b.wire((t, o) => { const a = t * Math.PI * 2; o.set(R * 0.66 + Math.cos(a) * 0.0095, R * 0.72 + 0.024 + Math.sin(a) * 0.0085, 0.001); }, 0.0018, { n: 10, seg: 4, col: brass, mat: [0.42, 1], closed: true });
  // the slit (ext.x marks the glass, ext.y its height 0..1) and its frame
  const front = (x, y) => face(x, y, 1);
  b.grid(2, 10, (u, v, o) => { const x = (u - 0.5) * 0.0078, y = -0.034 + v * 0.068; o.set(x, y, front(x, y) + 0.0008); }, { col: [0.03, 0.014, 0.006], mat: [0.16, 0], outward: (p, o) => o.set(0, 0, 1), extFn: (u, v) => [1, v, Math.abs(u - 0.5) * 2] });
  b.wire((t, o) => { const a = t * Math.PI * 2, c = Math.cos(a), k = Math.sin(a); o.set(Math.sign(c) * Math.min(0.0052, Math.abs(c) * 0.02), k * 0.0372, 0); o.z = front(o.x, o.y) + 0.0006; }, 0.0014, { n: 24, seg: 4, col: pewter, mat: [0.34, 0.95], closed: true });
  // every triangle faces the way its normals say (it is drawn from both sides, and lit from the side it faces)
  const g = b.geometry(), id = g.index.array, P = g.attributes.position, N = g.attributes.normal, p = [0, 1, 2].map(() => new THREE.Vector3()), n = new THREE.Vector3(), m = new THREE.Vector3();
  for (let i = 0; i < id.length; i += 3) {
    m.set(0, 0, 0); for (let k = 0; k < 3; k++) { p[k].fromBufferAttribute(P, id[i + k]); m.add(n.fromBufferAttribute(N, id[i + k])); }
    if (n.subVectors(p[1], p[0]).cross(p[2].sub(p[0])).dot(m) < 0) { const t = id[i + 1]; id[i + 1] = id[i + 2]; id[i + 2] = t; }
  }
  return g;
}

export default function create(G) {
  const uniforms = { uFill: { value: 1 }, uGlow: { value: 1 }, uT: { value: 0 } };
  // the same iron shader as the sword and the lantern (one program for all three); the cocoa behind the slit is part of it
  const { material: mat } = createSwordMaterial({ engraved: false, shared: { uFill: uniforms.uFill, uCocoa: uniforms.uGlow, uSwTime: uniforms.uT, uFrost: { value: 0 } } });
  const mesh = new THREE.Mesh(build(), mat); mesh.castShadow = false; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'flask'; mesh.visible = false;
  G.scene.add(mesh); mesh.matrixAutoUpdate = false;

  const Y = new THREE.Vector3(0, 1, 0), YAW = Math.atan2(FACE.x, FACE.z), ax = new THREE.Vector3(), tm = new THREE.Matrix4();
  const pA = new THREE.Vector3(), pB = new THREE.Vector3(), qA = new THREE.Quaternion(), qB = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), mouth = new THREE.Vector3(), up = new THREE.Vector3();
  const swing = { x: 0, z: 0, vx: 0, vz: 0 }, last = new THREE.Vector3(), vel = new THREE.Vector3(), acc = new THREE.Vector3(), sq = new THREE.Quaternion(), se = new THREE.Euler();
  let inHand = 0, want = 0, sinceOut = 9, fill = 1, steam = 0, sip = 0, drunk = false, hips = null, grip = null, thigh = null;

  const node = (n) => { const p = G.player; if (!p) return null; const r = p.rig; return p.bones?.[n] || r?.bones?.[n] || r?.nodes?.[n] || p[n] || (p.group && p.group.getObjectByName(n)) || null; };
  const ev = (name) => {
    if (name === 'flaskOut') { want = 1; sinceOut = 0; drunk = false; } else if (name === 'flaskIn') want = 0;
    else if (name === 'sip') sip = 1; else if (name === 'sigh') G.fx?.burst?.('breath', mouth, { n: 4, speed: 0.6 });
  };
  G.bus.on('player:clip', (e) => { if (e) ev(e.name); });
  G.bus.on('player:heal', () => { sip = 1; drunk = true; });
  // struck while drinking: it is knocked from the mouth and the cocoa goes into the snow (the stain is made by the decals)
  G.bus.on('player:hurt', () => {
    if (inHand > 0.4 && want && !drunk) { G.fx?.burst?.('blood', mouth, { n: 16, speed: 2.8, color: 0x4a2810 }); G.fx?.burst?.('steam', mouth, { n: 4, size: 0.6 }); }
    if (want) want = 0;
  });

  const api = {
    mesh, uniforms, event: ev,
    reset() { want = inHand = 0; drunk = false; sinceOut = 9; fill = 1; sip = 0; hips = grip = thigh = null; swing.x = swing.z = swing.vx = swing.vz = 0; },
    update(dt) {
      const p = G.player; if (!p) return;
      const max = p.maxFlasks || 4, f = clamp01((p.flasks ?? max) / max); fill += (f - fill) * Math.min(1, dt * 5); uniforms.uFill.value = fill;
      // back to the belt at once when a roll, a blow or a hand cuts the drink short; in 'idle' only the empty flask is held up, for a moment
      if (want && p.state !== 'heal' && (p.state !== 'idle' || (sinceOut += dt) > 0.7)) want = 0;
      sip = Math.max(0, sip - dt * 1.4); uniforms.uGlow.value = 1 + sip * 2.2 + 0.08 * Math.sin(G.time * 5.3); uniforms.uT.value = G.time;
    },
    late(dt) {
      if (!hips) hips = node('hips'); if (!grip) grip = node('gripL') || node('handL'); if (!thigh) thigh = node('thighL');
      if (!hips) { mesh.visible = false; return; }
      mesh.visible = G.player?.group?.visible !== false;
      inHand += ((want && grip ? 1 : 0) - inHand) * Math.min(1, dt * 26); if (inHand < 0.002) inHand = 0; if (inHand > 0.998) inHand = 1;
      hips.updateWorldMatrix(true, false); hips.matrixWorld.decompose(pA, qA, one); one.set(1, 1, 1);
      // it dangles: a small damped pendulum driven by how the hip moves. x = bottom swings away from him, z = sideways
      pB.copy(BELT).applyQuaternion(qA).add(pA); if (dt > 1e-5) { vel.subVectors(pB, last).divideScalar(dt); if (vel.lengthSq() > 400) vel.set(0, 0, 0); acc.copy(vel).applyQuaternion(sq.copy(qA).invert()); last.copy(pB);
        const h = Math.min(dt, 1 / 30); swing.vx += ((-acc.z * 0.05 - swing.x) * 150 - swing.vx * 9) * h; swing.vz += ((-acc.x * 0.05 - swing.z) * 150 - swing.vz * 9) * h; swing.x = Math.max(0, Math.min(1.5, swing.x + swing.vx * h)); swing.z = Math.max(-0.4, Math.min(0.4, swing.z + swing.vz * h)); }
      if (thigh) {      // how far the plate lifts it: the angle at which the middle of the flask just clears the plate
        thigh.updateWorldMatrix(true, false); tm.copy(hips.matrixWorld).invert().multiply(thigh.matrixWorld);
        up.copy(PLATE).applyMatrix4(tm).sub(BELT); ax.copy(FACE).transformDirection(tm);
        const side = Math.hypot(ax.x, ax.z), gap = (0.042 + ax.dot(up)) / LEN;
        const lift = Math.min(1.5, Math.atan2(ax.y, side) + Math.asin(Math.max(-1, Math.min(1, gap))));
        if (lift > swing.x) { swing.x = lift; if (swing.vx < 0) swing.vx = 0; }
      }
      qA.multiply(sq.setFromAxisAngle(Y, YAW)).multiply(sq.setFromEuler(se.set(-swing.x, 0, swing.z)));
      pB.addScaledVector(up.copy(Y).applyQuaternion(qA), -LEN);
      if (inHand > 0 && grip) { grip.updateWorldMatrix(true, false); grip.matrixWorld.decompose(up, qB, one); one.set(1, 1, 1); pB.lerp(up, inHand); qA.slerp(qB, inHand); }
      mesh.matrix.compose(pB, qA, one); mesh.matrixWorldNeedsUpdate = true;
      mouth.set(0, MOUTH + 0.01, 0).applyMatrix4(mesh.matrix);
      if (inHand > 0.6 && fill > 0.01 && dt > 0) { steam += dt * 6; while (steam > 1) { steam -= 1; G.fx?.burst?.('steam', mouth, { n: 1, speed: 0.4, size: 0.055, life: 0.45, spread: 0.01 }); } }
    },
  };
  return api;
}
