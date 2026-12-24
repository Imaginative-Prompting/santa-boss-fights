// node notes/manifest.mjs → rebuilds src/manifest.js from the first lines of all files under src/ (0.1 s, run it whenever you add a file).
//   // @module key=snow order=20      a module of the game: export default function create(G)
//   // @clips boss                    animation clips: export default [ {name, dur, loop, keys}, ... ]   (or "player")
import { readdirSync, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { join, dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const src = resolve(dirname(fileURLToPath(import.meta.url)), '../src');
const files = [];
(function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walk(path);
    else if (entry.name.endsWith('.js') && !/\.(tmp|new|bak|old|orig)\b/.test(entry.name)) files.push(path);   // half-saved copies stay out
  }
})(src);

const modules = [], clips = [], problems = [];
for (const file of files.sort()) {
  const path = relative(src, file).replaceAll('\\', '/').replace(/\.js$/, '');
  const head = readFileSync(file, 'utf8').split('\n', 12);
  const m = head.map((l) => l.match(/^\s*\/\/\s*@module\b(.*)$/)).find(Boolean);
  const c = head.map((l) => l.match(/^\s*\/\/\s*@clips\s+(\w+)/)).find(Boolean);
  if (m) {
    const key = (m[1].match(/key\s*=\s*([\w$]+)/) || [])[1];
    const order = Number((m[1].match(/order\s*=\s*(-?[\d.]+)/) || [])[1] ?? 50);
    if (!key) problems.push(`${path}: "@module" without key=`);
    else modules.push({ key, order, path });
  }
  if (c) clips.push({ who: c[1], path });
}
modules.sort((a, b) => a.order - b.order || (a.key < b.key ? -1 : 1));
const seen = new Map();
for (const m of modules) {
  if (seen.has(m.key)) problems.push(`key "${m.key}" is used twice: ${seen.get(m.key)} and ${m.path}. The later one wins G.${m.key}: rename one.`);
  seen.set(m.key, m.path);
}

const text = `// Made by notes/manifest.mjs. Do not edit: change the "// @module" or "// @clips" line in your own file and run it again.
export const MODULES = [
${modules.map((m) => `  { key: '${m.key}', order: ${m.order}, path: '${m.path}' },`).join('\n')}
];
export const ENTRIES = MODULES;
export const CLIPS = [
${clips.map((c) => `  { who: '${c.who}', path: '${c.path}' },`).join('\n')}
];
`;
const target = join(src, 'manifest.js');
if (!existsSync(target) || readFileSync(target, 'utf8') !== text) {
  const temp = `${target}.${process.pid}.tmp`;
  writeFileSync(temp, text);
  renameSync(temp, target);
}
if (!process.argv.includes('-q')) console.log(`${modules.length} modules, ${clips.length} clip files\n` + modules.map((m) => `${String(m.order).padStart(4)}  ${m.key.padEnd(18)} ${m.path}`).join('\n') + (clips.length ? '\n' + clips.map((c) => `clips ${c.who.padEnd(17)} ${c.path}`).join('\n') : ''));
if (problems.length) { console.log('\nPROBLEMS\n' + problems.join('\n')); process.exitCode = 1; }
