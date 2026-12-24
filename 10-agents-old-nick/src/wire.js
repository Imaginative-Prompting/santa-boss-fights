// Turns what the boss does (bus events) into sound, particles, light, camera and ink. The player module drives his own effects.
import * as THREE from 'three';

export function wire(G) {
  const { bus, audio, world, post, ui } = G;
  // when the particle system listens to the bus itself, every visual here falls silent
  const vfx = G.vfx.bound ? new Proxy({}, { get: () => () => {} }) : G.vfx;
  const on = bus.on, V = THREE.Vector3;
  const P = d => (d && (d.pos || d.point)) || G.boss.pos;
  const dist = p => Math.hypot(p.x - G.player.pos.x, p.z - G.player.pos.z);
  const near = (p, full = 5, zero = 26) => THREE.MathUtils.clamp(1 - (dist(p) - full) / (zero - full), 0, 1);
  const sock = n => { const s = G.santa && G.santa.sockets && G.santa.sockets[n]; if (!s) return null; const v = new V(); s.getWorldPosition(v); return v; };
  const play = (n, o) => audio.play(n, o);
  const shake = (p, amt) => { const k = amt * near(p); if (k > 0.01) G.cam.shake(k); return k; };
  const weaponIsCane = () => (G.boss.phase || 1) >= 2;

  // ---- wind-ups and swings
  const heavyMoves = /slam|overhead|spin|plant|leap/;
  on('boss:move', d => {
    const n = d.clip || d.name || '';
    if (/ho_ho/.test(n)) play('charge_up', { pos: G.boss.pos, vol: 0.5, pitch: 0.7 });
    else if (/sack_(slam|sweep|spin)/.test(n)) play('sack_drag', { pos: G.boss.pos, vol: 0.55 });
    else if (/cz_/.test(n) && heavyMoves.test(n)) play('charge_up', { pos: G.boss.pos, vol: 0.45 });
    else if (/leap_up/.test(n)) play('boss_jump', { pos: G.boss.pos, delay: 0.55 });
  });
  // the rush of his weapon is timed to the clip itself: audio.js _swings()
  on('boss:danger', d => {
    const pos = sock('head') || G.boss.pos.clone().setY(3);
    play('bell_toll', { pos: G.boss.pos, vol: 0.9 }); if (d.kind === 'grab') play('tell_grab', { pos: G.boss.pos });
    vfx.glint(pos, { color: 0xff2a18, size: 1.7 });
    if (post.hit) post.hit(0.12);
  });

  // ---- things that hit the ground
  on('boss:impact', d => {
    const p = P(d), pw = d.power ?? 0.7, r = d.radius ?? 2.5, k = d.kind || 'slam';
    if (k === 'gift') { vfx.explosion(p, { radius: r }); play('gift_explode', { pos: p }); }
    else if (k === 'coal') { vfx.explosion(p, { radius: r }); play('coal_hit', { pos: p }); }
    else {
      vfx.slam(p, { radius: r, power: pw });
      if (k === 'stomp') play('boss_land', { pos: p, pitch: 1.15 });
      else if (k === 'land') { play('boss_land', { pos: p }); play('ice_crack', { pos: p, vol: 0.8 }); }
      else if (k === 'plant') { play('crozier_slam', { pos: p }); play('ice_crack', { pos: p }); }
      else { play(weaponIsCane() ? 'crozier_slam' : 'sack_slam', { pos: p }); if (pw > 0.75) play('ice_crack', { pos: p, vol: 0.7 }); }
    }
    const a = shake(p, 0.35 + pw * 0.65);
    if (pw > 0.75 && a > 0.3 && post.shock) post.shock(p, 0.35 * a);
    if (G.input.rumble && a > 0.05) G.input.rumble(a, a * 0.5, 160 + pw * 160);
    if (world.smash) world.smash(p.x, p.z, r, pw, p.x - G.boss.pos.x, p.z - G.boss.pos.z);
    if (world.shake) world.shake(pw);
  });
  on('boss:step', d => {
    const p = P(d);
    play('boss_step', { pos: p, vol: 0.75, pitch: 0.94 + Math.random() * 0.12 });
    vfx.footstep(p, { yaw: d.yaw ?? G.boss.yaw, size: 1.9, side: d.side });
    shake(p, 0.13);
    if (world.shake) world.shake(0.12);
  });
  on('boss:ring', d => {
    const p = P(d), max = d.max ?? 14, sp = d.speed ?? 11;
    vfx.shockwave(p, { radius: max, duration: max / sp, color: d.color ?? 0xbfe4ff, width: d.width });
    play('shockwave', { pos: p, vol: 0.8 });
  });
  on('boss:ho', d => { const p = P(d); play('ho' + Math.min(3, d.n || 1), { pos: G.boss.pos }); shake(p, 0.42); if (post.shock) post.shock(p.clone ? p.clone().setY(1.8) : p, 0.25); if (world.shake) world.shake(0.5); });
  on('boss:release', () => play('gift_throw', { pos: G.boss.pos }));
  on('boss:warn', d => vfx.telegraph(P(d), { radius: d.radius ?? 2, duration: d.time ?? 1, shape: 'circle' }));
  on('boss:lane', d => {
    if (!d.from || !d.to) return;
    const dx = d.to.x - d.from.x, dz = d.to.z - d.from.z, L = Math.hypot(dx, dz);
    vfx.telegraph(d.from, { radius: (d.width ?? 2) / 2, duration: d.time ?? 1, shape: 'line', length: L, yaw: Math.atan2(dx, dz) });
    play('sleigh_bells', { pos: d.from, vol: 0.9 });
  });

  // ---- his body
  let hurtCool = 0;
  on('boss:hurt', d => {
    if (d.point && d.kind !== 'gift' && G.santa.wound) G.santa.wound(d.point, d.crit ? 1 : /heavy|charged|counter|sprint/.test(d.kind || '') ? 0.7 : 0.45, d.dir);
    if (G.time > hurtCool) { hurtCool = G.time + (d.crit ? 0.4 : 1.6 + Math.random() * 1.6); play('boss_hurt', { pos: G.boss.pos, vol: d.crit ? 1 : 0.6, pitch: 0.92 + Math.random() * 0.16 }); }
  });
  on('boss:break', () => {
    play('boss_stagger', { pos: G.boss.pos }); // audio.js plays the orchestra's stab itself
    bus.emit('time:slow', { scale: 0.28, secs: 0.55 });
    if (post.shock) post.shock(G.boss.pos.clone().setY(1.8), 0.7);
    shake(G.boss.pos, 0.6);
  });
  on('boss:tell', d => play('tell_flash', { pos: P(d), vol: 0.8 }));
  on('boss:roar', d => { play('boss_roar', { pos: P(d) }); shake(G.boss.pos, 0.9); if (post.shock) post.shock(G.boss.pos.clone().setY(2.4), 0.9); if (world.shake) world.shake(1); if (world.flare) world.flare(1); });
  on('boss:draw', d => play('crozier_draw', { pos: P(d) }));
  on('boss:vanish', d => play('fire_whoosh', { pos: P(d), vol: 0.9, pitch: 0.7 }));
  on('boss:grab', d => { play('grab', { pos: P(d) }); G.cam.shake(0.5); });
  on('boss:ungrab', d => play('snow_burst', { pos: P(d), vol: 0.8 }));
  on('boss:hooked', d => play('sack_whoosh', { pos: P(d), pitch: 1.4 }));
  on('boss:summon', d => { play('sleigh_bells', { pos: P(d) }); play('stampede', { pos: P(d), delay: 0.9 }); });
  on('boss:shadow', d => play('chimney_fall', { pos: G.player.pos, delay: Math.max(0, (d.time || 1.5) - 1.5) }));
  on('boss:deer', d => shake(P(d), 0.3));
  on('boss:tick', d => play('gift_tick', { pos: P(d) }));
  on('boss:return', d => play('parry', { pos: P(d) }));
  on('boss:gift', () => play('present_open', { vol: 0.9 }));
  on('boss:fire', d => play('fire_whoosh', { pos: P(d), vol: 0.75 }));
  on('boss:heal', () => {});

  // ---- his voice and the List. Lines are written in capitals: he only shouts them when he roars
  const NAMES = /\b(i|dasher|dancer|prancer|vixen|comet|cupid|donder|blitzen|nicholas|christmas)\b/g;
  const calmCase = s => s !== s.toUpperCase() ? s : s.toLowerCase().replace(/(^|[.!?]\s+)([a-z])/g, (m, a, b) => a + b.toUpperCase()).replace(NAMES, w => w[0].toUpperCase() + w.slice(1)).replace(/\bi'/g, "I'");
  on('boss:say', d => {
    let dur = d.dur || 0;
    const pos = sock('head') || G.boss.pos.clone().setY(3);
    try { const r = audio.say(d.text, { pos, mood: d.mood || 'calm' }); if (r && r.duration) dur = r.duration + 0.6; } catch (e) { /* silent */ }
    if (!ui.options || ui.options.subtitles !== false) ui.subtitle(d.mood === 'roar' ? d.text : calmCase(d.text), { who: 'Saint Nicholas', secs: Math.min(Math.max(1.8, dur || 0), 1.6 + d.text.length * 0.065) });
  });
  on('list:strike', d => { if (ui.strike) ui.strike(d); });
  // the parchment on his belt and in his fist shows the player's own deeds
  const sheet = () => { try { if (G.santa.writeList) G.santa.writeList(G.list && G.list.report ? G.list.report() : []); } catch (e) { /* cosmetic */ } };
  on('list:write', sheet); on('list:strike', sheet); on('flow:mode', sheet);
  on('list:write', d => { ui.note({ id: d.id, title: d.title, text: d.text, count: d.count, adapt: d.adapt, naughty: d.naughty }); });

  // ---- scenery
  bus.on('break', d => {
    const p = d.point || d.pos || G.boss.pos, pw = d.power ?? 0.6;
    const s = /lantern|lamp/.test(d.what || '') ? 'lantern_break' : /crate|gift|wood|tree|fence|sleigh|post/.test(d.what || '') ? 'wood_break' : 'stone_break';
    play(s, { pos: p, vol: 0.5 + pw * 0.5 });
    vfx.dust(p, { power: 0.5 + pw * 0.5 });
  });
}
