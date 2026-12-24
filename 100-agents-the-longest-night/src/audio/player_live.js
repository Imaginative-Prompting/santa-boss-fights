// @module key=playerSound order=53
// Everything you hear from your own body: feet, cape, armour, the blade in the air, cocoa, breath, heart.
// The sounds are made in sfx/player.js and sfx/impacts.js; this file decides when, how loud and how high.
import { TUNING } from '../tuning.js';
import { POND } from '../world/layout.js';

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;

export default function create(G) {
  const ROLLING = { roll: 1, backstep: 1 };  // these two have their own feet baked in
  const AIRBORNE = { knockdown: 1, thrown: 1, grabbed: 1, dead: 1 };   // legs that move, but not on the ground
  let lastFoot = -9;
  const chance = (p) => Math.random() < p;
  const play = (name, o) => G.audio?.play?.(name, o) || null;
  const stop = (h, fade = 0.05) => { try { h?.stop?.(fade); } catch { /* already over */ } return null; };

  let throat = null, throatUntil = 0;        // one mouth: a new cry cuts the last one off
  let cocoa = null, away = 0, gulps = 0, drinking = false, sighAt = 0;
  let charge = null, was = 'idle', wasSpeed = 0, skidRest = 0, wishRest = 0;
  let breathNow = 0, lastPh = 0, breathedAt = 0, rush = null, rushNow = 0, tiredRest = 0, struggleRest = 0;
  let walked = 0, foot = 1, othersStep = false, mine = false, lx = 0, lz = 0, fallDue = 0, lightEffort = 0, lastBreath = 0;
  const stepEvent = { pos: { x: 0, y: 0, z: 0 }, foot: 'L', speed: 0 };

  function voice(name, o, busyFor = 0.35) {
    throat = stop(throat, 0.03);
    throat = play(name, o); throatUntil = G.time + busyFor;
  }
  const quiet = () => G.time >= throatUntil;

  // ---------------------------------------------------------------- feet
  const onIce = (p) => (p.x - POND.x) ** 2 + (p.z - POND.z) ** 2 < (POND.r - 0.25) ** 2;
  const wetness = (p) => { const d = G.decals; try { return (d?.bloodAt ? d.bloodAt(p.x, p.z) : 0) || 0; } catch { return 0; } };
  function step(e) {
    if (!mine) othersStep = true;
    const p = e?.pos || G.player?.pos, st = G.player?.state; if (!p || ROLLING[st] || AIRBORNE[st] || G.time - lastFoot < 0.07) return;   // two at once are one
    lastFoot = G.time;
    const v = e.speed ?? wasSpeed, side = e.foot === 'L' ? -0.09 : 0.09;
    const pace = v > 6 ? 'sprint' : v > 3.2 ? 'run' : 'snow';
    const loud = pace === 'snow' ? lerp(0.55, 1, clamp(v / 2.4)) : 1;
    if (onIce(p)) {
      play('player.step.ice', { gain: loud * (pace === 'snow' ? 0.6 : 0.95), pan: side, rate: pace === 'sprint' ? 0.95 : 1 });
      play('player.step.snow', { gain: 0.35 * loud, pan: side });
      const hold = G.pondtrap?.strength ?? 1;                // it ticks under you long before it breaks under him
      if (hold < 0.6 && !G.pondtrap?.active && chance(0.55)) play('iceCrack', { pos: p, near: 12, gain: 0.12 + 0.2 * (0.6 - hold), rate: 1.7 + 0.3 * Math.random(), gap: 0.5 });
    } else {
      // snow where it still lies, the paving where the fight has swept it bare
      const bare = clamp(((G.snow?.depthAt?.(p.x, p.z) || 0) - 0.35) / 0.45);
      if (bare > 0.05) play('player.step.stone', { gain: loud * bare * (pace === 'snow' ? 0.6 : pace === 'sprint' ? 1.15 : 0.95), pan: side, rate: pace === 'sprint' ? 0.94 : 1 });
      if (bare < 0.95) play('player.step.' + pace, { gain: loud * lerp(1, 0.3, bare), pan: side });
    }
    // spilled blood, and in the second phase the slush his fire makes of the snow around him
    const b = G.boss, slush = b?.phase >= 2 && b.pos && G.state === 'fight' ? 0.75 * clamp(1 - (Math.hypot(p.x - b.pos.x, p.z - b.pos.z) - 4) / 7) : 0;
    const wet = Math.max(wetness(p), slush); if (wet > 0.3) play('player.step.wet', { gain: clamp(wet, 0.4, 1) * loud, pan: side });
    if (pace !== 'snow') play('player.armor', { gain: pace === 'sprint' ? 1.15 : 0.8, pan: -side });
    if (pace === 'sprint' && e.foot === 'L') play('player.cloth', { gain: 0.65, rate: 1.05 });
  }
  // Until the walk itself says when a foot lands, distance does (footprints and snow puffs listen to the same event).
  function stride(p, v) {
    const d = Math.hypot(p.pos.x - lx, p.pos.z - lz); lx = p.pos.x; lz = p.pos.z;
    if (othersStep || d > 1 || v < 0.4 || (p.state !== 'idle' && p.state !== 'heal')) { if (v < 0.4) walked = 0.5; return; }
    walked += d;
    const len = v < 3 ? lerp(0.55, 0.85, v / 3) : lerp(1.25, 2.05, clamp((v - 3) / 4));
    if (walked < len) return;
    walked = 0; foot = -foot;
    const e = stepEvent, s = Math.sin(p.yaw), c = Math.cos(p.yaw);
    e.foot = foot > 0 ? 'L' : 'R'; e.speed = v; e.pos.x = p.pos.x + c * 0.12 * foot; e.pos.y = 0; e.pos.z = p.pos.z - s * 0.12 * foot;
    mine = true; G.bus.emit('player:step', e); mine = false;
  }

  // ---------------------------------------------------------------- what you do
  const on = (name, fn) => G.bus.on(name, (e) => fn(e || {}));
  on('player:step', step);

  on('player:roll', (e) => {
    charge = stop(charge, 0.05);
    play(e.back ? 'player.backstep' : 'player.roll');
    if (quiet() && chance(0.22)) voice('player.effort', { gain: 0.5 }, 0.2);
  });

  const SWING = { light1: 'swingLight', light2: 'swingLight2', light3: 'swingLight3', heavyRelease: 'swingHeavy', sprintAttack: 'swingSprint', rollAttack: 'swingRoll', counter: 'swingCounter', riposte: 'riposteStab', lunge: 'swingLunge' };
  on('player:attack', (e) => {
    cutDone = false;
    if (e.id !== 'heavyRelease') charge = stop(charge, 0.08);
    const big = e.id === 'light3' || e.id === 'sprintAttack' || e.id === 'counter' || e.id === 'riposte' || e.id === 'lunge';
    if (e.id !== 'heavyRelease') play('player.cloth', { gain: big ? 1 : 0.7 });
    if (big) play('player.leather', { gain: 0.8 });
  });
  // A blade is heard before it lands: the air tears a moment early, so that its loudest point and the hit are one blow.
  const LEAD = 0.07;
  let cutDone = true;
  function cut(id, power) {
    if (cutDone) return; cutDone = true;
    charge = stop(charge, 0.04);
    const full = (power || 0) >= 1, third = id === 'light3';
    play(SWING[id] || 'swingLight', { gain: full ? 1.25 : 1, rate: full ? 0.88 : 1 });
    if (alight) play('player.blade.fire', { gain: third || full ? 1.2 : 1, rate: full ? 0.85 : third ? 0.94 : 1.05 });
    // you shout when it costs something; small cuts mostly happen in silence
    if (id === 'heavyRelease' || id === 'counter' || id === 'sprintAttack' || id === 'riposte' || id === 'lunge') voice('player.effort.heavy', { gain: full ? 1.1 : 0.85, rate: full ? 0.95 : 1 }, 0.4);
    else if (quiet()) {
      lightEffort += third ? 0.6 : 0.3;
      if (chance(lightEffort)) { lightEffort = 0; voice('player.effort', { gain: third ? 0.95 : 0.75 }, 0.25); }
    }
  }
  on('player:swing', (e) => cut(e.id, e.charge));           // the latest it can be; normally it was heard already
  on('player:chop', (e) => { const k = clamp((e.power ?? 0.8) / 1.2); play('player.blade.ground', { gain: lerp(0.45, 1.15, k), rate: lerp(1.12, 0.9, k), gap: 0.25 }); });   // the blade in the snow; once, whoever says it first
  on('player:charged', () => { play('chargeFull'); play('player.guard', { gain: 0.8 }); });

  on('player:guard', (e) => { if (e.up) play('player.guard', { gap: 0.12 }); });
  on('player:deflect', (e) => {
    // every deflect in a row plays the next note of his own theme; the ninth completes it
    play('deflect' + (((e.chain || 1) - 1) % 9), { exact: true, gain: e.heavy ? 1.12 : 1 });
    if (e.clash) play('clash', { exact: true, gain: e.full ? 1.1 : 0.95 });
    play('player.armor', { gain: 0.7 });
  });
  on('player:block', (e) => { play(e.heavy ? 'blockHeavy' : 'block'); play('player.armor', { gain: 1.1 }); if (e.heavy && quiet()) voice('player.effort', { gain: 0.7, rate: 0.95 }, 0.3); });
  on('player:guardbreak', () => { play('guardBreak'); voice('player.hurt', { gain: 0.9 }, 0.5); });
  on('player:perfect', () => play('perfectDodge'));
  on('player:dodge', () => play('player.dodged', { gain: 1, gap: 0.15 }));
  on('player:tech', () => play('player.tech'));
  on('player:graze', () => play('player.cloth', { gain: 1.1, rate: 1.2, gap: 0.2 }));
  on('player:burn', () => play('player.burn', { pan: Math.random() * 0.3 - 0.15 }));
  on('fire:out', () => play('player.fire.out'));
  on('fire:burntout', () => play('player.fire.out', { gain: 0.4, rate: 0.92 }));
  // his fire on your blade: you hear it in every cut until it dies down
  let alight = false;
  on('fire:blade', (e) => { if (alight && !e.on) play('player.fire.out', { gain: 0.32, rate: 1.35 }); alight = !!e.on; });
  on('boss:hurt', (e) => { if (alight && e.pos) play('player.blade.sear', { pos: e.pos, near: 9, gap: 0.06 }); });
  on('fx:tally', () => play('player.scratch', { delay: 0.1 }));
  on('lock', (e) => { if (G.state === 'fight' && G.stats?.time > 0.6) play(e.on ? 'player.lock' : 'player.unlock'); });

  // ---------------------------------------------------------------- moments the animation itself calls out
  let cues = false;                                         // true once clips speak: then nothing here is guessed
  const CUE = {
    foot(d) { lastFoot = G.time; play(d?.hard ? 'player.step.sprint' : 'player.step.run', { gain: d?.hard ? 1.1 : 0.75, gap: 0.06 }); if (d?.hard) play('player.armor', { gain: 1 }); },
    step(d) { lastFoot = G.time; play(d?.heavy ? 'player.step.sprint' : 'player.step.run', { gain: d?.heavy ? 1 : 0.7, gap: 0.06 }); play('player.armor', { gain: d?.heavy ? 1.1 : 0.7 }); },
    ground(d) { const k = d?.power ?? 0.5; play('player.blade.ground', { gain: lerp(0.45, 1.15, k), rate: lerp(1.12, 0.9, k), gap: 0.25 }); },
    grip() { play('player.leather', { gain: 1.1 }); },
    jump() { play('player.step.sprint', { gain: 0.8, rate: 1.08 }); play('player.cloth', { gain: 1, rate: 1.1 }); },
    spin() { play('player.cloth', { gain: 1.3, rate: 0.9 }); },
    cloth() { play('player.cloth', { gain: 0.9, rate: 0.85 }); },
    breath() { if (quiet()) voice('player.inhale', { gain: 1 }, 0.25); },
    gasp() { if (quiet()) voice('player.exhausted', { gain: G.state === 'won' ? 0.5 : 1 }, 0.7); },            // under his last words, not over them
    grunt() { if (quiet()) voice('player.effort', { gain: 0.6, rate: 0.93 }, 0.3); },
    twist() { play('hitFlesh', { gain: 0.45, rate: 0.72 }); play('player.leather', { gain: 1.2 }); },
    rip() { play('riposteRip'); },
    brace() { play('player.step.run', { gain: 0.7 }); play('player.leather', { gain: 1 }); },
    knees() { play('player.knees'); },
    raise() { play('player.guard', { gain: 1.2 }); play('player.cloth', { gain: 0.6, rate: 0.9 }); },          // blade to the face
    sweep() { play('swingLight', { gain: 0.45, rate: 0.85 }); play('player.armor', { gain: 0.8 }); },          // and aside
    whoosh() { play('swingLight', { gain: 0.45, rate: 0.85 }); play('player.cloth', { gain: 0.8, rate: 0.9 }); },
    dash() { play('player.step.sprint', { gain: 1.1, rate: 1.05 }); play('player.cloth', { gain: 1.2, rate: 1.15 }); },
    land() { play('player.knees', { gain: 1.1 }); },                                                              // out of the sack, on your feet
    bodyfall(d) { fallDue = 0; const k = d?.power ?? 1; play('player.fall', { gain: k, rate: lerp(1.25, 0.95, clamp(k)), gap: 0.18 }); },
    unsheathe() { play('player.sword.draw'); },
    plant() { play('player.blade.ground', { gain: 0.8 }); },
    place() { play('player.place'); },
    struggle() { if (struggleRest <= 0) { struggleRest = 0.11; play('player.sack.struggle', { gain: 0.6 }); } },
    flaskOut() { if (drinking) cocoa = play('player.flask.open', { gap: 0.3 }); },
    sip() { gulp(); },
    drink() { gulp(); },
    sigh() { if (drinking && quiet()) voice('player.flask.sigh', { gain: 0.9 }, 0.6); },
    flaskIn() { play('player.flask.away'); drinking = false; },
    emptyDrop() { play('player.flask.empty', { gap: 0.3 }); },
  };
  on('player:clip', (e) => { cues = true; const p = G.player; if ((e.name === 'foot' || e.name === 'step') && ROLLING[p?.state]) return; CUE[e.name]?.(e.data); });

  // ---------------------------------------------------------------- what is done to you
  on('player:hurt', (e) => {
    spill();
    const big = e.heavy || (e.dmg || 0) >= 30;
    const burnt = e.fire || (G.boss?.phase >= 2 && /fire|breath|coal|ember|p2_/.test(e.moveId || ''));
    play(burnt ? 'hitPlayerFire' : big ? 'hitPlayerHeavy' : 'hitPlayer');
    play('player.armor', { gain: big ? 1.6 : 1.2 });
    if (e.dead) return;                                    // the last cry has its own sound
    // the weaker you are, the less voice is left
    const left = clamp((e.hp ?? 100) / (G.player?.maxHp || 100));
    voice(big ? 'player.hurt.heavy' : 'player.hurt', { gain: lerp(1.1, 0.85, left), rate: lerp(0.95, 1.02, left) }, big ? 0.8 : 0.45);
  });
  on('player:land', (e) => { if (cues) return; fallDue = 0; play('player.fall', { gain: clamp(e.power ?? 1, 0.5, 1.2), gap: 0.3 }); });
  on('player:death', () => {
    spill(); charge = stop(charge); breathNow = 0;
    if (G.player?.deathKind === 'crush') {                 // flat under him: no time to cry out. It is knocked out of you, and later one breath more
      voice('player.hurt.heavy', { gain: 1.1, rate: 0.84 }, 1.6); lastBreath = G.time + 1.86;
    } else voice('player.death', { gain: 1 }, 3);
    if (!cues) fallDue = G.time + 0.75;
  });
  on('player:exhausted', () => { if (tiredRest > 0) return; tiredRest = 1.8; if (quiet()) voice('player.exhausted', { gain: 0.9 }, 0.8); });
  on('player:struggle', (e) => {
    if (struggleRest > 0) return; struggleRest = 0.11;
    play('player.sack.struggle', { gain: lerp(0.8, 1.15, e.level || 0), rate: lerp(0.95, 1.12, e.level || 0), pan: Math.random() * 0.5 - 0.25 });
  });

  // the heart: the same beat as the red pulse on the screen (fx/screenfx.js) and the rumble
  on('fx:heartbeat', (e) => play(e.beat ? 'player.heart.dub' : 'player.heart.lub', { gain: lerp(0.45, 1.2, clamp(e.strength ?? 0.5)), rate: lerp(0.95, 1.05, clamp(e.strength ?? 0.5)), gap: 0.05 }));

  // ---------------------------------------------------------------- cocoa
  on('player:healstart', () => {                            // the hand goes to the belt at once; the cork comes when he has it
    drinking = true; gulps = 0; play('player.leather', { gain: 1.15, rate: 1.08 }); play('player.cloth', { gain: 0.6, rate: 1.2 }); play('player.armor', { gain: 0.45, rate: 1.1 });
    if (!cues) cocoa = play('player.flask.open');
  });
  on('player:heal', () => { play('player.heal.swell'); if (drinking && !cues) sighAt = G.time + 0.3; });
  on('player:noflask', () => { if (!G.player?.anim?.has?.('healEmpty')) play('player.flask.empty', { gap: 0.3 }); });
  function spill() { // hit with the flask at your lips: it goes into the snow
    if (!drinking) return;
    const lost = gulps < 4; drinking = false; sighAt = 0; cocoa = stop(cocoa, 0.03);
    if (lost) play('player.flask.spill');
  }
  function gulp() { // two in a row, the second a little deeper
    if (!drinking) return;
    cocoa = play('player.flask.gulp', { rate: 1.04 - gulps * 0.05, gap: 0.02 }); play('player.flask.gulp', { rate: 0.99 - gulps * 0.05, delay: 0.115, gap: 0, gain: 0.85 });
    gulps += 2;
  }
  function drink(p) {
    if (!drinking) return;
    if (p.state !== 'heal') { if (++away > 2) { drinking = false; sighAt = 0; cocoa = stop(cocoa, 0.06); } return; }
    away = 0;
    if (cues) return;
    const at = TUNING.player.heal?.at ?? 0.7;
    if (gulps < 3 && p.stateT >= at - 0.2 + gulps * 0.1) gulp();
    if (sighAt && G.time >= sighAt) { sighAt = 0; if (quiet()) voice('player.flask.sigh', { gain: 0.9 }, 0.6); }
  }

  // ---------------------------------------------------------------- every step of the simulation
  function fixed(dt) {
    const p = G.player; if (!p?.pos) return;
    const v = Math.hypot(p.vel?.x || 0, p.vel?.z || 0), alive = p.hp > 0 && p.state !== 'dead';
    tiredRest -= dt; struggleRest -= dt; skidRest -= dt;
    stride(p, v);

    if (p.state !== was) {
      if (p.state === 'charge') { charge = stop(charge); charge = play('chargeRise', { delay: 0.12 }); play('player.cloth', { gain: 0.6, rate: 0.85 }); play('player.leather', { gain: 1 }); }
      else if (was === 'charge' && p.state !== 'attack') charge = stop(charge, 0.06);
      if (p.state === 'knockdown' && was !== 'thrown' && !cues) fallDue = G.time + 0.55;
      if (p.state === 'getup' || p.state === 'rise') play('player.getup', { delay: p.state === 'rise' ? 0.25 : 0.05 });
      was = p.state;
    }
    if (lastBreath && G.time >= lastBreath) { lastBreath = 0; voice('player.breath.out', { gain: 1, rate: 0.76 }, 0.9); }
    if (fallDue && G.time >= fallDue) { fallDue = 0; play('player.fall', { gain: alive ? 1 : 0.8, gap: 0.3 }); }

    // stopping hard, or throwing yourself around, out of a sprint
    const w = p.wish; wishRest = !w || w.mag < 0.15 || (v > 1 && (w.x * p.vel.x + w.z * p.vel.z) / v < -0.3) ? wishRest + dt : 0;
    if (p.state === 'idle' && wasSpeed > 5.6 && wishRest > 0 && wishRest < 0.1 && skidRest <= 0) { skidRest = 0.7; play('player.skid', { gain: clamp(wasSpeed / 7, 0.6, 1) }); }
    wasSpeed += (v - wasSpeed) * Math.min(1, dt * 22);

    if (!cutDone) {
      if (p.state !== 'attack' && p.state !== 'riposte') cutDone = true;                       // rolled or knocked out of it before it began
      else if (p.state === 'attack' && p.move) {
        // while the button is still down a light cut may yet turn into the heavy: wait until it is certain
        const unsure = /^light/.test(p.moveId || '') && G.input?.held?.('attack');
        if (p.moveT >= (p.move.hit0 || 0) - (unsure ? 0.02 : LEAD)) cut(p.moveId, p.moveId === 'heavyRelease' ? p.charge : 0);
      }
    }
    drink(p);

    // speed: wind in the hood and the cape behind you
    const fast = alive && p.sprinting ? clamp((v - 5) / 1.8) : 0;
    rushNow += (fast - rushNow) * Math.min(1, dt * (fast > rushNow ? 4 : 6));
    if (!rush && rushNow > 0.08) rush = G.audio?.loop?.('player.rush', { gain: rushNow }) || null;
    else if (rush && rushNow < 0.02) rush = stop(rush, 0.15);
    else if (rush) rush.set?.({ gain: rushNow, rate: lerp(0.9, 1.08, rushNow) });

    // breath: you hear the chest you see rise and fall (locomotion.js), loud when the stamina is gone
    const g = p.gait?.state, st = p.stamina / (p.maxStamina || 1), life = p.hp / (p.maxHp || 1);
    // when it is over the world falls silent, and what is left is you, getting your breath back
    const after = G.state === 'won' && !G.wonShown ? 0.95 * Math.exp(-(G.stateTime || 0) / 3.4) : 0;
    const want = after > 0.09 && alive ? after : !alive || G.state !== 'fight' || p.state === 'roll' || p.state === 'heal' ? 0 : Math.max(clamp((0.5 - st) / 0.4), life < 0.25 ? 0.5 : 0, (g?.tired || 0) * 0.9);
    breathNow += (want - breathNow) * Math.min(1, dt * (want > breathNow ? 4 : 0.7));
    if (g) {
      const ph = g.breath - Math.floor(g.breath), near = ph - lastPh < 0.5, out = near && lastPh < 0.24 && ph >= 0.24, inn = near && lastPh < 0.76 && ph >= 0.76;
      if ((out || inn) && breathNow > 0.1 && quiet() && G.time - breathedAt > 0.3) {
        breathedAt = G.time;
        play(out ? 'player.breath.out' : 'player.breath.in', { gain: clamp(breathNow, 0.25, 1.1), rate: lerp(0.92, 1.12, breathNow) });
      }
      lastPh = ph;
    }
  }

  function silence(fade = 0.1) {
    throat = stop(throat, fade); cocoa = stop(cocoa, fade); charge = stop(charge, fade); rush = stop(rush, fade);
    breathNow = 0; rushNow = 0; drinking = false; sighAt = 0; fallDue = 0; lastBreath = 0; throatUntil = 0; was = 'idle'; walked = 0.4; lightEffort = 0; lastFoot = -9; alight = false; breathedAt = -9; lastPh = 0; away = 0; cutDone = true; wasSpeed = 0; skidRest = 0; struggleRest = 0; tiredRest = 0;
  }
  return {
    fixed,
    reset: () => silence(0.08),
    state(now) { if (now === 'title' || now === 'won') silence(0.4); },
    get usesOwnSteps() { return !othersStep; },
  };
}
