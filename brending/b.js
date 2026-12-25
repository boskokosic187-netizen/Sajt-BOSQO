// Brending: scene vezane za skrol, staze, Ballies mikser, feed škola. Samo transform i opacity u petlji.
{
  const q = (s, r = document) => r.querySelector(s);
  const qq = (s, r = document) => [...r.querySelectorAll(s)];
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const wide = matchMedia("(min-width: 861px) and (min-aspect-ratio: 801/1000)");   // uspravan tablet ide kao telefon (t.css)
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const seg = (p, a, b) => clamp((p - a) / (b - a));

  /* ---------- petlja skrola: jedna rAF obrada za sve scene ---------- */
  const scenes = [];
  let ticking = false;
  const frame = () => {
    ticking = false;
    const vh = innerHeight;
    for (const s of scenes) {
      const r = s.el.getBoundingClientRect();
      if (r.bottom < -vh * 0.2 || r.top > vh * 1.2) continue;
      const span = r.height - vh;
      s.fn(span > 0 ? clamp(-r.top / span) : r.top < 0 ? 1 : 0);
    }
  };
  const kick = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  addEventListener("scroll", kick, { passive: true });
  addEventListener("resize", () => { layoutTracks(); kick(); });

  /* ---------- video: svira samo dok se vidi ---------- */
  const vio = new IntersectionObserver((es) => {
    for (const e of es) {
      const v = e.target;
      if (e.isIntersecting && !still) { v.preload = "auto"; v.play().catch(() => {}); }
      else v.pause();
    }
  }, { threshold: 0.35 });
  qq("video[data-auto]").forEach((v) => vio.observe(v));
  if (still) qq("video[data-auto]").forEach((v) => (v.controls = true));
  for (const b of qq(".snd")) b.addEventListener("click", () => {
    const v = q("video", b.parentElement);
    const on = b.getAttribute("aria-pressed") !== "true";
    qq(".snd").forEach((x) => { if (x !== b) { x.setAttribute("aria-pressed", "false"); x.textContent = "Sound on"; q("video", x.parentElement).muted = true; } });
    v.muted = !on;
    b.setAttribute("aria-pressed", on);
    b.textContent = on ? "Sound off" : "Sound on";
    if (on) v.play().catch(() => {});
  });

  /* ---------- Nomad: vatra se pali skrolom ---------- */
  const ns = q('[data-scene="ns"]');
  if (ns) {
    const v = q("video", ns);
    if (still) { ns.classList.add("is-lit", "is-go"); v.addEventListener("loadeddata", () => (v.currentTime = v.duration * 0.88), { once: true }); }
    else {
      let want = 0, busy = false;
      const seek = () => {
        if (!v.duration) return;
        const t = want * (v.duration - 0.05);
        if (Math.abs(v.currentTime - t) < 0.02) return;
        if (busy) return;
        busy = true; v.currentTime = t;
      };
      v.addEventListener("seeked", () => { busy = false; seek(); });
      v.addEventListener("loadedmetadata", seek);
      scenes.push({ el: ns, fn: (p) => {
        want = seg(p, 0.04, 0.78);
        seek();
        ns.classList.toggle("is-go", p > 0.06);
        ns.classList.toggle("is-lit", p > 0.72);
      } });
    }
  }

  /* ---------- Cassa: znak se gradi, prozor se pali ---------- */
  const cr = q('[data-scene="cr"]');
  if (cr) {
    const cover = q(".cr-cover", cr), win = q(".cr-win", cr);
    const set = (p) => {
      const b = seg(p, 0.02, 0.42), w = seg(p, 0.46, 0.56);
      cover.style.transform = `scaleY(${(1 - b).toFixed(4)})`;
      win.style.opacity = w.toFixed(3);
      cr.classList.toggle("s1", p > 0.56);
      cr.classList.toggle("s2", p > 0.62);
      cr.classList.toggle("s3", p > 0.68);
      cr.classList.toggle("s4", p > 0.8);
    };
    if (still) { cr.classList.add("is-done"); set(1); }
    else scenes.push({ el: cr, fn: set });
  }

  /* ---------- horizontalne staze ---------- */
  const tracks = qq("[data-track]").map((el) => {
    const pin = q(".trk__pin", el), rail = q(".trk__rail", el), g = q(".trk__g", el);
    pin.style.background = el.dataset.from;
    g.style.background = el.dataset.to;
    const t = { el, pin, rail, g, dist: 0 };
    const tone = (p) => {
      const o = seg(p, 0.3, 0.8);
      g.style.opacity = o.toFixed(3);
      el.classList.toggle("is-dark", o > 0.5);
    };
    t.fn = (p) => {
      if (!el.classList.contains("is-pin")) return;
      rail.style.transform = `translate3d(${(-t.dist * p).toFixed(1)}px,0,0)`;
      tone(p);
    };
    pin.addEventListener("scroll", () => {
      if (el.classList.contains("is-pin")) return;
      const d = pin.scrollWidth - pin.clientWidth;
      tone(d > 0 ? pin.scrollLeft / d : 0);
    }, { passive: true });
    scenes.push(t);
    return t;
  });
  function layoutTracks() {
    const pinIt = wide.matches && !still;
    for (const t of tracks) {
      t.el.classList.toggle("is-pin", pinIt);
      if (pinIt) {
        const last = t.rail.lastElementChild, end = parseFloat(getComputedStyle(t.rail).paddingRight) || 0;
        t.dist = Math.max(0, last.offsetLeft + last.offsetWidth + end - innerWidth);
        t.el.style.height = `${t.dist + innerHeight}px`;
      } else {
        t.el.style.height = "";
        t.rail.style.transform = "";
      }
    }
  }
  layoutTracks();
  addEventListener("load", () => { layoutTracks(); kick(); });
  /* lazy slike u pomerenoj traci: kad se traka približi, učitaj sve njene slike */
  if ("IntersectionObserver" in window) {
    const near = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) {
        qq("img[loading=lazy]", e.target).forEach((im) => { im.loading = "eager"; });
        near.unobserve(e.target);
      }
    }, { rootMargin: "150% 0px" });
    tracks.forEach((t) => near.observe(t.el));
  }
  if ("ResizeObserver" in window) {
    let rq = 0;
    const ro = new ResizeObserver(() => { cancelAnimationFrame(rq); rq = requestAnimationFrame(() => { layoutTracks(); kick(); }); });
    tracks.forEach((t) => { for (const c of t.rail.children) ro.observe(c); });
  }

  /* ---------- Nomad profil: tri podloge ---------- */
  for (const box of qq("[data-pf]")) {
    const imgs = qq("img", box), btns = qq(".sw button", box.parentElement);
    for (const b of btns) b.addEventListener("click", () => {
      btns.forEach((x) => x.setAttribute("aria-pressed", x === b));
      imgs.forEach((im, i) => im.classList.toggle("is-on", i === +b.dataset.i));
    });
  }

  /* ---------- Cassa dan / noć ---------- */
  const dn = q(".cr-dn");
  if (dn) {
    const btns = qq(".sw button", dn), imgs = qq(".cr-dn__pic img", dn);
    for (const b of btns) b.addEventListener("click", () => {
      const night = b.dataset.dn === "night";
      dn.dataset.dn = b.dataset.dn;
      btns.forEach((x) => x.setAttribute("aria-pressed", x === b));
      imgs[0].classList.toggle("is-on", !night);
      imgs[1].classList.toggle("is-on", night);
    });
  }

  /* ---------- Ballies: lik iz deset slojeva ---------- */
  const BG = ["#aaf7e3", "#f3ebfd", "#fdeaca", "#f1fdc1"];
  const stage = q("[data-mixer]");
  const tile = q("[data-ballie]");
  fetch("/media/labs/ballies/rig.json").then((r) => r.json()).then((rig) => {
    const base = stage.dataset.base, L = rig.layers, W = rig.w, H = rig.h;
    const pad2 = (n) => String(n).padStart(2, "0");
    const url = (l, k) => `${base}${L[l].k}-${pad2(k)}.webp`;
    const place = (im, l, k) => {
      const [x, y, w] = L[l].items[k][1];
      Object.assign(im.style, { left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, width: `${(w / W) * 100}%` });
    };
    const make = (l, k, cls) => {
      const im = new Image();
      im.src = url(l, k); im.alt = ""; im.decoding = "async"; im.dataset.k = L[l].k;
      if (cls) im.className = cls;
      place(im, l, k);
      return im;
    };
    const start = rig.originals.find((o) => o[0] === +stage.dataset.start) || rig.originals[0];

    // pločica u uvodu: isti original, bez pozadinskog sloja
    if (tile) {
      L.forEach((_, l) => tile.append(make(l, start[1][l])));
      tile.closest(".mk").style.setProperty("--g", BG[start[1][0]] || BG[0]);
    }

    const fig = q(".bl__fig", stage), sec = q("#ballies");
    const idK = q(".bl__id b"), idN = q(".bl__id span");
    const box = q(".bl__traits");
    let cur = start[1].slice(), mixes = 0, built = false, origAt = rig.originals.indexOf(start);
    const nodes = [], labels = [];

    L.forEach((layer, l) => {
      const b = document.createElement("button");
      b.type = "button";
      b.innerHTML = `<span>${layer.label}</span><b></b>`;
      b.setAttribute("aria-label", `Next ${layer.label.toLowerCase()}`);
      b.addEventListener("click", () => { swap(l, (cur[l] + 1) % layer.items.length, 0); after(); });
      box.append(b);
      labels.push(q("b", b));
    });
    const paint = () => {
      L.forEach((layer, l) => (labels[l].textContent = layer.items[cur[l]][0]));
      sec.style.setProperty("--bl", BG[cur[0]] || BG[0]);
    };
    const ident = () => {
      const o = rig.originals.find((x) => x[1].every((k, i) => k === cur[i]));
      idK.textContent = o ? "Original" : "Mix";
      idN.textContent = o ? `#${o[0]}` : `#${mixes}`;
    };
    const after = () => { if (!rig.originals.some((x) => x[1].every((k, i) => k === cur[i]))) mixes++; paint(); ident(); };
    function swap(l, k, delay) {
      cur[l] = k;
      const old = nodes[l];
      const im = make(l, k, still ? "" : "in");
      if (!still) im.style.animationDelay = `${delay}ms`;
      const go = () => {
        if (old) {
          old.after(im);
          if (still) old.remove();
          else { old.classList.add("out"); setTimeout(() => old.remove(), 200 + delay); }
        } else fig.append(im);
        nodes[l] = im;
      };
      im.decode().then(go, go);
    }
    const build = () => {
      if (built) return; built = true;
      // sklapa se sloj po sloj, od pozadine do ruke
      L.forEach((_, l) => {
        const im = make(l, cur[l], still ? "" : "in");
        if (!still) im.style.animationDelay = `${l * 110}ms`;
        fig.append(im); nodes[l] = im;
      });
      paint(); ident();
    };
    new IntersectionObserver((es, o) => { if (es.some((e) => e.isIntersecting)) { build(); o.disconnect(); } }, { threshold: 0.25 }).observe(stage);

    q("[data-shuffle]").addEventListener("click", () => {
      L.forEach((layer, l) => {
        let k = Math.floor(Math.random() * layer.items.length);
        if (layer.items.length > 1 && k === cur[l]) k = (k + 1) % layer.items.length;
        swap(l, k, still ? 0 : l * 60);
      });
      after();
    });
    q("[data-original]").addEventListener("click", () => {
      origAt = (origAt + 1) % rig.originals.length;
      const o = rig.originals[origAt];
      o[1].forEach((k, l) => { if (k !== cur[l]) swap(l, k, still ? 0 : l * 60); });
      cur = o[1].slice();
      paint(); ident();
    });
  }).catch(() => {});

  /* ---------- škole: tabovi ---------- */
  const sc = q("#schools");
  if (sc) {
    const tabs = qq('[role="tab"]', sc);
    const pick = (t, focus) => {
      tabs.forEach((x) => {
        const on = x === t;
        x.setAttribute("aria-selected", on);
        x.tabIndex = on ? 0 : -1;
        const p = q("#" + x.getAttribute("aria-controls"));
        p.hidden = !on;
        if (!on) qq("video", p).forEach((v) => v.pause());
      });
      sc.dataset.school = t.id.slice(2);
      if (focus) t.focus();
    };
    tabs.forEach((t, i) => {
      t.addEventListener("click", () => pick(t));
      t.addEventListener("keydown", (e) => {
        const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (d) { e.preventDefault(); pick(tabs[(i + d + tabs.length) % tabs.length], true); }
      });
    });
    // znakovi škola u uvodu otvaraju svoj tab
    qq(".mk[data-tab]").forEach((a) => a.addEventListener("click", () => pick(q("#t-" + a.dataset.tab))));

    // AEBOT: vuci da se okrene
    for (const v of qq("video[data-turn]", sc)) {
      let x0 = null, t0 = 0;
      v.preload = "auto";
      v.addEventListener("pointerdown", (e) => { x0 = e.clientX; t0 = v.currentTime; v.setPointerCapture(e.pointerId); });
      v.addEventListener("pointermove", (e) => {
        if (x0 === null || !v.duration) return;
        const d = v.duration;
        v.currentTime = (((t0 + ((e.clientX - x0) / v.clientWidth) * d) % d) + d) % d;
      });
      const end = () => (x0 = null);
      v.addEventListener("pointerup", end); v.addEventListener("pointercancel", end);
    }

    // jedan dan, tri glasa: učitava se samo izabrani dan
    const names = { 1: "Human Solidarity Day", 2: "Human Rights Day", 3: "the Day of Persons with Disabilities", 4: "Volunteer Day", 5: "the NURDOR New Year stand" };
    const SN = { its: "ITS", iths: "ITHS", fsu: "FSU" };
    const days = qq(".day__pick button", sc), imgs = qq(".day__row img", sc);
    for (const b of days) b.addEventListener("click", () => {
      days.forEach((x) => x.setAttribute("aria-pressed", x === b));
      for (const im of imgs) {
        const s = im.dataset.s;
        im.classList.add("is-load");
        const n = new Image();
        n.src = `../m/b-day${b.dataset.d}-${s}.webp`;
        n.decode().catch(() => {}).finally(() => {
          im.src = n.src;
          im.alt = `${SN[s]} post for ${names[b.dataset.d]}`;
          im.classList.remove("is-load");
        });
      }
    });
  }

  /* ---------- dok: aktivan svet ---------- */
  const dock = q(".dock");
  if (dock) {
    const links = qq("a", dock);
    const secs = links.map((a) => q(a.getAttribute("href")));
    const intro = q(".cat--brand"), foot = q(".br-foot");
    const vis = new Map();
    const io = new IntersectionObserver((es) => {
      for (const e of es) vis.set(e.target, e.isIntersecting);
      const off = vis.get(intro) || vis.get(foot);
      dock.classList.toggle("is-off", !!off);
      dock.toggleAttribute("inert", !!off);
    }, { threshold: 0.15 });
    [intro, foot].forEach((x) => x && io.observe(x));
    const ia = new IntersectionObserver((es) => {
      for (const e of es) if (e.isIntersecting) links.forEach((a, i) => a.setAttribute("aria-current", secs[i] === e.target ? "true" : "false"));
    }, { rootMargin: "-45% 0px -54% 0px" });
    secs.forEach((s) => s && ia.observe(s));
  }

  kick();
}
