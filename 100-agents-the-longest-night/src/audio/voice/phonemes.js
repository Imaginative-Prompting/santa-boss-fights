// Vocal-tract targets for every English speech sound, tuned for a giant.
// f = formant targets (Hz, before the tract is scaled up), e = end target for diphthongs,
// b = bandwidths, d/m = inherent and minimal duration (ms).
// Fricative noise: n = [[freq, bandwidth, gain] x3], by = unfiltered noise.
const V = (f, e, b, d, m, a = 1) => ({ t: 'v', f, e: e || f, b, d, m, a });
export const PH = {
  IY: V([310, 2070, 2960], [285, 2150, 3000], [50, 160, 260], 155, 60),
  IH: V([400, 1830, 2570], [450, 1680, 2600], [55, 100, 150], 130, 45),
  EY: V([490, 1750, 2520], [330, 2060, 2640], [65, 100, 200], 185, 80),
  EH: V([540, 1700, 2500], [610, 1560, 2530], [60, 90, 180], 150, 65),
  AE: V([640, 1680, 2430], [670, 1510, 2470], [70, 120, 260], 220, 85),
  AA: V([720, 1180, 2560], null, [100, 75, 160], 235, 100),
  AO: V([600, 930, 2570], [630, 980, 2600], [85, 90, 100], 235, 100),
  AH: V([630, 1210, 2550], null, [80, 65, 140], 140, 60),
  AX: V([500, 1350, 2500], null, [80, 80, 150], 90, 40, 0.75),
  IX: V([420, 1700, 2520], null, [70, 100, 160], 85, 38, 0.75),
  OW: V([550, 1020, 2320], [420, 800, 2280], [75, 75, 90], 225, 90),
  UH: V([450, 1080, 2350], [490, 1150, 2390], [75, 95, 90], 150, 60),
  UW: V([340, 1120, 2220], [310, 850, 2200], [60, 100, 140], 205, 75),
  ER: V([480, 1270, 1600], [430, 1300, 1580], [85, 65, 110], 185, 80),
  AXR: V([470, 1290, 1640], null, [90, 70, 120], 110, 50, 0.8),
  AY: V([690, 1170, 2550], [380, 1960, 2560], [80, 75, 180], 250, 140),
  AW: V([680, 1230, 2550], [420, 880, 2350], [80, 75, 130], 255, 120),
  OY: V([560, 900, 2400], [360, 1880, 2500], [75, 65, 150], 280, 150),

  W: { t: 'g', f: [300, 640, 2150], b: [55, 80, 90], d: 85, m: 55, a: 0.7 },
  Y: { t: 'g', f: [270, 2150, 3000], b: [50, 200, 350], d: 75, m: 45, a: 0.7 },
  R: { t: 'g', f: [330, 1080, 1420], b: [70, 95, 120], d: 85, m: 50, a: 0.72 },
  L: { t: 'g', f: [330, 1010, 2820], b: [55, 100, 250], d: 80, m: 50, a: 0.68 },
  M: { t: 'n', f: [270, 1150, 2130], b: [60, 200, 220], d: 85, m: 60, a: 0.55, z: 1000 },
  N: { t: 'n', f: [270, 1450, 2470], b: [60, 260, 280], d: 75, m: 50, a: 0.55, z: 1500 },
  NG: { t: 'n', f: [270, 1950, 2700], b: [60, 260, 300], d: 100, m: 60, a: 0.5, z: 2600 },

  HH: { t: 'h', d: 85, m: 55 },

  F: { t: 'f', f: [330, 1050, 2080], b: [180, 120, 160], d: 110, m: 80, n: [[1500, 1600, 0.10], [6800, 2600, 0.42], [9000, 3000, 0.25]], by: 0.16, af: 0.5 },
  V: { t: 'f', v: 0.5, f: [250, 1050, 2080], b: [70, 100, 130], d: 65, m: 45, n: [[1500, 1600, 0.08], [6800, 2600, 0.3], [9000, 3000, 0.15]], by: 0.10, af: 0.32 },
  TH: { t: 'f', f: [330, 1350, 2540], b: [180, 100, 200], d: 105, m: 75, n: [[1600, 1500, 0.05], [5600, 2400, 0.30], [7600, 2200, 0.42]], by: 0.12, af: 0.5 },
  DH: { t: 'f', v: 0.55, f: [280, 1350, 2540], b: [70, 90, 170], d: 55, m: 38, n: [[1600, 1500, 0.05], [5600, 2400, 0.2], [7600, 2200, 0.25]], by: 0.06, af: 0.26 },
  S: { t: 'f', f: [330, 1430, 2530], b: [180, 90, 200], d: 115, m: 75, n: [[5000, 700, 0.5], [6300, 1300, 0.8], [8600, 2200, 0.5]], by: 0, af: 1 },
  Z: { t: 'f', v: 0.42, f: [260, 1430, 2530], b: [70, 80, 180], d: 85, m: 50, n: [[5000, 700, 0.4], [6300, 1300, 0.7], [8600, 2200, 0.4]], by: 0, af: 0.62 },
  SH: { t: 'f', f: [320, 1840, 2700], b: [180, 100, 240], d: 125, m: 85, n: [[2650, 380, 0.75], [3700, 700, 0.7], [5600, 1700, 0.35]], by: 0, af: 1.05 },
  ZH: { t: 'f', v: 0.42, f: [270, 1840, 2700], b: [70, 90, 220], d: 80, m: 50, n: [[2650, 380, 0.6], [3700, 700, 0.55], [5600, 1700, 0.25]], by: 0, af: 0.6 },

  P: { t: 's', pl: 'p', f: [350, 900, 2100], b: [180, 130, 200], d: 85, m: 55, n: [[650, 500, 0.6], [1500, 1200, 0.25], [4000, 3000, 0.12]], by: 0.12, af: 0.75, vot: 48 },
  B: { t: 's', v: 1, pl: 'p', f: [220, 900, 2100], b: [60, 110, 150], d: 80, m: 50, n: [[600, 500, 0.5], [1400, 1200, 0.2], [4000, 3000, 0.06]], by: 0.06, af: 0.4, vot: 6 },
  T: { t: 's', pl: 't', f: [350, 1720, 2620], b: [180, 120, 220], d: 78, m: 50, n: [[3700, 700, 0.55], [5200, 1500, 0.8], [7600, 2200, 0.4]], by: 0, af: 1.05, vot: 56 },
  D: { t: 's', v: 1, pl: 't', f: [220, 1720, 2620], b: [60, 100, 170], d: 72, m: 42, n: [[3600, 700, 0.5], [4900, 1500, 0.55], [7600, 2200, 0.2]], by: 0, af: 0.6, vot: 9 },
  K: { t: 's', pl: 'k', f: [320, 1900, 2500], b: [180, 150, 260], d: 84, m: 55, n: [[1900, 300, 1], [3600, 900, 0.3], [6000, 2500, 0.1]], by: 0, af: 0.95, vot: 62 },
  G: { t: 's', v: 1, pl: 'k', f: [220, 1900, 2500], b: [60, 140, 240], d: 78, m: 50, n: [[1900, 320, 0.8], [3600, 900, 0.2], [6000, 2500, 0.05]], by: 0, af: 0.55, vot: 16 },
  CH: { t: 'a', pl: 't', f: [330, 1800, 2700], b: [180, 100, 240], d: 70, m: 50, n: [[2700, 420, 0.75], [3800, 750, 0.7], [5700, 1700, 0.35]], by: 0, af: 1.1, fr: 85 },
  JH: { t: 'a', v: 0.5, pl: 't', f: [260, 1800, 2700], b: [60, 90, 230], d: 62, m: 42, n: [[2700, 420, 0.6], [3800, 750, 0.55], [5700, 1700, 0.25]], by: 0, af: 0.7, fr: 58 },
};

