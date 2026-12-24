# Every sound effect of the game, synthesised. python3 tools/audio/sfx.py  ->  assets/audio/sfx.* + sfx.json
import sys, os, json, subprocess
sys.path.insert(0, os.path.dirname(__file__))
from dsp import *
from multiprocessing import Pool
OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'assets', 'audio')
S = {}
def sfx(name, n=1, lvl=-20, **kw):
    def deco(fn): S[name] = dict(fn=fn, n=n, lvl=lvl, kw=kw); return fn
    return deco
# ------------------------------------------------------------------ building blocks
def crunch(r, dur=0.16, dens=2600, lo=900, hi=6500, split=True):
    """packed snow giving way: thousands of tiny brittle snaps, plus the squeak of the grains rubbing"""
    n = N(dur + 0.06); t = T(n)
    e = np.exp(-0.5 * ((t - dur * .25) / (dur * .13)) ** 2) + (0.75 * np.exp(-0.5 * ((t - dur * .68) / (dur * .16)) ** 2) if split else 0)
    y = grains(n, r, dens * e, lambda r: click(r, r.uniform(.25, 1.3), lo, hi))
    sq = r.uniform(170, 260); pul = np.maximum(0, np.sin(2 * np.pi * np.cumsum(sq * (1 + .25 * e)) / SR)) ** 6
    y += 2.2 * bp(noise(n, r) * pul * e, 900, 3200) + 0.55 * bp(noise(n, r) * e, 400, 2500)
    return y + 0.9 * lp(noise(n, r), 220) * e * 2
def thump(r, f0=90, f1=42, dur=0.35, tau=0.12, clickamt=0.4, drop=0.045):
    n = N(dur); t = T(n); f = f1 + (f0 - f1) * np.exp(-t / drop); y = osc(f) * ar(n, .002, tau)
    return sat(y * 1.5 + clickamt * lp(noise(n, r), 1500) * dec(n, .008), 1.4)
def boom(r, f0=75, f1=30, dur=1.6, tau=0.45, dirt=0.5):
    n = N(dur); t = T(n); y = osc(f1 + (f0 - f1) * np.exp(-t / .09)) * ar(n, .003, tau) + .5 * osc(f1 * 1.52 + 30 * np.exp(-t / .05)) * ar(n, .002, tau * .4)
    y += dirt * lp(noise(n, r), 180) * ar(n, .004, tau * .55) * 3; return sat(y, 1.8)
def debris(r, dur=0.9, dens=90, lo=300, hi=3800, tau=0.3):
    n = N(dur); return grains(n, r, dens * np.exp(-T(n) / tau), lambda r: modal(N(.07), r.uniform(lo, hi) * np.array([1, 1.47, 2.2]), r.uniform(.004, .02) * np.array([1, .7, .4]), [1, .6, .3], r) * r.uniform(.2, 1))
def metal(r, f, dur=0.8, tau=0.25, bright=1.0, n=14, stretch=1.0):
    k = np.array([1, 1.58, 2.24, 2.76, 3.52, 4.18, 5.4, 6.27, 7.1, 8.46, 9.7, 11.3, 13.2, 15.1])[:n] ** stretch * r.uniform(.985, 1.015, n)
    a = 1 / (1 + np.arange(n) * .55 / bright) * r.uniform(.6, 1.2, n); d = tau / (1 + np.arange(n) * .33); return modal(N(dur), f * k, d, a, r, .0003)
def whoosh(r, dur, f0, f1, f2, peak=0.5, bw=.6, sharp=2.2, src=None):
    n = N(dur); t = T(n) / dur; fc = np.exp(np.interp(t, [0, peak, 1], np.log([f0, f1, f2]))); e = np.where(t < peak, (t / peak) ** sharp, ((1 - t) / (1 - peak)) ** (sharp * .8))
    return sweepnoise(n, r, fc, bw, src=src) * e
def cloth(r, dur, dens=38, lo=250, hi=2600):
    n = N(dur); m = np.abs(lp(noise(n, r), dens, 1)); m = m / m.max(); e = np.sin(np.pi * np.clip(T(n) / dur, 0, 1)) ** .7
    return bp(noise(n, r), lo, hi, 1) * m ** 1.6 * e
def jingle(r, dur=0.6, count=26, tau=0.09, spread=0.4, base=5200):
    """a handful of small steel sleigh bells"""
    n = N(dur); y = np.zeros(n); bells = base * r.uniform(.75, 1.7, 7)
    for i in range(count):
        at = abs(r.normal(0, spread)) * dur * .7; f = r.choice(bells); put(y, modal(N(tau * 7), f * np.array([1, 1.36, 1.92, 2.5]), tau * np.array([1, .8, .5, .4]), [1, .7, .55, .3], r, .0002) * r.uniform(.2, 1), at)
    return y
def tines(r, dur=1.4, count=5, lo=62, hi=93, start=0.05):
    """broken music-box teeth: the sack is full of toys"""
    n = N(dur); y = np.zeros(n); sc = [2, 4, 5, 7, 9, 10, 1]
    for i in range(count):
        p = r.integers(5, 8) * 12 + r.choice(sc); f = 440 * 2 ** ((p - 69) / 12); put(y, modal(N(.9), f * np.array([1, 2.0, 5.42, 8.9]), [.35, .16, .05, .02], [1, .25, .35, .15], r), start + r.random() ** 1.5 * dur * .55, r.uniform(.25, 1))
    return y
def grunt(r, dur, f, vow, tense=.7, breath=.25, growl=0.0, scale=1.0, amp=None, shift=1.0):
    """a voice. f: [(sec,hz)], vow: [(sec,'a')]"""
    n = N(dur); f0 = curve(n, f) * (1 + .02 * osc(5.2, n) if dur > .6 else 1); src = glottal(f0, r, .012 + growl * .05, .06 + growl * .25, tense, growl * .5)
    e = amp if amp is not None else np.sin(np.pi * np.clip(T(n) / dur, 0, 1) ** .55) ** .8
    src = src / (np.std(src) + 1e-9) + breath * noise(n, r) * (1 + .8 * np.maximum(0, osc(f0)))
    ts = [p[0] for p in vow]; F = [np.interp(T(n), ts, [VOW[p[1]][k] for p in vow]) * scale * shift for k in range(4)]
    return formants(src * e, F, [80, 100, 150, 220], [1, .75, .42, .22])
def monster(r, dur, f, vow, growl=.8, scale=.78, amp=None, breath=.5, layers=(1, .5, 1.02)):
    y = np.zeros(N(dur))
    for i, l in enumerate(layers): y += grunt(rng(int(r.integers(1e9))), dur, [(a, b * l) for a, b in f], vow, .85, breath, growl * (1 if i != 1 else .4), scale, amp) * (1, .9, .7)[i % 3]
    y = y / np.std(y) * .25; return sat(y + .35 * lp(np.abs(y), 300), 2.6)
def glass(r, dur=1.0, dens=130, tau=.22, lo=1700, hi=9000):
    n = N(dur); return grains(n, r, dens * np.exp(-T(n) / tau), lambda r: modal(N(.22), r.uniform(lo, hi) * np.array([1, 1.71, 2.6]), r.uniform(.012, .05) * np.array([1, .6, .4]), [1, .6, .4], r, .0002) * r.uniform(.1, 1))
