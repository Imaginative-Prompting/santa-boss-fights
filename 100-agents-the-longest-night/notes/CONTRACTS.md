# THE LONGEST NIGHT — contracts (S1). Short, exact, binding. Change = tell everyone.

## 0. World conventions
Metres, seconds, radians, Y up. Arena centre = origin, ground y=0 (snow max 0.25 above/below), arena radius 24 (walkable; G.ARENA_R).
Characters face +Z at yaw 0: forward = (sin yaw, 0, cos yaw). Facing +Z: character's RIGHT hand is at -X, LEFT at +X.
Great tree at (0,0,-34) (north, behind boss start), cathedral-workshop facade behind it (z -45..-60), fog gate/entrance at (0,0,24) south.
Boss starts at (0,0,-8) yaw 0 (looks to +Z). Player starts at (0,0,16) yaw PI (looks to -Z).
Moon light comes from back-left high: direction TO the moon = normalize(-0.45, 0.62, -0.64) (rim-lights boss + player). Colour #9fb8ff. Warm key = tree candles/workshop #ffb25e.

## 1. Every module
`src/<area>/<name>.js`, first line: `// @module key=<key> order=<number>`  → loader puts what create() returns at `G[key]`.
```js
export default function create(G) {           // sync, quick. Build things, add to G.scene
  return {
    async init() {},      // optional, awaited behind the loading screen, after ALL modules are created
    fixed(dt) {},         // optional, 60 Hz sim step, only while G.simulating (dt already includes slow-mo)
    update(dt) {},        // optional, every rendered frame; dt = scaled time (0 in pause/hitstop). G.rdt = real frame dt
    late(dt) {},          // optional, after all update()s (camera, cloth, weapon trails)
    reset() {},           // fight (re)starts: pristine again, instantly, no allocation storm
    state(now, prev) {},  // game state changed
  };                      // + your public functions
}
```
New file? run `node notes/manifest.mjs` (S2) which rebuilds src/manifest.js from the `// @module` lines. Never edit manifest by hand. No @module line = a plain library file others import.
Always call other modules defensively: `G.fx?.burst?.('snow', pos)`. A missing module must never crash yours.
Import three as `import * as THREE from 'three'`. No Math.random() in per-frame allocation-heavy code; reuse vectors.

