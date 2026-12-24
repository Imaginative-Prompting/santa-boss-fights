// @module key=readingPaper order=28
// The list in his left hand while he reads it: a strip of parchment that unrolls down to the snow, moves in the wind,
// shows the ink through against the fire in his chest, and burns from below when he comes to the last name.
import * as THREE from 'three';
import { wind } from '../world/wind.js';
import { reading, resume } from './moves/reading.js';

const N = 22, COLS = 4, WIDTH = 0.94, LEN = 3.7, W = 512, H = 2048;
const NAMES = ['Ansel', 'Maud', 'Old Piet', 'Wenna', 'Ivo', 'Brother Aldric', 'Hob', 'Little Sanne', 'Corin', 'Edda', 'Tobias', 'Greta', 'Rurik', 'Josse', 'Isa', 'Bertil', 'Matthis', 'Oda', 'Finn', 'Lotte', 'Gerrit', 'Ada', 'Knud', 'Pim'];

export default function create(G) {
  const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
  const ctx = canvas?.getContext?.('2d') || null;
  if (canvas) { canvas.width = W; canvas.height = H; }
  const tex = canvas ? new THREE.CanvasTexture(canvas) : new THREE.Texture();
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;

  const bands = [];
  function draw(lines) {
    if (!ctx) return;
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    ctx.fillStyle = '#cbb588'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) {
      const x = r() * W, y = r() * H, q = 30 + r() * 150, g = ctx.createRadialGradient(x, y, 0, x, y, q);
      g.addColorStop(0, r() < 0.6 ? `rgba(104,72,34,${0.05 + r() * 0.12})` : `rgba(240,224,180,${0.05 + r() * 0.12})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(x - q, y - q, q * 2, q * 2);
    }
    for (const side of [0, 1]) {
      const g = ctx.createLinearGradient(side ? W : 0, 0, side ? W - 60 : 60, 0);
      g.addColorStop(0, 'rgba(60,34,12,.8)'); g.addColorStop(0.4, 'rgba(90,56,24,.25)'); g.addColorStop(1, 'rgba(90,56,24,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    ctx.textBaseline = 'middle';
    const put = (text, y, px, color, strike) => {
      ctx.font = `${px}px "LN Hand", "Night Hand", Georgia, serif`;
      const w = Math.min(ctx.measureText(text).width, W - 110), x = 52 + r() * 14;
      ctx.fillStyle = color; ctx.fillText(text, x, y, W - 110);
      if (strike) { ctx.strokeStyle = 'rgba(120,14,14,.9)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x - 10, y + r() * 8 - 4); ctx.lineTo(x + w * 0.5, y + r() * 8 - 4); ctx.lineTo(x + w + 12, y + r() * 8 - 4); ctx.stroke(); }
    };
    // your lines first, in a hand big enough to be read from where you stand; bands = where each one is, for the glowing ink
    let y = 236; bands.length = 0;           // (above that the sheet bends over his fist)
    for (const l of lines) {
      const px = 92, top = y - 50, words = String(l.text).split(' '); let row = '';
      ctx.font = `${px}px "LN Hand", "Night Hand", Georgia, serif`;
      const flush = () => { if (row) { put(row, y, px, '#1f0a05', false); y += 88; row = ''; } };
      for (const w of words) { const next = row ? row + ' ' + w : w; if (row && ctx.measureText(next).width > W - 100) { flush(); row = w; } else row = next; }
      flush(); bands.push([1 - (y - 42) / H, 1 - top / H]); y += 30;
    }
    if (!lines.length) y += 260;
    y += 26;
    for (let i = 0; y < H - 60; i++, y += 74) put(NAMES[i % NAMES.length], y, 58, 'rgba(40,20,10,.86)', true);
    tex.needsUpdate = true;
  }
  draw([]);

  // a strip with columns, so it can curl
  const geo = new THREE.BufferGeometry();
  const count = (N + 1) * (COLS + 1), pos = new Float32Array(count * 3), uv = new Float32Array(count * 2), idx = [];
  for (let i = 0; i <= N; i++) for (let j = 0; j <= COLS; j++) {
    const k = i * (COLS + 1) + j; uv[k * 2] = j / COLS; uv[k * 2 + 1] = 1 - i / N;
    if (i < N && j < COLS) idx.push(k, k + COLS + 1, k + 1, k + 1, k + COLS + 1, k + COLS + 2);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx); geo.computeVertexNormals();

  const uni = { uBurn: { value: 0 }, uInk: { value: new THREE.Vector3(0, 0, 0) } };
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9, metalness: 0, side: THREE.DoubleSide, emissive: '#ff9a4a', emissiveMap: tex, emissiveIntensity: 0.16 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uni);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uBurn; uniform vec3 uInk;
float rpHash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float rpNoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(rpHash(i), rpHash(i+vec2(1,0)), f.x), mix(rpHash(i+vec2(0,1)), rpHash(i+vec2(1,1)), f.x), f.y); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  float rpD = vMapUv.y - (uBurn * 1.25 - .12) + (rpNoise(vMapUv * vec2(9., 40.)) - .5) * .13 + (rpNoise(vMapUv * vec2(30., 130.)) - .5) * .05;
  if (uBurn > .001 && rpD < 0.) discard;
  float rpE = uBurn > .001 ? smoothstep(.07, .0, rpD) : 0.;
  diffuseColor.rgb *= 1. - .85 * smoothstep(.16, .02, rpD) * step(.001, uBurn);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += vec3(5.5, 1.5, .25) * rpE * rpE;
  // the line he is reading: the ink itself begins to burn
  float rpInk = smoothstep(.34, .10, dot(texture2D(map, vMapUv).rgb, vec3(.33))) * step(uInk.x, vMapUv.y) * step(vMapUv.y, uInk.y) * step(.09, vMapUv.x) * step(vMapUv.x, .93) * uInk.z;
  totalEmissiveRadiance = totalEmissiveRadiance * (1. - .6 * rpInk) + vec3(5., .75, .1) * rpInk;`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; mesh.castShadow = true; mesh.visible = false; mesh.name = 'reading paper';
  mesh.userData.noCamFade = true;
  G.scene.add(mesh);

  const p = Array.from({ length: N + 1 }, () => new THREE.Vector3()), q = Array.from({ length: N + 1 }, () => new THREE.Vector3());
  const hand = new THREE.Vector3(), was = new THREE.Vector3(), side = new THREE.Vector3(), out = new THREE.Vector3(), d = new THREE.Vector3(), t = new THREE.Vector3();
  let show = 0, fresh = true, down = false, open = false;

  function setSack(on) { if (down === on) return; down = on; try { G.sack?.setDown?.(on); } catch (e) { G.report?.('sack.setDown', e); } }

  function where() {
    const b = G.boss, w = b?.rig?.weapon?.('L', 0);
    if (w) hand.set(w[0] ?? w.x, w[1] ?? w.y, w[2] ?? w.z);
    else if (b) hand.set(b.pos.x + Math.sin(b.yaw) * 1.28 + Math.cos(b.yaw) * 0.42, 3.2, b.pos.z + Math.cos(b.yaw) * 1.28 - Math.sin(b.yaw) * 0.42);
    const y = (b?.yaw || 0) - 0.12;
    side.set(Math.cos(y), 0, -Math.sin(y)); out.set(Math.sin(y), 0, Math.cos(y));
  }

  function simulate(dt) {
    const seg = (LEN * Math.max(0.04, show)) / N, g = Math.min(dt, 0.033);
    p[0].copy(hand);
    for (let i = 1; i <= N; i++) {
      t.copy(p[i]);
      d.copy(p[i]).sub(q[i]).multiplyScalar(0.93);
      p[i].add(d);
      const w = 0.9 + Math.sin((G.time || 0) * 2.3 + i * 0.42) * 0.7;
      p[i].x += (wind?.x || 0) * w * 0.22 * g * g * 9; p[i].z += (wind?.z || 0) * w * 0.22 * g * g * 9;
      p[i].addScaledVector(out, 0.35 * g * g * 9);        // it leans away from his beard
      p[i].y -= 13 * g * g;
      q[i].copy(t);
    }
    for (let k = 0; k < 6; k++) for (let i = 1; i <= N; i++) {
      d.copy(p[i]).sub(p[i - 1]); const l = d.length() || 1e-4, f = (l - seg) / l;
      if (i === 1) p[i].addScaledVector(d, -f); else { p[i].addScaledVector(d, -f * 0.5); p[i - 1].addScaledVector(d, f * 0.5); }
      if (p[i].y < 0.2) { p[i].y = 0.2; }
      p[0].copy(hand);
    }
  }

  function skin() {
    for (let i = 0; i <= N; i++) {
      const k = i / N, curl = 0.05 + 0.11 * k * k + (i > N - 3 ? 0.1 : 0), sway = Math.sin((G.time || 0) * 1.9 + k * 4) * 0.14 * k;
      for (let j = 0; j <= COLS; j++) {
        const s = (j / COLS - 0.5) * 2, o = ((i * (COLS + 1)) + j) * 3, pinch = i === 0 ? 0.35 : i === 1 ? 0.8 : 1;
        const c = s * s * curl + s * sway;
        pos[o] = p[i].x + side.x * s * WIDTH * 0.5 * pinch + out.x * c;
        pos[o + 1] = p[i].y + (i === 0 ? -Math.abs(s) * 0.05 : 0) + (p[i].y < 0.24 ? s * s * 0.03 : 0);
        pos[o + 2] = p[i].z + side.z * s * WIDTH * 0.5 * pinch + out.z * c;
      }
    }
    geo.attributes.position.needsUpdate = true; geo.computeVertexNormals();
  }

  G.bus.on('reading:start', (e) => { draw((e?.lines || []).filter((l) => l.key !== 'clean')); fresh = true; });
  G.bus.on('reading:end', () => setSack(false));
  // the picture cuts to his last moment: no list in it. Other pages fly there
  G.bus.on('boss:death', () => { show = 0; open = false; mesh.visible = false; });

  let away = 0;
  return {
    mesh, uniforms: uni,
    update(dt) {
      // while he strikes between two lines, the list is rolled up in his fist; it falls open again for the next one
      resume(dt);
      const id = G.boss?.move?.id || '', holds = reading.on && /^p2_read/.test(id);
      if (reading.on) setSack(holds);        // both hands for the reading, the sack for whatever comes between two lines
      const want = holds ? (id === 'p2_reading' ? reading.k : 1) : reading.on ? 0.16 : 0;
      if (!reading.on && show < 0.02) { if (mesh.visible) { mesh.visible = false; setSack(false); } show = 0; return; }
      show += (want - show) * Math.min(1, dt * (want > show ? 4.5 : 9));
      if (!reading.on && uni.uBurn.value > 0.9) show = 0;
      // cut short while it burns, it burns to the end by itself instead of being whole again
      if (reading.on) uni.uBurn.value = Math.min(1, reading.burn); else if (uni.uBurn.value > 0) uni.uBurn.value = Math.min(1, uni.uBurn.value + dt * 3);
      where();
      // he was somewhere else a moment ago (soot, a cut): the sheet goes with him, or it would be stretched across the yard
      if (!fresh && d.copy(hand).sub(was).lengthSq() > 0.8) for (let i = 0; i <= N; i++) { p[i].add(d); q[i].add(d); }
      was.copy(hand);
      // every time it falls open it starts straight below the fist, or it would shoot out at the player like a tongue
      const opening = holds && (id !== 'p2_reading' || reading.k > 0.15);
      if (opening && !open) fresh = true;
      open = opening;
      if (fresh) { for (let i = 0; i <= N; i++) { p[i].copy(hand); p[i].y -= i * 0.01; q[i].copy(p[i]); } fresh = false; }
      mesh.visible = show > 0.03 && uni.uBurn.value < 0.995;
      if (!mesh.visible) return;
      if (dt > 0) simulate(dt);
      skin();
      if (uni.uBurn.value > 0 && (away += dt) > 0.05) {      // sparks along the burning edge
        away = 0; const k = Math.min(N, Math.max(0, Math.round((1 - uni.uBurn.value) * N)));
        G.fx?.burst?.('embers', p[k], { n: 5, speed: 1.2, size: 0.6 });
      }
      mat.emissiveIntensity = 0.26 + 0.05 * Math.sin((G.time || 0) * 7) + (G.boss?.phase === 2 ? 0.1 : 0);
      const band = id === 'p2_read_line' ? bands[reading.i] : null;
      if (band) { uni.uInk.value.x = band[0]; uni.uInk.value.y = band[1]; }
      uni.uInk.value.z += ((band ? 1 : 0) - uni.uInk.value.z) * Math.min(1, dt * 6);
    },
    reset() { show = 0; fresh = true; open = false; mesh.visible = false; uni.uBurn.value = 0; uni.uInk.value.z = 0; down = false; },
  };
}
