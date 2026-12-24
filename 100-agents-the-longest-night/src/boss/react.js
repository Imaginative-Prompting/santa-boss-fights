// What a blow does to his body, on top of whatever he is doing right now. No state of its own.
//   recoil(anim, hit)            your blade threw his weapon back: it flies off AGAINST the way it was really moving
//   riposted(anim, hit, yaw)     the clip for the deep thrust: from the front or in his back
//   struck(anim, hit, yaw, busy) he was cut: chest, head and the struck shoulder give way along the blow, the deeper the cut the
//                                further; his weapon keeps its path, so nothing he has begun is spoiled. A heavy blow while he
//                                is not swinging makes him stumble as well.
import { evalClip, solvePose, qrot } from '../anim/pose.js';

const v3 = [0, 0, 0];
/** Point y metres along the weapon in his hand at time t of the clip, in his own space. */
function along(anim, t, hand, y) {
  const s = solvePose(anim.rig, evalClip(anim.rig, anim.clip, Math.max(0, t), anim.ctx || {}), {});
  const w = s[hand];
  v3[0] = 0; v3[1] = y; v3[2] = 0; qrot(v3, w.q, v3);
  return [v3[0] + w.p[0], v3[1] + w.p[1], v3[2] + w.p[2]];
}

/** The clip that throws the weapon back the way it came. */
export function recoilClip(anim, hit = {}) {
  const sack = hit.shape === 'sack' || hit.with === 'sack' || /sack/.test(hit.moveId || '');
  if (sack) return 'recoil_sack';
  if (!anim.clip?.keys) return 'recoil_light';
  const a = along(anim, anim.t - 0.07, 'weaponR', 2.2), b = along(anim, anim.t, 'weaponR', 2.2);
  const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], l = Math.hypot(x, y, z);
  if (l < 0.03) return 'recoil_light';
  if (Math.abs(x) < 0.6 * l) return hit.heavy || hit.weight === 'heavy' ? 'recoil_heavy' : 'recoil_over';   // from above, or a thrust
  return x > 0 ? 'recoil_light' : 'recoil_light_b';                                                         // towards his left / his right
}

export function recoil(anim, hit = {}) {
  if (!anim?.overlay) return null;
  let name = 'recoil_light';
  try { name = recoilClip(anim, hit); } catch { /* the plain one then */ }
  if (!anim.has(name)) return null;
  const heavy = hit.heavy || hit.weight === 'heavy' || hit.last;
  anim.overlay(name, { mask: 'upper', fade: 0.04, out: heavy ? 0.34 : 0.24, from: 0.035, rate: heavy ? 0.82 : 1, restart: true });
  const d = hit.dir;
  // the thinner his stance, the further your parry throws him (worn: 0 fresh .. 1 about to go down)
  if (d) anim.flinch([-(d.x ?? d[0] ?? 0), 0, -(d.z ?? d[2] ?? 0)], (heavy ? 0.9 : 0.6) + 0.5 * (anim.worn || 0));
  return name;
}

export function struck(anim, hit = {}, yaw = 0, busy = false) {
  if (!anim?.flinch) return;
  const d = hit.dir || { x: 0, y: 0, z: 1 }, dx = d.x ?? d[0] ?? 0, dz = d.z ?? d[2] ?? 0;
  const heavy = hit.heavy || hit.crit || hit.weight === 'heavy';
  const kneels = /^(break_|riposte_|p2_|death_|column_)/.test(anim.clipName || '');
  const deep = Math.min(1.5, 0.45 + (hit.dmg || (heavy ? 40 : 21)) / 70);
  anim.flinch([dx, 0, dz], deep * (busy ? 0.85 : kneels ? 0.7 : 1), hit.part);
  // on his knees his hands are on the planted crozier: only the shudder then
  if (!heavy || busy || kneels) return;
  // where the blow comes from, seen by him: +z = his front, +x = his left
  const c = Math.cos(yaw), s = Math.sin(yaw), fx = -(c * dx - s * dz), fz = -(s * dx + c * dz);
  const name = Math.abs(fx) > Math.abs(fz) ? (fx > 0 ? 'hurt_left' : 'hurt_right') : fz > 0 ? 'hurt_front' : 'hurt_back';
  if (anim.has(name)) anim.overlay(name, { mask: 'upper', fade: 0.05, out: 0.25, from: 0.02, restart: true });
}

/** Which way the thrust into the kneeling giant goes. */
export function riposted(anim, hit = {}, yaw = 0) {
  const d = hit.dir, dx = d?.x ?? 0, dz = d?.z ?? 0;
  // the thrust travels along dir: the same way he looks = into his back
  return Math.sin(yaw) * dx + Math.cos(yaw) * dz > 0.35 && anim?.has?.('riposte_back') ? 'riposte_back' : 'riposte_hit';
}
