// @module key=bossBody order=22
// Saint Nicholas in the flesh: one skeleton, the sculpted body and head on it, fur grown over the trims.
// G.bossBody = { bones:{name:Bone, gripL, gripR}, skeleton, group, meshes:{boss_body, boss_head}, ready }
// Anyone may hang things on G.bossBody.bones.* from create() on; the sculpts themselves arrive in init().
import * as THREE from 'three';
import { loadSculpt, makeSkeleton, makeSkinned, remapSkin } from '../sculpt.js';
import { RIGS } from '../anim/rig.js';

const PARTS = ['boss_body', 'boss_head'];

export default function create(G) {
  const rig = RIGS.boss, names = rig.bones.map(b => b.name);
  const table = { bones: names, rest: rig.bones.map(b => b.rest), parents: rig.bones.map(b => (b.parent ? names.indexOf(b.parent) : -1)) };
  const skel = makeSkeleton(table), group = new THREE.Group(), meshes = {};
  group.name = 'bossBody'; group.add(skel.root);

  // Fists: weapons hang under gripR / gripL (origin = centre of the grip, +Y towards the tip, +Z where the knuckles point).
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
  for (const s of ['L', 'R']) {
    const g = rig.grip[s]; let n = skel.bones['grip' + s];
    if (!n) { n = new THREE.Object3D(); n.name = 'grip' + s; skel.bones['hand' + s].add(n); skel.bones['grip' + s] = n; }
    Y.fromArray(g.y); Z.fromArray(g.d); X.crossVectors(Y, Z).normalize();
    n.position.fromArray(g.pos); n.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z));
  }

  let F = null; const shells = [], last = {};
  // metres of fur by where it grows (bind pose): long on the mantle, short on hat and boots
  const furLength = (x, y, z) => y > 4.0 ? 0.035 : y > 2.72 && !(Math.abs(x) < 0.2 && z > 0.5) ? 0.115 : Math.abs(x) > 1.0 ? 0.075 : y < 1.2 ? 0.035 : 0.04;

  // What dangles from his belt: the loose end of the List (two links) and the ring of keys. Three spare skirt bones carry them.
  // Each link is a point mass on a stick in the world; the bone turns about the link's own hinge, not about its rest joint.
  // x, z: how far it may swing out of the vertical, as his hips see it. The page has to stay a page you can read.
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z), DOWN = V3(0, -1, 0), hipsRest = V3().fromArray(rig.rest.hips);
  const links = [
    { bone: 'coatBL', from: 'hips', hinge: V3(-0.04, 1.93, -0.85), len: 0.33, drag: 2.8, sail: 0.35, x: [-0.20, 0.20], z: [-0.50, 0.03] },
    { bone: 'coatBL2', from: 'coatBL', hinge: V3(-0.04, 1.6, -0.862), len: 0.33, drag: 3.4, sail: 0.45, x: [-0.16, 0.16], z: [-0.42, 0.12] },
    { bone: 'coatSR', from: 'hips', hinge: V3(-0.665, 2.05, 0.345), len: 0.3, drag: 1.1, sail: 0.05, x: [-0.75, 0.2], z: [-0.7, 0.7] },
  ].filter(l => skel.bones[l.bone]).map(l => ({ ...l, o: skel.bones[l.bone], rest: V3().fromArray(rig.rest[l.bone]), base: l.from === 'hips' ? hipsRest : V3().fromArray(rig.rest[l.from]), p: V3(), v: V3(), at: V3(), old: V3(), ready: false }));
  const wq = new THREE.Quaternion(), iq = new THREE.Quaternion(), dir = V3(), tmp = V3(), now = V3(), clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  let owed = 0;
  function dangle(dt) {
    owed = Math.min(owed + dt, 0.05); if (owed < 0.003 && links[0]?.ready) return; dt = owed; owed = 0; // in a hit freeze time stands still: wait, or every millimetre turns into speed
    skel.bones.hips.updateWorldMatrix(true, false);
    for (const l of links) {
      const parent = l.o.parent; if (parent !== skel.bones.hips) parent.updateWorldMatrix(false, false);
      parent.getWorldQuaternion(wq); iq.copy(wq).invert();
      l.at.copy(l.hinge).sub(l.base).applyMatrix4(parent.matrixWorld);
      if (!l.ready || l.at.distanceToSquared(l.old) > 2.2) { l.p.copy(l.at).addScaledVector(DOWN, l.len); l.v.set(0, 0, 0); l.old.copy(l.at); l.ready = true; }
      const n = dt > 0 ? Math.min(4, Math.ceil(dt * 150)) : 0, h = n ? dt / n : 0, w = G.wind;
      for (let i = 0; i < n; i++) {
        now.lerpVectors(l.old, l.at, (i + 1) / n);
        l.v.y -= 9.8 * h; if (w) { l.v.x += clamp(w.x || 0, -8, 8) * l.sail * h; l.v.z += clamp(w.z || 0, -8, 8) * l.sail * h; }
        l.v.multiplyScalar(Math.exp(-l.drag * h)); tmp.copy(l.p); l.p.addScaledVector(l.v, h);
        dir.copy(l.p).sub(now).normalize(); l.p.copy(now).addScaledVector(dir, l.len); l.v.copy(l.p).sub(tmp).divideScalar(h).clampLength(0, 14);
      }
      l.old.copy(l.at); dir.copy(l.p).sub(l.at).normalize().applyQuaternion(iq);
      const x = clamp(dir.x, l.x[0], l.x[1]), z = clamp(dir.z, l.z[0], l.z[1]), y = -Math.sqrt(Math.max(0.05, 1 - x * x - z * z));
      if (dir.y > 0 || x !== dir.x || z !== dir.z) { dir.set(x, y, z).normalize(); l.p.copy(dir).applyQuaternion(wq).multiplyScalar(l.len).add(l.at); l.v.multiplyScalar(0.6); } // at the end of its swing it stops there
      l.o.quaternion.setFromUnitVectors(DOWN, dir);
      l.o.position.copy(l.rest).sub(l.hinge).applyQuaternion(l.o.quaternion).add(l.hinge).sub(l.base);
    }
  }

  const api = {
    bones: skel.bones, skeleton: skel.skeleton, list: skel.list, group, meshes, ready: false,
    async init() {
      let mats = null;
      try { mats = (await import('./materials.js')).bossMaterials(G); } catch (e) { G.report?.('boss materials', e); }
      const plain = mats ? null : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
      const got = await Promise.all(PARTS.map(n => loadSculpt(n).catch(e => { console.warn('boss sculpt', n, e.message); return null; })));
      got.forEach((s, i) => {
        if (!s) return;
        const geo = remapSkin(s.geometry, s.header, names), mesh = makeSkinned(geo, mats ? mats.body : plain, skel);
        if (mats?.depth) mesh.customDepthMaterial = mats.depth(); // his shadow crumbles together with him
        mesh.name = PARTS[i]; meshes[PARTS[i]] = mesh; group.add(mesh);
      });
      try { const { camFade } = await import('../camfade.js'); if (mats) camFade(mats.body); } catch { /* the camera then simply looks through him */ }
      if (G.boss?.group) G.boss.group.add(group); else G.scene.add(group);
      api.ready = !!meshes.boss_body;
      try { // shell fur on mantle, cuffs, front band, boot tops, hat band
        F = await import('./fur.js');
        for (const m of Object.values(meshes)) { const f = F.furShells(m, { quality: G.quality, length: furLength }); if (f) { shells.push(f); group.add(f); } }
        api.shells = shells;
      } catch (e) { G.report?.('boss fur', e); }
      G.bus?.on?.('boss:hurt', e => { if (!F || !e?.pos) return; const h = F.furUniforms.uFurHit.value, d = F.furUniforms.uFurHitDir.value, v = e.dir; h.set(e.pos.x, e.pos.y, e.pos.z, 0); d.set(v?.x || 0, v?.y || 0, v?.z || 0, e.heavy || e.crit ? 1.5 : 0.9); });
      G.bus?.on?.('quality', q => F?.setFurQuality(shells, q?.level || G.quality));
    },
    late(dt) { if (api.ready) dangle(dt || 0); },
    reset() { for (const l of links) l.ready = false; last.x = undefined; },
    update(dt) { // fur trails behind him when he moves
      if (F && dt > 0) F.furUniforms.uFurHit.value.w += dt;
      const b = G.boss; if (!F || !b?.pos || !(dt > 0)) return;
      if (last.x !== undefined) { const k = Math.min(1, dt * 9), v = F.furUniforms.uFurMove.value; const vx = (b.pos.x - last.x) / dt, vz = (b.pos.z - last.z) / dt; if (Math.hypot(vx, vz) < 40) { v.x += (vx - v.x) * k; v.z += (vz - v.z) * k; } }
      last.x = b.pos.x; last.z = b.pos.z;
    },
  };
  return api;
}
