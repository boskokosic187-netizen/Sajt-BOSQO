"""Sajt: studio (5 stanica) -> strana kategorije -> showcase.

Čita izbor iz _sortiranje (kandidati.json + _skripte/seed.json), sprema medije u
m/ i piše index.html + <kategorija>/index.html u korenu sajta.

  python tools/build_kostur.py          # sve
  python tools/build_kostur.py --html   # samo strane, bez medija

Video ide na x264 (procesor, konačni web fajlovi), slike preko Pillow-a (procesor). Ništa se ne kodira veće od originala.
Ručni podaci o radovima (uloga, ideja, alati, linkovi) su u content/radovi.json:
skripta ih ne briše, samo dopisuje nove radove.
"""
import json, os, subprocess, sys, html, hashlib
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SORT = Path(os.environ.get("BOSQO_SORT") or ROOT / "_sortiranje")   # worktree nema _sortiranje: BOSQO_SORT pokazuje na glavni checkout
OUT = ROOT
M = OUT / "m"
SITE = "https://bosko.trif.rs"
HTML_ONLY = "--html" in sys.argv

CATS = [  # slug, url, naziv, rečenica, rad za hero
    ("motion", "motion", "Motion & Video", "Films, promos and loops cut to the beat, from the first frame to the final grade.", 2),
    ("uiux", "uiux", "UI/UX", "Interfaces you can actually use: sites, shops and product screens.", 130),
    ("aivideo", "ai-video", "AI Video", "Films directed with AI, cut and scored like real ones.", 1),
    ("brending", "brending", "Branding", "Marks, systems and campaigns that hold together across every surface.", 52),
    ("3d", "3d", "3D & CGI", "Characters, game assets and products built and lit in 3D.", 210),
]
CAT = {c[0]: c for c in CATS}

# Naslovi na engleskom, vrsta rada (filter) i poznati podaci. Sve ostalo dopisuje Boško u radovi.json.
OVR = {
    1: dict(t="DEAD AIR — trailer", kind="Short film", also=["motion"]),
    2: dict(t="BIGGER. — animated short", kind="Animated film"),
    3: dict(t="ACCORD — brand film", kind="Brand film"),
    4: dict(t="UMBRA — brand film", kind="Brand film"),
    7: dict(t="ITS promo — AEBOT", kind="Social 9:16", client="ITS"),
    8: dict(t="Cassa Realty — Reel “Who we are”", kind="Social 9:16", cat="aivideo"),
    19: dict(t="FSU — pre-enrolment loop", kind="Loop"),
    132: dict(t="WSG — MP", kind="Promo"), 133: dict(t="WSG — final", kind="Promo"),
    134: dict(t="WSG — update promo", kind="Promo"), 135: dict(t="WSG — video 2", kind="Promo"),
    130: dict(t="trif.rs — 3F Solutions website", kind="Website", link="https://trif.rs", scroll=True),
    29: dict(t="APSIS — mobile", kind="Product UI"),
    30: dict(t="APSIS — laptop", kind="Product UI"),
    31: dict(t="APSIS — desk", kind="Product UI"),
    32: dict(t="ACCORD — web shop", kind="E-commerce"),
    35: dict(t="AEBOT — ITS mascot", kind="Character"),
    36: dict(t="AEBOT — turnaround", kind="Character", scrub=True),
    37: dict(t="AEBOT — wave", kind="Character"),
    40: dict(t="Scout Robot — game render", kind="Game asset"),
    52: dict(t="Nomad.ski — logo system", kind="Nomad.ski"),
    53: dict(t="Cassa Realty — logo", kind="Cassa Realty"),
    131: dict(t="Ballies — NFT collection", kind="Ballies"),
    66: dict(t="Promo posters A3", kind="ITS · ITHS · FSU"),
    129: dict(t="Milevina nedelja 2026", kind="ITS", client="ITS · ITHS"),
    88: dict(t="20 years — jubilee packages", kind="ITS"), 90: dict(t="Blog — Game theory", kind="ITS"),
    92: dict(t="Tolerance Day 2026", kind="ITS"), 96: dict(t="Annual pass-rate analysis", kind="ITS"),
    101: dict(t="Schneider Electric Video Contest", kind="ITS"), 102: dict(t="Sony World Photography Student 2027", kind="ITS"),
    105: dict(t="Adobe workshop — Kreativnost pre svega", kind="ITHS"), 113: dict(t="AI Priprema — mail", kind="ITHS"),
    114: dict(t="PixelFrost 2026", kind="ITHS"), 115: dict(t="PixelFrost 2026 — series", kind="ITHS"),
    67: dict(t="AI can’t build a strategy", kind="FSU"), 72: dict(t="Tolerance Day 2026", kind="FSU"),
    80: dict(t="Eight agreements with architecture studios", kind="FSU"), 81: dict(t="Pogled iz blizine", kind="FSU"),
    82: dict(t="Propter Omnia", kind="FSU"), 83: dict(t="Schneider Electric Video Contest", kind="FSU"),
    84: dict(t="Sony World Photography Student 2027", kind="FSU"), 86: dict(t="WOLF congress 2026", kind="FSU"),
    124: dict(t="Human Solidarity Day 2026", kind="FSU"), 125: dict(t="Human Rights Day 2026", kind="FSU"),
    126: dict(t="Day of Persons with Disabilities", kind="FSU"), 127: dict(t="Volunteer Day 2026", kind="FSU"),
    128: dict(t="NURDOR New Year stand", kind="FSU"),
}
DROP = {19, 38, 41}   # 19: FSU bilbord loop, premala animacija za Motion stranu; 38: stari showcase zmaja (zamenio ga je 210); 41: ACCORD pakovanje (skinuto 25.12.2026)
# radovi koji nisu u _sortiranje/kandidati.json
EXTRA = {
    200: dict(cat="motion", title="Scout — animated loop", src="BOSQO", video=True,
              path="D:/UE/BOSQO_Hero/Import/ekrani/gotovo/motion_loop_10s.mp4"),
    201: dict(cat="motion", title="Ballies — logo opener", src="Ballies", video=True,
              path="D:/Arhiva/Desktop 2026-10/Projekti/Ballies/29 Sept Week/1920x1080_FULL_HD.mp4"),
}
# 3D likovi (decembar 2026): list od četiri ugla iz istog modela kao okretanje na postolju (Privatno/_likovi_motor/tt_list.py)
for i, k, t, kind in ((210, "zmaj", "Crystal Dragon — turnaround", "Game character"),
                      (211, "bramble", "Bramble — turnaround", "Game character"),
                      (212, "hound", "Scrap Hound — turnaround", "Game character"),
                      (213, "quill", "Quill — turnaround", "Game character")):
    EXTRA[i] = dict(cat="3d", title=t, src="Igrica", path=f"D:/Desktop/Production Visuals/Privatno/Turntable_sajt/_listovi/{k}.png")
    OVR[i] = dict(t=t, kind=kind)
OVR[200] = dict(t="Scout — animated loop", kind="Character animation", client="BOSQO")
OVR[201] = dict(t="Ballies — logo opener", kind="Logo animation", client="Ballies")
BRANDS = ["Nomad.ski", "Cassa Realty", "Ballies", "ITS", "FSU", "ITHS"]
ROLE = {"motion": "Direction · edit · motion", "uiux": "UI/UX design", "aivideo": "Direction · AI generation · edit",
        "brending": "Identity & campaign design", "3d": "3D modelling · lighting · render"}


def sh(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode:
        raise SystemExit(f"FAIL {' '.join(map(str, cmd))[:200]}\n{r.stderr[-600:]}")
    return r.stdout


def probe(p):
    o = sh(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
            "stream=width,height:format=duration", "-of", "json", p])
    j = json.loads(o)
    return j["streams"][0]["width"], j["streams"][0]["height"], float(j["format"]["duration"])


def webp(src, dst, maxw, maxh=None):
    im = Image.open(src)
    if dst.exists():
        w0, h0 = Image.open(dst).size
        if w0 >= min(im.width, maxw) - 1 or h0 >= min(im.height, maxh or 10**9) - 1:
            return w0, h0
    im = im.convert("RGB")
    w, h = im.size
    s = min(1, maxw / w, (maxh or 10**9) / h)
    if s < 1:
        im = im.resize((round(w * s), round(h * s)), Image.LANCZOS)
    im.save(dst, "WEBP", quality=82, method=5)
    return im.size


NV = ["-c:v", "h264_nvenc", "-preset", "p5", "-rc", "vbr", "-b:v", "0", "-pix_fmt", "yuv420p",
      "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-movflags", "+faststart"]


# konačni web fajlovi idu na x264 (manji od NVENC-a za isti kvalitet; pravilo iz CLAUDE.md)
X264 = ["-c:v", "libx264", "-preset", "veryslow", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709",
        "-color_trc", "bt709", "-movflags", "+faststart"]


