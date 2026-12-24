// What the death shots need beside the two of them: the cup you dropped, and the inside of his sack.
// Everything is built once at load and only shown when it is filmed.
import * as THREE from 'three';
import { groundHeight } from '../world/terrain.js';

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

// the trampled snow as it lies now
const groundOf = (G) => (x, z) => G.snow?.heightAt?.(x, z) ?? groundHeight(x, z);

// ------------------------------------------------------------------------------------------------ the flask you were drinking from
const RUN = 3.2;                   // seconds until it is empty
function makeCup(G) {
  const ground = groundOf(G);
  const root = new THREE.Group(); root.name = 'death_flask'; root.visible = false;
  const cup = new THREE.Group(); root.add(cup);
  let own = null;                  // the knight's flask itself: same shape, same material, so its window shows the cocoa sinking

  // the cocoa: eats its way through the snow, away from the mouth
  const N = 26, geo = new THREE.PlaneGeometry(1.1, 0.9, N, N).rotateX(-Math.PI / 2);
  const u = { uGrow: { value: 0 } };
  const mat = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
  mat.name = 'cocoa';
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvC = position.xz;')
      // three centimetres towards the lens, same place on the screen: the snow, drawn a little rougher than it is measured, never cuts it
      .replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position = projectionMatrix * vec4(mvPosition.xyz * (1. - .03 / max(.2, length(mvPosition.xyz))), 1.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      varying vec2 vC; uniform float uGrow;
      float cH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float cN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(cH(i), cH(i + vec2(1,0)), f.x), mix(cH(i + vec2(0,1)), cH(i + vec2(1,1)), f.x), f.y); }
      float cField;`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
      { vec2 p = vC; float n = cN(p * 9.) * .5 + cN(p * 23.) * .3 + cN(p * 61.) * .2;
        float along = p.x + .02;                                     // poured towards +x
        float d = length(vec2(along * (along > 0. ? .62 : 2.4), p.y * (1.5 - .5 * smoothstep(0., .4, along)))) + (n - .5) * .16;
        cField = uGrow * .36 - d;
        float wet = smoothstep(.0, .05, cField), soak = smoothstep(-.035, .015, cField);
        diffuseColor.rgb = mix(vec3(.38, .31, .25), mix(vec3(.158, .104, .064), vec3(.078, .049, .030), smoothstep(.03, .16, cField)), wet);
        diffuseColor.a = soak * (.55 + .45 * wet) * smoothstep(.54, .44, abs(p.x)) * smoothstep(.45, .36, abs(p.y)); if (diffuseColor.a < .01) discard; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.9, .5, smoothstep(.0, .06, cField));');
  };
  const spill = new THREE.Mesh(geo, mat); spill.receiveShadow = true; spill.renderOrder = 2; root.add(spill);
  G.scene.add(root);

  const at = new THREE.Vector3(), lip = new THREE.Vector3(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), e = new THREE.Euler(), up = new THREE.Vector3(0, 1, 0);
  let t = 0, yaw = 0, puff = 0, floor = 0, roll = 0;
  return {
    object: root,
    /** Falls out of the hand and comes to rest here. `view` = where the lens stands, seen from the flask; side = -1 | 1 which way it pours. */
    drop(pos, view, side = 1) {
      const f = G.flask?.mesh; if (f && !own) { own = new THREE.Mesh(f.geometry, f.material); own.frustumCulled = false; own.castShadow = true; cup.add(own); }
      floor = ground(pos.x, pos.z); at.set(pos.x, floor, pos.z); t = 0; puff = 0; u.uGrow.value = 0;
      yaw = view + side * 1.05; roll = Math.PI + side * 0.75; root.position.copy(at); root.visible = true;
      spill.rotation.set(0, yaw - Math.PI / 2, 0); spill.position.set(Math.sin(yaw) * 0.14, 0, Math.cos(yaw) * 0.14); spill.updateMatrix();
      const p = geo.attributes.position, c = Math.cos(spill.rotation.y), s = Math.sin(spill.rotation.y);
      for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = p.getZ(i), wx = at.x + spill.position.x + x * c + z * s, wz = at.z + spill.position.z - x * s + z * c;
        p.setY(i, ground(wx, wz) - floor + 0.012);
      }
      p.needsUpdate = true; geo.computeVertexNormals();
      this.update(0);
    },
    update(dt) {
      if (!root.visible) return;
      t += dt;
      // it lies on its side, mouth a little lower, the glass towards us
      e.set(Math.PI / 2 + 0.07, yaw, 0, 'YXZ'); q1.setFromEuler(e);
      const fall = clamp(t / 0.24, 0, 1), after = Math.max(0, t - 0.24);
      const hop = Math.abs(Math.sin(after * 15)) * Math.exp(-after * 9) * 0.045;
      cup.position.set(0, 0.043 + (1 - fall * fall) * 0.5 + hop, 0);
      q0.setFromAxisAngle(up, roll + Math.sin(after * 9) * Math.exp(-after * 3.2) * 0.3 + (1 - fall) * 2.5);      // rolls to and fro
      e.set((1 - fall) * -2.6, 0, (1 - fall) * 0.8); cup.quaternion.setFromEuler(e).premultiply(q1).multiply(q0);
      u.uGrow.value = 0.18 * smooth(0.2, 0.3, t) + 0.82 * (1 - Math.exp(-Math.max(0, t - 0.25) * 0.85));
      puff -= dt;
      if (puff <= 0 && t > 0.3 && t < 9) {
        puff = 0.13 + t * 0.03; const k = hash(t * 91) * (0.06 + 0.2 * u.uGrow.value);
        lip.set(at.x + Math.sin(yaw) * (0.13 + k), floor + 0.1, at.z + Math.cos(yaw) * (0.13 + k));
        G.fx?.burst?.('breath', lip, { dir: up, n: 1, speed: 0.35, size: 0.16, life: 1.5 });
      }
    },
    /** After the flask on the belt has had its turn: that one is gone, this one runs out. */
    late() {
      if (!root.visible || !own || !G.flask) return;
      G.flask.mesh.visible = false; const f = G.flask.uniforms; if (f) { f.uFill.value = 0.95 * (1 - smooth(0.25, RUN, t)); f.uGlow.value = 1.25; f.uT.value = t; }
    },
    hide() { root.visible = false; },
  };
}

// ------------------------------------------------------------------------------------------------ inside the sack
// Drawn over the picture: sackcloth gathered around a hole that a cord pulls shut. Then dark, and the others open their eyes.
const EYES = 9;
function makeSack(G) {
  const u = {
    uHole: { value: 1 }, uTime: { value: 0 }, uAspect: { value: 1.78 }, uC: { value: new THREE.Vector2(-0.64, -0.3) }, uLamp: { value: 1 }, uPull: { value: 0 }, uFade: { value: 0 },
    uEye: { value: Array.from({ length: EYES }, () => new THREE.Vector4()) },        // x, y, size, open
  };
  const mat = new THREE.ShaderMaterial({
    name: 'sack_inside', uniforms: u, depthTest: true, depthFunc: THREE.AlwaysDepth, depthWrite: true, fog: false, toneMapped: false,   // (no depth is written while the test is off)
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = vec4(position.xy, -.998, 1.); }',
    fragmentShader: /* glsl */`
      precision highp float;
      varying vec2 vP; uniform float uHole, uTime, uAspect, uLamp, uPull, uFade; uniform vec2 uC; uniform vec4 uEye[${EYES}];
      float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1,0)), f.x), mix(h(i + vec2(0,1)), h(i + vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ return n(p) * .5 + n(p * 2.1 + 7.) * .3 + n(p * 4.3 + 3.) * .2; }
      // height of the gathered cloth: deep pleats at the cord, loosening into the dark
      float cloth(float a, float r, float d){
        float tight = 1. + 1.6 * uPull, w = .35 * fbm(vec2(a * 2.3 + 9., r * 1.7));
        float big = sin(a * 11. + w * 7. + uTime * .13), mid = sin(a * 26. - w * 9.), fine = sin(a * 57. + w * 13.);
        return (big * .55 * smoothstep(0., .7, d) + mid * .38 * exp(-d * .9) + fine * .2 * exp(-d * 3.5)) * tight + fbm(vec2(a * 4., r * 3.)) * .5;
      }
      void main(){
        vec2 p = vP * vec2(uAspect, 1.) - uC; float r = length(p), a = atan(p.y, p.x);
        float R = uHole * (1. + .06 * sin(a * 3. + 1.) + .045 * sin(a * 11. + 2.) + .02 * sin(a * 26.)) - .012;
        float d = r - R, px = fwidth(r) + 1e-4;
        if (d < 0.) discard;
        // light: a slope of the cloth height, moonlight falls in through the hole, the lantern glows below
        float e = .012, c0 = cloth(a, r, d), dx = cloth(a + e / max(r, .15), r, d) - c0, dr = cloth(a, r + e, d + e) - c0;
        vec3 N = normalize(vec3(-dx / e * .10, -dr / e * .10, 1.));                          // around, outwards, to us
        float open = smoothstep(0., .55, uHole);
        float moon = max(0., dot(N, normalize(vec3(.35, -.75, .5)))) * exp(-d * 2.3) * open;
        vec2 L = p - vec2(-.55, -1.18); float l = length(L);
        vec2 toL = -L / max(l, .01), er = p / max(r, .01), et = vec2(-er.y, er.x);
        float lamp = (.35 + .65 * max(0., dot(normalize(vec3(dot(toL, et), dot(toL, er), .75)), N))) * exp(-l * 1.55) * uLamp;
        float weave = (.5 + .5 * sin(p.x * 330. + sin(p.y * 40.) * .6)) * (.5 + .5 * sin(p.y * 330. + sin(p.x * 37.) * .6));
        vec3 base = mix(vec3(.150, .070, .036), vec3(.270, .132, .066), weave) * (.5 + .95 * fbm(p * 5.));
        float cav = smoothstep(-.9, .7, c0);
        vec3 col = base * cav * (moon * vec3(1.9, 2.4, 3.7) + lamp * vec3(7.5, 3.5, 1.2) + vec3(.012, .013, .020));
        // rim of cloth thin enough to let the night through
        col += vec3(.25, .32, .5) * .5 * smoothstep(.05, .0, d) * open * (.5 + .5 * cav);
        // the cord
        float cd = abs(d - .055 - .014 * sin(a * 11. + 2.)), cw = .0165, in_ = smoothstep(cw, cw - px * 1.5, cd), k = cd / cw;
        float tw = .5 + .5 * sin(a * 120. * max(uHole, .06) / .3 + (d - .055) * 260.);
        vec3 cord = vec3(.33, .27, .19) * (.35 + .65 * tw) * sqrt(max(0., 1. - k * k)) * (vec3(.5, .62, .95) * open * 1.5 + lamp * vec3(4., 2., .8) + .02);
        col = mix(col, cord, in_ * smoothstep(.0, .05, uHole + .02));
        // the others: the same small gold lights that looked at you while he sewed
        for (int i = 0; i < ${EYES}; i++) {
          vec4 E = uEye[i]; if (E.w <= .001) continue;
          vec2 q = vP * vec2(uAspect, 1.) - E.xy; float k = E.z / .05; q.x = abs(q.x) - E.z * 1.25;
          float open_ = E.w, y = q.y / max(.15, open_) + q.x * .35, q2 = (q.x * q.x + y * y * 2.2) / (k * k), halo = dot(q, q) / (k * k);
          col += (vec3(2.3, .98, .10) * exp(-q2 / .000060) + vec3(1.1, .34, .03) * exp(-q2 / .00022) + vec3(.40, .13, .015) * .55 * exp(-halo / .0016)) * open_;
        }
        col *= 1. - uFade;
        gl_FragColor = vec4(col, 1.);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); mesh.name = 'sack_inside';
  mesh.frustumCulled = false; mesh.renderOrder = 990; mesh.visible = false; G.scene.add(mesh);
  const seat = [[-1.12, -0.44, 0.072], [1.36, -0.55, 0.058], [-0.7, -0.6, 0.046], [-1.46, 0.16, 0.05], [1.45, 0.3, 0.044], [-0.42, 0.84, 0.034], [1.02, -0.72, 0.05], [-1.36, -0.82, 0.064], [0.66, 0.86, 0.032]];        // beside the word and in the corners, never on a line of text
  let many = 1;
  return {
    object: mesh, material: mat,
    /** @param {number} n how many he has already put in here (your earlier deaths) */
    open(n) {
      many = clamp(Math.round(n) + 2, 1, EYES); mesh.visible = true;
      u.uHole.value = 1.4; u.uFade.value = 0; u.uPull.value = 0; u.uLamp.value = 1;
      seat.forEach(([x, y, s], i) => u.uEye.value[i].set(x, y, s, 0));
    },
    run(t) {
      u.uTime.value = t; u.uAspect.value = G.camera.aspect || 1.78;
      // three pulls on the cord, each one slips back a little
      const pull = (a, b) => smooth(a, b, t);
      const hole = 1.25 - 0.55 * pull(0.0, 0.32) - 0.38 * pull(0.55, 0.85) - 0.33 * pull(1.1, 1.42);
      u.uHole.value = Math.max(0, hole + 0.02 * Math.sin(t * 9) * (hole > 0.1 ? 1 : 0)); u.uPull.value = 1 - clamp(hole, 0, 1);
      if (hole < 0.015) u.uHole.value = 0;
      // the lantern: nearly drowned, one last flare, then an ember
      const flick = 0.8 + 0.2 * Math.sin(t * 31) * Math.sin(t * 13.3 + 1);
      u.uLamp.value = (0.55 + 0.45 * smooth(0.9, 1.5, t)) * (1 - 0.8 * smooth(1.75, 2.35, t)) * flick;
      for (let i = 0; i < EYES; i++) {
        const e = u.uEye.value[i]; if (i >= many) { e.w = 0; continue; }
        const born = 1.85 + i * 0.16 + hash(i) * 0.12, blink = Math.abs(((t * 0.7 + hash(i + 9) * 3) % 2.6) - 0.09);
        e.w = smooth(born, born + 0.16, t) * smooth(0.0, 0.07, blink);
      }
    },
    hide() { mesh.visible = false; },
  };
}

