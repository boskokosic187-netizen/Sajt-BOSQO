// Kostur redizajna 2027: studio -> kategorija -> showcase.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const ROOT = document.documentElement;
// pagereveal je možda već prošao dok se skripta učitavala (glava ga hvata u window.__rev)
const revealed = new Promise((r) => (window.__rev ? r(window.__rev) : addEventListener("pagereveal", r, { once: true })));
const ready = (v, max = 4000) => (v.readyState >= 3 ? Promise.resolve() : Promise.race([new Promise((r) => v.addEventListener("canplay", r, { once: true })), wait(max)]));
const S = document.body.classList.contains("is-studio") ? "m/studio/" : "../m/studio/";
// Brending: šta svaka pločica zida prikazuje redom i kojim redom se okreću (isto kao hover u studiju)
const BW_SEQ = [["b_1_kutija", "b_13_igra"], ["b_2_majica", "b_7_kacket", "b_12_torba"], ["b_3_pin", "b_10_ikona"],
  ["b_4_poster", "b_9_skejt"], ["b_5_post", "b_11_nalepnice"], ["b_6_figura", "b_8_solja"]];
const BW_ORDER = [0, 4, 1, 2, 5, 3, 1, 0, 4, 2, 5, 3, 1];

/* ---------- studio ---------- */
if (document.body.classList.contains("is-studio")) {
  const studio = $("#studio"), loop = $("#loop"), scr = $("#scr"), fly = $("#fly"), cnt = $("#cnt"), bw = $(".bw", scr);
  const CNT = { motion: 1, ai: 1, uiux: 1 };          // stanice čiji se snimak nastavlja na strani kategorije
  const T_END = 2;                                       // gde prelet ostavlja snimak na ekranu
  const small = () => matchMedia("(max-width: 760px), (max-aspect-ratio: 4/5)").matches;
  // hover u dva sloja: ng = animacija bez sjaja, gl = sjaj i svetla
  const ng = Object.fromEntries($$(".ng").map((v) => [v.dataset.k, v]));
  const gl = Object.fromEntries($$(".gl").map((v) => [v.dataset.k, v]));
  const ui = (k) => $$(`.hit[data-k="${k}"], .dock [data-k="${k}"]`);
  let busy = false, hot = null, armed = null;
  if (reduce) loop.pause();

  // snimci za klik se učitavaju već na hover, da prelet krene bez čekanja
  function arm(k) {
    if (k === "bosko" || armed === k) return;
    armed = k;
    fly.preload = "auto"; fly.src = `${S}fly-${k}.mp4`;
    if (CNT[k]) { cnt.preload = "auto"; cnt.src = `${S}c-${k}.mp4`; } else cnt.removeAttribute("src");
  }
  // sloj se gasi pretapanjem; pauza tek kad se pretapanje završi
  const off = (v, ms) => { v.classList.remove("on"); setTimeout(() => v.classList.contains("on") || v.pause(), ms); };
  // Bosko hover: kamera na šinama prođe kroz oblasti drugih stanica; dok se ne vrati, animacija druge stanice čeka
  // (bila bi dupla kamera), a njen sjaj se pali odmah
  const CAM = "bosko";
  let cam = false;
  for (const [j, v] of Object.entries(ng)) v.addEventListener("ended", () => {
    off(v, 300);
    if (j !== CAM) return;
    cam = false;
    if (hot && hot !== CAM && !busy && !reduce && !small()) start(hot, true);
  });
  // Sjaj (8 s, UE Scripts/tools/hold_glow.py): 0-4 s svetlosna predstava koja se na kraju ne gasi, 4-8 s okviri i svetla
  // stalno upaljeni, u istom tajmingu kao animacija. Krug 4-8 s se vrti dok je miš na stanici.
  const HOLD = 4;
  for (const g of Object.values(gl)) g.addEventListener("ended", () => {
    if (!g.classList.contains("on")) return;
    g.currentTime = HOLD;
    g.play().catch(() => {});
  });
  function glow(k, t) {
    const g = gl[k];
    g.loop = false; g.preload = "auto"; g.currentTime = t;
    g.play().then(() => (hot === k && !busy ? g.classList.add("on") : g.pause())).catch(() => {});
  }
  // Odlazak sa stanice (i prelazak na drugu): sjaj i svetla se gase odmah, a pokrenuta animacija uvek
  // dovrši krug (kraj snimka = isti kadar kao petlja). now: prelet i About gase sve odmah.
  function heat(k, now = false) {
    if (hot === k && !now) return;
    if (hot) ui(hot).forEach((e) => e.classList.remove("is-hot"));
    for (const [j, v] of Object.entries(gl)) if (j !== k && !v.paused) off(v, 150);
    for (const [j, v] of Object.entries(ng)) {
      if (j === k || v.paused) continue;
      if (now) { off(v, 300); if (j === CAM) cam = false; }
      else v.loop = false;
    }
    hot = k;
    if (!k || busy) return;
    ui(k).forEach((e) => e.classList.add("is-hot"));
    if (reduce || small()) return;
    if (cam && k !== CAM) { glow(k, HOLD); return; }     // kamera se još vraća: sjaj odmah, animacija na "ended"
    start(k);
  }
  // held: sjaj već gori (čekalo se na kameru), animacija kreće od početka, sjaj samo uskladi tajming
  function start(k, held = false) {
    const a = ng[k];
    if (k === CAM) cam = true;
    a.loop = true;
    if (a.classList.contains("on") && !a.paused) { glow(k, HOLD + a.currentTime); return; }   // vratio se dok animacija dovršava: nastavi, sjaj odmah pun
    a.preload = "auto"; a.currentTime = 0;                 // animacija uvek od početka (pretapanje sakrije razliku sa petljom)
    a.play().then(() => (busy ? a.pause() : a.classList.add("on"))).catch(() => {});
    glow(k, held ? HOLD : 0);
  }
  for (const el of $$(".hit, .dock [data-k]")) {
    const k = el.dataset.k;
    el.addEventListener("pointerenter", () => { heat(k); arm(k); });
    el.addEventListener("pointerleave", () => heat(null));
    el.addEventListener("focus", () => { heat(k); arm(k); });
    el.addEventListener("blur", () => heat(null));
    if (el.matches("a")) el.addEventListener("click", (e) => go(e, k, el.href));
  }
  // About: kamera stoji, dva ekrana uđu sa strane; zatvaranje je isti pokret unazad
  const ab = $("#about");
  const twoFrames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  async function openAbout() {
    if (busy || ab.open) return;
    heat(null, true);
    ROOT.classList.add("ab-open");
    ab.classList.remove("out");
    ab.showModal();
    await twoFrames();
    ab.classList.add("in");
  }
  function shut() {
    ab.classList.remove("in", "out");
    ROOT.classList.remove("ab-open");
    if (ab.open) ab.close();
  }
  async function closeAbout() {
    if (!ab.open || ab.classList.contains("out")) return;
    ab.classList.remove("in");
    ab.classList.add("out");
    await wait(reduce ? 220 : 620);
    shut();
  }
  for (const b of $$("[data-about]")) b.addEventListener("click", openAbout);
  $("[data-close]", ab).addEventListener("click", closeAbout);
  ab.addEventListener("cancel", (e) => { e.preventDefault(); closeAbout(); });          // Esc
  ab.addEventListener("click", (e) => { if (!e.target.closest(".ab__scr")) closeAbout(); });   // klik pored ekrana
  ab.addEventListener("close", () => { ab.classList.remove("in", "out"); ROOT.classList.remove("ab-open"); });
  if (location.hash === "#about") openAbout();

  // kad je studio miran, hover snimci se učitaju unapred
  loop.addEventListener("playing", () => (window.requestIdleCallback || setTimeout)(() => [...Object.values(ng), ...Object.values(gl)].forEach((v) => (v.preload = "auto")), { timeout: 3000 }), { once: true });

  async function go(e, k, url) {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || reduce || small() || !("onpagereveal" in window)) return;
    e.preventDefault();
    if (busy) return;
    busy = true;
    arm(k); heat(null, true);
    const pre = k === "brand" ? Promise.all($$("img[src]", bw).map((i) => { const im = new Image(); im.src = i.src; return im.decode().catch(() => {}); })) : null;   // pločice spremne pre kraja preleta
    studio.classList.add("go");                           // natpisi i dock nestanu
    await Promise.all([ready(fly), wait(200)]);
    if (CNT[k]) cnt.currentTime = T_END;
    fly.currentTime = 0;
    scr.style.backgroundImage = "";
    scr.classList.add("on");
    try { await fly.play(); } catch { location.href = url; return; }
    await new Promise((r) => fly.addEventListener("ended", r, { once: true }));   // kamera uleti u ekran
    scr.style.backgroundImage = `url(${S}end-${k}.webp)`;
    if (k === "3d") {                                     // udarac: kraj je crn, strana se otvara iz crnog
      sessionStorage.setItem("k_in", JSON.stringify({ k, punch: 1 }));
      location.href = url;
      return;
    }
    if (CNT[k]) { cnt.play().catch(() => {}); cnt.classList.add("on"); }
    if (k === "brand") {                                  // studio oko pločica se ugasi, pločice se poravnaju u mrežu
      await Promise.race([pre, wait(500)]);
      bw.classList.add("on", "flat");
      await wait(460);
    }
    scr.style.viewTransitionName = "screen";              // ekran se pretapa u hero strane
    const save = () => sessionStorage.setItem("k_in", JSON.stringify({ k, t: CNT[k] ? cnt.currentTime : T_END }));
    save();
    addEventListener("pageswap", save, { once: true });
    location.href = url;
  }

  // povratak iz kategorije: hero se vrati u ekran, pa kamera izleti nazad u studio
  if (ROOT.dataset.back) {
    const k = ROOT.dataset.back;
    busy = true;
    loop.pause(); loop.currentTime = 0;
    fly.preload = "auto"; fly.src = `${S}back-${k}.mp4`;
    const done = () => {
      scr.classList.remove("on"); scr.style.backgroundImage = "";
      delete ROOT.dataset.back;
      bw.classList.remove("out");
      busy = false; armed = null;
      if (!reduce) loop.play().catch(() => {});
    };
    revealed.then(async (ev) => {
      if (ev && ev.viewTransition) await ev.viewTransition.finished.catch(() => {});
      scr.style.backgroundImage = `url(${S}end-${k}.webp)`;
      scr.classList.add("on");
      if (k === "brand") { bw.classList.add("out"); await wait(460); }   // mreža se vrati na zid, studio se upali oko nje
      await ready(fly);
      try { await fly.play(); } catch { return done(); }
      fly.addEventListener("ended", done, { once: true });
    });
  }

  // nazad iz istorije (bfcache): studio se vrati u mirno stanje
  addEventListener("pageshow", (e) => {
    if (!e.persisted) return;
    busy = false; armed = null;
    studio.classList.remove("go");
    scr.classList.remove("on"); cnt.classList.remove("on");
    scr.style.viewTransitionName = ""; scr.style.backgroundImage = "";
    bw.classList.remove("on", "flat", "out");
    fly.pause(); cnt.pause();
    if (!reduce) loop.play().catch(() => {});
  });
}

