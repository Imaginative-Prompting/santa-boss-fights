// Spring chains for everything on Saint Nicholas that hangs: coat skirt, cape, beard, the hat with its bell, the List.
// Particles live in world space, so running, leaping and turning throw the cloth about by themselves.
import * as THREE from 'three';
const TAU = Math.PI * 2, lerp = (a, b, t) => a + (b - a) * t, clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// these mirror tools/santa/parts.mjs (the surfaces the cloth was built on, without their folds)
const skirtP = (v, a) => { const c = Math.cos(a), s = Math.sin(a), rx = lerp(0.535, 0.80, Math.pow(v, 0.8)), rz = c > 0 ? lerp(0.565, 0.86, Math.pow(v, 0.85)) : lerp(0.42, 0.80, Math.pow(v, 0.8)); return [s * rx, lerp(1.74, 0.37, v), 0.045 + c * rz]; };
const capeP = (v, u) => { const w = lerp(0.60, 1.08, Math.pow(v, 0.75)), a = u * lerp(1.30, 0.95, v), y = lerp(2.60, 0.16, v) - 0.12 * u * u * (1 - v), zb = -lerp(0.43, 0.88, Math.pow(v, 1.15)); return [Math.sin(a) * w * 1.02 / Math.max(0.6, Math.sin(lerp(1.30, 0.95, v))), y, zb * (0.35 + 0.65 * Math.cos(a * 0.9))]; };
const beardZ = [0.300, 0.44, 0.555, 0.635, 0.60], bz = y => { const t = clamp((2.98 - y) / 1.02, 0, 1) * 4, i = Math.min(3, Math.floor(t)); return lerp(beardZ[i], beardZ[i + 1], t - i); };

