# The score of OLD NICK. Composed and synthesised here: python3 tools/audio/music.py [cue ...]
# Every fight cue is three stems (base / rise / full) that the game fades by how hot the fight is.
import sys, os, json, subprocess
sys.path.insert(0, os.path.dirname(__file__))
from dsp import *
import sfx as X
from multiprocessing import Pool
OUT = X.OUT; PRE = 0.5
hz = lambda p: 440 * 2 ** ((p - 69) / 12)
NAMES = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
def P(s):
    """'D4' 'Bb3' 'C#5' -> midi"""
    k = NAMES[s[0]]; i = 1
    while s[i] in '#b': k += 1 if s[i] == '#' else -1; i += 1
    return k + 12 * (int(s[i:]) + 1)
CH = {'Dm': (2, 5, 9), 'Bb': (10, 2, 5), 'Gm': (7, 10, 2), 'A': (9, 1, 4), 'F': (5, 9, 0), 'Eo': (4, 7, 10), 'C': (0, 4, 7), 'Eb': (3, 7, 10), 'D': (2, 6, 9), 'G': (7, 11, 2), 'Bm': (11, 2, 6), 'Em': (4, 7, 11), 'Asus': (9, 2, 4), 'A7': (9, 1, 4, 7), 'F#m': (6, 9, 1)}
def near(pc, lo):  # lowest note of pitch class pc at or above lo
    return lo + (pc - lo) % 12
_C = {}
def cached(fn):
    def w(*a, v=0):
        k = (fn.__name__, a, v)
        if k not in _C: _C[k] = fn(*a, rng(X.hash_(repr(k)))).astype(np.float32)
        return _C[k]
    return w
def drift(n, r, cents=6, rate=1.5):
    k = max(2, int(n / SR * rate) + 3); return np.interp(np.linspace(0, k - 1, n), np.arange(k), r.normal(0, cents, k))
def section(p, dur, r, voices, det, vibc, vibr=5.6, onset=.25):
    n = N(dur); out = np.zeros((2, n)); t = T(n); vo = np.clip((t - onset * .4) / (onset + 1e-3), 0, 1)
    for i in range(voices):
        c = r.normal(0, det) + drift(n, r, det * .5) + vibc * r.uniform(.6, 1.3) * vo * np.sin(2 * np.pi * vibr * r.uniform(.9, 1.12) * t + r.uniform(0, 6.3))
        y = saw(hz(p) * 2 ** (c / 1200), ph=r.random()); k = r.integers(0, N(.012) + 1); y = np.concatenate([np.zeros(k), y[:n - k]]); a = r.uniform(.15, .85); out[0] += y * np.cos(a * np.pi / 2); out[1] += y * np.sin(a * np.pi / 2)
    return out / np.sqrt(voices)
def adsr(n, a, rel, sus=1.0, d=.2):
    t = T(n); L = n / SR; e = np.minimum(1, t / a) ** 1.3 * (sus + (1 - sus) * np.exp(-np.maximum(0, t - a) / d)); return e * np.clip((L - t) / rel, 0, 1) ** 1.5
def eq(x, *peaks, sh=None):
    y = x.copy()
    for f, q, g in peaks: 
        b, a = signal.iirpeak(f, q, fs=SR); y = y + g * signal.lfilter(b, a, x, axis=-1)
    return y
F2 = lambda x, fn, *a: np.stack([fn(x[0], *a), fn(x[1], *a)])
@cached
def st_sus(p, dur, dyn, r):
    d = dur + .28; x = section(p, d, r, 9, 7, 13 if p > 50 else 7); n = x.shape[1]; cut = (1500 + 4200 * dyn) * (1 if p > 55 else .62)
    x = eq(F2(x, lp, cut, 2), (290, 2, .5), (520, 2, .4), (1050, 2, .5), (2800, 2.5, .8 * dyn)); nz = np.stack([bp(noise(n, r), 1800, 6000, 1) for _ in range(2)]) * .05 * dyn; return (x * .5 + nz) * adsr(n, .16 - .08 * dyn, .3)
@cached
def st_trem(p, dur, dyn, r):
    x = st_sus(p, dur, dyn, v=int(r.integers(99))); n = x.shape[1]; m = .35 + .65 * np.abs(np.sin(np.pi * np.cumsum(13 + drift(n, r, .8, 4)) / SR)) ** .7; return x * m
@cached
def st_spic(p, dyn, r):
    d = .34 if p < 50 else .26; x = section(p, d, r, 7, 6, 0); n = x.shape[1]; t = T(n); hi = F2(x, lp, (2600 + 4800 * dyn) * (1 if p > 55 else .75), 2); lo = F2(x, lp, 900, 2)
    e1 = np.minimum(1, t / .006) * np.exp(-t / .045); e2 = np.minimum(1, t / .008) * np.exp(-t / (.10 if p < 50 else .075)); y = eq(hi * e1 * 1.1 + lo * e2, (300, 2, .4), (560, 2, .4), (1150, 2, .4), (2700, 2, .5 * dyn))
    y += np.stack([bp(noise(n, r), 1500, 7000, 1) for _ in range(2)]) * .22 * dyn * np.exp(-t / .016) * np.minimum(1, t / .002); return fadeout(y, .05) * .75
@cached
def brass(p, dur, dyn, r):
    d = dur + .18; n = N(d); t = T(n); out = np.zeros((2, n)); env = adsr(n, .055 - .025 * dyn, .22, .72, .25); sc = -45 * np.exp(-t / .035)
    for i in range(6):
        y = saw(hz(p) * 2 ** ((r.normal(0, 5) + drift(n, r, 3, 3) + sc) / 1200), ph=r.random()); a = r.uniform(.25, .8); out[0] += y * np.cos(a * np.pi / 2); out[1] += y * np.sin(a * np.pi / 2)
    out /= 2.6; b0 = np.array([300, 700, 1400, 2800, 5200]); cut = 380 + (900 + 4300 * dyn) * env ** 1.7; w = [np.clip(1 - np.abs(np.log2(cut / c)) / 1.05, 0, 1) for c in b0]; s = sum(w) + 1e-6
    y = sum(F2(out, lp, c, 3) * (k / s) for c, k in zip(b0, w)); y = eq(y, (480, 1.5, .5), (1100, 1.5, .5 * dyn)); return np.tanh(y * env * (1 + 1.5 * dyn)) * .6
