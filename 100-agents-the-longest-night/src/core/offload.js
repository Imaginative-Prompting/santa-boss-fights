// Heavy number crunching off the main thread, so the loading screen never stalls:
//   const grid = await offload(new URL('./terrain-grid.js', import.meta.url), 'build', 256, seed);
// The module must be pure (no THREE, no document; import maps do not exist in workers) and return typed arrays or plain
// objects holding them. No workers in this browser? Then it simply runs here.
const SIZE = Math.max(1, Math.min(4, ((globalThis.navigator && navigator.hardwareConcurrency) || 4) - 1));
const pool = [], jobs = new Map();
let nextId = 1, broken = typeof Worker === 'undefined' || typeof document === 'undefined';

function spawn() {
  const w = { busy: 0, port: new Worker(new URL('./offload-worker.js', import.meta.url), { type: 'module' }) };
  w.port.onmessage = ({ data }) => { w.busy--; const j = jobs.get(data.id); if (!j) return; jobs.delete(data.id); clearTimeout(j.timer); data.error ? j.local() : j.resolve(data.result); if (!jobs.size) rest(); };
  w.port.onerror = (e) => { e.preventDefault?.(); broken = true; for (const j of jobs.values()) { clearTimeout(j.timer); j.local(); } jobs.clear(); };
  pool.push(w); return w;
}
let idle = 0;
function rest() { clearTimeout(idle); idle = setTimeout(() => { if (jobs.size) return; for (const w of pool) w.port.terminate(); pool.length = 0; }, 8000); }   // nothing left running once the fight is on

export function offload(url, name, ...args) {
  const local = () => import(String(url)).then((m) => m[name](...args));
  if (broken) return local();
  return new Promise((resolve, reject) => {
    const id = nextId++, job = { resolve, local: () => local().then(resolve, reject), timer: 0 };
    job.timer = setTimeout(() => { if (jobs.delete(id)) job.local(); }, 12000);
    try {
      let w = pool.reduce((a, b) => (!a || b.busy < a.busy ? b : a), null);
      if ((!w || w.busy) && pool.length < SIZE) w = spawn();
      jobs.set(id, job); w.busy++; w.port.postMessage({ id, url: String(url), name, args });
    } catch { broken = true; jobs.delete(id); clearTimeout(job.timer); job.local(); }
  });
}
