/* BIGGER. — the meeting room at dusk, the camera and the film's direction.
   Uses bigger.js (characters, seed). One timeline (timeline.json, from the real voices) drives
   the 16:9 film, the 9:16 film (its own vertical staging, not a crop), the loops and the boards. */
(function () {
"use strict";
const B = window.BIG, el = B.el, tf = B.tf, key = B.key, C = B.C, clamp = B.clamp, lerp = B.lerp, E = B.E;
const f1 = v => (Math.round(v * 10) / 10).toString();

// ------------------------------------------------------------------ layouts
// world units = output pixels at the widest shot; the horizon (eye level) and the floor never move
const LAY = B.LAY = {
  "16x9": {
    W: 1920, H: 1080, horizon: 480,
    ceil: 56, wallBase: 880,
    win: [36, 104, 700, 600], mull: "v", mullAt: [262, 488],
    scr: [812, 140, 776, 448], seedAt: [1200, 376], seedS: .22, seedAnchor: "c", hit: [.42, .62],
    table: { x0: -60, x1: 1490, top: 756, front: 800, apron: 832, legs: [120, 1400], floor: 1050 },
    pig: { x: 474, y: 905, s: 1.1 }, pigOn: { x: 640, y: 782 }, pigScr: { x: 1000, y: 782 },
    des: { x: 1738, y: 985, s: .8 }, chair: [318, 452, 304, 330],
    props: { glass: [252, 736], pad: [760, 744] },
    sub: { y: 948, fs: 44, mw: 1300 },
    shots: {
      WIDE: [960, 540, 1], PUSH: [1000, 520, 1.07], MED_P: [560, 560, 1.85], MED_D: [1440, 500, 1.6],
      SCREEN: [1200, 380, 2.0], CU_BEAK: [1080, 470, 3.3], CU_EYE: [1716, 452, 6.4], MED_P2: [1040, 560, 1.85], POSTER: [830, 470, 1.42],
      TWO: [1250, 520, 1.3], MED_D2: [1420, 430, 1.55],
    },
  },
  "9x16": {
    W: 1080, H: 1920, horizon: 980,
    ceil: 70, wallBase: 1560,
    win: [26, 180, 300, 1000], mull: "h", mullAt: [640],
    scr: [400, 230, 640, 820], seedAt: [720, 980], seedS: .30, seedAnchor: "b", hit: [.3, .9],
    table: { x0: -60, x1: 1140, top: 1392, front: 1440, apron: 1478, legs: [90, 990], floor: 1760 },
    pig: { x: 300, y: 1610, s: 1.38 }, pigOn: { x: 320, y: 1418 }, pigScr: { x: 420, y: 1418 },
    des: { x: 975, y: 1700, s: 1.0 }, chair: [100, 960, 400, 420],
    props: { glass: [96, 1370], pad: [700, 1380] },
    sub: { y: 1655, fs: 54, mw: 880 },
    shots: {
      WIDE: [540, 960, 1], PUSH: [560, 940, 1.05], MED_P: [370, 1200, 1.6], MED_D: [790, 900, 1.45],
      SCREEN: [720, 640, 1.2], CU_BEAK: [600, 965, 2.3], CU_EYE: [952, 1020, 4.6], MED_P2: [540, 1080, 1.45], POSTER: [560, 900, 1.06],
      TWO: [630, 1040, 1.12], MED_D2: [760, 860, 1.25],
    },
  },
};

// ------------------------------------------------------------------ room
function room(svg, L) {
  const S = { L, svg };
  const defs = el("defs", null, svg);
  const id = B.uid("r");
  // sky
  const sky = el("linearGradient", { id: id + "sky", x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  [[0, "#6E5F86"], [.45, "#B8728A"], [.78, "#EE9A7E"], [1, "#FFC79A"]].forEach(([o, c]) => el("stop", { offset: o, "stop-color": c }, sky));
  const glow = el("radialGradient", { id: id + "glow" }, defs);
  [[0, "#FFE2B0", 1], [.35, "#FFC08A", .55], [1, "#FFB07A", 0]].forEach(([o, c, a]) => el("stop", { offset: o, "stop-color": c, "stop-opacity": a }, glow));
  const wallG = el("linearGradient", { id: id + "wall", x1: 0, y1: 0, x2: 1, y2: 0 }, defs);
  [[0, "#F1D6B8"], [.55, "#EED3B4"], [1, "#E2C2A2"]].forEach(([o, c]) => el("stop", { offset: o, "stop-color": c }, wallG));
  const lightG = el("linearGradient", { id: id + "lit", x1: 0, y1: 0, x2: 1, y2: 0 }, defs);
  [[0, "#FFD9AE", .0], [.25, "#FFD2A0", .55], [1, "#FFC690", .0]].forEach(([o, c, a]) => el("stop", { offset: o, "stop-color": c, "stop-opacity": a }, lightG));
  const W = L.W, H = L.H;
  // far layer: sky and city, seen through the window (clipped in screen space)
  S.winClip = el("clipPath", { id: id + "wc" }, defs);
  S.winRect = el("rect", { x: L.win[0], y: L.win[1], width: L.win[2], height: L.win[3] }, S.winClip);
  S.farWrap = el("g", { "clip-path": `url(#${id}wc)` }, svg);
  S.far = el("g", null, S.farWrap);
  const [wx, wy, ww, wh] = L.win;
  el("rect", { x: wx - 400, y: wy - 300, width: ww + 800, height: wh + 600, fill: `url(#${id}sky)` }, S.far);
  const hz = L.horizon;
  el("circle", { cx: wx + ww * .42, cy: hz - 10, r: Math.min(ww, wh) * .55, fill: `url(#${id}glow)` }, S.far);
  el("circle", { cx: wx + ww * .42, cy: hz - 6, r: 34, fill: "#FFE6BC" }, S.far);
  // three bands of city, no outlines; the nearest is darkest; a few lit windows
  let seedR = 11;
  const rnd = () => { seedR = (seedR * 16807) % 2147483647; return seedR / 2147483647; };
  const bands = [["#C9909C", 120, .55], ["#A57289", 70, .8], ["#7D5874", 30, 1]];
  bands.forEach(([col, base, hmul], bi) => {
    let x = wx - 300;
    let d = "";
    const lit = [];
    while (x < wx + ww + 300) {
      const bw = 40 + rnd() * 90, bh = (40 + rnd() * 230) * hmul;
      const top = hz - bh + base * .2 * bi;
      d += `M${f1(x)} ${H}V${f1(top)}H${f1(x + bw)}V${H}Z`;
      if (rnd() > .6) { d += `M${f1(x + bw * .3)} ${f1(top)}V${f1(top - 14 - rnd() * 30)}H${f1(x + bw * .36)}V${f1(top)}Z`; }
      if (bi === 2) for (let k = 0; k < 6; k++) if (rnd() > .55) lit.push([x + 8 + rnd() * (bw - 20), top + 14 + rnd() * (bh - 30)]);
      x += bw + (bi === 0 ? 4 : 10) * rnd();
    }
    el("path", { d, fill: col }, S.far);
    if (lit.length) el("path", { d: lit.map(([lx, ly]) => `M${f1(lx)} ${f1(ly)}h7v9h-7Z`).join(""), fill: "#FFD7A0", opacity: .85 }, S.far);
  });
  // a haze of warm light low in the sky over the city

  // main layer
  S.main = el("g", null, svg);
  const m = S.main;
  el("rect", { x: -400, y: -400, width: W + 800, height: L.ceil + 400, fill: "#A77D86" }, m);           // ceiling
  el("rect", { x: -400, y: L.ceil - 8, width: W + 800, height: 8, fill: "#92687A" }, m);
  // the wall, with the window cut out (evenodd)
  el("path", { d: `M-400 ${L.ceil}H${W + 400}V${L.wallBase}H-400Z M${wx} ${wy}V${wy + wh}H${wx + ww}V${wy}Z`, fill: `url(#${id}wall)`, "fill-rule": "evenodd" }, m);
  // window light thrown on the wall, to the right of the window
  if (L.mull === "v") el("path", { d: `M${wx + ww + 60} ${wy + 40}L${wx + ww + 520} ${wy + 120}L${wx + ww + 560} ${L.wallBase}L${wx + ww + 90} ${L.wallBase}Z`, fill: `url(#${id}lit)`, opacity: .55 }, m);
  else el("path", { d: `M${wx + ww + 30} ${wy + 120}L${wx + ww + 300} ${wy + 220}L${wx + ww + 320} ${L.wallBase}L${wx + ww + 60} ${L.wallBase}Z`, fill: `url(#${id}lit)`, opacity: .5 }, m);
  // window frame: dark navy with the orange line of the low sun on its inner edges
  const fr = "#2A3050";
  const frame = `M${wx - 16} ${wy - 16}H${wx + ww + 16}V${wy + wh + 16}H${wx - 16}Z M${wx} ${wy}V${wy + wh}H${wx + ww}V${wy}Z`;
  el("path", { d: frame, fill: fr, "fill-rule": "evenodd" }, m);
  const mulls = L.mull === "v" ? L.mullAt.map(x => `M${x - 11} ${wy}h22v${wh}h-22Z`).join("") : L.mullAt.map(y => `M${wx} ${y - 11}h${ww}v22h${-ww}Z`).join("");
  el("path", { d: mulls, fill: fr }, m);
  const rimL = L.mull === "v" ? L.mullAt.map(x => `M${x + 9} ${wy}h3v${wh}h-3Z`).join("") : L.mullAt.map(y => `M${wx} ${y - 12}h${ww}v3h${-ww}Z`).join("");
  el("path", { d: rimL + `M${wx + ww - 3} ${wy}h3v${wh}h-3Z M${wx} ${wy + wh - 3}h${ww}v3h${-ww}Z`, fill: "#FF8F64" }, m);
  el("path", { d: `M${wx - 30} ${wy + wh + 16}H${wx + ww + 30}V${wy + wh + 34}H${wx - 30}Z`, fill: "#D9B89A" }, m);   // sill
  // baseboard and floor
  el("rect", { x: -400, y: L.wallBase - 12, width: W + 800, height: 14, fill: "#D4B79C" }, m);
  el("rect", { x: -400, y: L.wallBase, width: W + 800, height: H - L.wallBase + 400, fill: "#7E616C" }, m);
  el("path", { d: `M${wx + ww * .2} ${L.wallBase}L${wx + ww + 300} ${L.wallBase}L${wx + ww + 520} ${H + 50}L${wx + ww * .1} ${H + 50}Z`, fill: "#C98872", opacity: .35 }, m);
  // the big screen on the wall
  const [sx, sy, sw, sh] = L.scr;
  el("rect", { x: sx + 16, y: sy + 18, width: sw, height: sh, rx: 6, fill: "#B8977F", opacity: .65 }, m);          // its shadow, away from the window
  S.screen = el("g", null, m);
  el("rect", { x: sx - 2, y: sy - 2, width: sw + 4, height: sh + 4, rx: 8, fill: "#24232B" }, S.screen);
  el("rect", { x: sx - 2, y: sy - 2, width: 4, height: sh + 4, fill: "#FF8F64", opacity: .9 }, S.screen);   // rim on the bezel
  const ab = [sx + 10, sy + 10, sw - 20, sh - 20];
  S.ab = ab;
  S.abClip = el("clipPath", { id: id + "ab" }, defs);
  el("rect", { x: ab[0], y: ab[1], width: ab[2], height: ab[3] }, S.abClip);
  S.abG = el("g", { "clip-path": `url(#${id}ab)` }, S.screen);
  S.abBg = el("rect", { x: ab[0], y: ab[1], width: ab[2], height: ab[3], fill: "#24232B" }, S.abG);
  S.abOn = el("g", null, S.abG);
  el("rect", { x: ab[0], y: ab[1], width: ab[2], height: ab[3], fill: C.white }, S.abOn);
  // the design app's chrome: a thin bar, the file name and the zoom
  const bar = Math.max(22, ab[3] * .05);
  el("rect", { x: ab[0], y: ab[1], width: ab[2], height: bar, fill: "#ECE8E1" }, S.abOn);
  [0, 1, 2].forEach(i => el("circle", { cx: ab[0] + 14 + i * 13, cy: ab[1] + bar / 2, r: 4, fill: ["#E7837A", "#E8C26A", "#8CC48A"][i] }, S.abOn));
  const fs = Math.round(bar * .5);
  S.file = el("text", { x: ab[0] + ab[2] / 2, y: ab[1] + bar * .68, "text-anchor": "middle", "font-family": "Satoshi", "font-weight": 500, "font-size": fs, fill: "#4A4852" }, S.abOn);
  S.file.textContent = "logo_final.ai";
  S.zoom = el("text", { x: ab[0] + ab[2] - 12, y: ab[1] + bar * .68, "text-anchor": "end", "font-family": "Satoshi", "font-weight": 700, "font-size": fs, fill: "#4A4852" }, S.abOn);
  S.zoom.textContent = "100%";
  S.seedG = el("g", null, S.abOn);
  S.seed = B.seed(S.seedG);
  S.crack = el("g", { style: "display:none", "clip-path": `url(#${id}ab)` }, S.screen);
  S.flash = el("rect", { x: ab[0], y: ab[1], width: ab[2], height: ab[3], fill: "#fff", opacity: 0 }, S.screen);
  el("path", { d: `M${ab[0]} ${ab[1]}L${ab[0] + ab[2] * .35} ${ab[1]}L${ab[0] + ab[2] * .12} ${ab[1] + ab[3]}L${ab[0]} ${ab[1] + ab[3]}Z`, fill: "#fff", opacity: .06 }, S.screen);   // glass sheen

  // the chair behind the seated pigeon, the designer, the pigeon (behind the table)
  const [cx, cy, cw, ch] = L.chair;
  S.chair = el("g", null, m);
  el("path", { d: `M${cx} ${cy + 30}Q${cx} ${cy} ${cx + 30} ${cy}H${cx + cw - 30}Q${cx + cw} ${cy} ${cx + cw} ${cy + 30}V${cy + ch}H${cx}Z`, fill: "#2E3452" }, S.chair);
  el("path", { d: `M${cx} ${cy + 30}Q${cx} ${cy} ${cx + 30} ${cy}H${cx + 40}Q${cx + 8} ${cy} ${cx + 8} ${cy + 34}V${cy + ch}H${cx}Z`, fill: "#FF8F64", opacity: .8 }, S.chair);
  S.desSlot = el("g", null, m);
  const pc = el("clipPath", { id: id + "pc" }, defs);
  el("rect", { x: -2000, y: -2000, width: 6000, height: 2000 + L.table.front }, pc);
  S.pigBehind = el("g", { "clip-path": `url(#${id}pc)` }, m);
  // the table
  const T = L.table;
  S.tableG = el("g", null, m);
  el("path", { d: `M${T.x0 + 40} ${T.apron}L${T.x1 + 60} ${T.apron}L${T.x1 + 140} ${T.floor + 30}L${T.x0 - 60} ${T.floor + 30}Z`, fill: "#000", opacity: .14 }, S.tableG);  // its shadow
  el("rect", { x: T.x0, y: T.apron, width: T.x1 - T.x0, height: T.floor - T.apron, fill: "#3A2B39", opacity: .38 }, S.tableG);
  // the chair's post and base under the table
  el("path", { d: `M${L.pig.x - 12} ${T.apron}h24v${(T.floor - T.apron) * .72}h-24Z M${L.pig.x - 110} ${T.apron + (T.floor - T.apron) * .72}h220v16h-220Z`, fill: "#242638" }, S.tableG);
  T.legs.forEach(lx => el("rect", { x: lx - 16, y: T.apron - 4, width: 32, height: T.floor - T.apron, fill: "#2C2F42" }, S.tableG));
  el("path", { d: `M${T.x0} ${T.top}H${T.x1 - 20}Q${T.x1} ${T.top} ${T.x1 + 6} ${T.front}H${T.x0}Z`, fill: "#5C607A" }, S.tableG);
  el("path", { d: `M${T.x0} ${T.top}H${T.x1 - 20}Q${T.x1} ${T.top} ${T.x1 + 3} ${(T.top + T.front) / 2}H${T.x0}Z`, fill: "#666A85" }, S.tableG);
  el("rect", { x: T.x0, y: T.front, width: T.x1 - T.x0 + 6, height: T.apron - T.front, fill: "#3B3E54" }, S.tableG);
  el("rect", { x: T.x0, y: T.front - 3, width: T.x1 - T.x0 + 6, height: 4, fill: "#FF8F64", opacity: .85 }, S.tableG);  // sun on the edge
  // props: a glass of water and a notepad (still life, no line)
  const [gx, gy] = L.props.glass;
  el("ellipse", { cx: gx + 6, cy: gy + 22, rx: 30, ry: 6, fill: "#000", opacity: .15 }, S.tableG);
  el("path", { d: `M${gx - 20} ${gy - 34}L${gx + 20} ${gy - 34}L${gx + 16} ${gy + 20}Q${gx} ${gy + 26} ${gx - 16} ${gy + 20}Z`, fill: "#DCE8EE", opacity: .75 }, S.tableG);
  el("path", { d: `M${gx - 18} ${gy - 12}L${gx + 18} ${gy - 12}L${gx + 16} ${gy + 20}Q${gx} ${gy + 26} ${gx - 16} ${gy + 20}Z`, fill: "#B9D4E0", opacity: .7 }, S.tableG);
  el("path", { d: `M${gx - 20} ${gy - 34}L${gx - 16} ${gy + 20}L${gx - 12} ${gy + 20}L${gx - 15} ${gy - 34}Z`, fill: "#FFB48A", opacity: .9 }, S.tableG);
  const [px, py] = L.props.pad;
  el("path", { d: `M${px - 60} ${py - 10}L${px + 50} ${py - 14}L${px + 70} ${py + 10}L${px - 46} ${py + 14}Z`, fill: "#F3EEE6" }, S.tableG);
  el("path", { d: `M${px - 40} ${py - 2}L${px + 40} ${py - 6}M${px - 36} ${py + 4}L${px + 30} ${py + 1}`, stroke: "#B9B2C4", "stroke-width": 2 }, S.tableG);
  el("path", { d: `M${px + 20} ${py + 16}L${px + 96} ${py + 4}`, stroke: "#20294A", "stroke-width": 5, "stroke-linecap": "round" }, S.tableG);
  S.pigOn = el("g", null, m);
  S.fx = el("g", null, m);
  // the falling seed lives in the room once it leaves the screen
  S.looseG = el("g", { style: "display:none" }, m);
  S.loose = B.seed(S.looseG);
  S.looseSh = el("ellipse", { rx: 18, ry: 4, fill: "#000", opacity: .18 }, S.fx);

  S.pigeon = B.pigeon(S.pigBehind);
  S.designer = B.designer(S.desSlot);
  // the neck bulge after the gulp
  S.bulge = el("ellipse", { rx: 22, ry: 18, fill: C.head, stroke: C.ink, "stroke-width": B.LW, "vector-effect": "non-scaling-stroke", style: "display:none" }, S.pigeon.layer.head);
  // smear lines
  S.speed = el("g", null, S.fx);
  return S;
}
B.room = room;

// parallax camera: cam = [cx, cy, zoom]; p < 1 is far (the city), p > 1 near
function camTf(L, cam, p) {
  const z = 1 + (cam[2] - 1) * p;
  const cx = L.W / 2 + (cam[0] - L.W / 2) * p, cy = L.H / 2 + (cam[1] - L.H / 2) * p;
  return `translate(${f1(L.W / 2)} ${f1(L.H / 2)}) scale(${(Math.round(z * 10000) / 10000)}) translate(${f1(-cx)} ${f1(-cy)})`;
}
function camera(S, cam) {
  const L = S.L;
  const tm = camTf(L, cam, 1);
  S.main.setAttribute("transform", tm);
  S.far.setAttribute("transform", camTf(L, cam, .35));
  S.winRect.setAttribute("transform", tm);
}
B.camera = camera;

// crack lines from the impact point, in artboard space
function drawCrack(S, at, k) {
  const g = S.crack;
  g.innerHTML = "";
  let r = 5;
  const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647; };
  let d = "", hl = "";
  for (let i = 0; i < 9; i++) {
    let a = i / 9 * Math.PI * 2 + rnd() * .5, x = at[0], y = at[1];
    d += `M${f1(x)} ${f1(y)}`;
    hl += `M${f1(x + 2)} ${f1(y + 1)}`;
    const len = (90 + rnd() * 220) * k;
    for (let s = 0; s < 5; s++) {
      a += (rnd() - .5) * .6;
      x += Math.cos(a) * len / 5; y += Math.sin(a) * len / 5;
      d += `L${f1(x)} ${f1(y)}`; hl += `L${f1(x + 2)} ${f1(y + 1)}`;
    }
  }
  // a ring round the hit
  let ring = "";
  for (let i = 0; i <= 12; i++) {
    const a = i / 12 * Math.PI * 2, rr = (26 + rnd() * 14) * k;
    ring += (i ? "L" : "M") + f1(at[0] + Math.cos(a) * rr) + " " + f1(at[1] + Math.sin(a) * rr);
  }
  el("path", { d: hl, fill: "none", stroke: "#fff", "stroke-width": 2.5, opacity: .9 }, g);
  el("path", { d: d + ring, fill: "none", stroke: "#17161C", "stroke-width": 3.2, "stroke-linejoin": "round", opacity: .85 }, g);
}

// ------------------------------------------------------------------ timing helpers
let TL = null;
B.setTimeline = t => { TL = t; };
const bt = k => TL.beats[k];
const line = n => TL.lines.find(l => l.n === n);
const blink = B.blink;
// beak openness from the line's loudness (3 positions: closed, half, open)
function beakAt(t) {
  for (const L of TL.lines) {
    if (L.who !== "pigeon" || t < L.mouth_t0 || t > L.t1) continue;
    if (L.n === 11 && t < L.words[0].e + .05) return 0;     // "Mmm": beak shut, chewing
    const i = Math.floor((t - L.mouth_t0) * 25);
    const v = L.mouth_db[Math.min(i, L.mouth_db.length - 1)];
    const thr = L.n === 7 ? [-14, -26] : [-11, -24];
    return v > thr[0] ? 1 : v > thr[1] ? .5 : 0;
  }
  return 0;
}
function visemeAt(t) {
  for (const L of TL.lines) {
    if (L.who !== "designer" || !L.vis || t < L.vis[0][0] - .02 || t > L.t1) continue;
    let v = "rest";
    for (const [vt, vv] of L.vis) if (t >= vt - .02) v = vv; else break;
    return v;
  }
  return null;
}
B.beakAt = beakAt; B.visemeAt = visemeAt;
const speaking = (who, t, pre = .25, post = .2) => TL.lines.some(L => L.who === who && t >= L.first - pre && t <= L.last + post);

// ------------------------------------------------------------------ the film
const SHOTS = [
  [0, "WIDE"], [2.62, "MED_P"], ["L3-.12", "MED_D"], ["L4-.18", "MED_P"], ["grow2-.1", "SCREEN"], ["L5-.1", "MED_D"],
  ["wings-.15", "POSTER"], ["walk0+.25", "CU_BEAK"], ["music_stop+.06", "CU_EYE"], ["L9-.14", "MED_P2"],
  ["growl-.2", "TWO"], ["gulp-.3", "MED_P2"], ["L12-.16", "MED_D2"], ["L13-.15", "TWO"], ["card", "CARD"],
];
function resolve(v) {
  if (typeof v === "number") return v;
  const m = /^(L\d+|\w+)([+-][\d.]+)?$/.exec(v);
  const base = m[1][0] === "L" && /^L\d+$/.test(m[1]) ? line(+m[1].slice(1)).first : bt(m[1]);
  return base + (m[2] ? parseFloat(m[2]) : 0);
}
function shotAt(t) {
  let cur = SHOTS[0], start = 0, i = 0;
  for (let k = 0; k < SHOTS.length; k++) { const s = resolve(SHOTS[k][0]); if (t >= s) { cur = SHOTS[k]; start = s; i = k; } }
  const next = i + 1 < SHOTS.length ? resolve(SHOTS[i + 1][0]) : TL.dur;
  return { name: cur[1], start, end: next, u: (t - start) / Math.max(.01, next - start) };
}
B.shotAt = shotAt;

// seed scale over time (on ones): anticipation squash, pop with overshoot, settle
function seedState(t) {
  const steps = [["grow2", 2], ["grow4", 4], ["grow8", 8], ["grow_fill", 34]];
  let s = 1, sq = 1, rot = 0;
  let on = t >= bt("seed_on");
  if (!on) return { s: 0, sq: 1, on: false, rot: 0 };
  // pop in
  const u0 = (t - bt("seed_on")) / .35;
  if (u0 < 1) { s = E.back(clamp(u0)); }
  let prev = 1;
  for (const [k, v] of steps) {
    const t0 = bt(k);
    const dur = k === "grow_fill" ? .55 : k === "grow8" ? .26 : k === "grow4" ? .32 : .42;
    if (t < t0 - .1) break;
    const a = clamp((t - (t0 - .1)) / .1);          // anticipation: squash a little
    const u = clamp((t - t0) / dur);
    const target = lerp(prev, v, E.elastic(u));
    s = t < t0 ? prev * (1 - .08 * Math.sin(a * Math.PI / 2)) : target;
    // stretch along the growth, squash on the landing
    sq = t < t0 ? 1 - .12 * a : 1 + .28 * Math.sin(clamp(u * 1.6) * Math.PI) * (1 - u) - .1 * Math.sin(clamp((u - .4) * 2) * Math.PI) * (u > .4 ? 1 : 0);
    rot = (t >= t0 ? Math.sin(u * Math.PI * 2) * 6 * (1 - u) : 0);
    prev = v;
  }
  return { s, sq, on, rot };
}
B.seedState = seedState;

// --- the pigeon's performance
function pigeonAt(S, t) {
  const L = S.L;
  const tc = B.twos(t);                 // drawn on twos
  const P = { turn: 58, lid: .38, brow: 0, browIn: .6, look: [.4, 0], seated: 1, wing: [{ up: 12 }, { up: 12 }] };
  const base = L.pig;
  P.x = base.x; P.y = base.y; P.s = base.s;
  // breathing
  P.sq = 1 + Math.sin(tc * 2.2) * .008;
  P.blink = blink(tc, 3);
  // --- 1: leans in, the pigeon head jerk, squints
  const lean = bt("lean");
  P.lean = key([[0, 0], [lean, 0], [lean + .25, 9, "out"], [line(3).first, 9], [line(3).first + .4, 3]], tc);
  P.headX = key([[0, 0], [lean, 0], [lean + .08, 26, "out"], [lean + .3, 18, "io"], [lean + .38, 30, "out"], [line(2).last + .3, 30], [line(2).last + .7, 8]], tc);
  P.lid = key([[0, .38], [bt("squint"), .38], [bt("squint") + .2, .62, "out"], [line(2).last + .4, .62], [line(2).last + .7, .45]], tc);
  P.lidLo = key([[0, 0], [bt("squint"), 0], [bt("squint") + .2, .35, "out"], [line(2).last + .4, .35], [line(2).last + .7, .05]], tc);
  P.brow = key([[0, 0], [bt("squint"), 0], [bt("squint") + .2, .8], [line(3).first, .8], [line(3).first + .5, .2]], tc);
  // --- 4: "Then grow it." a flick of the feathers at the screen
  const l4 = line(4).first;
  P.wing[1] = { up: key([[0, 12], [l4 - .1, 12], [l4 + .15, 78, "back"], [l4 + .9, 70], [l4 + 1.2, 12]], tc), spread: key([[0, 0], [l4, 0], [l4 + .2, .45], [l4 + 1, .4], [l4 + 1.2, 0]], tc), curl: .4 };
  P.headRot = key([[0, 0], [l4 - .05, 0], [l4 + .15, -6], [l4 + .8, -6], [l4 + 1.1, 0]], tc);
  // --- 6: wings out, chest out: "I'm paying for more."
  const w0 = bt("wings"), l6 = line(6);
  const up = key([[0, 0], [w0 - .2, 0], [w0, -.15, "io"], [w0 + .18, 1.08, "out"], [w0 + .32, 1, "io"], [bt("hop") - .12, 1], [bt("hop") - .02, .7, "io"]], tc);
  if (tc > w0 - .3 && tc < bt("hop") + .3) {
    // follow-through: the far feathers settle a frame later
    const ft = key([[0, 0], [w0 + .1, 0], [w0 + .3, 1.12, "out"], [w0 + .5, 1]], tc);
    P.wing = [{ up: lerp(12, 124, up), spread: clamp(ft) * .95, bend: -14 * up }, { up: lerp(12, 116, up), spread: clamp(ft) * .9, bend: -10 * up }];
    P.puff = clamp(up);
    P.lid = lerp(P.lid, .2, clamp(up));
    P.brow = lerp(P.brow, .5, clamp(up));
    P.browIn = lerp(.6, .2, clamp(up));
    P.headRot = -8 * clamp(up);
    P.sq = 1 + .04 * clamp(up) + key([[0, 0], [w0 - .2, 0], [w0, -.07], [w0 + .18, .06], [w0 + .32, 0]], tc);
  }
  // the seed grows: his eyes go glassy, pupils open, a nod per click
  const g4 = bt("grow4"), g8 = bt("grow8");
  P.glassy = key([[0, 0], [g4, 0], [g4 + .2, .5], [g8 + .2, 1]], tc);
  P.pupil = key([[0, 1], [g4, 1], [g4 + .2, 1.25, "back"], [g8, 1.25], [g8 + .2, 1.5, "back"]], tc);
  if (tc > g4) P.headX += key([[0, 0], [g4, 0], [g4 + .08, 14], [g4 + .2, 6], [g8, 6], [g8 + .08, 20], [g8 + .2, 10]], tc);
  // --- hop onto the table, then the pigeon walk to the screen (head holds, then thrusts)
  const hop = bt("hop"), w1 = bt("walk0"), wEnd = line(7).first + .55;
  let onTable = tc >= hop + .16;
  if (tc >= hop - .12 && tc < w1) {
    const u = clamp((tc - hop) / .3);
    const ant = key([[0, 0], [hop - .12, 0], [hop, 1], [hop + .04, 0]], tc);
    P.x = lerp(base.x, L.pigOn.x, E.io(u));
    P.y = lerp(base.y, L.pigOn.y, E.out(u)) - Math.sin(u * Math.PI) * 120;
    P.sq = 1 - .14 * ant + .12 * Math.sin(u * Math.PI) * (u < .5 ? 1 : 0) - (u >= .98 ? .1 : 0);
    P.wing = [{ up: 30 + 70 * Math.sin(u * Math.PI * 3), spread: .8 }, { up: 30 + 70 * Math.sin(u * Math.PI * 3 + .5), spread: .8 }];
    P.seated = u > .4 ? 0 : 1;
    P.turn = 70;
  }
  if (tc >= w1) {
    P.seated = 0;
    const T = .2, u = clamp((tc - w1) / (wEnd - w1));
    const x0 = L.pigOn.x, x1 = L.pigScr.x;
    const v = (x1 - x0) / (wEnd - w1);
    const walking = tc < wEnd;
    const bx = walking ? x0 + v * (tc - w1) : x1;
    P.x = bx; P.y = L.pigOn.y;
    P.turn = 72;
    if (walking) {
      const k = Math.floor((tc - w1) / T), ph = ((tc - w1) / T) % 1;
      const lead = 24;
      const hold = x0 + v * k * T + lead + v * T * .3;
      const thrust = hold + v * T;
      const headWorld = ph < .62 ? hold : lerp(hold, thrust, E.out((ph - .62) / .38));
      P.headX = headWorld - bx;
      P.legs = [k % 2 ? Math.sin(ph * Math.PI) : 0, k % 2 ? 0 : Math.sin(ph * Math.PI)];
      P.legStep = [k % 2 ? (ph - .5) * 30 : 0, k % 2 ? 0 : (ph - .5) * 30];
      P.sq = 1 + Math.sin(ph * Math.PI * 2) * .02;
      P.lean = 6;
    }
    P.wing = [{ up: 14 }, { up: 14 }];
  }
  // --- 7: "Bigger... bigger..." nodding at the screen, glassy, drool
  const l7 = line(7);
  if (tc >= w1) {
    P.glassy = 1; P.pupil = 1.6; P.lid = .12; P.lidLo = 0; P.brow = -.3; P.browIn = -.5;
    if (tc >= wEnd) {
      const nod = Math.sin((tc - wEnd) * 2 * Math.PI * 1.6);
      P.headX = 22 + nod * 12; P.headY = Math.abs(nod) * -4; P.headRot = nod * 5;
    }
    P.drool = key([[0, 0], [l7.first + .3, 0], [l7.last, .7], [bt("music_stop") + .3, .9]], tc);
  }
  // --- 9: offended. Chin up, eyes shut, brows up.
  const l9 = line(9);
  if (tc >= bt("music_stop")) {
    P.headX = key([[0, 22], [bt("music_stop"), 22], [l9.first - .2, 14], [l9.first + .1, 0]], tc);
    P.drool = key([[0, .9], [l9.first - .3, .9], [l9.first, 0, "lin"]], tc);
    P.glassy = key([[0, 1], [l9.first - .25, 1], [l9.first, 0]], tc);
    P.pupil = key([[0, 1.6], [l9.first - .25, 1.6], [l9.first, 1]], tc);
    const off = key([[0, 0], [l9.first - .22, 0], [l9.first + .05, 1, "back"], [l9.last + .3, 1], [bt("growl") + .25, 0]], tc);
    P.headRot = -16 * off; P.lid = lerp(.15, 1, off); P.brow = lerp(-.3, -.9, off); P.browIn = lerp(-.5, -.7, off);
    P.turn = lerp(72, 60, off);
    P.wing = [{ up: lerp(14, 34, off), spread: 0 }, { up: 14 }];
    P.puff = .5 * off;
  }
  // --- the growl: frozen, the eyes open and slide down to the belly; the belly wobbles
  const gr = bt("growl"), ge = bt("growl_end");
  if (tc >= gr) {
    const wob = tc < ge ? Math.sin((tc - gr) * 40) * .02 * (1 - (tc - gr) / (ge - gr)) : 0;
    P.sq = 1 + wob;
    P.lid = key([[0, 1], [gr + .2, 1], [gr + .5, .35]], tc);
    P.look = [key([[0, .3], [gr + .5, .3], [gr + .7, -.2]], tc), key([[0, 0], [gr + .5, 0], [gr + .7, 1], [ge - .1, 1], [ge + .1, 0]], tc)];
    P.brow = key([[0, -.9], [gr + .2, -.9], [gr + .5, -.4]], tc);
  }
  // --- fill, the lunge, the peck, the fall, the gulp
  const fill = bt("grow_fill"), lu = bt("lunge"), pk = bt("peck"), land = bt("land"), gulp = bt("gulp");
  if (tc >= fill) {
    P.pupil = key([[0, 1], [fill, 1], [fill + .15, 1.8, "back"], [pk, 1.8], [pk + .2, 1.2]], tc);
    P.glassy = key([[0, 0], [fill, 0], [fill + .15, 1]], tc);
    P.lid = key([[0, .35], [fill, .35], [fill + .1, 0]], tc);
    P.brow = -.4; P.browIn = -.6;
    // anticipation (back), smear (stretch), contact (squash), recoil
    const ax = key([[0, 0], [fill + .2, 0], [lu, -38, "io"], [lu + .06, 40, "in"], [pk, 70, "lin"], [pk + .1, 50, "out"], [pk + .32, 20]], tc);
    const ay = key([[0, 0], [fill + .2, 0], [lu, 6], [pk, -46, "in"], [pk + .32, -10]], tc);
    P.headX = 22 + ax; P.headY = ay;
    P.lean = key([[0, 6], [fill + .2, 6], [lu, -6], [pk, 18, "in"], [pk + .32, 8]], tc);
    P.sq = key([[0, 1], [fill + .2, 1], [lu, .9], [lu + .06, 1.14], [pk, 1.06], [pk + .05, .94], [pk + .3, 1]], tc);
    P.beak = key([[0, 0], [lu, 0], [lu + .06, .6], [pk - .01, 0], [pk + .2, .3], [pk + .35, 0]], tc);
    P.smear = tc > lu && tc < pk ? 1 : 0;
    P.headRot = key([[0, 0], [lu, 6], [pk, -20], [pk + .3, -4]], tc);
    P.drool = 0; P.look = [1, -.2];
  }
  if (tc >= pk + .3) {
    // watch the seed fall, then gulp it from the table
    P.look = [key([[0, 1], [land, .6]], tc), key([[0, -.2], [bt("fall") + .1, .6], [land, 1]], tc)];
    const dip = key([[0, 0], [land + .05, 0], [gulp - .1, 1, "io"], [gulp + .05, 1], [gulp + .25, 0, "out"]], tc);
    P.headX = lerp(42, 44, dip); P.headY = lerp(-10, 40, dip); P.headRot = lerp(-4, 26, dip);
    P.lean = lerp(8, 36, dip);
    P.beak = key([[0, 0], [gulp - .15, 0], [gulp - .07, 1], [gulp, 0], [gulp + .3, 0]], tc);
    P.sq = key([[0, 1], [gulp + .2, 1], [gulp + .28, 1.05], [gulp + .45, .97], [gulp + .6, 1]], tc);
  }
  S.bulgeT = tc >= gulp + .05 && tc < gulp + .55 ? (tc - gulp - .05) / .5 : -1;
  // --- 11: chewing, eyes closed happy, the tie straightened on "Approved."
  const l11 = line(11);
  if (tc >= gulp + .3) {
    const chewing = (tc > gulp + .3 && tc < l11.words[0].e) || (tc > l11.words[0].e && tc < l11.words[1].s - .03) || (tc > l11.words[2].e && tc < l11.words[3].s - .05);
    P.chew = chewing ? (Math.sin(tc * 2 * Math.PI * 3.2) * .5 + .5) * .7 : 0;
    P.lid = 1; P.happy = 1; P.brow = .1; P.browIn = -.2;
    P.turn = key([[0, 72], [gulp + .5, 72], [l11.first, 46]], tc);
    P.headX = key([[0, 42], [gulp + .3, 42], [l11.first, 20]], tc); P.headY = 0;
    P.headRot = key([[0, 0], [l11.first - .2, -4], [l11.first + .4, 6], [l11.words[1].s, -4]], tc);
    P.lean = 4;
    const ap = l11.words[3] ? l11.words[3].s : l11.last - .6;
    const tie = key([[0, 0], [ap - .35, 0], [ap - .05, 1, "back"], [ap + .55, 1], [ap + .85, 0]], tc);
    P.wing = [{ up: lerp(14, -96, tie), spread: 0, bend: lerp(0, 14, tie) }, { up: 14 }];
    P.tieTug = tie;
    P.puff = .6 * tie;
    P.lid = tc > ap - .1 && tc < ap + .7 ? .3 : 1;
  }
  // --- 13: "And it was delicious." pleased, pats the belly
  const l13 = line(13);
  if (tc >= l13.first - .3) {
    P.lid = .7; P.happy = 0; P.brow = .2; P.browIn = .2; P.turn = 40; P.headRot = -6;
    const pat = Math.max(0, Math.sin((tc - l13.first) * 2 * Math.PI * 2.2)) * key([[0, 0], [l13.first, 1], [l13.last, 1], [l13.last + .2, 0]], tc);
    P.wing = [{ up: 26 + pat * 14, bend: -40, spread: 0 }, { up: 14 }];
  }
  // lip sync on top of everything
  const bk = beakAt(tc);
  if (bk) P.beak = Math.max(P.beak || 0, bk);
  // the tie swings on a spring against the body's motion
  P.tie = B.spring(tt => -(lerpLean(tt)) * 1.4, tc, 2.6, .28, 1.2) + Math.sin(tc * 1.7) * 1.2;
  S._pigLean = P.lean || 0;
  return { P, onTable: onTable || tc >= w1 };
}
// a cheap stand-in for the body's lean used by the tie spring (keeps the spring deterministic)
let _leanKeys = null;
function lerpLean(t) {
  if (!_leanKeys) {
    const lean = bt("lean"), w0 = bt("wings"), lu = bt("lunge"), pk = bt("peck"), hop = bt("hop");
    _leanKeys = [[0, 0], [lean, 0], [lean + .25, 9], [line(3).first, 9], [line(3).first + .4, 3], [w0, -4], [w0 + .2, 8], [w0 + .4, 2],
      [hop, -10], [hop + .3, 6], [hop + .5, 0], [lu, -6], [pk, 18], [pk + .32, 8], [bt("gulp"), 26], [bt("gulp") + .3, 4]];
  }
  return key(_leanKeys, t);
}

// --- the designer's performance
function designerAt(S, t) {
  const L = S.L;
  const tc = B.twos(t);
  const D = { t: tc, look: [-1, 0], mouth: "rest", brow: 0, browIn: 0, armN: { sh: 18, el: 34, hand: "hold", remote: true }, armF: { sh: -4, el: 8 } };
  D.x = L.des.x; D.y = L.des.y; D.s = L.des.s;
  D.blink = blink(tc, 11);
  const l1 = line(1), l3 = line(3), l5 = line(5), l8 = line(8), l12 = line(12), l13 = line(13);
  // proud, the remote up, click
  const c1 = bt("click1");
  D.armN = { sh: key([[0, 40], [c1 - .25, 52, "out"], [c1, 50], [l1.first + .3, 30], [l1.last, 22]], tc), el: key([[0, 60], [c1 - .25, 70], [l1.last, 40]], tc), hand: "hold", remote: true, hr: key([[0, 0], [c1 - .04, -10], [c1 + .04, 4], [c1 + .12, 0]], tc) };
  D.mouth = "smile"; D.smile = 1;
  // "So. Your new logo." the far hand opens toward the screen
  D.armF = { sh: key([[0, -4], [l1.first + .55, -4], [l1.first + .85, 62, "back"], [l1.last + .3, 58], [l1.last + .8, -4]], tc), el: key([[0, 8], [l1.first + .55, 8], [l1.first + .85, 20], [l1.last + .8, 8]], tc), hand: tc > l1.first + .6 && tc < l1.last + .7 ? "open" : "relax", hr: -20 };
  D.headRot = key([[0, 0], [l1.first, -3], [l1.last, 3], [l1.last + .3, 0]], tc);
  // during "...Bigger." the smile holds, then drops
  const l2 = line(2);
  D.smile = key([[0, 1], [l2.first + .2, 1], [l2.last + .3, .2]], tc);
  if (tc > l2.first + .25 && tc < l3.first - .1) { D.mouth = "flat"; D.brow = .6; D.lid = .1; }
  // "It's a seed. It stands for growth." explaining, hands
  if (tc >= l3.first - .1 && tc < l5.first - .3) {
    D.mouth = "rest"; D.brow = .3;
    D.armF = { sh: key([[0, 30], [l3.first, 30], [l3.first + .4, 50], [l3.words[3] ? l3.words[3].s : l3.first + 1.2, 20], [l3.last, 60, "back"], [l3.last + .5, 50]], tc), el: 40, hand: "open", hr: key([[0, -20], [l3.last, -50]], tc) };
    D.headRot = key([[0, 0], [l3.first + .2, -5], [l3.first + 1, 2], [l3.last, -4]], tc);
    D.look = [-1, .2];
  }
  // reaction to "Then grow it.": eyebrow up, click (wince)
  const l4 = line(4), c2 = bt("click2");
  if (tc >= l4.first && tc < l5.first - .1) {
    D.browIn = .6; D.brow = .4; D.mouth = "flat";
    D.armN = { sh: key([[0, 22], [c2 - .2, 46], [c2 + .2, 30]], tc), el: 60, hand: "hold", remote: true, hr: key([[0, 0], [c2 - .03, -10], [c2 + .05, 4], [c2 + .12, 0]], tc) };
    D.armF = { sh: -4, el: 8 };
    D.lid = key([[0, 0], [c2, 0], [c2 + .05, .6], [c2 + .25, .2]], tc);
  }
  // "Less is more." the forced smile, a bead of sweat
  if (tc >= l5.first - .1) {
    D.mouth = "grin"; D.browIn = 1; D.brow = .2; D.sweat = key([[0, 0], [l5.first + .3, 0], [l5.first + .6, .3]], tc);
    D.armF = { sh: key([[0, -4], [l5.first, -4], [l5.first + .3, 30], [l5.last, 26], [l5.last + .4, -4]], tc), el: 70, hand: "point", hr: -10 };
  }
  // during "I'm paying for more.": leans back, eyes wide; click, click
  const w0 = bt("wings"), c3 = bt("click3"), c4 = bt("click4");
  if (tc >= w0 - .1) {
    D.mouth = "flat"; D.lean = key([[0, 0], [w0, 0], [w0 + .25, -6, "out"], [c4 + .4, -3]], tc);
    D.lid = 0; D.brow = .8; D.browIn = .8; D.sweat = .45;
    D.armF = { sh: -4, el: 8 };
    D.armN = { sh: key([[0, 22], [c3 - .2, 48], [c4 + .2, 50], [c4 + .6, 34]], tc), el: 64, hand: "hold", remote: true,
      hr: key([[0, 0], [c3 - .03, -12], [c3 + .05, 4], [c4 - .03, -12], [c4 + .05, 4], [c4 + .12, 0]], tc) };
    D.glasses = key([[0, 0], [c4, 0], [c4 + .2, .3]], tc);
  }
  // the pigeon walks to the screen: the designer follows him, suspicious
  const wk = bt("walk0");
  if (tc >= wk) { D.look = [-1, .4]; D.lid = .45; D.brow = -.2; D.browIn = .3; D.mouth = "flat"; D.lean = -3; }
  // "...Are you hungry?" slowly, deadpan, one brow up
  if (tc >= bt("music_stop")) {
    D.lid = .55; D.lidF = .6; D.brow = key([[0, -.3], [l8.first - .2, -.3], [l8.last, .7]], tc); D.browIn = -.4; D.mouth = "flat"; D.lean = 0;
    D.glasses = .3; D.sweat = 0;
  }
  // the growl: the eyes slide to the belly
  const gr = bt("growl");
  if (tc >= gr) { D.look = [-1, key([[0, .4], [gr + .3, .4], [gr + .5, 1]], tc)]; D.brow = .9; D.lid = .3; }
  // the resigned click: a sigh (shoulders drop), click
  const c5 = bt("click5");
  if (tc >= bt("growl_end")) {
    D.sqy = key([[0, 1], [c5 - .4, 1], [c5 - .2, .97], [c5 + .2, 1]], tc);
    D.armN = { sh: key([[0, 22], [c5 - .3, 40], [c5 + .3, 30]], tc), el: 60, hand: "hold", remote: true, hr: key([[0, 0], [c5 - .03, -10], [c5 + .05, 4], [c5 + .1, 0]], tc) };
    D.lid = .5; D.mouth = "flat";
  }
  // the peck: a flinch (glasses jump), then the stare, mouth open
  const pk = bt("peck");
  if (tc >= pk) {
    const fl = key([[0, 0], [pk, 0], [pk + .06, 1], [pk + .4, .2]], tc);
    D.headY = -10 * fl; D.lean = -5 * fl; D.glasses = .1 + .5 * fl; D.glassesTilt = 6 * fl;
    D.lid = 0; D.mouth = "oh"; D.brow = 1; D.browIn = .9; D.hair = key([[0, 0], [pk, 0], [pk + .08, .9], [pk + .8, .35]], tc);
    D.look = [-1, .6];
  }
  // "That was the logo." to the empty, cracked artboard
  if (tc >= l12.first - .4) {
    D.mouth = "flat"; D.brow = -.2; D.browIn = .6; D.lid = .35; D.glasses = .55; D.glassesTilt = 4; D.hair = .3; D.look = [-1, -.3];
    D.headRot = -4;
    D.armN = { sh: 8, el: 10, hand: "hold", remote: true };
  }
  // "And it was delicious." the look to camera
  if (tc >= l13.first + .2) { D.look = [.6, .2]; D.lid = .4; D.headRot = 4; D.mouth = "flat"; }
  // lip sync
  const v = visemeAt(tc);
  if (v) D.mouth = v === "rest" ? (D.mouth === "flat" || D.mouth === "grin" || D.mouth === "smile" ? D.mouth : "rest") : (D.mouth === "grin" && (v === "E" || v === "AI") ? "grin" : v);
  // hair overlap: springs on the head's motion
  D.hairSwing = B.spring(tt => -lerpDesLean(tt) * 2.2, tc, 3.2, .3, 1.2);
  return D;
}
let _dLean = null;
function lerpDesLean(t) {
  if (!_dLean) {
    const w0 = bt("wings"), pk = bt("peck"), l1 = line(1).first;
    _dLean = [[0, 0], [l1, -3], [l1 + .6, 3], [l1 + 1.2, 0], [w0, 0], [w0 + .25, -6], [w0 + .6, -3], [pk, 0], [pk + .06, -8], [pk + .4, -2]];
  }
  return key(_dLean, t);
}

// --- the whole frame
function renderFilm(S, t) {
  const L = S.L;
  const shot = shotAt(t);
  // camera (on ones): each shot drifts a little (push-in), cuts are hard
  const cam = (L.shots[shot.name] || L.shots.WIDE).slice();
  const drift = shot.name === "CU_EYE" || shot.name === "CU_BEAK" ? .03 : .025;
  cam[2] *= 1 + drift * E.sine(clamp(shot.u));
  if (shot.name === "CU_BEAK") {
    // the close-up follows the head a little (eye level, locked height)
    cam[0] += 0;
  }
  camera(S, cam);
  // the screen and the seed (on ones)
  const ss = seedState(t);
  S.abOn.style.display = t >= bt("click1") + .04 ? "" : "none";
  S.flash.setAttribute("opacity", f1(clamp(1 - Math.abs(t - bt("seed_on") + .02) / .06) * .35));
  const [ax, ay, aw, ah] = S.ab;
  const pk = bt("peck");
  const gone = t >= pk + .1;
  const st = S.seed;
  S.seedG.style.display = ss.on && !gone ? "" : "none";
  const anchorB = L.seedAnchor === "b";
  const k = L.seedS * ss.s;
  const sy = ss.sq, sx = 1 / Math.sqrt(sy);
  // in 9:16 the seed stands on its base and grows upward
  const sxp = L.seedAt[0], syp = anchorB ? L.seedAt[1] - 54 * k * sy : L.seedAt[1];
  st.g.setAttribute("transform", `translate(${f1(sxp)} ${f1(syp)}) rotate(${(Math.round((ss.rot + 8) * 100) / 100)}) scale(${(Math.round(k * sx * 1000) / 1000)} ${(Math.round(k * sy * 1000) / 1000)})`);
  const z = t < bt("grow2") ? 100 : t < bt("grow4") ? 200 : t < bt("grow8") ? 400 : t < bt("grow_fill") ? 800 : 3400;
  S.zoom.textContent = z + "%";
  S.file.textContent = t < bt("grow2") ? "logo_final.ai" : t < bt("grow4") ? "logo_final_v2.ai" : t < bt("grow8") ? "logo_final_BIGGER.ai" : t < bt("grow_fill") ? "logo_FINAL_final.ai" : "logo_FINAL_final_v7.ai";
  // crack and the loose seed
  const hit = [ax + aw * L.hit[0], ay + ah * L.hit[1]];
  if (t >= pk && !S._cracked) { drawCrack(S, hit, Math.min(aw, ah) / 448); S._cracked = true; }
  if (t < pk) S._cracked = false;
  S.crack.style.display = t >= pk ? "" : "none";
  const fall = bt("fall"), land = bt("land");
  const gulp = bt("gulp");
  const loose = t >= pk + .1 && t < gulp - .02;
  S.looseG.style.display = loose ? "" : "none";
  S.looseSh.style.display = loose && t >= fall ? "" : "none";
  if (loose) {
    // pops out of the glass, arcs down to the table in front of the pigeon, two bounces
    const tx = L.pigScr.x + 205 * L.pig.s, ty = L.table.top + 22;
    const ks = L.seedS * 4.2;
    let x, y, r;
    if (t < land) {
      const u = clamp((t - pk - .1) / (land - pk - .1));
      x = lerp(hit[0], tx, u); y = lerp(hit[1], ty - 54 * ks, u * u) - Math.sin(u * Math.PI) * 60; r = 8 + u * 200;
    } else {
      const u = t - land;
      const b1 = Math.max(0, Math.sin(clamp(u / .16) * Math.PI)) * 24 + Math.max(0, Math.sin(clamp((u - .16) / .1) * Math.PI)) * 7;
      x = tx + Math.min(u, .3) * 30; y = ty - 54 * ks - b1; r = 208 + Math.min(u, .3) * 60;
    }
    S.loose.g.setAttribute("transform", `translate(${f1(x)} ${f1(y)}) rotate(${f1(r)}) scale(${ks})`);
    S.looseSh.setAttribute("cx", f1(x)); S.looseSh.setAttribute("cy", f1(ty + 2));
  }
  // the pigeon
  const pg = pigeonAt(S, t);
  const R = S.pigeon;
  const want = pg.onTable ? S.pigOn : S.pigBehind;
  if (R.g.parentNode !== want) want.appendChild(R.g);
  B.posePigeon(R, pg.P);
  // tie tug: the near wing at the knot
  R.tie.setAttribute("transform", R.tie.getAttribute("transform") + (pg.P.tieTug ? ` translate(0 ${f1(-pg.P.tieTug * 6)})` : ""));
  R.shadow.style.display = pg.onTable ? "" : "none";
  // neck bulge (the seed going down)
  if (S.bulgeT >= 0) {
    S.bulge.style.display = "";
    const hd = 34 * Math.sin(pg.P.turn * Math.PI / 180) + (pg.P.headX || 0);
    S.bulge.setAttribute("cx", f1(hd * .6 + 6)); S.bulge.setAttribute("cy", f1(-310 + S.bulgeT * 40));
    S.bulge.setAttribute("opacity", f1(1 - S.bulgeT * .8));
  } else S.bulge.style.display = "none";
  // smear: the head stretched along the lunge, with speed lines
  const smear = pg.P.smear;
  S.speed.innerHTML = "";
  if (smear) {
    const hx = pg.P.x + (34 * Math.sin(pg.P.turn * Math.PI / 180) + pg.P.headX) * pg.P.s, hy = pg.P.y + (-352 + (pg.P.headY || 0)) * pg.P.s;
    for (let i = 0; i < 4; i++) el("path", { d: `M${f1(hx - 180 - i * 20)} ${f1(hy - 40 + i * 26)}H${f1(hx - 60 - i * 10)}`, stroke: C.ink, "stroke-width": 4, "stroke-linecap": "round", opacity: .5 }, S.speed);
    const lhx = 34 * Math.sin(pg.P.turn * Math.PI / 180) + pg.P.headX, lhy = -352 + (pg.P.headY || 0);
    R.layer.head.setAttribute("transform", R.layer.head.getAttribute("transform") + ` translate(${f1(lhx - 30)} ${f1(lhy)}) scale(1.35 .82) translate(${f1(-lhx)} ${f1(-lhy)})`);
  }
  // the designer
  S.designer.g.style.display = "";
  B.poseDesigner(S.designer, designerAt(S, t));
  return shot;
}
B.renderFilm = renderFilm;

// ------------------------------------------------------------------ the 4 s loop (wall + monitor 1)
// The pigeon stares at the tiny seed, nods, smacks his beak, throws his wings open ("bigger"),
// and settles back. Every key starts and ends on the same value; springs run on a periodic clock.
const LOOP_CAM = { "16x9": [1068, 462, 2.0], "9x16": [500, 930, 1.45] };
function renderLoop(S, t) {
  const L = S.L, T = 4;
  t = ((t % T) + T) % T;
  const tc = B.twos(t);
  camera(S, LOOP_CAM[L.W > L.H ? "16x9" : "9x16"]);
  S.abOn.style.display = "";
  S.crack.style.display = "none";
  S.looseG.style.display = "none"; S.looseSh.style.display = "none";
  S.zoom.textContent = "100%"; S.file.textContent = "logo_final.ai";
  // the seed: tiny; on "bigger" it hops a little and sinks back, as if it tried
  const hopS = key([[0, 1], [1.9, 1], [2.05, 1.6, "out"], [2.4, 1.35, "io"], [3.2, 1.35], [3.55, 1, "io"], [4, 1]], t);
  const sq = 1 + key([[0, 0], [1.9, 0], [1.98, -.15], [2.1, .22], [2.3, -.06], [2.45, 0], [3.4, 0], [3.5, .1], [3.62, 0], [4, 0]], t);
  const k = L.seedS * hopS;
  const anchorB = L.seedAnchor === "b";
  // in 9:16 the seed hangs above his head, the shot is vertical
  const at = L.W > L.H ? L.seedAt : [560, 700];
  const sxp = at[0], syp = anchorB ? at[1] - 54 * k * sq : at[1];
  S.seedG.style.display = "";
  S.seed.g.setAttribute("transform", `translate(${f1(sxp)} ${f1(syp)}) rotate(8) scale(${(k / Math.sqrt(sq)).toFixed(4)} ${(k * sq).toFixed(4)})`);
  // the pigeon on the table at the screen
  const R = S.pigeon;
  if (R.g.parentNode !== S.pigOn) S.pigOn.appendChild(R.g);
  R.shadow.style.display = "";
  const nod = (a, b) => key([[0, 0], [a, 0], [a + .06, 1, "out"], [a + .2, .2, "io"], [b, 0]], tc);
  const n1 = nod(.16, .5), n2 = nod(.56, .9);
  const smack = key([[0, 0], [1.0, 0], [1.06, .55], [1.14, 0], [1.22, .45], [1.3, 0], [4, 0]], tc);
  const up = key([[0, 0], [1.5, 0], [1.66, -.18, "io"], [1.86, 1.1, "out"], [2.0, 1, "io"], [2.9, 1], [3.3, .1, "io"], [3.55, 0], [4, 0]], tc);
  const ft = key([[0, 0], [1.7, 0], [1.9, 1.1, "out"], [2.06, 1], [2.92, 1], [3.3, 0, "io"], [4, 0]], tc);
  const P = {
    x: L.pigScr.x, y: L.pigOn.y, s: L.pig.s, turn: 62, seated: 0,
    headX: 18 + (n1 + n2) * 26 + clamp(up) * -6, headY: -(n1 + n2) * 4, headRot: (n1 + n2) * 4 - 8 * clamp(up) - (L.W > L.H ? 0 : 12),
    lean: 4 + (n1 + n2) * 3 - 3 * clamp(up),
    lid: lerp(.3, .12, clamp(up)), lidLo: 0, brow: lerp(-.2, .5, clamp(up)), browIn: lerp(-.4, .2, clamp(up)),
    look: L.W > L.H ? [.8, -.3] : [.5, -1], pupil: lerp(1.45, 1.25, clamp(up)), glassy: lerp(1, .4, clamp(up)),
    beak: Math.max(smack, key([[0, 0], [1.86, 0], [1.94, .9], [2.5, .9], [2.7, 0], [4, 0]], tc)),
    puff: clamp(up), drool: key([[0, .25], [1.0, .25], [1.3, 0], [3.4, 0], [4, .25]], tc),
    sq: 1 + Math.sin(tc / T * 2 * Math.PI * 2) * .006 + key([[0, 0], [1.5, 0], [1.66, -.07], [1.86, .06], [2.0, 0], [4, 0]], tc),
    wing: [{ up: lerp(14, 124, up), spread: clamp(ft) * .95, bend: -14 * up }, { up: lerp(14, 116, up), spread: clamp(ft) * .9, bend: -10 * up }],
    blink: key([[0, 0], [3.68, 0], [3.74, 1], [3.82, 0], [4, 0]], tc),
  };
  // the tie on a periodic spring
  const leanSig = tt => { tt = ((tt % T) + T) % T; return 4 + 6 * nod(.16, .5) + 6 * nod(.56, .9) - 8 * key([[0, 0], [1.5, 0], [1.66, -.18], [1.86, 1.1], [2.0, 1], [2.9, 1], [3.3, .1], [3.55, 0], [4, 0]], tt); };
  P.tie = periodicSpring(tt => -leanSig(tt) * 1.4, tc, T, 2.6, .28);
  B.posePigeon(R, P);
  S.bulge.style.display = "none";
  S.speed.innerHTML = "";
  // the designer is out of shot in the loop (16:9); in 9:16 he waits at the edge
  const D = { t: tc, x: L.des.x, y: L.des.y, s: L.des.s, look: [-1, .3], mouth: "flat", lid: .25, brow: .5, browIn: .7, sweat: .3,
    armN: { sh: 22, el: 50, hand: "hold", remote: true }, armF: { sh: -4, el: 8 }, blink: key([[0, 0], [1.2, 0], [1.26, 1], [1.34, 0], [4, 0]], tc),
    glasses: .2 + .15 * clamp(up), hair: .15 * clamp(up) };
  B.poseDesigner(S.designer, D);
  S.designer.g.style.display = "none";
}
// a spring on a periodic clock: the state at t equals the state at t + T (seamless loops)
function periodicSpring(target, t, T, hz, zeta) {
  const dt = 1 / 240, w = 2 * Math.PI * hz;
  const t0 = Math.floor((t - 2 * T) / dt) * dt;     // two periods back: settled
  let x = target(t0), v = 0;
  for (let s = t0; s < t - 1e-9; s += dt) {
    const a = w * w * (target(s) - x) - 2 * zeta * w * v;
    v += a * dt; x += v * dt;
  }
  return x;
}
B.renderLoop = renderLoop;

})();
