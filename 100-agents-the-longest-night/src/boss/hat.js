// @module key=bossHat order=346
// A blow at the right moment takes his hat. It spins away, lands in the snow and stays there for the rest of the fight:
// a trophy you can kick about. Under it: a bald crown, sewn up by hand, and two antlers sawn off close to the skull.
// Whoever is good enough to see that in the first half knows what is coming in the second. A new attempt: it's back on.
//   G.bossHat.off   G.bossHat.pos   G.bossHat.knock(dir, power)      bus: hat:off {pos, dir}   hat:land {pos}   hat:kick {pos, by}
import * as THREE from 'three';
import { loadSculpt } from '../sculpt.js';
import { groundHeight } from '../world/terrain.js';

const REST = [0, 3.70, 0.08], PIVOT = [0, 4.10, 0.03]; // head joint, and the middle of the hat's opening (bind pose, metres)
const RADIUS = 0.27, UP = [0, 1, 0], clamp = (x, a, b) => (x < a ? a : x > b ? b : x);

export default function create(G) {
  const obj = new THREE.Group(), squash = new THREE.Group(); obj.name = 'bossHatLoose'; obj.add(squash); obj.visible = false; G.scene.add(obj);
  const v = new THREE.Vector3(), spin = new THREE.Vector3(), q = new THREE.Quaternion(), q0 = new THREE.Quaternion(), goal = new THREE.Quaternion(), m4 = new THREE.Matrix4();
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), off = new THREE.Vector3(PIVOT[0] - REST[0], PIVOT[1] - REST[1], PIVOT[2] - REST[2]);
  const lists = []; let shells = [], mode = 'on', flat = 1, flatTo = 1, flatV = 0, bounces = 0, still = 0, hush = 0, heard = false, hot = 0, spark = 0, staged = false;

  const api = {
    off: false, pos: obj.position, mesh: obj,
    async init() {
      for (let i = 0, n = 0; i < 400 && n < 40 && !G.bossBody?.shells; i++, n += G.bossBody?.ready ? 1 : 0) await new Promise((r) => setTimeout(r, 15)); // his body first: the very same index lists and material
      const g = G.bossBody?.meshes?.boss_head?.geometry || (await loadSculpt('boss_head')).geometry, parts = (g.userData.groups || []).filter((p) => /^hat/.test(p.name)); if (!parts.length || !g.index) return;
      const v0 = Math.min(...parts.map((p) => p.v0)), v1 = Math.max(...parts.map((p) => p.v0 + p.vn)), mine = (i) => i >= v0 && i < v1;
      // every index list he may be drawn with: remember which triangles are hat
      for (const a of new Set([g.index, g.userData.midIndex, g.userData.shadowIndex])) {
        if (!a) continue; const s = a.array, at = []; for (let i = 0; i < s.length; i += 3) if (mine(s[i])) at.push(i);
        if (at.length) { const lo = at[0], hi = at[at.length - 1] + 3; lists.push({ a, at, lo, hi, was: s.slice(lo, hi) }); }
      }
      // the same triangles once more as a thing of its own; the vertices keep their bind-pose place, the material's grain hangs on it
      const h = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color', 'aMat', 'aGlow', 'skinIndex', 'skinWeight']) { const a = g.attributes[k]; if (a) h.setAttribute(k, new THREE.BufferAttribute(a.array.slice(v0 * a.itemSize, v1 * a.itemSize), a.itemSize, a.normalized)); }
      const src = lists[0], idx = new Uint16Array(src.at.length * 3); src.at.forEach((i, k) => { for (let c = 0; c < 3; c++) idx[k * 3 + c] = src.a.array[i + c] - v0; }); h.setIndex(new THREE.BufferAttribute(idx, 1)); h.computeBoundingSphere();
      let mat = G.bossBody?.meshes?.boss_head?.material; if (!mat) try { mat = (await import('./materials.js')).bossMaterials(G).body; } catch { mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }); }
      // skinned like his body, only that every bone is one and the same: the hat. So it wears his very shaders, nothing new to compile
      const seat = new THREE.Object3D(), his = G.bossBody?.meshes?.boss_head?.skeleton, one = new THREE.Matrix4(); seat.position.set(-PIVOT[0], -PIVOT[1], -PIVOT[2]); squash.add(seat);
      const skel = his && new THREE.Skeleton(his.bones.map(() => seat), his.bones.map(() => new THREE.Matrix4())), ball = h.boundingSphere.clone(); ball.radius += 0.1;
      const make = (geo, m) => { const o = skel ? new THREE.SkinnedMesh(geo, m) : new THREE.Mesh(geo, m); if (skel) { o.bind(skel, one); o.boundingSphere = ball; } o.userData.noDamage = true; o.receiveShadow = true; seat.add(o); return o; };
      // What he lost is out of it: his fire, the flash of a blow and his end don't touch it. Same shader, its own values.
      const own = (m) => { const kept = m.userData; m.userData = {}; const c = m.clone(); m.userData = kept; c.userData = { camFade: kept.camFade }; if (m.defines) c.defines = { ...m.defines };
        c.onBeforeCompile = (s, r) => { m.onBeforeCompile.call(c, s, r); for (const k of ['uBDissolve', 'uBGold', 'uBHit', 'uBEmber', 'uDisK']) if (s.uniforms[k]) s.uniforms[k] = { value: 0 }; }; c.customProgramCacheKey = () => m.customProgramCacheKey(); return c; };
      const mesh = make(h, own(mat)); mesh.name = 'bossHatMesh'; mesh.castShadow = true;
      if (skel) for (const f of G.bossBody.shells || []) if (/boss_head/.test(f.name)) { const o = make(f.geometry, own(f.material)); o.name = 'bossHatFur'; o.renderOrder = f.renderOrder; }
      api.ready = true;
    },
    /** Knock it off. dir = where the blow goes. */
    knock(dir, power = 1) {
      const head = G.bossBody?.bones?.head; if (!api.ready || api.off || !head) return false;
      wear(false); api.off = true; head.updateWorldMatrix(true, false); m4.copy(head.matrixWorld); obj.position.copy(off).applyMatrix4(m4); obj.quaternion.setFromRotationMatrix(m4.extractRotation(m4)); squash.scale.set(1, 1, 1); flat = flatTo = 1; flatV = 0;
      const dx = dir?.x || 0, dz = dir?.z || 0, l = Math.hypot(dx, dz) || 1; v.set(dx / l * 4.2 * power, 5.6 + 0.8 * power, dz / l * 4.2 * power); X.set(-dz / l, 0, dx / l); spin.copy(X).multiplyScalar(-6.5).addScaledVector(Y.set(0, 1, 0), 3.5); // it turns over backwards
      mode = 'fly'; bounces = 0; still = 0; obj.visible = true; hot = G.boss?.phase >= 2 ? 1.6 : 0; G.fx?.burst?.('snow', obj.position, { n: 14, speed: 2.4, dir: UP }); G.audio?.play?.('hatOff', { pos: obj.position, near: 10 });
      G.bus.emit('hat:off', { pos: obj.position, dir: { x: dx / l, y: 0, z: dz / l } }); return true;
    },
    reset() { if (api.off) wear(true); api.off = heard = staged = false; mode = 'on'; obj.visible = false; hush = 0; },
  };

  function wear(on) {
    for (const L of lists) { const s = L.a.array; if (on) s.set(L.was, L.lo); else for (const i of L.at) s[i] = s[i + 1] = s[i + 2] = 0; L.a.needsUpdate = true; }
    if (!shells.length) shells = (G.bossBody?.shells || []).filter((m) => /boss_head/.test(m.name)); for (const m of shells) if (on) m.visible = m.userData.worn ?? true; else { m.userData.worn = m.visible; m.visible = false; }
  }

  function settle() { // on its side: the opening looks sideways, the front of the band up
    mode = 'lie'; q0.copy(obj.quaternion); Y.set(0, 1, 0).applyQuaternion(q0); Y.y = 0; if (Y.lengthSq() < 0.02) Y.set(1, 0, 0); Y.normalize(); Y.y = 0.10; Y.normalize(); Z.set(0, 1, 0).addScaledVector(Y, -Y.y).normalize(); X.crossVectors(Y, Z); goal.setFromRotationMatrix(m4.makeBasis(X, Y, Z)); still = 0;
  }

  const ground = (p) => groundHeight(p.x, p.z) || 0;
  api.fixed = (dt) => {
    if (mode === 'on' || !(dt > 0)) return; const p = obj.position; if (hush > 0) hush -= dt;
    if (mode === 'fly') {
      v.y -= 12.5 * dt; v.multiplyScalar(Math.exp(-0.55 * dt)); p.addScaledVector(v, dt); const w = spin.length(); if (w > 1e-3) obj.quaternion.premultiply(q.setFromAxisAngle(X.copy(spin).divideScalar(w), w * dt));
      if (hot > 0) { hot -= dt; if ((spark += dt) > 0.05) { spark = 0; G.fx?.burst?.('embers', p, { n: 3, speed: 0.8, dir: UP }); } } // torn off the burning antlers
      const R = 23.4, d = Math.hypot(p.x, p.z); if (d > R) { p.x *= R / d; p.z *= R / d; const vn = (v.x * p.x + v.z * p.z) / R; if (vn > 0) { v.x -= 1.4 * vn * p.x / R; v.z -= 1.4 * vn * p.z / R; } }
      const y = ground(p) + RADIUS * 0.85; if (p.y < y) {
        p.y = y; const hit = -v.y; if (hit > 1) { G.fx?.burst?.('snow', p, { n: 12, speed: 1.5, dir: UP }); G.snow?.stamp?.(p.x, p.z, 0.34, 0.10); }
        if (!bounces) { G.audio?.play?.('hatLand', { pos: p, near: 8 }); G.bus.emit('hat:land', { pos: p }); }
        v.y = hit * 0.24; v.x *= 0.5; v.z *= 0.5; spin.multiplyScalar(0.45); if (++bounces > 2 || hit < 1.6) { v.set(0, 0, 0); settle(); }
      }
      return;
    }
    // lying there
    if (still < 1) { still = Math.min(1, still + dt * 3.2); const k = still * still * (3 - 2 * still); obj.quaternion.slerpQuaternions(q0, goal, k); } p.y += (ground(p) + RADIUS * 0.82 * (0.35 + 0.65 * flat) - p.y) * (1 - Math.exp(-dt * 12));
    if (staged) return; flatTo = 1; const pl = G.player, b = G.boss;
    if (pl?.pos) { const dx = p.x - pl.pos.x, dz = p.z - pl.pos.z, d = Math.hypot(dx, dz); const sp = pl.vel ? Math.hypot(pl.vel.x, pl.vel.z) : 0;
      if (d < 0.75 && sp > 4.2 && hush <= 0) { kick(dx, dz, d, 2.6 + sp * 0.35, 'player'); return; } if (d < 0.6) flatTo = 0.5; }
    if (b?.pos && !b.hidden) { const dx = p.x - b.pos.x, dz = p.z - b.pos.z, d = Math.hypot(dx, dz), sp = b.vel ? Math.hypot(b.vel.x, b.vel.z) : 0; if (d < 1.25) { if (sp > 3.5 && hush <= 0) { kick(dx, dz, d, 3 + sp * 0.3, 'boss'); return; } flatTo = 0.3; } }
    flatV += ((flatTo - flat) * 160 - flatV * 17) * dt; flat = clamp(flat + flatV * dt, 0.22, 1.12); squash.scale.set(1 + (1 - flat) * 0.18, 1 + (1 - flat) * 0.10, flat);
  };
  function kick(dx, dz, d, speed, by) { d = d || 1; v.set(dx / d * speed, 2.4 + speed * 0.25, dz / d * speed); spin.set(dz / d * 5, 1.5, -dx / d * 5); mode = 'fly'; bounces = 0; hush = 0.5; flat = flatTo = 1; squash.scale.set(1, 1, 1); G.bus.emit('hat:kick', { pos: obj.position, by }); }

  // His last scene is played in the middle of the ring. Where the hat happened to lie it could stand in front of a lens, so at the
  // first cut it moves behind him: hidden while he kneels, and there beside his coat when the sun comes up.
  api.late = () => {
    if (staged || !api.off || G.state !== 'won' || !(G.kill?.t > (G.kill.beats?.cut ?? 0.95) + 0.05)) return;
    const b = G.boss?.pos, k = G.player?.pos, c = G.camera?.position; if (!b || !k || !c) return; staged = true;
    const l = Math.hypot(k.x - b.x, k.z - b.z) || 1, dx = (k.x - b.x) / l, dz = (k.z - b.z) / l, side = (c.x - b.x) * dz - (c.z - b.z) * dx < 0 ? -1 : 1;
    if (mode === 'fly') settle(); mode = 'lie'; still = 1; v.set(0, 0, 0); hot = 0; flat = 1; squash.scale.set(1, 1, 1); obj.quaternion.copy(goal);
    const p = obj.position; p.set(b.x - dx * 1.55 + dz * side * 0.8, 0, b.z - dz * 1.55 - dx * side * 0.8); p.y = ground(p) + RADIUS * 0.82;
  };

  // the first riposte takes it
  const on = (n, f) => G.bus?.on?.(n, (p) => f(p || {}));
  on('boss:riposte', (p) => { if (api.off || G.state !== 'fight') return; if (api.knock(p.dir, 1)) words(); });
  on('impact', (p) => { if (mode !== 'lie' || staged || !p.pos) return; const dx = obj.position.x - p.pos.x, dz = obj.position.z - p.pos.z, d = Math.hypot(dx, dz), r = (p.r || 2) + 1.2; if (d < r) kick(dx, dz, d, 2 + 4 * (1 - d / r) * (0.5 + (p.power || 0.5)), 'blast'); });
  function words() { // the line itself comes from speech.js, when the quill has written it down
    if (heard) return; heard = true; G.list?.note?.('tookHat'); G.bossFace?.look?.('surprise', 0.9); G.after?.(1.1, () => G.bossFace?.look?.('anger', 2.5));
  }
  return api;
}
