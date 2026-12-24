// @module key=title order=62
// The title screen: he stands in the candlelight and watches your hand move over the menu.
//   title.gaze     world point he looks at (cursor, or the entry in focus)
//   title.open     true while the menu can be used
import { layer, el, css, openMenu, onScale, ui, fade } from './ui.js';
import { createLogo } from './logo.js';
import { UI } from '../text.js';
import { openLedger } from './ledger.js';
import { giftRow } from './gifts.js';
import { groundHeight } from '../world/terrain.js';

const LOGO_W = 1120, LOGO_H = 700, LOGO_K = 0.94, LOGO_X = 34, LOGO_Y = 8;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => t * t * (3 - 2 * t);
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const count = (n) => NUM[n] || String(n);

css('title', `
.title { opacity: 0; transition: opacity .7s ease; }
.title.on { opacity: 1; }
.title-dim { position: absolute; inset: 0; background: linear-gradient(90deg, #050811e0 0%, #050811a8 26%, #05081152 48%, #05081100 68%); }
.title-logo { position: absolute; left: calc(var(--u) * ${LOGO_X}); top: calc(var(--u) * ${LOGO_Y}); width: calc(var(--u) * ${LOGO_W * LOGO_K}); height: calc(var(--u) * ${LOGO_H * LOGO_K}); will-change: transform; }
.title-logo canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.title-halo { position: absolute; width: calc(var(--u) * 1500); height: calc(var(--u) * 1500); margin: calc(var(--u) * -750) 0 0 calc(var(--u) * -750); opacity: 0;
  background: radial-gradient(closest-side, #ff9a4a3a 0%, #ff8a3a1c 30%, #ff7a2a0a 60%, #ff7a2a00 100%); }
.title-line { position: absolute; left: calc(var(--u) * 132); top: calc(var(--u) * 598); width: calc(var(--u) * 860); font-family: var(--font-text); font-style: italic;
  font-size: calc(var(--u) * 27); color: #c9d3e6; text-shadow: var(--shadow); opacity: 0; transition: opacity .8s; }
.title-menu { position: absolute; left: calc(var(--u) * 132); top: calc(var(--u) * 664); }
.title-item { display: block; width: max-content; font-family: var(--font-caps); font-size: calc(var(--u) * 36); line-height: 1; letter-spacing: .05em; padding: calc(var(--u) * 9) calc(var(--u) * 40) calc(var(--u) * 9) 0;
  transform: translateX(0); transition: color .18s, opacity .3s, transform .3s var(--slow), text-shadow .25s; }
.title-item span { display: inline-block; transition: transform .3s var(--slow); }
.title-item::before { content: ''; position: absolute; left: calc(var(--u) * -14); top: 50%; width: calc(var(--u) * 56); height: calc(var(--u) * 2); transform: scaleX(0); transform-origin: 0 50%;
  background: linear-gradient(90deg, #e2b65a00, #e2b65a 55%, #ffe3a0); transition: transform .32s var(--slow); }
.title-item::after { content: ''; position: absolute; left: calc(var(--u) * 41); top: 50%; width: calc(var(--u) * 7); height: calc(var(--u) * 7); margin-top: calc(var(--u) * -2.5); background: #ffe3a0; transform: rotate(45deg) scale(0); transition: transform .25s var(--slow); }
.title-item.ui-focus span { transform: translateX(calc(var(--u) * 64)); }
.title-item.ui-focus::before { transform: scaleX(1); }
.title-item.ui-focus::after { transform: rotate(45deg) scale(1); }
.title-item.wait { opacity: 0; transform: translateX(calc(var(--u) * -26)); }
.title-item.gone { opacity: 0 !important; transition-duration: .18s, .45s, .45s, .25s; }
.title-item.taken { opacity: 1; color: #fff0c8; transition-duration: .1s, .1s, .3s, .1s; }
.title-item.taken span { transform: translateX(calc(var(--u) * 64)); }
.title-note { position: absolute; left: calc(var(--u) * 132); top: calc(var(--u) * 990); width: calc(var(--u) * 900); font-family: var(--font-text); font-size: calc(var(--u) * 24); color: #d9cfb8; opacity: 0; text-shadow: var(--shadow); transition: opacity .3s; }
.title-note.in { opacity: .92; }
.title-keys { position: absolute; right: calc(var(--u) * 56); bottom: calc(var(--u) * 40); display: flex; gap: calc(var(--u) * 34); align-items: center; font-family: var(--font-caps); font-size: calc(var(--u) * 22); letter-spacing: .06em; color: #cfc6b2; text-shadow: var(--shadow); opacity: 0; transition: opacity 1s; }
.title-keys span { display: flex; gap: calc(var(--u) * 12); align-items: center; }
.title-shelf { position: absolute; right: calc(var(--u) * 56); top: calc(var(--u) * 44); display: flex; flex-direction: column; align-items: flex-end; gap: calc(var(--u) * 6); font-family: var(--font-caps); font-size: calc(var(--u) * 21); letter-spacing: .08em; color: #cfc6b2; text-shadow: var(--shadow); opacity: 0; transition: opacity 1.2s ease .5s; }
.title.late .title-line, .title.late .title-keys, .title.late .title-shelf { opacity: .9; }
.title.late .title-line.hush { opacity: 0; transition-duration: .3s; }
.title.leave .title-line, .title.leave .title-shelf, .title.leave .title-keys, .title.leave .title-note { opacity: 0; transition-duration: .35s; }
.title.leave .title-dim { opacity: 0; transition: opacity .8s; }
.title.leave .title-logo { opacity: 0; transition: opacity .5s ease .45s; }
`);