/* ---------- dolazak na kategoriju i povratak u studio ---------- */
if (document.body.classList.contains("is-cat")) {
  const key = ROOT.dataset.page;
  const hero = $(".cat__hero video");
  const show = () => document.body.classList.add("show");
  if (ROOT.dataset.in === "fly") {
    if (hero) { hero.currentTime = +ROOT.dataset.t || 2; hero.play().catch(() => {}); }   // snimak nastavlja tamo gde je stao u studiju
    revealed.then((ev) => setTimeout(show, ev && ev.viewTransition ? 380 : 0));
  } else if (ROOT.dataset.in !== "punch") show();

  // Scout (samo 3D): uleti posle udarca i ostane u desnoj koloni; senka i sjaj prate stopala
  const bot = $("#bot");
  if (bot) {
    const bs = $("#bs"), bi = $("#bi"), sh = $(".sh", bot), gl = $(".gl", bot), blk = $("#blk");
    const safari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);   // nema providan webm
    const on = !safari && matchMedia("(min-width: 1101px)").matches;
    if (!on) ROOT.classList.add("no-bot");
    let idle = false;
    const track = () => {
      const T = window.STR, v = idle ? bi : bs, rows = T && T.seq[idle ? "i" : "s"];
      if (rows) {
        const n = Math.min(rows.length - 1, Math.floor(v.currentTime * 24)), f = rows[n].foot;
        const k = idle ? 1 : Math.min(1, Math.max(0, (n - T.pb + 4) / 8));
        if (f) for (const el of [sh, gl]) { el.style.left = (f[0] / T.w) * 100 + "%"; el.style.top = (f[1] / T.h) * 100 + "%"; el.style.opacity = k; }
      }
      requestAnimationFrame(track);
    };
    bs.addEventListener("ended", () => { idle = true; bi.currentTime = 0; bi.play().catch(() => {}); bi.style.opacity = 1; bs.style.opacity = 0; });
    const start = () => {
      if (!on) return;
      if (reduce) { idle = true; bs.style.opacity = 0; bi.style.opacity = 1; track(); return; }
      bs.play().catch(() => {}); track();
    };
    if (ROOT.dataset.in === "punch") {
      (async () => {
        if (on) await ready(bs, 1500);
        start();
        await wait(60);
        blk.style.transition = "opacity .32s cubic-bezier(.3,0,.2,1)";   // pesnica se povlači, strana se otvara
        blk.style.opacity = 0;
        setTimeout(show, 420);
      })();
    } else start();
  }

  // Brending: pločice heroja se okreću kroz primene brenda; pre povratka u studio sve se vrate na lice sa zida
  const bw = $(".cat__hero .bw");
  let home = () => Promise.resolve();
  const homes = (window.kHomes = []);
  if (bw && !reduce) {
    const T = $$(".bw__t", bw).map((t) => ({ inn: $(".bw__in", t), f: $$("img", t), n: 0, at: 0 }));
    let o = 0, timer = 0, seen = true, done = false;
    const flip = async (i, to) => {
      const s = T[i];
      if (to === s.at) return false;
      const img = s.f[(s.n + 1) % 2];                     // lice koje je trenutno okrenuto pozadi
      img.src = `${S}b/${BW_SEQ[i][to]}.webp`;
      await img.decode().catch(() => {});
      s.n++; s.at = to;
      s.inn.style.transform = `rotateY(${s.n * 180}deg)`;
      return true;
    };
    const t0 = performance.now() + 2400;                  // prvo okretanje tek kad se oko smiri na strani
    const tick = () => { if (performance.now() < t0) return; const i = BW_ORDER[o++ % BW_ORDER.length]; flip(i, (T[i].at + 1) % BW_SEQ[i].length); };
    const run = () => { clearInterval(timer); if (!done && seen && !document.hidden) timer = setInterval(tick, 1500); };
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; run(); }).observe(bw);
    document.addEventListener("visibilitychange", run);
    home = async () => {
      done = true; clearInterval(timer);
      if ((await Promise.all(T.map((_, i) => flip(i, 0)))).some(Boolean)) await wait(950);
    };
  }

  // ← Studio: hero se vrati u ekran stanice, pa kamera izleti u studio
  for (const a of $$("[data-back]")) a.addEventListener("click", async (e) => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || reduce || !("onpagereveal" in window)) return;
    e.preventDefault();
    const ev = await revealed;                             // prelaz dolaska mora da se završi, inače Chrome prekine povratak
    if (ev && ev.viewTransition) await ev.viewTransition.finished.catch(() => {});
    if (scrollY > 4) {                                     // hero mora biti u kadru da bi se vratio u ekran
      scrollTo({ top: 0, behavior: "smooth" });
      await wait(450);
    }
    await home();
    await Promise.all(homes.map((f) => f()));
    sessionStorage.setItem("k_back", key);
    location.href = a.href;
  });
}

