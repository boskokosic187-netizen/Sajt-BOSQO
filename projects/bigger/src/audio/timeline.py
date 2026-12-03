"""The film's one timeline, built from the real voice recordings.

Every line is cut from its ElevenLabs file at the silences (checked against the whisper words),
placed at a film time chosen for the comic rhythm, and turned into mouth data:
  pigeon  : beak openness per 1/25 s from the loudness (3 positions in the engine),
  designer: Preston Blair visemes per word, closed in the gaps.
Also lists the sound effects and the music cues. Writes timeline.json for the engine and the mix.
"""
import json
import os
import subprocess

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
IN = os.path.join(os.path.dirname(os.path.dirname(HERE)), "00_Ulaz")
SR = 48000
FPS = 25

# (line, who, rough window in the source file [s], gap before it [s], text); the film is laid out in order
LINES = [
    (1, "designer", (0.00, 2.05), 0.55, "So. Your new logo."),
    (2, "pigeon", (0.00, 1.10), 0.78, "...Bigger."),
    (3, "designer", (2.05, 4.75), 0.35, "It's a seed. It stands for growth."),
    (4, "pigeon", (1.10, 2.95), 0.31, "Then grow it."),
    (5, "designer", (4.75, 6.70), 0.68, "Less is more."),
    (6, "pigeon", (2.95, 4.95), 0.22, "I'm paying for more."),
    (7, "pigeon", (4.95, 7.00), 1.45, "Bigger... bigger..."),
    (8, "designer", (6.70, 8.30), 0.70, "...Are you hungry?"),
    (9, "pigeon", (7.00, 9.05), 0.26, "This is about the brand."),
    (11, "pigeon", (9.05, 12.05), None, "Mmm. Love it. Approved."),
    (12, "designer", (8.30, 10.11), 0.29, "That was the logo."),
    (13, "pigeon", (12.05, 13.56), 0.26, "And it was delicious."),
]

# hand visemes per word (Preston Blair: MBP, AI, E, O, UW, FV; rest between)
VIS = {
    "So": "E O", "your": "E O", "new": "E UW", "logo": "E O E O", "It's": "AI E", "a": "AI", "seed": "E E E",
    "It": "AI E", "stands": "E E AI E", "for": "FV O", "growth": "E O UW E", "Less": "E E E", "is": "AI E",
    "more": "MBP O O", "Are": "AI O", "you": "E UW", "hungry": "AI E O E", "That": "E AI E", "was": "UW AI E",
    "the": "E AI",
}


