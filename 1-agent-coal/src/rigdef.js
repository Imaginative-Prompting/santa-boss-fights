// Bind-pose joints for both fighters. Shared by the sculptor (notes/tools/bake.mjs) and the game.
// Y up, characters face +Z, their left is +X.
function mirror(list) {
  const out = [];
  for (const [n, p, q] of list) {
    out.push([n, p, q]);
    if (n.endsWith('L')) out.push([n.slice(0, -1) + 'R', p.endsWith('L') ? p.slice(0, -1) + 'R' : p, [-q[0], q[1], q[2]]]);
  }
  return out;
}
export const HERO = {
  S: 1, grip: 0.075,
  bones: mirror([
    ['root', '', [0, 0, 0]],
    ['pelvis', 'root', [0, 0.96, 0]],
    ['spine', 'pelvis', [0, 1.09, 0]],
    ['chest', 'spine', [0, 1.27, 0]],
    ['neck', 'chest', [0, 1.5, 0]],
    ['head', 'neck', [0, 1.59, 0.015]],
    ['uarmL', 'chest', [0.19, 1.425, 0]],
    ['farmL', 'uarmL', [0.392, 1.222, 0]],
    ['handL', 'farmL', [0.582, 1.036, 0.02]],
    ['thighL', 'pelvis', [0.1, 0.92, 0]],
    ['shinL', 'thighL', [0.112, 0.5, 0.015]],
    ['footL', 'shinL', [0.118, 0.09, -0.01]],
  ]),
};
const sk = [];
export const SKIRT_N = 8;
for (let i = 0; i < SKIRT_N; i++) {
  const a = (i / SKIRT_N) * Math.PI * 2;
  sk.push(['ska' + i, 'pelvis', [Math.sin(a) * 0.64, 1.5, Math.cos(a) * 0.6 + 0.03]]);
  sk.push(['skb' + i, 'ska' + i, [Math.sin(a) * 0.84, 0.96, Math.cos(a) * 0.79 + 0.03]]);
}
export const SANTA = {
  S: 1.9, grip: 0.17,
  bones: mirror([
    ['root', '', [0, 0, 0]],
    ['pelvis', 'root', [0, 1.55, 0]],
    ['spine', 'pelvis', [0, 1.82, 0]],
    ['chest', 'spine', [0, 2.22, 0]],
    ['neck', 'chest', [0, 2.72, 0.05]],
    ['head', 'neck', [0, 2.88, 0.1]],
    ['uarmL', 'chest', [0.56, 2.56, 0]],
    ['farmL', 'uarmL', [0.99, 2.13, 0.0]],
    ['handL', 'farmL', [1.39, 1.74, 0.05]],
    ['thighL', 'pelvis', [0.27, 1.48, 0]],
    ['shinL', 'thighL', [0.3, 0.84, 0.03]],
    ['footL', 'shinL', [0.31, 0.2, -0.02]],
    ['hat1', 'head', [0, 3.3, 0.0]],
    ['hat2', 'hat1', [0.01, 3.56, -0.14]],
    ['hat3', 'hat2', [0.04, 3.62, -0.42]],
    ['beard1', 'head', [0, 2.8, 0.36]],
    ['beard2', 'beard1', [0, 2.4, 0.72]],
  ]).concat(sk),
};
