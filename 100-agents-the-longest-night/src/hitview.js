// @module key=hitview order=90
// index.html?hit=1 draws what the fight really measures: red = his live attacks, gold = the ones a guard can turn away,
// white = your blade, blue = where you can be hit, green = where he can be hit. Without ?hit this does nothing.
import * as THREE from 'three';

export default function create(G) {
  if (!G.params?.has?.('hit')) return {};
  const MAX = 9000, pos = new Float32Array(MAX * 3), col = new Float32Array(MAX * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mesh = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, fog: false }));
  mesh.frustumCulled = false; mesh.renderOrder = 999; G.scene.add(mesh);
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), val = (x) => (typeof x === 'function' ? x() : x);
  let n = 0; const u = V(), v = V(), w = V(), p = V(), q = V(), c = [1, 1, 1];
  const line = (a, b) => { if (n + 2 > MAX) return; a.toArray(pos, n * 3); col.set(c, n * 3); n++; b.toArray(pos, n * 3); col.set(c, n * 3); n++; };
  function ringAt(o, ax, ay, r) { for (let i = 0; i < 16; i++) { const a = i / 16 * 6.2832, b = (i + 1) / 16 * 6.2832; p.copy(o).addScaledVector(ax, Math.cos(a) * r).addScaledVector(ay, Math.sin(a) * r); q.copy(o).addScaledVector(ax, Math.cos(b) * r).addScaledVector(ay, Math.sin(b) * r); line(p, q); } }
  function capsule(a, b, r, r2 = r) {
    w.subVectors(b, a); if (w.lengthSq() < 1e-6) w.set(0, 1, 0); w.normalize();
    u.set(Math.abs(w.y) > 0.9 ? 1 : 0, Math.abs(w.y) > 0.9 ? 0 : 1, 0).cross(w).normalize(); v.crossVectors(w, u);
    ringAt(a, u, v, r); ringAt(b, u, v, r2); ringAt(a, u, w, r); ringAt(b, u, w, r2);
    for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { p.copy(a).addScaledVector(u, x * r).addScaledVector(v, y * r); q.copy(b).addScaledVector(u, x * r2).addScaledVector(v, y * r2); line(p, q); }
  }
  const X = V(1, 0, 0), Z = V(0, 0, 1), o = V(), a = V(), b = V();
  const linger = [];     // a hit window is short: keep its picture for half a second
  function shape(k) {
    c[0] = k.col[0]; c[1] = k.col[1]; c[2] = k.col[2];
    for (const s of k.parts) {
      if (s.t === 'cap') capsule(s.a, s.b, s.r, s.r2);
      else if (s.t === 'ring') { ringAt(s.o, X, Z, s.r); o.copy(s.o); o.y += s.h; ringAt(o, X, Z, s.r); }
      else if (s.t === 'poly') for (let i = 0; i < s.pts.length; i++) line(s.pts[i], s.pts[(i + 1) % s.pts.length]);
    }
  }
  function snap(k) {
    const s = k.shape, out = { col: k.from === 'player' ? [1, 1, 1] : k.deflectable ? [1, 0.75, 0.2] : [1, 0.1, 0.1], parts: [], until: G.rtime + (k.from === 'player' ? 0.25 : 0.5) };
    if (s.k === 'seg') out.parts.push({ t: 'cap', a: k.a1.clone(), b: k.b1.clone(), r: s.r ?? 0.3, r2: s.rTip ?? s.r ?? 0.3 });
    else if (s.k === 'sphere') out.parts.push({ t: 'cap', a: k.a1.clone(), b: k.a1.clone(), r: s.r });
    else {
      const at = V().copy(val(s.c)); at.y += 0.05; const y = val(s.yaw) || 0;
      if (s.k === 'disc') out.parts.push({ t: 'ring', o: at, r: s.r, h: s.h ?? 1.6 });
      else if (s.k === 'ring') { out.parts.push({ t: 'ring', o: at, r: k.ringR, h: s.h ?? 0.7 }); out.until = 0; }
      else if (s.k === 'cone') { const pts = [at]; for (let i = 0; i <= 10; i++) { const t = y - s.arc / 2 + s.arc * i / 10; pts.push(V(at.x + Math.sin(t) * s.r, at.y, at.z + Math.cos(t) * s.r)); } out.parts.push({ t: 'poly', pts }); }
      else { const z = s.k === 'wave' ? (s.speed || 14) * k.t : 0, hz = s.k === 'wave' ? 0.5 : s.hz, sn = Math.sin(y), cs = Math.cos(y); out.parts.push({ t: 'poly', pts: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => V(at.x + i * s.hx * cs + (z + j * hz) * sn, at.y, at.z - i * s.hx * sn + (z + j * hz) * cs)) }); }
    }
    return out;
  }
  return {
    fixed() { for (const k of G.combat?.active || []) linger.push(snap(k)); },
    late() {
      n = 0;
      for (let i = linger.length - 1; i >= 0; i--) if (linger[i].until < G.rtime) { if (linger[i].until === 0 && linger[i].seen !== true) linger[i].seen = true; else linger.splice(i, 1); }
      for (const k of linger) shape(k);
      const pl = G.player, bo = G.boss;
      if (pl?.pos) { c[0] = pl.iframes ? 0.2 : 0.3; c[1] = pl.iframes ? 1 : 0.6; c[2] = 1; a.set(pl.pos.x, pl.pos.y + 0.3, pl.pos.z); b.set(pl.pos.x, pl.pos.y + (pl.state === 'roll' ? 0.75 : 1.5), pl.pos.z); capsule(a, b, 0.3); }
      c[0] = 0.2; c[1] = 0.9; c[2] = 0.3; for (const h of bo?.hurtboxes || []) capsule(h.a, h.b, h.r);
      geo.setDrawRange(0, n); geo.attributes.position.needsUpdate = geo.attributes.color.needsUpdate = true;
    },
    reset() { linger.length = 0; },
  };
}
