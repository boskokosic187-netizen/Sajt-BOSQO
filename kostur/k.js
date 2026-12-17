// Kostur redizajna 2027: studio -> kategorija -> showcase.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- studio ---------- */
if (document.body.classList.contains("is-studio")) {
  for (const a of $$(".st")) {
    const v = $("video", a);
    const on = () => { if (v && !reduce) { v.preload = "auto"; v.play().catch(() => {}); } };
    const off = () => v && v.pause();
    a.addEventListener("pointerenter", on); a.addEventListener("focus", on);
    a.addEventListener("pointerleave", off); a.addEventListener("blur", off);
    // ekran stanice se u prelazu pretapa u hero strane kategorije
    a.addEventListener("click", () => { $(".st__scr", a).style.viewTransitionName = "screen"; });
  }
  // povratak iz kategorije: hero se vraća u ekran stanice iz koje je došao
  addEventListener("pagereveal", (e) => {
    const from = e.viewTransition && window.navigation?.activation?.from?.url;
    if (!from) return;
    const seg = new URL(from).pathname.split("/").filter(Boolean).pop();
    const a = $$(".st").find((x) => x.getAttribute("href") === seg + "/");
    if (!a) return;
    const s = $(".st__scr", a);
    s.style.viewTransitionName = "screen";
    e.viewTransition.ready.catch(() => {});
    e.viewTransition.finished.catch(() => {}).finally(() => (s.style.viewTransitionName = ""));
  });
  addEventListener("pageshow", () => $$(".st__scr").forEach((s) => (s.style.viewTransitionName = "")));
}