VO = dict(a=[(730, 9, 1), (1150, 10, .62), (2700, 16, .34), (3300, 18, .22)], o=[(430, 8, 1), (800, 10, .5), (2600, 16, .12), (3200, 18, .08)], u=[(330, 7, 1), (690, 9, .28), (2500, 16, .05)], e=[(480, 8, 1), (1800, 12, .5), (2600, 16, .34), (3400, 18, .16)])
@cached
def choir(p, dur, dyn, vow, r):
    d = dur + .45; x = section(p, d, r, 12, 10, 24, 5.4, .3); n = x.shape[1]; t = T(n); x = F2(x, lp, 900 + 2600 * dyn, 1); y = np.zeros_like(x); hi = 1.12 if p >= 62 else .97
    for ch in range(2):
        for f, q, g in VO[vow]:
            for s in (.96, 1.05): b, a = signal.iirpeak(f * hi * s, q * .55, fs=SR); y[ch] += g * signal.lfilter(b, a, x[ch])
        y[ch] += .06 * bp(noise(n, r), 1000, 5000, 1) * (.4 + dyn); y[ch] += .10 * lp(x[ch], 500)
    return y * adsr(n, .2 - .12 * dyn, .45) * .85
@cached
def ho(p, dyn, r):
    """the men of the choir, chanting his laugh"""
    n = N(.5); out = np.zeros((2, n)); 
    for i in range(9):
        k = N(r.uniform(0, .022)); q = hz(p) * 2 ** (r.normal(0, 14) / 1200); f = curve(n, [(0, q * .94), (.05, q * 1.02), (.3, q * .97), (.5, q * .8)]); s = glottal(f, r, .012, .08, .8); s = s / np.std(s) + .35 * noise(n, r); e = curve(n, [(0, 0), (.03, .3), (.06, 1), (.2, .75), (.36, .08), (.5, 0)])
        s = s * e; sc = r.uniform(.9, 1.06); y = np.zeros(n)
        for F, q2, g in [(540, 5, 1), (850, 7, .7), (2450, 12, .35), (3200, 12, .25)]: b, a = signal.iirpeak(F * sc, q2, fs=SR); y += g * signal.lfilter(b, a, s)
        y += .25 * bp(noise(n, r), 500, 2600, 1) * curve(n, [(0, 0), (.02, 1), (.06, .1), (.5, 0)]); y = np.concatenate([np.zeros(k), y[:n - k]]); a = r.uniform(.1, .9); out[0] += y * np.cos(a * np.pi / 2); out[1] += y * np.sin(a * np.pi / 2)
    return np.tanh(out * .4) * .8
@cached
def organ(p, dur, full, r):
    d = dur + .12; n = N(d); t = T(n); out = np.zeros((2, n)); ranks = [(.5, .6), (1, 1), (2, .6), (3, .32), (4, .4)] + ([(5, .16), (6, .24), (8, .26), (12, .12), (16, .08)] if full else [])
    for m, g in ranks:
        f = hz(p) * m
        if f > 9000: continue
        for ch in range(2):
            c = 2 ** (r.normal(0, 2.2) / 1200)
            for h, a in ((1, 1), (2, .42), (3, .2), (4, .1), (5, .05)):
                if f * h < 14000: out[ch] += g * a * np.sin(2 * np.pi * f * c * h * t + r.uniform(0, 6.3))
    ch = np.stack([bp(noise(n, r), min(hz(p) * 2, 5000), min(hz(p) * 8, 12000), 1) * np.exp(-t / .03) for _ in range(2)]); return (out + ch * .6) * adsr(n, .03, .1) * .22
@cached
def bellp(p, dur, bright, r): y = X.bell(hz(p), dur, r, bright, .75) * .5; return np.stack([y, np.roll(y, 31)])
@cached
def tine(p, r):
    """music box, a little out of tune with itself"""
    f = hz(p) * 2 ** (r.normal(0, 5) / 1200); n = N(1.9); y = modal(n, f * np.array([1, 2.003, 3.01, 5.42, 8.93]), [.75, .3, .16, .07, .02], [1, .22, .1, .3, .14], r, .0004) + .10 * bp(noise(n, r), 2500, 8000) * dec(n, .004); return np.stack([y, y]) * .5
@cached
def taiko(dyn, r):
    n = N(1.5); t = T(n); f = 52 + 48 * np.exp(-t / .035); y = osc(f) * ar(n, .002, .28) + .45 * osc(f * 1.59) * ar(n, .001, .11) + .3 * osc(f * 2.3) * ar(n, .001, .07) + (.5 + dyn) * lp(noise(n, r), 900 + 2600 * dyn) * dec(n, .012) * 1.3; y = sat(y, 1.5 + dyn); return np.stack([y, y])
@cached
def timp(p, dyn, r): 
    n = N(1.8); f = hz(p); y = modal(n, f * np.array([1, 1.504, 1.99, 2.44, 2.89, .5]), [.55, .4, .25, .16, .12, .2], [1, .6, .35, .22, .15, .4], r, .001) + .8 * lp(noise(n, r), 700 + 900 * dyn) * dec(n, .014); return np.stack([y, y]) * .7
@cached
def snare(dyn, r): n = N(.32); y = .8 * bp(noise(n, r), 900, 8500, 1) * ar(n, .001, .05 + .03 * dyn) + modal(n, [186, 331, 480], [.05, .035, .02], [1, .7, .4], r); return np.stack([y, y]) * .6 * (.4 + .6 * dyn)
@cached
def crash(dur, r):
    n = N(dur); o = []
    for _ in range(2): fs = r.uniform(320, 9500, 60); o.append(hp(noise(n, r), 3500, 1) * dec(n, dur * .16) * .8 + modal(n, fs, dur * .22 / (1 + fs / 6000), 1 / (1 + fs / 5000), r) * .10 + .5 * bp(noise(n, r), 1500, 6000, 1) * dec(n, dur * .07))
    return fadeout(np.stack(o), dur * .3) * np.minimum(1, T(n) / .002) * .5
