// Kostur redizajna 2027: studio -> kategorija -> showcase.
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
// telefon i uspravan tablet (isti uslov kao u t.css): studio je poseban uspravan kadar, strane kategorija imaju svoj raspored
const SM = matchMedia("(max-width: 760px), (max-aspect-ratio: 4/5)");
const small = () => SM.matches;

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

/* ---------- kontakt panel (sve strane): kopiranje mejla ---------- */
// panel se otvara uz dugme koje ga je pozvalo: iznad docka u studiju, ispod trake na stranama kategorija
let ctBy = null;
for (const b of $$('[popovertarget="contact"]')) b.addEventListener("click", () => (ctBy = b));
$("#contact")?.addEventListener("beforetoggle", (e) => {
  if (e.newState !== "open" || !ctBy) return;
  if (small()) { e.target.removeAttribute("style"); return; }   // telefon: list uz dno (t.css), bez merenja dugmeta
  const r = (ctBy.closest(".dock") || ctBy).getBoundingClientRect(), ct = e.target.style, m = 16;   // u studiju se meri cela staklena traka
  const w = Math.min(410, innerWidth - 2 * m);
  ct.left = `${Math.max(m, Math.min(innerWidth - m - w, r.right - w))}px`; ct.right = "auto";
  if (r.top > innerHeight / 2) { ct.top = "auto"; ct.bottom = `${innerHeight - r.top + 14}px`; }
  else { ct.bottom = "auto"; ct.top = `${r.bottom + 14}px`; }
});
for (const b of $$(".ct__copy")) b.addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = "Copied"; }
  catch { b.textContent = "Select ↑"; }
  setTimeout(() => (b.textContent = "Copy"), 1800);
});

