# COMBAT FEEL TARGETS
Numbers to build to. S92 (balance) may move damage/HP; the *fairness rules* (bold) stay. Times in seconds from the press or the start of the move.

## Player (S7, S35-38)
| action | windup | active | recovery | cancel into roll | next / chain | stamina |
|---|---|---|---|---|---|---|
| roll (stick) | 0 | iframes 0.05-0.40 | total 0.62 | - | roll again 0.55, attack 0.45 | 20 |
| backstep (no stick) | 0 | iframes 0.05-0.27 | total 0.48 | - | attack 0.30 | 14 |
| light 1/2/3 | 0.22/0.20/0.32 | 0.10/0.10/0.14 | 0.34/0.34/0.48 | active end +0.05 | chain from 0.40/0.38 | 15 |
| heavy (hold = charge up to 1.0) | 0.48 | 0.12 | 0.50 | active end +0.10 | - | 26 |
| guard / deflect | deflect window 0.00-0.18, then block | - | 0.15 | any time | riposte after deflect | block costs by hit |
| cocoa heal | lands at 0.85, walk 35% speed | - | total 1.3 | only before 0.30 | - | 0 |
- **Press -> visible change in 1 sim step (16 ms) when free.** No windup on roll. No turning delay: roll goes where the stick points at the press, camera-relative.
- **Input buffer 0.22 s**: a roll/attack/heal pressed during recovery fires at the first allowed frame. Roll beats attack in the buffer. Never drop a press silently.
- Attacks turn towards the lock target during windup (720 deg/s), not during active. Lunge 0.9/1.0/1.4 m + up to 0.6 m magnetism if the target is in front within 3.5 m; stop at the boss's body, never slide through or push past.
- Stamina: 100, regen 45/s after 0.5 s, sprint -12/s. **Any action is allowed while stamina > 0** (it may go below zero), so the player is never told "no" at 5 stamina.
- Perfect dodge = a boss hitbox touches you in the first 0.16 s of iframes -> 0.25 s slow-mo at 0.35x, +20 stamina, flash + sound, next light hits harder.

## Boss moves (S8, S21-S30)
- **Windup of any damaging move from idle: P1 >= 0.60, P2 >= 0.48.** Slow heavies 0.9-1.3 with a *held* pose, then a visible + audible release 0.18 before the hit.
- **Combo gaps between hits: >= 0.60 (a second roll fits) or <= 0.28 (one roll covers both). Never 0.30-0.58.**
- **Tracking: turn max 220 deg/s in windup, STOP turning 0.20 before active, 0 during active** (sweeps excepted, their arc is the move).
- Every move: own silhouette in the windup + own sound at windup start. Two moves may not start the same way unless it's a deliberate mix-up with >= 0.7 extra delay.
- Recovery after a full combo: 0.9-1.6 of real punish window. Long-reach moves have the longest recovery.
- **The boss never starts a new attack in the first 0.35 after his own recovery**, except as a List counter (healing in his face etc.), and those must be readable.
- Offscreen: no unseen hits. If the boss is out of camera and attacks, he shouts first and the windup is +0.25.

## Hits (S6, S56, S64, S4)
| event | hitstop | camera trauma | extra |
|---|---|---|---|
| light lands | 0.05 | 0.18 + kick along swing | boss torso flinch additive 0.15 s, sparks+snow at contact |
| heavy / charged | 0.09 / 0.13 | 0.32 | bigger flinch, coat dust |
| deflect | 0.11 | 0.35 | white-gold flash, ringing bell-metal hit, boss recoils 0.5 s |
| player hit light / heavy | 0.07 / 0.10 | 0.40 / 0.60 | rumble, red pulse; light hitstun 0.35, heavy = knockdown |
| boss stagger (poise 0) | 0.16 | 0.5 | kneels 2.6 s, critical hit x3 |
- Hitstop freezes both bodies + weapon trails, NOT particles, camera or UI. Never stack hitstops: take the max.
- Shake decays ~1.8/s, slams fall off with distance, missed player swings never shake.
- **No stunlock: at most 2 hits before the player can act; get-up has 0.4 s of iframes.**
- Boss bar: hit damage shows as a pale "recent" chunk that waits 0.6 s, then drains.

## Fight length (S92)
Player 100 HP, dies to ~4-5 hits (light 18-24, heavy 30-38, grab 45). 5 flasks x 45. A clean winning run: 4-6 min. Boss poise: light 12, heavy 25, charged 40, deflect 20.

## Hooks I need to measure this (S1, S6, S7, S8)
`window.game` with live fields: `t` (sim time), `hitstop`, `player{state,stateT,hp,stamina,iframes(bool),pos}`, `boss{state,move,moveT,phase,hp,poise,pos,yaw}`, and `events` = array of `{t,type,...}` (last ~200: 'press','playerHit','bossHit','deflect','perfectDodge','bossMove','stagger').
I'll run notes/feel/*.mjs against it and send owners concrete numbers.

## Measured on the finished code (all in node on the real game code, repeat with the script named)

| What | Result | Script |
|---|---|---|
| press → state / first movement | same step / 17 ms (step back 33 ms) | notes/feel/probes.mjs player |
| roll | 4.2 m, untouchable .05–.40 s, free after .57 s, 7 rolls from full stamina | probes.mjs player |
| light swing | cuts at .23 s, damage at .25 s, reaches 4.4 m, every double tap chains | probes.mjs player |
| lost presses | dodge and guard are never forgotten during swings, drinks and hits; a drink pressed anywhere in a roll is poured (was forgotten in 9 of 13 moments) | notes/feel/drops.mjs |
| held buttons | guard, run and stick come back by themselves after everything | notes/feel/hold.mjs |
| phase 1 tempo | 17 attacks a minute, 2.4 s to breathe (median), 57 % of the time open | probes.mjs rhythm |
| phase 2 tempo | 21 attacks a minute, 1.4 s to breathe, 47 % open | probes.mjs rhythm --p2 |
| every attack has an answer | measured again on the final code: all 18 moves of phase 1 and 32 of 33 of phase 2 leave a window to roll or deflect (100–600 ms). Tightest: the chimney dive (100–150 ms, announced 2.3 s ahead) and the late sack slam (150–300 ms). The fire breath wants one roll as it reaches you, or distance. Not covered by this tool: the blow out of the hearth | notes/feel/dodgemap.mjs [--p2] |
| the Twelve Days | deflected on every beat: no damage, his stance breaks on the ninth | dodgemap.mjs --move p2_twelve misses the pair 3+4 (.22 s apart), traced by hand |
| hit again before you can act | phase 1: 0 of 42 hits, phase 2: 1 of 49 | notes/feel/stunlock.mjs [--p2] |

What a hit looks like: white star = I hit him, gold star = I answered, red star + red needles from all four rims = he hit me.
