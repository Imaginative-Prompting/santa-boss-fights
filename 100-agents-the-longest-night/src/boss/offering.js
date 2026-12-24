// @module key=offering order=37
// The cup in the snow. You may set your cocoa down for him instead of drinking it. In seventeen hundred years of
// other people's houses nobody has left one out for HIM, and he answers what you do with that:
//   let him drink       he strikes your worst habit off the list, and owes you one mercy: a blow that would have killed
//                       you stops in front of your face (combat asks spare())
//   hit him meanwhile   the best free hit of the fight. He never forgets it, not even when you come back after dying
//   phase 2             it boils away before he can touch it. He stands there and looks at it
// Bus: offering:placed {pos}, offering:seen, offering:drink, offering:done, offering:betrayed, offering:refused,
//      offering:boiled, offering:mercy
import * as THREE from 'three';
import { TUNING } from '../tuning.js';
import { line } from '../text.js';

const T = {
  minDist: 3,          // m between you and him: closer than this he is on you before you are up
  kneel: 1.35, putAt: 0.8,
  putX: 0.76, putZ: 0.46,   // to the left of him and a little in front: past the cape, where you can see it
  walkSpeed: 1.9, ahead: 1.5, side: -0.27,   // the cup ends up this far in front of him, a little to his right
  patience: 14,        // s he may take to get there before he gives up
  crit: 150,           // what a blow costs him while he drinks
  mercyTime: 1.6,
  ...(TUNING.offering || {}),
};
const STORE = 'tln.cup';
const TAU = Math.PI * 2;
const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };

/* ------------------------------------------------------------ the cup: dented enamel, a little too big for a knight */
const R = 0.105, H = 0.2;
export function buildCup() {
  const profile = [[0, 0], [R * 0.8, 0], [R * 0.86, 0.008], [R * 0.9, 0.03], [R, H * 0.55], [R * 1.04, H * 0.93], [R * 1.1, H * 0.975], [R * 1.1, H], [R * 1.02, H], [R * 0.96, H * 0.9], [R * 0.9, H * 0.4], [0, H * 0.36]];
  const body = new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), 40);
  const colors = [], c = new THREE.Color(), bone = new THREE.Color('#cfc7b4'), rim = new THREE.Color('#1d2c4d'), iron = new THREE.Color('#241d1b');
  const p = body.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z);
    // dents, and chips where the enamel has gone at the rim and the foot
    const dent = Math.exp(-((wrap(a - 1.1) / 0.5) ** 2) - (((y - 0.09) / 0.05) ** 2)) * 0.011 + Math.exp(-((wrap(a + 2.2) / 0.35) ** 2) - (((y - 0.14) / 0.04) ** 2)) * 0.008;
    const r = Math.hypot(x, z) || 1; p.setX(i, x - (x / r) * dent); p.setZ(i, z - (z / r) * dent);
    const chip = Math.sin(a * 5 + 1.3) + Math.sin(a * 11 + 0.4) * 0.7 + Math.sin(a * 23) * 0.35;
    if (y > H * 0.94) c.copy(chip > 1.15 ? iron : rim); else if (y < 0.012 && chip > 0.9) c.copy(iron); else c.copy(bone).multiplyScalar(0.92 + 0.08 * Math.sin(a * 3 + y * 40));
    colors.push(c.r, c.g, c.b);
  }
  body.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); body.computeVertexNormals();
  const nn = body.attributes.normal; for (let i = 0; i < nn.count; i++) if (Math.abs(nn.getX(i)) + Math.abs(nn.getY(i)) + Math.abs(nn.getZ(i)) < 1e-4) nn.setXYZ(i, 0, p.getY(i) < 0.01 ? -1 : 1, 0);
  const metal = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.34, metalness: 0.12, side: THREE.DoubleSide });
  const mug = new THREE.Mesh(body, metal);
  const handleShape = new THREE.TorusGeometry(0.055, 0.0125, 10, 26, Math.PI * 1.12).rotateZ(-Math.PI * 0.56).translate(R * 0.94, H * 0.5, 0);
  const n = handleShape.attributes.position.count, hc = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { hc[i * 3] = rim.r; hc[i * 3 + 1] = rim.g; hc[i * 3 + 2] = rim.b; }
  handleShape.setAttribute('color', new THREE.BufferAttribute(hc, 3));
  const handle = new THREE.Mesh(handleShape, metal);
  const cocoa = new THREE.Mesh(new THREE.CircleGeometry(R * 0.97, 28).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#4a2412', roughness: 0.18, emissive: '#c4571a', emissiveIntensity: 0.55 }));
  cocoa.position.y = H * 0.84;
  const group = new THREE.Group(); group.name = 'offering_cup';
  mug.castShadow = true; group.add(mug, handle, cocoa);
  return { group, mug, cocoa };
}

