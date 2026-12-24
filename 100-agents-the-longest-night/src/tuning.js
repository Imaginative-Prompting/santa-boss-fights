// THE LONGEST NIGHT - every balance number of the fight lives here.
// Units: metres, seconds, hit points. Times inside a move count from its first frame.
// The rule for "hard but fair": every attack can be read (wind-up >= 0.45 s), every attack has
// an answer, and every combo ends with an opening long enough for at least one swing.

export const TUNING = {
  player: {
    hp: 100,
    stamina: 100,
    staminaRegen: 46,          // per second
    staminaDelay: 0.45,        // pause before it starts to come back
    staminaDelayEmpty: 0.95,   // longer pause when it was run down to zero
    regenGuardMul: 0.35,       // slower while the guard is up
    radius: 0.38,
    height: 1.8,

    walkSpeed: 2.2,
    runSpeed: 4.8,
    sprintSpeed: 7.0,          // holding dodge
    sprintCost: 13,            // stamina per second
    lockStrafeMul: 0.92,
    lockBackMul: 0.84,
    accel: 42,
    decel: 34,
    turnRate: 13,              // rad/s
    turnRateAttack: 5.5,       // rad/s, during a wind-up

    // total: length. hit0-hit1: the blade cuts. chain: the next swing may start. cancel: a roll may start.
    // step: metres forward. stam: cost. dmg: hit points. posture: stance damage to the boss.
    moves: {
      light1:       { total: 0.72, hit0: 0.20, hit1: 0.30, chain: 0.36, cancel: 0.34, step: 0.7, stam: 14, dmg: 21, posture: 7 },
      light2:       { total: 0.70, hit0: 0.18, hit1: 0.28, chain: 0.34, cancel: 0.32, step: 0.7, stam: 14, dmg: 21, posture: 7 },
      light3:       { total: 0.92, hit0: 0.30, hit1: 0.42, chain: 0.58, cancel: 0.52, step: 1.1, stam: 18, dmg: 30, posture: 12 },
      // heavy: wind-up, then a hold pose for as long as the button is down (at most chargeMax), then the release
      heavy:        { windup: 0.30, chargeMax: 0.90, total: 0.70, hit0: 0.10, hit1: 0.24, chain: 0.50, cancel: 0.44, step: 1.2,
                      stam: 26, dmg: 44, posture: 19, fullDmg: 88, fullPosture: 46 },
      sprintAttack: { total: 0.88, hit0: 0.30, hit1: 0.44, chain: 0.60, cancel: 0.54, step: 2.6, stam: 20, dmg: 31, posture: 12 },
      rollAttack:   { total: 0.66, hit0: 0.16, hit1: 0.27, chain: 0.42, cancel: 0.36, step: 0.9, stam: 14, dmg: 23, posture: 8 },
      counter:      { total: 0.74, hit0: 0.15, hit1: 0.27, chain: 0.46, cancel: 0.40, step: 0.8, stam: 10, dmg: 34, posture: 18, window: 0.55 },
      // attack right after a perfect dodge: a thrust that leaps at him
      lunge:        { total: 0.74, hit0: 0.13, hit1: 0.25, chain: 0.46, cancel: 0.40, step: 1.7, stam: 0,  dmg: 28, posture: 14, reach: 2.5 },
      riposte:      { total: 1.60, hit0: 0.55, hit1: 0.62, chain: 1.60, cancel: 1.45, step: 0.0, stam: 0,  dmg: 170, posture: 0, range: 3.4, invulnerable: true },
    },

    roll:     { total: 0.64, i0: 0.02, i1: 0.38, dist: 4.5, stam: 20, attack: 0.42, roll: 0.50, move: 0.54 },
    backstep: { total: 0.42, i0: 0.00, i1: 0.22, dist: 2.4, stam: 13, attack: 0.28, roll: 0.34, move: 0.36 },

    heal: { total: 1.35, at: 0.70, amount: 52, flasks: 4, moveMul: 0.40, cancel: 0.85 },

    hurt: {
      light: 0.42, heavy: 0.80, knockdown: 1.10, getup: 0.75, guardBreak: 0.95, thrown: 0.9,
      mercy: 0.50,             // after a hit nothing else lands for this long
      mercyGetup: 0.45,        // extra i-frames once he stands again
      rollOut: 0.28,           // a light hit can be rolled out of from here
    },
  },

  input: { buffer: 0.22, bufferRoll: 0.26 },     // a press that comes this much too early still counts

  combat: {
    perfectWindow: 0.15,       // hit arrives this soon after the roll began: perfect dodge
    perfectStamina: 24,
    perfectSlow: 0.30, perfectSlowTime: 0.34,
    perfectBuff: 1.4, perfectBuffTime: 2.4,       // the next swing in this time hits harder

    deflectWindow: 0.20,       // guard raised this shortly before the hit
    deflectSpam: [1, 0.65, 0.4], deflectSpamReset: 0.55,    // the window shrinks when guard is mashed
    deflectPosture: 15,        // stance damage a deflect does to him
    deflectStamina: 10,        // stamina a deflect gives back
    guardArc: 150,             // degrees in front that the guard covers
    blockChip: 0.28,           // share of the damage that comes through a held guard
    blockStamina: 1.05,        // stamina per point of the full damage
    backBonus: 1.12,
    seamBonus: 1.35,           // a cut of an earlier life, sewn up, tears open again

    hitstop: { light: 0.045, heavy: 0.085, charged: 0.12, deflect: 0.075, crit: 0.16, playerHurt: 0.07, playerHeavy: 0.12 },
  },

  boss: {
    hp: 3700,
    phase2At: 0.5,             // share of hp
    radius: 1.15,
    walkSpeed: 2.3, runSpeed: 5.6, strafeSpeed: 1.7,
    turnRate: 2.3, turnRateP2: 2.9,       // rad/s while walking

    posture: 165, postureP2: 210,         // at zero he goes down on one knee
    postureGrow: 0.18,                    // every time he gets up he stands this much firmer
    postureRegen: 6, postureRegenDelay: 4.5,
    get poise() { return this.posture; }, get poiseP2() { return this.postureP2; },
    staggerTime: 4.2,                     // the window for the riposte
    staggerDmgMul: 1.25,

    idle:   { p1: [0.45, 1.15], p2: [0.15, 0.60] },   // pause between two of his moves
    speed:  { p1: 1.0, p2: 1.08 },        // playback speed of his moves
    dmgMul: { p1: 1.25, p2: 1.35 },
    first: { quiet: 1.6 },                // he lets you look at him before the first swing
    readPace: 0.08,                       // every bad habit still open on THE LIST makes his pauses this much shorter
    maxChain: { p1: 3, p2: 5 },
    minOpening: 0.85,                     // after every chain he is open at least this long
    lateDelay: [0.18, 0.34],              // held swing, used against panic rolls
  },

  // changes to rows of boss/moves.js by move id, e.g. crozier_slam: { dmg: 34, windup: 0.9 }
  moves: {},

  // THE LIST: when a habit is written down, and how hard he answers it
  list: {
    panicRoll:   { rolls: 3, within: 3.2 },     // rolls with none of his attacks near
    healInFace:  { dist: 8.0 },                 // drank this close to him, outside an opening
    hugBack:     { time: 2.0, arc: 100 },       // stood behind him
    runAway:     { time: 5.5, dist: 8.5 },     // longer than he needs for the walk to you at the start
    greed:       { swings: 3, within: 6.0 },    // swings into his wind-up; or hit in the middle of a swing twice
    rollSide:    { of: 6, same: 5 },
    turtle:      { time: 3.5 },                 // kept the guard up
    perfectDodge:{ count: 4 },
    deflect:     { count: 4 },
    patience:    { openings: 3 },               // punished him with one or two swings and left, this often
    nohit:       { time: 30 },
    entryCooldown: 12,          // the same habit is counted up at most this often
    counterChance: 0.65,        // how often he picks the answer when a habit is on the list
    counterCooldown: 5.0,
    forgetAfter: 25,            // seconds without the habit until he stops answering it
  },

  stain: { flask: 1, heal: 0, radius: 1.1 },   // what you win back where you last died

  elfGift: { courage: 0.5, hp: 0.4, flask: 1, radius: 1.3, flight: 1.1 },   // an elf throws you his flask, once

  fire: { tick: 0.25, floor: 2.5, after: 1, afterTime: 2,     // burning ground, and clothes on fire until you roll
          blade: 1.2, bladeTime: 7 },                          // your sword, drawn through his flames

  practice: { minHp: 1, refillTime: 2.5, flasks: Infinity },
};

// Merge TUNING.moves into a move table (object or array of rows with an id).
export function applyMoveTuning(moves) {
  const rows = Array.isArray(moves) ? moves.map((m) => [m.id ?? m.name, m]) : Object.entries(moves);
  for (const [id, row] of rows) {
    const t = TUNING.moves[id];
    if (t) Object.assign(row, t);
  }
  return moves;
}

export default TUNING;