def bell(f, dur=6, r=None, bright=1.0, tau=1.0):
    r = r or rng(1); k = [.5, 1, 1.189, 1.5, 2, 2.52, 2.67, 3.01, 4.02, 5.05, 5.43, 6.8, 8.2]; d = np.array([3.6, 2.2, 1.7, 1.2, 1.35, .7, .6, .6, .5, .3, .27, .18, .12]) * tau; a = np.array([.75, .9, .75, .35, 1.0, .38, .4, .35, .42, .28, .22, .2, .12]) * np.array([1] * 4 + [bright] * 9)
    n = N(dur); y = modal(n, f * np.array(k), d, a, r, .0006) + .5 * modal(n, f * np.array(k) * 1.0017, d, a, r, .0006); return y + .25 * bp(noise(n, r), 1200, 5000) * dec(n, .012) * bright
# ------------------------------------------------------------------ hero
@sfx('step_snow', 6, -28, rnd=.08, wet=.05, ref=5)
def _(r): return mix(crunch(r, r.uniform(.15, .2)), (.8, thump(r, 95, 55, .12, .035, .2)), (.12, metal(r, 2300, .1, .02)))
@sfx('step_ice', 4, -28, rnd=.08, wet=.2, ref=5)
def _(r): return mix(modal(N(.2), r.uniform(.9, 1.1) * np.array([410, 930, 1720, 2900, 4300]), [.03, .025, .018, .012, .008], [1, .7, .5, .4, .3], r), (.5, thump(r, 130, 80, .1, .03)), (.35, whoosh(r, .16, 5000, 6500, 4000, .3, .3)))
@sfx('step_stone', 4, -31, rnd=.08, wet=.2, ref=5)
def _(r): return mix(thump(r, 170, 90, .12, .025, .9), (.5, grains(N(.14), r, 900 * dec(N(.14), .04), lambda r: click(r, .6, 1500, 6000))), (.15, metal(r, 1900, .12, .025)))
@sfx('roll', 4, -23, rnd=.05, wet=.08)
def _(r): return mix(cloth(r, .5, 45), (.8, crunch(r, .4, 1800)), (.5, thump(r, 110, 60, .25, .06, .3), .14), (.18, jingle(r, .3, 7, .025, .5, 2300), .1), (.5, whoosh(r, .4, 250, 900, 300, .35, .7)))
@sfx('backstep', 3, -26, rnd=.05, wet=.08)
def _(r): return mix(cloth(r, .28, 55), (.7, crunch(r, .22, 2000), .1), (.6, whoosh(r, .26, 300, 1200, 400, .3, .6)))
@sfx('swing_light', 5, -22, rnd=.06, wet=.08, skip=.04)
def _(r): return mix(whoosh(r, .3, 420, r.uniform(1700, 2300), 700, .42, .42, 2.6), (.45, whoosh(r, .24, 2500, 6200, 3000, .45, .3, 3)), (.035, metal(r, 1650, .4, .12) * np.minimum(1, T(N(.4)) / .08)))
@sfx('swing_heavy', 4, -19, rnd=.05, wet=.1, skip=.07)
def _(r): return mix(whoosh(r, .5, 160, r.uniform(700, 900), 220, .46, .55, 2.4), (.6, whoosh(r, .4, 900, 3300, 900, .5, .4, 3), .05), (.05, metal(r, 1100, .6, .2) * np.minimum(1, T(N(.6)) / .15)))
@sfx('hit_flesh', 6, -13, rnd=.05, wet=.12)
def _(r): return mix(thump(r, 190, 62, .3, .06, 1.1, .02), (1.1, bp(noise(N(.2), r), 900, 5200) * ar(N(.2), .001, .022)), (.8, cloth(r, .22, 90, 600, 5000)), (.55, whoosh(r, .2, 3800, 1600, 500, .1, .4, .6)), (.4, grains(N(.22), r, 700 * dec(N(.22), .05), lambda r: click(r, 1.5, 300, 1800)), .02))
@sfx('hit_heavy', 4, -10, rnd=.04, wet=.18, duck=[.25, .18])
def _(r): return mix(thump(r, 210, 44, .55, .13, 1.4, .03), (1.3, bp(noise(N(.3), r), 500, 5200) * ar(N(.3), .001, .035)), (.9, crunch(r, .2, 2500, 400, 4000)), (.6, cloth(r, .3, 70, 500, 4500)), (.25, metal(r, 720, .6, .12)))
@sfx('hit_armor', 4, -14, rnd=.05, wet=.2)
def _(r): return mix(metal(r, r.uniform(780, 960), .7, .13, 1.2), (.9, thump(r, 200, 90, .2, .04, 1)), (.3, bp(noise(N(.1), r), 3000, 9000) * dec(N(.1), .01)))
@sfx('block', 4, -13, rnd=.05, wet=.2)
def _(r): return mix(metal(r, r.uniform(430, 520), .6, .1, .8), (1.3, thump(r, 170, 65, .3, .07, 1.2)), (.5, metal(r, 1340, .35, .05, 1.2)), (.35, bp(noise(N(.1), r), 1500, 6000) * dec(N(.1), .012)))
@sfx('parry', 4, -11, wet=.5, key=2, duck=[.35, .3], hall=1)
def _(r):
    f = 1174.66; n = N(2.2); y = modal(n, f * np.array([1, 2, 1.5, 2.997, 4.21, 5.43, 6.79, 8.1]), [.75, .5, .35, .28, .16, .1, .07, .05], [1, .55, .25, .4, .5, .45, .35, .3], r, .0002)
    y += .5 * modal(n, f * np.array([1.003, 2.006, 4.2]), [.6, .4, .1], [1, .5, .5], r, .0002)
    return mix(y, (1.0, bp(noise(N(.12), r), 2500, 12000) * dec(N(.12), .007)), (1.2, thump(r, 260, 70, .3, .06, 1.2)), (.5, metal(r, 2100, .5, .05, 2)), (.12, grains(N(.7), r, 160 * dec(N(.7), .16), lambda r: click(r, 5, 4000, 11000)), .02))
@sfx('guard_break', 2, -11, wet=.3, duck=[.4, .5], muffle=[.55, .8])
def _(r): return mix(metal(r, 300, 1.2, .3, 1.1), (1.5, boom(r, 130, 42, 1.0, .22)), (.8, debris(r, .7, 120, 700, 4500, .16)), (.7, whoosh(r, .6, 2600, 700, 160, .06, .5, .7)))
def armour(r, d=.5, k=9): return mix(*[(r.uniform(.2, .7), metal(r, r.uniform(600, 2600), .25, r.uniform(.02, .06)), r.random() ** 1.4 * d) for _ in range(k)])
@sfx('hero_hurt', 5, -13, rnd=.03, wet=.12, duck=[.45, .4], muffle=[.5, .55])
def _(r):
    p = r.uniform(.92, 1.1); return mix(thump(r, 170, 52, .4, .1, 1.3), (.35, armour(r, .25)), (.7, bp(noise(N(.2), r), 400, 3500) * ar(N(.2), .001, .03)), (.42, norm(grunt(r, .34, [(0, 215 * p), (.08, 235 * p), (.34, 135 * p)], [(0, 'A'), (.34, '3')], .75, .5)), .035))
