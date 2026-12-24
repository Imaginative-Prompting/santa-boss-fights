// THE LONGEST NIGHT - every word in the game.
//
// The Saint is never funny on purpose. He is old, courteous, tired and exact. He says "child". He has all night.
//
//   line(key, ctx)      something he says        -> { key, text, voice, mood, dur } | null   (hand it to bus 'boss:say')
//   entry(key, ctx)     what the quill writes    -> "Ran again."
//   amend(key)          the note beside a line he has struck out -> "stayed."
//   epitaph(ctx)        the death screen         -> { title, cause, hint, quote, retry }
//   verdict(ctx)        the victory screen       -> { title, line, last, rows }
//   scene(key, ctx)     lines for the cinematics -> [{ text, voice, dur }]
//
// ctx is whatever you know: { n: how often, dir: 'left'|'right'|'back', phase, before: habit he knows from an earlier life,
// attempt, moveId, ... }. Everything is optional. Keys of habits are those of src/boss/list.js.

const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** 3 -> "three", 42 -> "forty-two", 120 -> "120" */
export function number(n) {
  n = Math.round(Number(n) || 0);
  if (n < 0 || n > 99) return String(n);
  if (n <= 20) return WORDS[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? '-' + WORDS[n % 10] : '');
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** "3" -> "three times", "1" -> "once" */
export const times = (n) => (n <= 1 ? 'once' : n === 2 ? 'twice' : number(n) + ' times');

function fill(text, ctx = {}) {
  const dir = ctx.dir || 'left';
  const n = ctx.n ?? 1;
  return text
    .replace(/\{n\}/g, number(n)).replace(/\{N\}/g, cap(number(n)))
    .replace(/\{times\}/g, times(n)).replace(/\{Times\}/g, cap(times(n)))
    .replace(/\{rest\}/g, ctx.rest || '').replace(/\{what\}/g, ctx.what || '').replace(/\{dir\}/g, dir).replace(/\{Dir\}/g, cap(dir));
}

// ---- who he is ------------------------------------------------------------------------------------------------------

export const TITLE = 'The Longest Night';
export const TAGLINE = 'One name left to read.';

/** The name card, by phase. */
export const NAMES = {
  1: { name: 'Saint Nicholas', epithet: 'He Who Keeps the List' },
  2: { name: 'Nicholas', epithet: 'Who Ate the Coal' },
};

// ---- the two letters ------------------------------------------------------------------------------------------------

/** The child's letter the knight carries. */
export const WREN = {
  open: 'Dear Saint Nicholas,',
  body: [
    'It has been night for forty days.',
    'Father says you will not let the sun up until every name on your list is read.',
    'You took the miller, and his dog. You took Anna, who only lied once.',
    'There is one name left. The one who brings you this letter believes that it is theirs.',
    'I do not want a present this year.',
    'I want it to be morning.',
  ],
  close: 'Wren, aged seven',
};

/**
 * His letter to you, behind the wax seal of the loading screen.
 * o: { waited: seconds you looked at the seal, visits, deaths, wins, worst: habit key, date, pad }
 * -> { to, lines: [paragraphs, ~struck out in red~], sign }
 */
export function LETTER(o = {}) {
  const w = Math.max(0, o.waited ?? 2), sec = Math.round(w);
  const after = sec < 1 ? 'at once' : `after ${number(sec)} second${sec === 1 ? '' : 's'}`;
  const seal = w < 1 ? `You broke my seal ${after}. Greedy. I wrote that down.`
    : w < 4 ? `You broke my seal ${after}. ~Greedy.~ Hasty. I wrote that down.`
      : w < 12 ? `You looked at my seal for ${number(sec)} seconds. Careful. I wrote that down.`
        : `You looked at my seal for ${number(sec)} seconds. ~Afraid.~ Patient. I wrote that down.`;
  const deaths = o.deaths || 0;
  if (o.wins > 0) {
    return { to: 'To the one who read it for me,', lines: ['It was morning. I saw it.', 'Why would you open this again?'], sign: 'N.' };
  }
  if (deaths > 0) {
    const HABIT = {
      panicroll: 'Wait for me to swing, this time.', healface: 'Bring the cup. Do not drink it in front of me.', backhug: 'Stand where I can see you.',
      runaway: 'Do not run, this time.', greed: 'One swing fewer, child.', rollleft: 'I know that you go left. Come anyway.', rollright: 'I know that you go right. Come anyway.',
      rollback: 'Come towards me, this time.', turtle: 'Leave the door open, this time.', guess: 'Listen for the bell.', treachery: 'I have not forgotten the cup.',
    };
    const first = deaths >= 20 ? `${cap(number(deaths))} nights. ~Naughty.~ I do not know the word for you.`
      : deaths >= 5 ? `You have lain down in my snow ${times(deaths)}. I kept your place.`
        : `You lay down in my snow ${times(deaths)}. ~Stay there.~ Get up.`;
    return { to: 'To the last name on my list,', lines: [first, HABIT[o.worst] || 'The night is still here. So am I.'], sign: 'N.' };
  }
  if (o.visits > 0) {
    return { to: 'To the last name on my list,', lines: ['You opened this before, and went away again.', '~Coward.~ I am sure there was a reason. The door is still open.'], sign: 'N.' };
  }
  return {
    to: 'To the last name on my list,',
    lines: [
      seal,
      'It has been night for forty days. It will be night until every name is read. One is left.',
      'A child has asked me for the morning. It is the only thing I cannot give her. Come.',
    ],
    sign: 'N.',
  };
}

/** The morning after. Victory screen. */
export const REPLY = {
  open: 'Dear Saint Nicholas,',
  body: [
    'It was morning today.',
    'Everybody stood in the street and looked at it.',
    'Anna came home. She says you carried them all, the whole way, and never once put the sack down.',
    'We did not know that you were tired.',
    'There is a cup on the step for you. It is still warm.',
  ],
  close: 'Wren, aged seven',
};

// ---- what he says ---------------------------------------------------------------------------------------------------
// Habits have tiers: [first time, again, and again]. `before` = he knows it from an earlier life. `fire` = phase 2.

const SAY = {
  // -- naughty
  panicroll: {
    voice: 'calm',
    tiers: [
      ['I had not swung yet.', 'You flinch before the blow.', 'That was only the wind, child.'],
      ['Still rolling. I can wait.', 'Tire yourself out. I am in no hurry.', 'Down again. I had not moved.'],
      ['I have waited seventeen hundred years. Roll.', 'I will swing when you have finished.'],
    ],
    before: ['You rolled at shadows last time, too.', 'This time, wait until I swing.'],
    fire: ['Hold still.', 'Roll, then. The snow is burning.'],
  },
  healface: {
    voice: 'stern',
    tiers: [
      ['Put it down. I am not finished.', 'You drink in front of me.', 'Is it warm?'],
      ['Again with the cup.', 'I count the swallows.', 'You might have asked.'],
      ['Thirsty. Always thirsty.', 'There is no bottom to you.'],
    ],
    before: ['Leave the cup alone this time.', 'The cup did not save you last time.'],
    fire: ['Let me warm that for you.', 'Drink. It will boil.'],
  },
  backhug: {
    voice: 'calm',
    tiers: [
      ['Come out from behind my coat.', 'You want to read it? Then read.', 'Children hide there. It has never helped.'],
      ['Still behind me.', 'Do you think I have never been followed?'],
      ['Look at me when I read to you.', 'Then I will read to the wall behind me.'],
    ],
    before: ['Stay where I can see you, this time.', 'Behind me again. As before.'],
    fire: ['It burns back there, too.', 'Turn around. No. I will.'],
  },
  runaway: {
    voice: 'calm',
    tiers: [
      ['I reach every house on earth tonight. Run.', 'Where will you go? It is night everywhere.'],
      ['I have never missed a house.', 'Run, then. I know all the roads.'],
      ['They all run. I always arrive.', 'Every step you take, you must walk back.'],
    ],
    before: ['Do not run this time.', 'You ran before. I remember how far you got.'],
    fire: ['Run. See how dark it is out there.', 'You cannot outrun a night.'],
  },
  greed: {
    voice: 'stern',
    tiers: [
      ['One more. It is always one more.', 'You had enough, and took again.', 'Hands off.'],
      ['Greedy.', 'And another. And another.', 'Nobody offered you that one.'],
      ['I keep a sack for hands like yours.', 'You will never be full.'],
    ],
    before: ['One swing. Then stop. Try it.', 'You wanted one more, last time.'],
    fire: ['Burn your hands, then.', 'Take it. Take all of it.'],
  },
  rollleft: {
    voice: 'calm', dir: 'left',
    tiers: [
      ['Left. I thought so.', 'You favour the left.'],
      ['Left again.', 'And left.'],
      ['Left, left, left. It is written down.', 'I could set a clock by your left.'],
    ],
    before: ['Will it be left again?', 'Still left.'],
    fire: ['Left.', 'Left again. Good.'],
  },
  rollright: {
    voice: 'calm', dir: 'right',
    tiers: [
      ['Right. I thought so.', 'You favour the right.'],
      ['Right again.', 'And right.'],
      ['Right, right, right. It is written down.', 'I could set a clock by your right.'],
    ],
    before: ['Will it be right again?', 'Still right.'],
    fire: ['Right.', 'Right again. Good.'],
  },
  rollback: {
    voice: 'calm', dir: 'back',
    tiers: [
      ['You step away. It is a long staff, child.', 'Back. They all go back.'],
      ['Back again. There is less room each time.', 'You are leaving me a little at a time.'],
      ['There is a wall behind you. There always is.'],
    ],
    before: ['Come towards me this time.', 'Backwards, all the way to the grave.'],
    fire: ['Back is where the fire goes.', 'Come here.'],
  },
  turtle: {
    voice: 'stern',
    tiers: [
      ['That is a sword, not a door.', 'Come out from there.'],
      ['No door has ever kept me out.', 'I can wait on the step all night.'],
      ['I do not need the door.', 'Then I will come in by another way.'],
    ],
    before: ['Behind the sword again.', 'You closed the door on me last time, too.'],
    fire: ['Doors burn.', 'I will knock once.'],
  },
  guess: {
    voice: 'calm',
    tiers: [
      ['You are guessing.', 'That was not skill. That was noise.'],
      ['Guess again.', 'Wait for the bell.'],
      ['Even a stopped clock, child.'],
    ],
    fire: ['Wrong.', 'Guess.'],
  },

  // -- nice
  perfectdodge: {
    voice: 'warm',
    tiers: [
      ['Good. You looked first.', 'There. You waited for it.'],
      ['You are listening.', 'Again. Show me.'],
      ['I could have used you in the workshop.', 'I would have liked to teach you.'],
    ],
    fire: ['Yes. Look at it.', 'Good eyes.'],
  },
  deflect: {
    voice: 'warm',
    tiers: [
      ['You have a steady hand.', 'Hm. Firm.'],
      ['My staff will remember that.', 'You do not give.'],
      ['Few have stood where you stand.', 'Iron, and you hold it off with a kitchen blade.'],
    ],
    fire: ['Harder.', 'You are still standing there.'],
  },
  patience: {
    voice: 'warm',
    tiers: [
      ['You took one. Only one.', 'You waited your turn.'],
      ['Good manners. How strange, out here.', 'You leave when you have had enough. Good.'],
      ['If they had all been like you.'],
    ],
    fire: ['Still so patient.', 'You wait. Even now.'],
  },
  nohit: {
    voice: 'warm',
    tiers: [
      ['Not a mark on you.', 'Hold still. Let me find something to write.'],
      ['Your page is very clean.', 'Still nothing.'],
      ['I am running out of ways to be disappointed.'],
    ],
    fire: ['Not even singed.', 'Clean. Still clean.'],
  },

  // -- he strikes a habit out
  strike: { voice: 'warm', tiers: [['You listened. I will strike it out.', 'You stopped. They never stop.', 'That one I take back.']], fire: ['…better.', 'That one… I take back.'] },
  strike_panicroll: { voice: 'warm', tiers: [['You held still. Good.']] },
  strike_healface: { voice: 'warm', tiers: [['You waited to drink. Thank you.']] },
  strike_backhug: { voice: 'warm', tiers: [['There is your face.']] },
  strike_runaway: { voice: 'warm', tiers: [['You stayed. I will strike it out.']] },
  strike_greed: { voice: 'warm', tiers: [['You put your hand back. Good.']] },
  strike_rollleft: { voice: 'warm', tiers: [['The other way, at last.']] },
  strike_rollright: { voice: 'warm', tiers: [['The other way, at last.']] },
  strike_rollback: { voice: 'warm', tiers: [['Towards me. That took courage.']] },
  strike_turtle: { voice: 'warm', tiers: [['You came out. Good.']] },

  // -- small things he does not let pass
  firstBlood: { voice: 'calm', tiers: [['This is why I wear red.']] },
  interrupted: { voice: 'stern', tiers: [['You would not hear it. I will write that down.', 'It is rude to interrupt.']] },
  interrupted_again: { voice: 'calm', tiers: [['You have heard it before. So have I.', 'You know this part. So do I.']] },
  listened: { voice: 'warm', tiers: [['You let me finish. Thank you.']] },
  paused: { voice: 'stern', tiers: [['You left the table.', 'Back? Good. Where was I.'], ['You did not ask to leave.', 'I waited.']] },
  waiting: { voice: 'calm', tiers: [['Take your time. It is a long night.', 'Come closer. I read quietly.']] },
  giftBroken: {
    voice: 'stern',
    tiers: [['That was for someone.', 'That was not yours to open.'], ['Those were for tomorrow.', 'And that one was for Anna.'], ['There will be nothing left to give.']],
  },
  sackTorn: { voice: 'stern', tiers: [['Those were for the good children.'], ['Look what you have done. Look.']], fire: ['THOSE WERE FOR THEM.'] },
  sackFree: { voice: 'stern', tiers: [['Mine.', 'You do not touch this.']] },
  mugTaken: { voice: 'calm', tiers: [['…keep the cup.']] },
  exhausted: { voice: 'calm', tiers: [['Out of breath.', 'Rest, then. I will come to you.']] },
  noFlask: { voice: 'warm', tiers: [['You have not touched your cocoa.']] },
  brave: { voice: 'warm', tiers: [['You do not step back. The others did.']] },
  comeback: { voice: 'calm', tiers: [['You ought to be lying down.', 'Why are you still standing?']] },
  reclaim: { voice: 'calm', tiers: [['Yes. That was you.', 'You broke yourself out. How odd.']] },
  stain: { voice: 'calm', tiers: [['I did not touch it. It was yours.', 'You left that here. Take it.'], ['There is a small heap of your things by now.']] },
  frozenSelf: { voice: 'calm', tiers: [['I kept you. Just there.']] },

  elvesBrave: { voice: 'calm', tiers: [['My own workers hold lights for you.'], ['Even they want it to be morning.']], fire: ['Look at them. Holding lights for you.'] },
  returned: { voice: 'calm', tiers: [['Nobody has ever given one back.', 'You… gave it back.'], ['Again? Keep it.', 'You do not want it?']] },
  column: { voice: 'calm', tiers: [['My own hall.', 'You dropped my house on me.'], ['Another one. They took a year to carve.']], fire: ['Let it all come down.'] },
  ownHall: { voice: 'calm', tiers: [['My own hall.', 'You dropped my house on me.'], ['Another one. They took a year to carve.']], fire: ['Let it all come down.'] },
  leaving: {
    voice: 'calm',
    tiers: [['That is my door, child. Not yours.'], ['Still my door.'], ['Nobody ever left by it. Only I did.']],
    fire: ['The fire is lit. Go on. Leave.'],
  },
  seam: { voice: 'calm', tiers: [['That seam held. Until you.', 'You remember where you cut me.']] },
  beardCut: { voice: 'calm', tiers: [['That took nine hundred winters to grow.'], ['There is not much of it left.']] },
  sackEmpty: { voice: 'frail', tiers: [['It has never been empty.']] },
  hookLost: { voice: 'calm', tiers: [['Nobody pulls back.', 'You pulled. You.']], fire: ['You pull like the dead.'] },
  brokeCrook: { voice: 'frail', tiers: [['I carried that to bring the lost ones home.'], ['Break it, then. There is one left to bring home.']], fire: ['It melts. It mends. Watch.'] },
  tookHat: { voice: 'calm', tiers: [['My hat.'], ['My hat. Again.']] },
  kickedHat: { voice: 'stern', tiers: [['That was a gift.', 'Somebody knitted that.']] },
  retry_hat: { voice: 'calm', tiers: [['I have sewn it on.', 'I have sewn it on. Twice.']] },
  frozen: { voice: 'calm', tiers: [['Yes. That was you.', 'I had kept that one.']] },
  frozen_heal: { voice: 'calm', tiers: [['That was you, drinking.']] },
  frozen_attack: { voice: 'calm', tiers: [['That was you. One swing too many.']] },
  frozen_roll: { voice: 'calm', tiers: [['That was you, rolling.']] },
  salute: { voice: 'warm', tiers: [['Good evening, child.', 'Somebody raised you well.'], ['Good evening. Again.', 'Every night you greet me. Nobody else does.']] },
  saluteBetrayed: { voice: 'stern', tiers: [['I had bowed to you.'], ['I will not bow to you again.']] },
  songStart: { voice: 'frail', tiers: [['That tune. Do not finish it.']] },
  songEnd: { voice: 'frail', tiers: [['My mother sang that. You played it with a sword.']] },
  hearth: { voice: 'fire', tiers: [['They always left a fire burning for me.']] },
  resume: { voice: 'calm', tiers: [['As I was saying. {rest}'], ['I will finish my sentences. {rest}']] },
  neverMind: { voice: 'calm', tiers: [['Never mind.', 'No. It is gone.']] },
  burntOut: { voice: 'calm', tiers: [['There is snow everywhere, child.'], ['Lie down in it. It puts you out.']] },
  fireOut: { voice: 'warm', tiers: [['You used the snow. Good.'], ['Clever. Again.']] },
  pond: { voice: 'frail', tiers: [['Children. Let go.'], ['All of you. Let go.', 'Not now. Not now, children.']], fire: ['LET GO.'] },
  elvesGift: { voice: 'calm', tiers: [['One of mine threw that. I saw which.']], fire: ['They are throwing you things now.'] },
  giftRally: { voice: 'stern', tiers: [['No. You.', 'It is yours.', 'Take it.']] },
  silenced: { voice: 'frail', tiers: [['I was singing.']] },
  starReturned: { voice: 'calm', tiers: [['That was the star from my tree.']] },
  giftNice: { voice: 'warm', tiers: [['That one was yours.', 'I had almost forgotten to give you that.'], ['And that one. Yes.']] },
  bell: { voice: 'frail', tiers: [['That bell is for the morning.', 'Is it … no. Not yet.']], fire: ['It is NOT morning.'] },
  tine: { voice: 'calm', tiers: [['Take it. It was heavy.'], ['I will not need it in the morning.'], ['Take them all.']] },
  lastLight: { voice: 'frail', tiers: [['One light left. Then it is morning.']] },
  clash: { voice: 'calm', tiers: [['Iron on iron. I had missed the sound.', 'You struck my staff. With that.', 'Hm. Strong.']] },

  grab: { voice: 'calm', tiers: [['In you go.', 'There is always room.', 'Mind the others.'], ['Back in.', 'They have missed you in there.']] },
  grabEscape: { voice: 'stern', tiers: [['Nobody gets out.', 'Quick little hands.']] },

  playerLow: { voice: 'calm', tiers: [['Nearly bedtime.', 'You are very tired now.', 'Shh. Nearly read.']], fire: ['Lie down in the ash.', 'Nearly.'] },
  bossLow: { voice: 'frail', tiers: [['It is late.', 'My hands are cold.', 'Not yet. Not yet.']] },

  stagger: { voice: 'calm', tiers: [['Go on, then.', 'Old knees.', 'Well struck.'], ['Again on my knees.', 'You are not tired of this?']], fire: ['Go on. Put it out.', 'Quickly.'] },
  riposte: { voice: 'calm', tiers: [['That went in.', 'Ah. Deep.']] },

  // -- when you come back
  retry_2: { voice: 'calm', tiers: [['Again, then.']] },
  retry_3: { voice: 'calm', tiers: [['You came back. I wrote that down.']] },
  retry_4: { voice: 'calm', tiers: [['My elves have mended the coat. It took all night.']] },
  retry_5: { voice: 'calm', tiers: [['I have turned the page for you.']] },
  retry_6: { voice: 'calm', tiers: [['Who keeps sending you?']] },
  retry_7: { voice: 'calm', tiers: [['They sewed me up with your name. It holds well.']] },
  retry_8: { voice: 'calm', tiers: [['I will need more ink.']] },
  retry_10: { voice: 'calm', tiers: [['Ten. I have never given anyone ten.']] },
  retry_12: { voice: 'calm', tiers: [['You could sleep. No one would blame you.']] },
  retry_15: { voice: 'warm', tiers: [['Does anyone know where you are, child?']] },
  retry_20: { voice: 'warm', tiers: [['Twenty. I looked for your name again. It is not where I thought.']] },
  retry_25: { voice: 'warm', tiers: [['I have begun to look forward to you.']] },
  retry_30: { voice: 'frail', tiers: [['Do not stop now. Please.']] },
  retry: { voice: 'calm', tiers: [['Again.', 'There you are.', 'Up already?', 'The night is still here. So are you.', 'Where were we.']] },
  retry_quick: { voice: 'calm', tiers: [['That was quick. Again.', 'You had barely come in.']] },
  retry_close: { voice: 'frail', tiers: [['That was close. I felt the morning.', 'I saw the sun, for a moment. Did you?']] },
  retry_phase2: { voice: 'calm', tiers: [['You have seen the coal. And you came back.']] },
  retry_grab: { voice: 'calm', tiers: [['How was the sack?']] },
  retry_sleigh: { voice: 'calm', tiers: [['The reindeer asked after you.']] },
  retry_won: { voice: 'warm', tiers: [['It was morning. Why would you come back?', 'You know how it ends. Good. So do I.']] },
  // hours of the player's own clock
  hour_late: { voice: 'calm', tiers: [['It is late where you are. You should be asleep.']] },
  hour_eve: { voice: 'warm', tiers: [['Tonight, of all nights. You came tonight.']] },
  hour_day: { voice: 'warm', tiers: [['You came tonight. On this night. I will remember that.']] },

  // -- the first meeting
  intro_1: { voice: 'calm', tiers: [['Another letter.', 'You have brought me a letter. They always do.']] },
  // he sits there writing when you come in. If you have been here before, it is about you
  intro_writing: { voice: 'calm', tiers: [['One moment. I am still writing down {what}.']] },
  intro_again: { voice: 'calm', tiers: [['You were here before. I kept your page.', 'You again. The ink is still wet.', 'You know the way by now.']] },
  intro_close: { voice: 'calm', tiers: [['You were close, the last time. I have not put the quill down since.']] },
  intro_won: { voice: 'calm', tiers: [['It was morning. And you came back.']] },
  intro_2: { voice: 'calm', tiers: [['One name left. Stand still. I will read it to you.']] },

  // -- the coal (phase 2). A says for what; B is the truth
  coal: { voice: 'stern', tiers: [['This one was yours.']] },
  coal_panicroll: { voice: 'stern', tiers: [['Yours. For flinching.']] },
  coal_healface: { voice: 'stern', tiers: [['Yours. For the cup.']] },
  coal_backhug: { voice: 'stern', tiers: [['Yours. For hiding.']] },
  coal_runaway: { voice: 'stern', tiers: [['Yours. For running.']] },
  coal_greed: { voice: 'stern', tiers: [['Yours. For always one more.']] },
  coal_rollleft: { voice: 'stern', tiers: [['Yours. For left, and left.']] },
  coal_rollright: { voice: 'stern', tiers: [['Yours. For right, and right.']] },
  coal_rollback: { voice: 'stern', tiers: [['Yours. For backing away.']] },
  coal_turtle: { voice: 'stern', tiers: [['Yours. For closing the door.']] },
  coal_clean: { voice: 'calm', tiers: [['None for you. Then it is mine.']] },
  coal_truth: { voice: 'calm', tiers: [['I never gave it to them.']] },
  coal_ate: { voice: 'fire', tiers: [['I ate it.']] },
  coal_again: { voice: 'calm', tiers: [['You know what comes now.', 'Coal again.', 'One more piece. For you.']] },

  p2_reach: { voice: 'stern', tiers: [['This one is yours.']] },
  p2_coal: { voice: 'calm', tiers: [['I never gave one child coal.']] },
  p2_look: { voice: 'fire', tiers: [['One name left.']] },
  p2_look_short: { voice: 'fire', tiers: [['You know this part.', 'Again.', 'One name left.', 'Still hungry.']] },

  // -- the cup you leave out for him (src/boss/offering.js)
  seesCup: { voice: 'frail', tiers: [['… Is that for me?']] },
  drinks: { voice: 'frail', tiers: [['Seventeen hundred years. Not one cup.']] },
  thanks: { voice: 'warm', tiers: [['That was kind. I will remember it. Once.']] },
  betrayed: { voice: 'frail', tiers: [['… I was drinking.']] },
  mercy_cup: { voice: 'warm', tiers: [['For the cocoa.']] },
  cupP2: { voice: 'frail', tiers: [['… Oh. It is gone.']] },
  cupRefused: { voice: 'stern', tiers: [['No. Not from you.']] },

  // -- you are dead
  dead: { voice: 'calm', tiers: [['The night goes on.', 'Shh. All read.', 'That is enough, now.', 'I will write it neatly.', 'Sleep. It is still dark.']], fire: ['Ash.', 'The night goes on.', 'You were warm. For a moment.'] },
  dead_close: { voice: 'frail', tiers: [['So close. I had closed my eyes for it.', 'I thought it was morning.']] },
  // the death shots of src/cine/death.js
  dead_cup: { voice: 'calm', tiers: [['It went cold.', 'You should have waited to drink.']] },
  dead_sword: { voice: 'calm', tiers: [['One more, you thought.']] },
  dead_back: { voice: 'calm', tiers: [['You never saw it. You were leaving.']] },
  dead_crush: { voice: 'calm', tiers: [['There. Like a letter under a stone.']] },
  dead_launch: { voice: 'calm', tiers: [['Off the page.']] },
  dead_blast: { voice: 'calm', tiers: [['You opened it.']] },
  dead_sack: { voice: 'calm', tiers: [['Hush in there.', 'It is a long way. Sleep.']] },
  dead_burn: { voice: 'fire', tiers: [['It was meant to keep you warm.']] },
  dead_fair: { voice: 'calm', tiers: [['You did nothing wrong. It is only late.']] },
  dead_sleigh: { voice: 'calm', tiers: [['They do not stop. They have a whole world to do.']] },
  dead_chimney: { voice: 'calm', tiers: [['I have always come from above.']] },

  // -- his last words: the first depends on how you fought, the rest are for everyone
  last: { voice: 'frail', tiers: [['That is all of them. But one.']] },
  last_perfectdodge: { voice: 'frail', tiers: [['You looked at me. Every time.']] },
  last_deflect: { voice: 'frail', tiers: [['You stood where nobody stands.']] },
  last_patience: { voice: 'frail', tiers: [['You waited your turn. All night.']] },
  last_nohit: { voice: 'frail', tiers: [['Not a scratch. I did look.']] },
  last_strike: { voice: 'frail', tiers: [['I told you. And you listened.']] },
  last_cameBack: { voice: 'frail', tiers: [['You kept coming back.']] },
  last_panicroll: { voice: 'frail', tiers: [['All that rolling. You stayed.']] },
  last_healface: { voice: 'frail', tiers: [['Was it good? The cocoa?']] },
  last_backhug: { voice: 'frail', tiers: [['Come round. Let me see your face.']] },
  last_runaway: { voice: 'frail', tiers: [['You ran. And then you did not.']] },
  last_greed: { voice: 'frail', tiers: [['One more. You were right.']] },
  last_rollleft: { voice: 'frail', tiers: [['Always left. And I missed.']] },
  last_rollright: { voice: 'frail', tiers: [['Always right. And I missed.']] },
  last_rollback: { voice: 'frail', tiers: [['You came closer. In the end.']] },
  last_turtle: { voice: 'frail', tiers: [['You opened the door.']] },
  last_offering: { voice: 'frail', tiers: [['It was good. The cocoa.']] },
  last_treachery: { voice: 'frail', tiers: [['I never finished the cup.']] },
  last_gift: { voice: 'frail', tiers: [['I had this with me. All night.']] },
  last_name: { voice: 'frail', tiers: [['The last name is mine.']] },

  // -- practice
  practice: { voice: 'warm', tiers: [['You are only dreaming. Show me.', 'Tonight nobody is read. Go on.']] },
  mercy: { voice: 'warm', tiers: [['Up. That one does not count.', 'You would have died. Again.', 'Once more, slowly.']] },
};

/** My moods -> the voices of src/audio/voice.js. */
const VOICE = { calm: 'saint', warm: 'saint', stern: 'stern', fire: 'fire', frail: 'frail' };

const lastUsed = new Map(); // pool -> indices already used, so that he does not repeat himself

function choose(id, pool) {
  if (pool.length === 1) return pool[0];
  let used = lastUsed.get(id);
  if (!used) lastUsed.set(id, (used = []));
  if (used.length >= pool.length) used.splice(0, used.length - 1);
  const free = pool.map((_, i) => i).filter((i) => !used.includes(i));
  // First time round he says the first (best) one, after that any that is left.
  const i = used.length === 0 && !used.seen ? free[0] : free[Math.floor(Math.random() * free.length)];
  used.seen = true;
  used.push(i);
  return pool[i];
}

/** How long a line stays up: long enough to be read without looking for it. */
export function readTime(text) {
  return Math.min(5, Math.max(1.7, 1.05 + text.split(/\s+/).length * 0.27 + text.length * 0.012));
}

function make(key, ctx = {}) {
  const e = SAY[key];
  if (!e) return null;
  const n = ctx.n ?? 1;
  let pool, id;
  const fire = ctx.phase === 2 && e.fire;
  if (ctx.before && e.before) { pool = e.before; id = key + ':before'; }
  else if (fire) { pool = e.fire; id = key + ':fire'; }
  else {
    const tier = Math.min(e.tiers.length - 1, n <= 1 ? 0 : n <= 3 ? 1 : 2);
    pool = e.tiers[tier]; id = key + ':' + tier;
  }
  const text = fill(choose(id, pool), { dir: e.dir, ...ctx });
  const mood = fire && e.voice !== 'frail' && e.voice !== 'warm' ? 'fire' : e.voice;
  const voice = ctx.phase === 2 && mood === 'calm' ? 'fire' : VOICE[mood] || 'saint';
  return { key, text, voice, mood, dur: readTime(text) };
}

/** Something he says. Unknown key = null, so ask for anything. */
export function line(key, ctx = {}) {
  if (key === 'strike' && ctx.habit && ctx.phase !== 2) return make('strike_' + ctx.habit, ctx) && Math.random() < 0.65 ? make('strike_' + ctx.habit, ctx) : make('strike', ctx);
  if (key === 'retry') return make(retryKey(ctx), ctx);
  if (key === 'interrupted') { const m = pastLife(); if (m.deaths > 0 || m.wins > 0) return make('interrupted_again', ctx); }   // who has been here may skip it
  if (key === 'dead') return make(deadKey(ctx), ctx) || make('dead', ctx);
  if (key === 'p2_look' && ctx.short) return make('p2_look_short', ctx);
  return make(key, ctx);
}

/** ctx: { attempt, moveId, bossHp (0..1 when you died), phase, time (s), habit, won } of the life before this one. */
function retryKey(c) {
  const a = c.attempt ?? 2;
  if (c.won) return 'retry_won';
  if (c.bossHp != null && c.bossHp < 0.1) return 'retry_close';
  if (a === 2 || a === 3 || a === 4 || a === 5 || a === 10 || a === 20 || a === 25 || a === 30) return 'retry_' + a;
  if (c.moveId && /grab|sack_in/.test(c.moveId)) return 'retry_grab';
  if (c.moveId && /sleigh|reindeer/.test(c.moveId)) return 'retry_sleigh';
  if (c.time != null && c.time < 14) return 'retry_quick';
  if (SAY['retry_' + a]) return 'retry_' + a;
  if (c.phase === 2 && Math.random() < 0.4) return 'retry_phase2';
  if (c.habit && SAY[c.habit]?.before && Math.random() < 0.6) { c.before = true; return c.habit; }
  return 'retry';
}

/** ctx: { kind: one of the death shots, bossHp, moveId, phase } */
function deadKey(c) {
  if (c.bossHp != null && c.bossHp < 0.1) return 'dead_close';
  if (c.moveId && /sleigh|reindeer/.test(c.moveId)) return 'dead_sleigh';
  if (c.moveId && /chimney|dive/.test(c.moveId)) return 'dead_chimney';
  if (c.kind && SAY['dead_' + c.kind]) return 'dead_' + c.kind;
  return 'dead';
}

/** What time it is where the player sits; null when there is nothing to say about it. */
export function clockLine(now = new Date()) {
  const m = now.getMonth(), d = now.getDate(), h = now.getHours();
  if (m === 11 && d === 24) return make('hour_eve');
  if (m === 11 && (d === 25 || d === 6)) return make('hour_day');
  if (h >= 22 || h < 5) return make('hour_late');
  return null;
}

/** The Reading, at the end of the fight: he unrolls the last page and reads you out. `end` is the name he cannot say. */
export const READING_LINES = {
  open: 'The last page. Stand still.',
  panicroll: 'Flinched. Before I had even moved.',
  healface: 'Drank. In front of me.',
  backhug: 'Hid. Behind my own coat.',
  runaway: 'Ran. And ran.',
  greed: 'One more. Always one more.',
  rollleft: 'Left. And left. And left.',
  rollright: 'Right. And right. And right.',
  rollback: 'Away from me. Every time.',
  turtle: 'Shut the door in my face.',
  guess: 'Guessed.',
  treachery: 'Struck me. While I drank.',
  leaving: 'Tried to leave.',
  clean: 'Nothing. There is nothing here.',
  end: 'And the last name. It says … no. No.',
};

const HABIT_ORDER = ['offering', 'nohit', 'patience', 'perfectdodge', 'deflect'];

/** What src/boss/list.js remembers of you: { deaths, wins, worst, bossHp, ... } */
function pastLife() {
  try { return JSON.parse(localStorage.getItem('tln.memory') || '{}') || {}; } catch { return {}; }
}
const WRITING = {
  panicroll: 'that you rolled at nothing', healface: 'what you drank', backhug: 'where you hid', runaway: 'how far you ran', greed: 'how often you swung',
  rollleft: 'that you go left', rollright: 'that you go right', rollback: 'how you backed away', turtle: 'that you would not come out', guess: 'what you guessed',
};
function introLine(m) {
  if (!(m.deaths > 0 || m.wins > 0)) return clockLine() || make('intro_1');
  if (m.wins > 0 && !m.worst) return make('intro_won');
  if (m.bossHp > 0 && m.bossHp < 0.12) return make('intro_close');
  if (WRITING[m.worst] && Math.random() < 0.75) return make('intro_writing', { what: WRITING[m.worst] });
  return make('intro_again');
}

/**
 * Lines for the cinematics.
 *   scene('intro')                       2 lines (the first one looks at your clock)
 *   scene('coal', { worst, first })      A (what the coal is for), then "I never gave it to one of them.", then "I ate it."
 *   scene('last', { entries, attempt })  how you fought, then the present, then the last name
 */
export function scene(key, ctx = {}) {
  if (key === 'intro') return [introLine({ ...pastLife(), ...ctx }), make('intro_2')];
  if (key === 'coal') {
    if (ctx.first === false) return [make('coal_again', ctx)];
    const a = ctx.worst ? make('coal_' + ctx.worst, ctx) || make('coal') : ctx.worst === null ? make('coal_clean') : make('coal');
    return [a, make('coal_truth'), make('coal_ate')];
  }
  if (key === 'last') return [make(lastKey(ctx)) || make('last'), make('last_gift'), make('last_name')];
  return [];
}

/** The one thing about this fight that is worth a dying man's breath. entries as in list.entries(). */
function lastKey({ entries = [], attempt = 1, top } = {}) {
  if (top && SAY['last_' + top]) return 'last_' + top;
  if (entries.some((e) => e.key === 'treachery')) return 'last_treachery';
  if (entries.some((e) => e.key === 'offering')) return 'last_offering';
  const has = (k) => entries.find((e) => e.key === k && !e.struck && (e.count || 0) > 0);
  if (has('nohit') && (has('nohit').count >= 3)) return 'last_nohit';
  if (attempt >= 6) return 'last_cameBack';
  if (entries.some((e) => e.struck && SAY['last_' + e.key]) && Math.random() < 0.5) return 'last_strike';
  let best = null;
  for (const e of entries) {
    if (e.struck || !SAY['last_' + e.key]) continue;
    const w = (e.count || 0) + (HABIT_ORDER.includes(e.key) ? 0.5 : 0);
    if (!best || w > best.w) best = { w, key: e.key };
  }
  return best ? 'last_' + best.key : 'last';
}

/** Every line that has no number or name to fill in: [{ text, voice }]. The voice prepares these while the game loads. */
export function allLines() {
  const out = [], seen = new Set();
  const add = (text, voice) => { const id = voice + '|' + text; if (!text.includes('{') && !seen.has(id)) { seen.add(id); out.push({ text, voice }); } };
  for (const e of Object.values(SAY)) {
    for (const pool of [...e.tiers, e.before || []]) for (const t of pool) add(t, VOICE[e.voice] || 'saint');
    for (const t of e.fire || []) add(t, e.voice === 'frail' || e.voice === 'warm' ? VOICE[e.voice] : 'fire');
  }
  for (const t of Object.values(READING_LINES)) add(t, 'fire');
  return out;
}

// ---- what the quill writes ------------------------------------------------------------------------------------------
// Third person, his best handwriting. [first, again, and again]

const LIST = {
  panicroll: ['Flinched before the blow.', 'Rolled at nothing. {Times}.', 'Rolled. And rolled. And rolled.'],
  healface: ['Drank in front of me.', 'Drank again. Did not ask.', 'Drank {times}, and loudly.'],
  backhug: ['Hid behind my coat.', 'Hid behind me again.', 'Lives behind my coat now.'],
  runaway: ['Ran.', 'Ran again.', 'Is still running.'],
  greed: ['Took one swing too many.', 'Wanted one more.', 'Greedy. See above.'],
  rollleft: ['Goes left. Always left.', 'Left again.', 'Has only the one direction.'],
  rollright: ['Goes right. Always right.', 'Right again.', 'Has only the one direction.'],
  rollback: ['Backs away.', 'Backed away again.', 'Will run out of snow.'],
  turtle: ['Hid behind a sword.', 'Would not come out.', 'Mistook a sword for a door.'],
  guess: ['Guessed.', 'Guessed again.', 'Has never once been sure.'],
  exhausted: ['Ran out of breath.'],
  grabbed: ['Went into the sack.', 'Went back into the sack.'],
  giftBroken: ['Opened a present early.', 'Opened {n} presents early.', 'Broke other children’s presents.'],
  sackTorn: ['Tore the sack.', 'Tore it again.'],
  interrupted: ['Interrupted me.'],
  paused: ['Left the table.', 'Left the table {times}.'],
  practice: ['Asked not to die.'],
  fell: ['Lay down in the snow.', 'Lay down again.', 'Lies down a great deal.'],

  perfectdodge: ['Looked before moving.', 'Did not flinch.', 'Lets me finish, then moves.'],
  deflect: ['Stood firm.', 'Turned my staff aside.', 'Will not be moved.'],
  patience: ['Took one. Only one.', 'Waited their turn.', 'Patient. I underlined it.'],
  nohit: ['Not a scratch.', 'Still not a scratch.', 'I checked twice.'],
  firstBlood: ['Made me bleed.'],
  listened: ['Listened.'],
  comeback: ['Should be dead. Is not.'],
  cameBack: ['Came back.', 'Came back {times}.', 'Came back {times}.'],
  brave: ['Would not step back.'],
  noFlask: ['Has not touched the cocoa.'],
  escaped: ['Got out of the sack.'],
  riposte: ['Struck when it was offered.', 'Took what was offered.'],
  phase2: ['Saw the coal, and stayed.'],
  reclaim: ['Broke out of the ice.'],
  arrived: ['Came alone, in the dark.'],
  returned: ['Gave one back.', 'Gives them all back.'],
  column: ['Used my own hall against me.', 'Brought down more of my hall.'],
  ownHall: ['Used my own hall against me.', 'Brought down more of my hall.'],
  looked: ['Found me in the chimney.', 'Found me again.'],
  bells: ['Rang for the morning. All four.'],
  leaving: ['Tried to leave by my chimney.', 'Tried the chimney again.', 'Is not built for chimneys.'],
  pond: ['Let the drowned hold me.', 'Let them hold me again.'],
  helped: ['Was helped. Did not ask.'],
  courtesy: ['Bowed first.', 'Bowed again.'],
  salute: ['Greeted me first.', 'Greeted me again.'],
  letterSkipped: ['Did not finish my letter.'],
  letterRead: ['Read my letter to the end.'],
  sealRushed: ['Broke my seal before it was cold.'],
  sealPatient: ['Let my seal wait.'],
  oldseam: ['Remembers where to cut.'],
  beardCut: ['Took some of my beard.', 'Took more of my beard.'],
  fireblade: ['Took fire out of my hand.'],
  brokeCrook: ['Broke my crook.', 'Broke it again.'],
  hookLost: ['Pulled back.', 'Pulled back again.'],
  tookHat: ['Took my hat.'],
  kickedHat: ['Kicked my hat.'],
  hisSong: ['Played me my own song.', 'Played it again. Better.'],
  brokeCrown: ['Broke my crown.', 'Broke more of my crown.'],
  brokesleigh: ['Broke my sleigh.', 'Broke my sleigh. Again.'],
  outran: ['Let all my reindeer pass.'],
  fireout: ['Put the fire out.', 'Puts out what I light.'],
  treacherybow: ['Struck me while I bowed.'],
  bell: ['Rang the morning bell. Early.', 'Rang it again.'],
  offering: ['Left a cup out for me.'],
  treachery: ['Struck me while I drank.'],
};

const ANYCASE = Object.fromEntries(Object.keys(LIST).map((k) => [k.toLowerCase(), k]));

/** What the quill writes for a habit, or null if there is no such thing on the list. n = how often by now. */
export function entry(key, ctx = {}) {
  const e = LIST[key] || LIST[ANYCASE[String(key).toLowerCase()]];
  if (!e) return null;
  const n = ctx.n ?? 1;
  return fill(e[Math.min(e.length - 1, n <= 1 ? 0 : n <= 3 ? 1 : 2)], ctx);
}

const AMEND = {
  panicroll: 'learned to wait.', healface: 'learned to ask.', backhug: 'came round.', runaway: 'stayed.', greed: 'put it back.',
  rollleft: 'found the other side.', rollright: 'found the other side.', rollback: 'came closer.', turtle: 'came out.', guess: 'listened.',
};
/** The small note he adds beside a line he has struck out. */
export const amend = (key) => AMEND[key] || 'no longer.';

const ANSWER = {
  panicroll: 'So I wait, then swing.', healface: 'So I strike as you drink.', backhug: 'So I strike behind me.', runaway: 'So I come to you.',
  greed: 'So I no longer flinch.', rollleft: 'So I aim to your left.', rollright: 'So I aim to your right.', rollback: 'So I reach further.',
  turtle: 'So I use my hands.', guess: 'So I change the rhythm.',
};
/** The short red line he writes the first time he changes his moves because of a habit. */
export const answer = (key) => ANSWER[key] || null;

// ---- his moves: what beats them -------------------------------------------------------------------------------------
// Names live with the moves (src/boss/moves/*). Here: how to answer them. First match wins; the key is part of the move id.

const HINTS = [
  [/^grab/, 'The open sack cannot be blocked. Roll sideways. Inside, press and press until it tears.'],
  [/sk_heave/, 'It comes from below. Be beside him when it is over his head.'],
  [/sk_drop/, 'His back is no safe place. Roll away to the side.'],
  [/^column/, 'It leans for a full second before it falls. That second is yours.'],
  [/pj_coal/, 'Black paper is coal. Never strike it, and never stand where it burst.'],
  [/pj_volley/, 'He sings, then he throws, to the same beat. Turn each one aside, or reach him before the song is over.'],
  [/pj_answer/, 'He strikes them back. Strike them again. He tires of it first.'],
  [/pj_star/, 'It comes home the way it went out. Turn it aside then, and it goes home to him.'],
  [/pj_rain/, 'Gold can be struck. Red cannot. Walk between them.'],
  [/slam_late/, 'He waited for you to roll. Watch his hands, not your fear.'],
  [/cz_slam|slam$/, 'He holds it high until you flinch. Move when it falls, not when it rises.'],
  [/hook/, 'The hook pulls you in. Roll through it, or turn it aside: then it is he who falls.'],
  [/stomp/, 'It lands where he stands. One step out is enough.'],
  [/javelin|thrust|lunge/, 'It comes in a straight line. Step to the side, late.'],
  [/whirl/, 'Two turns, the second one wide. Roll sideways at each, or be gone before it starts.'],
  [/spin|whirl/, 'It goes all the way round him. Roll in, or be gone before it starts.'],
  [/golf|upper/, 'It scoops from below. Go past the staff, not away from it.'],
  [/back2|cz_back/, 'The second stroke comes from the other side. Keep one roll for it.'],
  [/third/, 'He always keeps one for last. Do not spend everything on the first two.'],
  [/sweep/, 'It is wide, not deep. Roll into the swing, not along with it.'],
  [/sk_slam/, 'It is heavy and slow. Once it lands it sticks: the sack is yours to cut.'],
  [/shake/, 'Whatever falls out of the sack goes off. Do not stand and look at it.'],
  [/^sk_|sack/, 'The sack swings wide and late. Go under it, towards him.'],
  [/grab|snatch/, 'It cannot be blocked. Roll sideways the moment his hand opens.'],
  [/sleigh|reindeer/, 'Listen for the bells. Then get off their road.'],
  [/three_chimneys/, 'One of them has a fire in it. Look before you strike.'],
  [/dive|chimney/, 'Watch the ground. The burning mark is where he lands. Move when it stops.'],
  [/soot|step|vanish/, 'He comes back behind you. Turn first, then roll.'],
  [/gift|bomb|present/, 'It ticks before it goes. Walk away, or knock it back to him.'],
  [/bauble|ornament|star|throw/, 'They are aimed at where you are. Be somewhere else.'],
  [/antler|charge|gore/, 'He cannot turn while he runs. Wait, then step aside.'],
  [/p2_breath/, 'Roll through the fire as it reaches you, or run out of its reach.'],
  [/fire|burn|breath|ember/, 'Fire goes where he looks. Stand where he does not.'],
  [/roar|wave|ring/, 'The ring passes through a roll. Roll into it.'],
  // moves that had no line of their own; the words are the practice coach's (src/ui/answers.js)
  [/twelve/, 'Eleven of them can be turned aside, in time with the music. The twelfth cannot. Roll through it.'],
  [/triple/, 'Two strokes, then the word falls. Watch the hook, not the count.'],
  [/leap/, 'He lands where you are. Roll forward, under him.'],
  [/beard/, 'You are too close to a fire. Step out of his beard.'],
  [/hearth_door/, 'When the fire sinks, he is in it. Roll, or turn the blow aside, as he strides out.'],
  [/bd_kick/, 'He looks over his shoulder first. Leave his back when he does.'],
  [/bd_shoulder/, 'One swing too many: he walks through you. Stop, and roll past.'],
];
const HABIT_HINTS = {
  panicroll: 'You rolled before he swung. Wait for the staff to move.',
  healface: 'You drank within his reach. Drink after a big swing, or behind him.',
  backhug: 'He knows you hide behind him. Come out before he turns.',
  runaway: 'Far away is where he throws things. Close is safer than it looks.',
  greed: 'One swing fewer. He waits for the one too many.',
  rollleft: 'He knows that you go left. Go right, once.',
  rollright: 'He knows that you go right. Go left, once.',
  rollback: 'Back is where the staff is longest. Roll towards him.',
  turtle: 'He grabs people who only block. Turn the blow aside, or move.',
  guess: 'Listen for the bell in his staff. It rings as the blow falls.',
};

/** The right answer to a move, for the practice coach and the death screen. */
export function hintFor(moveId) {
  if (!moveId) return null;
  const h = HINTS.find(([re]) => re.test(moveId));
  return h ? h[1] : null;
}

/** Now and then, instead of a plain hint: the thing nobody has tried. */
export const SECRETS = [
  'He has left something on every table. Nobody has ever left anything on his.',
  'His elves mend the coat where you cut it. Old seams tear easily.',
  'The bells at the edge are within reach of a sword.',
  'The columns are sugar, and he is not careful with them.',
  'Count the lights in the great window. That is how much night is left in him.',
  'Watch the elves. When he is gone from sight, they look at the place where he will fall.',
  'Nobody has ever said good evening to him.',
  'The pond bears you. It was never asked to bear him.',
];
export const SECRET = SECRETS[0];

const CAUSE = {
  cup: 'Struck down with the cup in hand', sword: 'Struck down mid-swing', back: 'Struck down from behind',
  crush: 'Flattened', launch: 'Thrown out of the story', blast: 'Opened a present', sack: 'Put in the sack',
  burn: 'Burned', fair: 'Struck down',
};

/**
 * The death screen. ctx: { moveId, moveName, kind, habit (worst this life), bossHp 0..1, attempt, phase }
 * cause = what happened, hint = how to beat it, quote = what he says over you, close = how far you got.
 */
let lateDeaths = 0;                                              // deaths deep in the second half: the second one shows you his candles
export function epitaph(ctx = {}) {
  const candles = ctx.phase >= 2 && ctx.bossHp < 0.4 && ++lateDeaths % 4 === 2;
  const pct = ctx.bossHp == null ? null : Math.max(1, Math.round(ctx.bossHp * 100));
  const said = ctx.quote || line('dead', { ...ctx })?.text;
  const left = `${pct} percent of the night was left.`;
  const close = pct == null ? '' : pct >= 99 ? 'The whole night was left.' : pct <= 10 ? `It was almost morning. ${left}` : left;
  return {
    title: 'Naughty',
    cause: /^column/.test(ctx.moveId || '') ? 'Buried under a candy column' : (CAUSE[ctx.kind] || 'Struck down') + (ctx.moveName ? `: ${ctx.moveName}` : ''),
    hint: hintFor(ctx.moveId) || HABIT_HINTS[ctx.habit] || 'Watch his hands. Everything he does, he does slowly first.',
    habitHint: HABIT_HINTS[ctx.habit] || null,
    secret: candles ? 'Count the candles in his crown. They are all he has left.' : (ctx.attempt || 1) >= 3 && (ctx.attempt || 1) % 3 === 0 ? SECRETS[((ctx.attempt / 3) - 1) % SECRETS.length] : null,
    quote: said,
    close,
    retry: 'Get up',
    leave: 'Go home',
  };
}

const clock = (s) => { s = Math.max(0, Math.round(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/** The victory screen. ctx: { attempt, time, heals, perfect, deflects, hitsTaken, rolls, entries, practice } */
export function verdict(ctx = {}) {
  const e = ctx.entries || [];
  const good = e.filter((x) => x.good || x.struck).length, bad = e.filter((x) => !x.good && !x.struck).length;
  const deaths = Math.max(0, (ctx.attempt || 1) - 1);
  let text;
  if (ctx.practice) text = 'In a dream, at least. He is still waiting.';
  else if (ctx.hitsTaken === 0) text = 'Not a scratch. He checked twice.';
  else if (deaths === 0) text = 'The first time you asked. He had not even turned the page.';
  else if (deaths >= 10) text = `You came back ${times(deaths)}. That is the nicest thing on this list.`;
  else if (ctx.heals === 0) text = 'You did not touch the cocoa. Drink it now.';
  else if (e.some((x) => x.struck)) text = 'He told you, and you listened. Almost no one does.';
  else if (bad > good) text = 'Nice, in the end. It was the end that counted.';
  else text = 'More good than not. That is all he ever asked.';
  return {
    title: 'Nice',
    sub: 'The longest night is over.',
    line: text,
    /** The quill writes this last, in his own hand: the name nobody was to know. Then, after a pause, the word. */
    last: { name: 'Nicholas', verdict: 'nice' },
    rows: [
      ['Nights it took', cap(number(deaths + 1))],
      ['By the clock', clock(ctx.time)],
      ['Looked before moving', cap(times(ctx.perfect || 0)), ctx.perfect || 0],
      ['Stood firm', cap(times(ctx.deflects || 0)), ctx.deflects || 0],
      ['Cups of cocoa', cap(number(ctx.heals || 0))],
      ['Struck by him', cap(times(ctx.hitsTaken || 0)), ctx.hitsTaken || 0],
    ].map(([label, value, n]) => [label, n === 0 ? 'Never' : value]),
    letter: REPLY,
    again: 'Another night',
    home: 'Go home',
  };
}

// ---- menus ----------------------------------------------------------------------------------------------------------

export const UI = {
  menu: {
    start: { label: 'Begin', note: 'One name left. Go in.' },
    again: { label: 'Go back in', note: 'He remembers you.' },
    practice: { label: 'Practice', note: 'A dream of the fight. You cannot die in it. He still writes everything down.' },
    controls: { label: 'Controls', note: 'Keyboard and mouse, or a controller.' },
    settings: { label: 'Settings', note: 'Picture, sound, feel.' },
  },
  pause: {
    title: 'You left the table',
    resume: 'Sit back down', restart: 'Start the night again', settings: 'Settings', controls: 'Controls', quit: 'Go home',
    notes: ['He has put down the quill. He is waiting.', 'The snow has stopped in the air.', 'He will write this down.'],
  },
  settings: {
    title: 'Settings',
    volume: 'Volume', music: 'Music', sfx: 'Sound effects', voice: 'His voice', sens: 'Look speed', invertY: 'Invert look',
    shake: 'Camera shake', rumble: 'Rumble', quality: 'Picture quality', subtitles: 'Subtitles', brightness: 'Brightness',
    high: 'High', medium: 'Medium', low: 'Low', on: 'On', off: 'Off', back: 'Back', reset: 'Forget me',
    resetNote: 'He forgets every night you spent here.',
  },
  controls: {
    title: 'Controls',
    move: 'Move', look: 'Look', attack: 'Swing', heavy: 'Heavy swing', heavyNote: 'hold to put your back into it',
    guard: 'Guard', guardNote: 'just before the blow lands: turn it aside', dodge: 'Roll', dodgeNote: 'through the blow, not away from it',
    sprint: 'Run', heal: 'Drink cocoa', lock: 'Keep your eyes on him', interact: 'Use', pause: 'Leave the table',
  },
  practice: {
    title: 'A dream of the longest night',
    note: 'You cannot die here.',
    died: (n) => (n <= 0 ? 'You have not died yet.' : `You would have died ${times(n)}.`),
    speed: 'Speed', stamina: 'Endless breath', flasks: 'Endless cocoa', phase1: 'The Saint', phase2: 'The coal', repeat: 'One move, again and again', leave: 'Wake up',
  },
  press: 'Press anything',
  skip: 'Skip',
  brokenPad: 'The controller is gone. The night has stopped for you.',
};

/** Loading steps, in order. */
export const LOADING = ['Laying the snow', 'Lighting the candles', 'Hanging the bells', 'Sharpening the crook', 'Counting the names', 'Warming the cocoa', 'Cutting the quill'];

/** Prompts during the first fight. {name} = the button's picture. */
export const TUTORIAL = {
  move: '{move} Walk',
  look: '{look} Look',
  lock: '{lock} Keep your eyes on him',
  attack: '{attack} Swing when he has finished',
  dodge: '{dodge} Roll through the blow, not away from it',
  guard: '{guard} Just before it lands: turn it aside',
  heavy: '{heavy} Heavy swing. Hold it to break his stance',
  sprint: 'Hold {sprint} Run',
  heal: '{heal} Drink, when he cannot reach you',
  riposte: '{attack} He is down. Take it',
  stamina: 'Breath runs out. Leave some for the roll',
  list: 'He writes down what you do too often, and learns to answer it. Stop doing it, and he strikes it out.',
  glintGold: 'Gold star: turn it aside.',
  glintRed: 'Red cross: it cannot be turned aside. Roll.',
  sack: 'The sack is stuck. Cut it, and there may be a cup in it for you',
};

/** What you carry. Loading and pause screens. */
export const ITEMS = [
  { name: 'The Letter', kind: 'It is why you came', text: ['Folded four times. Written by a child who did not ask for anything.', 'You have been carrying it for forty days. All of them were nights.'] },
  { name: 'Hearth Sword', kind: 'Longsword', text: ['Black along one edge, where it lay too close to the fire.', 'It was the best thing in the village. They gave it to the one who was leaving.'] },
  { name: 'Cocoa, Still Warm', kind: 'Restores health', text: ['Every house put in one spoon. It has not gone cold, and nobody can say why.', 'Drink when he cannot reach you. He writes it down otherwise.'] },
  { name: 'Night-Light', kind: 'Lantern', text: ['A small flame on a belt hook, lit on the last evening there was.', 'It has never gone out. It has come close.'] },
  { name: 'A Child’s Blanket', kind: 'Cloak', text: ['It is not armour. It was offered with both hands, and it would have been rude to refuse.', 'A candle is stitched into it. Turn a blow aside, and the thread takes fire.'] },
  { name: 'The Crook', kind: 'Staff of a shepherd', text: ['Iron, painted like sugar. He carried it to bring back the lost ones.', 'The bell in the hook rings when it falls. That was a kindness, once.'] },
  { name: 'The Sack', kind: 'It is full', text: ['He has not put it down since the first night.', 'If you listen, someone in there is telling the others that it will be morning soon.'] },
  { name: 'The List', kind: 'Seventeen hundred years long', text: ['Every name is struck out but one.', 'He keeps his thumb over it when he thinks you are looking.'] },
  { name: 'Coal', kind: 'For the naughty', text: ['No child has ever been given a piece. Ask anyone. Ask their grandparents.', 'So where does it all go?'] },
];

/** Short truths about the fight. Loading screen, below the item. */
export const TIPS = [
  'The bell in his staff rings as the blow falls. Listen for it.',
  'A gold star can be turned aside. A red cross cannot.',
  'Stop doing what is on the list, and he will strike it out.',
  'He is slow to begin and quick to finish. You have more time than you think, and then none.',
  'Rolling costs breath. Panic costs all of it.',
  'When the sack sticks in the snow you have a choice: him, or what is in it.',
  'Do not drink because you are hurt. Drink because he is busy.',
  'If he waits longer than usual, he is waiting for you.',
  'The bells at the edge are within reach of a sword.',
  'Count the lights in the great window. That is how much night is left in him.',
  'Old seams tear easily. Cut him where you cut him before.',
  'Turn a blow aside, and the thread on your back takes fire.',
  'The pond bears you. It was never asked to bear him.',
  'A present that glows gold can be sent back.',
  'He has left something on every table. Nobody has ever left anything on his.',
  'Iron tires. Turn his crook aside often enough and the point comes off. Then he cannot pull you.',
];

export default { TITLE, TAGLINE, NAMES, answer, LETTER, WREN, REPLY, READING_LINES, SECRET, allLines, line, entry, amend, epitaph, verdict, scene, clockLine, hintFor, number, times, readTime, UI, LOADING, TUTORIAL, ITEMS, TIPS };
