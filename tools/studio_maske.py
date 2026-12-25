"""Maske hovera u studiju (25.12.2026): svaka stanica pokriva samo ono što njena animacija stvarno pomera.
  python -I tools/studio_maske.py [m/studio]

Hover snimci (ng-<k>.mp4) su u istom vremenu kao prve 4 s petlje, pa se međusobno razlikuju samo po animaciji stanice.
Stare maske (UE studio_glow.py) su merile razliku od petlje i pokrivale sve ekrane, Scouta i svetla, pa je svaki hover
prebacivao sve ekrane na svoj trenutak snimka (skok sadržaja, duplo na pretapanju).
Ovde je maska stanice = gde se njen snimak razlikuje od medijane svih šest hover snimaka (ostale stanice tu stoje).

Izlaz (480x270, alfa):
  mask2-<k>.png  oblast animacije stanice (k.css maskira .ng)
  hole-<k>.png   ista oblast kao rupa: dok se animacija stanice vrti, sjaj ostalih stanica (.gl) tu ne dodaje svetlo,
                 inače ostaje svetla silueta predmeta na mestu gde je stajao (npr. kamera na šinama, Scout)
Grafička: razlike, medijana, morfologija i zamućenje u CuPy-ju. Procesor: samo dekod ffmpeg-om.
"""
import subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image
sys.path.insert(0, "C:/Users/Gigabite/.claude/skills/graficka-render")
import gpu
xp = gpu.xp
if gpu.ON_GPU:
    from cupyx.scipy import ndimage
else:
    from scipy import ndimage

D = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / "m/studio"
K = ["3d", "ai", "bosko", "brand", "motion", "uiux"]
W, H, N = 480, 270, 96
PRAG = 10 / 255          # ispod je šum rendera i kodeka


def frames(f):
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(f), "-frames:v", str(N), "-vf", f"scale={W}:{H}:flags=area",
                        "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True)
    return xp.asarray(np.frombuffer(r.stdout, np.uint8).reshape(-1, H, W, 3)).astype(xp.float32) / 255


def save(a, path):
    im = Image.new("RGBA", (W, H), (255, 255, 255, 0))
    im.putalpha(Image.fromarray((gpu.asnumpy(xp.clip(a, 0, 1)) * 255 + .5).astype(np.uint8)))
    im.save(path, optimize=True)


ng = xp.stack([frames(D / f"ng-{k}.mp4") for k in K])
med = xp.median(ng, axis=0)
d = xp.abs(ng - med[None]).max(-1).max(1)                               # 6 x H x W: koliko se stanica razlikuje
B = [ndimage.grey_dilation(ndimage.binary_opening(d[i] > PRAG, iterations=1).astype(xp.float32), size=(9, 9))
     for i in range(len(K))]                                              # usamljene tačke van, ~36 px rezerve
# piksel pripada samo jednoj stanici (gde se najviše pomera): dve animacije nikad ne pokrivaju isto mesto,
# pa redosled slojeva u DOM-u ne odlučuje ko je gore; na granici se kroz mekane ivice vidi petlja (miran kadar)
own = xp.argmax(xp.stack([ndimage.grey_dilation(d[i], size=(9, 9)) for i in range(len(K))]), axis=0)
M = {}
for i, k in enumerate(K):
    m = B[i] * (own == i)
    m = xp.clip(ndimage.gaussian_filter(m, 3.0) * 1.6, 0, 1)
    M[k] = m
    save(m, D / f"mask2-{k}.png")
    save(1 - m, D / f"hole-{k}.png")
    print(f"{k:7} maska {float((m > .5).mean()) * 100:5.1f}% kadra")
# sudar: predmeti dve stanice se jako menjaju na istom mestu (npr. kamera prolazi ispred monitora Motiona). Nijedan snimak
# nema oba pokreta, pa animacija koja dolazi čeka da se druga završi (k.js CLASH). 25.12.2026: bosko-motion, 3d-brand, motion-uiux
JAKO, SUDAR = 20 / 255, 20
dt = xp.abs(ng - med[None]).max(-1)                                       # 6 x N x H x W, po kadru
print("sudari (piksela na 480x270 gde se obe stanice jako menjaju, za k.js CLASH):")
for i, a in enumerate(K):
    for j, b in enumerate(K):
        if i < j:
            n = int(((dt[i].max(0) > JAKO) & (dt[j].max(0) > JAKO)).sum())
            if n > SUDAR:
                print(f"  {a} x {b}: {n}")