/* ---------- studio ---------- */
if (document.body.classList.contains("is-studio")) {
  const studio = $("#studio"), loop = $("#loop"), scr = $("#scr"), fly = $("#fly"), cnt = $("#cnt"), abl = $("#abl"), bw = $(".bw", scr);
  const CNT = { motion: 1, ai: 2, uiux: 1 };          // stanice čiji se snimak nastavlja na strani kategorije (broj > 1 = verzija snimka, nov link pored keša)
  const T_END = 2;                                       // gde prelet ostavlja snimak na ekranu
  // hover u dva sloja: ng = animacija bez sjaja, gl = sjaj i svetla
  const ng = Object.fromEntries($$(".ng").map((v) => [v.dataset.k, v]));
  const gl = Object.fromEntries($$(".gl").map((v) => [v.dataset.k, v]));
  const ui = (k) => $$(`.hit[data-k="${k}"], .dock [data-k="${k}"]`);
  let busy = false, hot = null, armed = null;
  const lite = !!(navigator.connection && navigator.connection.saveData);   // štednja podataka: bez snimaka stanica
  let film = 0;                                          // About prelet: 0 nema, 1 kamera prilazi, 2 otvoreno, 3 kamera se vraća
  if (reduce) loop.pause();
  // svetlo docka klizi do stanice koja je u kadru
  const tally = $(".dock__t");
  function tallyTo(k) {
    if (small()) return;                                 // telefon nema dock ni hover
    const d = k && $(`.dock [data-k="${k}"]`);
    if (!d) return tally.classList.remove("on");
    tally.style.setProperty("--x", `${d.offsetLeft}px`);
    tally.style.setProperty("--w", `${d.offsetWidth}px`);
    tally.classList.add("on");
  }
  // natpisi stanica ostaju ceo unutar ekrana (kadar je cover, pa su ivične stanice delom van ekrana na užim prozorima)
  function fitLabels() {
    if (small()) return;
    const m = 20, W = innerWidth;
    for (const l of $$(".hit__lab")) {
      l.style.setProperty("--dx", "0px");
      const r = l.getBoundingClientRect();
      l.style.setProperty("--dx", `${Math.round(Math.max(0, m - r.left) + Math.min(0, W - m - r.right))}px`);
    }
  }
  addEventListener("resize", fitLabels);
  addEventListener("load", fitLabels);
  fitLabels();

  // snimci za klik se učitavaju već na hover, da prelet krene bez čekanja
  function arm(k) {
    if (armed === k || film) return;
    armed = k;
    fly.preload = "auto"; fly.src = k === "bosko" ? `${S}ab-in.mp4` : `${S}fly-${k}.mp4`;
    if (k === "bosko") abl.preload = "auto";
    if (CNT[k]) { cnt.preload = "auto"; cnt.src = `${S}c-${k}.mp4${CNT[k] > 1 ? "?v=" + CNT[k] : ""}`; } else cnt.removeAttribute("src");
  }
  // Slojevi animacije stanice. Boško ima dva: on (mahanje) i kamera na šinama ("cam", isti hover, svoj snimak i maska).
  const PARTS = { bosko: ["bosko", "cam"] };
  const parts = (k) => PARTS[k] || [k];
  // Pokretni predmeti: kamera na šinama i Scout. Sjaj svake stanice je snimljen sa njima NA MESTU, pa dok su pomereni
  // sjaj suseda ostavlja njihovu siluetu tamo gde su stajali (senka ispred TV-a, proziran Scout). Zato se predmet vrati
  // čim miš ode sa njegove stanice: snimak se premota na kadar pri kraju u kom predmet izgleda isto (to, 24 fps), pa
  // odatle sam dođe na mesto. home = sekunda od koje stoji. Tabele pravi tools/studio_maske.py.
  const MOV = {
    cam: { home: 3.71, to: [95,95,95,95,95,95,95,95,87,86,85,84,83,82,81,80,79,78,77,76,75,74,73,72,71,70,70,70,70,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,71,70,70,70,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,89,90,91,92,93,94,95] },
    "3d": { home: 3.67, to: [95,95,95,95,95,95,95,95,83,81,79,78,76,75,74,71,69,58,57,58,58,58,69,72,74,75,75,73,71,69,58,58,58,58,67,71,73,75,75,73,71,67,58,57,57,58,59,66,62,74,74,73,62,66,58,57,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,89,90,91,92,93,94,95] },
  };
  // WAIT: stanica se pali (animacija i sjaj) tek kad se predmet vrati na mesto: kamera stoji ispred TV-a Motiona i
  // prolazi ispod ekrana UI/UX-a, Scout stoji ispred zida Brandinga. Dok neko čeka, predmet se vraća brže (RUSH).
  // CUT: ekrani koji se odmah pretope u petlju kad stanica krene, jer njen predmet prolazi preko njih (kamera preko
  // TV-a Motiona, Scoutova ruka preko pločica) ili im se sadržaj dodiruje (Motion i UI/UX).
  const WAIT = { motion: ["cam"], uiux: ["cam"], brand: ["3d"] };
  const CUT = { bosko: ["motion"], "3d": ["brand"], motion: ["uiux"], uiux: ["motion"] };
  const RUSH = 1.75, PATIENCE = 1600;
  const live = (v) => v.classList.contains("on") && !v.paused && !v.ended;
  const away = (j) => live(ng[j]) && ng[j].currentTime < MOV[j].home;
  // sloj se gasi pretapanjem; pauza tek kad se pretapanje završi
  const off = (v, ms) => { v.classList.remove("on"); clearTimeout(v._off); v._off = setTimeout(() => v.classList.contains("on") || v.pause(), ms); };
  // Miš je otišao sa stanice: animacija dovrši krug (kraj snimka = isti kadar kao petlja), a pokretni predmet krene nazad odmah.
  function retire(j) {
    const v = ng[j], m = MOV[j];
    v.loop = false;
    if (!m || !live(v)) return;
    const f = Math.min(95, Math.floor(v.currentTime * 24 + .01)), g = m.to[f];
    if (g > f + 1) v.currentTime = (g + .5) / 24;
  }
  for (const v of Object.values(ng)) v.addEventListener("ended", () => off(v, 300));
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
    clearTimeout(g._off);
    g.loop = false; g.preload = "auto"; g.currentTime = t;
    g.play().then(() => (hot === k && !busy ? g.classList.add("on") : g.pause())).catch(() => {});
  }
  // Odlazak sa stanice (i prelazak na drugu): sjaj i svetla se gase odmah, animacija dovrši krug, predmet se vrati.
  // now: prelet i About gase sve odmah.
  let pend = 0;
  function heat(k, now = false) {
    if (film || (hot === k && !now)) return;
    if (hot) ui(hot).forEach((e) => e.classList.remove("is-hot"));
    cancelAnimationFrame(pend);
    const lit = !k || busy || reduce || lite || small() ? [] : parts(k);
    for (const [j, v] of Object.entries(gl)) if (j !== k && !v.paused) off(v, 150);
    for (const [j, v] of Object.entries(ng)) {
      if (lit.includes(j) || v.paused) continue;
      if (now || (lit.length && CUT[k]?.includes(j))) off(v, 300);
      else retire(j);
    }
    hot = k;
    tallyTo(busy ? null : k);
    if (k) fitLabels();                                  // font je do sad sigurno stigao
    if (!k || busy) return;
    ui(k).forEach((e) => e.classList.add("is-hot"));
    if (!lit.length) return;
    // natpis i dock reaguju odmah; svetla i animacija sačekaju da se kamera ili Scout vrate (najviše PATIENCE)
    const t0 = performance.now();
    const step = () => {
      if (hot !== k || busy) return;
      const blk = (WAIT[k] || []).filter(away);
      if (blk.length && performance.now() - t0 < PATIENCE) {
        for (const j of blk) ng[j].playbackRate = RUSH;
        pend = requestAnimationFrame(step);
        return;
      }
      for (const j of blk) off(ng[j], 300);
      start(k);
    };
    step();
  }
  function start(k) {
    let t = 0;
    for (const j of parts(k)) {
      const a = ng[j];
      clearTimeout(a._off);
      a.loop = true; a.playbackRate = 1;
      if (live(a)) { if (j === k) t = HOLD + a.currentTime; continue; }   // još dovršava krug ili se vraća: nastavi, sjaj odmah pun
      a.preload = "auto"; a.currentTime = 0;               // inače uvek od početka (pretapanje sakrije razliku sa petljom)
      a.play().then(() => { if ((busy && !film) || hot !== k) { if (!a.classList.contains("on")) a.pause(); } else a.classList.add("on"); }).catch(() => {});
    }
    glow(k, t);
  }
  for (const el of $$(".hit, .dock [data-k]")) {
    const k = el.dataset.k;
    // telefon: nema hovera, dodir odmah otvara stanicu (snimak koji se nastavlja na strani kreće da se učitava već na dodir)
    el.addEventListener("pointerenter", () => { if (!small()) { heat(k); arm(k); } });
    el.addEventListener("pointerleave", () => small() || heat(null));
    el.addEventListener("focus", () => { if (!small()) { heat(k); arm(k); } });
    el.addEventListener("blur", () => small() || heat(null));
    el.addEventListener("pointerdown", () => { if (small() && !busy) armTel(k); });
    if (el.matches("a")) el.addEventListener("click", (e) => go(e, k, el.href));
  }
  // About: kamera priđe Bošku (UE prelet, kao za stanice), pa dva staklena ekrana uđu sa strane. Zatvaranje: ekrani odu,
  // kamera se vrati u široki kadar. Prvi kadar preleta je hover u tački T_GO (kamera na šinama stoji pred Boškom, on maše),
  // pa se hover pre preleta ubrza do te tačke i spoj se ne vidi. Posle povratka kamera na šinama se sama otkotrlja kući
  // (njen sloj od T_CAM). Uzak ekran i manje pokreta: bez preleta, samo ekrani.
  const ab = $("#about");
  const T_GO = 34 / 24, T_CAM = 62 / 24, RUSH_GO = 2.2;
  const filmOK = () => !reduce && !small() && !matchMedia("(max-width: 1000px), (max-aspect-ratio: 5/4)").matches;
  const twoFrames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const until = (v, t, max) => new Promise((r) => { const t0 = performance.now(); const f = () => (v.currentTime >= t || v.ended || performance.now() - t0 > max ? r() : requestAnimationFrame(f)); f(); });
  const ended = (v) => new Promise((r) => v.addEventListener("ended", r, { once: true }));
  const shown = (v) => new Promise((r) => { if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(() => r()); else v.addEventListener("playing", r, { once: true }); setTimeout(r, 500); });
  let wantClose = false, warmT = 0;
  // Zagrevanje: grafička prvi put sastavlja crtanje staklenih ekrana oko pola sekunde i za to vreme ceo kadar stoji.
  // Zato se ekrani jednom otvore i zatvore skoro providni (k.css .ab.warm) dok je intro još taman, pa prvo pravo
  // otvaranje ne zastane usred prileta kamere.
  function warmEnd() { clearTimeout(warmT); warmT = 0; if (ab.classList.contains("warm")) { ab.classList.remove("warm", "in", "out"); ab.inert = false; } }
  function warmAbout() {
    if (ab.open || warmT || !filmOK()) return;
    ab.inert = true;
    ab.classList.add("warm", "in");
    warmT = setTimeout(() => { ab.classList.replace("in", "out"); warmT = setTimeout(warmEnd, 350); }, 650);
  }
  async function panels() {
    warmEnd();
    ROOT.classList.add("ab-open");
    ab.classList.remove("out");
    ab.showModal();
    await twoFrames();
    ab.classList.add("in");
    count();
  }
  // hover slojevi stanu odmah (studio je pokriven preletom)
  function hush() {
    cancelAnimationFrame(pend);
    for (const v of [...Object.values(ng), ...Object.values(gl)]) { clearTimeout(v._off); v.classList.remove("on"); v.pause(); v.playbackRate = 1; }
    if (hot) ui(hot).forEach((e) => e.classList.remove("is-hot"));
    hot = null; tallyTo(null);
  }
  async function openAbout() {
    if (busy || ab.open || film) return;
    if (!filmOK()) { heat(null, true); return panels(); }
    const b = ng.bosko, c = ng.cam;
    // hover Boška teče i još nije stigao do T_GO: ubrza se do nje, pa prelet nastavi iz istog kadra
    const sync = hot === "bosko" && !b.paused && !c.paused && !b.ended && Math.abs(b.currentTime - c.currentTime) < .1 && b.currentTime < T_GO + .05;
    arm("bosko");
    busy = true; film = 1; wantClose = false;
    cancelAnimationFrame(pend);
    studio.classList.add("go");                           // natpisi i dock nestanu
    ROOT.classList.add("ab-film");
    for (const v of Object.values(gl)) if (!v.paused) off(v, 150);
    for (const [j, v] of Object.entries(ng)) if (j !== "bosko" && j !== "cam" && !v.paused) off(v, 300);
    if (sync) b.playbackRate = c.playbackRate = RUSH_GO;
    await Promise.all([ready(fly), sync ? until(b, T_GO - .03, 1000) : wait(120)]);
    if (sync) b.playbackRate = c.playbackRate = 1;
    const done = ended(fly);
    scr.style.backgroundImage = "";
    fly.currentTime = 0;
    scr.classList.add("on", "soft");
    try { await fly.play(); } catch {                     // prelet ne može da krene: About se otvori bez njega
      scr.classList.remove("on", "soft"); studio.classList.remove("go"); ROOT.classList.remove("ab-film");
      film = 0; busy = false; heat(null, true);
      return panels();
    }
    if (!abl.getAttribute("src")) abl.src = `${S}ab-loop.mp4`;
    abl.preload = "auto";
    setTimeout(() => { hush(); loop.pause(); }, 280);
    await Promise.race([until(fly, .95, 2000), done]);
    panels();                                             // ekrani se otvaraju dok kamera sleće
    await done;
    abl.currentTime = 0;
    abl.play().then(() => shown(abl)).then(() => abl.classList.add("on")).catch(() => {});   // Boško diše u bliskom kadru
    film = 2;
    if (wantClose) closeAbout();
  }
  // brojke na levom ekranu se odbroje kad se ekran upali
  const nums = $$("#about [data-n]");
  const fmt = (n) => Math.round(n).toLocaleString("en-US");
  function count() {
    if (reduce) return;
    const t0 = performance.now() + 1500;
    for (const d of nums) d.textContent = "0" + d.dataset.s;
    const tick = (t) => {
      if (!ab.classList.contains("in")) return;
      const k = Math.min(1, Math.max(0, (t - t0) / 1400)), e = 1 - Math.pow(1 - k, 4);
      for (const d of nums) d.textContent = fmt(+d.dataset.n * e) + d.dataset.s;
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  function shut() {
    ab.classList.remove("in", "out");
    ROOT.classList.remove("ab-open");
    if (ab.open) ab.close();
  }
  async function closeAbout() {
    if (!ab.open || ab.classList.contains("out")) return;
    if (film === 1) { wantClose = true; return; }         // kamera još prilazi: zatvori čim stane
    ab.classList.remove("in");
    ab.classList.add("out");
    if (film !== 2) { await wait(reduce ? 220 : 720); return shut(); }
    film = 3;
    const c = ng.cam;
    fly.src = `${S}ab-out.mp4`; fly.preload = "auto"; armed = null;
    c.preload = "auto"; c.loop = false; c.playbackRate = 1; c.currentTime = T_CAM;   // kamera na šinama čeka svoj povratak
    loop.currentTime = 0;
    await Promise.all([ready(fly), wait(160)]);
    const done = ended(fly);
    const ok = await fly.play().then(() => shown(fly)).then(() => 1, () => 0);
    abl.classList.remove("on");                           // ispod je prelet unazad, isti kadar
    await wait(560);
    shut();
    abl.pause();
    if (ok) await Promise.race([done, wait(4000)]);
    // široki kadar: petlja kreće od početka, kamera na šinama se otkotrlja kući
    c.style.transition = "none";
    c.classList.add("on");
    c.play().catch(() => {});
    if (!reduce) { loop.play().catch(() => {}); await shown(loop); }
    scr.classList.remove("on", "soft");
    requestAnimationFrame(() => (c.style.transition = ""));
    studio.classList.remove("go");
    ROOT.classList.remove("ab-film");
    busy = false; film = 0;
  }
  for (const b of $$("[data-about]")) b.addEventListener("click", openAbout);
  $$("[data-close]", ab).forEach((b) => b.addEventListener("click", closeAbout));
  ab.addEventListener("cancel", (e) => { e.preventDefault(); closeAbout(); });          // Esc
  ab.addEventListener("click", (e) => { if (!e.target.closest(".ab__scr")) closeAbout(); });   // klik pored ekrana
  ab.addEventListener("close", () => { ab.classList.remove("in", "out"); ROOT.classList.remove("ab-open"); });
  // Esc dok kamera još prilazi (ekrani još nisu otvoreni): About se zatvori čim kamera stane
  addEventListener("keydown", (e) => { if (e.key === "Escape" && film === 1) wantClose = true; });
  if (location.hash === "#about") { heat(null, true); panels(); }                       // direktan link: bez prileta

  // kad je studio miran, hover snimci se učitaju unapred
  // (na telefonu ne: tamo hovera nema)
  loop.addEventListener("playing", () => small() || (window.requestIdleCallback || setTimeout)(() => [...Object.values(ng), ...Object.values(gl)].forEach((v) => (v.preload = "auto")), { timeout: 3000 }), { once: true });

  /* ---------- telefon: uspravan studio ---------- */
  // Poseban UE kadar 9:16 u kom se svih pet stanica vidi odjednom (UE: Scripts/lookdev_tel.py). Nema hovera ni vožnje
  // kamere: dodir na stanicu je otvara. Prelaz: kadar priđe stanici (zum petlje), njen ekran se izoštri u traku 16:9 na
  // mestu hero-a te strane (#scr, t.css), studio oko nje se ugasi, pa se traka pretopi u stranu. Povratak je isti put unazad.
  const stage = $(".stage");
  // okvir 16:9 oko ekrana stanice kome kadar prilazi: sredina x, sredina y, širina, u % kadra (uglovi ekrana iz UE-a)
  const ZOOM = { ai: [50, 19.2, 53.7], motion: [74.7, 79.9, 30], uiux: [65.3, 36.7, 24], brand: [28.2, 36.6, 44.9], "3d": [18.5, 76.5, 40] };
  const EASE = "cubic-bezier(.62, 0, .2, 1)";
  const lim = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, n));
  try { if (sessionStorage.getItem("k_tap")) ROOT.classList.add("tapped"); } catch {}
  // transform petlje kojim okvir stanice legne tačno na traku
  function telZoom(k) {
    const st = stage.getBoundingClientRect(), r = scr.getBoundingClientRect(), [cx, cy, w] = ZOOM[k];
    const z = r.width / (st.width * w / 100);
    const x = r.left - st.left + r.width / 2 - z * st.width * cx / 100, y = r.top - st.top + r.height / 2 - z * st.height * cy / 100;
    return `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${z.toFixed(4)})`;
  }
  function armTel(k) {
    if (k === "bosko" || armed === k) return;
    armed = k;
    if (CNT[k]) { cnt.preload = "auto"; cnt.src = `${S}c-${k}.mp4${CNT[k] > 1 ? "?v=" + CNT[k] : ""}`; cnt.currentTime = T_END; } else cnt.removeAttribute("src");
    if (k !== "3d") new Image().src = `${S}end-${k}.webp`;
  }
  async function goTel(k, url) {
    busy = true;
    armTel(k);
    ROOT.classList.add("tapped");
    try { sessionStorage.setItem("k_tap", "1"); } catch {}
    const pre = k === "brand" ? Promise.all($$("img[src]", bw).map((i) => { const im = new Image(); im.src = i.src; return im.decode().catch(() => {}); })) : null;
    const end = new Image();
    if (k !== "3d") end.src = `${S}end-${k}.webp`;
    const got = k === "3d" ? null : end.decode().catch(() => {});
    stage.dataset.k = k;                                  // traka stane na mesto hero-a te strane (t.css)
    studio.classList.add("go");                           // natpisi nestanu
    scr.style.backgroundImage = k === "3d" ? "" : `url(${S}end-${k}.webp)`;
    const D = 1050;
    const a = loop.animate([{ transform: "none" }, { transform: telZoom(k) }], { duration: D, easing: EASE, fill: "forwards" });
    loop.animate([{ opacity: 1 }, { opacity: 1, offset: 0.52 }, { opacity: 0 }], { duration: D, fill: "forwards" });   // studio oko ekrana se ugasi
    if (k !== "3d") {                                     // ekran se izoštri u traku dok kadar još prilazi
      await wait(D * 0.5);
      await Promise.race([got, wait(260)]);
      scr.classList.add("on", "in");
    }
    await a.finished.catch(() => {});
    if (k === "3d") {                                     // Scout: kadar uđe u mrak, strana se otvara iz crnog (kao udarac na desktopu)
      sessionStorage.setItem("k_in", JSON.stringify({ k, punch: 1 }));
      location.href = url;
      return;
    }
    if (CNT[k]) { cnt.play().catch(() => {}); cnt.classList.add("on"); }
    if (k === "brand") {                                  // pločice se poravnaju u mrežu
      await Promise.race([pre, wait(500)]);
      bw.classList.add("on", "flat");
      await wait(460);
    } else await wait(140);
    scr.style.viewTransitionName = "screen";              // traka se pretapa u hero strane
    const save = () => sessionStorage.setItem("k_in", JSON.stringify({ k, t: CNT[k] ? cnt.currentTime : T_END }));
    save();
    addEventListener("pageswap", save, { once: true });
    location.href = url;
  }
  // studio posle prelaza (ili povratka iz istorije) u mirnom stanju
  function telRest() {
    for (const an of loop.getAnimations()) an.cancel();
    scr.classList.remove("on", "in");
    delete stage.dataset.k;
  }
  // povratak iz kategorije: traka stoji na mestu hero-a (t.css), studio se upali oko nje dok se kadar udaljava
  function telBack(k) {
    busy = true;
    stage.dataset.k = k;
    studio.classList.add("go");                           // natpisi čekaju da se kadar vrati
    const done = () => {
      delete ROOT.dataset.back;
      scr.style.backgroundImage = "";
      bw.classList.remove("out");
      telRest();
      studio.classList.remove("go");
      busy = false; armed = null;
    };
    revealed.then(async (ev) => {
      if (ev && ev.viewTransition) await ev.viewTransition.finished.catch(() => {});
      if (!ZOOM[k] || reduce) return done();
      scr.style.backgroundImage = `url(${S}end-${k}.webp)`;
      scr.classList.add("on", "in");
      if (k === "brand") { bw.classList.add("out"); await wait(460); }   // mreža se vrati na zid
      const D = 1000;
      const a = loop.animate([{ transform: telZoom(k), opacity: 0 }, { opacity: 1, offset: 0.5 }, { transform: "none", opacity: 1 }], { duration: D, easing: EASE, fill: "both" });
      delete ROOT.dataset.back;                            // od sada stanje drže klase i animacija
      await wait(D * 0.22);
      scr.classList.remove("in");                          // traka se pretopi nazad u ekran u kadru
      await wait(D * 0.43);
      studio.classList.remove("go");                       // natpisi i ivice kadra se vrate dok kadar seda
      await a.finished.catch(() => {});
      done();
    });
  }
  // Opening na telefonu: studio je u mraku i pali se stanicu po stanicu, istim redom i u istom ritmu kao UE intro na
  // desktopu. Mrak je mali canvas razvučen preko kadra (meke ivice bez filtera); svetlo stanice je rupa u njemu, a natpis
  // stanice iskoči kad ona dobije struju. Petlja sve vreme ide ispod.
  function telIntro() {
    const LIT = [["3d", 0.5], ["motion", 0.83], ["brand", 1.17], ["uiux", 1.5], ["ai", 1.92], ["bosko", 2.3]];   // sekunde
    const AT = { "3d": [18.5, 77, 19], motion: [74.7, 79.7, 21], brand: [28.2, 36.6, 24], uiux: [70, 37.5, 22], ai: [50, 19.2, 40], bosko: [50, 57, 34] };   // sredina i doseg svetla, % širine kadra
    const CW = 72, CH = 128, END = 3.15, cv = document.createElement("canvas"), g = cv.getContext("2d");
    let over = false, raf = 0, t0 = 0;
    cv.id = "tin"; cv.width = CW; cv.height = CH;
    loop.after(cv);
    busy = true;
    endIntro = () => {
      if (over) return;
      over = true;
      cancelAnimationFrame(raf);
      cv.remove();
      delete ROOT.dataset.intro;
      ROOT.classList.remove("tin");
      $$(".hit.is-lit").forEach((h) => h.classList.remove("is-lit"));
      busy = false;
    };
    const draw = (now) => {
      if (over) return;
      const t = (now - (t0 || (t0 = now))) / 1000, all = lim((t - 2.5) / 0.6);
      g.globalCompositeOperation = "source-over";
      g.clearRect(0, 0, CW, CH);
      g.fillStyle = `rgba(5, 5, 6, ${(0.95 * (1 - all * all * (3 - 2 * all))).toFixed(3)})`;   // na kraju se upali ceo studio
      g.fillRect(0, 0, CW, CH);
      g.globalCompositeOperation = "destination-out";
      for (const [k, at] of LIT) {
        const d = t - at;
        if (d < 0) continue;
        const [x, y, r] = AT[k], e = 1 - (1 - lim(d / 0.5)) ** 3, fl = d < 0.05 ? 0.7 : d < 0.11 ? 0.18 : 1;   // lampa trepne, pa ostane upaljena
        const X = x / 100 * CW, Y = y / 100 * CH, gr = g.createRadialGradient(X, Y, 0, X, Y, r / 100 * CW * (0.4 + 0.6 * e));
        gr.addColorStop(0, `rgba(0, 0, 0, ${fl})`); gr.addColorStop(0.5, `rgba(0, 0, 0, ${0.82 * fl})`); gr.addColorStop(1, "rgba(0, 0, 0, 0)");
        g.fillStyle = gr;
        g.fillRect(0, 0, CW, CH);
        $$(`.hit[data-k="${k}"]`).forEach((h) => h.classList.add("is-lit"));
      }
      if (t >= END) return endIntro();
      raf = requestAnimationFrame(draw);
    };
    g.fillStyle = "rgba(5, 5, 6, .95)"; g.fillRect(0, 0, CW, CH);
    ROOT.classList.add("tin");                             // canvas preuzima mrak od CSS-a (t.css)
    raf = requestAnimationFrame(draw);
  }
  SM.addEventListener("change", () => {                  // okretanje uređaja, promena prozora: druga petlja, bez učitavanja strane
    if (busy) return location.reload();
    heat(null, true);
    window.kLoop().then((f) => { loop.src = S + f; if (!reduce) loop.play().catch(() => {}); });   // kLoop (index.html): desktop petlja ili uspravna u veličini koju telefon glatko pušta
    fitLabels();
  });

  async function go(e, k, url) {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || reduce || !("onpagereveal" in window)) return;
    e.preventDefault();
    if (busy) return;
    if (small()) return goTel(k, url);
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

  // Opening (prvi ulazak u sesiji, odluka u <head>): studio se upali stanicu po stanicu (UE intro, 3 s), natpis stanice
  // blesne kad ona dobije struju, a svetlo docka ide za njom. Poslednji kadar intro-a je kadar pre 0 u petlji, pa petlja
  // krene od početka bez šava. Dok traje, hover i klik su isključeni (k.css); sve se otvara kad se upale sva svetla.
  let endIntro = () => {};
  if (ROOT.dataset.intro && small()) telIntro();
  else if (ROOT.dataset.intro) {
    const iv = $("#intro");
    const LIT = [["3d", 12], ["motion", 20], ["brand", 28], ["uiux", 36], ["ai", 46]];   // frejm (24 fps), isto kao INTRO_T u UE
    const HOLD = 16;                                       // koliko frejmova natpis stoji (AI ostaje do kraja)
    const hits = (k) => $$(`.hit[data-k="${k}"]`);
    let over = false, raf = 0;
    busy = true;
    loop.pause();
    endIntro = (cut = false) => {
      if (over) return;
      over = true;
      cancelAnimationFrame(raf);
      $$(".hit.is-lit").forEach((h) => h.classList.remove("is-lit"));
      tallyTo(null);
      busy = false;
      ROOT.dataset.intro = "2";                            // dock se digne
      const gone = () => { delete ROOT.dataset.intro; iv.pause(); iv.removeAttribute("src"); iv.load(); };
      const show = () => { if (!ROOT.dataset.intro) return; if (cut) { iv.classList.add("out"); setTimeout(gone, 320); } else gone(); };
      loop.currentTime = 0;
      loop.play().catch(() => {});
      if (loop.requestVideoFrameCallback) loop.requestVideoFrameCallback(() => show()); else loop.addEventListener("playing", show, { once: true });
      setTimeout(show, 1500);                              // petlja ne krene (štednja, autoplay): intro ipak nestane
    };
    function tick() {
      const f = iv.currentTime * 24;
      if (f >= LIT[0][1] && ROOT.dataset.intro === "1") ROOT.dataset.intro = "2";
      let on = null;
      for (const [k, t] of LIT) {
        const lit = f >= t && (k === "ai" || f < t + HOLD);
        hits(k).forEach((h) => h.classList.toggle("is-lit", lit));
        if (f >= t) on = k;
      }
      tallyTo(on);
      if (!over) raf = requestAnimationFrame(tick);
    }
    iv.src = `${S}intro.mp4`;
    iv.preload = "auto";
    iv.addEventListener("ended", () => endIntro());
    // spora veza: ako intro ne može da krene za 2,5 s, odmah petlja
    ready(iv, 2500).then(() => {
      if (over) return;
      if (iv.readyState < 3) return endIntro(true);
      iv.play().then(() => {
        if (over) return;
        fitLabels(); raf = requestAnimationFrame(tick); warmAbout();
      }).catch(() => endIntro(true));
    });
  } else if (window.requestIdleCallback) requestIdleCallback(warmAbout, { timeout: 3000 });
  else setTimeout(warmAbout, 1500);

  // povratak iz kategorije: hero se vrati u ekran, pa kamera izleti nazad u studio
  if (ROOT.dataset.back && small()) telBack(ROOT.dataset.back);
  else if (ROOT.dataset.back) {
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
    endIntro(true);
    busy = false; armed = null; film = 0;
    telRest();
    studio.classList.remove("go"); ROOT.classList.remove("ab-film");
    scr.classList.remove("on", "soft"); cnt.classList.remove("on"); abl.classList.remove("on"); abl.pause();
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

  // telefon: meni kategorija je traka na dnu (t.css); aktivna kategorija stoji na sredini, ostale se dovuku prstom
  const rail = $(".bar__nav"), railAt = rail && $("[aria-current]", rail);
  const railFit = () => { if (railAt && small()) rail.scrollLeft = railAt.offsetLeft + railAt.offsetWidth / 2 - rail.clientWidth / 2; };
  railFit();
  addEventListener("resize", railFit);
  document.fonts.ready.then(railFit);

  // Scout (samo 3D): uleti posle udarca i ostane u desnoj koloni; senka i sjaj prate stopala
  const bot = $("#bot");
  if (bot) {
    const bs = $("#bs"), bi = $("#bi"), sh = $(".sh", bot), gl = $(".gl", bot), blk = $("#blk");
    const safari = /^((?!chrome|android).)*safari/i.test(navigator.userAgent);   // nema providan webm
    const on = !safari && !small() && matchMedia("(min-width: 1101px)").matches;
    if (!on) ROOT.classList.add("no-bot");
    let idle = false, lastN = -1;
    const pend = new Set();
    // senka prati stopala po kadru videa (24 u sekundi), ne po kadru ekrana; stoji kad video stoji
    const track = () => {
      const T = window.STR, v = idle ? bi : bs, rows = T && T.seq[idle ? "i" : "s"];
      if (rows) {
        const n = Math.min(rows.length - 1, Math.floor(v.currentTime * 24)), f = rows[n].foot;
        const k = idle ? 1 : Math.min(1, Math.max(0, (n - T.pb + 4) / 8));
        if (f && n + (idle ? 1e6 : 0) !== lastN) { lastN = n + (idle ? 1e6 : 0); for (const el of [sh, gl]) { el.style.left = (f[0] / T.w) * 100 + "%"; el.style.top = (f[1] / T.h) * 100 + "%"; el.style.opacity = k; } }
      }
      if (!v.requestVideoFrameCallback) requestAnimationFrame(track);
      else if (!pend.has(v)) { pend.add(v); v.requestVideoFrameCallback(() => { pend.delete(v); track(); }); }   // jedan lanac po videu
    };
    bs.addEventListener("ended", () => { idle = true; bi.currentTime = 0; bi.play().catch(() => {}); bi.style.opacity = 1; bs.style.opacity = 0; if (bi.requestVideoFrameCallback) track(); });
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
  const bk = bw ? $$(".bw__k", bw) : [];
  if (bk.length) {
    // strana Brending: pločice sa zida se okrenu u šest znakova brendova; naličje je link na svet
    const T = $$(".bw__in", bw);
    let state = 0;                                         // 0 lice, 1 okreće se, 2 naličje stoji ravno, 3 odlazak u studio
    const spin = (on) => Promise.all(T.map((t, i) => {
      t.style.transform = on ? "rotateY(180deg)" : "";
      bk[i].tabIndex = on ? 0 : -1;
      return t.animate([{ transform: `rotateY(${on ? 0 : 180}deg)` }, { transform: `rotateY(${on ? 180 : 0}deg)` }],
        { duration: 900, delay: on ? i * 120 : (T.length - 1 - i) * 50, easing: "cubic-bezier(.65, 0, .35, 1)", fill: "backwards" })
        .finished.catch(() => {});
    }));
    // posle okreta pločice stoje ravno (bez 3D sloja): Chrome inače seče sliku na naličju i crta je mutnije
    const front = async () => {
      if (state) return;
      state = 1; bw.classList.add("is-k");
      await spin(true);
      if (state === 1) { state = 2; bw.classList.add("is-flat2"); }
    };
    if (reduce) {
      T.forEach((t, i) => { t.style.transform = "rotateY(180deg)"; bk[i].tabIndex = 0; });
      state = 2; bw.classList.add("is-k", "is-flat2");
    } else (ROOT.dataset.in === "fly" ? revealed.then(() => wait(1000)) : ROOT.dataset.in === "punch" ? wait(1400) : wait(650)).then(front);
    home = async () => {                                   // pre leta nazad: znakovi se okrenu u lica sa zida
      const was = state;
      state = 3;
      if (!was) return;
      T.forEach((t) => t.getAnimations().forEach((x) => x.cancel()));
      bw.classList.remove("is-flat2", "is-k");
      await spin(false);
    };
  } else if (bw && !reduce) {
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

  // telefon: scena stoji između gornje trake i teksta pri dnu (tekst ima stalnu visinu, t.css)
  const zone = () => {
    const t = $(".bar__mark").getBoundingClientRect().bottom + 10, b = Math.max(t + 140, $(".led__info").getBoundingClientRect().top - 14);
    return { top: t, bot: b, h: b - t, cy: (t + b) / 2 };
  };
  // potez prstom levo ili desno menja rad; dodir bez poteza ostaje običan klik
  let swiped = 0;
  const swipe = (el, fn, skip) => {
    let p = null;
    el.addEventListener("pointerdown", (e) => { p = e.pointerType === "mouse" || (skip && e.target.closest(skip)) ? null : { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId }; });
    el.addEventListener("pointerup", (e) => {
      if (!p || e.pointerId !== p.id) return;
      const dx = e.clientX - p.x, dy = e.clientY - p.y, dt = performance.now() - p.t;
      p = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3 && dt < 800) { swiped = performance.now(); fn(dx < 0 ? 1 : -1); }
    });
    el.addEventListener("pointercancel", () => (p = null));
  };
  const tapped = () => performance.now() - swiped > 450;   // klik odmah posle poteza se ne računa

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
  swipe(dlg, (d) => small() && step(d), ".sc__side, .cine__ctl, .sc__scroll, .is-scrub, video[controls], iframe, button");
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
    const two = !!(w.mv.h && w.mv.v), f0 = at && w.mv[at.f] ? at.f : small() && w.mv.v ? "v" : (w.mv.h ? "h" : "v");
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
      // telefon: prozor se skroluje, pa film uzima visinu ekrana i ostavlja naslov da viri ispod
      const ah = small() ? innerHeight - parseFloat(cs.paddingTop) - ctl.offsetHeight - 16 - 132
        : st.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - ctl.offsetHeight - 16;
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
    let was = "";
    const tick = () => {
      if (!el.isConnected) return;
      const v = rf.v;
      // DOM se dira samo kad se nešto promeni (sat ide u sekundama, klizač u hiljaditim delovima)
      const now = v.duration ? `${mmss(v.currentTime)} / ${mmss(v.duration)}|${drag ? "" : Math.round((v.currentTime / v.duration) * 1000)}|${v.paused}` : `|${v.paused}`;
      if (now !== was) {
        was = now;
        if (v.duration) { tm.textContent = `${mmss(v.currentTime)} / ${mmss(v.duration)}`; if (!drag) sk.value = Math.round((v.currentTime / v.duration) * 1000); }
        pp.classList.toggle("is-on", !v.paused);
        pp.setAttribute("aria-label", v.paused ? "Play" : "Pause");
      }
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

  /* ---------- Motion: zakrivljen LED zid iz studija ---------- */
  // Radovi su moduli zida (kratak loop, nikad veći od fajla). Izabrani rad izađe sa zida na glavni ekran,
  // gde ide pravi fajl u punom kvalitetu. Program ide sam, rad za radom; strelice, točkić i klik biraju.
  const led = $(".led");
  if (led) {
    const room = $(".led__room", led), ring = $(".led__ring", led), mon = $(".led__mon"), scr = $(".led__scr", mon);
    const scout = $(".led__scout", mon), still = $(".led__still", mon), cv = $(".led__glow canvas", led), g2 = cv.getContext("2d");
    const hv = { h: $(".mv__h", mon), v: $(".mv__v", mon) };
    const fmt = $(".led__acts .fmt"), meta = $(".led__meta"), kEl = $(".led__k"), tEl = $(".led__t"), lEl = $(".led__line");
    const N = W.length, COP = 2;
    for (let c = 1; c < COP; c++) for (const b of $$(".led__p", ring).slice(0, N)) {
      const x = b.cloneNode(true);
      x.tabIndex = -1; x.setAttribute("aria-hidden", "true");
      ring.append(x);
    }
    const P = $$(".led__p", ring).map((el) => ({ el, n: +el.dataset.n, a: 0, v: null }));
    let R = 1000, rot = 0, cur = -1, act = null, on = false, seen = true, held = false, rf = null;

    const MH = () => (small() ? zone().h : Math.min(innerHeight * 0.54, 1080));   // visina glavnog ekrana (telefon: cela scena)
    let want = "";                                         // telefon: film kreće uspravno gde postoji; posle bira gost
    // geometrija: moduli jedan do drugog po krugu; prednji deo zida je dublje u sceni, ivice su u ravni ekrana
    const lay = () => {
      led.style.setProperty("--mh", `${MH()}px`);
      if (!small()) { led.style.removeProperty("--cy"); led.style.removeProperty("--my"); led.classList.remove("is-strip"); }
      const ph = parseFloat(getComputedStyle(P[0].el).height), gap = ph * 0.05;
      const ws = P.map((p) => { const [a, b] = getComputedStyle(p.el).getPropertyValue("--ar").split("/").map(Number); return (ph * a) / b; });
      const tot = ws.reduce((s, w) => s + w + gap, 0);
      R = tot / (2 * Math.PI);
      let s = 0;
      P.forEach((p, j) => { p.a = ((s + ws[j] / 2) / R) * (180 / Math.PI); s += ws[j] + gap; });
      const pv = Math.max(900, innerWidth * 0.95), D = pv * 0.42;
      room.style.perspective = `${pv}px`;
      ring.style.setProperty("--T", `${R - D}px`);
      P.forEach((p) => (p.el.style.transform = `translate(-50%, -50%) rotateY(${p.a}deg) translateZ(${-R}px)`));
      place();
    };
    const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
    // vidljivost i loopovi: samo moduli koji se vide rade; prednji (onaj na ekranu) je prazan
    function place() {
      ring.style.transform = `translateZ(var(--T)) rotateY(${-rot}deg)`;
      for (const p of P) {
        const d = Math.abs(wrap(p.a - rot));
        p.el.classList.toggle("is-far", d > 62);
        p.el.style.setProperty("--d", (d / 60).toFixed(3));
        const w = W[p.n];
        if (w.type !== "video" || reduce) continue;
        if (d < 48 && p !== act) {
          if (!p.v) {
            p.v = Object.assign(document.createElement("video"), { muted: true, loop: true, playsInline: true, preload: "auto", poster: `../m/${w.card}`, src: `../m/${w.id}-loop.mp4` });
            p.v.setAttribute("aria-hidden", "true");
            p.el.append(p.v);
          }
          if (p.v.paused && seen && !document.hidden) p.v.play().catch(() => {});
        } else if (p.v && !p.v.paused) p.v.pause();
      }
    }
    // okret zida do modula j (najkraćim putem), meko kao kran kamere
    let anim = 0;
    const spin = (to, ms = 1100) => new Promise((res) => {
      cancelAnimationFrame(anim);
      const from = rot, dd = wrap(to - from), t0 = performance.now();
      const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
      const st = (now) => {
        const k = reduce ? 1 : Math.min(1, (now - t0) / ms);
        rot = from + dd * ease(k);
        place();
        if (k < 1) anim = requestAnimationFrame(st); else { rot = to; place(); res(); }
      };
      anim = requestAnimationFrame(st);
    });

    // glavni ekran: veličina po formatu, nikad veća od fajla
    const src = (w, f) => (w.mv ? (w.mv[f] ? `../m/${w.mv[f]}` : "") : w.type === "video" && (f === "v") === w.h > w.w ? `../m/${w.id}.mp4` : "");
    const nat = (w, f) => (w.type === "yt" ? w.sw || 640 : w.mv ? (f === "h" ? 1920 : 1080) : w.w);
    function fit(f) {
      const w = cur > -1 ? W[cur] : null;
      const ar = !w ? 16 / 9 : w.type === "yt" || !w.mv ? (f === "v" ? 9 / 16 : w.type === "yt" ? 16 / 9 : w.w / w.h) : f === "h" ? 16 / 9 : 9 / 16;
      const H = MH();
      const wd = small() ? Math.min((H - 6) * ar, w ? nat(w, f) : 1920, innerWidth - 32) : Math.min(H * ar, w ? nat(w, f) : 1920, innerWidth * 0.8);
      mon.style.width = `${wd}px`; mon.style.height = `${wd / ar}px`;
      if (small()) {
        // telefon: uspravan film ispuni scenu, a zid viri sa strane; položen film stoji uz tekst, a zid je traka iznad njega
        const z = zone(), hg = wd / ar, strip = hg < z.h * 0.62;
        led.style.setProperty("--my", `${strip ? z.bot - hg / 2 - 2 : z.cy}px`);
        led.style.setProperty("--cy", `${strip ? z.top + (z.h - hg - 12) / 2 : z.cy}px`);
        led.classList.toggle("is-strip", strip);
      }
    }
    const play = () => {
      if (!rf || cur < 0) return;
      const v = rf.v;
      seen && !held && !reduce && !document.hidden ? v.play().catch(() => {}) : v.pause();
    };
    const fmtShow = (w) => {
      const two = w.mv && w.mv.h && w.mv.v;
      fmt.hidden = !two;
      fmtSync(fmt, mon.dataset.f);
    };
    async function show(n, j) {
      n = (n + N) % N;
      const w = W[n];
      if (act) act.el.classList.remove("is-out");
      act = j != null ? P[j] : P.filter((p) => p.n === n).reduce((a, b) => (Math.abs(wrap(b.a - rot)) < Math.abs(wrap(a.a - rot)) ? b : a));
      act.el.classList.add("is-out");
      if (act.v) act.v.pause();
      cur = n;
      // tekst: stari izađe, novi uđe
      meta.classList.add("is-swap");
      setTimeout(() => {
        kEl.textContent = [w.kind, w.dur].filter(Boolean).join(" · ");
        tEl.textContent = w.title.split(" — ")[0];
        lEl.textContent = w.line || w.idea || "";
        meta.classList.remove("is-swap");
      }, reduce ? 0 : 260);
      // ekran: pravi fajl u formatu koji je bio izabran (ako ga rad ima)
      let f = small() ? want || "v" : mon.dataset.f;
      if (!src(w, f)) f = src(w, "h") ? "h" : src(w, "v") ? "v" : "h";
      for (const v of Object.values(hv)) { v.pause(); v.removeAttribute("src"); v.load(); }
      mon.dataset.f = f; scr.dataset.f = f;
      mon.classList.toggle("is-still", w.type !== "video");
      if (w.type === "video") {
        for (const t of ["h", "v"]) {
          const s = src(w, t), v = hv[t];
          if (s) { v.src = s; v.poster = w.mv ? s.replace(".mp4", ".webp") : `../m/${w.card}`; v.preload = t === f ? "auto" : "metadata"; }
        }
        rf = reframe(scr, hv.h, hv.v, fit, mon);
      } else {
        rf = null;
        still.src = `../m/${w.still || w.card}`;
      }
      fit(f);
      fmtShow(w);
      spin(act.a);
      play();
    }
    for (const v of Object.values(hv)) v.addEventListener("ended", () => rf && v === rf.v && on && !held && show(cur + 1));
    // fotografija rada (YouTube): stoji 7 s, pa program ide dalje
    let stillT = 0;
    const stillGo = () => { clearTimeout(stillT); if (cur > -1 && W[cur].type !== "video") stillT = setTimeout(() => on && !held && show(cur + 1), 7000); };
    new MutationObserver(stillGo).observe(mon, { attributes: true, attributeFilter: ["class"] });

    // ambijent: boje sa ekrana obasjaju studio iza zida i pod
    // (tajmer od 140 ms umesto petlje na svaki kadar: isto osvežavanje, bez rada u svakom kadru)
    const glow = () => {
      if (document.hidden) return;
      const s = cur < 0 ? scout : rf ? rf.v : still;
      try { if ((s.readyState >= 2 || s.complete) && !(s.tagName === "VIDEO" && s.paused && cur > -1 && !s.currentTime)) g2.drawImage(s, 0, 0, cv.width, cv.height); } catch {}
    };
    if (!reduce) setInterval(glow, 140);

    const begin = () => {
      if (on) return;
      on = true;
      show(0);
      const cut = () => { mon.classList.add("is-prog"); scout.pause(); };
      if (reduce || !rf) cut(); else rf.v.addEventListener("playing", cut, { once: true });
    };
    const go = (d) => { if (!on) begin(); else show(cur + d); };
    for (const p of P) p.el.addEventListener("click", () => {
      if (!on) { on = true; mon.classList.add("is-prog"); scout.pause(); }
      show(p.n, P.indexOf(p));
    });
    $$(".led__nav button").forEach((b) => b.addEventListener("click", () => go(+b.dataset.d)));
    addEventListener("keydown", (e) => {
      if (dlg.open || e.target.closest("input, textarea")) return;
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    });
    // točkić: jedan pokret = jedan rad
    let acc = 0, cool = 0;
    led.addEventListener("wheel", (e) => {
      e.preventDefault();
      if (performance.now() < cool) return;
      acc += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(acc) > 40) { go(Math.sign(acc)); acc = 0; cool = performance.now() + 700; }
    }, { passive: false });
    for (const b of $$("button", fmt)) b.addEventListener("click", async () => { if (rf) fmtSync(fmt, (want = await rf.set(b.dataset.f))); });
    swipe(led.parentElement, (d) => small() && go(d), ".led__acts");
    const watch = () => {
      if (!on) begin();
      cineAt = rf ? { t: rf.v.currentTime, f: rf.f } : null;
      open(cur);
    };
    $(".mv__watch").addEventListener("click", watch);
    $(".led__open").addEventListener("click", () => tapped() && watch());
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; play(); place(); }, { threshold: 0.2 }).observe(led);
    document.addEventListener("visibilitychange", () => { play(); place(); });
    dlg.addEventListener("sc-open", () => { held = true; play(); clearTimeout(stillT); });
    dlg.addEventListener("close", () => { held = false; play(); stillGo(); });
    addEventListener("resize", () => { lay(); fit(mon.dataset.f); });

    lay();
    fit("h");
    // ulaz: ekran sa kog je kamera sletela ostane, zid se upali modul po modul od sredine, pa krene program
    const boot = () => { P.forEach((p) => p.el.style.setProperty("--i", Math.abs(wrap(p.a - rot)) / 12)); led.classList.add("is-on"); };
    if (ROOT.dataset.in === "fly") revealed.then(() => { setTimeout(boot, 250); setTimeout(begin, 2600); });
    else { boot(); setTimeout(begin, 900); }
    // ← Studio: zid se ugasi, ekran se vrati na snimak iz studija u 16:9, pa ode nazad u stanicu
    homes.push(async () => {
      held = true; clearTimeout(stillT);
      if (rf) rf.v.pause();
      led.classList.remove("is-on");
      mon.classList.remove("is-prog", "is-still");
      cur = -1; mon.dataset.f = "h"; fit("h");
      scout.play().catch(() => {});
      await wait(450);
    });
  }

  // UI/UX: stakleni ekrani. Proizvod na prednjem ekranu je živ prototip (pravi interfejs, ne slika),
  // ostali lebde iza njega; klik na stakleni ekran ga dovede napred. APSIS ima i telefon pored ekrana.
  const ux = $(".ux");
  if (ux) {
    const U = JSON.parse($("#ux").textContent);
    const room = $(".ux__room", ux), scr = $(".ux__scr", ux), live = $(".ux__live", scr), poster = $(".ux__poster", scr), intro = $(".ux__intro", scr);
    const phone = $(".ux__phone", ux), pscr = $(".ux__pscr", phone), P = $$(".ux__p", ux);
    const meta = $(".ux__info .led__meta"), kEl = $(".led__k", meta), tEl = $(".led__t", meta), lEl = $(".led__line", meta), yEl = $(".ux__try span", meta), links = $(".ux__links");
    const DW = 1440, DH = 900, PW = 390, PH = 844;
    let cur = -1, on = false, G = {}, tk = 0;
    // stigao direktno (ne preletom iz studija): ekran je od starta u svom obliku, bez pretvaranja 16:9 -> 16:10 (pomeranje strane)
    let direct = ROOT.dataset.in !== "fly";
    const esc2 = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

    // geometrija: ekran 16:10 do 1440 px; prototip se crta u svojoj veličini i samo umanjuje (nikad uveća)
    function lay() {
      // ekran stoji između naslova i teksta ispod njega: na niskom prozoru se smanji, ne podvlači se pod tekst
      // telefon: ekran je cela širina i stoji uz tekst; ostali interfejsi su red staklenih ekrana iznad njega
      const sm = small(), z = sm && zone();
      const w = sm ? Math.min(innerWidth - 32, z.h * 0.58 * 1.6, DW) : Math.min(Math.min(innerHeight - 410, innerHeight * 0.6, DH) * 1.6, innerWidth * 0.6, DW), h = w / 1.6;
      const cx = innerWidth / 2, cy = sm ? z.bot - h / 2 - 2 : (140 + innerHeight - 250) / 2;
      // APSIS prima svoju veličinu kroz ?w=&h= (ispod 72 % crta manji ekran umesto sitnijih slova); ACCORD sam umanjuje 1440×900
      const q = cur > -1 && U[cur].q, s = q ? Math.min(1, Math.max(w / DW, 0.72)) : Math.min(1, w / DW);
      const ph = Math.min(h * 0.9, PH * 0.9), ps = ph / PH, pw = PW * ps;   // telefon je malo bliže kameri: ni tada ne sme preko svoje veličine
      const sh = !sm && cur > -1 && U[cur].phone ? pw * 0.42 : 0;
      G = { cx, cy, w, h, s, ph, pw, ps, sh };
      if (sm) { const k = Math.min(0.47, (z.h - h - 44) / h); G.k = k; G.up = z.top + (z.h - h - 12) / 2 - cy; }
      const pv = Math.max(1000, innerWidth * 0.9);
      ux.style.perspective = `${pv}px`;
      ux.style.setProperty("--cy", `${cy}px`);
      scr.style.width = `${w}px`;
      scr.style.height = `${cur < 0 && !direct ? (w * 9) / 16 : h}px`;
      scr.style.setProperty("--x", `${-sh}px`);
      live.style.setProperty("--s", s);
      live.style.setProperty("--lw", `${w / s}px`);
      live.style.setProperty("--lh", `${h / s}px`);
      phone.style.width = `${pw}px`; phone.style.height = `${ph}px`;
      phone.style.left = `${cx - sh + w / 2 - pw * 0.3}px`;
      phone.style.top = `${cy + h / 2 - ph * 0.94}px`;
      pscr.style.setProperty("--s", ps);
      place();
    }
    // stakleni ekrani: aktivni je na mestu glavnog ekrana (i nestane kad se ekran upali), ostali lebde levo i desno u dubini
    function place() {
      const { w, h, sh } = G, n = U.length;
      P.forEach((p, i) => {
        p.style.width = `${w}px`; p.style.height = `${h}px`;
        const d = ((i - Math.max(cur, 0) + n + 1) % n) - 1;   // -1 levo, 0 napred, 1 desno
        p.dataset.d = d;
        p.style.transform = d === 0
          ? `translate(-50%, -50%) translateX(${-sh}px)`
          : small()
            ? `translate(-50%, -50%) translate(${(d < 0 ? -0.255 : d === 1 ? 0.255 : 0.765) * innerWidth}px, ${G.up}px) scale(${G.k}) rotateY(${-Math.sign(d) * 12}deg)`
            : `translate(-50%, -50%) translateX(${d * w * 0.98}px) translateZ(${-w * 0.85}px) rotateY(${-d * 30}deg)`;
        p.tabIndex = d === 0 ? -1 : 0;
      });
    }

    function frame(u, box, wdt, hgt, title) {
      const f = document.createElement("iframe");
      f.src = u.q ? `${u.live}?w=${Math.round(wdt)}&h=${Math.round(hgt)}` : u.live; f.title = title; f.loading = "eager";
      f.width = wdt; f.height = hgt;
      box.append(f);
      return f;
    }
    async function show(n) {
      n = (n + U.length) % U.length;
      if (n === cur) return;
      const t = ++tk, u = U[n], first = cur < 0;
      cur = n;
      ux.style.setProperty("--c", u.glow);
      ux.classList.toggle("is-phone", !!u.phone);
      scr.classList.add("is-prog");
      live.classList.remove("is-live");
      phone.classList.remove("is-live");
      meta.classList.add("is-swap");
      setTimeout(() => {
        kEl.textContent = u.kind; tEl.textContent = u.t; lEl.textContent = u.line; yEl.textContent = u.tryit;
        meta.classList.remove("is-swap");
      }, reduce ? 0 : 260);
      // telefon: na ekranu je snimak interfejsa, a dugme otvara pravi prototip preko celog ekrana
      const sm = small(), lab = (l, href) => (sm && href.startsWith("../ui/") ? "Try it live" : l);
      links.innerHTML = u.links.map(([l, href, out]) => `<a class="ux__a" href="${href}"${out ? ' target="_blank" rel="noopener"' : ""}>${esc2(lab(l, href))} <span aria-hidden="true">${out ? "↗" : "→"}</span></a>`).join("")
        + (u.shots.length ? `<span class="ux__shots">${u.shots.map((k) => `<button type="button" data-w="${k}" aria-label="${esc2(W[k].title)}"><img src="../m/${W[k].card}" alt="" decoding="async"></button>`).join("")}</span>` : "");
      for (const b of $$(".ux__shots button", links)) b.addEventListener("click", () => open(+b.dataset.w));
      lay();
      if (first) intro.pause();
      // staklo dolazi napred, pa se ekran upali: prvo snimak ekrana, pa pravi interfejs kad se učita
      poster.src = u.poster;
      for (const f of $$("iframe, .ux__scroll", scr)) f.remove();
      for (const f of $$("iframe", pscr)) f.remove();
      await wait(reduce ? 0 : 650);
      if (t !== tk) return;
      if (u.scroll) {
        const d = document.createElement("div");
        d.className = "ux__scroll"; d.tabIndex = 0; d.setAttribute("aria-label", `${u.t}: scroll the page`);
        d.innerHTML = Array.from({ length: u.parts }, (_, k) => `<img src="../m/${u.scroll}-s${k}.webp" alt=""${k > 1 ? ' loading="lazy"' : ""}>`).join("");
        live.append(d);
        live.classList.add("is-live");
      } else if (!sm) {
        const f = frame(u, live, G.w / G.s, G.h / G.s, `${u.t}: live prototype`);
        f.addEventListener("load", () => t === tk && setTimeout(() => live.classList.add("is-live"), 150), { once: true });
      }
      if (u.phone && !sm) {
        await wait(reduce ? 0 : 350);
        if (t !== tk) return;
        const f = frame(u, pscr, PW, PH, `${u.t} on a phone: live prototype`);
        f.addEventListener("load", () => t === tk && setTimeout(() => phone.classList.add("is-live"), 200), { once: true });
      }
    }
    const begin = () => { if (!on) { on = true; show(0); } };
    const go = (d) => (on ? show(cur + d) : begin());
    P.forEach((p, i) => p.addEventListener("click", () => { on = true; show(i); }));
    swipe(ux.parentElement, (d) => small() && go(d), ".led__acts");
    scr.addEventListener("click", (e) => { if (small() && tapped() && on && !e.target.closest(".ux__scroll")) $(".ux__a", links)?.click(); });
    $$(".ux__info .led__nav button").forEach((b) => b.addEventListener("click", () => go(+b.dataset.d)));
    addEventListener("keydown", (e) => {
      if (dlg.open || e.target.closest("input, textarea, .ux__scroll")) return;
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    });
    // točkić van ekrana menja proizvod; na ekranu skroluje sam interfejs
    let acc = 0, cool = 0;
    ux.addEventListener("wheel", (e) => {
      if (e.target.closest(".ux__scroll")) return;
      e.preventDefault();
      if (performance.now() < cool) return;
      acc += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(acc) > 40) { go(Math.sign(acc)); acc = 0; cool = performance.now() + 900; }
    }, { passive: false });
    // staklo lebdi za mišem; kad je miš na ekranu koji se koristi, sve stoji mirno
    if (!reduce) {
      let tx = 0, ty = 0, rx = 0, ry = 0, tr = 0;
      const kick = () => { if (!tr) tr = requestAnimationFrame(tilt); };
      ux.addEventListener("pointermove", (e) => {
        if (e.pointerType !== "mouse") return;
        const still = e.target.closest(".ux__scr, .ux__phone");
        tx = still ? 0 : (e.clientX / innerWidth - 0.5) * 5;
        ty = still ? 0 : (e.clientY / innerHeight - 0.5) * -3;
        kick();
      });
      ux.addEventListener("pointerleave", () => { tx = ty = 0; kick(); });
      // petlja radi samo dok se staklo pomera; kad stigne do miša, stane
      const tilt = () => {
        rx += (ty - rx) * 0.06; ry += (tx - ry) * 0.06;
        const done = Math.abs(ty - rx) < 0.002 && Math.abs(tx - ry) < 0.002;
        if (done) { rx = ty; ry = tx; }
        room.style.transform = `rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg)`;
        tr = done ? 0 : requestAnimationFrame(tilt);
      };
    }
    addEventListener("resize", lay);
    lay();
    const boot = () => ux.classList.add("is-on");
    if (ROOT.dataset.in === "fly") revealed.then(() => { setTimeout(boot, 250); setTimeout(begin, 1900); });
    else { boot(); setTimeout(begin, 700); }
    homes.push(async () => {
      tk++;
      for (const f of $$("iframe, .ux__scroll", ux)) f.remove();
      ux.classList.remove("is-on", "is-phone");
      scr.classList.remove("is-prog");
      live.classList.remove("is-live");
      direct = false;                                      // nazad u studio: ekran se vrati u 16:9 za prelet
      cur = -1; lay();
      intro.play().catch(() => {});
      await wait(450);
    });
  }

  // AI Video: „Signal“. Film na ekranu, kadrovi njegove priče vise oko ekrana u mraku. Kadar koji je sada
  // na ekranu se upali; klik na kadar vrti film na taj trenutak kroz šum signala. Drugi film je drugi kanal.
  const sig = $(".sig");
  if (sig) {
    const A = JSON.parse($("#sig").textContent);
    const air = $(".sig__air", sig), scr = $(".sig__scr", sig), v = $(".sig__v", scr), intro = $(".sig__intro", scr);
    const cv = $(".sig__glow canvas", sig), g2 = cv.getContext("2d");
    const meta = $(".sig__info .led__meta"), kEl = $(".led__k", meta), tEl = $(".led__t", meta), lEl = $(".led__line", meta);
    const snd = $(".sig__snd"), sndL = $("span", snd);
    let cur = -1, on = false, tk = 0, F = [], now = -1, G = {};
    let direct = ROOT.dataset.in !== "fly";              // kao UI/UX: bez preleta ekran je od starta u obliku prvog filma
    v.loop = true;

    // ekran stoji između naslova i teksta ispod njega; nikad veći od fajla (1920)
    function lay() {
      const sm = small(), z = sm && zone();
      const cx = innerWidth / 2, cy = sm ? z.cy : (140 + innerHeight - 250) / 2, ah = sm ? z.h : Math.max(220, innerHeight - 410);
      const ar = cur < 0 ? (direct ? A[0].ar : 16 / 9) : A[cur].ar;
      let w, h;
      if (ar > 1) { w = Math.min(sm ? innerWidth - 32 : innerWidth * 0.56, 1920, ah * ar); h = w / ar; }
      else { h = Math.min(ah * (sm ? 0.9 : 0.96), 1920); w = h * ar; }
      G = { cx, cy, w, h, z };
      sig.style.setProperty("--cy", `${cy}px`);
      scr.style.width = `${w}px`; scr.style.height = `${h}px`;
      // film je 16:9 sa trakama: video se raširi tako da 2.39 slika popuni ekran
      if (cur > -1 && A[cur].crop) { v.style.width = `${w}px`; v.style.height = `${(w * 9) / 16}px`; }
      else { v.style.width = v.style.height = "100%"; }
      place();
    }
    // mesta u vazduhu: pet kadrova levo, pet desno, na različitoj dubini (z 0 blizu, 1 daleko)
    // [vodoravno od ivice ekrana (minus = zalazi iza ekrana), visina, dubina, veličina, nagib]
    const SL = [[0.42, 0.0, 0.55, 0.85, -2], [-0.02, 0.25, 0.05, 1.15, 1.5], [0.86, 0.44, 0.9, 0.7, -1], [-0.14, 0.68, 0.35, 0.95, 2], [0.58, 0.99, 0.6, 0.8, -1.5]];
    const SR = [[0.08, 0.0, 0.35, 1.0, 1.5], [0.9, 0.2, 0.8, 0.75, -2], [-0.12, 0.47, 0.15, 1.1, 1], [0.72, 0.72, 0.5, 0.9, -1.5], [0.22, 0.99, 0.25, 1.0, 2]];
    // telefon, položen film: pet kadrova iznad ekrana i pet ispod [vodoravno po širini ekrana, visina u pojasu, dubina, veličina, nagib]
    const ST = [[0.2, 0.1, 0.5, 0.85, -2], [0.8, 0.0, 0.8, 0.75, 1.5], [0.52, 0.46, 0.1, 1.1, 1], [0.15, 0.9, 0.35, 0.95, 2], [0.85, 0.84, 0.6, 0.85, -1.5]];
    const SB = [[0.16, 0.08, 0.35, 0.95, 1.5], [0.84, 0.16, 0.6, 0.85, -2], [0.48, 0.52, 0.1, 1.1, -1], [0.82, 1.0, 0.4, 0.9, 1.5], [0.2, 0.94, 0.8, 0.75, -1.5]];
    function place() {
      if (cur < 0) return;
      const a = A[cur], { cx, w } = G;
      if (small()) {
        const { z, cy, h } = G, wide = a.ar > 1;
        const fw = wide ? Math.min(150, innerWidth * 0.3) : Math.min(64, Math.max(44, (innerWidth - w) / 2 - 6)), fh = fw / a.ar;
        F.forEach((f, i) => {
          const A1 = i < 5, [fx, fy, zz, k, rz] = (wide ? (A1 ? ST : SB) : (A1 ? SL : SR))[i % 5];
          const W2 = fw * k, H2 = fh * k;
          let x, y;
          if (wide) {
            const t0 = A1 ? z.top + fh / 2 : cy + h / 2 + 12 + fh / 2, t1 = A1 ? cy - h / 2 - 12 - fh / 2 : z.bot - fh / 2;
            x = fx * innerWidth - W2 / 2; y = t0 + fy * Math.max(0, t1 - t0) - H2 / 2;
          } else {
            const side = (innerWidth - w) / 4, t0 = z.top + fh / 2, t1 = z.bot - fh / 2;
            x = (A1 ? side : innerWidth - side) + (A1 ? -1 : 1) * (fx - 0.4) * 10 - W2 / 2; y = t0 + fy * Math.max(0, t1 - t0) - H2 / 2;
          }
          f.style.width = `${W2}px`; f.style.height = `${H2}px`; f.style.setProperty("--rz", `${rz}deg`);
          f.style.setProperty("--x", `${x.toFixed(1)}px`); f.style.setProperty("--y", `${y.toFixed(1)}px`);
          f.style.setProperty("--z", zz * 0.7); f.style.setProperty("--ry", `${(wide ? fx < 0.5 : A1) ? 12 : -12}deg`);
        });
        return;
      }
      const fw = a.ar > 1 ? Math.min(300, Math.max(150, innerWidth * 0.13)) : Math.min(150, Math.max(84, (innerHeight - 410) * 0.3));
      const fh = fw / a.ar;
      const top = 160 + fh / 2, bot = innerHeight - 260 - fh / 2;
      const edge = w / 2 + 34 + fw / 2, outer = cx - 36 - fw / 2;
      F.forEach((f, i) => {
        const L = i < 5, [fx, fy, z, k, rz] = (L ? SL : SR)[i % 5];
        const off = edge + fx * Math.max(120, outer - edge), W2 = fw * k, H2 = fh * k;
        const x = cx + (L ? -off : off) - W2 / 2, y = top + fy * Math.max(0, bot - top) - H2 / 2;
        f.style.width = `${W2}px`; f.style.height = `${H2}px`; f.style.setProperty("--rz", `${rz}deg`);
        f.style.setProperty("--x", `${x.toFixed(1)}px`); f.style.setProperty("--y", `${y.toFixed(1)}px`);
        f.style.setProperty("--z", z); f.style.setProperty("--ry", `${L ? 16 : -16}deg`);
      });
    }
    function drop(list) {
      for (const f of list) {
        f.classList.add("is-out"); f.classList.remove("is-in", "is-now");
        setTimeout(() => f.parentNode && f.parentNode.removeChild(f), 800);
      }
    }
    function frames(n) {
      const a = A[n];
      drop(F);
      F = a.beats.map((t, i) => {
        const b = document.createElement("button");
        b.type = "button"; b.className = "sig__f";
        b.setAttribute("aria-label", `${a.t}: jump to ${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`);
        b.style.setProperty("--dl", `${reduce ? 0 : 120 + i * 70}ms`);
        b.style.setProperty("--ad", `${-i * 1.3}s`);
        b.innerHTML = `<img src="../m/ai${a.id}-${i}.webp" alt="" decoding="async">`;
        b.addEventListener("click", () => tune(() => { v.currentTime = t; v.play().catch(() => {}); }));
        air.append(b);
        return b;
      });
      now = -1;
      place();
      requestAnimationFrame(() => requestAnimationFrame(() => F.forEach((f) => f.classList.add("is-in"))));
    }
    // šum signala: kanal se hvata, pa slika dolazi
    let tuneT;
    function tune(fn) {
      clearTimeout(tuneT);
      scr.classList.add("is-tune");
      setTimeout(fn, reduce ? 0 : 200);
      tuneT = setTimeout(() => scr.classList.remove("is-tune"), reduce ? 0 : 520);
    }
    function mark() {
      if (cur < 0) return;
      const b = A[cur].beats, t = v.currentTime + 0.15;
      let k = -1;
      for (let i = 0; i < b.length; i++) if (b[i] <= t) k = i;
      if (k === now) return;
      if (F[now]) F[now].classList.remove("is-now");
      now = k;
      if (F[k]) F[k].classList.add("is-now");
    }
    v.addEventListener("timeupdate", mark);

    function show(n) {
      n = (n + A.length) % A.length;
      if (n === cur) return;
      const t = ++tk, a = A[n], first = cur < 0;
      cur = n;
      sig.style.setProperty("--c", a.glow);
      meta.classList.add("is-swap");
      setTimeout(() => { kEl.textContent = a.kind; tEl.textContent = a.t; lEl.textContent = a.line; meta.classList.remove("is-swap"); }, reduce ? 0 : 260);
      tune(() => {
        if (t !== tk) return;
        scr.classList.add("is-prog");
        if (first) intro.pause();
        v.src = a.src + (a.start ? `#t=${a.start}` : ""); v.poster = a.poster;   // start: preskoči crni uvod filma (petlja posle ide od 0) v.muted = snd.getAttribute("aria-pressed") !== "true";
        v.play().catch(() => {});
      });
      lay();
      frames(n);
    }
    const begin = () => { if (!on) { on = true; show(0); } };
    const go = (d) => (on ? show(cur + d) : begin());
    $$(".sig__info .led__nav button").forEach((b) => b.addEventListener("click", () => go(+b.dataset.d)));
    snd.addEventListener("click", () => {
      const s = snd.getAttribute("aria-pressed") !== "true";
      snd.setAttribute("aria-pressed", s); sndL.textContent = s ? "Sound off" : "Sound on";
      v.muted = !s;
      if (!on) begin();
    });
    $(".sig__full").addEventListener("click", () => { v.pause(); open(cur < 0 ? A[0].w : A[cur].w); });
    swipe(sig.parentElement, (d) => small() && go(d), ".led__acts");
    scr.addEventListener("click", () => small() && tapped() && on && $(".sig__full").click());
    dlg.addEventListener("close", () => { if (on) v.play().catch(() => {}); });
    addEventListener("keydown", (e) => {
      if (dlg.open || e.target.closest("input, textarea")) return;
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    });
    let acc = 0, cool = 0;
    sig.addEventListener("wheel", (e) => {
      e.preventDefault();
      if (performance.now() < cool) return;
      acc += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(acc) > 40) { go(Math.sign(acc)); acc = 0; cool = performance.now() + 1100; }
    }, { passive: false });
    // svetlo filma pada na maglu oko ekrana
    const glow = () => {
      if (document.hidden) return;
      const s = cur < 0 ? intro : v;
      try { if (s.readyState >= 2 && !s.paused) g2.drawImage(s, 0, 0, cv.width, cv.height); } catch {}
    };
    if (!reduce) setInterval(glow, 160);
    addEventListener("resize", lay);
    lay();
    const boot = () => sig.classList.add("is-on");
    if (ROOT.dataset.in === "fly") revealed.then(() => { setTimeout(boot, 250); setTimeout(begin, 1900); });
    else { boot(); setTimeout(begin, 700); }
    homes.push(async () => {
      tk++;
      v.pause();
      drop(F); F = [];
      sig.classList.remove("is-on");
      scr.classList.remove("is-prog", "is-tune");
      direct = false;
      cur = -1; lay();
      intro.play().catch(() => {});
      await wait(450);
    });
  }

  // 3D & CGI: model na postolju se vrti prevlačenjem (sa zamahom), sam se polako okreće kad ga niko ne dira.
  // Ostali radovi čekaju u mraku iza; klik spusti trenutni kroz pod i podigne izabrani.
  const tt = $(".tt");
  if (tt) {
    const A = JSON.parse($("#tt").textContent);
    const stage = $(".tt__stage", tt), lift = $(".tt__lift", tt), cv = $(".tt__cv", tt), g = cv.getContext("2d");
    const still = $(".tt__still", tt), back = $(".tt__back", tt);
    const meta = $(".tt__info .led__meta"), mk = $(".led__k", meta), mt = $(".led__t", meta), ml = $(".led__line", meta);
    const AUTO = 1 / 233;                                  // jedan krug za ~14 s (60 uglova)
    let cur = 0, pos = 0, vel = AUTO, dir = 1, drag = null, last = -1, busy = false, on = false, sw = 0;
    const B = [];                                          // ugao → ImageBitmap, samo za model na postolju
    let tok = 0;
    const lay = () => {
      const p = A[cur], w = innerWidth, h = innerHeight;
      const bot = !ROOT.classList.contains("no-bot");
      // telefon: postolje stoji uz tekst, model zauzima donje tri četvrtine scene, red ostalih je u mraku iznad njega
      const sm = small(), z = sm && zone();
      const cx = w * (sm ? 0.5 : bot ? 0.45 : 0.5), fy = sm ? z.bot - 22 : h - 250, ah = sm ? fy - z.top - 4 : fy - 130, aw = sm ? w * 0.94 : w * (bot ? 0.5 : 0.62);
      const s = Math.min(1, (sm ? ah * 0.74 : ah) / p.fh, aw / p.fw);
      sw = p.fw * s;
      const sh = p.fh * s;
      tt.style.cssText += `;--cx:${cx}px;--fy:${fy}px;--sw:${sw}px;--shh:${sh}px;--py:${fy - sh * 0.075}px`;
      const r = Math.min(devicePixelRatio || 1, p.fw / sw);
      const cw = Math.round(sw * r), ch = Math.round(sh * r);
      if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; last = -1; }
      // red iza: dalje od postolja = više i manje, kao da stoje dublje u studiju
      // kad Scout domaćin stoji desno, ceo red ide levo da ga on ne zakloni
      const SL = sm ? [[-0.31, 0.78, 1], [0, 0.82, 0.86], [0.31, 0.78, 1]]
               : bot ? [[-0.37, 0.28, 0.34], [-0.25, 0.48, 0.26], [-0.14, 0.3, 0.3]]
                     : [[-0.34, 0.3, 0.36], [-0.17, 0.42, 0.3], [0.2, 0.4, 0.3]];
      $$(".tt__b", back).forEach((b, k) => {
        const q = A[+b.dataset.i], [fx, fz, fk] = SL[k];
        const qs = (sm ? Math.min(1, (ah * 0.2) / q.fh, (w * 0.28) / q.fw) : Math.min(1, ah / q.fh, aw / q.fw)) * fk, bw = q.fw * qs, bh = q.fh * qs;
        b.style.cssText = `--w:${bw}px;--h:${bh}px;--x:${cx + fx * w - bw / 2}px;--y:${fy - ah * fz - bh}px;--dl:${0.3 + k * 0.15}s`;
      });
    };
    const fill = (b, i) => {
      const q = A[i];
      b.dataset.i = i;
      b.classList.toggle("is-flat", !q.n);
      b.setAttribute("aria-label", `Show ${q.t}`);
      $("img", b).src = q.thumb;
      $("span", b).textContent = q.t;
    };
    A.forEach((q) => { new Image().src = q.thumb; });
    // red iza ima tri mesta: u njemu stoje tri modela posle trenutnog (strelice idu kroz sve)
    const row = () => $$(".tt__b", back).forEach((b, k) => fill(b, (cur + 1 + k) % A.length));
    A.slice(1, 4).forEach((q, k) => {
      const i = k + 1;
      const b = document.createElement("button");
      b.type = "button"; b.className = "tt__b";
      b.innerHTML = '<img alt="" decoding="async"><span></span>';
      fill(b, i);
      b.addEventListener("click", () => go(+b.dataset.i, b));
      back.append(b);
    });
    // uglovi: prvo svaki 15., pa svaki 5., pa svi; dekodiraju se u veličini u kojoj se crtaju
    let ac = null;
    const load = (p) => {
      const t = ++tok;
      if (ac) ac.abort();                                  // uglovi prethodnog modela ne zauzimaju vezu
      ac = new AbortController();
      const sig = ac.signal;
      B.forEach((b) => b && b.close && b.close());
      B.length = 0;
      if (!p.n) return Promise.resolve();
      const seen = new Set(), order = [];
      for (const st of [15, 5, 1]) for (let i = 0; i < p.n; i += st) if (!seen.has(i)) { seen.add(i); order.push(i); }
      const one = async (i) => {
        const r = await fetch(`${p.base}${String(i).padStart(2, "0")}.webp`, { signal: sig });
        const bm = await createImageBitmap(await r.blob(), { resizeWidth: cv.width, resizeHeight: cv.height, resizeQuality: "high" });
        if (t !== tok) return bm.close();
        B[i] = bm;
        last = -1;
      };
      let k = 0;
      const run = async () => { while (k < order.length && t === tok) await one(order[k++]).catch(() => {}); };
      const first = one(order[k++]).catch(() => {});
      first.then(() => { for (let w = 0; w < 4; w++) run(); });
      return first;
    };
    const draw = () => {
      const p = A[cur];
      if (!p.n) return;
      const n = p.n, i = ((Math.round(pos) % n) + n) % n;
      if (i === last) return;
      let bm = B[i];
      for (let d = 1; !bm && d < n / 2; d++) bm = B[(i + d) % n] || B[(i - d + n) % n];
      if (!bm) return;
      g.clearRect(0, 0, cv.width, cv.height);
      g.drawImage(bm, 0, 0, cv.width, cv.height);
      last = B[i] ? i : -1;
    };
    let lt = 0;
    const tick = (ts) => {
      const dt = Math.min(50, ts - (lt || ts));
      lt = ts;
      if (!drag && on) {
        if (!reduce) vel += (AUTO * dir - vel) * (1 - Math.exp(-dt / 900));
        else vel = 0;
        pos += vel * dt;
      }
      draw();
      requestAnimationFrame(tick);
    };
    stage.addEventListener("pointerdown", (e) => {
      if (!A[cur].n || e.button) return;
      drag = { x: e.clientX, p: pos, t: performance.now(), q: pos, v: 0 };
      stage.setPointerCapture(e.pointerId);
      stage.classList.add("is-drag");
    });
    stage.addEventListener("pointermove", (e) => {
      if (!drag) return;
      const now = performance.now();
      pos = drag.p + (e.clientX - drag.x) * A[cur].n / (sw * 1.6);
      const dt = now - drag.t;
      if (dt > 8) { drag.v = (pos - drag.q) / dt; drag.q = pos; drag.t = now; }
    });
    const up = () => {
      if (!drag) return;
      const v = performance.now() - drag.t > 120 ? 0 : drag.v;
      vel = Math.max(-0.08, Math.min(0.08, v));
      if (Math.abs(v) > AUTO / 2) dir = Math.sign(v);
      drag = null;
      stage.classList.remove("is-drag");
    };
    stage.addEventListener("pointerup", up);
    stage.addEventListener("pointercancel", up);
    const show = (i) => {
      const p = A[i];
      cur = i; pos = 0; vel = AUTO * dir; last = -1;
      tt.style.setProperty("--c", p.glow);
      tt.classList.toggle("is-still", !p.n);
      stage.setAttribute("aria-label", p.n ? `${p.t}. Drag to turn.` : p.t);
      if (!p.n) { still.src = p.still; still.width = p.fw; still.height = p.fh; }
      mk.textContent = p.kind; mt.textContent = p.t; ml.textContent = p.line;
      lay();
      return Promise.race([load(p), p.n ? wait(1500) : still.decode().catch(() => {})]);
    };
    const go = async (i, b) => {
      if (busy || i === cur || !on) return;
      busy = true;
      b = b || $(`.tt__b[data-i="${i}"]`, back);
      b && b.classList.add("is-pick");
      meta.classList.add("is-swap");
      lift.classList.add("is-down");
      await wait(reduce ? 0 : 520);
      await show(i);
      if (b) b.classList.remove("is-pick");
      row(); lay();
      draw();
      lift.classList.remove("is-down");
      meta.classList.remove("is-swap");
      await wait(reduce ? 0 : 700);
      busy = false;
    };
    for (const b of $$(".tt__info .led__nav button")) b.addEventListener("click", () => go((cur + +b.dataset.d + A.length) % A.length));
    $(".tt__full").addEventListener("click", () => open(A[cur].w));
    addEventListener("keydown", (e) => {
      if (dlg.open || e.target.closest("input, textarea")) return;
      if (e.key === "ArrowRight") go((cur + 1) % A.length);
      if (e.key === "ArrowLeft") go((cur - 1 + A.length) % A.length);
    });
    let acc = 0, cool = 0;
    tt.addEventListener("wheel", (e) => {
      e.preventDefault();
      if (performance.now() < cool) return;
      acc += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (Math.abs(acc) > 40) { go((cur + Math.sign(acc) + A.length) % A.length); acc = 0; cool = performance.now() + 1500; }
    }, { passive: false });
    addEventListener("resize", () => { lay(); });
    const first = show(0);
    requestAnimationFrame(tick);
    // dolazak: posle udarca se model podigne kroz pod, kad Scout skoči
    const boot = async () => { await Promise.race([first, wait(1200)]); draw(); tt.classList.add("is-on"); on = true; };
    if (ROOT.dataset.in === "punch") revealed.then(() => setTimeout(boot, 380));
    else boot();
    homes.push(async () => {
      on = false;
      tt.classList.remove("is-on");
      await wait(reduce ? 0 : 520);
    });
  }

  // direktan link na rad: /motion/#2
  const h = +location.hash.slice(1);
  const at = W.findIndex((w) => w.id === h);
  if (location.hash && at > -1) open(at);
}


// Google Analytics: isti tag kao stari sajt (G-B4G8NFN85M). Učitava se tek kad se strana smiri,
// da ne usporava prvi prikaz; nikad na lokalnoj kopiji.
(() => {
  if (!/^https?:$/.test(location.protocol) || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname)) return;
  const ID = "G-B4G8NFN85M";
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { dataLayer.push(arguments); };
  gtag("js", new Date());
  gtag("config", ID);
  const load = () => {
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + ID;
    document.head.appendChild(s);
  };
  const idle = window.requestIdleCallback || ((f) => setTimeout(f, 1200));
  if (document.readyState === "complete") idle(load, { timeout: 3000 });
  else addEventListener("load", () => idle(load, { timeout: 3000 }));
})();
