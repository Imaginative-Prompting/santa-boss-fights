// Rest joints + parents for the sculptors. Truth = src/anim/rig.js (S9); the table below is only the fallback.
import { existsSync } from 'node:fs'; import { fileURLToPath, pathToFileURL } from 'node:url'; import path from 'node:path';
const here = path.dirname(fileURLToPath(import.meta.url)); const rigFile = path.resolve(here, '../../src/anim/rig.js');
const T = {
  player: { root: [null, 0, 0, 0], hips: ['root', 0, .95, 0], spine: ['hips', 0, 1.08, -.01], chest: ['spine', 0, 1.26, -.015], neck: ['chest', 0, 1.49, 0], head: ['neck', 0, 1.58, .02],
    clavL: ['chest', .06, 1.43, 0], upperArmL: ['clavL', .19, 1.42, -.01], foreArmL: ['upperArmL', .37, 1.20, -.01], handL: ['foreArmL', .53, .98, .03], fingersL: ['handL', .571, .928, .0395],
    thighL: ['hips', .10, .92, 0], shinL: ['thighL', .115, .50, .01], footL: ['shinL', .12, .09, -.02], toeL: ['footL', .12, .03, .11] },
  boss: { root: [null, 0, 0, 0], hips: ['root', 0, 2.05, 0], spine: ['hips', 0, 2.45, -.02], chest: ['spine', 0, 2.95, -.04], neck: ['chest', 0, 3.50, .02], head: ['neck', 0, 3.70, .08], jaw: ['head', 0, 3.74, .16],
    clavL: ['chest', .25, 3.35, 0], upperArmL: ['clavL', .72, 3.32, -.02], foreArmL: ['upperArmL', 1.22, 2.72, 0], handL: ['foreArmL', 1.66, 2.15, .06], fingersL: ['handL', 1.794, 1.977, .078],
    thighL: ['hips', .32, 1.95, 0], shinL: ['thighL', .36, 1.05, .03], footL: ['shinL', .38, .22, -.02], toeL: ['footL', .38, .08, .28], belly: ['spine', 0, 2.5, .3],
    hat1: ['head', 0, 4.25, 0], hat2: ['hat1', 0, 4.55, -.12], hat3: ['hat2', 0, 4.72, -.40], hat4: ['hat3', 0, 4.70, -.66],
    beardC1: ['head', 0, 3.58, .36], beardC2: ['beardC1', 0, 3.28, .48], beardC3: ['beardC2', 0, 2.97, .54], beardC4: ['beardC3', 0, 2.66, .55],
    beardL1: ['head', .17, 3.66, .28], beardL2: ['beardL1', .20, 3.38, .38], beardL3: ['beardL2', .20, 3.09, .45], stacheL: ['head', .06, 3.78, .42] },
};
const mirror = t => { for (const n of Object.keys(t)) if (/L\d?$/.test(n)) { const [p, x, y, z] = t[n], R = s => s.replace(/L(\d?)$/, 'R$1'); t[R(n)] = [p && /L\d?$/.test(p) ? R(p) : p, -x, y, z]; } };
mirror(T.player); mirror(T.boss);
// returns { names:[], parent:{}, pos:{name:[x,y,z]} , order }
export async function loadRig(which) {
  let t = T[which];
  if (existsSync(rigFile)) try {
    const m = await import(pathToFileURL(rigFile).href); const R = (m.RIGS || m.rigs || m.default || {})[which] || m[which.toUpperCase()] || m[which + 'Rig'];
    const list = R && (Array.isArray(R) ? R : R.bones); const o = {};
    const J = R && !list ? (R.joints || R.rest || R) : null;
    if (list) for (const b of list) { if (Array.isArray(b)) o[b[0]] = [b[1] ?? null, ...(Array.isArray(b[2]) ? b[2] : b.slice(2, 5))]; else o[b.name] = [typeof b.parent === 'number' ? (b.parent < 0 ? null : (list[b.parent].name)) : b.parent ?? null, ...(b.rest || b.pos || b.p || b.world)]; }
    else if (J) for (const [n, b] of Object.entries(J)) { if (Array.isArray(b) && b.length === 4) o[n] = b; else if (b && (b.rest || b.pos || b.p)) o[n] = [b.parent ?? null, ...(b.rest || b.pos || b.p)]; }
    if (o.hips && o.head && Number.isFinite(o.head[2])) t = o; else console.warn('rig.js: format not understood, using the fallback table');
  } catch (e) { console.warn('rig.js failed, using the fallback table:', e.message); }
  if (!t) t = {}; // 'static': no bones, a plain mesh
  const names = Object.keys(t), parent = {}, pos = {}; for (const n of names) { parent[n] = t[n][0]; pos[n] = t[n].slice(1, 4); }
  return { which, names, parent, pos };
}
