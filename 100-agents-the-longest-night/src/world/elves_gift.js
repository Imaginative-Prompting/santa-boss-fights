// Once a night, if you have fought well enough that they believe in you, are out of cocoa and close to death,
// one brave elf stands up behind the kerb and throws you his own flask. Owner: elves. One small mesh.
import * as THREE from 'three';
import { TUNING } from '../tuning.js';
import { groundHeight } from './terrain.js';

const RULE = { courage: 0.45, hp: 0.5, flask: 1, radius: 1.3, flight: 1.1, ...(TUNING.elfGift || {}) };

// An elf's own flask: glass with cocoa in it, a knitted sleeve with two cream bands, twine, a paper tag, a wax collar, a cork.
// Every part has its own rings, so edges stay hard where one thing ends and the next begins. Group 0 shines, group 1 does not.
function flaskGeometry() {
  const P = [], N = [], C = [], I = [], col = new THREE.Color(), groups = [];
  const part = (geo, paint) => {
    const p = geo.attributes.position, n = geo.attributes.normal, base = P.length / 3;
    for (let i = 0; i < p.count; i++) {
      P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i));
      col.setHex(paint(p.getX(i), p.getY(i), p.getZ(i))); C.push(col.r, col.g, col.b);
    }
    for (let i = 0; i < geo.index.count; i++) I.push(base + geo.index.getX(i));
    geo.dispose();
  };
  const lathe = (pts, seg) => new THREE.LatheGeometry(pts.map((q) => new THREE.Vector2(q[0], q[1])), seg);
  const closed = (from) => { groups.push([from, I.length - from]); return I.length; };
  // glass: dark cocoa up to the shoulder, clear amber above it
  part(lathe([[0, 0], [.055, .004], [.092, .030], [.110, .070], [.111, .100], [.104, .134], [.088, .162], [.064, .186], [.042, .204], [.031, .226], [.030, .262]], 30), (x, y) => (y < .150 ? 0x32170b : y < .190 ? 0x6b3817 : 0xa9682e));
  let at = closed(0);
  // sleeve: ribs run up and down, two cream bands and a row of cream stitches between them
  const wool = lathe(Array.from({ length: 15 }, (_, i) => { const k = i / 14, y = .014 + k * .116; return [Math.sqrt(Math.max(0, 1 - ((y - .085) / .105) ** 2)) * .113 + .006 + (i === 0 || i === 14 ? .003 : 0), y]; }), 48);
  const w = wool.attributes.position;
  for (let i = 0; i < w.count; i++) { const a = Math.atan2(w.getX(i), w.getZ(i)), r = 1 + .030 * Math.cos(a * 16); w.setX(i, w.getX(i) * r); w.setZ(i, w.getZ(i) * r); }
  part(wool, (x, y, z) => { const row = Math.round((y - .014) / (.116 / 14)); return row === 3 || row === 11 || (row === 7 && Math.cos(Math.atan2(x, z) * 12) > 0) ? 0xd9ccb0 : row === 0 || row === 14 ? 0x5a1412 : 0x861d1a; });
  part(lathe([[.036, .208], [.042, .213], [.042, .221], [.035, .226]], 16), () => 0xc9b48a);                       // twine
  part(new THREE.BoxGeometry(.050, .072, .003).rotateZ(.35).rotateX(-.50).translate(.030, .160, .098), () => 0xe6d9ba); // the tag: "for you"
  part(lathe([[.030, .258], [.043, .260], [.045, .270], [.042, .281], [.026, .283]], 20), () => 0x6e1a1e);            // wax
  part(lathe([[.025, .281], [.029, .316], [.026, .326], [0, .328]], 14), () => 0xa88457);                             // cork
  closed(at);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  groups.forEach(([start, count], k) => g.addGroup(start, count, k)); g.translate(0, -.12, 0);
  return g;
}

