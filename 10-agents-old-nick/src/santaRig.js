// The skeleton of Saint Nicholas. Every bone has an IDENTITY rotation at rest and its axes are the
// character's axes: +Y up, +Z the way he faces, +X HIS LEFT. Rest pose: standing straight, arms hanging down.
// So:  rotation.x > 0 pitches forward/down (a bow for the spine; for an arm: x < 0 lifts it forward, -PI/2 = pointing ahead,
// -PI = overhead), rotation.z > 0 lifts the LEFT arm out to the side (z < 0 the right one), rotation.y > 0 turns to his left.
// `pos` = world position at rest, in metres. Total height with crown ~3.6 m.
export const SANTA_BONES = [
  // name        parent       world rest position
  ['root',      null,        [0, 0, 0]],
  ['hips',      'root',      [0, 1.60, 0]],
  ['spine',     'hips',      [0, 1.84, 0]],
  ['chest',     'spine',     [0, 2.22, -0.02]],
  ['neck',      'chest',     [0, 2.76, 0.06]],
  ['head',      'neck',      [0, 2.92, 0.13]],
  ['jaw',       'head',      [0, 2.95, 0.20]],

  ['clavL',     'chest',     [0.20, 2.62, 0]],
  ['armL',      'clavL',     [0.62, 2.56, 0]],
  ['foreL',     'armL',      [0.70, 1.92, -0.02]],
  ['handL',     'foreL',     [0.74, 1.34, 0.03]],
  ['fingersL',  'handL',     [0.765, 1.15, 0.05]],  // sculpted as a CLOSED FIST, palm facing his body: rotation.z = +1.3 opens the left hand
  ['thumbL',    'handL',     [0.72, 1.26, 0.13]],
  ['gripL',     'handL',     [0.712, 1.125, 0.05]], // socket: centre of the closed fist (a held shaft runs along Z)

  ['clavR',     'chest',     [-0.20, 2.62, 0]],
  ['armR',      'clavR',     [-0.62, 2.56, 0]],
  ['foreR',     'armR',      [-0.70, 1.92, -0.02]],
  ['handR',     'foreR',     [-0.74, 1.34, 0.03]],
  ['fingersR',  'handR',     [-0.765, 1.15, 0.05]], // rotation.z = -1.3 opens the right hand
  ['thumbR',    'handR',     [-0.72, 1.26, 0.13]],
  ['gripR',     'handR',     [-0.712, 1.125, 0.05]], // socket: centre of the closed fist. Weapons hang here

  ['legL',      'hips',      [0.27, 1.52, 0]],
  ['shinL',     'legL',      [0.29, 0.84, 0.03]],
  ['footL',     'shinL',     [0.30, 0.17, -0.02]],
  ['toeL',      'footL',     [0.31, 0.06, 0.22]],
  ['legR',      'hips',      [-0.27, 1.52, 0]],
  ['shinR',     'legR',      [-0.29, 0.84, 0.03]],
  ['footR',     'shinR',     [-0.30, 0.17, -0.02]],
  ['toeR',      'footR',     [-0.31, 0.06, 0.22]],

  // WEAPONS (children of the right grip, animated like any bone).
  // sack: at rest it hangs straight DOWN from the fist (-Y): neck of the sack 0.0-0.45 m, then the body, a ball of radius ~0.62
  // centred 1.15 m below the grip. sack bends at the fist, sackBody bends where the neck meets the body.
  ['sack',      'gripR',     [-0.712, 1.125, 0.05]],
  ['sackBody',  'sack',      [-0.712, 0.70, 0.05]],
  ['sackTip',   'sackBody',  [-0.712, 0.0, 0.05]],   // centre of mass / hit point
  // crozier: at rest it points straight FORWARD out of the fist (+Z): crook + crescent blade 2.65 m ahead, spike 1.0 m behind.
  // The hook curls DOWN (-Y) like a scythe held edge-down, its point looks back at him.
  ['crozier',   'gripR',     [-0.712, 1.125, 0.05]],
  ['crozierTip','crozier',   [-0.712, 0.80, 2.62]],
  ['crozierEnd','crozier',   [-0.712, 1.125, -0.95]],
];
// Bones the ANIMATION drives. Everything else (coat skirt, cape, beard, hat tail + bell, scroll) is spring-driven by santaModel.
export const SANTA_ANIM_BONES = SANTA_BONES.map(b => b[0]).filter(n => !/Tip$|End$/.test(n));