@sfx('hero_death', 1, -14, wet=.35, muffle=[.75, 2.2])
def _(r): return mix((.6, norm(grunt(r, 1.3, [(0, 210), (.15, 225), (.7, 140), (1.3, 85)], [(0, 'a'), (.6, '3'), (1.3, 'u')], .5, .8))), (.9, thump(r, 120, 45, .5, .15, 1), .75), (.6, armour(r, .7, 16), .72), (.6, crunch(r, .45, 2400), .78), (.25, metal(r, 1250, 1.4, .3), 1.15))
@sfx('drink', 2, -26, wet=.05)
def _(r):
    y = zeros(1.15); put(y, metal(r, 2400, .15, .03) * .25, 0)
    for i, at in enumerate([.2, .48, .77]):
        n = N(.16); f = scurve(n, [(0, 230 + 25 * i), (.05, 520 + 40 * i), (.16, 300)]); put(y, osc(f) * ar(n, .015, .035) + .3 * bp(noise(n, r), 300, 1600) * ar(n, .01, .03), at)
    return mix(y, (.3, norm(bp(noise(N(.35), r), 500, 2600) * np.sin(np.pi * np.linspace(0, 1, N(.35))) ** 2), .95))
@sfx('heal', 1, -20, wet=.45, key=2, hall=1)
def _(r):
    y = zeros(2.4)
    for i, p in enumerate([62, 69, 74, 78, 81, 86, 90]):
        f = 440 * 2 ** ((p - 69) / 12); m = N(1.9); put(y, modal(m, f * np.array([1, 2.001, 3.0]), [.6, .3, .1], [1, .3, .12], r) * np.minimum(1, T(m) / .03) * .6 ** (i * .3), i * .055)
    return mix(y, (.5, whoosh(r, 1.2, 300, 1500, 2600, .35, .5, 1.4)), (.4, osc(curve(N(1.4), [(0, 73), (.5, 147), (1.4, 147)])) * np.sin(np.pi * np.linspace(0, 1, N(1.4))) ** 1.5))
@sfx('no_stamina', 2, -27, wet=.05)
def _(r): return mix(norm(bp(noise(N(.4), r), 700, 2600) * np.sin(np.pi * np.linspace(0, 1, N(.4)) ** .6) ** 2), (.6, thump(r, 120, 70, .15, .04, .2)))
@sfx('lock_on', 1, -29, ui=1)
def _(r): return mix(metal(r, 1480, .5, .07, .7, 6), (.6, click(r, 2, 900, 1000)), (.35, osc(2217, N(.4)) * dec(N(.4), .09), .03))
@sfx('lock_off', 1, -32, ui=1)
def _(r): return mix(metal(r, 990, .4, .05, .6, 6), (.5, click(r, 2, 700, 800)))
@sfx('riposte', 2, -9, wet=.4, duck=[.55, .7], hall=1, key=2)
def _(r): return mix((1.2, thump(r, 240, 38, .9, .2, 1.6, .03)), (1.1, whoosh(r, .3, 6500, 3200, 900, .08, .35, .6)), (1, bp(noise(N(.35), r), 700, 6000) * ar(N(.35), .001, .05)), (.5, crunch(r, .3, 3000, 400, 3500), .02), (.55, bell(293.66, 2.8, r, .8, .45)), (.8, boom(r, 90, 30, 1.6, .4), .01))
@sfx('charge_hero', 1, -27, wet=.2, loop=1)
def _(r):
    n = N(2.0); y = sum(osc(73.4167 * k, n) * a for k, a in [(1, .5), (2, .6), (4, .35), (6, .22), (8, .15)]) * (1 + .4 * osc(8, n)); return loopify(y + .8 * sweepnoise(n, r, np.full(n, 2600.), .4), .3)
@sfx('charge_ready', 1, -20, wet=.4, key=2, hall=1)
def _(r): return mix(modal(N(1.3), 587.33 * np.array([1, 2, 3, 5.4]), [.4, .3, .15, .06], [1, .7, .4, .4], r), (.5, whoosh(r, .35, 1200, 5200, 7000, .6, .35)))
@sfx('lantern_burst', 2, -10, wet=.45, duck=[.4, .5], hall=1, key=2)
def _(r): return mix(boom(r, 130, 48, 1.1, .25, .8), (1.3, whoosh(r, .9, 500, 2600, 500, .1, .8, .8)), (.7, fire(r, 1.3, 1.2)), (.35, modal(N(2), 587.33 * np.array([1, 1.5, 2, 3, 4]), [.8, .6, .5, .3, .2], [1, .6, .6, .4, .3], r)), (.4, glass(r, .8, 70, .2, 3000, 9000)))
@sfx('dodge_perfect', 1, -19, wet=.5, key=2, hall=1)
def _(r): return mix(whoosh(r, .7, 5200, 1600, 260, .12, .4, .9), (.4, modal(N(1.2), 587.33 * np.array([1, 2.0, 3.01]), [.35, .25, .1], [1, .6, .3], r) * np.minimum(1, T(N(1.2)) / .05)), (.8, thump(r, 80, 40, .5, .16, 0)))
# ------------------------------------------------------------------ the boss
@sfx('boss_step', 5, -20, rnd=.05, wet=.22, ref=12)
def _(r): return mix((1.5, thump(r, 78, 34, .55, .14, .5, .05)), (.9, crunch(r, .3, 2600, 500, 4200)), (.10, jingle(r, .4, 7, .05), .05), (.4, lp(noise(N(.4), r), 120) * ar(N(.4), .01, .1) * 3))
@sfx('sack_whoosh', 4, -12, rnd=.05, wet=.22, ref=12)
def _(r): return mix((1.4, whoosh(r, .8, 70, 330, 90, .5, .8, 2)), (.6, whoosh(r, .6, 300, 1100, 250, .55, .6, 2.4), .08), (.5, cloth(r, .8, 24, 120, 1100)), (.16, debris(r, .7, 60, 700, 2600, .5), .05), (.10, tines(r, .8, 3)))
@sfx('sack_slam', 4, -7, rnd=.03, wet=.4, ref=14, duck=[.4, .5], hall=1)
def _(r): return mix((2.0, boom(r, 95, 29, 2.0, .5, .9)), (1.4, thump(r, 260, 60, .4, .08, 1.8)), (1.0, crunch(r, .5, 4200, 300, 4500, False)), (.7, debris(r, 1.3, 130, 250, 2600, .3), .02), (.9, bp(noise(N(.8), r), 150, 1400) * ar(N(.8), .002, .14)), (.22, tines(r, 1.8, 7), .12), (.10, jingle(r, .8, 14, .08), .03))
@sfx('sack_drag', 1, -23, wet=.15, ref=9, loop=1)
def _(r): n = N(2.6); return loopify(mix(bp(noise(n, r), 180, 1300) * (.5 + .5 * np.abs(lp(noise(n, r), 7)) / .02 * .3), (.4, grains(n, r, 260, lambda r: click(r, 1, 600, 3000))), (.2, grains(n, r, 5, lambda r: metal(r, r.uniform(700, 2000), .15, .03)))), .35)
@sfx('crozier_swing', 5, -11.5, rnd=.05, wet=.25, ref=12)
def _(r):
    p = r.uniform(.93, 1.07); y = whoosh(r, .62, 240, 1050 * p, 260, .47, .45, 2.6); n = len(y); f = scurve(n, [(0, 560 * p), (.29, 930 * p), (.62, 500 * p)]); sing = (osc(f) + .5 * osc(f * 2.01) + .3 * osc(f * 3.02)) * np.exp(-0.5 * ((T(n) - .3) / .1) ** 2)
    return mix((1.4, y), (.6, whoosh(r, .5, 1500, 5200, 1500, .5, .35, 3), .05), (.10, sing), (.8, whoosh(r, .62, 90, 260, 90, .5, .6, 2)))
