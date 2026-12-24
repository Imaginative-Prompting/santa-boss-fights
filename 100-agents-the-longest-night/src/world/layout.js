// THE LONGEST NIGHT: where everything stands. Plain data, no imports.
// +Y up, metres. Origin = arena centre. South = +Z (player enters), North = -Z (boss, tree, cathedral), East = +X.

export const ARENA = { x: 0, z: 0, r: 24, bossR: 22 };             // player is clamped to r, boss centre to bossR
export const START = { player: { x: 0, z: 16, yaw: Math.PI }, boss: { x: 0, z: -8, yaw: 0 } };

export const GATE = { x: 0, z: 25.4, w: 5, h: 7, yaw: Math.PI };    // fog gate, faces the arena centre (-Z)

// The candle tree stands on the axis right behind the boss. Its candles are the halo around him. Burns in phase 2.
export const TREE = { x: 0, z: -34, r: 8, h: 26 };

// Cathedral-workshop behind the tree: front face on z = -48, looks to +Z.
// Seen from the entrance the star on the tree stands exactly in the middle of the rose window.
export const FACADE = {
  x: 0, z: -48, w: 56, yaw: 0, towerH: 46, spireH: 60,
  steps: { z0: -42, z1: -47, y1: 2, w: 20 },
  door: { x: 0, y: 2, z: -48, w: 8, h: 10 },
  rose: { x: 0, y: 31, z: -47.5, r: 7 },
};

export const SLEIGH = { x: -33, z: -9, yaw: 1.2, len: 12 };         // wreck, nose towards the arena
export const BELL = { x: -21.5, z: -25, yaw: Math.atan2(21.5, 25), h: 9 };  // great bell in its gallows
export const SOLDIER = { x: 37, z: -5.5, yaw: -Math.PI / 2 - 0.06, s: 5 };   // colossal toy soldier, sunk to the knees, looks into the arena
export const POND = { x: -9, z: 5, r: 5.5 };                        // wind keeps the ice bare here (looks only)

const unit = (x, y, z) => { const l = Math.hypot(x, y, z); return [x / l, y / l, z / l]; };
export const MOON_DIR = unit(-0.45, 0.62, -0.64);                   // ground -> moon, for LIGHT and shading
export const MOON_DISC = unit(-0.515, 0.218, -0.857);              // where the visible moon is drawn: under the health bar, left of the tower and its flying buttress, just above the ridge

// 14 candy-cane crooks. `hook` is where the crook's tip hangs over the arena: chains, garlands and lanterns go there.
export const COLUMNS = (() => {
  const out = [], R = 26.8, broken = new Set([4, 10]);
  for (let i = 0; i < 14; i++) {
    const side = i < 7 ? 1 : -1, k = i % 7;
    const a = side * (0.34 + k * ((Math.PI - 0.34 - 0.52) / 6));     // angle from +Z; leaves the gate and the tree free
    const x = Math.sin(a) * R, z = Math.cos(a) * R;
    const isBroken = broken.has(i), h = isBroken ? 4.6 : 10 + ((i * 7919) % 5) * 0.45;
    const inx = -Math.sin(a), inz = -Math.cos(a), reach = 2.4;
    out.push({
      i, x, z, r: 0.6, h, broken: isBroken, yaw: Math.atan2(inx, inz), reach,
      top: h, hook: [x + inx * reach, isBroken ? h : h - 1.5, z + inz * reach],
    });
  }
  return out;
})();

// Six iron lamp posts at the edge. The flame is at y. Real lights are placed by lighting.js.
export const LAMPS = [
  { x: -15.6, z: -19.6 }, { x: 15.6, z: -19.6 },
  { x: -24.8, z: 3.6 }, { x: 24.8, z: 3.6 },
  { x: -4.4, z: 24.6 }, { x: 4.4, z: 24.6 },
].map((l, i) => ({ i, y: 3.6, yaw: Math.atan2(-l.x, -l.z), ...l }));

export const WALL = { r: 25.4, h: 0.9, gaps: [{ a: 0, half: 0.13 }, { a: Math.PI, half: 0.40 }] }; // low kerb; a = angle from +Z
export const GRAVES = { r0: 29, r1: 70 };                           // gift-box headstones, outside the ring
export const FOREST = { r0: 62, r1: 130 };
export const MOUNTAINS = { r0: 200, r1: 420 };
export const SKY_R = 800;

// Keep big things out of these: [x0, x1, z0, z1]
export const KEEP_CLEAR = {
  facade: [-34, 34, -80, -40], tree: [-10, 10, -44, -24], sleigh: [-41, -25, -17, -1],
  bell: [-26, -17, -29.5, -20.5], soldier: [31, 44, -6, 8], gateway: [-6, 6, 24, 60],
};

export const inClear = (x, z, pad = 0) => Object.values(KEEP_CLEAR)
  .some(([a, b, c, d]) => x > a - pad && x < b + pad && z > c - pad && z < d + pad);