// ---------------------------------------------------------------- text -> sounds
// Word list with stress marks (1 = main stress). Words without a mark are spoken lightly.
const DICT = `
a AX|the DH AX|an AX N|and AE N D|or AO R|but B AH T|of AX V|to T UW|in IH N|on AA N|at AE T|by B AY|for F AO R|from F R AH M|with W IH DH|as AE Z|is IH Z|are AA R|was W AH Z|were W ER|be B IY|been B IH N|am AE M|i AY|you Y UW|he HH IY|she SH IY|it IH T|we W IY|they DH EY|me M IY|him HH IH M|her HH ER|us AH S|them DH EH M|my M AY|your Y AO R|his HH IH Z|its IH T S|our AW R|their DH EH R|this DH IH S|that DH AE T|these DH IY Z|those DH OW Z|there DH EH R|here HH IY1 R|not N AA1 T|no N OW1|yes Y EH1 S|do D UW|does D AH Z|did D IH D|have HH AE V|has HH AE Z|had HH AE D|will W IH L|would W UH D|shall SH AE L|should SH UH D|can K AE N|cannot K AE1 N AA T|could K UH D|may M EY|might M AY T|must M AH1 S T|if IH F|then DH EH N|than DH AE N|so S OW|up AH P|down D AW1 N|out AW1 T|over OW1 V AXR|under AH1 N D AXR|into IH N T UW|upon AX P AA1 N
im AY M|ive AY V|ill AY L|id AY D|youre Y AO R|youve Y UW V|youll Y UW L|hes HH IY Z|its IH T S|dont D OW1 N T|cant K AE1 N T|wont W OW1 N T|didnt D IH1 D IX N T|doesnt D AH1 Z IX N T|isnt IH1 Z IX N T|wasnt W AA1 Z IX N T|thats DH AE1 T S|lets L EH1 T S|theyre DH EH R|were W ER|whats W AH1 T S|whos HH UW1 Z|theres DH EH1 R Z|heres HH IY1 R Z
list L IH1 S T|lists L IH1 S T S|name N EY1 M|names N EY1 M Z|named N EY1 M D|child CH AY1 L D|children CH IH1 L D R IX N|childs CH AY1 L D Z|naughty N AO1 T IY|nice N AY1 S|nicer N AY1 S AXR|nicest N AY1 S IX S T|coal K OW1 L|coals K OW1 L Z|snow S N OW1|snows S N OW1 Z|ice AY1 S|winter W IH1 N T AXR|winters W IH1 N T AXR Z|night N AY1 T|nights N AY1 T S|tonight T AX N AY1 T|christmas K R IH1 S M IX S|bell B EH1 L|bells B EH1 L Z|sleigh S L EY1|reindeer R EY1 N D IH R|gift G IH1 F T|gifts G IH1 F T S|present P R EH1 Z IX N T|presents P R EH1 Z IX N T S|sack S AE1 K|stocking S T AA1 K IX NG|stockings S T AA1 K IX NG Z|candle K AE1 N D AX L|candles K AE1 N D AX L Z|fire F AY1 AXR|fires F AY1 AXR Z|burn B ER1 N|burns B ER1 N Z|burned B ER1 N D|burning B ER1 N IX NG|ash AE1 SH|ashes AE1 SH IX Z|smoke S M OW1 K|chimney CH IH1 M N IY|chimneys CH IH1 M N IY Z|hearth HH AA1 R TH|cold K OW1 L D|colder K OW1 L D AXR|coldest K OW1 L D IX S T|freeze F R IY1 Z|frozen F R OW1 Z IX N|frost F R AO1 S T|blood B L AH1 D|bone B OW1 N|bones B OW1 N Z|soot S UH1 T|soul S OW1 L|souls S OW1 L Z|saint S EY1 N T|nicholas N IH1 K AX L AX S|santa S AE1 N T AX|father F AA1 DH AXR|fathers F AA1 DH AXR Z|mother M AH1 DH AXR|mothers M AH1 DH AXR Z|knight N AY1 T|bishop B IH1 SH AX P|god G AA1 D|lord L AO1 R D|king K IH1 NG|holy HH OW1 L IY|hollow HH AA1 L OW|merry M EH1 R IY|jolly JH AA1 L IY|joy JH OY1
sword S AO1 R D|blade B L EY1 D|steel S T IY1 L|strike S T R AY1 K|strikes S T R AY1 K S|struck S T R AH1 K|swing S W IH1 NG|swings S W IH1 NG Z|swinging S W IH1 NG IX NG|swung S W AH1 NG|roll R OW1 L|rolls R OW1 L Z|rolled R OW1 L D|rolling R OW1 L IX NG|tumble T AH1 M B AX L|tumbled T AH1 M B AX L D|tumbling T AH1 M B L IX NG|dodge D AA1 JH|dodged D AA1 JH D|dodging D AA1 JH IX NG|dance D AE1 N S|dancing D AE1 N S IX NG|run R AH1 N|runs R AH1 N Z|ran R AE1 N|running R AH1 N IX NG|hide HH AY1 D|hides HH AY1 D Z|hid HH IH1 D|hidden HH IH1 D IX N|hiding HH AY1 D IX NG|flee F L IY1|flees F L IY1 Z|fled F L EH1 D|fleeing F L IY1 IX NG|drink D R IH1 NG K|drinks D R IH1 NG K S|drank D R AE1 NG K|drunk D R AH1 NG K|drinking D R IH1 NG K IX NG|cup K AH1 P|cocoa K OW1 K OW|flask F L AE1 S K|sip S IH1 P|sips S IH1 P S|sipping S IH1 P IX NG|thirst TH ER1 S T|thirsty TH ER1 S T IY|heal HH IY1 L|heals HH IY1 L Z|healed HH IY1 L D|healing HH IY1 L IX NG|greed G R IY1 D|greedy G R IY1 D IY|glutton G L AH1 T IX N|patient P EY1 SH IX N T|patience P EY1 SH IX N S|brave B R EY1 V|bravely B R EY1 V L IY|courage K ER1 IX JH|coward K AW1 AXR D|cowards K AW1 AXR D Z|cowardice K AW1 AXR D IX S|wise W AY1 Z|fool F UW1 L|fools F UW1 L Z|foolish F UW1 L IX SH|parry P AE1 R IY|parried P AE1 R IY D|deflect D IX F L EH1 K T|deflected D IX F L EH1 K T IX D|block B L AA1 K|shield SH IY1 L D|panic P AE1 N IX K
left L EH1 F T|right R AY1 T|behind B IX HH AY1 N D|back B AE1 K|front F R AH1 N T|beside B IX S AY1 D|side S AY1 D|close K L OW1 S|closer K L OW1 S AXR|far F AA1 R|farther F AA1 R DH AXR|near N IY1 R|away AX W EY1|around AX R AW1 N D|again AX G EH1 N|always AO1 L W EY Z|never N EH1 V AXR|every EH1 V R IY|each IY1 CH|time T AY1 M|times T AY1 M Z|once W AH1 N S|twice T W AY1 S|thrice TH R AY1 S|same S EY1 M|other AH1 DH AXR|another AX N AH1 DH AXR
zero Z IY1 R OW|one W AH1 N|two T UW1|three TH R IY1|four F AO1 R|five F AY1 V|six S IH1 K S|seven S EH1 V IX N|eight EY1 T|nine N AY1 N|ten T EH1 N|eleven IX L EH1 V IX N|twelve T W EH1 L V|thirteen TH ER T IY1 N|fourteen F AO R T IY1 N|fifteen F IH F T IY1 N|sixteen S IH K S T IY1 N|seventeen S EH V IX N T IY1 N|eighteen EY T IY1 N|nineteen N AY N T IY1 N|twenty T W EH1 N T IY|thirty TH ER1 T IY|forty F AO1 R T IY|fifty F IH1 F T IY|sixty S IH1 K S T IY|seventy S EH1 V IX N T IY|eighty EY1 T IY|ninety N AY1 N T IY|hundred HH AH1 N D R IX D|hundreds HH AH1 N D R IX D Z|thousand TH AW1 Z IX N D|first F ER1 S T|second S EH1 K IX N D|third TH ER1 D|last L AE1 S T
see S IY1|sees S IY1 Z|saw S AO1|seen S IY1 N|know N OW1|knows N OW1 Z|knew N UW1|known N OW1 N|watch W AA1 CH|watched W AA1 CH T|watching W AA1 CH IX NG|sleep S L IY1 P|sleeps S L IY1 P S|sleeping S L IY1 P IX NG|slept S L EH1 P T|asleep AX S L IY1 P|awake AX W EY1 K|wake W EY1 K|write R AY1 T|writes R AY1 T S|written R IH1 T IX N|wrote R OW1 T|writing R AY1 T IX NG|quill K W IH1 L|ink IH1 NG K|page P EY1 JH|book B UH1 K|read R IY1 D|remember R IX M EH1 M B AXR|remembers R IX M EH1 M B AXR Z|remembered R IX M EH1 M B AXR D|forget F AXR G EH1 T|forgot F AXR G AA1 T|forgotten F AXR G AA1 T IX N|forgive F AXR G IH1 V|forgives F AXR G IH1 V Z|forgiven F AXR G IH1 V IX N|die D AY1|dies D AY1 Z|died D AY1 D|dying D AY1 IX NG|death D EH1 TH|dead D EH1 D|kill K IH1 L|killed K IH1 L D|live L IH1 V|lived L IH1 V D|lives L AY1 V Z|life L AY1 F|alive AX L AY1 V
come K AH1 M|comes K AH1 M Z|came K EY1 M|coming K AH1 M IX NG|go G OW1|goes G OW1 Z|going G OW1 IX NG|went W EH1 N T|gone G AO1 N|return R IX T ER1 N|returned R IX T ER1 N D|returns R IX T ER1 N Z|kneel N IY1 L|stand S T AE1 N D|stood S T UH1 D|sit S IH1 T|rise R AY1 Z|rose R OW1 Z|risen R IH1 Z IX N|fall F AO1 L|falls F AO1 L Z|fell F EH1 L|fallen F AO1 L IX N|get G EH1 T|got G AA1 T|give G IH1 V|gives G IH1 V Z|gave G EY1 V|given G IH1 V IX N|giving G IH1 V IX NG|take T EY1 K|takes T EY1 K S|took T UH1 K|taken T EY1 K IX N|bring B R IH1 NG|brings B R IH1 NG Z|brought B R AO1 T|keep K IY1 P|keeps K IY1 P S|kept K EH1 P T|hold HH OW1 L D|held HH EH1 L D|beg B EH1 G|begged B EH1 G D|break B R EY1 K|breaks B R EY1 K S|broke B R OW1 K|broken B R OW1 K IX N|pray P R EY1|prayed P R EY1 D|prayer P R EH1 R|prayers P R EH1 R Z|judge JH AH1 JH|judged JH AH1 JH D|judgement JH AH1 JH M IX N T|judgment JH AH1 JH M IX N T|sin S IH1 N|sins S IH1 N Z|mercy M ER1 S IY|punish P AH1 N IX SH|punished P AH1 N IX SH T|punishment P AH1 N IX SH M IX N T|reward R IX W AO1 R D|rewarded R IX W AO1 R D IX D|deserve D IX Z ER1 V|deserves D IX Z ER1 V Z|deserved D IX Z ER1 V D|earn ER1 N|earned ER1 N D|lesson L EH1 S IX N|lessons L EH1 S IX N Z|learn L ER1 N|learned L ER1 N D|learning L ER1 N IX NG|teach T IY1 CH|taught T AO1 T|good G UH1 D|goodness G UH1 D N IX S|better B EH1 T AXR|best B EH1 S T|bad B AE1 D|worse W ER1 S|worst W ER1 S T|wicked W IH1 K IX D|evil IY1 V AX L|cruel K R UW1 AX L|kind K AY1 N D|kindness K AY1 N D N IX S|old OW1 L D|young Y AH1 NG|small S M AO1 L|little L IH1 T AX L|big B IH1 G|great G R EY1 T|long L AO1 NG|longer L AO1 NG G AXR|longest L AO1 NG G IX S T|short SH AO1 R T|end EH1 N D|ends EH1 N D Z|ended EH1 N D IX D|ending EH1 N D IX NG|begin B IX G IH1 N|begins B IX G IH1 N Z|began B IX G AE1 N|dark D AA1 R K|darkness D AA1 R K N IX S|light L AY1 T|lights L AY1 T S|lit L IH1 T|dawn D AO1 N|morning M AO1 R N IX NG|midnight M IH1 D N AY T|hour AW1 AXR|hours AW1 AXR Z|day D EY1|days D EY1 Z|year Y IH1 R|years Y IH1 R Z|century S EH1 N CH AXR IY|centuries S EH1 N CH AXR IY Z|ago AX G OW1|ever EH1 V AXR|forever F AXR EH1 V AXR
door D AO1 R|doors D AO1 R Z|house HH AW1 S|houses HH AW1 Z IX Z|home HH OW1 M|roof R UW1 F|roofs R UW1 F S|tree T R IY1|bed B EH1 D|beds B EH1 D Z|lamp L AE1 M P|milk M IH1 L K|cookies K UH1 K IY Z|sugar SH UH1 G AXR|sweet S W IY1 T|sweets S W IY1 T S|candy K AE1 N D IY|cane K EY1 N|gold G OW1 L D|red R EH1 D|white W AY1 T|black B L AE1 K|hand HH AE1 N D|hands HH AE1 N D Z|feet F IY1 T|foot F UH1 T|knees N IY1 Z|eye AY1|eyes AY1 Z|heart HH AA1 R T|hearts HH AA1 R T S|face F EY1 S|faces F EY1 S IX Z|voice V OY1 S|mouth M AW1 TH|word W ER1 D|words W ER1 D Z|mine M AY1 N|yours Y AO1 R Z|who HH UW1|what W AH1 T|when W EH1 N|where W EH1 R|why W AY1|how HH AW1|which W IH1 CH|whose HH UW1 Z|all AO1 L|none N AH1 N|nothing N AH1 TH IX NG|everything EH1 V R IY TH IH NG|everyone EH1 V R IY W AH N|something S AH1 M TH IX NG|someone S AH1 M W AH N|some S AH M|any EH1 N IY|enough IX N AH1 F|more M AO1 R|less L EH1 S|most M OW1 S T|much M AH1 CH|many M EH1 N IY|few F Y UW1|too T UW1|also AO1 L S OW|only OW1 N L IY|just JH AH1 S T|even IY1 V IX N|still S T IH1 L|yet Y EH1 T|now N AW1|soon S UW1 N|later L EY1 T AXR|late L EY1 T|before B IX F AO1 R|after AE1 F T AXR|until AH N T IH1 L|till T IH L|while W AY1 L|because B IX K AH1 Z|let L EH1 T|make M EY1 K|makes M EY1 K S|made M EY1 D|making M EY1 K IX NG|say S EY1|says S EH1 Z|said S EH1 D|speak S P IY1 K|tell T EH1 L|told T OW1 L D|ask AE1 S K|asked AE1 S K T|answer AE1 N S AXR|think TH IH1 NG K|thought TH AO1 T|want W AA1 N T|wanted W AA1 N T IX D|need N IY1 D|needed N IY1 D IX D|like L AY1 K|love L AH1 V|loved L AH1 V D|hate HH EY1 T|feel F IY1 L|felt F EH1 L T|try T R AY1|tried T R AY1 D|trying T R AY1 IX NG|stop S T AA1 P|stay S T EY1|stayed S T EY1 D|wait W EY1 T|waited W EY1 T IX D|waiting W EY1 T IX NG|turn T ER1 N|turned T ER1 N D|look L UH1 K|looked L UH1 K T|looking L UH1 K IX NG|find F AY1 N D|found F AW1 N D|lose L UW1 Z|lost L AO1 S T|win W IH1 N|won W AH1 N|open OW1 P IX N|opened OW1 P IX N D|closed K L OW1 Z D|warm W AO1 R M|warmth W AO1 R M TH|breath B R EH1 TH|breathe B R IY1 DH|silence S AY1 L IX N S|silent S AY1 L IX N T|quiet K W AY1 IX T|quick K W IH1 K|quickly K W IH1 K L IY|slow S L OW1|slowly S L OW1 L IY|hurry HH ER1 IY|careful K EH1 R F AX L|clever K L EH1 V AXR|trick T R IH1 K|tricks T R IH1 K S|mistake M IX S T EY1 K|mistakes M IX S T EY1 K S|habit HH AE1 B IX T|habits HH AE1 B IX T S|count K AW1 N T|counted K AW1 N T IX D|counting K AW1 N T IX NG|check CH EH1 K|checked CH EH1 K T|checking CH EH1 K IX NG|eat IY1 T|ate EY1 T|eaten IY1 T IX N|empty EH1 M P T IY|full F UH1 L|weak W IY1 K|strong S T R AO1 NG|strength S T R EH1 NG K TH|pain P EY1 N|fear F IY1 R|afraid AX F R EY1 D|tired T AY1 AXR D|weary W IY1 R IY|rest R EH1 S T|true T R UW1|truth T R UW1 TH|lie L AY1|lies L AY1 Z|liar L AY1 AXR|promise P R AA1 M IX S|promised P R AA1 M IX S T|swear S W EH1 R|world W ER1 L D|man M AE1 N|men M EH1 N|one's W AH1 N Z|boy B OY1|girl G ER1 L|toy T OY1|toys T OY1 Z|play P L EY1|played P L EY1 D|games G EY1 M Z|game G EY1 M|ho HH OW1|hello HH AX L OW1|goodbye G UH D B AY1|please P L IY1 Z|thank TH AE1 NG K|sorry S AA1 R IY|carry K AE1 R IY|carried K AE1 R IY D|heavy HH EH1 V IY|weight W EY1 T|grave G R EY1 V|graves G R EY1 V Z|bury B EH1 R IY|buried B EH1 R IY D|under AH1 N D AXR|beneath B IX N IY1 TH|above AX B AH1 V|through TH R UW1|between B IX T W IY1 N|against AX G EH1 N S T|together T AX G EH1 DH AXR|alone AX L OW1 N|own OW1 N|self S EH1 L F|yourself Y AO R S EH1 L F|myself M AY S EH1 L F|himself HH IH M S EH1 L F
dear D IY1 R|sun S AH1 N|miller M IH1 L AXR|dog D AO1 G|anna AE1 N AX|lied L AY1 D|letter L EH1 T AXR|letters L EH1 T AXR Z|believe B IX L IY1 V|believes B IX L IY1 V Z|theirs DH EH1 R Z|wren R EH1 N|aged EY1 JH D|fewer F Y UW1 AXR|anyway EH1 N IY W EY|towards T AX W AO1 R D Z|leave L IY1 V|leaving L IY1 V IX NG|listen L IH1 S IX N|listened L IH1 S IX N D|listening L IH1 S IX N IX NG|sure SH UH1 R|reason R IY1 Z IX N|thing TH IH1 NG|things TH IH1 NG Z|today T AX D EY1|everybody EH1 V R IY B AA D IY|street S T R IY1 T|whole HH OW1 L|way W EY1|ways W EY1 Z|put P UH1 T|step S T EH1 P|flinch F L IH1 N CH|flinched F L IH1 N CH T|blow B L OW1|wind W IH1 N D|tire T AY1 AXR|move M UW1 V|moved M UW1 V D|moves M UW1 V Z|moving M UW1 V IX NG|finish F IH1 N IX SH|finished F IH1 N IX SH T|shadow SH AE1 D OW|shadows SH AE1 D OW Z|swallow S W AA1 L OW|swallows S W AA1 L OW Z|bottom B AA1 T AX M|save S EY1 V|boil B OY1 L|coat K OW1 T|helped HH EH1 L P T|follow F AA1 L OW|followed F AA1 L OW D|wall W AO1 L|reach R IY1 CH|earth ER1 TH|everywhere EH1 V R IY W EH R|missed M IH1 S T|miss M IH1 S|road R OW1 D|roads R OW1 D Z|arrive AX R AY1 V|walk W AO1 K|outrun AW T R AH1 N|off AO1 F|nobody N OW1 B AA D IY|offered AO1 F AXR D|favour F EY1 V AXR|favor F EY1 V AXR|set S EH1 T|clock K L AA1 K|staff S T AE1 F|room R UW1 M|backward B AE1 K W AXR D|backwards B AE1 K W AXR D Z|knock N AA1 K|guess G EH1 S|guessed G EH1 S T|guessing G EH1 S IX NG|skill S K IH1 L|noise N OY1 Z|stopped S T AA1 P T|wrong R AO1 NG|show SH OW1|showing SH OW1 IX NG|used Y UW1 Z D|workshop W ER1 K SH AA P|liked L AY1 K T|steady S T EH1 D IY|hm M AX M|firm F ER1 M|iron AY1 AXR N|kitchen K IH1 CH IX N|hard HH AA1 R D|harder HH AA1 R D AXR|standing S T AE1 N D IX NG|manners M AE1 N AXR Z|strange S T R EY1 N JH|mark M AA1 R K|very V EH1 R IY|clean K L IY1 N|disappointed D IH S AX P OY1 N T IX D|disappoint D IH S AX P OY1 N T|singed S IH1 N JH D|wear W EH1 R|hear HH IH1 R|heard HH ER1 D|rude R UW1 D|interrupt IH N T AX R AH1 P T|interrupted IH N T AX R AH1 P T IX D|table T EY1 B AX L|quietly K W AY1 IX T L IY|tomorrow T AX M AA1 R OW|done D AH1 N|touch T AH1 CH|touched T AH1 CH T|others AH1 DH AXR Z|ought AO1 T|lying L AY1 IX NG|odd AA1 D|mind M AY1 N D|gets G EH1 T S|nearly N IH1 R L IY|almost AO1 L M OW S T|bedtime B EH1 D T AY M|shh SH SH|well W EH1 L|ah AA1|deep D IY1 P|elf EH1 L F|elves EH1 L V Z|mend M EH1 N D|mended M EH1 N D IX D|send S EH1 N D|sending S EH1 N D IX NG|sent S EH1 N T|sew S OW1|sewed S OW1 D|thread TH R EH1 D|hole HH OW1 L|holds HH OW1 L D Z|holding HH OW1 L D IX NG|anyone EH1 N IY W AH N|blame B L EY1 M|begun B IX G AH1 N|forward F AO1 R W AXR D|already AO L R EH1 D IY|barely B EH1 R L IY|moment M OW1 M IX N T|closing K L OW1 Z IX NG|piece P IY1 S|pieces P IY1 S IX Z|part P AA1 R T|hungry HH AH1 NG G R IY|oh OW1|neat N IY1 T|neatly N IY1 T L IY|stone S T OW1 N|hush HH AH1 SH|meant M EH1 N T|stands S T AE1 N D Z|scratch S K R AE1 CH|round R AW1 N D|dream D R IY1 M|dreaming D R IY1 M IX NG|shut SH AH1 T|loud L AW1 D|loudly L AW1 D L IY|direction D ER EH1 K SH AX N|backs B AE1 K S|backed B AE1 K T|mistook M IX S T UH1 K|early ER1 L IY|tear T EH1 R|tore T AO1 R|torn T AO1 R N|lay L EY1|deal D IY1 L|aside AX S AY1 D|underlined AH1 N D AXR L AY N D|bleed B L IY1 D|bleeds B L IY1 D Z|high HH AY1|rises R AY1 Z IX Z|hook HH UH1 K|pull P UH1 L|pulls P UH1 L Z|land L AE1 N D|lands L AE1 N D Z|straight S T R EY1 T|line L AY1 N|lines L AY1 N Z|start S T AA1 R T|starts S T AA1 R T S|below B IX L OW1|past P AE1 S T|stroke S T R OW1 K|spend S P EH1 N D|spent S P EH1 N T|wide W AY1 D|along AX L AO1 NG|stick S T IH1 K|sticks S T IH1 K S|cut K AH1 T|cuts K AH1 T S|whatever W AH T EH1 V AXR|blocked B L AA1 K T|sideways S AY1 D W EY Z|opens OW1 P IX N Z|ground G R AW1 N D|stops S T AA1 P S|ticks T IH1 K S|aimed EY1 M D|somewhere S AH1 M W EH R|else EH1 L S|looks L UH1 K S|ring R IH1 NG|rings R IH1 NG Z|pass P AE1 S|passes P AE1 S IX Z|within W IX TH IH1 N|turns T ER1 N Z|throw TH R OW1|throws TH R OW1 Z|thrown TH R OW1 N|safe S EY1 F|safer S EY1 F AXR|answers AE1 N S AXR Z|answered AE1 N S AXR D|grab G R AE1 B|people P IY1 P AX L|anything EH1 N IY TH IH NG|mid M IH1 D|story S T AO1 R IY|least L IY1 S T|cups K AH1 P S|fight F AY1 T|fighting F AY1 T IX NG|air EH1 R|sound S AW1 N D|speed S P IY1 D|picture P IH1 K CH AXR|forgets F AXR G EH1 T S|endless EH1 N D L IX S|press P R EH1 S|sharpening SH AA1 R P IX N IX NG|crook K R UH1 K|often AO1 F IX N|learns L ER1 N Z|doing D UW1 IX NG|stuck S T AH1 K|folded F OW1 L D IX D|carrying K AE1 R IY IX NG|edge EH1 JH|village V IH1 L IX JH|otherwise AH1 DH AXR W AY Z|flame F L EY1 M|flames F L EY1 M Z|evening IY1 V N IX NG|blanket B L AE1 NG K IX T|armour AA1 R M AXR|armor AA1 R M AXR|both B OW1 TH|refuse R IX F Y UW1 Z|refused R IX F Y UW1 Z D|shepherd SH EH1 P AXR D|since S IH1 N S|telling T EH1 L IX NG|thumb TH AH1 M|thinks TH IH1 NG K S|choice CH OY1 S|hurt HH ER1 T|hurts HH ER1 T S|busy B IH1 Z IY|waits W EY1 T S|usual Y UW1 ZH UW AX L|mine M AY1 N|unread AH N R EH1 D|empty EH1 M P T IY|stomach S T AH1 M IX K|ashamed AX SH EY1 M D|son S AH1 N|daughter D AO1 T AXR|brother B R AH1 DH AXR|sister S IH1 S T AXR|baker B EY1 K AXR|smith S M IH1 TH|priest P R IY1 S T|hangs HH AE1 NG Z|hung HH AH1 NG|bitter B IH1 T AXR|taste T EY1 S T|tastes T EY1 S T S|bite B AY1 T|teeth T IY1 TH|eating IY1 T IX NG|ate EY1 T|ember EH1 M B AXR|embers EH1 M B AXR Z|glow G L OW1|storm S T AO1 R M|thunder TH AH1 N D AXR|dancer D AE1 N S AXR|mortal M AO1 R T AX L|guest G EH1 S T|welcome W EH1 L K AX M|visitor V IH1 Z IX T AXR|excuse IX K S K Y UW1 S|excuses IX K S K Y UW1 S IX Z|impatient IH M P EY1 SH IX N T|curious K Y UH1 R IY AX S|interesting IH1 N T R IX S T IX NG|improve IH M P R UW1 V|improved IH M P R UW1 V D|perhaps P AXR HH AE1 P S|indeed IH N D IY1 D|course K AO1 R S|though DH OW1|although AO L DH OW1|either IY1 DH AXR|neither N IY1 DH AXR|rather R AE1 DH AXR|quite K W AY1 T|such S AH1 CH|worth W ER1 TH|worthy W ER1 DH IY|spare S P EH1 R|spared S P EH1 R D|share SH EH1 R|shared SH EH1 R D|bow B AW1|bows B AW1 Z|sing S IH1 NG|sang S AE1 NG|song S AO1 NG|songs S AO1 NG Z|ringing R IH1 NG IX NG|strangers S T R EY1 N JH AXR Z|stranger S T R EY1 N JH AXR|yourselves Y AO R S EH1 L V Z|laid L EY1 D|lies L AY1 Z|sharp SH AA1 R P|dull D AH1 L|useless Y UW1 S L IX S|useful Y UW1 S F AX L|proper P R AA1 P AXR|properly P R AA1 P AXR L IY|struggle S T R AH1 G AX L|kick K IH1 K|kicking K IH1 K IX NG|inside IH N S AY1 D|outside AW T S AY1 D|room R UW1 M|space S P EY1 S|company K AH1 M P AX N IY|lonely L OW1 N L IY|friend F R EH1 N D|friends F R EH1 N D Z
hall HH AO1 L|halls HH AO1 L Z|bowed B AW1 D|worker W ER1 K AXR|workers W ER1 K AXR Z|dropped D R AA1 P T|drop D R AA1 P|somebody S AH1 M B AA D IY|raise R EY1 Z|raised R EY1 Z D|threw TH R UW1|heap HH IY1 P|greet G R IY1 T|sentence S EH1 N T IX N S|sentences S EH1 N T IX N S IX Z|star S T AA1 R|stars S T AA1 R Z|carve K AA1 R V|carved K AA1 R V D|saying S EY1 IX NG|puts P UH1 T S|throwing TH R OW1 IX NG|singing S IH1 NG IX NG|curse K ER1 S|curses K ER1 S IX Z|hrrngh HH ER1 NG|nnnnaughty N AO1 T IY|beard B IH1 R D|column K AA1 L AX M|snapped S N AE1 P T|crown K R AW1 N|spoon S P UW1 N|stairs S T EH1 R Z|window W IH1 N D OW|windows W IH1 N D OW Z|pocket P AA1 K IX T|button B AH1 T AX N|sorry S AA1 R IY|sleepy S L IY1 P IY|yawn Y AO1 N|lonely L OW1 N L IY|birthday B ER1 TH D EY|seventeenth S EH V IX N T IY1 N TH|twelfth T W EH1 L F TH|honest AA1 N IX S T|honestly AA1 N IX S T L IY|sir S ER1|knock N AA1 K|knocked N AA1 K T|reindeers R EY1 N D IH R Z|hoof HH UH1 F|hooves HH UH1 V Z|gallop G AE1 L AX P|above AX B AH1 V|below B IX L OW1|chosen CH OW1 Z IX N|choose CH UW1 Z|unlucky AH N L AH1 K IY|lucky L AH1 K IY|luck L AH1 K
pulled P UH1 L D|hat HH AE1 T|hats HH AE1 T S|pull P UH1 L|crooks K R UH1 K S|staffs S T AE1 F S|bells' B EH1 L Z|glass G L AE1 S|icicle AY1 S IX K AX L|avalanche AE1 V AX L AE N CH|pond P AA1 N D|drown D R AW1 N|drowned D R AW1 N D|swim S W IH1 M|deaf D EH1 F|ringing R IH1 NG IX NG|rang R AE1 NG|rung R AH1 NG
dasher D AE1 SH AXR|dancer D AE1 N S AXR|prancer P R AE1 N S AXR|vixen V IH1 K S IX N|comet K AA1 M IX T|cupid K Y UW1 P IX D|donner D AA1 N AXR|dunder D AH1 N D AXR|blitzen B L IH1 T S IX N|blixem B L IH1 K S IX M|hoofs HH UH1 F S
sewn S OW1 N|knitted N IH1 T IX D|guesses G EH1 S IX Z|without W IX DH AW1 T|lowered L OW1 AXR D|hrrgh HH ER1 G|bent B EH1 N T|neck N EH1 K|tune T UW1 N|thin TH IH1 N|seam S IY1 M|grow G R OW1|grown G R OW1 N|melts M EH1 L T S|melted M EH1 L T IX D|mends M EH1 N D Z
`;
const dict = Object.create(null);
for (const row of DICT.split(/[|\n]/)) {
  const s = row.trim(); if (!s) continue;
  const k = s.indexOf(' '); dict[s.slice(0, k).replace(/'/g, '')] = s.slice(k + 1).split(' ');
}
export function addWords(obj) { for (const k in obj) dict[k.toLowerCase().replace(/[^a-z]/g, '')] = obj[k].split(' '); }
export const hasWord = (w) => !!dict[w];

// Words the list does not know are read out letter group by letter group.
const RULES = [
  ['tion', 'SH AX N'], ['sion', 'ZH AX N'], ['ture', 'CH AXR'], ['ight', 'AY T'], ['ough', 'AO'], ['augh', 'AO'], ['eigh', 'EY'], ['tch', 'CH'], ['dge', 'JH'], ['sch', 'S K'],
  ['igh', 'AY'], ['air', 'EH R'], ['ear', 'IY R'], ['eer', 'IY R'], ['oor', 'AO R'], ['our', 'AW R'], ['ire', 'AY AXR'], ['are', 'EH R'], ['ore', 'AO R'], ['ure', 'Y UH R'],
  ['ch', 'CH'], ['sh', 'SH'], ['th', 'TH'], ['ph', 'F'], ['wh', 'W'], ['ck', 'K'], ['ng', 'NG'], ['qu', 'K W'], ['kn', 'N'], ['wr', 'R'], ['gh', 'G'], ['mb$', 'M'],
  ['ee', 'IY'], ['ea', 'IY'], ['ie', 'IY'], ['ei', 'EY'], ['ai', 'EY'], ['ay', 'EY'], ['ey', 'IY'], ['oa', 'OW'], ['oo', 'UW'], ['ou', 'AW'], ['ow', 'OW'], ['oi', 'OY'], ['oy', 'OY'], ['au', 'AO'], ['aw', 'AO'], ['ew', 'UW'], ['ue', 'UW'],
  ['ar', 'AA R'], ['er', 'ER'], ['ir', 'ER'], ['or', 'AO R'], ['ur', 'ER'], ['le$', 'AX L'], ['es$', 'IX Z'], ['ed$', 'D'], ['y$', 'IY'],
  ['bb', 'B'], ['cc', 'K'], ['dd', 'D'], ['ff', 'F'], ['gg', 'G'], ['ll', 'L'], ['mm', 'M'], ['nn', 'N'], ['pp', 'P'], ['rr', 'R'], ['ss', 'S'], ['tt', 'T'], ['zz', 'Z'],
  ['ce', 'S'], ['ci', 'S IH'], ['cy', 'S IY'], ['ge$', 'JH'],
];
const ONE = { b: 'B', c: 'K', d: 'D', f: 'F', g: 'G', h: 'HH', j: 'JH', k: 'K', l: 'L', m: 'M', n: 'N', p: 'P', r: 'R', s: 'S', t: 'T', v: 'V', w: 'W', x: 'K S', y: 'IH', z: 'Z', a: 'AE', e: 'EH', i: 'IH', o: 'AA', u: 'AH' };
const LONG = { a: 'EY', e: 'IY', i: 'AY', o: 'OW', u: 'UW' };
function spell(w) {
  // try simple endings of known words first
  for (const [suf, add] of [['s', null], ['ing', 'IX NG'], ['ed', null], ['er', 'AXR'], ['ly', 'L IY'], ['less', 'L IX S'], ['ness', 'N IX S']]) {
    if (!w.endsWith(suf) || w.length < suf.length + 2) continue;
    const stem = w.slice(0, -suf.length);
    const base = dict[stem] || dict[stem + 'e'] || (stem.at(-1) === stem.at(-2) ? dict[stem.slice(0, -1)] : null);
    if (!base) continue;
    const last = base[base.length - 1].replace(/\d/, ''), vl = 'P T K F TH S SH CH'.split(' ').includes(last);
    let end = add;
    if (suf === 's') end = /^(S|Z|SH|CH|JH)$/.test(last) ? 'IX Z' : vl ? 'S' : 'Z';
    if (suf === 'ed') end = /^(T|D)$/.test(last) ? 'IX D' : vl ? 'T' : 'D';
    return base.concat(end.split(' '));
  }
  const out = []; let i = 0, stressed = false;
  while (i < w.length) {
    let hit = null;
    for (const [g, p] of RULES) {
      const end = g.endsWith('$'), s = end ? g.slice(0, -1) : g;
      if (w.startsWith(s, i) && (!end || i + s.length === w.length) && !(end && i === 0)) { hit = [s.length, p]; break; }
    }
    if (!hit) {
      const c = w[i];
      if (c === 'e' && i === w.length - 1 && i > 1) { i++; continue; }
      if (LONG[c] && /^[^aeiouwxy]e$/.test(w.slice(i + 1))) hit = [1, LONG[c]];
      else hit = [1, ONE[c] || ''];
    }
    for (let p of hit[1].split(' ')) { if (!p) continue; if (PH[p]?.t === 'v' && !stressed && p !== 'AX' && p !== 'IX' && p !== 'AXR') { p += '1'; stressed = true; } out.push(p); }
    i += hit[0];
  }
  return out;
}
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = ',,twenty,thirty,forty,fifty,sixty,seventy,eighty,ninety'.split(',');
export function numberWords(n) {
  n = Math.floor(Math.abs(n));
  if (n < 20) return ONES[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : '');
  if (n < 1000) return ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' and ' + numberWords(n % 100) : '');
  return numberWords(Math.floor(n / 1000)) + ' thousand' + (n % 1000 ? ' ' + numberWords(n % 1000) : '');
}

const LIGHT = new Set('a the an and or but of to in on at by for from with as is are was were be been am i you he she it we they me him her us them my your his its our their this that these those there do does did have has had will would shall should can could may might if then than so up into im ive ill id youre youve youll hes theyre some till'.split(' '));

// "You rolled *left*, eleven times..." -> [{ word, ph:[{p,s}], emph, light, pause, end }]
// *stars* or ALL CAPS stress a word; , ; : - . ... ? ! shape the pauses and the melody.
export function parseText(text) {
  const out = [];
  const src = text.replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d"]/g, '').replace(/\u2026/g, '...').replace(/[\u2013\u2014]/g, ' - ').replace(/\d+/g, (d) => numberWords(+d));
  const re = /(\*?)([A-Za-z][A-Za-z']*)(\*?)|(\.\.\.|[.,;:!?]|\s-\s)/g; let m;
  while ((m = re.exec(src))) {
    if (m[2]) {
      const raw = m[2], w = raw.toLowerCase().replace(/[^a-z]/g, '');
      const emph = !!(m[1] || m[3] || (raw.length > 1 && raw === raw.toUpperCase() && /[A-Z]{2}/.test(raw)));
      const ph = (dict[w] || spell(w)).map((s) => ({ p: s.replace(/\d/, ''), s: s.endsWith('1') ? 1 : 0 }));
      out.push({ word: raw, ph, emph, light: LIGHT.has(w) && !emph, pause: 0, end: '' });
    } else if (out.length) {
      const k = m[4].trim(), last = out[out.length - 1];
      last.end = k;
      last.pause = k === '...' ? 0.62 : k === '.' || k === '!' || k === '?' ? 0.42 : k === '-' ? 0.3 : 0.22;
    }
  }
  if (out.length) { const l = out[out.length - 1]; if (!l.end) l.end = '.'; l.last = true; }
  return out;
}