@cached
def swell(dur, r): n = N(dur); e = (T(n) / dur) ** 3.2; return np.stack([(hp(noise(n, r), 3000, 1) + .4 * bp(noise(n, r), 900, 4000, 1)) * e for _ in range(2)]) * np.clip((dur - T(n)) / .03, 0, 1) * .4
@cached
def jing(dyn, r): return np.stack([X.jingle(r, .42, 16 + int(16 * dyn), .075, .12, 5200), X.jingle(r, .42, 16 + int(16 * dyn), .075, .12, 5000)]) * .16
@cached
def anvil(r): y = X.metal(r, 610, 1.4, .3, 1.6); return np.stack([y, np.roll(y, 23)]) * .4
@cached
def braam(p, dur, r):
    y = brass(p, dur, 1.0) + brass(p - 12, dur, 1.0)[:, :] * 1.1 + brass(p + 7, dur, .8) * .5; return np.tanh(y * 1.2) * .9
class Stem:
    def __init__(s, bars, bpb, bpm, tail=5.0, seed=1):
        s.b = 60 / bpm; s.bpb = bpb; s.loop = bars * bpb * s.b; s.n = N(s.loop + tail); s.dry = np.zeros((2, s.n)); s.wet = np.zeros((2, s.n)); s.r = rng(seed); s.i = 0
    def add(s, x, bar, beat=0.0, g=1.0, pan=0.0, wet=.35, hum=.007):
        t = (bar * s.bpb + beat) * s.b + (s.r.normal(0, hum) if hum else 0); i = N(t) % s.n if t >= 0 else N(t + s.loop); g = g * 10 ** (s.r.normal(0, .5) / 20) if hum else g
        L, R = np.cos((pan + 1) * np.pi / 4) * 1.414, np.sin((pan + 1) * np.pi / 4) * 1.414; m = min(x.shape[1], s.n - i)
        for k, w in ((0, L), (1, R)): s.dry[k, i:i + m] += x[k, :m] * g * w; s.wet[k, i:i + m] += x[k, :m] * g * w * wet
        s.i += 1
    def v(s, k=4): return int(s.r.integers(k))
    def out(s, tau=1.5, bright=4200, once=False):
        h = ir(4.0, tau, bright, 11, .018); L = s.n + h.shape[1]; y = np.zeros((2, L))
        for k in range(2): y[k, :s.n] += s.dry[k]; w = conv(hp(s.wet[k], 140, 2), h[k])[:L]; y[k, :len(w)] += w * 1.0
        if once: return y
        n = N(s.loop); z = np.zeros((2, n))
        for a in range(0, L, n): seg = y[:, a:a + n]; z[:, :seg.shape[1]] += seg
        return z
# ================================================================== the pieces
def chords(s): return s.split()
# ------------------------------------------------------------------ PHASE 1: a carol gone wrong, a heavy waltz
P1 = chords('Dm Dm Bb Bb Gm Gm A A  Dm Dm F F Gm Eo A A  Bb C Dm Dm Gm Dm Bb A  Eb Eb Dm Dm Gm A Dm A')
M1 = [  # (bar, beat, note, beats): the Keeper's carol
 (0,0,'D5',3),(1,0,'A4',2),(1,2,'D5',1),(2,0,'F5',2),(2,2,'E5',1),(3,0,'D5',3),(4,0,'Bb4',2),(4,2,'D5',1),(5,0,'G5',2),(5,2,'F5',1),(6,0,'E5',3),(7,0,'C#5',2),(7,2,'A4',1),
 (8,0,'D5',2),(8,2,'E5',1),(9,0,'F5',2),(9,2,'G5',1),(10,0,'A5',2),(10,2,'G5',1),(11,0,'F5',3),(12,0,'G5',2),(12,2,'F5',1),(13,0,'E5',2),(13,2,'G5',1),(14,0,'A5',3),(15,0,'A5',2),(15,2,'C#5',1),
 (16,0,'D5',2),(16,2,'F5',1),(17,0,'E5',2),(17,2,'G5',1),(18,0,'F5',2),(18,2,'E5',1),(19,0,'D5',2),(19,2,'A4',1),(20,0,'Bb4',2),(20,2,'C5',1),(21,0,'D5',2),(21,2,'F5',1),(22,0,'F5',1),(22,1,'E5',1),(22,2,'D5',1),(23,0,'E5',2),(23,2,'C#5',1),
 (24,0,'Eb5',2),(24,2,'G5',1),(25,0,'Bb5',2),(25,2,'G5',1),(26,0,'A5',2),(26,2,'F5',1),(27,0,'D5',3),(28,0,'G5',2),(28,2,'Bb5',1),(29,0,'A5',1),(29,1,'G5',1),(29,2,'E5',1),(30,0,'F5',1),(30,1,'E5',1),(30,2,'D5',1),(31,0,'E5',2),(31,2,'C#5',1)]
