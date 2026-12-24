// @module key=soldier order=63
// The colossal toy soldier in the east: the landmark on the one side the moon lights from the front, so that you always know
// where you are in the ring. Sunk to the knees, one arm gone, its hand still reaching out of the snow. He takes part a little:
// his jaw clacks when Nicholas shakes the ground, snow slides off his shoulders, and in phase 2 there is fire in his mouth.
// Two draw calls, no shader of his own (the world's snowy() material), no light, no live shadow.
import * as THREE from 'three';
import { SOLDIER } from './layout.js';
import { snowy } from './lib.js';
import { groundHeight } from './terrain.js';
import { loadSculpt } from '../sculpt.js';

const SUNK = 0.72;                                           // snow line in the units of the sculpt
const HINGE = new THREE.Vector3(0, 2.17, 0.10);              // the jaw turns here
const MOUTH = [[-0.055, 0.40], [0.012, 0.52], [0.07, 0.36]]; // x, size of the three flames on the jaw

export default function create(G) {
  const S = SOLDIER.s, ground = groundHeight(SOLDIER.x, SOLDIER.z);
  const group = new THREE.Group();
  group.name = 'toy soldier';
  group.position.set(SOLDIER.x, ground - SUNK * S, SOLDIER.z);
  group.rotation.set(0.055, SOLDIER.yaw, -0.075, 'YXZ');     // he leans: nothing out here stands straight any more
  group.scale.setScalar(S);
  G.scene.add(group);

  let jaw = null, ids = null, open = 0.10, speed = 0, want = 0.10, lastClack = 0, fire = 0, wide = 0;
  const p = new THREE.Vector3(), shoulder = [new THREE.Vector3(0.52, 2.06, 0.05), new THREE.Vector3(-0.52, 2.06, 0.05), new THREE.Vector3(0, 3.44, 0.1)];

  /** The part `name` of a sculpt as its own geometry, or everything but that part. The vertices are shared. */
  function cut(geo, name, only) {
    const idx = geo.index.array, group = (geo.userData.groups || []).find((g) => g.name === name);
    const out = new THREE.BufferGeometry();
    for (const k of ['position', 'normal', 'color']) out.setAttribute(k, geo.attributes[k]);
    if (!group) { if (only) return null; out.setIndex(geo.index); return out; }
    const a = group.start, b = group.start + group.count, part = idx.constructor;
    const list = only ? idx.slice(a, b) : part.from([...idx.subarray(0, a), ...idx.subarray(b)]);
    out.setIndex(new THREE.BufferAttribute(list, 1));
    return out;
  }

  function placeFlames() {
    if (!ids) return;
    MOUTH.forEach(([x], i) => {
      p.set(x, 2.125 - HINGE.y, 0.235 - HINGE.z).applyMatrix4(jaw.matrixWorld);
      G.lamps.flames.move(ids[i], p.x, p.y, p.z);
    });
  }

  const api = {
    group,
    async init() {
      const { geometry } = await loadSculpt('toysoldier');
      // The sculpt carries its own shading in the cavities: multiply it into the colours, then the shared material will do.
      const col = geometry.attributes.color, mat = geometry.attributes.aMat;
      for (let i = 0; i < col.count; i++) { const ao = 0.30 + 0.70 * mat.getZ(i); col.setXYZ(i, col.getX(i) * ao, col.getY(i) * ao, col.getZ(i) * ao); }
      const material = snowy({ rough: 0.82, bump: 0.05, blotch: 0.34, scale: 0.8, crack: 0.5, snowLo: 0.42, snowHi: 0.8, foot: 0.9, ground });
      const add = (geo, parent, name) => {
        const m = new THREE.Mesh(geo, material);
        m.name = name; m.castShadow = m.receiveShadow = false; m.userData.staticShadow = true;
        parent.add(m); return m;
      };
      add(cut(geometry, 'jaw', false), group, 'soldier');
      const jawGeo = cut(geometry, 'jaw', true);
      if (jawGeo) {
        jaw = new THREE.Group(); jaw.position.copy(HINGE); group.add(jaw);
        add(jawGeo, jaw, 'soldier jaw').position.copy(HINGE).negate();
      }
      group.updateMatrixWorld(true);
      if (jaw && G.lamps?.flames?.add) { ids = MOUTH.map(([, size]) => G.lamps.flames.add(SOLDIER.x, -20, SOLDIER.z, { size, lit: false, auto: false, shelter: 0.8 })); placeFlames(); }
    },

    update(dt) {
      if (!jaw || dt <= 0) return;
      const t = want + wide * 0.16 + fire * (0.06 + 0.02 * Math.sin(G.time * 2.1));
      if (Math.abs(t - open) < 0.0004 && Math.abs(speed) < 0.0004) return;             // at rest: costs nothing
      const h = Math.min(dt, 0.033);
      speed += ((t - open) * 46 - speed * 4.2) * h; open += speed * h;
      if (open < 0.012) {                                    // wood on wood
        if (speed < -0.35 && G.time - lastClack > 0.12) {
          lastClack = G.time; p.setFromMatrixPosition(jaw.matrixWorld);
          G.audio?.play?.('hitWood', { pos: p, gain: Math.min(0.5, -speed * 0.28), rate: 0.55 });
        }
        open = 0.012; speed = Math.abs(speed) * 0.42;
      } else if (open > 0.42) { open = 0.42; speed *= -0.3; }
      jaw.rotation.x = open;
      jaw.updateMatrixWorld(true);
      if (fire) placeFlames();
    },

    reset() {
      want = 0.10; wide = 0; speed = 0;
      if (ids) for (const i of ids) G.lamps.flames.out(i);   // always: at dawn every flame was lit again, his too
      fire = 0;
    },
    state(now) { want = now === 'dead' ? 0 : 0.10; },        // you die: his mouth falls shut
  };

  G.bus.on('impact', (e) => {
    if (!jaw || !e?.pos) return;
    const far = Math.hypot(e.pos.x - SOLDIER.x, e.pos.z - SOLDIER.z), k = (e.power ?? 0.5) * Math.min(1, 26 / (far + 6));
    if (k < 0.22) return;
    speed -= 1.1 + 2.6 * k;
    if (k > 0.5) for (const s of shoulder) { p.copy(s).applyMatrix4(group.matrixWorld); G.fx?.burst?.('snow', p, { n: 7, speed: 1.2, size: 0.7 }); }
  });
  const ignite = () => {
    if (fire || !jaw) return;
    fire = 1; speed += 2.4;
    if (ids) ids.forEach((i, k) => G.lamps.flames.light(i, 0.5 + k * 0.18));
  };
  G.bus.on('p2:roar', ignite);
  G.bus.on('boss:phase', (e) => { if (e.n >= 2) ignite(); });
  G.bus.on('player:perfect', () => { wide = 1; speed += 0.9; G.after?.(0.5, () => { wide = 0; }); });   // his jaw drops
  G.bus.on('boss:death', () => { if (fire && ids) for (const i of ids) G.lamps.flames.out(i, 1.5); fire = 0; });
  return api;
}