// What stands under the name depends on what has happened between the two of you.
function remember(m) {
  const d = m.deaths || 0, w = m.wins || 0;
  if (w > 1) return `The sun has come up ${count(w)} times because of you.`;
  if (w === 1) return d ? `It took you ${d === 1 ? 'one death' : count(d) + ' deaths'} to bring the morning back. He left his coat.` : 'You brought the morning back without dying once. He left his coat.';
  if (!d) return 'It has been night for forty days. One name on his list has not been read.';
  if (m.phase === 2) return d === 1 ? 'You have seen what he carries inside. He knows your name now.' : `${count(d)[0].toUpperCase() + count(d).slice(1)} times he crossed you out. You have seen what burns in him.`;
  if (d === 1) return 'He crossed you out once. You came back. He noticed.';
  if (d < 13) return `He has crossed you out ${count(d)} times, and still your name is there.`;
  return `He has crossed you out ${d} times. The parchment is wearing thin.`;
}

// He notices how you stand at the door, too.
const WAITED = [[28, 'He has not moved either.'], [70, 'There is no hurry. It will not get light.'], [125, 'The snow will cover the name, if you let it.'], [240, 'You could simply stay. Most do.']];
const DITHER = 'You have looked at every door. Only one of them leads to him.';
const OUT = ['Dark. He can still see you.', 'Again.', 'He has done this for seventeen hundred years. Go on.'];
const RELIT = ['He lit it again.', 'And again.', 'He can wait longer than you.'];
// Once the night has been won he is gone. What he leaves at the door is kinder.
const FREE = {
  waited: [[28, 'It is quiet here now.'], [70, 'Let the candle burn down. There will be a morning.'], [125, 'The snow has covered the place where he knelt.'], [240, 'You could simply stay a while.']],
  dither: 'Every door is open. Take your time.', out: ['Dark. Only for a moment.', 'Again.', 'It knows the way by now.'], relit: ['It came back by itself.', 'And again.', 'It always comes back.'],
  left: { fight: 'You woke before the end. It was only the memory of him.', dead: 'You woke. It was only the memory of him.' },
  again: { label: 'Dream it again', note: 'The longest night, the way you remember it.' },
};
const LEFT = { fight: 'You went home. He is still standing where you left him.', dead: 'He read your name aloud, and waited. You did not come back.' };

