// node notes/squeeze.mjs            shows which baked .bin files would shrink a lot
// node notes/squeeze.mjs FILE ...   packs these in place (gzip); their loader must use loadBin() from src/bin.js
import { readdirSync, readFileSync, writeFileSync, renameSync, statSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { gzipSync, gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const list = [];
(function walk(d) { for (const e of readdirSync(d, { withFileTypes: true })) e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith('.bin') && list.push(join(d, e.name)); })(join(ROOT, 'assets'));
for (const f of args.length ? args.map(a => resolve(a)) : list) {
  const raw = readFileSync(f), rel = f.replace(ROOT + '/', '');
  if (raw[0] === 0x1f && raw[1] === 0x8b) { console.log(`${rel}  packed already, ${(raw.length / 1e6).toFixed(2)} MB`); continue; }
  const z = gzipSync(raw, { level: 9, mtime: 0 });
  if (args.length) {
    if (!gunzipSync(z).equals(raw)) throw new Error('round trip failed: ' + rel);
    writeFileSync(f + '.tmp', z); renameSync(f + '.tmp', f);
  }
  console.log(`${rel}  ${(raw.length / 1e6).toFixed(2)} -> ${(z.length / 1e6).toFixed(2)} MB${args.length ? '  packed' : z.length < raw.length * 0.85 && raw.length - z.length > 60000 ? '  <- worth it' : ''}`);
}
