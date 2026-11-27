"""Offline synthesized score + sound design (numpy), written to a 48 kHz stereo WAV."""
import numpy as np, wave
SR = 48000

def _env(n, a, d, peak=1.0):
    t = np.arange(n) / SR
    e = np.where(t < a, t / max(a, 1e-4), np.exp(-(t - a) / max(d, 1e-4) * 3.0))
    return e * peak

def _noise(n, seed, brown=False):
    x = np.random.default_rng(seed).standard_normal(n).astype(np.float32)
    if brown:
        x = np.cumsum(x); x -= np.convolve(x, np.ones(2000) / 2000, 'same'); x /= (np.abs(x).max() + 1e-6)
    return x

def _lp(x, fc):
    a = np.exp(-2 * np.pi * fc / SR); y = np.empty_like(x); s = 0.0
    # one-pole lowpass, vectorised via lfilter-like recursion in chunks
    from scipy.signal import lfilter
    return lfilter([1 - a], [1, -a], x).astype(np.float32)

def _bp(x, lo, hi):
    from scipy.signal import butter, sosfilt
    sos = butter(2, [lo / (SR / 2), min(hi / (SR / 2), 0.99)], 'band', output='sos')
    return sosfilt(sos, x).astype(np.float32)

def _hp(x, fc):
    from scipy.signal import butter, sosfilt
    return sosfilt(butter(2, fc / (SR / 2), 'high', output='sos'), x).astype(np.float32)

