// @module key=soundhint order=67
// Browsers let a page make sound only after a click or a key. A controller button does not count everywhere, so
// somebody who picks up the pad first would fight in silence and never know why. Then, and only then, one quiet
// line says how to wake it. It goes away by itself the moment there is sound. The menus have time, there it stays;
// in a fight it is said once for a few seconds and then leaves the picture alone until the next attempt.
const BUSY = new Set(['dead', 'won', 'transition']);   // these screens belong to the story and its buttons
const TICK = 500, WAIT = 3, SAY = 18;                  // look twice a second; silent for 1.5 s first; 9 s in a fight
export default function create(G) {
  if (typeof document === 'undefined' || !document.body) return {};
  let el = null, quiet = 0, left = SAY, shown = false;

  function make() {
    el = document.createElement('div');
    el.setAttribute('role', 'status');
    el.textContent = 'The night is silent. Click once, or press a key, to hear it.';
    el.style.cssText = 'position:fixed;left:50%;top:1.6vh;transform:translateX(-50%);z-index:900;pointer-events:none;'
      + 'padding:.5em 1.4em;font:400 max(15px,1.65vh)/1.3 var(--f-small,Georgia,serif);letter-spacing:.03em;color:#e9dcba;'
      + 'background:linear-gradient(90deg,transparent,rgba(8,10,18,.72) 18%,rgba(8,10,18,.72) 82%,transparent);'
      + 'text-shadow:0 1px 3px #000;opacity:0;transition:opacity .6s';
    document.body.appendChild(el);
  }
  const looking = () => !!document.getElementById?.('ui')?.classList?.contains('photo');      // 'Look around': nothing in the picture
  function look() {
    const ctx = G.audio?.ctx, blocked = !!G.begun && !document.hidden && (!ctx || ctx.state === 'suspended') && !!(window.AudioContext || window.webkitAudioContext);
    quiet = blocked ? quiet + 1 : 0;               // not while a click is still waking it
    const menu = G.state === 'title' || !!G.paused;
    if (menu || G.state === 'dead' || G.state === 'won') left = SAY;                           // the next attempt may say it again
    const on = quiet >= WAIT && !BUSY.has(G.state) && !looking() && (menu || left > 0);
    if (on && !menu) left--;
    if (on === shown) return;
    shown = on;
    if (on && !el) { make(); void el.offsetWidth; }
    if (el) el.style.opacity = on ? '1' : '0';
  }
  const timer = setInterval(() => { try { look(); } catch { clearInterval(timer); } }, TICK);
  return { get blocked() { return quiet >= WAIT; }, get shown() { return shown; } };
}
