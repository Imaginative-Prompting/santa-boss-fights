// Recipes for the body of Saint Nicholas: steps, coat, bells, staff, sack, falls, furnace.
// Baked offline (notes/audio/bake.mjs); the game only loads the result. The sound itself is in boss_foley_dsp.js.
import { SPEC, render } from './boss_foley_dsp.js';

// level = loudness of the loudest 50 ms in dB, send = courtyard reverb
const T = {
  //                 level send prio
  bossStep:         [-17, 0.22, 0],   // walking step in snow (gain by weight)
  bossStepHeavy:    [-12, 0.32, 0],   // run, lunge, stomp
  bossCoat:         [-25, 0.12, 1],   // velvet moving: start of any turn or arm move
  bossCoatSpin:     [-18, 0.22, 1],   // spinning attack, big turn
  crozierDrag:      [-25, 0.25, 1],   // LOOP: iron tip dragged through snow while he walks at you
  crozierPlant:     [-13, 0.45, 1],   // staff butt set down hard: taunts, before heavy moves, phase start
  crozierLift:      [-25, 0.2, 2],    // staff picked up / changes hands: the quiet warning
  crozierDrop:      [-14, 0.5, 4],    // he drops it (stagger, death)
  crozierMend:      [-18, 0.3, 4],    // crozier:mended  phase two melts a new one on
  sackDrag:         [-24, 0.15, 1],   // LOOP: sack dragged through snow
  sackSwing:        [-16, 0.2, 1],    // sack swung
  sackThud:         [-9, 0.35, 1],    // sack hits the ground (some have a music box still playing inside)
  sackStruggle:     [-26, 0.12, 3],   // something alive in the sack
  sackBells:        [-26, 0.25, 2],   // sack:jingle  iron bells on its neck
  sackBurst:        [-11, 0.55, 4],   // sack:burst  seams go, open at 0.72 s, then everything rises
  bossBells:        [-28, 0.3, 0],    // belt bells, small: steps, idle
  bossBellsHard:    [-21, 0.4, 0],    // belt bells, shaken: the start of a windup
  bossBelt:         [-29, 0.08, 3],   // leather under strain: leaning back, held poses
  bossJump:         [-14, 0.3, 1],    // leap: push-off at 0.17 s, coat rising after
  bossLand:         [-6, 0.6, 0],     // landing after a leap, ground slam with his whole body
  bossKnee:         [-11, 0.4, 1],    // stagger: down on one knee
  coalBite:         [-15, 0.12, 3],   // p2:eat  stone between old teeth, 0.5 s, close
  swallow:          [-19, 0.1, 3],    // 0.6 s after the bite
  p2Dark:           [-13, 0.5, 3],    // p2:dark  every candle out in one breath
  boneStrain:       [-15, 0.3, 3],    // 1.0 s of strain before the antlers
  antlerBurst:      [-10, 0.45, 3],   // p2:antlers  burst at 0, branches growing after
  crozierGrip:      [-20, 0.3, 3],    // intro: his hand closes on the staff
  'star.throw':     [-15, 0.4, 3],    // the star off the tree is thrown
  'star.call':      [-15, 0.45, 3],   // it falls from the sky, lands on the hook at 0.5 s
  'star.turn':      [-17, 0.4, 3],    // it turns around at the far end
  gateTouch:        [-20, 0.4, 2],
  gatePass:         [-18, 0.4, 2],
  gateSeal:         [-13, 0.55, 2],   // freezes shut at 0.64 s
  'star.hit':       [-9, 0.5, 3],     // his own star comes back and hits him
  'kill.gift':      [-26, 0.25, 4],   // kill:gift  paper and string
  'kill.melt':      [-19, 0.5, 4],    // kill:letgo  he turns into snow, bells falling through it
  'kill.hat':       [-22, 0.3, 4],    // kill:hat  the hat lands
  p2Ignite:         [-7, 0.55, 3],    // p2:ignite, full scene: air in, WHOOMP at 1.3 s (= p2:roar)
  p2IgniteShort:    [-7, 0.5, 3],     // short scene: WHOOMP at 0.4 s
  p2Body:           [-25, 0.1, 3],    // LOOP: fire inside him, all of phase two
  p2StepSizzle:     [-22, 0.2, 3],    // over every phase two step
  p2Breath:         [-20, 0.25, 3],   // furnace bellows: in, out from 0.72 s
  chimneyRumble:    [-13, 0.5, 3],    // he is above you: rises for 1.9 s, cuts dead at the drop
};

export const kbps = { 1: 72, 2: 112 };
export const recipes = {};
for (const name of Object.keys(SPEC)) {
  const s = SPEC[name], [level, send, prio] = T[name], probe = render(name, 0, 8000).channels;
  recipes[name] = {
    dur: probe[0].length / 8000, n: s.v, level, send, prio, bus: 'boss', ch: probe.length, loop: !!s.loop, seamless: !!s.loop,
    pcm(sr, i) { const c = render(name, i, sr).channels; return c.length > 1 ? { L: c[0], R: c[1] } : c[0]; },
  };
}
