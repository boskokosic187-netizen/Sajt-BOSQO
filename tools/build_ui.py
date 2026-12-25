"""UI/UX prototypes (ui/<slug>/index.html): live concept interfaces shown on the UI/UX page
(/uiux/), each also a page of its own.

Sources are in tools/ui: one <slug>.html per prototype plus shared.css / shared.js, which are
written into the page where it says <!--@shared.css--> / <!--@shared.js--> (one request per
prototype, nothing to keep in step with the 7-day cache). <!--@file:name--> drops in another
file from tools/ui (an svg). Fonts and pictures live in media/ui; `python tools/build_ui.py
media` makes them again from the brand folders in Production Visuals/BOSQO (only needed when
a source changes: what it writes is committed)."""
import io
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "tools", "ui")
BOSQO = "D:/Desktop/Production Visuals/BOSQO"
SLUGS = ["accord", "apsis", "nocturne"]


def read(name):
    return io.open(os.path.join(SRC, name), encoding="utf-8").read()


def build():
    for slug in SLUGS:
        p = os.path.join(SRC, slug + ".html")
        if not os.path.exists(p):
            continue
        s = read(slug + ".html")
        s = s.replace("<!--@shared.css-->", "<style>" + read("shared.css") + "</style>")
        s = s.replace("<!--@shared.js-->", "<script>" + read("shared.js") + "</script>")
        s = re.sub(r"<!--@file:([\w.\-]+)-->", lambda m: read(m.group(1)).strip(), s)
        out = os.path.join(ROOT, "ui", slug)
        os.makedirs(out, exist_ok=True)
        io.open(os.path.join(out, "index.html"), "w", encoding="utf-8", newline="\n").write(s)
        print(f"ui/{slug}/index.html  {len(s.encode('utf-8')) / 1024:.1f} KB")


def media():
    from PIL import Image
    M = os.path.join(ROOT, "media", "ui")
    fonts = {  # official files, unmodified (ITF Free Font License: no subsetting)
        "ACCORD/07_Izvor/accord/fonts/Switzer-Variable.woff2": "Switzer-Variable.woff2",
        "ACCORD/07_Izvor/accord/fonts/Zodiak-Variable.woff2": "Zodiak-Variable.woff2",
        "ACCORD/07_Izvor/accord/fonts/Zodiak-VariableItalic.woff2": "Zodiak-VariableItalic.woff2",
        "APSIS/07_Izvor/fonts/Nippo-Variable.woff2": "Nippo-Variable.woff2",
        "APSIS/07_Izvor/fonts/Satoshi-Variable.woff2": "Satoshi-Variable.woff2",
    }
    for a, b in fonts.items():
        shutil.copyfile(os.path.join(BOSQO, a), os.path.join(M, "fonts", b))
    shutil.copyfile(os.path.join(BOSQO, "HALFCOURT/07_Izvor/fonts/ITF_FFL_2.0.txt"), os.path.join(M, "fonts", "ITF_FFL_2.0.txt"))

    def webp(src, dst, box=None, w=None, q=82):
        im = Image.open(os.path.join(BOSQO, src)).convert("RGB")
        if box:
            im = im.crop(box)
        if w and w < im.width:   # never past the file
            im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
        im.save(os.path.join(M, dst), "WEBP", quality=q, method=6)
        print(dst, im.size)

    # ACCORD: the three notes out of the posters (the bottle and its ingredient, no poster type), the set, the turntable
    for n, name, x in ((1, "top", 120), (2, "heart", 560), (3, "base", 350)):
        webp(f"ACCORD/02_Posteri/ACCORD_poster_0{n}_{name}.jpg", f"accord/note-{name}.webp", (x, 420, x + 1800, 2820), 1008)
    webp("ACCORD/04_Mockupi/packaging.jpg", "accord/set.webp", None, 1920)
    shutil.copyfile(os.path.join(BOSQO, "ACCORD/06_Web/accord-live/media/spin.webp"), os.path.join(M, "accord", "spin.webp"))
    # APSIS: the plates of the prototype. Nothing is made wider than its source (1456 px plates).
    os.makedirs(os.path.join(M, "apsis"), exist_ok=True)
    webp("APSIS/00_Ulaz/03_hero_player.webp", "apsis/hero.webp", (0, 96, 1456, 720), 1456, 80)
    for src, name, box in (("06_trophy", "g-wheel", (150, 180, 810, 840)), ("05_coin", "g-dice", (90, 150, 930, 990)),
                           ("07_ticket", "g-hilo", (120, 150, 900, 930)), ("06_trophy_alt_ring", "g-halo", (130, 220, 830, 920))):
        webp(f"APSIS/00_Ulaz/{src}.webp", f"apsis/{name}.webp", box, 320, 78)
    webp("APSIS/00_Ulaz/04_bg_orbits.webp", "apsis/orbits.webp", None, 1100, 72)
    webp("APSIS/00_Ulaz/05_coin.webp", "apsis/coin.webp", (90, 150, 930, 990), 360, 80)
    webp("APSIS/07_Izvor/case/lobby_d.png", "apsis/poster.webp", None, 1440)   # the still under the live page in Interfaces
    from PIL import ImageDraw
    for src, name, box in (("08_ball_football", "football", (112, 96, 928, 912)), ("08_ball_basketball", "basketball", (162, 166, 858, 862)), ("08_ball_tennis", "tennis", (152, 146, 870, 864))):
        im = Image.open(os.path.join(BOSQO, f"APSIS/00_Ulaz/{src}.webp")).convert("RGB").crop(box).resize((384, 384), Image.LANCZOS)
        mask = Image.new("L", (384, 384), 0)
        ImageDraw.Draw(mask).ellipse((6, 6, 378, 378), fill=255)   # the ball itself, cut on its own outline
        im = im.resize((96, 96), Image.LANCZOS); im.putalpha(mask.resize((96, 96), Image.LANCZOS))
        im.save(os.path.join(M, "apsis", f"b-{name}.webp"), "WEBP", quality=84, method=6)
        print(f"apsis/b-{name}.webp", im.size)
    svg = io.open(os.path.join(BOSQO, "ACCORD/03_Logo/ACCORD_wordmark_transparent.svg"), encoding="utf-8").read()
    svg = re.sub(r' width="\d+" height="\d+"', "", svg).replace('fill="#0D0C10"', 'fill="currentColor"').replace("<svg ", '<svg class="wm" aria-label="ACCORD" role="img" ')
    io.open(os.path.join(SRC, "accord-wordmark.svg"), "w", encoding="utf-8").write(svg)


