// @module key=playerBreath order=67
// You can see him breathe. Slow, small clouds from the slots of the mask while he is calm; short, thick, ragged ones when stamina is gone
// or he is nearly dead (same thresholds as the breathing sound). He holds his breath before a held blow, gasps when hit, and a perfect
// deflect or dodge lets it all out at once. One long last breath after he dies.
import * as THREE from 'three';

const EXHALE = 0.42; // share of a cycle spent breathing out
const BREATHES = new Set(['intro', 'fight', 'transition', 'won']); // after the last blow he is out of breath, and slowly finds it again

export default function create(G) {
  const mouth = new THREE.Vector3(), fwd = new THREE.Vector3(), vel = new THREE.Vector3(), m = new THREE.Matrix4();
  const spec = { pos: mouth, dir: fwd, cone: .22, spread: .012, speed: [0, 0], life: [0, 0], size: [0, 0], sizeEnd: [0, 0], alpha: [0, 0], vel, color: [.84, .98, 1.2], drag: 2.7, gravity: -.2, turb: .09, wind: .17, spin: .5, lit: .9, fadeIn: .1, fadeOut: .62, floor: null };   // moonlight shines through breath: brighter than it is white; little wind, so it hangs before the mask
  let phase = 0, effort = 0, due = 0, hold = 0, last = -1, lastT = 0, head = null;

  function place() {
    head ||= G.playerBody?.bones?.head; if (!head) return false;
    m.copy(head.matrixWorld); mouth.set(0, .018, .098).applyMatrix4(m);           // the breath slots, in the head bone's space
    fwd.set(0, -.18, 1).transformDirection(m); const v = G.player?.vel; vel.set((v?.x || 0) * .55, 0, (v?.z || 0) * .55);
    return true;
  }
  // power 0..1 = how much air; one call = one frame's share of a breath
  function puff(n, power) {
    const P = G.fx?.P, S = G.fx?.SPR; if (!P?.burst || !place()) return;
    spec.sprite = S?.WISP ?? 38;
    spec.speed[0] = .35 + .7 * power; spec.speed[1] = .6 + 1.3 * power;
    spec.life[0] = .55 + .35 * power; spec.life[1] = .9 + .7 * power;
    spec.size[0] = .045 + .02 * power; spec.size[1] = .07 + .035 * power; spec.sizeEnd[0] = .24 + .16 * power; spec.sizeEnd[1] = .36 + .3 * power;
    spec.alpha[0] = .10 + .30 * power; spec.alpha[1] = .18 + .42 * power;           // the wisp itself is thin: this is a faint cloud, not smoke
    P.burst(n, spec);
  }
  const bus = (n, f) => G.bus.on(n, f);
  bus('player:hurt', () => { puff(3, 1); phase = .55; });                          // the air is knocked out of him
  bus('player:deflect', () => { puff(2, .8); phase = EXHALE; });
  bus('player:perfect', () => { puff(2, .7); phase = EXHALE; });
  bus('player:heal', () => { due = .55; });                                         // the sigh after hot cocoa
  bus('boss:move', (e) => { if ((e?.windup || 0) >= 1.05) hold = Math.min(1.6, e.windup); });
  bus('player:death', () => { last = 1.15; });

  return {
    update() {
      const dt = G.dt || 0, p = G.player; if (!p || dt <= 0) return;
      if (last > 0) { last -= dt; if (last <= 0) { last = -1; lastT = 1.4; } return; }
      if (lastT > 0) { lastT -= dt; if (G.state === 'dead') puff(dt * 9 * Math.min(1, lastT), .95); return; }   // long, slow, and then nothing
      if (p.state === 'dead' || !BREATHES.has(G.state)) return;
      const st = p.stamina / (p.maxStamina || 1), hp = p.hp / (p.maxHp || 1);
      const want = Math.max(st < .12 ? 1 : st < .38 ? .62 : .16 * (1 - st), hp < .2 ? .5 : 0, p.sprinting ? .55 : 0);
      effort += (want - effort) * Math.min(1, dt * (want > effort ? 3.2 : .9));
      if (due > 0) { due -= dt; if (due <= 0) { puff(4, 1); phase = EXHALE; } }
      const chest = p.gait;                                                           // the ribcage follows the same breath
      if (hold > 0) { hold -= dt; if (hold > 0 && phase >= EXHALE) { chest?.breathe?.(phase, EXHALE); return; } } // between breaths: hold it until the blow has fallen
      phase += dt * (.27 + 1.0 * effort); if (phase >= 1) phase -= 1;
      chest?.breathe?.(phase, EXHALE);
      if (phase < EXHALE) puff(dt * (7 + 22 * effort) * Math.sin(phase / EXHALE * Math.PI), .22 + .7 * effort);
    },
    reset() { phase = .6; effort = 0; due = 0; hold = 0; last = -1; lastT = 0; },
  };
}
