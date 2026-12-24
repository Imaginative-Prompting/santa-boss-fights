// Unpacks the tree atlas away from the main thread (called through core/offload.js). Pure: no THREE, no document.
// forest.bin: 8 planes of 1024 x 1024 bytes, each row stored as differences to the left neighbour, gzipped.
export async function unpack(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(url + ' ' + res.status);
  let raw = new Uint8Array(await res.arrayBuffer());
  if (raw[0] === 0x1f && raw[1] === 0x8b) raw = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const N = 1024, P = N * N, layers = [];
  for (let l = 0; l < 2; l++) {
    const out = new Uint8Array(P * 4);
    for (let c = 0; c < 4; c++) {
      let i = (l * 4 + c) * P;
      for (let y = 0, o = c; y < N; y++) for (let x = 0, v = 0; x < N; x++, i++, o += 4) { v = (v + raw[i]) & 255; out[o] = v; }
    }
    layers.push(out);
  }
  return layers;
}
