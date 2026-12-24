// Collects every boss move. One broken file never costs him more than its own moves.
import { applyMoveTuning } from '../tuning.js';

const FILES = ['./moves.js', './moves/crozier.js', './moves/sack.js', './moves/grab.js', './moves/gifts.js',
  './moves/soot.js', './moves/p2combos.js', './moves/sleigh.js'];

function rows(mod) {
  const d = mod?.default ?? mod?.MOVES;
  if (Array.isArray(d)) return d;
  if (d && typeof d === 'object') return Object.entries(d).map(([id, r]) => ({ id, ...r }));
  return [];
}

export async function loadMoves(G) {
  const book = new Map();
  const mods = await Promise.all(FILES.map((f) => import(f).catch((e) => {
    // not written yet is fine; written but broken is worth a report
    if (!/Failed to fetch|Cannot find module|404|error loading/i.test(String(e))) G?.report?.(f, e);
    return null;
  })));
  // moves.js already merges and tunes every file: if it is there, it is the whole truth.
  const table = mods[0] ? rows(mods[0]) : [];
  const sources = table.length ? [mods[0]] : mods.slice(1);
  for (const m of sources) for (const r of rows(m)) {
    if (!r?.id) continue;
    if (book.has(r.id)) { const have = book.get(r.id); book.set(r.id, { ...r, ...have, hits: have.hits || r.hits, on: have.on || r.on }); continue; }
    book.set(r.id, r);
  }
  for (const r of book.values()) {
    r.hits = (r.hits || []).filter((h) => h && h.t1 > h.t0);
    if (r.windup === undefined) r.windup = r.hits[0]?.t0 ?? 0.8;
    if (!r.start) r.start = { phase: Array.isArray(r.phase) ? r.phase : r.phase ? [r.phase] : [1, 2], range: r.range || [0, 5], arc: 90, weight: r.weight ?? 1, cooldown: r.cooldown ?? 4 };
    r.start.phase = [].concat(r.start.phase || [1, 2]);
    r.tags = r.tags || [];
  }
  if (!table.length) applyMoveTuning([...book.values()]);
  book.counters = mods[0]?.COUNTERS || {};       // habit -> {1:[ids], 2:[ids]}, best answer first
  book.setpieces = mods[0]?.SETPIECES || [];     // [{at: share of hp, id}]
  book.opener = mods[0]?.OPENER || null;
  return book;
}
