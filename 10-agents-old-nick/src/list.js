// THE LIST. Saint Nicholas watches how you fight, writes it down, and fights you accordingly.
// Sins change what he does (w(id) = how strongly), virtues are written down too. Break a habit and he strikes the line out.
// What he knows survives your death: the next attempt starts with it.
const KEY = 'oldnick.list.v1';
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const any = (a) => a[(Math.random() * a.length) | 0];

export const SINS = {
  panic:  { title: 'Panic',     text: 'Rolls before there is anything to roll from.', adapt: 'Hold the blow. Let them roll first.', caught: ['Too soon.', 'I had not even started.', 'You rolled. I waited.'], struck: ['You waited for it. Good.', 'Hm. Patience, now.'] },
  greed:  { title: 'Greed',     text: 'Always takes one swing too many.',             adapt: 'Answer the last swing.',              caught: ['One too many.', 'You wanted more.', 'Greedy hands.'],           struck: ['Two cuts, and away. You are learning.', 'Restraint. Well, well.'] },
  heal:   { title: 'Gluttony',  text: 'Drinks in front of me.',                        adapt: 'Strike at the cup.',                  caught: ['Not while I am talking.', 'Spilled it.', 'That was the last of the warmth.'], struck: ['You drink at a distance now. Manners.', 'Clever. Out of my reach.'] },
  left:   { title: 'Habit',     text: 'Always rolls left.',                            adapt: 'Aim left.',                           caught: ['Left. Always left.', 'I knew you would go left.', 'Left again.'],  struck: ['Not left, this time.', 'Hm. You stopped rolling left.'] },
  right:  { title: 'Habit',     text: 'Always rolls right.',                           adapt: 'Aim right.',                          caught: ['Right. Always right.', 'I knew you would go right.', 'Right again.'], struck: ['Not right, this time.', 'Hm. You stopped rolling right.'] },
  back:   { title: 'Habit',     text: 'Always rolls away from me.',                    adapt: 'Reach further.',                      caught: ['Backwards. Always backwards.', 'There is not enough field behind you.', 'My arm is longer than that.'], struck: ['You came forward. Brave.', 'So. You do know the other way.'] },
  coward: { title: 'Cowardice', text: 'Runs from me.',                                 adapt: 'Fetch them.',                         caught: ['There you are.', 'Nobody outruns the sleigh.', 'Were you leaving?'],   struck: ['You stopped running.', 'Good. Stand there.'] },
  behind: { title: 'Sneaking',  text: 'Creeps behind my back.',                        adapt: 'Stamp on it.',                        caught: ['I have eyes behind me, too.', 'I have boots, child.'],     struck: ['Face to face. Better.'] },
  turtle: { title: 'Sloth',     text: 'Hides behind a blade.',                         adapt: 'Open the sack.',                      caught: ['Steel does not stop a sack.', 'Hide in here, then.'],              struck: ['You lowered your guard. Brave.'] },
  sloth:  { title: 'Sloth',     text: 'Stands about and does nothing.',                adapt: 'Give them something to do.',           caught: ['Wake up.', 'Did I bore you?'],                                    struck: ['Awake at last.'] },
  tired:  { title: 'Waste',     text: 'Spends every breath at once.',                  adapt: 'Come when they are out of breath.',    caught: ['Out of breath?', 'You have none left.'],                          struck: ['You kept something back. Good.'] },
  deer:   { title: 'Cruelty',   text: 'Hid behind my dead.',                           adapt: 'No more mercy.',                      caught: ['They were eight.'],                                               struck: [] },
  early:  { title: 'Impatience', text: 'Opens presents early.',                        adapt: 'Give them more to open.',             caught: ['There. Open that one.', 'You wanted presents.', 'And another.'],  struck: [] },
  rude:   { title: 'Rudeness',  text: 'Struck me while I was writing.',                adapt: 'No more waiting.',                    caught: ['That was for my handwriting.'],                                   struck: [] },
};
export const VIRTUES = {
  nerve:    { title: 'Nerve',     text: 'Stood still and turned my blow aside.' },
  grace:    { title: 'Grace',     text: 'Moved at the last moment, not before.' },
  patience: { title: 'Patience',  text: 'Waited for the opening.' },
  returned: { title: 'Thrift',    text: 'Gave a present back.' },
  laugh:    { title: 'Composure', text: 'Did not flinch when I laughed.' },
  dry:      { title: 'Restraint', text: 'Did not touch the cocoa.' },
  learned:  { title: 'Learning',  text: 'Broke a bad habit.' },
  bowed:    { title: 'Respect',   text: 'Stood still while I bowed.' },
  manners:  { title: 'Manners',   text: 'Let an old man finish writing.' },
  again:    { title: 'Courage',   text: 'Came back.' },
};
const SWINGS = /light|heavy|sprint_attack|roll_attack|counter|art/;
// what he says over you: dry, and true. it is also the advice.
const LESSON = {
  sack_slam: ['The sack goes up. It waits. Then it comes down.', 'Up is not the same as now.'], sack_sweep_r: ['Roll into the sack, not away from it.'], sack_sweep_l: ['It always comes back the other way.'],
  sack_spin: ['It comes around twice.'], sack_grab: ['When the bell tolls, be somewhere else.', 'Room for one more.'], stomp: ['Mind the boots.'], backhand: ['One too many.'],
  leap_land: ['When I leave, watch the snow. Not the sky.'], ho_ho_ho: ['Three laughs. Three rolls. Not one before.'], gift: ['A present can be sent back. With a sword.'], coal: ['Coal. What did you expect?'], coal_rain: ['Keep walking when it snows coal.'], fire: ['The fire runs straight. Step aside.'],
  cz_slash_r: ['The second cut follows the first. It always does.'], cz_slash_l: ['The second cut follows the first. It always does.'], cz_overhead: ['Wait for the shoulder, not the staff.'], cz_thrust: ['The point goes straight. You need not.'],
  cz_spin: ['Under it. Not away from it.'], cz_hook: ['The crook finds the ones who keep their distance.'], stampede: ['They run straight. You need not.', 'You were standing on the road.'],
};
const STONE = {
  sack_slam: 'STOOD UNDER|THE SACK', sack_sweep_r: 'STRUCK BY|GENEROSITY', sack_sweep_l: 'FORGOT IT|COMES BACK', sack_spin: 'IT CAME|AROUND', sack_grab: 'ROOM FOR|ONE MORE', stomp: 'UNDER|THE BOOT', backhand: 'ONE SWING|TOO MANY',
  leap_land: 'DID NOT|LOOK UP', ho_ho_ho: 'DIED OF|LAUGHTER', gift: 'OPENED IT|EARLY', coal: 'GOT|COAL', coal_rain: 'GOT|COAL', fire: 'WARM|AT LAST', cz_slash_r: 'CUT FROM|THE LIST', cz_slash_l: 'CUT FROM|THE LIST', cz_overhead: 'CAME TO|THE POINT', cz_thrust: 'GOT|THE POINT',
  cz_spin: 'SPUN|LIKE SUGAR', cz_hook: 'ONE LOST|SHEEP', stampede: 'STOOD ON|THE ROAD',
};
const NUM = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];