@sfx('crozier_slam', 4, -7, rnd=.03, wet=.42, ref=14, duck=[.4, .5], hall=1)
def _(r): return mix((1.8, boom(r, 110, 34, 1.8, .42, .7)), (1.2, thump(r, 330, 70, .3, .06, 2)), (.5, metal(r, 392, 1.6, .4, .9)), (.8, glass(r, 1.2, 230, .2, 1500, 7000)), (.8, icecrack(r, .9)), (.8, bp(noise(N(.5), r), 250, 3000) * ar(N(.5), .001, .07)))
@sfx('crozier_draw', 1, -12, wet=.5, ref=14, hall=1)
def _(r):
    n = N(1.7); t = T(n); f = scurve(n, [(0, 420), (1.2, 1900), (1.7, 2100)]); pul = np.maximum(0, osc(curve(n, [(0, 34), (1.2, 95), (1.7, 40)]))) ** 3
    s = sum(reson(noise(n, r) * (.25 + pul), q, 28) for q in (640, 1180, 2230, 3710, 5200)) ; return mix((1.4, s * curve(n, [(0, 0), (.15, .7), (1.15, 1), (1.3, .15), (1.7, 0)])), (.5, sweepnoise(n, r, f, .3) * curve(n, [(0, .1), (1.2, 1), (1.35, 0), (1.7, 0)])), (1.1, metal(r, 440, 3.2, 1.1, 1.3), 1.2), (.8, boom(r, 80, 36, 1.5, .4), 1.2))
@sfx('boss_jump', 2, -15, wet=.25, ref=13)
def _(r): return mix((1.2, thump(r, 85, 38, .4, .1, .8)), (.9, crunch(r, .3, 3000, 400, 4000)), (1.1, whoosh(r, 1.0, 110, 700, 180, .3, .7, 1.4), .05), (.6, cloth(r, .9, 20, 120, 1400), .05), (.12, jingle(r, .7, 12), .05))
@sfx('boss_land', 3, -6, wet=.45, ref=16, duck=[.5, .6], hall=1)
def _(r): return mix((2.4, boom(r, 88, 26, 2.4, .6, 1.0)), (1.5, thump(r, 240, 48, .5, .1, 2)), (1, crunch(r, .6, 5000, 250, 4500, False)), (.9, debris(r, 1.6, 150, 180, 2300, .4)), (.7, icecrack(r, 1.2)), (.13, jingle(r, .9, 18), .05), (.8, bp(noise(N(1.1), r), 90, 900) * ar(N(1.1), .003, .22)))
def norm(x): return x / (np.max(np.abs(x)) + 1e-9)
def icecrack(r, dur=1.0):
    n = N(dur); y = np.zeros(n)
    for _ in range(r.integers(5, 9)):
        m = N(.32); f = scurve(m, [(0, r.uniform(2500, 5200)), (.05, r.uniform(500, 1100)), (.32, r.uniform(160, 400))]); put(y, (osc(f) + .4 * bp(noise(m, r), 900, 6000)) * ar(m, .0005, r.uniform(.02, .07)) * r.uniform(.3, 1), r.random() ** 2 * dur * .6)
    return y
def fire(r, dur=1.0, body=1.0):
    n = N(dur); m = np.abs(lp(noise(n, r), 9, 1)); m /= m.max(); e = np.sin(np.pi * np.clip(T(n) / dur, 0, 1) ** .5) ** .8
    return body * bp(noise(n, r), 70, 900, 1) * (.35 + m) * e + .5 * grains(n, r, 45 * e, lambda r: click(r, 2.2, 900, 5200)) + .16 * hp(noise(n, r), 2500) * m * e
@sfx('boss_roar', 2, -10, wet=.6, ref=18, duck=[.6, 2.0], hall=1)
def _(r):
    d = 2.9; n = N(d); e = curve(n, [(0, 0), (.12, .55), (.45, 1), (1.5, .95), (2.3, .5), (2.9, 0)])
    y = monster(r, d, [(0, 62), (.35, 104), (1.2, 92), (2.2, 66), (2.9, 44)], [(0, 'u'), (.35, 'a'), (1.4, 'a'), (2.2, 'O'), (2.9, 'u')], 1.0, .8, e, .9)
    hi = monster(r, d, [(0, 120), (.4, 235), (1.2, 205), (2.9, 90)], [(0, 'O'), (.5, 'A'), (2.9, 'u')], 1.0, .9, e, 1.2, (1, 1.49, .75))
    return mix((1.2, norm(y)), (.5, norm(hi)), (.9, norm(lp(noise(n, r), 140)) * e), (.4, norm(bp(noise(n, r), 1200, 4500)) * e ** 2))
def one_ho(r, p=1.0, d=.62):
    n = N(d); e = curve(n, [(0, 0), (.05, .35), (.10, 1), (.26, .85), (.5, .16), (d, 0)]); h = bp(noise(n, r), 350, 2600) * curve(n, [(0, 0), (.03, 1), (.10, .35), (.2, .05), (d, 0)])
    y = monster(r, d, [(0, 78 * p), (.1, 112 * p), (.3, 84 * p), (d, 58 * p)], [(0, 'O'), (.15, 'O'), (.4, 'o'), (d, 'u')], .55, .8, e, .3); return mix(norm(y), (.4, norm(h)))
for i, p in enumerate((1.12, 1.0, .88)):
    def f(r, p=p, i=i): return mix((1.25, one_ho(r, p, .7)), (1.0, norm(boom(r, 80, 30, 1.7, .4, .8)), .06), (.5, norm(whoosh(r, 1.1, 700, 260, 80, .1, .7, .7)), .08), (.05, jingle(r, .7, 14), .08))
    S['ho%d' % (i + 1)] = dict(fn=f, n=1, lvl=-7, kw=dict(wet=.55, ref=18, duck=[.5, .55], hall=1))
