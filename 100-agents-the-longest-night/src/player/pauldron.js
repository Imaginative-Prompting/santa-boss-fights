// @module key=pauldron order=24
// The big left shoulder plate. When a heavy blow lands and he has little life left, it is torn off: sparks, the padded coat
// shows underneath, and the plate tumbles into the snow and stays there for the rest of the fight. Walk into it and it slides.
// No second model: it is the same triangles of the same sculpt, taken out of his index lists and drawn on a skeleton of their own.
import * as THREE from 'three';
let ground = () => 0.12; try { ({ groundHeight: ground } = await import('../world/terrain.js')); } catch { /* flat snow will do */ }

const PARTS = /^armor(Steel|Gold)$/, BONES = ['clavL', 'upperArmL'], G0 = 15, R = 0.085;

export default function create(G) {
  const bone = new THREE.Bone(), clav = new THREE.Matrix4(), M = new THREE.Matrix4(), vel = new THREE.Vector3(), spin = new THREE.Vector3();
  const pos = bone.position, q = new THREE.Quaternion(), level = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), dome = new THREE.Vector3(), rel = new THREE.Vector3(), scale = new THREE.Vector3();
  const lists = [];                       // {attr, tail, keep}: his index lists with the plate's triangles sorted to the end
  let mesh = null, torn = false, rest = true, bounces = 0, still = 0, shoulder = null, root = null;

  // Sort the triangles of the plate to the end of an index list and remember them.
  function split(attr, mine) {
    const a = attr.array, stay = [], go = [];
    for (let i = 0; i < a.length; i += 3) (mine[a[i]] && mine[a[i + 1]] && mine[a[i + 2]] ? go : stay).push(a[i], a[i + 1], a[i + 2]);
    a.set(stay, 0); a.set(go, stay.length); attr.needsUpdate = true;
    const l = { attr, tail: stay.length, keep: a.slice(stay.length) }; lists.push(l); return l;
  }
  function wear(on) {                     // on = he wears it
    for (const l of lists) {
      if (on) l.attr.array.set(l.keep, l.tail); else l.attr.array.fill(0, l.tail);
      l.attr.addUpdateRange(l.tail, l.keep.length); l.attr.needsUpdate = true;
    }
  }

  const api = {
    get torn() { return torn; }, bone, mesh: null,
    async init() {
      const body = G.playerBody; if (!body) return;
      for (let i = 0; i < 400 && !body.mesh && !body.ready; i++) await new Promise((r) => setTimeout(r, 15));   // the sculpt comes from its own init
      const geo = body.mesh?.geometry; if (!geo?.index || !geo.attributes.skinIndex) return;
      const names = body.skeleton.bones.map((b) => b.name), want = BONES.map((n) => names.indexOf(n)), si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
      const mine = new Uint8Array(geo.attributes.position.count);
      for (const g of geo.userData.groups || []) {
        if (!PARTS.test(g.name)) continue;
        for (let v = g.v0; v < g.v0 + g.vn; v++) {
          let best = 0; for (let k = 1; k < 4; k++) if (sw.getComponent(v, k) > sw.getComponent(v, best)) best = k;
          if (want.includes(si.getComponent(v, best))) mine[v] = 1;
        }
      }
      const main = split(geo.index, mine); if (!main.keep.length) { lists.length = 0; return; }
      for (const k of ['midIndex', 'shadowIndex']) if (geo.userData[k]) split(geo.userData[k], mine);
      // the loose plate: same vertices, one bone for all of them, resting on the shoulder joint
      const own = new THREE.BufferGeometry(); for (const k in geo.attributes) own.setAttribute(k, geo.attributes[k]);
      own.setIndex(new THREE.BufferAttribute(main.keep.slice(), 1)); own.boundingSphere = geo.boundingSphere;
      const S = new THREE.Vector3(), C = new THREE.Vector3();
      root = body.bones.clavL; shoulder = body.skeleton.boneInverses[names.indexOf('upperArmL')].clone().invert(); S.setFromMatrixPosition(shoulder); C.setFromMatrixPosition(body.skeleton.boneInverses[names.indexOf('clavL')].clone().invert());
      clav.makeTranslation(S.x - C.x, S.y - C.y, S.z - C.z);                         // shoulder joint, seen from the collar bone
      const inv = new THREE.Matrix4().makeTranslation(-S.x, -S.y, -S.z);
      mesh = new THREE.SkinnedMesh(own, body.mesh.material); mesh.name = 'pauldron'; mesh.add(bone);
      mesh.bind(new THREE.Skeleton(names.map(() => bone), names.map(() => inv)), new THREE.Matrix4());
      mesh.frustumCulled = false; mesh.castShadow = true; mesh.receiveShadow = true; mesh.visible = false; mesh.userData.noCamFade = true; api.mesh = mesh; G.scene.add(mesh);
    },
    /** Tear it off. dir = where the blow went (world). */
    tear(dir) {
      if (torn || !mesh) return false;
      torn = true; rest = false; bounces = 0; still = 0;
      root.updateWorldMatrix(true, false); M.multiplyMatrices(root.matrixWorld, clav); M.decompose(pos, bone.quaternion, scale);
      const p = G.player, yaw = p?.yaw || 0, lx = Math.cos(yaw), lz = -Math.sin(yaw);  // his left
      vel.set(lx * 2.1, 4.4, lz * 2.1); if (dir) { vel.x += (dir.x || 0) * 2.6; vel.z += (dir.z || 0) * 2.6; }
      spin.set(G.rand?.(-7, 7) ?? 4, G.rand?.(-9, 9) ?? 6, G.rand?.(6, 13) ?? 9);
      wear(false); mesh.visible = true;
      G.fx?.burst?.('sparks', pos, { n: 9, speed: 4, size: 0.022 }); G.fx?.burst?.('splinter', pos, { n: 6, speed: 3.5, size: 0.03 }); G.audio?.play?.('guardBreak', { pos, gain: 0.55, rate: 1.25 });
      G.bus.emit('player:armor', { pos, part: 'pauldron' });
      return true;
    },
    fixed(dt) {
      if (!torn || !mesh) return;
      const floor = ground(pos.x, pos.z) + R * 0.62, p = G.player?.pos;
      if (rest) {                                                                      // his boots push it along
        if (!p) return; rel.subVectors(pos, p); rel.y = 0; const d = rel.length();
        if (d < 0.42 && d > 1e-3 && G.player.grounded !== false && Math.hypot(G.player.vel.x, G.player.vel.z) > 1.2) {
          rel.multiplyScalar(1 / d); vel.set(rel.x * 2.4, 1.3, rel.z * 2.4); spin.set(rel.z * 5, 3, -rel.x * 5); rest = false; bounces = 1; still = 0;
          G.audio?.play?.('hitIron', { pos, gain: 0.16, rate: 1.5 });
        }
        return;
      }
      vel.y -= G0 * dt; pos.addScaledVector(vel, dt);
      const w = spin.length(); if (w > 0.01) { q.setFromAxisAngle(rel.copy(spin).multiplyScalar(1 / w), w * dt); bone.quaternion.premultiply(q); }
      const r = Math.hypot(pos.x, pos.z); if (r > 23.4) { pos.x *= 23.4 / r; pos.z *= 23.4 / r; vel.x *= -0.3; vel.z *= -0.3; }
      if (pos.y < floor) {
        pos.y = floor; const hard = -vel.y;
        if (hard > 1.1 && bounces < 4) {
          G.audio?.play?.('hitIron', { pos, gain: Math.min(0.5, hard * 0.07), rate: 1.25 + bounces * 0.12 });
          G.fx?.burst?.('snow', pos, { n: Math.round(4 + hard * 2), speed: 1.4, size: 0.06 });
          if (!bounces) G.snow?.stamp?.(pos.x, pos.z, 0.2, 0.05);
        }
        bounces++; vel.y = hard > 1.1 ? hard * 0.32 : 0; vel.x *= 0.6; vel.z *= 0.6; spin.multiplyScalar(0.5);
      }
      if (bounces > 0) {                                                               // rolls onto its rim, dome to the sky
        dome.set(0.774, 0.633, 0).applyQuaternion(bone.quaternion); level.setFromUnitVectors(dome, up).multiply(bone.quaternion);
        bone.quaternion.slerp(level, Math.min(1, dt * (bounces > 2 ? 9 : 3)));
        if (vel.lengthSq() < 0.3 && dome.y > 0.985 && (still += dt) > 0.15) { rest = true; vel.set(0, 0, 0); spin.set(0, 0, 0); }
      }
    },
    reset() { if (torn) { torn = false; rest = true; wear(true); mesh.visible = false; } },
  };
  G.bus.on('player:hurt', (e = {}) => {
    const p = G.player; if (torn || !p || e.fire || !(e.heavy || e.dmg >= 20)) return;
    if (p.hp <= p.maxHp * 0.45 && p.state !== 'grabbed') api.tear(e.dir);
  });
  return api;
}