def bass(c, lo=26): return near(CH[c][0], lo)
def p1(layer):
    s = Stem(32, 3, 126, seed=layer + 1); b = s.b
    for i, c in enumerate(P1):
        k = CH[c]; r0 = bass(c); hot = i >= 16
        if layer == 0:
            s.add(st_sus(r0 + 12, 3 * b, .35), i, 0, .5, .25, .3); s.add(organ(r0, 3 * b, False), i, 0, .55, 0, .5)
            for bt, nt, g in ((0, r0 + 12, 1.1), (.5, r0 + 24, .45), (1, near(k[2], r0 + 13), .8), (1.5, r0 + 24, .45), (2, near(k[1], r0 + 13), .8), (2.5, near(k[2], r0 + 13), .5)): s.add(st_spic(nt, .55, v=s.v()), i, bt, g * .8, .2, .3); s.add(st_spic(nt - (12 if bt == 0 else 0), .4, v=s.v()), i, bt, g * .5, .35, .3)
            s.add(taiko(.2, v=s.v()), i, 0, .55, 0, .5); s.add(jing(.4, v=s.v()), i, 1, .5, -.3, .4); s.add(jing(.4, v=s.v()), i, 2, .7, -.3, .4)
            if i % 2 == 0:
                for q in k: s.add(choir(near(q, 50), 6 * b, .15, 'u'), i, 0, .22, 0, .8)
            if i % 8 == 7: s.add(timp(33, .4, v=s.v()), i, 2, .5, .2, .5); s.add(timp(33, .4, v=s.v()), i, 2.5, .6, .2, .5)
            if i % 16 == 0: s.add(bellp(50, 6, .7), i, 0, .5, -.2, .9)
        if layer == 1:
            hi = [near(q, 62) for q in k]; pat = [hi[0], hi[1], hi[2], hi[1] , hi[0] + 12, hi[2]] if i % 2 == 0 else [hi[2], hi[1], hi[0] + 12, hi[2], hi[1], hi[0]]
            for j, nt in enumerate(pat): s.add(st_spic(nt, .7, v=s.v()), i, j * .5, .62 if j % 2 else .85, -.45, .35)
            for j, nt in enumerate(pat): s.add(st_spic(nt - 12, .6, v=s.v()), i, j * .5, .5 if j % 2 else .75, -.1, .35)
            for q in k: s.add(brass(near(q, 45), 1.6 * b, .4 + .2 * hot), i, 0, .34, .4, .5)
            s.add(brass(r0 + 12, 2.6 * b, .55), i, 0, .5, .5, .45); s.add(brass(r0 + 12, .5 * b, .6), i, 2, .4, .5, .45)
            s.add(taiko(.7, v=s.v()), i, 0, .9, 0, .5); s.add(taiko(.4, v=s.v()), i, 2, .5, -.2, .5)
            if i % 2: s.add(taiko(.5, v=s.v()), i, 2.5, .6, .2, .5)
            if i % 4 == 3: [s.add(snare(.3 + .1 * j, v=s.v()), i, 1.5 + j * .25, .4, .1, .5) for j in range(6)]
            s.add(jing(1, v=s.v()), i, 1, .7, -.4, .4); s.add(jing(1, v=s.v()), i, 2, .9, -.4, .4)
        if layer == 2:
            for q in k: s.add(organ(near(q, 57), 3 * b, True), i, 0, .3, 0, .6)
            s.add(organ(r0 + 12, 3 * b, True), i, 0, .5, 0, .6); s.add(ho(r0 + 24 if r0 < 32 else r0 + 12, .8, v=s.v()), i, 0, .55, 0, .5); s.add(anvil(v=s.v()), i, 1 if i % 2 else 2, .22, .5, .6)
            if i % 8 == 0: s.add(crash(4.0, v=s.v()), i, 0, .55, .1, .5); s.add(bellp(62, 5, 1.0), i, 0, .4, -.2, .8)
            if i % 8 == 7: s.add(swell(3 * b), i, 0, .5, 0, .5)
            s.add(taiko(1, v=s.v()), i, 0, .9, .1, .5); s.add(taiko(.8, v=s.v()), i, 1.5, .5, -.3, .5); s.add(snare(.7, v=s.v()), i, 1, .35, .1, .5); s.add(snare(.8, v=s.v()), i, 2, .45, .1, .5)
    if layer == 2:
        for br, bt, nt, d in M1:
            p = P(nt); s.add(choir(p, d * b, .9, 'a'), br, bt, .85, -.1, .75); s.add(choir(p - 12, d * b, .8, 'o'), br, bt, .8, .1, .75); s.add(brass(p - 12, d * b, .75), br, bt, .52, .35, .5); s.add(st_sus(p + 12 if p < 74 else p, d * b, .9), br, bt, .32, -.4, .45)
    if layer == 1:
        for br, bt, nt, d in M1:
            if br >= 16: s.add(st_sus(P(nt) - 12, d * b, .7), br, bt, .4, -.3, .5); s.add(brass(P(nt) - 24, d * b, .5), br, bt, .4, .35, .5)
    return s.out(1.6)
# ------------------------------------------------------------------ PHASE 2: the crozier is drawn, the choir chants HO HO HO
P2 = chords('Dm Dm Bb Bb F C Gm A  Dm Dm Bb Eb Gm Gm A A  Bb C Dm F Gm Eb A A')
M2 = [(0,0,'D4',1.5),(0,1.5,'F4',1.5),(0,3,'A4',1),(1,0,'A4',3),(1,3,'G4',1),(2,0,'F4',1.5),(2,1.5,'D4',1.5),(2,3,'F4',1),(3,0,'Bb4',4),(4,0,'A4',1.5),(4,1.5,'F4',1.5),(4,3,'C5',1),(5,0,'E4',3),(5,3,'G4',1),(6,0,'Bb4',1.5),(6,1.5,'A4',1.5),(6,3,'G4',1),(7,0,'A4',2),(7,2,'C#5',2),
 (8,0,'D5',1.5),(8,1.5,'C5',1.5),(8,3,'A4',1),(9,0,'D5',3),(9,3,'E5',1),(10,0,'F5',1.5),(10,1.5,'D5',1.5),(10,3,'Bb4',1),(11,0,'Eb5',3),(11,3,'G5',1),(12,0,'G5',1.5),(12,1.5,'F5',1.5),(12,3,'D5',1),(13,0,'Bb4',2),(13,2,'D5',2),(14,0,'E5',1.5),(14,1.5,'D5',1.5),(14,3,'C#5',1),(15,0,'A4',4),
 (16,0,'F5',2),(16,2,'D5',2),(17,0,'G5',2),(17,2,'E5',2),(18,0,'A5',3),(18,3,'F5',1),(19,0,'A5',2),(19,2,'C6',2),(20,0,'Bb5',1.5),(20,1.5,'A5',1.5),(20,3,'G5',1),(21,0,'G5',2),(21,2,'Eb5',2),(22,0,'E5',2),(22,2,'A5',2),(23,0,'C#6',2),(23,2,'A5',2)]