def video(i, src, scrub=False):
    w, h, d = probe(src)
    full, loop, poster = M / f"{i}.mp4", M / f"{i}-loop.mp4", M / f"{i}-poster.webp"
    sc = "scale='if(gt(iw,ih),min(1920,iw),-2)':'if(gt(iw,ih),-2,min(1920,ih))'"
    small = lambda f, lim: f.exists() and probe(str(f))[0] < min(w, lim) - 2   # stari, manji fajl (pre pravila „bez uvećanja“)
    for f, lim in ((full, 1920 if w >= h else round(1920 * w / h)), (loop, 1000), (poster, 1000)):
        if f is full and i in MV:
            continue
        if f.suffix == ".mp4" and small(f, lim):
            f.rename(f.with_name(f.stem + ".stari" + f.suffix))
        elif f.suffix == ".webp" and f.exists() and Image.open(f).width < min(w, lim) - 2:
            f.rename(f.with_name(f.stem + ".stari" + f.suffix))
    if not full.exists() and i not in MV:   # film iz MV ima jednu kopiju, mv-{i}-h/v (vidi film())
        if scrub:  # svaki frejm ključni, da prevlačenje bude glatko (6 s, x264 na procesoru je dovoljno brz)
            sh(["ffmpeg", "-y", "-v", "error", "-i", src, "-vf", sc, "-c:v", "libx264", "-crf", "26", "-g", "1",
                "-pix_fmt", "yuv420p", "-an", "-movflags", "+faststart", str(full)])
        else:
            sh(["ffmpeg", "-y", "-v", "error", "-i", src, "-vf", sc, *X264, "-crf", "23", "-maxrate", "7M", "-bufsize", "14M",   # zrnast film ne sme u 13 Mb/s
                "-c:a", "aac", "-b:a", "128k", str(full)])
    if not loop.exists():
        ss = 0 if d < 6 else d * 0.2
        ls = "scale='min(1000,iw)':-2"
        sh(["ffmpeg", "-y", "-v", "error", "-ss", f"{ss:.2f}", "-i", src, "-t", "4", "-vf", ls, "-an",
            *X264, "-crf", "26", str(loop)])
    if not poster.exists():
        sh(["ffmpeg", "-y", "-v", "error", "-ss", f"{min(d * 0.2, d - 0.1):.2f}", "-i", src, "-frames:v", "1",
            "-vf", "scale='min(1000,iw)':-2", "-c:v", "libwebp", "-q:v", "80", str(poster)])
    return w, h


# Motion & Video: filmovi u punom kvalitetu za program i bioskop (x264, zvuk), i uspravna verzija istog filma.
# h = 16:9 1920 (bez uvećanja na ekranu 2560), v = 9:16 1080x1920. Gde postoji samo jedan format, samo taj.
PV = "D:/Desktop/Production Visuals/"
MV = {
    2: (PV + "BOSQO/BIGGER/01_Film/BIGGER_film_16x9.mp4", PV + "BOSQO/BIGGER/01_Film/BIGGER_film_9x16.mp4"),
    3: (PV + "BOSQO/ACCORD/01_Film/ACCORD_film_16x9.mp4", PV + "BOSQO/ACCORD/01_Film/ACCORD_film_9x16.mp4"),
    4: (PV + "BOSQO/UMBRA/01_Film/UMBRA_film_16x9.mp4", PV + "BOSQO/UMBRA/01_Film/UMBRA_film_9x16.mp4"),
    7: (None, PV + "ITS/ITS Promo video Maskota/ITS_promo_AEBOT_emblem_9x16.mp4"),
    8: (None, PV + "Cassa Realty/04_Marketing/Reel_01_Ko smo mi/Reel_01_Ko_smo_mi_v4.mp4"),
}


def film(i):
    """Pun film rada. Motion filmovi (MV) postoje jednom, kao mv-{i}-h ili mv-{i}-v; ostali kao {i}.mp4."""
    if i in MV:
        return f"mv-{i}-{'h' if MV[i][0] else 'v'}.mp4"
    return f"{i}.mp4"


def motion_media():
    for i, (h, v) in MV.items():
        for src, tag, sc, crf in ((h, "h", "scale='min(1920,iw)':-2", 22), (v, "v", "scale='min(1080,iw)':-2", 23)):
            if not src:
                continue
            out = M / f"mv-{i}-{tag}.mp4"
            if not out.exists():
                sh(["ffmpeg", "-y", "-v", "error", "-i", src, "-vf", sc, "-c:v", "libx264", "-preset", "veryslow", "-crf", str(crf),
                    "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709",
                    "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", str(out)])
            pos = M / f"mv-{i}-{tag}.webp"
            if pos.exists() and Image.open(pos).width < probe(str(out))[0]:
                pos.rename(pos.with_name(pos.stem + ".stari.webp"))
            if not pos.exists():
                sh(["ffmpeg", "-y", "-v", "error", "-i", str(out), "-frames:v", "1", "-vf", "scale=" + ("'min(1920,iw)':-2" if tag == "h" else "'min(1080,iw)':-2"),
                    "-c:v", "libwebp", "-q:v", "82", str(pos)])
            print(f"  mv-{i}-{tag}: {out.stat().st_size / 1e6:.1f} MB")


