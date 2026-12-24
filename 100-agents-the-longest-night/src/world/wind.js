// @module key=wind order=4
// The wind: one source of truth for everything the air moves
// (falling snow, cape, beard, garlands, candle flames, embers, smoke).
//
//   import { wind } from '../world/wind.js'
//   wind.x, wind.z            velocity in m/s, right now (calm ~2, gust ~7, storm ~11)
//   wind.gust                 0..1, how hard it is gusting
//   wind.level                0..1, how loud the air is (for the ambience)
//   wind.at(x, y, z, out)     local velocity {x,y,z}, with turbulence and shockwaves
//   wind.push(x, z, power, radius)   a shockwave blows everything outward (1 = heavy slam)
//   wind.hush(seconds)        the air holds its breath, then comes back
//   wind.setStorm(0..1, seconds)     how wild the night is
//   wind.face(dx, dz, seconds, power) the wind turns that way, with a gust; wind.stand(true|false): flakes hang still
//   wind.uniforms / wind.glsl for shaders: windPush(worldPos) and windSway(worldPos, flex)
//
// No dependencies, never throws, works before anything else is loaded.

const PUSHES = 4;
const BASE_ANGLE = 0.62;

const pushData = new Float32Array(PUSHES * 4);
const pushes = [];
for (let i = 0; i < PUSHES; i++) pushes.push({ x: 0, z: 0, age: 99, power: 0, radius: 1 });
let nextPush = 0;

let gustIn = 5, gustAge = 99, gustLen = 3, gustPower = 0;
let storm = 0.25, stormTo = 0.25, stormRate = 0.25;
let hushLeft = 0, hush = 0;
let still = 0, stillTo = 0;            // 1 = the air stands, flakes hang where they are
let faceAng = 0, faceLeft = 0, faceW = 0; // the wind can be turned against somebody
let bus = null, game = null;

// small deterministic random, so replays look the same
let seed = 1225;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