def p2(layer):
    s = Stem(24, 4, 144, seed=layer + 21); b = s.b
    for i, c in enumerate(P2):
        k = CH[c]; r0 = bass(c); lo = r0 + 12
        if layer == 0:
            m3 = near(k[1], lo + 1); m5 = near(k[2], lo + 1); pat = [lo, lo, m3, lo, m5, lo, m3, lo, lo + 12, lo, m5, lo, m3, lo, m5, m3]
            for j, nt in enumerate(pat): s.add(st_spic(nt, .8 if j % 3 == 0 and j < 12 or j in (12, 14) else .45, v=s.v()), i, j * .25, .95 if j in (0, 3, 6, 9, 12, 14) else .55, .25, .25)
            for bt in (0, 1.5, 3): s.add(st_spic(r0, .7, v=s.v()), i, bt, .9, .35, .3); s.add(taiko(.45, v=s.v()), i, bt, .75 if bt == 0 else .55, 0, .45)
            s.add(organ(r0, 4 * b, False), i, 0, .55, 0, .45); s.add(st_sus(r0 + 12, 4 * b, .5), i, 0, .35, .25, .35)
            for j in range(4): s.add(jing(.8, v=s.v()), i, j, .55, -.35, .35); s.add(jing(.3, v=s.v()), i, j + .5, .35, -.35, .35)
            if i % 2 == 0: [s.add(choir(near(q, 50), 8 * b, .25, 'o'), i, 0, .2, 0, .8) for q in k]
        if layer == 1:
            hr = r0 + 24 if r0 < 31 else r0 + 12
            for bt, g in ((0, 1), (1.5, .9), (3, .95)): s.add(ho(hr, .9, v=s.v()), i, bt, .85 * g, 0, .5); s.add(ho(hr - 12 if hr > 47 else hr, .9, v=s.v(3)), i, bt, .6 * g, .1, .5)
            hi = [near(q, 62) for q in k]; pat = [hi[0], hi[1], hi[2], hi[0] + 12, hi[2], hi[1], hi[0], hi[1], hi[2], hi[0] + 12, hi[1] + 12, hi[0] + 12, hi[2], hi[1], hi[2], hi[1]]
            for j, nt in enumerate(pat): s.add(st_spic(nt, .75, v=s.v()), i, j * .25, .62 if j % 4 else .85, -.45, .3)
            for q in k:
                for bt in (0, 1.5, 3): s.add(brass(near(q, 48), .32, .75), i, bt, .3, .4, .45)
            for bt, d in ((0, .9), (.75, .4), (1.5, .8), (2.5, .4), (3, .9), (3.5, .5)): s.add(taiko(d, v=s.v()), i, bt, .85 * d + .1, .2 if bt in (.75, 2.5) else -.1, .5)
            if i % 4 == 3: [s.add(snare(.3 + .08 * j, v=s.v()), i, 2 + j * .25, .45, .1, .5) for j in range(8)]
        if layer == 2:
            for q in k: s.add(organ(near(q, 57), 4 * b, True), i, 0, .26, 0, .55); s.add(choir(near(q, 57), 4 * b, .7, 'a'), i, 0, .3, 0, .75)
            s.add(snare(.9, v=s.v()), i, 1, .5, .1, .45); s.add(snare(1, v=s.v()), i, 3, .55, .1, .45); s.add(anvil(v=s.v()), i, 1, .2, .5, .6); s.add(anvil(v=s.v()), i, 3, .28, .5, .6); s.add(braam(r0 + 12, 1.2 * b), i, 0, .4, .3, .5)
            if i % 4 == 0: s.add(crash(3.6, v=s.v()), i, 0, .5, .15, .5)
            if i % 8 == 7: s.add(swell(4 * b), i, 0, .55, 0, .5)
    for br, bt, nt, d in M2:
        p = P(nt)
        if layer == 1: s.add(brass(p, d * b, .7), br, bt, .55, .3, .5); s.add(brass(p - 12, d * b, .7), br, bt, .5, .45, .5)
        if layer == 2: s.add(brass(p, d * b, .95), br, bt, .45, .2, .55); s.add(choir(p + 12 if p < 74 else p, d * b, 1.0, 'a'), br, bt, .8, -.1, .75); s.add(choir(p, d * b, .9, 'a'), br, bt, .7, .15, .75); s.add(st_sus(p + 12, d * b, 1.0), br, bt, .4, -.4, .45)
    return s.out(1.5)
# ------------------------------------------------------------------ PHASE 3: midnight. The gallop, the great organ, the old chant for the day of wrath
P3 = chords('Dm C Bb Gm C F Bb A  Eb Dm Eb Dm Gm Dm A A  Dm F C Gm Bb Eb A A')
M3 = [(0,0,'F5',1.5),(0,1.5,'E5',.5),(0,2,'F5',1),(0,3,'D5',1),(1,0,'E5',2),(1,2,'G5',2),(2,0,'Bb5',1.5),(2,1.5,'A5',.5),(2,2,'F5',2),(3,0,'G5',1.5),(3,1.5,'F5',.5),(3,2,'D5',2),(4,0,'E5',2),(4,2,'G5',2),(5,0,'A5',2),(5,2,'C6',2),(6,0,'D6',3),(6,3,'Bb5',1),(7,0,'A5',2),(7,2,'C#6',2),
 (8,0,'Bb5',2),(8,2,'G5',2),(9,0,'A5',2),(9,2,'F5',2),(10,0,'Eb5',2),(10,2,'G5',2),(11,0,'F5',4),(12,0,'D6',2),(12,2,'Bb5',2),(13,0,'A5',2),(13,2,'F5',2),(14,0,'E5',2),(14,2,'G5',2),(15,0,'C#6',4),
 (16,0,'D6',2),(16,2,'A5',2),(17,0,'C6',2),(17,2,'A5',2),(18,0,'G5',2),(18,2,'E6',2),(19,0,'D6',2),(19,2,'Bb5',2),(20,0,'F6',2),(20,2,'D6',2),(21,0,'Eb6',2),(21,2,'Bb5',2),(22,0,'A5',2),(22,2,'E6',2),(23,0,'C#6',4)]
