// @module key=snowScript order=33
// He writes your sins down where you will have to look at them: in the snow, with the hook of his crozier, stroke by
// stroke, turned so that YOU can read it. One word for a habit, NAUGHTY next to your body. The snow keeps it.
//
// When you come back, the last words are still there, half snowed in. And when you give the habit up, the word is struck out in gold.
//
//   G.snowScript.carve('RAN', { dur: .8 })     (starts by itself from the cues in the clips write_list and write_name)

// Capitals for a blade: straight strokes on a grid 4 wide, 6 high, y up. 'x,y x,y ...' strokes parted by |
const A = {
  A: '0,0 2,6 4,0|.8,2.2 3.2,2.2', B: '0,0 0,6 3,5.4 3,3.6 0,3.2|0,3.2 3.8,2.6 3.6,.6 0,0', C: '3.8,5.2 2,6 0,4.4 0,1.6 2,0 3.8,.8',
  D: '0,0 0,6 2.4,5.4 3.8,3 2.4,.6 0,0', E: '3.6,6 0,6 0,0 3.7,0|0,3.1 2.8,3.1', F: '3.6,6 0,6 0,0|0,3.2 2.7,3.2',
  G: '3.7,5.3 2,6 0,4.4 0,1.6 2,0 3.8,.9 3.8,2.7 2.3,2.7', H: '0,0 0,6|4,0 4,6|0,3.1 4,3.1', I: '.6,0 .6,6',
  J: '3,6 3,1.2 1.6,0 0,1', K: '0,0 0,6|3.7,6 0,2.8|1.2,3.7 3.9,0', L: '0,6 0,0 3.4,0', M: '0,0 .4,6 2.3,2 4.2,6 4.6,0',
  N: '0,0 0,6 3.8,0 3.8,6', O: '2,0 0,1.6 0,4.4 2,6 4,4.4 4,1.6 2,0', P: '0,0 0,6 3.2,5.4 3.4,3.4 0,2.7',
  Q: '2,0 0,1.6 0,4.4 2,6 4,4.4 4,1.6 2,0|2.6,1.6 4.2,-.6', R: '0,0 0,6 3.2,5.4 3.3,3.6 0,3|1.5,3.1 3.8,0',
  S: '3.6,5.2 1.8,6 .2,4.7 3.5,1.7 1.8,0 0,.9', T: '0,6 4.2,6|2.1,6 2.1,0', U: '0,6 0,1.4 1.9,0 3.8,1.4 3.8,6',
  V: '0,6 2,0 4,6', W: '0,6 1.2,0 2.5,4 3.8,0 5,6', X: '0,0 3.8,6|0,6 3.8,0', Y: '0,6 2,3 4,6|2,3 2,0', Z: '0,6 3.8,6 0,0 3.9,0',
};
const WIDE = { I: 1.2, M: 4.6, W: 5, J: 3, L: 3.4 };

// one word for every bad habit on THE LIST
const WORD = {
  panicroll: 'PANIC', healface: 'DRANK', backhug: 'CREPT', runaway: 'RAN', greed: 'GREED', turtle: 'HID',
  rollleft: 'LEFT', rollright: 'RIGHT', rollback: 'AWAY', guess: 'GUESSED',
};
// how the two clips are timed, seconds after their first 'write' cue: the word, then the line under it
const TIMES = { write_list: { word: 0.82, line: [0.94, 1.14] }, write_name: { word: 1.5, line: [1.84, 2.16] } };

