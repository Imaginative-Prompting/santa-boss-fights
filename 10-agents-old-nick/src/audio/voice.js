// Santa's throat. A formant speech synthesiser written for this game: text -> phonemes -> a vocal tract 25% longer than a man's.
import { LEX } from './lexicon.js';
export const VOICE_RATE = 24000;
const SR = VOICE_RATE;

// vowels and glides: [F1,F2,F3, ms] (two rows = diphthong)
const V = {
  IY: [[285, 2250, 2950, 120]], IH: [[400, 1950, 2550, 85]], EH: [[540, 1800, 2480, 105]], AE: [[670, 1690, 2430, 140]], AA: [[720, 1120, 2440, 150]], AO: [[570, 850, 2410, 150]],
  UH: [[440, 1030, 2240, 85]], UW: [[310, 900, 2240, 125]], AH: [[620, 1220, 2450, 95]], AX: [[500, 1420, 2450, 55]], ER: [[480, 1330, 1680, 135]],
  EY: [[490, 1800, 2520, 85], [330, 2180, 2800, 75]], OW: [[550, 980, 2400, 90], [390, 770, 2330, 85]], AY: [[690, 1200, 2500, 105], [390, 1950, 2550, 80]], AW: [[690, 1260, 2500, 105], [420, 900, 2350, 80]], OY: [[550, 880, 2400, 105], [360, 1880, 2500, 80]],
};
// consonants: kind, formant locus, ms, noise [centre, bandwidth, amount]
const C = {
  W: ['g', 300, 620, 2200, 62], Y: ['g', 270, 2150, 2950, 55], R: ['g', 330, 1080, 1420, 68], L: ['g', 360, 1000, 2750, 62],
  M: ['n', 270, 950, 2200, 72], N: ['n', 270, 1550, 2550, 62], NG: ['n', 270, 2050, 2650, 78],
  F: ['f', 340, 1000, 2200, 95, [6800, 6000, 0.16]], TH: ['f', 340, 1350, 2550, 85, [6200, 5500, 0.14]], S: ['f', 330, 1600, 2600, 105, [6300, 2300, 0.52]], SH: ['f', 330, 1800, 2500, 112, [3300, 1700, 0.62]], HH: ['h', 0, 0, 0, 66],
  V: ['v', 290, 1000, 2250, 62, [6500, 6000, 0.07]], DH: ['v', 300, 1350, 2550, 46, [6000, 5500, 0.05]], Z: ['v', 290, 1600, 2600, 78, [6300, 2300, 0.26]], ZH: ['v', 290, 1800, 2500, 75, [3300, 1700, 0.30]],
  P: ['p', 230, 850, 2200, 74, [1100, 1600, 0.45], 42], T: ['p', 230, 1700, 2650, 66, [4600, 2800, 0.62], 46], K: ['p', 230, 1950, 2300, 72, [0, 1100, 0.62], 50],
  B: ['b', 230, 850, 2200, 64, [900, 1500, 0.22], 10], D: ['b', 230, 1700, 2650, 54, [4000, 2800, 0.28], 12], G: ['b', 230, 1950, 2300, 62, [0, 1100, 0.32], 16],
};
const MOOD = {
  calm:    { f0: 74, range: 17, rate: 1.24, growl: 0.32, breath: 0.16, tense: 0.62, voice: 1, scale: 0.83, gain: 1.0 },
  angry:   { f0: 92, range: 30, rate: 1.04, growl: 0.62, breath: 0.24, tense: 0.85, voice: 1, scale: 0.85, gain: 1.15 },
  whisper: { f0: 62, range: 8, rate: 1.34, growl: 0.2, breath: 0.85, tense: 0.3, voice: 0.12, scale: 0.86, gain: 0.95 },
  roar:    { f0: 122, range: 46, rate: 1.34, growl: 0.95, breath: 0.42, tense: 0.95, voice: 1, scale: 0.87, gain: 1.3 },
};
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' '), TENS = '. . twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
function num(n) { n = Math.floor(n); if (n < 20) return ONES[n]; if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : ''); if (n < 1000) return ONES[Math.floor(n / 100)] + ' hundred' + (n % 100 ? ' and ' + num(n % 100) : ''); return num(n / 1000) + ' thousand' + (n % 1000 ? ' ' + num(n % 1000) : ''); }

