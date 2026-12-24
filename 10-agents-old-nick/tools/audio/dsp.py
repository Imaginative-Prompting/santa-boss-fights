# Small synthesis toolbox (numpy/scipy). Everything heard in the game starts here as numbers.
import numpy as np
from scipy import signal
SR = 48000
def rng(seed): return np.random.default_rng(seed)
def N(s): return int(round(s * SR))
def T(n): return np.arange(n) / SR
def zeros(s): return np.zeros(N(s))
def noise(n, r): return r.standard_normal(n)
def pink(n, r):
    X = np.fft.rfft(r.standard_normal(n)); f = np.fft.rfftfreq(n, 1 / SR); f[0] = f[1] if n > 1 else 1
    x = np.fft.irfft(X / np.sqrt(np.maximum(f, 20)), n); return x / (np.std(x) + 1e-9)
def _sos(kind, f, order):
    f = np.clip(np.asarray(f, float), 10, SR * 0.49); return signal.butter(order, f, kind, fs=SR, output='sos')
def lp(x, f, o=2): return signal.sosfilt(_sos('low', f, o), x)
def hp(x, f, o=2): return signal.sosfilt(_sos('high', f, o), x)
def bp(x, a, b, o=2): return signal.sosfilt(_sos('band', [a, b], o), x)
def reson(x, f, q):
    b, a = signal.iirpeak(min(f, SR * .48), q, fs=SR); return signal.lfilter(b, a, x)
def dec(n, tau): return np.exp(-T(n) / tau)
def ar(n, a, tau):
    t = T(n); return np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) / tau)
def curve(n, pts):
    """piecewise linear envelope: [(sec, value), ...]"""
    p = np.array(pts, float); return np.interp(T(n), p[:, 0], p[:, 1])
def scurve(n, pts):
    p = np.array(pts, float); return np.exp(np.interp(T(n), p[:, 0], np.log(np.maximum(p[:, 1], 1e-5))))
def osc(f, n=None, ph=0.0):
    if np.isscalar(f): return np.sin(2 * np.pi * f * T(n) + ph)
    return np.sin(2 * np.pi * np.cumsum(f) / SR + ph)
def saw(f, n=None, ph=0.0):
    """band-limited saw (polyBLEP) for scalar or array frequency"""
    if np.isscalar(f): f = np.full(n, float(f))
    dt = f / SR; p = (np.cumsum(dt) + ph) % 1.0; y = 2 * p - 1
    a = p < dt; t = p[a] / dt[a]; y[a] -= t + t - t * t - 1
    b = p > 1 - dt; t = (p[b] - 1) / dt[b]; y[b] -= t * t + t + t + 1
    return y
def modal(n, freqs, taus, amps, r=None, strike=0.0008):
    t = T(n); y = np.zeros(n)
    for f, d, a in zip(freqs, taus, amps):
        if f > SR * .46: continue
        ph = r.uniform(0, 6.283) if r is not None else 0
        m = min(n, int(d * 9 * SR) + 1); y[:m] += a * np.sin(2 * np.pi * f * t[:m] + ph) * np.exp(-t[:m] / d)
    k = max(1, int(strike * SR)); y[:k] *= np.linspace(0, 1, k); return y
def sat(x, g=1.0): return np.tanh(x * g) / np.tanh(g) if g > 0 else x
def put(dst, src, at, g=1.0):
    i = N(at); 
    if i < 0: src = src[-i:]; i = 0
    m = min(len(src), len(dst) - i)
    if m > 0: dst[i:i + m] += src[:m] * g
    return dst