export function createList(ctx) { return new List(ctx); }

export class List {
  constructor({ bus, G }) {
    this.bus = bus; this.G = G; this.now = 0;
    this.mem = { deaths: 0, wins: 0, sins: {}, last: null };
    try { const m = JSON.parse(localStorage.getItem(KEY) || 'null'); if (m && m.sins) this.mem = m; } catch (e) { /* private window */ }
    this.newAttempt();
    const on = (n, f) => bus.on(n, f);
    on('p:dodge', (d) => this.onDodge(d || {}));
    on('p:evade', (d) => this.onEvade(d || {}));
    on('p:swing', (d) => { this.lastSwing = this.now; this.idleT = 0; if (d && d.combo >= 3 && d.stamina < 14 && !this.open()) this.score('greed', 0.5, 2); });
    on('p:hurt', (d) => this.onHurt(d || {}));
    on('p:heal', (d) => { this.heals++; const x = (d && d.dist != null) ? d.dist : 5; if (this.open()) return; if (x < 6.5) { this.farDrinks = 0; this.score('heal', x < 4 ? 1 : 0.6, 1); } else if (++this.farDrinks >= 2) this.strike('heal'); });
    on('p:healPunished', () => this.score('heal', 0.5, 1));
    on('p:block', () => { this.blocks = this.recent(this.blocks, 11); if (this.blocks.length >= 4) { this.blocks = []; this.add('turtle'); } });
    on('p:deflect', () => { this.deflects++; if (this.deflects % 3 === 0) this.praise('nerve'); });
    on('p:exhausted', () => this.score('tired', 1, 3));
    on('p:dead', (d) => this.onDead(d || {}));
    on('boss:laughed', () => this.praise('laugh'));
    on('break', (d) => { if (d && d.by === 'player' && /gift|present/.test(d.what || '')) this.score('early', 1, 3); });
    on('list:nice', (d) => this.praise(d.id));
    on('list:sin', (d) => { if (d.id === 'deer') { this.writeT = 0; this.quietT.deer = -99; this.add('deer'); } if (d.id === 'rudebow') { this.writeT = 0; this.quietT.rude = -99; this.add('rude', 'Struck me while I was bowing.'); } });
    on('boss:death', () => { if (this.G.practice) return; this.mem.wins++; this.mem.last = null; this.mem.deaths = 0; for (const k in this.mem.sins) this.mem.sins[k] *= 0.5; this.save(); });
  }
  newAttempt() {
    this.entries = []; this.good = {}; this.marks = {}; this.sides = []; this.dodges = []; this.blocks = []; this.quietT = {}; this.count = {}; this.gone = {};
    this.heals = 0; this.farDrinks = 0; this.deflects = 0; this.perfects = 0; this.calmHits = 0; this.cleanHits = 0; this.cleanDodges = 0; this.lastSwing = -9; this.lastDodge = -9; this.lastHurt = -9; this.met = false; this.farT = 0; this.backT = 0; this.idleT = 0; this.now = 0; this.writeT = 0; this.hurts = 0; this.spoke = 0;
    // he has not forgotten: old sins come back at half strength
    for (const id in this.mem.sins) if (SINS[id] && this.mem.sins[id] >= 0.5) this.count[id] = Math.min(1.5, this.mem.sins[id] * 0.5);
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.mem)); } catch (e) { /* fine */ } }
  forget() { this.mem = { deaths: 0, wins: 0, sins: {}, last: null }; this.save(); this.newAttempt(); }
  get boss() { return this.G && this.G.boss; }
  open() { const b = this.boss; return !b || b.staggered || b.over || b.invuln; }
  recent(a, secs) { a = a.filter((t) => this.now - t < secs); a.push(this.now); return a; }

  // ------------------------------------------------------------------------------------------------ what he sees
  /** called by the boss every frame */
  update(dt, boss) {
    this.now += dt; const p = this.G.player; if (!p || !p.pos || boss.over || boss.state === 'dormant' || boss.state === 'phase') return;
    const d = boss.dist();
    if (!boss.airborne && !boss.staggered) {
      if (d < 6.5) { if (!this.met && [3, 6, 10, 15, 21, 30].includes(this.mem.deaths)) this.praise('again'); this.met = true; }
      const v = p.vel || { x: 0, z: 0 }, away = d > 0.1 ? (v.x * (p.pos.x - boss.pos.x) + v.z * (p.pos.z - boss.pos.z)) / d : 0;
      if (this.met && d > 9.5 && (away > 1 || d > 13)) { this.farT += dt * (away > 1 ? 1.4 : 0.7); if (this.farT > 4) { this.farT = 0; this.add('coward'); } } else { this.farT = Math.max(0, this.farT - dt * 0.6); if (d < 7) { this.nearT = (this.nearT || 0) + dt; if (this.nearT > 26) { this.nearT = 0; this.strike('coward'); } } }
      if (d > 10.5) this.nearT = 0;
      if (d < 4.4 && Math.abs(boss.off()) > 1.9) { this.backT += dt; if (this.backT > 3.2) { this.backT = 0; this.add('behind'); } } else this.backT = Math.max(0, this.backT - dt * 0.35);
      if (d < 7) { this.idleT += dt; if (this.idleT > 15) { this.idleT = 0; this.add('sloth'); } }
    }
    if (boss.writing && this.now > 1) { if (boss.time > boss.writing) { boss.writing = 0; if (d < 4.6 && this.now - this.lastSwing > 1.6 && !this.good.manners) this.praise('manners'); } }
  }
  /** his own sword found him */
  struck(boss, h) {
    if (h.kind === 'gift') return;
    this.idleT = 0; this.cleanHits++;
    if (boss.writing && boss.time < boss.writing) { boss.writing = 0; this.add('rude'); }
    if (boss.recovering && this.now - this.lastHurt > 7 && ++this.calmHits % 8 === 0) this.praise('patience');
    if (this.cleanHits >= 14) { this.cleanHits = 0; this.strike('greed'); }
  }
  onDodge(d) {
    const b = this.boss, side = d.side || 'back'; this.lastDodge = this.now; this.dodges = this.recent(this.dodges, 2.4);
    const danger = !b || b.state === 'attack' || b.airborne || (b.rings && b.rings.length) || (b.shots && b.shots.length) || (b.deer && b.deer.length) || (b.falls && b.falls.length);
    if (this.open()) return;
    if (this.dodges.length >= 4) { this.dodges = [this.now]; this.score('panic', 1.2, 2); } else if (!danger && b.dist() < 8 && this.dodges.length >= 2) this.score('panic', 0.7, 2);
    if (danger) { this.sides.push(side); if (this.sides.length > 9) this.sides.shift(); }
    const h = this.habit();
    const other = h.dir === 'left' ? 'right' : h.dir === 'right' ? 'left' : '';
    if (h.raw >= 0.7 && this.sides.length >= 6 && (this.quietT[h.dir] || -99) < this.now - 20 && !(other && (this.quietT[other] || -99) > this.now - 45)) this.add(h.dir);
    for (const s of ['left', 'right', 'back']) if (this.marks[s] && !this.marks[s].struck && this.sides.length >= 7 && this.sides.slice(-6).filter((x) => x === s).length <= 1) this.strike(s);
  }
  onEvade(d) { this.cleanDodges++; if (d.perfect && ++this.perfects % 3 === 0) this.praise('grace'); if (this.cleanDodges >= 7) { this.cleanDodges = 0; this.strike('panic'); } }
  onHurt(d) {
    this.lastHurt = this.now; this.hurts++; this.cleanDodges = 0;
    if (SWINGS.test(d.state || '')) { this.cleanHits = 0; this.score('greed', 1, 2); }
    const ago = this.now - this.lastDodge; if (ago > 0.4 && ago < 0.95) this.score('panic', 0.8, 2);
  }
  /** a half-formed suspicion; `need` of them make a line on the List */
  score(id, k, need) { const s = this.s = this.s || {}; const o = s[id] || (s[id] = { v: 0, t: 0 }); if (this.now < o.t) o.t = 0; o.v = o.v * Math.exp(-(this.now - o.t) / 25) + k; o.t = this.now; if (o.v >= need - 0.05) { o.v = 0; this.add(id); } }

  // ------------------------------------------------------------------------------------------------ what he writes
  add(id, text) {
    const S = SINS[id]; if (!S || this.open()) return;
    if (this.now < this.writeT || (this.quietT[id] || -99) > this.now - 7) return;                    // one line at a time
    this.writeT = this.now + 5; this.quietT[id] = this.now;
    this.count[id] = (this.count[id] || 0) + 1;
    let m = this.marks[id]; if (!m) { m = this.marks[id] = { id, title: S.title, text: S.text, adapt: S.adapt, count: 0, good: false, naughty: true }; this.entries.push(m); }
    m.count++; m.struck = false; if (text) m.text = text;
    this.bus.emit('list:write', { ...m }); this.bus.emit('list:add', { sin: id, line: S.text, count: m.count, good: false });
  }
  praise(id) {
    const S = VIRTUES[id]; if (!S || !this.boss || this.boss.over) return;
    let m = this.good[id]; if (!m) { m = this.good[id] = { id, title: S.title, text: S.text, adapt: '', count: 0, good: true, naughty: false }; this.entries.push(m); }
    m.count++;
    if (m.count === 1 || m.count % 3 === 0) { this.bus.emit('list:write', { ...m }); this.bus.emit('list:add', { sin: id, line: S.text, count: m.count, good: true }); }
  }
  /** the habit is broken: he crosses the line out, and stops playing to it */
  strike(id) {
    const m = this.marks[id]; const had = this.count[id] || 0; this.count[id] = 0; if (this.mem.sins[id]) this.mem.sins[id] = 0;
    if ((!m || m.struck) && had < 0.4) return;
    if (m) m.struck = true; this.praise('learned');
    this.bus.emit('list:strike', { id, ...(m || {}) });
    const l = SINS[id].struck; if (l.length && this.boss && this.boss.say) this.boss.say('struck_' + id, any(l), 'calm', 1);
  }

  // ------------------------------------------------------------------------------------------------ what the boss asks
  w(id) { const c = this.count[id] || 0; return c <= 0 ? 0 : 1 - Math.pow(0.52, c); }
  habit() {
    const n = this.sides.length, r = { dir: '', w: 0, raw: 0 };
    if (n >= 4) for (const s of ['left', 'right', 'back']) { const k = this.sides.filter((x) => x === s).length / n; if (k > r.raw) { r.raw = k; r.dir = s; } }
    if (r.raw >= 0.5 && n >= 4) r.w = clamp((r.raw - 0.42) / 0.42) * clamp(n / 6);
    if (r.w < 0.12) for (const s of ['left', 'right', 'back']) { const k = this.w(s) * 0.7; if (k > r.w) { r.w = k; r.dir = s; } }      // from last time
    return r;
  }
  /** a blow that was meant for a habit has landed: he may mention it */
  caught(tag, move) {
    if (tag === 'habit') { const h = this.habit(); tag = h.dir || 'left'; }
    const S = SINS[tag]; if (!S || this.w(tag) < 0.2) return null;
    if (this.now < (this.saidT || 0)) return null; this.saidT = this.now + 11; return any(S.caught);
  }
  /** at half health: naughty or nice? */
  judge() {
    let bad = 0, good = 0; for (const k in this.marks) if (!this.marks[k].struck) bad += Math.min(3, this.marks[k].count);
    for (const k in this.good) good += Math.min(3, this.good[k].count) * 1.2;
    if (this.heals === 0) { this.praise('dry'); good += 1.6; } if (this.mem.deaths >= 3 && !this.good.again) good += 1;                 // coming back counts
    if (this.hurts <= 2) good += 1.5; else if (this.hurts > 6) bad += 1;
    const nice = good >= bad; const worst = this.dominant();
    return { nice, score: good - bad, good, bad, line: nice ? any(['Nice. I had to look twice. Here. You have earned it.', 'Nice. ... Drink. You will need it.']) : worst ? 'Naughty. ' + SINS[worst].text : 'Naughty.' };
  }
  /** has he seen something worth a bow? */
  worthy() { let g = 0; for (const k of ['nerve', 'grace', 'laugh', 'returned', 'patience', 'learned']) if (this.good[k]) g += this.good[k].count; return g >= 2 && this.now - this.lastHurt > 5; }
  dominant() { let b = '', v = 0.3; for (const k in this.count) if (this.count[k] > v && SINS[k]) { v = this.count[k]; b = k; } return b; }
  midnight() { return this.mem.deaths > 3 ? any(['Midnight. You have never seen what comes after it.', 'You came back ' + this.times(this.mem.deaths) + ' for this. Then have it.']) : 'It is midnight.'; }
  times(n) { return n === 1 ? 'once' : n === 2 ? 'twice' : (NUM[n] || String(n)) + ' times'; }

  // ------------------------------------------------------------------------------------------------ what he remembers
  onDead(d) {
    const b = this.boss, move = d.move || ''; this.mem.deaths++;
    for (const k in this.count) this.mem.sins[k] = Math.min(4, this.count[k]); for (const k in this.marks) if (this.marks[k].struck) this.mem.sins[k] = 0;
    const same = this.mem.last && this.mem.last.move === move ? (this.mem.last.same || 1) + 1 : 1;
    this.mem.last = { move, same, secs: this.now, phase: b ? b.phase : 1, left: b ? b.hp / b.hpMax : 1, worst: this.dominant(), healed: this.now - this.lastHurt };
    this.death = { move, same, worst: this.dominant() }; this.save();
  }
  greeting() {
    const m = this.mem, l = m.last, n = m.deaths;
    if (!l) return m.wins ? 'You again. I thought we had settled this.' : 'So late in the year. So far from home. Let me see what is written of you.';
    if (l.same >= 2 && l.move) return any([({ sack_grab: 'The same sack.', leap_land: 'The same shadow.', gift: 'The same present.', ho_ho_ho: 'The same joke.', stampede: 'The same road.' }[l.move] || 'The same blow.') + ' ' + (l.same === 2 ? 'Twice.' : (NUM[l.same] ? NUM[l.same][0].toUpperCase() + NUM[l.same].slice(1) : l.same) + ' times.')]);
    if (l.left < 0.12) return any(['So close to midnight. Again, then.', 'You nearly had me. Nearly is on the List too.']);
    if (l.secs < 18) return any(['That was brief.', 'The snow had not even covered you.']);
    const s = { left: 'Again. To the left, I suppose.', right: 'Again. To the right, I suppose.', back: 'Again. Backwards, I suppose.', greed: 'Again. Count your swings this time.', heal: 'Again. Leave the cocoa in your pocket.', panic: 'Again. Breathe, before you roll.', coward: 'Again. Will you stay, this time?', turtle: 'Again. Still hiding behind that sword?' }[l.worst];
    if (s && Math.random() < 0.75) return s;
    if (n >= 5 && n <= 20 && Math.random() < 0.4) return 'That makes ' + NUM[n] + '.';
    return any(['Once more, then.', 'You again.', 'Up. It is a long night.', 'I kept your place on the List.']);
  }
  /** one line under NAUGHTY: what killed you, and what to do about it */
  verdict() {
    const d = this.death || { move: '', worst: '' };
    if (d.worst && this.w(d.worst) > 0.55 && Math.random() < 0.45) return { left: 'You rolled left. You always roll left.', right: 'You rolled right. You always roll right.', back: 'Behind you there is only more snow.', greed: 'One more swing. It is always one more.', heal: 'Cocoa will not save you from me. Distance might.', panic: 'You roll when you are afraid. Roll when I swing.', coward: 'The field is round. So is the world. I cross it in a night.', turtle: 'A blade held still is only a railing.', tired: 'You were out of breath before I was.', behind: 'I have eyes behind me, too.' }[d.worst] || any(LESSON[d.move] || ['Go to bed.']);
    return any(LESSON[d.move] || ['Go to bed.']);
  }
  epitaph(move) {
    const w = this.dominant();
    if (w && this.w(w) > 0.6 && Math.random() < 0.5) { const s = { left: 'ROLLED LEFT.|AGAIN.', right: 'ROLLED RIGHT.|AGAIN.', back: 'WENT|BACKWARDS', greed: 'ONE SWING|TOO MANY', heal: 'DIED|THIRSTY', panic: 'ROLLED|EARLY', coward: 'RAN|IN A CIRCLE', tired: 'OUT OF|BREATH' }[w]; if (s) return s; }
    return STONE[move] || 'HERE LIES|A CHILD';
  }
  /** what he says when he is beaten. the count of your deaths is the best thing on the List */
  lastWords() {
    if (this.G.practice) return 'Practice. ... Still nice. A little.';
    const n = this.mem.deaths; if (n >= 2) return 'You came back ' + this.times(n) + '. ... Nice. I will write it down.';
    return n === 1 ? 'You came back. ... Nice. I will write it down.' : 'On the first try. ... Nice. Nobody will believe it.';
  }
  /** worst first, then the good */
  report() { return this.entries.slice().sort((a, b) => (a.good - b.good) || (b.count - a.count)).map((e) => ({ ...e })); }
}
