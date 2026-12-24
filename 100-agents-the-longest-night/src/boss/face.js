// @module key=bossFace order=330
// His face. It moves for a reason: he sneers when you reach for the flask, his brows go up when you slip a blow by a hair,
// he bares his teeth when you turn one aside, laughs when you tumble about in panic, and mourns you when you fall.
// The skin is bent in the vertex shader (bind-pose metres around the head joint), the mouth by the real 'jaw' bone,
// in time with his voice. No extra draw calls, a handful of uniforms.
//   G.bossFace.look('scorn', 1.2)     one of LOOKS for so many seconds
//   G.bossFace.gape(0..1, seconds)    mouth open: a grunt, a roar
//   G.bossFace.open                   how far the mouth is open right now, 0..1
import * as THREE from 'three';

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const RAD = Math.PI / 180, SHUT = -3.2, WIDE = 25; // jaw, degrees: lips touching .. a full roar

// brow in/out: metres up (+) or down (-), his left then his right; squint, snarl, smile (- = bitter), purse: 0..1
export const LOOKS = {
  watch:    { b: [-0.007, 0.001, -0.004, 0.003], squint: 0.15, snarl: 0.00, smile: [-0.25, -0.25] },
  calm:     { b: [0.002, -0.004, 0.003, -0.003], squint: 0.00, snarl: 0.00, smile: [-0.10, -0.10] },
  anger:    { b: [-0.022, 0.009, -0.022, 0.011], squint: 0.55, snarl: 0.60, smile: [-0.40, -0.40] },
  attack:   { b: [-0.024, 0.012, -0.024, 0.014], squint: 0.60, snarl: 1.00, smile: [-0.20, -0.20] },
  scorn:    { b: [-0.015, 0.000, 0.004, 0.022], squint: 0.45, snarl: 0.25, smile: [0.10, 0.95] },
  laugh:    { b: [0.006, 0.012, 0.009, 0.015], squint: 0.85, snarl: 0.25, smile: [1.00, 1.00] },
  surprise: { b: [0.019, 0.021, 0.022, 0.024], squint: -0.40, snarl: 0.00, smile: [-0.10, -0.10] },
  pain:     { b: [-0.018, -0.008, -0.020, -0.006], squint: 1.00, snarl: 0.95, smile: [-0.50, -0.50] },
  stunned:  { b: [0.012, -0.012, 0.009, -0.010], squint: 0.10, snarl: 0.10, smile: [-0.45, -0.45] },
  sorrow:   { b: [0.021, -0.012, 0.021, -0.010], squint: 0.25, snarl: 0.00, smile: [-0.80, -0.80] },
  gentle:   { b: [0.012, -0.003, 0.012, -0.002], squint: 0.40, snarl: 0.00, smile: [0.45, 0.45] },
  dead:     { b: [0.006, -0.006, 0.006, -0.006], squint: -0.10, snarl: 0.00, smile: [-0.30, -0.30] },
};

// What the head does with it, in degrees: chin down (+), turn to his left (+), lean to his right (+). This is what you read from six metres away.
const POISE = {
  watch: [0, 0, 0], calm: [3, 0, 2], anger: [6, 0, 0], attack: [2, 0, 0], scorn: [-7, 0, 11], laugh: [-13, 0, 3], surprise: [-11, 0, -4],
  pain: [9, 0, 0], stunned: [13, 0, 9], sorrow: [17, 0, -6], gentle: [10, 0, 7], dead: [16, 0, 9],
};

export const uniforms = {
  uFaceBrow: { value: new THREE.Vector4() },  // inner L, outer L, inner R, outer R
  uFaceMain: { value: new THREE.Vector4() },  // squint, snarl, purse, puff
  uFaceSmile: { value: new THREE.Vector2() }, // L, R
};

