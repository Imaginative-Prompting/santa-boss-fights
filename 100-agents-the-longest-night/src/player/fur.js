// @module key=playerFur order=23
// The knight's wolf-fur collar: ~1700 single strands round the shoulders, rooted on the sculpted core (notes/sculpt/models/player.mjs).
// One draw call, ~5k triangles. Strands bend in the wind, lag behind when he moves and whip round when he rolls. Hides the cape's pin line.
// Also swings the drooping tip of the hood (a damped spring; the material bends the cloth by uHoodLag).
import * as THREE from 'three';
import { RIGS } from '../anim/rig.js';
let wind = null; try { ({ wind } = await import('../world/wind.js')); } catch {}

// ring round the neck in bind pose: x, y, z, radius of the core (same table as COLLAR in the sculpt)
const RING = [[0, 1.425, .098, .022], [.095, 1.440, .066, .029], [.158, 1.456, -.005, .036], [.120, 1.472, -.078, .041], [0, 1.478, -.108, .043], [-.120, 1.472, -.078, .041], [-.158, 1.456, -.005, .036], [-.095, 1.440, .066, .029]];
const N = 1700;

function geometry() {
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const P = RING.length, at = (u, k) => { const i = Math.floor(u), t = u - i, g = (j) => RING[(j + P) % P][k], a = g(i - 1), b = g(i), c = g(i + 1), d = g(i + 2); return .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); };
  const pos = new Float32Array(N * 15), nor = new Float32Array(N * 15), col = new Float32Array(N * 15), tip = new Float32Array(N * 10), idx = new Uint16Array(N * 9);
  const c = new THREE.Vector3(), o = new THREE.Vector3(), tan = new THREE.Vector3(), r = new THREE.Vector3(), dir = new THREE.Vector3(), side = new THREE.Vector3(), p = new THREE.Vector3(), n = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < N; i++) {
    const u = rnd() * P, el = -.75 + rnd() * 3.1;                                    // el: angle round the tube, 0 = outwards, PI/2 = up
    c.set(at(u, 0), at(u, 1), at(u, 2)); const R = at(u, 3); o.set(c.x, 0, c.z + .01).normalize(); tan.crossVectors(up, o);
    r.copy(o).multiplyScalar(Math.cos(el)).addScaledVector(up, Math.sin(el));
    const L = (.040 + .038 * rnd()) * (el > 1.7 ? .6 : 1), sw = (rnd() - .5) * 1.1, w = .0034 + .0022 * rnd();
    dir.copy(r).multiplyScalar(.75).addScaledVector(up, -.42).addScaledVector(o, .28).addScaledVector(tan, sw).normalize();
    side.crossVectors(dir, r).normalize().applyAxisAngle(dir, (rnd() - .5) * 1.4);
    const pale = rnd() < .12 ? 1.7 : .75 + .5 * rnd(), snow = r.y > .55 && rnd() < .28 ? 1 : 0;
    for (let v = 0; v < 5; v++) {
      const s = v === 4 ? 1 : v > 1 ? .5 : 0, sd = v === 4 ? 0 : v % 2 ? 1 : -1;
      p.copy(c).addScaledVector(r, R * .86).addScaledVector(dir, L * s).addScaledVector(up, -L * .55 * s * s).addScaledVector(side, sd * w * (1 - s * .35));
      n.copy(r).multiplyScalar(.8).addScaledVector(dir, .35).addScaledVector(up, .15).normalize();
      const j = i * 15 + v * 3, k = pale * (.028 + .125 * s * s); p.toArray(pos, j); n.toArray(nor, j);
      col[j] = k * 1.06; col[j + 1] = k * .95; col[j + 2] = k * .84;
      if (snow && s > .4) { const q = s === 1 ? .55 : .22; col[j] += (.40 - col[j]) * q; col[j + 1] += (.47 - col[j + 1]) * q; col[j + 2] += (.60 - col[j + 2]) * q; }
      tip[i * 10 + v * 2] = s; tip[i * 10 + v * 2 + 1] = i * .37 % 6.283;
    }
    idx.set([0, 1, 2, 1, 3, 2, 2, 3, 4].map((v) => v + i * 5), i * 9);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aTip', new THREE.BufferAttribute(tip, 2));
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); g.boundingSphere.radius += .08; return g;
}