/** The handful of snow he sets it on: in a crater or on bare stone it still stands clear of the ground. */
const HEAP = 0.085;
function buildHeap() {
  const g = new THREE.SphereGeometry(1, 26, 10, 0, TAU, 0, Math.PI * 0.5), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(x, z), r = Math.hypot(x, z);
    const k = (0.31 + 0.035 * Math.sin(a * 3 + 0.6) + 0.02 * Math.sin(a * 7)) * (0.35 + 0.65 * r) ;
    p.setXYZ(i, r > 1e-4 ? (x / r) * r * k : 0, Math.pow(Math.max(0, y), 1.5) * (HEAP + 0.05) - 0.05 + 0.006 * Math.sin(a * 5 + r * 9) * r, r > 1e-4 ? (z / r) * r * k : 0);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#dce6f5', roughness: 0.92, metalness: 0 }));
  m.receiveShadow = true; m.name = 'offering_heap';
  return m;
}

/* one quad: the warm light the cup throws on the snow, and the steam that climbs out of it */
const GLOW_VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
export function buildGlow() {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { k: { value: 0 }, t: { value: 0 } }, vertexShader: GLOW_VERT,
    fragmentShader: 'varying vec2 vUv; uniform float k,t; void main(){ float d=length(vUv-.5)*2.; float a=pow(max(0.,1.-d),2.6)*(.92+.08*sin(t*5.3)); gl_FragColor=vec4(vec3(1.,.47,.16)*a*k,1.); }',
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2), material); m.renderOrder = 3; m.name = 'offering_glow';
  return m;
}
export function buildSteam() {
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: false, uniforms: { k: { value: 0 }, t: { value: 0 }, hot: { value: 0 } },
    // turns towards the camera around its own upright axis
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; vec4 o=modelMatrix*vec4(0.,0.,0.,1.); vec3 f=cameraPosition-o.xyz; vec3 r=normalize(vec3(f.z,0.,-f.x)); vec3 p=o.xyz+r*position.x+vec3(0.,position.y,0.); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }',
    fragmentShader: `varying vec2 vUv; uniform float k,t,hot;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float y=vUv.y, x=(vUv.x-.5)*2.; x+=(n(vec2(y*2.6-t*.55,3.))-.5)*1.1*y;
        float w=.13+.5*y, body=exp(-x*x/(w*w)); float wisps=n(vec2(x*2.4+7.,y*3.2-t*1.05))*.65+n(vec2(x*5.,y*6.5-t*1.9))*.35;
        float a=body*smoothstep(.34,.78,wisps)*smoothstep(0.,.1,y)*pow(max(1.-y, 0.),1.3)*k;
        gl_FragColor=vec4(mix(vec3(.52,.58,.70),vec3(1.5,.62,.24),max(hot,(1.-y)*.35)),a*.62); }`,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.35).translate(0, 0.675, 0), material); m.renderOrder = 6; m.name = 'offering_steam'; m.frustumCulled = false;
  return m;
}