_FB = {}
def sweepnoise(n, r, fc, bw=0.55, tilt=0.0, src=None, lo=30, hi=18000, bands=34):
    """noise whose spectral centre follows fc(t) (Hz array): a smooth, organic moving band. bw in octaves"""
    x = src if src is not None else noise(n, r)
    X = np.fft.rfft(x, n * 1); f = np.fft.rfftfreq(n, 1 / SR); lf = np.log2(np.maximum(f, 1))
    cs = np.linspace(np.log2(lo), np.log2(hi), bands); w = cs[1] - cs[0]; y = np.zeros(n); lfc = np.log2(np.maximum(fc, 20))
    bwv = bw if np.ndim(bw) else np.full(n, bw)
    for c in cs:
        g = np.exp(-0.5 * ((lfc - c) / bwv) ** 2)
        if g.max() < 1e-3: continue
        H = np.clip(1 - np.abs(lf - c) / w, 0, 1); y += np.fft.irfft(X * H, n) * g * 2 ** (tilt * (c - 10))
    return y
def grains(n, r, density, make, amp=lambda t: 1.0):
    """poisson grains. density(t)/s array, make(r) -> small array"""
    y = np.zeros(n); d = density if np.ndim(density) else np.full(n, density)
    hits = np.nonzero(r.random(n) < d / SR)[0]
    for i in hits:
        g = make(r); m = min(len(g), n - i); y[i:i + m] += g[:m] * amp(i / SR)
    return y
def click(r, ms=1.5, lo=1500, hi=7000):
    m = N(ms / 1000 * 4); f = np.exp(r.uniform(np.log(lo), np.log(hi))); t = T(m)
    return np.sin(2 * np.pi * f * t + r.uniform(0, 6)) * np.exp(-t / (ms / 1000)) * r.uniform(.3, 1)
_IR = {}
def ir(length=2.4, tau=0.6, bright=5000, seed=3, pre=0.0, stereo=True, lowtau=None, early=True):
    k = (length, tau, bright, seed, pre, stereo, lowtau, early)
    if k in _IR: return _IR[k]
    r = rng(seed); n = N(length); t = T(n); chs = []
    for ch in range(2 if stereo else 1):
        y = np.zeros(n); edges = [30, 180, 400, 900, 2000, 4200, 8000, 15000]
        w = r.standard_normal(n)
        for i in range(len(edges) - 1):
            fc = np.sqrt(edges[i] * edges[i + 1]); tk = tau * (1.25 if fc < 300 else 1.0) / (1 + (fc / bright) ** 1.3)
            if lowtau and fc < 300: tk = lowtau
            g = 1.0 / (1 + (fc / bright) ** 1.0); y += bp(w, edges[i], edges[i + 1]) * np.exp(-t / tk) * g
        y *= np.minimum(1, t / 0.012 + 0.05)
        if early:
            for _ in range(14):
                i = N(r.uniform(0.006, 0.09)); y[i:i + 40] += r.choice([-1, 1]) * r.uniform(.6, 2.2) * np.exp(-np.arange(40) / 6.0)
        if pre: y = np.concatenate([np.zeros(N(pre)), y])
        chs.append(y / np.sqrt(np.sum(y ** 2)))
    out = np.array(chs) if stereo else chs[0]; _IR[k] = out; return out
def conv(x, h): return signal.oaconvolve(x, h)
def verb(x, wet=0.3, **kw):
    """mono in -> stereo out (or keeps stereo)"""
    h = ir(**kw); L = x if x.ndim == 1 else x[0]; R = x if x.ndim == 1 else x[1]
    n = len(L) + h.shape[1] - 1; out = np.zeros((2, n)); out[0, :len(L)] += L; out[1, :len(R)] += R
    out[0] += conv(L, h[0]) * wet; out[1] += conv(R, h[1]) * wet; return out
def verbm(x, wet=0.3, **kw):
    h = ir(stereo=False, **kw); y = conv(x, h) * wet; y[:len(x)] += x; return y
def fadeout(x, s=0.03):
    k = min(N(s), x.shape[-1]); x = x.copy(); x[..., -k:] *= np.linspace(1, 0, k) ** 1.5; return x
def trim(x, db=-54):
    p = np.max(np.abs(x)) if x.ndim == 1 else np.max(np.abs(x)); a = np.abs(x) if x.ndim == 1 else np.max(np.abs(x), 0)
    i = np.nonzero(a > p * 10 ** (db / 20))[0]; return x[..., :min(x.shape[-1], (i[-1] if len(i) else 0) + N(0.02))]
