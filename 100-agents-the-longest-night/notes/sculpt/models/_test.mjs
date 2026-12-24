// Smallest useful example: copy this. node notes/sculpt/build.mjs _test
export default { rig: 'player', cell: 0.008, tris: 20000, build(k, B) {
  const cloth = k.part('tunic', { color: '#3b4a63', rough: .9, smooth: .05, mat: 'wool' });
  cloth.capsule(B.hips, B.chest, .15, .17, { bone: 'spine' }).capsule(B.chest, B.neck, .17, .07, { bone: 'chest' });
  cloth.capsule(B.upperArmL, B.foreArmL, .065, .05, { bone: 'upperArmL', mirror: true }).capsule(B.foreArmL, B.handL, .05, .035, { bone: 'foreArmL', mirror: true });
  cloth.displace((x, y, z) => .006 * k.ridged(x * 9, y * 5, z * 9), .02);
  const legs = k.part('legs', { color: '#5a4030', rough: .6, smooth: .04, mat: 'leather' });
  legs.capsule(B.thighL, B.shinL, .085, .06, { bone: 'thighL', mirror: true }).capsule(B.shinL, B.footL, .06, .045, { bone: 'shinL', mirror: true }).capsule(B.footL, B.toeL, .045, .035, { bone: 'footL', mirror: true });
  const head = k.part('head', { color: '#c98d72', rough: .55, smooth: .02, mat: 'skin' }); head.ellipsoid([0, 1.68, .03], [.085, .115, .1], { bone: 'head' }); head.sphere([.035, 1.69, .125], .016, { op: 'sub', mirror: true });
  const buckle = k.part('buckle', { color: '#d9a441', rough: .3, metal: 1, mat: 'gold', cell: .004, smooth: .004 }); buckle.torus([0, 1.02, .165], .035, .008, { rot: [90, 0, 0], bone: 'hips' }).path([[0, 1.0, .17], [.05, 1.04, .18], [.1, 1.0, .15]], [.01, .012, .002], { bone: 'hips' });
} };
