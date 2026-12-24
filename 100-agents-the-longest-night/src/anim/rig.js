// Skeletons of the two characters. Every bone rests with identity rotation, so a rig is only a table of joint positions.
// Left side is written out, the right side is its mirror image (x -> -x). Facing +Z, left hand at +X.

const BOSS = [
  ['root', null, 0, 0, 0],
  ['hips', 'root', 0, 2.05, 0],
  ['spine', 'hips', 0, 2.45, -0.02],
  ['chest', 'spine', 0, 2.95, -0.04],
  ['neck', 'chest', 0, 3.5, 0.02],
  ['head', 'neck', 0, 3.7, 0.08],
  ['jaw', 'head', 0, 3.74, 0.16],
  ['clavL', 'chest', 0.25, 3.35, 0],
  ['upperArmL', 'clavL', 0.72, 3.32, -0.02],
  ['foreArmL', 'upperArmL', 1.22, 2.72, 0],
  ['handL', 'foreArmL', 1.66, 2.15, 0.06],
  ['thighL', 'hips', 0.32, 1.95, 0],
  ['shinL', 'thighL', 0.36, 1.05, 0.03],
  ['footL', 'shinL', 0.38, 0.22, -0.02],
  ['toeL', 'footL', 0.38, 0.08, 0.28],
  // driven by physics, never by clips. The order of this table is baked into the skinned meshes: never insert or remove a line
  ['belly', 'spine', 0, 2.35, 0.45],
  ['beard1', 'head', 0, 3.58, 0.36],
  ['beard2', 'beard1', 0, 3.15, 0.52],
  ['beard3', 'beard2', 0, 2.72, 0.55],
  ['beardC1', 'head', 0, 3.5, 0.4],
  ['beardC2', 'beardC1', 0, 3.2, 0.52],
  ['beardC3', 'beardC2', 0, 2.88, 0.57],
  ['beardC4', 'beardC3', 0, 2.56, 0.58],
  ['beardL1', 'head', 0.17, 3.56, 0.3],
  ['beardL2', 'beardL1', 0.21, 3.28, 0.44],
  ['beardL3', 'beardL2', 0.22, 2.98, 0.52],
  ['stacheL', 'head', 0.09, 3.7, 0.4],
  ['hat1', 'head', 0.035, 4.4, -0.008],
  ['hat2', 'hat1', 0.133, 4.478, -0.066],
  ['hat3', 'hat2', 0.249, 4.414, -0.109],
  ['hat4', 'hat3', 0.331, 4.257, -0.124],
  ['coatFL', 'hips', 0.28, 2.0, 0.53],
  ['coatFL2', 'coatFL', 0.36, 1.2, 0.68],
  ['coatSL', 'hips', 0.6, 2.0, 0],
  ['coatSL2', 'coatSL', 0.76, 1.2, 0],
  ['coatBL', 'hips', 0.3, 2.0, -0.52],
  ['coatBL2', 'coatBL', 0.38, 1.2, -0.66],
];

const PLAYER = [
  ['root', null, 0, 0, 0],
  ['hips', 'root', 0, 0.95, 0],
  ['spine', 'hips', 0, 1.08, -0.01],
  ['chest', 'spine', 0, 1.26, -0.015],
  ['neck', 'chest', 0, 1.49, 0],
  ['head', 'neck', 0, 1.58, 0.02],
  ['clavL', 'chest', 0.06, 1.43, 0],
  ['upperArmL', 'clavL', 0.19, 1.42, -0.01],
  ['foreArmL', 'upperArmL', 0.37, 1.2, -0.01],
  ['handL', 'foreArmL', 0.53, 0.98, 0.03],
  ['thighL', 'hips', 0.1, 0.92, 0],
  ['shinL', 'thighL', 0.115, 0.5, 0.01],
  ['footL', 'shinL', 0.12, 0.09, -0.02],
  ['toeL', 'footL', 0.12, 0.03, 0.11],
];