## 2. G (src/core/game.js: `import { G } from '../core/game.js'`, same object as the create argument)
G.scene, G.camera, G.renderer, G.canvas, G.bus, G.time (sim s), G.rtime (real s), G.dt, G.rdt, G.timeScale (read), G.frame
G.state: 'boot' 'title' 'intro' 'fight' 'transition' 'dead' 'won'   + G.paused (bool)   G.setState(name)
G.practice (bool, player can't die), G.attempt (1..), G.stats {damageDealt, damageTaken, rolls, perfect, deflects, heals, hitsTaken, time}
G.hitstop(sec)   G.slowmo(scale, sec)   G.after(sec, fn) (sim time, cleared on reset)   G.rand(a,b)   G.restart()   G.toTitle()   G.start({practice})
G.simulating = state in (intro, fight, transition, dead, won) and not paused
G.quality: 'high' | 'medium' | 'low' (S99; listen to bus 'quality')   G.settings {volume, music, sfx, sens, invertY, shake, rumble, quality} saved in localStorage

## 3. Bus: G.bus.on(name, fn(payload)), .off, .emit(name, payload)
player:attack {id, step}   player:swing {id}(active starts)   player:roll {dir:'L|R|F|B', early}   player:perfect {moveId} (i-frames ate a hit)
player:deflect {moveId, pos}   player:hurt {dmg, moveId, pos, dir}   player:healstart   player:heal   player:death   player:step {pos, foot, speed}   player:exhausted
boss:move {id, windup}   boss:active {id, hit}   boss:recover {id}   boss:hurt {dmg, pos, dir, part, heavy, crit}   boss:stagger   boss:phase {n}   boss:death   boss:step {pos, weight}
boss:say {text, voice, dur}   list:entry {key, text, count, good}   impact {pos, r, power, kind:'crozier|sack|foot|body|gift'}   break {pos, kind}
state {now, prev}   reset   quality {level}   device {pad:bool}   ui:move  ui:ok  ui:back

## 4. Player (G.player, S7)  Boss (G.boss, S8)
player: pos, vel, yaw, radius .35, hp,maxHp, stamina,maxStamina, flasks, state, stateT, iframes(bool), deflecting(bool), locked(bool), group(Object3D root), rig (S9 rig), sword {base:Vector3, tip:Vector3} world, hurt(hit) → 'hit'|'dodged'|'deflected'|'dead', setControl(bool)
boss: pos, yaw, radius 1.0, hp,maxHp, phase, poise, move {id,t,stage:'windup|active|recover'}|null, group, rig, hurtboxes [{a,b,r,part}] world capsules, crozier {base,tip}, sack {pos,r} world, hurt(hit), play(id), lockPoint Vector3 (chest)
HP bars, stamina: UI only READS these. Every number lives in src/tuning.js (S92): `import { TUNING } from '../tuning.js'`.
Boss moves (src/boss/moves.js, S21) are data: {id, phase, clip, windup, active, recover, track, range:[min,max], hits:[{t0,t1, shape:'crozier'|'sack'|'circle'|'cone'|'line'|'ring', dmg, r, off:[x,y,z], len, arc, speed, deflectable, knock}], fx:[{t, call}], next:[ids]}. Combat (S6) tests hits; boss (S8) picks and runs moves.

## 5. Skeleton (S9 owns src/anim/rig.js; sculptors S10/11/31 bind to THESE names + rest joints)
All bones have identity rest rotation (axes = world axes), only offsets. Rest = A-pose. Right side = mirror (x → -x), names end in L/R.
| bone (parent) | BOSS x,y,z | PLAYER x,y,z |
|---|---|---|
| root (-) | 0,0,0 | 0,0,0 |
| hips (root) | 0,2.05,0 | 0,0.95,0 |
| spine (hips) | 0,2.45,-.02 | 0,1.08,-.01 |
| chest (spine) | 0,2.95,-.04 | 0,1.26,-.015 |
| neck (chest) | 0,3.50,.02 | 0,1.49,0 |
| head (neck) | 0,3.70,.08 | 0,1.58,.02 |
| jaw (head) | 0,3.74,.16 | - |
| hat1,hat2,hat3 (head,hat1,hat2) | 0,4.25,0 / 0,4.55,-.12 / 0,4.72,-.40 | - |
| beard1,2,3 (head,beard1,beard2) | 0,3.58,.36 / 0,3.15,.52 / 0,2.72,.55 | - |
| clavL (chest) | .25,3.35,0 | .06,1.43,0 |
| upperArmL (clavL) | .72,3.32,-.02 | .19,1.42,-.01 |
| foreArmL (upperArmL) | 1.22,2.72,0 | .37,1.20,-.01 |
| handL (foreArmL) | 1.66,2.15,.06 | .53,.98,.03 |
| thighL (hips) | .32,1.95,0 | .10,.92,0 |
| shinL (thighL) | .36,1.05,.03 | .115,.50,.01 |
| footL (shinL) | .38,.22,-.02 | .12,.09,-.02 |
| toeL (footL) | .38,.08,.28 | .12,.03,.11 |
| coatFL,coatSL,coatBL + R (hips), each with a 2nd bone ..2 below | y 2.0 then 1.2 around r .6 | - |
Weapons are separate meshes parented to `handR` (crozier; sword) / `handL` (sack; player: nothing, lantern on hip). Weapon local: grip at origin, blade/head along +Y, edge toward +Z. Crozier: 4.4 m long, grip 1.5 m above its butt, hook on top. Sword 1.15 m from grip to tip. Sack: hangs from handL, ~1.5 m diameter, centre 1.1 m below the grip.
Player eyes/height 1.8. Boss is top-heavy: huge shoulders, belly, big hands and boots.

## 6. Animation (S9 defines src/anim/README in notes/ANIM.md): clips are keyframed IK poses in character space: hips offset/rot, spine/chest/head rot, hand targets + weapon direction, foot targets, easing per key. File per owner: `src/anim/clips/<owner-topic>.js` with first line `// @clips boss` or `// @clips player`, `export default [ {name, dur, loop, keys:[…]} ]`. rig.play(name, {fade, speed}).

## 7. Look
WebGL2, HDR half-float, ACES-like filmic, bloom takes values > 1 (emissiveIntensity 2-8 for candles, eyes, embers). MeshStandardMaterial or MeshPhysicalMaterial-lite + onBeforeCompile. FogExp2 #1a2440-ish set by S39.
ONE shadow light: moon directional, 2048, follows the fight. Max 6 point lights in total, created at load by S39 (G.lights.pool), NEVER add/remove lights or materials during play (shader recompiles = hitch): set intensity 0 instead. S93 pre-compiles everything (renderer.compileAsync) during loading.
Budget in all: <250 draw calls, <1.2 M triangles, <25 MB files, <6 s load. Merge/instance your static things. Everybody measure own part.

## 8. Shared calls
G.fx.burst(kind, pos, {dir, n, speed, size, color, life})  kinds: snow sparks blood embers soot gift splinter breath gold glass  (S55)
G.fx.ring(pos, radius, dur)  G.fx.decal(kind, pos, size, rot)  G.fx.trail(on, who)          G.snow.stamp(x, z, r, depth)  (S40)
G.cam.shake(power 0..1, dur)  G.cam.kick(dir, power)  G.cam.cine({…}) (S4)                  G.input.rumble(strong, weak, ms) (S3)
G.audio.play(name, {pos, gain, rate})  (S63)   G.music.set(state, intensity) (S69)          G.ui.say(text, dur) (S83/77)   G.list.note(key) (S8/82)

## 9. Files (default owner = role number)
src/main.js src/core/* S1 | index.html src/manifest.js src/loader.js S2 | src/input.js S3 | src/camera.js S4 | src/render/* S5 | src/combat.js S6 | src/player/player.js S7 | src/boss/boss.js src/boss/list.js S8 | src/anim/rig.js S9 | notes/sculpt/* S10 | src/boss/*.js S11-20 (body.js, face.js, beard.js, crozier.js, sack.js, phase2.js, cloth.js …) | src/boss/moves.js S21 | src/anim/clips/* S22-30, S35-38 | src/player/* S31-34 | src/world/* S39-54 | src/fx/* S55-62 | src/audio/* S63-76 | src/ui/* S77-86 | src/cine/* S87-90 | notes/* S91-100
