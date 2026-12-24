// Practice mode's teacher. It names the blow, says what beats it, and draws the last two seconds as a strip:
// red = his blow was live, gold = your dodge could not be hit, pale blue = your deflect would have worked.
// After every blow it tells you, in hundredths of a second, what your timing was.
const HOW = {
  sack_slam: ['The sack, overhead', 'He waits at the top. Dodge when it falls, not when it rises.'],
  sack_sweep_r: ['The sack, swung wide', 'It comes from your left. Dodge into it, not away.'],
  sack_sweep_l: ['The sack, coming back', 'It comes from your right. Dodge into it.'],
  sack_spin: ['Two full turns', 'It comes round twice. Roll away, then strike while he is dizzy.'],
  sack_grab: ['Into the sack', 'The bell means no blade will help. Dodge to the side.'],
  stomp: ['The boot', 'Too low to deflect. Dodge the ring of snow, or stand back.'],
  backhand: ['Backhand', 'Quick and light. Guard it, or deflect.'],
  throw_gifts: ['Presents', 'Strike one in the air and it flies back at him.'],
  throw_coal: ['Coal', 'Keep walking sideways. It lands where you were.'],
  ho_ho_ho: ['Ho. Ho. Ho.', 'Three rings. Dodge through each one as it reaches you.'],
  leap_up: ['Down the chimney', 'Watch the shadow on the snow. Dodge as it closes.'],
  leap_land: ['Down the chimney', 'Watch the shadow on the snow. Dodge as it closes.'],
  cz_slash_r: ['The crook, from your left', 'A second cut follows the first. Dodge or deflect both.'],
  cz_slash_l: ['The crook, from your right', 'Dodge into it, or deflect.'],
  cz_overhead: ['The crook, overhead', 'Slow and heavy. Step aside, then strike: it sticks in the ground.'],
  cz_thrust: ['The thrust', 'Long and narrow. Dodge to the side, or deflect it for a big opening.'],
  cz_spin: ['The wheel', 'Low, wide, more than one turn. Roll back, or dodge once for every turn.'],
  cz_hook: ['The hook', 'It drags you in, and no blade stops it. Dodge.'],
  cz_plant: ['The eight', 'They run in straight lanes. Stand between the lines.'],
};
const SPAN = 2.2;