// ------------------------------------------------------------------------------------------------ the sword that lands
// The knight's own blade: thrown up by the blow, it comes down point first and shivers.
function makeSword(G) {
  const ground = groundOf(G);
  const rest = new THREE.Vector3(), axis = new THREE.Vector3(), qr = new THREE.Quaternion(), q = new THREE.Quaternion();
  let t = 0, live = false; const spot = { position: rest };
  return {
    object: spot,
    get ready() { return !!(G.sword?.plant && G.sword?.group); },
    drop(pos, view) {
      const y = ground(pos.x, pos.z);
      G.sword.plant(pos.x, pos.z, { yaw: view + Math.PI / 2 + 0.35, lean: 0.17, depth: 0.27, y });
      const g = G.sword.group; rest.set(pos.x, y, pos.z); axis.set(0, 1, 0).applyQuaternion(g.quaternion); spot.at = g.position.clone(); qr.copy(g.quaternion); t = 0; live = true; this.update(0);
    },
    update(dt) {
      if (!live) return;
      t += dt; const g = G.sword?.group; if (!g) return;
      const f = clamp(t / 0.28, 0, 1), after = Math.max(0, t - 0.28);
      g.position.copy(spot.at).addScaledVector(axis, -(1 - f) * 2.6);           // the axis points into the ground
      q.setFromAxisAngle(X, Math.sin(after * 47) * Math.exp(-after * 5.5) * 0.055 * (after > 0 ? 1 : 0));
      // it shivers around the point where the snow holds it, not around the grip
      g.quaternion.copy(qr).multiply(q); if (after > 0) g.position.copy(rest).addScaledVector(w.set(0, 1, 0).applyQuaternion(g.quaternion), -0.88);
      g.updateMatrixWorld(true);
    },
    hide() { if (live) { live = false; } },
  };
}
const X = new THREE.Vector3(1, 0, 0), w = new THREE.Vector3();

export function makeDeathProps(G) {
  const cup = makeCup(G), sack = makeSack(G), sword = makeSword(G);
  return { cup, sack, sword, update(dt) { cup.update(dt); sword.update(dt); }, late() { cup.late(); }, hide() { cup.hide(); sack.hide(); sword.hide(); } };
}
