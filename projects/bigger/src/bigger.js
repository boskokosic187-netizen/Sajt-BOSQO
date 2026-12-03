/* BIGGER. — one engine for the film, the loops, the boards and the live page.
   Builds the scene in SVG (characters as nested groups with pivots) and poses it from a
   deterministic render(t): keyframes with easing for acting, damped springs for overlap.
   Classic script: everything hangs on window.BIG. */
(function (G) {
"use strict";
const NS = "http://www.w3.org/2000/svg";
const BIG = G.BIG = G.BIG || {};

// ------------------------------------------------------------------ palette
const C = BIG.C = {
  paper: "#F4EEE3", ink: "#17161C", pink: "#FF4F8B", pinkDk: "#D93A72", pinkLt: "#FF8DB2",
  pig: "#9AA3B5", pigDk: "#5B6474", pigLt: "#B9C1CF", head: "#6E788C", headDk: "#4E566A",
  neckA: "#1FA88A", neckB: "#B04BA8",
  suit: "#20294A", suitDk: "#141A33", suitLt: "#34406A", shirt: "#F7D3DC", shirtDk: "#E4AFC0",
  iris: "#F28A1E", irisDk: "#C5600E", beak: "#3A3D4A", cere: "#EFEAE4", foot: "#E58BA6", footDk: "#B9607E",
  skin: "#EDB08C", skinDk: "#D08A68", hair: "#8A5634", hairDk: "#653C22", black: "#1D1B22", blackDk: "#0E0D12",
  pants: "#C7BEB6", pantsDk: "#A1968E", shoe: "#2A2328",
  rim: "#FF9A6E", rimPk: "#FF7E8E",
  white: "#FCFAF5", glass: "#DCE4EA",
};
BIG.LW = 5; // the one line weight (px on a 1080 short side), never scales

// ------------------------------------------------------------------ svg helpers
let UID = 0;
const uid = p => (p || "u") + (++UID) + "_";
function el(tag, at, parent) {
  const e = document.createElementNS(NS, tag);
  if (at) for (const k in at) if (at[k] != null) e.setAttribute(k === "href" ? "href" : k, at[k]);
  if (parent) parent.appendChild(e);
  return e;
}
function attr(e, at) { for (const k in at) e.setAttribute(k, at[k]); return e; }
const f1 = v => (Math.round(v * 10) / 10).toString();
const f3 = v => (Math.round(v * 1000) / 1000).toString();
function tf(e, x, y, r, sx, sy) {
  let s = `translate(${f1(x || 0)} ${f1(y || 0)})`;
  if (r) s += ` rotate(${f3(r)})`;
  if (sx != null && (sx !== 1 || (sy != null && sy !== 1))) s += ` scale(${f3(sx)} ${f3(sy == null ? sx : sy)})`;
  e.setAttribute("transform", s);
  return e;
}
BIG.el = el; BIG.tf = tf; BIG.uid = uid;

// path string from points: smooth closed curve (Catmull-Rom → cubic Bézier)
function smooth(pts, closed = true, k = 1) {
  const n = pts.length;
  const P = i => closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  const m = closed ? n : n - 1;
  for (let i = 0; i < m; i++) {
    const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6 * k, p1[1] + (p2[1] - p0[1]) / 6 * k];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6 * k, p2[1] - (p3[1] - p1[1]) / 6 * k];
    d += `C${f1(c1[0])} ${f1(c1[1])} ${f1(c2[0])} ${f1(c2[1])} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return closed ? d + "Z" : d;
}
BIG.smooth = smooth;

// ------------------------------------------------------------------ math & time
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const D2R = Math.PI / 180;
const E = BIG.E = {
  lin: t => t,
  in: t => t * t * t,
  out: t => 1 - Math.pow(1 - t, 3),
  io: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2,
  sine: t => .5 - .5 * Math.cos(Math.PI * t),
  back: t => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  inBack: t => { const c = 1.6; return (c + 1) * t * t * t - c * t * t; },
  elastic: t => t === 0 || t === 1 ? t : Math.pow(2, -9 * t) * Math.sin((t * 10 - .75) * (2 * Math.PI / 3)) + 1,
  hold: t => t < 1 ? 0 : 1,
};
BIG.clamp = clamp; BIG.lerp = lerp;

// keyframe track: [[t, value, ease?], ...]; ease shapes the segment that ENDS at that key
function key(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1, e] = keys[i];
    if (t <= t1) {
      const [t0, v0] = keys[i - 1];
      const u = (E[e || "io"])(clamp((t - t0) / (t1 - t0 || 1)));
      return v0 + (v1 - v0) * u;
    }
  }
  return keys[keys.length - 1][1];
}
BIG.key = key;

// damped spring following target(τ); state depends only on t (fixed grid from t − 3 s)
function spring(target, t, hz = 3, zeta = .35, win = 2.5) {
  const dt = 1 / 240, w = 2 * Math.PI * hz;
  let t0 = Math.max(0, Math.floor((t - win) / dt) * dt);
  let x = target(t0), v = 0;
  for (let s = t0; s < t - 1e-9; s += dt) {
    const a = w * w * (target(s) - x) - 2 * zeta * w * v;
    v += a * dt; x += v * dt;
  }
  return x;
}
BIG.spring = spring;

// value noise for small life (deterministic)
function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
function noise(x) { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(hash(i), hash(i + 1), u) * 2 - 1; }
BIG.noise = noise;

// deterministic blinks: every 2.2–4 s, 0.16 s long
function blink(t, seed) {
  let s = seed, at = .7 + (seed % 7) * .23;
  while (at < t + 1) {
    if (t >= at && t < at + .16) return Math.sin((t - at) / .16 * Math.PI);
    s = (s * 48271) % 2147483647;
    at += 2.2 + (s / 2147483647) * 1.8;
  }
  return 0;
}
BIG.blink = blink;

// characters are drawn on twos (12.5 drawings a second)
BIG.twos = t => Math.floor(t * 12.5 + 1e-6) / 12.5;

// ------------------------------------------------------------------ cel "solid"
// A shape with one shadow tone, a rim of window light on the lit edge and the one line.
// light comes from the left (the window): rim on the left edge, shadow on the right.
// opts: {rim:[dx,dy], sh:[dx,dy], line:true, rimC, shC}
function solid(parent, fill, shC, opts = {}) {
  const id = uid("s");
  const g = el("g", null, parent);
  const defs = el("defs", null, g);
  const p = el("path", { id, "vector-effect": "non-scaling-stroke" }, defs);
  const rim = opts.rim || [7, 2], sh = opts.sh || [14, 6];
  const c0 = el("clipPath", { id: id + "a" }, defs); el("use", { href: "#" + id }, c0);
  const c1 = el("clipPath", { id: id + "b" }, defs); el("use", { href: "#" + id, transform: `translate(${rim[0]} ${rim[1]})` }, c1);
  const a = el("g", { "clip-path": `url(#${id}a)` }, g);
  if (opts.rimC !== false) el("use", { href: "#" + id, fill: opts.rimC || C.rim }, a);
  const b = el("g", { "clip-path": `url(#${id}b)` }, a);
  el("use", { href: "#" + id, fill: shC || fill }, opts.rimC !== false ? b : a);
  const base = el("use", { href: "#" + id, fill, transform: `translate(${-sh[0]} ${-sh[1]})` }, opts.rimC !== false ? b : a);
  let line = null;
  if (opts.line !== false) line = el("use", { href: "#" + id, fill: "none", stroke: C.ink, "stroke-width": opts.lw || BIG.LW, "stroke-linejoin": "round", "stroke-linecap": "round" }, g);
  const o = { g, p, base, line, inner: a, d: null, set(d) { if (d !== o.d) { p.setAttribute("d", d); o.d = d; } return o; } };
  return o;
}
BIG.solid = solid;
// flat shape with the line (small parts)
function flat(parent, fill, at) {
  return el("path", Object.assign({ fill, stroke: C.ink, "stroke-width": BIG.LW, "stroke-linejoin": "round", "stroke-linecap": "round", "vector-effect": "non-scaling-stroke" }, at || {}), parent);
}
function line(parent, at) {
  return el("path", Object.assign({ fill: "none", stroke: C.ink, "stroke-width": BIG.LW, "stroke-linejoin": "round", "stroke-linecap": "round", "vector-effect": "non-scaling-stroke" }, at || {}), parent);
}
BIG.flat = flat; BIG.line = line;

// ------------------------------------------------------------------ the seed
// brand.json (python) holds the seed and the wordmark; the loader puts it on BIG.brand
BIG.SEED = "M12-50C38-28 40 8 34 26C26 50-4 58-22 46C-40 34-40 6-30-14C-20-34-4-46 12-50Z";
BIG.NOTCH = "M8-38C1-25-3-9 2 8C6-7 9-23 8-38Z";
function seed(parent, opts = {}) {
  const g = el("g", null, parent);
  const inner = el("g", null, g);
  const s = solid(inner, C.pink, C.pinkDk, { rim: [6, -3], sh: [9, 5], rimC: opts.rimC || C.pinkLt, line: opts.line !== false });
  s.set(BIG.SEED);
  el("path", { d: BIG.NOTCH, fill: opts.notch || C.white }, inner);
  return { g, inner, s };
}
BIG.seed = seed;

// ================================================================== THE PIGEON
// Parametric 3/4 rig: the body is a pear seen from any side; features sit on it by azimuth.
// turn θ: 0 faces the camera, +90 faces screen-right, 180 shows the back.
// Local units: feet at y = 0, about 420 tall.
function pigeon(parent) {
  const R = { g: el("g", null, parent) };
  const g = R.g;
  R.shadow = el("ellipse", { cx: 0, cy: 0, rx: 120, ry: 16, fill: "#000", opacity: .16 }, g);
  R.root = el("g", null, g);          // squash & stretch about the feet
  R.layer = {};                        // depth-sorted slots
  const order = ["tailB", "wingB", "legB", "legF", "tailF", "neck", "body", "front", "head", "wingF", "fx"];
  for (const k of order) R.layer[k] = el("g", null, R.root);
  // legs
  R.legs = [0, 1].map(() => {
    const lg = el("g", null, R.layer.legF);
    const shank = flat(lg, C.foot);
    const foot = flat(lg, C.foot);
    const trou = solid(lg, C.suit, C.suitDk, { rim: [5, 0], sh: [8, 3] });
    const cuff = flat(lg, C.suitLt);
    return { lg, shank, foot, trou, cuff };
  });
  // tail
  R.tail = solid(R.layer.tailB, C.pigDk, C.headDk, { rim: [6, 0], sh: [10, 6] });
  R.tailBand = el("path", { fill: C.ink, opacity: .8 }, R.tail.inner);
  // neck + head (one shape), the iridescent band clipped into it
  R.hn = solid(R.layer.neck, C.head, C.headDk, { rim: [7, 2], sh: [15, 4] });
  const gid = uid("gr");
  const grad = el("linearGradient", { id: gid, x1: 0, y1: 0, x2: 1, y2: .35 }, R.hn.g.firstChild);
  el("stop", { offset: 0, "stop-color": C.neckA }, grad); el("stop", { offset: .55, "stop-color": "#3E8F9A" }, grad); el("stop", { offset: 1, "stop-color": C.neckB }, grad);
  R.band = el("path", { fill: `url(#${gid})` }, R.hn.inner);
  R.sheen = el("path", { fill: "#7FE0C2", opacity: .55 }, R.hn.inner);
  R.bandSh = el("path", { fill: "#3B1F45", opacity: .35 }, R.hn.inner);
  // move the neck's line on top of the band
  R.hn.g.appendChild(R.hn.line);
  // body = jacket
  R.body = solid(R.layer.body, C.suit, C.suitDk, { rim: [8, 3], sh: [18, 8] });
  R.hem = line(R.layer.body, { opacity: .6 });
  // the shirt, tie and lapels stay inside the jacket's silhouette (plus the collar band over the neck)
  const fcl = uid("fc");
  const fcp = el("clipPath", { id: fcl }, el("defs", null, R.layer.front));
  el("use", { href: "#" + R.body.p.id }, fcp);
  el("rect", { x: -80, y: -340, width: 170, height: 62 }, fcp);
  const F = el("g", { "clip-path": `url(#${fcl})` }, R.layer.front);
  R.shirt = flat(F, C.shirt);
  R.shirtSh = el("path", { fill: C.shirtDk }, F);
  // the tie shows only inside the shirt's V: it tucks under the jacket where the lapels meet
  const tcl = uid("tc");
  const tcp = el("clipPath", { id: tcl }, el("defs", null, F));
  R.tieClip = el("path", null, tcp);
  R.tieClipK = el("rect", { width: 34, height: 30 }, tcp);
  R.tie = el("g", null, el("g", { "clip-path": `url(#${tcl})` }, F));
  R.tieBlade = flat(R.tie, C.pink);
  R.tieSh = el("path", { fill: C.pinkDk, opacity: .9 }, R.tie);
  R.tieKnot = flat(R.tie, C.pink);
  R.collar = flat(F, C.shirt);
  R.lapelFill = el("path", { fill: C.suitLt, opacity: .55 }, F);
  R.lapels = line(F);
  R.button = flat(F, C.suitLt);
  R.seam = line(F, { opacity: .7 });
  // head features
  R.face = el("g", null, R.layer.head);
  R.eyes = [0, 1].map(() => {
    const eg = el("g", null, R.face);
    const cl = uid("ec");
    const cp = el("clipPath", { id: cl }, eg);
    const shape = el("ellipse", { cx: 0, cy: 0, rx: 21, ry: 22 }, cp);
    const ring = el("ellipse", { cx: 0, cy: 0, rx: 24.5, ry: 25.5, fill: "#D9586A" }, eg);
    const ball = el("ellipse", { cx: 0, cy: 0, rx: 21, ry: 22, fill: C.iris }, eg);
    const inner = el("g", { "clip-path": `url(#${cl})` }, eg);
    const irisSh = el("path", { d: "M-24-4C-12 6 12 6 24-4V30H-24Z", fill: C.irisDk, opacity: .55 }, inner);
    const pupil = el("ellipse", { cx: 0, cy: 0, rx: 9, ry: 10, fill: C.ink }, inner);
    const hl = el("ellipse", { cx: -6, cy: -8, rx: 5, ry: 4.5, fill: "#fff" }, inner);
    const hl2 = el("ellipse", { cx: 6, cy: 7, rx: 2.4, ry: 2.2, fill: "#fff", opacity: 0 }, inner);
    const lid = el("path", { fill: C.headDk }, inner);
    const lidLo = el("path", { fill: C.head }, inner);
    const outline = line(eg, { d: "M-21 0A21 22 0 1 0 21 0A21 22 0 1 0-21 0" });
    const lidLine = line(eg);
    const brow = el("path", { fill: C.ink }, eg);
    return { eg, shape, ring, ball, pupil, hl, hl2, lid, lidLo, lidLine, brow, outline, irisSh };
  });
  R.beak = el("g", null, R.face);
  R.beakLo = flat(R.beak, C.beak);
  R.mouthIn = el("path", { fill: "#7A2E45" }, R.beak);
  R.beakUp = flat(R.beak, C.beak);
  R.beakHl = el("path", { fill: "#62677A" }, R.beak);
  R.cere = flat(R.beak, C.cere);
  R.drool = flat(R.layer.fx, "#CFE8F2", { opacity: 0 });
  R.crumbs = el("g", null, R.layer.fx);
  // wings (sleeves + feather hands)
  R.wings = [0, 1].map(i => {
    const wg = el("g", null, i ? R.layer.wingB : R.layer.wingF);
    const fan = el("g", null, wg);
    const feathers = [];
    for (let k = 0; k < 7; k++) {
      const fg = el("g", null, fan);
      const fs = solid(fg, C.pigLt, C.pig, { rim: [4, 0], sh: [6, 3], lw: BIG.LW });
      const tip = el("path", { fill: C.headDk }, fs.inner);
      const bar = el("path", { fill: C.ink, opacity: .85 }, fs.inner);
      feathers.push({ fg, fs, tip, bar });
    }
    const sleeve = solid(wg, C.suit, C.suitDk, { rim: [7, 0], sh: [12, 4] });
    const cuff = flat(wg, C.shirt);
    return { wg, fan, feathers, sleeve, cuff };
  });
  R.state = {};
  return R;
}
BIG.pigeon = pigeon;

// the default pose; every value can be keyed
BIG.PIG0 = {
  x: 0, y: 0, s: 1, sq: 1, turn: 55, lean: 0, rot: 0,
  headX: 0, headY: 0, headRot: 0, headTurn: 0, neck: 0,
  look: [0, 0], lid: .38, lidLo: 0, brow: 0, browIn: .6, pupil: 1, glassy: 0, blink: 0,
  beak: 0, chew: 0, drool: 0,
  wing: [{ up: 8, out: 0, spread: 0, bend: 0 }, { up: 8, out: 0, spread: 0, bend: 0 }],
  tie: 0, puff: 0, legs: [0, 0], seated: 0, smear: 0, smearDir: 0, shadow: 1, crumbs: 0,
};

// body half-width at height y (the pear), for placing features on the surface
const PB = [[-84, 62], [-92, 104], [-118, 128], [-150, 134], [-190, 128], [-230, 112], [-262, 92], [-288, 62], [-300, 0]];
function bodyW(y) {
  if (y >= PB[0][0]) return PB[0][1];
  for (let i = 1; i < PB.length; i++) if (y >= PB[i][0]) {
    const [y0, w0] = PB[i - 1], [y1, w1] = PB[i];
    return lerp(w0, w1, (y - y0) / (y1 - y0));
  }
  return 0;
}

function posePigeon(R, P) {
  const p = Object.assign({}, BIG.PIG0, P);
  const th = p.turn * D2R;
  // features are cheated toward the camera in 3/4 so the face reads (profile stays profile)
  const thF = th - 14 * D2R * Math.sin(2 * th);
  const sTh = Math.sin(th), cTh = Math.cos(th);
  tf(R.g, p.x, p.y, 0, p.s);
  // squash & stretch about the feet, smear along its direction
  const sx = 1 / Math.sqrt(p.sq), sy = p.sq;
  let rootT = `rotate(${f3(p.rot)}) scale(${f3(sx)} ${f3(sy)})`;
  R.root.setAttribute("transform", rootT);
  R.shadow.setAttribute("opacity", f3(.16 * p.shadow));
  R.shadow.setAttribute("rx", f1(110 + 30 * Math.abs(sTh)));

  // ---- body (pear), a little puff in the chest when proud
  const bodyPts = [];
  const N = 20;
  for (let i = 0; i < N; i++) {
    const a = i / N * Math.PI * 2;
    // y runs -304 (top) to -82 (bottom)
    const yy = -192 - Math.cos(a) * 108;
    const w = bodyW(yy) * (1 + p.puff * .06 * Math.max(0, Math.cos(a + .6)));
    bodyPts.push([Math.sin(a) * w + p.puff * 6 * sTh * Math.max(0, -Math.cos(a)), yy]);
  }
  R.body.set(smooth(bodyPts));
  const lean = p.lean;           // forward lean in degrees (toward facing side)
  const bodyTf = `rotate(${f3(lean * Math.sign(sTh || 1))} 0 -90)`;
  for (const k of ["body", "front", "wingF", "wingB", "neck", "head", "fx", "tailB", "tailF"]) R.layer[k].setAttribute("transform", bodyTf);

  // ---- front of the jacket: shirt V, tie, lapels (only when the front shows)
  const fv = Math.cos(thF) > 0.2;
  const showF = (az, y) => Math.cos(thF + az) > 0.05;
  const proj = (az, y, out = 0) => [Math.sin(thF + az) * (bodyW(y) + out), y];
  R.layer.front.style.display = fv ? "" : "none";
  if (fv) {
    const lapA = 30 * D2R;
    const top = -296, vY = -196;
    const L0 = proj(-lapA, top), R0 = proj(lapA, top), V = proj(0, vY);
    const Lm = proj(-lapA * .55, -250), Rm = proj(lapA * .55, -250);
    const shirtD = `M${f1(L0[0])} ${top}Q${f1(Lm[0] - 4)} -244 ${f1(V[0])} ${vY}Q${f1(Rm[0] + 4)} -244 ${f1(R0[0])} ${top}Z`;
    R.shirt.setAttribute("d", shirtD);
    R.tieClip.setAttribute("d", shirtD);
    R.shirtSh.setAttribute("d", `M${f1(L0[0] + 6)} ${top + 8}Q${f1(Lm[0] + 2)} -244 ${f1(V[0])} ${vY + 4}Q${f1(Lm[0] + 10)} -250 ${f1(L0[0] + 14)} ${top + 8}Z`);
    // the V's centre line (the chest's front meridian): the knot and the tie sit on it
    const cq = s => {
      const a = (1 - s) * (1 - s), b = 2 * s * (1 - s), c = s * s;
      return [a * (L0[0] + R0[0]) / 2 + b * (Lm[0] + Rm[0]) / 2 + c * V[0], a * top + b * -244 + c * vY];
    };
    const K = cq(.1), Kt = cq(.9);
    const tieA = -Math.atan2(Kt[0] - K[0], Kt[1] - K[1]) / D2R + clamp(p.tie, -12, 12);
    // collar points round the neck, closing over the knot
    const wc = (R0[0] - L0[0]) / 2 + 8, Tc = (L0[0] + R0[0]) / 2;
    R.collar.setAttribute("d", `M${f1(Tc - wc)} -306L${f1(K[0] - 10)} ${f1(K[1] + 14)}L${f1(K[0])} ${f1(K[1] - 2)}L${f1(K[0] + 10)} ${f1(K[1] + 14)}L${f1(Tc + wc)} -306Q${f1(Tc)} -298 ${f1(Tc - wc)} -306Z`);
    // lapels: the jacket edges folding back (the inner edge follows the shirt's curve)
    const Lo = proj(-lapA * 1.7, -268), Ro = proj(lapA * 1.7, -268);
    R.lapels.setAttribute("d", `M${f1(L0[0])} ${top}L${f1(Lo[0])} -262L${f1(V[0] - 4)} ${vY - 10}M${f1(R0[0])} ${top}L${f1(Ro[0])} -262L${f1(V[0] + 4)} ${vY - 10}`);
    R.lapelFill.setAttribute("d", `M${f1(L0[0])} ${top}L${f1(Lo[0])} -262L${f1(V[0] - 4)} ${vY - 10}L${f1(V[0])} ${vY}Q${f1(Lm[0] - 4)} -244 ${f1(L0[0])} ${top}Z M${f1(R0[0])} ${top}L${f1(Ro[0])} -262L${f1(V[0] + 4)} ${vY - 10}L${f1(V[0])} ${vY}Q${f1(Rm[0] + 4)} -244 ${f1(R0[0])} ${top}Z`);
    const B1 = proj(0, -172);
    R.button.setAttribute("d", `M${f1(B1[0] - 6)} -172a6 6 0 1 0 12 0a6 6 0 1 0-12 0`);
    R.seam.setAttribute("d", `M${f1(V[0])} ${vY}Q${f1(proj(0, -150)[0])} -150 ${f1(proj(0, -110)[0] - 2)} -86`);
    // tie: knot under the collar, the blade down the meridian, swinging a little on its spring
    attr(R.tieClipK, { x: f1(K[0] - 17), y: f1(K[1] - 16) });
    tf(R.tie, K[0], K[1], tieA, Math.max(.35, Math.cos(thF)), 1);
    R.tieKnot.setAttribute("d", "M-9-6L9-6L6 9L-6 9Z");
    R.tieBlade.setAttribute("d", "M-6 8L6 8L13 80L0 96L-13 80Z");
    R.tieSh.setAttribute("d", "M2 9L6 8L13 80L0 96L5 80Z");
  }
  // back seam when we see the back
  const bk = y => f1(Math.sin(th + Math.PI) * bodyW(y));
  R.hem.setAttribute("d", cTh < -.25 ? `M${bk(-210)} -210Q${bk(-150)} -150 ${bk(-100)} -92` : "");

  // ---- legs (hidden when seated)
  R.layer.legF.style.display = R.layer.legB.style.display = p.seated > .5 ? "none" : "";
  R.legs.forEach((L, i) => {
    const az = (i ? 1 : -1) * 32 * D2R;
    const z = Math.cos(th + az);
    (z >= 0 ? R.layer.legF : R.layer.legB).appendChild(L.lg);
    const lx = Math.sin(th + az) * 56;
    const lift = p.legs[i] || 0;              // 0..1 step lift
    const fwd = (p.legStep ? p.legStep[i] : 0) * sTh;
    const fy = -lift * 26;
    const fx = lx + fwd;
    // trouser leg + cuff: the top starts well up inside the jacket and leans with it, so the body always covers it
    const lr = lean * Math.sign(sTh || 1) * D2R, cr = Math.cos(lr), sr = Math.sin(lr);
    const rp = (x, y) => `${f1(x * cr - (y + 90) * sr)} ${f1(x * sr + (y + 90) * cr - 90)}`;
    L.trou.set(`M${rp(lx - 22, -146)}L${rp(lx + 22, -146)}C${f1(lx + 28)} -104 ${f1(lx + 30)} -66 ${f1(lx + 27)} -47Q${f1(lx)} -40 ${f1(lx - 27)} -47C${f1(lx - 30)} -66 ${f1(lx - 28)} -104 ${rp(lx - 22, -146)}Z`);
    L.cuff.setAttribute("d", `M${f1(lx - 27)} -54Q${f1(lx)} -48 ${f1(lx + 27)} -54L${f1(lx + 26)} -42Q${f1(lx)} -36 ${f1(lx - 26)} -42Z`);
    // shank to the foot
    const ax = lerp(lx, fx, .6), ay = -42;
    L.shank.setAttribute("d", `M${f1(ax - 8)} ${ay}L${f1(ax + 8)} ${ay}L${f1(fx + 7)} ${f1(fy - 8)}L${f1(fx - 7)} ${f1(fy - 8)}Z`);
    // foot: three toes forward (toward facing), one back; foreshortened by the turn
    const tl = 40 * Math.abs(sTh) + 14, side = sTh >= 0 ? 1 : -1;
    const spread = 11 + 12 * Math.abs(cTh);
    const toes = [-1, 0, 1].map(k => [fx + side * tl + k * spread * (Math.abs(cTh) + .2) * .9, fy - 2 + k * k * 2 * Math.abs(sTh) + (k * 3 * Math.abs(cTh))]);
    let fd = `M${f1(fx - 8)} ${f1(fy - 9)}`;
    for (const t of toes) fd += `L${f1(t[0])} ${f1(t[1] - 3)}Q${f1(t[0] + side * 6)} ${f1(t[1])} ${f1(t[0])} ${f1(t[1] + 3)}L${f1(fx)} ${f1(fy + 1)}`;
    fd += `L${f1(fx - side * (10 + 8 * Math.abs(sTh)))} ${f1(fy + 1)}L${f1(fx - side * 4)} ${f1(fy - 6)}Z`;
    L.foot.setAttribute("d", fd);
  });

  // ---- tail: fans out behind; shows in profile and from the back
  const tz = Math.cos(th + Math.PI);
  const tailVis = (Math.abs(sTh) > .25 || tz > 0) && p.seated < .5;
  R.tail.g.style.display = tailVis ? "" : "none";
  if (tailVis) {
    (tz > .3 ? R.layer.tailF : R.layer.tailB).appendChild(R.tail.g);
    const bx = Math.sin(th + Math.PI) * 70, dir = -Math.sign(sTh || 1);
    const len = 46 * Math.abs(sTh) + 14, wide = 24 + 26 * Math.abs(cTh);
    const t0 = [bx * .9, -116], t1 = [bx + dir * len, -72], t2 = [bx + dir * (len - 8), -56];
    R.tail.set(`M${f1(t0[0] - wide * .6)} ${t0[1] - 10}Q${f1(t1[0] - dir * 6)} ${f1(t1[1] - 26)} ${f1(t1[0] + dir * 10)} ${f1(t1[1])}L${f1(t2[0] + dir * 6)} ${f1(t2[1])}Q${f1(t2[0] - dir * 30)} ${f1(t2[1] + 6)} ${f1(t0[0] + wide * .6)} ${t0[1] + 16}Z`);
    R.tailBand.setAttribute("d", `M${f1(t1[0] - dir * 14)} ${f1(t1[1] - 10)}L${f1(t1[0] + dir * 14)} ${f1(t1[1])}L${f1(t2[0] + dir * 10)} ${f1(t2[1] + 4)}L${f1(t2[0] - dir * 18)} ${f1(t2[1] + 6)}Z`);
  }

  // ---- head and neck
  const hx = 34 * sTh + p.headX, hy = p.headY;
  const hd = { x: hx, y: -352 + hy };
  const hr = 67;
  // neck from the collar to the head, then the dome
  const nw = 66, nTop = hd.y + 22;
  const neckBend = p.neck;          // forward stretch of the neck (head bob, peck)
  const hn = [
    [-nw + 4 * sTh, -258], [-nw + 6 * sTh + neckBend * .3, -300], [hd.x - hr * .98, nTop - 10],
    [hd.x - hr * .78, hd.y - hr * .66], [hd.x, hd.y - hr * 1.02], [hd.x + hr * .8, hd.y - hr * .64],
    [hd.x + hr * 1.01, hd.y + 6], [hd.x + hr * .9 + 6 * sTh, nTop + 8], [nw + 8 * sTh + neckBend * .5, -300], [nw + 4 * sTh, -258],
  ];
  R.hn.set(smooth(hn, true, .95));
  // iridescent band round the neck, just above the collar
  const by0 = -288, by1 = Math.min(-306, nTop + 4);
  R.band.setAttribute("d", `M-90 ${by0 + 30}L90 ${by0 + 30}L90 ${f1(by1)}Q${f1(hd.x + 30)} ${f1(by1 - 18)} ${f1(hd.x)} ${f1(by1 - 6)}Q${f1(hd.x - 40)} ${f1(by1 + 8)} -90 ${f1(by1 - 6)}Z`);
  R.sheen.setAttribute("d", `M${f1(-40 + 10 * sTh)} ${by0 - 2}q14-22 34-26q-10 14-12 28Z M${f1(10 + 14 * sTh)} ${by0 + 4}q10-14 26-16q-8 10-8 18Z`);
  R.bandSh.setAttribute("d", `M-90 ${by0 + 30}L90 ${by0 + 30}L90 ${by0 + 4}Q0 ${by0 - 8}-90 ${by0 + 4}Z`);

  // head group rotation (tilt, peck) about the neck base
  R.layer.head.setAttribute("transform", bodyTf + ` rotate(${f3(p.headRot)} ${f1(hd.x)} ${f1(hd.y + 40)})`);
  R.hn.g.setAttribute("transform", `rotate(${f3(p.headRot * .5)} ${f1(hd.x)} ${f1(hd.y + 60)})`);

  // ---- eyes
  const thH = thF + p.headTurn * D2R;
  const eyeAz = 34 * D2R;
  const eyeY = hd.y - 10;
  const depth = [];
  R.eyes.forEach((e, i) => {
    const az = thH + (i ? eyeAz : -eyeAz);
    const z = Math.cos(az);
    const vis = z > 0.1;
    e.eg.style.display = vis ? "" : "none";
    if (!vis) return;
    const ex = hd.x + Math.sin(az) * hr * .78;
    const fs = clamp(.5 + .5 * Math.max(0, z), .5, 1);
    const big = i === (sTh >= 0 ? 0 : 1) ? 1 : .9;   // the near eye a touch bigger
    tf(e.eg, ex, eyeY, 0, fs * big, big);
    // pupil: look direction, size (hungry = big), glassy highlights
    const lx = clamp(p.look[0], -1, 1) * 7 + Math.sin(az) * 3, ly = clamp(p.look[1], -1, 1) * 6;
    const pr = 8.5 * p.pupil;
    attr(e.pupil, { cx: f1(lx), cy: f1(ly), rx: f1(pr), ry: f1(pr * 1.08) });
    attr(e.hl, { cx: f1(lx - 5 - p.glassy * 2), cy: f1(ly - 7), rx: f1(4.6 + p.glassy * 2.5), ry: f1(4.2 + p.glassy * 2.2) });
    attr(e.hl2, { cx: f1(lx + 5), cy: f1(ly + 6), opacity: f3(p.glassy) });
    // lids: upper heavy lid (grumpy/smug), lower lid for squints; blink closes both
    const lid = clamp(p.lid + p.blink * (1 - p.lid)), lo = clamp(p.lidLo + p.blink * .0);
    const ang = (p.browIn * 10 + p.brow * 12) * (i ? -1 : 1) * (sTh >= 0 ? 1 : -1);
    const ly0 = -24 + lid * 46;
    e.lid.setAttribute("d", `M-30-40H30V${f1(ly0 - ang * .55)}Q0 ${f1(ly0 + 6 * (1 - lid))}-30 ${f1(ly0 + ang * .55)}Z`);
    e.lid.setAttribute("fill", lid > .85 ? C.head : "#5A6377");
    const ly1 = 24 - lo * 30;
    e.lidLo.setAttribute("d", `M-30 40H30V${f1(ly1)}Q0 ${f1(ly1 - 6)}-30 ${f1(ly1)}Z`);
    e.lidLine.setAttribute("d", lid > .02 ? `M-20 ${f1(Math.min(18, ly0 + ang * .45 - 1))}Q0 ${f1(ly0 + 6 * (1 - lid))} 20 ${f1(Math.min(18, ly0 - ang * .45 - 1))}` : "");
    // brow: a thick tapered stroke above the lid
    const bA = (p.brow * 16 + p.browIn * 10) * (i ? -1 : 1) * (sTh >= 0 ? 1 : -1);
    const by = -30 + p.brow * -6 + lid * 6;
    e.brow.setAttribute("d", `M-26 ${f1(by + bA * .5 + 2)}Q0 ${f1(by - 10)} 26 ${f1(by - bA * .5 + 2)}L24 ${f1(by - bA * .5 - 6)}Q0 ${f1(by - 19)}-24 ${f1(by + bA * .5 - 6)}Z`);
    const shut = lid > .9;
    for (const q of [e.ring, e.ball, e.outline]) q.style.display = shut ? "none" : "";
    e.eg.querySelector("g").style.display = shut ? "none" : "";
    if (shut) e.lidLine.setAttribute("d", p.happy ? "M-19 6Q0-14 19 6" : "M-19-2Q0 14 19-2");
    depth.push([z, e.eg]);
  });
  // ---- beak: base on the face, points where the head faces
  const bz = Math.cos(thH);
  const bAz = Math.sin(thH);
  const bx = hd.x + bAz * hr * .93, byy = hd.y + 8;
  const bl = Math.max(.42, Math.abs(bAz));        // foreshortened length
  const dirA = (bAz >= 0 ? 0 : 180) + (1 - Math.abs(bAz)) * 74 * (bAz >= 0 ? 1 : -1);
  tf(R.beak, bx, byy, dirA + (p.beakRot || 0), bl, bAz >= 0 ? 1 : -1);
  const op = clamp(p.beak + p.chew * .5) * 34;  // lower mandible open angle
  const front = Math.abs(bAz) < .3;
  if (front) {
    tf(R.beak, bx, byy - 4, 0, 1, 1);
    R.beakUp.setAttribute("d", "M-15-6C-8-14 8-14 15-6C10 4 4 14 0 20C-4 14-10 4-15-6Z");
    R.beakHl.setAttribute("d", "M-8-6C-4-10 4-10 8-6C4-4-4-4-8-6Z");
    R.cere.setAttribute("d", "M-13-8C-8-18 8-18 13-8C6-4-6-4-13-8Z");
    R.beakLo.setAttribute("d", "M-10 6C-4 10 4 10 10 6C6 14 2 22 0 24C-2 22-6 14-10 6Z");
    R.beakLo.setAttribute("transform", `translate(0 ${f1(op * .5)})`);
    R.mouthIn.setAttribute("d", op > 1 ? `M-11 4C-4 ${f1(8 + op * .5)} 4 ${f1(8 + op * .5)} 11 4Z` : "");
  } else {
  R.beakUp.setAttribute("d", "M-4-12C12-15 30-10 41 3C43 7 40 9 37 7C28 3 14 2-4 3Z");
  R.beakHl.setAttribute("d", "M4-9C14-11 24-8 32-2C22-5 12-6 4-5Z");
  R.cere.setAttribute("d", "M-6-11C-2-20 12-21 16-12C12-7 0-6-6-11Z");
  R.beakLo.setAttribute("d", "M-4 3C10 3 24 4 33 7C26 13 10 14-4 12Z");
  R.beakLo.setAttribute("transform", `rotate(${f3(op)} -4 3)`);
  R.mouthIn.setAttribute("d", op > 1 ? `M-4 3L33 6L${f1(33 * Math.cos(op * D2R))} ${f1(6 + 33 * Math.sin(op * D2R))}Z` : "");
  }
  R.beak.style.display = bz > -0.4 ? "" : "none";
  depth.push([bz + .05, R.beak]);
  depth.sort((a, b) => a[0] - b[0]).forEach(d => R.face.appendChild(d[1]));
  // drool from the beak tip
  R.drool.setAttribute("opacity", f3(clamp(p.drool * 3)));
  if (p.drool > 0) {
    const dx = bx + 30 * bl * (bAz >= 0 ? 1 : -1), dy = byy + 10, dl = 10 + p.drool * 40;
    R.drool.setAttribute("d", `M${f1(dx - 3)} ${f1(dy)}Q${f1(dx - 3)} ${f1(dy + dl * .6)} ${f1(dx - 6)} ${f1(dy + dl)}a6 6 0 1 0 12 0Q${f1(dx + 3)} ${f1(dy + dl * .6)} ${f1(dx + 3)} ${f1(dy)}Z`);
  }

  // ---- wings: sleeves from the shoulders, feather hands at the cuffs
  R.wings.forEach((W, i) => {
    const w = Object.assign({ up: 10, spread: 0, bend: 0, curl: 0 }, p.wing[i] || {});
    const az = (i ? 90 : -90) * D2R;      // 0: bird's right (near when facing right)
    const z = Math.cos(th + az);
    (z >= -0.05 ? R.layer.wingF : R.layer.wingB).appendChild(W.wg);
    const sxw = Math.sin(th + az);
    const sx0 = sxw * 98, sy0 = -258;
    const side = sxw >= 0 ? 1 : -1;
    // up: degrees away from hanging (0 = down along the body, 180 = straight up)
    tf(W.wg, sx0, sy0, -side * w.up, 1);
    const len = 112;
    W.sleeve.set(`M${-28 * side} -14C${-44 * side} 34 ${-34 * side} 82 ${-20 * side} ${len}L${20 * side} ${len}C${30 * side} 80 ${32 * side} 30 ${26 * side} -14C${12 * side} -30 ${-14 * side} -30 ${-28 * side} -14Z`);
    W.cuff.setAttribute("d", `M-21 ${len - 6}L21 ${len - 6}L19 ${len + 8}L-19 ${len + 8}Z`);
    // feathers: folded = a mitten, spread = a big fan with the two dark wing bars
    const sp = clamp(w.spread);
    tf(W.fan, 0, len + 4, (w.bend || 0) * side, 1);
    const n = W.feathers.length;
    W.feathers.forEach((F, k) => {
      const u = k / (n - 1) - .5;              // -.5 (inner, secondaries) … .5 (outer, primaries)
      // folded: a soft mitten of 7 overlapping feathers; spread: a real wing, primaries longest at the outside
      const fl = lerp(38 + 10 * (1 - Math.abs(u) * 2), 72 + (u + .5) * 92, sp);
      const fw = lerp(12, 17 - (u + .5) * 3, sp);
      const fa = (u * lerp(30, 118, sp) - sp * 34 + w.curl * u * 30) * side;
      tf(F.fg, u * lerp(22, 12, sp), 0, fa, 1);
      F.fs.set(`M${-fw} 0C${-fw * 1.1} ${fl * .45} ${-fw * .7} ${fl * .9} ${fw * .15} ${fl}C${fw * .8} ${fl * .9} ${fw * 1.05} ${fl * .45} ${fw} 0Z`);
      F.tip.setAttribute("d", `M-30 ${f1(fl * (u > 0 ? .62 : .78))}H30V${f1(fl + 10)}H-30Z`);
      F.tip.setAttribute("fill", u > 0 ? C.headDk : C.pigDk);
      // one dark wing bar across the secondaries, only when the wing is open
      F.bar.setAttribute("d", `M-30 ${f1(fl * .42)}H30V${f1(fl * .42 + 12)}H-30Z`);
      F.bar.setAttribute("opacity", f3(.82 * clamp((sp - .25) * 3) * (u < .05 ? 1 : 0)));
    });  });

  // crumbs (chewing)
  R.crumbs.style.display = p.crumbs > 0 ? "" : "none";
  return p;
}
BIG.posePigeon = posePigeon;

// ================================================================== THE DESIGNER
// Long, thin, black turtleneck, round black glasses, messy brown hair. Faces left (3/4).
// Local units: feet at y = 0, about 700 tall.
const HANDS = {
  // wrist at 0,0, the hand hangs along +y; four fingers (thumb + three)
  relax: "M-12 0C-17 8-17 22-13 30C-12 40-8 44-4 40C-2 46 4 46 6 40C10 44 15 40 14 32C18 26 17 14 13 4C8-2-6-2-12 0Z",
  open: "M-12 0C-18 8-18 20-14 28L-20 50C-22 56-14 58-12 52L-7 34L-6 56C-6 62 2 62 2 56L3 34L9 52C11 58 18 56 16 50L12 30C16 22 16 10 12 2C6-3-6-3-12 0Z",
  point: "M-12 0C-17 8-17 22-12 30C-9 36-2 36 2 32L2 64C2 70 10 70 10 64L10 30C16 24 16 12 12 3C6-3-6-3-12 0Z",
  hold: "M-13 0C-19 10-18 26-12 34C-6 40 8 40 13 32C18 24 17 10 12 2C6-3-6-3-13 0Z",
  fist: "M-14 0C-20 10-19 26-13 34C-6 40 8 40 13 32C18 24 17 10 12 2C6-3-6-3-14 0Z",
};
// the thumb, drawn over the palm
const THUMB = {
  relax: "M-13 16C-20 20-23 28-19 33C-15 35-11 30-9 25",
  open: "M-14 16C-24 16-32 22-30 28C-28 32-20 28-12 26",
  point: "M-13 16C-21 20-24 28-19 32C-15 34-11 28-9 24",
  hold: "M-14 14C-22 18-22 30-16 32C-12 34-9 28-9 22",
  fist: "M-6 34L-6 24M2 35L2 25M9 31L9 22",
};
const MOUTH = {
  rest: "M-41-27Q-33-23-24-28",
  MBP: "M-42-26Q-33-23-23-27",
  AI: "M-43-29Q-33-33-21-30Q-23-12-33-10Q-43-12-43-29Z",
  E: "M-45-29Q-33-33-19-30Q-23-18-33-17Q-43-19-45-29Z",
  O: "M-41-24C-41-34-27-34-27-24C-27-12-41-12-41-24Z",
  UW: "M-38-24C-38-30-29-30-29-24C-29-17-38-17-38-24Z",
  FV: "M-43-28Q-33-31-21-28Q-25-20-33-20Q-41-21-43-28Z",
  grin: "M-50-31Q-33-26-13-34Q-17-17-33-15Q-46-18-50-31Z",
  smile: "M-45-31Q-33-27-20-32Q-22-18-33-16Q-43-19-45-31Z",
  frown: "M-42-22Q-33-30-24-23",
  oh: "M-37-23C-37-29-30-29-30-23C-30-17-37-17-37-23Z",
  flat: "M-42-25L-24-25",
};
const TEETH = {
  E: "M-42-29Q-33-32-21-29L-22-25Q-33-28-42-25Z",
  grin: "M-47-30Q-33-26-15-33L-16-23Q-33-19-46-22Z",
  FV: "M-41-28Q-33-30-23-28L-24-24Q-33-26-41-24Z",
  smile: "M-43-30Q-33-27-22-31L-23-27Q-33-24-43-27Z",
};
BIG.MOUTH = MOUTH; BIG.HANDS = HANDS;
function designer(parent) {
  const R = { g: el("g", null, parent) };
  const g = R.g;
  R.shadow = el("ellipse", { cx: 0, cy: 0, rx: 90, ry: 13, fill: "#000", opacity: .16 }, g);
  R.root = el("g", null, g);
  const arm = (layer) => {
    const sh = el("g", null, layer);
    const up = solid(sh, C.black, C.blackDk, { rim: [3, 0], sh: [8, 3], rimC: "#8E3F33" });
    up.set("M-13-6C-15 40-14 80-11 116L11 116C14 80 15 40 13-6C8-16-8-16-13-6Z");
    const fo = el("g", null, sh);
    const lo = solid(fo, C.black, C.blackDk, { rim: [3, 0], sh: [8, 3], rimC: "#8E3F33" });
    lo.set("M-12-4C-13 36-12 72-10 106L10 106C12 72 13 36 12-4C8-12-8-12-12-4Z");
    const hand = el("g", null, fo);
    const remote = el("g", { style: "display:none" }, hand);
    flat(remote, "#2E2C36", { d: "M-9 6L9 6L8 62L-8 62Z" });
    el("circle", { cx: 0, cy: 18, r: 3.5, fill: C.pink }, remote);
    const hs = solid(hand, C.skin, C.skinDk, { rim: [4, 0], sh: [5, 3], rimC: "#FFC39A" });
    const th = flat(hand, C.skin);
    hand.insertBefore(remote, null);
    const cuff = flat(fo, C.black, { d: "M-11 98L11 98L11 110L-11 110Z" });
    return { sh, up, fo, lo, hand, hs, th, remote, cuff };
  };
  R.armF = arm(R.root);                      // the far arm, behind the body
  R.legs = [0, 1].map(() => {
    const lg = el("g", null, R.root);
    const leg = solid(lg, C.pants, C.pantsDk, { rim: [4, 0], sh: [9, 3], rimC: "#EBC6AE" });
    const shoe = solid(lg, C.shoe, "#140F12", { rim: [5, 0], sh: [6, 2], rimC: "#FF8A6A" });
    return { lg, leg, shoe };
  });
  R.torso = solid(R.root, C.black, C.blackDk, { rim: [4, 1], sh: [14, 4], rimC: "#C4543F" });
  R.fold = line(R.root, { stroke: "#3A3742", opacity: .9 });
  R.headG = el("g", null, R.root);         // neck + head, pivot at the neck base
  R.neck = solid(R.headG, C.skin, C.skinDk, { rim: [5, 0], sh: [8, 0], rimC: "#FFC39A" });
  R.collar = solid(R.root, C.black, C.blackDk, { rim: [4, 1], sh: [8, 3], rimC: "#C4543F" });
  R.root.appendChild(R.headG);
  R.head = el("g", null, R.headG);
  R.hairB = solid(R.head, C.hair, C.hairDk, { rim: [7, 2], sh: [10, 6], rimC: "#E79A6A" });
  R.curls = line(R.hairB.g, { stroke: C.hairDk, "stroke-width": 4 });
  R.ear = solid(R.head, C.skin, C.skinDk, { rim: [4, 0], sh: [5, 2], rimC: "#FFC39A" });
  R.earIn = line(R.ear.g, { d: "M30-66Q38-60 33-52" });
  R.face = solid(R.head, C.skin, C.skinDk, { rim: [6, 2], sh: [11, 3], rimC: "#FFC39A" });
  R.blush = el("ellipse", { cx: -6, cy: -38, rx: 13, ry: 8, fill: "#F0828A", opacity: .45 }, R.head);
  R.mouthG = el("g", null, R.head);
  R.mouth = flat(R.mouthG, "#5A1E2A");
  R.teeth = el("path", { fill: "#fff" }, R.mouthG);
  R.mouthG.appendChild(R.mouth);
  R.mouthLine = R.mouth;
  R.eyes = [0, 1].map(() => {
    const eg = el("g", null, R.head);
    const wh = el("ellipse", { rx: 8, ry: 10, fill: "#fff" }, eg);
    const pu = el("ellipse", { rx: 4.6, ry: 5.4, fill: C.ink }, eg);
    const lid = el("path", { fill: C.skin }, eg);
    const lidL = line(eg, { "stroke-width": 3.5 });
    return { eg, wh, pu, lid, lidL };
  });
  R.brows = [0, 1].map(() => el("path", { fill: C.hairDk }, R.head));
  R.glasses = el("g", null, R.head);
  R.lens = [0, 1].map(() => el("path", { fill: "#E9F1F4", opacity: .18 }, R.glasses));
  R.rims = el("path", { fill: C.ink, "fill-rule": "evenodd" }, R.glasses);
  R.glint = el("path", { fill: "#fff", opacity: .7 }, R.glasses);
  // the nose: in 3/4 it sits in front of the far lens, under the bridge
  R.nose = flat(R.head, C.skin);
  R.sweat = el("g", null, R.head);
  for (let i = 0; i < 3; i++) flat(R.sweat, "#BFE6F5", { d: "M0-10C4-4 7 0 7 4A7 7 0 1 1-7 4C-7 0-4-4 0-10Z" });
  R.armN = arm(R.root);                      // the near arm, in front
  R.fx = el("g", null, R.root);
  return R;
}
BIG.designer = designer;

BIG.DES0 = {
  x: 0, y: 0, s: 1, sqx: 1, sqy: 1, lean: 0, rot: 0, bob: 0, t: 0,
  headRot: 0, headX: 0, headY: 0, neck: 0,
  look: [0, 0], lid: 0, lidF: null, blink: 0, brow: 0, browIn: 0, mouth: "rest", smile: 0,
  armN: { sh: 8, el: 6, hand: "relax", hr: 0, remote: false }, armF: { sh: -6, el: 4, hand: "relax", hr: 0 },
  sweat: 0, glasses: 0, glassesTilt: 0, hair: 0, hairSwing: 0, tremble: 0, twitch: 0, blush: 0,
};

// the hair mass: round curls (each lobe a bulging arc) on an ellipse over the crown, closed along the hairline;
// a few curl marks inside. The top lags behind the head's motion (p.hairSwing), fright (p.hair) puffs it up.
function hairCloud(R, p, a0, a1, cx, drift, hairline) {
  const NB = 9, cy = -84, k = 1 + p.hair * .22;
  const pt = (u, rr) => {
    const a = lerp(a0, a1, u) * D2R, r = rr * k * (1 + .1 * Math.sin(u * Math.PI));
    const y = cy + Math.sin(a) * r * .84;
    return [cx + Math.cos(a) * r * 1.07 + u * drift + p.hairSwing * .45 * clamp((cy - y) / 70), y];
  };
  const pts = [];
  for (let i = 0; i <= NB; i++) pts.push(pt(i / NB, 74 + (p.hair ? noise(i * 2.3 + p.t * 7) * 6 * p.hair : 0)));
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 0; i < NB; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1;
    const b = len * (.5 + p.hair * .15);
    // outward normal (the curve runs clockwise on screen, so the outside is to its left)
    d += `Q${f1(mx + dy / len * b)} ${f1(my - dx / len * b)} ${f1(x1)} ${f1(y1)}`;
  }
  d += smooth([pts[NB], ...hairline, pts[0]], false, .9).replace(/^M[^C]*/, "") + "Z";
  R.hairB.set(d);
  // curl marks: small arcs inside the mass, opening toward the crown's centre
  let c = "";
  for (const u of [.12, .34, .56, .78]) {
    const [x, y] = pt(u, 46);
    const a = lerp(a0, a1, u) * D2R, tx = -Math.sin(a) * 10, ty = Math.cos(a) * 10 * .84;
    c += `M${f1(x - tx)} ${f1(y - ty)}Q${f1(x + Math.cos(a) * 9)} ${f1(y + Math.sin(a) * 8)} ${f1(x + tx)} ${f1(y + ty)}`;
  }
  R.curls.setAttribute("d", c);
}

function poseDesigner(R, P) {
  const p = Object.assign({}, BIG.DES0, P);
  let x = p.x, y = p.y;
  if (p.tremble) x += noise(p.t * 40) * 3 * p.tremble;
  tf(R.g, x, y, 0, p.s);
  R.root.setAttribute("transform", `rotate(${f3(p.rot)}) scale(${f3(p.sqx)} ${f3(p.sqy)})`);
  R.shadow.setAttribute("rx", f1(90 * p.sqx));
  // legs: straight, a touch apart; hips at -300
  const hipY = -300 + p.bob;
  R.legs.forEach((L, i) => {
    const lx = i ? 18 : -14;
    const fx = i ? 26 : -22;
    L.leg.set(`M${lx - 19} ${hipY}L${lx + 18} ${hipY}C${lx + 16} -200 ${fx + 13} -100 ${fx + 12} -20L${fx - 12} -20C${fx - 13} -100 ${lx - 18} -200 ${lx - 19} ${hipY}Z`);
    L.shoe.set(`M${fx + 14} -22C${fx + 18} -8 ${fx + 14} 0 ${fx + 2} 0L${fx - 42} 0C${fx - 52} 0 ${fx - 50} -14 ${fx - 36} -18C${fx - 20} -22 ${fx - 14} -28 ${fx + 14} -22Z`);
  });
  R.root.insertBefore(R.legs[1].lg, R.legs[0].lg);
  // torso: a black column, narrow shoulders, widening to the hips
  const tor = `rotate(${f3(p.lean)} 0 ${hipY})`;
  R.torso.set(`M-60 ${hipY + 22}C-60 ${hipY - 40}-52 ${hipY - 120}-42 -486C-38 -506-30 -514-18 -516L18 -516C30 -514 38 -506 42 -486C52 ${hipY - 120} 62 ${hipY - 40} 62 ${hipY + 22}Q0 ${hipY + 34}-60 ${hipY + 22}Z`);
  R.torso.g.setAttribute("transform", tor);
  R.fold.setAttribute("d", `M-28 ${hipY - 20}Q-22 ${hipY + 4}-30 ${hipY + 20}M12 -450Q18 -420 10 -396`);
  R.fold.setAttribute("transform", tor);
  R.collar.set("M-26-512C-28-526-26-540-22-546L22-546C26-540 28-526 26-512Q0-502-26-512Z");
  R.collar.g.setAttribute("transform", tor);
  // neck and head
  R.headG.setAttribute("transform", tor + ` translate(${f1(p.headX)} ${f1(p.headY)}) rotate(${f3(p.neck)} 0 -530)`);
  R.neck.set("M-11-530L-13-604L11-606L11-530Z");
  R.head.setAttribute("transform", `translate(-4 -586) rotate(${f3(p.headRot)} 0 0) scale(1.18)`);
  // head shape (inverted egg, chin to the lower left)
  R.face.set("M-24 6C-36 2-46-14-50-34C-54-56-54-84-44-104C-32-124-6-132 18-126C42-120 56-100 56-74C56-50 48-30 34-14C20 0 0 10-24 6Z");
  R.ear.set("M24-70C30-80 44-80 46-64C48-50 40-42 30-44Z");
  // hair: a cloud of round curls swept back over the crown (hair > 0 = fright); the crown lags the head (hairSwing)
  hairCloud(R, p, -196, 30, 10, 8, [[58, -46], [40, -84], [6, -98], [-30, -96], [-48, -84]]);
  // eyes behind the lenses: near lens centre (-14,-72), far lens (-49,-72)
  const L = [[-14, -72, 19, 19], [-49, -72, 13.5, 17.5]];
  const gy = p.glasses * 16;     // glasses slide down the nose
  R.glasses.setAttribute("transform", `translate(0 ${f1(gy)}) rotate(${f3(p.glassesTilt)} -30 -60)`);
  const ring = (cx, cy, rx, ry, t) => `M${cx - rx - t} ${cy}a${rx + t} ${ry + t} 0 1 0 ${2 * (rx + t)} 0a${rx + t} ${ry + t} 0 1 0 ${-2 * (rx + t)} 0Z M${cx - rx} ${cy}a${rx} ${ry} 0 1 1 ${2 * rx} 0a${rx} ${ry} 0 1 1 ${-2 * rx} 0Z`;
  R.rims.setAttribute("d", ring(L[0][0], L[0][1], L[0][2], L[0][3], 6) + ring(L[1][0], L[1][1], L[1][2], L[1][3], 5) +
    `M${L[1][0] + L[1][2] + 2} -78Q-37 -86 ${L[0][0] - L[0][2] - 2} -78L${L[0][0] - L[0][2] - 2} -72Q-37 -80 ${L[1][0] + L[1][2] + 2} -72Z` +
    `M${L[0][0] + L[0][2] + 4} -78L30 -70L30 -64L${L[0][0] + L[0][2] + 4} -71Z`);
  R.lens.forEach((ln, i) => ln.setAttribute("d", `M${L[i][0] - L[i][2]} ${L[i][1]}a${L[i][2]} ${L[i][3]} 0 1 0 ${2 * L[i][2]} 0a${L[i][2]} ${L[i][3]} 0 1 0 ${-2 * L[i][2]} 0Z`));
  R.glint.setAttribute("d", `M${L[0][0] - 10} -80q4-6 10-7q-6 4-7 10Z M${L[1][0] - 6} -80q3-5 7-6q-4 3-5 8Z`);
  R.eyes.forEach((Ey, i) => {
    const [cx, cy] = L[i];
    const k = i ? .8 : 1;
    const tw = i === 0 && p.twitch ? Math.max(0, noise(p.t * 30)) * p.twitch : 0;
    const lid = clamp((i === 1 && p.lidF != null ? p.lidF : p.lid) + p.blink + tw);
    tf(Ey.eg, cx + p.look[0] * 3, cy + gy * .15, 0, k, 1);
    attr(Ey.pu, { cx: f1(p.look[0] * 3.5), cy: f1(p.look[1] * 3.5) });
    const ly = -11 + lid * 21;
    Ey.lid.setAttribute("d", `M-11-13H11V${f1(ly)}Q0 ${f1(ly + 2)}-11 ${f1(ly)}Z`);
    Ey.lidL.setAttribute("d", lid > .05 ? `M-9 ${f1(ly)}Q0 ${f1(ly + 2.5)} 9 ${f1(ly)}` : "");
  });
  // brows: above the rims; browIn > 0 = worried (up in the middle)
  R.brows.forEach((b, i) => {
    const cx = L[i][0], w = i ? 11 : 15;
    const by = -100 - p.brow * 8 + gy * .1;
    const tilt = (i ? -1 : 1) * p.browIn * 7;
    b.setAttribute("d", `M${cx - w} ${f1(by + tilt)}Q${cx} ${f1(by - 6)} ${cx + w} ${f1(by - tilt)}L${cx + w - 1} ${f1(by - tilt + 6)}Q${cx} ${f1(by + 1)} ${cx - w + 1} ${f1(by + tilt + 6)}Z`);
  });
  R.nose.setAttribute("d", `M-37 ${f1(-68 + gy * .5)}C-42 -60-54-56-60-49C-65-43-61-36-53-37C-49-38-46-40-42-41`);
  // mouth: a viseme (Preston Blair), lifted a touch by a smile
  const m = MOUTH[p.mouth] || MOUTH.rest;
  R.mouth.setAttribute("d", m);
  R.mouth.setAttribute("fill", /Z$/.test(m) ? "#5A1E2A" : "none");
  R.teeth.setAttribute("d", TEETH[p.mouth] || "");
  R.mouthG.setAttribute("transform", p.smile ? `translate(0 ${f1(-p.smile * 2)})` : "");
  R.blush.setAttribute("opacity", f3(.35 + p.blush * .5));
  // sweat drops
  R.sweat.style.display = p.sweat > 0 ? "" : "none";
  Array.from(R.sweat.children).forEach((d, i) => {
    d.style.display = p.sweat > i * .34 ? "" : "none";
    const fall = (p.t * .9 + i * .37) % 1;
    d.setAttribute("transform", `translate(${[44, -58, 34][i]} ${f1([-100, -96, -56][i] + fall * 30 * p.sweat)}) scale(${[1, .8, .7][i]})`);
  });
  // arms: shoulder → elbow → wrist
  const armPose = (A, q, sx, sy) => {
    q = Object.assign({ sh: 0, el: 0, hand: "relax", hr: 0, remote: false }, q);
    A.sh.setAttribute("transform", tor + ` translate(${sx} ${sy}) rotate(${f3(q.sh)})`);
    A.fo.setAttribute("transform", `translate(0 112) rotate(${f3(q.el)})`);
    A.hand.setAttribute("transform", `translate(0 106) rotate(${f3(q.hr)})`);
    A.hs.set(HANDS[q.hand] || HANDS.relax);
    A.th.setAttribute("d", THUMB[q.hand] || THUMB.relax);
    A.th.setAttribute("fill", q.hand === "fist" ? "none" : C.skin);
    A.remote.style.display = q.remote ? "" : "none";
  };
  armPose(R.armF, p.armF, -32, -490);
  armPose(R.armN, p.armN, 18, -488);
  // ---- turnaround (boards only): p.turn = 0 front, -40 the film's 3/4, -90 profile, 180 back
  if (p.turn != null && p.turn !== -40) turnDesigner(R, p, tor);
  return p;
}
function turnDesigner(R, p, tor) {
  const ph = p.turn * D2R, s = Math.sin(ph), c = Math.cos(ph);
  const back = c < -.5, front = Math.abs(s) < .3 && !back, side = s < 0 ? -1 : 1;
  // head: an inverted egg whose chin swings to the side it faces
  const pts = [[4, -130], [44, -118], [58, -82], [52, -46], [30 + 14 * s, -12], [4 + 30 * s, 6], [-22 + 14 * s, -10], [-48 + 6 * s, -40], [-54, -80], [-38, -118]];
  R.face.set(smooth(pts, true, .95));
  // ears at the sides
  if (!R.ear2) { R.ear2 = solid(R.head, C.skin, C.skinDk, { rim: [4, 0], sh: [5, 2], rimC: "#FFC39A" }); R.head.insertBefore(R.ear2.g, R.face.g); }
  const ear = (o, az) => {
    const v = Math.sin(ph + az), x = 2 + 52 * v;
    const show = Math.abs(v) > .45;
    o.g.style.display = show ? "" : "none";
    const w = 10 + 10 * Math.abs(Math.cos(ph + az)) * 0 + 6, d = v > 0 ? 1 : -1;
    o.set(`M${x - d * 4} -72C${x + d * 4} -82 ${x + d * w} -80 ${x + d * (w + 2)} -64C${x + d * (w + 3)} -50 ${x + d * w * .6} -42 ${x - d * 2} -46Z`);
  };
  ear(R.ear, 90 * D2R); ear(R.ear2, -90 * D2R);
  R.earIn.style.display = "none";
  // the hair: a full cloud over the crown; from the back it covers the head
  const a0 = back ? -210 : front ? -205 : side < 0 ? -196 : -214, a1 = back ? 30 : front ? 25 : side < 0 ? 30 : 16;
  hairCloud(R, p, a0, a1, 4, 0, back ? [[54, -30], [30, -6], [4, 4], [-22, -6], [-48, -30]] : [[54, -48], [36, -88], [4, -100], [-28, -88], [-50, -48]]);
  if (back) R.head.appendChild(R.hairB.g); else R.head.insertBefore(R.hairB.g, R.head.firstChild);
  // legs and shoes: apart from the front, one behind the other in profile; toes point the way he faces
  R.legs.forEach((L, i) => {
    const lx = (i ? 1 : -1) * (6 + 14 * Math.abs(c)), fx = lx * 1.2;
    const toe = (front || back) ? 14 : 42 * Math.abs(s) + 8, d = (front || back) ? 0 : side;
    L.leg.set(`M${lx - 19} -300L${lx + 18} -300C${lx + 16} -200 ${fx + 13} -100 ${fx + 12} -20L${fx - 12} -20C${fx - 13} -100 ${lx - 18} -200 ${lx - 19} -300Z`);
    L.shoe.set(d ? `M${fx - d * 14} -22C${fx - d * 18} -8 ${fx - d * 14} 0 ${fx - d * 2} 0L${fx + d * toe} 0C${fx + d * (toe + 10)} 0 ${fx + d * (toe + 8)} -14 ${fx + d * (toe - 6)} -18C${fx + d * 6} -22 ${fx} -28 ${fx - d * 14} -22Z`
      : `M${fx - 15} -22C${fx - 18} -6 ${fx - 14} 4 ${fx} 4C${fx + 14} 4 ${fx + 18} -6 ${fx + 15} -22Z`);
  });
  // arms hang at the sides
  const shX = front || back ? [54, -54] : [18 + 10 * s, -32 - 6 * s];
  R.armN.sh.setAttribute("transform", tor + ` translate(${f1(shX[0])} -488) rotate(${f3(p.armN.sh || 0)})`);
  R.armF.sh.setAttribute("transform", tor + ` translate(${f1(shX[1])} -490) rotate(${f3(p.armF.sh || 0)})`);
  if (back) { R.root.appendChild(R.armF.sh); R.root.appendChild(R.armN.sh); R.root.insertBefore(R.armN.sh, R.torso.g); R.root.insertBefore(R.armF.sh, R.torso.g); }
  // face features (hidden from the back)
  for (const e of [R.blush, R.mouthG, R.nose, R.glasses, ...R.eyes.map(q => q.eg), ...R.brows]) e.style.display = back ? "none" : "";
  if (back) return;
  const lens = [30, -30].map((az, i) => {
    const v = Math.cos(ph + az * D2R);
    return { x: -6 + 46 * Math.sin(ph + az * D2R), rx: 18.5 * Math.max(.3, v), vis: v > -.08, k: Math.max(.35, v) };
  });
  const gy = p.glasses * 16;
  let rims = "";
  const ring = (cx, cy, rx, ry, t) => `M${cx - rx - t} ${cy}a${rx + t} ${ry + t} 0 1 0 ${2 * (rx + t)} 0a${rx + t} ${ry + t} 0 1 0 ${-2 * (rx + t)} 0Z M${cx - rx} ${cy}a${rx} ${ry} 0 1 1 ${2 * rx} 0a${rx} ${ry} 0 1 1 ${-2 * rx} 0Z`;
  lens.forEach((l, i) => { if (l.vis) rims += ring(l.x, -72, l.rx, 19, 6 * Math.max(.6, l.k)); });
  if (lens[0].vis && lens[1].vis) {
    const [a, b] = lens[0].x < lens[1].x ? [lens[0], lens[1]] : [lens[1], lens[0]];
    rims += `M${a.x + a.rx + 2} -78Q${(a.x + b.x) / 2} -84 ${b.x - b.rx - 2} -78L${b.x - b.rx - 2} -72Q${(a.x + b.x) / 2} -78 ${a.x + a.rx + 2} -72Z`;
  }
  if (!front) { const n = lens[s < 0 ? 0 : 1]; const ex = 2 + 52 * Math.sin(ph + (s < 0 ? 90 : -90) * D2R); const e0 = n.x - side * (n.rx + 4); rims += `M${e0} -78L${ex} -70L${ex} -64L${e0} -71Z`; }
  R.rims.setAttribute("d", rims);
  R.lens.forEach((ln, i) => ln.setAttribute("d", lens[i].vis ? `M${lens[i].x - lens[i].rx} -72a${lens[i].rx} 19 0 1 0 ${2 * lens[i].rx} 0a${lens[i].rx} 19 0 1 0 ${-2 * lens[i].rx} 0Z` : ""));
  R.glint.setAttribute("d", "");
  R.eyes.forEach((Ey, i) => {
    Ey.eg.style.display = lens[i].vis ? "" : "none";
    tf(Ey.eg, lens[i].x + p.look[0] * 3, -72 + gy * .15, 0, lens[i].k, 1);
  });
  R.brows.forEach((b, i) => {
    b.style.display = lens[i].vis ? "" : "none";
    const cx = lens[i].x, w = 15 * lens[i].k, by = -100 - p.brow * 8;
    b.setAttribute("d", `M${cx - w} ${f1(by)}Q${cx} ${f1(by - 6)} ${cx + w} ${f1(by)}L${cx + w - 1} ${f1(by + 6)}Q${cx} ${f1(by + 1)} ${cx - w + 1} ${f1(by + 6)}Z`);
  });
  const bx = -6 + 46 * s;   // on the face's edge in profile
  R.nose.setAttribute("d", front ? `M${bx - 3} -64Q${bx + 6} -54 ${bx - 4} -50` : `M${bx} -66C${bx + 12 * s} -60 ${bx + 18 * s} -52 ${bx + 14 * s} -48C${bx + 10 * s} -46 ${bx + 6 * s} -48 ${bx + 2 * s} -50`);
  const mx = -6 + 42 * s;
  R.mouthG.setAttribute("transform", side > 0 && !front ? `translate(${f1(mx - 33)} 0) scale(-1 1)` : `translate(${f1(mx + 33)} 0)`);
  R.blush.setAttribute("cx", f1(-2 + 46 * Math.sin(ph + 30 * D2R)));
}
BIG.poseDesigner = poseDesigner;


})(window);
