# OLD NICK — plan & contracts (s1 decides; change your own module's internals freely, tell people if an API changes)

Units: metres, seconds, Y up. Ground is y=0 in the arena (visual bumps < 6 cm). Arena circle radius 26 at origin.
Player starts (0,0,17) looking to -Z. Boss starts (0,0,-5). Cathedral-workshop is at -Z beyond the arena edge.
yaw: forward = (sin yaw, 0, cos yaw); models face +Z at yaw 0. Character LEFT = +X.
three r188: `import * as THREE from 'three'` (import map in index.html). Libs only in lib/. No bundler. Modules in src/.
Everything is created by `createX(G)`; may be async. NEVER throw in update(). Deterministic on reset(): death restarts the fight at once (< 1.5 s, no reload).

## G (shared context)
G = { renderer, scene, camera, time, dt, input, cam, world, player, boss, list, vfx, audio, ui, post,
      mode: 'title'|'intro'|'fight'|'dead'|'won'|'paused', practice:bool, params:URLSearchParams, quality:'high'|'medium'|'low',
      on(name,fn), emit(name,data), hitstop(seconds, scale=0.05), slowmo(seconds, scale) }
Frame order: input → flow(game.js) → player → boss → world → vfx → cam → audio → ui → post.render. dt passed in is game time (hitstop/slowmo applied); G.rawDt is real.

## Events (emit exactly these; audio/vfx/ui/list all listen)
player:attack{kind:'light'|'heavy',i}  player:hit{dmg,point,dir,kind,crit}(his sword landed on boss)  player:hurt{dmg,point,dir,move}
player:deflect{point,move}  player:block{point,dmg,move}  player:roll{dir}  player:dodge{move}(i-frames beat an active hit)  player:heal  player:healed
player:step{point,foot:'L'|'R',run,yaw}  player:die{move}  player:nostamina
boss:move{name}(windup starts)  boss:swing{name}(active starts)  boss:impact{point,power:0..1,kind:'sack'|'cane'|'foot'|'body'|'gift'|'fall'}  boss:step{point,power,foot,yaw}
boss:say{text,id,mood}  boss:phase{n}  boss:stagger  boss:crit  boss:die  boss:vanish{point}  boss:appear{point}  boss:laugh
list:add{sin,line,count,good:bool}   break{what,point,dir}   flow:mode{mode,prev}   ui:start{practice}  ui:resume  ui:quit  ui:retry  ui:option{key,value}

## Rig: src/rig.js (written, read it) makeRig('santa'|'hero')
Weapons are authored with origin at the grip, long axis +Z (tip at +Z), parented to bones.wpnR / wpnL.
Build meshes in whatever bind pose you like (e.g. arms out for clean skinning) but reset to zero pose after bind.

## Animation (s5 writes src/animator.js, used by santaAnim.js AND heroAnim.js — s5 please land animator.js FIRST, within ~6 min)
ATTACK clips are keyed in PHASE TIME u: 0..1 = windup, 1..2 = active swing, 2..3 = recovery. Logic owns real durations [windup, active, recover] so balance never touches clips.
ONE-SHOT clips use u 0..1. Loops use u = seconds.
createSantaAnim(G, model) / createHeroAnim(G, model) → { update(dt, s) } with
 s = { clip:string|null, u:number, blend:seconds(default .12), vel:{x,z} LOCAL m/s (x=left,z=forward; drives locomotion when clip is null), turn: yaw rate, look:Vector3|null(world), guard:bool, lean, phase }
 Feet: 2-bone IK plants, footstep events emitted by anim (boss:step / player:step). Add secondary motion (springs) on top so nothing is ever still.
Santa ATTACK clips: sackSweepR(right→left), sackSweepL(backhand), sackSlam(overhead), sackSpin(two turns advancing), stomp, giftToss, charge(shoulder), grab(left hand reaches), grabSlam(player is stuffed IN THE SACK and slammed),
  caneSlashR, caneSlashL, caneThrust, caneSlam(overhead), caneHook(low wide pull), breath(frost breath), noseNod(finger aside of his nose, nods, dissolves to soot), chimneyFall(drops from the sky, landing at u=1..2), callBell(rings bell: ghost reindeer stampede)
Santa ONE-SHOTS: intro(sits/kneels with back turned, rises, turns), laugh, phase2(drops sack, draws the crozier out of it), phase3(tears coat open: coal heart), stagger(kneels; hold at 1), staggerUp, critHit, death, readList(writes your name down)
Hero clips: light1 light2 light3 heavy crit (attack clips); roll guard deflect heal hurt knockdown(incl. getting up) death rest(kneel at start) victory (one-shots)