@sfx('hohoho', 2, -11, wet=.6, ref=18, duck=[.4, 2.2], hall=1)
def _(r): return mix(*[(1 - .08 * i, one_ho(r, p, .55), at) for i, (p, at) in enumerate([(1.1, 0), (1.16, .42), (1.04, .82), (.94, 1.24), (.82, 1.72)])])
@sfx('boss_breath', 3, -23, wet=.2, ref=10)
def _(r): n = N(1.9); e = np.sin(np.pi * np.linspace(0, 1, n) ** .8) ** 2; return mix(sweepnoise(n, r, scurve(n, [(0, 380), (.7, 700), (1.9, 260)]), .8) * e, (.35, monster(r, 1.9, [(0, 46), (1.9, 38)], [(0, 'O'), (1.9, 'u')], 1, .8, e, 1.5)))
@sfx('boss_hurt', 5, -15, rnd=.05, wet=.3, ref=14)
def _(r): p = r.uniform(.88, 1.12); d = .5; return norm(monster(r, d, [(0, 118 * p), (.1, 126 * p), (d, 62 * p)], [(0, 'A'), (.2, 'O'), (d, 'u')], .8, .8, curve(N(d), [(0, 0), (.03, 1), (.2, .7), (d, 0)]), .5))
@sfx('boss_stagger', 2, -10, wet=.5, ref=16, duck=[.55, 1.0], hall=1)
def _(r): return mix(norm(monster(r, 1.5, [(0, 140), (.2, 128), (.8, 76), (1.5, 48)], [(0, 'a'), (.7, 'O'), (1.5, 'u')], .9, .8, curve(N(1.5), [(0, 0), (.05, 1), (.6, .7), (1.5, 0)]), .7)), (.8, norm(boom(r, 90, 30, 1.6, .4)), .42), (.5, norm(crunch(r, .5, 3500, 300, 4000)), .42), (.08, jingle(r, .8, 20), .4), (.35, bell(146.83, 3, r, .9, .5), .0))
@sfx('boss_death', 1, -12, wet=.7, ref=20, duck=[.6, 4], hall=1)
def _(r):
    d = 4.6; e = curve(N(d), [(0, 0), (.1, 1), (1.2, .8), (2.4, .55), (3.6, .28), (d, 0)]); return mix(norm(monster(r, d, [(0, 128), (.4, 112), (1.6, 82), (3, 52), (d, 34)], [(0, 'a'), (1.2, 'O'), (2.6, 'o'), (d, 'u')], .9, .8, e, .8)), (.5, norm(boom(r, 70, 26, 2.6, .8)), 1.1), (.35, norm(debris(r, 3.5, 60, 200, 2500, 1.4)), 1.2), (.4, bell(110, 6, r, .7, .9), 2.6))
@sfx('list_write', 4, -22, wet=.12, ref=16)
def _(r):
    d = .92; n = N(d); y = np.zeros(n); at = 0.0
    while at < d - .16:
        m = N(r.uniform(.035, .11)); s = np.sin(np.pi * np.linspace(0, 1, m)) ** .6; c = r.uniform(2600, 5200); g = bp(noise(m, r), c * .65, c * 1.5) * s * (.6 + .4 * np.abs(osc(r.uniform(60, 140), m))); put(y, g * r.uniform(.5, 1), at); at += m / SR + r.uniform(.004, .05)
    put(y, thump(r, 420, 240, .06, .012, .8) * .8, d - .09); return mix(y, (.35, reson(y, 780, 4)))
@sfx('list_line', 2, -28, ui=1)
def _(r): return S['list_write']['fn'](r)[:N(.5)]
@sfx('list_unroll', 2, -21, wet=.25, ref=14)
def _(r): n = N(1.0); return mix(grains(n, r, 900 * curve(n, [(0, .3), (.2, 1), (.6, .7), (1, 0)]), lambda r: click(r, r.uniform(.4, 2.2), 900, 6500)), (.9, cloth(r, 1.0, 60, 500, 4200)), (.5, whoosh(r, .7, 300, 1300, 400, .4, .6)), (.7, thump(r, 180, 90, .2, .05, .8), .72))
@sfx('bell_toll', 1, -10, wet=.6, ref=30, key=2, hall=1)
def _(r): return bell(146.83, 7, r, .9, 1.0)
def tiny(r, f0, f1, d, vow='i', br=.7): return norm(grunt(r, d, [(0, f0), (d, f1)], [(0, vow), (d, 'e' if vow == 'i' else 'u')], .35, br, 0, 1.45))
@sfx('clerks_giggle', 5, -29, rnd=.06, wet=.5, ref=16)
def _(r):
    """the little clerks behind the fence. They enjoy it when you are hit"""
    y = zeros(1.5)
    for v in range(4):
        f = r.uniform(430, 760); at = r.uniform(0, .3); k = r.integers(3, 7); sp = r.uniform(.085, .13)
        for i in range(k): put(y, tiny(r, f * (1.1 - .05 * i), f * (.95 - .05 * i), .07, 'i') * r.uniform(.5, 1) * .85 ** i, at + i * sp)
    return y
@sfx('clerks_gasp', 3, -28, rnd=.05, wet=.5, ref=16)
def _(r):
    y = zeros(1.0)
    for v in range(5): d = r.uniform(.25, .4); n = N(d); put(y, .8 * norm(sweepnoise(n, r, scurve(n, [(0, 1200), (d, 3400)]), .4) * np.sin(np.pi * np.linspace(0, 1, n)) ** .7) + .35 * tiny(r, r.uniform(480, 640), r.uniform(700, 900), d, 'o', .9)[:n], r.uniform(0, .12))
    return y
@sfx('deer_broken', 2, -13, wet=.9, ref=22, hall=1)
def _(r):
    """one of his eight is gone for good: a low bell, and a call that does not come back"""
    d = 2.6; e = curve(N(d), [(0, 0), (.25, .8), (.9, 1), (1.8, .4), (d, 0)]); call = grunt(r, d, [(0, 190), (.3, 330), (1.0, 300), (d, 170)], [(0, 'u'), (.4, 'o'), (d, 'u')], .35, .9, .25, 1.15, e)
    return mix((.8, norm(bell(98, 6, r, .5, .8))), (.55, norm(lp(call, 1700))), (.25, norm(jingle(r, 1.2, 9, .12, .8, 4200)), .5))
@sfx('clock_chime', 1, -20, wet=1.0, key=2, hall=1)
def _(r):
    """the cathedral clock, far up: soft hammer, bright bronze (never to be confused with the toll that warns of a grab)"""
    return lp(mix((.8, bell(587.33, 5, r, .55, .7)), (.4, bell(293.66, 5, r, .3, .8))), 3200)
