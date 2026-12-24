// node notes/bake_player_edges.mjs → src/anim/player_edges.js
// Run it after changing a move in src/anim/clips/player_attacks.js (without it the game still works, it only loads slower).
import { writeFileSync, renameSync, existsSync } from 'node:fs';
const out = new URL('../src/anim/player_edges.js', import.meta.url);
if (!existsSync(out)) writeFileSync(out, 'export const EDGES = {};\n');
const { bakeEdges } = await import('../src/anim/clips/player_attacks.js');
const lines = [];
for (const [id, [name, E]] of Object.entries(bakeEdges())) {
  const b = Buffer.alloc(E.length * 2);
  E.forEach((v, i) => b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), i * 2));
  lines.push(`  '${id}': '${b.toString('base64')}', // ${name}`);
}
const tmp = new URL('../src/anim/.player_edges.tmp', import.meta.url);
writeFileSync(tmp, `// Written by notes/bake_player_edges.mjs: which way the sword's edge faces, 100 times a second, for every move in player_attacks.js.\nexport const EDGES = {\n${lines.join('\n')}\n};\n`);
renameSync(tmp, out);
console.log(`${lines.length} moves baked`);