const PARS = /* glsl */`
uniform vec4 uFaceBrow, uFaceMain; uniform vec2 uFaceSmile;
float faceBump( float d, float w ) { d /= w; return exp( - d * d ); }
vec3 faceMove( vec3 p ) {
  vec3 f = p - vec3( 0.0, 3.70, 0.08 ), m = vec3( 0.0 ); float ax = abs( f.x ), sd = f.x > 0.0 ? 1.0 : -1.0, mid = smoothstep( -0.03, 0.03, f.x ), front = smoothstep( 0.05, 0.16, f.z );
  if ( front <= 0.0 || f.y > 0.42 || f.y < -0.16 ) return m;
  // brows: knit, drop, rise; the lid under them follows a little
  vec2 br = mix( uFaceBrow.zw, uFaceBrow.xy, mid ); float u = smoothstep( 0.02, 0.17, ax ), bm = ( faceBump( f.y - 0.302, 0.052 ) + 0.45 * faceBump( f.y - 0.245, 0.028 ) ) * front, lift = mix( br.x, br.y, u ) * 1.4;
  m.y += lift * bm; m.z += max( - lift, 0.0 ) * 0.45 * bm; m.x -= sd * max( - br.x, 0.0 ) * 0.40 * bm * ( 1.0 - u );
  // lower lid and the bag under it
  float lm = faceBump( f.y - 0.186, 0.030 ) * faceBump( ax - 0.098, 0.066 ) * front; m.y += uFaceMain.x * 0.015 * lm; m.z += uFaceMain.x * 0.006 * lm;
  // snarl: nostrils and upper lip
  float nm = faceBump( f.y - 0.110, 0.036 ) * faceBump( ax - 0.058, 0.036 ) * front; m += uFaceMain.y * vec3( sd * 0.006, 0.013, 0.0 ) * nm;
  float line = 0.031 - ax * ax * 1.0, up = smoothstep( -0.003, 0.006, f.y - line ), lips = smoothstep( 0.17, 0.25, f.z );
  float um = up * faceBump( f.y - line - 0.010, 0.034 ) * faceBump( ax - 0.045, 0.052 ) * lips; m.y += uFaceMain.y * 0.019 * um; m.z += uFaceMain.y * 0.006 * um;
  // corners of the mouth, and the cheek they push up
  float sm = mix( uFaceSmile.y, uFaceSmile.x, mid ), cm = faceBump( f.y - 0.022, 0.042 ) * faceBump( ax - 0.084, 0.044 ) * front;
  m += sm * vec3( sd * 0.016, 0.029, - 0.009 ) * cm; float km = faceBump( f.y - 0.150, 0.050 ) * faceBump( ax - 0.150, 0.062 ) * front; m += max( sm, 0.0 ) * vec3( sd * 0.009, 0.020, 0.010 ) * km;
  // purse the lips: oh, ho
  m.x -= sd * uFaceMain.z * 0.024 * cm; m.z += uFaceMain.z * 0.014 * faceBump( f.y - 0.030, 0.035 ) * faceBump( ax, 0.07 ) * lips;
  // hollow cheeks fill with breath
  m += uFaceMain.w * vec3( sd * 0.016, 0.0, 0.004 ) * faceBump( f.y - 0.045, 0.060 ) * faceBump( ax - 0.140, 0.055 ) * front;
  return m;
}
`;