export function createGift(G, glow) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .14, metalness: .1, emissive: 0xff7a24, emissiveIntensity: .10 }); mat.name = 'elf gift glass';
  const wool = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, metalness: 0 }); wool.name = 'elf gift wool';
  const mesh = new THREE.Mesh(flaskGeometry(), [mat, wool]); mesh.name = 'elf gift'; mesh.visible = false;
  G.scene.add(mesh);
  const from = new THREE.Vector3(), to = new THREE.Vector3(), pos = mesh.position, ev = { stage: '', pos };
  let stage = 0, t = 0, used = false, mote = 0; const ribbon = { style: 'gold' };
  const lists = () => [G.breakables?.colliders, G.props?.colliders, G.world?.colliders || G.layout?.colliders || G.colliders];
  /** Is something solid there, or he himself? A gift that lies inside a box is no gift. */
  const blocked = (x, z) => {
    if (G.boss?.pos && Math.hypot(G.boss.pos.x - x, G.boss.pos.z - z) < 2.8) return true;
    for (const list of lists()) if (list) for (const c of list) if (c && !c.off && !c.broken && c.alive !== false && Math.hypot(c.x - x, c.z - z) < (c.r || .5) + .5) return true;
    return false;
  };
  const tell = (s) => { ev.stage = s; G.bus.emit('elves:gift', ev); };
  return {
    rule: RULE,
    get waiting() { return stage === 2; },
    /** Does he need it, and has he earned it? */
    wanted(courage) {
      const p = G.player; if (used || !p?.pos || typeof p.flasks !== 'number') return false;
      return courage >= RULE.courage && p.flasks <= 0 && p.hp > 0 && p.hp / (p.maxHp || 100) <= RULE.hp;
    },
    throw(x, y, z) {                                                     // from the elf's hands, towards the player, never under the boss
      const p = G.player.pos, dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz) || 1, far = Math.min(9, Math.max(3.2, d * .62));
      from.set(x, y, z);
      for (let i = 0; i < 14; i++) {                                     // the straight way first, then a little to the left, to the right, shorter
        const a = (i & 1 ? -1 : 1) * Math.ceil(i / 2) * .13, c = Math.cos(a), s = Math.sin(a), f = far * (1 - i * .025);
        to.set(x + (dx * c - dz * s) / d * f, 0, z + (dx * s + dz * c) / d * f);
        const r = Math.hypot(to.x, to.z); if (r > 22) to.multiplyScalar(22 / r);
        if (!blocked(to.x, to.z)) break;
      }
      to.y = groundHeight(to.x, to.z) + .10; stage = 1; t = 0; used = true; mesh.visible = true; pos.copy(from); tell('thrown');
      G.audio?.play?.('gift.throw', { pos: from, gain: .5, rate: 1.4 });
    },
    update(dt) {
      if (!stage) return;
      t += dt;
      if (stage === 1) {
        const k = Math.min(1, t / RULE.flight);
        pos.lerpVectors(from, to, k); pos.y += Math.sin(k * Math.PI) * 2.6; mesh.rotation.set(k * 11, k * 3, k * 2);
        glow(pos.x, pos.y, pos.z, to.y - .05, .7); G.trails?.point?.('elfgift', pos, .13, ribbon);
        if (k >= 1) {
          stage = 2; t = 0; mesh.rotation.set(.18, .6, -.42); tell('landed');
          G.fx?.burst?.('snow', pos, { n: 12, speed: 2, size: .14 }); G.lights?.flash?.(pos, 0xffb45a, 40, .8, 7); G.snow?.stamp?.(pos.x, pos.z, .3, .08); G.audio?.play?.('gift.land', { pos, gain: .6, rate: 1.3 });
        }
      } else if (stage === 2) {
        glow(pos.x, pos.y + .1, pos.z, to.y - .05, 1.5 + .35 * Math.sin(t * 3.2), .10); mat.emissiveIntensity = .16 + .08 * Math.sin(t * 3.2);   // the light lies on the snow, not over the bottle
        if ((mote -= dt) <= 0) { mote = .45; G.fx?.burst?.('gold', pos, { n: 2, speed: .5, size: .035, life: 1.2 }); }
        const p = G.player;
        if (p?.pos && p.hp > 0 && Math.hypot(p.pos.x - pos.x, p.pos.z - pos.z) < RULE.radius) {
          stage = 0; mesh.visible = false; glow(0, -9, 0, 0, 0);
          p.flasks = (p.flasks || 0) + RULE.flask; tell('taken');
          G.fx?.burst?.('gold', pos, { n: 24, speed: 1.7, size: .05, life: .9 }); G.audio?.play?.('player.heal.swell', { pos, gain: .9 });
        }
      }
    },
    reset() { stage = 0; t = 0; used = false; mesh.visible = false; glow(0, -9, 0, 0, 0); },
  };
}