@sfx('grab', 2, -15, wet=.2, ref=12)
def _(r): return mix((1.2, whoosh(r, .5, 120, 600, 150, .4, .7, 1.6)), (1, cloth(r, .5, 35, 200, 3000)), (1.0, thump(r, 150, 55, .3, .08, 1), .3))
@sfx('gift_throw', 3, -18, rnd=.05, wet=.2, ref=11)
def _(r): return mix(whoosh(r, .5, 260, 1100, 400, .35, .5), (.4, cloth(r, .3, 50)), (.10, jingle(r, .5, 8), .05))
@sfx('gift_tick', 2, -24, wet=.12, ref=8, rnd=0)
def _(r): return mix(modal(N(.12), np.array([2100, 3480, 5210]), [.012, .008, .005], [1, .8, .6], r), (.4, thump(r, 320, 220, .05, .01, .5)))
@sfx('gift_explode', 4, -7, rnd=.05, wet=.42, ref=14, duck=[.45, .5], hall=1)
def _(r): return mix((2, boom(r, 120, 32, 1.9, .42, 1.2)), (1.6, bp(noise(N(.9), r), 100, 2600) * ar(N(.9), .001, .12)), (.9, fire(r, 1.4)), (.25, tines(r, 1.8, 8), .05), (.5, debris(r, 1.2, 160, 500, 4500, .25), .02), (.7, hp(noise(N(.2), r), 2500) * dec(N(.2), .015)))
@sfx('coal_throw', 3, -18, rnd=.06, wet=.2, ref=11)
def _(r): return mix(whoosh(r, .55, 180, 800, 240, .35, .6), (.5, fire(r, .5)))
@sfx('coal_hit', 4, -13, rnd=.06, wet=.3, ref=11)
def _(r): return mix((1.3, thump(r, 170, 48, .4, .09, 1.5)), (.7, debris(r, .6, 110, 300, 2200, .13)), (.5, fire(r, .8)), (.4, hp(noise(N(1.0), r), 3500) * ar(N(1.0), .03, .22)))
@sfx('fire_whoosh', 3, -14, rnd=.05, wet=.3, ref=12)
def _(r): return mix((1.3, whoosh(r, 1.1, 130, 720, 200, .28, .9, 1.2)), (1, fire(r, 1.2)))
@sfx('fire_loop', 1, -27, wet=.12, ref=7, loop=1)
def _(r): n = N(3.4); m = np.abs(lp(noise(n, r), 7, 1)); m /= m.max(); return loopify(bp(noise(n, r), 70, 800, 1) * (.4 + m) + .5 * grains(n, r, 22, lambda r: click(r, 2.4, 900, 5000)), .4)
@sfx('ice_crack', 4, -17, rnd=.06, wet=.4, ref=11)
def _(r): return mix(icecrack(r, 1.0), (.6, thump(r, 140, 60, .3, .07, .8)))
@sfx('ice_spike', 4, -12, rnd=.05, wet=.35, ref=11)
def _(r): return mix((1, icecrack(r, .5)), (1, glass(r, .9, 260, .13, 1300, 6500)), (1.2, thump(r, 200, 50, .4, .09, 1.5)), (.6, whoosh(r, .35, 600, 3600, 5200, .5, .4, 1.4)))
@sfx('ice_shatter', 4, -14, rnd=.06, wet=.35, ref=11)
def _(r): return mix(glass(r, 1.3, 420, .17), (.7, thump(r, 220, 90, .2, .04, 1.3)), (.6, hp(noise(N(.2), r), 2500) * dec(N(.2), .02)))
@sfx('shockwave', 3, -10, rnd=.03, wet=.4, ref=15, hall=1)
def _(r): return mix((1.8, boom(r, 70, 28, 1.8, .45, .8)), (1.4, whoosh(r, 1.4, 1500, 420, 90, .06, .7, .8)), (.5, crunch(r, .7, 2600, 500, 5000, False), .05))
@sfx('snow_burst', 4, -18, rnd=.06, wet=.15, ref=9)
def _(r): return mix(bp(noise(N(.7), r), 350, 5000) * ar(N(.7), .004, .11), (.8, crunch(r, .35, 3200, 700, 6500, False)), (.8, thump(r, 120, 55, .3, .07, .5)))
@sfx('wood_break', 4, -13, rnd=.06, wet=.25, ref=10)
def _(r):
    y = zeros(1.0)
    for i in range(9): put(y, modal(N(.16), r.uniform(240, 900) * np.array([1, 2.1, 3.4, 5.2]), [.03, .02, .012, .007], [1, .7, .5, .4], r, .0002) * r.uniform(.4, 1), r.random() ** 2.4 * .5)
    return mix(y, (.9, thump(r, 180, 80, .3, .06, 1.6)), (.5, grains(N(.7), r, 500 * dec(N(.7), .12), lambda r: click(r, 1.4, 700, 4000))))
@sfx('stone_break', 4, -12, rnd=.06, wet=.3, ref=11)
def _(r): return mix((1.4, thump(r, 170, 48, .5, .11, 1.8)), (1.1, debris(r, 1.3, 190, 220, 2000, .26)), (.7, bp(noise(N(.4), r), 300, 3000) * ar(N(.4), .001, .05)))
@sfx('lantern_break', 3, -15, rnd=.06, wet=.3, ref=9)
def _(r): return mix(glass(r, 1.1, 300, .14, 2200, 9500), (.5, metal(r, 860, .6, .1)), (.4, fire(r, .5)), (.5, thump(r, 200, 100, .2, .04, 1)))
@sfx('phase_shift', 1, -9, wet=.5, duck=[.6, 1.6], st=1, hall=1)
def _(r):
    n = N(4.2); y = np.zeros(n)
    for p, a in [(26, 1), (38, 1), (45, .7), (50, .55), (51, .4), (57, .3)]:
        for d in (-.09, .07, .0): f = 440 * 2 ** ((p + d - 69) / 12); y += a * saw(np.full(n, f), ph=r.random())
    br = curve(n, [(0, 60), (.09, 2600), (.6, 1500), (2, 600), (4.2, 120)]); z = sum(lp(y, c) * np.clip(1 - np.abs(np.log2(br / c)), 0, 1) for c in (60, 120, 240, 480, 960, 1920, 3840)) * curve(n, [(0, 0), (.05, 1), (.7, .85), (4.2, 0)])
    return mix((.9, sat(norm(z), 2)), (1.3, norm(boom(r, 85, 27, 3, .8))), (.35, bell(73.42, 5, r, 1, .8)), (.3, norm(metal(r, 210, 2.5, .7, 1.4))))
@sfx('charge_up', 2, -14, wet=.35, ref=13)
def _(r): n = N(1.2); f = scurve(n, [(0, 90), (1.2, 420)]); e = curve(n, [(0, 0), (1.1, 1), (1.2, 0)]) ** 1.6; return mix(e * sat(osc(f) + .6 * osc(f * 1.5) + .4 * saw(f), 1.5), (1, sweepnoise(n, r, scurve(n, [(0, 250), (1.2, 4500)]), .5) * e))
@sfx('sleigh_bells', 2, -15, wet=.4, ref=18, rnd=0, hall=1)
def _(r):
    y = zeros(3.6)
    for i in range(13): put(y, jingle(r, .4, 24, .1, .25, 4600) * np.interp(i, [0, 5, 12], [.3, 1, .4]), .04 + i * .26)
    return y
