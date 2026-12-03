"""BIGGER. sound: original bossa for the meeting room (numpy), the sound effects, the voices, the mix.

  music   : FM electric piano, Karplus-Strong double bass, brushes from filtered noise, 100 BPM, in F.
            Every "bigger" lifts the key a semitone; the music stops dead before "...Are you hungry?";
            a short ta-da on the end card (in the key it grew to).
  effects : ElevenLabs (stomach, peck + crack, gulp, burp), Pixabay (coo, wings), the rest synthesised.
  mix     : voices on top, music ducked under them, -14 LUFS integrated, true peak -1 dBTP.
Usage: python -I mix.py [film|loop]
"""
import json
import os
import re
import subprocess
import sys

import numpy as np
from scipy import signal

HERE = os.path.dirname(os.path.abspath(__file__))
BIG = os.path.dirname(os.path.dirname(HERE))
IN = os.path.join(BIG, "00_Ulaz")
OUT = os.path.join(BIG, "01_Film")
SR = 48000
RNG = np.random.default_rng(7)


def pcm(path, ch=1):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", str(ch), "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32).astype(np.float64)
    return x.reshape(-1, ch) if ch > 1 else x


def wav(path, x):
    x = np.atleast_2d(x.T).T if x.ndim == 1 else x
    if x.ndim == 1:
        x = x[:, None]
    p = subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", str(x.shape[1]), "-i", "-",
                        "-c:a", "pcm_s24le", path], input=x.astype(np.float32).tobytes())
    assert p.returncode == 0


def db(v):
    return 10 ** (v / 20)


def bp(x, lo, hi, order=2):
    sos = signal.butter(order, [lo, hi], btype="band", fs=SR, output="sos")
    return signal.sosfilt(sos, x)


def lp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, btype="low", fs=SR, output="sos"), x)


def hp(x, f, order=2):
    return signal.sosfilt(signal.butter(order, f, btype="high", fs=SR, output="sos"), x)


def add(buf, x, t, g=1.0, pan=0.0):
    """mono or stereo x into stereo buf at time t"""
    i = int(round(t * SR))
    if i >= len(buf):
        return
    if x.ndim == 1:
        x = np.stack([x * np.sqrt(.5 * (1 - pan)), x * np.sqrt(.5 * (1 + pan))], 1) * np.sqrt(2)
    n = min(len(x), len(buf) - i)
    if i < 0:
        x, n, i = x[-i:], min(len(x) + i, len(buf)), 0
    buf[i:i + n] += x[:n] * g


def fade(x, a=0.005, b=0.02):
    x = x.copy()
    na, nb = int(a * SR), int(b * SR)
    if na:
        x[:na] *= np.linspace(0, 1, na)[:, None] if x.ndim > 1 else np.linspace(0, 1, na)
    if nb:
        x[-nb:] *= np.linspace(1, 0, nb)[:, None] if x.ndim > 1 else np.linspace(1, 0, nb)
    return x


# ------------------------------------------------------------------ instruments
def ep(f, dur, vel=.7):
    """FM electric piano: a 1:1 pair for the body and a 1:14 pair for the tine"""
    n = int((dur + 1.2) * SR)
    t = np.arange(n) / SR
    env = (1 - np.exp(-t / .002)) * np.exp(-t / (1.3 if f < 300 else .9))
    off = t > dur
    env[off] *= np.exp(-(t[off] - dur) / .10)
    idx = (1.8 * vel + .3) * np.exp(-t / .35) + .25
    body = np.sin(2 * np.pi * f * t + idx * np.sin(2 * np.pi * f * t))
    tine = np.sin(2 * np.pi * f * t + .9 * vel * np.exp(-t / .03) * np.sin(2 * np.pi * 14 * f * t)) * np.exp(-t / .18) * .35
    return (body + tine) * env * vel


