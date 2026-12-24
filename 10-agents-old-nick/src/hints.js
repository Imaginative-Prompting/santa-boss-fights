// Teaches by watching: a hint only appears at the moment it is useful, and never again once the player has done it.
const KEY = 'oldnick.learned.v1';
export function createHints(G) {
  const { bus, ui, input } = G;
  let learned = {}; try { learned = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { /* private window */ }
  const learn = id => { if (!learned[id]) { learned[id] = 1; try { localStorage.setItem(KEY, JSON.stringify(learned)); } catch (e) { /* fine */ } } if (cur && cur.id === id) cur.until = Math.min(cur.until, clock + 0.35); };
  let clock = 0, cur = null, cool = 0, last = '', shown = {};
  const K = s => `<span class="key">${s}</span>`;
  const key = a => `{${a}}`;
  const TEXT = {
    move:    () => (input.device === 'pad' ? K('L') + ' Move &nbsp; ' + K('R') + ' Look' : K('W A S D') + ' Move &nbsp; ' + K('MOUSE') + ' Look'),
    lock:    () => `${key('lock')} Lock on to him`,
    dodge:   () => `${key('dodge')} Dodge <i>through</i> the blow, not away from it`,
    light:   () => `${key('light')} Strike while he recovers`,
    heavy:   () => `${key('heavy')} Hold for a charged blow: it breaks his posture`,
    flask:   () => `${key('flask')} Drink cocoa. He will notice`,
    guard:   () => `${key('guard')} Guard. Press it just in time to deflect`,
    art:     () => `${key('art')} The lantern is full: release it`,
    riposte: () => `${key('light')} He is on his knees. Finish the thought`,
    dead:    () => `The antlered stones are <i>his</i> dead. He would never strike them on purpose`,
    red:     () => `The bell: this one cannot be blocked. ${key('dodge')}`,
  };
  function show(id, secs = 5, force = false) {
    if ((learned[id] && !force) || (shown[id] || 0) >= 3 || cur || cool > 0) return false;
    shown[id] = (shown[id] || 0) + 1; cur = { id, until: clock + secs }; last = ''; return true;
  }
  const near = () => { const p = G.player.pos, b = G.boss.pos; return Math.hypot(p.x - b.x, p.z - b.z); };
  bus.on('p:dodge', () => learn('dodge'));
  bus.on('p:hitBoss', d => { learn('light'); if (/heavy|charged/.test(d.kind || '')) learn('heavy'); if (/art/.test(d.kind || '')) learn('art'); if (/riposte|crit/.test(d.kind || '')) learn('riposte'); });
  bus.on('p:heal', () => learn('flask')); bus.on('p:deflect', () => learn('guard')); bus.on('p:art', () => learn('art'));
  bus.on('boss:move', d => { if (near() < 8 && /slam|sweep|stomp|spin|slash|thrust|overhead/.test(d.clip || d.name || '')) show('dodge', 2.4); });
  bus.on('boss:danger', () => show('red', 2.2));
  bus.on('boss:swingEnd', () => { if (near() < 6) { if (!learned.light) show('light', 3); else if (learned.dodge && !learned.guard && Math.random() < 0.4) show('guard', 4.5); else if (!learned.heavy && Math.random() < 0.4) show('heavy', 4.5); } });
  bus.on('deer:broken', () => learn('dead'));
  bus.on('boss:break', () => { cur = null; cool = 0; show('riposte', 4, !learned.riposte); });
  bus.on('p:hurt', () => { if (G.player.hp < G.player.hpMax * 0.55 && G.player.flasks > 0) show('flask', 4); });
  return {
    learned,
    reset() { cur = null; cool = 1.2; shown = {}; ui.prompt && ui.prompt(null); last = ''; },
    update(raw) {
      clock += raw; cool -= raw;
      if (G.mode !== 'fight' || (G.game && G.game.cine)) { if (last) { ui.prompt(null); last = ''; } if (G.mode !== 'paused') cur = null; return; }
      if (!learned.move) { if (input.moveLen > 0.5) learn('move'); else show('move', 4); }
      if (learned.move && !learned.lock) { if (G.cam.locked ?? G.player.locked) learn('lock'); else show('lock', 5); }
      if (!learned.art && G.player.ember != null && G.player.emberMax && G.player.ember >= G.player.emberMax) show('art', 5);
      if (!learned.dead && learned.dodge && learned.light && !cur && cool <= 0 && G.world.props && G.world.props.deer && near() < 9) { const p = G.player.pos; if (G.world.props.deer.some(d => d.alive && Math.hypot(d.x - p.x, d.z - p.z) < 4.6)) show('dead', 5.5); }
      const html = cur && cur.until > clock ? TEXT[cur.id]() : null;
      if (!html && cur) { cur = null; cool = 0.9; }
      if ((html || '') !== last) { last = html || ''; ui.prompt && ui.prompt(html); }
    },
  };
}
