"""Mediji UE studija za sajt: petlja, hoveri, preleti (i unazad), sadržaj ekrana, pozadina, Scout.
Izvor je D:/UE/BOSQO_Hero (finalni renderi), izlaz m/studio/.
  python tools/build_studio.py [izlazni_folder]
Web fajlovi idu kroz x264 na procesoru (pravilo: finalni web fajlovi ostaju x264, zbog veličine).
Postojeći fajlovi se preskaču; obriši ga ako treba ponovo.
"""
import shutil, subprocess, sys
from pathlib import Path
from PIL import Image, ImageEnhance, ImageFilter

UE = Path("D:/UE/BOSQO_Hero")
F = UE / "Renders/final"
G = UE / "Import/ekrani/gotovo"
OUT = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(__file__).resolve().parent.parent / "m/studio"

X264 = ["-c:v", "libx264", "-preset", "veryslow", "-pix_fmt", "yuv420p", "-an", "-movflags", "+faststart",
        "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709"]


def ff(dst, *args, crf=23, g=24, vf=None, x=()):
    if dst.exists():
        return
    cmd = ["ffmpeg", "-y", "-v", "error", *args]
    if vf:
        cmd += ["-vf", vf]
    cmd += [*X264, *x, "-crf", str(crf), "-g", str(g), str(dst)]
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        raise SystemExit(f"FAIL {dst.name}\n{r.stderr[-800:]}")
    print(f"  {dst.name:22} {dst.stat().st_size / 1e6:5.2f} MB")


# Ključni frejmovi (g): ređi = manji fajl za isti kvalitet (izmereno VMAF-om 22.12.2026, petlja 8,7 -> 5,0 MB).
# Gusto samo gde k.js skače usred snimka: sjaj (gl, na 4 s i bilo gde) i sadržaj ekrana (c, na 2 s).
# Petlja, animacija (ng) i preleti se puštaju samo od početka.
G_LONG = 96
G_SEEK = 8          # snimci koje k.js premotava usred pokreta (kamera, Scout)

# Boškov lik (stolica u sredini kadra): x264 mu daje više bitova nego ostatku kadra, da lice ostane oštro
BOSKO_ROI = "addroi=x=816:y=288:w=304:h=464:qoffset=-0.18"

