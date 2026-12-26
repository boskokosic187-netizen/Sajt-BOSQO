"""Maske hovera u studiju (25.12.2026): svaka stanica pokriva samo ono što njena animacija stvarno pomera.
  python -I tools/studio_maske.py [m/studio]

Hover snimci (UE fin_hero_hvng_<k>.mp4, na sajtu ng-<k>.mp4) su u istom vremenu kao prve 4 s petlje, pa se međusobno razlikuju samo po animaciji stanice.
Stare maske (UE studio_glow.py) su merile razliku od petlje i pokrivale sve ekrane, Scouta i svetla, pa je svaki hover
prebacivao sve ekrane na svoj trenutak snimka (skok sadržaja, duplo na pretapanju).
Ovde je maska stanice = gde se njen snimak razlikuje od medijane svih šest hover snimaka (ostale stanice tu stoje).

Sloj "cam" je kamera na šinama iz Boškovog snimka (desno od stolice). Ima svoju masku i svoj video (ng-cam.mp4,
tools/build_studio.py, koji se pušta POSLE ovoga), da se kamera vrati na mesto čim miš ode sa Boška, dok on dovršava mahanje.

Izlaz:
  mask3-<k>.png  oblast animacije sloja (480x270, alfa; k.css maskira .ng)
  na ekranu      tabele povratka za k.js (MOV): za svaki kadar pokretnog predmeta (kamera, Scout) kadar pri kraju
                 snimka u kom predmet izgleda isto, pa se odatle vrati na mesto bez skoka. Sjaj druge stanice je
                 snimljen sa predmetom na mestu, zato se pali tek kad se predmet vrati (k.js WAIT).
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
F = Path("D:/UE/BOSQO_Hero/Renders/final")                               # UE renderi hovera bez sjaja (fin_hero_hvng_<k>.mp4)
K = ["3d", "ai", "bosko", "brand", "motion", "uiux"]
W, H, N = 480, 270, 96
PRAG = 10 / 255          # ispod je šum rendera i kodeka
JAKO = 20 / 255          # predmet ili sadržaj ekrana se stvarno menja
CAM_X = 268              # kolona (od 480) između Boškove stolice i kamere: tu se ništa ne pomera
TAIL = {"cam": 26, "3d": 40}   # koliko kadrova pred kraj snimka počinje povratak (kamera kreće nazad, Scout spušta ruku)


def frames(f):
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", str(f), "-frames:v", str(N), "-vf", f"scale={W}:{H}:flags=area",
                        "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], capture_output=True, check=True)
    return xp.asarray(np.frombuffer(r.stdout, np.uint8).reshape(-1, H, W, 3)).astype(xp.float32) / 255


def save(a, path):
    im = Image.new("RGBA", (W, H), (255, 255, 255, 0))
    im.putalpha(Image.fromarray((gpu.asnumpy(xp.clip(a, 0, 1)) * 255 + .5).astype(np.uint8)))
    im.save(path, optimize=True)


ng = xp.stack([frames(F / f"fin_hero_hvng_{k}.mp4") for k in K])
med = xp.median(ng, axis=0)
dt = xp.abs(ng - med[None]).max(-1)                                      # 6 x N x H x W: razlika po kadru
# sedmi sloj: kamera = desni deo Boškove razlike
ib = K.index("bosko")
cam = dt[ib].copy(); cam[:, :, :CAM_X] = 0
dt[ib][:, :, CAM_X:] = 0
dt = xp.concatenate([dt, cam[None]])
L = K + ["cam"]
clip = {k: ng[K.index("bosko" if k == "cam" else k)] for k in L}
d = dt.max(1)                                                            # 7 x H x W
B = [ndimage.grey_dilation(ndimage.binary_opening(d[i] > PRAG, iterations=1).astype(xp.float32), size=(9, 9))
     for i in range(len(L))]                                              # usamljene tačke van, ~36 px rezerve
# Piksel pripada sloju koji se tu najviše menja, pa dve animacije koje dovršavaju krug ne seku jedna drugu na rubovima.
# Gde se sloj JAKO menja, pripada mu uvek (i kad se tu jako menja još neko): tako je svaka stanica sama uvek cela.
# Slojevi koji se jako menjaju na istom mestu nikad ne idu zajedno (k.js WAIT i CUT).
own = xp.argmax(xp.stack([ndimage.grey_dilation(d[i], size=(9, 9)) for i in range(len(L))]), axis=0)
M = {}
for i, k in enumerate(L):
    jak = ndimage.grey_dilation((d[i] > JAKO).astype(xp.float32), size=(5, 5))
    m = B[i] * xp.maximum((own == i).astype(xp.float32), jak)
    m = xp.clip(ndimage.gaussian_filter(m, 3.0) * 1.6, 0, 1)
    M[k] = m
    save(m, D / f"mask3-{k}.png")
    print(f"{k:7} maska {float((m > .5).mean()) * 100:5.1f}% kadra")
for f in D.glob("hole-*.png"):
    f.unlink()

print("slojevi koji se jako menjaju na istom mestu (piksela na 480x270; za k.js WAIT i CUT):")
for i, a in enumerate(L):
    for j, b in enumerate(L):
        if i < j:
            n = int(((d[i] > JAKO) & (d[j] > JAKO)).sum())
            if n > 20:
                print(f"  {a} x {b}: {n}")

# Povratak pokretnih predmeta: za kadar f traži se kadar g pri kraju snimka u kom predmet izgleda isto (najkasniji među
# skoro jednako dobrim), pa se snimak premota na g i predmet se vrati na mesto za najviše TAIL kadrova.
print("\nk.js MOV (home = sekunda od koje predmet stoji na mestu, to = kadar povratka za svaki kadar):")
for k, tail in TAIL.items():
    i = L.index(k)
    reg = M[k] > .5
    fr = clip[k][:, reg]                                                 # N x P x 3
    rest = med[:, reg]
    off = xp.abs(fr - rest).max(-1)                                      # N x P odstupanje od mirnog
    away = gpu.asnumpy((off > JAKO).sum(1))
    home = next(f for f in range(N) if not away[f:].any() or away[f:].max() < 12)
    to, worst = [], 0.0
    for f in range(N):
        g0 = max(f, N - tail)
        dist = gpu.asnumpy(xp.abs(fr[g0:] - fr[f][None]).mean((1, 2)))
        ok = np.nonzero(dist <= dist.min() * 1.15 + 0.0015)[0]
        g = g0 + int(ok[-1])
        to.append(g); worst = max(worst, float(dist[ok[-1]]))
    print(f'    "{k}": {{ home: {home / 24:.2f}, to: [{",".join(map(str, to))}] }},   // najveca razlika pri skoku {worst * 255:.1f}/255')
