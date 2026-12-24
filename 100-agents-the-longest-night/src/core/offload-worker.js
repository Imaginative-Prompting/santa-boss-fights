// The other side of offload.js: loads the module it is told to, calls the function, hands the buffers over without copying.
const buffers = (v, out = new Set(), depth = 0) => {
  if (!v || typeof v !== 'object' || depth > 4) return out;
  if (ArrayBuffer.isView(v)) out.add(v.buffer); else if (v instanceof ArrayBuffer) out.add(v); else for (const k in v) buffers(v[k], out, depth + 1);
  return out;
};
self.onmessage = async ({ data: { id, url, name, args } }) => {
  try { const m = await import(url), result = await m[name](...args); self.postMessage({ id, result }, [...buffers(result)]); }
  catch (e) { self.postMessage({ id, error: String((e && e.message) || e) }); }
};
