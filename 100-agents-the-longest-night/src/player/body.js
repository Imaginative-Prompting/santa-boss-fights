// @module key=playerBody order=21
// The knight in the flesh: one skeleton, the sculpted body on it, and materials that wear the fight
// (snow packed on after a roll, blood after a hit, frost creeping over him when he dies).
// G.playerBody = { bones:{name:Bone, gripL, gripR}, skeleton, group, mesh, materials, ready }
// Anyone may hang things on G.playerBody.bones.* from create() on; the sculpt itself arrives in init().
import * as THREE from 'three';
import { loadSculpt, makeSkeleton, makeSkinned, remapSkin } from '../sculpt.js';
import { RIGS } from '../anim/rig.js';
import { createPlayerMaterials } from './materials.js';

export default function create(G) {
  const rig = RIGS.player, names = rig.bones.map((b) => b.name);
  const table = { bones: names, rest: rig.bones.map((b) => b.rest), parents: rig.bones.map((b) => (b.parent ? names.indexOf(b.parent) : -1)) };
  const skel = makeSkeleton(table), group = new THREE.Group();
  group.name = 'playerBody'; group.add(skel.root);

  // Fists: origin = centre of the grip, +Y towards the tip, +Z where the knuckles point.
  const X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), M = new THREE.Matrix4();
  for (const s of ['L', 'R']) {
    const g = rig.grip[s]; let n = skel.bones['grip' + s];
    if (!n) { n = new THREE.Object3D(); n.name = 'grip' + s; skel.bones['hand' + s].add(n); skel.bones['grip' + s] = n; }
    Y.fromArray(g.y); Z.fromArray(g.d); X.crossVectors(Y, Z).normalize();
    n.position.fromArray(g.pos); n.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z));
  }

  const mats = createPlayerMaterials({ quality: G.quality }), view = { hp01: 1, speed: 0, dead: false };
  const lip = new THREE.Vector3(), out = new THREE.Vector3(), puff = { dir: out, n: 2, speed: 0.55, size: 0.10, life: 1.0 };
  let breath = 1.5, strain = 0;
  const on = (n, f) => G.bus.on(n, f);
  on('player:roll', () => mats.on('roll'));
  on('player:hurt', (e) => mats.on('hit', { amount: Math.min(2, (e?.dmg || 20) / 22), dir: e?.dir }));
  on('player:heal', () => mats.on('heal'));
  on('player:deflect', () => mats.on('deflect'));
  on('player:perfect', () => mats.on('perfectDodge'));
  on('player:land', () => mats.on('land'));
  on('player:swing', () => mats.on('swing'));
  on('player:death', () => mats.on('death'));
  on('quality', (e) => { mats.uniforms.uDetailAmt.value = (e?.level || G.quality) === 'low' ? 0.6 : 1; });

  const api = {
    bones: skel.bones, skeleton: skel.skeleton, list: skel.list, group, mesh: null, materials: mats, ready: false,
    async init() {
      const [s] = await Promise.all([loadSculpt('player').catch((e) => { console.warn('player sculpt', e.message); return null; }), mats.ready]);
      if (!s) return;                                                    // the capsule stand-in then stays
      const geo = remapSkin(s.geometry, s.header, names), mesh = makeSkinned(geo, mats.body, skel);
      mesh.name = 'player'; api.mesh = mesh; group.add(mesh);
      const p = G.player;
      if (p?.setModel) p.setModel(group); else (p?.group || G.scene).add(group);
      p?.bindBones?.(skel.bones);
      api.ready = true;
    },
    update() {
      const p = G.player; if (!p) return;
      view.hp01 = p.maxHp ? p.hp / p.maxHp : 1; view.speed = p.vel ? Math.hypot(p.vel.x, p.vel.z) : 0;
      view.dead = p.state === 'dead' || G.state === 'dead'; view.heat = G.lights?.phase || 0;
      const dt = Math.min(0.05, G.dt || 0);
      mats.update(dt, view);
      mats.uniforms.uKFill.value = 0.55 + 0.45 * (G.lights?.phase || 0);
      // his breath tells how much he has left: slow clouds at rest, hard panting when the stamina is gone
      if (api.ready && dt > 0 && !view.dead && (G.state === 'fight' || G.state === 'intro')) {
        const tired = p.maxStamina ? 1 - Math.max(0, p.stamina) / p.maxStamina : 0;
        strain += (Math.max(tired, view.speed > 5.5 ? 0.6 : 0, view.hp01 < 0.3 ? 0.55 : 0) - strain) * Math.min(1, dt * 1.2);
        breath -= dt * (0.36 + strain * 1.0);
        if (breath <= 0) {
          breath = 1;
          skel.bones.head.localToWorld(lip.set(0, 0.02, 0.17)); skel.bones.head.localToWorld(out.set(0, -0.06, 1.17)).sub(lip).normalize();
          puff.n = strain > 0.5 ? 4 : 2; puff.speed = 0.45 + strain * 0.8; puff.size = 0.09 + strain * 0.05;
          G.fx?.burst?.('breath', lip, puff);
        }
      }
    },
    reset() { mats.on('reset'); },
  };
  return api;
}