export function buildChains({ group, bones, rest, addFree }) {
  const chains = [];
  const chain = (names, pts, anchor, o) => {
    const c = { names, anchor: bones[anchor], n: pts.length, ...o }; const a = rest[anchor];
    c.local = pts.map(p => V(...p).sub(a)); c.bones = names.map((n, i) => addFree(n, pts[i])); c.p = pts.map(p => V(...p)); c.q = pts.map(p => V(...p)); c.t = pts.map(() => V());
    c.len = pts.map((p, i) => (i ? V(...p).distanceTo(V(...pts[i - 1])) : 0)); c.dir = pts.slice(0, -1).map((p, i) => V(...pts[i + 1]).sub(V(...p)).normalize()); chains.push(c); return c;
  };
  const skirts = [], capes = [];
  for (let i = 0; i < 10; i++) { const a = lerp(0.17, TAU - 0.17, i / 9); skirts.push(chain([0, 1, 2].map(k => `skirt${i}_${k}`), [0, 1 / 3, 2 / 3, 1].map(v => skirtP(v, a)), 'hips', { k: [0, 0.10, 0.045, 0.030], damp: 0.955, g: 7, wind: 0.5, legs: 0.285, floor: 0.06 })); }
  for (let i = 0; i < 6; i++) { const u = i / 5 * 2 - 1; capes.push(chain([0, 1, 2, 3].map(k => `cape${i}_${k}`), [0, 0.25, 0.5, 0.75, 1].map(v => capeP(v, u)), 'chest', { k: [0, 0.055, 0.016, 0.009, 0.006], damp: 0.968, g: 8, wind: 1.0, legs: 0.25, back: 1, floor: 0.05 })); }
  const by = [2.90, 2.62, 2.34, 2.02];
  for (const [s, x] of [['L', 0.13], ['C', 0], ['R', -0.13]]) chain([1, 2, 3].map(k => `beard${s}${k}`), by.map((y, i) => [x * lerp(1, 0.7, i / 3), y, bz(y) - Math.abs(x) * 0.12]), 'head', { k: [0, 0.10, 0.050, 0.030], damp: 0.94, g: 7, wind: 0.35, belly: 1 });
  chain(['hat1', 'hat2', 'hat3', 'hat4', 'hatBell'], [[0.060, 3.58, 0.0], [0.245, 3.585, -0.15], [0.333, 3.44, -0.198], [0.382, 3.25, -0.200], [0.398, 3.10, -0.185], [0.400, 2.97, -0.183]], 'head', { k: [0, 0.35, 0.10, 0.045, 0.030, 0.030], damp: 0.962, g: 9, wind: 0.3, skull: 1, keep: 0.45 });
  const L = chain([0, 1, 2, 3, 4, 5].map(k => `list${k}`), [0, 1, 2, 3, 4, 5, 6].map(i => [0.47, 1.70 - i * 0.27, 0.50]), 'hips', { k: [0, 0.03, 0.02, 0.012, 0.010, 0.008, 0.008], damp: 0.95, g: 8, wind: 0.9, coat: 1, floor: 0.05 });
  void L;
  const across = []; for (const S of [skirts, capes]) for (let c = 0; c < S.length - 1; c++) for (let i = 1; i < S[c].n; i++) across.push([S[c], S[c + 1], i, S[c].p[i].distanceTo(S[c + 1].p[i])]);

  const _v = V(), _d = V(), _w = V(), _a = V(), _b = V(), Q = new THREE.Quaternion(), QA = new THREE.Quaternion(), M = new THREE.Matrix4(), inv = new THREE.Matrix4(), ONE = V(1, 1, 1), wind = V(0.8, 0, 0.3), last = V(), hipsMat = new THREE.Matrix4(), hipsInv = new THREE.Matrix4();
  const legs = [['legL', 'shinL'], ['shinL', 'footL'], ['legR', 'shinR'], ['shinR', 'footR']].map(([a, b]) => [bones[a], bones[b], V(), V()]);
  const belly = V(), mantle = V(), collar = V(), back = V(), skull = V(), shL = V(), shR = V(), SHL = V(0.38, 2.50, -0.05).sub(rest.chest), SHR = V(-0.38, 2.50, -0.05).sub(rest.chest), BELLY = V(0, 2.0, 0.10).sub(rest.spine), BACK = V(0, 2.40, -0.02).sub(rest.chest), MANTLE = V(0, 2.30, 0.0).sub(rest.chest), COLLAR = V(0, 2.55, 0.0).sub(rest.chest), SKULL = V(0, 3.14, 0.12).sub(rest.head);
  let acc = 0, t = 0, first = true;
  const push = (p, c, r) => { _d.subVectors(p, c); const l = _d.length(); if (l < r && l > 1e-5) p.addScaledVector(_d, (r - l) / l); };
  const pushSeg = (p, a, b, r) => { _d.subVectors(b, a); const h = clamp(_v.subVectors(p, a).dot(_d) / Math.max(1e-6, _d.lengthSq()), 0, 1); _w.copy(a).addScaledVector(_d, h); push(p, _w, r); };
  // how far out the front left of the coat really hangs right now, at this height and angle: the List rides on it
  const coat = new Float32Array(36), _c = V();
  function readCoat() { for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) { _c.copy(skirts[k].p[j]).applyMatrix4(hipsInv); const o = (k * 4 + j) * 3, x = _c.x, z = _c.z - 0.045; coat[o] = _c.y; coat[o + 1] = Math.hypot(x, z); coat[o + 2] = Math.atan2(x, z); } }
  function coatAt(y, a) { let best = 0; for (let k = 0; k < 3; k++) for (let j = 0; j < 3; j++) { const o = (k * 4 + j) * 3, y0 = coat[o], y1 = coat[o + 3]; if (y > y0 || y < y1 || y0 - y1 < 1e-3) continue; const t = (y0 - y) / (y0 - y1), da = Math.abs(lerp(coat[o + 2], coat[o + 5], t) - a); if (da < 0.8) best = Math.max(best, lerp(coat[o + 1], coat[o + 4], t) - da * 0.12); } return Math.min(best, 1.35); }
  function step(dt) {
    t += dt; const h2 = dt * dt;
    for (const c of chains) {
      const gust = (0.5 + 0.5 * Math.sin(t * 1.3 + c.p[0].x) + 0.4 * Math.sin(t * 3.1 + c.p[0].z * 2)) * c.wind;
      for (let i = 1; i < c.n; i++) { const p = c.p[i], q = c.q[i]; _v.subVectors(p, q); const l = _v.length(), mx = 0.42; if (l > mx) _v.multiplyScalar(mx / l); q.copy(p); p.addScaledVector(_v, c.damp); p.y -= c.g * h2; p.addScaledVector(wind, gust * h2 * (i / c.n) * 3); p.lerp(c.t[i], c.k[i] * c.hold); }
    }
    for (let it = 0; it < 3; it++) {
      for (const [A, B, i, L0] of across) { const a = A.p[i], b = B.p[i]; _d.subVectors(b, a); const l = _d.length() || 1e-5, e = (l - L0) / l * 0.28; a.addScaledVector(_d, e); b.addScaledVector(_d, -e); }
      for (const c of chains) for (let i = 1; i < c.n; i++) { const p = c.p[i], o = c.p[i - 1];
        if (c.legs) for (const [, , a, b] of legs) pushSeg(p, a, b, c.legs);
        if (c.back) { push(p, back, 0.50); push(p, belly, 0.52); } if (c.belly) { push(p, belly, 0.60 - i * 0.012); push(p, mantle, 0.58); push(p, collar, 0.50); } if (c.skull) { push(p, skull, 0.27); push(p, back, 0.52); if (i > 2) { push(p, shL, 0.45); push(p, shR, 0.45); } }
        if (c.coat) { if (i === 1) readCoat(); _a.copy(p).applyMatrix4(hipsInv); const v = clamp((1.74 - _a.y) / 1.37, 0, 1), s = skirtP(v, Math.atan2(_a.x, _a.z)); let r0 = Math.hypot(s[0], s[2] - 0.045) + 0.075 + 0.075 * clamp((v - 0.70) / 0.2, 0, 1); const x = _a.x, z = _a.z - 0.045, r = Math.hypot(x, z) || 1e-4; if (_a.y > 0.2) r0 = Math.max(r0, coatAt(_a.y, Math.atan2(x, z)) + 0.07); if (r < r0 && _a.y > 0.2) { _a.x = x * r0 / r; _a.z = 0.045 + z * r0 / r; p.copy(_a.applyMatrix4(hipsMat)); } }
        if (c.floor && p.y < c.floor + group.position.y) p.y = c.floor + group.position.y;
        _d.subVectors(p, o);
        // however hard he bows or drops, the cape swings no higher than this (75 degrees from hanging, or flat along his back): never up over his hat
        if (c.back) { const up = Math.max(-0.26, (c.t[i].y - c.t[i - 1].y) / c.len[i] + 0.06) * c.len[i]; if (_d.y > up) _d.y = up; }
        const l = _d.length() || 1e-5; p.copy(o).addScaledVector(_d, c.len[i] / l); }
    }
  }
  function anchors() {
    hipsMat.copy(bones.hips.matrixWorld).multiply(M.makeTranslation(-rest.hips.x, -rest.hips.y, -rest.hips.z)); hipsInv.copy(hipsMat).invert();
    for (const c of chains) { const m = c.anchor.matrixWorld, up = m.elements[5]; c.hold = Math.max(c.keep || 0.04, clamp((up - 0.25) / 0.62, 0, 1)); // tipped over, cloth stops keeping its shape and simply hangs
      for (let i = 0; i < c.n; i++) c.t[i].copy(c.local[i]).applyMatrix4(m); c.p[0].copy(c.t[0]); c.q[0].copy(c.t[0]); }
    for (const c of chains) if (c.belly) { collar.copy(COLLAR).applyMatrix4(bones.chest.matrixWorld); const p = c.p[0]; push(p, collar, 0.485); _v.subVectors(p, c.t[0]).clampLength(0, 0.08); p.copy(c.t[0]).add(_v); c.q[0].copy(p); }
    for (const l of legs) { l[2].setFromMatrixPosition(l[0].matrixWorld); l[3].setFromMatrixPosition(l[1].matrixWorld); }
    belly.copy(BELLY).applyMatrix4(bones.spine.matrixWorld); back.copy(BACK).applyMatrix4(bones.chest.matrixWorld); mantle.copy(MANTLE).applyMatrix4(bones.chest.matrixWorld); shL.copy(SHL).applyMatrix4(bones.chest.matrixWorld); shR.copy(SHR).applyMatrix4(bones.chest.matrixWorld); skull.copy(SKULL).applyMatrix4(bones.head.matrixWorld);
  }
  function write() {
    inv.copy(group.matrixWorld).invert();
    for (const c of chains) { c.anchor.getWorldQuaternion(QA); for (let i = 0; i < c.bones.length; i++) { const j = Math.min(i, c.dir.length - 1); _a.copy(c.dir[j]).applyQuaternion(QA); _b.subVectors(c.p[j + 1], c.p[j]).normalize(); Q.setFromUnitVectors(_a, _b).multiply(QA); M.compose(c.p[i], Q, ONE); c.bones[i].matrix.multiplyMatrices(inv, M); } }
  }
  return {
    chains, wind,
    reset() { first = true; },
    update(dt, w) {
      if (w) wind.copy(w); anchors(); _v.setFromMatrixPosition(group.matrixWorld);
      if (first || _v.distanceTo(last) > 3) { first = false; for (const c of chains) for (let i = 0; i < c.n; i++) { c.p[i].copy(c.t[i]); c.q[i].copy(c.t[i]); } acc = 0; for (let i = 0; i < 40; i++) step(1 / 60); }
      last.copy(_v); acc = Math.min(acc + dt, 0.05); while (acc >= 1 / 90) { step(1 / 60 * 0.8); acc -= 1 / 90; }
      write();
    },
  };
}