# telefon: uspravan kadar (master 1440x2560, NVENC) u dve veličine, sa istim dodatkom bitova za Boška.
# t-loop.mp4 (1080x1920, nivo 4.0) pušta svaki telefon; t-loop-hd.mp4 (1440x2560, nivo 5.0) dobija samo telefon
# koji ga dekodira glatko i preko čipa (provera u index.html, kLoop). Nivo je zadat, jer veryslow inače ode na 6.0.
TEL = UE / "Renders/telefon"
TEL_SIZES = (("t-loop.mp4", 1080, 24, ("-level", "4.0", "-refs", "4")), ("t-loop-hd.mp4", 1440, 25, ("-level", "5.0", "-refs", "7")))
TEL_ROI = "addroi=x=iw*0.36:y=ih*0.44:w=iw*0.28:h=ih*0.17:qoffset=-0.18"


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    # petlja 20 s, pušta se samo od početka
    ff(OUT / "loop.mp4", "-i", F / "fin_hero_loop.mp4", crf=24, g=G_LONG, vf=BOSKO_ROI)
    # opening (UE Scripts/tools/intro_comp.py): 3 s paljenja studija, poslednji kadar se nastavlja u kadar 0 petlje
    intro = F / "fin_intro.mp4"
    if not intro.exists():
        intro = F / "pregled_intro.mp4"
        print("  PAZNJA: intro.mp4 je Lumen pregled, ne konacni PT render")
    ff(OUT / "intro.mp4", "-i", intro, crf=24, g=G_LONG, vf=BOSKO_ROI)
    # hover u dva sloja (UE Scripts/tools/studio_glow.py): ng = animacija bez sjaja + maska stanice, gl = samo sjaj
    for n in ("3d", "ai", "bosko", "brand", "motion", "uiux"):
        ff(OUT / f"gl-{n}.mp4", "-i", F / f"fin_hero_gls_{n}.mp4", crf=26)   # 8 s: predstava + stalni sjaj (hold_glow.py)
        if n == "3d":
            continue
        ff(OUT / f"ng-{n}.mp4", "-i", F / f"fin_hero_hvng_{n}.mp4", crf=24, g=G_LONG, vf=BOSKO_ROI if n == "bosko" else None)
    # Pokretni predmeti (kamera na šinama iz Boškovog hovera, Scout iz 3D hovera): k.js ih premotava na povratak čim miš
    # ode (MOV), zato gusti ključni frejmovi. Da fajl ostane mali, u snimku je samo oblast predmeta (maska iz
    # tools/studio_maske.py, koja se pravi pre ovoga iz UE rendera), ostalo je crno.
    for n, src in (("cam", "bosko"), ("3d2", "3d")):
        m = OUT / f"mask3-{'3d' if n == '3d2' else n}.png"
        if not m.exists():
            raise SystemExit(f"nema {m.name}: prvo python -I tools/studio_maske.py")
        ff(OUT / f"ng-{n}.mp4", "-i", F / f"fin_hero_hvng_{src}.mp4", "-loop", "1", "-i", m, "-filter_complex",
           "[1:v]alphaextract,scale=1920:1080:flags=bicubic,gblur=sigma=10,lut=y='min(255,val*16)',format=gray[m];"
           "[0:v][m]alphamerge[v];color=black:s=1920x1080:r=24[b];[b][v]overlay=format=yuv420,format=yuv420p",
           "-frames:v", "96", crf=24, g=G_SEEK)
    # preleti: tamo i nazad; 3D ide sa udarcem (3dp), a nazad običnim preletom unazad
    for n in ("motion", "ai", "uiux", "brand"):
        ff(OUT / f"fly-{n}.mp4", "-i", F / f"fin_klik_{n}.mp4", crf=24, g=48)
        ff(OUT / f"back-{n}.mp4", "-i", F / f"fin_klik_{n}.mp4", crf=24, g=48, vf="reverse")
    ff(OUT / "fly-3d.mp4", "-i", F / "fin_klik_3dp.mp4", crf=24, g=48)
    ff(OUT / "back-3d.mp4", "-i", F / "fin_klik_3d.mp4", crf=24, g=48, vf="reverse")
    # About: prilaz Bošku (prelet, on odmahne), petlja bliskog kadra (diše) i povratak u široki kadar
    # (UE fin_fly_bosko + ekrani_fly_comp.py: BOSQO_BKSEQ=wave / BOSQO_FLYFREEZE / BOSQO_FLYREV)
    BIG = "addroi=x=640:y=120:w=640:h=840:qoffset=-0.15"   # Boško u bliskom kadru
    ff(OUT / "ab-in.mp4", "-i", F / "fin_about_in.mp4", crf=23, g=G_LONG)
    ff(OUT / "ab-loop.mp4", "-i", F / "fin_about_loop.mp4", crf=23, g=G_LONG, vf=BIG)
    ff(OUT / "ab-out.mp4", "-i", F / "fin_about_out.mp4", crf=24, g=G_LONG)
    # sadržaj ekrana posle preleta (isti izvor i isto rastezanje kao u kompozitu, nastavlja od 2,0 s)
    ff(OUT / "c-motion.mp4", "-i", G / "motion_loop_10s.mp4", crf=23)
    # izvor je 2.39:1 (1920x804): isečak 16:9 tačno kao kraj preleta (fly-ai), ne razvlačenje
    ff(OUT / "c-ai.mp4", "-t", "10", "-i", G / "ai_loop_20s.mp4", crf=23, vf="crop=1380:776:269:14,scale=1920:1080:flags=lanczos,setsar=1")
    ff(OUT / "c-uiux.mp4", "-i", G / "ui/ui_monitor_10s.mp4", crf=23)
    # poslednji frejmovi preleta: poster sadržaja i prvi kadar povratka
    for n, src in (("motion", "fin_klik_motion"), ("ai", "fin_klik_ai"), ("uiux", "fin_klik_uiux"),
                   ("brand", "fin_klik_brand"), ("3d", "fin_klik_3d")):
        p = OUT / f"end-{n}.webp"
        if not p.exists():
            Image.open(F / f"{src}_f47.png").convert("RGB").save(p, "WEBP", quality=84, method=6)
    p = OUT / "loop.webp"
    if not p.exists():
        Image.open(F / "fin_hero_loop_f0.png").convert("RGB").save(p, "WEBP", quality=84, method=6)
    # pločice brenda: čista mreža na kraju preleta i u heroju strane Brending (800 px, bez uvećanja do 2560)
    (OUT / "b").mkdir(exist_ok=True)
    for src in sorted((G / "brand").glob("b_*.png")):
        p = OUT / "b" / f"{src.stem}.webp"
        if not p.exists():
            Image.open(src).convert("RGB").resize((800, 800), Image.LANCZOS).save(p, "WEBP", quality=82, method=6)
    # telefon: poseban uspravan kadar iste scene (UE Scripts/lookdev_tel.py + render_tel_loop.sh), petlja 20 s i njen prvi kadar
    for name, w, crf, lvl in TEL_SIZES:
        ff(OUT / name, "-i", TEL / "tel_loop.mp4", crf=crf, g=G_LONG, vf=f"scale={w}:-2:flags=lanczos,setsar=1,{TEL_ROI}", x=lvl)
    p = OUT / "t-loop.webp"
    if not p.exists():
        Image.open(TEL / "tel_loop_f0.png").convert("RGB").save(p, "WEBP", quality=76, method=6)
    # zamućen, zatamnjen studio za pozadinu strana kategorija
    p = OUT / "bg.webp"
    if not p.exists():
        im = Image.open(F / "fin_hero_loop_f0.png").convert("RGB").crop((560, 150, 1840, 870)).resize((1600, 900), Image.LANCZOS)
        im = im.filter(ImageFilter.GaussianBlur(70))
        im = ImageEnhance.Color(ImageEnhance.Brightness(im).enhance(.32)).enhance(.8)
        im.save(p, "WEBP", quality=80, method=6)
    # Scout na strani 3D: ulazak i mirovanje (VP9 sa providnošću) + putanja stopala za senku
    for a, b in (("fin_strana_s.webm", "scout-in.webm"), ("fin_strana_i.webm", "scout-idle.webm")):
        if not (OUT / b).exists():
            shutil.copyfile(F / a, OUT / b)
    if not (OUT / "scout.js").exists():
        shutil.copyfile(UE / "Renders/pregled_klik/prelaz_3d/strana.js", OUT / "scout.js")
    print(f"OK {sum(f.stat().st_size for f in OUT.iterdir()) / 1e6:.1f} MB u {OUT}")


if __name__ == "__main__":
    main()