_K = signal.butter(2, 90, 'high', fs=SR, output='sos')
def loud(x, win=0.06):
    """loudest short-term level in dB, roughly ear-weighted (little credit for deep bass, a bit more for 2-5 kHz)"""
    m = x if x.ndim == 1 else x.mean(0); y = signal.sosfilt(_K, m); y = y + 0.6 * bp(y, 1800, 5200, 1)
    k = N(win); 
    if len(y) < k: y = np.pad(y, (0, k - len(y)))
    e = np.convolve(y * y, np.ones(k) / k, 'valid')[::32] if len(y) < 200000 else signal.oaconvolve(y * y, np.ones(k) / k, 'valid')
    return 10 * np.log10(np.max(e) + 1e-12)
def limit(x, ceil=0.97):
    """look-ahead peak limiter, keeps transients clean"""
    a = np.abs(x) if x.ndim == 1 else np.max(np.abs(x), 0)
    if a.max() <= ceil: return x
    g = np.minimum(1, ceil / np.maximum(a, 1e-9)); w = N(0.004)
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    g = uniform_filter1d(minimum_filter1d(g, 2 * w + 1), w); return np.clip(x * g, -ceil, ceil)
def level(x, db):
    x = x * 10 ** ((db - loud(x)) / 20); return limit(x)
# ---------------------------------------------------------------- glottal voice for grunts, laughs, roars, choir
def glottal(f0, r, jitter=0.01, shimmer=0.05, tense=0.6, sub=0.0):
    """LF-like glottal flow derivative from an f0 array"""
    n = len(f0); j = np.interp(np.arange(n), np.arange(0, n + 400, 400), 1 + r.normal(0, jitter, n // 400 + 2)[:len(np.arange(0, n + 400, 400))])
    ph = np.cumsum(f0 * j) / SR; p = ph % 1.0; cyc = ph.astype(int); amp = 1 + r.normal(0, shimmer, cyc[-1] + 2)[cyc]
    if sub: amp = amp * (1 - sub * (cyc % 2))
    oq = 0.72 - 0.3 * tense; y = np.where(p < oq, np.sin(np.pi * p / oq) * (p / oq), 0.0)
    d = np.diff(y, prepend=0) * SR / np.maximum(f0, 30) * 0.2
    return d * amp
def formants(src, F, B, A, block=240):
    """time-varying parallel formant bank. F/B/A: lists of arrays or scalars. Uses overlap-add of static filters"""
    n = len(src); hop = N(0.02); win = signal.windows.hann(2 * hop, sym=False); out = np.zeros(n + 2 * hop)
    get = lambda v, i: float(v[min(i, n - 1)]) if np.ndim(v) else float(v)
    for s in range(-hop, n, hop):
        a, b = max(0, s), min(n, s + 2 * hop); seg = np.zeros(2 * hop); seg[a - s:b - s] = src[a:b]; seg *= win
        pad = np.concatenate([seg, np.zeros(hop * 2)]); y = np.zeros(len(pad)); mid = max(0, min(n - 1, s + hop))
        for f, bw, g in zip(F, B, A):
            fr = get(f, mid); bwv = get(bw, mid); rr = np.exp(-np.pi * bwv / SR); th = 2 * np.pi * fr / SR
            y += signal.lfilter([(1 - rr * rr) * np.sin(th)], [1, -2 * rr * np.cos(th), rr * rr], pad) * get(g, mid)
        i0 = s; j0 = 0
        if i0 < 0: j0 = -i0; i0 = 0
        m = min(len(y) - j0, len(out) - i0); out[i0:i0 + m] += y[j0:j0 + m]
    return out[:n]
VOW = {'a': (730, 1090, 2440, 3400), 'o': (430, 780, 2350, 3300), 'O': (560, 860, 2400, 3300), 'u': (320, 640, 2250, 3200), 'e': (480, 1850, 2500, 3500), 'i': (290, 2150, 2950, 3600), 'A': (660, 1250, 2500, 3400), '3': (480, 1200, 1700, 3200)}