DIES = 'F3 E3 F3 D3 E3 C3 D3 C#3  Eb3 D3 G3 F3 D3 A3 E3 C#3  F3 C3 E3 D3 F3 Eb3 E3 C#3'.split()   # the chant, bent to follow the harmony
def p3(layer):
    s = Stem(24, 4, 138, seed=layer + 41); b = s.b; th = 1 / 3
    for i, c in enumerate(P3):
        k = CH[c]; r0 = bass(c); lo = r0 + 12; m3 = near(k[1], lo + 1); m5 = near(k[2], lo + 1)
        if layer == 0:
            for j in range(4):
                for q, g in ((0, 1), (1, .5), (2, .72)): nt = [lo, [lo, m5, m3, m5][j], [m3, lo, m5, lo + 12][j]][q]; s.add(st_spic(nt, .85 if q == 0 else .5, v=s.v()), i, j + q * th, g, .25, .25)
                s.add(taiko(.6 if j % 2 == 0 else .35, v=s.v()), i, j, .75 if j % 2 == 0 else .5, 0, .4); s.add(taiko(.3, v=s.v()), i, j + 2 * th, .42, .2, .4); s.add(jing(.9, v=s.v()), i, j, .65, -.35, .35); s.add(jing(.4, v=s.v()), i, j + 2 * th, .45, -.35, .35)
            s.add(organ(r0, 4 * b, True), i, 0, .5, 0, .5); s.add(st_sus(r0 + 12, 4 * b, .7), i, 0, .4, .25, .35)
            if i % 2 == 0: s.add(bellp(50 if 2 in k else near(k[0], 45), 6, 1.0), i, 0, .6, -.2, .9)
        if layer == 1:
            hi = [near(q, 62) for q in k]; run = [hi[0], hi[1], hi[2], hi[0] + 12, hi[2], hi[1], hi[2], hi[0] + 12, hi[1] + 12, hi[0] + 12, hi[2], hi[1]]
            for j, nt in enumerate(run): s.add(st_spic(nt, .85, v=s.v()), i, j * th, .72 if j % 3 else .95, -.45, .3); s.add(st_spic(nt + 12, .7, v=s.v()), i, j * th, .3, -.5, .35)
            d = P(DIES[i]); [s.add(brass(d + o, 3.8 * b, .85), i, 0, g, .4, .5) for o, g in ((0, .55), (-12, .6), (12, .3))]; s.add(choir(d, 4 * b, .85, 'o'), i, 0, .7, .1, .7); s.add(choir(d + 12, 4 * b, .7, 'o'), i, 0, .5, -.1, .7)
            for bt in (0, 1, 2, 3): s.add(ho(near(k[0], 38), .9, v=s.v()), i, bt, .6 if bt % 2 == 0 else .4, 0, .5)
            for bt, dd in ((0, 1), (1 - th, .5), (1, .6), (2, .9), (3 - th, .6), (3, .7), (4 - th, .7)): s.add(taiko(dd, v=s.v()), i, bt, .8 * dd + .1, -.15, .5)
            if i % 4 == 3: [s.add(snare(.3 + .06 * j, v=s.v()), i, 2 + j * th / 2, .45, .1, .5) for j in range(12)]
        if layer == 2:
            for q in k: s.add(organ(near(q, 60), 4 * b, True), i, 0, .3, 0, .55); s.add(choir(near(q, 59), 4 * b, .9, 'a'), i, 0, .32, 0, .75)
            for j in range(4): s.add(snare(.95 if j % 2 else .5, v=s.v()), i, j, .5 if j % 2 else .28, .1, .45)
            s.add(anvil(v=s.v()), i, 1, .26, .5, .6); s.add(anvil(v=s.v()), i, 3, .32, .5, .6); s.add(braam(r0 + 12, 1.4 * b), i, 0, .42, .3, .5)
            if i % 4 == 0: s.add(crash(3.6, v=s.v()), i, 0, .55, .15, .5)
            if i % 8 == 7: s.add(swell(4 * b), i, 0, .55, 0, .5)
    if layer == 2:
        for br, bt, nt, d in M3: p = P(nt); s.add(choir(p, d * b, 1.0, 'a'), br, bt, .85, -.1, .75); s.add(choir(p - 12, d * b, 1.0, 'a'), br, bt, .75, .15, .75); s.add(brass(p - 12, d * b, 1.0), br, bt, .5, .25, .55); s.add(st_sus(p, d * b, 1.0), br, bt, .42, -.4, .45); s.add(organ(p, d * b, True), br, bt, .22, 0, .5)
    return s.out(1.5)
# ------------------------------------------------------------------ MENU: a music box in the snow
def menu(_):
    s = Stem(16, 3, 69, tail=7, seed=77); b = s.b; Cq = P1[:8] + chords('Dm Dm F F Gm Eo A Dm')
    for i, c in enumerate(Cq):
        k = CH[c]; r0 = bass(c)
        if i % 2 == 0: s.add(organ(r0, 6 * b, False), i, 0, .5, 0, .6)
        s.add(st_sus(r0 + 12, 3 * b, .15), i, 0, .5, .3, .5); [s.add(choir(near(q, 50), 3 * b, .1, 'u'), i, 0, .34, 0, .9) for q in k]
        for bt, q in ((0, near(k[0], 62)), (1, near(k[1], 62)), (2, near(k[2], 62))): s.add(tine(q, v=s.v()), i, bt, .22, .2, .6, .018)
        if i % 8 == 0: s.add(bellp(38, 9, .4), i, 0, .55, -.3, 1)
        s.add(jing(.1, v=s.v()), i, 2, .16, -.5, .8)
    for br, bt, nt, d in M1[:28]:
        if br == 15: nt = 'D5'; 
        s.add(tine(P(nt) + 12, v=s.v()), br, bt, .8, -.05, .6, .02); s.add(tine(P(nt), v=s.v()), br, bt, .3, .05, .6, .02)
        if br >= 8: s.add(choir(P(nt), d * b, .25, 'u'), br, bt, .42, -.15, .95)
    return s.out(2.2, 3600)
