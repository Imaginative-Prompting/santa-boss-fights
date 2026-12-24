// @module key=tab order=88
// The browser tab watches as well. The candle in its icon burns down with your health, smokes when you are dead and
// turns into the morning star when it is over. Look away in the middle of the fight and he says so up there.
const TITLE = 'The Longest Night';
const AWAY = [
  [0, 'He is waiting.'],
  [12, 'He has put down the pen.'],
  [30, 'He is still waiting.'],
  [75, 'Your candle is burning down.'],
  [180, 'He has all night.'],
];

const icon = (body, sky = '#07090f') => 'data:image/svg+xml,' + encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="${sky}"/>${body}</svg>`);

function candle(share, lit, fire) {
  const h = 3 + 9 * share, top = 28 - h;
  const wax = `<path d="M11.500 28V${top + 1.500}q0-1.500 1.500-1.500h6q1.500 0 1.500 1.500v${(h * 0.35).toFixed(1)}q-.900 1.800-1.800 0V28Z" fill="#e8d3a8"/><path d="M8 28.500h16" stroke="#c8923e" stroke-width="2" stroke-linecap="round"/>`;
  const wick = `<path d="M16 ${top}v-2.500" stroke="#2a1a10" stroke-width="1.400"/>`;
  const f = top - 2;
  const flame = lit
    ? `<circle cx="16" cy="${f - 2.500}" r="7" fill="${fire}" opacity=".28"/><path d="M16 ${f - 8.500}c3 3.600 3.700 5 3.700 6.600a3.700 3.700 0 0 1-7.400 0c0-1.600.700-3 3.700-6.600Z" fill="${fire}"/><path d="M16 ${f - 4.500}c1.400 1.800 1.700 2.400 1.700 3.200a1.700 1.700 0 0 1-3.400 0c0-.800.300-1.400 1.700-3.200Z" fill="#fff3d0"/>`
    : `<path d="M16 ${f}c-2.500-2.500 2.500-4 0-7s2-4 .500-6.500" fill="none" stroke="#9aa6b8" stroke-width="1.700" stroke-linecap="round" opacity=".8"/>`;
  return `<g transform="translate(16 29.500) scale(1.200) translate(-16 -29.500)">${wax}${wick}${flame}</g>`;   // a tab shows it 16 pixels wide
}
const STAR = '<path d="M16 3l2.700 10.300L29 16l-10.300 2.700L16 29l-2.700-10.300L3 16l10.300-2.700Z" fill="#ffd27a"/><circle cx="16" cy="16" r="2.600" fill="#fff6dc"/>';

export default function create(G) {
  const doc = document, link = doc.querySelector('link[rel="icon"]');
  let shown = '', awayT = 0, away = false, next = 0;

  function draw() {
    const p = G.player, s = G.state;
    let key, make;
    if (s === 'won') { key = 'star'; make = () => icon(STAR, '#2a3350'); }
    else if (s === 'dead') { key = 'out'; make = () => icon(candle(0.35, false)); }
    else {
      const fighting = s === 'fight' || s === 'transition', share = fighting && p?.maxHp ? Math.max(0, Math.min(1, p.hp / p.maxHp)) : 1;
      const step = Math.ceil(share * 6), hot = fighting && G.boss?.phase === 2;
      key = 'c' + step + hot; make = () => icon(candle(step / 6, true, hot ? '#ff6a1e' : '#ffb45a'));
    }
    if (key === shown || !link) return;
    shown = key; link.href = make();
  }

  const title = (t) => { if (doc.title !== t) doc.title = t; };
  // Frames stop while the tab is hidden, so this runs on a slow clock of its own.
  let clock = 0;
  function look() {
    const s = ((Date.now() - awayT) / 1000);
    let line = AWAY[0][1];
    for (const [from, text] of AWAY) if (s >= from) line = text;
    title(line);
  }
  doc.addEventListener('visibilitychange', () => {
    const mid = G.state === 'fight' || G.state === 'transition' || G.state === 'intro';
    if (doc.hidden && mid) { away = true; awayT = Date.now(); look(); clearInterval(clock); clock = setInterval(look, 3000); }
    else if (away) { away = false; clearInterval(clock); title(TITLE); }
  });

  return {
    update() { if (--next > 0) return; next = 20; draw(); },
    state() { next = 0; },
  };
}
