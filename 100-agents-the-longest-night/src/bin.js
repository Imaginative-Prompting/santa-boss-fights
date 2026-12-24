// loadBin(url) -> Promise<ArrayBuffer>. The file may be packed (gzip) or not: it is recognised by its first two bytes, so a baked
// model can be squeezed at any time (node notes/squeeze.mjs) without touching the code that reads it.
//   const buf = await loadBin(new URL('../../assets/world/cathedral.bin', import.meta.url));
export async function loadBin(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${String(url).split('/').pop()}: ${res.status}`);
  return unpack(await res.arrayBuffer());
}
export async function unpack(buf) {
  const head = new Uint8Array(buf, 0, Math.min(2, buf.byteLength));
  if (head[0] !== 0x1f || head[1] !== 0x8b) return buf;
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
