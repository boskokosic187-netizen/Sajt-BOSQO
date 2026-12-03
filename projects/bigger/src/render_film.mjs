// node render_film.mjs <16x9|9x16> [crf] : the whole film, with the mix, into 01_Film (3 Chrome workers)
import { filmPar, ROOT } from "./cdp.mjs";
import fs from "node:fs";
import path from "node:path";
const fmt = process.argv[2] || "16x9";
const crf = +(process.argv[3] || 16);
const W = fmt === "9x16" ? 1080 : 1920, H = fmt === "9x16" ? 1920 : 1080;
const tl = JSON.parse(fs.readFileSync(path.join(ROOT, "07_Izvor/engine/timeline.json"), "utf8"));
const t0 = Date.now();
await filmPar(`/07_Izvor/engine/film.html?fmt=${fmt}`, W, H, { frames: Math.round(tl.dur * 25), out: path.join(ROOT, "01_Film", `BIGGER_film_${fmt}.mp4`),
  crf, workers: 3, audio: path.join(ROOT, "07_Izvor/audio/BIGGER_mix_film.wav") });
console.log(fmt, "in", ((Date.now() - t0) / 1000).toFixed(0), "s");