# ------------------------------------------------------------------ INTRO: he comes down, unrolls the List, looks up
def intro(_):
    s = Stem(1, 1, 60, tail=20, seed=88)
    s.add(bellp(38, 9, 1), 0, .1, .9, 0, .9, 0); s.add(braam(38, 1.6), 0, .62, .7, 0, .6, 0); s.add(taiko(1), 0, .62, 1.2, 0, .6, 0)
    s.add(st_trem(38, 12, .4), 0, 1.0, .6, .2, .5, 0); s.add(st_trem(45, 11, .4), 0, 2.2, .45, .1, .5, 0); s.add(organ(26, 13, False), 0, .6, .8, 0, .6, 0)
    for i, p in enumerate(('D5', 'A4', 'D5', 'F5', 'E5')): s.add(tine(P(p) + 12), 0, 2.4 + [0, 1.0, 1.5, 2.0, 2.5][i], .6, -.1, .8, 0)
    for p, at, g in (('D4', 3.4, .35), ('F4', 4.0, .35), ('A4', 4.5, .4), ('Bb4', 4.9, .45)): s.add(choir(P(p), 9.5 - at, .4, 'o'), 0, at, g, 0, .8, 0)
    s.add(swell(1.7), 0, 3.5, .7, 0, .5, 0); s.add(crash(4), 0, 5.2, .5, 0, .6, 0); s.add(taiko(1, v=1), 0, 5.2, 1.3, 0, .6, 0); s.add(braam(38, 2.4), 0, 5.2, .8, .1, .6, 0); s.add(bellp(50, 7, 1), 0, 5.2, .7, 0, .9, 0)
    for p in ('D4', 'A4', 'D5', 'Eb5'): s.add(choir(P(p), 3.4, .9, 'a'), 0, 5.2, .5, 0, .8, 0)
    for j in range(12): s.add(taiko(.2 + .05 * j, v=j % 4), 0, 8.2 + j * .32, .35 + .04 * j, 0, .5, 0)
    return s.out(1.9, once=True)[:, :N(16)]
def death(_):
    s = Stem(1, 1, 60, tail=11, seed=89); s.add(bellp(38, 9, .8), 0, 0, 1, 0, 1, 0); s.add(taiko(1), 0, 0, 1.2, 0, .7, 0)
    for p, g in (('D3', .8), ('F3', .6), ('A3', .6), ('D4', .5)): s.add(choir(P(p), 2.6, .5, 'o'), 0, .05, g, 0, .9, 0)
    for p, g in (('Bb2', .8), ('F3', .6), ('Bb3', .5), ('D4', .5)): s.add(choir(P(p), 2.4, .35, 'u'), 0, 2.7, g, 0, .9, 0)
    for p, g in (('D3', .8), ('A3', .5), ('D4', .4)): s.add(choir(P(p), 4.2, .2, 'u'), 0, 5.2, g, 0, .9, 0)
    s.add(organ(26, 8.6, False), 0, 0, .8, 0, .6, 0); s.add(st_sus(38, 8.5, .3), 0, 0, .6, .2, .5, 0)
    for i, p in enumerate(('D5', 'A4', 'D5', 'F5', 'E5', 'D5')): s.add(tine(P(p) + 12, v=i % 4), 0, 1.4 + i * .72, .45, -.1, .9, 0)
    return fadeout(s.out(2.2, once=True)[:, :N(11.5)], 2)
# ------------------------------------------------------------------ WIN: the same carol, in the light
PW = chords('D D G G Em A D D  Bm F#m G D Em A D D'); MW = [(0,0,'D5',3),(1,0,'A4',2),(1,2,'D5',1),(2,0,'G5',2),(2,2,'F#5',1),(3,0,'D5',3),(4,0,'B4',2),(4,2,'E5',1),(5,0,'G5',1),(5,1,'F#5',1),(5,2,'E5',1),(6,0,'F#5',3),(7,0,'A5',3),
 (8,0,'B5',2),(8,2,'A5',1),(9,0,'F#5',2),(9,2,'A5',1),(10,0,'G5',2),(10,2,'B5',1),(11,0,'A5',2),(11,2,'F#5',1),(12,0,'G5',2),(12,2,'B4',1),(13,0,'E5',1),(13,1,'D5',1),(13,2,'C#5',1),(14,0,'D5',3),(15,0,'D5',3)]
def win(_):
    s = Stem(16, 3, 84, tail=7, seed=91); b = s.b
    for i, c in enumerate(PW):
        k = CH[c]; r0 = bass(c); s.add(st_sus(r0 + 12, 3 * b, .4), i, 0, .6, .25, .5); s.add(organ(r0, 3 * b, False), i, 0, .55, 0, .6)
        for q in k: s.add(choir(near(q, 55), 3 * b, .4, 'a'), i, 0, .4, 0, .85); s.add(st_sus(near(q, 60), 3 * b, .35), i, 0, .3, -.3, .5); s.add(organ(near(q, 57), 3 * b, i >= 8), i, 0, .16, 0, .6)
        for bt, q in ((0, near(k[0], 74)), (.5, near(k[1], 74)), (1, near(k[2], 74)), (1.5, near(k[0], 74) + 12), (2, near(k[2], 74)), (2.5, near(k[1], 74))): s.add(tine(q, v=s.v()), i, bt, .22, .3, .6)
        if i % 4 == 0: s.add(bellp(50, 7, .9), i, 0, .5, -.3, .9); s.add(timp(38, .4, v=s.v()), i, 0, .5, .2, .6)
        s.add(jing(.5, v=s.v()), i, 1, .3, -.4, .5); s.add(jing(.5, v=s.v()), i, 2, .35, -.4, .5)
    for br, bt, nt, d in MW: p = P(nt); s.add(choir(p, d * b, .7, 'a'), br, bt, .8, -.1, .8); s.add(st_sus(p, d * b, .7), br, bt, .6, -.35, .5); s.add(brass(p - 12, d * b, .4), br, bt, .5, .3, .6); s.add(tine(p + 12, v=s.v()), br, bt, .5, .1, .6)
    return s.out(2.0, 4800)
