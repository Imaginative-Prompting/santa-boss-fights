// Phase 2 combos. He burns, he is fast, and every one of these looks at what you just did before it goes on.
// Clips of the same names: src/anim/clips/boss_p2combos.js. Times here are clip times; `speed` cancels the general
// phase 2 speed-up, because these are written against the music (150 bpm) and against the length of a roll.
import { G } from '../../core/game.js';
import { TUNING } from '../../tuning.js';
import CLIPS, { TWELVE } from '../../anim/clips/boss_p2combos.js';

const D2R = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const speed = 1 / (TUNING.boss?.speed?.p2 || 1);
const heavy = { posture: 24, weight: 'heavy', parry: true, block: true, dodge: 'side' };
const light = { posture: 14, weight: 'light', parry: true, block: true, dodge: 'roll' };

// ---------- helpers ----------
const at = (c, x, y, z) => { const s = Math.sin(c.boss.yaw), k = Math.cos(c.boss.yaw), p = c.boss.pos; return { x: p.x + x * k + z * s, y, z: p.z - x * s + z * k }; };
const once = (t, dt, when) => t >= when && t - dt < when;

// root motion straight from the clip, so his boots stay where they were planted
function rootAt(id, t) {
  const ks = CLIPS[id].keys; let i = 1;
  while (i < ks.length - 1 && ks[i].t < t) i++;
  const a = ks[i - 1], b = ks[i], u = clamp((t - a.t) / Math.max(1e-4, b.t - a.t), 0, 1), k = u * u * (3 - 2 * u) * .5 + u * .5;
  return { z: a.root[2] + (b.root[2] - a.root[2]) * k, yaw: a.root[3] + (b.root[3] - a.root[3]) * k };
}
function walkClip(c, id, t, dt, scale = 1, through = false) {
  const a = rootAt(id, t - dt), b = rootAt(id, t), boss = c.boss;
  boss.yaw += (b.yaw - a.yaw) * D2R;
  const dz = (b.z - a.z) * scale; if (!dz) return;
  const dir = boss.yaw - b.yaw * D2R;
  boss.stepBy(Math.sin(dir) * dz, Math.cos(dir) * dz, through);
}
const OWN = [{ t0: 0, t1: 0, fwd: 0 }];   // walkClip carries him: an entry here keeps boss.js from adding the clip's own steps a second time
const say = (text, voice = 'fire', dur = .7) => G.bus?.emit('boss:say', { text, voice, dur });
function slam(c, off, r, power, fire = true) {
  const p = at(c, off[0], .05, off[2]);
  G.bus?.emit('impact', { pos: p, r, power, kind: 'crozier' });
  G.fx?.burst?.('snow', p, { n: 60, speed: 8, size: 1.3 });
  G.fx?.burst?.('embers', p, { n: 40, speed: 7 });
  if (fire) G.fire?.burst?.(p, power);
  G.magic?.scorch?.(p, r * .9, 9);
  return p;
}
// (his whooshes and slams are played from the move table and the impact events, .18 s before each hit)
const sound = (kind) => G.audio?.play?.(kind, { pos: G.boss?.pos });

// he says it the first times, later only now and then: a joke told every time is a tic
let told = 0, saysIt = true;
const pick = (a) => a[Math.min(a.length - 1, Math.floor((G.rng?.() ?? .5) * a.length))];

// he heard you: a hook that was struck aside sticks in the ice
let deflected = false, wired = false, struck = 0;
const wire = () => {
  if (wired || !G.bus?.on) return; wired = true;
  G.bus.on('player:deflect', (e) => { if (e?.moveId === 'p2_hook') deflected = true; });
  G.bus.on('player:hurt', (e) => { if (e?.moveId === 'p2_twelve') struck++; });
  G.bus.on('reset', () => { told = 0; });
};

const crook = (T, dmg, extra) => ({ t0: +(T - .08).toFixed(3), t1: +(T + .08).toFixed(3), shape: 'crozier', dmg, ...light, ...extra });
const arm = (T, dmg, key, extra) => ({ t0: +(T - .08).toFixed(3), t1: +(T + .05).toFixed(3), shape: { k: 'cone', off: [0, 0, 0], arc: 150, r: 2.5, h: 2.4 }, dmg, ...light, ...extra, once: key });
const front = (T, dmg, arc = 80, r = 4.1) => ({ t0: +(T - .05).toFixed(3), t1: +(T + .06).toFixed(3), shape: { k: 'cone', off: [0, 0, .3], arc, r, h: 2.4 }, dmg, ...light });

