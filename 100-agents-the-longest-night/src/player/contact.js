// @module key=contact order=48
// Where the knight meets the ground on the frame it happens: his body prints itself into the snow just as it lies, knees leave
// dents, the blade throws snow where it goes in, and the wet ice of the pond puts out a burning cloak.
// Driven by the events inside his own animations (bus: player:clip), so it can't be early or late.
import * as THREE from 'three';
import { POND } from '../world/layout.js';

export default function create(G) {
  const at = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const print = { type: 'body', x: 0, z: 0, rot: 0, sx: 0.85, sz: 1.85, depth: 0.9, rim: 0.7 };
  const cut = { type: 'slash', x: 0, z: 0, rot: 0, sx: 0.16, sz: 0.8, depth: 0.8, rim: 0.5 };
  const puff = { n: 8, speed: 2, size: 1, dir: up };
  const joint = (name, out) => { const p = G.player?.anim?.bone?.(name)?.p; if (!p || !Number.isFinite(p[0] + p[1] + p[2])) return false; out.set(p[0], p[1], p[2]); return true; };
  const snow = (pos, n, speed, size = 1) => { puff.n = Math.round(n); puff.speed = speed; puff.size = size; at.copy(pos); at.y = Math.max(0.12, Math.min(pos.y, 0.3)); G.fx?.burst?.('snow', at, puff); };
  const onIce = (x, z) => (x - POND.x) ** 2 + (z - POND.z) ** 2 < POND.r * POND.r;

  const DO = {
    // the whole body: the print lies along the line from his hips to his head
    bodyfall(d) {
      const k = d?.power ?? 1;
      if (!joint('hips', a) || !joint('head', b)) return;
      if (k >= 0.8 && !onIce(a.x, a.z)) {
        const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz);
        print.rot = l > 0.15 ? Math.atan2(dx, dz) : G.player.yaw;
        print.x = a.x + dx * 0.15; print.z = a.z + dz * 0.15; print.depth = Math.min(1, 0.7 + 0.25 * k);
        G.snow?.stamp?.(print);
      }
      at.addVectors(a, b).multiplyScalar(0.5); a.copy(at);
      snow(a, 16 * k, 1.6 + 1.6 * k, 1);
    },
    knees() { for (const n of ['shinL', 'shinR']) if (joint(n, a)) { if (!onIce(a.x, a.z)) G.snow?.stamp?.(a.x, a.z, 0.17, 0.95); snow(a, 7, 1.5, 0.8); } },
    // the blade: 'ground' = a swing that bites the snow, 'plant' = set down on its point, 'unsheathe' = pulled out again
    ground(d) {
      const s = G.player?.sword; if (!s?.tip) return;
      const k = d?.power ?? 1; a.copy(s.tip);
      if (a.y > 0.6) return;
      if (!onIce(a.x, a.z)) { cut.x = a.x; cut.z = a.z; cut.rot = Math.atan2(s.tip.x - s.base.x, s.tip.z - s.base.z); G.snow?.stamp?.(cut); }
      snow(a, 12 * k, 2.6 * k + 0.6, 1);
    },
    plant() { const s = G.player?.sword; if (s?.tip) { a.copy(s.tip); if (!onIce(a.x, a.z)) G.snow?.stamp?.(a.x, a.z, 0.12, 1); snow(a, 9, 1.2, 0.8); } },
    unsheathe() { const s = G.player?.sword; if (s?.tip) { a.copy(s.tip); snow(a, 8, 1.4, 0.7); } },
  };
  G.bus.on('player:clip', (e) => { const f = DO[e?.name]; if (f) f(e.data); });

  return {
    fixed() {
      const p = G.player?.pos;
      if (p && (G.fire?.burning ?? 0) > 0.02 && onIce(p.x, p.z)) G.fire.putOut?.(true);
    },
  };
}
