"""Build dist/: the public site and nothing else, byte for byte as it is in the repo.

The server publishes dist/ (CI pushes it to the `live` branch), so a working file
(PLAN-REDIZAJN.md, the old site, tools/, content drafts, a build manifest that carries
paths from this PC) can't go public by accident: a file ships only when git tracks it
AND it sits in one of the public places below. Nothing is minified or rewritten.

python -I tools/build_dist.py      ->  dist/ and a short report
Exit 1 when a public page points at a file that isn't in dist/ (CI then deploys nothing).
"""
import html.parser
import os
import re
import shutil
import stat
import subprocess
import sys
import urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")
SITE = "https://bosko.trif.rs/"

# the public site (tracked files only): the studio and its five category pages, their media (m/),
# the shared fonts/CV/prototype media (media/), the live prototypes (ui/) and the redirects that
# take old addresses (work/, projects/*/live/, ui/<old>/) to the new pages
PUBLIC_FILES = {"index.html", "404.html", "favicon.ico", "apple-touch-icon.png", "robots.txt", "sitemap.xml", "k.css", "t.css", "k.js"}
PUBLIC_DIRS = ("m/", "media/", "motion/", "uiux/", "ai-video/", "brending/", "3d/", "ui/", "work/", "projects/")
# inside a public place but only used to build the site (media/manifest.json holds source paths from this PC)
BUILD_ONLY = {"media/manifest.json", "media/cases/manifest.json"}
# places no public file may point to
PRIVATE = ("content/", "tools/", "_freepik/", "_izvori/", "_sortiranje/", "PLAN-REDIZAJN.md")
TEXT = (".html", ".css", ".js", ".mjs", ".json", ".txt", ".xml", ".svg")
ASSET = r"webp|avif|jpe?g|png|svg|gif|ico|mp4|webm|m4a|mp3|json|bin|js|mjs|css|woff2?|html|pdf|txt"


def tracked():
    out = subprocess.run(["git", "-C", ROOT, "ls-files", "-z"], capture_output=True, check=True).stdout
    return [p for p in out.decode("utf-8").split("\0") if p]


def public(p):
    if p in BUILD_ONLY or any(s.startswith(".") or s == "__pycache__" for s in p.split("/")):
        return False
    return p in PUBLIC_FILES or p.startswith(PUBLIC_DIRS)


def wipe(path):
    def retry(fn, p, _):
        os.chmod(p, stat.S_IWRITE)
        fn(p)
    if os.path.isdir(path):
        shutil.rmtree(path, onerror=retry)