def ks(f, dur, vel=.8):
    """Karplus-Strong string, one period at a time, plus a soft sub and the finger thump"""
    n = int((dur + .4) * SR)
    N = max(2, int(round(SR / f)))
    y = np.zeros(n + N)
    y[:N] = lp(RNG.uniform(-1, 1, N * 4), 900)[:N]
    dec = .994
    for k in range(N, n + N, N):
        prev = y[k - N:k]
        cur = dec * .5 * (prev + np.roll(prev, 1))
        y[k:k + N] = cur[: min(N, n + N - k)]
    y = y[N:N + n]
    t = np.arange(n) / SR
    env = np.ones(n)
    env[t > dur] = np.exp(-(t[t > dur] - dur) / .06)
    sub = np.sin(2 * np.pi * f * t) * np.exp(-t / .7) * .6
    thump = lp(RNG.uniform(-1, 1, n), 300) * np.exp(-t / .015) * .8
    return lp((y * 1.2 + sub + thump) * env, 2200) * vel


def brush_swish(n, beat):
    """the brush circling on the snare: noise shaped by the beat"""
    t = np.arange(n) / SR
    ph = (t / beat) % 1
    amp = .35 + .65 * np.sin(np.pi * ph) ** 2
    x = bp(RNG.uniform(-1, 1, n), 2500, 9000) * amp
    return x * .05


def brush_tap(acc=1.0):
    n = int(.16 * SR)
    t = np.arange(n) / SR
    return bp(RNG.uniform(-1, 1, n), 1800, 7000) * np.exp(-t / .03) * .22 * acc


def rim():
    n = int(.08 * SR)
    t = np.arange(n) / SR
    return (np.sin(2 * np.pi * 1750 * t) * .5 + bp(RNG.uniform(-1, 1, n), 2000, 6000)) * np.exp(-t / .012) * .25


# chords as semitones above F3 (rootless jazz voicings) and the bass roots (F1 = 43.65 Hz)
F3 = 174.61
BARS = [  # (beat, voicing, root, length in beats)
    [(0, [4, 7, 11, 14], 0, 4)],                       # Fmaj9: A C E G
    [(0, [5, 8, 12, 15], 2, 2), (2, [11, 14, 17, 21], 7, 2)],   # Gm9 | C13: E A Bb D
    [(0, [7, 10, 14, 17], 4, 2), (2, [13, 16, 19, 23], 9, 2)],  # Am7 | D7b9-ish
    [(0, [5, 8, 12, 15], 2, 2), (2, [11, 14, 17, 21], 7, 2)],
]
COMP = [0, 1.5, 3.0, 4.5 - 4, 6.5 - 4]   # bossa comping in eighths over two bars (beats)


def music(dur, stop, steps, bpm=100, tada=None, key_base=0):
    beat = 60 / bpm
    bar = 4 * beat
    n = int((dur + 2) * SR)
    out = np.zeros((n, 2))

    def key(t):
        return key_base + sum(1 for s in steps if t >= s)

    nb = int(np.ceil(stop / bar)) + 1
    for b in range(nb):
        t_bar = b * bar
        for (bt, voi, root, ln) in BARS[b % 4]:
            # comping hits inside this chord's span (bossa: on 1, the "and" of 2, and 4 / then 2 and 3-and)
            hits = [0, 1.5, 3.0] if b % 2 == 0 else [.5, 2.0, 3.5]
            for h in hits:
                if not (bt <= h < bt + ln):
                    continue
                t = t_bar + h * beat
                if t >= stop:
                    continue
                k = key(t)
                vel = .55 if h in (0, .5) else .45
                for j, s in enumerate(voi):
                    f = F3 * 2 ** ((s + k) / 12)
                    add(out, ep(f, beat * .9, vel * (.9 - j * .06)), t, .16, pan=-.25 + j * .17)
            # bass: root on the chord, fifth on the and of 2 / 4
            for (h, iv) in ((0, 0), (1.5, 7), (2, 7), (3.5, 0)):
                if not (bt <= h < bt + ln):
                    continue
                t = t_bar + h * beat
                if t >= stop:
                    continue
                f = 43.65 * 2 ** ((root + iv + key(t)) / 12) * 2
                add(out, ks(f, beat * (1.4 if h in (0, 2) else .45), .9 if h in (0, 2) else .6), t, .55)
        # brushes: taps on the eighths, rim on the bossa clave
        for e in range(8):
            t = t_bar + e * beat / 2
            if t < stop:
                add(out, brush_tap(1.0 if e % 2 == 0 else .6), t, 1.0, pan=.3)
        for e in ([0, 3, 6] if b % 2 == 0 else [2, 5]):
            t = t_bar + e * beat / 2
            if t < stop:
                add(out, rim(), t, .7, pan=.35)
    ns = int(stop * SR)
    sw = brush_swish(ns, beat)
    out[:ns, 0] += sw * .9
    out[:ns, 1] += sw
    # the dead stop: 25 ms and silence
    k = int(.025 * SR)
    out[ns - k:ns] *= np.linspace(1, 0, k)[:, None]
    out[ns:] = 0
    if tada is not None:
        k = key(1e9)
        voi = [0, 4, 7, 9, 14, 16]     # 6/9 chord in the grown key
        for t0, ln, v in ((tada - .19, .12, .55), (tada, 1.5, .8)):
            for j, s in enumerate(voi):
                add(out, ep(F3 * 2 ** ((s + k) / 12), ln, v * (1 - j * .05)), t0, .2, pan=-.3 + j * .12)
            add(out, ks(43.65 * 2 ** (k / 12) * 2, ln, .9), t0, .6)
            add(out, brush_tap(1.4), t0, 1.2)
        # a little run up into the "da"
        for j, s in enumerate([12, 16, 19, 24]):
            add(out, ep(F3 * 2 ** ((s + k) / 12), .08, .35), tada - .19 + j * .045, .12, pan=.3)
        crash = bp(RNG.uniform(-1, 1, int(1.6 * SR)), 3000, 12000) * np.exp(-np.arange(int(1.6 * SR)) / SR / .45) * .1
        add(out, crash, tada, 1.0, pan=.2)
    return out[: int(dur * SR)]


