// @module key=photo order=84
// The night, held still: from the pause menu you can walk round the frozen fight, zoom in, throw the far away out of
// focus and keep the picture. Touches nothing of the game: the lens goes back to where it was, and the pause menu is
// still open underneath.
import * as THREE from 'three';
import { layer, el, css, openMenu } from './ui.js';
import { glyphHTML } from './glyphs.js';
import { groundHeight } from '../world/terrain.js';
import { camFadeUniform } from '../camfade.js';
import { lensUniforms } from '../fx/lens.js';

css('photo', `
#ui.photo > .ui-layer { visibility: hidden !important; }
#ui.photo > .ui-layer * { visibility: hidden !important; }
#ui.photo > .ui-photo, #ui.photo > .ui-photo * { visibility: visible !important; }
.ph { position: absolute; inset: 0; visibility: hidden; pointer-events: none; }
.ph.on { visibility: visible; pointer-events: auto; touch-action: none; }
.ph.on:active { cursor: none; }
.ph-bar { position: absolute; left: 50%; bottom: calc(var(--u) * 46); transform: translateX(-50%); display: flex; gap: calc(var(--u) * 40); padding: calc(var(--u) * 16) calc(var(--u) * 38);
  font-family: var(--f-caps, var(--font-text)); font-size: calc(var(--u) * 25); letter-spacing: .05em; color: var(--bone, #e9e0cc); white-space: nowrap; transition: opacity .25s;
  background: linear-gradient(90deg, #04060c00, #04060cd0 14%, #04060cd0 86%, #04060c00); }
.ph-bar span { display: inline-flex; align-items: center; gap: calc(var(--u) * 11); }
.ph-bar k-glyph { font-size: 1.05em; top: 0; }
.ph.bare .ph-bar { opacity: 0; }
.ph-flash { position: absolute; inset: 0; background: #fff3dc; opacity: 0; pointer-events: none; }
.ph-flash.go { animation: ph-flash .5s ease-out; }
@keyframes ph-flash { 0% { opacity: .55; } 100% { opacity: 0; } }
`);

const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);

