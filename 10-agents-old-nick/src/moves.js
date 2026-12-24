// OLD NICK - boss move data. Single source of truth for clip names and timings.
// All times are seconds at speed 1, measured from the start of the clip.
//   dur   whole clip          hold  moment of the wind-up where the pose is fully readable (the brain may FREEZE the clip here to delay a hit)
//   hits  [from, to] windows in which the weapon hurts     cancel  earliest moment the brain may chain into the next move
// Clips are IN PLACE: the brain moves the root. Clips may move hips/feet freely.
export const CLIPS = {
  // ---------------------------------------------------------------- phase 1: the sack (right hand on its neck, slung over right shoulder)
  sack_slam:     { dur: 2.60, hold: 0.80, hits: [[1.00, 1.16]], cancel: 1.75 }, // two hands, over the head, crashes down ~3.4 m in front
  sack_sweep_r:  { dur: 2.00, hold: 0.62, hits: [[0.80, 1.06]], cancel: 1.30 }, // his right -> left, sack flies LOW (0.6-1.4 m above ground), arms long
  sack_sweep_l:  { dur: 1.90, hold: 0.50, hits: [[0.66, 0.92]], cancel: 1.25 }, // return swing, left -> right (starts where sweep_r ended)
  sack_spin:     { dur: 3.20, hold: 0.70, hits: [[0.90, 2.10]], cancel: 2.60 }, // two full turns (the brain does NOT turn him: hips yaw 720 in the clip), then he sways, dizzy
  sack_grab:     { dur: 2.80, hold: 0.90, hits: [[1.10, 1.36]], cancel: 2.30 }, // opens the sack with both hands, scoops low along the ground in front
  sack_grab_hit: { dur: 3.40, hold: 0.00, hits: [],             cancel: 3.30, slam: 1.50, release: 2.20 }, // victim inside: swings it up over the head, slams at 1.5, shakes them out at 2.2
  stomp:         { dur: 1.80, hold: 0.55, hits: [[0.74, 0.86]], cancel: 1.35 }, // right boot, ring of snow around him
  backhand:      { dur: 1.30, hold: 0.30, hits: [[0.42, 0.58]], cancel: 0.95 }, // quick left backhand, player height
  throw_gifts:   { dur: 2.10, hold: 0.70, hits: [], cancel: 1.60, release: 0.92 }, // left hand digs in the sack, hurls overhand
  ho_ho_ho:      { dur: 4.10, hold: 0.80, hits: [], cancel: 3.50, beats: [1.00, 1.90, 2.80] }, // leans back, belly laugh: HO, HO, HO, one body heave per beat
  leap_up:       { dur: 1.10, hold: 0.50, hits: [], cancel: 1.10, takeoff: 0.66 }, // deep crouch, then up like a rocket, arms/coat streaming
  leap_land:     { dur: 1.90, hold: 0.00, hits: [[0.00, 0.14]], cancel: 1.40 }, // starts IN the air just above ground: impact at 0.08, one knee and fist down, rises
  // ---------------------------------------------------------------- phase 2: the crozier (candy-cane greatsword-staff, 4.2 m)
  cz_slash_r:    { dur: 1.80, hold: 0.52, hits: [[0.70, 0.90]], cancel: 1.15 }, // right -> left, blade passes 0.7-1.3 m above ground
  cz_slash_l:    { dur: 1.70, hold: 0.42, hits: [[0.56, 0.76]], cancel: 1.10 }, // return
  cz_overhead:   { dur: 2.30, hold: 0.80, hits: [[0.96, 1.10]], cancel: 1.60 }, // two hands, vertical, sticks in the ground
  cz_thrust:     { dur: 2.10, hold: 0.62, hits: [[0.80, 1.04]], cancel: 1.50 }, // lunge, point first at chest height of the player (1.1 m)
  cz_spin:       { dur: 2.40, hold: 0.56, hits: [[0.70, 1.34]], cancel: 1.80 }, // one and a half turns (540 in the clip's hips), low
  cz_hook:       { dur: 2.30, hold: 0.60, hits: [[0.78, 1.00]], cancel: 1.70, pull: [1.00, 1.40] }, // throws the crook out far, yanks it back
  cz_plant:      { dur: 3.20, hold: 0.80, hits: [], cancel: 2.60, plant: 1.00 }, // lifts it, rams the butt into the ground, arms wide: summons the eight
  // ---------------------------------------------------------------- everything else
  idle:          { dur: 4.00, loop: true }, // weight, slow breath; sack on shoulder
  idle2:         { dur: 4.00, loop: true }, // phase 2: crozier in the right hand, butt on the ground
  walk:          { dur: 1.40, loop: true, speed: 1.9 }, // metres per second at clip speed 1: slow, terrible, unhurried
  walk2:         { dur: 1.20, loop: true, speed: 2.4 }, // phase 2
  run:           { dur: 0.80, loop: true, speed: 6.5 },
  strafe_l:      { dur: 1.40, loop: true, speed: 1.6 }, // to HIS left
  strafe_r:      { dur: 1.40, loop: true, speed: 1.6 },
  back:          { dur: 1.40, loop: true, speed: 1.6 },
  write_list:    { dur: 1.80, upper: true, scratch: [0.45, 1.35] }, // UPPER BODY ONLY (legs keep walking): scroll in the left hand, quill/finger writes a line, eyes on the player
  hurt:          { dur: 0.45, upper: true, additive: true }, // flinch
  stagger:       { dur: 1.00 }, // poise broken: reels, drops to one knee
  stagger_loop:  { dur: 2.00, loop: true }, // on one knee, panting, head low (0.9-1.6 m: the player can reach it)
  stagger_end:   { dur: 1.10 },
  crit_hit:      { dur: 1.40 }, // stabbed in the chest while kneeling, thrown back, returns to the knee
  phase2:        { dur: 6.00, draw: 3.20, burn: 4.40 }, // on one knee; tears the sack open/throws it off, pulls the crozier out of it (3.2 s), stands, roars (4.4 s)
  phase3:        { dur: 3.60, roar: 1.30 }, // 28 % health, MIDNIGHT: drags himself upright on the crozier, roars at the sky, fire runs up the crozier
  intro:         { dur: 7.00, drop: 0.60, read: 2.60, look: 5.20 }, // steps from the sleigh/doors: unrolls the List, reads, looks up at the player, shoulders the sack
  taunt:         { dur: 2.20 }, // slow shake of the head, tuts, wags one finger
  bow:           { dur: 2.60 }, // inclines his head to a worthy child
  victory:       { dur: 5.00 }, // player dead: takes out the List, crosses a name out, turns away
  death:         { dur: 7.00, knee: 1.20, fall: 4.60 }, // sinks to both knees, hat slips, reaches out a hand with a tiny present, crumbles
};
