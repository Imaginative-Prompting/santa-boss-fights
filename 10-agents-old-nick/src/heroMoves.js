// OLD NICK - hero move data. Single source of truth for clip names and timings (s2 owns it; s6 animates to it).
// Seconds at speed 1, from the start of the clip. Clips are IN PLACE: player.js moves the root.
//   dur     whole clip, back in the locked idle pose     hit    the blade meets the target (contact key)
//   on/off  hit window                                    next   earliest follow-up attack      roll   earliest cancel into a dodge / guard
//   move    metres the root is carried between m0..m1     arc    degrees of the hit sector       reach  metres in front of the hero's centre
export const HERO = {
  // ---------- light chain: 1 right->left, 2 left->right, 3 diagonal rising, 4 = spinning overhead finisher
  light1:        { dur: 0.72, hit: 0.20, on: 0.16, off: 0.30, next: 0.36, roll: 0.32, move: 0.95, m0: 0.04, m1: 0.24, arc: 150, reach: 2.05, dmg: 34, poise: 9,  st: 13 },
  light2:        { dur: 0.72, hit: 0.18, on: 0.14, off: 0.28, next: 0.36, roll: 0.32, move: 0.85, m0: 0.03, m1: 0.22, arc: 150, reach: 2.05, dmg: 34, poise: 9,  st: 13 },
  light3:        { dur: 0.82, hit: 0.25, on: 0.20, off: 0.34, next: 0.46, roll: 0.42, move: 1.05, m0: 0.06, m1: 0.28, arc: 130, reach: 2.10, dmg: 42, poise: 12, st: 15 },
  light4:        { dur: 1.12, hit: 0.42, on: 0.38, off: 0.50, next: 0.80, roll: 0.66, move: 1.35, m0: 0.10, m1: 0.42, arc: 110, reach: 2.15, dmg: 66, poise: 22, st: 18 },
  // ---------- heavy: heavy_charge is held (loops after 0.30, sword drawn back low, runes fill, body sinks), then heavy is the release
  heavy_charge:  { dur: 0.30, loopFrom: 0.30, full: 0.95, auto: 1.55 },
  heavy:         { dur: 1.00, hit: 0.16, on: 0.12, off: 0.27, next: 0.70, roll: 0.56, move: 1.50, m0: 0.00, m1: 0.18, arc: 130, reach: 2.20, dmg: 62, poise: 22, st: 24 },
  sprint_attack: { dur: 0.95, hit: 0.27, on: 0.21, off: 0.38, next: 0.64, roll: 0.54, move: 2.60, m0: 0.00, m1: 0.34, arc: 120, reach: 2.15, dmg: 50, poise: 16, st: 17 }, // running leap-slash
  roll_attack:   { dur: 0.78, hit: 0.20, on: 0.15, off: 0.30, next: 0.42, roll: 0.38, move: 1.40, m0: 0.00, m1: 0.24, arc: 120, reach: 2.25, dmg: 38, poise: 11, st: 13 }, // rises out of the roll with a thrust
  counter:       { dur: 0.86, hit: 0.17, on: 0.12, off: 0.27, next: 0.48, roll: 0.42, move: 1.70, m0: 0.00, m1: 0.18, arc: 150, reach: 2.20, dmg: 70, poise: 26, st: 8  }, // after a deflect / perfect dodge: fast full-body cut
  // ---------- lantern: raises it in the left hand, whips it open at 'hit': fire bursts forward, blade catches fire
  art:           { dur: 1.05, hit: 0.44, on: 0.44, off: 0.52, next: 0.78, roll: 0.66, move: 0.0, m0: 0, m1: 0, arc: 360, reach: 5.2, dmg: 95, poise: 34, st: 0 },
  // ---------- riposte on the kneeling Santa: stab in at 'hit', push, rip it out at 'pull'
  riposte:       { dur: 1.75, hit: 0.42, pull: 1.12, dmg: 210, dmgPull: 90 },
  // ---------- defence
  roll:          { dur: 0.66, i0: 0.02, i1: 0.42, next: 0.44, roll: 0.52, move: 4.30, st: 17 },   // forward roll, root already turned to the roll direction
  backstep:      { dur: 0.52, i0: 0.02, i1: 0.26, next: 0.28, roll: 0.34, move: 2.70, st: 11 },   // hop backwards, facing kept
  guard:         { dur: 0.12, loopFrom: 0.12, window: 0.17 },                                     // blade across the body, half crouch; walkable (upper body overlay)
  block_hit:     { dur: 0.38 },                                                                   // guard absorbs a blow, slides back
  deflect:       { dur: 0.50, next: 0.10, roll: 0.10 },                                           // big flick that throws his weapon aside
  guard_break:   { dur: 1.25, roll: 1.05 },
  // ---------- rest
  drink:         { dur: 1.35, heal: 0.78, roll: 1.02 },                                           // upper body, legs walk slowly; breath steams after
  hit_light:     { dur: 0.46, roll: 0.30 },
  hit_heavy:     { dur: 0.86, roll: 0.62 },
  knockdown:     { dur: 0.95, land: 0.42 },                                                       // thrown back through the air, lands on the back at 'land'
  getup:         { dur: 0.72, roll: 0.50 },
  grabbed:       { dur: 1.00, loop: true },                                                       // kicking inside the sack
  death:         { dur: 3.00 },                                                                   // to the knees, sword as a crutch, falls on the face
  rest:          { dur: 3.00, loop: true },                                                       // kneels in the snow, both hands on the sword (title, start of the fight)
  rise:          { dur: 1.60 },                                                                   // from rest to locked idle, draws a breath
  victory:       { dur: 4.00 },                                                                   // lowers the sword, pulls the hood back a little, looks up at the light
};

// locomotion speeds, metres per second (for the step length of walk/run cycles)
export const SPEED = { walk: 2.1, run: 4.7, strafe: 4.2, back: 3.6, sprint: 7.0, guard: 2.2, drink: 1.7, charge: 1.3 };