def pcm(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def env_db(x, hop=SR // 100):
    n = len(x) // hop
    r = np.sqrt(np.mean(x[: n * hop].reshape(n, hop) ** 2, axis=1) + 1e-12)
    return 20 * np.log10(r)


def bounds(x, a, b, thr=-52.0, pad_in=0.03, pad_out=0.10):
    """first and last 10 ms above thr inside [a, b], padded; also the bare first/last sound"""
    db = env_db(x)
    i0, i1 = int(a * 100), min(int(b * 100), len(db))
    on = np.where(db[i0:i1] > thr)[0]
    s, e = (i0 + on[0]) / 100, (i0 + on[-1] + 1) / 100
    return max(a, s - pad_in), min(b, e + pad_out), s, e


def main():
    words = json.load(open(os.path.join(HERE, "vo_words.json")))
    src = {w: pcm(os.path.join(IN, f"vo_{w}.mp3")) for w in ("pigeon", "designer")}
    lines = []
    t = 0.0
    beats = {}
    for n, who, (a, b), gap, text in LINES:
        x = src[who]
        s0, s1, first, last = bounds(x, a, b, thr=-58 if n == 7 else -52)
        if n == 7:
            s1 = 7.00                      # the whisper runs into line 9: cut at its -54 dB dip
            last = 6.92
        if n == 9:
            s0, first = 7.00, 7.06
        if n == 6:
            beats["wings"] = t + gap - 0.30
        if n == 11:
            # after the silence, the growl, the last "bigger" and the peck and the gulp
            g = t + 0.55
            beats.update(growl=g, growl_end=g + 1.30, click5=g + 1.50, grow_fill=g + 1.56, lunge=g + 2.06,
                         peck=g + 2.24, fall=g + 2.36, land=g + 2.64, gulp=g + 2.96)
            at = beats["gulp"] + 0.70
        else:
            at = t + gap
        off = at - first                   # film time = source time + off
        t = last + off                     # the end of the last sound, in film time
        if n == 1:
            beats.update(click1=at - 0.28, seed_on=at - 0.22)
        if n == 2:
            beats.update(lean=at - 0.70, squint=at - 0.42)
        if n == 4:
            beats.update(click2=t + 0.05, grow2=t + 0.13)
        if n == 6:
            beats.update(click3=t + 0.12, grow4=t + 0.17, click4=t + 0.44, grow8=t + 0.48, hop=t + 1.02, walk0=t + 1.22)
        if n == 7:
            beats.update(walk1=at + 0.70, music_stop=s1 + off + 0.02)
        if n == 13:
            beats.update(card=t + 0.28)
        ws = [w for w in words[who]["words"] if w["s"] >= s0 - .05 and w["e"] <= s1 + .3]
        # mouth: loudness per film frame
        seg = x[int(s0 * SR): int(s1 * SR)]
        hop = SR // FPS
        nf = len(seg) // hop + 1
        pk = []
        for k in range(nf):
            c = seg[k * hop: (k + 1) * hop]
            pk.append(float(20 * np.log10(np.sqrt(np.mean(c ** 2) + 1e-12))) if len(c) else -90.0)
        top = max(pk)
        lines.append({
            "n": n, "who": who, "text": text, "src": [round(s0, 3), round(s1, 3)], "t0": round(s0 + off, 3),
            "t1": round(s1 + off, 3), "first": round(at, 3), "last": round(t, 3),
            "words": [{"w": w["w"], "s": round(w["s"] + off, 3), "e": round(w["e"] + off, 3)} for w in ws],
            "mouth_db": [round(v - top, 1) for v in pk], "mouth_t0": round(s0 + off, 3),
        })
        print(f"{n:2d} {who:8s} src {s0:5.2f}-{s1:5.2f}  film {s0 + off:6.2f}-{s1 + off:6.2f}  speech {at:6.2f}-{t:6.2f}  {text}")
    # visemes for the designer: per word, evenly spread, with the words' real timing
    for L in lines:
        if L["who"] != "designer":
            continue
        vis = []
        for w in L["words"]:
            key = w["w"].strip(".,?!").strip("…").strip(".")
            seq = VIS.get(key, "E AI").split()
            d = (w["e"] - w["s"]) / len(seq)
            for i, v in enumerate(seq):
                vis.append([round(w["s"] + i * d, 3), v])
            vis.append([round(w["e"], 3), "rest"])
        L["vis"] = vis

    T = {L["n"]: L for L in lines}
    card = beats["card"]
    beats.update(card_peck=card + 0.95, burp=card + 1.40, end=card + 2.75)
    beats = {k: round(v, 3) for k, v in sorted(beats.items(), key=lambda kv: kv[1])}
    # sound effects (film time, name, gain dB, extra)
    sfx = [
        [beats["click1"], "click", -8], [beats["seed_on"], "blip", -16],
        [beats["click2"], "click", -8], [beats["grow2"], "boing", -10, 0],
        [beats["wings"], "wings", -6],
        [beats["click3"], "click", -9], [beats["grow4"], "boing", -10, 1],
        [beats["click4"], "click", -9], [beats["grow8"], "boing", -10, 2],
        [beats["hop"], "wings_short", -9],
        [beats["growl"], "stomach", -9],
        [beats["click5"], "click", -8], [beats["grow_fill"], "boing_big", -8, 3],
        [beats["peck"], "peck_crack", -4], [beats["land"], "thud", -12], [beats["land"] + 0.16, "thud", -20],
        [beats["gulp"], "gulp", -5],
        [beats["card_peck"], "peck", -10], [beats["burp"], "burp", -8],
    ]
    # little coos between the lines (under the voices)
    coos = [T[1]["t1"] + 0.05, T[3]["t1"] - 0.25, T[11]["t1"] + 0.12]
    for c in coos:
        sfx.append([round(c, 3), "coo", -20])
    # chewing between the parts of line 11 and a few walk taps
    for w in T[11]["words"]:
        pass
    chew = [T[11]["t0"] - 0.55, T[11]["t0"] - 0.30, T[11]["words"][0]["e"] + 0.08, T[11]["words"][0]["e"] + 0.28]
    for c in chew:
        sfx.append([round(c, 3), "chew", -14])
    for k in range(6):
        sfx.append([round(beats["walk0"] + k * 0.2, 3), "tap", -22])
    sfx.sort(key=lambda e: e[0])

    music = {"bpm": 100, "start": 0.0, "stop": beats["music_stop"], "key0": 0,
             "steps": [beats["grow2"], beats["grow4"], beats["grow8"]], "tada": card + 0.04}
    out = {"fps": FPS, "dur": beats["end"], "lines": lines, "beats": beats, "sfx": sfx, "music": music}
    json.dump(out, open(os.path.join(HERE, "timeline.json"), "w"), indent=1)
    json.dump(out, open(os.path.join(os.path.dirname(HERE), "engine", "timeline.json"), "w"), separators=(",", ":"))
    print("film", beats["end"], "s; card at", card)


if __name__ == "__main__":
    main()