class Mix:
    def __init__(self, dur):
        self.n = int(dur * SR)
        self.dry = np.zeros((self.n, 2), np.float32)
        self.wet = np.zeros((self.n, 2), np.float32)
        self.seed = 1
    def put(self, t, sig, gain=1.0, pan=0.0, send=0.2):
        i = int(t * SR)
        if i >= self.n or i + len(sig) <= 0: return
        if i < 0: sig = sig[-i:]; i = 0
        sig = sig[: self.n - i] * gain
        l, r = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        st = np.stack([sig * l, sig * r], 1)
        self.dry[i:i + len(sig)] += st
        self.wet[i:i + len(sig)] += st * send
    def ns(self):
        self.seed += 1; return self.seed

    # ---------- instruments
    def taiko(self, t, v=1.0, f=60):
        n = int(1.6 * SR); tt = np.arange(n) / SR
        freq = f * 0.62 + f * 0.98 * np.exp(-tt * 9)
        body = np.sin(2 * np.pi * np.cumsum(freq) / SR) * _env(n, 0.003, 0.5 + v * 0.3)
        skin = _lp(_noise(n, self.ns()), 900) * _env(n, 0.001, 0.05) * 1.5
        self.put(t, (body + skin) * 0.9 * v, send=0.35)

    def clash(self, t, v=1.0, pm=1.0, tail=1.0, pan=0.0):
        n = int(3.0 * tail * SR + SR * 0.5); tt = np.arange(n) / SR
        s = np.zeros(n, np.float32)
        for k, (m, d) in enumerate([(1, 1.1), (2.76, .8), (5.4, .5), (8.93, .32), (13.3, .2), (17.1, .12)]):
            s += np.sin(2 * np.pi * 1250 * pm * m * tt * (1 + 0.003 * k)) * np.exp(-tt / (d * tail)) * (0.25 / (k + 1))
        s += _hp(_noise(n, self.ns()), 2500) * np.exp(-tt / (0.05 * tail)) * 0.6
        self.put(t, s * v, pan=pan, send=0.5)

    def whoosh(self, t, d=0.4, f0=300, f1=2400, v=0.5, pan=0.0):
        n = int(d * SR); x = _noise(n, self.ns())
        # sweep by splitting into chunks with moving band
        out = np.zeros(n, np.float32); ch = 8
        for c in range(ch):
            a, b = c * n // ch, (c + 1) * n // ch
            fc = f0 * (f1 / f0) ** (c / ch)
            out[a:b] = _bp(x, fc * 0.6, fc * 1.6)[a:b]
        e = np.sin(np.linspace(0, np.pi, n)) ** 2
        self.put(t, out * e * v * 2, pan=pan, send=0.2)

    def thunder(self, t, v=1.0, near=True):
        n = int(5 * SR); tt = np.arange(n) / SR
        rum = _lp(_noise(n, self.ns(), True), 300 if not near else 600)
        am = np.interp(tt, np.linspace(0, 5, 40), np.random.default_rng(self.ns()).uniform(0.2, 1, 40)) * np.exp(-tt * 0.8)
        s = rum * am * 1.4
        if near: s += _hp(_noise(n, self.ns()), 1500) * np.exp(-tt / 0.15) * 0.9
        self.put(t, s * v, send=0.5)

    def boom(self, t, v=1.0):
        n = int(5 * SR); tt = np.arange(n) / SR
        f = 24 + 46 * np.exp(-tt * 1.2)
        s = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-tt * 0.9) * 1.2
        s += _lp(_noise(n, self.ns(), True), 400) * np.exp(-tt * 0.6) * 1.0
        s += _hp(_noise(n, self.ns()), 800) * np.exp(-tt / 0.3) * 0.6
        self.put(t, s * v, send=0.6)

    def splash(self, t, v=0.5, d=1.0):
        n = int(d * SR); tt = np.arange(n) / SR
        x = _noise(n, self.ns())
        s = (_bp(x, 400, 1400) * 0.6 + _bp(x, 1500, 6000) * 0.4) * np.exp(-tt / (d * 0.35)) * np.minimum(1, tt / 0.01)
        self.put(t, s * v * 2, send=0.3)

    def click(self, t, v=0.7):
        for dt, f, a in ((0, 3200, 1), (0.045, 2100, 0.6)):
            n = int(0.08 * SR); tt = np.arange(n) / SR
            s = np.sign(np.sin(2 * np.pi * f * tt)) * np.exp(-tt / 0.012) * a
            self.put(t + dt, _bp(s.astype(np.float32), f * 0.7, f * 1.4) * v, send=0.4)

    def flute(self, t, d, f, v=0.18):
        n = int((d + 0.3) * SR); tt = np.arange(n) / SR
        vib = 1 + 0.012 * np.sin(2 * np.pi * 5.2 * tt) * np.minimum(1, tt / (d * 0.7))
        glide = f * (0.96 + 0.04 * np.minimum(1, tt / 0.12))
        ph = 2 * np.pi * np.cumsum(glide * vib) / SR
        s = np.sin(ph) + 0.08 * np.sin(2 * ph) + 0.03 * np.sin(3 * ph)
        s += _bp(_noise(n, self.ns()), f * 1.6, f * 3.0) * 0.25
        e = np.minimum(1, tt / 0.15) * np.where(tt < d * 0.75, 1, np.exp(-(tt - d * 0.75) / (d * 0.12)))
        self.put(t, s * e * v, send=1.0, pan=-0.2)

    def pad(self, t0, t1, freqs, env, cutoff=900, v=0.12, saw=True):
        n = int((t1 - t0) * SR); tt = np.arange(n) / SR
        s = np.zeros(n, np.float32)
        for f in freqs:
            for det in (-0.004, 0.0035):
                ph = (f * (1 + det) * tt) % 1.0
                s += (2 * ph - 1 if saw else np.sin(2 * np.pi * ph)) / len(freqs)
        s = _lp(_lp(s, cutoff), cutoff)
        e = np.array([env(t0 + x) for x in np.linspace(0, t1 - t0, 200)])
        s *= np.interp(tt, np.linspace(0, t1 - t0, 200), e)
        self.put(t0, s * v, send=0.6)

    def noise_bed(self, t0, t1, env, lo, hi, v=0.2, brown=False):
        n = int((t1 - t0) * SR); tt = np.arange(n) / SR
        s = _bp(_noise(n, self.ns(), brown), lo, hi)
        e = np.array([env(t0 + x) for x in np.linspace(0, t1 - t0, 300)])
        self.put(t0, s * np.interp(tt, np.linspace(0, t1 - t0, 300), e) * v, send=0.3)

    def crackle(self, t0, t1, v=0.15, rate=40):
        r = np.random.default_rng(self.ns())
        t = t0
        while t < t1:
            n = int(0.03 * SR)
            s = _hp(_noise(n, self.ns()), 2500) * np.exp(-np.arange(n) / SR / 0.006)
            self.put(t, s * v * r.uniform(0.3, 1), pan=r.uniform(-0.6, 0.6), send=0.2)
            t += r.exponential(1 / rate)

    def render(self, path, master=0.9):
        n = self.n
        ir_n = int(3.2 * SR)
        r = np.random.default_rng(99)
        ir = r.standard_normal((ir_n, 2)).astype(np.float32) * (np.linspace(1, 0, ir_n) ** 3.5)[:, None]
        from scipy.signal import fftconvolve
        wet = np.stack([fftconvolve(self.wet[:, c], ir[:, c])[:n] for c in range(2)], 1) * 0.08
        mix = self.dry + wet
        # soft-knee limiter
        peak = np.percentile(np.abs(mix), 99.9) + 1e-6
        mix = np.tanh(mix / peak * 1.1) * master
        pcm = (np.clip(mix, -1, 1) * 32767).astype(np.int16)
        with wave.open(path, 'wb') as w:
            w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR); w.writeframes(pcm.tobytes())