const isSided = (n) => /L\d?$/.test(n);
const mirrorName = (n) => n.replace(/L(\d?)$/, 'R$1');
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

function build(name, table, opt) {
  const list = [];
  for (const [n, parent, x, y, z] of table) {
    list.push({ name: n, parent, rest: [x, y, z] });
    if (isSided(n)) list.push({ name: mirrorName(n), parent: parent && isSided(parent) ? mirrorName(parent) : parent, rest: [-x, y, z] });
  }
  const rest = {};
  for (const b of list) rest[b.name] = b.rest;
  const grip = {};
  for (const s of ['L', 'R']) {
    const h = rest[`hand${s}`], f = rest[`foreArm${s}`], l = dist(h, f);
    const d = [(h[0] - f[0]) / l, (h[1] - f[1]) / l, (h[2] - f[2]) / l];
    list.push({ name: `fingers${s}`, parent: `hand${s}`, rest: [h[0] + d[0] * opt.knuckle, h[1] + d[1] * opt.knuckle, h[2] + d[2] * opt.knuckle] });
    rest[`fingers${s}`] = list[list.length - 1].rest;
    // weapon +Y = thumb side = +Z made perpendicular to the hand, weapon +Z = the knuckles
    let y = [-d[0] * d[2], -d[1] * d[2], 1 - d[2] * d[2]];
    const yl = Math.hypot(y[0], y[1], y[2]);
    y = [y[0] / yl, y[1] / yl, y[2] / yl];
    grip[s] = { d, y, len: opt.grip, pos: [d[0] * opt.grip, d[1] * opt.grip, d[2] * opt.grip] };
  }
  // parents before children
  const order = new Map();
  const visit = (b) => { if (!order.has(b.name)) { if (b.parent) visit(list.find((o) => o.name === b.parent)); order.set(b.name, b); } };
  list.forEach(visit);
  const bones = [...order.values()];
  for (const b of bones) b.offset = b.parent ? [b.rest[0] - rest[b.parent][0], b.rest[1] - rest[b.parent][1], b.rest[2] - rest[b.parent][2]] : [0, 0, 0];
  return {
    name, bones, rest, grip,
    scale: opt.scale, heel: opt.heel,
    arm: [dist(rest.upperArmL, rest.foreArmL), dist(rest.foreArmL, rest.handL)],
    leg: [dist(rest.thighL, rest.shinL), dist(rest.shinL, rest.footL)],
    guard: opt.guard,
  };
}

// guard = the pose a clip starts from when it says nothing
export const RIGS = {
  boss: build('boss', BOSS, {
    grip: 0.24, knuckle: 0.22, scale: 2.3, heel: 0.3,
    guard: {
      hip: [0, -0.1, 0], hipR: [2, -8, 0], spine: [5, 4, 0], chest: [6, 4, 0], head: [-6, 0, 0],
      hRc: [-1.25, 2.2, 0.75], tip: [-0.05, 1, 0.12], hLc: [1.15, 2.0, 0.35], slide: -0.6,
      fL: [0.44, 0, 0.3, 12], fR: [-0.46, 0, -0.25, -22], look: 0.6, fistR: 1, fistL: 1,
    },
  }),
  player: build('player', PLAYER, {
    grip: 0.075, knuckle: 0.07, scale: 1, heel: 0.07,
    guard: {
      hip: [0, -0.06, 0], hipR: [3, -14, 0], spine: [4, 5, 0], chest: [4, 6, 0], head: [-6, 3, 0],
      hRc: [-0.2, 1.05, 0.34], tip: [0.16, 0.75, 0.62], two: -0.15, hLc: [0.2, 1.0, 0.25], slide: 0,
      fL: [0.13, 0, 0.18, 10], fR: [-0.15, 0, -0.16, -28], look: 0.5, fistR: 1, fistL: 0.8,
    },
  }),
};