CUES = dict(
    menu=dict(fn=menu, bpm=69, beats=3, loop=16 * 3 * 60 / 69, stems=[('menu', 0, -16, dict(g=1.25))], fade=.8, prog=P1[:8] + chords('Dm Dm F F Gm Eo A Dm')),
    intro=dict(fn=intro, bpm=120, beats=4, once=True, stems=[('intro', 0, -14.5, {})]),
    phase1=dict(fn=p1, bpm=126, beats=3, loop=32 * 3 * 60 / 126, prog=P1, stems=[('p1a', 0, -21.5, {}), ('p1b', 1, -20, dict(lo=.18, hi=.5)), ('p1c', 2, -17.5, dict(lo=.52, hi=.85))]),
    phase2=dict(fn=p2, bpm=144, beats=4, loop=24 * 4 * 60 / 144, prog=P2, stems=[('p2a', 0, -20.5, {}), ('p2b', 1, -18.5, dict(lo=.1, hi=.42, floor=.25)), ('p2c', 2, -16.5, dict(lo=.48, hi=.8))]),
    phase3=dict(fn=p3, bpm=138, beats=4, loop=24 * 4 * 60 / 138, prog=P3, stems=[('p3a', 0, -20, {}), ('p3b', 1, -17.5, dict(lo=.0, hi=.3, floor=.45)), ('p3c', 2, -16, dict(lo=.35, hi=.7, floor=.1))]),
    death=dict(fn=death, bpm=60, beats=4, once=True, stems=[('death', 0, -14.5, dict(g=1.2))]),
    win=dict(fn=win, bpm=84, beats=3, loop=16 * 3 * 60 / 84, stems=[('win', 0, -14.5, dict(g=1.45))], prog=PW))
def lufsish(x):
    y = signal.sosfilt(signal.butter(2, 70, 'high', fs=SR, output='sos'), x, axis=-1); b, a = signal.butter(1, 1600, 'high', fs=SR); y = y + .55 * signal.lfilter(b, a, y, axis=-1); k = N(.4); e = (y ** 2).sum(0); m = e[:len(e) // k * k].reshape(-1, k).mean(1); g = m[m > m.max() * .02]; return -0.7 + 10 * np.log10(g.mean() + 1e-12)
TMP = os.environ.get('TMPDIR', '/tmp')
def job(a):
    """one stem, raw"""
    cue, (name, layer, lv, kw) = a; x = F2(np.nan_to_num(CUES[cue]['fn'](layer)), hp, 28); x *= 10 ** ((lv - lufsish(x)) / 20); np.save(f'{TMP}/{name}.npy', x.astype(np.float32)); return cue
BANDS = np.array([31.5, 63, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]); AIM = np.array([-13, -3.5, -.5, -1.5, -3.5, -6, -9.5, -14, -19.5, -30.])   # how a good orchestral mix is balanced, dB per octave band
def balance(x):
    X = np.abs(np.fft.rfft(x.mean(0))) ** 2 + np.abs(np.fft.rfft(x[0] - x[1])) ** 2 * .25; f = np.fft.rfftfreq(x.shape[1], 1 / SR); e = np.array([X[(f >= b / 2 ** .5) & (f < b * 2 ** .5)].sum() for b in BANDS]); return 10 * np.log10(e / e.max() + 1e-12)
def master(cue):
    """the whole cue is brought to the balance above with one gentle EQ shared by all its stems, then levelled and encoded"""
    c = CUES[cue]; xs = [np.load(f'{TMP}/{n}.npy').astype(float) for n, *_ in c['stems']]; m = sum(xs); b0 = balance(m); aim = AIM + c.get('tilt', 0) * np.linspace(1, -1, 10); d = aim - b0; d -= np.median(d[1:8]); d = np.clip(d * .8, -9, 8)
    n = m.shape[1]; f = np.fft.rfftfreq(n, 1 / SR); H = 10 ** (np.interp(np.log2(np.maximum(f, 10)), np.log2(BANDS), d) / 20); out = []
    for (name, layer, lv, kw), x in zip(c['stems'], xs):
        x = np.stack([np.fft.irfft(np.fft.rfft(x[k]) * H, n) for k in (0, 1)]); x = x * 10 ** ((lv - lufsish(x)) / 20); x = limit(np.tanh(x * .9) / .9, .9); out.append(x)
        if c.get('once'): x = np.concatenate([np.zeros((2, N(PRE))), x], 1)
        else: k = N(PRE); x = np.concatenate([x[:, -k:], x, x[:, :k]], 1)       # pre/post roll: the loop is seamless whatever the codec does to the edges
        tmp = f'{TMP}/{name}.f32'; x.T.astype('<f4').tofile(tmp)
        for ext, args in (('ogg', ['-c:a', 'libopus', '-b:a', '112k']), ('mp3', ['-c:a', 'libmp3lame', '-b:a', '128k'])): subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', tmp, *args, os.path.join(OUT, name + '.' + ext)], check=True)
    s = sum(out); return f"{cue:7s} before {np.round(b0).astype(int)} after {np.round(balance(s)).astype(int)} full mix {lufsish(s):.1f} LUFS peak {np.abs(s).max():.2f}"
if __name__ == '__main__':
    want = sys.argv[1:] or list(CUES); jobs = [(c, s) for c in want for s in CUES[c]['stems']]
    with Pool(int(os.environ.get("JOBS", 6))) as p:
        for _ in p.imap_unordered(job, jobs, chunksize=1): pass
        for r in p.imap_unordered(master, want, chunksize=1): print(r, flush=True)
    d = {}
    for c, v in CUES.items():
        d[c] = dict(bpm=v['bpm'], beats=v['beats'], quant=v['beats'], pre=PRE, stems=[dict(file=n + '.ogg', alt=n + '.mp3', **kw) for n, _, _, kw in v['stems']])
        if 'loop' in v: d[c]['loop'] = round(v['loop'], 6)
        if v.get('once'): d[c]['once'] = 1
        if 'fade' in v: d[c]['fade'] = v['fade']
        if 'prog' in v: d[c]['chords'] = [list(CH[k]) for k in v['prog']]
    json.dump(d, open(os.path.join(OUT, 'music.json'), 'w'), separators=(',', ':'))