export default [
  // ------------------------------------------------------------------ NAUGHTY. NAUGHTY. NAUGHTY.
  {
    id: 'p2_triple', name: 'Naughty, Naughty, Naughty', dur: CLIPS.p2_triple.dur, windup: .84, speed,
    hits: [crook(.92, 19, { once: 'a' }), arm(.92, 19, 'a'), crook(1.56, 19, { once: 'b' }), arm(1.56, 19, 'b')],
    root: OWN, track: [{ t0: 0, t1: .62, rate: 210 }, { t0: 1.04, t1: 1.28, rate: 190 }],
    start: { phase: [2, 2], range: [1.2, 5.6], arc: 75, weight: 11, cooldown: 4 },
    tags: ['rollcatch', 'leftcatch', 'rightcatch', 'frontguard'],
    branch: [{ at: 1.72, pick: (c) => (c.behind ? 'p2_spin' : c.dist > 6.4 ? 'p2_leap' : c.rolling || c.list?.active?.('panicroll') ? 'p2_slam_late' : 'p2_slam') }],
    on: {
      start() { wire(); saysIt = told++ < 2 || (G.rng?.() ?? 1) < .35; if (saysIt) say('Naughty.'); },
      update(c, t, dt) { walkClip(c, 'p2_triple', t, dt); if (saysIt && once(t, dt, 1.2)) say('Naughty.'); },
    },
  },
  ...[[0, 'p2_slam', 'The Last Word', 'p2_triple_slam'], [.48, 'p2_slam_late', 'He Waits for You', 'p2_triple_hold']].map(([late, id, name, clip]) => ({
    id, name, clip, dur: CLIPS[clip].dur, windup: .66 + late, speed,
    hits: [
      { t0: .66 + late, t1: .8 + late, shape: 'crozier', dmg: 31, ...heavy, parry: false, once: 'slam' },
      { t0: .7 + late, t1: .84 + late, shape: { k: 'disc', off: [0, 0, 3.4], r: 1.6 }, dmg: 24, ...heavy, parry: false, once: 'slam' },
      { t0: .74 + late, t1: 1.5 + late, shape: { k: 'line', half: .65, len: 11, speed: 16, off: [0, 0, 3.2] }, dmg: 14, ...heavy, parry: false, posture: 0, fire: true },
    ],
    root: OWN, track: [{ t0: 0, t1: .44 + late, rate: late ? 230 : 190 }],
    start: { phase: [2, 2], range: [1.5, 5], arc: 60, weight: late ? 2 : 0, cooldown: 7 },
    tags: late ? ['rollcatch', 'slow'] : [],
    on: {
      start(c, m) { if (saysIt || !m?.chain) say(late ? 'Nnnnaughty.' : 'NAUGHTY.', 'fire', late ? 1.1 : .7); saysIt = false; },
      update(c, t, dt) {
        // the late one goes where your roll took you; the plain one keeps its honest step
        const m = c.boss.moveMem;
        if (once(t, dt, .36 + late) || m.k === undefined) m.k = late ? clamp((c.dist - 3.5) / .9, .5, 4) : clamp((c.dist - 3.3) / .9, .5, 1.6);
        walkClip(c, clip, t, dt, m.k);
        if (once(t, dt, .72 + late)) {
          const p = slam(c, [-.3, 0, 3.9], 2.2, .8), e = at(c, 0, .05, 14.5);
          G.fire?.line?.(p, e, { w: 1.1, speed: 16, dur: 1.6, h: 1.3 });
        }
      },
    },
  })),
  {
    id: 'p2_spin', name: 'Behind Me?', clip: 'p2_triple_spin', dur: CLIPS.p2_triple_spin.dur, yawAt: (t) => rootAt('p2_triple_spin', t).yaw, windup: .48, speed,
    hits: [
      { t0: .48, t1: .84, shape: 'crozier', dmg: 24, ...heavy, dodge: 'roll', once: 'spin' },
      // whoever hugs his back is inside the staff: there it is his arm that comes round
      { t0: .48, t1: .84, shape: { k: 'cone', off: [0, 0, 0], r: 2.15, arc: 20, h: 2.4, yaw: () => (G.boss?.yaw || 0) - 85 * D2R }, dmg: 24, ...heavy, dodge: 'roll', once: 'spin' },
    ],
    root: OWN, track: [],
    start: { phase: [2, 2], range: [0, 4.4], arc: 180, minArc: 105, weight: 7, cooldown: 4 },
    tags: ['backguard'],
    on: { start() { if (saysIt || (G.rng?.() ?? 1) < .5) say(pick(['Behind me?', 'I have eyes there too.', 'Nobody hides there.'])); saysIt = false; }, update(c, t, dt) { walkClip(c, 'p2_triple_spin', t, dt); } },
  },
  {
    // he takes one look at the distance you made, and it isn't enough
    id: 'p2_leap', name: 'Where Are You Going?', clip: 'p2_triple_leap', dur: CLIPS.p2_triple_leap.dur, windup: .97, speed, through: true,
    hits: [
      { t0: .97, t1: 1.1, shape: 'crozier', dmg: 32, ...heavy, parry: false, once: 'slam' },
      { t0: 1.0, t1: 1.14, shape: { k: 'disc', off: [0, 0, 3.2], r: 2.6 }, dmg: 26, ...heavy, parry: false, once: 'slam' },
      { t0: 1.06, t1: 1.8, shape: { k: 'ring', off: [0, 0, 3.4], r0: 2.4, r1: 8, speed: 9, h: .7 }, dmg: 14, ...heavy, parry: false, posture: 0, dodge: 'jump', fire: true },
    ],
    root: OWN, track: [{ t0: 0, t1: .74, rate: 260 }],
    start: { phase: [2, 2], range: [6, 14], arc: 50, weight: 6, cooldown: 6 },
    tags: ['gapclose', 'healpunish', 'long'],
    on: {
      start(c) { c.boss.moveMem.k = 1; },
      update(c, t, dt) {
        if (once(t, dt, .36)) { c.boss.moveMem.k = clamp((c.dist - 3.6) / 6, .1, 1.75); say(pick(['Come BACK here.', 'Where are you going?', 'Not that far.'])); saysIt = false; }
        walkClip(c, 'p2_triple_leap', t, dt, t < 1.05 ? c.boss.moveMem.k ?? 1 : 1, true);
        if (once(t, dt, 1.03)) {
          const p = slam(c, [-.3, 0, 3.8], 3, 1);
          G.fire?.ring?.({ pos: at(c, 0, .05, 3.4), r0: 2.4, r1: 8, speed: 9, h: 1.1 });
        }
      },
    },
  },
  // ------------------------------------------------------------------ the hook, evolved
  {
    id: 'p2_hook', name: 'Where I Can See You', dur: 2.0, windup: .79, speed,
    hits: [{ t0: .79, t1: .97, shape: 'crozier', r: .6, dmg: 12, posture: 12, weight: 'pull', parry: true, block: false, dodge: 'side', knock: -5 }],
    root: OWN, track: [{ t0: 0, t1: .6, rate: 210 }],
    start: { phase: [2, 2], range: [2.6, 6.8], arc: 45, weight: 6, cooldown: 7 },
    tags: ['gapclose', 'healpunish', 'long', 'rollback'],
    on: {
      start(c) { wire(); deflected = false; c.boss.moveMem.caught = false; if ((G.rng?.() ?? 0) < .65) say(pick(['Come here, child.', 'Closer.', 'Where I can see you.']), 'stern', 1.1); },
      update(c, t, dt) {
        const m = c.boss.moveMem;
        walkClip(c, 'p2_hook', t, dt);
        if (deflected) { deflected = false; c.boss.start('p2_hook_stuck'); return; }
        if (c.landed && !m.caught) { m.caught = true; m.t0 = t; }
        if (m.caught && t < m.t0 + .3 && c.player?.pos) {   // reel you in to arm's length
          const p = c.player.pos, w = at(c, -.2, 0, 2.1), k = 1 - Math.exp(-9 * dt);
          p.x += (w.x - p.x) * k; p.z += (w.z - p.z) * k;
        }
        if (m.caught && t >= m.t0 + .3) c.boss.start('p2_hook_toss');
      },
    },
  },
  {
    // roll the moment you can and the antlers only comb your hair
    id: 'p2_hook_toss', name: 'Up You Go', dur: 1.75, windup: .46, speed,
    hits: [{ t0: .46, t1: .62, shape: { k: 'disc', off: [0, 0, 1.7], r: 1.7, h: 3.2, tied: true }, dmg: 26, posture: 20, weight: 'launch', parry: false, block: true, dodge: 'roll' }],
    root: OWN, track: [{ t0: 0, t1: .26, rate: 160 }],
    start: { phase: [2, 2], range: [0, 3], arc: 50, weight: 0, cooldown: 0 }, tags: [],
    on: { update(c, t, dt) { walkClip(c, 'p2_hook_toss', t, dt); if (once(t, dt, .3)) { sound('antlerHit'); say('Up you go.'); } } },
  },
  {
    id: 'p2_hook_stuck', name: 'Stuck in the Ice', dur: 2.1, windup: 2.1, speed,
    hits: [], root: OWN, track: [], open: [.1, 1.4],
    start: { phase: [2, 2], range: [0, 9], arc: 180, weight: 0, cooldown: 0 }, tags: [],
    on: {
      start() { say(pick(['Let GO.', 'My hook!', 'Hrrgh. Stuck.'])); },
      update(c, t, dt) {
        walkClip(c, 'p2_hook_stuck', t, dt);
        if (once(t, dt, .16)) { const p = slam(c, [-.4, 0, 3.6], 1.4, .45, false); G.audio?.play?.('iceCrack', { pos: p }); }
        if (once(t, dt, 1.42)) G.fx?.burst?.('snow', at(c, -.4, .1, 3.4), { n: 30, speed: 5 });
      },
    },
  },
  // ------------------------------------------------------------------ antlers down
  {
    id: 'p2_gore', name: 'Antlers Down', dur: 1.95, windup: 1.12, speed,
    // the pawing is the warning for the charge: eyes, sound and coach read it from this row; the branch comes first
    hits: [{ t0: 1.62, t1: 1.9, shape: { k: 'disc', off: [0, 0, 1.7], r: 1.05, h: 3 }, dmg: 24, posture: 18, weight: 'launch', parry: false, block: true, dodge: 'side' }], root: [], track: [{ t0: 0, t1: 1.12, rate: 240 }],
    start: { phase: [2, 2], range: [5, 16], arc: 70, weight: 6, cooldown: 10 },
    tags: ['gapclose', 'long'],
    branch: [{ at: 1.1, pick: () => 'p2_gore_run' }],
    on: {
      start() { sound('antlerCharge'); },
      update(c, t, dt) {
        for (const s of [.47, .85]) if (once(t, dt, s)) {
          const p = at(c, -.5, .1, -.7);
          G.fx?.burst?.('snow', p, { n: 36, speed: 7, size: 1.1, dir: [-Math.sin(c.boss.yaw), .5, -Math.cos(c.boss.yaw)] });
          G.bus?.emit('boss:step', { pos: p, weight: .8 }); G.snow?.stamp?.(p.x, p.z, .6, .18);
        }
      },
    },
  },
  {
    // steer him: in the open he scoops, at the rim his antlers go into the stone
    id: 'p2_gore_run', name: 'Antlers Down', dur: 2.4, windup: .22, speed, through: true,
    hits: [{ t0: .22, t1: 2.2, shape: { k: 'disc', off: [0, 0, 1.7], r: .95, h: 3, tied: true }, dmg: 24, posture: 18, weight: 'launch', parry: false, block: true, dodge: 'side' }],
    root: [], track: [],
    start: { phase: [2, 2], range: [0, 30], arc: 180, weight: 0, cooldown: 0 }, tags: [],
    on: {
      start(c) { Object.assign(c.boss.moveMem, { v: 5, far: 0, passed: false, step: 0 }); },
      update(c, t, dt) {
        const m = c.boss.moveMem, b = c.boss, ahead = Math.abs(c.angle) < 70;
        m.v = Math.min(12.5, m.v + 36 * dt);
        if (!ahead) m.passed = true;
        if (!m.passed && c.dist > 6) b.turnTo(c.dirToPlayer, .72, dt);   // from six metres on he can't turn any more
        const x0 = b.pos.x, z0 = b.pos.z;
        b.stepBy(Math.sin(b.yaw) * m.v * dt, Math.cos(b.yaw) * m.v * dt, true);
        m.far += Math.hypot(b.pos.x - x0, b.pos.z - z0); m.step += m.v * dt;
        G.breakables?.plow?.(b.pos.x + Math.sin(b.yaw) * 1.4, b.pos.z + Math.cos(b.yaw) * 1.4, 1.5, Math.sin(b.yaw) * m.v, Math.cos(b.yaw) * m.v);
        if (m.step > 1.9) { m.step = 0; const p = at(c, 0, .05, .3); G.bus?.emit('boss:step', { pos: p, weight: 1 }); G.fx?.burst?.('snow', p, { n: 14, speed: 4 }); }
        // the stone rim: he hits the edge of the arena at full speed
        const tip = at(c, 0, 0, 2.4), r = Math.hypot(tip.x, tip.z), out = (tip.x * Math.sin(b.yaw) + tip.z * Math.cos(b.yaw)) / (r || 1);
        if (m.far > 3 && Math.hypot(b.pos.x, b.pos.z) > 21.8 && out > .35) { b.start('p2_gore_stuck'); return; }
        if ((ahead && c.dist < 3.7 && m.far > 1.2) || (m.passed && m.far > 6 && !(out > .35 && r > 14)) || t > 2.1) b.start('p2_gore_scoop');   // too close to the rim to stop: he runs on into it
      },
    },
  },
  {
    id: 'p2_gore_scoop', name: 'Antlers Down', dur: 1.7, windup: .14, speed, through: true,
    hits: [{ t0: .14, t1: .32, shape: { k: 'disc', off: [0, 0, 1.8], r: 1.45, h: 3.4, tied: true }, dmg: 30, posture: 22, weight: 'launch', parry: false, block: true, dodge: 'side' }],
    root: OWN, track: [], open: [.4, 1.7],
    start: { phase: [2, 2], range: [0, 4], arc: 60, weight: 0, cooldown: 0 }, tags: [],
    on: { update(c, t, dt) { walkClip(c, 'p2_gore_scoop', t, dt); if (once(t, dt, .05)) sound('antlerHit'); } },
  },
  {
    // you led him there. Three and a half seconds, all yours
    id: 'p2_gore_stuck', name: 'Antlers in the Stone', dur: 3.5, windup: 3.5, speed,
    hits: [], root: OWN, track: [], open: [.05, 2.6],
    start: { phase: [2, 2], range: [0, 30], arc: 180, weight: 0, cooldown: 0 }, tags: [],
    on: {
      start(c) {
        const p = at(c, 0, 1.2, 3.2);      // the kerb, and with luck the foot of a column
        G.bus?.emit('impact', { pos: p, r: 3, power: 1, kind: 'body' });
        G.fx?.burst?.('splinter', p, { n: 30, speed: 7 }); G.fx?.burst?.('snow', p, { n: 60, speed: 6 });
        G.audio?.play?.('columnCrack', { pos: p }); G.cam?.shake?.(.7, .5); G.hitstop?.(.12);
      },
      update(c, t, dt) {
        walkClip(c, 'p2_gore_stuck', t, dt);
        for (const s of [.7, 1.3, 1.95]) if (once(t, dt, s)) { G.audio?.play?.('hitStone', { pos: c.boss.pos }); G.fx?.burst?.('snow', at(c, 0, 1.6, 2.2), { n: 18, speed: 3 }); }
        if (once(t, dt, .5)) say(['Curses.', 'Hrrngh!', 'Hold still, stone.'][Math.floor((G.rng?.() ?? .4) * 3)]);
        if (once(t, dt, 2.62)) { G.audio?.play?.('hitStone', { pos: c.boss.pos }); G.fx?.burst?.('splinter', at(c, 0, 1.4, 2.4), { n: 24, speed: 6 }); }
      },
    },
  },
  // ------------------------------------------------------------------ THE TWELVE DAYS
  {
    // Twelve hits on the beat of the music. He counts. Deflects break his stance; so does patience in the pauses.
    id: 'p2_twelve', name: 'The Twelve Days', dur: CLIPS.p2_twelve.dur, yawAt: (t) => rootAt('p2_twelve', t).yaw, windup: TWELVE[0] - .08, speed,
    hits: TWELVE.map((T, i) => {
      const n = i + 1;
      if (n === 12) return { t0: T - .06, t1: T + .1, shape: { k: 'disc', off: [0, 0, 3.3], r: 3.3 }, dmg: 40, ...heavy, parry: false, dodge: 'roll', once: 'twelve' };
      if (n === 6) return { ...crook(T, 24, heavy), t0: T - .06 };
      if (n === 5 || n === 11) return front(T, 13);
      if (n === 9) return { t0: T - .05, t1: T + .08, shape: { k: 'cone', off: [0, 0, .2], yaw: () => (G.boss?.yaw || 0) + 1.6, arc: 120, r: 3.7, h: 2.6 }, dmg: 17, ...light };
      return crook(T, n === 8 ? 16 : 15, { once: 'n' + n });
    }).concat([1, 2, 3, 7, 8].map((n) => arm(TWELVE[n - 1], n === 8 ? 16 : 15, 'n' + n))).concat([{ t0: TWELVE[11] + .02, t1: TWELVE[11] + 1.1, shape: { k: 'ring', off: [0, 0, 3.4], r0: 3, r1: 12, speed: 10, h: .7 }, dmg: 18, ...heavy, parry: false, posture: 0, dodge: 'jump', fire: true }]),
    root: OWN,
    track: [[0, 1.3], [h(0) + .1, h(1) - .24], [h(1) + .1, h(2) - .24], [h(2) + .3, h(3) - .25], [h(4) + .1, h(5) - .24],
      [h(5) + .4, h(6) - .25], [h(6) + .1, h(7) - .24], [h(8) + .3, h(9) - .25], [h(10) + .3, h(11) - .3]].map(([t0, t1]) => ({ t0, t1, rate: 170 })),
    start: { phase: [2, 2], range: [0, 9], arc: 120, weight: 3, cooldown: 40, setpiece: .35 },
    tags: ['slow'], open: [TWELVE[11] + .12, TWELVE[11] + 2],
    on: {
      start(c, m) {
        wire(); struck = 0;
        const mem = c.boss.moveMem; mem.m = m; mem.slow = 1; mem.zero = null; mem.gap = null; mem.run = 0; mem.n = 0; mem.def = G.stats?.deflects || 0;
        say('Twelve days. Count them.', 'fire', 1.4);
        // ONE falls on the first beat of a bar: he stands with the staff against the sky, slowly, until the music is ready
        try {
          const ctx = G.audio?.ctx, bar = ctx && G.music?.now?.().section ? G.music.nextBar(TWELVE[0] / 1) : null;
          if (bar && Number.isFinite(bar)) { mem.zero = bar - TWELVE[0]; mem.slow = .52 / (.52 + clamp(mem.zero - ctx.currentTime, 0, 1.6)); }
        } catch { /* silent machine: he keeps his own time */ }
      },
      update(c, t, dt) {
        const mem = c.boss.moveMem, m = mem.m;
        if (!m) return;
        m.hold = 0;                                                  // a deflect rings, it doesn't break his rhythm
        // the raised staff waits for the music: whatever is left of the wait always ends on time, even if the computer stutters in it
        if (t < 1.02) {
          const left = mem.zero !== null && (G.speed ?? 1) === 1 ? mem.zero + .98 - G.audio.ctx.currentTime : NaN;
          m.speed = t < .46 || t >= .98 ? 1 : left > -.6 ? clamp((.98 - t) / Math.max(left, .01), .2, 2) : mem.slow;
        }
        // hitstop pushes him behind the band: he hurries a little until he is on the beat again. He follows the piece itself,
        // so a pause changes nothing; more than half a second apart (slow practice, silence) he keeps his own time.
        if (t >= 1.02 && t < TWELVE[11]) {
          let want = t; const n = G.music?.now?.();
          if ((G.speed ?? 1) === 1) want = n?.section === 'twelve' && n.beat > 0 ? TWELVE[0] + n.beat * .4 : mem.zero && G.audio?.ctx ? G.audio.ctx.currentTime - mem.zero : t;
          const off = want - t, k = Math.abs(off) > .6 ? 1 : clamp(1 + off * 1.6, .82, 1.22);
          m.speed = k;
        }
        if (once(t, dt, TWELVE[11] + .75)) {
          const d = (G.stats?.deflects || 0) - mem.def;
          if (!c.landed) say(d >= 5 ? pick(['You keep good time.', 'Every beat. Every one.']) : pick(['Twelve. And you still stand.', 'You counted.']), 'stern', 1.8);
        }
        // whoever walks away from the count is followed: before each group he measures you, and how fast you go, and lengthens his stride
        for (const [when, len, far, lead, blow] of STRIDES) {
          if (once(t, dt, when - .25)) mem.gap = c.dist;
          if (once(t, dt, when)) {
            const most = struck < 2 ? far : blow ? 1 : 2.2;          // somebody he has hit twice may step out of the count: he only counts on
            const k = clamp((c.dist + clamp((c.dist - (mem.gap ?? c.dist)) / .25, 0, 3) * lead - 3.1) / len, .6, most);
            mem.k = blow ? Math.min(k, 1.7) : k;                     // (the last one is a leap: all of it in the air)
            mem.run = (k - mem.k) * len; mem.from = when; mem.to = blow - .12;
          }
        }
        // what his strides can't cover he runs while he winds up, so that you see him coming
        if (mem.run > 0 && t < mem.to + dt && c.dist > 2.9) {
          const e = (x) => { const u = clamp((x - mem.from) / (mem.to - mem.from), 0, 1); return u * u * (3 - 2 * u); }, dz = mem.run * (e(t) - e(t - dt));
          c.boss.stepBy(Math.sin(c.boss.yaw) * dz, Math.cos(c.boss.yaw) * dz);
        }
        walkClip(c, 'p2_twelve', t, dt, mem.k ?? 1, t > TWELVE[10] + .5 && t < TWELVE[11] + .05);
        for (let i = 0; i < 12; i++) {
          if (once(t, dt, TWELVE[i] - .09)) say(COUNT[i], 'fire', i === 11 ? 1.4 : .38);   // the vowel then falls on the blow
          if (once(t, dt, TWELVE[i] - .02)) { mem.n = i + 1; G.bus?.emit('boss:count', { n: i + 1 }); }
        }
        if (once(t, dt, TWELVE[5])) slam(c, [-.3, 0, 3.8], 2, .6);
        if (once(t, dt, TWELVE[11])) {
          const p = slam(c, [-.3, 0, 3.8], 4, 1.3);
          G.fire?.ring?.({ pos: at(c, 0, .05, 3.4), r0: 3, r1: 12, speed: 10, h: 1.6 });
          G.magic?.nova?.(p, { r: 7, dur: .5, kind: 'fire' });
          G.cam?.shake?.(.9, .7);
        }
      },
    },
  },
  // ------------------------------------------------------------------ for whoever lives in his beard
  {
    id: 'p2_beard', name: 'Singed Whiskers', clip: 'p2_lash', dur: 1.35, windup: .54, speed,
    // the flames sweep from his left to his right: it burns where they are, not everywhere at once
    hits: [{ t0: .54, t1: .76, shape: { k: 'cone', off: [0, 0, .2], arc: 44, r: 3.3, h: 2.6, yaw: () => G.boss.yaw + (60 - 120 * clamp(((G.boss.move?.t ?? .65) - .54) / .22, 0, 1)) * D2R }, dmg: 19, posture: 10, weight: 'heavy', parry: false, block: true, dodge: 'roll', fire: true }],
    root: [], track: [{ t0: 0, t1: .34, rate: 170 }],
    start: { phase: [2, 2], range: [0, 3], arc: 70, weight: 4, cooldown: 6 },
    tags: ['frontguard', 'healpunish'],
    on: {
      start() { say('Mind the beard.', 'fire', .8); },
      update(c, t, dt) {
        if (t >= .54 && t <= .76 && G.fire?.burst) {
          const k = (t - .54) / .22, a = (60 - 120 * k) * D2R, y = c.boss.yaw + a, p = c.boss.pos;
          if (Math.floor(k * 5) !== Math.floor((k - dt / .22) * 5)) G.fire.burst({ x: p.x + Math.sin(y) * 2.3, y: 1.4, z: p.z + Math.cos(y) * 2.3 }, .28, [Math.sin(y), .2, Math.cos(y)]);
        }
      },
    },
  },
];

function h(i) { return TWELVE[i]; }
// [when he looks, metres this group covers in the clip, how much he may stretch it, how far he thinks ahead (s), its first blow]
const STRIDES = [[1.0, 1.8, 3.6, 1.8, h(0)], [h(2) + .55, 1.1, 4.4, 1.4, h(3)], [h(5) + .55, .5, 6, 1.2, h(6)], [h(8) + .55, .7, 5, .8, h(9)], [h(10) + .5, 2.1, 4.5, .9, 0]];
const COUNT = ['One!', 'Two!', 'Three!', 'Four!', 'Five!', 'Six!', 'Seven!', 'Eight!', 'Nine!', 'Ten!', 'Eleven!', 'TWELVE!'];