@sfx('stampede', 1, -11, wet=.4, ref=18, hall=1)
def _(r):
    d = 3.8; y = zeros(d); e = lambda t: np.interp(t, [0, 1.2, 2.2, d], [.15, .8, 1, .05]); t = 0
    while t < d - .3:
        for k in (0, .075, .15): put(y, thump(r, r.uniform(110, 160), 48, .22, .055, .9) * e(t) * r.uniform(.6, 1), t + k + r.normal(0, .012))
        t += r.uniform(.17, .23)
    z = zeros(d)
    for i in range(int(d / .22)): put(z, jingle(r, .3, 16, .08, .25, 4800) * e(i * .22), i * .22)
    return mix((1.3, y), (.18, z), (.5, norm(crunch(r, d - .2, 1200, 500, 4500, False)) * np.interp(T(N(d - .14)), [0, 2, d], [.2, 1, 0])), (.7, whoosh(r, d, 120, 500, 160, .55, .8, 1.5)))
@sfx('tell_flash', 2, -14, wet=.55, rnd=0, ref=22, hall=1)
def _(r): n = N(1.1); return mix((.8, modal(n, np.array([1318, 1396, 2793, 4430, 6100]), [.28, .28, .16, .09, .05], [1, .9, .6, .45, .3], r, .001)), (.9, whoosh(r, .35, 1500, 7000, 3500, .28, .35, 1.5)), (.7, thump(r, 110, 52, .5, .15, .3)))
@sfx('tell_grab', 1, -13, wet=.55, rnd=0, ref=22, hall=1)
def _(r): n = N(1.5); return mix((.7, modal(n, np.array([233, 247, 493, 659, 1180, 1970]), [.6, .6, .35, .25, .15, .1], [1, .95, .6, .5, .4, .3], r, .001)), (1.1, thump(r, 95, 41, .8, .25, .3)), (.6, whoosh(r, .45, 900, 4200, 1800, .3, .4, 1.5)))
@sfx('frost_breath', 2, -15, wet=.3, ref=12)
def _(r): n = N(1.9); e = curve(n, [(0, 0), (.2, 1), (1.4, .8), (1.9, 0)]); return mix(sweepnoise(n, r, scurve(n, [(0, 700), (.4, 2600), (1.9, 1500)]), .9) * e, (.5, glass(r, 1.8, 90, 1.2, 3000, 10000)), (.8, lp(noise(n, r), 200) * e * 2))
@sfx('heartbeat', 1, -22, ui=1)
def _(r): return mix(thump(r, 72, 44, .3, .07, .1), (.7, thump(r, 66, 40, .3, .06, .1), .19))
@sfx('chimney_fall', 1, -13, wet=.4, ref=18, hall=1)
def _(r): n = N(1.5); f = scurve(n, [(0, 1500), (1.5, 260)]); e = curve(n, [(0, 0), (1.35, 1), (1.5, 0)]) ** 1.7; return mix((1.2, sweepnoise(n, r, f, .5) * e), (.25, osc(f * .5) * e), (.12, jingle(r, 1.2, 30, .08, .6) * e[:N(1.2)]))
@sfx('present_open', 1, -18, wet=.4, key=2, hall=1)
def _(r): return mix((.8, cloth(r, .4, 60, 600, 5000)), (.6, tines(r, 2.0, 1), .25), *[(.7, modal(N(1.2), 440 * 2 ** ((p - 69) / 12) * np.array([1, 2, 5.4]), [.5, .25, .05], [1, .25, .3], r), .3 + i * .11) for i, p in enumerate([74, 78, 81, 86, 90])])
@sfx('sword_draw', 1, -20, wet=.3)
def _(r): n = N(.55); return mix(sweepnoise(n, r, scurve(n, [(0, 1800), (.5, 5200), (.55, 5200)]), .25) * curve(n, [(0, 0), (.42, 1), (.55, 0)]), (.5, metal(r, 1500, 1.2, .3), .4))
@sfx('church_door', 1, -13, wet=.6, ref=30, hall=1)
def _(r):
    n = N(2.6); pul = np.maximum(0, osc(np.interp(T(n), [0, .8, 2.2], [26, 62, 30]) * (1 + .1 * lp(noise(n, r), 5) / .01 * .1))) ** 5; y = sum(reson(noise(n, r) * pul, f, 22) for f in (190, 330, 520, 860, 1340)) * curve(n, [(0, 0), (.2, 1), (2.0, .7), (2.3, 0), (2.6, 0)]); return mix((1.2, norm(y)), (1.2, norm(boom(r, 80, 30, 2.2, .6)), 2.25))
@sfx('sting_open', 1, -12, wet=.5, key=2, hall=1)
def _(r):
    """root and fifth only, so it fits every chord: the whole orchestra notices what you did"""
    n = N(2.6); y = np.zeros(n); t = T(n)
    for p, a in ((38, 1), (45, .7), (50, 1), (57, .6), (62, .7), (69, .35)):
        for d in (-.07, .06): y += a * saw(np.full(n, 440 * 2 ** ((p + d - 69) / 12)), ph=r.random())
    cut = 300 + 3600 * np.exp(-t / .5); w = [np.clip(1 - np.abs(np.log2(cut / c)), 0, 1) for c in (250, 500, 1000, 2000, 4000)]; z = sum(lp(y, c, 3) * k for c, k in zip((250, 500, 1000, 2000, 4000), w)) / (sum(w) + 1e-6)
    return mix((.9, norm(z) * np.minimum(1, t / .012) * np.exp(-t / .9)), (.55, norm(boom(r, 90, 36, 1.8, .5))), (.35, bell(293.66, 2.6, r, 1.1, .5)), (.25, norm(hp(noise(n, r), 4000, 1) * np.exp(-t / .5))))
@sfx('guard', 3, -29, rnd=.05, wet=.08)
def _(r): return mix((.8, cloth(r, .18, 70, 400, 3200)), (.35, metal(r, r.uniform(1100, 1500), .3, .04, .8)), (.5, thump(r, 160, 90, .1, .02, .5)))
@sfx('dodge', 4, -24, rnd=.07, wet=.12)
def _(r): return mix(whoosh(r, .32, 3200, 1500, 380, .22, .4, 1.6), (.5, cloth(r, .24, 60)))
@sfx('perfect_dodge', 2, -12.5, wet=.55, key=2, hall=1, duck=[.5, .45])
def _(r):
    n = N(1.5); t = T(n); y = modal(n, 587.33 * np.array([1, 2.0, 3.01, 4.0, 6.02]), [.5, .4, .25, .2, .1], [.7, 1, .6, .4, .25], r) * np.minimum(1, t / .05)
    return mix((.6, y), (1.0, whoosh(r, .6, 6500, 1800, 260, .1, .4, .8)), (1.2, osc(scurve(N(.7), [(0, 150), (.7, 42)])) * ar(N(.7), .01, .22)), (.25, glass(r, .9, 60, .3, 4000, 10000)))
