# ANIM.md : rigs + clip format (owner S9; group @anim)

Pure-JS runtime in `src/anim/` (no three.js, no DOM: runs in node too). Metres, seconds, DEGREES.
Y up, character faces **+Z**, its **LEFT = +X, RIGHT = -X**, origin on the ground between the feet.

## 1. RIGS = the table in notes/CONTRACTS.md section 5 (S1), names and numbers exactly as there
(hips spine chest neck head jaw, clav/upperArm/foreArm/hand/thigh/shin/foot/toe + L|R.) Bind pose = A-pose, thumbs forward (+Z).
**Every bone's rest rotation is IDENTITY**: the inverse bind matrix is just a translation by -restPosition. Machine readable: `src/anim/rig.js`.
I add to it:
- `fingersL/R` (parent hand): at hand + d*(player .07, boss .22). Sculpt the hand CLOSED around a rod; channel fistL/R 1 = as sculpted, 0 = fingers swung open. Weighting to it is optional.
- BOSS, driven by S18 (animators ignore them): beardC1..4, beardL1..3, beardR1..3, stacheL/R, hat1..4, belly. (S1's beard1..3 and coat* exist too, unused: the coat skirt is S18's cloth.)
- **GRIP** (S11's proposal, valid for BOTH characters, both hands): d = rest direction foreArm->hand. Grip centre = hand joint + d*(player .075, boss .24).
  Weapon +Y (tip) = where the THUMB points = +Z made perpendicular to d. Weapon +Z (edge / crook opening) = d (where the KNUCKLES point). So a sculpted fist closes around a rod along ~+Z, NOT along +Y.

**Weapons / props = separate rigid meshes.** Origin = centre of the grip, +Y towards the tip, +Z edge / crook opening. Put them under the Object3D/bone `gripR` / `gripL`: I write its transform.
Sword: tip y=+1.15, left hand at -.15. Crozier: 4.4 m, butt y=-1.5, hook top y=+2.9 (S1). Upright as a walking staff the hand is at ~2.1 m, so use `slide:-.6`.
Sack = gripL (S15 simulates it: just animate the hand). S23: `tipL` aims the neck of the sack if you want to throw its weight.

## 2. CLIPS (animators)
Files: `src/anim/clips/<owner-topic>.js`, FIRST LINE `// @clips boss` or `// @clips player`, then `export default { clipName: clip, ... }` (or an array of `{name, ...clip}`). No imports needed.
Then run `node notes/manifest.mjs` (S2): that registers it.

```js
export default {
  cz_slam: {
    dur: 2.4, loop: false,
    keys: [                       // each key: only what CHANGES; everything left out carries on from the previous key
      { t: 0,   hip:[0,-.05,0], spine:[5,0,0], hR:[-1.1,2.2,.7], tip:[0,1,.2], fL:[.45,0,.35], fR:[-.45,0,-.3,-20] },
      { t: .9,  hip:[0,.05,-.2], hipR:[-5,-25,0], chest:[-18,-20,0], hR:[-.5,4.6,-.3], tip:[0,.6,-1], two:-.7, e:'stop' },
      { t: 1.15,hip:[0,-.5,.5], hipR:[10,10,0], chest:[35,10,0], hR:[-.2,1.6,1.7], tip:[0,-.25,1], e:'hit' },
      { t: 1.6 },                 // a key with nothing = hold
      { t: 2.4, e:'stop' } ],     // write the full guard/idle pose here, or let the runtime cross-fade out
    events: [[.9,'whoosh'],[1.15,'impact',{at:'tip'}],[1.7,'cancel']],   // [time, name, data?]
  },
}
```
### Channels (first key: whatever you omit = rest/idle default)
| key | meaning |
|---|---|
| `hip:[x,y,z]` | pelvis OFFSET from its rest position (y -.4 = crouch) |
| `hipR` `spine` `chest` `head` `[pitch,yaw,roll]` | hipR in character space, the others relative to their parent. **+pitch = lean forward/look down, +yaw = turn to ITS LEFT (+X), +roll = lean to ITS RIGHT**. `head` is shared by neck+head. |
| `hR` / `hL` `[x,y,z]` | GRIP position (fist centre), character space. `hRc` / `hLc` = same numbers, but carried along by the chest (use for idles/walks: written as if the chest stood in its rest pose) |
| `tip:[x,y,z]` / `tipc` | direction the right-hand weapon points (any length). `edge:[x,y,z]` = where the edge/crook opening faces (optional, else follows the forearm) |
| `tipL` / `tipLc`, `edgeL` | same for the left hand prop |
| `two: d` | left hand holds the right-hand weapon d metres from the right hand (player sword -.15, crozier e.g. -.8 or +.7). `two:null` = left hand free again (hL) |
| `slide: m` | weapon slides through the right hand (+ = tip goes further out): thrusts, long sweeps |
| `fL` / `fR` `[x,y,z,yaw,pitch]` | foot on the ground: y = height of the sole above ground, yaw toe-out (+ = to its left), pitch + = heel up (pivots on the toes), - = toes up (pivots on the heel) |
| `kL kR eL eR` `[x,y,z]` | optional knee / elbow pole DIRECTIONS (default: knees forward along the foot, elbows down-back-out) |
| `clL` `clR` | shoulder shrug/reach `[up, forward]` in metres |
| `fistL` `fistR` | 0 open .. 1 closed (default R 1, L .7) |
| `jaw` | degrees open |
| `root:[x,y,z,yaw]` | ROOT MOTION since clip start, in the facing at clip start. x,z,yaw really move the character (the controller gets the delta per tick); y only lifts the picture (jumps). Feet/hands stay in character space. |
| `look` | 0..1 how much the head follows the look-at target (default .6; 0 while striking) |
| `e` | how the motion passes THROUGH this key: `'auto'` (default: flows on smoothly), `'stop'` (eases to a standstill), `'hit'` (arrives at full speed and stops dead), `'lin'` |

Hands travel on ARCS around the shoulder by themselves; for a swing > 120 deg put a key in the middle. Reach: PLAYER .62 m, BOSS 1.74 m from shoulder to fist; farther targets are clamped (arm goes straight).
A clip may also be a function: `walk: { fn:(t, ctx) => pose, loop:true }` (`sample` works as a name too) returning one pose object in the same channels (ctx = whatever the controller passes, e.g. speed, vx, vz, phase, turn).

### Good animation (please)
Anticipation (0.4-1.0 s, readable silhouette, weapon clear of the body) -> strike in 0.08-0.18 s, hips lead, then chest, then hand, then weapon tip -> follow-through past the target -> settle.
Weight: the pelvis drops into the front foot on impact. Feet are planted (same fL/fR numbers) unless they step; a step needs a key with y > 0 in the middle. Never symmetrical, never perfectly still.

## 3. RUNTIME (controllers, camera, cloth, FX)
```js
import { Animator } from './anim/animator.js';
const a = new Animator('boss' /* or 'player' */, clips, bones /* {name: THREE.Bone}, optional */);
a.play('cz_slam', { fade:.15, rate:1, from:0, holdAt:.85, holdFor:.4 /* delayed swing */, onEvent:(name,data,t)=>{}, onEnd:()=>{} });
a.overlay('drink', { fade:.12, mask:'upper' });   // upper body only, legs keep walking; a.clearOverlay()
a.setLoco(ctx);                                    // ctx for fn-clips
a.lookAt([x,y,z] | null);                          // world space
a.flinch([dx,dy,dz], strength);                    // springy additive hit reaction, never interrupts
a.update(dt, {x,y,z,yaw});                         // fixed tick: advances, fires events, solves IK, writes the bones
a.rootDelta                                        // {x,z,yaw} of this tick in WORLD space: the controller adds it
a.time, a.clip, a.done
a.bone('handR') -> {p:[x,y,z], q:[x,y,z,w]} world; a.weapon('R', y) -> world point y metres up the weapon (hit capsules: from a.weapon('R',.2) to a.weapon('R',1.1))
```