export default function create(G) {
  const cup = buildCup(), glow = buildGlow(), steam = buildSteam(), heap = buildHeap();
  const root = new THREE.Group(); root.name = 'offering'; root.add(cup.group, heap, glow, steam); root.visible = false; G.scene.add(root);
  const say = (key) => { const l = line(key, { phase: G.boss?.phase }); if (l?.text) G.bus.emit('boss:say', { ...l, key: 'cup_' + key }); };
  const sound = (names, o) => { for (const n of names) { if (G.audio?.has ? G.audio.has(n) : n) { try { G.audio?.play?.(n, o); } catch { /* sound is never worth a fall */ } return; } } };

  let memory = { betrayed: false };
  try { Object.assign(memory, JSON.parse(localStorage.getItem(STORE) || '{}')); } catch { /* private window */ }
  const remember = (betrayed) => { memory.betrayed = betrayed; try { localStorage.setItem(STORE, JSON.stringify(memory)); } catch { /* private window */ } };

  // none → kneeling (you) → waiting → notice → walking → drinking | refusing | boiling → owed → none
  let stage = 'none', t = 0, used = false, owed = false, warmth = 0, warmthTo = 0, tilt = 0, inHand = 0, clipT = 0, putDown = false, hits = 0;
  const pos = new THREE.Vector3(), v = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), lean = new THREE.Quaternion(), axis = new THREE.Vector3();
  const go = (s) => { stage = s; t = 0; };
  const ground = (x, z) => { try { return G.snow?.height?.(x, z) ?? 0.13; } catch { return 0.13; } };

  const api = {
    get stage() { return stage; }, get owed() { return owed; }, get cup() { return stage === 'none' || stage === 'kneeling' ? null : pos; }, memory,
    /** May you set one down right now? (the prompt on the screen asks too) */
    can() {
      const p = G.player, b = G.boss;
      return !!(p && b?.pos && G.state === 'fight' && !G.courtesy?.open && !used && stage === 'none' && p.flasks > 0 && p.state === 'idle' && p.control !== false && !b.dead && Math.hypot(b.pos.x - p.pos.x, b.pos.z - p.pos.z) > T.minDist);
    },
    spare, offer,
  };

  /* ---------------------------------------------------------- you */
  function offer() {
    if (!api.can()) return false;
    const p = G.player;
    used = true; putDown = false; go('kneeling');
    p.vel.set(0, 0, 0); p.guard = false;
    p.busy?.('offer', T.kneel);                // plays the clip his own way, so that he also finds the way back to his gait
    p.state = 'offer'; p.stateT = 0;           // but no step cancels it: you kneel, or you roll out of it
    sound(['player.flask.open'], { pos: p.pos });
    return true;
  }
  function kneeling(dt) {
    const p = G.player;
    if (p.state !== 'offer') { if (!putDown) { held = false; used = false; spill(root.visible); go('none'); } else go('waiting'); return; }   // you were hit, or you thought better of it
    p.vel.multiplyScalar(Math.exp(-12 * dt));
    if (!putDown && t < T.putAt && G.input?.take?.('dodge', 0.1)) { held = used = false; root.visible = false; warmth = warmthTo = 0; go('none'); backToIdle(); return; }
    if (!putDown && t > 0.16) {
      const h = p.anim?.weapon?.('L', 0.02);
      if (h) {
        if (!root.visible || !cup.group.visible) { root.visible = true; heap.visible = false; cup.group.visible = cup.cocoa.visible = true; cup.cocoa.position.y = H * 0.84; warmth = 0; cup.group.scale.setScalar(0.01); }
        warmthTo = 0.5; cup.group.scale.setScalar(Math.min(1, cup.group.scale.x + dt * 7));
        cup.group.position.set((h[0] ?? h.x) + Math.sin(p.yaw) * 0.07, (h[1] ?? h.y) - H * 0.45, (h[2] ?? h.z) + Math.cos(p.yaw) * 0.07);
        cup.group.rotation.set(0, p.yaw + 0.8, 0); pos.copy(cup.group.position); pos.y = ground(pos.x, pos.z) + HEAP - 0.015; held = true;
      }
    }
    if (!putDown && t >= T.putAt) {
      held = false; cup.group.scale.setScalar(1);
      putDown = true; p.flasks = Math.max(0, p.flasks - 1);
      const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
      pos.set(p.pos.x + s * T.putZ + c * T.putX, 0, p.pos.z + c * T.putZ - s * T.putX); heap.position.set(pos.x, ground(pos.x, pos.z), pos.z); heap.rotation.y = p.yaw; heap.visible = true; heap.scale.y = 0.35; pos.y = heap.position.y + HEAP - 0.015;
      cup.group.rotation.set(0.05, p.yaw + 0.8, -0.04); tilt = 0; inHand = 0; cup.cocoa.position.y = H * 0.84; cup.cocoa.visible = true;
      root.visible = cup.group.visible = true; warmthTo = 1;
      G.snow?.stamp?.(pos.x, pos.z, 0.22, 0.05);
      G.fx?.burst?.('snow', pos, { n: 5, size: 0.4, speed: 0.6 });
      sound(['cup.set', 'player.flask.sigh'], { pos, gain: 0.8 });
      G.bus.emit('offering:placed', { pos: pos.clone() });
    }
    if (t >= T.kneel || (putDown && t > 1.1 && ((p.wish?.mag || 0) > 0.3 || G.input?.held?.('guard') || G.input?.newest?.(['dodge', 'attack', 'heavy', 'heal'])))) { backToIdle(); go('waiting'); }
  }
  function backToIdle() {
    const p = G.player; if (p.state !== 'offer') return;
    // the player's own way back to standing; a roll pressed on the way up still counts, so nothing is flushed
    p.setControl(false); p.control = true;
  }

  /* ---------------------------------------------------------- him */
  const gaze = [0, 0, 0], director = { update: direct, onLost: lost };   // gaze: what he looks at while the cup has him
  const take = () => { G.boss.takeOver(director); G.boss.gaze = gaze; };
  const lookAway = () => { if (G.boss && G.boss.gaze === gaze) G.boss.gaze = null; };
  const free = (wait) => { lookAway(); G.boss.release(wait); };
  function waiting() {
    const b = G.boss;
    if (!b || b.dead || b.move || b.staggered || b.asleep || b.taken || b.hidden) return;
    hits = 0; take(); go('notice');
    G.bus.emit('offering:seen', { pos });
    b.play('offer_notice', { fade: 0.25 });
    if (b.phase !== 2 && !memory.betrayed) say('seesCup');
  }

  const loco = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0, yawRate: 0, speed: 0, phase: 1, dt: 1 / 60, tick: 0, mood: 0 };
  /** Every step while he follows the cup and not you. */
  function direct(dt) {
    const b = G.boss;
    if (stage !== 'sparing') { const at = inHand ? cup.group.position : pos; gaze[0] = at.x; gaze[1] = at.y + 0.15; gaze[2] = at.z; }
    const dx = pos.x - b.pos.x, dz = pos.z - b.pos.z, d = Math.hypot(dx, dz), to = Math.atan2(dx, dz);
    if (stage === 'notice') { b.turnTo(to, 1.6, dt); if (t > 1.45) { go('walking'); b.play('loco', { fade: 0.3, loop: true }); } return; }
    if (stage === 'walking') {
      const aim = to - Math.atan2(T.side, T.ahead) * -1, reach = Math.hypot(T.ahead, T.side), y0 = b.yaw;
      const off = Math.abs(b.turnTo(d < reach + 0.5 ? aim : to, 2.1, dt));
      const speed = d > reach + 0.02 && Math.abs(wrap(to - b.yaw)) < 0.9 ? Math.min(T.walkSpeed + Math.max(0, Math.min(1.6, (d - 5) * 0.3)), (d - reach) * 2 + 0.25) : 0;
      const back = d < reach - 0.25 ? -0.8 : 0, go2 = back || speed;
      b.stepBy((dx / (d || 1)) * go2 * dt, (dz / (d || 1)) * go2 * dt, true);
      loco.x = b.pos.x; loco.z = b.pos.z; loco.yaw = b.yaw; loco.dt = dt; loco.tick++; loco.phase = b.phase; loco.yawRate = wrap(b.yaw - y0) / Math.max(dt, 1e-4);
      loco.speed = Math.abs(go2); loco.vx = Math.sin(wrap(to - b.yaw)) * go2; loco.vz = Math.cos(wrap(to - b.yaw)) * go2;
      b.rig?.setLoco?.(loco);
      if (d <= reach + 0.05 && d >= reach - 0.3 && off < 0.05) arrive();
      else if (t > T.patience) { spill(false); free(0.2); go('none'); }
      return;
    }
    b.turnTo(to - Math.atan2(T.side, T.ahead) * -1, 0.5, dt);
    if (stage === 'drinking') drinking(dt); else if (stage === 'refusing') refusing(); else if (stage === 'boiling') boiling(); else if (stage === 'sparing') sparing();
  }

  let next = 0, spoke = false, held = false;
  const DRINK = [[1.14, plant], [1.66, letGo], [2.8, knee], [3.42, grab], [5.35, sip], [6.9, breathe], [7.8, setBack], [8.68, takeStaff], [9.0, done]];
  function arrive() {
    const b = G.boss; clipT = 0; next = 0;
    if (b.phase === 2) { go('boiling'); b.play('offer_boil', { fade: 0.3 }); return; }
    if (memory.betrayed) { go('refusing'); b.play('offer_crush', { fade: 0.3 }); say('cupRefused'); return; }
    go('drinking'); b.play('offer_drink', { fade: 0.35 });
    G.bus.emit('offering:drink', { pos });
  }
  function drinking() {
    while (stage === 'drinking' && next < DRINK.length && t >= DRINK[next][0]) DRINK[next++][1]();
    // the last sips tip the cup towards his beard
    tilt = t > 4.85 && t < 6.75 ? ease((t - 4.85) / 0.6) * (1 - ease((t - 6.35) / 0.4)) : 0;
  }
  function plant() {
    const b = G.boss, s = Math.sin(b.yaw), c = Math.cos(b.yaw);
    v.set(b.pos.x - c * 1.15 + s * 0.6, 0, b.pos.z + s * 1.15 + c * 0.6);
    G.bus.emit('boss:step', { pos: v.clone(), weight: 0.7 }); G.fx?.burst?.('snow', v, { n: 8, size: 0.6, speed: 1.4 }); sound(['crozierPlant'], { pos: v, gain: 0.6 });
  }
  function letGo() { const b = G.boss, s = Math.sin(b.yaw), c = Math.cos(b.yaw); G.crozier?.plant?.({ x: b.pos.x - c * 1.15 + s * 0.6, z: b.pos.z + s * 1.15 + c * 0.6, yaw: b.yaw, lean: 0.045, leanYaw: b.yaw - 1.2, depth: 0.12 }); }
  function knee() { const b = G.boss; v.set(b.pos.x - Math.cos(b.yaw) * 0.44 - Math.sin(b.yaw) * 0.4, 0, b.pos.z + Math.sin(b.yaw) * 0.44 - Math.cos(b.yaw) * 0.4); G.bus.emit('boss:step', { pos: v.clone(), weight: 0.6 }); }
  function grab() { inHand = 1; sound(['cup.lift'], { pos }); }
  function sip() { say('drinks'); cup.cocoa.position.y = H * 0.5; sound(['player.flask.gulp'], { pos: G.boss.headPoint, gain: 1, rate: 0.55 }); }
  function breathe() { cup.cocoa.visible = false; G.bossEyes?.exhale?.(1); G.fx?.burst?.('steam', G.boss.headPoint, { n: 10, size: 1.3 }); }
  function setBack() { inHand = 0; sound(['cup.set'], { pos, gain: 0.8 }); }
  function takeStaff() { G.crozier?.hold?.(); }
  function done() {
    owed = true; warmthTo = 0.55; go('owed');
    note('offering');
    const worst = (G.list?.entries?.() || []).filter((e) => !e.good && !e.struck && e.count > 0).sort((a, b) => b.level - a.level || b.count - a.count)[0];
    if (worst) G.after(1.2, () => G.list?.strike?.(worst.key));
    say('thanks');
    G.bus.emit('offering:done', { pos, struck: worst?.key || null });
    free(1.6);
  }
  function refusing() { if (t >= 1.28 && warmthTo) { spill(true); remember(false); G.bus.emit('offering:refused', { pos }); } if (t >= 2.2) { go('none'); free(0.2); } }
  function boiling() {
    if (next === 0 && t >= 0.75) { next = 1; warmthTo = 1.6; steam.material.uniforms.hot.value = 1; G.fx?.burst?.('steam', pos, { n: 16, size: 1.6 }); sound(['iceCrack', 'player.flask.spill'], { pos }); }
    if (next === 1 && t >= 1.35) { next = 2; say('cupP2'); cup.cocoa.visible = false; }
    if (next === 2 && t >= 2.3) { next = 3; spill(true); note('offering'); G.bus.emit('offering:boiled', { pos }); }
    if (t >= 3.0) { go('none'); free(0.3); }
  }
  function note(key) {
    const H1 = G.list?.HABITS;
    if (H1 && !H1[key]) H1[key] = key === 'offering' ? { text: 'Left a cup out for me.', good: true, tags: [] } : { text: 'Struck me while I drank.', good: false, tags: ['gapclose', 'slow'] };
    try { G.list?.note?.(key); } catch (e) { G.report('offering note', e); }
  }
  /** The cup is gone: broken, or simply cold. */
  function spill(broken) {
    warmthTo = 0; inHand = 0; owed = false;
    if (broken) {
      cup.group.visible = false; G.fx?.burst?.('stone', pos, { n: 9, size: 0.4, speed: 2.4, color: 0xcfc7b4 }); G.fx?.burst?.('steam', pos, { n: 6 });
      G.fx?.decal?.('cocoa', pos, 0.5); sound(['lanternBreak'], { pos, gain: 0.5, rate: 1.4 });
    }
  }
  /** A stagger, the change of phase, your death: whatever takes him away from the cup. */
  function lost() {
    lookAway();
    if (stage === 'sparing') { go('none'); return; }
    G.crozier?.hold?.();
    if (stage === 'drinking' || stage === 'walking' || stage === 'notice') spill(stage === 'drinking');
    if (stage !== 'none' && stage !== 'owed') go('none');
  }

  G.bus.on('boss:hurt', (e) => {
    if (!['notice', 'walking', 'drinking'].includes(stage) || e.kind === 'betrayal' || e.id === 'betrayal') return;
    const deep = stage === 'drinking' && t > 1.1 && t < 8.6, b = G.boss, planted = stage === 'drinking' && next > 1 && next < 8;
    spill(true); remember(true); go('none');
    // his staff stands in the snow beside him: he snatches at it as he comes up
    if (planted) G.after(0.17, () => G.crozier?.hold?.()); else G.crozier?.hold?.();
    note('treachery'); say('betrayed');
    G.bus.emit('offering:betrayed', { pos: pos.clone(), deep });
    if (deep) G.after(0.05, () => { G.combat?.hitBoss?.({ id: 'betrayal', kind: 'betrayal', dmg: T.crit, posture: 0, pos: e.pos, heavy: true, crit: true }); });
    // it hurts him more than the sword does: a long look, and then no more patience
    b.play(b.phase === 2 ? 'recoil_heavy' : 'hurt_front', { fade: planted ? 0.17 : 0.06 });
    free(deep ? 1.1 : 0.7);
    G.after(deep ? 1.35 : 0.9, () => { if (G.state === 'fight' && !b.move && !b.staggered && !b.asleep) for (const id of ['cz_slam', 'cz_sweep2', 'cz_back2']) if (b.force?.(id)) break; });
  });

  /* ---------------------------------------------------------- the mercy */
  /** Combat asks when a blow of his would kill you. True once: he stops it. */
  let unguard = null;            // gives the player's mortality back; reset() does it too, because a restart clears the timers
  function spare() {
    if (!owed || G.state !== 'fight' || G.practice) return false;
    const b = G.boss; if (!b || b.dead) return false;
    owed = false;
    G.after(0.02, () => {
      if (G.state !== 'fight' || b.dead) return;
      spill(true);
      const p = G.player, god = p.god; p.god = true; unguard = () => { p.god = god; unguard = null; }; G.after(T.mercyTime + 0.4, () => unguard?.());
      b.cancel?.(); take(); clipT = 0; spoke = false; go('sparing');
      b.play('offer_spare', { fade: 0.09 });
      G.hitstop?.(0.22); G.slowmo?.(0.3, 0.9);
      G.bus.emit('offering:mercy', { pos: p.pos.clone() });
    });
    return true;
  }
  function sparing() {
    const b = G.boss, p = G.player;
    gaze[0] = p.pos.x; gaze[1] = 1.5; gaze[2] = p.pos.z;
    if (!spoke && t > 0.45) { spoke = true; say('mercy_cup'); }
    if (t > 2.4) { go('none'); free(0.8); }
  }

  /* ---------------------------------------------------------- the module */
  Object.assign(api, {
    fixed(dt) {
      t += dt;
      if (G.state !== 'fight') return;
      if (stage === 'none') { if (!G.courtesy?.open && G.input?.pressed?.('interact') && api.can()) offer(); } else if (stage === 'kneeling') kneeling(dt); else if (stage === 'waiting') waiting();
      if (stage === 'waiting' && t > 40) { spill(false); go('none'); }
    },
    update(dt) {
      if (!root.visible) return;
      const k = 1 - Math.exp(-dt * 4); warmth += (warmthTo - warmth) * k;
      heap.scale.y += ((cup.group.visible ? 1 : 0.02) - heap.scale.y) * (1 - Math.exp(-dt * 7));
      if (inHand > 0) {
        // between two fingers that could hold a barrel; it stays upright and follows his hand
        const w = G.boss?.rig?.weapon?.('R', 0.12);
        if (w) { v.set(w[0] ?? w.x, (w[1] ?? w.y) - H * 0.35, w[2] ?? w.z); const y = G.boss.yaw; v.x += Math.sin(y) * 0.12; v.z += Math.cos(y) * 0.12; cup.group.position.lerp(v, 1 - Math.exp(-dt * 18)); axis.set(Math.cos(y), 0, -Math.sin(y)); lean.setFromAxisAngle(axis, -1.15 * tilt); cup.group.quaternion.slerp(lean, 1 - Math.exp(-dt * 12)); }
      } else if (cup.group.visible && !held) {
        if (cup.group.position.distanceToSquared(pos) > 9) cup.group.position.copy(pos); else cup.group.position.lerp(pos, 1 - Math.exp(-dt * 16));
        lean.setFromAxisAngle(UP, 0.8); cup.group.quaternion.slerp(lean, inHand ? 1 : 1 - Math.exp(-dt * 5));
      }
      glow.position.set(pos.x, pos.y + 0.03, pos.z); steam.position.copy(cup.group.position); steam.position.y += H * 0.9;
      const u = steam.material.uniforms; u.t.value += dt; u.k.value = warmth * (cup.group.visible ? 1 : 0.5);
      glow.material.uniforms.t.value = u.t.value; glow.material.uniforms.k.value = 0.62 * warmth * (inHand ? 0.35 : 1);
      cup.cocoa.material.emissiveIntensity = 0.55 * warmth;
      if (warmth < 0.01 && !warmthTo && (stage === 'none' || !cup.group.visible)) root.visible = false;
    },
    reset() {
      unguard?.();
      stage = 'none'; t = 0; used = owed = putDown = held = false; cup.group.scale.setScalar(1); warmth = warmthTo = tilt = inHand = 0; next = 0;
      cup.group.visible = true; cup.cocoa.visible = true; steam.material.uniforms.hot.value = 0; root.visible = false;
      G.crozier?.hold?.(); lookAway();
    },
  });
  G.bus.on('state', ({ now }) => { if (now !== 'fight' && stage !== 'none' && now !== 'dead') { if (stage !== 'owed') { spill(false); go('none'); } } });
  return api;
}
