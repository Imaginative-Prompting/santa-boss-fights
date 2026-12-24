// An arm of one of the frozen knights, reaching up out of black water: shoulder below y=0, hand closing toward +z.
const S = [0, -.42, -.10], E = [.05, .16, -.13], W = [0, .56, -.02], P = [0, .655, .035];
export default { rig: 'static', cell: .0065, tris: 2600, build(k) {
  const skin = k.part('skin', { color: '#8fa2b3', rough: .38, smooth: .018, mat: 'skin' });
  skin.capsule(E, W, .043, .031).ellipsoid(P, [.047, .058, .026], { rot: [28, 0, 0] });
  const F = [[-.036, .075, -.22], [-.013, .09, -.06], [.012, .086, .08], [.036, .07, .24]];
  for (const [x, l, a] of F) {
    const b = [x, .70, .055], m = [x + Math.sin(a) * l * .5, .70 + l * .62, .085], t = [x + Math.sin(a) * l * .7, .70 + l * .66, .085 + l * .62], u = [x + Math.sin(a) * l * .7, .70 + l * .30, .085 + l * .92];
    skin.path([b, m, t, u], [.0135, .0145, .0125, .009]);
    skin.sphere(m, .0155);
  }
  skin.path([[-.036, .635, .035], [-.085, .665, .075], [-.082, .70, .125]], [.018, .0165, .011]);
  for (const x of [-.022, 0, .022]) skin.path([[x * .6, .58, .0], [x, .665, .062]], [.006, .0075]);          // sinews
  skin.displace((x, y, z) => .0022 * k.fbm(x * 40, y * 26, z * 40), .01);
  skin.paint((x, y, z, a, { ao }) => { const c = k.smoothstep(.62, .80, y), n = k.fbm(x * 18, y * 9, z * 18); a.color = n > .16 ? '#6f8496' : c > .75 ? '#5b6d82' : ao < .55 ? '#526679' : '#95a8b8'; return a; });
  const cloth = k.part('sleeve', { color: '#232a38', rough: .55, smooth: .03, mat: 'wool' });
  cloth.capsule(S, E, .10, .072).capsule(E, [.035, .30, -.10], .073, .064);
  cloth.sphere([.09, .33, -.05], .035, { op: 'sub' }).sphere([-.03, .335, -.15], .03, { op: 'sub' }).sphere([.0, .33, -.04], .022, { op: 'sub' });
  cloth.displace((x, y, z) => .010 * k.ridged(x * 9, y * 4 + x * 3, z * 9), .025);
  const steel = k.part('vambrace', { color: '#56606f', rough: .42, metal: .85, smooth: .008, mat: 'steel' });
  steel.capsule([.034, .30, -.096], [.012, .47, -.046], .058, .047).capsule([.034, .28, -.10], [.012, .49, -.04], .049, .038, { op: 'sub' });
  steel.displace((x, y, z) => .0018 * k.fbm(x * 30, y * 30, z * 30), .008);
  steel.paint((x, y, z, a, { ao }) => { const n = k.fbm(x * 22, y * 22, z * 22); a.color = n > .12 ? '#4a3a30' : ao < .6 ? '#2b323d' : '#66717f'; a.rough = n > .12 ? .8 : .4; return a; });
} };