export default function create(G) {
  const box = el('div', 'ph', layer('photo', 62)), bar = el('div', 'ph-bar', box), flash = el('div', 'ph-flash', box);
  const cam = G.camera, pos = new THREE.Vector3(), vel = new THREE.Vector3(), want = new THREE.Vector3(), eul = new THREE.Euler(0, 0, 0, 'YXZ');
  const back = { pos: new THREE.Vector3(), q: new THREE.Quaternion(), fov: 50 }, v = new THREE.Vector3(), centre = new THREE.Vector3();
  let on = false, menuBack = null, reach = 15, yaw = 0, pitch = 0, fov = 50, wantFov = 50, blur = 0, focus = 6, menu = null, drag = false, shots = 0, padWas = 0;
  const keys = new Set(), FX = ['hurt', 'frost', 'chroma', 'radial', 'blurX', 'flash', 'desat', 'dark'], kept = {};

  function draw() {
    const g = (as, ...names) => names.map((n) => glyphHTML(null, { [as]: n })).join('');
    bar.innerHTML = '';
    const add = (html, text) => { const s = el('span', '', bar); s.innerHTML = html; s.append(text); };
    if (G.input?.device === 'pad') { add(g('pad', 'LSTICK', 'RSTICK'), 'Walk, look'); add(g('pad', 'LT', 'RT'), 'Down, up'); add(g('pad', 'LB', 'RB'), 'Zoom'); add(g('pad', 'Y'), 'Focus'); add(g('pad', 'X'), 'Hide this'); add(g('pad', 'A'), 'Keep the picture'); }
    else { add(g('code', 'KeyW', 'KeyA', 'KeyS', 'KeyD'), 'Walk'); add(g('mouse', 'left'), 'Hold and look'); add(g('code', 'KeyQ', 'KeyE'), 'Down, up'); add(g('mouse', 'middle'), 'Zoom'); add(g('code', 'KeyF'), 'Focus'); add(g('code', 'KeyH'), 'Hide this'); add(g('code', 'Enter'), 'Keep the picture'); }
    add(glyphHTML('back'), 'Back');
  }
  function open() {
    if (on || G.state !== 'fight' || G.boss?.inSack) return;
    on = true; back.pos.copy(cam.position); back.q.copy(cam.quaternion); back.fov = cam.fov;
    pos.copy(cam.position); vel.set(0, 0, 0); eul.setFromQuaternion(cam.quaternion, 'YXZ'); yaw = eul.y; pitch = eul.x; fov = wantFov = cam.fov; blur = 0; keys.clear(); drag = false; padWas = 0xffff;
    for (const k of FX) kept[k] = G.render?.fx?.[k] ?? 0; kept.fade = camFadeUniform.value.w;
    centre.set((G.player.pos.x + G.boss.pos.x) / 2, 0, (G.player.pos.z + G.boss.pos.z) / 2);
    reach = Math.max(15, Math.hypot(pos.x - centre.x, pos.z - centre.z) + 0.2);
    box.className = 'ph on'; layer('photo').parentNode.classList.add('photo'); draw();
    menuBack = G.pause?.stepAside?.() || null;
    menu = openMenu({ items: [], onBack: close });
    menu.nav = (d) => { if (d === 'back') { G.bus.emit('ui:back', {}); close(); } else if (d === 'confirm') keep(); else if (d === 'start') { menuBack = null; close(); G.setPaused?.(false); } };
  }
  function close() {
    if (!on) return;
    on = false; menu?.close(); menu = null; keys.clear(); drag = false;
    box.className = 'ph'; layer('photo').parentNode.classList.remove('photo');
    cam.position.copy(back.pos); cam.quaternion.copy(back.q); cam.fov = back.fov; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    G.render?.setDof?.(false);
    if (G.render?.fx) for (const k of FX) G.render.fx[k] = kept[k]; camFadeUniform.value.w = kept.fade;
    const again = menuBack; menuBack = null; if (G.paused) again?.();
  }
  function keep() {
    try {
      calm(); G.render?.frame ? G.render.frame(0) : G.renderer.render(G.scene, cam);
      G.canvas.toBlob((b) => {
        if (!b) return;
        const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `the-longest-night-${++shots}.png`; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }, 'image/png');
    } catch (e) { G.report?.('photo', e); }
    flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go'); G.bus.emit('ui:ok', {});
  }
  function calm() { const f = G.render?.fx; if (f) for (const k of FX) f[k] = 0; camFadeUniform.value.w = 0; lensUniforms.uLensOn.value = 0; }   // clean glass, nothing dissolves
  const nextBlur = () => { blur = (blur + 1) % 3; G.bus.emit('ui:move', {}); };

  addEventListener('keydown', (e) => { if (!on) return; if (!e.repeat) { if (e.code === 'KeyF') nextBlur(); if (e.code === 'KeyH') box.classList.toggle('bare'); } keys.add(e.code); });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => { keys.clear(); drag = false; });
  box.addEventListener('pointerdown', (e) => { drag = true; try { box.setPointerCapture(e.pointerId); } catch { /* fine without */ } });
  box.addEventListener('pointerup', () => { drag = false; });
  box.addEventListener('pointermove', (e) => { if (on && drag) { const k = 0.0024 * fov / 50; yaw -= e.movementX * k; pitch = clamp(pitch - e.movementY * k, -1.45, 1.45); } });
  box.addEventListener('wheel', (e) => { if (on) { e.preventDefault(); wantFov = clamp(wantFov * Math.exp(e.deltaY * 0.0011), 12, 85); } }, { passive: false });

  // the nearest thing worth looking at close to the middle of the picture, else where the view meets the snow
  function target() {
    let best = 0.32, d = 0;
    const b = G.boss, p = G.player;
    for (const [o, y] of [[b.headPoint, 0], [b.lockPoint, 0], [b.crozier?.tip, 0], [G.sack?.center, 0], [p.pos, 1.55], [p.pos, 0.9]]) {
      if (!o) continue;
      v.set(o.x, o.y + y, o.z); const far = v.distanceTo(cam.position); v.project(cam);
      if (v.z < 1) { const m = Math.hypot(v.x, v.y); if (m < best) { best = m; d = far; } }
    }
    if (d) return d;
    const dy = Math.sin(pitch); return dy < -0.03 ? clamp((pos.y - 0.1) / -dy, 0.8, 40) : 25;
  }

  const api = {
    get active() { return on; }, open, close,
    init() { G.pause?.addItem?.({ label: 'Look around', note: 'The night holds its breath. Walk round him, and keep the picture.', when: () => G.state === 'fight' && !G.boss?.inSack, onSelect: open }); G.input?.on?.('device', () => { if (on) draw(); }); },
    late() {
      if (!on) return;
      if (!G.paused || G.state !== 'fight') return close();
      const dt = Math.min(0.05, G.rdt || 1 / 60), K = (c) => (keys.has(c) ? 1 : 0);
      let x = K('KeyD') + K('ArrowRight') - K('KeyA') - K('ArrowLeft'), z = K('KeyW') + K('ArrowUp') - K('KeyS') - K('ArrowDown'), y = K('KeyE') - K('KeyQ') - K('KeyC'), fast = K('ShiftLeft') || K('ShiftRight');
      const all = [...(navigator.getGamepads?.() || [])], pad = all[G.input?.sticks?.index] || all.find((g) => g && g.connected);   // the one the game listens to, not a dead one
      if (pad) {
        const s = (i) => { const a = pad.axes[i] || 0; return Math.abs(a) < 0.16 ? 0 : (a - Math.sign(a) * 0.16) / 0.84; }, q = (i) => pad.buttons[i]?.value || 0;
        x += s(0); z -= s(1); y += q(7) - q(6); yaw -= s(2) * Math.abs(s(2)) * 2.6 * dt * fov / 50; pitch = clamp(pitch - s(3) * Math.abs(s(3)) * 2.0 * dt * fov / 50, -1.45, 1.45);
        wantFov = clamp(wantFov * Math.exp((q(4) - q(5)) * dt * 1.1), 12, 85); fast = fast || q(10) > 0.5;
        const now = (q(3) > 0.5 ? 1 : 0) | (q(2) > 0.5 ? 2 : 0); if (now & 1 & ~padWas) nextBlur(); if (now & 2 & ~padWas) box.classList.toggle('bare'); padWas = now;
      }
      const sp = fast ? 7 : 2.4, cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch);
      want.set(cy * x - sy * cp * z, y + Math.sin(pitch) * z, -sy * x - cy * cp * z).multiplyScalar(sp);
      vel.x = damp(vel.x, want.x, 9, dt); vel.y = damp(vel.y, want.y, 9, dt); vel.z = damp(vel.z, want.z, 9, dt);
      pos.addScaledVector(vel, dt);
      // never further than a stone's throw from the two of them, never under the snow
      const dx = pos.x - centre.x, dz = pos.z - centre.z, r = Math.hypot(dx, dz); if (r > reach) { pos.x = centre.x + dx / r * reach; pos.z = centre.z + dz / r * reach; }
      const R = Math.hypot(pos.x, pos.z); if (R > 31) { pos.x *= 31 / R; pos.z *= 31 / R; }
      pos.y = clamp(pos.y, groundHeight(pos.x, pos.z) + 0.16, 9.5);
      fov = damp(fov, wantFov, 10, dt);
      cam.position.copy(pos); eul.set(pitch, yaw, 0); cam.quaternion.setFromEuler(eul);
      if (Math.abs(cam.fov - fov) > 1e-3) { cam.fov = fov; cam.updateProjectionMatrix(); }
      cam.updateMatrixWorld();
      focus = damp(focus, target(), 6, dt);
      G.render?.setDof?.(blur > 0, focus, blur === 2 ? 1 : 0.5);
      calm();
    },
    state() { close(); }, reset() { close(); },
  };
  return api;
}