@sfx('lantern_ready', 1, -19, wet=.4, key=2, hall=1)
def _(r): return mix(*[(1 - .15 * i, modal(N(1.4), 440 * 2 ** ((p - 69) / 12) * np.array([1, 2, 3.0, 5.4]), [.45, .25, .1, .05], [1, .4, .15, .2], r), i * .09) for i, p in enumerate([74, 81])], (.8, fire(r, .7)), (.5, whoosh(r, .5, 200, 800, 300, .25, .7)))
# ------------------------------------------------------------------ interface and stings
@sfx('ui_move', 3, -33, ui=1, rnd=.03)
def _(r): return mix(click(r, 1.6, 1100, 1500), (.5, grains(N(.07), r, 700 * dec(N(.07), .02), lambda r: click(r, .6, 2500, 6500))), (.25, modal(N(.2), [1174.7, 2349], [.04, .02], [1, .4], r)))
@sfx('ui_select', 1, -22, ui=1, hall=1, wet=.35)
def _(r): return mix(bell(293.66, 1.8, r, .8, .3), (.7, thump(r, 130, 60, .3, .07, .7)))
@sfx('ui_back', 1, -26, ui=1, wet=.2)
def _(r): return mix(modal(N(.5), [440, 881, 1330], [.1, .06, .03], [1, .5, .3], r), (.6, thump(r, 110, 60, .2, .05, .5)))
@sfx('ui_start', 1, -11, ui=1, hall=1, wet=.6, st=1)
def _(r): return mix(bell(146.83, 5, r, 1, .8), (1.0, norm(boom(r, 90, 30, 2.4, .7))), (.7, norm(whoosh(r, 1.5, 3500, 900, 150, .05, .7, .8))), (.12, jingle(r, .9, 20)))
@sfx('naughty', 1, -9, ui=1, hall=1, wet=.5)
def _(r):
    n = N(5.0); t = T(n); y = np.zeros(n)
    for p, a in ((26, 1), (38, .9), (45, .5), (50, .55), (51, .42), (57, .25)):
        for d in (-.08, .06): y += a * saw(np.full(n, 440 * 2 ** ((p + d - .5 * np.exp(-t / .1) - 69) / 12) if False else 440 * 2 ** ((p + d - 69) / 12)), ph=r.random())
    cut = 220 + 1900 * np.exp(-t / .9); C = (160, 320, 640, 1280, 2560); w = [np.clip(1 - np.abs(np.log2(cut / c)), 0, 1) for c in C]; z = sum(lp(y, c, 3) * k for c, k in zip(C, w)) / (sum(w) + 1e-6)
    return mix((.8, norm(z) * np.minimum(1, t / .02) * np.exp(-t / 1.5)), (1.1, norm(boom(r, 92, 34, 3.0, .8, .9))), (.75, norm(bell(73.42, 5, r, .9, .9))), (.35, norm(bell(146.83, 5, r, 1.0, .8))), (.3, norm(debris(r, 1.2, 60, 300, 2500, .3)), .02))
@sfx('nice', 1, -13, ui=1, hall=1, wet=.6)
def _(r): return mix((.8, norm(bell(146.83, 7, r, .7, 1))), *[(.55 - .03 * i, norm(bell(440 * 2 ** ((p - 69) / 12), 5, r, .7, .55)), .12 + i * .13) for i, p in enumerate((62, 66, 69, 74, 78, 81, 86))], (.25, norm(whoosh(r, 2.4, 600, 3000, 5000, .4, .6, 1.3))))
MIXES = {}
def mix(*parts):
    P = [(p if isinstance(p, tuple) else (1.0, p)) for p in parts]; P = [(p + (0.0,))[:3] for p in P]
    n = max(len(x) + N(at) for _, x, at in P); y = np.zeros(n)
    for g, x, at in P: put(y, x, at, g)
    return y
def loopify(x, xf):
    k = N(xf); w = np.linspace(0, 1, k); y = x[k:].copy(); y[-k:] = y[-k:] * np.sqrt(1 - w) + x[:k] * np.sqrt(w); return y
def small(x, want=6.5):
    """A laptop speaker plays nothing below ~200 Hz. What would be lost there is said once more in its overtones,
    so that the weight of a blow survives on it. The ear puts the missing bass back underneath."""
    pk = lambda v: 10 * np.log10(np.convolve(v ** 2, np.ones(2400) / 2400, 'same').max() + 1e-12) if len(v) > 4800 else 10 * np.log10((v ** 2).mean() + 1e-12)
    h = hp(x, 220, 4); full = pk(x)
    if full - pk(h) <= want: return x
    b = lp(x, 170, 4); env = np.sqrt(np.maximum(0, lp(b ** 2, 14, 1))) + 1e-5; q = b / (env + .02 * np.abs(b).max())
    z = bp(np.tanh(2.4 * q) + .55 * np.abs(q), 230, 1000) * env; g = .02
    while g < 6 and full - pk(hp(x + g * z, 220, 4)) > want: g *= 1.12
    return x + g * z
def render(job):
    name, i = job; d = S[name]; r = rng(abs(hash_(name)) + i * 7919); x = np.nan_to_num(d['fn'](r))
    x = hp(x, 36); 
    if not d['kw'].get('loop'): x = trim(x); x = fadeout(x, min(.4, len(x) / SR * .3))
    x = level(x, d['lvl']); return name, i, x if d['kw'].get('loop') else limit(small(x))
def hash_(s):
    h = 5381
    for c in s: h = (h * 33 + ord(c)) % 1000003
    return h
if __name__ == '__main__':
    jobs = [(k, i) for k, d in S.items() for i in range(d['n'])]
    with Pool(14) as p: res = p.map(render, jobs, chunksize=1)
    snd = {}; parts = [np.zeros(N(.25))]; at = .25
    # a sync click: the player finds it after decoding and corrects whatever delay the codec added
    parts[0][N(.1)] = .9; parts[0][N(.1) + 1] = -.9
    for name, i, x in res:
        kw = S[name]['kw']; e = snd.setdefault(name, dict(v=[], **{k: v for k, v in kw.items() if k != 'st'})); pad = np.zeros(N(.06)); e['v'].append([round(at, 5), round(len(x) / SR, 5)]); parts += [x, pad]; at += (len(x) + len(pad)) / SR
    y = np.concatenate(parts).astype('<f4'); tmp = os.environ.get('TMPDIR', '/tmp') + '/sfx.f32'; y.tofile(tmp)
    for ext, args in (('ogg', ['-c:a', 'libopus', '-b:a', '72k']), ('mp3', ['-c:a', 'libmp3lame', '-b:a', '128k'])):
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', tmp, *args, tmp + '.' + ext], check=True)
    alias = dict(ho='ho2', deflect='parry', ui_confirm='ui_select', quill='list_line', paper='list_unroll', art='lantern_burst', step='step_snow')
    for a, b in alias.items(): snd[a] = snd[b]
    with open(tmp + '.json', 'w') as f: json.dump(dict(file='sfx.ogg', alt='sfx.mp3', sync=.1, sounds=snd), f, separators=(',', ':'))
    import shutil
    for ext in ('ogg', 'mp3', 'json'): shutil.copyfile(tmp + '.' + ext, os.path.join(OUT, '.sfx.' + ext)); os.replace(os.path.join(OUT, '.sfx.' + ext), os.path.join(OUT, 'sfx.' + ext))      # whole files only: somebody may be playing
    print(len(S), 'sounds', len(res), 'takes', round(at, 1), 's')