export const wind = {
  x: 1.8, z: 1.2, speed: 2.2, gust: 0, level: 0.2, time: 0, ticks: 0,
  travel: 0, // metres along the wind, for patterns that slide with it
  storm: 0.25,
  // metres the air has travelled so far: lets shaders move with a changing wind without popping
  drift: { x: 0, y: 0, z: 0 },

  uniforms: {
    uWind: { value: { x: 1.8, y: 1.2, z: 0, w: 2.2 } }, // vx, vz, gust, speed
    uWindTime: { value: 0 },
    uWindDrift: { value: { x: 0, y: 0, z: 0 } },
    uPush: { value: pushData }, // 4 x (centre x, centre z, front radius, power)
  },

  glsl: /* glsl */`
uniform vec4 uWind;
uniform float uWindTime;
uniform vec4 uPush[${PUSHES}];
vec3 windPush(vec3 p) {
  vec3 o = vec3(0.0);
  for (int i = 0; i < ${PUSHES}; i++) {
    vec4 q = uPush[i];
    if (q.w < 0.004) continue;
    vec2 d = p.xz - q.xy;
    float l = length(d) + 0.001;
    float k = (l - q.z) / 2.6;
    float a = q.w * exp(-k * k) / (1.0 + max(p.y, 0.0) * 0.22);
    o.xz += d / l * a;
    o.y += a * 0.45;
  }
  return o;
}
vec3 windSway(vec3 p, float flex) {
  float ph = uWindTime * 1.7 - dot(p.xz, uWind.xy) * 0.09;
  float s = sin(ph) * 0.6 + sin(ph * 2.3 + p.x * 1.3) * 0.3 + sin(ph * 5.1 + p.z * 2.1) * 0.12;
  vec3 o = vec3(uWind.x, 0.0, uWind.y) * (0.055 + 0.05 * s) * flex;
  return o + windPush(p) * flex * 0.35;
}`,

  // Call once per frame with the (slowed) game time step.
  update(dt) {
    if (game && !game.simulating && !game.paused) dt = game.rdt; // the title screen has weather too
    if (!(dt >= 0)) dt = 0;
    if (dt > 0.1) dt = 0.1;
    this.ticks++;
    still += (stillTo - still) * (1 - Math.exp(-dt * (stillTo > still ? 2.2 : 3.5)));
    if (Math.abs(stillTo - still) < 0.002) still = stillTo;
    this.still = still;
    dt *= 1 - still * 0.985;
    const t = (this.time += dt);

    storm += (stormTo - storm) * (1 - Math.exp(-dt * stormRate));
    this.storm = storm;

    // gusts come at uneven intervals, more often in a storm
    gustAge += dt;
    gustIn -= dt;
    if (gustIn <= 0) {
      gustAge = 0;
      gustLen = 1.6 + rnd() * 2.6;
      gustPower = (0.45 + rnd() * 0.55) * (0.55 + storm * 0.6);
      gustIn = gustLen + 2.5 + rnd() * (7 - 4.5 * storm);
      if (bus) bus.emit('wind:gust', { power: gustPower, dur: gustLen });
    }
    const g = gustAge < gustLen + 1.8
      ? smooth(gustAge / 0.9) * (1 - smooth((gustAge - gustLen) / 1.8)) * gustPower
      : 0;

    hushLeft -= dt;
    hush += ((hushLeft > 0 ? 1 : 0) - hush) * (1 - Math.exp(-dt * (hushLeft > 0 ? 7 : 2.6)));

    const breathe = 0.5 + 0.5 * Math.sin(t * 0.37 + Math.sin(t * 0.13) * 2);
    const calm = 1.1 + breathe * 1.1 + storm * 4.6;
    const speed = (calm + g * (4.2 + storm * 4.5)) * (1 - 0.92 * hush);
    let ang = BASE_ANGLE + Math.sin(t * 0.071) * 0.38 + Math.sin(t * 0.193 + 2) * 0.17 + g * 0.12;
    faceLeft -= dt;
    faceW += ((faceLeft > 0 ? 1 : 0) - faceW) * (1 - Math.exp(-dt * (faceLeft > 0 ? 1.6 : 0.5)));
    if (faceW > 0.002) ang += Math.atan2(Math.sin(faceAng - ang), Math.cos(faceAng - ang)) * faceW;

    this.gust = g * (1 - hush);
    this.speed = speed;
    this.level = Math.min(1, speed / 13);
    this.travel += speed * dt;
    this.x = Math.cos(ang) * speed;
    this.z = Math.sin(ang) * speed;
    this.drift.x += this.x * dt;
    this.drift.z += this.z * dt;
    this.drift.y -= (0.95 + storm * 0.7) * (1 - 0.8 * hush) * dt;

    for (let i = 0; i < PUSHES; i++) {
      const p = pushes[i];
      p.age += dt;
      const live = p.age < 3.2;
      pushData[i * 4] = p.x;
      pushData[i * 4 + 1] = p.z;
      pushData[i * 4 + 2] = p.radius * (1 - Math.exp(-p.age * 2.4));
      pushData[i * 4 + 3] = live ? p.power * 1.9 * Math.exp(-p.age * 1.7) * smooth(p.age / 0.06) : 0;
    }

    const u = this.uniforms;
    const w = u.uWind.value;
    w.x = this.x; w.y = this.z; w.z = this.gust; w.w = speed;
    u.uWindTime.value = t;
    const d = u.uWindDrift.value;
    d.x = this.drift.x; d.y = this.drift.y; d.z = this.drift.z;
  },

  // Local air velocity in m/s. `out` is any object with x, y, z (made for you if you leave it out).
  at(x, y, z, out) {
    out = out || { x: 0, y: 0, z: 0 };
    const t = this.time;
    // the air is slower near the ground
    const h = 0.55 + 0.45 * Math.min(1, Math.max(0, y) / 3);
    const ph = t * 2.1 - (x * this.x + z * this.z) * 0.07;
    const s = 1 + 0.35 * Math.sin(ph) + 0.18 * Math.sin(ph * 2.7 + x) + 0.1 * Math.sin(ph * 5.3 + z * 1.7);
    out.x = this.x * h * s;
    out.z = this.z * h * s;
    out.y = this.speed * 0.12 * Math.sin(ph * 1.9 + z * 0.8);
    for (let i = 0; i < PUSHES; i++) {
      const a = pushData[i * 4 + 3];
      if (a < 0.01) continue;
      const dx = x - pushData[i * 4], dz = z - pushData[i * 4 + 1];
      const l = Math.sqrt(dx * dx + dz * dz) + 0.001;
      const k = (l - pushData[i * 4 + 2]) / 2.6;
      const v = a * Math.exp(-k * k) * 9;
      out.x += dx / l * v;
      out.z += dz / l * v;
      out.y += v * 0.35;
    }
    return out;
  },

  push(x, z, power = 1, radius = 14) {
    const p = pushes[nextPush];
    nextPush = (nextPush + 1) % PUSHES;
    p.x = +x || 0; p.z = +z || 0;
    p.power = Math.min(3, Math.max(0, +power || 0));
    p.radius = Math.max(1, +radius || 14);
    p.age = 0;
  },

  hush(seconds = 0.8) {
    if (bus && hushLeft <= 0) bus.emit('wind:hush', { dur: seconds });
    hushLeft = Math.max(hushLeft, seconds);
  },

  // Turns the wind towards (dx, dz) for a while, starting with a gust.
  face(dx, dz, seconds = 6, power = 0.8) {
    if (!(dx * dx + dz * dz > 1e-6)) return;
    faceAng = Math.atan2(dz, dx); faceLeft = seconds;
    gustAge = 0; gustLen = Math.min(3.5, seconds * 0.6); gustPower = power; gustIn = seconds + 2;
    if (bus) bus.emit('wind:gust', { power, dur: gustLen });
  },

  // true: everything in the air stands still
  stand(on) { stillTo = on ? 1 : 0; },

  setStorm(v, seconds = 4) {
    stormTo = Math.min(1, Math.max(0, v));
    stormRate = 3 / Math.max(0.05, seconds);
    if (seconds <= 0) storm = stormTo;
  },

  reset() {
    for (const p of pushes) { p.age = 99; p.power = 0; }
    hushLeft = 0; still = stillTo = 0; faceLeft = 0; faceW = 0;
    gustAge = 99; gustIn = 4;
  },
};

export default function create(G) {
  game = G;
  bus = G.bus;
  return wind;
}