export default function create(G) {
  let job = null, key = 'greed', faint = 1, pending = [];
  const old = [];                                      // the last few words, for your next attempt
  G.bus.on('list:entry', (e) => { if (e && !e.good && e.key) key = String(e.key).toLowerCase(); });

  // text -> short straight pieces in metres (u right, v up), each with the moment (0..1) it is carved
  function layout(text, width, height) {
    const s = height / 6, pieces = [], letters = [...text.toUpperCase()];
    const ink = letters.reduce((n, ch) => n + (WIDE[ch] || 4), 0);
    const gap = Math.max(1.3, Math.min(5, (width / s - ink) / Math.max(1, letters.length - 1)));      // short words are spaced out
    let pen = 0;
    for (const ch of letters) {
      const g = A[ch];
      if (g) for (const stroke of g.split('|')) {
        const pts = stroke.split(' ').map((p) => p.split(',').map(Number));
        for (let i = 1; i < pts.length; i++) {
          const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) * s / 0.24));
          for (let k = 0; k < n; k++) pieces.push([pen + x0 + (x1 - x0) * k / n, y0 + (y1 - y0) * k / n, pen + x0 + (x1 - x0) * (k + 1) / n, y0 + (y1 - y0) * (k + 1) / n]);
        }
      }
      pen += (g ? WIDE[ch] || 4 : 2) + gap;
    }
    const total = pen - gap, sx = Math.min(s, width / total), wide = total * sx;
    return { wide, pieces: pieces.map((p, i) => [p[0] * sx - wide / 2, p[1] * s, p[2] * sx - wide / 2, p[3] * s, (i + 1) / pieces.length]) };
  }

  function carve(text, o = {}) {
    const b = G.boss;
    if (!b?.pos || !text) return;
    const yaw = o.yaw ?? b.yaw, sn = Math.sin(yaw), cs = Math.cos(yaw), size = o.height || 0.78;
    const L = layout(text, o.width || 3.1, size);
    // the middle of the word, in front of him; right of the page = his left hand, top of the letters = towards him
    const cx = b.pos.x + (o.x ?? -0.78) * cs + (o.z ?? 2.72) * sn, cz = b.pos.z - (o.x ?? -0.78) * sn + (o.z ?? 2.72) * cs;
    job = { L, cx, cz, sn, cs, size, t: 0, i: 0, line: 0, dur: o.dur || 0.8, under: o.under || null, clip: o.clip || null, w: L.wide, key: o.key || '' };
  }

  const at = (j, u, v, out) => { const f = j.size / 2 - v; out[0] = j.cx + u * j.cs + f * j.sn; out[1] = j.cz - u * j.sn + f * j.cs; return out; };
  const p = [0, 0], q = [0, 0], spray = { x: 0, y: 0.12, z: 0 }, brand = { size: 0.19, len: 0.3, rot: 0 };
  // where the snow has melted, or the wind keeps the ice bare, the word burns itself into the ground instead
  const bare = (x, z) => G.boss?.phase === 2 || !!G.ice?.on?.(x, z) || (G.snow?.depthAt?.(x, z) || 0) > 0.6;
  function cut(j, u0, v0, u1, v1, width) {
    at(j, u0, v0, p); at(j, u1, v1, q);
    if (faint === 1 && bare((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)) {
      brand.len = Math.hypot(q[0] - p[0], q[1] - p[1]) * 1.5 + 0.05; brand.rot = Math.atan2(q[0] - p[0], q[1] - p[1]);
      G.decals?.stamp?.('brand', (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, brand);
    }
    G.snow?.stamp?.({ type: 'furrow', x: p[0], z: p[1], x2: q[0], z2: q[1], sx: width, depth: 0.95 * faint, rim: 0.55 * faint });
    spray.x = q[0]; spray.z = q[1];
  }

  G.bus.on('boss:clip', (e) => {
    if (e?.name !== 'write' || !e.data?.on || (job && job.clip === e.clip)) return;
    const T = TIMES[e.clip];
    if (!T) return;
    carve(e.clip === 'write_name' ? 'NAUGHTY' : WORD[key] || 'NAUGHTY', { key: e.clip === 'write_name' ? '' : key, dur: T.word, under: T.line, clip: e.clip, height: e.clip === 'write_name' ? 0.9 : 0.78, width: e.clip === 'write_name' ? 3.6 : 3.1 });
  });

  // keep it, unless it lies on top of a newer one
  function remember(j) {
    for (let i = old.length - 1; i >= 0; i--) if (Math.hypot(old[i].cx - j.cx, old[i].cz - j.cz) < 2.4) old.splice(i, 1);
    old.push(j); if (old.length > 4) old.shift();
  }
  const underline = (j, from, to) => { const half = j.w / 2 + 0.12; cut(j, half - 2 * half * from, -0.24, half - 2 * half * to, -0.24 - 0.05 * to, 0.17); };

  // you have changed your ways: a line through the word, by itself, and the names below light up in gold
  let strike = null;
  G.bus.on('list:strike', (e) => {
    const k = String(e?.key || '').toLowerCase(), j = k && old.findLast((q0) => q0.key === k);
    if (j) { strike = { j, t: -0.5, k: 0 }; old.splice(old.indexOf(j), 1); }
  });
  function strikeOut(dt) {
    const q0 = strike, j = q0.j, half = j.w / 2 + 0.2;
    q0.t += dt;
    if (q0.t <= 0) return;
    const k = Math.min(1, q0.t / 0.38);
    cut(j, -half + 2 * half * q0.k, j.size * (0.4 + 0.16 * q0.k), -half + 2 * half * k, j.size * (0.4 + 0.16 * k), 0.2);
    G.fx?.burst?.('gold', spray, { n: 2, speed: 1.4, size: 0.4 });
    q0.k = k;
    if (k >= 1) { G.snow?.pulse?.(j.cx, j.cz, 'gold', 4.5, 1.6, 1); strike = null; }
  }

  return {
    carve,
    fixed(dt) {
      // last attempt's words come back a few strokes per step, so nothing hitches
      if (pending.length) {
        faint = 0.55;
        for (let n = 0; n < 24 && pending.length; n++) { const [j, q0] = pending.pop(); if (q0) cut(j, q0[0], q0[1], q0[2], q0[3], 0.15); else underline(j, 0, 1); }
        faint = 1;
      }
      if (strike) strikeOut(dt);
      const j = job;
      if (!j) return;
      if (j.clip && G.boss?.rig?.clipName && G.boss.rig.clipName !== j.clip) { job = null; return; }     // you interrupted him
      j.t += dt;
      const u = Math.min(1, j.t / j.dur), P = j.L.pieces;
      let n = 0;
      while (j.i < P.length && P[j.i][4] <= u + 1e-6 && n++ < 24) { const s = P[j.i++]; cut(j, s[0], s[1], s[2], s[3], 0.15); }
      if (n) G.fx?.burst?.('snow', spray, { n: 2, speed: 1.3, size: 0.25 });
      if (j.under && j.t >= j.under[0]) {
        const k = Math.min(1, (j.t - j.under[0]) / (j.under[1] - j.under[0]));
        if (k > j.line) { underline(j, j.line, k); j.line = k; }                          // back towards the first letter
        if (k >= 1) { G.snow?.pulse?.(j.cx, j.cz, 'red', 3.4, 1.4, 1); remember(j); job = null; }
      } else if (!j.under && u >= 1) job = null;
    },
    reset() {
      job = null; strike = null; pending = [];
      if (!(G.attempt > 1)) old.length = 0;                 // a new night, a clean page
      for (const j of old) { for (const q0 of j.L.pieces) pending.push([j, q0]); pending.push([j, null]); }
    },
    forget() { old.length = 0; pending = []; },
  };
}