/* ---------- kategorija ---------- */
if (document.body.classList.contains("is-cat")) {
  const W = JSON.parse($("#works").textContent);
  const homes = window.kHomes || [];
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
    } else if (w.mv) {
      m = cine(w);
    } else if (w.type === "video") {
      m = Object.assign(document.createElement("video"), { src: `../m/${w.id}.mp4`, poster: `../m/${w.card}`, playsInline: true });
      m.style.maxWidth = `${w.w}px`;   // bez uvećanja preko originala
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
    if (w.scroll || w.mv) m.classList.remove("sc__m");
    dlg.classList.toggle("is-cine", !!w.mv);
    cineFit = null;
    st.prepend(m);
    if (m._init) m._init();
    dlg._key = m._key || null;

    $(".sc__kick", dlg).textContent = `${w.client} · ${w.year}`;
    $(".sc__t", dlg).textContent = w.title;
    const meta = [["Role", w.role], ["Type", w.kind], ["Tools", w.tools], ["Format", w.mv && w.mv.h && w.mv.v ? "16:9 + 9:16" : w.type === "yt" ? "16:9" : ratio(w.w, w.h)]];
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
    if (!dlg.open) { dlg.showModal(); dlg.dispatchEvent(new Event("sc-open")); }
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
    if (dlg._key) dlg._key(e);
    if (e.target.closest("input")) return;
    if (e.key === "ArrowRight") step(1);
    if (e.key === "ArrowLeft") step(-1);
  });
  dlg.addEventListener("close", () => {
    $(".sc__stage", dlg).replaceChildren();
    history.replaceState(null, "", location.pathname);
  });

  /* ---------- Motion: isti film u dva formata; ekran menja format dok film ide (16:9 <-> 9:16) ---------- */
  // aktivan snimak se vidi; drugi se pre promene premota na isto mesto, pa ekran promeni oblik i snimci se pretope
  function reframe(box, vh, vv, fit, host) {
    const V = { h: vh, v: vv };
    let f = box.dataset.f || (host && host.dataset.f) || "h", lock = false;
    return {
      get f() { return f; },
      get v() { return V[f]; },
      async set(to) {
        if (to === f || lock || !V[to] || !V[to].getAttribute("src")) return f;
        lock = true;
        const a = V[f], b = V[to], run = !a.paused;
        b.preload = "auto";
        if (b.readyState < 1) await Promise.race([new Promise((r) => b.addEventListener("loadedmetadata", r, { once: true })), wait(3000)]);
        await new Promise((r) => { b.addEventListener("seeked", r, { once: true }); b.currentTime = b.duration ? a.currentTime % b.duration : 0; setTimeout(r, 900); });
        const loud = !a.muted;
        b.muted = true;
        if (run) await b.play().catch(() => {});
        if (loud) { a.muted = true; b.muted = false; }
        f = to; box.dataset.f = to; if (host) host.dataset.f = to;
        if (fit) fit(to);
        setTimeout(() => { if (V[f] !== a) a.pause(); lock = false; }, 700);
        return to;
      },
    };
  }
  const fmtSync = (g, f) => g && $$("button", g).forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.f === f)));
  const FMT = '<div class="fmt" role="group" aria-label="Format"><button type="button" data-f="h" aria-pressed="true">16:9</button><button type="button" data-f="v" aria-pressed="false">9:16</button></div>';
  const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

  // bioskop: film u punom kvalitetu, sa zvukom, sopstvene kontrole i promena formata
  let cineAt = null, cineFit = null;
  addEventListener("resize", () => cineFit && cineFit());
  function cine(w) {
    const at = cineAt; cineAt = null;
    const two = !!(w.mv.h && w.mv.v), f0 = at && w.mv[at.f] ? at.f : (w.mv.h ? "h" : "v");
    const vid = (t) => (w.mv[t] ? `<video class="rf__${t}" src="../m/${w.mv[t]}" poster="../m/${w.mv[t].replace(".mp4", ".webp")}" playsinline preload="${t === f0 ? "auto" : "metadata"}"></video>` : "");
    const el = document.createElement("div");
    el.className = "cine";
    el.innerHTML = `<div class="cine__box rf" data-f="${f0}">${vid("h")}${vid("v")}</div>
      <div class="cine__ctl"><button type="button" class="cine__pp" aria-label="Pause"></button><span class="cine__t">0:00</span>
      <input class="cine__seek" type="range" min="0" max="1000" step="1" value="0" aria-label="Seek">
      <button type="button" class="cine__snd" aria-pressed="true">Sound on</button>${two ? FMT : ""}</div>`;
    const box = $(".cine__box", el), ctl = $(".cine__ctl", el), pp = $(".cine__pp", el), tm = $(".cine__t", el), sk = $(".cine__seek", el), snd = $(".cine__snd", el);
    const vh = $(".rf__h", el), vv = $(".rf__v", el);
    const fit = (f) => {
      const st = el.parentElement;
      if (!st) return;
      const cs = getComputedStyle(st);
      const aw = st.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const ah = st.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - ctl.offsetHeight - 16;
      const ar = f === "h" ? 16 / 9 : 9 / 16, nat = (f === "h" ? vh : vv)?.videoWidth || (f === "h" ? 1920 : 1080);
      const wd = Math.max(120, Math.min(aw, ah * ar, nat));   // bez uvećanja preko originala
      box.style.width = `${wd}px`; box.style.height = `${wd / ar}px`;
    };
    const rf = reframe(box, vh, vv, fit);
    cineFit = () => fit(rf.f);
    for (const v of [vh, vv]) if (v) v.muted = true;
    const say = () => { const m = rf.v.muted; snd.setAttribute("aria-pressed", String(!m)); snd.textContent = m ? "Sound off" : "Sound on"; };
    el._init = () => {
      fit(f0);
      // prozor se otvara posle ovoga: veličina se računa ponovo kad je pozornica stvarno na ekranu, pa tek onda sme da se animira
      requestAnimationFrame(() => { fit(rf.f); requestAnimationFrame(() => box.classList.add("is-ready")); });
      const v = rf.v;
      v.muted = false;
      if (at && at.t) { const go = () => (v.currentTime = v.duration ? at.t % v.duration : at.t); v.readyState ? go() : v.addEventListener("loadedmetadata", go, { once: true }); }
      v.play().catch(() => { v.muted = true; say(); v.play().catch(() => {}); });
    };
    let drag = false;
    const tick = () => {
      if (!el.isConnected) return;
      const v = rf.v;
      if (v.duration) { tm.textContent = `${mmss(v.currentTime)} / ${mmss(v.duration)}`; if (!drag) sk.value = Math.round((v.currentTime / v.duration) * 1000); }
      pp.classList.toggle("is-on", !v.paused);
      pp.setAttribute("aria-label", v.paused ? "Play" : "Pause");
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    pp.addEventListener("click", () => { const v = rf.v; v.paused ? v.play().catch(() => {}) : v.pause(); });
    box.addEventListener("click", () => pp.click());
    sk.addEventListener("input", () => { drag = true; const v = rf.v; if (v.duration) v.currentTime = (sk.value / 1000) * v.duration; });
    sk.addEventListener("change", () => (drag = false));
    snd.addEventListener("click", () => { rf.v.muted = !rf.v.muted; say(); });
    for (const b of $$(".fmt button", el)) b.addEventListener("click", async () => fmtSync($(".fmt", el), await rf.set(b.dataset.f)));
    fmtSync($(".fmt", el), f0);
    el._key = (e) => {
      if (e.key === " " && !e.target.closest("button, input")) { e.preventDefault(); pp.click(); }
      if (e.key === "m" || e.key === "M") snd.click();
    };
    return el;
  }

  // program na vrhu Motion strane: ekran iz studija nastavi, pa se prebaci na filmove koji idu jedan za drugim
  const mv = $(".mv");
  if (mv) {
    const scr = $(".mv__scr", mv), scout = $(".mv__scout", mv);
    const hv = { h: $(".mv__h", mv), v: $(".mv__v", mv) };
    const its = $$(".mv__it"), bars = its.map((b) => $(".mv__bar i", b)), line = $(".mv__line");
    const PROG = its.map((b) => +b.dataset.n), fmt = $(".mv__acts .fmt");
    const rf = reframe(scr, hv.h, hv.v, null, mv);
    let p = 0, seen = true, held = false, on = false;
    const load = (j) => {
      p = (j + PROG.length) % PROG.length;
      const w = W[PROG[p]];
      for (const t of ["h", "v"]) {
        const v = hv[t];
        v.src = `../m/${w.mv[t]}`; v.poster = `../m/${w.mv[t].replace(".mp4", ".webp")}`;
        v.preload = t === rf.f ? "auto" : "metadata";
      }
      its.forEach((b, k) => b.setAttribute("aria-pressed", String(k === p)));
      bars.forEach((b) => (b.style.transform = "scaleX(0)"));
      line.textContent = its[p].dataset.line;
      if (on) play();
    };
    const play = () => (seen && !held && !reduce && !document.hidden ? rf.v.play().catch(() => {}) : rf.v.pause());
    const begin = () => {
      if (on) return;
      on = true;
      load(p);
      const cut = () => { mv.classList.add("is-prog"); scout.pause(); };
      if (reduce) cut(); else rf.v.addEventListener("playing", cut, { once: true });
    };
    for (const v of Object.values(hv)) v.addEventListener("ended", () => v === rf.v && load(p + 1));
    its.forEach((b, k) => b.addEventListener("click", () => { if (!on) { p = k; begin(); } else load(k); }));
    const tick = () => {
      const v = rf.v;
      if (on && v.duration) bars[p].style.transform = `scaleX(${v.currentTime / v.duration})`;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (on) play(); }, { threshold: 0.25 }).observe(mv);
    document.addEventListener("visibilitychange", () => on && play());
    for (const b of $$("button", fmt)) b.addEventListener("click", async () => { begin(); fmtSync(fmt, await rf.set(b.dataset.f)); });
    $(".mv__watch").addEventListener("click", () => { begin(); cineAt = { t: rf.v.currentTime, f: rf.f }; open(PROG[p]); });
    dlg.addEventListener("sc-open", () => { held = true; if (on) play(); });
    dlg.addEventListener("close", () => { held = false; if (on) play(); });
    if (ROOT.dataset.in === "fly") revealed.then(() => setTimeout(begin, 2600)); else begin();
    // ← Studio: ekran se vrati u 16:9 i na snimak iz studija, pa hero ode nazad u ekran stanice
    homes.push(async () => {
      held = true; rf.v.pause();
      if (rf.f !== "h") { fmtSync(fmt, await rf.set("h")); await wait(760); }
      scout.play().catch(() => {});
      mv.classList.remove("is-prog");
      await wait(120);
    });
  }

  // direktan link na rad: /motion/#2
  const h = +location.hash.slice(1);
  const at = W.findIndex((w) => w.id === h);
  if (location.hash && at > -1) open(at);
}