export function createCoach({ parent, game }) {
  const el = document.createElement('div'); el.className = 'coach';
  el.innerHTML = '<b></b><p></p><canvas width="760" height="92"></canvas><div class="leg"><i class="r"></i>his blow<i class="g"></i>your dodge<i class="b"></i>your deflect</div><strong></strong>';
  parent.appendChild(el);
  const name = el.querySelector('b'), how = el.querySelector('p'), cv = el.querySelector('canvas'), say = el.querySelector('strong'), g = cv.getContext('2d');
  let bus = null, t = 0, marks = [], open = {}, lastDodge = -9, lastEnd = -9, press = -9, drank = -9, pending = null, sayT = 0, G = null;

  const tell = (text, cls = '') => { say.textContent = text; say.className = cls; say.style.animation = 'none'; void say.offsetWidth; say.style.animation = ''; sayT = 2.6; };
  const begin = (k) => { if (!open[k]) { open[k] = { k, a: t, b: -1 }; marks.push(open[k]); } };
  const end = (k) => { if (open[k]) { open[k].b = t; open[k] = null; } };
  const sec = (x) => Math.max(0.01, x).toFixed(2) + ' s';

  function bind(b) {
    bus = b;
    bus.on('boss:move', (d) => { const h = HOW[d.name] || HOW[d.clip]; if (h) { name.textContent = h[0]; how.textContent = h[1]; el.classList.add('on'); } });
    bus.on('boss:swing', () => begin('r')); bus.on('boss:swingEnd', () => end('r'));
    bus.on('p:dodge', () => { lastDodge = t; });
    bus.on('p:evade', (d) => { marks.push({ k: 'ok', a: t }); tell(d.perfect ? 'Perfect. He never touched you.' : 'Clean. Straight through it.', 'good'); });
    bus.on('p:deflect', () => { marks.push({ k: 'ok', a: t }); tell('Deflected. His stance is breaking.', 'good'); });
    bus.on('p:block', (d) => tell(/stomp|gift|coal|fire/.test(d.move || '') ? 'Guarded.' : 'Guarded. Press later and it is a deflect.'));
    bus.on('p:healPunished', () => { drank = t; });
    bus.on('p:guardBreak', () => tell('Too heavy to guard. Dodge it, or deflect.', 'bad'));
    bus.on('p:hurt', (d) => {
      marks.push({ k: 'x', a: t }); pending = null;
      if (t - drank < 0.1) return tell('You were drinking. Step back first.', 'bad');
      const since = t - lastDodge;
      if (since < 1.1 && lastEnd > lastDodge) return tell('Too early, by ' + sec(t - lastEnd), 'bad');
      if (/light|heavy|charge|sprint|roll_att|swing/.test(d.state || '')) return tell('You were still swinging.', 'bad');
      pending = t; tell('It hit you.', 'bad');                         // a dodge pressed just after says how late it was
    });
  }

  return {
    reset() { marks = []; open = {}; pending = null; el.classList.remove('on'); say.textContent = ''; },
    update(dt, on) {
      G = game(); el.style.display = on ? '' : 'none'; if (!on || !G || !G.bus) return;
      if (!bus) bind(G.bus);
      const p = G.player, a = p && p.act, step = G.dt || 0; t += step;       // game time: hit-stop and slow motion slow the strip too
      const rolling = a && (a.name === 'roll' || a.name === 'backstep') && p.iframes; if (rolling) begin('g'); else if (open.g) { end('g'); lastEnd = t; }
      if (p.deflecting) begin('b'); else end('b');
      try { if (G.input.pressed('dodge')) press = t; } catch { /* input not there yet */ }
      if (pending !== null) { if (press > pending) { tell('Too late, by ' + sec(press - pending), 'bad'); pending = null; } else if (t - pending > 0.45) { tell('You did not move.', 'bad'); pending = null; } }
      if (sayT > 0) { sayT -= dt; say.style.opacity = Math.min(1, sayT * 2.5); }
      marks = marks.filter((m) => (m.b === -1 ? t : m.b ?? m.a) > t - SPAN);
      if (step > 0) draw();
    },
  };

  function draw() {
    const W = 760, H = 92, X = (u) => W - 14 - ((t - u) / SPAN) * (W - 14); g.clearRect(0, 0, W, H);
    g.fillStyle = 'rgba(5,7,12,.62)'; g.fillRect(0, 14, W, 58); g.strokeStyle = 'rgba(233,223,200,.18)'; g.lineWidth = 2;
    for (let s = Math.ceil((t - SPAN) * 4) / 4; s < t; s += 0.25) { const x = X(s); g.beginPath(); g.moveTo(x, 64); g.lineTo(x, 72); g.stroke(); }
    for (const m of marks) {
      const x = Math.max(0, X(m.a)), x2 = m.b === undefined ? x : X(m.b === -1 ? t : m.b), w = Math.max(5, x2 - x);
      if (m.k === 'r') { g.fillStyle = '#c3241a'; g.fillRect(x, 16, w, 26); } else if (m.k === 'g') { g.fillStyle = '#e6b750'; g.fillRect(x, 44, w, 26); } else if (m.k === 'b') { g.fillStyle = '#a9d4ff'; g.fillRect(x, 44, w, 26); }
    }
    for (const m of marks) if (m.k === 'x' || m.k === 'ok') { const x = X(m.a); if (x < 0) continue; g.lineWidth = 5; g.strokeStyle = m.k === 'x' ? '#ffffff' : '#fff2c4'; g.beginPath(); if (m.k === 'x') { g.moveTo(x - 9, 33); g.lineTo(x + 9, 51); g.moveTo(x + 9, 33); g.lineTo(x - 9, 51); } else { g.moveTo(x - 9, 42); g.lineTo(x - 2, 51); g.lineTo(x + 11, 31); } g.stroke(); }
    g.fillStyle = '#e9dfc8'; g.fillRect(W - 14, 8, 3, 70);
  }
}
