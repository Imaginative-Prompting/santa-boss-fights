// Several names for one sound: what a module calls it -> what the sound file calls it.
export const ALIASES = {
  // breaking, throwing
  ornamentShatter: 'bauble.shatter', giftExplode: 'gift.blast', giftThrow: 'gift.throw', giftBounce: 'gift.land', giftFuse: 'gift.tick',
  hitCandy: 'candyBreak', hitWood: 'crateBreak', hitIce: 'iceCrack',
  // defence
  deflect: 'deflect0', deflectPerfect: 'deflect4', stagger: 'postureBreak', sootErupt: 'sootAppear', 'player.land': 'player.fall',
  // the letter and the list are the same paper, quill and wax
  'letter.write': 'quill.write', 'letter.open': 'paper.open', 'letter.unfold': 'paper.turn', 'letter.crack': 'seal.break',
  'list.open': 'paper.open', 'list.close': 'paper.close', 'list.write': 'quill.write', 'list.strike': 'quill.strike', 'list.tally': 'quill.tally',
};
export default ALIASES;
