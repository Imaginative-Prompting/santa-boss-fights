// The shared game object. Everybody imports this same G.
import * as THREE from 'three';
import { createBus } from './bus.js';
import { settings } from '../settings.js';

const errors = [];
const seen = new Map();
export function report(where, err) {
  const msg = (err && (err.message || String(err))) || 'unknown';
  const k = where + '|' + msg;
  let e = seen.get(k);
  if (!e) {
    e = { where, msg, count: 0, stack: (err && err.stack ? String(err.stack) : '').split('\n').slice(0, 4).join('\n') };
    seen.set(k, e); errors.push(e);
    console.error(`[${where}] ${msg}\n${e.stack}`);
  }
  e.count++;
}

const q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
// Seeded random for all gameplay decisions: ?seed=N repeats a run.
let seed = (q.has('seed') ? Number(q.get('seed')) : (Date.now() ^ 0x9e3779b9)) >>> 0;
function rng() { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }

export const G = {
  THREE, params: q, errors, report,
  scene: new THREE.Scene(),
  camera: new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 600),
  renderer: null, canvas: null, uiRoot: null,
  bus: createBus(report),
  ARENA_R: 24,
  state: 'boot', paused: false, simulating: false,
  practice: false, attempt: 1,
  time: 0, rtime: 0, dt: 0, rdt: 1 / 60, timeScale: 1, frame: 0, tick: 0,
  stats: null, settings, speed: 1,
  rng, rand(a = 1, b) { return b === undefined ? rng() * a : a + rng() * (b - a); },
  seed(n) { seed = n >>> 0; },
  newStats() { return { damageDealt: 0, damageTaken: 0, rolls: 0, perfect: 0, deflects: 0, heals: 0, hitsTaken: 0, attacks: 0, time: 0 }; },
};
G.stats = G.newStats();
export default G;
