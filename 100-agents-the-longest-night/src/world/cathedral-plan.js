// THE LONGEST NIGHT: measurements of the cathedral-workshop. Plain data, world metres. Used by the
// runtime (cathedral.js), by the offline builder and by everything that hangs on the facade.
import { FACADE } from './layout.js';

export const Z = FACADE.z;            // front face of the middle bay
export const TZ = FACADE.z + 1.6;     // front face of the two towers
export const HALF = FACADE.w / 2;     // 28
export const TOWER = { in: 14, out: 28, cx: 21, depth: 14, body: 35, top: FACADE.towerH + 9 };
export const GABLE = { y0: 39.6, y1: 51.5 };
export const DOOR = { x: 0, y: FACADE.door.y, z: Z - 2.4, w: FACADE.door.w, h: FACADE.door.h };
export const ROSE = { x: 0, y: FACADE.rose.y, z: Z - 0.7, r: FACADE.rose.r };
export const RECESS = 0.9;            // how deep the panes sit behind the wall face
export const PETALS = 24;

// Windows with somebody behind them. x,y,z = bottom centre of the pane, yaw 0 = looks to +Z,
// w,h = opening, arch = share of h that is the pointed top (two arcs, each struck from the other side's springing).
export const windows = [];
for (const [tier, y, h] of [[0, 5.4, 6.2], [1, 14.4, 6.4]]) {
  for (const s of [-1, 1]) {
    for (const dx of [-2.5, 2.5]) windows.push({ x: s * TOWER.cx + dx, y, z: TZ - RECESS, yaw: 0, w: 2.8, h, arch: 0.8660254 * 2.8 / h, tier });
    windows.push({ x: s * 10.9, y, z: Z - RECESS, yaw: 0, w: 2.6, h, arch: 0.8660254 * 2.6 / h, tier });
  }
}

// two more in the low workshop halls left and right
for (const s of [-1, 1]) windows.push({ x: s * 33.1, y: 4.2, z: TZ - 3.4 - RECESS, yaw: 0, w: 2.4, h: 5.2, arch: 0.8660254 * 2.4 / 5.2, tier: 0 });

// Chimneys: mouth centre + radius, like organ pipes between gable and towers. Smoke comes out here; he can come down here.
export const chimneys = [
  { x: -12.6, y: 51.5, z: -53.5, r: 0.85 }, { x: -10.0, y: 57.5, z: -54.5, r: 1.05 },
  { x: 10.0, y: 56.0, z: -54.5, r: 1.05 }, { x: 12.6, y: 52.6, z: -53.5, r: 0.85 },
  { x: -26.4, y: 47.5, z: -57.5, r: 0.8 }, { x: 26.4, y: 48.6, z: -57.5, r: 0.8 },
];
export const CLOCK = { x: 21, y: 28.4, z: TZ + 0.1, r: 3.0 };        // east tower: always a little before midnight
export const SPIRE = { x: 0, y0: 49, y1: FACADE.spireH + 15, z: -57 };