# ------------------------------------------------------------------ effects
def sfx_bank():
    B = {}
    t = lambda d: np.arange(int(d * SR)) / SR
    # remote click: press and release
    x = np.zeros(int(.12 * SR))
    for t0, g in ((0, 1), (.055, .6)):
        tt = t(.012)
        c = (np.sin(2 * np.pi * 3200 * tt) * .5 + hp(RNG.uniform(-1, 1, len(tt)), 2000)) * np.exp(-tt / .002) * g
        i = int(t0 * SR)
        x[i:i + len(c)] += c
    B["click"] = x * .8
    tt = t(.12)
    B["blip"] = np.sin(2 * np.pi * (880 + 1600 * tt) * tt) * np.exp(-tt / .04) * .5

    def boing(k, big=False):
        d = 1.1 if big else .62
        tt = t(d)
        f0 = (95 if big else 160) * 2 ** (k / 12)
        glide = 1 + (.9 if big else .55) * np.exp(-tt / (.10 if big else .05))
        if big:
            glide = (1 + 1.6 * (1 - np.exp(-tt / .35))) * .7
        vib = 1 + .08 * np.sin(2 * np.pi * 17 * tt) * np.exp(-tt / .25)
        ph = 2 * np.pi * np.cumsum(f0 * glide * vib) / SR
        x = np.sin(ph + 1.2 * np.exp(-tt / .2) * np.sin(2 * ph))
        return x * np.exp(-tt / (.45 if big else .22)) * (1 - np.exp(-tt / .004)) * .8

    for k in range(6):
        B[f"boing{k}"] = boing(k)
    B["boing_big"] = boing(3, True)
    tt = t(.09)
    B["tap"] = bp(RNG.uniform(-1, 1, len(tt)), 2000, 5000) * np.exp(-tt / .006) * .6
    tt = t(.25)
    B["thud"] = (np.sin(2 * np.pi * 110 * tt) * np.exp(-tt / .05) + lp(RNG.uniform(-1, 1, len(tt)), 900) * np.exp(-tt / .02) * .6) * .9
    tt = t(.22)
    B["peck"] = (bp(RNG.uniform(-1, 1, len(tt)), 900, 4000) * np.exp(-tt / .01) + np.sin(2 * np.pi * 620 * tt) * np.exp(-tt / .02) * .4) * .8
    # chewing: a crunchy little burst of grains
    tt = t(.2)
    grains = np.zeros(len(tt))
    for g in range(9):
        i = int(RNG.uniform(0, .17) * SR)
        L = int(.012 * SR)
        grains[i:i + L] += RNG.uniform(-1, 1, L) * np.exp(-np.arange(L) / (.003 * SR)) * RNG.uniform(.3, 1)
    B["chew"] = bp(grains, 800, 6000) * .9
    # whoosh for the lunge
    tt = t(.35)
    w = RNG.uniform(-1, 1, len(tt))
    sweep = np.array([bp(w[i:i + 480], 300 + 4000 * (i / len(w)), 900 + 6000 * (i / len(w)), 1) for i in range(0, len(w) - 480, 480)]).ravel()
    B["whoosh"] = sweep[: len(tt)] * np.sin(np.pi * np.linspace(0, 1, len(sweep[: len(tt)]))) * .7
    # from the inputs
    st = pcm(os.path.join(IN, "sfx_stomach.mp3"))[: int(1.35 * SR)]
    B["stomach"] = fade(st / np.abs(st).max() * db(-6), .01, .25)
    pc = pcm(os.path.join(IN, "sfx_peck_crack.mp3"))[: int(.8 * SR)]
    B["peck_crack"] = fade(pc / np.abs(pc).max() * db(-3), .002, .15)
    gu = pcm(os.path.join(IN, "sfx_gulp.mp3"))
    B["gulp"] = fade(gu[int(1.28 * SR): int(1.98 * SR)] / np.abs(gu).max() * db(-3), .01, .12)
    bu = pcm(os.path.join(IN, "sfx_burp.mp3"))[: int(.42 * SR)]
    B["burp"] = fade(bu / np.abs(bu).max() * db(-4), .005, .08)
    # coo: one phrase from the clean Pixabay take (between its own quiet dips)
    co = pcm(os.path.join(IN, "sfx_coo_hd.mp3"))
    e = 20 * np.log10(np.sqrt(np.convolve(co ** 2, np.ones(480) / 480, "same")) + 1e-9)
    s0 = int(.02 * SR)
    dips = np.where(e[s0 + int(.3 * SR):] < e.max() - 22)[0]
    s1 = s0 + int(.3 * SR) + (dips[0] if len(dips) else int(.5 * SR))
    B["coo"] = fade(co[s0:s1] / np.abs(co).max() * db(-3), .01, .06)
    # wings: very quiet take-off, gated and lifted
    wi = pcm(os.path.join(IN, "sfx_wings.mp3"))
    env = np.sqrt(np.convolve(wi ** 2, np.ones(960) / 960, "same"))
    gate = np.clip((20 * np.log10(env + 1e-9) - (20 * np.log10(env.max()) - 26)) / 6, 0, 1)
    wi = hp(wi * gate, 150)
    wi = wi / np.abs(wi).max() * db(-3)
    B["wings"] = fade(wi[int(.15 * SR): int(1.1 * SR)], .01, .15)
    B["wings_short"] = fade(wi[int(.25 * SR): int(.62 * SR)], .005, .08)
    return B