def nocturne():
    """NOCTURNE pictures (Midjourney, the cabin morning from Gemini) -> media/ui/nocturne.
    A missing source keeps the picture already there; nothing is made bigger than its file."""
    from PIL import Image
    src, M = "D:/Desktop/NOCTURNE_MJ", os.path.join(ROOT, "media", "ui", "nocturne")
    jobs = [  # source name, web name, width, aspect w/h, where the crop sits (0 left/top .. 1 right/bottom)
        ("nr_view_1_dusk", "view-1", 2400, 3, .5), ("nr_view_2_night", "view-2", 2400, 3, .5),
        ("nr_view_3_dawn", "view-3", 2400, 3, .5), ("nr_view_4_lagoon", "view-4", 2400, 3, .5),
        ("nr_hero_train", "train", 1920, 16 / 9, .5), ("nr_cabin_sleeper", "cabin-sleeper", 1500, 1.5, .5),
        ("nr_cabin_couchette", "cabin-couchette", 1500, 1.5, .5), ("nr_cabin_suite", "cabin-suite", 1500, 1.5, .5),
        # the morning pair stands upright: the night cabin cut to its window and bed, the morning one to its window and tray
        ("nr_cabin_sleeper", "cabin-night", 1200, .75, .82), ("nr_cabin_sleeper_morning", "cabin-morning", 1200, .75, .5),
    ]
    for name, dst, w, ar, at in jobs:
        p = next((os.path.join(src, name + e) for e in (".png", ".jpg", ".jpeg", ".webp") if os.path.exists(os.path.join(src, name + e))), None)
        if not p:
            print("missing", name)
            continue
        im = Image.open(p).convert("RGB")
        cw, ch = im.size
        if abs(cw / ch - ar) > 0.01:
            if cw / ch > ar:
                nw = round(ch * ar); x = round((cw - nw) * at); im = im.crop((x, 0, x + nw, ch))
            else:
                nh = round(cw / ar); y = round((ch - nh) * at); im = im.crop((0, y, cw, y + nh))
        if im.width > w:
            im = im.resize((w, round(w / ar)), Image.LANCZOS)
        im.save(os.path.join(M, dst + ".webp"), "WEBP", quality=82, method=6)
        print(f"nocturne/{dst}.webp", im.size)


if __name__ == "__main__":
    if "media" in sys.argv:
        media()
    if "nocturne" in sys.argv:
        nocturne()
    build()