export default function create(G) {
  const root = layer('title');
  root.classList.add('title');
  el('div', 'title-dim', root);
  const logoBox = el('div', 'title-logo', root);
  const halo = el('div', 'title-halo', logoBox);
  const line = el('p', 'title-line', root); line.style.margin = 0;
  const list = el('div', 'title-menu', root);
  const note = el('div', 'title-note', root);
  const shelf = el('div', 'title-shelf', root);
  const keys = el('div', 'title-keys', root);
  keys.innerHTML = '<span><k-glyph action="nav"></k-glyph>Choose</span><span><k-glyph action="confirm"></k-glyph>Take</span>';

  const THREE = G.THREE;
  const gaze = new THREE.Vector3(0, 1.4, 3), want = new THREE.Vector3(0, 1.4, 3), ray = new THREE.Vector3();
  const pos = new THREE.Vector3(), look = new THREE.Vector3(), pos1 = new THREE.Vector3(), look1 = new THREE.Vector3();
  const shot = { pos, look, fov: 40 };
  const lampAt = new THREE.Vector3();
  let relit = -1;
  let lamp = null, gustT = 0, gustP = 0;                      // the flame in the logo lights him too
  let logo = null, menu = null, shown = false, busy = false, t = 0, focus = 0, noteT = 0, lean = { x: 0, y: 0 };
  let quietT = 0, waited = 0, moves = 0, outs = 0, came = null, sayT = 0;
  let lastWins = -1, lastDeaths = -1, igniteT = -1, mouse = { x: -1, y: -1, t: -9 }, hand = { x: LOGO_W / 2, y: 260 }, slow = 0;

  // Camera: he stands on the right, his tree behind him. Every entry leans the view a little its own way.
  const POSES = {
    fight: { pos: [-2.5, 1.05, 1.2], look: [-2.35, 2.55, -8], fov: 40 },
    practice: { pos: [-3.6, 1.7, 4.6], look: [-3.0, 2.7, -8], fov: 40 },
    list: { pos: [-1.5, 1.5, -0.6], look: [-1.75, 2.6, -8], fov: 40 },
    controls: { pos: [-4.2, 1.25, 1.9], look: [-2.9, 2.5, -8], fov: 41 },
    settings: { pos: [-2.9, 0.75, 2.6], look: [-3.0, 3.9, -8], fov: 42 },
  };
  let from = POSES.fight, to = POSES.fight, moveT = 1;
  const poseNow = { pos: [...POSES.fight.pos], look: [...POSES.fight.look], fov: 40 }, poseFrom = { pos: [...POSES.fight.pos], look: [...POSES.fight.look], fov: 40 };
  function goTo(id) {
    const p = POSES[id] || POSES.fight; if (p === to) return;
    for (let i = 0; i < 3; i++) { poseFrom.pos[i] = poseNow.pos[i]; poseFrom.look[i] = poseNow.look[i]; }
    poseFrom.fov = poseNow.fov; to = p; moveT = 0;
  }

  const M = UI.menu;
  const ENTRIES = [
    { id: 'fight', words: () => (G.list?.memory?.wins ? FREE.again : G.list?.memory?.deaths ? M.again : M.start), run: () => leave(false) },
    { id: 'practice', words: () => M.practice, run: () => leave(true) },
    { id: 'list', words: () => ({ label: 'His list', note: G.list?.memory?.deaths || G.list?.memory?.wins ? 'Everything he has written about you.' : 'He has nothing on you. Yet.' }), run: () => ledger() },
    { id: 'controls', words: () => M.controls, run: () => page('openControls') },
    { id: 'settings', words: () => M.settings, run: () => page('openSettings') },
  ];
  for (const e of ENTRIES) { e.el = el('div', 'title-item wait', list); e.label = el('span', '', e.el); }
  const tell = (e) => { note.classList.remove('in'); clearTimeout(noteT); noteT = setTimeout(() => { note.textContent = e.words().note; note.classList.add('in'); }, 130); };

  let readyAt = 0;
  function openIt(start = 0, delay = 260) {
    readyAt = performance.now() + delay + 120;
    menu?.close();
    menu = openMenu({
      items: ENTRIES.map((e) => ({ el: e.el, onSelect: () => { if (!busy) e.run(); } })), start, delay,
      onFocus(i) { if (i !== focus) { quietT = 0; if (++moves === 13) say(free ? FREE.dither : DITHER); } focus = i; goTo(ENTRIES[i].id); tell(ENTRIES[i]); if (shown && logo) logo.shake(0.05); },
    });
  }

  // He is not here any more: what the last morning left of him lies in the snow. His coat, his hat, his staff.
  const hatAt = new THREE.Vector3(), left = new THREE.Vector3(0.35, 0, -6.6);
  let free = false, laid = false;
  function vacate() {
    laid = false;
    try { if (G.kill?.relics?.lay) { G.kill.relics.lay(left, -0.34, true, false); laid = true; } } catch (err) { G.report?.('title relics', err); }
    try { G.crozier?.plant?.({ x: left.x - 1.15, z: left.z - 0.8, y: groundHeight(left.x - 1.15, left.z - 0.8), yaw: -1.25, lean: 0.075, leanYaw: 1.9, depth: 0.42 }); } catch (err) { G.report?.('title staff', err); }
  }
  function emptyPlace(dt) {
    if (G.boss) { G.boss.hidden = true; if (G.boss.group) G.boss.group.visible = false; }
    if (laid) { G.kill.relics.update(dt, G.rtime); return; }      // the gift glows and breathes
    const hat = G.bossHat, top = G.crozier?.sockets?.tip;
    if (!hat?.mesh || !hat.ready || !top) return;
    top.getWorldPosition(hatAt);
    hat.mesh.position.set(hatAt.x, hatAt.y - 0.12, hatAt.z);
    hat.mesh.rotation.set(-0.06, 0.55, 0.15 + Math.sin(G.rtime * 0.9) * 0.012); hat.mesh.scale.setScalar(1); hat.mesh.visible = true;
  }

  function say(text) {
    clearTimeout(sayT); line.classList.add('hush');
    sayT = setTimeout(() => { line.textContent = text; line.classList.remove('hush'); }, 320);
  }

  // A page of its own (controls, settings) lies over the title and gives it back when it closes.
  function page(name) {
    const open = G.pause?.[name]; if (!open) return;
    busy = true; root.classList.remove('on');
    const back = () => { busy = false; root.classList.add('on'); openIt(focus, 160); };
    menu?.close(); menu = null;
    try { open.call(G.pause, back); } catch (err) { G.report?.('title page', err); back(); }
  }

  let book = null;
  function ledger() {
    busy = true; root.classList.remove('on'); menu?.close(); menu = null;
    book = openLedger(G, () => { book = null; busy = false; root.classList.add('on'); openIt(focus, 160); });
  }

  // The flame goes out, the snow comes down, he has your answer.
  function leave(practice) {
    if (busy) return;
    busy = true; api.open = false;
    menu?.close(); menu = null;
    root.classList.add('leave');
    ENTRIES.forEach((e, i) => e.el.classList.add(i === focus ? 'taken' : 'gone'));
    G.bus.emit('title:leave', { practice });
    logo?.blowOut(); logo?.shake(0.9);
    goTo('fight');
    setTimeout(async () => {
      // a dream, or the memory of him, begins in the dark; otherwise the view simply goes on from here
      if (practice || free) { await fade(1, 0.35); hide(); G.start(practice ? { practice: true, skipIntro: true } : { practice: false }); fade(0, 0.7); }
      else { G.start({ practice: false }); setTimeout(hide, 420); ENTRIES[focus].el.classList.add('gone'); }
    }, practice ? 420 : 720);
  }

  function show() {
    if (shown) return;
    const m = G.list?.memory || {};
    shown = true; busy = false; t = 0; api.open = true;
    root.hidden = false; root.classList.remove('leave', 'late');
    for (const e of ENTRIES) { e.label.textContent = e.words().label; e.el.classList.remove('gone', 'taken'); e.el.classList.add('wait'); }
    clearTimeout(sayT); line.classList.remove('hush');
    free = (m.wins || 0) > 0; if (free) vacate();
    line.textContent = (came && (free ? FREE.left : LEFT)[came]) || remember(m);
    came = null; quietT = 0; waited = 0; moves = 0;
    shelf.textContent = '';
    try { const row = giftRow({ size: 54 }); if (row) { el('div', '', shelf, 'What he left you'); shelf.append(row); } } catch (err) { G.report?.('title gifts', err); }
    if (!logo) { try { bake(m); } catch (err) { G.report?.('title logo', err); } }
    if (logo && (lastWins !== (m.wins || 0) || lastDeaths !== (m.deaths || 0))) { /* the candle has burned down since: cut it anew behind the fade */ bake(m); }
    if (logo) { logo.settle(); logo.flame.level = 0; logo.flame.target = 0; logo.lit = false; }
    igniteT = 0.75; to = POSES.fight; moveT = 0;
    poseFrom.pos = [-3.4, 1.9, 6.5]; poseFrom.look = [-2.6, 3.2, -8]; poseFrom.fov = 40;
    slow = 1;
    void root.offsetWidth; root.classList.add('on');
    openIt(0, 300);
    ENTRIES.forEach((e, i) => setTimeout(() => e.el.classList.remove('wait'), 520 + i * 90));
    setTimeout(() => root.classList.add('late'), 1300);
    G.bus.emit('title:show', { deaths: m.deaths || 0, wins: m.wins || 0 });
  }
  function hide() {
    shown = false; api.open = false; menu?.close(); menu = null;
    if (lamp) { G.lights?.release?.('title'); lamp = null; }
    root.classList.remove('on', 'late', 'leave'); root.hidden = true;
  }

  function bake(m) {
    lastWins = m.wins || 0; lastDeaths = m.deaths || 0;
    const scale = clamp(ui.u * ui.dpr * LOGO_K, 0.5, 1.4);
    logo?.el.remove();
    logo = createLogo({ scale, burn: lastWins ? 1 : 1 - Math.min(1, lastDeaths / 18), dawn: lastWins > 0 });
    logoBox.appendChild(logo.el);
    logo.onOut = () => {                                       // you waved it out; he lights it again
      if (busy) return;
      say((free ? FREE.out : OUT)[Math.min(outs, OUT.length - 1)]); quietT = 0;
      G.bus.emit('title:out', { n: outs + 1 }); igniteT = 2.7; relit = Math.min(outs, RELIT.length - 1); outs++;
    };
    halo.style.left = `${(logo.flame.x / LOGO_W) * 100}%`; halo.style.top = `${((logo.flame.y - 30) / LOGO_H) * 100}%`;
  }

  function sweep(x, y, dx, dy) {
    logo.gust(x, y, dx, dy);
    if (x > 60 && x < LOGO_W - 60 && y > 60 && y < LOGO_H - 60) gustP = Math.max(gustP, Math.min(1, Math.hypot(dx, dy) / 60));
  }
  // The candle stands in the picture; its light has to fall into the world: a lamp on the line from the eye through the flame.
  function shine() {
    lamp = lamp || G.lights?.borrow?.('title') || null;
    if (!lamp || !logo) return;
    const cam = G.camera, k = LOGO_K * ui.u;
    lampAt.set((LOGO_X * ui.u + logo.flame.x * k) / ui.w * 2 - 1, 1 - (LOGO_Y * ui.u + (logo.flame.y - 30) * k) / ui.h * 2, 0.5).unproject(cam).sub(cam.position).normalize();
    lamp.position.copy(cam.position).addScaledVector(lampAt, 5.6); lamp.position.y += 0.35;
    lamp.color.set(0xffb060); lamp.distance = 17; lamp.decay = 2;
    lamp.intensity = 54 * clamp(logo.flame.glow, 0, 1.1);
  }

  addEventListener('pointermove', (e) => {
    if (!shown || e.pointerType === 'touch') return;
    const k = 1 / (ui.u * LOGO_K), x = (e.clientX - LOGO_X * ui.u) * k, y = (e.clientY - LOGO_Y * ui.u) * k;
    if (logo && mouse.x >= 0) sweep(x, y, clamp(e.movementX || 0, -90, 90) * k, clamp(e.movementY || 0, -90, 90) * k);
    if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) quietT = Math.min(quietT, waited ? WAITED[waited - 1][0] : 0);
    mouse.x = e.clientX; mouse.y = e.clientY; mouse.t = G.rtime;
  }, { passive: true });

  function update() {
    if (!shown && G.state !== 'title') return;
    const dt = Math.min(0.05, G.rdt); t += dt;
    book?.update(dt);
    if (G.state === 'title') {
      // view: glide to the pose of the entry in focus, breathe, follow the hand a little
      moveT = Math.min(1, moveT + dt / (slow ? 3.6 : 1.7)); if (moveT >= 1) slow = 0;
      const k = slow ? 1 - (1 - moveT) ** 3 : ease(moveT);
      for (let i = 0; i < 3; i++) { poseNow.pos[i] = lerp(poseFrom.pos[i], to.pos[i], k); poseNow.look[i] = lerp(poseFrom.look[i], to.look[i], k); }
      poseNow.fov = lerp(poseFrom.fov, to.fov, k);
      const mx = mouse.x >= 0 ? clamp(mouse.x / ui.w * 2 - 1, -1, 1) : 0, my = mouse.x >= 0 ? clamp(mouse.y / ui.h * 2 - 1, -1, 1) : 0;
      lean.x += (mx - lean.x) * (1 - Math.exp(-2.2 * dt)); lean.y += (my - lean.y) * (1 - Math.exp(-2.2 * dt));
      const h = G.rtime;
      pos.set(poseNow.pos[0] + Math.sin(h * 0.17) * 0.16 + lean.x * 0.22, poseNow.pos[1] + Math.sin(h * 0.23 + 1) * 0.06 - lean.y * 0.1, poseNow.pos[2] + Math.sin(h * 0.11) * 0.2);
      look.set(poseNow.look[0] + Math.sin(h * 0.13 + 2) * 0.05, poseNow.look[1] + Math.sin(h * 0.19) * 0.04 - (free ? 0.45 : 0), poseNow.look[2]);   // nobody tall stands here any more
      shot.fov = poseNow.fov;
      G.cam?.setCine?.(shot);

      // he looks at the hand, or at what you are about to take
      let sx, sy;
      if (mouse.x >= 0 && G.rtime - mouse.t < 6 && G.input?.device !== 'pad') { sx = mouse.x; sy = mouse.y; }
      else { sx = (200 + 60 * Math.sin(h * 0.4)) * ui.u; sy = (690 + focus * 54) * ui.u; }
      const cam = G.camera;
      ray.set(sx / ui.w * 2 - 1, 1 - sy / ui.h * 2, 0.5).unproject(cam).sub(cam.position).normalize();
      want.copy(cam.position).addScaledVector(ray, 4.2);
      gaze.lerp(want, 1 - Math.exp(-3.2 * dt));
      if (free && shown) emptyPlace(dt); else G.boss?.idle?.(dt, gaze);
      shine();
    }
    if (!shown || !logo) return;
    if (igniteT > 0 && (igniteT -= dt) <= 0 && !busy) { logo.ignite(); G.bus.emit('title:ignite', {}); if (relit >= 0) { say((free ? FREE.relit : RELIT)[relit]); relit = -1; } }
    quietT += dt;
    if (!busy && waited < WAITED.length && quietT > WAITED[waited][0]) say((free ? FREE.waited : WAITED)[waited++][1]);
    // the right stick is a hand too
    const pad = G.input?.device === 'pad' ? readStick() : null;
    if (pad && Math.hypot(pad.x, pad.y) > 0.35) {
      const vx = pad.x * 1500 * dt, vy = pad.y * 1100 * dt;
      hand.x = clamp(hand.x + vx, 60, LOGO_W - 60); hand.y = clamp(hand.y + vy, 80, LOGO_H - 60);
      sweep(hand.x, hand.y, vx, vy);
    }
    gustT -= dt;
    if (gustP > 0.08 && gustT <= 0) { G.bus.emit('title:gust', { power: gustP }); gustP = 0; gustT = 0.25; }
    if (root.classList.contains('on')) {
      logo.update(dt);
      halo.style.opacity = clamp(logo.flame.glow, 0, 1).toFixed(3);
      logoBox.style.transform = `translate3d(${(-lean.x * 7 * ui.u).toFixed(2)}px,${(-lean.y * 5 * ui.u).toFixed(2)}px,0)`;
    }
  }
  const stick = { x: 0, y: 0 };
  function readStick() {
    const s = G.input?.sticks;             // the pad that is being played with, not a dead one in the first slot
    if (!s?.connected) return null;
    stick.x = s.rx || 0; stick.y = s.ry || 0; return stick;
  }

  const api = {
    gaze, open: false,
    async init() {
      root.hidden = true;
      // The letters are cut while the player reads his letter, the start does not wait for them.
      // Whoever opens it faster than that has them cut in show().
      (async () => {
        for (let i = 0; i < 60 && !logo; i++) { // the stylesheet with the letters may still be on its way
          try { const f = await document.fonts.load('700 100px "LN Display"', 'The Longest Night'); if (f.length) break; } catch { /* fallback face */ }
          await new Promise((r) => setTimeout(r, 50));
        }
        while (G.state === 'boot') await new Promise((r) => setTimeout(r, 60));
        if (!logo) bake(G.list?.memory || {});
      })().catch((err) => G.report?.('title logo', err));
    },
    update,
    state(now, prev) {
      if (now === 'title') { came = prev; if (G.begun) show(); }
      else if (shown && !busy) hide();
    },
    show, hide,
  };
  // START does what is in focus
  import('../input.js').then((m) => (m.input || m.default)?.on?.('nav', (d) => { if (d === 'start' && shown && menu && !busy && performance.now() > readyAt) { G.bus.emit('ui:ok'); ENTRIES[focus].run(); } })).catch(() => {});
  G.bus.on('begin', () => { if (G.state === 'title') show(); });
  return api;
}