def room_tone(n):
    x = lp(RNG.uniform(-1, 1, n), 350, 1) + lp(RNG.uniform(-1, 1, n), 120, 1) * .6
    return x / np.abs(x).max() * db(-58)


# ------------------------------------------------------------------ loudness
def measure(path):
    r = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    I = float(re.findall(r"I:\s+(-?[\d.]+) LUFS", r)[-1])
    tp = float(re.findall(r"Peak:\s+(-?[\d.]+) dBFS", r)[-1])
    return I, tp


def limit(x, ceiling=-1.3, look=.003, rel=.08):
    """true-peak limiter: 4× oversampled peak detection, lookahead gain"""
    up = signal.resample_poly(x, 4, 1, axis=0)
    pk = np.abs(up).max(1).reshape(-1, 4).max(1)[: len(x)]
    if len(pk) < len(x):
        pk = np.pad(pk, (0, len(x) - len(pk)))
    c = db(ceiling)
    need = np.minimum(1, c / np.maximum(pk, 1e-9))
    L = int(look * SR)
    need = np.minimum.accumulate(np.concatenate([need[L:], np.ones(L)])[::-1])[::-1] if False else need
    # min over the lookahead window, then smooth release
    from scipy.ndimage import minimum_filter1d
    g = minimum_filter1d(need, size=2 * L + 1)
    a = np.exp(-1 / (rel * SR))
    out = np.empty_like(g)
    cur = 1.0
    for i in range(len(g)):
        cur = g[i] if g[i] < cur else a * cur + (1 - a) * g[i]
        out[i] = cur
    return x * out[:, None]


