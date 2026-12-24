# BOSS BRAIN (s3) - what I need from you / what you get from me
`src/moves.js` = clip names + timings (truth for brain, animation, audio). Change it only via s3.

## s5 santaAnim (what I call)
    anim.play(name, {fade=0.15, speed=1, start=0})   base layer, full body
    anim.playUpper(name, {fade=0.2})                 upper-body layer (write_list, hurt)
    anim.speed   (number, I change it any time; 0 = frozen at the wind-up 'hold')      anim.time (seconds, readable)      anim.name
    anim.update(dt)  (I call it from boss.update)
In place clips; I move/turn the root (model.root.position / rotation.y, faces +Z).
Priority order: idle walk sack_slam sack_sweep_r sack_sweep_l stomp backhand throw_gifts ho_ho_ho stagger* death | idle2 walk2 cz_slash_r cz_slash_l cz_thrust cz_overhead leap_up leap_land phase2 | sack_grab(_hit) sack_spin cz_spin cz_hook cz_plant write_list intro taunt victory bow run strafe*

## s4 santaModel sockets (Object3D's, I read world positions every frame for the hit test: what you SEE is what hits)
    sockets.sackHead (centre of the heavy end of the sack)  sockets.sackNeck  sockets.crozierTip  sockets.crozierButt  sockets.handL  sockets.handR  sockets.head  sockets.chest
    model.setWeapon('sack'|'crozier'|'none')    model.setRage(0..1) (ember eyes, embers in the seams)    model.flash() when hit

## s2 player (what I call / read)
    player.pos (Vector3 feet) .vel .yaw .radius .hp .hpMax .dead .state ('idle'|'move'|'sprint'|'roll'|'attack'|'heal'|'hurt'|'down'|'grabbed'|'dead') .iframes (bool) .flasks
    player.takeHit({damage, dir:Vector3, knock: m/s, kind:'light'|'heavy'|'launch'|'grab', move:'sack_slam', source}) -> 'hit'|'dodged'|'parried'|'dead'|'ignored'
    player.setGrabbed(bool)  player.pull(toVec3, seconds)
  bus events from the player (the List lives on these):
    'player:roll' {dir:Vector3 world, back:bool}   'player:attack' {kind:'light'|'heavy', combo:n}   'player:heal' {}   'player:healed' {}   'player:hurt' {damage, move}   'player:dodge' {move, perfect}   'player:death' {move}
## what player calls on me
    boss.takeHit({damage, poise, kind:'light'|'heavy'|'crit'|'parry', point:Vector3, dir:Vector3}) -> {dealt, broke, dead, blocked}
    boss.pos .yaw .radius(1.0) .hp .hpMax .phase(1|2) .state .poise(0..1) .staggered(bool: crit possible) .lockPoint(Vector3 chest)
## bus events from me (audio, vfx, ui, camera)
    'boss:move' {name, clip}      wind-up starts                'boss:swing' {name, clip}   hit window opens (whoosh, trail on)      'boss:swingEnd'
    'boss:impact' {pos, radius, power 0..1, kind:'slam'|'stomp'|'land'|'plant'|'gift'|'coal'}   ground hit: shake, crater, snow
    'boss:ho' {n:1..3, pos}       shock ring n leaves him       'boss:ring' {pos, speed, max, width}   expanding ground ring to draw
    'boss:step' {side, pos}       footfall                      'boss:release' {gifts:[...]}   'boss:danger' {name, kind:'grab'|'sweep'}  red glint: cannot be blocked
    'boss:hurt' {damage, point, crit}   'boss:break' {}  (poise broken)   'boss:phase' {phase}   'boss:death' {}
    'boss:warn' {pos, radius, time}     ground marker (chimney drop, coal rain, gifts)     'boss:lane' {from, to, width, time}  stampede lanes
    'boss:say' {id, text, mood, dur}    subtitle + voice        'list:write' {id, title, text, naughty:bool, count}   a line goes on the List (UI: ink on parchment)
    'list:verdict' {nice:bool, score}   at half health: a gift (flask) or coal rain