/* ---------- kategorija ---------- */
if (document.body.classList.contains("is-cat")) {
  const W = JSON.parse($("#works").textContent);
  const C = JSON.parse($("#cats").textContent);
  const dlg = $(".sc");
  const cards = $$(".card");
  let list = W.map((_, i) => i), cur = 0;

  // filteri
  for (const b of $$(".chip")) b.addEventListener("click", () => {
    $$(".chip").forEach((x) => x.setAttribute("aria-pressed", x === b));
    const k = b.dataset.k;
    cards.forEach((c) => (c.hidden = !!k && c.dataset.k !== k));
    list = cards.filter((c) => !c.hidden).map((c) => +c.dataset.n);
  });

  // kratak loop na hover, učitava se tek tada
  for (const c of cards) {
    const w = W[c.dataset.n];
    c.addEventListener("click", () => open(+c.dataset.n));
    if (w.type !== "video" || reduce) continue;
    let v;
    c.addEventListener("pointerenter", () => {
      if (!v) {
        v = Object.assign(document.createElement("video"), { muted: true, loop: true, playsInline: true, src: `../m/${w.id}-loop.mp4`, className: "card__v" });
        v.addEventListener("playing", () => c.classList.add("is-on"));
        $(".card__m", c).append(v);
      }
      v.play().catch(() => {});
    });
    c.addEventListener("pointerleave", () => { if (v) { v.pause(); c.classList.remove("is-on"); } });
  }
  $(".cat__hero").addEventListener("click", () => open(0));

  const ratio = (w, h) => {
    const r = w / h, known = [[16 / 9, "16:9"], [9 / 16, "9:16"], [1, "1:1"], [4 / 5, "4:5"], [1200 / 630, "1.91:1"], [570 / 390, "Mail"], [16 / 10, "16:10"]];
    const best = known.reduce((a, b) => (Math.abs(b[0] - r) < Math.abs(a[0] - r) ? b : a));
    return Math.abs(best[0] - r) < 0.03 ? best[1] : `${w}×${h}`;
  };

  function scrub(v, st) {
    st.classList.add("is-scrub");
    st.insertAdjacentHTML("beforeend", '<span class="sc__hint">Drag to rotate</span>');
    let x0 = null, t0 = 0;
    v.addEventListener("loadedmetadata", () => v.pause());
    st.addEventListener("pointerdown", (e) => { x0 = e.clientX; t0 = v.currentTime; st.setPointerCapture(e.pointerId); v.pause(); });
    st.addEventListener("pointermove", (e) => {
      if (x0 == null || !v.duration) return;
      let t = (t0 + ((e.clientX - x0) / st.clientWidth) * v.duration * 1.5) % v.duration;
      v.currentTime = t < 0 ? t + v.duration : t;
    });
    const up = () => (x0 = null);
    st.addEventListener("pointerup", up); st.addEventListener("pointercancel", up);
  }

  function render() {
    const w = W[cur];
    const st = Object.assign(document.createElement("div"), { className: "sc__stage" });
    $(".sc__stage", dlg).replaceWith(st);
    let m;
    if (w.type === "yt") {
      m = Object.assign(document.createElement("iframe"), { src: `https://www.youtube-nocookie.com/embed/${w.yt}?autoplay=1&rel=0`, title: w.title, allow: "autoplay; fullscreen; picture-in-picture", allowFullscreen: true });
    } else if (w.type === "video") {
      m = Object.assign(document.createElement("video"), { src: `../m/${w.id}.mp4`, poster: `../m/${w.card}`, playsInline: true });
      if (w.scrub) { m.muted = true; m.preload = "auto"; scrub(m, st); }
      else { m.controls = true; m.autoplay = true; }
    } else if (w.scroll) {
      m = document.createElement("div");
      m.className = "sc__site";
      m.innerHTML = `<span class="sc__chrome" aria-hidden="true"><i></i><i></i><i></i></span><div class="sc__scroll" tabindex="0" aria-label="Scroll the site">${Array.from({ length: w.scroll }, (_, k) => `<img src="../m/${w.id}-s${k}.webp" alt="${k ? "" : esc(w.title)}"${k > 1 ? ' loading="lazy"' : ""}>`).join("")}</div>`;
    } else {
      m = Object.assign(document.createElement("img"), { src: `../m/${w.id}-full.webp`, alt: w.title });
    }
    m.classList.add("sc__m");
    m.style.setProperty("--ar", `${w.w}/${w.h}`);
    if (w.scroll) m.classList.remove("sc__m");
    st.prepend(m);

    $(".sc__kick", dlg).textContent = `${w.client} · ${w.year}`;
    $(".sc__t", dlg).textContent = w.title;
    const meta = [["Role", w.role], ["Type", w.kind], ["Tools", w.tools], ["Format", w.type === "yt" ? "16:9" : ratio(w.w, w.h)]];
    $(".sc__meta", dlg).innerHTML = meta.filter((x) => x[1]).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join("");
    $(".sc__idea", dlg).textContent = w.idea || "";
    $(".sc__tags", dlg).innerHTML = w.also.length ? "Also in " + w.also.map((c) => `<a href="../${C[c][0]}/">${esc(C[c][1])}</a>`).join("") : "";
    const pos = list.indexOf(cur);
    $(".sc__acts", dlg).innerHTML =
      (w.case ? `<a href="${esc(w.case)}">Full case →</a>` : "") +
      (w.link ? `<a href="${esc(w.link)}" target="_blank" rel="noopener">Open site ↗</a>` : "") +
      `<span class="sc__count">${String(pos + 1).padStart(2, "0")} / ${String(list.length).padStart(2, "0")}</span>`;
  }

  function open(n) {
    cur = n;
    if (!list.includes(n)) { list = W.map((_, i) => i); $$(".chip")[0].click(); }
    render();
    if (!dlg.open) dlg.showModal();
    history.replaceState(null, "", "#" + W[n].id);
  }
  function step(d) {
    const p = list.indexOf(cur);
    cur = list[(p + d + list.length) % list.length];
    render();
    history.replaceState(null, "", "#" + W[cur].id);
  }
  $$(".sc__nav", dlg).forEach((b) => b.addEventListener("click", () => step(+b.dataset.d)));
  $("[data-x]", dlg).addEventListener("click", () => dlg.close());
  dlg.addEventListener("keydown", (e) => {
    if (e.target.closest(".sc__scroll")) return;
    if (e.key === "ArrowRight") step(1);
    if (e.key === "ArrowLeft") step(-1);
  });
  dlg.addEventListener("close", () => {
    $(".sc__stage", dlg).replaceChildren();
    history.replaceState(null, "", location.pathname);
  });

  // direktan link na rad: /motion/#2
  const h = +location.hash.slice(1);
  const at = W.findIndex((w) => w.id === h);
  if (location.hash && at > -1) open(at);
}