def duck(music, voice_env, depth=-8.5, att=.04, rel=.35):
    a, r = np.exp(-1 / (att * SR)), np.exp(-1 / (rel * SR))
    target = np.where(voice_env > db(-40), db(depth), 1.0)
    g = np.empty_like(target)
    cur = 1.0
    for i in range(len(target)):
        k = a if target[i] < cur else r
        cur = k * cur + (1 - k) * target[i]
        g[i] = cur
    return music * g[:, None]


def build(tl, name, music_on=True, subset=None):
    dur = tl["dur"]
    n = int(dur * SR)
    vo, fx, mu = np.zeros((n, 2)), np.zeros((n, 2)), np.zeros((n, 2))
    src = {w: pcm(os.path.join(IN, f"vo_{w}.mp3")) for w in ("pigeon", "designer")}
    for L in tl["lines"]:
        x = src[L["who"]][int(L["src"][0] * SR): int(L["src"][1] * SR)]
        x = fade(x, .006 if L["n"] != 9 else .012, .03 if L["n"] != 7 else .02)
        # each voice a little to its side of the frame; the whisper lifted
        g = db(-1.5) * (db(6) if L["n"] == 7 else 1)
        add(vo, hp(x, 80), L["t0"], g, pan=-.12 if L["who"] == "pigeon" else .12)
    B = sfx_bank()
    for e in tl["sfx"]:
        t, kind, g = e[0], e[1], e[2]
        key = f"boing{e[3]}" if kind == "boing" else kind
        if key in B:
            add(fx, B[key], t, db(g + 6), pan=.1)
    fx += room_tone(n)[:, None] * np.array([1, .9])
    if music_on:
        m = tl["music"]
        mu = music(dur, m["stop"], m["steps"], m["bpm"], m.get("tada"))
        venv = np.sqrt(np.convolve((vo ** 2).mean(1), np.ones(960) / 960, "same"))
        mu = duck(mu, venv)
        mu *= db(-2)
    mix = vo + fx + mu
    return mix, vo, fx, mu


def finish(mix, path, target=-14.0):
    tmp = path + ".tmp.wav"
    wav(tmp, mix)
    I, tp = measure(tmp)
    mix = mix * db(target - I)
    mix = limit(mix, -1.3)
    wav(tmp, mix)
    I2, tp2 = measure(tmp)
    # one more nudge if the limiter took loudness away
    if abs(I2 - target) > .15:
        mix = limit(mix * db(target - I2), -1.3)
        wav(tmp, mix)
        I2, tp2 = measure(tmp)
    os.replace(tmp, path)
    print(f"{os.path.basename(path)}: {I2:.1f} LUFS, true peak {tp2:.1f} dBTP")
    return I2, tp2


if __name__ == "__main__":
    tl = json.load(open(os.path.join(HERE, "timeline.json")))
    os.makedirs(OUT, exist_ok=True)
    mix, vo, fx, mu = build(tl, "film")
    finish(mix, os.path.join(HERE, "BIGGER_mix_film.wav"))
    # the score alone, for the record
    m = tl["music"]
    score = music(tl["dur"], m["stop"], m["steps"], m["bpm"], m.get("tada"))
    wav(os.path.join(OUT, "BIGGER_muzika.wav"), score * db(-3))
    wav(os.path.join(HERE, "stem_vo.wav"), vo)
    wav(os.path.join(HERE, "stem_fx.wav"), fx)
    wav(os.path.join(HERE, "stem_music.wav"), mu)
    # the line for the live page: "Mmm. Love it. Approved."
    L = [l for l in tl["lines"] if l["n"] == 11][0]
    x = pcm(os.path.join(IN, "vo_pigeon.mp3"))[int(L["src"][0] * SR): int(L["src"][1] * SR)]
    x = fade(x / np.abs(x).max() * db(-2), .005, .05)
    wav(os.path.join(HERE, "approved.wav"), x)
    print("done")