def build_items():
    k = json.loads((SORT / "kandidati.json").read_text(encoding="utf-8"))
    seed = json.loads((SORT / "_skripte" / "seed.json").read_text(encoding="utf-8"))
    rf = ROOT / "content" / "radovi.json"
    manual = json.loads(rf.read_text(encoding="utf-8")) if rf.exists() else {}
    items = []
    rows = list(seed.items()) + [(str(i), {"v": "y", "cat": e["cat"]}) for i, e in EXTRA.items()]
    for sid, d in rows:
        if not isinstance(d, dict) or d.get("v") != "y" or int(sid) in DROP:
            continue
        i = int(sid)
        it = EXTRA.get(i) or k[i]
        o = OVR.get(i, {})
        cat = o.get("cat", d["cat"])
        p = it["path"].replace("\\", "/")
        rec = dict(id=i, cat=cat, title=o.get("t", it["title"]), client=o.get("client", it["src"]),
                   kind=o.get("kind", ""), year=2026, role=ROLE[cat], idea="", tools=o.get("tools", ""),
                   link=o.get("link", ""), also=o.get("also", []),
                   scroll=o.get("scroll", False), scrub=o.get("scrub", False))
        m = manual.get(str(i), {})
        for f in ("title", "client", "kind", "year", "role", "idea", "tools", "link"):
            if m.get(f):
                rec[f] = m[f]
        manual[str(i)] = {f: rec[f] for f in ("title", "client", "kind", "year", "role", "idea", "tools", "link")}
        if p.startswith("http"):  # YouTube
            yt = p.split("v=")[-1]
            rec.update(type="yt", yt=yt, w=1920, h=1080)
            if not HTML_ONLY:
                webp(SORT / it["thumb"], M / f"{i}-card.webp", 1000)
            rec["card"] = f"{i}-card.webp"
            big = SORT / "yt_max" / f"{i}.jpg"  # YouTube maxres 1280x720: ekran ne sme da razvuče sličicu od 640
            if big.exists():
                if not HTML_ONLY:
                    webp(big, M / f"{i}-still.webp", 1280)
                rec["still"] = f"{i}-still.webp"
            rec["sw"] = Image.open(M / rec.get("still", rec["card"])).width
        elif it.get("video"):
            rec["type"] = "video"
            if not HTML_ONLY:
                rec["w"], rec["h"] = video(i, p, rec["scrub"])
            else:
                rec["w"], rec["h"], _ = probe(p)
            rec["card"] = f"{i}-poster.webp"
        else:
            rec["type"] = "img"
            if not HTML_ONLY:
                if rec["scroll"]:
                    rec["w"], rec["h"] = webp(p, M / f"{i}-full.webp", 1440, 16000)
                    with Image.open(M / f"{i}-full.webp") as im:  # hero = vrh strane 16:9, ne cela strana
                        im.crop((0, 0, im.width, round(im.width * 9 / 16))).save(M / f"{i}-hero.webp", quality=82, method=6)
                else:
                    rec["w"], rec["h"] = webp(p, M / f"{i}-full.webp", 2000, 2000)
                webp(p, M / f"{i}-card.webp", 1000, 1800)
            else:
                rec["w"], rec["h"] = Image.open(M / f"{i}-full.webp").size
            if rec["scroll"]:  # duga strana u delovima od 2000 px: jedna slika od 11000 px se ne iscrta
                with Image.open(M / f"{i}-full.webp") as im:
                    n = -(-im.height // 2000)
                    for j in range(n):
                        if not (M / f"{i}-s{j}.webp").exists():
                            im.crop((0, j * 2000, im.width, min(im.height, (j + 1) * 2000))).save(M / f"{i}-s{j}.webp", quality=82, method=5)
                    if i == 130 and not (M / "130-ux.webp").exists():  # UI/UX ekran: vrh strane u 16:10
                        im.crop((0, 0, im.width, round(im.width * 10 / 16))).save(M / "130-ux.webp", quality=82, method=6)
                rec["scroll"] = n
            rec["card"] = f"{i}-card.webp"
        items.append(rec)
        print(f"  {cat:9} {i:4} {rec['type']:5} {rec['title']}")
    for r in items:  # Motion: film u punom kvalitetu (h = 16:9, v = 9:16) za program i bioskop
        if r["id"] in MV:
            r["mv"] = {tag: f"mv-{r['id']}-{tag}.mp4" for tag, src in zip("hv", MV[r["id"]]) if src}
    for r in items:  # isti klijent u drugim kategorijama -> tagovi "Also in"
        r["also"] = sorted({x["cat"] for x in items if x["client"] == r["client"] and x["cat"] != r["cat"]} | set(r["also"]))
    rf.write_text(json.dumps(manual, ensure_ascii=False, indent=1), encoding="utf-8")
    return items


# Rani skript u <head>: pročita zastavicu prelaza (studio -> kategorija ili nazad) pre prvog crtanja,
# da strana od prvog kadra stoji u pravom stanju. Samo gde postoji pagereveal (prelaz između strana).
EARLY = ("(()=>{const s=sessionStorage,d=document.documentElement,q=v=>v&&[v.ready,v.finished,v.updateCallbackDone].forEach(p=>p&&p.catch(()=>{}));"
         "addEventListener('pageswap',e=>q(e.viewTransition));let a=s.getItem('k_in'),b=s.getItem('k_back');"
         "s.removeItem('k_in');s.removeItem('k_back');"
         # opening (k.js): samo prvi ulazak u studio u sesiji, ne posle povratka, ne uz smanjen pokret
         "if(d.dataset.page==='studio'&&!b&&!s.getItem('k_intro')&&location.hash!=='#about'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){d.dataset.intro='1';s.setItem('k_intro','1');}"
         # telefon: studio se posle povratka otvara na stanici iz koje se došlo, i kad nema prelaza između strana
         "if(b&&d.dataset.page==='studio')d.dataset.from=b;"
         "if(!('onpagereveal' in window)||matchMedia('(prefers-reduced-motion: reduce)').matches)return;"
         "if(a){a=JSON.parse(a);if(a.k===d.dataset.page){d.dataset.in=a.punch?'punch':'fly';d.dataset.t=a.t||2;}}"
         "if(b&&d.dataset.page==='studio')d.dataset.back=b;"
         "addEventListener('pagereveal',e=>{window.__rev=e;q(e.viewTransition);if(d.dataset.in==='punch'&&e.viewTransition)e.viewTransition.skipTransition();},{once:true});})();")


PERSON = json.dumps({
    "@context": "https://schema.org", "@type": "Person", "name": "Boško Kosić", "url": SITE + "/",
    "image": SITE + "/m/og.jpg", "jobTitle": "Visual & Motion Designer",
    "description": "Visual and motion designer: films, interfaces, AI video, brand systems and 3D characters.",
    "knowsAbout": ["Motion design", "UI/UX design", "AI video", "Brand identity", "3D and CGI"],
    "sameAs": ["https://www.linkedin.com/in/boskokosic/", "https://www.instagram.com/boskokosic/"],
}, ensure_ascii=False)


# telefon i uspravan tablet: isti uslov u k.css, t.css (media na linku) i k.js (SM)
PHONE = "(max-width: 760px), (max-aspect-ratio: 4/5)"


def _v(rel):
    """Otisak sadržaja (?v=): nginx drži CSS/JS 7 dana, pa promenjen fajl mora da dobije nov link."""
    return hashlib.sha1((ROOT / rel).read_bytes()).hexdigest()[:8]


def page(title, desc, body, depth, cls, key, extra="", path="/"):
    up = "../" * depth
    t, d, u = html.escape(title), html.escape(desc), SITE + path
    ld = f'\n<script type="application/ld+json">{PERSON}</script>' if path == "/" else ""
    return f"""<!DOCTYPE html>
<html lang="en" data-page="{key}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{t}</title>
<meta name="description" content="{d}">
<link rel="canonical" href="{u}">
<meta name="theme-color" content="#0A0A0B">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Boško Kosić">
<meta property="og:url" content="{u}">
<meta property="og:title" content="{t}">
<meta property="og:description" content="{d}">
<meta property="og:image" content="{SITE}/m/og.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="Boško Kosić in his studio, surrounded by screens of his work">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">{ld}
<link rel="preload" href="/media/fonts/archivo-v25-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/media/fonts/Chillax-Semibold.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/media/fonts/Chillax-Bold.woff2" as="font" type="font/woff2" crossorigin>
<style>@view-transition{{navigation:auto}}</style>
<script>{EARLY}</script>
<link rel="stylesheet" href="{up}k.css?v={_v("k.css")}">
<link rel="stylesheet" href="{up}t.css?v={_v("t.css")}" media="{PHONE}">
<script src="{up}k.js?v={_v("k.js")}" defer></script>{extra}
</head>
<body class="{cls}">
{body}
</body>
</html>
"""


# Stanice studija (UE render 1920x1080): ključ medija u m/studio, kategorija, zona klika u % kadra
# (levo, gore, širina, visina; projektovani uglovi ekrana). Redosled = redosled u DOM-u: 3D posle Brendinga,
# jer mu zona prelazi preko ugla zida sa posterima.
STATIONS = [
    ("brand", "brending", (18.0, 36.1, 19.8, 24.1)),
    ("3d", "3d", (13.5, 55.0, 9.5, 18.0)),
    ("ai", "aivideo", (38.7, 5.8, 22.5, 16.9)),
    ("uiux", "uiux", (64.2, 33.7, 17.0, 18.7)),
    ("motion", "motion", (77.8, 50.4, 18.1, 22.7)),
]
KEY = {slug: k for k, slug, _ in STATIONS}
BOSKO = (41.0, 27.0, 18.0, 42.0)
# Telefon: studio je poseban uspravan UE kadar (1440×2560, D:/UE/BOSQO_Hero/Scripts/lookdev_tel.py), preuređen tako da
# se svih pet stanica vidi odjednom. Zona dodira svake stanice u % tog kadra (levo, gore, širina, visina) i natpis
# koji stalno stoji uz nju (t.css). Ekrani su projektovani uglovi iz tel_loop_ekrani.json.
TEL = {"brand": (9.8, 29.5, 36.9, 14.2), "3d": (8.0, 66.5, 23.0, 21.5), "ai": (14.7, 10.7, 70.6, 17.0),
       "uiux": (53.3, 32.5, 34.6, 10.8), "motion": (59.5, 73.5, 30.5, 13.0), "bosko": (28.0, 45.5, 44.0, 24.0)}
_tel = lambda k: "--tx:{}%;--ty:{}%;--tw:{}%;--th:{}%".format(*TEL[k])
CONTENT = {"motion": "video", "ai": "video", "uiux": "video", "brand": "grid", "3d": None}  # šta je na ekranu stanice

# Brending: šest pločica zida kao čista mreža. Na kraju preleta pločice iz kadra (x, y, w, h u px kadra 1920×1080,
# izmereno na end-brand) pređu u ravnomernu mrežu dok se studio oko njih ugasi; ista mreža je hero strane.
BW_AT = [(150, 22, 518, 494), (725, 46, 470, 470), (1252, 10, 518, 506),
         (150, 565, 518, 497), (725, 563, 470, 480), (1252, 565, 518, 497)]
BW_FACE = ["b_1_kutija", "b_2_majica", "b_3_pin", "b_4_poster", "b_5_post", "b_6_figura"]


def bgrid(S, flat=False, brand=False):
    pc = lambda v, d: f"{v / d * 100:.3f}%"
    tiles = []
    for i, ((x, y, w, h), f) in enumerate(zip(BW_AT, BW_FACE)):
        X, Y = 150 + (i % 3) * 559, 40 + (i // 3) * 523          # mreža: 502×476, razmak 57 / 47
        tiles.append(f'<span class="bw__t" style="--x:{pc(x, 1920)};--y:{pc(y, 1080)};--w:{pc(w, 1920)};--h:{pc(h, 1080)};'
                     f'--X:{pc(X, 1920)};--Y:{pc(Y, 1080)}"><span class="bw__in">'
                     f'<img src="{S}b/{f}.webp" alt="" decoding="async">'
                     + (BR_MARK[i] if brand else '<img class="bw__b" alt="" decoding="async">') + '</span></span>')
    ah = "" if brand else ' aria-hidden="true"'   # na Brendingu su naličja linkovi
    return f'<div class="bw{" on flat" if flat else ""}"{ah}>{"".join(tiles)}</div>'


# About: klik na Boška ne pomera kameru; dva ekrana uđu sa strane, upale se i okrenu ka njemu, studio se zatamni,
# Boško ostaje u svetlu. Činjenice su iz CV-a (tools/cv, build_cv_ats.mjs) i sa trif.rs; zvanje je novo (decembar 2026).
AB_ROLE = "AI Creative Director"
AB_STATS = [(5, "+", "years in design &amp; motion"), (50, "+", "billboards across Belgrade"),
            (80, "+", "identities in a single year"), (9999, "", "characters in one collection")]
AB_AI = [("AI films &amp; trailers", "Story, voices and score, no film set"),
         ("AI product films", "Products on screen with no studio days"),
         ("AI key art &amp; characters", "A cast that stays on-model"),
         ("AI workflows", "One master file, every format")]
AB_CRAFT = [("Motion &amp; animation", "2D, characters and kinetic type"),
            ("Brands &amp; campaigns", "From one post to 50+ billboards"),
            ("3D &amp; real-time", "Products, characters, whole sets"),
            ("UI/UX &amp; web", "Designed and shipped as live sites")]
XP = [("Design Lead", "3F Solutions, software studio", "2025–"),
      ("Campaign &amp; Motion Designer", "FSU · ITS · ITHS", "2024–"),
      ("Teaching Assistant, Graphic Design", "ITS Belgrade", "2024–"),
      ("Digital Artist", "Ballies, Web3 sports", "2023–26"),
      ("AI Training Expert, Illustrator", "micro1 · Mercor", "2026"),
      ("Freelance Designer", "Wall Street Games, BeClutch, Cassa Realty, Nomad.ski, go2.travel, Hajdemo u planine, Triangl Education, Baby Boo, Telegraf, LINK Group, ArmaBeton", "2020–")]
AB_HEAD = ["Taste,", "at", "the", "speed", "of&nbsp;AI."]


def _ab_list(rows, j0=0):
    return "".join(f'<li style="--j:{j0 + i}"><b>{t}</b><span>{d}</span></li>' for i, (t, d) in enumerate(rows))


# znakovi discipline koji kruže oko portreta (AI, 3D, film, crtanje, UI, pokret)
_AB_IC = [
    ("ai", '<path d="M12 3c.6 4.3 2.7 6.4 7 7-4.3.6-6.4 2.7-7 7-.6-4.3-2.7-6.4-7-7 4.3-.6 6.4-2.7 7-7z"/><path d="M19 2.5v3.5M17.25 4.25h3.5"/>'),
    ("3d", '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>'),
    ("film", '<rect x="3.5" y="5.5" width="17" height="13" rx="1.5"/><path d="M10 9.3v5.4l4.6-2.7z"/>'),
    ("pen", '<path d="M12 3l6 7.5-2.6 6.5H8.6L6 10.5z"/><path d="M12 3v7"/><circle cx="12" cy="11.4" r="1.4"/><path d="M8.6 17v3.5h6.8V17"/>'),
    ("ui", '<path d="M5 3.5l13 6.3-5.7 1.7-2.6 5.6z"/><path d="M12.4 11.6l5.4 7.4"/>'),
    ("motion", '<path d="M4 20c6.5 0 6.5-11 13-14"/><path d="M4 17.6l2.4 2.4L4 22.4 1.6 20zM17.5 3.6 19.9 6l-2.4 2.4L15.1 6z"/>'),
]
AB_ICONS = "".join(f'<i class="ab__ic ab__ic--{k}" style="--a:{-90 + i * 60}deg"><svg viewBox="0 0 24 24">{d}</svg></i>' for i, (k, d) in enumerate(_AB_IC))

ABOUT = f"""<dialog class="ab" id="about" aria-labelledby="ab-h">
  <button type="button" class="ab__x ab__x--m" data-close>Close</button>
  <div class="ab__set">
    <aside class="ab__scr ab__scr--l" aria-label="Profile">
      <figure class="ab__me">
        <div class="ab__orb">
          <div class="ab__ring" aria-hidden="true">{AB_ICONS}</div>
          <picture class="ab__ph">
            <source type="image/avif" srcset="/media/stills/bosko-portrait-480.avif 480w, /media/stills/bosko-portrait-800.avif 800w" sizes="(max-width: 1000px) 40vw, 14vw">
            <img src="/media/stills/bosko-portrait-800.webp" srcset="/media/stills/bosko-portrait-480.webp 480w, /media/stills/bosko-portrait-800.webp 800w" sizes="(max-width: 1000px) 40vw, 14vw" alt="Boško Kosić" width="800" height="800" decoding="async">
          </picture>
        </div>
        <figcaption class="ab__lt"><b>Boško Kosić</b><span>{AB_ROLE}</span><small>Belgrade · CET · remote worldwide</small></figcaption>
      </figure>
      <dl class="ab__n">{"".join(f'<div style="--j:{i}"><dt data-n="{n}" data-s="{s}">{n:,}{s}</dt><dd>{t}</dd></div>' for i, (n, s, t) in enumerate(AB_STATS))}</dl>
      <div class="ab__cv"><h2 class="ab__t">Experience</h2><ol class="ab__xp">{"".join(f'<li style="--j:{i + 4}"><b>{r}</b><span>{o}</span><time>{t}</time></li>' for i, (r, o, t) in enumerate(XP))}</ol></div>
      <i class="ab__lit" aria-hidden="true"></i>
    </aside>
    <section class="ab__scr ab__scr--r">
      <div class="ab__in">
      <div class="ab__top"><p class="ab__k">Design · Motion · AI film · 3D · Web</p><button type="button" class="ab__x" data-close>Close</button></div>
      <h2 class="ab__h" id="ab-h">{" ".join(f'<span class="w" style="--w:{i}"><i>{w}</i></span>' for i, w in enumerate(AB_HEAD))}</h2>
      <p class="ab__lead">I direct AI like a film crew, from the first idea to every format. The speed is AI. Every decision is&nbsp;mine.</p>
      <div class="ab__do">
        <section class="ab__col ab__col--ai"><h3 class="ab__t">AI production</h3><ul>{_ab_list(AB_AI)}</ul></section>
        <section class="ab__col"><h3 class="ab__t">Design craft</h3><ul>{_ab_list(AB_CRAFT, 1)}</ul></section>
      </div>
      <div class="ab__ct">
        <p><b>Start a project</b></p>
        <div class="ab__btns">
          <a class="ab__mail" href="mailto:boskokosic187@gmail.com?subject=Project%20brief">boskokosic187@gmail.com</a>
          <a href="https://www.linkedin.com/in/boskokosic/" target="_blank" rel="noopener">LinkedIn ↗</a>
          <a href="/media/cv/Bosko-Kosic-CV.pdf" download>CV ↓</a>
          <a class="ab__3f" href="https://trif.rs/" target="_blank" rel="noopener" aria-label="3F Solutions, my studio, at trif.rs"><img src="/media/stills/3f-logo.svg" alt="" width="22" height="22">trif.rs</a>
        </div>
      </div>
      </div>
      <i class="ab__lit" aria-hidden="true"></i>
    </section>
  </div>
</dialog>"""


# Kontakt: dugme u gornjoj traci otvara mali panel (popover) sa mejlom, kopiranjem, LinkedIn-om i CV-om
_MAIL = "boskokosic187@gmail.com"
_SVG = lambda d: f'<svg viewBox="0 0 24 24" aria-hidden="true">{d}</svg>'
_IC_MAIL = '<rect x="3" y="5.5" width="18" height="13" rx="1.5"/><path d="M3.6 6.6 12 13l8.4-6.4"/>'
CTA = f'<button type="button" class="bar__cta" popovertarget="contact">{_SVG(_IC_MAIL)}Contact</button>'
CONTACT = f"""<div class="ct" id="contact" popover aria-label="Contact">
  <p class="ct__h">Start a project</p>
  <div class="ct__mail"><a href="mailto:{_MAIL}?subject=Project%20brief">{_SVG(_IC_MAIL)}<span>{_MAIL}</span></a><button type="button" class="ct__copy" data-copy="{_MAIL}">Copy</button></div>
  <div class="ct__row">
    <a href="https://www.linkedin.com/in/boskokosic/" target="_blank" rel="noopener">LinkedIn ↗</a>
    <a href="/media/cv/Bosko-Kosic-CV.pdf" download>CV ↓</a>
    <a href="https://trif.rs/" target="_blank" rel="noopener" aria-label="3F Solutions, my studio, at trif.rs"><img src="/media/stills/3f-logo.svg" alt="" width="18" height="18">trif.rs</a>
  </div>
  <p class="ct__note">Belgrade · CET · remote worldwide</p>
</div>"""
_DOCK_IC = dict(_AB_IC)
DOCK_IC = {"motion": _DOCK_IC["motion"], "uiux": _DOCK_IC["ui"], "aivideo": _DOCK_IC["ai"], "brending": _DOCK_IC["pen"], "3d": _DOCK_IC["3d"],
           "about": '<circle cx="12" cy="8.2" r="3.6"/><path d="M4.8 20.5c.8-4 3.6-6.1 7.2-6.1s6.4 2.1 7.2 6.1"/>'}


def _chars(t):
    from html import escape
    return "".join(f'<i style="--i:{i}">{escape(c) if c != " " else "&nbsp;"}</i>' for i, c in enumerate(t))


# prvi kadar studija je pozadina u CSS-u (k.css, t.css), pa se učitava unapred: svaki uređaj samo svoj
POSTERS = (f'\n<link rel="preload" as="image" href="m/studio/t-loop.webp" media="{PHONE}" fetchpriority="high">'
           '\n<link rel="preload" as="image" href="m/studio/loop.webp" media="(min-width: 761px) and (min-aspect-ratio: 4/5)" fetchpriority="high">')


def studio(items):
    S = "m/studio/"
    hv, hits = [], []
    for k, slug, (x, y, w, h) in STATIONS:
        _, url, name, _, _ = CAT[slug]
        # natpis stanice: staklena kapsula, isti materijal kao dock. AI Video: TV je pri vrhu, pa "AI" levo i "Video" desno od njega
        lab = (f'<span class="hit__lab hit__lab--l"><b>{_chars("AI")}</b></span><span class="hit__lab hit__lab--r"><b>{_chars("Video")}</b></span>'
               if k == "ai" else f'<span class="hit__lab"><b>{_chars(name)}</b></span>')
        hits.append(f'<a class="hit hit--{k}" href="{url}/" data-k="{k}" tabindex="-1" aria-hidden="true" style="left:{x}%;top:{y}%;width:{w}%;height:{h}%;{_tel(k)}">{lab}<span class="hit__tl">{html.escape(name)}</span></a>')
    x, y, w, h = BOSKO
    hits.insert(3, f'<button type="button" class="hit hit--bosko" data-k="bosko" data-about tabindex="-1" aria-hidden="true" style="left:{x}%;top:{y}%;width:{w}%;height:{h}%;{_tel("bosko")}">'
                   f'<span class="hit__lab"><b>{_chars("Who am I?")}</b></span><span class="hit__tl">About me</span></button>')
    # hover u dva sloja: ng = animacija bez sjaja, gl = sjaj i svetla. "cam" je kamera na šinama iz Boškovog hovera,
    # zaseban sloj da se vrati na mesto čim miš ode sa Boška (k.js MOV); 3d2 i cam imaju guste ključne frejmove
    for k, f in (("brand", "brand"), ("ai", "ai"), ("uiux", "uiux"), ("motion", "motion"), ("3d", "3d2"), ("bosko", "bosko"), ("cam", "cam")):
        hv.append(f'<video class="ng" data-k="{k}" src="{S}ng-{f}.mp4" muted loop playsinline preload="none" aria-hidden="true"></video>')
    for k in ("brand", "3d", "ai", "bosko", "uiux", "motion"):
        hv.append(f'<video class="gl" data-k="{k}" src="{S}gl-{k}.mp4" muted loop playsinline preload="none" aria-hidden="true"></video>')
    order = ["motion", "uiux", "aivideo", "brending", "3d"]
    dock = "".join(f'<a href="{CAT[c][1]}/" data-k="{KEY[c]}">{_SVG(DOCK_IC[c])}<span>{CAT[c][2]}</span></a>' for c in order)
    body = f"""{CONTACT}
<header class="tb"><button type="button" class="tb__n" data-about><b>Boško Kosić</b><span>AI Creative Director</span></button><button type="button" class="bar__cta" popovertarget="contact">Contact</button></header>
<main class="studio" id="studio">
  <h1 class="vh">Boško Kosić — motion, UI/UX, AI video, branding and 3D</h1>
  <div class="stage">
    <video id="loop" muted loop playsinline autoplay preload="auto" aria-label="The studio: five screens, one for each kind of work"></video>
    <script>(function(l){{if(matchMedia("(prefers-reduced-motion: reduce)").matches)l.autoplay=false;window.kLoop=function(){{var d="t-loop.mp4",c=navigator.mediaCapabilities;if(!matchMedia("{PHONE}").matches)return Promise.resolve("loop.mp4");if(!c||!c.decodingInfo||Math.min(screen.width,screen.height)*devicePixelRatio<1150)return Promise.resolve(d);return c.decodingInfo({{type:"file",video:{{contentType:'video/mp4; codecs="avc1.640032"',width:1440,height:2560,bitrate:2500000,framerate:24}}}}).then(function(i){{return i.supported&&i.smooth&&i.powerEfficient?"t-loop-hd.mp4":d}},function(){{return d}})}};kLoop().then(function(f){{l.src="{S}"+f}})}})(document.getElementById("loop"))</script>
    <video id="intro" muted playsinline preload="none" aria-hidden="true"></video>
    {chr(10).join("    " + v for v in hv).strip()}
    {chr(10).join("    " + v for v in hits).strip()}
    <div id="scr" aria-hidden="true"><video id="fly" muted playsinline preload="none"></video><video id="cnt" muted loop playsinline preload="none"></video><video id="abl" muted loop playsinline preload="none"></video>{bgrid(S)}</div>
  </div>
  <p class="hint" aria-hidden="true">Tap a screen to open it</p>
  <nav class="dock" aria-label="Stations"><i class="dock__t" aria-hidden="true"></i>{dock}<button type="button" data-k="bosko" data-about>{_SVG(DOCK_IC["about"])}<span>About</span></button><button type="button" class="dock__ct" popovertarget="contact">{_SVG(_IC_MAIL)}<span>Contact</span></button></nav>
</main>
{ABOUT}"""
    (OUT / "index.html").write_text(page("Boško Kosić — Motion, UI/UX, AI Video, Branding & 3D",
                                             "Boško Kosić is a visual and motion designer. Walk into the studio to see films, live interfaces, AI video, brand systems and 3D characters.",
                                             body, 0, "is-studio", "studio", extra=POSTERS), encoding="utf-8")


MVLINE = {
    2: "Every designer has met this client. Few have watched him eat the logo.",
    3: "An eau de parfum built like a chord: the light on the glass tunes three notes as the bottle turns.",
    4: "An identity that exists for one minute: 139 pillars whose shadows spell the name once a year.",
}


def mmss(d):
    d = int(d)   # isto kao u k.js (Math.floor), da vodič i bioskop pokazuju isto trajanje
    return f"{d // 60}:{d % 60:02d}"


# Motion & Video: zakrivljen LED zid iz studija. Radovi su moduli zida, izabrani film izađe sa zida na glavni ekran
# (pravi fajl, nikad veći od originala). Ekran na početku nastavlja snimak sa kog je kamera sletela (Scout).
LED_ORDER = [2, 3, 4, 7, 200, 201, 132, 133, 134, 135]


def led_data(mine):
    mine.sort(key=lambda x: LED_ORDER.index(x["id"]) if x["id"] in LED_ORDER else 99)
    for x in mine:
        f = M / film(x["id"])
        if x["type"] == "video" and f.exists():
            x["dur"] = mmss(probe(str(f))[2])
        if x["id"] in MVLINE:
            x["line"] = MVLINE[x["id"]]


def led_page(S, mine):
    panels = "".join(f'<button type="button" class="led__p" data-n="{n}" style="--ar:{x["w"]}/{x["h"]}" aria-label="{html.escape(x["title"])}">'
                     f'<img src="../m/{x["card"]}" alt="" decoding="async"></button>' for n, x in enumerate(mine))
    x = mine[0]
    kick = " · ".join(v for v in (x["kind"], x.get("dur", "")) if v)
    return f"""<main class="cat cat--motion" data-cat="motion">
  <h1 class="cat__h led__h rise" style="--d:1">Motion &amp;&nbsp;Video</h1>
  <section class="led" aria-label="Works">
    <div class="led__glow" aria-hidden="true"><canvas width="48" height="27"></canvas></div>
    <div class="led__room"><div class="led__ring">{panels}</div></div>
    <figure class="cat__hero led__mon" data-f="h">
      <video class="led__scout" src="{S}c-motion.mp4" poster="{S}end-motion.webp" muted autoplay loop playsinline preload="auto" aria-hidden="true"></video>
      <div class="led__scr"><video class="mv__h" muted playsinline preload="none" aria-label="Now showing, without sound"></video><video class="mv__v" muted playsinline preload="none" aria-hidden="true"></video><img class="led__still" alt="" decoding="async"></div>
      <button type="button" class="led__open" aria-label="Watch with sound"></button>
    </figure>
  </section>
  <div class="led__info">
    <div class="led__meta rise" style="--d:3" aria-live="polite">
      <p class="led__k">{html.escape(kick)}</p>
      <h2 class="led__t">{html.escape(x["title"].split(" — ")[0])}</h2>
      <p class="led__line">{html.escape(x.get("line", ""))}</p>
    </div>
    <div class="led__acts rise" style="--d:4">
      <button type="button" class="mv__watch"><i aria-hidden="true"></i>Watch<span class="mv__ws">&nbsp;with sound</span></button>
      <div class="fmt" role="group" aria-label="Format"><button type="button" data-f="h" aria-pressed="true">16:9</button><button type="button" data-f="v" aria-pressed="false">9:16</button></div>
      <div class="led__nav"><button type="button" data-d="-1" aria-label="Previous work">←</button><button type="button" data-d="1" aria-label="Next work">→</button></div>
    </div>
  </div>
</main>"""


# UI/UX: interfejsi koji rade. Svaki proizvod je živ prototip na staklenom ekranu (iframe u svojoj
# pravoj veličini, samo umanjen), ostali proizvodi lebde iza njega. APSIS dobija i telefon pored ekrana.
UX = [
    dict(key="nocturne", t="NOCTURNE", kind="Night train booking · Desktop", glow="#F2B15E",
         line="A night train booked by the view. Drag through the night to see your window, then pick the cabin on the plan of the car and the hour of your morning.",
         tryit="Drag the line under the window, pick a cabin, set your wake-up.",
         live="../ui/nocturne/", poster="/media/ui/nocturne/poster.webp", phone=False, shots=[],
         links=[("Open full screen", "../ui/nocturne/", True)]),
    dict(key="apsis", t="APSIS", kind="Sportsbook · Web + mobile", glow="#FF5CB8",
         line="A live-betting app where the odds never move under your thumb, the risk is as loud as the win and the limits sit beside the money.",
         tryit="Tap two odds, set a stake, open Limits from the balance.",
         live="../ui/apsis/", poster="/media/ui/apsis/poster.webp", phone=True, q=True, shots=[29, 30, 31],
         links=[("Open full screen", "../ui/apsis/", True)]),
    dict(key="accord", t="ACCORD", kind="Web shop · Desktop", glow="#7E6CF0",
         line="A fragrance sold like a chord. Pick a note and the page retunes its light, its line and its colour.",
         tryit="Pick a note, turn the bottle, add to bag.",
         live="../ui/accord/", poster="/media/ui/accord/poster.webp", phone=False, shots=[],
         links=[("Open full screen", "../ui/accord/", True)]),
    dict(key="3f", t="3F Solutions", kind="Website · Live", glow="#2FC7B5",
         line="The company site for 3F Solutions: every area has one person who runs it, so a client gets one contact and one deadline.",
         tryit="Scroll the page.",
         live="", poster="../m/130-ux.webp", phone=False, shots=[], scroll=130,
         links=[("Visit the site", "https://trif.rs", True)]),
]


def ux_page(S, mine):
    ids = {x["id"]: n for n, x in enumerate(mine)}
    data = []
    for u in UX:
        d = {k: v for k, v in u.items() if k != "shots"}
        d["shots"] = [ids[i] for i in u["shots"] if i in ids]
        if u.get("scroll"):
            d["parts"] = next(x["scroll"] for x in mine if x["id"] == u["scroll"])
        data.append(d)
    panes = "".join(f'<button type="button" class="ux__p" data-n="{n}" style="--c:{u["glow"]}" aria-label="{html.escape(u["t"])}">'
                    f'<img src="{u["poster"]}" alt="" width="1440" height="900" decoding="async"></button>' for n, u in enumerate(UX))
    u = UX[0]
    return f"""<main class="cat cat--uiux" data-cat="uiux">
  <h1 class="cat__h led__h rise" style="--d:1">UI/UX</h1>
  <section class="ux" aria-label="Interfaces" style="--c:{u['glow']}">
    <div class="ux__glow" aria-hidden="true"></div>
    <div class="ux__room">
      <div class="ux__deck">{panes}</div>
      <figure class="cat__hero ux__scr">
        <video class="ux__intro" src="{S}c-uiux.mp4" poster="{S}end-uiux.webp" muted autoplay loop playsinline preload="auto" aria-hidden="true"></video>
        <div class="ux__live"><img class="ux__poster" alt="" decoding="async"></div>
      </figure>
      <figure class="ux__phone" aria-hidden="true"><div class="ux__pscr"></div></figure>
    </div>
  </section>
  <div class="led__info ux__info">
    <div class="led__meta rise" style="--d:3" aria-live="polite">
      <p class="led__k">{html.escape(u['kind'])}</p>
      <h2 class="led__t">{html.escape(u['t'])}</h2>
      <p class="led__line">{html.escape(u['line'])}</p>
      <p class="ux__try"><b>Try</b> <span>{html.escape(u['tryit'])}</span></p>
    </div>
    <div class="led__acts rise" style="--d:4">
      <div class="ux__links"></div>
      <div class="led__nav"><button type="button" data-d="-1" aria-label="Previous interface">←</button><button type="button" data-d="1" aria-label="Next interface">→</button></div>
    </div>
  </div>
  <script type="application/json" id="ux">{json.dumps(data, ensure_ascii=False)}</script>
</main>"""


# AI Video: „Signal“. Film je na ekranu, a ključni kadrovi njegove priče vise oko ekrana u mraku, na
# različitoj dubini. Kadar koji film upravo prikazuje se upali; klik na kadar vrti film na taj trenutak
# kroz šum signala. Drugi rad je drugi kanal. Bez alata i recepta (samo rezultat i priča).
AI = [
    dict(id=1, t="DEAD AIR", kind="AI film · Self-initiated · 0:48", glow="#FF3D2E", ar=2.39, crop=(1920, 804, 0, 138),
         line="A trailer for a film that doesn’t exist: eleven years without a signal, one operator on the last mast, and the night someone answers.",
         beats=[3, 7, 11, 14, 17, 20.5, 25, 31, 36, 40], start=2.1),   # start: film počinje sa 2 s crnog, ekran kreće od slike
    dict(id=8, t="Cassa Realty", kind="Reel 9:16 · Cassa Realty · 0:28", glow="#D9B06C", ar=9 / 16, crop=None,
         line="Of all the windows in the city, one is yours. The camera travels from window to window and lands on the night skyline, where the agency signs off.",
         beats=[0.6, 3.2, 5.6, 8.4, 11.2, 14.2, 17.4, 19.2, 22.4, 25.6]),
]


def ai_media():
    """Kadrovi priče iz samog filma (isečeni bez crnih traka) i šum signala iz njegovog prvog sekunda."""
    for a in AI:
        src = M / film(a["id"])
        for n, t in enumerate(a["beats"]):
            dst = M / f"ai{a['id']}-{n}.webp"
            if dst.exists():
                continue
            vf = (f"crop={a['crop'][0]}:{a['crop'][1]}:{a['crop'][2]}:{a['crop'][3]}," if a["crop"] else "") + \
                 ("scale=640:-2" if a["ar"] > 1 else "scale=360:-2")
            png = M / "_ai.png"
            sh(["ffmpeg", "-v", "error", "-y", "-ss", str(t), "-i", str(src), "-frames:v", "1", "-vf", vf, str(png)])
            Image.open(png).save(dst, "WEBP", quality=80, method=6)
            png.unlink()
    st = M / "ai-static.webp"
    if not st.exists():
        png = M / "_ai.png"
        sh(["ffmpeg", "-v", "error", "-y", "-ss", "1.4", "-i", str(M / "1.mp4"), "-frames:v", "1",
            "-vf", "crop=1920:804:0:138,scale=960:-2", str(png)])
        Image.open(png).convert("L").save(st, "WEBP", quality=70, method=6)
        png.unlink()


def ai_page(S, mine):
    ids = {x["id"]: n for n, x in enumerate(mine)}
    ai_media()
    data = [dict(a, w=ids[a["id"]], src=f"../m/{film(a['id'])}", poster=f"../m/{a['id']}-poster.webp") for a in AI if a["id"] in ids]
    a = AI[0]
    return f"""<main class="cat cat--ai" data-cat="aivideo">
  <h1 class="cat__h led__h rise" style="--d:1">AI Video</h1>
  <section class="sig" aria-label="Films" style="--c:{a['glow']}">
    <div class="sig__glow" aria-hidden="true"><canvas width="32" height="18"></canvas></div>
    <div class="sig__air" aria-label="Moments from the film"></div>
    <figure class="cat__hero sig__scr">
      <video class="sig__intro" src="{S}c-ai.mp4?v=2" poster="{S}end-ai.webp" muted autoplay loop playsinline preload="auto" aria-hidden="true"></video>
      <div class="sig__film"><video class="sig__v" muted playsinline preload="none" aria-label="Now showing"></video></div>
      <div class="sig__noise" aria-hidden="true"></div>
    </figure>
  </section>
  <div class="led__info sig__info">
    <div class="led__meta rise" style="--d:3" aria-live="polite">
      <p class="led__k">{html.escape(a['kind'])}</p>
      <h2 class="led__t">{html.escape(a['t'])}</h2>
      <p class="led__line">{html.escape(a['line'])}</p>
    </div>
    <div class="led__acts rise" style="--d:4">
      <button type="button" class="sig__snd" aria-pressed="false"><i aria-hidden="true"></i><span>Sound on</span></button>
      <button type="button" class="ux__a sig__full">Full screen <span aria-hidden="true">↗</span></button>
      <div class="led__nav"><button type="button" data-d="-1" aria-label="Previous film">←</button><button type="button" data-d="1" aria-label="Next film">→</button></div>
    </div>
  </div>
  <script type="application/json" id="sig">{json.dumps(data, ensure_ascii=False)}</script>
</main>"""



# 3D & CGI: „Postolje“. Model stoji na postolju pod reflektorom i posetilac ga vrti prevlačenjem
# (60 uglova, render iz originalnog modela). Ostali radovi čekaju u mraku iza; klik spusti trenutni
# kroz pod i podigne izabrani. Rad sa n=0 bio bi fotografija (ne vrti se); trenutno su svi modeli.
# f: ime fajlova na sajtu kad se model ponovo renderuje (keš posetioca drži stare uglove 7 dana)
TT_SRC = Path("D:/Desktop/Production Visuals/Privatno/Turntable_sajt")
TT = [
    dict(k="aebot", id=35, t="AEBOT", kind="Character · ITS · 2026", glow="#58C8FF", n=60,
         line="A friendly humanoid mascot for ITS, built to live on posters, screens and in motion. Glossy shell, yellow boots, a face that is all screen."),
    dict(k="zmaj", f="zmaj2", id=210, t="Crystal Dragon", kind="Game character · Self-initiated · 2026", glow="#A66BFF", n=60,
         line="A stubborn little dragon with a back full of amethyst crystals that glow from the inside, and violet eyes to match."),
    dict(k="bramble", id=211, t="Bramble", kind="Game character · Self-initiated · 2026", glow="#F29A3A", n=60,
         line="A slow, kind stone golem with a cap of moss and orange lichen, and a sapling growing out of his head. Two amber eyes glow under the brow."),
    dict(k="hound", id=212, t="Scrap Hound", kind="Game character · Self-initiated · 2026", glow="#FF4A3D", n=60,
         line="A four-legged robot dog welded together from a rusty bucket and spare plates. One red eye, and an exhaust pipe for a tail."),
    dict(k="quill", id=213, t="Quill", kind="Game character · Self-initiated · 2026", glow="#FF8FB4", n=60,
         line="An axolotl travelling merchant in a yellow raincoat, carrying a backpack of jars, rolled maps and a brass lantern."),
    dict(k="scout", id=40, t="Scout", kind="Game character · Self-initiated · 2026", glow="#FF7A2E", n=60,
         line="A battered scout robot from the same game: chipped orange paint and a backpack of spare parts. He also runs this studio."),
]


def tt_media():
    """Uglovi okretanja (webp) i mala slika za red iza; izvor su PNG renderi u TT_SRC/<k>/."""
    for p in TT:
        if not p["n"]:
            continue
        src = TT_SRC / p["k"]
        for i in range(p["n"]):
            dst = M / f"tt-{p.get('f', p['k'])}-{i:02d}.webp"
            if not dst.exists():
                Image.open(src / f"f_{i:03d}.png").save(dst, "WEBP", quality=84, method=6)
        th = M / f"tt-{p.get('f', p['k'])}-s.webp"
        if not th.exists():
            im = Image.open(src / "f_000.png")
            im.thumbnail((10000, 340), Image.LANCZOS)
            im.save(th, "WEBP", quality=82, method=6)


def tt_page(S, mine, slug):
    ids = {x["id"]: n for n, x in enumerate(mine)}
    if not HTML_ONLY:
        tt_media()
    data = []
    for p in TT:
        if p["id"] not in ids:
            continue
        d = dict(p, w=ids[p["id"]])
        if p["n"]:
            im = Image.open(M / f"tt-{p.get('f', p['k'])}-00.webp")
            d |= dict(fw=im.width, fh=im.height, thumb=f"../m/tt-{p.get('f', p['k'])}-s.webp", base=f"../m/tt-{p.get('f', p['k'])}-")
        else:
            x = mine[ids[p["id"]]]
            d |= dict(still=f"../m/{p['id']}-full.webp", fw=x["w"], fh=x["h"], thumb=f"../m/{x['card']}")
        data.append(d)
    a = data[0]
    return f"""<main class="cat cat--3d" data-cat="{slug}">
  <h1 class="cat__h led__h rise" style="--d:1">3D &amp;&nbsp;CGI</h1>
  <section class="tt" aria-label="Models" style="--c:{a['glow']}">
    <div class="tt__beam" aria-hidden="true"></div>
    <div class="tt__back"></div>
    <figure class="tt__stage" aria-label="{html.escape(a['t'])}. Drag to turn.">
      <div class="tt__lift"><canvas class="tt__cv"></canvas><img class="tt__still" alt="" decoding="async"></div>
    </figure>
    <div class="tt__pool" aria-hidden="true"></div>
  </section>
  <div class="led__info tt__info">
    <div class="led__meta rise" style="--d:3" aria-live="polite">
      <p class="led__k">{html.escape(a['kind'])}</p>
      <h2 class="led__t">{html.escape(a['t'])}</h2>
      <p class="led__line">{html.escape(a['line'])}</p>
    </div>
    <div class="led__acts rise" style="--d:4">
      <span class="tt__hint"><i aria-hidden="true"></i>Drag to turn</span>
      <button type="button" class="ux__a tt__full">See the renders <span aria-hidden="true">↗</span></button>
      <div class="led__nav"><button type="button" data-d="-1" aria-label="Previous model">←</button><button type="button" data-d="1" aria-label="Next model">→</button></div>
    </div>
  </div>
  <script type="application/json" id="tt">{json.dumps(data, ensure_ascii=False)}</script>
</main>"""


# naličja pločica na strani Brending: originalni znakovi (bajt-identični, iz brending_media), boja iz brend knjige
def _mk(href, g, inner, name, kind, tab=""):
    t = f' data-tab="{tab}"' if tab else ""
    cls = "mk bw__k mk--ballie" if "data-ballie" in inner else "mk bw__k"
    return (f'<a class="{cls}" href="{href}"{t} style="--g:{g}" tabindex="-1">{inner}'
            f'<span class="mk__n">{name}<small>{kind}</small></span></a>')


BR_MARK = [
    _mk("#nomad", "#005B87", '<img src="../m/b-logo-ns.svg" alt="Nomad.ski" width="567" height="727">', "Nomad.ski", "Identity"),
    _mk("#cassa", "#0C1627", '<img src="../m/b-logo-cr.svg" alt="Cassa Realty" width="512" height="616">', "Cassa Realty", "Identity"),
    _mk("#ballies", "#aaf7e3", '<span class="mk__ballie" data-ballie aria-hidden="true"></span>', "Ballies", "Characters"),
    _mk("#schools", "#E21E30", '<img src="../m/b-logo-its.png" alt="ITS" width="4035" height="1322">', "ITS", "Campaigns", "its"),
    _mk("#schools", "#2a2826", '<img src="../m/b-logo-fsu.svg" alt="FSU" width="979" height="365">', "FSU", "Campaigns", "fsu"),
    _mk("#schools", "#262B4D", '<img src="../m/b-logo-iths.png" alt="ITHS" width="900" height="374">', "ITHS", "Campaigns", "iths"),
]


def br_page(S, mine):
    """Brending: let iz studija se spusti na mrežu pločica, pločice se okrenu u šest znakova, ispod su svetovi."""
    svet = (Path(__file__).parent / "kostur_brending.html").read_text(encoding="utf-8")
    svet, dock = svet.split("<!-- /svetovi -->")
    return f"""<main class="br" id="main" data-cat="brending">
<div class="cat cat--brand">
  <h1 class="cat__h rise" style="--d:1">Branding</h1>
  <div class="cat__first">
    <figure class="cat__hero cat__hero--bw">{bgrid(S, flat=True, brand=True)}</figure>
    <div class="cat__aside">
      <p class="cat__line rise" style="--d:2">Marks, systems and campaigns that hold together across every surface.<b>Six brands, each in its own world</b></p>
      <p class="br-go rise" style="--d:3">Pick a brand, or scroll through all six.</p>
    </div>
  </div>
</div>
{svet.strip()}
</main>
{dock.strip()}"""


def category(slug, items):
    _, url, name, line, hero = CAT[slug]
    k = KEY[slug]
    mine = [x for x in items if x["cat"] == slug]
    mine.sort(key=lambda x: (x["id"] != hero, BRANDS.index(x["kind"]) if slug == "brending" and x["kind"] in BRANDS else 9))
    if k == "motion":
        led_data(mine)
    S = "../m/studio/"
    if CONTENT[k] == "video":  # isti snimak koji je bio na ekranu u studiju: prelaz ga samo uveća
        hm = f'<figure class="cat__hero"><video src="{S}c-{k}.mp4" poster="{S}end-{k}.webp" muted autoplay loop playsinline preload="auto" aria-hidden="true"></video></figure>'
    elif CONTENT[k] == "grid":  # ista mreža pločica kao na kraju preleta; pločice se okreću kroz primene brenda
        hm = f'<figure class="cat__hero cat__hero--bw">{bgrid(S, flat=True)}</figure>'
    else:
        hm = ""
    head = f'<h1 class="cat__h rise" style="--d:1">{name.replace(" & ", " &amp;&nbsp;")}</h1>'
    kinds = []
    for x in mine:
        if x["kind"] and x["kind"] not in kinds:
            kinds.append(x["kind"])
    chips = "".join(f'<button type="button" class="chip" aria-pressed="false" data-k="{html.escape(kk)}">{html.escape(kk)}</button>' for kk in kinds)
    cur = ' aria-current="page"'
    nav = "".join(f'<a href="../{c[1]}/"{cur if c[0] == slug else ""}>{c[2]}</a>' for c in CATS)
    cards = []
    for n, x in enumerate(mine):
        ar = "16/9" if x.get("scroll") else f'{x["w"]}/{x["h"]}'   # duga strana sajta: kartica je vrh strane, ne cela strana
        cards.append(f"""<button type="button" class="card rise" data-n="{n}" data-k="{html.escape(x['kind'])}" style="--ar:{ar};--cw:{x['w']}px;--d:{4 + min(n, 6)}">
  <span class="card__m"><img src="../m/{f"{x['id']}-hero.webp" if x.get('scroll') else x['card']}" alt="" loading="lazy" decoding="async"></span>
  <span class="card__cap"><b>{html.escape(x['title'])}</b><small>{html.escape(x['client'])}{' · <em>16:9 + 9:16</em>' if len(x.get('mv', {})) == 2 else ''}</small></span>{'<i class="card__play" aria-hidden="true"></i>' if x['type'] != 'img' else ''}
</button>""")
    data = json.dumps([{kk: v for kk, v in x.items() if kk != "cat"} | {"cat": x["cat"]} for x in mine], ensure_ascii=False)
    cats = json.dumps({c[0]: [c[1], c[2]] for c in CATS}, ensure_ascii=False)
    aside = f"""<div class="cat__aside">
      <p class="cat__line rise" style="--d:2">{line}<b>{len(mine)} works</b></p>
      <div class="chips rise" style="--d:3" role="group" aria-label="Filter"><button type="button" class="chip" aria-pressed="true" data-k="">All</button>{chips}</div>
    </div>"""
    bot = ""
    if k == "3d":  # Scout uleti posle udarca i ostane u desnoj koloni (providan snimak, senka prati stopala)
        bot = f"""
<div class="stage" id="bot" aria-hidden="true"><span class="gl"></span><span class="sh"></span>
  <video id="bs" src="{S}scout-in.webm" muted playsinline preload="auto"></video>
  <video id="bi" src="{S}scout-idle.webm" muted playsinline loop preload="auto"></video>
</div>
<div id="blk" aria-hidden="true"></div>
<script src="{S}scout.js" defer></script>"""
    main = led_page(S, mine) if k == "motion" else ux_page(S, mine) if k == "uiux" else ai_page(S, mine) if k == "ai" else tt_page(S, mine, slug) if k == "3d" else br_page(S, mine) if k == "brand" else f"""<main class="cat cat--{k}" data-cat="{slug}">
  {head}
  <div class="cat__first">
    {hm}
    {aside}
  </div>
  <section class="wall" aria-label="Works">
{chr(10).join(cards)}
  </section>
</main>"""
    body = f"""<header class="bar">
  <a class="bar__mark bar__back" href="../" data-back>← Studio</a>
  <nav class="bar__nav" aria-label="Categories">{nav}</nav>
  {CTA}
</header>
{CONTACT}
<div class="cat__bg" aria-hidden="true"></div>
{main}{bot}
<link rel="prefetch" href="{S}back-{k}.mp4">
<dialog class="sc" aria-label="Work">
  <div class="sc__stage"></div>
  <aside class="sc__side">
    <p class="sc__kick"></p>
    <h2 class="sc__t">{html.escape(name)}</h2>
    <dl class="sc__meta"></dl>
    <p class="sc__idea"></p>
    <div class="sc__tags"></div>
    <div class="sc__acts"></div>
  </aside>
  <button type="button" class="sc__x" data-x aria-label="Close">Close <kbd>Esc</kbd></button>
  <button type="button" class="sc__nav sc__prev" data-d="-1" aria-label="Previous work">←</button>
  <button type="button" class="sc__nav sc__next" data-d="1" aria-label="Next work">→</button>
</dialog>
<script type="application/json" id="works">{data}</script>
<script type="application/json" id="cats">{cats}</script>"""
    d = OUT / url
    d.mkdir(parents=True, exist_ok=True)
    ex = f'\n<link rel="stylesheet" href="b.css?v={_v("brending/b.css")}">\n<script src="b.js?v={_v("brending/b.js")}" defer></script>' if k == "brand" else ""
    (d / "index.html").write_text(page(f"{name} — Boško Kosić", f"{line} Selected {name} work by Boško Kosić, visual and motion designer.",
                                           body, 1, "is-cat is-brand" if k == "brand" else "is-cat", k, ex, path=f"/{url}/"), encoding="utf-8")


PV = Path("D:/Desktop/Production Visuals")
NS, CR = PV / "Nomad.ski", PV / "Cassa Realty"
DAYS = ["ITS ITHS FSU Dan ljudske solidarnosti 2026", "ITS ITHS FSU Dan ljudskih prava 2026",
        "ITS ITHS FSU Dan osoba sa invaliditetom 2026", "ITS ITHS FSU Dan volontera 2026",
        "ITS ITHS FSU NURDOR novogodisnji stand"]


def brending_media():
    """Brending ima ručno pisanu stranu (brending/): ovde samo mediji iz pravih radova, prefiks b-.
    Logotipi se kopiraju bajt-identični; slike se samo smanjuju; web video je x264."""
    import shutil
    logos = {  # originalni fajlovi, bez prerade
        "b-logo-ns.svg": NS / "01_Logo/NS_logo_paket/01_Logo_vertikalni/SVG/NS_logo_negativ.svg",
        "b-logo-cr.svg": CR / "03_Logo_paket/Cassa_Realty_logo/01_SVG_vektor_web/Cassa_Realty_vertikalni_negativ.svg",
        "b-logo-cr-h.svg": CR / "03_Logo_paket/Cassa_Realty_logo/01_SVG_vektor_web/Cassa_Realty_horizontalni_negativ.svg",
        "b-logo-its.png": PV / "ITS/ITS Imagine Cup 2027/_radni fajlovi/its_logo_neg.png",
        "b-logo-fsu.svg": PV / "FSU/FSU Balkan Edu Expo 2026/_radni fajlovi/logo/FSU-negativ.svg",
    }
    for d, s in logos.items():
        if not (M / d).exists():
            shutil.copyfile(s, M / d)
    if not (M / "b-logo-iths.png").exists():  # zvanični beli PNG je 9547 px: samo umanjen, alfa ostaje
        im = Image.open(PV / "ITHS/ITHS PixelFrost 2026 serija/_radni fajlovi/ITHS_novi_logo_beli.png")
        im.thumbnail((900, 900), Image.LANCZOS)
        im.save(M / "b-logo-iths.png", optimize=True)
    imgs = {
        "b-ns-kapa": (NS / "05_Mockupi/v2_sistem/NS_mokap_kapa_v2.png", 1400),
        "b-ns-pas": (NS / "05_Mockupi/v2_sistem/NS_mokap_pas_v2.png", 1400),
        "b-ns-putokaz": (NS / "05_Mockupi/v2_sistem/NS_mokap_putokaz_v2.png", 1400),
        **{f"b-ns-pf-{k}": (NS / f"01_Logo/NS_logo_paket/06_Web_i_mreze/NS_profilna_{k}_1080.png", 1080) for k in ("sneg", "petrolej", "noc")},
        **{f"b-ns-ig{n}": (p, 1080) for n, p in enumerate(sorted((NS / "08_Instagram/Mozaik_3").glob("Post_*/DM.png")), 1)},
        **{f"b-cr-{k}": (CR / f"_radni fajlovi/mockupi/{k}_R2.jpg", 1800) for k in ("bilbord", "citylight", "ulica", "telefon", "casopis", "ram", "stanica")},
        "b-cr-dan": (CR / "_radni fajlovi/mockupi/dizajn/plakat_dan_R2.png", 1600),
        "b-cr-noc": (CR / "_radni fajlovi/mockupi/dizajn/plakat_noc_R2.png", 1600),
        **{f"b-iths-pf{n}": (p, 1080) for n, p in enumerate(sorted((PV / "ITHS/ITHS PixelFrost 2026 serija").glob("Post 0*/DM.jpg")), 1)},
        "b-iths-sapa": (PV / "ITHS/ITHS Sapa/ITHS_Sapa_1080x1080.png", 1080),
        **{f"b-day{n}-{s.lower()}": (PV / d / s / "DM.png", 1080) for n, d in enumerate(DAYS, 1) for s in ("ITS", "ITHS", "FSU")},
    }
    sizes = {}
    for d, (s, mx) in imgs.items():
        sizes[d] = webp(s, M / f"{d}.webp", mx, mx)
    vids = {  # ime: izvor, širina, scrub (svaki frejm ključni da skrol ide glatko)
        "b-ns-intro": (NS / "01_Logo/Koncepti runda 13/V3e_Obod/NS13_V3e_intro_v2_16x9.mp4", 1280, True),
        "b-ns-znak": (NS / "07_Kampanja/Unreal_putokaz/NomadSki_9x16_v3.mp4", 720, False),
    }
    for d, (s, w, scrub) in vids.items():
        out = M / f"{d}.mp4"
        if not out.exists():
            g = ["-g", "1", "-crf", "27"] if scrub else ["-crf", "25", "-preset", "slow"]
            sh(["ffmpeg", "-y", "-v", "error", "-i", str(s), "-vf", f"scale={w}:-2", "-c:v", "libx264", *g,
                "-pix_fmt", "yuv420p", "-an", "-movflags", "+faststart", str(out)])
        po = M / f"{d}.webp"
        if not po.exists():
            _, _, dur = probe(str(s))
            sh(["ffmpeg", "-y", "-v", "error", "-ss", f"{dur * (0.88 if scrub else 0.6):.2f}", "-i", str(s), "-frames:v", "1",
                "-vf", f"scale={w}:-2", "-c:v", "libwebp", "-q:v", "82", str(po)])
    print(f"  brending: {len(imgs)} slika, {len(vids)} videa, {len(logos) + 1} logotipa")
    return sizes


def main():
    M.mkdir(parents=True, exist_ok=True)
    items = build_items()
    if not HTML_ONLY:
        motion_media()
        brending_media()
    studio(items)
    for c in CATS:
        category(c[0], items)
    print(f"OK: {len(items)} radova, {sum(f.stat().st_size for f in M.iterdir()) / 1e6:.1f} MB medija")


if __name__ == "__main__":
    main()