## Modules
s2 input.js  createInput: update(), move{x,y}, look{x,y}, pressed(a) held(a) released(a), device 'kbm'|'pad', rumble(strong,weak,ms), lockPointer(), releasePointer()
   actions: light heavy guard roll sprint heal lock pause confirm back up down left right
   KBM: WASD, mouse look, LMB light, F or Shift+LMB heavy, RMB guard/deflect, Space roll, Shift sprint, R heal, Q or MMB lock, Esc pause. PAD: RB light, RT heavy, LB guard/deflect, B roll/hold sprint, X heal, RS lock, START pause, A confirm.
s2 player.js createPlayer: pos vel yaw hp maxHp stamina maxStamina flasks state radius .35, invuln, deflecting, locked, reset(), update(dt),
   takeHit({dmg,dir,point,move,knock,unblockable}) → 'hit'|'block'|'deflect'|'dodge'|'dead'|'none'; setHidden(bool) (in the sack); teleport(pos,yaw). In G.practice hp never drops below 1 (still show the hit).
   Input buffering (~0.25 s), roll i-frames ~0.36 s, deflect window ~0.18 s; sword hits = swept blade segment vs boss.hurtCapsules().
   camera.js createCam: update(dt), shake(amount,dur), kick(fov), yaw, pitch, setCine(fn(camera,dt)|null), snap(). Lock-on framing must keep a 3.6 m giant AND the player readable; no clipping.
s3 boss.js createBoss: pos yaw hp maxHp phase(1..3) posture maxPosture state move(u) broken(bool: open to a crit) group reset() start() update(dt) lockPoint(out) hurtCapsules() takeHit({dmg,point,dir,kind,poise})→'hit'|'crit'|'immune'
   weapon hits = swept weapon segment from the model + explicit AoE for shockwaves. P1 sack 100-62%, P2 crozier 62-28%, P3 coal heart (P2 moves + fire + new chains, faster). Projectiles (gifts: can be deflected or struck BACK at him), reindeer lanes.
   list.js createList: add(), entries, dominant(), report()→[{title,text,count,good}], greeting() for the next attempt; persist attempts in localStorage. Sins: GREED GLUTTONY(heals) COWARDICE(far) PANIC(roll spam) HABIT(always rolls one way) SLOTH(turtling). Virtues: NERVE(deflects) GRACE(dodges) PATIENCE.
   Every sin changes what he DOES (delayed swings vs panic rollers, sweep on your habit side, gap closers for cowards, punish heals, grabs for turtles) and he says it out loud.
s4 santaModel.js createSantaModel(G): { group, rig, bones, sack:{obj,length,radius}, cane:{obj,length,radius}, setWeapon('sack'|'cane'|'none'), setPhase(n), setHeat(0..1), setDissolve(0..1), flash(), update(dt), hurtCapsules()→[{a,b,r,part}] world space }
s6 heroModel.js createHeroModel(G): { group, rig, bones, sword:{obj,length}, lantern, flask, update(dt), setDissolve(0..1), setWet/frost.. } + heroAnim.js
s7 world.js createWorld: update(dt) arenaRadius collide(pos,r)(push out of obstacles+edge, returns hit obstacle or null) breakAt(point,r,force)→[broken] setMood(1|2|3|'title'|'win', seconds) reset() moonDir keyLight
s8 vfx.js createVfx: update(dt) reset() sparks snow shockwave soot fire ribbon trails(from weapons), footprints/deformation, snowfall. Mostly driven by events; also functions for boss.js: telegraph(point,r,dur) ghostReindeer? (agree with s3)
s9 audio.js createAudio: resume() play(id,{point,gain,pitch}) update(dt) setVolume({master,music,sfx}). Music adapts to phase / hp / mode.
s10 ui.js createUI: update(dt) show(screen). post.js createPost: render(dt) resize(w,h) set({...}) flash(color,amt) — HDR, bloom, ACES-ish grade, vignette, dynamic resolution (target 60 fps on a laptop iGPU).
s1 main.js game.js index.html, cutscenes (intro, phase changes, death, win), viewer & bot.

## Budget: < 250 draw calls, < 600k triangles, one shadow map (moon, 2048), few point lights (≤4), load < 4 s. All textures made in code (canvas / shader).
## Look: moonlit teal-blue night + warm lantern/window gold + blood red coat. Snow glitter, aurora, volumetric haze. High contrast silhouettes. No toy look: worn cloth, iron, wax, ice.

## Test URLs (main.js): index.html?view=santa&clip=sackSlam&u=1.2&cam=front|side|34|back|head&w=sack  ?view=hero&...  ?view=world
 ?auto=1 (skip title+intro, straight into the fight)  &practice=1  &phase=2  &bot=1 (a bot plays)  &mute=1
Missing/broken modules are replaced by stubs so everyone can test all the time.
Timeline (time left): 38:00 first playable · 25:00 everything in, polish · 12:00 feature freeze, only fixes · 5:00 hands off except s1.
