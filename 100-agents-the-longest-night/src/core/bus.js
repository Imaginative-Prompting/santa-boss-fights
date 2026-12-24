// Tiny event bus. A listener that throws is reported, never fatal.
export function createBus(onError) {
  const map = new Map();
  return {
    on(name, fn) { let a = map.get(name); if (!a) map.set(name, a = []); a.push(fn); return () => this.off(name, fn); },
    once(name, fn) { const off = this.on(name, (p) => { off(); fn(p); }); return off; },
    off(name, fn) { const a = map.get(name); if (!a) return; const i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); },
    emit(name, payload = {}) {
      const run = (key) => {
        const a = map.get(key); if (!a) return;
        for (let i = 0; i < a.length; i++) {
          const fn = a[i];
          try { fn(payload, name); } catch (e) { onError?.(`bus:${name}`, e); }
          if (a[i] !== fn) i--; // listener removed itself
        }
      };
      run(name); run('*');
    },
  };
}
