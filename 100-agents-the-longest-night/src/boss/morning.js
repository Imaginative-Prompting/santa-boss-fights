// @module key=morning order=37
// The morning bell. He believes the night ends when the great bell rings by itself.
//   Strike one of the four low bells at the edge of the ring (once each per fight): the great bell in its gallows answers,
//   he stops, turns to it and listens. That is an opening, if you are quick.
//   Strike all four in one fight: for a moment he believes that it is morning, and goes down on one knee.
//   He remembers: every bell you have ever rung makes him listen a little shorter.
// bus: bell:struck {pos, n}   bell:listen {sec, n}   bell:morning {pos}
import { BELL } from '../world/layout.js';

const LISTEN = [2.1, 1.9, 1.7];                    // seconds for the first, second and third bell of a fight
const LEAST = 1.05;

export default function create(G) {
  const bus = G.bus;
  let heard = 0;                                   // bells rung since the page was opened: this he keeps
  let pending = null, left = 0, far = { x: BELL.x, y: 5, z: BELL.z };

  // Never cut into his big scenes: the reading, the grab, the sleigh ... he only listens between ordinary blows.
  const SCENE = /read|grab|sleigh|hunt|chimney|twelve|gift/;
  let idle = 0;
  const free = (b) => !b.dead && !b.asleep && !b.staggered && !b.taken && !b.hidden && !b.inSack && !(b.queued > 0)
    && (b.move ? b.move.stage === 'recover' && !SCENE.test(b.move.id) : idle > 2);
  const angleTo = (b) => Math.atan2(BELL.x - b.pos.x, BELL.z - b.pos.z);

  bus.on('bell:rung', (e) => {
    if (e.by !== 'player' || !e.first || G.state !== 'fight') return;
    const all = !!e.all;
    pending = { age: 0, n: e.count, all };
    G.after?.(0.5, () => G.bells?.toll?.(all ? 3 : 1, 1.7, 0.9));
  });

  function listen(b, n) {
    left = Math.max(LEAST, ((LISTEN[n - 1] ?? 1.7) - heard * 0.12) * (b.phase >= 2 ? 0.8 : 1));   // the fire in him does not listen so well
    heard++;
    b.gaze = [BELL.x, 5.5, BELL.z];
    b.takeOver({
      update(dt) {
        left -= dt;
        b.turnTo?.(angleTo(b), 3.4, dt);
        if (left <= 0) { b.gaze = null; b.release(0.45); }
      },
      onLost() { left = 0; b.gaze = null; },
    });
    bus.emit('bell:struck', { pos: far, n });      // the list and his voice
    bus.emit('bell:listen', { sec: left, n });
  }

  function morning(b) {
    heard++;
    bus.emit('bell:morning', { pos: far });
    bus.emit('boss:say', { text: b.phase >= 2 ? 'Morning. No … no. NO.' : 'Is it morning? … At last.', voice: 'frail', dur: 2.6, key: 'morning' });
    if (G.combat?.breakPoise) G.combat.breakPoise('bell'); else listen(b, 1);
    // the sky plays along (sky.js): first light behind the eastern ridge, for a few seconds. He looks there.
    const s = G.sky?.sunDir;
    if (s) { b.gaze = [b.pos.x + s.x * 60, 14, b.pos.z + s.z * 60]; G.after?.(3.4, () => { b.gaze = null; }); }
  }

  return {
    get listening() { return left > 0; },
    fixed(dt) {
      const b = G.boss;
      idle = b && !b.move ? idle + 1 : 0;
      if (!pending || !b || G.state !== 'fight') return;
      pending.age += dt;
      if (pending.age > (pending.all ? 45 : 7)) { pending = null; return; }   // the note has died away; but all four, that he hears whenever he comes to himself
      if (pending.age < 0.6 || !free(b)) return;
      const p = pending; pending = null;
      if (p.all) morning(b); else listen(b, p.n);
    },
    reset() { pending = null; left = 0; idle = 0; if (G.boss) G.boss.gaze = null; },
  };
}