class Page(html.parser.HTMLParser):
    """Every local reference in one HTML page: attributes, srcsets, inline styles."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.refs, self.css, self.noindex, self._style = [], [], False, False

    def handle_starttag(self, tag, attrs):
        a = {k: v for k, v in attrs if v is not None}
        if tag == "meta" and a.get("name", "").lower() == "robots" and "noindex" in a.get("content", "").lower():
            self.noindex = True
        for k, v in a.items():
            if k in ("srcset", "imagesrcset"):
                if not v.startswith("data:"):
                    self.refs += [part.split()[0] for part in v.split(",") if part.strip()]
            elif k in ("src", "href", "poster", "data", "action"):
                self.refs.append(v)
            elif k == "content" and v.startswith(SITE):
                self.refs.append(v)
            elif k == "style":
                self.css.append(v)
            elif k.startswith("data-") and re.fullmatch(r"[\w./-]+\.(%s)" % ASSET, v):
                self.refs.append(v)
        self._style = tag == "style"

    def handle_endtag(self, tag):
        if tag == "style":
            self._style = False

    def handle_data(self, data):
        if self._style:
            self.css.append(data)


def resolve(base_dir, ref):
    """dist-relative path a reference lands on, or None when it leaves the site."""
    ref = (ref or "").strip()
    if not ref or ref.startswith(("#", "mailto:", "tel:", "data:", "javascript:", "blob:", "{", "$")):
        return None
    if ref.startswith(SITE):
        ref = ref[len(SITE) - 1:]
    elif ref.startswith("//") or re.match(r"[a-z][a-z0-9+.-]*:", ref, re.I):
        return None
    path = urllib.parse.unquote(ref.split("#")[0].split("?")[0])
    if not path:
        return None
    rel = path.lstrip("/") if path.startswith("/") else os.path.join(base_dir, path)
    rel = os.path.normpath(rel).replace("\\", "/") if rel else "."
    if rel == "." or path.endswith("/"):
        rel = "index.html" if rel == "." else rel + "/index.html"
    return rel


def exists(rel):
    full = os.path.join(DIST, rel)
    return os.path.isfile(full) or os.path.isfile(os.path.join(full, "index.html"))


def check(ship):
    errors, warnings, pages = [], [], {}
    # a quoted url is read whole, so a data: URI with quotes or url(#id) inside it stays one value;
    # an @supports condition only asks the browser a question, it fetches nothing
    css_url = re.compile(r"""url\(\s*(?:"([^"]*)"|'([^']*)'|([^'"\s)][^\s)]*))\s*\)|@import\s+(?:"([^"]*)"|'([^']*)')""")

    def css_refs(text):
        text = re.sub(r"@supports[^{]*", "", text)
        return [next(g for g in m.groups() if g is not None) for m in css_url.finditer(text)]
    js_lit = re.compile(r"""(['"`])((?:\.\.?/)*(?:m|media|work|ui|projects)/[^'"`\s$]+?\.(?:%s))\1""" % ASSET)
    own = re.compile(re.escape(SITE) + r"""[^\s'"`<>)\\]*""")

    def need(src, ref, base):
        rel = resolve(base, ref)
        if rel is None:
            return
        if rel.startswith("../"):
            errors.append(f"{src}: {ref}  (points outside the site)")
        elif rel.startswith(PRIVATE):
            errors.append(f"{src}: {ref}  (points at a private place)")
        elif not exists(rel):
            errors.append(f"{src}: {ref}  (not in dist/)")

    for p in ship:
        if not p.endswith(TEXT):
            continue
        base = os.path.dirname(p)
        with open(os.path.join(DIST, p), encoding="utf-8", errors="replace") as f:
            text = f.read()
        for url in own.findall(text):
            need(p, url, base)
        if p.endswith(".html"):
            page = Page()
            page.feed(text)
            pages[p] = page
            for ref in page.refs:
                need(p, ref, base)
            for block in page.css:
                for ref in css_refs(block):
                    need(p, ref, base)
        elif p.endswith(".css"):
            for ref in css_refs(text):
                need(p, ref, base)
        elif p.endswith((".js", ".mjs")):
            # a script's paths are relative to the page that runs it: accept the root, its own
            # folder or any page folder; built paths (folder + slug) are left to the browser check
            bases = {"", base} | {os.path.dirname(q) for q in ship if q.endswith(".html")}
            for m in js_lit.finditer(text):
                lit = m.group(2)
                if not any((r := resolve(b, lit)) and not r.startswith("../") and exists(r) for b in bases):
                    line = text.count("\n", 0, m.start()) + 1
                    warnings.append(f"{p}:{line}: {lit} (not found from any page)")

    # the sitemap lists real, indexable pages; robots.txt points at it and names nothing secret
    with open(os.path.join(DIST, "sitemap.xml"), encoding="utf-8") as f:
        locs = re.findall(r"<loc>([^<]+)</loc>", f.read())
    listed = set()
    for loc in locs:
        rel = resolve("", loc)
        listed.add(rel)
        if not rel or not exists(rel):
            errors.append(f"sitemap.xml: {loc}  (no such page)")
        elif pages.get(rel) and pages[rel].noindex:
            errors.append(f"sitemap.xml: {loc}  (the page says noindex)")
    with open(os.path.join(DIST, "robots.txt"), encoding="utf-8") as f:
        robots = f.read()
    if SITE + "sitemap.xml" not in robots:
        errors.append("robots.txt: no Sitemap line")
    if "ponuda" in robots:
        errors.append("robots.txt: names /ponuda/ (that would advertise a private offer)")
    unlisted = sorted(p for p, pg in pages.items() if not pg.noindex and p not in listed and p != "404.html")
    return errors, warnings, unlisted


def mb(n):
    return f"{n / 1048576:.1f} MB"


def main():
    files = tracked()
    ship = [p for p in files if public(p)]
    left = [p for p in files if not public(p)]
    missing = [p for p in ship if not os.path.isfile(os.path.join(ROOT, p))]
    ship = [p for p in ship if p not in missing]

    wipe(DIST)
    size = 0
    for p in ship:
        dst = os.path.join(DIST, p)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copyfile(os.path.join(ROOT, p), dst)
        size += os.path.getsize(dst)

    errors, warnings, unlisted = check(ship)

    print(f"dist/: {len(ship)} files, {mb(size)}")
    groups = {}
    for p in left:
        top = p if p in BUILD_ONLY else p.split("/")[0] + ("/" if "/" in p else "")
        n, b = groups.get(top, (0, 0))
        groups[top] = (n + 1, b + (os.path.getsize(os.path.join(ROOT, p)) if os.path.isfile(os.path.join(ROOT, p)) else 0))
    print(f"left out ({len(left)} tracked files that are not public):")
    for top, (n, b) in sorted(groups.items(), key=lambda kv: -kv[1][1]):
        print(f"  {top:<28} {n:>4} files  {mb(b):>9}")
    for p in missing:
        print(f"  (tracked but missing on disk: {p})")
    if unlisted:
        print(f"indexable pages not in sitemap.xml ({len(unlisted)}): " + ", ".join(unlisted))
    for w in warnings:
        print("warning: " + w)
    if errors:
        print(f"\n{len(errors)} broken link(s):")
        for e in errors:
            print("  " + e)
        sys.exit(1)
    print("local links: all found")


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    main()
