// What he can do: every move he has on one page, how well you know it, and what beats it.
// Opened from the pause menu in practice (practice.js). Choosing a line makes him repeat that move until you let go of it.
import { layer, el, css, openMenu } from './ui.js';
import { glyph } from './glyphs.js';
import { ornament } from './icons.js';
import { answerFor, rowsOf } from './answers.js';

const U = (text) => text.replace(/(-?\d*\.?\d+)u\b/g, 'calc(var(--u) * $1)');
css('lessons', U(`
.les { position: absolute; inset: 0; background: #04060c; pointer-events: auto; opacity: 0; transition: opacity .2s; color: var(--bone); }
.les.on { opacity: 1; }
.les h2 { position: absolute; left: 160u; top: 78u; margin: 0; font-family: var(--font-display); font-weight: 700; font-size: 76u; line-height: 1; text-shadow: var(--shadow); }
.les-under { position: absolute; left: 164u; top: 168u; font-style: italic; font-size: 26u; color: #b9b2a2; }
.les-orn { position: absolute; right: 160u; top: 92u; color: var(--gold); opacity: .8; }
.les-grid { position: absolute; left: 150u; right: 140u; top: 238u; display: grid; grid-template-columns: repeat(3, 1fr); column-gap: 46u; }
.les-row { display: flex; align-items: center; height: 47u; padding: 0 12u; border-bottom: 1px solid #c8923e2e; font-family: var(--font-text); font-size: 26u; line-height: 1; white-space: nowrap; }
.les-row b { font-weight: 400; overflow: hidden; text-overflow: ellipsis; padding: 4u 0; }
.les-row.coal b { color: #f0a878; }
.les-row.ui-focus { background: linear-gradient(90deg, #c8923e33, #c8923e00); }
.les-row.now b::after { content: ' (repeating)'; font-style: italic; font-size: 21u; opacity: .8; }
.les-pips { margin-left: auto; padding-left: 16u; flex: none; }
.les-pips i { display: inline-block; width: 8u; height: 8u; margin: 0 3.5u; transform: rotate(45deg); border: 1px solid #d9c7a077; }
.les-pips i.g { background: var(--gold-lt); border-color: var(--gold-lt); } .les-pips i.b { background: #a33a2c; border-color: #a33a2c; }
.les-row.known .les-pips::after { content: 'learned'; font-family: var(--font-text); font-style: italic; font-size: 20u; color: var(--gold-hi); margin-left: 9u; }
.les-how { position: absolute; left: 164u; right: 160u; bottom: 112u; min-height: 78u; }
.les-how b { display: block; font-weight: 400; font-family: var(--font-caps); font-size: 32u; letter-spacing: .06em; color: var(--gold-hi); line-height: 1.2; }
.les-how span { font-size: 28u; }
.les-keys { position: absolute; left: 164u; bottom: 50u; display: flex; gap: 40u; font-family: var(--font-caps); font-size: 24u; letter-spacing: .06em; color: #b5ae9f; }
.les-keys span { display: inline-flex; align-items: center; gap: 11u; cursor: pointer; }
`));

export function openLessons(G, { book, learned, now, choose, onClose }) {
  const page = el('div', 'les', layer('pause'));
  el('h2', '', page, 'What he can do');
  el('div', 'les-under', page, 'Choose a move and he repeats it until you let go of it.');
  el('div', 'les-orn', page).innerHTML = ornament('divider', { width: 470, motif: 'quill' });
  const grid = el('div', 'les-grid', page), how = el('div', 'les-how', page), keys = el('div', 'les-keys', page);
  const list = rowsOf(G), late = (m) => { const p = [].concat(m.phase || [1, 2]); return !p.includes(1); };
  const moves = [...list.filter((m) => !late(m)), ...list.filter(late)];

  let menu = null, open = true;
  const close = () => { if (!open) return; open = false; menu?.close(); page.classList.remove('on'); setTimeout(() => page.remove(), 220); onClose?.(); };
  const row = (id, name, extra = '') => {
    const r = el('div', `les-row${extra}`, grid); el('b', '', r, name);
    if (id) el('span', 'les-pips', r).innerHTML = (book[id] || '').slice(-5).padStart(5, '.').split('').map((c) => `<i class="${c === '.' ? '' : c}"></i>`).join('');
    return { el: r, id, onSelect: () => { close(); choose(id); } };
  };
  const items = [row(null, 'Everything, as he pleases')];
  for (const m of moves) items.push(row(m.id, answerFor(G, m.id).name, (late(m) ? ' coal' : '') + (learned(m.id) ? ' known' : '') + (now === m.id ? ' now' : '')));

  const act = (action, text, fn) => { const s = el('span', '', keys); s.append(glyph(action), text); s.addEventListener('click', fn); };
  act('confirm', 'Repeat it', () => items[menu.index]?.onSelect());
  act('back', 'Back', close);
  menu = openMenu({
    items, columns: 3, onBack: close, start: Math.max(0, items.findIndex((i) => i.id === now)),
    onFocus(i) {
      const it = items[i], a = it.id && answerFor(G, it.id);
      how.replaceChildren(); el('b', '', how, a ? a.name : 'Everything'); el('span', '', how, a ? a.how : 'The fight as it is.');
    },
  });
  requestAnimationFrame(() => page.classList.add('on'));
  return { close };
}
