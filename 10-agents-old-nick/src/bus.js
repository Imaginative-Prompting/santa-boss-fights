// Tiny event bus. A listener that throws never takes the frame down with it.
export function createBus() {
  const map = new Map(), any = [];
  const run = (fn, a, b, c) => { try { fn(a, b, c); } catch (e) { report(e); } };
  const seen = new Set();
  function report(e) { const k = String(e && e.stack || e).slice(0, 300); if (!seen.has(k)) { seen.add(k); console.error('[bus]', e); } }
  const bus = {
    on(name, fn) { if (name === '*') any.push(fn); else { if (!map.has(name)) map.set(name, []); map.get(name).push(fn); } return () => bus.off(name, fn); },
    off(name, fn) { const l = name === '*' ? any : map.get(name); if (l) { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); } },
    emit(name, data = {}) { const l = map.get(name); if (l) for (const fn of l.slice()) run(fn, data, name); for (const fn of any) run(fn, name, data); },
    report,
  };
  return bus;
}
