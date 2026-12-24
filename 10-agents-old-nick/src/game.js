// The story of a run: title -> intro -> fight -> death (again, at once) or victory. Plus every cutscene camera.
import * as THREE from 'three';
import { wire } from './wire.js';
import { createHints } from './hints.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const easeOut = t => 1 - Math.pow(1 - clamp(t), 3);
const mix = (a, b, t) => a + (b - a) * t;
const SAVE = 'oldnick.save.v1';

export function createGame(G) {
  const { bus, camera, ui, audio, world, player, boss, cam, post, input, list, params } = G;
  const HERO = V(0, 0, 15), NICK = V(0, 0, -9);
  let save = { attempts: 0, wins: 0, graves: [], best: 0, seenIntro: false };
  try { save = Object.assign(save, JSON.parse(localStorage.getItem(SAVE) || '{}')); } catch (e) { /* private window */ }
  const store = () => { try { localStorage.setItem(SAVE, JSON.stringify(save)); } catch (e) { /* fine */ } };

  let t = 0;                      // seconds in the current mode
  let fight = { time: 0, hits: 0, deflects: 0, dealt: 0 };
  let cine = null, blend = null;  // running cutscene, blend back to the gameplay camera
  let deathShown = false, wonShown = false, ambT = 0, bossNamed = false;
  const camP = V(0, 3, 20), camL = V(0, 2, 0), up = V(0, 1, 0);
  let camF = 46;

  wire(G);
  if (ui.setEntries) ui.setEntries(() => (list.report ? list.report() : list.entries || []));
  const hints = createHints(G);

  function setMode(m) {
    const prev = G.mode; G.mode = m; t = 0;
    input.enabled = m === 'fight';
    bus.emit('flow:mode', { mode: m, prev });
  }

  // ---------------------------------------------------------------- cutscene camera
  // shot: { d: seconds, p: k => Vector3, l: k => Vector3, f: k => fov, at0?: fn }
  function play(shots, onEnd, opts = {}) { cine = { shots, i: 0, t: 0, onEnd, opts, total: 0 }; if (shots[0].at0) shots[0].at0(); }
  function endCine(run = true) { const c = cine; cine = null; if (run && c && c.onEnd) c.onEnd(); }
  const _p = V(), _l = V();
  function stepCine(raw) {
    const c = cine; if (!c) return;
    c.t += raw; c.total += raw;
    while (cine === c && c.t >= c.shots[c.i].d) {
      if (c.i + 1 >= c.shots.length) { if (c.opts.loop) { c.t = 0; c.i = 0; break; } c.t = c.shots[c.i].d; applyShot(c.shots[c.i], 1); endCine(); return; }
      c.t -= c.shots[c.i].d; c.i++; if (c.shots[c.i].at0) c.shots[c.i].at0();
    }
    applyShot(c.shots[c.i], c.t / c.shots[c.i].d);
  }
  function applyShot(s, k) {
    camP.copy(s.p(k)); camL.copy(s.l(k)); camF = s.f ? s.f(k) : 40;
    // a breath of handheld
    const n = G.realTime || 0, a = (s.hand ?? 1) * 0.018;
    _p.copy(camP); _p.x += Math.sin(n * 0.9) * a + Math.sin(n * 2.3) * a * 0.4; _p.y += Math.sin(n * 1.3 + 1) * a;
    _l.copy(camL); _l.x += Math.sin(n * 0.7 + 2) * a; _l.y += Math.cos(n * 1.1) * a;
    const g = (world.groundHeight ? world.groundHeight(_p.x, _p.z) || 0 : 0) + 0.18; if (_p.y < g) _p.y = g;
    camera.position.copy(_p); camera.up.copy(up); camera.lookAt(_l);
    if (Math.abs(camera.fov - camF) > 0.01) { camera.fov = camF; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
    if (post.focus) { if (s.foc) post.focus(_l.copy(headPos()), s.foc); else post.focus(null); }
  }
  /** after a cutscene: glide into the gameplay camera instead of jumping */
  function handOver(secs) {
    post.focus && post.focus(null);
    blend = { t: 0, d: secs, p: camera.position.clone(), q: camera.quaternion.clone(), f: camera.fov };
    if (cam.snap) cam.snap(player, boss);
  }
  function applyBlend(raw) {
    if (!blend) return;
    blend.t += raw; const k = ease(blend.t / blend.d);
    if (k >= 1) { blend = null; return; }
    camera.position.lerpVectors(blend.p, camera.position, k);
    camera.quaternion.slerpQuaternions(blend.q, camera.quaternion.clone(), k);
    // the rig owns fov; only ease it on the way
    camera.updateMatrixWorld();
  }

  const headPos = () => { const s = G.santa.sockets && G.santa.sockets.head, b = G.santa.bones && G.santa.bones.head, o = s || b, v = V(boss.pos.x, 2.95, boss.pos.z); if (o && o.getWorldPosition) o.getWorldPosition(v); return v; };
  /** both of them take a mark, standing to each other exactly as before. Only ever on a cut */
  const MARK = V(0, 0, -7);
  function stage(at, yaw) {
    const a = yaw - (boss.yaw || 0), cs = Math.cos(a), sn = Math.sin(a), x = player.pos.x - boss.pos.x, z = player.pos.z - boss.pos.z;
    boss.pos.set(at.x, boss.pos.y, at.z); boss.yaw = yaw;
    if (player.teleport) player.teleport(V(at.x + x * cs + z * sn, 0, at.z - x * sn + z * cs), player.yaw + a);
    settle();
  }
  /** he was moved in a cut: cloth, beard and bones follow in the same frame */
  function settle() {
    const sa = G.santa; if (sa.cloth && sa.cloth.reset) sa.cloth.reset();
    if (sa.group) { sa.group.position.set(boss.pos.x, sa.group.position.y, boss.pos.z); sa.group.rotation.y = boss.yaw || 0; sa.group.updateMatrixWorld(true); if (sa.update) sa.update(1 / 60, { wind: world.wind }); }
  }
  const around = (c, yaw, r, y) => V(c.x + Math.sin(yaw) * r, y, c.z + Math.cos(yaw) * r);

  const MOON = { title: [0xbcd2ff, 0.9], fight1: [0xaac6ff, 0.8], fight2: [0xb9c4ff, 0.7], fight3: [0xff8a5c, 0.55], death: [0x8b9ab8, 0.5], victory: [0xffc48a, 1.1] };
  const moonC = new THREE.Color();
  function mood(name, secs) {
    world.setMood && world.setMood(name, secs);
    const m = MOON[name]; if (post.moon && m) post.moon(world.moonDir || V(0.4, 0.5, -0.7), moonC.set(m[0]), m[1]);
  }
  const pose = n => { if (n === 'rest' && player.rest) player.rest(); else if (n === 'rise' && player.wake) player.wake(); else if (player.script) player.script(n); else if (G.heroAnim.play) G.heroAnim.play(n, { fade: 0.2 }); };
  let riseT = 0, startAt = 0, newGrave = null, verdict = '', niceT = 0, goneT = 0, shownT = 0, spoken = false;

  // ---------------------------------------------------------------- title
  function toTitle() {
    if (audio.hush) audio.hush(); verdict = ''; niceT = 0;
    audio.paused && audio.paused(false); audio.stopAll && audio.stopAll();
    G.clearTime(); cine = blend = null; deathShown = wonShown = false;
    resetWorld(); setMode('title');
    if (boss.idleTitle) boss.idleTitle(); else G.santaAnim.play('idle', { fade: 0 });
    pose('rest');
    input.captureMouse && input.captureMouse(false);
    mood('title', 0.1); post.look && post.look('title', 0.1); post.fade && post.fade(1, 0); post.fade && post.fade(0, 1.6);
    audio.music('menu'); audio.intensity(0.2);
    ui.show('title');
    play([titleShot(46)], null, { loop: false });
  }
  // the menu owns the left: Nicholas stands right of the middle, the kneeling hero in front at the right
  const titleShot = d => ({ d, p: k => V(mix(-1.15, -0.95, k), mix(0.85, 1.05, k), mix(20.9, 19.7, ease(k))), l: k => V(-4.6, mix(4.4, 4.7, k), -8.6), f: () => 38, hand: 1.2 });

  // ---------------------------------------------------------------- intro
  function startRun(practice) {
    G.practice = !!practice; player.practice = G.practice;
    audio.init(); 
    if (params.get('nointro') || params.get('auto')) return startFight(true);
    save.attempts++; store();
    setMode('intro'); ui.show('intro'); input.flush && input.flush();
    input.captureMouse && input.captureMouse(true);
    audio.music('intro'); mood('fight1', 4); post.look && post.look('phase1', 3);
    if (boss.playIntro) boss.playIntro(); else G.santaAnim.play('intro', { fade: 0.4 });
    const say = (text, mood) => bus.emit('boss:say', { id: 'intro', text, mood });
    let g = null; try { g = list.greeting && list.greeting(); } catch (e) { /* first visit */ }
    const line = (g && (g.text || g)) || 'SO LATE IN THE YEAR. SO FAR FROM HOME. LET ME SEE WHAT IS WRITTEN OF YOU.';
    const p0 = camera.position.clone(), l0 = camL.clone(), f0 = camera.fov;
    play([
      { d: 2.7, p: k => p0.clone().lerp(V(1.5, 1.75, 17.6), ease(k)), l: k => l0.clone().lerp(V(-0.4, 2.4, -9), ease(k)), f: k => mix(f0, 34, ease(k)), at0: () => { riseT = 1.0; } },
      { d: 2.7, p: k => V(mix(-1.9, -1.5, k), mix(2.0, 2.15, k), -9 + mix(4.4, 3.7, k)), l: () => headPos().add(V(0.05, -0.42, 0)), f: () => 34, foc: 0.55, at0: () => say(line, (g && g.mood) || 'calm') },
      { d: 2.4, p: k => V(mix(0.9, 0.65, k), mix(0.7, 0.55, k), -9 + mix(5.2, 4.9, k)), l: () => headPos().add(V(0, -0.35, 0)), f: k => mix(44, 40, k), at0: () => { ui.bossIntro && ui.bossIntro('Saint Nicholas', 'Keeper of the List'); bossNamed = true; } },
    ], () => startFight(false));
  }

  // ---------------------------------------------------------------- fight
  function resetWorld() {
    fight = { time: 0, hits: 0, deflects: 0, dealt: 0 };
    player.reset && player.reset({ pos: HERO.clone(), yaw: Math.PI });
    boss.reset && boss.reset({ pos: NICK.clone(), yaw: 0 });
    vfxReset(); world.reset && world.reset(); list.newAttempt && list.newAttempt();
    world.setClock && world.setClock(0);
    post.frost = 0;
  }
  const vfxReset = () => { G.vfx.reset && G.vfx.reset(); };

  function startFight(fresh) {
    if (fresh && audio.hush) audio.hush(); verdict = ''; niceT = 0;
    post.focus && post.focus(null);
    G.clearTime(); cine = null; audio.paused && audio.paused(false); if (fresh && audio.stopAll) audio.stopAll(); deathShown = wonShown = false;
    if (fresh) { resetWorld(); save.attempts++; store(); }
    if (newGrave) { const g = newGrave; newGrave = null; world.addGrave && world.addGrave(g.x, g.z, g.text); }
    player.practice = G.practice; hints.reset();
    setMode('fight');
    if (fresh) ui.show('none');                       // bars start full, no leftovers of the last run
    ui.show('hud'); input.flush && input.flush(); input.captureMouse && input.captureMouse(true);
    if ((startAt || +params.get('phase')) > 1 || !fresh) bossNamed = true;
    if (fresh) { cam.snap && cam.snap(player, boss); blend = null; post.fade && (post.fade(1, 0), post.fade(0, 0.5)); if (!bossNamed) { ui.bossIntro && ui.bossIntro('Saint Nicholas', 'Keeper of the List'); bossNamed = true; } }
    else handOver(0.9);
    mood('fight1', fresh ? 0.3 : 1.5); post.look && post.look('phase1', 0.6);
    audio.music('phase1');
    if (player.free) player.free(); if (player.wake) player.wake();
    player.invulnerable = false; player.cutscene = false; input.enabled = true; riseT = 0;
    const ph = startAt || +params.get('phase') || 0; startAt = 0;
    boss.start && boss.start({ fresh, attempt: save.attempts, phase: ph || undefined });
  }
  function restart() { startFight(true); }

  function onDeath(d) {
    if (G.mode !== 'fight') return;
    setMode('dead');
    save.best = Math.max(save.best, 1 - boss.hp / boss.hpMax);
    let line = ''; try { line = (list.epitaph && list.epitaph(d && d.move)) || ''; } catch (e) { /* none */ }
    save.graves.push({ x: +player.pos.x.toFixed(1), z: +player.pos.z.toFixed(1), text: line || 'HERE LIES|A CHILD' }); save.graves = save.graves.slice(-14); store(); newGrave = save.graves[save.graves.length - 1];
    bus.emit('time:slow', { scale: 0.35, secs: 1.1 });
    audio.health && audio.health(0); audio.music('death'); mood('death', 2.5); post.look && post.look('death', 1.6);
    input.captureMouse && input.captureMouse(false);
  }

  /** down in the snow beside him, looking up at the old man while he crosses the name out */
  function deathShot() {
    const a = player.pos.clone(), n = boss.pos.clone().sub(a).setY(0), d = n.length() || 1; n.divideScalar(d);
    const side = V(n.z, 0, -n.x), s = side.dot(camera.position.clone().sub(a)) >= 0 ? 1 : -1;
    const p0 = camera.position.clone(), f0 = camera.fov, l0 = camera.getWorldDirection(V()).multiplyScalar(6).add(p0);
    const tgt = a.clone().addScaledVector(n, -3.0).addScaledVector(side, 1.5 * s).setY(0.55);
    // a point beside him: x to his left, z the way he faces
    const at = (x, y, z) => { const w = boss.yaw || 0, c = Math.cos(w), q = Math.sin(w); return V(boss.pos.x + x * c + z * q, y, boss.pos.z - x * q + z * c); };
    const over = k => headPos().multiplyScalar(0.62).add(a.clone().setY(0.6).multiplyScalar(0.38));
    ui.show('cine');
    play([
      // the fall
      { d: 1.0, p: k => p0.clone().lerp(tgt, ease(k) * 0.45), l: k => l0.clone().lerp(over(), ease(k) * 0.8), f: k => mix(f0, 46, ease(k)) },
      // the page in his fist: what he wrote about you. If he killed you from afar he has walked up in the cut.
      { d: 2.3, p: k => at(mix(0.95, 0.84, ease(k)), mix(1.66, 1.78, ease(k)), mix(2.30, 2.10, ease(k))), l: k => at(0.31, mix(1.92, 1.97, ease(k)), 0.93), f: () => 44, hand: 0.5,
        at0: () => { G.santa.setPageLight && G.santa.setPageLight(1); if (d > 3.4) { boss.pos.copy(a).addScaledVector(n, 2.7).setY(0); world.collide && world.collide(boss.pos, 0.9); boss.yaw = Math.atan2(a.x - boss.pos.x, a.z - boss.pos.z); settle(); } } },
      // his eyes come up from the page to you
      { d: 1.25, p: k => at(mix(0.84, 0.62, ease(k)), mix(1.78, 1.95, ease(k)), mix(2.10, 2.35, ease(k))), l: k => at(mix(0.31, 0.10, ease(k * 1.4)), mix(1.97, 2.72, ease(k * 1.4)), mix(0.93, 0.45, ease(k * 1.4))), f: k => mix(44, 40, ease(k)), hand: 0.5 },
      // from down in the snow beside you
      { d: 40, p: k => tgt.clone().addScaledVector(side, s * k * 3).addScaledVector(n, -k * 2), l: () => over().addScaledVector(side, -1.15), f: () => 46 },
    ], null);
  }

  function onWin() {
    if (G.mode !== 'fight') return;
    setMode('won'); save.wins++; store(); goneT = 0;
    player.invulnerable = true;
    bus.emit('time:slow', { scale: 0.22, secs: 1.3 });
    audio.health && audio.health(1); audio.music('none'); audio.play('boss_death', { pos: boss.pos });
    ui.show('cine'); player.forceInvuln = true; input.enabled = false;
    // hold on the blow itself first, then cut: he comes down in front of his own cathedral
    const p0 = camera.position.clone(), l0 = camera.getWorldDirection(V()).multiplyScalar(6).add(p0), f0 = camera.fov;
    const s = Math.sin(Math.atan2(player.pos.x - boss.pos.x, player.pos.z - boss.pos.z) - (boss.yaw || 0)) >= 0 ? 1 : -1;
    const c = MARK.clone(), yaw = 0, mid = c.clone().add(V(0, 0, 1.5)), side = yaw + s * 1.25;
    play([
      { d: 0.9, p: k => p0.clone().lerp(headPos(), 0.12 * ease(k)), l: k => l0.clone().lerp(headPos(), 0.6 * ease(k)), f: k => mix(f0, f0 - 6, ease(k)) },
      { d: 2.5, p: k => around(c, yaw + s * mix(0.85, 0.6, k), mix(7.4, 6.2, ease(k)), mix(1.1, 1.4, k)), l: () => headPos().add(V(0, -0.5, 0)), f: k => mix(44, 38, k), at0: () => { stage(c, 0); if (player.teleport) player.teleport(V(c.x - s * 2.1, 0, c.z + 2.1), Math.atan2(s * 2.1, -1.2)); } },
      { d: 2.25, p: k => around(c, yaw + s * mix(0.52, 0.42, k), mix(4.0, 3.7, ease(k)), mix(1.35, 1.2, k)), l: () => headPos().add(V(0, -0.35, 0)), f: () => 36, foc: 0.5, at0: () => { mood('victory', 9); audio.music('win'); post.look && post.look('victory', 6); } },
      // stay with him until he is gone
      { d: 6.2, p: k => around(mid, side + s * k * 0.2, mix(6.1, 5.0, ease(k)), mix(0.9, 1.2, k)), l: k => V(mid.x, mix(0.7, 1.0, k), mid.z), f: k => mix(42, 40, k), at0: () => pose('victory') },
      // then over the child's shoulder, into the morning
      { d: 9, p: k => { const u = ease(k), h = player.pos, n = V(-h.x, 0, -34 - h.z).normalize(), r = V(-n.z, 0, n.x); return h.clone().addScaledVector(n, -mix(3.1, 6.6, u)).addScaledVector(r, mix(-0.9, -2.0, u)).setY(mix(1.15, 2.1, u)); }, l: k => V(mix(player.pos.x * 0.6, 0, ease(k)), mix(3.2, 8.2, ease(k)), -34), f: k => mix(40, 50, ease(k)), at0: () => { player.yaw = Math.atan2(-player.pos.x, -34 - player.pos.z); } },
      { d: 600, p: k => { const h = player.pos, n = V(-h.x, 0, -34 - h.z).normalize(), r = V(-n.z, 0, n.x), a = Math.sin(k * 30) * 0.5; return h.clone().addScaledVector(n, -6.6).addScaledVector(r, -2.0 + a).setY(2.1 + Math.sin(k * 41) * 0.15); }, l: () => V(0, 8.2, -34), f: () => 50 },
    ], null);
  }

  /** light, colour and music turn at his roar */
  function turn(d) {
    const n = Math.min(3, d.phase || d.n || 2);
    mood('fight' + n, 3); post.look && post.look('phase' + n, 2.5);
    audio.music('phase' + n);
    if (cine && cine.opts.phase === n) ui.phaseCard && ui.phaseCard(d.title || (n === 2 ? 'The Judge of Winter' : 'Midnight'));
  }
  /** the camera leaves the player while he changes; nothing can hurt anyone until it comes back */
  function onPhase(d) {
    if (d.quiet) return turn(d);
    if (G.mode !== 'fight') return;
    const n = d.phase || 2, c = boss.pos.clone(), h = y => headPos().add(V(0, y, 0));
    player.invulnerable = true; input.enabled = false; player.cutscene = true; if (player.vel) player.vel.set(0, 0, 0);
    ui.show('cine');
    // the cut hides a small stage direction: he takes his mark in front of the cathedral clock,
    // and the child steps back behind the lens, so that nobody stands in front of his biggest moment
    stage(c.copy(MARK), 0);
    const spot = V(c.x + Math.sin(-0.35) * 8.5, 0, c.z + Math.cos(-0.35) * 8.5);
    if (player.teleport) player.teleport(spot, Math.atan2(c.x - spot.x, c.z - spot.z)); else player.pos.copy(spot);
    const yaw = n === 2 ? -0.15 : 0.1;
    const shots = n === 2 ? [
      { d: 2.1, p: k => around(c, yaw + 0.55 - k * 0.18, mix(4.7, 3.8, ease(k)), mix(0.7, 1.0, k)), l: () => h(-0.5), f: () => 38, foc: 0.45 },
      { d: 1.9, p: k => around(c, yaw - 0.75 + k * 0.3, mix(3.9, 4.6, k), mix(1.5, 1.1, k)), l: () => h(-0.5), f: () => 42 },
      { d: 1.5, p: k => around(c, yaw + 0.12, mix(5.6, 7.2, easeOut(k)), 0.6), l: () => h(-0.1), f: k => mix(48, 54, k) },
    ] : [
      { d: 1.15, p: k => around(c, yaw + 0.3 - k * 0.12, mix(3.0, 2.5, ease(k)), 1.9), l: () => h(-0.15), f: () => 36, foc: 0.5 },
      { d: 1.35, p: k => around(c, yaw - 0.15, mix(5.2, 7.4, easeOut(k)), 0.6), l: () => h(-0.2), f: k => mix(46, 56, k) },
    ];
    play(shots, () => {
      player.invulnerable = false; player.cutscene = false; input.enabled = true; input.flush && input.flush();
      ui.show('hud'); handOver(0.7); bus.emit('flow:cineEnd', { phase: n });
    }, { phase: n });
  }

  // ---------------------------------------------------------------- pause
  function pause() { if (G.mode !== 'fight' || cine) return; G.mode = 'paused'; pausedAt = performance.now(); input.enabled = false; ui.show('pause'); input.captureMouse && input.captureMouse(false); audio.paused && audio.paused(true); bus.emit('flow:mode', { mode: 'paused', prev: 'fight' }); }
  let resumedAt = -9, pausedAt = 0;
  function resume() { if (G.mode !== 'paused') return; resumedAt = G.realTime || 0; G.mode = 'fight'; audio.paused && audio.paused(false); input.enabled = true; input.flush && input.flush(); ui.show('hud'); input.captureMouse && input.captureMouse(true); bus.emit('flow:mode', { mode: 'fight', prev: 'paused' });  if (performance.now() - pausedAt > 20000) { const k = Math.floor(Math.random() * 3); bus.emit('boss:say', { id: 'pause', text: ['I waited.', 'The snow has filled your footprints.', 'There you are.'][k], mood: 'calm' }); } }

  // ---------------------------------------------------------------- listeners
  ui.on('start', d => startRun(d && d.practice));
  ui.on('resume', resume);
  ui.on('restart', () => { if (G.mode === 'title' || G.mode === 'intro' || G.mode === 'loading') return; restart(); });
  ui.on('quit', toTitle);
  ui.on('phase', d => { G.practice = true; startAt = d.phase || 1; startFight(true); });
  ui.on('option', d => applyOption(d.key, d.value));
  const uiSfx = { ui_confirm: 'ui_select', quill: 'list_write', paper: 'list_unroll', bell_death: 'naughty', bell_win: 'nice' };
  ui.on('sfx', n => audio.play(uiSfx[n] || n, {}));
  function applyOption(k, v) {
    if (['master', 'music', 'sfx', 'voice'].includes(k)) audio.volumes({ [k]: v });
    else if (k === 'sens') { input.sensitivity = input.padSensitivity = 0.3 + v * 1.4; }
    else if (k === 'invertY') input.invertY = !!v;
    else if (k === 'shake') cam.shakeScale = v;
    else if (k === 'quality') { const t = v === 'auto' ? G.tier || 'high' : v; G.quality = t; if (post.setQuality) post.setQuality(v); for (const m of [world, G.vfx, G.santa]) if (m && m.setQuality) m.setQuality(t); }
  }
  for (const [k, v] of Object.entries(ui.options || {})) applyOption(k, v);
  // even the smallest picture is too slow for this computer: draw less of everything, once
  post.onSlow = () => { G.quality = G.tier = 'low'; for (const m of [world, G.vfx, G.santa]) if (m && m.setQuality) m.setQuality('low'); };

  bus.on('p:dead', onDeath); bus.on('player:death', onDeath);
  bus.on('boss:death', onWin);
  bus.on('boss:phase', onPhase); bus.on('boss:roar', d => { if (d.phase) turn(d); });
  bus.on('p:hurt', d => { fight.hits++; });
  bus.on('p:deflect', () => fight.deflects++);
  input.onLockLost = () => { if (G.mode === 'fight' && !params.get('bot')) pause(); };
  addEventListener('blur', () => { if (!params.get('bot') && !params.get('auto')) pause(); });
  addEventListener('gamepaddisconnected', () => { if (G.input.device === 'pad') pause(); });
  const firstGesture = () => { audio.init(); };
  addEventListener('pointerdown', firstGesture); addEventListener('keydown', firstGesture);

  // ---------------------------------------------------------------- per frame
  function update(raw, dt) {
    t += raw; G.realTime = (G.realTime || 0) + raw;
    hints.update(raw);
    const m = G.mode;
    if (riseT > 0) { riseT -= raw; if (riseT <= 0) pose('rise'); }
    if (m === 'title') { if (!cine) play([titleShot(46)], null); }
    if (m === 'intro' && t > 0.5 && input.pressed && input.pressed('skip')) { endCine(false); startFight(false); }
    if (m === 'fight') {
      fight.time += dt;
      if (input.pressed('pause') && G.realTime - resumedAt > 0.35) pause();
      const f = 1 - boss.hp / boss.hpMax;
      if (audio.health) audio.health(player.hp / player.hpMax);
      const low = clamp(1 - player.hp / player.hpMax / 0.34); post.frost = mix(post.frost || 0, low * 0.8, 1 - Math.exp(-raw * 3));
      world.setClock && world.setClock(clamp(f));
      ambT -= raw;
      if (ambT <= 0) {
        ambT = 0.25;
        const d = Math.hypot(player.pos.x - boss.pos.x, player.pos.z - boss.pos.z);
        const busy = /idle|walk|strafe|taunt|write/.test(boss.state || '') ? 0 : 0.3;
        audio.intensity(clamp(0.25 + busy + (d < 7 ? 0.2 : 0) + f * 0.2 + (player.hp / player.hpMax < 0.35 ? 0.15 : 0)));
      }
    }
    if (m === 'dead') {
      const key = input.pressed('confirm') || input.pressed('light') || input.pressed('dodge') || input.pressed('skip');
      if (t > 0.75 && !cine && !deathShown) { deathShot(); verdict = (typeof list.verdict === 'function' ? list.verdict() : '') || ''; spoken = false; }
      // he reads it out himself, with the page in his fist
      if (!spoken && t > 1.95 && verdict) { spoken = true; audio.say('Naughty. ' + verdict, { mood: 'calm' }); if (!deathShown && (!ui.options || ui.options.subtitles !== false)) ui.subtitle('Naughty. ' + verdict, { who: 'Saint Nicholas', secs: 2.2 }); }
      if (!deathShown && t > 0.8 && (t > 3.6 || key)) {
        deathShown = true; shownT = t;
        let entries = []; try { entries = list.report ? list.report() : list.entries || []; } catch (e) { console.error(e); }
        ui.death({ entries, time: fight.time, attempt: save.attempts, bossPct: Math.max(0, boss.hp / boss.hpMax), line: verdict });
      } else if (deathShown && (t > shownT + 7 || t > shownT + 0.25 && key)) restart();
    }
    if (m === 'won') {
      // the coals go out and he drifts away as embers
      goneT += dt; if (G.santa.setDissolve && t > 3.4) G.santa.setDissolve(goneT < 6 ? 0.002 : clamp((goneT - 6) / 3.4, 0.002, 1));
      if (t > 15 && !wonShown) {
        wonShown = true; input.captureMouse && input.captureMouse(false);
        let entries = []; try { entries = list.report ? list.report() : list.entries || []; } catch (e) { console.error(e); }
        ui.victory({ entries, time: fight.time, attempts: save.attempts, hits: fight.hits, deflects: fight.deflects, practice: G.practice });
        niceT = t + 1.4;
      }
      if (niceT && t > niceT) { niceT = 0; audio.say('Nice.', { mood: 'whisper' }); }
    }
  }
  /** returns true when a cutscene owns the camera this frame */
  function cameraStep(raw) {
    if (cine) { stepCine(raw); if (cine) return true; }
    if (blend) { G.cam.update(raw, { player, boss, input }); applyBlend(raw); return true; }
    return false;
  }

  function begin() {
    for (const g of save.graves) world.addGrave && world.addGrave(g.x, g.z, g.text);
    if (params.get('auto')) { G.practice = params.get('practice') === '1'; ui.show('hud'); startFight(true); }
    else toTitle();
  }

  return { begin, update, camera: cameraStep, restart, toTitle, startRun, startFight, pause, resume, get fight() { return fight; }, get save() { return save; }, get cine() { return cine; } };
}