/** Lets a material made for the merged boss mesh carry the expressions. Skin only (pattern 6), so coat and fur stay put. */
export function patchFace(mat) {
  if (!mat || mat.userData.face) return mat; mat.userData.face = true;
  const before = mat.onBeforeCompile, key = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = function (sh, r) {
    before?.call(this, sh, r); Object.assign(sh.uniforms, uniforms);
    if (!/attribute vec4 aMat/.test(sh.vertexShader)) return;
    sh.vertexShader = sh.vertexShader.replace(/void\s+main\s*\(\s*\)\s*\{/, (m) => PARS + m)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef B_UBER\n if ( abs( aMat.w * 15.0 - 6.0 ) < 0.45 ) transformed += faceMove( position );\n#endif\n');
  };
  mat.customProgramCacheKey = () => (key ? key() : '') + '|face1';
  mat.needsUpdate = true;
  return mat;
}

export default function create(G) {
  let jaw = null, head = null, patched = false, look = 'watch', lookT = 0, t = 0, seed = 0;
  let gapeTo = 0, gapeT = 0, open = 0, shake = 0, ho = null, line = null, breath = 0, won = false;
  const cur = { b: [0, 0, 0, 0], squint: 0, snarl: 0, purse: 0, puff: 0, smile: [0, 0] }, vel = { b: [0, 0, 0, 0], s: 0, n: 0 };
  const nod = [0, 0, 0], nodV = [0, 0, 0], headBase = new THREE.Quaternion(), headMine = new THREE.Quaternion(9, 9, 9, 9), eul = new THREE.Euler(); let nodW = 0, hitYaw = 0;
  const base = new THREE.Quaternion(), mine = new THREE.Quaternion(9, 9, 9, 9), add = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);
  const rest = () => (won ? 'gentle' : G.state === 'dead' ? 'sorrow' : G.boss?.staggered ? 'stunned' : G.boss?.phase >= 2 ? 'anger' : 'watch');

  function attach() {
    const b = G.bossBody?.bones || G.boss?.rig?.bones || G.boss?.bones; if (!jaw && b?.jaw) { jaw = b.jaw; head = b.head || null; }
    if (!patched) { const m = G.bossBody?.meshes?.boss_head; if (m) { for (const x of [].concat(m.material)) patchFace(x); patched = true; } }
    return !!jaw;
  }

  const api = {
    uniforms, get open() { return clamp((open - SHUT) / (WIDE - SHUT)); }, get now() { return look; },
    look(name, sec = 0.8) { if (LOOKS[name]) { look = name; lookT = sec; } return api; },
    gape(k = 0.6, sec = 0.3, tremble = 0) { gapeTo = k; gapeT = sec; shake = tremble; return api; },
    laugh(beats = 3, gap = 0.34, power = 1) { ho = { n: beats, gap, t: 0, power }; api.look('laugh', beats * gap + 0.5); G.bossEyes?.mood?.('scorn', beats * gap + 0.4); return api; },
    init() { attach(); // his grunts and laughs are decided in the voice module: follow them
      const V = G.voice; if (V?.grunt) { const g = V.grunt; V.grunt = (kind, o) => { sound(String(kind)); return g(kind, o); }; } },
  };

  function sound(k) {
    if (k.startsWith('ho')) { if (k.includes('quick')) api.laugh(3, 0.2, 0.7); else if (k.includes('dark')) api.laugh(3, 0.52, 1); else api.laugh(3, 0.56, 0.85); return; }
    if (k === 'inhale') { api.gape(0.32, 0.5); breath = 1; return; }
    if (k.startsWith('grunt')) { api.gape(k.includes('slam') ? 0.75 : k.includes('heavy') ? 0.55 : 0.35, k.includes('slam') ? 0.42 : 0.26); return; }
    if (k.startsWith('hurt')) { api.gape(k.includes('heavy') ? 0.6 : 0.3, 0.3); return; }
    if (k === 'stagger') { api.gape(0.7, 0.8, 0.2); return; }
    if (k.startsWith('roar')) { api.look('attack', 2); api.gape(1, k.includes('short') ? 0.9 : 1.7, 1); return; }
    if (k === 'choke') { api.look('pain', 1.6); api.gape(0.8, 1.2, 1); return; }
    if (k === 'death') { api.look('pain', 1.4); api.gape(0.8, 1.3, 0.6); }
  }

  // without sound (muted, no permission yet) the words still move his lips: every vowel in the line is a mouth
  function mouthFor(text, dur) {
    const v = []; const s = String(text || '').toLowerCase(); let i = 0, n = Math.max(1, s.length);
    s.replace(/[aeiouy]+/g, (m, at) => { v.push({ t: (at + m.length / 2) / n * dur, o: /[ao]/.test(m) ? 1 : /u/.test(m) ? 0.6 : 0.5, p: /[ou]/.test(m) ? 1 : 0 }); return m; });
    return { v, t: 0, dur, i };
  }

  const on = (n, f) => G.bus?.on?.(n, (p) => f(p || {}));
  on('boss:say', (p) => { line = mouthFor(p.text, p.dur || Math.max(1.2, String(p.text || '').length * 0.065)); });
  on('boss:move', (p) => api.look('attack', (p.windup || 0.8) + 0.45));
  on('boss:active', () => { if (gapeT <= 0) api.gape(0.38, 0.24); });
  on('boss:recover', () => api.look(rest(), 0.1));
  on('boss:hurt', (p) => { const hard = p.heavy || p.crit; if (p.dir && G.boss) { const y = G.boss.yaw || 0; hitYaw = Math.sign((p.dir.x || 0) * Math.cos(y) - (p.dir.z || 0) * Math.sin(y)) || 1; nodV[1] += hitYaw * (hard ? 190 : 90); nodV[0] += hard ? 80 : 30; } if (hard || !G.boss?.move) api.look('pain', hard ? 0.55 : 0.28); if (hard) api.gape(0.5, 0.28); });
  on('boss:stagger', () => api.look('stunned', 2.2));
  on('player:healstart', () => { if (!G.boss?.move) api.look('scorn', 1.3); });
  on('player:perfect', () => { api.look('surprise', 0.6); });
  on('player:deflect', () => { api.look('surprise', 0.22); G.after?.(0.22, () => { if (look === 'surprise') api.look('anger', 0.7); }); });
  on('player:hurt', (p) => { if ((p.dmg || 0) > 0 && !G.boss?.move?.next) api.look(p.dmg >= 40 ? 'laugh' : 'scorn', 0.9); });
  on('player:exhausted', () => { if (!G.boss?.move) api.look('scorn', 1.2); });
  on('player:death', () => { look = 'sorrow'; lookT = 9; });
  on('list:entry', (p) => { if (p.good) api.look('surprise', 1.1); else if (/roll|mash|greed/i.test(p.key || '') && !G.boss?.move) api.look('laugh', 1.1); else api.look('scorn', 1.2); });
  on('list:strike', () => api.look('gentle', 1.8)); on('list:counter', () => api.look('scorn', 1.0));
  on('boss:laugh', () => api.look('laugh', 2.8)); on('boss:write', () => api.look('calm', 2.4)); on('player:heal', () => { if (!G.boss?.move) api.look('scorn', 0.9); });
  on('player:guardbreak', () => api.laugh(2, 0.3, 0.7)); on('player:whiff', () => { if (!G.boss?.move && G.rng?.() < 0.3) api.look('scorn', 0.8); });
  on('p2:coal', () => api.look('sorrow', 3)); on('p2:eat', () => { api.look('pain', 1.6); api.gape(0.9, 0.55); });
  on('p2:ignite', () => { api.look('pain', 1.4); api.gape(0.9, 1.1, 1); }); on('p2:roar', (p) => { api.look('attack', 2); api.gape(1, p.full === false ? 0.9 : 1.8, 1); }); on('p2:look', () => api.look('scorn', 2));
  on('boss:death', () => { look = 'pain'; lookT = 2.4; }); on('kill:face', () => { look = 'gentle'; lookT = 60; won = true; }); on('kill:letgo', () => { look = 'dead'; lookT = 60; });

  // the head: a loose, heavy spring on top of whatever the animation does
  function gesture(dt) {
    if (!head) return; const m = G.boss?.move, free = G.state === 'fight' || G.state === 'dead' ? (m ? (m.stage === 'active' ? 0 : 0.35) : 1) : 0; nodW += (free - nodW) * (1 - Math.exp(-dt * (free > nodW ? 5 : 14)));
    const P = POISE[look] || POISE.watch, quick = look === 'surprise' ? 150 : 60;
    let px = P[0], pz = P[2], py = P[1]; if (ho) { const f = (ho.t / ho.gap) % 1; px += (f < 0.35 ? -7 : 5) * ho.power; } if (look === 'stunned') { pz += 5 * Math.sin(t * 1.9); px += 3 * Math.sin(t * 2.7); }
    px += 0.8 * Math.sin(seed * 0.83); py += 1.3 * Math.sin(seed * 0.41 + 1); pz += 0.9 * Math.sin(seed * 0.57 + 2);
    const goal = [px, py, pz]; for (let i = 0; i < 3; i++) { nodV[i] += ((goal[i] - nod[i]) * quick - nodV[i] * 2 * Math.sqrt(quick) * 0.62) * dt; nod[i] = clamp(nod[i] + nodV[i] * dt, -26, 26); }
    if (Math.abs(head.quaternion.x - headMine.x) + Math.abs(head.quaternion.y - headMine.y) + Math.abs(head.quaternion.z - headMine.z) + Math.abs(head.quaternion.w - headMine.w) > 1e-6) headBase.copy(head.quaternion);
    head.quaternion.copy(headBase).multiply(add.setFromEuler(eul.set(nod[0] * RAD * nodW, nod[1] * RAD * nodW, nod[2] * RAD * nodW, 'YXZ'))); headMine.copy(head.quaternion);
  }

  // The last look. Kneeling, his face points at the snow; before he says his last words he lifts it and finds the one who beat him.
  const pq = new THREE.Quaternion(), wq = new THREE.Quaternion(), gq = new THREE.Quaternion(), hv = new THREE.Vector3(), tv = new THREE.Vector3(), bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3(), bm = new THREE.Matrix4();
  let seek = 0, seekTo = 0; on('kill:face', () => { seekTo = 0.85; }); on('kill:gift', () => { seekTo = 0.5; }); on('kill:last', () => { seekTo = 0.85; }); on('kill:letgo', () => { seekTo = 0; });
  function lastLook(rdt) {
    seek += (seekTo - seek) * (1 - Math.exp(-rdt * 2.4)); if (seek < 0.005 || !head?.parent || !G.camera) return;
    const par = head.parent; par.updateWorldMatrix(true, false); pq.setFromRotationMatrix(bm.extractRotation(par.matrixWorld)); wq.copy(pq).multiply(head.quaternion);
    hv.copy(head.position).applyMatrix4(par.matrixWorld); hv.y += 0.25; tv.copy(G.camera.position); const p = G.player?.pos; if (p) tv.lerp(by.set(p.x, p.y + 1.6, p.z), 0.25);
    bz.subVectors(tv, hv); if (bz.lengthSq() < 0.04) return; bz.normalize(); bx.set(bz.z, 0, -bz.x).normalize(); by.crossVectors(bz, bx); gq.setFromRotationMatrix(bm.makeBasis(bx, by, bz));
    const far = wq.angleTo(gq); wq.slerp(gq, seek * Math.min(1, 1.15 / (far || 1))); head.quaternion.copy(pq.invert().multiply(wq)); headMine.copy(head.quaternion);
  }

  api.reset = () => { seek = seekTo = 0; nod.fill(0); nodV.fill(0); nodW = 0; look = 'watch'; lookT = 0; gapeT = gapeTo = shake = 0; ho = line = null; won = false; breath = 0; };

  api.late = () => {
    if (!attach()) return; const dt = Math.min(G.dt ?? G.rdt ?? 0.016, 0.05); if (G.paused) return; t += dt; seed += dt;
    if (lookT > 0 && (lookT -= dt) <= 0) look = rest(); else if (lookT <= 0) look = rest();
    // springs: quick to flare up, slow to settle
    const L = LOOKS[look] || LOOKS.watch, quick = look === 'surprise' || look === 'pain' || look === 'attack' ? 210 : 90, dmp = 2 * Math.sqrt(quick) * 0.72;
    for (let i = 0; i < 4; i++) { const drift = 0.0016 * Math.sin(seed * (0.7 + i * 0.13) + i * 2.1); vel.b[i] += ((L.b[i] + drift - cur.b[i]) * quick - vel.b[i] * dmp) * dt; cur.b[i] += vel.b[i] * dt; }
    const k = 1 - Math.exp(-dt * (quick > 100 ? 16 : 8)); cur.squint += (L.squint - cur.squint) * k; cur.snarl += (L.snarl - cur.snarl) * k; cur.smile[0] += (L.smile[0] - cur.smile[0]) * k; cur.smile[1] += (L.smile[1] - cur.smile[1]) * k;

    // the mouth: whoever wants it open widest wins
    let want = 0, purse = 0; const V = G.voice;
    if (V && (V.speaking || V.mouth > 0.02)) { want = clamp((V.mouth ?? V.level ?? 0) * 1.15) * 0.62; purse = V.round === undefined ? 0.35 * want : V.round * 0.8; if (V.speaking) line = null; }
    else if (line) { line.t += dt; if (line.t > line.dur) line = null; else for (const s of line.v) { const d = (line.t - s.t) / 0.085; if (d > -2.5 && d < 2.5) { const g = Math.exp(-d * d); want = Math.max(want, g * s.o * 0.5); purse = Math.max(purse, g * s.p * 0.7); } } }
    if (ho) { ho.t += dt; const i = Math.floor(ho.t / ho.gap); if (i >= ho.n) ho = null; else { const f = ho.t / ho.gap - i; want = Math.max(want, Math.sin(Math.min(1, f * 1.25) * Math.PI) * 0.75 * ho.power); purse = Math.max(purse, 0.6 * (1 - f)); } }
    if (gapeT > 0) { gapeT -= dt; want = Math.max(want, gapeTo); } else shake *= Math.exp(-dt * 6);
    if (G.boss?.staggered) want = Math.max(want, 0.22 + 0.06 * Math.sin(t * 5)); if (G.boss?.phase >= 2) want = Math.max(want, 0.09 + 0.05 * Math.sin(t * 2.6));
    if (look === 'dead') want = Math.max(want, 0.16);
    const goal = SHUT + (WIDE - SHUT) * want + shake * 1.6 * Math.sin(t * 61) * want; open += (goal - open) * (1 - Math.exp(-dt * (goal > open ? 26 : 15)));
    breath *= Math.exp(-dt * 2.2); cur.purse += (purse - cur.purse) * (1 - Math.exp(-dt * 20)); cur.puff += (breath * 0.7 - cur.puff) * (1 - Math.exp(-dt * 8));

    uniforms.uFaceBrow.value.set(cur.b[0], cur.b[1], cur.b[2], cur.b[3]); uniforms.uFaceMain.value.set(cur.squint, cur.snarl + clamp(open / WIDE) * 0.35, cur.purse, cur.puff); uniforms.uFaceSmile.value.set(cur.smile[0], cur.smile[1]);
    G.bossBeard?.setBrow?.(clamp(-(cur.b[0] + cur.b[2]) / 0.036, -1.1, 1.3));

    gesture(dt); if (seek > 0 || seekTo > 0) lastLook(Math.min(G.rdt || dt, 0.05));
    // clips may open the mouth too: add to what they wrote, never to what we wrote ourselves
    if (Math.abs(jaw.quaternion.x - mine.x) + Math.abs(jaw.quaternion.w - mine.w) > 1e-6) base.copy(jaw.quaternion);
    const own = 2 * Math.atan2(base.x, base.w) / RAD, a = clamp(own + open, SHUT, WIDE + 3) - own; jaw.quaternion.copy(base).multiply(add.setFromAxisAngle(X, a * RAD)); mine.copy(jaw.quaternion); (head || jaw).updateMatrixWorld?.(true);
  };
  return api;
}