export default function create(G) {
  const uni = { uDrag: { value: new THREE.Vector3() }, uFurT: { value: 0 }, uFrost: { value: 0 }, uFurFill: { value: .55 }, uFurMelt: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side: THREE.DoubleSide });
  mat.name = 'playerFur';
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uni, wind?.uniforms || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec2 aTip; uniform vec3 uDrag; uniform float uFurT; varying float vTip;
      ${wind?.glsl || 'vec3 windSway(vec3 p, float f) { return vec3(0.); }'}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
      { vTip = aTip.x; float k = aTip.x * aTip.x; mat3 m3 = mat3(modelMatrix); vec3 wp = (modelMatrix * vec4(position, 1.)).xyz;
        vec3 w = windSway(wp, .045) + vec3(sin(uFurT * 7. + aTip.y), .3 * sin(uFurT * 9. + aTip.y * 2.), cos(uFurT * 6. + aTip.y)) * .0022 + uDrag;
        float l = length(w); w *= min(1., .034 / max(l, 1e-5)); transformed += k * (w * m3); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n varying float vTip; uniform float uFrost, uFurFill, uFurMelt;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.034, .029, .025), smoothstep(0., .05, vColor.b - vColor.r) * uFurMelt); // the snow on him melts in the fire\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42,.50,.62), uFrost * vTip);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      { float rim = pow(max(0., 1. - abs(dot(normalize(vNormal), normalize(vViewPosition)))), 2.5); totalEmissiveRadiance += vec3(.52, .66, 1.) * rim * vTip * .085 * (1. - .5 * uFurMelt);
        float kf = dot(normalize(vNormal), vec3(-.40, .38, .835)) * .5 + .5; totalEmissiveRadiance += (diffuseColor.rgb * .5 + vec3(.012, .015, .024)) * kf * kf * uFurFill; } // camera-side fill: with the fire in front of him his back would be a hole`);
  };
  mat.customProgramCacheKey = () => 'playerFur' + (wind ? 1 : 0);
  const mesh = new THREE.Mesh(geometry(), mat); mesh.name = 'playerFur'; mesh.castShadow = false; mesh.receiveShadow = true; mesh.userData.noCamFade = true;
  const rest = RIGS.player.rest.chest, last = new THREE.Vector3(), now = new THREE.Vector3(), v = new THREE.Vector3(); let has = false, bone = null;
  // hood tip: rigid position T(t) in the head bone's space, the cloth hangs behind it on a spring (2 Hz, lightly damped)
  const TIP = new THREE.Vector3(0, .222, -.25), tNow = new THREE.Vector3(), tLast = new THREE.Vector3(), tVel = new THREE.Vector3(), tVelLast = new THREE.Vector3(), off = new THREE.Vector3(), offV = new THREE.Vector3(), gust = new THREE.Vector3(), hf = new THREE.Vector3(); let head = null, tipHas = 0;
  function hood(dt) {
    const lag = G.playerBody?.materials?.uniforms?.uHoodLag?.value; head ||= G.playerBody?.bones?.head; if (!lag || !head || !(dt > 0)) return;
    tNow.copy(TIP).applyMatrix4(head.matrixWorld); tVel.copy(tNow).sub(tLast).divideScalar(Math.max(dt, .004)); tLast.copy(tNow);
    if (tipHas < 2 || tVel.lengthSq() > 900) { tipHas++; tVelLast.copy(tVel); off.set(0, 0, 0); offV.set(0, 0, 0); lag.set(0, 0, 0); return; }   // first frames, teleports
    offV.addScaledVector(v.copy(tVel).sub(tVelLast), -.62); tVelLast.copy(tVel);                 // inertia: the tip keeps the old speed
    gust.set(0, 0, 0); if (wind?.at) { wind.at(tNow.x, tNow.y, tNow.z, gust); gust.multiplyScalar(.0035); if (gust.length() > .03) gust.setLength(.03); }
    for (let i = 0, h = dt / 2; i < 2; i++) { offV.addScaledVector(v.copy(off).sub(gust), -170 * h).multiplyScalar(Math.exp(-5.2 * h)); off.addScaledVector(offV, h); }
    hf.set(0, 0, 1).transformDirection(head.matrixWorld); const f = off.dot(hf), push = offV.dot(hf);   // forwards the cloth meets the back of his head: it stops there and drops back
    if (f > .022) { off.addScaledVector(hf, .022 - f); if (push > 0) offV.addScaledVector(hf, -1.25 * push); }
    const l = off.length(); if (l > .09) { off.multiplyScalar(.09 / l); offV.multiplyScalar(.6); } lag.copy(off);
  }
  mesh.position.set(-rest[0], -rest[1], -rest[2]);
  return {
    mesh,
    async init() { bone = G.playerBody?.bones?.chest || null; if (bone) bone.add(mesh); },
    late() {
      if (!bone) return; const dt = Math.min(.05, G.rdt || .016); uni.uFurT.value += dt; hood(Math.min(.05, G.dt || 0));
      const fire = Math.min(1, Math.max(0, G.lights?.phase || 0)); uni.uFurFill.value = .55 + .45 * fire; uni.uFurMelt.value += (fire - uni.uFurMelt.value) * Math.min(1, dt * 1.6);
      now.set(rest[0], rest[1] + .2, rest[2]).applyMatrix4(mesh.matrixWorld);
      if (has && G.dt > 0) { v.copy(last).sub(now).divideScalar(Math.max(G.dt, .008)).multiplyScalar(.0085); if (v.lengthSq() < .04) uni.uDrag.value.lerp(v, 1 - Math.exp(-dt * 14)); } // strands lag behind the body
      last.copy(now); has = true;
      const dead = G.state === 'dead' || G.player?.state === 'dead'; uni.uFrost.value += ((dead ? .8 : 0) - uni.uFrost.value) * Math.min(1, dt * (dead ? .5 : 6));
    },
    reset() { has = false; tipHas = 0; uni.uDrag.value.set(0, 0, 0); uni.uFrost.value = 0; uni.uFurMelt.value = 0; },
  };
}