// ------------------------------------------------------------------ letters -> phonemes (only for words the lexicon doesn't know)
const R = `tion=SH AX N|sion=ZH AX N|ture=CH ER|ough=AO|augh=AO|eigh=EY|igh=AY|tch=CH|dge=JH|sch=S K|ck=K|ch=CH|sh=SH|th=TH|ph=F|wh=W|qu=K W|ng$=NG|nk=NG K|kn^=N|wr^=R|gh=|mb$=M|ss=S|ll=L|tt=T|ff=F|pp=P|bb=B|dd=D|gg=G|nn=N|mm=M|rr=R|zz=Z|cc=K|
ee=IY|ea=IY|oo=UW|ou=AW|ow=OW|oi=OY|oy=OY|ai=EY|ay=EY|au=AO|aw=AO|ew=UW|ie=IY|ei=IY|oa=OW|ue=UW|ui=UW|ey$=IY|ar=AA R|er=ER|ir=ER|ur=ER|or=AO R|le$=AX L|ed$=D|es$=Z|y$=IY|e$=|ing$=IH NG|a=AE|e=EH|i=IH|o=AA|u=AH|y=IH|b=B|c=K|d=D|f=F|g=G|h=HH|j=JH|k=K|l=L|m=M|n=N|p=P|r=R|s=S|t=T|v=V|w=W|x=K S|z=Z`.replace(/\n/g, '').split('|').map(r => { const [a, b] = r.split('='); return [a.replace(/[\^$]/g, ''), b ? b.split(' ') : [], a.includes('^'), a.includes('$')]; });
const isV = p => p in V;
function lts(w) {
  const out = []; let i = 0; const magic = /[^aeiou][aeiou][^aeiouwxy]es?$/.test(w); const long = { a: 'EY', i: 'AY', o: 'OW', u: 'UW', e: 'IY' };
  while (i < w.length) {
    if (magic && i === w.replace(/s$/, '').length - 3 && long[w[i]]) { out.push(long[w[i]]); i++; continue; }
    if (w[i] === 'c' && /[eiy]/.test(w[i + 1] || '')) { out.push('S'); i++; continue; }
    let hit = null; for (const r of R) if (w.startsWith(r[0], i) && (!r[2] || i === 0) && (!r[3] || i + r[0].length === w.length)) { hit = r; break; }
    if (!hit) { i++; continue; } out.push(...hit[1]); i += hit[0].length;
  }
  const k = out.findIndex(isV); if (k >= 0) out[k] += '1'; return out;
}
function word(w) {
  if (LEX[w]) return LEX[w].split(' ');
  let m;
  if ((m = w.match(/^(.+)'s$/)) || (m = w.match(/^(.+[^s])s$/))) { if (LEX[m[1]]) { const p = LEX[m[1]].split(' '), l = p[p.length - 1].replace(/\d/, ''); return p.concat(/^(S|Z|SH|CH|JH)$/.test(l) ? ['IH', 'Z'] : /^(P|T|K|F|TH)$/.test(l) ? ['S'] : ['Z']); } }
  if ((m = w.match(/^(.+)ing$/)) && (LEX[m[1]] || LEX[m[1] + 'e'])) return (LEX[m[1]] || LEX[m[1] + 'e']).split(' ').concat(['IH', 'NG']);
  if ((m = w.match(/^(.+)ed$/)) && (LEX[m[1]] || LEX[m[1] + 'e'])) { const p = (LEX[m[1]] || LEX[m[1] + 'e']).split(' '), l = p[p.length - 1].replace(/\d/, ''); return p.concat(/^[TD]$/.test(l) ? ['IH', 'D'] : /^(P|K|S|SH|CH|F|TH)$/.test(l) ? ['T'] : ['D']); }
  if ((m = w.match(/^(.+)ly$/)) && LEX[m[1]]) return LEX[m[1]].split(' ').concat(['L', 'IY']);
  return lts(w);
}
const WEAK = new Set('a an the of to and in on at for from is are was were be been am i you your my me he his him it its that as but or so with by do does did have has had will would can could than then them they their this'.split(' '));
export function phonemes(text) {
  const t = text.toLowerCase().replace(/[’`]/g, "'").replace(/\d+/g, n => ' ' + num(+n) + ' ').replace(/%/g, ' percent '); const out = [];
  const tok = t.match(/[a-z][a-z']*|\.\.\.|[.,!?;:\u2014\u2013-]|…/g) || [];
  tok.forEach((k) => {
    if (/^[a-z]/.test(k)) out.push({ w: k, p: word(k.replace(/^'|'$/g, '')), weak: WEAK.has(k) });
    else out.push({ pause: /^(\.\.\.|…)$/.test(k) ? 430 : /[.!?]/.test(k) ? 330 : /[,;:]/.test(k) ? 190 : 150, q: k === '?', x: k === '!' });
  });
  return out;
}

// ------------------------------------------------------------------ the plan: a row of sounds with targets, times and pitch
const cache = new Map();
export function planSpeech(text, mood = 'calm') {
  const key = mood + '|' + text; if (cache.has(key)) return cache.get(key);
  const M = MOOD[mood] || MOOD.calm, W = phonemes(text), seg = []; let hs = 17; for (let i = 0; i < text.length; i++) hs = (Math.imul(hs, 31) + text.charCodeAt(i)) | 0; const vary = () => { hs = (Math.imul(hs, 1103515245) + 12345) & 0x7fffffff; return hs / 1073741824 - 1; }; const add = (o) => { seg.push(o); return o; };
  add({ k: 'sil', d: 30, F: [500, 1400, 2450] });
  if (text.length > 26 && mood !== 'whisper') { add({ k: 'in', F: [560, 1500, 2500], d: 230, a: 0.16 }); add({ k: 'in', F: [480, 1350, 2400], d: 120, a: 0.30 }); add({ k: 'sil', d: 70, F: [500, 1400, 2450] }); }
  // phrases for the melody
  let phrase = []; const phrases = []; for (const w of W) { phrase.push(w); if (w.pause) { phrases.push(phrase); phrase = []; } } if (phrase.length) phrases.push(phrase);
  for (const ph of phrases) {
    const words = ph.filter(w => w.p), end = ph.find(w => w.pause) || { pause: 60 }; const nW = words.length;
    words.forEach((w, wi) => {
      const last = wi === nW - 1, P = w.p.map(x => ({ n: x.replace(/\d/, ''), s: /1/.test(x) })); if (!P.some(x => x.s) && !w.weak) { const f = P.find(x => isV(x.n)); if (f) f.s = true; }
      let lv = -1; P.forEach((x, i) => { if (isV(x.n)) lv = i; });
      const pos = nW > 1 ? wi / (nW - 1) : 0.5, base = 1 - 0.16 * pos;                                  // the voice sinks along the phrase
      P.forEach((x, i) => {
        const nx = P[i + 1] || (words[wi + 1] ? { n: words[wi + 1].p[0].replace(/\d/, '') } : { n: '' }), acc = x.s && !w.weak;
        if (isV(x.n)) {
          const st = V[x.n], len = (acc ? 1.22 : w.weak ? 0.74 : 0.92) * (last && i === lv ? 1.5 : 1) * (/^(P|T|K|CH|F|S|TH)$/.test(nx.n) ? 0.88 : 1.05) * M.rate * (1 + 0.10 * vary()); const lift = acc ? 0.15 + 0.07 * vary() + (wi === 0 ? 0.05 : 0) : -0.03 + 0.02 * vary();
          st.forEach((f, j) => { let p = base + lift - (acc && j ? 0.05 : 0); if (last && i >= lv) p = end.q ? (j || st.length === 1 ? 1.32 : 1.05) : end.x ? 0.98 : 0.80; add({ k: 'v', F: f, d: f[3] * len, a: acc ? 1 : w.weak ? 0.72 : 0.86, p }); });
        } else {
          if (x.n === 'CH' || x.n === 'JH') { const v = x.n === 'JH'; add({ k: 'cl', F: [230, 1750, 2550], d: 48, v: v ? 0.35 : 0, p: base }); add({ k: 'fr', F: [320, 1850, 2500], d: v ? 62 : 88, N: [3300, 1800, v ? 0.42 : 0.62], v: v ? 0.4 : 0, p: base }); return; }
          const c = C[x.n]; if (!c) return; const K = c[0], d = c[4] * (acc ? 1 : 0.95) * (0.55 + 0.45 * M.rate), F = [c[1], c[2], c[3]];
          if (K === 'g') add({ k: 'g', F: x.n === 'L' && !isV(nx.n) ? [450, 820, 2650] : F, d, a: 0.72, p: base });
          else if (K === 'n') add({ k: 'n', F, d: d * (last && i === P.length - 1 ? 1.35 : 1), a: 0.5, p: base * (last && i > lv ? 0.84 : 1) });
          else if (K === 'f') add({ k: 'fr', F, d: d * (last && i === P.length - 1 ? 1.15 : 1), N: c[5], v: 0, p: base });
          else if (K === 'v') add({ k: 'fr', F, d, N: c[5], v: 0.5, p: base * (last && i > lv ? 0.84 : 1) });
          else if (K === 'h') { const f = isV(nx.n) ? V[nx.n][0] : [500, 1400, 2450]; add({ k: 'h', F: [f[0], f[1], f[2]], d: d * (mood === 'roar' ? 1.4 : 1), p: base }); }
          else {
            const vf = isV(nx.n) ? V[nx.n][0][1] : 1700, bc = c[5][0] || Math.min(3000, Math.max(1150, vf * 1.12)), S = P[i - 1] && P[i - 1].n === 'S'; const loc = c[5][0] ? F : [230, bc, Math.max(2200, bc * 1.15)];
            add({ k: 'cl', F: loc, d: d * (P[i - 1] && !isV(P[i - 1].n) ? 0.62 : 1), v: K === 'b' ? 0.32 : 0, p: base }); add({ k: 'bu', F: loc, d: 13, N: [bc, c[5][1], c[5][2]], v: K === 'b' ? 0.3 : 0, p: base });
            if (K === 'p' && !S) add({ k: 'h', F: isV(nx.n) ? [V[nx.n][0][0] * 0.8, vf, V[nx.n][0][2]] : loc, d: c[6] * (acc || isV(nx.n) ? 1 : 0.5), N: [bc, c[5][1] * 1.4, c[5][2] * 0.35], p: base });
          }
        }
      });
      if (!last && !w.weak && mood !== 'angry') add({ k: 'sil', d: 14 * M.rate, F: seg[seg.length - 1].F, p: base });
    });
    add({ k: 'sil', d: end.pause * (0.6 + 0.4 * M.rate), F: [500, 1400, 2450], p: 0.8 });
  }
  let t = 0; for (const s of seg) { s.t = t; t += s.d / 1000; }
  const r = { seg, duration: t + 0.25, mood, text }; cache.set(key, r); if (cache.size > 300) cache.delete(cache.keys().next().value); return r;
}

// ------------------------------------------------------------------ the sound
function smooth(x, w) { const n = x.length, y = new Float32Array(n); for (let k = 0; k < 2; k++) { let s = 0; const src = k ? y.slice() : x; for (let i = -w; i <= w; i++) s += src[Math.min(n - 1, Math.max(0, i))]; for (let i = 0; i < n; i++) { y[i] = s / (2 * w + 1); s += src[Math.min(n - 1, i + w + 1)] - src[Math.max(0, i - w)]; } } return y; }
function pass(plan, M, o) {
  const hop = 60, nF = Math.ceil(plan.duration * SR / hop) + 2, n = Math.floor(plan.duration * SR), out = new Float32Array(n);
  const mk = () => new Float32Array(nF), f1 = mk(), f2 = mk(), f3 = mk(), av = mk(), ah = mk(), af = mk(), nc = mk(), nb = mk(), pi = mk(), nas = mk(); let si = 0;
  let lastN = [4000, 3000];
  for (let i = 0; i < nF; i++) {
    const t = i * hop / SR; while (si < plan.seg.length - 1 && t >= plan.seg[si].t + plan.seg[si].d / 1000) si++; const s = plan.seg[si];
    f1[i] = s.F[0]; f2[i] = s.F[1]; f3[i] = s.F[2]; pi[i] = s.p || 0.85; if (s.N) lastN = s.N; nc[i] = lastN[0]; nb[i] = lastN[1];
    if (s.k === 'v' || s.k === 'g' || s.k === 'n') { av[i] = s.a; ah[i] = 0.10; } if (s.k === 'n') nas[i] = 1;
    if (s.k === 'cl') { av[i] = s.v * 0.5; f1[i] = 200; } if (s.k === 'fr') { av[i] = s.v; af[i] = s.N[2]; } if (s.k === 'bu') { af[i] = s.N[2] * 1.5; av[i] = s.v; } if (s.k === 'in') ah[i] = s.a; if (s.k === 'h') { ah[i] = 0.75; if (s.N) af[i] = s.N[2]; }
  }
  const ms = k => Math.max(1, Math.round(k / 1000 * SR / hop / 4)); const F1 = smooth(f1, ms(46)), F2 = smooth(f2, ms(62)), F3 = smooth(f3, ms(62)), AV = smooth(av, ms(22)), AH = smooth(ah, ms(18)), AF = smooth(af, ms(9)), PI = smooth(pi, ms(150)), NA = smooth(nas, ms(20));
  let seed = 1234567 + (o.seed || 0); const rnd = () => (seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff) / 1073741824 - 1;
  const res = [0, 1, 2, 3, 4, 5].map(() => ({ a: 0, b: 0, c: 0, y1: 0, y2: 0 })); const set = (r, f, bw) => { f = Math.min(f, SR * 0.46); const q = Math.exp(-Math.PI * bw / SR); r.c = -q * q; r.b = 2 * q * Math.cos(2 * Math.PI * f / SR); r.a = 1 - r.b - r.c; };
  const nr = { a: 0, b: 0, c: 0, y1: 0, y2: 0, z1: 0, z2: 0 }; let wob = 0, wobT = 0, ph = 0, cyc = 0, per = 1, amp = 1, prevG = 0, nx1 = 0, lpn = 0, fry = 0, dc = 0; const sc = M.scale * o.scale, oq = 0.74 - 0.32 * M.tense;
  for (let i = 0; i < n; i++) {
    const fi = i / hop, k = Math.floor(fi), u = fi - k;
    if (i % 30 === 0) {
      const L = a => a[k] + (a[k + 1] - a[k]) * u, na = L(NA); set(res[0], L(F1) * sc * (1 - 0.1 * na), 62 + 70 * na + 40 * M.breath); set(res[1], L(F2) * sc, 88 + 160 * na); set(res[2], L(F3) * sc, 130 + 120 * na); set(res[3], 3350 * sc, 210); set(res[4], 4150 * sc, 280); set(res[5], 5200 * sc, 600);
      const c = nc[k] * (0.9 + 0.1 * sc), b = nb[k]; set(nr, c, b); nr.g = (1 - Math.exp(-Math.PI * b / SR)) * 1.8;
    }
    if (i % 240 === 0) { wobT += (rnd() * 0.055 - wobT) * 0.09; } wob += (wobT - wob) * 0.004;
    const v = (AV[k] + (AV[k + 1] - AV[k]) * u) * M.voice, h = AH[k] + (AH[k + 1] - AH[k]) * u, fr = AF[k] + (AF[k + 1] - AF[k]) * u, t = i / SR;
    const f0 = (M.f0 + M.range * ((PI[k] + (PI[k + 1] - PI[k]) * u) - 0.88) * 3.2) * o.pitch * (1 + 0.010 * Math.sin(t * 29.3) + wob);
    ph += f0 * per / SR; if (ph >= 1) { ph -= 1; cyc++; per = 1 + rnd() * (0.008 + 0.03 * M.growl); amp = (1 + rnd() * (0.05 + 0.22 * M.growl)) * (cyc & 1 ? 1 - 0.42 * M.growl : 1); }
    const g = ph < oq ? Math.sin(Math.PI * ph / oq) * (ph / oq) : 0, dg = (g - prevG) * SR / f0 * 0.16; prevG = g; const w = rnd(); lpn += (w - lpn) * 0.45;
    let x = dg * amp * v + lpn * (h * 0.55 + v * M.breath * (0.35 + (ph < oq ? 0.65 : 0))) * 0.9 * (o.breath || 1);
    for (let j = 0; j < 6; j++) { const r = res[j], y = r.a * x + r.b * r.y1 + r.c * r.y2; r.y2 = r.y1; r.y1 = y; x = y; }
    const n1 = nr.g * w + nr.b * nr.y1 + nr.c * nr.y2; nr.y2 = nr.y1; nr.y1 = n1; const ny = nr.g * n1 * 1.5 + nr.b * nr.z1 + nr.c * nr.z2; nr.z2 = nr.z1; nr.z1 = ny; const hf = ny - nx1 * 0.35; nx1 = ny;
    out[i] = x * 1.0 + hf * fr * 0.4 * (M.voice < 0.5 ? 1.25 : 1);
  }
  return out;
}
function rms(x) { let s = 0, c = 0; for (let i = 0; i < x.length; i++) { const a = x[i] * x[i]; if (a > 1e-7) { s += a; c++; } } return Math.sqrt(s / Math.max(1, c)) || 1; }
export function speak(text, mood = 'calm') {
  const M = MOOD[mood] || MOOD.calm, plan = planSpeech(text, mood), n = Math.floor(plan.duration * SR), y = new Float32Array(n);
  const layers = [[1, { pitch: 1, scale: 1, seed: 1 }, 0], [0.42, { pitch: 1.012, scale: 0.93, seed: 7 }, 310], [mood === 'whisper' ? 0.15 : 0.5, { pitch: 0.5, scale: 0.88, seed: 13 }, 120]];
  for (const [g, o, off] of layers) { const a = pass(plan, M, o), k = g * 0.17 / rms(a); for (let i = off; i < n; i++) y[i] += a[i - off] * k; }
  if (mood === 'calm' || mood === 'angry') { const a = pass(plan, MOOD.whisper, { pitch: 1, scale: 1.02, seed: 21, breath: 1.2 }), k = 0.055 / rms(a); for (let i = 0; i < n; i++) y[i] += a[i] * k; }
  let hp = 0, px = 0, pk = 0, sh = 0; for (let i = 0; i < n; i++) { hp = 0.988 * (hp + y[i] - px); px = y[i]; sh += (hp - sh) * 0.26; const br = hp + (hp - sh) * 1.9; y[i] = Math.tanh(br * 1.55 * M.gain); pk = Math.max(pk, Math.abs(y[i])); }
  const g = 0.9 / (pk || 1), fd = Math.min(n, SR * 0.05); for (let i = 0; i < n; i++) y[i] *= g * Math.min(1, (n - i) / fd); return y;
}
